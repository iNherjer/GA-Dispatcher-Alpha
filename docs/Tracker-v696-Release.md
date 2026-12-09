# Tracker v696 Alpha – Korrekturen zu v695 (Code-Durchsicht 09.12.2026)

- **Übelkeit klingt wieder ab:** Der Wert wurde bei jeder Messung auf eine Nachkommastelle gerundet; bei ~2 Messungen
  pro Sekunde blieb das Abklingen bei ~30 % stehen (Pax bis Flugende leicht angeschlagen, keine Erholung, keine neue
  Episode). Jetzt ungerundet; Test mit echter Messfrequenz.
- **Kein Sprung nach Pause/Menü/Teleport:** Turbulenz zählt höchstens 10 s je Messschritt statt der ganzen Lücke.
- **Übelkeitston nicht im Fingerabdruck des Sprachauftrags:** wiederholte Aufträge (POI-Textsicherung, vorbereitete
  Bush-Kapitel, Neustart) bleiben derselbe Inhalt statt `effect_id_conflict`.
- **Intercom-Verlauf bleibt im Tracker:** nicht mehr im öffentlichen Stand (Status alle 5 s über das Relay);
  Web/EFB lesen ihn nicht.
- Nebenbefund (Befindens-Datenpaket lädt zu ungefragter Flugstil-Kritik ein): vom User als ok bestätigt.
- Web v2654, EFB-Assets 69601.

## Prüfen im Flug

- Nach ruppigen Manövern ruhig weiterfliegen: `PAX_NAUSEA stage=ok` nach etwa 10–15 min, `nod=down`.
- Pause in Turbulenz, dann fortsetzen: kein Sprung im `PAX_NAUSEA`-Log.

## Artefakt

- `VFR-Multitool-Tracker.exe` aus Commit `35f0c79a3` (Tag `v696`), 177427744 Bytes,
  SHA-256 `2d147c44656a9df19e8426f56f1980d82a1268b376940316e2b2ce318aff17d8`; enthält v696, 69601 und alle vier Korrekturen.
- Tracker-Tests 1779 (1777 bestanden, 2 übersprungen, 0 Fehler).
- Öffentlicher Download bytegenau geprüft; Alpha-Kanal aktiv seit Web v2655 (09.12.2026). Kein Windows-Test.
