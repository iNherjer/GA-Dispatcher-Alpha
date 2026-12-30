# SAR-Suchkern V3 (`sar-search.v3`)

Paket S1 aus dem SAR-Plan. Reiner Kern in `mission-sar-search-v3-core.js`, Test `node --test tools/mission-sar-search-v3.test.cjs`. Angeschlossen mit S2 an Tracker, EFB und Web, siehe „Anschluss“ unten; noch nicht ausgerollt. `sar-search.v2` in `mission-sar-search-core.js` bleibt unverändert.

## Schnittstelle

Alle Funktionen sind rein: Sie ändern den übergebenen Zustand nicht. Der Zustand ist reines JSON (unter 25 KB).

| Aufruf | Zweck |
|---|---|
| `validate(auftrag)` | Fehlerkennung oder `null` |
| `create(auftrag, vorher?)` | neuer oder geladener Zustand |
| `observe(auftrag, zustand, punkt, jetzt, {conversationActive})` | ein Telemetriepunkt |
| `act(auftrag, zustand, {type, at, …})` | eine Aktion; zusätzlich `accepted` und `reason` |
| `setScene(auftrag, zustand, meldung, jetzt)` | Bauergebnis aus S0 |
| `pause(auftrag, zustand)` | bekannte Unterbrechung |
| `project(auftrag, zustand)` | **einzige** Sicht für Oberfläche, Stimme und KI |
| `situation(auftrag, zustand)` | „Wo sind wir, wo ist das Gebiet?“ |
| `outcome(zustand)` | geheimes Ergebnis für S4, erst nach dem Ende |

`observe`, `act` und `setScene` liefern `{state, events, log, satisfied}`. `events` sind öffentlich. **`log` und `state.hidden` sind geheim** und gehören nur in Code und Logdatei.

**Auftrag:** `{schema, seed, center, radiusNm, truth: 'incident'|'no_contact', target?, home?, landmarks?}`. `target` = geplanter Platz mit `lat, lon, label` und `detectionRangeNm` oder `size` (`small`, `medium`, `large`). `landmarks` = belegte Bezugspunkte `{name, lat, lon}`. Falsche Spuren zieht der Kern selbst aus `seed`.

**Telemetriepunkt:** `lat, lon, hdg, gsKts, aglFt, onGround, simPaused, inMenuOrMap, observedAt`, optional `visibilityM`. Kurs und Peilungen müssen rechtweisend sein. Zeiten in ms, `jetzt` und `at` aus derselben Uhr.

**Szene (S0):** `{status:'built', lat, lon, altFt?, typeId?, label?, size?, detectionRangeNm?, placement?}` erst melden, wenn Existenz, Platz und Höhe geprüft sind. Sonst `{status:'missing', reason?}`. Beides darf bis zum Fund wiederholt werden. Ohne Meldung gilt das Ziel nach 120 s im Gebiet als fehlend; ein später Aufbau wird noch angenommen. Ein Platz außerhalb des Gebiets zählt als fehlend.

**Aktionen:** `report_sighting` (`clock`, `side`, `relativeDeg` oder `below`, optional `distanceNm`, `speechStartAt`), `mark_position` (`speechStartAt`; beim Knopf der Zeitpunkt des Drückens), `answer_overflight` (`value`), `announce_circle`, `dismiss_suspect`, `insist_site` (`siteId?`), `set_guidance` (`value`, `sector?`), `set_evading` (`value`), `select_sector` (`sector`), `end_search`, `answer_end` (`value`).

**Ereignisse:** Sie enthalten keinen Text, aber Vorrang (`priority` 1 bis 5), Gültigkeit (`validSec`) und ob sie ungefragt sind (`solicited: false`, mindestens 45 s Abstand). Die Liste steht in `EVENT_META`.

**Ergebnis:** `target_located`, `target_wrong_place`, `target_not_found`, `no_target_nothing`, `no_target_site_reported`.

## Startwerte

Alle stehen in `TUNING`. Werte, die der Plan nicht nennt oder die abweichen:

| Wert | Startwert | Grund |
|---|---|---|
| Dreiviertelkreis | 250 Grad gemessen | bei 2-s-Punkten gehen an beiden Enden Winkel verloren; geflogen sind es rund 270 |
| größter Kreis | 0,9 NM Radius | weitere Bögen sind Suchflug, keine Ortung |
| zweiter Blick bei Fehlmeldung | 35 % | sonst gäbe es „fast, noch mal“ nur bei echtem Ziel |
| Hinweis auf schon abgesuchten Sektor ohne Ziel | 20 % | sonst verriete ein solcher Hinweis das Ziel |
| direkte Bestätigung | 80 % nah und gut, sonst 25 % | Plan: „meist“ |
| offener Verdacht | Erinnerung nach 90 s, Ende nach 240 s; ohne jede Reaktion auf den Pax 150 s; höchstens 480 s | die Suchuhr darf nicht ewig stehen |
| Beenden-Frage | nach 7,5 min Suche oder ab 60 % Abdeckung, spätestens nach 11 min im Gebiet, nach 5 min außerhalb; alle 5 bis 8 min erneut | Dauermeldungen halten sonst die Uhr an |
| Raster | 0,5 NM Sichtstreifen, ein Überflug bei 100 kt rund 85 % | ruhige Suche erreicht 70 % in rund 10 min |
| Erkennungsweite | 0,5 / 0,8 / 1,1 NM | nur Ersatz, bis die Sichtprobe aus S0 echte Werte liefert |
| Holzweg | 1 NM mehr in 90 s, Kurs ab 110 Grad weg | gilt auch bei 70 kt, nicht bei Umwegen |
| Lageaufnahme | 30 s bis 0,8 NM, spätestens nach 150 s zu Ende | Wegfliegen darf nicht hängen |

## Verhalten, das man kennen muss

- Ein Pilot, der nie antwortet und das Gebiet dauerhaft verlässt, bekommt vor der Landung einen Abschluss (`left_area`): 3 min draußen, nach gestellter Beenden-Frage 75 s, nahe am Heimatplatz schneller. Sonst endet die Suche bei der Landung am Heimatplatz (20 s langsam am Boden). Zwischenlandungen woanders beenden nichts.
- Ohne Ziel dauert die Suche bei einem mitmachenden Piloten simuliert 6 bis 11 min.
- Eine Zustimmung zum Beenden zählt nur zu einer offenen Frage (60 s). Eine neue Sichtung löscht die Frage.
- Ein weiter Kreis schließt nie eine Stelle aus. Er führt zur Bitte um einen engeren, zuletzt zu „unklar“.
- Pausen und Lücken über 10 s zählen nicht. Sprechen während der Pause gilt am stehenden Ort.

## Anschluss (S2)

**Auftrag:** Der v2-Block `sarScenario` bleibt vollständig, daneben steht `sarSearchV3` im POI-Rezept. Fehlt er, läuft v2 wie bisher. Ein Tracker ohne `mission.sar-search.v3` ignoriert ihn und spielt v2 (gegen v765 geprüft).

| Datei | Aufgabe |
|---|---|
| `ga-tracker-client/tracker-mission-sar-v3-task.js` | Verbindung zur POI-Laufzeit: Prüfung, Szene aus S0, `action()`, `project()` |
| `ga-tracker-client/tracker-mission-sar-v3-voice.js` | feste Sätze deutsch und englisch, Statusauskunft, Zusammenfassung für den Abschied |
| `mission-pax-intent-core.js` (`sarButtons`) | Knöpfe für EFB und Web aus der öffentlichen Sicht |
| `mission-fire-search-map.js` | Sektoren, Abdeckung, eigener Verdacht, geprüfte Stellen, Fund |
| `mission-sar-free-search-browser.js` | Schalter, Tracker-Prüfung, Zutaten (`sarScenario.search`), Rezeptteil |

- **Schalter:** `localStorage.ga_sar_free_search = 'off'` erzeugt wieder nur v2. Standard an. Ohne verbundenen Tracker zählt, was der zuletzt verbundene konnte.
- **Befehle:** Absicht `sar_action` mit `{action, side, clock, relativeDeg, distanceNm, below, value, sector, siteId, speechStartAt}`. Knöpfe und Sprache nehmen denselben geprüften Weg; der Tracker antwortet mit `sar: {action, events}` oder `sar_<grund>`. `poi_status` heißt „Was fehlt noch?“, `poi_orientation` heißt „Wo müssen wir hin?“ und schaltet Richtungsansagen ein.
- **Uhr und Kurs:** Kurs ist rechtweisend. Telemetrie und Sprechbeginn (`capturedAt`) laufen beide auf der Uhr des Trackers. `speechStartAt` gilt höchstens 30 s zurück.
- **Geheim:** Rezept, `state.hidden` und `log`. Nach außen geht nur `project()`. `sarReport.confirmCoords` ist bei v3 die Gebietsmitte, sonst stünde der Fundort im Stimmenkontext; die Rezeptprüfung lehnt anderes ab.
- **Verfall:** Ein Satz verfällt nur, solange er noch nicht läuft. Mehrere Ereignisse eines Schritts ergeben eine Ansage.
- **Abschluss:** Jede beendete Suche lässt sich abschließen. `sarSearchSummary.outcome`: `contact_reported`, `site_reported`, `no_contact`, `not_searched`.
- **Tests:** `ga-tracker-client/tracker-mission-sar-v3-integration.test.js`, `tools/mission-sar-free-search.test.cjs`; Probeflüge `sar3-*`.

## Gespräch (S3)

`ga-tracker-client/tracker-mission-sar-v3-dialog.js` verbindet die Suche mit dem Missions-Intercom (`tracker-mission-pax-turn.js`). Nur der Beobachter einer freien Suche bekommt es; andere Missionen bleiben unverändert.

- **Lagezeilen:** Bei jeder Frage kommen Ort, Gebiet, Sektoren, offener Verdacht, geprüfte Stellen, letzter Hinweis und freigegebene Nachrichten aus `project()` und `situation()` in den Auftrag.
- **Werkzeuge:** `sichtung_melden`, `stelle_markieren`, `ueberflug_beantworten`, `kreis_ansagen`, `stelle_verwerfen`, `stelle_melden`, `richtung_ansagen`, `sektor_waehlen`, `ausweichen`, `weitersuchen`, `suche_beenden`. Sie schicken `sar_action` mit `speechStartAt` = Sprechbeginn. Meldungen wirken sofort, nur das Beenden braucht ein Ja.
- **Eine Antwort je Meldung:** Der feste Satz des Trackers geht in das Ergebnis des Werkzeugs, die KI antwortet damit in eigenen Worten. Fällt sie aus, wird der feste Satz gesprochen. Knöpfe sprechen weiter den festen Satz.
- **Zahl der Ansagen:** Geradeaus wird die Führung 300 s lang nicht wiederholt (`guidanceSteadySec`); Sektor- und Höhenvorschläge kommen höchstens viermal je Flug (`adviceMax`).
- **Tests:** `ga-tracker-client/tracker-mission-sar-v3-dialog.test.js`, Probeflüge `sar3-gespraech` und `sar3-gespraech-ende` (nachgestellte KI, Suche nach Geheimem in jedem Auftrag). Mit echtem Gemini: `tools/sar-dialog-live.mjs`, Obergrenze 60 Text- und 4 Tonabrufe je Ordner.
