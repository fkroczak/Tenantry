/**
 * Zustand des Tresors im Service Worker.
 *
 *   chrome.storage.local   "vault:meta"      verpackte Schlüssel (Slots), siehe shared/vaultCrypto.ts
 *   chrome.storage.local   "vault:settings"  automatische Sperre
 *   chrome.storage.local   "vault:fails"     Fehlversuche (Bremse gegen Durchprobieren)
 *   chrome.storage.session "vault:key"       Datenschlüssel, solange entsperrt
 *
 * chrome.storage.session liegt nur im Arbeitsspeicher und ist für
 * Content-Scripts nicht lesbar. Der Schlüssel überlebt damit das Schlafen des
 * Service Workers, aber keinen Browser-Neustart und kein Neuladen der
 * Erweiterung: danach ist Tenantry wieder gesperrt.
 */
import { fromB64, importDataKey, isVaultMeta, openMeta, openWebAuthn, toB64, webAuthnSlots, type SlotKind, type VaultMeta } from '../shared/vaultCrypto';
import type { VaultSettings, VaultStatus } from '../shared/types';

const K_META = 'vault:meta';
const K_SETTINGS = 'vault:settings';
const K_FAILS = 'vault:fails';
const K_KEY = 'vault:key';
const K_RECOVERED = 'vault:recovered';
/** So lange darf nach dem Entsperren per Wiederherstellungsschlüssel ein neues Kennwort ohne erneute Eingabe gesetzt werden. */
const RECOVERED_WINDOW_MS = 15 * 60 * 1000;

export const DEFAULT_SETTINGS: VaultSettings = { idleMinutes: 30, lockOnScreenLock: true };
export const IDLE_CHOICES = [0, 5, 15, 30, 60, 120, 240, 480] as const;

let meta: VaultMeta | null = null;
let key: CryptoKey | null = null;
let settings: VaultSettings = { ...DEFAULT_SETTINGS };

export async function initVault(): Promise<void> {
  const local = await chrome.storage.local.get([K_META, K_SETTINGS]);
  meta = isVaultMeta(local[K_META]) ? local[K_META] : null;
  settings = sanitizeSettings(local[K_SETTINGS]);
  key = null;
  if (!meta) return;
  const raw = (await chrome.storage.session.get(K_KEY))[K_KEY];
  if (typeof raw === 'string') {
    try {
      key = await importDataKey(fromB64(raw));
    } catch {
      key = null;
    }
  }
}

export const vaultEnabled = (): boolean => meta !== null;
export const isLocked = (): boolean => meta !== null && key === null;
export const dataKey = (): CryptoKey | null => key;
export const getMeta = (): VaultMeta | null => meta;
export const getSettings = (): VaultSettings => ({ ...settings });

export function sanitizeSettings(x: unknown): VaultSettings {
  const s = (x ?? {}) as Partial<VaultSettings>;
  const idle = (IDLE_CHOICES as readonly number[]).includes(s.idleMinutes as number) ? (s.idleMinutes as number) : DEFAULT_SETTINGS.idleMinutes;
  return { idleMinutes: idle, lockOnScreenLock: typeof s.lockOnScreenLock === 'boolean' ? s.lockOnScreenLock : DEFAULT_SETTINGS.lockOnScreenLock };
}

export async function saveSettings(next: Partial<VaultSettings>): Promise<VaultSettings> {
  settings = sanitizeSettings({ ...settings, ...next });
  await chrome.storage.local.set({ [K_SETTINGS]: settings });
  return getSettings();
}

/** Nach dem Einrichten (Meta liegt bereits gespeichert vor). */
export async function activate(m: VaultMeta, dek: Uint8Array<ArrayBuffer>): Promise<void> {
  meta = m;
  key = await importDataKey(dek);
  await chrome.storage.session.set({ [K_KEY]: toB64(dek) });
}

/** Nach dem Ausschalten (Meta wurde bereits entfernt). */
export async function deactivate(): Promise<void> {
  meta = null;
  key = null;
  await chrome.storage.session.remove(K_KEY);
}

/** Sperren: Schlüssel aus dem Arbeitsspeicher entfernen. */
export async function forgetKey(): Promise<void> {
  key = null;
  await chrome.storage.session.remove([K_KEY, K_RECOVERED]);
}

async function recoveredAt(): Promise<number | null> {
  const t = (await chrome.storage.session.get(K_RECOVERED))[K_RECOVERED];
  return typeof t === 'number' && Date.now() - t < RECOVERED_WINDOW_MS && key ? t : null;
}

/** Datenschlüssel, falls kürzlich mit dem Wiederherstellungsschlüssel entsperrt wurde. */
export async function recoveredDataKey(): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!(await recoveredAt())) return null;
  const raw = (await chrome.storage.session.get(K_KEY))[K_KEY];
  return typeof raw === 'string' ? fromB64(raw) : null;
}

export async function clearRecovered(): Promise<void> {
  await chrome.storage.session.remove(K_RECOVERED);
}

export async function saveMeta(m: VaultMeta): Promise<void> {
  await chrome.storage.local.set({ [K_META]: m });
  meta = m;
}

export const META_KEY = K_META;

// ---------------------------------------------------------------------------
// Fehlversuche
// ---------------------------------------------------------------------------

interface Fails {
  n: number;
  last: number;
}

const FREE_ATTEMPTS = 5;
const MAX_WAIT_MS = 15 * 60 * 1000;

/** Wartezeit nach `n` Fehlversuchen: 5 frei, dann 30 s, 1 min, 2 min … höchstens 15 min. */
export function waitAfter(n: number): number {
  if (n < FREE_ATTEMPTS) return 0;
  return Math.min(MAX_WAIT_MS, 30_000 * 2 ** (n - FREE_ATTEMPTS));
}

async function getFails(): Promise<Fails> {
  const f = (await chrome.storage.local.get(K_FAILS))[K_FAILS] as Partial<Fails> | undefined;
  return { n: typeof f?.n === 'number' ? f.n : 0, last: typeof f?.last === 'number' ? f.last : 0 };
}

export async function retryAt(): Promise<number | null> {
  const f = await getFails();
  const at = f.last + waitAfter(f.n);
  return at > Date.now() ? at : null;
}

/**
 * Prüft ein Geheimnis und liefert den Datenschlüssel (oder wirft mit
 * verständlicher Meldung). Fehlversuche werden gebremst.
 */
export async function verify(kind: SlotKind, secret: unknown): Promise<Uint8Array<ArrayBuffer>> {
  if (!meta) throw new Error('Der Schutz ist nicht eingerichtet.');
  if (typeof secret !== 'string' || !secret) {
    throw new Error(kind === 'recovery' ? 'Wiederherstellungsschlüssel fehlt.' : kind === 'webauthn' ? 'Windows Hello hat nichts geliefert.' : 'Kennwort fehlt.');
  }
  const wait = await retryAt();
  if (wait) throw new Error(`Zu viele Fehlversuche. Bitte in ${Math.ceil((wait - Date.now()) / 1000)} s erneut versuchen.`);
  const dek = kind === 'webauthn' ? await openWebAuthnSecret(secret) : await openMeta(meta, kind, secret);
  if (!dek) {
    const f = await getFails();
    await chrome.storage.local.set({ [K_FAILS]: { n: f.n + 1, last: Date.now() } });
    throw new Error(
      kind === 'recovery'
        ? 'Wiederherstellungsschlüssel ist falsch.'
        : kind === 'webauthn'
          ? 'Dieses Gerät ist für Tenantry nicht (mehr) eingerichtet.'
          : 'Kennwort ist falsch.',
    );
  }
  await chrome.storage.local.remove(K_FAILS);
  return dek;
}

/** WebAuthn-Geheimnis: JSON { id: Credential-ID, prf: PRF-Ergebnis } (beides Base64). */
async function openWebAuthnSecret(secret: string): Promise<Uint8Array<ArrayBuffer> | null> {
  try {
    const { id, prf } = JSON.parse(secret) as { id?: unknown; prf?: unknown };
    if (typeof id !== 'string' || typeof prf !== 'string') return null;
    return await openWebAuthn(meta!, id, fromB64(prf));
  } catch {
    return null;
  }
}

/** Öffentliche Angaben für navigator.credentials.get (Credential-IDs und PRF-Eingaben). */
export function webAuthnOptions(): { id: string; salt: string }[] {
  return webAuthnSlots(meta).map((s) => ({ id: s.cred, salt: s.salt }));
}

/** Entsperren. Liefert false, wenn bereits entsperrt war. */
export async function unlockWith(kind: SlotKind, secret: unknown): Promise<boolean> {
  if (!isLocked()) {
    // Trotzdem prüfen: wer das Kennwort nicht kennt, erfährt nichts.
    await verify(kind, secret);
    if (kind === 'recovery' && key) await chrome.storage.session.set({ [K_RECOVERED]: Date.now() });
    return false;
  }
  const dek = await verify(kind, secret);
  key = await importDataKey(dek);
  await chrome.storage.session.set({ [K_KEY]: toB64(dek), ...(kind === 'recovery' ? { [K_RECOVERED]: Date.now() } : {}) });
  return true;
}

export async function status(): Promise<VaultStatus> {
  return {
    enabled: vaultEnabled(),
    locked: isLocked(),
    ...getSettings(),
    retryAt: meta ? await retryAt() : null,
    mustSetPassword: meta ? (await recoveredAt()) !== null : false,
    devices: webAuthnSlots(meta).map((s) => ({ id: s.cred, label: s.label, createdAt: s.createdAt })),
  };
}
