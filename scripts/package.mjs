// Baut den Kanal und packt dist/ in ein ZIP – mit Prüfung des Inhalts.
//   node scripts/package.mjs github   -> tenantry-<v>.zip        (GitHub-Release)
//   node scripts/package.mjs store    -> tenantry-store-<v>.zip  (Chrome Web Store)
// Bricht ab, wenn verbotene Dateien im Paket landen würden.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPackage } from './package-rules.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const channel = process.argv[2] ?? 'github';
const { version } = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));

execFileSync(process.execPath, [resolve(root, 'scripts/build.mjs'), `--channel=${channel}`], { stdio: 'inherit' });

const dist = resolve(root, 'dist');
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const files = walk(dist).map((f) => relative(dist, f).split('\\').join('/'));
const contents = Object.fromEntries(files.filter((f) => /\.(js|json|html|css)$/.test(f)).map((f) => [f, readFileSync(join(dist, f), 'utf8')]));

const problems = checkPackage(channel, files, contents);
if (problems.length) {
  console.error(`Paketprüfung (${channel}) fehlgeschlagen:\n - ${problems.join('\n - ')}`);
  process.exit(1);
}

const zip = channel === 'store' ? `tenantry-store-${version}.zip` : `tenantry-${version}.zip`;
rmSync(resolve(root, zip), { force: true });
execFileSync('zip', ['-qrX', resolve(root, zip), '.'], { cwd: dist, stdio: 'inherit' });
console.log(`${zip} (${files.length} Dateien, Prüfung ok)`);
