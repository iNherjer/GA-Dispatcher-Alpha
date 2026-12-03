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

## Tests

- Tracker-Gesamtlauf auf dem Code-Stand `97c5e0df9`: 1666 bestanden, 2 übersprungen, 0 Fehler.

## Artefakt

- [Tracker v669 Alpha](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v669)
  aus Commit `3763eb30c`. Windows-x64-EXE mit 177282650 Bytes.
- SHA-256 `e5c8980ac4e5c1671bdc3273293e48dc82ae90aa6766416036c724de4b00f14b`.
- Öffentlicher Download bytegenau geprüft. Aktivierung im Tracker-Alpha-Kanal.
