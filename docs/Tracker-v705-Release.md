# Tracker v705 Alpha – Pax-Aufgaben per Intercom

Anlass: Der User wünscht sich ein universelles Aufgabensystem für den Pax (10./11.12.2026). Es ersetzt die
zurückgenommenen Pax-Erinnerungen (9ec49e60a). Details stehen in `docs/Pax Tasks.md`.

## Was sich ändert

- **Aufträge per Intercom:** Frei formulierte Aufträge werden zu Aufgaben aus Auslöser, Vorlauf und Werkzeugen.
  Der Pilot kann sie ändern oder streichen. Beispiele: Erinnerung nach Zeit, Uhrzeit, Wegpunkt, vor dem Ziel,
  nach der Landung, vor einem Luftraum.
- **Laufende Überwachung:** Flugwerte, Treibstoff (Menge oder Restflugzeit, für jeden Pax), Wetter aus
  Sim-Variablen und Routenanteil.
- **Werkzeuge bei Fälligkeit:** Funk-Liste nachschauen, COM1/COM2 STANDBY stellen (derselbe Weg wie die UI),
  Manifest, Missionsstand, Nearest.
- **Grenzen:** Andere Bedienwünsche im Cockpit lehnt der Pax ehrlich ab. Ohne Zahl fragt er nach.
- **Erkennung:** Die Intercom wählt die stumme Aktion `task`. Wählt sie keine Aktion, entscheidet ein paralleler
  Ja/Nein-Abruf (Flash-Lite, höchstens 1,5 s). Den Plan macht ein Gemini-JSON-Abruf.
- **Speicher:** Die Aufgaben überstehen einen Tracker-Neustart im selben Lauf (`pax-notes/pax-tasks.json`) und
  werden beim Missionsende gelöscht.
- **Neue Logs:** `PAX_TASK detect|planner|plan|due|spoken|dropped|radio_standby`, ohne Worte des Piloten.

Die EFB-Asset-Revision ist 70501, der Web-Cache v2676. Web und EFB zeigen nichts Neues an.

## Prüfung

- Pax-Aufgaben-Tests grün, Live-Probe über den echten Voice-Service-Pfad 23/23 in drei Läufen.
- Im MSFS noch nicht geprüft.
- Feldtest:
  - Erinnerung nach Zeit
  - Treibstoff-Schwelle
  - „10 Minuten vor Ziel die Info auf Standby“
  - Erinnerung nach der Landung
  - Aufgabe ändern und streichen
  - Klappen-Bitte (Absage)
  - Logs `PAX_TASK`

## Veröffentlichung

- Alpha-Kanal aktiv, Web-Cache v2677.
- Öffentlicher Windows-Download bytegenau mit dem Build abgeglichen. Größe 177.680.499 Byte.
- SHA-256 `cd4c44dfb69b2b9bca603408c7d460b0dd805f58dce2f2aa9a1401aedbe7610c`.
- [GitHub-Release v705](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v705)
