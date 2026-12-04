# Desktop 1.7.4 – Schalter mit „?“ schalten wieder

- Fehlerbehebung: Ein Klick auf die Schalter „Tracker automatisch starten“ und „Minimiert im Tray starten“
  (und jede andere Schalterzeile mit „?“) öffnete nur die Hilfe, statt umzuschalten; auch die Hover-Hervorhebung
  lag auf dem „?“. Ursache: Der „?“-Knopf steckt im `<label>` vor dem Schalter und wurde als erstes
  beschriftbares Element zum Ziel des Labels. `buildTips` bindet das Label jetzt per `for` an seinen Schalter.
  Betraf große und kompakte Ansicht (dort ist das „?“ nur ausgeblendet).
- Regressionstest in `tests/view.test.js`.
- In allen Kanälen (der Desktop-Updater liest nur `latest.yml`).

## Im Feld prüfen

Startverhalten-Schalter in großer und kompakter Ansicht umschalten; „?“ zeigt weiterhin die Erklärung.

## Artefakt

- NSIS-Installer für Windows x64 aus Commit `bfef5c6ee`, 100374570 Bytes,
  SHA-256 `a94dfb8a41257ba49a0560a27100af963423ac2e48a08c7af39c98cf858a82e6`.
- Öffentlicher Download bytegenau geprüft (SHA-512 wie in `latest.yml`). Desktop-Tests 165 bestanden, 3 übersprungen.
  Schalter in der Electron-Vorschau (groß/kompakt) per echtem Mausklick geprüft; Windows-Test steht aus.
- Rückfall: `latest.yml` und `alpha.yml` auf 1.7.3 setzen.
