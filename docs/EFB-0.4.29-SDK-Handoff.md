# EFB-/Toolbar-Paket 0.4.29 – Übergabe für den offiziellen Windows-SDK-Bau

Stand 28.12.2026: gebaut, veröffentlicht und im Alpha-Kanal aktiviert (siehe „Ergebnis“). Kein Simulatortest.

## Was sich im Paket ändert

Ein gemeinsames Brückenmodul, identisch in EFB-App und Toolbar-Panel:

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

## Ergebnis (28.12.2026)

- Windows-SDK-Bau von `e5589b0f4`: MSFS-2024-SDK 1.7.2, JS-SDK 2.1.1, `fspackagetool -forcesteam -rebuild -nopause`,
  Exitcode 0. App-Build und `tsc --noEmit` fehlerfrei, 81 Tests bestanden. Das EFB-Sample fehlt im installierten SDK;
  `efb_api/dist` und `microsoft-msfs-sdk.tgz` stammen aus dem Bauordner von 0.4.28 (Lockfile-Hash passt).
- Gegenprüfung auf dem Mac: gleiche Dateiliste wie 0.4.28. Inhaltlich geändert sind nur `flightplan-bridge-core.js`,
  `VfrMultitool.js`, `manifest.json` und `layout.json`. Beide Brückenmodule byte-gleich mit dem Quellstand.
- Zusätzlich enthalten, seit 0.4.28 auf `main`: Die eingebaute Ersatzkarte in `VfrMultitool.tsx` kennt die neueren
  Kartenebenen aus `map-shell-core.js`. Karten, die nur über den Tracker laden dürfen, lässt sie aus und zeigt dann Topo.
- Das Paketwerkzeug setzt `minimum_game_version` auf 1.9.37 (0.4.28: 1.9.24). Der Desktop prüft das nicht. Ob ein
  älterer Simulatorstand das Paket ablehnt, ist nicht geprüft; vor einer Stable-Freigabe klären.
- Release `efb-app-v0.4.29`, `vfr-multitool-efb-0.4.29.zip` 463076 Bytes, SHA-256
  `82441a28293b16d2957b62378f58237d9c32090f2b4076b0e6be3e020318d6e6`; öffentlicher Download geprüft.
- `ga-tracker-client/efb/channel/alpha.json` auf 0.4.29 aktiviert, `stable.json` unverändert.
