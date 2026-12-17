# VFR Multitool Tracker Desktop

Die Desktop-App ist ein kleiner Windows-Bootstrapper fuer die bestehende
Tracker-Engine. Der Installer enthaelt keine Tracker-EXE. Beim ersten Start wird
standardmaessig die aktuelle Stable-Engine geladen, gegen Dateigroesse und
SHA-256 geprueft und als separater Hintergrundprozess gestartet. Im Fenster kann
zwischen `Stable` und `Alpha` gewechselt werden.

## Funktionen

- kleines Statusfenster und Windows-Tray
- eigenes Tracker-Icon fuer Tray, Taskleiste und Windows-Installer
- Pilot-ID/PIN-Pruefung ueber den bestehenden Auth-Endpunkt
- geschuetztes Voice-Provider-/API-Key-Feld fuer die zentrale Tracker-TTS
- direkter Zugriff auf das automatisch erzeugte `GA-APT-Missionstest.txt`
  fuer den APT-Shadow-Realtest
- Download, Pruefung, Update und Start/Stopp der Tracker-Engine
- umschaltbare Tracker-Kanaele `Stable` und `Alpha`
- expliziter, standardmaessig ausgeschalteter Alpha-Schalter fuer die
  experimentelle Tracker-Missionssteuerung für unterstützte APT-/POI-Rezepte
- getrennte Runtime-Verzeichnisse fuer sicheren Rueckwechsel auf Stable
- vorherige gepruefte Engine als lokaler Rueckfall
- Tracker-Engine startet standardmaessig automatisch nach der Updatepruefung
- optionaler unsichtbarer Start direkt ins Windows-Tray
- getrennte Relay-Anzeige `C+R`/`C`/`R` und Trackerzustand
  `LIVE`/`HIB`/`LINK`/`OFF` aus dem Tracker-Protokoll
- Updateeinstellung `ask` oder `automatic`
- Selbst-Updater fuer die installierte Desktop-App mit SHA-512-Pruefung und
  kontrolliertem Neustart
- getrennte Auto-Update-Einstellungen fuer Desktop-App, Tracker-Engine,
  Homebase Assets, EFB und Bridge
- bei Updates vorhandener Installationen: `Nur dieses Mal`, `Kuenftig automatisch` oder `Spaeter`
- Updateinstallation vor dem Trackerstart, nicht waehrend eines Flugs
- kompakte Status-/Startleiste und standardmaessig geschlossene Modulbereiche
- eigene aufklappbare Bereiche fuer Konto, Audio und App-Update; App- und
  Engine-Updatestatus werden getrennt angezeigt
- Homebase Asset Pack installieren, aktualisieren, reparieren und deinstallieren
- MSFS-2024-EFB-App passend zum gewählten Tracker-Kanal installieren,
  aktualisieren, reparieren und isoliert deinstallieren
- optionale AccuSim-DRSM-Bridge erkennen, sicher aus dem öffentlichen GitHub-
  Release installieren und im Hintergrund starten/stoppen
- vollständige Bridge-Einstellungen aus dem Tracker öffnen, ohne eine zweite
  Telemetrieinstanz oder einen zweiten UDP-Sender zu erzeugen
- zeichnet im Hintergrund die Vektorkarte „VFR Vektor (OSM)“ fuer das EFB
  (unsichtbares Offscreen-Fenster mit MapLibre/WebGL, Loopback-Kacheldienst nur
  fuer den eigenen Tracker; Coherent im Sim hat kein WebGL). Ohne laufende
  Desktop-App fehlt der Eintrag im EFB-Kartenmenue.
- optionales Modul `Autostart` (standardmäßig aus): Programme (.exe, .lnk,
  .bat, .cmd) per Drag & Drop oder Dateiauswahl sammeln, sortieren, einzeln
  aktivieren, mit Wartezeit und optional als Admin (UAC) starten. Die
  Sim-Erkennung findet MSFS 2024/2020 über Steam (`appmanifest_*.acf` in allen
  Steam-Bibliotheken) und den Microsoft Store (`Get-AppxPackage`); bei mehreren
  Funden wird gewählt. Ist das Modul an, erscheint oben `Tracker & Sim starten`:
  die Liste startet in Reihenfolge; bereits laufende Programme werden
  übersprungen. Der Tracker ist ein fester Listeneintrag (Position und Wartezeit
  frei wählbar, nicht entfernbar) und startet immer vor SimConnect, damit das
  EFB in der Weltkarte verfügbar ist. Optional beendet „Mit dem Sim beenden“
  einen vom Autostart gestarteten Tracker, sobald der Sim geschlossen wurde.
  Optional schließt die App beim Beenden nur Programme, die der Autostart in
  dieser Sitzung selbst gestartet hat; der Sim wird nie geschlossen. Einstellungen liegen in `desktop-settings.json` unter `autostart`.
- Fernstart der Autostart-Kette aus der Web-App (seit Desktop 1.7.20, Tracker v724):
  Schalter `Fernstart aus der Web-App erlauben` (`autostart.remoteAllowed`, Standard aus).
  Weg: Web-App (Einstellungen → Cloud & Mission, Knopf `Sim am PC starten`) →
  Relay-Befehl `desktop_autostart_request` mit PIN → Tracker
  (`tracker-desktop-autostart.js`, nur ohne SimConnect-Verbindung) → lokale
  Schnittstelle der App (`lib/desktop-bridge-server.js`, Loopback, Zufallstoken
  nur fuer den Tracker-Kindprozess) → `AutostartLauncher.remoteLaunch`. Die App
  prueft Freigabe, eingeschaltete Liste und laufende Kette selbst und protokolliert
  `AUTOSTART_REMOTE_START`/`AUTOSTART_REMOTE_REJECT` im `autostart-log.txt`. Der
  Tracker meldet den Stand alle 5 s als `trackerDesktopAutostart` im Tracker-Status;
  nur mit `available` und `remoteAllowed` zeigt die Web-App den Knopf. Programme
  mit `Als Admin starten` brauchen weiterhin die Windows-Bestaetigung am PC.

- optionales Modul `Vereinsflotte` (standardmäßig aus): teilt den Hangar des
  MSFS-2024-Mods „Where I Left It“ mit der Crew über `backup.txt` im
  Mod-Ordner `...\WASM\MSFS2024\community-whereileftit\work` (Store und
  Steam werden gefunden). Mit `Autosync` lädt die App eine geänderte
  `backup.txt` selbst hoch (nur geänderte Maschinen) und holt Crew-Stände alle
  10 Minuten, solange der Tracker läuft, sonst stündlich; ohne Autosync gibt es
  die Knöpfe `Backup hochladen` und `Crew-Stand laden`. Neue Crew-Stände werden
  nach den Regeln des Mods in `backup.txt` gemischt; vorher landet eine Kopie in
  `wili-backups` (die letzten 5). Der Pilot drückt danach im Mod „Import
  Backup“; die App erkennt den Import an `state.txt`. Abgleich-Stand in
  `wili-fleet-sync.json`, Protokoll in `vereinsflotte-log.txt`, Einstellungen
  in `desktop-settings.json` unter `wiliFleet`. Der Crew-Name kommt aus dem
  Cloud-Profil (höchstens alle 6 Stunden gelesen). Gemeinsame Regeln:
  `wili-fleet-core.js` (Repo-Wurzel, per `scripts/sync-audio-player.js` nach
  `lib/` kopiert).
Persoenliche Tracker-/Homebase-Daten bleiben unter
`Dokumente/VFR Multitool/Tracker`. Programmzustand, geladene Tracker-Versionen und
Asset-Downloadcaches liegen dagegen unter `%LOCALAPPDATA%/VFR Multitool`.
Stable behaelt aus Kompatibilitaetsgruenden den bisherigen Runtime-Pfad
`Tracker`; Alpha verwendet den separaten Pfad `Tracker Alpha`. Ein Wechsel
beendet einen laufenden Tracker kontrolliert, bereitet den Zielkanal vor und
startet ihn danach wieder. Die jeweils andere Runtime bleibt unveraendert.
Die experimentelle Tracker-Missionssteuerung kann nur im Alpha-Kanal eingeschaltet
werden. Die Desktop-App setzt `VFR_MULTITOOL_APT_EXECUTION` fuer jeden von ihr
gestarteten Tracker-Prozess explizit auf `1` oder `0`; Stable sowie ein
ausgeschalteter Schalter bleiben dadurch auch bei einer alten systemweiten
Umgebungsvariable auf der bisherigen Web-Autoritaet. Eine Aenderung des
Schalters startet eine laufende Engine kontrolliert neu. Ab Tracker v409 steuert
derselbe Schalter APT und Standard-POI; `VFR_MULTITOOL_POI_EXECUTION` ist nicht
mehr erforderlich. Der interne Einstellungs-/IPC-Schlüssel bleibt aus
Kompatibilitätsgründen `aptMissionExecutionEnabled`. Bereits gespeicherte Werte
bleiben erhalten; auch ältere Desktop-Versionen mit der APT-Beschriftung
aktivieren über diesen Schalter beide unterstützten Rezepte. Neue Familien
brauchen weiterhin ihre eigene explizite Rezept-/Capability-Freigabe.
Pilot-ID und der 4- bis 8-stellige PIN werden vor dem Speichern am Auth-Endpunkt
geprueft. Die PIN wird mit Electrons `safeStorage`/Windows DPAPI geschuetzt in
LocalAppData gespeichert und nur ueber eine lokale Prozess-Pipe an die Engine
uebergeben. Sie steht weder im Dokumente-Ordner noch in der Prozessumgebung.

Der optionale Gemini- oder OpenAI-Key fuer die zentrale Sprachausgabe verwendet
denselben Windows-benutzergebundenen Schutz. Die Desktop-App speichert nur den
von `safeStorage` erzeugten Ciphertext. Beim Trackerstart werden Provider und Key
einmal ueber dieselbe lokale Prozess-Pipe in den Arbeitsspeicher der Engine
gegeben. Der Key wird weder in `tracker-config.json` noch in Logs,
Prozessargumenten, Umgebungsvariablen, EFB-/Panel-Hellos oder oeffentlichen
Statusantworten ausgegeben. Ein Wechsel oder Entfernen startet eine laufende
Engine kontrolliert neu, damit kein alter Key im Prozess verbleibt.

Eine vorhandene Klartext-PIN in `tracker-config.json` wird erst nach erfolgreicher
Online-Pruefung und sicherer Migration entfernt. Homebase-Fallback,
Diagnoseinformationen und andere fremde Konfigurationsfelder bleiben dabei
erhalten.

`Tracker automatisch starten` ist standardmaessig aktiv. `Minimiert im Tray
starten` ist optional und wird erst beim naechsten Programmstart wirksam. Fehlen
Pilot-ID oder PIN oder ist eine Updateentscheidung beziehungsweise erneute
Anmeldung erforderlich, wird das Fenster trotz Tray-Start eingeblendet. Dadurch
kann die installierte App gefahrlos ueber die normalen Windows-Autostartoptionen
gestartet werden.

`Mit Windows starten` (seit Desktop 1.7.20 Alpha, Standard aus) traegt die installierte App
ueber `app.setLoginItemSettings` unter `HKCU\...\CurrentVersion\Run` mit dem
Wertnamen `VFR Multitool Tracker` und dem Argument `--login-start` ein
(`lib/login-item.js`). Der Schalter liest den Zustand immer aus Windows; ist der
Eintrag im Task-Manager abgeschaltet, zeigt die App das an. Ein Anmeldestart steht
im `desktop-log.txt` als `START ... via=login`. Das Fenster folgt dabei
`Minimiert im Tray starten`. Der Deinstaller entfernt den Eintrag
(`installer/uninstall-login-item.nsh`), Updates lassen ihn stehen. Im
Entwicklungsstart und ausserhalb von Windows ist der Schalter gesperrt.

## Funk-Pause (PTT)

Im Audio-Panel lassen sich bis zu 8 Joystick-Buttons und Tasten als Funk-Buttons hinzufügen („+ Button hinzufügen“, ✕ zum Entfernen); alle werden parallel überwacht, die Pause gilt, solange eine davon gedrückt ist. Eine einzelne Belegung aus 1.6.23 wird übernommen. Die Erkennung läuft über den nativen Lese-Helfer `lib/windows-input.ps1`/`.cs` (winmm-Joystick-Buttons 1–32, `GetAsyncKeyState`); Eingaben werden nur beobachtet, nie abgefangen, der Button bleibt PTT für MSFS, SayIntentions oder Discord. Tasten werden ausschließlich während „Button lernen“ gemeldet, danach nur die belegte Eingabe.

- Jeder Druck hält Stimmen **und** Warnungen an (Pause oder Dimmen) und senkt die Musik ab (Dimmen, Pause oder unverändert).
- Loslassen setzt nicht fort, sondern startet den Auto-Resume-Timer (1/2/5/10/20/30/40/60/90 s oder aus, Standard 30 s); jeder weitere Druck startet ihn neu.
- Optional setzt ein kurzer Druck (< 0,6 s) während einer bestehenden Pause sofort fort.
- Pausieren gibt den Voice-Job mit Position an die Tracker-Queue zurück (`release` mit `deviceSwitch`); beim Fortsetzen wird er ab 1,5 s vor der Unterbrechung erneut beansprucht. Warnsegmente starten neu, abgelaufene Warnungen entfallen.
- Musik-Pause startet nur Musik neu, die die Funk-Pause selbst angehalten hat. Die Musik-Absenkung hat im Helfer eine eigene 5-s-Lease.
- Gilt für die Ausgabe über die Desktop-App (Audioausgabe „PC“).
- **Programme automatisch erkennen:** Der Helfer liest zusätzlich den Pegel der Windows-Audiositzungen (`lib/windows-audio-meter.cs`, IAudioMeterInformation, 50 ms). Bis zu 8 eingetragene Programme wirken wie ein gedrückter Funk-Button, solange sie Ton ausgeben; 1,5 s Ruhe zählt als Loslassen, danach läuft derselbe Timer. Pro Programm: *Wie PTT* (gemeinsame Regeln) oder *Nur leiser* (Stimmen, Warnungen und Musik nur absenken) Empfindlichkeit niedrig/mittel/hoch (Pegel 0,10/0,03/0,01) und „Auslösen nach“ sofort/0,1/0,3/0,5/1/2 s (Standard 0,3 s; Einträge aus 1.6.30 behalten 600/300/100 ms je Empfindlichkeit). Pausieren gewinnt gegen Leiser; ein kurzer PTT-Druck setzt auch über ein sprechendes Programm fort, bis dieses still wird. Es wird nur der Pegel gelesen, nichts aufgezeichnet; die eigenen App-Prozesse sind ausgenommen. „+ Programm hinzufügen“ zeigt eine Minute lang alle Programme mit Ton und Live-Pegel.

Die Restlautstärke der Musik bei Ansagen („Bei Ansagen leiser“) gehört der App: Desktop, Web-App und EFB fordern Änderungen nur an, die App speichert sie in den Desktop-Einstellungen (`mediaDuck`) und setzt sie beim Neustart des Medien-Helfers wieder. Eine frühere Einstellung aus dem Desktop-Fenster wird einmalig übernommen.

## Entwicklung

```bash
cd ga-tracker-client/desktop
npm install
npm test
npm start
```

Im Entwicklungsmodus wird `../tracker.js` ueber Electrons Node-Laufzeit gestartet.
Im installierten Windows-Build wird die separat geladene Runtime aus LocalAppData
als Hintergrundprozess verwendet.

Fuer isolierte UI-Tests kann ein leerer Datenordner vorgegeben werden:

```bash
VFR_MULTITOOL_DOCUMENTS_DIR=/tmp/vfr-tracker-ui npm start
```

## Windows-Build

Vor dem Desktop-Build muss der Tracker-Kanal auf ein vorhandenes, geprueftes
origin-Release zeigen:

```bash
cd ga-tracker-client
npm run build:tracker
cd desktop
npm run build:win
```

Ausgabe:

- `dist/VFR-Multitool-Tracker-Setup-<version>.exe`
- `dist/latest.yml`
- Updatepakete und Blockmaps fuer `electron-updater`

Anschliessend erzeugt

```bash
npm run prepare:channel
```

aus `dist/latest.yml` den Stable-Zeiger
`../channel/desktop/latest.yml` mit absoluten URLs auf den unveraenderlichen
GitHub-Release `tracker-desktop-v<version>`. Dieses Kommando ist ein
Release-Schritt und soll erst nach dem finalen Build ausgefuehrt werden.
Mit `npm run prepare:channel -- --dry-run` kann die Metadatenpruefung erfolgen,
ohne den Stable-Zeiger zu schreiben.

Der Installer arbeitet pro Benutzer und benoetigt standardmaessig keine
Administratorrechte.

## AccuSim-DRSM-Bridge

Der Tracker erkennt vorhandene per-user-Installationen über den Windows-
Uninstall-Eintrag und die Standardpfade unter `%LOCALAPPDATA%/Programs`. Die
installierte Version wird aus dem Registry-Eintrag beziehungsweise den Windows-
Dateiinformationen gelesen. Eine laufende Bridge meldet zusätzlich ihre Version,
den SimConnect-/UDP-Status und die Version des lokalen Steuerprotokolls selbst.

Bridge-Versionen vor `1.12.0` werden weiterhin als vorhandene Installation
erkannt und können über `Einstellungen` normal geöffnet werden. Für den echten
fensterlosen Tracker-Modus ist einmalig mindestens Bridge `1.12.0` erforderlich.
Danach bleiben normale Bridge-Auto-Updates kompatibel: Installationspfad und
Konfiguration bleiben erhalten, und der Tracker übernimmt die jeweils von der
laufenden Bridge gemeldete neue App-Version.

Der Tracker lädt den kleinen Bridge-Webinstaller aus dem aktuellen stabilen
GitHub-Release. Dateiname, unveränderliche Release-URL, Dateigröße und die von
GitHub veröffentlichte SHA-256-Prüfsumme werden vor dem Öffnen geprüft. Die
eigentliche Installation bleibt eine sichtbare, vom Benutzer bestätigte Aktion.

## Updatekanal

Die Tracker-Runtime liest je nach Auswahl einen dieser Kanaele:

`ga-tracker-client/channel/stable.json`

`ga-tracker-client/channel/alpha.json`

Neue Runtime-Releases werden zuerst ueber `alpha.json` an Tester verteilt. Nach
erfolgreicher Erprobung wird dasselbe unveraenderliche Release-Artefakt durch
Anpassen von `stable.json` freigegeben. Stable ist die Voreinstellung; bestehende
Desktop-Konfigurationen ohne Kanalangabe bleiben dadurch rueckwaertskompatibel.

Der Selbst-Updater des Bootstrapprogramms verwendet den generischen
Desktop-Kanal:

`ga-tracker-client/channel/desktop/`

Bei einer Veroeffentlichung werden `latest.yml`, Installer und Blockmap zuerst
als unveraenderliche Release-Artefakte hochgeladen. Erst danach darf der
produktive Kanal auf diesen Release zeigen. Die App prueft den Kanal bei jedem
Start, verifiziert den Download anhand der von `electron-builder` erzeugten
SHA-512-Metadaten und installiert ihn beim naechsten Beenden oder nach einem
bestaetigten Neustart. Die erste updaterfaehige Version muss von Installationen
vor 1.6.0 einmal manuell installiert werden. Danach erfolgen Desktop-Updates
ueber diesen Kanal. Die Release-Artefakte sollten
Authenticode-signiert werden, sobald ein oeffentlich vertrauenswuerdiges
Code-Signing-Zertifikat vorhanden ist.

`electron-builder` kann ein spaeteres Authenticode-Zertifikat ueber seine
Signing-Konfiguration beziehungsweise die dafuer vorgesehenen CI-Secrets
verwenden. Dabei muessen sowohl die separat veroeffentlichte Tracker-Runtime als
auch Desktop-App und Installer signiert und mit Zeitstempel versehen werden.

Ohne ein solches Zertifikat bleibt der Installer technisch nutzbar, Windows kann
aber wie bei der bisherigen portablen EXE eine SmartScreen-Warnung anzeigen.

## Automatischer Missionstest

Tracker v368 oder neuer protokolliert jeden Authority-Missionslauf automatisch
und seiteneffektfrei in der aus Kompatibilitaetsgruenden unveraendert benannten
Datei:

`Dokumente/VFR Multitool/Tracker/GA-APT-Missionstest.txt`

Die Datei enthaelt Tracker-/Kanalstand, jeden akzeptierten fachlichen
Checkpoint, Eventfolge, Browser-/Tracker-Hashes, Driftfelder und ein finales
`MISSION_TEST_END`. APT-Event-Replays melden `parity=PASS|FAIL`; andere Rezepte
melden Transport- und Snapshot-Shadow-Status mit
`parity=NOT_APPLICABLE`. Sie enthaelt keine Storytexte, sichtbaren Cargo-/Pax-
Texte, Zugangsdaten oder Effekt-Payloads. Der aus Kompatibilitaetsgruenden noch
`APT-Testlog` beschriftete Desktop-Button markiert die Datei direkt im Explorer;
existiert sie noch nicht, wird der Datenordner geoeffnet. Tester fliegen eine
Mission bis zum regulaeren Abschluss und geben nur diese einzelne Datei weiter.

## MSFS-2024-EFB-Paket

Die EFB-App ist ein eigenes Community-Package mit den getrennten Kanälen
`ga-tracker-client/efb/channel/alpha.json` und `stable.json`. Der Paketmanager
verwendet automatisch denselben Kanal wie die Tracker-Runtime. Bei vorhandenen
Installationen werden Updates angeboten oder mit aktivierter EFB-Automatik bei
geschlossenem Simulator direkt installiert. Erstinstallation, Reparatur und
Deinstallation benötigen weiterhin eine ausdrückliche Bestätigung.

Vor der Aktivierung eines Kanalzeigers prüft die Release-Pipeline das vom
offiziellen MSFS-2024-SDK gebaute Package, dessen `manifest.json`, `layout.json`,
Dateigrößen, ZIP-Struktur und SHA-256. Die Deinstallation ist auf den eigenen
Ordner `vfr-multitool-efb` begrenzt.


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
