# Desktop 1.7.12 – Intercom: eigener Mikrofon-Pegel, Erkennungs-Testschalter im Menü

Nur die Windows-App, Tracker v685 bleibt (funktioniert auch mit älteren Trackern).

- **Befund (Testflug User 07.12.2026, Desktop 1.7.11):** Nach jedem Start waren die ersten Aufnahmen leise
  (−20/−17/−16 dBFS, zweimal „nichts erkannt“), danach regelte die Browser-Automatik bis an den Anschlag
  (0/−1 dBFS, verzerrt). Flash-Lite verschluckte Wörter („davor“ in „Sollen wir davor noch was essen?“).
- **Pegel:** Aufnahme ohne Browser-Automatik (`autoGainControl: false`). Neue Einstellung „Mikrofon-Pegel“:
  „Automatisch (empfohlen)“ bringt jede Aufnahme auf −3 dBFS (höchstens +26 dB), „Von Hand“ mit Regler
  −12…+24 dB. Spitzen werden weich begrenzt (`levelAudio` in `ui/pax-talk-capture.js`).
- **Mikrofontest** zeigt den Pegel: gut / sehr leise / zu laut / am Mikrofon übersteuert, mit dB-Wert;
  die vorgespielte Aufnahme ist schon gepegelt, so wie sie an den Tracker geht.
- **Erkennungs-Testschalter im Intercom-Menü:** „Spracherkennung (Test)“: „Nach Intercom-Modell“ oder
  „Immer Flash-Lite“, gilt ab dem nächsten Trackerstart. Die App setzt `VFR_MULTITOOL_PAX_STT_MODEL` beim
  Trackerstart immer selbst (auch leer) und überschreibt damit einen per `setx` gesetzten Wert. Hintergrund:
  `reg delete` meldet Windows die Änderung nicht, aus dem Startmenü gestartete Programme sahen bis zur
  nächsten Abmeldung den alten Wert (Testflug 07.12.: Schalter blieb trotz Löschen aktiv).
- Desktop-Log `INTERCOM SPEECH … level=auto|manual gainDb= rawPeakDb=` (nur Zahlen); das Tracker-Log
  `peakDb` zeigt den Pegel nach der Anpassung.

## Prüfen unter Windows

- Mikrofon testen: „Pegel: gut“, Aufnahme klingt gleichmäßig laut. Erste Frage nach dem Start wird erkannt,
  Tracker-Log `peakDb` um −3, Desktop-Log `rawPeakDb` zeigt den Rohpegel.
- „Spracherkennung (Test): Nach Intercom-Modell“ + „Qualität“, Tracker neu starten → `PAX_STT model=gemini-3-flash-preview`,
  kein `VOICE_STT_PIN` im Log.
