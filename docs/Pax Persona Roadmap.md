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

- Der Pax soll wissen, welche Gepäck-/Ladungsstücke geladen sind und welche nicht (z. B. „Hast du meinen Rucksack?“).
- Heute: Die Zusatzdaten der freien Frage (`cargoPool` in `mission-pax-data-pools-core.js`) nennen schon den
  Zustand je Gegenstand und fehlende Pflichtstücke (`missingRequired`: Status nicht loaded/unloaded/dropped),
  aber nur außerhalb von POI und nur als Hintergrund.
- Zu prüfen: Lade-Status je Stück ausdrücklich nennen (geladen / noch nicht geladen / ausgeladen), auch vor dem
  Start (zusammen mit dem Intercom ab Einsteigen), positiv und nur belegte Werte; Bezug zum Manifest
  (`mission-cargo-core.js`, Erfolg über den Cargo-Kern, nicht als UI-Sonderfall).

## Offen / später (Pax-Liste)

- Taxiway-Orientierung (aeroway), Kacheln statt Overpass, Pax-Ausrufe am Boden, Wetter aus SimVars
  (Schneebedeckung, Niederschlagsart; Niederschlagsart seit v692 in der Wetterzeile).
