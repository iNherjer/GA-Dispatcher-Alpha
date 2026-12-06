# Tracker v682 Alpha – Intercom: schnelle Spracherkennung

Der Tracker liefert EFB-Webassets mit Revision 68201. Keine neue Desktop-App (1.7.6 bleibt; die
Desktop-Meldung zum Schweigen wartet weiter in der Release-Warteschlange). Keine Web-Aenderung.

- **Befund:** Mit einem Gratis-Gemini-Schluessel brauchte die Erkennung 88–135 s; der Desktop zeigte nur
  „wird erkannt“, gab nach 25 s auf, und die Antwort kam Minuten spaeter.
- **Schnelle Modellreihe:** Erkennung zuerst mit 3 Flash Preview ohne Nachdenken, dann 3.5 Flash-Lite,
  3.8 Flash nur als Rueckfall (eigener Test: 1,2–2 s statt ~4 s). Die Pax-Antwort bleibt bei 3.8 Flash.
- **Zeitlimit:** je Versuch 7 s, gesamt 20 s; danach meldet der Desktop „Spracherkennung fehlgeschlagen …“.
- **Kein spaetes Einreichen:** Ergebnis nach mehr als 23 s wird verworfen (`PAX_SPEECH status=transcription_failed late=1`).
- **Diagnose:** `PAX_STT model=… status=… ms=…` je Versuch, ohne Wortlaut.

## Im Simulator pruefen

- Pruefprotokoll Abschnitt J (`docs/Intercom Pruefprotokoll.md`), am besten mit dem Gratis-Schluessel des Testers.

## Artefakt

- [Tracker v682 Alpha](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v682) aus Commit `06a8611ef`.
  Windows-x64-EXE mit 177322398 Bytes, SHA-256 `456fb4b26a9f5de79ce11769775d8b60211d0e2e37771dfacd82cb0a27a23769`.
- Öffentlicher Download bytegenau geprüft. Aktivierung im Tracker-Alpha-Kanal. Tests: 1716 + 225 bestanden, 2 übersprungen.
