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

## Offen / später (Pax-Liste)

- Taxiway-Orientierung (aeroway), Kacheln statt Overpass, Pax-Ausrufe am Boden, Wetter aus SimVars
  (Schneebedeckung, Niederschlagsart; Niederschlagsart seit v692 in der Wetterzeile).
