# Tenantry – Architektur

## Überblick

```
┌───────────────────────── Chrome-Profil ──────────────────────────────┐
│                                                                      │
│  Popup (popup.html/ts)  ──runtime.sendMessage──►  Service Worker     │
│                                                   (background.js)    │
│                                                   ├─ state.ts   Container, Tab→Container, Gruppe→Container
│                                                   ├─ jar.ts     Cookie-Speicher je Container
│                                                   ├─ capture.ts Set-Cookie abfangen (webRequest, beobachtend)
│                                                   ├─ rules.ts   DNR-Regeln berechnen (rein, getestet)
│                                                   ├─ dnr.ts     Session-Rules je Tab anwenden
│                                                   └─ groups.ts  Tab-Gruppen (Name/Farbe)
│                                                        │  ▲
│                       DNR Session Rules (tabIds=[tab]) │  │ webRequest.onHeadersReceived
│                       • Cookie-Header  := Container    ▼  │ (Set-Cookie, extraHeaders)
│  Tab (Container A) ───────── Netzwerk ──────────────► login.microsoftonline.com, *.office.com …
│    │                  • Server-Timing  := {cid, JS-Cookies}
│    ├─ content-main.js   (MAIN, document_start)
│    │     document.cookie / localStorage / sessionStorage / IndexedDB /
│    │     CacheStorage / BroadcastChannel / Web Locks / SharedWorker → Container-Namensraum
│    └─ content-bridge.js (ISOLATED) ◄── CustomEvent ──► MAIN
│             ▲ runtime.sendMessage / tabs.sendMessage
│             └────────────────────────────────► Service Worker
└──────────────────────────────────────────────────────────────────────┘
```

## Dateistruktur

| Pfad | Zweck |
|---|---|
| `static/manifest.json` | MV3-Manifest (Berechtigungen, Content-Scripts) |
| `src/shared/scope.ts` | Scope-Domains (eine Quelle der Wahrheit, Test prüft das Manifest) |
| `src/shared/cookies.ts` | RFC-6265-Parser, Domain-/Pfad-Matching, Serialisierung |
| `src/shared/payload.ts` | Kodierung des Kontexts für den `Server-Timing`-Header |
| `src/shared/types.ts` | Container-Modell, Farben, Nachrichtentypen |
| `src/background/*` | Service Worker (siehe Diagramm) |
| `src/background/stale.ts` | Erkennt Navigationen mit veralteten Cookies (Redirect-Race) |
| `src/background/update.ts` | Release-Prüfung (GitHub-API), Selbst-Neuladen bei neuen Dateien im Ordner |
| `src/background/backup.ts` | Sicherung/Wiederherstellung der Container (Datei, Anmeldungen mit Kennwort verschlüsselt) |
| `src/shared/vaultCrypto.ts` | Kryptografie des Tresors (WebCrypto: AES-256-GCM, PBKDF2, Schlüssel-Slots) |
| `src/background/vault.ts` | Tresor-Zustand: Slots, Datenschlüssel im Arbeitsspeicher, Fehlversuche, Einstellungen |
| `src/background/security.ts` | Sperren/Entsperren, Einrichten/Ausschalten, automatische Sperre (`chrome.idle`) |
| `src/popup/lock.*` | Sperrseite in Container-Tabs |
| `static/updater/*` | Windows-Installer und -Updater (landen im Wurzelverzeichnis der ZIP) |
| `src/background/diag.ts`, `diagFormat.ts` | Diagnose-Aufzeichnung (Popup → „Hilfe“ → „Diagnose“), Werte nur als Länge + Prüfsumme |
| `src/content/main.ts` | Isolierung in der Seite (MAIN-World) |
| `src/content/bridge.ts` | Vermittler Seite ↔ Service Worker (ISOLATED-World) |
| `src/popup/*` | Popup-UI (ohne Framework) |
| `scripts/build.mjs` | esbuild-Build nach `dist/`, erzeugt Icons |
| `test/*.test.ts` | Unit-Tests (vitest) |
| `e2e/*` | End-to-End-Test mit echtem Chromium und lokalem HTTPS-Server |

## Datenflüsse

### 1. Container ↔ Tab
* Zuordnung `tabId → containerId` in `chrome.storage.session` (überlebt das Schlafen des Service Workers).
* Jeder Container wird pro Fenster als **Tab-Gruppe** mit seinem Namen und seiner Farbe dargestellt.
* **Vererbung:** `webNavigation.onCreatedNavigationTarget` (window.open, `target=_blank`, Strg-/Mittelklick auf Links) sowie `tabs.onCreated`, wenn der Opener ein Container-Tab ist **und** das Ziel (`pendingUrl`) im Scope liegt. Redirects bleiben im selben Tab und damit im Container.
* **Leere neue Tabs** (Strg+T, „+“, Lesezeichen, Omnibox) erben nichts. Setzt Chrome einen solchen Tab innerhalb von 2 s nach dem Erstellen selbst in eine Container-Gruppe, nimmt Tenantry ihn wieder heraus (`freshTabs` in `index.ts`). Später in die Gruppe gezogene Tabs wechseln weiterhin in den Container.
* Zieht der Benutzer einen Tab in die Gruppe eines anderen Containers, wechselt der Tab den Container und wird neu geladen. Ein Tab, der aus seiner Gruppe entfernt wird, wird wieder einsortiert (Container sind pro Tab fest).
* **Neustart:** Tab- und Gruppen-IDs sind nach einem Browser-Neustart neu. Die Zuordnung wird über den **Titel der Tab-Gruppe** wiederhergestellt; betroffene Tabs werden einmal neu geladen.

### 2. Cookies (Netzwerk)
1. `webRequest.onHeadersReceived` mit `extraHeaders` liest `Set-Cookie`, auch bei 30x-Redirects. Die Cookies werden geparst (Domain, Pfad, Ablauf, Secure, HttpOnly, SameSite, `__Host-`/`__Secure-`) und im Speicher des Containers abgelegt.
2. Persistente Cookies liegen in `storage.local`, Session-Cookies in `storage.session` (verfallen mit dem Browser).
3. Für jeden Container-Tab erzeugt `rules.ts` **declarativeNetRequest-Session-Rules** mit `tabIds:[tab]`:
   * `exact(host)`: `urlFilter "|https://host/"`, enthält Host-only-Cookies und passende Domain-Cookies
   * `sub(domain)`: `requestDomains:[domain]`, enthält nur Domain-Cookies
   * eine Catch-all-Regel (Priorität 1), die für alle Scope-Domains den Cookie-Header **entfernt**
   * die Priorität steigt mit der Spezifität; bei `modifyHeaders` gewinnt für denselben Header die höchste Priorität.
   * SameSite=Strict-Cookies nur bei einem Initiator derselben Site (`initiatorDomains`)
4. Der Cookie-Header wird **ersetzt**. Der native Cookie-Speicher von Chrome spielt für Container-Tabs damit keine Rolle.
5. Weil MV3 das Speichern nativer Cookies nicht blockieren kann, löscht `capture.ts` die nativen Kopien sofort wieder (`cookies.onChanged` + `cookies.remove`). So werden Tabs ohne Container nicht versehentlich in einen Container-Tenant eingeloggt.

### 3. Seite (document.cookie & Storage)
* Dieselben DNR-Regeln setzen in jeder Antwort `Server-Timing: tenantry;desc="<base64url{cid, JS-Cookies}>"`.
* `content-main.js` liest diesen Wert bei `document_start` **synchron** über `performance.getEntriesByType('navigation')[0].serverTiming`. Damit sind Container-ID und Cookies vor dem ersten Seiten-Script bekannt, was für MSAL entscheidend ist.
* Fallbacks: Kontext des Elternfensters (about:blank-Frames) bzw. eine Markierung im nativen sessionStorage. Die Bridge bestätigt den Container asynchron; bei Abweichung oder fehlenden Regeln wird die Seite **einmal** neu geladen (max. 2× pro Minute).
* Überschrieben werden:
  * `document.cookie` → Container-Cookies (HttpOnly unsichtbar). Schreibzugriffe gehen über die Bridge in den Speicher.
  * `localStorage`/`sessionStorage` → Proxy mit Schlüsselpräfix `__tnty:<cid>:`, inkl. gefilterter `storage`-Events
  * `indexedDB`, `caches`, `BroadcastChannel`, `navigator.locks`, `SharedWorker` → Namenspräfix `tenantry:<cid>:`
  * `navigator.serviceWorker.register` → blockiert; vorhandene Registrierungen werden entfernt
  * `cookieStore` → deaktiviert

## Bekannte Grenzen

| Thema | Grenze | Umgang im Prototyp |
|---|---|---|
| **MV3 webRequest** | Kein blockierendes `webRequest`: Set-Cookie lässt sich nicht verhindern, nur beobachten. Header-Änderungen nur deklarativ (DNR). | Natives Cookie wird nach dem Erfassen gelöscht. **Empfehlung: M365 nur in Containern nutzen.** Gleichnamige Cookies einer „normalen“ Sitzung können kurz überschrieben werden. |
| **Timing** | Die DNR-Regeln werden asynchron aktualisiert (Millisekunden). Ein Redirect direkt nach Set-Cookie läuft noch mit den alten Cookies (z. B. SharePoint: `FedAuth` auf dem 302 von `/_forms/default.aspx`). | `stale.ts`: `webRequest.onSendHeaders` liefert den gesendeten Cookie-Header. Fehlen bei einer GET-Seitennavigation Container-Cookies, die zum Sendezeitpunkt bekannt waren, wird sie nach dem Aktualisieren der Regeln wiederholt (max. 3× pro 30 s und Tab). POST-Navigationen und Subrequests werden nicht wiederholt. |
| **Initiator-Berechtigung** | DNR `modifyHeaders` verlangt Host-Rechte für Ziel **und** Initiator. Föderierte Logins (ADFS, Okta, PingFederate …) springen von fremden Domains zurück. | Optionale Berechtigung „Externe IdPs erlauben“ im Popup (`https://*/*`). |
| **Service Worker der Seiten** | Requests eines Service Workers haben `tabId = -1` und lassen sich keinem Tab und damit keinem Container zuordnen. | In Containern wird die Registrierung blockiert, vorhandene SWs werden abgemeldet. Popup-Button entfernt SWs/Caches der M365-Origins. Offline-Funktionen von Outlook entfallen in Containern. |
| **IndexedDB / Cache Storage** | Pro Origin geteilt, nicht pro Container. | Namenspräfix je Container (best effort). Daten gelöschter Container bleiben in der Origin liegen. |
| **Login-Redirects / Popups** | Ein per `window.open` geöffnetes Popup kann schon laden, bevor seine Regeln aktiv sind. MSAL-Popups sind eigene Fenster und lassen sich nicht gruppieren. | Container wird vererbt; fehlt der Server-Timing-Kontext, lädt die Seite einmal neu. Das Badge zeigt den Container auch im Popup. |
| **Cookie-Pfade** | DNR-Regeln werden pro Host und Domain erzeugt, nicht pro Pfad. | Bei gleichnamigen Cookies gewinnt der längste Pfad. Microsoft verwendet fast nur `Path=/`. |
| **SameSite** | Nur angenähert (Strict per `initiatorDomains`, Lax wie None). | Für M365 ausreichend (Auth-Cookies sind `SameSite=None`). |
| **Andere Kontexte** | Prefetch/Preconnect, Downloads, `navigator.sendBeacon` nach Tab-Schließen, Requests anderer Erweiterungen | Nicht isoliert. |
| **Isolation ≠ Sicherheitsgrenze** | Scripts derselben Origin können den nativen Speicher direkt lesen (z. B. über ein about:blank-iframe). | Schutz gegen versehentliches Vermischen, nicht gegen bösartige Seiten. |
| **Speicherung** | Ohne Schutz liegen Container-Cookies (inkl. Refresh-Token-Cookies) unverschlüsselt in `chrome.storage.local`. | Schutz einschalten (siehe „Schutz der Anmeldungen“). |
| **Token der Seiten** | MSAL-Token in `localStorage` und Daten in IndexedDB (z. B. Outlook-Cache) schreiben die M365-Seiten selbst; sie liegen wie bei normalem Chrome unverschlüsselt im Profil. Refresh-Token von Browser-Apps gelten bei Microsoft ca. 24 h. | Nicht vom Tresor abgedeckt (siehe unten). |
| **Limits** | max. 5000 Session-Rules (ca. 2–30 pro Tab) | Bei Fehler zeigt das Badge „!“. |
| **Inkognito** | nicht unterstützt (`incognito: not_allowed`) | – |

## Schutz der Anmeldungen (Tresor)

**Schlüssel:** Ein zufälliger Datenschlüssel (AES-256-GCM) verschlüsselt die Cookies. Auf der Platte liegt er nur verpackt in „Slots“ (`vault:meta`): einmal mit einem Schlüssel aus dem Kennwort (PBKDF2-SHA256, 1 000 000 Runden, 16 Byte Salz), einmal mit einem aus dem Wiederherstellungsschlüssel (125 Bit Zufall, 100 000 Runden). Ein Kennwortwechsel verpackt nur den Slot neu.

**Windows Hello / Passkey (Slot `webauthn`):** WebAuthn mit der Erweiterung PRF (CTAP `hmac-secret`). RP-ID ist die Erweiterungs-ID (fest über `manifest.key`). Beim Einrichten (`hello.html`, eigenes Fenster, weil das Popup beim Windows-Dialog schließt) erzeugt die Seite ein Credential mit `userVerification: required` und wertet PRF mit einer zufälligen 32-Byte-Eingabe aus. Der Service Worker prüft das Kennwort, leitet per HKDF-SHA256 aus dem PRF-Wert einen Schlüssel ab und verpackt damit den Datenschlüssel. Gespeichert werden nur Credential-ID, PRF-Eingabe und der verpackte Schlüssel. Der PRF-Wert entsteht nur im Gerät (TPM/Sicherheitsschlüssel) nach Benutzerprüfung; das Gerät bremst Durchprobieren selbst. Zum Entsperren (`lock.html`, auch als Überlagerung mit `allow="publickey-credentials-get"`) liefert `navigator.credentials.get` den PRF-Wert per `evalByCredential`. Es gibt keinen Server und keine Signaturprüfung; die Sicherheit beruht allein auf dem PRF-Wert. Jeder Datensatz ist per „Additional Data“ an Zweck und Container gebunden (`tenantry:jar:<cid>`).

**Ablage:** `ejar:<cid>` (persistente Cookies, `storage.local`) und `esjar:<cid>` (Session-Cookies, `storage.session`). Entsperrt liegt der Datenschlüssel in `storage.session` (nur Arbeitsspeicher, für Content-Scripts nicht lesbar). Er übersteht das Schlafen des Service Workers, aber keinen Browser-Neustart und kein Neuladen der Erweiterung.

**Gesperrt:** Kein Schlüssel und keine Cookies im Service Worker. DNR-Regeln mit `block` für **alle** Anfragen der Container-Tabs (nicht nur M365: sonst könnte eine offene Seite Token aus ihrem Arbeitsspeicher z. B. gegen `management.azure.com` verwenden). Offene Seiten bleiben stehen, damit ungespeicherte Eingaben nicht verloren gehen: Die Bridge legt eine undurchsichtige Überlagerung (geschlossenes Shadow DOM, `body.inert`) mit `lock.html?embed=1` als iframe darüber. Die Seite kann das iframe (Erweiterungs-Origin) nicht lesen; dafür ist `lock.html` für die Scope-Hosts `web_accessible`. Antwortet eine Seite nicht (kein Content-Script), wechselt der Tab auf `lock.html?u=<Adresse>`. Neue Seitenaufrufe landen ebenfalls dort (`webNavigation.onBeforeNavigate`) und kehren nach dem Entsperren zurück. Popup-Aktionen außer Entsperren/Status werden abgewiesen. Es wird nichts geschrieben.

**Automatische Sperre:** `chrome.idle` (`locked` = Windows-Sperre, `idle` = keine Eingabe seit X Minuten).

**Umstellungen ohne Datenverlust:** Einschalten verschlüsselt alles im Speicher, liest es gegen und schreibt Chiffrate plus `vault:meta` in einem `storage.local.set`; erst danach wird der Klartext gelöscht. Ausschalten schreibt erst Klartext und entfernt dann Tresor und Chiffrate. Reste einer abgebrochenen Umstellung werden beim Laden zusammengeführt (neueres Cookie gewinnt). Nicht entschlüsselbare Datensätze werden als `ejar-defekt:<cid>:<zeit>` aufbewahrt statt überschrieben.

**Grenzen (bewusst):**
* Gesperrt bleiben offene Seiten samt ihrem Arbeitsspeicher (angezeigte Inhalte, kurzlebige Zugriffstoken) bestehen, nur verdeckt und vom Netz getrennt. Das ist eine bewusste Abwägung gegen Datenverlust; bei der Windows-Sperre schützt zusätzlich der gesperrte Bildschirm.
* Entsperrt liegt der Schlüssel im Arbeitsspeicher des Browsers. Schadsoftware mit Zugriff auf den laufenden Browser kann ihn (wie Chromes eigene Schlüssel) auslesen. Die automatische Sperre verkürzt dieses Zeitfenster.
* Die Stärke gegen Offline-Angriffe auf gestohlene Dateien hängt am schwächsten Slot, also am Kennwort (Windows Hello und Wiederherstellungsschlüssel sind stärker). Ein Keylogger kann das Kennwort mitschneiden. Mit Windows Hello muss es seltener eingegeben werden, bleibt aber als Rückfallweg gültig.
* Windows Hello braucht WebAuthn PRF beim Gerät/Betriebssystem. Fehlt sie, scheitert das Einrichten mit einem Hinweis; der Tresor bleibt unverändert.
* Token und Daten, die die M365-Seiten selbst in `localStorage`/IndexedDB ablegen, deckt der Tresor nicht ab.
* Eine bösartige Webseite könnte die Sperrseite nachahmen. Die echte Sperrseite hat immer eine `chrome-extension://`-Adresse; das Kennwort am besten im Tenantry-Popup eingeben.

## Scope

Gefordert: `login.microsoftonline.com`, `login.live.com`, `*.office.com`, `*.microsoft.com`, `*.sharepoint.com`, `outlook.office.com`, `admin.microsoft.com`, `portal.azure.com`, `entra.microsoft.com`.

Ergänzt, weil Microsoft dorthin umleitet: `*.cloud.microsoft` (z. B. `admin.cloud.microsoft`, `outlook.cloud.microsoft`, `m365.cloud.microsoft`), `*.office365.com` (`outlook.office365.com`), `login.windows.net`.
Die drei Berechtigungen `microsoftonline.com`, `live.com` und `windows.net` (nur die Apex-Domain) dienen allein dazu, native Kopien von Domain-Cookies zu löschen.

Statische Inhalte (`*.msauth.net`, `*.office.net`, `*.cdn.office.net` …) kommen ohne Cookies aus und bleiben bewusst außerhalb des Scopes.
