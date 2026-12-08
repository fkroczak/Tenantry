// Rendert static/icons/icon.svg in die PNG-Größen der Erweiterung.
//   node scripts/render-icons.mjs
// Nur nach Änderungen am SVG nötig; die PNGs liegen im Repository.
// Voraussetzung: Playwright mit Chromium (global installiert, wie für e2e).
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const dir = resolve(dirname(fileURLToPath(import.meta.url)), '../static/icons');
const svg = await readFile(resolve(dir, 'icon.svg'), 'utf8');

const browser = await chromium.launch();
const page = await browser.newPage();
// 128 px: Motiv 96 px mit 16 px transparentem Rand (Vorgabe Chrome Web Store).
const PAD = { 16: 0, 32: 0, 48: 0, 128: 16 };
for (const s of [16, 32, 48, 128]) {
  const p = PAD[s];
  await page.setViewportSize({ width: s, height: s });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{width:${s - 2 * p}px;height:${s - 2 * p}px;display:block;margin:${p}px}</style>${svg}`);
  await page.screenshot({ path: resolve(dir, `icon${s}.png`), omitBackground: true });
}
await browser.close();
console.log('Icons erzeugt:', dir);
