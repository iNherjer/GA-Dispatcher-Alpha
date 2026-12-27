# Tracker v761 Alpha – Fluglehrer: Übungsvorschläge, Fachwissen, Bemerkungen im Flug

27.12.2026 · Web v2770 · EFB-Webassets 76101 · Desktop (1.7.28) und EFB-Paket (0.4.28) unverändert

## Änderungen gegenüber v760

- **Übungsvorschläge:** Der Lehrer schlägt nach den bisherigen Noten vor, womit es weitergeht. Jede Übung lässt sich auch frei wählen, per Sprache oder im Banner.
- **Fachwissen:** Bei fachlichen Fragen schlägt er in zwei FAA-Handbüchern nach. Werte des eigenen Flugzeugs nennt er nicht, die stehen im Flughandbuch.
- **Bemerkungen zwischen den Übungen:** Klappen, Fahrwerk, Parkbremse, schnelles Rollen, Wind beim Aufstellen, Überziehwarnung nach dem Start, steile Kurve und Sinkrate im Anflug, Wolken und Sicht, tiefes Fliegen, Böen, Vergaser, Lob. Höchstens fünf je Flug, Sicherheit zählt nicht mit. Nie während einer Übung.
- **Nur Belegtes:** Eis am Flugzeug meldet er nur, wenn der Wert vorher eisfrei war. Sind nur die Bedingungen danach, warnt er vor der Gefahr. Bei zweifelhaften Werten fragt er.
- Neue Logzeilen: `AIRCRAFT_LEVERS` (Klappen, Fahrwerk, Autopilot) und `CARB_ICING`.

## Feldtest

- Punkte mit der Endung 761 im Feldtest-Plan.
- Offen ist vor allem, ob die Flugzeuge Klappen und Fahrwerk richtig melden.

## Verifikation

- Unter Windows, im echten Simulator und im EFB noch nicht geprüft.
- Tracker-Tests: 3117 bestanden, 2 übersprungen, 0 rot. Web-Tests im Hauptverzeichnis: 271 bestanden. Bannertest in Electron: 1620 Anzeigen ohne Fehler, dazu echte Mausklicks.
- Probeflug mit `--lang`: 47 von 47.
- Gegenprobe mit elf echten Aufzeichnungen, Einzelheiten im Trainingsplan. Klappen und Fahrwerk kommen darin nicht vor.
- Handbuchdatei aus einer mit demselben Werkzeug gepackten Mac-Datei geladen; unter Windows noch offen.
- Release-Commit `6e12e24a7`. Öffentlicher Download bytegenau geprüft. Web v2771 schaltet den Alpha-Kanal um.
- `VFR-Multitool-Tracker.exe` · 202457944 Bytes · SHA-256 `faf30f7d2acd9dff5cb3b48fcf2ab00b7fc854857a4bbd1e3ca41b7f3128cbdc`
