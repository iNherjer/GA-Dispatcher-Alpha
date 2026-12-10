# Tracker v699 Alpha – Wegpunkt-Lage, gezielte Blicke (Missionsstatus, Funk-Liste), Testflug-Fixes (10.12.2026)

Hintergrund: `docs/Pax Persona Roadmap.md` (Pax-Daten über Wegpunkte und Katalog gezielter Blicke) und der Testflug vom 10.12.2026.

## Wegpunkt-Lage im Intercom
- Der Pax kennt dieselbe Route und dieselbe Wegpunktwahl wie das EFB, einschließlich Routenänderungen des Piloten
  (`navigationRoute`).
- In Intercom-Antworten in der Luft stehen:
  - der nächste Wegpunkt mit Entfernung und Minuten;
  - der Wegpunkt danach;
  - die Reststrecke entlang der Route.
- Spontane Ansagen bekommen diese Zeile nicht.
- Mehr als 3 NM neben der Route nennt der Pax keine Wegpunkte.
- Die Restflugzeit wird entlang der Route gerechnet, wenn die Route zum Ziel passt; sonst gilt die Luftlinie.
- Am Boden vor dem Abflug nennt der Pax auf Nachfrage die Flugzeit nach Plan. Sie ergibt sich aus der Reststrecke
  und der geplanten Reisegeschwindigkeit; das hat der User am 10.12.2026 freigegeben.
- Log: `PAX_ROUTE points=… totalNm=… tas=… nav=…` beim Laden der Route, danach `PAX_ROUTE next=i/n nm=… rest=… xte=…`
  bei jedem Wegpunktwechsel und beim Wechsel zwischen auf und neben der Route.

## Katalog gezielter Blicke (`PAX_LOOKUPS`)
- Die KI entscheidet stumm nachzusehen. Danach folgt genau eine gesprochene Antwort mit den Daten.
- Jeder Blick wird nur angeboten, wenn es Daten dafür gibt.
- Die Blicke:
  - `check_manifest`: Ladungsmanifest wie in v698, aber nur angeboten, wenn außer Passagieren etwas darauf steht.
  - `check_mission_status`: dieselbe Ansicht wie im Missionsmenü des EFB (Status, aktuelle Aufgabe, Fortschritt,
    Anforderungen), ohne Prozentzahlen.
  - `check_radio`: die Funk-Liste aus dem Radio-Menü des EFB. Der Pax nennt nur die gefragte Station und rät keine
    Frequenz.
- Log: `PAX_LOOKUP id=… ok=… chars=…`; `PAX_MANIFEST` entfällt.

## Funk-Liste aus dem EFB
- Das EFB baut die Liste des Radio-Menüs selbst (`gaRadioListSnapshot` in `checklists.js`), auch wenn das Menü
  nicht geöffnet wurde. Neu geladen wird nur bei geänderter Route.
- Es schickt die Liste an `POST /api/v1/pax/radio-list`; der Tracker nimmt sie nur von der lokalen Seite an.
  - Geprüft wird alle 30 s; geschickt wird bei Änderung.
  - Eine unveränderte Liste geht alle 5 min erneut raus.
- Der Tracker hält die Liste nur im Speicher und verwirft sie nach 30 min.
- Ohne EFB gibt es keine Funk-Liste.
- Log: `PAX_RADIO_LIST enroute=… airports=… navaids=… freqs=…`, nur mit Zählern.

## Fixes aus dem Testflug 10.12.2026
- Kam die Intercom-Frage mit veralteter Revision an (`mission_revision_conflict`), wird sie einmal mit frischer
  Revision nachgereicht.
- Die Wartezeit für die Wiedergabe wächst mit der Textlänge, höchstens 5 min. Eine lange Wetteransage wurde
  vorher nach 90 s abgebrochen.
- `MISSION_CLOUD_SYNC_ERROR` mit gleichem Code erscheint nur noch alle 10 min mit `repeats=`.
- POI-Missionen mit Passagier (Inspektion, SAR, Brand) haben Ladung und Befinden in den Intercom-Antworten; das hat
  der User freigegeben. Integrationstests sichern, dass kein versteckter Ausgang und kein Schaden im Prompt steht.

## Trockenprobe mit echter KI (10.12.2026)
- Je 19 Fälle:
  - `gemini-3.5-flash-lite` 18/19;
  - `gemini-3-flash-preview` 17/19, nach Schärfung des Missionsstatus 27/30 bei 3-facher Wiederholung;
  - `gemini-3.8-flash` 19/19.
- Wegpunkt, Restzeit und Planflugzeit wurden richtig genannt.
- Frequenzen kamen gezielt; fehlende Stationen wurden ehrlich als fehlend genannt.
- Bei Smalltalk ließ der Pax Route und Frequenzen weg.
- Rest:
  - Bei „Schöne Aussicht“ schaut 3 Flash Preview erst hinaus; das ist die alte Regel.
  - Flash-Lite nannte einmal von 30 ungefragt einen Wegpunkt.

## Feldtest offen
- Kommt `PAX_RADIO_LIST` im Sim aus dem EFB an?
- Passen `PAX_ROUTE` und die Wegpunktfolge zur geflogenen Route, auch nach einer Routenänderung?
- Werden die Blicke gewählt (`PAX_LOOKUP`)?
- Nennt der Pax Wegpunkte nicht ungefragt?

## Build
- Release-Commit `67940d282`, Tag `v699`, Web v2661 (Aktivierung v2662), EFB-Assets 69901.
- `VFR-Multitool-Tracker.exe`: 177505054 Bytes,
  SHA-256 `e73c400e1196a930c75df76dac9a3fe265b0f49b9f5e768cd7a7782083f28e8e`.
- Öffentlicher Download geprüft (Größe und SHA-256 identisch), danach Alpha-Kanal aktiviert.
- Tracker-Tests 1798 (1796 bestanden, 2 übersprungen, 0 Fehler). Im MSFS-EFB noch nicht geprüft.
