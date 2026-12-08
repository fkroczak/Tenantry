# Phase 3 – Sichtbare Fehler und UX/QA

Stand: 2026-12-09, Basis `768625e` (nach F2). Analyse aus Code-Review, Kontrastberechnung, e2e-Lauf (beide Kanäle grün) und Popup-Screenshots (`screens/`).
**Nicht geprüft:** echte Microsoft-Tenants (keine Zugänge in dieser Umgebung) → K1.

Stufen: **Kritisch** = blockiert 1.0.0 · **Wichtig** = vor 1.0.0 beheben · **Nice-to-have** = später möglich.

## Kritisch

| # | Befund | Fix | Datei | Verifikation |
|---|---|---|---|---|
| K1 | Für 1.0.0 gibt es keinen protokollierten Test mit **echten Tenants** (der e2e-Test simuliert Microsoft lokal). Login-Flows (MFA, SharePoint, Outlook, Entra, Azure-Portal, föderierte IdPs) sind damit für den Store-Build unbestätigt. | Manuelle Testmatrix (unten) mit Store-Build durchführen und Ergebnis in `release-prep/` ablegen. | – | **benötigt Eingabe des Entwicklers** (Testprotokoll) |
| K2 | **Kontrast unter WCAG AA**: `--faint` hat 3,25:1 (hell) bzw. 4,0:1 (dunkel) und wird für kleinen Text genutzt: Abschnittstitel, Tab-Zähler, A–Z-Buchstaben, Platzhalter im Suchfeld. Gefordert sind 4,5:1. | `--faint` hell → `#6b7079` (≈ 4,9:1), dunkel → `#8c919c` (≈ 6,0:1). Alle anderen Text-Tokens liegen bereits über 4,5:1 (fg, muted, accent-text, danger, warn, ok; Akzentknopf 4,6:1). | src/popup/popup.css:15, :40, :56 | Kontrastskript (Python, in Phase 5 als Test `test/contrast.test.ts`), alle Text/Fläche-Paare ≥ 4,5:1 |

## Wichtig

| # | Befund | Fix | Datei | Verifikation |
|---|---|---|---|---|
| W1 | **Container-Zeilen per Tastatur/Screenreader schlecht bedienbar**: Die Zeile ist ein klickbares `div` (nicht fokussierbar). Außerdem liegen Knöpfe (Stern, Aktionen) in einem `role=option` innerhalb von `role=listbox`, was ARIA verbietet. Bedienung klappt nur über Pfeiltasten aus dem Suchfeld. | Liste als `ul`/`li`, Zeilenkopf als `<button aria-expanded>`, Stern als eigener Button; Pfeiltasten-Navigation bleibt. | src/popup/popup.ts:323-359, popup.html:39 | Nur mit Tastatur: Tab → Zeile → Enter klappt auf → Tab erreicht „+ Tab“. axe-core im e2e: 0 Verstöße „aria-required-children/nested-interactive“ |
| W2 | Farbauswahl: `role=radiogroup` ohne Pfeiltasten; jede Farbe ist ein eigener Tab-Stopp (9×). | Roving tabindex + ←/→. | src/popup/popup.ts:418-434 | Tastatur: ein Tab-Stopp, Pfeile wechseln, `aria-checked` folgt |
| W3 | „Darstellung: **Wie Windows**“ ist auf macOS, Linux und ChromeOS falsch. | „Wie System“ (in Phase 5 über i18n). | popup.html:113; popup.ts:147 | Sichtprüfung |
| W4 | Diagnose gehört laut Entscheidung nicht in die Hauptnavigation. Außerdem gibt es keine Stelle mit Version, Datenschutz-Link, Hilfe und „Problem melden“. | Neue Ansicht „?“ (Info): Version, Kurz-Hilfe, Links (Datenschutz, GitHub-Issues, Lizenz) und darunter „Diagnose“. Unten bleiben Sicherung · Mehr · ?. „Service Worker entfernen“ wandert dort unter „Fehlerbehebung“. | popup.html:124-138; popup.ts:164, 633-636 | Popup-Screenshot; e2e prüft, dass Diagnose über „?“ erreichbar ist |
| W5 | Leerer Zustand: Der Sicherungs-Punkt leuchtet ohne Container (nichts zu sichern), Tastaturhinweise sind ohne Funktion sichtbar, das Suchfeld zeigt „0 Container durchsuchen“. | Punkt nur bei ≥ 1 Container, Hinweise und Filter bei 0 Containern ausblenden, Platzhalter „Container suchen“. | popup.ts:253, 545; popup.html:46 | Screenshot leerer Zustand |
| W6 | **„Aktuellen Tab hierher“ verschiebt nicht, sondern dupliziert**: Es öffnet einen neuen Tab im Container, der alte bleibt offen (und ggf. im alten Container). | Variante A: Text „Seite hier neu öffnen“. Variante B: Original-Tab danach schließen. → **Rückfrage** | src/background/index.ts (tab:reopenIn); popup.ts:381 | e2e: Anzahl der Tabs vorher/nachher |
| W7 | **Normale M365-Sitzung wird abgemeldet**: Meldet man sich in einem Container bei einem Dienst an, schreibt Chrome das Cookie zuerst in den normalen Speicher. Tenantry löscht diese Kopie (capture.ts) – und damit eine gleichnamige Anmeldung in Tabs ohne Container. Das ist so gewollt (Isolation), wird Nutzer aber überraschen. | Hinweis im leeren Zustand und im Store-Text: „Microsoft 365 am besten nur noch in Containern nutzen.“ Kein Code-Fix. | popup.ts (Empty-State); Phase 6 | Sichtprüfung; Store-Text enthält den Hinweis |
| W8 | Löschen-Bestätigung „Wirklich löschen?“ sagt nicht, dass die **Anmeldungen unwiderruflich** entfernt werden. Der Zustand bleibt stehen, bis man woanders klickt. | Text „Löschen? Anmeldungen gehen verloren“; nach 4 s automatisch zurücksetzen. | popup.ts:393-410 | Klick → Text → 4 s → zurück |
| W9 | **Fremde Tab-Gruppe wird übernommen**: Nach einem Neustart ordnet `recoverFromGroups` jede Gruppe allein über den **Titel** einem Container zu. Eine selbst angelegte Gruppe „Kunde X“ wird so zum Container, und ihre Tabs werden neu geladen. | Zusätzlich die Farbe vergleichen (Tenantry erzwingt die Containerfarbe ohnehin); reine Zuordnungsfunktion herauslösen und testen. | src/background/groups.ts:92-104 | Unit-Test: Titel gleich, Farbe anders → keine Zuordnung |
| W10 | Der Schalter „Externe IdPs erlauben“ löst Chromes Warnung „Alle Ihre Daten auf allen Websites lesen und ändern“ aus. Der Text davor („fordert Zugriff auf alle https-Seiten an“) erklärt nicht, warum das nötig ist und was Tenantry damit tut. | Erklärung: „Nur nötig, wenn die Anmeldung Ihrer Organisation über einen eigenen Anmeldedienst (ADFS, Okta …) läuft. Tenantry verändert nur Anmelde-Cookies von Microsoft-Seiten.“ Prüfen, ob sich der Zugriff auf konkrete IdP-Hosts eingrenzen lässt (Phase 4). | popup.html:116-119 | Sichtprüfung; Phase-4-Analyse |
| W11 | Fehlermeldungen sind teils technisch oder ohne Handlungsanweisung: „Keine Antwort vom Hintergrunddienst.“, „Unbekannte Anfrage.“, „updateSessionRules fehlgeschlagen“ (nur Konsole, Badge „!“ ohne Erklärung). | Nutzertexte mit nächstem Schritt („Popup schließen und erneut öffnen. Hilft das nicht: Tenantry in chrome://extensions neu laden.“); Badge-„!“ im Popup erklären. | popup.ts:66; index.ts (Badge-Fehler) | Fehler simulieren (Service Worker beenden) → verständliche Meldung |

## Nice-to-have

| # | Befund | Fix | Datei | Verifikation |
|---|---|---|---|---|
| N1 | Das Popup fragt den Diagnose-Status alle 1,5 s ab, auch wenn die Diagnose-Ansicht zu ist. | Nur pollen, solange „?“/Diagnose offen ist oder eine Aufzeichnung läuft. | popup.ts:705-707 | Message-Zähler im SW |
| N2 | `tab:reopenIn` akzeptiert `http:`, `container:openTab` nur `https:`. | Einheitlich https. | index.ts (tab:reopenIn) | Unit/e2e |
| N3 | Keine Unterstützung für `forced-colors` (Windows-Kontrastmodus): Farbpunkte und Auswahl verschwinden. | `@media (forced-colors: active)` mit Rahmen/`Highlight`. | popup.css | Chrome-DevTools-Emulation |
| N4 | Daten gelöschter Container (IndexedDB/Cache mit Präfix) bleiben in der Origin liegen (dokumentiert). | Hinweis in der Doku reicht für 1.0.0. | docs/ARCHITEKTUR.md | – |
| N5 | Badge = erste 2 Zeichen des Namens; „Kunde A“/„Kunde B“ ergeben beide „KU“. | Optional: Initialen der Wörter („KA“, „KB“). | index.ts:updateBadge | Unit-Test |
| N6 | MSAL-Popup-Fenster lassen sich nicht gruppieren (dokumentiert); der Container wird nur über das Badge sichtbar. | Für 1.0.0 nur dokumentieren. | – | – |

## Bereits gut (geprüft)
- Namensprüfung: leer, > 40 Zeichen, Duplikate (unabhängig von Groß/Klein) → verständliche Meldungen (state.ts:78-87).
- Leerer Zustand mit Aktion „Ersten Container anlegen“ (F2), Fehlerbereich `role=alert`, `:focus-visible`-Ring vorhanden, Themes hell/dunkel ohne Konsolenfehler.
- Isolation laut e2e (beide Kanäle): Cookies, document.cookie, localStorage, IndexedDB, Vererbung bei window.open/target=_blank, Strg+T ohne Container, Drag-in-Gruppe, Sicherung/Wiederherstellung.
- Sicherung warnt, dass die Datei mit Anmeldungen Zugangstoken enthält.

## Manuelle Testmatrix (K1 – benötigt Eingabe des Entwicklers)

Build: `npm run build:store`, entpackt laden, frisches Chrome-Profil, Chrome stabil (Windows; wenn möglich zusätzlich macOS).

| # | Szenario | Erwartung | Ergebnis |
|---|---|---|---|
| 1 | Zwei Tenants (A, B) anlegen, je M365 Admin Center mit MFA | jeweils richtiger Tenant, keine Kontoauswahl des anderen | |
| 2 | Outlook Web in A und B (SSO im Container) | richtiges Postfach ohne erneute Anmeldung | |
| 3 | SharePoint/OneDrive in A und B | Anmeldung ohne Schleife | |
| 4 | Entra Admin Center und Azure-Portal | richtiger Tenant | |
| 5 | Teams Web (teams.microsoft.com / teams.cloud.microsoft) | lädt im richtigen Tenant (oder als bekannte Grenze dokumentieren) | |
| 6 | Föderierter Tenant (ADFS/Okta) mit „Externe IdPs erlauben“ | Anmeldung klappt; ohne Schalter verständlicher Hinweis | |
| 7 | Chrome komplett neu starten, Tabs wiederherstellen | Gruppen wieder zugeordnet, Sitzungen erhalten („Angemeldet bleiben“) | |
| 8 | Normaler Tab ohne Container auf admin.microsoft.com | keiner der Tenants angemeldet | |
| 9 | Sicherung mit Anmeldungen → Erweiterung entfernen → Store-Build neu laden → Sicherung laden | Container und Anmeldungen zurück (= Migrationsweg GitHub → Store) | |
| 10 | 25 Container anlegen, Suche/Filter/Favoriten | flüssig, Treffer korrekt | |
| 11 | Dark Mode des Betriebssystems, Toolbar-Icon hell/dunkel | lesbar | |
| 12 | Service-Worker-Konsole während 1–11 | keine Fehler/Warnungen außer erwarteten | |

## Umsetzungsvorschlag (Freigabe F3)
K2, W1–W5, W7–W11, N1, N2 als ein Paket; W6 nach Antwort auf die Rückfrage. Texte zunächst auf Deutsch, Phase 5 überführt sie in `_locales`.
