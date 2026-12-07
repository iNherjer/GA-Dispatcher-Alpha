# Tracker v685 Alpha – Intercom erkennt besser, Testschalter Flash-Lite

Der Tracker liefert EFB-Webassets mit Revision 68501. Dazu gehört Desktop 1.7.11
(Rauschen erst mit echtem Mikrofonton, `docs/Tracker-Desktop-1.7.11-Release.md`); beide funktionieren
auch mit der jeweils älteren Gegenseite.

- **Befund (Testflug User 07.12.2026):** Mit „Standard“ erkannte Flash-Lite mehrfach nur 2–7 Zeichen.
- **Wortliste für die Erkennung:** Pax-Name, Plätze, Zielname, Ladung, bis zu 3 Orte/Events und feste
  Fliegerwörter (`mission-pax-speech-core.transcriptionHints`). Bewusst keine ganzen Sätze: Damit erfand
  3 Flash Preview im Vergleich ganze Funksprüche. Mit Wortliste 0 von 80 erfunden, Wortfehler Flash-Lite
  3,2 % → 1,8 % (`analysis/intercom-model-compare-20261207/stt-vergleich.md`). OpenAI bekommt sie als `prompt`.
- **Sophie rechnet mit Verhörern:** Gesprochene freie Fragen tragen `spoken`; der Pax versteht sie aus dem
  Zusammenhang oder fragt kurz nach. Getippte Fragen im EFB unverändert.
- **Testschalter:** `VFR_MULTITOOL_PAX_STT_MODEL=lite` (Windows: `setx VFR_MULTITOOL_PAX_STT_MODEL lite`,
  Desktop-App ganz neu starten; entfernen mit `reg delete HKCU\Environment /v VFR_MULTITOOL_PAX_STT_MODEL /f`)
  → Erkennung immer zuerst mit Flash-Lite. Log beim Start `VOICE_STT_PIN model=lite source=env`.
- **Log ohne Inhalte:** `PAX_SPEECH … audioMs leadMs peakDb micWaitMs cold`.
- Code: `tracker-voice-service.js`, `tracker-gemini-model-router.js`, `tracker-pax-speech.js`,
  `tracker-efb-http-server.js`, `mission-authority-core.js`, `tracker-mission-execution-adapter.js`,
  `mission-pax-speech-core.js`, `mission-pax-intent-core.js`.

## Im Simulator prüfen

- Intercom mit „Standard“, dann mit Schalter und „Qualität“: `PAX_STT model=…` zeigt das Erkennungsmodell,
  `PAX_SPEECH … chars=` sollte zur Satzlänge passen; `cold=1` nur bei der ersten Frage nach Start/Pause.
