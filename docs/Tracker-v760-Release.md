# Tracker v760 Alpha – Trainingsbanner mit einem klaren Schritt

27.12.2026 · Web v2768 · EFB-Webassets 76001 · Desktop (1.7.28) und EFB-Paket (0.4.28) unverändert

## Änderungen gegenüber v759

- **Banner:** Oben steht groß, was gerade zu tun ist, mit höchstens zwei Werten (Soll, Ist) und Rest. Zugeklappt ist der Normalzustand, Ablauf, Verlauf und „Übung neu starten“ stehen aufgeklappt. Querneigung heißt „links“ oder „rechts“ statt Plus und Minus.
- **Knöpfe** bleiben beim Aktualisieren dieselben Elemente, dadurch gehen keine Klicks verloren.
- **Rückfragen** und „Andere Übung“ sind Karten im Banner statt Browserfenster. Ein Doppelklick bestätigt nicht.
- **Noten je Übung** stehen zwischen den Übungen direkt im Banner.
- **Überhörte Warnung:** Bleibt eine Vorwarnung ohne Wirkung und wird der Wert ungültig, korrigiert der Lehrer früher.

## Feldtest

- Punkte mit der Endung 760 im Feldtest-Plan.
- Schritt und Werte kommen vom Tracker. Ältere Tracker ohne diese Angaben zeigen im neuen Web-Banner die gerade aktive Zeile.

## Verifikation

- Unter Windows, im echten EFB und in VR noch nicht geprüft.
- Tracker-Tests: 3064 bestanden, 2 übersprungen, 0 rot. Web-Tests im Hauptverzeichnis: 271 bestanden. Bannertest in Electron: Web 480 und EFB 960 Anzeigen ohne Fehler, dazu echte Mausklicks bei laufenden Werten.
- Von den `tools/`-Tests schlagen 16 fehl, dieselben auch auf dem Stand vor dem neuen Banner.
- Probeflug mit `--lang`: 47 von 47.
- Release-Commit `daed3fd4f`. Öffentlicher Download bytegenau geprüft. Web v2769 schaltet den Alpha-Kanal um.
- `VFR-Multitool-Tracker.exe` · 201696603 Bytes · SHA-256 `f251a4b8d2b41333b78604f1f0b6d2e40b4e95f0cf40032c7970ba40418ffe1b`
