# EFB- und Toolbar-Panel-Community-Packages und Rollout

## EFB 0.4.29 Alpha: Start und Ziel an die Flugsicherung (28.12.2026)

Offizieller Windows-SDK-Bau 1.7.2 von `e5589b0f4`, Release `efb-app-v0.4.29` (463076 Bytes, SHA-256
`82441a28293b16d2957b62378f58237d9c32090f2b4076b0e6be3e020318d6e6`), Download geprüft, Alpha aktiviert,
Stable unverändert. Inhalt und Prüfpunkte: `docs/EFB-0.4.29-SDK-Handoff.md`. Genaue Meldung ab Tracker v762.
Simulatorabnahme durch User/Tester offen.

## EFB 0.4.28 Alpha: Flugplan holen (20.11.2026)

Offizieller Windows-SDK-Bau 1.7.2 von `2ac55247f`, Release `efb-app-v0.4.28` (461998 Bytes, SHA-256
`4dbe51019a708246b2ff1ad68e5b533cc835593306f0ff863b3dccf394c6b088`), Download geprüft, Alpha aktiviert,
Stable bleibt 0.4.27. Inhalt und Prüfpunkte: `docs/EFB-0.4.28-SDK-Handoff.md`. Braucht Tracker v651+.
Simulatorabnahme durch User/Tester offen.

## SDK 0.4.22: freigegebener Alpha-Feldtest (07.10.2026)

Offizielles SDK-Archiv unter `efb-app-v0.4.22` veröffentlicht, öffentlicher
Download erneut byte- und hashgleich geprüft, CRC/Manifest und produktiver
Desktop-Entpacker bestehen. 443663 Bytes, SHA-256
`363dd5301f29b877d4d613d086f02c7b878182e97b44bd38c97e2bc10d1dc429`.
Alpha-Zeiger wird mit Web-Cache v1958 auf dieses unveränderliche Paket gesetzt.
Nutzer gibt die Alpha-Feldtest-Regeländerung ausdrücklich frei: Simulatorabnahme
erfolgt nach Auslieferung. Native Preset-Erkennung, Lifecycle/Audio und VR sind
weiter Abnahmepunkte; die technische Validierung ersetzt diese Tests nicht.
Die vorhandene Desktop-Installation erhält das Updateangebot bzw. das aktivierte
Auto-Update bei geschlossenem MSFS. Erstinstallation bleibt eine Nutzeraktion.

## Performance-Lifecycle-Kandidat 0.4.21, offizieller Windows-SDK-Bau (06.10.2026)

Auf Nutzerauftrag baut SDK 1.7.2 mit fspackagetool -forcesteam -rebuild -nopause den gemeinsamen EFB-/Toolbar-Kandidaten 0.4.21. SDK onPause/onClose entladen den gestarteten Tracker-Child-iframe; der bereits vorhandene Reload auf onResume/onOpen liest den aktuellen Trackerzustand. Tracker-Runtime und Missionsdetektoren werden nicht pausiert. Aktive Ansichten behalten ihren Aktualisierungstakt.

App-Bundle/Typecheck bestanden, offizieller Build ohne Fehler. 20 Layout-Eintraege, 19 Copy-Quellhashes und alle 22 Archivdateien geprueft. ZIP 443178 Bytes, SHA-256 c00d3d8d413f895f7c6cee54528627b2ffd84b1b616c4498706056918ab90d82. OneDrive/VFR-Multitool-VR-Performance-Result-2026-10-06/candidate-performance-fix/sdk-package enthaelt Archiv und inaktive Kanalvorlage. Keine Installation oder Veroeffentlichung. Separater Tracker-Patch dedupliziert UI-Skalierung; fuer die gemeinsame Vergleichsreihe braucht es die neu integrierte Tracker-Test-EXE. Native Pause/Resume, Audio-Lease und aktive Hintergrundmission sowie echte Headsets bleiben Abnahmepunkte.

## Vollstaendige EFB-UI-Skalierung, Windows-Kandidat auf Alpha v477 (05.10.2026)

Gemeinsamer Root-Transform skaliert Texte, Controls, Hitboxen, Menues und Profilcanvas zusammen. Benutzerwert 90–300 %, Reset 100 %. Physisches Tablet und unbekannte Hosts haben Basis 1; bestaetigte Popout-/Toolbar-Hosts in VR erhalten fuer den Feldtest Basis 2. Keine DPR-/Headset-Heuristik. SDK PanelInfo.is2D (get/sub) meldet physisch/popout ueber denselben geprueften iframe-Channel wie VR; Lebenszyklus bereinigt Subscription und Polling. Hostwechsel laden das iframe nicht neu.

Config efbDisplay behaelt kompatible fontScale2d/fontScaleVr und markiert einmalige Migration mit uiScaleVersion:1. Gespeichert wird nur der Benutzerwert, nie der effektive Hostfaktor. Rootbreite/-hoehe und ausgelieferte CSS-Viewport-Einheiten verwenden den logischen Viewport. Einzelne DOM-Fontmessungen und parallele Profil-/Controlmultiplikatoren entfallen. Drag-/Menuekoordinaten werden in Layoutpixel umgerechnet; Leaflet behaelt seine eigene Rechteckumrechnung und geografischen Zoom.

Native Toolbar-Schliessen/Minimieren-Korrektur ist enthalten. EFB-Paketversion 0.4.18 ist nur ein lokaler Kandidat. Typpruefung, App-Bundle und Browser-/Node-Nachweise vorhanden. Offizieller SDK-1.7.2-Paketbau erfolgreich: 0 SDK-Fehler, 20 Layout-Eintraege, 19 Payload-Quellhashes und 22 ZIP-Dateien geprueft. Reales Coherent/Quest-3/Pimax-Testing steht aus. Quellen-Handoff in OneDrive: VFR-Multitool-Full-UI-Scale-Result-2026-10-05. Hauptagent muss auf aktuelle Alpha integrieren, frische Tracker-EXE erzeugen und das validierte SDK-0.4.18-ZIP gemeinsam testen. Keine Kanalumschaltung/Installation durch diesen Kandidaten.


## Paketentscheidung 14.09.2026: ab EFB 0.4.14 zusammengelegt

EFB-Alpha verwendet den veroeffentlichten Tag `efb-app-v0.4.14`. Der erneute
oeffentliche Download wurde vor der Kanalumschaltung auf 439002 Bytes,
SHA-256 `fd1840e3c1ac9130b9ba1cea87d7e51fb08e69a6cd193152ef5b37ba264efe73`
und den gemeinsamen Paketinhalt geprueft. Stable bleibt bei 0.4.11.

Der Nutzer hat den Toolbar-Hoehenfix getestet und anschliessend explizit die
Zusammenlegung und Veroeffentlichung auf EFB-Alpha beauftragt. Damit ersetzt
ein gemeinsamer Paketroot `vfr-multitool-efb` den urspruenglich geplanten
separaten Toolbar-Releasekanal. Tag und Archiv folgen dem EFB-Vertrag.
Die Toolbar-Quellen bleiben in `ga-tracker-client/toolbar-panel`, werden aber
direkt als SPB- und Copy-Gruppen des EFB-SDK-Projekts gebaut. Der vorhandene
Desktop-Installer kann das Paket unveraendert verarbeiten.
Bestehende lokale Toolbar-Testinstallationen werden extern gesichert und
entfernt, um doppelte Registrierungen zu verhindern; auf diesem PC erfolgt.
Der separate Testordner wurde nie oeffentlich veroeffentlicht.
Buildnachweise, Archivhash und Testgrenzen: `docs/EFB-0.4.14-Release.md`.
Die folgenden Eintraege dokumentieren die vorherigen getrennten Testpakete.

## Lokaler Toolbar-Folgefix 0.2.1 / 14.09.2026

0.2.1 korrigiert die iframe-Hoehenkette nach dem ersten In-Sim-Screenshot.
Offizieller SDK-Build, Layoutgroessen, Quellhashes und Archivinhalt geprueft;
bei geschlossenem MSFS ueber 0.2.0 installiert und Installation verifiziert.
EFB unveraendert. ZIP 6055 Bytes, SHA-256
`14ad4e481e3607fd80cd7326d5cc60dbe2a1b5451d516e0aa6cb653f8db77629`.
Der Nutzer muss die volle Kartenhoehe und Resize noch in Coherent bestaetigen.
Keine Online-Kanalumschaltung.

## Lokaler Toolbar-Kartentischtest 0.2.0 / 14.09.2026

SDK-gebaute Version 0.2.0 ist auf ausdruecklichen Nutzerauftrag in
`Community2024/vfr-multitool-toolbar-panel` installiert. Sie laedt dieselbe
Tracker-Seite wie das EFB mit eigenem Toolbar-Channel; die fruehere isolierte
Probe ist abgeloest. Layout und sieben Paketdateien einschliesslich SPB sind
validiert; installierte Dateien sind hashgleich, das EFB blieb unveraendert.
Test-ZIP: `vfr-multitool-toolbar-panel-0.2.0-test.zip`, 5847 Bytes, SHA-256
`fd67d361dbcd1cc7215c0c44d48af2ea0546d60c44426817541293c0e1c1e6f1`.
Native Sichtbarkeit, Bedienung und EFB-Parallelbetrieb sind noch In-Sim zu
pruefen. Keine aktive Kanaldatei und keine Veroeffentlichung.

## Lokaler Toolbar-Quellkandidat 0.1.0 / 14.09.2026

`ga-tracker-client/toolbar-panel/VfrMultitoolToolbarProject.xml` beschreibt
den getrennten TP0-Kandidaten `vfr-multitool-toolbar-panel`. Vorgesehen sind
eine SPB-Assetgruppe fuer `InGamePanels/` sowie eine Copy-Gruppe fuer
`html_ui/`. Registrierungsfelder und ingame-ui-Lifecycle wurden anhand der
installierten MSFS-2024-1.8.16.0-Dateien geprueft. Der wiederholte SDK-1.7.2-Build
am 14.09.2026 erzeugte ein validiertes Paket mit einer SPB und vier UI-Dateien,
manifest.json und layout.json. Die SPB heisst `InGamePanel_VfrMultitool.spb`.
Das Test-ZIP umfasst 5722 Bytes, SHA-256
`e0ddf10d5003fe95a4a51ebe61e00b5f12b3c4c81888ce12301822e61514c3ef`.
Layoutgroessen, UI-Quellhashes, ZIP-Root und alle Archivdateihashes stimmen.
Diese Struktur ist SDK-geprueft; native Registrierung und Distributionsvertrag
benoetigen weiterhin In-Sim-Abnahme. Keine aktiven Kanaele oder Community-Installation.

Die Shell verwendet vorerst nur die bestehende read-only Diagnoseprobe.
Der gemeinsame Kartentisch, Funktionsparitaet und Simulatornachweise bleiben
offen. Buildblocker und Testmatrix stehen in
`ga-tracker-client/toolbar-panel/README.md`. Der EFB-Paketvertrag bleibt bestehen.

## Entscheidung

Die MSFS-2024-EFB-App wird wie das Homebase Asset Pack als eigenständiges,
versioniertes Community-Package behandelt. Die Tracker-Desktop-App erkennt den
aktiven Community-Ordner, lädt nur unveränderliche GitHub-Release-Archive,
prüft Größe und SHA-256 und bietet Installation, Update, Reparatur sowie eine
auf den eigenen Paketordner begrenzte Deinstallation an.

Das EFB-Package folgt dem gewählten Tracker-Kanal. Alpha und Stable besitzen
getrennte Kanaldateien, installieren aber niemals zwei konkurrierende
Paketordner. Bei einer bereits vorhandenen Installation bietet der
Tracker-Desktop-Manager ein gefundenes Update per Dialog an. Ist die getrennte
EFB-Auto-Update-Option aktiviert, wird es stattdessen bei geschlossenem MSFS
automatisch installiert und nur als laufendes Statusbanner angezeigt. Die
Erstinstallation, Reparatur und Deinstallation bleiben ausdrückliche Aktionen.

Das geplante globale Toolbar-Panel wird zunaechst als zweites, getrennt
versioniertes Community-Package entwickelt. Es enthaelt nur Toolbar-
Registrierung, Icon, Coherent-Host/Lifecycle und eine kleine Offline-Shell; der
eigentliche Kartentisch wird wie beim EFB vom lokalen Tracker bereitgestellt.
Ein Panel-Fehler oder ein noch nicht bestaetigter MSFS-SDK-Vertrag darf weder
Installation noch Stable-Update des bestehenden EFB-Pakets beeinflussen.

## Paketvertrag

- Paketordner: `vfr-multitool-efb`
- EFB-Ausgabe: `html_ui/efb_ui/efb_apps/vfrmultitool/`
- Release-Tag: `efb-app-v<packageVersion>`
- Archiv: genau ein Root-Ordner `vfr-multitool-efb/`
- Kanaldateien: `ga-tracker-client/efb/channel/{alpha,stable}.json`

Das ZIP wird erst nach dem Build mit dem offiziellen MSFS-2024-SDK erzeugt.
`manifest.json`, `layout.json`, alle Layoutgrößen sowie der Archivhash werden
vor der Freigabe validiert.

`ga-tracker-client/efb-app/scripts/prepare-release.js` erzeugt aus dem fertigen
SDK-Paket das Archiv und eine Kanalvorlage. Dabei wird das Archiv nach der
Erzeugung erneut mit demselben sicheren Entpacker geprüft, den auch die
Desktop-App verwendet. Die Vorlage aktiviert den Online-Kanal nicht selbst;
das geschieht erst nach Upload des unveränderlichen GitHub-Release-Assets und
dem In-Sim-Test.

### Geplanter Toolbar-Panel-Paketvertrag

- Paketordner: vorlaeufig `vfr-multitool-toolbar-panel`
- Release-Tag: `toolbar-panel-v<packageVersion>`
- Archiv: genau ein Root-Ordner mit demselben Namen wie der Paketordner
- Kanaldateien: vorlaeufig
  `ga-tracker-client/toolbar-panel/channel/{alpha,stable}.json`
- gemeinsam mit dem EFB: tracker-gehostete Seite, Snapshots, Intents,
  Kartentisch-Komponenten und Tests des fachlichen Hostadapters
- panel-spezifisch: Toolbar-Registrierung, Icon, Fenster-/Detach-/Fokus-
  Lifecycle, Offline-Shell und Parent-Nachrichten

Ausgabepfad, Registrierungsdateien und PackageDefinition werden erst nach dem
TP0-Spike gegen das installierte MSFS-2024-SDK verbindlich festgeschrieben.
Vorher gibt es keinen aktiven Panel-Kanal und kein Desktop-Autoupdate.

## Aktueller Kanalstand

**Stand 10.11.2026:** Alpha zeigt auf `efb-app-v0.4.27` (456305 Bytes, SHA-256
`6cb56431520160082ccbc1dc79d0483bd38dadb5be1b451203920847ef307c88`), ATC-Route mit
Flugplatz-Fixes und Benutzer-Wegpunkten, siehe `docs/EFB-Development-Plan.md` (10.11.2026).
Vorher 0.4.26 (ATC-Readback-Diagnose). Ältere Absätze unten
beschreiben die Historie.

EFB 0.4.11 ist seit 2026-08-13 als Alpha-Release unter
`efb-app-v0.4.11` verfuegbar. Das mit dem offiziellen MSFS-2024-SDK 1.7.2
erzeugte Community-Paket wurde nach dem In-Sim-Test erneut von GitHub
heruntergeladen, entpackt und gegen Version, Paketstruktur, Groesse und
SHA-256 validiert. Seit 2026-08-17 zeigen Alpha und Stable auf genau dieses
unveraenderliche Archiv. Die Promotion verwendet dieselbe Release-URL,
Dateigroesse und SHA-256-Pruefsumme; sie erzeugt kein neues Paket und ersetzt
kein bestehendes Asset.

EFB 0.4.11 und Host 0.6.2 bauen auf dem 0.4.10/v347-In-Sim-Lauf auf, setzen
Mission Control auf zwei Drittel Breite, stabilisieren den Scroll gegen
Liveupdates, erhalten echte deutsche Umlaute und laden Custom-Listen direkt
aus dem bereits von der App genutzten GA-Sync in den lokalen Tracker-Cache.
Das vorherige Alpha-Artefakt 0.4.8/v345 bleibt als unveraenderlicher
Ruecksprungpunkt erhalten.

Tracker v372 im Alpha-Kanal verwendet View 8/Assetrevision 37201. Der
gemeinsame Kartentisch registriert jedes EFB- beziehungsweise spaetere
Toolbar-Fenster als kurzlebige Cockpit-Sitzung und zeigt im Audio-Menue
`Audio auf diesem Geraet abspielen`. Aktivierte Cockpit-Instanzen koennen eine
fertige zentrale Tracker-Ansage ueber dieselbe exklusive Playback-Lease
streamen. Im zweifach gegateten APT-Execution-Test zeigt derselbe Host nun auch
den Trackerzustand von Mission und Cargo und sendet revisionsgebundene Intents;
im Standard bleibt Mission Control read-only. Der Host zeigt die naechste
freigegebene Aktion als Kartenbanner und fuehrt die Frachtgutliste in einem
eigenstaendigen Verlade-Manager. `DialogMode` des geoeffneten EFB stoppt die
Missionsdetektoren nicht mehr; echte Pause und SimStop bleiben gesperrt. Das
ist ein tracker-gehostetes Update und aendert weder das freigegebene
EFB-0.4.11-Archiv noch dessen Alpha-/Stable-Kanaldateien. Coherent-Playback,
schreibende Mission Control und der spaetere Toolbar-Host muessen vor einer
breiteren Freigabe real im Simulator getestet werden.

Der in v374 aufgegangene Tracker-v373-Kandidat aktualisiert nur den tracker-gehosteten Host
auf Assetrevision 37301. Er fuegt einen bestaetigungspflichtigen
`abort_mission`-Recovery-Pfad und erklaerte Cargo-Sperrzustaende hinzu. Das
installierte EFB-Community-Paket 0.4.11 muss dafuer nicht neu gebaut werden.
Er wurde nicht separat ausgerollt; Stable bleibt auf v356.

Tracker v374 aktualisiert denselben Host auf
Assetrevision 37401. Er korrigiert die fehlerhafte Pause-Erkennung des
Feldlaufs, kann eine geplante APT-Cloudmission im gegateten Alpha-Modus direkt
aus dem EFB aktivieren und bezieht App-/EFB-Banner sowie Cargo-Aktionen aus
derselben Tracker-Revision. Das installierte EFB-Community-Paket 0.4.11 muss
weiterhin nicht neu gebaut werden. Der unveraenderliche v374-Build ist im
Alpha-Kanal eingetragen; Stable bleibt auf v356.

Tracker v375 aktualisiert den tracker-gehosteten Host auf Assetrevision
37501 und Host 0.7.1. App und EFB verwenden damit dieselben reversiblen
Manifest-/Signaturregeln; Deboarding wird dedupliziert, lokale Cargo-Effekte
blockieren den Abschluss nicht mehr und semantisch unveraenderte Polls bauen
die Missionsdialoge nicht neu auf. Das installierte EFB-Community-Paket
0.4.11 bleibt unveraendert und muss fuer diesen Host-Fix nicht neu gebaut
werden. Stable bleibt auf v356.

Die Quellparitaetspruefung vom 20.08.2026 stuft die schreibende v375-Execution
nachtraeglich als Prototyp ein. Das EFB-Paket und der Host bleiben fuer Karte,
read-only Mission Control, Audio-Lease und Cargo-Darstellung verwendbar. Der
Tracker bewirbt `mission.intent.v1` jedoch auch bei Alpha plus Opt-in erst
wieder, wenn `TRACKER_AUTHORITY_READY` nach den noch fehlenden Payload-,
Voice-, Farewell-/Deboarding- und UI-Goldens explizit freigegeben ist. Bis
dahin fuehrt die bestehende Web-App die Mission unveraendert aus.

Tracker v376 / Host 0.7.2 / Assetrevision 37601 ist als noch nicht
veroeffentlichter Alpha-Feldkandidat vorbereitet. Die lokalen und direkten
App-Differentialnachweise fuer die Standard-APT-Cores sind gruen; deshalb ist
`TRACKER_AUTHORITY_READY` fuer diesen Kandidaten geoeffnet. Die Capability
`mission.intent.v1` erscheint weiterhin nur bei Alpha plus eingeschaltetem
APT-Opt-in. Stable und Alpha ohne Opt-in behalten unveraendert die App-
Authority. Der Kandidat dient dem realen Stufe-E-Nachweis und darf vor dessen
PASS nicht nach Stable promoviert werden. Das vorhandene EFB-Paket 0.4.11
muss fuer den tracker-gehosteten v376-Host nicht neu gebaut werden.

Der mit SDK 1.7.2 gebaute In-Sim-Prototyp 0.4.0 wurde wegen fehlender
Design-/Funktionsparitaet, nicht darstellbarer Zeichen und einer nur als
Entwicklungsmaske sichtbaren E6B-Ansicht verworfen und niemals in einen Kanal
eingetragen. 0.4.1 war der folgende korrigierte Source-Kandidat; Alpha blieb
bis zum freigegebenen 0.4.8-Build auf 0.3.5.

0.4.2 wurde zusammen mit Tracker v327 auf Windows gebaut und im Simulator
geprueft, aber nicht in den Alpha-Kanal eingetragen: Das originale HTML/CSS-
Grundgeruest erschien, die externe Kartentisch-Skriptkette initialisierte sich
in Coherent jedoch nicht. 0.4.3/v328 fuegte sequenziellen Scriptstart,
ausfallsicheres Schliessen sowie begrenzte lokale Boot-/Fehlerdiagnose hinzu
und lieferte damit den konkreten Parserbefund. Der unveraenderliche
0.3.5-Alpha-Release und der markierte 0.4.1-SDK-Fallback bleiben die
Ruecksprungpunkte.

Der 0.4.3-Test hat den lokalen Transport und Schliessen bestaetigt, aber zwei
konkrete Coherent-Parserfehler (`?.` und `...`) offengelegt. 0.4.4/v329 ist
deshalb der folgende SDK-Testkandidat. Seine tracker-gehosteten Map-, Werkzeug-
und E6B-Skripte sind durch ein Quellen-Gate frei von Optional Chaining,
Nullish Coalescing und Spread-Syntax. Die vererbten CSS-Anfragen nach
`bg.jpg` und `map.jpg` werden lokal beantwortet. 0.4.3 wird nicht in einen
Kanal eingetragen.

Der 0.4.4/v329-In-Sim-Test bestaetigt den Hoststart und die Kartendarstellung.
Die danach gefundenen Rechner-, E6B-, Zeichen- und Updateprobleme liegen
ausschliesslich in den tracker-gehosteten Assets. Tracker v330 liefert deren
korrigierten Hoststand 0.4.5; das bereits mit SDK 1.7.2 gebaute Community-
Paket 0.4.4 muss fuer diesen Test nicht neu gebaut oder neu installiert werden.

Der folgende Tracker v331 liefert Hoststand 0.4.6 mit Terrainprofil,
Wegpunktvorschau, verschieb-/schliessbaren Infoboxen und festen
Leaflet-Ebenen. Auch diese Aenderungen liegen ausschliesslich im lokalen
Tracker-Host. Das installierte Community-Paket 0.4.4 bleibt deshalb fuer den
v331-Windows-/In-Sim-Test unveraendert; ein neuer SDK-Build ist nicht noetig.

Tracker v332 liefert darauf Hoststand 0.4.7 mit stabiler Karten-Opacity,
Coherent-tauglicher E6B-Drehflaeche, skalierten Zeichenkoordinaten und einem
read-only Mission-/Checklistenmenue. Auch dieser Stand wird vollstaendig vom
lokalen Tracker-Host ausgeliefert. Das vorhandene Community-Paket 0.4.4 bleibt
fuer den v332-Test installiert; nur die Tracker-Runtime wird ersetzt.

Tracker v333 liefert Hoststand 0.4.8. Die bekannten Kartenquellen werden dabei
ueber den lokalen Tracker-Server und einen begrenzten RAM-Cache geladen; die
Web-App aktualisiert den Tracker-Snapshot unmittelbar nach ihrem vorhandenen
Terrainabruf. Beide Aenderungen liegen im Tracker-Host beziehungsweise in der
Web-App. Das installierte Community-Paket 0.4.4 bleibt auch fuer diesen Test
unveraendert; ein weiterer SDK-Build ist nicht erforderlich.

Tracker v334 liefert Hoststand 0.4.9 mit Coherent-tauglicher Aero-Beimischung,
freier Kopfzeile, kontrastreichem Layerdialog und erneutem Terrainprofil-
Trigger nach der Tracker-Geraeteuebergabe. Der ausgelieferte Code liegt erneut
vollstaendig im Tracker-Host beziehungsweise in der Web-App; das installierte
Community-Paket 0.4.4 muss fuer den v334-Test nicht neu gebaut werden.

Tracker v335 liefert Hoststand 0.5.0. Rasterkarten verwenden zuerst den im
nativen EFB funktionierenden direkten HTTPS-Pfad und erst bei Bedarf Backup
beziehungsweise lokalen Proxy. Der dazugehoerige lokale Webstand laeuft auf
privaten Entwicklungsadressen ohne Service Worker und muss
`ga-dispatcher-v1620 / NO SW` anzeigen; ein angezeigtes `v1603` ist ein alter,
fuer den Authority-/Terrain-Test ungeeigneter Cache. Das Community-Paket 0.4.4
bleibt auch fuer v335 unveraendert installiert.

Tracker v336 liefert Hoststand 0.5.1 mit dem Kartenkontrast des originalen
Kartentischs und einer begrenzten Authority-Kartenprojektion im Debuglog. Der
zugehoerige Webstand muss `ga-dispatcher-v1621` anzeigen: Er aktualisiert nach
Missionsstart die Route sofort und reicht das echte Terrainprofil nach dessen
vorhandenem asynchronem Abruf nach. Alpha `v1619` sowie Local `v1603 / NO SW`
koennen diesen Test nicht bestehen, weil ihnen diese Quelllogik fehlt. Das
installierte Community-Paket 0.4.4 bleibt auch fuer v336 unveraendert.

Tracker v343/Host 0.5.8 benoetigt erstmals wieder einen neuen Community-
Package-Kandidaten: EFB 0.4.5 macht die native Karte zum reduzierten
Tracker-aus-Fallback und wechselt bei `efb.web-client.v1` automatisch in die
tracker-gehostete App-Karte. Der offizielle SDK-1.7.2-Build war formal korrekt,
wurde nach dem In-Sim-Test aber verworfen: Ein Parent-Renderfehler entlud den
iframe im Sekundentakt wieder auf `about:blank`. EFB 0.4.6/Tracker v344 ist der
folgende Testkandidat. Er trennt Kernpoll und Parent-Rendering, toleriert zwei
kurze Kernpollaussetzer bei aktiver App-Karte und verhindert parallele Tracker-
Instanzen auf dem festen EFB-Port. Erst ein neuer offizieller SDK-Build samt
positivem In-Sim-Test darf als Paketarchiv oder Kanalstand verwendet werden.
0.4.4 bleibt bis dahin der Ruecksprungpunkt.

Der 0.4.6/v344-In-Sim-Test bestaetigte den stabilen automatischen Wechsel,
legte aber im Parent weiterhin den Coherent-Fehler `Array.flatMap is not a
function` offen. EFB 0.4.7/Tracker v345 ist deshalb der naechste gemeinsame
SDK-Testkandidat. Neben dem Parent-Fix bringt er die Layerauswahl der nativen
Fallback-Karte zurueck; die weiteren Werkzeug-, Kontext- und Datenquellen-
Feinarbeiten werden vom Tracker-Host 0.5.9 geliefert. Weder 0.4.7 noch v345
duerfen vor offiziellem SDK-Build und positivem In-Sim-Test in Alpha oder
Stable eingetragen werden.

Der folgende 0.4.7/v345-In-Sim-Test bestaetigte den stabilen Kandidaten. Als
einzige Parent-Abweichung blieb in der Fallback-Karte die `flight-strip` mit
"Aktuelle Position" sichtbar. EFB 0.4.8 entfernt diesen Streifen und benoetigt
wegen der kompilierten SCSS-Aenderung einen letzten offiziellen SDK-Build.
Dieser Build wurde mit SDK 1.7.2 erfolgreich erzeugt, formal validiert und am
13.08.2026 im Simulator freigegeben. Karte, Route beziehungsweise letzte
Position und Layerauswahl bleiben im Fallback sichtbar; der Positionsstreifen
ist ausgeblendet und der automatische Wechsel zu Host 0.5.9 funktioniert.
Tracker v345 bleibt das dazu freigegebene unveraenderliche Tracker-Artefakt.

## Erste Transportstufe

Tracker v323 stellt eine read-only API ausschließlich auf
`http://127.0.0.1:49880/api/v1/` bereit. Der versionierte Handshake meldet nur
`tracker.status.v1` und `flight.snapshot.v1`. Zugangsdaten, Pilot-PIN und
schreibende Missionsbefehle werden nicht über diesen Endpunkt ausgegeben.

Tracker v324 und EFB 0.2.0 ergänzen `mission.snapshot.v1`. Ausgegeben werden
nur Mission-ID, Lifecycle-State, Runtime-Phase und lokale Szenenzahl, die der
Tracker bereits für den bestehenden Web-/Relay-Ablauf führt. Missionsbriefing,
Route und Manifest werden bewusst noch nicht durch das externe Relay
transportiert. Reichere Inhalte benötigen zuerst einen getrennt abgesicherten
lokalen Datenpfad.

Der erste Toolbar-Panel-Spike verwendet ebenfalls nur diese read-only
Loopback-Projektion und die tracker-gehostete Seite. Schreibende EFB- und
Panel-Aktionen werden erst spaeter mit eigener Capability, kurzlebiger Sitzung,
erwarteter Mission-Revision, idempotenter `commandId` und expliziter
Eingabevalidierung ergaenzt. CommBus bleibt als native MSFS-Transportoption
vorgesehen, ist aber keine Voraussetzung fuer den ersten PC-Alpha-Test.


## 2026-10-06: Windows-Verfeinerung nach v478-Feldtest, Basis v479 / SDK-Kandidat 0.4.19

Eingang VFR-Multitool-UI-Refinement-Handoff-2026-10-06 geprüft und auf Alpha-v479-Basis 08c09fff15f7a962e857d46a2a15cbdda7466653 übernommen. VR-Grundfaktor für bestätigte Popout-/Toolbar-Hosts jetzt 1.5; vorhandene Benutzerprofile unverändert. Telemetriebar wächst mit ihren zwei Textzeilen, Banneroberkante berücksichtigt deren Unterkante und Resize.

Profilfehler konkret: gleicher Pixelpuffer bei anderem logischem Layout ließ CSS-Leinwandgröße veraltet. CSS-Größe wird unabhängig aktualisiert, Hintergrund auch bei geändertem Layout neu gezeichnet und Transform absolut aus Puffer/Layout gesetzt. Der tatsächliche Renderer besteht die Browserfolge 1/1.5/3/4.5/1 bei konstantem 900x180-Puffer, mit richtigen CSS-Größen und Zeichentransformationen.

Kompass: Host blendete ohne Navigationsziel das ganze CDI-SVG einschließlich Gradzahl aus. CDI liegt nun in eigener Gruppe; gültiges Heading bleibt unabhängig von Navigation sichtbar. Keine Font-Ersetzung. Fehlendes/abgeschnittenes SVG in realem Coherent weiterhin per Diagnose prüfen.

Native Fensteraktionen: SDK-Hierarchie bleibt unverändert statt Custom-Element-Nachfahren umzuhängen; Sichtbarkeit nutzt native isVisible und Titelbreite auto. VfrToolbarDiagnostics liefert auch alle Vorfahren mit berechneten Styles, Rechtecken und hasParentHidden. Browser prüft originale SDK-Sichtbarkeitsmethoden und absichtlich versteckten Vorfahren. Ursache des realen Knopfverschwindens und Coherent-Klicknachweis bleiben offen; Browser-PASS ist keine Simulatorfreigabe.

70 Node-Tests, Typecheck/App-Bundle und Browserprüfungen erfolgreich. Offizielles SDK 1.7.2 erzeugt 0.4.19: 0 Fehler, 20 Layout-Einträge, 19 Nutzdatei-Quellhashes, 22 Archivdateien geprüft. ZIP SHA-256 029397df5b06882a4c042cc0f523a765896331d44175e1698e595b4eed4632fa. Ergebnis in OneDrive/VFR-Multitool-UI-Refinement-Result-2026-10-06. Keine Veröffentlichung/Installation, keine neue Tracker-EXE. Hauptagent integriert auf aktuelle Alpha, baut frische EXE und testet gemeinsam mit SDK-ZIP; echtes MSFS/VR bleibt erforderlich.

### 2026-10-06: EFB 0.4.21 / Tracker v485 Alpha-Vergleichsrollout

Offizielles SDK-ZIP 0.4.21 unveraendert veroeffentlicht, oeffentlich heruntergeladen und mit Desktop-Entpacker validiert. Alpha aktiviert gemeinsam mit Tracker v485 die Layout-Deduplizierung und das Entladen pausierter Child-Ansichten. SDK-Archiv: 443178 Bytes, SHA-256 c00d3d8d413f895f7c6cee54528627b2ffd84b1b616c4498706056918ab90d82. Nutzer autorisiert den Feldvergleich; echter Headset-FPS-/Mission-/Audio-Lifecycle-Test offen. Stable unveraendert.

### 2026-10-07: UI-Lifecycle-Hotfix 0.4.23 auf Alpha

Nutzer autorisiert Alpha-Release des UI-Hotfixes und die Verbindung zum Windows-
SDK-Task. Offizieller SDK-1.7.2-Bau in neuem isolierten Ordner: Typpruefung,
frisches App-Bundle und 37 EFB-/Toolbar-Tests bestanden. Package Tool Exit 0,
RPTErrors leer. 20 Layoutgroessen, 19 Copy-Quellhashes und 22 Archivdateien
geprueft; Panel.js hashgleich zu beauftragter Recovery-Quelle.
ZIP 443860 Bytes, SHA-256
97c7647411f2d936ca0210d7ed3fbf5bfcb221150f32adea3e75d35a7e56b0d1.
Unveraenderte vorbereitete SDK-Abhaengigkeiten aus vorherigem offiziellem Bau
verwendet, Leaflet 1.9.4 ergaenzt; im Ergebnis protokolliert. Derzeit fehlt das
originale EFB-Sample im SDK-Ordner. Paketquellcode ausser Versionsfeldern
unveraendert. Rueckgabe: OneDrive/VFR-Multitool-UI-Hotfix-SDK-Result-2026-10-07-2211.
Lokale Archivkontrolle bestaetigt offiziellen Builder, Version, Layout und alle
sechs Toolbar-Copy-Hashes. Freigegebener Alpha-Feldtest mit Tracker v490;
Coherent-Neustart, Simulator und VR bleiben reale Abnahmepunkte. Keine
Installation oder Screenshots durch diesen Release. Stable unveraendert.

Oeffentlicher Release efb-app-v0.4.23 veroeffentlicht und erneut heruntergeladen:
443860 Bytes/SHA-256 wie oben, 22 Dateien, 20 Layoutgroessen und sechs Toolbar-
Copy-Hashes erneut geprueft. Alpha wird nach erfolgreicher Downloadkontrolle
auf 0.4.23 aktiviert. Quellvergleich gegen efb-app-v0.4.22 bestaetigt vollstaendig
erhaltene native EFB-Quelle einschliesslich Wetterpreset-Erkennung; lediglich
Panel.js-Recovery, zugehoerige Tests und Versionsfelder ergaenzt. Zwischenzeitlich
aktiviertes Alpha 0.4.22 wird kontrolliert ersetzt, dessen Archiv unveraendert.
