/**
 * Windows Hello / Passkey über WebAuthn mit der PRF-Erweiterung.
 *
 * Die PRF-Erweiterung liefert pro Gerät und Eingabe („salt“) immer denselben
 * 32-Byte-Wert, berechnet IM Gerät (TPM, Sicherheitsschlüssel) und nur nach
 * Benutzerprüfung (Fingerabdruck, Gesicht, PIN). Daraus leitet der
 * Hintergrunddienst den Schlüssel für den Tresor-Slot ab. Es gibt keinen
 * Server: Die Signatur wird nicht gebraucht, nur der PRF-Wert.
 *
 * RP-ID ist die Erweiterungs-ID (fest über manifest.key), die Geräte-Einträge
 * gehören also genau zu dieser Erweiterung.
 */
import { fromB64, toB64 } from '../shared/vaultCrypto';

const bytes = (b: ArrayBuffer | ArrayBufferView): Uint8Array<ArrayBuffer> =>
  b instanceof ArrayBuffer ? new Uint8Array(b) : new Uint8Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
const b64url = (u: Uint8Array) => toB64(u).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export const NO_PRF =
  'Dieses Gerät bzw. diese Windows-Version kann für Tenantry keinen Schlüssel erzeugen (WebAuthn-Erweiterung „PRF“ fehlt). ' +
  'Abhilfe: Windows und Chrome aktualisieren, oder einen Sicherheitsschlüssel (z. B. YubiKey 5) bzw. einen Passkey auf dem Smartphone verwenden.';

export function webAuthnSupported(): boolean {
  return typeof PublicKeyCredential !== 'undefined' && !!navigator.credentials;
}

export function friendlyError(e: unknown): string {
  const name = (e as { name?: string })?.name;
  if (name === 'NotAllowedError') return 'Abgebrochen oder Zeit abgelaufen. Bitte erneut versuchen.';
  if (name === 'InvalidStateError') return 'Dieses Gerät ist bereits für Tenantry eingerichtet.';
  if (name === 'SecurityError') return 'Windows Hello ist in diesem Fenster nicht erlaubt. Bitte über das Tenantry-Symbol entsperren.';
  return e instanceof Error ? e.message : String(e);
}

function prfFirst(cred: PublicKeyCredential): Uint8Array<ArrayBuffer> | null {
  const ext = cred.getClientExtensionResults() as { prf?: { enabled?: boolean; results?: { first?: ArrayBuffer | ArrayBufferView } } };
  const first = ext.prf?.results?.first;
  return first ? bytes(first) : null;
}

/** Neues Gerät anlegen. Liefert Credential-ID, PRF-Eingabe und PRF-Ergebnis (Base64). */
export async function registerDevice(existingIds: string[]): Promise<{ credentialId: string; salt: string; prf: string }> {
  if (!webAuthnSupported()) throw new Error('WebAuthn ist in diesem Browser nicht verfügbar.');
  const salt = random(32);
  const cred = (await navigator.credentials.create({
    publicKey: {
      rp: { name: 'Tenantry' },
      user: { id: random(16), name: 'Tenantry', displayName: 'Tenantry – Schutz der Anmeldungen' },
      challenge: random(32),
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 }, // ES256
        { type: 'public-key', alg: -257 }, // RS256 (Windows Hello)
      ],
      authenticatorSelection: { userVerification: 'required', residentKey: 'discouraged' },
      excludeCredentials: existingIds.map((id) => ({ type: 'public-key' as const, id: fromB64(id) })),
      hints: ['client-device'],
      extensions: { prf: { eval: { first: salt } } },
      timeout: 120_000,
    } as PublicKeyCredentialCreationOptions,
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error('Abgebrochen.');
  const ext = cred.getClientExtensionResults() as { prf?: { enabled?: boolean } };
  const credentialId = toB64(bytes(cred.rawId));
  let prf = prfFirst(cred);
  if (!prf) {
    // Manche Geräte liefern den PRF-Wert erst bei der Anmeldung.
    if (ext.prf?.enabled === false) throw new Error(NO_PRF);
    prf = (await assertRaw([{ id: credentialId, salt: toB64(salt) }])).prf;
  }
  return { credentialId, salt: toB64(salt), prf: toB64(prf) };
}

async function assertRaw(devices: { id: string; salt: string }[]): Promise<{ id: string; prf: Uint8Array<ArrayBuffer> }> {
  if (!webAuthnSupported()) throw new Error('WebAuthn ist in diesem Browser nicht verfügbar.');
  if (!devices.length) throw new Error('Kein Gerät eingerichtet.');
  const evalByCredential = Object.fromEntries(devices.map((d) => [b64url(fromB64(d.id)), { first: fromB64(d.salt) }]));
  const cred = (await navigator.credentials.get({
    publicKey: {
      challenge: random(32),
      allowCredentials: devices.map((d) => ({ type: 'public-key' as const, id: fromB64(d.id) })),
      userVerification: 'required',
      extensions: { prf: { evalByCredential } },
      timeout: 120_000,
    } as PublicKeyCredentialRequestOptions,
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error('Abgebrochen.');
  const prf = prfFirst(cred);
  if (!prf) throw new Error(NO_PRF);
  return { id: toB64(bytes(cred.rawId)), prf };
}

/** Anmelden mit einem eingerichteten Gerät. Liefert das Geheimnis für vault:unlock. */
export async function assertDevice(devices: { id: string; salt: string }[]): Promise<string> {
  const { id, prf } = await assertRaw(devices);
  return JSON.stringify({ id, prf: toB64(prf) });
}

/** Name für das Gerät in der Liste. */
export function defaultDeviceLabel(): string {
  const p = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform || navigator.platform || '';
  const when = new Date().toLocaleDateString();
  return /win/i.test(p) ? `Windows Hello (${when})` : `Passkey (${when})`;
}
