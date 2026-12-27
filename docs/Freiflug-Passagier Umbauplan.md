# Freiflug-Passagier · Umbauplan

15.12.2026 · Entwurf zur Freigabe · Basis `0f0a56b6f` (Tracker v714 Alpha)

Sicherung des bisherigen Stands: `archive/companion-v714-2026-12-15/` und lokaler Tag `archive/companion-v714-2026-12-15`. Bewertung und Feldbefunde: `docs/Technische Befunde.md`, Einträge vom 15.12.2026.

## 1. Ziel

Ein individueller Passagier fliegt im Freiflug mit. Man unterhält sich natürlich mit ihm. Aus dem Gespräch heraus löst er Aktionen aus und versteht Korrekturen und geänderte Absichten.

- Er kann alles, was der Missions-Pax kann: Tank, nächste Plätze, Funkliste, Standby-Frequenz, Merken, Aufgaben, Rausschauen, Verkehr beobachten, Wetter.
- Der laufende Flug lässt sich frei gestalten. Fragt der Pilot „Wohin?“, macht der Pax einen Vorschlag aus seinen Interessen und dem Gedächtnis. Schlägt der Pilot etwas vor, geht der Pax darauf ein. Ein gewähltes Ziel erscheint als Marker. Direct-To gibt es nur nach eigener Bestätigung.
- Ein späterer Flug lässt sich verabreden. Er erscheint in der App bei den Missionsvorschlägen, wie Folgemissionen.
- Es gibt drei Gedächtnisstufen. Kurz gilt für das Gespräch, mittel für den ganzen Flug, lang für die gesamte Zusammenarbeit. Gemeinsame Ausflüge bleiben in Erinnerung, und eine freundschaftliche Beziehung wächst mit.
- Je nach Einstellung meldet sich der Pax von selbst. Er reagiert auf die Umgebung, passend zu Charakter und Interessen, und hält Ausschau nach Verkehr.
- Der Pax hat Wissen über Orte am Boden: lokale Daten, Wiki und optional Google-Suche. Bei Bedarf „schlägt er nach“, mit einem Füllsatz.
- **Es muss sich natürlich anfühlen und bei Werkzeugaufrufen robust sein.**

## 2. Lehren aus v712 bis v714

| Befund | Beleg | Konsequenz für den Umbau |
|---|---|---|
| Antwort und Gedächtnis hingen in einem Aufruf zusammen. Ein Fehler im Datenteil verschluckte die Antwort, führte zu falschen Zusagen oder zu Rückfrage-Schleifen. | v712 `invalid_reply`, v713 Zusage ohne Wirkung, v714 dreimal `unconfirmed_decision` im Feld | **Die Sprache hängt nie an der Gültigkeit eines Datensatzes.** |
| Wörtliche Zitatbeweise für Smalltalk-Daten (Stimmung, Thema) | G6 bis G10: 15/20, viele verworfene Züge | Folgenarme Daten werden ohne Zitat übernommen. Für Folgenreiches gilt Vorlesen und Bestätigen statt Zitat. |
| Rund 30 Schalter und rund 100 Regex entschieden, wer einen Beitrag beantwortet | `ask()` mit 311 Zeilen, `recallQuestion`, `wish`, `alternative` | Der Gesprächszustand entscheidet, nicht Wortmuster. Ein einziger Antwortweg. |
| Ein starrer Rahmen („Gast, Cockpit allein Pilot“) prägte jede Antwort | Feldtest 08:19: „Wohin?“ wurde abweisend beantwortet | Persona und Beziehung kommen zuerst. Grenzen stehen als Werkzeugrechte im Code, nicht als Prosa im Prompt. |
| Das Missions-Intercom erreicht 23/23 Aufträge | `docs/Pax Tasks.md`: Antwort mit stummer Aktion, Ja/Nein-Abruf, getrennter Planer mit Schema | Dieses Muster weiterentwickeln, nicht neu erfinden. |
| Grüne Tests, aber Fehler im Feld | Die Tests nutzen erfundene Modellantworten | Jede Etappe braucht einen Satzkorpus mit echten Abrufen und eine Mindestquote vor dem Build. |
| `-erkannt.txt` zeigte leer, Modell und HTTP-Status fehlten im Log | Feldtest v714 | Diagnose zuerst reparieren (Etappe 0). |

## 3. Leitprinzipien

1. **Antwort zuerst.** Jeder erkannte Beitrag bekommt eine hörbare Antwort. Scheitert ein Werkzeug, sagt der Pax das ehrlich.
2. **Das Modell schlägt vor, der Tracker entscheidet.** Lesende Werkzeuge laufen sofort. Wirkende Werkzeuge (Ziel, Direct-To, Standby, Aufgabe, späterer Ausflug) erzeugen einen Vorschlag. Diesen liest der Pax vor, und erst ein zu genau diesem gehörten Vorschlag passendes Ja führt ihn aus. Damit sind die Regeln vom 14.12. erfüllt: Semantik allein löst keine Aktion aus, die Autorisierung kommt aus dem Dialogzustand.
3. **Ein Dialogzustand, ein Besitzer.** Frei, wartet auf Bestätigung (mit Vorschlags-ID und Ablauf), Ruhe, schaut nach. Wer einen Beitrag beantworten darf, ergibt sich aus diesem Zustand.
4. **Prompts schlank halten.** Keine Beispielsätze, keine Verbotskataloge. Rechte und Grenzen setzt der Code durch Werkzeuge, die angeboten werden oder fehlen.
5. **Gemeinsame Werkzeuge mit dem Missions-Pax.** Ein Werkzeugkasten, zwei Nutzer. Freiflug und Mission unterscheiden sich nur in den Fähigkeiten (`capabilities`).
6. **Modellschwächen akzeptieren.** Ausreißer korrigiert der Pilot im Gespräch. Kein endloses Nachschärfen der Prompts.

## 4. Zielarchitektur

### 4.1 Ein Gesprächszug

```
PTT → STT ─┬─► Antwortzug (Gemini, Function Calling, Persona, Kurzverlauf, Flugzustand)
           │      ├─ nur Text                         → TTS → abspielen
           │      ├─ lesende Werkzeuge (parallel)     → Füllsatz sofort → Daten → zweiter Abruf → TTS
           │      └─ wirkende Werkzeuge               → Vorschlag registrieren → Vorlese-Frage → TTS
           └─► Gedächtnisauszug (parallel, Flash-Lite, Schema, stumm)
                  → Stimmung, Themen, Fakten, Vorlieben → nach vollständiger Wiedergabe übernommen
```

- **Antwortzug:** ein `generateContent`-Abruf mit Werkzeugdeklarationen (`tool_choice` auto). Laut Doku kann Gemini mehrere Funktionen in einem Zug aufrufen. Die Werkzeugliste kommt aus dem Dialogzustand. Im Zustand „wartet auf Bestätigung“ gibt es zusätzlich `bestaetigen`, `ablehnen` und `aendern` mit fester Vorschlags-ID. Liefert das Modell Text und keinen Aufruf, wird der Text gesprochen.
- **Lesende Werkzeuge:** Der feste Füllsatz pro Stimme ist schon vorhanden (`PAX_LOOKUP_FILLERS`) und läuft sofort. Die Daten gehen als Funktionsergebnis zurück, der zweite Abruf formuliert die Antwort. Thought-Signaturen gibt der Tracker unverändert zurück, denn das fordert die Doku für zustandslose Mehrschritt-Abrufe.
- **Wirkende Werkzeuge:** Der Tracker validiert die Argumente: Ort auflösbar, Frequenz im Bereich, Ziel eindeutig. Dann erzeugt er einen Vorschlag mit ID, Inhalt und Ablaufzeit und liest ihn vor. Kommt die Frage ganz zu Ende, wartet der Zustand auf Bestätigung. Abbruch, Themenwechsel, Ablauf, Profil- oder Missionswechsel verwerfen den Vorschlag. Zu einem Ja, Nein oder einer Änderung führt nur der Werkzeugaufruf im Folgezug mit dieser ID. Eine Änderung erzeugt einen neuen Vorschlag statt einer Rückfrage-Schleife.
- **Rückfall:** Scheitert der Antwortzug technisch (Zeitlimit, 5xx, kein Inhalt), folgt ein einfacher Textabruf ohne Werkzeuge. Ist ein Vorschlag offen, stellt der Pax die feste Frage nach Wiederholung höchstens einmal. Beim zweiten Mal antwortet er frei und lässt den Vorschlag fallen.
- **Gedächtnisauszug:** läuft parallel und blockiert die Sprache nie. Er schreibt erst nach vollständiger Wiedergabe der Antwort. Ohne Zitatpflicht für folgenarme Einträge. Eine Korrektur ersetzt den Eintrag mit derselben ID.

**Vergleich vor der Festlegung (Etappe 1):** Variante B (natives Function Calling, oben) gegen Variante A (das Missions-Muster aus Antwort mit `[AKTION]`-Zeile, Ja/Nein-Abruf und getrenntem Planer). Messgrößen sind Treffer, Fehlalarme, Zeit bis zum ersten Ton, Kosten und die Übereinstimmung von gesprochener Zusage und tatsächlicher Aktion. B ist bevorzugt, weil Worte und Aktion aus demselben Abruf kommen. A ist im Feld belegt und bleibt der Rückweg.

### 4.2 Werkzeugkasten (gemeinsam mit dem Missions-Pax)

Aus `mission-pax-intent-core.js`, `tracker-pax-lookups.js`, dem Pax-Aufgaben-Modul und `tracker-pax-traffic-spotter-core.js` einen Baustein `pax-toolbox` lösen. Die Mission bindet ihn mit Missionsfähigkeiten ein, der Freiflug ohne Manifest und Missionsstatus.

| Werkzeug | Art | Freiflug | Quelle heute |
|---|---|---|---|
| Tank (`check_fuel`) | lesend | ja | Pax-Lookups |
| Nächste Plätze (`check_nearest`) | lesend | ja | Pax-Lookups |
| Funkliste (`check_radio`) | lesend | ja | Pax-Lookups, EFB-Funkliste |
| Standby-Frequenz | wirkend | ja, mit Vorlesen | Pax-Aufgaben, `tunePaxRadio` |
| Merken / Notiz | wirkend, folgenarm | ja | Pax-Notizen |
| Aufgabe später (Auslöser) | wirkend | ja, ohne Missionsauslöser | Pax-Aufgaben-Engine |
| Rausschauen (`look_outside`) | lesend | ja | Umgebungsspeicher |
| Verkehr beobachten | wirkend, folgenarm | ja | Verkehrs-Spotter |
| Wetter jetzt | lesend | ja | `tracker-pax-weather-facts.js` |
| Ortswissen (`ort_nachschlagen`) | lesend, langsam | neu | Wiki-Kette, siehe 4.6 |
| Zielidee (`ziel_vorschlagen`) | lesend | neu | POI-Vorrat G14a |
| Ziel für heute (`ziel_setzen`) | wirkend | neu | Marker, Direct-To getrennt |
| Späterer Ausflug (`ausflug_planen`) | wirkend | ja | Ideenliste C12.5 |
| Ruhe / weiterreden | Zustand | ja | Dialogzustand |
| Erinnerung abrufen | lesend | ja | Langzeitgedächtnis, Flugbuch |

### 4.3 Gedächtnis in drei Stufen

| Stufe | Inhalt | Lebensdauer | Speicher |
|---|---|---|---|
| Kurz | letzte 6 bis 8 gehörte Wechsel, offener Vorschlag | Gesprächspause bis 15 min | RAM |
| Flug | Absichten (Ziel, Überflug, Bodenplan), angekündigte Erzählungen, Stimmung, besprochene Orte, Ereignisse aus Telemetrie | bis Flugende, übersteht Pause und Menü | RAM, optional Datei für Absturz/Neustart |
| Lang | Fakten über den Piloten, Vorlieben, gemeinsame Orte und Ausflüge (belegt), Erlebnisse und Fiktion getrennt, Beziehungswerte | dauerhaft je Pilot und Profil | bestehende `companion-memory`-Dateien |

- **Flugende-Rückblick:** Ein Hintergrundauftrag verdichtet das Fluggedächtnis zu wenigen Langzeiteinträgen. Beispiele: ein neues Interesse, ein gemeinsamer Ort, eine offene Geschichte. Das ersetzt die viele Einzelschreiberei während des Flugs. Ansehen und Löschen wie heute.
- **Beziehung:** Kleine Zähler und Werte, die der Code pflegt: gemeinsame Flüge, Stunden, zuletzt geteilte Themen, letzte Begegnung. Sie wirken sanft auf Ton und Anrede, ohne Prompt-Regeln pro Fall.
- **Belege bleiben getrennt:** Gemeinsame Flugereignisse kommen nur aus Flugbuch und Telemetrie. Fiktion, Wünsche und Pilotenaussagen sind keine Belege. Diese Stärke aus v712 bleibt erhalten.

### 4.4 Den laufenden Flug gestalten

1. **Vorrat im Hintergrund (G14a):** POI-Vorrat bis 60 NM im Planer-Prozess. Kein Dateiscan im Gesprächspfad. Interessen und Gedächtnis bestimmen die Rangfolge.
2. **„Wohin?“:** Das Modell ruft `ziel_vorschlagen` auf. Der Tracker gibt höchstens drei passende Orte als Daten zurück, und der Pax schlägt einen davon persönlich vor. Die Liste steht nie dauerhaft im Prompt, denn G12 hat gezeigt, dass Ideen sonst ungefragt auftauchen.
3. **Wahl und Korrektur:** Stimmt der Pilot zu oder nennt einen anderen Ort, folgt `ziel_setzen`. Der Tracker löst den Ort auf, liest den Vorschlag vor und setzt nach dem Ja einen Marker in App und EFB. Direct-To folgt als eigener Vorschlag nach dem Muster von `map-direct-to-core.js`.
4. **Unklares Ziel:** Kann der Tracker den Ort nicht auflösen, bleibt die Absicht als Text im Fluggedächtnis. Der Pax rät keine Koordinaten.

### 4.5 Späteren Flug verabreden

`ausflug_planen` mit Start, Ziel und Anlass schreibt nach dem Ja in die bestehende Ideenliste (C12.5, `pax-companion-ideas.js`). **Neu:** Diese Einträge erscheinen in der App bei den Missionsvorschlägen. Dafür prüfen, wie `mission-followup.js` Folgemissionen anbietet, und eine gemeinsame Vorschlagsquelle schaffen, statt einer eigenen Liste. Fliegt man den Ausflug später, verknüpft die Ausflugsaufzeichnung (`tracker-companion-outings.js`) Start und Landung mit dem Eintrag.

### 4.6 Ortswissen und „Nachschlagen“

Die Abfrage läuft in einer festen Reihenfolge:

1. **Lokale Kartendaten:** Name, Art, Entfernung, Richtung. Das ist sofort da.
2. **Vorab-Abruf entlang der Flugrichtung:** Für markante Orte voraus Wiki-Kurzfakten im Hintergrund laden. Die vorhandene Auflösung in `mission-sightseeing-context-core.js` und `app.js` (`_resolveEducationalPoiContext`) wird dafür zu einem gemeinsamen Baustein. Objekt-ID und Koordinaten haben Vorrang, Sprachversion mit Rückfall auf Englisch.
3. **Nachschlagen auf Frage:** Fehlt Wissen, ruft das Modell `ort_nachschlagen` auf. Der Füllsatz kommt sofort, danach Wiki und bei Bezahltarif optional Google-Suche.
4. **Google-Suche:** Laut Preisseite ist sie im kostenlosen API-Tarif für die 3.x-Textmodelle **nicht verfügbar**. Im Bezahltarif sind 5.000 Anfragen pro Monat frei, danach 14 $ pro 1.000. Deshalb nur als zuschaltbare Option, Wiki bleibt die Grundlage.

Ortsfakten sind Daten, keine Anweisungen und keine gemeinsamen Erlebnisse. Sie sind an Ort und Flug gebunden und verfallen bei Zielwechsel.

### 4.7 Eigeninitiative

Die vorhandenen Bausteine `tracker-companion-lookout.js`, `-initiative.js` und `-relevance.js` sowie der Verkehrs-Spotter bleiben. Neu ist, dass die Eigeninitiative über denselben Antwortzug spricht, ohne Werkzeugrechte und mit dem Fluggedächtnis. So kennt sie Ruhe, offene Vorschläge und Gesprächsthemen. Sprechbudget nach Einstellung, Funk und PTT haben Vorrang.

## 5. Gemini-Funktionen (Stand Herstellerdoku 15.12.2026)

| Funktion | Nutzen hier | Bewertung |
|---|---|---|
| [Function Calling](https://aistudio.google.com/docs/function-calling), mehrere Aufrufe pro Zug | Antwort und Aktionen aus einem Abruf, mehrere Werkzeuge gleichzeitig | **Kern von Variante B.** Thought-Signaturen zurückgeben. Text vor einem Werkzeugaufruf kann laut Doku zu Fehlern führen: nicht sprechen, nur die finale Antwort. |
| Function Calling plus [Structured Output](https://aistudio.google.com/docs/structured-output) (Gemini 3) | Werkzeugargumente sind schemagebunden | Werkzeugargumente reichen meist. Den Gedächtnisauszug als eigenes Schema. |
| Paralleler zweiter Abruf | Gedächtnisauszug neben der Antwort, ohne Wartezeit | Ja, mit Flash-Lite. Kosten pro Zug etwa +1 kleiner Abruf. |
| [Google Search Grounding](https://aistudio.google.com/docs/google-search) | Ortswissen | Im kostenlosen Tarif nicht für 3.x-Textmodelle. Nur optional im Bezahltarif. |
| URL Context | gezielte Wiki-Seite lesen lassen | Laut Doku im kostenlosen Tarif nutzbar. Gegen direkten Wiki-Abruf vergleichen. |
| Streaming (`streamGenerateContent`) | Zeit bis zum ersten Ton verkürzen, TTS satzweise starten | Für die Antwort prüfen. Werkzeugaufrufe kommen getrennt vom Text. |
| [Live API](https://aistudio.google.com/docs/live-api) (gemini-4-live, gemini-3.8-live) | Audio rein und raus in einer Sitzung, asynchrone Werkzeuge (`NON_BLOCKING`), Dazwischenreden, Google-Suche, laut Doku Ein- und Ausgabe im Free Tier kostenlos | **Später eigener Versuch.** Würde STT/TTS, Stimmenbibliothek, PTT-Ablauf und den OpenAI-Weg ersetzen. Sitzungen nur 15 min ohne Fortsetzungsmechanik. Großes Potenzial für Natürlichkeit, aber zu groß für den ersten Schritt. |
| Temperatur | — | Laut Doku bei Gemini 3+ veraltet und ignoriert. Die 0,2 aus v712 hatten vermutlich keine Wirkung. Prüfen und nicht mehr setzen. |
| Thinking-Stufen | Planung im Hintergrund | Antwortzug minimal oder niedrig, Planer und Flugende-Rückblick höher. |
| Caching | lange Persona und Werkzeug-Präfixe | Explizites Caching bei 3.8 Flash im Bezahltarif. Erst bei messbarem Vorteil. |

Kosten: 3.8 Flash verdoppelt seinen Preis am 01.01.2027. Vor dem Ausrollen pro Flugstunde rechnen (Abrufe pro Zug × Züge pro Stunde).

## 6. Was vom bisherigen Code bleibt

**Bleibt (weiterverwenden):** `pax-companion-profile-core.js` und die Profile, `tracker-voice-service.js` mit dem Modellrouter, `tracker-companion-memory.js` und `-experiences.js` (sicheres Schreiben, Reset), `-outings.js` (Start- und Landungsbeleg), `-lookout.js`, `-initiative.js`, `-relevance.js`, `-planner.js` (Prozess), `-research.js`, `-destinations.js`, `-ideas.js` (Speicherteil), `-cloud.js`, `-selection.js`, `-help.js`, `tracker-pax-guard-core.js`, Web-Editor `pax-companion-*`.

**Wird ersetzt:** Zuteilung in `tracker-companion-runtime.js` (`ask()`), `-flight-memory.js`, `-flight-rules.js`, `-plan-turn.js`, `-conversation.js` (geht im Dialogzustand auf), Dialogteile von `-ideas.js`, `-suggestion.js`, `-memory-dialog.js` und `-followup.js` sowie die Regex-Erkennung in `-outings.js`.

**Neu:** `pax-toolbox` (gemeinsam), `companion-dialog-state`, `companion-turn` (Antwortzug mit Werkzeugen), `companion-memory-extract`, `companion-flight-state`, `place-knowledge`.

Der neue Weg läuft hinter einem Schalter „Neuer Gesprächskern (Test)“. Der v714-Weg bleibt bis zum erfolgreichen Feldtest der Rückfall.

## 7. Etappen

Jede Etappe hat einen Satzkorpus und eine Mindestquote mit echten Abrufen vor dem Build. Grundlage sind die Wortlaute aus den Feldtests und G4 bis G13, je Fall mit Gegenproben bei gleichem Wortlaut in anderer Lage. Das API-Budget wird vorab mit dem User abgestimmt.

| Etappe | Inhalt | Fertig, wenn |
|---|---|---|
| **0 Diagnose** | Erkannten Text an Desktop zurückgeben (`-erkannt.txt`), Modell, Status und Dauer pro Abruf im Log (ohne Inhalte), Zeitlimits je Abruf | Ein Feldlog erklärt jeden Zug ohne Rätselraten |
| **1 Probe A gegen B** | Prüfstand mit Korpus: Smalltalk, Auskunft, Funk, Aufgabe, Ziel, Korrektur, Ablehnung, kurzes Ja ohne Bezug, Ruhe | Entscheidung belegt: ≥ 95 % richtige Werkzeugwahl, ≤ 2 % Fehlalarme, keine Zusage ohne Aktion |
| **2 Gesprächskern** | Dialogzustand, Antwortzug, Rückfall, Kurzgedächtnis, Ruhe und Weiterreden, Eigeninitiative über denselben Weg | Feldtest: jeder erkannte Beitrag hörbar beantwortet, Ruhe zuverlässig |
| **3 Werkzeugkasten** | `pax-toolbox` herauslösen, Mission unverändert grün; Freiflug: Tank, Nächste, Funk, Standby, Merken, Aufgaben, Rausschauen, Verkehr, Wetter | Mission-Tests grün, Freiflug-Korpus erfüllt Quote |
| **4 Gedächtnis** | Fluggedächtnis, paralleler Auszug, Flugende-Rückblick, Beziehungswerte | Korrektur und Widerruf richtig über 25 min, Reset vollständig |
| **5 Ortswissen** | Wiki-Baustein, Vorab-Abruf voraus, Nachschlagen mit Füllsatz, optional Suche | Antwort auf „Was ist das da unten?“ in ≤ 4 s mit Quelle oder ehrlichem „weiß ich nicht“ |
| **6 Flug gestalten** | POI-Vorrat G14a, Zielvorschlag, Ziel setzen und Marker, Direct-To-Vorschlag | Vorschlag, Wahl, Korrektur und Ablehnung gemäß Korpus, keine ungefragten Ziele |
| **7 Späterer Ausflug** | Planung per Gespräch, Anzeige bei den Missionsvorschlägen der App, Verknüpfung beim Fliegen | Eintrag erscheint in der App, Landung wird zugeordnet |
| **8 Live-API-Testlauf** | Getrennter Prototyp mit Sprache rein und raus, asynchronen Werkzeugen und Dazwischenreden. Läuft vor dem ersten Ausliefern des neuen Kerns (User 15.12.2026) | Vergleich von Natürlichkeit, Latenz, Kosten und Robustheit mit Weg B |

Die Etappen 2 und 3 sind das Fundament. Ab dort ist jede Etappe für sich auslieferbar. Vor dem ersten Ausliefern läuft der Live-API-Testlauf (Etappe 8) als Vergleich. Latenz und Mainloop (Abschnitt 8) gehören zu jeder Abnahme.

## 8. Latenz und Mainloop

Der Gesprächsfluss hängt an der Zeit vom Loslassen der Sprechtaste bis zum ersten Ton. Der Tracker-Hauptloop ist schon an der Grenze. Beides sind Abnahmekriterien jeder Etappe, nicht Nacharbeit.

**Zielwerte** (gemessen ab PTT-Ende, Desktop-Zeitstempel):

| Fall | p50 | p95 |
|---|---|---|
| Gespräch ohne Werkzeug | ≤ 2,5 s | ≤ 4 s |
| Füllsatz bei Auskunft | ≤ 1,2 s | ≤ 2 s |
| Auskunft komplett (nach Füllsatz) | ≤ 4 s | ≤ 6 s |
| Bestätigungsfrage nach wirkendem Werkzeug | ≤ 3 s | ≤ 4,5 s |

Heute (Feldtest v714): Erkennung etwa 1–1,3 s, Text etwa 0,8 s, TTS etwa 2,5–3 s. Der größte Block ist also die Sprachausgabe. Gesamt bis zum ersten Ton etwa 4–5 s.

**Schneller werden:**

1. **TTS satzweise.** Den Antworttext streamen (`streamGenerateContent`), den ersten Satz sofort zur Sprachausgabe schicken, die weiteren nachreichen. Erwartet: 1,5–2 s weniger bis zum ersten Ton. Größter Hebel.
2. **Vorbereiteter Kontext.** Persona, Werkzeugdeklarationen und Beziehungsdaten bleiben als fester Präfix gleich. Implizites Caching kann greifen, und es entsteht keine Prompt-Bauarbeit pro Zug. Den Flugzustand (Phase, Ort, nahe POIs, Wetter, Tank, Verkehr) hält der Companion-Prozess laufend als kompakten Schnappschuss, statt ihn pro Frage zu sammeln.
3. **Vorab geladenes Wissen.** POI-Vorrat und Wiki-Kurzfakten für Orte voraus liegen bereit. Die Frage „Was ist das da unten?“ braucht dann meist keinen Netzabruf, sondern nur den Antwortzug.
4. **Feste Sätze aus dem Speicher.** Füllsätze, „nicht verstanden“ und Rückfragen sind je Stimme vorab gesprochen (vorhanden für Missionen, für den Companion mitnutzen).
5. **Prüfen in Etappe 1:** Audio direkt an den Antwortzug statt erst STT. Gemini nimmt Audio als Eingabe an. Das spart einen Netzweg (etwa 1 s). Das Transkript für Verlauf und Log liefert dann ein Feld der Antwort oder ein paralleler STT-Abruf, der nicht auf dem Weg zum Ton liegt. Messen, ob Erkennungsqualität und Werkzeugwahl gleich bleiben.
6. **Kein serielles Warten.** Gedächtnisauszug, Wissensvorrat und Planung laufen parallel und nie vor der Antwort.

**Mainloop entlasten:**

- **Eigener Companion-Prozess** nach dem Muster des Planungsprozesses. Er hält Dialogzustand, Gedächtnis, POI-Vorrat, Wiki-Cache und Prompt-Bau, und dort laufen die KI-Abrufe samt JSON-Verarbeitung. Der Hauptprozess schickt einen kleinen Telemetrie-Schnappschuss (etwa 1 Hz, wenige Felder) und Audiodaten, nimmt die fertige Wiedergabe entgegen und führt wirkende Werkzeuge aus (Funk über die Cockpit-Tools). Die Entscheidung über Effekte, Sitzung und Priorität von Funk und Warnungen bleibt im Hauptprozess (siehe `docs/Intercom Prozesseinschaetzung.md`).
- **Keine synchronen Dateizugriffe** im Hauptprozess für Gedächtnis, POI oder Wiki. Große Audiopuffer nur einmal kopieren.
- **Messen statt raten.** Das vorhandene `TRACKER_TELEMETRY_DELAY` (Loop-Verzögerung) und neue Zugzeiten (PTT-Ende → Text → erster Ton) je Etappe mit und ohne Companion vergleichen. Abnahme: Der Companion erhöht die p99-Loop-Verzögerung im Hauptprozess um höchstens 20 ms, und Telemetrieabstände bleiben unverändert.
- Der Prozessumzug kommt in Etappe 2 zusammen mit dem neuen Gesprächskern, weil dort ohnehin neu geschnitten wird.

## 9. Entscheidungen des Users (15.12.2026)

1. Plan und Reihenfolge sind freigegeben.
2. Bis zu 300 Textabrufe für die Probe in Etappe 1. Weniger ist willkommen.
3. Ortswissen primär über Wiki. Google-Suche kommt optional dazu.
4. Am Companion-Code arbeitet nur diese Claude-Sitzung. Subagenten nur nach eigener Freigabe durch diese Sitzung.
5. Live API: vor dem Ausliefern ein Testlauf als Vergleich (Etappe 8 vorziehen, bevor der neue Kern ausgerollt wird).
6. Latenz bis zur Sprachantwort und Last im Hauptloop sind harte Kriterien (Abschnitt 8).

## 10. Ergebnis Etappe 0 und 1 (15.12.2026)

**Etappe 0 (lokal, nicht ausgeliefert):** `tracker-companion-runtime.js` gibt den erkannten Text an die Desktop-App zurück, auch bei späterem Abbruch und schon mit der Quittung vor der Wiedergabe. Damit ist `-erkannt.txt` nicht mehr leer. Neue Logzeilen `COMPANION_API PAX_STT|PAX_TEXT|VOICE_TTS_*|VOICE_MODEL_FALLBACK` zeigen Modell, Status und Dauer. Ein fester Filter lässt nur `key=value`-Zeilen ohne Text und ohne Effekt-ID durch. Tracker-Tests: 2209 grün, 2 übersprungen.

**Etappe 1 (Prüfstand `tools/companion-turn-probe.cjs`, 285 echte Abrufe):** 34 Fälle, davon 16 Gegenproben (gleiche Wörter ohne Auftrag) und 7 mit offenem Vorschlag oder Ruhe. Ergebnisse lokal in `analysis/companion-rebuild-e1/`.

| Konfiguration | richtig* | Zusage ohne Aktion | Entscheidung p50 / p95 | Zweitzug p50 |
|---|---|---|---|---|
| B: Function Calling auto, 3.5 Flash-Lite | 22/33 | häufig („erledigt“, „mach ich“) | 0,51 / 0,90 s | 0,59 s |
| B: auto, 3.8 Flash (low) | 30/33 | nein | 1,90 / 3,55 s | 1,96 s |
| B: auto, 3 Flash (minimal) | 28/33 | vereinzelt | 0,68 / 1,00 s | 0,87 s |
| A: `[AKTION]`-Zeile, 3.5 Flash-Lite | 22/33 | Zusagen vor Bestätigung, einmal erfundene Frequenz | 0,58 / 0,82 s | – |
| **C: Sprechen als Pflicht-Werkzeug (mode ANY), 3.5 Flash-Lite** | **31/35** | **nein** | **0,45 / 0,77 s** | **0,60 s** |
| C: mode ANY, 3 Flash | 11/18 | nein | 5,3 / 16,8 s | 2,5 s |

\* richtig = erwartetes Werkzeug oder zulässige Folge. Ketten wie Funkliste → Standby oder Rausschauen → Nachschlagen zählen als richtig, weil der zweite Schritt im Zweitzug kam.

**Entscheidung:** Variante C. Das Sprechen ist selbst eine Funktion (`sprechen{text}`), und `functionCallingConfig.mode=ANY` zwingt jeden Zug durch die Werkzeugliste. Worte und Aktionen kommen dadurch aus demselben strukturierten Abruf. Das Modell muss sich bei jeder Zusage für oder gegen ein Werkzeug entscheiden. Mit Flash-Lite ist das zugleich der schnellste Weg. Thought-Signaturen und Folgezüge mit `functionResponse` funktionieren. 3.8 Flash unterstützt `thinkingLevel=minimal` nicht (HTTP 400).

**Folgerungen für Etappe 2:**
- Antwortzug als Schleife mit höchstens 3 Schritten. Lesende Werkzeuge liefern Daten zurück. Wirkende Werkzeuge registrieren einen Vorschlag und geben „Vorschlag vN erstellt, frag kurz nach“ zurück. Das Modell formuliert die Rückfrage selbst.
- Ruft das Modell im Zustand „wartet auf Bestätigung“ dasselbe wirkende Werkzeug mit gleichem Inhalt erneut auf, gilt das als Bestätigung. Bei anderem Inhalt gilt es als Änderung. Diese Regel ist zustandsbasiert, ohne Wortprüfung.
- Ruhe: `ruhe` und `wieder_reden` sind getrennte Werkzeuge. `wieder_reden` wird nur im Ruhezustand angeboten. Ein Treffer fehlte noch, weil das Modell auf „du kannst wieder erzählen“ nur antwortete. Folge: Ruhe sperrt nur die Eigeninitiative, direkte Antworten bleiben immer erlaubt. Ein verpasstes `wieder_reden` lässt die Eigeninitiative aus, bis der Pilot es erneut sagt.
- Zusätzliche lesende Abrufe bei Gegenproben (z. B. Tank bei „mein Auto hat einen leeren Tank“) sind harmlos, kosten aber etwa 0,6 s. Hinnehmen.
- Latenz: Die Textseite liegt mit etwa 0,5 s klar im Budget. Der Engpass ist die Sprachausgabe mit etwa 2,5 s. Etappe 2 muss den ersten Satz getrennt vertonen oder TTS streamen, und separat prüfen, ob Audio direkt an den Antwortzug STT ersetzen kann.

## 11. Stand Etappe 2a (15.12.2026, lokal, nicht ausgeliefert)

**Neue Dateien:** `ga-tracker-client/tracker-companion-dialog.js` (Dialogzustand), `-turn.js` (Antwortzug), `-core.js` (Kern mit der Schnittstelle der alten Runtime) und je ein Test. Live-Proben: `tools/companion-core-live-probe.cjs` und `tools/companion-latency-probe.cjs`.

**Testschalter:** Umgebungsvariable `GA_COMPANION_CORE=v2` oder die Datei `companion-core.json` mit `{"core":"v2"}` im Tracker-Datenordner. Wirkt beim Tracker-Start und nur mit Gemini. Ohne Schalter bleibt v714 unverändert. Das Log zeigt `COMPANION_CORE selected=v2`, die Zugzeilen tragen `core=2`.

**Regeln, die sich in den Live-Proben ergeben haben:**
- Die Rückfrage zu einer Aktion kommt **fest vom Werkzeug** (`proposal.question`), nicht vom Modell. Flash-Lite sagte trotz der Rückmeldung „noch nicht ausgeführt“ mehrfach „schon erledigt“. Die feste Frage spart zudem einen Abruf.
- Ein gestellter Vorschlag gilt **genau für den nächsten Zug**. Wird er dort nicht beantwortet, also weder durch Bestätigen, Ablehnen, einen Bestätigungsversuch noch eine neue Aktion, verfällt er. Ein späteres Ja kann ihn dann nicht mehr auslösen.
- Ein Ändern-Werkzeug verwirrte das Modell. Eine Änderung ist einfach die neue Aktion, die den offenen Vorschlag ersetzt. Ruft das Modell dieselbe Aktion mit gleichen Werten erneut auf, gilt das als Zustimmung. Die Reihenfolge der Felder spielt dabei keine Rolle.
- Laufen Werkzeuge, aber der Zug endet ohne Schlusssatz, kommt ein fester Satz („Sorry, das hab ich nicht verstanden …“) statt einer frei erfundenen Antwort, die etwas zusagen könnte. Den einfachen Textrückfall gibt es nur, wenn das Modell gar nicht erreichbar war.
- Der Profilhintergrund ist Kontext, kein Gesprächsthema. Sonst streut das Modell ihn ungefragt ein.

**Live-Probe Ablauf (10 Züge):** Text in 0,5 bis 1,0 s, Standby mit Funkliste 0,8 bis 1,3 s. Begrüßung, Ruhe, Antwort trotz Ruhe, wieder reden, Standby mit Vorschlag und Bestätigung, zweiter Vorschlag, Wechsel zurück mit Ablehnung und neuem Vorschlag, Bestätigung: alles richtig, jede Aktion genau einmal ausgeführt.

**Latenzmessung:**

| Baustein | heute | Messung |
|---|---|---|
| STT (Flash-Lite) | 0,7–1,3 s | Audio direkt an den Antwortzug spart nur etwa 0,4 s und verlor einmal ein Werkzeug: vorerst verworfen |
| Antwortzug | – | 0,45–1,0 s (bis 1,6 s mit Nachsehen) |
| TTS komplett | 2,1 s (1 Satz) bis 3,6 s (3 Sätze) | fester Sockel etwa 1,7 s, ersten Satz getrennt vertonen bringt wenig |
| **TTS gestreamt** | – | **erster Audioteil nach 0,9 s**, etwa dreifache Echtzeit |
| Free-Tier-Limit TTS | – | HTTP 429 nach etwa 14 schnellen Abrufen |

**Etappe 2b (neu):** gestreamte Sprachausgabe. Der Tracker liest den TTS-Stream (`streamGenerateContent?alt=sse`) und die Desktop-App spielt ab dem ersten Teil. Erwartet sind etwa 2 bis 2,5 s ab PTT-Ende bis zum ersten Ton statt heute 4 bis 5 s. Das braucht ein Teil-Protokoll zwischen Tracker und Desktop, also eine Desktop-Version. Erst entwerfen, dann bauen.

**Noch nicht im Kern:** Werkzeugkasten (Etappe 3), Gedächtnis (4), Ortswissen (5), Zielgestaltung (6), Eigeninitiative, Englisch, OpenAI. Ohne Werkzeugkasten greift Maren bei „Ist das da vorne Freiburg?“ mangels Rausschauen zur Funkliste. Ein Feldtest lohnt sich deshalb erst mit Etappe 3.

**Nicht umgesetzt wie geplant:** Ein eigener Companion-Prozess. Der Antwortzug ist reine Netzwartezeit mit kleinen JSON-Antworten. Rechenlast entsteht erst mit POI-Vorrat und Wiki (Etappe 5/6), und die gehen in den vorhandenen Planer-Prozess. Die Loop-Messung (`TRACKER_TELEMETRY_DELAY`) bleibt Abnahmekriterium im Feldtest.


## 12. Stand Etappe 3 (15.12.2026, lokal, nicht ausgeliefert)

**Schalter jetzt Standard (User 15.12.2026):** Der neue Kern ist der Normalweg, wenn Gemini die Stimme liefert. Der alte Weg lässt sich nur noch als Notausgang erzwingen: `GA_COMPANION_CORE=legacy` oder `companion-core.json` mit `{"core":"legacy"}` im Tracker-Datenordner. Mit OpenAI bleibt es beim alten Weg. Sobald der Umbau fertig ist, fliegt der alte Weg samt Regex-Routing raus.

**Neue Datei:** `ga-tracker-client/tracker-companion-toolbox.js` mit Test. Der Tracker gibt nur Abruffunktionen mit: Funkliste, Standby-Funk und Umgebungsspeicher. Telemetrie für Tank, Wetter und Verkehr kommt über die schon vorhandene `observe`-Zeile. Verkehr wird nur auf Abruf gerechnet, als Funktion in der Telemetrie, höchstens alle 2 s und nur in der Luft.

| Werkzeug | Art | Quelle |
|---|---|---|
| `tank_ansehen` | lesend | Telemetrie, Verbrauch aus Mengenabfall (`createFuelRate`, eine Probe je 5 s) |
| `wetter_ansehen` | lesend | Telemetrie: Wind, Böen, Temperatur, Sicht, Niederschlag, Wolke, Bodenzustand |
| `funkliste_ansehen` | lesend | `readPaxRadioList` / `radioListText` |
| `naechste_plaetze` | lesend | `nearestText` |
| `rausschauen` | lesend | eigener Umgebungsspeicher, entsteht erst bei der ersten Frage, nach 10 min ohne Nutzung verworfen; am Boden mit 2-NM-Sichtgrenze |
| `verkehr_ansehen` | lesend | Verkehrs-Spotter `glance` |
| `verkehr_beobachten` | direkt | Spotter `watch` (10 min) |
| `merken` | direkt | Notizen für diesen Flug im Speicher, im Systemtext als Daten |
| `erinnern` | direkt | Zeitgeber 1 bis 180 min, Meldung per Eigeninitiative |
| `standby_frequenz` | wirkend | `pickStandbyFrequency`, feste Rückfrage, `tunePaxRadio` erst nach Zustimmung |

**Arten:** *Lesend* liefert Daten, das Modell formuliert. *Direkt* (folgenarm) wird sofort ausgeführt und ehrlich gemeldet, ohne Rückfrage. Eine Erinnerung zu bestätigen wäre lästig. *Wirkend* geht über Vorschlag und Zustimmung.

**Wirkungsschlüssel:** Ein Vorschlag trägt die Wirkung als Schlüssel, beim Funk die Frequenz. Dieselbe Wirkung unter anderem Namen („den Turm“ statt „Freiburg Turm“) bestätigt den offenen Vorschlag. Nach der Ausführung im selben Zug gilt sie als „bereits ausgeführt“. Anlass war die Live-Probe: Auf „Ja, mach.“ hat das Modell bestätigt **und** die Frequenz noch einmal angefordert, und Maren hat erneut gefragt.

**Eigeninitiative (erste Stufe):** Der Werkzeugkasten meldet Ereignisse an den Kern: eine fällige Erinnerung oder gesichteten Verkehr (Spotter `observe`). Der Kern formuliert einen kurzen Satz mit Persona und Verlauf (ein Textabruf, Rückfall fester Satz), vertont und spielt ihn ab.
- Drückt der Pilot die Sprechtaste, bricht die Meldung ab.
- Ruhe unterdrückt Verkehrsmeldungen, außer der Pilot hat um Beobachtung gebeten. Die bestellte Erinnerung kommt trotzdem.
- Ist der Kern blockiert (Mission, Pause, stumm), wartet die Erinnerung höchstens 3 min und verfällt dann.
- Log: `COMPANION_INITIATIVE kind=… event=…`, `COMPANION_TOOL …`, ohne Worte des Piloten.

**Live-Probe (18 Züge am Boden, 27 Abrufe, dazu 7 Abrufe Nachprobe):**
- Alle Auskünfte richtig: Tank 38 Gallonen, nächste Plätze, Frequenzen, Wetter, Blick nach draußen. Antwortzug mit Werkzeug 1,0 bis 1,3 s, ohne Werkzeug 0,6 s.
- Standby: Rückfrage, Korrektur auf einen anderen Sender, Bestätigung, jede Frequenz genau einmal gedreht.
- Ein Vorschlag, auf den ein Themenwechsel folgt, verfällt. Das spätere „Ja, mach mal“ dreht nichts, das Modell hat es als Wetterfrage gelesen.
- Merken und Erinnern melden ehrlich. Plaudersätze über Auto-Tank und Funk lösen kein Werkzeug aus.
- Schwäche: Beim Nachsprechen verschluckt das Modell gelegentlich Ziffern („Eins-Neun-Eins-Fünf-Fünf“). Wird hingenommen.

**Noch offen:** Füllsatz beim Nachsehen. Die Daten liegen lokal und kommen schnell, deshalb lohnt er sich erst bei Wiki oder mit gestreamter TTS. Außerdem offen: Gedächtnis (4), Ortswissen (5), Zielgestaltung (6), Ausflüge (7), Eigeninitiative zu Landschaft und POIs mit dem alten Lookout, Englisch.

## 13. Feldtest v715 und Nachbesserung (15.12.2026)

Bodentest des Users: Der Ton war natürlich, und Tank, nächste Plätze, Wetter, Merken und Ruhe funktionierten. Funk ging nicht. Ohne geplanten Flug bestand die Funkliste nur aus der FIS-Frequenz, und „Langen ins Standby“ pendelte zwischen Liste und Standby bis zum Schrittlimit. Danach kam der feste Satz „nicht verstanden“.

Nachbesserung für v716 (Einzelheiten in Technische Befunde vom 15.12.2026):
- Funkliste im Freiflug mit Umgebung: Lufträume mit Funkstellen und Plätze bis 30 NM mit allen Frequenzen.
- Standby findet die aktuelle Stelle, Plätze und Lufträume der Umgebung. Bei gleichem Namen geht der Platz vor.
- Letzter Schritt nur Sprechen: kein Pendeln mehr, sondern ein ehrlicher Satz.
- Live-Probe ohne Route (12 Abrufe): Frequenzen der Umgebung richtig genannt. Langen, Winzeln und Freiburg Turm samt Korrektur jeweils genau einmal gedreht. Für „Stuttgart Radar“ (nicht in der Liste) kam ein ehrlicher Satz.

## 14. Stand Etappe 4 Gedächtnis (16.12.2026, ausgeliefert mit Tracker v720 Alpha)

**Entscheidungen des Users (16.12.2026):**
- Eigene Langzeitdatei je Pilot und Profil, damit ein älterer Tracker den alten Speicher weiter lesen kann.
- Prüfbudget 80 Abrufe.

**Neuer Baustein `ga-tracker-client/tracker-companion-recall.js`** (vom Kern als `recall`, von der Intercom angelegt):

| Stufe | Speicherort | Was hinein kommt |
|---|---|---|
| Kurz | Dialogverlauf | unverändert |
| Flug | RAM | Einträge `pilot`, `plan`, `thema`, `offen` aus dem stillen Auszug. Einträge `ereignis` (Gestartet, Gelandet in XXXX) setzt nur der Code aus der Telemetrie; das Modell kann sie nicht ändern. |
| Lang | Datei `companion-memory/<profil>-<hash>.longterm.json` (Schema `ga.companion-longterm.v1`) | Einträge `pilot`, `gemeinsam`, `offen` sowie Beziehungswerte |

**Ablauf:**
- **Auszug:** läuft nach jeder vollständig gehörten Antwort, im Hintergrund, mit Flash-Lite und festem Schema `neu`/`ersetzt`/`vergessen` mit Eintrags-IDs. Live gemessen 0,5–1,3 s; die Antwort wartet nie darauf. Höchstens drei Aufträge stehen in der Warteschlange.
- **Rückblick am Flugende** (Landung, Freiflug-Reset, Missionsstart):
  - Läuft nach mindestens 3 min Flugzeit oder wenn es Notizen gibt.
  - Mit gemini-3-flash-preview (thinking low) verdichtet er zu höchstens vier Langzeiteinträgen und gleicht dabei mit dem Bestand ab: ersetzen, vergessen, keine Dubletten.
  - Die Beziehungswerte (Flüge, Minuten, erste und letzte Begegnung) zählt nur der Code.
- **Profilschalter:**
  - Ohne `fileMemory` bleibt das Langzeitgedächtnis im RAM.
  - Ohne einen der Schalter `personalPreferences`, `flightPreferences` oder `sharedFlights` gibt es keinen Rückblick.
  - `gemeinsam` setzt `sharedFlights` voraus, `pilot` setzt eine der beiden Vorlieben-Schalter voraus.
  - Standard-Maren hat alle Schalter aus und nutzt damit nur das Fluggedächtnis.
- **Vergessen (User 16.12.2026):**
  - Per Sprache nur einzeln und nur mit Rückfrage, die den Inhalt nennt, etwa „Soll ich vergessen, dass du in Wolfach wohnst?“ (`vergessen` als act-Vorschlag, Schlüssel = Eintrags-ID).
  - Damit die Rückfrage passt, stehen alle Einträge als Nebensatz ohne „dass“ aus Sicht des Pax (Pilot = du, Pax = ich, beide = wir).
  - Den ganzen Speicher löscht der Pilot nur selbst in der Datei. Kein Sprachbefehl löscht alles; „alles vergessen“ gibt es nicht mehr.
  - Die Datei wird bei jedem Start und vor dem Rückblick neu gelesen. Eine unlesbare Datei wird nicht überschrieben.
  - Einlesen, Auszug, Rückblick und Vergessen laufen in einer Reihe, damit ein gerade gelöschter Eintrag nicht durch ein späteres Einlesen zurückkommt.
- **Systemtext:** Langzeit, Beziehung und Flug kommen als Datenzeilen hinein, dazu die Regel „nur einbringen, wenn es passt“.
- **Log:** nur `COMPANION_MEMORY event=… status=… ms=…` mit Anzahlen, nie Inhalte.

**Live-Probe** `tools/companion-recall-live-probe.cjs`: 80 von 80 Abrufen. Zwei lange Läufe mit je zwei Flügen, dazu ein Kurzlauf (`PROBE_SHORT=1`) für die Rückfrage beim Vergessen. Der Kurzlauf ergab: „Soll ich vergessen, dass du in Wolfach im Kinzigtal wohnst?“

Was funktioniert hat:
- Korrektur Zahnarzt→Tierarzt und Donaueschingen→Freiburg.
- Widerruf „Tochter vergessen“ per Werkzeug; im Rückblick taucht die Tochter nicht auf.
- Rückblick mit 3–4 Einträgen und Dateiablage.
- Im zweiten Flug: Beruf und das Feldberg-Versprechen erinnert, die Tochter ehrlich nicht.

Was nicht funktioniert hat, mit Ursache:
- „Alles vergessen“ plus „Ja“ (diese Funktion gibt es inzwischen nicht mehr) wurde in der Probe nicht ausgeführt. Ursache war die Probe selbst: Sie sprang mehrere Minuten ohne Telemetrie, und nach 5 s ohne Telemetrie beendet der Kern die Sitzung und verwirft den Vorschlag. Die Probe ist korrigiert, der Ablauf offline mit echtem Kern und echtem Gedächtnis getestet.
- Der Auszug merkte sich die Bitte „alles vergessen“ als Eintrag. Der Auszug-Prompt nimmt Bitten an Maren jetzt aus.

Hingenommen:
- „Vergiss, wo ich wohne“ löscht den ganzen Eintrag „Tierarzt in Rottweil“.
- Vereinzelt halten Einträge Selbstverständliches fest.

**Umbau auf Sitzungen (User 16.12.2026):** Das Gedächtnis hängt an der gemeinsamen Zeit, nicht am Flug.
- **Dauer:** Eine Sitzung läuft von Tracker- bzw. Sim-Start bis zum Sim-Ende (Flug verlassen oder Sim geschlossen: `disconnect`), zum Missionsstart oder zum Trackerende. Ein Gespräch ganz ohne Flug zählt genauso.
- **Landungen:** Sie gliedern die Sitzung nur. Eine Landung schreibt das Ereignis „Gelandet in XXXX“ und zählt Flug und Flugminuten (nur Code). Der Rückflug kennt den Hinweg.
- **Sichern:** Jede Änderung (Auszug, Ereignis, Vergessen) geht sofort in die Datei (Feld `session`). Das kostet keinen KI-Abruf, ein Intervall braucht es nicht.
- **Sitzungsende:** Die Notizen wandern nach `pending`, ein Rückblick-Abruf verdichtet sie. Scheitert er, bleiben sie in `pending` und Maren kennt sie weiter („Aus eurem letzten Treffen“). Neu versucht wird beim nächsten Start oder beim nächsten Sitzungsende mit Inhalt, nie im Takt.
- **Tracker beendet oder abgestürzt:** Beim nächsten Start übernimmt Maren die Sitzung aus der Datei nach `pending` und holt den Rückblick im Hintergrund nach.
- **Sehr lange Sitzung:** Ab 24 Notizen verdichtet sie zwischendurch.
- **Rückblick löscht nie:** Live hatte er einen noch offenen Punkt als erledigt gelöscht. Er ergänzt und ersetzt nur.
- **Datei von Hand bearbeiten:** Vor jedem Schreiben prüft Maren die Datei.
  - Eine Änderung von Hand gilt; nur die laufenden Sitzungsnotizen kommen aus dem RAM dazu.
  - Eine von Hand gelöschte Datei heißt: alles vergessen.
  - Eine unlesbare Datei wird nie überschrieben.
- **Beziehungswerte:** Flüge, Flugminuten, Treffen (Sitzungen mit Inhalt), erste und letzte Begegnung.

**Sitzungs-Probe:** 19 von 20 Abrufen.
- Gespräch nur am Boden, dann Sim-Ende: im Langzeitgedächtnis angekommen.
- Tracker abgewürgt: Beim Neustart nachgeholt, „Frau Sabine“ und „Feldberg“ übernommen.
- Rückfrage beim Vergessen kommt vom Werkzeug: „Soll ich vergessen, dass du in Rottweil als Tierarzt … arbeitest?“
- Gefunden und behoben:
  - Der Rückblick löschte „Bodensee am Wochenende“.
  - Maren fragte einmal selbst zurück, statt das Werkzeug zu nutzen; die Werkzeugbeschreibung sagt jetzt, dass das Werkzeug fragt.

**Offen:**
- Feldtest im Sim.
- Prüfung über 25 min mit echter Telemetrie.
- Ob der Sim beim Verlassen des Flugs zuverlässig SimStop meldet (sonst endet die Sitzung erst beim nächsten Start).
- Langzeitwissen in der Profil-Oberfläche anzeigen.

## 15. Stand Etappe 5 Ortswissen (16.12.2026, lokal, nicht ausgeliefert)

**Ziel (User 16.12.2026):** Der Pax antwortet glaubwürdig und seiner Rolle angemessen, nicht wie ein allwissender Experte. Wenn er etwas nachschlägt, darf er das sagen.

**Baustein `tracker-place-knowledge.js`**
- Wikipedia-Umkreissuche `nearcoord:{r}km,{lat},{lon} {Name}` (de), 20 Treffer mit Einleitung (800 Zeichen), Seiteneigenschaften und Koordinaten. Ein Abruf dauert 0,2 bis 0,4 s.
- Auswahl ohne Semantik, nur über Kartendaten:
  - gleicher Titel, bei Klammerzusatz („Hohenzollern (Berg)“) passend zur Kartenart;
  - sonst Titel aus Name und Artwort („Burg Hohenzollern“);
  - bei Flüssen und ohne Art der nächstgelegene gleichnamige Artikel;
  - Begriffsklärungen nie.
- Nichts im Umkreis → einmal ohne Umkreis (Flüsse haben ihre Koordinate an Quelle oder Mündung, Fernes wie „die Burg Hohenzollern“).
- Kürzen: bis 480 Zeichen am Satzende; die erste Klammer nach dem Namen (Aussprache, Lautschrift) fällt weg.
- Zwischenspeicher je Name und Art, gilt im Umkreis von 25 km für 6 h, höchstens 80 Namen. Laufende Abrufe werden geteilt.
- Abrufe laufen nacheinander (Wikimedia-Regel). Kennung mit Projekt-URL. Bei 429 Pause nach `retry-after`, sonst 30 s, höchstens 5 min.
- Log `COMPANION_PLACE lookup status=… ms=… chars=…`, ohne Namen.

**Werkzeugkasten**
- Neues Lese-Werkzeug `nachschlagen {name, art}`. Antwort mit Quelle Wikipedia, oder „dazu nichts Verlässliches gefunden“, oder „Nachschlagen klappt gerade nicht“.
- Kürzt das Modell einen Namen aus dem letzten `rausschauen` („Freiburg“), gelten voller Kartenname und Art. Abgleich nur gegen gezeigte Kartendaten, Wortanfang für Wortanfang, 10 min gültig.
- `rausschauen` bringt schon Nachgeschlagenes mit (`schon_nachgeschlagen`, höchstens 2) und lädt still für die zwei nächsten Orte, Burgen, Kirchen, Berge, Seen oder Flüsse vor. Kein Dauer-Vorabruf, weil die Kacheln im Hauptprozess dekodiert werden.
- Rollenzeile im Systemtext: Wissen nur so weit wie der eigene Hintergrund, mehr per nachschlagen, Nachschauen darf hörbar sein, wenn es etwas gebracht hat, Unbekanntes ehrlich.
- `tracker.js` reicht `placeKnowledge` in den Werkzeugkasten.

**Live-Proben (Budget 40, verbraucht 40)**
- „Was ist das da rechts für eine Stadt?“ → Freiburg im Breisgau, 1,4 s; die Einleitung liegt dabei schon im Speicher.
- „Erzähl mir mehr über die Stadt.“ → nachschlagen, 1,5 s, Fakten aus Wikipedia, mit „Ich habe eben mal nachgeschaut“.
- Münster (Baubeginn um 1200, fertig 1513), Schauinsland (1284 m, Silberbergbau) korrekt mit Quelle.
- „Wie geht’s dir?“ ohne Werkzeug, 0,5–0,6 s.
- Atlantis: ehrlich „Legende“, ohne erfundene Fakten.
- Erster Lauf: Wikipedia drosselte nach vielen schnellen Abrufen (429). Maren sagte danach „mein Lexikon streikt“ und ergänzte eigenes Allgemeinwissen. Danach: Abrufe in Reihe, Kennung mit URL, Retry-After; zweiter Lauf ohne 429.
- Restschwäche (hinnehmen): Findet das Nachschlagen nichts, ergänzt Maren manchmal mit allgemein Bekanntem. Das passt zur Rolle, solange sie es nicht als nachgeschlagen ausgibt.

**Tests:** `tracker-place-knowledge.test.js` (Auswahl, Kürzen, Speicher, Zeitlimit, 429, Reihenfolge) und drei neue Werkzeugkasten-Tests.

**Nachtrag Ausland (16.12.2026, lokal, nach v721):**
- Die Karte nennt Orte in der Landessprache („Basílica de Nuestra Señora del Pilar“). Die englische Wikipedia übersetzt die Titel und trifft deshalb nicht.
- Reihenfolge der Suche:
  - deutsch im Umkreis,
  - dann die Landessprache,
  - dann englisch (im deutschsprachigen Raum übersprungen),
  - danach ohne Umkreis deutsch und Landessprache.
- Die Landessprache kommt aus dem ICAO-Präfix des nächsten Flugplatzes der Funkliste. Das ist eine feste Tabelle, keine Semantik.
- Unter gleich guten Treffern gewinnt der nächstgelegene. Artikel über 150 km entfernt zählen nicht, außer bei Flüssen.
- Die Quelle wird mitgegeben („spanische Wikipedia“), Maren erzählt auf Deutsch.
- Netzprobe Buenos Aires:
  - Pilar-Basilika, Kathedrale und San Francisco richtig.
  - San Ignacio ehrlich nichts, statt der gleichnamigen Kirche in Junín 250 km entfernt.
  - Sacré-Cœur de Montmartre richtig.

## 16. Erinnerungen nach Zeit, Ort und mit späterer Aktion (16.12.2026, lokal, nicht ausgeliefert)

**User-Entscheidung 16.12.2026:**
- Wiederkehrende und ortsabhängige Erinnerungen.
- Bei einem Ort fragt Maren mit dem gefundenen Ziel zurück, so ist der exakte Ort bestätigt. Danach gilt ein Umkreis.
- Spätere Aktion nach Variante 1: Beim Erinnern fragt Maren, ob sie einstellen soll. Ein Ja genügt.

**Werkzeuge**
- `erinnern` (direkt):
  - `minuten` und/oder `alle_minuten`, dazu `worum` und optional `funk`.
  - Wiederkehrend bis `erinnerung_beenden` oder zur Landung.
  - Wird eine wiederkehrende Erinnerung zu lange blockiert, springt sie auf den nächsten Termin.
- `erinnern_ort` (Vorschlag mit fester Rückfrage):
  - Felder `ort`, `art`, optional `minuten_vorher`, `worum`, optional `funk`.
  - Ort zuerst aus der Nearest-Liste (Kennung oder alle Namenswörter), sonst Wikipedia mit Koordinaten und Kurzbeschreibung (bis 400 km).
  - Rückfrage etwa: „Wolfach, Stadt im Ortenaukreis in Deutschland: Soll ich dich erinnern, wenn wir darüber sind?“ Erst das Ja legt die Erinnerung an.
  - Umkreis einheitlich 2 NM.
  - Mit `minuten_vorher` löst die Restflugzeit (Grundgeschwindigkeit, nur im Anflug) aus.
  - Mit der Landung wird alles zurückgesetzt.
- `erinnerung_beenden {id}`: Offene Erinnerungen stehen mit Nummer im Systemtext.

**Spätere Aktion:**
- Beim Auslösen wählt der Werkzeugkasten die Frequenz frisch aus der Funkliste.
- Der Kern hängt die feste Frage an den Erinnerungssatz und schaltet den Vorschlag nach vollständiger Wiedergabe scharf (`COMPANION_INITIATIVE … event=proposal`). Das nächste Ja führt aus.
- Fehlt die Frequenz, sagt Maren das (`funk_hinweis`).

**Tests:** Wiederholung und Beenden, Flugplatz mit Minuten vorher samt Funkangebot, Wikipedia-Ort mit Umkreis, Kern mit Ja nach der Erinnerung.

**Wie weit gesucht wird:**
- Flugplätze aus der Nearest-Liste.
- Sonst Wikipedia um die Position, gesucht wird im Umkreis von 150 km.
- Akzeptiert werden Artikel bis 400 km.
- Findet sich nichts, sagt Maren ehrlich, dass sie den Ort nicht kennt, und bittet um Nachbarort oder Kennung.

**Live-Probe 16.12.2026 (15 Abrufe genehmigt, 15 verbraucht, Flash-Lite, 0,7 bis 1,6 s je Zug):**
- „Alle fünf Minuten Tank“ und das Beenden liefen sauber.
- „Basel, zehn Minuten davor“ führte zur Rückfrage „Basel-Mulhouse LFSB, Flugplatz: … 10 Minuten vorher … Frequenz einstellen?“; nach dem Ja war die Erinnerung mit Funk angelegt.
- Wolfach kam mit Rückfrage samt Kurzbeschreibung.
- Fehler gefunden und behoben: Das Modell rief neben `erinnern_ort` noch `erinnerung_beenden` und `erinnern` auf, die liefen still mit.
  - Jetzt führt der Kern direkte Änderungen nicht aus, wenn derselbe Schritt einen Vorschlag mit Rückfrage enthält (Test im Kern).
  - Gegenprobe live sauber.
- Ein erfundener Ort („Hintertupfingen-Nord“): Das Modell scherzte und versprach die Erinnerung, ohne das Werkzeug zu rufen.
  - Die Werkzeugbeschreibung sagt jetzt, dass jeder genannte Ort damit geprüft wird.
  - Noch nicht live nachgeprüft.

**Lageabgleich mit dem Rausschauen (User-Freigabe 16.12.2026, bewusst schlank):**
- `mission-pax-landscape-core.js` liefert zusätzlich `at` (nächster Punkt des Objekts); die Missionen lesen das Feld nicht.
- Nachschlagen und Vorladen suchen an diesem Punkt statt am Flugzeug. Sonst ändert sich nichts.
- Die bestehende Auswahl nimmt bei mehreren gleich guten Artikeln den nächstgelegenen. Der Punkt wirkt also nur bei Mehrdeutigkeit (gleichnamige Kirchen); ein eindeutiger Name bleibt unberührt.
- Eine erste Fassung mit Peilung, Rückrechnung und Radius je Art wurde nach dem User-Hinweis „nicht overengineeren“ verworfen.

## 17. Merkliste: Nacharbeit Missions-Intercom (User 16.12.2026)

Die Umbauten des Freiflug-Kerns sollen später auch in den Intercom der Missionen. Dort läuft noch der alte Weg. Ausgearbeitet in §26. Zu übernehmen:
- Werkzeugkern mit festen Rückfragen und Vorschlag mit Ja (statt Absichtserkennung).
- Erinnerungen nach Zeit, Ort, wiederkehrend und mit späterer Funkaktion.
- Ortswissen (Nachschlagen, Landessprache, Vorladen beim Rausschauen) und die Rollenzeile „glaubwürdig statt allwissend“.
- Gedächtnis-Sitzungen (wo zur Mission passend) und Vergessen mit Rückfrage.
- Verkehrsmeldungen nur für fliegende Kontakte (Schiffe raus, schon für beide Wege in `paxTrafficSample`).
- Gestreamte Sprachausgabe (Etappe 2b), sobald sie steht.

## 18. Etappe 2b: Messung TTS-Stream (16.12.2026)

**Budget:** etwa 10 Abrufe (User 16.12.2026), 10 verbraucht. 6 davon brachten keine Werte, weil das Messskript die Ereignistrenner `\r\n` nicht kannte. 3.8 Flash TTS, Bibliotheksstimme Kore.

| Text (Tondauer) | ganz am Stück | Stream: erstes Stück | Stream: fertig |
|---|---|---|---|
| kurz (etwa 3 s) | – | – | 1,2–1,3 s |
| mittel (7,4–8,4 s) | 3,2 s | 0,64 s | 2,2–2,6 s |
| lang (11,7–12 s) | 4,2 s | 0,86 s | 3,1–3,5 s |

**Befunde:**
- Der Stream liefert rohes PCM (`audio/l16; rate=24000; channels=1`), am Stück dagegen `audio/wav`.
- Stücke von 40 bis 120 ms, etwa 3,4-fache Echtzeit. Abspielen ab dem ersten Stück hätte in keiner Messung eine Lücke gehabt.
- Pausen sind im PCM gut erkennbar (Pegel nahe 0 über 40 bis 120 ms), etwa alle 1 bis 2 s.

**Folgerung, schlanker Entwurf statt Teil-Protokoll:**
- Weil der Stream so viel schneller als Echtzeit kommt, reichen zwei normale Wiedergabeaufträge: Teil A ab der ersten Pause nach etwa 1,5 s Ton, Teil B als Rest.
- B ist fertig, bevor A ausgesprochen ist. Der Schnitt liegt in einer Sprechpause.
- Der Desktop bleibt unverändert, also keine Desktop-Version und kein neues Protokoll. Alte Desktop-Versionen und andere Abspielgeräte funktionieren mit.
- Erwartet bis zum ersten Ton etwa 1,2–1,5 s statt 3,2–4,2 s ab Antworttext.
- Offen ist die Lücke zwischen A und B beim Abholen (release, next, claim, download). Ist sie hörbar, bleibt das echte Teil-Protokoll als Ausbau.

**Umsetzung (16.12.2026), korrigiert nach Live-Test:**
- Mit nur zwei Teilen kam der Rest langer Antworten etwa 1 s zu spät, weil Teil B erst mit dem ganzen Stream fertig ist (Teil A 1,5 s Ton, ab 0,9 s verfügbar, Rest erst nach 2,5 bis 3,5 s).
- Deshalb gibt es eine Teilkette. Jeder weitere Teil ist mindestens doppelt so lang wie der vorige (etwa 1,5 s, 3 s, Rest), und geschnitten wird immer in einer Sprechpause (60 ms unter Pegel 300).
- `tracker-companion-speech-stream.js` liest den Stream und liefert die Kette. `tracker-companion-core.js` spielt den ersten Teil und reiht jeden weiteren ein, sobald er da ist. Scheitert ein Teil, werden die folgenden abgebrochen. Bringt der Stream keinen Ton, gilt der bisherige Weg am Stück.
- Live (3 Abrufe, Texte mit 2,7 s, 7,6 s und 12 s Ton): erster Teil nach 0,87 bis 1,05 s, alle Folgeteile rechtzeitig mit 1,0 bis 5,9 s Vorlauf.
- Log: `COMPANION_API TTS_STREAM part=1 ms=… first=… s=…`, `… done … parts=…`, `… failed … error=…`.
- Offen im Feldtest: die Übergabelücke im Desktop zwischen den Teilen (release, next, claim, Abruf, Dekodieren), die in die Sprechpause fällt.

## 19. Stand v725: Ortswissen über Kennungen und breitere Sicht (17.12.2026, ausgeliefert mit Tracker v725 Alpha)

- **Kette ohne Namensvergleich:** `rausschauen` nummeriert Objekte (o1 …), `nachschlagen` nimmt Nummer, Wikidata-Kennung oder Namen. Antwort mit Einleitung, Kennung, Steckbrief (`tracker-wikidata-facts.js`, feste Eigenschaftsliste, Alter vom Code) und Abschnittsliste; Abschnitte einzeln geladen und zwischengespeichert. Nummern und Kennungen stehen im Lagezettel, damit Rückfragen über Züge tragen.
- **Sicht** (`tracker-companion-sights.js`): eigene Infra-/Hinderniskacheln (Türme mit Höhe, Windräder gruppiert, Industrie, Kraftwerke, Solar) und Wikipedia-Umkreis (500 Treffer, 10 km, Bedeutung über Artikellänge). Auswahl nur über Merkmale, keine Namenslisten.
- **Gemeinsamer Kartenfilter** (User-Freigabe 17.12.2026, wirkt auch in Missionen): Gebetshäuser nach Religion, Brunnen unter 3000 m² kein See, Ausfahrtsnummern keine Straße, Gipfel nach Höhe gewichtet.
- **Bleibende Grenzen:** Wikipedia-Einträge ohne sichtbares Objekt, Schiffe/Verkehr/Tiere in keiner Quelle, Eisenbahnbrücken nur über Wikipedia. Befunde: `docs/Technische Befunde.md`, 17.12.2026.
- **Nächster Schritt:** Feldtest v725, danach Etappe 6 „Flug gestalten“ (Zielvorschlag, Ziel setzen, Direct-To) in einem neuen Chat. Der alte Weg fliegt nach Abschluss des Umbaus raus.

## 20. Stand Etappe 6 „Flug gestalten“ (17.12.2026, ausgeliefert Tracker v726 Alpha)

- **Zielvorrat** (`tracker-companion-goals.js`): Wikidata-Umkreisabfrage im Hintergrund (80 NM um einen auf 0,25° gerundeten Mittelpunkt, nach einem Fehlschlag 60 NM), feste Klassenliste (Burg, Schloss, See, Berg, Kloster, Kirche, Wasserfall, Turm, Insel, Museum …), Bedeutung = Zahl der Wikipedia-Sprachversionen, Flächen über 2.000 km² fallen heraus. Flugplätze aus `airports.json` nur auf Nachfrage (kein PPR/privat, keine internationalen und militärischen Plätze, ICAO-Kennung zuerst). Auswahl ohne Modellaufruf: 5 bis 60 NM, je Art höchstens eines, schon Gesagtes rückt nach hinten, Richtungswunsch relativ zum Kurs. Nummern z1 … je Flug. Die Liste steht nie im Prompt.
- **Quellenvergleich (User-Auftrag):** Eigene POI-Kacheln 1,9 s für 48 Kacheln, aber 41.000 Objekte ohne Bedeutungsmaß (Löschweiher als See, 4.000 Gipfel ohne Höhe) – als Vorschlagsquelle nur mit Namens-/Wortregeln brauchbar, daher nein. Wikipedia-Umkreissuche höchstens 10 km. Wikidata 2–30 s (im Hintergrund), gleiche Abfrage danach aus dem Zwischenspeicher.
- **Werkzeuge** (`tracker-companion-toolbox.js`): `ziel_vorschlagen` (lesend, Art und Richtung), `ziel_setzen` (wirkend: Nummer, genauer Name eines eben vorgeschlagenen Ziels, Flugplatzkennung oder Ort über Nearest/Wikipedia; feste Rückfrage mit Entfernung und Uhrzeit), `direct_to` (wirkend, eigener Vorschlag, ohne Angabe zum markierten Ziel, warnt bei ersetzter Route), `ziel_entfernen` (folgenarm, nur bei markiertem Ziel). Markiertes Ziel steht im Systemtext.
- **Tracker** (`tracker-cockpit-tools.js`): Ziel nur im Speicher, nie Route oder Mission; ein Missionslauf löscht es. Direct-To zu beliebigem Punkt nur im Freiflug von der Live-Position. `navigation().companionGoal` geht mit `navigation_route_changed` an die Web-App; `/api/v1/map` trägt `companionGoal` auch ohne Route an den Kartentisch.
- **Anzeige:** Web (`map.js` `gaRenderCompanionGoal`, `sync.js`) und EFB-Kartentisch (`tracker-efb-kartentisch-host.js/.css`): grüner Ring mit weißem Kern, Tooltip „Ziel: …“ als Text. Kein Cloud-Feld, kein Community-Paket nötig.
- **Live-Korpus** (`tools/companion-goal-live-probe.cjs`, 4 Durchgänge, **39 von 60** freigegebenen Gemini-Abrufen): Vorschlag, Wahl, Ja, Marker, Direct-To mit Ja und mit Nein, Art-Wunsch, „was anderes“, eigener Ort, Korrektur auf anderen Ort, Entfernen, Richtungswunsch, unbekannter Ort ehrlich; Gegenproben Smalltalk, „Ja“ ohne Bezug, „irgendwann mal an den Bodensee“: keine einzige ungefragte Kartenaktion. Nachgebessert: Ausfall des Vorrats führte zu Stegreif-Ziel (jetzt ehrlicher Hinweis), „1 Meilen“, ICAO und Wikipedia-Klammerzusatz im gesprochenen Namen, „das erste“ kam als Name (jetzt Übernahme bei genau gleichem Namen).
- **Offen:** Feldtest im Sim (Marker in App und EFB, Direct-To von der Live-Position), Klassenliste lückenhaft (Elbphilharmonie, Straßburger Münster fehlen über ihre Klasse), Ausflug später ist Etappe 7.

### 20.1 Nachträge aus dem Feldtest v725 (17.12.2026, mit Etappe 6 in v726)
- **Merken dauerhaft:** `merken` hat `dauerhaft` (Vorliebe, Gewohnheit des Piloten). Das ausdrückliche „merk dir“ ist die Freigabe: direkt ins Langzeitgedächtnis über `recall.keep`, ohne Rückblick. Flugnotizen bleiben wie bisher nur für den Flug. Rückblick-Zeitlimit 40 s.
- **Schreibhilfe der Erkennung:** Der neue Kern gibt `transcribe` jetzt `hints` mit (Passagiername + `toolbox.transcriptionNames()`: Ziel, Nachgeschlagenes, Gesehenes, angebotene Ziele, Funkliste; max. 24 Namen). Systemtext: verhörte Namen still richtig nennen, nicht ansprechen.
- **Einkehr:** Lesewerkzeug `einkehr_suchen` (nummer o/z, ort, oder markiertes Ziel, sonst hier) über OpenFreeMap z14 poi, 1,5 km, Klassen restaurant/fast_food/cafe/beer/bar/ice_cream/bakery. Wikipedia/Wikidata führen Platzgaststätten praktisch nie.
- Prüfstand `tools/companion-goal-live-probe.cjs` Sitzungen E (Einkehr Winzeln), F (Merken), G (verhörte Namen).

### 20.2 Ziel und Direct-To als Folgefrage, „Wohin?“ zu Flugbeginn (17.12.2026, Tracker v727 Alpha)
- **Folgefrage (User-Wunsch):** Nach dem Ja zum Ziel setzt Maren den Punkt und fragt fest „Ist markiert. Soll ich dir gleich ein Direct-To dahin eintragen?“ (eigener offener Vorschlag, `folgefrage` im Ergebnis von `apply`, vom Kern als neuer Vorschlag registriert). Ja legt das Direct-To um, Nein lässt die bisherige Route oder das alte Direct-To stehen. Damit ist ein Zielwechsel ohne Direct-To gewollt, kein Fehler.
- **„Wohin?“:** Initiative `destination` einmal je Flug, 45 s nach Beginn einer verfügbaren Sitzung, nur ohne Route, ohne markiertes Ziel und ohne geplanten Ausflug (`trip`), nicht bei Ruhe. Ein Versuch je Flug, Log `COMPANION_TOOL destination_ask`.
- **Flugzweck:** bewusst nicht angelegt. Was man am Ziel vorhat (Kaffee, Besuch), läuft übers Gespräch und das Gedächtnis (Sitzungsnotiz → Rückblick).
- Live (Sitzung H, 3 Abrufe): Ziel Lahr, Ja → Folgefrage, Nein → nur der Punkt. Gemini-Budget der Etappe damit 59 von 60.


## 21. Etappe 7 „Späterer Ausflug“ (17.12.2026, lokal gebaut, nicht ausgeliefert)

> Erster Schritt, durch §22 abgelöst: `flown`, `reason` und die Cloud-Anzeige im Ausflugs-Panel gibt es nicht mehr. Gültig bleiben Cloud-Feld, Schreibweg, Startplatz-Regel und Landungszuordnung.

**Entscheidungen des Users (17.12.2026):** Speicher ist ein **neues Cloud-Feld** (nicht die Tracker-Datei, nicht das Langzeitgedächtnis). Die Anzeige bleibt im **bestehenden Ausflugs-Panel** oben im Hauptmenü (über dem Folgemissions-Banner), keine zweite Liste im PICK-Picker. Eine Landung wird **auch ohne Klick** zugeordnet. Live-Budget 40 Abrufe.

**Bestand, auf dem es aufsetzt:** Ausflugsliste des alten Wegs (`tracker-companion-ideas.js`, Datei je Pilot und Profil, Relay `companion_ideas`), Panel `#companionIdeas` (`pax-companion-ideas.js`) mit „Route prüfen“/„Als Freiflug übernehmen“, Bindung als `trip` an den Kern (`setTrip`, `destination` fragt dann nicht nach dem Wohin). Der Regex-Dialog und `tracker-companion-outings.js` des alten Wegs werden nicht übernommen.

- **Cloud-Feld `companionTrips`** (`pax-companion-trips-core.js`, Web und Tracker): `{schema: 'ga.companion-trips.v1', items: [{id, profileId, at, from, to, reason, story?, gs, dist, minutes, flown?}]}`, höchstens 12 je Companion-Profil und 36 insgesamt, `flown` bis 5 Landezeiten. Ungültige Einträge fallen einzeln heraus. Doppelt heißt gleiches Profil, gleiche Plätze, gleicher Anlass.
- **Tracker** (`tracker-companion-trips.js`): liest das Feld mit dem bestehenden Companion-Abgleich (`tracker-companion-cloud.js`, alle 90 s, ein Head-Abruf für Auswahl und Ausflüge, Teil nur bei Änderung neu). Schreibt nur nach einem Ja (Anlegen) oder einer belegten Landung (`flown`), als `fieldPatch` gegen die gelesene Revision; ein fremder Commit dazwischen führt zu neuem Lesen und Wiederholen (höchstens 3). Nur mit Sprachzugang, Pilot-ID und PIN. Ein nicht migriertes Profil wird nicht geschrieben.
- **Werkzeuge** (`tracker-companion-toolbox.js`): `ausflug_planen` (act: `nach`, `von`, `anlass`, `gedanke`) löst die Plätze über den Flugplatzkatalog mit den Platzarten und dem Tempo der Ausflugseinstellung auf. Ohne `von` gilt der Platz, an dem das Flugzeug steht, oder der Startplatz dieses Flugs (letzter Bodenpunkt vor dem ersten Abheben, Slew/Reset vergisst ihn), sonst fragt Maren nach. Strecke und Minuten rechnet der Tracker selbst, ohne Planer und ohne zweiten KI-Abruf. Feste Rückfrage: „Ein Ausflug von … nach …, etwa … Flug: Soll ich das für uns in der App festhalten?“ Schon vorhanden oder Liste voll: ehrliche Antwort vor der Frage. `ausfluege_ansehen` (lesend) zeigt die Liste mit „geflogen“. Beide nur mit Profil und Cloud-Modul.
- **Landung zuordnen:** abgeschlossener Freiflug (`kind` free, `endReason` landed), Startplatz am Abhebepunkt (`fieldAt`) und Landeplatz (`runwayCode`) gleich Start und Ziel eines Ausflugs dieses Profils. Ein noch nicht geflogener hat Vorrang. Touch-and-go zählt nicht als neuer Start. Wirkung: `flown` im Cloud-Feld, Sitzungsereignis „Gemeinsam geplanten Ausflug von … nach … geflogen“ (`recall.note`), der Rückblick übernimmt es ins Langzeitgedächtnis. Log `COMPANION_TOOL trip_flown`.
- **Web** (`pax-companion-ideas.js`): Das Panel zeigt Cloud-Ausflüge des aktiven Companion-Profils auch ohne Tracker, mit Strecke, Marens Satz und „Schon zusammen geflogen: …“. Die alte Tracker-Liste steht wie bisher darunter. Gelesen wird beim Öffnen und Zurückholen, nach dem Speichern der Auswahl, mit Tracker alle 60 s, sonst alle 10 min, und bei jedem vollständigen Profilabruf (`gaApplyCloudCompanionTrips` in `sync.js`). „Verwerfen“ schreibt nur das Feld als `fieldPatch` gegen die gelesene Revision. „Übernehmen“ öffnet die Route; mit Tracker wird der Ausflug zusätzlich gebunden (`companion_ideas` start nimmt jetzt auch Cloud-IDs). `sync.js` lädt das Feld nicht in den eigenen Vollprofil-Upload: Fremde Abschnitte bleiben erhalten.
- **Tests:** `tracker-companion-trips.test.js` (Kern, Cloud-Konflikt, Werkzeug, Landung mit Gegenproben: anderer Platz, Mission, kein „landed“, anderer Start, Slew), `tools/flight-companion-trips-selftest.cjs` (Panel ohne Tracker, Profilfilter, „geflogen“, Übernehmen, Verwerfen per fieldPatch), `tools/flight-companion-ideas-selftest.cjs` unverändert grün (Chromium).
- **Live-Korpus** (`tools/companion-goal-live-probe.cjs` Sitzungen I–L, **32 von 40** Abrufen): Anlegen am Boden in Lahr mit Ja → Eintrag; Liste ansehen; Korrektur Friedrichshafen → Konstanz, dann Nein → nichts gespeichert; „Hinterwaldkopfhausen“ ehrlich nicht gefunden, folgendes „Ja“ ohne Wirkung; Rückblick „letztes Jahr am Bodensee“ ohne Aktion; „heute nach Freiburg“ → `ziel_setzen`, kein Ausflug; in der Luft nach Start in Freiburg Startplatz vom Abheben, Smalltalk ohne Aktion. Nachgebessert: Das Modell erfand einen Anlass („Wochenendausflug“) → Beschreibung „falls er es genannt hat“; seitdem lässt es den Anlass eher leer, Marens Satz auf der Karte trägt dann das Vorhaben (hingenommen).
- **Bleibende Grenzen:** „Colmar“ ist im Katalog mehrdeutig (sieben französische Plätze tragen in `airports.json` die Stadt „Colmar“), Maren fand LFGA erst über Nachschlagen. Befund in `docs/Technische Befunde.md`, keine Änderung an zentralen Daten ohne Freigabe. Das Panel erscheint nur mit eingeschaltetem Companion im Web. Sim-Feldtest offen (Eintrag in der App, Landung zugeordnet).

## 22. Zielbild „Ausflug planen“ (17.12.2026, lokal gebaut, nicht ausgeliefert)

Der Stand aus §21 ist nur der erste Schritt (Eintrag anlegen, anzeigen, Landung zuordnen). Gewollt ist ein **richtiger Flug, der im Gespräch entsteht und reift**. Vorbild ist der alte Weg C9–C16 (`docs/Flight Companions.md`, 13.12.2026), aber auf dem neuen Kern mit Werkzeugen statt Regex.

**Ablauf (Wunsch des Users):**
1. **Idee:** Pilot oder Maren bringen einen Ort auf („wir könnten mal wieder nach Freiburg“). Maren fragt: „Soll ich uns das für später festhalten?“ Das Ja legt den Ausflug an, Status **in Planung**.
2. **Vorhaben klären:** Maren fragt im Gespräch nach, was man dort machen will („Kaffee trinken“). Das Vorhaben wird die Bodenaktivität des Ausflugs und landet später im Briefing.
3. **Sucher im Hintergrund:** Nach dem Anlegen sucht der Tracker Bodenziele am Zielort (Ausflugsziele, Einkehr). Bei einem Treffer schlägt Maren vor („oder gehen wir mal auf den Mundenhof?“). Ein Ja übernimmt den Ort als Bodenaktivität. Ein Nein oder „weiß nicht“ verwirft den Vorschlag, das bisherige Vorhaben bleibt.
4. **Ergänzen statt ersetzen:** Auch Minuten später kann der Pilot ergänzen („in Freiburg noch bummeln und einkaufen“). Das Vorhaben wächst, es wird nicht komplett ersetzt.
5. **Zusammenfassung:** Nach einer Weile fasst Maren die Planung zusammen. Daraus entsteht das Briefing (Strecke, Vorhaben, Bodenziele, ihr persönlicher Gedanke). Danach ist der Ausflug **bereit**.
6. **Anzeige:** Der bereite Ausflug erscheint oben bei den **Missionsanfragen** (Folgemissions-Banner). ✓ öffnet ihn regulär als Freiflug mit Route, Ziel und Briefing. ✗ löscht ihn.
7. **Fliegen:** Die Landung am Ziel wird zugeordnet (§21). Danach verschwindet der Ausflug aus den Anfragen, das Erlebnis geht ins Gedächtnis.

**Bausteine, die es schon gibt:** Cloud-Feld `companionTrips` und Landungszuordnung (§21), `einkehr_suchen` (OpenFreeMap-POI, Etappe 6), Zielvorrat aus Wikidata (`tracker-companion-goals.js`), alter Sucher C13 (`tracker-companion-research.js`: OpenFreeMap 4,2 km um den Zielplatz), Folgemissions-Banner mit Annehmen und Verwerfen (`mission-followup.js`), Freiflug-Übernahme mit Briefing (`gaAdoptCompanionIdea`).

**Entscheidungen des Users (17.12.2026):**
- **Abschluss automatisch:** Nach 5 Minuten ohne neue Ergänzung, bei abgeschlossenem Flug oder Sim-Ende schreibt Maren still Zusammenfassung und Briefing (ein Textabruf), der Ausflug wird **bereit**. Spätere Ergänzungen bleiben möglich und lösen ein neues Briefing aus.
- **Ergänzen direkt mit Rückmeldung** (folgenarm wie Merken, keine Rückfrage). Ein Fehlgriff wird im Gespräch korrigiert.
- **Sucher gleich im Gespräch:** Sobald der Fund da ist, in der nächsten Gesprächspause. Nur solange die Planung offen ist, höchstens einmal je Ausflug, nicht bei Ruhe. Feste Rückfrage nach Marens Satz, Ja übernimmt den Ort.
- **Anzeige nur bei den Missionsanfragen** (Folgemissions-Banner). Das Ausflugs-Panel bleibt nur für Altbestände der Tracker-Liste; die Cloud-Anzeige dort aus §21 fällt weg.

**Bauplan:**
- `pax-companion-trips-core.js`: Eintrag bekommt `status` (planning/ready), `activities` (bis 6 kurze Vorhaben), `places` (bis 3 Bodenziele mit Name, Art, Lage), `briefing` (bis 700 Zeichen), `updatedAt`. `flown` entfällt: Eine zugeordnete Landung löscht den Ausflug, das Erlebnis steht im Gedächtnis.
- Werkzeuge: `ausflug_planen` (act, wie §21, legt mit Status planning an, startet den Sucher), `ausflug_ergaenzen` (direct: Vorhaben ergänzen oder ersetzen, für den Ausflug in Planung oder einen genannten), `ausfluege_ansehen` (lesend). Der Ausflug in Planung steht als Daten im Systemtext, damit Maren von sich aus nach dem Vorhaben fragt.
- Sucher (`tracker-companion-trip-scout.js`): OpenFreeMap-POI um den Zielplatz (Ausflugsziele wie Zoo, Museum, Burg, Aussicht, Park, Bad), Auswahl über Kachelrang und Entfernung, ohne Namenslisten und ohne Modellabruf. Treffer → Eigeninitiative `trip_idea` mit Vorschlag `ausflug_ergaenzen` (Ort).
- Briefing (`tracker-companion-trip-briefing.js`): ein JSON-Abruf Flash-Lite mit Strecke, Vorhaben, Bodenzielen, Marens Gedanken und Persona, Zeitlimit; scheitert er, entsteht ein Briefing aus den Daten ohne Modell.
- Web (`companion-trip-offers.js`): liest das Cloud-Feld wie in §21 und liefert bereite Ausflüge als Einträge im Missionsanfragen-Banner (`mission-followup.js`). ✓ öffnet regulär als Freiflug mit Route und Briefing (`gaAdoptCompanionIdea`), ✗ löscht per `fieldPatch`.

### 22.1 Gebaut (17.12.2026, lokal, Release Tracker v728 Alpha nur nach OK)

- **Kern** `pax-companion-trips-core.js`: wie im Bauplan. Doppelt heißt jetzt gleiches Profil und gleiche Strecke. `addActivity` ergänzt (gleiche Vorhaben ohne Groß-/Kleinschreibung nur einmal) oder ersetzt, `addPlace` nimmt höchstens 3 Bodenziele; beide setzen `updatedAt` und öffnen die Planung wieder (`status` planning), das alte Briefing bleibt bis zum neuen sichtbar.
- **Tracker** `tracker-companion-trip-planning.js` (eigener Baustein, der Werkzeugkasten reicht nur durch): `ausflug_planen` (act, `nach`, `von`, `vorhaben`, `gedanke`), feste Rückfrage „Ein Ausflug von … nach …, etwa … Flug: Soll ich uns das für später festhalten?“. Schon geplant → kein zweiter Eintrag, die Planung geht an diesem weiter. `ausflug_ergaenzen` (direct, `vorhaben`, `ersetzen`, `ausflug`): ohne Angabe der Ausflug in Planung, sonst der zum genannten Platz; ehrliche Rückfrage, wenn unklar. `ausfluege_ansehen` mit Vorhaben, Bodenzielen und Stand. Der Ausflug in Planung steht als Daten im Systemtext, ohne Vorhaben mit dem Hinweis „noch nicht besprochen“. Zielname und Bodenziele gehen in die Erkennungshilfe.
- **Sucher** `tracker-companion-trip-scout.js`: **Wikidata statt OpenFreeMap** (Abweichung vom Bauplan, Messung Freiburg 17.12.2026: In den OFM-Kacheln ist jedes Gehege des Mundenhofs eine eigene „attraction“, ohne Bedeutungsmaß). Eine Umkreisabfrage 8 km um den Zielplatz mit festen Klassen (Zoo, Tierpark, Park, Museum, Kathedrale, Kirche, Kloster, Burg, Ruine, Schloss, Stadttor, Aussichtsturm, Berg, See, Wasserfall, Altstadt, Theater, Bad …), Rang nach Zahl der Wikipedia-Sprachversionen, kein Modellabruf, keine Namensliste. Proben: Freiburg → Münster, Augustinermuseum, Burg Zähringen …; Konstanz → Mainau, Kloster Reichenau, Münster; Winzeln → Burg Herrenzimmern. Vorschlag frühestens 10 s nach dem Anlegen, nur bei offener Planung, ohne offene Rückfrage und ohne Ruhe, einmal je Ausflug und Sitzung. Eigeninitiative `trip_idea` mit fester Rückfrage „Sollen wir das mit einplanen?“, das Ja schreibt das Bodenziel. Die Zeile im Ansageprompt gegen eigene Fragen gilt jetzt für alle Aktionen (war funkspezifisch).
- **Briefing** `tracker-companion-trip-briefing.js`: ein JSON-Abruf `gemini-3.5-flash-lite`, 15 s, Persona aus dem Profil, nur Daten aus dem Plan; sonst Briefing aus den Daten. Auslöser: Prüftakt 30 s mit 5 Minuten Ruhe seit `updatedAt`, abgeschlossener Flug, Sim-Ende (`core.disconnect` → `toolbox.flush`), Missionsstart (`reset`). Wurde inzwischen ergänzt, verwirft der Schreibschritt das Briefing und die nächste Runde folgt.
- **Landung:** löscht den Ausflug (`trips.remove`), Sitzungsnotiz „Gemeinsam geplanten Ausflug von … nach … geflogen, vorgehabt: …“.
- **Web** `companion-trip-offers.js`: hält das Feld lokal je Pilot (aus `gaApplyCloudCompanionTrips` bei vollständigen Profilabrufen) und liefert bereite Ausflüge an `mission-followup.js` (Zähler, „neu“-Markierung, Liste). Eintrag „Ausflug mit Maren: EDTL → EDTF“, Vorhaben · Bodenziele · Minuten, Briefing als Vorschau. ✓ löst die Plätze über `getAirportData` auf und öffnet den Freiflug mit Briefing (`gaAdoptCompanionIdea`); der Eintrag bleibt bis nach dem Flug. ✗ löscht nach Rückfrage per `fieldPatch` gegen die gelesene Revision (bis 3 Versuche). `pax-companion-ideas.js` ist wieder im Stand von `origin/main`, `companion_ideas` start nimmt wieder nur IDs der alten Tracker-Liste. Ohne Bindung an den Kern fragt Maren trotzdem nicht nach dem Wohin: Die geöffnete Route zählt als Ziel.
- **Tests:** `tracker-companion-trips.test.js` (15: Kern, Cloud, Planen, Ergänzen/Ersetzen, Sucher mit Wartezeit/Ruhe/offener Frage/einmalig, Briefing nach Ruhe und bei Sim-Ende mit Datenrückfall, Landung mit Gegenproben, Wikidata-Auswertung), `tools/flight-companion-trips-selftest.cjs` (Banner, nur bereite Ausflüge, ✓ Freiflug mit Briefing, ✗ fieldPatch).
- **Live-Korpus** (Sitzungen M–O in `tools/companion-goal-live-probe.cjs`, am Boden in Lahr, **25 von 25** freigegebenen Abrufen): 
  - M: „Wir könnten ja mal wieder nach Freiburg fliegen“ → feste Rückfrage, Ja legt an; „Einfach in der Altstadt Kaffee trinken“ → ergänzt; der Sucher brachte nach 12 s das Münster („Sollen wir das mit einplanen?“), Ja → Bodenziel; Briefing per Modell, Ausflug bereit.
  - N: Konstanz, Ja; Maren fragte von sich aus nach dem Vorhaben; „Kaffee trinken am See“ ergänzt; Vorschlag Mainau, „Ach nee“ → verworfen, Kaffee bleibt; „bummeln und einkaufen“ ergänzt (Budget danach erschöpft).
  - O: Freiburg, Ja, Maren fragte nach dem Plan; Vorschlag Münster, „Hm, weiß nicht“ → verworfen; Briefing ohne Vorhaben.
  - Nachgebessert: Das Modell erfand beim Anlegen ein Vorhaben („Hinfliegen und eine schöne Zeit haben“) → `ausflug_planen` hat kein Vorhaben-Feld mehr, das Ja-Ergebnis verweist auf `ausflug_ergaenzen`. Beim Ergänzen wiederholte es das Bisherige („Kaffee trinken am See, bummeln und einkaufen“) → Beschreibung „nur das Neue“, und der Kern ersetzt ein Vorhaben, das der neue Text wörtlich enthält. Die Interessen der Persona färbten das Briefing („Technik-Trip“) → Briefing bekommt nur Name und Charakter. Nach dem Ja rief das Modell einmal `ausflug_planen` erneut auf; die Antwort „schon geplant“ ist folgenlos (hingenommen).


### 22.2 Angenommener Ausflug und Zurückstellen (17.12.2026, lokal, gehört zu v728)

Lücke aus 22.1: Nach ✓ wusste Maren im Flug nichts vom Ausflug; der Tracker erkannte ihn erst an der Landung. User 17.12.2026: Wer den Ausflug annimmt, mit dem rechnet Maren; ändert man im Flug die Pläne, stellt sie ihn zurück, statt ihn zu vergessen.

- **Annehmen:** ✓ öffnet den Freiflug und schreibt `startedAt` per `fieldPatch` an den Eintrag (`core.start`, nur bereite Ausflüge). Der Klick ist die Freigabe, keine Erkennung über Wortlaut. Der Tracker sieht das im gemeinsamen 90-s-Abgleich (`core.active`: angenommen, höchstens 12 h alt). Maren bekommt Von, Nach, Vorhaben, Bodenziele und Briefing als Daten („Ausflug, den ihr heute gemeinsam fliegt“), die Namen gehen in die Schreibhilfe der Erkennung. Log `COMPANION_TRIPS accepted to=…` ohne Inhalt. Im Banner steht „heute angenommen“. Eine Ergänzung im Flug öffnet nur die Planung, der Ausflug bleibt angenommen.
- **Zurückstellen:** neues Werkzeug `ausflug_verschieben` (act), nur angeboten, solange ein Ausflug angenommen ist. Feste Rückfrage „Dann stellen wir den Ausflug nach X für ein anderes Mal zurück, er bleibt gespeichert. Einverstanden?“; erst das Ja löscht `startedAt`, setzt `postponedAt` und zählt `postponements`. Gedächtnisnotiz „…zurückgestellt, nicht geflogen (Grund), vorgehabt war: …“. Der Ausflug bleibt bei den Missionsanfragen („zurückgestellt am …“). Die Route auf der Karte bleibt; ein neues Ziel setzt man wie sonst (`ziel_setzen`, `direct_to`) oder fliegt frei weiter.
- **Landung:** Mit angenommenem Ausflug zählt jede echte Landung an seinem Zielplatz (auch nach einer Zwischenlandung), weiterhin nur mit Abhebepunkt (Slew zählt nicht). Landung woanders lässt ihn angenommen; nach 12 h ist er ohne Notiz nicht mehr aktiv.
- **Tests:** `tracker-companion-trips.test.js` 18 (neu: Kern Annehmen/Zurückstellen, Prompt/Werkzeug/Ja/Gedächtnis, Landung nach Zwischenstopp, Slew, Landung woanders), Banner-Selbsttest prüft die `startedAt`-Schreibung und „heute angenommen“.
- **Offen:** Bricht man den Freiflug in der App ab, bleibt der Ausflug im Tracker angenommen, bis Maren ihn zurückstellt, er geflogen wird oder 12 h vergehen. Live-Probe des Zurückstellens steht aus (Budget aufgebraucht), Sim-Feldtest offen.

### 22.3 Drei Flugarten: Freiflug ohne Ziel, spontanes Ziel, geplanter Ausflug (17.12.2026, lokal, gehört zu v728)

User 17.12.2026: Jede Flugart ist jederzeit erreichbar, über Marens Vorschlag, eigenen Wunsch oder die App. Zurückstellen räumt die Karte komplett ab („blanker Freiflug“). Ablaufbild mit allen Übergängen: `analysis/companion-flight-modes-2026-12-17/index.html` (vom User abgenommen, inkl. drei Entscheidungen: App-Routenänderung → einmal nachfragen; nach der Landung am Ausflugsziel fragt der nächste Flug wieder; „Schlag was vor“ bleibt bei spontanen Zielen).

- **Flugbeginn** (einmal je Flug, ohne Route/Ziel, statt „Wohin?“): Liegen Ausflüge in der Liste, schlägt Maren einen vor (`trip_offer`, zuerst einer ab dem aktuellen Platz, sonst der zuletzt geplante). Feste Frage „Wollen wir den Ausflug nach X heute fliegen?“. Nach einem Nein fragt sie einmal „Wohin dann?“ (Hinweis im Prompt, bis eine Route liegt); ohne Ausflüge die gewohnte Frage nach dem Wohin.
- **`ausflug_starten`** (act): Ausflug aus dem Gespräch heute fliegen („Was hatten wir geplant?“ → „den nach Konstanz“). Ein anderer angenommener Ausflug wird in derselben Frage zurückgestellt; eine bestehende Route wird ersetzt (gesagt). Auch ein Ausflug in Planung lässt sich starten, das Briefing kommt dann aus den Daten.
- **Route vom Tracker:** `cockpitTools.companionRoute` legt die Freiflug-Route ab Startplatz (live mehr als 3 NM weg: ab Position) mit Briefing `{title, story, companionTrip}`. EFB zeigt es auf der vorhandenen Briefing-Karte, die App über `gaCompanionTripRouteApplied` im Briefing-Fenster. Wurde in der App angenommen (✓), legt der Tracker die Route nach dem nächsten Abgleich selbst (bis 15 min nach der Annahme, ein Versuch).
- **Abräumen:** `cockpitTools.clearCompanionRoute` leert Route und Zielmarke und setzt `companionCleared {id, reason, to, at}` in der Navigation bis zur nächsten Route. Die App beendet ihren privaten Flug nur auf dieses Signal hin, ohne Mission, höchstens 5 min alt und nur, wenn ihr Ziel noch `to` ist (`gaCompanionTripCleared` → `clearAppMissionState`). Eine leere Route allein räumt in der App weiterhin nichts ab.
- **Zurückstellen räumt ab:** `ausflug_verschieben` und neues `ohne_ziel_weiter` (act; ohne Ausflug: „Soll ich Route und Ziel von der Karte nehmen?“). `direct_to` mit laufendem Ausflug fragt in einem Satz „…Dann stellen wir den Ausflug nach X zurück und fliegen von hier direkt dorthin?“, die Direct-To-Route bleibt.
- **App ändert die Route** eines angenommenen Ausflugs (Ziel ≠ Ausflugsziel): Maren fragt einmal je Annahme „Fliegen wir doch nicht nach X? Soll ich den Ausflug zurückstellen?“ (`trip_route_changed`); bei Ja zurückgestellt, die Route der App bleibt.
- **Tests:** `tracker-companion-trips.test.js` 24 (neu: Vorschlag zu Flugbeginn mit Platzwahl, Nein-Hinweis, Starten/Ersetzen, Zurückstellen mit Abräumen, Direct-To mit Zurückstellen, ohne Ziel weiter, App-Annahme/Routenänderung), `tracker-cockpit-tools.test.js` 10 (Ausflugsroute, Abräumen, Mission), Banner-Selbsttest (Briefing-Fenster, Abräumen nur bei passendem Ziel).
- **Live** (23 Abrufe, Probe P bis S, am Boden in Lahr): P Vorschlag „…Wollen wir den Ausflug nach Freiburg heute fliegen?“ → Ja → Route mit Briefing, Maren erzählt auf Nachfrage Kaffee und Münster. Q Nein → „Wo soll es stattdessen hingehen?“ → Offenburg markiert, Ausflug unberührt. R in der App angenommen → Tracker legt die Route, „Wo fliegen wir hin?“ → „Nach Freiburg! … Kaffee … Münster“, verschieben → Ja → Karte leer, frei weiter. S Liste ansehen → Konstanz starten → „doch lieber direkt nach Offenburg“ → eine Frage, Direct-To, Konstanz zurückgestellt. Hingenommen: Nach einem Ja ruft das Modell manchmal das Werkzeug erneut auf („fliegt ihr heute schon“, folgenlos).
- **Offen:** Sim-Feldtest (Route/Briefing im EFB, App-Abräumen am echten Gerät), Abbruch des Freiflugs in der App meldet weiterhin nichts an den Tracker (dafür fragt Maren bei geänderter Route nach).

## 23. Codex-Audit v728: Absicherung und Profilregler (17.12.2026, Plan, User-Entscheidung)

Statisches Audit von Codex auf v728 (`528388ad2`), alle sieben Funde im Code bestätigt. Architektur bleibt; nachgeschärft werden die Grenzen (bestätigte Aktionen, Navigation, Trennung der Paxe, Gedächtnis).

### 23.1 Paket A: Absicherung (eigener Chat, Tracker v729)
- **Bestätigung nur über `bestaetigen`:** Wiederholter Aufruf mit gleichen Argumenten (`dialog.matches`) oder gleicher Wirkung (`effectKeys`) führt nicht mehr aus. Antwort ans Modell: Vorschlag offen, bei Zustimmung `bestaetigen` mit der ID. Kein zweites Vorlesen. Live-Gegenproben: Rückfrage zum Vorschlag („War das wirklich die Frequenz von Freiburg?“), schlichtes Ja, Ja ohne Bezug.
- **Profil/Sitzung nach jedem `await`** in der Ausflugsplanung prüfen (`landing`, Anlegen mit `planningId`, Briefing), wie im Gedächtnismodul (Generation).
- **Abräumen nur eigener Route:** `clearCompanionRoute` löscht nur, wenn die liegende Route noch zum Ausflug gehört (`briefing.companionTrip` bzw. Ziel); sonst bleibt sie. Ausflug starten: erst Cloud-Eintrag, dann Route.
- **Vergessen vollständig:** `vergessen` entfernt auch die passende Flugnotiz aus `merken`.
- **Dauerhaft merken** meldet erst nach erfolgreichem Schreiben „dauerhaft gemerkt“.
- **Messen:** Logzeile für ausgelassene Auswertungen (`queued >= 3`), Abrufzähler je Flug und Modell (ohne Inhalte) im Log zum Flugende.
- Live-Budget: etwa 20 Abrufe.

**Stand (18.12.2026, ausgeliefert mit Tracker v729 Alpha):**
- **Bestätigung** (`tracker-companion-core.js` `turnTools().run`): Wiederholung mit gleichen Argumenten oder gleichem Wirkungsschlüssel → `stillOpen()`: Antwort `vorschlag offen, nicht ausgeführt` mit ID und Hinweis auf `bestaetigen`, `final: false`, kein `speak`. Der Vorschlag bleibt für den nächsten Zug offen. „Bereits ausgeführt“ im selben Zug bleibt.
- **Ausflugsplanung** (`tracker-companion-trip-planning.js`): `profileGen` (Profilwechsel) und `sessionGen` (dazu Mission und Sim-Ende). Anlegen und Ergänzen setzen `planningId` und starten den Sucher nur ohne Wechsel. Landung prüft Profil nach dem Katalog und vor der Gedächtnisnotiz. Das Briefing nutzt die Persona vom Start und schreibt bei Wechsel nicht. `launch` bricht bei Wechsel ab.
- **Navigation:** `clearCompanionRoute({trip})` räumt nur die Route mit dieser `briefing.companionTrip` ab oder eine Route ohne Ausflugs-ID zum Ausflugsziel. Sonst `kept: true`, und Route und Zielmarke bleiben (Log `trip_route_cleared … kept=foreign`). „Ohne Ziel weiter“ ohne Ausflug räumt wie bisher alles ab. `ausflug_starten`: erst `start` in der Cloud, dann die Route. Scheitert die Route, bleibt der Ausflug angenommen und Maren sagt es ehrlich (kein zweiter Versuch über den Abgleich).
- **Gedächtnis:** `vergessen` meldet den Text über `onForget` an `toolbox.forgetNote` (gleicher Text nach Normalisierung, keine Ähnlichkeit). `keep` ist async und meldet „dauerhaft gemerkt“ nur nach erfolgreichem Schreiben (`save` gibt `true`). Sonst fällt der Eintrag wieder heraus, Antwort „nur für diesen Flug“.
- **Messen:** `tracker-companion-call-meter.js` zählt Gemini-Abrufe je Modell über den `fetchRemote` des neuen Kerns (Gespräch, Erkennung, TTS, Gedächtnis, Briefing) und schreibt `COMPANION_CALLS` bei `completedFlight` und Sim-Ende. Ein ausgelassener Auszug schreibt `COMPANION_MEMORY event=extract_skipped`.
- **Tests:** Kern 28 (alte Tests „Wiederholung bestätigt“ umgeschrieben, neu: Rückfrage hält offen), Ausflüge 28 (+4), Cockpit 11 (+1), Gedächtnis +2, Werkzeugkasten +1, Zähler 1. Suite 2361/2363, 2 übersprungen. Ein Missions-Intercom-Test (`intercom v699`, Log ohne „118“) schlug einmal fehl, ist einzeln und im zweiten Lauf grün; flackert.
- **Live** (`tools/companion-goal-live-probe.cjs` U–W, 21 Abrufe): siehe `docs/Technische Befunde.md` 17.12.2026. Kurz: keine Ausführung ohne `bestaetigen`. Ein wiederholter Aufruf nach „Ja“ kostet einen Schritt. Eine Rückfrage lässt den Vorschlag verfallen (Entscheidung offen, ob ein Lesezug ihn offen halten soll).
- **Nachschau hält offen** (User 18.12.2026): Ein Zug, der nur lesende Werkzeuge nutzt (etwa die Funkliste bei einer Rückfrage zum Vorschlag), lässt den offenen Vorschlag stehen; jedes andere Werkzeug oder ein Zug ohne Werkzeug lässt ihn wie bisher verfallen. Die 60-s-Grenze des Dialogs bleibt. Ausführen nur über `bestaetigen`. Tests +2 (Kern 30), Live-Probe U erneut (5 Abrufe): Rückfrage → Funkliste, Vorschlag offen, Ja → `bestaetigen`, einmal ausgeführt.

### 23.2 Paket B: Profilregler im neuen Kern (eigener Chat nach A)
- **Eigeninitiative:** 0 = nur selbst bestellte Erinnerungen und Verkehrswarnungen (keine Zielfrage, kein Ausflugsvorschlag, kein Plaudern); Mitte = heutiges Verhalten; hoch = zusätzlich gelegentliche eigene Bemerkungen (darf später kommen).
- **Regler ohne Gegenstück** (Ortsgedächtnis, passende Erinnerungen, Wissen über das VFR Multitool): im Editor ausblenden, solange der neue Kern läuft; anbinden nur, wo es fehlt.
- **Gedächtnistext** in `i18n/de.js` (und en) auf den neuen Kern bringen (acht Gesprächspaare, Langzeitdatei, Hintergrundauswertung).

**Stand (18.12.2026, lokal gebaut, Release Tracker v730 Alpha mit Web nur nach OK):**
- **Prüfung, was der neue Kern liest:** Wesen aus Gesprächigkeit, Humor, Direktheit und Erfahrung (`persona()` im Kern); Gedächtnis aus `fileMemory`, `flightPreferences`, `personalPreferences`, `sharedFlights` (`tracker-companion-recall.js`). Ohne Wirkung: `placeMemory`, `contextualRecall`, `knowsMultitool` sowie die Regler Neugier, Flugangst, Abenteuerlust (Flugangst las auch der alte Kern nirgends). Eigeninitiative las bis v729 nur der alte Kern.
- **Eigeninitiative 0** (`traits.initiative === 0`): Der Kern gibt `reserved` an `toolbox.observe`. Der Werkzeugkasten fragt dann nicht nach dem Wohin und bietet keinen Ausflug an (`destinationEvent`), die Ausflugsplanung führt ihre Buchführung (Abheben, Landung, Prüftakt, Briefing) weiter, meldet aber nichts (kein `trip_idea`, kein `trip_route_changed`). Selbst bestellte Erinnerungen und Verkehr kommen wie bisher. Antworten auf Ansprache bleiben unverändert. Wird der Regler im Flug wieder angehoben, gilt sofort das heutige Verhalten (die Zielfrage kann dann noch kommen, solange keine Route liegt).
- **Mitte und hoch (1–10):** heutiges Verhalten. Eigene Bemerkungen bei hoher Stufe sind nicht gebaut (darf später kommen).
- **Editor** (`pax-companion-settings.js`): Ortsgedächtnis, passende Erinnerungen und VFR-Multitool-Wissen sind ausgeblendet (User 18.12.2026: für alle, die Web-App weiß nicht, welcher Kern läuft). Ihre Werte bleiben im Profil, der alte Kern (OpenAI-Stimme, Notschalter `companion-core.json`) nutzt sie weiter. `legacyCore = true` zeigt sie und die alte Taktbeschreibung wieder. Der Hinweis unter dem Regler beschreibt Stufe 0 und 1–10 (`companions.initiativeOff`, neu `companions.initiativeOn`) statt Chance/Pause/Stundenlimit. Die Dateizeile nennt die Langzeitdatei `<profil>-<32 Zeichen>.longterm.json` mit demselben Hash wie der Tracker.
- **Texte** (de/en, EFB-Kopien per `sync-efb-web-assets.js`): Gedächtnishinweis mit acht Gesprächspaaren (alle gehen bei jeder Antwort mit), 15 min Pause, Hintergrundauswertung nach jeder gehörten Antwort, Sitzung bis Sim-Ende/Missionsstart/Trackerende, Zusammenfassung fürs Langzeitgedächtnis nur mit einem Merken-Schalter, ohne Datei nur bis zum Trackerende. Dateihinweis ohne `.experiences.json`/„fiction“. „Gemeinsame Freiflüge merken“ ohne Ortsgedächtnis-Zusatz.
- **Offen (User 18.12.2026: später entscheiden):** Neugier, Flugangst, Abenteuerlust anbinden oder ausblenden.
- **Tests:** Kern +1 (reserved nur bei 0), Werkzeugkasten +1 (keine Zielfrage, bestellte Erinnerung kommt), Ausflüge +1 (kein Angebot, kein Suchervorschlag, keine Nachfrage zur geänderten Route; die Mitte behält den Vorschlag), Editor-Selbsttest (ausgeblendet, Werte bleiben, Hinweistexte de/en, Dateiname).
- **Live** (`tools/companion-goal-live-probe.cjs` X/Y, am Boden in Lahr mit gespeichertem Ausflug nach Freiburg, 11 Abrufe): Y (Stufe 0) 72 s ohne eigenen Satz und ohne Abruf, bestellte Erinnerung nach einer Minute gesprochen, Frage nach den Ausflügen normal beantwortet. X (Mitte, Standard-Maren 9) nach 47 s Ausflugsvorschlag mit fester Frage, Erinnerung, Antwort. Suite 2366/2368, 2 übersprungen.
- **Nebenbefund (nicht Paket B):** In X antwortete der Pilot auf den offenen Ausflugsvorschlag mit „Erinner mich in einer Minute an den Motorcheck.“ Das Modell rief `bestaetigen` und `erinnern` im selben Zug, der Ausflug wurde gestartet und die Route gelegt. Die Freigabe hängt damit allein an der Modellentscheidung für `bestaetigen`; ein Ja kam nicht. Entscheidung offen (siehe `docs/Technische Befunde.md` 18.12.2026).

### 23.2a Vorhaben: Eigene Bemerkungen je Stufe der Eigeninitiative (User 18.12.2026, auf den Fahrplan, später ausarbeiten)

**Ziel:** Der Regler Eigeninitiative soll halten, was ein Nutzer darunter versteht: Je höher die Stufe, desto öfter meldet sich Maren von selbst mit einer eigenen Bemerkung, Frage oder Erinnerung, die zur Lage passt. Heute ist er im neuen Kern nur ein Ein-Aus-Schalter: 0 = nur Bestelltes (Erinnerungen, Verkehr), 1–10 wirken gleich (Zielfrage, Ausflugsvorschlag, Sucher, Nachfrage bei geänderter Route).

**Entscheidung des Users (18.12.2026):**
- Möglichkeit 3 ist das Ziel: Bemerkungen nachbauen, die Stufe steuert die Häufigkeit.
- Name („Gesprächigkeit · Eigeninitiative“) und Hinweis bleiben bis dahin, das Feature steckt nur im Entwickler-Build.
- Kein Umbau zum Schalter; die Profile behalten ihre Werte 0–10.

**Voraussetzungen (warum später):**
1. Bestätigungsbefund geklärt: Ein fremder Beitrag kann einen offenen Vorschlag über `bestaetigen` auslösen (§23.2 Nebenbefund). Mehr eigene Züge erhöhen die Gelegenheit dazu.
2. Kosten gemessen: `COMPANION_CALLS` aus Feldtestflügen (v729 und später) als Grundlage für Häufigkeit und Stundenlimit je Stufe, zusammen mit der Modellwahl (§23.3).
3. Feldtests der Bausteine, auf denen Bemerkungen aufsetzen: Ortswissen, Landschaft, Gedächtnis, Ausflüge.
4. Werkzeugkasten nach Fachbausteinen aufgeteilt (§23.4), bevor ein neuer Baustein dazukommt. Erledigt 18.12.2026 (lokal, Schnitt in §23.4).

**Ausarbeiten (Leitlinien §3):**
- **Anlass aus Daten, nicht aus dem Prompt:** Landschaft unter uns, Ortswissen über Kennungen, Gedächtnis (offene Themen, gemeinsame Flüge), Flugphase. Keine Beispielsätze, keine Schlüsselwortlisten.
- **Takt je Stufe:** Chance, Mindestpause, Stundenlimit. Vorbild ist `initiativePacing` im Profilkern; Relevanz und Ausguck des alten Kerns (`tracker-companion-relevance.js`, `tracker-companion-lookout.js`) prüfen und übernehmen statt neu erfinden.
- **Ruhefenster:** Funk, Anflug und Landung, Pilot spricht, offene Rückfrage, Ruhe-Wunsch, Mission.
- **Bemerkungen sind lesend:** Sie lösen keine Aktion aus und öffnen keinen Vorschlag.
- **Editor:** Danach Name und Hinweis auf das neue Verhalten bringen (de/en). Stufe 0 bleibt wie in §23.2.
- **Prüfung:** Live-Probe mit Budget nach User-OK, dazu Feldtest mit Abrufzähler.

**Ergänzung User (18.12.2026): Persönlichkeit soll mehr einspielen, Anlässe zum Reden aus der Umwelt.**
- **Interessantes unter uns, nach Persona und Interessen:** Vorbild ist der Ausguck des alten Kerns (Flight Companions, Stand 12./13.12.2026): eigene OpenFreeMap-Umgebungskacheln um die Position, Themen wie Burgen, Ruinen, Gotteshäuser, Türme, Flugplätze, Seen, Flüsse, Gipfel; Interessen über Themenbegriffe als Bonus, Relevanzschwelle, je Kategorie eine Entscheidung pro Sitzung, Pause nach Gespräch. Die Kachel-Umkreissuche war dafür als Quelle gedacht und muss im neuen Kern noch ausgearbeitet werden (Abgleich mit Sicht/Ortswissen über Kennungen, damit eine Bemerkung später nachgeschlagen werden kann).
- **Charakterregler mit Wirkung:** Flugangst (las auch der alte Kern nie), Neugier, Abenteuerlust. Flugangst/Vorsicht bestimmt, wie stark sie auf Turbulenz, Böen, starke Querlage, harte Landung reagiert; Neugier, wie oft sie bei Landschaft und Objekten nachfragt; Abenteuerlust, wie gern sie Ziele und Ausflüge vorschlägt. Damit ist auch die offene Entscheidung aus §23.2 (anbinden oder ausblenden) beantwortet: anbinden.
- **Dynamische Anlässe aus Telemetrie und Umgebung, nicht aus dem Prompt:** Turbulenz und Böen (abgeleitete Werte aus SimConnect), Wetterwechsel (Wolken, Niederschlag, Sicht), Landschaftswechsel (Wald → Stadt → Wasser, Gebirge, Grenze), Flugphase. Je Anlass ein Datensatz an den Kern, der den Satz mit Persona formuliert; Stufe der Eigeninitiative steuert Häufigkeit, die Charakterregler die Schwelle je Anlassart.
- Reihenfolge und Voraussetzungen wie oben; erst Feldtest v731 auswerten.
- **Ausgearbeitet am 22.12.2026 als Paket I, siehe §23.13.**

### 23.5 Paket C: Fremder Beitrag ist kein Ja, Kartenaktionen zurücknehmen (User-Freigabe 18.12.2026, Tracker v731 Alpha)
**Anlass:** Live-Probe Paket B, Sitzung X: Auf einen offenen Ausflugsvorschlag sagte der Pilot „Erinner mich in einer Minute an den Motorcheck.“ Das Modell rief `bestaetigen` und `erinnern` **im selben Schritt** auf (Schritt 1, danach nur der Satz). Der Ausflug startete samt Route ohne Ja. Die bisherige Sperre hielt nur `direct`-Werkzeuge neben einem `act`-Werkzeug zurück; `bestaetigen` zählte dort nicht.

**(a) Strukturregel im Kern, ohne Wortliste** (`turnTools().run` in `tracker-companion-core.js`):
- `bestaetigen` führt nur aus, wenn der Zug sonst nichts anderes ändert, im selben Schritt und in früheren Schritten. „Anderes“ heißt: ein act- oder direct-Werkzeug mit anderem Namen als der offene Vorschlag, `ablehnen`, `ruhe`, `wieder_reden`. Nachschauen (read) zählt nicht, „Ja, und wie ist das Wetter?“ geht weiter. Eine Wiederholung derselben Aktion neben dem Ja zählt nicht (Sitzung V bleibt).
- Sonst „nicht ausgeführt“, der Vorschlag bleibt offen. Der Code hängt dessen feste Rückfrage an Marens Antwort an, die Frist läuft neu (`dialog.extend`). Log: `COMPANION_TURN … event=held proposal=…`.
- Nach einer ausgeführten Zustimmung bekommt ein späterer Schritt mit anderem ändernden Werkzeug „erst im nächsten Beitrag“.
- Die schärfere Fassung (nur `sprechen` neben `bestaetigen`) wurde verworfen. **Bleibt:** Ruft das Modell auf einen fremden Satz *nur* `bestaetigen` auf, greift die Regel nicht (Modellschwäche, hingenommen); dafür gibt es (b).

**(b) Zurücknehmen** (`tracker-companion-toolbox.js`, `tracker-companion-trip-planning.js`, `tracker-cockpit-tools.js`, `tracker.js`):
- Vor `ziel_setzen`, `direct_to`, `ziel_entfernen`, `ohne_ziel_weiter`, `ausflug_starten`, `ausflug_verschieben` (auch als Folgefrage und als Aktion der Eigeninitiative) legt der Werkzeugkasten den vorigen Stand ab: Freiflug-Route samt Briefing, Zielmarke, Abräum-Signal (`companionState`) und Annahme-Stand der Ausflüge (`startedAt`, `postponedAt`, `postponements`).
- Neues act-Werkzeug `rueckgaengig`, nur angeboten, solange etwas zurückzunehmen ist. Feste Rückfrage „Soll ich das zurücknehmen: …?“, erst `bestaetigen` stellt wieder her; die Route kommt mit neuer Revision, eine vorher leere Karte bekommt das Abräum-Signal `companion_undo`.
- Nur die letzte Aktion, 5 Minuten, einmal. Hat jemand anderes (App, anderes Gerät) Karte oder Ausflug seitdem geändert (Inhaltsstempel), geht es nicht mehr. Mission, Reset und Profilwechsel löschen den Stand. Ein Gedächtnisvermerk zum Zurückstellen bleibt stehen.

**Live (18.12.2026, Flash-Lite, 15 Abrufe):**
- Z1 Motorcheck-Satz auf offenen Ausflug: diesmal nur `erinnern`, kein `bestaetigen`; Vorschlag verfiel wie bisher, nichts gestartet.
- Z2 „Ja, und erinner mich …“: `bestaetigen+erinnern` im selben Schritt → `held`, Erinnerung gestellt, Ausflug nicht gestartet, Frage am Ende erneut. „Nimm den Ausflug zurück“ wurde dann passend `ablehnen`.
- Z3 in der Luft: Direct-To, schlichtes Ja (`bestaetigen+direct_to` derselben Aktion → einmal ausgeführt), „Mach das rückgängig“ → feste Rückfrage, Ja → Karte wie vorher. Das Ja brauchte einen Schritt mehr (erst `rueckgaengig` erneut, dann `bestaetigen`).
- Zurücknehmen nach Ausflugsstart nur im Test (`tracker-companion-trips.test.js`), nicht live.

**Offen:** Feldtest (ausgeliefert mit Tracker v731 Alpha, `docs/Tracker-v731-Release.md`).

### 23.3 Modellwahl
Gesprächskern bleibt bewusst fest auf Flash-Lite mit 3 Flash als Rückfall (`tracker-companion-turn.js`); die Tarifwahl gilt für Erkennung und Sprachausgabe. Neu entscheiden nach der Messung aus Paket A.

### 23.4 Backlog (kein Fehler)
Persönlichkeit/Interessen und besuchte Orte in der Zielbewertung, lokale Kacheln plus Wikidata im Zielvorrat, gebündelte Hintergrundauswertung mehrerer Züge. ~~Werkzeugkasten nach Fachbausteinen aufteilen~~ erledigt, siehe unten.

**Werkzeugkasten aufgeteilt (18.12.2026, lokal, Voraussetzung 4 für §23.2a; reiner Umbau, geht mit der nächsten Tracker-Version mit, `tracker.js` unverändert):**
`tracker-companion-toolbox.js` (vorher 1.086 Zeilen, jetzt 186) führt nur noch zusammen: feste Reihenfolge der Deklarationen (`ORDER`), Angebot je Zustand (`offers` des Bausteins), Zuordnung Werkzeug → Baustein, Diagnose-Log `COMPANION_TOOL call …`, Vorrang der Ereignisse in `observe` (fällige Erinnerung → Frage zu Flugbeginn → Ausflug → Verkehr) und das Einwickeln rücknehmbarer Aktionen. Jeder Baustein folgt dem Muster `createX({...})` mit eingefrorener Rückgabe `{tools, offers, run, …}`:

| Baustein | Werkzeuge | Dazu |
|---|---|---|
| `tracker-companion-tool-base.js` | – | Hilfsfunktionen, Objektarten (`KIND_WORDS`), letzte Telemetrie (`createFlightSample`), Umgebungsspeicher auf Abruf (`createSurroundingsLease`) |
| `tracker-companion-instruments.js` | `tank_ansehen`, `wetter_ansehen` | Verbrauchsproben je 5 s |
| `tracker-companion-radio-tools.js` | `funkliste_ansehen`, `naechste_plaetze`, `standby_frequenz` | `standbyProposal` (auch Flugplatzverzeichnis, Paket D), `spokenStation`/`spokenFrequency`, Namen für die Erkennung |
| `tracker-companion-place-tools.js` | `rausschauen`, `nachschlagen`, `einkehr_suchen` | `locate` (Orte für Erinnerungen und Ziele), Gesehenes/Nachgeschlagenes mit Nummern, Ortswissen-Satz im Systemtext |
| `tracker-companion-traffic.js` | `verkehr_ansehen`, `verkehr_beobachten` | Sichtungen als Eigeninitiative (2 s, nur in der Luft) |
| `tracker-companion-reminders.js` | `merken`, `erinnern`, `erinnern_ort`, `erinnerung_beenden` | Orts- und Überflugprüfung, Verfall, `forgetNote`, Ereignis mit Funkvorschlag |
| `tracker-companion-navigation.js` | `ziel_vorschlagen`, `ziel_setzen`, `direct_to`, `ziel_entfernen`, `ohne_ziel_weiter` | Zielauflösung inkl. gleichnamigem Flugplatz, Folgefrage Direct-To, Frage zu Flugbeginn mit zweitem Versuch |
| `tracker-companion-undo.js` | `rueckgaengig` | `undoable`, `wrapOutcome`, `wrapEvent`, Profilwechsel löscht |
| `tracker-companion-remarks.js` | keine (nur Ereignis `remark`, §23.13) | `heard`, `fits`, `silence()` aus dem Kern; Takt überdauert Flug-, Sitzungs- und Profilwechsel |
| `tracker-companion-stomach.js` | keine (nur Ereignis `nausea`, §23.13) | `update` je Takt, `event`, `fits`, `heard`, `voiceStage`; rechnet mit `tracker-pax-nausea-core` und `mission-comfort-core` |
| `tracker-companion-fear.js` | keine (nur Ereignis `fear`, §23.13) | `update` je Takt, `event`, `fits`, `heard`, `feeling`; `voiceMood`; Anlässe aus `tracker-companion-fear-triggers.js` (nur Telemetrie hinein, Anlass heraus), Stimmung, Aufgabe, Klang und Ersatzsatz aus `tracker-companion-mood.js` |
| `tracker-companion-landing.js` | keine (nur Ereignis `landing`, §23.13) | Erkennung der Aufsetzrate, Stufe, `event`, `fits`, `voiceMood`, Auskunft im Systemtext, `forget`; eigener Rahmen ohne Pausen und Kontingent; Aufgabe, Stimmung und Ersatzsatz aus `tracker-companion-mood.js` |
| `tracker-companion-weather-change.js` | keine | Wetterwechsel als Anlass für `tracker-companion-remarks.js` |
| `tracker-companion-landscape-change.js` | keine | Landschaftswechsel und Landesgrenze als Anlass für `tracker-companion-remarks.js` (§23.14); Flächen aus `areasAround`/`loadAreas` von `tracker-surroundings.js` (nur mit `areas: true`, setzt `createSurroundingsLease`). Der Gesprächsanfang aus dem Gedächtnis kommt als `opening` aus `tracker-companion-recall.js` |
| `tracker-companion-reactions.js` | keine | gemeinsamer Rahmen für Übelkeit und Flugangst: Pausen, Stundenlimit, Höhe, Vorrang; überdauert Flug-, Sitzungs- und Profilwechsel |

Eigenständig wie bisher: `tracker-companion-trip-planning.js` (Ausflüge, hängt seine Deklarationen an), `-goals.js`, `-sights.js`, `-dining.js`, `-trip-scout.js`, `tracker-pax-lookups.js`. Einkehr und Ziel brauchen einander (Einkehr am Ziel, Ziel über `locate`); der Werkzeugkasten bindet das spät über zwei Funktionen.

**Ein neuer Baustein** (etwa Bemerkungen aus §23.2a) bringt `tools` und `offers` mit, wird in die Teileliste und `ORDER` des Werkzeugkastens eingetragen und, falls er Ereignisse liefert, an seiner Stelle in `observeEvents`.

**Prüfung:** Deklarationen in fünf Zuständen (minimal, voll, mit Ziel und Zurücknehmen, mit Profil) Byte für Byte gleich; Differenzlauf alte gegen neue Fassung über 155 Schritte (alle Werkzeuge, Vorschläge mit `apply`, Folgefrage, Zurücknehmen, Erinnerungsereignisse, Frage zu Flugbeginn, Reset, Profil) mit gleichen Rückgaben, Abhängigkeitsaufrufen und 54 Logzeilen. Bestehende Tests unverändert; neu `tracker-companion-toolbox-parts.test.js` (9, je Baustein). Keine Live-Abrufe.

### 23.6 Paket D: Bodentest v731 – Gedächtnis sichern, Auswertung, Funk aus Katalog (User-Entscheidung 18.12.2026)
**Bodentest v731** (18.12.2026, EDTW, 19 Züge, alle Abrufe 200, Flash-Lite): Rückfrage zum Funkvorschlag hielt offen, Ja führte einmal aus (Paket A/C wirken); Ziel, Direct-To-Folgefrage, Zielwechsel, Ausflug anlegen/ergänzen/Sucher/Briefing, Erinnerung nach 60 s, Einkehr liefen. Antwortbereit 1,5–3 s.

**Befunde und Entscheidungen:**
1. **„Wohin?“ ging verloren:** Initiative `destination` 30 s nach Start, Wiedergabe brach ab (`reason=playback`, Ausgabe am PC noch nicht bereit), danach kein Versuch mehr (einer je Flug). → Scheitert die Wiedergabe, gilt der Versuch nicht als verbraucht; später erneut (höchstens ein zweiter Versuch).
2. **Standby „Freiburg“ nicht gefunden:** Die Funkliste enthält nur die 16 nächsten Plätze plus Route; EDTF fehlte ab EDTW. → Fehlt eine genannte Station, Nachschlagen im Flugplatzkatalog über Name/ICAO im Umkreis (Datensuche, keine Semantik), feste Rückfrage wie bisher.
3. **„Brantenkopf“ (Erkennungsfehler) nicht gefunden:** → Als zweiter Versuch den Korrekturvorschlag der Wikipedia-Suche nutzen; die feste Rückfrage nennt den gefundenen Namen.
4. **Direct-To „nach Freiburg“ ging auf die Stadtmitte:** → Hat ein Ort einen gleichnamigen Flugplatz (Katalog: Stadt/Name, Nähe), bietet die feste Frage den Flugplatz an („nach Freiburg, Flugplatz EDTF?“); ohne Flugplatz bleibt es der Ort. (User: übernehmen.)
5. **Gedächtnisauswertung schwach:** Sitzungsnotizen mit Dubletten (Freiburg 4×), erledigte Aktionen als „offen“, Ausflug ohne Ziel/Zeit, Brandenkopf fehlt; Rückblick vom 17.12. übernahm den Cappuccino (v725, damals nur Flugnotiz) nicht und legte schiefe „offen“-Punkte an. Ursache: Auszug und Rückblick sehen nur den Gesprächstext. → Ergebnisse des Zugs (ausgeführte Aktionen, angelegte Ausflüge mit Ziel/Zeitpunkt, gesetzte Ziele) als belegte Fakten an den Auszug; gleiches Thema ersetzen statt neu anlegen; im Rückblick haben Angaben über den Piloten Vorrang, „offen“ nur für tatsächlich Offenes. Modellwahl für Auszug/Rückblick nach `COMPANION_CALLS`/`COMPANION_API` prüfen.
6. **Wann gesichert wird (User: „so machen wir's“):**
   - Mission startet (wie bisher), Sim beendet (wie bisher).
   - **Neu:** Freiflug abgeschlossen (gelandet und Motor aus oder ~10 min am Boden) → Rückblick, damit jeder Flug einer langen Sim-Sitzung gesichert ist.
   - **Neu:** lange Gesprächspause (~30 min) → Rückblick.
   - **Neu:** Tracker beenden über Button/Tray: erst sichern und Rückblick anstoßen (Hinweis „Gedächtnis wird gesichert …“), dann beenden, höchstens ~15 s warten; sonst Nachholen beim nächsten Start wie heute.
   - Profilwechsel (anderer Pax) → Rückblick fürs alte Profil; **Reglerwert im selben Profil ändern beendet die Sitzung nicht mehr** (heute ungewollter Nebeneffekt: jede Profiländerung lädt neu und holt den Rückblick mitten im Flug).
   - Companion/Intercom ausgeschaltet → wie Sitzungsende.
   - `COMPANION_CALLS` zu jedem dieser Enden.
7. **Nebenbefund Leistung:** Beim Direct-To hing die Hauptschleife 1,5–2,5 s, während der Navigationsspeicher bis 18,6 MB lud (`TRACKER_TELEMETRY_DELAY`). Außerhalb des Companions, eigener Befund.

**Stand Paket D (18.12.2026, lokal gebaut, nicht ausgeliefert; nächste Tracker-Version Alpha, voraussichtlich v732, dazu ein Desktop-Release für die Wartezeit beim Beenden):**
1. **Frage zu Flugbeginn noch einmal** (`tracker-companion-toolbox.js` `destinationEvent`/`failed`, `tracker-companion-core.js` `announce`):
   - Kam die Frage nicht an (kein Ton, Wiedergabe abgebrochen, Zeitgrenze, Pax gerade beschäftigt), meldet der Kern `toolbox.failed(event)`.
   - Gilt nur für das Ereignis, das die Frage zu Flugbeginn gestellt hat, also „Wohin?“ oder ein Ausflugsvorschlag.
   - Höchstens ein zweiter Versuch, 30 s später. Log `destination_retry` und `destination_ask try=2`.
   - Unterbricht der Pilot selbst, gibt es keinen neuen Versuch.
2. **Standby aus dem Flugplatzverzeichnis** (`tracker-radio-service.js` `airportCatalog`, `standbyProposal`):
   - Der Funkdienst behält alle Plätze des Nearest-Abrufs (50 NM, gleiche Quelle). Die Funkliste zeigt weiter die 16 nächsten.
   - Findet die Funkliste die genannte Station nicht, sucht `standbyProposal` im Verzeichnis über die ICAO-Kennung oder ein Namenswort mit mindestens 4 Buchstaben. Das ist eine Datensuche, der nächste Platz zuerst.
   - Die Frequenzwahl läuft wie bisher.
   - Feste Frage: „Laut Flugplatzverzeichnis, 28 Meilen entfernt: Soll ich dir Freiburg Turm auf 118,255 ins Standby drehen?“ Log `standby_catalog`.
3. **Verhörter Ortsname** (`tracker-place-knowledge.js` `spelling`):
   - Findet `lookup` nichts, kommt ein einziger weiterer Abruf: `nearcoord:R,lat,lon intitle:<Name>~` mit `srinfo=suggestion`.
   - Genommen wird der Vorschlag der Suche, sonst der ähnlichste Titel. Höchstens ein Viertel der Zeichen und höchstens 2 dürfen abweichen.
   - Danach wird mit dem korrigierten Namen erneut gesucht. Bei gesehenen Objekten (`nearKm`) gibt es keine Korrektur.
   - Die feste Rückfrage nennt den gefundenen Titel. Log `COMPANION_PLACE spelling`.
4. **Flugplatz zum Ort** (`resolveGoal`/`sameNameAirfield`):
   - Wikipedia findet den Ort. Liegt im Katalog ein Platz mit gleichem Namen bzw. gleicher Stadt (oder einer beginnt mit dem anderen) höchstens 15 km entfernt, wird der Platz das Ziel.
   - Ausgeschlossen sind geschlossene Plätze, Hubschrauberplätze, Privatplätze und Plätze mit PPR.
   - Frage: „Freiburg, Flugplatz EDTF, 28 Meilen auf 8 Uhr: Soll ich …?“
   - `ziel_setzen` und `direct_to` haben den neuen Parameter `ortsmitte`, nur wenn der Pilot ausdrücklich den Ort selbst will.
   - Ohne Platz bleibt es der Ort. Log `goal_airfield`.
5. **Gedächtnis mit Belegen** (`afterTurn(user, model, facts)`):
   - Der Kern sammelt je Zug die Ergebnisse:
     - ausgeführte act-Werkzeuge mit ihrem Rückgabewert
     - Ergebnisse von direct-Werkzeugen
     - gefundene Namen beim Nachschlagen
   - Hinweise, Folgefragen und Tipps werden nicht übergeben.
   - Der Auszug bekommt diese Belege mit Datum und Uhrzeit, und die Regeln:
     - Gleiches Thema ersetzen statt neu anlegen.
     - Ausgeführtes ist erledigt, nicht offen.
   - Der Rückblick sieht das Datum jeder Notiz. Angaben über den Piloten haben Vorrang. „offen“ steht nur für wirklich Ausstehendes.
   - Keine Beispielsätze.
6. **Sichern** (`tracker-companion-recall.js`):
   - **Sicherungspunkte** (`checkpoint`):
     - nach der Landung Motor aus (`engRpm` < 100, neu aus der Telemetrie) oder 10 min am Boden
     - 30 min ohne gehörten Wechsel
   - Die Notizen gehen in den Rückblick, bleiben aber im Gespräch, damit der Rückflug den Plan kennt. Sie werden nicht doppelt gesichert, und die Sitzung zählt nicht neu.
   - Ein **Regler im selben Profil** übernimmt nur die Werte (`event=profile_values`). Gespräch, Sitzung und Zurücknehmen bleiben.
   - **Anderes Profil oder Companion aus:** Die Sitzung des alten Profils wird über dessen Datei nachgeholt, wie beim nächsten Start (Grund `profile` bzw. `off`). Gleiches gilt für:
     - Intercom in den Audioeinstellungen aus (`intercom_off`)
     - Companion-Schalter aus (`companion_off`)
   - **Trackerende** (`shutdownTracker`): Hat das Gedächtnis Ungesichertes, wartet der Tracker auf `close('tracker_quit')`, höchstens 15 s. Log `TRACKER_SHUTDOWN companion_memory=saved|timeout`.
     - Die Abmelde-Antwort an den Desktop trägt `graceMs`.
     - Desktop (`tracker-process.js`, `main.js`): Er wartet entsprechend länger, zeigt „Gedächtnis wird gesichert …“ und hat die Beendengrenze auf 28 s angehoben.
     - Ältere Desktops beenden nach 4 s hart, dann holt der nächste Start nach.
   - `COMPANION_CALLS` wird zu jedem Ende und Sicherungspunkt nach dem Rückblick geschrieben (`onEnd`).
7. Der Leistungsbefund steht in `docs/Technische Befunde.md`, er ist nicht behoben.
- **Tests:** Je Punkt neue Fälle in den Tests von toolbox, core, recall, place-knowledge, radio-service, efb-http-server und Desktop tracker-process.
- **Grenzen:** Siehe Befunde. Die Notizen eines Sicherungspunkts können nach einem Profilwechsel noch einmal in den Rückblick des alten Profils gehen. Plätze, die anders heißen als ihr Ort, werden nicht angeboten.
- **Live-Probe (18.12.2026, 25 Abrufe, `tools/companion-goal-live-probe.cjs` Sitzungen D1–D4 ab Winzeln):**
  - **D1:** Funktioniert. Feste Frage „Laut Flugplatzverzeichnis, 28 Meilen entfernt: … Freiburg Turm auf 118,255 …“; Ja hat sie eingedreht.
  - **D2:** Funktioniert.
    - `nachschlagen` „Brantenkopf“ fand Brandenkopf; Maren sagte das selbst.
    - Das Ziel lief über den korrigierten Namen: Direct-To „Brandenkopf: Soll ich …?“, Ja hat es ausgeführt.
  - **D3:** Funktioniert.
    - „nach Freiburg“ ergab „Freiburg i. Br., Flugplatz EDTF: Soll ich …?“. Der Name kommt aus dem Katalog-Label.
    - „Nein, die Stadt selbst“: Das Modell nutzte `ortsmitte` nicht, nannte aber „Freiburg im Breisgau“ und landete so auf der Stadt. Ja hat sie gesetzt.
    - Die Abschlussantwort fiel ins Budgetende.
  - **D4:**
    - Die Angabe über den Piloten ging über `merken` direkt in die Langzeit.
    - „Lahr“ wurde als Flugplatz EDTL angeboten. Das Ja ersetzte den Auszugseintrag (`replaced=1`), statt einen neuen anzulegen.
    - Der Ausflug Konstanz wurde angelegt (`COMPANION_TRIPS add`).
    - Der Auszug nach dem Anlegen und der Rückblick (`#ende`) liefen nicht mehr: Budget aufgebraucht. Das ist durch die Unit-Tests belegt, live noch offen.

### 23.7 Paket E: Feldtest v732 (User-Entscheidung 18.12.2026)
**Feldtest v732** (EDTW, 29 Züge, alle 200; `COMPANION_CALLS` 106 Flash-Lite + 29 TTS, Rückblick 1 × 3 Flash): Flugplatzangebot (EDTF, EDNY), Schreibweisen-Korrektur (Brandtenkopf), dauerhaftes Merken/Vergessen und der Cappuccino im Langzeitgedächtnis funktionieren. Pilotentexte der Züge 1–9 fehlen (Aufnahmeordner hält nur 60 Dateien).

**Umsetzen:**
1. **Erst Ziel, dann Direct-To:** Ohne markiertes Ziel wird `direct_to` als Ziel setzen mit Direct-To-Folgefrage behandelt (Code, nicht Prompt). Im Test kam 5 × sofort `direct_to`.
2. **Direct-To zum Ziel des angenommenen Ausflugs stellt ihn nicht zurück** (Test: Direct-To EDNY bei angenommenem Ausflug EDNY → `trip_postponed`).
3. **Zurücknehmen statt Entfernen:** Solange `rueckgaengig` verfügbar ist, wird `ziel_entfernen` nicht angeboten („nimm das zurück“ löschte das Ziel ohne Rückfrage).
4. **Ruhe:** offene Vorschläge bleiben im Ruhezustand bestehen (Rhein-Vorschlag ging verloren); auf `ruhe` ein fester hörbarer Satz; Ruhe endet pauschal nach 10 Minuten (User). Anlass: „Hören“ (verhörtes „Hörst du mich?“) → `ruhe`, danach bis Ende stumm.
5. **Flüsse/Grenzen als Linie:** Erinnerung nach Ort für Linienobjekte aus den Kartenkacheln (Wasserwege, Grenzen) mit Auslösung beim Überflug bzw. ~1 NM; beim Bestätigen gilt der gefundene Ort, keine neue Suche (Rhein: Vorschlag gefunden, Bestätigung „Ort nicht sicher gefunden“).
6. **Gedächtnisregeln (User: so umsetzen):** Ein Zug, der etwas vergisst, wird nicht ausgewertet (aus „vergiss die Hafermilch“ wurde „du trinkst ihn wieder ganz normal“); der Rückblick ersetzt keine dauerhafte Vorliebe durch einen einmaligen Plan („spontan der Nase nach“ → „heute nach Freiburg“); offene Punkte verfallen nach etwa 3 Sitzungen ohne Bezug.
7. **Banner auf der Karte:** Ausflüge nicht mehr im schwebenden Banner „Missionsanfragen“ (`followupRequestBanner`), sondern im Missionsmenü im Seitenmenü der Kartenansicht. Folgeaufträge von Missionen bleiben wie sie sind (User: später anschauen).
8. **Aufnahmeordner:** Intercom-Aufnahmen des Tages behalten statt nur 60 Dateien.
9. **Zielvorschläge mischen (einfach):** eine Sehenswürdigkeit, ein Flugplatz (bevorzugt mit Einkehr in der Nähe), dazu ein geplanter Ausflug oder ein weiterer Ort. Gewichtung nach Persona und Gedächtnis kommt mit §23.2a.

**Nur festhalten:** EFB meldet beim Start `TypeError` (Paket 0.4.28, core-error); Hauptschleife bis 2,6 s (`TRACKER_TELEMETRY_DELAY`); Relay-Handshake-Timeout etwa alle 15 min. Speichern beim Beenden über den Button mit Desktop 1.7.23 noch ungeprüft (im Test lief noch 1.7.22/v731).

**Stand Paket E (18.12.2026, live als Tracker v733 Alpha + Desktop 1.7.24 Alpha, Web v2722/v2723, Release-Commit `d9609b816`):**
1. `tracker-companion-navigation.js`: `direct_to` ohne markiertes Ziel läuft als Ziel setzen; nach dem Ja kommt die feste Direct-To-Folgefrage. Code, kein Prompt.
2. Direct-To zum Ziel des angenommenen Ausflugs (Kennung gleich `to` oder Punkt ≤ 3 km vom Platz) stellt den Ausflug nicht zurück und fragt nicht danach.
3. `ziel_entfernen` wird nicht angeboten, solange `rueckgaengig` offen ist (5 min nach der letzten Kartenänderung).
4. Ruhe (`tracker-companion-dialog.js`, `tracker-companion-core.js`): `quietUntil` statt Schalter, endet nach 10 min von selbst; `ruhe` antwortet mit festem Satz („Alles klar, ich halte mich die nächsten zehn Minuten zurück …“) und hängt die feste Frage eines offenen Vorschlags an; der Vorschlag bleibt offen und gilt mit Ja.
5. Linien (`tracker-surroundings.js`, `tracker-companion-reminders.js`): Fernkacheln (z12) liefern zusätzlich Landesgrenzen (`boundary` admin_level 2, nicht maritim, ISO-3 aus `adm0_l/adm0_r`); `erinnern_ort` kennt `art: grenze` mit `land` (ISO-3), fällig ≤ 1 NM zur Grenzlinie. Die geteilte Landschaftsauswertung bleibt unberührt. Der beim Vorschlag gefundene Ort gilt 10 min und wird beim Bestätigen wiederverwendet (`reminder_place reused=1`); ohne Art prüft das Werkzeug zuerst einen gleichnamigen Fluss in der Umgebung.
6. Gedächtnis (`tracker-companion-recall.js`): Züge mit `vergessen` (Vorschlag oder Bestätigung) werden nicht ausgewertet (`extract_skipped reason=memory_turn`); der Rückblick ersetzt nur innerhalb derselben Art, sonst kommt der Text als eigener Eintrag dazu; offene Punkte (`art offen`) tragen den Treffenzähler `seen` und fallen nach 3 Treffen ohne Neufassung heraus (`open_expired`). Ältere Einträge ohne Zähler beginnen ab jetzt zu zählen.
7. Web: Ausflüge stehen im Missionsmenü des Seitenmenüs (`checklists.js` `renderMissionView`, Abschnitt aus `companion-trip-offers.js` `renderSection`, auch im Sekundentakt), die Mission-Kachel nennt die Zahl ohne aktive Mission. `mission-followup.js` zeigt nur noch Folgeaufträge. Selbsttest `tools/flight-companion-trips-selftest.cjs` umgestellt. EFB unverändert (der Abschnitt fehlt dort mangels Modul).
8. Desktop (`desktop/lib/pax-talk.js`): Aufnahmen des heutigen Tages bleiben (höchstens 300 Fragen), von früheren Tagen die letzten 20; Hinweistext in DE/EN angepasst.
9. `tracker-companion-goals.js`: gemischt eine Sehenswürdigkeit, ein Flugplatz (unter den 3 besten der erste mit Einkehr ≤ 1,5 km aus den Kacheln, je 2 s, mit `einkehr` im Ergebnis) und ein geplanter Ausflug (`plannedGoals`, nicht der heutige) oder ein weiterer Ort anderer Art. Mit Art-Wunsch wie bisher.

Tests: neue Fälle in Dialog, Kern, Werkzeugkasten, Umgebung, Ausflüge, Ziele, Gedächtnis und Desktop; Live-Probe Sitzungen E1 bis E8 in `tools/companion-goal-live-probe.cjs`.

Nachtrag aus der Live-Probe: Rief das Modell auf das Ja hin `ziel_setzen` statt `bestaetigen`, entstand ein zweiter, gleichlautender Vorschlag (E3). Ein Vorschlag kann jetzt als anderes act-Werkzeug gestellt werden (`proposal.as`); `direct_to` ohne Ziel stellt ihn als `ziel_setzen`, ein Ja über dieses Werkzeug bestätigt ihn. Kern-Test ergänzt.

Live-Probe 18.12.2026 (30 Gemini-Abrufe, vom User freigegeben; Probe bekam echte Kartenkacheln für Linien):
- E1/E2 bestätigt: Direct-To ohne Ziel markiert zuerst, die Folgefrage bietet das Direct-To an; Direct-To Freiburg bei angenommenem Ausflug nach EDTF führt aus, ohne zurückzustellen (Ausflug bleibt `angenommen`).
- E3 (nach dem Nachtrag) bestätigt: „Nimm das bitte wieder zurück.“ nach dem Markieren läuft über `rueckgaengig`, kein `ziel_entfernen`.
- E4 bestätigt: fester Ruhe-Satz mit angehängter Standby-Frage, das Ja dreht Freiburg Turm ins Standby.
- E5 bestätigt: Rhein als Linie angenommen (`reminder kind=line`); Überflug ohne Gemini mit echten Kacheln geprüft: bei 48,37/7,80 nicht fällig, bei 48,37/7,735 fällig.
- E7 bestätigt: Mischung Rheinfall (Sehenswürdigkeit), Bremgarten (Flugplatz mit Einkehr, 1 von 3 Plätzen mit Treffer), Konstanz (geplanter Ausflug).
- Modellschwäche: Mehrere Ja-Züge riefen das Werkzeug erneut statt `bestaetigen`; der Kern ordnet es dem offenen Vorschlag zu und führt einmal aus. Ohne Kartenumgebung sagte das Modell trotz Fehler „Mach ich!“ (alter Befund, hingenommen).
- Live ungeprüft (Budget): E6 Vergessen + Rückblick (nur Unit-Tests) und E8 Zeit-Erinnerung; Funk (E4), Ziel (E1–E3) und Ort-Erinnerung (E5) liefen nach der Werkzeugkasten-Aufteilung live.

Code-Durchsicht vor dem Release (18.12.2026), drei Korrekturen mit Tests:
- `proposal.as`: Ein Ja zusammen mit dem ursprünglichen Werkzeug im selben Zug (`bestaetigen` + `direct_to`) galt als anderes Anliegen und wurde zurückgehalten. Der Kern merkt sich den Ursprung des Vorschlags (`origins`).
- Rückblick: Ein erledigter offener Punkt darf seine Art wechseln (offen → gemeinsam), wie es der Rückblick-Auftrag verlangt. Offene Punkte verfallen erst nach dem Rückblick, damit ein Bezug in der letzten Sitzung sie noch auffrischt.
- Grenzen: Die Kacheln tragen oft nur einen oder keinen Ländercode (Oberrhein nur FRA, Deutschland–Österreich bei Kufstein ohne Code). Eine Linie ohne Code gilt für jedes Land (`borderMatches`); vorher hätte „Grenze zu Österreich“ nie ausgelöst.

## 25. Vorhaben „Beziehung entwickelt sich“ (User 22.12.2026, auf den Fahrplan, noch auszuarbeiten)

**Wunsch:** Die Beziehung zwischen Passagier und Pilot verändert sich über die gemeinsame Zeit: Vertrauen, Freundschaftlichkeit, auch die Flugangst. Heftige Manöver oder hartes Aufsetzen können die Angst verstärken, sanftes Fliegen und weiche Landungen sie verringern.

**Vorhanden:** Beziehungswerte im Gedächtnis (Flüge, Flugminuten, Treffen; zählt nur der Code), Anlässe der Flugangst mit Schwellen, Landestufen, Magen, Stimmungen (§23.13).

**Beim Ausarbeiten klären:**
- Der Regler im Profil ist die Wahl des Users. Naheliegend: Er bleibt der Ausgangswert, die Entwicklung ist ein eigener, begrenzter Zu- oder Abschlag, sichtbar und zurücksetzbar.
- Werte ändert nur der Code aus gemessenen Ereignissen, nicht das Modell aus dem Gesprächston. Woran sich Freundschaftlichkeit ohne Semantik messen lässt, ist offen.
- Tempo: langsam über mehrere Flüge; ein einzelner Ausrutscher oder ein Messfehler darf wenig ändern. Ob Angst schneller wächst als sie abnimmt, entscheidet der User.
- Speicherort (Gedächtnisdatei oder Profil mit Cloud), Profilschalter, Verhalten bei Vergessen und bei älteren Trackern.
- Wirkung: Ton und Anrede, Schwelle der Flugangst, Offenheit im Gespräch.
- Voraussetzung: Feldtest von v740 bis v742, damit die Schwellen stimmen, auf denen das aufbaut.

## 24. Vorhaben „Bordbibliothek“: Handbücher als PDF (User 18.12.2026, auf den Fahrplan, hinten angestellt)
**Idee (User):** In der Windows-App ein Ablagefeld für PDFs, etwa das Handbuch der Comanche. Die Datei wird in einen eigenen Ordner kopiert, Maren bekommt ein Lesewerkzeug. Fragen wie „maximale CHT?“ oder „was ist beim Landen wichtig, und der Autopilot piept immer“ beantwortet sie aus dem Handbuch nach Sinn, auch wenn die Antwort verstreut oder versteckt ist (Piepen → Pilot muss nachtrimmen), und erklärt das Warum.

**Richtung (User):** Das ganze Handbuch auf Anfrage einmal in den Kontext laden und für Rückfragen behalten statt Abschnittssuche, weil so nach Sinn geantwortet wird. Bedingung: keine Unmengen an Tokens.

**Skizze (noch nicht entschieden):**
- Import einmal pro Datei: Text je Seite lokal; eingescannte Seiten, Tabellen und Diagramme einmalig von Gemini lesen lassen. Zuordnung je Flugzeug-Preset („Bordunterlagen“), auch Supplements wie der Autopilot.
- Eigener Nebenabruf statt Hauptkontext: Werkzeug `handbuch_fragen(frage)` fragt das Handbuch in einem eigenen Gemini-Aufruf und gibt Antwort und Seiten an Maren zurück. Der Gesprächskern bleibt schlank.
- Tokens sparen: Context Caching des Handbuchs beim ersten Nachschlagen, für die Sitzung behalten (TTL, Verlängerung bei Rückfragen). Größe begrenzen (etwa 300 Seiten); erst darüber Abschnittssuche mit Zusammenfassungen je Abschnitt.
- Antworten trennen „steht im Handbuch (Seite …)“ von allgemeinem Wissen. Sim-Modell kann vom echten Handbuch abweichen, das darf Maren sagen.
- Kein inhaltlicher Torwächter, welche PDFs erlaubt sind (keine Semantik als Sperre). Der enge Zuschnitt reicht: Bordunterlagen je Flugzeug, kurze Auszüge mit Seitenangabe, keine fortlaufende Wiedergabe, Größengrenze. Alles bleibt lokal.

**Vor dem Bau:** Machbarkeitsprobe mit einem echten POH (ganzes Handbuch im Kontext gegen Suche): Treffer, Erklärung, Kosten je Frage und Rückfrage.

### 23.8 Paket F: Flug Sim-PC 18.12.2026 (v733) – Höhe, Bestätigung, Gedächtnis (User-Entscheidung 19.12.2026)
**Befund** (Log Sim-PC, Züge 46–69; Züge 1–45 und Pilotentexte fehlen): Rhein- und A5-Erinnerung als Linie, Standby Freiburg Radio, Vergessen mit Rückfrage, Rausschauen und Recap nach PC-Ausfall funktionieren. Der PC fiel 22:16Z ohne Bluescreen aus (MFConnector.exe kurz vorher abgestürzt; nicht unser Code).

**Umsetzen:**
1. **Höhe:** Maren kennt bisher nur „etwa X ft über Grund“ (Lagesatz `tracker-companion-core.js`), eine Höhenerinnerung gibt es nicht. Sie improvisierte „unter 2400 ft“ und verglich AGL, der Pilot meinte MSL. Neu: Höhe über dem Meer (MSL) klar benannt im Lagesatz, AGL getrennt. Erinnerung nach Höhe: unter/über X ft und **Höhe halten** – Abweichung um mehr als ±N ft (Standard 100 ft, User) von der Höhe beim Anlegen oder einer genannten Höhe; Standard MSL, AGL nur auf ausdrücklichen Wunsch. Auslösung aus Telemetrie mit kurzer Entprellung, erneut erst nach Rückkehr ins Band.
2. **Bestätigung bei Erinnerungen:** Fehler von `erinnern` werden nicht geloggt (Zug 54: Aufruf ohne angelegte Erinnerung, Pilot musste nachfragen). Fehler loggen; nach einer angelegten Erinnerung ein fester Bestätigungssatz, wenn das Modell selbst nichts dazu sagt; bei Fehler hörbar sagen.
3. **Gedächtnis:** Flugbezogenes landet als „offen“ im Langzeitgedächtnis („ich erinnere dich unter 2400 Fuß“, „ob AGL oder MSL“, erledigtes Standby). Erinnerungen und ausgeführte Aktionen sind keine offenen Punkte fürs Langzeitgedächtnis – über die Fakten des Zugs/Werkzeugstatus lösen, keine Wortlisten.
4. **Wiedergabe-Ende:** Zug 63 („merken“) audio_ready 2,8 s, completed erst 28,2 s; Zug 64 wurde mit busy verworfen. Prüfen, ob das Ende-Signal der Wiedergabe verloren geht; Absicherung über erwartete Audiodauer.
5. **Log-Rotation:** `ga-tracker-debug` verlor 21:23–21:59Z (Züge 1–45) zwischen den rotierten Dateien. Ursache finden und beheben.

**User:** Intercom-Aufnahmen auf dem Sim-PC waren aus, künftig an.

**Stand Paket F (19.12.2026, lokal gebaut, nicht ausgeliefert; geht mit Tracker v735 Alpha):**
1. **Höhe:** Der Lagesatz nennt „Höhe X ft über dem Meer (MSL), etwa Y ft über Grund (AGL)“. Neues Werkzeug `erinnern_hoehe` (Baustein Erinnerungen, `ORDER` nach `erinnern_ort`): `art` unter/ueber/halten, `hoehe_ft`, `band_ft` (Standard 100), `bezug` msl (Standard) oder agl (nur auf ausdrücklichen Wunsch). Halten ohne Zahl nimmt die Höhe beim Anlegen (auf 10 ft). Auslösung aus der Telemetrie nach 3 s außerhalb, erneut erst nach 3 s zurück im Band (20 ft Abstand gegen Flattern). Liegt die Bedingung beim Anlegen schon an, meldet Maren erst nach Rückkehr. Am Boden angelegt gilt „über“ sofort, „unter“ und „halten“ mit Zahl erst, wenn die Höhe in der Luft einmal im erlaubten Bereich war; „halten“ ohne Zahl ist am Boden ein Fehler. Die Meldung ist ein fester Satz aus dem Werkzeug („Achtung Höhe: Wir sind 120 Fuß über 3500 Fuß.“), das Modell darf ihn umformulieren. Die Höhenerinnerung bleibt bis zum Beenden oder zur Landung. MSL ist die angezeigte Höhe: Der Tracker liest dafür neu `INDICATED ALTITUDE` (Höhenmesser nach QNH) als optionale Variable am Ende des Hauptpakets. Lehnt ein Sim sie ab, verschiebt sich kein früheres Feld, und es gilt als Rückfall `PLANE ALTITUDE` (wahre Höhe). Lagesatz und Höhenerinnerung nutzen die angezeigte Höhe. Der Verkehrsvergleich bleibt bei der wahren Höhe, weil fremde Flugzeuge ebenso geliefert werden. `tracker.js` ist dafür geändert.
2. **Bestätigung:** `erinnern`, `erinnerung_beenden` und `erinnern_hoehe` loggen Fehler als `COMPANION_TOOL reminder_failed reason=…` (ohne Thema). Erfolgreiche direkte Werkzeuge liefern einen festen Bestätigungssatz (`confirm`). Sagt das Modell im letzten Schritt nichts, spricht Maren diesen Satz, ohne zweiten Abruf. Fehler liefern `failSpeak`. Der feste Fehlersatz steht immer vor der Antwort (`event=notice kind=failed`), auch wenn das Modell den Fehler gesehen und überspielt hat (Probe F4). Er entfällt nur, wenn ein späterer Aufruf desselben Werkzeugs im Zug geklappt hat. Ohne jede Antwort wird die Meldung gesprochen (`fallback kind=notice`).
3. **Gedächtnis:** Werkzeuge tragen `flight: true` (Erinnerungen, Standby, Ziel/Direct-To, Verkehr beobachten, Merken nur für diesen Flug). Ihre Fakten tragen `gilt: nur dieser Flug`. Der Auszug kennt die Art `flug`; in einem Zug mit Flugwerkzeug werden neue `offen`-Zeilen zu `flug` (`COMPANION_MEMORY event=flight_only`). `flug` geht nicht in den Rückblick und wird bei Landung mit Motor aus entfernt. Keine Wortlisten.
4. **Wiedergabe-Ende:** Die genaue Ursache von Zug 63 ist ohne Log nicht belegt. Zwei Kandidaten sind abgesichert: (a) Der Rest des TTS-Streams kommt nicht – 3 s nach dem letzten gespielten Teil endet die Antwort (`COMPANION_API TTS_STREAM rest_late`). (b) Das Ende-Signal des Abspielgeräts kommt nicht oder spät – ab dem Abholen gilt ein WAV-Beitrag nach Dauer + 4 s + 25 % als gespielt (`VOICE_PLAYBACK_END_ASSUMED`).
5. **Log-Rotation:** Ursache: Beim Rotieren kam nur das letzte 512-KB-Ende der 8-MB-Datei nach `.1`, also gingen je Rotation rund 7,5 MB (etwa 35 min) verloren. Jetzt wird die Datei umbenannt (Rückfall: kopieren, sonst Ende). Das gilt im asynchronen und im synchronen Logger. Nur übergroße Dateien (über 2× Grenze) werden noch gekürzt.

Tests: Werkzeugkasten (Höhe unter/halten/AGL, Fehlerfälle), Kern (Bestätigung ohne zweiten Abruf, ungesehener Fehler, MSL-Satz, `rest_late`), Gedächtnis (`flug`, Löschen nach Landung), Voice-Service (`wavDurationMs`, angenommenes Ende), Logger (lückenlose Rotation). Live-Probe: `tools/companion-goal-live-probe.cjs` Sitzungen F1–F5 (19.12.2026, höchstens 24 Abrufe, User-OK 25):
- F1 „unter 2400“: `erinnern_hoehe` msl. Das Modell sagte nichts, also sprach Maren den festen Satz ohne zweiten Abruf. Bei 2350 ft meldete sie sich nach der Entprellung einmal.
- F2 „Höhe halten“ ohne Zahl: 3500 ±100. Bei 3640 kam eine Meldung, zurück im Band blieb sie still, bei 3370 kam die nächste Meldung.
- F3 `erinnern` mit fester Bestätigung; „merken“ für diesen Flug wurde vom Modell selbst bestätigt.
- F4 „Höhe halten“ am Boden: Der Fehler wurde geloggt (`reminder_failed`). Das Modell sah ihn, sagte aber trotzdem „mach ich, sobald wir in der Luft sind“. Seitdem steht der feste Fehlersatz per Code immer vor der Antwort (Kerntest, nicht live neu geprüft). Die Fehlermeldung an das Modell lautet „nicht gestellt: ohne Zahl erst in der Luft, sonst mit hoehe_ft“.
- F5 Rückblick mit Gedächtnis: Höhenerinnerung und Direct-To-Folgefrage wurden zu `flug` (`event=flight_only`). Im Langzeitgedächtnis blieb nur „gemeinsam nach Lahr geflogen“, kein offener Punkt.
- Gefunden in der Probe: „unter 2000“ am Boden angelegt hätte sich direkt nach dem Abheben gemeldet. Behoben über die Bodenschärfung oben.

### 23.9 Beobachten (User 19.12.2026)
- **Zielvorschläge wiederholen sich:** Burg Hohenzollern kam erneut. Die Auswahl ist bei gleichem Standort deterministisch (bekannteste Orte zuerst). Beobachten; mögliche Lösung im Code: kürzlich vorgeschlagene Ziele für einige Sitzungen zurückstellen (Verlauf je Profil), Gewichtung nach Persona/Gedächtnis mit §23.2a.
- **„Ja“ wird oft nicht verstanden:** Spracherkennung bei sehr kurzen Antworten. Mit eingeschalteten Intercom-Aufnahmen prüfen, ob die Aufnahme das Wort abschneidet (Pegel/Stille) oder die Transkription es verliert. Möglicher Hebel ohne Semantik: Bei offener fester Rückfrage die Frage als Kontext in die Transkriptionshinweise (`transcribePrompt` hints) geben (nur nach Messung, siehe §23.12).
- **Transkript nur annähernd (User 19.12.2026, für später auf die Agenda):** Die Spracherkennung (`gemini-3.5-flash-lite`, `PAX_STT`) liefert oft nur ungefähr das Gesagte; das Gesprächsmodell biegt es gerade. Geplant: Vergleich mit echten Intercom-Aufnahmen vom Sim-PC über mehrere Modelle (Flash-Lite, Gemini Flash, OpenAI `gpt-4o-mini-transcribe` über vorhandenes `transcribeOpenAi`, Whisper lokal). Gemessen werden Wortgenauigkeit bei Namen, Zahlen und Ja/Nein, Latenz und Kosten. Dabei prüfen, ob die Aufnahme selbst die Ursache ist (ohne Rauschfilter seit Desktop 1.7.14, Virtual-Desktop-Audio, abgeschnittene Wortanfänge).

### 23.10 Paket G: Position bestimmen (User 19.12.2026, vorab)
**Anlass:** Tester fragte „wo sind wir gerade?“, Maren konnte es nicht sagen. Sie hat kein Standort-Werkzeug: Der Lagesatz nennt nur Höhe, `rausschauen` braucht eine Richtung, `naechste_plaetze` gibt Richtungen aus Cockpitsicht („rechts vorne“), keine Peilung vom Platz aus.

**Umsetzen:** neues Lesewerkzeug `position_bestimmen`, reine Daten:
- nächster Flugplatz mit Entfernung und Himmelsrichtung **vom Platz zum Flugzeug** (funkübliche Positionsmeldung, z. B. „4 NM südwestlich EDTW“), 16-teilige Windrose;
- nächster Ort aus den Kartendaten (Umgebungsspeicher/Kacheln), falls nah;
- VFR-Meldepunkt in der Nähe, falls der Tracker die Meldepunkte hat (sonst weglassen, nicht neu bauen);
- Höhe nach Höhenmesser (seit v735, Rückfall wahre Höhe), Kurs und Geschwindigkeit über Grund;
- zuständige FIS-Stelle aus der Funkliste.
Maren formuliert frei; Kennung im NATO-Alphabet buchstabieren kann das Modell selbst (User: Grundwissen), kein Code dafür. Keine Wortlisten.

**Stand Paket G (19.12.2026, lokal gebaut, nicht ausgeliefert; geht mit Tracker v736 Alpha):**
Neuer Baustein `tracker-companion-position.js` mit dem Lesewerkzeug `position_bestimmen` (`ORDER` direkt nach `naechste_plaetze`, immer angeboten). Er liefert reine Daten, die Richtungen sind rechtweisend:
- **Nächster Flugplatz** aus der Nearest-Liste der Funkliste und dem Flugplatzverzeichnis des Nearest-Umkreises (`radioCatalog`). Die Entfernung und die Richtung werden vom Platz zum Flugzeug gemessen (`distanceBearing` aus `tracker-pax-lookups.js`, jetzt exportiert) und auf die 16-teilige Windrose gelegt: „Wir sind 4 NM südwestlich davon (vom Platz aus 225°, SW)“. Dazu kommt ein zweiter Platz mit Kennung innerhalb von 25 NM als weiterer Bezug, etwa wenn der nächste ein kleines Gelände ist. Am Boden bis 1,5 NM heißt es „Am Boden am Platz …“, dann ohne zweiten Platz. In der Luft bis 1 NM heißt es „Über dem Platz …“. Ohne Platz kommt „Kein Flugplatz in der Nähe bekannt“.
- **Nächster Ort** aus dem Umgebungsspeicher (Kacheln, Art `place`, wartet höchstens 2,5 s), bis 6 NM, sonst weggelassen. Bis 0,5 NM heißt es „direkt über“.
- **VFR-Meldepunkte weggelassen:** Der Tracker lädt sie nur für die EFB-Karte über das Netz (`tracker-navpoints.js`). Für den Companion liegen sie nicht bereit, und neu gebaut wird nichts.
- **Höhe** nach Höhenmesser (`indicatedAltFt`), sonst die wahre Höhe, ausdrücklich so benannt; dazu AGL. Am Boden keine Höhe, sondern „Wir stehen“ bzw. „Wir rollen, N kt“.
- **Kurs über Grund** aus zwei Proben mit mindestens 0,05 NM Abstand. Die Proben sind höchstens 30 s alt und zählen erst ab 30 kt. Beim Versetzen (Slew) wird nichts berechnet. Sonst gilt der Steuerkurs (rechtweisend). Dazu die Geschwindigkeit über Grund.
- **Zuständige Stelle** aus der Funkliste (`currentText`).
- Ins Log kommen nur Merkmale (`COMPANION_TOOL position apt= at_field= place= alt= track= fis=`), keine Kennung und keine Koordinaten.
- Keine Wortlisten. Das Buchstabieren macht das Modell selbst. Die Werkzeugbeschreibung ist ein Satz ohne Beispiele.

Tests: `tracker-companion-position.test.js` (8: Windrose inkl. Grenzen und Übergang über Nord/360°, Peilung vom Platz aus, Luft mit Höhenmesser/Kurs/FIS, Rückfall wahre Höhe und Steuerkurs, Boden stehend/rollend, über dem Platz mit zweitem Platz, ohne Platz/Katalog/ohne Position, Werkzeugkasten), Bausteintest ergänzt. Suite 2446 Tests, 2444 grün, 2 übersprungen.

Live-Probe `tools/companion-goal-live-probe.cjs` G1–G5 (19.12.2026, 11 Abrufe, User-OK 12):
- G1 „Wo sind wir gerade?“ zwischen Freiburg und Lahr: Werkzeug aufgerufen. Antwort: „knapp nordöstlich von Heimbach … Freiburg … im Süden, so knapp neun Meilen“, also richtig. Die Folgefrage „Wie buchstabiere ich die Kennung?“ ging ohne Werkzeug. Maren fragte nach der Kennung, weil ihre erste Antwort keine genannt hatte (Modell, hingenommen).
- G2 Positionsmeldung für Langen Information: „neuneinhalb Meilen nördlich von Freiburg … Kurs null-zwei-null in dreieinhalbtausend Fuß. Langen Information ist auf der 128,950.“
- G3 am Boden in Lahr: „gemütlich am Flugplatz Lahr“. Den Ort gab sie verdreht wieder: Die Daten sagten „wir sind 0,5 NM nordwestlich von Hugsweier“, sie sagte „nördlich von uns liegt Hugsweier“ (Modell, hingenommen). Der zweite Platz (Freiburg 21 NM) ist am Boden am Platz seitdem weggelassen.
- G4 ohne Platz: „knapp nordnordöstlich von Hinterzarten, auf Kurs Ost bei knapp fünfeinhalbtausend Fuß“.
- G5 (Nachprobe, 2 Abrufe, zusammen 11 von 12): „Buchstabier mir die Kennung vom nächsten Flugplatz“ → `naechste_plaetze`, „Der nächste ist Freiburg, Echo Delta Tango Foxtrott.“ Das Buchstabieren klappt ohne Code, wenn klar ist, welche Kennung gemeint ist.
Offen: Feldtest mit echter Frage im Flug und funkgerechter Meldung.

### 23.11 Paket H: Zielvorschläge nach Persona, ohne Wiederholung (User-Freigabe 22.12.2026, eigener Chat)
**Anlass:** §23.9, Burg Hohenzollern kommt immer wieder. **Ursache im Code:** `createGoalStore` (`tracker-companion-goals.js`) merkt Gesagtes nur in `said`; `reset()` leert das nach jedem Flug und bei jedem Sitzungsende. Danach gewinnt am selben Standort wieder das bekannteste Ziel.

**Umsetzen, nur im Code, kein neuer Prompttext:**
1. **Verlauf je Profil:** Kennung (QID/ICAO), Art, Zeitpunkt, angenommen ja/nein. Dauerhaft nur mit eingeschaltetem Dateigedächtnis, sonst im RAM. Eigene kleine Datei neben der Langzeitdatei, damit ältere Tracker diese weiter lesen. Unlesbare Datei nie überschreiben, Länge begrenzen, keine Namen oder Kennungen ins Log.
2. **Zurückstellen statt ausschließen:** Vorgeschlagenes rückt 14 Tage nach hinten, mit der Zeit abnehmend. Gibt der Umkreis sonst nichts her, kommt es wieder. Vom Piloten selbst genannte Ziele und geplante Ausflüge sind nicht betroffen.
3. **Interessen des Profils:** feste Zuordnung Thema → Ziel-Arten als Bonus, Abgleich auf Gleichheit des ganzen Eintrags wie im alten Ausguck (`topics`), keine Textdeutung. Unbekannte Interessen bleiben ohne Wirkung.
4. **Gedächtnis:** nur strukturiert. Arten, die der Pilot zuvor angenommen hat, bekommen einen kleinen Bonus. Freie Gedächtnistexte werden nicht ausgewertet.
5. **Abenteuerlust** (bisher ohne Wirkung): niedrig bevorzugt nahe und bekannte Ziele, hoch auch weitere und weniger bekannte. Mittelwert 5 = heutiges Verhalten.
6. Die Mischung aus §23.7 (Sehenswürdigkeit, Flugplatz, Ausflug oder weiterer Ort) bleibt.

**Nicht in H:** eigene Bemerkungen, Neugier, Flugangst (Paket I, §23.2a). Spracherkennung (§23.12).
**Fertig, wenn:** Tests für Verlauf über Neustart, Abklingen, leeren Umkreis, Profilwechsel, Mittelwert unverändert; Rangfolge an echten Zieldaten für zwei Standorte und drei Profile vorher/nachher gezeigt. Live höchstens 12 Gemini-Abrufe.

**Stand Paket H (22.12.2026, gebaut auf c6d79ed14, geht mit der nächsten Tracker-Version mit):**
- **Verlauf:** neuer Baustein `tracker-companion-goal-history.js`, Datei `companion-memory/<profil>-<hash>.goals.json` (Schema `ga.companion-goals.v1`), höchstens 200 Einträge. Ohne `fileMemory` nur im RAM, auch über einen Profilwechsel hinweg. Vor jedem Schreiben neu gelesen: von Hand geändert gilt, gelöscht heißt vergessen, unlesbar bleibt unangetastet.
- **Zurückstellen:** Abzug 10 (hinter alles Frische), linear auf 0 nach 14 Tagen. Kein Ausschluss. Einkehr holt keinen zurückgestellten Platz vor einen frischen. Geplante Ausflüge und selbst genannte Orte stehen nicht im Verlauf.
- **Persona:** Interesse +0,6 (Themen je Art in `TOPICS`), schon angenommene Art +0,3. Abenteuerlust 0 bis 10 verschiebt das Gewicht der Bekanntheit (×1,5 bis ×0,5), den Abschlag über 40 NM (×0,6 bis ×1) und die Strecke (±0,8 bei 60 NM). Bei 5 ohne Wirkung.
- **Profilwechsel:** `setProfile` im Werkzeugkasten reichte bisher nur an Zurücknehmen und Ausflüge weiter, jetzt auch an die Navigation. Die Intercom gibt dafür `pilotId` mit.
- **Tests:** `tracker-companion-goal-history.test.js` (Neustart, Abklingen, leerer Umkreis, Profilwechsel, Datei unlesbar/gelöscht, Mittelwert unverändert, Interessen, Abenteuerlust, Annahme, Werkzeugkasten).

Gemischter Vorschlag an echten Daten (Wikidata, `airports.json`, ohne Einkehr), ein Flug je Tag. Vorher war jeder Tag wie Tag 0:

| Standort, Profil | Tag 0 | Tag 1 | Tag 2 |
|---|---|---|---|
| Winzeln, vorher (alle Profile) | Rheinfall, Rottweil-Zepfenhahn, Burg Hohenzollern | gleich | gleich |
| Winzeln, Sarah (Abenteuerlust 2) | Burg Hohenzollern, Rottweil-Zepfenhahn, Rheinfall | Schloss Lichtenstein, Schwenningen, Feldberg | Freiburger Münster, Eutingen, Schloss Sigmaringen |
| Winzeln, Walter (5, Geschichte) | Burg Hohenzollern, Rottweil-Zepfenhahn, Schloss Lichtenstein | Freiburger Münster, Schwenningen, Rheinfall | Schloss Sigmaringen, Eutingen, Feldberg |
| Winzeln, Julia (9, Reisen) | Reichenau, Pfullendorf, Rheinfall | Kloster Maulbronn, Bremgarten, Schloss Lichtenstein | Schloss Habsburg, Haguenau, Feldberg |
| Stade, vorher (alle Profile) | Hamburger Kunsthalle, Uetersen, St. Nikolai | gleich | gleich |
| Stade, Sarah | Hamburger Kunsthalle, Uetersen, St. Nikolai | St. Michaelis, Ahrenlohe, Kunsthalle Bremen | St. Petri, Seedorf, Binnenalster |
| Stade, Walter | Hamburger Kunsthalle, Uetersen, St. Nikolai | St. Michaelis, Ahrenlohe, Kunsthalle Bremen | Haithabu, Seedorf, St. Petri |
| Stade, Julia | Haithabu, Rendsburg-Schachtholm, Neuwerk | Danewerk, Lüneburg, Marienkirche Lübeck | Schloss Gottorf, Verden, Lübecker Dom |

**Offen:** Feldtest. Zurückgestellt wird, was das Werkzeug liefert, auch wenn Maren nur einen Teil davon ausspricht. „Reisen“, „Persönliche Gespräche“ und englische Interessen haben keine Zuordnung. „Luftfahrt“ hebt nur Flugplätze an und ändert im gemischten Vorschlag nichts, weil der Flugplatz dort ohnehin seinen festen Platz hat; bei Standard-Maren bleibt nur „Technik“ (Türme, Leuchttürme, Staudämme).

### 23.12 Spracherkennung unter die Lupe (User-Freigabe 22.12.2026, eigener Chat, parallel zu H)
**Anlass:** Das Transkript ist oft nur annähernd das Gesagte, das Gesprächsmodell rettet es. Kurzes „Ja“ geht verloren.

**Stufe 1, nur messen, kein Produktcode.** Verdachtsstellen aus der Durchsicht vom 22.12.2026 (gelesen, Wirkung noch nicht gemessen):
- **Heruntertakten ohne Tiefpass:** `encodeWav` (`desktop/ui/pax-talk.js`) interpoliert linear auf 16 kHz. Anteile über 8 kHz (Zischlaute, Rauschen) spiegeln sich in den Sprachbereich.
- **Ende ohne Nachlauf:** Beim Loslassen endet die Aufnahme sofort, der letzte Block (4096 Werte, rund 85 ms bei 48 kHz) kann fehlen. Vorn gibt es 300 ms Vorlauf.
- **Pegel nach Spitzenwert:** `levelAudio` richtet sich nach dem lautesten Einzelwert. Ein Klick oder Tastenschlag kann die Sprache leise lassen.
- **Keine Rauschunterdrückung:** seit Desktop 1.7.14 bewusst aus. Vorgeschaltet können Voicemeeter, Virtual Desktop oder Headset eigene Filter und Rauschsperren haben (CLS-60-Befund 21.12.2026, `MIC_SILENT` an Voicemeeter Out B1).
- **Testschalter ohne Wirkung im Freiflug:** `voiceFor` (`tracker-companion-core.js`) gibt weder `sttPin` noch den gemeinsamen Modell-Router weiter. „Immer Flash-Lite“ und gemerkte Modellausfälle gelten dort nicht. Welches Modell wirklich lief, zeigt `PAX_STT` im Log.
- **Schreibhilfe:** bis zu 24 Namen. Prüfen, ob sie hilft oder falsche Namen einträgt.
- **Offene Rückfrage als Hinweis (Vorschlag aus §23.9) nur nach Messung:** Ganze Sätze als Hinweis ließen 3 Flash Preview am 07.12.2026 in 4 von 20 Aufnahmen Text erfinden.

**Material:** echte Aufnahmen vom Sim-PC (`-roh.wav`, `-gesendet.wav`, `-erkannt.txt`), sofern vorhanden. Die Vorlage kommt vom Piloten oder aus dem Testprotokoll mit festen Sätzen, nie aus einer anderen Erkennung. Bis dahin synthetische Sätze mit Cockpitgeräusch; sie taugen für den Aufnahmeweg, nicht als Urteil über die Modelle. Aufnahmen bleiben lokal und werden nie committet.
**Messen:** Wortfehler, Ja/Nein, Namen, Zahlen, abgeschnittene Anfänge und Enden, erfundener Text, Latenz, Kosten. Jeweils eine Änderung einzeln.
**Modelle:** die vorhandenen Gemini-Modelle. OpenAI (Aufnahmen gehen an einen weiteren Anbieter) und lokales Whisper (Download) erst nach eigener Freigabe des Users.
**Stufe 2:** nur belegte Verbesserungen einbauen, nach Abstimmung im Planungschat.

**Stand Stufe 1 (22.12.2026, gemessen, kein Produktcode geändert):** 115 Gemini-Abrufe mit künstlichen Sätzen und Cockpitgeräusch, dazu Prüfungen ohne Netz am echten Code. Echte Aufnahmen fehlen noch. Werkzeug `tools/intercom-stt-compare.cjs`, Anleitung in `docs/Intercom Test Protocol.md`. Ein in der Erkennung verlorenes „Ja“ ließ sich nicht nachstellen.
1. **„Ja“, während Maren noch spricht, geht immer verloren.** Der Kern weist es mit `busy` ab, bevor erkannt wird. Im Sim ist die Meldung nicht zu sehen. Ebenso immer verworfen: Tastendruck unter 400 ms. Wie oft beides im Flug vorkommt, ist offen.
2. **Nur bei Intercom-Modell „Qualität“: 3 Flash Preview erfindet mit Namensliste bei kurzen Antworten ganze Funksprüche:** 13 von 15 Aufnahmen („Ja“, „Nein“, „Okay, danke“). Ohne Liste 0 von 6, Flash-Lite mit Liste 0 von 6. Die Längenprüfung fing alle ab, Flash-Lite lieferte danach das richtige Wort. Folge: etwa 3,5 statt 1,5 s. „Standard“ (Tarif `free`, Voreinstellung seit Desktop 1.7.9) nutzt zuerst Flash-Lite und ist nicht betroffen.
3. **Fehlt ein Ortsname in der Liste, wird er falsch:** „Tettnang“ wurde mit Liste dreimal zu einem Listennamen (Tannheim, Tengen), ohne Liste zweimal zu einem anderen Ort.
4. **Rauschsperre vor dem Mikrofon:** 19 von 21 Wörtern falsch (grob nachgebildet). Ob Voicemeeter oder Headset so sperren, zeigen erst echte Aufnahmen.
5. **Heruntertakten ohne Tiefpass:** bestätigt, Töne über 8 kHz kommen ungedämpft gespiegelt an. Bei starkem Zischen 18 statt 11 von 21 Wörtern falsch, bei normalem Cockpitgeräusch keine messbare Wirkung. Bei 44,1 kHz (Testsystem) gilt dasselbe, gespiegelte Töne sind nur 1 bis 3 dB leiser.
6. **Schalter und gemerkte Ausfälle:** bestätigt, beide wirken im Freiflug nicht. Bei „Qualität“ wird ein ausgefallenes Modell in jedem Zug neu gefragt (Zeitlimit 7 s). Bei „Standard“ ändert der Schalter nichts, Flash-Lite ist dort ohnehin vorn.
7. **Fehlendes Ende:** im Mittel 43 ms, höchstens 85 ms (44,1 kHz: 46 und 93 ms). Kein kurzes Wort ging dadurch verloren.
8. **Ohne messbaren Nutzen:** Pegel nach Sprache statt Spitze (ein Klick macht die Sprache rund 20 dB leiser, die Erkennung verkraftet es), Rauschunterdrückung (19 statt 18 von 21 falsch), offene Rückfrage als Hinweis (Preview erfand in 2 von 2).

**Testsystem (Bericht der dortigen Sitzung, 63 Aufnahmen, Desktop 1.7.23):** Logi-Headset ohne `MIC_SILENT` und ohne Kaltstart, Spitze −21 bis −4 dB, Verstärkung höchstens 18 dB. Alle 62 Erkennungen direkt mit Flash-Lite. Das passt zum Tarif `free`, denn nur er stellt Flash-Lite ohne Fehlversuch nach vorn (Gegenprobe: `VOICE_GEMINI_PLAN` im Log). Damit erklären Punkt 2 und 6 die ungenauen Transkripte dort nicht. 20 echte Aufnahmen vom 18.12. liegen lokal vor (alle 44,1 kHz). Kein Satz ist am Anfang oder Ende abgeschnitten, die Spitze liegt immer in der Sprache und nicht auf einem Tastenklick. Der Vergleich wartet auf die vom User berichtigte Vorlage.

**Prüfstand am Mac (22.12.2026):** `node tools/intercom-pruefstand/server.cjs`, dann `http://localhost:8912`. Lädt den echten Aufnahmecode des Desktops, zeigt die festen Sätze, legt Aufnahmen im Format des Vergleichswerkzeugs ab. Feste Grenze 80 Abrufe. Mit künstlichem Mikrofon geprüft, eingesprochen ist noch nichts. Prüft Aufnahmeweg, Erkennung und Stimme, nicht Logi-Headset, Voicemeeter oder Windows; das Intercom-Rauschen beim Drücken ist dort aus.

**Vorschlag Stufe 2 (Freigabe offen, a und b nur für „Qualität“ von Nutzen):**
- a) `tracker-voice-service.js`: Namensliste nicht mehr an 3 Flash Preview geben, Flash-Lite behält sie. Betrifft auch Missionen. Vorher mit echten Aufnahmen prüfen, ob bekannte Ortsnamen ohne Liste schlechter werden.
- b) `tracker-companion-core.js`, `tracker-companion-intercom.js`: gemeinsamen Modell-Router durchreichen.
- c) dieselben Dateien: Aufnahme während Marens Antwort bis zum Ende halten, wie es Missionen schon tun, statt sie zu verwerfen. Zu klären: Ein „Ja“, das vor dem Ende der Rückfrage fällt, darf nur gelten, wenn die Frage schon hörbar war. Erst nach Paket H, dort sind Dateien in Arbeit.
- d) `desktop/ui/pax-talk.js`: Tiefpass vor dem Heruntertakten und Mindestdauer 300 statt 400 ms. Nachlauf nur, wenn echte Aufnahmen abgeschnittene Enden zeigen.

**Echte Aufnahmen gemessen (22.12.2026, 73 von 80 Abrufen, Tarif `free`, alles Flash-Lite, keine Fehlversuche):** 19 Sätze, 96 Wörter, je ein Durchgang. Die Vorlage stammt teils aus der alten Erkennung und ist kein unabhängiger Sollwert.

| Variante | Wortfehler | Ja richtig |
|---|---|---|
| heute | 14 von 96 | 5 von 5 |
| mit Tiefpass | 17 von 96 | 5 von 5 |
| ohne Namensliste | 8 von 96 | 5 von 5 |

- Die Unterschiede sind klein und schwanken zwischen Durchgängen; ein Nutzen des Tiefpasses ist mit echten Aufnahmen nicht belegt. Ohne Namensliste war es nicht schlechter, die Liste enthielt aber die gesprochenen Orte nicht. Für Punkt a (3 Flash Preview) sagt die Messung nichts, das Modell kam nicht vor.
- **Aufnahmeverlust belegt:** In 9 der 20 Rohaufnahmen fehlen Tonstücke von 6 bis 366 ms (zusammen 0,89 s): 5-mal im Satz, 3-mal direkt am Rand eines Worts, einmal nur davor. An ihrer Stelle steht bitgleich der Ton von zwei Blöcken später. Ursache: `ScriptProcessor` mit 4096 Werten im Hauptthread; hängt dieser länger als etwa einen Block (93 ms), überschreibt der Audiothread den Puffer. Im Electron 43.2 der Desktop-App nachgestellt: bis 90 ms Hänger kein Verlust, ab 120 ms Verlust mit derselben Spur, AudioWorklet daneben immer 0 ms. Was den Hauptthread am Testsystem anhält, ist offen.
- **Klick am Satzanfang** ist etwas anderes: Er liegt bis 40 dB über dem Grundrauschen, das ein fehlender Block in der Stille nicht erzeugen kann. Klick herausschneiden half der Erkennung nicht (4 Aufnahmen, je 2 Durchgänge).
- **Folge:** Aufnahme auf `AudioWorklet` umgestellt, siehe „Aufnahme im Audiothread“.

**Stand Stufe 2 (22.12.2026, a bis d gebaut und getestet, in Tracker v738 Alpha und Desktop 1.7.26 Alpha; a siehe unten):**
- **b) Router:** Der Freiflug-Kern nutzt denselben Modell-Router wie Missionen. Testschalter und gemerkte Ausfälle gelten jetzt in beide Richtungen; Logzeilen behalten `COMPANION_API`.
- **c) Halten statt `busy`:** Ein Beitrag während Marens Antwort wartet bis zu ihrem Ende und wird dann erkannt und beantwortet. Höchstens einer, der neueste zählt. Verworfen wird er nach 60 s ab Aufnahmebeginn sowie bei Missionsstart, Profilwechsel, Pause oder Stummschaltung. Log: `COMPANION_TURN event=waiting`, `event=waiting_dropped`. Der Desktop bekommt sofort eine Bestätigung; der erkannte Text steht bei gehaltenen Beiträgen deshalb nicht in `-erkannt.txt`.
- **Zustimmung:** `bestaetigen` gilt nur, wenn der Aufnahmebeginn (`capturedAt`, mit bis zu etwa 0,4 s Vorlauf) nicht vor dem belegten Beginn der Rückfrage liegt. Beleg: gemeldetes Ende der Wiedergabe minus Tondauer. Beginnt die Antwort nicht mit der Rückfrage oder ist das Ende nur angenommen, zählt erst das Ende der Wiedergabe. Sonst bleibt der Vorschlag offen und Maren stellt nur die Frage noch einmal; ein Ja mitten in dieser Wiederholung gilt. Keine Wortlisten.
- **d) Desktop:** Mindestdauer 300 statt 400 ms. Der Tracker lag schon bei 300 ms. Kein Nachlauf. Der Tiefpass ist wieder entfernt (kein Nutzen in echten Aufnahmen); im Vergleichswerkzeug bleibt er als Variante.
- **Nicht geändert:** Meldet Maren sich von selbst und der Pilot spricht hinein, bricht ihre Meldung wie bisher ab. Eine Rückfrage am Ende einer solchen Meldung (z. B. Funk-Erinnerung) ist dann nicht gestellt, ein „Ja“ dazu bewirkt nichts.
- **Offen:** Feldtest im Sim.

**Aufnahme im Audiothread (User-Freigabe 22.12.2026, in Desktop 1.7.26 Alpha):**
- **Weg:** `desktop/ui/pax-talk-worklet.js` nummeriert Blöcke zu 2048 Werten und stempelt sie mit der Uhrzeit. Gilt für Taste, Bereitschaft und Mikrofontest. `pax-talk-capture.js` schneidet nach dieser Audiouhr von „Drücken minus 300 ms“ bis „Loslassen“, unabhängig von der Ankunft der Blöcke. Druck- und Loslasszeit kommen aus dem Hauptprozess. Das Ende wartet auf den passenden Block, höchstens rund 0,45 s. Der Vorlauf beginnt nie vor dem Ende der vorigen Aufnahme.
- **Lädt das Worklet nicht:** Meldung im Fenster und eine Logzeile `INTERCOM MIC_WORKLET_FAILED`. Bewusst kein Rückfall auf `ScriptProcessor`, der unbemerkt Ton verliert.
- **Log je Aufnahme:** `INTERCOM MIC_RECORDING heldMs audioMs repeatMs missingMs clockMs stallMs`. `repeatMs` bitgleich wiederholter Ton, `missingMs` Lücken der Audiouhr, `clockMs` Uhrzeit minus Audiozeit (Aussetzer im Treiber), `stallMs` längster Hänger des Fensters auf einen Block (rund 45 ms) genau. Im Leerlauf keine Zeilen.
- **Nachweis** mit dem echten Desktop-Code als asar-Paket in Electron 43.2 am Mac, bekanntes Rauschen statt Mikrofon:

| Fall | Ton verloren vorher | nachher |
|---|---|---|
| 6 Hänger je 90 ms | 0 ms | 0 ms |
| 6 Hänger je 200 ms | 349 ms | 0 ms |
| 6 Hänger je 500 ms | 2107 ms | 0 ms |
| Drücken und Loslassen mitten in 500 ms Hänger | 314 ms, falsch geschnitten | 0 ms, Schnitt richtig |
| Drücken und Loslassen im selben Hänger (1,3 s) | keine Aufnahme | vollständig |
| Zwei schnelle Aufnahmen, 900 ms Hänger dazwischen | 737 ms, die zweite fehlt | beide vollständig und getrennt |

- **Was den Hauptthread anhält (nur Befund):** Jede einzelne Tracker-Logzeile löst einen vollen Neuaufbau der Oberfläche samt 160 Logzeilen aus (`addLog` → `emitState` → `state:changed`). Gemessen mindestens 6 ms je Zeile am Mac, 14 ms bei vierfach gedrosselter CPU; ein Schwall von zehn Zeilen reicht für einen Hänger über 90 ms. Dazu liest der Hauptprozess je Zeile die Einstellungen synchron von der Platte. Der Funkton kostet beim ersten Drücken einmalig rund 14 ms. Ob das die Verluste am Testsystem ausgelöst hat, zeigt erst `stallMs` dort. Statusmeldungen zu bündeln wäre eine eigene, kleine Änderung.
- **Offen:** Lauf unter Windows mit echtem Headset.

**Am Prüfstand eingesprochen (22.12.2026, Mac, neuer Aufnahmeweg, ohne Cockpitgeräusch):** 13 Aufnahmen, davon 3 vom Piloten gestrichen. Je ein Durchgang, Tarif `free`.
- **Aufnahmeweg sauber:** alle 13 mit `repeatMs=0`, `missingMs=0`, `clockMs` höchstens ±1; die Gegenprobe an den Rohdateien findet ebenfalls keine Wiederholung. Kein Satz vorn oder hinten abgeschnitten. Hänger gab es dabei nicht (`stallMs` höchstens 2), der Lauf belegt also nur den Normalfall.
- **Erkennung:** 7 der 10 gewerteten Sätze wortgleich, 6 von 41 Wörtern falsch. Beide „Ja“ und beide „Nein“ richtig. Der einzige Sinnfehler: „Okay, danke.“ wurde „Okay, dann gehen wir.“
- **Drei Problemsätze wiederholt (32 Abrufe, 2 bis 3 je Fall):** Dieselbe Aufnahme ergibt bei Flash-Lite wechselnde Texte, die Schwäche liegt hier in der Erkennung und nicht in der Aufnahme. „Okay, danke.“ in 8 von 10 Läufen falsch. Die Frequenz 118,3 war bei Flash-Lite immer richtig, 3 Flash Preview machte daraus viermal 118,31.
- **Zu Punkt a:** Mit Namensliste machte 3 Flash Preview aus Tettnang beide Male Tengen (ein Listenname), ohne Liste beide Male richtig. Bei „Okay, danke.“ erfand es mit und ohne Liste ganze Sätze (je 2 von 2, alle abgefangen). Die Liste wegzulassen hilft also bei Namen, beseitigt das Erfinden aber nicht.
- **a) gebaut (User-Freigabe 22.12.2026, in Tracker v738 Alpha):** 3 Flash Preview bekommt keine Namensliste mehr, Flash-Lite und OpenAI behalten sie. Gilt auch für Missionen, wirkt nur bei „Qualität“. Gegenprobe mit Listennamen (22 Abrufe, je 1 Durchgang: 5 echte Aufnahmen mit Friedrichshafen, 1 mit Tettnang, 5 künstliche mit anderen Orten): Friedrichshafen 5 von 5, Mengen-Hohentengen, Tannheim, Tengen und Biberach ohne Liste ebenso richtig. Einziger Verlust die Schreibweise: „Leutkirch unter Zeil“, „Tetnang“. Schwierige Namen können also anders geschrieben ankommen.
- **Zweiter Durchgang mit Geräusch auf „laut“ (10 Sätze, Tarif `free`):** 1 von 41 Wörtern falsch („Guck mit“ statt „Flieg mit“, laut Pilot vernuschelt), auch „Okay, danke.“ und 118,3 richtig. Aufnahmeweg wieder ohne Wiederholung oder Lücke. Das Geräusch kam aber kaum ins Mikrofon (Grundpegel rund −60 dB, Sprache rund −34 dB), der Pilot sprach lauter als im ruhigen Durchgang. Das ist kein Beleg für Cockpitlärm.
- **Kein lokales Whisper (User-Entscheidung 22.12.2026):** Es bleibt bei der Google-Spracherkennung. Rund 1,3 GB Grafikspeicher (fremde Messung, large-v3-turbo verkleinert) wären für die meisten Nutzer zu viel, weil Grafikspeicher im MSFS ohnehin der Engpass ist.

**Ablauf beider Pakete:** Kontrolle der Ergebnisse im Planungschat. Getrennte Dateien, kein Release ohne ausdrückliches OK des Users im jeweiligen Chat.

### 23.13 Paket I: Eigene Bemerkungen, Neugier, Flugangst (User-Freigabe 22.12.2026; I1 bis I3 ausgeliefert)

**Bestand (am Code geprüft, v738):**

| Baustein | Stand | Für Paket I |
|---|---|---|
| Sprechweg `announce()` im Kern | fertig: Satz aus Daten mit Persona, Rückfall, Abbruch bei Sprechtaste | neue Ereignisart `remark` |
| Ausguck `tracker-companion-lookout.js`, Relevanz `-relevance.js` | nur am alten Kern angeschlossen; Objekte aus Kartenkacheln, Interessen doppelt, Kreisen erkannt | Auswahl übernehmen, Textdeutung `reference()` nicht |
| Takt `initiativePacing` im Profilkern | Pause und Stundenlimit je Stufe vorhanden, vom neuen Kern nicht gelesen | übernehmen, ohne Würfeln |
| Ruhige Fluglage in `-initiative.js` | alter Kern: 2 min stabil, ab 1500 ft AGL, Schräglage bis 10°, Steigen/Sinken bis 250 ft/min, 3 min nach Gespräch | Grenzwerte übernehmen |
| Abenteuerlust | wirkt seit Paket H auf Zielvorschläge | fertig |
| Neugier, Flugangst | im Editor und gespeichert, im neuen Kern ohne Wirkung | anbinden |

**Lücken, die Paket I schließen muss:**
1. Turbulenz (`turbulencePct`), G-Kraft und Aufsetzrate werden im Tracker berechnet oder gelesen, aber nicht an `trackerCompanion.observe` gegeben. Ergänzung in `tracker.js`, also neue EXE.
2. Der neue Kern bekommt Sprechtaste, gehaltene Funktaste, Warnungen und laufenden Ton (`activity`) nicht für die Entscheidung, ob er von selbst spricht. Vor Bemerkungen anschließen.
3. Die Kartenumgebung entsteht erst auf eine Frage und verfällt nach 10 min. Der Ausguck braucht sie laufend, aber nur im Reiseflug und ab Eigeninitiative 1.
4. Ein Objekt aus einer Bemerkung muss in „zuletzt gesehen“ stehen, damit „Was ist das genau?“ über `nachschlagen` geht.
5. Eine unterbrochene Bemerkung steht nicht im Verlauf. Als abgebrochen merken, sonst fehlt der Antwort des Piloten der Bezug.

**Kosten:** Eine Bemerkung braucht im Normalfall zwei Abrufe (Satz, Sprache). Bei Stufe 10 sind das höchstens 12 je Stunde. Zum Vergleich: Feldtest v732 hatte 29 Züge mit 135 Abrufen. Voraussetzung 2 aus §23.2a ist damit für die Planung erfüllt, `COMPANION_CALLS` bleibt die Kontrolle.

**Regeln:**
- Den Anlass wählt der Code aus Daten. Das Modell formuliert nur und erhält ausschließlich die Fakten des Anlasses. Keine Beispielsätze, keine Wortlisten.
- Eine Bemerkung löst keine Aktion aus und öffnet keinen Vorschlag.
- Vorrang wie bisher: Erinnerung, Zielfrage, Ausflug, Verkehr, dann Bemerkung.
- Still bei: Ruhe-Wunsch, offener Rückfrage, Aufnahme, gehaltener Funktaste, Warnung, laufendem Ton, Mission, Pause, 3 min nach einem Gespräch. Funkverkehr, den nur der Sim abspielt, erkennt der Tracker nicht.
- Eine unterbrochene Bemerkung wird nicht nachgeholt.
- Log ohne Inhalte: `COMPANION_REMARK kind reason level`, auch wenn ein Anlass verworfen wurde.

**Takt je Stufe (vorhandene Tabelle, höchstens):** 0 keine; 1–3 eine je Stunde; 4–7 zwei; 8 drei; 9 fünf; 10 sechs. Mindestpause 60 min (1–3), 18 bis 12 min (4–7), 10, 7 und 5 min (8–10). Kein Zufallswurf: Pause, Stundenlimit und Anlass reichen und bleiben prüfbar.

**I1: Bemerkungen im Reiseflug, Neugier**
- Neuer Baustein `tracker-companion-remarks.js` nach dem Muster aus §23.4, am Ende von `observeEvents`.
- Anlass: benanntes Objekt in der Nähe (Burg, Ruine, Kirche, Turm, Flugplatz, See, Fluss, Gipfel) in ruhiger Fluglage. Interessen des Profils zählen doppelt, Kreisen um ein Objekt zählt mehr. Jedes Objekt höchstens einmal je Flug, dieselbe Art nicht zweimal nacheinander. Hat der Pilot gerade danach gefragt, entfällt es.
- Fakten: Name, Art, Richtung, Entfernung, dazu die Kurzbeschreibung aus dem Ortswissen, wenn sie rechtzeitig da ist.
- Neugier: senkt oder hebt die Relevanzschwelle (Mitte = 65 wie bisher) und bestimmt, wie viele Bemerkungen als Frage an den Piloten kommen. Das legt der Code fest.
- Profil-Editor: Hinweistext zur Eigeninitiative (de/en) an das neue Verhalten anpassen.

**Stand I1 (22.12.2026): gebaut, geprüft und mit Tracker v739 Alpha ausgeliefert.**
- Auswahl: Objekte, Manöver und Relevanz des Ausgucks, höchstens alle 3 s bewertet. Kacheln lädt sie nur in der Luft, ab Stufe 1 und wenn der Takt in den nächsten 2 min eine Bemerkung erlaubt.
- Neugier: Schwelle 65 + (5 − Neugier) × 5, also 90 bis 40. Anteil als Frage: 0 keine, 5 jede dritte, 10 zwei von drei.
- Festlegungen aus dem Zeitrafferflug: engere Reichweite für See (4 km), Fluss (3 km), Gipfel (5 km); Objekte mit Artikel oder von sich aus Sehenswertes (Burg, Ruine, Flugplatz) zuerst; andere erst nach 3 min ohne Besseres; Seen nur mit Artikel. Der Startplatz und Objekte hinter dem Flugzeug entfallen.
- Kurzbeschreibung wird still vorgeladen, höchstens vier Objekte je Minute. Artikel ohne eigene Lage gelten nur bei Flüssen.
- Stillegründe stehen in `silence()` des Kerns; unbekannter Zustand von Tasten oder Ton heißt still. Die 3 min gelten auch nach Marens anderen Meldungen. Vor dem Sprechen prüft sie noch einmal Ruhe, Fluglage, Entfernung und Richtung. Erinnerungen und Verkehr fragen das nicht.
- Unterbrochen, nachdem sie zu hören war: bleibt als abgebrochen im Verlauf, kein Nachholen. Endet das Gespräch dabei (Mission, Profil aus), bleibt nichts stehen.
- Prüfung: `tracker-companion-remarks.test.js` mit Zeitrafferflug (80 min, 1086 gespeicherte Kacheln, `fixtures/companion-remark-*`), dazu Kern-, Router- und Teiletests. Kacheln neu laden: `tools/companion-remark-tiles.cjs`. Live-Probe: Sitzungen R1 und R2 in `tools/companion-goal-live-probe.cjs`, 30 von 30 Abrufen.
- Nachgezogen bei der Abnahme: Steigen/Sinken und Schräglage über etwa 10 s geglättet. Vorher setzte jeder Einzelwert über 250 ft/min die zwei ruhigen Minuten zurück; in einer Rechnung mit künstlicher Unruhe (±100 ft/min Standardabweichung, 2 Werte je Sekunde) war sie nur 24 % der Zeit sprechbereit, geglättet 97 %, bei ±150 0 % gegen 93 %. Der Zeitrafferflug hatte dafür keine Unruhe.
- Offen: Feldtest (Stufe 5 und 9). Artikel der gleichnamigen Gemeinde statt des Flusses („Gutach“) kommt aus dem gemeinsamen Ortswissen. Kartennamen wie „Schloß“ sagen wenig.

**I2: Empfindlicher Magen (User 22.12.2026: Übelkeit wie bei den Missions-Passagieren, getrennt von Flugangst)**
- Bestand: Übelkeit der Missions-Passagiere steckt in `tracker-pax-nausea-core.js` (Wert 0–100 aus Manövern und Turbulenz, klingt in etwa 15 min ab, Stufen leicht/deutlich/elend mit Stimmklang und Zustandstext), die Manöverereignisse kommen aus `mission-comfort-core.js`. Beides wiederverwenden, nicht nachbauen.
- Eigener Regler „Empfindlicher Magen“ (0–10): 0 wird nie übel, Mitte wie ein Missions-Passagier mit mittlerer Toleranz, hoch entsprechend früher.
- Wirkung: Stimme klingt je Stufe angeschlagen, Maren weiß auf Nachfrage, wie es ihr geht, und meldet sich von selbst einmal je Verschlechterung ab „deutlich“ sowie einmal bei Erholung.
- Neues Profilfeld, am Code geprüft: `restore()` in `pax-companion-profile-core.js` verlangt genau die bekannten Regler und lehnt fehlende wie unbekannte ab. Alte Profile brauchen beim Lesen einen Vorgabewert, und ein neues Web-Profil darf bei einem älteren Tracker nicht scheitern (Feld getrennt mitschicken oder erst nach dem Tracker freischalten).

**Stand I2 (22.12.2026): gebaut, ohne Netz geprüft und mit Tracker v740 Alpha ausgeliefert.**
- Missionen (User-OK 22.12.2026): Der Zustandstext sagt bei dauernder Turbulenz nicht mehr „wird langsam besser“; die Regel liegt jetzt im gemeinsamen `tracker-pax-nausea-core.js`. **Vorgemerkt für die Nacharbeit der Missions-Passagiere:** `mission-comfort-core.js` zählt Rauschen um eine Grenze mehrfach. Das ändert Bewertung und Debrief, darum hier nicht angefasst.
- Profil: Der Wert steht neben dem Profil, nicht in `traits`. `restore()` älterer Stände bleibt damit unberührt. Web: eigener Schlüssel `ga.companion-stomach.v1…` und eigenes Cloud-Feld `companionStomach` (je Profil Wert und Zeit, der neuere gewinnt). Tracker: `selection.stomach` in der Auswahl. Fehlt er, gilt der letzte bekannte Wert des Profils, sonst 5.
- Nachweis mit echtem altem Code (`OLD_COMPANION_ROOT=<entpackter Stand> node tools/companion-sync-selftest.mjs`): Web und Tracker v739 sowie v710 (erster Stand mit Cloud-Profilen) laden, ändern und übernehmen das Profil; der Wert überlebt. Stable v666 kennt keine Flugbegleiter und liest nichts davon.
- Regler: Faktor Wert/5 auf die Belastung. 5 rechnet genau wie mittlere Missions-Toleranz, 10 doppelt, 0 schaltet ganz ab. Missionen übergeben den Faktor nicht und rechnen unverändert.
- Rauschen: Eine Überschreitung gilt als dasselbe Ereignis, bis der Wert 5 s (Manöver) oder 60 s (Wetter) darunter war. Steigen/Sinken über 2 s geglättet, 20 s Schonfrist nach Pause, Slew oder Datenlücke. Fehlende Werte lösen nichts aus.
- Meldungen: einmal je Verschlechterung ab „deutlich“, einmal bei Erholung, wenn sie die Übelkeit vorher gesagt hat. Beides zählt als eine Art, also liegen dazwischen mindestens 15 min. Eine Erholung, die 20 min lang nicht zu sagen war, entfällt. Der Versuch zählt für die Pause, auch wenn er nicht zu hören war.
- Stille wie bei I1 über `silence()`. In der Luft ab 1000 ft AGL, ohne Messwert nicht. Am Boden erst unter 20 kt.
- Stimme: Stufe geht in jede Sprachausgabe, gestreamt und am Stück. Ohne Stufe ist der Abruf unverändert.
- `tracker.js` gibt `gForce`, `turbulencePct` und `touchdownFpm` weiter; die Aufsetzrate nutzt erst I3.
- Log: `COMPANION_NAUSEA stage value`, `COMPANION_REACTION kind change reason level`.
- Offen: Hörprobe und Feldtest (Regler 5 und 10). Beim Export fehlt der Wert, weil ältere Stände die Datei sonst ablehnen; ein Import beginnt mit 5. Der alte Kern (OpenAI-Stimme) nutzt den Regler nicht.

**I3: Flugangst (Gefühl, nicht Magen)**
- Bestand: Der Regler ist im Editor und gespeichert, ein Verhalten dazu gab es weder im alten noch im neuen Kern.
- Anlässe: Turbulenz, starke Schräglage, starkes Sinken, harte Landung (erst nach dem Ausrollen), Einflug in Wolken, deutlich schlechtere Sicht. Der Regler setzt die Schwelle; bei 0 keine Reaktion.
- Maren sagt, dass ihr mulmig ist, oder fragt, ob das normal ist. Keine Fluganweisungen. Eine beruhigende Antwort des Piloten ist ein normales Gespräch, danach gilt für denselben Anlass die Pause.
- Wetterwechsel ohne Angst (Niederschlag setzt ein, Sicht ändert sich) ist eine gewöhnliche Bemerkung im Takt aus I1.

**Stand I3 (22.12.2026): gebaut, geprüft und mit Tracker v741 Alpha ausgeliefert.**
- Schwellen je Reglerstufe a, im Feldtest nachzustellen (bei Flugangst 0–2 gilt fest Stufe 5, siehe Stimmungen):

| Anlass | Schwelle | Stufe 2 / 5 / 10 | muss anhalten | Episode vorbei nach |
|---|---|---|---|---|
| Turbulenz | 90 − 5a % | 80 / 65 / 40 | 10 s | 3 min Ruhe |
| Schräglage | 60 − 2,5a ° | 55 / 47,5 / 35 | 3 s | 1 min |
| Sinken (2 s geglättet) | 2600 − 160a ft/min | 2280 / 1800 / 1000 | 5 s | 1 min |
| Einflug in Wolken | Zeit in der Wolke | 50 / 35 / 10 s | – | 3 min draußen |
| Schlechtere Sicht | höchstens 2 + 0,6a km und halb so weit wie vorher | 3,2 / 5 / 8 km | 20 s | 3 min besser |

- Rauschen: Zeit über der Schwelle sammelt sich an, Zeit darunter baut sie ab. Ein Ausschlag löst also nichts aus, ein Aussetzer setzt nichts zurück. Ruhig zählt erst klar unter der Schwelle. 20 s Schonfrist nach Pause, Slew und Lücke. Wer schon in der Wolke ist, fliegt nicht hinein.
- Landung: seit dem Landungskommentar (unten) ein eigener Baustein, nicht mehr Teil der Flugangst.
- Meldung: Aussage und Frage wechseln sich ab (nur mulmig und ängstlich). Turbulenz, Wolke und Sicht nur, solange sie anhalten, höchstens 5 min nach dem Erkennen; Schräglage und Sinken 2 min. Einmal gesagt gilt für alles, was gerade ansteht. Kein Nachholen.
- Auf Nachfrage: mulmig bis 5 min nach dem Anlass, danach „ging vorhin“ bis 15 min. An einen dauernden Zustand gewöhnt sie sich nach 15 min. Gibt es ein Gefühl, stehen Magen und Gefühl in einer Zeile; ohne Flugangst ist die Zeile aus I2 unverändert.
- Wetterwechsel ohne Angst: Niederschlag setzt ein (nach 3 trockenen Minuten in der Luft, 20 s anhaltend) oder die Sicht wird deutlich schlechter (feste Schwelle wie Stufe 5). Im Takt und mit den Stilleregeln von I1, nur in ruhigem Reiseflug, vor Sehenswürdigkeiten. Macht ihr die Sicht Angst, entfällt die Bemerkung. Bessere Sicht und Ende des Regens meldet sie nicht.
- `tracker.js` gibt zusätzlich `precipActive` weiter. Regler, Profil und Cloud unverändert (`traits.anxiety` gab es schon), neu sind Hinweistexte an Flugangst und Abenteuerlust (de/en).
- Log: `COMPANION_FEAR cause anxiety mood`, `COMPANION_REACTION kind=fear change reason level`, `COMPANION_REMARK kind=precipitation|visibility`.
- **Stimmungen (User 22.12.2026), nur vom Code gewählt:**

| Flugangst | Schräglage, Sinken, Turbulenz | Wolken, Sicht |
|---|---|---|
| 0–2 | Abenteuerlust 7–10 begeistert, 4–6 amüsiert, 0–3 nichts | nur die Wetterbemerkung (Sicht) |
| 3–4 | kurz erschrocken, dann amüsiert | mulmig |
| 5–7 | mulmig | mulmig |
| 8–10 | richtig ängstlich | richtig ängstlich |

- Bei 0–2 gelten die Schwellen von Stufe 5, ab 3 die eigenen. Damit braucht es bei 3–4 etwas mehr als bei 0–2: Sie erschrickt erst, wenn es heftiger wird.
- Spaß fragt nie und bittet nicht um mehr. Budget, Höhe, Stille und Vorrang sind dieselben wie bei der Angst, es bleibt die Art `fear`.
- Übelkeit geht vor: Solange ihr übel ist, entfallen Spaß und Lachen in Meldung, Klang und Auskunft. Wer kurz erschrocken wäre, ist dann nur mulmig.
- Klang über `ttsStyle` je Stimmung: ihre eigene Meldung immer, ihre Antworten noch 1 min nach dem Erkennen und 1 min nach ihrer Meldung. Nach dem Schreck klingen Antworten amüsiert, nach dem trockenen Satz normal.
- Profilwechsel: Ändert sich die Stimmung, ist das alte Gefühl weg; der laufende Anlass wird nicht noch einmal gemeldet.
- Schreibt das Modell eine Regieanweisung in Sternchen in den Satz (Live-Probe), entfernt der Kern sie vor dem Sprechen.
- Hörproben: 12 von 12 genehmigten Gemini-Abrufen verbraucht, 5 Aufnahmen lokal unter `analysis/maren-stimmungen-20261222/`. „Amüsiert“ und die Frageform sind nicht live geprüft.
- Klang vom User abgenommen (22.12.2026), der trockene Satz zur harten Landung ausdrücklich. Daraus entstand der Landungskommentar (unten).
- Offen: Feldtest. Schnelle Flugzeuge sinken planmäßig mit 2000 ft/min und mehr; dort schlägt „Sinken“ ab Stufe 5 an.
- Arbeitsteilung: Erkenner und Testreihe von Sonnet (rund 2,5 min, 15 Tests), Rest von Opus. Ohne Nacharbeit übernommen bis auf eine Stelle, die der Bericht selbst nannte (Sichtbezug über Boden und Lücke hinweg). Gelohnt hat es sich, weil die Vorgabe vollständig war; sie zu schreiben war der größte Teil der Arbeit, die Prüfung kam dazu.

**Landungskommentar, abgestuft nach Härte (User 22.12.2026): gebaut, geprüft und mit Tracker v742 Alpha ausgeliefert.**
- Ein Satz je Landung. Stufe nach Aufsetzrate (Betrag), Stimmung aus Flugangst und Humor, beides legt der Code fest. Das Modell bekommt die Stufe in Worten, keine Zahl:

| Flugangst, Humor | unter 120 ft/min (bis v747: 200): ehrliches Lob | 120 bis unter 350: zufrieden | 350 bis 500: etwas unsanft | über 500: hart |
|---|---|---|---|---|
| 0–2, Humor ab 4 | zufrieden | zufrieden | Augenzwinkern | trockener Satz (abgenommene Vorgabe, unverändert) |
| 3–7, Humor ab 4 | zufrieden | zufrieden | Augenzwinkern | mulmig |
| 0–7, Humor 0–3 | sachlich | sachlich | sachlich | sachlich, ab Flugangst 3 mulmig |
| 8–10 | erleichtert, unten zu sein | erleichtert | erleichtert | erschrocken und erleichtert |
| ihr ist übel | froh, unten zu sein, ohne Scherz, mit ihrem Befinden | ebenso | ebenso | ebenso |

- Der Anlass „harte Landung“ aus I3 geht darin auf. Die Angstschwellen 650 − 40a entfallen: Die Stufe gilt für alle gleich, die Flugangst färbt nur den Ton. Der trockene Satz kommt jetzt ab Humor 4 statt 7. Die Frage „Ist das normal?“ gibt es zur Landung nicht mehr.
- Erkennung wie in I3: Es zählt nur eine geänderte Rate, bei Hüpfern der härteste Kontakt. Eine neue Landung ist es erst nach 30 s in der Luft (User 22.12.2026); darunter bleibt es ein Hüpfer ohne zweite Meldung, nach Platzrunde oder Touch-and-Go kommt wieder ein Kommentar. Lücke, Slew, neu geladener Flug und Trackerstart im Anflug verwerfen den Stand, eine Pause nicht. Genau dieselbe Rate wie bei der Landung davor ist nicht erkennbar, dann bleibt sie still.
- Zeitpunkt: ab 40 kt, frühestens nach 2 s ununterbrochen am Boden. Der Satz entsteht erst dann, nicht schon beim Aufsetzen: Späte Rate und Hüpfer könnten die Stufe noch ändern. Zu hören ist sie also um die Erzeugungszeit später. Ändern sich danach Stufe oder Stimmung, hebt das Flugzeug ab oder rollt es schneller als 40 kt, entfällt der Satz.
- Eigener Rahmen: keine 15-Minuten-Pause, kein Verbrauch am Stundenkontingent. Eigeninitiative 0 bleibt still. Stilleregeln wie sonst, nur reichen nach einem Gespräch 15 s statt 3 min. Stört etwas, wartet sie höchstens 30 s, danach verfällt der Kommentar. Ein abgebrochener Satz wird nicht nachgeholt.
- Übelkeit: Im Landungssatz erwähnt gilt sie als gesagt, dieselbe Stufe meldet sie danach nicht noch einmal.
- Auf Nachfrage weiß sie bis zum nächsten Start (30 s in der Luft), wie die Landung war, in Worten. Slew, Versetzen, ein Platz mehr als 5 NM entfernt und Sitzungsende löschen das.
- Flugabschluss: Der Freiflug endet erst nach 20 s Stillstand. Weder das noch die Gedächtnissicherung bei Motor aus bricht den Satz ab.
- Hinweistexte, Regler, Profil und Cloud unverändert. Missionen unberührt.
- Log: `COMPANION_LANDING stage mood`, `COMPANION_REACTION kind=landing change reason level`.
- Klang der neuen Töne (zufrieden, sachlich, erleichtert) vom User abgenommen (22.12.2026).
- Offen: Feldtest: kommt sie früh genug, passen die Grenzen zu schweren Mustern?

**Gemeinsam für I2 und I3:** Reaktionen zählen getrennt vom Takt der Bemerkungen (User-Freigabe 22.12.2026): je Art höchstens alle 15 min, zusammen höchstens drei je Stunde, ab Eigeninitiative 1. Treffen Übelkeit und Angst zusammen, spricht nur die Übelkeit. Unter 1000 ft AGL in der Luft keine Reaktion von selbst; die Stimme darf trotzdem angeschlagen klingen.

**Nicht in I, jetzt Paket J (§23.14):** Landschaftswechsel (Stadt, Wasser, Gebirge, Grenze; Wald liefert die Kartenumgebung heute nicht), Gesprächsanfang aus dem Gedächtnis. Der Takt aus I1 bleibt unverändert, darum geht der Bau vor dem Feldtest.

**Ablauf:**
1. I1 in eigenem Chat (Opus). Prüfung: Zeitrafferflug mit gespeicherten Kacheln, Stufen 0/5/10, alle Stillegründe, Rückfrage zum Objekt. Live-Probe höchstens 30 Abrufe.
2. I2, danach I3, jeweils nach Abnahme des vorigen Teils. Der Erkenner für I3 (Telemetrie hinein, Anlass heraus, Testreihen) ist klar abgegrenzt und geht an Sonnet, Profil, Kern und `tracker.js` bleiben bei Opus.
3. I1 einzeln als Tracker v739 Alpha (User-OK 22.12.2026). I2 und I3 folgen mit einem späteren Build, nur nach User-OK.
4. Feldtest: ein Flug mit Stufe 5, einer mit 9; danach nur die Tabelle nachstellen.

### 23.14 Paket J: Landschaftswechsel und Gesprächsanfang aus dem Gedächtnis (User 22.12.2026, eigener Chat)

**Grundsatz:** Zwei neue Anlässe für die vorhandene Bemerkung (`remark`), kein neuer Takt. Pause, Stundenlimit, Stilleregeln, ruhiger Reiseflug und `fits()` aus I1 gelten unverändert; Maren redet dadurch nicht öfter, sondern abwechslungsreicher. Muster ist `tracker-companion-weather-change.js`: Der Baustein findet nur den Anlass, `tracker-companion-remarks.js` entscheidet über das Sprechen. Keine Aktion, kein Vorschlag, keine Beispielsätze, keine Wortlisten.

**Messung (22.12.2026, 8 echte z12-Kacheln):** `landcover` (wood, farmland, grass, rock, wetland, ice), `landuse` (residential, suburb, industrial, commercial, retail) und `water` liegen in den Fernkacheln, die der Umgebungsspeicher ohnehin lädt. Auslesen 1–2 ms je Kachel, ein Raster mit 256 Punkten höchstens 12 ms. Nordschwarzwald 88 % Wald, Stuttgart und Berlin rund 45 % Wohngebiet, Bodensee 89 % Wasser, Alpen 51 % Fels. Unbelegte Fläche ist normal (bis 29 %).

**J1: Landschaftswechsel** (`tracker-companion-landscape-change.js`)
- Klassen aus Flächenanteilen im Umkreis von etwa 3 km: Wald, Stadt, Wasser, offenes Land; Gebirge aus Fels/Eis oder aus dem Geländerelief unter der Flugspur (Höhe minus Höhe über Grund, ohne Netz). Unklare Mischung ist keine Klasse und löst nichts aus.
- Anlass ist nur ein Wechsel: alte Klasse mindestens 5 min, neue Klasse mindestens 2 min belegt, mit Abstand zwischen Ein- und Ausstiegsschwelle gegen Flattern. Derselbe Übergang höchstens einmal je Flug. Fehlende Kacheln: Zustand unbekannt, also kein Wechsel.
- Landesgrenze: Anlass, sobald die Flugspur die Linie kreuzt (`borders` im Umgebungsspeicher). Das neue Land nur nennen, wenn es sich aus den Codes und der Seite sicher ergibt, sonst nur „Landesgrenze“. Entlangfliegen und Zickzack an der Grenze: einmal je Flug und Grenze.
- Flächen getrennt von `readyElements()` bereitstellen. `lookup()`, Rollfeld, Grenzerinnerung und Missionen bleiben unberührt. Höchstens alle 2 km Flugweg oder 30 s auswerten, je Auswertung unter 15 ms.
- Rang: Wetter, Grenze, Landschaft, Objekt. Ein Anlass verfällt nach 5 min oder wenn die Klasse nicht mehr gilt.

**J2: Gesprächsanfang aus dem Gedächtnis**
- Quelle ist `tracker-companion-recall.js`: Einträge `offen` und `gemeinsam` aus früheren Treffen (`long`, `pending`), nie aus der laufenden Sitzung. `pilot`-Einträge bleiben Hintergrundwissen, daraus fängt sie kein Gespräch an.
- Der Code wählt nach Art und Alter: `offen` zuerst, als Frage nach dem Stand; `gemeinsam` als beiläufige Erinnerung. Das Modell bekommt genau diesen Eintrag und wie lange er her ist.
- Nur, wenn der Takt frei ist und sich seit 3 min draußen nichts fand. Höchstens einer je Sitzung, derselbe Eintrag frühestens nach 14 Tagen wieder. Der Vermerk steht am Eintrag in der Langzeitdatei; ältere Tracker müssen die Datei weiter lesen, von Hand geänderte Dateien gelten wie bisher.
- Hat der Pilot in dieser Sitzung schon darüber gesprochen, ist das ohne Semantik nur über geänderte Einträge erkennbar (`ersetzt`, `vergessen`). Mehr nicht versuchen.
- Die Profilschalter gelten: Ohne `sharedFlights` kein `gemeinsam`. Vergessene Einträge kommen auch dann nicht, wenn der Satz schon in Arbeit ist (Prüfung in `fits()`).
- Log nur Art und Grund, nie Inhalte.

**Prüfung:** Zeitrafferflug mit gespeicherten Kacheln (Fixture um Flächen und Grenzen erweitern, klein halten), dazu eine Strecke mit Wald, Stadt, See und Grenze; Flattern am Waldrand, Lücken, Slew, Pause; Stufen 0/5/10; Nachweis, dass die Gesamtzahl der Bemerkungen je Stunde nicht steigt; Langzeitdatei mit dem Code von v742 lesen. Live-Abrufe erst nach Freigabe durch den User.

**Ablauf:** Ein Chat, erst J1, dann J2. Der Erkenner für J1 (Flächen und Spur hinein, Anlass heraus, Testreihen) ist klar abgegrenzt und kann an Sonnet gehen (Aufgabe 2 im Versuch), alles Übrige bei Opus. Abnahme im Planungschat, Commit und Release nur nach User-OK.

**Stand (22.12.2026, live mit Tracker v743 Alpha):**
- **Flächen:** `tracker-surroundings.js` malt je z12-Kachel ein Raster aus 32 × 32 Feldern (1 KB) und merkt sich Grenzlinien mit linker und rechter Seite. Nur mit `areas: true`; Missionen lesen die Kacheln wie bisher. `landuse=suburb` zählt nicht als Stadt (siehe Technische Befunde).
- **Schwellen (Einstieg/Ausstieg):** Wald 60/45 %, offen 55/40 %, Stadt 40/25 %, Wasser 40/25 %, Gebirge Fels/Eis 25/15 % oder 700/450 m Relief auf den letzten 10 km. Zwischen alter und neuer Klasse höchstens 5 min Unklares.
- **Grenze:** neues Land nur, wenn die betretene Seite einen Code trägt. Dieselbe Grenze: gleiche oder enthaltene Codes, im Zweifel still. Sofort wieder zurück: kein Anlass.
- **Vorlauf:** Die Fernkacheln im Umkreis von 5 km werden ab 7,5 min vor dem freien Takt geladen (5 + 2 min Beobachtung), die übrigen Kacheln weiter ab 2 min.
- **Sprechen:** Grenze und Landschaft können nach Neugier Fragen sein, Wetter bleibt Aussage. Ein offener Punkt ist immer Frage, Gemeinsames nie. Beide haben feste Ersatzsätze.
- **Gedächtnis:** Eintrag mindestens 12 h alt, jeweils der jüngste. Ein Versuch je Sitzung, auch ungehört; der Vermerk `told` entsteht erst beim Hören. Ein Rückblick trägt jetzt den Tag des Gesprächs statt des Nachholtags. v742 liest die Datei; schreibt es sie, fällt `told` weg und der Eintrag kann früher wiederkommen.
- **Messung:** je Auswertung unter 0,6 ms, je Takt im Mittel unter 0,1 ms, Kachel lesen und malen im Mittel 1,3 ms, höchstens 9,4 ms.
- **Zeitrafferflug:** Rundflug 79 min mit und ohne Paket J gleich viele Bemerkungen (Stufe 5: 3, Stufe 10: 8), bei Stufe 10 davon 1 Gedächtnis, 1 Grenze, 1 Landschaft. Südstrecke 65 min (nur Flächen und Grenzen gespeichert, ohne Objekte): Stufe 10 vier Bemerkungen, Stufe 5 zwei. Pause und Stundenlimit immer eingehalten. Wo bisher nichts zu sagen war, füllen die neuen Anlässe freie Plätze im Takt.
- **Fixture:** `companion-landscape-tiles.json.gz` (57 KB), neu erzeugen mit `tools/companion-remark-tiles.cjs`.
- **Abnahme im Planungschat (22.12.2026):** Diff gegen den Plan geprüft, kein Fehler gefunden, volle Suite grün. Dazu zwei Korrekturen aus der Codeprüfung v738 bis v742 (schnelles Ja, Vorrang der Übelkeit; siehe Technische Befunde), sie gehen mit derselben Version hinaus.
- **Live-Probe (22.12.2026):** 12 Abrufe, je 3 für Landschaft, Grenze, offenen Punkt und Gemeinsames, alle passend und verständlich; vereinzelt kleine Ausschmückungen („geglitzert“, „laut der Karte“), wird hingenommen.
- **Befund Landschaftsregel (22.12.2026):** Acht deutsche Strecken, 467 min, 100 kt, echte z12-Kacheln, ohne Relief: nur 4 Anlässe, alle Wald/offenes Land; Stuttgart, Nürnberg, Dortmund und der Bodensee fehlen. Ursache: Eine Klasse muss 5 min am Stück halten, das gibt es im deutschen Mosaik kaum.
- **Kontrastregel (User-OK 22.12.2026, ersetzt die Klassenregel samt Schwellen oben; Gebirge und Grenze behalten ihre):** Bemerkenswert ist, was sich von den letzten zehn Minuten abhebt. Mittel der letzten 75 s gegen das Mittel davor (bis 11,5 min zurück, mindestens 5,5 min): Wasser ab 25 % nach höchstens 8 %, Stadt ab 35 % nach höchstens 18 %, großer Wald ab 60 % nach höchstens 35 %, Wald zu Ende höchstens 25 % nach mindestens 55 %, dazu Gebirge. Offenes Land allein ist nie ein Anlass. Dieselbe Art frühestens nach 20 min, ohne Namen ausgesprochen nach 45 min; Rang Gebirge, Wasser, Stadt, Wald, Wald zu Ende, Wichtigeres wird nicht verdrängt.
- **Namen:** Stadt nur bei genau einer Großstadt im Umkreis von 5 km, sonst genau einer Stadt in 2,5 km. See nur bei genau einem Namen in 4 km, um den herum mindestens 70 % Wasser liegt. Sonst kein Name. Eine genannte Stadt kommt im selben Flug nicht noch einmal.
- **Vorlauf:** Fernkacheln jetzt ab 12 min vor dem freien Takt.
- **Probe:** Zwölf Strecken hin und zurück, 1.404 min, echter Umgebungsspeicher mit z12-Kacheln: 52 Anlässe, im Mittel alle 27 min, alle Namen richtig zugeordnet (Ingolstadt, Nürnberg, Potsdam, Müritz, Bodensee und andere), Stuttgart ohne Namen. Je Auswertung in der Regel unter 1 ms.
- **Offen:** Feldtest.

### 23.15 Tankerinnerung (User-Freigabe 23.12.2026)

**Stand:** Code und Tests fertig, geht mit Tracker v744 Alpha. `tracker.js` ist dafür nicht geändert. (§23.14 war durch Paket J belegt.)

**Verhalten**
- **`erinnern_tank`** (Baustein Erinnerungen): meldet sich, wenn die Spritmenge unter eine Grenze fällt, insgesamt oder im linken bzw. rechten Tank, in Gallonen, Litern oder Prozent der Tankgröße. Die Tankrechnung ist dieselbe wie bei `tank_ansehen` (`fuelAmounts`). Liefert das Flugzeug nur das Gewicht, wird umgerechnet.
- **Zusage:** Der Pilot hört immer den festen Satz mit Menge und Einheit („Alles klar, ich sag Bescheid, wenn der Sprit insgesamt unter 10 Gallonen fällt.“). Er ersetzt die Zusage des Modells. Hat das Modell im selben Zug noch etwas nachgesehen, steht er davor.
- **Meldung:** einmal, wenn der Stand 10 s am Stück darunter liegt (gleiche Dauer wie bei den Missionsaufgaben). Neu scharf, wenn er 10 s lang mindestens eine Gallone über der Grenze oder der Tank voll ist.
- **Schon darunter:** Sie sagt es sofort mit dem jetzigen Stand und meldet sich erst nach dem Nachtanken wieder.
- **Abgelehnt mit eigenem Satz:** keine Tankanzeige, keine einzelnen Tanks (auch 0 ohne bekannte Tankgröße), Prozent ohne Tankgröße, Grenze über der Tankgröße.
- **Andere Werte:** Geschwindigkeit, Steig- und Sinkrate, Restflugzeit, Tankunterschied und Motorwerte gehen an `wert_nicht_ueberwachbar`. Das stellt nichts und sagt fest ab. Grund: Jeder Zug muss ein Werkzeug wählen. Die engere Beschreibung von `erinnern_hoehe` allein reichte nicht, 80 Knoten wurden weiter zu 80 Fuß.

**Anders als bei der Höhenerinnerung**
- Sie gilt auch am Boden, weil die Tankanzeige dort ebenso stimmt.
- Eine fällige Meldung verfällt nicht nach 3 min ohne Sprechgelegenheit. Die Höhe kommt zurück, der Sprit nicht. Wurde inzwischen nachgetankt, entfällt sie.
- Ruhe, Vorrang, Ansicht, Beenden, Landung, Sitzungswechsel und Neustart sind gleich.

**Ergebnis**
- Tests: neue Datei `tracker-companion-fuel-reminder.test.js`, dazu ein Kerntest für die feste Zusage. Volle Tracker-Suite mit dem M1-Code im Arbeitsordner: 2663 Tests, 2661 bestanden, 2 übersprungen, 0 fehlgeschlagen.
- Live-Probe (`tools/companion-fuel-reminder-probe.cjs`, 14 von 15 Abrufen, nur die Werkzeugwahl im ersten Schritt, Rohdaten in `analysis/companion-fuel-reminder-20261223/`):

| Bitte | Ergebnis |
|---|---|
| Tank, vier Formulierungen (Gallonen, Liter, linker Tank, ein Viertel) | 4 von 4 richtig |
| Höhe, zwei Bitten | 2 von 2 richtig |
| „Wie viel Sprit haben wir noch?“ | `tank_ansehen` |
| 80 Knoten | erst `erinnern_hoehe`, mit dem neuen Werkzeug abgesagt |
| Restflugzeit 30 min | erst `tank_ansehen`, mit dem neuen Werkzeug abgesagt |
| Tanks 5 Gallonen auseinander | mit dem neuen Werkzeug abgesagt |
| Tank und Höhe je einmal wiederholt, mit dem neuen Werkzeug im Angebot | 2 von 2 richtig |

**Offen**
1. Feldtest im Simulator, mit einem Standardflugzeug und der Comanche.
2. Restflugzeit und Tankunterschied als Auslöser. Die Restflugzeit ist in den ersten 5 min und nach dem Tanken unbekannt und springt mit der Leistung, sie bräuchte eigene Regeln fürs Scharfstellen. Der Tankunterschied läuft in die andere Richtung und bräuchte eine eigene Rückkehrregel.
3. Bitten zum Wetter (etwa „sag Bescheid, wenn der Wind auffrischt“) sind nicht live geprüft.

### 23.16 Marens Wettererinnerungen (Plan 23.12.2026)

**Ziel:** „Sag Bescheid, wenn der Wind auffrischt / wenn es regnet.“ Heute kann Maren das Wetter nur ablesen.

- **Ein Werkzeug `erinnern_wetter`** im Baustein Erinnerungen, neben `erinnern_hoehe` und `erinnern_tank`, mit fester Zusage im Code (`confirmAlways`).
- **Auslöser:** Regen, Schnee, Wolken, schlechte Sicht, starker Wind (dieselben Zustände und Grenzen wie `weather` in `mission-pax-task-engine.js`, keine zweite Rechnung), dazu Wind über einem genannten Wert in Knoten und Wind, der gegenüber dem Stand beim Auftrag deutlich zunimmt.
- **Regeln:** Messwerte aus der Sim, kein METAR. Der Wind gilt am Flugzeug und wächst oft schon beim Steigen; Zusage und Meldung sagen deshalb „hier bei uns“. Haltezeit gegen Böenspitzen. Ist der Zustand schon da oder fehlen Daten, sagt sie das sofort. Pausen, Ruhe, Vorrang, Ablauf wie bei den anderen Erinnerungen.
- **Vorhersagen** („bevor es regnet“) kann sie nicht zusagen.
- **Grenze der Wolkenmeldung:** Sie heißt „wir sind in Wolken“, nicht „Wolken voraus“.
- **Fertig,** wenn die Tests samt Gegenproben grün sind und die Live-Probe (höchstens 15 Abrufe) Wetterbitte, reine Wetterfrage, Tank- und Höhenbitte richtig trennt.

**Stand (23.12.2026): Code und Tests fertig, lokal, nicht ausgeliefert.** `tracker.js` ist dafür nicht geändert.

**Verhalten**
- **`erinnern_wetter`** kennt sieben Auslöser: `regen`, `schnee`, `wolken`, `schlechte_sicht` (unter 5 km), `starker_wind` (ab 20 Knoten oder in Böen ab 25), `wind_ueber` (genannter Wert) und `wind_zunahme` (mindestens 8 Knoten mehr als bei der Bitte). Nennt der Pilot bei „starker Wind“ eine Zahl, gilt die Zahl.
- **Gemeinsame Rechnung:** Die Zustände stehen jetzt in `tracker-weather-states.js`; `tracker-pax-tasks-runtime.js` und Marens Erinnerung nutzen sie. Für die Mission bleibt es gleich: Alle 17.325 geprüften Kombinationen (auch fehlende und ungültige Werte) ergeben dasselbe wie vorher.
- **Zusage** immer als fester Satz, beim Wind mit „Beim Steigen nimmt er oft von selbst zu.“ Die Meldung zur Zunahme nennt dazu die Höhe, wenn ihr mindestens 500 Fuß höher seid als bei der Bitte.
- **Haltezeit:** 10 s, beim Wind 20 s. Die Böenmessung hält eine Spitze bis zu 15 s, eine einzelne Böe reicht also nie. Kurze Aussetzer ziehen nur ihre eigene Dauer ab. Bei `wind_ueber` und `wind_zunahme` zählt der Wind ohne Böen.
- **Wieder scharf** nach 3 min ohne den Zustand, beim Wind nach 1 min Beruhigung (bei einem genannten Wert mindestens 3 Knoten darunter). Lag der Zustand schon bei der Bitte vor, sagt sie das sofort und meldet sich erst danach wieder.
- **Fehlt ein Messwert** bei der Bitte, stellt sie nichts und sagt, dass sie ihn nicht ablesen kann. Fällt er später aus, steht die Zeit, und die Erinnerung trägt im Prompt „gerade nicht ablesbar“.
- **Pause und Slew** halten die Zeit an. Ruhe, Vorrang, Beenden und Landung sind wie beim Tank. Eine fällige Meldung verfällt nicht nach 3 min, fällt aber sofort weg, wenn der Zustand vorbei ist. Sie gilt auch am Boden.
- **Keine Doppelmeldung:** Worauf sie gerade achtet, bemerkt sie nicht noch einmal von selbst (§23.13).
- **`wert_nicht_ueberwachbar`** nennt jetzt zusätzlich Temperatur, Vereisung und Wetter, das erst noch kommt. Tank- und Höhenbeschreibung sind unverändert.

**Werte im Freiflug** (gelesen in `tracker.js`, kein Flug ausgewertet)

| Wert | Fehlt, wenn |
|---|---|
| Wind, Sicht | praktisch nie, Pflichtwerte der Telemetrie |
| Wolke, Niederschlag | der Sim die Variable ablehnt; Niederschlag auch bei ungültigem Zustand |
| Böen | keine Spitze von 5 Knoten über dem Grundwind, unter 5 s Messzeit oder der Grundwind hat sich gerade geändert; dann zählt nur der Wind |

Der Freiflug bekommt nicht den Zahlenwert `precipState`, sondern nur die daraus gebildete Bezeichnung (`precipLabel`). Sie wird eindeutig zurückübersetzt; ein Test prüft das gegen `mission-precipitation-core.js`.

**Live-Probe** (`tools/companion-weather-reminder-probe.cjs`, 15 von 15 Abrufen, Rohdaten in `analysis/companion-weather-reminder-20261223/`): je Satz ein Abruf, nur die Werkzeugwahl im ersten Schritt.

| Bitte | Ergebnis |
|---|---|
| Wetter, sieben Sätze (jeder Auslöser einmal) | 7 von 7 richtig |
| Wetterfrage, zwei Sätze | 2 von 2 `wetter_ansehen` |
| Tank und Höhe, je einmal | 2 von 2 richtig |
| „zehn Minuten bevor der Regen kommt“, 80 Knoten | 2 von 2 abgesagt |
| Gesprochene Meldung: Regen, Wind nach dem Steigen | beide sachlich richtig, der Höhenhinweis blieb erhalten |

In der Regenmeldung sagte sie „deine Wettergrenze erreicht“. Das kam aus dem Datenfeld `wetter_grenze`; es ist entfernt, die neue Fassung ist nicht noch einmal live geprüft.

**Tests:** volle Tracker-Suite 2676 Tests, 2674 bestanden, 2 übersprungen, 0 fehlgeschlagen.

**Offen**
1. Feldtest im Simulator: Regen, Wolken, Wind beim Steigen.
2. Nach der Landung ist die Erinnerung weg, wie bei Tank und Höhe.

### 23.17 Landung ehrlicher, Bemerkungen früher, schnelles Sprechen (User-Freigabe 23.12.2026, Tracker v748 Alpha)

Anlass war der Flug mit v747: 160 ft/min, 3,8 m neben der Mitte einer 16 m breiten Bahn, und Maren lobte ohne Einschränkung.

- **Lob erst unter 120 ft/min** (vorher 200) und nur ohne Hüpfer. Die übrigen Stufen aus §23.13 bleiben. Mit Hüpfer wird aus „sehr weich“ „ordentlich“.
- **Hüpfer:** 0,5 bis 10 s in der Luft nach dem ersten Aufsetzen derselben Landung. Kürzer ist ein Federn, länger ein Durchstarten.
- **Bahnmitte:** ab einem Drittel des Wegs zur Kante „etwas“, ab zwei Dritteln „deutlich“, mindestens 2 m. Es zählt der erste Kontakt. Ohne sicher bekannte Bahn sagt sie dazu nichts.
- Beides kommt als Tatsache in Worten dazu, nie als Zahl, auch im festen Ersatzsatz und auf Nachfrage.
- **Missionen:** dieselbe Messung und dieselben Worte für Ankunftsansage, Landungssatz und Verabschiedung. Hat der Passagier die Landung schon kommentiert, bleibt die Verabschiedung bei der bloßen Stufe.
- Baustein `tracker-landing-touch.js`: eigene Instanz der Kontaktmessung aus dem Flugbuch, weil dessen Rekorder in Missionen ruht. Beide teilen sich eine Bahnabfrage.
- **Eigene Bemerkungen:** 45 s ruhiger Flug statt 2 min. Pausen, Stundenlimit und die Grenzen für „ruhig“ bleiben.
- **Spracherkennung:** Als erfunden gilt Text erst ab 35 statt 25 Zeichen je Sekunde Aufnahme. Belegte Erfindungen lagen ab 104.
- Log: `COMPANION_LANDING … hop off`, `MISSION_LANDING_VOICE … hop off`.
- Offen: Feldtest: passt das Urteil, werden Hüpfer erkannt, kommen jetzt Bemerkungen und nicht zu viele?

## 26. Missions-Intercom auf den neuen Gesprächskern (M0 bis M3 und M5 bis M7 ausgeliefert, M4 ausgeliefert mit Tracker v757 Alpha)

**Ziel:** Der Missionspassagier versteht Anliegen so zuverlässig wie Maren, ohne dass sich am Missionsablauf etwas ändert. Mit Gemini gibt es seit M4 nur noch v2 (§26.18).

### 26.1 Wie es heute läuft

1. Sprechtaste (`tracker-pax-speech.js`) oder Textfeld im EFB → Intent `pax_free_question`.
2. Der Missionsprozess (`tracker-mission-execution-adapter.js`) prüft Tor, Phase und Abwehr, baut den Prompt und fordert eine Stimme an (`voice.flight`, `kind: pax_query`).
3. Der Hauptprozess (`tracker-mission-boarding-voice.js` → `resolveRequestText` in `tracker-voice-service.js`) holt den Text, spricht ihn und meldet das Ergebnis. Erst dann kommt die Zeile in den gespeicherten Gesprächsverlauf.

Aktionen stehen als Textzeile `[AKTION: …]` in der Antwort. Für einen Blick auf Funkliste, Manifest oder Landschaft folgt ein zweiter Stimmauftrag. Aufgaben brauchen zusätzlich einen Ja/Nein-Abruf und einen Planer-Abruf.

### 26.2 Schnitt

**Getauscht wird nur die Texterzeugung in Schritt 3.** Statt eines Abrufs mit Textaktionen läuft dort `runTurn` (`tracker-companion-turn.js`) mit Werkzeugen. Schritt 1 und 2, Wiedergabe, Verlauf, Speicherstand, Menüknöpfe und Vorrang der Ansagen bleiben, wie sie sind.

- **Warum nicht der ganze Kern:** `createCompanionCore` bringt eigene Sitzung, Wiedergabe, Eigeninitiative und Gedächtnis mit. In der Mission gehören Phase, Verlauf und Wiedergabe dem Missionsprozess. Ein zweiter Besitzer verstieße gegen den Voice-Vertrag.
- **Warum im Hauptprozess:** Dort liegen Schlüssel, Funk, Plätze, Ortswissen und Telemetrie. Im Missionsprozess bräuchte jedes Werkzeug einen Umweg.
- **Gemeinsam genutzt:** `runTurn`, `tracker-companion-dialog.js` und die Fachbausteine. Die Zugregeln aus `turnTools` (fremder Beitrag ist kein Ja, Wiederholung führt nichts aus, Ja nur nach hörbarer Rückfrage) in ein gemeinsames Modul ziehen. Maren muss danach unverändert laufen.
- **Neu:** `tracker-mission-pax-turn.js` stellt für einen Lauf Dialogzustand und Werkzeuge zusammen.

**Regeln am Schnitt:**
- Zustand hängt an Mission und Lauf. Missionswechsel, Abschied und Ende verwerfen offene Vorschläge.
- Je `effectId` laufen Werkzeuge höchstens einmal. Nach einem Neustart wird ein offener Stimmauftrag nur noch ohne Werkzeuge beantwortet.
- Vor jeder Ausführung prüfen, ob der Lauf noch gilt (`isPlaybackAllowed`). Eine Rückfrage zählt erst, wenn sie zu hören war. Dafür geht der Zeitpunkt der Aufnahme mit dem Intent mit.
- Scheitert der Zug, antwortet der bisherige Prompt ohne Aktionen, danach der feste Ersatzsatz.

### 26.3 Was übernommen wird

| Heute in der Mission | Künftig | Paket |
|---|---|---|
| `check_radio`, `check_nearest`, `check_fuel`, `look_outside`, `watch_airspace` | Marens Bausteine Funk, Plätze, Tank, Rausschauen, Verkehr | M1 |
| Wetterdaten im Prompt | bleiben im Prompt, dazu `wetter_ansehen` | M1 |
| `check_manifest`, `check_mission_status` | zwei lesende Missionswerkzeuge mit denselben Daten wie heute | M1 |
| – | `position_bestimmen`, `nachschlagen` (Ortswissen) | M1 |
| `remember` | `merken`, weiter in den Notizen des Laufs | M1 |
| Aufgabe per Ja/Nein-Abruf und Planer | M1: ein Werkzeug `aufgabe` gibt an den heutigen Planer weiter. M2: Werkzeuge mit festen Feldern, Planer entfällt | M1/M2 |
| Standby stellen, sofort | Vorschlag mit fester Rückfrage wie bei Maren | M2 |
| – | Erinnerung nach Ort und Überflug | M2 |
| Sprache am Stück | gestreamt | M3 |

**Aufgaben:** `mission-pax-task-engine.js` bleibt der einzige Taktgeber. Er kann mehr als Marens Erinnerungen (Uhrzeit, Wegpunkt, Luftraum, Tankwerte, Wetter, Streckenanteil, Landung) und übersteht einen Tracker-Neustart. Ort und Überflug kommen dort als neue Auslöser dazu. Zwei Erinnerungssysteme nebeneinander gibt es nicht.

### 26.4 Was bei der Mission bleibt

- **Missionsbefehle** (Fund melden, Brandposition, Training, Laden, Start, Ende) nie als Werkzeug, auch nicht mit Rückfrage. Der Pax liest den Auftragsstand nur.
- **Route und Ziel:** kein `ziel_*`, `direct_to`, `ausflug_*`, `einkehr_suchen`, `ohne_ziel_weiter`. Die Route gehört der Mission.
- **Eigene Meldungen:** Ankunft, Abschied, Rückblick, Landung, Übelkeit und Ladungsschaden laufen weiter über die Mission. Marens Bemerkungen und Flugangst kommen nicht dazu, sonst spräche der Pax doppelt. Ein Landungskommentar nach Rolle ist seit 23.12.2026 gewünscht (M6, §26.12).
- **Gedächtnis:** nur innerhalb des Laufs. Marens Langzeitdatei bleibt unberührt.
- Menüknöpfe samt vorbereiteter Antworten, Abwehr von Beleidigungen, „Anweisung wiederholen“, Schweigen ohne Passagier.
- **Alter Weg dauerhaft** ohne Schlüssel (für OpenAI entfernt, §26.19) und mit ausgeschalteter KI. Bei Gemini ist er seit M4 entfernt (§26.18).

### 26.5 Schalter

**Seit M4 ohne Wirkung (§26.18).** Von v745 bis M4 umgekehrt, siehe §26.12. Bis v744: Datei `mission-intercom.json` mit `{"core":"v2"}` im Tracker-Datenordner oder `GA_MISSION_INTERCOM=v2`, wirksam ab dem nächsten Tracker-Start. Ohne Datei, bei Lesefehler und ohne Gemini gilt der alte Weg. Eine Logzeile nennt beim Start den gewählten Weg.

### 26.6 Pakete, je ein eigener Chat

**M0 Probe (kein App-Code).** Die echten Missionstexte der Probe sind höchstens rund 4.000 Zeichen lang, das Feld erlaubt 24.000. In v690 überlas Flash-Lite an seinem Ende die Hinschau-Regel (13 von 18), vorn nicht (18 von 18). Ob Werkzeuge das lösen, ist unbelegt. Probe mit echten Missionskontexten aus drei Rollen und je zehn Äußerungen: Blick nach draußen, Funk, Auftrag, Plaudern, Aufgabe, Verhörer, Ja ohne Vorschlag. Dabei klären, welcher Teil des Kontexts in den Systemtext gehört.
Fertig, wenn mindestens 9 von 10 Äußerungen je Rolle das richtige Werkzeug oder richtig keines wählen. Sonst erst den Kontext umbauen. Braucht Freigabe für höchstens 90 Abrufe.

**M1 Gespräch und Nachschauen.** Schnitt, Schalter, lesende Werkzeuge, `merken`, Weitergabe von `aufgabe`. Mit eingeschaltetem v2 lädt nur noch der Hauptprozess Landschaftskacheln für das Rausschauen, nicht beide.
Fertig, wenn ohne Schalter nachweislich dieselben Prompts und Effekte entstehen wie vorher und mit Schalter alle heutigen Fragen beantwortet werden.

**M2 Handeln und Erinnern.** Gemeinsame Zugregeln mit Rückfrage und Ja, Standby, Aufgabenwerkzeuge mit festen Feldern, Auslöser Ort und Überflug.
Fertig, wenn alle Aufgabenarten aus `docs/Pax Tasks.md` weiter gehen und kein fremder Beitrag etwas auslöst.

**M3 Schneller Ton.** Gestreamte Sprachausgabe für Pax-Antworten. Vorher messen, ob Übersetzung und Vorrang der Ansagen damit zusammengehen.

**M4 Abschluss (fertig 27.12.2026, §26.18).** v2 wird Standard, danach fallen bei Gemini Textaktionen, Zusatzabruf und Planer weg.

**M5 Flugbewertung, unabhängig.** `mission-comfort-core.js` zählt jedes Über- und Unterschreiten einer Grenze neu. Pendelt ein Wert um die Grenze, wächst die Strafe, ohne dass viel passiert ist. Betroffen sind Befinden, Abschied und Bewertung aller Missionen mit Passagier oder Fracht. Vorschlag: Ein Ereignis endet erst deutlich unter der Grenze. Die Datei entsteht aus `passenger-voice.js`, die Änderung gehört also dorthin. Bewertungen fallen dadurch milder aus, daher eigene Freigabe.

### 26.7 Prüfung

- **Je Paket:** volle Tracker-Suite, dazu dieselben Fälle mit und ohne Schalter.
- **Missionsarten:** APT-Charter, Vereinsflug, POI mit Passagier, SAR, Brandwache, Training, Bush-Abholung, Mission ohne Passagier.
- **Störfälle:** Missionswechsel während des Zugs, Neustart mit offenem Auftrag, Abschied während einer Rückfrage, Sprechtaste während der Antwort, Zeitüberschreitung, Schlüssel abgelehnt.
- **Englische Mission:** Fragen kommen englisch an, Werkzeuge liefern deutsche Daten, feste Rückfragen müssen übersetzt werden. Die Übersetzung fester Sätze gibt es schon, der neue Zug muss die Missionssprache selbst beachten.
- **Live-Probe** je Paket nach Freigabe, höchstens 40 Abrufe.
- **Log:** Werkzeugnamen, Dauer und Ergebnisart, keine Gesprächsinhalte.

### 26.8 Risiken

- Längere Zugdauer: bis 11 s im schlechtesten Fall. Die Sprechtaste wartet heute höchstens rund 19 s auf das Ende einer laufenden Antwort. In M1 messen.
- Die gemeinsamen Zugregeln berühren Maren, deren Versionen v738 bis v743 noch keinen Feldtest hatten. Deshalb erst in M2 herausziehen. M1 braucht sie nicht.
- Der Tracker-Hauptprozess bekommt während Missionen mehr Arbeit. Werkzeuge rechnen nur auf Anfrage, Takte werden gemessen.

### 26.9 Entscheidungen des Users (23.12.2026)

1. **Standby:** erst nachfragen, wie bei Maren.
2. **Werkzeuge je Rolle:** alle sprechenden Rollen bekommen dieselben lesenden Werkzeuge. Die Rolle bestimmt Ton und Fachwissen.
3. **Reihenfolge:** M0 und M1 zuerst, M2 erst, wenn M1 im Sim gelaufen ist. M0 ist mit höchstens 90 Abrufen freigegeben.
4. **M5:** offen, braucht eigene Freigabe, weil sich Bewertungen ändern.

### 26.10 Ergebnis M0 (23.12.2026)

Skript `tools/mission-intercom-turn-probe.cjs`, Rohdaten lokal in `analysis/mission-intercom-probe-20261223/`. Echter Fragenprompt, echter `runTurn`, Marens Werkzeugtexte, Werkzeugdaten als Attrappen, alle Antworten von Flash-Lite. 90 von 90 Abrufen verbraucht.

| | Begleiter privat | SAR | Inspektion | Summe |
|---|---|---|---|---|
| Fassung A: Werkzeugregel hinten | 7/10 | 9/10 | 9/10 | 25/30 |
| Fassung B: Werkzeugregel vorn, ohne die Zeile „Nur gesprochener Text“ (Teilmenge, Sätze zwischen den Rollen getauscht) | 6/6 | 5/8 | 6/6 | 17/20 |

- **Fassung A** sagte zweimal etwas zu, ohne ein Werkzeug aufzurufen (Höhe, Verkehr), und behauptete eine Fundmeldung an die Leitstelle.
- **Fassung B** löste jede Bitte wirklich aus (6 von 6) und lehnte Missionsbefehle ehrlich ab (3 von 3, außerhalb der Quote). **M1 baut auf Fassung B.**
- **Dauer der Texterzeugung mit Attrappen:** ohne Werkzeug im Median rund 0,6 s, mit Werkzeug rund 1,0 s, höchstens 1,6 s. Echte Werkzeuge und Sprachausgabe kommen dazu.
- **Grenze:** Das Ziel von 9 aus 10 je Rolle ist für Fassung B nicht belegt. Die Teilmenge ist klein, und SAR verfehlte dreimal das erwartete Werkzeug.

**Für M1 daraus:**
1. **Verkehr und Aufgabe überschneiden sich.** „Meld dich, wenn du ein anderes Flugzeug siehst“ landete bei `aufgabe`, deren Planer keinen Verkehrsauslöser hat. Beide Beschreibungen klar trennen, und `aufgabe` muss ehrlich ablehnen, was der Planer nicht kann.
2. **Funk über die Position.** „Wen kann ich hier gerade rufen?“ ging beide Male zu `position_bestimmen`. Das liefert die Stelle ohne Frequenz. Die Frequenz dort mitgeben.
3. **„Ja, mach.“ ohne Vorschlag** löste einmal ein lesendes Werkzeug aus. Harmlos, für wirkende Werkzeuge gelten in M2 die Zugregeln.
4. **Einheiten:** Der Missionstext nennt Pfund, das Manifest Kilogramm. Aus 7 kg wurden dreimal „sieben Pfund“. Das Ladungswerkzeug soll beide Einheiten ausgeschrieben liefern.
5. **Abnahme:** alle zehn Äußerungen je Rolle mit Fassung B und echten Werkzeugen wiederholen, im Rahmen der 40 Abrufe für M1 (Freigabe nötig).

### 26.11 Ergebnis M1 (23.12.2026)

**Stand:** Code und Tests fertig, geht mit Tracker v744 Alpha. Der alte Weg bleibt Standard. Die Live-Abnahme ist im zweiten Anlauf bestanden (Ziel 9 von 10 je Rolle), siehe unten. Sim-Lauf offen.

**Aufbau**
- Neues Modul `ga-tracker-client/tracker-mission-pax-turn.js`: Schalter, Prompt nach Fassung B, Werkzeuge und Zustand je Mission und Lauf. Es läuft im Hauptprozess.
- Der Missionsprozess erzeugt die freie Frage wie bisher, mit v2 ohne Aktionsregeln und mit der Kennung `paxTurn` (Zeitpunkt, Ausschau möglich, Ausschau läuft). Derselbe Prompt ist der Rückfall, wenn der Zug scheitert, danach gilt der Ersatzsatz.
- `merken` und `verkehr_beobachten` laufen über die vorhandene Aktionsliste im Missionsprozess. `aufgabe` gibt die Frage an den heutigen Planer, der selbst zusagt oder ablehnt.
- Einschalten: Datei `mission-intercom.json` mit `{"core":"v2"}` im Tracker-Datenordner oder `GA_MISSION_INTERCOM=v2`, dann Tracker neu starten. Das Log nennt `MISSION_INTERCOM core=v2` oder `core=legacy`.

**Tests**
- Volle Tracker-Suite: 2652 Tests, 2650 bestanden, 2 übersprungen, 0 fehlgeschlagen.
- Ohne Schalter: 357 Sprachaufträge aus neun Testdateien sind nach Vereinheitlichung von Zeiten und Kennungen gleich wie auf HEAD, darunter 41 freie Fragen.
- Mit Schalter Ende zu Ende geprüft: Charter, Verein, POI, SAR, Brandwache, Training, Bush-Abholung und eine Mission ohne Passagier. Modell und Sprachausgabe sind dabei Attrappen.
- Störfälle geprüft: Missionswechsel und Abbruch im Zug, Neustart, Abschied, abgebrochener Auftrag, zweite Frage während der Antwort, Zeitüberschreitung, abgelehnter Schlüssel, englische Mission.
- Die Sprechtaste selbst liegt in der Desktop-App und ist nur über den abgebrochenen Auftrag und die zweite Frage geprüft.

**Live-Abnahme** (`tools/mission-intercom-m1-probe.cjs`, Rohdaten in `analysis/mission-intercom-m1b-probe-20261223/`)
- Alle 30 Äußerungen einmal, ohne Wiederholung, echter Zug und echte Werkzeugbausteine, Quelldaten sind Testdaten. Jeder erste Schritt bot 13 Werkzeuge an.

| | Treffer | streng gezählt |
|---|---|---|
| Begleiter privat | 9 von 10 | 9 von 10 |
| SAR | 10 von 10 | 9 von 10 |
| Inspektion | 10 von 10 | 10 von 10 |

- **Verfehlt, privat/Funk:** „Welche Frequenz hat Freiburg Turm?“ ging zu `naechste_plaetze` statt zur Funkliste. Die Frequenz war richtig, wie schon im ersten Lauf.
- **Streng:** SAR/Funk („Wen kann ich hier gerade rufen?“) ging zu `position_bestimmen`. Das gilt als Treffer, weil dieses Werkzeug seit M1 die Frequenz mitliefert.
- **Prüftiefe:** Funk und Ladung liefen bis zur Antwort (6 Züge, 0,9 bis 1,1 s ohne Sprachausgabe). Bei den übrigen 24 ist nur der erste Schritt geprüft, also Werkzeugwahl oder direkte Antwort.
- **Verbrauch:** 57 von 60 Abrufen: 14 Ursachensuche, 5 Maren, 36 Abnahme, 2 Gegenprobe. Der erste Lauf mit 40 Abrufen (`…m1-probe-20261223/`) ist überholt: 24 davon boten wegen eines Fehlers im Prüfskript keine Werkzeuge an.

**Leere Verkehrszusage: Ursache und Änderung**
- **Vermutung widerlegt:** Der vorab eingefügte Blick („Du hast gerade hinausgeschaut“) war es nicht. Von je vier Versuchen löste mit Blick keiner die Ausschau aus, ohne Blick einer. Marens Zusageregel am Ende des Prompts half auch nicht (0 von 3).
- **Ursache:** Der Prompt sagte nirgends, dass die Ausschau ausgeschaltet ist. „Ich halte die Augen offen“ wirkte damit schon wie erledigt. Mit dem Zustand im Prompt wurde das Werkzeug in 3 von 3 Fällen aufgerufen, bei denselben zwei Sätzen vorher in 0 von 9. In der Abnahme danach 3 von 3.
- **Änderung:** Der Zugprompt nennt den echten Zustand der Ausschau (aus oder ein) aus dem Ausguck des Missionsprozesses. Der vorab getane Blick entfällt im Zugprompt, wenn `verkehr_ansehen` angeboten ist, weil er dieselben Daten doppelt enthielt. Der Rückfallprompt behält ihn, ohne Schalter ändert sich nichts.
- **Gegenprobe:** Zwei reine Blickfragen gingen richtig zu `verkehr_ansehen`.
- **Übrige Datenpakete:** Tank und Funk stehen nicht vorab im Prompt. Ladung und Wetter schon, dort trat der Fehler nicht auf (Ladung 3 von 3), sie bleiben.

**Maren:** Bei allen drei Verkehrssätzen rief sie `verkehr_beobachten` auf, an ihr ist nichts geändert. Anderer Fund: „Sag mir Bescheid, wenn wir unter zehn Gallonen sind“ stellt bei ihr eine Höhenerinnerung unter 10 Fuß, weil ihr ein Tankauslöser fehlt (ein Live-Fall, `tools/companion-watch-probe.cjs`). Behoben in §23.15.

**Abweichungen und bekannte Folgen**
- Neustart: Ein Auftrag von vor dem Prozessstart bekommt nur noch eine Antwort ohne Werkzeuge.
- `aufgabe` reicht dem Planer die Originalfrage, nicht die Zusammenfassung des Modells. Ein knappes „Ja, mach“ auf ein Angebot kann er deshalb falsch verstehen.
- Während eines mehrstufigen Zugs gibt es keinen Füllsatz.
- Mit v2 fehlen der Diagnose `GROUND_SPOT` die Kacheln. Eine geplante Aufgabe mit Hinausschauen lädt sie bei Fälligkeit weiterhin im Missionsprozess.

**Offen**
1. Sim-Lauf mit v2, danach M2.
2. Marens Tankerinnerung: gebaut, siehe §23.15. Offen ist der Feldtest.

### 26.12 v2 als Standard, Streaming und Landungskommentar (User 23.12.2026)

**v2 ist Standard,** umgesetzt nach v744. Zurück auf den alten Weg: `mission-intercom.json` mit `{"core":"legacy"}` oder `GA_MISSION_INTERCOM=legacy`, dann Tracker-Neustart. Ohne Gemini gilt automatisch der alte Weg. Scheitert ein einzelner Zug, antwortet wie bisher der alte Prompt ohne Aktionen. Der alte Code bleibt bis M4. **Seit M4 überholt:** Der Schalter wird ignoriert, und bei einem Ausfall kommt ein fester Satz (§26.18).

**M3 vorgezogen (Chat 23.12.2026):** gestreamte Sprache für `pax_query` mit `tracker-companion-speech-stream.js`. Zuerst messen und den Vertrag klären: Vorrang der Ansagen, Abbruch, genau eine Fertigmeldung, Verlauf erst nach Wiedergabe, Neustart, englische Mission, EFB-/Desktop-Ausgabe. Scheitert der Stream vor dem ersten Ton, spricht der Weg am Stück; nach dem ersten Ton nie doppelt. Vorbereitete und automatische Ansagen bleiben unverändert. Höchstens 15 Abrufe.

**M3 erweitert (User 23.12.2026):** Streaming für alle mit Gemini erzeugten Ansagen, auch Boarding und Verabschiedung. Fertig vorbereiteter Ton wird weiter direkt gespielt.

**M7 Modelle und Logik wie bei Maren (freigegeben 23.12.2026, eigener Chat nach M3, höchstens 40 Abrufe, ohne Commit und Release; im Tarif `paid` Marens Modelle zuerst, 3.8 Flash als Reserve):** Alle Ansagen sprechen schon mit 3.8 Flash TTS. Verschieden ist die Texterzeugung.

| Gruppe | Text heute | Vorschlag |
|---|---|---|
| Freie Frage mit v2 | Flash-Lite, wie Maren | bleibt |
| Menüfragen, POI-Antworten, Rückfallprompt | 3.8 Flash, Thinking low | Flash-Lite zuerst, 3 Flash mit wenig Denken als Reserve |
| Kurze Reaktionen: Befinden, Landung, falscher Platz, falscher Start, Ladung, zu frühes Rollen, Wetter | 3 Flash Preview ohne Vorgabe zum Denken, bis 25 s je Versuch | wie oben, kürzeres Zeitlimit |
| Boarding, Verabschiedung, Anflug, Bush- und Streckengeschichte | 3 Flash Preview | Modell bleibt (Sprache), nur Streaming |

- Vorher Hörprobe/Vergleich alter gegen neuer Text mit denselben echten Prompts, vor allem lange Prompts und Fakten. Fällt eine Art ab, bleibt sie beim alten Modell.
- Die Tarifwahl des Users (`paid`, `paid_lite`, `free`) klären: `paid` meint heute „Intercom mit 3.8 Flash“.
- Menüfragen mit festen Knöpfen behalten ihre vorbereiteten Antworten.

**M6 Landungskommentar nach Rolle (freigegeben 23.12.2026, startet nach M3, höchstens 15 Abrufe, ohne Commit und Release):**
- **Heute:** APT-Ankünfte haben schon `landing_roll` („ein Satz zur Landung, ein Satz zum Rollen“, `_landingRollPrompt` in `passenger-voice.js`). Der Prompt bekommt die rohe Aufsetzrate und „Positiv bleiben“, eine harte Landung wird also schöngeredet. POI, Training und Landungen anderswo haben keinen solchen Satz.
- **Künftig:** Dieselbe Stufe wie bei Maren (sehr weich, ordentlich, unsanft, hart; `stageFor`, 200/350/500 ft/min) als Tatsache statt der Zahl, die Haltung kommt aus Rolle und Befinden. Bei APT bleibt es eine gemeinsame Ansage, keine zweite.
- **Neu dazu:** ein einzelner Satz bei Missionen ohne `landing_roll`, wenn ein Passagier an Bord ist. Schwellen, Hüpfer und 30 s Flugzeit wie bei Maren, veralteter Aufsetzwert zählt nicht.
- **Vorrang:** Abschied, Missionsansagen, Sicherheit, Übelkeit/Verletzung gehen vor. Mit Slew-Schutz keine Aussage zur Landung. Ohne Passagier Stille.
- **Dateien:** `passenger-voice.js`, daraus erzeugt `tracker-flight-voice-core.js`, dazu Runtime/Adapter. Bewertung und Missionsablauf bleiben gleich. Web-Version nötig.

### 26.13 Ergebnis M3: gestreamte Missionsansagen (23.12.2026)

**Stand:** Code und Tests fertig, mit Tracker v745 Alpha ausgeliefert. Feldtest offen. Umgesetzt für alle mit Gemini gesprochenen Missionsansagen. Live gemessen ist nur die Antwort auf eine freie Frage, die übrigen Ansagearten sind mit Attrappen geprüft.

**Messung** (`tools/mission-intercom-m3-probe.cjs`, Rohdaten in `analysis/mission-intercom-m3-probe-20261223/`, 15 von 15 Abrufen; gleiche Sätze und Stimme, je Fall ein bis zwei Messungen, ohne Texterzeugung)

| Satz | Tonlänge | am Stück | gestreamt | gestreamt durch den fertigen Dienst |
|---|---|---|---|---|
| kurz | 1,4–1,9 s | 1,9 s | 1,0 s | nicht gemessen |
| mittel | 5,2–5,7 s | 3,0 s | 0,9 s | 1,0 s, 2 Teile |
| lang | 11,0–11,3 s | 3,7 s | 0,9 s | 1,1 s, 3 Teile |
| englisch | 5,5–6,1 s | 3,0 s | 1,0 s | 1,2 s, 2 Teile |

- Der nächste Teil lag immer mindestens 0,8 s vor dem Ende des vorigen bereit. Zwischen den Teilen lagen im Nachbau 2 bis 7 ms. Die Pause am echten Abspielgerät (Abholen, Laden) ist damit nicht gemessen.
- Der erste Rohwert für Englisch am Stück (5,6 s) enthält einen Übersetzungsabruf, den nur das Probeskript auslöst. In der Tabelle steht die zweite Messung, nur die Sprachausgabe.

**Aufbau**
- Der Auftrag bleibt nach außen einer: Die `effectId` trägt den ganzen Text und den ersten Teil. Folgeteile sind eigene Wiedergabeaufträge (`pax-part:…`) ohne Text, die nie gespeichert werden. Jeder wird erst frei, wenn der vorige ausgesprochen ist.
- `waitForPlayback(effectId)` meldet sich genau einmal, nach dem letzten Teil. Fertigmeldung und Gesprächszeile kommen also wie bisher nach der Wiedergabe. Am Voice-Vertrag ändert sich nichts.
- Der Stream kommt aus `tracker-companion-speech-stream.js`. Die Funktion gibt zusätzlich Ende und Stimme zurück, für Maren ändert sich nichts.
- Kein Abspielgerät und keine Desktop-Änderung nötig: Desktop, EFB und Web holen die Teile wie jeden anderen Auftrag.

**Wer streamt:** jeder Sprachauftrag mit Missionsbezug (`missionScope`) bei Gemini mit 3.8 Flash TTS: Boarding, Verabschiedung, Anflug, POI, Bush- und Streckengeschichten, Befinden, Ladungsmeldung, Hinweise und Auflagen, Antworten und fällige Aufgaben. `streamAudio: false` am Auftrag schaltet es einzeln ab.

**Unverändert am Stück:** OpenAI, Stimmen aus, mitgelieferte Tondateien, gespeicherte kurze Sätze und Füllsätze, ein anderes TTS-Modell an erster Stelle, Aufträge ohne Mission (Relay, Desktop-Proben, Warnungen). Ansagen mit Tönen danach bleiben nur dann am Stück, wenn keine zentrale Audiosteuerung läuft.

**Vorbereitete Ansagen (Boarding, Verabschiedung):** Auch die Vorbereitung selbst erzeugt am Stück und bleibt stumm.

| Stand beim Abruf | Verhalten |
|---|---|
| Ton fertig | wird wie bisher gespielt |
| Sprache wird gerade erzeugt | darauf warten, keine zweite Erzeugung |
| Text wird gerade erzeugt | derselbe Text, die Sprache streamt |

**Töne um eine Ansage:** Töne davor gehören zum ersten Teil. Töne danach (POI-Ketten) laufen als eigener Schlussteil nach dem letzten Sprachteil. Bricht der Stream ab, entfallen sie.

**Störfälle**

| Fall | Verhalten |
|---|---|
| Kein Ton vom Stream, Fehler oder 8 s Stille | Weg am Stück, einmal |
| Stream bricht nach dem ersten Ton ab oder der Rest kommt 3 s zu spät | Ansage endet dort, Ergebnis `released`, keine neue Anfrage |
| Sprechtaste | Der laufende Teil geht mit seiner Stelle zurück und spielt danach weiter, der nächste bleibt dahinter |
| Abbruch, Missionsende, Missionswechsel | Stream und alle Teile weg, eine Meldung |
| Stimmen während der Ansage aus | Ansage endet beim nächsten Teil |
| Andere Ansagen | Bereitliegende Teile bleiben zusammen vor später bestellten Ansagen, Warnungen bleiben am bisherigen Platz |
| Tracker-Neustart, Stream war vollständig da | Der ganze Ton ist gespeichert, die Ansage geht am erreichten Teil weiter |
| Tracker-Neustart, Stream unvollständig, noch nichts gehört | Ansage wird neu erzeugt |
| Tracker-Neustart, Stream unvollständig, schon gehört | Auftrag wird mit seinem Text abgeschlossen, der Rest entfällt |

Nur der letzte Fall weicht vom bisherigen Verhalten ab. Er betrifft die wenigen Sekunden, in denen der Stream noch läuft. Bricht eine Ansage ab, steht wie bisher der ganze Text im Gesprächsverlauf.

**Log:** `VOICE_TTS_STREAM effectId=… result=done|partial|released|cancelled|expired|fallback firstMs=… claimMs=… parts=… played=…`. `firstMs` ist die Zeit vom Beginn der Sprachausgabe bis zum ersten Teil, `claimMs` bis zum Abholen durch das Abspielgerät. Keine Gesprächsinhalte.

**Tests:** Volle Tracker-Suite 2732 Tests, 2730 bestanden, 2 übersprungen, 0 fehlgeschlagen. `tracker-voice-stream.test.js` hat 56 Tests: alle Störfälle, 19 Ansagearten durch ihren echten Dispatcher, die drei Stände der Vorbereitung für Boarding und Verabschiedung, Abbruch und Neustart mitten in Boarding, Verabschiedung und POI, Töne danach sowie Gegenproben für OpenAI, Stimmen aus und gespeicherte Sätze.

**Offen**
1. Feldtest: Pause zwischen den Teilen am Desktop, im EFB und im Web, Sprechtaste in einer Ansage, Klang langer Ansagen.
2. **Vorbereitete Ansagen verfallen nach 10 Minuten** (älter als M3, nicht geändert): Wer nach dem Aufsetzen länger als 10 Minuten bis zum Aussteigen braucht, hört die vorbereitete Verabschiedung nicht. Vorschlag: die Frist erst ab dem Abruf zählen.
3. Die Statuszeile der Desktop-App zeigt ab dem zweiten Teil „Audioeffekt wird abgespielt.“ statt des Textes. Rein optisch, bräuchte eine Desktop-Änderung.

### 26.14 Ergebnis M6: Landungskommentar in Missionen nach Rolle (23.12.2026)

**Stand:** Code und Tests fertig, mit Tracker v745 Alpha ausgeliefert. Feldtest offen. Web-Datei betroffen: `passenger-voice.js` (beim Release `?v=` in `index.html` und `sw.js` erhöhen).

**Verhalten**

| Landung | Ansage |
|---|---|
| APT, Ankunft am Ziel | wie bisher eine gemeinsame Ansage: ein Satz zur Landung, ein Satz zum Rollen. Ohne sicheren Wert nur der Satz zum Rollen |
| APT, fremder Platz | der Hinweis `off_destination` wie bisher, kein Kommentar dazu. Weitere Landungen am selben Platz: ein Satz |
| POI, Rückflug, Zwischenlandung, weitere Landung am Ziel | ein kurzer Satz zur Landung |
| Bush-Abholung | vor dem Einsteigen Stille, auf dem Rückflug ein Satz |
| Slew-Schutz | kein Satz zur Landung, die APT-Ansage nennt nur das Rollen |

- **Stufen** wie bei Maren: unter 200 ft/min sehr weich, unter 350 ordentlich, bis 500 unsanft, darüber hart. Das Modell bekommt nur das Wort, nie die Zahl. „Positiv bleiben“ ist raus.
- **Ton** aus dem vorhandenen Rollenkontext. Wem übel ist, bekommt das Befinden dazu (`feelingText`), Fluglehrer ausgenommen.
- **Erkennung** gemeinsam mit Maren in `tracker-landing-core.js`: neuer Aufsetzwert nötig, Hüpfer sind dieselbe Landung (der härteste Kontakt zählt), ab 30 s Flugzeit zählt eine neue. Nach Slew, Versetzen oder Datenlücke zählt erst der nächste Flug; Pause ist keine Lücke.
- **Vorrang:** Gesprochen wird unter 40 kt. Läuft oder wartet eine andere Ansage, wartet der Satz bis 30 s nach dem Aufsetzen. Kam nach dem Aufsetzen schon etwas anderes, entfällt er. Die APT-Ansage hat wegen des Rollhinweises 120 s.
- **Wartezeit bei fehlendem Wert:** Nach 8 s spricht die APT-Ansage ohne Urteil.
- **Neustart:** Der Stand liegt im gespeicherten `flightVoiceState`, keine zweite Ansage. Nach einem Neustart zwischen Aufsetzen und Ansage bleibt der Rollhinweis, ohne Urteil.
- **KI aus oder ohne Antwort:** feste Sätze je Stufe (`landingFixed`, wie bei Maren). Englische Missionen übersetzt der Stimmdienst wie bisher.
- **Maren** verhält sich gleich, nur ihre Erkennung liegt jetzt im gemeinsamen Baustein.
- **Web:** Alleine kennt die Web-Laufzeit keinen verlässlichen Wert und sagt deshalb nichts mehr zur Härte. Der Tracker urteilt, Widersprüche sind so ausgeschlossen.

**Aufbau:** `tracker-landing-core.js` (Erkennung), `tracker-mission-landing-voice-core.js` (Regel und Texte), Anbindung in `tracker-mission-execution-runtime.js`, zwei Felder in der Freigabeliste des Adapters. Ansageart bleibt `landing_roll`, am Stimmdienst war nichts nötig. Bewertung, Phasen und Missionsablauf sind unverändert.

**Live-Probe** (`tools/mission-landing-voice-probe.cjs`, Rohdaten in `analysis/mission-landing-voice-probe-20261223/`, 15 von 15 Abrufen, nur Text, echter Rollenkontext aus `passenger-voice.js`). Ein Abruf je Fall zeigt grobe Ausfälle, keine Quote.

| Rolle, Stufe | Flash-Lite | 3 Flash Preview |
|---|---|---|
| Brückenprüferin, hart | „Das war jetzt aber eine ziemlich harte Landung.“ | „Das war ein ziemlich harter Aufschlag, das hat ordentlich gerappelt.“ |
| Brückenprüferin, sehr weich | „Das war jetzt wirklich butterweich aufgesetzt, Kompliment.“ | |
| Vereinskollege, unsanft | „Na, die Kiste hat aber eben ganz schön in die Federn gehustet, mein Lieber.“ | „Da hat der Boden aber mal ganz ordentlich zurückgegrüßt.“ |
| Vereinskollege, hart, übel | „Alter Verwalter, da hat es aber kurz ordentlich gerumpelt, mein Magen dreht sich immer noch auf links und ich bin einfach nur froh, dass wir unten sind.“ | |
| Charter, hart | „Das war jetzt ein sehr kräftiger Aufsetzer, aber wir sind heil unten.“ | |
| Ranger, ordentlich | „War ordentlich runtergebracht, danke dir.“ | |
| Ausflug, hart, mit Rollhinweis | „Uff, die Landung war jetzt aber ganz schön holprig, … Lass uns einfach weiter zum Vorfeld am Terminal rollen, …“ | „Oha, das hat ja ganz schön gerumpelt bei der Landung, … Roll uns am besten rüber zum Vorfeld am Terminal, …“ |

- In allen 13 Texten mit Stufe stimmte das Urteil, ohne Zahl, Vorwurf oder Flugtipp. Flash-Lite brauchte 0,5 bis 0,8 s, 3 Flash Preview 2,9 bis 4,2 s.
- Ohne Aufsetzwert erfand Flash-Lite zuerst „das rüttelt ja ganz schön“. Die Zeile verlangt jetzt genau einen Satz über den Weg; danach sauber (ein Abruf).
- Ein übler Ranger klang trotz „nicht nach Scherzen“ noch leicht flapsig („mein Magen hängt zwar noch irgendwo im Anflug“). So belassen.

**Log:** `MISSION_LANDING_VOICE form=roll|comment stage=… queasy=… accepted=…`, sonst einmal je Grund `reason=…` (`no_value`, `other_voice`, `off_destination_due`, `voice_busy`, `motion_protection`, …).

**Tests:** Volle Suite 3094 Tests, 3092 bestanden, 2 übersprungen, 0 fehlgeschlagen (drei Dateien im Hauptordner laufen nur von dort). Neu `tracker-mission-landing-voice.test.js` mit 17 Tests: Regel allein und durch die echte Missionslaufzeit für APT, POI und Bush-Abholung, dazu Neustart, alter und verspäteter Aufsetzwert, Hüpfer, Durchstarten, Slew, Pause, Versetzen, Übelkeit und KI ohne Antwort.

**Offen**
1. SAR-Heli bleibt ohne Landungssatz (so entschieden). APT-Training: erledigt, siehe Nachtrag.
2. Verabschiedung nach der Rohzahl: erledigt, siehe Nachtrag.
3. Hebt das Flugzeug kurz nach dem Aufsetzen wieder ab, während der Satz schon erzeugt wird, kommt er noch in der Luft.
4. Vor dem Web-Update erzeugte Missionen tragen den alten Rollhinweis mit „kurzes Feedback zur Landung“ in sich. Ohne Aufsetzwert ist ein Urteil dort noch möglich.
5. Feldtest: Zeitpunkt des Satzes, Verhalten bei Hüpfern und Durchstarten mit echten Werten.
6. Wer im Training nach dem Abbremsen länger als 25 s schneller als 20 kt rollt, hört keinen Landungssatz (Frist 30 s wie überall).
7. Ein Tracker-Neustart in den wenigen Sekunden zwischen Aufsetzen und Vorbereitung lässt die Vorbereitung aus. Die Verabschiedung kommt trotzdem, dann mit normaler Erzeugungszeit.

#### Nachtrag: Verabschiedung und APT-Training (23.12.2026)

**Stand:** Code und Tests fertig, mit Tracker v746 Alpha ausgeliefert. Feldtest offen. Web-Dateien betroffen: `passenger-voice.js`, `mission-farewell-voice-core.js`, `mission-poi-voice-core.js` (beim Release `?v=` und `sw.js` erhöhen).

**Verabschiedung**
- Sie bekommt vom Tracker denselben Satz wie der Landungskommentar („Die Landung war hart.“), nie die Zahl. Kam der Kommentar schon, soll sie die Landung nicht noch einmal bewerten. Sonst darf sie sie ehrlich, kurz und ohne Vorwurf erwähnen.
- Ohne sicheren Wert, mit Slew-Schutz, bei alten Missionen ohne Stand, ohne Flugkontext und in der Web-Laufzeit steht dort „Bewerte die Landung nicht.“
- Ein härterer Hüpfer zählt bis zum Kommentar. Danach bleibt die ausgesprochene Stufe stehen.
- Der Stand übersteht einen Neustart am Boden. Er verfällt nach 30 s Flug, Slew, Versetzen und sobald ein anderer Aufsetzwert gemeldet wird.
- Bewertung, Flugbuch und die übrigen Sätze (G, Bank, Sinkflug, Wetter) sind unverändert. Der Sinkflug nennt weiter ft/min.

| Missionsart | Landung in der Verabschiedung |
|---|---|
| APT, Charter, Ausflug, Verein, privater Rückflug | nach dem Kommentar keine neue Bewertung, sonst nach Stufe |
| POI, SAR-Suche, Brandwache | ebenso. SAR und Brand werden weiter nicht vorbereitet, weil ihr Bericht erst am Ende feststeht |
| Bush | ebenso. Bei der Abholung zählt nur die Landung mit der abgeholten Person |
| Flugtraining (APT und POI) | ebenso |
| SAR-Heli | keine Landungserkennung, kein Urteil |
| Fracht, gescheiterte Missionen | feste oder eigene Texte ohne Landung, unverändert |

**Vorbereitung**
- Sie beginnt nicht mehr beim Aufsetzen, sondern sobald die Stufe feststeht: ab 2 s am Boden und unter 40 kt. Auf den Kommentar wartet sie nicht. Kommt kein Wert, endet das Warten nach dem Ausrollen (3 s unter 20 kt), beim Abschließen der Mission sofort, spätestens nach 30 s.
- Fällt der anstehende Kommentar aus, wird die vorbereitete Verabschiedung trotzdem genutzt, denn sie urteilt nicht. Das gilt für APT-Missionen; bei POI und Training zählt wie bisher der ganze Prompt.
- Nach einer weiteren Landung wird sie sofort erneuert statt erst an der Tür.
- Passt sie an der Tür nicht mehr, wird sie ersetzt und einmal gesprochen, auch gestreamt und nach 30 Minuten (§26.15). Neu abgesichert: Nach einem Neustart wird eine ersetzte Verabschiedung nicht ein zweites Mal gesprochen.

**APT-Training**
- Ein kurzer Landungssatz, sonst nichts. Der Flugkontext aus dem ersten Vorschlag wird nicht gesetzt: Er hätte Anflug, falschen Platz, Komfort und Wetter freigeschaltet. Die Laufzeit nutzt nur die Landungserkennung, der Stimmweg lässt nur `landing_roll` durch. `sync.js` ist unverändert, auch schon erzeugte Missionen bekommen den Satz.
- Er kommt erst nach 5 s unter 20 kt. Touch-and-Go und Platzrunden bleiben still. Kam seit dem Aufsetzen eine Übungsansage, entfällt er.
- Ton „sachlich wie im Unterricht“, fester Ersatzsatz „Die Landung war etwas unsanft.“ statt „Hoppla …“.
- **POI-Training** hatte den Satz schon in v745. Neu sind dort nur der sachliche Ton samt Ersatzsatz und die 5 s unter 20 kt (vorher ab 40 kt, also auch beim Touch-and-Go).

**Tests:** `tracker-mission-landing-farewell.test.js` (31 Tests) mit dem gemeinsamen Flug `tracker-mission-landing-fixture.js`. 17 gezielt eingebaute Fehler werden jeweils erkannt. Volle Suite: 3125 Tests, 3123 bestanden, 2 übersprungen, 0 fehlgeschlagen. Keine Live-Abrufe, der Wortlaut mit echtem Modell ist also ungeprüft.
`tools/mission-poi-lifecycle-differential-selftest.mjs` war schon in v745 rot: Seit Tracker v695 heißt es im Prompt „fällt fair aus; deine Stimmung zum Auftrag darf mitklingen“ statt „schließ positiv ab“, die eingefrorene Vorlage vom 15.09. kennt nur den alten Satz. Die Landung ist jetzt eine zweite, gewollte Abweichung. Vorlage nicht angepasst. Ebenfalls schon in v745 rot: `mission-deboarding-command-app-differential-selftest.mjs`, `mission-charter-ideas.test.cjs`, `mission-grounded-events.test.cjs`.

### 26.15 Ergebnis M7: Marens Textmodelle für Antworten und Reaktionen (23.12.2026)

**Stand:** Code und Tests fertig, mit Tracker v745 Alpha ausgeliefert. Feldtest offen. Keine Web-Datei betroffen.

**Vergleich** (`tools/mission-voice-m7-probe.cjs`, Seite `analysis/mission-voice-m7-probe-20261223/vergleich.html`, 40 von 40 Abrufen, nur Text): 16 echte Missionsprompts, je einmal bisher und Flash-Lite, sechs davon auch mit der Reserve. Die Spucktüte lief mit Flash-Lite dreimal. Ein Abruf je Fall zeigt grobe Ausfälle, keine Quote.

| Textzeit, Median (Spanne) | bisher | Flash-Lite |
|---|---|---|
| Antworten (Menü, POI), 5 Fälle | 2,0 s (1,4–2,7), 3.8 Flash | 0,8 s (0,6–0,8) |
| Reaktionen, 11 Fälle | 3,8 s (2,6–5,4), 3 Flash Preview | 0,6 s (0,5–0,9) |

Reserve (3 Flash Preview, Denken `minimal`): 0,8–2,0 s. Der Gewinn bei den Antworten gilt nur im Tarif `paid`, in `free` war Flash-Lite dort schon zuerst. Die Reaktionen werden in jedem Tarif schneller.

**Ergebnis je Art**

| Art | Modell jetzt | Befund |
|---|---|---|
| Menüfragen, Rückfallprompt, POI-Antworten | Flash-Lite | Fakten richtig. Beim POI-Stand fehlte die Entfernung („gleich da“ bei 9 NM), dafür behauptete 3.8 Flash dort eine Sichtung |
| Befinden, falscher Platz, Abwurf, zu frühes Rollen | Flash-Lite | gleichwertig |
| Falscher Start, Wetterwechsel | Flash-Lite | besser: Das alte Modell erzählte bei beiden zuerst oder zusätzlich den ganzen Auftrag |
| Übelkeit, Spucktüte | Flash-Lite | Inhalt richtig, in einem von drei Versuchen „Sie“ statt „du“. Umgestellt wegen der Eile, Ton bitte anhören |
| Zeitsprung | Flash-Lite | nicht eigens geprüft, baugleich zum Wetterwechsel |
| `landing_roll` | Flash-Lite | hier nicht geprüft, Vergleich im M6-Chat |
| **Ladungsschaden (`cargo_distress`)** | **bleibt** | Flash-Lite zu lang, las den Zustand in Prozent vor, übertrieb |
| Boarding, Verabschiedung, Anflug, Bush- und Streckengeschichte | bleibt | wie beschlossen |
| Automatische POI-Kommentare, `private_return_departure` | bleibt | nicht freigegeben, nicht verglichen |

**Aufbau:** Die Wahl steht nur in `tracker-gemini-model-router.js` (`textPurpose`, `REACTION_KINDS`). Eine Art zurückstellen heißt, sie dort aus der Liste zu nehmen. Die Rezepte der Web-App bleiben unverändert.
- Reihenfolge: Flash-Lite, 3 Flash Preview (`minimal`), dann die bisherige Liste. Dritte Stufe ist 3.8 Flash bei Antworten, 3.6 Flash bei Reaktionen.
- Limits: 6 s je Versuch für die ersten beiden, 10 s für die dritte, zusammen höchstens 22 s, danach der Ersatzsatz. Vorher 10 s bzw. 25 s je Versuch ohne Obergrenze.
- Ausgefallene Modelle wandern wie bisher für 6 Stunden nach hinten, gemeinsam mit Maren.
- Log: Antworten weiter `PAX_TEXT`, Reaktionen neu `VOICE_REACTION_TEXT` mit Modell, Status und Dauer.
- Unverändert: OpenAI, KI aus, feste Sätze samt Übersetzung, Füllsätze, vorbereitete Menüantworten, `core=legacy`.

**Tarif:** Er wirkt nur noch auf vorbereitete Menüantworten, die Übersetzung fester Intercom-Sätze, den alten Freiflug-Weg und die Spracherkennung. `paid_lite` unterscheidet sich von `free` nur bei der Erkennung, der Desktop bietet es nicht mehr an. **Vorschlag für das Desktop-Menü (nicht geändert):** „Qualität · 3.8 Flash“ verspricht zu viel. Besser „Standard · durchgehend Flash-Lite“ und „Qualität · gründlichere Erkennung und vorbereitete Antworten“.

**Warteschlange:** Vorbereitungen auf Vorrat (Boarding, Verabschiedung) warten jetzt hinter allem, was gleich gesprochen werden soll. Beim Abruf rückt eine wartende Vorbereitung wieder vor. Laufende Erzeugungen werden nicht unterbrochen.

**Frist vorbereiteter Ansagen (§26.13, Offen 2) behoben**
- Die 10 Minuten zählen ab dem Abruf (`activatedAt`, wird gespeichert). Der Abschied ist nach 9, 11 und 30 Minuten zu hören, auch nach einem Neustart und mit allen gestreamten Teilen.
- Nie abgerufene Vorbereitungen gehen mit dem Missionslauf, spätestens nach 6 Stunden (`VOICE_PLAYBACK_EXPIRED … reason=never_used`), auch beim Laden.
- Normale Ansagen verfallen weiter 10 Minuten nach der Erzeugung. Reihenfolge und das Verwerfen veralteter Vorbereitungen sind gleich geblieben.

**Tests:** Volle Tracker-Suite 2822 Tests, 2820 bestanden, 2 übersprungen, 0 fehlgeschlagen. Neu: `tracker-voice-interactions.test.js` (Modell, Einstellung, Limit und Reserve je Art und Tarif, Gegenprobe für die gleich gebliebenen) und `tracker-voice-prepared-expiry.test.js`. Ein Test in `tracker-voice-service.test.js` lässt jetzt Flash-Lite ausfallen, weil 3.8 Flash nicht mehr zuerst kommt.

**Offen**
1. Ton auf der Vergleichsseite beurteilen, vor allem Spucktüte, POI-Stand und zu frühes Rollen. Feldtest.
2. Nicht geänderte Bremsen, nur Vorschläge: zwei Erzeugungsplätze für alle Ansagen zusammen (ein eigener Platz für Antworten hülfe, wenn zwei Geschichten laufen), feste Wartezeiten vor manchen Ansagen (Anflug 2 s, POI bis 2 s) und der Übersetzungsabruf für feste Sätze in englischen Missionen.
3. Der Prompt zum Ladungsschaden enthält die Prozentzahl, sagt aber nicht, dass sie nicht gesprochen werden soll. Die Menüfrage zur Ladung verbietet Zahlen, dort hielt sich Flash-Lite daran. Er liegt in `passenger-voice.js` und wurde nicht angefasst.

### 26.16 Ergebnis M5: Flugbewertung zählt einen Vorgang einmal (23.12.2026)

**Stand:** ausgeliefert mit Tracker v749 Alpha und Web v2744. Der User hat die Zählung nach dem Vergleich angenommen und die Hochstufung auf „schwer“ dazu freigegeben. Betroffen sind Web und Tracker.

**Regel:** Ein Ereignis endet erst deutlich unter der Grenze. Einstiegsgrenzen, Schweregrenzen und Strafpunkte sind unverändert.

| Messwert | beginnt | endet | Begründung |
|---|---|---|---|
| g-Kraft | ab 1,6 | unter 1,3 | Etwa der Wert einer 40°-Kurve. Eine gehaltene Steilkurve bleibt ein Ereignis |
| Schräglage | ab 34° | unter 25° | Übliche Kurven liegen darunter, Schwanken von Hand um einige Grad bleibt darüber |
| Sinkrate | ab 1.600 ft/min | unter 1.000 ft/min | Normaler Sinkflug |
| Wind | ab 24 kt | unter 19 kt | Mehr als das übliche Schwanken um 2 bis 4 kt |
| Böen über Wind | ab 16 kt | unter 10 kt | Der Tracker meldet Böen ab 5 kt, kleine zählen als ruhig |
| Turbulenz | ab 55 % | unter 40 % | Unter der Stufe „spürbar“ (60 %) mit Abstand |
| Niederschlag | ja | nein | Nur ja oder nein, keine Schwelle möglich |

**Mindestzeit nur beim Wetter:** Dort muss die letzte Überschreitung zusätzlich 60 s her sein. Die Schwelle allein reicht nicht, denn Böen, Turbulenz und Schauer fallen auch mitten im Vorgang auf null. An der Spitze einer Bö ist der Abstand zwischen Bö und Wind sogar null. 60 s galten bei Marens Magen schon vorher. Manöver brauchen keine Mindestzeit.

**Fehlende Messwerte** beginnen und beenden nichts. Bisher galten sie als ruhig, nach einer Lücke zählte derselbe Vorgang noch einmal.

**Hochstufung auf „schwer“:** Überschreitet ein laufendes Ereignis später die Schweregrenze, kommt der Schwere-Anteil genau einmal dazu, bei Fracht auch der fehlende Teil des Ladungsrisikos. Der Endstand ist derselbe, als wäre es von Anfang an schwer gewesen. Bisher zählte „schwer“ nur, wenn schon die erste Messung über der Schweregrenze lag, wer langsam auf 50° einrollte, bekam es nie. Pendeln um 34° oder 45° bleibt ein Ereignis mit höchstens einer Hochstufung.

**Vergleich v748 gegen fertigen Stand:** nachgestellte Flüge von 30 min mit zwei Messungen je Sekunde. „Echt“ sind zwei lokale Aufzeichnungen aus dem Simulator (7 und 10 min, ohne Mission, nur Zahlen ausgewertet). „Fracht“ heißt ohne Passagier, dort kommt je Manöver das Ladungsrisiko dazu. Die Spalte „nur Zählung“ ist der Zwischenstand ohne Hochstufung.

| Flug | An Bord | Ereignisse v748 → fertig | davon schwer | Befinden v748 | nur Zählung | fertig | Bewertung v748 → fertig |
|---|---|---|---|---|---|---|---|
| ruhig | Passagier | 0 → 0 | 0 → 0 | 100 | 100 | 100 | sehr zufrieden, gleich |
| ruhig | Fracht | 0 → 0 | 0 → 0 | 100 | 100 | 100 | sehr zufrieden, gleich |
| ein steiles Manöver (50°) | Passagier | 1 → 1 | 0 → 1 | 91 | 91 | 81 | sehr zufrieden → zufrieden |
| ein steiles Manöver (50°) | Fracht | 1 → 1 | 0 → 1 | 83 | 83 | 65 | zufrieden → etwas angespannt |
| vier getrennte Manöver (50°) | Passagier | 4 → 4 | 0 → 4 | 64 | 64 | 24 | etwas angespannt → ziemlich durchgeschüttelt |
| vier getrennte Manöver (50°) | Fracht | 4 → 4 | 0 → 4 | 32 | 32 | 0 | ziemlich durchgeschüttelt, gleich |
| Schräglage pendelt um 34° (2 min) | Passagier | 63 → 1 | 0 → 0 | 0 | 91 | 91 | ziemlich durchgeschüttelt → sehr zufrieden |
| Schräglage pendelt um 34° (2 min) | Fracht | 63 → 1 | 0 → 0 | 0 | 83 | 83 | ziemlich durchgeschüttelt → zufrieden |
| Schräglage pendelt um 45° (2 min) | Passagier | 1 → 1 | 0 → 1 | 91 | 91 | 81 | sehr zufrieden → zufrieden |
| Schräglage pendelt um 45° (2 min) | Fracht | 1 → 1 | 0 → 1 | 83 | 83 | 65 | zufrieden → etwas angespannt |
| Wind pendelt um 24 kt (10 min) | Passagier | 307 → 1 | 0 → 0 | 0 | 97 | 97 | ziemlich durchgeschüttelt → sehr zufrieden |
| Wind pendelt um 24 kt (10 min) | Fracht | 307 → 1 | 0 → 0 | 0 | 97 | 97 | ziemlich durchgeschüttelt → sehr zufrieden |
| böiger Wind mit Turbulenz (15 min) | Passagier | 121 → 8 | 0 → 1 | 0 | 76 | 71 | ziemlich durchgeschüttelt → etwas angespannt |
| böiger Wind mit Turbulenz (15 min) | Fracht | 121 → 8 | 0 → 1 | 0 | 76 | 71 | ziemlich durchgeschüttelt → etwas angespannt |
| Regenschauer mit kurzen Lücken (5 min) | Passagier | 15 → 1 | 0 → 0 | 55 | 97 | 97 | etwas angespannt → sehr zufrieden |
| Regenschauer mit kurzen Lücken (5 min) | Fracht | 15 → 1 | 0 → 0 | 55 | 97 | 97 | etwas angespannt → sehr zufrieden |
| echt 1 | Passagier | 5 → 4 | 1 → 2 | 45 | 54 | 44 | unzufrieden, gleich |
| echt 1 | Fracht | 5 → 4 | 1 → 2 | 0 | 14 | 0 | ziemlich durchgeschüttelt, gleich |
| echt 2 | Passagier | 4 → 3 | 1 → 1 | 54 | 63 | 63 | unzufrieden → etwas angespannt |
| echt 2 | Fracht | 4 → 3 | 1 → 1 | 14 | 31 | 31 | ziemlich durchgeschüttelt, gleich |

In den echten Aufzeichnungen fiel je ein doppelt gezähltes Abfangen weg (g-Kraft kurz unter 1,6, dann wieder darüber). Im böigen Flug bleiben ein Windereignis und sieben Turbulenzphasen mit mehr als einer Minute Abstand.

**Übelkeit, Höchstwert und höchste Stufe, v748 → fertig**

| Flug | Missionspassagier (mittlere Toleranz) | Maren, Regler 5 | Maren, Regler 10 |
|---|---|---|---|
| ruhig | 0 → 0 | 0 → 0 | 0 → 0 |
| ein steiles Manöver (50°) | 9 → 19 | 9 → 19 | 18 → 38 leicht |
| vier getrennte Manöver (50°) | 18 → 38 leicht | 18 → 38 leicht | 36 leicht → 76 deutlich |
| Schräglage pendelt um 34° | 100 elend → 9 | 9 → 9 | 18 → 18 |
| Schräglage pendelt um 45° | 9 → 19 | 9 → 19 | 18 → 38 leicht |
| Wind pendelt um 24 kt | 100 elend → 3 | 3 → 3 | 6 → 6 |
| böiger Wind mit Turbulenz | 100 elend → 15 | 13 → 15 | 27 → 29 |
| Regenschauer mit kurzen Lücken | 29 → 3 | 0 → 0 | 0 → 0 |
| echt 1 | 51 deutlich → 52 deutlich | 33 leicht → 52 deutlich | 65 deutlich → 100 elend |
| echt 2 | 44 leicht → 35 leicht | 25 → 35 leicht | 51 deutlich → 71 deutlich |

**Wirkung auf die Nutzer der Bewertung**
- **Übelkeit der Missions-Passagiere** (`tracker-pax-nausea-core.js`, Code unverändert) steigt mit denselben Ereignissen. Bei Pendeln wird sie viel schwächer, bei wirklich steilen Manövern stärker als in v748. Dauernde Turbulenz belastet weiter eigens je Minute.
- **Übelkeitsansagen und Spucktüte** hängen an diesem Wert und verschieben sich mit.
- **Marens Magen** (`tracker-companion-stomach.js`) wird durch die Hochstufung empfindlicher als in v748, bei Regler 10 deutlich. Ihr Pendeln war schon vorher abgefangen, sie bekommt also nur die strengere Seite. Die eigene Minute beim Wetter ist entfernt, sonst hätte sie sich mit der neuen auf zwei Minuten addiert. Die 5 s Abstand bei Manövern bleiben: Eine zweite Kurve in dieser Zeit gehört zum gehaltenen Ereignis und stuft es höchstens einmal hoch.
- **Ladungsrisiko** folgt den Ereignissen, ein schweres zählt wie bisher doppelt. **Der Frachtschaden** ändert sich nicht, er rechnet mit den Höchstwerten des Flugschreibers.
- **Abschied, Menüfragen, Gesprächskontext und Logbuch** lesen nur die Summen, ihr Code ist unverändert.

**Alte Läufe:** Der gespeicherte Zustand bekommt zwei Felder dazu, `lastActiveAt` und `severeCounted`. Fehlt das erste, zählt die Minute Ruhe ab dem Fortsetzen. Fehlt das zweite, wird ein schon laufendes Ereignis nicht hochgestuft, denn es kann bereits als schwer gezählt sein. Ab dem nächsten Ereignis gilt alles normal. Schon gezählte Ereignisse bleiben.

**Tests:** `tools/mission-comfort-events.test.cjs` mit 14 Tests. Suite: Tracker 2867 Tests, 2864 bestanden, 2 übersprungen, 1 rot. Hauptordner 271 von 271 bestanden. Rot ist „warning sequence …“ in `tracker-navigation-audio.test.js`, mit derselben Abweichung auch ohne die Änderung. Allein gestartet war der Test achtmal grün.

**Nicht geprüft:** Sim-Flug, echte Missionsflüge mit Wind und Turbulenz (lokal liegen keine), Zusammenspiel im Browser.


### 26.17 Paket M2: Handeln und Erinnern (24.12.2026)

**Stand:** ausgeliefert mit Tracker v751 Alpha (24.12.2026), vom User abgenommen (27.12.2026). Offen ist nur die Meldung beim Überflug im Sim. Gilt für die Missionsantwort v2 mit Gemini, auch für den Fluglehrer im Training: Im nachgestellten Trainingsflug lief eine Frage über diesen Weg, und eine Erinnerung kam während des laufenden Trainings. Übungen steuert er damit nicht, das bleibt Paket T3/T4 im Trainingsplan. Der alte Weg bleibt für OpenAI, ohne Schlüssel, mit KI aus und bis M4 als Rückfall.

**Gemeinsames Modul:** Die Regeln für Vorschlag, Rückfrage und Ja liegen in `tracker-companion-proposals.js`, Maren und der Missionspassagier nutzen dasselbe. Der Vergleich alter gegen neuer Stand über 7000 nachgestellte Züge ergab für Maren keinen Unterschied. Die Erkennung von Flüssen, Straßen und Grenzen liegt ebenso gemeinsam in `tracker-overflight.js`.

**Standby**
- Der Passagier fragt mit festem Satz und Frequenz, in der Missionssprache. Erst ein Ja auf die gehörte Rückfrage stellt die Frequenz, nur im Standby.
- Es gilt höchstens 60 s, nur für dieselbe Mission und nur, wenn der Pilot nach der Rückfrage zu sprechen begann. Ein fremder Beitrag oder ein wiederholter Zug stellt nichts.
- Eine fällige Aufgabe mit Frequenz stellt ebenfalls nur die Rückfrage.
- Fällt das Modell bei offener Rückfrage aus, wiederholt er sie. Fällt es nach dem Stellen aus, sagt ein fester Satz das wahre Ergebnis.

**Aufgaben**
- Feste Werkzeuge statt `aufgabe` mit Ja/Nein-Abruf und Planer, Liste in `docs/Pax Tasks.md`. Der Code baut daraus den Plan, `mission-pax-task-engine.js` bleibt einziger Taktgeber.
- Kein extra Ja, dafür eine kurze Bestätigung mit Auslöser und Inhalt. Die Sätze kommen aus dem Code, deutsch und englisch.
- Neu sind Ort (mit Vorlauf in Minuten oder Meilen) und Überflug von Fluss, Straße und Grenze (ohne Vorlauf, das sagt er dazu). Beides übersteht einen Neustart des Trackers.
- Cockpit-Bedienung und nicht überwachbare Werte sagt er ehrlich ab. Route, Ziel und Missionsbefehle sind keine Werkzeuge.

**Live-Probe:** `tools/mission-intercom-m2-probe.cjs`, 40 Gemini-Abrufe. Erster Durchgang streng gezählt 18 von 25 Sätzen richtig: Bei sieben fehlte der Vorlauf, die Einheit, das Land oder der Funk-Schritt, oder er nahm das Tank- statt des Zeitwerkzeugs. Nach Änderung an Pflichtfeldern, Beschreibungen und einem Werkzeugnamen trafen alle sieben, zum Teil erst im zweiten Anlauf. Die übrigen Sätze sind mit der endgültigen Fassung nicht erneut live gelaufen. Kleine Ausreißer bleiben: Der Inhalt klingt in der Bestätigung manchmal holprig oder doppelt.

**Tests:** Neu ist `tracker-mission-pax-actions.test.js` (jede Aufgabenart, Vorlauf, Standby mit Ja und Nein, fremder Beitrag, wiederholter Zug, Missionswechsel, Neustart, Ausfall, Englisch). Tracker 2966 Tests, 2964 bestanden, 2 übersprungen, 0 rot. Hauptordner 271 von 271. Langer Probeflug 45 von 45. In einem Lauf unter Last blieb `tracker-efb-tile-proxy.test.js` ohne Ergebnis hängen, danach sechsmal grün; die Datei ist unverändert.

**Nicht geprüft:** Sim-Flug, echte Spracherkennung und Wiedergabe über den Desktop, Überflug mit echten Kacheln in einer Mission.

### 26.18 Ergebnis M4: Alter Weg bei Gemini entfernt (27.12.2026)

**Stand:** ausgeliefert mit Tracker v757 Alpha (27.12.2026). Im Sim nicht geflogen.

**Was sich ändert**
- Mit Gemini und Schlüssel gibt es nur noch den Antwortzug v2. Textaktionen, Ja/Nein-Zusatzabruf und Planer sind dort weg.
- `mission-intercom.json` und `GA_MISSION_INTERCOM` mit `legacy` werden ignoriert. Das Log nennt es einmal beim Start: `MISSION_INTERCOM switch=legacy source=… ignored=1`.
- **Reserve ist ein fester Satz ohne weiteren Abruf:** „Entschuldige, da war ich gerade in Gedanken. Was hast du gesagt?“ (`RESERVE_ANSWER`, deutsch und englisch). Er kommt, wenn der Zug scheitert, bevor etwas ausgeführt wurde, und bei offenen Fragen nach einem Tracker-Neustart.
- **Warum kein freier Text:** Zuerst antwortete das Modell mit dem alten Prompt und der Regel, nichts zuzusagen. In der Live-Kontrolle behauptete es bei allen sieben Bitten trotzdem Vollzug oder sagte zu, etwa „Mach ich, ist im Standby!“. Preis des festen Satzes: Auch auf eine Plauderfrage bittet er bei einem Ausfall um Wiederholung.
- Unverändert: Scheitert der Zug nach einer Handlung, sagt ein fester Satz, was getan ist. Eine offene Standby-Rückfrage wird wiederholt.
- Für Gemini wird kein „ich schau kurz nach“-Satz mehr vorbereitet, nur noch „nicht verstanden“. Das spart einen Sprachabruf je neuer Stimme.

**Bestand vor dem Löschen**

| Stelle | Wer brauchte sie | Ergebnis |
| --- | --- | --- |
| Schalter `readMissionIntercomSwitch` | nur Gemini | entfernt, neu `missionIntercomCore` |
| Planer `planPaxTask` (Sprachdienst, `tracker.js`, IPC, Missionsprozess) | nur Gemini auf dem alten Weg, OpenAI bekam immer `planner_unavailable` | entfernt |
| Planer-Prompt, JSON-Schema, Katalog, `capabilities` | nur der Planer | entfernt |
| Parallel laufender Ja/Nein-Abruf `taskProbe` im Sprachdienst | nur Gemini | entfernt |
| `detectPaxTaskGemini`, `DETECT_SCHEMA` | alter Freiflug-Kern (`checkMemoryIntent`) | bleibt |
| Aktionsregeln im Prompt (ZUERST ENTSCHEIDEN), `[AKTION: …]`, stumme Entscheidung, Füllsatz | OpenAI. Ohne Schlüssel stehen sie nur im gespeicherten Auftrag | bleibt für OpenAI, mit Gemini gesperrt |
| Folgeantworten der Mission nach `look_outside` und `check_*` | OpenAI | bleibt für OpenAI |
| `paxTasks.decide()` | OpenAI | bleibt, bittet um Wiederholung wie bisher |
| `remember` und `watch_airspace` in der Mission | v2 und OpenAI | bleibt |
| Aufgaben-Engine, Speicher, fällige Meldungen | v2 und gespeicherte Läufe | bleibt |
| Freier Prompt ohne Aktionen | v2 (Grundlage des Systemtexts), OpenAI, Reaktion auf Beleidigungen | bleibt |
| Menüknöpfe mit vorbereiteten Antworten | alle Wege, eigener Pfad | unberührt |
| Fluglehrer im Training | nur v2 | unberührt, Reserve wie oben |
| Web-App | nutzt weder Textaktionen noch Planer | unberührt |

**Liste für das Paket „OpenAI entfernen“** (erledigt, §26.19)
- `mission-pax-intent-core.js`: `PAX_ACTIONS`, `PAX_LOOKUPS`, Aktionsblock in `renderFreeQuestion`, `PAX_LOOKUP_FILLERS`. `splitPaxActions` nutzen v2 und der alte Freiflug-Kern noch, um Steuerzeilen zu entfernen.
- `tracker-voice-service.js`: erlaubte Aktionen, `decisionOnly`, `fillerAudio`.
- `tracker-mission-boarding-voice.js`: Weitergabe von `paxActions` und Behandlung stummer Entscheidungen.
- `tracker-mission-execution-adapter.js`: `paxActions`, `taskProbe`, `paxTextReady`, `answerLookOutside`, `answerLookup`, Kartenumgebung im Missionsprozess.
- `tracker-pax-tasks-runtime.js`: `decide()` und das direkte Stellen in `runTools` ohne Rückfrage (heute nur noch bei gespeicherten Aufgaben ohne Gemini).
- `mission-pax-task-prompts.js`: `detectPrompt`.
- Vorher klären: Ohne Schlüssel stehen Aktionen und `taskProbe` weiter im Auftrag. Gesprochen wird dort nur der feste Satz.

**Prüfung**
- `tools/mission-intercom-compare.cjs` spielt 14 Fragen und 8 Menüknöpfe durch, für OpenAI (deutsch, englisch, KI aus), Gemini und OpenAI ohne Schlüssel, v2 und v2 mit KI aus. Prompts, Effekte, Verlauf und gespeicherte Aufgaben sind vor und nach dem Umbau gleich. Einziger Unterschied: Die Logzeile `PAX_TASK plan ok=0 error=planner_unavailable` hat kein `ms` mehr.
- Neue Tests: Ausfall vor und nach einer Handlung, Reserve bei fünf Bitten, englische Mission, offener Auftrag und gespeicherte Aufgaben aus älteren Versionen, Schalter-Datei, Übung läuft beim Ausfall weiter, `reply` in der Funkpause.
- Tracker 3027 Tests: 3025 bestanden, 2 übersprungen, 0 rot. Übriger Teil: 1403 bestanden, 17 rot, 1 übersprungen. Die 17 sind Test für Test dieselben wie auf dem Ausgangsstand (`96a01aa7f`). Nach dem Testlauf fielen noch die unbenutzte Funktion `capabilities` und Kommentare weg, die betroffenen Tests liefen danach erneut grün. Langer Probeflug mit `--lang`: 45 von 45.
- Live: 12 von 20 freigegebenen Gemini-Abrufen (`tools/mission-intercom-m4-probe.cjs`). 9 zeigten, dass eine freie Reserve nicht ehrlich bleibt. 3 über den Antwortzug waren richtig: Notiz angelegt, Erinnerung angelegt, normale Antwort. Der feste Reservesatz braucht keinen Abruf.

**Nicht geprüft:** Sim-Flug, echte Spracherkennung und Wiedergabe, ein echter Ausfall von Gemini im Flug, OpenAI mit echtem Schlüssel.

### 26.19 Ergebnis: OpenAI entfernt (27.12.2026)

**Stand:** ausgeliefert mit Tracker v758 Alpha, Desktop 1.7.28 und Web v2763 (27.12.2026). Im Sim nicht geflogen. Betrifft Tracker, Desktop-App und Web-App. Das EFB bekommt nur neu erzeugte Kopien von `styles.css` und Übersetzungen.

**Was sich ändert**
- Gemini ist der einzige Anbieter. Die Anbieterwahl entfällt überall.
- Wer OpenAI eingestellt hatte, läuft wie ohne Schlüssel und sieht einen Hinweis auf Gemini (deutsch und englisch): Web-Einstellungen, Schlüssel-Dialog beim Start, Einrichtung, Desktop-Übersicht und Seite „KI-Schlüssel“, eine Zeile im Tracker-Log.
- Der gespeicherte OpenAI-Schlüssel bleibt liegen, wird nie benutzt und geht nie an Google. Web: `ga_openai_key` bleibt liegen, bis der Pilot im Hinweis „OpenAI-Schlüssel löschen“ drückt. Desktop: bleibt verschlüsselt, bis der Pilot „Entfernen“ drückt oder einen Gemini-Schlüssel speichert.
- Liegt im Browser neben der alten OpenAI-Wahl schon ein Gemini-Schlüssel, wird er erst nach einem Klick benutzt („Gespeicherten Gemini-Schlüssel verwenden“). So entstehen keine unerwarteten Kosten.

**Bestand**

| Stelle | Ergebnis | Warum |
| --- | --- | --- |
| Text, Stimme und Spracherkennung über OpenAI im Tracker (`tracker-voice-service.js`) | weg | nur OpenAI |
| Textaktionen im Missions-Prompt, `[AKTION: …]`, stumme Entscheidung, `taskProbe`, Füllsätze zum Nachschauen, Folgeantworten | weg | nur OpenAI. Ohne Schlüssel standen sie bloß im Auftrag und wurden nie gesendet |
| `paxTasks.decide()`, `detectPrompt` | weg | nur OpenAI |
| Missionserzeugung und Browser-Stimmen über OpenAI (`app.js`, `passenger-voice.js`, Charter- und Vereinsfenster) | weg | nur OpenAI |
| Anbieterwahl in Web, Desktop, Einrichtung, Anleitungen | weg | nur noch ein Anbieter |
| `splitPaxActions` | bleibt | entfernt Steuerzeilen auch bei v2 und im alten Freiflug-Kern |
| `detectPaxTaskGemini`, `DETECT_SCHEMA`, `checkMemoryIntent` | bleibt | alter Freiflug-Kern |
| direktes Stellen in `runTools`, `planner_failed` | bleibt | gespeicherte Aufgaben ohne Gemini |
| `surroundings.update`, `GROUND_SPOT` ohne Schlüssel | bleibt | Verhalten ohne Schlüssel soll gleich bleiben |
| `textModels.openai` in alten Aufträgen | wird durchgereicht, nie abgefragt | zählt zum Fingerabdruck offener Sprachaufträge |
| `voices.openai` in Begleiter-Profilen, `openaiVoice` in alten Rückflügen | bleibt lesbar | Pflichtfeld für ältere Tracker und gespeicherte Daten |
| Anzeige `_source „OpenAI …“`, `openaiTextCalls` | bleibt | alte Missionen im Flugbuch und im Bericht |
| gespeicherte Sätze „nicht verstanden“ | bleibt | alle Wege |

**Prüfung**
- Web: `tools/web-ai-compare.mjs` lässt alte und neue App in Chrome mit nachgestellter KI laufen (fester Zufall, feste Uhr, kein Netz). Je acht Missionen, dazu Fehlerfälle und Stimme. Gemini Auto, Sparsam, Qualität, Englisch und ohne Anbieterfeld, ohne Schlüssel, KI aus: 0 Unterschiede bei Anfragen und Missionen. Mit alter OpenAI-Wahl geht keine Anfrage an OpenAI, die gespeicherten Schlüssel bleiben unverändert.
- Missions-Intercom: `tools/mission-intercom-compare.cjs` für v2 und v2 mit KI aus gleich. Ohne Schlüssel fehlen nur `paxActions`, `taskProbe` und der Aktionsblock im gespeicherten, nie gesendeten Auftrag.
- Zusammenspiel mit v666 und v757: Aufträge neuer und alter Web-App werden in beide Richtungen angenommen, der Fingerabdruck gespeicherter Aufträge bleibt gleich.
- Tracker 3003 Tests: 3000 bestanden, 2 übersprungen, 1 Wackler (`tracker-voice-stream`, `ENOTEMPTY` beim Aufräumen, tritt auch auf dem Ausgangsstand auf). Übriger Teil: 1909 Tests, keine neuen Fehler gegenüber `af6c546bb`. Rot sind dort weiter alte Fehler, fehlende Pakete und ein Hangar-Test, der nur unter Last umfiel. Probeflug mit `--lang`: 45 von 45.
- Einrichtungstest der Web-App (`tools/web-onboarding-selftest.mjs`) grün. Er fand einen Folgefehler des Umbaus beim Speichern des Schlüssels als Textdatei, behoben. Danach alle geänderten Dateien auf verwaiste Namen und IDs geprüft.
- Angesehen: Web-Einstellungen (zwei Designs, deutsch und englisch), Schlüssel-Dialog, Einrichtung, Anleitungsseiten, Desktop-Vorschau (`UI_PREVIEW_SCENARIO=openai`).

**Nicht geprüft:** Sim-Flug, echte Gemini-Abrufe, die gebaute Desktop-App unter Windows mit echtem verschlüsseltem OpenAI-Schlüssel.

**Löschknopf im Web (User-Entscheidung 27.12.2026):**
- „OpenAI-Schlüssel löschen“ steht in den Einstellungen und im Schlüssel-Dialog, nur solange `ga_openai_key` vorhanden ist. Danach folgt eine kurze Bestätigung. Weist der Browser das Löschen ab, bleibt der Knopf stehen und die Bestätigung aus.
- Gelöscht werden nur `ga_openai_key` und sein Prüfstatus `ga_openai_key_validation`. Gemini-Schlüssel und Anbieterwahl bleiben unverändert.
- Der Knopf bleibt in den Einstellungen auch nach dem Wechsel zu Gemini erreichbar, solange der alte Schlüssel noch da ist.
- Kein Weg bringt den Schlüssel zurück: Cloud-Sync, Profil und Fehlerbericht enthielten ihn nie, und die neue App schreibt ihn nirgends. Nur ein noch offener Tab mit alter App-Version kann ihn wieder speichern, wenn man dort das OpenAI-Feld bearbeitet. Ein Eintrag im Passwortmanager des Browsers bleibt bestehen.
- Hilfe zum Audio-Menü berichtigt: Auto spricht mit Gemini 3.8 Flash TTS, dann 3.1, dann 2.5. Fast Mode startet 3.1 zusätzlich, wenn 3.8 nach etwa 3 Sekunden fehlt. Die englische Fassung dieser Hilfe fehlte ganz und ist ergänzt.
- Im Desktop reicht „Entfernen“.

## 27. Stand und nächste Schritte (27.12.2026)

Live: Tracker v756 Alpha, Desktop 1.7.27, Web v2760, Stable-Tracker v666. M4 (§26.18) ist fertig und wartet auf das nächste Tracker-Release.

### 27.1 Reihenfolge

1. **Feldtest ab v738 auswerten.** Der User arbeitet die Punkte im Feldtest-Plan nach und nach ab. M2 ist abgenommen (27.12.2026), offen ist dort nur die Meldung beim Überflug im Sim. Danach Logs prüfen und kleine Funde aus §27.3 beheben.
2. **M4 ist fertig (27.12.2026, §26.18):** mit nächstem Tracker-Release ausliefern, danach Feldtest.
   **OpenAI entfernen: fertig (27.12.2026, §26.19)**, wartet auf Prüfung, Übernahme und Release.
3. **Beziehung entwickelt sich (§25):** erst planen, setzt den Feldtest von Magen, Flugangst und Landung voraus.
4. **Später:** Bordbibliothek (§24), Restflugzeit und Tankunterschied als Auslöser (§23.15), Etappe 8 (§7), englische Freiflug-Begleitung, Stable-Freigabe.

Das Gespräch mit dem Fluglehrer (`docs/Training Fluglehrer Plan.md`, T3/T4) plant ein eigener Chat. Es nutzt dieselben Dateien wie M4 (`tracker-mission-pax-turn.js`). T5 deshalb erst beginnen, wenn M4 übernommen ist.

### 27.2 Entscheidungen des Users

- Rückfrage und kurzes Ja bleiben. Beim Missionspassagier gilt das für Standby, einfache Erinnerungen und die Verkehrsausschau bestätigt er nur kurz (24.12.2026).
- Der Schutz gegen mehrfach gezählte Auslöser gilt für Missionen und Freiflug-Passagier.
- Der Banner mit Folgemissionen bleibt im Hauptmenü. Unerwünscht war nur der Briefing-Banner auf der EFB-Karte.
- OpenAI wird derzeit nicht verfolgt und kommt überall raus, auch in der Web-App, als eigenes Paket zusammen mit M4 (24.12.2026). Das ersetzt „Alter Weg dauerhaft für OpenAI“ in §26.4.
- Messwerte im Freiflug werden so fein mitgeschrieben wie bei Missionen (24.12.2026): `tracker-free-flight-raw-log.js`, nur lokal, höchstens 20 Flüge. Ausgeliefert mit Tracker v752 Alpha, im Sim noch nicht geprüft.
- Spracherkennung: im Flug noch nicht sicher bestätigt, bei jeder Auswertung mitprüfen.
- **Vorgeschlagen, nicht entschieden:** Testerseite (`testboard.html`) auf den heutigen Funktionsstand bringen, Tonurteil zu M7 (§26.15).

### 27.3 Bekannte Fehler, die sonst nirgends stehen

- „Ja“ in Marens eigene Ansage hinein kann verloren gehen.
- Zurückgehaltene Aufnahmen haben keinen Text in der `-erkannt.txt`.
- Funk, den nur der Sim abspielt, erkennt der Tracker nicht. Sofortantworten nach dem Funken gibt es nur bei Maren, nicht beim Missionspassagier.
- Zweimal exakt dieselbe Aufsetzrate hintereinander: Der zweite Landungskommentar bleibt aus.
- Flächen für Landschaftswechsel fehlen auf der Alb und in der Ostschweiz. Beim Einflug nach Deutschland fehlt oft der Landesname.
- Die Mission nennt bei „starker Wind“ schon eine einzelne Böe.
- Reine Frachtflüge zahlen schwere Manöver doppelt. Das Befinden erholt sich im Flug nie.
- Die Flugbewertung kann eine kurze G-Spitze beim Aufsetzen verpassen.
- Der Rückflug-Rückblick schlug einmal fehl und brauchte einmal gut 15 s.
- `mission-pax-query-core.js` ist von seiner Quelle abgewichen: `tools/generate-mission-pax-query-core.mjs` nicht schreibend laufen lassen, bevor das geklärt ist.
- Jede Logzeile des Trackers baut die Oberfläche der Desktop-App neu auf.
- EFB: Wolkenstil springt nach einem Sim-Neustart auf Classic, Ursache offen (`docs/Technische Befunde.md`). Beim Start erscheint ein TypeError.

Weitere offene Punkte stehen je Paket unter „Offen“ in §23.12 bis §23.17 und §26.11 bis §26.17.
