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

- (folgt nach Build)
