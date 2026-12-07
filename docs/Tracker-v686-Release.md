# Tracker v686 Alpha – Passagier zweifelt klare Fragen nicht mehr an, Erkennungsschalter ohne Neustart

Zusammen mit Desktop 1.7.14 (siehe `docs/Tracker-Desktop-1.7.14-Release.md`).

- **Befund (Testflug 07.12.2026, Auswertung auf dem Testsystem):** „Wann sollten wir ungefähr da sein?“ wurde
  mit 34 Zeichen erkannt (genau die Satzlänge), trotzdem fragte der Passagier mit Flash-Lite zurück („Meinst du
  die Landebahn vor uns?“, „Na, wenn du meinst, dass wir jetzt da sind …“). Ursache: der Hinweis für gesprochene
  Fragen (v685) lud mit „ergibt er keinen Sinn, frag nach“ zum Anzweifeln ein.
- **Neuer Hinweis** (`mission-pax-intent-core.js`, `SPOKEN_HINT`): direkt auf das offensichtlich Gemeinte
  antworten, den Wortlaut nicht anzweifeln; nur bei völlig Unverständlichem kurz nachfragen.
- **Testschalter Erkennung live:** `POST /api/v1/voice/plan` nimmt optional `sttPin` ('lite' oder '') an;
  Router `setSttPin`, Log `VOICE_STT_PIN model=lite|auto source=desktop`. Die Umgebungsvariable beim Start bleibt.
  Der Tarif (Standard/Qualität) wirkte schon vorher sofort.
- EFB-Assets 68601 (nur Revision), Web v2633.
