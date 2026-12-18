# Tracker-Desktop 1.7.23 – Warten, bis der Passagier sein Gedächtnis gesichert hat

18.12.2026 · Download in der Alpha-Web-App und `channel/desktop/alpha.yml`. Der reguläre Updater (`latest.yml`) bleibt
auf 1.7.22. Erscheint zusammen mit [Tracker v732 Alpha](Tracker-v732-Release.md).

## Änderungen

- **Wartezeit beim Beenden** (`lib/tracker-process.js`, `main.js`):
  - Hat der Tracker noch nicht gesicherte Notizen, enthält seine Antwort auf die Abmeldung `graceMs`.
  - Der Desktop wartet dann bis zu 25 s statt 4 s und zeigt „Gedächtnis wird gesichert …“.
  - Die Grenze für das Beenden der App liegt jetzt bei 28 s.
  - Ohne `graceMs` (Tracker vor v732) verhält er sich wie bisher.

## Feldtest

- Nach einem Gespräch den Tracker oder die App beenden. Das Fenster zeigt „Gedächtnis wird gesichert …“ und schließt, sobald der Tracker fertig ist.

## Tests

- `npm test` (Desktop) 204 bestanden, 3 übersprungen, mit neuem Fall in `tests/tracker-process.test.js`. Kein Windows-Test.
