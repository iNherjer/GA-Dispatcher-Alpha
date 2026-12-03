# Tracker v671 Alpha – Intercom: Pax-Fragen per Sprache, Fragen zur Landschaft

Der Tracker liefert EFB-Webassets mit Revision 67101. Der zugehörige Web-Cache ist v2604.
Das Pax-Kommunikationssystem heißt in der Oberfläche jetzt **Intercom** (User-Entscheidung 2026-12-03).

## Intercom (docs/Pax Conversation Plan.md, E4)

- Neuer lokaler Endpunkt `POST /api/v1/pax/speech` (nur mit Desktop-Token, max. 640 KB WAV).
- Der Tracker transkribiert mit dem Stimmen-Schlüssel des Piloten (Gemini Audio-Eingabe bzw. OpenAI
  `gpt-4o-mini-transcribe`/`whisper-1`) in der Sprache der Mission.
- Zuordnung (`mission-pax-speech-core.js`): kurze, klare Fragen auf die Menü-Fragen (nur wenn gerade angeboten),
  Landschaftsfragen und alles andere als freie Frage. Missionsbefehle nie per Sprache.
- Log ohne Inhalt: `PAX_SPEECH status= intent= by= chars= ms=`.
- Braucht die Desktop-App 1.7.2 (Intercom-Taste und Aufnahme).

## Fragen zur Landschaft (E3b)

- Freie Frage mit Richtung (links/rechts/vorne/hinten/unter uns, „auf 3 Uhr“ sucht 2–4 Uhr) und Landschaftswort
  holt Kartentreffer per Overpass (8 km, unter uns 1,8 km, Orte 5 km, über einem See zählt der See) auf den Lagezettel.
- Einziger Treffer seiner Art = eindeutig, sonst bleibt der Pax grob; ohne Treffer grobe Lage (0,1°, Kurs) und eine
  hörbar unsichere Vermutung. Log `PAX_LANDSCAPE dir= kinds= status= hits= ms=`.

## Oberfläche

- EFB: der runde PAX-Knopf heißt jetzt „ICS“ (Intercom System), Hinweis „Intercom“. Web: Knopf-Hinweis „Intercom“.

## Im Simulator prüfen

- Intercom-Taste in der Desktop-App anlernen, Fragen sprechen (Menü-Frage, freie Frage, Landschaftsfrage).
- Joystick-Button als Intercom-Taste, Windows-Mikrofonfreigabe.
- Landschaftsfragen über Autobahn/See/Stadt, Trefferzahl im Log.

## Artefakt

- [Tracker v671 Alpha](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v671)
  aus Commit `6433118a7`. Windows-x64-EXE mit 177326659 Bytes.
- SHA-256 `3b39a9b6a644cf2d746239a61ea72ebc46cd7c7648a24e67f55df0eb3b50ada8`.
- Öffentlicher Download bytegenau geprüft. Aktivierung im Tracker-Alpha-Kanal.
- Tests: Tracker-Gesamtlauf 1686 bestanden, 2 übersprungen; 1 bekannter SAR-V2-Wackler, einzeln grün.
