import { describe, expect, it } from 'vitest';
import css from '../src/popup/popup.css?raw';

/**
 * Design-Tokens aus popup.css: WCAG-2.1-Kontrast der Text-Tokens (hell und
 * dunkel), Vollständigkeit der Gruppenfarben und keine Farbwerte außerhalb
 * des Token-Blocks.
 */

const rootBlock = css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {')));
const pairs = [...rootBlock.matchAll(/--([\w-]+):\s*light-dark\((#[0-9a-f]{6}),\s*(#[0-9a-f]{6})\)/gi)];
const light = Object.fromEntries(pairs.map((m) => [m[1]!, m[2]!.toLowerCase()]));
const dark = Object.fromEntries(pairs.map((m) => [m[1]!, m[3]!.toLowerCase()]));

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

// Text-Token -> Flächen, auf denen er vorkommt.
const TEXT_PAIRS: [string, string][] = [
  ['fg', 'bg'], ['fg', 'surface'], ['muted', 'bg'], ['muted', 'surface'], ['faint', 'bg'], ['faint', 'surface'],
  ['accent-text', 'bg'], ['accent-fg', 'accent'], ['danger', 'bg'], ['danger', 'danger-bg'], ['warn', 'bg'], ['ok', 'ok-bg'],
];

describe.each([
  ['hell', light],
  ['dunkel', dark],
])('Kontrast %s', (_name, t) => {
  it.each(TEXT_PAIRS)('%s auf %s ≥ 4,5:1', (fg, bg) => {
    expect(t[fg], fg).toBeDefined();
    expect(t[bg], bg).toBeDefined();
    expect(contrast(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(4.5);
  });
  it('Fokusring (accent) ≥ 3:1 auf bg (WCAG 1.4.11)', () => {
    expect(contrast(t.accent!, t.bg!)).toBeGreaterThanOrEqual(3);
  });
});

describe('Tokens', () => {
  it('jede Container-Farbe hat ein Token', () => {
    for (const c of ['grey', 'blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'orange']) expect(light[`group-${c}`], c).toBeDefined();
  });
  it('keine Farbwerte außerhalb des Token-Blocks', () => {
    const rest = css.replace(rootBlock, '');
    expect(rest.match(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/gi) ?? []).toEqual([]);
  });
  it('kein ungenutztes Token', () => {
    for (const name of Object.keys(light)) expect(css.includes(`var(--${name})`) || name.startsWith('group-'), name).toBe(true);
  });
});
