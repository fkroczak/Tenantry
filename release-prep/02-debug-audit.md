# Phase 2 – Release- und Debugging-Audit

Stand: 2026-12-08, Basis v0.5.0. Rein analysierend, keine Änderungen.

Risikostufen: **H** = blockiert Store/Release, **M** = sollte vor 1.0.0 weg, **N** = kosmetisch.

## A. Build / Paket

| # | Fund | Datei:Zeile | Risiko | Empfehlung |
|---|---|---|---|---|
| A1 | Source Maps `linked` für background/popup (183 KB im ZIP, `//# sourceMappingURL` in den JS-Dateien) | scripts/build.mjs:16 | M | Release-Build: `sourcemap: false`. Dev/Watch: `linked`. |
| A2 | Windows-Installer/-Updater (`Install-Tenantry.cmd`, `install.ps1`, `Tenantry-Update.cmd`, `update.ps1`) werden ins Paket kopiert | scripts/build.mjs:36-38 | **H** (Store) | Nur im Kanal `github` kopieren. |
| A3 | Watch-Modus (`--watch`, fs.watch) | scripts/build.mjs:47-52 | – | Unkritisch, landet nicht im Paket. Bleibt. |
| A4 | Kein Minify | scripts/build.mjs:13 | N | **Nicht** minifizieren: lesbarer Code beschleunigt das CWS-Review (Obfuscation-Verbot). Bleibt so. |
| A5 | `npm run package` zippt `dist/` komplett ohne Ausschlussliste | package.json:17 | M | Paket-Skript mit Whitelist und Prüfung (keine `.map`, `.ps1`, `.cmd`, `.env`, `node_modules`). |
| A6 | Dev-Abhängigkeiten mit bekannten Schwachstellen (`tinypool` critical, `@vitest/mocker` moderate) | package.json:22 | N | vitest aktualisieren, betrifft das Paket nicht. |

## B. Manifest

| # | Fund | Datei:Zeile | Risiko | Empfehlung |
|---|---|---|---|---|
| B1 | `key` (feste ID für entpackte Installation) | static/manifest.json:6 | **H** (Store) | Im Store-Build entfernen, im GitHub-Build behalten. Test `manifest-key.test.ts` anpassen (prüft nur noch Quell-Manifest/GitHub-Kanal). |
| B2 | `description` nur Deutsch, kein `default_locale` | static/manifest.json:5 | M | Phase 5 (`__MSG_…__`). |

## C. Logging

| # | Fund | Datei:Zeile | Risiko | Empfehlung |
|---|---|---|---|---|
| C1 | `log()` = `console.debug` im Release aktiv | src/background/util.ts:11-13 | M | Nur bei `__DEV__` ausgeben (esbuild `define`, in Produktion entfernt). |
| C2 | `log`/`warn` geben **ungekürzte URLs** aus (können `code=`, `state=`, SAML-Parameter enthalten) | src/background/index.ts:313, 317 | M (Datenschutz) | `redactUrl()` verwenden wie in der Diagnose. |
| C3 | `log` Neustart-Info | src/background/index.ts:80 | N | via C1 erledigt. |
| C4 | `warn()` bei echten Fehlern (Gruppieren, DNR, Cookie-Bereinigung, Start) | groups.ts:55, 84; dnr.ts:107; capture.ts:79; index.ts:51 | – | Behalten (echte Fehler, nur in der SW-Konsole sichtbar). |
| C5 | `console.warn` im MAIN-World-Script landet in der **Seitenkonsole** von M365 | src/content/main.ts:460 | N | Behalten, aber Meldung neutral halten; optional nur bei `__DEV__`. |
| C6 | Kein `debugger`, keine `alert`, kein `eval`/`new Function` | – | – | ok |

## D. Debug-/Test-Reste und versteckte UIs

| # | Fund | Datei:Zeile | Risiko | Empfehlung |
|---|---|---|---|---|
| D1 | Seed-Daten „Tenant A“/„Tenant B“ beim ersten Start („für den Test“) | src/background/state.ts:29-37 | M | Entfernen → leerer Start mit Hinweis „Ersten Container anlegen“ (Entscheidung Phase 1). Rückgabewert `seeded` wird nirgends genutzt → mit entfernen. |
| D2 | Diagnose-Aufzeichnung als Hauptnavigation | src/popup/popup.html:132, viewDiag | M (UX) | Unter neues „?“/Info-Menü verschieben (Entscheidung Phase 1). Funktion bleibt im Release. |
| D3 | Update-UI mit Anleitung zu `Tenantry-Update.cmd`, „Jetzt neu laden“, ZIP-Link | popup.html:51-66; popup.ts:536-549, 639-647, 703 | **H** (Store) | Nur im Kanal `github` anzeigen; im Store-Build gar nicht rendern. |
| D4 | Selbst-Update-Logik: GitHub-Abfrage (6 h), `update-disk`-Alarm **jede Minute** mit `fetch(manifest.json)`, `chrome.runtime.reload()` | src/background/update.ts (gesamt); index.ts:88-91, 329-330, 462-475 | **H** (Store) | Im Store-Build per `__CHANNEL__` eliminieren (inkl. Alarme). Spart außerdem einen Minuten-Wakeup des Service Workers. |
| D5 | Wartungsbutton „Service Worker der M365-Seiten entfernen“ | popup.html:120-123; index.ts:490-495 | – | Echte Support-Funktion, bleibt; ggf. ebenfalls unter „?“/Fehlerbehebung (Phase 3). Berechtigung `browsingData` → Phase 4. |
| D6 | README-Abschnitt „Fehlersuche“ mit SW-Konsolen-Snippets | README.md | N | Wandert in Phase 7 nach `docs/` bzw. CONTRIBUTING. |

## E. Toter Code / TODOs

| # | Fund | Datei:Zeile | Risiko | Empfehlung |
|---|---|---|---|---|
| E1 | `clearJar()` exportiert, nirgends genutzt | src/background/jar.ts:76-80 | N | Entfernen. |
| E2 | `seeded` in `loadState()` ungenutzt | src/background/state.ts:26-45 | N | Mit D1 entfernen. |
| E3 | TODO/FIXME/HACK | – | – | keine gefunden |
| E4 | `tsc --noUnusedLocals --noUnusedParameters` | – | – | 0 Funde |

## F. Nicht im Paket (geprüft, ok)
`e2e/` (selbstsignierte Zertifikate nur temporär in tmpdir), `test/`, `scripts/`, `docs/` – werden nicht nach `dist/` kopiert. Keine `.env`, keine Secrets im Repo (`git grep` auf Token-Muster: nichts gefunden außer dem öffentlichen Manifest-`key`, der kein Geheimnis ist).

## Umsetzungsvorschlag (wartet auf Freigabe)

**Build-Kanäle** über esbuild `define`:
- `__CHANNEL__`: `"store"` | `"github"` – `npm run build` = github (Status quo), `npm run build:store`, `npm run package:store` → `tenantry-<v>-store.zip`.
- `__DEV__`: `true` nur bei `--watch`/`npm run dev`.
- Store-Kanal: ohne `key`, ohne Updater-Dateien, ohne Update-Modul/-Alarme/-UI, ohne Source Maps.
- GitHub-Kanal: wie bisher, aber ebenfalls ohne Source Maps im Release-ZIP.
- Neuer Unit-Test: Store-Manifest enthält kein `key`; Paket-Prüfskript schlägt bei `.map/.ps1/.cmd/.env` im Store-ZIP fehl.

Außerdem: C1, C2, D1/E2, E1, A5, A6. D2 (Diagnose unter „?“) setze ich mit Phase 3 um, weil es UI-Struktur betrifft.
