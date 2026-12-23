# Tracker v747 Alpha – Antwort nach dem Funken, Übelkeit wird gemeldet

23.12.2026 · Web v2740 · EFB-Webassets 74701 · zusammen mit [Desktop 1.7.27](Tracker-Desktop-1.7.27-Release.md)

## Änderungen gegenüber v746

- **Antwort nach dem Funken:** Spricht der Pilot den Freiflug-Passagier in der Wartezeit nach dem Funken an, spielt die Antwort sofort. Alle anderen Ansagen warten weiter. Braucht Desktop 1.7.27; mit älterem Desktop bleibt es wie bisher. Missionspassagiere sind noch nicht umgestellt.
- **Übelkeit und Flugangst:** Nach einem Gespräch wartet der Freiflug-Passagier damit nur noch 15 s statt 3 min. Eigene Bemerkungen behalten 3 min. Unter 1000 ft über Grund bleibt er weiter still.

## Feldtest

- Funken, loslassen, sofort den Passagier etwas fragen: Kommt die Antwort ohne Wartezeit? Danach während der Antwort erneut funken: Sie muss abbrechen und später weitergehen.
- Mehrere Steilkurven über 1000 ft über Grund fliegen: Meldet er sich von selbst?
- Im Log: im Desktop-Log `HOLD addressed … voice=pause:replies`, im Tracker-Log `COMPANION_REACTION kind=nausea … reason=spoken`.

## Verifikation

- 3.127 Tests bestanden, zwei übersprungen (Tracker und Hauptordner), dazu 215 Desktop-Tests.
- Unter Windows und im Sim noch nicht geprüft.
- Release-Commit `6e4c39cf2`. Öffentlicher Download bytegenau geprüft. Web v2741 schaltet die Kanäle um.
- `VFR-Multitool-Tracker.exe` · 201507149 Bytes · SHA-256 `fdc2409ffdd040224d3c7d85ac692ba863ab4416a18459ecd7d431d6b69b66f0`
