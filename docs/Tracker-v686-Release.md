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

## Artefakt

- `VFR-Multitool-Tracker.exe` aus Commit `777fab5f7` (Tag `v686`), PE32+ x86-64, 177350163 Bytes,
  SHA-256 `e02ed23431335667c9c4bd854ae6d5f9f588b348635b67af86fd5a644a5a61c2`. Im Binary: Version v686,
  Asset-Revision 68601, neuer Hinweistext, `source=desktop`. Gebaut mit `--no-bytecode --public`.
- Tracker-Tests 1737 bestanden, 2 übersprungen (inkl. angepasster Hinweis-Test).
- Öffentlicher Download bytegenau geprüft, Alpha-Kanal aktiv (Web v2634). Im MSFS-EFB/Sim noch nicht geprüft.
