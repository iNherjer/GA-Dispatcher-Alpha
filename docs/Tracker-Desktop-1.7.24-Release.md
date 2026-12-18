# Tracker-Desktop 1.7.24 – Intercom-Aufnahmen des ganzen Tages

18.12.2026 · Download in der Alpha-Web-App und `channel/desktop/alpha.yml`. Erscheint zusammen mit [Tracker v733 Alpha](Tracker-v733-Release.md).

## Änderungen

- **Aufnahmeordner** (`lib/pax-talk.js`): Gespeicherte Intercom-Aufnahmen (Hilfe & Diagnose) bleiben für den ganzen heutigen Tag erhalten, höchstens 300 Fragen. Von früheren Tagen bleiben die letzten 20. Bisher waren es feste 20 Fragen (60 Dateien), im Feldtest v732 fehlten deshalb die ersten Züge. Hinweistext in DE/EN angepasst.

## Tests

- `npm test` (Desktop) grün, neuer Fall in `tests/pax-talk.test.js`. Kein Windows-Test.
