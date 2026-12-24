# Pax-Aufgaben (geplante Aufgaben per Intercom)

Stand 24.12.2026: Missionsantwort v2 mit festen Werkzeugen (Paket M2, noch nicht ausgerollt), davor Tracker v705–v707. Ersetzt die zurückgenommenen „Pax Reminders“ (9ec49e60a/a63da2df2).

Der Pilot gibt dem Passagier über die Intercom frei formulierte Aufträge. Der Pax macht daraus eine Aufgabe:
**Auslöser × Vorlauf × Werkzeugkette**. Er kann Aufgaben ändern und streichen und unterscheidet einmalige
von dauerhaften Aufgaben. Bedienwünsche im Cockpit lehnt er ehrlich ab. Die einzige Ausnahme ist der
Standby-Kanal am Funkgerät, und den stellt er über denselben Weg wie die UI.

## Ablauf mit Missionsantwort v2 (Gemini, Paket M2)

Der Passagier wählt im selben Abruf wie seine Antwort ein Werkzeug mit festen Feldern (`tracker-mission-pax-tasks.js`).
Ja/Nein-Abruf und Planer entfallen. Regeln und Prüfstand: `Freiflug-Passagier Umbauplan.md` §26.17.

- Werkzeuge: `erinnern_zeit`, `erinnern_strecke`, `erinnern_ort`, `erinnern_luftraum`, `erinnern_flugwert`,
  `spritstand_ueberwachen`, `erinnern_wetter`, `aufgabe_streichen`, `nicht_moeglich`. Ändern geht über `aufgabe_nr`.
- `buildPlan` macht aus den Feldern denselben Plan wie der Planer. Prüfen, Speichern, Takt und die gesprochene Bestätigung
  bleiben in `mission-pax-task-engine.js`. Es gibt keine zweite Engine.
- Eine Aufgabe braucht kein Ja, der Pax bestätigt mit Auslöser und Inhalt. Fehlt eine Angabe, fragt er nach.
- Standby stellt er nur nach Rückfrage und Ja, sofort (`standby_frequenz`) wie auch bei einer fälligen Aufgabe mit
  `radio_standby`.
- Schritte 4 (Sprechen) und 5 (Fälligkeit) unten gelten weiter, englische Sätze kommen aber direkt aus dem Code.

## Ablauf auf dem alten Weg

Gilt für OpenAI, ohne Schlüssel, mit KI aus und bis M4 als Rückfall.

1. **Erkennung.** Die Intercom-Antwort kann die stumme Aktion `[AKTION: task]` wählen; die Regel steht in
   `mission-pax-intent-core.js`. Parallel dazu läuft ein kleiner Ja/Nein-Abruf (`detectPrompt`, Flash-Lite,
   JSON-Boolean, höchstens 2 s). Er entscheidet nur dann, wenn die Intercom **keine eigene Aktion** gewählt
   hat. Wählt sie remember, check_radio, look_outside oder eine andere Aktion, gilt diese, und auf den Abruf
   wird nicht gewartet.
   - Grund (Live-Probe 11.12.2026): Die Intercom allein erkannte 8–10 von 12 Aufträgen und sagte sonst nur
     „mach ich“, ohne etwas einzuplanen. Der Abruf allein meldete dagegen Fehlalarme bei Fragen.
     Zusammen ergab das 23/23 in zwei Läufen.
2. **Planer.** `tracker-voice-service.planPaxTask` ist ein Gemini-JSON-Abruf mit `responseSchema` aus
   `mission-pax-task-registry.schema(capabilities)`. Er versucht zuerst Flash-Lite und danach
   gemini-3-flash-preview mit `thinkingLevel: minimal`, je höchstens 5 s. Der Abruf läuft im Hauptprozess und
   erreicht ihn per IPC `planPaxTask`. Bei OpenAI oder ohne Schlüssel ist der Planer nicht verfügbar
   (`planner_unavailable`).
3. **Prüfen und Anlegen.** `mission-pax-task-engine.apply()` prüft den Plan. Unvollständige Pläne führen zu
   einer Rückfrage (`askBackText`), Unerlaubtes zu einer Ablehnung.
   - Eine Frequenz vom Planer gilt nur, wenn sie wörtlich in der Bitte steht. Sonst wird sie nachgeschaut.
   - Wiederholung (`repeat`) gilt nur, wenn die Worte des Piloten zitiert werden. Es gibt keine Wortlisten.
4. **Zusage.** Zusage, Rückfrage oder Absage wird als `pax_query`-Cue mit `fallbackText` und `afterEffectId`
   gesprochen. In englischen Missionen bleibt der Text deutsch und wird im Voice-Layer übersetzt.
5. **Fälligkeit.** `paxTasks.observe()` läuft im Telemetrietakt.
   - Die Laufzeit zählt nur ohne Pause und ohne Menü, höchstens 30 s pro Takt.
   - Fällige Aufgaben kommen in eine Warteschlange mit höchstens 8 Einträgen.
   - Gesprochen wird frühestens 8 s nach der letzten Pax-Rede (gemessen in Beobachtungszeit) und nur, wenn
     `canSpeak()` es erlaubt.
   - Erst danach laufen die Werkzeuge, dann folgt die fällige Ansage (`pax_task_due`).
   - Kann der Pax 3 Minuten Laufzeit lang nicht sprechen, verfällt die Meldung (`PAX_TASK dropped`).
   - Bei einer stummen `task`-Entscheidung spielt kein Füllsatz.

## Bausteine

- **Auslöser.** Welche angeboten werden, hängt von den Fähigkeiten ab (`capabilities`); fehlende Fähigkeiten
  entfernen auch die Schemafelder.
  - `now`, `time`, `clock` (umgerechnet auf Laufzeit), `waypoint` (feuert im Vorlauf oder wenn der Wegpunkt
    schon passiert ist), `destination`. Wegpunkt, Ziel und Routenanteil lösen erst nach dem Abheben aus (Feldtest
    11.12.2026: „10 Min vor Ziel“ kam im Stand)
  - `airspace`: Luftraum voraus; Horizont aus dem Vorlauf, Standard 120 s, höchstens 600 s. Luftrauminfo gibt
    es nur auf Nachfrage.
  - `flight_value`: Höhe, Fahrt usw.
  - `landing`: am Boden nach dem Flug und unter 30 kt, also nach dem Ausrollen und vor dem Abschied an der Parkposition
  - `fuel`: Menge in gal/l/lbs/kg oder Restflugzeit in min. Ohne Zahl fragt der Pax nach. Die Restflugzeit
    kommt aus `createFuelRate` (Fenster 600 s, mindestens 300 s; Nachtanken setzt zurück). Treibstoff dürfen
    alle Pax sehen (User 10.12.2026). Seit v706 auch Prozent der Tankgröße (`fuelMeasure: percent`, „halb voll“ = 50)
    und ein einzelner Tank (`fuelTank: left|right`, sonst `total`). Dafür liest der Tracker die optionalen
    SimVars FUEL TOTAL/LEFT/RIGHT CAPACITY und FUEL LEFT/RIGHT QUANTITY (PA-24: Flügel- plus Spitzentank je Seite).
    Meldet das Flugzeug keine Einzeltanks oder Tankgrößen, fragt der Pax ehrlich nach einer Menge
    (`fuel_tank_unavailable`, `fuel_capacity_unavailable`). Endurance gilt immer für alle Tanks.
    Seit v707 gibt es `fuelMeasure: imbalance`, den Unterschied zwischen linkem und rechtem Tank, Standard in Gallonen.
    Er gilt in beide Richtungen, weil der Planer die Seite oft verwechselte; die Meldung nennt beide Tankstände.
  - `weather`: rain, snow, cloud, poor_visibility, strong_wind aus Sim-Variablen. Vereisung gibt es nicht,
    weil es keine Sim-Variable dafür gibt.
  - `route_fraction`
  - `place`: ein gesuchter Ort mit Koordinaten, im Umkreis oder mit Vorlauf in Minuten oder Meilen (nur v2)
  - `line`: Fluss, Straße oder Landesgrenze beim Überfliegen, dieselbe Erkennung wie bei Maren (`tracker-overflight.js`),
    ohne Vorlauf (nur v2)
- **Werkzeuge.**
  - `remind`
  - `radio_lookup`: Funk-Liste aus dem EFB
  - `radio_standby`: über `tunePaxRadio` → cockpitTools `radio_tune` slot standby; nur COM 118–136,99;
    Auswahl über `pickStandbyFrequency`. Im v2-Weg wird daraus erst eine Rückfrage
  - `manifest_lookup`, `mission_status`, `nearest_airports`
  - `look_outside` ist in v1 aus.

## Tankanzeige im Gespräch

Fragt der Pilot nach dem Treibstoff, schaut der Pax per Blick `check_fuel` auf die Tankanzeige: Menge und, sobald im
Flug gemessen, die Restflugzeit beim jetzigen Verbrauch (Feldtest 11.12.2026: ohne Blick suchte er im Manifest).

Seit v706 nennt die Tankanzeige auch den Füllstand in Prozent und, wenn das Flugzeug sie meldet, den linken und rechten Tank.

## Verlorene Fragen („nicht verstanden“, v706)

Feldtest 11.12.2026: Unter Last ging eine Intercom-Frage manchmal verloren, und der Pax schwieg. Seit v706 gilt:

- Freie Fragen (`pax_free_question`) prüfen die Missionsrevision nicht mehr. Mission und Lauf müssen weiter stimmen.
  Die Antwort hängt nicht am Missionsstand. Der Desktop versucht es bei einem Revisionskonflikt trotzdem bis zu dreimal.
- Ging die Frage trotzdem verloren, reicht `tracker-pax-speech.js` das Intent `pax_not_understood` ein. Gründe dafür sind
  Revisionskonflikt, Erkennung fehlgeschlagen oder zu spät, oder ein Fehler. Der Pax sagt dann einen festen Satz
  (`PAX_FIXED_PHRASES.not_understood`). Kam die Frage, während er noch sprach, sagt er `say_again`.
- Der Satz kommt ohne KI-Text. Er wird je Stimme auf dem PC gespeichert (Füllsatz-Speicher) und zusammen mit dem
  ersten Füllsatz vorbereitet. Log: `VOICE_PHRASE`, `PAX_NOT_UNDERSTOOD`, `PAX_SPEECH_NOT_UNDERSTOOD`.
- In diesen Fällen bleibt der Pax still: bei Stille, Rauschen oder nichts erkannt, bei geschlossener Frage, ohne Pax und bei
  schweigendem Pax (Abwehr). Der Adapter lässt höchstens alle 15 s eine solche Meldung zu.

## Am Boden vor dem Start (v706)

Timer laufen auch am Boden, sobald der Pax sitzt (User 11.12.2026). Die Bodentelemetrie vor dem Start
(`paxPreflightTelemetry`) speist nur die Aufgabenlogik und die Tankanzeige, den Flugschreiber nicht.
- Die Mission nimmt vor dem Start neben der freien Frage auch `pax_task_due` an (`mission-execution-core.js`).
- Die Sprachausgabe lässt beide für den sitzenden Pax zu: Scope `flight` mit `allowInactive` in
  `tracker-mission-voice-scope.js` und Sitz-Ausnahme in `tracker-mission-boarding-voice.js`.
- Bis v706 nahm die Mission freie Fragen vor dem Start an (seit v691), die Sprachausgabe schloss sie aber still ab.
- Strecken-Auslöser bleiben bis zum Abheben gesperrt.

## Speicher und Datenschutz

- `pax-notes/pax-tasks.json` enthält `{runId, t, engine}` und wird höchstens alle 15 s geschrieben.
  Die Aufgaben überstehen einen Tracker-Neustart im selben Lauf und werden beim Missionsende gelöscht.
- Logs (`PAX_TASK plan|due|spoken|detect|planner|radio_standby`) enthalten nur Zustände, Zahlen und Modelle.
  Worte des Piloten, Koordinaten und Namen kommen nie in die Logs.

## Akzeptierte Modellschwächen

- Die Zusage sagt manchmal „ist eingestellt“, bevor der Standby wirklich gesetzt ist.
- „Behalt den Sprit im Auge“ ändert gelegentlich eine bestehende Aufgabe, statt eine neue anzulegen.
- Ein Planer-Wert „kein Auftrag“ wurde erprobt und verworfen: Er schluckte Sofort-Bitten.

Solche Ausreißer korrigiert der Pilot per Intercom. Wir schärfen dafür keine Prompts nach.

## Backlog

- Instrumentenüberwachung (Ladedruck, Fuel Flow)
- `look_outside` als Werkzeug
- Desktop-Hinweis „Der Pax antwortet noch“

## Prüfstand und Tests

- Tests:
  - `mission-pax-task-engine.test.js`
  - `tracker-mission-pax-actions.test.js` (v2: jede Aufgabenart, Standby, Ja/Nein, Neustart, Englisch)
  - `tracker-pax-tasks-store.test.js`
  - Pax-Aufgaben-Fälle in `tracker-voice-service.test.js`, `tracker-pax-lookups.test.js` und
    `tracker-mission-execution-runtime.test.js`
- Trockenläufe und Live-Proben liegen lokal unter `analysis/pax-task-lab-2026-12-10/` (nicht committet).

## Feldtest 11.12.2026 abends (v706)

- **Frequenz-Bitte an alte Aufgabe gehängt:** Der Planer machte aus „Frequenz von Winzeln ins Standby“ eine Änderung
  (`op=change`) der offenen 3000-ft-Erinnerung.
  - Regel jetzt: `op=change` nur, wenn der Pilot ausdrücklich eine seiner Aufgaben anders haben will; ein ähnliches
    Thema allein ist eine neue Aufgabe.
  - Auslöser und Zeitpunkt kommen nur aus seinen jetzigen Worten; ohne Zeitpunkt gilt `trigger=now`.
  - Frequenz-Bitten gehen immer in den STANDBY-Slot. Vorher wurde „Stell COM2 auf …“ einmal als Cockpit-Bedienung
    abgelehnt.
  - Probe: 9/9 Frequenz-Bitten sofort und neu. Echte Änderungen 6/6 und Streichen 3/3 weiter richtig.
- **Antwort nach dem Füllsatz fehlte (Rucksack):** Der TTS-Abruf hing still über 75 s. Intercom-Antworten haben jetzt
  15 s je Versuch. Danach kommt ein zweiter Versuch mit demselben Modell, damit die Bibliotheksstimme bleibt; erst dann
  kommen andere Modelle. Log `VOICE_TTS_ATTEMPT … status=timeout intercom=1`.

## Feldtest 11.12.2026 spät (v707)

- **„Frequenz eindrehen“ abgelehnt:** Der Planer lehnte ab (`not_possible`); der Pax sagte „Eindrehen musst du selbst“.
  - Funkzeile jetzt: „Soll eine Frequenz eingestellt werden, legst du sie in den STANDBY-Slot“.
  - Der Hinweis zur Spracherkennung nennt auch falsch erkannte Namen (STT hörte „Winsen“ statt „Winzeln“).
  - Probe: 6/6 Standby, der Ort wird teils aus der Route richtig gestellt.
- **„Na gut, dann mach das bitte“ ohne Bezug:** Der Planer sah nur diesen Satz und legte eine leere Sofort-Erinnerung an.
  Die spätere Meldung behauptete dann, die Frequenz liege im Standby.
  - Der Planer bekommt jetzt die letzten drei Intercom-Wechsel der letzten 10 min (`talkText`).
  - Probe: 9/9 Funk-Aufgabe mit Lookup und Standby.
- **„Moment, ich rede noch“ fiel weg:** Solange eine Pax-Antwort aussteht, sperrt die Mission `pax_weather`, und damit
  auch `pax_not_understood` (`mission_intent_not_allowed_in_state`). Gerade dann soll der Hinweis aber kommen.
  - Der Hinweis hat jetzt ein eigenes Tor: Mission aktiv, kein Abschied.
- **Google-Störung ab 11:18Z:** TTS und STT liefen bei allen Modellen in Zeitlimits, ohne HTTP-Fehler (kein 429).
  - Das war kein Kontingent-Limit.
  - Die Desktop-Meldung „überlastet“ ist `stt=busy` (Zeitlimits).
