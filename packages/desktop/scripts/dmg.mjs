import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { productName, version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const release = fileURLToPath(new URL('../release/', import.meta.url));
const app = productName + '.app';
const staging = mkdtempSync(join(release, '.dmg-'));
const volume = join(staging, 'volume');
const hybrid = join(staging, 'volume.dmg');
const image = join(staging, 'installer.dmg');

const run = (command, args) => execFileSync(command, args, { stdio: 'inherit' });
try {
  mkdirSync(volume);
  run('ditto', [join(release, 'mac-universal', app), join(volume, app)]);
  symlinkSync('/Applications', join(volume, 'Applications'));
  // Create the installer without mounting a writable disk image during the build.
  run('hdiutil', ['makehybrid', '-hfs', '-hfs-volume-name', productName, '-o', hybrid, volume]);
  run('hdiutil', ['convert', hybrid, '-format', 'UDZO', '-o', image]);
  const artifact = join(release, 'MaSoi-Setup-' + version + '.dmg');
  renameSync(image, artifact);
  console.log('Đã tạo bộ cài ' + artifact);
} finally {
  rmSync(staging, { recursive: true, force: true });
}
