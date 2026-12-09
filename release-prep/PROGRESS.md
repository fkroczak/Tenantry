# PROGRESS – Tenantry 1.0.0 Release-Vorbereitung

Zuletzt aktualisiert: 2026-12-09 (Phase 5 in Umsetzung)
Branch: `claude/tenantry-release-1-0-0-g9c3ki` (Basis `8897bf7`, v0.5.0)

## Phasen

| Phase | Status | Ergebnis |
|---|---|---|
| 1 Bestandsaufnahme | ✅ erledigt | `01-bestandsaufnahme.md` |
| 2 Release-/Debug-Audit | ✅ erledigt (F2 umgesetzt) | `02-debug-audit.md` |
| 3 UX/QA | ✅ erledigt (F3 umgesetzt) | `03-ux-qa.md` |
| 4 Technik/Sicherheit | ✅ erledigt (F4 umgesetzt) | `04-technik-sicherheit.md` |
| 5 i18n/Theme | ✅ umgesetzt (F5) | `05-i18n-theme.md`, `05-design-tokens.json` |
| 6 Store-Material | offen | – |
| 7 Marketing | offen | – |
| 8 Finalisierung (Subagents) | offen | – |
| Nebenlauf: Logo | ✅ V4 (Kreise + Plus) übernommen | `static/icons/` |

## Entscheidungen (Phase 1)
1. Zwei Build-Kanäle: `store` und `github` (Build-Flag).
2. Neues Logo; 10 Vorschläge erstellt.
3. Neue Store-ID akzeptiert; Migration per Sicherungsdatei, Anleitung in Release Notes.
4. Datenschutzerklärung auf GitHub (Pages); Publisher Filip Kroczak, Deutschland; Kontakt **tenantry@kroczak.de** (Weiterleitung muss vom Entwickler eingerichtet und getestet werden).
6. CWS-Händlerstatus: **kein Händler** (Non-Trader).
7. Datenschutz-Kontakt Variante **A**: Name + tenantry@kroczak.de, kein Impressum (nicht geschäftsmäßig). Website/Datenschutz unter **https://tenantry.kroczak.de** (CNAME → GitHub Pages; DNS-Eintrag setzt der Entwickler).
8. W6: „Aktuellen Tab hierher“ → „Seite hier neu öffnen“ (Original-Tab bleibt).
10. F4-a: optionale Berechtigung `https://*/*` (externe IdPs) bleibt in 1.0.0 (Option A); kein ADFS/Okta-Test-Tenant verfügbar. Einengung auf IdP-Host → Backlog nach 1.0.0.
9. K1: Praxistest mit echten Tenants durch Entwickler und Kollegen (laufende Nutzung, Version ≤ 0.5.0, GitHub-Kanal). Kein schriftliches Protokoll; Smoke-Test des Store-Builds vor Upload empfohlen.
5. Leerer Erststart; Diagnose unter „?“/Info-Menü.

## Offene Freigaben
- F5 umgesetzt 2026-12-09: DE/EN mit Sprachwahl, Ton „du“, Chrome ≥ 123, light-dark()-Tokens, Gruppenfarben hell/dunkel, forced-colors. Tests 94/94, E2E beide Kanäle grün, Screenshots `screens/f5-*`.

## Umsetzung F2 (verifiziert 2026-12-09)
- Build-Kanäle `github`/`store` (esbuild `define` + `minifySyntax` für Dead-Code-Entfernung), Paketprüfung `scripts/package-rules.mjs`.
- Debug-Logs nur bei `__DEV__`, URLs in Logs gekürzt, leerer Erststart, `clearJar` entfernt, Logo V4.
- vitest 5.1.2 + esbuild 0.28.2 → `npm audit`: 0 Schwachstellen.
- Tests: typecheck ok, Unit 51/51, e2e github 44/44 ✔, e2e store ✔ (inkl. „keine Update-Funktion“, nur Alarm `purge`), Popup ohne Konsolenfehler hell/dunkel (`screens/`).
- Store-ZIP: 12 Dateien, ohne `key`, `.map`, `.ps1/.cmd`, ohne `api.github.com`.

## Umsetzung F3 (verifiziert 2026-12-09)
- K2 Kontrast (`--faint`), W1 Zeilen als Buttons + Fokus-Erhalt, W2 Farbwahl roving tabindex, W3 „Wie System“, W4 Ansicht „Hilfe“ (Diagnose, Fehlerbehebung, Links tenantry.kroczak.de / Issues), W5 leerer Zustand, W6 „Seite hier neu öffnen“, W7 Hinweis Abmeldung normaler Tabs, W8 Lösch-Bestätigung mit Reset, W9 Gruppen nur bei Name+Farbe, W10 Text externer IdP, W11 Fehlermeldungen + Regel-Fehler-Hinweis/Badge-Reset, N1 Diagnose-Polling, N2 https-only.
- Tests: typecheck ok, Unit 93/93 (neu: contrast, groups), e2e github + store alle ✔ (neu: Popup-Buttons, Hilfe/Diagnose), Tastatur-Skript ✔, Konsole leer. Screens: `screens/f3-*.png`.
- Achtung: Links im Popup zeigen auf https://tenantry.kroczak.de/ und /privacy/ – müssen vor Store-Upload erreichbar sein (Phase 6 + DNS).

## Umsetzung F4 (verifiziert 2026-12-09)
- Permissions: storage, tabGroups, webRequest, webNavigation, declarativeNetRequestWithHostAccess, cookies, alarms, browsingData (ohne `tabs`), homepage_url, CSP je Kanal (store `connect-src 'none'`).
- Gemessene Installationswarnungen (Store-Build): Read and change your data on a number of websites · Read your browsing history · View and manage your tab groups (vorher zusätzlich „Block content on any page“).
- Purge-Alarm einmalig zum nächsten Ablauf, Bridge fragt einmal pro Frame.
- Tests: Unit 95/95, e2e github + store ✔ (neu: CSP, einmaliger Purge-Alarm), Popup-Konsole leer.

## Offene Fragen
- Weiterleitung tenantry@kroczak.de eingerichtet und getestet? – benötigt Eingabe des Entwicklers.

## Nächster konkreter Schritt
Phase 6: Store-Material (Listing DE/EN, Single Purpose, Privacy-Angaben, Datenschutzerklärung DE/EN für tenantry.kroczak.de, Screenshot-/Icon-Brief, Markenhinweise, DNS-Anleitung) – reine Entwürfe, keine Freigabe nötig.
