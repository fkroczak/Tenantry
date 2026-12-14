/** Eigenes Fenster zum Einrichten von Windows Hello (das Popup würde sich beim Hello-Dialog schließen). */
import type { PopupRequest, Result, VaultStatus } from '../shared/types';
import { defaultDeviceLabel, friendlyError, registerDevice } from './webauthn';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

async function call<T>(msg: PopupRequest): Promise<T> {
  const res = (await chrome.runtime.sendMessage(msg)) as Result<T> | undefined;
  if (!res) throw new Error('Keine Antwort vom Hintergrunddienst.');
  if (!res.ok) throw new Error(res.error);
  return res.data;
}

($('label') as HTMLInputElement).value = defaultDeviceLabel();

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('submit') as HTMLButtonElement;
  const password = ($('password') as HTMLInputElement).value;
  $('error').hidden = true;
  btn.disabled = true;
  try {
    btn.textContent = 'Prüfe Kennwort …';
    // Erst das Kennwort prüfen, damit niemand Windows Hello umsonst bestätigt.
    await call({ type: 'vault:verifyPassword', password });
    btn.textContent = 'Windows Hello bestätigen …';
    const status = await call<VaultStatus>({ type: 'vault:status' });
    const dev = await registerDevice(status.devices.map((d) => d.id));
    await call({ type: 'vault:addDevice', password, label: ($('label') as HTMLInputElement).value, ...dev });
    ($('password') as HTMLInputElement).value = '';
    $('form').hidden = true;
    $('done').hidden = false;
    setTimeout(() => window.close(), 2500);
  } catch (err) {
    $('error').textContent = friendlyError(err);
    $('error').hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Weiter mit Windows Hello';
  }
});
