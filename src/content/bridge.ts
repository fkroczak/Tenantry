/**
 * ISOLATED-World-Content-Script: Vermittler zwischen der Seite (MAIN-World)
 * und dem Service Worker. Die MAIN-World hat keinen Zugriff auf chrome.*.
 */
import type { CookieTuple } from '../shared/payload';
import type { CookiePush, HelloResponse, LockPush } from '../shared/types';
import { TO_BRIDGE, TO_MAIN, type BridgeInbound, type MainInbound } from './protocol';

const host = location.hostname.toLowerCase();

/** Nur Cookies an die Seite geben, die zu diesem Frame-Host passen. */
function forThisHost(list: CookieTuple[] | undefined): CookieTuple[] {
  if (!host || !Array.isArray(list)) return [];
  return list.filter((t) => (t[3] ? host === t[2] : host === t[2] || host.endsWith('.' + t[2])));
}

function toMain(msg: MainInbound): void {
  window.dispatchEvent(new CustomEvent(TO_MAIN, { detail: JSON.stringify(msg) }));
}

async function hello(): Promise<void> {
  try {
    const res = (await chrome.runtime.sendMessage({ type: 'content:hello' })) as HelloResponse | null;
    if (!res || typeof res !== 'object') return;
    toMain({ type: 'ctx', cid: res.cid, cookies: forThisHost(res.cookies) });
    if (res.locked) setLocked(true);
  } catch {
    // Erweiterung neu geladen / Kontext ungültig -> nichts tun.
  }
}

window.addEventListener(TO_BRIDGE, (e) => {
  let msg: BridgeInbound;
  try {
    msg = JSON.parse(String((e as CustomEvent).detail)) as BridgeInbound;
  } catch {
    return;
  }
  if (msg.type === 'sync') void hello();
  else if (msg.type === 'setCookie' && typeof msg.cookie === 'string' && msg.cookie.length <= 8192) {
    chrome.runtime.sendMessage({ type: 'content:setCookie', cookie: msg.cookie }).catch(() => undefined);
  }
});

// ---------------------------------------------------------------------------
// Sperre: Seite stehen lassen (ungespeicherte Eingaben bleiben erhalten), aber
// verdecken und bedienungsunfähig machen. Entsperrt wird in der Sperrseite,
// die als iframe (Erweiterungs-Origin, für die Seite nicht lesbar) eingebettet ist.
// ---------------------------------------------------------------------------

let overlay: { host: HTMLElement; bodyWasInert: boolean } | null = null;

function swallowKeys(e: KeyboardEvent): void {
  if (overlay && !overlay.host.contains(e.target as Node)) e.stopImmediatePropagation();
}

function setLocked(on: boolean): boolean {
  if (window !== window.top) return false;
  if (on && !overlay) {
    const host = document.createElement('tenantry-lock');
    const root = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = `
      :host { all: initial; position: fixed; inset: 0; z-index: 2147483647; display: block; }
      .bg { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center;
            background: rgb(17 18 21 / 96%); backdrop-filter: blur(18px); }
      iframe { width: 400px; height: 340px; max-width: 96vw; border: 0; border-radius: 16px; box-shadow: 0 16px 48px rgb(0 0 0 / 45%); }`;
    const bg = document.createElement('div');
    bg.className = 'bg';
    const frame = document.createElement('iframe');
    frame.title = 'Tenantry ist gesperrt';
    // Windows Hello im eingebetteten Sperrfenster erlauben.
    frame.allow = 'publickey-credentials-get *';
    frame.src = chrome.runtime.getURL('lock.html?embed=1');
    bg.append(frame);
    root.append(style, bg);
    const body = document.body;
    overlay = { host, bodyWasInert: !!body?.inert };
    if (body) body.inert = true;
    (document.activeElement as HTMLElement | null)?.blur?.();
    document.documentElement.append(host);
    for (const t of ['keydown', 'keypress', 'keyup'] as const) window.addEventListener(t, swallowKeys, true);
    setTimeout(() => frame.focus(), 50);
  } else if (!on && overlay) {
    if (document.body) document.body.inert = overlay.bodyWasInert;
    overlay.host.remove();
    overlay = null;
    for (const t of ['keydown', 'keypress', 'keyup'] as const) window.removeEventListener(t, swallowKeys, true);
  }
  return true;
}

chrome.runtime.onMessage.addListener((msg: CookiePush | LockPush, _sender, sendResponse) => {
  if (msg?.type === 'bg:cookies') toMain({ type: 'cookies', cid: msg.cid, cookies: forThisHost(msg.cookies) });
  if (msg?.type === 'bg:lock') {
    sendResponse(setLocked(!!msg.locked));
    return false;
  }
  return false;
});

void hello();
