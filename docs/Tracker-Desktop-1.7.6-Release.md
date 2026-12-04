# Desktop 1.7.6 – Intercom-Warteschlange

Gehört zu Tracker v675.

- **Mehrmals drücken:** Ein Druck, während die vorige Frage noch erkannt wurde, ging bisher ohne Rückmeldung
  verloren. Jetzt nimmt die Intercom-Taste immer auf (mit Tastengeräusch); die Fragen laufen nacheinander
  zum Tracker (`ui/pax-talk-queue.js`). Höchstens eine wartet, eine neuere ersetzt sie. Status
  „Erkenne … (nächste Frage wartet)“.

## Prüfen unter Windows

- Zwei Fragen kurz hintereinander: beide hörbar aufgenommen, beide beantwortet.
