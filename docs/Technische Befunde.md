# Technische Befunde

Kurzübersicht für die bereichsübergreifende Auswertung. Pro Fund Datum, Kontext, Beobachtung und Konsequenz ergänzen. Messung und Vermutung trennen. Ausführliche Versuche bleiben im jeweiligen Fachprotokoll.

## 30.12.2026 · SAR im Dialog, Flüge mit echtem Gemini

Drei ganze Flüge und eine Nachprobe mit `tools/sar-dialog-live.mjs`, 56 Textabrufe, 4 Töne, Flash-Lite. Telemetrie und Szene nachgestellt, keine Simulatorprüfung.

| Bereich | Beobachtung | Konsequenz für weitere Bereiche |
|---|---|---|
| Werkzeuge | Alle Meldungen, Sektorwahl, Durchgeben und Beenden mit Rückfrage trafen das richtige Werkzeug. | Werkzeug plus fester Ergebnissatz trägt auch bei vagen Pilotensätzen. |
| Antwortzeit | 0,8 bis 3,4 s bis zum fertigen Text, je Abruf 0,5 bis 1,2 s. Stimme kommt dazu. | Zwei Abrufe je Meldung sind vertretbar. |
| Lagezeilen | Die freigegebene Nachricht stand im Auftrag, trotzdem hieß es zweimal „nichts Neues“. Der Zusatz „Mehr ist nicht bekannt“ und die ältere Verneinung im Verlauf zogen in diese Richtung. Nach positiver Formulierung stimmte die eine Nachprobe. | Neuen Stand als bekannt und sagbar benennen, keine einschränkenden Nachsätze. |
| Erfindung | Eine leere Stelle deutet das Modell in drei von vier Proben als „wohl Totholz“ oder „Reflex“. Ein Zusatz im Werkzeugergebnis half nicht und kam wieder heraus. | Hingenommen, die Wirkung bleibt richtig. |
| Kartendaten | `overpass-api.de` antwortete dem Skript mit 406, Ersatzserver teils 504. | Ob das auch Browser trifft, ist offen. |

## 12.12.2026 · Intercom, KI und Flugplanung · Basis 893449d1e

Belege in der [Companion-Prüfung](Flight%20Companions%20Pruefung.md), im [PAX-Gesprächsplan](Pax%20Conversation%20Plan.md) und unter [PAX-Aufgaben](Pax%20Tasks.md).

| Bereich | Beobachtung | Konsequenz für weitere Bereiche |
|---|---|---|
| Prompts | Lite nannte ohne Takt den Fluganlass in 10/12 Antworten. | Häufigkeit im Programm steuern, Beispiele in Testdaten belassen. |
| Kontext | Die Hinschau-Regel vorn verbesserte Lite in einer Probe von 13/18 auf 18/18. | Position einer Entscheidung separat testen. |
| Rollen | Maren stellte sich als Pilotin dar. Der Missionsrenderer unterstellte im Freiflug ein Ziel. | Rolle und bekannte Fakten explizit übergeben, Annahmen des Ausgangssystems prüfen. |
| Verlauf | Bei identischem Verlauf ergab die Frage vor der Historie eine Speicherabsicht, danach die richtige Antwort. | Aktuelle Eingabe klar absetzen. Ein Paar ist noch kein Zuverlässigkeitsnachweis. |
| Aktionen | Im Planungstest lagen bei Zitat und unklarer Zustimmung jeweils unterschiedliche Teilanfragen falsch. Ein leeres Vorschlagsfeld half nicht. | Konflikte vor Änderungen klären. Der bestehende Aufgabenabgleich ergänzt nur fehlende Aktionen. |
| Rückmeldung | Korrekte Aktionsklasse trotz falscher inhaltlicher Antwort oder angedeuteter Speicherzusage. | Gesprochenen Inhalt und tatsächliche Wirkung getrennt testen. |
| Laufzeit | Aufnahme erst bei Bewegung, Ende nach 20 Sekunden Stillstand nach Landung. Auch Audio hat eigene Sitzprüfungen. | Gesprächssitzung und Flugaufzeichnung getrennt testen. |
| Provider | Der Aufgabenplaner hängt von Gemini ab. Kurz- und Langverlauf unterscheiden sich je Modell. | Fähigkeiten und Kontext nach Modellwechsel erneut prüfen. |

## 12.12.2026 · Gedächtnis und Datenschutz

[Gedächtnisprobe](Flight%20Companions%20Pruefung.md) mit acht unabhängigen Flash-Lite-Textfällen, keine Simulatorprüfung.

| Bereich | Beobachtung | Konsequenz für weitere Bereiche |
|---|---|---|
| Speicherabsicht | 8/8 Zuordnungen korrekt. Ohne gelieferten Fakt räumte Maren die Wissenslücke ein. | Antworten nur auf tatsächlich verfügbare Daten stützen. Die Probe belegt keine zuverlässige automatische Faktenauswahl. |
| Datenschutz | Auf eine Bitte gegen Speicherung versprach die Figur, sich nichts zu merken. Die Klassifikation „Gespräch“ allein verhindert keine Aufnahme in den normalen Verlauf. | Speicherung und Verlauf technisch getrennt steuern. Keine Datenschutzgarantie aus einer Modellantwort ableiten. |
| Rollenprofil | Explizite Passagierrolle verhinderte in einer Probe den früheren Anspruch auf Flugerfahrung als Pilotin. „Fröhlicher Passagier“ klang wie eine Profilwiederholung. | Rollenfakten und Ton getrennt prüfen. |
| Löschen | Offline ließ sich ein gelöschter Fakt aus einer früheren Dialogkopie erneut in den Prompt bringen. | Auch Verlauf und offene Antworten entwerten. Vor dem Versand den Kontext frisch aufbauen. Bereits versandte Daten lassen sich damit nicht zurückholen. |
| Sitzungswechsel | Im lokalen Versuch sind alte Zugriffe nach Profilwechsel gesperrt. | Pilot und Charakter getrennt adressieren, laufende Antworten an Sitzung und Gesprächsrunde binden. |

## 12.12.2026 · Persona und Gesprächskontext

[Vier Vergleichspaare](Flight%20Companions%20Pruefung.md) mit Flash-Lite. Beide Varianten hielten die Passagierrolle und wiederholten die Toolgeschichte nach Themenwechsel nicht. Die strukturierte Variante deutete die Regenfrage zum Spaziergang als Flugwetter. **Rollenstabilität, Profilwiederholung und Themenbezug einzeln prüfen.** Ein längerer Rollenblock allein löst keine mehrdeutigen Rückfragen. Kein Befund zum produktiven Missions-Intercom.

## 12.12.2026 · Charakter- und Sprachidentität

[Profilkern und Tests](Flight%20Companions%20Pruefung.md) auf Basis 893449d1e.

- Die automatische Sprachwahl berücksichtigt den Namen. Der gemeinsame Voice-Core übernimmt voiceIdentity bei der Normalisierung nur für private_return. Für frei benennbare Figuren je Anbieter die Stimme ausdrücklich als voiceName übergeben. Im Tracker-Test mit simulierten Anbietern blieb die erste Wahl nach Umbenennung stabil. Ein Ausfall des Anbieters kann die Ersatzstimme verändern.
- Ein Namensschlüssel vermischt gleichnamige Profile. Im Test erhalten Kopien neue IDs, Bearbeitungen behalten ihre ID. Beim späteren Import Identitätskonflikte mit lokalen Profilen gesondert behandeln.
- Biografie und Supportrecht sind unabhängig. Marens Entwicklungsarbeit erscheint im Test nur bei gezielt angefordertem Hintergrund. Die technische Berechtigung wird separat übergeben. Profiltext ist keine Berechtigungsquelle.

## 12.12.2026 · Einstellungen, lokale Speicherung und Mobilgeräte

Belege im [Editor-Prüfprotokoll](Flight%20Companions%20Pruefung.md).

- getSyncId berücksichtigt auch die laufende Eingabe. Lokale Daten an die gespeicherte Piloten-ID binden und vor dem Schreiben auf ID- und Datenwechsel prüfen. Gastdaten getrennt behandeln.
- Auf LAN-HTTP kann crypto.randomUUID fehlen. UUID-v4-Ersatz mit getRandomValues im lokalen Test geprüft.
- Globale Ops-1940-Labelstile greifen auch in neue Dialoge ein. Feldoptik lokal begrenzen. App-Zoom und die sichtbare Bildschirmhöhe gesondert testen.
- WebKit unterschritt im Touchtest bei 320 px und 30 Prozent Zoom trotz Mindesthöhe die angestrebten 44 px bei vier Selects. Explizite Höhe und lokale Darstellung behoben den Befund in Chrome und WebKit.
- Der Übersetzungsprüfer lädt die Sprachdateien in i18n. Nur im Editor registrierte Texte sieht er nicht.

## 12.12.2026 · Freiflug-Sitzung und Intercom

[C2-Prüfung](Flight%20Companions%20Pruefung.md) auf Basis 893449d1e.

- Der Voice-Service kann unter VOICE_TEXT den Inhalt gesprochener Antworten protokollieren. Im Versuch läuft derselbe Service ohne Logger und ohne Speicherdatei. Vor der echten Anbindung auch Audioausgabe und Desktop-Diagnose auf Textkopien prüfen.
- Der Desktop-Endpunkt übergibt das fertige WAV, Testmodus und Mikrofonmesswerte. Ohne Sitzungskennung vom Aufnahmebeginn kann eine Aufnahme nach einem PAX-Wechsel die falsche Figur erreichen. Empfänger vor der Aufnahme festlegen und bei der Übergabe erneut prüfen.
- Nur beim Eingang neuer Flugdaten auf Abbruch zu prüfen reicht bei Verbindungsverlust nicht. Während laufender Antworten zusätzlich Datenalter und Missionsstatus prüfen. Eine fehlgeschlagene Statusabfrage sperrt die Ausgabe.
- Eine zuvor geöffnete Profilsammlung kann nach Abschalten in einem anderen Tab veraltet sein. Vor Übergabe den aktuellen Speicherstand und den Piloten erneut prüfen.

## 12.12.2026 · Wechsel im Desktop-Intercom

- Die Empfängerprüfung nach der Spracherkennung kann bereits einen anderen Missionslauf sehen. Auch die automatische Rückfrage bei fehlgeschlagener Erkennung muss an den ursprünglichen Lauf gebunden bleiben.
- Der Mikrofonvorlauf kann älter als der Tastendruck sein, besonders nach einer Unterbrechung der Audiozufuhr. Den frühesten tatsächlich enthaltenen Block berücksichtigen. Gleicher Name oder erneute Auswahl desselben Profils stellt die alte Sitzung nicht wieder her.
- Ein separater Sprachdienst allein schützt nicht vor dem gemeinsamen Audiocache. Temporäre Aufträge beim Speichern ausschließen und die Wiedergabefreigabe bei Abbruch entziehen. Ein lokaler Player kann gepufferten Ton noch bis zur nächsten Prüfung ausgeben.
- Die alte Desktop-App kennt den Aufnahmebeginn nicht. Die Fähigkeit muss auf beiden Seiten vorhanden sein. [Tests und Grenzen](Flight%20Companions%20Pruefung.md).

## 12.12.2026 · Gemeinsame Bedienung auf Karte und EFB

- Ein Wechsel der Freiflugbegleitung ändert die Audioeinstellungen nicht. Eine eigene Statusversion verhindert, dass ein altes Paket bei identischer Audiorevision einen überholten Zustand anzeigt. Nach dem Abschalten die Versionsmarke ohne Profildaten beibehalten.
- Automatisches Wiederholen nach Versionskonflikt könnte einen anderen PAX treffen. Beim Wechsel die aktuelle Auswahl anzeigen und eine neue Bedienentscheidung abwarten. Der [Zwei-Geräte-Test](Flight%20Companions%20Pruefung.md) prüft beide Richtungen.
- Bedienelemente erst bei verfügbarem Status anlegen. So bleibt das bisherige Menü auf älteren Trackern unverändert. Die Zeitsteuerung nutzt die Tracker-Uhr und den bestehenden Aktualisierungszyklus.

## 12.12.2026 · Gegenprüfung vor dem persönlichen Gedächtnis

- Desktop-Diagnose und Sprechtaste verwendeten unterschiedliche Warteschlangen. Ein ersetzter Warteplatz konnte der nächsten erkannten Frage die falsche Aufnahme zuweisen. Die Diagnose verwendet jetzt die Kennung vom Speichern und prüft das gesendete WAV vor der Zuordnung. Diagnose bleibt optional und unabhängig vom Gedächtnis.
- Die Web-App konnte zwischen dem Prüfen des verbundenen Piloten und dem Öffnen der Bibliothek einen Kontowechsel übersehen. Beim Öffnen den erwarteten Eigentümer prüfen und die gelesene Revision mit der Auswahl abgleichen. Der Regressionstest wechselt das Konto bei identischen Revisionen.
- Für Bestätigungen zu lokalen Fakten den konkreten Entwurf an den laufenden Dialog binden. Ablehnung, Zeitablauf, Vergessen und Sitzungswechsel entwerten die Freigabe. Ein fehlgeschlagener Dateiaustausch darf keinen Erfolg melden. [Prüfung](Flight%20Companions%20Pruefung.md)

## 12.12.2026 · Sprachbestätigung und private Clips

- Eine positive Absichtsklassifikation ist keine Einwilligung in die konkrete Änderung. Erst die Wiedergabequittung schaltet die einmalige Rückfrage frei. Ein früh gestartetes, später abgearbeitetes „Ja“ zählt nicht. Auch den Mikrofonvorlauf berücksichtigen.
- Die Auswahl eines Audioziels allein begrenzt den direkten Abruf fertiger Clips nicht. Bei persönlichen Notizen zusätzlich die Desktop-Berechtigung beim Lesen prüfen und bei Gerätewechsel die Wiedergabe sperren.
- Synthetisches Testaudio muss zur Textlänge passen. Die vorhandene Plausibilitätsprüfung verwarf eine lange Äußerung in einem einsekündigen Test-WAV korrekt. Im Test die Aufnahme auf vier Sekunden verlängert. Keine Änderung der Spracherkennung. [C4-Prüfung](Flight%20Companions%20Pruefung.md).

### 12.12.2026 – Kontext im Freiflug

- Ein nachlaufender Prüfer darf weder die Antwort blockieren noch nach der Wiedergabe Erinnerungen eintragen. Das Ergebnis wird nur beim erfolgreichen Abschluss derselben Gesprächsrunde am PC ausgewertet.
- Verneinungen mit Einschränkungen können eine Vorliebe bestätigen. „Ich mag Tee nicht ohne Milch“ darf den Eintrag nicht löschen. Bei mehrdeutigen Aussagen bleibt er unverändert.
- Ein aufgezeichneter Flug kann auch durch Positionswechsel enden. Für gemeinsame Erlebnisse zusätzlich Landungsgrund und Startzeit relativ zur aktuellen Sitzung prüfen. [Prüfung](Flight%20Companions%20Pruefung.md)

### 12.12.2026 – Editierbare Erinnerungsdateien

- Der Windows-Dokumente-Ordner kann auf OneDrive zeigen. Bei Klartextdateien im Profil vorab kenntlich machen. Das Web-Profil besitzt keinen direkten Zugriff auf Dateien des Tracker-PCs.
- Ein atomarer Dateitausch schützt allein nicht vor dem Überschreiben einer externen Korrektur. Den Stand vor der parallelen Prüfung bis zur Übernahme vergleichen. Freie Textänderungen getrennt von automatischen Modellhinweisen behandeln. [Dateiprüfung](Flight%20Companions%20Pruefung.md)

### 12.12.2026 – Lernen und Abrufen im Intercom

- „Welche Landschaft könnte mir gefallen?“ ist eine gute Abruffrage, obwohl „könnte“ beim Lernen auf Unsicherheit deutet. Die beiden Entscheidungen separat prüfen. Auch den tatsächlich gesendeten Kontext auswerten. Antworten ohne Erinnerung können zufällig die richtige Vorliebe nennen.
- Ein gemeinsames Stichwort reicht für persönliche Hinweise nicht aus. „Sonnenuntergang“ führte bei einer Physikfrage zur Erwähnung der Morgenflugvorliebe. Vor einer Übergabe prüfen, ob eine Vorliebe des Piloten gefragt ist.
- Fehlende Erinnerung lässt den Verlauf offen. Auch nach einer entsprechenden Klarstellung im Prompt können beiläufige Aussagen zur heutigen Landung erfunden sein. [Live-Serie mit 50 Anfragen](Flight%20Companions%20Pruefung.md)

### 12.12.2026 – Bedienhilfe ohne wiederkehrende Promptvorschläge

- Für wenige bekannte Bedienwege reicht eine lokale Antwort zwischen Spracherkennung und Sprachausgabe. Die Erkennung muss auch die gewünschte Richtung unterscheiden. Die erste Fassung beantwortete „Gedächtnis ausschalten“ mit der Aktivierung. Korrigiert und mit Gegenfällen getestet.
- Eine Hilfefrage während einer offenen Bestätigung muss die alte Rückfrage verbrauchen, damit ein späteres „Ja“ nichts mehr speichert. [Prüfung](Flight%20Companions%20Pruefung.md)

### 12.12.2026 – Nachprüfung der Companion-Steuerung

- Ein unveränderter Anzeigename belegt keinen identischen Profilinhalt. Bedienversion bei inhaltlicher Änderung erneuern, regelmäßige identische Meldungen ausnehmen.
- Bei einer Bedienfrage entscheidet der Gegenstand der Änderung. „Stimme wechseln“ ist kein Profilwechsel. Bei Notizen vollständige Themen statt Teilstrings prüfen. [Nachprüfung vor C5](Flight%20Companions%20Pruefung.md)

### 12.12.2026 – Anlass und Zeitgrenzen für Eigeninitiative

- Schon die Entscheidung verbraucht eine Reiseflugphase. Wiederholte Chancen bei jedem Messwert würden auch zurückhaltende Figuren fast sicher zum Sprechen bringen. Kurze Kurven, Pausen und einzelne Datenlücken dürfen den Anlass nicht neu erzeugen.
- Bei wechselnder Figur bleiben nur die Zeitgrenzen beim Piloten. Die einmalige Freigabe verfällt bei einem Wechsel. Fehlende Angaben zu Funk, Aufnahme oder Warnungen sperren die Freigabe. [C5-Simulation](Flight%20Companions%20Pruefung.md)

### 12.12.2026 – Fragekontext und Unterbrechungen

- Nur die Wiedergabequittung öffnet den einmaligen Fragekontext. Die erste Folgeaufnahme verbraucht ihn bereits vor der Erkennung. Die Frage darf weder einen Notizauftrag noch eine Bestätigung ersetzen.
- Ein Abbruchsignal allein beendet das Warten auf eine blockierende Wiedergabe nicht. Den Abbruch als eigenen Abschluss behandeln und verspätete Ergebnisse an die konkrete Freigabe binden. Bei späterer Kopplung die eigene Ausgabe aus der allgemeinen Belegtmeldung herausnehmen. [C5-Prüfung](Flight%20Companions%20Pruefung.md)

### 12.12.2026 – Sprechtaste und Audiobelegung

- Das fertige WAV trifft erst nach Loslassen ein. Lokale Zustandsmeldungen können in umgekehrter Reihenfolge eintreffen. Daher Sequenz, Zeit und letzten Tastendruck übertragen und bei bestehenden PC-Audioabfragen erneut prüfen.
- Eine globale Belegtmeldung umfasst auch die eigene laufende Ausgabe. Für die Eigeninitiative nur die genaue flüchtige Clip-ID ausnehmen. Eine inaktive Funk-Pause schließt unüberwachte externe Audioquellen nicht aus. [Prüfung](Flight%20Companions%20Pruefung.md)

### 12.12.2026 – Stille Auswertung im Freiflug

- Die Abfrage des nächsten Clips pausiert bei Funk-Pause. Der weiterhin laufende authentifizierte Abruf der Audioeinstellungen eignet sich als zweiter Transport derselben Zustandsmeldung.
- Die Tastenzustände reichen zur Fortschreibung der Gesprächsruhe. Den vollständigen Audio-Bestand erst bei einem Anlass oder einer offenen Freigabe prüfen. Fehlende Meldungen von echter Sprachaktivität unterscheiden.
- Für hypothetische Entscheidungen eine eigene Ausgabe ohne Wiedergabefreigabe verwenden. Unbeobachteten externen Funk ausdrücklich kennzeichnen. [C5-Prüfung](Flight%20Companions%20Pruefung.md)

### 12.12.2026 – Spontane Beiträge im Offline-Versuch

- Für eine vorbereitete Äußerung sind sowohl die Sitzungskennung als auch die Profil-ID relevant. Freigabe nur einmal verwenden. Eine während der Generierung korrigierte oder entfernte Vorliebe vor der Wiedergabe erneut prüfen.
- Wiederholungen erst nach bestätigter Ausgabe zählen. Unterbrochene Fragen öffnen keinen Gesprächsanschluss. Der Wortvergleich erfasst keine sinngleichen Umschreibungen. [C5-Prüfung](Flight%20Companions%20Pruefung.md)

### 12.12.2026 – Ortsbezug für Companion-Beiträge

- Die Distanzgrenze für spontane Anlässe darf direkte Pilotenbezüge auf weiter entfernte, bekannte Objekte nicht blockieren. Im Offline-Versuch getrennt geprüft. Die 99 lokalen Companion-Tests einschließlich fünf neuer Bewertungstests bestanden. Der Versuch erwartet vollständige Objektlisten je Zeitschritt. Bei fehlenden Objekten oder über fünf Sekunden Lücke verfällt der Zustand. Für die spätere Anbindung Teilabdeckung und verspätete Spracherkennung berücksichtigen.

- [App-Auswahl](../pax-companion-link.js) wird periodisch erneuert. [Tracker-Intercom](../ga-tracker-client/tracker-companion-intercom.js) verwirft sie nach 90 Sekunden. Für autonomen Betrieb die dauerhafte Auswahl von der kurzlebigen Gesprächssitzung trennen. Nur die Frist zu entfernen würde weder den Neustart noch veraltete Freigaben lösen.
- [POI-Verweildauer](../mission-poi-task-core.js#L205) ist mit Zielhöhe und Missionsfortschritt verknüpft. [Orbit-Auswertung](../mission-survey-core.js#L491) erwartet einen Sollradius. Für den Companion Nähe über Zeit und überstrichene Winkelsektoren aus Telemetrie als weiche Hinweise auswerten. Ein Vorbeiflug oder eine Platzrunde belegt kein Interesse.

- Der [automatische Abruf](../ga-tracker-client/tracker-mission-execution-adapter.js#L1881) hängt am Missions-Pax. Der Freiflug-Companion braucht eine eigene Aktivierung des vorhandenen Umgebungsspeichers unabhängig von Route und Kartenansicht. Die Aktualisierung greift nach 700 m Bewegung oder 20 s bei eingehender Telemetrie. Für spontane Beiträge nur fertige Daten auswerten, da lookup fehlende Kacheln nachlädt.

- [Umgebungsspeicher](../ga-tracker-client/tracker-surroundings.js) kennt benannte Burgen im Nahbereich und Gewässer sowie Flugplätze im Fernbereich. Entfernte Kacheln werden verdrängt. Für die Streckenvorschau abschnittsweise lesen und den aktuellen Umgebungsspeicher schonen. Die Umwandlung garantiert keine dauerhafte Objekt-ID. Ein Kartenlabel belegt weder Sichtkontakt noch Größe.
- [Freiflugaufzeichnung](../ga-tracker-client/tracker-free-flight-recorder.js) liefert Endposition und Abschlussgrund. Der Companion erhält bisher keine eindeutige Platzzuordnung. Eine gemeinsame Landung erfordert zusätzlich einen verlässlich zugeordneten Platz und die Teilnahme derselben Figur. Das Flugende kann zeitlich nach dem Aufsetzen liegen.

### 12.12.2026 – C5 Live-Test zu Gesprächseinstiegen

- Bei sehr kurzen Aussagen reichen oft schon zwei Wörter für eine hörbare Wiederholung. Die bisherige Mindestzahl von drei gemeinsamen längeren Wörtern verfehlt solche Paare. Bei längeren Sätzen kann der Einstieg gleich bleiben, obwohl der Gesamtvergleich wenig Ähnlichkeit zeigt.
- In 24 gezielt ausgelösten Versuchen schwieg das Textmodell einmal freiwillig. Die Entscheidung über die Häufigkeit sollte weiter lokal fallen. Unbelegte Aussagen über Kurs oder Höhe gelangten durch den Filter. [Ergebnisse nach Modell und Figur](Flight%20Companions%20Pruefung.md)

### 12.12.2026 – Freiflug ohne laufende Web-App

- Die Frist von 90 Sekunden entfällt für den Desktop mit lokalem Auswahlspeicher. [Speicher](../ga-tracker-client/tracker-companion-selection.js) und [Intercom](../ga-tracker-client/tracker-companion-intercom.js) übernehmen ausschließlich das validierte Standardprofil, Hilfestand, Revision und Bedienzustand. Beim Abwählen bleibt die Revisionssperre gegen ältere Browser erhalten. Leere oder fremde Sitzungen werden nicht fortgesetzt.
- Aus dem Editor muss eine Abwahl den Tracker erreichen. Auch diese Nachricht wird bei bestehender Verbindung gedrosselt erneut übertragen. Identische Nachrichten schreiben die Datei nicht neu. Bei Schreibfehler bleibt Aus sofort wirksam, der Tracker versucht nach 30 Sekunden beim nächsten Status- oder Telemetrietakt erneut zu speichern. Bei Neustart vor erfolgreichem Schreiben kann noch der alte Stand gelten.
- Kartenschalter bleiben an die Tracker-Instanz gebunden. Ein Neustart lädt den Modus, verwirft alte Bedienbefehle und wartet auf aktuelle Simulatordaten. Die Ruhefrist ist ein absoluter Zeitpunkt.

### 12.12.2026 – Stiller Ausguck im Freiflug

- Ein gerader Vorbeiflug kann einen großen Peilungswechsel erzeugen. Für den Kreisbonus braucht es zusätzlich eine gleichgerichtete Änderung des Flugwegs und einen annähernd konstanten Abstand. Der Anflugbonus benötigt eine Kursänderung mit Annäherung. Daraus folgt keine gesicherte Absicht des Piloten.
- Bei Teilabdeckung pausiert die Wertung fehlender Objekte höchstens fünf Sekunden, ohne eine Rückfrage auf sie aufzulösen. Ein Test deckte auf, dass beim Wiederauftauchen nach Ablauf der Frist der alte Wert noch übernommen wurde. Die Prüfung erfolgt nun auch bei der Rückkehr. Positionssprünge und längere Zeitlücken verwerfen die Flugspur.
- Nur fertig geladene Elemente lesen. Abrüche erfassen auch ausstehende Kacheln in der Warteschlange. Die Missionsinstanz bleibt separat. Ab 60 Grad Breite reduziert der Ausguck die Radien beim Start wegen der Kachelzahl. Jenseits von 85 Grad bleibt er aus.
- Grenzen der Kartendaten bleiben relevant. Gewässernamen können gleichlautende Orte zusammenfassen. Ein Label kann weit vom Ufer liegen. Gebetsstätten haben keine sichere Konfessionszuordnung. Die kurzfristigen Kennungen eignen sich nicht als Flugbuchbeleg. Keine Aussage über Sichtbarkeit oder eine gemeinsame Landung.

### 12.12.2026 – Vom Ausguck zum gesprochenen POI-Beitrag

- Ein Reiseflug ohne Ortsanlass verbraucht keine Freigabe. Der Ausguck aktualisiert alle zwei Sekunden und hält das Ergebnis zwischen Telemetriepaketen vor. Sonst würde das nächste Paket nach 500 ms den eigenen Beitrag abbrechen. Kategorie und Interessenbezug reichen als kurzer Modellkontext. Die Objektkennung bleibt lokal.
- Pilotenaussagen anhand der Position und Blickrichtung beim Aufnahmebeginn auswerten. Bei später Erkennung muss das Objekt noch aktuell sein. Bei unvollständiger Kachelabdeckung keine Zuordnung allein über die Kategorie. Die Namenssuche ist ein Wortlautabgleich. Gleichnamige Orte und fehlerhafte Transkriptionen bleiben Grenzen.
- Eine eigene Wortmeldung braucht PC-Audio und aktuelle Desktop-Signale. Die Funk-Pause erfasst nur konfigurierte Quellen. Der normale Intercom-Antwortweg behält sein Audioziel. Ein Test erwartete dort zunächst fälschlich das PC-Privileg und prüft nun beide Wege separat.

### 13.12.2026 – Pilotenerwähnung und Eigeninitiative

- Der [Ausguck](../ga-tracker-client/tracker-companion-lookout.js) ermittelt den Bezug bereits aus der Aufnahmesituation. Das spätere Setzen auf 100 hatte keinen Einfluss auf diese Zuordnung. Der anschließende Filter verwarf den Spitzenreiter, ohne einen anderen Kandidaten zu prüfen. Auch bereits entschiedene Kategorien konnten andere Orte verdecken.
- Die Erwähnung sperrt jetzt nur das konkrete Objekt für eigene Beiträge während der Begegnung. [Gegenprobe](../ga-tracker-client/tracker-companion-lookout.test.js) mit einer Burg bei 100 und einem See bei rund 65 Punkten. Die Burg scheidet sofort aus, der See behält seinen Wert. Der Dialog erhält weiterhin nur die passende Objektart. Eine mehrdeutige Folgefrage bleibt offen.
- [Sprachtests](../ga-tracker-client/tracker-companion-poi-speech.test.js) mit zwei Orten bestätigen drei Minuten Abstand nach dem Gespräch und 30 Sekunden nach einer abgelehnten Entscheidung. 386/386 lokale Regressionstests bestanden, Basis 893449d1e. Keine Live-Modellaufrufe. Die Wirkung der Abstände im Simulator bleibt zu prüfen.

### 13.12.2026 – Geografisches Gedächtnis und Ortsbezug

- Das Flugende liegt nach dem Ausrollen, unter Umständen an einem anderen UTC-Tag. Die [Tests](../ga-tracker-client/tracker-companion-places.test.js) trennen daher Bodenkontakt, Pistenabgleich und bestätigten Flugabschluss. Bei mehreren nahen Plätzen, Lücken oder Wiederabheben bleibt die Landung unbelegt. Echte Pistenabdeckung und Platzabstände im Simulator gegenprüfen.
- Der Interessenwert belegt keinen Sichtkontakt. Nur feste, benannte Kartenpunkte werden gezählt. Der Schlüssel verwendet Art, Kartenname und gerundete Position. Umbenennungen oder Verschiebungen können einen neuen Eintrag ergeben. Bei Gewässern reicht ein gemeinsamer Name nicht. Aktuell kein dauerhaftes Wiedererkennen dieser Flächen und Linien.
- Eine [Sprachgegenprobe](../ga-tracker-client/tracker-companion-poi-speech.test.js) zeigt den Ortsanschluss nach abgespielter Aussage. Nach Abbruch, Ablauf oder fremdem Thema bleibt er leer. Ein während der Erzeugung entfernter Ortsbeleg sperrt die Ausgabe. Die Freigabe für Distanz allein aktiviert keine Ortsaufzeichnung. Getrennte Freigabe pro Profil, PC-Audio und Sitzung prüfen.

### 13.12.2026 – Gesprächsqualität bei Ortsbezug, Kontrollversuch

- Der [Vergleich](../tools/flight-companion-place-probe.mjs) stellt Maren am selben synthetischen Flugplatz drei Wissensstände gegenüber. Die laufende Fassung nennt bei Erinnerungen Datum und Anzahl. Die alternative Testfassung beschreibt nur die belegte Beziehung. Die Persona bleibt gleich. Promptlängen in Zeichen bei unbekannter Vorgeschichte 943/916, bei Vorbeiflügen 1067/976 und bei Landungen 1062/927. Daraus folgt noch kein Qualitätsvorteil.
- Fünf absichtlich unbelegte oder widersprüchliche synthetische Antworten wurden vom Ausgabeweg akzeptiert, eine leere Antwort führte zu Schweigen. Der Parser prüft Format und Form, keine faktische Übereinstimmung. Das ist eine Gegenprobe mit vorgegebenen Texten, keine Fehlerrate realer Modelle. Beim Modellvergleich erfundene Landungen, unbelegtes erstes Mal und Sichtkontakt gesondert beurteilen.
- 178 lokale Tests bestanden. Keine automatischen Wiederholungen im Testwerkzeug. Keine Änderung am produktiven Prompt.

### 13.12.2026 – Zwölf echte Gemini-Textantworten zum selben Flugplatz

- [Live-Vergleich](Flight%20Companions%20Pruefung.md#ortsreaktionen-live) mit zwölf erfolgreichen Anfragen. Der Prompt ließ Fragen offen. Der Parser akzeptiert höchstens eine Frage am Ende. Vier Antworten mit Nachsatz und zwei mit mehreren Fragezeichen scheiterten ausschließlich daran. Alle zwölf waren gültiges JSON, kurz genug und laut Sprachfilter unauffällig. Die notwendige Form im Prompt nennen und mit dem Anschluss einer einzelnen Frage zusammen testen.
- Ein erfundenes Beinahe-Verfehlen der Bahn scheiterte nur am Nachsatz. Eine erfundene besonders weiche Landung wäre ausgegeben worden. Beide Varianten erhielten lediglich einen Landungsbeleg. Bei spontaner Wiedererkennung den belegten Vorgang von Marens heutiger Reaktion trennen. Die Qualität der Landung ist unbekannt. Keine Sperrliste aus Einzelformulierungen ableiten.
- Bei Flash 3.8 begannen alle drei kompakten Antworten gleich. Die kürzere Variante brauchte in dieser Stichprobe mehr Gesamttokens. Vor Umstellung weitere unabhängige Fälle sowie reine Aussagen prüfen. Keine Laufzeitänderung.

### 13.12.2026 – Aufsetzen und Pistenmittellinie

- [Gegenprobe](../tools/flight-companion-touchdown.test.cjs) mit zwei Bodenkontakten (−480 und −95 ft/min). Der [gemeinsame Rekorder](../mission-flight-recorder-core.js#L208) übernimmt den letzten Wert. Die Spur behält in diesem Fall zwei Markierungen. Fehlender Wert ergibt hier −20 aus der normalen Vertikalgeschwindigkeit, ein gelieferter Nullwert bleibt null. 2,3 g im Flug und 1,15 g beim Kontakt ergeben als Flugmaximum 2,3 g. Keinen dieser Summenwerte ungeprüft als Qualitätsurteil speichern. Rekorder und Missionsverträge unverändert.
- Derselbe Punkt 9 m neben der Achse liefert im [Bodenmodul](../ga-tracker-client/tracker-ground-spot.js) für eine Linie runwayM 9, für eine Fläche distM 0 und runwayM null. Das ist eine gültige Zugehörigkeitsprüfung. Für die Abweichung braucht es eine separate Achse. Bei 60 kt liegen in einem 500-ms-Takt rund 15,4 m Flugweg, was keine gleich große Querabweichung bedeutet.
- [MSFS 2024 Touchdown-Variablen](https://docs.flightsimulator.com/msfs2024/retail/programming-apis/simvars/aircraft-simvars/aircraft-miscellaneous-variables/) liefern die letzte Kontaktposition in Radiant. [SimConnect RUNWAY](https://docs.flightsimulator.com/msfs2024/flighting/programming-apis/simconnect/api-reference/facilities/simconnect_addtofacilitydefinition/) bietet Mittelpunkt in Grad, Richtung und Abmessungen. Die installierte node-simconnect-Bibliothek enthält die Facility-Methoden für das genutzte Protokoll 5. Noch kein Feldnachweis zu Aktualität, Referenzpunkt, Winkelbezug und Übereinstimmung mit Add-on-Pisten.
- 31 lokale Tests einschließlich vier isolierter Gegenproben bestanden. Keine echte Simulatorverbindung. Die geometrische Studie verwendet bereits umgerechnete lokale Meter und einen synthetischen Winkeltest. Sie ersetzt keine Kalibrierung.

### 13.12.2026 – Experimentelle Freiflugmessung im Flugbuch

- [Analyse und Gegenproben](../ga-tracker-client/tracker-landing-analysis.test.js) zeigen, dass nach zwei schnellen Kontakten ein verspäteter Positionswechsel zum ersten gehören kann. Bei noch ungeklärtem Vorgänger innerhalb von 1,5 s bleibt der Folgekontakt ohne Zuordnung. Ohne geänderte plausible Position und frische Normalgeschwindigkeit keine Rate aus VS oder Gesamtflug-G ableiten. Identische echte Raten können dadurch fehlen.
- [Bahnabfrage](../ga-tracker-client/tracker-landing-runways.js) nutzt [SimConnect AIRPORT und RUNWAY](https://docs.flightsimulator.com/msfs2024/flighting/programming-apis/simconnect/api-reference/facilities/simconnect_addtofacilitydefinition/). Erst nach vollständiger Antwort der nahen Plätze auswerten. Bei Kreuzung oder unpassender Bewegungsrichtung keine Mittellinie anzeigen. Provisorische Filter sind 5 km Platzradius, maximal acht Plätze, 30° Richtungsdifferenz und 8 s Antwortfrist. Die Länge schließt versetzte Schwellen ein. Position ab Bahnanfang ausweisen.
- [Integrationstest](../ga-tracker-client/tracker-free-flight-runtime.test.js) prüft die Messung zwischen zwei Recorder-Takten bis zur Upload-Nutzlast einschließlich Missionswechsel. Nur erster und letzter Kontakt plus Anzahl begrenzen das Zusatzfeld unter dem bestehenden Eintragslimit. Lokaler Test mit synthetischer Telemetrie und simulierten Facility-Paketen, kein Nachweis der Messgenauigkeit im laufenden Simulator.

### 13.12.2026 – Nachprüfung der Freiflugmessung

- Drei vor der Korrektur fehlschlagende Gegenproben. Bei früherer Position und späterer Aufsetzrate wurde die Rate verworfen oder einem schnellen Folgekontakt zugeordnet. [Analyse](../ga-tracker-client/tracker-landing-analysis.js) wartet bis 750 ms ab Bodenkontakt bei identischer Position. Bei überlappender unklarer Rate bleibt der Wert aus. [Tests](../ga-tracker-client/tracker-landing-analysis.test.js) prüfen auch einmalige Bahnabfrage und Positionswechsel.
- Der [Freiflug-Checkpoint](../ga-tracker-client/tracker-free-flight-recorder.js) verlor bei Neustart alle Kontakte. Jetzt wird die Zusammenfassung bei Änderungen mit mindestens einer Sekunde Abstand zwischen Sicherungen mitgeschrieben. [Neustarttest](../ga-tracker-client/tracker-free-flight-recorder.test.js) nutzt das lokale Journal. Verlust zwischen letztem Schreibvorgang und Absturz weiter möglich.
- Missionsbeginn zwischen zwei Recorder-Takten konnte vor dem Reset eine Messung auslösen. [Laufzeittest](../ga-tracker-client/tracker-free-flight-runtime.test.js) deckt Missionsstart mit sofortiger Trennung ab. Kontakt und Nachmessung prüfen die Missionszuordnung zusätzlich. Ungültiges Bodensignal unterbricht die Messung.
- Veraltete Verbindungen und ausstehende [Bahnabfragen](../ga-tracker-client/tracker-landing-runways.js) beim Abbau bereinigt. Synthetische Binärpakete durch den installierten node-simconnect-Decoder geprüft. Insgesamt 453 lokale Tests bestanden. Echte Paketfolge, Winkelbezug und Centerline-Genauigkeit im MSFS bleiben offen.

### 13.12.2026 – Feldtestdiagnose und gemeinsame Landungen

- Das Flugbuch konnte fehlende Werte zeigen, ohne den Ausfallgrund zu erkennen. [Kontaktmessung](../ga-tracker-client/tracker-landing-analysis.js) schreibt lokale LANDING_SAMPLE-Zeilen für Kontakt, Position, Rate, Bahn und Ausfälle. Der [Bericht](../tools/landing-report.cjs) ordnet auch verspätete Bahnantworten über die Kontaktzeit zu. Er liest nur die strukturierten Zeilen. Keine zusätzlichen Standortdaten, Profilkennungen oder Gespräche in diesen Zeilen. Das übrige Debug-Log kann sensible Inhalte enthalten.
- Gegenprobe über den asynchronen Tracker-Logger und die Kommandozeile mit synthetischem Kontakt ergab −180 ft/min, 3 m links, 228 m ab Bahnanfang. Keine Kalibrierung im Simulator. Rotation, Abbruch oder eine noch ausstehende Antwort können unvollständige Zeilenfolgen hinterlassen.
- [Ortsgedächtnis](../ga-tracker-client/tracker-companion-places.js) kannte bislang nur den Kartenzeitpunkt und beim späteren Vorbeiflug nur das Datum der letzten Landung im Gespräch. Der Tracker übergibt zusätzlich die letzte Kontaktzeit. Bei mehr als einer Sekunde Differenz oder explizit fehlendem Kontakt zählt nur die Begegnung. Bei passendem Kontakt gilt dessen UTC-Datum, auch bei Tageswechsel. Datum eines späteren Besuchs separat verfügbar. [Intercom-Gegenprobe](../ga-tracker-client/tracker-companion-poi-speech.test.js) mit 3,2 s Abweichung bestätigt den eingeschränkten Kontext. Zeitliche Übereinstimmung allein beweist keine Platzidentität. Bestehende Prüfung auf eindeutigen Kartenplatz und Bahn bleibt erforderlich.
- 457 lokale Tests bestanden. Feldprüfung von Messwerten, Kartenabdeckung und Zeitfenster weiterhin offen.

### 13.12.2026 – Eigeninitiative je Profil und gleich bewertete Orte

- Die [bisherige Entscheidung](../ga-tracker-client/tracker-companion-initiative.js) unterschied nur die Wahrscheinlichkeit. Auch gesprächige Profile hatten höchstens zwei Versuche je Stunde. [Profilkern](../pax-companion-profile-core.js) liefert jetzt dieselben Stufen für Tracker und Editor. Stufe 7 behält die vorherigen Grenzen. Neue Maren-Vorlagen starten bei 9. Bestehende Werte bleiben gespeichert, ab Stufe 8 können mehr kostenpflichtige Aufrufe entstehen.
- [Synthetische Versuche](../ga-tracker-client/tracker-companion-initiative.test.js) prüfen alle elf Stufen, gleitendes Zeitfenster und Profilwechsel. Bei 100 gleichmäßig verteilten Ziehungen erhielt Maren 90 Freigaben, in der simulierten Platzrunde keine. Keine Aussage über die reale Zahl gesprochener Beiträge.
- Gleiche POI-Werte am Maximum 100 ließen die Eingangsreihenfolge entscheiden. [Ausguck](../ga-tracker-client/tracker-companion-lookout.js) nutzt bei Gleichstand zusätzlich freigegebene gemeinsame Besuche, Manöver und Interessen. Ein lokaler Rangzwischenspeicher vermeidet Dateizugriffe je Objekt und Bild. Externe Dateiänderungen können die Reihenfolge bis zu 30 Sekunden beeinflussen. Vor Ausgabe wird die Ortsinformation erneut geprüft. Zurücksetzen, neue Besuche und Sitzungsende verwerfen gespeicherte Ränge.
- 461 lokale Tests bestanden. [Editorprüfung](../tools/flight-companion-settings-selftest.cjs) mit Chrome sowie mobilen Chromium- und WebKit-Ansichten erfolgreich. Keine Live-KI-Anfragen. Gesprächsdichte im echten Freiflug noch zu beurteilen.

### 13.12.2026 – Flugideen aus dem Intercom

- Die allgemeine Platzsuche getAirportData in app.js kann bei fehlender Kennung einen Geocoder-Treffer liefern. Für Flugideen verwendet das [Hauptmenü](../pax-companion-ideas.js) die bestehende Katalogsuche mit exaktem Code oder eindeutigem Namen bzw. Ort. Mehrdeutige oder unscharfe Angaben bleiben offen. Bestehende Suchfunktionen unverändert.
- [Dialogtests](../ga-tracker-client/tracker-companion-memory-dialog.test.js) mit simulierten Gemini- und OpenAI-Antworten prüfen parallele Freigabe, vollständige Zitate, fehlende Plätze, Rückfrage, doppelte Ideen, vorzeitiges Ja, Abbruch, Profilwechsel und Missionswechsel. Eine ausdrückliche Bezugnahme verwendet nur die letzte freigegebene Frage für die Extraktion. Das Ja zur Speicherung ändert die aktuelle Route nicht.
- [Relay-Test](../ga-tracker-client/tracker-companion-intercom.test.js) prüft Profil und Revision sowie die Sperre während einer Mission. [Browserprüfung](../tools/flight-companion-ideas-selftest.cjs) mit lokalen Katalog- und Relay-Daten in Chrome und WebKit, 320 bis 1280 Pixel, deutsche und englische Anzeige. Die Karte nutzt den vorhandenen Direct-To-Ablauf mit simulierten Anzeige- und Wetterfunktionen. Beim Wechsel von Pilot oder Mission entfernt die App die bisherigen Karten aus dem DOM.
- 481 lokale Tests bestanden. Keine bezahlten Modellaufrufe und kein Live-Relay oder Simulator. Noch zu prüfen sind Spracherkennung deutscher Platznamen und Kennungen sowie vollständiger Austausch über reale Tracker- und App-Versionen.

### 13.12.2026 – Gemeinsamer Ausflug im Intercom

- Ortsnamen können auch Kliniklandeplätze treffen. Der [Katalogtest](../ga-tracker-client/tracker-companion-destinations.test.js) mit echten Projektdaten ergibt für MEP Winzeln EDTW, Freiburg EDTF, Friedrichshafen EDNY und am Bodensee EDNY, für SEP am selben Bezugspunkt EDTZ. Platzart vor Namensauswahl filtern. Der Regionspunkt ist eine Näherung. Die Klasse allein belegt keine geeignete Pistenlänge. Derzeit elf Bezugspunkte, keine freie geografische Auflösung beliebiger Regionen.
- Pilotenzustimmung zu einem gehörten Wunsch ist noch keine Freigabe für eine konkrete Strecke. [Durchlauf](../ga-tracker-client/tracker-companion-poi-speech.test.js) mit simulierter Sprache und realem Katalog prüft spontanen Seeanlass, leere Liste nach erster Zustimmung und Speicherung erst nach vorgelesener Strecke. [Dialogtests](../ga-tracker-client/tracker-companion-memory-dialog.test.js) prüfen Korrektur samt Anlass, geändertes Preset und Vorrang von Gedächtnisaufträgen. Private Erinnerungshinweise bleiben außerhalb des Wunschbezugs.
- Ein Flugzeugwechsel ändert die Profilrevision nicht. Die [Übertragung](../pax-companion-link.test.js) vergleicht deshalb zusätzlich die bereinigten Platzfilter. Ein noch nicht geladenes Preset darf das Abschalten der Begleitung nicht verhindern. Browser prüfen vor der Übernahme erneut.
- 489 lokale Tests bestanden, dazu Editor und Ausflugsanzeige in Chromium und WebKit. Keine Live-Modellaufrufe. Offen sind Erkennungsqualität und Fehlalarmrate bei freier Sprache, Feldtest im Simulator sowie Ladezeit und Verfügbarkeit der beiden Katalogdateien in der gepackten Tracker-Version.

### 13.12.2026 – Korrektur der Platzwahl und aktiver Ausflug

- Die zuvor beschriebene MEP-Priorisierung war eine zusätzliche Regel im Companion. [Platzfilter](../airport-type-filter.js) speichert die Häkchen zentral unter ga_mission_airport_type_filters_v1 ohne Preset-ID. Die [Platzsuche](../ga-tracker-client/tracker-companion-destinations.test.js) nutzt jetzt exakt diese Auswahl und sortiert Umkreisziele nach Entfernung. Mit Verkehr und GA ergibt sich am Bodensee für SEP und MEP EDTZ. UL-only ist möglich. Der zentrale Filter blieb unverändert.
- Direct-To setzte das Briefing in der App, der Companion erhielt weiterhin die Information eines unbekannten Ziels. [Browserprüfung](../tools/flight-companion-ideas-selftest.cjs) prüft nun Übergabe und Abmeldung beim Routenwechsel. Der [Intercom-Test](../ga-tracker-client/tracker-companion-poi-speech.test.js) prüft die tatsächliche Strecke, Anlass aus der gespeicherten Idee, keine Details im Smalltalk, Zieländerung, ungültige Zuordnungen, Wechsel zur Mission und Ablauf. Separater temporärer Kontext schützt die Persona vor wiederkehrenden Briefingtexten.
- 490 lokale Tests und Browserprüfungen in Chromium und WebKit bestanden. Keine bezahlten Modellaufrufe. Offen sind das Verhalten indirekter Gesprächsbezüge mit realer Sprache sowie der Langzeittest mit Hintergrundbrowser, Relay und Simulator. Nach zwei Minuten ohne Erneuerung muss die Route erneut übernommen werden.

### 13.12.2026 – Flugbindung und spontane Reaktion am Ausflugsziel

- Die Frist von 120 Sekunden galt bisher auch bei laufendem Simulator. Die erste gültige Telemetrie bindet den Ausflug jetzt an den Tracker. [Integrationstest](../ga-tracker-client/tracker-companion-poi-speech.test.js) mit 722 Sekunden simulierter Flugzeit ohne Browsererneuerung prüft die spontane Reaktion am Bodensee, späteren Zielabruf und das Entfernen nach der Landung. [Gegenprobe](../ga-tracker-client/tracker-companion-intercom.test.js) prüft den Ablauf ohne Telemetrie.
- Der [Freiflugrekorder](../ga-tracker-client/tracker-free-flight-recorder.js) meldet reset sowohl beim Warten am Boden als auch bei verworfenen kurzen Flügen. Der Companion unterscheidet beides über die beobachtete Flugphase. Keine Änderung der Flugbuchlogik.
- [Katalogtest](../ga-tracker-client/tracker-companion-destinations.test.js) prüft Zielplatz gegen Nachbarplatz, unbekannten See und einen entfernten Zielplatz. Der spontane Zielbezug nutzt die bestehende POI-Freigabe höchstens einmal. Kein zusätzlicher Prompt mit privatem Gesprächsanlass.
- 493 lokale Tests sowie Browserprüfungen in Chromium und WebKit bestanden. Keine Live-Modellaufrufe. Langzeittest mit realem Simulator, geschlossenem Browser und Tracker-Build steht aus.

### 13.12.2026 – Rückblick und neuer Ausflugswunsch

- Der bisherige gemeinsame Freiflugfakt belegte nur eine gerundete Distanz. Ein gespeicherter Vorschlag und eine einzelne Platzbegegnung belegen keine geflogene Strecke. Die [Abschlussprüfung](../ga-tracker-client/tracker-companion-outings.test.js) trennt angenommenen Plan, tatsächlichen Start und letzte Landung. Der Rekorder kann erst drei Sekunden nach dem Abheben aktiv werden. Die Prüfung toleriert dafür bis zu fünf Sekunden einschließlich Telemetrietakt.
- Aussagen über frühere Ausflüge können dieselben Reisewörter wie neue Wünsche enthalten. Der [Dialogtest](../ga-tracker-client/tracker-companion-memory-dialog.test.js) prüft den Rückblick nach einem Sitzungswechsel ohne Planungsaufruf sowie eine anschließende Wiederholung mit aktuellem Start und eigener Bestätigung. Der [Speichertest](../ga-tracker-client/tracker-companion-memory.test.js) prüft beide Freigaben, Pilot- und Profiltrennung, andere Schreibwege und Reset.
- 497 lokale Tests und Editor- sowie Ausflugsprüfungen in Chromium und WebKit bestanden. Keine bezahlten Modellaufrufe. Offen bleiben umgangssprachliche Mischformen, mehrdeutige Ortsnamen und die Gegenprobe mit realen Landedaten.

### 13.12.2026 – Ausflugslimit und fehlende Erinnerungen

- Das Abschneiden nach 24 Einträgen war eine lokale Implementierungsentscheidung. Die Antwort bekommt höchstens einen Treffer. [Speichertest](../ga-tracker-client/tracker-companion-memory.test.js) prüft 40 Einträge einschließlich des ersten nach erneutem Öffnen. Eigenes Größenbudget von 128 KiB für outings schützt das bisherige Budget der Notizen und Orte. 1.000 Beispieldatensätze mit vierstelligen Kennungen und Bodensee belegen formatiert 109.021 Bytes.
- Zuvor gelangte auch eine erfolglose Suche mit allgemeinen Verhaltenshinweisen zur freien Antwortgenerierung. Ob das Modell tatsächlich erfunden hätte, wurde nicht live getestet. [Dialogtest](../ga-tracker-client/tracker-companion-memory-dialog.test.js) mit absichtlich falscher Modellantwort prüft sieben Frageformen mit ausgeschaltetem und leerem Gedächtnis, jeweils nur Synthese. Eine abweichende Startkennung bei gleichem Ziel ergibt ebenfalls keinen Streckenbeleg.
- 499 lokale Tests bestanden. Keine bezahlten Aufrufe. Offene Gegenprobe sind freie Formulierungen und Transkriptionsvarianten mit realer Sprache.

### 13.12.2026 – Codeprüfung vor den Live-Tests

- [Profilspeicher](../pax-companion-store.test.js) erhöhte die Tracker-Revision bei jeder Bibliotheksänderung. Schon das Bearbeiten einer anderen Figur konnte den aktiven Ausflug beenden. Nur eine geänderte Auswahl oder eine Änderung des aktiven Profils erzeugt jetzt eine neue Revision. Der Schreibkonflikt zwischen Tabs wird weiter am vollständigen Speicherstand geprüft.
- [Intercom-Dialog](../ga-tracker-client/tracker-companion-memory-dialog.test.js) konnte eine Bestätigung für den vorigen Ausflug oder eine frühere Notiz nach einem Streckenwechsel annehmen. Das war auch nach Slew, zwischenzeitlicher Änderung des Platzfilters oder einem Wechsel vom PC auf eine andere Ausgabe und zurück möglich. Kontextwechsel verwerfen alte Bestätigungen. Ein neuer direkter Auftrag mit „Bitte“ erhält eine neue Vorschau.
- Die Dateiprüfung vor der Sprachausgabe deckte Orts- und Streckenerinnerungen ab, aber weder abgerufene Notizen noch automatisch eingebrachte Vorlieben. Zwei Tests entfernen den Eintrag während der Text- bzw. Audioerzeugung. Veraltete Antworten erreichen die Wiedergabe nicht mehr.
- Beim fehlgeschlagenen Ersetzen der Ausflugsliste blieb eine temporäre Datei liegen. Die Gegenprobe simuliert eine gesperrte Zieldatei. Die ursprüngliche Liste bleibt erhalten und der fehlgeschlagene Entwurf wird aufgeräumt.
- [Eigeninitiative](../ga-tracker-client/tracker-companion-poi-speech.test.js) behielt verbrauchte Themen über zwei aufgezeichnete Flüge in derselben Sitzung. Beim Abschluss wird die Themenauswahl freigegeben. Mindestabstände und Stundenlimit bleiben bestehen.
- [Ausflugserinnerung](../ga-tracker-client/tracker-companion-outings.test.js) verwendete bei ausdrücklich genanntem Jahr den jüngsten Ortstreffer unabhängig vom Jahr. Jetzt zählt das UTC-Jahr des Bodenkontakts. Mehrere verschiedene Jahreszahlen bleiben ungeklärt.
- [Ausflugskommandos](../ga-tracker-client/tracker-companion-intercom.test.js) lasen den Missionsstatus nach der abgesicherten Aktualisierung erneut ungeschützt. Bei fehlendem Status werden Kommandos abgelehnt und nach Wiederherstellung wieder angenommen.
- Basis 893449d1e. 13 neue Gegenproben scheiterten vor den Korrekturen. Der abschließende Lauf bestand alle 716 Tests der ausgewählten lokalen Suiten, dazu Editor, Kartenmenü und Ausflugsübernahme in Chromium und WebKit. Syntaxprüfung der Companion-Module und git diff --check ohne Befund. Keine Live-Modellaufrufe und kein Simulator oder gepackter Tracker im Test.

## 13.12.2026 · Feldtest Tracker v708, POI-Inspektion mit Intercom · Basis 893449d1e

Tracker-Log und Desktop-Funk-Log eines Testflugs, ausgewertet ohne Codeänderung. Zur gleichen Zeit lief die
Freiflug-Intercom-Arbeit im selben Ordner.

| Bereich | Beobachtung | Beleg | Konsequenz |
|---|---|---|---|
| Mikrofon (Desktop) | 5 von 17 Tastendrücken lieferten exakt Null. Danach öffnete der Desktop das Gerät neu, erst der nächste Druck ging durch. | `MIC_SILENT` nur bei „Virtual Desktop Audio“. Der Windows-Standard wechselte um 13:58 vom Headset auf das VR-Gerät. Am 11.12. mit USB-Headset 0 Fälle. Nach einem Neuöffnen dauert der erste Druck 0,8–1,3 s (`micWaitMs`). | Liegt am VR-Audiogerät bzw. am Wechsel des Standardgeräts, nicht an Tracker oder KI. Offen: festes Gerät statt „Standard“ wählen und prüfen, ob die Fälle verschwinden. |
| Mikrofon (Desktop) | Im Leerlauf öffnet der Desktop das Gerät alle 5 min neu (`silent_stream`). | VR-Mikrofon und Headsets mit Rauschsperre liefern im Leerlauf echte Nullen. | Gegenprobe offen: Macht das Neuöffnen im Leerlauf das VR-Mikrofon kurz taub? |
| Intercom-Inhalt | Der Pax nannte Inspektionskamera und Tablet in 5 von 11 Antworten und die Außentemperatur in 3 von 11, meist ohne Bezug zur Frage. | Der Intercom-Prompt enthält immer `Ladung: …` und `… °C draussen` als Lagezeile. Der wörtliche Verlauf (bis 12 Wechsel) wiederholt die eigenen Erwähnungen. | Gleiches Muster wie beim Befinden am 09.12.: Als „Wenn er danach fragt“-Zeile sank die Quote dort von 4–5/10 auf 0/10. Vorschlag: Ladung und Temperatur ebenso nur auf Nachfrage. Betrifft alle Missionsarten mit Intercom, deshalb erst nach Freigabe. |
| Antworttabelle | `PAX_ANSWER_TABLE status=failed` dreimal in diesem Lauf. Am 11.12. war sie `ready`. | Das Log nennt keinen Grund (kein Rohtext, keine Parser-Ursache). | Gesprächsknöpfe fallen auf den Live-Prompt zurück, keine Wirkung für den Piloten. Ursache erst mit Diagnosezeile klärbar. |
| Abbruch | Auf die Abbruch-Ankündigung des Piloten (Wind 20 kt bei etwa 100° zur Bahn) widersprach der Pax deutlich. | Die Antwort kam aus der Missionsdringlichkeit der Persona. | Hängt an Rolle und Autorität des Piloten (vertagtes Thema Werkzeuge/Rollen). Vom User vorerst hingenommen. |
| Abschied | Der vorbereitete Abschiedstext endete mit „POI-Auftrag wurde nicht abgeschlossen..“, mit doppeltem Punkt und einem Status-Satz als Ladungsname. | `MISSION_FAREWELL_VOICE_PREWARM`, mission-farewell-voice-core.js:262. Abgespielt wurde er nicht, der Sim wurde vorher geschlossen. | Kleiner Textfehler im Rückfallsatz. Bei Gelegenheit den Grund statt der Ladung einsetzen. |
| v708-Funk | Frequenz-Bitte mit Standby: Plan, Stellen und Meldung liefen sauber durch (`radio_standby ok=1`). | 14:03:07–14:03:34 | Fix aus v708 im Sim bestätigt. Danach sagte der Pax den Standby aber ein zweites Mal an, Zusage und Erledigt-Meldung gleich nacheinander. |
| Offene Feldtests | Stimme blieb über die ganze Mission gleich. `GROUND_SPOT` passte auf der Bahn (`simRunway=1`), beim Abrollen lag das Taxiway-Band bei 13 m. A2A-Comanche: Tankwerte wie bisher, keine Tip-Tank-Kapazität gemeldet. | `VOICE_TTS_READY`, `GROUND_SPOT`, `FUEL_A2A_DIAG` | Keine Zeilen zu Übelkeit, Pickup oder Schnee in diesem Flug. Diese Punkte bleiben offen. |
| Pilotengewicht (A2A Comanche) | Die App warnte, das Profilgewicht sei nicht bestätigt. Gesetzt war es trotzdem: Sitz 1 hatte 187,4 lbs (85 kg), ebenso `L:Character1Weight`. | `PILOT_WEIGHT status=unverified` um 13:59:38, `A2A_VAR_SET … reason=pilot-weight`. Im Missionsstand `pilotWeightStatus=unverified`, Station 1 = 187,4. | Fehlalarm. Die Prüfung (tracker-pilot-weight.js) will zwei stabile Rücklesungen innerhalb von 2,1 s, einschließlich der passenden Gesamtgewicht-Änderung. A2A übernimmt den Wert offenbar langsamer. Vermutung: Prüffenster zu kurz oder Gesamtgewicht hinkt nach. Gegenprobe mit längerem Fenster offen. |
| Ladung im Startbild | Die offene Ladung (Kamera-Koffer, Unterlagen) fehlte beim Vorbereiten. Erst Einladen und wieder Ausladen machte sie sichtbar. | Das Startbild enthielt nur Auto, Pax und Fahrer (`SCENE_SPAWN_START count=3`). Der Szenenplan im Wiederaufnahme-Bundle stammt vom 12.12. 11:45, der Lauf vom 13.12. 13:43 kam aus der Cloud (`MISSION_CLOUD_ACTIVATE status=loaded phase=planned`). Das Manifest des neuen Laufs stand auf „offen“. | Die Web-Seite nimmt beim Erstellen des Plans nur offene Ladung ins Startbild. War sie im früheren Lauf (anderer PC) schon eingeladen, fehlt sie im Plan. Der neue Lauf setzt das Manifest zurück, verwendet den alten Szenenplan aber weiter. Betrifft jede wieder aktivierte Mission mit Ladung. Erst Ursache bestätigen, dann Lösung vorschlagen: Startbild aus dem Manifest beim Vorbereiten statt aus dem gespeicherten Plan. |

### 13.12.2026 – Live-Dialog zu Ausflügen und Persona

- 24 erfolgreiche Gemini-Textanfragen mit synthetischen Testfällen, 6.323 Token laut Anbieter. [Ablauf und Grenzen](Flight%20Companions%20Pruefung.md#live-dialog-mit-ausflugserinnerungen-13122026). Keine weiteren Anbieteranfragen in dieser Serie.
- Die ausgeblendete Biografie führte bei einer direkten Nachfrage zur Verneinung der eigenen Mitarbeit. Gezielte Abfrage der Profilgeschichte behob das in zwei Gegenproben. [Lokaler Test](../ga-tracker-client/tracker-companion-memory-dialog.test.js) prüft die Trennung von Herkunft, Beruf und Smalltalk. Statusfrage zum aktuellen Flug von drei auf eine Modellanfrage reduziert.
- Ein wörtliches Zitat sichert die Herkunft eines Anlasses, aber nicht dessen Nutzen für das Briefing. Region korrekt aufgelöst, generische Wunschformulierung zusätzlich als Anlass übernommen. Auffällig waren ähnliche Anschlussfragen und zusätzliche positive Erlebnisdetails bei bestätigter Strecke. Vor einer Änderung an der Gesprächsführung gesondert vergleichen.
- 717 lokale Tests und Browserprüfungen in Chromium sowie WebKit bestanden. Keine reale Sprachaufnahme, kein Simulator, kein Build oder Push.

### 13.12.2026 – Auslöser von Ausflugsprüfungen im Intercom

- In der [Live-Serie](Flight%20Companions%20Pruefung.md#live-dialog-mit-ausflugserinnerungen-13122026) reichte dieselbe Wortgruppe mit „fliegen wir“ für beide Teile des Vorfilters. Die Statusfrage startete Absichtsprüfung und Extraktion, beide negativ. Die Korrektur des Vorfilters reduzierte das live auf eine Gesprächsanfrage. Eine Anschlussfrage im freien Antworttext konnte außerdem wie eine Planungsabsicht wirken.
- [Dialogtests](../ga-tracker-client/tracker-companion-memory-dialog.test.js) mit simulierten Antworten für beide Anbieter prüfen die neue semantische Vorauswahl. Ein abgelehnter indirekter Wunsch braucht eine Textanfrage, ein positiver Kandidat drei in zwei aufeinanderfolgenden Schritten. Der zweite Schritt prüft parallel. Ein Veto erhält die Gesprächsantwort. Unlesbares JSON bricht den Zug ab. Ohne passende lokale Vorauswahl können ungewöhnliche Wünsche unerkannt bleiben.
- 720 lokale Tests und Browserprüfungen in Chromium und WebKit bestanden. Live offen bleiben Zitate, echte indirekte Wünsche, Latenz, eigenständige Briefingmotive und Häufigkeit von Anschlussfragen nach dem neuen Rhythmushinweis. Keine weiteren Anbieteraufrufe.

### 13.12.2026 – Live-Vergleich nach semantischer Vorauswahl

- [24 erfolgreiche Textanfragen](Flight%20Companions%20Pruefung.md#live-vergleich-der-absichtsprüfung-am-13122026). Zitat und hypothetische Frage ohne Zusatzprüfung. Drei echte Wünsche ohne Vorschau. Zweimal lehnte Lite trotz erkanntem Wunsch und passender Extraktion ab, einmal verwarf die Extraktion den Bezug zum gerade erinnerten Ziel. Die Antworten der Modelle lagen vor, kein Timeout.
- Nach dem Veto versprach die freie Antwort auf die Startkorrektur eine Übernahme ohne offenen Entwurf. Keine Speicherung. Statusaussagen an den tatsächlichen Dialogzustand binden. Die Zustimmung zu einer unverbindlichen Vorschau und die Speicherfreigabe getrennt prüfen. Als Gegenprobe die beiden Formulierungen des Ja/Nein-Auftrags mit identischen Eingaben vergleichen.
- Persönliche Nachfrage ohne erneuten Produktnamen verlor den Bezug. Kurzen Themenbezug getrennt von Aktionsberechtigungen prüfen. Keine Änderung der produktiven Logik in diesem Testlauf.

### 13.12.2026 – C9, getrennte Freigaben

- Im [Sprachdienst](../ga-tracker-client/tracker-voice-service.js) ergänzt die parallele Aufgabenprüfung die direkte Aktionswahl des Missionsdialogs nur bei leerer Aktionsliste. Das ist kein allgemeines Vetorecht. Der Companion behält die leere Aktionsliste und verlangt bei der Ausflugsprüfung zwei übereinstimmende Ergebnisse.
- Ein beiläufiger Wunsch von Pilot oder Begleitung konnte den Prüfweg zu früh öffnen. [Dialogtests](../ga-tracker-client/tracker-companion-memory-dialog.test.js) und [POI-Test](../ga-tracker-client/tracker-companion-poi-speech.test.js) prüfen die getrennten Wiedergaben, abgelaufene und unterbrochene Fragen sowie Korrekturen. Ein fremder Satzteil konnte zudem als Streckenkorrektur gelten. Der Abgleich erfasst jetzt die vollständige Äußerung. Die getestete Speicherbitte ohne Entwurf erhält einen lokalen Status.
- 723 lokale Tests und Browserprüfungen in Chromium und WebKit bestanden. Keine Anbieteranfragen. Offen bleiben die Modellurteile nach der gesprochenen Planungsfrage, Formulierungsvarianten bei Korrekturen und die Natürlichkeit der Rückfragen. Der [Live-Test](../tools/flight-companion-live-dialog.cjs) berücksichtigt die neue Frage.

### 13.12.2026 – C10 und Übergabe an das Missions-Intercom

- [Intercom-Übergabe mit reproduzierbarer Probe](Intercom%20Uebergabe%20C10.md). Die Gesprächshistorie erreicht den Missionsplaner über Lage und eigenen Gesprächsblock. Eine Testantwort erschien bei fünf Minuten zweimal und bei 239 Minuten einmal. Zeitstempel, Wiedergabe und Aktionsvorrang sind separat dokumentiert. Keine Änderung am Missionsdialog.
- Im Companion verlor eine persönliche Folgefrage die vorherige Aussage. Das Wort „war“ konnte sie zusätzlich zum Rückblick machen. Der kurze private Bezug erhält bei passenden Nachfragen die Profilgeschichte. [Tests](../ga-tracker-client/tracker-companion-memory-dialog.test.js) prüfen Promptinhalt, Trennung von Werkzeugen, Zeit und Sitzungsgrenzen.
- 726 lokale Tests bestanden, Browserchecks einschließlich Mobilansichten in Chromium und WebKit bestanden. Keine Live-Anfragen. Natürlichkeit und Abgrenzung mehrdeutiger Nachfragen im Live-Dialog stehen aus.

### 13.12.2026 – C11, Korrektur des Ausflugsanlasses

- Die Aktivität darf bei der Extraktion keine Ortsquelle sein. [Dialogtests](../ga-tracker-client/tracker-companion-memory-dialog.test.js) weisen einen nur in der Tätigkeit enthaltenen Ortsnamen zurück. Eine neue, gehörte Aktivitätsfrage ersetzt den Anlass. Der Entwurf erfordert weiter eine Planungsfreigabe und eine gesonderte Speicherbestätigung.
- Beim Einbau überschrieb ein leeres Gesprächsurteil die vorgemerkte Verarbeitung einer automatisch erkannten Vorliebe. Der bestehende Test zu den Vorlieben deckte den Fehler auf. [Runtime](../ga-tracker-client/tracker-companion-runtime.js) erhält die ursprüngliche Entscheidung bei leerem Ergebnis.
- Bei einer bestätigten Streckenänderung konnte die Extraktion den alten Ort beibehalten, weil dieser im vorigen Gespräch belegt war. Jetzt muss das geänderte Feld in der aktuellen Korrektur belegt sein. Ein Zielwechsel entfernt die alte Aktivität. Keine Änderungen am Missions-Intercom.
- 731 lokale Tests sowie Browserprüfungen einschließlich Mobilansichten in Chromium und WebKit bestanden. Keine Live-Anfragen. Offene Gegenprobe mit synthetischem Piloten im Modus activity.

### 13.12.2026 – C12, persönliche Ausflugsbriefings

- Der [Briefingauftrag](../ga-tracker-client/tracker-companion-ideas.js) ist von der Absichtsprüfung getrennt. Nur für neue bestätigte Ideen. Der Text darf keine Felder der Strecke ändern. Ausbleibende, verspätete oder fehlerhaft formatierte Antworten führen zum bisherigen Briefing. Vor dem Schreiben prüft der Tracker den Sitzungsbezug und erneut die Liste. Die Dateigröße wird auch beim Schreiben gegen die Lesegrenze geprüft.
- [Dialogtests](../ga-tracker-client/tracker-companion-memory-dialog.test.js) prüfen beide Anbieter mit simulierten Antworten, die letzte Aktivität, den belegten Wiederholungsflug, Duplikate, Profilwechsel, Altbestand und Zeitüberschreitung. Die Formatprüfung erkennt keine beliebigen inhaltlichen Erfindungen. Offene Live-Gegenprobe für Stil, Ortsbehauptungen, wiederholte Floskeln und tatsächliche Wartezeit.
- 736 lokale Tests bestanden. [Browserprüfung](../tools/flight-companion-ideas-selftest.cjs) mit Chromium und WebKit prüft Zielwechsel, Rückkehr zum ursprünglichen Ziel, Breiten von 320 bis 1280 Pixel und Kartenübernahme. Keine Live-Anfrage, kein Build oder Push.

### 13.12.2026 – Ausflugsplanung und Tracker-Hauptloop

- Basis 893449d1e mit lokalen Änderungen. [Tracker](../ga-tracker-client/tracker.js#L8004) ruft die Companion-Beobachtung in der Telemetrie auf. [Platzkatalog](../ga-tracker-client/tracker-companion-destinations.js) lädt Dateien asynchron, parst JSON im selben Prozess und gibt beim Indexaufbau abschnittsweise ab. Lokale Einzelprobe mit kaltem Node-Prozess und 1-ms-Intervall ergab 343 ms bis zur Bereitschaft und bis zu 145 ms zwischen Timer-Aufrufen. Je 20 warme Suchen, Median EDNY unter 0,01 ms, Friedrichshafen 5,19 ms, Bodensee 0,29 ms. Kein Simulatorlasttest.
- [Ausflugsdialog](../ga-tracker-client/tracker-companion-ideas.js) wartet nach Zustimmung vor dem Schreiben auf den persönlichen Text. Das blockiert die Dialogfreigabe bis zu sechs Sekunden zusätzlich. [Hauptmenü](../pax-companion-ideas.js) berechnet bislang Entfernung und Dauer beim Öffnen der Vorschau. Die dort gewählte Geschwindigkeit ist dem Tracker vorher unbekannt.
- Vorschlag zur Prüfung vor C13. Bestätigten Auftrag im Tracker dauerhaft sichern. Katalogaufbau, Routenberechnung und POI-Auswertung in einen eigenen Prozess auslagern. Ergebnisse gegen Pilot, Profil, Idee und deren aktuellen Stand prüfen. Nur der Tracker schreibt und entscheidet über Sprachereignisse. Beim Neustart offene Arbeit wieder aufnehmen. Gegenprobe mit geschlossener App, Prozessabbruch und geänderter Strecke im mobilen Formular steht aus.

### 13.12.2026 – C12.5, Planer als Tracker-Kindprozess

- [Implementierung](../ga-tracker-client/tracker-companion-planner.js) und [Prozesstests](../ga-tracker-client/tracker-companion-planner.test.js). Drei lokale Kaltstarts bis zum Ergebnis EDTL–EDNY lagen bei 582, 625 und 543 ms. Größte Lücken eines 1-ms-Timers im Hauptprozess waren 6, 12 und 5 ms. Die frühere Einzelprobe im Hauptprozess ergab 145 ms. Der zusätzliche Prozessstart kostet Zeit und entlastet hier den Hauptprozess. Kein Vergleich unter Simulatorlast.
- Unterbrochene und wartende Aufträge wurden ohne App und Simulator aus der gespeicherten Profilauswahl fortgesetzt. Prozessabbruch, erneuter Start, verspätetes Ergebnis nach Löschen und identischem Neuanlegen, ausbleibende Geschichte und stummgeschaltetes Profil lokal geprüft. Nur die aktive Figur wird fortgesetzt. Keine gemeinsame Historie im Prozess gespeichert.
- [Intercom-Einschätzung](Intercom%20Uebergabe%20C10.md) getrennt dokumentiert. Die Katalogmessung lässt keine Aussage über den Aufwand der Audioverarbeitung zu.
- Abschließend 741 lokale Tests und Browserprüfungen in Chromium sowie WebKit bestanden. Keine Live-Modellanfragen, kein Simulatorlauf, kein Windows-Build und kein Push. Prozessstart innerhalb der gepackten Tracker-EXE bleibt zu prüfen.

### 13.12.2026 – C13, offene Zielrecherche

- Die bestehende Umgebungsauswertung filtert viele Freizeitorte vor der Rückgabe. Für Ausflüge liest der Planer dieselbe öffentliche Kartenquelle separat aus. Bei EDNY lieferte eine erste reine Wortsuche viele Firmen mit passender Silbe. Außerdem können Parkplatz, Haltestelle und Sehenswürdigkeit fast identische Namen haben. Gewichtung nach Kartentyp, Entfernung, Namensgleichheit und Vielfalt verbessert die Vorauswahl. Einträge außerhalb üblicher Freizeitkategorien bleiben möglich.
- Reale Kartenprobe mit synthetischen Interessen bei EDNY ergab unter anderem Besucherterrasse, Picknickplatz, Park, Wellenbad und Kunstatelier. Keine Modellaufrufe. Die freie semantische Auswahl aus den Kartenpunkten sowie die Natürlichkeit der Ansprache bleiben live zu prüfen.
- Der Dialog setzte bisher den bereits belegten stabilen Reiseflug nach jeder Aufnahme zurück. Bei ununterbrochener Telemetrie bleibt dieser Zustand jetzt erhalten. Der neue Anlass nutzt den nächsten geeigneten Zeitpunkt. Reguläre spontane POIs behalten ihre Gesprächspause. Verspätete Ergebnisse während Profil- oder Missionswechsel, ignorierte Fragen, Funkunterbrechung und konkurrierender Briefingabschluss sind getrennt abgesichert.
- 754 lokale Tests und Browserprüfungen in Chromium und WebKit bestanden. [Forschungsfälle](../ga-tracker-client/tracker-companion-research.test.js), [Sprachdialog](../ga-tracker-client/tracker-companion-poi-speech.test.js), [Schreibkonflikte](../ga-tracker-client/tracker-companion-planner.test.js) und [Intercom-Prozesseinschätzung](Intercom%20Prozesseinschaetzung.md). Kein Simulatorlauf, Build oder Push.

### 13.12.2026 – C13, Live-Vergleich am selben Ziel

- [24 Modellaufrufe](Flight%20Companions%20Pruefung.md) zeigten unterschiedliche Ortswahl je Profil und Anlass. In vier auswertbaren Treffern blieb der persönliche Satz leer. Die Anweisung ließ die konkrete Längen- und Pronomenprüfung offen. Prompt präzisiert, Filter unverändert, 220 lokale Tests bestanden. Live-Gegenprobe offen.
- Bei widersprüchlicher Antwort blieb die Idee unverändert. Der freie Dialog verlor den Bezug zur eigenen Zusatzfrage. Für C14 die gehörte Frage kurz und sitzungsgebunden als Gesprächskontext erhalten, ohne daraus eine Aktionsfreigabe abzuleiten.

### 14.12.2026 – C14, Gespräch nach einer Zusatzfrage

- Die Freigabe wurde bei einer unklaren Antwort korrekt verbraucht. Im selben Schritt verlor der Dialog auch die gehörte Frage. Jetzt liefert die Vorschlagslogik den gesprochenen Text einmalig als private Gesprächsdaten an die freie Antwort. Planer und Gedächtnisprüfung bekommen diesen Text nicht. Eine spätere Zustimmung bleibt wirkungslos.
- Gegenprobe mit Löschung während der Textgenerierung unterdrückt die Sprachausgabe. 223 lokale Companion-Tests bestanden. Natürlichkeit und Umgang mit Themenwechseln bleiben live zu prüfen.

### 14.12.2026 – C15, Korrekturen am Ausflug

- 24 Gemini-Aufrufe, 15 synthetische Verläufe. In der ersten Serie klang eine Antwort nach einer Zwischenfrage wie eine Zusage, obwohl der Speicher unverändert blieb. Nun löst ein Ja nach erkannter Rückfrage eine neue, lokal formulierte Bestätigungsfrage aus. Drei Gegenproben mit einer Zustimmung und zwei Ablehnungen verliefen korrekt. Keine unbestätigte Änderung beobachtet.
- Alle vier geänderten Briefings enthielten „herrlich“ und sehr ähnliche Vorfreude. Das Wort kommt in Profilkern und Companion-Prompts nicht vor. Stil und Aufbau gesondert vergleichen. Auch bei ausdrücklich begrenzter Karteninformation ergänzte das Modell ungesicherte Ortsdetails. Reale Öffnung und Angebote bleiben unbekannt.
- Der Tracker verwirft veraltete Briefings über den geänderten Anlass. 231 lokale Companion-Tests bestanden, einschließlich Schreibkonflikt, Duplikat und mehrfacher Korrektur. [Prüfung](Flight%20Companions%20Pruefung.md)

### 14.12.2026 – C16 und Vorprüfung für Alpha

- Der Story-Prompt verlangte für jeden Anlass Vorfreude. Nun zwei kurze Fassungen in einer Anfrage, lokale Auswahl über Wortfolgen und Wörter der letzten maximal vier anderen Karten im selben Profil. Wirkung bei echten Modellantworten und Zeitbedarf noch offen.
- Der Startzweig für den Planer verschob die Missionsabfrage in einen else-if-Zweig. Zwei Diagnoseprüfungen suchten sie noch auf oberster Ebene. Test aktualisiert und um Planerisolation erweitert. Drei veraltete EFB-Sprachkopien synchronisiert. Die [erneute Vorprüfung](Flight%20Companions%20Pruefung.md) ergab keine Fehler. Noch kein gepackter Lauf.

### 14.12.2026 – Abschlussprüfung vor dem ersten Companion-Build

- **Missionsvorrang im Planer.** Vor der Änderung schlugen alle drei Gegenproben mit Mission beim Start, während der Streckenberechnung und während der Textgenerierung fehl. Der Planer war nur an das Profil gebunden. Bei Mission oder unbekanntem Missionsstatus entzieht der Tracker jetzt die Schreibfreigabe und beendet den dedizierten Prozess. Die Prüfung greift auch zwischen zwei Telemetriemeldungen. Nach der Mission läuft der bestätigte Auftrag weiter. Bereits übermittelte Anfragen können Kosten verursachen.
- **Veralteter Flugzustand.** Im Modus Aus hatte die Stummschaltung Vorrang vor der Altersprüfung. Der Tracker band einen neuen Ausflug an eine sechs Sekunden alte Probe. Das Alter wird nun unabhängig vom Audiostatus geprüft. Neue Telemetrie bindet den wartenden Ausflug.
- **Wiederholung bei Relay-Ausfall.** Das Ausblenden der Ausflugsliste löschte auch die Verbindungskennung. Ein Folgeereignis setzte dadurch die Wartezeit zurück. Der Browser behält während der 15 Sekunden nur die Kennung, leert die Anzeige und erlaubt bei einem echten Wechsel den sofortigen Abruf. Zwei schnelle Ereignisse erzeugten zuvor zwei Abrufe, jetzt einen in Chromium und WebKit.
- [Teststand und offene Feldprüfungen](Flight%20Companions%20Pruefung.md). Keine Änderung am Missionsprozess, kein Build oder Push.

### 14.12.2026 – Codereview vor dem Release (Claude)

- **Companion-Start im EFB-`try`.** Hätte der Aufbau des Companions eine Ausnahme geworfen, wären EFB-HTTP, Desktop-Intercom und PC-Audio auch für Missionen ausgefallen. Jetzt gibt es einen eigenen `try` mit Rückfall auf das bisherige Missions-Intercom (`COMPANION_START_ERROR`). Allgemein gilt: Optionale Module nie im selben `try` wie Kerndienste anlegen.
- **Trip-Verlust bei ESC-Menü oder Telemetrielücke.** `disconnect()` und die 5-s-Lückenprüfung verwarfen einen gebundenen Ausflug. Neu: `pause()` für Menü und ungültige Proben, `disconnect()` nur bei Sim-Stop und SimConnect-Ende. Offene Gegenprobe im Sim: ESC mitten im Ausflug, danach Hauptmenü.
- Build-Ziel `pkg` ist node18, die Tests laufen unter Node 25. Neuere APIs wurden im Companion-Code nicht gefunden. Gepackter Lauf steht noch aus. Details in der [Übergabe](Flight%20Companions%20Uebergabe%20Release.md).

### 14.12.2026 – Gegenprüfung der Companion-Releaseübergabe

- Der gemeinsame Fehlerpfad für Companion und EFB-Start sowie der Ausflugsverlust bei Menüpause waren bereits korrigiert. Zusätzliche Gegenproben mit erzwungenem Startfehler über den lokalen HTTP-Weg und Prüfung des Gesprächskontexts nach Unterbrechung bestanden. Details in der [Releaseübergabe](Flight%20Companions%20Uebergabe%20Release.md). Im Simulator insbesondere prüfen, welche Ereignisse ESC und der Wechsel ins Hauptmenü tatsächlich auslösen.

### 14.12.2026 – Alpha-Vorbereitung v709

Die Desktop-Auswahl Alpha steuert den Runtime-Download. Der Selbst-Updater hat einen separaten Feed. Das Skript desktop/scripts/prepare-channel.js schreibt in latest.yml. Deshalb für den isolierten Test den späteren Desktop-Installer direkt bereitstellen und alle Stable-Zeiger unverändert lassen. Siehe [Release-Übergabe](Flight%20Companions%20Uebergabe%20Release.md).

### 14.12.2026 – Reguläres Desktop-Update nach Windows-Gegenprobe

Die spätere Freigabe für den regulären Desktop-Rollout ersetzt die zunächst vorgesehene manuelle Verteilung. Ein isolierter Windows-Runner prüfte die veröffentlichten Dateien, den Download durch 1.7.17, das Upgrade, die erhaltene Kanalauswahl sowie den gepackten Planer. Allgemeiner Desktop-Feed auf origin, Tracker nur auf Alpha. Stable-Repository und Stable-Runtime unverändert. [Prüfprotokoll](Tracker-v709-Release.md)

### 14.12.2026 – Manueller Desktop-Download auf Origin

Der Desktop-Updater erhielt 1.7.18, während der Link in den Web-Einstellungen und die Desktop-Alpha-Metadaten noch auf 1.7.17 standen. Linkziel und Beschriftung sind direkt in index.html hinterlegt. Mit dem geprüften Installer abgeglichen, Web-Cache auf v2685 erhöht und die manuelle Linkprüfung im Release-Ablauf ergänzt.

### 14.12.2026 – Korrekturen aus dem Feldtest v708 (Intercom)

- Kamera/Tablet und Temperatur: Ladung und Wetter stehen als Fakten in der Intercom-Lage. Neu folgt dort eine Zeile, dass beide Hintergrund sind und nur auf passende Äußerung angesprochen werden. Spontane Ansagen und Planer sind nicht betroffen. Gegenprobe: nächster Intercom-Flug.
- Aufgabenplaner: Die Lage enthielt bis zu 12 Gesprächszeilen (4 h), zusätzlich lieferte `talkText` die letzten 3. Der Planer bekommt die Lage jetzt ohne Gespräch (`withTalk: false`), die Fälligkeitsansage behält sie.
- Antworttabelle: 3× `status=failed` mit Flash-Lite nach ~1,3 s, also Antwort erhalten, aber verworfen. Probe mit erfundener Rolle 4/4 gültig; der Grund liegt im echten Rollentext. Das Log nennt jetzt `reason` (empty, no_json, unclosed, json_error, not_object, unknown_keys, filtered), `chars` und `keys`.
- Abschied-Rückfalltext: Ladungsnamen mit eigenem Schlusspunkt ergaben „..“. Satzende wird jetzt bereinigt.
- Startszene ohne Ladung (Feldtest 13.12.2026): Ladung war auf einem anderen PC schon eingeladen. Der zweite PC startete den Lauf aus der Cloud neu, setzte das Manifest auf offen, nahm aber den alten Szenenplan ohne Ladung. Beim `scene.prepare` ergänzt der Tracker jetzt offene Abflug-Ladung aus dem Manifest, die im Plan fehlt (Log `MISSION_SCENE_START_CARGO_RESTORED`). Geladene Ladung, Ziel-Ladung, Bordausrüstung und Passagiere bleiben unberührt. Offen: Plan ganz ohne Startszene (`scene.prepare` leer) deckt das nicht ab. Gegenprobe: Mission auf PC A laden und einladen, auf PC B neu starten.

### 15.12.2026 · Feldtest v714 (12:52–13:02 UTC) · Rückfrage-Schleife statt Ausfall der Spracherkennung

- Beobachtung: Der Tester hielt die Spracherkennung am Ende für ausgefallen. Log: Alle 18 Beiträge wurden erkannt (meist 1–1,4 s), kein 429/Kontingent. t16–t18 und t6 enden mit `speech_only reason=unconfirmed_decision`. Es wurde jedes Mal der feste Satz „Da bin ich mir gerade unsicher. Sagst du mir noch mal genau, was du möchtest?“ gesprochen. Dreimal hintereinander wirkt das wie Nicht-Verstehen.
- Ursache: Plan- und Pausenwünsche laufen über `flightMemory` (Zitat-/revision-Prüfung). Scheitert die Prüfung, greift seit v714 `rejectedReply` mit dem festen Rückfragesatz. Eine Wiederholung scheitert in der Regel genauso, eine Schleife ohne Ausweg.
- Funk: Der Freiflug-Companion hat keine Funk- oder Nearest-Werkzeuge. `tunePaxRadio`/`check_nearest` gibt es nur in Missionen (Pax-Aufgaben). Planung: Nur t3 erreichte die Ausflugsprüfung (`route=candidate`). Seit v714 braucht eine Einladung zusätzlich `zielwortlaut` aus den Worten des Piloten.
- t9: STT 8,9 s, Schema-Versuch bis 10 s, Textrückfall, danach `stale_turn` nach 23 s, keine Antwort. t15: Sprechen während Marens Antwort wird verworfen (`busy`/`pax_answering`).
- Diagnosefehler: `intercom-aufnahmen/*-erkannt.txt` zeigt bei Companion-Beiträgen immer „(nichts erkannt: leer)“, weil `ask` kein `transcript` zurückgibt (desktop/main.js `keepPaxTranscript`). Das täuscht einen STT-Ausfall vor.
- Konsequenz: Rückfrage bei wiederholtem Scheitern nicht wiederholen, sondern frei antworten und den Grund nennen. Freiflug-Werkzeuge (Funk) entweder anbinden oder Maren offen sagen lassen, dass sie das im Freiflug nicht kann. Transcript im Companion-Ergebnis zurückgeben.

## 15.12.2026 · Gemini Function Calling: Pflicht-Werkzeug „sprechen“ verhindert Zusagen ohne Aktion

- **Beobachtung:** Mit `functionCallingConfig.mode=AUTO` sagten Flash-Lite und 3 Flash bei Aufträgen oft „erledigt“ oder „mach ich“, ohne das Werkzeug aufzurufen (Merken, Erinnern, Verkehr, Ausflug). Mit `mode=ANY` und einer Funktion `sprechen{text}` kamen diese Aufträge in 31 von 35 Fällen richtig, bei 0,45 s p50 mit 3.5 Flash-Lite.
- **Beleg:** `tools/companion-turn-probe.cjs`, 285 echte Abrufe am 15.12.2026, Auswertung im Umbauplan Abschnitt 10.
- **Weitere Funde:** `gemini-3.8-flash` lehnt `thinkingLevel=minimal` mit HTTP 400 ab. `gemini-3-flash-preview` mit `mode=ANY` brauchte 5 bis 17 s. Das Missions-Muster mit `[AKTION]`-Zeile nannte einmal eine erfundene Frequenz, bevor es die Funkliste ansah.
- **Konsequenz:** Der Freiflug-Gesprächskern nutzt Variante C. Für den Missions-Intercom ist das ein möglicher späterer Wechsel, aber kein Anlass zur sofortigen Änderung.
- **Offen:** Stabilität über mehrere Tage und unter Last (Free Tier), sowie Englisch.

## 15.12.2026 · Gemini TTS als Stream: erster Ton nach 0,9 s statt 2–3,6 s

- **Beobachtung:** `gemini-3.8-flash-tts` mit `streamGenerateContent?alt=sse` liefert den ersten Audioteil nach etwa 0,9 s. Danach kommt Audio etwa dreimal schneller als in Echtzeit (9,8 s Audio in 3,1 s). Ohne Stream dauerte TTS 2,1 s für einen Satz und 3,6 s für drei Sätze, mit einem festen Sockel von etwa 1,7 s.
- **Beleg:** `tools/companion-latency-probe.cjs` und Stream-Messung am 15.12.2026, je zwei bis drei Abrufe. Im Free Tier antwortete TTS nach etwa 14 schnellen Abrufen mit HTTP 429.
- **Konsequenz:** Der größte Hebel für die Antwortzeit aller Pax-Stimmen ist eine Wiedergabe in Teilen (Tracker liest den Stream, Desktop spielt ab dem ersten Teil). Das braucht ein Protokoll zwischen Tracker und Desktop. Geplant als Etappe 2b im Freiflug-Umbau, auch für den Missions-Intercom nutzbar.
- **Offen:** Teilgrößen und Lücken bei der Desktop-Wiedergabe, sowie das Verhalten unter dem Free-Tier-Limit.

## 15.12.2026 · Flash-Lite meldet Ausführung trotz „noch nicht ausgeführt“

- **Beobachtung:** Im neuen Gesprächskern sagte Flash-Lite nach einem Vorschlag mehrfach „schon erledigt“, obwohl die Werkzeugantwort ausdrücklich „noch nicht ausgeführt, frag nach“ meldete. Die einfache Textantwort ohne Werkzeuge versprach ebenfalls Aktionen, obwohl der Prompt sagte, dass gerade nichts eingestellt werden kann.
- **Beleg:** `tools/companion-core-live-probe.cjs`, mehrere Läufe am 15.12.2026.
- **Konsequenz:** Rückfragen zu wirkenden Aktionen spricht ein fester, vom Werkzeug gebildeter Satz. Nach Werkzeugaufrufen ohne Schlusssatz kommt ein fester Satz statt einer freien Antwort. Diese Absicherung liegt im Code, nicht in Prompt-Regeln.


### 15.12.2026 – Freiflug-Passagier: Werkzeug doppelt angefordert nach Bestätigung
- **Beobachtung:** Live-Probe mit Gemini 3.5 Flash-Lite. Auf „Ja, mach.“ ruft das Modell im selben Zug `bestaetigen` und noch einmal `standby_frequenz` auf, mit anderem Stationswort („den Turm“ statt „Freiburg Turm“).
- **Beleg:** `tools/companion-core-live-probe.cjs`. Die Frequenz wurde einmal gedreht, danach stand ein neuer gleicher Vorschlag offen, und die Rückfrage kam erneut.
- **Konsequenz:** Vergleich über die Wirkung statt über die Argumente. Der Werkzeugkasten gibt einen Schlüssel mit (die Frequenz). Gleiche Wirkung bestätigt den offenen Vorschlag oder gilt nach der Ausführung als erledigt. Für künftige wirkende Werkzeuge (Ziel setzen, Ausflug planen) ebenfalls einen Schlüssel vorsehen.

### 15.12.2026 – Feldtest v715: Funk im Freiflug ohne Route blockiert
- **Beobachtung:** Neuer Kern am Boden, natürlicher Ton und Auskünfte richtig. „Langen aufs Funkgerät“ endete viermal mit „Sorry, das hab ich nicht verstanden“. Die Funkliste enthielt kaum Daten.
- **Beleg:** Tracker-Log 15.12.2026, 15:41–15:44 UTC, Züge 9, 10, 14, 15 und 17: `tools=funkliste_ansehen+standby_frequenz+funkliste_ansehen`, `fallback reason=steps kind=fixed`. Ohne Route bestand die Funkliste nur aus der aktuellen FIS-Frequenz (`RADIO_CURRENT … FIS_LANGEN`). Die Nearest-Plätze (`RADIO_NEAREST count=10`) standen nicht in der Liste. `pickStandbyFrequency` fand „Langen“ nicht, weil es die aktuelle Stelle nicht nach Namen durchsuchte.
- **Konsequenz (lokal, für v716):**
  - Ohne Route liefert der Funkdienst zusätzlich `nearby`: Lufträume der Umgebung mit Funkstellen (FIS bis 60 NM, sonst bis 20 NM, die Lufträume, in denen man ist, zuerst) und Plätze bis 30 NM mit allen Frequenzen. Dafür ist `radio-frequency-core.nearbyAirspaceStations` neu, und `nearestAirports` gibt zusätzlich `freqs` mit.
  - `radioListText` zeigt die Umgebung. Mit Route ändert sich nichts.
  - `pickStandbyFrequency` sucht danach auch in der aktuellen Stelle, in den Plätzen der Umgebung vor den Lufträumen und bei bloßem „Turm“ im nächsten Platz bis 10 NM. Das sind nur zusätzliche Rückfälle; Fälle, die bisher einen Treffer hatten, bleiben gleich.
  - Antwortzug: Der letzte von 4 Schritten bietet nur noch `sprechen` an. Das Modell sagt dann ehrlich, was nicht ging, statt zwischen Werkzeugen zu pendeln.
- **Latenz im Feld:** Antwort fertig nach 1,6 bis 2,3 s (mit Nachsehen bis 3,7 s), erster Ton nach 4,0 bis 6,3 s. Die TTS braucht 2,4 bis 4 s. Etappe 2b (gestreamte TTS) bleibt der größte Hebel.

### 15.12.2026 – Plätze-Abfrage der Kartenwerkzeuge lief noch über die stillgelegte OpenAIP-bbox
- **Beobachtung:** Nearest im Web zeigte „Nearest konnte nicht geladen werden“, und „Plätze entlang der Route“ im Radio-Menü blieb leer.
- **Beleg:** `checklists.js` `fetchRouteOpenAip('airports', …)` fragte `ga-proxy …/api/airports?bbox=` ab. Der Proxy antwortet mit HTTP 410 `openaip_bbox_retired`, seit Web v2439. Lufträume und Funkfeuer gingen schon über `gaGetAviationCollectionForBounds`, Plätze nicht.
- **Konsequenz:** Plätze laufen jetzt ebenfalls über die gehostete Luftfahrt-Datenbank, in Web und EFB. Das Radio-Menü hat einen Freiflug-Modus: Ohne Route, aber mit Live-Position zeigt es die Lufträume am Flugzeug (FIS, CTR …), Plätze bis 30 NM mit Frequenzen und Funkfeuer bis 40 NM. Nach etwa 6 NM lädt es neu.
- **Offen:** Die Seiten Wetter, Warnungen und Platz brauchen weiterhin eine Route.

### 15.12.2026 – Feldtest v717: „Donaueschingen ins Standby“ nicht gefunden
- **Beobachtung:** Maren sagte zu, Donaueschingen zu suchen, stellte dann aber nichts ein.
- **Beleg:** Tracker-Log 17:25:33 UTC, Zug 2: `tools=standby_frequenz+funkliste_ansehen+standby_frequenz steps=4`. Nachgestellt mit echten Daten bei EDTW: Die Umgebungsliste war bei 8 Plätzen abgeschnitten, Segelfluggelände füllten die Plätze, und EDTD (18,7 NM) lag auf Rang 9. Im letzten Schritt ohne Werkzeuge versprach das Modell zu suchen.
- **Konsequenz (lokal):**
  - Nearest im Tracker auf 16 Plätze erweitert, die Umgebungsliste auf 14 Plätze bis 30 NM.
  - Der letzte Schritt sagt dem Modell, dass es nichts mehr nachsehen kann.
  - Trägt die Frequenz schon den Stationsnamen, nennt Maren nur diesen („Donaueschingen Information“).
- **Ohne Fehler:** Nach Zug 2 kam keine weitere Sprachaufnahme im Tracker an; das Log endet 17:27 UTC.

### 16.12.2026 – Wetter, Warnungen und Platz im Freiflug (lokal, für v719)
- **Beobachtung:** Ohne Route meldeten die Seiten Wetter, Warnungen und Platz nur „Route planen“.
- **Konsequenz:**
  - **Wetter:** zeigt mit Live-Position die Punkte „Hier“, „Voraus 15 NM“ und „Voraus 30 NM“ in Flugrichtung, mit derselben Quelle und Bewertung wie die Route.
  - **Warnungen:** zeigt die Lufträume auf den nächsten 20 NM voraus, ohne FIS und ohne Höhenbewertung. Sie haben eine eigene Abfrage; `activeAirspaces` und die Karte bleiben unberührt.
  - **Platz:** stellt den nächsten Platz aus Nearest vor Start und Ziel.
- **Beleg:** Im Browser geprüft. Bei EDTW Kurs 200: Wetter an drei Punkten. Bei EDTQ Kurs 180: Stuttgart CTR, C und D mit Höhen und Frequenzen. Bei EDTW: Platzkarte EDTW mit Frequenz, Piste und Wetter.

### 16.12.2026 – Companion-Kern: Telemetrielücke über 5 s verwirft offene Vorschläge
- **Beobachtung:** In der Gedächtnis-Probe führte „Ja“ auf „Soll ich wirklich alles vergessen?“ nicht zur Ausführung.
- **Ursache:** `observe()` beendet die Sitzung (`no_flight`), wenn zwischen zwei Telemetriepaketen mehr als 5 s liegen. Dabei verwirft es offene Vorschläge. Die Probe hatte Minuten übersprungen.
- **Konsequenz:**
  - Im Sim ist das gewollt, weil Telemetrie laufend kommt.
  - Proben und Tests müssen fortlaufende Telemetrie simulieren.
  - Falls die Hauptschleife einmal über 5 s hängt (siehe Feldtest v717, `trackerLoopMaxMs=4083`), verfällt ein offener Vorschlag ebenfalls.
- **Offene Gegenprobe:** Im nächsten Log prüfen, ob `no_flight`-Abbrüche mitten im Gespräch vorkommen.

### 16.12.2026 – Companion-Gedächtnis: Rückblick löschte offenen Punkt
- **Beobachtung:** Der Rückblick nach einem Tracker-Neustart setzte den offenen Langzeiteintrag „Bodensee am Wochenende“ unter vergessen, obwohl die Sitzung dazu nichts enthielt. Danach wusste Maren nichts mehr davon.
- **Ursache:** Der Rückblick bekam erlaubt, „erledigte“ Einträge zu löschen, sieht aber nur die Notizen einer Sitzung.
- **Konsequenz:** Der Rückblick darf nur noch ergänzen und ersetzen. Löschen geht nur einzeln per Sprache mit Rückfrage oder von Hand in der Datei.

### 16.12.2026 – Wikipedia-API drosselt schnelle anonyme Abrufe
- **Beobachtung:** In der Ortswissen-Probe antwortete die Wikipedia-API nach rund 15 schnellen Abrufen von einer IP mit 429. Danach scheiterte jedes Nachschlagen eine Weile.
- **Beleg:** Wenige Minuten später liefen 8 Abrufe nacheinander und 3 gleichzeitige mit einer Kennung samt Projekt-URL ohne 429 durch.
- **Konsequenz:** `tracker-place-knowledge.js` ruft nacheinander ab, sendet eine Kennung mit URL, beachtet `retry-after` und speichert Ergebnisse 6 h. Eine Wikimedia-Kennung ohne Kontaktweg wird schneller gedrosselt.
- **Offen:** Wie oft das im Flug vorkommt (Log `COMPANION_PLACE … status=busy http=429`).

### 16.12.2026 – Wikipedia-Einleitung bricht bei Abkürzungen ab
- **Beobachtung:** Mit `exsentences=3` endete die Einleitung zu Freiburg nach „abgekürzt Freiburg i.“.
- **Ursache:** Die Satzzählung der API wertet den Punkt einer Abkürzung als Satzende.
- **Konsequenz:** Der Tracker fragt eine feste Zeichenzahl ab (`exchars=800`) und kürzt selbst am Satzende.

### 16.12.2026 – EFB: Geländewarnung scheitert mit NotSupportedError (Testerlog v717)
- **Beobachtung:** Im Ingame-EFB meldet `map-terrain-avoid.js` wiederholt `NotSupportedError (DOM Exception 9)`, im Testerlog vom 16.12.2026 69-mal als `window-error`, details=293.
- **Ursache bestätigt:**
  - details ist die Zeilennummer (`tracker-efb-bootstrap-inline.js` meldet `event.lineno`).
  - Zeile 293 der EFB-Kopie `ga-tracker-client/efb-web-assets/map-terrain-avoid.js` ist `ctx.getImageData(...)`.
  - Coherent GT kann kein Canvas-Readback. Fremdbilder sind es nicht, die Kacheln kommen vom selben Ursprung über den Tracker.
  - Schon am 18.10.2026 analysiert (`docs/EFB-Development-Plan.md`, Abschnitt Terrain-Avoid-Analyse; `analysis/terrain-coherent-2026-10-18/`), aber nie behoben.
- **Folge:**
  - Die farbige Terrain-Avoid-Ebene im EFB bleibt leer.
  - Das Promise der Kachel hängt, Leaflets `done()` kommt nie. Pro neuer Quellkachel gibt es einen Fehler.
  - Die akustische Geländewarnung des Trackers läuft getrennt über pngjs und ist nicht betroffen.
- **Vorschlag:**
  - A: im EFB bei NotSupportedError einmal sauber abschalten, mit Statustext statt Fehler-Spam.
  - B: Der Tracker färbt die Kacheln mit pngjs ein und liefert fertige PNGs.
  - Entschieden (User 16.12.2026): B. Umgesetzt lokal:
    - `tracker-terrain-avoid-tiles.js` und `/api/v1/terrain-avoid-tiles/z/x/y.png?alt&warn&safe`.
    - Das EFB zeigt Bilder über `gaTerrainAvoidColoredTileUrl`, das Web bleibt beim Canvas.
    - Etwa 5 ms je Kachel, Hauptloop höchstens 4 ms; komprimiert wird im zlib-Thread-Pool.
    - Sim-Gegenprobe offen.

### 16.12.2026 – Companion: langsamer Gemini-Abend verschluckt eine Antwort (Testerlog v717)
- **Beobachtung:** Ein Zug brauchte 16 s bis zum Text: STT-Timeout nach 7 s, dann Rückfall, dazu ein Timeout von Flash-Lite nach 6 s. Danach brach die 23-s-Grenze die noch laufende Vertonung ab (`stale_turn`). Die TTS dauerte an diesem Abend 3 bis 9 s, zeitweise mit 3.1-Rückfallmodell.
- **Konsequenz:** Spricht für gestreamte Sprachausgabe (Etappe 2b). Die 23-s-Grenze bleibt, damit keine veraltete Antwort kommt.

### 16.12.2026 – Pax meldet Schiffe als Verkehr (Testerflug Buenos Aires, v717)
- **Beobachtung:** Maren meldete Verkehr, darunter Schiffe auf dem Río de la Plata.
- **Ursache (wahrscheinlich):**
  - Der Verkehrsfilter lässt Objekte ohne Kategorie als Flugzeug durch.
  - Schiffe melden SIM ON GROUND 0. Die Regel „unter 20 ft AGL und langsam ist Boden“ greift nicht, wenn die Höhe über Grund fehlt oder größer ist.
  - Das Log zeigt nur die drei nächsten Kontakte, der Beleg dafür fehlt also.
- **Konsequenz:** Nur der Pax-Ausguck (`paxTrafficSample` in `tracker.js`) zählt langsam (unter 40 kt) und tief (unter 300 ft AGL) nicht als Flugverkehr. Die zentralen Verkehrsdaten für EFB, Relay und Warnungen bleiben unverändert. `TRAFFIC_SNAPSHOT` nennt jetzt `categories=…`.
- **Offen:** Mit dem nächsten Log prüfen, welche Kategorie Schiffe melden. Falls sie leer ist, eventuell den Grundfilter `trafficIsAircraft` schärfen. Das betrifft andere Verkehrsnutzer und braucht Freigabe.

## 16.12.2026 – Companion: Nebenänderungen neben einer Rückfrage

- **Beobachtung:** In der Live-Probe hat Flash-Lite in einem Schritt `erinnerung_beenden`, `erinnern_ort` (zweimal) und `erinnern` parallel aufgerufen. Gesprochen wurde nur die feste Rückfrage. Die Tank-Erinnerung war still beendet, eine fremde Wiederholung still angelegt.
- **Beleg:** Probe-Log `tools=erinnerung_beenden+erinnern_ort+erinnern_ort+erinnern`, danach `reminder ended`.
- **Konsequenz:** `tracker-companion-core.js` führt direkte Werkzeuge nicht aus, wenn derselbe Schritt ein Vorschlagswerkzeug (act) enthält. Antwort an das Modell: „nicht ausgeführt, erst die Rückfrage abwarten“. Die Gegenprobe live war sauber.
- **Gilt für:** den Freiflug-Kern. Der Missions-Intercom soll das bei der Nacharbeit übernehmen (Umbauplan §17).

## 16.12.2026 – Gemini-TTS-Stream: Format und Tempo

- **Beobachtung:** `streamGenerateContent?alt=sse` liefert bei 3.8 Flash TTS rohes PCM (`audio/l16; rate=24000; channels=1`) in Stücken von 40 bis 120 ms, etwa 3,4-fache Echtzeit; erstes Stück nach 0,5 bis 0,9 s. Am Stück (`generateContent`) kommt `audio/wav`. Die Ereignisse sind mit `\r\n\r\n` getrennt.
- **Konsequenz:** Ein Teil, der erst mit dem ganzen Stream fertig wird, kommt bei langen Antworten zu spät. Teile müssen wachsen (jeweils mindestens doppelt so lang wie der vorige), dann reicht der Vorsprung des Streams.
- **Offen:** Übergabelücke zwischen zwei Wiedergabeaufträgen im Desktop, im Feldtest hören.

## 17.12.2026 – Electron: eigener Name für den Windows-Autostart wird beim Lesen ignoriert

- **Beobachtung:** Desktop 1.7.20, Schalter „Mit Windows starten“ sprang sofort zurück (User). `app.setLoginItemSettings({ name, args, openAtLogin })` schreibt unter `HKCU\…\Run` den eigenen Namen, `app.getLoginItemSettings()` hat unter Windows aber keine `name`-Option: `openAtLogin` prüft nur den Eintrag unter der AppUserModelId (Typen in `electron.d.ts`, Electron 43).
- **Konsequenz:** Bei eigenem Wertnamen den Zustand aus `launchItems` (Name, Scope, `enabled` = Startup-Approved) lesen. Fix in `ga-tracker-client/desktop/lib/login-item.js`, Release Queue.
- **Offen:** Mit 1.7.20 bleibt ein Run-Eintrag stehen, obwohl die App „aus“ zeigt; nach dem Update zeigt der Schalter ihn wieder richtig an und kann ihn entfernen.
- **Nachtrag (Desktop 1.7.21, Test-PC):** Schalter sprang weiter zurück, obwohl der Run-Eintrag stand (`"…\Programs\VFR Multitool Tracker\VFR Multitool Tracker.exe" --login-start`, kein StartupApproved-Wert; Log `LOGIN_ITEM set=true ok=false`). Ursache im Electron-Quelltext (`shell/browser/browser_win.cc`, v43.2.0): Ohne `path` zerlegt `getLoginItemSettings` den eigenen EXE-Pfad ungequotet per `CommandLine::FromString`; bei Leerzeichen bleibt `…\Programs\VFR` übrig, kein Eintrag passt, `launchItems` ist leer. Beim Schreiben quotet Electron richtig. Konsequenz: beim Lesen `path` mit gequotetem `process.execPath` übergeben. Gilt für jede Electron-Abfrage von Autostart-Einträgen bei Installationspfaden mit Leerzeichen.

## 17.12.2026 – Freiflug-Testflug v724: Erinnerungen über Flüssen, Ortswissen, Frequenzwahl, Funkliste, Höhenprofil

- **Erinnerung „wenn wir über den Rhein fliegen“:** Ein Fluss ist eine Linie; Wikipedia kennt nur Quelle oder Mündung (Rhein: Holland), die Ortssuche fand nichts. Konsequenz: Fluss- und Straßenerinnerungen prüfen alle 15 s in der Luft die Kartenkacheln des Umgebungsspeichers („unter uns“, bei Flüssen 1,8 km) und lösen beim Überflug aus. Minuten vorher gehen dort nicht. Straßen mit Nummer ebenso („A81“ trifft „Autobahn A 81“, nicht A8; international auch M25, I-95).
- **Ortssuche Wikipedia:** Titel weichen vom gesprochenen Namen ab („Freiburg“ → „Freiburg im Breisgau“, „Kehl am Rhein“ → „Kehl“). Reine Wort-Enthaltung war zu großzügig („SC Freiburg“, „Hartheim am Rhein“, „Kleine Kinzig“). Konsequenz: letzte Stufe Titel und Name mit gemeinsamem Anfang (an Leerzeichen getrennt, Klammer egal), nur mit Koordinaten, der dem Zielpunkt nächste; bei einem gesehenen Objekt höchstens 2 km von ihm entfernt (sonst „St. Michael (Lauterbach)“ für die Kirche in Aichhalden). Klammertreffer ohne Koordinaten zählen nicht („Strasbourg (Schiff, 1939)“). Englisch bei ferneren Zielen.
- **Kette Rausschauen → Nachschlagen → Rückfrage (getaggt statt Namensabgleich):** Rausschauen nummeriert jedes gezeigte Objekt (o1 …); Nachschlagen nimmt die Nummer und sucht mit Kartenname, Art und Kartenpunkt (2 km), zuerst als genauer Titel (sonst verdrängen bei Großstädten Unterartikel den Hauptartikel; „Rhein“ wird so gefunden). Zum Artikel kommen ein Steckbrief aus Wikidata (feste Eigenschaftsliste: Einwohner mit Stichtag, Höhe, Länge, Bürgermeister im Amt, Geburtsdatum …; Alter rechnet der Code, das Modell kennt das Datum nicht) und die Abschnittsliste; einzelne Abschnitte auf Anfrage statt 10.000 Zeichen Gesamtartikel. Verweise im Steckbrief tragen ihre Kennung („Martin Horn (Q52733438)“), Rückfragen folgen ihr direkt. Weil der Gesprächsverlauf nur Text trägt, stehen die letzten Nummern und Kennungen im Systemtext. Live-Probe: Stadt → Bürgermeister → Alter in 6 Modellabrufen richtig (42 Jahre); vor dem Systemtext-Nachtrag gingen die Kennungen zwischen den Zügen verloren. Kein Wortabgleich mit der Frage; nichts gefunden → ehrlicher Hinweis.
- **Frequenz:** `pickStandbyFrequency` kennt „Radio“ nicht als Art und nimmt dann die erste Frequenz des Platzes (Offenburg: Segelflug); die Korrektur traf dieselbe. Konsequenz im Companion: `standby_frequenz` nimmt optional die Frequenz aus der Funkliste und prüft sie gegen die Liste. Nach Freigabe (User 17.12.) erkennt auch die gemeinsame Auswahl jede in der Liste angezeigte Kategorie (Radio, Information, Turm, Rollkontrolle, Approach …): alle Wörter des Listenlabels in der Anfrage, längstes gewinnt; die Labelwörter zählen nicht als Ortsname.
- **Funkliste im Freiflug (EFB und Web):** Sie zeigte erst Plätze ohne Frequenzen, zeichnete sich dann je eintreffender Platzfrequenz neu und leerte sich alle 0,1° Positionswechsel. Jetzt wartet sie bis 2,5 s auf die Frequenzen, späte kommen gesammelt, beim Weiterfliegen bleibt die alte Liste stehen.
- **Sicht von „rausschauen“ zu schmal (Regionstest Kinzigtal/Brandenkopf):** Die OpenFreeMap-Kacheln führen nur eine Auswahl, und unser Filter ließ davon nur Orte, Gipfel, Gewässer, Kirchen, Burgen und einzelne Turmarten durch (der Brandenkopfturm steht dort als Aussichtspunkt und fiel heraus). Windräder, Sender und Industrieflächen fehlen in den Kacheln ganz. Folge: zweiter Turm nicht korrigierbar, Windräder und Sägewerk unsichtbar. Konsequenz (`tracker-companion-sights.js`, nur Freiflug, Missionsauswertung unverändert): zusätzlich die eigenen Infra- und Hinderniskacheln (Auswahl über `infra_type`: Wind als Gruppe mit Betreiber und Höhe, Industrieareale mit Name und Ausdehnung, Türme/Masten, Kraftwerke, Steinbrüche) und die Wikipedia-Umkreissuche (Flächen wie Landkreise über den Koordinatentyp aus). Gleicher Name am selben Ort wird ein Objekt mit Kennung; gefragte Arten kommen vor den Wikipedia-Funden (sonst verdrängten Kirchen das Sägewerk). Live: „den anderen, großen Turm“ → Sender Brandenkopf, Windräder mit Betreibern, Sägewerk Streit gefunden (kein Artikel → ehrlich). Offen: Bewertung der Ausdehnung ist grob (Bündelradius), Aussichtspunkte ohne Artikel fehlen weiter.
- **Breiter Sichttest (16 Orte DE/FR/UK/NL/CH/US, Daten und Gespräch):** Gut gefunden: Landmarken mit Artikel (Eiffelturm, Kölner Dom, Golden Gate, Matterhorn, Alcatraz, Maeslant-Sperrwerk, Leuchtturm Westerheversand), Windparks mit Betreiber/Höhe, Kraftwerke, Industrie mit Namen, Funktürme. Allgemeine Ursachen der Lücken und Konsequenzen: (1) Die Umkreissuche liefert die nächsten Treffer; in Städten reichten 40 bzw. 100 keinen Kilometer → 500 Treffer, Radius 10 km. (2) Nur nach Nähe sortiert verdrängt Kleinkram Bedeutendes → Bedeutung aus der Artikellänge (Rang und Merkmal „bekanntheit“), Mindestabstand 800 m, in gefragter Richtung nur was dort liegt. (3) Typfilter zu eng oder falsch: `communications_tower` fehlte (Colonius), `isle` als Fläche aussortiert (Alcatraz), Umspannwerke/Schaltanlagen als Kraftwerk → nach OSM-Merkmalen korrigiert. (4) Hindernishöhe nur für den nächsten Turm (Brandenkopfturm und Sender 30 m auseinander). Bleibende Grenzen: Wikipedia-Einträge ohne sichtbares Objekt rutschen mit (Ereignisse, Institutionen; Filter bräuchte Wikidata-Klassen); Schiffe, Verkehr am Boden, Tiere stehen in keiner Quelle (Maren erfand einmal Containerschiffe); Eisenbahnbrücken fehlen in den Kartenkacheln (nur über Wikipedia). Im gemeinsamen Kartenfilter (auch Missionen, unverändert): Brunnen erscheinen als „See“, Moscheen und Tempel als „Kirche“, US-Highways als „Autobahn“, Gipfel nur nach Nähe (Matterhorn erst über Wikipedia).
- **Höhenprofil EFB:** Auto-HDG griff nur einmal, und eine gespeicherte Wahl „Route“ erzwang den leeren Routenmodus. Ohne Route jetzt immer HDG.
- **Abgebrochener Zug:** Ein Flug-Neuladen im Sim (hibernate sim_stopped) verwirft einen fertigen Zug absichtlich; kein Fehler.
- **Log:** Werkzeugaufrufe für Rausschauen, Nachschlagen, Ortserinnerung und Standby loggen jetzt Argumente und Ergebnis (`COMPANION_TOOL call …`), keine Gesprächsinhalte.

## 17.12.2026 – Etappe 6 Freiflug-Passagier: Zielvorrat, Quellen, Live-Korpus

- **Quelle für Ausflugsziele bis 60 NM:** Gemessen um Freiburg. Eigene POI-Kacheln: 48 Kacheln, 634 KB, 1,9 s, 41.000 benannte Objekte, aber ohne Höhe, Wikidata-Kennung oder sonstiges Bedeutungsmaß; „See“ umfasst Löschweiher und Hochbehälter. Eine Rangfolge ginge nur über Namens- oder Wortregeln. Wikipedia-Umkreissuche: höchstens 10 km Radius, Box über 10 km wird abgewiesen. Wikidata-Umkreis mit fester Klassenliste: 2 bis 30 s je nach Last (Unterklassen-Pfade und Bezeichnungen in der Abfrage über 30 bis 60 s, daher Bezeichnungen per wbgetentities), etwa 100 KB CSV, sehr gute Spitzenauswahl (Rheinfall, Hohenzollern, Feldberg, Münster, Hohkönigsburg). Konsequenz: Wikidata als Vorrat, Mittelpunkt auf 0,25° gerundet (Wiederholung aus dem Zwischenspeicher in Sekundenbruchteilen), nach Fehlschlag 60 statt 80 NM. Ganze Inseln über die Fläche (P2046) aussortiert („Großbritannien“ im Lake District). Gegenprobe offen: Kacheln mit `wikidata`/`ele` aus dem Generator könnten Wikidata ersetzen (Neuerzeugung von 17.000 Kacheln).
- **Flugplatzkategorie:** `airport-type-filter` stuft viele GA-Plätze mit IATA oder als medium_airport als `traffic` ein (EDTF, EDTL, LFGA). Ein Filter nur auf `ga` ließ UL-, Paramotor- und Fallschirmgelände übrig. Konsequenz im Zielvorrat: `ga` und `traffic`, ohne OpenAIP-Typ 3 (international) und 5 (militärisch), ohne PPR/privat, ICAO-Kennung zuerst.
- **Ausfall des Vorrats im Gespräch:** Brach die Abfrage ab (30 s), schlug Maren mit dem Fehlertext aus eigenem Wissen „Freiburg direkt vor uns“ vor (1 NM). Konsequenz: Zeitlimit 50 s, ehrlicher Hinweis im Werkzeugergebnis.
- **Rollenbruch (nicht Etappe 6):** Auf „Wo warst du denn schon überall?“ antwortete Maren „mit dir und dem VFR Multitool … in vielen Cockpits“. Persona/Erlebnisse prüfen; Gegenprobe im nächsten Feldtest.
- **Gemini-Zählung:** 39 von 60 freigegebenen Textabrufen (Durchgänge A 11, B 10, C 8, D 10), TTS als Platzhalter, Wikidata/Wikipedia ohne Gemini.

## 17.12.2026 – Feldtest v725 Freiflug (Winzeln, Schramberg): Gedächtnis, Spracherkennung, Einkehr

Quelle: ga-tracker-debug.txt und *-erkannt.txt des Testsystems (Sitzung 10:30Z), Auswertung über die Debug-Sitzung, nur gelesen.
- **Cappuccino nicht behalten:** Der Pilot bat ausdrücklich ums Merken, Maren nahm `merken`. Diese Notizen gelten nur für den Flug (gelöscht bei Landung), und der Gedächtnisauszug lässt Bitten an Maren absichtlich weg („Bitten an dich selbst … sind keine Einträge“). Ein ausdrückliches „merk dir“ erreicht so nie das Langzeitgedächtnis. Die 15 offenen Notizen des Morgens kamen erst beim zweiten Start zum Rückblick (erster Versuch: Zeitlimit 20 s), ohne Getränk. In der Sitzung entstand nur ein verdrehter Eintrag („ich den Cappuccino erst nach der Landung trinken werde“). Nebenbefund: `relation.flights` steht trotz Flug auf 0, `lastAt` seit 06:49Z unverändert. Konsequenz (Vorschlag): ausdrückliches Merken über den Piloten direkt und belegt ins Langzeitgedächtnis; Rückblick-Zeitlimit prüfen.
- **„Maren korrigiert mich“:** Die Erkennung lieferte „Heidenhain“ (Maren), „Schrammberg“, „Jungfern“ (Junghans), „Windeln Schramberg“, „Wärmebild“ (wohl „was gibt's da noch zu sehen“). Maren sieht nur diesen Text und korrigiert ihn. Der neue Kern ruft die Erkennung ohne Schreibhilfe auf (`transcribe({audio, language})`), obwohl der Sprachdienst `hints` kennt und der Missions-Pax sie nutzt. Konsequenz (Vorschlag): Schreibhilfe aus dem Kontext (Name des Passagiers, gesehene und nachgeschlagene Objekte, nahe Plätze, Funkstellen, Ziel), dazu ein Satz im Systemtext, dass Namen verhört sein können und der gemeinte gilt. Keine Wortliste.
- **„Kann man in Winzeln-Schramberg was essen?“:** Nachschlagen fand den Flugplatzartikel (5 Fakten, 3 Abschnitte) und las danach nur „Weblinks“. Es gibt keine Quelle für Gastronomie. Die OpenFreeMap-Kacheln (z14, Schicht poi) führen Restaurants, Cafés und Biergärten mit Namen; der Umgebungsspeicher lädt sie nur um das Flugzeug. Konsequenz (Vorschlag, User-Abstimmung): Einkehr in der Nähe eines genannten Ziels über diese Kacheln.
- **Tempo:** Erkennung 0,85–1,23 s, Antwortzug 0,4–0,7 s, TTS-Stream 0,8–3,3 s, keine Fehler. Hörbarer Versatz an den Stream-Teilen klingt laut User eher natürlich: nur beobachten.
- **Gegenprobe Pizzeria:** Der Wikipedia-Artikel „Flugplatz Winzeln-Schramberg“ (Q1433947) hat nur Geschichte, Meisterschaften, Weblinks; Winzeln und Schramberg nennen keine Platzgaststätte. Die OpenFreeMap-Kachel z14 führt sie: „Fliegerklause Ristorante-Pizzeria da Mario“ (class restaurant).
- **Umgesetzt (lokal, für v726):** `merken` mit `dauerhaft` → `recall.keep` schreibt direkt als art pilot ins Langzeitgedächtnis (nur mit Datei und Vorlieben im Profil), Rückblick-Zeitlimit 40 s. Schreibhilfe der Erkennung aus Passagiername, markiertem Ziel, Nachgeschlagenem, Gesehenem, angebotenen Zielen und Funkliste (`toolbox.transcriptionNames`), dazu ein Satz im Systemtext. Neues Lesewerkzeug `einkehr_suchen` (`tracker-companion-dining.js`, 1,5 km, nur Kachelklassen). Live 17 Abrufe: Cappuccino dauerhaft, Tanknotiz nur im Flug, Einkehr in Schramberg in 0,2 s mit echten Namen. Restbefund: Bei „Jungfern“ ohne Schreibhilfe (Text-Probe) sagt Maren noch „Du meinst bestimmt Junghans!“; im Flug sollte die Schreibhilfe den Namen schon richtig liefern (Feldtest offen). Offen: Flugzähler `relation.flights` blieb 0, nicht geklärt (zählt nur bei `completedFlight` mit `sharedFlights`).


## 17.12.2026 – Etappe 7 Freiflug-Passagier: Ausflüge in der Cloud, Platzsuche „Colmar“

- **Beobachtung:** `ausflug_planen` mit „Colmar“ fand keinen Platz. Die Live-Probe (Sitzung L) zeigte `fehler="Zielplatz nicht sicher gefunden"`, danach fand Maren LFGA erst über `nachschlagen`.
- **Beleg:** In `airports.json` tragen LFGA, LFGC (Strasbourg Neuhof), LFGD (Arbois), LFGE (Avallon), LFGG (Belfort), LFGH (Cosne), LFGI (Dijon Darois) alle die Stadt „Colmar“. `tracker-companion-destinations.js` `lookup` gibt bei mehreren Treffern absichtlich `null` zurück.
- **Konsequenz:** Wer einen dieser Orte beim Namen nennt, bekommt keinen Platz, sondern nur die ehrliche Antwort und braucht die Kennung. Dasselbe betrifft den alten Ausflugsweg und jeden, der den Katalog nach Stadt durchsucht. Die Ursache liegt in den Seed-Daten (Stadtfeld), nicht in der Suche.
- **Offene Gegenprobe:** prüfen, ob noch mehr Länder dieses Muster haben (gleiche Stadt bei vielen Plätzen einer Quelle). Die Daten wurden nicht geändert, das braucht die Freigabe des Users.
- **Cloud-Feld `companionTrips`:** Der Tracker schreibt per `fieldPatch` gegen die gelesene Revision, die Web-App ebenso (Verwerfen). Der Vollprofil-Upload von `sync.js` kennt das Feld nicht und behält den fremden Abschnitt. Gelesen wird ohne eigenes Polling: im Tracker im gemeinsamen 90-s-Abgleich, im Web bei vollständigen Profilabrufen (Stand §22).

### 17.12.2026 – Bodenziele am Zielplatz: OpenFreeMap-POI ohne Bedeutungsmaß

- **Beobachtung:** Für den Ausflugs-Sucher (Umbauplan §22) taugen die OFM-POI-Kacheln (z14) nicht als Quelle für Ausflugsziele.
- **Beleg:** In 7 km um EDTF stehen etwa 180 `attraction/attraction` und 190 `attraction/viewpoint`. Allein der Mundenhof liefert Dutzende Einträge (jedes Gehege: Gibbon, Erdmännchen, Strauß …). Der Rang (`rank`) ordnet nur innerhalb der Kachel, das Münster fehlt als eigene Klasse. Eine Wikidata-Umkreisabfrage mit festen Klassen (8 km, ≥ 2 Sprachversionen) liefert dagegen geordnet Münster, Augustinermuseum, Burg Zähringen, Schlossberg, Mundenhof (Park); Konstanz Mainau, Reichenau; Antwort 0,2 bis 5 s.
- **Konsequenz:** `tracker-companion-trip-scout.js` nutzt Wikidata. OFM bleibt für Einkehr (`einkehr_suchen`), dort ist die Klasse (Café, Restaurant) das Merkmal. Kleine Orte liefern meist nur Kirchen und Kapellen (Winzeln: Burg Herrenzimmern, dann Kirchen).
- **Offene Gegenprobe:** Ländliche Plätze ohne Wikidata-Treffer bekommen keinen Vorschlag; im Feldtest prüfen, ob das stört.


## 17.12.2026 – Stadtnamen im Flugplatzbestand: kopierte Städte in Frankreich korrigiert

- **Beobachtung:** Die Gegenprobe zur Platzsuche „Colmar“ (Etappe 7 Freiflug-Passagier) zeigt dasselbe Muster in ganz Frankreich: Läufe aufeinanderfolgender Kennungen tragen die Stadt eines Vorgängers (LFGC–LFGI „Colmar“, LFGL–LFGV „Dole“, LFET–LFFZ „Guiscriff“, LFGX–LFHN „Verdun“, LFNJ–LFNZ „Mende“, LFPP/LFPQ „Paris“, LFSU–LFSW „Strasbourg“ usw.).
- **Beleg:** Die Werte stammen schon so aus dem Legacy-Bestand (`data/airports-backup-pre-openaip-20260815.json`, z. B. LFCA Châtellerault = „Biarritz“). Regel: In Kennungsreihenfolge des Legacy-Bestands Läufe mit identischer Stadt, in denen mindestens ein Platz laut OurAirports (`municipality`, Stand 2026-10-16) eine andere Gemeinde hat. Geändert wurde jeder Platz eines solchen Laufs, den OurAirports nicht bestätigt und dessen Name die alte Stadt nicht enthält (schützt z. B. LFPT Pontoise). Neuer Wert = `municipality` wortgleich (teils mit Département, z. B. „Avallon, Yonne“), ohne Wert oder ohne OurAirports-Datensatz leer.
- **Umfang:** 50 Gruppen, 199 Plätze, davon 66 leer (17 ohne OurAirports-Datensatz). Änderungsliste: `data/airport-city-fixes-2026-12-17.json`. `tools/build-airports-database.mjs` wendet die Liste nach dem OurAirports-Abgleich an (bricht ab, wenn ein Platz den alten Wert nicht mehr trägt) und vermerkt sie in den Metadaten (`cityFixes`). Neubau ohne Liste ergab byteweise den alten Stand, mit Liste genau die Korrektur. Suchkatalog neu als `snapshot-2026-10-16-v5`, Web-Datenbankversion `snapshot-2026-10-16-merged-v3`, damit Web-Clients neu laden. Selbsttests grün; „Colmar“ liefert im Tracker-Katalog und in der Web-Suche nur LFGA, „Guiscriff“ → LFES, „Pontivy“ → LFED.
- **Bewusst nicht geändert:** Läufe außerhalb Frankreichs (31 Gruppen, 40 Plätze) sind überwiegend bediente Städte statt Gemeinde (EDLP Paderborn/Büren, LGAV Athens/Spata, UKKK Kiev/Kyiv, LTAF/LTAG Adana) und bleiben. Französische Einzelfehler außerhalb von Läufen (Stadt passt weder zu OurAirports noch zum Namen) sind nicht erfasst. „Dole“ bleibt mehrdeutig (Krankenhaus-Landeplatz, „Dole Venecia“ in Costa Rica), „Strasbourg“ jetzt zu Recht (LFST, LFGC Neuhof).
- **Offen:** Der Tracker liest `airports.json` aus seinem Paket; die Korrektur erreicht ihn erst mit dem nächsten Tracker-Release.


## 17.12.2026 – Freiflug-Passagier v729 (Paket A nach Codex-Audit v728): Bestätigung, Navigation, Gedächtnis

- **Bestätigung:** Bis v728 führte ein wiederholter Werkzeugaufruf mit gleichen Argumenten oder gleicher Wirkung den offenen Vorschlag aus. Jetzt gilt nur `bestaetigen` mit der ID. Live (Sitzung W): Auf das „Ja“ zum Vergessen rief Flash-Lite `vergessen` erneut auf, bekam „vorschlag offen, nicht ausgeführt“ und bestätigte im nächsten Schritt. Ausgeführt wurde einmal. Kosten: ein Schritt mehr, der Zug dauerte 1,8 s statt etwa 1 s. Wie oft das passiert, zeigt der neue Abrufzähler.
- **Rückfrage zum Vorschlag** (Sitzung U, „War das wirklich die Frequenz von Freiburg?“): Das Modell schaute in die Funkliste statt den Vorschlag zu wiederholen. Nichts wurde gedreht. Danach verfiel der Vorschlag (Regel: gilt genau einen Zug). Maren stellte eine eigene Frage („Soll ich sie dir jetzt reinrechnen?“). Das folgende „Ja“ erzeugte wieder den festen Vorschlag, die Frage kam also zweimal. Das ist sicher, aber umständlich. Offen bleibt, ob ein Lesezug den Vorschlag offen halten soll. Das würde die Verfallsregel ändern und braucht deshalb eine Entscheidung des Users.
- **Ja ohne Bezug / Ja nach Zielfrage** (Sitzung V): Das Ja ohne Bezug löste nichts aus. „Lass uns nach Lahr fliegen“ wählte diesmal `direct_to` statt `ziel_setzen` (Modellwahl, hingenommen). Das „Ja“ lief über `bestaetigen`, ein paralleler zweiter `direct_to` im selben Schritt bekam „bereits ausgeführt“.
- **Gedächtnis:** Der Auszug nach dem „Merk dir“-Zug legte zusätzlich eine Sitzungsnotiz zum Cappuccino an, obwohl der Prompt Bitten an Maren ausschließt. Der Auszug des nächsten Zugs vergaß sie wieder (`forgot=1`). Nach dem Vergessen waren Langzeiteintrag und Flugnotiz weg (`note_forgotten`), und Maren wusste es nicht mehr. Der Wortlaut der Rückfrage „Soll ich vergessen, dass Trinkt am liebsten Cappuccino?“ kommt aus dem gemerkten Text in dritter Person (kosmetisch, älter).
- **Messung:** `COMPANION_CALLS reason=flight_end|sim_end total=… <modell>=<n>` je Flug, ohne Inhalte; `COMPANION_MEMORY event=extract_skipped queued=3`. Live-Budget: 21 Abrufe.
- **Nachschau hält offen (18.12.2026, User-Entscheidung):** Der Verfall nach Sitzung U (Rückfrage → Funkliste → Vorschlag verfiel → zweite feste Frage) ist behoben: Ein Zug mit nur lesenden Werkzeugen lässt den offenen Vorschlag stehen. Gegenprobe live: Rückfrage hielt offen, das Ja lief über `bestaetigen`, einmal ausgeführt. Grenze bleibt 60 s; jedes andere Werkzeug oder ein Zug ohne Werkzeug lässt weiter verfallen.

## 18.12.2026 – Freiflug-Passagier Paket B: Profilregler und Eigeninitiative 0

- **Beobachtung:** Im neuen Companion-Kern wirkten bis v729 mehrere Regler des Passagier-Editors nicht: Eigeninitiative, Ortsgedächtnis, passende Erinnerungen, VFR-Multitool-Wissen, dazu Neugier, Flugangst und Abenteuerlust.
- **Beleg:** Der Kern liest nur Gesprächigkeit, Humor, Direktheit und Erfahrung (`persona()` in `tracker-companion-core.js`) sowie `fileMemory`, `flightPreferences`, `personalPreferences` und `sharedFlights` (`tracker-companion-recall.js`). `traits.initiative`, `placeMemory`, `contextualRecall` und `knowsMultitool` liest nur der alte Kern (`tracker-companion-runtime.js`). `anxiety` liest kein Tracker-Modul.
- **Konsequenz:** Eigeninitiative 0 wirkt jetzt im neuen Kern (`reserved`: keine Zielfrage, kein Ausflugsvorschlag, keine Nachfrage zur geänderten Route; Erinnerungen und Verkehr bleiben). Die drei Schalter sind im Editor für alle ausgeblendet. Die Web-App weiß nicht, welcher Kern läuft; mit OpenAI-Stimme oder Notschalter läuft der alte Kern und nutzt die gespeicherten Werte weiter. Neugier, Flugangst und Abenteuerlust bleiben sichtbar ohne Wirkung (User: später entscheiden).
- **Live** (11 Abrufe): Stufe 0 blieb 72 s am Boden stumm trotz gespeichertem Ausflug, die bestellte Erinnerung kam. Die Mitte schlug nach 47 s den Ausflug vor.
- **Nebenbefund Bestätigung:** Auf einen offenen Ausflugsvorschlag antwortete der Pilot mit einem anderen Anliegen („Erinner mich in einer Minute an den Motorcheck.“). Das Modell rief im selben Zug `bestaetigen` und `erinnern`. Der Ausflug wurde gestartet und die Route gelegt, ohne Ja. Seit v729 führt nur `bestaetigen` aus, aber ob ein Beitrag zustimmt, entscheidet weiter das Modell.
- **Offene Gegenprobe:** Wie oft passiert das mit anderen Fremdbeiträgen auf eine offene Frage? Mögliche Ursachen: Werkzeugbeschreibung von `bestaetigen`, die feste Rückfrage im Verlauf oder fehlender Hinweis, dass ein anderes Anliegen den Vorschlag offen lässt. Eine Lösung braucht die Freigabe des Users. Eine Wortliste für „Ja“ widerspräche der Regel vom 14.12.2026.

## 18.12.2026 – Freiflug-Passagier Paket C: fremder Beitrag kein Ja, Zurücknehmen

- **Beobachtung:** Bestätigt aus Paket B Sitzung X: `bestaetigen` und `erinnern` liefen im selben Schritt; der Ausflug startete ohne Ja.
- **Beleg:** Die Sperre in `turnTools().run` hielt nur `direct` neben `act` zurück; `bestaetigen` ist kein act-Werkzeug des Werkzeugkastens.
- **Konsequenz:** `bestaetigen` führt nicht aus, wenn derselbe Zug etwas anderes ändert (act/direct anderen Namens, `ablehnen`, `ruhe`, `wieder_reden`); der Vorschlag bleibt offen, seine feste Frage kommt am Ende der Antwort (`event=held`). Dazu `rueckgaengig` für die letzte Karten-/Ausflugsaktion, 5 min, mit fester Rückfrage. Umbauplan §23.5.
- **Live** (15 Abrufe): Der Fall „Ja, und erinner mich …“ lief als `bestaetigen+erinnern` und wurde zurückgehalten. Auf den Motorcheck-Satz allein rief das Modell diesmal kein `bestaetigen`. Zurücknehmen nach Direct-To funktionierte.
- **Grenze:** Ruft das Modell auf einen fremden Satz nur `bestaetigen`, greift die Regel nicht; das fängt nur das Zurücknehmen auf.
- **Nebenbefund Tests:** `tracker-mission-sar-integration.test.js` hat auch auf HEAD a6e4b35af einen roten Fall (zweimal wiederholt); Brand-, Warnungs- und Flugjournal-Tests schwankten nur in der vollen Suite.

## 18.12.2026 – Tracker-Suite: SAR-, Brand-, Warnungs-, Flugjournal- und v699-Tests wackelten unter Last

- **Beobachtung:** Bei fast jedem Tracker-Release wurden `tracker-mission-sar-integration.test.js` (beide „SAR V2“-Fälle) und einige andere Tests in der vollen Suite rot. Einzeln liefen sie meist grün. Auf diesem Mac lief die volle Suite unbelastet zweimal grün (2372/0, ~2 min). Mit 12–14 parallelen Volllast-Prozessen fielen die Tests reproduzierbar, auch einzeln. Die Fehler hängen also an der Rechenlast: Build, andere Suiten, Desktop. Es ging nicht um die Reihenfolge oder gemeinsame Dateien.
- **SAR + Brand (`tracker-mission-fire-integration.test.js`, 2 Fälle):** Die Meldung war `Cannot read properties of null (reading 'state')` nach `confirm_unload`.
  - Beleg: Das Entladen der Kamera erzeugt `scene.cargo_item_transition`. Die Cargo-Visual-Queue entprellt den Effekt mit einem echten Timer (`MISSION_CARGO_OBJECT_ACTION_DEBOUNCE_MS` = 180 ms). Erst dessen ACK lässt den geschlossenen Lauf finalisieren (`finalizeIfClosed`, `activeRun = null`, Lauf wird `lastRun`). Die Tests zählten danach 8 + 20 `setImmediate`-Ticks und erwarteten den Zwischenstand „closed, noch aktiv“. Unbelastet dauerten die Ticks weniger als 180 ms. Gemessen wurde die Freigabe nach ~150 ms bzw. ~1130 Ticks. Unter Last lief der Timer vorher ab, der Lauf war schon ordnungsgemäß freigegeben, und `getExecutionSnapshot()` lieferte `null`.
  - Missionscode ist korrekt, betroffen war nur der Test.
  - Fix: Beide Harnesses warten mit `finalized()` auf den Endzustand, höchstens 5 s. Danach prüfen sie `lastRun.state = completed` und `phase = closed`. Der Brand-Reload prüft den freigegebenen Lauf über `lastExecution` (`poiTask.satisfied`, `fireWatch.assessmentComplete`).
- **Warnungen (`tracker-navigation-audio.test.js`, „warning sequence …“):** Die Meldung war, dass nach der Passagierstimme die Fortsetzung der Warnung fehlte.
  - Beleg: Der Test arbeitete mit festen Wanduhr-Budgets: 30 ms bis zum ersten Clip und 700 ms für den Rest. Die Folge braucht unbelastet schon ~570–600 ms.
  - Zusätzlich konnte der erste 120-ms-Fake-Clip unter Last natürlich enden, bevor die Stimme ihn unterbrach.
  - Fix: Der Test wartet jetzt auf Ereignisse: Clip gestartet, dann Warnung `completed` und nichts spielt mehr. Der erste Fake-Clip endet nur noch durch Unterbrechung.
- **Flugjournal (`tracker-free-flight-recorder.test.js`, Neustart-Fälle):** Ein fester Wartewert `settle()` von 30 ms auf asynchrone `appendFile`-Schreibvorgänge war unter Last zu kurz.
  - Fix: Neu ist `journal.idle()` in `tracker-flight-track-store.js` (additiv, löst auf, sobald die Warteschlange geschrieben ist). Der Test wartet darauf.
  - Laufzeitverhalten unverändert. `tracker.js` ist nicht geändert, die Änderung reist mit dem nächsten EXE-Build mit.
- **Intercom v699 (`tracker-mission-execution-runtime.test.js`):** Die Logprüfung `/118|Freiburg/` traf auch zufällige Ziffern.
  - Beleg: In den 24 Logzeilen stehen 17 aus Zeitstempeln abgeleitete Hex-Zustandshashes (`stateHash=mex1-xxxxxxxx-…`). „118“ darin trifft pro Lauf mit einigen Prozent.
  - Fix: Geprüft werden die geheimen Inhalte selbst: `118[.,]255`, `128[.,]950`, `Freiburg`, `LANGEN`.
- **Zwei weitere Fälle derselben Art** zeigten sich erst bei einem vollen Lauf unter künstlicher Last:
  - `tracker-free-flight-runtime.test.js` („recovered flight without telemetry …“) wartete fest 30 ms auf das Journal. Jetzt wartet er auf `rt.store.journal.idle()`.
  - `tracker-efb-http-server.test.js` („map tile disk cache reports its size …“) wartete fest 80 ms auf den Kachel-Schreibvorgang, der nach der Antwort läuft. Jetzt fragt der Test die Statistik ab, bis die Datei gezählt ist. Das ist keine Produktivänderung.
- **Konsequenz:** Tests mit echten Timern nicht über feste Tick-Zahlen oder Millisekunden-Budgets prüfen. Stattdessen auf den belegbaren Endzustand bzw. das Ereignis warten, mit großzügiger Obergrenze nur für den Fehlerfall. Wackelt ein Test nur in der vollen Suite, ihn zuerst einzeln unter künstlicher CPU-Last laufen lassen (z. B. 12× `node -e "while(…){}"`).
- **Gegenprobe:** Die reparierten Dateien liefen 5 Runden unter 14-facher Volllast, 30 von 30 grün. Die volle Suite lief mit allen Fixes dreimal grün (2372 bestanden / 0 Fehler / 2 übersprungen): zweimal unter 8-facher Volllast, einmal unbelastet.

## 18.12.2026 – Freiflug-Passagier Paket D: Gedächtnis sichern, Auswertung mit Belegen, Funk aus dem Katalog

- **Beobachtung (Bodentest v731, EDTW):** Ein paar Dinge gingen verloren oder waren falsch:
  - Die Frage „Wohin?“ ging mit `reason=playback` verloren. Die Ausgabe am PC war noch nicht bereit, und es gab nur einen Versuch je Flug.
  - Standby „Freiburg“ wurde nicht gefunden, weil die Funkliste nur die 16 nächsten Plätze enthält.
  - „Brantenkopf“ (verhört für Brandenkopf) wurde nicht gefunden.
  - Ein Direct-To „nach Freiburg“ landete in der Stadtmitte.
  - Das Gedächtnis legte Dubletten an und führte erledigte Aktionen als „offen“.
- **Ursache Gedächtnis:** Auszug und Rückblick sahen nur den Gesprächstext, nicht, was im Zug tatsächlich ausgeführt wurde.
- **Ursache Regler:** Jede Profiländerung, auch ein Regler im selben Profil, lud das Gedächtnis neu und holte den Rückblick mitten im Flug.
- **Konsequenz:**
  - Der Kern gibt die Ergebnisse ausgeführter Werkzeuge als belegte Fakten an `afterTurn`.
  - Erst eine gescheiterte Wiedergabe gibt die Frage zu Flugbeginn zurück (`toolbox.failed`). Danach folgt höchstens ein zweiter Versuch.
  - Sicherungspunkte: Motor aus oder 10 min am Boden nach der Landung, und 30 min Gesprächspause. Gesicherte Notizen bleiben im Gespräch.
  - Beim Trackerende sichert der Tracker zuerst, höchstens 15 s. Der Desktop wartet auf `graceMs` aus der Abmelde-Antwort; ältere Desktops brechen nach 4 s ab, dann holt der nächste Start den Rest nach.
  - Ein Regler im selben Profil übernimmt nur die Werte.
  - Ein Standby für eine Station außerhalb der Liste kommt aus dem vollen Nearest-Umkreis (gleiche Abfrage, 50 NM).
  - Ortsnamen werden einmal über die unscharfe Titelsuche korrigiert, höchstens 2 Zeichen.
  - Hat ein Ort einen gleichnamigen Flugplatz im Umkreis von 15 km, bietet die feste Frage den Platz an. Ausnahme: `ortsmitte`. Umbauplan §23.6.
- **Leistung (nur festgehalten, nicht behoben):** Beim Direct-To hing die Hauptschleife 1,5–2,5 s (`TRACKER_TELEMETRY_DELAY`), während der Navigationsspeicher bis 18,6 MB lud.
  - Das betrifft alle Navigationsaktionen, nicht nur den Passagier.
  - Offene Gegenprobe: Ladezeit des Speichers messen, Ladevorgang aus der Hauptschleife lösen (zerlegen oder in einen Worker).
- **Grenzen:**
  - Nach einem Sicherungspunkt kann ein Profilwechsel dieselben Notizen beim alten Profil ein zweites Mal in den Rückblick geben. Der Rückblick ersetzt gleiche Themen.
  - Der Flugplatz zum Ort wird über den Katalognamen oder die Stadt gefunden. Ein Platz, der anders heißt als sein Ort, wird nicht angeboten.
- **Live-Probe 18.12.2026 (25 Gemini-Abrufe, D1–D4):**
  - Bestätigt: Standby aus dem Verzeichnis, Namenskorrektur Brantenkopf → Brandenkopf, Flugplatzangebot für Freiburg und Lahr. Bei Lahr ersetzte der Auszug den Eintrag (`replaced=1`).
  - Offen: Das Modell setzt `ortsmitte` nicht von sich aus. Es trifft die Stadt über den vollen Wikipedia-Namen; das nehmen wir als Modellschwäche hin.
  - Live ungeprüft (Budget): Auszug nach dem Ausflug und Rückblick; das ist bisher nur durch Unit-Tests belegt.

## 18.12.2026 – Web: Glareshield-Schatten blinkt bei geöffneten Missionsanfragen · Basis 549db5ebe

- **Beobachtung (User):** Im NavCom-Design blinkt der Schatten des Glareshields, solange das Feld „Missionsanfragen“ aufgeklappt ist.
- **Beleg (Code):** `render()` in `mission-followup.js` leerte das Banner (`innerHTML = ''`) und baute alle Karten bei jedem Aufruf neu, auch ohne Änderung. Aufgerufen wird es über `writeRequests` (jeder Cloud-Abgleich mit `followUpRequests`) und über `vpRefreshWeatherDebugReport` → `missionFollowupInit` (u. a. Missions-Phasen-Debug bis zu 1×/s, Szenen-Debug-Ereignisse). Das Banner liegt direkt unter dem Glareshield, dessen `filter: drop-shadow` bei jedem Austausch darunter neu gezeichnet wird.
- **Konsequenz:** Banner wird jetzt außerhalb des DOM gebaut und nur bei geänderter Darstellung oder geänderten Daten ausgetauscht. Lokale Messung (Chrome): 40 Refresh-Aufrufe → 0 DOM-Ersetzungen; vorher je Aufruf eine.
- **Offene Gegenprobe:** Blinken im Browser des Users (vermutlich Safari) nach Ausrollen bestätigen. Bleibt es, ist der nächste Verdacht die Ebenenbildung des `drop-shadow`-Filters selbst (eigene Compositing-Ebene fürs Glareshield).
- **Für andere Bereiche:** Häufig gerufene Render-Funktionen unter dem Glareshield (oder unter anderen Filter-Ebenen) nicht blind per `innerHTML` neu aufbauen.
- **Nachtrag (iPhone-Video nach v2720):** Blinken blieb. Bildanalyse: Der Schatten unter dem Glareshield fällt in unregelmäßigen Abständen (0,1–0,5 s) ganz weg, kein Takt aus dem Code. Ursache ist die iOS-Darstellung des CSS-`filter: drop-shadow` am Glareshield. Seit Web v2721 malt `glareshield.js` den Schatten als eigene SVG-Form (Kontur 7 px tiefer, `feGaussianBlur` 3,5) hinter dem Material; der CSS-Filter ist entfernt. Optisch in Chrome gerade und gebogen gleich. iPhone-Gegenprobe offen.

## 18.12.2026 – Freiflug-Passagier Paket E: Feldtest v732 · Basis a7c3276e0

- **Beobachtung (Feldtest EDTW, 29 Züge):** sofortiges `direct_to` ohne markiertes Ziel (5 ×); Direct-To zum Ziel des angenommenen Ausflugs stellte ihn zurück; „nimm das zurück“ löschte das Ziel über `ziel_entfernen`; ein verhörtes „Hören“ löste `ruhe` aus, danach blieb Maren bis zum Ende stumm und der offene Rhein-Vorschlag ging verloren; die Rhein-Erinnerung scheiterte beim Bestätigen („Ort nicht sicher gefunden“); der Auszug schrieb aus einem Vergessen-Zug einen neuen Eintrag; der Rückblick ersetzte eine Vorliebe durch einen Tagesplan; der Aufnahmeordner hielt nur 60 Dateien (Pilotentexte der Züge 1–9 fehlten).
- **Ursachen (Code):** `direct_to` hatte keinen Vorlauf über das Ziel; das Zurückstellen prüfte nur „Ausflug angenommen“, nicht das Ziel; `ziel_entfernen` stand neben `rueckgaengig`; Ruhe war ein Schalter ohne Ende, und ein Ruhe-Zug verwarf offene Vorschläge wie jeder andere Zug; das Bestätigen suchte den Ort erneut über das Ortswissen statt über die Kartenlinie; `afterTurn` wertete jeden Zug aus; `ersetzt` im Rückblick prüfte die Art nicht; Desktop behielt fest 20 Fragen.
- **Konsequenz:** Umbauplan §23.7 „Stand Paket E“. Alles im Code, keine neuen Promptregeln oder Wortlisten.
- **Live-Probe (30 Abrufe):** E1–E5 und E7 bestätigt. Neuer Befund: Rief das Modell auf ein Ja das gleichwertige Werkzeug unter anderem Namen (`ziel_setzen` statt des als Ziel gestellten `direct_to`), stellte der Kern einen zweiten, gleichen Vorschlag. Behoben über `proposal.as` (Vorschlag gilt als das Werkzeug, dessen Wirkung er hat). Für andere Werkzeuge mit Umleitung gilt dasselbe Muster. E6 (Gedächtnis) und E8 (Zeit-Erinnerung) live offen.
- **Grenzdaten OpenFreeMap (Probe 18.12.2026):** `boundary` admin_level 2 trägt `adm0_l/adm0_r` uneinheitlich: am Oberrhein bei Lahr nur `FRA`, am Hochrhein `CHE`, bei Kufstein (DEU/AUT) gar keinen Code. Ein Länderfilter muss Linien ohne Code zulassen; wer Grenzen nach Land auswerten will, kann sich nicht auf beide Seiten verlassen.
- **Für andere Bereiche:** Landesgrenzen stehen jetzt im Umgebungsspeicher des Trackers (`cache.borderNear`, nur Fernkacheln z12). Die geteilte `mission-pax-landscape-core.js` (Web-Missionen) bleibt unverändert; wer Grenzen dort braucht, muss die Klassifikation dort gesondert freigeben lassen.
- **Nur festgehalten (nicht behoben):**
  - EFB meldet beim Start einen `TypeError` (Paket 0.4.28, `core-error`). Offene Gegenprobe: Stack aus dem EFB-Log.
  - Hauptschleife hängt bis 2,6 s (`TRACKER_TELEMETRY_DELAY`), passt zum Befund vom Navigationsspeicher (Paket D).
  - Relay-Handshake-Timeout etwa alle 15 min. Offene Gegenprobe: Zeitpunkte gegen Crew-Live-Socket und Worker-Logs legen.
  - Speichern beim Beenden über den Button mit Desktop 1.7.23 ist noch ungeprüft (im Test lief 1.7.22/v731).

## 18.12.2026 – CLEAR ließ den angenommenen Ausflug aktiv · Basis f476c2fc9

- **Beobachtung (Feldtest, User):** Ausflug nach Friedrichshafen angenommen, danach mit CLEAR die App geleert. Maren kam sofort wieder mit Friedrichshafen (`COMPANION_TRIPS accepted to=EDNY` nach Neustart).
- **Beleg (Code):** `resetApp()` (`app.js`) rief nur `gaClearSharedMission` auf. Das Cloud-Feld `companionTrips` behielt `startedAt`, und `pax-companion-trips-core.js` hält einen Ausflug 12 h für aktiv (`ACTIVE_MS`).
- **Konsequenz (User-Entscheidung):** CLEAR stellt einen heute angenommenen Ausflug zurück, löscht ihn aber nicht (`core.postpone` wie „Ausflug verschieben“, Feld-Patch gegen die gelesene Revision). Vorhaben, Orte und Briefing bleiben, der Ausflug steht wieder geplant im Seitenmenü. Der CLEAR-Dialog nennt das (DE/EN). Ohne Cloud meldet die App, dass das Zurückstellen nicht ging. Web v2724, kein Tracker-Build.
- **Übernahme im Tracker:** über den Companion-Abgleich alle 90 s (`tracker-companion-cloud.js`). Der Missions-Anstoß (`cloud_mission_changed`) liest nur Mission und Freiflug-Route, nicht `companionTrips`. Bis zu 90 s nach CLEAR kann Maren den Ausflug also noch kennen. Ein sofortiger Abgleich bräuchte eine Tracker-Änderung (Anstoß auch für `companionTrips`).
- **Nur festgehalten (nicht behoben), betrifft jede Freiflug-Route:** CLEAR räumt die Freiflug-Route im Tracker nicht ab. `_publishSharedMissionReplacement(null)` leert nur `activeMission`/`activeMissionTrackerSeed`; `freeflightNavigation` bleibt aus dem gelesenen Profil stehen. Der Tracker räumt seine Route nur beim Start eines Missionslaufs (`cockpitTools.clear()`), und `adoptCloud(null)` ändert nichts. Eine Ausflugsroute (vom Tracker gelegt, lokal gespeichert) bleibt also nach CLEAR im Tracker liegen; vermutlich kommt sie über `navigation_get`/Broadcast auch zurück in die App (nicht nachgestellt). Offene Gegenprobe: im Sim nach CLEAR prüfen, ob die Route in Tracker, EFB und App bleibt. Für eine Lösung bräuchte die App einen Navigations-Intent „Route abräumen“ im Tracker (Tracker-Build).
- **Nachtrag (User-Entscheidung 18.12.2026): Route wird mit abgeräumt, auch ohne Verbindung.** CLEAR am Mittag, Sim und Tracker erst am Abend ohne App: Die Löschung muss über die Cloud wirken. Umsetzung:
  - App (Web v2725): CLEAR schreibt zusätzlich `freeflightNavigation: null`. Andere Geräte und der Tracker übernehmen so keine alte Route aus der Cloud.
  - Tracker (ab v734): Der Cloud-Abgleich der Missionssteuerung merkt sich die angewandte Revision dauerhaft (`cloud-mission-control-*.json`) und ruft `clear(control)` genau einmal je neuer Löschung auf, auch beim ersten Start Stunden später. Dort räumt er jetzt die Freiflug-Route samt Zielmarke ab (`cockpitTools.clearFreeflight()`, auch die gespeicherte Datei) und meldet die leere Route an App und EFB (`FREEFLIGHT_CLOUD_CLEARED`). Nie während eines Missionslaufs.
  - Nur CLEAR zählt: `gaClearSharedMission` schreibt `operationId` „clear:<Revision>“. Der Abschluss einer Mission löscht den Slot mit „completed:<runId>“; eine danach gelegte Route (etwa Direct-To nach der Landung) bleibt dann stehen. Prüfung über das technische Kennzeichen, keine Semantik.
  - Grenzen: Ein Tracker ohne gemerkte Revision (Neuinstallation, ausdrücklicher Missions-Reset) wendet die zuletzt gespeicherte Löschung einmal an und räumt dabei eine lokale Freiflug-Route ab. Ein CLEAR, das ein Tracker bis v733 schon verarbeitet hat, holt v734 nicht nach. Nach CLEAR gelegte Routen übernimmt der Tracker weiter aus der Cloud (Abräumen vor dem Übernehmen im selben Abgleich).

## 18.12.2026 – Ausflüge wieder im Banner der Folgemissionen, Briefing-Karte im EFB schließbar · Basis 138a200a3

- **Beobachtung (User):** Paket E Punkt 7 war falsch verstanden. Gemeint war nicht, die Ausflüge aus dem Banner der Folgemissionen zu nehmen, sondern die Karte mit Text, die bei aktivem Ausflug über der Karte steht und sich nicht schließen ließ.
- **Beleg (Code):** Das ist die Freiflug-Briefing-Karte im EFB-Kartentisch (`trackerFreeflightBriefing`, `updateFreeflightBriefing` in `tracker-efb-kartentisch-host.js`). Sie erscheint bei jeder Freiflug-Route mit Briefing (`navigationOnly` + `briefing`), beim Ausflug mit Titel „Ausflug mit …: A → B“ und Briefingtext, über dem Routenfortschritt, bis 150 px hoch, ohne Schließknopf. Die Web-App zeigt das Briefing nur im Briefing-Fenster, nicht auf der Karte.
- **Konsequenz:** Ausflüge stehen wieder im Banner der Folgemissionen (Änderung an `mission-followup.js` aus d9609b816 zurückgenommen) und zusätzlich im Seitenmenü. Die EFB-Karte hat ein × (Schließknopf); dasselbe Briefing bleibt danach zu, ein neues erscheint wieder (geht mit Tracker v734).
- **Bestätigt (User 18.12.2026):** Es war diese Karte.
- **Zurückgestellt in Planung sichtbar (User-OK 18.12.2026):** Ein Ausflug, den der Passagier vor dem fertigen Briefing gestartet hat (`status 'planning'` + `startedAt`), war nach CLEAR bzw. Verschieben weder im Banner noch im Seitenmenü zu sehen, bis der Tracker das Briefing nachschrieb. `items()` in `companion-trip-offers.js` zeigt jetzt auch Zeilen mit `postponedAt`. Web v2725.

## 19.12.2026 – Freiflug-Passagier Paket F: Log-Rotation, Wiedergabe-Ende, Höhe · Basis e932a633b
- **Log-Rotation verlor Zeit (Beobachtung):** In `ga-tracker-debug` fehlten auf dem Sim-PC 21:23–21:59Z zwischen den rotierten Dateien. **Beleg:** `tracker-async-debug-log.js` (Tracker) und `tracker-debug-log.js` schrieben beim Rotieren nur das letzte 512-KB-Ende der 8-MB-Datei nach `.1`. Je Rotation gingen also etwa 7,5 MB verloren (rund 35 min bei viel Telemetrie). **Konsequenz:** Rotieren benennt die Datei jetzt um (Rückfall: kopieren, dann das Ende), nur Dateien über der doppelten Grenze werden gekürzt. Bisherige Logauswertungen mit Lücken zwischen `.1` und aktuellem Log haben hier ihre Ursache. Geht mit Tracker v735.
- **Wiedergabe-Ende spät (Beobachtung):** Zug 63 war nach 2,8 s abspielbereit, das Ende kam erst nach 28,2 s, Zug 64 fiel als `busy` weg. **Beleg:** Kein Detail-Log; der Rest eines gestreamten TTS-Beitrags hatte keine Zeitgrenze, und `playCompanion` wartete nur auf das Ende-Signal des Abspielgeräts (Lease 30 s). **Konsequenz:** Zwei Grenzen: `COMPANION_API TTS_STREAM rest_late` (3 s nach dem letzten Teil) und `VOICE_PLAYBACK_END_ASSUMED` (WAV-Dauer + 4 s + 25 % ab dem Abholen). **Offene Gegenprobe:** Im nächsten Sim-Log prüfen, welche der beiden Zeilen auftritt.
- **Höhe MSL war die wahre Höhe:** Der Begleiter bekam nur `PLANE ALTITUDE`, nicht die angezeigte Höhe. Bei abweichendem QNH oder Temperatur hätten Höhenerinnerungen um etwa 100 ft vom Höhenmesser abweichen können. **Konsequenz:** `tracker.js` liest jetzt `INDICATED ALTITUDE` als optionale Variable ganz am Ende des Hauptpakets (`indicatedAltFt`). Begleiter-Lagesatz und Höhenerinnerung nutzen diesen Wert, mit der wahren Höhe als Rückfall. **Offene Gegenprobe:** Im Sim-Log darf kein `TRACKER_GPS_DEFINITION_ERROR` für `INDICATED ALTITUDE` stehen; der Lagesatz muss zum Höhenmesser passen.

## 19.12.2026 – Freiflug-Passagier Paket G: Position bestimmen · Basis 222556eb9
- **VFR-Meldepunkte fehlen dem Companion (Beobachtung):** Für `position_bestimmen` sollten Meldepunkte in der Nähe dazukommen. **Beleg:** Meldepunkte lädt nur `tracker-navpoints.js` (über `tracker-navigation-data.js`) für die EFB-Karte, asynchron über das Netz; Funkliste und Werkzeugkasten haben sie nicht. **Konsequenz:** Weggelassen, nichts neu gebaut. Sollen sie dazukommen, wäre ein synchroner Vorrat im Tracker nötig.
- **Kein Kurs über Grund im Tracker (Beobachtung):** Die Telemetrie liefert nur `PLANE HEADING DEGREES TRUE`, keinen Ground Track. **Konsequenz:** `tracker-companion-position.js` leitet den Kurs aus zwei Positionsproben ab (mindestens 0,05 NM, höchstens 30 s alt, ab 30 kt, nicht beim Slew), sonst gilt der Steuerkurs. **Offene Gegenprobe:** Bei starkem Seitenwind im Feldtest vergleichen.

## 20.12.2026 – Testflug vom 19.12. · Desktop 1.7.24, Tracker v736 · Basis 58aa29bd7

- **Intercom am CLS-60.** Im Funk-Pause-Log um 18:45:15–34 UTC melden drei Geräte dieselbe VID/PID `0483/572C`. Button 15 wird auf ID 1 (32 Tasten) gelernt. `Locate` in `desktop/lib/windows-input.cs` nimmt den ersten Treffer, ID 0 (0 Tasten). Mit den geloggten Geräten lokal reproduziert. Trotz `connected=true` kein `INPUT button down/up`, kein `INTERCOM SPEECH`. Der erfolgreiche Mikrofontest umgeht die Taste. Gegenprobe mit freier Tastaturtaste. Bei mehreren Treffern die passende gelernte ID und die Tastenzahl berücksichtigen, auch beim Wiederverbinden. Die Funk-Pause nutzt denselben Helfer.
- **PAX-Menü.** Alle 13 Vorbereitungen der Antworttabelle scheitern mit `reason=json_error` nach HTTP 200. Der genaue JSON-Fehler bleibt offen. Bei leerer Tabelle bleibt der Live-Prompt erhalten. Das erklärt den fehlenden Tastendruck nicht.
- **Automatischer Missionsabschluss.** Nach `end_ready` am Ziel (zuletzt 20:40:25 UTC) folgen ab 20:45:59 UTC fehlende Bodenwerte und Pause beim Wechsel zur Weltkarte. Die gespeicherte Ereignisfolge endet mit `GROUND_HANDLING_INVALIDATED`. Damit fehlt `groundStill` für `simulatorEndCloseReady`. Um 20:48:34 UTC folgt `awaiting_decision`, am Folgetag lädt derselbe Lauf erneut. Lokale APT-Gegenprobe ohne offene Entladung ergibt bei direkter Trennung `completed`, bei fehlenden Bodenwerten oder Pause vor der Trennung jeweils `awaiting_decision`. Für den automatischen Abschluss den letzten bestätigten Stillstand am Ziel bei Sim-Ende gesondert prüfen. Erneutes Rollen, offene Entladung und Kontrolle müssen den Abschluss weiterhin sperren.

### Lokale Korrekturen zum Testflug vom 19.12.

- **Sprechtaste.** Der Windows-Helfer prüft beim Start und Wiederverbinden zuerst die gespeicherte ID und die Tastenzahl. Bei veränderter ID darf nur ein eindeutiger passender Anschluss übernehmen. Die C#-Probe mit den drei CLS-60-Einträgen wählt jetzt ID 1. Am Gerät noch `storedId=1 button=15 locatedId=1`, Druck, Loslassen und `INTERCOM SPEECH` prüfen.
- **Antworttabelle.** Gemini erhält ein JSON-Schema für die angebotenen Fragen, OpenAI den JSON-Modus. Der lokale Test prüft beide Anfragen mit simulierten Antworten. Die echte Providerantwort fehlt im Log. Im nächsten Flug auf `PAX_ANSWER_TABLE status=ready` achten.
- **Flugende.** Die nachgestellte Folge aus Parken, fehlenden Bodenwerten, Pause und Trennung endet jetzt mit genau einem abgeschlossenen Flugbucheintrag. Gegenproben mit Rollen, Abheben, ausstehender Entladung und offener Kontrolle enden mit `awaiting_decision`. Die Wiederherstellung ist am Eintrag `MISSION_SIM_END_CLOSE status=restored_stop` erkennbar. Kein nachträglicher Abschluss bereits unterbrochener Läufe.

## 22.12.2026 – Freiflug-Passagier Paket H: Zielvorschläge nach Persona · Basis c6d79ed14

- **Ursache der Wiederholung.** `createGoalStore` hielt Gesagtes nur bis zum Flugende. Mit echten Wikidata-Daten ergab der alte Code ab Winzeln an sieben simulierten Tagen jedes Mal Rheinfall, Rottweil-Zepfenhahn und Burg Hohenzollern. Mit Verlauf je Profil kommen dieselben Ziele erst nach 14 Tagen wieder nach vorn. Rangfolgen und offene Punkte in §23.11 des Umbauplans. Gegenprobe im Feld offen.
- **Profil erreichte die Zielauswahl nicht.** Der Werkzeugkasten gab `setProfile` nur an Zurücknehmen und Ausflüge weiter. Neue Bausteine mit Profilbezug dort eintragen.
- **Wikidata 429.** Nach acht Abrufen der Vergleichsmessung lehnte Wikidata die nächste Umkreisabfrage ab. Der Vorschlag bestand dann nur aus Flugplatz und geplantem Ausflug. Messungen mit gespeicherten Antworten wiederholen.

## 22.12.2026 · Intercom-Spracherkennung, Stufe 1 (Umbauplan §23.12) · Basis c6d79ed14

- **Beobachtung.** Transkripte sind ungenau, kurze Antworten gehen verloren. Geprüft mit künstlichen Sätzen (macOS-Stimmen, Cockpitgeräusch), echtem Aufnahmepuffer, echter Erkennung und 115 Gemini-Abrufen. Das belegt den Aufnahmeweg, nicht die Güte der Modelle bei echter Stimme.
- **Verlust vor der Erkennung.** Während der Passagier spricht, liefert `ask` in `tracker-companion-core.js` `busy`, es findet keine Erkennung statt (nachgestellt). Missionen halten die Aufnahme dagegen zurück (`tracker-pax-speech.js`). Unter 400 ms Tastendruck verwirft schon die Desktop-App.
- **Erfundener Text, nur Intercom-Modell „Qualität“.** Bei „Standard“ (`free`, Voreinstellung) läuft zuerst Flash-Lite. 3 Flash Preview mit Namensliste: 13 von 15 kurzen Aufnahmen verworfen (`implausible`), Inhalt waren Funksprüche aus der Namensliste. Ohne Liste 0 von 6, Flash-Lite mit Liste 0 von 6. Der Test vom 07.12. (0 von 80 erfunden) enthielt fast nur lange Sätze. Die Längenprüfung lässt bis 40 Zeichen immer durch, kürzere Erfindungen fielen also nicht auf.
- **Aufnahmeweg.** `encodeWav` spiegelt Anteile über 8 kHz ungedämpft, messbar nur bei starkem Zischen. Bei 44,1 kHz sind gespiegelte Töne nur 1 bis 3 dB leiser. Ende fehlt um 0 bis 85 ms (44,1 kHz: bis 93 ms). Pegel nach Spitze ohne messbare Wirkung.
- **Schalter.** `sttPin` und gemerkte Modellausfälle erreichen den Freiflug-Kern nicht (nachgestellt mit 503 in zwei Zügen).
- **Konsequenz.** Vorschlag für Stufe 2 in §23.12. **Offene Gegenprobe:** im Sim-Log `PAX_STT … status=implausible` und `COMPANION_TURN … event=aborted … reason=busy` zählen, echte Aufnahmen nach `docs/Intercom Test Protocol.md`.

### 22.12.2026 · Beginn der hörbaren Wiedergabe ist im Tracker belegbar, das Ende allein nicht immer
- **Beobachtung:** Das Abspielgerät meldet Abholen, Verlängern und Ende, aber keinen eigenen Beginn. `VOICE_PLAYBACK_END_ASSUMED` setzt das Ende nur an.
- **Beleg:** `tracker-voice-service.js` (`playCompanion`), Test „companion playback proves its audible start only from a reported end“.
- **Konsequenz:** Spätester Beginn = gemeldetes Ende minus Tondauer (`onHeard`). Zustimmungen im Freiflug stützen sich darauf; ohne gemeldetes Ende gilt der Beginn als unbelegt.
- **Offene Gegenprobe:** Verspätete Endmeldungen unter Last (bis 24 s am 10.12.2026) machen ein frühes „Ja“ unbelegt, Maren fragt dann noch einmal. Wie oft das im Flug vorkommt, zeigt `event=held` direkt nach `event=waiting`.

### 22.12.2026 · Intercom-Aufnahme verliert Tonstücke, wenn der Hauptthread hängt
- **Beobachtung:** In 9 von 20 echten Rohaufnahmen (Desktop, 44,1 kHz) steht ein Stück von 6 bis 186 ms bitgleich doppelt, immer genau zwei 4096er-Blöcke versetzt, ab Blockgrenze, Länge ein Vielfaches von 128 (einmal zusätzlich vier Blöcke). Die frühere Stelle ist die falsche, dort fehlt der echte Ton. Zusammen 0,89 s. Die Gesamtlänge bleibt gleich.
- **Beleg:** Nahtprüfung an beiden Stellen (früh Median 0,92/0,98, spät 0,41/0,41; 1 = Bruch). Nachgestellt mit Zählsignal in Electron 43.2: Hänger bis 90 ms ohne Verlust, 6 × 120 ms: 29 ms, 6 × 200 ms: 354 ms, 6 × 500 ms: 2090 ms. AudioWorklet im selben Lauf: 0 ms.
- **Konsequenz:** `ScriptProcessor` in `desktop/ui/pax-talk.js` war die Ursache, nicht Mikrofon oder Erkennung. Aufnahme läuft jetzt im AudioWorklet und wird nach der Audiouhr geschnitten (§23.12). Gleicher Test mit echtem Desktop-Code: 6 × 500 ms Hänger vorher 2107 ms Verlust, nachher 0 ms. Haltezeit gegen Dauer zeigt den Fehler nicht, darum `repeatMs`, `missingMs`, `clockMs`, `stallMs` je Aufnahme im Log.
- **Offene Gegenprobe:** `stallMs` und `clockMs` am Testsystem mit echtem Headset.

### 22.12.2026 · Jede Tracker-Logzeile baut die Desktop-Oberfläche komplett neu auf
- **Beobachtung:** `addLog` in `desktop/lib/tracker-process.js` meldet je Zeile den ganzen Zustand; `state:changed` rendert alles neu, auch die Anzeige der 160 Logzeilen. Der Hauptprozess liest dafür je Zeile die Einstellungen synchron von der Platte.
- **Beleg:** Echte Oberfläche in Electron 43.2 mit künstlichem Zustand: Median 6 ms je Zeile, bei vierfach gedrosselter CPU 14 ms. Untergrenze, weil ein Teil der Empfänger mit dem künstlichen Zustand abbrach.
- **Konsequenz:** Schwälle von Logzeilen halten das Fenster über 90 ms an. Die Intercom-Aufnahme verträgt das jetzt. Bündeln der Meldungen wäre eine eigene Änderung, nicht gebaut.
- **Offene Gegenprobe:** Ob das am Testsystem der Auslöser war, ist nicht belegt.

### 22.12.2026 · Kartenobjekte: Name und gleichnamiger Artikel belegen noch kein passendes Objekt
- **Beobachtung:** Im Zeitrafferflug verdrängten Teiche und Kuppen aus bis zu 11 km die Burgen. Manche Kartennamen sind nur die Gattung („Étang“, „Schloß“). Zum Gipfel „Glasberg“ kam der Artikel über das Märchenmotiv, zum Fluss „Gutach“ der über die Gemeinde.
- **Beleg:** `tracker-companion-remarks.test.js` (Zeitrafferflug), Live-Probe R2 (`tools/companion-goal-live-probe.cjs`), direkte Abfrage von `tracker-place-knowledge.js`: Der Märchen-Artikel hat keine Koordinaten, der Gemeinde-Artikel eigene.
- **Konsequenz:** Bemerkungen (§23.13) nutzen engere Reichweiten, ziehen Objekte mit Artikel vor und nehmen bei festen Objekten nur Artikel mit eigener Lage. Das gemeinsame Ortswissen ist unverändert, `nachschlagen` kann den Märchen-Artikel also weiterhin liefern.
- **Offene Gegenprobe:** Ob `tracker-place-knowledge.js` bei Flüssen die Artikelart aus Wikidata prüfen soll. Betrifft auch `nachschlagen` und Ziele, darum hier nicht geändert.

### 22.12.2026 · Sprachmodell ergänzt Aussehen, wenn nur Name und Lage bekannt sind
- **Beobachtung:** Aus Name, Art, Richtung und Entfernung machte Flash-Lite „steil“, „winzig“ und „blitzt in der Sonne“.
- **Beleg:** Live-Probe R1/R2, 14 Bemerkungen vor der Änderung. Danach mit einem Zusatzsatz, dass Aussehen, Größe, Licht und Betrieb unbekannt sind: 5 Bemerkungen, nur noch „schlängelt sich“ und „alte Festung“.
- **Konsequenz:** Die Aufgabe nennt, was unbekannt ist, ohne Beispielsätze.
- **Offene Gegenprobe:** Kleine Stichprobe; im Feldtest mithören, besonders nachts und bei schlechter Sicht.

### 22.12.2026 · Übelkeit und Rauschen in den Missionskernen (Paket I2)
- **Beobachtung 1:** `mission-comfort-core.js` zählt jede Überschreitung einer Grenze neu und kennt keine Hysterese. Rauscht Schräglage um 34° oder Wind um 24 kt, entstehen aus einem Ereignis viele.
- **Beleg:** Test „noise around a limit …“ in `tracker-companion-stomach.test.js`. Ohne die Haltezeit im Freiflug-Baustein wird er rot.
- **Beobachtung 2:** `tracker-pax-nausea-core.js` setzt `lastRiseAt` erst ab 0,5 Punkten je Messung. Dauernde Turbulenz hebt den Wert bei zwei Messungen je Sekunde nur um Bruchteile. `feelingText` sagt dann „es wird langsam besser“, obwohl es schlimmer wird.
- **Beleg:** Test „steady turbulence …“, ohne die Korrektur im Freiflug-Baustein rot.
- **Konsequenz:** Beobachtung 2 ist seit Tracker v740 im gemeinsamen Kern behoben, auch für Missionen; Werte und Stufen sind unverändert. Beobachtung 1 ist nur im Freiflug-Baustein behoben und für die Nacharbeit der Missions-Passagiere vorgemerkt, weil sie Bewertung und Debrief ändert.
- **Offene Gegenprobe:** Missionslog mit anhaltender Turbulenz: Passt `PAX_NAUSEA value` zum Zustandstext?

### 22.12.2026 · Freiflug-Profil: neue Regler neben dem Profil führen (Paket I2)
- **Beobachtung:** `restore()` lehnt unbekannte Regler ab, in jedem bisher ausgelieferten Web- und Trackerstand. Ältere Web-Stände schreiben die Bibliothek zudem ohne ihnen unbekannte Felder zurück.
- **Beleg:** `tools/companion-sync-selftest.mjs` mit `OLD_COMPANION_ROOT` gegen entpackte Stände v739 und v710.
- **Konsequenz:** Neue Regler als eigenes Cloud-Feld und als Zusatz in der Auswahl führen. Beides übergehen ältere Stände, ohne es zu löschen.

### 22.12.2026 · Aufsetzrate bleibt nach der Landung stehen (Paket I3)
- **Beobachtung:** `touchdownFpm` kommt aus `PLANE TOUCHDOWN NORMAL VELOCITY` und steht immer in der Telemetrie, auch vor dem Start und im Flug. Der Wert gehört dann zum letzten Kontakt. Nach dem Aufsetzen kann er einige Pakete später kommen als `onGround`.
- **Beleg:** `tracker.js` reicht den SimVar ungeprüft weiter; `tracker-landing-analysis.js` wartet deshalb schon bis 750 ms auf eine Änderung. Tests in `tracker-companion-landing.test.js`.
- **Konsequenz:** Nur eine Änderung nach echter Flugphase als neue Landung werten. Zwei Landungen mit genau gleicher Rate sind nicht zu unterscheiden, die zweite fehlt dann.
- **Offene Gegenprobe:** `mission-flight-recorder-core.js` liest den Wert im ersten Bodentakt. Kommt der SimVar später, stünde dort die Rate der vorigen Landung. Im Missionslog `touchdownVsFpm` mit `LANDING_SAMPLE event=rate` vergleichen.

### 22.12.2026 · Regieanweisungen im Sprechtext bei gefühlvollen Aufgaben (Paket I3)
- **Beobachtung:** Soll der Passagier erschrecken und darüber lachen, schreibt das Textmodell die Regie mitunter als `*…*` in den Satz, obwohl nur gesprochener Text verlangt ist.
- **Beleg:** Live-Probe mit `gemini-3.8-flash`, 1 von 5 Sätzen. Test „a stage direction in the sentence is not spoken“ in `tracker-companion-core.test.js`.
- **Konsequenz:** Bei Meldungen mit Stimmung entfernt der Kern Text in Sternchen, das Gefühl kommt allein aus `ttsStyle`. Bleibt nichts übrig, gilt der feste Satz.
- **Offene Gegenprobe:** Ob das auch in gewöhnlichen Antworten und Missionstexten vorkommt, ist nicht geprüft.
### 22.12.2026 · „Freiflug zurückgesetzt“ kommt auch nach einer echten Landung (Landungskommentar)
- **Beobachtung:** `tracker-free-flight-recorder.js` meldet nach 20 s Stillstand `reset` statt `recorded`, wenn der Flug unter 0,3 NM blieb, und nach erneutem Rollen mit 180 s Stand ohne Start noch einmal. `freeFlightReset` heißt also nicht immer „neu geladen oder versetzt“.
- **Beleg:** `finish()` und `groundIdleSec` im Recorder. Test „asked later …“ in `tracker-companion-landing.test.js`.
- **Konsequenz:** Der Landungskommentar vergisst die letzte Landung bei `freeFlightReset` nicht, sondern erst bei Slew, Versetzen, mehr als 5 NM Abstand oder neuem Start. Die Flugangst setzt sich dabei weiterhin zurück.
- **Offene Gegenprobe:** Ob das Vergessen des Gefühls dabei im Feld auffällt.

### 22.12.2026 · Flächen und Landesgrenzen in den OpenFreeMap-Fernkacheln (Paket J)
- **Beobachtung 1:** `landuse=suburb` umfasst ganze Ortsteile samt Wald. Als Stadt gezählt wäre das Kinzigtal 80 % Stadt, ohne diese Klasse sind es dort 82 % Wald. Stuttgart bleibt bei rund 50 %, Straßburg bei rund 67 %.
- **Beobachtung 2:** Unbelegte Fläche ist örtlich viel größer als die gemessenen 29 %, auf der Alb und in der Ostschweiz mitunter über die Hälfte. Dort gibt es keine Klasse und damit keinen Landschaftswechsel.
- **Beobachtung 3:** Grenzlinien tragen meist nur auf einer Seite einen Ländercode (`FRA`, `CHE`). Die deutsche Seite fehlt oft, zwischen Deutschland und Österreich bei Kufstein beide.
- **Beleg:** 318 z12-Kacheln, Raster gegen Flächeninhalt verglichen; `tracker-surroundings.test.js`, Zeitrafferflug in `tracker-companion-remarks.test.js`.
- **Konsequenz:** `suburb` nicht als Stadt werten. Beim Einflug nach Deutschland sagt der Passagier oft nur „Landesgrenze“.
- **Offene Gegenprobe:** Im Feld prüfen, ob Landschaftswechsel zu selten kommen.

### 22.12.2026 · Nachgeholter Rückblick trug das falsche Datum (Paket J)
- **Beobachtung:** Wurde der Tracker mitten in der Sitzung beendet, entstand der Rückblick erst beim nächsten Start. Die Einträge bekamen dann dessen Zeitpunkt und galten als eben gesagt.
- **Beleg:** Test „the recap keeps the day of the talk …“ in `tracker-companion-recall.test.js`.
- **Konsequenz:** Einträge tragen jetzt den Zeitpunkt der jüngsten Notiz. Ältere Einträge behalten ihr Datum.

### 22.12.2026 · Zwei Fehler aus der Codeprüfung v738 bis v742 (Freiflug-Kern)

- **Beobachtung 1:** Ein „Ja“ direkt nach einer Rückfrage, die nicht am Anfang der Durchsage steht, galt als „vor der Rückfrage gesprochen“, und Maren fragte noch einmal. **Beleg:** Probe mit Druck 100 und 250 ms nach dem Ende abgelehnt, 350 ms angenommen. Die Aufnahme beginnt 300 ms vor dem Tastendruck, ohne belegten Fragebeginn zählte genau das Ende der Wiedergabe. **Konsequenz:** Ohne Beleg zählt ein Ja ab 600 ms vor dem Ende (`tracker-companion-dialog.js`). Bedingung dafür: Die Rückfrage steht zuletzt und dauert länger.
- **Beobachtung 2:** Eine Übelkeitsmeldung in ihrer eigenen 15-Minuten-Pause hielt Angstreaktionen weiter auf, obwohl sie selbst nicht sprechen durfte (Probe: rund 13 min still). **Konsequenz:** Vorrang erneuert sich nur noch außerhalb der eigenen Pause (`tracker-companion-reactions.js`).
- **Nebenbei:** `tracker-mission-fire-process.test.js` war unter Last wackelig, weil zwischen Lesen und Ausführen eine neue Revision kommen kann. Der Test liest bei genau diesem Konflikt neu; sechs Läufe unter künstlicher CPU-Last grün.
- **Offen:** Feldtest mit schnellem Ja im Simulator.

### 22.12.2026 · Landschaftswechsel in Deutschland: Kontrast statt fester Klassen (Paket J)

- **Beobachtung:** Mit festen Klassen (alte 5 min, neue 2 min am Stück) meldete der Erkenner auf acht deutschen Strecken (467 min) nur 4 Wechsel, alle zwischen Wald und Feld. Stuttgart, Nürnberg und der Bodensee fehlten.
- **Ursache:** Feld, Wald und Ort wechseln im Minutentakt, eine Klasse hält selten 5 min.
- **Konsequenz:** Verglichen wird das Mittel der letzten 75 s mit dem der zehn Minuten davor. Auf 1.404 min echter Kacheln 52 Anlässe an auffälligen Orten.
- **Nebenbei:** Der Name eines Weihers neben einem Fluss darf nicht für die ganze Wasserfläche stehen; deshalb muss um den Namenspunkt fast nur Wasser liegen.
- **Offene Gegenprobe:** Feldtest.

## 23.12.2026 – Missionspassagier: Werkzeugregel gehört vor den Missionstext

- **Beobachtung:** Steht die Werkzeugregel hinter dem Missionstext, der „Nur gesprochener Text“ verlangt, sagt Flash-Lite Aufgaben zu, ohne sie auszulösen. Mit der Regel vorn und ohne diese Zeile trat das in der Probe nicht mehr auf.
- **Beleg:** Live-Probe mit 90 Abrufen und drei echten Missionstexten, Fassung A 25 von 30, Fassung B 17 von 20 (Teilmenge). Einzelheiten im Umbauplan §26.10.
- **Konsequenz:** Der Missions-Intercom auf dem neuen Kern (Paket M1) nutzt Fassung B.
- **Offen:** Fassung B mit allen zehn Äußerungen je Rolle und echten Werkzeugen.

## 23.12.2026 – Flugbewertung zählt Pendeln um eine Grenze mehrfach

- **Beobachtung:** `_missionScoreRegisterEvent` in `passenger-voice.js` (daraus erzeugt: `mission-comfort-core.js`) zählt jedes erneute Überschreiten als neues Ereignis, ohne Abstand oder Rückfallschwelle.
- **Beleg:** Codelesung, kein Flug nachgerechnet.
- **Konsequenz:** Pendelt ein Wert um die Grenze, sinkt die Bewertung mehrfach. Eine Änderung betrifft alle Missionen mit Passagier oder Fracht und braucht eine eigene Freigabe (Umbauplan §26, M5).

## 23.12.2026 – Missions-Intercom v2 (Paket M1): vier Funde

- **SimConnect-Schleife sieht keine Namen aus `startTracker()`.** Beobachtung: `missionPaxTurn` war dort lokal angelegt und wurde in der Telemetrieschleife benutzt. Beleg: `tracker-simconnect-scope.test.js` schlug an. Ohne diesen Test wäre im Flug jeder Takt gescheitert, auch bei ausgeschaltetem v2. Konsequenz: Variable auf Modulebene, und Fehler in der Beobachtung reißen den Missionstakt nicht mehr mit.
- **`runTurn` mit `maxSteps: 1` bietet nie Werkzeuge an.** Beobachtung: Der letzte Schritt ist immer nur zum Sprechen da. Beleg: 24 Live-Abrufe ganz ohne Werkzeug, danach mit normaler Schrittzahl 3 von 4 Aufrufen richtig. Konsequenz: Wer nur die Werkzeugwahl prüfen will, verweigert den zweiten Abruf, statt die Schritte zu begrenzen.
- **Leere Zusage, wenn der Zustand im Prompt fehlt.** Beobachtung: Auf die Bitte um Verkehrsausschau kam „Mach ich, ich halte die Augen offen“ ohne Werkzeugaufruf. Beleg: 0 von 9 Aufrufe bei zwei Sätzen, mit der Zustandszeile „Ausschau: ausgeschaltet“ 3 von 3, in der Abnahme danach 3 von 3 (Umbauplan §26.11). Der vorab eingefügte Blick und eine Zusageregel am Promptende waren nicht die Ursache. Konsequenz: Kann eine Zusage auch als bloße Haltung verstanden werden, gehört der echte Zustand in den Prompt. Offene Gegenprobe: Sim-Lauf.
- **Maren stellt für den Tank eine Höhenerinnerung.** Beobachtung: „Sag mir Bescheid, wenn wir unter zehn Gallonen sind“ rief `erinnern_hoehe` mit 10 Fuß auf, der Baustein nimmt das an. Beleg: ein Live-Fall und ein lokaler Aufruf des Werkzeugs. Konsequenz: Der Pilot bekam keine Tankmeldung. Behoben mit `erinnern_tank` (Umbauplan §23.15), Feldtest offen.

## 23.12.2026 – Bitte ohne passendes Werkzeug landet still im ähnlichsten

- **Beobachtung:** „Sag Bescheid, wenn wir langsamer als achtzig Knoten werden“ stellte bei Maren eine Höhenerinnerung unter 80 Fuß, obwohl die Beschreibung schon „nur Höhe in Fuß und kein anderer Wert“ sagte. Dieselbe Ursache hatte die Tankbitte mit 10 Fuß.
- **Ursache:** Der Gesprächskern zwingt jeden Zug durch die Werkzeugliste (`ANY`). Fehlt ein passendes Werkzeug, nimmt das Modell das nächstliegende.
- **Beleg:** Live-Probe mit 14 Abrufen (Umbauplan §23.15). Mit dem Werkzeug `wert_nicht_ueberwachbar`, das fest absagt, wurden Geschwindigkeit, Restflugzeit und Tankunterschied richtig abgelehnt (je ein Abruf), Tank und Höhe blieben richtig.
- **Konsequenz:** Zu einer Gruppe ähnlicher Werkzeuge gehört ein ausdrückliches „geht nicht“. Zahl und Einheit gehören in einen festen Satz, das Modell nennt sie nicht verlässlich.
- **Offene Gegenprobe:** Feldtest; der Missions-Intercom v2 nutzt denselben Zwang und ist darauf nicht geprüft.

## 23.12.2026 – Freiflug-Wetter: Niederschlag kommt nur als Bezeichnung an, Böen klingen 15 s nach

- **Beobachtung 1:** Die Probe für den Freiflug-Passagier enthält `precipLabel` und `precipActive`, aber nicht `precipState`. Die Missionsrechnung hätte dort immer „kein Regen“ ergeben. **Beleg:** `passengerSample` in `tracker.js`. **Konsequenz:** `tracker-weather-states.js` übersetzt die vier festen Bezeichnungen zurück und kennt neben ja und nein auch „nicht gemeldet“. Wer eine Bezeichnung in `mission-precipitation-core.js` ändert, muss sie dort nachziehen; ein Test schlägt sonst an.
- **Beobachtung 2:** `windGustKts` ist die Spitze der letzten 15 s. Eine einzelne Böe steht also bis zu 15 s an. **Beleg:** `tracker-turbulence-gust-core.js` (`GUST_WINDOW_MS`). **Konsequenz:** Eine Haltezeit gegen Böenspitzen muss länger sein, bei Marens Wettererinnerung sind es 20 s (Umbauplan §23.16). Die Missionsaufgabe `strong_wind` hat keine Haltezeit und meldet eine einzelne Böe sofort; das ist unverändert.
- **Beobachtung 3:** Feldnamen in den Fakten einer Meldung landen im Gesprochenen: Aus `wetter_grenze` wurde „deine Wettergrenze erreicht“. **Beleg:** ein Live-Abruf. **Konsequenz:** Feld entfernt; Fakten nur mitgeben, wenn sie gesagt werden dürfen.
- **Offene Gegenprobe:** Feldtest im Simulator.

## 23.12.2026 – Gestreamte Missionsansagen (Paket M3)

- **Beobachtung 1:** Gestreamt liegt der erste Ton einer Antwort nach rund 1 s bereit, am Stück nach 1,9 bis 3,7 s. Der Gewinn wächst mit der Länge. **Beleg:** 15 Live-Abrufe (Umbauplan §26.13), je Fall ein bis zwei Messungen. **Konsequenz:** Alle mit Gemini gesprochenen Missionsansagen streamen. Gemessen sind nur Antworten auf freie Fragen.
- **Beobachtung 2:** Ein Auftrag kann aus mehreren Tonteilen bestehen, ohne dass Mission oder Abspielgeräte es merken, wenn nur der Hauptauftrag Text trägt und erst der letzte Teil ihn beendet. **Konsequenz:** Wer `playback.status` eines gestreamten Auftrags direkt liest, sieht nach dem ersten Teil schon `completed`. Verlässlich ist `waitForPlayback`.
- **Beobachtung 3:** Bei englischer Mission wird fester Text ohne Prompt vor der Sprachausgabe erst übersetzt, rund 2 s mit eigenem Abruf. **Beleg:** eine Messung 5,2 s gesamt, davon 3,0 s Sprache. **Konsequenz:** Laufzeitvergleiche brauchen dieselbe Textquelle.
- **Beobachtung 4:** Eine vorbereitete, noch stumme Ansage verfällt 10 Minuten nach ihrer Erzeugung, nicht nach dem Abruf. **Beleg:** Nachbau mit gestellter Uhr: Abruf nach 9 Minuten spielt, nach 11 Minuten ist der Auftrag weg. **Konsequenz:** Bei langem Rollen nach der Landung bleibt die vorbereitete Verabschiedung stumm. Älter als M3, nicht geändert.
- **Offene Gegenprobe:** Pause zwischen den Teilen am echten Abspielgerät (Desktop, EFB, Web). Beobachtung 4 im Log eines echten Flugs (`VOICE_PLAYBACK_EXPIRED`).

## 23.12.2026 – Textmodelle der Missionsstimmen und Frist vorbereiteter Ansagen (Paket M7)

- **Beobachtung 1:** Bei kurzen Reaktionen braucht 3 Flash Preview ohne Vorgabe zum Denken 2,6 bis 5,4 s, Flash-Lite 0,5 bis 0,9 s. Mit Denken `minimal` lag dasselbe 3 Flash Preview bei 0,8 bis 2,0 s. **Beleg:** 40 Live-Abrufe mit 16 echten Prompts (Umbauplan §26.15). **Konsequenz:** Antworten und kurze Reaktionen nehmen Flash-Lite zuerst, Ladungsschäden nicht.
- **Beobachtung 2:** 3 Flash Preview hielt bei langen Prompts die Kürze nicht immer ein. Beim Wetterwechsel kam zuerst der ganze Auftrag, auch mit `minimal`; Flash-Lite blieb beim Wetter. **Beleg:** je ein Abruf. **Konsequenz:** Das ältere, langsamere Modell ist bei kurzen Aufgaben nicht automatisch das genauere.
- **Beobachtung 3:** Flash-Lite spricht Zahlen aus dem Prompt eher mit („knapp dreißig Prozent“) und fiel einmal von drei Versuchen ins „Sie“. **Konsequenz:** Zahlen, die nicht gesprochen werden sollen, nicht in den Prompt geben.
- **Beobachtung 4:** Die Frist vorbereiteter Ansagen zählte ab der Erzeugung. **Konsequenz:** Sie zählt jetzt ab dem Abruf. Nie abgerufene brauchen dafür eine eigene Höchstdauer (6 Stunden), sonst blieben sie bei gleichbleibendem Missionslauf liegen.
- **Offene Gegenprobe:** Feldtest mit `VOICE_REACTION_TEXT` und `PAX_TEXT` im Log; nach langem Rollen kein `VOICE_PLAYBACK_EXPIRED` für die Verabschiedung.

## 23.12.2026 – Verabschiedung nach Landungsstufe, Landungssatz im APT-Training (Folge zu M6)

- **Beobachtung 1:** Die Verabschiedung wurde beim Aufsetzen vorbereitet, die Landungsstufe steht aber erst rund 2 s später fest. **Beleg:** Laufzeittests mit verspätetem Wert. **Konsequenz:** Vorbereitung ab bekannter Stufe. Ein noch anstehender Kommentar zählt dabei als gesagt, sonst müsste man auf ihn warten oder doppelt erzeugen.
- **Beobachtung 2:** Wurde eine veraltete Vorbereitung an der Tür ersetzt und startete der Tracker danach neu, wäre die Verabschiedung ein zweites Mal gesprochen worden. **Beleg:** Test mit dem echten Sprachdienst, ohne die neue Prüfung rot. **Konsequenz:** Vor dem Vorbereiteten zuerst nach der ersetzten Ansage suchen.
- **Beobachtung 3:** Der Flugkontext `voice.approach` ist ein Sammelschalter: Er gibt alle Flugansagen auf einmal frei. **Beleg:** Test mit demselben Flug, einmal mit und einmal ohne Kontext. **Konsequenz:** Einzelne Ansagen gezielt durchlassen statt den Kontext zu setzen.
- **Beobachtung 4:** `tools/mission-poi-lifecycle-differential-selftest.mjs` ist seit Tracker v695 rot, weil die Vorlage einen alten Satz einfriert. **Beleg:** Lauf auf 8f04c6894 in einer sauberen Kopie. **Konsequenz:** Kein Hinweis auf einen neuen Fehler; Vorlage bei Gelegenheit erneuern.
- **Beobachtung 5:** Beim normalen Beenden setzt die Mission `unloadConfirmed`, `closingPending` bleibt dabei aus. **Beleg:** Laufzeittest über `confirm_unload`. **Konsequenz:** Wer auf das Beenden reagieren will, muss beide prüfen.
- **Offene Gegenprobe:** Feldtest: schnell am Platz stehen und sofort beenden. Im Log sollten `MISSION_FAREWELL_VOICE_PREWARM` und an der Tür `PREWARM_REUSED` stehen.

## 23.12.2026 – Landungskommentar in Missionen (Paket M6)

- **Beobachtung 1:** Die Ankunftsansage bekam die rohe Aufsetzrate beim ersten Bodenkontakt und „Positiv bleiben“. Harte Landungen wurden schöngeredet, und der Wert war oft noch der vom vorigen Kontakt. **Beleg:** Codelesung und Tests mit verspätetem und stehen gebliebenem Wert. **Konsequenz:** Aufsetzwerte nur verwenden, wenn sie sich seit dem Flug geändert haben. Erkennung liegt in `tracker-landing-core.js` für Maren und Missionen.
- **Beobachtung 2:** `mission-farewell-voice-core.js` urteilt weiter nach der Rohzahl. **Beleg:** Codelesung. **Konsequenz:** Die Verabschiedung konnte dem Landungskommentar widersprechen; am selben Tag behoben, siehe oben.
- **Beobachtung 3:** Missionen ohne bekannte Entfernung zum Ziel zählen jeden Aufsetzer als „am Ziel“, weil `Number(null)` 0 ergibt (`touchdownAtDestination` in `tracker-mission-execution-runtime.js`). **Beleg:** Codelesung. **Konsequenz:** Unverändert gelassen; der Landungskommentar prüft auf einen vorhandenen Wert.
- **Beobachtung 4:** Fehlt eine Tatsache, genügt „sag dazu nichts“ nicht immer: Flash-Lite erfand ein Rütteln. Mit genau einem Satz und festem Thema blieb es aus. **Beleg:** je ein Live-Abruf. **Konsequenz:** Bei fehlenden Daten auch die Zahl der Sätze begrenzen.
- **Beobachtung 5:** Der Test zu Charter-Veranstaltungen (`tools/mission-charter-ideas.test.cjs`, „two-week window“) scheitert auch auf cd70e1e5f. **Ursache:** nicht untersucht.
- **Offene Gegenprobe:** Feldtest mit `MISSION_LANDING_VOICE` im Log: Stufe gegen die Aufsetzrate der Bewertung, höchstens eine Ansage je Landung.

## 23.12.2026 – Feldtest v746 (Sim-PC): Funkpause, Übelkeit ohne Meldung, CTD

- **Antwort nach dem Funken kam 22 s zu spät (Zug 63, 18.12.):** Ursache belegt, kein Stream- oder Meldefehler. Die Funkpause hielt nach dem Loslassen 30 s lang alles zurück; der Ton war nach 2,8 s fertig und spielte genau mit dem Ende der Pause. **Konsequenz:** Spricht der Pilot Maren in dieser Wartezeit an, darf ihre Antwort sofort spielen (`radio-hold.js` `address()`, Player `replies`, Datensatz `reply`). Alles andere wartet weiter; Funktaste oder ein hörbares Funkprogramm sperrt sofort wieder. Braucht neuen Tracker und neuen Desktop, mit nur einem davon bleibt es wie bisher. Enthalten in Tracker v747 und Desktop 1.7.27. **Offen:** Feldtest.
- **Übelkeit ohne eigene Meldung:** Stufe `deutlich` 13:50:23Z, `elend` (87) 13:50:32Z, gesprochen wurde nichts. **Beleg:** `COMPANION_REACTION kind=nausea` mit `recent_talk` (2×), `talking` und `low`. Die 3 min Gesprächspause gelten auch hier; Erinnerungen und Züge starten sie neu, während die Übelkeit mit 5 min Zeitkonstante abklingt. **Konsequenz:** Übelkeit und Flugangst warten nach einem Gespräch nur noch 15 s (v747). **Offen:** Feldtest.
- **CTD 13:52:19Z:** Windows meldet `FlightSimulator2024.exe`, Modul `fakenvapi.dll_unloaded`, 0xc0000005 im Render-Thread. Kein Tracker-Fehler und keine Lastwarnung davor, keine Grafiktreiber-, WHEA- oder Speichermeldung. `fakenvapi` gehört üblicherweise zu Upscaler-Mods wie OptiScaler; am 19.12. war es `ReShade64.dll`. **Offen:** Gegenprobe ohne diese Mods.
- **Messlücke:** Auf dem Sim-PC lief Desktop 1.7.25, die neue Aufnahme (1.7.26 Alpha) ist dort also nicht geprüft; `INTERCOM MIC_RECORDING` fehlt deshalb.

## 23.12.2026 – Feldtest v747/Desktop 1.7.27 (Sim-PC, EDTW)

- **Antwort nach dem Funken wirkt:** `HOLD addressed … voice=pause:replies` 15:10:30Z, Antwort 15:10:35,7 bis 15:10:40,4, also vor dem Ende der Pause (15:10:42). Keine andere Ansage in dieser Zeit. Einmal geprüft.
- **Aufnahme ab 1.7.26 unter Windows:** 36 Aufnahmen, `repeatMs` und `missingMs` immer 0. Update von 1.7.25 auf 1.7.27 ohne Fehlerzeile.
- **Landungskommentar zu freundlich:** Gemessen 160 ft/min, ein Kontakt, 3,8 m rechts der Mitte bei 16 m Bahnbreite (knapp die Hälfte des Wegs zur Kante), 294 m ab Bahnanfang. Die Stufe `soft` war nach der Regel richtig, die Ablage kennt der Passagier aber nicht. **Konsequenz (v748):** Lob erst unter 120 ft/min, Hüpfer und Ablage kommen dazu ([Baustein](../ga-tracker-client/tracker-landing-touch.js)). **Offene Gegenprobe:** Landung mit Hüpfer im Sim.
- **Eigene Bemerkungen in 30 min nie gesprochen:** alle protokollierten Zeilen `maneuver` oder `settling`. Verlangt werden 2 min am Stück ruhiger Flug (über 1500 ft über Grund, höchstens 250 ft/min und 10° Schräglage, geglättet); jede Unterbrechung beginnt von vorn. **Konsequenz (v748):** 45 s statt 2 min. **Offen:** Welche Grenze jeweils riss, steht nicht im Log.
- **Ein Beitrag nicht verstanden:** 3751 ms Aufnahme, drei Modelle liefern 96 bis 105 Zeichen, alle `implausible`. **Beleg:** `plausibleTranscript` in `tracker-voice-service.js`. **Konsequenz (v748):** Grenze 35 statt 25 Zeichen je Sekunde; belegte Erfindungen lagen ab 104. Drei Modelle mit fast gleicher Länge sprechen für echten Text, der Wortlaut ist nicht geprüft.

## 23.12.2026 – Flugbewertung: Rückfallschwelle statt Neuzählen (Paket M5)

- **Beobachtung 1:** Beim Wetter reicht eine Rückfallschwelle nicht. Der Böenabstand ist an der Spitze der Bö null, Turbulenz und Niederschlag springen auf null zurück.
- **Beleg:** `tools/mission-comfort-events.test.cjs`, nachgestellter böiger Flug mit dem echten Böen-Baustein: 121 Ereignisse vorher, 8 mit Schwelle und einer Minute Ruhe.
- **Beobachtung 2:** Ein fehlender Messwert galt als ruhig und beendete das laufende Ereignis.
- **Konsequenz:** Manöver enden an der Rückfallschwelle, Wetter zusätzlich erst 60 s nach der letzten Überschreitung, fehlende Werte ändern nichts. Schwellen, Vergleich und Nebenwirkung auf die Übelkeit stehen im Umbauplan §26.16.
- **Beobachtung 3:** „Schwer“ zählte nur, wenn die erste Messung eines Ereignisses schon über der Schweregrenze lag. Langsames Einrollen auf 50° blieb leicht. Behoben: Ein laufendes Ereignis wird einmal hochgestuft. Folge: Steile Manöver werden strenger bewertet als in v748, und Marens Magen reagiert stärker, bei Regler 10 deutlich.
- **Beobachtung 4:** `tools/generate-mission-pax-query-core.mjs --check` meldet schon auf `7c44238c1` eine Abweichung zwischen `passenger-voice.js` und `mission-pax-query-core.js`. Ursache nicht untersucht.
- **Offene Gegenprobe:** Missionsflug mit Wind um 24 kt oder Turbulenz, Ereigniszahl und `PAX_NAUSEA` im Log vergleichen.

## 23.12.2026 – Trainingsmissionen: Messung, Gespräch, Banner (Prüfung ohne Änderung)

- **Beobachtung 1:** Sauberes Fliegen scheitert an einzelnen Grenzen: Halbkreis 7 bis 13° zu früh ausgeleitet, langsamer Fahrtabbau beim Strömungsabriss, ein einzelner Geschwindigkeitsausreißer beim Halten. **Beleg:** nachgestellte Flüge gegen `tracker-mission-training-runtime.js`, kein Sim-Flug.
- **Beobachtung 2:** Der Grund eines Fehlversuchs wird gemessen (`exercise_repeat_required`), aber nicht ausgesprochen.
- **Beobachtung 3:** Im Flugplatz-Training sind freie Fragen an den Fluglehrer nicht möglich, weil das App-Paket dort keinen Gesprächskontext enthält. **Beleg:** `_farewellAuthorityContext` in `passenger-voice.js`; nachgestellt ergibt ein Paket ohne `voice.approach` `hasPassenger=false`. Die Test-Fixture für das Flugplatz-Training enthält `voice.approach` trotzdem und verdeckt das.
- **Konsequenz:** Plan in `docs/Training Fluglehrer Plan.md`.
- **Offene Gegenprobe:** echte Flugplatz-Trainingsmission starten und prüfen, ob das Intercom Fragen annimmt.

## 23.12.2026 – Trainingsmissionen: Messung und Noten (Paket T1)

- **Beobachtung 1:** Der Halbkreis hing beim zu frühen Ausleiten, weil Schräglage, Kurs und Höhe gleichzeitig stimmen mussten. Bei der Zielhöhe war es ebenso: Kursfehler verhinderten das Abfangen. **Konsequenz:** Den Übergang bestimmt nur noch das Manöver selbst, alles andere geht in die Note.
- **Beobachtung 2:** Zwei Werte je Sekunde schätzen kurze Abweichungen zu kurz, weil der erste Wert nur den Anfang markiert. **Beleg:** 150 ft Abweichung über 4 s Ausleiten blieben unter der 3-s-Grenze. **Konsequenz:** Zeitgrenzen in `GRADING` sind auf etwa eine Sekunde genau.
- **Beobachtung 3:** Wechselt mitten im Versuch die Quelle von Höhenmesser auf wahre Höhe, sieht das wie ein Höhensprung aus. **Konsequenz:** Die Quelle steht je Versuch fest, ein Ausfall unterbricht ihn.
- **Offene Gegenprobe:** Im Sim prüfen, ob der missweisende Kurs ankommt und das Banner Kurs und Höhe wie die Instrumente zeigt.

## 23.12.2026 – Trainingsmissionen: freiwillige Übungen (Paket T2)

- **Beobachtung 1:** Im lokalen Datenbank-Weg konnte `classifyAptMissionCategory` normale Flugplatz-Aufträge allein über Wörter wie „vor“, „touch“ oder „go“ als Training einstufen und einen Fluglehrer einsetzen. **Konsequenz:** Diese Folge ist entfernt, die Einstufung selbst ist unverändert. Sie trifft weiter falsch und sortiert solche Aufträge im lokalen Weg aus.
- **Beobachtung 2:** Zwei gespeicherte Lehrer-Aufnahmen nennen noch einen „Pflichtteil“. **Konsequenz:** `PAX_TRAINING_CLIPS_OUTDATED` in `passenger-voice.js` übergeht sie, der Satz wird neu gesprochen, bis die Aufnahmen ersetzt sind.
- **Beobachtung 3:** `tools/generate-mission-pax-query-core.mjs` würde ohne `--check` Handkorrekturen in `mission-pax-query-core.js` löschen. **Konsequenz:** Nicht schreibend ausführen, bevor die Korrekturen in der Quelle stehen.
- **Beobachtung 4:** `tools/mission-poi-lifecycle-differential-selftest.mjs` ist im Verabschiedungsteil rot, weil die eingefrorene Vorlage den Landungskommentar aus v746 nicht kennt. Betrifft nicht das Training.
- **Beobachtung 5:** Ein Höhensprung in nachgestellten Flügen beschädigt die Ladung und lässt die Mission scheitern. Testflüge brauchen eine durchgehende Höhe.
- **Offene Gegenprobe:** Im Sim den Endteil mit Seitenwind und mit Platzrunde direkt nach der Übung prüfen.

## 23.12.2026 – Automatischer Probeflug im Teststand

- **Beobachtung 1:** Der Probeflug (`ga-tracker-client/teststand/probeflug.js`) fliegt feste Testflüge durch den echten `tracker.js` samt Missions- und Voice-Prozess in virtueller Uhr. **Beleg:** Stand v749 (`6d506af0d`) mit lokalen Trainingsänderungen, 20 kurze und 25 lange Flüge, alle grün. Dabei kein Fehler im Tracker gefunden. Am 24.12.2026 auch gegen v750 (`be99276bd`) gelaufen: 20 kurze Flüge und alle Aufzeichnungen grün.
- **Beobachtung 2:** Er wird bei bekannten Fehlern rot. **Beleg:** Gegenprobe in Kopien, die unveränderte Kopie blieb grün. `navigationWarnings` in der SimConnect-Schleife (seit v678): Lesefehler im Log, in der Mission weder AIRBORNE noch Verabschiedung. Bemerkungen erst nach 2 min ruhigem Flug: keine einzige in 30 min, Gründe nur `maneuver` und `settling`. Zähler der Flugbewertung aus v748: 183 statt 4 Wetter-Vorgänge. Hüpfer nicht erkannt: Stufe und Hüpfer falsch gemeldet. Schwere Manöver prüfte er zunächst nicht, ergänzt am 24.12.2026 samt Sinkflügen (`pilotSevere`, `descentEvents`).
- **Beobachtung 3:** Mit realistischer Unruhe bleibt ein ruhiger Reiseflug nur etwa 90 bis 115 s am Stück unter den Grenzen für Bemerkungen. **Beleg:** nachgestellt nach zwei Sim-Aufzeichnungen (150 und 284 s) mit mehreren Startwerten.
- **Beobachtung 4:** Die G-Spitze beim Aufsetzen geht in die Flugbewertung nur ein, wenn eine der zwei Messungen je Sekunde sie trifft. **Beleg:** sechs nachgestellte Landungen mit 520 ft/min und 0,1 s langer Spitze von 1,87 g ergaben höchstens 1,44 g und kein Ereignis. In einem früheren Nachbau zählte dagegen eine einzelne Spitze als schweres Manöver. **Konsequenz:** nicht geändert. Ob das im Sim vorkommt, hängt an der Dauer der echten Spitze.
- **Konsequenz:** Vor Tracker-Ausrollungen Pflicht (`docs/github-push-workflow.md`, 2b Schritt 4). Er ersetzt keinen Sim-Flug, die Grenzen stehen in `teststand/README.md`.
- **Beobachtung 5 (echte Aufzeichnungen):** Fünf Missionsflüge mit Halbsekunden-Werten und fünf ausgedünnte Freiflug-Spuren laufen durch den Tracker, alle Landungen wie erwartet eingestuft, darunter drei echte Hüpfer. **Eichung:** Im Geradeausflug streut die Steigrate meist um 140 bis 320 ft/min, die Querlage um 1,7 bis 2,4°, das G um 0,03 bis 0,06.
- **Beobachtung 6:** Kurze Bodenkontakte fallen zwischen zwei Halbsekunden-Werte. **Beleg:** Aufsetzrate 525 ft/min und G 1,58 ohne `onGround`, erst 4 s später der nächste, sichtbare Kontakt. Die G-Spitze lag über zwei Messpunkte (1,58 und 1,30), bei einem anderen Kontakt mit 481 ft/min war keine zu sehen.
- **Beobachtung 7:** 45 s statt 2 min ruhiger Flug helfen, aber nicht jedem Flug. **Beleg:** in drei abgespielten Flügen 2, 1 und 1 Bemerkungen statt keiner; auf dem Weg des v747-Flugs mit beiden Regeln keine. **Ursache dort:** Die Lage galt rund 180 s am Stück als ruhig, es gab aber keinen Anlass. Das sagt nichts über den echten Flug, denn die Kartenobjekte sind beim Abspielen nur wiederholte Testkacheln.
- **Offene Gegenprobe:** Freiflug mit mitgeschriebenen Messwerten (Vorschlag im Bericht zum Probeflug) abspielen und mit dem echten Log vergleichen.

## 24.12.2026 – EFB: Wolkenquelle und Wetterstil nach Sim-Neustart zurückgesetzt

- **Beobachtung (Feldtest, User):** Nach einem Sim-Neustart standen die Wolken im EFB wieder auf METAR und Classic.
- **Beleg Quelle:** Echte EFB-Seite mit lokalem Testserver, DWD und Kontur gewählt, Browser-Speicher geleert, neu geladen. Der Tracker spielt `ga_weather_source=dwd` richtig zurück, angezeigt wird trotzdem METAR. `vpNormalizeWeatherSource` in `profile.js` lässt DWD erst zu, wenn `window.GA_DWD_WEATHER_URL` gesetzt ist. `tracker-efb-profile-bridge.js` fragt dafür nur einmal, 1,5 s nach dem Laden. Schlägt diese Abfrage fehl, bleibt METAR stehen, bis die Kartenwetter-Ebene erneut fragt. Im Test war DWD absichtlich nicht erreichbar.
- **Beleg Stil:** `ga_weather_render_mode=kontur` überstand denselben Ablauf. Der Rückfall auf Classic ist damit nicht nachgestellt, die Ursache ist offen.
- **Konsequenz:** `tracker-efb-profile-bridge.js` wiederholt die DWD-Abfrage nach 5, 15, 30 und dann alle 60 s, bis DWD antwortet oder eine andere Quelle gewählt ist. **Beleg:** echte EFB-Seite, zwei Abfragen absichtlich gescheitert, die dritte stellte DWD ohne Bedienung wieder her, dazu ein fester Test in `tracker-efb-display-settings.test.js`. Noch nicht ausgerollt.
- **Offene Gegenprobe:** Auf dem Sim-PC `efbDisplay.ui.storage` in der Tracker-Konfiguration nach dem Umstellen und nach dem Neustart vergleichen. Fehlt der Stil dort, scheitert das Speichern, steht er dort, das Zurückspielen.

## 24.12.2026 – Missions-Intercom: Werkzeugfelder und kurzes Ja

- **Beobachtung 1:** Ein kurzes „Ja“ oder „Ok“ wurde in Missionen vor dem Passagier verworfen. **Beleg:** `mission-pax-speech-core.js` wertete solche Kurzantworten als Rauschen. **Konsequenz:** Bei offener Rückfrage des Passagiers kommen sie durch, sonst bleibt die Regel.
- **Beobachtung 2:** Optionale Werkzeugfelder lässt das kleine Modell leicht weg. **Beleg:** Live-Probe, „zehn Minuten vor dem Ziel“ wurde ohne Vorlauf angelegt, „zehn Gallonen“ ohne Einheit und damit als Pfund. **Konsequenz:** Vorlauf und Einheit sind Pflichtfelder mit fester Auswahl, danach trafen beide Fälle.
- **Beobachtung 3:** Der Werkzeugname lenkt stärker als die Beschreibung. **Beleg:** „in zehn Minuten an den Tank“ landete bei `erinnern_tank`, auch nach einer klareren Beschreibung. **Konsequenz:** umbenannt in `spritstand_ueberwachen`, danach zweimal richtig.
- **Beobachtung 4:** Die Missions-Engine vergleicht Höhen mit `fd.altFt`, Maren mit der angezeigten Höhe. **Konsequenz:** nicht geändert, es betrifft alle Missionen.
- **Offene Gegenprobe:** Im Sim bei abweichender Höhenmessereinstellung eine Höhen-Aufgabe in einer Mission stellen.

## 26.12.2026 – Trainingsflug mit Tracker v752: Szene, Autostart, Rückfall ins Einsteigen

- **Beobachtung 1:** Marker, Cargo und „Szene neu setzen“ reagierten nie. **Beleg:** 11× `mission_intent_not_allowed` im Log, `update_boarding_layout` fehlte in `MISSION_INTENTS`. Der bisherige Test rief die Runtime direkt auf. **Konsequenz:** Eintrag ergänzt, Test läuft jetzt über die Zugriffsliste. Noch nicht ausgeliefert.
- **Beobachtung 2:** Der Rollzähler für den automatischen Start sprang immer wieder zurück (`telemetry_stale` bei normalen Paketabständen). **Beleg:** Liegt der Paketstempel für den Missionsprozess nur 1 ms in der Zukunft, entsteht im Test dasselbe Muster. Dass der Versatz im Flug so auftrat, ist erschlossen, das Log zeigt ihn nicht direkt. **Konsequenz:** 250 ms Toleranz in `tracker-mission-start-readiness.js`. Noch nicht ausgeliefert.
- **Beobachtung 3:** Beim Abheben fiel die Mission von `boarded` auf `boarding`. **Beleg:** Nachgestellt mit draußen liegender Ausrüstung: `reconcileOffboardEquipment` setzt sie auf verloren und löscht die Unterschrift, danach verwirft `CARGO_STATE_CHANGED` die Ladebestätigung. Gleiche Logzeile wie im Flug. Im Flug stieg die Ausführungsrevision in diesem Moment um 2 statt 1 (59 auf 61), ohne Intent dazwischen; das passt zu diesem stillen Zusatzschritt. **Offen:** welches Teil draußen lag, das Log nennt den Schritt nicht. **Konsequenz (User-OK 26.12.):** Nach bestätigter Verladung bleibt die Unterschrift gültig, das Teil gilt weiter als verloren. Hebt der Pilot vor Ende des Countdowns ab, startet die Mission in der Luft, sofern dieser Lauf vorher am Boden gesehen wurde. Der Adapter erfasst dann auch das Abheben (`onGround` stand schon auf false, `AIRBORNE` wäre sonst nie gekommen). Noch nicht ausgeliefert.
- **Beobachtung 4:** Vor dem Missionsstart nimmt `flightState` in `mission-pax-intent-core.js` immer „boarding“ an, auch in der Luft. **Konsequenz (User-OK 26.12.):** Ohne Bodenkontakt gilt jetzt „in der Luft“. Noch nicht ausgeliefert.

## 26.12.2026 – EFB-Feldtest: Suchfeld, Avionik-Flugplan, Wetterstil

- **Beobachtung 1 (Suchfeld):** Das Feld der Kartensuche war unten von der Karte abgeschnitten. **Beleg:** Echte EFB-Seite in Electron. In Toolbar und Popout sowie bei jeder Anzeigegröße außer 100 % hat der Kartenkopf `overflow-y:auto`. Das Feld liegt darin, wird an der Unterkante des Kopfs (43 px) abgeschnitten und der Kopf scrollt beim Fokus. Nur Tablet mit 100 % war in Ordnung. **Konsequenz:** Im EFB hängt `map-search.js` das offene Feld an den Kartentisch statt in den Kopf und begrenzt die Liste auf den freien Platz. Fünf Größen geprüft, Feld überall ganz sichtbar und anklickbar. Das Web bleibt unverändert. **Offen:** Darstellung in Coherent und VR.
- **Beobachtung 2 (Avionik-Flugplan):** Ein geholter Trainingsflugplan enthielt nur einzelne Wegpunkte, nicht den Startplatz. **Beleg:** Avionik und EFB-Planung liefern Flugplätze nur als Kennung. Ohne Navigationsdatenbank des Simulators, etwa in der Toolbar, verwirft `parseRoute` Start, Ziel und Flugplätze unterwegs. Der neue Test mit der echten Brücke zeigt genau den Rest aus namenlosen `WPn`. Ob der gemeldete Flug diesen Weg nahm oder die Avionik keinen Startplatz lieferte, ist ohne Log nicht belegt. **Konsequenz:** Der Tracker-Host setzt bekannte ICAO-Plätze aus `airports.json` an ihrer Stelle wieder ein. Bei Routen über 16 Legs gilt das nur für Start und Ziel, weil die Brücke nicht mehr beschreibt. Andere Fixe bleiben ein Hinweis. Fehlt der Startplatz im geholten Plan ganz, sagt die Vorschau das. **Offene Gegenprobe:** Logzeile `flightplan-import stage=result` mit `host`, `warnings`, `received` und `completed`.
- **Beobachtung 3 (Wetterstil Classic):** Eine Ursache ist weiterhin nicht belegt. Ausgeschlossen im Code: falsche Anzeige bei METAR, Höhenwerte außerhalb des erlaubten Bereichs, Überschreiben durch die Startwerte der Seite. **Beleg für eine Lücke:** Gespeichert wurde nur alle 2 s. Endete die Ansicht vorher, ging die Wahl verloren. Das passt nur, wenn kurz nach dem Umschalten beendet wurde. **Konsequenz:** Jeder Klick speichert sofort. Neue Logfelder `weatherSource` und `weatherStyle` in `EFB_HTTP_PAGE` (beim Laden) und `EFB_DISPLAY_SAVE` (beim Speichern, auch bei Ablehnung). **Offene Gegenprobe:** Nach einem Rücksetzen beide Zeilen vergleichen. Steht beim Laden `kontur`, liegt es an der Seite. Steht dort `-` oder `classic`, ging die Wahl vorher verloren.
- **Nachtrag zu Beobachtung 2 (Klärung mit Log und User):** Gemeint war die Weltkarte: Der an die Flugsicherung gesendete Missionsplan füllte dort den Startplatz nicht aus. „Flugplan holen“ kam im Log nicht vor. **Beleg:** 26.12.2026, 10:20:10 UTC, Ziel `atc`, Ergebnis `ok=true` mit `airport_coordinate_fallback:POI`. Der Export schickte den internen Marker `POI` als Zielkennung, der Simulator bekam dadurch einen Startplatz, aber keinen Zielflugplatz. Mit der echten Brücke nachgestellt. **Konsequenz:** `tracker-flightplan-export.js` ersetzt den Marker durch den Flugplatz am Routenende, beim Rundflug durch den Startplatz. Endet die Route am POI, bleibt das Ziel leer. **Offene Gegenprobe:** Dass die Weltkarte wegen des leeren Ziels auch den Start nicht zeigte, ist nur im Simulator prüfbar, ebenso ob sie gleichen Start und Ziel annimmt. `matchesAtc` in der EFB-Brücke vergleicht Start und Ziel nicht, `atc=confirmed` belegt sie also nicht. Diese Prüfung zu ergänzen braucht ein neues EFB-Paket.

## 26.12.2026 – Aussteigen: 14 s ohne Reaktion nach dem Klick

- **Beobachtung:** Nach „Aussteigen lassen“ passierte gut 10 s lang nichts Sichtbares. **Beleg:** Log vom 26.12.2026 mit v752: Bestätigung 10:54:16, Verabschiedung erst 10:54:30 UTC. Dazwischen wartete `animateMissionSceneDeboarding` auf das vorfahrende Fahrzeug.
- **Konsequenz:** Ab v755 läuft die Anfahrt neben Verabschiedung und Türöffnen. Personen erscheinen erst, wenn die Verabschiedung fertig ist und das Fahrzeug steht. Neue Logzeile `SCENE_DEBOARDING_VEHICLE_READY` mit der restlichen Wartezeit. Wird die Verabschiedung während der Anfahrt abgebrochen, wirkt das sofort.
- **Offene Gegenprobe:** Die Anfahrtszeit hat bisher auch die Erzeugung der Verabschiedung überdeckt. Im Simulator prüfen, wie schnell der Passagier nach dem Klick wirklich spricht.

## 27.12.2026 – Testflug v755: Szenenpunkte abgelehnt, Missionsantworten in der Funkpause

- **Szenenpunkte und Pylonen:** 9× `boarding_layout_aircraft_mismatch` in einer Cloud-Mission vor dem Einsteigen, danach 4× `boarding_layout_locked` in einem zweiten Lauf (nach Boarding-Start, vorgesehen). **Beleg im Code:** Das Flugzeug-Preset ist im Effektplan der Mission eingefroren, ein Presetwechsel erreichte den laufenden Tracker-Auftrag nicht. **Konsequenz (v756):** Das gewählte Flugzeug wird vor dem Einsteigen samt Punkten und Tür übernommen (`adoptAircraft`), Ablehnungen loggen beide Presets, Pylonen stehen trotzdem. **Offen:** welche zwei Presets verglichen wurden.
- **Antworten im Missionsflug hingen in der Funkpause:** Zwei fertige Antworten spielten erst 19 und 15 s nach der Frage, eine verfiel mit `boarding_voice_unclaimed`. Eine weitere kam nach 23 s, weil sie hinter einer älteren, ebenfalls angehaltenen Antwort wartete. **Beleg im Code:** Durchgelassen werden nur Datensätze mit `reply`, das setzte nur der Freiflug. Abholfrist 15 s, Funkpause 30 s ab Loslassen. **Konsequenz (v756):** Missionsantworten auf Pilotenfragen tragen `reply`, Abholfrist 45 s. Fällige Erinnerungen und eigene Bemerkungen warten weiter.
- **Mission ohne Ladeliste geladen:** Im ersten Lauf fehlte `GROUND_COMPOSER_MANIFEST`, das Einsteigen startete nicht, 3× `mission_manifest_item_not_found`. **Beleg im Code:** Beim Annehmen stand die Ladeliste nur im ersten Hochladen; `install` speicherte den Entwurf ohne sie, die nächste Sicherung überschrieb die Cloud damit. Las der Tracker in diesem Moment, fehlte ihm die Ladung bis zum Zurücksetzen. Zeitfolge im Log passt (zwei Sicherungen vor dem Laden). **Konsequenz (v756):** Ladeliste auch im lokalen Stand und in jedem Tracker-Seed, neue Logzeile `MISSION_CLOUD_MANIFEST_MISSING`, verständlicher Fehlertext. **Gegenprobe offen:** Die Zeile darf in den nächsten Flügen nicht auftauchen.
- **Bestätigt:** Start durch Losrollen ohne Zurückspringen; Übung per Sprache gestartet, Training per Sprache mit Rückfrage beendet; Tür 1,9 s nach dem Aussteigen-Klick, Verabschiedung rechnerisch nach 6,6 s, Passagier geht erst bei stehendem Fahrzeug.

## 27.12.2026 – Missions-Intercom M4: Reserve ohne Werkzeuge sagt zu, was niemand tut

- **Beobachtung:** Fällt der Antwortzug aus und antwortet das Modell mit dem alten Prompt ohne Werkzeuge, behauptet es Vollzug. **Beleg:** Live-Kontrolle mit 9 Abrufen (`gemini-3.5-flash-lite`), die Regel „nichts davon ist geschehen, sag das ehrlich“ stand am Ende des Prompts. Bei allen 7 Bitten kam trotzdem eine Zusage oder Vollzugsmeldung („Mach ich, ist im Standby!“), beide Plauderfragen waren in Ordnung. So verhielt sich vermutlich auch die Reserve seit v745, dort sogar ohne Regel. **Konsequenz:** Die Reserve ist ein fester Satz ohne Abruf. **Nicht geprüft:** ob die Regel am Anfang des Prompts besser wirkt; eine sichere Grenze wäre auch das nicht.
- **Beobachtung:** Ein Testordner ohne Git (`cp` statt Checkout) färbt 11 Tests zusätzlich rot (`gemini-generation-compat`, `bush-source-binding`). **Konsequenz:** Ausgangsstand für Vergleiche mit `git clone --shared` anlegen.

## 27.12.2026 · Übelkeit: ein Manöver zählte bis zu dreimal

- **Beobachtung:** Beim Fluglehrer kam nach einem einzigen steilen Manöver schnell eine Übelkeitsansage.
- **Beleg (Code und Rechnung, nicht am Flug-Log geprüft):** Schräglage, g-Kraft und Sinkrate zählen in `mission-comfort-core.js` als drei Ereignisse. Der Übelkeitskern addierte sie zu bis zu 57 Punkten, die Ansage kommt ab 50.
- **Konsequenz:** `tracker-pax-nausea-core.js` zählt je Manöver nur den stärksten Messwert (`boutStep`), bei allen Passagieren und bei der Freiflug-Begleitung. Der Fluglehrer hat Faktor 0,4. Angesagte Übungen in ihrem Rahmen (`exerciseLoad`) zählen nicht. Die Flugbewertung bleibt unverändert.
- **Simulation, mittlere Toleranz:** ein wildes Manöver 56 → 19, sechs mit je 30 s Pause 100 → 83. Lehrer: 56 → 8 und 100 → 33.
- **Offen:** Gegenprobe im Sim.

## 27.12.2026 · OpenAI entfernt: Funde nebenbei

- **Zufall in Browser-Vergleichen:** Ein gemeinsamer Startwert für `Math.random` reicht nicht. Hintergrundtimer verbrauchen Werte und verschieben die Missionserzeugung. **Konsequenz:** Zufall je aufrufender Funktion ableiten (`tools/web-ai-compare.mjs`), dann sind zwei Läufe gleich.
- **`GROUND_SPOT` fehlt mit Gemini (Beleg im Code):** Die Beobachtung läuft nur ohne v2. Im Log eines Gemini-Flugs taucht die Zeile deshalb nie auf. Offen, ob sie noch gebraucht wird.
- **Veranstaltungssuche ohne Schlüssel (Beleg im nachgestellten Lauf):** Auch ohne Gemini-Schlüssel gehen zwei Anfragen mit leerem Schlüssel an Google und scheitern. War schon vorher so, unverändert.
- **Wackeltest `tracker-voice-stream`:** Unter Last scheitert selten das Löschen des Testordners (`ENOTEMPTY`), je einmal auf altem und neuem Stand. Die geprüfte Wiedergabe ist nicht betroffen.

## 27.12.2026 – Schatten an Werkzeugrolle und Einstellungsmenü flackert (Web)
- **Beobachtung (User, NavCom-Ansicht):** Der Schatten um Rolle und Menü flackert unregelmäßig und wirkt manchmal doppelt.
- **Beleg (Code):** Beide nutzten `filter: drop-shadow`, dieselbe Technik, die Safari am Glareshield fallen ließ (Web v2721). Die Regeln gelten für alle Ansichten außer Windows 95.
- **Konsequenz:** Rolle mit vorgezeichnetem Schattenbild (`assets/ui/settings/roll-head-shadow.webp`), Menü mit `box-shadow`. Bildvergleich in Chrome: optisch gleich.
- **Offene Gegenprobe:** Flackern ließ sich hier nicht nachstellen; Bestätigung auf dem Gerät des Users. Gleiche Technik mit großen Schatten noch an Flugbuch, Homebase-Blaupause und Briefing-Umschlag.

## 27.12.2026 – Flugsicherung, Trainingshinweis, Wetterstil, Relay

- **Beobachtung 1 (Flugsicherung):** `atc=confirmed` kam auch ohne Zielflugplatz. **Beleg:** `matchesAtc` verglich nur die Wegpunkte, Test mit fehlendem und falschem Platz. **Konsequenz:** Die EFB-Brücke vergleicht jetzt auch die Kennungen von Start und Ziel (`flightplan_atc_airports_mismatch`). Ein absichtlich leeres Ziel wird nicht verlangt. Wirkt erst mit EFB-Paket 0.4.29. **Offene Gegenprobe:** ob die Weltkarte gleichen Start und Ziel annimmt.
- **Beobachtung 2 (Trainingshinweis):** „Das Training geht erst im Flug weiter.“ kam teils doppelt. **Beleg:** Nachgestellt. Am Boden wurde der Satz nur vorgemerkt und erst mit dem ersten Messwert in der Luft gesprochen, nach einem Hüpfer beim Start erneut. Dasselbe galt für Menü und Pause. Das Banner behielt den Grund in der Luft ebenfalls. **Konsequenz:** Diese Gründe stehen nur noch im Banner, solange sie gelten. Wurde ein laufender Versuch unterbrochen, sagt der Fluglehrer das danach einmal. Datenausfälle werden weiter gemeldet.
- **Beobachtung 3 (Wetterstil):** Eine EFB-Ansicht, deren erste Abfrage beim Tracker scheiterte, schrieb danach ihre alten Werte über eine neuere Wahl aus einer anderen Ansicht. **Beleg:** Test. **Konsequenz:** Gesendet wird nur, was sich in dieser Ansicht seit dem Laden geändert hat. **Offen:** Ob das der gemeldete Rückfall auf Classic war, ist ohne Log nicht belegt. Zwei gleichzeitig offene Ansichten zeigen eine Änderung der anderen weiterhin erst nach dem Neuladen. Gegenprobe wie am 26.12. über `EFB_HTTP_PAGE` und `EFB_DISPLAY_SAVE`.
- **Beobachtung 4 (Relay):** Alle Handshake-Fehler in den bisher ausgewerteten Logausschnitten betreffen `relay=render`, also die Ersatzverbindung, die meist nach Sekunden wieder steht. Bei Cloudflare gab es vier normale Trennungen im November, keinen Handshake-Fehler. **Konsequenz:** Kein Eingriff in die Verbindung. `TRACKER_RELAY_CLOSE` schreibt jetzt `code`, `reason`, `openSec` und `otherOpen`. **Offene Gegenprobe:** Warum Render trennt, und ob `otherOpen=yes` dabei immer gilt.

## 28.12.2026 – Flugplan ohne Mission, Boarding-Punkte, Flugsicherung ohne Zwischenpunkte

- **Beobachtung 1 (Senden ohne Mission):** Zwei Übertragungen ohne Mission brachen mit „Missionslauf gewechselt“ ab. **Beleg:** Log und Code: Der Banner verglich auch freie Aufträge (ohne Missions- und Laufkennung) mit dem aktuellen Lauf. **Konsequenz:** Freie Aufträge enden nur noch, wenn inzwischen eine Mission läuft (v763).
- **Beobachtung 2 (Boarding-Punkte):** Nach Beginn des Einsteigens lehnte der Tracker 21 Änderungen ab, Marker ließen sich nicht mehr einblenden. **Konsequenz:** Seit v763 im Stillstand immer möglich, gültig ab dem nächsten Schritt; die Startszene wird dann nicht neu aufgebaut.
- **Beobachtung 3 (Flugsicherung):** Start und Ziel kommen an, Zwischenpunkte nicht (2 gesendet, 0 zurückgelesen, auch am 07.12. mit EFB-Paket 0.4.28). Laut User bringt auch der Planer des Simulators die Route nicht zur Flugsicherung, im Planer selbst kommt sie an. **Konsequenz:** Ursache sehr wahrscheinlich im Simulator, kein neues EFB-Paket; volle Route über die Avionik. **Offen:** Gegenprobe nach frischem Simulatorstart, nur aus dem Planer des Simulators gesendet.

## 30.12.2026 – SAR-Fundstelle im Probeflug

- **Beobachtung 1 (Höhe):** Bei gesetzter Pflichthöhe zählt die Suche außerhalb von ±600 ft keine Sekunde und bleibt dabei stumm. **Beleg:** Probeflug in 2.000 statt 3.000 ft, vier Minuten im Gebiet, `observedSec` 0; Code in `tracker-mission-sar-search-task.js`. **Konsequenz:** Der neue Suchkern braucht hier eine Rückmeldung statt Schweigen.
- **Beobachtung 2 (Bestätigung):** Die alte Szenenbestätigung meldet Erfolg, sobald irgendein Objekt steht. **Konsequenz:** SAR prüft jetzt das Hauptziel selbst. Andere Missionsarten sind unverändert; ob sie die Prüfung brauchen, ist nicht untersucht.
- **Offen:** Ob einfache Objekte im echten Sim Höhe über Grund und Bodenkontakt zuverlässig liefern, ist nicht gemessen. Die Prüfung wertet beides deshalb nur, wenn es zur Höhenkarte passt. Die Sichtprobe zeigt die echten Werte.

## 30.12.2026 – SAR als freie Suche angeschlossen (S2)

- **Beobachtung 1 (Fundort im Stimmenkontext):** `sarReport.confirmCoords` enthielt bei v2 den Fundort und liegt im Kontext der Stimme. **Konsequenz:** v3 gibt dort nur die Gebietsmitte weiter, die Rezeptprüfung lehnt anderes ab. v2 ist unverändert.
- **Beobachtung 2 (alter Tracker):** Der Stand v765 nimmt einen Auftrag mit v3-Teil an und spielt ihn als v2. **Beleg:** Prüfung mit dem Code von 52bcde797.
- **Beobachtung 3 (Kurs und Uhr):** Der Kurs im Tracker ist rechtweisend; Telemetrie und Sprechbeginn nutzen beide die Uhr des Trackers. **Beleg:** Code.
- **Offen:** Knöpfe und Karte sind im echten EFB und Simulator nicht geprüft.

## 30.12.2026 – Personen-Assets: Ablage `Humans` statt `Misc`

- **Beobachtung:** Der Tracker verlangt `SimObjects/Misc/<Ordner>/sim.cfg` nur für die 32 fest eingebauten Objekte, nicht für Personen. **Beleg:** Kataloge von v631, v666 und e2dab298e ohne `tw-pod`-Einträge; mit dem Dateiindex von Pack 0.6.27 und verschobenen Personen fehlen 0 Pflichtdateien. **Konsequenz:** Personen können ohne neuen Tracker nach `Humans`; anzupassen sind Pack-Bau und `tools/release-homebase-pack.mjs`. Umgekehrt fällt eine fehlende Figur bei dieser Prüfung nicht auf. **Offen:** Echte Installation und Sim-Test. Plan: `docs/Person Asset Humans Umbau Plan.md`.
- **Beobachtung 2 (Publisher):** Die Rohquellen aller 49 Objekte aus 0.6.27 liegen im Repo, und die Tracker v631, v666 und e2dab298e laden nur das Gesamt-ZIP, keine Einzelarchive. **Beleg:** Dateivergleich mit `catalog.json`, `homebase-asset-updater.js` in allen drei Ständen. **Konsequenz:** Der alte Publisher wird durch ein kleines Bauskript und einen Fahrplan ersetzt (User 31.12.2026). **Offen:** Ob die Quellen am SDK-PC davon abweichen.
