# Phase 5 – Lokalisierung und Theme (Plan + Design Tokens)

Stand: 2026-12-09, Basis `4ce2fcb`. Plan zur Freigabe; Token-Entwurf: `05-design-tokens.json`.

## 1. Ist-Zustand

- **Texte:** ca. 150 sichtbare Texte fest auf Deutsch – popup.html (44 Textknoten), popup.ts (Labels, Meldungen, aria-labels), Fehler aus dem Service Worker (index.ts, state.ts, backup.ts), Badge-Titel, Startseiten, Farbnamen, Dateinamen der Sicherung/Diagnose. Manifest `name`/`description`/`default_title` ebenfalls fest; kein `_locales`, kein `default_locale`.
- **Sortierung/Datum:** `Intl.Collator('de')`, `toLocaleString()` ohne Sprache.
- **Theme:** existiert bereits: CSS Custom Properties, `prefers-color-scheme`, Umschalter Auto/Hell/Dunkel (`localStorage`, `theme.js` vor dem ersten Zeichnen). Keine Hex-Farben außerhalb der Token-Blöcke in popup.css. Fokusring `:focus-visible` 2 px in `--accent`. Kontraste: alle Text-Tokens ≥ 4,5:1 (Test seit Phase 3).
- **Theme-Schwächen:**
  - T1 Dunkle Tokens stehen **doppelt** im CSS (`@media` und `[data-theme='dark']`), heute nur per Test synchron gehalten.
  - T2 `--sel-line` ist hell **blau**, dunkel **grün** – inkonsistent.
  - T3 `--fade` wird nicht verwendet (toter Token).
  - T4 Die Farbpunkte der Container nutzen Chromes **helle** Gruppenfarben auch im Dunkelmodus; Chrome selbst zeigt Tab-Gruppen dunkel in helleren Tönen → Punkt im Popup ≠ Gruppe in der Tab-Leiste.
  - T5 Keine Unterstützung für `forced-colors` (Windows-Kontrastmodus).
  - T6 Update-Badge-Farbe `#188038` fest in update.ts (nur GitHub-Kanal; Badge liegt außerhalb des Popups, bleibt fest).

## 2. Plan Lokalisierung

| # | Schritt | Details |
|---|---|---|
| I1 | `_locales/en/messages.json`, `_locales/de/messages.json` | eine Quelle für **alle** Texte; `default_locale: "en"`; Manifest `__MSG_extName__`, `__MSG_extDescription__`, `__MSG_actionTitle__` |
| I2 | `src/shared/i18n.ts` | `t(key, ...subs)` mit **beiden gebündelten Wörterbüchern** (esbuild importiert die JSON-Dateien). Grund: `chrome.i18n.getMessage` folgt immer der Browsersprache und kann die eigene Sprachwahl nicht abbilden; Nachladen per `fetch` würde die neue CSP (`connect-src 'none'`) verletzen. Kosten: ca. +10 KB. |
| I3 | Sprachwahl „System / Deutsch / Englisch“ unter „Mehr“ | Einstellung in `chrome.storage.local` (`ui.lang`), gilt für Popup **und** Service-Worker-Meldungen. „System“ = `chrome.i18n.getUILanguage()` beginnt mit `de` → Deutsch, sonst Englisch. |
| I4 | HTML | `data-i18n`, `data-i18n-aria`, `data-i18n-title`; `<html lang>` dynamisch |
| I5 | Formate | Collator, Datum/Uhrzeit und Pluralformen über die gewählte Sprache (`Intl`) |
| I6 | Service Worker | Fehlermeldungen als Schlüssel; Badge-Titel „Tenantry – Container: X“ lokalisiert |
| I7 | Tests | gleiche Schlüssel in de/en, gleiche Platzhalter, jeder im Code verwendete Schlüssel existiert, keine ungenutzten Schlüssel; Store-Grenzen (`extName` ≤ 75, `extDescription` ≤ 132 Zeichen); e2e: Popup in en und de |
| I8 | Grenzen (ehrlich) | Name/Beschreibung in `chrome://extensions` und im Store folgen **immer der Browsersprache**, nicht der Sprachwahl. Kontextfremde Microsoft-Produktnamen bleiben unübersetzt (Admin, Outlook, Entra). |

## 3. Plan Theme

| # | Schritt |
|---|---|
| T1 | Dunkle Werte nur noch einmal definieren: `color-scheme` + CSS-Funktion `light-dark()` (`--fg: light-dark(#16181d, #ececf1)`); `[data-theme]` setzt nur noch `color-scheme: light\|dark`. Erfordert **Chrome 123** (heute Minimum 121) → Rückfrage. |
| T2 | `--sel-line` dunkel → Blau (`#2f4f7f`), passend zu hell |
| T3 | `--fade` entfernen |
| T4 | Gruppenfarben als Tokens `--group-<farbe>` mit hellen und dunklen Varianten (Chromes Tab-Gruppen-Palette); `COLOR_HEX` nur noch für Badge-Hintergründe |
| T5 | `@media (forced-colors: active)`: Farbpunkte mit Rahmen, Auswahl/aktive Filter über Systemfarben (`Highlight`, `CanvasText`) |
| T6 | Test erweitert: Token-Vollständigkeit hell/dunkel, keine Hex-Werte außerhalb der Token-Definition |

## 4. Design Tokens (Ist, nach Phase 3/4) – Kontrast gegen die angegebene Fläche

| Token | Zweck | Hell | Kontrast | Dunkel | Kontrast | gegen |
|---|---|---|---|---|---|---|
| `--bg` | Hintergrund Popup | `#ffffff` | – | `#111215` | – | – |
| `--surface` | Flächen (Suchfeld, Karten, Hover) | `#f3f4f6` | – | `#1a1c21` | – | – |
| `--surface-2` | Flächen, zweite Ebene (App-Knöpfe) | `#e7e9ed` | – | `#262931` | – | – |
| `--line` | Linien, Rahmen | `#e2e4e8` | – | `#2a2d35` | – | – |
| `--fg` | Haupttext | `#16181d` | 17.76 | `#ececf1` | 15.91 | bg |
| `--muted` | Sekundärtext | `#5d626b` | 6.13 | `#a3a8b3` | 7.86 | bg |
| `--faint` | Hilfstext (Titel, Zähler, Platzhalter) | `#6b7079` | 4.98 | `#8c919c` | 5.93 | bg |
| `--accent` | Primäraktion, Fokusring | `#1f6feb` | 4.63 | `#8cc8ff` | 10.54 | bg |
| `--accent-fg` | Text auf accent | `#ffffff` | 4.63 | `#0b1220` | 10.54 | accent |
| `--accent-text` | Links, Akzenttext auf bg | `#1f5fd0` | 5.82 | `#8cc8ff` | 10.54 | bg |
| `--sel` | aufgeklappte Zeile | `#eef3fe` | – | `#1a1c21` | – | – |
| `--sel-line` | Rahmen aufgeklappte Zeile | `#b9cdf6` | – | `#2f6b3f` | – | – |
| `--ok` | Erfolg (Text) | `#146c2e` | 5.72 | `#9be3a6` | 9.45 | ok-bg |
| `--ok-bg` | Erfolg (Fläche) | `#e3f4e8` | – | `#16301d` | – | – |
| `--warn` | Hinweis (Favoritenstern, Sicherungs-Punkt) | `#b45309` | 5.02 | `#ffb547` | 10.66 | bg |
| `--danger` | Fehler/Löschen (Text) | `#c62828` | 5.62 | `#ff8a80` | 8.2 | bg |
| `--danger-bg` | Fehler (Fläche) | `#fdecec` | – | `#3a1f1f` | – | – |
| `--mark` | Suchtreffer | `#1f5fd0` | 5.82 | `#8cc8ff` | 10.54 | bg |
| `--fade` | Ausblendverlauf | `rgb(255 255 255 / 0%)` | – | `rgb(17 18 21 / 0%)` | – | – |

Weitere Tokens (in `05-design-tokens.json`): Gruppenfarben hell/dunkel (T4), Radien `8px / 10px / 999px`, Fokusring `2px solid var(--accent)`, Offset 1 px.
Nicht-Text-Kontrast: Fokusring (`--accent`) 4,6:1 hell / 10,5:1 dunkel gegen `--bg` (≥ 3:1 gefordert) ✔.

## 5. Freigabe F5 (geplant)
I1–I7, T1–T6. Betroffen: `static/manifest.json`, neu `static/_locales/{de,en}/messages.json`, neu `src/shared/i18n.ts`, popup.html/ts/css, theme.js, Service Worker (Meldungen), scripts/build.mjs (Kopie `_locales`), Tests, e2e.

## 6. Rückfragen
1. Sprachwahl im Popup (I3) umsetzen – ja/nein? (Vorgabe sagte „optional“.)
2. `minimum_chrome_version` 121 → 123 für `light-dark()` (T1) – ok? Chrome 123 erschien im März 2024.
3. Ton der englischen Texte: neutral-sachlich, „you“-Form – ok? (Deutsch bleibt bei „Sie“, wie heute im Popup.)
