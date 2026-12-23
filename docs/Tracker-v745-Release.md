# Tracker v745 Alpha – Missionsstimmen wie im Freiflug

23.12.2026 · Web v2738 · EFB-Webassets 74501 · Desktop unverändert (1.7.26 Alpha-Download, 1.7.25 regulär)

## Änderungen gegenüber v744

- **Missions-Intercom v2 ist Standard** (Umbauplan §26.12): Missionspassagiere beantworten freie Fragen mit denselben Werkzeugen wie der Freiflug-Passagier. Der alte Weg bleibt als Rückfall.
- **Streaming für Missionsansagen** (§26.13): Alles mit Gemini Gesprochene beginnt, sobald der erste Teil fertig ist, auch Boarding und Verabschiedung.
- **Landungskommentar nach Rolle** (§26.14): ehrliches Urteil in vier Stufen, passend zu Rolle und Befinden. APT-Ziele behalten eine gemeinsame Ansage mit dem Rollhinweis, POI, Rückflug und Zwischenlandungen bekommen einen kurzen Satz.
- **Schnellere Antworten und Reaktionen** (§26.15): Menüfragen, POI-Antworten und kurze Reaktionen nutzen zuerst Flash-Lite. Boarding, Verabschiedung, Anflug, Geschichten und Ladungsschäden behalten ihr Textmodell.
- **Behoben:** Vorbereitete Ansagen verfallen erst 10 Minuten nach dem Abruf. Vorher blieb die Verabschiedung nach langem Rollen stumm.
- **Wettererinnerungen im Freiflug** (§23.16): Regen, Schnee, Wolken, schlechte Sicht, starker Wind, eigene Windgrenze, auffrischender Wind.

## Missions-Intercom zurückschalten

Im Tracker-Datenordner die Datei `mission-intercom.json` mit dem Inhalt `{"core":"legacy"}` anlegen und den Tracker neu starten. Im Log steht `MISSION_INTERCOM core=legacy`.

## Feldtest

- Pausen zwischen den gesprochenen Teilen auf Desktop, EFB und Web.
- Landungen weich und hart, mit Hüpfer und Durchstarten, an APT-Ziel, POI und fremdem Platz.
- Verabschiedung nach mehr als 10 Minuten Rollen.
- Freie Fragen in einer Mission, Bemerkungen zu Übelkeit und zu frühem Rollen.
- Im Freiflug: Bescheid sagen bei Regen, schlechter Sicht und mehr Wind.
- Im Log: `MISSION_PAX_TURN`, `MISSION_PAX_TOOL`, `MISSION_LANDING_VOICE`, `VOICE_REACTION_TEXT`, `PAX_TEXT`, `VOICE_TTS_STREAM`, `VOICE_PLAYBACK_EXPIRED`.

## Bekannt

- APT-Training und SAR-Heli haben keinen Landungskommentar.
- Die Verabschiedung urteilt noch nach der rohen Aufsetzrate und kann dem Kommentar widersprechen.
- Hebt das Flugzeug gleich wieder ab, kann der Satz erst in der Luft kommen.
- Vor Web v2738 erzeugte Missionen tragen noch den alten Rollhinweis.

## Verifikation

- Live-Proben mit Gemini: Umbauplan §23.16 und §26.13 bis §26.15. Unter Windows, im Sim und im MSFS-EFB noch nicht geprüft.
- 2.842 Tests bestanden, zwei übersprungen (Tracker und Profil, in sauberer Kopie des Release-Commits), dazu der Cloud-Abgleich.
- Release-Commit `310879ced`. Öffentlicher Download bytegenau geprüft.
- `VFR-Multitool-Tracker.exe` · 201498572 Bytes · SHA-256 `2cfe0074019f90d3b202b5c07e305e80b24cc25fcdafd57dc1468f9eab5cd8e9`
