# Tracker v759 Alpha – Fluglehrer begleitet die Übung

27.12.2026 · Web v2766 · EFB-Webassets 75901 · Desktop (1.7.28) und EFB-Paket (0.4.28) unverändert

## Änderungen gegenüber v758

- **Frühe Warnung:** Der Lehrer warnt, bevor ein Wert seine Grenze erreicht. Beim Pendeln um die Grenze wächst die Pause zwischen Warnungen von 1 auf höchstens 8 Minuten.
- **Vergleich:** Nach einer Wiederholung sagt er, was gegenüber dem vorigen Versuch besser oder schlechter war. Einen Neustart empfiehlt er höchstens einmal.
- **Gespeicherte Sofortansagen:** Feste Trainingssätze werden je Stimme und Sprache ab dem Einsteigen im Hintergrund erzeugt und lokal wiederverwendet. Eigene Grenze von 600 Sätzen, der am längsten ungenutzte weicht zuerst.
- **Vorrang:** Eine eilige Ansage beendet Antwort oder Bemerkung des Lehrers, nie eine Missionsansage oder ein Ergebnis. Sie wartet auf Funk und Pilot und entfällt, wenn sie danach veraltet ist.
- Kurz vor dem Ausleiten kommt keine normale Korrektur mehr. Warnungen vor Überlast und Strömungsabriss bleiben.
- 32 fehlende englische Trainingstexte ergänzt. Messung und Noten unverändert, ebenso die Reihenfolge der Ansagen ohne Training.

## Feldtest

- Punkte mit der Endung 759 im Feldtest-Plan.
- Log: `VOICE_LINES_PLANNED`, `VOICE_LINE_PREPARED`, `VOICE_LINE_STORED`, `VOICE_URGENT_START`, `VOICE_URGENT_DROPPED`, `VOICE_INTERRUPTED`.
- Bekannt: Der Desktop fragt nur einmal je Sekunde nach neuen Ansagen, daher bis zu 1 s Verzögerung, beim Unterbrechen bis etwa 2 s.

## Verifikation

- Unter Windows und im Simulator noch nicht geprüft.
- Tracker-Tests: 3059 bestanden, 2 übersprungen, 0 rot. Web-Tests im Hauptverzeichnis: 271 bestanden. Von 51 passenden `tools/`-Tests 14 rot oder ohne Ende, alle genauso auf dem Stand vor dem Release.
- Probeflug mit `--lang`: 47 von 47, darunter zwei neue Trainingsflüge.
- Release-Commit `e7aea7fda`. Öffentlicher Download bytegenau geprüft. Web v2767 schaltet den Alpha-Kanal um.
- `VFR-Multitool-Tracker.exe` · 201671908 Bytes · SHA-256 `9d80e32cc6099d595aafb320dbe3ee4cfabeeeb62114f6cae036b9f005aed698`
