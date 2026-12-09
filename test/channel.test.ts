import { describe, expect, it } from 'vitest';
import manifest from '../static/manifest.json';
// @ts-expect-error – reines JS-Modul ohne Typen
import { htmlFor, manifestFor } from '../scripts/channel.mjs';
// @ts-expect-error – reines JS-Modul ohne Typen
import { checkPackage } from '../scripts/package-rules.mjs';

const REQUIRED = ['manifest.json', 'background.js', 'content-main.js', 'content-bridge.js', 'popup.html', 'popup.js', 'popup.css', 'theme.js', '_locales/en/messages.json', '_locales/de/messages.json'];

describe('Build-Kanäle', () => {
  it('Store-Manifest enthält keinen key, GitHub-Manifest behält ihn', () => {
    expect('key' in manifestFor('store', manifest)).toBe(false);
    expect(manifestFor('github', manifest).key).toBe(manifest.key);
    expect('key' in manifest).toBe(true); // Original unverändert
  });

  it('setzt eine strenge CSP: Store ohne Netzwerk, GitHub nur api.github.com', () => {
    const store = manifestFor('store', manifest).content_security_policy.extension_pages as string;
    const github = manifestFor('github', manifest).content_security_policy.extension_pages as string;
    for (const csp of [store, github]) {
      expect(csp).toContain("script-src 'self'");
      expect(csp).toContain("object-src 'none'");
      expect(csp).not.toMatch(/unsafe-(eval|inline)/);
    }
    expect(store).toContain("connect-src 'none'");
    expect(github).toContain("connect-src 'self' https://api.github.com");
  });

  it('Quell-Manifest: minimale Berechtigungen (Phase 4)', () => {
    expect(manifest.permissions).not.toContain('tabs');
    expect(manifest.permissions).not.toContain('declarativeNetRequest');
    expect(manifest.permissions).toContain('declarativeNetRequestWithHostAccess');
    expect(manifest.homepage_url).toBe('https://tenantry.kroczak.de/');
  });

  it('entfernt Blöcke des anderen Kanals aus dem HTML', () => {
    const html = 'a\n  <!-- channel:github -->\n  <b>Update</b>\n  <!-- /channel:github -->\nz\n';
    expect(htmlFor('store', html)).toBe('a\nz\n');
    expect(htmlFor('github', html)).toBe('a\n  <b>Update</b>\nz\n');
  });
});

describe('Paketprüfung', () => {
  const ok = { 'manifest.json': '{"name":"x"}', 'background.js': 'x' };

  it('akzeptiert ein sauberes Store-Paket', () => {
    expect(checkPackage('store', REQUIRED, ok)).toEqual([]);
  });

  it('meldet Source Maps, Windows-Skripte, key und Updater-Reste im Store-Paket', () => {
    const problems: string[] = checkPackage('store', [...REQUIRED, 'background.js.map', 'update.ps1', '.env'], {
      'manifest.json': '{"key":"abc"}',
      'background.js': 'fetch("https://api.github.com/x")\n//# sourceMappingURL=background.js.map',
    });
    expect(problems.join('\n')).toMatch(/Source Map: background\.js\.map/);
    expect(problems.join('\n')).toMatch(/Windows-Datei: update\.ps1/);
    expect(problems.join('\n')).toMatch(/\.env/);
    expect(problems.join('\n')).toMatch(/"key"/);
    expect(problems.join('\n')).toMatch(/Updater-Rest/);
    expect(problems.join('\n')).toMatch(/Verweis auf Source Map/);
  });

  it('erlaubt Windows-Updater im GitHub-Paket, meldet fehlende Pflichtdateien', () => {
    expect(checkPackage('github', [...REQUIRED, 'update.ps1'], ok)).toEqual([]);
    expect(checkPackage('github', ['manifest.json'], ok).some((p: string) => p.startsWith('fehlt'))).toBe(true);
  });
});
