# Desktop 1.7.13 – Intercom-Aufnahmen zur Fehlersuche speichern

Nur Windows-App, kein neuer Tracker nötig.

- **Wozu:** Wenn die Erkennung Wörter verschluckt (Testflug 07.12.2026: „davor“), lässt sich mit der echten
  Aufnahme unterscheiden, ob das Mikrofon/der Pegel oder das Erkennungsmodell schuld ist.
- **Schalter in Hilfe & Diagnose:** „Intercom-Aufnahmen speichern“, **Standard aus**. Eingeschaltet legt die App je
  Intercom-Frage (und je Mikrofontest, Name mit `-test`) zwei WAV-Dateien im Datenordner unter
  `intercom-aufnahmen` ab:
  - `intercom-<Zeit>-roh.wav`: so, wie das Mikrofon geliefert hat (ungepegelt, volle Abtastrate, mit Vorlauf),
  - `intercom-<Zeit>-gesendet.wav`: gepegelt und auf 16 kHz, genau das, was an die Erkennung ging.
- **Nur die letzten 20 Fragen** bleiben liegen, ältere löscht die App selbst. Nichts davon geht ins Netz oder ins
  Log; das Desktop-Log vermerkt nur `INTERCOM RECORDING saved files=…`.
- Knopf **„Aufnahmen-Ordner“** öffnet den Ordner (legt ihn bei Bedarf an).
- Code: `lib/pax-talk.js` (`savePaxRecording`, Prüfung RIFF/WAVE, Aufräumen), `main.js`
  (`pax-talk:save-recording` speichert nur bei eingeschaltetem Schalter, `pax-talk:open-recordings`),
  `ui/pax-talk.js` (`keepRecording`).

## Prüfen unter Windows

- Schalter an, eine Intercom-Frage stellen → im Ordner zwei Dateien; beide abspielen.
- Schalter aus → keine neuen Dateien.

## Artefakt

- NSIS-Installer für Windows x64 aus Commit `fac3bdb05` (Tag `tracker-desktop-v1.7.13`), 100602621 Bytes,
  SHA-256 `c89d62a8a055c69577cb4eb0a77796f2856e456685351b663f7cf84af854b157`.
- Gebaut mit kopiertem `node_modules`; Build-Log `packed runtime dependencies verified count=16`, im `app.asar`
  16 Module und Version 1.7.13. Desktop-Tests 182 bestanden, 3 übersprungen.
- Öffentlicher Download bytegenau geprüft; über `latest.yml` und `alpha.yml` für alle, Download-Knopf auf der
  Webseite (Web v2632). Kein Windows-Test. Rückfall: `latest.yml`/`alpha.yml` auf 1.7.12.
