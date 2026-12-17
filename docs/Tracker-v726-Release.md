# Tracker v726 Alpha – Flug gestalten: Ziel, Marker, Direct-To; Merken, Schreibhilfe, Einkehr

17.12.2026 · Origin Alpha · Web v2710 · EFB-Webassets 72601

## Änderungen gegenüber v725

Freiflug-Passagier (neuer Gesprächskern), Etappe 6 und Korrekturen aus dem Feldtest v725. Begründung: `docs/Freiflug-Passagier Umbauplan.md` §20/20.1, `docs/Technische Befunde.md` (17.12.2026).

- **Ausflugsziele vorschlagen:** bis zu drei Ziele im Umkreis von 5–60 NM aus Wikidata (im Hintergrund geladen, nach Bekanntheit gewichtet), auf Wunsch nach Art oder Richtung; Flugplätze nur auf Nachfrage (ohne PPR/große Verkehrsflughäfen, ICAO zuerst).
- **Ziel setzen mit Marker:** nur nach Rückfrage mit Entfernung und Uhrzeit-Richtung. Grüner Ring mit weißem Kern in Web-Karte und EFB-Kartentisch, nur im Speicher; Missionsstart entfernt ihn.
- **Direct-To:** eigene Rückfrage, nur im Freiflug von der Live-Position, warnt, wenn eine Route ersetzt wird.
- **Merken dauerhaft:** Ausdrückliches „merk dir“ über den Piloten geht direkt ins Langzeitgedächtnis (Feldtest: Cappuccino ging verloren). Rückblick-Zeitlimit 40 s.
- **Schreibhilfe der Spracherkennung:** Passagiername, Ziel, nachgeschlagene und gesehene Orte, Funkstationen gehen als Namenshilfe mit (Feldtest: „Jungfern“, „Windeln Schramberg“); Maren spricht verhörte Namen nicht mehr an.
- **Einkehr suchen:** Restaurants, Cafés, Biergärten, Imbisse im Umkreis von 1,5 km um einen genannten Ort oder Platz aus den OpenFreeMap-Kacheln (Feldtest: Pizzeria am Platz Winzeln).

## Feldtest

- „Wohin könnten wir fliegen?“, Ziel wählen, Marker in App und EFB, Direct-To mit Ja und mit Nein, Marker entfernen.
- „Merk dir, dass ich gern … trinke“, Tracker neu starten, nachfragen.
- Ortsnamen im Gespräch: werden sie richtig erkannt?
- „Kann man am Platz XY was essen?“

Desktop-Installer, EFB-Community-Paket, Mindestversion und Stable bleiben unverändert.

## Verifikation

- Gesamte Suite: 2324 Tests, 2322 bestanden, 0 fehlgeschlagen, 2 übersprungen.
- Gemini-Live-Tests: 56 von 60 freigegebenen Abrufen (Etappe 6: 39, Korrekturen: 17).
- EXE: 201.100.821 Bytes, SHA-256 `60342cade066802a83b1962c8b8aa8e2beab6563ae824a20f1f4633810127842`; öffentlicher Download geprüft.
