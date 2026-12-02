# Missionserzeugung: Tempo und Messung

Stand 01.12.2026, Web v2572 auf Alpha. Ausgangspunkt `2e5fc4fc4`.

## Grundsatz
Langsame Kartenserver werden nicht früher aufgegeben. Sie werden früher gefragt (sobald das Ziel feststeht), laufen während der KI-Zeit weiter (bis 45 s statt 9–10 s) und ein Ersatz startet daneben. Eine spätere volle Antwort ersetzt den Ersatz.

- `mission-source-race-core.js`: gestaffelte Quellen. `level 0` = volle Antwort, höher = Ersatz. `need({minAgeMs,minWaitMs})` entscheidet je Verbraucher, wie lange gewartet wird; `onBetter`/`finished` liefern späte Antworten.
- Ankunft (`mission-arrival-core.js`): `prefetchAptArrivalGeoContext` nach der Zielwahl. Overpass sofort, zweiter Server nach 4 s, OSM-Karte nach 6 s (bei Fehlern sofort). Nur die beste Antwort geht in den gemeinsamen Platzvorrat. Späte Overpass-Antwort: Sitzungsspeicher, Vorrat und `adoptLateMissionArrivalGeo` (nur unberührter Entwurf, nur bei geprüftem Platz). Ein gescheiterter Vorabruf verbraucht nicht den eigentlichen Versuch.
- POI-Umgebung (`mission-poi-briefing-shared-browser.js`): `prefetch`, paralleles Laden, gemeinsamer Kontext 90 s. Je Strang: Idee mit dem, was da ist; Writer bekommt die bis dahin beste Antwort; `adoptLate` ergänzt den Lagebericht, wenn Overpass während des Writers antwortet. Es kommen nur Fakten hinzu, zitierte verschwinden nie.
- POI-Zielkontext (`fetchMissionTargetGeoContext`): gleiche Staffelung, späte Antwort im Zwischenspeicher.
- SAR-Suchflächen (`geometry()` in `mission-sar-briefing-browser.js`) unverändert.

## Messen
- Diagnosebericht: `AI Usage Calls` zeigt Dauer, Tokens und Denk-Tokens je Gemini-Abruf; `dispatchPerf` enthält `writer_strand`, `poi_context`, `poi_environment`; `gaAptArrivalGeoOrigin` und `gaMissionGeoTrace` zeigen die Server.
- `tools/mission-generation-benchmark.mjs`: ganze Mission in der echten App. `--live` (Key aus `key.env.local`, 3–4 Abrufe) oder `--replay` (kostenlos, gleiche KI-Antworten und -Zeiten), `--ref=<sha>` für den Vorher-Stand, `--osm=real|fast|late|slow|down`. Cloud-Schreibzugriffe und Platzvorrat sind gesperrt.
- Berichte: `analysis/mission-generation-benchmark-20261201/`.

| Bis Text lesbar (gleiche KI-Antworten) | vorher | nachher |
| --- | --- | --- |
| POI Foto, Overpass antwortet nie | 35,4 s | 30,6 s |
| POI Foto, Overpass nach 20 s | 35,3 s | 27,4 s |
| Charter, Overpass antwortet nie | 52,6 s | 34,0 s |
| Charter, Overpass nach 20 s | 53,0 s | 32,4 s (volle Daten statt Karte) |
| Bush Pickup, Overpass antwortet nie | 58,5 s | 39,9 s |
| Bush Pickup, Overpass nach 20 s | 59,5 s | 38,4 s (volle Daten statt Karte) |

## Denkstufe (vorbereitet, aus)
Die App setzt keine Denkstufe; es gilt der Google-Standard des Modells. Testschalter `localStorage.ga_ai_thinking_test` (`low` oder z. B. `charter:low,mission-writer:low`); ohne Eintrag bleibt die Anfrage unverändert. Vergleich mit identischen Prompts und verdeckten Texten: `tools/mission-thinking-compare.mjs` (ohne `--live` nur Vorschau der Abrufzahl).

Tests: `tools/mission-source-race.test.mjs`, `tools/apt-arrival-geo-fetch.test.mjs`, `tools/mission-target-geo-fetch.test.mjs`, `tools/mission-poi-briefing*.test.*`.

## Entscheidung 01.12.2026

`low` wird nicht eingesetzt (Vergleich mit 21 Abrufen: Beispieltext übernommen, dünner Bush-Plan, Namensfehler). `medium` ist offen. Beim Vergleich gefunden und lokal behoben: Bush-Pickup verwarf die Person des Writers, weil „0 PAX am Start“ als Mission ohne Passagier galt (`sanitizeMissionWriterV5Payload`); Test `tools/bush-idea-writer-wiring.test.mjs`.

## Web v2572: Stand für den Testerlauf
- Profile: Auto = 3 Flash (Anfrage unverändert, high). Schnell & sparsam = 3 Flash, `low` nur für `charter-v1`, `bush-narrative-v1`, `ground-visual-*`, sonst `medium`. Qualität = 3.8 Flash `medium`. High Quality ging in Qualität auf. Passagierstimme und Szenenplaner hängen nicht am Textprofil.
- Prompts ohne Beispiele und ohne unbelegte fliegerische Angaben, siehe [Entwurf](Prompt%20Examples%20Rewrite%20Draft%202026-12-01.md).
- Live verglichen: nur Charter, Bush-Personenabholung und POI-Foto (POI nur Auto). Nicht geprüft: Simulator/3D, Safari, Vorschlagsmodus je Strang, POI-Szene beim Annehmen, übrige Stränge als ganze Mission.
- Bekannt: Sie/Du gemischt (Charter), vereinzelt Wertungen im Platztext bei Schnell & sparsam, häufige Nachnamen, Gast ohne Nachname, Quad als Abholfahrzeug.

## Feldtest 01.12.2026, Web v2573/v2574
- v2573: Umgebungs-METAR war seit langem tot (ungerundete Koordinaten, HTTP 400). Alle Messläufe davor hatten deshalb kein METAR; ihre Aussagen zu Platzhaltern und Modellen gelten nur ohne Wetter. `aiUsage` bleibt nach dem Annehmen im Bericht, Quellenzeile nennt den Fehlergrund.
- v2574: gemeinsame Story-Regeln (`storyRules`). User-Entscheidung: Ortskenntnis wie Hangwind, Waldkanten, Landmarken bleibt in Geschichte und Ansagen erlaubt; nur direkt verwendbare Flugangaben brauchen Daten. Ein abgerissener Wikipedia-Abruf wird einmal wiederholt.
- Wikipedia-429 in den Messläufen kam von der Umleitung im Messgestell, nicht aus der App.
- v2575: `mixedSides` in `resolveFlightBriefing` verwirft Wetterabsätze mit vertauschten Start-/Zielwerten. Gleiche Werte (kurze Strecken teilen oft ein METAR) werden nie beanstandet; bei gemeinsamer Meldung bittet der Prompt um eine gemeinsame Wiedergabe. Verein zeigt dann die Beobachtungen direkt. Test: `tools/mission-source-race.test.mjs`.
- v2576: Ein Platz ohne Stationsmeldung wird nur von der App beschrieben (`withoutUnmeasuredSide` in `mission-private-episode-v6.js`): KI-Sätze ohne Werte des gemessenen Platzes oder mit Bezug auf den anderen entfallen. Anlass: „ruhige Bedingungen“ am Start ohne jede Meldung. Platzhalter in Titel, Geschichte und Begrüßung füllen jetzt auch Verein, Privatausflug und private Heimreise aus (`resolveReferences`); Unbekanntes schreibt der Verein einmal neu. Tests: `tools/mission-club-ideas.test.cjs`.
- v2577: Wetterabruf neu. Messung: kein Blocken durch schnelle Wiederholung (Abbruch + sofort neu: 2/2 ok), aber einzelne Antworten hängen (1 von 12 gleichzeitigen: 11,2 s; im App-Test auch ungewollt). Deshalb ein METAR-Abruf je Platz (Umkreis, enthält den eigenen Platz) mit 12 s Geduld; ab 2,5 s oder bei Fehler zusätzlich DWD ICON-EU aus den eigenen Kacheln, Entscheidung nach 5 s, späte Stationsmeldung ersetzt DWD vor dem Schreiben (`refreshMissionWeather`). Startplatz wird schon vor der Zielwahl abgefragt. DWD ist Modellwert: ohne Sicht und Böen, nie als Referenz im Prompt, den Platz beschreibt nur die App. Lokal nur mit `?dwdAlpha=1`.
- v2577: Vereins-Veranstaltungssuche startet im direkten Dispatch mit der Zielwahl und hält höchstens 8 s auf (vorher bis 24 s gemessen); späte Treffer bleiben eine Stunde im Suchspeicher. Sie steht jetzt in der KI-Nutzung (`club-events-search`). Vorschlagsmodus wartet weiter auf die Suche.
- v2578: Verein neu aufgesetzt statt weiter ergänzt: Ideenprompt rund 40 % kürzer, Writer-Anweisung rund 45 %. Die Anlassart (`occasionKind`) zieht der Code nach History wie beim Charter; Gesprächsmomente unterwegs und Ortsanker gehen nicht mehr an den Writer. Wetter: Station, Uhrzeit und Hauptwolkenuntergrenze ergänzt die App (`reportNote`), die niedrigste Schicht wird bei vorhandener Hauptwolkenuntergrenze nicht angeboten, 9999 heißt „10 km oder mehr“. Wikipedia „too-busy“ wird einmal nach 1,2 s wiederholt.
- User-Leitlinie 01.12.2026: nicht jedem Einzelproblem mit Prompt-Regeln hinterherlaufen; Grundgerüst schlank halten, manches ist der Preis für Vielfalt.
- v2579: `cargo.small_box` in der Empfangsszene ist immer ein Karton (vorher gemischter Frachtpool mit Lkw-Containern); betrifft Verein, Fracht, Reporter, Bush-Versorgung und Bush-Frachtabholung. Im Verein steht die Kiste nur bei einer Lieferung. Test: `tools/apt-arrival-reception-cast.test.mjs`.
- v2580: Gemeinsamer Anlass-Baustein `mission-occasion-core.js` (Tabelle mit id, label, essence, weight; Ziehen, Dämpfung nach History, Schutz vor Überschreiben durch das Modell). Charter (Verteilung unverändert, per Vergleichstest belegt) und Verein nutzen ihn; der Bericht zeigt „Anlassart“. Neue Stränge brauchen nur eine Tabelle und `occasionKind` in frame/validate/remember. Test: `tools/mission-occasion-core.test.cjs`.
- Prüfung der übrigen Stränge anhand von Prompts und gespeicherten KI-Läufen (kleine Stichproben): Fracht (8/8 gewerblich-technisch oder institutionell) und Medizin (Patient 3/3 Reha) profitieren am ehesten, danach empfindliche Fracht, Tiere (5 Lebendtransporte, nur Kaninchen, Katzen, Mäuse), APT-Reporter (7/7 skurril). Nicht nötig: Privat (vielfältig), Sightseeing (Orte tragen), POI-Fachstränge, Feuer, SAR, Training. Bush geht über den V4-Planner und braucht einen eigenen Blick. Einbau erst nach Freigabe.
- v2581: Fracht (11 Anlassarten, Ideenprompt rund 30 % kürzer) und Medizin (10 Anlassarten) nutzen den Anlass-Baustein. Medizin: Patientenanlässe werden nur bei zwei Plätzen gezogen; Transport- und Sicherheitsregeln unverändert. Writer sieht die Anlassart nicht.
- User-Leitlinie 01.12.2026: Anlässe nur dort ziehen, wo die Kategorie sehr vielseitig ist und die KI sonst ins selbe Muster rutscht; Zweck ist Abwechslung im Strang. Privat bleibt ohne Ziehung (28 gespeicherte Ideen inhaltlich breit, leichter Hang zu Besichtigung/Kaffee; Stand September, vor den letzten Änderungen).
- v2582: Wetterabsatz ohne zweiten KI-Abruf. Anlass: Frachtflug mit EDDS-Meldung, Absatz zweimal verworfen, 15,4 s verloren, am Ende nur „konnte nicht erstellt werden“. `checkFlightBriefing` ergänzt eine fehlende Strecke, erkennt einen eindeutigen Wert statt Schlüssel und streicht einen Satz mit nicht gemeldetem Wert, wenn dabei kein anderer Wert verloren geht. Eigene Ziffern, vertauschte Plätze und verschwiegene gemeldete Böen verwerfen weiter. Dann schreibt die App den Absatz sofort aus den Daten (`flightBriefingOrData`): Fracht, empfindliche Fracht, Medizin, Tiere, Reporter, Charter, Sightseeing und beide besetzten Rückflüge. Bericht: „Wetterabsatz“ mit Status und Grund, bei Abweichung der KI-Rohtext.
- Packstücke bleiben (User 01.12.2026): ein Ladeposten, höchstens drei sichtbare Stücke, die Zahl steht nur im Text.
- v2583: Feldbefund EDTQ→EDTW: Strecke fehlte im Absatz, weil der Prompt sie zugleich verlangte und als separat angezeigt beschrieb. Die sieben Stränge mit Routenzeile verlangen und ergänzen sie nicht mehr (`routeShown`); der besetzte Rückflug schon. Die App nennt in kurzen Sätzen die Entfernung fremder Stationen (`distanceNote`) und, wenn die Station mindestens 300 ft tiefer liegt als Platz oder POI-Gelände, was ihre Wolkenhöhe über Meer bedeutet (`heightNote`). Anlass: Lahr (499 ft) OVC019 = rund 2400 ft über Meer, EDTW laut Datensatz 2310 ft. Höher liegende Stationen bleiben unerwähnt (Fehler zur sicheren Seite). Platzhöhe 0 gilt als unbekannt. Die Höhen sind nicht aufzählbar am Wetterkontext und damit nicht in FLUGDATEN/WERTE der Wetterprompts. Fehlen Station, Uhrzeit oder Untergrenze im Text, folgt am Ende das Roh-METAR statt der früheren Klammernotiz. Anlassart steht jetzt auch vor dem Annehmen im Bericht.
- v2584: DWD-Rückfall als ein kurzer Satz („Der DWD erwartet gegen …“). Während der KI-Schritte wechselt die Statuszeile alle gut 3 s und richtet sich nach dem laufenden Abruf (Vorschläge, Anlass, Text, Nachbesserung; Boden-Composer und Rückblick zählen nicht). Balken neu verteilt: KI-Schritte haben die Hälfte. METAR-Dienst gemessen: Antworten schwanken von 0,2 bis 8 s, auch direkt ohne Proxy (bis 3,3 s).
- User-Leitlinie 01.12.2026: Wetter leicht lesbar und verständlich; lieber Roh-METAR anhängen als sperriger Text.
- v2585: Eigener METAR-Vorrat `ga-metar` (`tools/metar-worker/README.md`): lädt das weltweite AviationWeather-Paket alle 5 Minuten, Abfrage 0,04–0,6 s statt bisher Median 0,45 s mit Ausreißern bis 20 s (Messung 01.12.2026, drei Stunden). Liegt eine Meldung über 35 Minuten zurück, holt der Worker sie direkt nach, weil das Paket nach :20/:50 einige Minuten hinterherhinkt. Die App fragt den Vorrat zuerst (2 s), dann wie bisher direkt, dann DWD. Bericht: „Wetterabruf“ mit Quelle und Dauer je Platz. Andere Wetteranzeigen (Karte, Checklisten, EFB, Tracker) nutzen ihn noch nicht.
