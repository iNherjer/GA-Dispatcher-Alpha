# EFB-/Toolbar-Paket 0.4.29 – Übergabe für den offiziellen Windows-SDK-Bau

Stand 27.12.2026: Quellstand vorbereitet, nicht gebaut, nicht veröffentlicht. Bau und Release nur nach ausdrücklichem User-OK.

## Was sich im Paket ändert

Nur ein gemeinsames Brückenmodul, identisch in EFB-App und Toolbar-Panel:

- `ga-tracker-client/efb-app/flightplan-bridge-core.js`
  = `ga-tracker-client/toolbar-panel/PackageSources/html_ui/InGamePanels/VfrMultitool/flightplan-bridge-core.js`

Neu: Nach dem Senden an die Flugsicherung werden auch Start- und Zielflugplatz zurückgelesen und verglichen. Fehlt einer
oder ist es ein anderer, lautet das Ergebnis `flightplan_atc_airports_mismatch` mit `atcAirports` und `atcReadback`.
Ein leeres Ziel (Route endet an einem POI) wird nicht verlangt. Schreibvorgänge an den Simulator bleiben unverändert.

Version 0.4.29 in `PackageDefinitions/vfr-multitool-efb.xml`, `package.json` und `package-lock.json`.

## Bauen und prüfen

1. Ablauf wie bei 0.4.28: `docs/EFB-Community-Package.md` und `docs/github-push-workflow.md` 3c.
2. Im Archiv muss das Modul an beiden Stellen byte-gleich zum Quellstand sein.
3. Zusammen mit der Tracker-Version ausliefern, die `flightplan_atc_airports_mismatch` anzeigt. Älterer Tracker + neues
   Paket: allgemeine Meldung „nicht bestätigt“. Neuer Tracker + altes Paket: Verhalten wie bisher.

## Im Simulator prüfen

- Weltkarte: normaler Flug, Rundflug mit gleichem Start und Ziel, Route mit Ende am POI.
- Zeigt die Weltkarte Start und Ziel, muss die Bestätigung kommen. Fehlt ein Platz, muss die Meldung ihn nennen.
