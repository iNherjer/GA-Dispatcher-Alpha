# METAR-Vorrat (`ga-metar`)

Eigener Worker, getrennt von `ga-proxy`. Er hält die weltweiten METAR-Meldungen bereit, damit die Missionserzeugung nicht auf den schwankenden AviationWeather-Dienst warten muss.

## Ablauf
- Ein Cron-Lauf alle 5 Minuten (`*/5 * * * *`) stößt das Durable Object `MetarStore` an.
- Es lädt `https://aviationweather.gov/data/cache/metars.cache.csv.gz` (rund 5.000 Stationen, rund 250 KB gepackt), nur wenn sich die ETag geändert hat.
- Das gepackte Original liegt als eine SQLite-Zeile im Durable Object, der Suchindex nur im Speicher. KV wird nicht benutzt.
- Eine Datei mit weniger als 2.500 Stationen ersetzt nie die vorhandene.
- Ist der Stand älter als 12 Minuten, löst eine Abfrage selbst ein Nachladen aus.

## Abfragen
- `GET /metar?bbox=minLat,minLon,maxLat,maxLon` oder `GET /metar?ids=EDDS,EDTL` → `{ ageSec, rows }`. Die Felder heißen wie bei der AviationWeather-API (`icaoId`, `rawOb`, `obsTime`, `lat`, `lon`, `elev`, `temp`, `dewp`, `wdir`, `wspd`, `wgst`, `visib`, `wxString`, `vertVis`, `clouds`, `fltCat`). `ageSec` ist das Alter des geladenen Pakets, nicht das der einzelnen Meldung.
- `GET /status`: Stand, Stationszahl, Ladezeit, letzter Fehler.
- Nachholen: Das Paket hinkt der API kurz nach den Meldungen zur Minute :20 und :50 einige Minuten hinterher (gemessen 02.12.2026: 06:50-Meldungen in der API um 06:51, im Paket erst gegen 06:56; dazu bis 5 Minuten bis zum nächsten Laden). Ist eine gefundene Meldung älter als 35 Minuten oder fehlt eine per `ids` gefragte Station, holt der Worker höchstens 40 Stationen in einem Abruf direkt von der API (die Abfrage wartet höchstens 1,2 s; ein langsamerer Abruf läuft bis 10 s im Hintergrund weiter und dient den folgenden Abfragen; je Station höchstens alle 3 Minuten) und nimmt die neuere Meldung. `direct` in der Antwort zählt die ersetzten.
- Bei wechselndem Wind schreibt die CSV-Datei die Richtung 0. Der Worker liest VRB aus der Meldung selbst und gibt `wdir: "VRB"` aus. Der Text „null“ gilt als nicht gemeldet.

## App
Alle METAR-Abrufe der Web-App und des EFB fragen zuerst den Vorrat: `_fetchMetarStoreRows` in `airport-weather.js` (2 s Grenze; Stand älter als 20 Minuten oder leer gilt als Fehlschlag). `_fetchMetarArrayViaVariants` nutzt ihn standardmäßig (Flugplatz-Wetter, Kartenpopup „Was ist hier?“, Missionswetter), Checklisten-Routenwetter und Höhenprofil rufen ihn vor ihren Proxys auf. Danach geht es wie bisher über `ga-proxy` und, beim Missionswetter, DWD. Der Missionsbericht nennt die Quelle („Wetterabruf: … METAR-Vorrat / METAR direkt / DWD“).

Karte: Die Option „Alle METAR-Stationen“ (Wetter-Menü, nur bei Kartenquelle METAR, ab Zoomstufe 7) lädt alle Stationen im Ausschnitt über `_fetchMetarArrayViaVariants` (bbox auf 0,5° gerundet, 5 Minuten zwischengespeichert, höchstens 300 Marker). Nur Web seit v2588, das EFB zeigt weiter nur die Route. Unter Zoomstufe 9 sind alle METAR-Marker der Karte kompakt (Kennung im Rahmen der Flugkategorie, genau auf dem Platz, ohne Ausweichen); ein Marker, der einen anderen verdecken würde, entfällt, Routen-Stationen gehen vor (v2589, Grenze 9 seit v2590).

Tracker: METAR-Anfragen des EFB (`tracker-profile-data.js`) und die Wetterdiagnose (`tracker-weather-diagnostics.js`) fragen über `tracker-metar-store.js` zuerst den Vorrat. Wirksam erst mit einer neuen Tracker-EXE.

Nicht im Vorrat: Stationsname (`name`), `receiptTime`, `qcField`. `altim` wird bei A-Meldungen aus inHg umgerechnet und kann um 0,1 hPa von der API abweichen.

## Messung 01.12.2026
Drei Stunden, 60 Vergleiche: Vorrat 0,08–0,16 s, bisheriger Weg im Median 0,45 s, 19-mal über 1 s, einmal 20 s mit Fehler 504. 35 Cron-Läufe ohne Lücke, keine Abbrüche. 15 von 101 Läufen im Durable Object brauchten mehr als 10 ms Rechenzeit (höchstens 18 ms) und liefen durch. Ob die 10-ms-Grenze des Gratis-Tarifs dort greift, ist offen, deshalb bleibt der Rückfall nötig.

## Deploy und Test
```bash
npx wrangler deploy --config tools/metar-worker/wrangler.toml
```
```bash
node --test tools/metar-worker/metar-core.test.mjs
```
