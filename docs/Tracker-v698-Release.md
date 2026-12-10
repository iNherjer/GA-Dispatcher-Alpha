# Tracker v698 Alpha – Pax merkt sich Dinge, Blick aufs Ladungsmanifest, Rollfeld-Diagnose (10.12.2026)

Hintergrund: `docs/Pax Persona Roadmap.md`, Abschnitte „Platz-Orientierung am Boden“, „Pax-Notizen“ und
„Pax weiß, welches Gepäck geladen ist“.

## Pax merkt sich etwas auf Zuruf (Aktion `remember`)

- Bittet der Pilot per Intercom, sich etwas zu merken (Frequenz, Zahl, Uhrzeit, Name, Hinweis), erkennt die KI das
  selbst. Der Pax bestätigt hörbar und wiederholt dabei Inhalt und Zusammenhang, damit Verhörer der
  Spracherkennung sofort auffallen.
- Frage und Bestätigung landen als Notiz in `pax-notes/pax-notes.json` im Tracker-Datenordner (höchstens 12, je
  Missionslauf). Damit überstehen sie einen Tracker-Neustart mitten im Flug.
- Gelöscht werden sie, wenn der Lauf endet; ein neuer Lauf beginnt leer.
- Bei jeder weiteren Intercom-Frage stehen sie unter „DEINE NOTIZEN“. Bei Widerspruch gilt die spätere.
- Die Notizen gehen nie ins Log, in die Cloud oder über das Relay. Das Log zeigt nur
  `PAX_NOTES add ok=… count=…` bzw. `PAX_NOTES cleared reason=mission_end`.

## Blick aufs Ladungsmanifest (Aktion `check_manifest`)

- Fragt der Pilot nach Ladung, Gepäck, Ausrüstung, Ladezustand, Gewicht oder Zustand, entscheidet die KI stumm
  nachzusehen. Wie beim Hinausschauen folgt dann genau eine gesprochene Antwort, diesmal mit der ganzen Liste.
- Auf der Liste steht auch die Bordausrüstung (Feuerlöscher, Bordbuch, Chocks), je mit
  Pflicht/optional/Bordausrüstung, Ladezustand (geladen, nicht geladen, ausgeladen, abgeworfen, verloren), Zustand
  und Gewicht in kg.
- Anlass: Im Feld am 10.12. kannte der Pax geladene optionale Messprotokolle nicht.
- Log: `PAX_MANIFEST items=… ok=…`.

Echte Probe am 10.12.2026 mit `gemini-3.5-flash-lite`, `gemini-3-flash-preview` und `gemini-3.8-flash`:
- Erkannt wurden Merken (3 Fälle), Manifest (4), Hinausschauen (1) und „keine Aktion“ (3), jeweils 11/11 je Modell.
- Abruf („Was war nochmal die Frequenz von Freiburg?“) und Manifest-Antwort waren bei allen dreien richtig.

## Platz-Orientierung am Boden, Stufe 1: nur Diagnose

- Der Umgebungsspeicher liest aus den z14-Kacheln zusätzlich die Ebene `aeroway` (Piste, Rollweg, Vorfeld).
  Das funktioniert weltweit.
- Am Boden in Pax-Missionen wird alle 2 s ausgewertet. Geschrieben wird bei jedem Wechsel:
  - `GROUND_SPOT kind=runway|taxiway|apron|none ref=… dist=… rwy=… tw=… apron=0|1 simRunway=0|1 gs=… tiles=…`
  - `GROUND_PICKUP <quelle>:<fahrzeugart> dist=… clock=… side=… at=…`. Die Quelle ist der Ankunftsplan oder
    eine aufgebaute Szene. Nur die Fahrzeugart wird geschrieben, nie Namen oder Koordinaten.
- Noch nichts davon geht in Pax-Texte. Der Abholpunkt kommt später erst nach der Landung am Ziel dazu.

## Code-Durchsicht

Behoben:
- Notizen wären am Missionsende nie gelöscht worden (die Prüfung saß hinter dem Abbruch ohne aktiven Lauf).
- Die Aktionsliste stand genau an der Grenze von 4; die Grenze ist jetzt 6.
- `GROUND_PICKUP` hätte beim Rollen das Log geflutet; jetzt in Stufen von 100 m bzw. 500 m.

Bekannt: Eine Notiz, die gleichzeitig mit einem Blick hinaus entschieden wird, geht verloren.

## Prüfen im Flug

- „Merk dir …“ → hörbare Bestätigung, `PAX_NOTES add ok=1`. Später danach fragen.
- „Haben wir … dabei?“ → `PAX_MANIFEST`, Antwort aus der Liste.
- Rollen: `GROUND_SPOT` gegen die echte Lage prüfen (Rollweg-Namen, `simRunway`). `GROUND_PICKUP` am Ziel.

## Artefakt

- Release-Commit `81789caad`, Tag `v698`, Web v2658 (Aktivierung v2659), EFB-Assets 69801.
- `VFR-Multitool-Tracker.exe`: 177478367 Bytes,
  SHA-256 `890c0b02856f2020448a124079165c85bb173a04095fdfcae1171cedd570617e`.
- Öffentlicher Download geprüft (Größe und SHA-256 identisch), danach Alpha-Kanal aktiviert.
- Tracker-Tests 1790 (1788 bestanden, 2 übersprungen, 0 Fehler). Im MSFS-EFB noch nicht geprüft.
