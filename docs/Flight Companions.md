# Meine Flugbegleiter – Flight Companions

Stand 14.12.2026. C1 bis C16 sind mit Tracker v709 Alpha, Desktop 1.7.18 und Web v2684 auf origin veröffentlicht. Der Simulatorlauf steht aus. Für den Einstieg siehe [Installation und Feldtest](Tracker-v709-Release.md), [Prüfprotokoll](Flight%20Companions%20Pruefung.md) und [Release-Übergabe](Flight%20Companions%20Uebergabe%20Release.md). Die folgenden datierten Abschnitte halten auch frühere Entwicklungsstände fest.

## Ausgangspunkt und Rückweg

Lokales Git-Tag `pre-flight-companions-2026-12-12` zeigt auf `893449d1ea0a6c93ae4be853715f82af20a076a8` (main und origin/main beim Start). Es sichert den versionierten Projektstand. Die lokal geänderte Fassung von „Pax Conversation Plan.md“ liegt zusätzlich unter `analysis/pre-flight-companions-2026-12-12/`. AGENTS.md bleibt lokal. Unversionierte Dateien sind nicht Teil des Tags.

Entscheidung 12.12.2026 für Origin: kein eigener Testschalter in der App. Der reguläre PAX-Schalter bleibt. Bei deaktiviertem Begleiter oder Missionsvorrang keine Companion-Anfragen, Schreibvorgänge oder Hintergrundtimer. Offene Arbeit abbrechen, getrennt versionierte Daten behalten. Bei jedem Einbauschritt neue Änderungen gezielt auf Fehler und Wechselwirkungen prüfen und die betroffenen Bestandstests wiederholen. Für den Vergleich `git diff pre-flight-companions-2026-12-12 -- <Datei>`. Bei Bedarf eigene spätere Commits gezielt rückgängig machen, keine fremden Änderungen zurücksetzen. Das Tag ist kein Backup installierter EXE-Dateien.

## C1 – Charaktere und Einstellungen

Stand 12.12.2026: [Profilkern](../pax-companion-profile-core.js), [lokale Verwaltung](../pax-companion-store.js) und [Editor](../pax-companion-settings.js) sind in der Web-App eingebunden. Unter Einstellungen → Meine Flugbegleiter → Profile verwalten lassen sich die elf Vorlagen und eigene Profile bearbeiten. Auswahl für Freiflüge und Produktwissen werden als Einstellungen gespeichert. Dauerhafter geräteübergreifender Sync, Hörprobe und Profilbild sind noch offen. [Tests und Mobilprüfung](Flight%20Companions%20Pruefung.md).

Eigener Eintrag „Meine Flugbegleiter“. Freiflugschalter, Standardbegleiter, Vorschau, Stimme anhören, anlegen, aus Vorlage übernehmen, bearbeiten, duplizieren, exportieren, importieren und löschen. Eine Kopie erhält neue ID und leeres Gedächtnis. Umbenennen behält ID und Geschichte. Vorlagen ändern bestehende Profile nie rückwirkend.

Maren ist die erste Vorauswahl beim Aktivieren. Fröhlich, herzlich, witzig und gelegentlich frech. Hat bei der Entwicklung des VFR Multitools mitgeholfen und kennt daher schon einiges. Grundkenntnisse im Fliegen, neugierig, technisch interessiert, keine erfundene Pilotenqualifikation. Weitere editierbare Vorlagen sind Lena (Fotografie), Thomas (erfahrener Privatpilot), Sarah (vorsichtig), Max (lernt gern), Walter (Geschichten), Julia (Abenteuer), Michael (ruhig), Sophie (Natur), Alex (direkt) und Marie (einfühlsam).

Profilfelder umfassen Name, Alter, Beziehung, Anrede, Beruf, Herkunft, Stimme, optionales Bild, Interessen und freie Beschreibung. Regler für Gesprächigkeit, Humor, Neugier, Erfahrung, Flugangst, Direktheit, Eigeninitiative und Abenteuerlust. Gemeinsame Persona-Felder mit Dispatcher, ohne Auftragsrolle. Checkbox „Kennt das VFR Multitool und erklärt Funktionen“ bei jedem Profil, für Maren vorbelegt. Versions- und oberflächenbezogene Hilfe nur bei konkreter Frage abrufen. Unbelegte Funktionen offenlassen. Keine automatische Bedienung.

## C2 und C3 – Intercom und Bedienung

Stand 12.12.2026. Die [Web-App](../pax-companion-link.js) sendet bei aktiver Begleitung das gewählte Standardprofil an einen kompatiblen Tracker. Der [Intercom-Empfänger](../ga-tracker-client/tracker-companion-intercom.js) trennt Missionsläufe und Freiflugsitzungen. Die Desktop-Sprechtaste erfasst den Aufnahmebeginn inklusive Vorlauf. Lokaler Stand ohne Build. [Prüfung und offene Anschlüsse](Flight%20Companions%20Pruefung.md).

C3, lokaler Stand vom 12.12.2026. Auf Webkarte und EFB im Audiomenü stehen Ein, 10 Min. Ruhe und Aus zur Verfügung, sobald das Standardprofil am Tracker vorliegt. Ein bedeutet aktuell nur auf Ansprache. Aus bleibt für die gewählte Figur beim Missionswechsel erhalten. Bei einem Profilwechsel beginnt die neue Figur im Modus Ein. Ein Neustart erhält Aus und die Restzeit von Ruhe. Die Abwahl unter Einstellungen → Meine Flugbegleiter entfernt nach Übertragung das Standardprofil aus der lokalen Tracker-Auswahl. Auswahl anderer Profile erfolgt weiterhin im Editor. Die anderen Optionen im folgenden Fahrplan sind noch offen.

Ein Sprecher pro Sitzung. Tracker entscheidet über aktive Sitzung und verfügbare Aktionen. Jede Mission hat Vorrang, auch reine Fracht. Freiflug beginnt bei gültigem geladenem Simulatorzustand ohne Mission, auch am Stellplatz vor Bewegung. Keine Szene, Beladung, Gewichtsänderung, Boarding, Bewertung oder Missionssimulation. Gespräch am Parkplatz nach Landung möglich. Menü, Verbindungsabbruch, Wiederaufnahme, Missionswechsel und Charakterwechsel gesondert testen. Alte Antworten niemals in neuer Sitzung abspielen.

Bestehende Sprechtaste, Erkennung, Gespräch, Audio, Textfrage, Umgebungswissen und geeignete Aufgaben schrittweise anbinden. Webkarte und EFB zeigen denselben Tracker-Zustand und erlauben Reaktivierung. Aktiv, nur auf Ansprache, zeitlich begrenzte Ruhe, für diesen Flug aus, Begleiter wechseln. Dauerhafter Standard in Einstellungen. Aus stoppt auch offene Ausgaben und neue persönliche Einträge. Sprachsteuerung für Ruhe und Wiederaufnahme, solange Intercom aktiv ist.

## C4 und C5 – Erinnerung und Eigeninitiative

Stand 12.12.2026. Der [Sprachdialog](../ga-tracker-client/tracker-companion-memory-dialog.js) ist mit dem [lokalen Speicherkern](../ga-tracker-client/tracker-companion-memory.js) verbunden. Der Tracker verwendet standardmäßig Arbeitsspeicher. Bei PC-Ausgabe kann der Pilot eine Notiz mit „Merk dir …“ anlegen, unter dem vorgelesenen Thema abfragen und mit „Vergiss …“ löschen. Explizite Notizen ändern sich erst nach bestätigter Rückfrage. Ein Sitzungsende löscht diese Notizen, auch bei Missionsbeginn, Wechsel, Pause oder Stummschalten. Dauerhafte Einträge setzen eine separate Freigabe im Profil voraus. [Befunde](Flight%20Companions%20Pruefung.md).

Der [automatische Kontext](../ga-tracker-client/tracker-companion-context.js) ist pro Figur separat einschaltbar. Alle Gedächtnisschalter sind bei neuen, alten, kopierten und importierten Profilen zunächst aus. Die Auswahl wird beim Speichern im eigenen Profil behalten. Flugvorlieben betreffen Tageszeit, Landschaft, Grasplätze und Morgennebel. Persönliche Vorlieben sind auf Kaffee, Tee, Wandern und Fotografie begrenzt. „Gemeinsame Freiflüge merken“ speichert die gerundete Distanz des letzten vollständig gemeinsam abgeschlossenen Freiflugs. Ortsdaten haben eine getrennte Freigabe. Gelegentliche Bezüge im Gespräch geben höchstens einen passenden automatischen Fakt an das Antwortmodell, frühestens nach einer Minute und danach höchstens alle fünf Minuten. Für Ortsanlässe gelten die Regeln aus C5.

### Datei ansehen und ändern

Unter „Meine Flugbegleiter“ die Figur wählen und die Dateispeicherung im Abschnitt „Gedächtnis“ einschalten und speichern. Der Editor zeigt den Dateinamen oder bei fehlender Browser-Kryptografie das Präfix. Standardordner unter Windows ist `Dokumente/VFR Multitool/Tracker/companion-memory`. Ein abweichender Tracker-Datenordner gilt auch hier. Klartext, eventuell mit OneDrive synchronisiert. Die Datei entsteht erst mit dem ersten dauerhaften Eintrag. Neue Profile, Kopien und Importe starten ohne Freigabe.

- „Merk dir für künftige Flüge, mein Lieblingsgetränk ist Tee.“ Erst nach bestätigter Rückfrage dauerhaft. „Merk dir …“ ohne Zeitangabe gilt nur für die Sitzung. Freigegebene automatische Kategorien werden bei eingeschalteter Datei direkt dauerhaft übernommen. Die letzte gemeinsam geflogene Distanz ersetzt den vorherigen Eintrag.
- Tracker schließen, die JSON-Datei als UTF-8 öffnen. In der Liste `facts` den passenden Eintrag anhand von `key` finden. Nur `text` ändern, maximal 320 Zeichen in einer Zeile. Anführungszeichen innerhalb des Textes müssen in JSON maskiert werden. `owner`, `schema`, `key`, `source` und `at` erhalten. Maximal 64 Fakten. Für Fakten und Orte zusammen gelten 128 KiB, für abgeschlossene Ausflüge zusätzlich 128 KiB.
- Freie Änderungen außerhalb der fest definierten Aussagen gelten als manuelle Notiz. Abruf über „Was weißt du über mein Lieblingsgetränk?“ mit dem jeweiligen Schlüssel. Nur bekannte automatische Aussagen können beim gelegentlichen Aufgreifen im normalen Gespräch an das Modell gehen. Beim Vorlesen erhält der Sprachdienst den ausgewählten Text.
- „Vergiss mein Lieblingsgetränk“ und Bestätigung entfernen das Thema aus Sitzung und aktiver Datei. Für einen vollständigen Neustart mit leerem Gedächtnis die Datei bei geschlossenem Tracker löschen. Abschalten sperrt den Dateizugriff. Das Löschen des Web-Profils lässt die Datei auf dem Tracker-PC bestehen. Eine gleichnamige neue Figur hat eine andere ID. Vor dem Löschen des Profils den Dateinamen beachten.
- Fehlerhaftes JSON blockiert den Zugriff auf die Datei bis zur Korrektur. Keine parallele Bearbeitung mit laufendem Tracker. Eine Prüfung direkt vor dem Ersetzen reduziert Konflikte, kann externe Schreibzugriffe aber nicht sperren.


PC-Sprachtest mit eingeschalteten persönlichen Vorlieben. „Ich trinke gerne Tee.“ Danach „Was hast du dir automatisch gemerkt?“ nennt die Themen. „Was weißt du über mein Getränk?“ liest den Eintrag vor. „Vergiss mein Getränk“ und die Bestätigung löschen ihn. Bei gleichem Themenschlüssel haben explizite Notizen Vorrang. Pro Thema bleibt nur ein Wert. Keine freie Auswertung beliebiger Inhalte.

Pro Pilot und stabiler Charakter-ID getrennt. Kurzzeitdialog, aktuelle Aufgaben und Flugnotizen verfallen. Langfristig bleiben bestätigte Erinnerungen, gemeinsame Flugabschnitte, besuchte Plätze, Flugzeug, Erlebnisse, offene Themen und Wünsche. Nur gemeinsam erlebte Daten zählen. Flugpausen aus realen Zeitstempeln ableiten. Erfahrung darf sich entwickeln, die Grundfigur bleibt editierbar. Kein Punktesystem.

Gespräche wahlweise flugbezogen, persönlich oder vertraut, respektvoll und anständig. Persönliche Themen vom Nutzer ausgehen lassen. Gesprächserlaubnis und dauerhafte Speicherung separat steuern. Automatisches Merken separat abschaltbar, für den Einstieg aus. Anzeigen, korrigieren, festhalten, vergessen, zurücksetzen. Keine dauerhaften Rohtranskripte im Gedächtnis. Lokale Tracker-Ablage, nur relevante Auszüge an den Modellanbieter. Profilsync getrennt prüfen. Keine privaten Gesprächsinhalte in Logs, Flugideen oder Relay übernehmen.

Tracker wählt seltene geeignete Momente für spontane Beiträge nach Flugphase, Funk, Auslastung, Ruhezeit, letzter Äußerung und Wiederholungen. Schweigen ist Normalfall. Keine periodischen Modellaufrufe ohne Anlass.

### Hilfe auf Nachfrage

Stand 12.12.2026. Die [lokale Hilfe](../ga-tracker-client/tracker-companion-help.js) ist an „Kennt das VFR Multitool und erklärt Funktionen“ gebunden. Maren hat den Schalter ab Werk an. Geeignete Fragen sind „Maren, wo trage ich mein Pilotengewicht ein?“, „Was macht die Kette auf der EFB-Karte?“ oder „Wie wechsle ich den Flugbegleiter?“. Unterstützt sind auch Anlegen, Ruhe, dauerhafte Deaktivierung, Gedächtnis, Speicherdatei und Hilfeschalter. Die Figur erklärt die Bedienung, führt selbst keine Aktion aus und kennt den aktuellen Zustand der Schalter nicht.

Die erste Fassung spricht geprüfte deutsche Kurztexte mit der gewählten Stimme. Sie nutzt weder zusätzliche Textmodellaufrufe noch Erinnerungen. Der normale Gesprächsprompt erhält keinen Hilfekatalog. Die Erkennung deckt ausgewählte Formulierungen ab. Eine freie Wissenssuche und spontane Beiträge bleiben offen.

### C5 – Spontane Beiträge im Freiflug

Stand 12.12.2026. Der [Entscheider](../ga-tracker-client/tracker-companion-initiative.js) ist mit dem Ausguck und der PC-Sprachausgabe verbunden. Die bisherige stille Reiseflugvorschau bleibt für isolierte Tests verfügbar. Der reguläre Tracker braucht ein konkretes Kartenobjekt. Der erste Schwellenwert von 65 Punkten ist ein Versuchsparameter.

- Mindestens zwei Minuten stabil bei mindestens 1500 Fuß über Grund, mindestens 30 Knoten, maximal 10 Grad Querneigung und maximal 250 Fuß pro Minute Steigen oder Sinken. Frühestens drei Minuten nach dem Gespräch. Mindestabstand und Versuche pro rollender Stunde richten sich nach dem Profil (Tabelle unten). Je Kategorie eine Entscheidung pro Sitzung. Die Chance entspricht dem Reglerwert geteilt durch zehn. Eigeninitiative null deaktiviert den Ausguck.
- Die PC-Ausgabe braucht eine aktuelle Desktop-Meldung. Die Funk-Pause umfasst die eingerichteten Quellen. Anderer externer Funk ist nicht beobachtbar. Eine neue Aufnahme, Warnung oder andere Ausgabe, fehlende Aktivitätsdaten, Wechsel des führenden POI, Mission, Pause oder Profilwechsel sperren oder unterbrechen den spontanen Beitrag. Die Freigabe läuft nach 20 Sekunden aus.
- Der Modellkontext enthält die Persona, die Kategorie und gegebenenfalls den persönlichen Interessenbezug. Keine Übernahme von Kartennamen, Objektkennungen, Koordinaten oder Werkzeugen in den spontanen Beitrag. Bei freigegebenem Ortsgedächtnis und kontextuellem Abruf kann eine belegte gemeinsame Erfahrung hinzukommen. Text- und Sprachgenerierung können Kosten verursachen. Die Diagnose COMPANION_POI protokolliert nur Ergebnis oder Entscheidungsgrund.

### C5 – Gesprächsanschluss und Abbruch

Am PC berücksichtigt die [Freiflug-Runtime](../ga-tracker-client/tracker-companion-runtime.js) für die nächste Aufnahme eine einzelne, vollständig abgespielte Schlussfrage. Der [Fragekontext](../ga-tracker-client/tracker-companion-followup.js) gilt höchstens 60 Sekunden in derselben Sitzung. Die nächste Aufnahme verbraucht ihn auch bei Fehlschlag. Keine Frage aus Hilfetext, Notiz, Bestätigung oder dem bereits kontextbezogenen Folgebeitrag. Bei einem erkannten Themenwechsel entfällt der Bezug. Für die Textantwort erhält der KI-Dienst die passende Frage als Gesprächsdaten. Die Antwort bleibt auf PC-Audio beschränkt.

Bei ausdrücklich freigegebener Kategorie können kurze Antworten zu bevorzugter Flugzeit oder Getränk den bestehenden Ja/Nein-Prüfer nutzen. Dazu müssen Frage und Antwort einem der eng begrenzten Paare entsprechen. Die Prüfung erhält dann auch die Frage. Es gelten weiterhin das bestehende Limit und die Dateifreigabe. Kein Fragewortlaut in der Erinnerungsdatei.

Der [Inhaltsbaustein](../ga-tracker-client/tracker-companion-content.js) verarbeitet höchstens 160 Zeichen, kann schweigen und lässt höchstens eine erfolgreich abgespielte spontane Frage pro Sitzung zu. Erst die Wiedergabequittung öffnet den kurzen Fragekontext. Die bisherige Variante mit Flugzeitvorlieben bleibt ein Offline-Versuch.

### Freiflug ohne geöffnete Web-App (lokal eingebunden, 12.12.2026)

Nach einmaliger Auswahl reichen Sim und Tracker. Bei gültiger Flugsitzung ist die aktivierte Figur schon am Stellplatz an Bord, unabhängig von Route, Flugplan, Flugaufzeichnung und App-Verbindung. Der Desktop-Tracker speichert die übertragene Auswahl pro Pilot samt Revision und Ausschaltzustand lokal in einer eigenen Klartextdatei. Die normale Anmeldung, konfigurierte Sprachzugänge und die PAX-Audiofreigabe bleiben erforderlich. Veraltete App-Stände dürfen eine spätere Deaktivierung nicht aufheben. Bei unklarer Pilotenzuordnung bleibt die Begleitung aus. Eine Mission unterbricht die Sitzung, nach ihrer Rückgabe beginnt bei weiterhin aktiver Auswahl eine neue Freiflug-Sitzung ohne alte Gesprächsreste.

Erster Abnahmetest mit geschlossener Web-App nach Tracker-Neustart. Am Boden ansprechen, ohne Route starten, länger als 90 Sekunden verbunden bleiben, Mission übernehmen und verlassen, Companion ausschalten und erneut starten. Auch mit veraltetem Browserstand und gewechseltem Pilotenkonto testen.

### C5 – Ortsanlässe und gemeinsames Flugbuch (Vorschlag, 12.12.2026)

Der [Ausguck](../ga-tracker-client/tracker-companion-lookout.js) ist lokal am Desktop-Intercom angebunden. Er beginnt bei aktiver Freiflugsitzung mit Eigeninitiative über null in der Luft ab 15 Knoten über Grund. Er nutzt eine eigene Instanz des vorhandenen OpenFreeMap-Umgebungsspeichers, unabhängig von Route und geöffneter Web-App. Bei Mission, Pause, Abschalten, Profilwechsel oder Landung verwirft er den Verlauf und bricht die Abrufe ab. Kartenanfragen enthalten Kachelkoordinaten, aus denen sich die ungefähre Umgebung ableiten lässt.

Alle zwei Sekunden werden bis zu 96 Kandidaten nach relativer Nähe berücksichtigt. Die Themen umfassen Burgen, Ruinen, Gotteshäuser, Türme, Flugplätze, Seen, Flüsse und Gipfel. Interessen passen über normalisierte Themenbegriffe. Ein Eindrehen auf das Objekt erhält einen kleineren Bonus als eine anhaltende Kurve darum. Das Diagnoseprotokoll COMPANION_LOOKOUT nennt höchstens alle 30 Sekunden je laufendem Ausguck Kategorie, Punktestand, Manöverwert und Teilabdeckung. Es enthält keine Ortsnamen, Koordinaten oder Profilinhalte.

Der [lokale Bewertungsversuch](../ga-tracker-client/tracker-companion-relevance.js) startet je Objekt bei null. Pro Sekunde steigt der Wert um maximal einen Basispunkt bei unmittelbarer Nähe, linear abnehmend bis zum Radius. Ein passendes Interesse verdoppelt die Rate einmalig. Objektbezogene Manöver können sie zusätzlich bis zum Doppelten erhöhen. Außerhalb sinkt der Wert um fünf Punkte pro Sekunde. Alle Faktoren sind Versuchsparameter.

Stand 13.12.2026. Eine eindeutige Pilotenerwähnung ändert den Interessenwert nicht. Sie markiert das konkrete Objekt für die laufende Begegnung als besprochen. Bei kontinuierlicher Beobachtung endet die Markierung nach 20 Sekunden außerhalb des Radius. Der Ausguck überspringt markierte Objekte und bereits entschiedene Kategorien bei der Auswahl. Ein laufender Beitrag behält seine Objektbindung. Die dreiminütige Gesprächspause gilt für alle Orte. Nach einem abgelehnten oder blockierten Anlass gilt vor der nächsten POI-Entscheidung eine Pause von 30 Sekunden.

Die Pilotenzuordnung verwendet einen eindeutigen Namen oder eine eindeutige Kategorie mit Ortsbezug aus der bestehenden Landschaftserkennung. Bei Richtungsangaben zählt der Kurs beim Aufnahmebeginn. Eine unvollständige Kandidatenliste reicht für eine reine Kategoriezuordnung nicht aus. Beim Eingang des Transkripts muss dasselbe Objekt noch in derselben Sitzung vorhanden sein.

Der ruhige Reiseflug öffnet ein Zeitfenster. Ohne passenden Anlass bleibt es frei. Bei aktivem Freiflug-Companion den Umgebungsspeicher um die tatsächliche Position aktualisieren. Mit und ohne Route dieselben geladenen Objekte nach Annäherung, Flugweg über Grund und voraussichtlichem Vorbeiflug bewerten. Eine aktive Route kann bei bevorstehenden Kurven die Vorschau verbessern. Interesse, gemeinsame Begegnungen, Auffälligkeit und kürzlich besprochene Themen lokal gewichten. Zusammengehörige Flussabschnitte als einen Anlass behandeln. Vor Erzeugung und Ausgabe Position, Zeitfenster, Sitzung, Profil, Freiflug und Gesprächsvorrang prüfen.

### C5 – Ortsbezug und [gemeinsame Orte](../ga-tracker-client/tracker-companion-places.js) vom 13.12.2026

Nach einer vollständig abgespielten Aussage oder Frage zu einem POI kann die nächste passende Rückfrage innerhalb von 60 Sekunden denselben Punkt verwenden. Der Bezug gilt nur am PC in derselben Sitzung bei weiterhin vorhandenem Objekt. Ein Themenwechsel verbraucht den Bezug. Ortsnamen und Zusatzwissen werden durch den Bezug allein nicht bekannt. Diese Funktion braucht keine Dateispeicherung.

In den Einstellungen unter Meine Flugbegleiter → Profile verwalten → Gedächtnis ist „Orte und Landungen mit Datum merken“ separat freizugeben. PC-Audio und Eigeninitiative ab 1 sind für den Ausguck erforderlich. Ohne Datei bleiben gemeinsame Orte in der Sitzung. Die Freigabe für gelegentliches Aufgreifen erlaubt passende Erinnerungen auch von sich aus. Eine direkte Frage nach einer früheren Landung ist ohne diesen Zusatzschalter möglich. An das Modell gehen bei einem Treffer Häufigkeit und UTC-Datum. Fehlende Einträge lassen die Vorgeschichte offen.

Pro vollständig gemeinsam beendetem Freiflug zählt jeder feste, benannte Kartenpunkt einmal. Für einen Vorbeiflug gelten vorläufig höchstens 1200 m und mindestens 15 Relevanzpunkte. Eine Landung erfordert den Übergang auf eine kartierte Piste, genau einen Flugplatz innerhalb von 2500 m mit höchstens 1500 m Abstand und einen bestätigten Flugabschluss. Das Datum stammt vom Bodenkontakt. Wiederabheben verwirft den Landungsbeleg. Bei unvollständiger Abdeckung bleibt eine Zuordnung offen. Für Flüsse und Seen fehlen stabile Identitäten.

In der bestehenden Profildatei ist die optionale Liste „places“ separat von „facts“ gespeichert. Pro Sitzung werden bis zu 64 verschiedene Punkte je Flug vorgemerkt, zusätzlich der Landeplatz. Gespeichert bleiben maximal 128 Orte mit Name, Kategorie, gehashter Kennung, Zahl der Flüge und Landungen sowie Zeitstempeln in Millisekunden. Bei geschlossenem Tracker lässt sich ein vollständiger Ortseintrag entfernen oder die Liste auf [] leeren. Die Anzeige im Feld „name“ ist kein Modelltext. Die Ortsfreigabe abzuwählen erhält bestehende Dateien.

Dem Modell nach dem Persona-Kern nur einen Anlass mit dem belegten Wissensstand der Figur und einer Gesprächsabsicht geben. Objektkennung für Rückfragen lokal halten. Nach bestätigter Wiedergabe auch bei Aussagen kurzzeitig auf das Objekt Bezug nehmen können. Recherche erst auf Wunsch und bei eindeutiger Zuordnung. Zuerst ohne Sprache oder Modellkosten an simulierten Flugverläufen prüfen.

## C6 bis C8 – Vom Gespräch zur Flugidee

Wunsch, Planung und Übernahme sind getrennt. Ein beiläufig erwähntes Ziel löst keine Planung aus. Direkter Planungsauftrag oder bestätigter Vorschlag erlaubt eine Planung. Fehlende Angaben gezielt klären. Der Tracker prüft Aktion, Profil, Sitzung und Doppelanfragen. Modell liefert Absicht und persönliche Motivation. Flugplatz- und POI-Suche, Strecken und Zeiten stammen aus geprüften Daten. Keine automatische Änderung der aktiven Route.

Geplante Werkzeuge für Merken, Vergessen, Rückblick, Hilfe, Ortsabfragen, Reisewünsche, Planen, Ändern und Auflisten. Erst nach Prüfung des bestehenden Aktionsformats festlegen. Pro Idee stabile ID, Version, Begleiter, Anlass, Start, Ziel, Zwischenpunkte, Wünsche, Route, Distanz, geschätzte Zeit und persönliches Briefing. Nur freigegebene reiserelevante Inhalte übernehmen. Aktuelles Wetter beim Öffnen neu laden. Bei fehlenden Daten Entwurf offenlassen.

Eigene Kategorie „Gemeinsame Flugideen“ im Hauptmenü nach Vorbild der Folgeaufträge. Briefing ansehen, später, bearbeiten, verwerfen, bewusst als Freiflug übernehmen. Kein Writer/Composer, Missionsvertrag, Manifest oder Missionsfortschritt. Zielflug, Rundflug, Hin und zurück, Themenflug, Überraschung, Erkundung und Erinnerungsflug. Umplanen und Ausweichen bleiben frei.

## C9 bis C14 – Aktueller Fahrplan

- C9 trennt Gespräch, Planungsfreigabe und Speicherung im Companion. Direkte Leseanfragen sollen bei eindeutigen Parametern ohne Bestätigungsrunde auskommen. Neue Abfragen etwa für Platzfrequenzen benötigen eine geprüfte Quelle und eine eigene Anbindung. Der Missionsdialog bleibt eigenständig.
- C10 ergänzt einen kurzen Themenbezug für natürliche Folgefragen. Daraus entstehen keine Aktionsrechte.
- C11 vertieft den Ausflugsdialog. Schon bei der ersten Rückfrage kann der Pilot den Anlass ersetzen. Ein Gegenvorschlag zum Baden am See verwirft den zuvor vorgeschlagenen Kaffee. Die Korrektur allein gibt keine Speicherung frei.
- C12 entwickelt aus dem angenommenen Anlass ein persönliches Briefing. Eine kleine Aktivität am Boden genügt. Sie bleibt freiwillig.
- C13 erlaubt dem Hintergrundrechercheur bei einem passenden Treffer sofort ein Frageereignis, ohne zusätzlichen Timer. Flugsituation und laufendes Gespräch behalten Vorrang. Vor der Ausgabe Profil, Ausflug und aktuellen Anlass erneut abgleichen. Ein veralteter Treffer entfällt. Erst die Zustimmung ergänzt die Geschichte.
- C14 führt die Geschichte während des Flugs fort. Geplante Aktivitäten und tatsächlich bestätigte Erlebnisse bleiben getrennt.

## Weitere Ideen zu Erlebnissen und Reiseprojekten

Gemeinsames Flugbuch mit optionalem persönlichem Rückblick. Besuche, Überflüge und Landungen unterscheiden. Bei Umleitung bleibt das Vorhaben offen. Mehrteilige Reisen können über mehrere Freiflüge fortgesetzt werden. Fortschritt aus tatsächlichen gemeinsamen Flugdaten ableiten. Auch zufällige Besuche berücksichtigen, sofern belegbar.

## Reihenfolge der Freigaben

1. Ist-Stand, lokale Regressionstests und Modellgrenzen dokumentieren.
2. Isolierte Profile, Sitzung und Testfälle ohne produktive Anbindung. Danach erster durchgehender Test mit Maren am Stellplatz.
3. Umschaltung und Ausschalten in allen Oberflächen vor dauerhaftem Gedächtnis prüfen.
4. Explizites Merken vor automatischer Auswahl, reaktive Hilfe vor spontanen Beiträgen.
5. Planung zunächst als lokaler Entwurf. Hauptmenü und Übernahme erst nach Prüfung gegen bestehende Freiflugplanung und Folgeaufträge.
6. Übergreifende Eingriffe in Missionsverträge oder zentrale Verarbeitung separat abstimmen. Builds und Releases nur nach ausdrücklicher Freigabe.

### 13.12.2026 – Vorschlag für belegbare Landungserinnerungen

1. Nur für den Freiflug diagnostisch jeden Kontakt mit Zeit, frischer Aufsetzposition, Normalgeschwindigkeit und Quellenangabe erfassen. Vorherigen Wert beim Anflug vergleichen, Positionssprung, veraltete Daten oder fehlenden Simulatorwert als unklar behandeln. Ersten und letzten Kontakt getrennt halten. Erneuten Start, kurzes Abheben und Touch-and-go anhand des Verlaufs prüfen.
2. Beim passenden Flugplatz die Simulatorbahn bestimmen. Aufsetzpunkt und Bahnmittelpunkt in lokale Ost-/Nordmeter projizieren. Querabstand zur Achse sowie Längsposition innerhalb der Piste prüfen. Die Seite an der tatsächlichen Bewegungsrichtung ausrichten. Bei Parallelen, Kreuzungen oder ungesicherter Geometrie keine Seitenbewertung. Betrag in Metern und als Anteil der halben Breite für Vergleichstests halten. Für eine Schwellenentfernung die versetzte Schwelle berücksichtigen.
3. Im Feld beide Richtungen derselben Bahn, schmale und breite Pisten, Add-ons, außermittige Landungen, mehrfachen Kontakt und Touch-and-go prüfen. Vorher keine Qualitätsgrenzwerte festschreiben. Landungsgefühl und Spurtreue getrennt behandeln. Ohne Beleg nur an den gemeinsamen Besuch erinnern. Nach bestätigter Landung und Freigabe höchstens die belegten Merkmale übernehmen, keine genaue Position in der Companion-Datei.
4. Prompts für beiläufige Reaktion und gezielte Rückfrage trennen. Bei offener Frage ausdrücklich höchstens eine abschließende Frage zulassen. Einen konkreten Landungsverlauf nur aus belegten Merkmalen formulieren. Die Erinnerung ohne Details auf Wiedererkennen und heutige Reaktion begrenzen. Gegenproben mit identischem Ort und variierter Beleglage durchführen.

### 13.12.2026 – Freiflug und Web-Flugbuch, lokale Messphase

- Der Freiflugrekorder beobachtet nach bestätigter Flugphase die Quelltelemetrie vor der 500-ms-Drosselung. Zusatzfeld `landingAnalysis` v1 enthält die Anzahl beobachteter Luft-Boden-Wechsel, den letzten und bei mehreren den ersten Kontakt. Keine Klassifizierung als Sprung oder Touch-and-go. Der alte Missionsrekorder bleibt unverändert.
- Pro Kontakt Zeit, bei frischer plausibler Simulatorposition Quelle und gegebenenfalls geänderte Normalgeschwindigkeit, bei eindeutiger Bahn ICAO, Breite, Länge, signierter Querabstand (positiv rechts) und Strecke ab physischem Bahnanfang. Keine zusätzlichen Rohkoordinaten im Flugbuch. Der Web-Dialog zeigt den Betrag der Rate. Keine Noten oder Übernahme ins Charaktergedächtnis.
- Der Freiflug-Checkpoint enthält den letzten gesicherten Stand der Kontaktmessung. Bei einem Absturz können Änderungen seit der letzten Sicherung fehlen. Offene Abfragen und unvollständige Messvorgänge werden nach Neustart nicht fortgesetzt. Nach Abschluss eintreffende Bahnantworten werden nicht nachgetragen. Der erste und letzte Kontakt können zu verschiedenen Plätzen gehören.
- Feldtest mit MSFS noch offen. Standard- und Add-on-Platz in beiden Richtungen, links und rechts der Achse, versetzte Schwelle, Kreuzung, schnelle Kontaktfolge, Touch-and-go, Freiflug ohne Route. Vor Freigabe Feldreihenfolge, Winkelbezug, SimVar-Aktualisierung, Abweichung zur sichtbaren Markierung und mögliche Unterschiede je Flugzeug prüfen.

### 13.12.2026 – Feldtest auswerten

Nach dem Test mit einem entsprechend aktualisierten Tracker die lokale ga-tracker-debug.txt vor der Logrotation auswerten.

```sh
node tools/landing-report.cjs "/Pfad/zur/ga-tracker-debug.txt"
```

- Eine Zeile je beobachtetem Kontakt. UTC und laufende Kontaktnummer zum Abgleich mit dem Testflug verwenden. AbstandMs ist die Lücke zum letzten Luftsample, PositionMs und RateMs sind die Verzögerungen ab Bodenkontakt. DistanzM misst den Abstand zwischen gemeldetem Aufsetzpunkt und erster Bodenposition.
- QuerM ist rechts positiv und links negativ in Bewegungsrichtung. AbAnfangM bezieht sich auf den physischen Bahnanfang. Bei matched mit der sichtbaren Markierung vergleichen. Bei outside, direction oder overlap fehlt die eindeutige geometrische Zuordnung. Fehlende Werte bleiben offen. Unchanged bedeutet unveränderte SimVar, nicht Null.
- Dieselbe Piste in beiden Richtungen mittig und seitlich versetzt testen. Eine versetzte Schwelle, schnellen Mehrfachkontakt, Touch-and-go mit späterer Landung an einem zweiten Platz und mindestens einen Add-on-Platz einbeziehen. Jeweils sichtbare Lage, Flugbuch und Bericht abgleichen.
- Nur die Kontaktzeit gelangt zusätzlich zum Companion. Die Ortsfreigabe gilt weiterhin pro Profil. Das Kartenereignis muss zum letzten Kontakt passen (vorläufig ±1 s). Die bisherigen Kartenbedingungen gelten weiter. Keine Weitergabe der Messwerte an das Modell und keine Benotung.

### 13.12.2026 – Gesprächigkeit und Auswahl des Anlasses

Unter Meine Flugbegleiter → Profile verwalten → Verhalten regelt „Gesprächigkeit · Eigeninitiative“ die Häufigkeit spontaner Beiträge. Der separate Antwortstil bestimmt die sprachliche Zurückhaltung. Die vorhandenen Felder initiative und talkativeness bleiben erhalten. Nur neue Maren-Vorlagen starten bei beiden Werten mit 9. Gespeicherte Profile werden nicht migriert.

| Stufe | Chance je geeignetem Anlass | Mindestabstand | Versuche pro rollender Stunde |
| --- | --- | --- | --- |
| 0 | aus, direkte Antworten bleiben aktiv | – | 0 |
| 1–3 | 10–30 % | 60 min | 1 |
| 4–7 | 40–70 % | 18 / 16 / 14 / 12 min | 2 |
| 8 | 80 % | 10 min | 3 |
| 9 | 90 % | 7 min | 5 |
| 10 | 100 % | 5 min | 6 |

Die Grenzwerte sind erste Abstimmungswerte. Ein abgebrochener Versuch zählt mit. Keine erzwungenen Beiträge, keine erneute Verlosung desselben Themas. Auch Stufe 10 setzt einen tatsächlichen Anlass und alle bisherigen Flug-, Funk- und Audiobedingungen voraus. Häufigere Versuche können mehr KI- und Sprachaufrufe verursachen.

Bei identischen Relevanzwerten ab 65 bevorzugt der Ausguck mit beiden Freigaben eine gemeinsame Landung vor einem anderen gemeinsamen Besuch. Danach entscheiden Manöverbezug und Interesse. Für die Auswahl werden höchstens 30 Sekunden lang lokale Prioritäten pro Sitzung zwischengespeichert. Die Gesprächsdaten werden für den gewählten Ort frisch geprüft.

### 13.12.2026 – C6 bis C8, erster durchgängiger Zielflug

- Auf dem PC kann der Pilot eine direkte Freiflugidee mit Start, Ziel und optionalem Anlass anfordern. Bei explizitem Bezug auf die letzte Frage zählt nur die tatsächlich abgespielte Frage derselben Sitzung innerhalb einer Minute. Das nächste Gespräch verbraucht diesen Bezug. Kein Transkriptarchiv. Keine Planung beim bloßen Erwähnen eines Ortes.
- [Dialog](../ga-tracker-client/tracker-companion-ideas.js) prüft nur passende Anfragen parallel auf eine eindeutige Absicht und einen strukturierten Entwurf. Die Absichtsprüfung bekommt nur den aktuellen Auftrag. Plätze und Anlass müssen in den zugelassenen Gesprächsausschnitten vorkommen. Eine fehlende Angabe kann im nächsten Zug ergänzt werden. Die Vorschau wird am PC vorgelesen. Erst danach gilt ein eindeutiges Ja innerhalb von 30 Sekunden. Missions- und Profilwechsel, fehlgeschlagene Vorschau oder Themenwechsel verwerfen die offene Bestätigung.
- Bestätigte Reiseideen sind getrennt von persönlichen Gedächtnisnotizen. Maximal zwölf je Pilot und Profil in companion-ideas im lokalen Tracker-Datenordner, auch ohne Datei-Gedächtnis. Ordner und Klartextspeicherung bleiben lokal, bestätigte Daten werden für das Hauptmenü über den bestehenden Relay-Weg übertragen. Die Datei enthält Version, Eigentümerhash und je Idee ID, Zeit, Start, Ziel und Anlass. Verwerfen entfernt sie aus der Liste. Bei Nutzung mehrerer Geräte werden die Vorschläge des verbundenen Trackers angezeigt.
- [Hauptmenü](../pax-companion-ideas.js) fragt bei passendem aktivem Standardprofil und verbundenem Tracker die Liste ab. Bei unverändertem Stand reicht ein Hash. Die Anzeige kann bis zu 30 Sekunden verzögert sein. Start und Ziel lassen sich für die Übernahme bearbeiten. Namens- und Ortsangaben werden nur bei eindeutigen exakten Katalogtreffern übernommen. Sonst Kennung eingeben. 100 kt über Grund sind eine editierbare Rechenannahme für die Direktstrecke. Die Prüfung verändert keine Route.
- Erst nach Bestätigung im Hauptmenü und erneuter Prüfung der Liste öffnet der bestehende Direct-To-Weg die Karte mit persönlichem Kurzbriefing und üblichem Wetterabruf. Bei laufender Mission oder angefangener Direct-To-Auswahl keine Übernahme. Die Idee bleibt bis zum Verwerfen verfügbar. Änderungen im Formular gelten für diese Übernahme. Keine Writer-/Composer-Mission, keine neue Pax-Verladung.
- Noch offen sind Zwischenziele, Rundflüge und automatische POI-Routen. Der erste Stand prüft die Benutzeroberfläche, simulierte Sprachanfragen, lokale Dateien und Relay-Bausteine. Feldtest mit echtem Tracker, Cloud-Verbindung, Katalog und Spracherkennung steht aus.

### Gemeinsamer Ausflug aus dem Gespräch (13.12.2026)

- Die direkte Anforderung bleibt möglich. Daneben prüft der [Dialog](../ga-tracker-client/tracker-companion-ideas.js) im PC-Intercom beiläufige Reisewünsche. Bei Zustimmung auf einen gerade gehörten Reisewunsch sehen beide parallelen Modellprüfungen auch diesen Beitrag. Der Bezug gilt nur für die nächste Äußerung innerhalb von 60 Sekunden. Private Notizen und Ortsrückblicke dienen dafür nicht als Quelle. Eindeutige Gedächtnisaufträge bleiben beim Notizdialog.
- Die Begleitung kann selbst einen Wunsch äußern. Bei spontanen Kartenanlässen sind Bodensee, Titisee, Schluchsee und Mummelsee als Namen freigegeben. Die vorhandene Relevanz- und Sprechlogik bleibt zuständig. Keine festen Beispielsätze im Modellprompt.
- Die [Platzsuche](../ga-tracker-client/tracker-companion-destinations.js) lädt airports.json und cities.json beim ersten Entwurf lokal. Sie prüft Kennungen und Namen, eindeutige Orte und elf hinterlegte geografische Bezugspunkte. Für Umkreisvorschläge gelten 40 km, ohne als privat oder PPR markierte Plätze. Es gilt die aktive Platztypenauswahl aus gaAirportTypes.getSelected(). Sie ist im aktuellen Stand global im Browser gespeichert. Auch UL-Plätze sind bei gesetztem Häkchen möglich. Im Umkreis entscheidet die Entfernung, die Flugzeugklasse hat keinen Einfluss. Keine Prüfung von Bahnlänge, Oberfläche oder Flugleistung.
- Als möglicher Start gilt die letzte langsame Bodenposition der Sitzung bis 25 kt, höchstens 2,2 km vom Platz mit mindestens 700 m Abstand zum zweitbesten Treffer. Bei fehlender Zuordnung fragt die Begleitung nach. Slew und Sitzungsende löschen den Bezug.
- Zustimmung zu einer Idee startet die Klärung. Nach einer Startkorrektur bleibt der Anlass erhalten, beim Zielwechsel entfällt der alte Anlass. Eine Änderung erfordert eine neue vorgelesene Vorschau. Erst eindeutige Bestätigung binnen 30 Sekunden nach vollständiger Wiedergabe speichert den Vorschlag. Das Hauptmenü prüft die Platzauswahl vor Übernahme erneut. Das Kurzbriefing enthält ggf. einen wörtlichen Gesprächsausschnitt oder die aufgelöste Region. Es gibt keinen Kalendereintrag und keine automatische Routenänderung im laufenden Flug.

### Laufender gemeinsamer Ausflug im Intercom

- Die [App](../pax-companion-ideas.js) übergibt die ID des bestätigten Vorschlags und die tatsächlich übernommenen Kennungen erst nach erfolgreichem Direct-To. Vorschau und gespeicherter Vorschlag allein ändern den Flugkontext nicht. Bei fehlender Bestätigung des Trackers bleibt die Route nutzbar und die App meldet die fehlende Übergabe.
- Das [Intercom](../ga-tracker-client/tracker-companion-intercom.js) prüft Pilot, Profil, Revision, Freiflug und Vorschlag. Der Anlass stammt aus der lokalen Liste und entfällt bei geändertem Ziel. Die Zuordnung bleibt flüchtig. Solange noch keine gültige Simulatortelemetrie vorliegt, erneuert die App die Zuordnung alle 30 Sekunden. Nach 120 Sekunden ohne Erneuerung verfällt eine noch ungebundene Planung. Ab der ersten gültigen Telemetrie gehört der Ausflug zur laufenden Tracker-Sitzung, auch ohne geöffneten Browser. Ein altes Token kann keinen neuen Ausflug beenden oder wiederbeleben.
- Die [Runtime](../ga-tracker-client/tracker-companion-runtime.js) ergänzt für passende Pilotengespräche die Flugdaten separat von der Persona. Der lokale Abgleich berücksichtigt Fragen zur Reise, Ortsnamen, Kennungen und Begriffe aus dem Anlass. Er kann indirekte Bezüge verpassen. Keine zusätzlichen Modellaufrufe und kein Übernehmen des gesamten Briefings. Private Antworten mit Ausflugskontext liefern keinen automatischen Anlass für einen neuen Vorschlag. Der reguläre Dispatch bleibt getrennt. Für Eigeninitiative gilt der engere Ortsbezug im folgenden Abschnitt.
- Wechsel der Route, Mission, des Profils oder der Auswahlrevision, Verwerfen des Vorschlags und Verlust einer laufenden Flugsitzung beenden die Zuordnung. Nach Ablauf ist eine erneute Übernahme nötig. Keine Verladung und kein eigener Missionslauf.

### Zielgebiet und Flugende ohne Browser

- Der [Tracker](../ga-tracker-client/tracker-companion-runtime.js) beendet den Bezug bei abgeschlossenem Flug, Slew, Verbindungsverlust zum Simulator sowie beim Wechsel der Mission oder Begleitung. Ein Reset des Flugrekorders nach einer Flugphase zählt auch bei zu kurzer Strecke. Leerlauf vor dem Start zählt nicht. Es gibt keine Wiederherstellung eines laufenden Ausflugs nach Tracker-Neustart. Der gespeicherte Vorschlag bleibt separat erhalten.
- [Eigeninitiative](../ga-tracker-client/tracker-companion-content.js) nutzt ausschließlich eine bereits freigegebene POI-Gelegenheit. Ein benannter See der bekannten Auswahl innerhalb von 40 km zum Zielplatz oder ein eindeutiger Kartenpunkt des Zielplatzes innerhalb von 6,5 km kann einmal pro Ausflug einen Bezug zum gemeinsamen Plan bekommen. Für den Flugplatz gilt die Zuordnung des Kartenpunkts zum nächsten Platz bis 2,2 km mit mindestens 700 m Abstand zum nächsten Kandidaten.
- Nur das Ziel und der bestehende Kartenhinweis gelangen in diesen spontanen Prompt. Privater Anlass, Start, Gesprächsverlauf und frühere Besuche bleiben draußen. Keine zusätzlichen Modellaufrufe und kein Sprechzwang. Auch ein stiller oder abgebrochener Versuch verbraucht diese Gelegenheit. Die bisherigen Sperren für Funk, Manöver und Anflug bleiben bestehen.

### Abgeschlossene Ausflüge und erneuter Reisewunsch

- „Gemeinsame Freiflüge merken“ allein bleibt bei der bisherigen Distanzangabe. Zusammen mit „Orte und Landungen mit Datum merken“ speichert die Begleitung bestätigte Ausflüge unter outings in ihrem eigenen Gedächtnis. Die Größe des Abschnitts ist auf 128 KiB begrenzt. Es gibt keine feste Zahl von Ausflügen. Bei vollem Abschnitt bleiben frühere Einträge erhalten, weitere werden nicht aufgenommen. Das funktioniert unabhängig vom Regler für Eigeninitiative. Ohne Dateifreigabe gilt die Erinnerung nur in der aktuellen Sitzung. Ein vollständiger Gedächtnisreset entfernt auch diese Einträge.
- Die [Prüfung](../ga-tracker-client/tracker-companion-outings.js) benötigt den übernommenen Ausflug, den beobachteten Start am geplanten Platz, den tatsächlich abgeschlossenen Freiflug und den zeitlich passenden letzten Bodenkontakt. Für das Ziel zählt die vom Tracker zugeordnete Piste oder bei fehlender Pistenkennung eine eindeutige Platzzuordnung. Fehlende Belege, Ausweichlandung oder eine unterbrochene Begleitung lassen den Abschluss offen. Keine rückwirkende Ableitung aus alten Reiseideen. Die Liste der Vorschläge bleibt unabhängig davon erhalten.
- Gespeichert werden die beiden Kennungen, der Zeitpunkt der Landung und ggf. eine bekannte Seeregion aus dem bestätigten Anlass in Zielnähe. Keine Koordinaten, Flugspur oder freien Gesprächsinhalte. Gezielte Rückfragen funktionieren mit PC-Audio. Für beiläufige Bezüge ist zusätzlich „Passende Erinnerungen gelegentlich aufgreifen“ erforderlich.
- Ein erkannter Rückblick überspringt die Planung. Höchstens ein passender Ausflug gelangt als Vergangenheitsbeleg in die private Antwort. Die nächste Äußerung innerhalb einer Minute kann nach vollständig abgespielter Antwort ausdrücklich eine Wiederholung wünschen. Die parallele Absichtsprüfung und Extraktion bekommen dafür nur den Zielcode als Bezug. Startplatz und Platzfilter werden aktuell bestimmt. Das Speichern erfordert erneut eine vorgelesene Vorschau und Bestätigung.

### Erinnerungsfragen ohne Beleg

- Bei einer erkannten Frage nach einem gemeinsamen Erlebnis ohne passenden Beleg wählt der Companion lokal eine kurze Antwort, die Unsicherheit ausdrückt. Bei Zeitfragen kann sie sich auf den Zeitpunkt beziehen. Gesprächige, neugierige Figuren können nachfragen. Die direkte Wiederholung desselben Satzes wird vermieden. Der Text geht nur an die Sprachausgabe.
- Deaktiviertes Gedächtnis und fehlende Belege lassen offen, ob ein Flug stattgefunden hat. Ein Ortsbesuch allein bestätigt keine Landung. Der richtige Zielort allein genügt bei ausdrücklich genannter abweichender Start-Ziel-Kombination nicht. Die lokale Erkennung ist auf deutschsprachige Gesprächsformen ausgelegt.

### Ergänzungen aus der Prüfung vor den Live-Tests

Änderungen an nicht aktiven Figuren lassen den laufenden gemeinsamen Ausflug bestehen. Ein Wechsel des Ausflugs, der Audioausgabe zwischen PC und anderen Geräten oder ein Positionssprung per Slew verwirft offene Gesprächsbestätigungen. Geänderte Platzfilter entwerten die bisherige Streckenvorschau auch bei anschließender Rückkehr zum vorigen Filter. Ein aufgezeichneter Flugabschluss gibt die Themen für den nächsten Freiflug wieder frei. Die Gesprächspausen bleiben erhalten. Bei einem Rückblick mit ausdrücklicher Jahreszahl zählt das UTC-Jahr der Landung.

### Gezielte Profilgeschichte

Bei einer persönlichen Frage mit passendem thematischem Bezug kann der [Profilkern](../pax-companion-profile-core.js) die hinterlegte Profilgeschichte einzeln in den Antwortkontext aufnehmen. Herkunft, Beruf und Interessen bleiben dabei ausgeblendet. Die Berechtigung für Bedienhilfe ist unabhängig davon. Die [Live-Prüfung](Flight%20Companions%20Pruefung.md#live-dialog-mit-ausflugserinnerungen-13122026) dokumentiert die Gegenproben.

### Vor C9 – Indirekte Ausflugswünsche und Gesprächsrhythmus

Bei möglichen beiläufigen Reisewünschen fordert die normale Gesprächsanfrage am PC eine Antwort mit Text und einem booleschen Urteil über den persönlichen Wunsch nach einem weiteren gemeinsamen Flug an. Der lokale Vorfilter begrenzt, wann das Modell diese Frage bekommt. Nur bei echtem Boolean true folgen die parallelen Prüfungen von Absicht und Entwurf. Sie bekommen die Pilotenaussage unabhängig vom Antworttext. Ohne Vorschau bleibt die Gesprächsantwort erhalten und wird nicht selbst als neuer Reisewunsch vorgemerkt. Direkte Aufträge, Zustimmung zu einem gehörten Wunsch und der erneute Flug zum gerade erinnerten Ziel behalten ihren bisherigen Prüfweg.

Nach einer gehörten Frage im normalen PC-Dialog bittet der Prompt für zwei weitere Gesprächsantworten, höchstens 90 Sekunden lang, um einen Abschluss als Aussage. Der Zähler gehört zur Sitzung und enthält keinen Gesprächsinhalt. Rückfragen zur Strecke und Speicherbestätigungen bleiben davon unabhängig. Die Sprachausgabe wird nicht nachträglich gekürzt.

### C9 – Freigaben für gemeinsame Ausflüge

Die folgenden Regeln ersetzen für Ausflugswünsche den früheren unmittelbaren Übergang zur parallelen Prüfung. Der [Companion-Dialog](../ga-tracker-client/tracker-companion-ideas.js) kennt zwei getrennte, einmalige Bestätigungen.

1. Bei einem möglichen Reisewunsch liefert das Gesprächsmodell seine Einschätzung. Ein positives Urteil führt ausschließlich zur lokalen Planungsfrage. Auch eine Zustimmung zu einem spontanen Reisewunsch der Begleitung sowie ein erneuter Wunsch nach einem erinnerten Flug führen zunächst zu dieser Frage.
2. Erst die vollständige PC-Wiedergabe öffnet das Zeitfenster für die nächste Aufnahme von maximal 30 Sekunden. Zustimmung mit Startkorrektur ist möglich. Der Tracker prüft Absicht und Entwurf parallel. Nur bei Übereinstimmung folgt die Platzsuche. Direkte Planungsaufträge steigen bei der parallelen Prüfung ein.
3. Der Tracker liest einen konkreten Entwurf vor. Erst eine weitere Bestätigung im eigenen Zeitfenster speichert ihn. Jede Streckenkorrektur erfordert eine neue Vorschau. Die erste Planungsfrage besitzt keinen speicherbaren Entwurf.

Themenwechsel, Profilwechsel, Mission, Ausgabegerätewechsel, Positionssprung und geänderte Filter verwerfen offene Freigaben. Der freie Antworttext hat keine Werkzeugrechte. Die Planungsfrage ist aktuell ein fester Satz. Die Gesprächsform und kreativen Aktivitäten folgen in C10 bis C12.

### C10 – Kurzer Themenbezug im PC-Dialog

Der [Folgedialog](../ga-tracker-client/tracker-companion-followup.js) hält nach vollständiger Wiedergabe einen kurzen Ausschnitt der eigenen Aussage (höchstens 180 Zeichen) und gegebenenfalls den bereits passenden Profilhintergrund im Arbeitsspeicher. Eine erkennbare deutsche Anschlussfrage kann darauf aufbauen. Höchstens zwei aufeinanderfolgende Nachfragen mit jeweils weniger als 60 Sekunden Abstand. Jede Aufnahme verbraucht den bisherigen Bezug. Bei der zweiten Frage ist nur die neueste Aussage plus passender Profilgeschichte verfügbar.

Die Auswahl erfolgt lokal ohne zusätzliche Modellanfrage. Nur die private Gesprächsantwort erhält den Bezug. Keine Speicherung eines Pilotentranskripts durch C10. Die frühere Frage für kurze Antworten bleibt separat. Ausflugsplanung, Notizprüfung und Werkzeugfreigaben erhalten den neuen Ausschnitt nicht. Antworten mit diesem Bezug können keine neuen Planungsangebote oder Notizfragen vormerken. Gemeinsame Erlebnisse brauchen weiterhin eigene Belege. Ein Themenwechsel oder eine Unterbrechung kann den Bezug verwerfen. Die Erkennung kurzer deutscher Folgefragen ist begrenzt.

### C11 – Den Anlass schon vor der Planung ändern

Bei einem erkannten beiläufigen Reisewunsch liefert die normale Gesprächsanfrage optional einen kurzen Anlass für die Zeit am Boden. Die lokal gebildete Planungsfrage enthält diesen Zusatz, wenn er als kurze Präpositionalgruppe verwendbar ist. Eine allgemeine Idee braucht keinen POI. Konkrete Einrichtungen und Hintergrundrecherche bleiben für C13 vorgesehen.

Eine passende Gegenfrage oder Korrektur direkt nach der gehörten Frage kann den Anlass ersetzen. Die Gesprächsanfrage sieht dazu die gehörte Frage. Nur ein kurzer, wörtlich in der aktuellen Pilotenaussage enthaltener Aktivitätsvorschlag darf als Ersatz dienen. Der Tracker stellt damit eine neue Planungsfrage. Das verworfene Angebot liefert keine Berechtigung. Jeder weitere Austausch benötigt erneut die gehörte Frage und die nächste Antwort innerhalb von 30 Sekunden.

Die parallele Prüfung beginnt erst bei Planungszustimmung. Die Aktivität selbst liefert weder Start noch Ziel. Ein geänderter Start behält den bestätigten Anlass. Ein expliziter Zielwechsel verwirft den bisherigen Anlass. Ignoriert die Extraktion eine erkannte Streckenkorrektur, fragt der Tracker nach. Erst die Zustimmung nach vorgelesener Strecke speichert den Anlass im vorhandenen Feld reason. Der persönliche Briefingtext folgt in C12.

Der [manuelle Live-Test](../tools/flight-companion-live-dialog.cjs) enthält dafür den Modus activity mit eigenem Anfragebudget. Er nutzt einen temporären Testpiloten. Die lokalen Tests prüfen den Ablauf mit synthetischen Modellantworten. Die natürliche Erkennung freier deutscher Formulierungen sowie die Qualität der Ideen müssen live geprüft werden.

### C12 – Persönliche Ausflugskarte

Nach der ausdrücklich bestätigten Streckenvorschau prüft der [Dialog](../ga-tracker-client/tracker-companion-ideas.js) die Liste auf Platz und Duplikate. Bei einer neuen Idee kommt ein eigener deutschsprachiger Textauftrag hinzu. Er enthält das aufgelöste Ziel, den zuletzt bestätigten Anlass, Persönlichkeit, Interessen und ausgewählte Charakterwerte. Bei der ausdrücklich besprochenen Wiederholung eines belegten Ausflugs kann ein Wahrheitswert die frühere gemeinsame Landung am Ziel bestätigen. Der frühere Start, das Datum, Notizen, Profilgeschichte und das Gesprächsprotokoll bleiben außen vor. Die Erinnerung belegt keine Aktivität am Boden.

Der Auftrag ist auf sechs Sekunden begrenzt und liegt vor dem Speichern und der gesprochenen Rückmeldung. Bei Ausfall, fehlerhaftem JSON oder ungeeignetem Text bleibt das lokale Streckenbriefing erhalten. Ein Sitzungswechsel während der Anfrage verwirft den offenen Vorgang. Es wird kein Ergebnis in eine spätere Sitzung übernommen. Eine Kopie des Textes gehört zur bestätigten Idee und bleibt bis zu deren Entfernung bestehen, unabhängig von späteren Änderungen des Gedächtnisses.

Die optionale Eigenschaft story enthält maximal 300 Zeichen Klartext. Ältere Einträge bleiben lesbar. Die [Ausflugskarte](../pax-companion-ideas.js) zeigt den persönlichen Beitrag und den bestätigten Anlass getrennt von den lokal berechneten Flugdaten. Bei Übernahme erscheinen sie auch im Kartenbriefing. Eine Startänderung lässt den zielbezogenen Beitrag bestehen, eine Zieländerung blendet ihn zusammen mit dem Anlass für diese Übernahme aus. Der Freiflug-Companion erhält weiterhin nur die tatsächliche Strecke und den bestätigten Anlass. Der kreative Beitrag ist kein Beleg für neue Erinnerungen oder Aufgaben.

### C12.5 – Dauerhafte Ausflugsplanung im Tracker

Dieser Ablauf ersetzt das Warten auf die persönliche Geschichte aus C12. Der Tracker schreibt die Freigabe mit Start, Ziel, Anlass, angenommener Geschwindigkeit und Planungsstatus lokal in die bestehende Ideenliste. Die gesprochene Speicherbestätigung hängt nur vom erfolgreichen Eintrag ab. Der Planer braucht weder eine laufende Web-App noch weitere Telemetrie. Vor der Bestätigung bleibt die hörbare Streckenprüfung im Dialog erforderlich.

Der [Planungsprozess](../ga-tracker-client/tracker-companion-planner.js) startet bei der ersten Anfrage über den Tracker-Einstieg mit eigener Prozesskommunikation. Ohne Arbeit wird er nach 90 Sekunden beendet. Er lädt den Platzkatalog, löst Entwurfsziele auf, berechnet Direktstrecke und Flugzeit und erzeugt nach der Freigabe den optionalen persönlichen Text. Für aktive Flüge erhält der Hauptprozess einen kleinen Ortsindex um beide Endpunkte. Damit bleiben Landungs- und POI-Prüfungen synchron vor Ort möglich. Erkennung, Wiedergabe, Dateischreibrechte und Entscheidung über Aktionen verbleiben im Tracker. Der Planer hat keine Schnittstelle zur Simulatorsteuerung. Der Prozess ist keine Betriebssystem-Sandbox.

- queued bezeichnet die gespeicherte Freigabe, planning die laufende Bearbeitung. Beim nächsten Start prüft der Tracker beide Zustände für das aktivierte Profil. Andere Profile werden bei ihrer Aktivierung berücksichtigt. Es gibt keine eigene Warteschlangendatei. Ein flüchtiger Erinnerungsbezug geht bei einem Neustart verloren.
- ready enthält die Berechnung und die persönliche Geschichte. partial enthält die Berechnung ohne Geschichte, etwa bei Zeitüberschreitung oder ausgeschaltetem Ton. failed folgt nach zwei erfolglosen Routenversuchen. Die Idee bleibt zur manuellen Prüfung verfügbar. Die Recherchephase folgt in C13.
- Pro Tracker wird jeweils ein gespeicherter Auftrag bearbeitet. Vor dem Schreiben prüft der Tracker Profilgeneration, ID und Inhalt des Eintrags. Eine entfernte Idee darf auch beim erneuten Anlegen derselben Strecke kein verspätetes Ergebnis erhalten. Eine Unterbrechung während eines Modellabrufs kann nach Wiederaufnahme einen erneuten Abruf erfordern.
- Das gewählte Flugzeugpreset liefert TAS als Näherung für GS ohne Wind. Fehlt der Wert, gelten 100 kt. Der Auftrag behält die Annahme der Bestätigung. Streckenlänge und Dauer stehen bereits vor der Vorschau im Hauptmenü. Die App prüft die aktuelle Platzwahl vor Übernahme. Geänderte Strecken, Geschwindigkeiten und Altbestände bleiben lokal berechenbar. Der gespeicherte Originalausflug wird durch diese Formularänderungen nicht verändert.
- Die Web-App aktualisiert die Liste wie bisher periodisch und fragt bei bereits erkannten offenen Aufträgen häufiger ab. Der Tracker speichert nur die bestätigte Idee und das Ergebnis. Keine API-Schlüssel oder Generierungsanfragen in der Datei.

### C13 – Vorschlag am Ausflugsziel

Nach der bestätigten Speicherung kann der aktive PC-Companion mit eingeschalteter Eigeninitiative parallel zur Planung einmalig die Zielumgebung prüfen. Der [Planungsprozess](../ga-tracker-client/tracker-companion-planner.js) lädt dazu öffentliche OpenFreeMap-Vektorkacheln um den Zielplatz. Die Kachelanfragen verraten die Zielregion. Es werden keine Profile oder Gespräche an den Kartendienst geschickt. Das bestehende Kartenangebot für den Blick aus dem Flugzeug bleibt unverändert.

- Die [Ortsauswahl](../ga-tracker-client/tracker-companion-research.js) berücksichtigt benannte Punkte bis 4,2 km Luftlinie. Kartentyp, Nähe, Vielfalt und freie Begriffe aus Interessen und Anlass bestimmen die Vorauswahl. Auch weitere Kartentypen sind zulässig. Bei freigegebenen persönlichen Vorlieben und Kontextabruf können automatisch belegte Hobbys die lokale Sortierung beeinflussen. Die derzeit erkannten Hobbys sind Fotografie und Wandern.
- Bei Kandidaten erhält das eingestellte Textmodell bis zu 40 Namen, Typen und Entfernungen, den Anlass und die Persönlichkeit und Interessen der Figur. Es kann einen Index oder keinen Treffer zurückgeben. Die zusätzliche Anfrage enthält keine Gesprächsprotokolle, Gedächtnisnotizen oder Rohkoordinaten. Ein kurzer persönlicher Gedanke ist optional. Der Tracker setzt den Namen aus der Kartenliste in die Frage ein. Keine Zusage zu Öffnung, Zugänglichkeit oder Anfahrt.
- Die [Rückfrage](../ga-tracker-client/tracker-companion-suggestion.js) wird beim nächsten zulässigen Telemetrieereignis angeboten. Keine zusätzliche Wartezeit nach der Recherche. Stabiler Reiseflug, Sprechbudget, freie Ausgabe, Funk, Mikrofon und offene Bestätigungen bleiben maßgeblich. Eine unterbrochene Frage wird nicht wiederholt. Bei mehreren Ausflügen hat der neueste Vorschlag Vorrang. Ein Sitzungswechsel verwirft den Anlass. Beim Neustart werden keine alten Fragen nachgeholt.
- Nur die erste eindeutige Antwort innerhalb von 30 Sekunden nach vollständiger Wiedergabe kann den Besuch ergänzen. Ein Themenwechsel verbraucht die Frage. Der angenommene Besuch steht als freiwillige Ergänzung im Hauptmenü und Kartenbriefing und gelangt beim Start als Plan in den Ausflugskontext. Die ursprüngliche Tätigkeit bleibt erhalten. Die Geschichte wird nicht erneut generiert. Ein anderes Ziel blendet auch die Ergänzung aus. Der Besuch zählt nie als tatsächlich erlebt.

### C14 bis C16 – Anschlussfragen, Korrekturen und persönliche Texte

Eine gehörte Zusatzfrage bleibt für eine freie Antwort privat verfügbar. Nach einer erkannten Zwischenfrage löst ein Ja eine neue Bestätigungsfrage aus. Wörtlich belegte Alternativen werden mit dem vollständigen neuen Anlass vorgelesen. Erst die Zustimmung nach erfolgreicher Wiedergabe ersetzt den Anlass und startet die Berechnung mit derselben Idee erneut. Der alte persönliche Text entfällt. Der Dialog ändert keine Flugplätze.

C16 fordert zwei kurze Fassungen innerhalb eines Modellabrufs an. Der Tracker prüft jede einzeln. Er vergleicht Wortfolgen und längere Wörter mit bis zu vier anderen gespeicherten Texten desselben Piloten und Profils. Bei Gleichstand gewinnt die erste Fassung. Nur der ausgewählte Text wird gespeichert. Frühere Texte bleiben lokal. Ohne verwertbaren Text ist der Flug weiterhin mit seiner Berechnung nutzbar. Die [Testnotizen](Flight%20Companions%20Pruefung.md) enthalten den Stand vor dem ersten Alpha-Build.
