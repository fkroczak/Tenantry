// Kanal-spezifische Anpassungen von Manifest und Popup-HTML (rein, getestet).
//   store:  Chrome Web Store – ohne `key`, ohne eigenen Updater
//   github: entpackte Installation – mit `key` (feste ID) und Updater

export const CHANNELS = /** @type {const} */ (['store', 'github']);

/**
 * Strenge CSP für Erweiterungsseiten (Popup) und Service Worker. Der
 * Store-Kanal baut keinerlei Netzwerkverbindungen auf; der GitHub-Kanal fragt
 * api.github.com (Update-Prüfung) und liest das eigene manifest.json.
 */
export function cspFor(channel) {
  const connect = channel === 'github' ? "'self' https://api.github.com" : "'none'";
  return `script-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; connect-src ${connect}`;
}

/** Manifest für den Kanal (Kopie, das Original bleibt unverändert). */
export function manifestFor(channel, manifest) {
  const m = structuredClone(manifest);
  if (channel === 'store') delete m.key;
  m.content_security_policy = { extension_pages: cspFor(channel) };
  return m;
}

/** Entfernt Blöcke zwischen <!-- channel:X --> und <!-- /channel:X -->, die nicht zum Kanal gehören. */
export function htmlFor(channel, html) {
  let out = html;
  for (const other of CHANNELS.filter((c) => c !== channel)) {
    const re = new RegExp(`[ \\t]*<!-- channel:${other} -->[\\s\\S]*?<!-- /channel:${other} -->\\n?`, 'g');
    out = out.replace(re, '');
  }
  return out.replace(/[ \t]*<!-- \/?channel:\w+ -->\n?/g, '');
}

/** Dateien, die nur der GitHub-Kanal ausliefert (Windows-Installer/-Updater). */
export const GITHUB_ONLY_FILES = ['Install-Tenantry.cmd', 'install.ps1', 'Tenantry-Update.cmd', 'update.ps1'];
