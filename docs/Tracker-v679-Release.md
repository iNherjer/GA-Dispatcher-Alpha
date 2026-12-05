# Tracker v679 Alpha – Pax-Stimme mit Gemini 3.8 Flash TTS

Der Tracker liefert EFB-Webassets mit Revision 67901. Keine neue Desktop-App (1.7.6 bleibt; die
Desktop-Meldung zum Schweigen wartet weiter in der Release-Warteschlange).

- **Stimme:** Im TTS-Modus „Auto“ sprechen jetzt auch Einsteigen, Geschichten, Wetter und Anflug mit
  `gemini-3.8-flash-tts` wie das Intercom; `gemini-3.1-flash-tts-preview` und `gemini-2.5-flash-preview-tts`
  bleiben Rückfall. Grund: gleiche gute Stimme, weniger Kosten (0,225 statt 0,5 ct pro 10 s Audio, ab
  1.1.2027 0,45 ct). Das Web setzt die Reihenfolge seit v2620 für neu erzeugte Missionen; der Tracker nutzt
  sie jetzt auch, wenn ein Auftrag keine Modelle mitbringt.
- **EFB:** Hinweistext zum Fast Mode nennt 3.8 zuerst und 3.1 als Ersatzmodell.

## Im Simulator prüfen

- Im Log `VOICE_TTS_READY … model=gemini-3.8-flash-tts` auch bei Einsteigen, Wetter-Geschichte und Anflug.
- Klang der langen Geschichten vergleichbar mit dem Intercom.

## Artefakt

- Wird nach dem Build ergänzt.
