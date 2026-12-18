# Tracker v732 Alpha – Gedächtnis sichern, Funk aus dem Verzeichnis, Flugplatz zum Ort (Paket D)

18.12.2026 · Origin Alpha · Web v2718 · EFB-Webassets 73201 · zusammen mit [Desktop 1.7.23](Tracker-Desktop-1.7.23-Release.md)

## Änderungen gegenüber v731

Folgen aus dem Bodentest von v731 in EDTW. Die Grundlage steht im Plan `docs/Freiflug-Passagier Umbauplan.md` §23.6.

- **„Wohin?“ noch einmal:** Manchmal kommt die Frage zu Flugbeginn nicht an, etwa ohne Ton, bei abgebrochener Wiedergabe oder weil Maren beschäftigt ist. Dann fragt sie 30 s später einmal nach (Log `destination_retry`). Unterbricht der Pilot selbst, fragt sie nicht noch einmal.
- **Standby für Stationen außerhalb der Funkliste:** Der Tracker sucht die Station im Flugplatzverzeichnis des Nearest-Umkreises, nach Kennung oder Name. Die Quelle ist dieselbe wie bei Nearest. Die feste Frage nennt die Quelle und die Entfernung (Log `standby_catalog`).
- **Verhörter Ortsname:** Bleibt die Suche ohne Treffer, korrigiert die Wikipedia-Suche den Namen, etwa „Brantenkopf“ zu Brandenkopf. Höchstens 2 Zeichen dürfen abweichen. Die Rückfrage nennt den gefundenen Namen (Log `COMPANION_PLACE spelling`).
- **Flugplatz zum Ort:** Gibt es einen gleichnamigen Flugplatz im Umkreis von 15 km, bietet die feste Frage den Platz an, z. B. „Freiburg i. Br., Flugplatz EDTF: …“ (Log `goal_airfield`). Geschlossene Plätze, Hubschrauberplätze, Privatplätze und Plätze mit PPR bleiben außen vor. Ohne passenden Platz bleibt das Ziel der Ort.
- **Gedächtnis mit Belegen:** Der Auszug erhält je Zug die ausgeführten Ergebnisse mit Datum und Uhrzeit. Ein Eintrag zum selben Thema wird ersetzt. Ausgeführtes gilt als erledigt, nicht als offen. Im Rückblick haben Angaben über den Piloten Vorrang.
- **Sichern:**
  - Nach der Landung gesichert wird bei Motor aus oder nach 10 min am Boden, außerdem nach 30 min Gesprächspause.
  - Beim Ausschalten von Intercom oder Companion und beim Profilwechsel gesichert (fürs alte Profil).
  - Ein Regler im selben Profil beendet die Sitzung nicht mehr.
  - Beim Beenden des Trackers wird das Gedächtnis höchstens 15 s lang zuerst gesichert (Log `TRACKER_SHUTDOWN companion_memory=`).
  - `COMPANION_CALLS` wird zu jedem Ende geschrieben.

## Feldtest

- Standby für einen Platz außerhalb der Funkliste, z. B. von EDTW aus Freiburg Turm.
- Einen Ort mit Flugplatz als Ziel nennen. Danach ausdrücklich die Stadt verlangen.
- Landen und Motor aus: `COMPANION_MEMORY` zeigt den Rückblick, `COMPANION_CALLS` steht im Log.
- Tracker über Desktop 1.7.23 beenden: Der Desktop zeigt „Gedächtnis wird gesichert …“, im Log steht `companion_memory=saved`.
- Mit einem älteren Desktop endet der Tracker nach 4 s hart. Der nächste Start holt das Gedächtnis dann nach.

Das EFB-Community-Paket, die Mindestversion und Stable bleiben unverändert.

## Bekannt (nicht in diesem Release behoben)

- Das Modell setzt `ortsmitte` nicht selbst. Es trifft die Stadt aber über den vollen Namen.
- Plätze, die anders heißen als ihr Ort, werden nicht angeboten.
- Nach einem Sicherungspunkt und einem anschließenden Profilwechsel können dieselben Notizen ein zweites Mal in den Rückblick gehen.
- Der Leistungsbefund (Navigationsspeicher, Hänger der Hauptschleife) ist nur dokumentiert, nicht behoben (`docs/Technische Befunde.md`).

## Verifikation

- Gesamte Suite einzeln je Datei (265 Dateien inklusive Desktop): keine Fehler.
- Gemini-Live: Probe D1–D4 mit 25 Abrufen, Ergebnisse im Plan §23.6. Auszug nach Ausflug und Rückblick sind live noch offen.
- EXE: 201.214.030 Bytes, SHA-256 `455b3daadb904df5e7f3070d6a1aee4cb9f7262e2b7648dd0a150f89aff206ad`; öffentlicher Download geprüft. Release-Commit `4231025e2`.
