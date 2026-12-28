# Tracker v763 Alpha – Boarding-Punkte im Stillstand, Flugplan ohne Mission

28.12.2026 · Web v2775 · EFB-Webassets 76301 · Desktop (1.7.28) und EFB-Paket (0.4.29) unverändert

## Änderungen gegenüber v762

- **Boarding-Punkte:** im Stillstand am Boden jederzeit änderbar, auch nach Beginn des Einsteigens und nach dem Verladen. Sie gelten dann ab dem nächsten Schritt (Aussteigen, Ein- und Ausladen); die stehende Szene wird nicht neu aufgebaut. Ein Flugzeugwechsel bleibt nach Beginn des Boardings gesperrt.
- **Marker (Pylonen):** in jeder Phase im Stillstand einblendbar, auch nach dem Einsteigen. Beim Losrollen verschwinden sie.
- **Flugplan ohne Mission senden:** wird nicht mehr mit „Missionslauf gewechselt“ abgebrochen.
- **Flugsicherung:** Die Meldung sagt jetzt, dass die Route nicht vollständig übernommen wurde.

## Feldtest

- Punkte mit der Endung 763 im Feldtest-Plan.

## Verifikation

- Unter Windows, im echten Simulator und im EFB noch nicht geprüft.
- Tracker-Tests: 3122 bestanden, 2 übersprungen, 0 rot. Tests im Hauptverzeichnis: 271 bestanden. Werkzeugtests: 13 rot, dieselben auch auf `6c3858c1b`. Probeflug mit `--lang`: 47 von 47.
- Release-Commit `e2a46e0e4`. EXE 202462914 Bytes, SHA-256 `3ebea1fa9b2d84a5fb50a82c373562c86acf9ea2cd03f134155df46304bec1f5`. Öffentlicher Download bytegenau geprüft. Web v2776 schaltet den Alpha-Kanal um.
