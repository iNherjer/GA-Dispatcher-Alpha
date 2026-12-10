# Tracker v702 Alpha – Befunde aus dem v700-Testlauf, Füllsatz beim Nachschauen

## Was sich ändert

- **Radio-Menü im EFB:** Das Menü zeigt die fertige Funk-Liste des Trackers sofort (`GET /api/v1/radio-list`). Passt sie nicht zur aktuellen Route oder wird „Neu laden“ gedrückt, rechnet es wie bisher selbst.
- **Füllsatz beim Nachschauen:** Sobald der Pax in Funk-Liste oder Karte schaut oder hinausblickt, sagt er in seiner Stimme sofort einen kurzen festen Satz („Moment, ich schau kurz nach.“).
  - Die Antwort entsteht parallel und folgt direkt danach.
  - Die Sätze werden je Stimme auf dem PC gespeichert und bei derselben Stimme sofort wiederverwendet.
  - Beim ersten Mal wartet nichts länger als 4 s auf den Füllsatz.
  - Ein Füllsatz, der nicht rechtzeitig drankommt, entfällt; er kommt nie nach der Antwort.
- **Notizen:** Notizen nutzt der Pax nur, wenn der Pilot danach fragt oder sie zur Frage passen.
- **Route am Boden:** Vor dem Abflug nennt der Pax auf Nachfrage den ersten Wegpunkt mit Entfernung und die Gesamtstrecke.
- **Wetter vor dem Start:**
  - Am Boden steigt keine Übelkeit mehr.
  - Vor dem Start gibt es keine Flugbewertung im Prompt.
  - Das Wetter ist als Vorausschau gekennzeichnet, statt „bei dem Geruckel“.
- **Gewicht nur auf Nachfrage:** Das Ladungsmanifest führt Gewichte getrennt. Der Pax nennt sie nur, wenn nach Gewicht oder Schwere gefragt wird. Die Ladungszeile im Prompt kommt ohne Gewicht.
- **Crew-Status:** Beim Flugzeugwechsel im Sim-Menü springt er nicht mehr auf „cruise/landed“.
- **EFB:** Das Kettensymbol zwischen Satellit und Radar im Layermenü sitzt mittig.

Die EFB-Asset-Revision ist 70201, der Web-Cache v2670.

## Prüfung

- Vollständige Tracker-Suite: 1.804 Tests, 1.802 bestanden, 2 übersprungen. Root-Core-Tests grün. Electron: efb-field-regression und efb-font-audio grün.
- Live-Proben mit Gemini 3.5 Flash-Lite und 3.8 Flash:
  - Notizen und erster Wegpunkt: je 15/15.
  - Ladung ohne Gewicht: je 3/3; Gewicht auf Nachfrage: je 3/3.
  - Wetter am Boden: nur vorausschauend.
  - Füllsatz: erster Abruf ca. 2 s, danach 2 ms vom PC.
- Im MSFS-EFB noch nicht geprüft.
- Logs für den Feldtest:
  - `VOICE_FILLER hit=0|1`
  - `MISSION_BOARDING_VOICE_AFTER … filler=1`
  - `PAX_NAUSEA` darf am Boden nicht steigen.

## Veröffentlichung

- Alpha-Kanal aktiv, Web-Cache v2671.
- Öffentlicher Windows-Download bytegenau mit dem Build abgeglichen. Größe 177.574.652 Byte.
- SHA-256 `9d4ac4c94059cfd8a9c73b099ac8f323376997f9ad52f2c0e866a7741a4ca886`.
- [GitHub-Release v702](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v702)
