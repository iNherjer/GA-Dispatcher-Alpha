# Fluglehrer im Dialog: Umbau der Trainingsmissionen

Plan vom 23.12.2026, Stand Tracker v749 (`6d506af0d`), am selben Tag nach User-Entscheidung erweitert: Stand jederzeit erfragen, Noten, Aufzeichnung, nur noch POI-Training, Landung. Noch nichts umgesetzt. Grundlage sind die Prüfung der Trainingsmissionen am selben Tag (Code, Tests, nachgestellte Flüge, Banner im Browser, kein Sim-Flug) und die Messungen im [Umbauplan §26](Freiflug-Passagier%20Umbauplan.md).

## 1. Ziel

Der Pilot spricht mit seinem Fluglehrer, statt eine Liste abzuarbeiten. Er kann fragen, was dran ist, eine Übung wählen, starten, abbrechen, wiederholen und das Training beenden. Nach jedem Versuch hört er, was gut war und woran es lag. Ob eine Übung bestanden ist, misst weiter der Tracker.

So soll es klingen (Zielbild, keine Vorlage für den Prompt):

> **Pilot:** So, ich bin bereit. Was soll ich machen?
> **Lehrer:** Wir fangen mit einer Steilkurve an, voller Kreis mit 30 Grad Schräglage. Halte dabei deine Höhe. Wollen wir?
> **Pilot:** Ja, los.
> **Lehrer:** Halt sie kurz ruhig. … Kurs 270, 4000 Fuß, die merke ich mir. Du kannst einleiten.
> *(Kurve)* **Lehrer:** Ausleiten.
> **Lehrer:** Kreis sauber geschlossen. In der zweiten Hälfte bist du 120 Fuß gesunken. Nochmal, oder weiter?

## 2. Bringt es etwas, und geht es?

**Ja, wenn zuerst die Messung stimmt.** Ein gesprächiger Lehrer auf der heutigen Erkennung würde Fehler erklären, die der Pilot nicht gemacht hat.

**Technisch ist es machbar.** Das meiste ist vorhanden:

| Baustein | Stand |
|---|---|
| Gespräch mit Werkzeugen | `tracker-mission-pax-turn.js`, seit v745 Standard bei Gemini |
| Tempo | Text im Median 0,6 s, mit Werkzeug 1,0 s, erster Ton danach rund 1 s (Umbauplan §26.10, §26.13; Werkzeugdaten waren Attrappen) |
| Starten, Abbrechen, Zusatzübung | Befehle `training_ready`, `training_abort`, `training_extra` mit Prüfung im Missionsprozess |
| Befehl aus dem Hauptprozess | `submitTrustedIntent`, nutzt die Sprechtaste schon |
| Rückfrage und Ja | bei Maren im Einsatz (Umbauplan §23.5, §23.12) |
| Grund eines Fehlversuchs | wird gemessen (`reason`, größte Höhen- und Kursabweichung), aber nicht ausgesprochen |

**Was fehlt**
- Übung auswählen oder tauschen, Training ganz beenden.
- Werkzeuge für den Übungsstand.
- Aufzeichnung und abgestufte Bewertung der Übungen.

## 3. Aufgabenteilung

| Wer | Macht | Macht nie |
|---|---|---|
| **Messung** (`mission-training-procedure.js`) | Werte festhalten, aufzeichnen, Phasen erkennen, Note und Gründe festlegen | reden |
| **Lehrer** (KI) | erklären, vorschlagen, Fragen beantworten, Befehle auslösen, auswerten | Noten vergeben, Zahlen schätzen |
| **Sofortansagen** (gespeicherter Ton) | „Ausleiten“, „Nase runter“, Startfreigabe | auf eine KI warten |
| **Banner** | zeigen, was gerade zählt; Knöpfe als zweiter Weg | alles auf einmal zeigen |

Sofortansagen brauchen eigenen Ton: Bei 30° Schräglage und 100 kt dreht das Flugzeug rechnerisch rund 6° je Sekunde, bei 45° rund 11°. Zwei Sekunden KI-Wartezeit wären bis zu 22° zu spät. Heute werden auch diese kurzen Sätze erst im Flug erzeugt.

## 4. Werkzeuge des Lehrers

**Lesen**
- `uebung_ansehen`: aktuelle Übung, Schritt, Soll und Ist, Restzeit, bisherige Note je Kriterium, Tendenz der letzten Sekunden, was zum Start fehlt, welche Übungen offen sind. Beantwortet „Passt das so?“ und „Was muss ich machen?“ jederzeit, auch mitten in der Übung.
- `versuche_ansehen`: alle Versuche mit Note, Grund, Abweichung und Stelle (§7a).
- Dazu die vorhandenen Werkzeuge für Position, Wetter, Tank, Funk, Plätze, Verkehr und Ausblick.

**Handeln**

| Werkzeug | Wirkung | Absicherung |
|---|---|---|
| `uebung_waehlen` | bereitet eine Übung aus dem Missionsplan vor, auch Tausch, Wiederholung oder Zusatzübung | sofort, solange keine Übung läuft |
| `uebung_starten` | schaltet den Start scharf (§5) | nur für die Übung, die der Lehrer hörbar angeboten hat; sonst fragt er nach |
| `uebung_abbrechen` | beendet den laufenden Versuch, Übung bleibt offen | sofort, nur während einer Übung |
| `training_beenden` | beendet das Training, Rückflug oder Weiterflug frei | immer mit Rückfrage und Ja |

- „Nochmal von vorn“ ist Abbrechen, Wählen und ein neues Angebot in einem Zug.
- Jeder Befehl läuft über den vorhandenen Befehlsweg. Der Missionsprozess prüft wie beim Knopf und kann ablehnen. Der Lehrer nennt dann den echten Grund.
- Das entspricht der Regel in `AGENTS.md`: Nicht der Wortlaut löst aus, sondern ein Beitrag, der zum offenen Vorgang passt. Ein Ja zählt nur, wenn das Angebot vor dem Sprechen zu hören war.
- **Ausnahme von Umbauplan §26.4:** Dort gilt „Missionsbefehle nie als Werkzeug“. Das wird nur für Training geöffnet. SAR, Brandwache, Laden und Missionsende bleiben gesperrt.

## 5. Start und gemerkte Werte

Heute zählt der Wert im Moment des Knopfdrucks. Bei Sprache vergehen bis dahin einige Sekunden.

1. **Angeboten:** Der Lehrer nennt Übung und Ziel.
2. **Scharf:** Der Pilot sagt Ja. Der Tracker wartet bis zu 60 s auf drei ruhige Sekunden. Fehlt etwas, sagt der Lehrer genau das („noch 200 Fuß höher“).
3. **Festgelegt:** Kurs und Höhe werden gespeichert, Höhe auf 50 ft und Kurs auf 5° gerundet. Die Ansage mit den Werten setzt der Code zusammen, nicht die KI.
4. **Läuft:** Die Messung beginnt nach dem Ende dieser Ansage.

Gespeichert werden Kurs, Höhe, Geschwindigkeit, Drehrichtung und alle Versuche mit Werten. Sie überstehen einen Tracker-Neustart und stehen dem Lehrer im ganzen Flug zur Verfügung.

Es gelten die Werte, die der Pilot abliest: Kurs missweisend, Höhe nach Höhenmesser. Heute rechnet das Training mit rechtweisendem Kurs und wahrer Höhe. Der Sicherheitsabstand zum Boden bleibt über Grund.

## 6. Wann der Lehrer spricht

| Anlass | Weg |
|---|---|
| Übung wird möglich, Versuch vorbei, Training fertig | KI mit den gemessenen Fakten, fester Satz als Reserve |
| Abweichung | kurzer Hinweis mit Richtung, Takt wie heute im Programm |
| Abweichung zu lange | Lehrer empfiehlt, den Versuch abzubrechen und neu anzusetzen |
| Ausleiten, Abfangen, Startfreigabe | Sofortansage |
| Pilot fragt | Antwort, während einer Übung höchstens ein kurzer Satz |

- Vorrang: Warnungen, Sofortansagen, Ergebnis, Antwort, Hinweis. Eine Sofortansage beendet eine laufende Lehrerantwort, sonst käme „Ausleiten“ erst danach.
- Veraltete Sätze entfallen, wenn der Schritt vorbei ist. Das gibt es schon (`trainingScope`).
- Die KI bekommt fertige Werte in Sprechform und den Grund als Tatsache. Der Prompt beschreibt Rolle und Lage, ohne Beispielsätze.
- Alle Trainingssätze kommen vom selben Lehrer mit derselben Stimme. Freie Antworten und Trainingsansagen nehmen den Sprecher heute aus verschiedenen Feldern, das wird vereinheitlicht.

## 7. Messung, die im echten Flug funktioniert

Die heutigen Toleranzen werden zur Grenze für „gut“ (§7a). Geändert werden außerdem die Stellen, an denen sauberes Fliegen heute scheitert:

| Heute (nachgestellt) | Künftig |
|---|---|
| Halbkreis 7 bis 13° zu früh ausgeleitet: Übung hängt, nach rund 30 s Wiederholung | Ausleiten zählt ab 10° vor dem Zielkurs, bei mehr folgt sofort das Ergebnis mit Grund |
| Strömungsabriss: langsamer Fahrtabbau läuft nach 60 s ab | Zeit läuft nur, wenn die Fahrt nicht mehr sinkt |
| Strömungsabriss: +120 ft führt nach 3 s zur Wiederholung, ohne Hinweis | erst Hinweis, dann Frist |
| Ein Messwert mit +11 kt löscht 54 s Halten | die Haltezeit läuft weiter, Abweichungen gehen in die Note ein |
| Steigen mit 78 kt nach Start mit 100 kt: Wiederholung | im Steigen und Sinken zählt die Geschwindigkeit nicht |
| Mindesthöhe um 5 ft unterschritten: sofort Abbruch | Hinweis, Abbruch ab 100 ft darunter oder nach 10 s |
| Abweichung bricht den Versuch ab, immer mit demselben Satz | Versuch läuft weiter, Lehrer empfiehlt bei Bedarf den Abbruch und nennt den Grund |

Beim Strömungsabriss bleibt die Sicherheitshöhe streng: Der Abstand von 100 ft gilt dort nicht.

## 7a. Aufzeichnung und Noten

**Aufzeichnung.** Jeder Versuch wird vollständig mitgeschrieben, zwei Werte je Sekunde: Zeit, Position, Kurs, Höhe, Schräglage, Längsneigung, Fahrt, Steigrate, G, Anstellwinkel, Überziehwarnung, Wind und Turbulenz. Der gespeicherte Missionsstand enthält nur den fertigen Bericht, damit er klein bleibt. Der Rohverlauf liegt in einer eigenen Datei im Tracker-Ordner. Bricht der Tracker mitten im Versuch ab, wird der Versuch neu geflogen.

**Auswertung im Code.** Je Kriterium Note, größte Abweichung, Richtung, Dauer und Stelle. Stellen heißen so, wie ein Lehrer sie nennt: erste oder zweite Hälfte, beim Einleiten, beim Ausleiten, im Steigen.

| Übung | Kriterien |
|---|---|
| Vollkreis, Halbkreis | Höhe, Schräglage, Ausleitkurs, G |
| Höhenwechsel | Höhe halten, Kurs, Zielhöhe treffen, Fahrt im Halten |
| Strömungsabriss | Höhe und Kurs davor, Schräglage, Höhenverlust, saubere Erholung |

**Noten** (Startvorschlag, wird an nachgestellten Flügen und im Sim eingestellt)

| Note | Abweichung | Zählt als geflogen |
|---|---|---|
| gut | in der heutigen Toleranz, kurze Ausreißer erlaubt | ja |
| durchschnittlich | bis zum Doppelten | ja |
| schlecht | bis zum Dreifachen | ja, der Lehrer bietet eine Wiederholung an |
| ungültig | darüber für mehrere Sekunden, Übung nicht zu Ende geflogen oder Sicherheitsgrenze verletzt | nein |

- Ausnahme Kurven: Schräglage und Ausleitkurs sind strenger, 10°, 15° und 20° (User 23.12.2026).
- Die Gesamtnote folgt dem schlechtesten Hauptkriterium, ein Nebenkriterium zieht höchstens eine Stufe ab.
- Der beste Versuch je Übung zählt. Bei Turbulenz nennt der Lehrer sie als Umstand, die Note bleibt.
- Ab „ungültig“ empfiehlt der Lehrer den Abbruch. Fliegt der Pilot weiter, endet der Versuch am Ende des Manövers.

**Worte der KI.** Beispiel für das Ziel: „Der Vollkreis war in Ordnung, die Schräglage auch. In der zweiten Hälfte bist du aber deutlich gesunken.“ Ob die KI selbst auswerten kann, zeigt ein Vergleich mit Versuchen, deren Fehler bekannt sind:

| Variante | Die KI bekommt |
|---|---|
| A | nur den Bericht des Codes |
| B | nur den verdichteten Verlauf |
| C | beides |

Gezählt werden falsche Aussagen, übersehene Hauptfehler und Dauer. Die Note kommt in jedem Fall aus dem Code, damit derselbe Flug immer dieselbe Note bekommt. Ausgangslage ist A. B oder C kommt nur, wenn die Auswertung nachweislich besser und ohne erfundene Fehler ist.

## 7b. Ablauf: nur noch POI-Training

- **Flugplatz-Training entfällt.** Neue Missionen dieser Art werden nicht mehr erzeugt. Schon erzeugte bleiben fliegbar, der Code dafür wird später entfernt.
- **Übungen auf dem Hinflug** sind möglich, sobald Abstand und Höhe passen.
- **Noch nichts geflogen:** Am Übungsgebiet meldet sich der Lehrer und will dort beginnen. Wurde schon geübt, fragt er nur nach dem Rest.
- **Geplant sind zwei Übungen, Pflicht ist keine.** Bricht der Pilot ab oder übt gar nicht, gilt der Auftrag trotzdem als erledigt. Die Nachbesprechung nennt nur, was geflogen wurde. Heute hängt der Abschluss an den zwei Übungen (`requiredCount`), das wird gelöst.
- **Schon geübt oder keine Lust mehr:** Der Rückflug geht ohne Gebiet. Heute hängen Landevorbereitung und Flugauswertung am Einflug ins Gebiet (`zoneStartDone` in `mission-training-flight-core.js`) und fielen dann aus. Das wird getrennt.
- **Wiederholen ohne Grenze:** Jede geflogene Übung lässt sich beliebig oft neu fliegen, auch eine gute und auch nach den zwei geplanten. Der beste Versuch zählt, eine Wiederholung kann die Note also nie verschlechtern. T2 baut Befehl und Knopf, T4 den Weg über das Gespräch, T5 den Vergleich mit dem vorigen Versuch.
- **Landung:** Bewertet wie bei Maren mit Aufsetzhärte, Hüpfern und Ablage von der Bahnmitte (`tracker-landing-touch.js`, in Missionen schon vorhanden). Der Lehrer urteilt sachlich, nimmt die Landung in die Nachbesprechung auf und beantwortet Fragen dazu mit Werten.

## 7c. Lehrer mit eigenem Antrieb (User 23.12.2026)

**Übungen vorschlagen.** Er plant zwei Übungen ein und begründet sie kurz aus den letzten Ergebnissen, etwa schwache Höhe im Vollkreis. Er kann auch fragen, ob der Pilot etwas Bestimmtes üben möchte, und nennt zwei bis drei Vorschläge. Die Auswahl aus den Ergebnissen trifft der Code, ohne Vorgeschichte gilt der Missionsplan. Dafür merkt sich der Tracker je Übungsart die letzten Noten und die Hauptschwäche. Vorschlagen darf er nur Übungen, die das Programm messen kann.

**Vergleich.** Nach einer Wiederholung sagt er, was besser oder schlechter wurde.

**Früh eingreifen.** Der Code erkennt aus den letzten Sekunden, dass ein Wert auf seine Grenze zuläuft, und meldet es, bevor sie erreicht ist:

| Tendenz | Etwa |
|---|---|
| Höhe | „Du beginnst zu sinken.“ |
| Schräglage nimmt zu oder ab | „Die Schräglage wird steiler.“ |
| Fahrt fällt oder steigt | „Du wirst langsamer.“ |
| Kurs wandert beim Halten | „Du driftest nach links.“ |
| G nimmt zu | „Nicht so stark ziehen.“ |
| Ausleiten steht bevor | „Gleich ausleiten.“ |

- Gespeichertes Audio, weil ein KI-Satz zu spät käme. Mehrere Fassungen je Hinweis, damit es nicht eintönig klingt.
- Ein Hinweis je Tendenz, der nächste erst, wenn sie zurückging oder deutlich schlimmer wird. Böen lösen nichts aus. Korrigiert der Pilot schon, schweigt er.

**Ganzer Flug.** Er bewertet auch Anflug und Landung: Fahrt, Sinkrate und Richtung im Endteil, dann Aufsetzen, Hüpfer und Bahnmitte. Die vorhandene Flugbewertung (`mission-flight-recorder-core.js`) bleibt die Grundlage, keine zweite daneben.

**Erinnerungen.** Er denkt von sich aus an typische Dinge, zuerst an Vergaservereisung.
- Der Code meldet nur die Wetterlage als Anlass: Temperatur im Sim ist da. Feuchte oder Taupunkt fehlt als Messwert, dafür kommt die nächste METAR-Meldung in Frage, dazu Wolken und Niederschlag.
- Besonders passend vor längerem Sinkflug oder wenig Leistung. Höchstens einmal je Flug, nie mitten in einer Übung.
- Nur bei Flugzeugen mit Vergaser. Ob MSFS das und die Stellung der Vergaservorwärmung sicher liefert, ist zu prüfen. Ist es unbekannt, fragt er, ob das Flugzeug eine hat.

## 7d. Fachwissen

Das Quiz verlinkt auf das FAA-Handbuch PHAK, das Airplane Flying Handbook und Teile des AIM. Die Texte selbst liegen nicht im Projekt, nur Quellenangaben (`data/ppl-quiz-catalog.json`).

- **Quelle:** PHAK und AFH vollständig, AIM nach Bedarf. Einmal aufbereitet nach Kapitel und Thema, mit Seitenangabe, und mit dem Tracker ausgeliefert. Vor der Aufnahme werden Nutzungsrechte und fremde Bilder geprüft, gebraucht wird nur Text.
- **Geladen am 23.12.2026** von faa.gov nach `analysis/faa-handbooks/` (PHAK FAA-H-8083-25C, 77,6 MB; AFH Gesamtausgabe, 273,2 MB). Nur lokal, nie committen.
- **Zugriff:** Lesewerkzeug `fachwissen_nachschlagen`. Das Modell wählt aus einem Inhaltsverzeichnis und bekommt nur diesen Abschnitt, nicht das ganze Buch. Fragen dazu gehen im ganzen Flug.
- **Quiz:** Die eigenen Fragen samt Erklärungen sind deutsch und nach Themen geordnet und können als zweite Quelle dienen. Ihre unabhängige Fachprüfung steht laut Katalog noch aus, und die amtlichen Funkfragen (BZF) bleiben wegen ihrer Lizenz außen vor.
- **Grenzen:** Die FAA gilt für die USA. Bei Luftrecht, Funk und Lufträumen in Europa sagt er das dazu. Geschwindigkeiten und Verfahren des Flugzeugs stehen im Flughandbuch, er schätzt sie nicht. Das passt später zur Bordbibliothek (`docs/Freiflug-Passagier Umbauplan.md` §24).
- **Probe vor dem Bau:** 20 typische Fragen, richtig beantwortet, richtige Stelle, Dauer.

## 7e. Noch offen

1. **Bild nach dem Flug:** Verlauf von Höhe und Schräglage mit Toleranzband und Spur auf der Karte.
2. **Prüfungsmodus:** Der Lehrer hilft nicht, sondern bewertet am Ende.
3. **Neue Übungen:** Langsamflug, Kreis um einen Punkt am Boden, Durchstarten, Ziellandung.

## 8. Banner

- Oben ein großer Schritt: was zu tun ist, Soll, Ist, Restzeit. Beispiel: „Höhe halten · 4000 ft · jetzt 3940 · noch 22 s“.
- Darunter klein „Übung 1 von 2“, Rest zum Aufklappen.
- Rechts und links als Wort, nicht als „-30°“.
- Knöpfe: Starten, Abbrechen, Andere Übung, Training beenden. Sie bleiben beim Aktualisieren stehen. Heute geht ein Teil der Klicks verloren, weil das Banner sie jedes Mal neu baut.
- Zugeklappt bleibt der Startknopf sichtbar.
- Rückfragen als eigene Karte statt Browserfenster, im EFB ohne Grid und Milchglas.

## 9. Ohne KI

Mit ausgeschalteter KI, ohne Schlüssel oder mit OpenAI läuft alles über Banner und Knöpfe mit festen Sätzen, samt Grund, Auswahl und Beenden. Fällt ein Abruf aus, spricht der feste Satz. Die Messung hängt nie an der KI.

## 10. Pakete, je ein eigener Chat

| Paket | Inhalt | Fertig, wenn |
|---|---|---|
| **T1 Messung und Noten** | §7, §7a ohne KI, abgelesene Werte aus §5 | alle Fälle aus §7 als Test grün, Noten und Gründe an nachgestellten Flügen mit bekannten Fehlern richtig, danach Sim-Runde |
| **T2 Ablauf** | §7b: Flugplatz-Training raus, Abschluss ohne Pflichtübungen, Beginn am Gebiet, Rückflug ohne Gebiet, Anflug und Landung | alle vier Wege durchgespielt: Hinflug, Gebiet, gemischt, abgebrochen oder gar nicht geübt |
| **T3 Gespräch** | eine Lehrerstimme, zwei Lesewerkzeuge, Probe A/B/C | Lehrer nennt Stand, Problem und Grund jederzeit richtig |
| **T4 Steuern** | vier Befehle, Angebot und Ja, scharfer Start, Training beenden | kein Start ohne hörbares Angebot, jeder Befehl auch als Knopf |
| **T5 Begleiten** | Auswertung und Vergleich nach jedem Versuch, Tendenz-Hinweise, Abbruch-Empfehlung, gespeicherte Sofortansagen, Vorrang | „Du beginnst zu sinken“ kommt vor der Grenze, „Ausleiten“ auch während einer Antwort rechtzeitig, kein Dauergerede |
| **T6 Banner** | §8 in Web und EFB, Note je Übung | aktiver Schritt in allen vier Größen ohne Scrollen sichtbar, kein verlorener Klick |
| **T7 Vorschläge** | §7c: letzte Ergebnisse merken, Übungen daraus vorschlagen, nach Wünschen fragen, Vergaservereisung | Vorschlag passt zur Schwäche, Erinnerung kommt nur bei passender Lage |
| **T8 Fachwissen** | §7d: FAA-Texte aufbereiten, nachschlagen | Probe bestanden, Antworten mit richtiger Quelle |

- Reihenfolge wie gelistet. T1 nützt auch allein. Die Punkte aus §7e kommen nach Entscheidung dazu.
- T3 und T4 beginnen mit einer Live-Probe (Vorschlag je höchstens 40 Abrufe, eigene Freigabe). Gegenproben mit gleichem Wortlaut in anderer Lage: „Ja“ ohne Angebot, „Stopp“ ohne Übung, „bereit“ während einer Übung, „ich will zurück“ als Bemerkung.
- Neue Übungsarten kommen danach.

**Betroffen:** `mission-training-procedure.js` (daraus erzeugt `mission-training-core.js`), `mission-execution-core.js` (neue Befehle), `app.js` (Missionserzeugung), `passenger-voice.js` (Ablauf, daraus erzeugt `mission-training-flight-core.js`), `mission-training-guidance-ui.js`, im Tracker `tracker-mission-training-*`, `tracker-mission-pax-turn.js`, `tracker-mission-execution-adapter.js`, `tracker-mission-boarding-voice.js`, `tracker.js` (Messwert für missweisenden Kurs). `mission-execution-core.js` ist für alle Missionsarten zuständig, deshalb dort nur Neues ergänzen und die volle Suite laufen lassen. Ausliefern braucht Web-Version und Tracker-EXE.

## 11. Risiken

- **Falsch verstandene Befehle:** Ein Start kostet höchstens einen Versuch, ein Abbruch auch. Nur das Beenden ist endgültig und fragt deshalb nach.
- **Zu viel Gerede:** Takt und Länge steuert das Programm, nicht der Prompt.
- **Falsche Fachauskunft:** Feste Verfahrenspunkte je Übung kommen als Daten mit. Der Lehrer verweist für Geschwindigkeiten auf das Handbuch des Flugzeugs.
- **Zusätzlicher Messwert:** Er kommt ans Ende der Liste, damit bei Ablehnung kein anderer verrutscht. Rückfall ist der heutige Kurs.
- **Laufende Missionen beim Update:** Der alte Zustand muss lesbar bleiben, ein laufender Versuch wird neu vorbereitet.

## 12. Entscheidungen des Users (23.12.2026)

1. **Freiwillig:** Der Lehrer plant zwei Übungen ein. Abbrechen oder nichts üben ist in Ordnung, der Auftrag scheitert daran nicht. Ersetzt die frühere Festlegung „nicht erfüllt“.
2. **Reihenfolge:** frei wählbar.
3. **Noten** gut, durchschnittlich, schlecht, ungültig, mit Angabe was, wann und wo. „Schlecht“ zählt als geflogen.
4. **Stand** jederzeit erfragbar, auch während der Übung. Bei zu langer Abweichung empfiehlt der Lehrer den Neustart.
5. **Flugplatz-Training** entfällt, POI-Training bleibt.
6. **Flug und Landung** werden mitbewertet.
7. **Eigener Antrieb:** Tendenz-Hinweise vor der Grenze, Übungsvorschläge auch aus früheren Ergebnissen, Frage nach Wünschen, Erinnerung an Vergaservereisung.
8. **Fachwissen** aus den FAA-Dokumenten des Quiz.
9. **Wiederholen** beliebig oft, zum Beispiel um sich zu verbessern.
10. **T1 und T2 freigegeben,** ohne Release. Danach ist eine gemeinsame Alpha geplant.

**Offen:** §7e.

## 13. Ergebnis Paket T1 (23.12.2026, nicht committet, kein Release)

**Umgesetzt:** §7 vollständig, §7a ohne den KI-Teil, aus §5 die abgelesenen Werte. Banner, Sprachbefehle und Flugplatz-Training sind sonst unverändert.

- **Messung und Noten** stehen in `mission-training-procedure.js`, alle Grenzen in der Konstante `GRADING` am Anfang der Datei. „Schlecht“ zählt als geflogen (`countingGrades`). Nach Änderungen `node tools/generate-training-core.mjs` ausführen.
- **Abgelesene Werte:** Höhe nach Höhenmesser und missweisender Kurs, beim Start auf 50 ft und 5° gerundet. Fehlt ein Wert, gilt der bisherige. Die Quelle bleibt während eines Versuchs gleich; fällt sie aus, wird der Versuch unterbrochen. Der Abstand zum Boden bleibt über Grund.
- **Aufzeichnung:** `tracker-mission-training-recorder.js` schreibt je Versuch eine Datei nach `training-attempts` neben dem Flugbuch, höchstens 40 Dateien und 3600 Werte je Datei. Der Missionsstand enthält je Übung höchstens drei Berichte.
- **Bericht** (`ga.trainingAttemptReport.v1`): Note, Grund, je Kriterium Note, größte Abweichung, Grenze, Richtung, Dauer und Stelle, dazu Wind und Turbulenz. T3 kann ihn direkt verwenden.
- **Für T5 und T7:** Der letzte Messwert samt gemerkter Höhe und gemerktem Kurs steht in jedem Takt bereit, Tendenzen lassen sich daraus ableiten. Der Bericht liegt auch in der Versuchsdatei und übersteht die Mission. Weil alte Dateien ab 40 Versuchen gelöscht werden, braucht der Vergleich über viele Flüge (T7) eine eigene kleine Ablage der Berichte.
- **Freiwilligkeit:** T1 erzwingt nichts Neues. Der bisherige Pflichtteil samt den Sätzen „Pflichtteil abgeschlossen …“ gilt weiter, bis T2 den Missionsabschluss ändert.
- **Alte Stände:** Abgeschlossene Übungen bleiben, ein laufender Versuch ohne Note wird neu vorbereitet.

**Startwerte, die im Sim eingestellt werden müssen**

| Wert | Jetzt | Unsicher, weil |
|---|---|---|
| Höhe, Kurs beim Halten | 1×, 2×, 3× der alten Toleranz | „schlecht“ reicht bei der Kurve bis 300 ft, wird nach dem Testflug entschieden |
| Schräglage und Ausleitkurs in Kurven | gut bis 10°, durchschnittlich bis 15°, schlecht bis 20° | strenger seit User-Entscheidung vom 23.12.2026 (`criterionLimitFactors`) |
| G | je 0,5 g über der Grenze eine Stufe | geschätzt |
| Höhenverlust beim Strömungsabriss | gut bis 250 ft | geschätzt, hängt vom Flugzeug ab |
| Abfangzeit | gut bis 12 s | geschätzt |
| Kurze Ausreißer | 3 s am Stück, 10 s in Summe, Strömungsabriss 8 s | geschätzt |

**Offen**
- Der Lehrer bietet bei „schlecht“ noch keine Wiederholung an. Für eine gezählte Übung gibt es keinen Wiederholbefehl, das gehört zu T4.
- Wer während eines Versuchs den Höhenmesser verstellt, bekommt das als Höhenabweichung gewertet.
- Ob der Sim `PLANE HEADING DEGREES MAGNETIC` liefert, ist nicht geprüft.

**Tests:** `tracker-mission-training-grading.test.js` mit jeder Zeile aus §7 und nachgestellten Flügen je Übungsart. Alles nachgestellt, kein Sim-Flug.

Volle Tracker-Suite: alle 251 Dateien grün. Ein Test im Flugplatz-Training erwartete noch die ungerundete Starthöhe, wurde angepasst und danach einzeln wiederholt.

## 14. Ergebnis Paket T2 (23.12.2026, mit T1 in Tracker v750 Alpha)

**Umgesetzt:** §7b und der Teil „Ganzer Flug“ aus §7c, dazu Wiederholen ohne Grenze. Das ersetzt die beiden Punkte „Freiwilligkeit“ und „kein Wiederholbefehl“ aus §13.

- **Flugplatz-Training entfällt.** Es fehlt in Auswahl, Zufall, Vorlagen, lokaler Datenbank, Flugzeugprofilen und KI-Vorgaben. Eine gespeicherte Auswahl `apt:trn` wird zu „alle Kategorien“. Schon erzeugte Flugplatz-Trainings laufen weiter, ihr Code bleibt.
- **Freiwillig.** Der Auftrag gelingt mit zwei, einer, nur ungültigen oder keiner Übung. Fehler bei der Ladung bleiben Fehlschläge. Die Nachbesprechung nennt nur Geflogenes mit der besten Note.
- **Wiederholen.** Im Trainingsbanner (Web und EFB, deutsch und englisch) gibt es je geflogener Übung einen Knopf „Nochmal: …“, solange keine Übung läuft, dazu die gleichen Einträge im Pax-Menü. Der Befehl heißt `training_repeat_exercise {exerciseId}`. Es gibt keine Obergrenze, auch nach den geplanten Übungen. Der beste Versuch zählt, Verschlechterung und Abbruch ändern die Note nicht, die Übung zählt einmal. Höchstens drei Berichte bleiben, der beste immer. Damit die Knöpfe erreichbar sind, bleibt das Banner nach der ersten geflogenen Übung in der Luft sichtbar und verschwindet am Boden. T4 braucht nur noch den Weg über das Gespräch.
- **Beginn.** Bis 4 NM vor dem Übungsgebiet meldet sich der Lehrer einmal: Ohne Übung schlägt er den Beginn vor, sonst fragt er nach dem Rest. Ist alles Geplante geflogen oder läuft gerade eine Übung, schweigt er.
- **Rückflug ohne Gebiet.** Die Auswertung beginnt mit dem Verlassen des Startplatzes. Die Landevorbereitung kommt erst, wenn das Flugzeug weiter weg war als die Ansagegrenze (4 bzw. 5 NM) und wieder mindestens 1 NM näher gekommen ist.
- **Anflug und Landung.** Aufsetzen, Hüpfer und Bahnmitte kommen aus den vorhandenen Landebausteinen. Neu ist nur der Endteil in `tracker-mission-training-approach.js`: Fahrt, Sinkrate, Richtung. Fehlt ein Wert, fehlt die Aussage. Es gibt dafür keine Note, nur Worte.
- **Ohne KI** laufen alle Ansagen über feste Sätze.

**Startwerte des Endteils, im Sim einzustellen**

| Wert | Jetzt |
|---|---|
| Bereich | 300 bis 50 ft über Grund, mindestens 6 Messungen über 8 s |
| Fahrt unruhig | Spanne über 15 kt |
| Sinkrate zu hoch | über 1000 ft/min, mindestens 3 s am Stück |
| Richtung unruhig | Kurs über Grund schwankt um mehr als 12° |

**Offen**
- Ein Flugzeug, das nur mit „Training“ markiert ist, hat bei einem automatischen Flugplatz-Auftrag kein eigenes Einsatzprofil mehr und fliegt allgemeine Aufträge.
- Fahrt im Endteil wird nur auf Gleichmäßigkeit geprüft, nicht gegen eine Sollfahrt des Flugzeugs.
- Die festen gesprochenen Sätze gibt es wie bei den anderen Missionen nur auf Deutsch. Banner und Menü sind übersetzt.
- Vergleich mit dem vorigen Versuch: T5. Übungen und Wiederholung per Sprache: T4.

**Tests:** `tracker-mission-training-voluntary.test.js` fliegt durch die echte Missionslaufzeit bis zum Abschluss: Hinflug und Rückflug ohne Gebiet, Beginn am Gebiet, gemischt, alles vorher geflogen, abgebrochen, nicht geübt, Wiederholen (Verbesserung, Verschlechterung, Abbruch, nach zwei geplanten Übungen, Neustart mitten in der Wiederholung), harte Landung, fehlende Messwerte und ein altes Flugplatz-Training. `tools/training-apt-retired.test.cjs` weist nach, dass keine neuen Flugplatz-Trainings entstehen. Alles nachgestellt, kein Sim-Flug, kein echter KI-Abruf.

Volle Tracker-Suite: alle 252 Dateien ohne Fehlschlag (2933 Tests, 2 übersprungen). Alle Generatoren laufen mit `--check` driftfrei, bis auf den schon vorher abweichenden `generate-mission-pax-query-core.mjs`. Von 130 Missions-, Pax- und Trainingstests in `tools/` sind 12 rot; dieselben sind es auch auf `6d506af0d` (Auswertung mit einzelnem Vergleich, `mission-log-replay` braucht nur ein Log als Eingabe).
