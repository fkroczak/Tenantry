import { describe, expect, it } from 'vitest';
import css from '../src/popup/popup.css?raw';

/** WCAG-2.1-Kontrast der Text-Tokens aus popup.css (hell und dunkel). */

function tokens(block: string): Record<string, string> {
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1]!, m[2]!.toLowerCase()]));
}
const light = tokens(css.slice(css.indexOf(':root {'), css.indexOf('@media (prefers-color-scheme: dark)')));
const dark = tokens(css.slice(css.indexOf("[data-theme='dark'] {"), css.indexOf('}', css.indexOf("[data-theme='dark'] {"))));
const darkMedia = tokens(css.slice(css.indexOf('@media (prefers-color-scheme: dark)'), css.indexOf("[data-theme='dark'] {")));

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

// Text-Token -> Flächen, auf denen er vorkommt.
const PAIRS: [string, string][] = [
  ['fg', 'bg'], ['fg', 'surface'], ['muted', 'bg'], ['muted', 'surface'], ['faint', 'bg'], ['faint', 'surface'],
  ['accent-text', 'bg'], ['accent-fg', 'accent'], ['danger', 'bg'], ['danger', 'danger-bg'], ['warn', 'bg'], ['ok', 'ok-bg'],
];

describe.each([
  ['hell', light],
  ['dunkel (System)', darkMedia],
  ['dunkel (gewählt)', dark],
])('Kontrast %s', (_name, t) => {
  it.each(PAIRS)('%s auf %s ≥ 4,5:1', (fg, bg) => {
    expect(t[fg], fg).toBeDefined();
    expect(t[bg], bg).toBeDefined();
    expect(contrast(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(4.5);
  });
  it('dunkle Varianten sind identisch', () => {
    expect(darkMedia).toEqual(dark);
  });
});
