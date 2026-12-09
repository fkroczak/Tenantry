import { describe, expect, it } from 'vitest';
import de from '../static/_locales/de/messages.json';
import en from '../static/_locales/en/messages.json';
import { collator, setLang, t, tn } from '../src/shared/i18n';

type Dict = Record<string, { message: string }>;
const placeholders = (m: string) => [...m.matchAll(/\$([1-9])/g)].map((x) => x[1]).sort().join(',');

/** Alle Quelltexte, die Schlüssel verwenden. */
const SRC = Object.values(
  import.meta.glob(['../src/**/*.ts', '../src/**/*.html', '../static/manifest.json'], { query: '?raw', import: 'default', eager: true }),
).join('\n');
const sources = () => SRC;

describe('Übersetzungen', () => {
  it('DE und EN haben dieselben Schlüssel', () => {
    expect(Object.keys(de).sort()).toEqual(Object.keys(en).sort());
  });
  it('Platzhalter stimmen überein, kein Text ist leer', () => {
    for (const k of Object.keys(en)) {
      const e = (en as Dict)[k]!.message;
      const d = (de as Dict)[k]!.message;
      expect(e.trim(), k).not.toBe('');
      expect(d.trim(), k).not.toBe('');
      expect(placeholders(d), k).toBe(placeholders(e));
    }
  });
  it('jeder Schlüssel wird verwendet', () => {
    const src = sources();
    const unused = Object.keys(en).filter((k) => {
      const base = k.replace(/_(one|other)$/, '');
      return !src.includes(`'${k}'`) && !src.includes(`"${k}"`) && !src.includes(`__MSG_${k}__`) && !src.includes(`'${base}'`);
    });
    expect(unused).toEqual([]);
  });
  it('jeder verwendete Schlüssel existiert', () => {
    const src = sources();
    const used = [
      ...src.matchAll(/\bt\('(\w+)'/g),
      ...src.matchAll(/data-i18n(?:-aria|-title|-placeholder)?="(\w+)"/g),
      ...src.matchAll(/__MSG_(\w+)__/g),
      ...src.matchAll(/LocalizedError\('(\w+)'/g),
    ].map((m) => m[1]!);
    for (const k of used) expect(en, k).toHaveProperty(k);
    for (const m of src.matchAll(/\btn\('(\w+)'/g)) expect(en, m[1]).toHaveProperty(`${m[1]}_other`);
  });
  it('Store-Grenzen: Name ≤ 75, Beschreibung ≤ 132 Zeichen', () => {
    for (const d of [de, en] as Dict[]) {
      expect(d.extName!.message.length).toBeLessThanOrEqual(75);
      expect(d.extDescription!.message.length).toBeLessThanOrEqual(132);
    }
  });
  it('Deutsch duzt (kein „Sie“/„Ihre“ als Anrede)', () => {
    for (const [k, v] of Object.entries(de as Dict)) expect(v.message, k).not.toMatch(/\b(Sie|Ihre?[nmrs]?|Ihnen)\b/);
  });
});

describe('t() / tn()', () => {
  it('ersetzt Platzhalter und folgt der Sprache', () => {
    setLang('de');
    expect(t('createHit', 'Contoso')).toBe('Container „Contoso“ anlegen');
    setLang('en');
    expect(t('createHit', 'Contoso')).toBe('Create container “Contoso”');
  });
  it('Plural nach Sprache', () => {
    setLang('en');
    expect(tn('tabsOpen', 1)).toBe('1 tab open');
    expect(tn('tabsOpen', 3)).toBe('3 tabs open');
    setLang('de');
    expect(tn('tabsOpen', 1)).toBe('1 Tab offen');
    expect(tn('tabsOpen', 0)).toBe('0 Tabs offen');
  });
  it('sortiert nach Sprache', () => {
    setLang('de');
    expect(['Zeta', 'Äpfel', 'Birne'].sort(collator().compare)).toEqual(['Äpfel', 'Birne', 'Zeta']);
  });
});
