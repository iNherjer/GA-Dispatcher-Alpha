# Tracker v753 Alpha – Fluglehrer per Sprache, Missionsstart korrigiert

26.12.2026 · Web v2753 · EFB-Webassets 75301 · Desktop unverändert (1.7.27)

## Änderungen gegenüber v752

**Training**
- **Übungen per Sprache:** starten, abbrechen, neu beginnen, wiederholen, Zusatzübung, letzte Anweisung noch einmal. Gleicher Weg wie der Knopf im Banner; zugesagt wird nur ein bestätigtes Ergebnis, sonst nennt der Lehrer den Grund.
- **Training beenden:** im Flug jederzeit, per Sprache mit Rückfrage oder über den neuen Knopf. Noten bleiben, der Auftrag gilt als erfüllt.
- **Übungsstand:** Der Lehrer kennt Übung, Abschnitt, Zielwerte, Flugwerte und was zum Start fehlt.
- Die Bitte um mehr Höhe kommt höchstens zweimal je Übungsversuch und nicht mehr, wenn die Landung ansteht.

**Alle Missionen**
- „Szene neu setzen“ und das Verschieben der Boarding-Punkte kommen wieder beim Tracker an.
- Startbereitschaft und Rollzähler vertragen 250 ms Uhrenversatz zwischen den Prozessen.
- Vergessene Ausrüstung hebt die bestätigte Verladung beim Abheben nicht mehr auf. Ein am Boden bestätigter Lauf startet auch, wenn vor Ende des Countdowns abgehoben wird.
- Der Passagier weiß auch vor dem Missionsstart, ob ihr am Boden oder in der Luft seid.

## Feldtest

- Punkte mit der Endung 753 im Feldtest-Plan.

## Verifikation

- Unter Windows und im Sim noch nicht geprüft.
- Tracker- und Web-Tests: 3264 bestanden, 2 übersprungen, 0 rot. Probeflug mit `--lang`: 45 von 45.
- Release-Commit `7581cb972`. Öffentlicher Download bytegenau geprüft. Web v2754 schaltet den Alpha-Kanal um.
- `VFR-Multitool-Tracker.exe` · 201665004 Bytes · SHA-256 `b4eb74ccf4a512a82056144ac4f68a5907f4c0fa320eacdf73f71ca7e4b1ef64`
