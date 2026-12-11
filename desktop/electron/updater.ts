import { app, dialog, net, shell } from 'electron';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Self-updater without code signing. Downloads the zip for this Mac's chip
 * from the latest GitHub release (in-app downloads carry no quarantine flag,
 * so Gatekeeper doesn't block the new copy), swaps the app bundle once this
 * process has quit, and reopens it.
 */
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
  const asset = rel.assets?.find((a) => a.name === `BrickWinter-${arch}.zip`);
  return asset ? { version, zipUrl: asset.browser_download_url } : null;
}

/** …/BrickWinter.app, or null when running from source. */
function currentBundle(): string | null {
  if (!app.isPackaged) return null;
  const exe = app.getPath('exe');
  const bundle = path.resolve(exe, '..', '..', '..');
  return bundle.endsWith('.app') ? bundle : null;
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

  await new Promise<void>((resolve, reject) => {
    const p = spawn('/usr/bin/ditto', ['-x', '-k', zip, work]);
    p.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`unzip failed (${code})`))));
  });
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
