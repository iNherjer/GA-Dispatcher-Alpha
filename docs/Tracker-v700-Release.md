# Tracker v700 Alpha – Funk-Lage und nächste Plätze zentral im Tracker, Reiseflughöhe je Gattung im EFB (10.12.2026)

Hintergrund: Wunsch des Users vom 10.12.2026. Die Funk-Infos sollen auf jedem Gerät gleich und immer aktuell sein,
und der Pax soll sie nutzen können, ohne dass ein Fenster offen ist. Dazu kommt der Nachtrag aus
`docs/EFB-Development-Plan.md` zu Web v2663.

## Funk-Lage im Tracker
- Neuer gemeinsamer Kern `radio-frequency-core.js`:
  - Er baut die Funk-Liste der Route und bestimmt die aktuell zuständige Frequenz.
  - Die Regeln sind dieselben wie im Radio-Menü und in der Web-Telemetrie: Kontrollzone vor C/D vor TMZ/RMZ vor
    TMA, mit Höhenband; sonst gilt FIS.
  - Auf echten Lufträumen lieferten 46 von 46 Punkten denselben Wert wie die Web-Funktion.
- Neuer Dienst `tracker-radio-service.js`:
  - Er liest dieselbe Luftfahrt-Datenbank, aus der das Radio-Menü im EFB liest.
  - Die Funk-Liste baut er bei jeder Routenänderung neu, mit der Frequenz an jedem Wegpunkt.
  - Die aktuelle Frequenz rechnet er alle 5 s aus der Sim-Position.
  - Logs: `RADIO_LIST source=tracker …` und `RADIO_CURRENT kind=… freq=… space=…`, ohne Koordinaten.
- Der EFB-Weg aus v699 entfällt: `gaRadioListSnapshot`, `/api/v1/pax/radio-list` und `PAX_RADIO_LIST`.

## Anzeigen lesen den Tracker-Wert
- **EFB:** Das Infofenster und die Fortschrittsleiste zeigen die Frequenz aus dem Kartenpaket (`context.frequency`,
  `context.radioCurrent`). Fehlt eine Wegpunkt-Frequenz, z. B. bei einem im EFB gesetzten Wegpunkt, füllt der
  Tracker sie.
- **Web:** Das Statuspaket alle 5 s trägt `trackerRadio`. Die Telemetrie nimmt diesen Wert, solange er frisch ist
  und zur Live-Position passt; ohne Tracker rechnet die Web-App selbst.
- **Radio-Menü (Web und EFB):** Die zuständige Zeile trägt „Jetzt zuständig“. Sie wird über Name und Frequenz
  gefunden, damit bei gleicher Frequenz der richtige Luftraum markiert ist.

## Nächste Plätze (Nearest) im Tracker
- Es gilt dieselbe Regel wie im Nearest-Menü: 50 NM, nach Entfernung sortiert.
- Für den Pax fehlen Hubschrauberlandeplätze, geschlossene Plätze und Wasserflugplätze.
- Die Liste wird alle 30 s oder nach 2 NM neu geholt. Log: `RADIO_NEAREST count=… first=ICAO nm=…`.
- Das Nearest-Menü selbst rechnet weiter im Browser, aus derselben Datenbank und mit derselben Regel.

## Pax
- `check_radio` zeigt oben „Jetzt zuständig (eure Position)“ und „Am nächsten Wegpunkt“. Im Prompt steht davon
  nichts, bis der Pax nachschaut. Er weiß es nicht aus dem Kopf, er schaut in die Liste.
- Neuer Blick `check_nearest`: Der Pax schaut auf die Karte und nennt den passenden Platz, auch in einem Notfall.
  - Er nennt die Richtung von der Flugrichtung aus, in Worten und als Uhrzeit.
  - Dazu nennt er Entfernung, Piste und Frequenz.
  - Steht man am Platz selbst (unter 1 NM), nennt er keine Uhrzeit.
  - Bei unbekanntem Pistenbelag sagt er nichts zum Belag.
- Trockenprobe mit echter KI:
  - Funk: 14 von 14 Fällen je Modell (Flash-Lite, 3 Flash Preview, 3.8 Flash).
  - Nächste Plätze, mit Notfall-Fragen und den Rollen Laie und Fluglehrer: Flash-Lite 13/13,
    3 Flash Preview 12/13, 3.8 Flash 13/13.
  - Der eine Fehlgriff war „Schöne Landschaft“ → hinausschauen; das ist die alte Regel.

## Reiseflughöhe je Gattung im EFB
- Die Web-App schickt den Höhenbereich des aktiven Presets mit (`profileAltMinFt`/`profileAltMaxFt`).
- Das EFB klemmt Tasten und Eingabe auf diesen Bereich; ohne Angabe gilt 1500–45 000 ft.
- Wechselt der Bereich, holt das EFB die Reiseflughöhe hinein.
- Der Tracker speichert Höhen bis 45 000 ft; bisher verwarf er alles über 13 500 ft.
- `profile.js` hat dafür `vpProfileAltRange()`: im Web aus dem Schieber, im EFB aus dem Kartenpaket.

## Tests
- Tracker: 1799 Tests, 1797 bestanden, 2 übersprungen.
- Dazu Tests für den Funk-Kern und die EFB-App.
- Electron-Oberflächentests:
  - efb-field-regression und efb-font-audio sind grün.
  - efb-display und efb-profile sind rot, waren es aber schon auf dem Stand davor (HEAD).

## Feldtest offen
- Kommen `RADIO_LIST`, `RADIO_CURRENT` und `RADIO_NEAREST` im Flug, mit plausiblen Werten?
- Zeigen Web und EFB dieselbe Frequenz, und wandert die Markierung im Radio-Menü mit?
- Wird `check_nearest` gewählt, und stimmen Richtung und Uhrzeit im Sim?
- Passen fünfstellige Höhen in das EFB-Profil und die EFB-NAVCOM?

## Build
- Release-Commit `af0c698f8`, Tag `v700`, Web v2664 (Aktivierung v2665), EFB-Assets 70001.
- `VFR-Multitool-Tracker.exe`: 177550571 Bytes,
  SHA-256 `b7d85b68a27e9283d800396a23d478b1c682c444cfb9e3d1dafb6d0c191499c9`.
- Öffentlicher Download geprüft (Größe und SHA-256 identisch), danach Alpha-Kanal umgestellt.
