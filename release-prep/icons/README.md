# Logo-Vorschläge (Entwürfe, nicht im Build)

Übersicht hell/dunkel in 128/48/32/16 px: `_uebersicht.png`.
Gemeinsame Regeln für alle Entwürfe: **kein 2×2-Raster, keine Microsoft-Farben (#F25022, #7FBA00, #00A4EF, #FFB900)**, eigene Grundfläche (abgerundetes Quadrat), bei 16 px noch erkennbar.

| Nr. | Datei | Idee | 16 px | Bewertung |
|---|---|---|---|---|
| 01 | stacked-containers | drei versetzte Ebenen = Container | gut | **Favorit 1**: erklärt „Container“ sofort, neutral, wirkt professionell |
| 02 | building-windows | Mietshaus, Etagen = Tenants | gut | Wortspiel „Tenant = Mieter“, freundlich, eher Consumer-Look |
| 03 | colored-tabs | Browser-Tabs in Gruppenfarben | mittel | sehr wörtlich (Tab-Gruppen), bei 16 px etwas unruhig |
| 04 | t-monogram | „T“ aus getrennten Segmenten | **sehr gut** | **Favorit 2**: markenfähig, skaliert am besten, wenig Aussage |
| 05 | honeycomb | Waben + neue Zelle | mittel | „Isolation“ gut, aber generisch (Waben nutzen viele) |
| 06 | key-cards | Ausweiskarten = Identitäten | mittel | passt zu „mehrere Konten“, bei 16 px schwach |
| 07 | separated-circles | zwei getrennte Hälften | gut | minimalistisch, aber wenig eigenständig |
| 08 | box-dividers | Sortierkasten mit Fächern | gut | klar, aber erinnert an Balkendiagramm |
| 09 | shield-tabs | Schild mit getrennten Spuren | mittel | **Vorsicht**: Schild suggeriert Sicherheitsprodukt – Tenantry ist laut eigener Doku keine Sicherheitsgrenze |
| 10 | door-plus | Türen + „+“ | mittel | Nachfolger des alten „+“-Motivs, bei 16 px gedrängt |

Empfehlung: **01** (Aussage) oder **04** (Marke). Nach der Wahl: SVG nach `static/icons/icon.svg`, `node scripts/render-icons.mjs`, Store-Icon 128 px mit 16 px transparentem Rand gemäß CWS-Vorgabe (96 px Motiv) prüfen.
