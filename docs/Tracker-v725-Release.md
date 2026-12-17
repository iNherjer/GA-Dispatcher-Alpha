# Tracker v725 Alpha – Ortswissen über Kennungen, breitere Sicht beim Rausschauen

17.12.2026 · Origin Alpha · Web v2707 · EFB-Webassets 72501

## Änderungen gegenüber v724

Freiflug-Passagier (neuer Gesprächskern), Funk und Kartenfilter. Befunde und Begründung: `docs/Technische Befunde.md`, Eintrag 17.12.2026.

- **Kette Rausschauen → Nachschlagen über Kennungen:** Gesehene Objekte tragen Nummern (o1, o2 …), nachgeschlagene Artikel ihre Wikidata-Kennung. Rückfragen („wie alt ist der Bürgermeister?“) laufen über diese Kennungen statt über Namensvergleiche. Antworten bringen einen Steckbrief aus Wikidata (Einwohner, Höhe, Bürgermeister, Baujahr …, Alter vom Code berechnet) und die Abschnittsliste; einzelne Abschnitte werden bei Bedarf geladen und zwischengespeichert.
- **Exakter Titel zuerst:** „Freiburg“, „Rhein“, „Kehl“, „Straßburg“ werden direkt gefunden (ohne Begriffsklärung, in der Nähe).
- **Breitere Sicht beim Rausschauen:** Zusätzlich zur Karte Türme/Masten (mit Höhe), Windräder (gruppiert mit Betreiber und Höhe), Industrie, Kraftwerke, Solarparks aus den eigenen Infrastruktur- und Hinderniskacheln sowie Wikipedia-Einträge der Umgebung (bis 10 km, 500 Treffer, nach Bedeutung gewichtet). Korrekturen wie „nein, der andere Turm daneben“ werden über die Liste möglich.
- **Kartenfilter (auch Missionen):** Gebetshäuser nach Religion (Moschee, Synagoge, Tempel), Brunnen und Becken unter 3000 m² nicht mehr als See, Autobahn-Ausfahrtsnummern nicht mehr als Straße, Gipfel nach Höhe gewichtet.
- **Funk:** Standby-Frequenz nach Kategorie (Radio, Information, Turm, Rollkontrolle …), Erinnerungen an Flüsse und Straßen (Autobahnen international), Funkliste im EFB baut sich nicht mehr doppelt auf.
- **EFB-Höhenprofil im Freiflug** auch ohne Route (HDG-Modus).

## Feldtest

- Rausschauen in Stadt, Gebirge und Industriegebiet: Wird das Auffällige genannt (Dom, Fernsehturm, Kraftwerk, Windpark)? Rückfragen zu Alter, Höhe, Geschichte.
- „Nein, ich meine den anderen …“: Korrigiert sie auf das richtige Objekt?
- Funk: „Leg Radio Offenburg auf Standby“ und Erinnerung „sag Bescheid, wenn wir am Rhein sind“.
- EFB: Höhenprofil im Freiflug ohne Route.

Desktop-Installer, EFB-Community-Paket, Mindestversion und Stable bleiben unverändert.

## Verifikation

- Gesamte Suite: 2305 Tests, 2302 bestanden, 1 fehlgeschlagen, 2 übersprungen. Der schwankende SAR-Integrationstest lief einzeln 3 von 3 Mal fehlerfrei.
- Gemini-Live-Tests an 16 Orten (DE, FR, UK, NL, CH, US): rund 85 Abrufe in diesem Durchgang.
