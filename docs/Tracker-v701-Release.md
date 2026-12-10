# Tracker v701 Alpha – Hotfix für PINs mit fünf bis acht Ziffern

Der Tracker übernimmt beim Start aus der Windows-App jetzt PINs mit vier bis acht Ziffern. Er nutzt dafür dieselbe lokale Prüfung wie die Desktop-App. In v666 und v700 brach der Tracker bei einer längeren PIN mit Code 0 ab, bevor er das Pilot-Konto prüfen konnte. Betroffene Nutzer können ihre vorhandene PIN weiterverwenden.

Die EFB-Asset-Revision ist 70101, der Web-Cache v2667. Das EFB übernimmt die bereits im Web ausgelieferte Höhenprofil-Korrektur. Die Achse vergrößert bei hohen Reiseflughöhen den Abstand zwischen den Höhenmarken. Fünfstellige Höhen und dreistellige Verbrauchswerte passen in die zugehörigen Anzeigen.

## Prüfung

- Lokale Trackerstarts über die Prozess-Pipe mit simuliertem Anmeldedienst. Vier bis acht Ziffern erreichen die Konto-Prüfung. Ungültige Eingaben werden lokal abgewiesen.
- Der Test mit der Windows-App und MSFS bleibt offen. Im EFB soll bei FL410 mit einem Jet-Preset die Höhenachse lesbar sein und der Profilkopf die vollständige Reiseflughöhe anzeigen.

## Veröffentlichung

- Alpha-Kanal aktiv, Web-Cache v2668.
- Vollständige Tracker-Suite mit vier parallelen Testprozessen: 1.797 bestanden, 2 übersprungen. Ergänzende Desktop-Tests: 21 bestanden.
- Öffentlicher Windows-Download bytegenau mit dem Build abgeglichen. Größe 177.563.216 Byte.
- SHA-256 `e618421e3504ae896df5a84a7d30824b6626c32e013233963a07389340e71716`.
- [GitHub-Release v701](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v701)
