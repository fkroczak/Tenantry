# Tenantry

Chrome-Erweiterung (Manifest V3), mit der sich **mehrere Microsoft-365-Tenants gleichzeitig in einem Chrome-Profil** nutzen lassen. Jeder Tenant läuft in einem eigenen **Container**, ähnlich wie die Firefox Multi-Account Containers oder SessionBox.

* Jeder Container wird als **Chrome-Tab-Gruppe** mit eigenem Namen und eigener Farbe dargestellt.
* Container haben **eigene Cookies**: Set-Cookie wird abgefangen, ausgehende Requests erhalten per declarativeNetRequest die Cookies des Containers (HttpOnly/Secure inklusive).
* **localStorage, sessionStorage, IndexedDB** u. a. sind pro Container getrennt, was für MSAL-Tokens wichtig ist.
* Links, die eine Container-Seite in einem neuen Tab öffnet, Popups (`window.open`) und Redirects **erben** den Container. Leere neue Tabs (Strg+T, „+“, Lesezeichen, eingetippte Adressen) bleiben ohne Container, auch wenn Chrome sie neben einem gruppierten Tab einsortiert. Weitere Container-Tabs entstehen über „+ Tab“ im Popup oder indem man einen Tab in die Gruppe zieht.
* Keine Tracker. Alle Daten bleiben lokal in `chrome.storage`. Einzige eigene Verbindung: die Abfrage des neuesten Releases bei `api.github.com` (Update-Prüfung, ohne Nutzerdaten).

> Status: Prototyp (Phase 1). Architektur und bekannte Grenzen stehen in [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md).

## Bauen

Voraussetzung: Node.js ≥ 20.

```bash
npm install
npm run build        # erzeugt dist/
npm run dev          # Watch-Modus
npm test             # Unit-Tests (vitest)
npm run typecheck
npm run e2e          # End-to-End-Test (Playwright + Chromium + openssl nötig, siehe unten)
```

## Installieren (Windows)

1. Beim [neuesten Release](https://github.com/fkroczak/Tenantry/releases/latest) `tenantry-X.Y.Z.zip` herunterladen und entpacken.
2. Im entpackten Ordner **`Install-Tenantry.cmd`** doppelklicken. Der Installer kopiert Tenantry nach `%LOCALAPPDATA%\Tenantry`, legt im Startmenü **„Tenantry aktualisieren“** an, kopiert den Pfad in die Zwischenablage und öffnet `chrome://extensions`.
3. Einmalig: **Entwicklermodus** einschalten → **„Entpackte Erweiterung laden“** → Ordner `%LOCALAPPDATA%\Tenantry` wählen.

### Aktualisieren

* Tenantry prüft alle paar Stunden auf GitHub, ob es ein neues Release gibt. Dann zeigt das Symbol **„↑“** und das Popup einen Update-Hinweis.
* Startmenü → **„Tenantry aktualisieren“** (oder `Tenantry-Update.cmd` im Tenantry-Ordner) lädt das neue Release in **denselben Ordner**. Tenantry erkennt die neuen Dateien und lädt sich innerhalb einer Minute selbst neu (oder im Popup „Jetzt neu laden“).
* **Die Erweiterung nie entfernen, um sie zu aktualisieren.** Container und Anmeldungen liegen im Chrome-Profil (`chrome.storage`) und bleiben beim Neuladen erhalten. Chrome löscht sie aber, sobald die Erweiterung entfernt wird.

### Schutz der Anmeldungen (empfohlen)

Popup → **„Schutz“**: verschlüsselt die Anmeldungen aller Container mit einem Kennwort (mind. 10 Zeichen, reine Zahlen-PIN mind. 12 Ziffern).

* Beim Einrichten zeigt Tenantry einmalig einen **Wiederherstellungsschlüssel**. Ausdrucken oder im Firmen-Passwortmanager ablegen. Damit kommt man an die Anmeldungen, wenn das Kennwort vergessen wurde.
* Tenantry **sperrt sich** beim Schließen von Chrome, bei der Windows-Sperre (Win+L) und nach Inaktivität (einstellbar, Standard 30 Min.). Gesperrt werden offene Container-Seiten verdeckt und vom Netz getrennt, **ungespeicherte Eingaben bleiben erhalten**. Entsperrt wird direkt in der Seite oder im Popup, danach geht es überall weiter. Sperren von Hand: Schloss-Symbol im Popup.
* **Windows Hello** (empfohlen): unter „Schutz“ → „Windows Hello einrichten“. Danach reicht zum Entsperren Fingerabdruck, Gesicht oder Windows-PIN. Der Schlüssel bleibt im Sicherheitschip des Rechners, und das Kennwort muss kaum noch eingetippt werden (weniger Gelegenheit für Keylogger). Das Kennwort bleibt als Rückfallweg gültig und sollte deshalb trotzdem stark sein. Voraussetzung ist ein Windows/Chrome mit der WebAuthn-Erweiterung „PRF“; sonst meldet Tenantry das beim Einrichten. Sicherheitsschlüssel (z. B. YubiKey 5) und Smartphone-Passkeys funktionieren ebenso.
* Kennwort und Wiederherstellungsschlüssel verloren: Auf der Sperransicht lassen sich die Anmeldungen verwerfen. Container bleiben erhalten, man meldet sich neu an.
* Nach einem Update lädt sich Tenantry neu und ist danach gesperrt.

### Sicherung

Popup → **„Sicherung“**: speichert die Container als Datei, wahlweise samt Anmeldungen. Die Anmeldungen werden dann mit einem eigenen Kennwort verschlüsselt. „Sicherung laden“ stellt sie wieder her, auch nach einer Neuinstallation. Gleichnamige Container werden zusammengeführt, offene Tab-Gruppen mit dem Namen eines Containers werden ihm wieder zugeordnet.

## Aus dem Quellcode in Chrome laden

1. `npm run build`
2. `chrome://extensions` öffnen und oben rechts den **Entwicklermodus** einschalten.
3. **„Entpackte Erweiterung laden“** klicken und den Ordner `dist/` auswählen.
4. Tenantry an die Symbolleiste anheften (Puzzle-Symbol → Pin).

Beim ersten Start legt Tenantry zwei Container an: **Tenant A** (blau) und **Tenant B** (orange).
Nach Code-Änderungen: neu bauen und in `chrome://extensions` auf ↻ klicken. Offene Container-Tabs werden dabei automatisch wieder zugeordnet und neu geladen.

## Bedienung (Popup)

Das Popup ist für viele Tenants (20–30 und mehr) ausgelegt:

* **Kopf:** Container des aktuellen Tabs, Update-Hinweis (falls vorhanden) und Umschalter für die Darstellung (wie Windows → hell → dunkel).
* **Suche:** Tippen filtert sofort (Treffer am Namensanfang zuerst). <kbd>↑</kbd>/<kbd>↓</kbd> wählt, <kbd>Enter</kbd> öffnet einen neuen Tab im gewählten Container, <kbd>Esc</kbd> leert die Suche, <kbd>/</kbd> springt ins Suchfeld. Gibt es keinen gleichnamigen Container, bietet die Liste „Container … anlegen“ an.
* **Filter:** Alle · Offen (Container mit offenen Tabs) · ★ Favoriten.
* **Liste:** oben die ★ Favoriten, darunter alle Container A–Z. Der Stern an einer Zeile heftet sie an.
* **Aufgeklappte Zeile** (Klick auf einen Container): **+ Tab** öffnet die eingestellte Startseite, **Admin**, **Outlook** und **Entra** öffnen direkt die jeweilige App; außerdem *Aktuellen Tab hierher*, *Umbenennen / Farbe* und *Löschen* (zweimal klicken; Tabs verlassen die Gruppe, Cookies werden gelöscht).
* **+** neben der Suche: neuen Container anlegen (eine noch freie Farbe ist vorgewählt).
* **Unten:**
  * *Schutz*: Anmeldungen mit Kennwort verschlüsseln, automatische Sperre (siehe unten). Ein Punkt erinnert, solange der Schutz aus ist.
  * *Sicherung*: Container (optional mit Anmeldungen) als Datei speichern und wiederherstellen. Ein Punkt erinnert, solange keine Sicherung existiert.
  * *Mehr*: Startseite für „+ Tab“, Darstellung, Update-Prüfung, externe IdPs (ADFS, Okta …).
  * *Hilfe*: Tipps, Anleitung, Fehlerbehebung (Service Worker entfernen) und **Diagnose** (zeichnet den Anmeldeablauf ohne Cookie-Werte auf, zum Melden von Problemen). Ein roter Punkt zeigt eine laufende Aufzeichnung.

Ein Tab, den man in die Gruppe eines anderen Containers zieht, wechselt den Container und wird neu geladen.

## Testanleitung: zwei Tenants parallel

Voraussetzung: zwei Konten aus **verschiedenen** Tenants, z. B. `admin@contoso.onmicrosoft.com` und `admin@fabrikam.onmicrosoft.com`.

1. **Vorbereitung:** Am besten in einem frischen Chrome-Profil testen, oder vorher alle M365-Tabs schließen und sich in normalen Tabs bei Microsoft abmelden. Tabs ohne Container nutzen weiterhin Chromes normalen Cookie-Speicher.
2. Popup öffnen → Startseite **„Microsoft 365 Admin Center“** → bei **Tenant A** auf **+ Tab** klicken.
   * Ein Tab in der blauen Gruppe „Tenant A“ öffnet sich, das Symbol trägt das Badge „TE“.
   * Mit Konto **Contoso** anmelden (inkl. MFA).
3. Popup → bei **Tenant B** auf **+ Tab** klicken → mit Konto **Fabrikam** anmelden.
   * Es darf **keine** automatische Anmeldung als Contoso erfolgen. Die Kontoauswahl von Microsoft zeigt Contoso nicht an.
4. Beide Admin Center prüfen: Oben rechts (Profilbild) und unter *Einstellungen → Organisationsprofil* steht jeweils der richtige Tenant.
5. **Outlook Web:** Startseite auf **„Outlook Web“** stellen, dann bei Tenant A und bei Tenant B je **+ Tab** klicken.
   * Ohne erneute Anmeldung (SSO innerhalb des Containers) öffnet sich jeweils das richtige Postfach.
   * Alternativ im Admin-Center-Tab per Strg/Cmd-Klick einen Link auf Outlook öffnen. Der neue Tab landet automatisch in derselben Gruppe.
6. **Parallelbetrieb:** Zwischen den Tabs hin- und herwechseln und in beiden Admin Centern sowie Outlooks Aktionen ausführen (Benutzerliste laden, Mail öffnen). Keine Seite darf in den anderen Tenant springen.
7. **Neu laden / Neustart:** Alle Tabs mit F5 neu laden, dann Chrome komplett beenden und neu starten (Tabs wiederherstellen). Die Gruppen werden über ihren Namen wieder den Containern zugeordnet, die Seiten neu geladen, und bei persistenten Logins („Angemeldet bleiben“) bleiben beide Sitzungen erhalten.
8. **Gegenprobe:** Einen normalen Tab ohne Container auf `https://admin.microsoft.com` öffnen. Hier darf **keiner** der beiden Tenants angemeldet sein.

### Fehlersuche

* **Service-Worker-Konsole:** `chrome://extensions` → Tenantry → „Service Worker“ → Konsole. Hilfreich sind z. B.:
  ```js
  await chrome.declarativeNetRequest.getSessionRules()   // Regeln pro Tab
  await chrome.storage.session.get()                      // Tab→Container
  ```
* **In der Seite (DevTools):** `performance.getEntriesByType('navigation')[0].serverTiming` muss einen Eintrag `tenantry` enthalten.
* **Login-Schleife / falscher Tenant:** Tab neu laden. Hilft das nicht, im Popup *Service Worker entfernen* klicken. Bei föderierten Tenants *Externe IdPs erlauben* aktivieren.
* **Badge „!“:** Die Regeln konnten nicht gesetzt werden (Details in der Service-Worker-Konsole).

## Automatisierte Tests

* `npm test`: Cookie-Parser (RFC 6265, Präfixe, Max-Age), Regel-Generator (Host-only vs. Domain, SameSite, Catch-all, Server-Timing-Payload) und die Konsistenz zwischen Scope und Manifest.
* `npm run e2e`: Startet Chromium mit der Erweiterung und leitet die Microsoft-Hostnamen per `--host-resolver-rules` auf einen lokalen HTTPS-Testserver um. Geprüft werden zwei Container mit Logins inkl. 302-Set-Cookie, Cookie-Header, `fetch`, `document.cookie` (lesen/schreiben, HttpOnly verborgen), localStorage/sessionStorage/IndexedDB, ein Tab ohne Container, `window.open`, `target=_blank`, Tab-Gruppen sowie Umbenennen und Löschen. Benötigt `playwright` (global oder `npm i -D playwright`) und `openssl`. Ersetzt **nicht** den Test mit echten Tenants.

## Versionierung

Tenantry nutzt [Semantic Versioning](https://semver.org/lang/de/) im Format **`MAJOR.MINOR.PATCH`** (z. B. `0.1.0`):

| Teil | Wann erhöhen | Beispiel |
|---|---|---|
| `PATCH` | Fehlerbehebungen ohne neue Funktionen | `0.1.0` → `0.1.1` |
| `MINOR` | neue Funktionen, abwärtskompatibel | `0.1.1` → `0.2.0` |
| `MAJOR` | inkompatible Änderungen (z. B. gespeicherte Container müssen migriert werden) | `0.9.0` → `1.0.0` |

Solange die Version mit `0.` beginnt, ist Tenantry ein Prototyp. `1.0.0` markiert den ersten stabilen Stand.

* **Einzige Quelle** ist `package.json`. `static/manifest.json` wird automatisch angeglichen; ein Test prüft die Übereinstimmung.
* Die aktuelle Version steht im Popup oben rechts und in `chrome://extensions`.
* Änderungen werden in [CHANGELOG.md](CHANGELOG.md) unter **„Unreleased“** gesammelt.

**Release erstellen** (auf einem sauberen Arbeitsstand):

```bash
npm run release:patch     # oder release:minor / release:major
```

`npm version` erhöht die Nummer, überträgt sie ins Manifest, macht im CHANGELOG aus „Unreleased“ einen datierten Abschnitt und erstellt Commit und Git-Tag `vX.Y.Z`.

Sobald dieser Stand auf `main` liegt (Push oder gemergter PR), veröffentlicht der Workflow [`.github/workflows/release.yml`](.github/workflows/release.yml) automatisch das GitHub-Release: Er prüft Typen, Unit- und End-to-End-Tests, baut `tenantry-X.Y.Z.zip` und hängt es mit dem CHANGELOG-Abschnitt als Notizen an das Release `vX.Y.Z`. Existiert das Release schon, passiert nichts. Lokal lässt sich das Paket weiterhin mit `npm run package` bauen.

## Datenschutz

Tenantry sendet keinerlei Nutzerdaten nach außen und enthält keine Analyse- oder Tracking-Funktionen. Für die Update-Prüfung ruft die Erweiterung alle paar Stunden `https://api.github.com/repos/fkroczak/Tenantry/releases/latest` ab (ein anonymer GET ohne Cookies oder Kennungen). Container-Cookies liegen in `chrome.storage.local` (persistente Cookies) bzw. `chrome.storage.session` (Session-Cookies) des Chrome-Profils, **unverschlüsselt**. Die Erweiterung sollte daher nur auf vertrauenswürdigen Geräten genutzt werden.

## Lizenz

MIT
