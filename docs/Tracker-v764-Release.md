# Tracker v764 Alpha – Homebase: Cloud-Abgleich und SDK an jedem Ort

29.12.2026 · Web v2778 · EFB-Webassets 76401 · Desktop (1.7.28) und EFB-Paket (0.4.29) unverändert

## Änderungen gegenüber v763

- **MSFS-2024-SDK:** Der Tracker sucht nicht mehr nur unter `C:\MSFS 2024 SDK`. Reihenfolge: `MSFS_PACKAGE_TOOL`, `MSFS2024_SDK`, Standardordner, Umgebung und Installer-Ordner in der Registry, übliche Ordner auf allen Laufwerken (`msfs-sdk-locator.js`). Das SDK für MSFS 2020 (Version 0.x) wird übergangen. Hängende Laufwerke blockieren nicht. Log: `HOMEBASE_SDK_FOUND source=… path=…`.
- **Cloud-Abgleich (Worker `ga-proxy`):** Tor- und Lichtzustände (`controlStates`) werden mitgespeichert. Vorher ließ der Server sie weg, die Workbench meldete dauerhaft „Cloud-Datensatz unvollständig“. In der Crew-Ansicht bleiben sie weiter weg.
- **Workbench (Web):** Hat seit dem letzten Abgleich niemand anders gespeichert, wird der lokale Entwurf ohne Rückfrage „auf einem anderen Gerät geändert“ nachgetragen.

## Feldtest

- Punkte mit der Endung 764 im Feldtest-Plan.

## Verifikation

- Unter Windows mit echtem SDK an anderem Ort noch nicht geprüft; ob der Installer `MSFS2024_SDK` setzt, ist unbestätigt.
- Tracker-Tests: 3137 bestanden, 2 übersprungen, 0 rot. Worker- und Homebase-Tests bestanden. Probeflug: 22 von 22.
- Browserprobe mit echter Workbench und Worker-Normalisierung: alter Stand zeigt die Meldung, neuer Stand synchronisiert.
- Release-Commit `19f6650bd`. EXE 202468996 Bytes, SHA-256 `4c7a62c762c2b6eed0cb96f1a3340b6815fcfb48acf2f366f9988a9f5e8da5dd`. Öffentlicher Download bytegenau geprüft. Worker-Version `cfc3209d`. Web v2779 schaltet den Alpha-Kanal um.
