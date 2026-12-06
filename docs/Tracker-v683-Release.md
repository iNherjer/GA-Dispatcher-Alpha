# Tracker v683 Alpha – Gemini-Tarif und Rückfall, der für den Flug bleibt

Der Tracker liefert EFB-Webassets mit Revision 68301. Dazu Desktop 1.7.7 (Tarifwahl, siehe
`docs/Tracker-Desktop-1.7.7-Release.md`). Keine Web-Änderung außer dem Desktop-Downloadlink.

- **Befund (Tester, Gratis-Schlüssel, v682):** Erkennung jetzt in 1–8 s, aber die Antworten kamen nach 12–45 s
  oder gar nicht: 3.8 Flash und 3 Flash Preview antworten im Gratis-Tarif mit 503 oder hängen
  (laut Erfahrungsberichten ~20 Anfragen/Tag für 3.x Flash, ~500/Tag für 3.5 Flash-Lite; Google nennt keine Zahlen).
- **Gemini-Tarif (Desktop):** `paid` (Intercom mit 3.8 Flash, Standard), `paid_lite` (Intercom mit Flash-Lite),
  `free` (Flash-Lite zuerst für Intercom, Menüantworten, Antworttabelle und Erkennung). Kommt mit dem Schlüssel
  beim Start und lässt sich live umstellen (`/api/v1/voice/plan`, Log `VOICE_GEMINI_PLAN plan=…`).
  Boarding und Geschichten behalten ihre Reihenfolge.
- **Rückfall bleibt:** Fällt ein Modell mit 429, 5xx oder Zeitüberschreitung aus, rückt es für den Rest der Sitzung
  (höchstens 6 h) ans Ende der Kette, für alle Textabrufe und die Erkennung
  (Log `VOICE_MODEL_FALLBACK model=… reason=… hold=session`). Kein langes Warten mehr bei jeder Frage.
- **Zeitlimit:** Intercom-/Menüantworten je Modell 10 s, Antworttabelle 25 s; danach das nächste Modell.
- **Diagnose:** `PAX_TEXT model=… status=… ms=…` je Versuch; fehlgeschlagene Hintergrundtexte als
  `VOICE_TEXT_ATTEMPT`. Nie Inhalte.
- Code: `tracker-gemini-model-router.js`, `tracker-voice-service.js`.

## Im Simulator prüfen

- Prüfprotokoll Abschnitt K (`docs/Intercom Pruefprotokoll.md`), am besten mit dem Gratis-Schlüssel des Testers.

## Artefakt

- [Tracker v683 Alpha](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v683) aus Commit `5481f9e59`.
  Windows-x64-EXE mit 177329786 Bytes, SHA-256 `79a012ba7de88e61e0b6d22c134af5d5690a5ca6ca1a8444f3774cc041eef599`.
- Öffentlicher Download bytegenau geprüft. Aktivierung im Tracker-Alpha-Kanal. Tests: 1721 + 225 bestanden, 2 übersprungen.
  Live gegen Gemini geprüft: bezahlt 3.8 Flash 1,4 s, kostenlos Flash-Lite 0,4 s (Antwort), Erkennung 1,8 s / 0,9 s.
