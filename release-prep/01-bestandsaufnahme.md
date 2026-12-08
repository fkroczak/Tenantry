# Phase 1 – Bestandsaufnahme (read-only)

Stand: 2026-12-08, Branch `claude/tenantry-release-1-0-0-g9c3ki`, Basis `8897bf7` (v0.5.0)

## 1. Projektstruktur

| Bereich | Inhalt |
|---|---|
| `src/background/` (12 Dateien, ~1.840 Z.) | Service Worker: State, Cookie-Jar, Set-Cookie-Capture, DNR-Regeln, Tab-Gruppen, Stale-Retry, Diagnose, Backup, **Update (GitHub + Selbst-Reload)** |
| `src/content/` | `main.ts` (MAIN world, 462 Z.: überschreibt document.cookie, Storage, IndexedDB, Caches, BroadcastChannel, Locks, SharedWorker, SW-Registrierung), `bridge.ts` (ISOLATED) |
| `src/popup/` | Vanilla-TS-Popup, CSS mit Custom Properties, `theme.js` (Pre-Paint-Theme) |
| `src/shared/` | Cookie-Parser (RFC 6265), Scope, Payload, Typen |
| `static/` | `manifest.json`, Icons (SVG + PNG 16/32/48/128), **`updater/` (Windows .cmd/.ps1)** |
| `test/` | 7 Vitest-Dateien, 46 Tests |
| `e2e/` | Playwright + lokaler HTTPS-Server (openssl), Host-Resolver-Umleitung |
| `scripts/` | esbuild-Build, Versionssync, Release-Notes, Icon-Rendering |
| `.github/workflows/release.yml` | GitHub-Release bei neuer Version auf `main` |
| Doku | README (nur DE), `docs/ARCHITEKTUR.md`, CHANGELOG (DE), LICENSE (MIT) |

## 2. Build – verifiziert in dieser Sitzung

| Schritt | Ergebnis |
|---|---|
| `npm ci` | ok |
| `npm run typecheck` | ok, 0 Fehler |
| `npx vitest run` | **46/46 bestanden** (7 Dateien) |
| `npm run build` | ok, `dist/` erzeugt |
| `npm run e2e` | **nicht ausgeführt** (Phase 3) |
| `npm audit --omit=dev` | 0 Schwachstellen (keine Runtime-Dependencies) |
| `npm audit` (inkl. dev) | 3 (1 moderate `@vitest/mocker`, 2 critical `tinypool`) – nur Dev-Toolchain, nicht im Paket |

Inhalt `dist/` (= heutiges ZIP): `background.js` + **`background.js.map` (135 KB)**, `popup.js` + **`popup.js.map` (48 KB)**, Content-Scripts, Popup, Icons, **`Install-Tenantry.cmd`, `install.ps1`, `Tenantry-Update.cmd`, `update.ps1`**.

Runtime-Abhängigkeiten: **keine**. Dev: `@types/chrome`, `esbuild`, `typescript`, `vitest`.

## 3. manifest.json (0.5.0)

- MV3, `minimum_chrome_version: 121`, `incognito: not_allowed`, Service Worker als ES-Modul.
- **`key`** gesetzt (feste ID `lilkabchipnpplblekhiknflngomlmpk` für entpacktes Laden). Test `manifest-key.test.ts` erzwingt das.
- `description` nur Deutsch, kein `default_locale`, kein `_locales/`.
- Keine `content_security_policy` (MV3-Default greift – ok), keine `web_accessible_resources`, kein `homepage_url`.

### Berechtigungen und tatsächliche Nutzung

| Berechtigung | Genutzt in | Bewertung |
|---|---|---|
| `storage` | state, jar, diag, backup, update | nötig |
| `tabs` | tabs.query/get/create/update, `tab.url`/`pendingUrl` | nötig (URL auch außerhalb Scope für „Aktuellen Tab hierher“); prüfen in Phase 4 |
| `tabGroups` | groups.ts | nötig (Kernfunktion) |
| `webRequest` | Set-Cookie-Capture, Stale-Retry, Diagnose | nötig |
| `webNavigation` | onCreatedNavigationTarget (Vererbung), Diagnose | nötig |
| `declarativeNetRequest` | Session-Rules pro Tab | nötig |
| `cookies` | native Kopien löschen | nötig |
| `alarms` | purge (1 min), update-check, update-disk | nötig für purge; Update-Alarme entfallen ggf. |
| `browsingData` | **nur** Button „Service Worker entfernen“ | Kandidat für `optional_permissions` oder Wegfall |
| Host: 12 Muster inkl. `*.microsoft.com`, `*.office.com`, `*.sharepoint.com` | Scope | breit, aber begründbar; löst „In-depth review“ aus |
| optional `https://*/*` | externe IdPs (ADFS/Okta) | sehr breit; Store-Justification nötig |

Content-Scripts: 2 × 9 Muster, `all_frames`, `match_about_blank`, `document_start`, eines in `world: MAIN`.

### Externe Requests
- `fetch('https://api.github.com/repos/fkroczak/Tenantry/releases/latest')` alle ≤ 6 h (update.ts). Sonst keine eigenen Netzwerkzugriffe. Kein Remote Code, kein `eval`/`new Function`. Ein `innerHTML` mit festen SVG-Konstanten (popup.ts:92) – unkritisch.

## 4. Erste Release-Blocker (Details folgen in Phase 2–4)

| # | Befund | Warum Blocker |
|---|---|---|
| B1 | **Icon = Microsoft-Logo**: 2×2-Kacheln in exakt `#F25022 #7FBA00 #00A4EF #FFB900` (icon.svg). Der Kommentar „kein Microsoft-Logo“ ändert daran nichts. | Markenrecht + CWS-Richtlinie „Impersonation / Misleading“. Sehr wahrscheinliche Ablehnung. |
| B2 | **Selbst-Update-Kanal** (GitHub-Abfrage, `chrome.runtime.reload()` bei neuen Dateien, Windows-Installer/-Updater, Popup-Text „Entwicklermodus“, „Tenantry-Update.cmd ausführen“) | Store aktualisiert selbst. Eine Store-Version, die zum Installieren einer entpackten Fremdversion anleitet und .ps1/.cmd mitliefert, ist irreführend und reviewer-unfreundlich. |
| B3 | **`key` im Manifest** | Der Store vergibt die ID selbst; der Upload mit `key` wird nach meinem Kenntnisstand abgelehnt (beim ersten Upload verifizieren). Folge: Store-ID ≠ `lilkab…` → bestehende Daten wandern nicht mit (Migration nur per Sicherungsdatei). |
| B4 | Source Maps im Paket, `console.debug`-Logging | Kein Hard-Blocker, aber unsauber (Phase 2). |
| B5 | Keine i18n, alles DE, Store-Listing braucht EN | Reichweite/Phase 5. |
| B6 | Datenschutzerklärung fehlt; Erweiterung speichert **Authentifizierungsdaten** (Cookies inkl. Refresh-Token, unverschlüsselt) | CWS verlangt Privacy-Policy-URL und Offenlegung „Authentication information“. |

## 5. Was bereits gut ist
- Saubere Trennung, reine Funktionen getestet, strikter TS-Mode, keine Runtime-Deps.
- Theme-System mit CSS Custom Properties + `prefers-color-scheme` + Override existiert bereits (Phase 5 wird kleiner).
- Diagnose speichert nachweislich nur Namen/Längen/Prüfsummen (diagFormat.ts + Tests).
- Ehrliche Doku zu Grenzen („Isolation ≠ Sicherheitsgrenze“, unverschlüsselt).
- Nachrichten-Handler prüft `sender.id` und unterscheidet Popup vs. Content-Script.

## 6. Rückfragen
Siehe PROGRESS.md → „Offene Fragen (Phase 1)“.
