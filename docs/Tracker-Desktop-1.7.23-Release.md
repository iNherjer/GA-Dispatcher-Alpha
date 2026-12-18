# Tracker-Desktop 1.7.23 – Warten, bis der Passagier sein Gedächtnis gesichert hat

18.12.2026 · Download in der Alpha-Web-App, `channel/desktop/alpha.yml` und regulärer Updater (`latest.yml`,
am selben Tag auf Wunsch des Users für alle, vor dem Windows-Test). Erscheint zusammen mit [Tracker v732 Alpha](Tracker-v732-Release.md).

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

## Artefakt

- `VFR-Multitool-Tracker-Setup-1.7.23.exe` aus Commit `4231025e2` (Tag `tracker-desktop-v1.7.23`), 100612303 Bytes,
  SHA-512 `Q9cluMGDLyus3t+dXOb9INr4ocpOnswBC1bZZ4SuI9qXUA6wSa4VsyntliLRuAP0bcXkG6dK5w6rD2HmgwKPww==`,
  SHA-256 `29803fab86970dad73ecf71bca55d189130aa5335be8c7b9bef5bb2f8848769c`;
  Build-Prüfung „packed runtime dependencies verified count=16“.
- Öffentlicher Download bytegenau geprüft; `alpha.yml` und Download-Knopf der Web-App seit Web v2719.
  `latest.yml` ebenfalls auf 1.7.23 (User 18.12.2026). Rückfall: beide Kanaldateien auf 1.7.22. Kein Windows-Test.
