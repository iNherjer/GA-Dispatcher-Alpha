# Tracker v711 Alpha – Korrekturen aus dem Intercom-Feldtest v708

14.12.2026 · Origin · Web v2690 · EFB-Webassets 71101 · Desktop 1.7.19 unverändert

## Was sich ändert

- **Intercom:** Ladung, Wetter und Temperatur sind für den Passagier Hintergrund. Er spricht Kamera, Tablet oder die Außentemperatur nur an, wenn deine Frage darauf zielt.
- **Aufgaben:** Der Aufgabenplaner sieht das letzte Gespräch nur noch einmal (die letzten drei Wechsel), nicht zusätzlich den ganzen Verlauf.
- **Startszene:** Steht Ladung laut Papieren noch offen am Abflugort, fehlt aber im gespeicherten Szenenplan (z. B. Mission vorher auf einem anderen PC eingeladen und hier neu gestartet), stellt der Tracker sie beim Vorbereiten an den Ladeplatz. Log `MISSION_SCENE_START_CARGO_RESTORED`.
- **Abschied:** Der Rückfalltext endet nicht mehr mit doppeltem Punkt.
- **Diagnose:** Eine verworfene Antworttabelle nennt im Log den Grund (`PAX_ANSWER_TABLE … reason= chars= keys=`).

## Im Feld prüfen

- Intercom: Erwähnt der Pax Kamera/Temperatur nur noch auf Nachfrage?
- Mission auf einem PC laden und einladen, auf einem zweiten PC neu starten: Stehen die Kisten am Ladeplatz?
- Nach dem Flug im Log `PAX_ANSWER_TABLE` den Grund nachsehen, falls die Tabelle wieder scheitert.

## Technik und Prüfung

Tracker-Suite 2120 bestanden, 2 übersprungen.

## Verifizierter Download

[Tracker v711 Alpha](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/download/v711/VFR-Multitool-Tracker.exe) · Windows x64 · 200.771.251 Bytes · Build 385d28435

SHA-256 `c05808f828f857294853e5c2758fcc907d49aa51c878b5d35cc11a151442aa92`
