// Regeln für den Paketinhalt (rein, getestet in test/package.test.ts).

const ALWAYS_FORBIDDEN = [
  [/\.map$/, 'Source Map'],
  [/(^|\/)\.env/, '.env-Datei'],
  [/(^|\/)node_modules\//, 'node_modules'],
  [/\.(ts|tsx|mjs)$/, 'Quellcode/Skript'],
  [/(^|\/)\.(git|DS_Store)/, 'versteckte Datei'],
  [/\.(pem|key|crt|p12)$/, 'Schlüssel/Zertifikat'],
];
const STORE_FORBIDDEN = [[/\.(ps1|cmd|bat|exe)$/, 'ausführbare Windows-Datei']];

const REQUIRED = ['manifest.json', 'background.js', 'content-main.js', 'content-bridge.js', 'popup.html', 'popup.js', 'popup.css', 'theme.js', '_locales/en/messages.json', '_locales/de/messages.json'];

/**
 * @param {'store'|'github'} channel
 * @param {string[]} files relative Pfade im Paket
 * @param {Record<string,string>} contents Textinhalte (js/json/html/css)
 * @returns {string[]} Probleme (leer = ok)
 */
export function checkPackage(channel, files, contents) {
  const problems = [];
  const rules = channel === 'store' ? [...ALWAYS_FORBIDDEN, ...STORE_FORBIDDEN] : ALWAYS_FORBIDDEN;
  for (const f of files) for (const [re, what] of rules) if (re.test(f)) problems.push(`${what}: ${f}`);
  for (const f of REQUIRED) if (!files.includes(f)) problems.push(`fehlt: ${f}`);
  for (const [f, text] of Object.entries(contents)) {
    if (/sourceMappingURL=/.test(text)) problems.push(`Verweis auf Source Map: ${f}`);
    if (/\bdebugger\s*;/.test(text)) problems.push(`debugger-Anweisung: ${f}`);
  }
  const manifest = contents['manifest.json'] ? JSON.parse(contents['manifest.json']) : null;
  if (channel === 'store') {
    if (manifest && 'key' in manifest) problems.push('manifest.json enthält "key" (im Store nicht erlaubt)');
    for (const [f, text] of Object.entries(contents)) {
      if (/api\.github\.com|releases\/latest|Tenantry-Update\.cmd|runtime\.reload\(/.test(text)) problems.push(`Updater-Rest im Store-Paket: ${f}`);
    }
  }
  return problems;
}
