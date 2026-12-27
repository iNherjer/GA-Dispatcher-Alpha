# Tracker v762 Alpha – Korrekturen: Trainingshinweis, EFB-Einstellungen, Verbindungslog

27.12.2026 · Web v2772 · EFB-Webassets 76201 · Desktop (1.7.28) und EFB-Paket (0.4.28) unverändert

## Änderungen gegenüber v761

- **Trainingshinweis:** Hinweise zu Boden, Menü und Pause werden nicht mehr nachträglich in der Luft gesprochen, auch nicht doppelt nach einem Hüpfer. Wurde ein laufender Versuch unterbrochen, sagt der Lehrer das einmal.
- **EFB-Einstellungen:** Eine Ansicht, die sich verspätet mit dem Tracker verbindet, überschreibt neuere Wetter- und Höhenband-Einstellungen nicht mehr. Ob das der gemeldete Rückfall auf Classic war, ist nicht belegt.
- **Verbindungslog:** `TRACKER_RELAY_CLOSE` nennt `code`, `reason`, `openSec` und `otherOpen`.
- **Vorbereitet:** Anzeige für fehlende Flugplätze beim Senden an die Flugsicherung. Sie wirkt erst mit EFB-Paket 0.4.29, das zurückgestellt ist.

## Feldtest

- Punkte mit der Endung 762 im Feldtest-Plan.

## Verifikation

- Unter Windows, im echten Simulator und im EFB noch nicht geprüft.
- Tracker-Tests: 3121 bestanden, 2 übersprungen, 0 rot. Tests im Hauptverzeichnis: 271 bestanden. Probeflug mit `--lang`: 47 von 47.
- Release-Commit `1132d2a16`. Öffentlicher Download bytegenau geprüft. Web v2773 schaltet den Alpha-Kanal um.
- `VFR-Multitool-Tracker.exe` · 202460186 Bytes · SHA-256 `baecf7ef84c942e5344f12a14da987984fa295cd395bda7b7d03fb7abdfbf838`
