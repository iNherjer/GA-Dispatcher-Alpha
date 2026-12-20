# Tracker v737 Alpha – Missionsabschluss und PAX-Antworten

20.12.2026 · Web v2731/v2732 · EFB-Webassets 73701 · [Desktop 1.7.25](Tracker-Desktop-1.7.25-Release.md)

- Beim Wechsel zur Weltkarte können Bodenwerte ausfallen. Bei der Sim-Trennung nutzt der Tracker den vor der Pause bestätigten Stillstand am Ziel für den automatischen Abschluss. Bodenaktionen bleiben während der Pause gesperrt. Erneutes Rollen über 2 kt, Abheben oder Slew verwerfen den Nachweis. Offene Entladung oder Kontrolle verhindern den Abschluss. Bereits unterbrochene Flüge bleiben unverändert.
- Für vorbereitete Menüantworten fordert der Tracker bei Gemini ein JSON-Schema und bei OpenAI den JSON-Modus an. Bei unbrauchbaren Antworten bleibt die Live-Anfrage verfügbar.

## Feldtest

Am Ziel parken, Entladung und Kontrolle abschließen, zur Weltkarte wechseln und den Simulator beenden. Im Flugbuch genau einen abgeschlossenen Lauf prüfen. Bei wiederhergestelltem Stillstand steht im Log `MISSION_SIM_END_CLOSE status=restored_stop`. Für die Antworttabelle auf `PAX_ANSWER_TABLE` mit `status=ready` achten.

## Verifikation

- 2.453 Tests bestanden, zwei übersprungen. Die EXE enthält v737, EFB-Webassets 73701 und beide Tracker-Korrekturen. Der Test mit Gemini und im MSFS-EFB steht aus.
- Release-Commit `a378b0d3f`. Öffentlicher Download bytegenau geprüft.
- `VFR-Multitool-Tracker.exe` · 201258122 Bytes · SHA-256 `fa8ab90237216593f34f2b205a438fc1b29b45bd85ea607851567ed199d9d4c7`
