# Verlustfreier Profil-Sync V2

Stand: 2026-09-16, Tracker v414 / Web-SW v1787.

## Anlass und Vertrag

Der bisherige persoenliche Upload musste in die selbst gesetzte Worker-Grenze
von 256 KiB JSON-Zeichen passen. Seine spaeten Reduktionsstufen entfernten sogar
`activeMissionTrackerSeed`, `missionTruth` und `targetGeoContext`. Dadurch konnte
die App eine geplante Mission anzeigen, waehrend der Tracker keine startbare
Mission fand. Weitere Felder einzeln von der Reduktion auszunehmen loest dieses
strukturelle Problem nicht.

V2 transportiert den vollstaendigen vom App-Sync gelieferten JSON-Zustand.
Gzip ist verlustfrei; bei fehlender Browser-Kompression wird JSON unveraendert
paketiert. Es gibt keine groessenabhaengige Feld-, Text- oder Listenkappung.
Bestehende lokale Speicher-/Logbuch-Retention und die fachlichen
Payload-Erzeuger sind davon getrennt: Bereits lokal oder frueher in der Cloud
entfernte Informationen kann der Transport nicht rekonstruieren.

## Bausteine

- `cloud-sync-core.js`: kanonische JSON-Serialisierung, UTF-8, Gzip, SHA-256,
  Paketierung und beidseitige Integritaetspruefung. Gemeinsam in Web, Tracker und
  Worker; keine duplizierte Missionsklassifikation.
- `cloud-sync-client.js`: Head lesen, fehlende Teile ermitteln, sequenziell
  hochladen, Revision veroeffentlichen, begrenzter Lese-Cache.
- `tools/cloudflare-worker/profile-sync.mjs`: ein SQLite Durable Object pro
  authentifizierter Pilot-ID; stark konsistente Teile und atomarer Head.
- Neu registrierte Pilot-IDs erhalten einen serverseitigen, unveraenderlichen
  Speichernamensraum. Nach Loeschung/Ablauf und erneuter Registrierung derselben
  ID ist der fruehere V2-Stand nicht fuer das neue Konto lesbar. Bestehende
  Registrierungen behalten ihren bisherigen Speicher ohne Datenmigration.
- Bestehendes `GA_SYNC_KV`: Pilot-ID/PIN, Registrierung, Aktivitaets-Heartbeat,
  Legacy- und Gruppenprofile bleiben dort.
- `sync.js`: persoenliche Uploads verwenden ausschliesslich V2. Cloud-Pulls
  bestaetigen eine Revision erst nach Anwendung. Neue Revisionen werden auch bei
  abweichenden Geraeteuhren erkannt. Waehrend Uploads eintreffende lokale
  Aenderungen bleiben vorgemerkt und werden erneut hochgeladen.
- `tracker-mission-cloud.js`: laedt nur Mission und Zeitstempel. Der bestehende
  APT-/POI-Kandidat, Autoritaetswechsel, Lifecycle und Voice bleiben unveraendert.

## Paket und Grenzen

Ein Manifest enthaelt `mission` und weitere `field:<name>`-Abschnitte.
`mission` enthaelt **zusammen** `activeMission` und `activeMissionTrackerSeed`.
Andere Felder (Logbuch, Ausruestung, Pinnwand, Einstellungen etc.) werden separat
komprimiert. Unbekannte bestehende Abschnitte werden beim Schreiben erhalten;
fehlendes Feld ist keine implizite Loeschanweisung. Explizites `null` bleibt null.
PIN und Sync-ID werden nicht in Pakete aufgenommen.

- Maximal 8 MiB dekodiertes UTF-8-JSON insgesamt.
- Maximal 64 Abschnitte und 256 referenzierte Teile.
- Teilgroesse maximal 48 KiB Binaerdaten, als Base64 maximal 64 KiB.
- POST-Body maximal 96 KiB, beim Lesen des Streams durchgesetzt.
- SHA-256 fuer jeden Teil und jeden vollstaendigen dekodierten Abschnitt.
- Auch Dekompression wird begrenzt; ein defektes oder unvollstaendiges Paket wird
  nicht freigegeben und nicht als neue/leere Mission angewendet.
- Lese-Cache maximal 12 MiB Base64-Daten, nur im Prozess; Abmeldung/Pilotwechsel
  erzeugt einen anderen Client. Kein PIN in URLs der neuen Endpunkte.
- Staging maximal 1024 Teile pro Pilot. Unreferenzierte Teile laufen nach
  24 Stunden aus; aktueller und vorheriger Head bleiben geschuetzt. Alarme enden,
  sobald keine unreferenzierten Teile mehr aufzuraeumen sind.

Die Grenzen werden offen als Fehler gemeldet. Der vorherige Head und der lokale
Pending-Marker bleiben bei einem Fehler erhalten. Auch ein Cloudflare-
Kontingentfehler darf niemals eine gekuerzte Ersatzversion erzeugen.

## Ablauf und Konflikte

### Einzelne Darstellungspräferenzen (NAVCOM, 17.10.2026)

`patchFields` schreibt ausschließlich ausdrücklich übergebene Profilfelder
gegen den frisch gelesenen Head per CAS. Der vorhandene Mission-/Seed-Deskriptor
bleibt bytegleich erhalten; ein Patch darf weder Mission, Seed, PIN, Pilot-ID
noch den allgemeinen Profilzeitstempel enthalten. Eine Teiländerung quittiert
keinen vollständig geladenen Profilstand. Gleichzeitige Commits erzeugen einen
Konflikt; die Präferenz bleibt zur Wiederholung vorgemerkt. Ein nicht migriertes
Profil muss zuvor über den normalen verlustfreien Legacy-Vertrag übernommen
werden. Bestehende Vollprofil-Clients behalten unbekannte Abschnitte bei.

`navcomMode` enthält `off`, `direct` oder `select`. Die Übernahme steuert nur
die Bedienungsart der Frequenzfelder und sendet keine Simulatorbefehle.

### Vollständige Profile

1. Authentifizierten Head lesen (`GET /api/sync-v2/head`).
2. Abschnitte bilden und fehlende SHA-256-Teile erfragen (`POST .../missing`).
3. Nur fehlende Teile hochladen (`POST .../chunk`), maximal ein Upload gleichzeitig.
4. `POST .../commit` mit `baseRevision` und Manifest. Der Durable Object prueft
   Revision, alle Teile, dekodierte Laengen, Hashes und JSON vor der Freigabe.
5. Erst dann werden neuer Head und vorheriger Head gemeinsam gespeichert.

Ein fremder neuerer Head erzeugt 409. Reines Lesen bestaetigt ihn nicht. Ein
bewusst bestaetigter manueller App-Upload darf den zu Beginn beobachteten Stand
ersetzen, bleibt aber gegen eine weitere Aenderung waehrend des Uploads geschuetzt.
Ein bereits veroeffentlichter identischer Inhalt kann nach verlorener Antwort
ohne weitere Teile bestaetigt werden; der urspruengliche Zeitstempel bleibt dabei.

Die aktuelle Umsetzung schuetzt das gesamte Profil mit einer Revision. Sie
fuehrt konkurrierende Aenderungen nicht stillschweigend zusammen. Das vermeidet
insbesondere inkonsistente Kombinationen aus Mission, Seed und Ausruestung.
Logbuch-Eintraege werden vorerst als gemeinsamer komprimierter Abschnitt behandelt:
Einzelobjekte pro Eintrag wuerden bei der vorhandenen lokalen Retention mehr
Worker-Operationen verursachen. Live-Telemetrie wird nicht in diesen Sync verlegt.

## Migration und Kompatibilitaet

Worker zuerst ausrollen, dann Web und Tracker. Ein Profil ohne V2-Head bleibt aus
dem bisherigen KV-Format lesbar. Die erste automatische Migration prueft den
bekannten Legacy-Zeitstempel; bei abweichender Cloud-Version zuerst laden oder
bewusst manuell hochladen. Zwei erste V2-Schreiber werden durch Revision 0
serialisiert. KV-Legacy-Schreiber haben keinen atomaren Versionsvertrag; nach
V2-Freigabe sind sie fuer dieses Profil gesperrt.

Legacy-GET liefert fuer migrierte Profile den V2-Zustand, Legacy-POST dagegen 409
mit Aktualisierungshinweis. Gruppen und Checklisten behalten ihren bisherigen
Weg. Aeltere Tracker haben noch eine kleine Gesamtantwortgrenze und sollten vor
Verwendung eines grossen migrierten Profils auf v413 aktualisiert werden.

Kein automatischer Fallback auf den alten verlustbehafteten Upload bei einem
V2-Fehler. Ein Rollback darf den V2-Datenspeicher bzw. die Writer-Sperre nicht
entfernen. Fuer die Reparatur des gemeldeten POI-Falls die App mit dem erhaltenen
vollstaendigen lokalen Missionsstand aktualisieren und einmal hochladen.

## Volumen und Betrieb

Die alten 256 KiB waren Anwendungscode, keine allgemeine Cloudflare-KV-Grenze.
V2 fuegt Durable-Object-Requests/-Speicheroperationen hinzu. KV bleibt fuer die
Authentifizierung je Anfrage beteiligt. Der erste Upload braucht mehr Requests;
spaetere Uploads schicken nur neue Teile. Tracker-Polls lesen den kleinen Head
und bereits bekannte Teile aus ihrem lokalen Cache, nicht erneut das Logbuch.

Cloudflare Free hat u.a. Tageskontingente fuer Workers, KV und Durable Objects;
Paid hat enthaltene Mengen und ggf. Mehrkosten. Paketierung umgeht diese
Kontingente nicht. Aktueller Kontotarif wurde nicht als Free oder Paid behauptet.
Quellen: https://developers.cloudflare.com/kv/platform/limits/,
https://developers.cloudflare.com/kv/platform/pricing/,
https://developers.cloudflare.com/durable-objects/platform/pricing/.

Diagnose im Profilmenue: vollstaendige UTF-8-Bytes, neue Base64-Paketdaten,
neue/wiederverwendete Teile, Revision und Status. Paketdaten sind keine exakte
HTTP-Abrechnung: Header, Head, Manifest und Missing-Abfrage kommen hinzu.

## Pruefung / Leitlinie fuer weitere Missionsfamilien

- Rundreise ueber 256 KiB mit Unicode, MissionTruth, Zielkontext und Seed.
- Komprimierbare und zufaellige mehrteilige Daten; Browser/Node-Interoperabilitaet.
- Abbruch vor Commit, verlorene Commit-Antwort, defekte/fehlende Teile.
- Zwei Geraete, alte Revision, bloss gelesen vs. wirklich angewendet.
- Unbekannte Abschnitte, Loeschung durch explizites null, Quoten und Orphan-GC.
- Echter lokaler Workers-/Durable-Object-Runtime mit synthetischem Profil,
  Legacy-GET, gesperrtem Legacy-POST und falschem PIN.
- Weiterhin originale APT-/POI-Authority-, Cargo-, Lifecycle- und Voice-Tests.

Neue Missionsfamilien liefern ihre vollstaendigen fachlichen Daten an denselben
Transport. Keine neue Groessen-Whitelist, keine zweite Missions-State-Machine,
keine Seed-Reduktion. Fachliche Startbereitschaft bleibt beim bestehenden Adapter.
Ein erfolgreicher Transporttest ersetzt keinen Windows-/MSFS-Feldtest.

## Zusaetzlicher Befund: Sightseeing-Gate

Die Gegenprobe im v413-Umbau zeigt: `sightseeing_tour` ist in den aktuellen
`DOMAINS` von `mission-poi-voice-core.js` und `tracker-mission-poi-runtime.js`
nicht freigegeben. `paxVoiceBuildPoiAuthorityContext` liefert deshalb keinen
Tracker-Kontext. Der gemeldete Rundflug kann somit auch ohne Transportverlust
keinen Startseed erzeugen. Die fruehere Einschaetzung, diese Domain sei bereits
freigegeben, war falsch. V2 beseitigt die Transportreduktion; es erweitert nicht
implizit das fachliche Gate. Sightseeing benoetigt einen gesonderten Vergleich
mit Original-Ablauf, Wissenskontext und Voice vor Freigabe.

### Schutz bei lokal unvollstaendiger Wiederherstellung (SW v1785)

Muss der lokale Speicher nach Cloud-Download Pinnwand/Logbuch wegen Quote bzw.
lokaler Historiengrenze kuerzen, wird die automatische Schreibbasis persistent
ungueltig markiert. Dieser lokale Teilstand darf nicht automatisch das
vollstaendige V2-Profil ersetzen. Ein bewusst bestaetigter manueller Upload
bleibt moeglich. Die vorhandene Legacy-Normalisierung bleibt im lokalen
Logbuch-Merge; der Upload selbst normalisiert/kuerzt keine Eintraege.

## Gemessene Kontingentbelastung (2026-09-16)

Reproduzierbar ohne Cloudkonto: `node tools/cloud-sync-quota-audit.mjs`.
Das Werkzeug verwendet echten Client, Worker und ProfileSync mit zaehlendem
Test-Speicher. Synthetisches Profil: 346087 Rohbytes, 11 verschiedene Teile.

| Vorgang | HTTP / Worker-Anfragen | KV-Reads | DO-Anfragen | KV-Profil-Writes |
| --- | ---: | ---: | ---: | ---: |
| Erstupload (11 neue Teile) | 14 | 14 | 14 | 0 |
| Erstes selektives Tracker-Lesen | 3 | 3 | 3 | 0 |
| Unveraenderter Tracker-Poll | 1 | 1 | 1 | 0 |
| Missionsupdate (2 neue, 9 wiederverwendete Teile) | 5 | 5 | 5 | 0 |
| Tracker liest diesen neuen Stand | 3 | 3 | 3 | 0 |

Upload allgemein: N neue Teile + 3 Anfragen (Head, Missing, Commit).
Vor V2 brauchte ein Profilupload eine Worker-Anfrage, einen Auth-KV-Read und
einen KV-Profil-Write. V2 verschiebt Profilschreiben in den Durable Object;
Registrierung/Heartbeat bleiben davon getrennt.

Der wartende Tracker pollt alle 2500 ms: 1440 Anfragen/Stunde oder 34560/Tag
bei durchgehendem Warten. Bei aktivem Missionslauf pausiert dieser Poll.
Unveraendertes V2-Polling erhoeht die Worker-Anfragen nicht, fuegt aber je
Anfrage einen DO-Aufruf hinzu. Solange ein Profil noch keinen V2-Head besitzt,
kann der Legacy-Fallback zwei HTTP-Anfragen pro Poll verursachen.

Beispielrechnung, keine gemessene Kontonutzung: Eine Stunde Warten plus 20
Uploads (ein Erstupload, 19 Updates wie oben) und 20 nachfolgende neue Lese-
staende ergibt 1589 statt 1460 Worker-Anfragen, also rund 8,8 Prozent mehr.
Gleichzeitig entstehen 1589 DO-Anfragen als separates Kontingent. Die Quote
haengt stark von Uploadhaeufigkeit, Teilanzahl und Wartezeit ab.

Grenzen dieser Messung: keine HTTP/TLS-Header, OPTIONS-Preflights, Retries,
anderen Endpunkte oder Cloudflare-internen SQL-/Indexoperationen. Gezaehlte
Storage-Key-Zugriffe sind keine exakte Abrechnung von SQLite-Zeilen.
Die hohe Komprimierbarkeit der synthetischen Daten ist keine Prognose fuer
reale Nutzerprofile. Aktueller Tarif und gesamter Kontoverbrauch sind unbekannt.

Offizielle Kontingente separat betrachten: Worker-Anfragen, KV-Reads/Writes,
DO-Anfragen, DO-Laufzeit und SQLite-Speicheroperationen. Insbesondere bedeutet
weniger uebertragene Bytes nicht automatisch weniger abrechenbare Anfragen.
Quellen: https://developers.cloudflare.com/kv/platform/pricing/ und
https://developers.cloudflare.com/durable-objects/platform/pricing/ .

## Schreiboptimierung v414

Die obige Messung beschreibt v413. Ab v414 werden Faehigkeiten im Head
angekuendigt (`inlineMetadata`, `batchChunks`); neue Clients fallen bei aelteren
Workern automatisch auf Einzeluploads und separate Metadaten zurueck.

- Der kleine lastModified-Wert liegt mit seinem normalen Hash-Deskriptor und
  verifiziertem Inline-JSON direkt im Manifest. Keine Felder gehen verloren.
  Inline ist ausschliesslich fuer diese Metadaten erlaubt, maximal 128 Rohbytes.
- Ein neuer Client liest `head?inlineMetadata=1` ohne Schreibzugriffe. Ein alter
  Client liest weiter `head`; nur dann materialisiert der Worker bei Bedarf
  einmalig das normale Metadatenpaket. Dadurch bleiben alte Tracker und auch
  verzoegerte Downloads alter Heads kompatibel. Gemischter Betrieb spart daher
  weniger als ausschliesslich neue Clients.
- `POST chunks` validiert das gesamte Paketbuendel vor dem Speichern. Maximal
  90 KiB je Client-Body und 127 Teile, damit einschliesslich Zaehler die
  Plattformgrenze von 128 geschriebenen Schluesseln eingehalten wird.
  Server-Bodygrenze weiterhin 96 KiB. Zaehler nur einmal pro Buendel; identische
  bereits gespeicherte Teile werden bei Retries nicht erneut geschrieben.
- Missing-Abfragen mit bis zu 256 IDs werden intern in hoechstens 128 Schluessel
  je Speicherleseaufruf zerlegt. GC schreibt den Zaehler nur bei Aenderung.
- Revision, atomarer Commit, vollstaendige Hash-/Groessenpruefung, aktuelle und
  vorige Version sowie lokale Pending-Marker bleiben erhalten.

Gleicher synthetischer Benchmark mit neuen Clients:

| Vorgang | HTTP vorher → jetzt | geschriebene Storage-Schluessel vorher → jetzt |
| --- | ---: | ---: |
| Erstupload | 14 → 4 | 24 → 13 |
| Missionsupdate | 5 → 4 | 6 → 4 |
| Erstes / geaendertes Tracker-Lesen | 3 → 2 | 0 → 0 |
| Unveraenderter Poll | 1 → 1 | 0 → 0 |
| Unveraenderter Speicher-Versuch | 2 → 1 | 0 → 0 |

Das entspricht im Beispiel 46 Prozent weniger gespeicherten Schluesseln beim
Erstupload und 33 Prozent beim Missionsupdate. Alarm- und interne SQLite-
Abrechnung sind davon getrennt. Groessere/unterschiedliche Nutzdaten fuehren
zu anderen Paket- und Buendelzahlen; dies ist keine allgemeine Kostenprognose.

Rollout: Worker zuerst, danach Web/Tracker. Alte Clients bleiben kompatibel.
Ein Worker-Rollback muss die Inline-Leselogik beibehalten, sobald solche Heads
existieren; blosses Zuruecksetzen auf den alten Worker wuerde Inline-Pakete
nicht mehr rekonstruieren. Client-Rollback funktioniert ueber Materialisierung.

## Lokale Quelle bei Speicherknappheit (Web-SW v1788)

Die App bereinigt begrenzte Geo-Caches vor einer Missionsreduktion. Wenn die
volle lokale Speicherung trotzdem scheitert, bleiben die Originaldaten im
RAM und in einer separaten IndexedDB-Sicherung; Cloud-Sync verwendet den
vollen Stand. Markierte reduzierte Kopien werden ohne Sicherung nicht
hochgeladen. Details und Grenzen: `Local Mission Storage.md`.


## 08.10.2026 – Gemeinsamer Missionsslot mit Serverrevision (Tracker v500)

Annehmen und bestätigtes Löschen veröffentlichen einen ausdrücklichen `missionChange` (`activate`/`clear`, erwartete Missionsrevision, Operation-ID). Der Worker vergibt atomar mit dem Profil-Commit `missionControl` im Head: Schema `ga.cloud-mission-control.v1`, Server-Epoch, unabhängige Missionsrevision, Missions-ID oder Löschstatus, Hash der Missionskomponente und Serverzeit. Profil-/Fortschrittsänderungen erhöhen diese Missionsrevision nicht. Ein Client ohne ausdrücklichen Missionswechsel darf den kontrollierten Slot auch mit `force` nicht durch eine andere Mission oder einen alten leeren Stand ersetzen.

Der Tracker prüft den bestehenden Cloud-Poll, verifiziert Kontrollvermerk und Seed und ersetzt den älteren Run über den vorhandenen Abbruch-/Sim-Bereinigungspfad. Nach Bereinigung liest er nochmals den Head; ein inzwischen ersetzter Auftrag wird nicht geladen. Der neue Seed wird als `planned` mit Tracker Authority übernommen, ohne `prepare_mission`, Boarding oder Voice. Löschung erfordert explizit `activeMission=null` und `activeMissionTrackerSeed=null`; Netzwerkfehler, HTTP 404, fehlender Kontrollvermerk und ungültige Seeds sind keine Löschung. Benötigte Sim-Bereinigung bleibt bei fehlender Verbindung ausstehend. Die angewandte Revision wird pro Pilot/Kanal erst nach erfolgreichem Authority-Checkpoint gespeichert, damit abgebrochene/beendete Aufträge nach Neustart nicht erneut laden. Legacy-Profile behalten den manuellen Ladeweg. Nicht unterstützte oder fehlende Tracker-Seeds werden abgewiesen, ohne den alten Run abzubrechen.

App-Entwürfe bleiben lokal isoliert. Beim Öffnen ersetzt der aktuelle Cloud-Slot eine angenommene alte App-Mission; während eines Entwurfs erscheint nur ein Hinweis. Vor destruktiver Annahme-/Löschbereinigung muss der Worker `capabilities.missionControl=true` liefern. Rollout: zuerst Worker, dann Web-App und Tracker-EXE v500. Kein neues SDK-Paket erforderlich. Kontrollmetadata verwendet denselben Head-Abruf; nur bei Missionswechseln werden zusätzliche frische Kontrolllesungen vor/nach Bereinigung benötigt.


## 16.10.2026 – Revisionsquittung bei identischer Tracker-Mission

Der bestehende schnelle Cloud-Pull-Pfad fuer dieselbe bereits lokal dargestellte
Tracker-Mission setzt `cloudMatchesTracker=true` im Ergebnis. Dies ist der
Nachweis fuer die unveraenderte Revisionsquittung nach erfolgreicher kompletter
Profilanwendung. Ohne das Merkmal kehrte der Pull erfolgreich zurueck, liess
aber dieselbe Cloudrevision unquittiert und wiederholt als neu erscheinen,
auch nach bestaetigtem Laden. Fehlgeschlagene, abgelehnte oder lokal gekuerzte
Restores bleiben gegen automatische Ueberschreibung geschuetzt. Neue echte
Cloudrevisionen bleiben erkennbar; keine pauschale Hinweisunterdrueckung.
Der Idle-Singleflight-Guard wird auch bei fruehen Rueckgaben freigegeben.
Regressionen verwenden die echten Sync-Funktionen inklusive unvollstaendigem
Restore, fehlendem Identitaetsnachweis und nachfolgender neuer Revision.

## 28.10.2026 – Feldweiser Abgleich statt Überschreiben

Befund (iPhone-Bericht, lokal mit dem echten `ProfileSync`-Modul im Browser nachgestellt):

- Nach „Mission annehmen“ blieb `missionOnly` gesetzt. Jeder automatische Upload nahm das
  Cloud-Profil und tauschte nur die Mission. Pinnwand, Presets, Favoriten, Crew-Freigaben
  dieses Geräts wurden verworfen, die App meldete trotzdem „Gespeichert“. Das nächste
  Öffnen überschrieb die lokale Pinnwand mit dem alten Cloud-Stand (Zettel verschwanden).
- Laden ersetzte die Pinnwand komplett, ohne Abgleich.
- Wiederherstellen zeichnete die Route neu und speicherte die Mission mit neuem
  `activeMissionSavedAt`; jedes Öffnen schrieb dadurch die ganze Mission neu.
- NAVCOM fragte alle 15 s das Profil ab (240 Abfragen pro Stunde und offener App).

Lösung:

- Merker `ga_sync_field_base_v1:<PILOT>`: Hashes je Profilfeld und je Pinnwand-Zettel des
  zuletzt gesehenen/geschriebenen Cloud-Stands, dazu ein Missions-Hash ohne Speicherstempel.
- Automatische Uploads lesen die Cloud und schreiben gegen genau diese Revision. Ein Feld
  kommt nur von diesem Gerät, wenn es sich seit dem Merker hier geändert hat, sonst bleibt
  der Cloud-Wert. Pinnwand je Zettel (neu/gelöscht auf beiden Seiten), Logbuch und
  Listen vereinigt, Crew-Freigabe nach `at`. Damit bleibt der Schutz von `missionOnly`
  (fremde Änderungen bleiben), ohne die eigenen zu verwerfen.
- Laden führt genauso zusammen; was hier noch nicht oben ist, bleibt und wird danach
  hochgeladen. Der manuelle Cloud-Download überschreibt weiterhin bewusst.
- Kein Upload, wenn nichts vom Merker abweicht; eine nur neu gestempelte Mission behält
  die Cloud-Objekte (kein Commit).
- NAVCOM im Web ohne eigenes Polling: Der Wert kommt beim normalen Profilabruf mit
  (`gaApplyCloudNavcomMode`). Das EFB fragt weiter den lokalen Tracker.
- Private Pinnwand-Flüge als `flightDataGz` (gzip, base64); bestehende werden beim Öffnen
  der Pinnwand einmalig umgestellt (Test: 172 KB → 43 KB). Crew-Zettel bleiben unkomprimiert.

Gemessen (lokal, gleiche Mission): App öffnen/zurückholen vorher 1 Commit mit
Missionsdaten, jetzt 0; Leerlauf vorher 4 Abfragen pro Minute, jetzt 0; Anpinnen 1 Commit
nur mit der Pinnwand. Offen: „Annehmen“ schreibt zweimal (Entwurfs-Status im Seed wird
direkt korrigiert), einmalig ein weiterer Commit nach Neustart (`cargoObjectRevision`).
Tests: `tools/sync-field-merge.test.mjs`.

## Auto-Sync standardmäßig an (29.10.2026)

`ga_sync_enabled` gilt als an, solange nicht ausdrücklich `'false'` gespeichert ist (vorher nur bei `'true'`).
Ausschalten fragt mit Warnung nach: Ohne Auto-Sync kommen neue oder aus der Pinnwand geladene Missionen und
Flugpläne nicht beim Tracker/EFB an (kein Upload, also auch kein Cloud-Anstoß ab Tracker v600), Änderungen anderer
Geräte werden nicht geladen, lokale Daten nicht gesichert. Löschen/Abschließen und Push/Pull bleiben möglich.
Wer Auto-Sync früher bewusst ausgeschaltet hat, bleibt aus. Abgemeldet zeigt die App den Schalter aus und gesperrt,
ohne die Einstellung zu ändern.

## Geladene Missionen öffnen als Entwurf (29.10.2026)

Fund: Nach einem Löschen (Kontrollvermerk `deleted`) oder bei einer anderen aktiven Cloud-Mission lehnte der Server
den automatischen Upload einer aus der Pinnwand geladenen Mission mit 409 `mission_change_required` ab. Die Cloud blieb
leer, beim nächsten Öffnen gewann der leere Stand; erst ein manueller Push (mit `activate`) half.

Lösung (eine zwischenzeitliche Variante mit einem 10-Minuten-„Auswahl“-Vermerk im Auto-Upload wurde am selben Tag
wieder entfernt): Missionen aus Pinnwand (privat und Crew), Flug-Code und MSFS-Backup öffnen über
`window.gaOpenLoadedMissionAsDraft` als Entwurf. Ein bereits angezeigter Entwurf wird ersetzt. Cloud und Tracker
bleiben unberührt, solange der Entwurf offen ist (Auto-Uploads pausieren wie bei neu generierten Missionen). „Mission
akzeptieren“ läuft über den vorhandenen Draft-Commit (alter Tracker-Lauf beendet, `missionChange: activate`,
Tracker-Anstoß); „Mission nicht annehmen“ kehrt zur angenommenen Mission zurück. Direkt ohne Entwurf bleiben reine
Routen ohne Mission (Freiflug/Direct-to) und das erneute Laden der bereits angenommenen Mission.
Test: `tools/loaded-mission-draft.test.mjs`; im lokalen Prüfgestell nachgestellt (Laden: 0 Uploads, Cloud alt;
Annehmen: `activate`, übersteht Neuöffnen; zweiter Flug ersetzt Entwurf; Entwurf übersteht Neuladen; Ablehnen kehrt
zurück, Cloud unverändert).

## Gemerkter Tracker-Lauf endet mit Cloud-Löschen oder neuer Aktivierung (29.10.2026)

Fund: Auf einem Gerät ohne laufenden Tracker zeigte die App nach dem Start „Mission läuft noch“, obwohl die Mission
zwischendurch gelöscht und (aus der Pinnwand, gleiche Missions-ID) neu angenommen war. Grund: Der gemerkte Lauf
(`ga_tracker_execution_run_v1`) wurde nur verworfen, wenn der Tracker selbst „kein Lauf“ meldet. Jetzt prüft jeder
Cloud-Lesevorgang (`_syncReadProfileResponse`) den Kontrollvermerk: `deleted` oder eine Aktivierung mehr als 5 Minuten
nach dem Merken (Puffer für Uhrabweichung) beendet den gemerkten Lauf, außer der Tracker projiziert genau diesen Lauf
gerade. Test: `tools/tracker-run-cloud-forget.test.mjs`; im Prüfgestell nachgestellt.

Saubere Zuordnung (ab dem nächsten Tracker-Release, siehe `docs/Release Queue.md`): Der Tracker meldet pro Lauf
`cloudActivation: { epoch, revision }` (aus `resumeBundle.cloudMissionControl`). Die App speichert sie mit dem gemerkten
Lauf; jede andere Aktivierung oder ein Löschen in der Cloud beendet ihn sofort. Die Zeitregel bleibt nur für Läufe
ohne diese Angabe.

## Manueller Push während einer laufenden Mission (29.10.2026)

Der manuelle ☁️ Push schickt immer `missionChange: activate` (bzw. `clear` ohne Mission). Das ist eine neue
Aktivierung: Der Tracker beendet einen laufenden Lauf und lädt die Mission neu als geplant. Auto-Sync schickt keinen
Vermerk (außer `clear` nach abgeschlossenem Flug) und lässt laufende Flüge unberührt. Bewusst beibehalten als
Rettungsweg, wenn sich etwas verschluckt hat; die Bestätigung warnt jetzt, wenn gerade eine Mission läuft (Tracker
meldet einen begonnenen Lauf oder ein gemerkter Lauf passt zur aktiven Mission).

## Seitenmenü-Favoriten (22.11.2026)

Profilfeld `mapDrawerFavorites`: bis zu 4 Untermenüs des Kartenseitenmenüs (`checklists.js`, Stern neben der
Stecknadel), die als eigene Reiter unter „Menü“ am Kartenrand stehen. Lokal `ga_map_drawer_favorites_v1`, Liste
von IDs (`checklists`, `mission`, `weather`, `radio`, `warnings`, `place`, `nearest`, `cargo`) in gesetzter Reihenfolge.
Feldweise zusammengeführt wie `favoriteAirports` (in `SYNC_MERGE_FIELDS`). `null` heißt keine Favoriten (kein
Upload für Profile ohne Favoriten); ein Cloud-Profil ohne das Feld lässt die lokale Wahl unberührt. Nur Web; das
EFB (`gaChecklistHost`) speichert lokal und löst keinen Upload aus.

## Spätere Ausflüge mit dem Companion (17.12.2026)

Profilfeld `companionTrips` (`pax-companion-trips-core.js`, Schema `ga.companion-trips.v1`): im Gespräch geplante Ausflüge je Companion-Profil (höchstens 12 je Profil, 36 insgesamt) mit Start, Ziel, Stand (`planning`/`ready`), Vorhaben, Bodenzielen, Marens Satz, Briefing und Strecke. Der Tracker legt nach dem Ja des Piloten an, ergänzt, schreibt das Briefing und löscht den Ausflug nach einer zugeordneten Landung. Die Web-App zeigt bereite Ausflüge bei den Missionsanfragen und kann sie verwerfen. Beide schreiben ausschließlich dieses Feld per `fieldPatch` gegen die zuvor gelesene Revision und wiederholen nach 409 (höchstens 3). Nicht in `SYNC_MERGE_FIELDS`: Der Vollprofil-Upload von `sync.js` lässt den Abschnitt unberührt. Lesen ohne zusätzliches Polling: im Tracker im 90-s-Abgleich der Companion-Auswahl, im Web bei vollständigen Profilabrufen (`gaApplyCloudCompanionTrips`). Details: `docs/Freiflug-Passagier Umbauplan.md` §21/§22.
