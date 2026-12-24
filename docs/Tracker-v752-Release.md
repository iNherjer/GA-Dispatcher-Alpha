# Tracker v752 Alpha – Freiflüge fein aufgezeichnet

24.12.2026 · Web v2750 · EFB-Webassets 75201 · Desktop unverändert (1.7.27)

## Änderungen gegenüber v751

- **Rohverlauf je Freiflug:** `flightlogs/free-<Start>.jsonl` mit rund zwei Messwerten je Sekunde, im Format des Missions-Flugprotokolls: Position, Höhe, Fahrt, Steigrate, Querlage, G, Wind und Wetter. Der Name entspricht dem Flug im Flugbuch.
- **Nur lokal**, nicht in der Cloud. Rund 4 bis 5 MB je Flugstunde, die letzten 20 Freiflüge bleiben.
- Nur gerollt oder Mission gestartet: keine Datei. Tracker-Neustart im Flug: dieselbe Datei läuft weiter.
- **Teststand:** `probeflug.js --abspielen` liest diese Dateien und die Flugprotokolle der Missionen direkt.

Flugbuch, Cloud, Missionen und Freiflug-Passagier sind unverändert.

## Feldtest

- Einen Freiflug mit Landung fliegen: Im Ordner `flightlogs` liegt danach eine neue Datei `free-….jsonl`, im Log steht `FREE_FLIGHT_RAW_SAVED`.

## Verifikation

- Unter Windows und im Sim noch nicht geprüft.
- Tracker-Tests: 2974, davon 2972 bestanden, 2 übersprungen, 0 rot. Probeflug mit `--lang`: 45 von 45. Drei vom Tracker selbst geschriebene Dateien und fünf echte Missionsflüge ließen sich abspielen.
- Release-Commit `5f82df5fd`. Öffentlicher Download bytegenau geprüft. Web v2751 schaltet den Alpha-Kanal um.
- `VFR-Multitool-Tracker.exe` · 201622626 Bytes · SHA-256 `8f6f9fd852d6534fbf7dccf5fde7d1b91aebad864e739a312c46cca6f4ce0382`
