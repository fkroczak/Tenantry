/**
 * Cookie-Speicher pro Container.
 *
 * Ohne Schutz:
 *   Persistente Cookies -> chrome.storage.local   "jar:<cid>"
 *   Session-Cookies     -> chrome.storage.session "sjar:<cid>"  (verfallen mit dem Browser)
 * Mit Schutz (Tresor, siehe vault.ts) dieselben Daten AES-GCM-verschlüsselt:
 *   chrome.storage.local "ejar:<cid>", chrome.storage.session "esjar:<cid>"
 *
 * Schutz vor Datenverlust:
 *   - Gesperrt: nichts wird geladen, nichts wird geschrieben. Der Speicher auf
 *     der Festplatte bleibt unverändert, bis wieder entsperrt wird.
 *   - Umstellungen (Schutz ein/aus) schreiben erst das neue Format, prüfen es
 *     und entfernen danach das alte. Bricht etwas ab, liegen beide Fassungen vor
 *     und werden beim nächsten Laden zusammengeführt (neuere Cookies gewinnen).
 *   - Ein nicht entschlüsselbarer Datensatz wird nie überschrieben, sondern
 *     unter "ejar-defekt:<cid>:<zeit>" aufbewahrt.
 *   - Alle Schreibvorgänge laufen nacheinander (keine Überholvorgänge).
 */
import { applyCookie, cookieKey, isExpired, type ParseOptions, type StoredCookie } from '../shared/cookies';
import { openJson, sealJson, type Sealed } from '../shared/vaultCrypto';
import { dataKey, vaultEnabled } from './vault';
import { serialQueue, warn } from './util';

const jars = new Map<string, Map<string, StoredCookie>>();
const dirty = new Set<string>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let locked = false;
const io = serialQueue();

const P_LOCAL = 'jar:';
const P_SESS = 'sjar:';
const P_ELOCAL = 'ejar:';
const P_ESESS = 'esjar:';
const aadLocal = (cid: string) => `tenantry:jar:${cid}`;
const aadSess = (cid: string) => `tenantry:sjar:${cid}`;

export const jarsLocked = (): boolean => locked;

/** Führt Cookies zusammen; bei gleichem Schlüssel gewinnt das neuere. */
export function mergeCookies(into: Map<string, StoredCookie>, list: unknown, now: number): void {
  if (!Array.isArray(list)) return;
  for (const c of list as StoredCookie[]) {
    if (!c || typeof c.name !== 'string' || isExpired(c, now)) continue;
    const k = cookieKey(c);
    const prev = into.get(k);
    if (!prev || (c.created ?? 0) >= (prev.created ?? 0)) into.set(k, c);
  }
}

export function loadJars(cids: string[]): Promise<void> {
  return io(async () => {
    if (vaultEnabled() && !dataKey()) {
      locked = true;
      jars.clear();
      dirty.clear();
      return;
    }
    locked = false;
    if (!cids.length) return;
    const key = dataKey();
    const keys = (p: string) => cids.map((c) => p + c);
    const [local, sess] = await Promise.all([
      chrome.storage.local.get([...keys(P_LOCAL), ...(key ? keys(P_ELOCAL) : [])]),
      chrome.storage.session.get([...keys(P_SESS), ...(key ? keys(P_ESESS) : [])]),
    ]);
    const now = Date.now();
    const leftovers: string[] = [];
    for (const cid of cids) {
      const m = new Map<string, StoredCookie>();
      mergeCookies(m, local[P_LOCAL + cid], now);
      mergeCookies(m, sess[P_SESS + cid], now);
      if (key) {
        if (local[P_LOCAL + cid] !== undefined || sess[P_SESS + cid] !== undefined) leftovers.push(cid);
        mergeCookies(m, await openSafe(key, local, P_ELOCAL, cid, aadLocal(cid), chrome.storage.local), now);
        mergeCookies(m, await openSafe(key, sess, P_ESESS, cid, aadSess(cid), chrome.storage.session), now);
      }
      jars.set(cid, m);
    }
    if (key && leftovers.length) {
      // Klartext aus einer unterbrochenen Umstellung: verschlüsselt sichern, dann entfernen.
      await writeJars(leftovers, key);
      await removeKeys(leftovers, P_LOCAL, P_SESS);
    }
  });
}

async function openSafe(
  key: CryptoKey,
  items: Record<string, unknown>,
  prefix: string,
  cid: string,
  aad: string,
  area: chrome.storage.StorageArea,
): Promise<StoredCookie[] | undefined> {
  const rec = items[prefix + cid] as Sealed | undefined;
  if (rec === undefined) return undefined;
  try {
    return await openJson<StoredCookie[]>(key, rec, aad);
  } catch (e) {
    warn('Verschlüsselte Anmeldungen nicht lesbar, werden aufbewahrt', cid, e);
    await area.set({ [`${prefix.slice(0, -1)}-defekt:${cid}:${Date.now()}`]: rec });
    return undefined;
  }
}

function jarOf(cid: string): Map<string, StoredCookie> {
  let m = jars.get(cid);
  if (!m) {
    m = new Map();
    jars.set(cid, m);
  }
  return m;
}

export function listCookies(cid: string, now = Date.now()): StoredCookie[] {
  if (locked) return [];
  return [...jarOf(cid).values()].filter((c) => !isExpired(c, now));
}

/** Gibt true zurück, wenn sich der Speicher geändert hat. Gesperrt: immer false. */
export function applyCookies(cid: string, cookies: StoredCookie[], opts: ParseOptions = {}): boolean {
  if (locked) return false;
  const jar = jarOf(cid);
  const now = Date.now();
  let changed = false;
  for (const c of cookies) changed = applyCookie(jar, c, now, opts) || changed;
  if (changed) scheduleSave(cid);
  return changed;
}

export function purgeExpired(now = Date.now()): string[] {
  if (locked) return [];
  const changed: string[] = [];
  for (const [cid, jar] of jars) {
    let any = false;
    for (const [k, c] of jar) {
      if (isExpired(c, now)) {
        jar.delete(k);
        any = true;
      }
    }
    if (any) {
      changed.push(cid);
      scheduleSave(cid);
    }
  }
  return changed;
}

export function deleteJar(cid: string): Promise<void> {
  return io(async () => {
    jars.delete(cid);
    dirty.delete(cid);
    await removeKeys([cid], P_LOCAL, P_SESS, P_ELOCAL, P_ESESS);
  });
}

function scheduleSave(cid: string): void {
  dirty.add(cid);
  if (saveTimer) return;
  saveTimer = setTimeout(() => void flush(), 250);
}

async function removeKeys(cids: string[], ...prefixes: string[]): Promise<void> {
  const local = prefixes.filter((p) => p === P_LOCAL || p === P_ELOCAL).flatMap((p) => cids.map((c) => p + c));
  const sess = prefixes.filter((p) => p === P_SESS || p === P_ESESS).flatMap((p) => cids.map((c) => p + c));
  await Promise.all([local.length && chrome.storage.local.remove(local), sess.length && chrome.storage.session.remove(sess)]);
}

/** Schreibt die Container im aktuellen Format (key = verschlüsselt). */
async function writeJars(cids: string[], key: CryptoKey | null, extraLocal: Record<string, unknown> = {}): Promise<void> {
  const local: Record<string, unknown> = { ...extraLocal };
  const sess: Record<string, unknown> = {};
  for (const cid of cids) {
    const all = [...jarOf(cid).values()];
    const pers = all.filter((c) => c.expires !== null);
    const ses = all.filter((c) => c.expires === null);
    if (key) {
      local[P_ELOCAL + cid] = await sealJson(key, pers, aadLocal(cid));
      sess[P_ESESS + cid] = await sealJson(key, ses, aadSess(cid));
    } else {
      local[P_LOCAL + cid] = pers;
      sess[P_SESS + cid] = ses;
    }
  }
  await Promise.all([chrome.storage.local.set(local), chrome.storage.session.set(sess)]);
}

export function flush(): Promise<void> {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  return io(async () => {
    if (locked) return;
    const cids = [...dirty];
    dirty.clear();
    if (!cids.length) return;
    const key = vaultEnabled() ? dataKey() : null;
    if (vaultEnabled() && !key) return; // nie unverschlüsselt schreiben, wenn der Schutz an ist
    await writeJars(cids, key);
  });
}

/** Sperren: Ausstehendes verschlüsselt sichern, dann alles aus dem Arbeitsspeicher entfernen. */
export function sealAndClear(): Promise<void> {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  return io(async () => {
    const key = dataKey();
    locked = true;
    const cids = [...dirty];
    dirty.clear();
    try {
      if (key && cids.length) await writeJars(cids, key);
    } finally {
      jars.clear();
    }
  });
}

async function storedCids(area: chrome.storage.StorageArea, prefixes: string[]): Promise<string[]> {
  const all = await area.get(null);
  return Object.keys(all).filter((k) => prefixes.some((p) => k.startsWith(p)));
}

/**
 * Schutz einschalten: alles verschlüsselt schreiben, gegenlesen, zusammen mit
 * den Tresor-Daten in EINEM Schreibvorgang festschreiben und erst danach den
 * Klartext löschen.
 */
export function encryptAll(key: CryptoKey, commit: Record<string, unknown>, activate: () => Promise<void>): Promise<void> {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  return io(async () => {
    if (locked) throw new Error('Gesperrt.');
    dirty.clear();
    const cids = [...jars.keys()];
    const local: Record<string, Sealed> = {};
    const sess: Record<string, Sealed> = {};
    for (const cid of cids) {
      const all = [...jarOf(cid).values()];
      local[P_ELOCAL + cid] = await sealJson(key, all.filter((c) => c.expires !== null), aadLocal(cid));
      sess[P_ESESS + cid] = await sealJson(key, all.filter((c) => c.expires === null), aadSess(cid));
    }
    // Gegenlesen, bevor irgendetwas überschrieben wird.
    for (const cid of cids) {
      const n = (await openJson<unknown[]>(key, local[P_ELOCAL + cid]!, aadLocal(cid))).length + (await openJson<unknown[]>(key, sess[P_ESESS + cid]!, aadSess(cid))).length;
      if (n !== jarOf(cid).size) throw new Error('Prüfung der verschlüsselten Daten fehlgeschlagen. Es wurde nichts geändert.');
    }
    await chrome.storage.session.set(sess);
    await chrome.storage.local.set({ ...local, ...commit });
    // Noch in derselben Warteschlange aktivieren: Ein danach laufendes flush()
    // schreibt so garantiert verschlüsselt und nie wieder Klartext.
    await activate();
    const plainLocal = await storedCids(chrome.storage.local, [P_LOCAL]);
    const plainSess = await storedCids(chrome.storage.session, [P_SESS]);
    if (plainLocal.length) await chrome.storage.local.remove(plainLocal);
    if (plainSess.length) await chrome.storage.session.remove(plainSess);
  });
}

/**
 * Schutz ausschalten: erst Klartext schreiben, dann `removeLocal` (Tresor-Daten)
 * und die verschlüsselten Fassungen entfernen.
 */
export function decryptAll(removeLocal: string[], deactivate: () => Promise<void>): Promise<void> {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  return io(async () => {
    if (locked) throw new Error('Gesperrt.');
    dirty.clear();
    await writeJars([...jars.keys()], null);
    const encLocal = await storedCids(chrome.storage.local, [P_ELOCAL]);
    const encSess = await storedCids(chrome.storage.session, [P_ESESS]);
    await chrome.storage.local.remove([...removeLocal, ...encLocal]);
    if (encSess.length) await chrome.storage.session.remove(encSess);
    await deactivate();
  });
}

/**
 * Tresor zurücksetzen (Kennwort UND Wiederherstellungsschlüssel verloren):
 * verschlüsselte Anmeldungen verwerfen. Container bleiben erhalten.
 */
export function discardEncrypted(removeLocal: string[], deactivate: () => Promise<void>): Promise<void> {
  return io(async () => {
    const encLocal = await storedCids(chrome.storage.local, [P_ELOCAL]);
    const encSess = await storedCids(chrome.storage.session, [P_ESESS]);
    await chrome.storage.local.remove([...removeLocal, ...encLocal]);
    if (encSess.length) await chrome.storage.session.remove(encSess);
    jars.clear();
    dirty.clear();
    await deactivate();
    locked = false;
  });
}
