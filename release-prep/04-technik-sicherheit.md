# Phase 4 – Technik und Sicherheit

Stand: 2026-12-09, Basis `c919f8b`. Alle Aussagen zu Berechtigungen wurden **in Chromium gemessen**: e2e mit geänderten Manifesten und `chrome.management.getPermissionWarningsByManifest`.

## 1. Berechtigungen

### Gemessene Installationswarnungen

| Variante | Warnungen, die Chrome bei der Installation zeigt |
|---|---|
| heute (0.5.0) | Read and change your data on a number of websites · **Read your browsing history** · **Block content on any page** · View and manage your tab groups |
| **Vorschlag** (ohne `tabs`, ohne `browsingData`*, `declarativeNetRequestWithHostAccess`) | Read and change your data on a number of websites · Read your browsing history · View and manage your tab groups |
| theoretisch zusätzlich ohne `webNavigation` | Read and change your data on a number of websites · View and manage your tab groups |

\* `browsingData` erzeugt keine Warnung, siehe P3.

### Einzelbewertung

| # | Berechtigung | Befund | Empfehlung | Nachweis |
|---|---|---|---|---|
| P1 | `tabs` | Wird nur für `tab.url`/`pendingUrl` gebraucht. Für Microsoft-Seiten liefern die Host-Berechtigungen die URL ohnehin. Ohne `tabs` sieht Tenantry die Adressen **anderer** Websites nicht mehr. Folge: „Seite hier neu öffnen“ erscheint nur noch auf Microsoft-Seiten, was fachlich ohnehin richtig ist. | **entfernen** | e2e (store) ohne `tabs`: alle Prüfungen ✔ |
| P2 | `declarativeNetRequest` | Erzeugt die Warnung „Block content on any page“. Tenantry ändert Header nur auf Hosts, für die es Host-Rechte hat. | **ersetzen durch `declarativeNetRequestWithHostAccess`** (gleiche API, keine Warnung) | e2e ✔, Warnung entfällt (gemessen) |
| P3 | `browsingData` | Nur für den Knopf „Service Worker der M365-Seiten entfernen“; löscht ausschließlich Service Worker + Cache der festen Liste `KNOWN_APP_ORIGINS`. Keine Installationswarnung. | **Option A (empfohlen): behalten** und im Store begründen. Option B: `optional_permissions` und beim Klick anfragen. Risiko bei B: Chromes Berechtigungsdialog kann das Popup schließen, bevor gelöscht wird (nur manuell prüfbar). | e2e ohne `browsingData` ✔ (Knopf ist dort nicht abgedeckt) |
| P4 | `webNavigation` | Erzeugt „Read your browsing history“. Wird für die **Vererbung** gebraucht (`onCreatedNavigationTarget`: window.open, target=_blank) und für die Diagnose. | **behalten**, im Store begründen | Versuch ohne `webNavigation`: ✘ „Popup (window.open) erbt Container A“, ✘ „Neuer Tab (target=_blank) erbt Container B“ |
| P5 | `cookies` | Nötig, um native Kopien von Container-Cookies zu löschen (Isolation). | behalten | – |
| P6 | `webRequest` | Nötig: Set-Cookie erfassen (`extraHeaders`), veraltete Cookies erkennen, Diagnose. Nur beobachtend, nicht blockierend. | behalten | – |
| P7 | `storage`, `alarms`, `tabGroups` | Kernfunktion (Container, Ablauf-Bereinigung, Tab-Gruppen). | behalten | – |
| P8 | Host-Rechte: 12 Muster inkl. `*.microsoft.com`, `*.office.com`, `*.sharepoint.com` | Breit (z. B. auch learn.microsoft.com), aber jede Domain liegt im Anmelde- und App-Pfad von M365. Eine Einengung auf einzelne Subdomains riskiert kaputte Anmeldungen (Weiterleitungen über wechselnde Hosts), und der Praxistest lief mit dem heutigen Umfang. | Für 1.0.0 **unverändert**, im Store einzeln begründen. Einengung erst mit Telemetrie-freier Diagnose-Auswertung nach Release. | – |
| P9 | optional `https://*/*` („eigener Anmeldedienst“) | Fordert beim Einschalten Zugriff auf **alle** Websites an, nötig ist aber nur der Host des IdP (DNR verlangt Host-Rechte für den Initiator). | **Rückfrage F4-a:** Für 1.0.0 behalten (Option A) oder auf den eingegebenen IdP-Host einengen (Option B: Eingabefeld „adfs.contoso.com“ → `permissions.request({origins:['https://adfs.contoso.com/*']})`)? B ist sauberer für Review und Vertrauen, aber neu und ohne e2e-Abdeckung für föderierte Logins. | – |

## 2. Content Security Policy

- Heute gilt der MV3-Standard: `script-src 'self'; object-src 'self'`. Es gibt keine Inline-Skripte (`theme.js` ist eine eigene Datei) und kein `eval`/`new Function`. Das einzige `innerHTML` setzt feste SVG-Konstanten (popup.ts).
- **Empfehlung C1:** explizite, strengere CSP für Erweiterungsseiten, je Kanal:
  - store: `script-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; connect-src 'none'`
  - github: wie store, aber `connect-src 'self' https://api.github.com` (Update-Prüfung + eigenes manifest.json)
  - Umsetzung in `scripts/channel.mjs` (`manifestFor`), Test in `test/channel.test.ts`, e2e beider Kanäle.

## 3. Remote Code und externe Requests

| Prüfung | Ergebnis |
|---|---|
| Remote Code (Skripte von außen, `eval`, `new Function`, `import()` von URLs) | keiner – alles gebündelt |
| Netzwerkaufrufe Store-Build (`fetch`, XHR, WebSocket, `sendBeacon` in dist/*.js) | **keine**. Alle URLs im Code sind Ziele für neue Tabs oder Cookie-Adressen. |
| Netzwerkaufrufe GitHub-Build | `api.github.com/repos/fkroczak/Tenantry/releases/latest` (≤ alle 6 h, ohne Cookies/Kennungen) + `chrome.runtime.getURL('manifest.json')` (lokal) |
| Analytics/Tracking | keine |
| MAIN-World-Script | Teil des Pakets, überschreibt Storage-APIs nur in Container-Tabs; außerhalb von Containern installiert es nichts (`main.ts`: `if (ctx) install(ctx)`) |

## 4. Sicherheit

| # | Thema | Befund | Bewertung / Empfehlung |
|---|---|---|---|
| S1 | Speicherung | Container-Cookies inkl. Refresh-Token liegen **unverschlüsselt** in `chrome.storage.local`. Chrome verschlüsselt seine eigenen Cookies mit dem OS-Schlüsselbund; Tenantry-Daten sind damit auf Dateiebene schwächer geschützt als native Cookies. | Ehrlich offenlegen (Datenschutzerklärung, Store, SECURITY.md). Verschlüsselung ohne Nutzergeheimnis wäre Schein-Sicherheit → kein Fix für 1.0.0. |
| S2 | Session-Cookies | `chrome.storage.session` hat die Standard-Zugriffsstufe (nur vertrauenswürdige Kontexte), Content-Scripts lesen dort nicht. | ok |
| S3 | Nachrichten | `onMessage` prüft `sender.id`; Popup-Befehle nur von Erweiterungsseiten, Content-Befehle nur aus Tabs; `setCookie` nur für Container-Tabs auf Scope-URLs, max. 8 KB; Sicherung max. 20 MB. | ok |
| S4 | Seite → Erweiterung | Seiten-Scripts sehen über `document.cookie` nur nicht-HttpOnly-Cookies ihres Hosts (wie ohne Erweiterung). Die Bridge filtert pro Frame-Host. | ok |
| S5 | Isolation ≠ Sicherheitsgrenze | Scripts derselben Origin können den nativen Speicher lesen (dokumentiert). | Im Store/Marketing **nicht** „sicher getrennt“ versprechen, sondern „getrennte Sitzungen“. |
| S6 | Sicherungsdatei | Mit „Anmeldungen einschließen“ enthält sie Zugangstoken im Klartext. Das Popup warnt. | ok; in Datenschutzerklärung erwähnen. |
| S7 | Logs | URLs in Logs gekürzt (F2), Diagnose speichert keine Werte (getestet). | ok |
| S8 | Abhängigkeiten | Keine Laufzeit-Abhängigkeiten; `npm audit` 0. | ok |

## 5. Performance

| # | Befund | Empfehlung |
|---|---|---|
| L1 | Alarm `purge` weckt den Service Worker **jede Minute**, auch ohne Container. | Nice-to-have: Alarm nur setzen, wenn Cookies mit Ablaufzeit existieren, und auf den nächsten Ablauf legen (min. 1 min). |
| L2 | Auf jeder Microsoft-Seite (alle Frames, auch ohne Container) sendet die Bridge `content:hello` (oft doppelt: eigenes Hello + `sync` der MAIN-World). | Nice-to-have: doppeltes Hello zusammenlegen. Komplett vermeiden ist riskant (Erkennung „Regeln noch nicht aktiv“). |
| L3 | `webRequest`-Listener mit `extraHeaders` für alle Scope-Requests | Listener brechen ohne Container sofort ab (`tabId`-Prüfung). Akzeptabel. |
| L4 | Paketgröße Store: background 48 KB, popup 24 KB, content 18 KB, nicht minifiziert | ok (lesbar fürs Review) |

## 6. manifest.json für 1.0.0 (Vorschlag)

| Feld | Heute | 1.0.0 |
|---|---|---|
| `version` | 0.5.0 | 1.0.0 (über `npm run release:major`, Phase 8) |
| `name` / `description` / `action.default_title` | DE fest | `__MSG_…__` (Phase 5) + `default_locale: "en"` |
| `homepage_url` | – | `https://tenantry.kroczak.de/` |
| `permissions` | 9 | `storage, tabGroups, webRequest, webNavigation, declarativeNetRequestWithHostAccess, cookies, alarms, browsingData` (P1, P2; P3 Option A) |
| `content_security_policy` | Standard | explizit je Kanal (C1) |
| `key` | im Quell-Manifest | nur GitHub-Kanal (erledigt, F2) |
| `minimum_chrome_version` | 121 | unverändert |
| `incognito` | not_allowed | unverändert |
| `optional_host_permissions` | `https://*/*` | je nach F4-a |

## 7. Begründungen für das Store-Formular (Entwurf, wird in Phase 6 übersetzt)

| Berechtigung | Begründung |
|---|---|
| Host-Rechte (Microsoft-Domains) | Tenantry trennt Anmeldungen ausschließlich auf den Anmelde- und App-Domains von Microsoft 365. Dafür muss es auf diesen Domains Cookies lesen/setzen und den Cookie-Header pro Tab ersetzen. Andere Websites werden nicht verändert. |
| `cookies` | Entfernt Kopien von Container-Cookies aus dem normalen Cookie-Speicher, damit Tabs ohne Container nicht in einem Container-Tenant angemeldet werden. |
| `webRequest` | Liest `Set-Cookie` von Microsoft-Antworten in Container-Tabs, um sie dem Container zuzuordnen. Nur beobachtend. |
| `declarativeNetRequestWithHostAccess` | Setzt pro Container-Tab den Cookie-Header für Microsoft-Domains. |
| `webNavigation` | Erkennt, wenn ein Container-Tab einen neuen Tab oder ein Pop-up öffnet, damit dieser im selben Container bleibt. |
| `tabGroups` | Stellt jeden Container als benannte, farbige Tab-Gruppe dar. |
| `storage` | Speichert Container, Einstellungen und Container-Cookies lokal im Browser. |
| `alarms` | Entfernt abgelaufene Container-Cookies regelmäßig. |
| `browsingData` | Nur auf Klick „Service Worker entfernen“: löscht Service Worker und Cache fest benannter Microsoft-365-Adressen, wenn eine Seite eine falsche Sitzung zeigt. |
| optional Host-Rechte | Nur auf Wunsch: Anmeldung über den eigenen Anmeldedienst der Organisation (ADFS, Okta …). |

## Umsetzungsvorschlag (Freigabe F4)
P1, P2, P3-A, C1, `homepage_url`, L1, L2 – plus P9 je nach Antwort F4-a. Tests: Unit (Manifest/CSP je Kanal), e2e beider Kanäle, Warnungsmessung erneut.
