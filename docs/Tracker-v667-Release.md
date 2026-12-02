# Tracker v667 Alpha – METAR aus dem eigenen Vorrat, Ersatzmodelle

Der Tracker liefert EFB-Webassets mit Revision 66701. Der zugehörige Web-Cache ist v2587.

## METAR aus dem eigenen Vorrat (`ga-metar`)

- METAR-Anfragen des EFB an AviationWeather (Flugplatz-Wetter, Kartenpopup „Was ist hier?“, Routenwetter
  der Checklisten, Höhenprofil, Kartenwetter) bedient der Tracker zuerst aus dem Vorrat
  `ga-metar.einherjer.workers.dev` (`tracker-metar-store.js`, 2 s Grenze, Stand höchstens 20 min alt,
  leere Antwort gilt als Fehlschlag). Sonst wie bisher direkt bzw. aus dem Tracker-Cache.
- Die Wetterdiagnose `SIM_WEATHER_METAR` fragt ebenfalls zuerst den Vorrat und endet mit `src=store|direct`.
- Web-App seit v2586. Details zum Vorrat: `tools/metar-worker/README.md`.

## Mitgeliefert aus der Warteschlange

- Ersatzmodelle 3.6 Flash und 3.5 Flash-Lite für die am 01.12.2026 abgeschalteten Modellnamen
  (Boarding- und Routen-Stimme), Checklisten-Wetter denkt minimal, Diagnose mit Dauer je KI-Abruf.
- EFB-Kopien der geteilten Web-Dateien: Hilfetexte Auto-Sync/Push/Pull, Rundgang-Stile, englische Texte.

## Im Simulator prüfen

- EFB: Flugplatz-Wetter und Kartenwetter laden; im Tracker-Log `SIM_WEATHER_METAR … src=store`.
- Checklisten-Wettertext und Passagierstimme mit Ersatzmodell.

## Tests

- Tracker-Gesamtlauf: 1654 bestanden, 2 übersprungen, 0 Fehler (neu: `tracker-metar-store.test.js`).

## Artefakt

- [Tracker v667 Alpha](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v667)
  aus Commit `4e40d6ce6`. Windows-x64-EXE mit 177259149 Bytes.
- SHA-256 `b14aa05c6096d5566af8b4368b852e238c784c5c145eef0206f47dbb1d309537`.
- Öffentlicher Download bytegenau geprüft. Aktivierung im Tracker-Alpha-Kanal.
