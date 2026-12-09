/**
 * ISOLATED-World-Content-Script: Vermittler zwischen der Seite (MAIN-World)
 * und dem Service Worker. Die MAIN-World hat keinen Zugriff auf chrome.*.
 */
import type { CookieTuple } from '../shared/payload';
import type { CookiePush, HelloResponse } from '../shared/types';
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

/**
 * Eine Anfrage pro Frame: Die Bridge fragt beim Laden, die MAIN-World meldet
 * sich zusätzlich mit „sync“ (falls sie die erste Antwort verpasst hat). Beide
 * nutzen dieselbe Antwort, der Service Worker wird nur einmal geweckt.
 */
let helloResponse: Promise<HelloResponse | null> | null = null;

async function hello(): Promise<void> {
  helloResponse ??= chrome.runtime.sendMessage({ type: 'content:hello' }).then(
    (r) => (r && typeof r === 'object' ? (r as HelloResponse) : null),
    () => null, // Erweiterung neu geladen / Kontext ungültig
  );
  const res = await helloResponse;
  if (!res) return;
  toMain({ type: 'ctx', cid: res.cid, cookies: forThisHost(res.cookies) });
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

chrome.runtime.onMessage.addListener((msg: CookiePush) => {
  if (msg?.type !== 'bg:cookies') return false;
  // Zwischengespeicherte Antwort aktuell halten (für ein spätes „sync“).
  helloResponse = Promise.resolve({ cid: msg.cid, cookies: msg.cookies });
  toMain({ type: 'cookies', cid: msg.cid, cookies: forThisHost(msg.cookies) });
  return false;
});

void hello();
