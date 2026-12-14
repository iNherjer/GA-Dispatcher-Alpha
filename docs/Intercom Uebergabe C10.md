# Übergabe an den Intercom-Agenten · 13.12.2026

Basis 893449d1e mit lokalen Änderungen. Die Befunde betreffen den gemeinsamen Missionsdialog bei aktivierter Aufgabenplanung. Keine Änderung der Missionsdateien. Lokal mit synthetischen Daten geprüft, ohne Anbieteraufrufe.

## Der Aufgabenplaner erhält den Gesprächsverlauf auf zwei Wegen

Der [Adapter](../ga-tracker-client/tracker-mission-execution-adapter.js#L1608) übergibt die Gesprächszeilen an [situation](../mission-pax-intent-core.js#L385). Der [Aufgabenlauf](../ga-tracker-client/tracker-pax-tasks-runtime.js#L130) reicht diese Lage und zusätzlich die Ausgabe von [talkText](../mission-pax-task-prompts.js#L44) in denselben Planer-Prompt. Der eigene Zehn-Minuten-Filter und die Begrenzung auf drei Wechsel wirken damit nur auf den zweiten Abschnitt. Im Lageabschnitt landen bis zu zwölf wörtliche Wechsel und ältere Fragen. Der [bestehende Test](../mission-pax-task-engine.test.js#L238) prüft den separaten Gesprächsblock ohne die vollständige Lage.

| Alter | Vorkommen der Testantwort im fertigen Prompt |
| --- | ---: |
| 5 Minuten | 2 |
| 11 Minuten | 1 |
| 239 Minuten | 1 |
| 241 Minuten | 0 |

Damit kann ein altes Gespräch in die Auftragsauslegung einfließen. Die Lage bezeichnet es als Gesprächsdaten, der zweite Block interpretiert einen Rückbezug als Wunsch. Eine reale Fehlausführung ist durch diese Promptprobe nicht nachgewiesen.

### Lokale Gegenprobe im Projektordner

```js
const {talkText, plannerPrompt} = require('./mission-pax-task-prompts')
const {situation} = require('./mission-pax-intent-core')
const now = Date.now()
for (const minutes of [5, 11, 239, 241]) {
  const conversation = [{question:'SYNTH', at:now-minutes*60000, answer:'PROBE_ANSWER'}]
  const situationText = situation({}, {conversation, now}, 'enroute', {withRoute:true})
  const prompt = plannerPrompt({situationText, talkText:talkText(conversation, now), question:'Test'})
  console.log(minutes, prompt.split('PROBE_ANSWER').length-1)
}
```

Vorschlag nach Freigabe für die gemeinsame Missionslogik: Nur für den Aufgabenplaner eine Lage ohne Gesprächszeilen bilden. Den Verlauf einmal über den vorgesehenen Gesprächsblock einfügen. Test über den zusammengesetzten Prompt ergänzen. Erwartung bei unverändertem Zehn-Minuten-Fenster wäre 1/0/0/0. Den aktuellen Auftrag, den bloßen Rückbezug und die konkrete Zustimmung getrennt prüfen.

## Zeitfilter und Wiedergabe

- [recentTalk](../mission-pax-intent-core.js#L289) nutzt vier Stunden. Kommentar und [Gesprächsplan](Pax%20Conversation%20Plan.md#L743) nennen 30 Minuten. Gewünschte Zeit für normalen Smalltalk abgleichen, unabhängig vom Aufgabenfenster.
- Lokale Einzelprobe mit Date.now() und je einer Antwort ergab bei zukünftiger Zeit in beiden Funktionen eine Übernahme. Bei at=0 übernimmt nur situation den Eintrag. Ohne at übernehmen beide den rohen Eintrag. [normalizePaxConversation](../mission-execution-core.js#L395) setzt fehlende Werte üblicherweise auf null Millisekunden. Gegenprobe mit Uhrsprung und wiederaufgenommenem Lauf vorsehen.
- Offene Gegenprobe zur Wiedergabe. [pax_query](../mission-execution-core.js#L1772) übernimmt bei abgeschlossenem Effekt und vorhandenem Text eine Zeile inklusive Aktionen. Ob ein abgebrochener Audioclip diesen Effektstatus erreichen kann, muss im Adapter geprüft werden. [Aktionsverarbeitung](../ga-tracker-client/tracker-mission-execution-adapter.js#L1568) konsumiert neu hinzugekommene Zeilen. Unterbrochene Ausgabe und Neustart separat testen.
- [Paralleler Detektor](../ga-tracker-client/tracker-voice-service.js#L577) greift nur bei leerer direkter Aktionswahl ein. Bei der Auswertung daher direkte Aktion, Ja/Nein-Ergebnis und tatsächliche Ausführung einzeln erfassen.

## Kurze Prozesseinschätzung nach C12.5

Empfängerwechsel, Aufnahmezeitpunkt, Abbruch, Wiedergaberechte und Aktionsfreigabe zentral im Tracker lassen. Vor einer Auslagerung die Laufzeiten der synchronen Audiobearbeitung und die Verzögerung des Event-Loops bei gleichzeitiger Telemetrie messen. Bei belegten Spitzen zuerst PCM-Verarbeitung, Konvertierung und große Datenaufbereitungen isolieren. Asynchrone Modellanfragen allein rechtfertigen keinen weiteren Prozess. Die Messwerte des [Ausflugsplaners](Technische%20Befunde.md) betreffen den Platzkatalog. Für Intercom-Audio steht eine eigene Messung aus.

Die [eigenständige Prozesseinschätzung](Intercom%20Prozesseinschaetzung.md) enthält den Messvorschlag und die empfohlene Aufgabenteilung.

### 13.12.2026 – Anschluss an eine automatisch gesprochene Frage

Beim Companion blieb eine widersprüchliche Antwort auf eine POI-Frage ohne Schreibwirkung. Der anschließende freie Dialog fragte nach dem Bezug und erfand eine Anekdote. In tracker-companion-suggestion.js verbraucht take den Antwortzustand vor der Einordnung. Bei vergleichbaren Intercom-Pfaden prüfen, ob die tatsächlich gehörte Frage dem Gespräch noch zur Verfügung steht, wenn die Aktionsfreigabe endet. Der Befund betrifft nachweislich nur den Companion.

### 14.12.2026 – C14, Umsetzung im Companion

Bei einer uneindeutigen Antwort ist die Freigabe verbraucht. Nur der freie Gesprächsbeitrag erhält die vollständig abgespielte Frage einmalig als private Daten. Die Verfügbarkeit des Ausflugs wird vor der Ausgabe erneut geprüft. Die Gegenprobe mit Löschung während der Generierung sowie ein nachgeschobenes Ja sind in tracker-companion-poi-speech.test.js abgedeckt. Keine Änderung am regulären Intercom.

### 14.12.2026 – Gesprochene Zusage ohne Zustandsänderung

Im C15-Lauf interpretierte der freie Dialog ein Ja nach einer Zwischenfrage als Zustimmung, obwohl die Schreibfreigabe bereits verbraucht war. Beim Companion fragt jetzt der Tracker in diesem Fall explizit erneut nach. Drei Live-Gegenproben bestanden. Auch bei anderen Werkzeugen die hörbare Aussage gegen den tatsächlichen Ausführungszustand testen. Kein nachgewiesener Fehler im regulären Intercom.

### 14.12.2026 – Missionswechsel während einer Hintergrundaufgabe

Der Companion-Dialog stoppte bei Missionsbeginn, die bereits gestartete Planung konnte jedoch noch schreiben. Der Tracker entzieht jetzt auch dem getrennten Planer die Freigabe und kontrolliert den Missionsstatus an den asynchronen Übergängen. Bei einer späteren Auslagerung von Intercom auch verzögerte Ergebnisse zwischen zwei Telemetriemeldungen prüfen. Kein nachgewiesener Fehler am regulären Missions-Intercom.

### 14.12.2026 – Missionssprache bei Companion-Startfehler

Der isolierte Rückfall auf createPaxSpeech wurde mit erzwungenem Fehler im Companion-Konstruktor und einer synthetischen Aufnahme über den lokalen HTTP-Server geprüft. Die aktive Mission bekam genau eine Anfrage. Die Gegenprobe steht in tracker-efb-http-server.test.js. Der Test ersetzt die Transkription und die Missionsverwaltung und braucht keinen Schlüssel.
