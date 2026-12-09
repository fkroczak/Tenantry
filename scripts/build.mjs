// Build: TypeScript -> dist/ (entpackt in Chrome ladbar).
//   node scripts/build.mjs                    GitHub-Kanal (entpackt, mit Updater)
//   node scripts/build.mjs --channel=store    Chrome-Web-Store-Kanal
//   node scripts/build.mjs --watch            Entwicklung: Source Maps, Debug-Logs, neu bauen bei Änderungen
import * as esbuild from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHANNELS, GITHUB_ONLY_FILES, htmlFor, manifestFor } from './channel.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'dist');
const watch = process.argv.includes('--watch');
const channel = process.argv.find((a) => a.startsWith('--channel='))?.slice(10) ?? 'github';
if (!CHANNELS.includes(channel)) throw new Error(`Unbekannter Kanal "${channel}" (erlaubt: ${CHANNELS.join(', ')})`);
const dev = watch;

const common = {
  bundle: true,
  target: 'chrome123',
  // Source Maps nur in der Entwicklung; Release-Pakete enthalten keine.
  sourcemap: dev ? 'linked' : false,
  logLevel: 'info',
  legalComments: 'none',
  // Nur Syntax-Vereinfachung (entfernt u. a. Code anderer Kanäle); Namen und
  // Zeilenumbrüche bleiben – lesbarer Code erleichtert das Store-Review.
  minifySyntax: true,
  define: { __CHANNEL__: JSON.stringify(channel), __DEV__: JSON.stringify(dev) },
};

const builds = [
  // Service Worker als ES-Modul
  { entryPoints: { background: 'src/background/index.ts' }, format: 'esm' },
  // Content-Scripts und Popup als IIFE (keine Module erlaubt / nötig)
  { entryPoints: { 'content-main': 'src/content/main.ts' }, format: 'iife', sourcemap: false },
  { entryPoints: { 'content-bridge': 'src/content/bridge.ts' }, format: 'iife', sourcemap: false },
  { entryPoints: { popup: 'src/popup/popup.ts' }, format: 'iife' },
];

async function copyStatic() {
  const manifest = JSON.parse(await readFile(resolve(root, 'static/manifest.json'), 'utf8'));
  await writeFile(resolve(out, 'manifest.json'), JSON.stringify(manifestFor(channel, manifest), null, 2) + '\n');
  const html = await readFile(resolve(root, 'src/popup/popup.html'), 'utf8');
  await writeFile(resolve(out, 'popup.html'), htmlFor(channel, html));
  await cp(resolve(root, 'src/popup/popup.css'), resolve(out, 'popup.css'));
  await cp(resolve(root, 'src/popup/theme.js'), resolve(out, 'theme.js'));
  // Übersetzungen: Chrome liest daraus Name/Beschreibung, das Popup bündelt sie zusätzlich.
  await cp(resolve(root, 'static/_locales'), resolve(out, '_locales'), { recursive: true });
  await cp(resolve(root, 'static/icons'), resolve(out, 'icons'), {
    recursive: true,
    filter: (src) => !src.endsWith('.svg'),
  });
  // Updater (Windows): nur im GitHub-Kanal, siehe README „Update“.
  if (channel === 'github') {
    for (const f of GITHUB_ONLY_FILES) await cp(resolve(root, 'static/updater', f), resolve(out, f));
  }
}

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await copyStatic();

const opts = builds.map((b) => ({ ...common, ...b, outdir: out, absWorkingDir: root }));
if (watch) {
  for (const o of opts) await (await esbuild.context(o)).watch();
  const { watch: fsWatch } = await import('node:fs');
  for (const d of ['static', 'src/popup']) fsWatch(resolve(root, d), { recursive: true }, () => void copyStatic());
  console.log(`Watch-Modus aktiv (Kanal ${channel}) – nach Änderungen die Erweiterung in chrome://extensions neu laden.`);
} else {
  await Promise.all(opts.map((o) => esbuild.build(o)));
  console.log(`Fertig: ${out} (Kanal ${channel})`);
}
