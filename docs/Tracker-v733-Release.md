# Tracker v733 Alpha – Erst Ziel, Ruhe auf Zeit, Grenzen und Ausflüge im Seitenmenü (Paket E)

18.12.2026 · Origin Alpha · Web v2722 · EFB-Webassets 73301 · zusammen mit [Desktop 1.7.24](Tracker-Desktop-1.7.24-Release.md)

## Änderungen gegenüber v732

Folgen aus dem Feldtest von v732 in EDTW. Die Grundlage steht im Plan `docs/Freiflug-Passagier Umbauplan.md` §23.7.

- **Erst Ziel, dann Direct-To:** Ohne markiertes Ziel fragt Maren zuerst, ob sie das Ziel markieren soll. Nach dem Ja folgt die feste Frage nach dem Direct-To. Ruft das Modell auf das Ja hin „Ziel setzen“, gilt das als derselbe Vorschlag.
- **Direct-To zum Ausflugsziel:** Führt das Direct-To zum Platz des angenommenen Ausflugs (gleiche Kennung oder höchstens 3 km entfernt), wird der Ausflug nicht zurückgestellt.
- **Zurücknehmen statt Entfernen:** Solange sich die letzte Kartenänderung zurücknehmen lässt (5 min), bietet Maren „Markierung entfernen“ nicht an.
- **Ruhe auf Zeit:** Maren bestätigt mit einem festen Satz und meldet sich 10 min lang nicht von selbst. Bestellte Erinnerungen kommen weiter. Ein offener Vorschlag bleibt bestehen und seine Frage wird noch einmal gestellt.
- **Flüsse und Grenzen:** Flüsse, Straßen und Landesgrenzen sind Linien aus den Kartenkacheln. Die Erinnerung meldet sich beim Überflug, an Grenzen ab etwa 1 NM. Der gefundene Ort gilt beim Bestätigen weiter, ohne neue Suche. Grenzlinien ohne Ländercode (z. B. Deutschland–Österreich) gelten für jedes Land.
- **Gedächtnis:**
  - Züge mit „vergessen“ werden nicht ausgewertet.
  - Der Rückblick ersetzt einen Eintrag nur durch einen gleicher Art. Ein erledigter offener Punkt darf zu dem werden, was daraus wurde.
  - Offene Punkte verfallen nach 3 Treffen ohne Bezug (Log `open_expired`).
- **Zielvorschläge gemischt:** Eine Sehenswürdigkeit, ein Flugplatz und als Drittes ein geplanter Ausflug oder ein weiterer Ort. Beim Flugplatz wird unter den drei besten der erste mit Einkehr in der Nähe genommen, mit deren Namen.
- **Werkzeugkasten aufgeteilt** (Commit `53f9c9a43`, Verhalten unverändert) geht mit diesem Release erstmals aus.
- **Web/EFB:** Geplante Ausflüge stehen im Missionsmenü des Seitenmenüs, nicht mehr im Banner der Missionsanfragen. Im EFB fehlt der Abschnitt mangels Modul.

## Feldtest

- Ohne Ziel „Direct-To nach …“: erst Ziel, dann Folgefrage.
- „Sei mal ruhig“, solange ein Vorschlag offen ist: fester Satz, die Frage kommt wieder, nach 10 min redet Maren wieder von selbst.
- Erinnerung am Rhein oder an einer Landesgrenze überfliegen.
- Nach „vergiss …“ und einer Landung: `extract_skipped reason=memory_turn` im Log, das Vergessene kommt nicht wieder.
- Im Web das Seitenmenü öffnen, Mission: Abschnitt „Geplante Ausflüge“.

Das EFB-Community-Paket, die Mindestversion und Stable bleiben unverändert.

## Bekannt (nicht in diesem Release behoben)

- Das Modell ruft auf ein Ja oft das Werkzeug neu, statt zu bestätigen. Der Kern ordnet es dem offenen Vorschlag zu.
- Eine Grenzlinie ohne Ländercode löst auch bei einer Erinnerung zu einem anderen Nachbarland aus.
- Gedächtnis (Vergessen, Rückblick) und Zeit-Erinnerung sind live nur durch Unit-Tests belegt.
- Nebenbefunde aus dem Feldtest (EFB-TypeError, Hänger der Hauptschleife, Relay-Timeout) sind nur dokumentiert (`docs/Technische Befunde.md`).

## Verifikation

- Tracker-Suite und Desktop-Tests grün, Browser-Selbsttest Ausflüge grün.
- Gemini-Live: Probe E1–E5 und E7 mit 30 Abrufen, Ergebnisse im Plan §23.7.
- EXE: 201.253.405 Bytes, SHA-256 `417070054af01b15b7233644acabb9f3e2bc788781cf19ea90a3fb81e8098c30`; öffentlicher Download bytegenau geprüft. Release-Commit `d9609b816`. Im MSFS-EFB noch nicht geprüft.
