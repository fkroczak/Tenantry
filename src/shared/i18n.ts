/**
 * Übersetzungen für Popup und Service Worker.
 *
 * Beide Wörterbücher sind fest ins Paket gebündelt: chrome.i18n.getMessage()
 * folgt immer der Browsersprache und kann die eigene Sprachwahl im Popup
 * nicht abbilden. Die Dateien unter static/_locales bleiben die einzige
 * Quelle – Chrome nutzt sie zusätzlich für Name und Beschreibung im Manifest.
 */
import de from '../../static/_locales/de/messages.json';
import en from '../../static/_locales/en/messages.json';

export type Lang = 'de' | 'en';
export type LangPref = 'auto' | Lang;
export type MsgKey = keyof typeof en;

/** Speicherort der Sprachwahl in chrome.storage.local. */
export const LANG_KEY = 'ui.lang';

const DICTS: Record<Lang, Record<string, { message: string }>> = { de, en };

let current: Lang = 'en';

export function isLangPref(v: unknown): v is LangPref {
  return v === 'auto' || v === 'de' || v === 'en';
}

/** Browsersprache: Deutsch, wenn sie mit „de“ beginnt, sonst Englisch. */
export function systemLang(): Lang {
  let ui = '';
  try {
    ui = chrome.i18n.getUILanguage();
  } catch {
    ui = typeof navigator !== 'undefined' ? navigator.language : '';
  }
  return /^de\b/i.test(ui) ? 'de' : 'en';
}

export function resolveLang(pref: LangPref): Lang {
  return pref === 'auto' ? systemLang() : pref;
}

export function setLang(lang: Lang): void {
  current = lang;
}

export function getLang(): Lang {
  return current;
}

/** Text zum Schlüssel; $1 … $9 werden durch die Argumente ersetzt. */
export function t(key: MsgKey, ...subs: (string | number)[]): string {
  const msg = DICTS[current][key]?.message ?? DICTS.en[key]?.message ?? key;
  return msg.replace(/\$([1-9])/g, (m, i: string) => {
    const v = subs[Number(i) - 1];
    return v === undefined ? m : String(v);
  });
}

/**
 * Pluralform: wählt „<basis>_one“ oder „<basis>_other“ nach den Regeln der
 * aktuellen Sprache; $1 ist die Zahl.
 */
export function tn(base: string, n: number, ...subs: (string | number)[]): string {
  const cat = new Intl.PluralRules(current).select(n);
  const key = (`${base}_${cat}` in DICTS.en ? `${base}_${cat}` : `${base}_other`) as MsgKey;
  return t(key, n, ...subs);
}

/** Sortierung nach der aktuellen Sprache. */
export function collator(): Intl.Collator {
  return new Intl.Collator(current, { sensitivity: 'base' });
}

/** Fehler mit übersetzter Meldung (in der beim Werfen aktiven Sprache). */
export class LocalizedError extends Error {
  constructor(key: MsgKey, ...subs: (string | number)[]) {
    super(t(key, ...subs));
  }
}

/** Liest die Sprachwahl und aktiviert die passende Sprache. */
export async function loadLang(): Promise<LangPref> {
  const v = (await chrome.storage.local.get(LANG_KEY))[LANG_KEY];
  const pref = isLangPref(v) ? v : 'auto';
  setLang(resolveLang(pref));
  return pref;
}
