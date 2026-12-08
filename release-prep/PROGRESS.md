# PROGRESS – Tenantry 1.0.0 Release-Vorbereitung

Zuletzt aktualisiert: 2026-12-08 23:45 UTC
Branch: `claude/tenantry-release-1-0-0-g9c3ki` (Basis `8897bf7`, v0.5.0)

## Phasen

| Phase | Status | Ergebnis |
|---|---|---|
| 1 Bestandsaufnahme | ✅ erledigt | `01-bestandsaufnahme.md` |
| 2 Release-/Debug-Audit | 🟡 Report fertig, Umsetzung wartet auf Freigabe | `02-debug-audit.md` |
| 3 UX/QA | offen | – |
| 4 Technik/Sicherheit | offen | – |
| 5 i18n/Theme | offen | – |
| 6 Store-Material | offen | – |
| 7 Marketing | offen | – |
| 8 Finalisierung (Subagents) | offen | – |
| Nebenlauf: Logo | 🟡 Runde 2 (8 minimale Entwürfe), Wahl offen | `icons/runde2/` |

## Entscheidungen (Phase 1)
1. Zwei Build-Kanäle: `store` und `github` (Build-Flag).
2. Neues Logo; 10 Vorschläge erstellt.
3. Neue Store-ID akzeptiert; Migration per Sicherungsdatei, Anleitung in Release Notes.
4. Datenschutzerklärung auf GitHub (Pages); Publisher Filip Kroczak, Deutschland; Kontakt fkroczak@gmail.com.
5. Leerer Erststart; Diagnose unter „?“/Info-Menü.

## Offene Freigaben
- **F2: Umsetzung Phase 2** (Build-Kanäle, Logging, Seed-Daten, toter Code, Paketprüfung) – siehe `02-debug-audit.md` → „Umsetzungsvorschlag“.

## Offene Fragen
- Logo-Wahl: Runde 2 (D/F/H) oder Runde 3 (A3 Kontur, ggf. Kombination Toolbar = A3, Store/Icons = farbig).
- (für Phase 6) CWS-Händlerstatus „Trader / Non-Trader“ (DSA) – benötigt Eingabe des Entwicklers.

## Nächster konkreter Schritt
Nach Freigabe F2: Build-Kanäle in scripts/build.mjs + `define`, dann C1/C2/D1/E1/A5/A6, Tests, Commit. Danach Phase-3-Report.
