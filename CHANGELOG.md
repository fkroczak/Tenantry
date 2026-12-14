# Changelog

Alle nennenswerten Änderungen an Tenantry werden hier dokumentiert.
Das Format folgt [Keep a Changelog](https://keepachangelog.com/de/1.1.0/),
die Versionsnummern folgen [Semantic Versioning](https://semver.org/lang/de/) (`MAJOR.MINOR.PATCH`).

## [Unreleased]

## [0.6.0] – 2026-12-14

### Hinzugefügt
- **Schutz der Anmeldungen (Popup → „Schutz“):** Die Cookies aller Container werden mit AES-256-GCM verschlüsselt gespeichert. Der Schlüssel wird aus einem Kennwort abgeleitet (PBKDF2-SHA256, 1 Mio. Runden) und liegt nur im Arbeitsspeicher, solange Tenantry entsperrt ist. Gestohlene Profil-Dateien sind ohne Kennwort wertlos; Chrome selbst schützt seine Cookies nur über das Windows-Konto.
- **Automatische Sperre** beim Schließen von Chrome, bei der Windows-Sperre (Win+L) und nach einstellbarer Inaktivität (Standard 30 Minuten). Gesperrt blockiert Tenantry alle Anfragen der Container-Tabs. **Offene Seiten bleiben samt ungespeicherter Eingaben erhalten** (z. B. ein Mail-Entwurf) und werden verdeckt; entsperrt wird direkt darin. Neue Seitenaufrufe zeigen eine Sperrseite und gehen nach dem Entsperren automatisch weiter.
- **Wiederherstellungsschlüssel** (125 Bit) beim Einrichten, Kontrolle durch Eingabe der letzten 5 Zeichen. Nach dem Entsperren damit wird ein neues Kennwort verlangt. Ohne Kennwort und Schlüssel lassen sich die Anmeldungen verwerfen, die Container bleiben erhalten.
- **Windows Hello / Passkey** (Popup → „Schutz“ → „Windows Hello einrichten“): Entsperren mit Fingerabdruck, Gesicht oder Windows-PIN, alternativ Sicherheitsschlüssel oder Smartphone-Passkey. Über die WebAuthn-Erweiterung PRF entsteht der Schlüssel im Sicherheitschip des Geräts und nur nach Bestätigung; er liegt nie auf der Festplatte. Bis zu 5 Geräte, jederzeit entfernbar. Einrichten verlangt das Kennwort. Kennwort und Wiederherstellungsschlüssel bleiben als Rückfallweg gültig.
- Bremse gegen Durchprobieren: nach 5 Fehlversuchen steigende Wartezeit (bis 15 Minuten).

### Geändert
- **Sicherungen mit Anmeldungen sind jetzt mit Kennwort verschlüsselt** (Format `tenantry-backup/2`). Ältere Sicherungen lassen sich weiter laden; alte Dateien mit Anmeldungen im Klartext sollten gelöscht werden.
- **Diagnose ist jetzt ein Unterpunkt der neuen Ansicht „Hilfe“** (mit Tipps, Anleitung und Fehlerbehebung). Die Leiste unten zeigt Schutz, Sicherung, Mehr und Hilfe; eine laufende Aufzeichnung markiert ein roter Punkt an „Hilfe“. „Service Worker entfernen“ ist von „Mehr“ nach „Hilfe“ umgezogen.
- Neue Berechtigung `idle` (für die automatische Sperre, ohne Hinweis bei der Installation).

### Datensicherheit bei der Umstellung
- Beim Einschalten wird alles verschlüsselt, gegengelesen und zusammen mit den Tresor-Daten in einem Schritt geschrieben; erst danach wird der Klartext gelöscht. Beim Ausschalten umgekehrt. Bricht etwas ab, werden beide Fassungen beim nächsten Laden zusammengeführt. Gesperrt wird nichts geschrieben.

## [0.5.0] – 2026-11-20

### Geändert
- **Neues Popup-Design** („Graphite“), ausgelegt für 20–30 und mehr Tenants: Suche mit Rangfolge (Namensanfang zuerst) und Tastatursteuerung (↑↓, Enter, Esc, /), Filter Alle/Offen/Favoriten, angeheftete ★ Favoriten, kompakte A–Z-Liste. Ein Klick klappt einen Container auf: + Tab, Admin, Outlook, Entra direkt, Aktuellen Tab hierher, Umbenennen/Farbe, Löschen. Sicherung, Diagnose und Mehr als eigene Ansichten.
- **Hell und dunkel** automatisch nach der Windows-Einstellung, per Knopf im Kopf (oder unter „Mehr“) überschreibbar.
- Container lassen sich als Favorit markieren; die Markierung ist Teil der Sicherung.

### Hinzugefügt
- **Update-Funktion:** Tenantry fragt alle paar Stunden das neueste GitHub-Release ab und zeigt neue Versionen mit „↑“ am Symbol und einem Hinweis im Popup. Werden die Dateien im Erweiterungsordner ersetzt, lädt sich Tenantry innerhalb einer Minute selbst neu (oder per „Jetzt neu laden“). Container bleiben dabei erhalten.
- **Installer und Updater für Windows** in der ZIP: `Install-Tenantry.cmd` installiert nach `%LOCALAPPDATA%\Tenantry` und legt im Startmenü „Tenantry aktualisieren“ an. `Tenantry-Update.cmd` lädt das neueste Release in denselben Ordner.
- **Sicherung** im Popup: Container (wahlweise mit Anmeldungen) als Datei speichern und wiederherstellen. Gleichnamige Container werden zusammengeführt, offene Tab-Gruppen wieder zugeordnet. Das Popup erinnert, solange keine Sicherung gespeichert wurde.

### Hinweis
- Container gehen verloren, wenn die Erweiterung in Chrome **entfernt** wird (Chrome löscht dann ihren Speicher). Zum Aktualisieren daher nicht entfernen, sondern den Updater nutzen. Wer auf den festen Installationsordner umsteigt: vorher im Popup eine Sicherung speichern.

## [0.4.1] – 2026-11-20

### Behoben
- SharePoint-Anmeldung in Containern schlug wieder fehl („Eine Anmeldung ist nicht möglich“ bzw. Anmeldeschleife). SharePoint schickt seit Kurzem nach jedem Anmelde-Cookie (`FedAuth`, `rtFa`, `SPA_RT`, `SIMI`, …) einen zweiten Set-Cookie-Header, der die *partitionierte* Variante (`Partitioned`, CHIPS) gleichen Namens löscht. Tenantry hat `Partitioned` ignoriert und dadurch das gerade gesetzte Cookie sofort wieder gelöscht. Partitionierte Cookies werden jetzt wie in Chrome getrennt geführt; bei gleichem Namen wird das unpartitionierte Cookie gesendet.

### Hinzugefügt
- GitHub-Workflow „Release“: Liegt auf `main` eine Version ohne Release, werden Typen, Unit- und End-to-End-Tests geprüft, `tenantry-X.Y.Z.zip` gebaut und als GitHub-Release `vX.Y.Z` mit dem CHANGELOG-Abschnitt veröffentlicht.

## [0.4.0] – 2026-11-20

### Hinzugefügt
- Diagnose-Aufzeichnung im Popup („Diagnose“: Starten, Stoppen, Exportieren, Leeren). Protokolliert für die M365-Domains Requests, Weiterleitungen, Status, gesendete und gesetzte Cookies (nur Namen und Prüfsumme), Formularfeld-Namen und Tenantrys eigene Schritte (Regel-Updates, Wiederholungen, Script-Cookies) und vergleicht die gesendeten Cookies mit dem Container. Cookie-Werte, Token und Formularinhalte werden nicht gespeichert. Die Aufzeichnung endet nach 30 Minuten automatisch und verfällt mit dem Browser.

## [0.3.0] – 2026-11-16

### Geändert
- Feste Erweiterungs-ID `lilkabchipnpplblekhiknflngomlmpk` über `key` im Manifest. Container und Anmeldungen bleiben erhalten, auch wenn die entpackte Erweiterung aus einem anderen Ordner geladen wird. Einmalig beim Umstieg sind die Container leer, weil sich die ID ändert.
- Neues Logo: drei Kacheln in Microsoft-Farben und ein „+“ für einen neuen Tenant. Quelle `static/icons/icon.svg`, PNGs per `scripts/render-icons.mjs`.

## [0.2.0] – 2026-11-16

### Geändert
- Leere neue Tabs (Strg+T, „+“, Lesezeichen, eingetippte Adressen) landen nicht mehr im Container. Setzt Chrome einen neuen Tab von selbst in eine Container-Gruppe, nimmt Tenantry ihn wieder heraus. Container-Tabs entstehen nur noch über „+ Tab“/„In Container öffnen“ im Popup, über Links und Popups einer Container-Seite oder per Drag & Drop in die Gruppe.

## [0.1.1] – 2026-11-16

### Behoben
- SharePoint-Anmeldung in Containern schlug fehl („Das hat leider nicht geklappt“ auf `/_forms/default.aspx` bzw. „Eine Anmeldung ist nicht möglich“). SharePoint setzt `FedAuth`/`rtFa` auf einem 302 und leitet sofort weiter, bevor die DNR-Regeln aktualisiert sind. Tenantry vergleicht jetzt den tatsächlich gesendeten Cookie-Header jeder Seitennavigation (GET) mit dem Container und wiederholt die Navigation, wenn bereits bekannte Cookies fehlten (max. 3× pro 30 s und Tab).

## [0.1.0] – 2026-11-13

Erster Prototyp (Phase 1).

### Hinzugefügt
- Container-Verwaltung: anlegen, umbenennen, löschen; Name und Farbe je Container (gespeichert in `chrome.storage.local`). Beim ersten Start werden „Tenant A“ und „Tenant B“ angelegt.
- Darstellung als Chrome-Tab-Gruppen; neue Tabs, Popups (`window.open`, `target=_blank`) und Redirects erben den Container. Wiederherstellung nach Browser-Neustart über den Gruppentitel.
- Cookie-Isolierung: Set-Cookie (auch auf 30x) wird per `webRequest` erfasst, der Cookie-Header per declarativeNetRequest-Session-Rules (an die Tab-ID gebunden) ersetzt; HttpOnly, Secure, SameSite, Cookie-Präfixe werden berücksichtigt. Native Kopien werden bereinigt.
- Storage-Isolierung im MAIN-World-Script: `document.cookie`, `localStorage`, `sessionStorage`, IndexedDB, Cache Storage, BroadcastChannel, Web Locks und SharedWorker pro Container; Service-Worker-Registrierung in Containern blockiert.
- Popup: Container-Liste, „+ Tab“ mit wählbarer Startseite, aktueller Container, „In Container öffnen“, Optionen für externe IdPs und Service-Worker-Bereinigung.
- Build mit esbuild, Unit-Tests (vitest), End-to-End-Test mit Chromium.

[Unreleased]: https://github.com/fkroczak/Tenantry/compare/v0.6.0...HEAD
[0.6.0]: https://github.com/fkroczak/Tenantry/releases/tag/v0.6.0
[0.5.0]: https://github.com/fkroczak/Tenantry/releases/tag/v0.5.0
[0.4.1]: https://github.com/fkroczak/Tenantry/releases/tag/v0.4.1
[0.4.0]: https://github.com/fkroczak/Tenantry/releases/tag/v0.4.0
[0.3.0]: https://github.com/fkroczak/Tenantry/releases/tag/v0.3.0
[0.2.0]: https://github.com/fkroczak/Tenantry/releases/tag/v0.2.0
[0.1.1]: https://github.com/fkroczak/Tenantry/releases/tag/v0.1.1
[0.1.0]: https://github.com/fkroczak/Tenantry/releases/tag/v0.1.0
