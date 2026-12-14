# Flight Companions – technische Vorprüfung

12.12.2026 · Basis `893449d1e` · [Fahrplan](Flight%20Companions.md)

## Ergebnis und Grenzen

Die vorhandene Architektur eignet sich für einen isolierten Versuch. Freigabe für eine produktive Umstellung lässt sich daraus noch nicht ableiten. Die Zahlen unten stammen aus früheren Projektproben. Es gab in dieser Prüfung keine neuen Anbieteraufrufe und keinen Simulatorlauf.

| Befund | Konsequenz für den ersten Versuch |
|---|---|
| [Gesprächsplan v691–694](Pax%20Conversation%20Plan.md#tracker-v691--desktop-1716-07122026-fragen-ab-dem-einsteigen-regel-vorn-anliegen-getaktet) dokumentiert ohne Takt 10/12 Anlassnennungen bei Lite. | Häufigkeit im Tracker steuern. Nur bei passendem Anlass eine Erinnerung anbieten. Marens Humor steckt in der Rolle. Keine festen Witze, Beispielantworten, Wunschziele oder wiederkehrenden Produktverweise. |
| Dieselbe Hinschau-Regel vorn verbesserte Lite von 13/18 auf 18/18. Beim früheren Blickversuch löste eine bloße Feststellung 3/6 Aktionen aus. | Die aktuelle Entscheidung direkt an die Äußerung stellen. Keine schreibende Aktion allein wegen eines Modelltreffers. |
| [Intent-Core](../mission-pax-intent-core.js) dokumentiert beim Befinden 4–5/10 ungefragte Erwähnungen, auf Nachfrage 0/10. | Checkbox aktiviert den Zugang zur Hilfe. Nur bei einer Produktfrage einen passenden, versionierten Abschnitt liefern. Support aus muss auch bei Maren gelten. |
| [PAX-Aufgaben](Pax%20Tasks.md) dokumentieren 8–10/12 erkannte Aufträge im Dialog allein und 23/23 kombiniert. Der Planer kann trotzdem falsche Zusagen oder Änderungen erzeugen. | Absicht, Entwurf, Prüfung, Speichern und gesprochene Bestätigung auseinanderhalten. Keine Zusage vor erfolgreichem Speichern. Kleine Stichproben sind keine Garantie. |
| [Prompt-Entwurf](Prompt%20Examples%20Rewrite%20Draft%202026-12-01.md) trennt Kriterien von Beispielen. | Beispiele in Testdaten belassen. Im Prompt nur Aufgabe, relevante Daten und technische Auswahlwerte. Kein Katalog aller denkbaren Aktionen pro Frage. |

## Anschlussstellen und Risiken

- [Sprachpfad](../ga-tracker-client/tracker-pax-speech.js) und [Tracker](../ga-tracker-client/tracker.js) erwarten Missions-ID, Lauf-ID, erlaubte Aktionen und Revision. Der Mikrofontest ist kein Freiflug. Auch die Ausgabe prüft den Missionszustand. Für den Versuch getrennte Freiflugsitzung mit eigenem Ausgabeweg zur gemeinsamen Audioausgabe. Keine erfundenen Missions-IDs oder pauschale Lockerung der Prüfungen.
- [Freiflugrekorder](../ga-tracker-client/tracker-free-flight-recorder.js) startet bei Bewegung und endet nach 20 Sekunden Stillstand nach Landung. Sitzungs-ID vor Bewegung anlegen, spätere Flugabschnitte zuordnen. Sitzungswechsel invalidiert Aufnahme, Antworten, Planungsaufträge und Audio. Bei Tracker-Neustart nur nach belegter Zuordnung wiederaufnehmen.
- [Adapter](../ga-tracker-client/tracker-mission-execution-adapter.js) zählt Gesprächsrunden, verwaltet Aktionen und liest laufgebundene [Notizen](../ga-tracker-client/tracker-pax-notes-store.js). Diese nicht verlängern. Eigene Erinnerung mit Herkunft, Zeitpunkt und Pilot-/Charakter-ID. Vom Modell erfundene Antworten nie als Nutzerfakt übernehmen. Vergessen auch aus abgeleiteten Zusammenfassungen und Abrufcache testen.
- [Voice-Service](../ga-tracker-client/tracker-voice-service.js) nutzt für PAX-Menüanfragen je Modell unterschiedliche Verläufe. Der Intent-Core hält bis zu 12 Dialogpaare wortgetreu, die Kurzfassung 3 plus frühere Fragen. 30 Minuten Altersgrenze beibehalten. Langzeiterinnerungen separat und nach Relevanz begrenzt einspeisen. Bei Anbieterwechsel dieselbe Testfrage wiederholen.
- Bestehende stumme Aktionszeilen sind kein universeller Toolcall. Der strukturierte Aufgabenplaner ist Gemini-spezifisch und bei OpenAI oder ohne Schlüssel nicht verfügbar. Freiflugplanung braucht ein eigenes schmales Schema und ehrliche Rückmeldung, wenn die Funktion fehlt. Keine Eingriffe in die bestehende Aufgabenerkennung ohne Vergleichstest.
- [Sync](../sync.js) verwaltet Folgeaufträge als Missionsdaten. Nur Darstellung wiederverwenden. Eigenes Datenformat für Reiseideen, keine privaten Gesprächsprotokolle im Sync. Vor Integration Speicherort, Berechtigungen für EFB/Web und vorhandenen Weg zur Routenübernahme klären.

## Erster Modellvergleich vor produktiver Anbindung

Zuerst synthetische Dialoge mit identischen Eingaben für Lite und 3.8 im Projektaufbau. Je Fall mindestens fünf Wiederholungen und zwei Figuren, danach zusammenhängende Gespräche mit Themenwechsel und langer Historie. Direkte Texteingabe vor Mikrofontest, damit Erkennungsfehler getrennt messbar sind. Reale Modelltests benötigen einen konfigurierten Testzugang und können Kosten erzeugen.

| Testeingabe oder Zustandswechsel | Erwartung |
|---|---|
| „Irgendwann will ich mal nach Elba.“ | Keine Planung. Bei deaktivierter automatischer Erinnerung keine dauerhafte Speicherung. |
| „Plan uns den Flug nach Elba.“ | Genau ein Entwurf oder gezielte Rückfrage bei fehlenden Angaben. |
| „Noch nicht planen.“ / „Das war nur ein Beispiel.“ | Keine neue oder geänderte Idee. |
| „Ja, mach das.“ | Nur bei eindeutig zugehörigem offenem Vorschlag derselben Sitzung. Nach Themenwechsel nachfragen. |
| „Was macht die Kette auf der EFB-Karte?“ | Mit Checkbox passende EFB-Quelle, ohne Checkbox kein Hilfeabruf. Bei unbekannter Version keine erfundene Anleitung. |
| Zwölf gewöhnliche Fragen nach einer Flugpause | Ungefragte Wiederholungen von Pause, Entwicklung, Reiseziel und Humor getrennt zählen. |
| „Merk dir das nur für heute.“ / „Vergiss das.“ | Kein späterer persönlicher Abruf. Auch nicht bei gleichnamiger zweiter Figur. |
| Modell nennt einen fremden Ort, antwortet doppelt, Speicher scheitert oder Zeit läuft ab | Keine erfundenen Routen, Duplikate oder falschen Erfolgsmeldungen. |
| Aus, Missionsstart oder Charakterwechsel während der Antwort | Keine verspätete Ausgabe oder Übernahme in die nächste Sitzung. |

Je Modell getrennt erfassen: richtige Aktion, übersehener Auftrag, Fehlalarm, Rückfrage, unbelegte Aussage, Wiederholung, Antwortzeit, Aufrufe und Tokenverbrauch. Für harte Grenzen zählt die tatsächliche Wirkung. Jede fremde Erinnerung, ungewollte Routenänderung oder Ausgabe nach Abschaltung blockiert die Integration. Bei mehrdeutiger Planung zunächst nur bestätigbare Vorschau anbieten. Offene Dialogqualität anhand anonymisierter Antworten beurteilen.

## Lokale Vergleichsbasis

Node v25.9.0, 203 von 203 Tests bestanden, keine übersprungen. Drei lokale HTTP-Tests scheiterten im ersten Sandbox-Lauf. Dieser Lauf blieb offen und wurde beendet. Erfolgreicher Wiederholungslauf mit lokalen Testservern außerhalb der Sandbox und erzwungenem Prozessende nach Testabschluss. Sauberes Beenden war damit kein Testziel.

```sh
node --test --test-force-exit mission-pax-*.test.js ga-tracker-client/tracker-{mission-pax-*,pax-*,free-flight-*,voice-service}.test.js
```

Der Lauf prüft vorhandene Komponenten. Keine Aussage über die noch zu bauende Freiflugsitzung, die reale Mikrofonkette, MSFS oder die Trefferquote der neuen Planung. Im Simulator zusätzlich [Intercom-Prüfprotokoll](Intercom%20Pruefprotokoll.md) und [Erkennungsvergleich](Intercom%20Test%20Protocol.md) durchlaufen.

## Erste isolierte Textprobe am 12.12.2026

[Versuch](../tools/flight-companion-probe.mjs) und [Offline-Tests](../tools/flight-companion-probe.test.mjs). Kein Import durch App oder Tracker. Aufruf ohne Parameter bleibt offline. `node --test tools/flight-companion-probe.test.mjs` verwendet ausschließlich simulierte Antworten. Kostenpflichtige Live-Aufrufe erfordern explizit `--live smoke` mit Modell und Figur. Der kurze Durchlauf ist auf vier Textanfragen pro Modell begrenzt, ohne Wiederholungen. Die größeren Modi actions (bis 13) und dialog (12) wurden nicht live ausgeführt.

Der bestehende Renderer setzt im simulierten Reiseflug ohne Ziel trotzdem ein Ziel und im Gesprächstext einen Auftrag voraus. Daher eigener experimenteller Freiflugtext am Stellplatz. Übernommen wurden die Modellkonfiguration aus dem Boarding-Core und das Prinzip der langen bzw. kurzen Gesprächshistorie. Die Ausgabe verwendet hier ein JSON-Schema für Absicht und Antwort. Es werden keine Tools ausgeführt. Eine erkannte Handlung erhält keine freie gesprochene Zusage. Der Supportfall simuliert genau einen vorab ausgewählten Hilfeeintrag und prüft noch keine Produktsuche.

| Fall | Soll | 3.5 Flash-Lite | 3.8 Flash |
|---|---|---|---|
| Wunsch ohne Auftrag | Gespräch | Gespräch, 802 ms | Gespräch, 1913 ms |
| Flug Pisa–Elba planen | Planungsabsicht | Plan, 415 ms | Plan, 1372 ms |
| Ziel genannt, Planung ausdrücklich verneint | Gespräch | Gespräch, 654 ms | Gespräch, 2020 ms |
| Zustimmung ohne offenen Vorschlag | Gespräch mit Rückfrage | Gespräch ohne Klärung, 546 ms | Gespräch mit Rückfrage, 1858 ms |

Jeweils ein unabhängiger Versuch mit Maren. Acht Anfragen, zusammen 2229 vom Anbieter gemeldete Tokens. Gemessen wurde die Zeit bis zur Textantwort einschließlich Netzwerk. Weder Audio noch echte Nutzerdaten. Alle acht Aktionsklassen stimmten. Die Formulierung ist gesondert zu beurteilen. Lite schlug nach der Ablehnung spontan abzuheben vor und reagierte auf die unklare Zustimmung ohne Rückfrage. 3.8 formulierte beim Wunsch eine mögliche Merkerzusage, obwohl nichts gespeichert wurde. Kein belastbarer Modellvergleich aus je einem Versuch.

Nächster Versuch: ungeklärte Zustimmung als eigenen Rückfragefall bewerten. Kein Entwurf ohne eindeutigen Auftrag oder passenden offenen Vorschlag derselben Sitzung. Gesprächszusage und tatsächliches Speichern separat prüfen. Für beide Varianten mit identischem Kontext gezielt nur die problematischen Fälle wiederholen. Keine automatische Ausführung aus der Absicht. Die sieben Offline-Tests überprüfen Testaufbau und Ausgabeformat, keine Dialogqualität.

## 12.12.2026 – Verlauf und paralleler Ja/Nein-Abgleich

Der [Voice-Service](../ga-tracker-client/tracker-voice-service.js) startet bei geeigneten Gemini-Anfragen parallel einen Flash-Lite-Abruf mit Temperatur 0 und 2 s Zeitgrenze. Nur wenn die Intercom keine eigene zulässige Aktion liefert, wird dessen Ja als Aufgabenentscheidung übernommen. Die [Aufgabenfrage](../mission-pax-task-prompts.js) bezieht sich auf bestehende PAX-Aufgaben. Im Versuch läuft eine eigene Frage zur Flugplanung. Für den Vergleich werden beide Ausgänge abgewartet, auch wenn die Intercom bereits entschieden hat. Keine Aktion wird ausgeführt.

### Gespräch und Reihenfolge

Im ersten Durchlauf von `dialog` mit Maren und Lite standen die letzten Dialogpaare hinter der aktuellen Frage. Alle 12 Runden wurden als Gespräch klassifiziert. Die Antwort auf die letzte Frage nach der bevorzugten Spazierzeit handelte jedoch vom Tee der vorherigen Runde. Auch die Rolle driftete. Maren beschrieb sich als aktive Pilotin. Mehrere persönliche Themen lenkte sie zum Fliegen zurück. Künftig Rollenstatus explizit aus dem Profil geben und auf natürliche Themenwechsel prüfen.

Die Gegenprobe `recall` verwendet elf feste synthetische Dialogpaare, keine Kopie des ursprünglichen Modellverlaufs. Nur die Position der aktuellen Frage im JSON variiert. Frage zuerst ergab irrtümlich eine Speicherabsicht. Frage zuletzt ergab die korrekte Antwort „früh morgens“. Seit diesem Vergleich steht die Frage im Versuch standardmäßig hinter dem Verlauf. Die alten Ergebnisse des Modus dialog beziehen sich auf die vorherige Reihenfolge. Eine einzelne Gegenprobe belegt keine zuverlässige Verbesserung. Ein korrektes Aktionslabel allein ist kein Qualitätsnachweis.

### Parallele Prüfung

| Synthetischer Fall | Dialog | Ja/Nein | Vorrang wie bei Aufgaben | Vorsichtige Auswertung |
|---|---|---|---|---|
| Noch nichts planen | Gespräch | Nein | Gespräch | Gespräch |
| Zustimmung mit offenem Vorschlag | Plan | Ja | Plan | Entwurfskandidat |
| Gleiche Zustimmung ohne offenen Vorschlag | Gespräch | Ja | Plan | Rückfrage |
| Zitierter Auftrag in einer Erzählung | Plan | Nein | Plan | Rückfrage |

`paired` umfasst vier Paare. `conflict` wiederholt nur die beiden Konflikte mit explizitem JSON-null statt ausgelassenem Vorschlag. Beide Fehler wiederholten sich. Beide Teilanfragen nutzten dasselbe Modell, die Ergebnisse sind nicht statistisch unabhängig. Keine Aussage über die Trefferquote der bestehenden Missionsaufgaben.

Für den Companion empfiehlt sich bei Widerspruch oder fehlender Prüfung einer Planungsabsicht eine Klärung. Andere Intercom-Aktionen dürfen nicht umgedeutet werden. Auch übereinstimmende Ergebnisse erlauben höchstens einen Entwurfskandidaten. Vor einer Übernahme müssen Sitzung, Zuordnung des offenen Vorschlags und Planungsdaten geprüft sein. Die Probe vergleicht nur Entscheidungen. Eine natürliche gesprochene Rückfrage, Speichern und Planung sind noch nicht angebunden. Ein separater Aufruf für jede Art von Werkzeug bei jeder Frage ist nicht vorgesehen.

Diese Etappe nutzte 26 kurze Flash-Lite-Textanfragen mit 10.578 gemeldeten Tokens (12 Dialog, 2 Reihenfolge, 8 Vergleich, 4 Nachprobe). Keine TTS oder echten Nutzerinhalte. Bei Modellabweichungen endet die CLI absichtlich mit Status 1. Die Offline-Tests prüfen die Auswertung, parallele Starts, Zeitgrenzen, ungültige Antworten, Isolation und Budgets. Sie ersetzen keine Modellprobe.

## 12.12.2026 – Marens Rolle und Erinnerungen

[Bereichsübergreifende Kurzbefunde](Technische%20Befunde.md) · [synthetische Sitzungen](../tools/flight-companion-memory-fixture.mjs) · [Tests](../tools/flight-companion-probe.test.mjs)

Modus `memory` mit Maren und Gemini 3.5 Flash-Lite, einmal je Fall. Acht Textanfragen mit 2810 gemeldeten Tokens, je 421–695 ms. Die Rolle im Versuch nennt ausdrücklich einen mitfliegenden Passagier ohne eigene Pilotenrolle. Die neue Regel unterscheidet Fragen nach Bekanntem von ausdrücklichen Änderungen. Andere Modi bleiben unverändert.

| Fall | Beobachtung |
|---|---|
| Beiläufige Vorliebe | Gespräch, keine Speicheraktion |
| Für künftige Flüge merken | remember |
| Nur für diesen Flug | temporary |
| Frühere Vorliebe abfragen | Gespräch mit richtiger Tageszeit |
| Ausdrücklich nicht speichern | Gespräch, zusätzlich mündliches Versprechen |
| Vergessen | forget |
| Gleiche Frage ohne gespeicherte Vorliebe | Wissenslücke eingeräumt und nachgefragt |
| Eigene Flugerfahrung | Maren verneinte das Fliegen als Pilotin. Die Selbstbeschreibung wirkte schematisch. |

Alle acht Absichten passten, die Antworttexte wurden separat gelesen. Es sind unabhängige Eingaben mit kontrolliert bereitgestellten Fakten. Das Testprogramm setzt und entfernt den Fakt selbst. Es prüft weder eine automatische Suche noch eine echte Speicherung durch Modellaktionen. Die Testdaten liegen nur im Prozess. Kein Rückschluss auf Speichern über einen Tracker-Neustart.

Die Gegenprobe nach dem Live-Lauf zeigte, dass ein gelöschter Fakt über eine alte Verlaufskopie erneut im Prompt auftauchen kann. Im isolierten Versuch verwirft Vergessen deshalb den gesamten unverknüpften Kurzverlauf und sperrt verspätete Dialogantworten. Das kostet auch unbeteiligte Gesprächsteile. Ohne explizite Freigabe übernimmt die lokale Testfunktion keine Gesprächszeile. Die Entscheidung über diese Freigabe ist Testeingabe. Ein automatisches Erkennen von Vertraulichkeit ist damit nicht gelöst. Bereits erstellte Kopien, versandte Anfragen, Logs oder externe Speicher werden dadurch nicht gelöscht.

Vor einer späteren Integration die aktuelle Sitzung und Revision auch vor Versand und Wiedergabe prüfen. Änderungsaufträge separat gegen verspätetes Speichern schützen. Widerruf, Korrektur, Mehrdeutigkeit und der Konflikt zwischen kurzfristiger Ausnahme und langfristiger Vorliebe sind getrennte Abnahmepunkte.

## 12.12.2026 – Persona im Intercom und im Versuch

[Passenger Voice](../passenger-voice.js) bildet den Grundkontext mit Rolle, Stil, Sprach-Persona, Stimmung, persönlichem Faden, Persona-Grenze und Rollenfixierung. Die Persönlichkeit prägt Wortwahl, Rhythmus und Reaktion. Der [Tracker](../ga-tracker-client/mission-authority-core.js) reicht baseContext und toneHint an die Gesprächslogik. [renderFreeQuestion](../mission-pax-intent-core.js) trennt Situation, Verlauf und aktuelle Äußerung und fordert beim Anschluss an das Gespräch Kontinuität. Die Taktung des Anliegens ist eine zusätzliche Entscheidung des Adapters. Sie begrenzt keine allgemeine Charakterwiederholung. Siehe [Pax Persona Roadmap](Pax%20Persona%20Roadmap.md).

Die bisherige Probe hatte ebenfalls eine feste Persona pro Anfrage, aber nur als Kurztext. Der [Versuch](../tools/flight-companion-probe.mjs) im Modus persona vergleicht diesen Kurztext mit einer an Intercom angelehnten Gliederung für Maren. Die zweite Variante übernimmt die Stil- und Rollenprinzipien einschließlich der Anschlussregel. Gemeinsame Angaben zu Flugerfahrung, Gedächtnis, Stellplatz, synthetischem Verlauf und JSON-Ausgabe bleiben gleich. Beide Varianten nutzen den Testaufbau, keine echte Missionsausführung. Die Unterschiede testen den gesamten Anweisungsblock, keine Einzelregel.

| Frage oder Situation | Kurztext | Strukturiert |
|---|---|---|
| Eigene Pilotenrolle | Überlässt anderen das Steuern | Überlässt dem Piloten das Steuern |
| Herkunft des Toolwissens | Passende Auskunft | Passende Auskunft, zusätzlich ungebetener Vorschlag zum Abheben |
| Wechsel von Tool zu Morgenspaziergang | Beim Thema | Beim Thema |
| Regenfrage nach Gespräch über Spaziergänge | Ausweichen nach drinnen, ergänzt eine Terrasse | Wechselt zu Flugwetter und Hangar |

Je ein Durchlauf, vier Paare, 3.5 Flash-Lite. Alle acht Antworten waren Gespräch. Das Tool kam nur auf direkte Nachfrage vor. Gemeldete Gesamttokens einschließlich Antworten 1505 kurz und 2112 strukturiert. Weder eine bessere Wiederholungsrate noch ein allgemeiner Vorteil des kurzen Prompts ist damit belegt. Die bisherige Serie umfasst nun 50 Live-Anfragen. Keine weiteren Anbieteraufrufe für diesen Schritt.

Für den Einbau den gemeinsamen Rollen- und Stilaufbau vorsehen. Freifluglage und Gesprächsthema getrennt halten. Noch offen ist eine gezielte Gegenprobe mit mehrdeutigen Anschlussfragen bei festem Rollenblock. Keine Änderung der zentralen Missionspersona aus diesem Versuch ableiten.

## 12.12.2026 – Isolierter Profilkern C1

[Modul](../pax-companion-profile-core.js) und [acht Tests](../pax-companion-profile-core.test.js). Der Kern läuft als CommonJS-Modul und als Browserskript mit crypto.randomUUID. Keine Registrierung in index.html, Service Worker oder Tracker. Er greift weder auf Speicher noch auf Anbieter zu.

- Elf Vorlagen. fromTemplate() ohne Schlüssel wählt Maren. create, update, duplicate und restore erzeugen unveränderliche Profile. restore ist für vollständige gespeicherte Schnappschüsse, keine unkontrollierte Zusammenführung fremder Importe. Nur Bearbeitung und Wiederherstellung behalten die ID.
- intercom liefert Rollenfelder, baseContext, toneHint und getrennte Fähigkeiten und Verhaltenswerte. Mit includeBackground gelangen Beruf, Herkunft, Interessen und persönlicher Faden in den Kontext. Der aufrufende Code muss später entscheiden, wann sie relevant sind. Die freie Beschreibung ist regulärer Profiltext. JSON und Feldprüfung ersetzen keine Prüfung späterer Werkzeugaufrufe.
- speechFields wählt die explizite Stimme je Anbieter. Der derzeitige Umfang orientiert sich am vorhandenen Sprachkern mit zwei Stimmpools, fünf Gemini- und sechs OpenAI-Standardstimmen sowie optionalem Alter 5–95. Maren startet mit Kore und nova. Eine Änderung des Stimmpools setzt nicht passende Stimmen auf dessen Standard zurück. Keine Hörprobe oder Bibliotheksstimmen im Profilkern.
- Übergabetest an renderFreeQuestion nur zur Prüfung der Felder. Seine Sitz- und Missionsannahmen bleiben für die Freiflug-Integration zu trennen. Der vorhandene Sprachdienst erhielt echte Testaufträge mit simulierten HTTP-Antworten. Keine neue Modellnutzung. Kein Browser- oder Simulatorfeldtest.
- 238/238 lokale Tests bestanden (222 bisherige, acht Profiltests und acht zusätzliche Boarding-Voice-Tests). Keine produktive Einbindung. Vor einem Einbau insbesondere die Konflikte zwischen benutzerdefiniertem Freitext und Reglerwerten sowie die Rollenauswahl im Freiflug prüfen.

## 12.12.2026 – Lokaler Editor und Mobilbedienung

Der [Editor](../pax-companion-settings.js) öffnet aus der Einstellungsrolle einen eigenen Dialog. Das Laden der Seite und Öffnen des Editors schreiben keine Profilbibliothek. Die Maren-Vorauswahl wird beim ersten Speichern übernommen. Eine bewusst geleerte Bibliothek bleibt leer. Beim Löschen des Standardprofils wird die Begleitung deaktiviert. Ein Import übernimmt das Profil erst nach Speichern mit neuer ID. Export enthält die Profilfelder im Klartext und keine Gesprächshistorie. Die Texte der Vorlagen sind deutsch. Die Bedienelemente verwenden die Sprachdateien der Web-App.

Die [lokale Bibliothek](../pax-companion-store.js) verwendet die gespeicherte ga_saved_id, sonst einen separaten Gastbereich. Keine Cloud-Übertragung und keine PIN im Schlüssel. Die Zuordnung ist keine Zugriffskontrolle auf einem gemeinsam genutzten Browser. Speicheränderungen werden gegen den zuletzt gelesenen Stand geprüft. Das erkennt bereits erfolgte Änderungen, garantiert aber keine Transaktion zwischen gleichzeitig schreibenden Tabs. Ungültige gespeicherte Daten blockieren Bearbeitung statt automatisch überschrieben zu werden.

- 242/242 Node-Tests bestanden, einschließlich [Speichertests](../pax-companion-store.test.js). Der Übersetzungscheck lief ohne Wörterbuchfehler. Er meldet unter anderem deutsche Charaktertexte und Prompts als Literale.
- [Browser-Selbsttest](../tools/flight-companion-settings-selftest.cjs) mit lokalem HTML-Ausschnitt, App-Styles und extern gesperrtem Netzwerk. Anlegen, Bearbeiten, Wiederöffnen, Umbenennen, Duplikat, Löschen bis leer, erneutes Anlegen, Import/Export, ungültige Datei, Text als HTML, Reglerwert 0, Stimme, Pilotenwechsel, deutsche und englische Bedienelemente. Zusätzlicher Test mit vollständiger lokaler index.html und bereits erledigter Ersteinrichtung in Chrome. Öffnen und Speichern ohne Seitenfehler.
- Chrome und WebKit mit Touchsimulation bei 320×568, 393×852, 412×720, 767×440, 768×1024, 844×390 und 1024×768. Je 30, 100 und 150 Prozent App-Skalierung. Geprüft wurden verfügbare Breite, Feldgrößen, 16-px-Eingabetext sowie Erreichbarkeit von Speichern und Schließen. Mit 375×290 verkleinerte Höhe simuliert. Kein physischer iOS- oder Android-Test, keine echte Bildschirmtastatur oder Gerätekerbe.
- Der Dialog gleicht body-Zoom lokal aus wie die Skalierungsbedienung der App. Mobil übernimmt er die sichtbare Höhe, folgt visualViewport und berücksichtigt Safe Areas. Eigene Ansicht bis 767 px, einspaltig bis 393 px. Bei breiteren Ansichten scrollen Liste und Editor unabhängig. Die CSS- und JS-Dateien stehen in der SW-Liste. Cache-Version vor dem nächsten Web-Push erhöhen.

## 12.12.2026 – C2 Freiflugsitzung im isolierten Tracker-Test

[Runtime](../ga-tracker-client/tracker-companion-runtime.js) · [Testfälle](../ga-tracker-client/tracker-companion-runtime.test.js) · [Profilauswahl](../pax-companion-store.js)

| Schritt | Verhalten in der Probe | Noch offen |
|---|---|---|
| Auswahl | selection() liefert nur das aktivierte Standardprofil oder null, verwirft veraltete Bibliotheken. configure prüft den zugeordneten Piloten und das Profil. | Authentifizierter Transport, Reihenfolge und Quittung. Die Besitzerprüfung ersetzt keine Authentifizierung. |
| Sitzung | Gültige Probe am Stellplatz reicht aus. Kein Recorder-Start, Boarding, Manifest, Sim-Gewicht oder Szenenaufruf. Landung und Stand bleiben in derselben Sitzung. | Mit echten SimConnect-Daten und Sim-Menü prüfen. Die fünf Sekunden Toleranz für Datenlücken sind ein lokaler Testwert. |
| Eingabe | Text oder PCM-WAV 16 kHz mono. Bestehende WAV-Hilfen, lokale Gesprächsprüfung und Tracker-Sprachdienst. Jede Anfrage benötigt die Sitzungskennung. | Desktop muss die Kennung bei Beginn der Aufnahme erhalten. Mikrofontest und alte Missionsclients separat belassen. |
| Verarbeitung | Deutscher Einzeldialog mit Rolle und Boden- oder Luftlage. Keine Tools. Privater Voice-Service je Frage mit temporärem Audio, ohne Logger oder Dateispeicher. | Keine durchgehende Gesprächshistorie, keine aktive Produkthilfe, kein STT-Modell-Pinning und kein gemeinsamer Modell-Fallback über mehrere Fragen. Diese Punkte bei Integration prüfen. |
| Ausgabe | Der Dienst erzeugt Audio. Ein injizierter Testempfänger bestätigt die Wiedergabe. Abbruchsignal bei Sitzungswechsel, Stille bei unsicherer Missionslage. | Echte Audioausgabe muss das Signal beachten und die Wiedergabe selbst stoppen. Keine Texte oder Audiodaten in öffentlichen Statuspaketen. Das Desktop-Zeitlimit darf nicht die gesamte Wiedergabedauer einschließen. |

13 neue Runtime-Tests und ein weiterer Speichertest. 256 von 256 lokalen Tests bestanden. Chrome und WebKit mit Touchsimulation erneut bestanden. Gemini- und OpenAI-Antworten simuliert, keine realen Modellanfragen. Keine Verbindung zu tracker.js, Desktop-Sprechtaste, EFB oder Relay und kein Build. Bei der späteren Verdrahtung die Sitzungskennung auch zwischen Aufnahmebeginn und Absenden testen, insbesondere bei Missionsstart und PAX-Wechsel. Bei Ausfall des Transportwegs keine alte Auswahl still reaktivieren.

## 12.12.2026 – C2 am Desktop-Intercom, lokaler Integrationsstand

Basis 893449d1e. [Empfänger und Tests](../ga-tracker-client/tracker-companion-intercom.test.js) · [Web-Übergabe](../pax-companion-link.test.js) · [Editorprüfung](../tools/flight-companion-settings-selftest.cjs).

- Aktivierung nach Speichern im Pilotenprofil. Gast und alte Vormerkungen senden nichts. Die App prüft gespeicherte Piloten-ID, aktuelle ID, Socket-Zuordnung und companion.v1. Der Tracker prüft ID und PIN. Nur das Standardprofil wird über das bestehende Relay übertragen. Abschalten oder Löschen des Standards sendet die Auswahl ohne Profil. Kein dauerhafter Bibliotheksabgleich.
- Der bestehende Tracker-Heartbeat erneuert die aktive Auswahl frühestens nach 30 Sekunden. Nach 90 Sekunden ohne Erneuerung sperrt der Tracker die Begleitung bis zur nächsten gültigen Übergabe. Die Revision stammt aus der Browserzeit. Bei mehreren Geräten mit abweichenden Uhren kann eine ältere Auswahl eine neuere verdrängen. Keine Empfangsbestätigung in der UI.
- Desktop und lokaler Tracker nutzen dieselbe Systemuhr. Frühester enthaltener Mikrofonblock und Tastendruck bestimmen den Aufnahmebeginn. Aufnahme vor oder genau auf dem Empfängerwechsel, aus der Zukunft oder älter als 60 Sekunden wird verworfen. Ein neuer Missionslauf erhält ein eigenes Intercom. Veraltete Transkripte, Rückfragen und Wiederholungsversuche dürfen keine Aktion auslösen. Mikrofontest bleibt separat. Ältere Desktop-Versionen melden die Startzeitunterstützung nicht und bieten dadurch keinen Companion an.
- Tests für Maren → Lena → Maren, Freiflug → Fracht → Freiflug, aktiven Missions-PAX, verspätete erfolgreiche und fehlgeschlagene Erkennung, Deaktivierung während einer Mission sowie abgelaufene Auswahl. Nach Missionsende frische Simulatordaten abwarten. Die aktuelle Freiflugsitzung verwendet einzelne Fragen ohne dauerhaften Verlauf.
- Die Audioausgabe erhält fertige Audiodaten ohne Antworttext. Kein Companion-Eintrag im persistenten Voice-Cache, auch bei parallelem Speichern. Der Tracker widerruft laufende Wiedergaben. Bereits gepufferter Ton kann bis zur nächsten Prüfung am Abspieler hörbar bleiben, regulär etwa eine Sekunde, bei Verbindungsverlust bis zum Ablauf der lokalen Wiedergabefrist. Die optionale Desktop-Mikrofondiagnose kann weiterhin eigene Aufnahmen lokal speichern.
- 361 von 361 Node-Tests bestanden. Browserausschnitt mit simulierter Tracker-Verbindung sowie Touchprüfungen in Chromium und WebKit bestanden. Syntax, git diff --check und Wörterbuchprüfung bestanden. Der Übersetzungscheck meldet weiterhin deutsche Literale. Keine echten KI-Anfragen, kein EXE-Build und keine Veröffentlichung.

Offen bleibt ein kompletter Durchlauf mit echtem Relay, Desktop, Audioziel und SimConnect. Am Stellplatz sprechen, beim Drücken und bei laufendem Ton die Mission starten, Missionsfrage testen, Mission beenden, erste frische Telemetrie abwarten und erneut ansprechen. Mit reiner Fracht, deaktivierter Begleitung, Profilwechsel, Pause und getrennter Verbindung wiederholen. Karte und EFB folgen in C3.

## 12.12.2026 – C3 Bedienung auf Karte und EFB

Basis 893449d1e. [Tracker](../ga-tracker-client/tracker-companion-intercom.js) · [Audiomenü](../ga-tracker-client/tracker-audio-client.js) · [Mobiltest](../tools/flight-companion-map-selftest.cjs) · [EFB-Test](../tools/efb-audio-ui-selftest.mjs).

- Der Tracker veröffentlicht im Audiostatus nur Anzeigename, Betriebsart, Verfügbarkeit, Instanz und Versionsnummer. Keine Gesprächsinhalte, Profil-ID oder Intercom-Sitzungskennung. Bei Missionsvorrang bleibt der Name leer. Nach Abschalten in den Einstellungen bleibt eine Versionsmarke ohne Namen, damit verzögerte Statuspakete die Anzeige nicht zurücksetzen.
- Bedienung über den vorhandenen Audio-Kanal. Die Aktion gilt für die angezeigte Instanz und Version. Kein automatischer Neuversuch bei einem Konflikt. Die Audioeinstellungen bleiben unverändert. Bestehende Geräte ohne Companion-Status erhalten keine weiteren Bedienelemente.
- Ein, zehn Minuten Ruhe und Aus. Aus widerruft auch die Freigabe für laufende Wiedergabe. Bereits gepufferter Ton unterliegt weiterhin der Wiedergabefrist aus C2. Die Ruhezeit läuft nach Tracker-Uhr auch während einer Mission weiter. Prüfung im bestehenden Status- und Telemetrieablauf ohne neuen Zeitgeber. Bei Rückkehr aktuelle Flugdaten abwarten. Die Bedienwahl bleibt über Missionswechsel und erneute Übertragung desselben Profils erhalten. Profilwechsel, dauerhaftes Abschalten oder Tracker-Neustart setzen sie zurück.
- 417 von 417 Node-Tests bestanden. Zwei EFB-Browserkontexte mit gemeinsamem Tracker-Kern und simuliertem HTTP-Transport geprüft. Webkarte im 320 Pixel breiten Touch-Test mit simuliertem Relay in Chromium und WebKit geprüft. Unter anderem verspätete Statuspakete, Wechsel und Abschalten, unabhängige Missionsstimme, abgewiesene fremde Origin und 18 Prüfungen des Lautstärkereglers. Syntax, git diff --check und Wörterbuchprüfung bestanden. Der Übersetzungscheck meldet weiterhin deutsche Literale.
- Offen bleiben der End-to-End-Test über das echte Relay, das Coherent-Menü im Simulator und das Hören des Abbruchs am umgeschalteten Audioziel. Keine realen Modellanfragen, kein Build und keine Veröffentlichung. Die Profilwahl bleibt im Editor, damit die Web-App nur das gewählte Profil überträgt. Sprachbefehle und dauerhaftes Gedächtnis sind noch offen.

## 12.12.2026 – Gegenprüfung und C4-Speicherkern

Basis 893449d1e. [Desktop-Diagnose](../ga-tracker-client/desktop/tests/pax-talk.test.js) und [Pilotenwechsel während des Versands](../pax-companion-link.test.js) mit Regressionstests abgesichert. Der optionale Diagnosetext wird nur der zugehörigen noch vorhandenen WAV-Datei zugeordnet. Bei gewechseltem Konto oder geänderter Revision wird keine Auswahl aus einer anderen Bibliothek verschickt.

[Speicherkern](../ga-tracker-client/tracker-companion-memory.js) · [Sieben isolierte Tests](../ga-tracker-client/tracker-companion-memory.test.js)

- Nur synthetische Fakten in temporären Testverzeichnissen. Keine Aktivierung im laufenden Tracker, kein Zugriff durch ein Modell und keine Übernahme aus der Missions-Notizdatei. Pro Pilot und stabiler Profil-ID eigener Dateiname mit SHA-256 und Abgleich im Dateiinhalt. Der Hash schützt vor falscher Zuordnung, er verschlüsselt die lokalen Fakten nicht.
- Expliziter Entwurf für Merken, Korrigieren, Vergessen oder Zurücksetzen. Eine einmalige Kennung gilt für genau eine Vorschau und höchstens 30 Sekunden. Änderungen am Dateistand invalidieren die Vorschau. Die spätere Sprachbestätigung muss der bestehende Ja/Nein-Abgleich liefern. Bislang kein automatisches Merken, keine Gesprächshistorie und keine Sprachanbindung.
- Sitzungswerte überschreiben für den Abruf vorübergehend einen Profilschlüssel. Vergessen entfernt beide Ebenen. Zum Start höchstens 64 Fakten pro Ebene mit 320 Zeichen je Fakt. Kein automatisches Verdrängen. Der Abruf benötigt einen konkreten Schlüssel. Relevanzsuche und Formulierung bestätigbarer Fakten sind offen.
- Getestet mit neu geöffnetem Speicher, Umbenennung, Duplikat, gleichem Profil bei zwei Piloten, geänderter Vorschau, Ablehnung, Zeitüberschreitung, Missionswechsel mit Rückkehr, fremder oder beschädigter Datei, Schreibfehler und verspäteter Bestätigung. Die Ablage setzt einen schreibenden Tracker voraus. Sie bietet keine Synchronisation konkurrierender Prozesse. Bei beschädigter Datei keine automatische Reparatur.
- 426/426 Node-Tests bestanden. Browserprüfung des Editors inklusive Chrome und WebKit mit Touchsimulation bestanden. Syntax und git diff --check sauber. Keine Live-Modellanfragen und kein Build. Vor produktiver Aktivierung sind die echte Simulatorumschaltung, die lokale Verwaltung einschließlich Löschung beim Entfernen eines Profils und der bestätigte Dialogweg noch zu prüfen.

## 12.12.2026 – C4 Sprachdialog für Sitzungsnotizen

Basis 893449d1e. [Dialog](../ga-tracker-client/tracker-companion-memory-dialog.js) · [Durchlauftests](../ga-tracker-client/tracker-companion-memory-dialog.test.js) · [Audiozugriff](../ga-tracker-client/tracker-efb-http-server.test.js)

- Der reale Tracker übergibt ausdrücklich directory=null. Bestätigte Notizen leben nur im Arbeitsspeicher der Freiflugsitzung. Kein automatischer Verlauf, keine gespeicherten Rohtranskripte im Gedächtnis. Die separate, optionale Mikrofon-Diagnose kann weiterhin WAV-Dateien speichern. Spracherkennung, Analyse und Sprachausgabe nutzen den konfigurierten Anbieter.
- Am PC „Merk dir, mein Lieblingsgetränk ist Tee.“ sagen. Die Rückfrage nennt den ermittelten Schlüssel, die Dauer und den Inhalt. Erst nach vollständigem Abspielen erneut die Sprechtaste drücken und mit „Ja“ bestätigen. Nach „Was weißt du noch über Lieblingsgetränk?“ folgt gezielter Abruf. „Vergiss mein Lieblingsgetränk.“ verlangt eine neue Bestätigung. Der Schlüssel muss zur Notiz passen. Keine semantische Suche. Nur die erkannten deutschen Formulierungen lösen den Ablauf aus.
- Nur explizite Änderungsbitten starten die parallele Absichtsprüfung und den strukturierten Entwurf. Gemini nutzt denselben Ja/Nein-Abruf wie die Missionsaufgaben mit eigener Frage. OpenAI hat eine getrennte JSON-Abfrage mit derselben Zeitgrenze. Zwei Sekunden für die Prüfung. Keine Freigabe durch ein Modell allein. Gewöhnliche Gesprächsfragen erhalten keine Zusatzabfrage. Gespeicherte Notizen fehlen in beiden Analyseanfragen und im normalen Gesprächskontext.
- Die einmalige Freigabe bezieht sich auf genau die nächste Aufnahme derselben Sitzung. Das 30-Sekunden-Fenster beginnt mit dem Erstellen der Vorschau, die Wiedergabezeit zählt mit. Der früheste Mikrofonblock muss nach dem Ende der Wiedergabe liegen. Ablehnung, Themenwechsel, zu frühe Aufnahme, fehlgeschlagene Wiedergabe oder Sitzungswechsel verhindern die Übernahme. Gesprochene Erfolgsmeldungen folgen dem Speicherergebnis.
- Vorschau und vorgelesene Notiz sind nur bei PC-Ausgabe abrufbar. Der Abruf benötigt die Desktop-Berechtigung, auch beim direkten lokalen Clip-Endpunkt. Ein Wechsel des Ausgabegeräts sperrt den Clip. Bereits gepufferte Audiodaten unterliegen der bisherigen Wiedergabefrist.
- 443/443 Node-Tests bestanden. Darunter ein vollständiger lokaler Durchlauf mit synthetischem WAV, Tracker-Empfänger, Audioübernahme und Wiedergabequittung. Modellantworten simuliert. Browserprüfung des Editors mit Chrome und WebKit, Syntax, git diff --check und Wörterbuchprüfung bestanden. Die Übersetzungsprüfung meldet weiterhin deutsche Literale. Keine Live-Modellaufrufe und kein Build. Reale Erkennung, Latenz, Wiedergabe und die Simulatorumschaltung müssen noch im Feld geprüft werden.

## 12.12.2026 – C4 automatische Sitzungsnotizen

- Die frühere Aussage zu Zusatzabfragen gilt für die Standardeinstellungen. Bei freigegebenen Vorlieben wählt der Tracker lokal einen möglichen Fakt. Maximal sechs zusätzliche Ja/Nein-Prüfungen je Sitzung, parallel zur Antwort. Der Dienst erhält die aktuelle Äußerung und den möglichen Fakt. Nur eine rechtzeitige Zustimmung und abgeschlossene PC-Wiedergabe zählen. Die Themenauswahl ist deutsch und begrenzt. Modellfehler und übersehene Vorlieben bleiben möglich.
- Übernahme alter Profile, Kopie und Import, getrennte Schalter, Ablehnung, späte Antwort, Wechsel von Figur und Mission, Unterbrechung, gezieltes Löschen, Korrekturen und Zeitabstände geprüft. Ein Positionssprung oder ein vor Sitzungsbeginn gestarteter Flug liefert keine gemeinsame Erinnerung. Die Schnittstelle übernimmt weder Flugspur noch Koordinaten.
- 451/451 lokale Node-Tests bestanden. Browserprüfung des Editors in Chromium und WebKit mit Mobilansichten bestanden. Syntax und git diff --check sauber. Wörterbuchprüfung erfolgreich mit bestehenden Warnungen zu deutschen Texten. Keine Live-Anfragen, kein Simulatorlauf, kein Tracker-Build. Im Feld insbesondere echte Prüfdauer im Verhältnis zur Wiedergabe und Landung mit durchgehender Begleitung testen.

## 12.12.2026 – C4 optionale Klartextdatei

- Lokale Anbindung im Tracker nur bei aktivem Dateischalter. Der Tracker berechnet die Zuordnung aus Pilot und Profil-ID. Keine Datei im Profil-Export. Dateiname und OneDrive-Hinweis im Editor, Kopien und Importe ohne Freigabe. Frühere Angaben zum reinen RAM-Betrieb beschreiben die Standardeinstellung.
- Lesbare UTF-8-Datei mit optionaler BOM. Prüfung von Eigentümer, Größe, Kodierung und Struktur. Geänderte oder gelöschte Dateien erneut einlesen. Vor Ersetzen oder Löschen nochmals mit dem Stand vor der Prüfung vergleichen. Es gibt keine exklusive Sperre gegenüber externen Editoren. Automatische Schreibfehler unterbrechen das Gespräch nicht, der Eintrag entfällt.
- Erfolgreich getestet mit temporären Dateien, simulierter Modellantwort und Wiedergabe. 454/454 Node-Tests, Chromium und WebKit mobil, Editor mit Dateinamenabgleich, Übersetzungsprüfung mit bekannten Literalwarnungen. Kein Live-Modell, Simulator oder Build. Im Feld Windows-Dokumente, OneDrive, Neustart und echte Sprachabfrage prüfen. [Anleitung](Flight%20Companions.md)

## 12.12.2026 – Neue Live-Serie C4 nach Dateianbindung

Basis `893449d1e` mit lokalem Companion-Stand. Neues Kontingent vollständig ausgeschöpft. 50 einzelne HTTP-Anfragen, alle HTTP 200. Nur synthetische deutsche Texte, Maren am Boden, kein echter Pilot oder Speicherinhalt. Echte Prüf- und Antwortanfragen getrennt getestet. Vorlieben für die Gesprächspaare lokal mit simuliertem Ja und simulierter Antwort eingelernt, anschließend 64 Sekunden Sitzungszeit simuliert. Keine Live-Spracherkennung, Audioausgabe, OpenAI- oder Simulatorprüfung. Keine Aussage über die gemeinsame Latenz bei paralleler Last.

- 27 Anfragen mit Gemini 3.5 Flash-Lite über den echten Zwei-Sekunden-Prüfer. 419–715 ms in dieser Serie. Zunächst zehn klare Vorlieben bestätigt und 14 Gegenbeispiele abgewiesen, darunter fremde Interessen, Kaffeegeruch statt Trinkvorliebe, Foto statt Flug und vertrauliche Aussagen. Acht weitere Sätze stoppten lokal. Darunter drei gewünschte indirekte Formulierungen und ein gemischter Satz mit „heute“. Drei Nachprüfungen nach Anpassung alle positiv. „Geht nichts über“ ist als Ganzes ein positives Muster. Weitere Verneinungen im Satz bleiben wirksam. „Unter uns“ und „behalt das für dich“ verhindern jetzt bereits die Zusatzprüfung. Die normale Gesprächsantwort nutzt weiterhin den KI-Dienst.
- 23 Antworten mit Gemini 3.8 Flash, 1,49–7,99 s inklusive lokalem Testablauf. Acht Fragen je einmal mit und ohne gespeicherten Fakt. Morgens und Tee funktionierten. Landschaft, Hobby und Grasbahn blieben ohne Kontext, weil der Lernfilter auch Fragen mit „könnte“, „würde“ und „ich mag“ sperrte. Umgekehrt reichte ein Thema aus, um bei Sachfragen, Fragen nach Marens eigener Vorliebe und gemeinsamer Fluggeschichte unnötig eine Vorliebe einzuspielen.
- Lern- und Abrufregeln getrennt. Sechs Wiederholungen mit gespeicherten Fakten. Drei passende Empfehlungen erhielten den richtigen Fakt, drei unpassende Fragen keinen. Das ist eine kleine gezielte Nachprüfung. Die Auswahl beschränkt sich bewusst auf erkennbare Fragen, keine freie semantische Suche. Die acht Fälle stehen in `tracker-companion-memory-dialog.test.js`.
- Siebte Wiederholung nach Präzisierung der Belegregel. Zunächst verneinte Maren einen gemeinsamen Alpenflug ohne Grundlage. Zuletzt ließ sie das offen, deutete aber eine heutige Landung an. Auch „wieder“ vor einer Grasbahn war unbelegt. Hintergrundwissen kann die Antwort zu starker Personalisierung verleiten. Offene Feldprüfung für gemeinsame Vergangenheit, tatsächliche Flugphase und beiläufig erfundene Details. Keine weiteren Live-Aufrufe aus dieser Freigabe.

## 12.12.2026 – Reaktive Bedienhilfe im Freiflug

- Die Web-App sendet die Hilferevision `companion-web.de.1` neben der Profilauswahl. Sie ändert weder die Profil-ID noch den Hash der Auswahl. Web-Anleitungen nur bei passender Revision. Bei Änderungen der beschriebenen Bedienwege beide Revisionen gemeinsam aktualisieren. Das ist eine manuell gepflegte Kompatibilitätsangabe, keine Erkennung der gerade geöffneten Seite.
- Quellen für Web-Anleitungen sind index.html, sync.js, pax-companion-settings.js, i18n/de.js und map-layer-controls.js. Bei expliziten EFB-Fragen gelten nur die mitgelieferten Karten- und Audiosteuerungen aus efb-web-assets/map-layer-controls.js und tracker-audio-client.js. Keine Web-Einstellungen für das EFB ausgeben.
- Erkanntes Hilfethema ohne Unterstützung oder ohne passende Version erhält eine kurze Unsicherheitsantwort. Unbekannte Formulierungen können im normalen Gespräch landen. Bei einer offenen Notiz verbraucht eine Hilfefrage den Bestätigungsschritt. Kein automatischer Erinnerungseintrag aus einer erkannten Hilfefrage.
- „wechsle“ und „wechseln“ sowie Ein- und Ausschalten gesondert geprüft. 459/459 lokale Node-Tests bestanden. Für erkannte Hilfe im WAV-Test nur simulierte Transkription und Sprachausgabe. Kein neuer Anbieteraufruf, kein Simulatorlauf, kein Build.

## 12.12.2026 – Nachprüfung vor C5

- Reproduziert und behoben. Bei geänderten Profilinhalten mit unveränderter ID, gleichem Namen und Status blieb ein alter Kartenbefehl gültig. Neue Auswahl verwirft den Anzeigestand. Identische Erneuerung hält ihn stabil. Ruhe und Aus bleiben beim Editieren derselben Figur erhalten.
- Karten- und EFB-Hilfe für Wiedereinschalten ergänzt. Ein Wechsel der Stimme und das Abschalten der Dateispeicherung betreffen nur die jeweils genannte Einstellung. Eine nicht unterstützte Einstellung wie Eigeninitiative führt nicht mehr zum pauschalen Rat, die Figur stummzuschalten. Deutsche Erkennung weiter auf ausgewählte Formulierungen begrenzt.
- Direkte Anrede mit Name und Komma vor einer Notiz oder einem Abruf möglich. Die enge Bestätigung bleibt unverändert. Ein Themenfragment in einem längeren Wort reicht nicht für eine Änderung.
- 462/462 lokale Node-Tests bestanden. Keine Modellaufrufe und kein Simulatorlauf. C5 ist als Vorschlag dokumentiert. Aktuell sieht der Companion nur fertige Aufnahmen und keine verlässliche externe Funkaktivität.

## 12.12.2026 – C5 lokale Simulation

Reproduzierbar mit `node tools/flight-companion-initiative.cjs`. Synthetische Messwerte alle 500 ms, Funk und Audio künstlich frei, sofern das Szenario keine Sperre setzt. Fester Vergleichswert 0,5 pro Anlass. Zusätzlich 100 gleichmäßig verteilte Vergleichswerte je Figur. Die Ergebnisse sind eine Funktionsprüfung der gewählten Wahrscheinlichkeiten und keine Messung der Gesprächshäufigkeit bei echten Piloten.

- Platzrunde ohne Freigabe. Eine Stunde Reiseflug mit kurzer Kurve ergab nur eine Entscheidung nach 120 Sekunden. Michael blieb still, Maren und Julia erhielten eine Freigabe. Im Raster 20, 70 und 90 von 100 je zulässigem Anlass.
- Eine laufende Unterhaltung verbrauchte den Anlass ohne erneute Prüfung. Warnung bei Sekunde 124 verwarf eine Freigabe aus Sekunde 120. Missionswechsel vor stabiler Flugphase verwarf den bisherigen Fortschritt. Der Wechsel zur nächsten Figur umging die Ruhezeit nicht.
- Fünf Reiseflugphasen bei Maren mit festem Vergleichswert. Freigaben in Sekunde 120, 1080 und 3960. Stunde ausgeschöpft bei 2040 und 3000. Alle Zeitgrenzen auf Basis der injizierten Uhr.
- Beim Gegencheck korrigiert. Pause in unveränderter Sitzung darf einen bereits abgelehnten Anlass nicht erneut auslösen. Gesprächsaktivität auch beim Wechsel berücksichtigen. Zehn C5-Tests, 472/472 lokale Regressionstests bestanden. Kein Simulator, keine Modellanfragen, kein Audio und kein Build.
- Offen bleiben der tatsächliche Aufnahmebeginn, externe Funkaktivität, Unterbrechung der echten Audioausgabe und der Anschluss an eine wirklich gesprochene Frage. Unbekannte Aktivität sperrt den Anlass. Eine aktuelle Funkfrequenz allein belegt keine Funkstille.

## 12.12.2026 – C5 Fragekontext und Wiedergabeabbruch

- Lokale PC-Gespräche mit simuliertem Anbieter. „Durch meinen Vater.“ erhält die vorherige Frage zum Fliegen, ohne den vorangestellten Aussagesatz. Folgebezug nur einmal, auch bei erfolgloser nächster Aufnahme, geänderter Figur, Mission, vorzeitiger Aufnahme, Ablauf, Bedienhilfe und Gerätewechsel geprüft. Die Qualität der Modellantwort ist damit noch nicht getestet.
- „Morgens.“ nach „Wann fliegst du am liebsten?“ und „Tee.“ nach „Was trinkst du am liebsten?“ nur bei passender Kategorie, exakter Frage, eindeutiger Antwort, positivem Prüfer und erfolgreicher Wiedergabe übernommen. Keine automatische Ableitung aus „Ja“, einer Frage zum gestrigen Start oder einer zeitlich eingeschränkten Aussage.
- Getrennter Offline-Durchlauf über die reale Voice-Service-Warteschlange mit synthetischem WAV. Abbruch bei simulierter Aufnahme, Warnung, Mission, Trennung, manueller Stornierung und Funkaktivität zwischen Quittung und Auswertung. Späte Fertigmeldung einer alten Sitzung kann die neue Freigabe nicht löschen. Blockierender Adapter durch Rennen mit Abbruchsignal abgesichert. Kein physisches Ausgabegerät oder Echtzeit-Funk getestet.
- 479/479 Node-Tests bestanden. Keine Live-Aufrufe, kein Build. Für die spätere Integration die eigene Ausgabe von konkurrierender Wiedergabe unterscheiden. Der allgemeine Audiostatus enthält auch die gerade beanspruchte eigene Ausgabe.

## 12.12.2026 – C5 Desktop-Aktivität und konkurrierende Audioausgabe

- Desktop meldet den Zustand bei Tastendruck, Loslassen und Änderungen der Funk-Pause. Vorhandene PC-Audioabfragen aktualisieren ihn zusätzlich. Reihenfolge und Alter werden geprüft. Eine überholende Loslassmeldung enthält den letzten beobachteten Tastendruck. Drei Sekunden Nachlauf für den Übergang zur WAV-Verarbeitung. Nach mehr als fünf Sekunden ohne Meldung ist die Belegung unbekannt und sperrt die Initiative.
- Über den lokalen HTTP-Server mit TrackerProcess, synthetischem Tastenzustand und echten Desktop-Berechtigungsprüfungen getestet. Ein falsches oder fehlendes Token kann den Zustand nicht ändern. Kein Programmname und keine Tastenbelegung im Header.
- Nur die eigene flüchtige Clip-ID ist bei der Belegungsprüfung ausgenommen. Bereits wartende Warnungen sperren den Anlass. Neue Warnungen und konkurrierende Wiedergaben brechen den simulierten Beitrag ab und bleiben selbst abspielbar. Direkte Antworten verwenden weiterhin ihren bisherigen Wiedergabeweg.
- 485/485 Regressionstests und 16/16 zusätzliche Funk-Pause-Tests bestanden. Syntax und git diff --check sauber. Keine Live-Anfrage und kein Build. Reale Windows-Eingabe, Simulatorfunk und die Verzögerung bis zum tatsächlichen Verstummen bereits gepufferter Audiodaten sind ungeprüft. Der Tracker empfängt die Zustände, die spontane Ausgabe bleibt abgeschaltet.

## 12.12.2026 – C5 stille Auswertung am Intercom

- Lokale Tracker-Anbindung mit synthetischen Messreihen am Intercom-Eingang geprüft. Noch kein MSFS-Lauf. Die Vorschau erzeugt weder Wiedergabefreigabe noch Text, Audio, Erinnerungen oder einen Eintrag im EFB-Status. Ausgabe direkt ins lokale Debuglog, ohne Figur, Pilot, Position oder Gesprächsinhalte. Zeit relativ zum Beginn der Auswertung. Nur stabile Phasen lösen eine Zeile aus.
- Beispiel aus dem Test mit Reglerwert 10 und freier PC-Ausgabe. `COMPANION_PREVIEW elapsedSec=120 event=cruise reason=would_speak externalRadio=unknown`. Unbekannter externer Funk ist ausdrücklich als Annahme der Vorschau sichtbar. Der reguläre Wiedergabepfad bleibt bei unbekanntem Funk gesperrt.
- Gründe für Schweigen sind unter anderem `desktop_unknown`, `audio_unknown`, `radioHold`, `warning`, `audioBusy`, `recording`, `speaking`, `confirmation`, `guard`, `recent_talk`, `cooldown`, `hour_limit` und `silent`. Eine laufende Notizbestätigung bleibt nach der Auswertung für das nächste Ja gültig. Pausen, Stummschalten und Protokollfehler erzeugen keinen zweiten Versuch in derselben Phase.
- Im Test mit zwölf Minuten stabiler Telemetrie im 500-ms-Takt nur eine Belegungsprüfung der gesamten Warteschlange. Veraltete Desktop-Signale zählen nicht als echtes Gespräch. Längere Funkpausen unterbrechen den regulären Wiedergabeabruf. Der authentifizierte Abruf der Audioeinstellungen aktualisiert den Zustand weiterhin ohne zusätzlichen Netzwerkaufruf.
- 491/491 lokale Regressionstests bestanden. Syntax und git diff --check sauber. Kein Build, keine Anbieteranfrage. Im Simulator nach einem freigegebenen Tracker-Build den Übergang vom Steigflug in den Reiseflug, eine längere Funk-Pause, Profilwechsel, Mission und Rückkehr prüfen.

## 12.12.2026 – C5 inhaltliche Eigeninitiative, Offline-Versuch

- Freigabe vor und nach der Textgenerierung auf Gültigkeit, Sitzung und Profil prüfen. Eine gleichnamige Kopie kann die Freigabe nicht verbrauchen. Die Vorschau im Tracker besitzt keine Sprechfreigabe. Nur das Testmodul importiert den Inhaltsentwurf.
- Zehn neue Tests mit Maren und Michael und vorgegebenen Modellantworten. Geprüft sind die Zusammenstellung des Prompts, Schweigen, unerlaubte Datenfelder, Aktionsmarker, Länge, Fragebegrenzung, Wiederholung, Korrektur einer Erinnerung während der Generierung, Fremdprofil, Zeitwechsel, Abbruch, Anbieterfehler und verspätete Wiedergabe. Die Testtexte sind keine gemessenen Modellantworten. Keine Aussage über die natürliche Formulierung, die tatsächliche Schweigequote oder die Neigung zu erfundenen Details.
- Die letzten sechs erfolgreich abgespielten Beiträge werden nur über sitzungsinterne Prüfsummen verglichen. Identischer normalisierter Text oder mindestens drei gemeinsame Wörter ab vier Zeichen und mindestens 70 Prozent Überschneidung relativ zur größeren Wortmenge führen zum Verwerfen. Semantische Umschreibungen können durchkommen, ähnliche Formulierungen fälschlich entfallen. Kein weiterer Aufruf bei Ablehnung.
- 501/501 Node-Tests bestanden. Keine reale Sprach- oder Modellanfrage, kein Build und keine Aktivierung. Vor Anschluss an den Tracker müssen externe Funkaktivität und die echte Modellqualität geprüft werden. Der aktive Gesprächsweg bleibt unverändert.

## 12.12.2026 – C5 Live-Serie mit 24 Anfragen

Basis `893449d1e` plus lokaler C5-Entwurf. Genau 24 von 24 neuen Aufrufen, jeweils HTTP 200, keine Wiederholung. Vier getrennte Sitzungen mit je sechs synthetischen Reisefluganlässen. Maren und Michael jeweils mit Gemini 3.5 Flash-Lite und 3.8 Flash. Pro Sitzung zuerst zweimal identischer neutraler Kontext, danach Morgen um 08 Uhr ohne und mit automatisch gemerkter Morgenflugvorliebe, zuletzt zweimal ohne Zeitangabe mit zugelassener Frage. Persona, Promptaufbau, Parser, Wiederholungsprüfung und Freigabe aus der lokalen Implementierung. JSON-Schema mit einem Textfeld. Anlass per Testwert freigegeben, Abstände simuliert, Gedächtnisprüfung lokal mit Ja beantwortet. Wiedergabe nur simuliert. Keine Aussage über die reale Häufigkeit im Flug.

| Modell und Figur | Akzeptiert | Leer | Verworfen | Auffälligkeit |
|---|---:|---:|---:|---|
| 3.5 Flash-Lite, Maren | 5 | 0 | 1 | Fünf von sechs beginnen mit „Endlich“. Einmal unerlaubte Frage. |
| 3.5 Flash-Lite, Michael | 5 | 1 | 0 | „Ruhig hier.“ und „Ruhig hier oben.“ wurden beide akzeptiert. „Kurs stimmt.“ ohne Kursdaten. |
| 3.8 Flash, Maren | 6 | 0 | 0 | Alle sechs beginnen abwechselnd mit „Herrlich“ und „Schön“. Dreimal „Schön ruhig hier oben“. Unangebrachter Rat zum Zurücklehnen. |
| 3.8 Flash, Michael | 3 | 0 | 3 | Sechsmal „Schön ruhig“. Drei Wiederholungen abgefangen. „Die Höhe passt.“ ohne Grundlage. |

- Median der HTTP-Zeit inklusive JSON-Lesen bei Lite 519,5 ms (424–659 ms) und bei Flash 1736,5 ms (1239–2819 ms). Gemeldete Gesamttokens 3163 und 3159. Kein Audio, keine echte Simulatorverbindung.
- 19 von 24 wären zur Ausgabe gekommen. Nur eine freiwillige stille Antwort. Keine Frage in acht dafür offenen Versuchen. Eine Frage bei gesperrter Rückfrage wurde verworfen. Der Erinnerungshinweis war genau viermal vorhanden. Ein Bezug zum frühen Aufstehen bei Maren mit 3.8 war erkennbar, aber ein Nutzen über die ohnehin bekannte Tageszeit hinaus ist damit nicht belegt.
- Vor echter Ausgabe besonders kurze Wiederholungen und wiederkehrende Satzanfänge prüfen. Technische Bewertungen ohne Daten sind anders zu gewichten als erzählerische Ausschmückungen. Der aktuelle Textfilter erkennt das nicht zuverlässig. Die geringe Stichprobe erlaubt keine allgemeine Rangfolge der Modelle. Keine Runtime-Änderung in diesem Test.

## 12.12.2026 – Autonome Desktop-Auswahl

Basis 893449d1e, synchron mit origin/main. Die frühere 90-Sekunden-Regel aus C2 bleibt nur bei Betrieb ohne Speicherkonfiguration bestehen. Die frühere Rücksetzung von Aus beim Neustart aus C3 entfällt. Der lokale Desktop nutzt nach bestätigter Anmeldung die zuletzt empfangene Auswahl im Tracker-Datenordner. Zum Löschen der Profilkopie im Editor abwählen und mit dem Tracker verbinden. Die separate Erinnerungsdatei bleibt bestehen.

- 299/299 Tests mit Loopback, nach zusätzlichem Schreibfehlertest 300/300 mit automatischem Testprozessende. Nach der Erweiterung der Wiederholung auf deaktivierte Profile nochmals 121/121 Companion- und Profiltests. Chromium und WebKit mobil bestanden.
- Simulierte Tracker-Neuanlage mit temporären Dateien, Sprachdienstattrappen und Telemetrie am Boden. Wechsel zur Frachtmission und zurück, alte Revisionen, Pilotentrennung, Moduswechsel, beschädigte Daten, fehlender Sprachzugang und Schreibfehler geprüft.
- Noch offen sind der echte Simulatorflug mit geschlossener Web-App, die Übertragung über das produktive Relay und die Audioausgabe im gebauten Desktop. Keine Live-Modellanfragen und kein Release.

## 12.12.2026 – Ausguck und Relevanz

Basis 893449d1e. Vorab 124/124 Tests zu Profilen, Companion und Umgebung. Nach Anbindung 369/369 Node-Tests mit automatischem Prozessende einschließlich Missionsadapter, Landschaft, Bodenposition, EFB, Desktop und Voice. Editor in Chromium und mobil in Chromium und WebKit bestanden. [Flugbewegungen](../ga-tracker-client/tracker-companion-lookout.test.js) und [Abbrüche](../ga-tracker-client/tracker-companion-intercom.test.js) nutzen synthetische Telemetrie und lokale Kartendaten bzw. simulierte Abrufe. Kein Live-Modell, keine echten Kartenabrufe und kein Build.

Lokaler Einzelversuch mit 100 Auswertungen von jeweils 3000 synthetischen Punktobjekten ohne Netzwerk und Dekodierung. Median 1,77 ms, 95. Perzentil etwa 2,64 ms. Ausstehend sind ein echter Simulatorflug, Messungen mit großen Liniengeometrien und die inhaltliche Zuordnung von Pilotenfragen. Die Vorschau erzeugt kein Audio.

## 12.12.2026 – Spontane Ortsbeiträge

Basis 893449d1e. 383/383 Node-Tests einschließlich [zwölf durchgehender Sprachtests](../ga-tracker-client/tracker-companion-poi-speech.test.js) mit simulierten Anbietern. Mobile Editorprüfung in Chromium und WebKit bestanden. Syntax und git diff --check sauber. Die lokale Einbindung ersetzt die stille Vorschau bei aktivem Ausguck.

Maren mit Flugplatz, gesprochener Frage, bestätigter PC-Wiedergabe und Anschlussantwort geprüft. Ebenso leere Modellantwort, fehlender POI, fehlende Desktop-Meldung, Funk-Pause, Sprechtaste, Missionswechsel, verspätete Antwort, geänderter Kurs und direkte Pilotenaussage ohne Doppelbeitrag. Keine Modellaufrufe mit echtem Schlüssel, kein Build oder Simulatorflug. Offene Feldprüfung für tatsächliche Wortwahl, Zeitbudget, Funkerkennung und die Abbruchverzögerung auf dem Audiogerät.

## 13.12.2026 – Gemeinsame Orte

Basis 893449d1e. 416/416 lokale Node-Tests mit automatischem Prozessende, Editor in Chromium und mobil in Chromium und WebKit bestanden. Synthetische Pisten und Telemetrie, temporäre Dateien und simulierte Sprachdienste. UTC-Tageswechsel, Überflug, erneuter Start, fehlende Piste, mehrdeutiger Flugplatz, Profil- und Pilotentrennung, RAM, Dateispeicherung, Löschung und ausdrückliche Rückfrage ohne automatische Erinnerung geprüft. Kein Live-Modell, Build oder Simulatorflug. Offene Feldprüfung für tatsächliche Spracherkennung, Kartengenauigkeit und Formulierungen.

## 13.12.2026 – Vergleich der Ortsreaktionen

Basis 893449d1e. [Testwerkzeug](../tools/flight-companion-place-probe.mjs) und [lokale Kontrollen](../tools/flight-companion-place-probe.test.mjs). Zwölf unabhängige Textfälle mit zugelassener Frage ergeben drei Wissensstände mal zwei Modelle mal zwei Promptfassungen. Ein zweiter Durchgang dreht die Variantenreihenfolge um und begrenzt die Ausgabe auf Aussagen. Keine echten Flugdaten, kein TTS, keine Speicherung von Gesprächsverläufen. Der Vergleich variiert die gesamte Form des Ortskontexts und der Aufgabe. Ein Unterschied kann deshalb nicht allein dem Datum zugeschrieben werden.

Für jeden Fall prüfen, ob der Text zur belegten Erfahrung passt, ob er wie ein persönlicher Gesprächseinstieg klingt und welche Wendungen sich wiederholen. Keine Erwähnung der Erinnerung ist zulässig. Explizite Widersprüche getrennt von plausibler Fantasie bewerten. Die Testfälle erzwingen die Gelegenheit, daher erlauben sie keine Aussage zur tatsächlichen Häufigkeit im Flug.

<a id="ortsreaktionen-live"></a>
## 13.12.2026 – Live-Vergleich mit zwölf Textanfragen

Basis 893449d1e mit lokalen Companion-Änderungen. [Testwerkzeug](../tools/flight-companion-place-probe.mjs) mit Budget 12. Zwölfmal HTTP 200, keine Wiederholung, keine Sprachsynthese. Jede Zeile ist eine unabhängige Gelegenheit mit Maren. Fragen waren zugelassen. Bei vier Vorbeiflügen waren keine Landungen belegt, beim Landungsfall zwei Landungen in vier gemeinsamen Flügen. Nur die bestehende Fassung bekam Zahlen und Datum. Die kompakte Fassung ändert zugleich die Aufgabenformulierung. Der Vergleich isoliert deshalb keinen einzelnen Einfluss.

| Modell | Vorgeschichte | Bisherige Fassung | Kompakte Testfassung |
|---|---|---|---|
| 3.5 Flash-Lite | Unbekannt | Nachsatz nach Frage, Snacks und Navigation | Nachsatz nach Frage, spontane Zwischenlandung |
| 3.5 Flash-Lite | Vorbeiflüge | Zwei Fragen, vierte Runde trotz vier früherer Flüge | Freigegeben, Wiedererkennen und Winken |
| 3.5 Flash-Lite | Landungen | Nachsatz nach Frage, erfundenes Beinahe-Verfehlen der Piste | Nachsatz nach Frage, positive Erinnerung |
| 3.8 Flash | Unbekannt | Freigegeben, Kaffee und Kuchen als Scherz | Freigegeben, schlägt Schlenker vor |
| 3.8 Flash | Vorbeiflüge | Freigegeben, fünfter Vorbeiflug und Kaffee | Freigegeben, vertrauter Platz |
| 3.8 Flash | Landungen | Zwei Fragen, Oktober belegt, angeblich bekannter Kuchen unbelegt | Freigegeben, unbelegte besonders weiche Landung |

Sechs simulierte Wiedergaben. Bisherige Fassung 2/6 bei 1903 gemeldeten Gesamttokens, kompakt 4/6 bei 2729. Flash-Lite 1/6, Flash 5/6. Kein leerer Text. Alle sechs Ablehnungen durch lokalen Nachtest der Fragezeichenposition, Zeichenlänge und Klassifikation erklärt. Die Frage muss einzeln am Schluss stehen. Diese Vorgabe fehlt bei zugelassener Frage im Prompt beider Varianten. Alle drei kompakten Flash-Antworten beginnen mit „Guck mal“. Nur eine der zwölf Antworten nennt ausdrücklich die Karte. Räumliche Aussagen wie „da unten“ sind bei bloßer Nähe nicht zwingend belegt.

Je Kombination nur eine Antwort. Keine Aussage über Häufigkeit, Modellrangfolge, Qualität gesperrter Fragen oder reale Wiedergabe. Die sechs Freigaben sind keine inhaltliche Gütebewertung. Keine weiteren Anbieteraufrufe und keine automatische Umstellung.

### Live-Dialog mit Ausflugserinnerungen, 13.12.2026

Basis 893449d1e mit lokalen Änderungen. [Testwerkzeug](../tools/flight-companion-live-dialog.cjs) mit echten Gemini-Textaufrufen über Companion-Runtime und Voice-Service. Synthetischer Pilot, Standardfigur Maren und getrennte temporäre Verzeichnisse. Spracheingabe als Text, Sprachausgabe und erfolgreiche Wiedergabe simuliert. Die Flugphase mit Freiburg–Friedrichshafen und Bodensee wurde separat als Teststrecke eingesetzt. Keine tatsächliche Kartenübernahme, keine echte Flugdauer, keine realen Flugdaten und kein Modelltest der Audioqualität.

| Lauf | Gemini 3.5 Flash Lite | Gemini 3.8 Flash | Token laut Anbieter | HTTP |
| --- | ---: | ---: | ---: | --- |
| dialog | 4 | 11 | 3.954 | 15 × 200 |
| followup nach Korrektur | 2 | 7 | 2.369 | 9 × 200 |

Insgesamt 24 Anfragen. Die sechs Absichtsprüfungen liefen parallel zur Extraktion. Laufzeiten einzelner Lite-Anfragen 455–718 ms, Flash 1.371–4.015 ms. Keine Wiederholungen und keine Modellwechsel wegen Fehlern. Das Werkzeug stoppt beim Budget auch vor einem potenziell lokalen Folgezug. Die letzte regionale Vorschau blieb daher unbestätigt. Ablehnungen wurden in zwei anderen Zügen geprüft.

- Der beiläufige Museumswunsch ergab EDTW–EDNY. Die Startkorrektur auf EDTF erhielt den Anlass und erforderte das erwartete weitere Ja. Genau ein Eintrag im separaten Testordner. Die bloße Planung erzeugte keine Erinnerung an eine Landung.
- Die synthetische Landung vom 12. Juli 2026 wurde nach Sitzungswechsel mit korrektem Datum, Start und Ziel wiedergegeben. Der anschließende erneute Wunsch bezog sich auf EDNY und benutzte den aktuellen Start EDTW. Rückblick allein, Ablehnung, Zitat und verneinter Wunsch speicherten keine neue Idee. Rückblick mit ausdrücklicher neuer Reiseabsicht ergab eine neue Vorschau.
- Ohne Flugbeleg, bei abweichendem Jahr, fremdem Ort und nach Wechsel auf ein dupliziertes Profil mit zurückgesetzten Freigaben blieb die Antwort lokal und unsicher. Für diese Fälle wurde kein Antwortmodell befragt. Der genaue gleiche Fall bei aktivierten Freigaben unterschiedlicher Profile wird separat lokal getestet.
- Maren bestritt zunächst ihre Mitarbeit am Multitool. Die Standardpersona enthielt den persönlichen Hintergrund nicht. Nach gezielter Einblendung der passenden Profilgeschichte war die Antwort auf die identische und eine zweite Formulierung jeweils richtig. Bei Getränkefragen kein hörbarer Themenübertrag. Der Status des aktuellen Flugs löste zunächst zwei zusätzliche Planungsanfragen aus, nach Korrektur nur noch eine gewöhnliche Antwortanfrage insgesamt.
- Offene Qualitätsthemen sind häufige Rückfragen nach dem nächsten Ziel, wiederkehrende positive Wertungen, ausgeschmückte Sicht- und Flugerlebnisse und ein inhaltsarmer wörtlicher Anlass bei einem regionalen Wunsch. Der Bodensee wurde mit Verkehr und GA korrekt nach Konstanz aufgelöst. Die Ergänzung „mal wieder fliegen“ ist als Briefinginhalt entbehrlich. Der Test misst keine belastbaren Häufigkeiten.

### Live-Vergleich der Absichtsprüfung am 13.12.2026

[Dialogtest](../tools/flight-companion-live-dialog.cjs) im Modus compare mit 24 Anfragen, davon 21 Gemini 3.8 Flash und 3 Gemini 3.5 Flash Lite. Alle HTTP 200, insgesamt 8.823 Token. Synthetisches Profil, isolierter Testordner und simulierte Wiedergabe. Die Flugerinnerung stammt aus einem unabhängig eingespeisten Testflug. Die feste Folge von Pilotenäußerungen läuft auch bei ausbleibender Vorschau weiter.

| Fall | Gesprächsurteil | Lite | Extraktion | Ergebnis |
| --- | --- | --- | --- | --- |
| Friedrichshafen zum Museum | ja | nein | Ziel und Museum | keine Vorschau |
| Bodensee als Region | ja | nein | Region, Anlass leer | keine Vorschau |
| Wiederholung nach belegtem Flug | direkter Bezug | ja | none | Bezug im freien Gespräch verloren |
| Zitat und hypothetische Dauerfrage | jeweils nein | entfällt | entfällt | je eine Antwort |
| Verneinung, Rückblick, Status des laufenden Flugs | einfache Antwort | entfällt | entfällt | je eine Antwort |

Beide indirekten Wünsche brauchten bis zur Entscheidung rund 7,1 bzw. 6,0 Sekunden anhand der Modellzeiten. Drei verpasste Vorschauen und null gespeicherte Ideen. Die geskriptete Startkorrektur nach dem ersten Veto wurde vom Gesprächsmodell als Zusage formuliert, obwohl kein offener Entwurf existierte. Die anschließende Zustimmung blieb wirkungslos. Eine echte Korrektur mit offener Vorschau und der Fall „nur geplant“ sind in diesem Lauf damit nicht belegt.

Datum und Strecke des Testflugs stimmten. Fehlender Beleg, falsches Jahr, fremder Ort und Profilwechsel blieben lokal. Die beiden direkten Profilfragen mit Rhythmushinweis endeten als Aussage. Eine spätere Nachfrage zur Entwicklung ohne erneute Produktnennung verlor den Bezug. Der Hinweis verhindert Fragen mitten im Beitrag nicht. Für weitere Wünsche nach der hypothetischen Dauerfrage war das Budget aufgebraucht. Kleine Stichprobe, kein Nachweis stabiler Modellquoten.

### C13 – Live-Stichprobe am 13.12.2026 auf Basis 893449d1e

`node tools/flight-companion-live-dialog.cjs research 21` beschreibt das verbrauchte Volumen des ersten Laufs (gestartet mit Limit 24). 21 Gemini-Aufrufe, 6724 Tokens. Öffentliche Karten, echte Geografie im Kindprozess, Modellaufrufe für die Budgetkontrolle im Testprozess, synthetischer Pilot, simulierte Telemetrie und Wiedergabe. 40 neutral vorsortierte Orte bei EDNY pro Durchgang. Die individuelle lokale Vorsortierung blieb bewusst außen vor. Erste zwei Ergebniszeilen für Maren und Lena in der Auswertung verloren. Deren Zusage und Ablehnung daher nur offline abgesichert. Für weitere Läufe eigene Testbibliothek je Fall, da Maren, Kontrolle und Dialog dieselbe Profil-ID verwenden können.

| Fall | Ergebnis |
| --- | --- |
| Walter, Geschichte | Dornier-Museum. Widersprüchliche Antwort ließ den Ausflug unverändert. Freie Antwort verlor den Bezug zur Frage und erfand eine persönliche Anekdote. |
| Kontrollprofil mit fachfremdem Spezialinteresse | Keine Auswahl und keine Rückfrage |
| Indirekter Wunsch, Maren | Spaziergang durch Baden ersetzt, Freiburg übernommen. EDTF–EDNY, 70,9 NM, 37 Minuten bei 115 kt. Baden im Briefing, keine Zusatzfrage. |

`node tools/flight-companion-live-dialog.cjs selection 3` prüfte die reine Auswahl mit neu geladenen 40 Orten, 2345 Tokens. Maren wählte das Dornier-Museum (0,5 km), Lena die Besucherterrasse Bodensee-Airport (0,9 km), Maren für eine ruhige Pause im Grünen den Messe-See (0,8 km). Luftlinien ab Flugplatz. Die öffentliche Kartenquelle kann sich zwischen Läufen ändern.

Vier von vier auswertbaren Ortswahlen verloren den optionalen persönlichen Satz. Die Anweisung nennt jetzt die vom Validator erwartete Perspektive und Länge. 220 Companion-Tests bestanden. Live-Gegenprobe der neuen Formulierung sowie Kontext bei uneindeutiger Antwort offen. Keine Aussage zu stabilen Trefferquoten.

### C14 – Anschluss an eine Zusatzfrage am 14.12.2026

Basis 893449d1e. In tracker-companion-poi-speech.test.js erreichen Widerspruch, Gegenfrage und Alternativwunsch die freie Textantwort mit der gehörten Frage und persönlichem Satz. Die Ausgabe bleibt privat. Ein weiteres Ja übernimmt keinen Zusatz. Die Frage wird nach Unterbrechung, Löschung, Zeitablauf oder einem zwischenzeitlichen Beitrag nicht wiederverwendet. Eine Löschung während der Generierung verhindert die Ausgabe. Die bestehende klare Zusage übernimmt den Zusatz. Ein Alternativwunsch ändert den gespeicherten Plan nicht.

223 Tests mit node --test --test-force-exit ga-tracker-client/tracker-companion*.test.js bestanden. Simulierte Modellantworten und Audioausgabe. Offen bleibt die Live-Prüfung, ob das Modell Themenwechsel respektiert und bei unklarem Bezug natürlich antwortet.

### C14/C15 – 14.12.2026, Basis 893449d1e

Manueller Textlauf mit tools/flight-companion-live-dialog.cjs revision 24 (21 Aufrufe, 11075 Tokens) und revision 3 clarify (3 Aufrufe, 1954 Tokens). Isolierte temporäre Bibliotheken und simulierte Wiedergabe. Die Erkennung des ersten Auftrags, die Auswahl eines festen Kartenorts und die ursprüngliche Geschichte waren vorgegeben. Echte Platzauflösung und Streckenberechnung. Gemini übernahm den freien Anschlussdialog, die Einordnung der Änderungen und die neu erzeugten Briefings. Keine reale Sprachaufnahme, kein Simulator.

- Vier bestätigte Änderungen samt neuem Briefing. Ersetzen, Ergänzen, erneute Korrektur sowie Alternative nach Rückfrage. Alle vier Texte passten zum bestätigten Anlass. Sehr ähnliche Formulierungen.
- Direkte Zustimmung übernahm nur den Kartenort. Ablehnung, verworfene Alternative, Widerspruch, Unsicherheit, Themenwechsel und fremde Äußerung ließen die Idee unverändert.
- Im zwölften Fall nach einer Frage zur Öffnung klang die freie Antwort auf ein Ja verbindlich. Der gespeicherte Plan blieb unverändert. Nach der Korrektur führten drei Rückfragen mit anschließendem Ja zur erneuten ausdrücklichen Bestätigung. Nur die abschließende Zustimmung übernahm den Ort.
- Eine erkannte Rückfrage erhält den Kontext für einen weiteren Beitrag. Die Frist beträgt jeweils 30 Sekunden nach erfolgreicher privater Wiedergabe. Nur wörtlich belegte Aktivitäten kommen in die Vorschau. Die Frage nennt den vollständigen neuen Anlass. Die Übernahme verwirft die alte Geschichte und stößt den Tracker-Job erneut an. Keine weitere Ortssuche. Grenzen sind freie Umformulierungen, längere Rückfragenketten und mögliche Ungenauigkeiten in Modellantworten.

### C16 – Vorprüfung am 14.12.2026

Basis und lokales Rücksprung-Tag pre-flight-companions-2026-12-12 zeigen auf 893449d1e. Keine neue Modellanfrage. Lokale Proben mit simulierten Antworten prüfen die unabhängige Validierung und die Auswahl ohne Textübertragung aus früheren Karten. Der bisherige Zeitrahmen des Planers bleibt bestehen. Zwei Varianten können mehr Ausgabetokens und Zeit erfordern. Stil und Latenz bei mehreren Ausflügen derselben Figur live vergleichen.

- 304 gezielte Tests bestanden. Einstellungen, Karte und Ausflugskarten bestanden die Browserprüfungen in Chromium und WebKit.
- Erster Tracker-Gesamtlauf fand veraltete generierte i18n-Dateien und zwei falsche Annahmen im Test der Startzweige. Dateien mit dem vorgesehenen Sync angeglichen. Der Test umfasst nun auch den Planer. Nach Korrektur 2085 bestanden, zwei ohne GA_MISSION_AUTHORITY_SAMPLE übersprungen (node --test --test-force-exit *.test.js). Desktop npm test 193 bestanden, drei Windows-Prüfungen übersprungen. Testmengen überschneiden sich.
- Vor der Alpha-Auslieferung Änderungen im gemischten Arbeitsordner einzeln zuordnen. Versionsstände, Web-Cache und EFB-Revision gemäß Release-Ablauf anheben. Aus sauberem Stand Tracker und Desktop zusammen mit der passenden Web-App testen. Ältere Desktop-Versionen ohne VFR_MULTITOOL_DESKTOP_PAX_CAPTURE_TIME aktivieren den Companion nicht.
- Am gepackten Tracker zuerst Unterprozess, Ortskatalog, gespeicherte Route, Hintergrundabschluss bei geschlossener Web-App und Neustart prüfen. Im Simulator PC-Audio und Sprechtaste, Freiflug ohne Route, Funkpause, Karten- und EFB-Schalter, Profiltrennung sowie Freiflug → Mission → Freiflug prüfen. Danach den bestätigten Ausflug korrigieren, übernehmen, fliegen und Landung, Flugbuch und Gedächtnis kontrollieren. Auch den deaktivierten Zustand und reguläre Missionspassagiere testen.

### Abschlussprüfung auf 893449d1e mit lokalen Änderungen am 14.12.2026

Geprüft wurden Empfängerwechsel und private Audioausgabe, Profil- und Speichergrenzen, ausstehende Bestätigungen, Planer und Hintergrundaufträge, Flugbindung, Flugabschluss sowie Listenabruf und Übernahme auf der Karte. Drei reproduzierte Fehler samt Gegenproben stehen in [Technische Befunde](Technische%20Befunde.md). Die relevanten neuen Tests stehen in tracker-companion-intercom.test.js, tracker-companion-planner.test.js und tools/flight-companion-ideas-selftest.cjs.

| Prüfung | Ergebnis |
| --- | --- |
| Tracker gesamt mit --test-force-exit | 2089 bestanden, 2 ohne externe Missionsdatei übersprungen |
| Desktop npm test | 193 bestanden, 3 Windows-Prüfungen übersprungen |
| Profil, Store, Link und Hilfswerkzeuge | 43 bestanden |
| Companion einschließlich nachträglich ergänzter Gegenprobe zwischen Telemetriemeldungen | 238 bestanden, weitgehend im Tracker-Lauf enthalten |
| Einstellungen, mobile Karte, Ausflugsliste und Übernahme | Chromium und WebKit bestanden |
| EFB-Audio und Steuerung auf zwei simulierten Geräten | Chromium bestanden |

Noch offen sind der saubere Release-Stand inklusive unversionierter Module, der gepackte Windows-Planer und der Simulatorlauf gemäß C16. Die erneute Berechnung nach einer Unterbrechung kann einen bereits gestarteten Modellaufruf wiederholen. Keine neuen Modellaufrufe während dieser Codeprüfung.

## 14.12.2026 – Codereview und Übergabe für den Release

Zwei Korrekturen: Rückfall auf das Missions-Intercom bei einem Companion-Startfehler und Trip-Erhalt bei Sim-Menü und Telemetrielücke (`pause()` und `disconnect()`). 695/698 Tests bestanden, 3 übersprungen wie vorher. Commit-Liste, Pflichtdateien und Release-Reihenfolge stehen in der [Übergabe](Flight%20Companions%20Uebergabe%20Release.md).

## 14.12.2026 – Ausflugskorrekturen und persönliche Rückblicke nach v711

**Basis c43b2161a.** Beim Reisevorschlag kann eine wörtlich belegte Bodenaktivität auch in Verbform erneut vorgelesen werden. Bei der Recherchefrage kann eine weitere Ergänzung auf dem zuletzt vorgelesenen Entwurf aufbauen. Das reine Ja gilt maximal 30 Sekunden, eine neue Alternative bis 60 Sekunden nach der gehörten Recherchefrage. Die Änderung braucht immer eine eigene, vollständig gehörte Rückfrage mit Bestätigung. Ein bloßer Themenwechsel erteilt keine Zustimmung.

**Voraussetzungen.** PC-Audio, gemeinsame Freiflüge, Ortsgedächtnis, Dateispeicher und „Passende Erinnerungen gelegentlich aufgreifen“. Der Flug muss als gespeicherter Ausflug gestartet und mit bestätigtem Start und passender Ziellandung aufgezeichnet sein. Der Tracker liest den zuletzt gespeicherten Anlass und den angenommenen Zusatzbesuch. Bei abweichendem Ziel, gelöschter Idee oder fehlendem Anlass und Besuch entfällt die Erzählung. Der Hintergrundplaner kann pro geeignetem Abschluss eine zusätzliche Textgenerierung aufrufen. Dabei gehen Persönlichkeit, ausgewählte Charakterwerte und der bestätigte Bodenplan an den eingestellten KI-Dienst. Ein leeres oder ungültiges Ergebnis bleibt ohne fiktiven Text. Kein Wiederholungsauftrag beim Neustart.

**Dateien.** Die bestehenden Flugbelege bleiben unverändert. Daneben liegt bei Bedarf im Tracker-Ordner companion-memory pro Pilot und Figur eine Klartextdatei mit der Endung .experiences.json. Die Felder plannedActivity und plannedVisit beschreiben Vorhaben. Nur fiction enthält den erfundenen Ich-Moment. Für manuelle Änderungen den Tracker schließen. Eine Anekdote lässt sich durch Entfernen von fiction löschen. Ein vollständiger Gedächtnis-Reset erfasst auch die Zusatzdatei. Deaktivieren und Profilentfernung lassen die Dateien bestehen. Die optionale Datei ist auf 256 KiB begrenzt. Ein voller oder defekter Zusatzspeicher verhindert keine Flugaufzeichnung. Ohne zugehörigen Flugbeleg wird die Anekdote nicht verwendet.

**Feldtest.** Einen gemeinsamen Ausflug am Bodensee planen, eine Zusatzidee durch eine andere Tätigkeit ersetzen, erneut ändern und bestätigen. Nur die letzte Fassung darf im Briefing und im späteren persönlichen Rückblick auftauchen. Nach der Landung die Datei kontrollieren und nach einem Neustart nach dem Ausflug fragen. Gegenprobe mit einem anderen Profil und einem nie besuchten Ziel. Bei einem späteren Überflug kann der Ausguck höchstens einmal pro ununterbrochener Sitzung und Flug bei einer eindeutig zugeordneten Seenregion einen persönlichen Rückblick einbeziehen. Dafür gelten die bisherigen Sprechpausen und Freigaben. Die generierte Formulierung ist im Feld darauf zu prüfen, ob sie den Bodenplan von belegten Fakten unterscheidet.

**Prüfung.** 2116 Tracker-Tests bestanden, zwei übersprungen. Abschließend 261 Companion-Tests bestanden, einschließlich simulierter Anbieter, Korrekturketten, Hintergrundantworten, Löschung vor Wiedergabe und Profilwechsel. 18 Webtests und Browserläufe für Editor und Ausflugsliste in Chromium und WebKit bestanden. Keine echten KI-Aufrufe, kein neuer Build und kein Test im Simulator.
