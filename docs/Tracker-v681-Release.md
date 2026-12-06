# Tracker v681 Alpha – Intercom: die KI ordnet gesprochene Sätze selbst zu

Der Tracker liefert EFB-Webassets mit Revision 68101. Keine neue Desktop-App (1.7.6 bleibt; die
Desktop-Meldung zum Schweigen wartet weiter in der Release-Warteschlange).

- **Freie Zuordnung (Variante B):** Gesprochene Sätze gehen immer als freie Frage an den Pax, nicht mehr
  per Stichwort („Wolken“, „alles gut“) auf feste Menüfragen. Fest bleibt nur „Anweisung wiederholen“.
  Die Menüknöpfe antworten unverändert mit ihren festen Sätzen.
- **Datenpakete:** Die freie Frage bekommt Befinden (Ereignisse, G-Last, Querlage, Sinken), Ladung je Gegenstand
  und spürbares Wetter als Hintergrund (`mission-pax-data-pools-core.js`); die KI nutzt nur, was passt.
- **Aktion aus der Antwort:** Bittet der Pilot in eigenen Worten um Ausschau, hängt die KI `[AKTION: watch_airspace]`
  an. Der Voice-Dienst trennt die Zeile vor dem Sprechen ab; der Ausguck wird 10 Minuten scharf geschaltet
  (`PAX_TRAFFIC watch=on minutes=10 by=free`). Nur harmlose Aktionen, nie Missionsbefehle.
- **Blick des Pax:** Bei jeder freien Frage schaut der Pax hinaus und kann dabei etwas übersehen (gleiche
  Wahrscheinlichkeiten wie der Ausguck); Log `PAX_TRAFFIC glance=…`. Eigenständiges Melden läuft unverändert weiter.
- **Weniger Floskeln:** Schlussanweisung der freien Frage: zuerst auf das Gesagte eingehen, Anliegen nur ab und zu.

## Im Simulator prüfen

- Prüfprotokoll Abschnitt I (`docs/Intercom Pruefprotokoll.md`).

## Artefakt

- [Tracker v681 Alpha](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v681) aus Commit `bd0b3d354`.
  Windows-x64-EXE mit 177320494 Bytes, SHA-256 `39410275227b5df415abc32171f8215f5ba6e06e2bf8f530da838d8c384f3817`.
- Öffentlicher Download bytegenau geprüft. Aktivierung im Tracker-Alpha-Kanal. Tests: 1714 + 225 bestanden, 2 übersprungen.
