# Tracker v668 Alpha – Pax-Menue aus dem Tracker, Fragen passend zum Flugzustand

Der Tracker liefert EFB-Webassets mit Revision 66801. Der zugehoerige Web-Cache ist v2594.

## Pax-Menue (docs/Pax Conversation Plan.md, Etappe E1)

- Neuer Katalog `mission-pax-intent-core.js`: jede Pax-Frage traegt die Flugzustaende, in denen sie
  Sinn ergibt (Boarding, Rollen, unterwegs, Anflug <= 8 NM, gelandet, Abschied). Missionsbefehle
  (Fund, Brand, Uebungen) werden nie nach Zustand ausgeblendet.
- Vier neue Gespraechsfragen bei Missionen mit Passagier: „Wie lange noch?“ (Restzeit aus Entfernung
  und Geschwindigkeit), „Wie gefällt dir der Flug?“, „Was hast du am Ziel vor?“ (nicht bei POI),
  „Wie war der Flug?“ (nur gelandet).
- Der Tracker schickt `paxMenu` und `paxFlightState` im Mission-Control-Snapshot; das EFB baut die
  Knoepfe daraus. Neu im EFB: „Brandposition melden“ und „Anweisung wiederholen“.
- Web-App (v2594) zeigt im Tracker-Modus die neuen Fragen zusaetzlich.
- `mission-execution-core.js` und der generierte `mission-pax-query-core.js` sind unveraendert.

## Mitgeliefert

- EFB-Kopien von `map-layer-controls.js` und `profile.js` (Web-Stand vom 03.12.2026).

## Im Simulator pruefen

- Pax-Menue im EFB vor dem Start, beim Rollen, im Reiseflug, im Anflug und nach der Landung:
  passende Fragen, „Wie lange noch?“ verschwindet nach dem Aufsetzen.
- Brandwache: „Brandposition melden“; Training: „Anweisung wiederholen“.
- Antworten der neuen Fragen mit und ohne Voice-Schluessel (Rueckfalltext).
