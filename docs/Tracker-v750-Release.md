# Tracker v750 Alpha – Flugtraining mit Noten, freiwillig und wiederholbar

23.12.2026 · Web v2746 · EFB-Webassets 75001 · Desktop unverändert (1.7.27)

## Änderungen gegenüber v749

- **Noten:** Jede Übung wird mit gut, durchschnittlich, schlecht oder ungültig bewertet. Der Lehrer nennt, woran es lag. In Kurven gilt für Schräglage und Ausleitkurs: gut bis 10°, durchschnittlich bis 15°, schlecht bis 20°.
- **Messung:** Banner und Bewertung nutzen Höhenmesser und missweisenden Kurs, soweit der Sim sie liefert. Einzelne Ausreißer und zu frühes Ausleiten lassen eine Übung nicht mehr hängen.
- **Freiwillig:** Der Auftrag gelingt mit zwei, einer oder keiner Übung. Fehler bei der Ladung bleiben Fehlschläge.
- **Wiederholen:** Je geflogener Übung gibt es im Banner „Nochmal: …“, ohne Obergrenze. Der beste Versuch zählt.
- **Beginn und Rückflug:** Üben geht schon auf dem Hinflug. Am Übungsgebiet schlägt der Lehrer den Beginn vor oder fragt nach dem Rest. Der Rückflug ist jederzeit möglich, auch ohne das Gebiet.
- **Endteil und Landung:** Der Lehrer beurteilt Fahrt, Sinkrate, Richtung und Aufsetzen in Worten, ohne Note.
- **Flugplatz-Training** wird nicht mehr angeboten. Gespeicherte bleiben fliegbar.
- **Aufzeichnung:** Je Versuch eine Datei in `training-attempts` neben dem Flugprotokoll, höchstens 40.

Einzelheiten und Grenzwerte: [Plan §13 und §14](Training%20Fluglehrer%20Plan.md).

## Feldtest

- Zwei Übungen auf dem Hinflug, dann ohne das Gebiet zurück.
- Eine Übung über das Banner wiederholen und eine Wiederholung abbrechen, im Web und im EFB. Bleibt die Note?
- Stimmen Kurs und Höhe im Banner mit den Instrumenten überein?
- Kommt die Landevorbereitung zur richtigen Zeit, und passt das Urteil über den Endteil?
- Stört das Banner auf dem Rückflug?

## Verifikation

- Unter Windows, im Sim und mit echter KI noch nicht geprüft.
- 3.219 Tests bestanden, zwei übersprungen (sauberer Worktree).
- Release-Commit `74674055a`. Öffentlicher Download bytegenau geprüft. Web v2747 schaltet den Alpha-Kanal um.
- `VFR-Multitool-Tracker.exe` · 201571663 Bytes · SHA-256 `d78d59f688c0c36e4dfbdabe0a0d4ef4f2dff17c28115ca8bf88aadc96e4481e`
