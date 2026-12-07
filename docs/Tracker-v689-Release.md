# Tracker v689 Alpha – Intercom: Stille geht nie an die Spracherkennung

Zusammen mit Desktop 1.7.15.

- **Befund (Testflug 07.12.2026, v688):** Ein totes Mikrofon lieferte reine Nullen; der Tracker schickte die Stille an
  Flash-Lite, das kurze Sätze erfand („Luftraum frei“), die Längenprüfung aus v687 griff bei kurzen Sätzen nicht,
  und der Pax antwortete darauf.
- **Stillesperre** (`tracker-pax-speech.js`): Aufnahme mit Spitze ≤ −90 dBFS (höchstens 1 Bit) → `audio_silent`,
  keine Erkennung, keine Frage; Log `PAX_SPEECH status=audio_silent … peakDb=-96`. Schützt auch ältere Desktops.
- Desktop 1.7.15 erkennt das tote Mikrofon schon vorher und öffnet es neu (`docs/Tracker-Desktop-1.7.15-Release.md`).
- EFB-Assets 68901 (nur Revision), Web v2640.

## Artefakt

- `VFR-Multitool-Tracker.exe` aus Commit `840dbb033` (Tag `v689`), 177385001 Bytes,
  SHA-256 `4a4008d0dc126c13008a48a20b4c52abc1529095d5d67cbd28ec058d296cb60c`; enthält v689, 68901, `SILENT_PEAK_DB`.
- Tracker-Tests 1748 bestanden (SAR-Test schwankt unter Last, einzeln 3× grün), Desktop-Tests 185.
- Öffentlicher Download bytegenau geprüft; Alpha-Kanal aktiv seit Web v2641 (07.12.2026). Kein Windows-Test.
