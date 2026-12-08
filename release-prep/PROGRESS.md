# PROGRESS – Tenantry 1.0.0 Release-Vorbereitung

Zuletzt aktualisiert: 2026-12-09 00:05 UTC
Branch: `claude/tenantry-release-1-0-0-g9c3ki` (Basis `8897bf7`, v0.5.0)

## Phasen

| Phase | Status | Ergebnis |
|---|---|---|
| 1 Bestandsaufnahme | ✅ erledigt | `01-bestandsaufnahme.md` |
| 2 Release-/Debug-Audit | ✅ erledigt (F2 umgesetzt) | `02-debug-audit.md` |
| 3 UX/QA | offen | – |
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
4. Datenschutzerklärung auf GitHub (Pages); Publisher Filip Kroczak, Deutschland; Kontakt fkroczak@gmail.com.
5. Leerer Erststart; Diagnose unter „?“/Info-Menü.

## Offene Freigaben
- keine

## Umsetzung F2 (verifiziert 2026-12-09)
- Build-Kanäle `github`/`store` (esbuild `define` + `minifySyntax` für Dead-Code-Entfernung), Paketprüfung `scripts/package-rules.mjs`.
- Debug-Logs nur bei `__DEV__`, URLs in Logs gekürzt, leerer Erststart, `clearJar` entfernt, Logo V4.
- vitest 5.1.2 + esbuild 0.28.2 → `npm audit`: 0 Schwachstellen.
- Tests: typecheck ok, Unit 51/51, e2e github 44/44 ✔, e2e store ✔ (inkl. „keine Update-Funktion“, nur Alarm `purge`), Popup ohne Konsolenfehler hell/dunkel (`screens/`).
- Store-ZIP: 12 Dateien, ohne `key`, `.map`, `.ps1/.cmd`, ohne `api.github.com`.

## Offene Fragen
- CWS-Händlerstatus „Trader / Non-Trader“ (DSA) – benötigt Eingabe des Entwicklers.
- Öffentliche Kontakt-E-Mail: fkroczak@gmail.com oder Projekt-Alias?

## Nächster konkreter Schritt
Phase 3: UX/QA-Report `03-ux-qa.md` (read-only), Notizen in `03-qa-notizen.md` einarbeiten; danach Freigabe F3 einholen.
