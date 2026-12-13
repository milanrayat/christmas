import { app, dialog, net, shell } from 'electron';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Self-updater without code signing. Downloads the zip for this computer
 * from the latest GitHub release (in-app downloads carry no quarantine flag
 * on macOS and no "downloaded from the internet" mark on Windows, so neither
 * Gatekeeper nor SmartScreen blocks the new copy), swaps the installed app
 * once this process has quit, and reopens it.
 */
const isWin = process.platform === 'win32';
export const REPO = 'milanrayat/christmas';
export const INSTALL_PAGE = 'https://milanrayat.github.io/christmas/';

export interface LatestRelease {
  version: string;
  zipUrl: string;
}

function newer(a: string, b: string): boolean {
  const pa = a.replace(/^v/, '').split('.').map(Number);
  const pb = b.replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}

export async function findUpdate(): Promise<LatestRelease | null> {
  const res = await net.fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'BrickWinter-updater' },
  });
  if (!res.ok) return null;
  const rel = (await res.json()) as { tag_name?: string; assets?: Array<{ name: string; browser_download_url: string }> };
  const version = String(rel.tag_name ?? '').replace(/^v/, '');
  if (!version || !newer(version, app.getVersion())) return null;
  const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
  const name = isWin ? `BrickWinter-Windows-${arch}.zip` : `BrickWinter-${arch}.zip`;
  const asset = rel.assets?.find((a) => a.name === name);
  return asset ? { version, zipUrl: asset.browser_download_url } : null;
}

/** …/BrickWinter.app (macOS) or the folder holding BrickWinter.exe (Windows); null from source. */
function currentBundle(): string | null {
  if (!app.isPackaged) return null;
  const exe = app.getPath('exe');
  if (isWin) return path.dirname(exe);
  const bundle = path.resolve(exe, '..', '..', '..');
  return bundle.endsWith('.app') ? bundle : null;
}

function run(cmd: string, args: string[]): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const p = spawn(cmd, args, { windowsHide: true });
    p.on('error', reject);
    p.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${path.basename(cmd)} failed (${code})`))));
  });
}

const POWERSHELL = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');

/** PowerShell single-quoted literal. */
const psq = (s: string) => `'${s.replace(/'/g, "''")}'`;

function runPowerShell(script: string, detached = false): Promise<void> | void {
  const args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')];
  if (detached) {
    spawn(POWERSHELL, args, { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    return;
  }
  return run(POWERSHELL, args);
}

export async function installUpdate(update: LatestRelease): Promise<void> {
  const bundle = currentBundle();
  if (!bundle) {
    await dialog.showMessageBox({ message: 'Updates only work in the installed app.', detail: 'You are running BrickWinter from source.' });
    return;
  }
  try {
    fs.accessSync(path.dirname(bundle), fs.constants.W_OK);
  } catch {
    const r = await dialog.showMessageBox({
      message: 'BrickWinter can’t update itself in this folder.',
      detail: 'Open the install page and run the install command again — it always installs the newest version.',
      buttons: ['Open Install Page', 'Cancel'],
    });
    if (r.response === 0) void shell.openExternal(INSTALL_PAGE);
    return;
  }

  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'brickwinter-update-'));
  const zip = path.join(work, 'update.zip');
  const res = await net.fetch(update.zipUrl);
  if (!res.ok) throw new Error(`download failed (${res.status})`);
  fs.writeFileSync(zip, Buffer.from(await res.arrayBuffer()));

  if (isWin) {
    const fresh = path.join(work, 'new');
    await runPowerShell(`Expand-Archive -LiteralPath ${psq(zip)} -DestinationPath ${psq(fresh)} -Force`);
    if (!fs.existsSync(path.join(fresh, 'BrickWinter.exe'))) throw new Error('update archive did not contain BrickWinter.exe');
    // Swap folders after we exit (retrying while Windows still holds files), then relaunch.
    const old = `${bundle}.old`;
    void runPowerShell(
      [
        `Wait-Process -Id ${process.pid} -ErrorAction SilentlyContinue`,
        `Remove-Item -LiteralPath ${psq(old)} -Recurse -Force -ErrorAction SilentlyContinue`,
        // 1. move the running copy aside (Windows may hold its files a moment longer)
        `$aside = $false`,
        `for ($i = 0; $i -lt 40 -and -not $aside; $i++) {`,
        `  try { Rename-Item -LiteralPath ${psq(bundle)} -NewName ${psq(path.basename(old))} -ErrorAction Stop; $aside = $true }`,
        `  catch { Start-Sleep -Milliseconds 250 }`,
        `}`,
        // 2. put the new copy in place, or restore the old one
        `if ($aside) {`,
        `  try { Move-Item -LiteralPath ${psq(fresh)} -Destination ${psq(bundle)} -ErrorAction Stop }`,
        `  catch { Rename-Item -LiteralPath ${psq(old)} -NewName ${psq(path.basename(bundle))} }`,
        `}`,
        `Start-Process -FilePath ${psq(path.join(bundle, 'BrickWinter.exe'))}`,
        `Start-Sleep -Seconds 2`,
        `Remove-Item -LiteralPath ${psq(old)} -Recurse -Force -ErrorAction SilentlyContinue`,
        `Remove-Item -LiteralPath ${psq(work)} -Recurse -Force -ErrorAction SilentlyContinue`,
      ].join('\n'),
      true,
    );
    app.quit();
    return;
  }

  await run('/usr/bin/ditto', ['-x', '-k', zip, work]);
  const fresh = path.join(work, 'BrickWinter.app');
  if (!fs.existsSync(fresh)) throw new Error('update archive did not contain BrickWinter.app');

  // Swap after we exit, then relaunch.
  const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
  const script = [
    `while kill -0 ${process.pid} 2>/dev/null; do sleep 0.2; done`,
    `rm -rf ${q(bundle)}`,
    `mv ${q(fresh)} ${q(bundle)}`,
    `open ${q(bundle)}`,
    `rm -rf ${q(work)}`,
  ].join(' && ');
  spawn('/bin/sh', ['-c', script], { detached: true, stdio: 'ignore' }).unref();
  app.quit();
}
