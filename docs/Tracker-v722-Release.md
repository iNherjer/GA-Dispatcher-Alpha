# Tracker v722 Alpha – Erinnerungen, Ortswissen im Ausland, EFB-Geländeebene

16.12.2026 · Origin Alpha · Web v2703 · EFB-Webassets 72201

## Änderungen gegenüber v721

**Freiflug-Passagier (neuer Gesprächskern, Umbauplan §16):**
- **Erinnerungen wiederkehrend:** „Sag mir alle fünf Minuten …“ läuft bis „hör auf“ oder zur Landung.
- **Erinnerungen nach Ort:** Maren sucht den Ort (Nearest-Liste, sonst Wikipedia) und fragt mit dem gefundenen Ort zurück. Erst das Ja legt die Erinnerung an. Ausgelöst wird im Umkreis von 2 NM oder, mit „Minuten vorher“, über die Restflugzeit im Anflug. Unbekannte Orte sagt sie ehrlich.
- **Spätere Funkaktion (Variante 1):** Beim Erinnern fragt Maren, ob sie die Frequenz ins Standby drehen soll. Ein Ja genügt.
- **Ortswissen im Ausland:** Wikipedia in der Landessprache (aus dem ICAO-Präfix des nächsten Platzes), nächstgelegener Artikel, Fernes über 150 km verworfen.
- **Abgleich mit dem Gesehenen:** Nachschlagen sucht am Punkt des gesehenen Objekts. Bei gleichnamigen Artikeln gewinnt der dort.
- **Kern:** Direkte Änderungen neben einer Rückfrage im selben Schritt laufen nicht mehr still mit.
- **Verkehr:** Pax meldet nur fliegende Kontakte (keine Schiffe). Das Log `TRAFFIC_SNAPSHOT` zeigt die Objektarten (`categories=`).

**EFB:** Terrain Avoid färbt jetzt der Tracker (`/api/v1/terrain-avoid-tiles/…`), weil Coherent kein Canvas-Readback kann. Das Web bleibt unverändert.

## Feldtest

- „Alle fünf Minuten Tank wechseln“, später „hör auf damit“.
- „Dreh mir zehn Minuten vor <Platz> die Platzfrequenz rein“: Rückfrage, Ja, dann zur Zeit die Funkfrage und noch ein Ja.
- „Erinner mich über <Ort>“: Rückfrage mit Ortsbeschreibung, dann Meldung beim Überflug.
- EFB: Geländeebene im Flug sichtbar, sie färbt beim Steigen und Sinken um. Keine `window-error` mehr aus `map-terrain-avoid.js`.
- Log: `COMPANION_TOOL reminder`, `COMPANION_INITIATIVE kind=reminder event=proposal`, `TERRAIN_AVOID_TILE slow` (nur wenn langsam), `TRAFFIC_SNAPSHOT … categories=`.

Desktop-Installer, EFB-Community-Paket, Mindestversion und Stable bleiben unverändert.

## Verifikation

- Gesamte Suite: siehe Commit (0 fehlgeschlagen).
- Live-Proben: 22 Gemini-Abrufe (15 Erinnerungen, 7 Ortswissen und unbekannter Ort), Wikipedia-Ortsabgleich, echte Höhenkacheln eingefärbt (Feldberg).
- Hauptloop beim Färben höchstens 4 ms je Kachel.
