/**
 * Kryptografie des Tresors (rein WebCrypto, ohne chrome.*: testbar in Node).
 *
 * Aufbau („Schlüssel-Slots“, wie bei BitLocker/LUKS):
 *   - Ein zufälliger Datenschlüssel (DEK, AES-256-GCM) verschlüsselt die Cookies.
 *   - Der DEK liegt nur verpackt auf der Festplatte, einmal pro Slot:
 *       password  -> Schlüssel aus dem Kennwort (PBKDF2-SHA256, 1 Mio. Runden)
 *       recovery  -> Schlüssel aus dem Wiederherstellungsschlüssel (125 Bit Zufall)
 *       webauthn  -> Schlüssel aus der WebAuthn-PRF-Erweiterung (Windows Hello,
 *                    Sicherheitsschlüssel, Passkey). Das Geheimnis entsteht im
 *                    Gerät (TPM) und nur nach Fingerabdruck, Gesicht oder PIN;
 *                    es liegt nie auf der Festplatte. Mehrere Geräte möglich.
 *     Slots lassen sich ergänzen, ohne die Daten neu zu verschlüsseln.
 *     Kennwortwechsel = nur Slot neu verpacken.
 *   - AES-GCM erkennt ein falsches Kennwort (Authentifizierung schlägt fehl)
 *     und jede Manipulation der Daten. Die „Additional Data“ bindet jeden
 *     Datensatz an seinen Zweck (z. B. Container-ID), Datensätze lassen sich
 *     also nicht unbemerkt vertauschen.
 */

export const PASSWORD_ITERATIONS = 1_000_000;
export const RECOVERY_ITERATIONS = 100_000;

export interface Sealed {
  iv: string;
  ct: string;
}

export interface Kdf {
  alg: 'PBKDF2-SHA256';
  salt: string;
  iter: number;
}

export type SecretSlotKind = 'password' | 'recovery';
export type SlotKind = SecretSlotKind | 'webauthn';

export interface SecretSlot {
  kind: SecretSlotKind;
  kdf: Kdf;
  /** Verpackter Datenschlüssel. */
  key: Sealed;
  createdAt: number;
}

export interface WebAuthnSlot {
  kind: 'webauthn';
  /** Credential-ID (Base64). */
  cred: string;
  /** PRF-Eingabe (Base64, 32 Byte), je Gerät zufällig. */
  salt: string;
  label: string;
  key: Sealed;
  createdAt: number;
}

export type Slot = SecretSlot | WebAuthnSlot;

export interface VaultMeta {
  v: 1;
  createdAt: number;
  slots: Slot[];
}

export interface PasswordSealed {
  kdf: Kdf;
  data: Sealed;
}

const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();

// ---------------------------------------------------------------------------
// Kodierung
// ---------------------------------------------------------------------------

export function toB64(u: Uint8Array): string {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromB64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function random(n: number): Uint8Array<ArrayBuffer> {
  return globalThis.crypto.getRandomValues(new Uint8Array(n));
}

// ---------------------------------------------------------------------------
// Kennwort und Wiederherstellungsschlüssel
// ---------------------------------------------------------------------------

export const PASSWORD_MIN = 10;
export const PASSWORD_MIN_DIGITS_ONLY = 12;

/** Fehlermeldung oder null, wenn das Kennwort ausreicht. */
export function checkPassword(pw: unknown): string | null {
  if (typeof pw !== 'string') return 'Kennwort fehlt.';
  const n = [...pw].length;
  if (n < PASSWORD_MIN) return `Das Kennwort muss mindestens ${PASSWORD_MIN} Zeichen lang sein.`;
  if (/^\d+$/.test(pw) && n < PASSWORD_MIN_DIGITS_ONLY) {
    return `Eine reine Zahlen-PIN muss mindestens ${PASSWORD_MIN_DIGITS_ONLY} Ziffern lang sein.`;
  }
  if (new Set(pw).size < 4) return 'Das Kennwort ist zu einfach (zu wenige verschiedene Zeichen).';
  if (n > 1024) return 'Das Kennwort ist zu lang.';
  return null;
}

function normalizePassword(pw: string): string {
  return pw.normalize('NFC');
}

/** Crockford-Base32 (ohne I, L, O, U – nicht verwechselbar). */
const RK_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const RK_LENGTH = 25; // 25 × 5 Bit = 125 Bit

export function generateRecoveryKey(): string {
  const b = random(RK_LENGTH);
  const chars = [...b].map((x) => RK_ALPHABET[x & 31]).join('');
  return chars.match(/.{5}/g)!.join('-');
}

/** Kanonische Form (Großbuchstaben, ohne Trennzeichen) oder null, wenn ungültig. */
export function normalizeRecoveryKey(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const s = input
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  if (s.length !== RK_LENGTH) return null;
  for (const ch of s) if (!RK_ALPHABET.includes(ch)) return null;
  return s;
}

// ---------------------------------------------------------------------------
// Grundoperationen
// ---------------------------------------------------------------------------

export function newKdf(iter: number): Kdf {
  return { alg: 'PBKDF2-SHA256', salt: toB64(random(16)), iter };
}

export async function deriveKey(secret: string, kdf: Kdf): Promise<CryptoKey> {
  if (kdf.alg !== 'PBKDF2-SHA256' || !Number.isInteger(kdf.iter) || kdf.iter < 10_000) {
    throw new Error('Unbekanntes Schlüsselverfahren.');
  }
  const base = await subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(kdf.salt), iterations: kdf.iter },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export function importDataKey(raw: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  return subtle.importKey('raw', raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export function newDataKey(): Uint8Array<ArrayBuffer> {
  return random(32);
}

export async function sealBytes(key: CryptoKey, data: Uint8Array<ArrayBuffer>, aad: string): Promise<Sealed> {
  const iv = random(12);
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, key, data);
  return { iv: toB64(iv), ct: toB64(new Uint8Array(ct)) };
}

/** Wirft bei falschem Schlüssel oder manipulierten Daten. */
export async function openBytes(key: CryptoKey, s: Sealed, aad: string): Promise<Uint8Array<ArrayBuffer>> {
  if (!s || typeof s.iv !== 'string' || typeof s.ct !== 'string') throw new Error('Ungültiger Datensatz.');
  const pt = await subtle.decrypt({ name: 'AES-GCM', iv: fromB64(s.iv), additionalData: enc.encode(aad) }, key, fromB64(s.ct));
  return new Uint8Array(pt);
}

export function sealJson(key: CryptoKey, value: unknown, aad: string): Promise<Sealed> {
  return sealBytes(key, enc.encode(JSON.stringify(value)), aad);
}

export async function openJson<T>(key: CryptoKey, s: Sealed, aad: string): Promise<T> {
  return JSON.parse(dec.decode(await openBytes(key, s, aad))) as T;
}

// ---------------------------------------------------------------------------
// Slots
// ---------------------------------------------------------------------------

const slotAad = (kind: SlotKind) => `tenantry:slot:${kind}`;

function slotSecret(kind: SecretSlotKind, secret: string): string | null {
  return kind === 'recovery' ? normalizeRecoveryKey(secret) : normalizePassword(secret);
}

export async function makeSlot(kind: SecretSlotKind, secret: string, dek: Uint8Array<ArrayBuffer>, iter?: number): Promise<SecretSlot> {
  const s = slotSecret(kind, secret);
  if (s === null) throw new Error('Ungültiger Wiederherstellungsschlüssel.');
  const kdf = newKdf(iter ?? (kind === 'recovery' ? RECOVERY_ITERATIONS : PASSWORD_ITERATIONS));
  const kek = await deriveKey(s, kdf);
  return { kind, kdf, key: await sealBytes(kek, dek, slotAad(kind)), createdAt: Date.now() };
}

/** Datenschlüssel aus einem Slot, oder null bei falschem Geheimnis. */
export async function openSlot(slot: SecretSlot, secret: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const s = slotSecret(slot.kind, secret);
  if (s === null) return null;
  try {
    const kek = await deriveKey(s, slot.kdf);
    const dek = await openBytes(kek, slot.key, slotAad(slot.kind));
    return dek.length === 32 ? dek : null;
  } catch {
    return null;
  }
}

export async function openMeta(meta: VaultMeta, kind: SecretSlotKind, secret: string): Promise<Uint8Array<ArrayBuffer> | null> {
  for (const slot of meta.slots) {
    if (slot.kind !== kind) continue;
    const dek = await openSlot(slot, secret);
    if (dek) return dek;
  }
  return null;
}

/** Ersetzt (oder ergänzt) den Slot einer Art. */
export async function withSlot(meta: VaultMeta, kind: SecretSlotKind, secret: string, dek: Uint8Array<ArrayBuffer>, iter?: number): Promise<VaultMeta> {
  const slot = await makeSlot(kind, secret, dek, iter);
  return { ...meta, slots: [...meta.slots.filter((s) => s.kind !== kind), slot] };
}

export async function createMeta(
  password: string,
  recoveryKey: string,
  iters: { password?: number; recovery?: number } = {},
): Promise<{ meta: VaultMeta; dek: Uint8Array<ArrayBuffer> }> {
  const pwErr = checkPassword(password);
  if (pwErr) throw new Error(pwErr);
  if (!normalizeRecoveryKey(recoveryKey)) throw new Error('Ungültiger Wiederherstellungsschlüssel.');
  const dek = newDataKey();
  const slots = [await makeSlot('password', password, dek, iters.password), await makeSlot('recovery', recoveryKey, dek, iters.recovery)];
  return { meta: { v: 1, createdAt: Date.now(), slots }, dek };
}

// ---------------------------------------------------------------------------
// WebAuthn (PRF)
// ---------------------------------------------------------------------------

const WEBAUTHN_AAD = 'tenantry:slot:webauthn';
export const MAX_WEBAUTHN_SLOTS = 5;

/** Schlüssel aus der PRF-Ausgabe (32 Byte, gleichverteilt) per HKDF-SHA256. */
async function prfKey(prf: Uint8Array<ArrayBuffer>, cred: string): Promise<CryptoKey> {
  if (prf.length < 32) throw new Error('PRF-Ergebnis zu kurz.');
  const base = await subtle.importKey('raw', prf, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: enc.encode('tenantry:webauthn:v1'), info: enc.encode(cred) },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function makeWebAuthnSlot(
  cred: string,
  salt: string,
  prf: Uint8Array<ArrayBuffer>,
  dek: Uint8Array<ArrayBuffer>,
  label: string,
): Promise<WebAuthnSlot> {
  const kek = await prfKey(prf, cred);
  return { kind: 'webauthn', cred, salt, label: label.slice(0, 60), key: await sealBytes(kek, dek, WEBAUTHN_AAD), createdAt: Date.now() };
}

export async function openWebAuthn(meta: VaultMeta, cred: string, prf: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer> | null> {
  const slot = meta.slots.find((s): s is WebAuthnSlot => s.kind === 'webauthn' && s.cred === cred);
  if (!slot) return null;
  try {
    const dek = await openBytes(await prfKey(prf, cred), slot.key, WEBAUTHN_AAD);
    return dek.length === 32 ? dek : null;
  } catch {
    return null;
  }
}

export function withWebAuthnSlot(meta: VaultMeta, slot: WebAuthnSlot): VaultMeta {
  const others = meta.slots.filter((s) => !(s.kind === 'webauthn' && s.cred === slot.cred));
  if (others.filter((s) => s.kind === 'webauthn').length >= MAX_WEBAUTHN_SLOTS) {
    throw new Error(`Höchstens ${MAX_WEBAUTHN_SLOTS} Geräte. Bitte zuerst eines entfernen.`);
  }
  return { ...meta, slots: [...others, slot] };
}

export function withoutWebAuthnSlot(meta: VaultMeta, cred: string): VaultMeta {
  return { ...meta, slots: meta.slots.filter((s) => !(s.kind === 'webauthn' && s.cred === cred)) };
}

export function webAuthnSlots(meta: VaultMeta | null): WebAuthnSlot[] {
  return (meta?.slots ?? []).filter((s): s is WebAuthnSlot => s.kind === 'webauthn');
}

export function isVaultMeta(x: unknown): x is VaultMeta {
  const m = x as VaultMeta;
  return !!m && m.v === 1 && Array.isArray(m.slots) && m.slots.length > 0;
}

// ---------------------------------------------------------------------------
// Mit Kennwort verschlüsselte Daten (Sicherungsdatei)
// ---------------------------------------------------------------------------

export async function sealWithPassword(value: unknown, password: string, aad: string, iter = PASSWORD_ITERATIONS): Promise<PasswordSealed> {
  const kdf = newKdf(iter);
  const key = await deriveKey(normalizePassword(password), kdf);
  return { kdf, data: await sealJson(key, value, aad) };
}

/** null bei falschem Kennwort. */
export async function openWithPassword<T>(p: PasswordSealed, password: string, aad: string): Promise<T | null> {
  try {
    const key = await deriveKey(normalizePassword(password), p.kdf);
    return await openJson<T>(key, p.data, aad);
  } catch {
    return null;
  }
}
