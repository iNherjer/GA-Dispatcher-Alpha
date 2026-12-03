# Tracker v669 Alpha – Pax-Antworttabelle

Der Tracker liefert EFB-Webassets mit Revision 66901. Der zugehörige Web-Cache ist v2596.

## Pax-Antworttabelle (docs/Pax Conversation Plan.md, Etappe E2)

- Beim ersten Sprachauftrag eines Missionslaufs (Boarding, POI oder Flug) lässt der Tracker einmal kurze
  Antworten in der Rolle des Passagiers für die Gesprächsfragen schreiben („Wie lange noch?“, „Wie gefällt
  dir der Flug?“, „Was hast du am Ziel vor?“, „Wie war der Flug?“), je zwei Varianten.
- Beim Knopfdruck wird die vorbereitete Antwort ohne Text-Abruf vertont; „Wie lange noch?“ setzt die
  echte Restzeit und das Ziel ein. Ohne Tabelle (kein Schlüssel, Fehler, noch nicht fertig) wie v668.
- Englische Missionen: die deutsche Antwort wird vor dem Sprechen übersetzt.
- Log: `PAX_ANSWER_TABLE run=… status=ready|failed intents=… model=… ms=…`, `PAX_ANSWER_TABLE_USED run=… intent=…`.

## Im Simulator prüfen

- Log-Zeile `PAX_ANSWER_TABLE … status=ready` kurz nach dem Boarding.
- Antwortzeit und Rollentreue der vier Gesprächsfragen, Restzeit bei „Wie lange noch?“.
- Englische Mission: Antwort auf Englisch.
