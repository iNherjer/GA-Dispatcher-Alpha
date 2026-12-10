# Tracker v697 Alpha – Schnee/Eis unter dem Flugzeug, Stimmenbibliothek mit Alter, EFB merkt sich Wetter (10.12.2026)

Fahrplan und Hintergrund: `docs/Pax Persona Roadmap.md` (Abschnitte „Wetter aus dem Sim“ und „Stimmen-Abwechslung“).

## Wetter: besseres Wissen, kein neues Gesprächsthema

- **Nur auf Nachfrage:** Der neue Fakt steht im Wetter-Knopf und im Intercom-Hintergrund, nie in spontanen Ansagen
  (Flug, Anflug, Abschied, POI, Bush, Schulung, Verkehrsmeldung).
- **Schnee/Eis/nass unter dem Flugzeug:** eigene SimVar-Abfragen (ids 236–239: `SURFACE INFO VALID`,
  `SURFACE CONDITION`, `SURFACE TYPE`, `ENV CLOUD DENSITY`), nur am Boden und nur positiv; „normal“ heißt nie
  „kein Schnee“.
- **Kein METAR für den Pax** (User-Entscheidung 10.12.2026): Die Prüfung, ob die echte Platzmeldung zum Sim-Wetter
  passt, brauchte zu viele Annahmen (Voreinstellung, Uhrzeit, Entfernung, Druck, Temperatur). Wetter-Menü und Karte
  zeigen das METAR unverändert.
- Die Diagnosezeile `SIM_WEATHER_METAR` meldet ohne Station in der Nähe `station=none` statt eines JSON-Fehlers.
- Log: `PAX_WEATHER_FACTS ground=0|1 chars=…`, `SIM_WEATHER … surfValid/surfCond/surfType/cloudDens`.

## Stimmen: Gemini-Stimmenbibliothek

- Katalog in `mission-boarding-voice-core.js` mit 78 deutschen und 262 englischen Stimmen (id, Geschlecht, Alter),
  ohne Werbe- und Theaterstimmen.
- Jede Person bekommt fest eine Stimme aus Identität, Geschlecht und Alter (± 10 Jahre, mindestens 5 zur Wahl). Web
  und Tracker wählen gleich, ohne gespeichertes Feld; die Wahl gilt die ganze Mission samt Rückflug.
- Alter: Alle Generatoren fragen `age` ab. Live-Probe am 10.12. mit 3 Flash Preview und 3.5 Flash-Lite: Charter,
  SAR, Privatausflug, Verein und Geo lieferten Zahlen. Die Prüfer übernehmen 14–95, nie fatal.
- Nur `gemini-3.8-flash-tts` kennt die Bibliotheksstimmen. 3.1/2.5 bekommen weiter die fünf Standardstimmen; ein
  Rückfall-Satz klingt deshalb anders.
- Kartierung und Schulung (fertige Clips) bleiben bei den Standardstimmen, damit Clip- und erzeugte Sätze gleich
  klingen.
- Nach dem Update bekommen bestehende Pax einmalig eine neue Stimme.
- Log: `VOICE_TTS_READY … voice=<id> age=<Jahre|-> kind=…`.

## EFB merkt sich Wetter- und Höhenband-Auswahl

- Ursache: Die Schalter (Höhenband: Wolken, Quelle, Stil, Isobaren, Windkomponenten, Zeitleiste, SIG-Wetter; Karte:
  Wetter, Windfahnen, Wolkenfelder, VFR-Index, alle METAR, Radar, Satellit samt Modus/Kopplung, Wetterquelle,
  VFR-Modell) lagen nur im `localStorage`, den die Sim-Webansicht beim Neustart verliert.
- Jetzt spiegelt der EFB-Host diese Schlüssel alle 2 s in den Tracker (`efbDisplay.ui.storage`, feste Liste
  `UI_STORAGE_KEYS` in `tracker-efb-display-settings.js`, Werte nur kurze Kennungen). Der Tracker schreibt sie beim
  Laden der EFB-Seite vor allen anderen Skripten zurück.
- Eine gespeicherte DWD-Quelle im Höhenband wird gleich beim Start bestätigt, nicht erst beim Öffnen der Karte.
- Nicht enthalten: Basiskarte und Overlays der Kartentisch-Einstellung (eigener Speicher mit Schriftgröße u. a.).

## Code-Durchsicht vor dem Release

Behoben:
- gemischte Stimmen in Clip-Missionen;
- Wetterfakten in der spontanen Verkehrsmeldung;
- Web-Rückflug mit anderer Stimme;
- Ersatz-Normalisierer ohne Alter;
- Rückfallmodell wechselte die Stimme.

Zur Stimme: Bei Bibliotheksstimmen gibt es keinen Wettlauf mehr mit einem Ersatzmodell. Ist 3.8 kurz überlastet
(429/5xx), versucht der Tracker es nach 2,5 s einmal mit derselben Stimme; erst danach spricht ein älteres Modell mit
Standardstimme.

Mit dem METAR entfallen: veraltete Entfernung, Preset-Name und deutsche Platzmeldung in englischen Missionen.

## Prüfen im Flug

- Schneebedeckter Platz: Schlagen `surfCond`/`surfType` überhaupt an?
- EFB: Wetter-/Höhenband-Schalter umstellen, Sim neu starten → Auswahl ist wieder da.
- Je Person überall dieselbe `voice` in `VOICE_TTS_READY` (Boarding, Ansagen, Intercom, Abschied, Rückflug).

## Artefakt

- Web v2656, EFB-Assets 69701.
- Tracker-Tests 1784 (1781 bestanden, 2 übersprungen; 1 bekannter Zeit-Wackler SAR-Integration, einzeln grün).
- `VFR-Multitool-Tracker.exe` aus Commit `651c32219` (Tag `v697`), 177452058 Bytes,
  SHA-256 `21ccd00ca63e3b6d6cb013eecc1b295a5e504bf0e3a7a972943beff18ad9ec87`; enthält v697, 69701, Speicherliste,
  Stimmen-Wiederholung und Schnee/Eis-Fakt, keine METAR-Pax-Logik.
- Öffentlicher Download bytegenau geprüft; Alpha-Kanal aktiv seit Web v2657 (10.12.2026). Kein Windows-Test.
