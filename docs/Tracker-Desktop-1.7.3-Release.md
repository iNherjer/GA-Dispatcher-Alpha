# Desktop 1.7.3 – Intercom-Menü, Mikrofon-Auswahl und Mikrofon-Test

- Intercom ist ein eigener Menüpunkt der großen Ansicht (nach „Stimmen & Warnungen“) und steht in der kompakten
  Ansicht direkt unter den Audio-Einstellungen (vor Musik und Funk-Pause).
- Mikrofon wählbar (gespeichert; fehlt es, Windows-Standardmikrofon mit Hinweis), „Mikrofone aktualisieren“ holt die
  Gerätenamen nach der Freigabe.
- Pegelbalken beim Sprechen mit der Intercom-Taste.
- „Mikrofon testen“: 4 s aufnehmen, vorspielen, Erkennung zeigen (ab Tracker v672, sonst „Update nötig“). Der Test
  stellt nie eine Frage an den Passagier.
- In allen Kanälen (der Desktop-Updater liest nur `latest.yml`).

## Im Feld prüfen

Windows-Mikrofonliste mit Headset, Test mit stummem Mikrofon, Wechsel des Mikrofons während das Intercom offen ist.

## Artefakt

- NSIS-Installer für Windows x64 aus Commit `4c0d4abde`, 100593851 Bytes,
  SHA-256 `be34f77ef2a7997ed05dda33e2119a1215046f97a4f4032cc651df7ff67c67c9`.
- Öffentlicher Download bytegenau geprüft (SHA-512 wie in `latest.yml`). Desktop-Tests 164/164.
  Oberfläche in der Vorschau (groß/kompakt) geprüft; Windows-Test steht aus.
- Rückfall: `latest.yml` und `alpha.yml` auf 1.7.2 setzen.
