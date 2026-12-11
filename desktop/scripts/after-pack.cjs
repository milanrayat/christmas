// Ad-hoc code signature for the packaged app. macOS on Apple Silicon refuses
// to run unsigned code, and electron-builder's own signing needs a paid
// Developer ID. An ad-hoc signature ("-") is free and is all a curl-installed
// (non-quarantined) app needs.
const { execFileSync } = require('node:child_process');
const path = require('node:path');

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return;
  // universal builds pack each arch into *-temp first and merge them; the
  // halves must stay byte-identical, so only the merged app gets signed
  if (context.appOutDir.endsWith('-temp')) return;
  const app = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
  console.log(`  • ad-hoc signed ${path.basename(app)}`);
};
