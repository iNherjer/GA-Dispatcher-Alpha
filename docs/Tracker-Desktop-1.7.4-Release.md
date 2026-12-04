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
