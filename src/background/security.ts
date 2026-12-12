/**
 * Schutz der Anmeldungen: Einrichten, Sperren, Entsperren, automatische Sperre.
 *
 * Gesperrt bedeutet:
 *   - kein Datenschlüssel im Speicher, Cookies nur verschlüsselt auf der Platte
 *   - DNR-Regeln blockieren alle Anfragen der Container-Tabs (dnr.ts/rules.ts)
 *   - Offene Seiten bleiben stehen und werden von einer Überlagerung verdeckt
 *     (Content-Script, darin die Sperrseite als iframe). Ungespeicherte
 *     Eingaben (z. B. ein Mail-Entwurf) gehen so nicht verloren.
 *   - Neue Seitenaufrufe landen auf der Sperrseite (lock.html?u=<Adresse>) und
 *     kehren nach dem Entsperren automatisch dorthin zurück.
 */
import {
  checkPassword,
  createMeta,
  fromB64,
  importDataKey,
  makeWebAuthnSlot,
  normalizeRecoveryKey,
  withoutWebAuthnSlot,
  withSlot,
  withWebAuthnSlot,
  type SecretSlotKind,
  type SlotKind,
} from '../shared/vaultCrypto';
import type { LockPush, VaultSettings } from '../shared/types';
import { urlInScope } from '../shared/scope';
import { syncTabs } from './dnr';
import { decryptAll, discardEncrypted, encryptAll, flush, loadJars, sealAndClear } from './jar';
import { state } from './state';
import { showUpdateBadge } from './update';
import { log, serialQueue, warn } from './util';
import {
  activate,
  clearRecovered,
  deactivate,
  forgetKey,
  getMeta,
  getSettings,
  isLocked,
  META_KEY,
  recoveredDataKey,
  saveMeta,
  saveSettings,
  unlockWith,
  vaultEnabled,
  verify,
} from './vault';

/** Sperren, Entsperren und Umstellungen laufen strikt nacheinander. */
const run = serialQueue();

export const LOCK_PAGE = 'lock.html';
export const lockPageUrl = (): string => chrome.runtime.getURL(LOCK_PAGE);

export function lockUrlFor(url: string): string {
  return `${lockPageUrl()}?u=${encodeURIComponent(url)}`;
}

/** Ursprüngliche Adresse aus einer Sperrseiten-URL (nur M365-Adressen). */
export function returnUrlOf(lockUrl: string | undefined): string | null {
  if (!lockUrl || !lockUrl.startsWith(lockPageUrl())) return null;
  try {
    const u = new URL(lockUrl).searchParams.get('u');
    return u && urlInScope(u) ? u : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Sperren / Entsperren
// ---------------------------------------------------------------------------

export function lockNow(reason: string): Promise<void> {
  return run(() => lockNowInner(reason));
}

async function lockNowInner(reason: string): Promise<void> {
  if (!vaultEnabled() || isLocked()) return;
  log('Sperre', reason);
  await sealAndClear();
  await forgetKey();
  await syncTabs([...state.tabs.keys()]);
  await sendTabsToLockPage();
  await showUpdateBadge();
}

async function sendTabsToLockPage(): Promise<void> {
  const msg: LockPush = { type: 'bg:lock', locked: true };
  for (const tabId of state.tabs.keys()) {
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    // Verworfene Tabs (discarded) laden erst beim Anklicken; dann greift onBeforeNavigate.
    if (!tab || tab.discarded || !urlInScope(tab.url)) continue;
    // Seite stehen lassen und verdecken. Nur wenn die Seite nicht antwortet
    // (kein Content-Script, z. B. Fehlerseite), auf die Sperrseite wechseln.
    const shown = await chrome.tabs.sendMessage(tabId, msg, { frameId: 0 }).then((r) => r === true, () => false);
    if (!shown) await chrome.tabs.update(tabId, { url: lockUrlFor(tab.url!) }).catch(() => undefined);
  }
}

/** Container-Tab will (gesperrt) eine M365-Seite laden: auf die Sperrseite umleiten. */
export function redirectIfLocked(tabId: number, frameId: number, url: string): void {
  if (frameId !== 0 || !isLocked() || !state.tabs.has(tabId) || !urlInScope(url)) return;
  void chrome.tabs.update(tabId, { url: lockUrlFor(url) }).catch(() => undefined);
}

export function unlock(kind: SlotKind, secret: unknown): Promise<void> {
  return run(() => unlockInner(kind, secret));
}

async function unlockInner(kind: SlotKind, secret: unknown): Promise<void> {
  const changed = await unlockWith(kind, secret);
  if (!changed) return;
  await afterUnlock();
}

async function afterUnlock(): Promise<void> {
  await loadJars(state.containers.map((c) => c.id));
  await syncTabs([...state.tabs.keys()]);
  await showUpdateBadge();
  const msg: LockPush = { type: 'bg:lock', locked: false };
  for (const tabId of state.tabs.keys()) chrome.tabs.sendMessage(tabId, msg, { frameId: 0 }).catch(() => undefined);
  // Sperrseiten zurück auf ihre ursprüngliche Seite.
  for (const tab of await chrome.tabs.query({})) {
    const back = returnUrlOf(tab.url);
    if (tab.id !== undefined && back) await chrome.tabs.update(tab.id, { url: back }).catch(() => undefined);
  }
}

// ---------------------------------------------------------------------------
// Einrichten / ändern / ausschalten
// ---------------------------------------------------------------------------

export function enable(password: unknown, recoveryKey: unknown): Promise<void> {
  return run(() => enableInner(password, recoveryKey));
}

async function enableInner(password: unknown, recoveryKey: unknown): Promise<void> {
  if (vaultEnabled()) throw new Error('Der Schutz ist bereits eingerichtet.');
  const err = checkPassword(password);
  if (err) throw new Error(err);
  if (!normalizeRecoveryKey(recoveryKey)) throw new Error('Ungültiger Wiederherstellungsschlüssel.');
  await flush();
  const { meta, dek } = await createMeta(password as string, recoveryKey as string);
  const key = await importDataKey(dek);
  // Verschlüsseln, gegenlesen, mit den Tresor-Daten festschreiben, Klartext löschen.
  await encryptAll(key, { [META_KEY]: meta }, () => activate(meta, dek));
  log('Schutz eingerichtet');
}

export function changePassword(kind: SecretSlotKind, current: unknown, next: unknown): Promise<void> {
  return run(() => changePasswordInner(kind, current, next));
}

async function changePasswordInner(kind: SecretSlotKind, current: unknown, next: unknown): Promise<void> {
  const err = checkPassword(next);
  if (err) throw new Error(err);
  // Direkt nach dem Entsperren mit dem Wiederherstellungsschlüssel (auch auf
  // der Sperrseite) genügt der entsperrte Zustand.
  const recovered = kind === 'recovery' && !current ? await recoveredDataKey() : null;
  const dek = recovered ?? (await verify(kind, current));
  await saveMeta(await withSlot(getMeta()!, 'password', next as string, dek));
  await clearRecovered();
}

export function newRecoveryKey(current: unknown, recoveryKey: unknown): Promise<void> {
  return run(() => newRecoveryKeyInner(current, recoveryKey));
}

async function newRecoveryKeyInner(current: unknown, recoveryKey: unknown): Promise<void> {
  if (!normalizeRecoveryKey(recoveryKey)) throw new Error('Ungültiger Wiederherstellungsschlüssel.');
  const dek = await verify('password', current);
  await saveMeta(await withSlot(getMeta()!, 'recovery', recoveryKey as string, dek));
}

// ---------------------------------------------------------------------------
// Windows Hello / Passkey (WebAuthn PRF)
// ---------------------------------------------------------------------------

/**
 * Gerät hinzufügen. Verlangt das Kennwort: Wer nur an einem entsperrten
 * Rechner sitzt, soll kein eigenes Gerät als dauerhaften Zugang eintragen können.
 * Die Seite hat die PRF-Ausgabe zuvor per navigator.credentials erzeugt.
 */
export function addDevice(password: unknown, credentialId: unknown, salt: unknown, prf: unknown, label: unknown): Promise<void> {
  return run(async () => {
    if (typeof credentialId !== 'string' || typeof salt !== 'string' || typeof prf !== 'string' || !credentialId) {
      throw new Error('Ungültige Anfrage.');
    }
    const prfBytes = fromB64(prf);
    if (prfBytes.length !== 32 || fromB64(salt).length !== 32) throw new Error('Das Gerät hat keinen gültigen Schlüssel geliefert.');
    const dek = await verify('password', password);
    const slot = await makeWebAuthnSlot(credentialId, salt, prfBytes, dek, typeof label === 'string' && label.trim() ? label.trim() : 'Windows Hello');
    await saveMeta(withWebAuthnSlot(getMeta()!, slot));
  });
}

export function removeDevice(credentialId: unknown): Promise<void> {
  return run(async () => {
    if (isLocked()) throw new Error('Gesperrt.');
    if (typeof credentialId !== 'string') throw new Error('Ungültige Anfrage.');
    await saveMeta(withoutWebAuthnSlot(getMeta()!, credentialId));
  });
}

export async function verifyPassword(password: unknown): Promise<void> {
  await verify('password', password);
}

export function disable(current: unknown): Promise<void> {
  return run(() => disableInner(current));
}

async function disableInner(current: unknown): Promise<void> {
  await verify('password', current);
  if (isLocked()) {
    // Mit richtigem Kennwort, aber gesperrt: erst entsperren (lädt die Daten).
    await unlockInner('password', current);
  }
  await decryptAll([META_KEY], deactivate);
  await showUpdateBadge();
  log('Schutz ausgeschaltet');
}

/** Letzter Ausweg ohne Kennwort und Wiederherstellungsschlüssel. */
export function reset(confirm: unknown): Promise<void> {
  return run(() => resetInner(confirm));
}

async function resetInner(confirm: unknown): Promise<void> {
  if (confirm !== 'ZURÜCKSETZEN') throw new Error('Zur Bestätigung „ZURÜCKSETZEN“ eingeben.');
  if (!vaultEnabled()) return;
  // Entsperrt gibt es keinen Grund, Anmeldungen zu verwerfen: dann „Schutz ausschalten“.
  if (!isLocked()) throw new Error('Tenantry ist entsperrt. Zum Ausschalten bitte „Schutz ausschalten“ verwenden.');
  await discardEncrypted([META_KEY, 'vault:fails'], deactivate);
  await afterUnlock();
  warn('Tresor zurückgesetzt, verschlüsselte Anmeldungen verworfen');
}

// ---------------------------------------------------------------------------
// Automatische Sperre
// ---------------------------------------------------------------------------

export function applyIdleSettings(s: VaultSettings = getSettings()): void {
  // Erkennung in Sekunden (Chrome: mind. 15). Bei „nie“ trotzdem setzen, Ereignis wird ignoriert.
  chrome.idle.setDetectionInterval(Math.max(15, (s.idleMinutes || 240) * 60));
}

export async function updateSettings(next: Partial<VaultSettings>): Promise<VaultSettings> {
  const s = await saveSettings(next);
  applyIdleSettings(s);
  return s;
}

export function onIdleState(st: string): void {
  const s = getSettings();
  if (st === 'locked' && s.lockOnScreenLock) void lockNow('Bildschirmsperre');
  else if (st === 'idle' && s.idleMinutes > 0) void lockNow(`${s.idleMinutes} Min. inaktiv`);
}
