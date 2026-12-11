# Tracker v707 Alpha – Feldtest-Nachzug Intercom und Tank-Ungleichgewicht

Anlass: Testflug des Users am 11.12.2026 abends mit v706. Ausgewertet wurde das Log der Debug-Sitzung auf dem
Windows-Testsystem. Details stehen in `docs/Pax Tasks.md`.

## Was sich ändert

- **Antwort nach dem Füllsatz fehlte:** Ein TTS-Abruf hing still über 75 s. Intercom-Antworten haben jetzt 15 s je
  Versuch. Danach kommt ein zweiter Versuch mit demselben Modell, damit die Stimme bleibt; erst dann kommen andere
  Modelle. Log `VOICE_TTS_ATTEMPT`.
- **Frequenz-Bitte an alte Aufgabe gehängt:**
  - Eine Änderung gilt nur, wenn der Pilot ausdrücklich eine bestehende Aufgabe anders haben will.
  - Ohne genannten Zeitpunkt wird sofort gestellt.
  - Frequenz-Bitten gehen immer in den STANDBY-Slot.
- **Tank-Ungleichgewicht als Auslöser:** Beispiel: „wenn der linke Tank zehn Gallonen leerer ist als der rechte“. Die
  Meldung kommt in beide Richtungen und nennt beide Tankstände.

Die EFB-Asset-Revision ist 70701, der Web-Cache v2680. Web und EFB zeigen nichts Neues an.

## Prüfung

- Tracker-Suite 1830/1832 grün, 2 übersprungen.
- Planer-Probe:
  - Frequenz-Bitten 9/9 sofort und neu
  - echte Änderungen und Streichen richtig
  - Tank-Ungleichgewicht 12/12
- Im MSFS noch nicht geprüft.
- Feldtest: schnelle Fragen hintereinander, eine Frequenz-Bitte bei offener Aufgabe, Tank-Ungleichgewicht, Logs
  `VOICE_TTS_ATTEMPT`, `PAX_TASK`.

## Veröffentlichung

- Alpha-Kanal aktiv, Web-Cache v2681.
- Öffentlicher Windows-Download bytegenau mit dem Build abgeglichen. Größe 177.704.991 Byte.
- SHA-256 `16c1a247da5e64eda03a880e765bd4c4a78b57e90d697d0e420ed614f2efd865`.
- [GitHub-Release v707](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v707)
