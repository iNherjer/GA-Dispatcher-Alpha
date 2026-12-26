# Tracker v754 Alpha – EFB: Kartensuche, Flugpläne, Wetterwahl

26.12.2026 · Web v2755 · EFB-Webassets 75401 · EFB-Paket (0.4.28) und Desktop (1.7.27) unverändert

## Änderungen gegenüber v753

- **Kartensuche:** Das Suchfeld liegt im EFB und in der Toolbar frei über der Karte.
- **Rundflug an den Simulator:** Missionen mit Start und Landung am selben Platz gehen mit diesem Flugplatz als Ziel an MSFS, Flugsicherung und Avionik. Bisher stand dort das interne Kürzel „POI“, der Simulator bekam keinen Zielflugplatz.
- **Flugplan holen:** Start, Ziel und Flugplätze unterwegs bleiben erhalten, auch wenn die Navigationsdatenbank des Simulators nicht erreichbar ist. Bei mehr als 16 Abschnitten gilt das nur für Start und Ziel.
- **Wetterwahl:** Quelle und Darstellung werden bei jedem Klick sofort gespeichert. Neue Logfelder `weatherSource` und `weatherStyle` in `EFB_HTTP_PAGE` und `EFB_DISPLAY_SAVE`.

## Grenzen

- Offen ist, ob die Weltkarte Start und Ziel am selben Platz annimmt.
- `atc=confirmed` vergleicht Start und Ziel nicht. Diese Prüfung braucht ein neues EFB-Paket.
- Der gemeldete Rückfall des Wetterstils auf Classic ist nicht nachgestellt.

## Feldtest

- Kartensuche in Toolbar, Popout und VR.
- Rundflug-Mission aus der EFB-Weltkarte an die Flugsicherung senden: Start und Ziel sind eingetragen.
- Flugplan mit Start- und Zielplatz aus der Avionik holen.
- DWD und Kontur wählen, Simulator neu starten: Beides ist noch gewählt.

## Verifikation

- Unter Windows, im Simulator und im EFB noch nicht geprüft.
- Tracker-Tests: 3003 bestanden, 2 übersprungen, 0 rot. Übrige Tests: 1660 von 1678 bestanden, 17 rot; dieselben 17 sind auch auf v753 rot. Zwei EFB-Dateien wegen TypeScript getrennt geprüft: 14 bestanden. Kartensuche im Electron-Test bestanden.
- Probeflug: 20 von 20.
- Release-Commit `227550881`. Öffentlicher Download bytegenau geprüft. Web v2756 schaltet den Alpha-Kanal um.
- `VFR-Multitool-Tracker.exe` · 201674597 Bytes · SHA-256 `2779d6144c11fd4abe67e53a4aa563a62f2d29ba8be88052e66a2baf9d9b5455`
