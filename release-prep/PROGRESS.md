# PROGRESS – Tenantry 1.0.0 Release-Vorbereitung

Zuletzt aktualisiert: 2026-12-09 00:40 UTC
Branch: `claude/tenantry-release-1-0-0-g9c3ki` (Basis `8897bf7`, v0.5.0)

## Phasen

| Phase | Status | Ergebnis |
|---|---|---|
| 1 Bestandsaufnahme | ✅ erledigt | `01-bestandsaufnahme.md` |
| 2 Release-/Debug-Audit | ✅ erledigt (F2 umgesetzt) | `02-debug-audit.md` |
| 3 UX/QA | 🟡 Report fertig, Umsetzung wartet auf Freigabe F3 | `03-ux-qa.md` |
| 4 Technik/Sicherheit | offen | – |
| 5 i18n/Theme | offen | – |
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
5. Leerer Erststart; Diagnose unter „?“/Info-Menü.

## Offene Freigaben
- **F3: Umsetzung Phase 3** (K2, W1–W5, W7–W11, N1, N2) – siehe `03-ux-qa.md`.

## Umsetzung F2 (verifiziert 2026-12-09)
- Build-Kanäle `github`/`store` (esbuild `define` + `minifySyntax` für Dead-Code-Entfernung), Paketprüfung `scripts/package-rules.mjs`.
- Debug-Logs nur bei `__DEV__`, URLs in Logs gekürzt, leerer Erststart, `clearJar` entfernt, Logo V4.
- vitest 5.1.2 + esbuild 0.28.2 → `npm audit`: 0 Schwachstellen.
- Tests: typecheck ok, Unit 51/51, e2e github 44/44 ✔, e2e store ✔ (inkl. „keine Update-Funktion“, nur Alarm `purge`), Popup ohne Konsolenfehler hell/dunkel (`screens/`).
- Store-ZIP: 12 Dateien, ohne `key`, `.map`, `.ps1/.cmd`, ohne `api.github.com`.

## Offene Fragen
- W6 „Aktuellen Tab hierher“: nur umbenennen oder Original-Tab schließen?
- K1 manuelle Tests mit echten Tenants – benötigt Eingabe des Entwicklers.
- Kontaktangaben Datenschutzerklärung: A Name+E-Mail (empfohlen) / B +c/o-Adresse / C +Privatanschrift – benötigt Eingabe des Entwicklers. Kein Impressum, solange nicht geschäftsmäßig (keine Werbung/Einnahmen).
- Weiterleitung tenantry@kroczak.de eingerichtet und getestet? – benötigt Eingabe des Entwicklers.

## Nächster konkreter Schritt
Nach Freigabe F3: Fixes umsetzen, e2e um Tastatur-/a11y-Prüfungen erweitern, Screenshots aktualisieren. Danach Phase-4-Report.
