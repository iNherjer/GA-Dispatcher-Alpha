# Tracker v691 Alpha – Intercom: Fragen ab dem Einsteigen, Hinschauen zuverlässig, Anliegen dosiert

- **Befunde (07.12.2026):**
  - Testflug v690 (Flash-Lite): Auf „Was ist da?“ sagte die Pax „keine Ahnung“. Ursache System, nicht Rolle:
    Die Hinschau-Regel stand am Ende des langen Missionsprompts, Lite übersah sie (Probe 13/18).
  - Fast jede Antwort endete mit Mützen/Weihnachtsmarkt: „ab und zu“ wirkt bei Einzelabrufen nicht, der Anlass
    steht dazu mehrfach im Missionskontext und im Gesprächsverlauf (Probe 3.8: 5–6/6, Lite 4/6).
  - Tester mit kostenlosem Gemini-Tarif: am Stand nach dem Einsteigen keine Antwort (freie Fragen waren erst ab
    dem Losrollen offen) und mehrfach „Spracherkennung fehlgeschlagen“ (Google überlastet: 503/429/Zeitüberschreitung).
- **Freie Fragen ab dem Einsteigen** (Phase `boarded`, vor dem Start; nicht beim Abschied). Kern-Ausnahme in
  `mission-execution-core.js` nur für die freie Frage, Pax-Intent-Kern `boardedTalkOpen`.
- **Hinschau-/Ausschau-Regel vorn** unter „ZUERST ENTSCHEIDEN“, direkt nach der Frage des Piloten; „Ausschau
  halten“ ausdrücklich keine Hinschau-Frage.
- **Anliegen im Code getaktet:** nur bei der 1., 4., 7. … freien Frage darf es anklingen, sonst klare Pause.
- **Ehrliche Erkennungsfehler:** `PAX_SPEECH … stt=busy|auth|network`, `free=closed` (freie Fragen gerade zu);
  Desktop 1.7.16 zeigt den passenden Hinweis.
- Echte Proben mit der fertigen Umsetzung (beide Modelle, Lite = kostenloser Tarif, 3.8 Flash = Standard):
  Hinschauen 18/18, Fehlauslöser 0/18, Ausschau-Aktion 3/3; Anliegen 1–2/6 (nur an den erlaubten Stellen);
  Fragen am Stand werden beantwortet, Hinschauen dort auch. Gleicher Prompt für beide Modelle.
- EFB-Assets 69101 (nur Revision), Web v2644.

## Prüfen im Flug

- Nach dem Einsteigen am Stand: „Na, alles bequem?“ → Antwort; Log ohne `free=closed`.
- „Was ist das für ein Dorf rechts?“ → `VOICE_PAX_DECISION`, eine Antwort mit Ortsnamen (auch mit Flash-Lite).
- Mehrere Fragen hintereinander: Anlass/Vorfreude nur ab und zu.
- Erkennung scheitert → Desktop nennt Überlastung/Schlüssel/Verbindung, Log `stt=…`.

## Artefakt

- `VFR-Multitool-Tracker.exe` aus Commit `aa6836c0d` (Tag `v691`), 177390664 Bytes,
  SHA-256 `451f1fc41dbb3b7a264b9ed8131298ca74dd29bbab6a637be06bfc97fe3e435a`; enthält v691, 69101,
  `boardedTalkOpen`, `transcriptionFailureReason`, `paxConcernTurn`.
- Tracker-Tests 1755 (1753 bestanden, 2 übersprungen, 0 Fehler).
- Öffentlicher Download bytegenau geprüft; Alpha-Kanal aktiv seit Web v2645 (07.12.2026). Kein Windows-Test.
