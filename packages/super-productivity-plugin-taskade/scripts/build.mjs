// Builds the plugin into dist/ and packs dist/taskade-issue-provider-<version>.zip,
// the file that Super Productivity installs (Settings > Plugins > Install from file).
// The zip uses a fixed file order and file time (a local date, because zip stores local
// time), so the same source gives the same SHA-256 on every machine.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { zipSync } from 'fflate';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'src');
const dist = path.join(root, 'dist');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(src, 'manifest.json'), 'utf8'));

if (manifest.version !== pkg.version) {
  throw new Error(`manifest.json version ${manifest.version} is not package.json version ${pkg.version}`);
}

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'i18n'), { recursive: true });

await build({
  entryPoints: [path.join(src, 'plugin.ts')],
  outfile: path.join(dist, 'plugin.js'),
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  legalComments: 'none',
  logLevel: 'warning',
});

fs.copyFileSync(path.join(src, 'manifest.json'), path.join(dist, 'manifest.json'));
fs.copyFileSync(path.join(src, 'icon.svg'), path.join(dist, 'icon.svg'));
for (const file of fs.readdirSync(path.join(src, 'i18n'))) {
  fs.copyFileSync(path.join(src, 'i18n', file), path.join(dist, 'i18n', file));
}

const files = {};
const add = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      add(full);
    } else {
      files[path.relative(dist, full).split(path.sep).join('/')] = [
        fs.readFileSync(full),
        { mtime: new Date(2000, 0, 1) },
      ];
    }
  }
};
add(dist);

const zipPath = path.join(dist, `${manifest.id}-${pkg.version}.zip`);
const zip = zipSync(files, { level: 9 });
fs.writeFileSync(zipPath, zip);
console.log(`${path.relative(root, zipPath)}  sha256 ${createHash('sha256').update(zip).digest('hex')}`);
