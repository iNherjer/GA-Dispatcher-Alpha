# Desktop 1.7.6 – Intercom-Warteschlange

Gehört zu Tracker v675.

- **Mehrmals drücken:** Ein Druck, während die vorige Frage noch erkannt wurde, ging bisher ohne Rückmeldung
  verloren. Jetzt nimmt die Intercom-Taste immer auf (mit Tastengeräusch); die Fragen laufen nacheinander
  zum Tracker (`ui/pax-talk-queue.js`). Höchstens eine wartet, eine neuere ersetzt sie. Status
  „Erkenne … (nächste Frage wartet)“.

## Prüfen unter Windows

- Zwei Fragen kurz hintereinander: beide hörbar aufgenommen, beide beantwortet.

## Artefakt

- NSIS-Installer für Windows x64 aus Commit `067afb569`, 100596632 Bytes,
  SHA-256 `28ab4f585ed5fcc3fa72b6c1de12fd572da97fba9ffe8ef1e446ebdc6d7dc847`.
- Öffentlicher Download bytegenau geprüft; über `latest.yml` für alle. Desktop-Tests 169 bestanden.
  Oberfläche per Electron-Ladeprobe geprüft (kein Windows-Test). Rückfall: `latest.yml`/`alpha.yml` auf 1.7.5.
