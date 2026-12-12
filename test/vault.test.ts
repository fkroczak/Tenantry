import { describe, expect, it } from 'vitest';
import { mergeCookies } from '../src/background/jar';
import { waitAfter } from '../src/background/vault';
import type { StoredCookie } from '../src/shared/cookies';
import {
  checkPassword,
  createMeta,
  generateRecoveryKey,
  importDataKey,
  normalizeRecoveryKey,
  openJson,
  openMeta,
  openWithPassword,
  sealJson,
  sealWithPassword,
  withSlot,
} from '../src/shared/vaultCrypto';

// Wenige Runden, damit die Tests schnell bleiben (Produktiv: 1 Mio. / 100 000).
const FAST = { password: 10_000, recovery: 10_000 };
const PW = 'Kaffee Fahrrad Wolke 7';

describe('Kennwort-Regeln', () => {
  it('verlangt Länge und Vielfalt', () => {
    expect(checkPassword('kurz')).toMatch(/mindestens 10/);
    expect(checkPassword('1234567890')).toMatch(/12 Ziffern/);
    expect(checkPassword('123456789012')).toBeNull();
    expect(checkPassword('aaaaaaaaaaaa')).toMatch(/zu einfach/);
    expect(checkPassword(PW)).toBeNull();
    expect(checkPassword(undefined)).toBe('Kennwort fehlt.');
  });
});

describe('Wiederherstellungsschlüssel', () => {
  it('hat 25 Zeichen in 5er-Gruppen ohne verwechselbare Zeichen', () => {
    const k = generateRecoveryKey();
    expect(k).toMatch(/^[0-9A-HJKMNP-TV-Z]{5}(-[0-9A-HJKMNP-TV-Z]{5}){4}$/);
    expect(generateRecoveryKey()).not.toBe(k);
  });
  it('toleriert Kleinschreibung, Leerzeichen und O/0, I/L/1', () => {
    const k = generateRecoveryKey();
    const canonical = normalizeRecoveryKey(k)!;
    expect(normalizeRecoveryKey(` ${k.toLowerCase().replace(/-/g, ' ')} `)).toBe(canonical);
    expect(normalizeRecoveryKey('OOOOO-IIIII-LLLLL-00000-11111')).toBe('0000011111111110000011111');
    expect(normalizeRecoveryKey('ABCDE')).toBeNull();
    expect(normalizeRecoveryKey('UUUUU-UUUUU-UUUUU-UUUUU-UUUUU')).toBeNull();
  });
});

describe('Tresor-Slots', () => {
  it('Kennwort und Wiederherstellungsschlüssel öffnen denselben Datenschlüssel', async () => {
    const rk = generateRecoveryKey();
    const { meta, dek } = await createMeta(PW, rk, FAST);
    expect(meta.slots.map((s) => s.kind)).toEqual(['password', 'recovery']);
    expect(await openMeta(meta, 'password', PW)).toEqual(dek);
    expect(await openMeta(meta, 'recovery', rk.toLowerCase())).toEqual(dek);
  });

  it('falsches Kennwort / falscher Schlüssel -> null, keine Ausnahme', async () => {
    const { meta } = await createMeta(PW, generateRecoveryKey(), FAST);
    expect(await openMeta(meta, 'password', PW + 'x')).toBeNull();
    expect(await openMeta(meta, 'recovery', generateRecoveryKey())).toBeNull();
    // Kennwort im Wiederherstellungs-Slot ausprobieren bringt nichts.
    expect(await openMeta(meta, 'recovery', PW)).toBeNull();
  });

  it('Kennwortwechsel tauscht nur den Slot, die Daten bleiben lesbar', async () => {
    const rk = generateRecoveryKey();
    const { meta, dek } = await createMeta(PW, rk, FAST);
    const key = await importDataKey(dek);
    const rec = await sealJson(key, [{ name: 'ESTSAUTH' }], 'tenantry:jar:c1');
    const next = await withSlot(meta, 'password', 'Neues Kennwort 2026', dek, FAST.password);
    expect(next.slots.filter((s) => s.kind === 'password')).toHaveLength(1);
    expect(await openMeta(next, 'password', PW)).toBeNull();
    const dek2 = await openMeta(next, 'password', 'Neues Kennwort 2026');
    expect(await openJson(await importDataKey(dek2!), rec, 'tenantry:jar:c1')).toEqual([{ name: 'ESTSAUTH' }]);
    // Wiederherstellungsschlüssel gilt weiter.
    expect(await openMeta(next, 'recovery', rk)).toEqual(dek);
  });

  it('erkennt manipulierte und vertauschte Datensätze', async () => {
    const { dek } = await createMeta(PW, generateRecoveryKey(), FAST);
    const key = await importDataKey(dek);
    const rec = await sealJson(key, ['geheim'], 'tenantry:jar:A');
    // Datensatz von Container A als Container B ausgeben:
    await expect(openJson(key, rec, 'tenantry:jar:B')).rejects.toThrow();
    // Ein Bit im Chiffrat kippen:
    const bytes = Uint8Array.from(atob(rec.ct), (c) => c.charCodeAt(0));
    bytes[0]! ^= 1;
    const tampered = { ...rec, ct: btoa(String.fromCharCode(...bytes)) };
    await expect(openJson(key, tampered, 'tenantry:jar:A')).rejects.toThrow();
    // Klartext steht nirgends im Datensatz.
    expect(JSON.stringify(rec)).not.toContain('geheim');
  });

  it('lehnt zu schwache Schlüsselparameter ab', async () => {
    const { meta } = await createMeta(PW, generateRecoveryKey(), FAST);
    const weak = { ...meta, slots: meta.slots.map((s) => ({ ...s, kdf: { ...s.kdf, iter: 1 } })) };
    expect(await openMeta(weak, 'password', PW)).toBeNull();
  });
});

describe('Sicherung mit Kennwort', () => {
  it('ver- und entschlüsselt, falsches Kennwort -> null', async () => {
    const data = { c1: [{ name: 'ESTSAUTHPERSISTENT', value: 'token' }] };
    const sealed = await sealWithPassword(data, PW, 'tenantry:backup:cookies', 10_000);
    expect(JSON.stringify(sealed)).not.toContain('token');
    expect(await openWithPassword(sealed, PW, 'tenantry:backup:cookies')).toEqual(data);
    expect(await openWithPassword(sealed, 'falsch falsch', 'tenantry:backup:cookies')).toBeNull();
  });
});

describe('Bremse gegen Durchprobieren', () => {
  it('5 Versuche frei, dann verdoppelnd bis 15 min', () => {
    expect(waitAfter(4)).toBe(0);
    expect(waitAfter(5)).toBe(30_000);
    expect(waitAfter(6)).toBe(60_000);
    expect(waitAfter(20)).toBe(15 * 60 * 1000);
  });
});

describe('Zusammenführen (unterbrochene Umstellung)', () => {
  const ck = (value: string, created: number): StoredCookie => ({
    name: 'ESTSAUTH',
    value,
    domain: 'login.microsoftonline.com',
    hostOnly: true,
    path: '/',
    secure: true,
    httpOnly: true,
    sameSite: 'none',
    expires: null,
    created,
  });
  it('neueres Cookie gewinnt, abgelaufene fallen weg', () => {
    const m = new Map<string, StoredCookie>();
    mergeCookies(m, [ck('alt', 1)], 100);
    mergeCookies(m, [ck('neu', 2)], 100);
    mergeCookies(m, [ck('älter', 0)], 100);
    expect([...m.values()].map((c) => c.value)).toEqual(['neu']);
    mergeCookies(m, [{ ...ck('x', 3), name: 'abgelaufen', expires: 50 }], 100);
    expect(m.size).toBe(1);
    mergeCookies(m, 'kaputt', 100);
    expect(m.size).toBe(1);
  });
});
