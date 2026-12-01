# Prompts ohne Beispiele – Entwurf zur Freigabe (01.12.2026)

Status 01.12.2026: A bis C nach Freigabe lokal eingebaut. Unverändert geblieben, weil sie 3D-Objekte auswählen: objectFamilies, incidentType, environment und der Fahrzeugsatz im Boden-Composer; ebenso die nicht mehr erreichten Privat-Texte (19l, styleRecipe). D offen. Grundsatz: Aufgabe und Kriterien beschreiben, keine Beispiele nennen. Feste erlaubte Werte bleiben als Auswahlliste. Story darf erfinden, Fliegerisches nur aus gelieferten Daten.

## A. Fliegerische Richtigkeit (zuerst)

### A1 Platztexte: Länge an Belege koppeln
`mission-airport-information-core.js`, destinationInfo (Übersicht) und departureInfo.
Ursache: Der Prompt verlangt Lage, Charakter, Geschichte und Nutzung in zwei bis drei Absätzen mit „üblicherweise 500–1500 Zeichen“, auch wenn nur Piste und Höhe geliefert sind. Die Modelle füllen die Lücke (Militärgelände, Hochplateau, Verkehrslandeplatz, Thermik).

Neu, wenn **keine** örtliche Textquelle geliefert ist:
> Zu diesem Platz liegen nur Pistendaten und Höhe vor. Schreibe höchstens drei Sätze: was diese Werte für die Planung bedeuten und höchstens ein allgemeiner Hinweis aus den gelieferten Handbüchern. Aussagen zu Region, Landschaft, Geschichte, Nutzung, Einrichtungen, Verfahren, Verkehr und örtlichem Wetter entfallen.

Neu, wenn eine örtliche Textquelle geliefert ist:
> Jede Aussage über den Platz geht auf einen Eintrag in usedFacts zurück. Der Text wird so lang, wie die Belege tragen.

Die Zeichenangabe „üblicherweise 500–1500“ entfällt in beiden Fällen, die Obergrenzen bleiben.

### A2 Himmelsrichtungen: Blickrichtung vom Ziel mitliefern
`mission-poi-briefing-shared-core.js`, writerContext.
Ursache: Geliefert wird „Ziel liegt östlich von Zimmern“; im Zieltext muss das Modell selbst umkehren und vertauscht es. Beide Richtungen sind im Code schon berechnet (`selectFacts`).
Neu: zusätzlicher Wert `[[fX.fromTarget]]` mit fertigem Text aus Sicht des Ziels. Prompt:
> Lageangaben zu Landmarken ausschließlich über die gelieferten Referenzen. Richtungen nicht selbst berechnen oder umkehren.

Auf der Zielseite sind Referenzen bisher verboten; dort den fertigen Text statt der Referenz liefern.

### A3 Planer: localFacts nur aus Daten (Bush und übrige V4-Wege)
Ursache: Der Planer schreibt eigenes Wissen in localFacts („liegt auf dem Heuberg“), der Writer behandelt es danach als Beleg.
Neu:
> localFacts übernimmt ausschließlich Angaben, die wörtlich oder als Zahl in DRAFT oder CONTEXT_BUNDLE stehen. Liegt nichts vor, bleibt die Liste leer.

### A4 Wetterplatzhalter
Ursache: Fehlende Böen werden trotzdem als `[[start.gust]]` oder Wert als `[[47,3 NM]]` geschrieben; der Wetterabsatz fällt dann aus.
Neu:
> In doppelten eckigen Klammern stehen nur Schlüssel, die in WERTE vorkommen. Eine Größe ohne Schlüssel wird in Worten als nicht gemeldet bezeichnet.

## B. Inhaltliche Beispiele

| Stelle | Bisher (Auszug) | Neu |
| --- | --- | --- |
| Verein, Planer `app.js` 9f | Fly-In mit Grillwurst, Vereinsstammtisch … | „Zwei gleichwertige Grundformen: eine Vereinsladung mit benanntem Empfänger und dem, was dort damit geschieht, oder ein Besuch ohne Lieferung. Beim Besuch trägt ein Anlass aus dem Vereinsleben, der diesen Flug zu genau diesem Platz lohnt.“ |
| Privat, Writer V4 `app.js` 19l | Burger, Eiskaffee, Picknickdecke … | „Wähle einen einzigen konkreten, sinnlich vorstellbaren Grund, der zu Zielort, Personen, Jahreszeit und Tageszeit passt, und mache ihn zum Rückgrat des Textes. HISTORY zeigt, was zuletzt verwendet wurde.“ |
| Privat, styleRecipe `app.js` ~35758 | Familientisch, Kuchen, alte Fotos … | „Bei Familie wird sichtbar, was diese Menschen heute miteinander vorhaben.“ |
| Historiker `app.js` ~36703 | Archivnotiz, Infotafel-Entwurf … | „Der Anlass ist ein Arbeitsstand oder eine Weiterverwendung der Beobachtung.“ |
| Charter `mission-charter-ideas-core.js` 15/48 | Kollegin aus dem Team; Fahrer, Assistenz; den ganzen Tag … | „role: Aufgabe der Person oder ihre Beziehung zum Sprecher.“ / „start bringt die Reisenden zum Flugzeug und passt zu Anlass und Stand der Gruppe.“ / „stayText: derselbe Zeitraum in ungefährer Alltagssprache.“ |
| Sightseeing 20/24 | Gästeführerin; Kollegin | wie Charter, passend zum Besuch |
| Reporter 32 | Kollegin aus der Redaktion, Kamerateam | „Personen aus dem Arbeitsumfeld von Redaktion und Geschichte.“ |
| Medizin 23/26 | Geräteübergabe, Laborlogistik; Stationspflege … | „Ein fachlich verständlicher Anlass, der eine Begleitung oder Sendung im Flugzeug begründet.“ / „Personen, die bei Absender und Empfänger für die Übergabe zuständig sind.“ |
| Tiere 21/27 | Tierpfleger oder Zuchtwart | „Rollen, die mit Haltung, Pflege oder Übergabe dieses Tieres zu tun haben.“ |
| Privat 75 | Freundin mit dem Auto | „die Person aus groundPlan.transferPlan“ |
| Verein-Ideen 18 | delivery.receiver oder wer ihn abholt | „delivery.receiver, sonst die abholende Person“ |
| Boden-Composer 121 | kein Bus für zwei, gepflegter Pkw … | „Größe, Geländetauglichkeit und Auftreten des Fahrzeugs passen zu Personenzahl, Ladung, Untergrund und Anlass.“ |
| Platztext Schnee | womöglich ungeräumt | „nur als Möglichkeit gekennzeichnet“ |

## C. Feldmuster

| Feld | Bisher | Neu |
| --- | --- | --- |
| pax | z.B. 1 PAX (...) oder 0 PAX | „Anzahl, Leerzeichen, PAX; bei Personen die Rolle in Klammern“ |
| cargo | z.B. Tagesrucksack (12 lbs) / Messkoffer (45 lbs) | „Bezeichnung und Gewicht in lbs in Klammern“ |
| environment | z.B. Vorfeld, Waldrand … | „kurze Beschreibung der sichtbaren Umgebung“ |
| objectFamilies, incidentType | z.B. … | „genau einer dieser Werte: …“ (Liste bleibt) |

## D. Sprachprompts (eigener Schritt, betrifft auch den Tracker)
`passenger-voice.js`, `mission-poi-voice-core.js`, `mission-training-flight-core.js`: Beispiele zu Inspektion, Biologie, Geologie, Survey, Historiker, Training, Begrüßung und Schlusssatz. Web und Tracker müssen gleich bleiben, eine Änderung braucht eine neue Tracker-EXE. Deshalb erst nach A bis C.

## Prüfung je Schritt
1. Vorhandene Tests und Replay ohne KI-Kosten.
2. `tools/mission-text-fact-check.mjs`: Zahlen, Richtungen, Platzhalter, unbelegte fliegerische Aussagen, Name in der Geschichte. Liefert Hinweise, ersetzt kein Lesen.
3. Ein echter Abruf je geändertem Strang.
