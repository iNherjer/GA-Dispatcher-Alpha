# Desktop 1.7.14 – Intercom-Mikrofon ohne Echo-/Rauschunterdrückung, immer bereit, erkannter Text zur Aufnahme

Windows-App; der Erkennungsschalter ohne Neustart braucht Tracker v686, sonst gilt er wie bisher ab Trackerstart.

- **Befund (Testflug 07.12.2026, 11 Fragen + 4 Tests, Auswertung der Aufnahmen auf dem Testsystem):**
  - Q1/Q2: Rohaufnahme mit langen Blöcken exakt 0 (bis 957 ms), Spitze −56/−33 dB – das Mikrofon lieferte während
    des Funkrauschens praktisch nichts. „Test 123, kannst du mich hören?“ (31 Zeichen) kam als 20/24/28 Zeichen an:
    der Satzanfang fehlte. Verdacht: Echo-/Rauschunterdrückung des Browsers.
  - Q5: erste Frage nach Neustart, Kaltstart 2,3 s, Satzanfang fehlte genau um diese Zeit.
- **Echo- und Rauschunterdrückung aus** (`ui/pax-talk.js`, `getStream`): Intercom läuft übers Headset, Gemini
  kommt mit Grundrauschen zurecht. Automatische Pegelung des Browsers bleibt aus (seit 1.7.12).
- **Mikrofon bereit, solange Intercom an ist und der Tracker läuft:** kein Kaltstart mehr bei der ersten Frage.
  Windows zeigt dann dauerhaft das Mikrofon-Symbol. Aufgenommen und verschickt wird nur bei gedrückter Taste;
  der 300-ms-Vorlauf bleibt im Arbeitsspeicher. Tracker aus oder Intercom aus → Mikrofon zu (nach 10 min bzw. sofort).
- **Erkannter Text zur Aufnahme:** Bei eingeschaltetem „Intercom-Aufnahmen speichern“ zusätzlich
  `intercom-<Zeit>-erkannt.txt` (bzw. „(nichts erkannt: …)“), wird mit den WAVs aufgeräumt. Nie im Log.
- **„Spracherkennung (Test)“ wirkt sofort** (ab Tracker v686).

## Prüfen unter Windows

- App starten, Tracker läuft, Intercom an → Mikrofon-Symbol in Windows sofort da.
- Erste Frage „Test 1 2 3, kannst du mich hören?“ direkt nach dem Rauschen → vollständig in `-erkannt.txt`.
- Rohaufnahme ohne Blöcke exakt 0 (Auswertung über die Testsystem-Sitzung).

## Artefakt

- NSIS-Installer für Windows x64 aus Commit `777fab5f7` (Tag `tracker-desktop-v1.7.14`), 100603763 Bytes,
  SHA-256 `9d40535278299be5392fd132bd4f8e6518c2af990a329c94dd574deda4fb9871`.
- Gebaut mit kopiertem `node_modules`; Build-Log `packed runtime dependencies verified count=16`, im `app.asar`
  16 Module und Version 1.7.14. Desktop-Tests 184 bestanden, 3 übersprungen.
- Öffentlicher Download bytegenau geprüft; über `latest.yml` und `alpha.yml` für alle, Download-Knopf auf der
  Webseite (Web v2634). Kein Windows-Test. Rückfall: `latest.yml`/`alpha.yml` auf 1.7.13.
