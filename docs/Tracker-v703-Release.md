# Tracker v703 Alpha – Pilotengewicht aus dem Profil, Füllsatz beim Einsteigen, Funk-Liste nach Routenwechsel

## Was sich ändert

- **Pilotengewicht (Codex):** Neues optionales Feld in kg unter „Pilot Identity & Sync“ in der Web-App.
  - Der Tracker übernimmt den Profilwert bei der ersten Beladung am Boden im Stand. Er liest danach Pilotensitz und Gesamtgewicht zurück.
  - W&B zeigt das beobachtete Gewicht.
  - Bleibt das Feld leer, gilt beim nächsten Flug wieder der Sim-Wert.
  - In der Comanche (Accu-Sim) wird die Pilotfigur zugeordnet.
- **Füllsatz beim Einsteigen:** Nach der Begrüßung legt der Tracker im Hintergrund einen Füllsatz der Pax-Stimme an, falls noch keiner gespeichert ist. So klingt schon der erste Blick ohne Wartezeit.
- **Funk-Liste:** Eine verspätete Antwort für eine inzwischen gelöschte oder geänderte Route wird verworfen. Vorher tauchte die alte Liste kurz wieder auf.

Die EFB-Asset-Revision ist 70301, der Web-Cache v2672.

## Prüfung

- Vollständige Tracker-Suite: 1.813 Tests, 1.811 bestanden, 2 übersprungen. Root-Core-Tests grün. Electron: efb-field-regression und efb-font-audio grün.
- Pilotengewicht: isolierter Comanche-Livetest 173 → 178 → 173 lb auf dem Pilotensitz, Gesamtgewicht passend um 5 lb verändert (Codex).
- Füllsatz: Live-Probe mit Gemini, Füllsatz 2 s nach der Begrüßung fertig, erster Blick fand ihn in 1 ms.
- Im MSFS-EFB noch nicht geprüft.
- Feldtest Pilotengewicht:
  - Standardflugzeug und Comanche mit eingetragenem Gewicht;
  - danach ein Flug mit leerem Profilfeld;
  - eine weitere Beladung derselben Mission.
- Logs: `PILOT_WEIGHT status=…`, `VOICE_FILLER_PREPARED`, `RADIO_LIST … reason=route_changed`.

## Veröffentlichung

- Alpha-Kanal aktiv, Web-Cache v2673.
- Öffentlicher Windows-Download bytegenau mit dem Build abgeglichen. Größe 177.589.370 Byte.
- SHA-256 `ac9542a618c3d1646b7849ff09e1a5acf504f2b4aa0cc66eb4fac7c8137f2da6`.
- [GitHub-Release v703](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v703)
