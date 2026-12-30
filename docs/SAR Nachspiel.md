# SAR-Nachspiel (`sar-aftermath.v1`)

Paket S4 aus dem SAR-Plan, eigenständiger Teil. Reiner Kern in `mission-sar-aftermath-core.js`, Test `node --test tools/mission-sar-aftermath.test.cjs`. Angeschlossen mit S3 an Tracker, Ansagen, Intercom, Abschied, Bericht, Flugbuch und Web-Erzeugung, siehe „Anschluss“ unten; noch nicht ausgerollt. Vorhandene v2-Aufträge bleiben unverändert.

## Schnittstelle

Alle Funktionen sind rein, der Zustand ist reines JSON. Zeiten in ms aus derselben Uhr.

| Aufruf | Zweck |
|---|---|
| `create(auftrag, ergebnis, vorher?)` | Start nach dem Ende der Suche; `null`, solange `outcome()` leer ist |
| `observe(zustand, punkt, jetzt, {conversationActive})` | ein Telemetriepunkt |
| `farewell(zustand, jetzt)` | Missionsende nach dem Abstellen, auch auf einem anderen Platz; gibt den Rest frei, darf doppelt kommen |
| `project(zustand)` | öffentliche Sicht mit den freigegebenen Nachrichten |
| `news(zustand, sprache)` | Antwort auf „Gibt es was Neues?“: `{messages, text}` |
| `texts(zustand, sprache)` | `{farewell, report, logbook}` |
| `validateFacts(roh)` | geprüfte Planerfakten oder `null` |

- **Auftrag:** `{seed, incident, facts?, language: 'de'|'en'}`. `language` ist die Sprache, in der die Mission erzeugt wurde.
- **Ergebnis:** unverändert `outcome()` aus `mission-sar-search-v3-core.js`.
- **Punkt:** `gsKts, aglFt, onGround, simPaused, inMenuOrMap, homeDistanceNm, observedAt`. `homeDistanceNm` ist die Entfernung zum Heimatplatz; ist sie unbekannt, `null` übergeben.
- `observe` und `farewell` liefern `{state, events}`. Ereignisse sind `ground_team` und `farewell`, beide mit fertigem `text: {de, en}`, `messageIds`, `priority` und `validSec`.
- **Status:** `pending`, `found_condition_pending`, `found`, `false_alarm`, `open` (nur nach dem Abschied).

**Geheim** sind `state.hidden`, der Auftrag und das Ergebnis. Nach außen gehen nur Ereignisse, `project`, `news` und `texts`. Diese nutzen nur Freigegebenes, deshalb behauptet vorher auch der Bericht keinen Erfolg.

## Planerfakten

`mission-sar-briefing-core.js` fragt sie nur mit `ideaPrompt(kontexte, verlauf, {aftermath: true})` ab:
`aftermath: {incident: {condition, cause}, noTarget: {resolution}}`.

- `condition`: `well`, `exhausted`, `lightly_injured`, `seriously_injured`. Einen Todesfall gibt es nicht.
- Der Planer schreibt für beide Verläufe und erfährt nicht, welcher zutrifft.
- `validateIdea` behält nur gültige Fakten. Ungültige oder fehlende Teile ersetzt der Kern durch feste Fakten je Anlass.
- Briefing-Auftrag, `sarBriefing`, Stimmenkontext und Verlauf bekommen die Fakten nicht.

## Anschluss (S2)

1. `mission-sar-aftermath-core.js` in `index.html` und `sw.js` **vor** `mission-sar-briefing-core.js` eintragen und die `?v=`-Kennung des Briefing-Kerns erhöhen. Ohne die Datei läuft alles weiter, aber nur mit festen Fakten.
2. In `mission-sar-briefing-browser.js` bei v3-Aufträgen beide `ideaPrompt`-Aufrufe mit `{aftermath: true}` versehen. In `story()` nach `core().mission(...)`:
   `m.sarScenario.aftermath = {incident: i.incident, facts: core().aftermathFacts(i), language}`.
   Nur dort ablegen: `sarScenario` ist schon geheim. In `sarBriefing` und Verträge für die KI gehören die Fakten nicht.
3. Tracker: Sobald `outcome(suchzustand)` da ist, `create({seed: scenario.seed, ...scenario.aftermath}, ergebnis, gespeicherterZustand)`. Zustand mit dem Checkpoint speichern. Nach einem Neustart den gespeicherten Zustand als `vorher` übergeben.
4. Jeden Telemetriepunkt an `observe` geben. `homeDistanceNm` aus Position und Heimatplatz rechnen, nicht aus der Route.
5. Beim Abschied einmal `farewell` aufrufen und dessen Text sprechen. Bericht und Flugbuch danach aus `texts` füllen.
6. Endet die Suche erst durch die Landung, kommt alles beim Abschied.
7. Kein KI-Auftrag, keine Oberfläche und keine Stimme darf `sarScenario` als Ganzes bekommen. Das ist beim Anschluss zu prüfen.

## Verhalten und Startwerte

Alle Werte stehen in `TUNING`.

| Punkt | Startwert |
|---|---|
| Nachrichten | 2 bis 4; die erste nach 2 bis 3 min, bei sehr kurzem Rückflug ab 1 min |
| größter Abstand | 6 min bei genauer Ortung, 9 min bei ungenauer, 14 min sonst |
| frühestes Ergebnis des Teams | 2, 3 oder 5 min nach Suchende |
| genaue Ortung | Direktbestätigung oder höchstens 350 m |
| besserer Zustand bei genauer Ortung | eine Stufe mit 60 %, nach vollständiger Lageaufnahme 80 % |
| offener Ausgang | nur Ziel da und nichts gefunden: 25 % ohne abgesuchte Fläche bis 10 % bei gründlicher Suche |
| Ruhe | am Boden, unter 500 ft über Grund und ab 5 NM vor dem Heimatplatz |
| laufendes Gespräch | hält eine Nachricht höchstens 180 s zurück |

- Reicht die Zeit nicht, werden Nachrichten zusammengefasst. Was unglaubwürdig früh käme, wartet bis zum Abschied.
- Die erste Nachricht hängt nur von der eigenen Meldung ab. Wortlaut und Zeitpunkt sind mit und ohne Ziel gleich.
- Pausen und Lücken über 10 s zählen nicht als Zeit.
- Eine Nachricht gilt mit der Freigabe als bekannt. Geht ihre Ansage verloren, bleibt sie über „Gibt es was Neues?“ abrufbar. Der Abschied nennt immer den Stand.
- Wechselt der Pilot unterwegs die Sprache, lässt der Kern die Planersätze weg oder nennt sie allgemein, statt eine andere Geschichte zu erzählen.

## Anschluss (S3)

- **Planerfakten:** Die Web-Erzeugung fragt sie nur für eine freie Suche ab (`MissionSarFreeSearch.planned()`). Sie liegen in `sarScenario.aftermath` und gehen weder an die Szenen-KI noch an Oberfläche oder Stimme.
- **Laufzeit:** `tracker-mission-sar-v3-task.js` startet das Nachspiel mit dem Ende der Suche, führt es bei jeder Telemetrie weiter und speichert es im Checkpoint der POI-Aufgabe. Ein Neustart auf dem Rückflug setzt fort, ohne eine Nachricht doppelt zu bringen.
- **Nach außen** gehen nur freigegebene Nachrichten: als Ansage, in den Lagezeilen des Gesprächs, im Abschied, im Bericht und im Flugbuch.
