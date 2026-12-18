# Tracker-Desktop 1.7.24 – Intercom-Aufnahmen des ganzen Tages

18.12.2026 · Download in der Alpha-Web-App und `channel/desktop/alpha.yml`. Erscheint zusammen mit [Tracker v733 Alpha](Tracker-v733-Release.md).

## Änderungen

- **Aufnahmeordner** (`lib/pax-talk.js`): Gespeicherte Intercom-Aufnahmen (Hilfe & Diagnose) bleiben für den ganzen heutigen Tag erhalten, höchstens 300 Fragen. Von früheren Tagen bleiben die letzten 20. Bisher waren es feste 20 Fragen (60 Dateien), im Feldtest v732 fehlten deshalb die ersten Züge. Hinweistext in DE/EN angepasst.

## Tests

- `npm test` (Desktop) grün, neuer Fall in `tests/pax-talk.test.js`. Kein Windows-Test.

## Artefakt

- `VFR-Multitool-Tracker-Setup-1.7.24.exe` aus Commit `d9609b816` (Tag `tracker-desktop-v1.7.24`), 100612703 Bytes,
  SHA-512 `ggTYznvHFaugUZ8v0s/mBhLyrZK+3etAppTGDQtBkayxyLMMFwri3oqg5ybhb/CZjXFpi19JN5sapJBDKhTSnA==`,
  SHA-256 `04359890062f6f9e073bb1bbe4534c43d776660ecb612a921e3258dd6f8ddfa7`;
  Build-Prüfung „packed runtime dependencies verified count=16“.
- Öffentlicher Download bytegenau geprüft; `alpha.yml` und Download-Knopf der Web-App seit Web v2723.
  Seit 18.12.2026 auch in `latest.yml` (regulärer Updater, für alle, User-OK; erscheint mit Tracker v734). Kein Windows-Test.
