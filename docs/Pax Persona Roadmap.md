# Pax-Persona-Fahrplan (Stand 08.12.2026)

Ziel: Jeder Passagier bringt seine eigene Stimmung und seinen eigenen Ton mit – in jeder Antwort, nicht nur im
Intercom. Grundsätze (User): positiv beschreiben statt verbieten, echte Fakten statt ausgedachter Bilder,
keine Sätze, die sich widersprechen; Fachentscheidungen in die Kerne, keine Verbotslisten gegen Symptome.

Ausgangslage: Seit Tracker v694 folgen freie Fragen und Pax-Knöpfe der Stimmung aus der Missionserstellung
(Persönlichkeit, STIL, SPRACH-PERSONA, DRINGLICHKEIT in `passenger-voice.js`). Lagesatz „Jetzt“ seit v692.

## Schritt 1 – Feldtest der Rollen (User, läuft)

- Mehrere Missionsarten fliegen und mit dem Intercom fragen: Privatausflug, Verein, Technik/Inspektion, Fracht,
  Medizin, Charter, Bush, POI (Foto/SAR/Brand).
- Notieren: Passt der Ton zur Rolle? Wiederholungen? Erfundene Details? Klingt jemand gleich wie ein anderer?
- Logs bleiben auf dem Testsystem; Auswertung über die Debug-Sitzung (nur lesen, `VOICE_TEXT kind=direct`).

## Schritt 2 – Bestandsaufnahme aller Pax-Prompts (nur lesen)

Jede Stelle mit festem Ton auflisten, je mit Datei/Zeile und betroffenen Missionsarten:
- Spontane Ansagen aus `passenger-voice.js` (Begrüßung, Start, Anflug, Landung, Abschied, Rückflug):
  Pflichtsätze wie „bleib positiv“ / „Positiv bleiben“.
- SPRACH-PERSONA je Domain/Profil (`_personaSpeechSignature`): z. B. Privatausflug fest „kleine Vorfreude“.
- Generierter Knopf-Kern `mission-pax-query-core.js` (Wohlbefinden/Ladung/Wetter) – Quelle ist
  `passenger-voice.js` + `tools/generate-mission-pax-query-core.mjs`.
- Rückfallsätze ohne KI (allgemein freundlich).
- Tracker-eigene Prompts (Verkehrsmeldung, Hinausschauen) auf Stimmungsbezug prüfen.
Ergebnis: Liste mit Vorschlag je Stelle → User-Freigabe (zentrale Datenverarbeitung, alle Missionsarten).

## Schritt 3 – Stimmung als eigenes, positives Feld bei der Missionserstellung (Vorschlag)

- Prüfen, ob ein ausdrückliches Feld „Grundstimmung“ (z. B. vorfreudig, gelassen, sachlich, angespannt, genervt,
  besorgt) aus Story, Rolle und Dringlichkeit abgeleitet werden soll, statt sie nur aus der Persönlichkeit zu lesen.
- Positiv formuliert in den Missionskontext: „Deine Grundstimmung heute: … weil …“ (mit Anlass aus der Story).
- Domain-Vorgaben wie „kleine Vorfreude“ durch „Stimmung passend zum Anlass“ ersetzen, wo sie Rollen überdecken.
- Profile/Seeds schärfen, wenn eine Rolle in Schritt 1 unscharf klingt (Ursache vor Regel).

## Schritt 4 – System auf die übrigen Prompts übertragen

- Lagesatz „Jetzt“ (Phase, Ort, Bewegung, Motor) auch in spontane Ansagen, wo er fehlt.
- Feste „positiv“-Vorgaben durch Stimmungsbezug ersetzen; Sicherheitsregeln (kein Humor bei Warnungen) bleiben.
- Rückfallsätze je Grundstimmung (wenige Varianten), damit auch ohne KI kein Bruch im Ton entsteht.

## Schritt 5 – Prüfen und ausrollen

- Echte Proben je Rolle und Phase auf beiden Modellen (Flash-Lite = kostenloser Tarif, 3.8 Flash = Standard),
  gleicher Prompt für beide; Probetexte dem User zeigen, bevor ausgerollt wird.
- Web- und Tracker-Teil getrennt ausrollen, Release nur nach User-OK.

## Zusatz – Wetterantworten ohne vollständige Daten (Fund 08.12.2026, nach dem Limit-Reset prüfen)

- **Stand 09.12.2026 (gebaut, Release offen):** Wetter-Button bekommt immer alle belegten Sim-Werte
  (`weatherContext`), die auffällige Zeile nur zusätzlich („Auffaellig: …“); Rückfallsätze aus den Werten
  (`_spokenWeatherFallback`), „gut/ruhig“ nur, wenn Wind ≤ 10 kt, keine Böen, Sicht ≥ 8 km, kein Niederschlag,
  nicht in Wolken. Test in `tracker-mission-pax-query.test.js`. Achtung: `mission-pax-query-core.js` weicht schon seit
  a9c223443 vom Generator ab, direkt pflegen, den Generator nicht ohne `--check` laufen lassen (er überschreibt).
- Böen: MSFS liefert keine Böen-SimVar; der Tracker leitet Böen/Turbulenz in der Luft aus der Bewegung ab
  (v674). Am Boden bleiben Böen unbekannt (`SIM_WEATHER gust=?`), der Pax nennt dann keine. Wolkendecke/Untergrenze
  gibt es aus SimConnect nicht, nur „in Wolken“. METAR des nächsten Platzes als Zusatz probiert und am
  10.12.2026 verworfen (siehe „Wetter aus dem Sim“).

- Meldung (Dot, Code-Test): Die Pax-Wetterantwort klingt teils beruhigend, obwohl die Daten das nicht hergeben:
  - 1 km Sicht am Boden → „Das Wetter sieht ganz ordentlich aus“;
  - 18 kt Wind mit Böen bis 30 kt → „Ruhige Luft“;
  - nur ein Temperaturwert → ebenfalls beruhigend.
  - Ganz ohne Wetterdaten sagt die Pax korrekt, dass sie es nicht beurteilen kann.
- Stelle: `mission-pax-query-core.js` (`paxWeatherReactionReport`, ca. Z. 145–164). Die zitierten Sätze sind die
  Rückfallsätze ohne KI. `wx` (`weatherReactionLine`) ist dort leer, `liveWeather` aber gesetzt, dann folgt pauschal
  „ordentlich“/„ruhige Luft“. Die Datei ist generiert, die Quelle ist `passenger-voice.js` +
  `tools/generate-mission-pax-query-core.mjs`.
- Prüfen:
  1. Warum liefert `weatherReactionLine` bei Böen 30 kt / Sicht 1 km nichts (Schwellen, Feldnamen)?
  2. Neigt auch der KI-Prompt bei Teildaten zum Beschönigen? (Echte Probe beider Modelle.)
  3. Fallen die Pax-Wetterzeile der freien Frage und die Zusatzdaten (`weatherPool`) genauso aus?
- Lösungsrichtung (Dot, passt zu den Grundsätzen): erst die bekannten Wetterfakten nennen (nur belegte Werte,
  Fehlendes bleibt unbekannt), dann den Ton an Rolle und Stimmung anpassen. Rückfallsätze aus den Fakten bauen
  statt pauschal „ruhig“.
- Automatischer Test mit den drei Fällen plus „keine Daten“, ohne MSFS-Flug.

## Zusatz – Intercom ab dem echten Einsteigen (User 08.12.2026)

- **Stand 09.12.2026 (gebaut, Release offen):** freie Frage offen in `boarding`, sobald
  `boardingSceneConfirmed && boardingVoiceComplete` (Kern `mission-execution-core.js` + `boardedTalkOpen`),
  weiterhin nur vor dem Start und nicht während der Begrüßung. Test „intercom (v691)“ angepasst.

- Befund (Feldtest v694): Sprechen mit dem Pax ging erst nach dem kompletten Missionsstart, nicht ab dem Einsteigen.
- Ursache (Code gelesen, noch nicht im Log bestätigt): v691 öffnet freie Fragen in Phase `boarded`
  (`boardedTalkOpen`). Diese Phase gibt es aber erst, wenn alles startbereit ist (`applyStartReadiness`:
  Beladung bestätigt, Dispatch unterschrieben, Einstiegsszene bestätigt, Begrüßung fertig). Sitzt der Pax schon
  im Flugzeug, solange Beladung oder Unterschrift noch offen sind, bleibt die Phase `boarding`, und die Frage ist zu.
- Vorschlag: Freigabe am tatsächlichen Einsteigen festmachen, also nach `BOARDING_SCENE_CONFIRMED` und fertiger
  Begrüßung (`flags.boardingSceneConfirmed && flags.boardingVoiceComplete`). Dann unterbricht keine Frage die
  Begrüßung. Kern-Ausnahme in `mission-execution-core.js` und `boardedTalkOpen` entsprechend anpassen, Jetzt-Satz
  für „eingestiegen, Beladung/Unterschrift läuft noch“ prüfen. Vorher im Log bestätigen (Phase/Subphase zum
  Zeitpunkt `free=closed`).

## Zusatz – Pax weiß, welches Gepäck geladen ist (für den späteren Einbau, User 08.12.2026)

- **Feldbefund 10.12.2026:** Optionale „Messprotokolle“ waren geladen, der Pax kannte sie trotzdem nicht und verwies
  auf eine digitale Dokumentation. Die Pflichtladung samt Gewicht kannte er. Die Ursache ist ohne Log noch offen. Im
  Code stehen geladene optionale Stücke im Ladungspaket, Bordausrüstung (`persistentEquipment`: Feuerlöscher,
  Bordbuch, Chocks) bewusst nicht, und Gewichte gibt es nur im `cargoText`.
- **Wunsch des Users 10.12.2026:** Der Pax darf bei Bedarf einen Blick auf das Ladungsmanifest werfen und vorlesen,
  was auf der Liste steht. Dazu gehört auch die Bordausrüstung, je Stück mit Pflicht/optional, Ladezustand,
  Zustand und Gewicht.

- Der Pax soll wissen, welche Gepäck-/Ladungsstücke geladen sind und welche nicht (z. B. „Hast du meinen Rucksack?“).
- Heute: Die Zusatzdaten der freien Frage (`cargoPool` in `mission-pax-data-pools-core.js`) nennen schon den
  Zustand je Gegenstand und fehlende Pflichtstücke (`missingRequired`: Status nicht loaded/unloaded/dropped),
  aber nur außerhalb von POI und nur als Hintergrund.
- Zu prüfen: Lade-Status je Stück ausdrücklich nennen (geladen / noch nicht geladen / ausgeladen), auch vor dem
  Start (zusammen mit dem Intercom ab Einsteigen), positiv und nur belegte Werte; Bezug zum Manifest
  (`mission-cargo-core.js`, Erfolg über den Cargo-Kern, nicht als UI-Sonderfall).

## Zusatz – Textabbrüche mitten im Satz (Testerbefund 08.12.2026, Gemini kostenlos)

- **Stand 09.12.2026 (gebaut, Release offen):** Tester-Log 08.12.: kein Abbruch, `text=` war nur die 300er-Logkappe
  (chars=314, Audio passte zur Textlänge). Härtung trotzdem: alle Text- und Audioteile der Gemini-Antwort werden
  zusammengesetzt (früher nur der erste), `finishReason` ≠ STOP wird geloggt (`VOICE_TEXT … finish=… trimmedFrom=…`,
  `VOICE_TTS_READY … parts=… finish=…`) und der Text auf den letzten ganzen Satz gekürzt; lange Log-Texte zeigen
  Anfang und Ende. Web (`passenger-voice.js`) liest weiter nur den ersten Teil (Missions-Laufzeit dort Legacy).

- Befund: Der Tracker las den ersten Teil vor, dann hörte der Text mitten im Satz auf. Zu klären: Haben wir
  selbst gekürzt, oder hat Gemini unvollständig geliefert?
- Erste Sichtung im Code (`tracker-voice-service.js`):
  - Es wird kein `maxOutputTokens` gesetzt.
  - `finishReason` der Gemini-Antwort wird weder ausgewertet noch geloggt. Eine Antwort mit `MAX_TOKENS`,
    `SAFETY` oder `OTHER` (bei Flash-Lite kann Denkzeit das Budget aufbrauchen) wäre heute nicht erkennbar.
  - `VOICE_TEXT` loggt `chars=` (volle Länge) und höchstens 300 Zeichen `text=`. Ein Log-Text, der nach 300 Zeichen
    endet, ist also kein Beweis für einen Abbruch, `chars=` aber schon.
- Prüfen:
  1. Tester-Log: `VOICE_TEXT chars=` gegen den letzten Satz (endet er ohne Satzzeichen?), Modell/Tarif, Zeitpunkt.
  2. Eigene Kürzungen im Weg Text → Sprache: `splitPaxActions` (Aktionszeile abtrennen), Längenkappungen,
     Satz-/Abschnittsteilung für die Sprachausgabe (TTS-Teilstücke), Abbruch der Wiedergabe durch die
     nächste Ansage oder Funk-Pause.
  3. Gemini: `finishReason` und Token-Zahlen (`usageMetadata`) loggen (ohne Inhalt); bei unvollständigem Ende
     (kein Satzschluss, `MAX_TOKENS`) einmal neu anfragen oder auf den letzten vollständigen Satz kürzen.
  4. Prüfen, ob die TTS-Antwort (Audio) selbst kürzer ist als der Text (Audio-Dauer gegen Textlänge loggen).
- Test: Gemini-Antwort mit `finishReason: MAX_TOKENS` und abgeschnittenem Text simulieren → kein halber Satz
  wird gesprochen.

## Wetter aus dem Sim: Schnee/Eis unter dem Flugzeug (gebaut 09./10.12.2026, Release v697 offen)

- Neues Feld `weatherFacts` (Text, max. 200 Zeichen) aus `ga-tracker-client/tracker-pax-weather-facts.js`, nur dort,
  wo der Pilot fragt (User 09.12.2026: Wetter soll kein Dauerthema an unpassenden Stellen werden): Wetter-Knopf
  (`mission-pax-query-core.js` → `weatherContext(fd, { withFacts: true })` in `mission-farewell-voice-core.js`) und
  „Wetter jetzt“ in der LAGE der freien Intercom-Frage (`mission-pax-intent-core.js`, Hintergrund wie bisher).
  Spontane Ansagen (Flug, Anflug, Abschied, POI, Bush, Schulung) bleiben unverändert. Durchgereicht über
  `latestTelemetry` (Adapter + Authority-Kern).
- **Schnee/Eis:** MSFS hat keine Schneedecken-Variable. Neu in eigenen Abfragen (ids 236–239, Hauptpaket
  unberührt): `SURFACE INFO VALID`, `SURFACE CONDITION` (1 nass, 2 vereist, 3 Schnee), `SURFACE TYPE` (8 Schnee,
  9 Eis), `ENV CLOUD DENSITY` (nur Log). Nur am Boden und nur eine positive Meldung („Boden unter dem Flugzeug:
  Schnee“); „normal“ wird nie zu „kein Schnee“, weil Tester berichten, dass der Wert bei Schnee oft „normal“ bleibt.
- **Kein METAR für den Pax** (User-Entscheidung 10.12.2026): Gebaut war eine Platzmeldung mit Wolken/Böen, die nur
  galt, wenn das METAR zum Sim-Wetter passt (Luftdruck ± 2,5 hPa, Voreinstellung, Sim-Uhrzeit, ≤ 60 NM, ≤ 90 min,
  ersatzweise Temperatur/Wind). Die Code-Durchsicht fand dort drei von vier Wetterfehlern (veraltete Entfernung,
  lokalisierter Preset-Name, deutsch in englischen Missionen); jeder Sonderfall hätte falsche Wolken erzeugt, der
  Nutzen ist klein (der Pax sieht die Wolken im Sim). Deshalb ganz herausgenommen, samt Sim-Uhrzeit-Abfragen. Das
  METAR im Wetter-Menü und auf der Karte bleibt. Erhalten: `SIM_WEATHER_METAR` meldet ohne Station `station=none`
  statt `error=Unexpected end of JSON input` (AviationWeather antwortet dann leer).
- Log: `PAX_WEATHER_FACTS ground=0|1 chars=…` bei jeder
  Änderung; `SIM_WEATHER` zeigt zusätzlich `surfValid/surfCond/surfType/cloudDens`.
- Test: `ga-tracker-client/tracker-pax-weather-facts.test.js`.
- Offen: Feldtest, ob `SURFACE CONDITION`/`SURFACE TYPE` bei Schnee im Sim überhaupt anschlagen.

## Stimmen-Abwechslung: Gemini-Stimmenbibliothek (Schritt 1 gebaut 10.12.2026, Release offen)

- Heute nutzen wir 5 der 30 Gemini-Standardstimmen (Mann: Charon, Puck; Frau: Kore, Leda, Aoede;
  `mission-boarding-voice-core.js` `GEMINI_VOICES`, `passenger-voice.js` `_PAX_TTS_VOICE_POOL`).
- Google bietet eine Stimmenbibliothek (`GET /v1beta/voices`): 2150 Stimmen, davon 89 deutsch (87 de-DE, 2 de-CH;
  40 Frauen, 47 Männer, 2 neutral; Alter laut Beschreibung 22–65), 334 en-US/GB. Jede Stimme hat id, Geschlecht,
  Tonlage und eine Personenbeschreibung (Alter, Beruf, Ton).
- Probe: Die ids (z. B. `de-de-storyteller-4`) funktionieren direkt als `prebuiltVoiceConfig.voiceName` mit
  `gemini-3.8-flash-tts`, ohne Codeänderung am Abruf. Hörprobe: `analysis/gemini-voice-library-probe-20261209/`
  (lokal, nicht committen).
- User 09.12.2026: Stimmen gefallen; katalogisieren und passend zur Rolle wählen, Auswahl soll sich durch die ganze
  Mission ziehen. Vorschlag (Freigabe offen): Katalog (id, Geschlecht, Altersgruppe, Charakter) als Datei; der Code
  wählt einmal bei der Missionserstellung aus Geschlecht + Rolle (+ Alter, falls die KI es liefert) und speichert
  `voiceName` an der Person; Boarding, Ansagen, Intercom, Abschied und Rückflug nutzen nur diese. Keine 89 Einträge
  in die Erstellungsprompts (Tokens, Tempo, schlanke Prompts). Englisch mit en-Stimmen. Achtung: Ein größerer Pool ändert die Stimme bestehender Pax (Hash über den
  Pool), auch beim Rückflug (`voiceIdentity`); bisherige Zuordnung dort festhalten.
- User 10.12.2026: Alter von der KI mitgeben lassen; darauf achten, dass nicht immer dieselben 10 Stimmen kommen;
  semantische Rollenprüfung ist bei den freien KI-Rollen ein Schwachpunkt. Entwurf:
  - Auswahl nur über harte Merkmale: Sprache, Geschlecht, Altersgruppe (jung < 30, mittel 30–49, älter ≥ 50).
    Keine Rollen-/Berufsdeutung. Verteilung deutsch: Frauen jung 9 / mittel 27 / älter 4, Männer jung 8 /
    mittel 25 / älter 14.
  - Altersgruppe zu klein (Frauen älter: 4) → Nachbargruppe dazunehmen.
  - Innerhalb der Gruppe gleichmäßig streuen: lokaler Verlauf der zuletzt vergebenen Stimmen, die am längsten
    unbenutzte zuerst; zwei Pax einer Mission nie dieselbe Stimme.
  - Optional ausschließen, was nicht passt (Kinder-/Werbestimmen o. ä.), einmalig beim Katalogbau.
- **Gebaut 10.12.2026, Schritt 1 (User-OK „so umsetzen“):**
  - Katalog eingebettet in `mission-boarding-voice-core.js` (`VOICE_LIBRARY`): 78 de-DE- und 262 en-US/GB-Stimmen
    (`id|Geschlecht|Alter`), ohne Werbe-/Theaterstimmen und ohne de-CH.
  - `libraryVoice(speaker, language)`: Die Stimme ergibt sich fest aus Identität (Name|Rolle|Profil|Domäne bzw.
    `voiceIdentity` beim Rückflug) und Geschlecht, mit Alter, sobald es geliefert wird (± 10 Jahre, mindestens
    5 Kandidaten). Kein gespeichertes Feld: Web und Tracker wählen dieselbe, die ganze Mission lang.
  - Gleichmäßige Streuung statt Verlauf: Ein Verlauf der zuletzt genutzten Stimmen bräuchte einen gemeinsamen
    Speicher zwischen Web und Tracker. Der Hash verteilt gleichmäßig (Test: 400 Personen → nahezu alle Stimmen
    genutzt).
  - Nur `gemini-3.8-flash-tts` kennt die Bibliotheksstimmen. 3.1/2.5 antworten mit 400 („No matching speaker
    voice“, Probe 10.12.2026) und bekommen weiter Charon/Puck/Kore/Leda/Aoede; `voiceCandidates(…, {model,
    language})` filtert das.
  - Angeschlossen: Tracker `tracker-voice-service.js` (Modell + Sprache) und Web `passenger-voice.js`.
  - Folge: Laufende Missionen und bestehende Pax bekommen nach dem Update eine neue Stimme. Ein Rückflug, dessen
    Hinflug noch auf dem alten Stand lief, ebenfalls.
- **Schritt 2 gebaut 10.12.2026: Alter von der KI.**
  - Alle Personen-Schemata fragen `age` (Alter in Jahren als Zahl) ab: Ideen-Kerne Charter, Sightseeing, Verein,
    Tiertransport, Zerbrechliche Fracht, Krankentransport, APT-News; Briefings Bio, Geo, Infra, News, Mapping,
    Fire, Chain, Wissen, POI-Foto, SAR; Privatausflug (v6 + alt); die drei Schemata in `app.js`.
  - Die Prüfer übernehmen nur ganze Zahlen von 14 bis 95. Ein fehlendes oder ungültiges Alter verwirft die Idee
    nie, die Person bekommt dann keins.
  - Weitergabe: Wo Personen gespreizt werden, reist das Alter von selbst mit. Ergänzt in `_speakerSnapshotForActivePax`,
    `_lastSpokenSpeaker` (`passenger-voice.js`), Folgemission (`mission-followup.js`), Rückflug
    (`mission-private-return-core.js`: Alter des Hinflugs, damit die Stimme gleich bleibt), Privatausflug (`app.js`),
    `normalizeVoiceOutcome`.
  - Die Stimmenwahl normalisiert auf beiden Seiten mit `normalizeSpeaker`; ungültige Werte fallen dort überall
    gleich weg.
  - Log: `VOICE_TTS_READY … voice=<id> age=<Jahre|-> kind=…`. Im Feldtest prüfen, dass eine Person auf allen Wegen
    (Boarding, Ansagen, Intercom, Abschied) dieselbe `voice` hat.
  - Tests: `mission-boarding-voice-core.test.js`, `tools/mission-private-return.test.cjs` (Rückflug = Hinflug-Stimme),
    `tools/mission-sar-briefing.test.cjs` (Alter übernommen/verworfen).
- Bekannt: Bei Auslastung von 3.8 Flash TTS (Gratisschlüssel ~8 Abrufe/min) weicht der Tracker auf 3.1/2.5 aus.
  Dieser eine Satz kommt dann mit einer der alten fünf Stimmen.


## Platz-Orientierung am Boden: Standort und Abholpunkt (Plan 10.12.2026, Stufe 1 Diagnose)

Ziel (User 10.12.2026):
- Der Pax weiß am Boden, wo wir sind: „rollt mit 15 kn auf Rollweg A“, „steht auf dem Vorfeld“, „steht auf
  Piste 25“. Das kommt dynamisch in den Lagesatz „Jetzt“.
- Der Pax weiß, wo der Abholpunkt liegt, und kann die Richtung beschreiben, wenn der Pilot fragt: etwa
  „links vorne, am Vorfeld, gut 300 m“. Es gibt keinen festen Satz im Prompt.
- Ausdrücklich keine Wegfindung über die Rollwege. Das ist Sache der Rollkontrolle und würde Widersprüche erzeugen.

Datenlage, Kachelprobe an 22 Plätzen weltweit am 10.12.2026 (OpenFreeMap z14, Ebene `aeroway`):
- **Pisten:** meist eine Mittellinie mit `ref` („07/25“), selten eine Fläche. Die Breite ist unbekannt.
- **Rollwege:** Linien. Mit `ref` benannt sind 35–100 % der Länge (große Plätze 85–90 %, kleine oft 35–50 %).
  Grasplätze (EDPJ, EDTQ) haben kaum Rollwege.
- **Kreuzungen:** An 4–36 % der Rollweg-Punkte liegt ein anderer benannter Rollweg näher als 20 m.
- **Vorfelder:** Flächen, selten mit Namen.
- **Gebäude:** ohne Art. Hangars sind nicht erkennbar.
- **Abdeckung:** weltweit gut (USA, Kanada, Alaska, Australien, Neuseeland, Südafrika, Brasilien, Thailand,
  Frankreich, Japan).
- Offen ist, wie weit die Sim-Szenerie von den OSM-Daten abweicht. Das klärt nur der Flug.

Abholpunkte:
- Am Start sind sie nur relativ zum Flugzeug geplant. Eine Weltposition gibt es erst beim Aufbau der Szene
  (`scenes` in `tracker.js`).
- Am Ziel hat die Ankunftsszene (`scene.arrival`) Anker-Koordinaten aus dem Missionsstart. Beim Aufbau kann der
  Tracker sie noch umsetzen.
- Die Fahrzeugart steht in `role`/`kind`. Labels können Namen enthalten und kommen deshalb nie ins Log.

Stufen:
1. **Diagnose (nur Log):**
   - Am Boden in Pax-Missionen schreibt der Tracker bei jedem Wechsel `GROUND_SPOT`: Struktur, Name, Abstände,
     Fahrt und SimVar `onRunway` als Gegenprobe.
   - Außerdem `GROUND_PICKUP`: Abholpunkt mit Entfernung und Uhrzeit-Richtung zum Flugzeug, nur Fahrzeugart.
2. **Auswertung nach 1–2 Testflügen:** Passen Struktur und Name zur Sim? Welche Abstandsgrenzen gelten (Piste,
   Rollweg)? Wie oft kommt „unbekannt“?
3. **Erst dann in den Pax-Text:**
   - Struktur und Name in den Lagesatz „Jetzt“.
   - Den Abholpunkt als Hintergrund (Richtung, Entfernung, Struktur) nur im Intercom, positiv und nur aus belegten
     Werten. Er gilt erst nach der Landung am Ziel, vorher wäre es seltsam (User 10.12.2026).
   - Für unbenannte Rollwege nur „auf einem Rollweg“, nichts erfinden.

## Ladung und Befinden auch bei POI-Missionen mit Passagier (Log-Auswertung 10.12.2026)

- Ursache des Feldbefunds „Messprotokolle unbekannt“: Die Mission war eine POI-Inspektion. Die Datenblöcke ließen
  POI-Missionen ganz aus; die Regel kam aus der Knopfauswahl des Web-Menüs von v417.
- Seit v699 gilt: Mit Passagier gibt es Ladung und Befinden auch bei POI.
  Geheimes bleibt in den versteckten Ausgangsfeldern, die diese Blöcke nicht lesen.
- Am Boden vor dem Abflug darf der Pax die Flugzeit schätzen (User 10.12.2026).

## Pax-Notizen und gezielte Blicke in unsere Daten (User 10.12.2026, Stufe 1 in v698)

- **Merken auf Zuruf:** gebaut in v698 (Aktion `remember`, Datei je Missionslauf, gilt während des Flugs mit
  Zusammenhang, siehe `docs/Tracker-v698-Release.md`).
- **Gezielter Blick:** nach dem Muster von Hinausschauen und Luftraum-Beobachtung. Erst die stumme Entscheidung der
  KI, dann eine Antwort mit den Daten. So bleibt jede normale Frage schlank.
  1. Ladungsmanifest samt Bordausrüstung: gebaut in v698 (`check_manifest`).
  2. Funk-Liste aus dem Radio-Menü: live in v699 (`check_radio`). Weg A (User 10.12.2026): Das EFB baut die Liste
     selbst und schickt sie dem Tracker. Ohne EFB gibt es keine Funk-Liste.
  3. Missionsstatus: live in v699 (`check_mission_status`), aus derselben Ansicht wie das Missionsmenü im EFB.
- Wegpunkt-Lage (immer im Intercom, nicht in spontanen Ansagen): live in v699, siehe `docs/Tracker-v699-Release.md`.
- Merken über mehrere Flüge hinweg wäre ein eigener Schritt; bisher gelten die Notizen nur für einen Lauf.

## Offen / später (Pax-Liste)

- Taxiway-Orientierung (aeroway, siehe „Platz-Orientierung am Boden“), Kacheln statt Overpass, Pax-Ausrufe am Boden, Wetter aus SimVars
  (Schneebedeckung, Niederschlagsart; Niederschlagsart seit v692 in der Wetterzeile).

### Stand 09.12.2026: Übertrag auf alle Voices + Befinden
- Missionskontext (Web, passenger-voice.js) hat eine STIMMUNG-Zeile: Stimmung aus Rolle, Persönlichkeit, Auftrag und Dringlichkeit darf in jeder Ansage hörbar sein, fair zum Piloten. Feste „Vorfreude“ in `_personaSpeechSignature` ersetzt durch eigene Stimmung zum Plan/Anlass.
- Anflug: statt „bleib positiv“ → „so wie es zu deiner Stimmung passt; dem Piloten machst du daraus keinen Vorwurf“. Abschied: statt „schließ positiv ab“ → „Dein Fazit gilt dem Flug und fällt fair aus; deine Stimmung zum Auftrag darf mitklingen“ (Web, farewell-core, Tracker-Anflug, POI-Kern neu erzeugt).
- Befinden aus mission-comfort-core (`mood`) nur an zwei Stellen pro Flug: Anflug und Abschied (`paxIntentCore.withComfort`, kurzer Halbsatz); nicht bei Fluglehrer-Profil, Debug-Slew oder fehlender Bewertung. Intercom: nur noch als „Wenn er nach deinem Befinden fragt: …“ – Probe: alte Lagezeile „Dein Befinden bisher“ (seit v694) brachte den Magen bei schlechtem Befinden in 4–5 von 10 Antworten ungefragt, Umformulieren half nicht; Wenn-gefragt-Zeile 0 von 10, Antwort auf Nachfrage ehrlich. Ansagen unterwegs bewusst ohne Befinden. Echte Übelkeit meldet weiter die Distress-Ansage (<50/<30 %).
- Proben (echter Abruf, Techniker + Privatausflug, ruhig/unruhig): unruhiger Flug hörbar („flau im Magen“, „Gerüttle“), Rolle bleibt, Dank an Piloten bleibt. Proben liefen auf 3 Flash Preview; Flash-Lite/3.8 separat noch offen.

### Idee 09.12.2026: Übelkeit hörbar im Ton (noch nicht gebaut)
- Ziel: Man hört dem Pax an, wie es ihm geht, ohne dass er es sagt. Nur Ton-Regieanweisung an die TTS (wie heute schon `TTS_STYLE` queasy/sick in tracker-mission-distress-voice-core.js), Text unverändert.
- Stufen auf neuem, steigendem Übelkeitswert: ab 30 % leicht angeschlagen, ab 50 % deutlich, ab 80 % elend (User-Entscheidung 1).
- Eigener Übelkeitswert getrennt von der Flugbewertung (Debrief/Logbuch bleibt 100 minus Strafpunkte, verheilt nicht). Belastung baut sich ab (mittlere Belastung nach ca. 15 min fast weg), neue Manöver erhöhen wieder. Übelkeits-Ansagen hängen künftig an diesem Wert und dürfen nach Erholung erneut kommen (User-Entscheidung 2).
- Empfindlichkeit (Anstieg) aus den Pax-Werten der Mission (gTolerance/bankTolerance usw.) (User-Entscheidung 3).
- Grenzen: feste Clips/Cues nicht; Abschied wird beim Aufsetzen vorbereitet (Zustand beim Aufsetzen); vorhandene Rollen-Sprechstile (Sightseeing/Verein) zusammenführen statt ersetzen.
- Hörprobe: analysis/pax-nausea-voice-probe-20261209/ (lokal, 3.8 Flash TTS, Kore/Charon, Clip länger je Stufe: 6,3/8,1/9,5/11,4 s).
- Probe Textfärbung (09.12.2026, Intercom Sophie, 10 Fragen ×2): dauerhafte Stimmungszeile „gedämpfter als sonst“ → Pax begründet sie und nennt den Magen in 3–7 von 10 Antworten ungefragt, Euphorie sinkt kaum (≈4,5 → 3 von 10). Einmalige, im Code getaktete Erlaubnis („Dir ist gerade etwas flau geworden: ein kurzer Nebensatz darf das andeuten“) → Andeutung genau dort, sonst 0–1 ungefragt. Folgerung: keine dauerhafte Stimmungsverschiebung im Prompt; Zustand trägt die Stimme, Text bekommt nur getaktete Andeutungen (z. B. beim Erreichen einer Stufe) und ggf. kürzere Antworten per Code; TTS-Stil „tapfer, bemüht“ verbindet frohe Worte mit angeschlagener Stimme. Stufe „wütend“ nicht: höchstens kurz angebunden, Pilot bleibt fair behandelt.
- Erholung (User 09.12.2026): Stufenwechsel nach unten bekommt ebenfalls einmal eine kurze Andeutung („langsam geht's wieder“); die Wenn-gefragt-Zeile nennt dann auch die Richtung (z. B. „deutlich angeschlagen, wird langsam besser“). Nicht häufiger als die Andeutung beim Anstieg.
- Gedächtnis Intercom heute: gespeichert höchstens 4 Wechsel, im Prompt die letzten 3, nur jünger als 30 min (TALK_MAX_AGE_MS); spontane Ansagen sehen das Intercom nicht (eigene Verläufe nur Verein/private_return, 12 Texte). Idee: ganzer Flug, aber nur letzte 3 wörtlich + ältere Pilotenfragen als kurze Themenliste (ohne eigene Pax-Antworten, damit er seine Formulierungen nicht kopiert). Noch nicht geprüft.
- Probe Erholung (09.12.2026, 3 Läufe × 10 Fragen): Stufenwechsel nach unten mit einmaliger Erlaubnis → Andeutung genau dort („Mir geht es vom Magen her auch langsam wieder besser, jetzt wo wir so ruhig dahingleiten“), auf „Wie geht es dir jetzt?“ ehrlich mit Richtung, sonst 0/8 ungefragt. Trägt.
- Probe Gedächtnis (09.12.2026, 15 Fragen × 2, 3 Flash Preview): heute (letzte 3 wörtlich) / ganzer Flug wörtlich / letzte 3 + ältere Pilotenfragen als Liste. Wiederholte Wendungen und „freu“ bei allen gleich (0–1 Wendungen, 5–7/15), Antwortzeit gleich (2,4–3,0 s). Prompt Ø 5600 / 6600 / 5770 Zeichen (ganz wächst ~640 Zeichen pro Wechsel). Rückfrage „Was hatte ich dich vorhin zum See gefragt?“: heute bestreitet der Pax in beiden Läufen die Frage („gar nichts gefragt“), ganz und Themenliste erinnern richtig. Empfehlung: Themenliste über den ganzen Flug (ohne 30-min-Grenze für die Liste), letzte 3 wörtlich. Flash-Lite noch nicht geprüft.
- Gegenprobe Flash-Lite (09.12.2026, Tarif „free“, alle Abrufe nachweislich gemini-3.5-flash-lite, Ø 1,0 s): Vorherige Proben ohne Tarif liefen auf 3 Flash Preview. 
  - Gedächtnis (je 4 Läufe): See-Rückfrage heute 0/4 (bestreitet), Themenliste 3/4, ganzer Flug 4/4; eigenes Lieblingslied konsistent heute 0/2, Themenliste 1/2, ganzer Flug 2/2; Antwortzeit überall 1,0 s, Wiederholungen nicht häufiger. Auf Lite gewinnt der wörtliche Verlauf → Empfehlung geändert: ganzer Flug wörtlich bis ca. 12 Wechsel, ältere nur als Fragenliste, 30-min-Grenze weg.
  - Befinden: Lite erwähnt „es wackelt“ schon ohne Befindenszeile und ohne Turbulenz in 2/10 Antworten (deutet Wind 14 kt als Schaukeln, eigener Befund); mit Wenn-gefragt-Zeile 3/10. Zeile kostet also ~1/10, tragbar. Erholungsprobe auf Lite: Andeutung beim Wechsel klappt, zusätzlich meist eine Erwähnung in der ersten Antwort nach dem Schlechtwerden.
  - 3.8 Flash (Tarif „paid“, nachweislich gemini-3.8-flash, Ø 2,5 s): Themenliste See 2/2, Lieblingslied 2/2 konsistent; ganzer Flug ebenso 2/2, 2/2. 3.8 kommt mit der kurzen Fassung aus.
  - User-Vorschlag 09.12.2026: Gedächtnis an den Intercom-Schalter koppeln (Qualität/3.8 → letzte 3 + Fragenliste, Standard/Kostenlos mit Flash-Lite → bis 12 Wechsel wörtlich). Ersparnis bei langen Flügen bis ~1.500 Token pro Frage. Achtung Rückfall: fällt 3.8 aus und Lite springt ein, hätte Lite die kurze Fassung → besser nach dem tatsächlich antwortenden Modell wählen (Voice-Service bekommt beide Fassungen, nimmt je Versuch die passende).

### Gebaut 09.12.2026 (Tracker v695 Alpha)
- **Gedächtnis je Modell:** `state.voice.paxConversation` hält bis 24 Wechsel, Altersgrenze 4 h statt 30 min (Vortag fällt weiter raus). Der Prompt trägt die lange Fassung (12 wörtlich, ältere als Fragenliste, ältere wörtliche Zeilen mit `(frueher)` markiert); `paxIntentCore.compactTalk()` macht daraus je Versuch im Voice-Service für alle Modelle außer Flash-Lite die kurze Fassung (3 wörtlich + Fragenliste). Rückfall 3.8 → Lite bekommt so automatisch die lange Fassung.
- **Übelkeitswert** `ga-tracker-client/tracker-pax-nausea-core.js`: Anstieg aus denselben Ereignissen wie die Flugbewertung (ohne Ladungsrisiko) plus andauernde Turbulenz > 30 % in der Luft; Abklingen τ = 5 min (mittlere Belastung nach ~15 min weg); Empfindlichkeit aus gTolerance/bankTolerance der Mission (niedrig 1,35 / mittel 1 / hoch 0,75, über `getExecutionComfortContext().paxTolerance`). Stufen leicht 30 / deutlich 50 / elend 80, Hysterese 8. Liegt in `observations.comfort.nausea` (Runtime-Checkpoint). Log `PAX_NAUSEA stage=… value=… episode=…`.
- **Ton:** Voice-Service setzt bei `nauseaStage` ohne eigene Regie die Stufen-Regie („tapfer“: Worte dürfen froh oder sachlich sein) hinter den Rollen-Sprechstil. Pax-Ansagen unterwegs (voice.flight/approach/poi/bush), Intercom und Abschied; nicht Boarding, Losroll-Ruf, Fluglehrer; Übelkeits-Ansage behält ihre eigene Regie.
- **Text:** Intercom-Zeile „Wenn er nach deinem Befinden fragt: <Zustand jetzt mit Richtung>“, Befindens-Datenpaket mit „jetzt: …“; ab „deutlich“ Antwortlänge „ein kurzer Satz“; einmalige Andeutung (`PAX_NAUSEA nod=…`) beim Anstieg auf eine Stufe und einmal bei der Erholung, nur in der nächsten freien Intercom-Frage, höchstens 10 min alt.
- **Übelkeits-Ansage** hängt am neuen Wert (queasy ≥ 50, sick ≥ 80), Komfortzahl nicht mehr im Prompt; nach voller Erholung von ≥ „deutlich“ neue Episode → darf wiederkommen (eventId mit `:episode`).
- Probe (simulierter Verlauf, 10 Fragen, Flash-Lite und 3.8): Andeutung beim Anstieg und bei der Erholung je genau einmal, ehrliche Antwort mit Richtung auf „Wie geht es dir?“, sonst höchstens ein Nachklang direkt nach dem Anstieg.
- Nebenbefund: Das Befindens-Datenpaket mit Pilot-Events lädt den Pax schon heute ein, den Flugstil zu bemängeln, sobald harte Manöver gezählt sind (gewollt laut v691-Regel „harte G-Last … darfst du ansprechen“), in der Probe auch ungefragt. Beobachten.

**Korrekturen 09.12.2026 abends (Tracker v696 Alpha, Code-Durchsicht):** Übelkeitswert ungerundet (Rundung hielt das Abklingen bei ~30 % an), Turbulenz höchstens 10 s je Messschritt (kein Sprung nach Pause), Übelkeitston nicht im Fingerabdruck des Sprachauftrags, Intercom-Verlauf nicht mehr im öffentlichen Stand. Nebenbefund ungefragte Flugstil-Kritik: vom User als ok bestätigt.
