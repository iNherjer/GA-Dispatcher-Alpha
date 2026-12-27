# Tracker v756 Alpha – Flugzeugwechsel, Pylonen, Antworten nach dem Funken

27.12.2026 · Web v2759 · EFB-Webassets 75601 · EFB-Paket (0.4.28) und Desktop (1.7.27) unverändert

## Änderungen gegenüber v755

- **Flugzeugwechsel vor dem Einsteigen:** Wählt der Pilot in der App ein anderes Flugzeug, übernimmt die geladene Mission dessen Punkte und Türverhalten. Verschieben und „Szene neu setzen“ gelten dann dafür.
- Ein nur angesehenes fremdes Preset ändert nichts. Die App nennt das Flugzeug der Mission.
- **Pylonen** erscheinen auch dann, wenn der Tracker eine Verschiebung vor dem Einsteigen ablehnt. Sie zeigen die Punkte, die die Mission benutzt.
- **Antworten in Missionen** auf eigene Fragen kommen direkt nach dem Funken statt nach der Funkpause und verfallen nicht mehr nach 15 Sekunden.
- **Ladeliste:** Eine angenommene Mission konnte ohne Ladeliste beim Tracker landen. Einsteigen und Verladen hingen dann bis zum Zurücksetzen. Behoben in der App.
- Neue Logzeilen: `MISSION_BOARDING_LAYOUT_REJECTED … mission= requested=`, `MISSION_BOARDING_LAYOUT … aircraft=alt->neu`, `MISSION_CLOUD_MANIFEST_MISSING`.

## Feldtest

- Mission laden, vor dem Einsteigen in der App ein anderes Flugzeug wählen: Punkte und Pylonen stehen passend dazu.
- Fluglehrer oder Passagier im Flug etwas fragen: Die Antwort kommt wenige Sekunden nach dem Loslassen.
- Neue Mission annehmen und direkt einsteigen lassen: Es läuft beim ersten Mal, ohne Zurücksetzen.

## Verifikation

- Unter Windows und im Simulator noch nicht geprüft.
- Tracker-Tests: 3010 bestanden, 2 übersprungen, 0 rot. Übrige Tests: 17 rot, dieselben wie auf v755.
- Probeflug mit `--lang`: 45 von 45.
- Release-Commit `b0117f338`. Öffentlicher Download bytegenau geprüft. Web v2760 schaltet den Alpha-Kanal um.
- `VFR-Multitool-Tracker.exe` · 201675278 Bytes · SHA-256 `a3fcdefedd5c13679053ce46bf2dba9abfb72a0ce59e31191032f752df102d2a`
