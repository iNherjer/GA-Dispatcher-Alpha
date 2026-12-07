# Tracker-Desktop 1.7.16 – Intercom: verständliche Fehlerhinweise

- „Spracherkennung fehlgeschlagen“ unterscheidet jetzt nach Grund (vom Tracker ab v691):
  - Erkennungsdienst gerade überlastet (Google 503/429/Zeitüberschreitung, typisch im kostenlosen Tarif),
  - Schlüssel abgelehnt (400/401/403),
  - keine Verbindung zum Erkennungsdienst.
- Ist die freie Frage gerade zu (vor dem Einsteigen, beim Abschied), sagt der Desktop das, statt „nicht verstanden“;
  auch im Mikrofontest („freie Fragen erst ab dem Einsteigen“).
- Ältere Tracker ohne Grund: unveränderter Hinweis. Englische Texte ergänzt.

## Artefakt

- `VFR-Multitool-Tracker-Setup-1.7.16.exe` aus Commit `aa6836c0d` (Tag `tracker-desktop-v1.7.16`), 100605549 Bytes,
  SHA-512 `3sEqXrvSv23LHKvLaTFmRDmJYXzQE3HC7UpIzyM7xKO904+DmMlV5P0l/EZQT6Q7GnxQcC18aLkK0qPfYyJXlw==`;
  Build-Prüfung „packed runtime dependencies verified count=16“.
- Öffentlicher Download bytegenau geprüft; alpha.yml/latest.yml und Download-Knopf seit Web v2645 (07.12.2026).
  Kein Windows-Test.
