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
