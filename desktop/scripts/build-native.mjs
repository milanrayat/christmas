// Builds the winwatch helper for the current platform into dist-electron/.
//   macOS:   universal binary from native/winwatch.swift (needs Xcode tools)
//   Windows: winwatch.exe from native/winwatch.cs with the C# compiler that
//            ships with Windows (.NET Framework 4), so no extra installs
// Without the helper the app still runs; snow just won't pile on windows.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dist-electron');
mkdirSync(out, { recursive: true });
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit', cwd: root });

try {
  if (process.platform === 'darwin') {
    const tmp = path.join(out, 'native');
    mkdirSync(tmp, { recursive: true });
    for (const arch of ['arm64', 'x86_64']) {
      run('swiftc', ['-O', '-target', `${arch}-apple-macos12`, 'native/winwatch.swift', '-o', path.join(tmp, `winwatch-${arch}`)]);
    }
    run('lipo', ['-create', path.join(tmp, 'winwatch-arm64'), path.join(tmp, 'winwatch-x86_64'), '-output', path.join(out, 'winwatch')]);
    rmSync(tmp, { recursive: true, force: true });
  } else if (process.platform === 'win32') {
    const windir = process.env.SystemRoot ?? 'C:\\Windows';
    const csc = [
      path.join(windir, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
      path.join(windir, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe'),
    ].find((p) => existsSync(p));
    if (!csc) throw new Error('csc.exe (.NET Framework 4) not found');
    // winexe: no console window; AnyCPU: runs natively on x64 and Arm64
    run(csc, ['/nologo', '/optimize+', '/target:winexe', '/platform:anycpu', `/out:${path.join(out, 'winwatch.exe')}`, 'native\\winwatch.cs']);
  } else {
    console.log('winwatch skipped: no helper for this platform');
  }
} catch (error) {
  console.warn(`winwatch skipped (${error.message}): snow will not pile on windows`);
}
