# Tracker v758 Alpha – OpenAI entfernt

27.12.2026 · Web v2763 · EFB-Webassets 75801 · [Desktop 1.7.28](Tracker-Desktop-1.7.28-Release.md) · EFB-Paket (0.4.28) unverändert

## Änderungen gegenüber v757

- **Nur noch Gemini:** Texte, Stimmen und Spracherkennung laufen ausschließlich über Gemini. Mit Gemini, ohne Schlüssel und mit „KI aus“ bleibt der Ablauf wie bisher.
- **Alter OpenAI-Schlüssel:** Er wird nicht mehr benutzt und nie an Google geschickt. Bis ein Gemini-Schlüssel eingetragen ist, läuft alles wie ohne Schlüssel. Tracker, Desktop-App und Web-App weisen darauf hin.
- **Web-App:** Der alte Schlüssel lässt sich mit „OpenAI-Schlüssel löschen“ aus dem Browser entfernen. Anbieterwahl und OpenAI-Felder sind weg, die Hilfetexte zu Stimmen und „Fast Mode“ sind berichtigt.
- Ältere Profile, Aufträge und Aufgaben mit OpenAI-Angaben bleiben lesbar. Einzelheiten im Umbauplan §26.19.

## Feldtest

- Mission mit Gemini fliegen, frei fragen und eine Frequenz in den Standby stellen: alles wie bisher.
- Je einen Auftrag mit und ohne KI erzeugen: beide kommen wie gewohnt.

## Verifikation

- Unter Windows und im Simulator noch nicht geprüft, echte Gemini-Abrufe ebenfalls nicht.
- Tracker-Tests: 3001 bestanden, 2 übersprungen, 0 rot. Übrige Tests ohne neue Fehler gegenüber v757.
- Probeflug mit `--lang`: 45 von 45.
- Release-Commit `08817bcdb`. Öffentlicher Download bytegenau geprüft. Web v2764 schaltet den Alpha-Kanal um.
- `VFR-Multitool-Tracker.exe` · 201620246 Bytes · SHA-256 `c929e33cacf7775f410341d82a277654f7cc851232268d936b0c9b0f9c71908d`
