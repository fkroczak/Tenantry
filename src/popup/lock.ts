/**
 * Sperrseite: ersetzt im gesperrten Zustand die M365-Seiten der Container-Tabs
 * (lock.html?u=<ursprüngliche Adresse>). Nach dem Entsperren schickt der
 * Hintergrunddienst alle Sperrseiten zurück auf ihre Adresse.
 */
import { urlInScope } from '../shared/scope';
import type { PopupRequest, Result, VaultStatus } from '../shared/types';
import { assertDevice, friendlyError, webAuthnSupported } from './webauthn';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
let kind: 'password' | 'recovery' = 'password';
/** Als Überlagerung in einer gesperrten Seite eingebettet (lock.html?embed=1). */
const embedded = new URLSearchParams(location.search).has('embed');
/** Eigenes Fenster aus dem Popup: Windows Hello sofort starten, danach schließen. */
const helloWindow = new URLSearchParams(location.search).has('hello');

async function call<T>(msg: PopupRequest): Promise<T> {
  const res = (await chrome.runtime.sendMessage(msg)) as Result<T> | undefined;
  if (!res) throw new Error('Keine Antwort vom Hintergrunddienst.');
  if (!res.ok) throw new Error(res.error);
  return res.data;
}

function returnUrl(): string | null {
  const u = new URLSearchParams(location.search).get('u');
  return u && urlInScope(u) ? u : null;
}

function goBack(): void {
  if (helloWindow) return window.close();
  if (embedded) return; // Die Überlagerung entfernt der Hintergrunddienst.
  const u = returnUrl();
  if (u) location.replace(u);
}

function showError(msg: string | null): void {
  $('error').hidden = !msg;
  $('error').textContent = msg ?? '';
}

async function init(): Promise<void> {
  const u = returnUrl();
  if (embedded) {
    document.body.classList.add('embed');
    $('where').textContent = 'Die Seite bleibt mit allen Eingaben erhalten und geht nach dem Entsperren weiter.';
  } else if (u) $('where').textContent = `Weiter zu ${new URL(u).hostname}, sobald Tenantry entsperrt ist.`;

  $('toggle').addEventListener('click', () => {
    kind = kind === 'password' ? 'recovery' : 'password';
    const input = $('secret') as HTMLInputElement;
    input.type = kind === 'recovery' ? 'text' : 'password';
    input.placeholder = kind === 'recovery' ? 'XXXXX-XXXXX-XXXXX-XXXXX-XXXXX' : 'Kennwort';
    input.value = '';
    $('toggle').textContent = kind === 'recovery' ? 'Doch mit Kennwort entsperren' : 'Kennwort vergessen? Wiederherstellungsschlüssel verwenden';
    input.focus();
  });

  $('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('secret') as HTMLInputElement;
    const btn = $('submit') as HTMLButtonElement;
    btn.disabled = true;
    btn.textContent = 'Prüfe …';
    try {
      await call<VaultStatus>({ type: 'vault:unlock', kind, secret: input.value });
      showError(kind === 'recovery' ? 'Entsperrt. Bitte im Tenantry-Menü (Symbolleiste) ein neues Kennwort festlegen.' : null);
      input.value = '';
      // Der Hintergrunddienst leitet diese Seite zurück (Regeln stehen, wenn die
      // Antwort kommt); zur Sicherheit auch selbst.
      setTimeout(goBack, kind === 'recovery' ? 2500 : 300);
    } catch (err) {
      showError(err instanceof Error ? err.message : String(err));
      input.select();
    } finally {
      btn.disabled = false;
      btn.textContent = 'Entsperren';
    }
  });

  // Windows Hello: zuerst anbieten, Kennwort bleibt als zweiter Weg.
  const helloBtn = $('hello') as HTMLButtonElement;
  const devices = webAuthnSupported()
    ? await call<{ id: string; salt: string }[]>({ type: 'vault:webauthnOptions' }).catch(() => [])
    : [];
  const runHello = async () => {
    showError(null);
    helloBtn.disabled = true;
    try {
      await call<VaultStatus>({ type: 'vault:unlock', kind: 'webauthn', secret: await assertDevice(devices) });
      setTimeout(goBack, 300);
    } catch (err) {
      showError(friendlyError(err));
    } finally {
      helloBtn.disabled = false;
    }
  };
  if (devices.length) {
    helloBtn.hidden = false;
    $('submit').className = '';
    helloBtn.addEventListener('click', () => void runHello());
  }

  // Bedienelemente zuerst, dann prüfen, ob überhaupt (noch) gesperrt ist.
  const status = await call<VaultStatus>({ type: 'vault:status' }).catch(() => null);
  if (status && !status.locked) goBack();
  else if (helloWindow && devices.length) void runHello();

  // Woanders entsperrt (Popup, anderer Tab): Der Hintergrunddienst leitet alle
  // Sperrseiten zurück, sobald die Regeln stehen. Hier nicht selbst springen,
  // sonst liefe der Aufruf noch gegen die Sperrregeln.
}

void init();
