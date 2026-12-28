# Mission Runtime Authority Contract

## Rueckblick und Abschied: Last und Kosten (18.11.2026, nach v648)

- Vorpruefung vor dem 5-s-Takt: `prepareFollowupRecap` fragt zuerst
  `recapCandidateId(run)` (`tracker-mission-followup.js`): nur Charter-/Reporter-Hinflug mit
  Rueckreiseplan, Kennung `charter-return-<missionId>`. Andere Missionen und schon vorgemerkte
  Auftraege kommen ohne Snapshot und ohne Kopie der Missionsdaten aus.
- Beim Aussteigen dreimal gescheitert: Der vorlaeufige Auftrag bleibt als Merker (`gaveUp`) in der
  Warteschlange, damit der Takt ihn nicht neu einreiht. Beim Abschluss geht das Angebot ohne
  Aufenthalt hinaus, die App schreibt ihn einmal bei Faelligkeit.
- SAR und Brandwache: Die Abschluss-Zusammenfassung (`sarSearchSummary`, `fireWatchSummary`)
  entsteht erst beim Aussteigen. `getFarewellDynamicContext({anticipateDelivery:true})` setzt dann
  `summaryAtDeboarding`, die Abschieds-Vorbereitung beim Aufsetzen entfaellt
  (Log `MISSION_FAREWELL_VOICE_PREWARM_SKIPPED reason=summary_at_deboarding`). Der Rueckblick-Start
  beim Aufsetzen laeuft unveraendert.
- Kuerzen auf ganze Saetze (`wholeSentences`): Punkte nach Titeln, gaengigen Abkuerzungen,
  Einzelbuchstaben und Ordnungszahlen ("Dr.", "z. B.", "3.") beenden keinen Satz.

## Rueckblick-Pruefung tolerant, Folgemission immer baubar (v647, Web v2446)

- `repairDraft` in `mission-charter-continuation-core.js` (auch hinter `validateDraft`): Der
  Prompt nennt weiter Zielwerte; die Pruefung uebernimmt, was brauchbar ist. Zu lange Felder
  werden auf ganze Saetze gekuerzt (Aufenthalt 1200, uebrige 600, Kartentext 350). Ungueltige
  Gespraechsmomente werden einzeln weggelassen, Ortsmomente ueber `anchorId` bzw. Naehe
  (< 0,01 Grad) an den belegten Ortsbezug gebunden. Verworfen wird nur bei fehlendem oder fast
  leerem Pflichtfeld (< 20 Zeichen) oder ohne einzelnes JSON-Objekt.
- `correctionPrompt`: Die eine Korrekturrunde nennt der KI die konkreten Gruende.
- Annehmen (App, Charter und Reporter): Entwurf retten, eine gezielte Korrektur, sonst
  `fallbackDraft` (schlichter Aufenthalt aus den festen Daten). Der Ersatz wird nicht gespeichert,
  ein spaeteres Annehmen bekommt eine neue Chance. Die Folgemission scheitert nicht mehr am
  Rueckblick.
- App-Rueckfall: Fehlergrund mit fehlenden Feldern in `recapError`; Versuche mit
  `recapRule` < 2 (alte strenge Pruefung) bekommen einen neuen Versuch.

## Abschieds-Vorbereitung beim Aufsetzen (v645)

- Seit dem getrennten Missionsprozess (17.09.2026) lief die Vorbereitung nicht mehr: Worker und
  Elternprozess reichten `prepareFarewellVoice` nicht weiter. Ab v645 wieder verdrahtet
  (`tracker-mission-worker.js`, `tracker-mission-process.js`, `tracker.js`; Test
  `tracker-mission-farewell-prewarm-wiring.test.js`).
- Wiederverwenden statt Neu-Erzeugen (APT-Passagierabschiede): `farewellMaterialKey` vergleicht
  beim Aussteigen nur Wesentliches mit dem Stand beim Aufsetzen: gescheitert/Fracht offen,
  fester Text, Audio, Cue, Sprecher, Landeband (sanft < 200 / normal / holprig > 500 ft/min),
  G > 1,6, Bank > 34 Grad, Sinkflug <= -1500 ft/min, Sim-Datensatz. Exakte Zahlen, Live-Wetter
  und waehrend des Rollens fertig gesprochene Gespraeche loesen keine Neu-Erzeugung mehr aus
  (Log `MISSION_FAREWELL_VOICE_PREWARM_REUSED`). Schulung und POI vergleichen weiter den
  ganzen Prompt.

## Rueckflug-Rueckblick schreibt der Tracker nach der Landung (18.11.2026, Tracker v644)

- Legt `finalizeExecutionRun` eine Charter- oder Reporter-Rueckreise an
  (`charterContinuation` ohne gueltige `experience`), merkt der Authority-Kern sie in
  `state.followupRecapQueue` vor (neustartfest, max. 16). Das Angebot selbst geht wie
  bisher sofort in den Folgeauftrags-Postausgang und wartet nie auf den Text.
- Start beim Aufsetzen (ab v645): Derselbe Ausloeser wie die Abschieds-Vorbereitung
  (TOUCHDOWN hoechstens 1,2 NM vom Ziel) ruft `prepareFarewellAndRecap` in `tracker.js`. Der
  Rueckblick wartet bis 20 s auf den vorbereiteten Abschiedstext und gibt ihn als letzte
  gehoerte Aussage (`arrival-farewell`) mit; ohne Text startet er trotzdem. Kein Neuschreiben,
  wenn sich der Abschied spaeter aendert (der Rueckblick haengt nicht von Fracht/Landung ab).
- Rueckfall ohne Aufsetz-Meldung: Ab `end_unloading`/`end_ready`/`closing` mit
  `atDestination` legt `prepareFollowupRecap` einen vorlaeufigen Auftrag mit derselben
  Anfrage-ID an (`previewRecapRequest`, keine Freigabe-Entscheidung). Ist der Entwurf bis
  `finalizeExecutionRun` fertig, haengt er direkt am Angebot (kein Nachtrag); laeuft er noch,
  wird er zum normalen Nachtrag fuer das echte Angebot. Ohne Angebot (Abschluss ohne Angebot,
  Abbruch) wird er sofort entfernt (v646); sonst verfaellt er nach 2 Tagen.
- `tracker-mission-charter-recap.js` prueft alle 5 s (v644: 15 s) und schreibt hoechstens einen Eintrag mit
  `draftPrompt`/`validateDraft` aus `mission-charter-continuation-core.js` (dieselben wie
  in der App, eine Strukturkorrektur) ueber den Voice-Schluessel (Gemini).
  Ohne Voice-Schluessel bleibt er aus. Fehlschlaege: Pause 2/4 min, nach 3 Versuchen
  oder abgelaufenem Angebot verworfen.
- Erfolg legt `recap:<requestId>` mit derselben Anfrage und gespeicherter `experience`
  in den Postausgang; der Cloud-Abgleich (`chooseRequest`) uebernimmt sie in das
  offene Angebot, abgelehnte oder angenommene bleiben unveraendert.
- Die Anfragekarte zeigt `experience.offerText` (optional, 40-350 Zeichen, Rueckblick
  der Disposition); ohne ihn einen festen Satz "Aufenthalt hinter sich, bittet um
  Rueckflug" (`offerPreview`), nie mehr den Hinflug-Reisegrund. Beim Annehmen nutzt die
  App eine vorhandene `experience` weiter, sonst schreibt sie sie wie bisher selbst.
- Zweiter Rueckfall in der App: Ist die Karte faellig und fehlt die `experience`, versucht die
  App einmal im Hintergrund (Vermerk `recapAttemptedAt`, abgeglichen); scheitert er, bleibt der
  feste Satz. Ausgeliefert mit Tracker v644 Alpha / Web v2441.

## Flugbuch-Eintraege schreibt der Tracker (27.10.2026, Tracker v595)

- Bei `finalizeExecutionRun` (erledigt) und `abortExecutionRun` (abgebrochen, nur mit
  Flugdaten) legt der Authority-Kern den Logbucheintrag in `state.logbookOutbox`
  (`getLogbookOutbox`/`acknowledgeLogbookOutbox`, wie der Folgeauftrags-Postausgang).
- Den Eintrag baut der gemeinsame Kern `mission-logbook-record-core.js` (aus dem
  bisherigen `sync.js`-Builder herausgeloest, gleiche `completionId`). Die App nutzt
  denselben Kern weiter fuer den Abschluss-Debrief und den Sim-Modus.
- Der Hauptprozess legt den Eintrag neben die Spur (`flightlogs/tracks/<runId>.entry.json`)
  und laedt ihn mit Spur und Abschiedsworten nach `/api/flightlog-v1/` hoch.
- Capability `flight.logbook.v1`: Die App schreibt dann keine eigenen Missionseintraege
  mehr ins Profil-Logbuch; ihr Flugbuch liest Missionen und freie Fluege aus der Cloud
  und zeigt aeltere Profil-Eintraege ohne Cloud-Gegenstueck weiter an.
- Konzept: `docs/Flugbuch Kruemelweg Konzept.md`.

## Web-Ausfuehrung ist Legacy (20.10.2026)

Ausserhalb des Sim-Modus fuehrt nur noch der Tracker Missionen aus
(`_missionLocalExecutionBlocked` in `sync.js`, Commit `791e93d70`). Eine
Rueckwaertskompatibilitaet zu Trackern ohne Missionsfaehigkeit ist nicht
erforderlich (Nutzerentscheidung): alle Nutzer haben mindestens den Stable-
Tracker, EFB-Nutzer koennen ohnehin nur Tracker-Missionen fliegen.

- Die App merkt sich Tracker-Laeufe ueber Reloads
  (`ga_tracker_execution_run_v1`) und zeigt bis zur Tracker-Projektion
  „Warte auf Tracker“ statt ihres lokalen Stands.
- Die lokale Missionslaufzeit in `sync.js`/`mission-runtime-core.js`
  (Start, Boarding, Verladung, Abschluss ohne Tracker-Authority) ist
  **Legacy-Code**. Sie bleibt nur fuer den Sim-Modus aktiv und soll bei
  einer spaeteren Bereinigung entfernt bzw. auf den Sim-Modus reduziert
  werden. Neue Missionslogik gehoert ausschliesslich in den Tracker.
- Inventur 20.10.2026: alle 27 aktiven Picker-Profile laufen ueber die
  Tracker-Ausfuehrung (APT, POI, Bush); `sar_heli` ist deaktiviert. Ohne
  eigenen Tracker-Test: `science_bio`, `science_geo`,
  `tour_guide_knowledge`, `animal_transport`, `medical_transfer`,
  `apt_charter_pickup` (allgemeine APT-/POI-Pfade). Feldnachweis sind die
  EFB-Fluege der Tester.
- Theoretische Restluecke: eine POI-Mission mit Aufgabenart ausserhalb der
  POI-Voice-Domaenen erhielte kein Tracker-Paket und waere nicht startbar.
  Dispatcher/Writer gleichen auf gueltige Profile ab; bisher keine Meldung.

## Missionsstand aufgeteilt und Kopien vermieden (22.10.2026, lokaler Kandidat)

Feldbefund (Tracker v586, schwacher Rechner, Web-App und EFB gleichzeitig):
`mission-authority-v1.json` war 2,7 MB gross und wurde alle 5 s komplett neu
geschrieben. 67 % davon waren dieselben Missionsdaten zweimal (aktiver und
vorheriger Lauf). Die EFB fragt den Missionsstand alle 300 ms (Verlade-Dialog
offen) bzw. 550 ms ab; jede Abfrage kopierte im Hauptprozess das komplette
Resume-Paket (1,2 MB, `projectionMs` bis 301 ms). Jedes Missionsereignis wandelte
zusaetzlich das ganze Paket nur fuer die 12-MB-Grenze in Text um.

Grundlage aller drei Aenderungen ist die bestehende Regel: Teile des
Resume-Pakets werden nach dem Erzeugen nie veraendert, nur ersetzt (siehe
`copyPublicationPart`).

- **Groessenpruefung inkrementell** (`resumeBundleBytes` in
  `mission-authority-core.js`): Byte-Groesse je Teil einmal pro Objekt gemerkt;
  ein Ereignis misst nur die ersetzten Teile. Ergebnis byte-genau gleich der
  Vollmessung (Test). Ab 90 % der Grenze entscheidet wie bisher die Vollmessung.
- **Lesende Ansicht im Hauptprozess** (`getActiveRunView` in
  `tracker-mission-process.js`): eingefrorene Kopie je Paket-Teil, erneuert nur
  bei einer IPC-Aenderung genau dieses Teils. Genutzt von EFB-Missionsabfrage,
  Kartenprojektion, Cockpit-Tools und Shadow-Beobachter. `getActiveRun` bleibt
  eine freie, veraenderbare Kopie fuer alle anderen Aufrufer. Ein versehentlicher
  Schreibzugriff auf die Ansicht wirft einen Fehler statt still zu verfaelschen.
- **Aufgeteilte Checkpoint-Datei** (`tracker-mission-checkpoint-blobs.js`):
  Teile ab 64 KB, die seit dem letzten Checkpoint unveraendert sind, liegen
  einmalig als `mission-authority-v1.json.blobs/<sha256>.json`; die Hauptdatei
  (Version 2, `storageFormat: ga.mission-authority.blob-refs.v1`) verweist darauf.
  Gleicher Inhalt in aktivem und altem Lauf liegt nur einmal auf der Platte.
  Gibt es nichts zu verweisen, wird exakt das alte Version-1-Format geschrieben.

Messung mit der Feld-Datei: Hauptdatei 2.735 KB -> 338 KB, nach Neustart keine
Teil-Datei neu geschrieben; Resume-Paket, Ausfuehrungsstand und alter Lauf nach
dem Laden identisch. EFB-Projektion auf Apple M1 14,8 ms -> 0,14 ms je Abfrage.

### Sicherheitsregeln und Grenzfaelle

- Reihenfolge: Teil-Dateien (mit fsync) -> Hauptdatei -> erst danach Aufraeumen.
  Absturz dazwischen laesst die alte Hauptdatei gueltig; Waisen und `.tmp`-Reste
  entfernt der naechste Checkpoint.
- Laden prueft jede Teil-Datei per SHA-256. Fehlt eine oder ist sie beschaedigt,
  wird genau dieser Lauf verworfen (`MISSION_AUTHORITY_BLOB_MISSING`), nie halb
  geladen. Der andere Lauf bleibt erhalten.
- Jeder Fehler beim Schreiben der Teil-Dateien (Platte voll, Sperre) faellt fuer
  diesen Checkpoint auf das vollstaendige Inline-Format zurueck
  (`MISSION_CHECKPOINT_BLOB_FALLBACK`).
- Extern geloeschte Teil-Dateien werden beim naechsten Checkpoint neu geschrieben.
  Gesperrte alte Teil-Dateien (Virenscanner, OneDrive) werden erneut geloescht.
- Stichprobe: hoechstens ein verwiesenes Teil pro Minute wird neu gehasht. Wurde
  es entgegen der Regel veraendert, wird das erkannt
  (`mission_checkpoint_blob_hash_mismatch`) und der aktuelle Inhalt gespeichert.
- Der erste Checkpoint einer neuen Mission ist noch vollstaendig (Teile gelten
  erst als stabil, wenn sie einen Checkpoint ueberdauert haben). Nach einem
  Neustart werden geladene Teile sofort wieder verwiesen.
- Der synchrone In-Prozess-Pfad (Ausfuehrung deaktiviert) schreibt weiter Version
  1, liest aber beide Formate.

### Rueckfall

1. Ohne neuen Build: Datei `mission-checkpoint-inline.flag` im Tracker-Datenordner
   (`Dokumente\VFR Multitool\Tracker`) anlegen oder
   `VFR_MULTITOOL_MISSION_CHECKPOINT_BLOBS=0` setzen und den Tracker neu starten.
   Er liest das aufgeteilte Format weiter und schreibt ab dem naechsten Checkpoint
   wieder Version 1 (`MISSION_CHECKPOINT_FORMAT format=inline`).
2. Zurueck auf die alte EXE (v586 und aelter): Diese ignoriert eine Version-2-Datei
   und startet ohne laufende Mission. Deshalb vorher Schritt 1 ausfuehren und einen
   Checkpoint abwarten, oder die Mission vorher beenden.
3. Code-Stand vor dem Umbau: Git-Tag `fallback/pre-checkpoint-split-2026-10-22`
   (Tracker v586). Der Spawn-Fix vom selben Tag liegt zusaetzlich als
   `analysis/spawn-fix-2026-10-22.patch` vor.

Tests: `tracker-mission-checkpoint-blobs.test.js`,
`tracker-mission-run-view.test.js` (beide optional mit
`GA_MISSION_AUTHORITY_SAMPLE=<Feld-Datei>`). Windows-/MSFS-Abnahme ausstehend.

## Simulator getrennt: Unterbrechung und Fortsetzen (20.10.2026)

Feldbefund (Tracker v568, 20.10.2026): MSFS wurde in `boarding` geschlossen, der
Tracker lief im Hibernate `sim_disconnected` weiter. Missionslauf und Authority
bleiben dabei korrekt erhalten. Weil Missions-Intents nur ueber den
SimConnect-Command-Handler liefen, wurden `close_cargo_window`,
`clear_manifest_signature`, `abort_mission` und `mission_snapshot_request` ohne
ACK gepuffert (`COMMAND_QUEUE_BUFFERED`); die App lief in `authority_timeout`.
Der Puffer haette die Befehle beim naechsten Sim-Start nachtraeglich ausgefuehrt.
Gleichzeitig oeffnete jede Projektion `boarding` nach einem PWA-Reload erneut den
Verlade-Dialog, weil die Praesentationshistorie nur im Seitenspeicher lag.

### Stufe 1 und 2 (umgesetzt, lokaler Kandidat)

- Ohne SimConnect-Handler beantwortet der Tracker Missionsbefehle sofort
  (`tracker-mission-offline-command-core.js`):
  - `abort_mission` und `close_cargo_window` laufen direkt ueber
    `trackerCockpitControl.submitTrustedIntent` (Rolle `web`, `deferEffects`).
    Abort ueberspringt die Sim-Bereinigung; Payload-Restore meldet wie bisher
    `mission_payload_restore_simulator_not_connected` als Warnung.
  - Ebenso ohne Sim: `resume_mission` (merkt nur die Entscheidung vor) und
    seit 16.11.2026 `close_debrief` (setzt nur `debriefClosedAt` eines
    abgeschlossenen Laufs; Feldtest 15.11.: Pilot beendet erst den Sim und
    schliesst danach das Debrief in der Web-App).
  - Alle anderen `mission_execution_intent` werden mit `simulator_disconnected`
    abgelehnt und nie gepuffert. Kein veralteter Intent wird spaeter nachgeholt.
  - `mission_snapshot_request` wird lesend aus der Authority beantwortet
    (gleiches ACK-Format, grosse Bundles ueber den Missionstransfer).
  - Alle uebrigen Befehle behalten das bisherige Pufferverhalten.
- App: Ein gestarteter Tracker-Lauf (Phase nicht `planned`/`closed`) gilt als
  unterbrochen, solange der verbundene Tracker `hibernate`/`sim_disconnected`
  meldet. Weltkarte/Menue (`menu_zero`, `menu_position`) sind keine
  Unterbrechung. Waehrend der Unterbrechung:
  - kein automatisches Oeffnen des Verlade-Dialogs, keine Bordbuch-Erinnerung,
    ein offener Dialog wird lokal (ohne Intent) geschlossen;
  - Banner „Mission unterbrochen“ mit „Mission zurücksetzen“; Mission Control
    und Toolbar zeigen nur Zuruecksetzen/Abbrechen (`interrupted` im
    gemeinsamen `mission-control-ui-core.js`);
  - Telemetriezustand eines Statuspakets wird vor dessen Missionsprojektion
    uebernommen.
- Die Verlade-Dialog-Historie pro Lauf liegt in
  `ga_tracker_cargo_auto_opened_runs_v1` (32 Laeufe) und uebersteht Reloads.

### Stufe 3 (umgesetzt, lokaler Kandidat)

Datensatz und Projektion:

- `tracker-mission-interruption-core.js` (rein) und
  `tracker-mission-interruption-controller.js` (Laufzeit). Der Datensatz
  `executionInterruption` liegt wie die Payload-Baseline neben dem
  deterministischen Ausfuehrungszustand (`updateExecutionInterruption`); er
  aendert weder Ausfuehrungsrevision noch State-Hash noch Replay. Verlauf:
  `executionInterruptionHistory` (max. 8, Modus zone/ground/auto/teleport).
- Oeffentliche Projektion `control.interruption` (Status, Ursache, Zeitpunkt,
  Zone, letzte Position ohne Rohdaten). `allowedActions` schrumpft waehrend der
  Unterbrechung auf `abort_mission` + `resume_mission` (Entscheidung) bzw.
  `abort_mission` (+ `resume_teleport` bei Luftzone). Terminale Laeufe tragen
  keine Unterbrechung.

Ablauf:

- Beginn bei Simulator-Trennung (`simulator_disconnected`) oder Tracker-Start
  mit gestartetem Lauf (`tracker_restart`), nur fuer Phasen ausser
  `planned/closing/closed`. Position = letztes gueltiges Sample (kein
  Pause/Menue/Slew), sonst gespeicherte `latestTelemetry`. Ohne bekannte
  Position entsteht keine Unterbrechung (bisheriges Reconnect-Verhalten).
- Sim-Ende nach dem Ausladen (User-Entscheidung 09.12.2026): Trennt sich der
  Sim, waehrend der Lauf still am Ziel steht (`end_unloading`/`end_ready`,
  `groundStill`) und nichts mehr auszuladen ist (`destinationRemaining = 0`,
  keine offene Kontrolle), oder schon in `closing`, zaehlt das wie
  „Mission beenden“: keine Unterbrechung, der Tracker holt fehlende Schritte
  `sign_manifest` → `confirm_unload` → `request_close` selbst nach (interne
  Intents mit `simulatorEnded`, ohne Frische-Pruefung der Telemetrie), der
  Abschied laeuft ueber Tracker-Audio, Sim-Effekte dieses Laufs gelten ohne
  Sim als erledigt (`MISSION_SIM_END_EFFECT`). Abschluss mit
  Flugbucheintrag „completed“. Klappt ein Schritt nicht, faellt der Lauf in
  die normale Unterbrechung zurueck (`MISSION_SIM_END_CLOSE status=fallback`).
  Noch nicht ausgeladen: Unterbrechung wie bisher. Nur die SimConnect-Trennung
  loest das aus, nicht das Beenden des Trackers.
- Ergaenzung vom 20.12.2026 (v737): Bei Pause, Menue oder fehlenden Bodenwerten
  bleibt der zuvor bestaetigte Stillstand am Ziel fuer die Sim-Trennung im
  Arbeitsspeicher des Laufs erhalten. Die Freigabe fuer Bodenaktionen erlischt
  weiterhin. Erst beim Trennen kann der Tracker den Stillstand wiederherstellen
  (`MISSION_SIM_END_CLOSE status=restored_stop`). Offene Entladung oder Kontrolle
  sperren diesen Weg. Rollen ueber 2 kt, Abheben und Slew verwerfen den Nachweis.
  Nach Rueckkehr zur laufenden Simulation mit vollstaendigen Bodenwerten gilt
  wieder die normale Stillstandspruefung.
- Waehrend der Unterbrechung: Telemetrie, Motion/Komfort, Effekte
  (`canDispatchEffect`), Cargo-Checkpoint-Abgleich und alle uebrigen Intents
  (`mission_interrupted`) pausieren. Erlaubt: Abbruch, Fortsetzen, Versetzen,
  `close_cargo_window`, `close_debrief`.
- Automatisches Weiterlaufen ohne Rueckfrage, wenn innerhalb von 90 s ein
  gueltiges Sample in erreichbarer Entfernung kommt (Rollen 30 kt am Boden,
  sonst 150 kt, Faktor 1,5, mind. 0,3 NM): SimConnect-Aussetzer oder
  Tracker-Neustart bei laufendem Sim. Szenen/Zuladung werden trotzdem neu
  aufgebaut; das ausloesende Sample laeuft danach normal in die Missionslogik.
- `resume_mission` merkt die Entscheidung vor (auch ohne Sim). Neuaufbau erst
  bei `startReadiness.worldReady` (geladenes Cockpit, nicht Weltkarte/Hangar):
  frische Cargo-Checkpoint-Recovery inkl. Payload-Abgleich, Szenen
  (`scene.prepare` solange Boarding nicht bestaetigt, `scene.target`,
  `scene.arrival` ausser nach Pickup-Clear/Deboarding) ueber eigene
  Recovery-IDs ohne neue Effekte im Ausfuehrungszustand, Brand-Recovery.
- Danach Zone: Luft 5 NM, hoehenunabhaengig, 10 s gueltiger Flug in der
  Luft; Boden 1 NM, 5 s am Boden. Erreichen loescht den Datensatz, markiert
  eine Telemetrie-Diskontinuitaet (Flugrekorder ohne Sprungstrecke und ohne
  Pausenzeit, Bodenbeobachtung neu) und gibt die Effekt-Queue frei.
- Erneute Trennung vor Erreichen der Zone: zurueck zur Entscheidung, Zone
  bleibt am ersten Unterbrechungspunkt.
- `resume_teleport` (nur Luftzone, Cockpit bereit, Motor > 300 rpm): setzt
  das Nutzerflugzeug per SimConnect `Initial Position` auf den letzten
  Luftzustand (mind. 500 ft AGL, 60-250 kt).
- Ohne Sim angenommene Relay-Intents: `abort_mission`,
  `close_cargo_window`, `resume_mission`.

Oberflaechen (gemeinsamer Kern `GAMissionControlUiCore.interruptionModel`):

- Texte je Status fuer App, EFB, Toolbar und Mission Control; 15 s
  Anzeigeverzoegerung fuer kurze Aussetzer (Fenster bleiben trotzdem sofort
  geschlossen). Banner: „Mission fortsetzen“ / „An Unterbrechungspunkt
  versetzen“ plus Alternative „Mission zurücksetzen“; EFB zusaetzlich
  „Mission neustarten“, „Mission abbrechen“, „Restroute an Avionik senden“
  und experimentell „Restroute an Weltkarte senden“.
- Gesperrt: Verlade-Dialog/Erinnerungen, Vorflug-Planungsbanner, manuelle
  Flugplanuebertragung, Cloud-Missionswechsel.
- Zone gestrichelt auf App- und EFB-Karte (`mission-resume-zone-map.js`),
  entfernt sobald der Tracker den Datensatz loescht; danach 8 s „Mission
  wieder aufgenommen“.
- App-Fallbacks ohne Tracker-Datensatz: aeltere Tracker
  (`hibernate/sim_disconnected`) und „Tracker getrennt“ nach verlorener
  Relay-Verbindung.
- Restroute: `flightplan_export` mit `startAt` beginnt am
  Unterbrechungspunkt und behaelt die Wegpunkte nach dem naechstgelegenen
  Segment (`departureIcao` leer).

Nachbesserung Tracker v573 (Feldtest 20.10.2026):

- Die letzte gueltige Position eines gestarteten Laufs wird auch vor dem
  Missionsstart (Vorbereitung/Boarding) gesichert (`executionLastPosition`,
  hoechstens alle 30 s bzw. bei 0,2 NM Bewegung oder Boden/Luft-Wechsel).
- Laeufe ohne gespeicherte Position (aeltere Laeufe) werden beim ersten
  Simulator-Verbinden unterbrochen: Weltkarte zeigt Unterbrechung statt
  Verladung; das erste gueltige Cockpit-Sample setzt sie automatisch fort.
- EFB bietet bei Boden-Unterbrechungen bzw. ohne Position „Flugplan an
  Weltkarte senden“ (Missionsroute) und nach der Entscheidung „Flugplan an
  Avionik senden“; im Flug weiterhin die Restroute.
- Neustart/Abbruch aus dem Banner sind immer mit Rueckfrage gesichert.

Nachbesserung Tracker v574 (Flugplatz-Bezug am Boden):

- Wird ein Lauf vor dem Abheben (`progress.airborneSeen` nicht gesetzt) am
  Boden unterbrochen, ist der Bezug der Startplatz der Missionsroute (erster
  Routenpunkt, 1,5 NM) statt der exakten Parkposition; nach der Landung
  (`end_unloading`/`end_ready`) entsprechend der Zielplatz. Jede Parkposition
  auf dem Platz zaehlt.
- Unterbrechungen im Flug behalten ihren Punkt (5 NM); Boden-Unterbrechungen
  unterwegs (Aussenlandung) behalten die Position (1 NM).
- Aeltere Laeufe ohne Position werden mit Startplatz-Bezug nur am Startplatz
  (oder in der Luft) automatisch fortgesetzt, sonst ist eine Entscheidung
  noetig.
- UI/Karte nennen „Startplatz EDTF“ bzw. „Zielplatz …“; am Zielplatz wird
  kein Flugplan angeboten.

Nachbesserung Tracker v575 (Feldtest Flug-Unterbrechung):

- Ohne laufendes Cockpit (Weltkarte/Menue) bietet das EFB vor und nach
  „Fortsetzen“ „Restroute/Flugplan an Flugsicherung senden“ an (Simulator-
  Flugplanung wie im regulaeren Planungsbetrieb); „an Avionik senden“ nur im
  laufenden Cockpit nach der Entscheidung.
- Die Flugsicherungs-Aktion steht direkt im Fortsetzen-Banner an erster
  Stelle; vor der Entscheidung lautet sie „Mission fortsetzen und … an
  Flugsicherung senden“ und sendet erst nach bestaetigtem `resume_mission`.

Nachbesserung Tracker v576 (Feldtest Luftstart/Teleport 20.10.2026):

- (In v577 zurueckgenommen) Vorlaufpunkt `VORLAUF` vor dem
  Unterbrechungspunkt fuer den Weltkarten-Luftstart.
- Nach jeder Wiederaufnahme 20 s Schonfrist: keine Komfort-Bewertung, keine
  Bank/G/Sinkraten/Aufsetz-Werte fuer Ladungs-/Pax-Stress, Bewegungspuffer
  fuer Pax-Kommentare pausiert (Einschwingen nach Teleport/Luftstart).
- EFB: „an Flugsicherung senden“ verschwindet auch bei verzoegerter
  Readiness-Projektion, sobald Live-Daten Flug zeigen (in der Luft, >= 40 kt).
- Web-App: Unterbrechungsbanner wie EFB mit „Mission neustarten“ und
  „Mission abbrechen“ (beide mit Rueckfrage); „Warte auf Tracker“ ist
  wegklickbar.
- `efb-web-assets/mission-resume-zone-map.js` ist jetzt im EXE enthalten
  (v573–v575 lieferten es nicht aus; die EFB-Zone fehlte dort).

Nachbesserung Tracker v577 (Weltkarten-Luftstart):

- Feldtest: MSFS uebernimmt den ersten Koordinatenpunkt eines Plans ohne
  Abflugplatz als Abflug, setzt dessen Startart aber auf
  „Start-/Landebahn“; der Spawn landet dann auf dem ersten weiteren
  Wegpunkt. `JS_FlightPlanRoute` hat kein Feld fuer die Startart (SDK).
- Der Vorlaufpunkt entfaellt wieder; Abflug ist `UNTERBRECHUNG`. Banner und
  Rueckmeldung sagen, in der Weltkarte beim Abflug „In der Luft“ zu waehlen.
  Rueckfall bleibt „An Unterbrechungspunkt versetzen“ im Cockpit.

Nachbesserung Tracker v578 (Feldtest v577, Workaround Luftstart):

- „In der Luft“ ist fuer einen per Flugplan gesetzten Abflugpunkt nicht
  waehlbar (nur fuer per Klick gesetzte Punkte). MSFS spawnt aber in der
  Luft am naechsten Wegpunkt nach dem Abflug. Der Export fuer die
  Flugsicherung (`airStart: true`) setzt deshalb einen Ersatzpunkt `ABFLUG`
  auf die Koordinate des Missions-Startplatzes (kein Flugplatz-Abflug),
  danach `UNTERBRECHUNG` als regulaeren Wegpunkt. Avionik ohne Ersatzpunkt.
- Banner-Texte gekuerzt („Restroute uebertragen“, „Restroute an Avionik“).
- Nach bestaetigter Uebertragung in der Weltkarte verschwindet der Knopf,
  bis sich Route (Revision) oder Lauf aendern.

Nachbesserung Tracker v579 (Feldtest v578, Luftstart geklaert):

- Feldtest: Als Weltkarten-Luftstart zaehlt immer der letzte Wegpunkt vor
  dem Ziel; ohne weitere Wegpunkte wird der definierte Punkt korrekt zum
  Startpunkt. Der Ersatzpunkt `ABFLUG` entfaellt.
- Der Luftstart-Export (`airStart: true`, `airStart: 'spawn-only'`) enthaelt
  nur `SPEICHERPUNKT` und den Zielflugplatz. Im Cockpit sendet „Route an
  Avionik“ den kompletten Missionsflugplan (Abflug, alle Wegpunkte, Ziel),
  den der Flug ohnehin braucht. Die fruehere Restroute-Ermittlung ueber den
  naechsten Abschnitt entfaellt; sie verwechselte bei Hin-/Rueckweg (POI,
  POI-Ketten, Rueckkehr-Missionen) die Abschnitte und liess den POI aus.
  Unterbrechung am Boden: Weltkarte bekommt ebenfalls den kompletten Plan.
- Begriffe: Weltkarten-Knopf „Speicherstand laden“ (Luft und Boden),
  Rueckmeldung „Speicherstand geladen.“, Cockpit-Knopf „Route an Avionik“.

Nachbesserung Tracker v580 (Feldtest v579, Luftstart bestaetigt):

- Fortsetzen ist der Normalfall: Es gibt keinen Knopf „Mission fortsetzen“
  mehr. Das erste gueltige Sample im laufenden Cockpit (Kamera 2–8, Sim
  laeuft, nicht pausiert, kein Slew) entscheidet (`decidedBy: 'cockpit'`),
  egal wo das Flugzeug steht; danach Wiederaufbau von Szenen/Zuladung und
  der Weg zum Speicherpunkt (Zone, Verweildauer wie bisher). „Bereit zum
  Fliegen“-Bildschirm und Weltkarte zaehlen nicht. Waehlbar bleiben nur
  Neustarten und Abbrechen (mit Rueckfrage).
- EFB Weltkarte: „Speicherstand laden“, Neustarten, Abbrechen. Cockpit:
  „Flugplan laden“ (kompletter Plan an die Avionik), Teleport „An
  Speicherpunkt versetzen“ (nur Luft-Zone), Neustarten, Abbrechen.
- Nach dem Erreichen der Zone: Bestaetigung „Speicherstand geladen“ (EFB
  30 s, mit „Flugplan laden“; App 8 s).
- Boden-Zone: Steht das Flugzeug schon innerhalb der Zone (z. B. am
  Startplatz, 1,5 NM), zeigt der Banner keinen „Zurueck“-Hinweis, nur
  „Mission laeuft gleich weiter“.

Nachbesserung Tracker v581 (Feldtest v580):

- Texte: „Mission wieder aufnehmen – Die laufende Mission wurde gespeichert.
  Moechtest du fortfahren?“ (EFB, `canLoadSave`); App/Toolbar: „… Zum
  Fortfahren den Flug im Simulator starten.“ Nach „Speicherstand laden“:
  „Speicherstand geladen – Flug jetzt starten.“; nach „Fliegen“ bis zum
  Neuaufbau: „Speicherstand wird geladen“.
- Die Bestaetigung „Speicherstand geladen“ schliesst sich, sobald „Flugplan
  laden“ den Plan an die Avionik gesendet hat.
- Debug-Log: `SIM_CAMERA_STATE from=… to=…` bei jedem Wechsel der
  Kameraansicht (z. B. `12=world_map`, `11=waiting`, `2=cockpit`) und
  `camera=…` an `MISSION_INTERRUPTION_DECISION` (aus der Release-Warteschlange).

Nachbesserung Tracker v582 (Luftstart-Hoehe):

- Der Luftstart-Plan traegt als Reiseflughoehe die Hoehe am Speicherpunkt
  (mindestens 500 ft AGL wie beim Teleport), immer auf die naechsten 100 ft
  aufgerundet (`zone.airStartAltFt` in der Projektion, `startAt.altFt` im
  Export). Ohne bekannte Hoehe bleibt die Missions-Reiseflughoehe. „Flugplan
  laden“ (Avionik) sendet weiter die Missions-Reiseflughoehe.
- Vermutung aus dem Feldtest: MSFS spawnt den Luftstart auf der
  Reiseflughoehe des Plans. Nachweis im Debug-Log:
  `MISSION_INTERRUPTION_BEGIN … altFt= aglFt= airStartAltFt=` und
  `MISSION_INTERRUPTION_REBUILT … altFt= aglFt= onGround= distanceNm= camera=`
  (erste Cockpit-Position nach „Fliegen“).

- Grenze: Ohne aufloesbares Ziel-ICAO waere der Zielpunkt selbst der letzte
  Wegpunkt; dann spawnt MSFS dort.

Offen / PC-Pruefung:

- Erledigt (Feldtest v579): MSFS uebernimmt den Luftstart-Plan ohne
  Abflugplatz; Spawn am letzten Wegpunkt vor dem Ziel.
- Erledigt (Feldtest 20.10.2026): Beim Beenden des Trackers verschwinden
  seine SimConnect-Objekte (beobachtet an der Homebase-Szene); nach einem
  Tracker-Neustart baut der Wiederaufbau sie neu, ohne Doppelungen.
- Erledigt (Feldtest v573): `Initial Position` fuer das Nutzerflugzeug im
  Flug (Teleport an den Speicherpunkt).

## Stable-Freigabe vom 09.10.2026

Auf ausdrücklichen Nutzerwunsch wird der geprüfte Origin-Stand vom 09.10.2026
(65394ba0ec0dab6be614244ed0eb4af1549d9a7e, Tracker v506) mit den gezielten
Release-Änderungen als Stable veröffentlicht. Tracker v507 führt die bereits
freigegebenen Rezepte in Stable und Alpha standardmäßig aus. Rezeptvalidierung,
Paritätsbereitschaft, Capability-Handshake und atomarer Authority-Commit bleiben
Voraussetzungen. Die frühere Alpha-/Opt-in-Beschränkung ist aufgehoben.

Desktop 1.6.13 ersetzt den bisherigen Opt-in durch
**Tracker-Missionslogik deaktivieren (nur Debug)**. Ein gesetzter Haken deaktiviert
die Logik erst nach einer Warnung; ein dauerhaft sichtbarer Hinweis fordert die
Rückkehr zum normalen Betrieb. Änderungen starten eine laufende Runtime neu;
nicht während einer laufenden Mission umschalten. Es gibt keinen automatischen
Authority-Wechsel eines begonnenen Runs.

Die alte Einstellung `aptMissionExecutionEnabled=false` wird beim Upgrade nicht
als bewusste Debug-Entscheidung übernommen. Erst die neue gespeicherte Einstellung
`missionExecutionDebugDisabled=true` schaltet aus. Die neue Prozessvariable
`VFR_MULTITOOL_MISSION_EXECUTION_DEBUG_DISABLED=1` ist der explizite Debug-Opt-out.
Ein altes `VFR_MULTITOOL_APT_EXECUTION=0` aus älteren Desktop-Versionen blockiert
den neuen Stable-Standard nicht mehr. Der IPC-Name bleibt kompatibel.

Die Routen-Capability `navigation.route.v1` steht ebenfalls in Stable bereit.
Nicht freigegebene Rezepte bleiben im bisherigen App-Pfad. Debug aus erzeugt
keine schreibenden Tracker-Missions-Capabilities.


## Lokaler Entwurf und bestätigter Missionswechsel (08.10.2026, vorbereitet)

Generieren erzeugt einen lokalen Entwurf in `ga_local_mission_draft_v1:PILOT`.
Dessen eigener IndexedDB-Speicher verdrängt keine Sicherung des angenommenen
Auftrags. Generieren und Szenenplanung beenden keine Tracker-Ausführung und
verändern weder den angenommenen Missionsslot noch dessen Pax-/Contract-Daten.
Während Generierung und Vorschau bleiben externe Missions-Restores, Missions-
Uploads, Runtime-Aktionen und Hintergrund-Snapshots gesperrt. Telemetrie bleibt
verfügbar; die alte Tracker-Ausführung läuft unabhängig weiter.

„Mission akzeptieren“ warnt vor dem Ersatz. Nach der vorhandenen Szenenplanung
wird zuerst das vollständige Cloud-Profil gelesen, dann der aktuelle Tracker-Lauf
über das bestehende Snapshot-Protokoll geprüft und gegebenenfalls mit bestätigtem
Abort beendet. Der alte Szenen-/Runtime-Zustand wird bereinigt. Mission und
Tracker-Seed ersetzen anschließend gemeinsam den Cloud-Missionsslot, mit genau
der gelesenen Revision. Logbuch und weitere Profilfelder bleiben unverändert.
Es gibt keinen ungeschützten Zwischen-Upload eines leeren Cloud-Profils.
Annehmen startet weder Mission noch Boarding; der bestehende Startablauf bleibt.

Ohne identifizierten Tracker (Relay allein reicht nicht) blockieren gespeicherte alte Laufstände weder Annahme noch Clear. Der revisionsgesicherte Cloud-Missionsslot wird ersetzt; der Tracker beendet und bereinigt den alten Lauf beim nächsten Start/Abgleich, bevor er die neue Mission lädt.

Ein Cloud-Lesefehler stoppt vor dem Abbruch. Fehlende Bestätigung eines erreichbaren Trackers stoppt
vor dem Upload. Ein später Revisionskonflikt kann nach dem Tracker-Abbruch
auftreten: Der vollständige Entwurf bleibt lokal überprüfbar, die veränderte
Cloud wird nicht überschrieben. Ein abgebrochener alter Lauf wird nicht verdeckt
neu gestartet. Bei deaktiviertem eingerichtetem Sync muss dieser vor der Annahme
aktiviert werden; ohne Pilot-ID ist eine ausdrücklich lokale Annahme möglich.

„Mission nicht annehmen“ entfernt nur den lokalen Entwurf und lädt anschließend
den angenommenen Tracker-/Cloud-Stand; bei fehlender Verbindung bleibt der zuvor
angenommene lokale Stand als Rückfall verfügbar. Clear warnt und verwendet den
bestätigten Ersatzablauf mit leerem Missionsslot/Seed. Ein fehlgeschlagener Clear
verwirft keinen bestehenden Entwurf. Offline-Geräte werden nicht unmittelbar
fern-gelöscht; sie erhalten den neuen Cloud-Stand über den bestehenden Sync.

Jede Generierung erhöht weiterhin einen Token. Asynchrone Restore-Antworten prüfen
ihn nach Wartezeiten erneut. Die frühere lokale Vorrang-/Konflikt-Auswahl wird
hierdurch ersetzt. Der Marker für angenommene mission-only Updates bleibt nur
zur Wahrung anderer Cloud-Profildaten; er entscheidet nicht über Restore-Authority.
Automatische Updates lesen ebenfalls das aktuelle Profil und verwenden CAS.

## Periodische RAM-Sicherung, Alpha v428 (17.09.2026)

Diese Regel ersetzt fuer den Missions-Kindprozess die oben beschriebenen
synchronen Dateischreibvorgaenge vor jedem Commit. Die fachliche Authority lebt
im RAM. Ein erfolgreiches Intent-ACK bestaetigt den RAM-Commit, nicht bereits
seine Sicherung auf Platte. EFB/Relay erhalten weiterhin aktuelle RAM-Projektionen.

Ein einzelner asynchroner Writer sichert bei Aenderungen alle fuenf Sekunden den
aktuellen Gesamtzustand einschliesslich Manifest, Effekten, Authority und Journal.
Weitere Klicks verschieben den Takt nicht. Waehrend einer langsamen Speicherung
werden keine alten Sicherungen aufgereiht; der neueste Stand bleibt als dirty
markiert. Temp-Datei und anschliessendes Rename erhalten bei Fehlern die vorige
lesbare Sicherung. Fehler blockieren keine Cargo-Aktion; der naechste Takt
versucht den aktuellen Stand erneut. Normaler Shutdown flusht mit der bestehenden
begrenzten Prozesswartezeit. Ein harter Abbruch kann seit der letzten erfolgreichen
Sicherung bestaetigte Aenderungen verlieren. Fuenf Sekunden sind das Zielintervall,
keine Garantie bei blockiertem Loop, langsamer Platte oder Schreibfehlern.

JSON-Capture erfolgt konsistent ohne await einmal je Sicherung im Missionsloop;
die Datei-I/O danach asynchron. JSON-Aufbereitung kann daher weiterhin periodische
CPU-Spitzen verursachen. Die reine Disk-Rollback-Gesamtkopie pro Execution-Event
entfaellt in diesem Modus. Validierung, Replay-Grenzen und semantische Guards
bleiben erhalten. Standalone-/Legacy-Authority ohne Worker bleibt unveraendert.

Beim Neustart ersetzt Cargo-Recovery offene historische Cargo-Objektwirkungen
durch den aktuellen gespeicherten Sollzustand. Beim ersten gueltigen Sim-Stand
werden geladene Objekte entfernt, ausgeladene an gespeicherten Koordinaten
wiederhergestellt (ohne Koordinaten am aktuellen Standort) und anstehende
Start-/Pickup-Fracht in der passenden Phase aufgebaut. Payload wird anhand des
aktuellen Manifests abgeglichen. Diese Projektion aendert das Manifest nicht und
loest keine neuen Cargo-Sprachansagen aus. PAX und andere Missionswirkungen
behalten ihre vorhandene Recovery. Neue Klicks verwenden dieselbe Originalqueue
und koennen einen aelteren Recovery-Sollzustand abloesen. Simulatorfehler bleiben
best effort und werden protokolliert; es gibt kein neues blockierendes Recovery-ACK.

`MISSION_PROCESS_COST.persistence` meldet mode, intervalMs, revision,
savedRevision, dirty, writing, lastSavedAt und Kosten/Fehler. `MISSION_CHECKPOINT_ERROR`
zeigt Sicherungsfehler; `MISSION_CARGO_CHECKPOINT_RECOVERY` und
`MISSION_CARGO_RECOVERY_ACK` dokumentieren den Abgleich.


## Prozessgrenzen korrigiert, Alpha v426 (17.09.2026)

v425 startete den gepackten Kindprozess mit nur `--mission-worker`. pkg setzt
beim Kindstart `PKG_EXECPATH` und erwartet dann einen expliziten Skripteinstieg;
das Flag wurde als Dateipfad behandelt. Jetzt startet `fork` stets `tracker.js`
mit dem Worker-Flag. Der Fehler wurde mit pkg/Node18 als gepacktes ARM64-Programm
reproduziert und der korrigierte Start inklusive Authority-Schreibzugriff und
Shutdown erfolgreich ausgefuehrt. Windows-MSFS bleibt separat zu testen.
Worker-stderr und Initialisierungsfehler werden im Tracker-Debuglog erfasst.

Die POI-Textbestaetigung wartet jetzt auf die asynchrone Authority-Antwort;
Revision lesen und Text speichern erfolgen gemeinsam im Worker. TTS startet
erst nach erfolgreichem Commit und nicht nach zwischenzeitlichem Abbruch.
Voice-IPC besitzt ein Budget oberhalb der bestehenden Generation-/Playback-
Fristen; normale Anfragen behalten 30 Sekunden. Das vermeidet einen neuen,
kuerzeren Transportabbruch mitten in einem gueltigen Sprachablauf. Bei Detach
wird Payload im Elternprozess einmal abgebrochen; kein zweiter Rueckaufruf an
eine bereits ungueltige Verbindung. Ein toter Worker meldet Sim-Anbindung false.


## Eigener Missionsprozess, Alpha v425 (17.09.2026)

Bei aktivierter experimenteller Ausfuehrung laufen Authority, Runtime,
Effektplanung, Cargoqueue und persistente Missions-/Fluglog-Verwaltung in
einem lokalen Kindprozess mit eigener Node-Hauptschleife. Der Tracker startet
hierfuer dieselbe EXE mit `--mission-worker` und privatem IPC. Keine separate
Node-Installation. Der Worker-Einstieg liegt vor Authentifizierung, Konsole,
HTTP und SimConnect. Ohne experimentelle Ausfuehrung bleibt der bisherige Pfad.

Der Hauptprozess behaelt SimConnect, Szenen-/Payload-Simulatoradapter,
Voice-Ausgabe, EFB-HTTP und Relay. Die fachlichen Core-Module und die originale
Cargoqueue bleiben erhalten. Nur der Missionsprozess schreibt die Authority-
Datei. Im Hauptprozess liegt eine Lesekopie, deren Updates vor der zugehoerigen
Antwort und vor einem Simulatorauftrag ankommen. Mutationen, Validierung und
Dispatch-Journal laufen asynchron ueber IPC. Die UI wartet weiterhin auf die
fachliche Annahme; keine optimistische lokale Manifestmutation.

Ein Telemetrieaufruf darf unterwegs sein, ein aktueller Folgewert wird
vorgehalten. Motionbuffer-Samples werden separat bis 512 Eintraege gepuffert;
Ueberlaeufe sind im Status sichtbar. Objektdeltas vermeiden das wiederholte
Senden unveraenderter Bundle-Felder; Arrays werden als Einheit ersetzt.
IPC-Aufrufe sind begrenzt und haben ein Timeout ohne automatische Wiederholung.
Gegenseitige Aufrufe werden nicht hinter einem wartenden Promise serialisiert:
Ein Simulatorauftrag kann sein Journal beim Missionsprozess bestaetigen,
waehrend dieser auf das Simulatorergebnis wartet.

Verbindungsgenerationen verwerfen alte Simulatorcallbacks. Alte Bridge-Handles
koennen keine neue Verbindung abmelden. Nach Worker-Abbruch werden offene
Aufrufe abgelehnt; lokale EFB-Endpunkte bleiben erreichbar. Kein automatischer
Worker-Neustart und kein blindes Wiederholen unbestaetigter Befehle. Ein
Tracker-Neustart verwendet die bestehende persistente Recovery. Regulaeres
Beenden flusht den Zustand mit begrenzter Wartezeit fuer den Kindprozess.

Diagnose: `MISSION_PROCESS_READY` (PIDs), `MISSION_PROCESS_INTENT` (Rundlauf),
`MISSION_PROCESS_WORK` (Bearbeitung inkl. Zustandsuebertragung),
`MISSION_PROCESS_LOOP` (Worker-Verzoegerung), `MISSION_PROCESS_EXIT`.
Die bisherigen Hauptprozess-/SimConnect- und Cargo-Marker bleiben erhalten.

206 Tests erfolgreich, einschliesslich echtem Kindprozess ueber den Tracker-
Einstieg, Handoff, Simulator-Rueckaufruf, Reset, Recovery, Verbindungswechsel,
Abbruch und lokalem EFB-HTTP bei per SIGSTOP angehaltenem Worker. Der
Windows-/MSFS-Feldvergleich bleibt erforderlich: Prozessisolation beseitigt
keine teure Arbeit innerhalb der Missionslogik selbst.


## Cargo-Ausfuehrung nach Original-App-Modell (17.09.2026)

Die fachliche Referenz bleibt `mission-cargo-core.js` mit dem bereits von App
und Tracker verwendeten `mission-manifest-core.js`. Die originale sichtbare
Objektsteuerung (Queue, Flush, ACK, Cancel) wird durch
`tools/extract-cargo-visual-queue.cjs` browserunabhaengig extrahiert; der Build
prueft Quellgleichheit. Eingefrorene Referenz: Tracker-Fixture
`standalone-cargo-visual-queue-v423.txt`. Identische Klickfolgen und spaete ACKs
werden gegen den Originalcode verglichen. Auch die Original-App hat 180 ms
Debounce; dieser Wert ist kein alleiniger Erklaerungsgrund fuer die Regression.

Nach einem gueltig persistierten Cargo-Intent startet der Tracker seine neuen
Objektaktionen unmittelbar, ohne auf den allgemeinen Effekt-Drain zu warten.
Die Originalqueue fasst pro Objekt den gewuenschten Zustand zusammen und wartet
nicht auf vorherige Simulator-ACKs. Objektrevisionen verhindern, dass spaete
Spawns neuere Loeschauftraege rueckgaengig machen. Allgemeiner Drain und direkter
Start teilen dieselben Dispatch-Reservierungen und Wiederanlauf-Effekte.
Payload und Voice bleiben unabhaengige Hintergrundarbeiten. Keine zweite
fachliche Authority und keine optimistische Manifestmutation in App/EFB.

Die komplette Authority-Persistenz bleibt vor Bestaetigung erhalten. Deshalb
ist mit dieser Umstellung keine garantierte Millisekunden-Latenz behauptet.
`MISSION_CARGO_DIRECT` trennt Commit und Start, `MISSION_CARGO_VISUAL` misst
die reale Wartezeit der Originalqueue. Windows-/MSFS-Vergleich bleibt noetig.


Für die Übertragung weiterer Missionsfamilien: [Tracker-Migrationsleitfaden](Tracker%20Mission%20Migration%20Guide.md) mit APT-/POI-Erfahrungen, Pflichtmatrix und Freigabegates.

Stand: 20.08.2026

Dieses Dokument ist der verbindliche Ziel- und Migrationsvertrag fuer die
Missionsausfuehrung. Es ergaenzt die fachlichen Ablaeufe aus
`Mission Flow Reference.md` und die Transportarchitektur aus
`EFB-Tracker-Architecture.md`.

Bei einem Widerspruch zwischen einer experimentellen Tracker-Implementierung
und dem heute sichtbaren Verhalten der Web-App gilt bis zum abgeschlossenen
Paritaetsnachweis die Web-App als Referenz. Die Migration darf bestehende
Missionsregeln nicht ungefaehr nachbilden oder durch vereinfachte Ersatzregeln
ersetzen.

## 1. Ziel in einem Satz

Der Tracker ist das Hirn der laufenden Mission; Web-App, EFB und Toolbar-Panel
sind gleichberechtigte Interfaces fuer genau denselben autoritativen Zustand.

Das bedeutet insbesondere:

- Der Tracker misst Telemetrie, Zonen und Zeiten und entscheidet ueber
  Phasenuebergaenge, Cargo, Pax, Boarding, Deboarding, Voice und Abschluss.
- App, EFB und Panel zeigen denselben Zustand, dieselben Texte, Banner, Labels,
  Aktionen und Blockierungsgruende.
- Ein Client sendet nur eine Benutzerabsicht. Er veraendert keinen fachlichen
  Zustand optimistisch und entscheidet nicht selbst, ob die Aktion erlaubt ist.
- Erst ein akzeptierter Tracker-Intent und der danach verteilte Snapshot
  veraendern alle offenen Interfaces.
- Es gibt pro Missionslauf genau eine Ausfuehrungsautoritaet.

## 2. Verhaltensreferenz und Gleichheitsforderung

Die ausgereifte Web-App ist die Referenz fuer:

- Missionsphasen, Unterphasen, Gates und Sonderfaelle
- Manifest, Cargo-, Equipment- und Pax-Zustaende
- Signaturen und deren Invalidierung
- Boarding-, Deboarding-, Pickup-, Handoff- und Farewell-Reihenfolge
- Szenenbefehle, Animationen, Timings und ACK-Folgen
- Voice-Trigger, Prioritaet, Abbruch und Duplikatunterdrueckung
- sichtbare Banner, Dialoge, Buttons, Labels, Hinweise und Fehlermeldungen
- Restore, Reload, Abschluss, Abbruch und Sackgassen-Recovery

"Paritaet" bedeutet nicht nur dieselbe grobe Phase. Bei identischen Eingaben
muessen App- und Tracker-Ausfuehrung dieselben fachlichen Ergebnisse erzeugen:

1. identischer normalisierter Missionszustand,
2. identischer Manifest- und Pax-Zustand,
3. identische erlaubte Aktionen und Blocker,
4. identisches kanonisches UI-Modell,
5. identische deklarative Szenen- und Voice-Effekte,
6. identische Reihenfolge der fachlichen Ereignisse,
7. identisches Verhalten bei Reload, Wiederholung und Fehlern.

Die vorhandenen experimentellen Dateien `mission-execution-core.js`,
`tracker-mission-execution-runtime.js` und die Tracker-EFB-Projektion sind ein
Migrationsprototyp, nicht die neue fachliche Wahrheit. Wo sie das App-Verhalten
nur reduziert oder angenaehert abbilden, werden sie gegen extrahierte
App-Logik ersetzt oder erweitert. Ein bestehender Tracker-Test allein beweist
keine App-Paritaet.

## 3. Zwei klar getrennte Betriebsarten

Die Betriebsart wird vor der ersten fachlichen Mutation eines Runs bestimmt
und danach fuer diesen Run nicht still gewechselt.

### 3.1 Legacy-/Web-Authority

Wenn die Tracker-Ausfuehrung nicht freigegeben ist:

- bleibt die bestehende Missionslogik in der App aktiv,
- bleiben deren bisherige Trigger, Cargo-, Pax-, Voice- und UI-Ablaufe aktiv,
- bewirbt der Tracker keine schreibende Mission-Intent-Capability,
- fuehrt der Tracker keine Missions-State-Machine und keine daraus
  resultierenden Effekte autoritativ aus,
- darf ein Shadow-Vergleich nur beobachten und protokollieren,
- darf EFB/Panel keine zweite Missionsautoritaet erzeugen.

Dieser Pfad ist ein Kompatibilitaetsvertrag. Arbeiten am Tracker-Pfad duerfen
ihn nicht sichtbar oder fachlich veraendern.

### 3.2 Tracker-Authority

Nur wenn alle Gates erfuellt sind, darf ein APT-Run an den Tracker uebergeben
oder dort aus einem freigegebenen Cloud-Seed gestartet werden:

1. Tracker-Kanal ist `alpha`.
2. Die EXE-Einstellung "Experimentelle APT-Missionsausfuehrung" ist aktiv und
   startet den Tracker mit `VFR_MULTITOOL_APT_EXECUTION=1`.
3. Der Tracker bewirbt die erforderliche versionierte Intent-Capability.
4. Das Missionsrezept ist fuer diese Ausbaustufe explizit freigegeben.
5. Seed, Schema und Effektplan sind vollstaendig und gueltig.
6. Eine App-Uebergabe hat Prepare und Commit atomar bestaetigt, oder der
   Tracker hat den Cloud-Run atomar selbst angelegt.

Ab diesem Zeitpunkt gilt fuer den gesamten Run:

- Nur der Tracker mutiert Mission, Manifest, Pax und Effektzustand.
- Die App stoppt ihre fachlichen Detektoren und Seiteneffekte fuer diesen Run.
- App, EFB und Panel senden ausschliesslich revisionsgebundene Intents.
- Ein fehlgeschlagener Intent faellt nicht lokal auf alte App-Logik zurueck.
- Ein Tracker-Ausfall fuehrt in einen sichtbaren Wiederaufnahmezustand, nicht
  zu einer zweiten Autoritaet.
- Rueckkehr zu Web-Authority ist nur vor dem ersten Tracker-Execution-Event
  als expliziter Rollback oder nach einem abgeschlossenen/abgebrochenen Run
  zulaessig.

### 3.3 Gate-Matrix

| Tracker | EXE-Schalter | Rezept/Handshake | Autoritaet | Verhalten |
|---|---:|---|---|---|
| Stable | beliebig | beliebig | App | bisheriger App-Ablauf |
| Alpha | aus | beliebig | App | bisheriger App-Ablauf |
| Alpha | an | Capability fehlt | App | kein teilweiser Tracker-Modus |
| Alpha | an | Rezept nicht freigegeben | App | bisheriger App-Ablauf |
| Alpha | an | Handoff/Seed ungueltig | App | unveraendert bleiben, Fehler protokollieren |
| Alpha | an | APT freigegeben und Commit erfolgreich | Tracker | App/EFB/Panel sind Interfaces |

Der Schalter ist kein Schalter fuer einzelne Buttons. Er aktiviert nur die
Moeglichkeit einer atomaren Tracker-Authority. Es darf keinen Zustand geben,
in dem beispielsweise Cargo vom Tracker, Voice von der App und der
Missionsabschluss wieder von beiden ausgefuehrt werden.

### 3.4 Explizites Ersetzen und Hard-Lock-Recovery

Ein bewusst vom Benutzer ausgeloester App-Befehl `Clear`, `Reset` oder
`Neue Mission erstellen` darf einen aktiven Tracker-Run aushebeln, aber nicht
lokal daran vorbeischreiben. Die App fuehrt dafuer eine atomare Kette aus:

1. Benutzer bestaetigt den Verlust des laufenden Missionsfortschritts.
2. Die App sendet den revisionsgebundenen Tracker-Intent `abort_mission`.
3. Falls der Run die Sim-Zuladung geschrieben hat, versucht der Tracker die
   gespeicherte Payload-Baseline wiederherzustellen. Seit v423 ist dies beim
   expliziten Benutzer-Reset best effort: Lesen/Readback erhalten jeweils
   1200 ms Frist. Bei Fehlern werden die bekannten Standard-Payloadstationen
   (ohne bekannte Anzahl maximal 20) einmal auf 0 gesetzt. Auch ein Fehler
   dieses Versuchs blockiert den Reset nicht; er wird als Warnung protokolliert.
   Ohne Simulator wird die Payload-Bereinigung uebersprungen. Ein unbestaetigter
   Nullsetzversuch gilt nicht als erfolgreich verifizierte Wiederherstellung.
4. Der Tracker bereinigt danach alle Simulator- und Szeneneffekte dieses Runs.
5. Nach erfolgreicher Szenenbereinigung (Payload-Warnungen sind erlaubt) markiert er den Run als `aborted`, gibt
   die Authority frei und verteilt die neue Revision.
6. Bei `Clear` oder Missionsersetzung verwirft die App danach ihren lokalen
   Missions-, Runtime-, Cargo-, Pax- und Briefingzustand. Bei `Reset` verwirft
   sie nur Laufzeitfortschritt und missionsspezifische Zuladung; Auftrag und
   Briefing bleiben als geplanter Neustart erhalten.
7. Erst danach darf Clear/Reset enden, der geplante Reset-Seed erneut
   veroeffentlicht oder die Erzeugung der neuen Mission begonnen werden.

Für den ausdrücklich bestätigten EFB-/Toolbar-Reset ergänzt Tracker v552 den
lokalen Zusatz `payload.resetToPlanned: true` am bestehenden `abort_mission`.
Nur authentifizierte EFB-/Toolbar-Controller können diesen Neustart anfordern.
Nach derselben Bereinigung schreibt der Tracker den alten abgebrochenen Lauf
und einen neuen geplanten Lauf mit frischer Run-ID atomar. Auftrag und Recipe
bleiben erhalten; Ladung, Signatur, Flug- und Aufgabenfortschritt werden
zurückgesetzt, geerbte Bordausrüstung bleibt erhalten. Dies benötigt weder eine
geöffnete Web-App noch einen Cloudabruf und löst keine Vorbereitung oder
Simulatorbeladung aus. Normales Abort/Clear und der Web-Resetpfad bleiben
unverändert. Bei fehlgeschlagener Bereinigung oder Persistenz gibt es keinen
bestätigten Reset; der bisherige Authority-Stand bleibt erhalten.

Falls ein bereits terminaler Run aus einem Fehlerfall noch eine unaufgeraeumte
Missionszuladung im Simulator hinterlassen hat, uebernimmt der erste
Payload-Sync eines kompatiblen Ersatz-Runs dessen privat persistierte
Vor-Missions-Baseline. Er schreibt daraus direkt das neue Manifest; alte
Missionsfracht wird daher ersetzt und nicht als neue Baseline mitaddiert.
Persoenliche beziehungsweise persistente Bordausruestung bleibt Teil dieser
Baseline. Bei abweichendem Flugzeug, Payload-Adapter oder Station-Layout wird
die alte Baseline aus Sicherheitsgruenden nicht uebernommen.

Schlaegt Abbruch, Szenenbereinigung oder Authority-Freigabe fehl, wird keine
neue Mission erzeugt und der bestehende Run bleibt sichtbar wiederholbar. Der
Benutzer muss die urspruengliche Aktion nach einem erfolgreichen Abbruch nicht
ein zweites Mal anklicken.

Ein normaler Browser-/App-Seitenreload ist kein Clear-Befehl. Er verbindet das
Interface wieder mit dem laufenden Tracker-Run und darf die Mission nicht
automatisch abbrechen. Nach dem Reload bleiben die ausdruecklichen Clear-,
Reset- und Neue-Mission-Aktionen als Recovery verfuegbar.

### 3.5 Lokaler Desktop-Hard-Reset

Der Tracker-Desktop darf fuer einen festgefahrenen **Tracker-authoritativen**
APT-Run einen separat bestaetigten Hard-Reset anbieten. Er ist kein zweiter
fachlicher Resetpfad: Er sendet intern zuerst denselben `abort_mission` mit
Payload-Restore und Szenenbereinigung. Nur nach dessen Erfolg entfernt er den
lokalen Authority-LastRun, Effect-/Shadow-Recovery und die zugehoerige
Tracker-Projektion; Flightlog und die Cloud-Mission der App bleiben erhalten.
Nach erfolgreicher Bereinigung gibt der explizite Desktop-Reset die konsumierte
Cloud-Aktivierung dauerhaft erneut frei. Erst nach Aufheben der Reset-Sperre
liest der Tracker den aktuellen Cloud-Slot neu ein und uebernimmt ihn wieder
als `planned`, ohne Boarding oder Missionsstart. Auch bei unveraenderter
Cloud-Revision ist kein erneuter App-Push notwendig. Bei Netzausfall bleibt
die Freigabe ueber Neustarts erhalten; der regulaere Poll wiederholt den
Abgleich. Cloud-Wechsel und Loeschungen behalten Vorrang. Normales Abbrechen
oder Abschliessen gibt keine konsumierte Aktivierung erneut frei.
Ist die sichere
Bereinigung nicht moeglich, bleibt der Run erhalten und der Desktop meldet den
Blocker statt ihn gewaltsam zu verwerfen. Der Endpunkt ist ausschliesslich an
Loopback gebunden und durch ein pro Trackerprozess erzeugtes Desktop-Token
geschuetzt; weder App noch EFB erhalten dieses Token.

Validierung des Reset-Fixes (Tracker v541, 15.10.2026): 79 Cloud-/Reset-/
Checkpoint-/Loopback-Regressionstests bestanden. Isolierter Windows-x64-Build
mit pkg/Node 18 und `--no-bytecode --public --public-packages '*'`, weil die
Intel-Fabricator-Runtime auf dem Build-Mac nicht startet. Zusaetzlicher
ARM64-Paketstart: `MISSION_PACKAGED_PROCESS_SMOKE_OK`, Worker-Exit 0.
Windows-/MSFS-Feldtest bleibt offen; Bereitstellung ausschliesslich Alpha.

## 4. Verantwortungsgrenzen im Tracker-Modus

### 4.1 Tracker: fachliche Autoritaet

Der Tracker besitzt und persistiert:

- `missionId`, `runId`, Rezept, Phase, Unterphase und monotone Revision,
- alle Flug-, Zonen-, Dwell-, Stillstand- und Timing-Fakten,
- das vollstaendige Manifest mit Cargo, Equipment, Pax und Signaturen,
- alle erlaubten Aktionen und Blockierungsgruende,
- laufende Operationen mit stabiler `operationId`,
- deklarative Szenen-, Payload-, Voice- und Abschluss-Effekte,
- Effect-Dispatch und ACK-/Fehlerzustand,
- Wiederaufnahmeinformationen und bereits verarbeitete Command-/Event-IDs,
- das kanonische UI-Modell fuer den aktuellen Snapshot.

Der Tracker validiert jeden Intent gegen Sitzung, Mission, Run, erwartete
Revision, aktuelle erlaubte Aktionen und einen stabilen `commandId`. Eine
wiederholte Anfrage ist idempotent; eine veraltete Revision mutiert nichts.

### 4.2 App, EFB und Toolbar-Panel: Interfaces

Die Interfaces duerfen:

- Tracker-Snapshots darstellen,
- Dialoge oeffnen und schliessen,
- Karte, Zoom, Scrollposition und Host-Lifecycle lokal verwalten,
- eine Benutzerabsicht mit aktueller Revision senden,
- den lokalen Audio-Playback-Owner waehlen und Audio wiedergeben,
- Busy-, Fehler- und Reconnectzustand darstellen.

Sie duerfen nicht:

- Missionsphasen oder Manifeststatus direkt setzen,
- Zonen, Zeiten oder Erfolg selbst bewerten,
- nach einem Timeout lokal eine Aktion als erfolgreich behandeln,
- Boarding, Deboarding, Voice oder Missionsabschluss doppelt ausloesen,
- Trackerzustand mit einem aelteren lokalen Snapshot ueberschreiben.

## 5. UI-Vertrag

Die Migration ist kein UI-Redesign. Die bestehende App definiert den
fachlichen Inhalt und das Verhalten der sichtbaren Oberflaeche:

- Texte und Schreibweise,
- Button- und Bannerlabels,
- Reihenfolge und Gruppierung von Aktionen,
- sichtbar, verborgen, aktiv, deaktiviert und busy,
- Statuszeilen, Hinweise und Fehlermeldungen,
- Verlade-Manager, Missionsfenster und Kartenbanner,
- visuelle Boarding-/Deboarding- und Fortschrittsdarstellung.

Dafuer wird eine reine gemeinsame Presentation-Funktion aus der vorhandenen
App extrahiert:

```text
authoritativer MissionState + FlightView + OperationState
                         |
                         v
             kanonisches MissionUiModel
                         |
              +----------+----------+
              |          |          |
             App        EFB       Toolbar
```

Im Web-Authority-Modus berechnet die App dieses Modell lokal. Im
Tracker-Authority-Modus berechnet der Tracker dieselbe Funktion und verteilt
das Ergebnis. Die Hosts rendern das Modell mit gemeinsamen Komponenten und
Textressourcen. Nur responsive Abmessungen, Fenster-Chrome, Fokus und
Host-Navigation duerfen abweichen.

Ein UI-Modell enthaelt mindestens:

- aktuellen Banner oder `none`, inklusive Prioritaet und Aktion,
- Missions- und Verlade-Dialogzustand,
- geordnete Action-IDs mit exakt aufgeloesten Labels,
- Cargo-/Pax-Zeilen mit Status und Bedienbarkeit,
- Signaturstatus und erlaubte Signaturaktion,
- Busy-Operation und sichtbaren Fortschritt,
- stabile Fehlercodes und deren kanonische sichtbare Texte,
- Voice-/Playbackstatus.

Rohfehler wie `mission_manifest_unload_not_allowed` duerfen nicht direkt als
Benutzertext erscheinen. Sie werden durch den gemeinsamen Textkatalog in die
bisherige sichtbare App-Meldung uebersetzt.

## 6. Cargo-, Pax- und Signaturvertrag

Das bestehende App-Manifest bleibt die fachliche Referenz. Vor der
Tracker-Freigabe wird sein vollstaendiges Schema dokumentiert und extrahiert:

- alle Itemtypen, Statuswerte und Pflichtfelder,
- Pickup- und Delivery-Rollen,
- Required-, Equipment- und Handoff-Semantik,
- Pax-Gruppengroesse, Sitz-/Payloadzuordnung und Gewicht,
- Condition, Lost, Dropped und missionsspezifische Folgen,
- Departure-, Pickup- und Arrival-Signatur,
- jede Aenderung, welche eine bestehende Signatur invalidiert,
- exakte Gates fuer Load, Start, Pickup, Unload, Farewell und Close,
- Migration und Restore alter Manifestversionen.

Jeder Item-Klick ist ein Intent. Der Tracker akzeptiert oder verwirft die
gesamte Transition atomar und sendet danach das neue Manifest. Alle offenen
Clients zeigen dieselbe Revision; keiner toggelt ein Item zunaechst lokal.

## 7. Boarding, Deboarding und Szeneneffekte

Die bestehenden Sequenzen aus App, Szenen-Buildern und Trackerhandlern werden
nicht neu erfunden. Sie werden als versionierte Effekt-Rezepte extrahiert und
mit Golden Tests gesichert. Der Vertrag umfasst mindestens:

- Spawn-/Door-/Target-Punkte und alle Fallbacks,
- Einzel- und Gruppen-Pax,
- Personen-, Cargo- und Fahrzeugmodelle,
- Gehgeschwindigkeit, Stagger, Wartezeiten und Final Hold,
- Tuer oeffnen, halten und schliessen,
- Cargo-Aufnahme, Entfernung, Uebergabe und Rueckgabe,
- Farewell-Gate vor Deboarding,
- Cue-Stufen und Voice-Koordination,
- Busy, Noop, Fehler, Timeout, Neustart und ambiges ACK,
- Zeitpunkt, zu dem der fachliche Pax-/Cargo-Status wirklich wechselt.

Der Mission Core erzeugt einen deklarativen Effekt. Nur der Tracker fuehrt den
Simulator-Effekt aus. Der fachliche Zustand schreitet erst an der im heutigen
App-Ablauf vorgesehenen ACK-Stufe fort.

### 7.1 Boarding-Punkte nach dem Szenenaufbau verschieben (seit Tracker v638)

Die App friert Spawn-, Cargo- und Boarding-Punkte des Flugzeug-Presets beim
Missionsstart in den Effektplan ein (`scene.prepare`, `scene.boarding`,
`scene.deboarding`, `manualPassengerCommands`, `cargoPlacement`). Unter
Tracker-Authority lehnt der Tracker eigene Szenenbefehle der App ab
(`mission_execution_authority_tracker`); Preset-Editor, „Szene neu setzen“ und
der Marker-Schalter liefen deshalb ins Leere (Feldbefund 15.11.2026).

- Tracker meldet `mission.boarding-layout.v1`. Die App schickt dann jede
  Aenderung im Boarding-Editor als Intent `update_boarding_layout`
  (`payload.layout`, `markers`, `respawn`), entprellt.
- Flugzeugwechsel (seit Tracker v756): Gehoert das Layout zum in der App
  gewaehlten Flugzeug, traegt es `adoptAircraft: true`. Der Tracker uebernimmt
  dann `aircraftSlot`, `aircraftName` und `doorProfile` samt Punkten in die
  laufende Mission; die App schickt das auch direkt beim Presetwechsel. Ein
  fremdes, nur angesehenes Preset bleibt `boarding_layout_aircraft_mismatch`;
  die Antwort nennt das Missionsflugzeug, und eingeschaltete Marker stehen
  trotzdem an dessen Punkten. Bordausruestung im Manifest bleibt unberuehrt.
- Seit Tracker v763 im Stillstand immer erlaubt (User 28.12.2026). Sobald
  Boarding begonnen hat oder Ladung bewegt ist, verlangt der Tracker am Boden
  hoechstens 2 kt (sonst `boarding_layout_not_stationary`), speichert die
  Punkte fuer alle folgenden Schritte und baut die Startszene **nicht** neu auf
  (`scene: 'kept'`), sonst stuenden Verladene wieder draussen. Laufende
  Laufwege behalten ihren Weg. Nur ein Flugzeugwechsel bleibt dann gesperrt
  (`boarding_layout_locked` / `boarding_layout_cargo_moved`). Bush-Pickup ohne
  Startszene: `boarding_layout_not_supported`.
- `tracker-mission-boarding-layout-core.js` ersetzt nur Positionen:
  wartende Boarder (am Spawnpunkt) und Cargo-Objekte werden um die Differenz
  verschoben, Wege/Punkte in Boarding, Deboarding und manuellen Pax-Rezepten
  ersetzt. Figuren, Fahrzeug, Titel, Manifest und Zeiten bleiben unveraendert.
  Der Authority-Kern speichert den Plan (`boardingLayoutRevision`, neue
  Run-Revision), ein Tracker-Neustart behaelt ihn.
- Steht die Startszene schon, baut die Laufzeit sie ueber den Recovery-Pfad
  neu auf (keine neuen Effekte im Ausfuehrungszustand).
- Marker (Pylonen `Cone_Medium` an jedem Wegpunkt) sind eine Tracker-Vorschau
  `<sceneId>-boarding-markers` mit der Run-`missionId`; `start_boarding` raeumt
  sie ab, seit v763 auch das Losrollen (danach im Stillstand wieder
  einblendbar), Missionsende/Abbruch ueber die normale Run-Aufraeumung.
- Aeltere Tracker ohne Faehigkeit oder getrennter Tracker: die App speichert
  nur das Preset und sagt das im Editor.

## 8. Voice-Vertrag

Im Tracker-Modus entscheidet nur der Tracker ueber Voice-Trigger und Queue.
Die aus der App zu extrahierende Policy umfasst:

- Trigger und Voraussetzungen,
- Persona, Kontext und aufgeloesten Text,
- Prioritaet, Deduplizierung und Cancellation-Epoch,
- Preload, Fallback und spaete TTS-Antworten,
- Boarding-/Farewell-/Deboarding-Gates,
- genau einen Playback-Owner pro Effekt.

Ein aufgeloester Voice-Auftrag erhaelt eine stabile `effectId` und wird
persistiert. Mehrere Interfaces duerfen ihn sehen, aber nur das als
"Audio auf diesem Geraet abspielen" ausgewaehlte Interface gibt ihn wieder.
Ein Ownerwechsel erzeugt keine zweite Synthese und keinen zweiten
Missionsfortschritt.

### 8.1 Pax-Aufgaben (seit Tracker v705 Alpha)

Geplante Pax-Aufgaben (`docs/Pax Tasks.md`) gehören allein dem Tracker:
- Prüfung, Speicher, Fälligkeit und Werkzeuge laufen im Missionsprozess, der Antwortzug mit Gemini im Hauptprozess.
- Der Antwortzug legt Aufgaben per IPC `paxTaskApply` an, das Standby-Tuning läuft per `tunePaxRadio`.
- Der Speicher liegt pro Lauf in `pax-notes/pax-tasks.json`.
- App und EFB zeigen nichts davon an und entscheiden nichts.
- Der Pax bedient im Cockpit nur den Standby-Kanal von COM, und zwar über denselben `radio_tune`-Pfad wie die
  UI. Alles andere lehnt er ab.

## 9. APT als erster vertikaler Schnitt

Die erste Tracker-Authority umfasst nicht nur einen Teil des APT-Ablaufs,
sondern einen vollstaendigen, einfachen A-nach-B-Run:

1. geplante Cloud-Mission erkennen und vorbereiten,
2. Szene vorbereiten,
3. Verlade-Manager mit Cargo, Pax und Departure-Signatur,
4. Boarding und Load-Confirm,
5. Mission starten und Airborne erkennen,
6. APT-Ankunft, Touchdown und Ground-Still erkennen,
7. Unload, Pax-Deboarding, Arrival-Signatur und Farewell,
8. Missionsabschluss und bestehendes Debrief,
9. Reload und Tracker-Neustart in jeder kritischen Phase,
10. gleichzeitige Bedienung aus App und EFB.

APT-Sondervarianten werden erst freigegeben, wenn ihr jeweiliger Vertrag und
ihre Golden Tapes vorliegen. POI, Bush, Pickup, Survey, SAR und Training bleiben
bis zu einer eigenen Freigabe in Web-Authority.

## 10. Migrationsreihenfolge

### Stufe A - Verhalten inventarisieren

- Exakte App-Zustaende, UI-Texte, Aktionen und Effekte fuer den APT-Referenzlauf
  katalogisieren.
- Fehlende Cargo-, Boarding-, Deboarding- und Voice-Regeln aus dem produktiven
  Code in diesen Vertrag oder verlinkte Schemadokumente uebernehmen.

### Stufe B - App charakterisieren

- Ereignistapes fuer alle APT-Schritte und Fehlerpfade aufzeichnen.
- Golden Snapshots fuer MissionState, Manifest, MissionUiModel, Effekte und
  sichtbare Texte erzeugen.
- Bestehende App-Ausgabe gilt als erwartetes Ergebnis.
- `tools/apt-legacy-ui-characterization-selftest.mjs` friert als erster
  Charakterisierungstest die bestehenden APT-Kartenbanner vom geplanten Start
  bis zum Debrief ein. Weitere Goldens werden an dieselbe Referenz angehaengt.

### Stufe C - Gemeinsame Kerne extrahieren

- Fachliche Entscheidungen ohne Verhaltensaenderung aus App-Dateien loesen.
- Zuerst verwendet die App die extrahierten Kerne weiterhin als Autoritaet.
- Erst wenn alle Goldens unveraendert bleiben, importiert der Tracker dieselben
  Module.

### Stufe D - Gegatete Tracker-Authority

- Alpha plus EXE-Schalter darf den vollstaendigen APT-Schnitt committen.
- Schalter aus und Stable bleiben auf der App-internen Ausfuehrung.
- Shadow-Auswertung darf weiter vergleichen, aber keine zweite Wirkung haben.

### Stufe E - In-Sim-Paritaet

- Vollstaendiger Lauf mit App und EFB gleichzeitig.
- Tracker-Neustart, UI-Reconnect und doppelte/veraltete Intents testen.
- Szenen, Animationen, Voice, Cargo und Abschluss mit dem Referenzlauf
  vergleichen.
- Erst nach dokumentiertem PASS wird das naechste APT-Rezept begonnen.

Redigierte Real-Logs duerfen zusaetzlich als Zeit- und Reihenfolgeprofil fuer
einen lokalen Dry-Run verwendet werden. Nicht enthaltene Manifest-, Positions-
oder Effektpayloads muessen aus einem benannten kanonischen Fixture stammen;
sie duerfen nicht aus Hashes erraten werden. Ein synthetisch forcierter Zweig
belegt Core-, Restart-, Duplicate- und UI-Verhalten, ersetzt aber keinen realen
In-Sim-Effekt- oder Mehrinstanznachweis.

## 11. Pflichtgates fuer jede APT-Aenderung

Eine APT-Tracker-Aenderung darf nur ausgerollt werden, wenn:

1. Stable und Alpha mit ausgeschaltetem EXE-Schalter dieselben Legacy-Tests
   bestehen,
2. kein `mission.intent.v1` ohne Alpha plus EXE-Schalter beworben wird,
3. ein fehlgeschlagener Handoff keine lokale Logik halb deaktiviert,
4. App und Tracker dieselben Golden Tapes bestehen,
5. App, EFB und Panel aus derselben Trackerrevision rendern,
6. wiederholte Intents und ACKs keine doppelte Wirkung erzeugen,
7. ein Neustart keine Szene, Voice oder Cargoaktion doppelt ausfuehrt,
8. der komplette APT-Lauf inklusive Abschluss und Debrief funktioniert,
9. der dedizierte Testlog Autoritaet, Revision, Intent, Effekt und ACK eindeutig
   erkennen laesst,
10. keine UI-Texte, Labels oder Aktionsergebnisse gegenueber der Referenz-App
    unbeabsichtigt veraendert wurden.

## 12. Nicht zulaessige Abkuerzungen

- keine zweite vereinfachte Cargo- oder Missionslogik im Tracker,
- keine UI-Sonderregeln im EFB-Host fuer fachliche Freigaben,
- kein lokaler Cargo-Toggle vor Tracker-ACK,
- kein Mischen von Web- und Tracker-Seiteneffekten in einem Run,
- kein automatischer Fallback zur App nach dem ersten Tracker-Event,
- keine Freigabe nur aufgrund gleicher Phasennamen,
- keine neue Sonderfallregel, wenn die vorhandene App-Regel extrahiert werden
  kann,
- kein Loeschen der Legacy-Logik vor vollstaendiger Paritaet und Stable-
  Promotion.

## 13. Aktueller technischer Abstand zum Ziel

Der Stand vom 21.08.2026 erfuellt den Transport-, Gate- und
Authority-Unterbau, aber noch nicht den Gleichheitsvertrag:

- `mission-manifest-core.js` ist als erster gemeinsamer Baustein extrahiert.
  Die Web-App verwendet ihn bereits fuer Passenger-/Handoff-Erkennung,
  Signatur-Scope und -Invalidierung, Pickup-Verfuegbarkeit,
  Destination-/Home-Unload sowie die Pflichtgates in Verlade-Manager, Load,
  Pickup und Unload. Load, Unload, Drop, Reload, Zurueck-auf-Pending und
  Sign/Unsign werden bereits als planbare, konfliktgepruefte Core-Transitionen
  ausgefuehrt. Passenger-Transitionen benennen den erforderlichen Effekt,
  werden aber bis zum gemeinsamen Szenenrezept weiterhin durch die exakte
  App-Animation committed. Node- und Browser-Goldens sichern denselben
  APT-Zustand. Ein zusaetzlicher Differentialtest fuehrt die wirklichen
  App-Fallbackfunktionen mit und ohne gemeinsamen Core aus. Der Tracker
  transportiert inzwischen das vollstaendige Manifest statt einer
  verlustbehafteten Cargo-Kopie. Payloadplanung, begrenzte Ergebnisprojektion,
  inkrementelle Cargo-/Pax-Wirkungen und der App-identische Abort-/Reset-
  Rueckbau sind als gemeinsame Bausteine extrahiert.
- `mission-apt-ui-core.js` ist die erste kanonische APT-UI-Projektion. Sie
  liefert fuer App und EFB aus demselben Tracker-Control- und Manifeststand
  Bannertext, Buttonlabel, CSS-Zustand, Cargo-Item-Aktion, Signatur- und
  Bestaetigungsaktion sowie Blockertext. Der ausfuehrbare
  App-Differentialtest vergleicht Planned, Prepare, Boarding-Wait,
  Verladefenster, Boarded, Unload, End-ready, Deboarding und Debrief direkt
  mit `_updateMissionStartBanner()`. Fuer den Standard-APT-Verladeablauf
  projiziert derselbe Core inzwischen auch die App-Struktur der Frachtgutliste:
  Kopf und Hilfetext, sechs Tabellenspalten, Status- und Aktionslabel je Item,
  PAX-Sperre, Pilotensignatur, Signaturloeschen, Primaeraktion, Gewichtssumme,
  Payload-Ergebnistext und erklaerte Tracker-Sperre. Ein zweiter ausfuehrbarer
  Differentialtest fuehrt dafuer die echte `_missionCargoRenderDialog()`-
  Funktion in Load-, Signed-, Animating-, Boarded-, Unload- und
  PAX-Endzustaenden aus. Der EFB rendert nur noch dieses Modell; sein alter
  Cargo-Code ist ausschliesslich Kompatibilitaetsfallback fuer aeltere
  Snapshots. Die App verwendet bei Tracker-Authority weiter ihr vorhandenes
  DOM und fuehrt nun auch nach einem Tracker-Signatur-ACK dieselbe 1,6-s-
  Schreibanimation aus. Bordbuch-Start-/Landeeintrag und der Austausch von
  Ablauf-Equipment verwenden inzwischen ebenfalls gemeinsame Manifest-
  Transitionen und revisionsgebundene Tracker-Intents. Reine Fracht-Pickups
  koennen App-identisch bestaetigt werden; Profil und Pickup-Art bestimmen
  denselben Banner- und Hilfetext wie im App-Pfad. Der Tracker liest waehrend
  eines aktiven APT-Laufs alle fuenf Sekunden die reale Sim-Payload und
  projiziert daraus begrenzt Gesamt-, Leer-, Fuel-, Pax-, Cargo-, Missions-
  und Stationsgewichte an App und EFB. Roh-SimConnectdaten bleiben privat.
  Passenger-Pickup mit Boarding-Szene und der reale Mehrinstanz-Gesamtlauf
  bleiben Teil des noch offenen Nachweises. Der Standard-APT-Compliance-
  Einschub verwendet inzwischen dieselbe kanonische UI-Projektion; sein realer
  App-/EFB-/Restart-Nachweis bleibt ebenfalls offen.
- `mission-execution-core.js` behaelt das vollstaendige App-Manifest und nutzt
  fuer Item-, Passenger- und Signaturtransitionen denselben Manifest-Core.
  Die zuvor automatisch verkuerzte Startfolge wurde wieder in Vorbereitung
  und den separaten Benutzerintent `start_boarding` getrennt.
  `mission-start-core.js` enthaelt inzwischen die aus dem App-Pfad
  extrahierte Reihenfolge fuer Departure-Manifest, Signatur, Payload-Busy,
  Payload-Abschluss und das gemeinsame Start-ready-Gate. App und Tracker-Core
  verwenden dieselben Entscheidungen; ein ausfuehrbarer Differentialtest
  vergleicht die Start-ready-Promotion mit dem weiterhin vorhandenen
  App-Fallback. Im Tracker sind Szene, Boarding-Voice und Payload nun drei
  getrennte ACK-Grenzen:
  `scene.boarding -> BOARDING_SCENE_CONFIRMED`,
  `voice.boarding -> BOARDING_CONFIRMED` und
  `payload.sync_before_start -> LOAD_CONFIRMED`. Weder Szenen-ACK noch der
  Benutzerintent `confirm_load` koennen damit allein `boarded` erzeugen.
  `mission-payload-core.js` enthaelt nun unveraendert die bisherige
  App-Verteilung fuer Standardstationen und PA-24: Pax-Fallback,
  Sperrgutverteilung, Sitz-/Characterbelegung, Gepaeck- und Grossgewichtslimit
  sowie Stations- und PA-24-Stabilitaetsvergleich. Die App verwendet diesen
  Core; ein Differentialtest vergleicht ihn direkt mit den weiterhin
  vorhandenen Fallbackfunktionen. Der Tracker liest dieselbe SimConnect-
  Baseline, schreibt denselben Plan, fuehrt die bisherigen Wartezeiten und
  PA-24-Sitz-Reasserts aus und behaelt bei Flugzeugablehnung den vorhandenen
  App-Override statt einen Hard-Lock zu erzeugen. Plan, Readback, Override und
  Fehler werden nun begrenzt im autoritativen Replay persistiert; App und EFB
  rendern daraus denselben aus dem App-Code uebernommenen Status- oder Warntext.
  Roh-SimConnect-Snapshots und einzelne Mismatchdaten verlassen den Tracker
  nicht. Die vor dem ersten Schreibversuch erfasste Baseline bleibt in einem
  privaten, nicht projizierten Authority-Datensatz erhalten und ueberlebt
  einen Tracker-Neustart. Abort, Clear, Reset und Missionsersetzung stellen
  diese Baseline beziehungsweise Baseline plus persistente Ausruestung vor der
  Authority-Freigabe wieder her; ein fehlender Simulator oder Schreibfehler
  behaelt den Run fuer einen Retry. Load, Reload, Unload, Airborne-Drop sowie
  automatische Pax-Boarding-/Deboarding-Transitionen erzeugen jetzt
  `payload.sync_manifest_state`. Wie in der App werden Anfragen 500 ms
  entprellt, nach hoechstens zwei Sekunden ausgefuehrt und als Single-Flight
  auf den neuesten Manifeststand zusammengezogen. Signieren und Entsignieren
  erzeugt keine Payload-Wirkung. Das Abtrennen geerbter permanenter
  Ausruestung wird vor der Queue privat und neustartfest in derselben Baseline
  gespeichert. SimConnect-Trennung bricht eine alte Queue ab und gibt die
  persistierten Effekte fuer den sofortigen Reconnect-Dispatch frei.
  `voice.boarding` ist nun an einen zentralen, neustartfest deduplizierten
  Tracker-Job angebunden. Textprompt, Fallback, Training-Validierung,
  Sprecher- und Modellreihenfolge stammen aus demselben gemeinsamen Core wie
  die App. Das gilt auch fuer reine Cargo-Missionen, fuer die der Legacy-Pfad
  ebenfalls eine Loadmaster-Ansage erzeugt. Bei PAX wird der nach App-Regeln
  deterministisch gewaehlte Boarding-Cue mit Gain `0.38` vor dem TTS-Stream
  auf derselben exklusiven Playback-Lease wiedergegeben; bei Tracker-Authority
  ist der alte lokale App-Cue gesperrt. Fehlender Provider, Cue, Audioclient
  oder lokaler Playbackfehler bleibt wie in der App best effort und darf kein
  Boarding-Hard-Lock erzeugen. Zu diesem Stand waren die koordinierten
  Farewell-/Deboarding-Stufen und das kanonische UI-Modell noch offen; der
  folgende Migrationsschnitt schliesst die lokale Effektkette, aber noch nicht
  ihren Feld- und Gesamtnachweis.
- Die koordinierte Farewell-/Deboarding-Kette ist lokal nun ebenfalls als
  deklarative Tracker-Effektfolge vorhanden. `scene.deboarding` startet mit
  `coordinateFarewell=true`; erst der Tracker-Stage `cue` erzeugt
  `FAREWELL_STARTED` und `voice.farewell`. Der ausgewaehlte Audioclient spielt
  den nach den App-Regeln gewaehlten Deboarding-Cue mit Gain `0.38` vor dem
  TTS-Stream. Erst das Voice-/Playback-Ende erzeugt
  `scene.deboarding_continue`. PAX bleibt bis zum Handoff- beziehungsweise
  finalen Deboarding-ACK `loaded`; erst danach folgen Manifest-/Payload-Sync
  und Close. Szenen-, Provider-, Playback- und Timeoutfehler bleiben wie im
  App-Fallback best effort und duerfen keinen Abschluss-Hard-Lock erzeugen.
  Ein abgebrochener oder verspaeteter Farewell-Job wird aus der zentralen
  Playback-Queue entfernt und kann nach dem End-Lock nicht mehr abgespielt
  werden.
- `mission-compliance-domain-core.js` enthaelt die aus dem bestehenden
  App-Ablauf extrahierte Standard-APT-Kontrolle: Auswahlwahrscheinlichkeit,
  unveraenderlichen Flug-Snapshot, Bordbuch-Nachbesserung, Ablaufklassifikation
  mit Drei-Tage-Verwarnungsgrenze, Ergebnistext, Sieben-Tage-Crewboard-Eintrag,
  Cargo-Sperren und die vorhandenen deutschen UI-Texte. Der Legacy-
  App-Orchestrator delegiert diese Entscheidungen an denselben Core.
  `tools/mission-compliance-app-differential-selftest.mjs` fuehrt die
  weiterhin vorhandenen App-Fallbackfunktionen und den gemeinsamen Core fuer
  gueltige Evidence, noch geladene Gegenstaende, im Flug fehlende Ausruestung,
  Bordbuch-Nachbesserung sowie Verwarnung plus Behoerdeneintrag gegeneinander
  aus. Normalisierung, Flug-Snapshot, Texte, Sperren, UI-Projektion und
  Sanktion muessen dabei exakt gleich bleiben. Bei Tracker-Authority fuehrt
  der Replay-Core die verschachtelte Folge
  `Ground-Visit -> Farewell -> Kontrollansage -> Evidence -> Ergebnisansage ->
  Abfahrt -> Close` aus. Ground-Visit und Abfahrt verwenden den bereits
  vorhandenen App-Builder und echte Simulator-Stages/ACKs; der logische
  Szenenfallback und beide Voice-Auftraege bleiben wie in der App best effort.
  Ein Sanktionseffekt wird vor der Ergebnisansage erzeugt und von der App
  idempotent ueber `flightId` in das bestehende Crewboard uebernommen. App und
  EFB erhalten den vollen Compliance-Zustand und dieselben Banner-, Cargo- und
  Nachbesserungstexte. Der Pfad bleibt bis zum realen Force-/Reload-/
  Mehrinstanztest in `compliance_effect_parity` fail-closed.
- Der Standard-APT-Farewell-Textvertrag wird aus `_farewellPreparedContext()`
  ueber `mission-farewell-voice-core.js` unveraendert gemeinsam ausgefuehrt.
  Der Tracker fuehrt dazu denselben Flight-Recorder mit App-Arming-, Pause-,
  Reposition-, GPS-VS-Smoothing- und Aggregatregeln, friert wie die App den
  Farewell-Record am Touchdown ein und setzt den Recorder nach fuenf Sekunden
  stabiler Zwischenlandung fuer einen moeglichen Folgeabschnitt zurueck. Er
  schreibt dabei den abgeschlossenen Flugabschnitt zuerst in einen
  missionsweiten Summendatensatz. Nur der Segmentrecorder wird geleert; Dauer,
  Strecke, Extremwerte, Stichproben und alle vorherigen Abschnitte bleiben fuer
  das Abschluss-Debrief erhalten. Farewell bewertet weiterhin ausschliesslich
  die letzte Landung. Record und letztes Wetter werden privat persistiert und
  erzeugen beim Close aus einer tracker-gehosteten Oberflaeche den
  situationsaktuellen Passenger-, Failure- oder Cargo-Prompt.
  App-Close-Rezepte behalten als aktuelle Eingabe Vorrang; das Handoff-Recipe
  bleibt nur Rueckwaertskompatibilitaets-Fallback. Prompt, Record und Wetter
  werden waehrend des Fluges nicht in den oeffentlichen Execution-State
  projiziert. Erst `closing`/`closed` liefert den kompakten missionsweiten
  Abschlussrecord an die App; in den Ankunftsphasen ist nur die begrenzte
  Zielentscheidung fuer das bestehende Banner sichtbar. Private
  Telemetrie-Persistenz veraendert weder Revision noch `updatedAt`. Zusaetzlich
  schreibt `tracker-flight-log-store.js` jeden Run append-only nach
  `Dokumente/VFR Multitool/Tracker/flightlogs/*.jsonl` und erzeugt am Ende eine
  kleine `*.summary.json`. Rohpunkte bleiben lokal; nur die Summary fliesst in
  den bestehenden App-Debrief- und Cloudpfad. Die lokale
  App-Farewell-Vorbereitung ist bei Tracker-Authority gesperrt, damit kein
  zweiter Providerjob entsteht. POI, Training, Bush/Pickup und SAR-Heli sind
  in diesem Kontextvertrag ausdruecklich `unsupported` und brechen geschlossen
  ab, bis ihre zusaetzlichen Narrative und Auswertungen gleichartig migriert
  sind.
- Der APT-Effektplan wird uebergangsweise in der App aus bestehenden Buildern
  erzeugt und an den Tracker uebergeben. Ziel ist ein gemeinsamer reiner
  Effekt-Recipe-Core, nicht ein zweiter Tracker-Builder.
- Boarding- und Standard-APT-Farewell-Voice-Trigger samt Deboarding-Gate sind
  gemeinsam extrahiert. POI-/Pickup-/Training-/SAR-Sonderrezepte liegen
  weiterhin wesentlich in `passenger-voice.js` und sind noch nicht Teil
  derselben autoritativen Ausfuehrung.
- App und EFB reichen bei Tracker-Authority ausschliesslich Benutzer-Intents
  ein. Das EFB tut dies ueber die lokale Cockpit-HTTP-Session, eine entfernte
  Origin-App ueber das vorhandene PIN-geschuetzte Tracker-Relay. Beide Wege
  verwenden denselben Revision-, Dedupe- und Rate-Limit-Controller. Nach dem
  Commit sendet der Tracker den neuen Authority-Snapshot sofort an alle
  Ansichten; ein zweites Geraet darf deshalb weder einen lokalen Cargo-Toggle
  noch einen veralteten Missionsstand behalten.
- Die obere Missionsleiste ist ebenfalls nur eine Projektion dieses
  Authority-Snapshots. Der primaere Button folgt demselben Banner-/Allowlist-
  Modell, `Verladung` oeffnet den synchronen Manager jederzeit erneut und
  `Mission Reset` sendet nach ausdruecklicher Rueckfrage den sicheren
  `abort_mission`-Pfad. App und EFB verwenden dafuer denselben
  `ga.mission-toolbar.v1`-View. Der Reset setzt vor dem Tracker-ACK keine Phase
  lokal und darf weder Manifest noch SimObjects direkt veraendern. Erst nach
  Tracker-Cleanup und ACK wird der lokale Lauf auf `planned` zurueckgesetzt;
  Auftrag und Briefing bleiben erhalten und werden als frischer Cloud-Seed
  wieder allen Ansichten zum Neustart angeboten. `Clear`, Missionsersetzung
  und ein echter Abbruch duerfen den Auftrag dagegen weiterhin entfernen. Im
  Web-Authority-Fallback bleiben die vorhandenen App-Buttons und die bestehende
  lokale Reset-Logik erhalten.
- Physische Missionsanimationen sind Tracker-Effekte: Entweder die Runtime
  loest sie selbst aus oder ein App-/EFB-Intent fuehrt im Tracker-Reducer zu
  diesem Effekt. Erst der Tracker sendet das Szenenkommando an den Simulator
  und committed PAX/Cargo nach dessen ACK. Kein Client fuehrt Boarding,
  Deboarding oder SimObject-Bewegungen eigenstaendig aus. Reine UI-Effekte wie
  die 1,6-sekuendige Schreibanimation der Manifest-Unterschrift werden aus dem
  autoritativen Signaturzeitpunkt in App und EFB gespiegelt und haben keinen
  Einfluss auf den Simulatorzustand.
- Das bestehende App-Debrief und die lokale Flightlog-Persistenz bleiben fuer
  diese Migration erhalten. Ein identisches Debrief im EFB/Toolbar-Panel sowie
  Flightlog-Explorer, Export und das endgueltige kompakte Cloudmodell sind
  ausdruecklich nachgelagertes Backlog und keine Voraussetzung fuer die
  aktuelle Standard-APT-Mehrinstanzparitaet.

Der bestehende Schalter bleibt experimentell und standardmaessig aus. Fuer den
freigegebenen v378-Alpha-Feldkandidaten sind die gemeinsamen Standard-APT-
Policies und lokalen Effektketten durch Core-, Charakterisierungs- und direkte
App-Differentialtests abgesichert; deshalb meldet der Execution-Core
`TRACKER_AUTHORITY_READY=true`. Schreibende Mission-Intents werden trotzdem
nur angeboten, wenn Alpha-Kanal und Desktop-Opt-in gleichzeitig aktiv sind.
Stable sowie Alpha ohne Opt-in bleiben unter Web-Authority. Der geoeffnete
Gate ist die Voraussetzung fuer den realen Stufe-E-Test, aber kein Ersatz fuer
dessen End-to-End-, Mehrinstanz-, Reload-, Voice-Lease-, Recovery- und
Compliance-Nachweis. Passenger-Pickup, POI, Training, Bush/Pickup und SAR
bleiben fail-closed.

### Feldtest-Nachbesserung nach v1702

- Ein Relay-Intent wird nach erfolgreichem Core-Commit sofort bestaetigt. Lang
  laufende Simulator-, Payload- und Voice-Effekte werden anschliessend vom
  Tracker weiter abgearbeitet und ueber die normale Authority-Projektion
  sichtbar. Ein langsamer TTS-Aufruf darf deshalb keinen falschen
  `authority_timeout` im ausloesenden App-Client mehr erzeugen.
- Ein spaet eintreffendes Intent-ACK darf einen bereits neueren, ueber den
  Authority-Kanal empfangenen `activeRun` nicht mehr zurueckschreiben. App und
  EFB behalten dadurch auch bei parallelen Aktionen stets die hoechste bekannte
  Revision.
- Jede Nicht-PAX-Aenderung am Manifest erzeugt zusaetzlich zum Payload-Sync
  einen persistenten `scene.cargo_item_transition`-Effekt. Laden/erneutes Laden
  entfernt das zugehoerige SimObject aus allen Missionsszenen; Entladen oder
  Abwerfen erzeugt es an der aktuellen Trackerposition. Wie bei den uebrigen
  Szeneneffekten gilt der Zustand erst nach Simulator-ACK als abgearbeitet.
- Passenger bleiben weiterhin ausschliesslich ueber die bestehenden Boarding-
  und Deboarding-Effekte steuerbar; der neue Cargo-Effekt darf diesen Pfad
  nicht umgehen.

### Feldtest-Nachbesserung nach Tracker v382

- Ein kanonischer `ui.banner: null` ist eine ausdrueckliche Entscheidung des
  gemeinsamen App-/EFB-UI-Kerns. Der EFB-Host darf daraus im Reiseflug kein
  altes Verlade-Fallback-Banner rekonstruieren.
- Der Reload-Radius betraegt wie im produktiven App-Pfad 200 m. Fehlende alte
  Entladekoordinaten bleiben reloadbar; vorhandene Koordinaten werden gegen die
  aktuelle Trackerposition geprueft.
- Eine aus der Pinnwand geladene Mission erhaelt nach dem Restore einen neuen
  Zeitstempel und wird sofort als Tracker-Seed hochgeladen. Ein Missions-Reset
  aktualisiert den Cloud-Kandidaten unmittelbar statt erst im Zehn-Sekunden-
  Poll.
- `pax_deboarding`, Farewell-Wartezeit und die anschliessende Uebergabe werden
  in App und EFB als laufendes Deboarding projiziert. Der noch physisch im
  Simulator vorhandene PAX darf waehrenddessen nicht nur als `an Bord`
  erscheinen.
- Die PA-24-Sitzbelegung wird aus den realen SimConnect-Payloadstationen
  abgeleitet. Persistente Character-Auswahl und Character-Gewicht allein sind
  keine Belegung, weil Accu-Sim diese Werte auch fuer leere Sitze behalten kann.
- Cockpit-Clients entsperren HTML-Audio bei der naechsten Benutzeraktion und
  verwenden fuer `Audio auf diesem Geraet abspielen` denselben standardmaessig
  aktiven Zustand wie die App. Revisionskonflikte eines gerade veralteten
  UI-Klicks werden in EFB und Live-App genau einmal gegen denselben neuesten,
  weiterhin fuer die Aktion freigegebenen Tracker-Run wiederholt.

### Feldtest-Nachbesserung nach Tracker v383

- Direkt nach dem Web-zu-Tracker-Handoff kann ein noch eintreffender alter
  Snapshot denselben UI-Klick mit einer ueberholten `runId` absenden. Ein
  seiteneffektfreier `mission_run_conflict` wird fuer dieselbe Mission genau
  einmal an den vom Tracker zurueckgegebenen autoritativen Run gebunden und
  wiederholt. Eine fremde Mission oder Web-Authority wird nicht uebernommen.
- Die Anzahl audiofaehiger Sitzungen gilt nicht mehr als Nachweis, dass ein
  Geraet den Voice-Auftrag wirklich wiedergibt. Boarding, Compliance und
  Farewell warten zunaechst nur kurz auf eine echte Playback-Lease. Bleibt sie
  aus, wird der Voice-Auftrag als Best-Effort-Warnung beendet und der
  Missionsablauf freigegeben; dadurch duerfen Manifest- und Signaturaktionen
  nicht hinter einem zweiminuetigen Audio-Timeout auflaufen.
- Solange kein aktiver Mission-Run existiert, liest der Tracker den
  Cloud-Kandidaten in einem kurzen 2,5-Sekunden-Intervall. Bei aktivem Run
  pausiert dieser schnellere Poll; Abort und Hard-Reset behalten ihren
  unmittelbaren gezielten Refresh.

### Additives Cargo-Batching (v394-Kandidat, 09.09.2026)

`mission.cargo-batch.v1` erlaubt bei `set_manifest_item` alternativ
`payload.items: [{ itemId, action }]` mit 1–32 verschiedenen Boden-Cargo-Items.
Die bestehende Run-/Revisionspruefung gilt fuer das gesamte Paket. Der Adapter
plant alle Einzelaktionen mit dem unveraenderten Manifest-Core auf einer
privaten Kopie; bei einem Fehler wird nichts uebernommen. Ein gueltiges Paket
wird als ein `CARGO_STATE_CHANGED` mit `payloadTransitions` persistiert.
Jedes geaenderte Item erhaelt einen eigenen stabilen Szenen-/Cue-Effekt, das
Paket eine Payload-Synchronisierung. Saemtliche abgetrennten geerbten
Bordbestand-Items bleiben im Baseline-Recovery erhalten.

App und gehosteter Cockpit-View sammeln kurze Klickfolgen fuer 180 ms, zeigen
ausstehende Items sofort und lesen die Revision erst beim Senden. Signaturen,
PAX-Intents, Run-/Phasenwechsel und gegenlaeufige Aktionen desselben Items
begrenzen ein Paket. Die App nutzt Pakete nur nach Capability-Nachweis; alte
Tracker erhalten weiter einzelne Intents. Bereits gebuendelte visuelle Effekte
warten im Tracker keinen zweiten 180-ms-Timer ab. Simulator-ACK, ObjectRevision,
Deduplizierung und Missionsautoritaet bleiben bestehen.

Ankunft: Die Bodenfreigabe entspricht der Standalone (onGround und hoechstens
2 kt oder Parkbremse), ohne zusaetzlichen Drei-Sekunden-Nachweis. Gewoehnliche
Cargo-Payload-Synchronisierung blockiert Ankunftsunterschrift und
Entladebestaetigung nicht. Finale Payload-/PAX-/Farewell-Gates bleiben erhalten;
eine Unterschrift allein startet weiterhin keinen Abschluss.

### Semantisch unveraenderte Bedienrevisionen und Arrival-Command (09.09.2026)

Ein veralteter Transport-Intent darf nur dann an die aktuelle Revision
gebunden werden, wenn der Tracker die angegebene Revision noch aus einem
zuvor gelesenen Snapshot kennt und Manifest, Signatur, Phase, Flags,
Fortschritt, Workflows, Flugzeiten und erlaubte Aktionen exakt gleich sind.
Die begrenzte Historie ist lokal/fluechtig; unbekannte oder fachlich
abweichende Revisionen bleiben Konflikte. Diese Ausnahme gilt ausschliesslich
fuer `set_manifest_item`, `set_boardbook_time`, `sign_manifest`,
`clear_manifest_signature`, `confirm_unload` und `close_cargo_window`.
Der Adapter validiert und persistiert danach unveraendert gegen die aktuelle
Revision. Start-/Abort- und Authority-Operationen verwenden weiter exaktes CAS.

Der APT-Effektplan kann `scene.arrival` als vollstaendigen, vom vorhandenen
App-Szenenbuilder aufgeloesten `mission_scene_spawn` enthalten. Bei
`MISSION_STARTED` fordert der Tracker diesen Effekt an; seine Position ist
der geplante Zielort, nicht das aktuelle Flugzeug. Der echte Sim-ACK wird
weiter ausgewertet. Plaene ohne Arrival-Feld erzeugen keinen Ersatz-Spawn.

Ein bestaetigter PAX-Handoff darf die zuvor bestaetigte Ankunftssignatur nicht
als neue Bedieneraenderung loeschen. Manuelle Manifest-Aenderungen behalten
hingegen die bisherige Signaturinvalidierung.

### Standalone-/Tracker-Vergleich v395 (09.09.2026, lokal)

Bei unmittelbar aufeinanderfolgenden Cargo-Intents duerfen verschiedene Items
nun auch nach einer vorhergehenden Item-Aenderung gegen den aktuellen Stand
validiert werden. Voraussetzung: zuvor ausgegebene, noch bekannte Revision,
identischer Run, Phase, Flags, Fortschritt, Workflows, Flugzeiten, Freigabe
fuer `set_manifest_item`, Manifest-Key und Signatur sowie unveraenderte
angefragte Items. Eine neu verfuegbare Signaturaktion allein blockiert kein
weiteres Cargo-Item.
Bei Paketen gilt dies fuer jedes Item. Echte Aenderungen des Ziel-Items oder
der Signatur bleiben Konflikte; der Adapter prueft das komplette Paket
weiter atomar gegen den aktuellen Zustand. Signatur/Start/Close erhalten
keine gelockerte Itempruefung. Der Tracker hat das angenommene Manifest und
die noch ausstehenden Objekt-/Payload-Effekte bereits getrennt; kein zweites
fachliches Manifest und keine Erfolgsmeldung fuer unbestaetigte Sim-Effekte.

Rohfluglogs werden geordnet und gebuendelt asynchron geschrieben, damit ein
langsamer Dateizugriff keine SimConnect-Telemetrie oder Intents blockiert.
Die Queue ist auf 4 MiB begrenzt, Fehler werden als `FLIGHT_LOG_WRITE_ERROR`
und im lokalen Store-Status sichtbar; `flush()` erlaubt das Abwarten aller
Logs. Bei Prozessabbruch koennen noch nicht geschriebene Diagnosepunkte
fehlen. Fachliche Authority-Commits bleiben unveraendert atomar vor dem ACK.

Im Tracker-Deboarding wird eine bestaetigte `scene.arrival` innerhalb derselben
0,12 NM wie Standalone als Pickup-Szene gebunden. Der vorhandene Sim-Handler
verwendet die tatsaechliche Position ihres Fahrzeugs und faellt bei fehlendem
Fahrzeug auf die bestehende Anfahrsequenz zurueck. Ausserhalb des Radius oder
bei fehlgeschlagenem/unbestaetigtem Spawn gilt weiterhin die Anfahrsequenz.

### Verhaltensgleiche Bereinigung v396 (09.09.2026)

Effektplan und Start-/Ziellabels sind getrennt vom vollstaendigen Resume-Bundle
lesbar; alle Rueckgaben bleiben vom gespeicherten Zustand getrennt. Ein
Telemetrie-Aufruf darf einen Snapshot wiederverwenden, solange er keinen
neuen fachlichen Event erzeugt hat. Nach einer Mutation wird frisch gelesen;
es gibt keinen langfristigen zweiten Runtime-Zustand.

Die ACK-Nachbearbeitung fuer Payload, Voice und Szenen folgt einem gemeinsamen
Pfad. Signatur-, Phasen-, Payload- und Recovery-Gates sind unveraendert.
Standalone und Tracker-Template teilen den Deboarding-Command-Builder;
Betriebsarten behalten ihre jeweiligen, bestehenden Autoritaets-/Live-Gates.
384 Vorher-/Nachher-Vergleiche sichern die bestehenden Befehle und
Standalone-Statusaenderungen ab.

### Farewell-Vorbereitung und Cargo-Transportfenster (09.09.2026)

Eine vorbereitete Ansage ist kein bestaetigtes Missionsergebnis. Eine reine
Vorhersage der spaeteren Entladung darf das autoritative Manifest nicht
mutieren. Vor Aktivierung der Ausgabe muss das aktuelle Rezept mit dem
vorbereiteten Inhalt uebereinstimmen; bei Abweichung wird die alte Ansage
verworfen. Flugfakten koennen am Touchdown eingefroren bleiben, ein spaeter
geaendertes Cargo-Ergebnis darf dadurch nicht eingefroren werden.

Die Tracker-UI darf den ersten Cargo-Intent unmittelbar senden und kompatible
Folgeaktionen bis zu 500 ms Ruhe seit dem letzten kompatiblen Klick sammeln,
mit maximal zwei Sekunden Sammelzeit. Die 180-ms-Grenze erkennt den Beginn
einer Klickfolge. Signaturen und Run-/Phasenwechsel sind
weiterhin Reihenfolgegrenzen; keine UI-Aktion umgeht die Tracker-Validierung.

### Praesentationsabgleich und Farewell-Rezept (10.09.2026)

open_cargo_window / CARGO_WINDOW_OPENED ergaenzt das bestehende Schliessereignis.
Die Projektion enthaelt cargoWindowOpenId und cargoWindowMode; Schliessen loescht
beide, Oeffnen loescht cargoWindowCloseId. Das ist nur Fensterpraesentation:
Manifest, Signatur, Cargo-Effekte und Phasen werden dabei nicht veraendert.
Ansichten oeffnen lokal sofort und senden aus einer empfangenen Projektion
keinen erneuten Oeffnen-Intent.

Bordbuch-Banner verwenden vorhandene flightEvents nach airborneSeen. Anders als
bei einem Verlade-Button muss ein explizites Landezeit-Banner nicht erst die
Startzeit nachtragen. Timestamp-, Inventar- und Compliance-Pruefungen bleiben
verbindlich. Beide Ansichten benutzen dieselbe Reminder-Projektion.

Das Farewell-Rezept wird bei vorhandenem Authority-Kontext daraus aufgebaut;
ein spaeteres Client-Rezept ersetzt keine bereits vorbereitete autoritative
Ansage. Ankunftswetter bleibt wie der Flugrecord am Touchdown eingefroren und
wird im Runtime-Kontext wiederhergestellt. Das aktuelle Cargo-Ergebnis bleibt
unabhaengig davon und kann eine vorbereitete Ansage weiterhin ungueltig machen.

## Navigationsroute neben dem APT-Ausführungszustand (10.09.2026)

Zwischenwegpunkte einer Tracker-geführten APT-Mission werden über eine eigene,
revisionsgeprüfte Navigationsaktion geändert. Die bestätigte `navigationRoute`
liegt am selben persistierten Run; `navigationRevision` wird unabhängig von
Cargo-/Voice-/Execution-Revisionen geführt. Start-/Zielkoordinaten und die
ursprüngliche Route bleiben erhalten. Diese Änderung ist keine neue
Missionssemantik und verändert weder Ausführungs-Hash noch Manifest oder
Szenenanker. Bei Route Reset wird die ursprüngliche Missionroute wiederhergestellt.

Die sofortige Kartenreaktion ist eine vorläufige Darstellung ausstehender
Navigationsaktionen. Erst die Tracker-Bestätigung wird persistiert und verteilt.
Konflikte stellen den bestätigten Routenstand wieder her; ein unbekannter
Timeout wird nicht still erneut ausgeführt. Web-geführte Missionen und nicht
freigegebene Rezepte werden dadurch nicht schreibend für EFB/Toolbar geöffnet.


## POI-Extraktion vom 15.09.2026 (lokaler Integrationsstand)

Der gewöhnliche POI-Task verwendet in der App und im neuen Tracker-Taskadapter
denselben `mission-poi-task-core.js`. `POI_TASK_OBSERVED` ist ein internes
Tracker-Systemereignis mit validiertem Detektorzustand, Checkpoint-Sequenz und
Voice-Triggern. Clients dürfen daraus keinen frei setzbaren Taskfortschritt machen.
Detektor und Effekte werden gemeinsam revisionsgebunden persistiert.

Task-Erfüllung oder Task-Abbruch beendet keine Mission. Die bestehenden POI-
Regeln für Bodenabschluss, Erfolg, Heimkehr und Farewell bleiben die Referenz
für den noch zu vervollständigenden gesamten Ausführungsschnitt. Die interne
POI-Integrationsoption ist standardmäßig ausgeschaltet und wird vom produktiven
Tracker-Einstieg nicht aktiviert. Die APT-Freigabe umfasst keine POI-Freigabe.

Implementierung, Paritätsnachweise und offene Integrationsschritte:
[POI Tracker Migration Implementation](POI%20Tracker%20Migration%20Implementation.md).

### Optionale Routen-Voice (15.09.2026, lokal)

Vereinsideen dürfen bis zu drei Gesprächsmomente an prozentualen Routenpositionen definieren. Der gemeinsame Fortschrittskern wird bei Tracker-Autorität ausschließlich durch die Tracker-Telemetrie ausgeführt; die bestehenden persistenten Voice-Effekte übernehmen Claim, Ausführung und Recovery. Der App-/Debug-Sim-Pfad verwendet denselben Kern und bleibt bei Tracker-Autorität gesperrt. Keine zusätzlichen Wegpunkte oder Erfolgskriterien. [Vertrag, Grenzen und Tests](Mission%20Route%20Voice%20Events.md).


### POI-Checkpoint-Kadenz (15.09.2026, lokaler Integrationsstand)

Die POI-Taskberechnung verarbeitet jedes gültige Sample. Reine Zwischenstände
bleiben bis zum nächsten Sample ab fünf Sekunden seit dem letzten bestätigten
Checkpoint im Tracker-RAM; semantische Übergänge und Originaleffekte werden sofort
revisionsgebunden gespeichert. Die POI-Sequenz zählt akzeptierte Checkpoints.
Detektor, Effekte, Hash und Replay bleiben eine gemeinsame Authority-Transaktion.
Alle Bediengeräte sehen denselben bestätigten Stand, keinen privaten Taskpuffer.

Ein fehlgeschlagener Commit hält seinen Zustand und seine Effekte bis zur
Wiederholung fest. Vor geordnetem Ende oder Authority-Wechsel ist ein erfolgreicher
Flush erforderlich; bei bekannter Telemetrietrennung pausiert der Treiber die Uhren.
Bei gesundem Speicher und laufender Telemetrie kann ein harter Abbruch weniger als
fünf Sekunden ungesicherten Taskfortschritt verlieren. Disconnect und Flush vor validierten Intents sind inzwischen in der Runtime
angebunden; Shutdown und der vollständige Abschluss-/Authority-Wechsel bleiben
vor der produktiven POI-Freigabe zu vervollständigen.
Details: [POI-Implementierung, Abschnitt 7](POI%20Tracker%20Migration%20Implementation.md#7-gebündelte-lokale-checkpoints-15092026).


### POI-Runtime-Anbindung (15.09.2026, weiterhin intern gegatet)

Die Execution-Runtime routet intern freigegebene POI-Runs an ihren eigenen
Task-Treiber. APT-Zielankunft, Anflug und Auto-Close werden dabei nicht ausgeführt.
Task-Blocker stammen aus dem bestätigten Manifest; neue Flugbelastung und deren
persistierte Frachtschäden sind zusammen mit dem Recorder noch anzubinden.

Vor POI-Intents validiert die Runtime zuerst die unveränderte Geräte-Revision,
flusht dann synchron ihren Puffer und bezieht nur diese bereits geprüfte Anfrage
auf die durch den eigenen Checkpoint entstandene Revision. Schreibfehler stoppen
den Intent; veraltete Geräteanfragen dürfen keinen Flush und kein Rebase auslösen.
Bestätigte Checkpoints verwenden die vorhandene Authority-Benachrichtigung.
Der Effect-Runner bleibt APT-gegatet; POI-Voice, Szenen und vollständiger Abschluss
sind damit weiterhin keine produktiv freigegebene Ausführung.


### POI-Voice nach APT-Muster (15.09.2026, intern gegatet)

POI speichert den aus Originalfunktionen erzeugten Prompt samt Befund und
Triggerdaten gemeinsam mit `POI_TASK_OBSERVED`. Der bestehende VoiceService
übernimmt Synthese, persistierte Job-ID, exklusive Playback-Lease und Wiederaufnahme.
Langsame Ansagen dürfen Telemetrie und Cargo-Intents nicht blockieren.

`POI_VOICE_TEXT_READY` speichert den erzeugten Text und das Original-Erzählgedächtnis
vor der Playback-Freigabe. Ein fehlgeschlagener Commit hält die Wiedergabe zurück;
der spätere Playback-/Voice-ACK ist eine eigene Grenze. Doppelte ACKs dürfen kein
neues Gedächtnis oder eine zweite Wirkung erzeugen. Entfernte/beendete Runs sperren
verspätete POI-Ausgabe. Nur POI-Voice-Effekte sind intern zusätzlich ausführbar;
POI-Szenen und der vollständige Abschluss bleiben gesperrt.

Kontextbuilder, Originalquellen, Vergleich mit v383/v396 und Nachweise:
[POI-Implementierung, Abschnitt 9](POI%20Tracker%20Migration%20Implementation.md#9-originale-poi-voice-und-apt-erfahrungen-15092026).

POI-Nachbesserung vom 15.09.2026: Die Textbestätigung erfolgt bereits vor der
Audiosynthese, nicht erst vor Playback. TTS-Fehler dürfen bestätigten Text und
Erzählgedächtnis nicht verlieren. Bei Schreibfehler bleibt der Text lokal für
einen erneuten Commit erhalten; bei Neustart wird bereits bestätigter Text vom
Missionseffekt wiederverwendet. APT verwendet den zusätzlichen POI-Schritt nicht.
[Implementierung und Nachweise](POI%20Tracker%20Migration%20Implementation.md#11-poi-textbestätigung-vor-tts-15092026).

### Vollständiger POI-Vertrag (15.09.2026, separate Alpha-Capability)

Die vorstehenden POI-Teilschritte sind durch den vollständigen Standard-POI-Anschluss
ergänzt. Nur ein validiertes `ga.mission-poi-execution-recipe.v1` mit
`ga.mission-poi-lifecycle.v1` und vollständigem `ga.mission-poi-effect-plan.v1`
darf den gemeinsamen Flug-/Szenen-/Cargo-/Abschlussablauf ausführen. Task-only-Rezepte
bleiben interne Tests. `mission.poi.v1` setzt den POI-Opt-in und das Alpha/APT-Gate
voraus; die allgemeine Standardfreigabe bleibt geschlossen.

Der POI-Lifecycle entscheidet anhand der Originalregeln über Flugnachweis,
Abschlussort, Heimkehr und Taskfehlschlag. APT-Ankunftsgeometrie darf weder das
Arbeitsziel noch einen erlaubten POI-Abschluss ersetzen. `POI_LIFECYCLE_OBSERVED`
sichert diese Freigaben; Taskfortschritt und Navigation behalten eigene Verträge.
Beim Abschließen nach Neustart muss der gespeicherte Recorder vor jedem neuen
Checkpoint wiederhergestellt sein. Text-Ready behält seinen bestätigten Zeitpunkt
auch beim späteren Voice-ACK.

[Implementierung, vollständige Befundliste und Nachweise](POI%20Tracker%20Migration%20Implementation.md#13-vollständiger-standard-poi-anschluss).
Die dort ausgewiesenen Unit-/Differentialtests ersetzen keine MSFS-/Mehrgeräte-
Feldfreigabe. Für weitere Missionstypen dient der
[Migrationsleitfaden](Tracker%20Mission%20Migration%20Guide.md) als verbindlicher Einstieg.

### Gemeinsamer Alpha-Schalter ab Tracker v409

Der bestehende Desktop-Schalter steuert alle ausdrücklich freigegebenen
Tracker-Rezepte (derzeit APT und Standard-POI). Die separate POI-Prozessvariable
entfällt. Bestehende Einstellungs-/IPC-Namen bleiben kompatibel; neue Familien
benötigen weiterhin ihren vollständigen Rezept-/Capability-Nachweis. Stable
bleibt ausgeschlossen. [Bedienung](Tracker%20v409%20Mission%20Authority%20Switch.md).

## Feldtest-Fixes vom 15.09.2026 (Tracker v410)

- Cloud-Seeds enthalten absichtlich keine Live-Telemetrie. Auch vor `MISSION_STARTED`
  muss der Tracker Boden-/Stillstandsdaten verarbeiten. `PREFLIGHT_GROUND_OBSERVED`
  aktualisiert nur `onGround`/`groundStill`; keine Flugphasen, Landung, Recorder-
  oder Voice-Effekte. Wiederholte unveraenderte Samples schreiben nichts; alte
  Samples werden verworfen. Rollen, Offground, Pause/Menu und ungueltige
  Geschwindigkeit sperren die Bodenaktionen. Gilt gemeinsam fuer APT und POI.
- Projektionen muessen Manifest-Metadaten erhalten: `pilotId` und `aircraftLabel`
  werden ins EFB uebertragen; die Signatur verwendet vorrangig die Pilot-ID des
  autoritativen Manifests. Ein Display-Fallback darf keine echte Identitaet ersetzen.
- Freigegebene Tracker-Payload-Policy: bei Vorbereitung erzeugt `syncInitialPayload`
  einen dauerhaften `payload.sync_manifest_state`-Effekt. Der Simulatorhandler
  verwendet `replaceNonPilotPayload`: Pilotstation 1 und Fuel bleiben erhalten,
  alle Nicht-Pilot-Gewichte ergeben sich aus den geladenen Manifestpositionen,
  einschliesslich geerbter persistenter Ausruestung. Pending Cargo bleibt bei 0.
  Weitere Ladeaenderungen verwenden denselben Sollstand, keine Addition zur
  versehentlichen Sim-Beladung. Die originale Baseline bleibt fuer Recovery erhalten;
  bestehende Wiederherstellung bei Abort/Reset bleibt bestehen. Standalone-Aufrufer
  ohne diese Optionen behalten ihre bisherige additive Payload-Policy.
- Pilotengewicht (Kandidat vom 10.12.2026): Der Tracker übernimmt ein
  optionales persönliches Profilgewicht bei der ersten Beladung am stehenden
  Flugzeug. Die Übernahme erfolgt vor dem Erfassen der Recovery-Basis. Bei
  einer vom vorherigen Lauf übernommenen Basis ersetzt der aktuelle
  Pilotenwert nur den Pilotenanteil. Das Profilgewicht gehört zur persönlichen
  Flugzeugbeladung und zählt weder als Missionszuladung noch zur Pax-Zahl.
  Missionsänderungen und der reguläre Rückbau verwenden den erfassten Stand.
  Bei einer unklaren Station oder abweichendem Sim-Readback zeigt W&B den
  beobachteten Wert und den Hinweis zur Übernahme.
- PA24: bei Ersatzpolicy volle Sitz-/Charakter-/Gepaeckwerte schreiben. Die originale
  Recovery-Baseline ist kein gueltiger Vergleich fuer spaetere Schreiboptimierungen.
  Bestehende Readback-/Stabilisierungspruefungen bleiben aktiv; reale Ueberladung
  und zu viele Manifestpassagiere bleiben Fehler.
- EFB/Toolbar: direkter Button `Audio auf PC ausgeben` zusaetzlich zur vorhandenen
  Auswahl. Er benutzt `settings_update` mit zentraler Revision und `target.mode=pc`;
  keine zweite Playback-Autoritaet. Die bestehende zentrale Lease beendet die
  bisherige Ausgabe. Ein laufender Clip kann beim Wechsel neu beginnen.

Regressionen: Cloud-Start ohne Live-Seed, Bewegungs-/Pause-Gegenfaelle,
Manifestprojektion und Signatur, voller PA24/Standard-Sim, wiederholtes Laden/
Entladen mit unveraenderter Recovery, initialer Payload-Effekt genau einmal,
PC-Button. Payload-Standalone-Differentialtest weiterhin unveraendert bestanden.
Realer MSFS-Feldtest der neuen Version bleibt erforderlich.

### Cargo-Bedienlatenz: lokale ACK-Projektion und opportunistische Pakete (16.09.2026)

Dieser lokale Kandidat ersetzt das vorherige 500-ms-Ruhefenster/2-s-Maximum
für die UI-Intent-Queue: Bedienaktionen bekommen keinen künstlichen Timer.
Pakete entstehen nur aus bereits wartenden kompatiblen Cargo-Aktionen.
Revisionsprüfung, atomare Batch-Validierung, Signatur-/Run-/PAX-Grenzen und
persistente Simulator-Effekte bleiben erhalten. Direkt aufeinanderfolgende
identische Anfragen dürfen ein Ergebnis teilen, aber nicht über eine dazwischen
liegende Gegenaktion oder Signatur hinweg.

Die lokale HTTP-Antwort darf die aktuelle bestätigte Missionsprojektion als
`missionSnapshot` beilegen. Clients dürfen dadurch den zusätzlichen GET
überspringen; die Annahme eines Intents bestätigt weiterhin nicht automatisch
seine ausstehenden Sim-Effekte. Fehlende Darstellung löst nur Hintergrundabgleich
aus, keinen automatischen erneuten Mutationsversuch. Veraltete Poll-Antworten
dürfen neuere Bestätigungen nicht überschreiben. Das Zusatzfeld betrifft den
Loopback-Transport und vergrößert keine regelmäßigen Worker-Telemetriepakete.


### 2026-12-11 – v706: Freie Pax-Fragen ohne Revisionspruefung

`pax_free_question` und `pax_not_understood` pruefen `expectedRevision` nicht mehr, weder am Executor
(Adapter `validateSnapshot`) noch am Eingang (`canRebaseIntentRevision` in tracker.js). Mission und Lauf muessen
weiter stimmen. Beide Intents aendern keinen Missionsfortschritt, sie fordern nur eine Pax-Stimme an.
Fachliche Tore wie `freeQuestionAvailable`, Abwehr und Drossel pruefen weiter den frischen Stand.
Hintergrund: Im Feldtest am 11.12.2026 gingen unter Last Fragen mit `mission_revision_conflict` verloren
(docs/Pax Tasks.md).

### 2026-09-17 – v427: Revisionspruefung am Executor und weniger Publikationsarbeit

Bei aktivem Missionsprozess reicht Cockpit-Control die originale Client-Revision
weiter. Der Worker prueft sie synchron am Ausfuehrungsort mit den bestehenden
semantischen Rebase-Guards; keine getrennte Vorab-RPC mit spaeterer Verwendung
einer Elternprozess-Revision. Run-/Sessionpruefung bleibt am Eingang.
Unveraenderte Authority-Projektionen werden wiederverwendet, IPC-Diffs vermeiden
rekursive JSON-Serialisierung. Dauerhafte Commit-Speicherung bleibt erhalten.
Debug-/Missionstestlogging erfolgt begrenzt und asynchron. Neue kumulative
Kostenmarker trennen Projektionen, Persistenz und Log-I/O. Einzelheiten und
Testumfang: `Tracker-v427-Release.md`. MSFS-Latenz bleibt im Feld zu verifizieren.


### 2026-09-17 – v429: weniger Arbeit pro Ereignis, faire Worker-Effektverarbeitung

Der interne Resume-Bundle-Updatepfad verwendet unveraenderte Missionsdaten
weiter und ersetzt nur die neuen Replay-/Execution-Felder. Das bestehende
Groessenlimit wird weiter per JSON-Wiregroesse geprueft; externe Eingaben und
Rueckgaben bleiben abgetrennte Kopien. Keine Lockerung fachlicher Guards.

Nur der Missionsworker gibt nach jedem abgearbeiteten Effekt per setImmediate
Zeit fuer IPC, Timer und I/O-Rueckmeldungen frei. Die direkte Original-Cargoqueue
behaelt ihren separaten Startpfad. Folge-Durchlaeufe nach Sprachbestaetigungen
werden zusammengefasst; Bestaetigungen selbst bleiben einzeln und geordnet.
Die POI-Freigabe fuer gemeinsame Effekte wird einmal pro Snapshot statt fuer
jeden historischen Effekt bestimmt; es werden nur ausstehende Effekte projiziert.
Legacy-Ausfuehrung behaelt ihr bisheriges Scheduling. Die Fuenf-Sekunden-Sicherung
bleibt unveraendert. Feldtest muss die Ende-zu-Ende-Latenz weiter belegen.


## Tracker v430: kleinere Zustands- und Voice-Persistenzarbeit

Der Missionsworker verwendet einen privaten Publication-Reader, der unveraenderte
Missionspaket-/Reducer-Daten anhand ihrer Identitaet kopiert und wiederverwendet.
Transportrevisionen bauen nur veraenderliche Header/Journale neu auf. Die Quellen
muessen weiterhin durch neue Objekte ersetzt werden; der Reader und seine geteilten
Rueckgaben sind ausschliesslich intern und read-only. Oeffentliche Getter bleiben
abgetrennte Kopien. IPC-Struktur, Revisionspruefung und Missionssemantik bleiben gleich.

Der Voice-Cache v2 speichert unveraenderte Audiodaten einmalig als SHA-256-adressierte
Binaerdateien neben dem bisherigen Index (`<storageFile>.audio`). Statusaenderungen
schreiben nur den kleinen JSON-Index, asynchron und zusammengefasst. Erst nach
atomarem Indexwechsel werden nicht mehr referenzierte Audiodateien entfernt.
V1-Caches werden gelesen und beim naechsten Speichern migriert; einzelne fehlende
oder beschaedigte v2-Audiodateien verwerfen nur ihren Eintrag. Aeltere Tracker
koennen den v2-Voice-Cache nicht lesen; Missionscheckpoint und Cargo-Recovery sind
davon unabhaengig. Die Fuenf-Sekunden-Missionssicherung bleibt unveraendert.


### Bush Pickup / Recon: zusätzliche Verträge

- Neue Rückflugprofile erfordern `mission.bush-return.v1`; das bestehende Strip-
  Gate ist keine Freigabe für Aufnahme-/Rückflugabläufe.
- Der unveränderliche Bush-Vertrag und die privaten Voice-/Scene-Rezepte müssen
  übereinstimmen. Recon wird nur mit vollständigem validiertem POI-Rezept übernommen.
- Aufnahme-PAX werden erst nach dem zugehörigen physischen Boarding-ACK geladen.
  Signatur und Bestätigung der Aufnahme sind eigene Schritte. Danach gelten Heimat
  und Heimfracht als Abschlussbedingungen; das Abholziel bleibt Szenenanker.
- Die Abholszene wird einmal vorgeladen und nach Bestätigung terminal abgeräumt.
  Wiederholte Samples oder ein Resume dürfen keine zweite Aufnahmeansage auslösen.
- Bodenaktionen benötigen echte frische Telemetrie. Interpolation hilft bei
  Flugsegmenten, autorisiert jedoch kein Boarding, keine Signatur oder Entladung.
- Der vorhandene Missionsprozess, RAM-Zustand und asynchrone Checkpoint bleiben
  zuständig. Es werden keine zusätzlichen Cloud-Writes pro Sample eingeführt.


### Cloud-Laden bei Tracker Authority (01.10.2026, Implementierung)

`mission.cloud-load.v1` wird nur mit freigegebener Tracker-Ausfuehrung beworben.
Der Tracker pollt den Seed auch bei aktivem Run. Ohne Run wird ein gueltiger
Cloud-Seed bei verbundenem Simulator automatisch geladen und vorbereitet.
Eine andere, neuere Mission erscheint als `pendingCloudMission` in allen
Authority-Snapshots; App und EFB fragen einmal pro Seed und Run nach Ersetzung.
Die Bestaetigung bindet Seed-Zeitpunkt, Run-ID und Revision. Erst nach
erfolgreichem Abbruch inklusive Payload-Restore und Szenenbereinigung wird
die neue Mission aktiviert. Alte Web-Runs werden dabei explizit bereinigt
und freigegeben, ohne einen Browser-Owner zu uebernehmen. Cloud-Pulls verwenden
bei dieser Capability keine Legacy-Geraeteuebergabe mehr. Ablehnung belaesst
den laufenden Run. Stable und Tracker ohne Opt-in behalten ihren bisherigen Pfad.
Tracker v461 wird als Alpha-Fix veroeffentlicht. 63 relevante Core-/Cloud-/EFB-Tests
bestehen; zwei bereits vorher fehlschlagende Legacy-Selbsttests bleiben offen.
Der Windows-Build verwendet pkg ohne Bytecode-Vorkompilierung. Die reale
In-Sim-Abnahme steht noch aus.


### v462: Cloud-Recovery und EFB-Banner (01.10.2026)

Feldtest v461: Neuer Cloud-Auftrag wird erkannt, der alte Legacy-Run bleibt
jedoch stehen; Relay-Intents enden mit authority_timeout. Ursache: Der
SimConnect-Szenencontroller und der Cloud-Snapshot-Leser wurden aus einem
fremden Scope aufgerufen. Cleanup wird jetzt bei Simulatoranbindung explizit
registriert, der Snapshot-Leser wird an SimConnect inklusive Reconnect
weitergereicht und von ACK sowie Telemetrie gemeinsam verwendet.

App und EFB merken eine beantwortete Rueckfrage pro Mission und Run auch bei
Fehlern; ein neuer Seed-Zeitpunkt derselben Mission oeffnet keinen neuen Dialog.
Erneutes Laden erfolgt explizit ueber den Banner. Der EFB-Ladebanner bleibt
auch bei einem Legacy-Run ohne darstellbares Briefing sichtbar.


### v464: Cloud-Laden und Missionsbeginn getrennt (02.10.2026)

Cloud-Erkennung bietet einen manuellen Lade-Schritt auch ohne aktiven Run.
Bestaetigtes Laden bereinigt gegebenenfalls den alten Run und uebernimmt den
neuen Auftrag in Phase planned. Es sendet kein prepare_mission und erzeugt
keine neuen Szenen-, Boarding- oder Voice-Effekte. Erst der separate Banner
Mission beginnen sendet prepare_mission. Die bisherigen Aussagen zur
automatischen Vorbereitung bei Cloud-Laden sind damit ersetzt.


### Wiederaufnahme vor einem neuen Startseed (04.10.2026)

Acquire mit resumed=true darf keinen vorhandenen Run mit dem anfangs geplanten
Browser-Zustand ueberschreiben. Zuerst den privaten Run lesen, dann vorhandenen
Web-Fortschritt wiederherstellen oder den Tracker-Beobachterpfad verwenden.
Ein neuerer gueltiger lokaler Runtime-Snapshot bleibt gegen einen aelteren
geplanten Tracker-Stand geschuetzt. Aktive App-Runtime wird nicht rueckwaerts
restauriert. Hintergrund-Uploads und lokale Snapshot-Timer sind waehrend
Acquire/Recovery gesperrt. Unbestaetigte oder nicht zum Run passende Recovery
bleibt ein Blocker; kein automatischer Reset und kein Midflight-Handoff.

Ein Snapshot-ACK ohne Ausfuehrungshash ist kein erfolgreicher Handoff. Die
unveraenderte Prepare-Validierung meldet den konkreten Projektions-/Driftfehler;
Commit bleibt an gueltige Hashes, Revision und Handoff-ID gebunden. Der Fehler
ist sichtbar und die fehlgeschlagene Stufe steht im Phasenlog. Auch eine fehlende
Tracker-Projektion bei gleicher Missions-ID loest Beobachter-Recovery aus.
Nachweise: tools/mission-start-resume-selftest.mjs und
tools/tracker-interface-regression-selftest.mjs.

### Vorstart-Checkpoint und Fire-Cloud-Identitaet (04.10.2026)

Ein geplantes Journal mit ausschliesslich CARGO_STATE_CHANGED darf aktuelle
Vorstart-Telemetrie und Payload im Seed nachziehen. Der Handoff uebertraegt einen
Revision-0-Checkpoint nur bei driftfreiem planned-Zustand ohne Started-/Airborne-
Evidenz und ohne Effekte. Das aktuelle Manifest bleibt im Seed erhalten; Cargo-
Vorstartaenderungen werden nicht als neue Laufzeitaktionen abgespielt. Der Tracker
prueft weiterhin planned, Revision 0, keine Effekte und den Zwei-Phasen-Vertrag.
Expliziter Reset trennt das Journal der alten Ausfuehrung auch bei gleicher
Dispatch-Missions-ID; Wiederaufnahme und Reconnect behalten ihren Verlauf.

Fire-Watch-Cloud-Seeds koennen die aktive fireScenario.missionId als bestehende
Runtime-Identitaet verwenden. Das gilt ausschliesslich fuer poi/fire_watch mit
enabled=true und type=fire_watch; allgemeine Identitaetspruefungen bleiben aktiv.

### Öffnungsabgleich der App (2026-10-08, noch nicht veröffentlicht)

- Bei aktiviertem Auto-Sync liest die App beim Öffnen, Anmelden und Wiederanzeigen zuerst das vollständige Cloud-Profil. Vorgemerkte lokale Uploads werden nicht vorher gesendet. Die angenommene lokale Mission wird auch bei bereits bekannter Revision durch den aktuellen Cloud-Missionsslot ersetzt; ein leerer Slot entfernt die lokale Mission.
- Ein lokaler Entwurf wird weder ersetzt noch hochgeladen. Die App vergleicht nur die Cloud-Missionsidentität mit der zuvor angenommenen lokalen Mission und zeigt im Entwurfsbereich einen Hinweis auf eine andere aktivierte Mission oder eine Cloud-Löschung. Eine reine Profilrevision erzeugt keinen Missionswechsel-Hinweis.
- Bei Netzwerkfehlern bleibt die lokale Mission erhalten. Antworten nach Pilotwechsel oder neuer Generierung werden verworfen; gleichzeitige Öffnungsereignisse teilen einen Abruf.
- Nach erfolgreichem Cloud-Abgleich darf ein abweichender alter Tracker-Lauf die App-Mission nicht wiederherstellen. Die Darstellung der App wird ohne Sim-Clear/Abort neu aufgebaut. Die bestätigte Übernahme veröffentlicht anschließend einen Server-Aktivierungsvermerk; ab Tracker v500 bereinigt und ersetzt der Tracker den alten Run anhand dieses Vermerks (siehe Gemeinsamer Missionsslot).
- Automatische reine Missionsuploads vergleichen vor der CAS-Schreiboperation die frisch gelesene Cloud-Missionsidentität. Ein anderer oder gelöschter Cloud-Auftrag darf nicht durch eine alte lokale Mission wiederbelebt werden. Beim Verwerfen eines Entwurfs wird zuerst der Cloud-Missionsslot geladen.


## 08.10.2026 – Gemeinsamer Missionsslot mit Serverrevision (Tracker v500)

Annehmen und bestätigtes Löschen veröffentlichen einen ausdrücklichen `missionChange` (`activate`/`clear`, erwartete Missionsrevision, Operation-ID). Der Worker vergibt atomar mit dem Profil-Commit `missionControl` im Head: Schema `ga.cloud-mission-control.v1`, Server-Epoch, unabhängige Missionsrevision, Missions-ID oder Löschstatus, Hash der Missionskomponente und Serverzeit. Profil-/Fortschrittsänderungen erhöhen diese Missionsrevision nicht. Ein Client ohne ausdrücklichen Missionswechsel darf den kontrollierten Slot auch mit `force` nicht durch eine andere Mission oder einen alten leeren Stand ersetzen.

Der Tracker prüft den bestehenden Cloud-Poll, verifiziert Kontrollvermerk und Seed und ersetzt den älteren Run über den vorhandenen Abbruch-/Sim-Bereinigungspfad. Nach Bereinigung liest er nochmals den Head; ein inzwischen ersetzter Auftrag wird nicht geladen. Der neue Seed wird als `planned` mit Tracker Authority übernommen, ohne `prepare_mission`, Boarding oder Voice. Löschung erfordert explizit `activeMission=null` und `activeMissionTrackerSeed=null`; Netzwerkfehler, HTTP 404, fehlender Kontrollvermerk und ungültige Seeds sind keine Löschung. Benötigte Sim-Bereinigung bleibt bei fehlender Verbindung ausstehend. Die angewandte Revision wird pro Pilot/Kanal erst nach erfolgreichem Authority-Checkpoint gespeichert, damit abgebrochene/beendete Aufträge nach Neustart nicht erneut laden. Ab Tracker v545 werden auch Legacy-Profile mit vollstaendig validiertem Tracker-Seed automatisch uebernommen; zwei frische Lesepruefungen binden die Uebernahme an dieselbe Missions-/Seed-Auswahl. Unversionierte Leerantworten sind weiterhin keine Loeschung. Ein serverkontrollierter Slot wird nie auf eine unversionierte Antwort zurueckgestuft. Nicht unterstützte oder fehlende Tracker-Seeds werden abgewiesen, ohne den alten Run abzubrechen.

Cloud-Anstoß (ab Tracker v600, Fähigkeit `mission.cloud-knock.v1`): Nach jedem erfolgreichen Cloud-Schreiben, das
`activeMission`, `activeMissionTrackerSeed` oder `freeflightNavigation` ändert (Annahme, Löschen, Ersetzen,
Abschluss, manuelles Speichern), schickt die Web-App über den Relay `cloud_mission_changed` ohne Missionsdaten.
Der Tracker liest daraufhin sofort den Cloud-Head über denselben Prüfpfad wie beim Poll; mehrere Anstöße teilen sich
einen Lesevorgang. Die Cloud bleibt alleinige Quelle, der Anstoß ist nur ein Weckruf. Der Poll bleibt als
Sicherheitsnetz: alle 30 s bei verbundenem Relay, alle 5 s ohne Relay, plus einmal nach jedem Relay-(Wieder-)Aufbau.
Ein noch nicht abgeschlossener Abgleich (`pending`, `cleanup_pending`, `load_pending`, `retry`, `cloud_changed`,
`run_changed`, `control-stale`) wird wie bisher alle 2,5 s wiederholt, Lesefehler nach 10 s; `unversioned` bleibt
beim normalen Takt. Höchstens ein durch Anstöße ausgelöster Lesevorgang alle 2 s. Konnte die App den Anstoß nicht
senden (Relay weg, Tracker noch nicht gehört), holt sie ihn mit dem nächsten Tracker-Heartbeat nach, längstens 30 s.
Vorher lief er fest alle 2,5 s (rund 35.000 Worker-Anfragen pro Tracker und Tag). Ohne laufenden Tracker lädt er die
Mission wie bisher beim Start.

App-Entwürfe bleiben lokal isoliert. Beim Öffnen ersetzt der aktuelle Cloud-Slot eine angenommene alte App-Mission; während eines Entwurfs erscheint nur ein Hinweis. Vor destruktiver Annahme-/Löschbereinigung muss der Worker `capabilities.missionControl=true` liefern. Rollout: zuerst Worker, dann Web-App und Tracker-EXE v500. Kein neues SDK-Paket erforderlich. Kontrollmetadata verwendet denselben Head-Abruf; nur bei Missionswechseln werden zusätzliche frische Kontrolllesungen vor/nach Bereinigung benötigt.


## 09.10.2026 – Fracht-Boarding ohne Abflug-PAX (Tracker v508)

Der Simulator-Effekt `scene.boarding` wird nach Run-/Authority-/Plan-Pruefung logisch abgeschlossen, wenn das verbindliche normalisierte Cargo-Manifest keine Passagiere mit Pickup am Abflug enthaelt. Fracht und erst am Ziel aufzunehmende Passagiere benoetigen keine Abflug-Boardinganimation. Ein fehlender Cargo-Snapshot behält den bisherigen Simulator-/ACK-Pfad. Erwartete Abflug-Passagiere behalten die echten ACK-Fehler (`no_passengers`, `no_scene`); diese werden nicht pauschal als Erfolg behandelt.

Ursache des Testerfehlers: Eine reine Frachtmission bekam `noop/no_passengers` auf den unnoetigen Boardingbefehl. Der Tracker setzte den Run deshalb von boarding nach prepare/boarding_failed zurueck und sperrte die Manifestaktionen. Bestehende betroffene Runs koennen nach Runtime-Update erneut Boarding starten; kein Missionsreset ist erforderlich. Pflichtfracht, Signatur und Payload-/Startfreigaben bleiben unveraendert.

Regressionsnachweise: Simulator-Effekt-Matrix fuer leeres/Fracht-/Ziel-PAX-/Abflug-PAX-Manifest, fehlenden Snapshot und Run-Konflikt; produktiver Runtime-/Authority-Test fuer Beladen, Pflichtfracht, Signatur und Missionsstart; weiterhin echter Boarding-ACK bei Abflug-PAX. Rollout auf Origin und Stable vom Nutzer am 09.10.2026 ausdruecklich freigegeben. Validierung: 642 Missions-/Authority-Tests bestanden; gepackter Node-18-Missionsprozess mit `MISSION_PACKAGED_PROCESS_SMOKE_OK` und Worker-Exit 0. Der Windows-/MSFS-Feldtest des Testerfalls erfolgt nach Bereitstellung.


### Terminales Debrief-Schließen (12.10.2026, lokaler Stand)

`close_debrief` bestätigt ausschließlich die Präsentation eines bereits
abgeschlossenen Tracker-Laufs. Der authentifizierte Cockpit-/Relay-Pfad prüft,
dass kein neuer Lauf aktiv ist; die Authority prüft terminale Phase/Flags,
Tracker-Autorität sowie exakte Mission, Run-ID und Revision. `debriefClosedAt`
ist atomar persistiert und Bestandteil der kompakten öffentlichen Projektion.
Wiederholungen sind wirkungslose Bestätigungen. Execution-Revision, fachliche
Events, Simulator-Effekte, Flightlog und Payload-Baseline werden nicht verändert.
App und EFB schließen erst nach ACK bzw. gespeichertem Marker. Ein Fehler
behält das offene Debrief; eine neue Mission bleibt vor altem Cleanup geschützt.
Die App übernimmt den Marker auch nach Wiederverbindung und räumt nur den
passenden lokalen Auftrag auf. Die bereits bestehende Standalone-/Legacy-
App-Bereinigung bleibt erhalten. Siehe EFB-Development-Plan, Abschnitt vom
12.10.2026, für die lokale Validierung und verbleibenden Feldnachweis.


## 16.10.2026 – Cloud-Auswahl und geladener Simulator (Tracker v545)

Der bestaetigte Cloud-Slot bestimmt die Missionsauswahl. Ein abweichender
aktiver Tracker-Lauf wird auch bei bereits bestaetigter Cloud-Revision sauber
abgebrochen, Payload restauriert, Szenen bereinigt und erst danach durch den
aktuellen geplanten Auftrag ersetzt. Reine Wiederholungen nach Abschluss oder
Abbruch starten denselben konsumierten Auftrag nicht neu. Das gilt ebenfalls
fuer explizite serverkontrollierte Loeschungen mit unerwartetem lokalem Lauf.
Legacy-Seeds verwenden denselben Bereinigungs-/Authority-Pfad und einen eigenen
persistenten Konsumvermerk, keinen erfundenen Server-Aktivierungsvermerk.
Netz-/Seedfehler, unversionierte Leerantworten und Cloud-Wechsel waehrend des
Abgleichs bleiben wirkungslos. Erforderliche Bereinigung wartet auf eine
frische, geladene Simulatorwelt; ein fehlender Sim wird nicht umgangen.

Die App ersetzt bei Cloud-Pulls ihre angenommene Auswahl durch den Cloud-Auftrag,
ohne einen fremden Tracker-Lauf zur Uebernahme anzubieten. Fortschritt einer
identischen Tracker-Mission bleibt autoritativ. Bei abweichendem Lauf zeigt sie
einen passiven Synchronisationshinweis ohne Uebernahmebutton; Entwuerfe und
laufende Generierung behalten ihre bestehenden Schutzregeln.

`startReadiness` ist eine fluechtige Tracker-Projektion, kein gespeicherter
Missionsfortschritt. Freigabe erfordert laufende Simulation, frische isolierte
INT32-`CAMERA STATE`-Telemetrie (Live-Flugansichten 2–8), keine Pause/kein Slew,
eine plausible Position ausserhalb 0/0 und 0/90 und drei Sekunden bestaetigten
Stillstand am Boden: GS <= 0,5 kt, Positionsabweichung <= 3 m, maximal 6 s
Abstand/Alter der Samples (`START_READINESS_MAX_AGE_MS`; vorher 2,5 s, das liess
den Start direkt nach dem Laden zwischen "Warte auf Simulatordaten" und neu
gestarteter Stillstandspruefung flackern, weil der ausgelastete Sim das
1-Hz-Paket verspaetet liefert). Pause, Menue und SimStop entziehen die Freigabe
weiter sofort ueber eigene System-Events. App- und EFB-Banner nutzen dieselbe
Grenze. Diagnose im Tracker-Log: `MISSION_START_READINESS` (jeder Wechsel mit
Grund, Paketabstand, GS), `MISSION_START_SOURCE_LATE` (verspaetetes Paket mit
`likely=tracker_busy|simulator_stall|readiness_link` aus Event-Loop-Verzoegerung
des Trackers und Luecke der bildbasierten Haupt-Telemetrie) und
`MISSION_START_READINESS_HANDOVER_DELAY` (Uebergabe in den Missionsprozess > 1 s). Menü-/Warte-/Hangar-/Lade-Kamerazustaende suspendieren
auch die Missions-Telemetrie, selbst wenn MSFS noch Sim=1 meldet. DialogMode
allein sperrt nicht, da auch ein offenes Cockpit-EFB DialogMode ausloest.
Die Cockpit-Telemetrie wird auch ohne Tracker-Authority fuer die ausstehende
Bereinigung beobachtet; alte Web-Laeufe verarbeiten sie nicht als Fortschritt.
Kein Abflugplatz-/Distanzvergleich: Start an einem fremden Platz bleibt erlaubt.

Bis zur Freigabe fehlen prepare_mission, start_boarding, confirm_load und
start_mission in der oeffentlichen Aktionsliste; direkte Intents werden vor
Seiteneffekten abgewiesen. Vorgemerkte Szenenvorbereitung, Boarding und
Vorstart-Payload-Sync warten ohne fehlgeschlagenes Dispatch-Journal und setzen
bei Freigabe fort. Detach, Pause, Bewegung, Menue und Telemetrieausfall entziehen
die Freigabe. IPC-/HTTP-/Relay-Projektionen verwenden denselben Status; die
Elternprozess-Lesekopie laesst auch ohne neue Samples keine veraltete Freigabe
stehen. Keine persistierte Freigabe und kein automatischer Missionsbeginn.

Validierung: 246 gezielte Core-/Cloud-/App-/Runtime-/Effekt-/API-/Kindprozess-
Tests bestanden, darunter reale IPC-Startfreigabe bei fremdem Flugplatz. Der
Windows-/MSFS-Feldtest bleibt offen. SDK-Kamerazustaende:
https://docs.flightsimulator.com/msfs2024/html/6_Programming_APIs/SimVars/Camera_Variables.htm


## 16.10.2026 – Startfreigabe unabhaengig vom grossen GPS-Paket (v550)

Die Freigabe wird in Produktion ausschliesslich aus einer eigenen rein lesenden
SimConnect-Verbindung gespeist. Ein geschlossenes erforderliches FLOAT64-Paket
uebertraegt Kamera, Slew, Lat/Lon/Hoehe, Bodenstatus, GS und Kurs; dieselbe Verbindung
liefert Sim-/Pause-Systemzustand. Dies ersetzt fuer die Startfreigabe das
Zusammenfuehren der getrennten Kamera-/Slew-Werte mit dem optionalen GPS-Paket.
Kamera-Liveansichten, Menuepositionsausschluss, Bodenstillstand3s und Datenalter
max2.5s bleiben identisch. Keine neue Tracker-Missionsausfuehrung aus diesen
Daten: der dedizierte IPC-Aufruf aendert nur fluechtige StartReadiness.
GPS-/Motion-IPC und eigentliche Fortschrittsverarbeitung bleiben getrennt.

Die Latest-value-Queue fuer die Freigabe ist unabhaengig vom GPS-/Motion-IPC
und an die Simulatorgeneration gebunden. Alte Verbindungen koennen eine neue
Freigabe nicht widerrufen oder erzeugen. Detach stoppt die Datenquelle; eigene
Verbindungsfehler, ungueltige Pakete und fehlender Sim-/Pause-Nachweis sperren.
Systemereignisse erneuern keine alte Position. Bei Ausfall gibt es keinen
Rueckfall auf GPS-Daten zur Startfreigabe. Die frische Position steht auch
der Simulator-/Szenenanbindung zur Verfuegung, damit eine Freigabe nicht mit
einer alten/fehlenden Position aus dem grossen Paket kombiniert wird.

Regressionen: produktive Quellklasse inkl. Menu/Pause/Slew/Bewegung/Stale/
Reconnect/Retired-Handle; echter Worker mit GPS-Stillstand und ungueltigem
GPS-Folgewert; keine Missionsrevision allein durch Startdaten. Gepackter
Node18-ARM64-Prozess bestaetigt neuen IPC-Pfad und Entzug durch null-Sample:
MISSION_PACKAGED_INDEPENDENT_READINESS_OK, MISSION_PACKAGED_PROCESS_SMOKE_OK,
Worker-Exit0. Windows-/MSFS-Abnahme separat.

## 29.10.2026 – Route Reset auf die Dispatch-Route (Web v2289, Tracker v604)

Route Reset springt auf die Route zurück, wie sie beim Dispatch, bei Direct To oder beim SAR-Wechsel zum Krankenhaus
entstanden ist (`window._routeResetWaypoints`, gespeichert als `routeResetWaypoints` im Missionsstand). Kartenänderungen
überschreiben sie nie; `_missionRouteWaypoints` folgt weiter der bearbeiteten Route, weil Seed, Export und Fortschritt
sie so lesen. Vor dem Entfernen eigener Wegpunkte fragt die App nach. Ohne Tracker bleibt die normale Cloud-Synchronisation.

Freiflug mit Tracker: `navigation_adopt` nimmt optional `resetPoints` (die Dispatch-Route der App). `adoptCloud` behält
bei derselben `planId` die bisherigen `resetPoints`, wenn der Plan nach Bearbeitungen erneut aus der Cloud kommt.
`freeflightNavigation` (`ga.freeflight-navigation.v1`) führt die Dispatch-Route optional als `resetPoints`; ältere
Tracker verwerfen das Feld. Missionsläufe setzen weiterhin auf die ursprüngliche Missionsroute des Laufs zurück.

## 14.11.2026 – Schwellen-Meldungen für Pax-Komfort und Ladungszustand (Tracker, unveröffentlicht)

`ga-tracker-client/tracker-mission-distress-voice-core.js` ergänzt die Flug-Voice um einmalige Schwellen-Meldungen.
Neue Erfolgsregeln gibt es dabei nicht:

- Pax-Komfort (`comfortScore` aus `mission-comfort-core.js`) unter 50 %: `pax_distress/queasy` (ihm wird übel);
  unter 30 %: `pax_distress/sick` (Spucktüte, bitte bald landen). Nur in der Luft und nur vor der Anflugansage.
  Die Meldungen zählen nicht gegen die drei reaktiven Komfort-Hinweise.
- Ladungszustand: dieselbe Formel wie bei der Ankunftsprüfung (`flightRecorderCore.stressDamage` auf den Rekord
  `arrivalFlightRecord || aktuelles Recorder-Segment`), nur geladene Nicht-Pax-Positionen ohne `persistentEquipment`.
  Bei ≤ 50 %: `cargo_distress/damaged`; bei ≤ 35 %: `cargo_distress/broken`. 35 % ist die bestehende Ausfallgrenze für
  Pflichtladung. Bei kaputter Pflichtladung sagt der Pax, dass der Auftrag damit ein echtes Problem hat. Diese Meldung
  geht der Übelkeit vor und darf auch nach dem Aufsetzen kommen (harte Landung).
- Jede Stufe kommt einmal pro Lauf. Ein übersprungener Schritt zählt als erledigt, zwischen zwei Meldungen liegen mindestens
  20 s. Ausgelöst wird nur, wenn keine andere Voice läuft oder angefordert ist. Ein Pax muss an Bord sein und die
  Pax-Stimme aktiv. Unter Debug-Slew-Schutz kommt keine Meldung. Der Zustand liegt in `flightVoiceState.distress`;
  committete Effekte gelten nach einer Wiederaufnahme als erledigt.
- Die Texte erzeugt das Textmodell aus `baseContext` (Pax-Persönlichkeit). Der Pax-Prompt unterscheidet Pilot- und
  Wetterursache. Pax-Meldungen tragen `ttsStyle` (gequält bzw. elend). `tracker-voice-service.js` reicht es als
  Gemini-`speech_metadata.style` weiter (`conversationalTtsStyle(speaker, override)`).
- Ohne Pax: keine Stimme. `publicExecutionSnapshot.cargoLive` liefert den Live-Zustand, das EFB zeigt dann
  „Ladung beschädigt“ (warn) bzw. „Ladung kaputt“ (danger) und nimmt den Live-Wert in Ladungs- und Pflichtzustand auf.
- Log: `MISSION_DISTRESS_VOICE data={kind,stage,comfortScore,cargoPct,accepted}`.

## 17.11.2026 – Missionsstart beim Losrollen (Tracker v641)

Ausnahme zu „kein automatischer Missionsbeginn“ aus dem Startfreigabe-Abschnitt,
nur für den letzten Start (`start_mission` in Phase `boarded`, also nach
Manifestunterschrift und bestätigter Verladung). `prepare_mission`,
`start_boarding` und `confirm_load` bleiben Klicks mit Stillstandpflicht.

- Rollt das Flugzeug dort am Boden mit mindestens 1 kt
  (`TAXI_AUTOSTART_MIN_KTS`) und ist die Startfreigabe nur wegen der Bewegung
  entzogen (`worldReady=true`, `reason=ground_stop_required`), zählt
  `createTaxiAutoStart` (`tracker-mission-start-readiness.js`) die Readiness-Pakete.
  Nach 3 s Rollen am Stück (`TAXI_AUTOSTART_ROLL_MS`) löst die Runtime selbst
  `start_mission` aus: `commandId=taxi-autostart:<run>:<zeit>`,
  `controllerSession.role=tracker`, ohne `expectedRevision`. Lauf-Identität und
  die erlaubten Aktionen der Phase `boarded` prüft der Kern beim Ausführen.
- Dieser interne Start (nur er) übergeht die Stillstandprüfung der
  Startfreigabe und die Bush-Grenze 2 kt (`bush_ground_stop_required`). Simulator,
  Cockpit, Position und Bodenkontakt bleiben Pflicht. Unterbrechung, fehlender
  Simulator oder Web-Authority verhindern ihn. Clients können diesen Weg nicht
  anfordern: Die Option wird intern übergeben und ist kein Feld der Anfrage.
- Anhalten (unter 1 kt), Pause, Menü, Slew, Abheben oder Laufwechsel setzen den
  Countdown zurück. Ein fehlgeschlagener Start kehrt zum Zählen zurück.
- Projektion: `startReadiness.taxiAutoStart` = `{status:'counting', remainingS 3..1}`,
  `{status:'starting'}` bzw. 3 s (`TAXI_AUTOSTART_NOTICE_MS`) `{status:'started'}`.
  Banner im gemeinsamen `mission-apt-ui-core.js` (EFB und Web): „Taxi gestartet,
  Mission beginnt automatisch in“, Knopf „3 Sek.“/„2 Sek.“/„1 Sek.“ (deaktiviert),
  danach „Mission gestartet. Guten Flug!“.
- Log: `MISSION_TAXI_AUTOSTART status=counting|idle|starting|started|failed`.
  Abschaltbar über die Laufzeitoption `taxiAutoStart:false`.
- Anlass: Tester vergaßen den zweiten Startknopf. Nach dem Losrollen war er wegen
  der Stillstandpflicht nicht mehr erreichbar.

## 19.11.2026 – Warnung beim Losrollen vor dem Start (Tracker v653)

Ergänzung zum Taxi-Auto-Start (17.11.2026). Rollt das Flugzeug, bevor die Mission
startbereit ist, warnt der Tracker. Die Mission wird dabei nicht verändert, der Pilot
muss zurück.

- **Phasen:** nur `prepare` (Mission begonnen, Passagier wartet) und `boarding`
  (Einsteigen und Verladen laufen). `planned` (noch nicht begonnen) und `boarded`
  (Taxi-Auto-Start) bleiben unberührt.
- **Erkennung** (`tracker-mission-premature-taxi-core.js`, Readiness-Pakete mit 1 Hz):
  zwei Pakete am Stück am Boden mit GS ≥ 2 kt, und beim auslösenden Paket mindestens
  3 m Abstand vom letzten Standplatz (Position der letzten Startfreigabe). Pause, Menü,
  Slew und fehlende Cockpitdaten zählen nicht. Abheben (zwei Pakete in der Luft) ist eine
  eigene Stufe.
- **Stufen:** `taxi` (erstes Losrollen), `taxi_again` (nach einem Halt mit Startfreigabe
  erneut losgerollt), `airborne` (trotzdem gestartet). Jede Stufe kommt einmal pro Lauf,
  maximal eine Bodenwarnung pro Standplatz.
- **Meldung:** `APT_FLIGHT_VOICE_REQUESTED` mit `kind=premature_taxi`, als einzige
  Flug-Meldung vor dem Start zugelassen (`mission-execution-core.js`, nur `prepare` und
  `boarding`). Sprecher ist der Passagier, wenn ein Passagier am Abflugort zum Manifest
  gehört (kein Bush-Pickup am Ziel) und ein Stimmkontext existiert, sonst der Dispatcher
  per Funk (fester Sprecher „Dispatch“, eigener Funkton). Feste Sätze als Rückfall (KI aus),
  mit KI formuliert die Persönlichkeit des Passagiers sie um. Sprachbereich `run`, damit
  die Meldung vor dem Start spielt. Englische Missionen übersetzen den Satz wie andere feste
  Zeilen.
- **Banner** (`mission-apt-ui-core.js`, EFB und Web): `startReadiness.prematureTaxi` mit
  `status=away` zeigt „Halt! Anhalten“ bzw. in der Luft „Umkehren“ ohne Knopf, bis das
  Flugzeug wieder steht und die Startfreigabe hat.
- Log: `MISSION_PREMATURE_TAXI status=away|idle`, `MISSION_PREMATURE_TAXI_VOICE`.
  Abschaltbar über die Laufzeitoption `prematureTaxiWarning:false`.
- Anlass: Ein Tester ist vor Abschluss der Verladung losgeflogen.

### Nachtrag 19.11.2026 – Korrekturen (Tracker v654)

- Keine Warnung in `boarding`, wenn die Verladung bestätigt (`loadConfirmed`, setzt
  Unterschrift voraus) und der Passagier eingestiegen ist (`boardingSceneConfirmed`): Dann
  läuft nur noch die Begrüßung, danach folgt `boarded` und gegebenenfalls der
  Taxi-Auto-Start. Ohne Unterschrift oder Bestätigung bleibt die Warnung aktiv.
- Keine Warnung in `prepare`, solange `scene.prepare` nicht abgeschlossen ist: Die Szene
  erscheint erst, wenn das Flugzeug steht, und zwar an dieser Stelle.
- `taxi_again` braucht einen Stand, den die aktuelle Beobachtung selbst gesehen hat. Nach
  einem Tracker- oder Simulator-Neustart während des Rollens kommt also nicht sofort die
  zweite Warnung.
- Bewusst so belassen (User-Entscheidung 20.11.2026): Vor dem Start gibt es keine
  Entfernungsprüfung zur Parkposition. Nach dem Losrollen oder einer Landung an einem
  anderen Platz kann dort fertig verladen, unterschrieben und gestartet werden, denn meist
  ist nur noch Papierkram offen. Die vorgeschlagene 200-m-Regel zum Szenenplatz wird nicht
  gebaut.

## 26.11.2026 – Direct-To bei laufender Mission: Verwerfen oder Umweg (Tracker unveröffentlicht, Fähigkeit `navigation.detour.v1`)

Direct-To fragt bei vorhandener Mission nach (App: `gaDirectToAskMissionChoice`, EFB: `GADirectToChoice`).
**Verwerfen** nutzt den normalen Löschpfad (`clearAppMissionState` bzw. `gaAbortTrackerMission` mit
`forceLocalCleanup`) und wartet auf die Bestätigung. Danach läuft Direct-To wie bisher, und der erste Direct-To-Plan
ist die Route-Reset-Basis.

**Erhalten** legt einen Umweg neben den Run. Im Tracker liegt er in `navigation-detour-v1.json`, Schema
`ga.navigation-detour.v1` mit `id`, `revision`, `runId`, `missionId` und `points`. Der Umweg ist reine Navigation:
Run, Ausführungs-Hash, Manifest, Szenenanker und `navigationRevision` des Runs bleiben unverändert. Solange er
existiert, gilt:
- `navigation()` und `version()` liefern den Umweg: `detour: true`, `missionPoints`, `resetPoints` sind die
  Missionsroute, `missionRevision`.
- Der Karten-Snapshot projiziert den Umweg (Führung, Profil, Warnungen) mit `detour: true` und `missionRoute`
  (blass), `missionGeometry` aus der Mission. `routeEdit.revision` ist die Umweg-Revision.
- `navigation_edit` bearbeitet den Umweg (die ID bleibt). `reset` löscht den Umweg, danach gilt wieder die
  Missionsroute.
- Neue Intents: `navigation_detour_set` (App, beliebige Punkte, neue ID) und `airport_direct_to` mit
  `keepMission: true` (EFB). Ohne `keepMission` bleibt `mission_authority_conflict`. Die Behördenkontrolle sperrt
  auch den Umweg.
- `flightplan_export` sendet den Umweg mit Missionsidentität (`detour: true`, Umweg-Revision).
- Endet oder wechselt der Run, wird der Umweg gelöscht (`runId`-Bindung).

App ohne Tracker-Run oder mit älterem Tracker: lokaler Umweg (`ga_detour_route_v1`, an die Missions-ID gebunden).
`routeWaypoints` ist die Route im Vordergrund. Missionslogik, Speicherstand und Authority-Snapshot lesen über
`gaMissionRouteWaypoints()` bzw. `_missionRouteForMissionLogic()`. Missionsänderungen an der Route (SAR-Wechsel zum
Krankenhaus, Bush-Rückkehr) gehen über `gaSetMissionRouteWaypoints`. Ein lokaler Umweg zieht zum Tracker um, sobald
dort ein Run mit `navigation.detour.v1` läuft.
