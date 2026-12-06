# Tracker v680 Alpha – Pax-Ausguck ohne Sichtfeld-Ansage

Der Tracker liefert EFB-Webassets mit Revision 68001. Keine neue Desktop-App (1.7.6 bleibt; die
Desktop-Meldung zum Schweigen wartet weiter in der Release-Warteschlange).

- **Luftraum beobachten:** Die Bestätigung des Pax nennt keinen Sitzplatz und keinen Blickbereich mehr
  („ich scanne von zwölf bis vier Uhr“). Er schaut generell; das Sichtfeld (voll etwa 11:30 bis 4 Uhr,
  10 bis 11:30 Uhr nur bedingt) bleibt rein intern in `tracker-pax-traffic-spotter-core.js` und
  bestimmt nur, was er entdecken kann. Geändert in der Antworttabelle des Trackers und im Prompt
  `mission-pax-intent-core.js` (Web v2622).
- Live-Probe mit sieben Rollen (gemini-3.8-flash): alle bestätigen in ihrer Rolle, keiner nennt eine
  Seite oder einen Uhrzeitbereich.

## Im Simulator prüfen

- „Luftraum beobachten“ antwortet ohne Richtungsangabe, die spätere Sichtung nennt die Uhrzeit.

## Artefakt
