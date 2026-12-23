# Tracker v746 Alpha – Landung in Verabschiedung und Flugplatz-Training

23.12.2026 · Web v2739 · EFB-Webassets 74601 · Desktop unverändert (1.7.26 Alpha-Download, 1.7.25 regulär)

## Änderungen gegenüber v745

- **Verabschiedung:** Sie nutzt dieselbe Landungsstufe wie der Landungskommentar und nennt für die Landung keine ft/min mehr. Hat der Passagier die Landung schon kommentiert, soll er sie nicht noch einmal bewerten. Ohne sicheren Wert urteilt sie nicht.
- **Vorbereitung der Verabschiedung:** Sie beginnt, sobald die Stufe feststeht, spätestens 30 s nach dem Aufsetzen. Folgt noch eine Landung, wird sie sofort erneuert.
- **Behoben:** Eine ersetzte Verabschiedung kommt nach einem Tracker-Neustart nicht doppelt.
- **Flugplatz-Training:** kurzer, sachlicher Landungssatz nach 5 s unter 20 kt. Touch-and-Go bleibt still, Übungsansagen haben Vorrang.
- **POI-Training:** Der vorhandene Landungssatz folgt denselben Regeln.
- **Desktop-Quelltext:** neue Beschriftung „Standard · schnell“ und „Qualität · gründlicher“ beim Intercom-Modell, sichtbar ab der nächsten Desktop-Version.

## Feldtest

- Harte und weiche Landung: Passen Kommentar und Verabschiedung zusammen?
- Verabschiedung nach langem Rollen, nach sofortigem Aussteigen und nach einer zweiten Landung.
- Flugplatz-Training mit Touch-and-Go und Schlusslandung.
- Im Log: `MISSION_LANDING_VOICE`, `MISSION_FAREWELL_VOICE_PREWARM`, `MISSION_FAREWELL_VOICE_PREWARM_REUSED`, `MISSION_FAREWELL_VOICE_RESUMED`.

## Bekannt

- SAR-Heli hat keinen Landungskommentar.
- Vor Web v2739 erzeugte Trainingsmissionen kennen den Slew-Schutz für die Landung noch nicht.
- Der Wortlaut mit echtem Modell ist für diese Version nicht geprüft.

## Verifikation

- 3.123 Tests bestanden, zwei übersprungen (Tracker und Hauptordner, in sauberer Kopie des Release-Commits), dazu 213 Desktop-Tests und der Cloud-Abgleich. Fünf ältere Prüfungen in `tools/` sind wie in v745 rot (Umbauplan §26.14, Nachtrag).
- Unter Windows, im Sim und im MSFS-EFB noch nicht geprüft.
- Release-Commit `2cd33cecc`. Öffentlicher Download bytegenau geprüft.
- `VFR-Multitool-Tracker.exe` · 201505772 Bytes · SHA-256 `adb3dd2a6a6f2bfa44917826b835124e7ef944c26edb24e4a441fd4eacd3cfa6`
