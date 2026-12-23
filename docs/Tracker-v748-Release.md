# Tracker v748 Alpha – ehrlicheres Urteil zur Landung, frühere Bemerkungen

23.12.2026 · Web v2742 · EFB-Webassets 74801 · Desktop unverändert (1.7.27)

## Änderungen gegenüber v747

- **Landungskommentar:** Ein Lob gibt es erst unter 120 ft/min (vorher 200) und nur ohne Hüpfer. Hüpfer und eine deutliche Ablage von der Bahnmitte werden erwähnt, in Worten. Gilt für Freiflug und Missionen samt Verabschiedung. Kennt der Simulator die Bahn nicht, bleibt die Bahnmitte unerwähnt.
- **Eigene Bemerkungen:** Dem Freiflug-Passagier reichen 45 s ruhiger Flug statt 2 min.
- **Spracherkennung:** Schnell gesprochene Sätze werden nicht mehr als erfunden verworfen (35 statt 25 Zeichen je Sekunde).

## Feldtest

- Neben der Mitte landen und einmal hüpfen: Erwähnt der Passagier beides? Eine saubere, sehr weiche Landung: Lob?
- Im Log: `COMPANION_LANDING stage=… hop=… off=…`, bei Missionen `MISSION_LANDING_VOICE … hop=… off=…`, zum Vergleich `LANDING_SAMPLE`.
- Ruhiger Reiseflug über 1500 ft über Grund: Kommen Bemerkungen, und sind es nicht zu viele?

## Verifikation

- 3.136 Tests bestanden, zwei übersprungen (Tracker und Hauptordner).
- Unter Windows und im Sim noch nicht geprüft.
- Release-Commit `0bf0b1cef`. Öffentlicher Download bytegenau geprüft. Web v2743 schaltet den Alpha-Kanal um.
- `VFR-Multitool-Tracker.exe` · 201513013 Bytes · SHA-256 `197f9baff53024a905f5a1c0646d97014c31b8c60e64dc286804a01f20ec35f3`
