## 27.12.2026 – Trainingsbanner mit einem aktiven Schritt (Fluglehrer T6)

Der Tracker liefert in `trainingGuidance` zusätzlich `step` (Handlung, höchstens zwei Werte mit Soll und Ist,
Rest, Fortschritt), `position` („Übung 1 von 2“) und `grades`. Quelle ist `tracker-mission-training-step.js`,
nur Anzeige. Ältere Tracker ohne `step`: Das Banner nimmt die gerade aktive Zeile.

- Das Banner wird einmal gebaut und danach nur aktualisiert. Knöpfe bleiben dieselben Elemente, Texte werden im
  vorhandenen Textknoten geändert. Solange ein Knopf gedrückt ist, wartet die nächste Anzeige.
- Rückfragen sind eine Karte im Banner statt `window.confirm`. In den ersten 400 ms nimmt sie keine Antwort an,
  damit ein Doppelklick nicht bestätigt. Endet die Übung, verschwindet die Karte.
- CSS ohne Grid, `gap` bei Flex und Milchglas. Prüfung: `tools/training-guidance-ui-selftest.cjs`
  (Electron, `GA_UI_MODE=web` und `efb` parallel). Echte Coherent-/VR-Abnahme steht aus.

## 12.12.2026 – Lokale Aktivitätsmeldung der Desktop-Sprechtaste

Der Tracker nimmt über `POST /api/v1/pax/activity` und bei authentifizierten PC-Abfragen der Wiedergabe und Audioeinstellungen den Header `X-GA-Pax-Activity` entgegen. Nur lokaler Desktop mit passendem Steuerungstoken. Reihenfolge der Zahlen im Header ist Sequenz, Sendezeit in Millisekunden, Sprechtaste, Funk-Pause und letzter beobachteter Tastendruck in Millisekunden. Die ohnehin laufende Abfrage der Audioeinstellungen hält den Status während einer Funk-Pause aktuell. Keine Weitergabe an EFB, Webkarte oder Relay. Keine Änderung der EFB-Bedienung. [C5-Prüfung](Flight%20Companions%20Pruefung.md)

## 12.12.2026 – Intercom-Sitzungsnotizen am PC

Die Auswahl des Audioziels gilt auch für den Companion. Rückfragen mit Notizinhalt und das Vorlesen einer Notiz sind nur bei PC-Ausgabe verfügbar. Der lokale Abruf dieser Clips benötigt die Desktop-Berechtigung. Beim Wechsel des Audioziels wird die Wiedergabefreigabe überprüft. Kein Notiztext im EFB-Status, in Web-Befehlen oder im Audio-Cache. Das EFB behält die bisherigen Schalter für die Begleitung.

## 12.12.2026 – Freiflugbegleitung in Karte und EFB

Das gemeinsame Audiomenü zeigt den vom Tracker bestätigten Zustand der Freiflugbegleitung. Die Webkarte verwendet den bestehenden authentifizierten Voice-Relay-Weg, der Kartentisch den lokalen Audio-Endpunkt mit Origin-Prüfung. Die Aktion `companion_control` gilt ausschließlich für die angezeigte Tracker-Instanz und Statusversion. Veraltete Befehle werden ohne automatischen zweiten Versuch abgewiesen.

Ein, zehn Minuten Ruhe und Aus steuern nur die Freiflugbegleitung. Auf dem Desktop überdauern Aus und die verbleibende Ruhezeit für das gewählte Profil einen Tracker-Neustart. Die Schalter bleiben an die aktuelle Instanz gebunden. Das dauerhafte Standardprofil bleibt in den Einstellungen. Während einer Mission pausiert die Begleitung und die Schalter sind gesperrt. Der Name erscheint nur außerhalb der Mission. Bei abgewähltem Standard bleibt das Menü unverändert. Kein Eingriff in Beladung, Bordstimmen, Warnungen oder Cloud-Audioeinstellungen. [Tests und Grenzen](Flight%20Companions%20Pruefung.md).

## 12.12.2026 – Empfängerwechsel am Desktop-Intercom

Der lokale Desktop-Endpunkt für PAX-Aufnahmen übernimmt optional X-GA-Pax-Captured als Startzeit auf demselben Rechner. Der Tracker entscheidet über den Empfänger. Jeder Missionslauf sperrt die Freiflugbegleitung, auch ohne Missionspassagier. Die Karten- und EFB-Schalter verwenden den aktiven Tracker-Zustand. Die Uhr eines Mobilgeräts eignet sich nicht für den lokalen Zeitvergleich. [Wechseltests](Flight%20Companions%20Pruefung.md).

## 10.12.2026 – Pilotengewicht im Pilotenprofil

Die Web-App speichert ein optionales Pilotengewicht in kg unter „Pilot Identity & Sync“.
Der einzelne Cloud-Profilwert `pilotWeightKg` wird separat gespeichert. Ein leeres Feld
speichert `null` und verwendet beim nächsten Flug das vorhandene Sim-Gewicht. Der Tracker
liest den Profilwert bei der ersten Sim-Beladung der Mission. Ein manuelles Speichern
während des Flugs führt daher zu keiner Gewichtsänderung im laufenden Flug.

Der Tracker verwendet das zurückgelesene Pilotengewicht in der W&B-Basis für Web und EFB.
Bei Standardflugzeugen bestätigt er anhand des Stationsnamens, dass Station 1 der
Pilotensitz ist. Bei der A2A Comanche ermittelt er den aktiven Charakter über
`L:Seat1Character` und schreibt dessen `L:Character<ID>Weight`. Die Änderung setzt
ein stehendes Flugzeug am Boden voraus. Der Tracker bestätigt Gewicht und Änderung
des Gesamtgewichts anhand wiederholter Sim-Abfragen. Die Missionszuladung wird
auf Basis der tatsächlich beobachteten Werte berechnet.

Der Windows-Livetest in der Comanche bestätigte die Änderung von 173 auf 178 lb
auf Station 1 und ein um 5 lb höheres Gesamtgewicht in Accu-Sim und MSFS. Der
Ausgangswert wurde danach wiederhergestellt. Ein Feldtest mit der integrierten
Tracker-Version und einem MSFS-Standardflugzeug steht aus. Web und Tracker-EXE
werden gemeinsam im nächsten freigegebenen Alpha-Release ausgeliefert. Das
SDK-Community-Paket kann die aktualisierten Tracker-Web-Assets weiter laden.

## 10.12.2026 – Kettensymbol zwischen Satellit und Radar

Im EFB-Karten-Layermenü verschoben negative Ränder im Host-CSS das bereits
per `transform` zentrierte Kettensymbol um weitere 11 CSS-Pixel nach links
und nach oben. Der Host setzt die Ränder auf null. Für den Flex-Fallback
ohne Grid liegt der Anker bei einem Viertel der Reihenbreite.

Chromium misst in beiden Layouts bei drei Reihenbreiten und zwei
UI-Skalierungen jeweils null Versatz. Die Korrektur ist für den nächsten
freigegebenen Tracker-Build in der Release-Queue vorgemerkt. Im Simulator
noch prüfen, ob das Symbol bei offener und geschlossener Kette mittig sitzt.

## Offen: Reiseflughöhe je Flugzeuggattung im EFB (Roadmap, 10.12.2026)

**Stand Web (v2663):** TAS, GPH und Reiseflughöhe haben je Gattung des aktiven
Presets einen eigenen Bereich (`AIRCRAFT_CLASS_PERF_RANGES` in `app.js`).
Anlass: Ein Tester wollte einen Learjet fliegen, die Grenze lag pauschal bei
300 kt und 13 500 ft.

| Gattung | TAS kt | GPH | ALT ft |
|---|---|---|---|
| SEP | 60–240 | 2–30 | 1500–18000 |
| MEP | 90–300 | 8–60 | 1500–25000 |
| SET | 100–340 | 15–100 | 1500–31000 |
| MET | 120–380 | 25–160 | 1500–35000 |
| Jet | 200–520 | 40–400 | 1500–45000 |
| Heli | 40–180 | 4–150 | 1500–15000 |
| Sonstige | 40–520 | 0–400 | 1500–45000 |

Die Web-Höhe ist kein Preset-Wert: Beim Presetwechsel wird sie in den Bereich der
neuen Gattung geholt. Im Höhenprofil begrenzt `vpClampGlobalAlt` in `profile.js`
auf `altSlider.min/max`; ohne Schieber gilt weiter 1500–13500.

**Offen im Tracker/EFB (eigener Tracker-Release nötig):** Das EFB klemmt die
Reiseflughöhe weiter fest auf 1500–13500 ft. Ein Jet mit FL410 aus der Web-App
wird im EFB-Profil also nicht übernommen oder auf 13 500 ft begrenzt.

1. `ga-tracker-client/tracker-efb-display-settings.js` `normalizeUi`:
   `profileAltitudeFt` wird verworfen, wenn er über 13 500 liegt. Obergrenze auf
   45 000 anheben (Gesamtbereich), sonst geht der Wert beim Speichern verloren.
2. `ga-tracker-client/tracker-efb-profile-bridge.js` `promptForAlt`: feste
   Grenzen 1500/13500 durch den Bereich der Gattung ersetzen.
3. Das EFB lädt `app.js` nicht und kennt die Tabelle daher nicht. Dazu sollte der
   Tracker den Bereich mitschicken statt die Tabelle zu kopieren: Die Gattung
   bzw. `altRange` des aktiven Presets aus dem Web-Profil übernehmen und dem EFB
   im Profil-/Anzeigepaket geben. Ohne Angabe gilt 1500–45000.
4. Das gespiegelte `efb-web-assets/profile.js` übernimmt `vpClampGlobalAlt` beim
   nächsten Spiegeln. Es liest `altSlider`, den es im EFB nicht gibt. Deshalb muss
   die Funktion dort auf den Bereich aus Punkt 3 zugreifen.
5. Prüfen: Coherent-Anzeige fünfstelliger Höhen (41 000) im Profil und in der
   EFB-NAVCOM, Test `tracker-efb-display-settings` um 41 000 (gültig) und
   46 000 (verworfen) ergänzen.

TAS/GPH betreffen das EFB nicht, es hat keine Preset-UI.

**Umgesetzt für Tracker v700 (10.12.2026, Release offen):**
- Punkt 1: `normalizeUi` nimmt `profileAltitudeFt` bis 45 000 an; der Test prüft 41 000 (gültig) und 46 000 (verworfen).
- Punkt 3: Die Web-App schickt `profileAltMinFt`/`profileAltMaxFt` (vom Höhenschieber, also je Gattung) im
  Kartenprofil mit. Der Tracker reicht sie im Kartenpaket ans EFB weiter (`tracker-efb-map-snapshot-core.js`,
  `efb-app/map-shell-core.js`). Die Tabelle selbst wird nicht kopiert.
- Punkt 2 und 4: `profile.js` hat jetzt `vpProfileAltRange()`. Sie liest im Web den Schieber und im EFB
  `window.gaProfileAltRange`; ohne Angabe gilt 1500–45 000. `vpClampGlobalAlt` und `promptForAlt` in der
  Profil-Brücke nutzen sie.
- Wechselt der Bereich (anderes Preset in der Web-App), holt das EFB die Reiseflughöhe hinein, wie das Web.
  Das gilt auch für den gespeicherten Startwert bei neuer Route.
- Punkt 5: Das Höhenfeld (`.vp-ctrl-val`) hat keine feste Breite, fünf Stellen passen. Im Sim ist das noch
  ungeprüft, die EFB-NAVCOM ebenfalls.

## Kartensuche und Was-ist-hier-Panel im EFB (25.11.2026) – Tracker v664 Alpha (26.11.2026)

Die Lupe aus dem Web-Kartentisch (Web v2545) und „Was ist hier?“ als festes Panel
(Web v2546) laufen auch im EFB. `map-search.js` wird wie die übrigen Kartentisch-
Module kompiliert gespiegelt; weil das EFB weder `app.js` noch `map.js` lädt, stellt
`tracker-efb-profile-bridge.js` die Datenquellen bereit: `gaMapSearchAirports`
(Suche in `airports.json` über `loadGlobalAirports`, ICAO/IATA/Name/Ort, Favoriten
zuerst), `gaMapSearchLoadNavaids` (gebündeltes `data/openaip-navaids.json` unter
`/efb/v1/assets/openaip-navaids.json`) und `GA_MAP_SEARCH_OFM_URL`. OpenAIP-Plätze
ohne ICAO findet das EFB nicht, weil `airports.json` sie nicht enthält.

`map-context-popup.js` nutzt im EFB denselben Panelpfad wie das Web. Da der Body
skaliert ist, rechnet `applyMapContextSheetFrame` den Rahmen in logischen Pixeln
(Body-Rechteck / Skalierung, `padding-top` des Kartentischs für den Simulator-
Streifen) und folgt `ga-efb-layout-change`. Das Panel nimmt im EFB die verfügbare
Höhe (`--ga-efb-context-height`), die Detailspalte scrollt. Host-CSS ersetzt
`inset`, Grid, `min()` und `clip-path` durch Coherent-taugliche Regeln; Panel und
Pfeil erhalten eine eigene Ebene (`translateZ(0)`), ohne Schatten und Animation.
Scrim, Panel und Suche reagieren zusätzlich auf mousedown/touchstart, weil
Coherent keine Pointer-Events kennt. Coherent-/VR-Abnahme steht aus.
Seit 26.12.2026 liegt das offene Suchfeld im EFB direkt auf dem Kartentisch, nicht im Kopf:
Der Kopf scrollt in Toolbar, Popout und bei Skalierung selbst und schnitt das Feld ab.

## DWD-Wetter: zuverlässiger Auslöser, längere Reserve, Stundenwahl nach Bestand (25.11.2026)

Review: Der GitHub-Zeitplan `22 * * * *` lief am 24./25.11.2026 nur viermal in 36 Stunden; der
veröffentlichte Stand blieb auf Lauf 06Z mit Ende +7,6 h, die Zeitleiste bot aber +12 h an. Der
Export brauchte 547–791 s bei `timeout-minutes: 15`.

- Cloudflare-Cron-Worker `ga-dwd-dispatch` (`tools/dwd-dispatch-worker/`, Minute 7 jeder Stunde)
  startet den Workflow per `workflow_dispatch`; der GitHub-Zeitplan bleibt Rückfall. Braucht das
  Worker-Secret `GITHUB_TOKEN` (fein granular, nur dieses Repo, „Actions: Read and write“), gesetzt mit
  `npx wrangler secret put GITHUB_TOKEN --config tools/dwd-dispatch-worker/wrangler.toml`.
- Export bis +30 h (`HOURS_AHEAD`). Ein neuer Lauf kodiert nur das UI-Fenster bis +13 h neu; Reservestunden
  behalten ihren veröffentlichten Lauf (Übernahme von Cloudflare) und neue Reservestunden nehmen den
  neuesten Lauf, der sie erreicht (03/09/15/21Z reichen nur +30 h). Neu exportiert wird bei neuem Lauf
  oder wenn die Reserve unter +24 h fällt. Workflow: Timeout 40 min, Sparse-Checkout `tools`.
- Stundenwahl: Höhenband und Seitenmenü/Tafeln/Punktwetter bieten bei DWD nur veröffentlichte Stunden
  (Manifest, im EFB über die Tracker-Antwort), sonst −3..+12 h. Tooltips nennen „Datenbasis: Deutscher
  Wetterdienst, eigene Verarbeitung“.

## Performance von Routenprofil und Vektorkarte – Tracker v657 / Desktop 1.6.43 Alpha (23.11.2026)

Auf Touchscreens wird das Ziehen der Höhenlinie und ihrer Höhenpunkte nach
500 ms Halten freigegeben. Eine Einblendung kennzeichnet den aktiven
Bearbeitungsmodus bis zum Loslassen. Eine vorher begonnene Wischbewegung
scrollt im gezoomten Routenprofil. Mausziehen und die Zwei-Finger-Geste
verwenden ihre bisherigen Eingabepfade.

Die gemeinsame Profilquelle zeichnet die Wolkenbasis im statischen Hintergrund.
Die höhere Profil-Zeichenrate und der animierte Wetter-Layer werden nur bei
animierbarem Regen, Schnee oder Gewitter aktiv. Der Abgleich der Simulator-FPS
im Alpha-Feldtest ergab bei sichtbaren Wolken etwa 25 FPS im Wetterstil
Classic und etwa 60 FPS in Abstrakt. Tracker v658 Alpha deaktiviert den
weichen Canvas-Schatten pro Wolkenelement in Classic im EFB. Wolkenbasis und
Classic-Geometrie bleiben erhalten. Ob der Schattenpfad den Unterschied
erklärt, wurde mit EFB-Assetrevision 65801 im Simulator bestätigt. Classic
lief im Folgeversuch wieder flüssig.

Lokaler Prototyp „Wetterstil: Kontur (Test)“ für Web und EFB. Vier
Bedeckungsstufen werden als gefüllte Canvas-Pfade aus den vorhandenen
Druckprofilen gezeichnet. Bei METAR stammen die Näherungsflächen aus den
vorhandenen Wolkenschichten mit geschätzten Obergrenzen. Die Darstellung
nutzt das bestehende statische Profil. Mit Profilquelle Open-Meteo lädt dieser
Stil zehn Druckstufen inklusive Temperatur im gleichen Forecast-Abruf pro
Routenpunkt. Isothermen mit grüner 0-°C-Linie und Windfiedern sind separat
über die Profil-Schaltflächen schaltbar. Daten mit fehlenden Temperaturwerten
erzeugen keine Isothermen an diesen Stellen. Der Wetterstil-Tooltip zeigt den
Modelltermin und markiert beim Cooldown wiederverwendete Profile.
Im lokalen Web-Kandidaten ergänzt „Leichte Bewölkung ab 10 %“ optional
eine schwache Konturstufe für vorhandene DWD- und Open-Meteo-Modellwerte.
Die Stufe ist standardmäßig aus und löst keinen eigenen Datenabruf aus.

Kontur-Profile nutzen einen eigenen Schlüssel im lokalen Open-Meteo-Cache.
Sie bleiben 30 Minuten frisch und können bei einem laufenden 429-Cooldown
bis zu zwei Stunden nach Abruf erneut genutzt werden. Der vorhandene
15-Minuten-Cooldown und die Sperre bei erkanntem Tageslimit gelten weiter.

„DWD ICON-EU“ steht im lokalen Web-Kandidaten separat als Quelle für
Höhenband und Kartenwetter zur Verfügung. Der Adapter
`tools/dwd-icon-eu-service.py` liest das native ICON-EU-Gitter aus
`/weather/nwp/v1/m/icon-eu/`. Er liefert entlang der Route 13 Druckstufen
und für das Kartenraster Wolkenbedeckung je Schicht sowie 10-m-Wind.
Das neue DWD-Verzeichnis stellt kein Sichtweitenfeld bereit. Im
DWD-Punktwetter bleibt die Sichtweite deshalb leer. Laufzeit und
Gültigkeit erscheinen in den Tooltips. Der VFR-Index verwendet
Open-Meteo und MOSMIX. Der lokale ICON-EU-Versuch für den VFR-Index wurde
wegen der angekündigten Einstellung des öffentlichen ICON-Sichtfelds
zurückgenommen.

Im lokalen Web-Höhenband lassen sich „Wetter-Zeitleiste“ und
„Signifikantes Wetter“ separat einblenden. Für eine geplante Route zeigen
Open-Meteo und ICON-EU die tatsächlich geladene Uhrzeit in UTC. Die
Zeitleiste lässt sich über das Wettersymbol in der ersten Zeile der
Profilsteuerung aufklappen. Auf schmalen Ansichten steht sie in einer
zweiten Zeile. „SIG“ schaltet die Wettermarker direkt
um und übernimmt den An-/Aus-Zustand aus dem Profilmenü.
Die Zeitleiste des Routen-Höhenbands ruft feste UTC-Stunden im Bereich
von −3 bis +12 Stunden ab. „Live“ stellt auf die automatische Wahl des
Modelltermins zurück. Satellit und Radar zeigen die jeweils jüngste
verfügbare Aufnahme. Die Höhenband-Zeitleiste ändert ihre Zeiten nicht.
Die statischen Wettermarker verwenden Open-Meteo `weather_code` oder
ICON-EU `WW` mit WMO-Wetterzeichen aus OGC WorldWeatherSymbols
(CC BY 4.0, siehe `vendor/wmo-weather/LICENSE.md`). Ein Tooltip zeigt
die Bedeutung beim Überfahren mit der Maus oder per Antippen.
Die Höhenvereisung und Turbulenz in der FlugWetter-App
stammen aus separaten WAWFOR-Daten. Das Punktprofil „Was ist hier?“
verwendet in der lokalen Webapp die Wetterquelle des Höhenbands. Bei
METAR zeigt es die Beobachtung der nächstgelegenen Meldestation.

Für die lokalen Web-Starter `start-local.command` und
`start-network.command` die Umgebung einmalig mit
`python3 -m venv .venv-dwd` und
`.venv-dwd/bin/python -m pip install eccodes numpy` einrichten.
Die Starter liefern dann Webapp und `GET /api/dwd-icon-eu` auf demselben
Port aus. Der Server setzt `window.GA_DWD_WEATHER_URL` vor dem Laden von
`profile.js`. Ohne die Abhängigkeiten läuft der Webserver mit den
bisherigen Quellen. Die Route und die Karte
fragen Koordinaten gesammelt ab. Nur der Adapter lädt per Lauf, Termin und
Feld vom DWD. Auf Platte bleiben bis zu vier zuletzt benutzte Termine.
Ein Hintergrundlauf räumt unbenutzte Termine nach 20 Minuten sowie
Termine außerhalb des Rückblicks auf. Fehlgeschlagene Vordergrundabrufe
lösen für den Adapter eine Pause von 60 Sekunden aus.

Bei sichtbarer DWD-Zeitleiste werden die Nachbarstunden nach einer kurzen
Pause einzeln vorgeladen. Der Adapter lädt dafür je ein Feld gleichzeitig
und stellt das Vorladen zurück, sobald ein Vordergrundabruf läuft. Der
Browser hält höchstens vier Stunden derselben Route für jeweils zehn
Minuten im RAM. Beim Schließen der Zeitleiste oder Karte, beim Verbergen
des Tabs oder beim Quellenwechsel wird dieser Cache geleert.

Der Tracker v659 Alpha mit EFB-Assetrevision 65901 verwendet die
Tracker-HTTP-Brücke. Für DWD ICON-EU muss `tools/dwd-icon-eu-service.py`
mit `eccodes` und `numpy` auf demselben Rechner laufen. Mit
`--bind 127.0.0.1 --port 54582` ist der Dienst für den Tracker erreichbar.
Die Quellenauswahl prüft die Verfügbarkeit beim Laden. Open-Meteo und
METAR stehen auch ohne den Dienst bereit. Das EFB lädt gewählte
Profilstunden bei Bedarf.

Tracker v660 Alpha (EFB-Assetrevision 66001) verwendet den statischen
Cloudflare-DWD-Pfad. Karte, Höhenband und Punktwetter erhalten über die bestehende
XHR-Brücke nur die gewünschten Wetterpunkte. Der Tracker verwendet den
Decoder der Webapp mit nativer Gzip-Dekompression, ohne lokalen
Python-Dienst. Der Tracker hält bis zu zwölf dekodierte Wetterkacheln
mit zehn Minuten Gültigkeit und räumt abgelaufene Kacheln minütlich aus. Der Cache
liegt ausschließlich im RAM. Ein Modelllaufwechsel löst bei einer
fehlenden Kachel einen erneuten Abruf des Wetterindex aus.

Die Alpha-Webapp auf GitHub Pages bietet DWD als reguläre Wetterquelle an.
Ohne gespeicherte Wetterquelle verwendet sie DWD auf Karte und Höhenband
und ohne gespeicherten Wetterstil die Konturwolken. Außerhalb der
DWD-Abdeckung oder bei einem Ausfall nutzt die automatische Voreinstellung
Open-Meteo. Manuell gewählte Quellen und Wetterstile bleiben gespeichert.
Lokal lässt sich der statische Datenpfad über `?dwdAlpha=1` testen. Mit
`?dwdAlpha=0` lässt er sich auf Alpha Pages für eine Sitzung ausblenden.
Karte, Routenprofil und Punktwetter lesen denselben Datenstand aus den
kostenlosen Cloudflare Static Assets von `ga-dwd-alpha`. Der Browser lädt
höchstens sechs Kacheln eines Abrufs gleichzeitig und hält bis zu 24
dekodierte Kacheln für zehn Minuten. Beim Verbergen des Tabs wird dieser
Cache geleert. Wetterindex und Wetterkacheln umgehen den Service-Worker-
Cache der Webapp. Bei einer 404 lädt der Browser den Wetterindex über eine
neue URL und versucht den Abruf einmal mit dem dort gemeldeten Modelllauf.
Das Kartenprodukt enthält nur Cloud-Layer und Bodenwind.
Das Profilprodukt enthält zusätzlich alle 13 Modellschichten und die
Punktwetterfelder. Die erste Abdeckung reicht von 45° bis 57° N und 3° bis
18° E bei 0,125° Rasterweite. Die Webapp zeigt −3 bis +12 Stunden. Der
Export reicht bis +16 Stunden und hält so vier Stunden Reserve bereit.
Bei sichtbarer Zeitleiste lädt die App die vorherige und nächste Stunde
der aktiven Route nach einer kurzen Pause vor. Die Oberfläche zeigt den
tatsächlich geladenen UTC-Termin.

`tools/export-dwd-weather-assets.py` exportiert den rollierenden Zeitraum.
Der GitHub-Workflow `DWD weather assets (Alpha)` prüft stündlich, ob ein
neuer Modelllauf verfügbar ist oder die Reserve knapp wird. Bestehende
Kacheln desselben Modelllaufs und Gültigkeitstermins werden von Cloudflare
übernommen. Ohne Änderung endet der Check ohne Veröffentlichung. Bei
einem verspäteten DWD-Lauf gilt die vorhandene Ausgabe weiter, solange sie
das UI-Zeitfenster abdeckt. Ein manueller Lauf mit `force_export` erzeugt
einen vollständigen Export für Messungen oder Wiederherstellung.
Für regelmäßige Auslieferung braucht das Alpha-Repository das Secret
`GA_DWD_CLOUDFLARE_API_TOKEN` und die Variable
`GA_DWD_CLOUDFLARE_ACCOUNT_ID`. `GA_DWD_STATIC_PUBLISH=true` aktiviert
den stündlichen Check mit Cloudflare-Deployment bei Änderungen. Der lokale
Wrangler-Login eignet sich für manuelle Veröffentlichungen. Aus einem
fehlerhaften Export entsteht kein Deployment. Das EFB greift über seine
Tracker-Brücke auf die Wetterdaten zu.

Im Layer-Menü schalten vier Symbole Satellit, Radar, VFR-Index und
Modellwolken mit Windbarben. Satellitenbilder kommen im EFB vom Tracker
als PNG derselben Origin. Wolkenmaske und IR stehen zur Wahl. Der
VFR-Index zeigt das interne Kachelmodell ab Zoomstufe 8. Das Höhenband
bietet die stundenweise Auswahl und statische WMO-Symbole. Das DWD-
Punktwetter zeigt vorhandene modellierte Wettererscheinungen mit denselben
WMO-Symbolen wie im Höhenband. Die niedrigste Wolkenbasis erscheint in
ft MSL und, bei bekannter Geländehöhe, in ft AGL. Der DWD-Ceiling-Wert
dient bei fehlender Profilbasis als Ersatz mit erklärendem Tooltip.
Leere Angaben und ihre Überschriften entfallen. Der Favoritenstern im
Seitenmenü ist ein eingebettetes SVG. Die tatsächliche Darstellung und
die Bildrate in Coherent GT sind im Simulator zu prüfen.

Beim Wechsel von „VFR Vektor (OSM)“ auf eine andere Basiskarte meldet der
Kartentisch die Layer-Auswahl über seine authentifizierte Cockpit-Sitzung.
Sobald alle aktiven Cockpit-Sitzungen eine andere Basiskarte gemeldet haben,
schließt der Desktop-Renderer das Offscreen-Fenster nach dem letzten
Renderauftrag mit einer kurzen Verzögerung. Die normale Leerlaufzeit beträgt
weiter zehn Minuten. Der Kartenwechsel benötigt Tracker v657 und Desktop
1.6.43. Der Host mit Assetrevision 65701 läuft über das vorhandene
Community-Paket. Die Web-Version ist v2508.

Tracker v664 Alpha (26.11.2026, Assetrevision 66401): Der EFB-Host baut Flugplatz-
und Funkfeuer-Symbole beim Verschieben nicht mehr komplett neu. Was im Bild bleibt,
wird behalten, nur Hinzukommendes wird gebaut und Herausfallendes entfernt. Neue
Daten oder eine Stiländerung bauen weiter alles neu. Bei Kartenbewegung
(`window.gaMapMotionActive`) zeichnet das Höhenprofil höchstens 4-mal pro Sekunde
und nutzt die letzte Streifenmessung bis zu 1 s weiter. Nach der Bewegung folgt ein
volles Bild. `airports.json` wird zuerst über die Rohposition auf den
Abdeckungsbereich vorgefiltert.

## EFB-Vektorkarte „VFR Vektor (OSM)“ über die Desktop-App – Alpha-Rollout Tracker v656 / Desktop 1.6.42 (22.11.2026)

Hintergrund: Coherent GT hat kein WebGL (Chrome-49-Basis); der Canvas-Vektorrenderer aus
v553 (OpenLayers 6) fror ein und führte zum CTD (v554 zurückgenommen). Neuer Weg wie bei
FSPM: gerendert wird außerhalb des Sims. Die Desktop-App (Electron, WebGL) zeichnet den
Web-Stil `data/map-styles/vfr-vector.json` mit derselben MapLibre-Version in einem
Offscreen-Fenster (`desktop/lib/vector-tile-renderer.js`, Seite `desktop/lib/vector-render/`)
und liefert 256-px-JPEG-Kacheln (4×4-Blöcke mit 256 px Rand gegen abgeschnittene Beschriftung)
über einen Loopback-Server mit Zufallstoken. Der Tracker bekommt Port/Token per Umgebung
(`VFR_MULTITOOL_MAP_RENDER_PORT/_TOKEN`) und bedient sie als Kachelquelle `vfr-vector`
über den bestehenden Proxy samt Plattenspeicher. Das EFB sieht nur Rasterkacheln; der Eintrag
„VFR Vektor (OSM, über Desktop-App)“ erscheint nur, wenn `GET /api/v1/map-render/status`
`vfrVector: true` meldet (Tracker von der Desktop-App gestartet). Eigene VFR-Farbeinstellungen
der Web-App werden nicht übernommen; stattdessen hat das EFB einen eigenen Abschnitt
„VFR Vektor: Farben“ (Palette-Farbfelder statt Farbwähler, −/+ für Deckkraft/Relief/Schrift),
lokal in den EFB-Einstellungen (`vectorStyle`) gespeichert und als `?s=` an der Kachel-URL mit eigenem
Tracker-Cache-Ordner je Farbsatz. Details: [Tracker-v656-Release.md](Tracker-v656-Release.md),
[Tracker-Desktop-1.6.42-Release.md](Tracker-Desktop-1.6.42-Release.md). Offen: Windows-GPU/Offscreen,
Ladezeit und RAM im Feld.

## Media-Player-Zoom je Ansicht – Alpha-Rollout Tracker v592 / Web v2212 (26.10.2026)

Zoom des Media Players je Instanz (Oberfläche physical/popout/toolbar/unknown plus 2D/VR) und
Skin in `efbDisplay.ui.mediaScales` der Tracker-Config; keine geräte- oder ansichtsübergreifende
Synchronisierung. Skins melden Layoutspeicherungen über optionales `onLayoutSave`; nur echte
Zoomänderungen werden gesendet. Position bleibt lokal. Host-Assetrevision 59201. Community-Paket
und Desktop-Installer unverändert, nur Alpha-Runtime, Stable unverändert.
Details: [Tracker-v592-Release.md](Tracker-v592-Release.md). Reale MSFS-Abnahme bleibt offen.

## NAVCOM-Modus und Media Player neustartfest – Alpha-Rollout Tracker v591 / Web v2208 (24.10.2026)

Tester: NAVCOM-Wahl und Mediensteuerung gingen im EFB bei jedem Neustart verloren. Ursache
NAVCOM: unbedingter `AbortController` im NAVCOM-Client; Coherent hat ihn teils nicht, jede
Anfrage scheiterte still, der Tracker erhielt die Wahl nie. Jetzt nur bei Verfügbarkeit, mit
eigener Zeitgrenze. Media Player lag nur im Webansicht-Speicher; `mediaEnabled`/`mediaSkin`
jetzt in `efbDisplay.ui` der Tracker-Config, Weg wie Kartenfenster/Uhr-Skin. Host-Assetrevision
59101. Community-Paket und Desktop-Installer unverändert, nur Alpha-Runtime, Stable unverändert.
Details: [Tracker-v591-Release.md](Tracker-v591-Release.md). Reale MSFS-Abnahme bleibt offen.

## Win95-Korrekturen – Alpha-Rollout Tracker v570 / Web v2163 (19.10.2026)

Nutzer autorisiert den Rollout des geprüften Win95-Kandidaten. Tracker v570,
Host-Assetrevision 57001, Web-Cache v2163. Klassisches Einstellungsfenster statt
Lederrolle bei Win95; lesbare Anzeige-/Audiomenüs, unabhängige Player-/Uhr-Skins,
Unicode-Fallbacks und echte zusätzliche Pixelzeichen. Bestehendes EFB-/Toolbar-
Community-Paket und Desktop-Installer unverändert. Nur Alpha-Runtime umstellen,
Stable unverändert. Sechs Win95-Browserfälle, Player- und EFB-Fallbackregressionen
bestanden; echte MSFS-/Coherent-Abnahme bleibt offen.

## Win95-Menüs und unabhängige Skins – lokaler Kandidat (19.10.2026)

Basis origin/main 40f7444da (Tracker v569). Globale Formularregeln der Presets
überschrieben Media-Buttons, Launcher, Lautstärke und Stoppuhr-Krone; Win95-
Menüs hatten teilweise schwarze Texte auf dunklen Flächen. Neue explizite
Klasse ga-skin-control grenzt selbst gestaltete Instrument-/Mediencontrols
von generischen Formularregeln ab, auch für dynamische Watch-/iPod-Menüzeilen.
Rootquellen, gepinnte Medienquellen und kompilierte EFB-Assets sind synchron.

Anzeige/Audio erhalten eine deckende Win95-Palette. Die EFB-Hostregel für ein
zwangsweise dunkles Anzeige-Menü nimmt Win95 aus; aktive Skin-/Uhr-Optionen
sind blau hinterlegt. Die Leder-Einstellungsrolle gilt nur außerhalb Win95:
Win95 behält die vorhandene Fensterlogik, Titelzeile, Minimize/Close und den
Scrollbereich, ergänzt um klassische Checkboxen und zugängliche Preset-Editoren.
Web-Symbol-Fallbacks ergänzt; EFB behält seine lokalen Fonts/SVG-Glyphen.
Pixeldisplay unterstützt nun ä/ö/ü, Großumlaute, ß und ·; NFC-/NFD-Umlaute
werden gleich gezeichnet, weitere Akzente nutzen den bisherigen Fallback.

Prüfung: tools/win95-ui-selftest.mjs mit realem DOM/Styles, App-Fensterfunktionen
und tatsächlichen EFB-/Toolbar-Assets. Sechs Fälle Web/EFB/Toolbar × 440/1000 px:
Fenster öffnen/minimieren/schließen und scrollen, Menüpalette, Skin-Stilvergleich,
Launcher, gemeinsame Stoppuhr sowie Bitmapvergleich der Sonderzeichen.
Screenshots analysis/win95-ui-2026-10-19/. Bestehende iPod-, Winamp-, Watch- und
vier EFB-Capability-Regressionen bestanden; 35 Node-Tests und Asset-Sync grün.
Browserprüfungen, keine echte Coherent-/MSFS-Abnahme. Noch kein Build/Release.

## Watch-Uhr – Alpha-Rollout Tracker v569 / Web v2162 (19.10.2026)

Nutzer beauftragt die Veröffentlichung des geprüften lokalen Watch-Standes.
Tracker v569 liefert Host-Assetrevision 56901; die Webapp Cache v2162 (Aktivierungs-Push).
Uhransicht, Skin-Registry, gemeinsame Zeitmessung, Sekunden-Krone und Longpress-
Schließen werden gemeinsam ausgeliefert. Das bestehende EFB-/Toolbar-Community-
Paket lädt die neuen Oberflächen aus dem Tracker; kein neuer SDK-Paketbau nötig.
Desktop-Installer bleibt unverändert; Alpha-Runtime-Kanal wird nach geprüftem
EXE-Release aktualisiert. Stable bleibt unverändert. Browser-Fallbackprüfungen
bestanden; echte Coherent-/MSFS-/VR-Feldabnahme steht weiterhin aus.

## Watch EFB-/Toolbar-Prüfung – lokaler Kandidat (19.10.2026)

Watch-Uhr, Uhrauswahl, gemeinsame Stoppuhr/Timer, Sekunden-Krone und 700-ms-
Zurück-Halten sind auch in den kompilierten EFB-Assets und im Paketmanifest
enthalten. SVG-Zifferblatt benötigt kein Canvas-Pixel-Readback. Watch-Buttons
schirmen ihre Farben, Rahmen und Schrift gegen globale Designregeln ab;
die visuelle Prüfung fand zuvor Win95-Buttons innerhalb des Watch-Skins.

`tools/watch-efb-coherent-selftest.mjs` prüft die tatsächlichen lokalen EFB- und
Toolbar-Seiten mit privater Medienbridge und simuliertem Windows-Player:
440/1000 px, 100/150 % Skalierung, vier Design-Presets; CSS ohne Grid, Gap,
inset und color-mix; Pointer-Capture und Canvas-getImageData werfen absichtlich.
Legacy-Maus/Touch für Drag und Krone, Quellen, Transport, große Zoomflächen,
Wetter/SR/SS, gemeinsame Zeitmessung, mindestens acht verschiedene Zehntelwerte
pro 1050 ms, Vollbild-Timer ohne Komplikationen sowie Longpress-Schließen auf
allen Zurückwegen. Keine Relay-/WebSocket-Verbindung im Test. Screenshots unter
`analysis/watch-efb-2026-10-19/`; weitere Uhrauswahl- und Medienregressionen separat.

Dies sind gezielte Browser-Fallbacktests, keine echte Coherent-GT-Emulation.
MSFS/Coherent-GT-Debugger und VR stehen hier nicht zur Verfügung; Darstellung,
GPU-Paint und Eingaben im realen Simulator bleiben als Feldabnahme offen.
Kein EXE-Build oder Release mit dieser lokalen Prüfung.

## Uhrenauswahl / Skin-Registry – lokaler Kandidat (19.10.2026)

Anzeige → Zeit enthält „Uhr“ mit Stoppuhr und A Watch. Der bestehende Stoppuhr-
Werkzeugbutton öffnet/toggelt den gewählten Skin; A Watch landet direkt auf dem
Zifferblatt. Auswahl unabhängig von Musik-Skin und aktivierter Mediensteuerung.
Ein temporärer Einstieg im vorhandenen Mediencontroller nutzt dieselbe Watch,
keinen zweiten Player; nach Schließen gelten wieder die vorherigen Medienprefs.
Die reine Uhransicht führt keine Medien-Watch-/Snapshot-Abfragen aus. Wechsel
zur Musik nutzt den bestehenden Transport, zurück bleibt derselbe Controller.

clock-skins.js registriert Präsentationsprovider mit label/open/close/isOpen.
Weitere Uhren werden über GAClockSkins.register ergänzt; Zeitmessung bleibt
GAUtilityTime. Anzeigeauswahl lokal gespeichert; EFB/Toolbar teilen clockSkin
zusätzlich über den bestehenden, validierten DisplaySettings-Vertrag. Der
Coherent-Host zeigt native Auswahlbuttons statt eines Select-Popups. Bei neuen
trackerpersistierten Skins auch die DisplaySettings-Whitelist ergänzen.

Browserprüfungen decken echten Werkzeugbutton, klassische Uhr, A Watch, Musik-
Übergang, einen Watch-Controller, unveränderte Musikprefs, Neuladen, gemeinsamen
Timer und Provider-Erweiterung ab. EFB/Toolbar lokal geprüft; kein Build/Release.

## Watch-Zurück-Halten und flüssige Stoppuhr – lokal (19.10.2026)

Alle Watch-Zurückwege (Musik, Quellen-/Größenmenü, Uhr und Zeitmessung) schließen
bei 700 ms Halten das Gerät. Bewegung >10 Bildschirmpixel, Loslassen, Abbruch,
Blur und Destroy bereinigen den Hold. Capture-Suppression verhindert nach
Longpress den folgenden Navigationsklick; native Maus/Touch plus Pointerpfad.
Die Zeitmessung läuft beim Schließen weiter.

Die reine Zeitanzeige liest GAUtilityTime im requestAnimationFrame-Takt und
schreibt nur bei geänderter Zehntelsekunde. Wetter, Menü und Medien bleiben im
vorhandenen langsameren Takt; keine zusätzlichen Medien-/Relay-Anfragen.
Animationsloop nur bei sichtbarer aktiver Zeitmessung, Pause/Schließen/Tab-
Ausblenden und Destroy beenden ihn. Uhr-Zeitbasis bleibt unverändert.

## Watch-Uhransicht – lokaler Kandidat (19.10.2026)

Musik-Zurückpfeil öffnet ein analoges SVG-Zifferblatt. Temperatur oben rechts
und QNH unten links stehen gerade; hPa steht unter dem QNH-Wert. Ursprüngliche
Gehäusehöhe 350 Pixel für Uhr und Musik bleibt erhalten.
24-Stunden-Außenring:
Rot SR–SS, Blau SS–SR, lokale Zeiten zur Flugposition und zum gewählten
Simulator-/Gerätedatum; Polartag/-nacht ausdrücklich statt erfundener Zeiten.
SunCalc v1.9.0 lokal mit BSD-Lizenz eingebunden (vendor/suncalc), kein Netzabruf
für astronomische Daten. Ohne gültige Flugposition neutraler Ring / Striche.
Regionale Uhr basiert weiter auf GADisplayClock, Fallback lokale Gerätezeit.

QNH (Modell-Meeresspiegeldruck) und Bodentemperatur aus bestehendem
vpFetchOpenMeteoPoint mit dessen Cache/Cooldown/Deduplizierung. Watch-Abruf
frühestens nach 60 Sekunden, regulär nach fünf Minuten; alte/entfernte Werte
werden ausgeblendet. Kein eigenes Wetter-/Relay-Protokoll.

GAUtilityTime ist eine schmale Fassade der vorhandenen dedizierten Stoppuhr:
Watch und Werkzeug lesen dieselben Werte und bedienen dieselben Start/Pause/
Reset-/Daueraktionen, einschließlich des vorhandenen Timeralarms. Keine zweite
Zeitmessung oder abweichende Simulatorgeschwindigkeitslogik. Host-spezifischer
Utility-Fork gezielt ergänzt, nicht durch die Webquelle ersetzt.

Stoppuhr/Timer ersetzen das gesamte Display ohne Zifferblatt-/Wetter-/Musik-
Komplikationen. Die Krone stellt bei pausiertem Timer die gemeinsame Dauer in
Sekunden ein (relativer Drag, acht logische Pixel je Sekunde; Tastatur ±1 s).
Während laufendem Timer gesperrt, bei Stoppuhr ohne Funktion; kein Medienbefehl.
Zur Uhr führt zurück zum Zifferblatt, von dort unten rechts zur Musik; Zeitmessung läuft weiter. Größenwahl und Schließen
bleiben auf der Uhr erreichbar. Shared Renderer, gepinnte Medienquellen und
Chrome-49-Assets lokal vorbereitet. Kein Build-/Versionsbump oder Rollout;
reale MSFS-/Coherent-Abnahme bleibt offen.

## Terrain-Avoid-Analyse: Canvas-Readback in Coherent (18.10.2026)

Testerlog v561–v564: DOM-9-Fehler im ausgelieferten `map-terrain-avoid.js:284`,
exakt `getImageData()` im Bild-onload. Coherent GT dokumentiert diesen Aufruf
als nicht unterstützt. Lokale Fehler-Injektion im unveränderten produktiven
Asset reproduziert dauerhaft offene In-Flight-Kacheln und fehlende Leaflet-
Abschlusscallbacks; der Fehler im asynchronen onload wird nicht abgefangen.
Kein Beleg für fehlende regionale Abdeckung und kein Beleg für einen dadurch
verursachten Medienausfall. Das Terrain-Avoid-Overlay nutzt Terrarium-PNGs;
Profile/Trackerwarnungen dekodieren getrennt mit pngjs im Tracker.

Empfohlener nächster Schritt: Einfärbung im Tracker, fertige lokale PNGs im EFB
anzeigen; Browser-Fehlerpfade sauber beenden und Darstellungsfehler sichtbar
machen. Farb-/Höhenvertrag erhalten, Cache/Parallelität begrenzen, Pixelmethoden
im EFB-Test sperren. Noch keine Runtimeänderung, Umsetzung oder Veröffentlichung.
Analyse/Reproduktion lokal: `analysis/terrain-coherent-2026-10-18/Findings.md`.
Offizielle Quelle: https://coherent-labs.com/Documentation/cpp-gt/db/d12/rendering_guide.html

## Terrain Avoid im EFB: Tracker färbt (16.12.2026, lokal)

Umsetzung des Vorschlags vom 18.10.2026 (Testerlog v717: weiterhin DOM 9 bei `getImageData`, 69 Meldungen).
- `ga-tracker-client/tracker-terrain-avoid-tiles.js` dekodiert die Terrarium-Kacheln mit pngjs und färbt sie nach dem Farbvertrag von `getTerrainAvoidRgbaBytes`. Über Zoom 13 wird die Quellkachel vergrößert. Kodiert wird mit pngjs (`pack()`, ohne Filter); zlib läuft im Thread-Pool.
- Cache: 64 dekodierte Quellen und 160 fertige Kacheln.
- Abruf: `/api/v1/terrain-avoid-tiles/{z}/{x}/{y}.png?alt=&warn=&safe=` (ganzzahlige ft). Das EFB rundet die Höhe auf 10 ft.
- `map-terrain-avoid.js`: Gibt es `window.gaTerrainAvoidColoredTileUrl` (nur EFB-Brücke), erzeugt die Ebene `<img>`-Kacheln und tauscht sie beim Höhenwechsel vorgeladen. Ohne die Funktion (Web) bleibt der Canvas-Weg unverändert.
- Messung lokal: erste Kachel 16 ms inklusive Dekodieren, danach etwa 5 ms je Neufärbung, Hauptloop-Verzögerung höchstens 4 ms.
- Offen: Abnahme im Sim (sichtbare Kacheln, Umfärben beim Steigen und Sinken, keine `window-error` mehr).

## Watch-Medienskin – Tracker v564 Alpha (18.10.2026)

Dritter, unabhängig vom Designpreset wählbarer Medienskin: kompaktes Metallgehäuse,
Quelle/Titel/Interpret, SVG-Transporttasten, Quellenliste und Größenwahl. Die Krone
regelt die Lautstärke relativ per vertikalem Maus-/Touch-Drag; der Ring zeigt den
Wert. Die Größenwahl bietet zwei große Minus-/Plus-Flächen und den Prozentwert;
der Zurück-Pfeil schließt das Untermenü. Alle Flächen außer Tasten, Krone und
Menü sind Dragflächen. Gleicher Medienclient/Transport für Webapp und lokales
EFB/Toolbar; Uhr und Animation erzeugen keine weiteren Relay-Statusabfragen.

Die Uhr nutzt die gewählte Geräte-/Simulatorzeitquelle, aber den regionalen
Offset aus gültigen Simulator-UTC-/Lokalzeitdaten auch bei allgemeiner UTC-Anzeige.
Ohne gültige Simulatorzeitdaten erscheint die lokale Gerätezeit; keine unabhängige
geografische Zeitzonenbestimmung. Bestehende allgemeine Uhren bleiben unverändert.

Shared Renderer, gepinnte EFB-Medienquellen, Chrome-49-Assets und Paket-Allowlist.
RGBA statt achtstelliger Hexfarben für Coherent; Legacy-Maus-/Touch-Pfade der
bestehenden Hostintegration inklusive werfendem Pointer-Capture geprüft.
Vier Browserfälle (EFB/Toolbar, 440/1000 Pixel, 100/150 Prozent) prüfen Drag,
relative Krone, große Zoomflächen, Quellen, Transportisolation und Gerätezeit.
Web-/EFB-Gesamtintegration und Uhr-/Assettests bestehen. Windows-x64-EXE gebaut;
Assetrevision 56401, Web-Cache v2150/v2151. Release veröffentlicht und öffentlicher
EXE-Download größen-/hashgleich bestätigt; Alpha aktiviert, Stable unverändert. Kein Community-Paket-/Desktop-Update nötig.
Release und Downloadprüfung siehe [Tracker-v564-Release](Tracker-v564-Release.md).
Reale MSFS-/Coherent-/VR-Abnahme bleibt erforderlich; Browser-Fallbacktests
ersetzen keinen Engine-Nachweis.

## EFB-Höhenband und kompakte Kontextbreite – v562 Kandidat (17.10.2026)

Feldtest v561 zeigt Lufträume in der Liste, aber ein leeres Höhenband. Vergleich
v558–v561: Höhen-/Bandberechnung unverändert; v561 stellt den EFB-Container von
Grid auf Flex um. Ein kausaler MSFS-Nachweis für genau diese Regression liegt
nicht vor. Bestehende inset-only Zeichenflächen und color-mix-Hintergründe sind
auf älteren Coherent-Hosts jedoch nicht ausreichend portabel.

EFB-Overrides setzen daher alle vier Kanten von Höhen-Skala, Stack, Himmel und
Atmosphäre ausdrücklich. Die Luftraumbänder verwenden aus der bestehenden
Luftraumfarbe abgeleitete RGBA-Werte, auch für Auswahl/Hover. Höhen, Datenfilter
und Luftraumklassifikation bleiben unverändert. Inhaltsbreite maximal 320 statt
440 logische Pixel, Höhenspalte inklusive Rahmen 72 Pixel. Eingebettete Wetter-
Widgets laufen in der schmaleren EFB-Ansicht untereinander.

Fotofall-Test mit FIS GND–FL100 und Delta FL75–FL100, 4 Breiten-/Skalierungsfällen
und deaktiviertem Grid/inset/color-mix bestanden. Geprüft sind nichtleere
Zeichenfläche, sichtbare Bandgeometrie/-farbe, Auswahl per echtem Klick sowie
kompakte Fenstermaße. Screenshot visuell geprüft; 28 Daten-/Assettests bestehen.
Assetrevision 56201, Web-Cache v2143. Windows-x64-Build und Popup-Browsertest
bestanden. Release v562 veröffentlicht und öffentlicher Download größen- und
SHA-256-gleich bestätigt; Alpha aktiviert, Stable unverändert. Reale MSFS-/VR-
Abnahme bleibt erforderlich.
Siehe [Tracker-v562-Release](Tracker-v562-Release.md) und
[EFB-Coherent-Testing](EFB-Coherent-Testing.md) für Testgrenzen.

## EFB-Fotofunde: Folgen, Tool-Drag und Popup-Kontrast/Layout – v561 (17.10.2026)

Folgen sitzt wieder mit 6 logischen Pixeln Randabstand rechts unten. Der
Tool-Button hat zusätzlich zum Pointer-Pfad dokumentweite Maus-/Touch-Dragpfade;
fehlendes oder werfendes Pointer-Capture verhindert keine Bewegung mehr.
Drag-Ende speichert die Position und unterdrückt den anschließenden Tool-Klick.

Der dunkle Flugplatz-Popup-Hintergrund bleibt erhalten. Grundtext, Frequenzwerte,
Ladehinweise und AIP-Links besitzen eine passende helle Palette, einschließlich
des eingebetteten Flugplatz-Widgets in „Was ist hier?“. Helle Wetterkarten
behalten ihren eigenen Text-/Hintergrundkontrast.

Das Kontextfenster verwendet im EFB explizite Pixelmaße und Flexspalten für
Höhenband und Details, unabhängig von CSS-Grid/min/max-Unterstützung. Maße
berücksichtigen Kartenbereich und logischen Viewport; Skalierung/Resize passen
offene Fenster erneut an. Karten-Panning rechnet Client- in Layoutpixel um.
Eine veraltete Timerreferenz im EFB-Schließpfad wurde entfernt.

36 betroffene Asset-/Popupdaten-/Font-Tests bestehen. Neuer Fotofall-Browsertest:
4 Kombinationen aus 838/440 Pixel Breite und 100/150 Prozent; deaktiviertes
Grid, werfendes Pointer-Capture, reine Maus-/Touch-Gesten, Eckposition und
Text-/Link-Kontrast >= 4,5:1. Kontext- und Flugplatz-Screenshots visuell geprüft.
Vorhandener Original-/Coherent-Popup-Browsertest mit Wetter, AIP, Rotation,
Highlights, Fehlern/Retry und Schließen besteht ebenfalls. EFB-Assetrevision
56101, Web-Cache v2141. Release v561 veröffentlicht, öffentlicher EXE-Download
größen- und SHA-256-gleich bestätigt, Alpha aktiviert; Stable unverändert.
Siehe [Tracker-v561-Release](Tracker-v561-Release.md). Reale MSFS-Abnahme offen.

## Handle-Vordergrund, Modern-Kontrast und Stiftposition – v560 (17.10.2026)

Feldtest v559: Kartencontrols bleiben sichtbar, der obere Menü-Handle wird
jedoch noch von der Karte beschnitten. Er liegt nun als eigener Knoten vor
dem Karten-Scrollbereich mit eigener Vordergrundebene, unabhängig von dessen
Clipping/Compositing. Browser-Hit-Tests prüfen obere und untere Handle-Hälfte.

Modern verwendet im EFB deckende dunkle Glass-/Card-/Drawer-Flächen; Telemetrie,
Zeichenmenü, Profil-/Audio-Menü und Leaflet-Popups erhalten feste Hintergründe.
Web-App und andere Themes behalten ihre bisherige Gestaltung.

Die Zeichenposition besitzt im EFB nur noch eine Begrenzung im tatsächlichen
Kartenbereich. Header/Profil werden nicht nochmals als Hindernisse abgezogen.
Öffnen/Scrollen der Werkzeugleiste verschiebt den Stift nicht; die Leiste klappt
zur verfügbaren Seite und scrollt dort. Die relative Buttonposition bleibt bei
Größen-/Skalierungswechseln erhalten; gespeicherte Dragpositionen enthalten
zusätzlich die zugehörigen Kartenmaße. Alte Positionswerte bleiben lesbar.
Die separate Floating-Layout-Begrenzung entfällt.

39 betroffene Quell-/Asset-/Skalierungsprüfungen bestehen. Erweiterte
Browserprüfung deckt echte Drags bei 100/150/300 Prozent auf physischem EFB,
Popout und Toolbar sowie Neustart, Handle-Hitflächen und Modern-Flächen ab.
Assetrevision 56001, Web-Cache v2139. Release v560 veröffentlicht und öffentlicher
Download mit exakter Größe und SHA-256 bestätigt; Alpha aktiviert, Stable unverändert.
Siehe [Tracker-v560-Release](Tracker-v560-Release.md). Reale MSFS-/VR-Abnahme bleibt
nach Installation erforderlich.

## Kartenmenü, Toolbar-Handle und NAVCOM – Tracker v559 Alpha (17.10.2026)

Das EFB-Kartenmenü bleibt ab Initialisierung als fester Geschwisterknoten der
Karte im mapArea. Öffnen/Schließen verschiebt keine bestehenden Controls mehr
und verändert keine Leaflet-Elternebenen. Menühöhen/-breiten werden bei
Skalierungswechseln in logischen Pixeln begrenzt. Zentrieren liegt oberhalb
des Kompasses und links neben dem Drawer-Handle. Keine Filter-/Animations-
Abhängigkeit dieser Controls. Der berichtete Coherent-Paintverlust nach Öffnen
ist im Browser nicht reproduzierbar; die bisher auslösenden DOM-/Ebenenwechsel
sind entfernt. Reale Simulatorabnahme bleibt erforderlich.

Der Toolbar-Handle sitzt außerhalb des scrollbar begrenzten Headers in der
pinboard-scroll-area, auch bei gespeichert eingeklappter Toolbar nach Neustart.
27 Kartenmenü-/Zentrieren-Zyklen und 9 Skalierungs-/Hostkombinationen sowie
Neustart mit eingeklappter Toolbar sind mit echten Browserklicks geprüft.

NAVCOM off/direct/select synchronisiert als eigener `navcomMode`-Abschnitt im
Cloud-Pilotenprofil. Web und EFB/Toolbar verwenden denselben Vertrag. Ein
explizites CAS-Feldpatch behält Mission/Seed, Missionskontrollmarker, Zeitstempel
und alle fremden Profilabschnitte unverändert. Teilupdates quittieren keinen
vollständig geladenen App-Profilstand. Ein vorhandenes Legacy-Profil wird
verlustfrei über den bestehenden Migrationsvertrag übernommen. Keine neue
Worker-Version nötig; keine Sim-/Frequenzbefehle durch Präferenzübernahme.

Web-Outbox bleibt je Pilot im lokalen Speicher, Tracker-Outbox je Pilot in der
Konfiguration. Fehler bleiben pending und werden beim nächsten sichtbaren
Abruf/Neustart wiederholt. Sichtbare Ansichten gleichen alle 15 Sekunden sowie
beim Öffnen/Wiederanzeigen ab. Unveränderte Modi schließen keinen offenen
Frequenzdialog. Ein Radio-/Darstellungsfehler erfordert keinen Missionsreset.
Assetrevision 55901, Web-Cache v2137. Kein Community-Paketwechsel erforderlich.
110 API-/Radio-/Asset-/Cloud-Tests und ein gepackter Node18-Smoke bestehen.
Windows-x64-Artefakt gebaut; Nachweise und Abnahmegrenzen:
[Tracker-v559-Release](Tracker-v559-Release.md). Release v559 veröffentlicht; öffentlicher EXE-Download größen- und SHA-256-gleich geprüft. Alpha auf v559 aktiviert; Stable unverändert.

## Helligkeitsregler und Audio-Menü – Tracker v558 Alpha (17.10.2026)

Anzeige enthält einen stufenlosen Helligkeitsregler von 20 bis 100 Prozent
(Standard 100). Gemeinsamer Web-/EFB-Code speichert `ga_display_brightness`
lokal je Browser/Host; keine geräteübergreifende Synchronisation. Eine schwarze,
klickdurchlässige Viewport-Ebene dimmt Karte, Profil, Menüs und Dialoge gemeinsam.
Sie liegt außerhalb des skalierten EFB-Body; keine CSS-Filter auf dem Kartenrenderer.
Audio-Gerätewahl und Master-Lautstärke stehen vor AUDIO WARNINGS.
Generierte Coherent-Assets aktualisiert, Assetrevision 55801. Tracker v558,
kein Shell-/Community-Protokollwechsel. Reale MSFS-/VR-Abnahme bleibt offen.
38 EFB-Quell-/Assettests und Audio-Browserprüfung bestanden. Windows-x64-Build
mit pkg/Node18 ohne Bytecode (x64-Fabricator auf diesem Mac nicht ausführbar).

Release v558 veröffentlicht; öffentlicher Download mit 173975142 Bytes und
SHA-256 `92dd18416b7977f051ed102fd2f4509930dfd2f02b0b5fdcf2eafd893447129b`
verifiziert. Alpha aktiviert, Web-SW v2135; Stable unverändert. Kein neues
Community-Paket oder Desktop-Installer erforderlich.

## Flugtest-Reparaturen vom 17.10.2026 – Tracker v557 Alpha

Quest-Web-App quittiert das terminale Debrief über den vorhandenen authentifizierten
Missionsrelay. EFB/Toolbar behalten ihren lokalen Cockpit-Intent. Lokales Aufräumen
ist je Run idempotent; ein neuer aktiver Lauf bleibt geschützt. Ein gespeicherter
Abschlussmarker sichert den expliziten Cloud-Clear mit Profil- und Missions-CAS,
bis dessen Upload bestätigt ist. Hintergrundansichten führen keinen automatischen
Profil-Push/Pull und keine Konfliktabfrage aus; Revisionsquittungen gelten je Ansicht.

Optionales, am Start mitgeführtes Nicht-PAX-Cargo darf an der freigegebenen
Ankunftsstation ent-/wiederbeladen werden. Pflichtlieferung, Home- und Target-Pickup-
Verträge sowie Signatur-/Stillstands-/Compliance-Gates bleiben erhalten.

APT-Platzierung prüft alle Szenenobjekte mit Abstand, nicht nur den Anker.
Auf Nutzerkorrektur erweitert: Der vorhandene APT-/Bush-Composer wählt aus
kartierten Vorfeldern, Park-/Grasflächen mit Gebäudebezug und schreibt den
endgültigen Standort samt Heading/Offsets. Finale Geometrieprüfung nach dem
Composer und vor Annahme; Live-Alternativen respektieren diese Aufstellung
und bevorzugen den gewählten Punkt. OSM-Map-Fallback bei Overpass-Ausfall.
Reale Freiburg-Daten und Browserweg geprüft, keine pauschale Flughafen-
Verschiebung als Erfolg. Details: [Ankunftsplatzierung](Arrival%20Scene%20Placement.md).
Neue ungeprüfte repräsentative Standard-APT-Punkte erzeugen keine statische Szene;
der Effekt wird explizit ohne Sim-Wirkung abgeschlossen. Bush-Strip-Fallbacks
bleiben gesondert erhalten. Medien-Empfangspersonen verwenden bewegliche Tarmac-
Modelle und steigen vor der Fahrzeugabfahrt sichtbar zu; sie bleiben Szenenrollen
und erhöhen weder PAX-Manifest noch Payload.

Tracker v557 / EFB-Assetrevision 55701 veröffentlicht; öffentlicher EXE-Download
ist größen- und SHA-256-gleich geprüft. Alpha aktiviert mit Web-Cache v2133.
Kein Community-Paket- oder Desktop-Installerwechsel; Stable unverändert. Nachweise und verbleibende Simulatorgrenzen:
[Flugtest-Reparaturen](Flight%20Test%20Repairs%202026-10-17.md).

## v552-Funktionsstand als Tracker v555 Alpha (16.10.2026)

Auf Nutzerauftrag wird der v552-Quellstand als neue Version v555 gebaut, damit
der bestehende Desktop-Updater ihn auch über v553/v554 installiert.
Alle Tracker-Laufzeitquellen und ausgelieferten Assets entsprechen dem Tag
`v552` (44f8785bd), ausschließlich Versionslabel/-code und die EFB-Cachekennung
werden auf v555/555 bzw. 55501 angehoben. Auch der damalige Kartenkatalog wird
unverändert übernommen; kein Canvas-/OpenLayers-Renderer aus v553.
Keine Fehlerbehebung oder weitere Laufzeitänderung in diesem Rollout.
Der Missionsreset-Fix aus v552 ist enthalten.

Neue unveränderliche EXE unter Tag v555; Kanalaktivierung erst nach
öffentlicher Download-/Hashprüfung. Kein neues Community-Paket oder
Desktop-Installer. Stable bleibt unverändert. Reale MSFS-Abnahme bleibt offen.
Dieser Rollout ersetzt den nachfolgend beschriebenen reinen Kanal-Downgrade.
Release v555 veröffentlicht und erneut öffentlich heruntergeladen: 173962186
Bytes, SHA-256 `4569a6a2b060cb2a99222f5c72babae082ec6f05602a4f967f71c30df834c0b5`.
39 Prüfungen und vollständiger v552-Quellvergleich bestanden. Alpha wird auf
v555 aktiviert; SW v2128.

## Alpha-Rollback auf unverändertes Tracker v552 (16.10.2026)

Nutzer meldet auch mit v554 weiterhin CTD beim EFB-Popout, stehende Routenlinie
und fehlendes Übergabebanner. Auf ausdrücklichen Auftrag zeigt Alpha wieder
auf das bereits veröffentlichte, unveränderte v552-Artefakt. Kein Neubau,
keine Umnummerierung alter Binärdateien und keine Stable-Änderung.
Öffentlicher Download erneut geprüft: 173962186 Bytes, SHA-256
`48f23d7a2529a72b111fcfcc9bce1bd7aaf3ba2dd2339c2b7ebc391b2e2140e1`.
SW v2126 für die Kanalumschaltung. v553/v554-Quellhistorie bleibt erhalten;
der ausgelieferte Alpha-Tracker ist exakt v552 mit dessen EFB-Assets.

Der bestehende Desktop-Runtime-Updater installiert ausschließlich höhere
Versionscodes bzw. geänderte Hashes bei derselben Version. Er führt deshalb
keinen automatischen Downgrade von v554 auf v552 aus, auch nicht mit force.
Betroffene Nutzer schließen MSFS und den Desktop-Tracker vollständig und
starten die direkt heruntergeladene portable v552-EXE. Ein Desktop-Neustart
allein bleibt bei der bereits installierten neueren Version. Kein neuer
Community-Paketbau. Simulatorprüfung der zurückgerollten Version steht aus.

## Tracker v554 Alpha: EFB-Kartenrücknahme (16.10.2026)

MSFS-Feldtest von v553 fehlgeschlagen: Nutzer meldet eingefrorene Karte,
fehlendes Übergabebanner und Crash to Desktop beim Auswählen der neuen Karten.
Die bisherigen Browser-/Pakettests haben diese Coherent-Unverträglichkeit nicht
ausgeschlossen. Die genaue native Crashursache ist mit den Trackerlogs nicht
bewiesen; keine weitere Canvas-Integration als Teil dieser Rücknahme.

OpenFreeMap-/OpenLayers-Renderer, Leaflet-Adapter, Script-Routen, Package-Assets
und isolierte Build-Eingaben entfernt. Im gemeinsamen EFB-/Toolbar-Katalog
bleiben nur Topografie, Terrain und Satellit. Bestehende Präferenzen für
`light`, `dark` oder `fiord` werden durch die vorhandene Normalisierung auf
`topo` zurückgeführt; Overlays und übrige Einstellungen bleiben erhalten.
Web-App-Karten und Missionsreset von v552 bleiben bestehen.

Assetrevision 55401; neue Tracker-EXE v554 erforderlich. Community-Paket und
Desktop-Installer unverändert. Simulatorabnahme nach dem Rollout bleibt offen.
35 EFB-/Katalogtests und gepackter Node-18-Rücknahmetest bestanden.
Release v554 veröffentlicht; öffentlicher Download auf 173961553 Bytes und
SHA-256 `1d60bef25797d79f31bc14e3e3cf4c324843ca2b143cf10be551fe53794a533f`
geprüft. Alpha wird auf dieses Artefakt aktiviert, Web-SW v2125. Stable unverändert.
Die folgenden v553-Angaben sind historisch; diese Implementierung ist entfernt.

## Tracker v553 Alpha: OpenFreeMap im EFB/Toolbar (16.10.2026)

Positron (bisherige Preference-ID `light`), Dark und Fiord sind jetzt im
gemeinsamen Kartenkatalog angebunden. Coherent hat kein WebGL; deshalb zeichnet
ein isolierter OpenLayers-6-/ol-mapbox-style-8-Renderer die originalen Stile in
Canvas 2D unter den bestehenden Leaflet-Ebenen. Leaflet behält Interaktion,
Routen, Marker und Overlays. Lokale Noto-Schrift ersetzt den GL-Glyphenabruf.
Stile, Sprites und Vektorkacheln kommen direkt von OpenFreeMap ohne API-Key.
Kein neuer Rasterdienst und keine Arbeit im Missionsprozess.

Renderer lädt erst bei Auswahl, begrenzt parallele Kachelladevorgänge auf vier,
nutzt Pixelratio 1 und wird beim Kartenwechsel freigegeben. Schnelle Wechsel
verwerfen veraltete Initialisierungen; Ladefehler erscheinen an der Karte.
Build/Lockdatei: `tools/efb-vector-build/README.md`; generiertes Bundle und
Lizenzinventar sind explizite Tracker-Package-Assets. Assetrevision 55301.

Live-Browsertest aller drei Stile ohne WebGL, Fetch, Worker und weitere moderne
APIs bestanden: Zoom/Pan, mobile Größe, Klickmarker, schnelles Umschalten und
Abbau. Das ist keine vollständige Coherent-Emulation: Abnahme und Leistung
im echten MSFS bleiben offen. Tracker v553 veröffentlicht und öffentlich vollständig heruntergeladen: 174767096 Bytes,
SHA-256 `adb49e96e292cef4210787a605011256242f286aa8f08e8747dbe6c98cd721f3`.
Gepackter Node-18-Assettest bestanden. Alpha wird auf dieses Artefakt aktiviert;
Web-SW v2123, Stable unverändert. Community-Shell bleibt unverändert.

## Tracker v552 Alpha: eigenständiger EFB-/Toolbar-Missionsreset (16.10.2026)

Nutzerbefund: Ladung und Unterschrift bleiben auch bei ausschließlich geöffnetem
EFB erhalten. Der Web-App-Fix allein deckt diesen Betrieb nicht ab. Der bisherige
Cockpit-Reset sendete nur Abort; die Rückkehr zu einem bereinigten geplanten Seed
war noch von der Web-App abhängig. Die frühere Aussage, für den gesamten Befund
sei kein Tracker-Update nötig, ist damit korrigiert.

Der bestätigte EFB-/Toolbar-Reset sendet zusätzlich `resetToPlanned: true` über
den bestehenden authentifizierten Abort-Intent. Nur diese beiden lokalen
Controllerrollen dürfen damit einen geplanten Neustart anfordern. Nach der
bestehenden Simulator-/Szenenbereinigung schreibt der Authority-Manager den
abgebrochenen Lauf und den neuen geplanten Lauf atomar: neue Run-ID, derselbe
Auftrag/Briefing/Recipe, Missionsladung und PAX offen, keine Unterschrift,
kein Flug-/Aufgaben-/Payload-/Voice-Fortschritt und keine gestarteten Effekte.
Geerbte, weiterhin geladene Bordausrüstung bleibt erhalten. Der neue Lauf wird
lokal gespeichert und unmittelbar im ACK projiziert, ohne Cloudabruf oder App.
Späte Aktionen des alten Laufs werden wegen dessen alter Run-ID abgewiesen.
Normales Abort, Clear, Cloudersetzung und Desktop-Hard-Reset behalten ihre
bisherige Semantik. Das EFB verwirft beim Laufwechsel auch Signaturanimationen.

APT-/POI-Regressionen, Toolbar, Persistenz/Neustart, Fehler bei Szenenbereinigung
und echte Worker-IPC-Projektion geprüft. Tracker v552 / Assetrevision 55201;
Web-SW v2120 für Quellen, nach Downloadprüfung separater Alpha-Kanalcommit.
Kein neues Community-Paket und kein Desktop-Installer nötig. OpenFreeMap bleibt
ein Webfeature; keine Änderung der EFB-Karten durch diesen Trackerfix.
Reale MSFS-/Coherent-Abnahme des EFB-Resets bleibt ein Alpha-Feldtest.

Release v552 veröffentlicht; EXE-Upload mit GitHub-Digest geprüft und danach
öffentlich vollständig heruntergeladen: 173962186 Bytes, SHA-256
`48f23d7a2529a72b111fcfcc9bce1bd7aaf3ba2dd2339c2b7ebc391b2e2140e1`.
129 gezielte Tests, zusätzliche Worker-/HTTP-Nachweise und tatsächlich
gepackter Node-18-Missionsprozess-Smoke bestanden. Alpha wird auf genau dieses
Artefakt aktiviert, Web-SW dafür v2121. Stable bleibt unverändert.

## OpenFreeMap-Webrelease / EFB-Abgrenzung (16.10.2026)

Die Web-App erhält Positron, Dark und Fiord als originale OpenFreeMap-Stile.
MapLibre GL JS 5.24.0 und der Leaflet-Adapter 0.1.4 werden lokal gebündelt und
erst bei Auswahl geladen. Der Leaflet-Kartentisch mit seinen Luftfahrt-,
Wetter-, Routen- und Marker-Panes bleibt erhalten. Web-SW v2119.
Browsernachweise: alle drei echten Stile/Kacheln, schneller Wechsel während
Bibliotheksladen, Pan/Zoom, Marker-Klick, Rendererabbau, Fehlerbehandlung,
mobile Größe und deaktiviertes WebGL sowie Auswahl im vollständigen Kartentisch.

Dies ist ausdrücklich kein EFB-/Toolbar-Kartenrollout. Beide verwenden den
tracker-gehosteten Cockpit-View mit eigenem Rasterkartenkatalog in
`ga-tracker-client/efb-app/map-shell-core.js` und optionalem Tile-Proxy.
Die neuen Webdateien werden von diesem Host nicht geladen. MapLibre benötigt
WebGL; die Coherent-GT-Umgebung ist kein kompatibler moderner Webbrowser.
Ein bloßer EXE-/Community-Neubau übernimmt die Stile daher nicht. Vor einem
EFB-Rollout ist ein kompatibler Renderweg (Rasterbereitstellung oder ein
geeigneter 2D-Vektorrenderer) zu wählen und mit Coherent zu prüfen. Die alten
EFB-CARTO-Layer einschließlich API-Key-Problem bleiben ein offener Punkt.
Referenz: [Coherent-GT-Browsergrenzen](https://coherent-labs.com/Documentation/cpp-gt/da/d0d/quick_start.html).

Eine spätere Änderung am tracker-gehosteten Kartenkatalog benötigt eine neue
Tracker-Runtime samt Assets; das bestehende Community-Paket muss nur geändert
werden, wenn dessen Parent-/Hostvertrag betroffen ist. Für diesen Webrelease
bleiben Tracker-, Desktop-, EFB-/Toolbar-Community-Pakete und Kanäle unverändert.

Der vorherige Verlade-Reset-Fix betrifft den lokalen Web-App-Manifestreset nach
bestätigtem Tracker-Abbruch (`sync.js`, `mission-cargo-core.js`). Der vorhandene
Tracker führt Abort/Payload-/Scene-Cleanup schon aus; hierfür ist keine neue
Tracker-Runtime erforderlich. Der danach bestätigte EFB-only-Befund benötigt
dagegen den oben beschriebenen Tracker-v552-Fix.

## Tracker v540 Alpha: EFB-Mediensteuerung / Coherent-Korrektur (15.10.2026)

Feldbefund: Medien-Häkchen unsichtbar, Skins nicht wählbar, Startknopf hinter
Header und nicht verschiebbar; geöffnetes Gerät winzig oben links. Ursachen:
geteilte Medien-CSS mit inset ohne Coherent-Fallback, native Checkbox-/Select-
Controls und Pointer-only-Gesten. Neuer ausschließlich im EFB geladener Adapter
setzt eine explizit dimensionierte Medienebene unter die Menüleiste, erneuert
sie bei UI-Skalierungswechseln und verbindet Legacy-Maus/Touch mit den bestehenden
Gesten. Mausbewegung wird vor der Karten-Ereignisabschirmung erfasst. Capture-
Aufrufe in gepinnten Medienquellen sind optional; Webquellen unverändert.

Medienoptionen verwenden echte Schalter/SVG-Häkchen und Skin-/Auswahl-Tasten
statt nativer Popups. Alle Audio-Häkchen erhalten einen SVG-Marker mit sofortiger
Paint-Aktualisierung; Zustands-/Revisionenvertrag unverändert. Die redundante
Toolbar-Anzeige „Tracker verbunden“ entfällt; Verbindungsfehler bleiben in
Host-/Parent-Diagnostik sichtbar. Kein neuer Endpunkt und kein neuer Pollingpfad.

Vier EFB-/Toolbar-Fälle ohne inset, Grid, flex-gap sowie Pointer-/Capture-Support
bei 100/150 Prozent bestanden. Audio-Synchronisierung (18 Sliderfälle, Schalter,
Revisionen, Rücknahme) und vollständige authentifizierte Medienintegration bis
zur Desktop-Bridge bestanden. 32 Asset-/Parser-/Transportprüfungen bestanden.
Tracker v540 / Assetrevision 54001 für den Alpha-Feldtest gebaut und die
gebündelten Adapter-/Medienassets im PE-Artefakt verifiziert; Web-SW v2095 für
Quellen. Echter Coherent-/Simulatornachweis bleibt erforderlich.
Native Regler und normale Tasten sind vom Legacy-Drag ausgenommen; ein zusätzlicher
Maus-Volumendrag prüft diese Abgrenzung. v539 wurde nicht im Alpha-Kanal aktiviert.
Öffentliches v540-Artefakt heruntergeladen und gegen den Build geprüft: 173921260 Bytes,
SHA-256 `7db3913e8cd3b771f0f5c9032ec24dbc8da6e28314507ba74a609e5f3c196ef8`. Alpha zeigt auf dieses
unveränderte Artefakt; Web-SW v2096 aktiviert den Kanalstand.
Desktop, Community-Paket und Stable bleiben unverändert.

## Instrumente und Stoppuhr: Webapp / Tracker v538 Alpha (15.10.2026)

Kürzere Sekunden-/Fünfermarkierungen und Hauptstriche halten den Zahlenring
frei; gemeinsames CSS und Coherent-SVG-Fallback angeglichen. Uhr, Rechner,
Mediengeräte und beide E6B-Seiten dürfen bis zu 80 Prozent über Bildschirmränder
hinausgeschoben werden. Freie Gehäuseränder sind greifbar; Controls behalten
ihre Funktion. Runde Geräte erhalten Eckenschutz für einen sichtbaren Bogen.
Uhr-/Rechner-Zoom hält die Mitte fest; die bisherige Uhr-Zoomtransition entfällt.

Webapp-Koordinaten berücksichtigen body.zoom. Eine feste Viewport-Ebene mit
overflow:clip verhindert vergrößerte Scrollbereiche und abgeschnittene Karten
bei Gerätefokus. EFB behält Body-Anbindung und Skalierungsadapter. Instrumente
werden mit dem Kartentisch ausgeblendet, ohne Position oder Timer zu verlieren.
Web-/EFB-Forks gezielt angeglichen, gepinnte Medienquellen kompiliert.

114 gezielte Browserfälle (70/100/150 Prozent, EFB-Skalierung, vier Ränder,
Ecken und echter Rückzug aus dem 20-Prozent-Rand) bestanden. Dazu 24 EFB-
Layout-/Lebenszyklusfälle und 36 Node-Prüfungen. Vollständiger LOCAL-NavCom-
Ladepfad mit 70 Prozent bestätigt feste Kartengeometrie ohne Scrollversatz.
Direkter Safari-LOCAL-Test der vorherigen 50-Prozent-Grenze und Layoutkorrektur
bestanden; echte MSFS-/Coherent-/VR-Abnahme erfolgt im Alpha-Feldtest.

Freigegebener Rollout: Tracker v538, Assetrevision 53801, Web-SW v2092 für
Quellen. Frische Windows-x64-EXE gebaut und Paketinhalt lokal geprüft.
Release v538 veröffentlicht; öffentlicher Download byte-/hashgleich geprüft:
173911652 Bytes, SHA-256 a0464df92d7f26e36dd856fd007c0292395ef511122dc00666832eee6768c108.
Alpha-Zeiger wird auf exakt dieses Artefakt aktiviert, SW-Cache dafür v2093.
GitHub Pages bestätigt den Quellcommit ba9ed6ee2; live ausgelieferte Webdateien
wurden gegen die lokalen Release-Dateien gehasht.
Desktop 1.6.16, Community-Paket und Stable-Kanäle unverändert.

## Medienplayer: MENU halten / Smartphone-Touchschutz – Webapp und v537 Alpha (15.10.2026)

Classic-MENU: kurzer Druck bleibt Zurück; 700 ms Halten schließt das Gerät zum
Notenschlüssel, auch aus Breakout. Bewegung, Pointer-Abbruch, Deaktivierung und
Destroy räumen den Halte-Timer auf. Der anschließende Touch-/Maus-Klick wird
unterdrückt, damit das Gerät geschlossen bleibt. Beide Skins erhalten explizites
-webkit-user-select:none und -webkit-touch-callout:none inklusive Kindknoten;
selectstart/contextmenu werden nur innerhalb der Mediensteuerung unterdrückt.
Legacy-Touch-/Maus- und Pointer-Ereignisse blubbern nicht zur Karte weiter.
Listener verwenden false statt Optionsobjekten für Coherent/Chrome 49.
Kein neuer Desktop-/Medienbefehl, keine zusätzlichen Relay-Abfragen.
Webquelle, gepinnte EFB-Quellen und kompilierte Assets auf Origin veröffentlicht;
Tracker v537 nach öffentlicher Download-/SHA-256-Prüfung auf Alpha aktiviert.
Webapp-SW-Cache v2091. Maus-/Touch-Emulation und EFB-/Toolbar-
Integration bestanden; echte iOS-Langdruck-Abnahme bleibt am Gerät erforderlich.
Desktop bleibt 1.6.16, Runtime Stable und Community-Paket unverändert.

## Classic: Extras / Breakout – Webapp und Tracker v536 Alpha (15.10.2026)

Hauptmenü Extras → Breakout. Ein Level mit 24 Steinen, 3 Leben, Punktestand,
Paddle-/Wand-/Steinkollisionen. Clickwheel-Drehbewegung steuert das Paddle
relativ; keine feste Winkelposition. Mitteltaste startet/pausiert/setzt fort;
nach Sieg oder Game Over startet sie dasselbe Level neu. MENU geht zurück zu
Extras, danach zum Hauptmenü und zur Musik. Maus, Touch und Pfeiltasten werden
unterstützt. Läuft ohne verbundenen Medienplayer. Im Spiel sind die übrigen
Transporttasten gesperrt; Spieleingaben erzeugen keine Medien-/Relaybefehle.
Lokale requestAnimationFrame-Schleife nur während des aktiven Spiels; Pause bei
Schließen, deaktivierter Steuerung, unsichtbarem Panel oder verborgenem Dokument.
Spielzustand wird nur bis zum Skinwechsel/Neuladen behalten. Physik in festen
Teilschritten; lange Frames werden begrenzt. Keine Sounds, Scorespeicherung oder
weiteren Level. Webquelle, gepinnte EFB-Quelle und Chrome-49-Asset vorbereitet.
Nach lokaler Nutzerabnahme auf Origin veröffentlicht und mit Tracker v536 im
Alpha-Kanal aktiviert. Öffentlicher EXE-Download gegen Build-SHA-256 geprüft;
Webapp-SW-Cache v2089.
Desktop bleibt 1.6.16; Runtime Stable und Community-Paket unverändert.
27 Node-Prüfungen sowie Maus-/Touch-/Lebenszyklus- und lokale EFB-/Toolbar-
Integrationstests bestanden.

## Classic-Medien-Skin – Webapp-Release auf Origin (15.10.2026)

Zweiter Medien-Skin neben Winamp, unabhängig vom App-Designpreset. Weißes
Classic-Gerät mit lokal gezeichneter Bitmap-Schrift im Monochrom-LCD: verbundene
Musik-App als Kopfzeile, Titel/Interpret, Zeit und optionaler Fortschritt.
Batteriesymbol zeigt Zoom-Prozent, links −/+; MENU öffnet ein Hauptmenü mit mittigem Titel, großen Bitmap-Zeilen und Auswahlleiste: Musik (Wiedergabe), Bibliothek (Quellen), Einstellungen (Absenkung ein/aus und Restlautstärke 10/20/35/50 %) sowie Schließen. Untermenüs haben Zurück; MENU geht eine Ebene zurück. Einstellungen senden bestehende settings-Befehle und verwenden denselben Tracker-Status wie das Audio-Menü. Transportzeichen sind SVG, das Clickwheel hat eine dezente Schattierung entlang des Kreisrands und zentrierte Symbole im Außenring und das Gehäuse trägt keinen Schriftzug.
Im Menü navigiert die Maus-/Touch-Drehung relativ in 45°-Schritten durch die hervorgehobenen Einträge; die Mitteltaste bestätigt. MENU führt zurück. Außerhalb des Menüs schaltet die Mitteltaste zwischen Lautstärke und Spulen um. Quellenwahl erfolgt über Bibliothek. Spulen setzt controls.seek=true, bekannte Position und Dauer voraus. Wheel zeigt lokal die Zielzeit, sendet beim Loslassen genau einen source-gebundenen seek-Befehl. Winamp verwendet denselben Befehl über den Positionsslider; ohne Unterstützung bleibt dieser deaktiviert. Der Desktop-Helper validiert Fähigkeit, frische Zeitleiste, StartTime und Min/MaxSeekTime; Windows TryChangePlaybackPositionAsync setzt die Position. Protokollvalidatoren in Runtime und Desktop ergänzt. Kein zusätzlicher Pollingpfad. Desktop 1.6.16 und Runtime v535 Alpha sind veröffentlicht. Die Webapp wird nach lokaler Nutzerabnahme auf Origin freigegeben. Apple Music meldet in der geprüften nativen Windows-App IsPlaybackPositionEnabled=false; dort bleiben Spulbedienelemente gesperrt. Maus-/Touch-Drehung
auf dem Wheel verändert Lautstärke relativ (kein Sprung zur Winkelposition),
mit temporärer Lautstärkebar. Tastaturbedienung zusätzlich möglich.
Volumebefehle werden gedrosselt und bei laufendem Befehl auf den letzten Wert
zusammengefasst. Keine neue Status-/Relay-Abfragefolge. Skinwahl und Layout pro
Skin werden lokal gespeichert; Skinwechsel ersetzt das Gerät bei gleicher
Medienanbindung. EFB-Skalierung wird für Drag berücksichtigt.

Webquellen und drei Chrome-49-Medienassets gezielt eingebunden; keine übrigen
EFB-Assets regeneriert. Browserprüfungen: Maus/Touch, Winkelsprung, Tasten,
Zoom/Drag/Grenzen, Skinswitch, Webrelay sowie lokale EFB-/Toolbar-Wege und
Designpresets. 29 Clock-/EFB-Asset-Node-Tests bestanden. Vorschauen unter
analysis/ipod-skin-2026-10-15 mit Beispieldaten. Tracker v535 Alpha und Desktop
1.6.16 sind bereits veröffentlicht; nun folgt die vom Nutzer lokal abgenommene
Webapp auf Origin mit SW-Cache v2087. Für diese Web-Promotion sind keine weiteren
Windows- oder Community-Package-Builds und keine Kanalwechsel erforderlich.

## Desktop 1.6.15: Chrome-Zeitanker und Apple-Music-Mixer (15.10.2026)

Windows-Nachtrag auf Basis 3292ffd79 integriert: veraltete Playing-Anker werden
konservativ als unbrauchbar gewertet, Titelwechsel schützt gegen alte Anker auch
bei nachträglicher Änderung der Dauer. Fallback bleibt sichtbar geschätzt.
AppleMusic-Audiositzung darf den AMPLibraryAgent im selben bekannten Paketordner
wie die laufende Hauptanwendung verwenden; keine pauschale Namensfreigabe.
87 Tests unter Windows bestanden; hier 85 bestanden und zwei native Windows-
Tests ausgelassen. Lautstärkesitzung im Windows-Feldtest auch nach Playerwechsel
gefunden; hörbare Regelung/Absenkung bleibt nach Installation zu prüfen.
Regulärer Desktop-Rollout über den bestehenden Autoupdater. Runtime v534,
Runtime-Stable und Community-Pakete unverändert. Kein Web-Beta-/Stable-Repo-Push.
Release `tracker-desktop-v1.6.15` veröffentlicht, alle vier Assets öffentlich
bytegleich geprüft. Installer: 100253434 Bytes, SHA-256
`3d375f73f99831b0ade92f14d5efb99dfbdf641fc1de1c7bf08492c47b60a176`.
Danach Desktop latest.yml/alpha.yml auf 1.6.15 aktiviert, Installerlinks
aktualisiert und Webcache auf v2084 angehoben.

## Apple-Music-App: eigener Audioprozess, lokaler Kandidat 15.10.2026

Nutzer: Titel/Zeit korrekt, Lautstaerkeregler bewegt sich ohne Wirkung;
nach Playercycling bleibt er bei0%. Reale Core-Audio-Abfrage zeigt Audio bei
AMPLibraryAgent.exe PID43232; GSMTC meldet AppleMusic.exe PID45960.
Beide liegen im identischen installierten AppleInc.AppleMusicWin_1.1540.23041.0-
Paket. Bisher filterte Discover ausschliesslich auf Prozessname AppleMusic.
Damit wird eine anfangs gefundene direkte Sitzung spaeter nicht durch die echte
Agent-Sitzung ersetzt; volumeAvailable=false und0 ist dann fehlende Sitzung,
nicht nachgewiesene Stummschaltung. Die fruehere Aussage „korrekt zugeordnet“
bezog sich nur auf den sichtbaren Hauptprozess, nicht alle realen Audioprozesse.

Gezielte Erweiterung: Fuer gewaehlten Player AppleMusic sind direkte AppleMusic-
Sitzungen weiterhin erlaubt. AMPLibraryAgent nur dann, wenn eine laufende
AppleMusic.exe aus exakt demselben AppleInc.AppleMusicWin_-Paketordner stammt.
Kein generischer Agent- oder Prozess-only-Match. Getrennte Apps/Installationen
werden nicht versehentlich geregelt. Mixer/IID/Restore-/Duck-Lease unveraendert.
Native C#-Pruefung fuer8 positive/negative Zuordnungsfaelle bestanden.
Realer Helfer vor Fix: AppleMusic nach Select/Cycling wiederholt unavailable/0.
Nach Fix: Select und Snapshot sowie AppleMusic->Chrome->AppleMusic jeweils
available/1.0. Das sind echte Windows-Ausfuehrungen, ohne Lautstaerkebefehl.
Hoerbare Wirkung und Duck/Restore nach Installerintegration bleiben Feldabnahme.
Keine Installation/Release/Kanalumschaltung durch diesen Kandidaten.
## Nachtrag 15.10.2026: veralteter Titelzeitanker, lokaler Kandidat

Basis 3292ffd7, frisch nach Integration des ersten Medienfixes geladen.
Nutzer meldet Anzeige 7:15 bei echter Apple-Music-Zeit ca.1:30; Anzeige springt
nur bei Statusantworten. Reale GSMTC-Abfragen um09:11 Uhr melden Playing,
Position330.403561, EndTime=-0.000001 und unveraendert LastUpdatedTime09:07:42.
Der erste Fix akzeptierte einen gueltigen, aber veralteten Zeitanker zu lange.
15-Sekunden-Sync besteht bereits und kann diesen falschen Quellwert nicht heilen.

Konservative lokale Policy: Playing-Anker aelter als30s oder mehr als2s in der
Zukunft gelten nicht als aktuelle native Zeit/Dauer. Pausierte native Position
bleibt auch bei altem Zeitstempel nutzbar. Ohne aktuellen Anker greift der bereits
sichtbar markierte lokale Schaetzzaehler; keine erfundene Dauer. 30s sind eine
bewusste Fallback-Policy, keine Windows-SDK-Garantie. Player, die nur einmal am
Titelanfang einen gueltigen Anker melden, wechseln deshalb ebenfalls zur Schaetzung.
Bei Titelwechsel muss ein spaeterer nativer Zeitanker zur neuen Beobachtungs-
epoche gehoeren (1.5s Toleranz); EndTime-Aenderung allein bestaetigt keinen neuen
Titelanker. Neues updatedAtMs bleibt ausschliesslich in der privaten Roh-Timeline.

86 Windows-/Desktop-/EFB-/Coretests bestanden, sieben native PowerShellfaelle,
einschliesslich realem Stale-Sample und Titelwechsel mit geaenderter EndTime,
aber altem Positionstimestamp. Sichtbar aktiver Original- und Coherent-Client
laufen im Test sekundenweise zwischen15s-Ankern. Kein UI-Quellfix noetig.
Das vom Nutzer berichtete vollstaendige Stehen der UI ist im Live-Browser nicht
separat reproduziert; die falsche native Zeit ist direkt nachgewiesen.
Keine weiteren Requests, kein neuer Browserzugriff, keine Audio-/Zugangsdaten.
Kein Release/Installationsschritt; Hauptagent uebernimmt Desktop-Folgeversion.
Fuer diesen Nachtrag ist kein Tracker-/EFB-Paketbau erforderlich, da nur native
Desktop-Zeitaufbereitung geaendert ist; sekundenweiser Client existiert bereits.
## Desktop-Autoupdater: regulär 1.6.14, Runtime weiter Alpha (15.10.2026)

Nutzer beauftragt die Freigabe des neuen Desktop-Programms über den normalen
Autoupdater, ausdrücklich keine Stable-Promotion der Tracker-Runtime.
Desktop 1.6.14 enthält denselben Programmcode wie die geprüfte alpha.4;
285 ASAR-Dateien sowie native Hilfsdateien verglichen, nur Paketversion anders.
75 Desktop-Tests bestanden, ein Windows-Konvertertest auf macOS ausgelassen.
Produktiver NSIS-Updater akzeptiert 1.6.14 als Upgrade von 1.6.13 und alpha.4.
Beide Desktop-Zeiger werden nach Downloadprüfung auf den regulären Installer
geführt. Runtime-Alpha bleibt v534, Runtime-Stable und Community-Kanäle gleich.
Bestehende Runtime-Kanalauswahl bleibt gespeichert. Kein Beta-/Stable-Repo-Push.
Regulärer Release `tracker-desktop-v1.6.14` veröffentlicht; Installer, Blockmap,
latest.yml und alpha.yml öffentlich bytegleich geprüft. Installer 100252777 Bytes,
SHA-256 `a47fc152354ec03bdb88b88c55309fa19650fe5c365a773056b5b9e23135b314`.
Danach beide Desktop-Updatezeiger auf 1.6.14 aktiviert. Runtime- und Community-
Zeiger unverändert. Webcache v2082; normale Installerlinks ebenfalls aktualisiert.

## Medien-Zeit und Heartbeats: Runtime v534 / Desktop 1.6.14-alpha.4 (15.10.2026)

Windows-geprüfte Rückgabe auf Basis fec4dbd8d integriert. Unveränderte erfolgreiche
Watch-Antworten bestätigen jetzt die Erreichbarkeit, ohne den Positionsanker
zu verschieben. Native Position und Gesamtdauer werden getrennt ausgewertet.
Eine einzige lokale Desktop-Uhr liefert bei fehlender Position eine markierte
Schätzzeit seit Beobachtung; Pause/Weiter, Titel-/Appwechsel und eigene
Titelwechselbefehle sind berücksichtigt. Unbekannte Dauer bleibt unbekannt.
Moderne Media-Player-App wird zusätzlich ihrem tatsächlichen Mixerprozess
zugeordnet; der Legacy-Player ohne GSMTC-Sitzung bleibt außerhalb dieser Anbindung.

PC-Agent: 83 Tests unter Windows inkl. sechs nativer PowerShell-Konverterfälle
und Live-Lauf über mehr als eine Minute bestanden. Integration hier: 82 Tests
bestanden, ein Windows-Test plattformbedingt ausgelassen; 162 Runtime-/EFB-
Regressionen bestanden. Web-/Design-/lokale EFB-Browserprüfungen bestanden.
Neue Windows-Runtime und Desktop-Installer; Community-Paket unverändert.
Erneuter Feldtest mit mehreren Apple-Music-Titeln, Pause/Weiter und mehr als
zwei Minuten Wiedergabe bleibt erforderlich. Stable unverändert.

Quellcommit `9b08405e0`; Runtime `v534` und Desktop `tracker-desktop-v1.6.14-alpha.4`
veröffentlicht und alle vier Assets öffentlich bytegleich geprüft. Runtime:
173855129 Bytes, SHA-256 `0abe3a9cd25bb2058a553935c06f60a499e03b2738f5d81edaccaaff44c2e41b`.
Installer: 100252350 Bytes, SHA-256
`db1bf4486767fb70576b287d096ec2d6d887036784a61f41f42671413a63b96d`.
Danach beide Alpha-Zeiger und der separate Medien-Installerlink aktualisiert;
Webcache v2080. Stable- und Community-Kanäle unverändert.

## Windows-Medien: Timeline und Erreichbarkeit – lokaler Kandidat 15.10.2026

Basis fec4dbd8dba3fbf77f17c40918d2ec9b63ebd1dd, vor Arbeit frisch von origin/main
geholt. Kein Release und keine Installation dieses Kandidaten.

Echter Chrome-Feldbefund: Playing, Position 0.010672 Sekunden, StartTime 0,
EndTime -0.000001 Sekunden, gueltiger LastUpdatedTime. Bisher wurde eine
brauchbare native Position wegen ungueltiger Dauer verworfen. ReadTimeline
validiert beide jetzt unabhaengig. Fehlende Timeline laesst Transport intakt.

Desktop bereitet einmal lokal vor dem Fan-out positionSeconds, durationSeconds
und positionKind (native / estimated / unavailable) auf. Native Position hat
Vorrang; ohne sie zaehlt eine monotone Uhr nur beobachtete Wiedergabezeit,
pausiert bei Pause und synchronisiert bei wieder gueltiger Position. Titel-
oder Appwechsel setzen die Schaetzung zurueck; unveraenderte alte Timeline
nach Titelwechsel wird bis zur Aktualisierung nicht als neue Position/Dauer
uebernommen. Metadatenanreicherung allein startet keinen neuen Zaehler.
Repeat ist bei nativem Positionsruecksprung oder eigenem next/previous erkennbar;
ein komplett unsichtbarer Same-Title-Repeat ohne Timeline-/Metadaten-/Transport-
Signal ist technisch nicht unterscheidbar. Unbekannte Dauer bleibt null.
Erstkontakt mitten im Titel ohne native Daten bedeutet nur Zeit seit Beobachtung.
Roh-Timeline, Album und Tracknummer verlassen den Desktop-Adapter nicht.

Erreichbarkeit ist vom Wiedergabezeitanker getrennt: erfolgreiche changed:false-
Antworten erneuern den Heartbeat, nicht den Positionsanker. Die bisherige
45-Sekunden-Grenze erklaert das vom Nutzer nach 47 Sekunden beobachtete
Ausgrauen. Nach echtem Fehler bleiben Mixer-/Playing-Daten fuer spaetere
unveraenderte Erholungsantworten erhalten. Echter Antwortausfall bleibt offline.
Web/EFB extrapolieren auch ohne Dauer, maximal 20 Sekunden seit Zeitanker.
Schaetzzeit ist sichtbar gekennzeichnet; Fortschritt nur bei bekannter Dauer.
15-Sekunden-Anker und Watch-/Relay-Frequenz bleiben erhalten.

Windows-11-Media-Player Microsoft.ZuneMusic 11.2607.16.0 meldet die Sitzung
Microsoft.ZuneMusic_8wekyb3d8bbwe!Microsoft.ZuneMusic; Erkennung/Bedienung vom
Nutzer bestaetigt. Sein Manifest nennt Microsoft.Media.Player.exe; diese exakte
Familie wird fuer Core Audio nun darauf abgebildet. Lautstaerke bleibt von
wirklich vorhandener Prozess-Audiositzung abhaengig. Legacy wmplayer.exe lief,
lieferte aber keine GSMTC-Sitzung. Keine Prozess-only-Fake-Erkennung ergaenzt.
Ein eigener Legacy-Adapter braeuchte die dokumentierte WMP-Remoting-Anbindung
(IServiceProvider/IWMPRemoteMediaServices), keine neue isolierte WMPlayer.OCX-
Instanz. Das ist hier nicht implementiert.

83 Desktop-/Core-/EFB-HTTP-/Regressionstests unter Windows bestanden, inklusive
sechs nativer PowerShell-Konverterfaelle. Zwei Minuten unveraenderte virtuelle
Watches fuer Playing und Pause sowie echter Antwortausfall/Erholung geprueft.
Live-Smoke mit produktivem Windows-Helfer und privater HTTP-Bruecke: 9 Watches,
mehr als eine Minute, kein Fehler. Keine Audiodaten, Zugangsdaten oder
zusaetzliche Relaylast. Bestehende alpha.3-Mixer-/IID-/Fehlercachefixes erhalten.
Gezielt nur zwei Medien-EFB-Assets mit produktivem compileShared erzeugt.
Hauptagent uebernimmt Versionswahl, Builds und Feldrollout; diese Arbeitskopie
veraendert keine Versions-/Kanaldateien und keine oeffentlichen Artefakte.
## Desktop-Medien-Hotfix 1.6.14-alpha.3 (15.10.2026)

Feldtest mit Chrome: Desktop erkannte Titel, Transport blieb ohne Wirkung,
Mixer nicht verfügbar, Webgerät blieb mit Windows-Medienfehler leer.
Native IMMDeviceCollection-Kennung auf den Windows-SDK-Wert korrigiert.
Ein Fehler beim periodischen Mixerzugriff darf den unabhängigen Medien-
Transporthelfer nicht mehr beenden. Prozesskennungen ohne `.exe`, etwa
`chrome`, werden für die Core-Audio-Zuordnung berücksichtigt.
Die private Brücke liefert fehlgeschlagene Snapshots nicht mehr dauerhaft
aus dem Cache; jeder neue Watch darf den Windows-Helfer erneut abfragen.

64 Desktop-Tests bestanden, darunter ein reproduzierter Fehler/Erholung-
Test der privaten HTTP-Brücke. Windows-Installer gebaut und entpackte native
sowie ASAR-Quellen geprüft. Tatsächliche Windows-/Suno-/Chrome-Bedienung
bleibt im Feld abzunehmen. Runtime v533 und Community-Paket unverändert.
Der temporäre Test-Runtime-Sonderstart entfällt mit diesem Desktop-Update.
Release `tracker-desktop-v1.6.14-alpha.3` veröffentlicht und alle drei Assets
öffentlich bytegleich geprüft. Installer: 100251360 Bytes, SHA-256
`ec9454ef0529d6d74464e41f830922800d83c0f32899384d05c9000d5d449caa`.
Desktop-Alpha-Zeiger und separater Medien-Test-Download aktualisiert.

## Lokale EFB-/Toolbar-Mediensteuerung, Alpha v533 (15.10.2026)

Basis `590a9f75b`, frisch gegen Origin geprüft. EFB und Toolbar laden die
geteilte Winamp-Oberfläche aus der Tracker-Runtime (Assetrevision 53301).
`POST /api/v1/media/control` verwendet die bestehenden lokalen Cockpit-Sitzungen;
nur EFB-/Toolbar-Rollen, lokale Origins und validierte Medienbefehle sind erlaubt.
Befehle und Status gehen direkt über Loopback zur privaten Desktop-Brücke,
ohne Relay und ohne Pilot-PIN im Medienprotokoll. Jede Sitzung besitzt eine
eigene Absenk-Lease und einen deduplizierten Befehlsraum.

Notenschlüssel, Gerät, Skin-/Musik-App-Auswahl, Zoom und Absenkung entsprechen
der Webapp. Verschieben berücksichtigt die logische EFB-Skalierung; bei sehr
schmalem logischem Viewport darf die Audio-Lautstärkezeile umbrechen.
Chrome-49-Assets verwenden die geteilten Quellen; die nicht unterstützte
DOM-Methode replaceChildren wurde entfernt. Bestehende Profile-/Navigation-
Assets bleiben trotz lokal abweichender Babel-Ausgabe auf Origin-Basis.

161 EFB-/Cockpit-/Medien-Node-Tests, 27 Audio-Tests, reale lokale EFB-/Toolbar-
HTTP-Browserintegration mit simuliertem Windows-Player, Web-Medienintegration,
Audio-Menüprüfung mit 18 Skalierungsfällen und Tracker-Interface-Regressionen
bestanden. Native Windows-/MSFS-/Coherent-Abnahme durch Tester bleibt offen.
Benötigt Desktop 1.6.14-alpha.2 und Runtime v533; kein neuer Desktop-Installer
und kein neues EFB-/Toolbar-Community-Paket. Stable bleibt unverändert.

Release `v533`, Quellcommit `e4a22b0be`, veröffentlicht und öffentlich heruntergeladen:
173854209 Bytes, SHA-256
`d9733b7444c33da7a4834744fa6edd7d2d277d04586ba851c2cdf7fa29fc83f0`.
Danach Runtime-Alpha-Zeiger aktiviert, Webcache v2076. Desktop- und Community-
Kanäle unverändert.

## Origin-Alpha: Web-Mediensteuerung und Windows-Player (15.10.2026)

Release auf Basis `86de66006`, Quellcommit `4b695cdb2`: Tracker v532 und Desktop
1.6.14-alpha.2, Webcache v2072. Winamp-Gerät im Web-Audiomenü, verschiebbarer
Notenschlüssel, Zoom und gemeinsame Windows-Mediensteuerung über den
PIN-geprüften Relay-Pfad. Medienmetadaten sind kein Teil der GPS-Telemetrie;
Status nur bei offenem Gerät, lokale Zeitfortschreibung und 15-Sekunden-Anker.
Absenkung nutzt kurze, pro Audioclient getrennte Leases.

84 Node-Tests sowie Web-/Medien- und Winamp-Browsernachweise bestanden.
Bestehender Tracker-Interface-Selftest bestanden. Windows-x64-Runtime und
NSIS-Installer samt Blockmap gebaut; gepackte Medienquellen bytegleich geprüft.
Die native Windows-/Spotify-Abnahme erfolgt durch den Tester nach Alpha-Rollout.
EFB/Toolbar erhalten noch keine Medienoberfläche. Stable-Kanäle unverändert.
Beide Prereleases veröffentlicht und öffentliche Downloads von Runtime,
Installer, Blockmap und Alpha-Updatemetadaten bytegleich geprüft. Danach
Runtime-/Desktop-Alpha-Zeiger aktiviert; direkter Alpha-Installer-Link in der
Origin-Webapp. Prüfsummen unter [Windows Media Control](Windows%20Media%20Control.md).

## Windows-Mediensteuerung: minimaler Desktop-Kandidat (14.10.2026)

Lokale Web-Anbindung ergänzt: Audio-Menü aktiviert den verschiebbaren
Winamp-Notenschlüssel; Öffnen/Schließen wechselt zwischen Button und Gerät.
Eigene Layout-/Zoom-Präferenzen, unabhängig vom Hauptdesign. `media.control.v1`
wird nur mit konfiguriertem privaten Desktop-Medienkanal beworben. PIN-geprüfte
Web-Relay-Befehle mit Deduplizierung und Limits; der Desktop besitzt die einzige
native Player-/Lautstärkesteuerung. Loopback-Port/Token werden nur dem Kindprozess
mitgegeben, weder veröffentlicht noch in Befehlsargumente geschrieben.

Status wird nur bei sichtbarem geöffnetem Gerät angefordert: Änderung oder
15-Sekunden-Zeitanker, kein Eintrag in laufender GPS-Telemetrie. Web schreibt
Zeit/Fortschritt lokal fort. Kein Cover-/Audio-/Spektrumtransport. Absenksignale
laufen nur bei tatsächlich hörbarem Web-Audio; mehrere Audioclients haben eigene
kurze Leases. EFB-/Toolbar-Anbindung bleibt ein separater nächster Schritt.
Der erste lokale Testbuild wurde durch die veröffentlichte Alpha v532 mit
Desktop 1.6.14-alpha.2 abgelöst. Der temporäre Sonderstart wurde aus den Quellen
entfernt; neue Builds verwenden ausschließlich die reguläre Runtime-Verwaltung.
Windows-/Spotify-Feldprüfung weiterhin offen.

Auf Basis `86de66006` (frisch 0/0 gegen Origin) entsteht zuerst eine minimale
Windows-Player-Steuerung in der Tracker-Desktop-App. GSMTC bedient den externen
Player; Core Audio regelt dessen Anwendungslautstärke. Der bestehende Audioplayer
meldet den tatsächlichen Clipstart und das Ende über einen optionalen Callback.
Absenkung besitzt eine native Fünf-Sekunden-Lease, kurze Haltezeit und sanfte
Wiederherstellung. Missionsentscheidungen und Playback-Authority bleiben gleich.
Separate Medien-Designauswahl: später Winamp, iPod Classic und Retro-Taschenradio,
unabhängig vom App-Designpreset; aktuell ausschließlich minimal.
Kartentisch/EFB-/Tablet-Anbindung ist noch nicht Teil dieses Desktop-Kandidaten.
Native Windows-Abnahme offen; lokal gebaut, noch nicht veröffentlicht.
Vertrag, Grenzen und Prüfschritte: [Windows Media Control](Windows%20Media%20Control.md).

## Anzeigezeit: Simulator/Gerät und UTC/Lokal (13.10.2026, Alpha v531)

Basis `743c38ce7`, frisch gegen origin/main geprüft (0/0). Nutzer beauftragt
reine Anzeigeauswahl: Standard Simulator/UTC, bei fehlenden oder mehr als acht
Sekunden alten Sim-Zeitdaten automatisch Gerät/UTC, auch bei gewähltem Lokal.
Auswahl bleibt gespeichert und kehrt bei frischen Daten zur Simulatorzeit zurück.
Shared `display-clock.js` verwendet vorhandene absolute/local Sim-Telemetrie;
UTC als Tagesrest von ABSOLUTE TIME, Lokal als LOCAL TIME am Flugzeug. Gerät/Lokal
verwendet die Gerätezeitzone. Keine neue SimConnect-Abfrage oder Tracker.js-Änderung.
Uhranzeige und ETA in Web/EFB/Toolbar verwenden denselben Core. Keine
Extrapolation einer pausierten Sim-Uhr, keine Simrate-Multiplikation der ETE.
ETA-Basis und automatischer Fallback werden sichtbar gekennzeichnet.
Stoppuhr/Countdown, Missionszeitstempel, Detektoren, Voice und Wetter behalten
ihre vorhandenen Zeitgrundlagen. UTC-/Lokal-Uhren im Stoppuhrfenster verwenden
die gewählte Quelle; die zweite Uhr ist bei Fallback ausdrücklich UTC.
Telemetrie, Aktuell, Wegpunkt-Info und Route-Leiste sind unter Info Fenster
zusammengefasst. Info Fenster und Zeit verwenden wie Wetter eine geteilte
Kopfzeile mit separatem 42px-Pfeilknopf und identischem ausklappbarem Rahmen.
EFB/Toolbar speichern die zwei String-Einstellungen über den
bestehenden Anzeige-Konfigurationspfad; Web speichert lokal.
Tracker-hosted Assetrevision 53101, Web-Cache v2045; kein SDK-/Community-
Paket erforderlich. Validierung: 38 Uhr-/Sim-Telemetrie-/Anzeige-Konfigurations-/EFB-Assettests,
35 bestehende EFB-HTTP-/Map-Shell-Tests und Tracker-Interface-Selftest bestehen.
Browsernachweis mit echtem EFB-Host sowie Web-Menü, Quell-/Chrome-49-Assets:
Auswahlklicks, Mitternachts-ETA, Pause, Zeitsprung, Datenverlust/Fallback,
Wiederverbindung und Reload-Persistenz. 440px-Menü visuell geprüft.
Windows-x64-Cross-Build ohne Bytecode/public wie bei den vorherigen Releases.
Zwei fachlich unbeteiligte, durch die lokale Babel-Version abweichend erzeugte
Profile-/Navigation-Assets bleiben exakt auf dem Origin-Basisstand.
Alpha-Release v531 veröffentlicht, Quellstand `7d154e426`. Upload und
öffentlicher Download bytegleich geprüft: 173792686 Bytes, SHA-256
`28cdcbb41e633f6cacfe138b9d26282effc1760691d91b652fc5babc03fa1a78`. Alpha-Zeiger auf dieses Artefakt aktiviert.
Stable und EFB-/Toolbar-Community-Pakete bleiben unverändert. Nutzer:
Alpha-Tracker aktualisieren/neustarten, Webapp und EFB neu laden.
Realer MSFS-Feldnachweis bleibt offen.

# EFB-/Toolbar-Panel-Entwicklungsplan

## Freigegebene Radio-Webfassung in Tracker, Toolbar und EFB: Alpha v529 (13.10.2026)

Nutzer übernimmt die Webabnahme ausdrücklich für Tracker/Toolbar/EFB. Shared-
Asset-Sync übernimmt die geprüften Rootquellen unverändert: tatsächliche
Routenschnitte und erste Begegnung, Sektorgruppierung, separate CTR/ATIS,
aktuelle Flugzeugdistanz mit dünner nordorientierter SVG-Nadel, Lupen im
Namenkopf bei voller Frequenzbreite, Live-Routenänderungen und gegen Altantworten
abgesicherte Funkfeuerlisten. Legacy-ATIS-Cache wird aus Quelldaten korrigiert;
fehlgeschlagene Neukennzeichnung erhält gespeicherte Frequenzen. Große
Aktualisieren-Buttons entfallen. Einheitensuffixe nur beim Import entfernen;
Sim-Intents bleiben validiert. Keine zentralen Missions-/Warnungsänderungen.
Tracker v529, EFB-Webassetrevision 52901, Webcache v2041. Beide nativen Oberflächen
laden die Tracker-gehostete Shared-UI; kein neues SDK-/Community-Paket nötig.
92 Node-Tests, Browserklicks mit Quell-/Build-Assets einschließlich Live-Distanz,
Routenwechsel und ATIS, NAVCOM mit/ohne MutationObserver sowie gepackter
Missionsprozess bestehen. Windows-x64 gebaut; sieben enthaltene Quellen/Assets
bytegleich geprüft. Stable unverändert; reale MSFS-/VR-Abnahme bleibt nach
Alpha-Rollout offen.


## Radio-Webabnahme: aktuelle Distanz und Zielpfeil (13.10.2026)

Start/Ziel, Flugplätze entlang der Route und Funkfeuer zeigen rechts neben dem
Namen die aktuelle Entfernung vom Flugzeug und einen kompakten SVG-Zielpfeil.
Nordorientierte Peilung, Norden oben; kein instrumentengleicher magnetischer
Kompass und keine Kurs-/Heading-Drehung. Vorhandene navBetween-/fmtNm-Logik,
frische lastLiveGpsPos; fehlende/veraltete Position zeigt – NM ohne Pfeil.
Ein-Sekunden-Update ersetzt nur Distanztext/Rotation, behält Namen, DOM-Knoten,
Scroll und Frequenz-/Kontextmenüs. Routenabstand bleibt separat gekennzeichnet.
Quell-Browserseite prüft Bewegung, Pfeil, Positionsverlust und Knotenidentität,
zusätzlich bestehende ATIS-/Lupen-/NAVCOM-/Routenwechsel-Nachweise.
Nutzer präzisiert den Zielpfeil: dünne Liniennadel mit kleiner offener Spitze
statt gefüllter Fläche. Luftraum-Lupe rechts im Namenkopf; darunter Frequenzzeilen über die volle
Kartenbreite. Nur Webapp (Cache v2040), Tracker/EFB weiterhin v528
bis zur Nutzerfreigabe.


## Radio-Webabnahme: ATIS, SVG-Lupen und Routenänderungen (13.10.2026)

Gespeicherte Alt-Frequenzlisten behalten „Information“ für früher als ATIS
importierte Felder. Der Import speichert jetzt Typ, Originalname und Labelversion;
Radio lädt mehrdeutige alte Information-Labels aus der Quelle nach. Echte INFO
bleibt Information; keine Umbenennung anhand der Frequenzzahl. Start/Ziel und
CTR warten auf diesen Import, späte Flughafenantworten aktualisieren die Liste.
Lupen verwenden direkt eingebettete SVG-Geometrie mit expliziten Abmessungen;
der leere CSS-Pseudoelement-Träger entfällt. Klickfläche bleibt 48×48 Pixel.
Das offene Radio-Menü erkennt geänderte Routenkoordinaten innerhalb einer
Sekunde und lädt neu. Controller-/Routenschlüssel verhindern Commit und Cleanup
verspäteter Altantworten. Funkfeuerabstand bezieht die gesamten Routenlegs ein,
statt nur Wegpunkte zu messen; dasselbe gilt für die nahe Radio-Flugplatzliste.
Navaids nutzen die vorhandene Aviation-Abfrage; die Zehn-Einträge-Grenze entfällt.
COM/NAV/ADF-fähige Funkfeuer bleiben sichtbar, TACAN/reines DME ausgeschlossen.
Keine zentralen Missions-/Warnungs-/Klassifikationsänderungen.
20 Node-Tests inklusive alter Cacheliste, Legabstand, verspäteter Altantwort
und Erhalt gespeicherter Frequenzen bei fehlgeschlagener Label-Neuladung
bestehen. Browsernachweis: ATIS bei CTR, SVG-Lupen, echter Frequenz-/Kartenklick,
Radio bleibt offen während Route über Test-Funkfeuer gezogen und wieder entfernt
wird; Anzeige lädt jeweils automatisch nach. Schmale Ansicht visuell geprüft.
Ausschließlich Webapp-Update (Cache v2037). Tracker/EFB bleiben v528/52801;
Tracker-Build erst nach ausdrücklicher Layout-Freigabe des Nutzers.


## Radio-Routenfolge: zuerst Webapp-Abnahme (13.10.2026)

Nutzer korrigiert die v528-Radioauswahl: nur tatsächlich von der Routenlinie
berührte/geschnittene Lufträume, Reihenfolge nach erster Begegnung statt Typ.
Der Radio-Renderer prüft Polygon-/MultiPolygon-Ringe gegen alle Routenlegs;
kleine Zwischenräume, Start innerhalb, Löcher und umgekehrte Route berücksichtigt.
Die Flächenabfrage bleibt Datenquelle, aber ihre ungeschnittenen Treffer werden
vor der Radio-Aufbereitung ausgeschlossen. Zusammengehörende gleichnamige
C-/D-Sektoren mit gleicher Frequenzzuordnung bleiben zusammengefasst und
verwenden die früheste Begegnung; CTR/HX-CTR separat mit allen Frequenzen und
verfügbarer ATIS. Die 18-Zeilen-Grenze entfällt, damit spätere Treffer sichtbar
bleiben. Anzeige ohne MHz/kHz-Suffix, Intent weiter strikt validiert.
Nur Radio-UI-Geometrie; zentrale Warnungsauswahl/Profil/Missionen unverändert.
Neun Radio-Tests inklusive dünner Kreuzung, Löcher, MultiPolygon, Routenknick,
Gegenrichtung, Gruppierung/CTR und späteren Treffern bestehen; Quell-Browserseite
mit tatsächlichem Frequenz-/Lupenklick und ausgeschlossenen Nachbarsektoren
geprüft. Schmale Vorschau visuell geprüft.
Auf ausdrücklichen Nutzerwunsch ausschließlich Webapp auf Origin veröffentlicht
(Cache v2036). Tracker und EFB-Assets bleiben auf v528/52801. Erst nach seiner
Layout-Freigabe Assets synchronisieren, Tracker bauen und Alpha veröffentlichen.


## HX-Radiofelder, Lupen und Werkzeugkopf, Alpha v528 (13.10.2026)

Tester bestätigt gleiche Route und Tracker v527: HX-Zeilen Lahr/Offenburg fehlen
in der Webapp; EFB zeigt Werte mit MHz-Suffix als unbedienbaren Text. Der Radio-
Renderer trennt jetzt den passenden Anzeige-Suffix vom validierten COM/NAV/ADF-
Intent; falsche Einheiten und ungültige Kanäle bleiben unbedienbar. XPDR bleibt
strikt vierstellig. Die gemeinsame Radioansicht lädt dieselbe Routenumgebung
(10-NM-Rand, bestehende aviation/resource-Abfrage) in App und EFB, statt nur die
unterschiedlichen Warnungs-/Profilvorauswahlen zu übernehmen. Vorbereitung über
den bestehenden Core-Vertrag; keine Änderung an Klassifikation, Warnungsauswahl,
Profil oder Missionszustand. Flughafen-Fallback und ATIS bleiben UI-Ergänzungen.
Radio-eigene Sektoren lassen sich unabhängig von der Warnungsindexliste auf der
Karte markieren. Lupen sind CSS-Geometrie statt schwer lesbarem Emoji, mit
kontrastreichem Rahmen und 48×48-Pixel-Klickfläche. Große Aktualisieren-Buttons
im gemeinsamen Werkzeugkopf entfallen; Laden beim Öffnen und bestehende
Snapshot-/Datenupdates bleiben bestehen. Leermeldung verweist auf automatisches
Laden. Assetrevision 52801; kein neues Community-Paket, Stable unverändert.
Browsernachweis mit Quell-/Build-Dateien: vier HX-Frequenzen einschließlich MHz,
identische Daten trotz leerer Warnungsliste, echter COM-Klick, Lupenklick auf
Radio-Sektor, Mindest-Hitbox, kein Aktualisieren-Button; schmale Ansicht visuell
geprüft. 84 Node-Tests, NAVCOM mit/ohne MutationObserver und gepackter
Missionsprozess bestehen. Windows-x64 mit sieben bytegleich geprüften
Quellen/Assets gebaut. Simulator-/VR-Nachtest
bleibt nach Alpha-Rollout offen.


## Startplatz in der Next-WPT-Vorschau (13.10.2026)

Der erste Routenpunkt zeigt beim Zurueckblaettern dieselben Pistenlinien und
Frequenzfelder wie der Zielplatz. Gemeinsames GARadioTuningCore-Markup nutzt
die vorhandene NAVCOM-Klickfunktion auch am Startplatz. Eine manuelle
Auswahl von Punkt 0 bleibt in Startplatznaehe erhalten, statt sofort
automatisch zum naechsten Punkt zu wechseln. Ab Punkt 1 bleibt die bisherige
Navigationsfortschaltung unveraendert. Nur passende Start-/Zielplaetze
qualifizieren; Zwischenpunkte behalten die bisherige Darstellung.
Nachweis: Quell- und generierte EFB-Seite mit echten Zurueck-/Weiter-Klicks,
Startplatz bei 0 NM, weiterer Telemetrie und COM1-Aktiv-Frequenzklick geprueft.
6 Navigations- und 22 EFB-Node-Tests bestehen; Screenshot geprueft.
Alpha-v525-Rollout vom Nutzer beauftragt, Basis Origin v524.
EFB-Assetrevision 52501, kein neues Community-Paket erforderlich.
Release-Tag v525 / Quellcommit 7de516904. Upload und oeffentlicher Download
bytegleich zum Windows-x64-Build: 173878937 Bytes, SHA-256
ea06bbe917e58de7f9e4567e4f713a216c3b853585813a80b1ec237243ec1d53.
Alpha-Aktivierung mit App-Cache v2030; realer MSFS-/VR-Nachtest offen.

## NAVCOM EFB-Kompatibilität, Alpha v524, 12.10.2026

Tester meldet in v523 alle Frequenzen ohne Klick/Unterstreichung. Öffentliche
v523-EXE enthält die unveränderten NAVCOM-Assets; kein fehlender Release-Inhalt.
Ohne MutationObserver reproduziert die bisherige UI einen Initialisierungsabbruch.
Der genaue Coherent-Feldfehler ist noch nicht durch ein Testerlog bestätigt.
Bedienung wird jetzt unabhängig vom optionalen Observer installiert; ohne ihn
aktualisiert ein 500-ms-Fallback dynamische Felder. EFB-Frequenzen bekommen
zusätzlich direkte DOM-onclick-Handler. Maus/Touch-Gesten verhindern Drag/Dismiss
auf Eltern, ohne die native Klickerzeugung abzubrechen. Textknoten werden erkannt.
Unterstreichung verwendet eine kompatible Basis mit optionalem dotted-Stil.
`navcom-ready` meldet Modus, Eingabebindung und Observer-Verfügbarkeit im EFB-Log.
Echte EFB-Browserseite mit/ohne Observer geprüft: AUS, direkte und zweistufige
Übernahme, COM/NAV/ADF/XPDR, dynamische Felder, Banner, feste Zeilen, Skalierung
50–300 Prozent; ursprüngliche Webapp-Quellen ebenfalls geprüft. 76 gezielte
Node-Tests plus acht Trainings-/Anzeige-Regressionen, Zielplatz-Browserklick
und gepackter Missionsprozess bestehen. Windows-x64-EXE enthält sechs geprüfte
Quellen/Assets bytegleich. Simulatorabnahme nach Alpha-Rollout bleibt offen.
Basis Origin v523; Assetrevision 52401, Web-Cache v2028. Keine Missions-, Trainings-
oder Flightplan-Änderung und kein neues Community-Paket; Stable bleibt unverändert.


## NAVCOM und Squawk-Übernahme, Alpha v522, 12.10.2026

Gezielt auf Origin v521 ergänzt: Anzeige-Menü AUS / Gerät 1 aktiv / Auswahl;
COM/NAV/ADF und Squawks in Kartenfenstern, Warnbannern, Seitenmenü, Nearest,
Flugplatzansichten, Telemetrie und Next WPT. Gerät → Aktiv/Standby behält
identische Zeilenpositionen; native EFB-Skalierung berücksichtigt.
Additive `radio.tuning.v1`, PIN-Relay und lokaler Cockpit-Tool-Intent;
ein SimConnect-Set-Event mit begrenztem Rücklesen. Modus/IDENT unverändert.
92 gezielte und 89 Trainings-/Anzeige-Regressionen, UI-/Zielplatztests,
Generatorchecks, voller Asset-Build und gepackter Missionsprozess bestanden.
Windows-x64 ohne Bytecode gebaut; realer MSFS-/Avioniknachtest offen.
Web-Cache v2025, EFB-Assets 52201. Kein neues natives Community-Paket;
Stable bleibt unverändert. Vertrag: [NAVCOM Frequency Tuning](NAVCOM%20Frequency%20Tuning.md).


## Missionsseite ohne Aktualisieren-Button, Alpha v521, 12.10.2026

Der gemeinsame Werkzeugkopf blendet Aktualisieren auf der Missionsseite aus.
Der Button zeichnete nur den vorhandenen Snapshot neu; der automatische
Tracker-Abgleich bleibt unverändert. Andere Werkzeuge behalten den Button.
Tracker-Webassets 52101, Web-Cache v2024; kein neues Community-Paket erforderlich.


## Zeitpaket-Identität und Voice-Ausgabe, Alpha v519, 12.10.2026

Testerlog enthält 811 clock_packet_identity_invalid und keine gültige Zeit.
Die bisherige Prüfung verlangte die Objekt-ID 0 in Antworten. Diese ist der
USER-Selektor der Anfrage; konkrete Nutzerflugzeug-IDs sind in Antworten gültig.
Zeitabfrage bleibt isoliert und an Request/Definition 210 gebunden. Antworten
müssen eine nichtnegative Objekt-ID, drei FLOAT64-Werte, genau 24 Bytes und,
wenn geliefert, Single-Object entryNumber/outOf=1 enthalten. Werte und Frische
bleiben geprüft. SIM_ENV_CLOCK_SOURCE enthält nun die tatsächlich empfangene
Identität und Paketgröße. Die Slew-Abfrage bleibt in diesem gezielten Fix unberührt.
Regression mit echtem node-simconnect-Decoder und Objekt-ID 1 reproduziert die
bisherige Ablehnung und prüft danach einen erkannten Zwei-Stunden-Zeitsprung.
Die exakten fehlerhaften Paketfelder fehlen im alten Feldlog; Simulatorabnahme offen.

Wetter reagierte im Feldlog auf 16,5 -> 4,7 Grad; Job angefordert und Playback
als completed bestätigt. SIM_ENV_VOICE_TEXT protokolliert nur für Wetter-/Zeitjobs
den aufgelösten gesprochenen Text, Sprecher und Effect-ID. SIM_ENV_VOICE_PLAYBACK
verknüpft Claim, Freigabe und Ergebnis mit Audioclient und gewähltem Gerät.
Keine Prompts, Keys oder zusätzliche KI-Anfragen. Diagnose landet in beiden Logs.
Trigger, Audiogerätewahl und Playback-Gates unverändert. Kein neues EFB-Paket.
111 gezielte Tests bestehen; gepackter ARM64-Missionsprozess startet und beendet
seinen Worker erfolgreich. Weitere 26 Tests des integrierten v518-Stands bestehen.
Windows-x64 gebaut und öffentliche EXE bytegleich geprüft: 173778146 Bytes,
SHA-256 fd82fd1771b3961fcd89a55e914c45ea58448319a2d2490511b6279f74d930bf.
Alpha v519 veröffentlicht; Stable unverändert. Windows/MSFS-Hör- und Zeittest bleiben offen.


## Zielplatz im Next-WPT-Fenster (11.10.2026)

App, EFB und Toolbar verwenden dieselbe Anzeige der Zielplatzdaten aus
`checklists.js`. Nur der angezeigte letzte Routenpunkt mit passendem
Ziel-ICAO und passendem Wegpunktnamen oder Zielkoordinaten erweitert Next WPT um Pistenpaare, duenne
nordorientierte Achsen wie in Nearest und einzelne Frequenzen. Die Linien
bleiben eine Naeherung aus der Pistennummer. Enroute-Wegpunkte und Routen
ohne Zielplatz behalten ihre bisherige Darstellung. Bestehende Platzabfragen
laden fehlende Daten, pro Datentyp/ICAO begrenzt auf den vorhandenen
Vier-Minuten-Cachezeitraum. Spaete Antworten rendern nur die dann aktuelle
Auswahl; identische Telemetrie ersetzt den Detail-DOM nicht. Keine Aenderung
an Navigationsfortschaltung, Missionslogik oder Tracker-Protokoll.
Geprueft: Browser mit Quell-/Build-Dateien, Ziel-/Nichtziel-Umschaltung,
fehlende Daten, spaete Frequenzantwort, identische DOM-Knoten bei 20 Polls,
schmale/weite Viewports und Screenshot. 22 EFB-Node-Tests, bestehende
Interface-Regressionspruefung und originale App-Telemetriefunktion bestehen.
Alpha-v517-Rollout vom Nutzer fuer App, EFB und Tracker beauftragt.
Basis ist der aktuelle Alpha-v516-Hotfix; EFB-Web-Assetrevision
51701. Kein neues SDK-/Community-Paket erforderlich, da ausschliesslich
die Tracker-gehostete gemeinsame Oberflaeche erweitert wird.
Release-Tag v517: 11e8c4040; Quellpush nach Kanalabgleich: 20f14fa57.
Oeffentlicher Download exakt buildgleich: 173778617 Bytes, SHA-256
fa906f257b83f543abfd3ad77fa7d49059219c7babd5621c10d73cf1aa4f34ed.
Alpha-Kanalaktivierung mit Web-Cache v2016; gemeinsames EFB-Asset 51701.
Realer Simulator-/VR-Nachtest bleibt offen.



## Platz-Kachel-Compositing (11.10.2026, Alpha v514)

Die Testeraufnahme zeigt einen kurzen schwarzen Kachelaussetzer bei weiterhin
sichtbarem Platzmarker. Die gemeinsame Platz-Vorschau und vergroesserte
Platzkarte verwenden jetzt `mix-blend-mode: normal`, keinen geerbten Filter
und sichtbare Bildrueckseiten. Das entspricht der bestehenden Hauptkarten-
Korrektur im EFB-Host: dessen `#map`-Selektor hatte die weiteren Leaflet-Karten
nicht erfasst; dort blieb Leaflets `plus-lighter` aktiv. VFR-Ebenen behalten
ihre eigene Opacity, Kachelquellen und fachliche Daten bleiben unveraendert.
Browser-Regressionspruefung kontrolliert beide Karten mit geladenen Testkacheln,
Quell-/Build-CSS sowie die Kachel-DOM-Identitaet bei wiederholten Updates.
22 EFB-Node-Tests und die Interface-Regressionspruefung bestehen.
Release-Assetrevision 51401, Web-Cache v2009 (Quellpush), v2010 (Aktivierung). Der reale Coherent-/
VR-Nachweis fuer diese konkrete Korrektur steht noch aus.
Alpha v514 ist als unveraenderlicher Release veroeffentlicht; oeffentlicher
Download und lokaler Build stimmen vollstaendig ueberein (173756451 Bytes,
SHA-256 a94b225af0a79eac7b8020ed4583138b0ccfc0a708b5c46e2b8d44b6aa9df48f).
Der Alpha-Kanal wird auf dieses Artefakt aktiviert.

## VR-Bedienung und Nearest-Platzdaten (11.10.2026, Alpha v513)

Isolierter Worktree `efb-vr-nearest`, Basis `origin/main` 3905fadc6 (Alpha v512).
Die gemeinsame Seitenmenue-UI schliesst nach 45 Sekunden ohne Bedienung.
Klicks, Scrollen und Eingaben erneuern die Frist; eine aktiv fokussierte Eingabe
wird nicht weggenommen. Die Pin-Schaltflaeche haelt das gesamte Seitenmenue
bis zum manuellen Schliessen offen, ein neues Oeffnen beginnt ungepinnt.
Die vergroesserte Platzkarte zaehlt als Bedienung desselben Menues und wird
beim Menueschliessen ebenfalls entfernt. Breite Schliessen-Buttons mit
mindestens 42 px Hoehe ersetzen die kleinen X-Ziele im Seitenmenue und
in der vergroesserten Platzkarte. Frequenz-/Luftraumhinweise verschwinden
unabhaengig voneinander nach 45 Sekunden; Audio und fachliche Warnregeln
bleiben unveraendert. Bestaetigungsdialoge werden nicht automatisch beantwortet.

Platz und Platz Info zeigen Karte, Frequenzen, Pisten, Koordinaten/Platzhoehe
und Wetter in dieser Reihenfolge. Antworten der vorhandenen Datenabrufe
aktualisieren die Textbloecke bei ihrem tatsaechlichen Abschluss. Identische
Platz-Updates ersetzen weder Leaflet-Container noch Karte oder Wetterwidget;
Kachel-Fade und Zoomanimation sind fuer die Platzkarte abgeschaltet.
Das adressiert einen konkreten Renderpfad, ist aber kein MSFS-/VR-Nachweis
fuer die vom Tester beobachtete Ursache.

Nearest verwendet nach Testerfeedback 22 px fuer Platznamen, 20 px fuer
Pisten/Frequenzen und 16 px fuer Entfernung/Kurs (jeweils vor gemeinsamer
UI-Skalierung). Die Regeln sind auf Nearest begrenzt und werden ueber das
gemeinsame App-CSS auch in EFB und Toolbar ausgeliefert. Die Textflaeche
nutzt die gesamte Zeilenbreite; Pisten stehen links, Frequenzen rechts.
Pisten und Frequenzen stehen jeweils einzeln untereinander in ihrer Spalte;
Flex-Wrapping stellt bei geringer logischer Breite die Spalten untereinander.

Nearest behaelt die Pisten/Frequenzen aus seiner bestehenden Flughafenantwort
in der UI-Projektion. Jeder Eintrag zeigt direkt Pistenpaare, je eine duenne
Linie ohne SVG-Labels und die verfuegbaren Frequenzen. Die Linie ist nordorientiert
und stellt die aus der Pistennummer abgeleitete magnetische Achse naeherungsweise
dar; sie ist keine vermessene Pisten-Geometrie. Parallele Pisten behalten L/R/C,
mehrere Pisten erhalten eigene Linien. Fehlende oder nicht numerische
Pistendaten erzeugen keine erfundene Linie. Vorhandene App-Caches sind ein
Darstellungsfallback. Keine neuen Einzelabfragen pro Nearest-Platz, kein
Protokoll-/Missionsregelwechsel.

Pruefung: 38 Node-Tests inklusive Coherent-Syntax, Warnhinweis-Ablauf und
Cockpit-Control bestehen; bestehende Interface-Regressionspruefung besteht.
`tools/efb-vr-nearest-ui-selftest.cjs` prueft echte Browserklicks fuer Quellcode
und generierte Assets, drei Viewports, 100/150/200/300-Prozent-Skalierung,
Karten-DOM-/Leaflet-Identitaet, Textaktualisierung, Datenreihenfolge, Linien-
Geometrie, fehlende Pisten, Pin/Unpin, Scroll-Inaktivitaet und Eingabefokus.
Der Test verwendet eine kontrollierte 45-Sekunden-Uhr und blockiert externe
Netzwerkzugriffe; echte Kachelverfuegbarkeit und Coherent/VR bleiben offen.
Screenshots von Platz und Nearest wurden visuell geprueft.

Alpha-Release v513 (11.10.2026): Quellcommit/Tag
`d16ef13dd5eca019d1ecb52e1cbed6edaa4403af`, Assetrevision `51301`,
Quellpush mit Web-Cache v2007; Alpha-Kanalaktivierung mit Web-Cache v2008.
Der Nutzer hat den Alpha-/Origin-Release ausdruecklich beauftragt.
GitHub-Upload und oeffentlicher Download sind in Dateigroesse und SHA-256
exakt gleich zum geprueften Build. Alpha verweist auf dieses unveraenderliche
Artefakt: https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v513 .
Stable-Kanaldateien bleiben unveraendert; der MSFS-/VR-Feldtest folgt.
Windows-x64-Build (pkg 6.18.1/Node18 ohne Bytecode) erfolgreich: 173756096
Bytes, SHA-256 3819ecd741e61dc64df2812d14f58cc68bd3bdebeec0e5e407a8a3a05e810dc4.
PE-AMD64-Header, v513 und neun exakt eingebettete UI-Quelldateien geprueft. Das vorhandene
Community-Paket bleibt kompatibel, da keine Parent-/SDK-Datei geaendert wurde.


## Annahme ohne laufenden Tracker (08.10.2026)

Eine offene Relay-Verbindung ohne identifizierten Tracker blockiert Annahme und Clear nicht. Cloud-Missionskontrolle bleibt dauerhaft und revisionsgesichert; der vorhandene Tracker-Abgleich bereinigt beim späteren Start den alten Lauf vor dem Laden des neuen. Ein bestätigter aktiver Tracker wird weiterhin sofort beendet. Keine Tracker-/SDK-Änderung erforderlich.

## Vollständiger Missionstext, Alpha v503 (08.10.2026)

Die Tracker-Projektion des EFB-/Toolbar-Missionstextes besitzt kein 6000-Zeichen-Limit mehr. Die aufklappbare Vorschau bleibt bestehen und enthält den vollständigen Text. Textbereinigung für HTML/Steuerzeichen und technische Paketlimits bleiben erhalten. Web-Asset-Revision 50301 liefert die vollständige Writer-Diagnose. Kein SDK-Paket oder neues Protokoll erforderlich; Tracker-EXE neu bauen und als Alpha veröffentlichen.

## Lokaler Missionsentwurf vor Cloud-/Tracker-Ersatz (08.10.2026, vorbereitet)

Die App trennt Vorschau und angenommenen Auftrag. Generieren verändert den EFB-/
Toolbar-Auftrag nicht; Hintergrund-Snapshots und externe Restores sind während
der Vorschau gesperrt. Akzeptieren liest Cloud + frischen Relay-Snapshot,
beendet einen alten Lauf mit bestehendem Abort-ACK und veröffentlicht Mission
und geplanten Tracker-Seed revisionsgesichert. „Mission beginnen“ bleibt separat.
Ablehnen lädt den angenommenen Stand zurück. Clear nutzt denselben bestätigten
Ablauf. Kein neues Tracker-/EFB-Protokoll und kein SDK-Paket für diese Änderung.
Die frühere Konflikt-Auswahl lokal/geteilt wird durch diese explizite Annahme ersetzt.
Code-/Browserprüfungen ersetzen keine Mehrgeräte-/MSFS-Abnahme nach Auslieferung.

## Zeitquelle und Wetter-Messdiagnose, Tracker v499, 08.10.2026

Feldlog v496 meldete ABSOLUTE TIME=1, LOCAL TIME=0 und keinen Zeitsprung.
Die Ursache im optionalen Sammelpaket ist noch nicht im Simulator bewiesen.
Zeit und Simrate kommen jetzt aus einer separaten FLOAT64-Abfrage (ID 210),
mit Identitäts-/24-Byte-Prüfung, Werteprüfung und 2,5-Sekunden-Frischegrenze.
Fehlerhafte/veraltete Pakete liefern keine Zeit statt Sammelpaket-Fallback.
SIM_ENV_CLOCK_SOURCE protokolliert Quellenstatus und Abweichung zum alten Paket.
Das offene EFB allein unterbricht die globale Zeitdiagnose nicht mehr.

SIM_ENV_WEATHER dokumentiert Presetwechsel auch über kurze unavailable-Lücken,
Vorher-/Nachher-Messwerte, Schwellen und Messbefund nach 0/3/10/40 Sekunden.
SIM_ENV_VOICE enthält zusätzlich Werte, Stabilität, Pax-/Aktivitätsgates und
Zeitsprungdaten. Beide Diagnosen erzeugen selbst keine Voice-Effekte.
Trigger, Cooldown und Missionsverträge unverändert. Kein neues EFB-Paket.
Validierung: 78 gezielte Node-Tests bestanden; gepackter ARM64-Missionsprozess
startet und beendet seinen Worker erfolgreich. Windows-PE-x64 gebaut; fünf
betroffene eingebettete Quellen exakt geprüft. Windows/MSFS-Abnahme offen. Alpha v499 veröffentlicht; öffentlicher Download
bytegleich geprüft (173678728 Bytes, SHA-256
12d6d9bfbfd2dafbdc301885092af6c7836ef999e608276b56d8d462be95162c).
Die zwischenzeitlichen v498-Skalierungsdiagnosen bleiben enthalten; ihre zehn
gezielten Tests bestehen zusätzlich. Stable-Kanal unverändert.

Simulatorabnahme: aktive Mission mit bestätigtem Boarding; Zeit um >60 Minuten
ändern, Menü schließen und einige Sekunden warten. Wetter deutlich ändern,
nach Rückkehr mindestens 45 Sekunden warten und beide Logs einsenden.


## Umgebungsdiagnose: Logger-Scope korrigiert, Alpha v495, 08.10.2026

v493/v494 initialisierten die Umgebungsdiagnose außerhalb des Hauptprozess-Blocks,
während `debugLog` innerhalb dieses Blocks definiert ist. Der erste Diagnoseeintrag
warf `ReferenceError: debugLog is not defined`; jeder SimConnect-Telemetrie-Tick
brach vor der Weitergabe ab, obwohl Prozess und Simulatorverbindung weiterliefen.
Die Diagnose wird jetzt im Hauptprozess nach `debugLog` angelegt und erhält dessen
Funktionsreferenz direkt. Der Mission-Worker initialisiert diese Diagnose nicht.
Ein Regressionstest führt die echten Logger-Deklarationen in ihren originalen
Entry-Point-Scopes aus: initialer Wetter-/Zeiteintrag und Zeitsprung erreichen
Debug- und Missionstestlog. Der Fehler wurde vor dem Fix reproduziert. Eine neue
Windows-EXE ist erforderlich; die Simulatorabnahme bleibt offen.

## Umgebungsdiagnose, Alpha v493 / Web v1965, 08.10.2026

Tracker protokolliert initialen/frischen/fehlenden Wetterpreset und Wechsel sowie initiale Simulatorzeit und Sprünge über 60 Minuten (normaler Ablauf und Simrate abgezogen), auch ohne Mission. Keine Tick-Protokollierung. SIM_ENV_VOICE dokumentiert angeforderte Reaktionen und wechselnde Wartegründe bei ausstehenden Triggern. Empfang bestätigt keinen abgespielten Kommentar. Kein neues EFB-Paket nötig; Tracker v493 neu gebaut; Simulatorabnahme bleibt offen.

Writer V5 erhält begrenzte, schlüsselbereinigte Request-Diagnosen (Modell, Fehler, Parsemodus, Versuche). Bush-Aufträge ohne Writer-Story scheitern sichtbar statt generischen Ersatz-Pax anzulegen; vorhandene Bush-Personas bleiben bei erneuter Profilierung erhalten. APT-Fallback unverändert. Keine automatische zusätzliche KI-Anfrage. Zielhöhen-Diskrepanz bei 1DA separat offen.

## Bush-Missionsübergabe: Alpha-Web v1962, 08.10.2026

Der reale App-Anflugkontext erbte die Kennung des Abschiedskontexts. Die strenge
Bush-Validierung lehnte dadurch mit `bush_voice_context_invalid` den ganzen Seed
ab; Cloud-Profil und Tracker enthielten keine geplante Mission, während die App
ihren lokalen Startbutton zeigte. Der Anflug-Builder setzt jetzt explizit seine
Kennung und Version; der Abschiedskontext bleibt unverändert. Die Preflight-
Snapshot-Zulassung enthält außerdem den bereits migrierten `bush_pickup`-Adapter
(für die bestehenden Bush-Rezepte), ohne SAR-Heli freizuschalten.

Integration verwendet echte App-Voice-/Seed-Builder, Tracker-Cloud-Validierung,
Execution-Replay und den gemeinsamen EFB-/Toolbar-Bannerrenderer. Der geplante
Tracker-Stand bietet `prepare_mission` und zeigt „Mission beginnen“; die noch
nicht geladene Cloud-Mission bietet zuerst „Neue Mission laden“. Tests behalten
APT/POI- und nicht migrierte Grenzen bei. Freigegeben für Alpha-Web v1962; Tracker v491 und EFB 0.4.23 bleiben erhalten.
Windows/MSFS-Abnahme folgt nach Auslieferung.


## EFB-SDK 0.4.22: Alpha-Feldtest vor Simulatorabnahme (07.10.2026)

Der Nutzer bestätigt, dass die Abnahme erst nach Auslieferung möglich ist, und
gibt die EFB-Alpha-Regeländerung ausdrücklich frei. Nach offiziellem SDK-Build,
technischer Paketvalidierung, öffentlicher Veröffentlichung und Download-/Hash-
Prüfung darf Alpha für diesen Feldtest aktiviert werden. Simulatorabnahme bleibt
offen und wird anschließend durchgeführt; Stable-Promotion folgt erst nach
erfolgreicher Abnahme. Paket 0.4.22 enthält die optionale native Wetter-Preset-
Erkennung; Tracker v490 ist bereits auf Alpha verfügbar. SDK-Archiv unverändert:
443663 Bytes, SHA-256 363dd5301f29b877d4d613d086f02c7b878182e97b44bd38c97e2bc10d1dc429.

## Vollstaendige EFB-UI-Skalierung, Windows-Kandidat auf Alpha v477 (05.10.2026)

Gemeinsamer Root-Transform skaliert Texte, Controls, Hitboxen, Menues und Profilcanvas zusammen. Benutzerwert 90–300 %, Reset 100 %. Physisches Tablet und unbekannte Hosts haben Basis 1; bestaetigte Popout-/Toolbar-Hosts in VR erhalten fuer den Feldtest Basis 2. Keine DPR-/Headset-Heuristik. SDK PanelInfo.is2D (get/sub) meldet physisch/popout ueber denselben geprueften iframe-Channel wie VR; Lebenszyklus bereinigt Subscription und Polling. Hostwechsel laden das iframe nicht neu.

Config efbDisplay behaelt kompatible fontScale2d/fontScaleVr und markiert einmalige Migration mit uiScaleVersion:1. Gespeichert wird nur der Benutzerwert, nie der effektive Hostfaktor. Rootbreite/-hoehe und ausgelieferte CSS-Viewport-Einheiten verwenden den logischen Viewport. Einzelne DOM-Fontmessungen und parallele Profil-/Controlmultiplikatoren entfallen. Drag-/Menuekoordinaten werden in Layoutpixel umgerechnet; Leaflet behaelt seine eigene Rechteckumrechnung und geografischen Zoom.

Native Toolbar-Schliessen/Minimieren-Korrektur ist enthalten. EFB-Paketversion 0.4.18 ist nur ein lokaler Kandidat. Typpruefung, App-Bundle und Browser-/Node-Nachweise vorhanden. Offizieller SDK-1.7.2-Paketbau erfolgreich: 0 SDK-Fehler, 20 Layout-Eintraege, 19 Payload-Quellhashes und 22 ZIP-Dateien geprueft. Reales Coherent/Quest-3/Pimax-Testing steht aus. Quellen-Handoff in OneDrive: VFR-Multitool-Full-UI-Scale-Result-2026-10-05. Hauptagent muss auf aktuelle Alpha integrieren, frische Tracker-EXE erzeugen und das validierte SDK-0.4.18-ZIP gemeinsam testen. Keine Kanalumschaltung/Installation durch diesen Kandidaten.


## APT Reporter, Alpha Web v1918 / Tracker v472, 05.10.2026

Reportertransfer nutzt bestehendes APT-Rezept und Tracker-Authority. Eigene Ausrüstung bleibt beim einzelnen Reporter; optionale Abholung und Rückflug verwenden den vorhandenen Charter-Folgeauftrag. Reporter-Routenansagen samt History und besetztem Rückflugabschnitt werden über die bestehenden Voice-Effekte projiziert; keine neue EFB-Zustandsmaschine. Tracker-Neubau enthält die narrativen Module. EFB-Community-Package unverändert. Gemini-Textproben und automatisierte Integrationsprüfungen ersetzen keinen Windows/MSFS- oder Audio-Feldtest.


## Geplante APT-Patientenverlegung, Alpha Web v1916 / Tracker v471, 05.10.2026

Standard-APT-Rezept bleibt Tracker-authoritativ. Zwei PAX (sitzender Patient und medizinische Begleitung) werden als bestehendes Gruppenmanifest projiziert; keine neue EFB-Zustandsmaschine. Medizinische Begleitung ist Voice-Persona. Neues additives Capability `mission.scene.medical-group.v1` und explizites `groupVehicleKind:medical` erhalten Krankenwagen bei Boarding/Deboarding. Gewöhnliche Gruppen bleiben unverändert. Web-Sitzplatzprüfung und Auswahlannahme dürfen die Verlegung nicht auf einen PAX reduzieren. Tracker v471 enthält Group-Core und Relay-Capability. Reales Audio und Windows/MSFS-Feldtest bleiben offen. Bestehendes EFB-Package unverändert; die generische Gruppenprojektion wird weiterverwendet.

## Fire-Suchgebiet, lokaler Stand 04.10.2026

Gemeinsamer Kartenrenderer `mission-fire-search-map.js` zeigt einen roten, leicht unregelmäßigen Wachsstift-Suchkreis mit überlappendem Anfang/Ende und dessen Bezugspunkt in App und Tracker-Kartentisch. Der Tracker liefert ausschließlich öffentlichen Mittelpunkt und Vertragsradius; private Fundstellen bleiben verborgen. Overlay dient nur der Darstellung, ohne Missionsdetektor im UI. Bei Missionswechsel/Reset/Schließen wird es entfernt. Tracker-Build und MSFS-Feldtest stehen noch aus.

## Trainingsbanner, lokaler Folgestand 30.09.2026

Gemeinsames Banner in EFB und App bei Tracker-Authority: dynamische Kurs-/Höhenvorschau, Start über `training_ready`, Neustart und Abbruch über bestätigtes `training_abort`. Die Authority schreibt Ausgangswerte bei manueller Freigabe verbindlich fest. Bestandene Übungen bleiben erhalten; nach Erfolg verschwindet das Banner bis zur nächsten Einweisung. Kein neuer Intent und keine fachliche Zustandsmaschine im UI. Standalone-App-Parität und MSFS-Feldtest sind noch offen.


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


## Reset-Korrektur v423 (16.09.2026)

Expliziter Benutzer-Reset darf an Payload-Fehlern nicht haengen. Baseline-Restore
mit kurzen Lese-Fristen, danach einmal Standardstationen auf 0; Fehler sind
Warnungen. Ohne Sim-Verbindung wird Payload uebersprungen. Szenenbereinigung
und persistente Authority-Freigabe bleiben geprueft. Abgebrochene Payload-
Vorbereitung darf spaeter keine neue Beladung mehr schreiben. App wiederholt
nach bestaetigtem Tracker-Abbruch keine Payload-Bereinigung; Clear-all erzeugt
keinen zusaetzlichen Burst aus gespeicherten Szene-IDs. HTTP-Revisionskonflikte
liefern den aktuellen Snapshot direkt fuer den einmaligen Client-Retry.
Telemetrie-Revisionen waehrend eines bereits angenommenen Resets verhindern
nicht dessen Abschluss; Missions-/Run-Identitaet wird weiterhin geprueft.
Die allgemeinen EFB-Hauptschleifenverzoegerungen sind damit nicht als behoben
nachgewiesen. Payload-Timeouts enthalten Request-ID und tatsaechliche Dauer.


## Tracker v416: Komfort und konkrete Live-Hinweise (16.09.2026)

Komfort war bisher nur ein Seed-Wert. Originalfunktionen werden nun generiert
und im gemeinsamen Tracker-Telemetrieadapter fuer APT/POI ausgefuehrt. Persistenz
nutzt bestehende Checkpoints; kompakter Kontext-Getter vermeidet Kopieren des
Missionsbundles im Telemetriepfad. UI zeigt fehlende Wertung als unbekannt.
Cargo-Hinweise verwenden `taskItems` aus dem autoritativen Manifest; entladene
Pflichtausruestung wird erklaert, ihre Standalone-Semantik nicht veraendert.
Details und Tests: [v416](Tracker-v416-Release.md).


## Tracker v415: Live-Zeilen statt Missionsstart-Snapshot (16.09.2026)

Feldtest bestaetigt widerspruechliche Pflichtladungs- und Fortschrittszeilen.
`resumeBundle.efbMission` ist eine Briefing-Vorlage. Nicht nur der untere Cargo-
Block, sondern auch `progress`, `requirements`, POI-Feedback und Zielnavigation
muessen aus dem aktuellen Control projiziert werden. Pflichtladung gilt ebenso
fuer APT. Entladen ist nicht an Bord. Tests decken vorbereiteten Seed mit 0/2
und Live-Manifest mit 2/2, 39 % sowie 47 Sekunden Arbeitszeit ab.

Tracker erkannte im Feldlog den Arbeitsbereich; kein Beleg fuer eine Gate-Sperre.
Arbeitszeit aus dem Detektor anzeigen, nicht im EFB neu messen. Der entspannte
Modus halbiert weiterhin die Briefing-Dauer gemaess Original-App.
Luftraumbanner beruecksichtigt die gemessene, responsive Kopfzeile.
Details: [v415](Tracker-v415-Release.md). In-Sim-Test bleibt offen.


## Tracker v412: PAX und Cargo-Anzeige (16.09.2026)

Weiterer Nutzer-Feldtest: Mission abgeschlossen, Signatur korrekt, keine
vollstaendigen Abbrueche; verbleibende Stutters korrelieren mit dem Simulator.
Transport-Isolation vorerst nicht implementiert, Befund bleibt in Beobachtung.
Log bestaetigt `execution_finalized`, 0 Hash-Mismatches, alle 27 Effekte fertig.
Der Legacy-Shadow-Drift beim Restore ist kein Nachweis fehlgeschlagener Ausfuehrung.

PAX zeigt ein sichtbares NEU-Badge, bis die Nachricht gelesen wird. Button per
Pointer verschiebbar, Position lokal gespeichert und bei Resize begrenzt;
Panel oeffnet zur passenden Bildschirmseite. Pointer-Verlust blockiert Drag
nicht. Separates POI-Textbanner entfernt; bestaetigter Text bleibt im PAX-Panel.

Zwei bestaetigte Cargo-Anzeigefehler: `Number(healthPct) || 100` ersetzte echten
Totalschaden durch 100 %. Das Missionsmenue behielt ausserdem den alten Health-
Wert aus dem App-Seed. Beide zeigen jetzt den autoritativen Manifestzustand,
einschliesslich Stress-Gesamtwert. Pflicht-Items werden separat von optionalen
Items gezaehlt. Keine Aenderung an Schadensschwellen, Slew-/Debugschutz oder
Missionsklassifikation. Die erste Vermutung einer falschen Verschachtelung der
Cargo-Zusammenfassung wurde verworfen: der produktive Vertrag ist korrekt.
Die Meldung „0 geladen“ waehrend angeblich geladener Ladung ist anhand der Logs
nicht eindeutig reproduzierbar; nach Entladen waere 0 aktuell an Bord korrekt.
Keine Behauptung, dass alle beobachteten Zaehlerabweichungen damit geklaert sind.

Nachweise: 316 Node-Tests; echter Runtime-Stress senkt Pflichtladung auf 23 %,
beide EFB-Projektionen zeigen 23 %, Pflichtladung 1 und aktuell 1 geladen.
0/20/100-%-Regressionen, PAX-Badge und Browser-Drag mit gespeicherter Position.
Originalvergleich: 4320 Lifecycle-, 192 Farewell- und 864 Cargo-Stress-Faelle.

## Untersuchung bewegungsabhaengiger Abbrueche (16.09.2026, nach v411)

Neuer v411-Feldlogabschnitt 07:34:47 bis 07:35:43 UTC: zehn fortlaufende
Missionsrevisionen im Abstand von rund 5 s, aber Snapshot-, Status-, Karten-
und Checklisten-Timeouts gleichzeitig. Der bisherige Lifecycle-Schreibsturm
ist beseitigt. Die kurze Messung beweist keine allgemeine Lag-Freiheit.

Konkreter Transportbefund: `tracker-efb-profile-bridge.js` leitet Terrain,
Luftraeume, Hindernisse, Staedte und Wetter ueber `/api/v1/profile-data` auf
dieselbe HTTP-Origin wie Telemetrie/Intents. Ab geglaetteten 20 kt wechselt das
Profil automatisch nach HDG, ab 30 kt kommen Vorausschau und raeumliche Cache-
Updates hinzu. Mehrere getrennt begrenzte Datenquellen teilen so denselben
Browser-Verbindungspool. Tracker-seitige Begrenzung der Upstream-Downloads
reserviert keine freien Browser-Verbindungen. Das ist ein Unterschied zur
Standalone-App mit ihren verteilten Daten-Origins.

Reproduktion: `tools/efb-http-contention-selftest.cjs` mit Electron starten.
Der Test nutzt den echten Profil-XHR-Transport und `requestJson`. Sechs bewusst
langsame Profilantworten belegen den Pool. Die Snapshot-Anfrage scheitert nach
5002 ms mit `tracker_request_timeout`, ohne den Testserver erreicht zu haben.
Ein separater lokaler Port antwortet gleichzeitig in 4 ms; nach Freigabe der
Profilantworten funktioniert auch der urspruengliche Port wieder. Zeiten sind
lokale Beispielmesswerte, keine Windows-/Coherent-Garantie.

Status: reproduzierbarer Architekturfehler und starker Kandidat fuer den
Feldbefund; noch kein direkter Nachweis der belegten Sockets in MSFS. Nicht
als bereits behobenen Fehler deklarieren. Naechste Korrektur: langsame
Datenabfragen von Telemetrie/Session/Intents isolieren, einschliesslich
Terrainbildern und Kartenproxy. Reine Server-Downloadlimits oder laengere
Snapshot-Timeouts beheben diese Blockade nicht. Request-Eingang/Antwortdauer
und Client-Dauer fuer den Feldtest korrelieren; keine Tokens oder PIN loggen.


## Tracker v411: EFB-Feldtestkorrekturen (16.09.2026)

Pilot-ID kommt aus der authentifizierten Tracker-Sync-ID, einschliesslich der
Anzeige alter `Tracker`-Fallbacksignaturen. PAX-Fenster zeigt den letzten Text
und die vorhandenen autoritativen POI-Anweisungen. POI-Popup verwendet DOM-Text;
fehlgeschlagene Routen bleiben wiederholbar und loeschen keine bestehende Route.

Snapshot-Poll trennt Renderfehler von HTTP-Ausfaellen und ueberbrueckt einen
kurzen Timeout mit sichtbarem Verzoegerungshinweis. Echte Ausfaelle werden weiter
angezeigt. Ursachen werden protokolliert. Ueberfluessige POI-Lifecycle-Commits
im Tracker sind durch Wertvergleich beseitigt (15 statt 134 Commits in der
Minutenprobe). Der Fehler bestand vor v410; Ursache aller Windows-Lags bleibt
mit erneutem Feldtest zu pruefen. Keine Aenderung am Community-Package noetig;
der lokale Host kommt mit Runtime v411, Assetrevision 41101, Desktop 1.6.11.

314 Node-Tests und Browserprobe fuer Route, Fehler-Retry und PAX bestanden.
Details und Lehren: [Tracker Migration Guide](Tracker%20Mission%20Migration%20Guide.md#feldtest-fixes-vom-16092026-tracker-v411).


## EFB 0.4.14 Alpha: gemeinsames Paket (14.09.2026)

Veroeffentlicht als `efb-app-v0.4.14`, Quellcommit `714cb5da9`. Oeffentlicher
Download erneut geprueft: 439002 Bytes, SHA-256 und EFB-/Toolbar-Archivpruefung
bestanden. EFB-Alpha zeigt auf dieses unveraenderliche Artefakt; Stable bleibt
auf 0.4.11. SW fuer Quell-/Kanalpush auf v1747/v1748 erhoeht.

Nutzer bestaetigt funktionierenden Toolbar-Hoehenfix und beauftragt gemeinsame
Auslieferung ueber EFB-Alpha. EFB-SDK-Projekt buendelt EFB-App und unveraenderte
Toolbar-Shell 0.2.1 unter `vfr-multitool-efb`. App und offizieller SDK-Build
sind neu erzeugt, 26 Tests bestanden, Layout/Archiv/Quellhashes geprueft.
Lokale Installation wurde migriert und beide alten Paketordner extern gesichert.
Stable und Tracker-Runtime werden nicht umgeschaltet. Vollstaendige
In-Sim-Testmatrix bleibt ausstehend; Nutzer-Funktionstest der Toolbar ist
vorhanden. Releasebeschreibung: `docs/EFB-0.4.14-Release.md`.

## Toolbar 0.2.1: Hoehenkorrektur nach erstem In-Sim-Bild (14.09.2026)

Das Nutzerbild zeigt EFB und Toolbar gleichzeitig mit geladenem gemeinsamen
Kartentisch. Im Panel bleibt unter dem oberen UI-Streifen der Shell-Hintergrund;
die iframe-Prozenthoehe durch die native Flex-Kette ist die vermutete Ursache.
0.2.1 streckt die nativen Content-Wrapper und positioniert das iframe absolut
im verbleibenden Inhaltsbereich. SDK-Build und Paketpruefung bestehen;
0.2.1 ist lokal installiert, EFB hashgleich, 0.2.0 gesichert.
Realer Wiederholungstest von Hoehe, Resize und Kamerawechsel steht aus.

## Toolbar 0.2.0: Kartentisch angebunden und lokal installiert (14.09.2026)

Auf ausdruecklichen Nutzerwunsch verwendet der Toolbar-Kandidat jetzt den
vollstaendigen gemeinsamen `/efb/v1/`-Host mit `host=toolbar`, eigenem Channel
und View 9. Die read-only Diagnoseprobe 0.1.0 ist damit fuer diesen Test
abgeloest. Bestehende Missionsgates und die zentrale Audio-Lease bleiben
unveraendert; der Paketcode stellt nur Fenster und Lifecycle bereit.
Sechs Shelltests bestehen. SDK 1.7.2 / MSFS 1.8.16.0 baut Version 0.2.0 ohne
gemeldete Paketfehler; Layout, UI-Quellhashes und Test-ZIP sind geprueft.
Installation nach Community2024/vfr-multitool-toolbar-panel bei geschlossenem
MSFS ist erfolgt; alle sieben Dateien stimmen mit dem SDK-Build ueberein.
Das bestehende EFB-Paket ist vor/nach der Installation hashgleich.
Native Registrierung und In-Sim-Paritaet bleiben offen. Details und Testfolge:
`ga-tracker-client/toolbar-panel/README.md`. Keine Online-Veroeffentlichung.

## Lokaler Toolbar-TP0-Kandidat vom 14.09.2026 (nicht veroeffentlicht)

Auf Basis `3679c8af9` liegt unter `ga-tracker-client/toolbar-panel/` eine
separate Shell 0.1.0 mit Icon, nativer ingame-ui-Huelle, Offline-Anzeige und
isolierter `/efb/v1/probe/`. Die nativen Registrierungsfelder und Lifecycle-
Methoden wurden in MSFS 2024 1.8.16.0 gelesen; SDK 1.7.2 ist installiert.
Vier ausfuehrbare Node-VM-Tests bestehen fuer Close/Abort, Nachrichtenpruefung,
Minimize/Restore, Offline-Retry und begrenzte Bereitschaftsfrist.

Der erste SDK-Start lieferte keine Paketausgabe. Der Wiederholungsbuild am
14.09.2026 war erfolgreich: SPB, manifest/layout, fuenf Layoutdateien und
Test-ZIP wurden validiert; SDK-Fehlerbericht leer. Ein doppeltes `.spb.spb`
wurde vor dem finalen Build durch Korrektur des XML-Quelldateinamens behoben.
In-Sim-Abnahme bleibt offen. Der Kandidat ist keine fertige Toolbar-App.
Der gemeinsame Kartentisch ist noch nicht eingebettet: Er kann bereits
schreiben und benoetigt fuer den isolierten TP0-Test eine wirksame Sperre.
Die Probe umgeht keine bestehenden Missionsgates und erzeugt keine Session,
Audio-Lease oder Missionseffekte. Vollstaendige TP0-/Funktionsparitaet bleibt
offen. Details, Buildaufruf und Testmatrix: `ga-tracker-client/toolbar-panel/README.md`.
Keine Installation, Veroeffentlichung oder Kanalumschaltung erfolgt.

## Bush-Erzählmomente – lokaler Arbeitsstand 06.10.2026

Feste und geographisch ausgelöste Bush-Voice-Momente besitzen einen gemeinsamen
Browser-/Node-Kern. Der Browser gibt bei Tracker-Authority die Auslösung ab.
Die Übernahme in das Bush-Ausführungsrezept und die bestätigte EFB-Textprojektion
sind noch offen; keine neue Authority-Freigabe oder Veröffentlichung.
Siehe [Bush Narrative Voices](Bush%20Narrative%20Voices.md).

Stand: 2026-09-06

Diese Datei ist der chatuebergreifende Einstiegspunkt fuer die Entwicklung der
MSFS-2024-Cockpit-Clients: EFB-App und globales Toolbar-Panel. Neue Chats lesen
zuerst diese Datei und danach, passend zur Aufgabe,
`docs/EFB-Tracker-Architecture.md`, `docs/EFB-Community-Package.md` und
`docs/github-push-workflow.md`. Architekturentscheidungen, Releases und
wesentliche Testergebnisse werden hier fortgeschrieben.

## Aktueller freigegebener Stand

### Alpha-Rollout v527: Radio-Menü und ATIS (13.10.2026)

ATIS aus dem bestehenden OpenAIP-Flugplatzdatensatz bleibt als ATIS erkennbar
(statt „Information“), einschließlich Frequenztyp 15. Der gemeinsame
Flugplatzrenderer übernimmt die Werte über die vorhandene NAVCOM-Bedienung.
Das Radio-Menü ergänzt CTR-Zeilen um verfügbare Flugplatz-ATIS aus dem Cache,
ohne Luftraum-, Warnungs- oder Missionsdaten zu verändern. C-/D-Sektoren mit
gleichem Namen und derselben vollständigen Frequenzliste werden nur in dieser
Ansicht zusammengefasst; CTR, FIS und abweichende Frequenzlisten bleiben separat.
Funkfeuer zeigen ihren OpenAIP-Typ (VOR, DME, VOR/DME, NDB usw.).
Im Radio-Menü werden DVOR, DVOR/DME und DVORTAC vereinfacht als VOR,
VOR/DME und VORTAC bezeichnet; Quelldaten und Gerätezuordnung bleiben gleich.
Alle Frequenzen des Radio-Menüs stehen einzeln in eigenen Zeilen, einschließlich
CTR/FIS, nahen Plätzen und Funkfeuern. Frequenzwerte erhalten 22px Schrift und
mindestens 48px hohe Klickflächen für VR; die Ansicht bleibt scrollbar.
Der vollständige EFB-Asset-Sync wurde im sauberen Release-Checkout ausgeführt.
Frequenzlisten naher Plätze und Karten-Kurzinfos werden nicht mehr vor ATIS
abgeschnitten. Der lokale Electron-NAVCOM-UI-Test besteht in fünf Designs.
51 Radio-/NAVCOM-, Cockpit- und HTTP-Tests bestehen. Die lokale EFB-Stuttgart-
Ansicht bestätigt 15 Frequenzwerte mit 22px Schrift und 48px Klickflächen.
Tracker v527 wird auf dem veröffentlichten v526-Stand gebaut; Webcache v2034,
EFB-Assetrevision 52701. Stable und Community-Paket bleiben unverändert.



### Lokale Ergaenzung: vertikale Luftraumwarnungen (12.10.2026)

Tracker-eigene Naeherungswarnungen mit 1500/1000/500/100-ft-Stufen, separatem
Audio-Schalter, 150-ft-Hysterese und zweiminuetigem Cooldown sind lokal vorbereitet.
MSL/AGL/FL verwenden ihre passende Hoehenreferenz. Anna, Matilda, Hannah, Liam
und Ava EN besitzen die Zusatzclips; Paula/Irene bleiben zurueckgestellt.
Web-authoritative Missionen behalten ihre bisherigen Audio-/Warning-Gates;
nur die additive vertikale Kategorie bleibt Tracker-owned. Capability und
generierte Menue-/Player-Assets sind enthalten. Alpha-Rollout v518: Worker deployed, Windows-Builds und Downloads verifiziert,
40 Audioassets auf Pages geprueft. Separater Desktop-Alpha-Installer 1.6.14-alpha.1;
Stable-Zeiger unveraendert. Der neuere Alpha-Tracker v519 enthaelt die v518-Warnungen und bleibt aktiv;
Desktop-Alpha wird separat auf den neuen Installer gesetzt.
Vertrag, Nachweise und Rollout: [Vertical Airspace Warnings](Vertical%20Airspace%20Warnings.md).


| Bereich | Alpha | Stable | Bemerkung |
| --- | --- | --- | --- |
| Web-App | `origin/main` | getrennte Stable-Promotion | Alpha muss weiterhin mit dem freigegebenen Stable-Tracker funktionieren |
| Tracker-Desktop | 1.6.5 manueller Origin-Installer mit APT-Opt-in-Schalter und lokalem Hard-Reset | Auto-Update 1.6.2 | Stable bleibt Standard; Alpha und die experimentelle APT-Tracker-Steuerung muessen getrennt eingeschaltet werden |
| Tracker-Runtime | v382 als freigegebener APT-Feldkandidat | v356 | Manifest-, Start-, Payload-, Boarding-/Farewell-Voice- und Standard-APT-UI-Core sind gegen echte App-Fallbackfunktionen abgesichert. App und EFB nutzen denselben Mission-Control-Renderer und revisionsgebundene Intents. Passenger-Pickup sowie der reale Compliance-/Mehrinstanz-Gesamtnachweis bleiben offen. Training, POI, Bush/Pickup und SAR bleiben fail-closed. |
| EFB-Community-Package | 0.4.13 Alpha | 0.4.11 | Getesteter SDK-1.7.2-Build mit Open-/Resume-Recovery und begrenzten Wiederholungen; Stable bleibt auf 0.4.11 |
| Toolbar-Panel | Ziel definiert, noch nicht implementiert | - | Eigenes Community-Package; erster Schritt ist ein read-only SDK-/In-Sim-Spike mit dem tracker-gehosteten Kartentisch |
| EFB-/App-Transport | EFB ueber HTTP-Loopback, entfernte Origin-App ueber das bestehende PIN-geschuetzte Tracker-Relay | - | Beide Wege enden im selben revisionsgebundenen Intent-Controller. Provider-Keys und Session-Token werden nie oeffentlich projiziert. `mission.intent.v1` erscheint nur, wenn Alpha, Opt-in und Core-Paritaetsgate gemeinsam erfuellt sind. |

### EFB 0.4.13 – Alpha-Release vom 11.09.2026

Alpha verweist auf `efb-app-v0.4.13`. Der oeffentliche Download wurde vor
der Kanalumschaltung auf Dateigroesse, SHA-256 und Paketstruktur verifiziert.

Der Nutzer hat den Funktionstest von EFB 0.4.13 im Simulator bestaetigt und
den Alpha-Rollout freigegeben. Der offizielle SDK-1.7.2-Build wurde unter
MSFS 2024 1.8.16.0 getestet. onOpen und onResume erneuern den iframe-Kanal;
eine ausbleibende ready/live-Meldung loest nach 20 Sekunden maximal zwei
Wiederholungen aus. Pause stoppt die Frist, alte Kanaele koennen den neuen
Frame nicht bestaetigen. Logs enthalten Paketversion und Parent-Instanz.
Das Handoff-Log belegt Start/host-ready/live/load, aber nicht separat fuenf
Resume-Zyklen. Die Freigabe beruht auf dem menschlichen Funktionstest.
0.4.12 hatte den erneut gemeldeten Black Screen nicht vollstaendig behoben.
Das unveraenderte Testarchiv umfasst 432662 Bytes mit SHA-256
`8f2b31e85e147c7c1c0a94950aab87e615aa68fa1324cb3ab26711580615cdc7`.

### Alpha-Feldkandidat v380

Tracker v380 / Host 0.7.4 / Assetrevision 38001 ist der fuer den Alpha-Test
freigegebene Feldkandidat. Die gemeinsamen Manifest-,
Start-, Payload-, Boarding-/Farewell-, Standard-APT-UI- und Compliance-
Differentialtests sind lokal gruen. Deshalb meldet der Core fuer diesen
Kandidaten `TRACKER_AUTHORITY_READY=true` und bewirbt `mission.intent.v1`
ausschliesslich bei gleichzeitigem Alpha-Kanal und aktiviertem Desktop-Opt-in.
Stable sowie Alpha ohne Opt-in bleiben vollstaendig unter Web-Authority.
Die entfernte Origin-App reicht ihre Intents ueber das Tracker-Relay ein; das
lokale EFB verwendet weiterhin HTTP. Nach jeder erfolgreichen Aktion verteilt
der Tracker sofort denselben Authority-Snapshot an alle Ansichten. Mission
Control wird in App und EFB aus `mission-control-ui-core.js` erzeugt, sodass
Texte, Phasen, Bedingungen, Fortschritt und Bedienelemente nicht mehr in zwei
getrennten Renderern auseinanderlaufen koennen.

Der erste entfernte Origin-Test am 05.09.2026 zeigte eine Transportluecke vor
dem eigentlichen `prepare_mission`: Nach erfolgreichem Authority-Acquire
verlangte die App zusaetzlich eine HTTP-Session auf `127.0.0.1`, die ein
Quest-/Remote-Browser naturgemaess nicht zum Sim-PC aufbauen kann. Der
Handoff waehlt deshalb nun den bereits verbundenen Tracker-Relay-Controller
ohne Loopback-Voraussetzung. Nur Clients ohne aktiven Relay-Controller muessen
weiterhin eine lokale Cockpit-Session nachweisen. Ein ausfuehrbarer
Regressionstest prueft, dass Prepare und Commit ueber Relay laufen, ohne den
Loopback-Client zu starten. Der reale Wiederholungstest bleibt offen.

### Freigegebener Folgefix v380 / Desktop 1.6.5

Der Folgefix schliesst zwei reale Feldbefunde, ohne die APT-Semantik oder
Legacy-Authority zu aendern: Nach einem SimConnect-Reconnect reicht der
Tracker den vorhandenen vertrauenswuerdigen Cockpit-Controller jetzt wieder an
den neuen Command-Handler durch; App-Intents bleiben damit nicht mehr mit
`mission_execution_authority_not_enabled` haengen. Der EFB trennt ausserdem
den fachlichen Missionssnapshot von seiner Presentation-Signatur und zeichnet
Banner, Toolbar und geoeffneten Verlade-Manager bei identischen Polls nicht
neu, damit Coherent nicht blinkt oder Scroll-/Touch-Fokus verliert.

Desktop 1.6.5 ergaenzt einen bestaetigten lokalen Hard-Reset fuer aktive
Tracker-APT-Runs. Dieser verwendet vor dem Loeschen des lokalen Recovery-
Zustands den normalen Abort mit Payload-Restore und Szenenbereinigung und
ruft anschliessend die aktuelle App-Mission wieder ab. Kann der sichere Abort
nicht ausgefuehrt werden, bleibt der Run bewusst sichtbar und retrybar.

Diese Freigabe ist nur das technische Gate fuer Stufe E, nicht deren PASS:
Standard-APT-End-to-End, parallele App-/EFB-Bedienung, Reload/Duplicate-
Recovery, die exklusive Voice-Playback-Lease, Abort/Clear/neue Mission und
erzwungene Compliance muessen mit genau diesem unveraenderten Kandidaten real
im Simulator bestaetigt werden. Passenger-Pickup, Training, POI, Bush/Pickup
und SAR bleiben weiterhin fail-closed. Das EFB-Community-Paket bleibt auf
0.4.11; der Host wird von der Tracker-Runtime geliefert.

### Alpha-Folgefix v382

Tracker v382 startet den Standard-APT-Farewell-Job bereits beim bestaetigten
Ziel-Touchdown. Text und TTS werden dabei vollstaendig vorgerendert, bleiben
aber bis zum autoritativen Deboarding-Cue fuer alle Playback-Clients gesperrt.
Erst dieses Missionsgate gibt den vorbereiteten Job frei. Touchdowns ausserhalb
des Zielradius sowie nicht migrierte Sonderprofile erzeugen keinen Preload.
Stable bleibt unveraendert auf v356; das EFB-Community-Paket bleibt auf 0.4.11
und der unveraenderte Host nutzt weiterhin Assetrevision 38101.

### EFB 0.4.12 Alpha

EFB 0.4.12 ist als unveraenderliches Alpha-Archiv `efb-app-v0.4.12`
veroeffentlicht. Der Fix setzt nach einem Innen-/Außenansichtswechsel vor der
erneuten Aktivierung den iframe-Startzustand zurueck, sodass ein frischer
Tracker-Host-Kanal aufgebaut wird und der Cockpit-EFB nicht schwarz bleibt.
Der mit MSFS-2024-SDK 1.7.2 erzeugte Kandidat wurde im Simulator mit
Alpha-Tracker v385 abgenommen. Stable bleibt bewusst auf 0.4.11, bis die
Alpha-Promotion freigegeben ist.

### Explizites Backlog nach dem APT-Mehrinstanznachweis

- **Debrief-Oberflaeche:** Das bestehende App-Debrief bleibt erhalten. Eine
  App-identische Darstellung im EFB/Toolbar-Panel, terminales Wiedereroeffnen
  und die Mehrinstanz-Synchronisierung des geschlossenen Runs werden als
  eigener Schritt umgesetzt; sie sind nicht Teil dieser Lueckenschliessung.
- **Flightlog-Ausbau:** Der Tracker schreibt Rohtelemetrie weiterhin lokal als
  append-only JSONL und erzeugt eine kompakte Summary. Explorer, Export,
  Langzeitverwaltung sowie das endgueltige komprimierte Cloudmodell werden
  spaeter separat umgesetzt. Rohpunkte sollen nicht wieder in den Browser-
  `localStorage` wandern.

## Aktueller EFB-Kanalstand

Am 20.08.2026 wurde der vereinfachte erste Execution-Ansatz als nicht
autoritaetsreif eingestuft. Der App-Code bleibt die aktive Referenz. Der
gemeinsame `mission-manifest-core.js` fuehrt dieselben Load-, Unload-, Reload-,
Drop-, Reset-, Passenger- und Signaturtransitionen aus und wird durch einen
Differentialtest direkt gegen die noch ausfuehrbaren App-Fallbackfunktionen
geprueft. Der Execution-Core behaelt Replay, Persistenz und Shadow-Vergleich.
Der damalige v375-Stand meldete deshalb `TRACKER_AUTHORITY_READY=false`; erst
der oben beschriebene v376-Kandidat oeffnet das Gate nach der vollstaendigen
gemeinsamen Extraktion fuer den ausdruecklichen Alpha-Feldtest.
Die App-Startfolge wurde bereits auf die getrennten Schritte `prepare_mission`
und `start_boarding` korrigiert. Der gemeinsame `mission-start-core.js`
sichert jetzt zusaetzlich die App-Reihenfolge fuer Manifest-/Signaturgate,
Payload-Finalisierung und Start-ready-Promotion. Der Tracker-Reducer trennt
Boarding-Szene, Boarding-Voice und Payload in drei echte ACK-Grenzen und kann
weder Szenen- noch Load-Intent als Abkuerzung nach `boarded` verwenden.
`mission-payload-core.js` ist inzwischen aus dem wirklichen App-Planer
extrahiert und wird von App und Tracker gemeinsam fuer Standardstationen und
PA-24 verwendet. Der Tracker fuehrt auch die bisherigen SimConnect-Schreib-,
Reassert- und Stabilitaetspruefungen aus. Plan, Readback, Override und der aus
dem App-Text extrahierte Status werden nun begrenzt im Execution-State
persistiert und aus derselben Trackerrevision in App und EFB projiziert. Der
Abort-/Reset-Rueckbau nutzt nun ebenfalls exakt die App-Reihenfolge, persistiert
die erste Baseline privat vor dem Sim-Schreibversuch und bleibt ueber einen
Tracker-Neustart retrybar. Auch laufende Load-, Reload-, Unload-, Drop- und
Pax-Transitionen verwenden nun denselben Planer, dieselbe 500-ms-/2-s-
Single-Flight-Queue und dieselben Readbackregeln. Der lokale Payload-Block ist
damit implementiert und lokal differential abgesichert. Payload bleibt Teil
des noch offenen realen APT-Gesamtnachweises, blockiert aber nicht mehr das
dreifach geschuetzte v376-Alpha-Feldgate.
Der Boarding-Voice-Schnitt verwendet bereits
denselben App-Fallbacktext, dieselbe Textvalidierung, Sprecher-/Modellrotation
und bei PAX dieselbe deterministische Cue-Auswahl. Der Tracker persistiert
Text und Audio ohne Key oder Prompt, dedupliziert ueber die Effekt-ID und
laesst Cue plus TTS von genau einer ausgewaehlten Cockpit-Instanz abspielen.
Farewell und Deboarding verwenden lokal dieselbe zentrale Lease und die
App-Reihenfolge aus Cue, Abschied, Continue, Handoff, Pax-Commit und Close.
Der Standard-APT-Farewell wird aus tracker-eigenem App-identischem
Flight-/Wetter-/Cargo-Kontext erzeugt; Sondermissionen brechen bewusst
geschlossen ab. Standard-APT-Farewell und -Deboarding sind lokal parity-ready;
der reale Voice-Lease-/Mehrinstanznachweis und die getrennte Migration der
Sonderpfade bleiben offen.
Die Farewell-Text- und TTS-Erzeugung wird fuer Tracker-Authority bereits beim
bestaetigten Ziel-Touchdown angestossen. Der vorbereitete Voice-Job bleibt bis
zum autoritativen Deboarding-Cue aus der Playback-Auswahl ausgeblendet; erst
dieses Gate gibt ihn zur Wiedergabe frei. Der Web-Authority-Pfad behaelt seinen
bereits vorhandenen Touchdown-Preload unveraendert bei.

Der Standard-APT-UI-Schnitt ist lokal einen Schritt weiter: Neben den bereits
charakterisierten Kartenbannern liefert `mission-apt-ui-core.js` nun ein
vollstaendigeres `app-cargo-dialog-v1` fuer Load und Unload. Der EFB verwendet
daraus dieselbe Frachtgutlistenstruktur, Item-/PAX-Texte, Signaturfolge,
Primaer-/Sekundaeraktion, Summen, Sperrerklaerung und Payload-Ergebnisanzeige
wie die App. Eine ausfuehrbare Charakterisierung vergleicht dieses Modell mit
der echten `_missionCargoRenderDialog()`-Funktion in sechs kritischen
Zustaenden. Semantisch gleiche Polls bleiben durch die Markup-Signatur ohne
DOM-Neuaufbau. Bordbuch-Start-/Landeeintraege und der
Austausch bald ablaufender Ausruestung laufen nun ueber denselben Manifest-
Core wie die App. Die 1,6-sekuendige Schreibanimation wird aus dem
autoritativen Signaturzeitpunkt in App und EFB gespiegelt; sie ist ein reiner
UI-Effekt, waehrend Boarding, Deboarding und SimObject-Bewegungen weiterhin
ausschliesslich als Tracker-Effekte im Simulator laufen. Reine Fracht-Pickups
koennen inklusive profilabhaengiger App-Texte autoritativ abgeschlossen werden. Ein tracker-eigener Fuenf-
Sekunden-Read projiziert ausserdem die vollstaendige, aber begrenzte Weight-&-
Balance-Zusammenfassung in beide Clients. Die Standard-APT-UI ist damit lokal
parity-ready; Passenger-Pickup gehoert zum weiterhin gesperrten Bush/Pickup-
Strang, und der reale App-/EFB-Mehrinstanzlauf fehlt. Der Standard-APT-
Compliance-Pfad ist lokal
aus dem App-Code extrahiert, ueber fuenf ausfuehrbare Differentialvarianten
gegen dessen unveraenderte Fallbacks abgesichert und in beiden Oberflaechen
projiziert. Force, Reload, genau eine Sanktion und Mehrinstanzbetrieb bleiben
als reale Feldnachweise des v376-Kandidaten offen.

Tracker v375 / Host 0.7.1 liefert die revisionsgebundene Mission-Control-
Bedienung und Cargo-Projektion. Alle veraenderlichen CSS- und JavaScript-
Dateien dieses tracker-gehosteten Hosts verwenden Revision 37501. Das
installierte EFB-Community-Paket bleibt unveraendert auf 0.4.11; ein neuer
SDK-Build ist fuer diesen Host-Test nicht erforderlich. Der freigegebene
v360-Host bleibt auf Revision 36001.
Der erste reale v370-Starttest zeigte einen asymmetrischen App-Transportfilter:
`mission_execution_authority_prepare` wurde erfolgreich vom Tracker bestaetigt,
das ACK aber vom sendenden Browser als fremd verworfen. Der v371-Folgefix
klassifiziert Prepare, Commit und Rollback wie die vorhandenen Authority- und
Snapshot-Befehle als lokal gesendetes Missionsprotokoll. Der EFB-Host zeigt bei
einem aktiven Tracker-Snapshot zusaetzlich einen kompakten Missionsbanner mit
Phase, Aufgabe und Controllerstatus. Der Banner oeffnet nur den gemeinsamen
Mission-Drawer und ist kein Ownership- oder Uebernahmebanner.
Das obere Werkzeugmenue wird beim Oeffnen direkt ueber der Kartenoberflaeche
gerendert, sodass sein E6B-Eintrag nicht mehr von der E6B-Eingabeflaeche
abgefangen wird. Das EFB-Community-Paket bleibt auf 0.4.11; fuer diesen
tracker-gehosteten Fix ist kein neuer SDK-Build erforderlich.

Der freigegebene Folgefix Tracker v372 / Host 0.6.8 verwendet Assetrevision
37201 und reagiert auf den ersten vollstaendigeren v371-Feldlauf. MSFS setzte
beim geoeffneten Cockpit-EFB `DialogMode=1`; die Missions-Telemetrie behandelte
das bislang wie einen echten SimStop und blieb deshalb trotz Flug auf
`active/departure`. v372 trennt den UI-Dialogzustand von der Missionssperre:
echte Pause und `SimStop` bleiben fail-closed, ein geoeffnetes EFB unterbricht
Airborne-, Touchdown- und Ground-Still-Erkennung nicht. Verwerfungen werden
rate-limitiert als `MISSION_EXECUTION_TELEMETRY_IGNORED` auch in den
automatischen Missionstest geschrieben. Der bisherige kompakte Statusstreifen
wird durch das vorhandene App-Kartenbanner ersetzt, das nur bei einer konkret
freigegebenen Aktion erscheint. Die Frachtgutliste liegt als eigener
Verlade-Manager ausserhalb des Seitendrawers; Manifestbezeichnungen und
autoritativ erlaubte Aktionen kommen aus demselben Tracker-Snapshot. Auch die
Web-App prueft vor Cargo-/PAX-Intents die aktuelle `allowedActions`-Liste und
zeigt eine lokale Warteerklaerung statt eines erwartbaren Tracker-Fehlers.
Reducer, Radien, Briefing, Missionsvertrag und Szeneneffekte bleiben
unveraendert. Nur Alpha zeigt auf v372; Stable bleibt auf v356.

Der in v374 enthaltene Recovery-Stand Tracker v373 verwendet
Host-Assetrevision 37301 und ergaenzt einen expliziten Recovery-Abbruch fuer
autoritative APT-Laeufe. App und EFB senden `abort_mission` nach Bestaetigung
mit exakter Run-Revision. Der Tracker bereinigt zuerst die zugehoerigen
SimObjects und gibt den Lauf erst danach als `aborted` frei; eine fehlgeschlagene
Bereinigung laesst die Authority aktiv. Browser-Instanzen verwerfen danach nur
den passenden lokalen Missions-/Cloudstand, erzeugen kein Abschluss-Debrief
und senden keinen alten Web-Release. Clear, Mission Reset und
Missionsersetzung verwenden bei Tracker-Authority denselben Pfad. Der
Verlade-Manager erklaert nicht freigegebene Flugphasen und deaktiviert die
betroffenen Item-, Signatur- und Abschlussaktionen. Reducer, Radien,
Briefing, Manifestregeln und normale Close-Logik bleiben unveraendert;
`reset_mission` bleibt nicht migriert. v373 wurde nicht separat veroeffentlicht,
sondern in v374 uebernommen; Stable bleibt auf v356.

Tracker v348 / Host 0.6.2 und EFB 0.4.11 wurden mit dem offiziellen
MSFS-2024-SDK 1.7.2 auf Windows gebaut, in MSFS getestet und fuer Alpha
freigegeben. Der 0.4.10/v347-Test bestaetigte zuvor Modern-
Design, Umschaltung, die breitere Mission Control, Checklisteninteraktion und
den direkten Cloudabruf. Im laufend aktualisierten Missionsmenue unterbrach
der vollstaendige DOM-Neuaufbau jedoch den Coherent-Scroll; ausserdem waren
einzelne EFB-Fallbacktexte noch ASCII-transliteriert. 0.4.11 setzt den Drawer
auf zwei Drittel der Kartenbreite, stabilisiert den Scroll bei Liveupdates und
behaelt die globale Schriftwahl von 90 bis 130 Prozent bei.

Tracker v354 / Host 0.6.3 ist als reines Tracker-Host-Update in Alpha
veroeffentlicht. Es erzwingt im EFB fuer FAA- und DWD-Rastertiles normalen
Blend-Modus und trennt VFR, offizielle Karten und Wetter in stabile Pane-
Ebenen. Das offiziell getestete EFB-Community-Paket 0.4.11 bleibt unveraendert;
ein neuer SDK-Build ist fuer diesen Test nicht erforderlich.

Tracker v356 begrenzt die Homebase-Naeherungsautomatik auf Controls ohne
explizites `proximityAutomation: false`. Die in v355 wieder sichtbar gemachten
Pavillon-Seitenwaende bleiben damit manuell pro Instanz ein-/ausblendbar, werden
aber nicht mehr wie ein Hangartor durch Spieler oder Mitarbeiter geschaltet.
Hangars und die Buerocontainertuer behalten ihr bisheriges automatisches und
manuelles Verhalten. Der Opt-out bleibt beim Merge eines aelteren installierten
Asset-Katalogs erhalten; das Homebase-Asset-Paket und EFB 0.4.11 bleiben
unveraendert.

Der als Alpha ausgerollte Tracker v374 / Host 0.7.0 verwendet Assetrevision
37401. Er korrigiert den neuen Feldbefund, bei dem MSFS waehrend eines echten
Flugs eine Pause-SimVar dauerhaft auf `1` liess: Sobald `Pause`/`Pause_EX1`
einen expliziten Zustand geliefert haben, gewinnt deren `OFF` gegen diese
widerspruechliche SimVar. Dadurch koennen Airborne, Touchdown und Ground-Still
wieder bis zur Zielentladung fortschreiten. Die ignorierte Telemetrie loggt
dafuer zusaetzlich beide Roh-SimVars und die Eventflags.

Eine geplante APT-Mission erhaelt beim normalen App-Cloudsave additiv einen
begrenzten Tracker-Seed mit demselben Manifest und demselben bereits
existierenden Szenen-Effektplan. Nur Alpha plus APT-Execution-Gate liest ihn.
Liegt kein aktiver Run vor, zeigt das EFB `Mission beginnen`; der Tracker legt
den Run mit dem vorhandenen Zwei-Phasen-Handoff an und fuehrt direkt
`prepare_mission` aus. App-Instanzen restaurieren einen solchen
Tracker-Execution-Run automatisch als Beobachter, ohne Runtime-Owner-Wechsel.
Kartenbanner und beide Verlade-Manager werden ausschliesslich aus der aktuellen
Tracker-Revision abgeleitet. Der letzte lokale Cargo-Toggle, der unter
Tracker-Authority noch nur den App-Clone aenderte, ist entfernt. Stable und
eine Alpha ohne APT-Gate laden weder Cloud-Seed noch schreibende Aktionen.

Tracker v375 / Host 0.7.1 uebernimmt fuer den autoritativen Lauf die bereits
in der App geltenden Manifestregeln: Fracht kann vor der Bestaetigung wieder
ausgeladen beziehungsweise am Ziel erneut geladen werden, jede Aenderung
loescht die passende Unterschrift, und `Zurueck zur Liste` ist in App und EFB
ein revisionsgebundener Tracker-Intent. Passagiere bleiben szenengebunden;
solange ein Deboarding-Effekt offen ist, wird kein zweiter erzeugt. Die lokalen
Pickup-/Unload-Buchhaltungseffekte werden im Tracker direkt quittiert, damit
sie den FIFO-Effect-Runner und den Missionsabschluss nicht blockieren.
Entlade-Unterschrift und Entladebestaetigung sind harte Core-Gates vor Close.
Semantisch unveraenderte Polls bauen weder EFB-Verladefenster noch App-
Projektion neu auf. Nach Annahme einer Mission wird der geplante Cloud-Seed
gezielt sofort gespeichert, damit `Mission beginnen` im EFB nicht auf einen
spaeteren App-Save warten muss. Missionsradien, Briefings und Effektplaene
bleiben unveraendert; EFB 0.4.11 muss nicht neu gebaut werden.

Am 2026-08-17 wurden Tracker v356 und EFB 0.4.11 nach Stable promoviert. Beide
Stable-Kanaldateien referenzieren die bereits fuer Alpha veroeffentlichten,
unveraenderlichen Release-Artefakte mit identischer Dateigroesse und SHA-256;
es wurde kein neues Artefakt gebaut oder ein bestehendes Asset ersetzt.

Tracker v352 ist ein reiner Runtime-/Relay-Hotfix auf diesem Stand; EFB 0.4.11
und Host 0.6.2 werden nicht neu gebaut. Nach fuenf Minuten am Boden unter 5 kt
oder sofort bei MSFS-Nullposition `(0,0)`, pausierter Menueposition nahe
`(0,90)`, nach fuenf Minuten durchgehender Pause beziehungsweise bei `SimStop`
pausieren nur die
2-Hz-GPS-/Traffic-Pakete zu Cloudflare und Render. SimConnect, lokaler EFB-
Snapshot, Commands und ACKs bleiben aktiv. Der 5-Sekunden-Status meldet
`telemetryMode=hibernate` samt Grund, die Web-App zeigt `HIB · v352 C/R`, und
Flugzustand oder mindestens 5 kt wecken die Telemetrie ohne Neustart. Die
isolierte Zustandslogik und der Loopback-Vertrag sind automatisiert getestet;
der reale MSFS-Uebergang bleibt vor einer Stable-Promotion zu bestaetigen.

v350 fuegt additiv `telemetry.wake.v1` hinzu. Tracker-Commands fuer Mission,
Route/Authority-Snapshot, Cargo/Payload, Szenen und Homebase bleiben im HIB
empfangsbereit, wecken die Relay-Telemetrie vor der Sim-Aktion und setzen
Boden- sowie Pause-Timer gemeinsam zurueck. Oeffnet die Web-App eine bereits
hibernierende Boden-/Pause-Session, uebernimmt sie die letzte gueltige Position
aus dem 5-Sekunden-Status und fordert genau einmal frische Telemetrie an. Die
unbrauchbaren Menue-/Nullpositionen `(0,90)` und `(0,0)` sowie SimStop bleiben
nicht weckbar. Das Ende einer HIB-Regel setzt beide Timer zurueck, damit etwa
das Aufheben der Pause nicht durch den parallel abgelaufenen Bodentimer sofort
wieder in HIB fuehrt. Web-Cache `ga-dispatcher-v1635` enthaelt den passenden
App-Vertrag.

v351 korrigiert die im realen v350-Bodentest gefundene Homebase-
Rueckkopplung. Der 45-Sekunden-Gruppenpoll behaelt seine letzte
Crew-Szenensignatur und sendet `homebase_v1.crew.set` nur noch bei einer
tatsaechlich geaenderten Szene. Der Tracker vergleicht denselben Befehl
zusaetzlich mit der erfolgreich aufgebauten Crew-Szene: identische
Wiederholungen erhalten `status=noop`, bauen keine SimObjects neu auf und
setzen weder Boden- noch Pause-HIB-Timer zurueck. Eine echte Aenderung bleibt
ein Sim-relevanter Command und weckt weiterhin vor ihrer Ausfuehrung. Der
zugehoerige Web-Cache ist `ga-dispatcher-v1636`.

v352 schliesst die im anschliessenden realen HIB-Test gefundenen Wake- und
Darstellungsluecken. Die Web-App zeichnet die im Status weitergefuehrte letzte
gueltige Position auch dann als gekennzeichneten HIB-Marker, wenn der
Kartentisch erst nach dem letzten 2-Hz-Paket geoeffnet oder neu aufgebaut wird.
Vertrauenswuerdige Nutzerinteraktionen wie Kartentisch oeffnen/schliessen,
Klick, Touch, Tastatur, Scrollen oder das Ende einer Drag-Aktion fordern bei
Boden-/Pause-HIB einen Wake an; die gesperrten Menue-/Nullpositionen bleiben
unveraendert nicht weckbar. Die Routensignatur erfasst nun auch kleine
Geometrie-, Namen-, Hoehen- und POI-Aenderungen sowie das Leeren einer Route,
damit der bestehende Authority-/Wake-Pfad nicht ausfaellt.

Auf Trackerseite werden `Pause`, `Pause_EX1`, `SimStart`, `PositionChanged` und
`FlightLoaded` als echte Zustandswechsel behandelt. Ein aufgehobenes
Pause-Signal sowie neue Flug-/Positionszustaende wecken den Controller und
setzen beide HIB-Timer zurueck. SimConnect-Pausevariablen sind nach einer
kurzen Ereignis-Uebergangsfrist autoritativ, sodass ein nicht zurueckgesetztes
Event-Flag den Tracker nicht dauerhaft im Grund `paused` halten kann. Der
zugehoerige Web-Cache ist `ga-dispatcher-v1637`.

v353 ist als Alpha zusammen mit Desktop 1.6.1 veroeffentlicht und trennt den
sichtbaren Betriebszustand vom Relay-Transport. Das Desktop-
Fenster zeigt `LIVE`, `HIB`, `LINK` oder `OFF` und weist die tatsaechlich
verbundenen Relay-Wege als `C+R`, `C` beziehungsweise `R` aus. Kurze
WebSocket-Neuverbindungen und geplanter App-Netzwerkschlaf werden in der
Web-App nicht mehr faelschlich als abgeschalteter Tracker dargestellt; ein
bekannter HIB-Zustand bleibt bis zum Wake sichtbar. Die abgearbeitete normale
Homebase-Tordiagnose schreibt keine wiederholten Open-/Close-/Scan-Zeilen mehr,
Fehler bleiben weiterhin protokolliert. Der veroeffentlichte Web-Cache ist
`ga-dispatcher-v1639`.

Eigene App-Checklisten werden nach Aushandlung von `checklist.library.v1`
begrenzt und sanitisiert an den Tracker uebergeben. Zusaetzlich liest Tracker
mit Pilot-ID/PIN die bereits von der App im bestehenden GA-Sync
gespeicherten `CHKIDX_`-/`CHK_`-Datensaetze beim Start, beim Oeffnen der
EFB-Checklistenliste (hoechstens alle 2 Minuten) und ueber den Knopf ↻ in der
Liste (Cockpit-Tool `refresh_checklists`) selbst. Seit 28.10.2026 gibt es keine
60-Sekunden-Abfrage mehr: Ohne Checklisten kostete jede Abfrage einen 404 und
im Worker einen KV-List-Vorgang (siehe `tools/cloudflare-worker/README.md`). Nur ein vollstaendig gueltiger Abruf ersetzt den atomaren lokalen Cache
`efb-checklists-v1.json`; bei Netz- oder Serverfehlern bleibt der letzte Stand
erhalten. `GET /api/v1/checklists` stellt ihn lokal fuer das EFB bereit. Der
Abhakfortschritt bleibt weiter ausschliesslich im EFB-localStorage und wird
nicht an App, Tracker oder Cloud zurueckgeschrieben.

v353 behebt dabei den im realen Log nachgewiesenen Konflikt zwischen drei
lokalen und zwei im Cloud-Index eingetragenen Listen. Identischer Inhalt ist
weiterhin ein echtes `noop` ohne Persistenz oder Revisionswechsel und wird nun
auch so protokolliert. Sobald der Tracker in einer Sitzung einen gueltigen,
vollstaendigen App-Snapshot akzeptiert hat, bleibt dieser Snapshot autoritativ;
ein bereits laufender oder spaeterer Cloud-Fallback darf ihn nicht wieder durch
einen unvollstaendigen Index ersetzen. Die Web-App zieht beim Start zunaechst
vorhandene Remote-Listen und ergaenzt danach nur fehlende oder lokal neuere
Eintraege samt Index. Fehlgeschlagene Remote-Abrufe werden nicht
ueberschrieben; explizite Loeschungen behalten den bestehenden Indexpfad.

Mission Control erhaelt ueber `mission.view.v1` eine begrenzte Projektion der
bereits in der App dargestellten Missionsdaten aus demselben Authority-Resume-
Bundle. Es zeigt Auftrag, Verlauf, Ziel, Live-Flugwerte, Fortschritt,
Bedingungen, Passagier-/Ladungszustand und Lagebericht, bleibt jedoch read-only.
Der v348-Renderer trennt volatile Revisionen, Zeitstempel, Zielentfernung und
Live-Flugwerte von strukturellen Missionsaenderungen. Livewerte werden gezielt
aktualisiert; echte Inhaltsaenderungen werden waehrend Touch-, Wheel- oder
Momentum-Scroll gepuffert und danach mit wiederhergestellter Position
angewendet. Der UTF-8-Vertrag bleibt unveraendert; sichtbare EFB-Fallbacktexte
verwenden echte Umlaute, einschliesslich normalisierter kombinierender
Umlautzeichen. Die veroeffentlichten GitHub-Artefakte wurden nach dem Upload
frisch heruntergeladen und gegen Groesse, SHA-256 und Paketversion geprueft.

EFB 0.4.1 zeigt Trackerstatus, Flugtelemetrie, Route, Flugzeugposition,
Planprofil und lokale Werkzeuge ueber Tracker v326 und `map.snapshot.v1`.
Der In-Sim-Test bestaetigt aktive Route, korrekt gesetztes Flugzeug und
bedienbare Werkzeuge; Gestaltung und Werkzeugdarstellung erreichen den
Original-Kartentisch noch nicht. Missionsbriefing, Manifest und schreibende
Missionsaktionen sind weiterhin nicht Bestandteil dieses Protokollstands.

Der Quellstand von 0.4.1 ist lokal mit dem annotierten Git-Tag
`efb-v0.4.1-sdk-input` unveraenderlich markiert. 0.4.2 entsteht getrennt im
Branch `codex/efb-map-server-0.4.2`; weder der laufende Windows-SDK-Build von
0.4.1 noch der Alpha-Kanal werden dadurch veraendert. Die Tracker-Webclient-
Probe ist als separater Diagnosepfad erhalten. Nach dem positiven 0.4.1-
Fallbacktest entsteht in 0.4.2 additiv der erste echte tracker-gehostete
Kartentisch-View.

EFB 0.4.0 wurde mit dem offiziellen SDK 1.7.2 gebaut, nach dem In-Sim-Test aber
verworfen. Menueleiste, Designs und Werkzeuge hatten weder die optische noch
die funktionale Naehe zum Web-Kartentisch. Im Coherent-Host wurde der
Query-Schalter des E6B-Iframes nicht zuverlaessig als Embedded-Modus erkannt;
dadurch erschien die Entwicklungsmaske, waehrend die eigentlichen Scheiben
ausserhalb der sichtbaren Flaeche lagen beziehungsweise nicht geladen waren.
Mehrere moderne CSS-Kurzformen und Unicode-Piktogramme fuehrten zusaetzlich zu
verworfenem Layout und nicht darstellbaren Zeichen. 0.4.1 ersetzt diesen
Ansatz durch Kartentisch-nahe Toolbar- und Werkzeugkomponenten, ASCII-sichere
Bedienelemente, explizite Coherent-Geometrie sowie den echten interaktiven E6B
mit lokal vorgebuendelten Front- und Windscheiben.

EFB 0.3.0 wurde mit SDK 1.7.2 erfolgreich gebaut, im In-Sim-Test aber
verworfen: Header und Trackerstatus erschienen, die komplette Kartenflaeche
einschliesslich ihrer Bedienelemente blieb schwarz. Der Tilezugriff war dabei
extern erfolgreich; das Fehlerbild liegt vor der Tile-Darstellung. EFB 0.3.1
belegte auf einem System mit funktionierender 3D-Ausgabe, dass App, View-Switch
und Tracker-Poll weiterlaufen. Karten- und Statusflaeche blieben dennoch
unsichtbar. EFB 0.3.2 ersetzte deshalb die fuer Coherent verdaechtige
`inset`-Kurzform durch explizite Vollflaechen-Geometrie und startet Leaflet nur
bei messbarer Hostgroesse. Dadurch sind Karte, Flugzeugmarker und Zoom im
Simulator sichtbar und funktionsfaehig; die ueber Leaflet liegenden
Layer-/Follow-Bedienelemente nehmen jedoch noch keine Eingaben an. EFB 0.3.3
trennt diese Bedienelemente deshalb in eine eigene Pointer-Overlay-Ebene. Der
In-Sim-Test zeigt dort weiterhin: Leaflet-Zoom funktioniert, alle app-eigenen
Buttons bleiben ohne Wirkung. Die Analyse der mit SDK 1.7.2 ausgelieferten
`FSComponent`-Implementierung ergab, dass native JSX-`onClick`-Props nicht als
Listener registriert, sondern nur als HTML-Attribute gesetzt werden. EFB 0.3.4
bindet deshalb alle eigenen Buttons nach `onAfterRender` direkt ueber
`HTMLButtonElement.onclick`. Der In-Sim-Test von 0.3.4 bestaetigt Karte/Status,
Layerdialog, Layerauswahl und Follow als bedienbar. Dabei wurden drei
Darstellungsdetails fuer 0.3.5 festgelegt: 50 Prozent Basiskarten-Deckkraft bei
aktivem Aero-Overlay wie im Web-Kartentisch, dessen gelber 40-px-Flugzeugmarker
und eine rein darstellende Entprellung kurzzeitig leerer Missionssnapshots.
Bis zur Freigabe bleibt der Alpha-Kanal auf 0.2.0; es gibt keine automatische
Vorabinstallation des Karten-Prototyps.

## Verbindliche Architekturentscheidungen

Der vollstaendige Ziel-, Paritaets- und Feature-Gate-Vertrag steht in
`docs/Mission Runtime Authority Contract.md`. Fuer alle weiteren APT-Arbeiten
gilt damit verbindlich: Die bestehende App ist die Verhaltensreferenz; der
Tracker darf ihre Logik nicht angenaehert neu implementieren. Pro Run ist
entweder die vollstaendige App-Ausfuehrung oder nach atomarem Commit die
vollstaendige Tracker-Ausfuehrung aktiv.

Die Tracker-Desktop-App speichert den Opt-in fuer die experimentelle
APT-Missionsausfuehrung standardmaessig ausgeschaltet in ihren lokalen
Einstellungen. Sie reicht `VFR_MULTITOOL_APT_EXECUTION=1` ausschliesslich an
einen Alpha-Tracker weiter und setzt fuer Stable beziehungsweise bei
ausgeschaltetem Schalter explizit `0`. Eine moeglicherweise noch vorhandene
systemweite Testvariable kann Stable deshalb nicht versehentlich aktivieren.
Beim Umschalten wird eine laufende Engine kontrolliert neu gestartet.

1. Der Windows-Tracker wird schrittweise zur lokalen Ausfuehrungs- und
   Rechenebene. SimConnect, Telemetrie, Szenen, persistente Missionslaufzeit und
   spaeter die Missionsausfuehrung liegen dort.
2. EFB und Toolbar-Panel bleiben schlanke Darstellungen und senden
   Benutzerabsichten. Sie setzen niemals direkt Missionsphasen, Manifeststatus,
   Voice-Gates oder SimConnect-Werte.
3. Die Web-App bleibt fuer Missionserzeugung, V4-Semantik, Briefing, Contract,
   Profil und Cloud-Daten verantwortlich. Sie bleibt waehrend der Migration die
   Stable-Referenz.
4. Missionsregeln werden nicht aus Browserdateien in `tracker.js` kopiert. Sie
   werden zuerst als transport-, UI- und persistenzneutraler Kern extrahiert,
   den Web und Tracker mit denselben Tests ausfuehren koennen.
5. Pro Missionslauf gibt es genau eine schreibende Autoritaet. Web und Tracker
   duerfen nie gleichzeitig nach Last-write-wins denselben Zustand veraendern.
6. Der aktuelle experimentelle `mission-execution-core.js` ist ein
   Migrationsprototyp. Er gilt erst nach Golden-Master-Paritaet fuer Zustand,
   Manifest, UI-Modell, Effekte und Fehlerpfade als Ersatz der App-Logik.
7. Der EXE-Schalter waehlt keine Teilfunktionen aus. Alpha plus Opt-in erlaubt
   nur einen atomaren APT-Authority-Commit; ohne Commit bleibt der gesamte Run
   im bisherigen App-internen Ablauf.
8. Neue Funktionen sind additiv und werden ueber Capabilities ausgehandelt.
   Fehlt eine Capability, bleibt die Web-App Autoritaet und der betroffene
   Cockpit-Client zeigt einen begrenzten, erklaerten Fallback.
9. Alpha und Stable verwenden unveraenderliche Release-Artefakte. Ein getestetes
   Alpha-Artefakt wird durch Kanalumschaltung nach Stable promotet und nicht neu
   gebaut.

## Zielbild und Datenfluss

```text
Web-App: Missionserzeugung, Semantik, Briefing, Profil
                 |
                 | versioniertes Mission Execution Bundle
                 v
Tracker: autoritativer Missionskern, Persistenz, Telemetrie, Szenen
          |                                      ^
          | Snapshots                            | validierte Intents
          v                                      |
          gemeinsamer tracker-gehosteter Kartentisch
                     |                 |
                     v                 v
              MSFS-2024-EFB     MSFS-Toolbar-Panel

Web-App <---- Snapshots/Ereignisse ----> Tracker
           Beobachter/Fallback waehrend der Migration
```

Der Missionskern entscheidet aus einem alten Zustand und einem expliziten
Ereignis deterministisch den neuen Zustand. UI, Voice, Szenen und Transport
reagieren auf ausgegebene Effekte, besitzen aber keine versteckte eigene
State-Machine.

## Produktziel: Gemeinsame Cockpit-Oberflaeche

EFB und globales MSFS-Toolbar-Panel werden zwei duenne Hosts derselben
tracker-gehosteten Cockpit-Oberflaeche. Karte, Mission Control, Verlade-Manager,
Pax-Interaktion, Voice-Status, Checklisten und Werkzeuge werden nicht pro Host
dupliziert. Host-spezifisch bleiben nur Paketregistrierung, Fenster-Lifecycle,
Groessen-/Fokusbehandlung, Offline-Fallback und das Schliessen des jeweiligen
MSFS-Fensters.

Die Web-App bleibt fuer Missionserzeugung, Auswahl, Semantik, Briefing und
Annahme verantwortlich. Eine bereits angenommene und vorbereitete Mission soll
anschliessend wahlweise ueber Web-App, EFB oder Toolbar-Panel bedient werden
koennen. Zum verbindlichen Cockpit-Funktionsumfang gehoeren langfristig:

- Mission vorbereiten und ueber die universelle Startkette beginnen;
- den vom Missionskern erlaubten Ground-Action-Schritt ausfuehren und eine
  fachlich abgeschlossene Mission schliessen;
- einen laufenden Auftrag nur ueber einen getrennten, ausdruecklich
  bestaetigten Abort-/Reset-Pfad abbrechen;
- Missionsladung, Pickup, Unload und optionalen Bordbestand im zentralen
  Verlade-Manager bearbeiten, unterschreiben und bestaetigen;
- kontextuell erlaubte Pax-Aktionen wie Missionsstatus, Orientierung,
  Wohlbefinden, Wetter-/Ladungsfrage, Fundmeldung und profilspezifische
  Interaktionen ausloesen;
- Voice-Antworten und Missionsansagen anfordern, anzeigen und abspielen sowie
  Wiedergabezustand, Stopp/Stumm und erlaubte Wiederholung bedienen.

Keiner dieser Clients erhaelt freie Setter fuer Phase, Erfolg, Cargo-Status
oder Voice-Flags. Er zeigt `allowedActions` und `blockingReasons` aus dem
autoritativen Snapshot und sendet ausschliesslich versionierte Intents mit
erwarteter Revision. Start, Pickup, Unload, Farewell, Deboarding und Close
durchlaufen weiterhin exakt die Gates aus `docs/Mission Flow Reference.md`.

Bei gleichzeitig geoeffneter Web-App, EFB und Toolbar-Panel darf eine Ansage
nur einmal hoerbar werden. Der Tracker fuehrt deshalb langfristig die
gemeinsame Voice-/Effekt-Queue und vergibt pro Missionslauf genau einen aktiven
Audio-Playback-Owner. Die Clients zeigen denselben Text und Queue-Zustand;
welcher Prozess die Audiodaten erzeugt und ausgibt, wird hinter dem
versionierten Voice-Vertrag gekapselt. API-Keys und andere Zugangsdaten werden
nie an EFB oder Toolbar-Panel ausgeliefert.

## Produktziel: Kartentisch im EFB

Der Kartentisch mit seinen flugrelevanten Werkzeugen ist das zentrale
Produktziel der EFB-App. Hauptmenue und Pinnwand muessen nicht ins EFB
uebernommen werden. Das EFB soll langfristig die cockpitgerechte Karten- und
Missionsoberflaeche sein, waehrend die Web-App fuer Missionsauswahl, Planung und
umfangreiche Verwaltung verfuegbar bleibt.

Der bestehende `map.js`-Kartentisch wird nicht als Ganzes in die EFB-App
kopiert. Er ist stark an DOM, globale Web-App-Zustaende, `localStorage`,
Missionsruntime und externe Datenquellen gekoppelt. Wiederverwendbare Geometrie,
Klassifikation und Darstellungskonfiguration werden schrittweise in reine
Module extrahiert. Web-Kartentisch und EFB erhalten getrennte, fuer ihre
Oberflaeche passende Renderer auf denselben Vertraegen.

### Geplante Kartenfunktionen

- Flugzeugposition, Kurs, Track, Hoehe, Geschwindigkeit und Auto-Follow
- aktuelle Route, Legs, Wegpunkte, Direktlinie und Fortschritt
- Missionsziele, Suchgebiete, Survey-Muster, Korridore und Szenenhinweise
- Basiskarten und ausgewaehlte Luftfahrt-Overlays
- Flugplaetze, Navaids, Luftraeume, AIP-Verweise und relevante Detailkarten
- Wetter, Wind, Radar, VFR-Index und spaeter Terrain-Avoid
- Messen, Zeichnen, Markierungen und touchgerechte Kartenwerkzeuge
- Hoehenprofil, Leg-Informationen und kompakte Flug-/Missionsstatusanzeige
- optionale Cockpitwerkzeuge wie Stoppuhr, Rechner und E6B

### Karten-Verantwortungsgrenzen

- Das EFB rendert Karte, Marker und lokale UI-Zustaende wie Zoom, Follow,
  Layerauswahl, Messung und nicht missionskritische Zeichnungen.
- Der Tracker liefert hochfrequente Flug- und Traffic-Daten, Route,
  Missionsgeometrie, abgeleitete Warnungen und spaeter gecachte Datenprodukte.
- Web-App beziehungsweise Worker bleiben zunaechst Quelle fuer Planung,
  Wetter-, AIP-, OpenAIP-, GAFOR- und Hindernisdaten. Der Tracker stellt diese
  schrittweise ueber kontrollierte lokale Endpunkte bereit, damit das EFB nicht
  von vielen externen CORS-/CSP- und Authentifizierungswegen abhaengt.
- Externe Karten- und Overlayquellen werden vor Uebernahme einzeln auf
  Nutzungslizenz, Attribution, CORS, Canvas-Kompatibilitaet und Cache-Regeln
  geprueft. Kartenkacheln werden nicht ungeprueft gespiegelt oder offline
  gespeichert.

### Karten-Ausbaustufen

1. `K0 Map Shell`: lokal gebuendeltes Leaflet, eine Basiskarte, Flugzeugmarker,
   Pan/Zoom, Auto-Follow und robuste Touch-/Orientation-Tests.
2. `K1 Flight Map`: Route, Legs, Wegpunkte, Fortschritt, Direktlinie, Messen und
   grundlegende Flugdatentafeln.
3. `K2 Mission Map`: Missionsziele und -geometrie aus `mission.snapshot.v2`
   beziehungsweise einem getrennten `map.snapshot.v1`; weiterhin read-only.
4. `K3 Aviation Layers`: Flugplaetze, Navaids, Luftraeume, Wetter und
   AIP-Verweise ueber klar versionierte Datenadapter.
5. `K4 Advanced Tools`: Zeichnen, Hoehenprofil, Traffic, VFR-Index,
   Terrain-Avoid und weitere rechenintensive Layer nach Performance- und
   Quellenpruefung.

Ein erster Karten-Prototyp benoetigt noch keine Tracker-Autoritaet ueber den
Missionskern. `flight.snapshot.v1` reicht fuer `K0`; Mission Snapshot v2 und der
spaetere Missionskern erweitern dieselbe Karte danach um Missionsinhalt und
validierte Aktionen.

Fuer den 0.3.0-Prototyp sind die beschriftete OpenTopoMap und das
VFR-/Aero-Overlay als Default festgelegt. Alternative Basiskarten sowie DFS-,
FAA- und DWD-Overlays sind opt-in und werden erst nach Auswahl angefordert. Bei
direkten Online-Tile-Anfragen sehen die jeweiligen Anbieter technisch bedingt
IP-Adresse, Zeitpunkt, Zoomstufe und Kachelkoordinaten, jedoch keine Pilot-,
Missions- oder Tracker-Zugangsdaten. Die Auswahl bleibt lokal gespeichert; ein
eigener Offline-Cache ist nicht Teil von K0.

Source-Kandidat 0.4.1 kombiniert die ersten read-only Teile von K1, K2 und K4:
Tracker v326 projiziert aus dem persistenten Resume-Bundle Route, Wegpunkte,
aktives Leg, Restdistanz, Cross-Track, Missionsziel/POI-Kette und ein
planbasiertes Hoehenprofil in `ga.map-snapshot.v1`. Der Snapshot enthaelt keine
Story-, Passenger-, Cloud- oder Zugangsdaten. Das EFB rendert diese Projektion
mit eigenem Leaflet-/SVG-Renderer. Classic, Retro, NAV/COM, OPS 1940 und
Windows 95 sind lokale EFB-Designs; Menueleiste und Hoehenband werden lokal
persistiert. Uhr/Stoppuhr und Rechner laufen rein lokal. Der bestehende E6B
wird nicht als vereinfachte Maske nachgebaut: Front- und Windscheibe sowie die
vorhandene Drag-, Dreh-, Flip- und Zoom-Logik werden als lokale Assets
gebuendelt. Ein volles Terrainprofil bleibt K4: 0.4.1 kennzeichnet sein
Hoehenband explizit als Planprofil und erfindet keine
fehlenden Terrainpunkte.

Source-Kandidat 0.4.2 verwendet eine zweite Hostgrenze. Tracker v327 liefert
hinter `efb.web-client.v1` eine dedizierte read-only Seite unter `/efb/v1/`;
die kleine Transportprobe bleibt unter `/efb/v1/probe/` erreichbar. Der echte
View extrahiert den originalen Kartentisch-DOM aus `index.html`, verwendet die
originale `styles.css`, `map-utility-tools.js`, Leaflet- und E6B-Assets und
fuellt die Oberflaeche ueber einen kleinen Tracker-Hostadapter. `map.js` und
`profile.js` werden wegen ihrer Kopplung an Cloud, Missionsruntime und globale
Web-App-Zustaende nicht als Ganzes geladen. Route, Missionsgeometrie,
Navigation und Planprofil kommen weiter ausschliesslich aus
`map.snapshot.v1`; Missionen bleiben read-only. Das EFB zeigt die `App-Karte`
nur bei ausgehandelter Capability, ohne v327 bleibt die native 0.4.1-Karte
vollstaendig aktiv.

Der lokale Browser-Gate vom 2026-08-11 bestaetigt Original-Styles, Route,
Flugzeugmarker, Kompass, Planprofil, Designs, Toolbar, Layer und die originalen
Werkzeuge. Stoppuhr, Rechner (`7 + 8 = 15`) und der echte E6B inklusive Flip
auf die Windscheibe liefen ohne Scriptfehler. Tracker v327 und EFB 0.4.2 wurden
danach auf Windows gebaut und durchs offizielle SDK geschickt. Der Coherent-
In-Sim-Test lud zwar das originale HTML/CSS-Grundgeruest, initialisierte aber
die externe JavaScript-Kette nicht: Karteninhalt und Hostanpassungen fehlten,
waehrend `/efb/v1/assets/host.js` am laufenden Tracker mit HTTP 200 erreichbar
blieb. Der originale Schliessen-Handler konnte in diesem Zustand zudem eine
noch nicht definierte Hostfunktion aufrufen.

0.4.3/v328 ist der isolierte Diagnose- und Haertungskandidat. Ein kleiner
Inline-Bootstrap stellt den Schliessen-Pfad bereits vor allen externen
Skripten bereit, laedt Leaflet, Map-Kern, Werkzeuge und Hostadapter danach
explizit in Reihenfolge und meldet Bootstufen sowie Fehler an den begrenzten
Loopback-Endpunkt `/api/v1/client-log`. Ein zufaelliger iframe-Channel ergaenzt
die Parent-Pruefung, weil Coherent `MessageEvent.source` nicht in jeder
Konstellation verlaesslich erhaelt. Diese Diagnosedaten sind nicht
missionsautorativ und koennen weder SimConnect noch Missionszustand aendern.

Der In-Sim-Log von 0.4.3 hat die Transport- und Reihenfolgefrage geklaert:
alle Assets wurden mit HTTP 200 geladen und der Inline-Bootstrap sowie der
Schliessen-Channel liefen. Coherent verwarf jedoch `map-shell-core.js` an
Optional Chaining (`?.`) und `map-utility-tools.js` an Object Spread (`...`).
Der anschliessende Hostfehler an `API.normalizePreferences` war nur eine Folge
des nicht angelegten Map-Kerns. 0.4.4/v329 entfernt Optional Chaining,
Nullish Coalescing und Spread aus der gesamten ausgelieferten Map-/Werkzeug-/
E6B-Skriptkette, installiert kleine Runtime-Polyfills und beantwortet die nur
durch geerbte App-CSS angefragten `bg.jpg`/`map.jpg` lokal mit einem
transparenten Platzhalter.

Der In-Sim-Test von 0.4.4/v329 bestaetigt anschliessend den vollstaendigen
Hoststart, Karte, Flugzeug, Route, Toolbar und Trackerstatus. Die rotierende
Logdatei reduzierte eine vorhandene 353-MB-Datei beim Start wie vorgesehen.
Die Interaktion legte aber zwei weitere Coherent-Laufzeitluecken offen:
`String.trimEnd()` brach den Rechner ab und `Array.flatMap()` stoppte den E6B
noch vor dem Abruf seiner Scheiben-JSONs. Freihandzeichnen war im schlanken
Hostadapter noch nicht implementiert. Zudem meldeten Child und Parent den
unveraenderten Livezustand jede Sekunde und Route sowie Flugzeugmarker wurden
haeufiger als erforderlich neu gesetzt.

Tracker v330 liefert deshalb den tracker-gehosteten Kartentischstand 0.4.5
ohne neues Community-Package. Der Bootstrap und der getrennte E6B-iframe
erhalten die fehlenden Methoden; E6B-Fehler werden ueber den begrenzten
Diagnosepfad sichtbar. Rechner, Stoppuhr, E6B-Flip und Freihandzeichnen sind
im lokalen End-to-End-Browsertest bedienbar. Parent-Status wird nur noch bei
Zustandswechseln gesendet, Route nur bei veraenderter Geometrie neu aufgebaut
und der Flugzeugmarker nur bei tatsaechlicher Bewegung beziehungsweise
Headingaenderung aktualisiert.

Tracker v331 liefert den tracker-gehosteten Kartentischstand 0.4.6 ebenfalls
ohne neues Community-Package. Die Web-App legt ein optionales, auf 96 Punkte
begrenztes `mapProfile` getrennt vom Cloud-Missionspayload in das autoritative
Tracker-Resume-Bundle. Damit kann `/api/v1/map` das echte Terrainprofil samt
Planhoehe an das EFB projizieren. Die Leg-Pfeile schalten eine lokale
Wegpunktvorschau mit Distanz, Bearing und gestrichelter Vorschauverbindung;
sie veraendern weder Mission noch Route. Telemetrie-, Positions- und
Legfenster sind verschiebbar, einzeln schliessbar und ueber `Infos`
wiederherstellbar. Feste Leaflet-Panes, abgeschaltete Tile-/Zoom-Fades und
zustandsabhaengige Updates verhindern konkurrierende Layer-Reihenfolgen.

Tracker v332 liefert Hoststand 0.4.7. Die Basis bleibt beim spaeter eintreffenden
Aero-Layer voll sichtbar, statt durch zwei hintereinander angewendete
Opacity-Stufen fast zu verschwinden. Zeichenkoordinaten werden zwischen dem
tatsaechlich gerenderten Coherent-Rechteck und Leaflets interner
Containergroesse skaliert. Das E6B erhaelt im Parent eine eigene transparente
Drehflaeche und sendet Rotationsdeltas an das iframe; dadurch ist die Scheibe
auch dann bedienbar, wenn Coherent Pointer nicht zuverlaessig durch das iframe
reicht. Der Schliessen-Knopf des Legfensters ueberdeckt die Vor-/Zurueck-Pfeile
nicht mehr. Die Kopfleiste ergaenzt Anzeige, Mission, Checklisten, Layer und
Werkzeuge; das Seitenmenue zeigt den read-only Tracker-Missionsstatus sowie
lokal gespeicherte EFB-Checklisten. Ein begrenzter `map-profile`-Logeintrag
unterscheidet echtes Tracker-Terrain klar vom Planfallback.

Der v332-In-Sim-Test zeigt zwei verbleibende Transportfehler: Coherent verliert
nach einer Kartenbewegung die direkt bei externen Tile-Hosts angeforderten
Basiskacheln, waehrend lokale Route und Aero-Geometrie stehen bleiben. Ausserdem
wurde ein schon ohne `mapProfile` gespeicherter Authority-Run nach dem
asynchronen Terrainabruf der Web-App nicht erneut zum Tracker geschrieben.
Tracker v333/Host 0.4.8 leitet die fest erlaubten Basis-, Aero- und DFS-Kacheln
des Kartentisches deshalb ueber den Loopback-Server und einen auf 32 MiB
begrenzten RAM-Cache. Die Web-App stoesst nach ihrem ohnehin stattfindenden
Terrainabruf sofort ein Authority-Snapshot-Update an. Es entsteht weder ein
neuer Worker-Aufruf noch ein weiterer Terrain-Drittanbieterpfad im Tracker.

Der v334-In-Sim-Test bestaetigt zwar erfolgreiche Tile-Antworten des lokalen
Proxys, die Loopback-Bilder bleiben im Coherent-Kartentisch aber schwarz. Die
parallel getestete native EFB-Karte rendert dieselben Quellen ueber direkte
HTTPS-URLs. Tracker v335/Host 0.5.0 verwendet deshalb diesen bestaetigten Pfad
zuerst und behaelt Backup-URL sowie begrenzten Tracker-Proxy pro Kachel als
Fallback. Ein einmaliges `map-tile`-Diagnoseereignis nennt die tatsaechlich
sichtbare Quelle. Der lokale Entwicklungsserver deaktiviert Service Worker
und App-Caches auf Localhost/privaten LAN-Adressen; damit kann ein alter Stand
wie `v1603` nicht mehr unbemerkt gegen eine aktuelle Alpha-App schreiben.

Der v335-In-Sim-Test bestaetigt den direkten Tilepfad und damit eine dauerhaft
sichtbare Karte. Das fehlende Terrainband stammt nicht aus der EFB-Projektion:
die getestete Alpha `ga-dispatcher-v1619` enthaelt den spaeten Authority-
Profilpush noch nicht und lieferte laut Log nur `planned-only`. Tracker
v336/Host 0.5.1 dimmt bei aktivem Aero-Layer die Basiskarte wie der originale
Kartentisch (Basis 0,5, Aero 0,65). Der Webstand v1621 schreibt nach
Missionsstart jede tatsaechliche Routenmutation sofort in den bestehenden
Authority-Snapshot, verwirft dabei ein veraltetes Profil und sendet nach dem
asynchronen Terrainabruf denselben Snapshot erneut mit Hoehenpunkten. Der
Tracker protokolliert jeden relevanten Wechsel als `MISSION_MAP_AUTHORITY`.

Der v336-In-Sim-Test bestaetigt sichtbare Kartenkacheln, aktive Route und das
Tracker-Terrainprofil. Routenmutationen kamen jedoch erst mit dem naechsten
10-Sekunden-Runtime-Snapshot an; der Coherent-Renderer liess dabei Teile der
alten Vektorroute stehen. E6B-Drehgesten erzeugten keine `e6b-action`-Events,
waehrend normale Buttons funktionierten, und Checkbox-`change` wurde ebenfalls
nicht verlaesslich ausgeloest. Tracker v337/Host 0.5.2 sendet deshalb nach einer
Routenmutation einen kurzen Settle-Snapshot, ersetzt Route/Geometrie/Preview als
neue Leaflet-Gruppen mit separaten SVG-Renderern, akzeptiert am E6B zusaetzlich
Mouse-/Touch-Gesten und schaltet Checklistenpunkte ueber einen expliziten
Click-Pfad. Nicht darstellbare E6B-Symbole wurden durch ASCII-Beschriftungen
ersetzt.

Tracker v338/Host 0.5.3 transportiert zusaetzlich ein begrenztes Profilpaket
mit hoechstens 96 Terrainpunkten, 64 Hindernissen und 48 Luftraeumen ueber den
bestehenden Authority-Snapshot. Der Tracker normalisiert diese Daten und stellt
sie dem EFB ausschliesslich lokal ueber `127.0.0.1` bereit. Der EFB-Kartentisch
rendert daraus Profil-Luftraeume und Hindernisse, zeigt Positions- und
Frequenzkontext, bietet `Was ist hier?`, bedienbare Profilregler und einen
vertikalen Profilgriff. Die E6B-Windseite leitet nun auch Schieber- und
Windpunktgesten an den eingebetteten Originalrechner weiter. Der Zeichenpfad
nutzt Leaflets echte Containerkoordinaten und einen eigenen SVG-Renderer.
Der dynamische HDG-Profilmodus bleibt eine spaetere lokale Tracker/EFB-Aufgabe;
v338 uebertraegt weiterhin das Routenprofil und keinen sekundenweisen
HDG-Komplettsnapshot durchs Relay.

Tracker v339/Host 0.5.4 trennt die Coherent-spezifische E6B-Bedienung wieder
streng von den gemeinsam genutzten App-Dateien. Die normale Local-/Alpha-App
verwendet damit unveraendert den Original-E6B und die Original-Profilbuttons;
nur die im Tracker eingebettete EFB-Kopie enthaelt Mouse-/Touch-Hilfen fuer
Windschieber und Windpunkt. Die EFB-Kopfleiste fasst Anzeige, Mission und
Werkzeuge in Klappmenues zusammen. Ein 650-ms-Langdruck auf die Karte oeffnet
einen erweiterten lokalen Kontext mit Hoehenband, Routenpunkt, Terrain,
Frequenz und den im Snapshot vorhandenen Luftraeumen. Hindernisse werden nach
Typ als Windrad, Strommast oder Mast/Turm gerendert. Vollstaendige
Original-Paritaet fuer AIP, METAR und spontane POI-Abfragen benoetigt spaeter
einen lokalen On-demand-Kontextvertrag mit dem Tracker.

Der erste Local-Test von v339 zeigte, dass die Trennung noch nicht vollstaendig
war: E6B-HTML und -CSS wurden weiterhin gemeinsam synchronisiert und die
normale E6B-Runtime meldete `localControls: false`. Dadurch waren in Local das
Original- und das Coherent-Ersatzset gleichzeitig sichtbar; das innere Set
wirkte beim Verschieben nicht fest am Instrument. Tracker v340/Host 0.5.5
stellt die normalen E6B-HTML-/CSS-/JS- und Werkzeugdateien exakt auf den
unveraenderten Alpha-Stand zurueck. HTML, CSS, Runtime-JS und Werkzeug-JS des
EFB sind nun vier ausdruecklich geschuetzte Forks. Der Asset-Sync bricht ab,
wenn einer dieser Forks fehlt, und die App verwendet wieder nur ihr eigenes,
am Instrument verankertes Buttonset.

Der anschliessende Local-Test zeigte ausserdem eine aeltere feste E6B-
Arbeitsflaeche: Das eingebettete Instrument lief in einem auf `320%` der
Panelgroesse begrenzten Iframe und konnte auf breiten Bildschirmen deshalb
nicht bis an die sichtbaren Kartentischraender geschoben werden. Webstand
`ga-dispatcher-v1626` passt den normalen App-Iframe beim Oeffnen, Skalieren und
bei Viewport-Aenderungen an den tatsaechlich sichtbaren Browser-Viewport an.
Die Instrumentgroesse bleibt unveraendert; nur sein Bewegungsraum folgt nun
der realen Fensterbreite und -hoehe. Der geschuetzte Coherent-/EFB-Fork bleibt
davon unberuehrt.

Der anschliessende In-Sim-Test zeigte, dass der 650-ms-Karten-Langdruck im
Coherent-EFB nicht ausloest. Der Host hatte diesen Pfad ausschliesslich an
`pointer*`-Events gebunden, obwohl der Simulator bei bereits reparierten
EFB-Eingaben je nach Oberflaeche `mouse*`- oder `touch*`-Events liefert. Der
EFB-Host normalisiert deshalb nun alle drei Eingabefamilien, liest
Touch-Koordinaten auch aus `touches` beziehungsweise `changedTouches` und
beendet die Geste ueber Window-Listener. Synthetische Doppelereignisse werden
entprellt. Diese Aenderung betrifft nur
`ga-tracker-client/tracker-efb-kartentisch-host.js`; normale App-Dateien und
ihre Eingabepfade bleiben unveraendert.

Der In-Sim-Test von v341 bestaetigte danach den Karten-Langdruck, deckte aber
den fachlich falschen Platzhalterpfad auf: Koordinaten und Popup-Anker kamen
vom gedrueckten Punkt, waehrend Terrain, Luftraum und Objektkarte weiterhin
vom naechsten Routenprofilpunkt beziehungsweise Wegpunkt stammten. Host
0.5.7/v342 ersetzt diese Naeherung durch den additiven, read-only
Loopback-Vertrag `map.context.v1` unter `/api/v1/map-context`. Der Tracker
fragt fuer die explizit gedrueckten Koordinaten OpenAIP ueber den vorhandenen
GA-Proxy sowie Open-Meteo Elevation und Forecast ab, begrenzt Radius,
Antwortgroesse, Timeout und RAM-Cache und liefert Teilresultate bei
Quellenfehlern. Der Benutzer hat die dafuer notwendige Weitergabe der
gedrueckten Koordinaten am 2026-08-12 ausdruecklich freigegeben.

Das EFB zeigt daraus das tatsaechliche Gelaende, eigene Hoehe, die am Punkt
enthaltenen Luftraeume samt Grenzen/Frequenzen, Punktwetter und nur ein im
aktuellen Kartenmassstab nahes Luftfahrtobjekt. Routenwegpunkte werden nicht
mehr als Ortsinhalt eingesetzt. Hoehenband, Wolken-/Niederschlagshinweis,
Luftraumkarten, Wetterkarte und Windrose orientieren sich staerker am
Original-Kontextmenue der App. Normale App-Dateien bleiben unveraendert.

Der folgende In-Sim-Vergleich von v342 bestaetigte die korrekte Ortsbindung,
zeigte aber zwei verbleibende UI-Luecken: Die native Karte blieb trotz
Tracker-Verbindung als manuell waehlbare Parallelansicht bestehen und der
Punktkontext war dichter und deutlich kleiner gesetzt als das Original.
EFB-Sourcekandidat 0.4.5 macht die native Karte deshalb zu einer reinen
Tracker-aus-Fallback-Karte. Sie zeigt nur Basiskarte/Aero-Overlay, letzte Route
und letzte Position; Positionsbanner, Kompass, Profil, Werkzeuge und Status-
Navigation bleiben dort unsichtbar. Die schmale Fallback-Menueleiste liegt
unterhalb des Simulator-Chromes und erklaert ihren Zustand. Sobald
`efb.web-client.v1` verfuegbar ist, wechselt die App ohne Benutzereingriff in
den tracker-gehosteten Kartentisch; bei Verbindungsverlust kehrt sie zur
Fallback-Karte zurueck.

Tracker v343/Host 0.5.8 vergroessert Popup, Schrift, Zeilenabstand und
Touchflaechen, ordnet Hoehenband und Detailkarten ueber identische nummerierte
Luftraummarker zu und blendet den Kompass waehrend des Kontexts aus. Nahe
Flugplaetze erhalten eine App-nahe Vollansicht mit ICAO/Name, Hoehe,
Entfernung/Peilung, Pisten, Frequenzen, AIP-Link sowie eingebettetem
Punktwetter, Windrose, QNH und abgeleiteter Flugwetterkategorie. Eine
Assetrevision in Host-CSS/-JS und iframe-View verhindert, dass Coherent nach
einem Trackerwechsel den vorherigen Hoststand aus dem Cache verwendet.

## Roadmap

### TP0 - Toolbar-Panel Plattform-Spike

Status: als Ziel festgelegt, noch nicht implementiert

Ein getrenntes, nicht fuer Stable bestimmtes Community-Package prueft zuerst
die reale MSFS-2024-Hostgrenze. Der Spike bleibt vollstaendig read-only und
laedt denselben tracker-gehosteten Kartentisch wie das EFB. Nachzuweisen sind:

- Registrierung und Sichtbarkeit als globales Toolbar-Panel;
- Laden von `http://127.0.0.1:49880/efb/v1/` im Coherent-Host;
- Maus, Touch, Wheel, Tastaturfokus, Pan/Zoom und Leaflet-Overlays;
- Resize, minimale Groesse, Abdocken, Oeffnen/Schliessen und erneutes Oeffnen;
- eindeutiger Host-/Session-Channel und korrekte `ready/live/error/close`-
  Nachrichten;
- Tracker-aus-Fallback ohne Reload-Schleife;
- keine Mutation von Mission, Cargo, Pax, Voice oder SimConnect.

Die oeffentliche MSFS-2024-SDK-Dokumentation beschreibt frei erweiterbare
Simulator-UI derzeit nicht als stabilen Add-on-Vertrag und markiert Teile des
Toolbar-Panel-Listeners als Work in Progress. Deshalb wird Paketregistrierung
und Distributionsfaehigkeit am installierten SDK und im Simulator nachgewiesen,
bevor ein Releasevertrag oder Desktop-Autoupdate aktiviert wird.

### TP1 - Gemeinsamer Cockpit-Host

Status: lokal implementiert; realer Gesamtnachweis ausstehend

Nach positivem TP0 wird `/efb/v1/` zu einem gemeinsamen Cockpit-View mit
explizitem `host=efb|toolbar`-Kontext. Der Kontext darf nur Chrome, Layout,
Input- und Close-Lifecycle beeinflussen. Daten, Mission Control, Werkzeuge und
fachliche Aktionen bleiben dieselben Quellen und Komponenten. EFB und Panel
verwenden getrennte zufaellige Client-/Window-Channels, aber keine getrennte
Missionswahrheit. Zwischen EFB und Panel gibt es kein „Mission hierher
uebernehmen“-Banner. Beide bleiben parallel synchron; Konflikte werden durch
`commandId`, erwartete Revision und den anschliessenden autoritativen Snapshot
aufgeloest. Der bestehende Uebergabedialog bleibt auf einen echten
Web-Runtime-Owner-Wechsel zwischen Browsern/Geraeten begrenzt.

### TP2 - Mission Start, Abschluss und Abbruch

Status: geplant; setzt E2 bis E5 und Tracker-Authority fuer das jeweilige
Rezept voraus

Die Cockpit-Clients erhalten zuerst die universellen Missionsaktionen:

- `prepare_mission`, danach die vorhandenen Boarding-/Load-Gates;
- `confirm_load` und `start_mission` nur bei passender Phase und Revision;
- `request_close` nur nach autoritativem `ready_to_close`;
- `abort_mission` beziehungsweise `reset_mission` nur getrennt vom normalen
  Abschluss, mit sichtbaren Folgen und ausdruecklicher Bestaetigung.

Ein Button darf nie mehrere fachliche Gates ueberspringen. Insbesondere ist
`start_mission` kein Shortcut um Boarding, Pflichtladung, Signatur,
Verladebestaetigung oder Scene-ACK herum.

### TP3 - Verlade-Manager und Pax-Interaktion

Status: geplant; setzt transportneutrale Cargo-/Manifest- und Pax-Actions voraus

Der zentrale Verlade-Manager wird als gemeinsamer View auf denselben
Manifestvertrag projiziert. Unterstuetzt werden `load`, `pickup`, `unload` und
`equipment`, Item-Aenderungen, getrennte Signatur-Scopes und die jeweilige
Bestaetigung. Der Tracker beziehungsweise Missionskern validiert jede Mutation
und wendet Payload nur ueber den bestehenden Cargo-/SimConnect-Adapter an.

Pax-Interaktion ist eine Allowlist aus `allowedActions`, keine frei aufrufbare
Sammlung von Voice-Funktionen. Allgemeine Aktionen und profilspezifische
Aktionen wie Fire-Watch-Meldungen oder Trainingsentscheidungen werden als
versionierte Intents modelliert. Sie duerfen nur den passenden Core-Event
ausloesen; Text, Voice und Szene bleiben daraus abgeleitete Effekte.

### TP4 - Gemeinsame Voice-Wiedergabe

Status: lokaler End-to-End-Schnitt im v364-/Desktop-1.6.3-Kandidaten
implementiert; reale Coherent-/Toolbar-In-Sim-Freigabe steht aus

Voice wird in transportneutrale Auswahl/Queue, Text-/Audio-Erzeugung und
Playback getrennt. EFB und Toolbar-Panel koennen erlaubte Ansagen anfordern,
den aktuellen Sprecher/Text sehen, Wiedergabe stoppen oder stummschalten und
eine vom Vertrag freigegebene letzte Ansage wiederholen. Der Tracker
dedupliziert per `effectId`, verwirft spaete Antworten nach End-Lock und stellt
sicher, dass genau ein Playback-Owner die Ansage ausgibt. Voice darf weiterhin
keine Missionsphase oder Erfolgskriterium bestimmen.

Der erste vertikale Schnitt speichert den aktiven Provider-Key
Windows-benutzergebunden mit Electron `safeStorage`/DPAPI, uebergibt ihn nur
ueber die lokale Tracker-`stdin`-Pipe und erzeugt deduplizierte TTS-Jobs im
Tracker. Die Loopback-API trennt Jobstatus, Audiostream und Playback-Lease. Die
Web-App verwendet Tracker-TTS zuerst und behaelt die bisherige Browser-TTS als
Fallback. Das gemeinsame Audio-Menue besitzt nun
`Audio auf diesem Geraet abspielen`. Web, EFB und spaeter Toolbar melden diese
Praeferenz in ihrer kurzlebigen Cockpit-Sitzung. EFB/Toolbar koennen die
aelteste fertige Ansage pollen, exklusiv leasen, direkt vom Tracker streamen
und nach erfolgreichem Ende abschliessen. Noch offen sind die fachliche
Voice-Aktionsprojektion ausserhalb der nun migrierten Boarding-Ansage,
Farewell-/End-Lock-Tests gegen den migrierten
Execution-Core, Remote-Audio ueber den Relay-Pfad und der reale
Coherent-/Toolbar-Playback-Test.

### TP5 - Getrennter Panel-Rollout

Status: geplant

Das Toolbar-Panel bleibt mindestens bis zum positiven SDK-, In-Sim-,
Lifecycle- und Schreibintent-Test ein getrennt versioniertes
Community-Package. Alpha und Stable referenzieren unveraenderliche Artefakte;
ein Panel-Fehler darf Installation oder Stable-Funktion des EFB nicht
beeintraechtigen. Der Tracker-Desktop-Manager darf Installation und Update erst
nach festgelegtem Paketvertrag anbieten.

### E0 - Read-only EFB stabilisieren

Status: in Alpha-Test

Testergebnis 2026-08-08: EFB 0.2.0 laeuft auf dem primaeren Testsystem sowohl
am physischen Cockpit-EFB als auch im 2D-Panel ohne Orientation-Flapping.
Tracker v324, Flugtelemetrie und der technische Missionssnapshot werden
angezeigt. Der Gegentest auf dem urspruenglich betroffenen Testsystem steht noch
aus. Eine alte beendete Mission kann in `mission.snapshot.v1` weiterhin als
letzter technischer Zustand erscheinen; Snapshot v2 muss aktive und letzte
Mission eindeutig trennen.

- EFB 0.2.0 ueber den Tracker-Desktop-Manager installieren und aktualisieren.
- Portrait/Landscape in den betroffenen Flugzeugen sowohl am physischen
  Cockpit-EFB als auch im 2D-Pop-out pruefen.
- Ohne Tracker, mit Tracker, mit aktivem Flug und mit aktiver Mission testen.
- Tracker-Neustart, EFB-Schliessen/Oeffnen sowie Offline-/Recovery-Anzeige
  pruefen.
- Browser/Web-Mission parallel gegenpruefen; 0.2.0 darf den bestehenden Ablauf
  nicht veraendern.
- Nach Freigabe exakt das Alpha-ZIP nach Stable promoten.

### E1 - `mission.snapshot.v2`

Status: erster Authority-/Resume-Unterbau implementiert, Alpha-Test ausstehend

Die Web-App bleibt Missionsautoritaet und uebergibt dem Tracker einen
sanitisierten, reicheren Lesezustand. Der Tracker persistiert und serviert ihn
lokal. Der Snapshot soll mindestens enthalten:

- `missionId`, `runId`, `recipeId`, `missionType`, `taskDomain`
- Lifecycle-, Runtime- und fachliche Unterphase
- Etappen, aktuelle Etappe und naechster Schritt
- `allowedActions` und strukturierte `blockingReasons`
- reduzierte Cargo-/Boarding-/Deboarding-Zustaende
- aktive untergeordnete Workflows, zunaechst read-only
- `revision`, `updatedAt`, `authority` und `stateHash`

Die bestehende `/api/v1/mission`-Antwort bleibt fuer EFB 0.2.0 erhalten. Eine
neue Capability, beispielsweise `mission.snapshot.v2`, schaltet die reichere
Darstellung gezielt frei. Zugangsdaten, Pilot-PIN und unnoetige persoenliche
Daten duerfen nicht in den Snapshot gelangen.

#### E1a - Persistenter Mission-Run und Geräteuebergabe (Tracker v325)

Der erste v2-Unterbau loest den bisherigen Split-Brain-Fall, ohne die gesamte
fachliche State-Machine bereits in den Tracker zu kopieren:

- Der Tracker persistiert genau einen `activeRun` in
  `mission-authority-v1.json`. Der Run enthaelt `missionId`, `runId`,
  `ownerClientId`, Revision, Phase, Resume-Bundle und ein begrenztes
  Effektjournal.
- `mission.authority.v1` und `mission.snapshot.v2` werden nur im neuen
  Relay-Hello angeboten. Fehlt die Capability, verwendet die Web-App weiterhin
  unveraendert den v320-Vertrag.
- Ein Missionsstart muss zuerst `mission_authority_acquire` erfolgreich
  abschliessen. Ein anderer Missionslauf erhaelt `conflict`; der abgelehnte
  Befehl darf weder Status noch Simulatorszene veraendern.
- Eine fremde App loescht den Tracker-Stand nie mehr automatisch. Sie zeigt den
  aktiven Tracker-Run an und kann nach ausdruecklicher Bestaetigung Snapshot,
  Owner und Runtime uebernehmen.
- Die Bindung verwendet eine zufaellige, lokal persistierte Client-ID,
  `runId` und Revision. Es wird kein zusaetzliches Sitzungsgeheimnis ueber das
  externe Relay transportiert; Sync-ID/PIN bleiben dessen bestehende
  Zugangskontrolle.
- Alte Web-Clients koennen bei leerem Tracker weiterhin implizit einen
  Legacy-Run starten. Solange dieser Legacy-Run aktiv ist, funktionieren ihre
  bisherigen Befehle und ihr terminales Lifecycle-Event. Ein alter Client darf
  aber keinen bereits von einem versionierten Client gehaltenen Run mutieren.
- Fuer einen impliziten `legacy-client`-Run ohne ersten Resume-Snapshot gibt es
  einen bestaetigten Recovery-Pfad: Nur eine lokal exakt passende Missions-ID
  darf den Run uebernehmen und muss sofort einen vollstaendigen, vom Tracker
  bestaetigten Resume-v2-Snapshot setzen. Fremde Missionen und fremde
  versionierte Owner bleiben gesperrt.

Das Resume-Bundle verwendet `ga.mission-resume.v2`. Primaeradapter sind
`apt`, `poi`, `survey_pattern`, `poi_chain`, `training`, `bush_pickup` und
`sar_heli`. Cargo, Behoerdenkontrolle, Flugschreiber und Passenger-Comfort
werden als zusaetzliche Facetten restauriert. Damit teilen sich einfache A-B-
Missionen und komplexe POI-/Pattern-Missionen denselben Transportvertrag, ohne
ihre fachlich verschiedenen Fortschrittsobjekte zu vermischen.

Freigabesemantik:

- Normaler Abschluss: Authority erst nach Debrief/Cleanup als `completed`
  freigeben.
- Mission Reset: Run als `reset` freigeben, Runtime/Szenen bereinigen, das
  vorhandene Briefing lokal wieder auf `planned` setzen.
- Dispatch-Clear: Run als `cleared` freigeben und danach Briefing entfernen.
- Neue Mission oder Direct-to: laufenden Run nur nach ausdruecklicher
  Abbruchbestaetigung als `aborted` freigeben.
- App schliessen, Reload oder Tracker-Neustart: keine Freigabe. Der persistente
  Run bleibt die Missionswahrheit.

Das Effektjournal dedupliziert wiederholte Szenen-, Boarding-, Deboarding- und
Smoke-Commands anhand stabiler `commandId` und speichert ausschliesslich eine
kleine technische ACK-Zusammenfassung. Es ist die Grundlage fuer sichere
Retries, ersetzt aber noch nicht den spaeteren vollstaendigen, headless
Missionsausfuehrungskern.

Mehrgeraetetest 2026-08-10, erster v325-Stand: Der Tracker-Run und der explizite
Handoff funktionierten, der uebernommene Runtime-Snapshot wurde jedoch vom
lokalen Fresh-Start-Schutz als `state:fresh-start` verworfen. Dadurch schrieb
das neue Geraet seinen lokalen `prepare`-/Boardingstand zurueck, obwohl der
Tracker bereits `boarded` oder `active` gespeichert hatte. Zusaetzlich
verarbeiteten beide Browser die ueber das Relay ausgestrahlten ACKs des jeweils
anderen Clients. Web-Cache v1614 behebt beides: `authorityConfirmed` wird bis
zum Runtime-Restore durchgereicht, fremde Mission-ACKs werden per lokaler
`commandId` ignoriert und der vorherige Owner wird bei einer neueren
Owner-Revision zum schreibgeschuetzten Beobachter demotiert. Semantische
Start-/Runtime-Phasenwechsel werden sofort zum Tracker geschrieben; der
periodische 10-Sekunden-Pfad bleibt nur fuer nichtkritische Zwischenstaende.

Folgetest 2026-08-10, Web-Cache v1615: Traf ein persistenter Tracker-Run auf
einen Browser ohne lokalen Authority-Eintrag, griff der Revisionsvergleich auf
`local.revision` statt `local?.revision` zu. Der Fehler brach jedes kombinierte
GPS-/Authority-Paket vor dem LIVE-Update ab; sichtbar blieb nur `LINK`, obwohl
Tracker und Relay verbunden waren. Web-Cache v1616 macht den Vergleich
nullsicher und kapselt Authority-Projektionen zusaetzlich so, dass ein kuenftiger
Authority-Fehler niemals die eigentliche Flugtelemetrie verwirft. Der
Cloud-Upload protokolliert ausserdem Roh-, Kompakt- und Komponentengroessen fuer
die Diagnose; eine Aenderung des serverseitigen Profil-Limits ist davon
getrennt.

Nach ausdruecklicher Freigabe wurde das bestehende Profil-Limit anschliessend
von 100 auf 256 KiB erweitert. Das bleibt weit unter den Cloudflare-Grenzen,
fuegt keine Datenfelder und keinen Dienst hinzu und veraendert weder die Anzahl
der Worker-Requests noch der KV-Schreibvorgaenge. Stable-Clients mit kleineren
Profilen bleiben kompatibel; die Alpha-App behaelt ihre stufenweise
Kompaktierung und nutzt nur den groesseren Sicherheitsabstand.

### E2 - Reinen Missionsausfuehrungskern extrahieren

Status: erster transportneutraler Kern lokal implementiert; produktive
Browser-Runtime bleibt unveraendert autoritativ

Der gemeinsame Kern `mission-execution-core.js` kapselt:

- Normalisierung und Validierung eines Mission Execution Bundle
- `reduce(state, event)` fuer deterministische Phasenuebergaenge
- `deriveView(state)` fuer Anzeigephase, naechsten Schritt und Blocker
- `allowedActions(state)` fuer Web und EFB
- versionierte Serialisierung, Migration und State-Hash
- deklarative Effekte mit stabiler `effectId`, aber keine Ausfuehrung der Effekte

Der Kern darf kein DOM, `window`, `localStorage`, Voice, Relay, CommBus,
SimConnect oder Dateisystem direkt verwenden. Zeit, Zufall und Telemetrie werden
als explizite, normalisierte Ereignisse eingespeist. Sim- und Live-Modus nutzen
dieselbe State-Machine; der Sim-Modus emuliert lediglich Eingabeereignisse.

Beispielereignisse:

- `MISSION_ACCEPTED`, `PREPARE_REQUESTED`, `MISSION_STARTED`
- `BOARDING_STARTED`, `BOARDING_CONFIRMED`, `LOAD_CONFIRMED`
- `AIRBORNE`, `TARGET_ENTERED`, `TASK_PROGRESS`, `TOUCHDOWN`, `GROUND_STILL`
- `PICKUP_CONFIRMED`, `UNLOAD_CONFIRMED`, `FAREWELL_STARTED`, `FAREWELL_COMPLETED`
- `CARGO_STATE_CHANGED`, `COMPLIANCE_EVENT`, `CLOSE_REQUESTED`, `MISSION_CLOSED`

Die vorhandenen fachlichen Wahrheiten bleiben erhalten: Cargo- und
Manifestkriterien kommen aus `mission-cargo-core.js`; Voice erzaehlt den
Zustand, bestimmt ihn aber nicht; `sync.js` bleibt zunaechst Adapter und
Orchestrator. Eine Verhaltenaenderung ist in dieser Phase nicht vorgesehen.

Der lokale v364-Schnitt stellt den UMD-Kern in Browser und Node bereit. Er
projiziert den bestehenden Resume-v2-Snapshot in einen narrativfreien,
versionierten Execution-State, normalisiert Cargo und den untergeordneten
Compliance-Workflow und implementiert Event-Replay, Start-/Cargo-/Close-Gates,
`deriveView`, `allowedActions`, stabile `effectId`, Serialisierung und einen
kanonischen State-Hash. Der Browser schreibt diese Projektion nur additiv als
`execution` in das vorhandene Resume-Bundle. Er verwendet den Reducer noch
nicht, um die laufende Mission fortzuschalten; `mission-runtime-core.js`,
`mission-cargo-core.js`, `mission-compliance-core.js` und alle bisherigen
Seiteneffekte bleiben damit unveraendert.

### E3 - Tracker-Shadow-Modus

Status: seiteneffektfreier APT-Live-Event-Replay lokal implementiert

Web und Tracker verarbeiten dasselbe Execution Bundle und dieselben Ereignisse.
Die Web-App bleibt alleinige Autoritaet; der Tracker rechnet nur mit und
vergleicht:

- Phase und Unterphase
- erlaubte Aktionen und Blocker
- Cargo-/Workflow-Projektion
- Revision und State-Hash
- erzeugte deklarative Effekte

Abweichungen werden mit einem redigierten Event-Trace protokolliert. Replays
muessen in Browser und Node denselben Endzustand liefern. Shadow-Ergebnisse
duerfen keine Szenen, Voice oder Missionsabschluesse ausloesen.

Tracker v365 ergaenzt den Snapshot-Shadow um
`ga.mission-execution-bundle.v1`: Der Browser fuehrt fuer normale APT-Laeufe
ein separates, persistentes Journal, leitet aus aufeinanderfolgenden
autoritativen Runtime-/Cargo-/Compliance-Snapshots semantische Ereignisse ab
und transportiert Initialzustand plus Ereignisse im Resume-v2-Bundle. Der
Tracker replayt exakt dieses Bundle mit demselben reinen Core, statt den
Browser-Endzustand zu uebernehmen. Zusaetzlich vergleicht er den Replay-
Endzustand semantisch mit der aktuellen Legacy-Projektion. Dadurch werden
sowohl Browser-/Node-Paritaetsfehler als auch fehlende Adapterereignisse
sichtbar.

Der Adapter synthetisiert bei ausgelassenen Zwischen-Snapshots nur die
notwendigen gueltigen Vorbedingungen, dedupliziert wiederholte Snapshots und
ueberlebt Reload sowie Geraeteuebergabe. Manifest-/Signaturaenderungen laufen
ueber `CARGO_STATE_CHANGED`; Airborne, Touchdown, Ground-Still,
Entladeabschluss, Compliance, Closing und der finale Authority-Release werden
als eigene Ereignisse abgebildet. Beim Release wird `MISSION_CLOSED` zusammen
mit dem letzten Replay-Bundle gespeichert und noch einmal unabhaengig im
Tracker verglichen. Ein neuer geplanter Lauf mit derselben `missionId` startet
ein frisches Journal.

`noop`, veraltete und konfliktbehaftete Snapshots veraendern den Shadow nicht.
Die Loopback-Projektion meldet nur `match|drift|unavailable`, Feldnamen,
Hashes und einen gehashten Event-Trace; Story, Labels, Tokens und
Effektpayloads bleiben aus Diagnose und Log heraus. `sideEffects=false` und
`executionAuthority=web` bleiben unveraendert; der Reducer kann weiterhin
keine Szene, Voice, Payload-Aenderung oder Missionsaktion ausfuehren.

Tracker v366 macht den Realtest fuer externe Tester automatisch. Jeder normale
APT-Lauf schreibt ohne Schalter in das separate, rotierte
`GA-APT-Missionstest.txt`: Session-/Kanalstand, jeden akzeptierten Checkpoint,
Phase, Eventfolge, Browser-/Tracker-Hash, Driftfelder und am terminalen Close
ein `APT_TEST_END parity=PASS|FAIL`. Ein frueher Drift bleibt im Laufsummary
erhalten. Story, sichtbare Cargo-/Pax-Texte, Zugangsdaten und Effekt-Payloads
werden nicht aufgenommen. Desktop 1.6.3 markiert die Datei ueber den Button
`APT-Testlog` direkt im Explorer. Der Tester muss damit nur Alpha v367 starten,
eine normale APT-Mission vollstaendig fliegen und diese eine Datei senden.

Der erste externe v366-Bericht enthielt vier Tracker-Sitzungen und erfolgreiche
zentrale Voice-Auftraege, aber keinen `APT_TEST_BEGIN`. Die Ursache liegt im
Web-Reconnect: Der Relay-Socket galt bereits als offen, bevor der erste
Tracker-Heartbeat `mission.authority.v1` gemeldet hatte. In diesem kurzen
Fenster konnte der Missionsstart die versionierte Acquire-Anfrage ueberspringen;
der 180-ms-Reconnect sendete anschliessend bereits einen Legacy-Lifecycle und
legte damit einen Authority-Lauf ohne Resume-/Replay-Bundle an.

Web-Cache `ga-dispatcher-v1681` wartet beim Start und Reconnect kurz auf den
Capability-Heartbeat, bindet einen bereits begonnenen Lauf nach spaeter
Erkennung automatisch und sendet direkt danach einen vollstaendigen
Authority-Snapshot. Solange die Aushandlung noch offen ist, behalten
Missionscommands bereits die stabile Browser-Owner-ID. Tracker v367 erweitert
das Testlog auf `ga.apt-mission-test-log.v2`: `APT_TEST_WAITING` macht einen
noch nicht beobachteten Lauf explizit, redigierte `MISSION_PROTOCOL_*`-Zeilen
zeigen Eingang, Ergebnis sowie Bundle-/Execution-/Replay-Vorhandensein, und
wiederholte Render-503-/Close-Ereignisse werden nur noch einmal pro Minute
zusammengefasst. Autoritaet, Seiteneffekte und Stable-Verhalten bleiben
unveraendert.

Der zweite externe Bericht mit v367 bestaetigte den korrigierten
Authority-Handshake: Acquire, 57 Snapshots, drei zentrale Voice-Ergebnisse und
Release wurden erfolgreich verarbeitet. Der normale APT-Lauf wurde im
Resume-Bundle jedoch als `adapter=poi execution=1 replay=0` klassifiziert. Die
Ursache war kein Missions- oder Briefingdrift, sondern die technische
Resume-Erkennung: `targetName` existiert auch bei APT, und der allgemeine
Passenger-Voice-Fortschritt liefert auch ausserhalb von POI immer ein leeres
Objekt.

Der v368-Kandidat priorisiert deshalb die expliziten, bereits persistierten
Missionsmerkmale aus Mission und Contract. `targetName` und ein bloss
vorhandenes leeres `poiProgress` sind keine POI-Beweise mehr; eindeutige
Sonderadapter und belastbare Legacy-Merkmale bleiben erhalten. Web-Cache
`ga-dispatcher-v1682` enthaelt denselben Fallback. Briefing, Passenger-Voice,
Cargo, Runtime-Gates und Web-Authority werden nicht veraendert.

Das automatische Log verwendet ab v368 das allgemeine Schema
`ga.mission-test-log.v3` und die Praefixe `MISSION_TEST_*`. Es beobachtet alle
Authority-Rezepte und schliesst einen Lauf erst nach erfolgreichem
Authority-Release ab. `event-replay` darf weiterhin ein echtes
`parity=PASS|FAIL` melden; `snapshot-shadow` meldet Transport und Shadow separat
mit `parity=NOT_APPLICABLE`. Dateiname und Desktop-1.6.3-Zugriff bleiben fuer
Tester kompatibel bei `GA-APT-Missionstest.txt` beziehungsweise `APT-Testlog`.

`tools/mission-log-replay-selftest.mjs` kann diese vorhandenen Testlogs nun
offline als reales Zeit- und Reihenfolgeprofil lesen. Der Parser prueft
Checkpointabdeckung, Revisionen, Phasen und Effektstaus. Ein heutiger
Standard-APT-Compliance-Tail laeuft anschliessend mit den aufgezeichneten
Touchdown-, Ground-Still-, Cargo-, Unload- und Close-Zeitankern durch den
aktuellen Execution-Core. Jede Transition wird zusaetzlich nach Serialisierung
neu geladen, doppelt eingespielt und identisch fuer App und EFB projiziert;
Simulator-, TTS- und Crewboard-Effekte bleiben Dry-Run. Da das redigierte Log
absichtlich keine Manifest-, Positions- oder Effektpayloads enthaelt, ersetzt
ein als synthetisch markierter kanonischer Fixture diese Daten. Eine im alten
Lauf nicht aufgezeichnete Kontrolle darf nur als `synthetic-force` gelten und
nicht als realer Compliance-Feldnachweis.
Der veroeffentlichte Windows-Build umfasst 48.277.654 Bytes mit SHA-256
`9db300c13488d7f18b97d2f1712f2d59d18608d61b99e01337536a0c18da8692`;
nur Alpha wird aktualisiert, Stable bleibt auf v356.

### E4 - Autoritaet kontrolliert an den Tracker uebergeben

Status: atomarer Zwei-Phasen-Untervertrag und App-Handoff im gegateten
v371-Alpha-Folgefix implementiert; realer Recovery-Test ausstehend

Die Uebergabe erfolgt recipe-weise: zuerst ein normaler APT-A-nach-B-Ablauf,
danach Bush/Pickup, POI/Survey und zuletzt SAR sowie komplexe Sonderablaeufe.

Jeder Missionslauf fuehrt mindestens:

- `missionId`, eindeutige `runId` und `schemaVersion`
- `authority: web | tracker`
- monoton steigende `revision`
- `updatedAt` und `stateHash`

Der Wechsel `web -> tracker` verwendet erwartete Revision, Zustands-Hash und
ACK. Erst nach erfolgreichem ACK wird die Web-App zum Beobachter. Bei
Wiederverbindung uebernimmt sie den Trackersnapshot und schreibt nicht aufgrund
eines aelteren lokalen Zustands zurueck. Tracker-Persistenz muss atomar sein;
Recovery und Rollback werden vor der ersten Alpha-Autoritaet getestet.

`mission-authority-core.js` fuehrt dafuer additiv `executionAuthority`,
Execution-Rezept, Execution-Revision, Execution-State-Hash und einen
persistenten vorbereiteten Handoff. `prepareExecutionAuthority()` akzeptiert
aktuell ausschliesslich einen noch nicht begonnenen normalen APT-Lauf mit
vollstaendigem Event-Replay, identischem Browser-/Tracker-Shadow, leerem
Legacy-Drift und exakt passender Run-Revision sowie Web- und Execution-Hash.
Ein zwischen Vorbereitung und Commit eintreffender Web-Snapshot oder ein
Owner-Wechsel verwirft die Vorbereitung.

`commitExecutionAuthority()` bleibt im normalen Trackerbetrieb deaktiviert.
Nur der Alpha-Kanal mit `VFR_MULTITOOL_APT_EXECUTION=1` aktiviert ihn und
bewirbt danach `mission.intent.v1`. Der v371-Webclient schreibt unmittelbar
vor Prepare noch einen exakten Snapshot und schaltet erst nach dem positiven
Commit auf die Tracker-Projektion um. Atomare Persistenz, blockierte
Web-Snapshots und ein sicherer Rollback vor dem ersten Execution-Event bleiben
automatisiert abgedeckt.

Nach einem lokal aktivierten Commit nimmt `applyExecutionEvent()` nur exakt
sequenzierte, idempotente Core-Events mit passender Authority-Revision,
Execution-Revision und Execution-State-Hash an. State, Replay-Bundle, Phase und
Hash werden gemeinsam persistiert; ein Dateischreibfehler setzt die gesamte
Transaktion im Speicher zurueck und liefert kein positives ACK. Deklarative
Effekte werden nur zurueckgegeben, noch nicht ausgefuehrt. Nach dem ersten
akzeptierten Event ist der einfache Zero-Event-Rollback gesperrt.

### E5 - Schreibende Cockpit-Intents

Status: APT-Adapter, App-/EFB-Controller und echte Szenenhandler im gegateten
Alpha-Pfad verdrahtet; v375 ergaenzt Cloud-Start, den korrigierten
Pause-/Cargo-Abgleich und die App-paritaetischen Manifestregeln, Standard
und Stable bleiben read-only

Der heutige offene GET-Loopback wird nicht einfach um ungeschuetzte POSTs
erweitert. Derselbe Vertrag bedient spaeter EFB und Toolbar-Panel.
Schreibzugriff benoetigt:

- eigene Capability, beispielsweise `mission.intent.v1`
- kurzlebige lokale Sitzung beziehungsweise Token
- Allowlist fachlicher Intents statt frei setzbarer Phasen
- `commandId`, erwartete Revision und Idempotenz
- Schema- und Zustandsvalidierung sowie Rate-Limits
- nachvollziehbare ACK-/Fehlerantworten

Beispiele sind `prepare_mission`, `set_manifest_item`, `sign_manifest`,
`clear_manifest_signature`,
`confirm_load`, `start_mission`, `confirm_pickup`, `confirm_unload`,
`request_pax_interaction`, `submit_compliance_evidence`, `request_close` und
`abort_mission`. Nicht erlaubte Aktionen werden vom Tracker mit einem
strukturierten Blockierungsgrund abgewiesen. Voice wird als abgeleiteter,
trackerinterner Effekt ausgelöst; der sichtbare, bestaetigungspflichtige
"Mission Reset" ist bis zur Migration einer eigenen Reset-Transaktion ein
Alias fuer `abort_mission`.

Der sendende Host (`web`, `efb`, `toolbar`) wird fuer Diagnose und
Playback-Koordination erfasst, verleiht aber keine eigene Autoritaet. Alle
Clients sehen nach einem ACK denselben neuen Snapshot. Veraltete, doppelte oder
parallel gesendete Intents werden ueber Revision und `commandId` abgelehnt oder
idempotent bestaetigt.

Der erste lokale E5-Schnitt liegt in
`ga-tracker-client/tracker-mission-execution-adapter.js`. Er liest nur einen
normalisierten, narrativfreien Execution-Snapshot aus dem Authority-Core und
uebersetzt APT-Aktionen in die bereits festgelegten Core-Events. Freie
Phasenwerte oder ein vom Client gelieferter Gesamtzustand werden nicht
angenommen. Implementiert und durch einen vollstaendigen Core-Test abgedeckt
sind `prepare_mission`, Cargo-Item laden/entladen, Manifest fuer Abflug/Ankunft
signieren, `confirm_load`, `start_mission`, `confirm_unload` und
`request_close`. Boarding- und Close-ACKs besitzen einen getrennten internen
Systemeingang und bleiben an ihre exakte Vorphase gebunden.

Passagier-Items bleiben bewusst nicht ueber `set_manifest_item` veraenderbar.
`request_pax_interaction { action: deboard }` erzeugt stattdessen den
deklarativen Effekt `scene.deboarding`; erst dessen positives Simulator-ACK
markiert die Ziel-PAX als entladen. `abort_mission` besitzt ab v373 einen
eigenen Recovery-Pfad mit Sim-Bereinigung und atomarer Authority-Freigabe.
Pickup, missionsgetriggerte Voice, Compliance und Reset antworten in dieser
Stufe weiterhin seiteneffektfrei mit `mission_intent_not_migrated`.

Der gleiche Adapter besitzt einen internen APT-Telemetrieeingang. Airborne
benoetigt zwei Sekunden zusammenhaengende Evidenz, Ground-Still drei Sekunden
bei maximal drei Knoten; Pause und Karten-/Menuezustand verwerfen die laufende
Zeitprobe. Der gemeinsame `mission-location-core.js` wertet dazu den
autoritativen `aptArrivalPlan`, den letzten Missionsroutenpunkt und die echte
Trackerposition aus. Er verwendet unveraendert die App-Grenzen von 0,16 NM am
Arrival-Anker, 0,35 NM am Flugplatz-Fallback und 1,2 NM am Missionsziel ohne
APT-Anker. Ein vom Aufrufer geliefertes `atDestination` wird ignoriert. Die
Web-App delegiert ihre bestehende Zielentscheidung an denselben Core und
behaelt nur fuer alte/fehlende Scriptstaende die bisherige identische
Fallback-Rechnung.

Diese drei Werte sind Defaults, kein Universalradius. Eine Mission kann sie
ueber das vollstaendige Schema `ga.mission-location-policy.apt.v1` innerhalb
enger Grenzen variieren: Arrival-Anker 0,05 bis 0,5 NM,
Flugplatz-Fallback 0,1 bis 1,0 NM und Missionsziel 0,25 bis 3,0 NM. Alle drei
Werte und das Schema muessen vorhanden sein; unversionierte, unvollstaendige
oder ausserhalb der Grenzen liegende Policies fallen komplett auf die Defaults
zurueck. POI, Survey und Sonderablaeufe erhalten spaeter eigene Zonenrezepte
mit Radius, Hoehenband, Geschwindigkeit und Dwell-Zeit. Sie verwenden nicht
einfach eine vergroesserte APT-Policy.

`tracker-mission-effect-runner.js` bildet lokal die naechste E5-Grenze. Er
liest nur vom Core erzeugte `requested`-Effekte, dispatcht sie ueber registrierte
Handler mit der deterministischen `effectId` als `commandId` und persistiert
den Abschluss als `EFFECT_ACKNOWLEDGED` im Execution-Replay. Die APT-Folgen
`scene.prepare -> BOARDING_STARTED`, `scene.boarding -> BOARDING_CONFIRMED`,
`scene.deboarding -> PAX_DEBOARDING_CONFIRMED` und
`mission.close_requested -> MISSION_CLOSED` werden erst nach positivem
Handler-Ergebnis angewendet. Ein bereits persistiertes ACK verhindert die
erneute Ausfuehrung. Ein beim Neustart nur als dispatcht, aber nicht bestaetigt
gespeicherter physischer Effekt wird fail-closed angehalten, statt ein
moeglicherweise bereits vorhandenes SimObject zu duplizieren. Der lokale
Gesamttest deckt Prepare, Boarding, Flug, Deboarding, Entladung, Close und
beide Recovery-Faelle ab.

Der lokale v369-Schnitt verbindet diese Effektgrenze erstmals mit den echten,
bereits vorhandenen Tracker-Szenenhandlern. Die App legt fuer ein APT-Rezept
einen versionierten `ga.mission-apt-effect-plan.v1` in dasselbe private
Resume-Bundle. Der Plan wird aus denselben Funktionen erzeugt, die auch der
heutige Web-Ablauf fuer `mission_scene_spawn` und
`mission_scene_boarding` verwendet. Der Tracker erfindet daher keine zweite
Objekt-, Cargo-, Personen- oder Laufwegentscheidung. Beim Dispatch ersetzt er
nur Basisposition und Heading durch die aktuelle SimConnect-Position sowie die
Command-ID durch die persistente `effectId`.

`tracker-mission-simulator-effects.js` validiert Rezept, Mission, Run,
Command-Typ, Szenen-ID und begrenzte Item-/Pfadlisten, bevor ein interner
Handler erreicht wird. `tracker.js` besitzt dafuer einen gesonderten
`dispatchExecutionCommand()`-Eingang, der nur Spawn und Boarding erlaubt,
keine Legacy-Authority-Revision vortaeuscht und das echte Simulator-ACK auch
ohne Relay-Verbindung an den Runner zurueckgibt. Erst `status=ok` setzt den
Core fort; `noop`, `busy`, `no_scene` und Fehler werden als fehlgeschlagener
Effekt persistiert.

`tracker-mission-execution-runtime.js` verbindet Intent-Adapter, Telemetrie,
Effect-Runner und Simulator-Bridge. Nach einem Szenen-ACK wird die Queue erneut
gepumpt, sodass Prepare und Boarding geordnet fortschalten. Airborne,
Touchdown und Ground-Still kommen direkt aus dem vorhandenen SimConnect-Poll
und bleiben von Relay-/Browser-Telemetrie unabhaengig. Prepare, Commit und
Rollback sind als bestehende, revisionsgebundene Authority-Befehle im
Tracker-Protokoll erreichbar. Nach persistiertem `MISSION_CLOSED` und leerer
Effect-Queue verschiebt der Tracker den Lauf atomar nach `lastRun`; erst dann
verschwindet die aktive Mission fuer alle Cockpit-Clients.

Die gesamte Runtime bleibt zweifach gesperrt: Sie wird nur im Alpha-Kanal und
nur mit `VFR_MULTITOOL_APT_EXECUTION=1` erstellt. Ohne beide Bedingungen
bleiben Manager-Commit, Cockpit-Intents und Simulator-Bridge inaktiv,
`executionAuthority=web` und `mission.intent.v1` unsichtbar.

Der v371-Kandidat schliesst die UI-Grenze fuer APT. Beim ersten
`prepare_mission` schreibt die Web-App einen letzten exakten Snapshot, fuehrt
Prepare und Commit aus und wird danach Beobachter. App und EFB senden nur noch
kurzlebig authentifizierte, revisionsgebundene Intents. Manifeststatus,
Signatur, Start-/Endphase und erlaubte Aktionen werden aus
`ga.mission-execution-control.v1` projiziert; eine zweite Ansicht kann damit
keinen veralteten lokalen Cargo-Stand weiterschreiben. Boarding und Deboarding
laufen als Tracker-Effekte und schalten PAX erst nach dem echten Szenen-ACK um.

Nach dem Commit blockiert der Tracker alte Web-Szenenbefehle. Physische
Effektdispatches werden vor dem Aufruf persistent markiert: Ein bereits
gespeichertes ACK wird ohne erneuten Simulatoraufruf wiedergegeben. Endete der
Tracker dagegen zwischen Dispatch und ACK, wird der Effekt nach dem Neustart
bewusst nicht automatisch wiederholt, sondern mit
`mission_effect_recovery_confirmation_required` angehalten. Das verhindert
doppelte SimObjects, bis ein realer Recovery-Test und ein expliziter
Abgleichspfad vorliegen.

Ein geschlossener Lauf bleibt als begrenztes `lastExecution` sichtbar. EFB
meldet danach keine aktive Mission; die Web-App uebernimmt denselben Run genau
einmal in ihr bestehendes Debrief und raeumt ihn erst beim Schliessen des
Debriefs lokal auf. Noch nicht Teil dieser Stufe sind die zentrale
Sim-Payload-Verteilung, missionsgetriggerte Voice-Intents, POI-/Sonderrezepte
und ein Recovery-Dialog fuer den absichtlich angehaltenen Ambiguitaetsfall.

### E6 - Bord-/Behoerdenkontrolle als untergeordneter Workflow

Status: lokal implementiert, Feld- und Mehrinstanznachweis offen

Die Compliance-Logik wird nicht isoliert in den Tracker verschoben. Sie haengt
von Manifest, Boarding, Voice, Inspector-Szenen, Sanktionen und
Missionsabschluss ab und wird deshalb als verschachtelter Workflow gefuehrt:

```text
mission
|- flightPhase
|- groundOperations
|- cargo
`- workflows
   `- complianceInspection
```

`mission-compliance-domain-core.js` fuehrt nun Bewertung, Snapshot,
Nachbesserung, Ergebnistext, Sanktion und UI-Projektion transportneutral aus;
der vorhandene App-Pfad delegiert darauf. Der Tracker-Reducer fuehrt den
verschachtelten Workflow replaybar. Ground-Visit, beide Voice-Auftraege,
Crewboard-Sanktion und Abfahrt sind persistente Effekte. Der Feldtest muss noch
Force-Auswahl, Reload in jeder Phase, Szenenfallback, genau eine Audioinstanz,
idempotenten Crewboard-Eintrag und synchrones App-/EFB-Cargo belegen.

## Kompatibilitaets- und Rolloutregeln

- Stable Tracker v320 bleibt so lange gueltig, wie er den bestehenden
  Web-/Relay-Vertrag erfuellt. Alpha darf nicht pauschal den neuesten Tracker
  verlangen.
- Tracker ohne `mission.snapshot.v2` behaelt den aktuellen Web-Autoritaetsmodus.
- EFB und Toolbar-Panel blenden Aktionen aus oder deaktivieren sie mit
  Erklaerung, wenn eine Capability fehlt.
- Neue Trackerfelder und Nachrichten sind additiv. Unbekannte Felder muessen
  von alten Clients ignoriert werden koennen.
- Persistenzmigrationen sind vorwaertskompatibel oder erhalten einen getrennten
  Schema-/Datenpfad mit Import und Rollback.
- Jede Autoritaetsstufe beginnt in Alpha, laeuft im Shadow-Modus und wird erst
  nach dokumentiertem Test recipe-weise freigegeben.

## Testgates fuer den Missionskern

Vor jeder Autoritaetsfreigabe muessen mindestens bestehen:

1. Event-Replay in Web und Node mit identischem State-Hash.
2. APT-, Bush-, Pickup-, POI/Survey- und betroffene Sonderrezept-Selftests.
3. Cargo-, Boarding-, Deboarding- und Mission-Close-Blocker.
4. Tracker-Neustart in mehreren Missionsphasen ohne doppelten Effekt.
5. Web-Verbindungsverlust und Wiederverbindung ohne Rollback oder Split-Brain.
6. Doppelte, verspaetete und in falscher Reihenfolge eintreffende Intents.
7. Sim- und Live-Modus mit identischem fachlichem Zustandsverlauf.
8. Stable-Tracker-Fallback gegen die aktuelle Alpha-Web-App.
9. Gleichzeitiges EFB-/Panel-/Web-Opening ohne doppelte Mutation oder doppelte
   Voice-Wiedergabe.
10. Panel-Resize, Close/Reopen und Tracker-Neustart waehrend eines laufenden
    Intents ohne verlorenes ACK oder wiederholten Effekt.

## EFB-Releaseablauf

1. Version in Source und PackageDefinition synchron setzen.
2. Mit der zum installierten MSFS-2024-SDK gehoerenden offiziellen Template-App
   bauen; Abhaengigkeiten per Lockdatei festhalten.
3. Offizielles Package Tool ausfuehren und `manifest.json`, `layout.json`,
   Dateigroessen und Hashes validieren.
4. In-Sim-Test im betroffenen Flugzeug und Darstellungsmodus.
5. `prepare-release.js` erzeugt ein Archiv mit genau einem Paket-Root.
6. ZIP unter `efb-app-v<version>` unveraenderlich hochladen und den Remote-Hash
   kontrollieren.
7. Erst danach `efb/channel/alpha.json` mit exakter URL, Groesse und SHA-256
   aktivieren und nach `origin/main` pushen.
8. Nach Testerfreigabe `stable.json` auf exakt dasselbe Artefakt setzen.

## Naechste priorisierte Schritte

- [x] Verbindlichen `Mission Runtime Authority Contract` festlegen: App als
      Verhaltensreferenz, genau eine Autoritaet pro Run und Alpha-Opt-in nur
      fuer einen atomaren vollstaendigen APT-Tracker-Pfad.
- [x] Die exakten Legacy-APT-Kartenbanner fuer Planned, Prepare, Boarding,
      Boarded, Enroute, Unload, End-ready, Deboarding und Debrief als ersten
      Golden-Charakterisierungstest sichern.
- [x] Explizite App-Recovery fuer einen aktiven Tracker-Run schliessen: Clear,
      Reset und Neue Mission warten auf Cleanup und `abort_mission`, leeren
      danach den lokalen Zustand und setzen die angeforderte Aktion ohne
      zweiten Klick fort. Ein reiner Seitenreload bleibt Restore/Reattach.
- [x] Ersten gemeinsamen `mission-manifest-core.js` extrahieren und die
      bestehende App ohne UI-/Ablaufaenderung daran anbinden: Passenger,
      Handoff-Lock, Signatur-Scope/-Invalidierung, Pickup-/Home-Delivery sowie
      APT-Load-/Unload-Pflichtgates laufen in Browser und Node durch dieselben
      Golden Tests.
- [x] Deterministische Manifesttransitionen fuer Load, Unload, Drop, Reload,
      Zurueck-auf-Pending sowie Sign/Unsign in denselben Core verschieben. Die
      Web-App committed diese Transitionen, behaelt aber ihre vorhandenen
      Payload-, Audio-, SimObject- und UI-Seiteneffekte; PAX fordert vorerst
      deklarativ die unveraenderte Boarding-/Deboarding-Sequenz an.
- [ ] Den APT-Referenzkatalog um Verlade-Manager, Manifesttransitionen,
      Signaturen, PAX, Boarding/Deboarding, Voice, Szeneneffekte, Fehler und
      Restore erweitern. Die erwarteten Ergebnisse werden aus der bestehenden
      App entnommen, nicht aus dem experimentellen Tracker-Core.
- [x] Den Standard-APT-Load-/Unload-Verlade-Manager aus der echten App-
      Renderfunktion charakterisieren: Frachtzeilen, PAX, Signatur,
      Signaturanimation, Confirm-/Close-Aktion, Summen und Tracker-Sperren
      laufen differentiell gegen `app-cargo-dialog-v1`.
- [ ] Danach den gemeinsamen APT-Domain- und Presentation-Core aus den
      bestehenden App-Pfaden extrahieren und zuerst bei weiterhin aktiver
      Web-Authority gegen alle Goldens laufen lassen.
- [ ] Erst nach unveraenderter App-Paritaet denselben Core hinter Alpha plus
      EXE-Schalter im Tracker ausfuehren. Der bisherige v375-Feldlauf bleibt
      Diagnose des Prototyps und ist keine Freigabegrundlage fuer weitere
      angenaeherte Einzelkorrekturen.
- [ ] TP0 als isoliertes read-only Toolbar-Panel-Paket gegen das installierte
      MSFS-2024-SDK aufbauen; keine bestehende EFB-Kanaldatei veraendern.
- [ ] TP0 im Simulator auf Registrierung, Loopback-iframe, Eingabe, Resize,
      Detach, Close/Reopen und Tracker-aus-Fallback pruefen.
- [ ] Nach positivem TP0 den gemeinsamen Host-Kontext `efb|toolbar` und den
      getrennten Panel-Paket-/Kanalvertrag festlegen.
- [ ] Vor TP2 den jetzt vorhandenen Execution-Core und Snapshot-Shadow um den
      gemeinsamen semantischen Eventstrom und recipe-weise Tracker-Authority
      erweitern; keine schreibenden Panel-Shortcuts auf die heutige
      Browser-Runtime bauen.
- [x] Atomaren APT-Authority-Handoff als vorbereiten/commit/rollback mit
      exakter Run-Revision, Web-/Execution-Hash, persistenter Recovery und
      standardmaessig gesperrtem Commit implementieren.
- [x] Fuer TP4 deduplizierte Voice-Jobs, begrenzten Audiocache und genau einen
      Playback-Owner mit Service-, Browserclient- und Loopback-Tests umsetzen.
- [x] TP4 lokal an den gemeinsamen EFB-/Toolbar-Host anbinden: geraetebezogene
      Audio-Praeferenz, Session-Heartbeat, `playback/next`, Lease, Stream und
      Abschlussmarker automatisiert pruefen.
- [ ] TP4-Playback, Audioformat, Close/Reopen und Tracker-aus-Fallback im EFB
      und nach TP0 auch im Toolbar-Panel real In-Sim pruefen.
- [x] `cockpit.session.v1` mit kurzlebigem Token, Rollen, Heartbeat,
      Audio-Praeferenz und oeffentlicher tokenfreier Projektion implementieren.
- [x] Revisionsgebundenen Intent-Gateway mit Allowlist, Idempotenz und
      Konflikt-ACK implementieren, aber bei Web-Authority ohne Side Effect
      sperren und `mission.intent.v1` noch nicht bewerben.
- [x] Gegateten APT-Handoff und gemeinsame App-/EFB-Bedienung auf
      revisionsgebundene Tracker-Intents umstellen; alte Web-Szenenbefehle nach
      Commit sperren, Cargo-/PAX-Projektion und terminales Debrief synchronisieren.
- [x] Expliziten revisionsgebundenen Tracker-Abbruch als Recovery-Pfad
      implementieren: Sim-Szenen zuerst bereinigen, Authority danach als
      `aborted` freigeben, App-/EFB-Stand ohne Debrief synchron leeren und
      gesperrte Cargo-Aktionen sichtbar erklaeren.
- [ ] Nach abgeschlossenem Core-Paritaetsgate einen neuen Kandidaten real mit
      App plus EFB in MSFS testen: Cloud-Start, Prepare, Boarding, Cargo aus
      beiden Instanzen, Start, Ziel-Ground-Still, Deboarding, Entladung, Close
      sowie finaler Debrief ohne doppeltes SimObject.
      Erster Versuch: Transport und zehn APT-Shadow-Checkpoints waren ohne
      Drift, der App-Filter verwarf jedoch das positive Prepare-ACK und liess
      dadurch weder Commit noch Boarding zu. Der lokale Filterfix und der neue
      EFB-Statusbanner sind automatisiert abgedeckt. Der zweite Versuch
      erreichte die Interaktionen, die Missions-Telemetrie blieb bei
      geoeffnetem EFB wegen `DialogMode=1` jedoch auf Abflug; dadurch lehnte
      der Tracker das Entladen mit `mission_manifest_unload_not_allowed` ab.
      v372 trennt DialogMode von SimStop, protokolliert verworfene Telemetrie,
      nutzt das App-artige Kartenbanner und den eigenstaendigen
      Verlade-Manager. Der reale Ablauf muss mit diesem Folge-Build wiederholt
      werden. Der abgebrochene Feldlauf hinterliess anschliessend einen nicht
      mehr loesbaren Tracker-Run; der lokale v373-Kandidat stellt dafuer den
      bestaetigten Recovery-Abbruch bereit. Der folgende Lauf belegte eine
      zweite Ursache: Trotz rund 450 kt meldete eine Pause-SimVar weiter `1`,
      sodass der Tracker alle Flug- und Landeuebergaenge verwarf. v374 nutzt
      das explizite Pause-Event als Zustandswahrheit, startet eine geplante
      Cloud-Mission direkt aus dem EFB und synchronisiert App-/EFB-Banner sowie
      Cargo nur noch aus der Tracker-Revision. Der anschliessende Feldlauf
      erreichte Boarding, Flug und Zielentladung, zeigte aber noch App-/EFB-
      Reloadflackern, nicht reversible Signaturen, mehrfach erzeugtes PAX-
      Deboarding und einen durch unbehandelte Unload-Effekte blockierten Close.
      v375 uebernahm dafuer Teile der App-Toggle-/Signaturregeln, deduplizierte
      PAX und quittierte lokale Cargo-Effekte. Die anschliessende Quellpruefung
      belegte jedoch, dass Payload, Boarding-Voice, Farewell/Deboarding und UI
      weiterhin nur angenaehert waren. Dieser Prototyp wird deshalb nicht
      erneut als autoritativer Feldtest verwendet; erst der vollstaendig
      extrahierte Folge-Core darf das Paritaetsgate wieder oeffnen.
- [ ] Ambiguitaetsfall Tracker-Neustart nach physischem Dispatch und vor ACK
      real provozieren; bestaetigen, dass der Lauf fail-closed bleibt, und erst
      danach einen expliziten Recovery-/Abgleichdialog entwerfen.
- [x] Sim-Payload-Verteilung einschliesslich inkrementeller Cargo-/Pax-Wirkung
      in die Tracker-Execution migrieren: Plan, Standard-/PA-24-Write/Readback,
      Ergebnisprojektion, 500-ms-/2-s-Single-Flight, Load/Reload/Unload/Drop,
      Pax-Boarding/Deboarding, persistente Ausruestungsbaseline, Reconnect und
      Rueckbau bei Abbruch/Ersetzen sind lokal automatisiert abgesichert.
- [x] `voice.boarding` aus der App exakt in den Tracker-Schnitt migrieren:
      Pickup-Unterdrueckung, Cargo-only-Loadmastertext, Training-Fallback,
      Sprecher-/Modellrotation, PAX-Cue vor TTS, 120-s-/Effekt-Deduplizierung,
      Neustartcache, exklusive Geraete-Lease und best-effort Freigabe sind
      lokal automatisiert abgesichert.
- [ ] Missionsgetriggerte Voice-Intents vollstaendig in die Tracker-Execution
      migrieren, bevor die APT-Authority ohne Alpha-Gate freigegeben wird.
- [x] EFB 0.2.0 am physischen EFB und im 2D-Panel des primaeren Testsystems
      ohne Orientation-Flapping getestet.
- [ ] EFB 0.2.0 auf dem urspruenglich betroffenen Testsystem gegenpruefen.
- [ ] EFB 0.2.0 ohne/mit Tracker sowie ohne/mit aktiver Mission testen.
- [ ] Testergebnis und betroffenen EFB-Modus in dieser Datei dokumentieren.
- [x] `K0 Map Shell` als isolierten EFB-0.3.0-Prototyp implementieren:
      OpenTopo mit Beschriftung, VFR-/Aero-Defaultoverlay, Flugzeugmarker,
      Pan/Zoom, Auto-Follow, Layerauswahl und Offline-/Fehlerzustand.
- [x] EFB 0.3.0 mit dem offiziellen Windows-SDK 1.7.2 bauen; der erste
      In-Sim-Test zeigte nur Header/Trackerstatus und eine schwarze
      Kartenflaeche. 0.3.0 wird nicht ausgeliefert.
- [x] EFB 0.3.1 mit eindeutigen View-Klassen und Initialisierung nach
      `onAfterRender` bauen und testen. View-Switch und Tracker-Recovery laufen,
      Karten- und Statusflaeche bleiben jedoch unsichtbar; 0.3.1 wird nicht
      ausgeliefert.
- [x] EFB 0.3.2 mit expliziter Vollflaechen-Geometrie und Layoutgroessen-Gate
      bauen und testen. Karte, Tiles, Flugzeugmarker und Zoom funktionieren;
      Layer-/Follow-Bedienelemente reagieren noch nicht. 0.3.2 wird nicht
      ausgeliefert.
- [x] EFB 0.3.3 mit getrennter Pointer-Overlay-Ebene bauen und testen. Leaflet-
      Zoom funktioniert weiterhin, aber Layer, Follow und Karte/Status bleiben
      ohne Wirkung; 0.3.3 wird nicht ausgeliefert.
- [x] EFB 0.3.4 mit echten DOM-`onclick`-Handlern bauen und testen. Karte/Status,
      Layerdialog, Layerauswahl und Follow funktionieren neben Pan und Zoom.
- [x] EFB 0.3.5 mit 50-Prozent-Basiskarten-Deckkraft beim Aero-Overlay, dem
      gelben 40-px-Web-Flugzeugmarker und entprellter Missionsanzeige durchs
      offizielle SDK bauen, im 2D-/physischen EFB testen und als
      `efb-app-v0.3.5` im Alpha-Kanal freigeben.
- [x] Additiven Karten-Datenvertrag `map.snapshot.v1` fuer Route, Navigation,
      Missionsgeometrie und Planprofil entwerfen, ohne den bestehenden Tracker-
      Mindeststand global anzuheben; Source-Implementierung in Tracker v326.
- [x] EFB-0.4.0-Source mit App-Designs, einklappbarer Menueleiste, Route,
      planbasiertem Hoehenband, Kompass, Uhr/Stoppuhr, lokalem Rechner und
      gebuendeltem E6B implementieren.
- [x] EFB 0.4.0 mit offiziellem Windows-SDK 1.7.2 bauen und im Simulator
      pruefen. Ergebnis verworfen: Web-Design und Werkzeugfunktion fehlen,
      E6B zeigt nur die Entwicklungsmaske, Unicode-Zeichen und Coherent-CSS
      werden teilweise nicht dargestellt.
- [x] EFB-0.4.1-Source mit Kartentisch-naher Toolbar, echten lokalen Uhr- und
      Rechnerkomponenten, ASCII-sicheren Controls und dem vollstaendigen
      interaktiven E6B fuer Coherent korrigieren.
- [x] EFB 0.4.1 mit offiziellem Windows-SDK bauen und im Simulator testen.
      Aktive Route, Flugzeugposition und Werkzeuge funktionieren im 2D-/
      physischen EFB; Gestaltung/Funktionsnaehe bleibt der Grund fuer 0.4.2.
- [x] Den exakten 0.4.1-SDK-Input mit `efb-v0.4.1-sdk-input` markieren und
      0.4.2 in einem getrennten Branch/Worktree beginnen.
- [x] Additive Tracker-Webclient-Probe fuer 0.4.2 implementieren: v327 meldet
      `efb.web-client.v1`; die Diagnose bleibt unter `/efb/v1/probe/` erhalten.
- [x] Ersten echten tracker-gehosteten 0.4.2-Kartentisch additiv implementieren:
      Original-DOM/-Styles/-Werkzeuge, Browser-kompatibler `map-shell-core`,
      read-only Hostadapter sowie native 0.4.1-Fallbackkarte.
- [x] Lokalen 0.4.2-Browser-Gate fuer Route, Flugzeug, Kompass, Planprofil,
      Designs, Toolbar, Layer, Stoppuhr, Rechner und E6B ohne Scriptfehler
      bestehen.
- [x] Tracker v327 mit allen Kartentisch-/E6B-Assets als Windows-EXE bauen und
      EFB 0.4.2 durchs offizielle SDK schicken. In-Sim-Ergebnis: HTML/CSS-
      Huelle sichtbar, externe Host-Skriptkette nicht initialisiert;
      Schliessen konnte dadurch in eine fehlende Funktion laufen.
- [x] 0.4.3/v328 mit sequenziellem Coherent-Bootstrap, fruehem ausfallsicherem
      Schliessen, iframe-Channel und begrenztem lokalen Client-/Asset-Logging
      implementieren; lokale Protokoll-, Quellen- und HTTP-Tests bestanden.
- [x] Tracker v328 und EFB 0.4.3 auf Windows bauen und im Simulator Bootstufen
      und Schliessen pruefen. Ergebnis: Transport/Channel funktionieren;
      Coherent bricht an `?.` und `...` ab, deshalb kein Hoststart.
- [x] 0.4.4/v329 mit durchgaengigem Coherent-Syntaxgate, Runtime-Polyfills,
      lokalen CSS-Hintergrundplatzhaltern und rotiertem Tracker-Debuglog
      implementieren; lokale Quellen-, Webclient- und Logtests bestanden.
- [x] Tracker v329 und EFB 0.4.4 auf Windows bauen und im Simulator pruefen.
      Ergebnis: Host, Karte, Route, Flugzeug, Toolbar und Logrotation laufen;
      Rechner (`trimEnd`), E6B (`flatMap`) und Freihandzeichnen brauchen v330.
- [x] Tracker v330 / gehosteten Kartentisch 0.4.5 mit Runtime-Fallbacks,
      E6B-iframe-Diagnose, Freihandzeichnen und zustandsabhaengigen Karten-/
      Parent-Updates implementieren; lokaler Rechner-, E6B-, Stoppuhr- und
      Zeichentest bestanden. Das installierte EFB-Paket bleibt 0.4.4.
- [x] Tracker v330 mit vorhandenem EFB 0.4.4 auf Windows/In-Sim starten.
      Ergebnis: Kartentisch, Route, Flugzeug, Kompass und Werkzeuge erreichen
      den vorgesehenen Host; der Test meldet als Restpunkte Terrainprofil,
      Legwechsel, Fensterbedienung und gelegentliches Kartenflackern.
- [x] Tracker v331 / gehosteten Kartentisch 0.4.6 mit kompaktem
      Tracker-Terrainprofil, lokaler Wegpunktvorschau, verschieb-/schliessbaren
      Infoboxen und festen Leaflet-Panes implementieren. Browser-End-to-End-
      Test bestaetigt Terrain, Legwechsel sowie Schliessen/Wiederherstellen;
      Quellen-, Snapshot- und Webclienttests bestanden.
- [x] Tracker v332 / gehosteten Kartentisch 0.4.7 mit dauerhaft sichtbarer
      Basiskarte, skalierten Zeichenkoordinaten, Parent-E6B-Drehflaeche,
      getrenntem Leg-Schliessen-Knopf und read-only Mission-/Checklistenmenue
      implementieren. Lokaler Browsertest bestaetigt Karte nach Aero-Ladung,
      Terrainband, Legwechsel, E6B-Rotation, Rechner und Freihandlinie.
- [x] Tracker v332 mit vorhandenem EFB 0.4.4 auf Windows/In-Sim testen.
      Ergebnis: Route/Overlay bleiben sichtbar, aber extern geladene
      Basiskacheln verschwinden nach Kartenbewegung; ein alter Authority-Run
      bleibt ohne erneuten App-Push bei `planned-only`.
- [x] Tracker v333 / Host 0.4.8 mit lokalem, erlaubnislistenbasiertem
      Karten-Tile-Proxy samt 32-MiB-RAM-Grenze und sofortigem App-Terrain-Push
      implementieren; HTTP-, Cache-, Quellen- und Syntaxtests bestanden.
- [x] Web-App-Cloud-Pull gegen einen aktiven Tracker-Run absichern: manueller
      Pull verwendet die bestaetigte Tracker-Geraeteuebergabe, stiller Pull
      aktualisiert nur die uebrigen Profildaten, und eine fremde Cloud-Mission
      kann keine Scene-/Lifecycle-Befehle mehr gegen den aktiven Run senden.
- [x] Tracker v333 mit vorhandenem EFB 0.4.4 und passendem lokalen App-Stand
      auf Windows/In-Sim testen. Ergebnis: Proxy-Tiles kommen an, aber der
      Coherent-Compositor stellt die transparente Aero-Ebene nach etwa einer
      Sekunde schwarz dar; der uebernommene Run bleibt ohne spaeten
      Routen-Trigger bei `planned-only`.
- [x] Tracker v334 / Host 0.4.9 mit vorhandenem EFB 0.4.4 auf Windows/In-Sim
      testen. Ergebnis: Der Proxy liefert Kacheln, Coherent zeigt sie dennoch
      schwarz. Die verwendete Local-App meldete Cache `v1603` und konnte daher
      den neuen Terrain-/Authority-Refresh nicht ausfuehren.
- [x] Tracker v335 / Host 0.5.0 mit vorhandenem EFB 0.4.4 auf Windows/In-Sim
      testen. Ergebnis: Direkte Tiles bleiben sichtbar. Der Aero-Kontrast ist
      zu schwach; Terrain bleibt `planned-only`, weil die getestete Alpha
      `v1619` den Profilpush noch nicht enthaelt. Local `v1603 / NO SW` ist
      ebenfalls ein alter Quellstand und kein geeigneter Gegentest.
- [x] Tracker v336 / Host 0.5.1 mit vorhandenem EFB 0.4.4 und Webstand
      `ga-dispatcher-v1621` auf Windows/In-Sim testen. Ergebnis: Kartenkacheln,
      Route und Terrainband sind sichtbar; Routenupdates warten noch bis zu
      zehn Sekunden und hinterlassen Vektorartefakte, E6B-Drehung und
      Checklisten-Checkboxen reagieren im Coherent-Host noch nicht.
- [x] Tracker v337 / Host 0.5.2 mit vorhandenem EFB 0.4.4 und Webstand
      `ga-dispatcher-v1622` auf Windows/In-Sim testen. Ergebnis: Route wird
      schneller uebernommen; E6B-Vorderseite funktioniert. Windschieber,
      Windpunkt, Profil-Luftraeume/Hindernisse, Profilbedienung,
      `Was ist hier?`, Checklisten und korrigierter Zeichenpfad fehlen noch.
- [x] Tracker v338 / Host 0.5.3 mit vorhandenem EFB 0.4.4 und Webstand
      `ga-dispatcher-v1623` auf Windows/In-Sim testen. Ergebnis: Luftraeume
      kommen an, EFB-E6B und Profilbedienung funktionieren weitergehend. Die
      EFB-Hilfen waren jedoch versehentlich auch in der normalen Local-App
      gelandet; Kontextabfrage und Hindernissymbole waren noch grobe
      Platzhalter.
- [x] Tracker v339 / Host 0.5.4 mit vorhandenem EFB 0.4.4 und Webstand
      `ga-dispatcher-v1624` in Local gegentesten. Ergebnis: Klappmenues,
      Karten-Langdruck und Kontext sind vorhanden, aber der normale App-E6B
      zeigt wegen unvollstaendiger Quelltrennung zwei Buttonsets.
- [x] Tracker v340 / Host 0.5.5 mit vorhandenem EFB 0.4.4 und Webstand
      `ga-dispatcher-v1626` auf Windows/In-Sim getestet: E6B-Quelltrennung ist
      vorhanden; der 650-ms-Karten-Langdruck loest im Coherent-EFB jedoch
      wegen des reinen Pointer-Pfads nicht aus.
- [x] Tracker v341 / Host 0.5.6 mit vorhandenem EFB 0.4.4 auf Windows/In-Sim
      getestet: Der Langdruck oeffnet das Kontextfenster. Das Fenster bezog
      seine Inhalte jedoch noch falsch vom naechsten Routenwegpunkt statt vom
      gedrueckten Kartenpunkt.
- [x] Tracker v342 / Host 0.5.7 mit vorhandenem EFB 0.4.4 auf Windows/In-Sim
      geprueft: Der Langdruck zeigt den lokalen Flugplatz, das tatsaechliche
      Gelaende, Wetter und die Luftraeume am Kartenpunkt statt eines fernen
      Routenwegpunkts. Offen blieben Lesbarkeit, eindeutige Zuordnung im
      Hoehenband, Flugplatz-Vollansicht und die parallele native Karte.
- [x] Tracker v343 / Host 0.5.8 zusammen mit dem offiziell gebauten EFB-0.4.5-
      Community-Paket auf Windows/In-Sim geprueft und als Releasekandidat
      verworfen: Nach dem Tracker-Handshake wechselte die Parent-App im
      Sekundentakt in den iframe und wegen eines spaeteren Poll-/Renderfehlers
      sofort wieder auf `about:blank`. Neustartversuche erzeugten zusaetzlich
      `EADDRINUSE`, weil die erste Tracker-Instanz Port 49880 weiter belegte.
- [x] Tracker v344 / Host 0.5.8 zusammen mit dem offiziell neu gebauten
      EFB-0.4.6-Community-Paket auf Windows/In-Sim pruefen: Der iframe muss
      nach erfolgreichem Handshake geladen bleiben; einzelne Poll- oder
      Parent-Renderfehler duerfen ihn nicht entladen. Erst drei aufeinander-
      folgende Kernfehler duerfen zur Fallback-Karte wechseln. Eine zweite
      Tracker-Instanz muss mit eindeutiger Portmeldung beendet werden. Danach
      den Punktkontext bei EDTL und den Rueckwechsel bei echtem Tracker-Ende
      erneut pruefen. Normale App-Dateien und der Web-App-Cache bleiben
      unveraendert.
- [x] Tracker v345 / Host 0.5.9 zusammen mit dem offiziell neu gebauten
      EFB-0.4.8-Community-Paket auf Windows/In-Sim geprueft: Parent-Profil ohne
      `Array.flatMap`, Fallback-Layerauswahl, 30 Prozent kleineres E6B,
      kontrastreiches Rechner-Formblatt, zentrierte Luftraumlabels,
      Piste in der Wetter-Windrose, entfernten AIP-Link und Toolbar-X sowie
      ASCII-sichere Kontexttexte sind bestaetigt. Der Datenfooter und das
      Debuglog nennen Quelle und Einzelzeiten. Die 0.4.8-Fallback-Karte zeigt
      keinen Positionsstreifen mehr; Tracker-Umschaltung und Rueckfall sind
      stabil.
- [ ] Tracker v326 bauen und zusammen mit EFB 0.4.1 gegen die Fallback-
      Darstellung mit Tracker v325 testen.
- [x] Authority-/Resume-Untervertrag fuer `mission.snapshot.v2` mit
      Einzel-Run, Owner, Revision, Effektjournal und Missionstyp-Adaptern
      implementieren; Alpha-In-Sim-/Mehrgeraetetest steht aus.
- [x] Web-seitigen Resume-Snapshot zum Tracker transportieren und persistent
      speichern; vollstaendige fachliche Tracker-Runtime bleibt eine spaetere
      Ausbaustufe.
- [ ] Tracker v325 gegen zwei Browsergeraete testen: Konflikt ohne Flackern,
      expliziter Handoff, Reload, Tracker-Neustart, Reset, Clear, Direct-to und
      normaler Abschluss.
- [ ] Web-Cache v1614 gegen den konkreten Boarding-Handoff erneut testen:
      `boarded` und `active` muessen vom Tracker gewinnen; auf dem alten Geraet
      duerfen keine fremden Boarding-/Szenen-ACKs den lokalen Zustand aendern.
- [ ] Web-Cache v1616 mit einem bereits persistenten Tracker-Run und einem
      Browser ohne lokalen Authority-Eintrag testen: Anzeige muss von LINK auf
      LIVE wechseln und danach den Handoff anbieten.
- [ ] Web-Cache v1618 mit dem realen `legacy-client`-Run ohne Snapshot testen:
      ein Geraet mit derselben Mission setzt nach Bestaetigung den Rettungsstand;
      das zweite Geraet bezieht danach den normalen Tracker-Snapshot. Eine
      andere lokale Mission muss abgewiesen werden.
- [x] EFB-Mission-Control zunaechst ohne Schreibaktionen darstellen: Der
      v346/0.4.9-Quellstand projiziert die vorhandene App-Sicht begrenzt ueber
      das Authority-Bundle und den lokalen Tracker-HTTP-Endpunkt.
- [x] Tracker v346 und EFB 0.4.9 auf Windows bauen und In-Sim testen:
      Modern-Design, Umschaltung, quadratische Checkboxen und read-only Mission
      Control sind bestaetigt. Custom-Listen fehlten, weil der Windows-Checkout
      den vorgesehenen App-Export-Patch nicht enthielt; v347 ersetzt diese
      Abhaengigkeit durch den direkten Tracker-Cloudabruf.
- [x] Tracker v347 und EFB 0.4.10 auf Windows bauen und In-Sim pruefen:
      Breite, globale Schriftwahl und Custom-Listen funktionieren; der Test
      zeigt jedoch den Scroll-Ruecksprung bei Liveupdates und verbliebene
      ASCII-Transliterationen in EFB-Fallbacktexten.
- [x] Tracker v348 und EFB 0.4.11 offiziell auf Windows bauen und In-Sim testen:
      Mission Drawer mit zwei Dritteln Breite, stabiler Touch-/Wheel-Scroll,
      echte deutsche Umlaute und unveraenderter direkter Cloudabruf.
- [x] Tracker-v349-Hibernate als additiven Relay-Hotfix implementieren und
      automatisiert pruefen: Null-/Menueposition und SimStop sofort, Bodenstillstand nach
      fuenf Minuten unter 5 kt oder nach fuenf Minuten Pause, sofortiges
      Aufwachen bei Flugzustand, 5 kt beziehungsweise aufgehobener Pause;
      Commands, ACKs und lokaler EFB-Pfad bleiben aktiv.
- [x] Tracker v349 real in MSFS fuer ACTIVE -> HIB pruefen: Der Pause-Timer
      wechselte nach fuenf Minuten, Cloudflare und Render blieben verbunden,
      und Commands, ACKs sowie der lokale EFB-Pfad arbeiteten im HIB weiter.
- [x] Tracker-v350-Wake-Vertrag implementieren und automatisiert pruefen:
      letzte Position im HIB-Status, einmaliger App-Open-Wake, Command-Wake fuer
      Mission, Route, Cargo, Szene und Homebase sowie gemeinsamer Timer-Reset.
- [x] Tracker-v351-Hotfix gegen den real beobachteten 45-Sekunden-Crew-Poll
      implementieren und automatisiert pruefen: unveraenderte Polls senden
      keinen neuen App-Command; alte beziehungsweise doppelte Crew-Commands
      erhalten tracker-seitig `noop` und loesen keinen HIB-Wake aus.
- [x] Tracker v351 real bis ACTIVE -> HIB pruefen: HIB trat nach fuenf Minuten
      Pause ein und der Homebase-Poll hielt ihn nicht mehr wach. Der Test fand
      drei Folgeluecken bei Kartendarstellung, App-/Routen-Wake und dem nach
      Menueende haengenden Pause-Flag; diese sind in v352 korrigiert.
- [ ] Tracker v352 real in MSFS fuer ACTIVE -> HIB -> ACTIVE pruefen und dabei
      letzte Kartenposition, App-/Routeninteraktion, Menueende, Flugzustand,
      Traffic, Homebase, Mission-/Payload-Commands und lokalen EFB-Snapshot
      abgleichen, bevor derselbe Release nach Stable promoviert wird.
- [ ] Tracker v353 und Desktop 1.6.1 real pruefen: `C+R`/`C`/`R`,
      `LIVE`/`HIB`/`LINK`/`OFF`, HIB ueber geplanten App-Schlaf sowie eine
      identische und eine 3/2-abweichende Checklistenbibliothek abgleichen.
- [x] Schnittgrenze fuer `mission-execution-core.js` anhand der vorhandenen
      Runtime-, Cargo- und Compliance-Vertraege festlegen und in Browser/Node
      mit identischem State-Hash absichern.
- [x] Seiteneffektfreien Tracker-Snapshot-Shadow hinter erfolgreich
      akzeptierten Authority-Snapshots implementieren.
- [x] Semantische Live-Events aus der Browser-Runtime an Web- und
      Tracker-Reducer spiegeln und Drift ueber komplette APT-Replays messen.

## Entscheidungsprotokoll

- 2026-08-21: Die obere Missionsleiste von App und tracker-gehostetem EFB
  verwendet jetzt denselben `ga.mission-toolbar.v1`-View. Der kontextuelle
  Start-/Boarding-/Pickup-/Entlade-/Ende-Button folgt dem bereits gemeinsamen
  Banner, der Verlade-Manager kann unabhaengig von einem weggeklickten Banner
  erneut geoeffnet werden und ein sichtbarer `Mission Reset` fuehrt nach
  Rueckfrage den revisionsgebundenen Tracker-Abbruch samt Simulator-Cleanup
  aus. Der EFB-Host blendet die Originalbuttons nicht mehr aus und aktualisiert
  Text, Sichtbarkeit und Sperrzustand nach jedem Mission-Snapshot und waehrend
  eines laufenden Intents. Ohne Tracker-Authority bleibt der unveraenderte
  App-Legacy-Pfad aktiv; ein eigenstaendiges MSFS-Toolbar-Panel ist davon
  weiterhin getrennt und noch nicht real implementiert.

- 2026-08-21: Der Standard-APT-Compliance-Workflow verwendet nun in App und
  Tracker denselben `mission-compliance-domain-core.js`. Ein direkter
  Differentialtest bestaetigt fuer gueltige Evidence, noch geladene Items,
  im Flug fehlende Ausruestung, Bordbuch-Nachbesserung sowie Verwarnung plus
  Behoerdeneintrag dieselben Snapshots, Regeln, Texte, UI-Sperren und
  Sanktionen wie die weiterhin ausfuehrbaren App-Fallbacks. Der Tracker fuehrt
  lokal die App-Reihenfolge Ground-Visit, Farewell, Kontrollansage, Evidence,
  Sanktion, Ergebnisansage, Abfahrt und Close aus. Replay-/Restart-, Voice-,
  Simulator-, UI- und Loopback-Suite sind gruen. Das Authority-Gate bleibt
  fuer den realen Force-/Reload-/Fallback-/Mehrinstanzlauf mit
  `TRACKER_AUTHORITY_READY=false` geschlossen; nichts wurde ausgerollt.

- 2026-08-21: Bordbuch und Ablauf-Equipment verwenden keine EFB-Sonderlogik
  mehr. `mission-manifest-core.js` plant Start-/Landeeintrag und Austausch mit
  denselben App-Gates; Metadatenwechsel lassen die Manifest-Unterschrift
  unveraendert. `mission-execution-core.js` projiziert nur die jeweils
  erlaubte Aktion, der Adapter committed sie revisionsgebunden. Reine Fracht-
  Pickups verwenden nun denselben Manifestzustand und koennen nach der
  Pickup-Signatur `return_leg` freigeben. Passenger-Pickup bleibt bis zur
  gemeinsamen Boarding-Szene bewusst deaktiviert. Der Tracker liest bei
  aktivem APT-Lauf alle fuenf Sekunden die aktuelle Sim-Payload und liefert
  App und EFB Gesamt-, Leer-, Fuel-, Pax-, Cargo-, Missions- und
  Stationsgewichte; rohe Assignments und Snapshots bleiben privat. Direkte
  App-Differenztests fuer Manifest, Cargo-UI und Payload sowie die neuen
  Core-/Adapter-/EFB-Tests sind gruen. Compliance bleibt wegen Ground-Visit,
  Voice, Evidence, Remediation und Crewboard-Sanktion fail-closed.
  `TRACKER_AUTHORITY_READY=false`; nichts wurde ausgerollt.

- 2026-08-21: Zwischenlandungen trennen nun Segment- und Missionsrecord. Nach
  fuenf Sekunden stabilem Halt wird das abgeschlossene Segment in den
  missionsweiten Record gemergt und nur der Segmentrecorder neu begonnen.
  Farewell verwendet weiterhin den eingefrorenen letzten Touchdown; das finale
  Debrief erhaelt dagegen Summe, Extremwerte und Stichproben aller Segmente.
  Rohtelemetrie liegt pro Run append-only als JSONL unter dem bestehenden
  Tracker-Dokumentordner, am Ende entsteht eine kompakte Summary fuer App-
  Debrief und vorhandenen Cloud-Sync. Damit waechst `localStorage` nicht mit
  Rohpunkten. Gleichzeitig liefert `mission-apt-ui-core.js` die aus der App
  charakterisierten APT-Banner- und Cargoentscheidungen an App und EFB.
  Planned, Prepare, Boarding, Boarded, Unload, End-ready, Deboarding und
  Debrief werden differentiell gegen den unveraenderten App-Legacy-Pfad
  geprueft. Der Authority-Gate bleibt bis zu Dialogfeld-, Animations- und
  realem Gesamtnachweis geschlossen; nichts wurde ausgerollt.

- 2026-08-21: Standard-APT-Farewell benoetigt fuer einen Close aus der
  tracker-gehosteten EFB kein veraltetes Handoff-Recipe mehr. Der gemeinsame
  `mission-flight-recorder-core.js` bildet die App-Regeln fuer Arming,
  Pause/Reconnect, Reposition, GPS-VS-Smoothing, Flugaggregate und Touchdown
  ab. Der Farewell-Record wird App-identisch am Touchdown eingefroren; nach
  fuenf Sekunden stabiler Zwischenlandung beginnt ein moeglicher Folgeabschnitt
  mit einem neuen Recorder. Der Tracker persistiert Record und letztes Wetter privat und
  neustartfest, ohne Authority-/Execution-Revision oder oeffentliches
  `updatedAt` zu veraendern. `mission-farewell-voice-core.js` kombiniert diese
  Werte mit dem beim Handoff privat uebernommenen App-Kontext fuer
  Passenger-Erfolg, direkten Failure-Text und Cargo-only. Cargo-Stress nutzt
  wie die App Record, Aggregate und den letzten Live-VS-Fallback; der geladene
  PAX wird fuer die Farewell-Auswertung nur projiziert entladen. Ein beim
  App-Close geliefertes aktuelles Recipe behaelt Vorrang. Bei
  Tracker-Authority ist die lokale App-Farewell-Vorbereitung gesperrt, damit
  kein zweiter TTS-Job entsteht. Der direkte Differentialtest fuehrt sowohl
  die originalen App-Promptfunktionen als auch den echten App-Authority-
  Context-Builder aus; Passenger-, Failure-, Cargo-, Wetter-, Flightrecord-
  und Cargo-Outcome-Ausgaben stimmen ueberein. Private Restart-,
  Handler-/Runtime- und breite Regressionstests sind gruen. Training, POI,
  Bush/Pickup und SAR-Heli liefern bis zu ihrer eigenen Migration ein
  deaktiviertes Recipe. `TRACKER_AUTHORITY_READY=false` und
  `farewell_deboarding_parity` bleiben bis zum realen APT-Gesamtlauf und den
  uebrigen Gates geschlossen. Nichts wurde ausgerollt.

- 2026-08-21: Der naechste APT-Schnitt bildet die App-Reihenfolge fuer
  Farewell und Deboarding nun explizit im Tracker ab: koordinierte Szene,
  Stage-Cue, Farewell-Voice, Continue, Handoff/ACK, Pax-Commit, inkrementeller
  Payload-Sync und erst danach Close beziehungsweise Compliance. Der neue
  `mission-farewell-voice-core.js` verpackt den unveraenderten Ausgang von
  `_farewellPreparedContext()` fuer Passenger-Erfolg, Failure-Fallback und
  Cargo-only. Der Tracker erzeugt einen deduplizierten `voice.farewell`-Job;
  der ausgewaehlte Audioclient spielt Deboarding-Cue und TTS auf derselben
  Lease. App/EFB reichen beim Close den aktuellen Flight-/Cargo-Kontext privat
  nach; er erscheint weder in Effects noch in der Mission-Control-Projektion.
  Szenenfehler schalten auf die gleiche best-effort Farewell-/Handoff-Fallback-
  Reihenfolge, Voice-Timeouts entfernen den Job vor einem moeglichen spaeten
  Playback. Core-, Handler-, Simulator-, Runtime-, Voice-Service- und direkte
  App-Recipe-Differentialtests sind lokal gruen. Der Authority-Gate und
  `farewell_deboarding_parity` bleiben dennoch geschlossen, bis der Tracker
  den dynamischen Flight-/Training-/Narrativkontext auch ohne eine
  vollstaendige App-Instanz selbst erzeugt und ein realer APT-Gesamtlauf die
  Sequenz bestaetigt. Nichts wurde ausgerollt.

- 2026-08-21: Der erste autoritative Voice-Effekt ist nicht angenaehert neu
  gebaut, sondern aus dem Boarding-Pfad der App extrahiert. Der gemeinsame
  `mission-boarding-voice-core.js` bildet Pickup-Suppression, Cargo-only-Pfad,
  dynamischen Prompt, Fallback- und Training-Validierung sowie die exakte
  Sprecher-/Modellrotation ab; ein Differentialtest fuehrt die behaltenen
  App-Fallbackfunktionen direkt dagegen aus. `voice.boarding` erzeugt im
  Tracker genau einen neustartfesten Job. Text, Sprecher und begrenzter
  Providerstatus werden autoritativ projiziert, der Key und der Prompt nie.
  Bei PAX waehlt derselbe Seed aus derselben Cue-Kandidatenreihenfolge und die
  gewinnende Cockpit-Instanz spielt Cue mit Gain `0.38` vor dem TTS-Stream auf
  einer Lease. Cargo-only erzeugt wie die App eine Ansage, aber keinen Pax-Cue.
  Tracker-, Provider-, Cue- oder Playbackfehler bleiben best effort und
  koennen den Missionsstart nicht verriegeln. Der lokale App-Cue ist nur bei
  Tracker-Authority gesperrt; mit ausgeschaltetem Gate bleibt der originale
  App-Ablauf aktiv. Core-, Service-, Handler-, Cockpit-, HTTP- und
  Differentialtests sind gruen. Nichts wurde ausgerollt; das Authority-Gate
  bleibt wegen Farewell/Deboarding, weiteren Voice-Arten, kanonischem UI und
  dem realen APT-Gesamtnachweis geschlossen.

- 2026-08-21: Der inkrementelle Payload-Pfad verwendet jetzt dieselben
  App-Regeln fuer Load, Reload, Unload, Airborne-Drop und automatisches
  Pax-Boarding/Deboarding. Jede fachliche Transition erzeugt einen
  persistierten `payload.sync_manifest_state`-Effekt; reine Signaturaktionen
  erzeugen keinen. Der Tracker entprellt wie die App 500 ms, erzwingt nach
  hoechstens zwei Sekunden einen Lauf und verarbeitet Write/Readback als
  Single-Flight auf den neuesten Manifeststand. Geerbte permanente Ausruestung
  wird vor dem Coalescing aus der privaten Baseline geloest und ihre Item-ID
  neustartfest gespeichert. SimConnect-Detach bricht eine alte Queue ab und
  gibt offene ACK-Leases fuer den sofortigen Reconnect-Dispatch frei. Die
  gezielten Core-/Runtime-/Recovery-Testreihen und fuenf direkte App-Fallback-
  Differenzszenarien waren gruen. Nichts wurde ausgerollt; der Authority-Gate
  bleibt wegen Voice, Farewell/Deboarding, kanonischem UI und realem
  APT-Gesamtnachweis geschlossen.

- 2026-08-21: Der Payload-Abort-/Reset-Rueckbau ist aus der vorhandenen
  App-Fallbackreihenfolge in `mission-payload-core.js` extrahiert. App und
  Tracker planen damit identisch Standard-Baseline, Baseline plus persistente
  Ausruestung, den Current-minus-Mission-Fallback bei geaendertem
  Stationslayout sowie PA-24-Sitze, Charactergewichte und Gepaeck. Der Tracker
  persistiert die erste gelesene Baseline atomar vor dem ersten
  Sim-Schreibversuch in `ga.mission-payload-recovery.v1`; dieser Datensatz wird
  weder in `activeRun` noch in Mission-/Execution-Control an App oder EFB
  projiziert und ueberlebt einen Tracker-Neustart. `abort_mission` stellt eine
  geschriebene Payload vor Szenencleanup und Authority-Freigabe wieder her und
  liest den Zustand erneut. Schreib-, Readback- oder Persistenzfehler sowie
  fehlendes SimConnect behalten den Run fuer einen Retry. Standard-,
  Persistent-, Stationswechsel-, PA-24-, Neustart-, Nicht-Publikations- und
  Fehlerretry-Tests sind lokal gruen. Das Authority-Gate bleibt geschlossen,
  weil inkrementelle Load-/Unload-/Pax-Payloadwirkungen, Voice,
  Farewell/Deboarding und das kanonische UI noch fehlen. Es wurde nichts
  ausgerollt.

- 2026-08-21: Das Ergebnis von `payload.sync_before_start` wird nicht mehr am
  Effect-Runner verworfen. Der Handler liefert einen begrenzten
  `ga.mission-payload-outcome.v1` mit Status, Override, Adapter, Fehler,
  Zielgewichten und zusammengefasster Readbackpruefung. Das nachfolgende
  `EFFECT_ACKNOWLEDGED` persistiert diesen Datensatz deterministisch im
  Execution-State; Roh-SimConnect-Snapshot, Assignments und einzelne
  Mismatchzeilen werden nicht publiziert. `ga.mission-execution-control.v1`
  projiziert denselben Zustand samt gemeinsamem App-Warntext an Web-App und
  EFB-Verlade-Manager. Auch der Legacy-Shadow kann den lokalen App-Ausgang im
  Runtime-Snapshot abbilden, ohne die bestehende App-Ausfuehrung zu ersetzen.
  Der Authority-Gate bleibt geschlossen: Als naechster Payload-Block fehlen
  der Rueckbau der gesetzten Sim-Zuladung bei Abbruch/Ersetzen und dessen
  Neustart-/Restore-Nachweis. Es wurde nichts ausgerollt.

- 2026-08-20: Die Sim-Payload-Verteilung verwendet nun einen gemeinsamen
  `mission-payload-core.js`, der direkt aus den App-Funktionen fuer
  Snapshotnormalisierung, Standardstationsverteilung, PA-24-Sitz-/Character-
  und Gepaeckplanung, Limits sowie Readbackvergleich extrahiert wurde. Die App
  ruft den Core auf und behaelt ihre bisherigen Funktionen als ausfuehrbaren
  Differential-Fallback. Im Tracker fuehrt ein injizierter SimConnect-Handler
  denselben Plan mit den App-Wartezeiten `900/2400 ms` beziehungsweise
  `350/650 ms`, dem `220 ms` PA-24-Reassert und genau einem Reassert-Versuch
  bei reinem Sitzstatusdrift aus. Planfehler, Schreibablehnung oder instabile
  Flugzeugwerte folgen weiterhin dem App-Vertrag "Tracker verbunden, Start
  mit Payload-Warnung erlaubt" und erzeugen keinen Hard-Lock. Das
  `payload_effect_parity`-Gate bleibt dennoch geschlossen, bis Plan,
  Readback, Override-/Fehlertext sowie Reset/Restore autoritativ persistiert
  und identisch an App, EFB und Panel projiziert werden. Der Legacy-App-Modus
  und die originale Fallbacklogik bleiben erhalten; es wurde nichts
  ausgerollt.

- 2026-08-20: Der naechste APT-Paritaetsschnitt extrahiert die bisherige
  App-Startentscheidung in `mission-start-core.js`. Die Web-App verwendet den
  Core fuer die unveraenderte Load-Confirm-Pruefreihenfolge, den bestehenden
  Payload-Override-Vertrag und `_missionCargoMaybePromoteStartReady`; ein
  Differentialtest fuehrt die Start-ready-Funktion mit gemeinsamem Core und
  ihrem App-Fallback aus. Der Tracker erzeugt auf `confirm_load` nur noch
  `LOAD_CONFIRMATION_REQUESTED` plus `payload.sync_before_start` und nach dem
  Szenen-ACK zunaechst `BOARDING_SCENE_CONFIRMED`. Bei PAX folgt getrennt
  `voice.boarding`; erst dessen ACK bestaetigt Boarding. Der Authority-Adapter
  akzeptiert diese internen Folgeevents nur bei wirklich offenem zugehoerigem
  Effekt. Payload-Fehler geben einen Retry frei, Voice-Fehler folgen dem
  best-effort-Verhalten der App und erzeugen keinen Hard-Lock. Der
  Effect-Runner blockiert einen unabhaengigen Payload-Effekt nicht hinter
  einem noch offenen Boarding-Szenen-ACK; damit bleibt die in der App erlaubte
  parallele Finalisierung erhalten. Der echte SimConnect-Payloadplan war zu
  diesem Zeitpunkt noch offen; der nachfolgende Eintrag dokumentiert seine
  gemeinsame Extraktion. `TRACKER_AUTHORITY_READY=false` bleibt unveraendert.

- 2026-08-20: Der Manifestteil ist nun direkt gegen die ausfuehrbaren
  App-Fallbackfunktionen differenziell getestet und wird vollstaendig, ohne
  reduzierte Cargo-Kopie, zwischen Tracker, App und EFB transportiert. Die
  automatische Prototyp-Abkuerzung `prepare -> boarding` wurde entfernt;
  `start_boarding` bildet wieder den zweiten sichtbaren App-Klick ab. Da die
  uebrigen Effektketten noch nicht gleichartig extrahiert sind, meldet der
  Execution-Core `TRACKER_AUTHORITY_READY=false`. Selbst Alpha plus Desktop-
  Opt-in bewirbt bis zum gruenen Payload-/Voice-/Farewell-/UI-Nachweis keine
  `mission.intent.v1`-Capability. Der unveraenderte Legacy-App-Pfad bleibt
  damit die einzige fachliche Autoritaet.

- 2026-08-20: Die APT-Migration wird auf exakte App-Paritaet zurueckgesetzt.
  Der neue `Mission Runtime Authority Contract` definiert den Tracker als
  einziges Hirn eines gegateten Runs und App, EFB sowie Toolbar-Panel als
  Interfaces desselben Zustands. Stable, Alpha ohne EXE-Opt-in, nicht
  freigegebene Rezepte und fehlgeschlagene Handoffs bleiben vollstaendig bei
  der bestehenden App-internen Ausfuehrung. Der aktuelle Execution-Core und
  seine Tracker-/EFB-Projektionen gelten als Migrationsprototyp, bis Zustand,
  Manifest, UI-Modell, Effekte, Voice und Recovery gegen Golden-Ausgaben der
  App identisch sind. `tools/apt-legacy-ui-characterization-selftest.mjs`
  sichert als ersten Referenzschnitt die bestehenden APT-Kartenbanner vom
  geplanten Start bis zum Debrief. Der reale v375-Prototyptest wird nicht durch
  weitere angenaeherte Feldfixes fortgesetzt, bevor Cargo, Pax,
  Boarding/Deboarding und Voice gleichartig charakterisiert und extrahiert
  sind. Clear, Reset, Neue-Mission-Erzeugung und die Annahme einer Folgemission
  warten bei Tracker-Authority auf den bestaetigten `abort_mission`-Pfad:
  Simulatorbereinigung und Authority-Freigabe laufen zuerst, danach wird der
  lokale App-Stand auch nach einem Reload erzwungen geleert und die
  angeforderte Aktion ohne zweiten Klick fortgesetzt. Ein normaler
  Seitenreload selbst bleibt ein Reattach und bricht keine Mission ab.

- 2026-08-18: Desktop 1.6.4 fuehrt den standardmaessig ausgeschalteten
  Schalter `Experimentelle APT-Tracker-Steuerung` ein. Er ist nur im
  Alpha-Kanal bedienbar, wird lokal in den Desktop-Einstellungen gespeichert
  und startet eine laufende Engine nach Aenderung kontrolliert neu. Der
  gestartete Prozess erhaelt fuer Alpha plus Opt-in
  `VFR_MULTITOOL_APT_EXECUTION=1`, andernfalls explizit `0`; damit kann auch
  eine alte systemweite Variable Stable nicht aktivieren. Die 46 Desktop-
  Tests sind gruen. Der lokale Windows-Installer umfasst 100.264.250 Bytes
  mit SHA-256
  `5577a2c8adfcb6e7044597e3489135ff5fe6b0146c38a0c7bda70f6be080ed34`;
  Installer, Blockmap und `latest.yml` werden unter dem unveraenderlichen
  Release `tracker-desktop-v1.6.4` veroeffentlicht und die Origin-Web-App
  verlinkt den Installer direkt. Der produktive Desktop-Autoupdatekanal bleibt
  auf 1.6.2; bestehende Installationen erhalten 1.6.4 daher nicht automatisch.

- 2026-08-18: Der v370-Alpha-Kandidat schaltet einen geplanten APT-Lauf erst
  nach letztem exakten Snapshot sowie positivem Prepare/Commit von Web- auf
  Tracker-Execution. Danach sind App und EFB gleichberechtigte Controller mit
  kurzlebiger Cockpit-Sitzung, `commandId` und erwarteter Revision; Status,
  erlaubte Aktionen, Manifest und Signatur stammen fuer alle Instanzen aus
  `ga.mission-execution-control.v1`. Alte Web-Szenenbefehle werden blockiert.
  Prepare/Boarding, PAX-Deboarding und Close laufen nur ueber deklarative
  Tracker-Effekte und echte Simulator-ACKs. Persistierte ACKs werden ohne
  erneuten Effekt wiedergegeben; ein Neustart zwischen Dispatch und ACK haelt
  fail-closed an. Der letzte geschlossene Lauf traegt einen begrenzten
  Abschlussmarker, sodass die App genau einmal ihr bestehendes Debrief oeffnet
  und EFB keine aktive Mission mehr meldet. 170 Missions-, Tracker-, EFB- und
  Recovery-Tests sind gruen. Offene Freigabepunkte bleiben der reale
  Mehrinstanz-/Neustarttest, zentrale Sim-Payload-Verteilung und
  missionsgetriggerte Voice-Intents. Der reproduzierbare Windows-Build umfasst
  48.396.976 Bytes mit SHA-256
  `df127e4884fb1dc67b7b713cd2450e77af563764ad13d659e63e0b95355fb57e`.
  Stable bleibt auf v356; das EFB-Community-Paket bleibt 0.4.11.

- 2026-08-18: Der erste v370-App-/EFB-Test erreichte den geplanten Zustand,
  zehn APT-Event-Replay-Shadow-Checkpoints blieben `MATCH`. Der Tracker nahm
  jedes `mission_execution_authority_prepare` an, die App registrierte diesen
  Befehlstyp jedoch nicht in ihrer lokalen ACK-Allowlist und protokollierte das
  eigene positive ACK als `foreign_tracker_ack_ignored`. Der gezielte Fix
  erweitert nur die Transportklassifizierung um `execution_authority`; Core,
  Mission, Manifest, Briefing und Effektregeln bleiben unveraendert. Der
  tracker-gehostete EFB-Client erhaelt ausserdem einen rein projektiven Banner,
  der Phase, aktuelle Aufgabe sowie `NUR LESEN`, `TRACKER LIVE` oder
  `AKTION BEREIT` anzeigt und den Mission-Drawer oeffnet.

- 2026-08-18: Tracker v371 / Host 0.6.7 ist als gezielter Alpha-Folgefix
  veroeffentlicht. Der Browser registriert jetzt
  `mission_execution_authority_prepare`, `commit` und `rollback` vor dem
  Broadcast-ACK lokal; der Zwei-Phasen-Handoff kann damit nach einem positiven
  Prepare bis zum Commit fortschreiten. Der EFB-Host zeigt den synchronen,
  rein projektiven Missionsbanner und verwendet Assetrevision 37101. Die
  Missions-/Cockpit-/EFB-Suite umfasst 108 gruene Tests, die unveraenderte
  Desktop-App 1.6.4 weitere 46. Der Windows-Build umfasst 48.402.930 Bytes mit
  SHA-256
  `e302c94546c029c1d14e184313d93429f747f1e256fd733408f1e62bb413b489`.
  Nur Alpha zeigt auf v371; Stable bleibt unveraendert auf v356 und das
  EFB-Community-Paket auf 0.4.11.

- 2026-08-18: Tracker v372 / Host 0.6.8 ist als gezielter Feldtest-Fix in
  Alpha veroeffentlicht. Die Tracker-Missionstelemetrie ignoriert den blossen
  `DialogMode` des geoeffneten EFB und sperrt weiterhin bei echter Pause oder
  `SimStop`. Ein rate-limitierter `MISSION_EXECUTION_TELEMETRY_IGNORED`-Eintrag
  landet auch im automatischen Missionstestlog. Das EFB nutzt nun den
  vorhandenen App-Banner als kontextuelle Kartenaktion und fuehrt die
  Frachtgutliste als eigenen, aus dem Missionsmenue erreichbaren Dialog. Die
  App sendet Cargo-/PAX-Intents nur noch, wenn der Tracker sie im aktuellen
  Stand erlaubt. APT-Core, Missionsradien, Briefings, Manifestregeln und
  Szeneneffekte wurden nicht veraendert. Assetrevision ist 37201. Der
  Windows-Build umfasst 48.421.316 Bytes mit SHA-256
  `fd8201dd8a6ddc73182c19e78fa42d9d67ca978804d477cc8e129701ad0d963d`.
  Nur Alpha zeigt auf v372; Stable bleibt auf v356 und das
  EFB-Community-Paket auf 0.4.11.

- 2026-08-18: Der lokale Tracker-v373-/Host-0.6.9-Kandidat schliesst den im
  v372-Feldlauf sichtbaren Recovery-Fehler. `abort_mission` validiert Sitzung,
  Mission, Run, Revision und `allowedActions`, raeumt bei verbundener Sim zuerst
  die Missions-/Szenenobjekte auf und persistiert den Lauf anschliessend als
  `aborted`. App-Clear, Mission Reset, Missionsersetzung und der destruktiv
  markierte EFB-Button verwenden denselben Pfad; andere Browserinstanzen
  leeren den passenden lokalen Zustand beim naechsten Snapshot ohne Debrief.
  App- und EFB-Verlade-Manager zeigen eine erklaerte Tracker-Sperre statt
  scheinbar wirkungsloser Eingaben. Der automatische Missionstest beendet den
  Lauf mit `completion=execution_aborted`. Assetrevision ist 37301. Dieser
  Stand ist mit 175 gruenen Tracker-/Missions-Tests geprueft. Der lokale
  Windows-Build umfasst 48.430.489 Bytes mit SHA-256
  `37dd0432401073c74caec9903424b7fab524891e83ac3a11f5fc73dffc1783bc`,
  ist aber noch nicht nach Alpha ausgerollt; die Kanaldateien bleiben
  unveraendert.

- 2026-08-18: Tracker v375 / Host 0.7.1 uebernimmt die bereits in der App
  geltenden reversiblen Manifest-/Signaturregeln in die Tracker-Execution.
  Deboarding-Intents werden waehrend eines offenen Szeneneffekts dedupliziert;
  reine Pickup-/Unload-Buchhaltungseffekte werden lokal quittiert und koennen
  Close nicht mehr blockieren. Arrival-Signatur und Entladebestaetigung sind
  harte Core-Gates. App und EFB aktualisieren Mission/Cargo nur bei einer
  semantischen Aenderung, und ein akzeptierter Missionsentwurf queued seinen
  geplanten Tracker-Cloud-Seed sofort nach dem Runtime-Reset. Host-
  Assetrevision ist 37501; EFB 0.4.11 bleibt unveraendert. Stable bleibt auf
  v356. 166 Tracker-/Missions-/EFB-Tests und vier Missions-Selbsttests laufen
  gruen. Der Windows-Build umfasst 48.466.443 Bytes mit SHA-256
  `7a422956d36deec2278f6507ea9f682fd30927a06845b57be47f939bfb416f5f`.
  Der unveraenderliche Build ist im Alpha-Kanal ausgerollt.

- 2026-08-18: Der lokale Tracker-v374-/Host-0.7.0-Kandidat korrigiert den
  Folge-Feldlauf. Ein ausdrueckliches `Pause/Pause_EX1=OFF` gewinnt nach der
  ersten Eventmeldung gegen fehlerhaft weiter gesetzte Pause-SimVars; die
  Missionsdetektoren erhalten dadurch Airborne, Touchdown und Ground-Still.
  Geplante APT-Missionen speichern additiv einen begrenzten Cloud-Seed mit
  Manifest und bestehendem Effektplan. Im gegateten Alpha-Modus kann das EFB
  daraus ohne vorherigen App-Start einen neuen Tracker-Run anlegen und direkt
  vorbereiten. Weitere Apps restaurieren diesen Run automatisch nur als
  Beobachter. App- und EFB-Banner sowie Cargo-Aktionen stammen aus derselben
  Tracker-Revision; ein verbliebener lokaler App-Cargo-Toggle wurde auf den
  Intentpfad umgestellt. Host-Assetrevision ist 37401. Stable und Alpha ohne
  `VFR_MULTITOOL_APT_EXECUTION=1` bleiben ohne diesen Cloud-Start read-only.
  146 relevante Tracker-/Missions-/EFB-Tests laufen gruen. Der lokale
  Windows-Build umfasst 48.460.239 Bytes mit SHA-256
  `de00206bd8a09f50e09482361997ed2ae3ecbc757b46303ed9ce057639c2c14d`.
  Der unveraenderliche Build ist im Alpha-Kanal ausgerollt; Stable bleibt auf
  v356 und das EFB-Community-Paket auf 0.4.11.

- 2026-08-18: Der lokale v369-Schnitt verbindet den APT-Effect-Runner mit den
  vorhandenen SimConnect-Szenenhandlern. Die App nimmt einen versionierten,
  aus ihren bestehenden Spawn-/Boarding-Buildern erzeugten Effektplan in das
  private Authority-Bundle auf; der Tracker validiert ihn und setzt nur die
  aktuelle Simposition sowie die persistente Effekt-ID ein. Spawn- und
  Boarding-ACKs schalten denselben Core fort, Fehler bleiben Fehler. Adapter,
  Telemetrie und Intent-Gateway sind in `tracker.js` verdrahtet, aber nur bei
  Alpha plus `VFR_MULTITOOL_APT_EXECUTION=1` aktiv. Standard, Stable und die
  normale Alpha bleiben Web-Authority und bewerben keine Intent-Capability.
  Eine automatische Uebergabe oder UI-Umschaltung ist bewusst noch nicht
  aktiv; vor der Alpha-Freigabe folgen In-Sim-Recoverytest und Umleitung der
  APT-Bedienaktionen auf den Tracker-Intent-Vertrag. Der lokale Windows-Build
  umfasst 48.377.315 Bytes mit SHA-256
  `37bd3d293d9439be8099df286d6115e01c3a65d462dded3f0c97eb66e53e3e5f`;
  nur der Tracker-Alpha-Kanal wird auf v369 gesetzt, Stable bleibt auf v356.

- 2026-08-18: Der unvollstaendige v368-Realbericht wird nach ausdruecklicher
  Freigabe als gueltiger Transport-/Snapshot-Shadow-Test gewertet. Tracker und
  Browser stimmen in 35 von 35 Checkpoints von `planned` bis
  `farewell_wait` ueberein; drei zentrale TTS-Jobs wurden erzeugt. Wegen des
  spaeten Missionsstarts und des Sim-Abbruchs sind Zonenzeit und terminaler
  Release nicht bewertet. Der Lauf blieb als `adapter=poi`, `replay=0` im
  `snapshot-shadow`; daraus wird keine Event-Replay-Paritaet abgeleitet.
  E4 bleibt deshalb beim ersten Implementierungsschritt hart an ein echtes,
  driftfreies APT-Event-Replay gebunden.

- 2026-08-18: E4 beginnt lokal mit einem atomaren Zwei-Phasen-Vertrag im
  bestehenden persistenten Authority-Run. Vorbereitung erfordert APT-Rezept,
  sicheren `planned`-Zustand, exakte Run-Revision, Web-State-Hash,
  Execution-State-Hash und uebereinstimmende Browser-/Tracker-Projektion.
  Neustart, falsche/stale Hashes, Snapshot-only, POI, bereits begonnener Lauf,
  Zwischen-Snapshot, standardmaessig gesperrter Commit sowie ein Zero-Event-
  Rollback sind automatisiert abgedeckt. Ein zusaetzlicher trackerinterner
  Event-Eingang nimmt nach lokal aktiviertem Commit nur die naechste exakte
  Eventsequenz an, bestaetigt Duplikate idempotent, persistiert Replay und State
  gemeinsam und blockiert danach den einfachen Rollback. Auch ein simulierter
  Persistenzfehler kann kein positives Handoff-ACK erzeugen. Der Produktions-
  Tracker ruft Commit und Event-Eingang noch nicht auf, bewirbt keine neue
  Capability und behaelt Web-Authority, Missionspfade und Seiteneffekte
  unveraendert.

- 2026-08-18: Der erste v366-Realbericht weist die fehlende APT-Mitfuehrung auf
  die Zeit zwischen Relay-Open und Tracker-Capability-Heartbeat zurueck. Die App
  konnte dort auf den Legacy-Pfad fallen; der fruehe Reconnect-Lifecycle legte
  dann einen Lauf ohne Execution-Replay an. Web-Cache `ga-dispatcher-v1681`
  wartet auf die Aushandlung, bindet spaet erkannte Authority automatisch und
  seedet sofort den vollstaendigen Snapshot. Tracker v367 protokolliert den
  redigierten Protokollweg und fasst die Render-503-Flut minutenweise zusammen.
  131 Tracker-/EFB-/Web-Core-Tests sowie Resume-, Authority-Handoff-, Ground-
  und Update-Selbsttests bestehen. Die v367-Windows-EXE umfasst 48.275.590
  Bytes mit SHA-256
  `893d8387aa584ef0eccbb28e7a113c36fbc3c8c530ea094b9531c37dddd6a57e`.
  Nur Alpha und Origin werden aktualisiert; Stable, EFB 0.4.11, Toolbar-Panel
  und Desktop-Installer 1.6.3 bleiben unveraendert.

- 2026-08-18: Tracker v366 aktiviert fuer alle normalen APT-Laeufe den
  automatischen, separaten Shadow-Realtest. `GA-APT-Missionstest.txt` erfasst
  jeden akzeptierten Checkpoint sowie ein ueber den gesamten Run klebendes
  PASS-/FAIL-Ergebnis, bleibt aber frei von Narrativ, sichtbaren Labels,
  Zugangsdaten und Effekt-Payloads. Desktop 1.6.3 bietet einen direkten
  Explorer-Button fuer diese Datei. Browser-Authority, bestehende
  Missions-/Cargo-/Voice-/Szenenpfade und der read-only Intent-Gateway bleiben
  unveraendert. 149 Tracker-/EFB-/Web-Core-Tests, 45 Desktop-Tests und der
  AWM-Audio-Selftest bestehen. Die v366-Windows-EXE umfasst 48.269.254 Bytes
  mit SHA-256
  `79bc7759b6fd183a849e1a89cffb409b0f9a42ff592031f090b61fbb0834aa23`.
  Der Desktop-1.6.3-Installer umfasst 100.263.558 Bytes mit SHA-256
  `32e32b0870ee4a28fb81c046f55ec10dc9fe0c32e1351467b266210be91573d3`.
  Installer, Blockmap und `latest.yml` sind unter dem unveraenderlichen Release
  `tracker-desktop-v1.6.3` veroeffentlicht und remote verifiziert. Die
  Origin-Web-App verlinkt den Installer direkt und weist darauf hin, dass
  Stable der Standard bleibt und Alpha fuer den Test ausdruecklich gewaehlt
  werden muss.
  Tracker v366 geht ausschliesslich in Alpha; Stable, EFB und Toolbar bleiben
  unveraendert. Der globale Desktop-Autoupdate-Kanal bleibt vorerst auf 1.6.2;
  es erfolgt daher kein automatischer Rollout an bestehende Installationen.

- 2026-08-18: Der lokale v365-Kandidat fuehrt fuer normale APT-Missionen ein
  persistentes, narrativfreies Shadow-Journal ein. Der Browser leitet aus den
  weiterhin allein autoritativen Legacy-Snapshots `PREPARE_REQUESTED`,
  Boarding-/Load-, Cargo-, Airborne-/Boden-, Unload-, Compliance-, Close- und
  Terminalereignisse ab. Browser und Tracker replayen dasselbe transportierte
  Execution-Bundle und vergleichen den Replay-Endzustand zusaetzlich mit der
  Legacy-Projektion. Skip-, Duplicate-, Reload-, Handoff-, gleiche-Missions-ID-
  und Terminal-Release-Faelle sind abgedeckt; der Replay-Hash nimmt an der
  Authority-Deduplizierung teil. Missionslogik, Cargo-Schreibpfad, Voice,
  Szenen und `mission.intent.v1` bleiben unveraendert unter Web-Authority. Der
  gemeinsame Lauf besteht mit 147 Tracker-/EFB-Tests inklusive Loopback, 45
  Desktop-Tests und dem AWM-Audio-Selftest. Die lokale v365-Windows-EXE umfasst
  48.255.926 Bytes mit SHA-256
  `a9443a959b58ea21bdfaccd2f4dec01e13ab2a5f616f01648d3b6345d94ef42a`;
  sie enthaelt den Execution-Core und die Event-Replay-Diagnostik als
  pkg-Ressourcen. Alpha-/Stable-, EFB- und Toolbar-Kanaele bleiben
  unveraendert; nur der Tracker-Alpha-Kanal zeigt auf das unveraenderliche
  Release v365. Stable, EFB und Toolbar bleiben unveraendert.

- 2026-08-18: Der lokale v364-Kandidat fuehrt
  `mission-execution-core.js` als gemeinsamen, DOM-/Transport-/Voice-freien
  Browser-/Node-Kern ein. Die heutige Browser-Runtime bleibt alleinige
  Execution-Authority und schreibt lediglich eine additive, narrativfreie
  Execution-Projektion in das bestehende Resume-v2-Bundle. Der Tracker rechnet
  diese Projektion nur nach erfolgreich akzeptierten Snapshots unabhaengig neu;
  Stale-/Conflict-/Noop-Updates werden ignoriert. Match oder Drift werden ohne
  Effektpayload, Story, Cargo-/Pax-Label oder Token unter Status und
  `mission.snapshot.v2` projiziert. Weder Reducer noch Shadow koennen Szene,
  Voice, Payload oder Close ausfuehren. APT-Replay, Browser-/Node-Paritaet,
  Start-/Manifest-/Compliance-/Close-Gates, Duplicate-Events, Recovery,
  Drift-Redaktion und die Abwaertskompatibilitaet alter Bundles sind lokal
  automatisiert abgedeckt. Der gemeinsame Lauf besteht mit 107 Tracker-/EFB-
  Tests, 45 Desktop-Tests und dem AWM-Audio-Selftest. Die lokale v364-Windows-
  EXE umfasst 48.249.734 Bytes mit SHA-256
  `69f828c5d5006b1a157b890c777ad34654f62d1ae19855ac6dc85b4dad872825`;
  der Build enthaelt den gemeinsamen Core nachweislich als pkg-Ressource.
  Alpha-/Stable-, EFB- und Toolbar-Kanaele bleiben unveraendert; v364 ist nicht
  veroeffentlicht.

- 2026-08-17: Der lokale v363-Kandidat registriert Web-App, EFB und den
  kuenftigen Toolbar-Host als getrennte kurzlebige Cockpit-Sitzungen. Die neue
  Audio-Option `Audio auf diesem Geraet abspielen` wird pro Instanz gespeichert
  und im Heartbeat projiziert. Nur aktivierte EFB-/Toolbar-Instanzen pollen
  fertige Tracker-Ansagen; die vorhandene Lease entscheidet bei mehreren
  Kandidaten eindeutig. Derselbe Schnitt legt Allowlist, Sitzungspruefung,
  `commandId`, Idempotenz und exakte Missionsrevision fuer spaetere Mission-
  Intents fest. Bei der weiterhin aktiven Web-Authority bleiben diese Intents
  mit `mission_intents_read_only` garantiert seiteneffektfrei und ihre
  Capability wird nicht beworben. Die alte Browser-Missionslogik wurde weder
  geloescht noch deaktiviert. Der tracker-gehostete Host verwendet lokal
  Assetrevision 36301 und View 7; kein EFB- oder Toolbar-Kanal wurde geaendert.

- 2026-08-17: Der lokale Tracker-v363-/Desktop-1.6.3-Kandidat implementiert den
  ersten zentralen Voice-Schnitt. Gemini- oder OpenAI-Key werden mit
  `safeStorage`/Windows DPAPI benutzergebunden verschluesselt und nur per lokaler
  Prozess-Pipe in die Engine gegeben. Der Tracker dedupliziert TTS-Auftraege per
  `effectId`, cached das Audio begrenzt und vergibt eine Playback-Lease an genau
  einen Client. Die Web-App nutzt diesen Pfad zuerst; bei fehlendem Tracker-Key
  oder nicht erreichbarer Loopback-API bleibt die bestehende Browser-TTS aktiv.
  Der Alpha-Kanal bleibt bis lokalem EXE-/Desktop-Build, Release und realem Test
  unveraendert auf v362 beziehungsweise Desktop 1.6.2. Der lokale v363-Build
  umfasst nach Voice-, Session- und Intent-Fundament 48.181.790 Bytes mit
  SHA-256
  `235dc700ffb6c8ab719b15d37612a0233b0a2bbf77d4f4430f7fe9193dfa05cc`;
  der Desktop-1.6.3-Windows-Directory-Build wurde ebenfalls erfolgreich
  paketiert. Beide sind noch nicht veroeffentlicht.

- 2026-08-17: EFB und Toolbar-Panel erhalten keinen gegenseitigen
  Master-/Slave- oder Mission-Handoff. Der Tracker ist im Zielbetrieb die
  einzige Execution-Authority; App, EFB und Panel sind parallele Controller.
  Der heutige `ownerClientId` bleibt bis zur recipe-weisen Tracker-Uebergabe
  ausschliesslich der schreibende Web-Runtime-Owner. Cockpit-Clients zeigen in
  dieser Zwischenstufe „Mission wird von der App ausgefuehrt“ und bleiben
  lesend, statt den Owner zu uebernehmen. Nach Tracker-Authority gewinnt bei
  parallelen Aktionen der erste Intent auf der erwarteten Revision; spaetere
  Intents erhalten den aktuellen Snapshot. Boarding, Signatur, Payload,
  Deboarding, Close und Voice werden als gemeinsame Operationen/Effekte
  gesperrt und nicht an ein Fenster gebunden.

- 2026-08-17: Ein globales MSFS-Toolbar-Panel wird neben dem EFB zum
  verbindlichen Cockpit-Client-Ziel. Beide Hosts verwenden denselben
  tracker-gehosteten Kartentisch. Der Zielumfang umfasst den kontrollierten
  Start und Abschluss angenommener Missionen, Abort/Reset als getrennten
  Bestaetigungspfad, den zentralen Verlade-Manager, kontextuelle Pax-
  Interaktionen und Voice-Wiedergabe. Alle Mutationen laufen als
  capability-gesteuerte, revisionsgebundene Intents gegen genau eine
  Tracker-/Missionsautoritaet. Eine gemeinsame Effekt-/Voice-Queue verhindert
  doppelte Ansagen bei gleichzeitig geoeffneter Web-App, EFB und Panel. Vor
  schreibenden Funktionen wird ein getrenntes read-only Community-Package im
  realen MSFS-2024-Coherent-/Toolbar-Host validiert.

- 2026-08-17: P4 schaltet Gruppenmissionen ausschliesslich in der Web-App frei.
  Charter, Private Outing und Sightseeing koennen bei ausreichenden
  Preset-Passagierplaetzen Paar, Familie, Freundesgruppe, Verein oder
  Business-Team ziehen. Party-Typ und exakter Count werden vor dem Writer
  festgelegt und bleiben in Story, Hauptpassagier-/Voice-Rolle, Contract,
  V4-Contract, Anzeige und Manifest identisch. Utility und Cargo erzeugen keine
  neuen Gruppen. Die Freigabe haengt additiv an der ausgehandelten
  `mission.scene.group.v1`-Capability; ohne sie sowie bei nur einem freien Sitz
  bleibt es bei einer Einzelperson. Tracker v362 Alpha und v356 Stable bleiben
  unveraendert.

- 2026-08-17: Der abschliessende reale Tracker-v362-Gruppentest wurde
  freigegeben. Gemeinsamer Tuer-Spawn, serieller Ausstieg im 2000-ms-Abstand
  und Laufwege zum Van beziehungsweise Bus funktionieren im Simulator. Die
  Abnahme der Produktionskette bestaetigt zusaetzlich: Nur ein finales
  Gruppen-ACK mit exakt vollstaendiger Personenzahl wird akzeptiert; danach
  werden Passenger-Handoff und Manifest atomar abgeschlossen und die
  bestehende Missions-UI wechselt auf „Mission startbereit“ beziehungsweise
  „Mission auswerten“. Damit bleibt die vorhandene Missionslogik unveraendert
  und der normale Missionsfortschritt wird erst nach bestaetigtem
  Animationsende freigegeben. Die Debug-Sequenzen bleiben weiterhin isoliert
  und veraendern keinen Missionsstand.

- 2026-08-17: Der zweite reale Gruppen-Deboarding-Test zeigte, dass der
  seitliche 1-m-Aufstellungsversatz einzelne Personenmodelle vom Tuerpunkt in
  den Flugzeugrumpf verschob. Der v362-Alpha-Kandidat spawnt deshalb alle
  seriell aussteigenden Gruppenmitglieder exakt am gemeinsamen definierten
  Boarding-/Tuerpunkt. Die Personen folgen weiterhin im 2000-ms-Abstand und
  ihre Laufwege faechern erst nach dem Spawn auf. Boarding-Aufstellung,
  ACK-/Manifest-Handoff, Voice-Gate und Missionsphasen bleiben unveraendert.
  Der lokale Windows-Build umfasst 48.113.280 Bytes und hat SHA-256
  `6d39d93a413ee18b0534fdd0c80f0167edf56a3cfaef7a838ee2acf9ff15c060`.
  Release `v362` ist veroeffentlicht, remote verifiziert und nur in
  `channel/alpha.json` aktiviert; Stable bleibt auf v356.

- 2026-08-17: Der reale Gruppen-Szenentest bestaetigte die isolierte
  Authority-Behandlung, zeigte aber bei 1100 ms zu eng hintereinander laufende
  Personen. Der v361-Alpha-Kandidat erhoeht den Gruppen-Stagger auf 2000 ms.
  Deboarding koppelt Spawn und Laufstart nun pro Person: Person 1 steigt aus
  und laeuft sofort, Person 2 folgt zwei Sekunden spaeter und so weiter. Die
  Tuer bleibt bis zum letzten Ausstieg offen; bestehende Stage-/Final-ACKs,
  Manifest-Handoff, Voice-Gate und Missionsphasen bleiben unveraendert. Der
  lokale Windows-Build umfasst 48.113.368 Bytes und hat SHA-256
  `43b7aaddd0809f3ad6f10b4586aa0286d4861f142778a146e2139e0b49aa29f4`.
  Release `v361` ist veroeffentlicht, remote verifiziert und nur in
  `channel/alpha.json` aktiviert; Stable bleibt auf v356.

- 2026-08-17: Tracker v360 / Host 0.6.5 korrigiert den im echten EFB noch
  verbleibenden E6B-Schliesspfad. Der frische Browserstand von v359 konnte den
  E6B bereits zweimal ueber denselben Starter umschalten; im laufenden EFB war
  das Utility-Modul jedoch ohne Revisionsparameter cachebar. Zusaetzlich lag
  das geoeffnete obere Werkzeugmenue in einem niedrigeren Stacking-Kontext als
  die E6B-Eingabeflaeche. Revision 36001 versioniert App-CSS, Map-Core,
  Utility-Modul und Host gemeinsam. Der Host enthaelt einen Rueckwaerts-Fallback
  auf `isMapUtilityToolOpen` plus `closeMapUtilityTool`, und geoeffnete
  Host-Menues werden als Body-Layer ueber dem E6B positioniert. Im lokalen
  Touch-Viewport schliessen sowohl der E6B-Eintrag im oberen Werkzeugmenue als
  auch der E6B-Button der schwebenden Werkzeugleiste nach dem zweiten Klick.
  Alle 106 Tracker-/EFB-Tests bestehen. Der Windows-Build umfasst 48.113.240
  Bytes und hat SHA-256
  `7a7c5e34034c829552e5b4973b4fcca778402fd7ad78f987b9ed9c34f681a2c6`.
  Release `v360` ist veroeffentlicht, remote verifiziert und nur in
  `channel/alpha.json` aktiviert. Stable bleibt auf v356; das
  EFB-Community-Paket bleibt auf 0.4.11.

- 2026-08-17: Web-Cache v1666 und Tracker v359 / Host 0.6.4 behandeln die
  Starter fuer Uhr/Stoppuhr, Rechner und E6B als Umschalter. Ein zweiter Klick
  auf denselben Starter schliesst das Werkzeug im Web-Kartentisch und im
  tracker-gehosteten EFB. Der native EFB-Quellstand behaelt dieselbe Semantik;
  das freigegebene Community-Paket 0.4.11 wird fuer den Host-Fix nicht neu
  gebaut. Alle 103 Tracker-/EFB-Tests bestehen. Der lokale Windows-Build
  umfasst 48.111.252 Bytes und hat SHA-256
  `04962f7ce2f943c2cd5b37b575ee2694384516d8e38060390a760854a08f5b42`.
  Release `v359` ist veroeffentlicht, remote verifiziert und nur in
  `channel/alpha.json` aktiviert; Stable bleibt auf v356.

- 2026-08-17: Tracker-Desktop 1.6.2 akzeptiert Pilot-PINs nun wie die Web-App
  mit 4 bis 8 Ziffern statt ausschliesslich vier Ziffern. Eingabe, lokale
  Vorpruefung, DPAPI-gespeicherte Zugangsdaten und Klartext-Alt-Migration nutzen
  denselben Vertrag; insbesondere die von der App erzeugten sechsstelligen PINs
  bleiben nach einem Desktop-Neustart gueltig. Der Auth-Endpunkt war bereits
  laengenunabhaengig und musste nicht geaendert werden. Der Windows-x64-Installer
  ist als unveraenderliches Release `tracker-desktop-v1.6.2` veroeffentlicht
  (100.262.313 Bytes, SHA-256
  `23d6093d7f8de0b790ce140d646f79d2d8a5e97da3b8df89d71c8a33c5335123`).
  Der frisch von GitHub geladene Installer stimmt in Groesse und Hash mit dem
  lokalen Build ueberein. Der globale Desktop-Autoupdate-Zeiger liefert 1.6.2
  an Alpha, Beta und Stable; die getrennten Tracker-Runtime- und EFB-Kanaele
  bleiben unveraendert.

- 2026-08-17: Der additive Gruppen-Szenenvertrag ist lokal im Tracker-v357-
  Kandidaten und in der Web-App implementiert. Die Capability
  `mission.scene.group.v1` schaltet 2-5 Personen, zentrierte 1-m-Aufstellung,
  1100-ms-Stagger und die feste Fahrzeugwahl Van fuer 2-3 beziehungsweise
  Minibus/Bus fuer 4-5 Personen frei. Partielle Spawns oder Routen duerfen
  weder ein erfolgreiches ACK noch Manifestfortschritt ausloesen. Der
  Windows-Build ist lokal und remote verifiziert (48.109.342 Bytes, SHA-256
  `fd63d93715a5451482352c941757f3b9709db148d327d31cab90119c007024c6`),
  als Release `v357` veroeffentlicht und nur in `channel/alpha.json`
  freigeschaltet. Stable bleibt bis zum realen MSFS-Test auf v356.

- 2026-08-17: Der erste reale Aufruf des Gruppen-Debug-Helfers erreichte den
  Tracker, wurde aber mit `ack:conflict` abgewiesen, weil der Testbefehl noch
  unter die normale Missions-Authority fiel. Der v358-Alpha-Kandidat erlaubt
  deshalb nur streng validierte `mission-scene-group-debug-*`-Befehle ohne
  Mission-/Run-Zuordnung und ohne Eintrag im aktiven Authority-Lauf. Normale
  Missionsszenen koennen diese Ausnahme nicht verwenden. Der erneute MSFS-Test
  ist nach Alpha-Veroeffentlichung von v358 ausstehend. Der lokale Windows-
  Build umfasst 48.110.783 Bytes und hat SHA-256
  `46d13bed5983410f94fb0c8e5028de3d2896ccf62841e440ceee63e668b56af0`.
  Release `v358` ist veroeffentlicht, remote verifiziert und nur in
  `channel/alpha.json` aktiviert; Stable bleibt auf v356.

- 2026-08-17: Flugzeug-Preset-Profile, Sitzplatzgrenzen und spaetere
  Charter-/Privat-/Sightseeing-Gruppen werden nach dem lokalen
  `docs/Aircraft-Mission-Integration-Plan.md` schrittweise integriert. Die
  Gruppenanimation bleibt ein additiver Szeneneffekt hinter
  `mission.scene.group.v1`; bestehende Boarding-/Deboarding-ACKs, Manifest-
  Handoff und Missionsphasen bleiben unveraendert. App-Aenderungen gehen nach
  `origin/main`. Der dafuer notwendige neue Tracker wird zuerst ausschliesslich
  als Alpha-Artefakt veroeffentlicht; Stable bleibt bis zur ausdruecklichen
  Testerfreigabe auf dem bisherigen unveraenderten Release.

- 2026-08-17: Nach erfolgreicher Alpha-Freigabe und erneuter Live-Pruefung der
  GitHub-Release-Assets wurden Tracker v356 und EFB 0.4.11 in die Stable-
  Kanaele promotet. `channel/stable.json` verweist auf Tracker-v356, die
  Stable-EFB-Kanaldatei auf `efb-app-v0.4.11`; beide verwenden dieselben
  unveraenderlichen URLs, Groessen und SHA-256-Pruefsummen wie Alpha.

- 2026-08-14: Tracker v354 / Host 0.6.3 ist als Alpha veroeffentlicht und
  korrigiert das von einem Nutzer
  gemeldete Flackern des FAA-Sectional-Overlays. Die Analyse zeigte keinen
  Clear-, Reload- oder Layer-Rebuild-Loop. FAA und das
  transparente DWD-WMS erbten im tracker-gehosteten EFB jedoch Leaflets
  `plus-lighter`, weil nur Resilient-Tiles die bisherige Hostklasse erhielten;
  zugleich lagen Aero, FAA/DFS und DWD gemeinsam in einer Pane. Der EFB-Host
  erzwingt deshalb fuer alle Raster-Tiles normalen Blend-Modus und trennt wie
  die App VFR (280), offizielle Karten (310) und Wetter (340). App-Kartencode
  und native Fallback-Karte bleiben unveraendert.

- 2026-08-14: Der reale v352-Lauf bestaetigte Kartentisch-Wake und spaeteren
  App-Open-Wake aus `hibernate:paused`. Kurze Render-/Cloudflare-Neuverbindungen
  wurden funktional ueberstanden, die App beschriftete geplanten Schlaf oder
  Reconnect jedoch zeitweise als `OFF`. v353 reserviert `OFF` fuer einen
  tatsaechlich beendeten Tracker und trennt `LINK`, `HIB` und `LIVE` sichtbar.
  Dasselbe Log belegte einen wiederholten Checklistenwechsel 3 -> 2: Die App
  lieferte drei lokale Listen, waehrend der direkte Cloud-Poll einen
  unvollstaendigen Zweierindex als Ersatz behandelte. v353 macht den
  App-Snapshot sitzungsautoritativ, meldet identischen Cloudinhalt als `noop`
  und fuellt fehlende beziehungsweise neuere lokale Listen kontrolliert in den
  Cloud-Index zurueck. Stable bleibt auf v320.

- 2026-08-14: Der reale v351-Test bestaetigte den HIB-Eintritt nach exakt fuenf
  Minuten, zeigte aber drei unabhaengige Wake-Luecken. Der 5-Sekunden-Status
  enthielt die letzte Position, ohne sie bei spaeter aufgebauter Karte zu
  zeichnen. Die getestete Routenaenderung erreichte den Wake-Pfad nicht, und
  nach dem Menueende blieb ein Pause-Event-Flag gesetzt. v352 zeichnet deshalb
  einen gekennzeichneten HIB-Marker, weckt bei vertrauenswuerdiger App-
  Interaktion und umfassender erkannten Routenaenderungen und behandelt
  Pause-Ende, SimStart, PositionChanged und FlightLoaded als Timer-Reset. Nach
  kurzer Uebergangsfrist sind die Pause-SimVars autoritativ. Stable bleibt auf
  v320.

- 2026-08-14: Der reale v350-Bodentest zeigte keinen HIB-Uebergang, weil der
  Homebase-Gruppenpoll alle 45 Sekunden seine Vergleichssignatur loeschte und
  ein unveraendertes `homebase_v1.crew.set` als Sim-Interaktion sendete. v351
  behaelt die App-Signatur ueber Polls hinweg. Als zweite Sicherung fuehrt der
  Tracker die Signatur der zuletzt erfolgreich aufgebauten Crew-Szene und
  beantwortet identische Wiederholungen mit `noop`, ohne SimObjects neu
  aufzubauen oder HIB-Timer zurueckzusetzen. Echte Crew-Aenderungen wecken den
  Tracker unveraendert. Stable bleibt bis zum realen Uebergangstest auf v320.

- 2026-08-14: Tracker v350 behandelt Hibernate ausschliesslich als
  Telemetrie-Drosselung. `telemetry.wake.v1` weckt Boden-/Pause-HIB durch einen
  expliziten App-Open-Wake oder jeden Sim-relevanten App-Command. Mission-
  Authority-Snapshots transportieren Routen- und Fortschrittsaenderungen auch
  im HIB weiter zum Tracker und damit zum lokalen EFB. Cargo-/Payload- und
  Homebase-/Szenenbefehle werden erst geweckt und danach unveraendert
  ausgefuehrt. Der HIB-Status fuehrt die letzte gueltige Position samt
  kompaktem Boden-/Pause-Zustand; Menue-/Nullpositionen bleiben bewusst
  gesperrt. Das Aufheben einer Regel und jeder akzeptierte Wake setzen beide
  Fuenf-Minuten-Timer gemeinsam zurueck. Stable bleibt bis zum realen Test auf
  v320. Die vollstaendige automatisierte Web-/Tracker-/Desktop-/EFB-Testmatrix
  ist mit 140 Tests gruen.

- 2026-08-14: Der erste reale v349-Lauf bestaetigt `ACTIVE -> HIB` um
  `06:42:23Z` nach 300 Sekunden Pause. Cloudflare war seit `06:37:21Z`
  verbunden; Render folgte nach einem einmaligen Handshake-Retry um
  `06:37:43Z`. Beide Verbindungen blieben danach offen. Im HIB kamen weiterhin
  Homebase-, Szenen-, Mission-Authority-, Payload- und Checklisten-Commands an;
  ihre ACKs sowie der lokale EFB-Cloud-/Loopback-Pfad liefen weiter. Ein realer
  Wake-Uebergang ist in diesem Log noch nicht enthalten und bleibt offen.

- 2026-08-14: Die Homebase-Crew-Capability-Aushandlung wird in Web-Cache
  `ga-dispatcher-v1634` gegen Rueckkopplung begrenzt. Eine fruehe, gueltige
  Capability-Antwort ohne `homebase-crew-scene` loest keinen rekursiven
  Sofortversuch mehr aus. Negative Antworten, fehlende ACKs und Sendefehler
  duerfen denselben Request erst nach 15 Sekunden wiederholen; ein neuer
  Relay-Verbindungs-Token setzt den Gate-Zustand kontrolliert zurueck. Die im
  HIB weiterlaufenden 5-Sekunden-Statuspakete koennen den spaeter bereiten
  SimConnect-Objektmanager neu aushandeln, ohne volle GPS-Telemetrie zu
  benoetigen.

- 2026-08-14: Fuer vergessene Tracker-Instanzen wird die 2-Hz-Relay-Telemetrie
  in v349 gezielt hiberniert. Bodenstillstand benoetigt fuenf Minuten mit
  `SIM ON GROUND` und weniger als 5 kt; die MSFS-Nullpositionen `(0,0)` und
  pausiert `(0,90)` sowie `SimStop` greifen sofort; eine beliebige
  durchgehende Pause greift nach fuenf Minuten. Das dabei beobachtete
  `Menu N` wird nicht als Signal verwendet. Der Tracker liest SimConnect lokal
  weiter, versorgt das EFB,
  verarbeitet Commands/ACKs und sendet alle fuenf Sekunden einen Status. Die
  Web-App zeigt `HIB` mit Relaykennung und Grund. Stable bleibt bis zum realen
  MSFS-Test auf v320.

- 2026-08-14: Tracker v349 ist als Alpha veroeffentlicht. 88 automatisierte
  Tracker-/EFB-Tests sind gruen. Die Windows-x64-EXE wurde nach dem Upload
  frisch von GitHub heruntergeladen und mit 48.069.653 Bytes sowie SHA-256
  `9d77e876d3c20a78cf3bdb56b1f13a918d6d30b33f955283733cac07895cea4e`
  gegen den lokalen Build validiert. Das EFB-Paket bleibt unveraendert auf
  0.4.11; Stable bleibt auf Tracker v320.

- 2026-08-13: Tracker v348 und EFB 0.4.11 sind als Alpha veroeffentlicht. Der
  offizielle SDK-1.7.2-Build und der nachfolgende In-Sim-Test wurden
  freigegeben. Beide Artefakte wurden nach dem GitHub-Upload frisch
  heruntergeladen und gegen Groesse und SHA-256 geprueft; das EFB-Archiv wurde
  zusaetzlich entpackt und als Paketversion 0.4.11 validiert. Alpha zeigt auf
  exakt diese unveraenderlichen Releases; Stable bleibt unveraendert.

- 2026-08-13: Der 0.4.10/v347-In-Sim-Test bestaetigt den direkten Cloudabruf
  und die groessere Mission Control. Der sekundenweise Missionspfad konnte den
  Drawer waehrend des Scrollens jedoch vollstaendig neu aufbauen und damit die
  Coherent-Geste abbrechen. 0.4.11/v348 ignoriert volatile Relay-/Flugfelder
  fuer den strukturellen Rendervergleich, aktualisiert Livewerte gezielt,
  puffert echte Inhaltsupdates waehrend der Interaktion und stellt die
  Scrollposition nach dem Layout wieder her. Die Breite wird auf zwei Drittel
  reduziert; sichtbare EFB-Fallbacktexte und kombinierende Umlautzeichen werden
  als echtes UTF-8 ausgegeben. Der veroeffentlichte Dual-Relay-Stand aus `main`
  bleibt vollstaendig enthalten; der Stand wurde danach als v348/0.4.11 fuer
  Alpha freigegeben.

- 2026-08-13: Der erste 0.4.9/v346-In-Sim-Lauf bestaetigt die stabile
  Umschaltung, das Modern-Design, anklickbare Checklisten und Mission Control.
  Das Windows-Ergebnis enthielt jedoch nicht den vorgesehenen App-Patch fuer
  `checklist.library.v1`; deshalb konnten Custom-Listen nicht zum Tracker
  gelangen. Fuer 0.4.10/v347 liest der Tracker nach ausdruecklicher Freigabe
  denselben privaten GA-Sync wie die App direkt und behaelt bei Abruffehlern
  seinen letzten lokalen Cache. Gleichzeitig wird Mission Control auf 75
  Prozent Breite erweitert, die Missionstypografie vergroessert, eine globale
  Schriftwahl unter `Anzeige` angeboten und HTML-Text zentral von nicht
  darstellbaren Coherent-Symbolen bereinigt. Alpha bleibt auf v345/0.4.8.

- 2026-08-13: Fuer den naechsten isolierten Kandidaten EFB 0.4.9/Tracker v346
  wird die EFB-Designauswahl entfernt; die vorhandene Classic-Kennung bleibt
  nur als interner Name des Modern-Styles bestehen. Eigene Checklisten laufen
  capability-gesteuert App -> Relay -> Tracker-Persistenz -> lokaler EFB-
  Endpunkt. Ihre Inhalte werden begrenzt, der EFB-Abhakstand bleibt lokal.
  Mission Control uebernimmt eine sanitierte Projektion derselben Daten, die
  das App-Missionsmenue bereits nutzt, ohne Missionsregeln oder Schreibaktionen
  in den Host zu kopieren. 53 EFB-/Tracker-Tests sowie eine lokale Browser-
  Pruefung von Anzeige, Custom-Liste, Checkbox-Toggle und Reload-Persistenz sind
  bestanden. Alpha bleibt bis zum Windows-SDK-/In-Sim-Test auf v345/0.4.8.

- 2026-08-13: Cloudflare Durable Objects ist als primaerer Relay-Pfad (`C`)
  produktiv unter `ga-relay.einherjer.workers.dev` bereitgestellt; Render bleibt
  als unabhaengiger Fallback (`R`). Tracker v346 sendet denselben 2-Hz-Stand an
  beide Dienste. Die Web-App empfaengt nur ueber den aktiven Dienst, wechselt
  bei Socket-Ausfall oder nach einer erfolgreichen Tracker-Probe auf Render und
  prueft von dort periodisch die Rueckkehr zu Cloudflare. Alte Tracker bleiben
  dadurch ueber Render nutzbar. Das Cloudflare-Durable-Object nutzt gehashte
  Raumschluessel, Hibernation-WebSockets, Rollenrouting und ein timerfreies
  Telemetrie-Gate. Lokale Worker-, Routing-, Cache-, Authority-, Storage-,
  Auth- und Homebase-Tests bestanden. Live wurden Cloudflare-Drosselung,
  unverzoegerte Commands sowie der gemeinsame `C -> R`-Fallback mit einem
  temporaeren Raum bestaetigt. Web-Cache v1630 aktiviert die Umstellung.
- 2026-08-13: Der Render-Relay begrenzt kontinuierliche GPS-Telemetrie
  serverseitig auf 2 Hz. Weil der oeffentliche Render-WebSocket-Pfad trotz
  beidseitiger Aktivierung kein `permessage-deflate` aushandelt, verwendet die
  Web-App zusaetzlich die additive Relay-Capability `gzip-base64-v1`. Nur
  ausdruecklich kompatible Browser erhalten gebuendelte Telemetrie als
  `relay_compressed`-Huelle; Legacy-Clients, Tracker, Workbench, Commands, ACKs
  und Heartbeats behalten den bisherigen JSON-Vertrag. Damit ist fuer den
  Kompressions-Hotfix kein neuer Tracker- oder EFB-Build erforderlich.
- 2026-08-13: Der 0.4.6/v344-In-Sim-Test bestaetigt stabilen iframe-Wechsel
  und Rueckfall, zeigt im Parent aber weiterhin einen Coherent-Renderfehler an
  `Array.flatMap`. EFB 0.4.7 ersetzt ihn durch eine Schleife und laesst in der
  reduzierten Fallback-Karte ausschliesslich die Basiskarten-/Layerauswahl
  wieder zu. Tracker v345/Host 0.5.9 verkleinert E6B und verbessert Rechner-
  Formblatt sowie Punktkontext. Luftfahrtdaten verwenden primaer die bereits
  von der App genutzte gehostete GA Aviation DB; bei Fehlern folgt der
  OpenAIP-Regioncache mit stabilen 0,5-Grad-Schluesseln. Wetter und Terrain
  bleiben parallele Open-Meteo-Abfragen. Quelle und Laufzeit werden getrennt
  diagnostiziert.

- 2026-08-13: EFB 0.4.7/Tracker v345 wurde im Simulator als stabil
  bestaetigt. In der Tracker-aus-Fallback-Karte blieb jedoch die native
  `flight-strip` mit "Aktuelle Position" sichtbar. EFB 0.4.8 blendet auch
  dieses Chrome-Element aus; Tracker v345/Host 0.5.9 bleibt unveraendert.
  Der letzte offizielle SDK-1.7.2-Build bestand Package-, Quellen- und
  Kompatibilitaetspruefung und wurde am 13.08.2026 im Simulator freigegeben.
  Damit sind EFB 0.4.8 und die unveraenderte Tracker-v345-EXE fuer Alpha
  freigegeben; Stable bleibt bis zum gesonderten Testerentscheid unveraendert.

- 2026-08-12: EFB 0.4.6 behandelt Tracker-Kernpoll, optionale Snapshots und
  Parent-Darstellung als getrennte Fehlerbereiche. Eine erfolgreiche
  Capability-Erkennung startet den Host-iframe nur nach gueltiger Status- und
  Snapshotverarbeitung; spaetere Darstellungsfehler koennen ihn nicht mehr
  sofort entladen. Bei einer bestehenden App-Karte werden bis zu zwei
  aufeinanderfolgende Kernpollfehler toleriert und als
  `efb.client-diagnostics.v1` protokolliert. Tracker v344 beendet eine zweite
  Instanz gezielt, wenn Port 49880 bereits belegt ist.

- 2026-08-12: EFB 0.4.5 trennt die native Fallback-Karte von der
  tracker-gehosteten App-Karte. Die Fallback-Karte ist nur bei fehlendem
  `efb.web-client.v1` sichtbar und enthaelt ausschliesslich Karte/Aero-Overlay,
  letzte Route und letzte Position. Tracker v343/Host 0.5.8 vergroessert und
  strukturiert `Was ist hier?`, fuegt die Flugplatz-Vollansicht hinzu und
  versioniert die geaenderten Hostassets gegen Coherent-Caches. Diese Arbeiten
  bleiben auf EFB- und Tracker-Dateien begrenzt.

- 2026-08-12: Host 0.5.7/v342 fuehrt `map.context.v1` als begrenzten
  Tracker-Loopback-Vertrag ein. Nach ausdruecklicher Benutzerfreigabe werden
  nur die gedrueckten Koordinaten fuer OpenAIP-/Open-Meteo-Leseabfragen
  verwendet. Der Host zeigt keine Routenwegpunkte mehr als Ersatz fuer
  Ortsdaten und uebernimmt Aufbau und Inhalte des originalen App-Kontexts
  enger, ohne gemeinsame App-Dateien zu aendern.

- 2026-08-12: Host 0.5.6/v341 verwendet fuer den EFB-Karten-Langdruck im tracker-gehosteten
  Kartentisch einen isolierten Pointer-/Mouse-/Touch-Adapter. Damit folgt der
  Kontextpfad den nachgewiesenen Coherent-Eingabefallbacks, ohne `map.js`,
  `map-utility-tools.js`, E6B-App-Dateien oder den Web-App-Cache zu aendern.

- 2026-08-12: Webstand v1626 ersetzt fuer das normale App-E6B die feste
  `320%`-Iframe-Arbeitsflaeche zur Laufzeit durch den realen Visual Viewport.
  Damit ist der Bewegungsraum nicht mehr von der Panel-Pixelbreite abhaengig.
  Der EFB-Fork bleibt unveraendert und durch den bestehenden Sync-Test
  getrennt.

- 2026-08-12: Host 0.5.5/v340 schliesst die in v339 noch unvollstaendige
  E6B-Trennung. Normale App und EFB besitzen getrennte HTML-, CSS-, Runtime-
  und Werkzeugquellen. Der Shared-Asset-Sync validiert alle vier EFB-Forks,
  statt sie mit den App-Dateien zu ueberschreiben. Die normalen Dateien sind
  gegen den unveraenderten Alpha-Stand geprueft; App-Glyphen und
  `localControls: true` sind wiederhergestellt.

- 2026-08-12: Host 0.5.4/v339 isoliert alle Coherent-E6B-Eingriffspfade in
  `ga-tracker-client/efb-web-assets`; die entsprechenden normalen App-Dateien
  sollten getrennt werden; der erste Local-Test deckte jedoch zwei verbliebene
  gemeinsame Quellen auf. Die EFB-Kopfleiste nutzt
  nun Klappmenues, Karten-Langdruck oeffnet den erweiterten lokalen Kontext und
  Hindernisse erhalten typbezogene Profil-Symbole. Der bestehende Snapshot
  bleibt begrenzt; AIP-/Wetter-Details werden noch nicht on demand nachgeladen.

- 2026-08-12: Host 0.5.3/v338 haelt den EFB-Livepfad lokal: Das EFB pollt den
  Tracker auf `127.0.0.1:49880`; nur das kompakte, begrenzte Profilpaket kommt
  mit dem Missions-Authority-Snapshot Web-App -> Relay -> Tracker. Die lokale
  Browser-QA bestaetigt E6B-Windschieber und Windpunkt, Kontextpopup,
  Profil-Luftraeume/Hindernisse, Profilregler und Profilgriff, verschiebbare und
  schliessbare Infofenster, persistente Checklisten sowie einen Zeichenpfad
  ohne horizontalen Versatz. 29 automatisierte EFB-Tests sind erfolgreich.

- 2026-08-12: Der v336-In-Sim-Log zeigt fuer E6B Vorder-/Rueckseite einen
  vollstaendigen Boot, aber keine einzige `e6b-action`-Drehgeste; Coherent
  liefert auf der transparenten Eingabeflaeche damit keine verlaesslichen
  Pointer-Events. Host 0.5.2/v337 ergaenzt Mouse und Touch, ersetzt drei
  problematische Unicode-Symbole durch ASCII und behandelt Checklistenhaken
  als explizite Click-Aktion. Ein zweiter, 240 ms versetzter Authority-Push
  faengt Routenmutationen ab, deren erster Render-Callback noch den vorherigen
  Stand sah. Leaflet-Routen werden als neue Gruppen mit eigenen SVG-Renderern
  eingesetzt, damit der Coherent-Compositor keine alten Canvas-Pixel behaelt.

- 2026-08-12: Der v335-Log zeigt nach erfolgreicher Authority-Uebernahme nur
  `map-profile:planned-only`; danach folgen Runtime-Snapshots, aber kein
  `terrain-profile-ready`. Die getestete Alpha ist Cache v1619, waehrend der
  Profilpush erst im neueren Quellstand vorhanden ist. Webstand v1621 bindet
  deshalb die aktuelle Kartenroute explizit in das bestehende Resume-Bundle
  ein, sendet Routenmutationen sofort ohne veraltetes Profil und laesst den
  fertigen Terrainabruf als zweiten Authority-Snapshot folgen. Es entsteht
  kein zweiter Missionszustand und kein neuer Relay-Kanal. Host 0.5.1/v336
  setzt fuer Aero denselben Kontrast wie der Web-Kartentisch und protokolliert
  Route, Profilmodus und Punktzahl direkt im Trackerlog.

- 2026-08-12: Der v334-Log bestaetigt erfolgreiche Antworten des lokalen
  Tile-Proxys, waehrend die Kartentisch-Flaeche schwarz bleibt. Da die native
  EFB-Karte direkte HTTPS-Tiles auf demselben System sichtbar rendert, nutzt
  Host 0.5.0/v335 je Kachel zuerst die direkte Quelle, danach deren Backup und
  erst zuletzt den weiterhin begrenzten Loopback-Proxy. Der gleichzeitig
  angezeigte lokale Web-Cache `v1603` erklaert den fehlenden v334-Terrain-Push
  und unsaubere versionsuebergreifende Authority-Wechsel. Lokale Server senden
  deshalb konsequent `no-store`; private Entwicklungs-Hosts entfernen alte
  GA-Service-Worker und zeigen `NO SW` an.

- 2026-08-12: Der v333-In-Sim-Test trennt Netzwerk und Darstellung: Topo- und
  Aero-Tiles werden vom lokalen Proxy erfolgreich geliefert, erst das spaeter
  eintreffende transparente Aero-PNG verdeckt die Basiskarte im Coherent-
  Compositor schwarz. Host 0.4.9/v334 begrenzt deshalb dessen Deckkraft auf
  eine rendererfeste Beimischung, reserviert die native EFB-Kopfzeile und
  setzt den Layerdialog kontrastreich. Nach einer bestaetigten Tracker-
  Uebergabe wird der bestehende Web-App-Terrainabruf ausserdem erneut
  angestossen, sobald die restaurierte Route bereit ist; der Tracker bleibt
  dabei ohne eigenen Hoehendienst.

- 2026-08-12: Der v332-In-Sim-Log bestaetigt `map-profile:planned-only`; das
  Terrain war beim ersten Authority-Snapshot noch nicht fertig und loeste
  spaeter keinen neuen Push aus. Zugleich verschwinden direkt von Coherent
  geladene externe Basiskacheln nach Kartenbewegungen. Host 0.4.8/v333 nutzt
  fuer die fest erlaubten Kartendienste daher den lokalen Tracker-HTTP-Server
  mit begrenztem RAM-Cache. Terrain wird weiterhin ausschliesslich aus den
  bereits von der Web-App geladenen Punkten uebernommen; der Tracker sendet
  keine Route an einen neuen Hoehendienst.

- 2026-08-12: Der v331-In-Sim-Test zeigt, dass die Basiskarte erst nach dem
  Eintreffen des Aero-Layers ausbleicht, Zeichnen unter der Coherent-Skalierung
  versetzt ist und Pointer nicht verlaesslich in das E6B-iframe gelangen.
  Hoststand 0.4.7/v332 korrigiert diese drei Hostgrenzen ohne SDK-Neubau. Das
  neue Seitenmenue bleibt read-only: Missionswahrheit kommt vom Tracker,
  Checklistenhaken bleiben reine lokale EFB-Praeferenz. Das Terrainband kann
  nur echtes Terrain anzeigen, wenn die passend aktualisierte Web-App den
  kompakten `mapProfile` beim Missionsstart in das Tracker-Bundle schreibt;
  der Tracker protokolliert den verwendeten Modus explizit.

- 2026-08-11: Der v330-In-Sim-Test bestaetigt die grundsaetzliche
  Kartentisch-Hostgrenze, zeigt aber vier getrennte Restprobleme: Dem
  bisherigen Snapshot fehlt echtes Terrain, die Legpfeile haben keine lokale
  Vorschaufunktion, die Original-Infoboxen besitzen im EFB keine
  Fenstersteuerung und Leaflet-Layer koennen beim Aktualisieren ihre sichtbare
  Reihenfolge wechseln. Tracker v331 loest das additiv im read-only Hoststand
  0.4.6. Das Terrain kommt als kleiner `mapProfile`-Untervertrag im
  Tracker-Authority-Bundle und nicht im Cloud-Payload. Legwechsel bleiben
  reine EFB-Vorschau; Fensterpositionen bleiben lokale UI-Praeferenz. Kein
  Punkt erhaelt damit Missions- oder SimConnect-Schreibrechte, und das
  installierte Community-Paket 0.4.4 braucht keinen erneuten SDK-Build.

- 2026-08-11: Der 0.4.4/v329-In-Sim-Test erreicht erstmals den vollstaendigen
  tracker-gehosteten Kartentisch. Die verbleibenden Werkzeugfehler sind keine
  SDK- oder Transportfehler: Coherent fehlt `String.trimEnd` im Rechner und
  `Array.flatMap` im E6B-Fallback. Tracker v330 ergaenzt diese Methoden in
  Parent und E6B-iframe, meldet E6B-Boot/JSON/Fallback getrennt, implementiert
  Freihandlinien sowie Undo/Clear und entprellt unveraenderte Live-, Routen-
  und Markerdaten. Weil alle Aenderungen in den vom Tracker ausgelieferten
  Assets liegen, ist dafuer kein erneuter SDK-Build des installierten
  Community-Pakets 0.4.4 erforderlich.

- 2026-08-11: Der 0.4.3-In-Sim-Log belegt erfolgreiche HTTP-Ladung aller
  Skripte, aber Parserabbrueche an Optional Chaining in `map-shell-core.js`
  und Object Spread in `map-utility-tools.js`. 0.4.4/v329 ersetzt diese sowie
  Nullish Coalescing und die weiteren Spread-Vorkommen auch im echten E6B und
  sichert das mit einem Quellen-Gate fuer alle Coherent-facing Skripte ab.
  Der fruehe Bootstrap stellt kompatible Standardmethoden wie
  `Object.entries`, `Array.includes` und `Element.replaceChildren` bereit.
  Gleichzeitig wird `ga-tracker-debug.txt` ab dem ersten v329-Logeintrag auf
  hoechstens 8 MiB aktive Daten plus zwei kleine Tail-Archive begrenzt;
  uebergrosse Altdateien werden nicht vollstaendig umbenannt, sondern sofort
  auf die letzten 512 KiB reduziert. Unmittelbar identische Logzeilen werden
  fuer 1,5 Sekunden entprellt und Einzelzeilen auf 32 KiB begrenzt.

- 2026-08-11: Der Windows-/SDK-Test von 0.4.2 zeigt im Simulator nur die
  originale Kartentisch-Huelle. Tracker v327 bleibt nach dem Klick aktiv und
  liefert `host.js` lokal mit HTTP 200; die fehlenden Hosttexte, Karte und
  Buttons belegen damit einen Abbruch vor der Hostinitialisierung, keinen
  Tracker-Absturz. 0.4.3/v328 laedt die externe Skriptfolge ohne `defer`, legt
  einen ES5-sicheren Inline-Bootstrap davor und macht Schliessen unabhaengig
  vom grossen Hostadapter. Der lokale Diagnose-POST ist auf Loopback, 8 KiB
  je Meldung und 120 Meldungen pro Minute begrenzt. Wiederholte unveraenderte
  Hangartor-Scans werden nur noch bei Aenderung oder als Fuenf-Minuten-
  Heartbeat geloggt, damit die EFB-Bootspur sichtbar bleibt.

- 2026-08-11: Der In-Sim-Test von 0.4.1 bestaetigt aktive Route, korrekt
  positioniertes Flugzeug und bedienbare Werkzeuge. Damit ist der markierte
  0.4.1-Stand ein belastbarer Fallback. Auf ausdrueckliche Freigabe wurde die
  0.4.2-Hostgrenze deshalb vom reinen Probe-Dokument zum echten Kartentisch-
  View erweitert. Der Tracker liefert Original-DOM, Original-Styles,
  `map-utility-tools.js`, Leaflet und die vollstaendigen E6B-Assets; ein neuer
  read-only Adapter bindet `flight.snapshot.v1` und `map.snapshot.v1` an.
  `map.js`/`profile.js` bleiben unveraendert und werden nicht in die Tracker-
  Runtime geladen. Ohne `efb.web-client.v1` bleibt die native 0.4.1-Karte.

- 2026-08-11: Vor der Zerlegung der grossen Kartentischdateien wurde der
  0.4.1-SDK-Input als lokaler Git-Tag `efb-v0.4.1-sdk-input` eingefroren und
  0.4.2 in `codex/efb-map-server-0.4.2` isoliert. Der laufende 0.4.1-Build wird
  nicht abgewartet, aber 0.4.2 bleibt bis zu dessen Ergebnis additiv. Eine
  kleine Tracker-Webclient-Probe muss zuerst Laden, Interaktion, Resize und
  Snapshotzugriff in Coherent nachweisen; erst danach beginnt die eigentliche
  Extraktion. Die native 0.4.1-Karte bleibt capability-gesteuerter Fallback.

- 2026-08-11: Der In-Sim-Stand 0.4.0 wird nicht freigegeben. Die EFB-Shell
  muss sich sichtbar und funktional am bestehenden Web-Kartentisch
  orientieren; fuer bereits vorhandene Werkzeuge wird keine rein dekorative
  Ersatzmaske akzeptiert. 0.4.1 verwendet fuer den E6B die originalen Front-
  und Windscheiben samt Interaktionslogik, erzwingt Embedded-Coherent per
  Fragment statt nur per Query und legt die Scheiben beim Build als lokalen
  Preload ab. Kritische EFB-Geometrie verwendet keine von SDK 1.7.2
  problematisch behandelten Kurzformen; Controls und technische Anzeigen
  bleiben bis zum Nachweis weiterer Fonts auf ASCII-sicheren Zeichen.

- 2026-08-10: EFB 0.4.0 wird als eigener Browser-Client des lokalen Trackers
  gebaut, nicht als eingebettete Vollversion der Web-App. `map.snapshot.v1`
  trennt Route, Live-Navigation, Missionsgeometrie und Planprofil von
  Narrative/Cloud. Das EFB besitzt eigene SDK-sichere Renderer und lokale
  UI-Praeferenzen; Tracker und Web teilen schrittweise reine Datenkerne. Die
  vorhandenen App-Designs werden als kompakte EFB-Themes uebernommen. Uhr,
  Rechner und E6B bleiben nicht missionskritische lokale Werkzeuge. Der
  Terrainverlauf des Hoehenbands folgt erst mit einem eigenen versionierten
  Datenprodukt.

- 2026-08-10: EFB 0.3.5 ist nach SDK-1.7.2-Build und In-Sim-Test als
  unveraendertes Alpha-Artefakt `efb-app-v0.3.5` freigegeben. Der Remote-
  Rueckdownload wurde mit 86.714 Bytes und SHA-256
  `c08566a59a22abba803370abd9d0480d80642e8a2a0175e48897d354946446b2`
  erneut validiert. `efb/channel/alpha.json` zeigt auf dieses Release; Stable
  bleibt unveraendert deaktiviert.
- 2026-08-10: Der Relay-Pfad verteilt Tracker-ACKs an mehrere verbundene
  Browser. Ab Web-Cache v1614 verarbeitet ein Browser missionsbezogene ACKs nur
  fuer selbst gesendete `commandId`. Ein Tracker-bestaetigter Handoff darf den
  lokalen Fresh-Start-Guard uebersteuern; ein abgeloester Owner stoppt seine
  Snapshot-Schreibversuche und bleibt Beobachter.
- 2026-08-10: Ein implizit angelegter `legacy-client`-Run ohne Resume-Snapshot
  darf nicht alle Geraete in einen Uebergabe-Deadlock bringen. Ab Web-Cache
  v1618 kann eine lokal identische Mission nach gesonderter Bestaetigung den
  Run uebernehmen und als ersten vollstaendigen Tracker-Snapshot setzen. Andere
  Missions-IDs und fremde versionierte Owner bleiben unveraendert gesperrt.
- 2026-08-10: Authority-Projektionen sind ein Zusatzkanal innerhalb eines
  Telemetriepakets. Fehler in diesem Zusatzkanal duerfen Position, Flugzustand
  und LIVE-Anzeige nicht mehr verwerfen; der Revisionsvergleich akzeptiert
  explizit einen noch nicht vorhandenen lokalen Authority-State.
- 2026-08-10: Das bestehende Cloud-Profil darf nach ausdruecklicher Freigabe bis
  256 KiB gross sein. Client und Worker verwenden dieselbe Grenze; die
  Sync-Frequenz und damit die Free-Kontingente nach Request-/Write-Anzahl bleiben
  unveraendert.
- 2026-08-10: Tracker v325 fuehrt vor der vollstaendigen Headless-Migration
  einen persistenten Einzel-Run als Missionswahrheit ein. Fremde Web-Apps
  beobachten diesen Run und koennen ihn nur ueber einen expliziten Handoff
  uebernehmen; die bisherige automatische Mismatch-Bereinigung entfaellt.
  Resume v2 deckt APT, POI, Survey, POI-Ketten, Training, Bush/Pickup und
  SAR-Heli sowie Cargo-/Compliance-Facetten ab. Reset, Clear, Abschluss, neue
  Mission und Direct-to besitzen getrennte Freigabegruende.
- 2026-08-10: Ab Tracker Desktop 1.6.0 aktualisiert sich auch die installierte
  Bootstrap-/Desktop-App ueber den getrennten Desktop-Kanal. Downloads werden
  per SHA-512-Metadaten geprueft, koennen automatisch vorbereitet werden und
  werden erst beim Beenden oder nach einem bestaetigten Neustart installiert.
  Aeltere Desktop-Versionen benoetigen einmalig den manuellen Wechsel auf 1.6.0.
- 2026-08-10: Der Tracker-Desktop-Manager ordnet Tracker, Homebase Assets, EFB
  und Bridge als standardmaessig geschlossene Module unter einer kompakten
  Status-/Startleiste. Updateentscheidungen sind pro Modul getrennt. Bereits
  installierte EFB-Pakete bieten neue Versionen per Dialog an oder werden bei
  aktivierter EFB-Automatik bei geschlossenem MSFS ohne Dialog aktualisiert;
  Erstinstallation, Reparatur und Deinstallation bleiben manuell.
- 2026-08-07: EFB wird als eigenes, vom Tracker verwaltetes Community-Package
  mit getrennten Alpha-/Stable-Kanaelen ausgeliefert.
- 2026-08-07: Erste Transportstufe bleibt HTTP-Loopback und vollstaendig
  read-only; EFB 0.2.0 nutzt `mission.snapshot.v1`.
- 2026-08-08: Langfristige Missionsautoritaet soll im Tracker liegen. Der
  Umbau erfolgt ueber Snapshot v2, reinen gemeinsamen Kern, Shadow-Modus und
  recipe-weise Autoritaetsuebergabe; kein direkter Umzug der Browser-Runtime.
- 2026-08-08: Bord-/Behoerdenkontrolle wird als untergeordneter Missionsworkflow
  geplant und erst nach gemeinsamer Kernextraktion schreibend ins EFB gebracht.
- 2026-08-08: Der Kartentisch mit flug- und missionsrelevanten Werkzeugen wird
  zum zentralen EFB-Produktziel. Hauptmenue und Pinnwand bleiben ausserhalb des
  EFB-Scopes. Die Umsetzung erfolgt als eigener EFB-Kartenclient auf gemeinsam
  extrahierten Modulen und versionierten Tracker-Vertraegen.
- 2026-08-08: `K0 Map Shell` wird als EFB 0.3.0 vorbereitet. OpenTopo mit Text
  und das VFR-/Aero-Overlay sind Default; weitere Onlinequellen bleiben opt-in.
  Der bestehende 0.2.0-Alpha-Kanal bleibt bis zum SDK- und In-Sim-Test aktiv.
- 2026-08-10: Der offizielle 0.3.0-SDK-Build war formal korrekt, zeigte In-Sim
  aber nur Header und Trackerstatus vor schwarzem Inhalt. 0.3.0 wird verworfen.
  0.3.1 trennt Karten-/Statuscontainer namentlich von Hoststyles und startet
  Leaflet garantiert nach `onAfterRender`; Initialisierungsfehler werden im UI
  und im EFB-Debugger sichtbar.
- 2026-08-10: 0.3.1 zeigt dasselbe schwarze Inhaltsfeld auch auf einem System
  mit funktionierender 3D-Ausgabe. Der View-Switch reagiert und ein beendeter
  Tracker aendert den Status weiterhin; die App ist daher nicht eingefroren.
  0.3.2 ersetzt `inset` in den Vollflaechen durch explizite Breite, Hoehe,
  `top` und `left` und prueft die DOM-Groesse vor der Leaflet-Initialisierung.
- 2026-08-10: 0.3.2 macht OpenTopo, VFR-/Aero-Overlay, Flugzeugmarker und Zoom
  im Simulator sichtbar und funktionsfaehig. Die schwebenden Layer-/Follow-
  Buttons reagieren noch nicht. 0.3.3 verschiebt die Karten-UI deshalb aus der
  Leaflet-Flaeche in eine eigene durchlaessige Pointer-Overlay-Ebene, deren
  Buttons Eingaben explizit annehmen.
- 2026-08-10: Auch mit der getrennten Pointer-Overlay-Ebene von 0.3.3 reagieren
  alle app-eigenen Buttons nicht, waehrend Leaflet-Zoom Eingaben verarbeitet.
  Die exakte SDK-Abhaengigkeit `@microsoft/msfs-sdk` 2.1.1 setzt unbekannte
  JSX-Props wie `onClick` lediglich als HTML-Attribute; sie registriert daraus
  keinen Listener. 0.3.4 entfernt diese JSX-Props und bindet die nativen Buttons
  nach `onAfterRender` ueber ihre DOM-`onclick`-Eigenschaft. Dieses Verfahren
  entspricht der internen Ereignisbindung des offiziellen EFB-`Button`.
- 2026-08-10: Der 0.3.4-In-Sim-Test bestaetigt alle app-eigenen Buttons als
  funktionsfaehig. 0.3.5 gleicht Aero-Basiskarten-Deckkraft und Flugzeugmarker
  an den Web-Kartentisch an. Wiederholt beobachtete `available:false`-Luecken
  zwischen gueltigen `mission.snapshot.v1`-Antworten werden nur in der EFB-
  Darstellung entprellt: bestaetigte Wahrheit bleibt maximal 12 Sekunden
  sichtbar, waehrend neue und terminale Snapshots sofort gewinnen. Diese
  Schutzschicht setzt selbst keine Missionsphase und verschiebt keine
  Missionsautoritaet.
- 2026-09-05: Der Tracker-hosted Kartentisch trennt den Missionsabruf vom
  schwereren Status-/Karten-Poll. Mission, Banner und Cargo werden im aktiven
  Fenster alle 300 bis 550 ms aktualisiert und warten nicht mehr auf Karten-
  oder Checklistenantworten. Der EFB-Verlade-Manager besitzt einen eigenen
  begrenzten Scrollbereich mit dauerhaft erreichbarem Kopf; das bestehende
  Menue `Audio auf diesem Geraet abspielen` ist im EFB wieder sichtbar und kann
  den erforderlichen Wiedergabe-/Audio-Unlock per Benutzeraktion setzen.
- 2026-09-06: Der EFB-Verlade-Manager bildet Kopf und Inhalt als echte
  begrenzte Flex-Spalte ab; Touch-Scroll und untere Signatur-/Abschlussbuttons
  bleiben erreichbar. Der gemeinsame APT-UI-Kern unterdrueckt im Reiseflug
  Banner explizit, zeigt `Deboarding laeuft` bereits waehrend der physischen
  PAX-Sequenz und bleibt bei Signatur-/Cargo-Aktionen revisionsgebunden. Voice
  wird bei einer Benutzeraktion fuer Coherent entsperrt. Pinnwand-Restore und
  bestaetigter Mission Reset publizieren unmittelbar einen neuen geplanten
  Trackerstand, damit App und EFB denselben Neustart anbieten.
- 2026-09-07: App und EFB wiederholen einen seiteneffektfreien Run-Konflikt
  desselben Missionsstarts genau einmal mit der vom Tracker bestaetigten
  aktuellen Run-ID. Ein frisch geladener Cloud-Auftrag erscheint im leeren
  Tracker-Zustand nach hoechstens rund 2,5 Sekunden. Zentrale Voice-Gates
  unterscheiden jetzt eine lediglich audiofaehige Sitzung von einer wirklich
  beanspruchten Playback-Lease; ohne Claim bleiben Boarding, Signatur und
  Abschluss nicht mehr bis zum langen Audio-Timeout blockiert.
- 2026-09-07: Jeder autoritative Execution-Checkpoint wird unmittelbar an alle
  Relay-Clients verteilt; der schnellere EFB-Poll ist damit nicht mehr noetig,
  um Signatur-, Payload- oder Deboarding-Fortschritt zuerst zu sehen. Nach der
  Entladebestaetigung wartet allein der Tracker auf Farewell-, Payload- und
  Szenen-ACKs und schliesst den Run anschliessend, statt dass ein Client zu
  frueh `request_close` sendet. Ein geschlossener Run derselben Mission darf
  durch Capability-Late-Bind nicht erneut auferstehen. Verladeaktionen bleiben
  in beiden Oberflaechen auf die passenden Bodenphasen begrenzt.
- 2026-09-07: Tracker v386 serialisiert sichtbare Cargo-/Signaturaktionen auch
  in der Origin-App: Waehrend ein Intent laeuft, sind alle weiteren Aktionen
  mit einem gemeinsamen `Tracker verarbeitet ...`-Stand gesperrt und koennen
  nicht mehr versehentlich mit dem Promise einer anderen Aktion quittiert
  werden. Ankunftssignatur und Bestaetigung werden erst nach abgeschlossenen
  Deboarding- und Payload-Effekten freigegeben. Ein terminal geschlossener Run
  wird bei einem Relay-Reconnect nicht erneut akquiriert. App- und EFB-Assets
  tragen getrennte Cache-Revisionsmarker; Stable und der Alpha-Legacy-Pfad
  bleiben unveraendert.
- 2026-09-08: Lokale Korrekturen nach dem v386-APT-Test (noch kein Release):
  - Tracker-Apps sind Beobachter desselben Runs. Browser-Owner und abweichende
    lokale/Cloud-Missionskopien erzwingen im Tracker-Modus keine Uebernahme;
    ein weiteres Geraet restauriert den Trackerstand automatisch. Die bisherigen
    Konflikt- und Owner-Regeln bei Web-Authority bleiben erhalten.
  - App und EFB reihen verschiedene Manifest-Intents mit der jeweils aktuellen
    Revision ein; doppelte Klicks auf dieselbe ausstehende Aktion werden vereint.
    Payload-Pruefung und Sim-ACK bleiben zentral. HTTP-Intent-ACKs warten wie
    Relay-ACKs nur auf den Commit; Voice blockiert den Effect-Runner nicht mehr.
  - Eintritt in Boarding oeffnet den Verlade-Manager auf beiden Interfaces.
    Signaturanimationen repainten nach ihrem Timer auch ohne neuen Snapshot.
    Ein explizit leeres Banner des APT-UI-Kerns bleibt im Flug leer.
  - Auf ausdruecklichen Wunsch bleibt das Verladefenster optisch und in der
    Bedienung am Standalone-Vorbild. Der EFB rendert dieselbe Panelhierarchie
    und nutzt deren unveraenderte styles.css-Regeln fuer Groesse, Abstaende
    und Scrollen. Der zuvor zusaetzliche Flex-/Scroll-Body entfaellt. Normale
    Hinweise erscheinen ohne Tracker-Warnstil, Bestaetigungen ohne zusaetzliche
    Erfolgszeile. Vergleich von Standalone-Renderer und EFB mit identischen
    Daten: Texte und Elementgeometrie gleich; Abschlussbuttons auch bei
    24 Positionen per Scrollen erreichbar (1024x768, 800x480 und 390x660).
  - Zentral erzeugtes Audio spielt ueber WebAudio (HTMLAudio als Fallback).
    Fehlende gespeicherte Lautstaerke bedeutet 100 Prozent, nicht stumm.
    Fehlgeschlagene Playback-Leases werden nicht endlos erneut beansprucht;
    ein haengender Decoder gibt nach 8 Sekunden frei. Laufende Clips verwenden
    ihre echte Dauer. Der beim Touchdown vorbereitete Farewell-Job wird wiederverwendet.
  - Die PAX-Zeile am Ziel wartet wie in Standalone auf Pflichtfracht und
    Unterschrift und startet danach denselben confirm_unload-Ablauf mit
    Farewell und Deboarding wie der Hauptbutton. Ein verfruehtes separates
    Deboarding ueber diese Zeile entfaellt. Bereits bestaetigte manuelle
    Sequenzen bleiben beim Abschluss als abgeschlossen markiert. Die
    Standalone-Funktionen und Manifest-Erfolgskriterien bleiben unveraendert.
  - Standard-APT mit Passagier: zentraler 4-NM-Anflugtrigger, einmal pro Run,
    mit 2 Sekunden Vorlauf, privatem App-Kontext und Live-Telemetrie. Der
    Prompt ist gegen die unveraenderte `_atTargetPrompt`-Funktion verglichen.
    `voice.approach` ist ein additiver, persistierter Effekt ohne Missionsgate;
    App/EFB zeigen die neueste Ansage. Die alte Standalone-Triggerkette bleibt.
  - Pruefung: Tracker-/Core-Suite, zehn App-/Differential-Selftests und lokaler
    Windows-pkg-Build. Ein aelterer Cargo-UI-Test erwartete faelschlich noch
    `request_close` als Client-Folgebefehl; das ist seit v386 Tracker-Aufgabe.
    MSFS-Coherent, tatsaechlicher Audioausgang und paralleles Smartphone muessen
    mit einem neuen APT-Testlauf auf dem naechsten Alpha-Build bestaetigt werden.

### 08.09.2026 — weitere Standard-A–B-Paritaet

Anflug-Guards an den unveraenderten Standard-APT-Trigger angeglichen
(keine extra Enroute-/Airborne-/Manifest-Loaded-Bedingung, weiterhin
Missionsende- und Duplikatschutz). Cargo-Equipment nutzt den originalen
normalisierten Flugzeugslot im Objektschluessel. EFB-Signaturanimation und
Freigabe verwenden die zentrale Signaturzeit auch bei Remote-Aktionen;
der zentrale UI-Core liefert beide Timerzustaende nach denselben Regeln.
Neue Differentialnachweise und verbleibende Luecken stehen in
`Tracker Standalone Parity Audit 2026-09-08.md`. Kein Standalone-Missionspfad
geaendert; volle A–B-Ablaufparitaet bleibt noch offen.

### 08.09.2026 — manuelle PAX und weitere Standard-A–B-Effekte

Tracker fuehrt jetzt manuelles Ein-/Aussteigen mit originalen Sim-Rezepten,
Tuertimern und 70-s-Rollback aus. App/EFB projizieren denselben laufenden
Vorgang. Cargo-Objekte nutzen pro Objekt eine 180-ms-Sollzustandsqueue und
persistierte Revisionen; originale Cargo-/PAX-Sounds laufen als Cue-only Jobs
ueber die zentrale Audiovergabe. Komfort-, Wrong-Start-, Off-Destination-,
Landing-Roll- und Pflichtfracht-Ansagen verwenden generierte Kopien der
unveraenderten Standalone-Funktionen samt originalen Timern und Guards.
Der Eventadapter behaelt die Anflug-/Flugansage-Payloads jetzt vollstaendig.
336 Tracker-/Core-Tests und 18 Fenstervergleiche sind gruen; weitere
Differentialtests pruefen die echten Standalone-Funktionen. Restgrenzen und
der noch abzugleichende 4,5-NM-Low-Speed-Anflugfallback stehen im Paritaetsaudit.
Reale MSFS-Animationen und Audioausgabe sind weiterhin im Sim zu bestaetigen.

### 08.09.2026 — Low-Speed-Anflugfallback

Der zentrale Standard-A–B-Lauf uebernimmt auch den Standalone-Fallback bis
4,5 NM beim ersten langsamen Landekandidaten nach einer Flugphase. Unter
18 kt und unter 140 ft AGL, aktiver Recorder, gemeinsamer Anflugeffekt mit
Ende-/Duplikat-Guards und bestehender 2-s-Verzoegerung. Pausen/Menu verbrauchen
den Kandidaten nicht. 12 Ereignisspuren gegen den echten Standalone-Zweig
decken Grenzwerte, erneute Kandidaten und einmalige Ansage ab. Standalone
bleibt unveraendert; keine zusaetzliche Client-Triggerlogik.


### 08.09.2026 — weitere Ablaufkorrekturen und Karten-UI-Paritaet

Audiovergabe auch zwischen verschiedenen Jobs geraeteuebergreifend exklusiv;
Anflug-/Landing-Roll-Jobs werden bei Missionsende waehrend Generierung oder
vor Playback abgebrochen. Komfort sperrt schon beim Anfordern des Anflugs.
Boarding bekommt Live-Position direkt aus dem Simulator; Off-Destination
prueft Boden-Ticks und den Original-Recorder-Lebenszyklus samt Cooldown.
Keine Veraenderung der Standalone-Ausfuehrungsfunktionen.

EFB-Banner verwendet originale Breite und Texte. Die drei Telemetriefenster
verwenden originale Abstaende/Hintergruende, Schriftstandard 100 Prozent und
Ausblenden ueber das Anzeigemenue. Steigrate, GS-Nachkommastelle, MSL-Farben,
AKTUELL-Ortsreferenz und NEXT-LEG-Frequenz/Gradzeichen angeglichen. Bestehende
explizite Schriftgroessen bleiben erhalten; Standard stellt CSS-Regeln wieder
her. 378 Node-Tests und 15 Browservergleiche dieser Kartenkomponenten gruen.
Vollstaendige MSFS-/Coherent-/Mehrgeraete-Pruefung weiterhin im Simulator.


### 08.09.2026 — Alpha-Rollout v387

Release v387 veroeffentlicht (Commit 9d7726a5a), EFB-Assetrevision 38701.
Alpha-Kanal auf die verifizierte EXE mit 50.479.960 Bytes und SHA-256
`f30b589087b0cc006b3405fd707741d1e1002e82398ba7b3027f4a45687926d2`
umgestellt. Origin-App-Cache v1712. Stable-Runtime v356 und EFB-Community-
Package bleiben unveraendert; EFB-Host-UI kommt aus dem neuen Tracker.
378 Tests einschliesslich aktualisierter Versionspruefungen sowie die zuvor
bestandenen UI-/App-Differentialvergleiche bilden den Release-Nachweis.

### Lokale Folgekorrekturen nach dem v387-Feldtest (08.09.2026)

Noch nicht veroeffentlicht. Die drei Feldlogs zeigen erfolgreiche Manifest-
Intents und Payload-Syncs, aber weiterhin `boarding`, keinen `start_mission`-
Intent und fehlgeschlagene EFB-Playback-Leases nach jeweils etwa 75 Sekunden.
Ankunftsszene und Flugfortschritt sind damit in diesem Lauf nicht unabhaengig
von der Startblockade bewertbar.

- `close_cargo_window` verteilt eine revisionsgebundene, rein praesentative
  Schliessaktion. Alle Beobachter schliessen erst nach dem Tracker-Snapshot;
  spaeter beitretende Geraete oeffnen ein bereits geschlossenes Boardingfenster
  nicht erneut. Standalone schliesst weiterhin lokal.
- Der EFB setzt Schriftgroessen vor einer Neuberechnung auf die originalen
  CSS-Werte zurueck und skaliert neuen Cargo-Inhalt synchron vor dem Zeichnen.
  Der Schriftgroessenhinweis verursacht keine dauernde MutationObserver-Schleife.
- Tracker-Beobachter nehmen nicht am Legacy-Authority-Late-Bind teil.
- Das Tracker-Ereignisjournal bildet bei seinem Groessen-/Ereignislimit einen
  vollstaendigen Zustandscheckpoint. Der Feld-Belastungstest scheitert mit dem
  bisherigen Manager nach 37 Ereignissen an `resume_bundle_too_large`; mit der
  Korrektur laufen 190 Ereignisse, Payload-Bestaetigung und Replay durch.
  Ausstehende Effekte werden nicht mehr durch die 48-Effekte-Historie verdraengt.
- `voice.relay.v1` bietet entfernten Tracker-Interfaces Next/Claim/Release und
  begrenzte Audio-/Cue-Chunks ueber die bestehende PIN-gepruefte Relay-Verbindung.
  Es ist kein HTTP-Proxy und erzeugt keine neuen Voice-Jobs. Der Web-Client
  dekodiert dieselben zentral erzeugten Bytes mit Web Audio. Ein stockender
  HTMLAudio-Player gibt seine Lease retrybar frei; derselbe fehlgeschlagene
  Client bekommt den Job nicht erneut, ein anderes Geraet kann uebernehmen.
  Legacy-Voice-Erzeugung und Standalone-Missionsregeln bleiben unveraendert.

Validierung: 385 Node-Tests, Interface-/Handoff-/Update-Sync-/Flight-Recorder-
Differentialpruefungen, 18 Cargo- und 15 Karten-UI-Vergleiche bestanden.
Cargo-Vergleiche umfassen wiederholte Repaints bei 110 % Schriftgroesse und
Scroll-Erreichbarkeit. Windows-Test-EXE erfolgreich gebaut; ein erneuter
MSFS-Test mit hoerbarer Voice, Missionsstart, Flugfortschritt und Ankunftsszene
bleibt fuer die tatsaechliche End-to-End-Bestaetigung erforderlich.

### 08.09.2026 — Zentrale Audioausgabe: Entscheidung und erster Implementierungsblock

Freigegebenes Ziel: PC/Tracker ist Standardausgabe; alternativ wird genau eine
persistente App-Geraete-ID gewaehlt. App und EFB bedienen die gemeinsamen
Stimmen-, Lautstaerke- und Kategorieeinstellungen. Die Geraetewahl liegt in
einem eigenen authentifizierten Cloud-Datensatz und ist kein Missionsimport.
Lokales TTS wird vorerst nicht umgesetzt; spaeterer Provider-Anschluss bleibt
ein eigener Ausbaupunkt.

Kein separat zu installierendes Soundpaket: GitHub bleibt Quelle der statischen
Clips. Fuer den PC gibt es einen versionsbezogenen, atomaren Dateicache mit
Download-Deduplizierung, Timeout, Typ-/Groessen- und Pfadpruefung. Bereits
vorhandene gebuendelte Mission-Cues bleiben fuer die bisherige Wiedergabe nutzbar.
Entfernte Apps beziehen bekannte statische Mission-Cues jetzt direkt von GitHub
mit Browser-Cache; nur generiertes Audio muss durch den Tracker-Relay.

Implementiert und lokal integriert: Audio-Konfigurationskern mit PC-Default,
revisionsgebundenen Updates und lokaler Persistenz pro Pilot; eigener
PIN-geschuetzter Worker-Endpunkt `/api/audio-settings/<pilot>`; lokale
`/api/v1/audio/settings`- und `/api/v1/audio/assets/...`-Schnittstellen sowie
Settings-Aktionen im bestehenden PIN-geprueften Voice-Relay. Tracker-Status
enthaelt die Audio-Konfiguration. Cloud-Ausfaelle werden mit Backoff erneut
versucht. Stable/Standalone initialisieren den neuen Audio-Kern nicht.

Noch NICHT fertig oder als Gesamtfunktion aktiviert: Menueanschluss App/EFB
und Desktop, persistente Browser-Geraete-ID, exklusive Durchsetzung der neuen
Auswahl im Player, PC-Wiedergabe inklusive Hardware-Ausgangswahl, Uebernahme
aller Warn-/Ansage-Trigger und ereignisgesteuerte/gezielt adressierte Relay-
Benachrichtigung. Der Konfigurationskern allein veraendert die bisherigen
Playback-Leases nicht. Deshalb darf dieser Zwischenstand nicht als fertige
PC-Audioumstellung veroeffentlicht werden. Kein neuer Rollout erfolgt.

Validierung dieses Zwischenstands: 392 Missions-/Tracker-/EFB-/Worker-Tests
bestanden, anschliessend zusaetzlicher Test fuer zusammengefasste Cloud-Updates
bestanden. Der Remote-Playback-Test prueft, dass statische Cues GitHub nutzen
und keine Cue-Chunks durch den Relay schicken. Windows-Paketierung als reine
Test-EXE geprueft; keine Aenderung an Release-/Cache-Versionsnummern.

### 08.09.2026 — PC-Player und Geraeteumschaltung fuer Missionsaudio

Der folgende Block schliesst PC-Player, Ausgabe-Menues und exklusive
Geraeteumschaltung fuer die bereits zentralisierten Missionsansagen und
Pax-/Cargo-Cues an. Er ist lokal implementiert, noch nicht ausgerollt.

- Die neue Tracker-Desktop-App meldet ihren Player ueber
  `VFR_MULTITOOL_DESKTOP_AUDIO_PLAYER=1`. Nur Alpha plus APT-Opt-in plus neuer
  Desktop-Player aktivieren `audio.output.v1`. Aeltere Desktop-Versionen und
  die direkt gestartete Konsolen-Runtime behalten den bisherigen Playback-
  Pfad. Ein Runtime-Update allein schaltet deshalb keine stumme PC-Ausgabe ein.
- Ein gemeinsamer Web-Audio-Player laeuft im Desktop sowie in App/EFB.
  Er nutzt die vorhandenen zentralen Jobs und erzeugt beim Geraetewechsel
  keine neue Synthese. PC-Playback ist an das private Desktop-Token gebunden.
- Fuenf Sekunden lange Playback-Leases werden waehrend der Wiedergabe
  erneuert. Der Player stoppt lokal vor dem Lease-Ablauf; zusaetzlich wird
  der Web-Audio-Source-Stop vorausgeplant, damit ein gedrosselter Browser-
  Timer keine gleichzeitige Wiedergabe auf zwei Geraeten erlaubt.
  Beim Wechsel meldet das alte Geraet Cue/Voice-Stufe und Sekundenposition
  zurueck. Erst danach oder nach Lease-Ablauf darf das neue Geraet fortsetzen.
- App/EFB besitzen eine persistente Geraete-ID; einzelne Tabs behalten
  getrennte Session-/Lease-IDs. Die Relay-Join-ID wird bereits vor dem
  Laden des Cockpit-Clients festgelegt. Audio-ACKs und generierte Bytes
  gehen im Cloudflare-Relay nur an den anfragenden Client.
- Tracker-Statusnachrichten informieren ueber neue Jobs und Einstellungen.
  Entfernte Interfaces fragen im Leerlauf nicht fortlaufend nach Audio.
  Kurze Renew-Nachrichten entstehen nur waehrend einer Wiedergabe.
  Der Text einer auf dem PC laufenden Ansage bleibt auch in den Interfaces
  sichtbar. Statische Remote-Cues verwenden weiterhin GitHub/Browser-Cache;
  der PC nutzt fuer vorhandene Mission-Cues die bereits gebuendelten Dateien.
- Menues bieten PC/Diese App und zeigen ein anderes gewaehltes Geraet an.
  Master, Lautstaerke, Pax-Stimme und Effekte verwenden im Tracker-Lauf den
  gemeinsamen Zustand. Ein im alten App-Rezept gespeichertes Audio-aus darf
  die neue PC-Ausgabe nicht mehr unterdruecken. Die Original-Rezepte und der
  Standalone-Ausfuehrungspfad werden dabei nicht veraendert.
- Der Desktop speichert den physischen Audioausgang lokal, getrennt von
  Pilot/PIN und Cloud-Ausgabewahl. Das Fenster spielt auch minimiert weiter.
  Ausgangswahl verwendet `AudioContext.setSinkId()` fuer verfuegbare und
  erlaubte Ausgaenge; fehlt ein gespeichertes Geraet, gilt Windows-Standard.
  Es wird kein Mikrofonstream angefordert. Verfuegbarkeit und vollstaendige
  Geraeteliste muessen zusaetzlich auf dem Ziel-Windows-System geprueft werden.

Abgrenzung: Allgemeine AWM-/TAWS-, Luftraum- und Wegpunkt-Warnungen inklusive
Warnstimmenwahl sind mit diesem Block noch nicht in den Tracker migriert.
Ihre bisherigen App-Trigger und die zugehoerigen Einstellungen bleiben
bestehen. Dieser Stand ist deshalb keine abgeschlossene Migration ALLER
Audioquellen. Lokales TTS bleibt weiterhin nur als spaeterer Ausbau vorgemerkt.

Validierung: automatisierte PC/App-Wechsel- und Verbindungsabbruchtests,
Mehrgeraete-Menuevergleich mit Original-App-Markup, Persistenz nach Reload,
Lautstaerke-/Pax-Synchronisation und gezielte Relay-Zustellung. Screenshot-
Testserver liefert HTML ausdruecklich als UTF-8; Tests pruefen CharacterSet
und die urspruenglichen Terrain-/Pilot-Symbole. Windows-Runtime-Testbuild und
Desktop-Windows-Verzeichnisbuild sowie Inhalt des ASAR-Pakets geprueft.
Hoerbare Wiedergabe und Ausgangswahl unter realem Windows/MSFS bleiben der
anschliessende Feldtest; keine Release-/Kanaldatei wurde umgestellt.

### 08.09.2026 — Simulator-Teststand ohne MSFS

`ga-tracker-client/teststand/start.js` ist ein separater Entwicklungsstart:
Er startet den aktuellen Tracker mit einem Ersatz fuer `node-simconnect.open()`.
Die normale EXE und Standalone werden dadurch nicht veraendert. Der Adapter
liefert binaere SimConnect-Daten fuer Flug und Standard-Payloadstationen,
uebernimmt Payload-Schreibbefehle und bildet Objekt-IDs, Spawn/Remove-Events,
Initialpositionen sowie bewegte Waypoint-Listen ab. Die Missions-ACKs kommen
weiterhin aus den echten Tracker-Handlern, nicht aus einer zweiten Mission-
State-Machine im Teststand.

Die lokale Bedienseite bietet A/B-Koordinaten, Platzhoehen, Flugabschnitte,
Pause und gezielt ausbleibende Simulatorantworten. App/EFB bleiben die
Interfaces fuer Boarding, Manifest, Signaturen und Abschluss. Testdaten werden
isoliert gespeichert; bestehende Konfigurationen werden nicht migriert.
Der manuelle Start verwendet normale Cloud-Anmeldung mit separater Test-ID.
`--demo` zeigt nur den Simulator, ohne Tracker-Missionslauf oder Cloud.

Validiert: fuenf Simulator-/HTTP-Tests, echte Tracker-Telemetrie und Payload-
Dekodierung, Spawn-/Clear-ACKs aus den realen Szenenhandlern sowie ein Offline-
A–B-Cargolauf bis `lastExecution.phase=closed`, `payload.status=ok` und
freigegebener Authority. Dabei wurden Laden, Departure-Signatur, Load-Confirm,
Missionsstart, Airborne, Touchdown, Stillstand, Entladen, Arrival-Signatur und
Unload-Confirm geprueft. Das synthetische Fixture enthaelt ein Boarding-Objekt,
aber keinen vollstaendigen Pax-/Deboarding-/Voice-Feldauftrag. Es belegt keinen
hoerbaren Audiolauf. Desktop-/Mobil-Browsertest inklusive UTF-8 bestanden.

Bedienung, Grenzen und Befehle: `ga-tracker-client/teststand/README.md`.
Keine Veroeffentlichung oder Versionsaenderung mit diesem Testwerkzeug.

### 08.09.2026 — Rollout v388 und Windows-Teststand

Origin-Release-Commit `1275d73d3`, Runtime-Release `v388`, EFB-Assetrevision
38801. Alpha verwendet die heruntergeladene und gegen den Build verifizierte
Runtime mit 50.549.794 Bytes und SHA-256
`47c695e64588d261190ac0333eeb04b19207870e520bfaf4d286dd2551a2c875`.
454 Regressionstests, Audio-Menue-/Geraetewechseltest und acht isolierte
Worker-Tests bestanden. Der App-Cache wird mit dem Kanal-Push v1714.

Desktop `tracker-desktop-v1.6.6` mit Installer, Blockmap und latest.yml
veroeffentlicht. Installer-Download und ASAR-Inhalt verifiziert. Der Origin-
Downloadlink zeigt auf diesen Installer. Der globale Desktop-Autoupdatezeiger
bleibt bis zum Windows-Installations-/Start-/Update-Nachweis unveraendert;
Alpha-Tester installieren 1.6.6 manuell fuer die neue PC-Audioausgabe.
Stable-Runtime und EFB-Community-Paket bleiben unveraendert.

Cloudflare `ga-proxy` Version `025e87db-eebd-47ec-9f0a-82653392036a` und
`ga-relay` Version `dcd1e6e5-7be4-48f3-8b30-7593801516b7` sind ausgerollt.
Der neue Settings-Endpunkt fordert Pilot/PIN; der Relay meldet ready.
Nicht zugehoerige lokale Admin-Aenderungen wurden nicht mit ausgerollt.

`GA-Mission-Teststand-v388.exe` und Desktop-Installer liegen mit Startanleitung
und Hashliste in OneDrive/GA Dispatcher Test Tools/Mission-Teststand-v388.
Die portable Teststand-EXE enthaelt Node und oeffnet per Windows-Doppelklick
die Bedienseite. Ihre Ablage ist separat unter LocalAppData/Teststand-v388.
Binaerformat und Kopierhash sind geprueft; der tatsaechliche Windows-Start und
hoerbare PC-Ausgabe bleiben der anschliessende Feldtest.

### 08.09.2026 — App-Verladefenster bleibt nach Schliessen zu

App-Hotfix nach v388: Das X blendet das Verladefenster sofort lokal aus,
auch ohne Tracker. Der bestehende `close_cargo_window`-Intent synchronisiert
nur noch best effort die Darstellung; er ist keine Voraussetzung fuer das
Verlassen des Dialogs. Fachliche Missionsaktionen bleiben ACK-gebunden.
Nachlaufende Renderer duerfen ein geschlossenes Tracker-Fenster nicht erneut
einblenden. Das automatische Boarding-Oeffnen wird pro Run in der lokalen
UI-Sitzung gemerkt, unabhaengig von leeren/wechselnden Tracker-Snapshots.
Bewusstes Oeffnen bleibt moeglich. Standalone-Rendering bleibt unveraendert.

Regressionen fuer Offline-Schliessen, leere/wechselnde Runs, spaete Repaints,
explizites Oeffnen und unveraenderten Standalone-Pfad bestanden. Dies ist ein
Web-App-Hotfix (Cache v1715); Runtime v388 und Teststand-EXE bleiben gleich.


### Smartphone-Feldtest 08.09.2026: Signatur, Audio und Reconnect (lokaler Fix)

Analyse des Laufs `run-mtssou0v-62fff730de2596`: Boarding/Tuer um 16:59:41
abgeschlossen, 187 lbs um 16:59:45 bestaetigt, Signatur um 17:00:17 und
finaler Payload-Abgleich um 17:00:25 erfolgreich. Boarding-Voice war seit
17:00:00 generiert, aber erst ihr Playback-Timeout um 17:02:56 gab den
Uebergang nach `boarded` frei. Der Log beweist den Playback-Stillstand, nicht
welcher iOS-Schritt (Download/Decode/AudioContext) hing.

Gezielte Korrekturen, ohne neue Missions-State-Machine oder geaenderte Gates:
- Eine explizit beendete lokale Signaturanimation hat Vorrang vor der
  Tracker-Uhr. Spaete Intent-ACKs starten dieselbe Animation nicht erneut.
- Tracker-Verladefenster lesen die zentrale Payload-Projektion; blosses
  Zeichnen startet keine weiteren Legacy-Sim-Abfragen pro Endgeraet.
- Reconnect-Cleanup wartet auf den Authority-Handshake; abgewiesene
  Legacy-Clear-ACKs setzen keine projizierten Boarding-Flags zurueck.
- Audio-Vorbereitung (Laden, Decode, Context-Resume) hat begrenzte Wartezeit.
  Laufende AudioContexts werden nicht erneut resumed. Ausbleibendes onended
  ist ebenfalls begrenzt. Ein fehlerhafter Cue unterdrueckt keine nachfolgende
  Sprache; terminale Player-Fehler geben die Reservierung frei und werden
  als VOICE_PLAYBACK_FAILED mit Grund protokolliert.
- Remote-Audiodaten werden mit maximal vier parallelen 24-KiB-Anfragen
  geladen, weiterhin mit Groessen-/Offsetpruefung und Abbruch bei Timeout.
  Die uebertragene Nutzdatenmenge bleibt gleich.
- Audio-Select und Status passen in den mobilen Frame (box-sizing,
  min-width und Textumbruch).

Validierung: deterministische Queue-/Audio-Fehler- und Uhrversatztests,
702764-Byte-Remote-Download mit exaktem Bytevergleich, echte Web-Audio-Cue-
und Voice-Wiedergabe im lokalen Chromium, mobile Menubreite und bestehende
Standalone-/EFB-Characterization. Reales iPhone/Safari und MSFS sind hier
nicht als bestanden behauptet. Dieser Eintrag ist kein Release-Nachweis.


### Rollout 08.09.2026: Tracker v389 / Desktop 1.6.7

Der Smartphone-Fix ist unter Commit `da9f205d6` versioniert, Runtime-Tag
`v389`, EFB-Assetrevision `38901`. Alpha-Runtime: 50552372 Bytes,
SHA-256 `53846b9f21b5eee6604bdff4a565594f0acbb1a892794a11a7867b6320b80fe2`.
Desktop-Tag `tracker-desktop-v1.6.7`: Installer 100270046 Bytes,
SHA-256 `f81795169f81052a5b7c7f044f2aa5e6dbd6342f4e956f15250f4c6f012b293c`.
Installer, Blockmap und latest.yml bilden ein gemeinsames Release.

163 Release-Tests bestanden. Desktop-Build verwendet `signExecutable=false`
statt `signAndEditExecutable=false`: Icon und Version werden eingebettet;
PE-Ressourcen fuer 1.6.7 und sieben Icons wurden nach dem Build gelesen.
Der Offline-Audiotest simuliert jetzt eine vollstaendig unterbrochene
Verbindung (auch next/claim/release), statt nur renew zu unterbrechen.

Origin-Downloadbutton zeigt auf den manuellen Alpha-Installer 1.6.7;
App-Cache v1717. Runtime-Stable und globaler Desktop-Autoupdate-Zeiger bleiben
unveraendert. Ein echter Windows-Installations-/Start-/Update-Test sowie der
iPhone-/MSFS-Feldtest stehen weiterhin aus. Kein Cloudflare-Deployment noetig.

### Lokaler Fix 08.09.2026: Preflight-Handoff und Smartphone-Audio-Lebenszyklus

Der Feldtest 17:54–17:59 lief nach gescheiterter Uebergabe mit Web-Authority:
Ein ereignisloses Planned-Journal hielt einen alten Payload-Outcome fest und
scheiterte an `legacy:payload`. Vor dem ersten Runtime-Event wird dieser Seed
bei geaendertem Payload aus dem aktuellen Preflight-Snapshot neu aufgebaut.
Journale mit Runtime-Ereignissen behalten ihre Driftpruefung. Der Start merkt
sich die angeforderte Tracker-Ausfuehrung pro Mission ueber eine temporaere
Capability-Luecke; ein expliziter neuer Handshake ohne Opt-in hebt dies auf.

Der App-Audioclient entsperrt den ausgewaehlten Ausgabeplayer synchron im
Touch-/Click-Handler auch vor der Authority-Uebergabe. Nach pagehide/pageshow
wird der beendete Player neu erstellt, mit genau einem Polling-Zyklus.
Verspaetete HTTP-Antworten aus dem vorherigen Lebenszyklus werden verworfen.
Standalone-Missionsregeln und der alte Passenger-Voice-Player bleiben unveraendert.

Nachweise: 8 Journal-, 11 Authority-Handoff- und 2 Audio-Client-Tests bestanden;
Interface-Regressionssuite und Chromium-Audio-UI-Selbsttest bestanden.
Der neue Handoff-Test geht vom geaenderten Payload bis zum akzeptierten
Tracker-Prepare. Ein realer Safari-/PWA-Hoertest steht aus; das beobachtete
fehlende onended im alten App-Player ist dadurch nicht als reproduziert oder
abschliessend behoben nachgewiesen. Diese Aenderungen sind noch kein Rollout.

### Release-Kandidat 08.09.2026: v390 / Smartphone-Audio-Menue

Runtime v390, EFB-Webassetrevision 39001, App-Cache v1719 enthalten den
Preflight-Handoff-Fix und die Smartphone-Audio-Lebenszykluskorrektur.
Der Audio-Menue-Test verwendet jetzt die echten App-Styles und prueft den
gesamten Rahmen: der Test reproduzierte Overflow durch 100%-Labels mit
Padding, intrinsisch breite Selects sowie eine 100%-Master-Checkbox.
Gezielte Menu-CSS korrigiert Box-Sizing, Select-Minimalbreite, Textumbruch
und Checkbox-Groessen, ohne horizontales Abschneiden von Inhalten.
38 Core-/Authority-/Audio-/EFB-Tests, die Interface-Regressionssuite sowie
der Chromium-Audio-UI-Test bestanden. Safari-Hoertest bleibt Feldtest.
Desktop 1.6.7 und Stable bleiben unveraendert; kein Worker-Deployment.

Rollout: Code-Commit `7262735f4`, Tag `v390`; EXE-Upload auf GitHub
verifiziert, 50553671 Bytes, SHA-256
`ba7bc55aed739941ba21db5e440ff6c42b091efa54664b81f02bd3680d5903aa`.
Alpha-Zeiger folgt diesem Asset; finaler App-Cache v1720.

### Feldtest v390 / lokale Nacharbeit: unmittelbare Cargo-Rueckmeldung

Feldtest 18:46–18:52 bestaetigt Tracker-Ausfuehrung und hoerbare Voice am
Smartphone. Altlauf benoetigte Clear, neue Mission startete. Die Signatur
wurde erst nach dem Boarding-ACK angeboten. Der aktuelle echte Standalone-
Sim-Pfad wartet ebenfalls auf den geladenen PAX; die gewuenschte fruehere
Signatur ist deshalb als explizite Entkopplung zu behandeln, nicht als bereits
nachgewiesene Paritaet. Start-Gates duerfen dabei nicht vorzeitig oeffnen.

Lokaler UI-Fix: ausstehende Item-Intents zeigen unmittelbar Laden/Entladen
vorgemerkt, sperren nur die betroffenen Items und behalten den bestaetigten
Manifeststatus. 14 APT-UI-Tests bestanden. Noch nicht ausgerollt. Die physische
Bearbeitungsdauer und Altlauf-Blockade benoetigen die Tracker-Logs des neuen
Testfensters; der App-Auszug enthaelt keine vollstaendige Item-ACK-Zeitlinie.

Nachtrag: User bestaetigt, dass die bisherige Signaturwahrnehmung taeuschte;
Unterschrift und Boarding-Gates bleiben ausdruecklich unveraendert.
Tracker-Logs zeigen beim Altlauf bereits MISSION_STARTED im Replay und
spaeter mission_execution_handoff_phase_not_safe. Kein automatisches Reset
oder erzwungener Mid-Run-Handoff. Beim neuen Lauf scheiterte der erste Prepare
18:46:49 an einer konkurrierenden Snapshot-Revision; der zweite gelang.
_queueMissionAuthoritySnapshot unterdrueckt nun neue sowie bereits geplante
Hintergrund-Sends waehrend des Handoff-Promises. Der explizite Handoff-Seed
bleibt erhalten. Ausfuehrbarer Regressionstest bestaetigt beide Sperren und
normale Snapshot-Funktion ausserhalb der Uebergabe. Lokal, noch kein Rollout.

### Release-Kandidat 08.09.2026: Tracker v391

v391 / EFB-Assetrevision 39101 enthaelt die unmittelbare Item-Queue-Anzeige
und den Schutz der Authority-Uebergabe vor Hintergrund-Snapshots. Signatur,
Boarding-Gates und physische Sim-Wartezeiten bleiben unveraendert.
42 Core-/Authority-/EFB-Tests sowie die Interface-Regressionssuite bestanden.
Desktop bleibt 1.6.7; kein Worker- oder Community-Package-Update erforderlich.

Rollout v391: Code-Commit `011df5f7c`, EXE-Upload verifiziert, 50553927 Bytes,
SHA-256 `34092deed8d4f2a3a19be70046bdd93d4bcb38bbe85d79c43e941fc10ac15aca`.
Alpha-Zeiger folgt diesem Asset; finaler App-Cache v1722. Stable unveraendert.

### Lokale Optimierung: Boarding-/Begruessungs-Voice vorladen

Nach akzeptiertem prepare_mission startet der Tracker nun best-effort die
Text-/TTS-Erzeugung fuer den kombinierten Boarding-/Begruessungsblock.
Die bestehende Voice-Service-Warteschlange verwendet dafuer einen pro Run
stabilen boarding-preload-Auftrag mit deferPlayback. Der Intent-ACK wartet
nicht auf Textgen, TTS oder Wiedergabe. Am bisherigen voice.boarding-Effekt
wird ein passender pending/ready-Auftrag wiederverwendet und aktiviert.
Der vorhandene Request-Fingerprint verhindert Wiederverwendung bei geaenderten
Stimmen, Audio-Einstellungen oder Startkontext; dann wird der normale aktuelle
Effekt erzeugt. Ohne Preload bleibt der bisherige Pfad erhalten.
Standalone-Ablauf, Unterschrift, Boarding- und Start-Gates bleiben unveraendert.
38 Boarding-Voice-/Runtime-Tests bestanden, darunter Vorbereitung ohne Warten,
Reuse einer laufenden Generierung und Verwerfen eines unpassenden Preloads.
Rollout vorbereitet als Tracker Alpha v392; App-Cache v1723.

Tracker Alpha v392 veroeffentlicht, Asset-Upload mit Groesse und SHA-256 verifiziert.
Alpha-Kanal: 50556079 Bytes, SHA-256 `272ee4943b3186cb42dced9de555ea08ed3865b92a7a7041d45c26cf62a0738b`.
Finaler App-Cache v1724. Desktop-Installer und Stable bleiben unveraendert.

### 2026-09-09: Feldtest v392 — zunehmende Latenz und Voice-Abbruch (lokal korrigiert)

Analyse des Runs run-mttnothj-629ac6356c7922 anhand Trackerlog und gespeichertem
Authority-Zustand. Die erste Manifest-Aktion wurde nach 153 ms Trackerzeit
bestaetigt, spaetere nach bis zu 4692 ms. 15 von 33 Manifest-Versuchen hatten
Revisionskonflikte. Die Ankunftsunterschrift benoetigte inklusive erstem
Konflikt rund 10,56 s ab der im Command-ID enthaltenen Clientzeit; ihr
Wiederholungsversuch allein 4389 ms zwischen Tracker-RX und ACK.
Client-/Tracker-Zeitdifferenzen sind damit nur eine Naeherung; RX/ACK liegen
auf derselben Tracker-Uhr.

Bei jedem autoritativen Event wurde neben dem bereits vorhandenen reduce auch
noch der gesamte wachsende Journalverlauf synchron fuer das Shadow-Envelope
abgespielt. Der Tracker erzeugt das Envelope jetzt direkt aus seinem gerade
reduzierten Zustand und fuehrt den bisherigen Trace fort. Externe Bundles,
Handoff und vollstaendiger Replay werden weiterhin geprueft. Journal,
Checkpoint, Duplikatbelege, Persistenz und fachliche Regeln bleiben erhalten.
Ein 165-Event-Test vergleicht die Envelopes gegen vollen Replay auch ueber
Trace-Kuerzung, Checkpoint und Neustart hinweg. Direkter Vergleich mit dem
vorherigen Core fuer das gelieferte Bundle: identisch in compared,
tracker_authority und terminal_release.

Lokaler CPU-Vergleich mit dem gelieferten Checkpoint-Zustand und 60
Fenster-Schliessen-Events, In-Memory-Persistenz: vorher 4812 ms gesamt, nachher
849 ms; letzter Schritt 140,7 gegen 14,0 ms. Dies ist kein MSFS-/Netzwerk-
End-to-End-Messwert und keine Zusage einer festen Feldlatenz.

Boarding-Prewarm war um 05:27:04 UTC fertig. Um 05:30:06 wurde Playback mit
audio_lease_expired endgueltig released: der Audio-Thread konnte seinen
geplanten Stop vor dem JS-Lease-Timer melden. Dieser Pfad ist nun ebenso
retrybar wie der Timer und behaelt Cue-/Voice-Position, statt das Missionsgate
als fertig freizugeben. Die Position wird am tatsaechlich geplanten Stop
begrenzt. Exklusive Wiedergabe und bisherige Lease-Dauer bleiben erhalten.
Gemeinsamer Player und Desktop-Kopie synchronisiert.

Farewell war bereits um 05:35:06 UTC vorgerendert. confirm_unload traf um
05:37:39 ein, wurde um 05:37:42 bestaetigt, Deboarding um 05:37:43 dispatcht.
Verspaetete SimObject-Zuweisungen und Modell-Fallbacks verzögerten danach das
Abholfahrzeug bis 05:37:50; dessen Anfahrtszeit betrug knapp 14 s. Kein Beleg
fuer eine TTS-Generierung als Ursache dieser Abschlussverzoegerung.

Offene Feldbefunde, bewusst nicht als behoben gemeldet:
- Unsichtbares Missionsitem: VFR Multitool Homebase Hardcase Yellow Small,
  erfolgreicher Spawn/Objekt-ID am Start. Geometrie/Bin/Materialdaten vorhanden,
  etwa 24 cm breiter Koffer, keine transparente Materialdefinition. Reale
  Sichtbarkeit/Platzierung am Apron damit nicht nachgewiesen.
- Schwarzer EFB nach Kamerawechsel: keine aussagekraeftige Lifecycle-/Resume-
  Diagnose im Fehlerzeitraum. Umfang des schwarzen Bereichs und installierte
  Community-Version noch zu klaeren; kein spekulativer Lifecycle-Umbau.

98 gezielte Core-, Authority-, Adapter-, Runtime-, Voice-Service- und
Audio-Player-Tests bestanden. Noch nicht ausgerollt, Live weiterhin v392.

### Rollout der Latenz-/Audio-Fixes: v393 / Desktop 1.6.8

Freigegeben am 09.09.2026: Tracker v393, Host-Assetrevision 39301 und manueller
Alpha-Desktop-Installer 1.6.8 (PC-Player ebenfalls korrigiert). 98 Missions-/
Audio-Tests sowie 48 Desktop-Tests bestanden; Host-Assettests ebenfalls gruen.
Installer-ASAR enthaelt nachweislich Version 1.6.8 und den identischen
korrigierten Audio-Player. Realer Windows-Installations-/MSFS-Test steht aus.
Stable-Runtime und globaler Desktop-Autoupdater bleiben unveraendert.
Der Nutzer klaert die komplett schwarze EFB-App separat mit einem anderen
Agenten; Community-Paket/Lifecycle werden hier nicht veraendert.

Release v393 und manueller Alpha-Installer tracker-desktop-v1.6.8 sind auf
GitHub veroeffentlicht, Publisher hat alle Asset-Groessen und SHA-256 geprueft.
Alpha-Zeiger zeigt auf v393. Finaler App-Cache v1726.

Nachgereichte iPhone-Screenshots: Debrief-Abschluss loeste den Tracker-Reset-
Schutz aus. App-Folgefix schliesst nach eindeutig finalisiertem, passendem
Tracker-Run nur die lokale Darstellung. Kein Szenen-/Payload-Reset oder
erneuter Mission-Abbruch; vorhandene neue aktive Runs bleiben geschuetzt.
Standalone-Cleanup behaelt seinen bisherigen Pfad. Ausfuehrbarer Interface-
Regressionstest bestaetigt diese drei Faelle.
Debrief bekommt eine dynamische Viewport-Hoehe, border-box und einen innerhalb
der verfuegbaren Hoehe begrenzten vertikalen Scrollbereich. Browserpruefung mit
langen Inhalten bei 440x894, 440x640, 894x440 und erneut 440x894: Abschlussbutton
erreichbar. Ein realer iOS-Test bleibt erforderlich. Dies betrifft die Web-App;
der separate schwarze EFB beim Kamerawechsel bleibt beim anderen Agenten.

Weitere Performance-Kandidaten (in diesem Release nicht umgebaut):
- Cargo-Szenenwechsel werden je Objekt 180 ms gesammelt; Payload hat ebenfalls
  eine gebuendelte, serielle Schreibqueue. Das rechtfertigt keine 10-s-UI-Latenz.
- PA-24 schreibt mehrere Sitz-/Gewichtsvariablen pro Payload-Abgleich. Delta-
  Writes waeren gegen tatsaechliche Sim-Rueckmeldungen und Standalone zu pruefen.
- deferEffects verwendet Promise-Microtasks: die erste Effektarbeit kann vor
  der aufrufenden ACK-Fortsetzung anlaufen. Ein echtes Event-Loop-Yield ist ein
  moeglicher naechster gezielter Schritt, ohne ACK oder Side-Effect-Durabilitaet
  zu veraendern. Nicht durch Entfernen der Revision-Gates parallelisieren.
- UI-Revisionskonflikte werden durch technische ACKs beguenstigt; im Feld 15/33
  Manifest-Versuche. Nach beseitigtem Replay zuerst neu messen, bevor ein
  weiterer Versions-/Synchronisierungsmechanismus hinzugefuegt wird.

### v394-Kandidat: Cargo-Buendelung, freier Audio-I/O und Arrival-Paritaet (09.09.2026)

Umgesetzt auf Grundlage des v393-Feldtests `run-mttqnej8-ffc82e6a6b839b`:
- Ein Cargo-Klickpaket statt einzelner serieller Relay-Roundtrips, mit sofortiger
  Pending-Anzeige und gemeinsamer Revision in App und gehostetem EFB-View.
  Additive Capability `mission.cargo-batch.v1`; Standalone/alte Tracker bleiben
  auf dem Einzelpfad. Simulator-Objekte bleiben unabhaengige Effekte, Payload
  wird einmal fuer den gemeinsamen Manifeststand geschrieben.
- Kein zweiter Cargo-Sammel-Timer fuer bereits im Client gebuendelte Pakete.
  Der Deferred-Effect-Start gibt den Eventloop fuer das dauerhafte Intent-ACK
  frei, bevor Sim-Effekte anlaufen.
- Voice-Cache asynchron, atomar und zusammengefasst; vorhandenes v1-Format
  bleibt erhalten. Keine erneute Base64-Kodierung alter Audio-Buffer bei jedem
  Cargo-Cue, Aktivieren oder Playback-Release.
- Arrival-Freigabe wie Standalone: am Boden, <=2 kt oder Parkbremse, ohne
  zusaetzliche drei Sekunden. Gewoehnliche Cargo-Gewichtsaktualisierungen
  sperren keine Ankunftsunterschrift/Entladebestaetigung mehr. Departure-Gates,
  PAX-Sequenz, Farewell und finale Payload-Freigabe bleiben bestehen.
- Der regulaere Asset-Build uebernimmt den bereits vorhandenen Debrief-
  Scrollfix aus styles.css auch ins gehostete EFB-Stylesheet. Kamerawechsel/
  schwarzer EFB bleibt im gesonderten Arbeitsauftrag.

Lokaler Vergleich mit 24 MiB fertigem Audio im Cache, drei Durchlaeufe:
Cargo-Cue bereit vorher 114,4–157,1 ms, nachher 0,3–1,0 ms; Verzoegerung eines
Eventloop-Timers vorher 115,9–157,3 ms, nachher 5,5–9,0 ms. Das misst den
Cachepfad auf macOS, keine reale MSFS-/Relay-End-to-End-Latenz. Verspaetete
SimObject-Zuweisungen koennen weiterhin ausserhalb dieses Pfades entstehen.

Regressionen pruefen atomare Batch-Ablehnung, Revisionskonflikte, Replay,
alle Objekt-/Audio-Effekte, nur einen Payload-Write einschliesslich mehrerer
geerbter Bordbestand-Items, Queue-Barrieren, alte Tracker, langsame/fehlerhafte
Cache-I/O und Arrival-/PAX-/Abschluss-Gates. Der Cargo-Persistenz-Selbsttest
bindet fuer seinen Bordbuch-Kontext jetzt den bereits verwendeten Manifest-
Core ein; Produktlogik der Standalone wurde nicht geaendert.

Validierung: 147 gezielte Node-Tests bestanden, dazu Interface-, Flow-,
Ground-, Cargo-Persistenz-, Payload-Differential- und Update-Sync-Selbsttests
sowie Manifest-/Payload-/Location-Core-Tests. Syntax und Whitespace geprueft.
Windows-x64-EXE v394 erfolgreich gebaut (50.567.155 Bytes), SHA-256:
`3431c0efde390f3ba4d833f5a5ee1be516bbd5699af6717e39eda66fe2d934a1`.
EFB-Assetrevision des Kandidaten: 39401.

Noch kein Rollout: Live bleibt v393 / App SW v1726 / Desktop 1.6.8.


### Rollout v394: Cargo-Performance und Arrival-Paritaet (09.09.2026)

Freigegebener Code-Commit: `c5270b336`, unveraenderlicher Release `v394`.
Der Publisher hat Groesse und GitHub-Digest des EXE-Assets geprueft; danach
wurde der oeffentliche Download separat vollstaendig gehasht und bestaetigt
(50.567.155 Bytes, SHA-256 wie beim Kandidaten oben).
Alpha-Kanal wird auf dieses Artefakt gesetzt, App-SW auf `ga-dispatcher-v1727`.
EFB-Hostrevision: 39401. Desktop 1.6.8 verwendet seine vorhandene getrennte
Alpha-Runtime-Aktualisierung; kein neuer Installer und keine Aenderung des
Stable-Kanals. Der reale Standalone-/MSFS-Latenzvergleich bleibt der naechste
Feldtest. Kamerawechsel/Black-Screen bleibt beim separaten Arbeitsauftrag.

### Feldtest v394: fehlende Arrival-Szene und verbleibende Latenzen (09.09.2026, Kandidat)

Neue Logs: `mission-mttu44rg-gzjsq6`, Run `run-mttux9ii-963f461c4b6a64`,
08:49–09:03 UTC. Noch kein Rollout dieser Korrekturen.

Belegte Ursachen und gezielte Korrekturen:

- `set_boardbook_time` scheiterte am Cockpit-Transport-Allowlist-Eingang
  (`mission_intent_not_allowed`, 08:52:32.670 UTC), obwohl der Adapter und die
  UI den Intent kennen. Bordbuch und ebenfalls implementiertes
  `replace_equipment` sind jetzt fuer authentifizierte HTTP- und Relay-Intents
  zugelassen; die bestehenden fachlichen Adapter-Gates gelten weiter.
- Der APT-Effektplan enthielt ueberhaupt keine statische Ankunftsszene. Die App
  sperrt ihren eigenen Spawn im Trackerbetrieb korrekt. Der gemeinsame
  bisherige Command-Builder liefert jetzt auch `scene.arrival` im Effektplan;
  `MISSION_STARTED` fordert den Effekt bei vorhandenem Plan einmal an. Die
  Bridge behaelt Zielkoordinaten/Assets/Placement aus dem Plan statt die
  aktuelle Flugzeugposition einzusetzen. Alte Plaene ohne dieses Feld bleiben
  kompatibel, erhalten aber keine erfundene Zielszene. Fuer den naechsten Test
  muss die aktualisierte App einen neuen Run samt neuem Effektplan uebergeben.
- Revisionskonflikte nach Cargo-/Sound-/Payload-ACKs erzeugten mehrere
  Netzwerkrunden; zweimal scheiterte auch der zweite Versuch. Der Tracker
  merkt sich fuer maximal 128 gelesene Revisionen den semantischen
  Bedienstand (Manifest inkl. Signatur, Phase, Flags, Fortschritt, Workflows,
  Flugzeiten und erlaubte Aktionen). Nur bei identischem Stand darf eine
  kleine Allowlist von Boden-/Bordbuch-Intents gegen die aktuelle Revision
  validiert werden. Unbekannte Revisionen, geaenderte Items/Signaturen/Gates,
  Runwechsel und Start/Abort bleiben strikt. Keine blinde Wiederholung und
  kein Abschalten der CAS-Pruefung. Nach Neustart ist die Historie leer.
- Der ACK des bereits unterschriebenen und bestaetigten PAX-Handoffs
  invalidierte die Ankunftssignatur als vermeintliche neue Cargo-Aenderung.
  Dieser spezielle Abschluss behaelt die Signatur. Manuelle Cargo- und
  PAX-Aenderungen invalidieren sie weiterhin; die Departure-Gates bleiben.
- Wiederholte Telemetrie-/UI-Abfragen normalisierten denselben immutable
  Reducer-State mehrfach und berechneten einen nicht ausgegebenen
  Flugabschlussbericht schon waehrend des Fluges. Normalisierte Projektion
  und View werden nun nach State-Identitaet gecacht und nach aussen kopiert;
  der Abschlussbericht entsteht nur in Abschlussphasen. Die atomare
  Authority-Datei wird kompakt geschrieben, weiterhin vor dem Erfolgs-ACK.
- Beim Wechsel auf Relay stoppt die App Heartbeats einer inzwischen
  ungueltigen lokalen Cockpit-Sitzung; bei Rueckkehr wird neu registriert.
- Cargo-Audio wartet wie Boarding/Farewell zunaechst auf eine echte Claim-
  Bestaetigung. Ohne Claim wird der Cue verworfen/protokolliert, statt zwei
  Minuten nachfolgende Cues und die finale Effect-Abrechnung zu blockieren.

Grenzen / Diagnose:

RX→Intent-ACK im selben Tracker-Log: erfolgreiche Befehle 76–847 ms.
Ein Verbandkasten-Spawn lief 08:59:37.882–09:00:03.657 UTC durch vier
SimConnect-Timeouts; die vorhergehende Intent-Verarbeitung dauerte 567 ms.
Mehrere Relay-Verbindungen brachen ab. PA-24-Payload-Warnungen zeigen
Seat3/Seat4Character und Sitzgewichte, die dem Zielzustand widersprechen.
Diese Daten beweisen keine Hardwareursache und erklaeren nicht allein,
weshalb SimConnect und Telemetrie zeitweise aussetzen.

`TRACKER_TELEMETRY_DELAY` misst bei Auffaelligkeiten Eventloop-Verzoegerung,
Abstand zum letzten Sim-Datenpaket, lokale Verarbeitungsdauer und
WebSocket-Sendepuffer (hoechstens alle zehn Sekunden). Separat weist
`MISSION_AUTHORITY_PERSIST_SLOW` langsame JSON-/Dateischreibzeiten aus.
Keine kuenstlichen GPS-Updates und kein Ausblenden von Verbindungsfehlern.

Lokaler Lesevergleich mit dem zuvor bereitgestellten Authority-Datensatz,
200 Paare aus internem und oeffentlichem Snapshot: Median vorher 1,74 ms,
nachher 0,52 ms; insgesamt 372→115 ms. Das ist ein enger macOS-Mikrobenchmark,
kein Beleg fuer beseitigte Sekundenpausen im Windows/MSFS-Feldtest.

Validierung: 117 gezielte Tests zu Core, Authority, Adapter, Runtime,
Effect-Runner, Cockpit und Simulator-Bridge; weitere 14 Audio-Tests.
Interface-Selbsttest fuehrt den echten App-Effectplan-Builder aus und
vergleicht den Arrival-Command mit dem gemeinsamen Standalone-Builder.

Zusaetzlich bestanden: Flow-Simulation, Ground-Flow, Cargo-Persistenz,
Payload-App-Differential, Standalone-Cargo-UI-Charakterisierung und Cargo-
Audio-App-Differential. EFB-Assets synchronisiert; Syntax/Whitespace sauber.
Live bleibt v394 / SW v1727; kein EXE-/Channel-/Origin-Rollout in diesem Schritt.

### Release-Kandidat v395 (09.09.2026)

Tracker v395, gehostete EFB-Assets 39501 und App-Cache v1728 enthalten die
oben beschriebenen Feldtest-Korrekturen. Die Windows-EXE wurde erfolgreich
gebaut (50.574.090 Bytes, SHA-256
`b2f1c237c44d5c2c5f5469acfaa4dc0b3674be7af625f1a89923b7bcaa3d7477`).
Zusaetzlich bestanden alle 17 EFB-Web-Tests nach dem Versionswechsel.
Desktop 1.6.8 und die Stable-Kanaele bleiben unveraendert. Der Alpha-Kanal
wird erst nach verifiziertem Release-Upload umgestellt. Der naechste
MSFS-Feldtest bleibt fuer die Telemetrie-Diagnose erforderlich.

### Alpha-Rollout v395 (09.09.2026)

Source-Commit `2f5d7edac` und unveraenderlicher Tag `v395` auf Origin.
GitHub-Release und EXE-Upload sind nach Dateigroesse und GitHub-SHA-256
verifiziert. `channel/alpha.json` zeigt auf genau dieses Artefakt;
der abschliessende App-/Kanal-Push verwendet Cache v1729. Stable-Runtime,
Desktop-Installer und EFB-Community-Package bleiben unveraendert.

### Vergleichstests vom 09.09.2026, 13:20–13:36 (v395, lokale Nacharbeit)

Die Datei `standalone ga-tracker-debug.txt` enthaelt beide neuen Laeufe:
Tracker-Authority `mission-mtu0bgrd-bnk30j` / `run-mtu0cy8j-fb014ffdeaa078`
(11:21–11:27 UTC), danach Web-Authority `mission-mtu0nf8l-4d3czz`
(11:30–11:35 UTC). Die als Tracker bezeichneten Dateien enden dagegen noch
beim vorherigen Lauf um 09:03 UTC. Die Zuordnung erfolgt anhand der Intents,
ACKs und Missions-IDs; die beiden App-Diagnosen passen zu den neuen Laeufen.
Es sind unterschiedliche Missionen/Assets, kein identischer Modell-Benchmark.

Befunde:

- Neue Telemetriediagnose: Tracker-Lauf maximal 981 ms Verarbeitungsdauer und
  4397 ms Eventloop-Verzoegerung; Standalone maximal 32 ms beziehungsweise
  2041 ms in den protokollierten Auffaelligkeiten. Der Relay-Sendepuffer ist
  jeweils leer. Dies beweist lokale Verzoegerung, aber keine reine PC-Ursache.
- Erfolgreiche Intent-Verarbeitung selbst liegt in diesen Logs meist im
  niedrigen dreistelligen Millisekundenbereich. Einzelne Befehle treffen
  dagegen bereits mehrere Sekunden nach dem Command-ID-Zeitstempel ein
  (Geraeteuhren/Transport und lokale Verarbeitung dabei getrennt betrachten).
- Cargo-Spawn 11:24:31.534–11:24:47.358 UTC scheitert nach Modell-/SimConnect-
  Fehlern. Solche Wartezeiten duerfen weder UI noch andere Items blockieren.
- Tracker startet am Ende ein neues Fahrzeug (`pickupBound=0`); Standalone
  bindet das bereits vorhandene Arrival-Fahrzeug (`pickupBound=1`).
- PA-24-Tuerpfad und Werte sind in beiden Laeufen identisch: Handle open=1,
  close=0, Latch unlock=0, lock=1, 900/3000 ms. Keine Aenderung dieser Werte
  durch v395. Die visuell gemeldete Inversion ist damit noch nicht erklaert;
  keine Polaritaetsaenderung ohne eindeutigen Sim-Nachweis.

Lokale Korrekturen:

- Rohfluglog-Append aus dem synchronen Telemetriecallback entfernt; begrenzte,
  geordnete asynchrone Schreibqueue mit sichtbaren Fehlern.
- Voice-Abfragen im Telemetriepfad kopieren nur den Effektplan statt den
  gesamten Seed/Replay. Runtime-Projektionen werden nach unveraenderter
  Kontext-Identitaet gecacht, oeffentliche Antworten bleiben abgetrennt.
- Unabhaengige Cargo-Items koennen trotz vorhergehendem Item-Commit ohne
  zusaetzliche Konfliktrunde angenommen werden. Geaenderte Ziel-Items,
  Signaturen oder fachliche Gates bleiben geschuetzt.
- Nahe, erfolgreich gespawnte Arrival-Szene wird beim Deboarding gebunden;
  die bestehende Sim-Logik prueft das Fahrzeug und behaelt ihren Fallback.

Lokaler macOS-Lesevergleich am bereitgestellten Authority-Datensatz, 300
Durchlaeufe: bisher 694 ms / Median 2,205 ms, Kandidat 236 ms / Median 0,731 ms.
Kopierte Daten beim Planlesen 242359→51595 Zeichen. Kein End-to-End-Sim-PASS.
108 gezielte Core-/Authority-/Cockpit-/Runtime-/Scene-/Flightlog-Tests bestanden.
Zusaetzlich Interface-, Flow-, Ground-, Cargo-Persistenz-, Payload-App-,
Standalone-Cargo-UI- und Update-Sync-Selbsttests bestanden. Slow-I/O-Test haelt
Datei-ACKs absichtlich offen und prueft nichtblockierende Annahme, Reihenfolge
und Fehleranzeige; Szenentest prueft bestaetigt/fehlgeschlagen/zu weit entfernt.
Noch nicht ausgerollt; live bleibt Tracker v395 / App-Cache v1729.

### Bereinigung und Release-Kandidat v396 (09.09.2026)

Die lokalen Vergleichsfixes oben werden mit einer gezielten Bereinigung
veroeffentlicht: Raw-Telemetrielogs schreiben asynchron und geordnet; die
Mission-Authority bleibt vor dem Intent-ACK atomar gespeichert. Unabhaengige
Cargo-Items koennen auf einer bekannten Revision weiterbearbeitet werden;
Aenderungen am betroffenen Item, an Signaturen und Phasengrenzen bleiben
Konflikte. Deboarding bindet am bestaetigten nahen Ziel die vorhandene Szene.

Runtime, Adapter und Simulator-Effektbruecke lesen fuer Effektplaene nicht
mehr das vollstaendige Missionspaket. Flugplatzbezeichnungen haben einen
kleinen getrennten Zugriff. Zusammengehoerige Telemetriepruefungen verwenden
einen lokalen Snapshot und lesen ihn nach neu erzeugten Flug-Voice-Events
frisch; die Effekt-Historie wird in einem Durchgang ausgewertet. Payload-,
Voice- und Szenen-ACKs benutzen dieselbe Nachbearbeitung mit Drain,
Checkpoint, Auto-Close-Pruefung und Finalisierung. Der Voice-Checkpoint wird
nun wie bei den anderen ACKs nach dem Drain geschrieben.

Standalone-Deboarding und Tracker-Template benutzen denselben Command-Builder.
Die Standalone-Gates und die Bestimmung des vorhandenen Ziel-Fahrzeugs bleiben
unveraendert. Der neue Differentialtest hat 384 Konfigurationen gegen den
unveraenderten vorherigen sync.js-Stand verglichen: identische Befehle und
Standalone-Statusaenderungen (Pax 0/1/5, Geschlecht, Fahrzeug-Asset,
Arrival-Status, Entfernung, Spawnfehler und Farewell-Koordination).

Validierung: 108 Core-/Authority-/Runtime-/Effekt-/Flightlog-Tests, 16 lokale
EFB-HTTP-Tests, 25 Manifest-/Payload-/Location-Tests und 14 App-/Flow-/UI-
Selftests bestanden. Ein bestehender Ground-Flow-Quelltest folgt jetzt dem
extrahierten Builder; der HTTP-Test prueft Versionskonsistenz statt der
ueberholten Festzahl v389. Windows-EXE mit pkg erfolgreich gebaut.

Kandidat: Tracker v396, App-Cache v1730. Desktop 1.6.8, EFB-Paket und
gehostete EFB-Assetrevision 39501 benoetigen keine Aenderung. Stable bleibt
unveraendert. Kein realer MSFS-Latenznachweis aus diesem Build: Spawnfehler
und die gemeldete Tuer-Inversion sind damit nicht als behoben bestaetigt.

### Alpha-Rollout v396 (09.09.2026)

Source-Commit `8783b672f`, Tag `v396` und Tracker-EXE auf Origin veroeffentlicht.
Der Publisher hat die Assetgroesse 50.580.714 Bytes und SHA-256
`3a2ad94c9bdcf3954052cd73969fc569c9ea1e0cdbb9d19bfd5211d626cc8fc7`
vor der Veroeffentlichung verifiziert. Der Alpha-Zeiger verwendet exakt dieses
Artefakt; sein abschliessender Origin-Push erhoeht den App-Cache auf v1731.
Stable, Desktop-Installer und EFB-Paket bleiben auf ihren bisherigen Staenden.

### v396 Feldtest: erster Cargo-Klick und veralteter Farewell (09.09.2026, lokal)

Run `run-mtu2q2xh-774d8709d45b74`, Mission `mission-mtu2p59v-tvwo9b`:
Farewell-Prewarm um 12:30:17 UTC, TTS fertig 12:30:27 UTC; Entladung folgte
spaeter. Die gespeicherte Ansage behandelte das noch geladene Serumpaket als
nicht geliefert. Dispatch aktivierte den fertigen Prewarm ungeprueft. Der
App-Abschluss um 14:32:25 Ortszeit meldete dagegen `failed:false` und keine
fehlenden/nicht gelieferten Pflichtgegenstaende. Der Widerspruch lag in der
vorbereiteten Ansage, nicht im abschliessend verbuchten Cargo-Ergebnis.

Lokale Korrektur: Prewarm prognostiziert die normale Uebergabe bereits
mitgefuehrter Zielladung auf einer privaten, zuvor stressbewerteten Kopie.
Fehlende, verlorene und beschaedigte Items werden nicht gesundgerechnet.
Dispatch verwendet wieder den realen Manifeststand und reicht sein aktuelles
Rezept bei der Voice-Service-Deduplizierung ein. Ein geaenderter Inhalt
verwirft den stillen Prewarm und nutzt die aktuelle Effekt-ID; ein identischer
Inhalt wird wiederverwendet. Der feste negative Ersatztext in Core und
App-Fallback nennt das konkrete Problem in kurzen vollstaendigen Saetzen;
Rollenfloskeln, Abschlussbericht-Hinweis und pauschale Neustartaufforderung entfallen.
Die Standalone-Missionsregeln bleiben unveraendert.

Die gemeinsame Tracker-Intentqueue sendet den ersten Cargo-Klick ohne
Sammelwartezeit. Folgeklicks innerhalb von 180 ms starten ein 500-ms-
Ruhefenster, das jeder weitere kompatible Klick erneut verlaengert. Wie in
der Standalone-Payloadqueue wird nach maximal zwei Sekunden abgesendet.
Signatur, andere Aktionen sowie Missions-/Phasenwechsel bleiben Barrieren.
Die bestehende Batch-Capability markiert auch einen einzelnen gesendeten
Eintrag als coalesced, sodass die Sim-Effektbruecke keine weiteren 180 ms
wartet. Der bestaetigte Zustand kommt weiterhin ausschliesslich vom Tracker.

Validierung: 100 Node-Tests plus sechs App-/Flow-/Interface-Selftests bestanden.
Abgedeckt sind sofortiger erster Klick, gebuendelte Folgeklicks, erneuter
Einzelklick nach Ruhe, verlaengertes Ruhefenster mit Zwei-Sekunden-Grenze,
Reihenfolgegrenzen, Prewarm ohne Zustandsmutation,
echte fehlende/beschaedigte Ladung und korrigierte Ansage in beiden Richtungen
(Fehler zu Erfolg und Erfolg zu Fehler). Release-Kandidat: Tracker v397,
App-Cache v1732; Alpha-Zeiger folgt erst nach verifiziertem Release-Upload.


Release v397: Source-Tag `566dbb4c8`, Windows-EXE gebaut und oeffentlicher
Download bytegleich verifiziert (50582378 Bytes, SHA-256 `bc40ae04cea098ba078ced61d3b6cd4142509c6913ff2d02e69e5ea7fe7e9cb8`).
Alpha-Zeiger v397 und App-Cache v1733; Stable und Desktop-Bootstrapper unveraendert.


### v397 Feldtest: Bordbuch-Erinnerung, Deboarding-Label und Fremdobjekt-Logs (lokal)

Die App projiziert Start-/Landezeit-Erinnerungen jetzt aus den bestaetigten
Tracker-flightEvents in das bestehende Bordbuchbanner. Sie erzeugt dabei
keine lokalen Flugereignisse und sendet keinen neuen Telemetrieverkehr.
Pro Mission/Run/Flug/Ereignis wird die Erinnerung einmal angezeigt; bereits
gefuellte Eintraege, fehlender Bordbestand und geschlossene Runs bleiben still.
Der Cargo-Hauptbutton nutzt denselben deboardingBusy-Zustand wie die PAX-Zeile
und ist waehrend der Animation als „Deboarding läuft …“ gesperrt. Der bestehende
bestaetigte Auto-Abschluss zum Debrief bleibt unveraendert.

Beim Feldtest am 09.09.2026 um 14:03:08 UTC meldete der Tracker 8069 ms
Event-Loop-Verspaetung, 984 ms letzte Telemetrieverarbeitung und einen leeren
Relay-Sendepuffer. Davor standen zahlreiche HOMEBASE_OBJECT_REMOVED-Zeilen
ohne eigene Objekt-ID; deren Debuglogger schreibt synchron. Diese nutzlosen
Fremdobjekt-Meldungen entfallen nun, waehrend eigenes Object-/ACK-Cleanup
unveraendert bleibt. Eine Authority-Speicherung dauerte im selben Zeitraum
738 ms. Die Loglast ist ein nachgewiesener unnoetiger Schreibpfad, aber kein
vollstaendiger Kausalnachweis fuer alle acht Sekunden. Das 500-ms-Relayintervall
bleibt unveraendert; weitere Verbesserung anhand des naechsten Feldlogs.

Validierung: 27 UI-/Queue-Tests, Tracker-Interface-Regression mit echtem
Bordbuchbanner und Homebase-Selftest bestanden. Fremdobjekt-Burst mit 1000
Entfernungen erzeugt keine Debug-Schreibaufrufe; eigene Entfernungen bleiben
protokolliert und bestaetigt. Noch nicht ausgerollt.

### APT-Paritaet: Abschluss-Recovery, Rueckfrage und Reconnect (09.09.2026, lokal)

Der Tracker leitet die automatische Fortsetzung nach `confirm_unload` jetzt
aus dem gespeicherten `unloadConfirmed` und den bestehenden erlaubten Aktionen
ab. Der fluechtige Zusatzmerker entfaellt. Ein Neustart zwischen bestaetigtem
Intent und Effektverarbeitung setzt denselben Ablauf mit stabiler Command-ID
fort. Ist der letzte Close-ACK bereits gespeichert, wird der geschlossene Run
beim Wiederverbinden finalisiert. Farewell, Deboarding und Payload behalten ihre
ACK-Gates; ein noch nicht bestaetigtes Entladen wird nicht automatisch beendet.

Die Smartphone-App nutzt vor dem Tracker-Intent dieselbe vorhandene
`cargo-end`-Rueckfrage wie Standalone und EFB. Abbrechen sendet keinen Intent;
bereits bestaetigte interne Fortsetzungen fragen nicht erneut. Nach der
Animation bleibt der automatische Wechsel zum Debrief bestehen.

Beim Relay-Reconnect ueberspringt ein Tracker-Interface den alten
Lifecycle-Wiederanlauf. Zusaetzlich prueft der zentrale Legacy-Sender die
Authority unmittelbar vor dem Versand, auch bei einem Wechsel waehrend des
asynchronen Handshakes. Standalone behaelt seinen bisherigen Lifecycle-Pfad.
Es gibt keine neuen Timer, Datenfelder oder Aenderungen am 500-ms-Intervall.

Nachweis: Persistenter Neustart vor/nach Entladebestaetigung und nach finalem
Close-ACK, unveraenderte Farewell-/Deboarding-ACK-Reihenfolge, kein doppelter
Abschluss, echte App-/EFB-Handler fuer Zustimmung/Abbruch und Reconnect mit
Authority-Wechsel. Die vorher reproduzierten Wiederanlauf-Luecken sind damit
automatisiert abgedeckt. Ein erneuter MSFS-Feldtest steht aus; nicht ausgerollt.


### Tracker-Navigationswarnungen und Daten-Cache (09.09.2026, lokal)

Beschluss: Luftraum-/TAWS-Ausloeser laufen im Tracker, damit EFB/PC ohne
geoeffnete Web-App warnen koennen. Wegpunktansagen lesen die gespeicherte
Missionsroute. Die bestehende Standalone bleibt Referenz; keine geaenderten
Luftraumklassen, Sicherheitsabstaende oder Missionsregeln. Die gemeinsame
Warnlogik ist jetzt ein reiner Core, den die Standalone ebenfalls verwendet.

Der Tracker liest OpenAIP-Packs, Core-Hindernisse und Terrarium-Hoehen selbst
und cached sie bis 4 GiB unter `navigation-cache` im Datenordner. Downloads
sind asynchron, dedupliziert und auf vier begrenzt, RAM-Tiles ebenfalls
begrenzt. Hindernisdaten stehen zur Verfuegung; es wurde keine zusaetzliche
Hindernis-Kollisionsregel erfunden. Fehlende Daten erscheinen als unvollstaendig.

PC/App-Auswahl und dieselbe Wiedergabequeue gelten fuer PAX, Mission-Cues und
Warnungen. Passenger-Voice geht vor; Warnsequenzen werden nach einer
Unterbrechung fortgesetzt, sofern nicht veraltet. Feste Warnclips laufen
ueber lokalen HTTP-Cache/GitHub, nicht als Audio-Chunks durch den Relay.
Warnstatus und Lease-Steuerung bleiben kleine synchronisierte Nachrichten.
Das 500-ms-Telemetrieintervall wird nicht geaendert. Neue Warn- und
Stimmenwahl ist auch direkt in Desktop/EFB erreichbar. Alte Desktop-Player
werden durch eine eigene Capability geschuetzt und behalten den bisherigen
Pfad. Die Aktualisierung braucht daher auch ein Desktop-Update.

Validierung: Differentialtest gegen eingefrorenen Standalone-Luftraumcode;
Terrain-Schwellen, Frequenzclips und Wegpunktlinie; Voice-Prioritaet,
Fortsetzung ohne Ueberlappung, Ablauf, Geraetewahl und Relay ohne Audio-Chunks;
Cache-Deduplizierung, Groessenbegrenzung, atomare Validierung und Offline-
Neustart; Tracker-Ausloeser ohne App, verspaetete Daten, Reset/Legacy-Handoff,
fehlende Daten und gespeicherte Route. App/EFB pruefen doppelte/veraltete
Warnungen und lokale Queue-Bereinigung. Coherent-Syntaxtests decken auch
Audio-Adapter, Player und Client ab.

Realer Datenprobeabruf Lahr/Offenburg: 493 ft am Punkt 48.38/7.84,
17 Luftraeume und 34 Hindernisse. Nach Neustart mit absichtlich gesperrtem
Netzwerk gleiche Hoehenwerte und Datensatzanzahlen, acht Cachetreffer, null
Downloads; lokaler Datenbestand 2.53 MB. Dies belegt die Datenanbindung,
keine neue Hoehenvermessung oder erfolgreiche Simulatorwarnung.

Abschlusspruefung: 146 Node-Tests sowie AWM-Queue-, Terrain- und Tracker-
Interface-Selftest bestanden. Gemeinsamer Player, Clip-Adapter und Katalog
sind in Desktop und Quelle identisch. Ein unveroeffentlichter Windows-EXE-
Testbuild mit der neuen PNG-Abhaengigkeit wurde erfolgreich erzeugt.

Noch nicht ausgerollt. Live bleiben Tracker v397, App-Cache v1733 und
Desktop 1.6.8. Fuer den Rollout sind Tracker-EXE und Desktop neu zu bauen;
der anschliessende iPhone-/EFB-/PC-Feldtest bleibt erforderlich.

### EFB-Verbindungserholung und Flugbahn-Abdeckung (09.09.2026, lokal)

Die nachfolgende Codepruefung reproduzierte drei Luecken: Ein haengender
Checklisten-/Kartenabruf hielt auch die bereits fertige Telemetrie zurueck;
lokale Audio-/Controller-Anfragen konnten ohne Deadline stehen bleiben;
Luftraumdaten wurden nach einem Kurswechsel noch bis zum alten Zeit-/Distanz-
Intervall aus dem falschen Korridor genommen und als bereit angezeigt.

Der Host aktualisiert Flugzeugdaten nun unabhaengig von Status, Karte und
Checklisten. Flugzeug-Polling bleibt bei einer Sekunde, der Tracker-Relay bei
500 ms. Checklisten werden separat alle zehn Sekunden gelesen. Eine gemeinsame
HTTP-Deadline umfasst Antwortheader und JSON-Body und verwirft verspaetete
Antworten auch ohne AbortController in Coherent. Telemetrie und zentrale
Audio-Steuerung haben 2.5 Sekunden, Missions-/Nebenabfragen 5 Sekunden,
Controller-POSTs 10 Sekunden und Kartenkontext-Abfragen 15 Sekunden Zeit.
Abgelaufene schreibende Intents werden nicht blind wiederholt; der Tracker-
Snapshot bleibt die Wahrheit. Der Audio-Player gibt haengende Steueranfragen
frei und versucht den Queue-Abruf nach einer Sekunde erneut, ohne neue
Benutzeraktion. Playback-Lease und PAX-Prioritaet bleiben erhalten.

Warnungen verwenden weiterhin die Standalone-Flugbahn: aktuelle Position und
Richtung, GS/VS mit EMA 0.3, Vorhersagepunkte bei 1/2/3/4/5/10 Minuten und den
TAWS-Feinpunkt bei 15 Sekunden. Geplante Wegpunkte ersetzen diese Flugbahn
nicht. Datenanbieter und Runtime verwenden dieselben Abdeckungsgrenzen.
Verlaesst die aktuelle Vorhersage die geladenen Grenzen, wird sofort
nachgeladen; bei Fehlern begrenzt ein Zehn-Sekunden-Backoff Wiederholungen.
Bis zur vollstaendigen aktuellen Abdeckung meldet der Dienst unvollstaendige
Luftraumdaten. Antworten von vor einem deutlichen Kurswechsel erzeugen keine
Ansage fuer die alte Richtung. Bereits am Boden werden lokale Terrain- und
Luftraumdaten geladen; Luftraum-/Terrainwarnungen bleiben wie bisher oberhalb
30 kt aktiv.

Validierung: 169 unterschiedliche Node-Tests einschliesslich HTTP-/Desktop-
Schnittstellen, Coherent ohne AbortController, haengender Header/Body,
spaeter Antworten, automatischer Audio-Erholung, getrenntem EFB-Polling,
Kurs-/Geschwindigkeitsaenderung und Vorladen am Boden bestanden. Die
Vorhersagekoordinaten werden gegen die echte Standalone-Funktion in app.js
verglichen, die Luftraumentscheidungen gegen den eingefrorenen
Standalone-Detektor. AWM-Queue- und Tracker-Interface-Selftest sind gruen.
Der abschliessende lokale Windows-Testbuild wurde erfolgreich erzeugt
(51,427,582 Bytes); Desktop-Kopie und Player-Quelle sind identisch.

Keine Veroeffentlichung in diesem Schritt. Das vollstaendige EFB-Debrief
bleibt der separat dokumentierte Ausbaupunkt; der reale Sim-/EFB-/iPhone-
Nachweis der neuen Verbindungserholung und Warnungsabdeckung steht noch aus.


### Alpha-Rollout: v398 / Desktop 1.6.9 (09.09.2026)

Rollout umfasst die oben beschriebenen APT-Paritaetskorrekturen, Navigation mit
Flugbahnpruefung und lokalem Daten-/Audiocache sowie entkoppelte EFB-Abfragen
mit verbindlichen Deadlines und automatischer Wiederaufnahme. Tracker v398,
EFB-Hostassets 39801, Web-App-Cache v1734. Der Relay-Takt bleibt bei 500 ms.

Auf Nutzerwunsch bekommt Desktop 1.6.9 eigene aufklappbare Bereiche fuer Konto,
Audio und App-Update. Diagnose und Engine-Einstellungen bleiben beim Tracker.
Der App-Updatestatus hat ein eigenes Badge und ueberschreibt nicht mehr den
Trackerstatus. Fehlende Zugangsdaten oeffnen weiterhin direkt das passende
Formular. Der Alpha-Downloadlink verweist auf den manuellen 1.6.9-Installer.

169 gezielte Navigations-/EFB-/Audio-/Desktop-Tests wurden zuvor bestanden.
Zur Releasevorbereitung erneut: 48 Desktop-, 45 Missions-/APT-UI- und 18
Host-Asset-Tests sowie AWM-Queue- und Tracker-Interface-Selbsttests bestanden.
Isolierte Electron-Pruefung mit echten HTML/CSS/Renderer-Dateien bestaetigt
Panel-Zuordnung, automatisches Oeffnen von Konto, Tastaturfokus und Aufklappen
ohne horizontalen Ueberlauf. Screenshots visuell geprueft.

Runtime v398 und manueller Desktop-Installer tracker-desktop-v1.6.9 sind als
unveraenderliche GitHub-Releases veroeffentlicht. Uploads und oeffentliche
Downloads von EXE, Installer, Blockmap und Metadaten sind gegen die lokalen
Builds verifiziert. Der Installer-ASAR enthaelt die exakten geprueften UI-,
Audio- und Prozessdateien. Alpha-Zeiger und App-Downloadlink sind aktualisiert.

- Runtime: 51.427.502 Bytes, SHA-256
  `0a8d5cfd990e29a780207080c31b4c6a551798a02e0e508a1f7161f867b9ad40`.
- Desktop-Installer: 100.272.318 Bytes, SHA-256
  `dab29e6bce53cd0c1dbbdcced462fb85c7d7d6407121b9bce9d6a0acc3876c45`.

Runtime-Stable, globaler Desktop-Autoupdatezeiger und EFB-Community-Paket bleiben
unveraendert. Fuer die neuen Warnungen Desktop 1.6.9 einmal manuell installieren
und den Alpha-Kanal mit APT-Tracker-Steuerung verwenden. Reale Windows-Installation
und MSFS-Flugtest stehen aus.

### Korrekturen aus dem v398-Flugtest (10.09.2026, noch nicht ausgerollt)

Befunde aus App-/Tracker-Logs und dem Screenshot vom 10.09.: Die App zeigte
ungeformte Warntexte, der EFB-Host hatte keinen passenden Warnrenderer. Der
Frequenz-/Bordbuchcontainer lag ausserdem innerhalb der beschnittenen Karte
bzw. hinter dem Vollbildoverlay. Beide Ansichten benutzen jetzt die ausgelagerte
Standalone-Praesentation (Namen, Farben, Frequenzen/Squawks, Dismiss und dreifaches
Polygon-Pulsieren). Der gemeinsame Bannerhost liegt ausserhalb der Karte, ueber
deren Vollbildoverlay und unter Dialogen. Der EFB hebt passende Profilsegmente
mit hervor. Geometrie wird pro aktiver Warnung bei Bedarf in begrenzten Chunks
abgerufen, nicht in jedes 500-ms-Telemetriepaket aufgenommen. Ein noch nicht
bereiter Renderer verbraucht keine Warnung; fehlgeschlagene Geometrieabrufe
haben fuenf Sekunden Pause.

Der Tracker hatte rohe Aviation-Packs direkt an den Detektor weitergegeben.
Die Standalone schliesst zuvor FIRs und allgemeine Echo-Flaechen aus und fuehrt
CTR-Duplikate mitsamt Frequenzen zusammen. Diese unveraenderten Regeln,
AGL-Heuristiken und der benannte Flugplatz-Frequenzfallback sind jetzt gemeinsam
in navigation-warning-core.js verankert. Der Tracker wendet sie auf seinen
Flugbahnausschnitt an; die Standalone weiterhin auf ihre Routenschnittmenge.
Die bestehende Luftraum-/Terrainentscheidung selbst bleibt gemeinsam.

TAWS bekam bisher eine EMA pro eingehendem SimConnect-Paket mit roher Vertikalrate.
Jetzt entsprechen Ein-Sekunden-Abstand und aus Hoehenaenderung berechnete Rate
der Standalone. Bodentelemetrie waermt Daten vor, loest aber keine Terrain- oder
Luftraumansage aus. Schwellen/Cooldowns bleiben gleich. NAV_TERRAIN_EVIDENCE
protokolliert beim Ausloesen Hoehe, AGL, Geschwindigkeit, prognostizierte Rate,
Terrain und verbleibenden Abstand. Die vier Meldungen im gelieferten Log lassen
sich mangels vollstaendiger Positions-/Vorhersagewerte nicht einzeln als
Fehlalarm beweisen; das bleibt Gegenstand des naechsten Flugtests.

Bordbuch-Erinnerungen werden erst nach erkanntem Abheben angeboten, in App und
EFB mit derselben Projektion. Ein Landezeit-Banner darf wie Standalone auch bei
zuvor ausgelassener Startzeit schreiben. Vorher scheiterte das mit
manifest_boardbook_field_not_current. Auf dem Tracker werden vorhandene
Flugereignisse, Inventar und Compliance weiter geprueft. Der Banner verschwindet
beim Eintragen erst nach Erfolg. Explizites Oeffnen des Verlademanagers wird
jetzt ebenso wie Schliessen als Praesentationszustand synchronisiert; lokale
Fenster oeffnen weiterhin sofort.

pax-audio-style.js enthaelt die bestehende Standalone-Intercom-Kette unveraendert.
PC- und App-Ausgabe verwenden fuer Pax-Voice clear/intercom/intercom_noise aus
den zentralen Audioeinstellungen. Alte App-Einstellungen werden einmalig
uebernommen; Cues und Warnclips erhalten keinen zusaetzlichen Pax-Filter.
Die Desktop-Player-Kopie und Cloud-Audiospeicherung kennen das zusaetzliche Feld.

Im Test wurde Farewell um 05:30:04 UTC vorgeladen und war um 05:30:29 bereit,
wurde aber vor der Ausgabe erneut generiert. Autoritativer Touchdown-Kontext
hat jetzt Vorrang vor einem spaeter eingesandten App-Rezept. Ankunftswetter
bleibt zusammen mit Flugfakten eingefroren; Cargo-Ergebnis wird vor Ausgabe
weiter aktuell geprueft. Unveraenderte Rezepte verwenden die Vorbereitung,
veraenderte Erfolgskriterien verwerfen sie weiterhin.

Validierung: 219 gezielte Node-Tests, Ground-Flow-, Farewell-Differential-,
Tracker-Interface- und AWM-Queue-Selbsttests bestanden. Echte EFB-Hostassets in
Electron bei 900 px und 440 px visuell geprueft: Frequenzbanner sichtbar,
Polygon-Puls und schmale Darstellung korrekt (externe Kartenabrufe im Test
gesperrt). Windows-Testbuild erfolgreich; kein neuer Release und kein
Produktiv-Worker-Deployment. Reale MSFS-/Coherent-/iPhone-Audio- und TAWS-Pruefung
steht aus. Telemetrie-Takt und Cargo-Buendelung bleiben unveraendert.

Neue Clients erkennen die Zusatzfelder audioStyle, hasGeometry und cargoWindowOpenId
vor automatischer Migration bzw. Zusatzabfragen; aeltere Tracker bekommen dadurch
keine wiederholten nicht unterstuetzten Anfragen.

### Offene Kartentisch-Paritaet nach Screenshotvergleich (10.09.2026)

Erneute reine Code-/Screenshotpruefung: Die vorausgehenden Warnungs- und
Missionskorrekturen bedeuten keine vollstaendige EFB-/Standalone-UI-Paritaet.
Die folgenden Punkte sind noch offen und wurden in dieser Pruefung nicht als
behoben abgenommen:

- Toolbar: configureOriginalChrome baut eigene Menues, Bezeichnungen und
  Aktionen; Host-CSS erzwingt nowrap und kleinere Buttons. Beim Einklappen
  bleibt die Header-Mindesthoehe von 66 px. renderProgress setzt nicht die
  Standalone-Klasse route-progress-visible, die den Handle unter die
  Navigationszeile verschiebt.
- Flugzeug: EFB verwendet aircraft-marker.svg in 40 x 40 mit Drehpunkt 50/50;
  Standalone das live-plane-SVG mit einstellbarer Groesse/Farbe und Drehpunkt
  50/37. Beide Renderer und Anker sind derzeit unterschiedlich.
- Hoehenprofil: eigener EFB-Canvasrenderer fuer den empfangenen Routenplan;
  HDG-Umschalter und Einstellungen werden im Host-CSS ausgeblendet. Die
  Standalone-HDG/Flugbahn-Darstellung ist damit nicht durch blosses Sichtbarmachen
  des Buttons verfuegbar. Profilrenderer, Steuerung und erforderliche lokale
  Tracker-Profildaten muessen zusammen adaptiert werden.
- Kompass: eigener SVG-/CDI-Aufbau statt buildCompassSvg/buildCompassFixed.
  HDG-Ziffernanzeige und Wegpunkt-Bug fehlen. Die CDI-Ablenkung verwendet eine
  andere Formel/Richtung; diese muss mit identischen Navigationseingaben gegen
  Standalone geprueft werden. Das S wird im aktuellen EFB-Code erzeugt;
  sein Fehlen im Screenshot ist daher nicht durch einen fehlenden Textwert
  erklaert und braucht den Rendervergleich im Coherent-Host.
- Kruemelweg: im EFB fehlt die Entsprechung zu _recordLiveTrailPoint und
  _renderLiveTrailIfNeeded (Standalone: Aufnahme ab mehr als 20 m Abstand,
  begrenzte Punktliste und inkrementelles Zeichnen). Bestehende Telemetrie
  reicht fuer den Verlauf ab Oeffnen; Wiederherstellung nach Reload braucht
  einen begrenzten Verlauf vom Tracker, nicht staendig den vollen Fluglog.
- Der schmale Screenshot-Banner ist missionStartBanner, nicht der zuvor
  korrigierte Frequenzbanner. Gemeinsames Markup/CSS existiert bereits;
  width:min(...) hat keinen einfachen Breitenfallback. Container, CSS-Auswertung
  und tatsaechliche Breite muessen im Coherent-Rendervergleich geprueft werden.
- Kacheln: direkte OpenTopo-Quelle, backup.opentopomap.org und Trackerproxy
  sind bereits vorhanden. EFB benutzt eine separate generische Retry-Implementierung
  (5 s primaer, danach 7 s), Standalone createResilientOpenTopoLayer (4,5/7 s).
  Der Screenshot allein beweist keinen fehlenden Backup. Fehler/Timeout,
  Zoomwechsel und Entfernen noch ladender Kacheln brauchen gezielte Tests.

Empfohlene Umsetzung: vorhandene Standalone-Bausteine fuer Toolbar, Marker,
Kompass und Trail gemeinsam verwenden; Profil als eigenen zusammenhaengenden
Paritaetsschritt inklusive HDG-Daten behandeln. Gegen identische Flugpunkte,
Heading/Track-Abweichungen, Fensterbreiten sowie Ein-/Ausklappen vergleichen.
Die in Arbeit befindlichen Missions-/Audiofixes und der 500-ms-Relay-Takt
bleiben davon unberuehrt. Kein Rollout in dieser Pruefung.


### Kartentisch-Paritaet: erstes Umsetzungspaket (10.09.2026)

Der User hat eine schrittweise, sorgfaeltige Umsetzung freigegeben. Dieses
Paket schliesst die direkt pruefbaren Karten-/Chrome-Abweichungen; das
HDG-Profil bleibt ein eigener zusammenhaengender Folgeschritt.

- Toolbar darf wie in der Standalone umbrechen. Kein erzwungenes horizontales
  Scrollen, keine feste 66-px-Mindesthoehe. Einklappen aktualisiert Pfeil,
  aria-expanded und die route-progress-visible-Klasse. Der Handle folgt der
  tatsaechlich gemessenen Navigationszeile, auch nach einem Fensterwechsel.
  Die native EFB-UTC/Statuszeile behaelt 28 px Platz ausserhalb der klappbaren
  Toolbar, nur im eingebetteten Host. Dadurch wird sie beim Einklappen nicht
  von Bedienelementen ueberdeckt.
- Kompass und Flugzeug verwenden map-live-presentation.js gemeinsam mit der
  Standalone. Originales Flugzeug-SVG, 50/37-Anker, konfigurierbare CSS-Farbe/
  Groesse; Kurswechsel veraendern nur den SVG-Transform. Der gemeinsame Kompass
  enthaelt Kardinalrichtungen, HDG-Anzeige, Wegpunkt-Bug und dieselbe CDI-
  Richtung/Skalierung; 359/0-Wechsel drehen ueber den kurzen Weg.
  MS33558.ttf wird jetzt lokal aus dem Tracker ausgeliefert und mitgepackt.
- EFB-Kruemelweg: Aufnahme bei mehr als 20 m Abstand, inkrementelles Zeichnen,
  identische blaue Strichelung; ueber 12000 Punkte auf 8000 kuerzen. Kein
  zusaetzlicher Telemetrieabruf. Verlauf beginnt beim Oeffnen des Hosts;
  Wiederherstellung nach Reload ist damit noch nicht umgesetzt.
- Gemeinsamer Missionsbanner verwendet width:calc(...) plus max-width statt
  CSS min(...). Das beseitigt die intrinsische Schmalspalte bei Renderern ohne
  min()-Unterstuetzung und behaelt die bestehende Standalone-Breite bei.
- Der bereits vorhandene Karten-Fallback bleibt direct -> backup -> proxy.
  Primaertimeout entspricht jetzt Standalone (4500 ms). URLs inklusive
  nativer Zoomstufe werden beim Erzeugen der Kachel fixiert. tileunload bricht
  deren Timer und Bildabruf ab; spaete Events starten keine Ersatzabrufe mehr.
  Keine Aussage, dass dadurch Ausfaelle externer Kartenanbieter verschwinden.

Validierung: 35 gezielte Node-Tests sowie Tracker-Interface-Selbsttest PASS.
Der reproduzierbare tools/efb-kartentisch-ui-selftest.cjs verwendet echte
Hostassets in Electron, blockiert externe Abrufe und prueft Marker-DOM,
Kompass/CDI, Trail, Bannerbreite, Einklappen, Portrait/Landscape-Wechsel und
native Header-Reserve im iframe. Screenshots visuell kontrolliert. Windows-
Testbuild mit dem neuen Baustein und der lokalen Schrift erfolgreich. Echter
MSFS-/Coherent-Test steht aus. Kein Release/Produktiv-Rollout dieses Pakets.

Noch offen: vollstaendige Menue-/Aktionsparitaet (die vorhandenen EFB-Menues
haben weiterhin ihren bisherigen Funktionsumfang), Profilrenderer samt HDG-
Daten/Steuerung und lokale Verlaufwiederherstellung. Die eckigen App-Buttons
und runden EFB-Buttons im Vergleich kommen ausserdem von unterschiedlichen
Themes: EFB erzwingt gemaess bisherigem Beschluss Modern/Classic. Die bestehende
Theme-Entscheidung wurde nicht stillschweigend durch einen CSS-Nachbau ersetzt.

### Kartentisch-Paritaet: gemeinsames Standalone-Profil (10.09.2026)

Der Folgeschritt ersetzt den vereinfachten EFB-Canvas durch das originale
`profile.js`. Keine zweite Implementierung von Flugbahn, Wetterdarstellung,
HDG-Abtastung oder Bedienelementen. `map-profile-controls.js` enthaelt die aus
App/HTML verschobenen Menue-, Render-Batch- und schmalen Bildschirmregeln;
`sync.js` und EFB nutzen zudem denselben richtungssensitiven Positionsabgleich.

- RTE/HDG, automatische HDG-Aktivierung ab der bestehenden GS-Schwelle,
  81 Terrainpunkte, zwei Minuten Rueckblick und 15 Minuten Vorschau bleiben
  Standalone-Code. Gleiches gilt fuer Zoom, ALT/V/S, Wetter-/Luftraum-/Traffic-
  Layer und Profil-Resize. Der Profiltransport erzeugt keine Warnungen oder
  Missionsaktionen; die zentrale Tracker-Warnlogik bleibt zustaendig.
- `tracker-efb-profile-bridge.js` liefert Telemetrie und lokale Daten.
  `tracker-profile-data.js` verwendet den bestehenden Tracker-Navigationscache
  fuer Terrain, Luftraumdaten, Airports, Orte, Hindernisse und Wetter. Originale
  METAR-/Hindernis-Fallbacks behalten ihre Antworten/Statuscodes. Gzip wird im
  Tracker genau einmal dekodiert. Keine Profil-Massendaten ueber das Relay.
- Zwei Terrain-Worker pro Profilbatch, einschliesslich Fehlerfall vollstaendig
  geleert; abgebrochene wartende Requests starten keine weiteren Samples.
  Das laesst im gemeinsamen Download-Limit Kapazitaet fuer Warnabfragen.
  XHR mit begrenzter Laufzeit erlaubt Abbruch auch ohne natives AbortController
  im EFB. Fehlende Hoehen werden nicht als gueltige Nullhoehe zurueckgegeben.
- Babel uebersetzt Originaldateien beim Asset-Sync fuer die aeltere EFB-Engine.
  Generierte Dateien unter efb-web-assets werden nicht manuell gepflegt.
  Dadurch bleiben Quelllogik und Rendering gemeinsam. Build-Abhaengigkeiten
  sind exakt versioniert; keine Babel-Laufzeit oder Compiler im Trackerbetrieb.
- Der Host entfernt Original-Symbole nicht mehr pauschal aus dem DOM. Wenn der
  App-Profilsnapshot vorliegt, werden Theme und TAS/ALT/Steig-/Sinkwerte als
  Ausgangswerte uebernommen. Lokale Aenderungen an ALT/V/S bleiben lokal.
  Das ersetzt fuer diesen Abgleich den frueher erzwungenen Classic-Look.
- EFB-Traffic bleibt zwischen lokalen Snapshot-Abfragen erhalten; derselbe
  Standalone-Filter entfernt Ownship und weit entfernten hoehenfremden Traffic.
  Keine hoehere SimConnect-Traffic-Abfragerate und kein zusaetzlicher Relayabruf.

Pruefung: Node-Tests fuer Datenvalidierung, Gzip, Cache-/Fehler-/Abbruchpfade,
Parallelitaetsgrenze, HTTP-Origin/Statuscodes, Projektion und Coherent-Syntax.
`tools/efb-profile-ui-selftest.cjs` prueft mit lokalen Fixtures das echte Profil,
Wetter, HDG/RTE, Flugleistungswerte, Original-Zahnrad, Theme, Menueposition,
Portrait/Landscape, Verbindungsausfall und Wiederverbindung. Derselbe Test
laeuft mit GA_UI_USE_STANDALONE_PROFILE=1 direkt auf den Originalquellen.
Beide Varianten PASS; externe Requests werden im Test blockiert. Das ersetzt
keinen echten MSFS-/Coherent-Sichttest. Noch nicht produktiv ausgerollt.

Weiterhin separat offen: vollstaendige Anzeige-/Mission-/Werkzeuge-Menues und
Aktionsparitaet ausserhalb der Profilsteuerung, lokale Wiederherstellung des
Kruemelwegs und der schon separat bearbeitete schwarze EFB-Bildschirm beim
Kamerawechsel. Keine Behauptung vollstaendiger EFB-/Standalone-Gleichheit.

### 2026-09-10: Original-Anzeigemenue, Leg-Beschriftung und Sitzungs-Kruemelweg

Weiterer lokaler Paritaetsschritt, noch nicht ausgerollt:

- `map-display-controls.js` enthaelt die Original-Defaults, gespeicherten
  Anzeigezustaende, Menue-/Untermenuebedienung, Flugzeugsymbol-Einstellungen
  und Leg-Beschriftung aus map.js/sync.js/index.html. Die Standalone laedt
  dieselbe Quelldatei; der Asset-Sync uebersetzt sie fuer Coherent.
- EFB-eigene Anzeige-/Mission-/Werkzeuge-Dropdowns wurden entfernt.
  Missions-/Verladeaktionen bleiben an den vorhandenen direkten Buttons,
  Mission/Checklisten im bestehenden Drawer und Werkzeuge in der Werkzeugleiste.
  Kein zweiter Missionscontroller wird geladen.
- Telemetrie, Aktuell, Wegpunkt-Info, Route-Leiste, Kompass, Low-FPS-Darstellung
  und Flugzeugfarbe/-groesse verwenden Original-Schalter und Original-Keys.
  Alte versteckte EFB-Infofenster werden einmalig in diese Keys migriert.
- Die Direktlinie gilt nun auch fuer den automatisch aktiven Wegpunkt;
  Farbe, Breite und Interaktivitaet stammen aus derselben Darstellungskonstante
  wie in der Standalone. Die alte abweichende cyanfarbene Vorschau entfiel.
- Leg-Kurs/Distanz/Dauer, Schriftgroesse und Kartenausrichtung verwenden den
  unveraenderten Originalrenderer. Die Dauer nutzt das uebernommene TAS-Setting.
- Live-Spur: gemeinsames Sampling >20 m und identisches Trimmen 12000 -> 8000.
  Die Standalone behaelt ihre bisherige Fenster-Lebensdauer. Das EFB kann die
  Spur innerhalb derselben Browsersitzung nach einem Reload wiederherstellen.
  SessionStorage wird maximal alle zwei Sekunden und bei pagehide geschrieben.
  Eine nur lokal uebertragene HTTP-Server-Sitzungskennung verhindert die
  Uebernahme aus einem frueheren Trackerlauf. Explizit fehlende Telemetrie
  loescht die Spur; ein fehlgeschlagener Netzwerkabruf allein tut das nicht.
  Keine Missionsdatei und kein Relay-/Cloudflare-Intervall geaendert.

Bewusst weiterhin offen: Snapping/Einzelklick, Karten-Wetter samt VFR-Index,
Terrain-Avoid-Kartenlayer, Karten-Traffic und Autozoom. Ihre Originalcontrols
sind im EFB deaktiviert, sichtbar abgeschwaecht und mit Hinweis versehen,
solange die zugehoerigen Originalrenderer/-aktionen fehlen. Keine Ersatzlogik
und keine nur optisch wirksamen Schalter. Profil-Wetter/-Traffic ist davon
getrennt und bereits implementiert. Auch die Zeichnen-/Messenlogik und weitere
Kartenaktionen benoetigen noch einen vollstaendigen Standalone-Abgleich.

Validierung: `tools/efb-display-ui-selftest.cjs` vergleicht Original- und
kompilierte Menuequellen in der echten EFB-Seite mit lokalen Fixtures:
Sichtbarkeit auch nach neuen Snapshots/Reload, Direktlinie, Leg-Dauer,
Flugzeugsymbol, Menue-Scrolling/Position bei Portrait/Landscape,
Sitzungswechsel und Spurwiederherstellung. Externe Requests sind blockiert.
Node-Tests decken Sampling/Trimmen, ungueltige gespeicherte Punkte und die
lokale HTTP-Sitzungskennung ab. Ein echter MSFS-/Coherent-Sichttest steht aus.

Zusaetzlich PASS: vollstaendiger Standalone-Seitenstart ohne JavaScript-Fehler
(`tools/standalone-display-ui-selftest.cjs`), inklusive originaler
applyMapHintEffects, Leg-Dauer und Flugzeugsymbol. 25 Presentation/Web-Tests,
18 lokale HTTP-Tests, Profil-UI und Missions-Interface-Regression PASS.
Windows-Testbuild `/tmp/GA-Tracker-display-parity-check.exe` erstellt;
keine Veroeffentlichung und kein behaupteter MSFS-Laufzeittest.

### 2026-09-10: Gemeinsamer Autozoom und Terrain-Avoid-Kartenlayer

Prioritaet nach User-Abgleich: Autozoom und Terrain Avoid zuerst. Karten-Wetter
und Karten-Traffic bleiben vorerst ausgeklammert; naechster relevanter
Wetter-Schritt ist das Regen-Overlay, nicht ein kompletter Wetter-Nachbau.

- `map-autozoom.js` enthaelt die Standalone-Implementierung aus sync.js:
  Flugphase, AGL/GS, TAS/CRZ, Vorausschau, Ziel-/POI-Fokus, sichtbarer Ausschnitt,
  weiche Zoomschritte, manuelle Zoom-Haltefunktion und Follow-Unterbrechung beim
  Verschieben. Auch die Low-FPS-Pan-Gates sind gemeinsam. EFB verbindet seine
  lokalen Flug-/Routendaten und gespeicherten Follow-Zustand mit diesem Code.
  Zielauswahl veraendert keine Tracker-Missions- oder Navigationsautoritaet.
- `map-terrain-avoid.js` enthaelt den originalen Terrarium-Canvas-Layer aus
  map.js: Farb-/Clearance-Schwellen, maximal Quellzoom 13, Elternkacheln bei
  hoeherem Zoom, RAM-/Rendercache, Hoehen- und Zeitgates sowie Pause nach der
  Landung/Wiederaufnahme in der Luft und geplante CRZ als Fallback.
  Eine kleine gemeinsame Fehlerkorrektur laedt bei fehlendem Speicherwert
  die vorgesehenen 500/1000 ft statt Number(null)=0. Gespeicherte 0 bleibt 0.
- EFB-Steuerung und Untermenues werden jetzt freigeschaltet. Follow zeigt das
  gleiche Ziel-/Pin-Symbol und nutzt dieselbe Bedienung wie die Standalone.
- `GET /api/v1/terrain-tiles/{z}/{x}/{y}.png` liefert nur gueltige Terrarium-
  Koordinaten bis Zoom 13. Die Quelle ist fest, kein freier URL-Proxy. Kacheln
  nutzen denselben bestehenden Tracker-Navigationscache (180 Tage TTL) wie
  Hoehenabfragen. Gleichzeitige Raw-/Hoehenzugriffe teilen Downloads; die
  Hoehendekodierung haengt nicht mehr von einem Validator-Seiteneffekt ab.
  Das EFB greift lokal zu; kein neuer Relay-/Cloudflare-Datenpfad, keine
  Aenderung der Telemetrie- oder Missionsintervalle.
- Standalone und EFB laden dieselben Quellmodule; der vorhandene Asset-Sync
  erstellt die Chrome-49-kompatiblen Fassungen. Keine separate Autozoom- oder
  Terrain-Entscheidungslogik im EFB-Host.

Pruefung: `tools/efb-autozoom-terrain-ui-selftest.cjs` vergleicht Original- und
kompilierte Quellen auf echter Leaflet-Karte und Canvas: Boden/Abflug/Reise/
Anflug, manuelle Zoomwahl, Follow/Drag, Wegpunktauswahl, Terrain-Pixel,
Quell-Overzoom, paralleler Kachelabruf, Landung/Abheben, Verbindungsausfall,
CRZ-Fallback und gespeicherte Einstellungen nach Reload. HTTP-Tests pruefen
PNG-Antwort, Koordinatengrenzen und Fehlerpfad; Cache-Test prueft gleichzeitig
Overlay plus Hoehenabfrage sowie Wiederverwendung nach Neustart ohne Netz.
Externe Requests sind in Browser-Tests blockiert. Echte MSFS-/Coherent-
Darstellung und Laufzeit muessen im naechsten Sim-Test bestaetigt werden.
Noch nicht ausgerollt.

Validierung dieses Schritts abgeschlossen: 34 Node-Tests plus 19 lokale
HTTP-Tests PASS; Autozoom/Terrain-Browsertest (Original/kompiliert), komplette
Standalone-Anzeigeseite, EFB-Profil und Missions-Interface-Regression PASS.
Unveroeffentlichter Windows-Testbuild:
`/tmp/GA-Tracker-autozoom-terrain-check.exe` (pkg node18-win-x64).

### 2026-09-10: Gemeinsame Seitenmenüs, Regenradar und E6B-Schrift

Lokaler Folgeschritt, noch nicht veröffentlicht. Wetter-/Traffic-Ausbau bleibt
wie vereinbart zurückgestellt; das Niederschlagsradar ist ausdrücklich enthalten.

- Das EFB lädt jetzt `checklists.js` aus derselben Quelle wie die App (für
  Coherent kompiliert). Original-Startseite, Standardlisten, Kapitel, Häkchen,
  Editor und Unteransichten ersetzen den reduzierten EFB-Nachbau. Die
  Checklistenbreite kommt wieder aus `styles.css`. Tracker-Customlisten werden
  über einen kleinen Datenadapter ergänzt; ihre Daten werden nicht durch
  EFB-Cloud-Polling überschrieben. Lokale Häkchen nutzen den Originalspeicher.
- Mission Control verwendet weiterhin den gemeinsamen Renderer. Cargo-Aktionen
  gehen über die vorhandene Tracker-Intent-Queue; die UI bestätigt keinen
  Manifestwechsel vor dem ACK. Bordbuchfelder werden mit dem gemeinsamen
  Manifest-Core und den aktuellen allowedActions geprüft. Die Missionssemantik
  bleibt unverändert.
- `airport-radio.js` und `map-tool-focus.js` enthalten die unveränderte
  Frequenzzuordnung bzw. Karten-/Profilmarkierung aus app.js. Radio, Nearest und
  Warnungslisten beziehen öffentliche Daten über den lokalen, gecachten
  Profiltransport. Dieser erlaubt zusätzlich nur die festen Airports-/Navaids-
  und RainViewer-Metadaten-Endpunkte; keine beliebigen URLs.
  Der Kartenkontext überträgt Start-/Ziel-ICAO ausdrücklich, damit ausgeschriebene
  Flugplatznamen nicht irrtümlich als Kennung für Frequenzabfragen dienen.
- `map-layer-controls.js` ist die gemeinsame Klick-/Schließlogik und Radarquelle.
  Die zuletzt verfügbare RainViewer-Aufnahme nutzt dieselben URL-Parameter,
  Deckkraft und Zoomgrenze sowie `ga_radar_active`. Das geöffnete Layer-Menü
  wechselt in den Kartenrahmen, damit der gefilterte Kartencontainer es nicht
  unter Kompass/Overlays einsperrt. Beim Schließen kehrt es in Leaflet zurück.
  Gemeinsame CSS-Regeln neutralisieren Formular-Textfarben und 48px-Mindesthöhen
  der Radio-/Checkboxen; die Liste scrollt innerhalb des verfügbaren Rahmens.
- EFB-Textnormalisierung erhält jetzt Unicode (NFC), statt Symbole und Einheiten
  pauschal in ASCII umzuwandeln. Weitere fest kodierte ae/oe/ue-UI-Texte wurden
  korrigiert. Das ersetzt keine fehlenden Schriftdateien oder Engine-Glyphen.
- `e6b/e6b-svg-compat.js` wird von beiden E6B-Oberflächen benutzt: Ohne SVG
  `paint-order` entsteht der helle Schriftrand durch eine separate Textkopie
  hinter der unveränderten dunklen Schrift. Moderne Browser behalten ihren
  bisherigen Renderpfad. Der Coherent-Eingabe-/Layoutadapter bleibt erhalten.

Nachweise: 31 Node-Tests für EFB-Assets/Protokollsyntax, Kartenkontext und lokalen Datentransport;
`tools/efb-sidebar-layer-ui-selftest.cjs` vergleicht Original und Kompilat mit
Fixture-Daten (Home, Häkchen/Persistenz, Tracker-Listen/Umlaute, Radio/Nearest,
Cargo-ACK-Sperre, Bordbuchfelder, Kartenfokus, Radar, Rotation/Schließen und
simuliertes fehlendes paint-order). Screenshots unter
`/tmp/ga-sidebar-layer-check`. Standalone-Einstiegsseite wird separat gestartet.
Windows-Testbuild: `/tmp/GA-Tracker-sidebar-radar-check.exe`; kein Upload.

Weiterhin keine vollständige Funktionsparität behaupten: Direct To aus dem
Seitenmenü und der separate manuelle Sim-Gewichtsabruf besitzen im EFB noch
keinen passenden Command-Adapter und sind dort deaktiviert. Ergänzende
Flugplatzdetails (Runway-/Wiki-/AIP-Datenpfad und Browsernavigation),
Community-Veröffentlichung aus dem EFB sowie sämtliche verbleibenden
Unterdialoge brauchen weitere Prüfung. Wetteranalyse/Traffic bleiben bewusst
zurückgestellt. E6B-Schrift, Font-Fallbacks und Interaktion sind im realen
MSFS-Coherent-Feldtest noch zu bestätigen.

### 2026-09-10: Direct To, Sim-Gewichte und Platzdetails im gemeinsamen Seitenmenü

Lokaler Folgeschritt; noch kein Release/Upload.

- `map-direct-to-core.js` extrahiert Startauswahl und Zwei-Punkt-Route aus dem
  App-Direct-To. App und Tracker verwenden diese Funktionen. Im EFB sendet
  derselbe Nearest-/Platz-Button einen authentifizierten `airport_direct_to`-
  Toolauftrag. Der Tracker prüft Koordinaten, frische Live-Position und
  Navigationsrevision. Aktive Missionen werden nicht überschrieben: der
  bestehende explizite Abort bleibt vorgeschaltet, danach wird neu gewählt.
- Die private Route liegt als `navigation-route-v1.json` im Trackerordner.
  Sie ist **kein** Mission-Run, erzeugt kein Manifest und keine Szeneneffekte.
  EFB und Toolbar lesen dieselbe Kartenprojektion; Wegpunktwarnungen nutzen
  diese Route ebenfalls. Sobald eine echte Mission projiziert wird, wird die
  vorherige private Route entfernt, damit sie nach Missionsende nicht wieder
  erscheint. Das repliziert noch keine private Tracker-Route in die entfernte
  Browser-App; deren bestehender eigener Direct-To-Ablauf bleibt erhalten.
- `read_payload` ruft den vorhandenen `refreshPayloadSnapshot(12)`-/SimConnect-
  Leseweg auf. Gleichzeitige Abrufe teilen den laufenden Read, auch wenn eine
  Mission aktiv ist. EFB aktualisiert `aircraftPayloadStatus` erst aus der
  Antwort; Manifest/Payload-Set werden nicht angerührt. Nach SimConnect-
  Reconnect wird der Leseadapter neu gebunden.
- `airport-details.js` enthält die ursprüngliche OpenAIP-Pistenformatierung,
  Auswahl, OSM-Fallbacks und Cachezeiten aus App/map. Der EFB-Adapter liefert
  rohe Airports aus dem bestehenden lokal gecachten Aviation-Datenpfad.
  `airport-aip.js` enthält die originale Länderauswahl/URL-Erzeugung. AIP-Klicks
  öffnen über den Tracker den PC-Standardbrowser; der Server akzeptiert nur
  ICAO/Land und baut die feste AIP-URL selbst.
- `/api/v1/cockpit/tools` nutzt die bestehenden Cockpit-Sitzungen,
  Origin-Prüfung, begrenzte Befehlsrate und Deduplizierung (auch für laufende
  Requests). Diese Tools sind ausdrücklich keine Mission-Intents.
- Die originale Seitenansicht besitzt keinen separaten Wiki-Abschnitt; hier
  wurde keiner erfunden. Allgemeine Wetteransichten bleiben zurückgestellt.
- Nebenbefund im gemeinsamen Code behoben: ein 80-ms-Resize-Timer der
  Platz-Minimap wird beim Entfernen der Karte abgeräumt. Schnelle Antworten
  und Ansichtswechsel greifen so nicht auf entfernte Leaflet-Panes zu.

Verifikation: Node-Tests für Tool-Service, HTTP-Sitzungsgrenzen, Projektion,
Datenadapter und Client; UI-Test in Original und Coherent-Kompilat für
Direct-To-Klick/ACK/Kartenübernahme, Gewichte/Stationen, Pisten und AIP sowie
bisherige Menüprüfungen. Standalone-Einstiegsseite und Missionsregressionen
separat geprüft. Windows-Testbuild unter `/tmp/GA-Tracker-cockpit-tools-check.exe`.
PC-Browseraufruf und echte SimConnect-Gewichte benötigen den Windows-/MSFS-Test.

### 2026-09-10: Gemeinsame Routenbearbeitung in App, EFB und Toolbar

Lokale Umsetzung, noch kein Rollout. `navigation.route.v1` kündigt den neuen
App-/Relay-Vertrag an; ältere Tracker und Web-geführte Missionen behalten den
bestehenden App-Pfad.

- `map-route-edit-core.js` extrahiert die Standalone-Auswahl des Routensegments
  (kleinster Umweg), die Snap-Gewichtung und die Änderung der Zwischenwegpunkte.
  EFB/Toolbar bieten den gleichen 44-px-Klickbereich auf der Routenlinie,
  verschiebbare Zwischenpunkte und den Löschen-Button im Popup. Start und Ziel
  bleiben fest. Missions-POIs werden nicht als normale Wegpunkte umgedeutet.
- `map-navigation-client.js` hält bestätigte Route und ausstehende Kartenänderungen
  auseinander. Eigene Eingaben werden sofort dargestellt und der Reihe nach
  bestätigt. Nach einem Konflikt werden nachfolgende, nun möglicherweise falsch
  indizierte Änderungen verworfen; es gibt kein blindes Replay nach Timeout.
- Lokales HTTP verwendet die vorhandenen Cockpit-Sitzungen. Die entfernte App
  verwendet denselben Tool-Service über den vorhandenen Pilot-/PIN-Relay-Pfad
  (`navigation_route_request`/`navigation_route_ack`). Doppelte Befehls-IDs werden
  dedupliziert. Bestätigte Änderungen werden sofort verteilt; die normale
  Statusmeldung enthält zur Wiederaufnahme lediglich Routen-ID und Revision.
  Der 500-ms-Telemetrieintervall wird nicht verändert.
- Private Direct-To-Routen und deren Zwischenpunkte werden im Tracker gespeichert.
  Ein expliziter Bearbeitungsklick kann eine vorhandene private App-Route in einen
  noch leeren Tracker übernehmen. Eine bestehende Tracker-Route wird beim
  Verbinden nicht ungefragt von einem alten App-Speicherstand überschrieben.
- Bei Tracker-geführten APT-Runs liegt die bearbeitete Navigationsroute mit eigener
  Revision am bestehenden Run. Sie verändert weder Cargo/Signaturen noch
  Ausführungszustand, MissionTruth, Start/Ziel oder Szenenanker. Alle Karten- und
  Warnungsprojektionen verwenden diese Route. Route Reset stellt die ursprüngliche
  Missionsroute wieder her. Eine laufende Behördenkontrolle blockiert Änderungen
  mit derselben Bedingung wie die App. Andere Missionsrezepte bleiben gesperrt.
- Ein veraltetes vorberechnetes Routenprofil wird nach einem Umweg nicht auf die
  neue Strecke gestreckt; die Ansichten berechnen es über den vorhandenen
  Terrain-/Profildatenweg neu.

Grenzen: freies Versetzen von Missionszielen/POIs und weitere Missionsrezepte
gehören nicht zu dieser APT-Stufe. Der vorhandene EFB-Schalter für Snapping bleibt
bis zur Übernahme seiner vollständigen Nav-/Reporting-Point-Datenansicht gesperrt;
freies Setzen und Verschieben ist angeschlossen. Windows-/MSFS-Coherent muss
Touch/Drag und den echten Relay-/Sim-Betrieb noch im Feld bestätigen.

Nachweise dieser Stufe: Core-/Authority-Tests für Reihenfolge, fremde Revision,
Timeout, Endpunkt-/Missionspunkt-Schutz, Behördenkontrolle, Neustart,
Persistenzfehler, Relay-Deduplizierung und erhaltene Meldepunkt-Metadaten;
HTTP-Sitzungsprüfungen und Coherent-Syntaxprüfung. Der lokale Electron-Test
`tools/navigation-parity-ui-selftest.cjs` betreibt App, EFB und Toolbar mit einem
gemeinsamen Test-Service: EFB setzt, App verschiebt, Toolbar löscht; Änderungen
werden an die App gepusht. Auch App-Direct-To und das Zurückspringen eines
Markers bei Verbindungsverlust sind geprüft. Externe Karten-/Wetterabrufe sind
in diesem Test gesperrt. Standalone-Einstiegsseite, gemeinsame Seitenmenüs
(Original/Kompilat) und Missionsregressionen bestehen ebenfalls.
Windows-Testbuild: `/tmp/GA-Tracker-navigation-route-check.exe`, 52.770.919 Bytes,
PE-Dateikennung geprüft; kein Upload/Release.

### 2026-09-10 — Navpunkt-Fangfunktion und Cache-Aktualisierung (lokal)

EFB und Toolbar verwenden beim Ziehen von Zwischenwegpunkten jetzt den bereits
mit der App geteilten 25-Pixel-Snap-Algorithmus aus `map-route-edit-core.js`.
Die ursprünglichen Kandidaten-Builder (APT, NAVAID, RPP einschließlich
Frequenzen, Meldepunkt-ICAO, Airport-Fallback und dessen Padding) wurden
unverändert nach `map-navpoint-core.js` ausgelagert; auch `map.js` ruft diese
Builder auf. Start/Ziel und geschützte Missionspunkte bleiben geschützt.
Der vorhandene Snapping-Schalter ist freigeschaltet, mit den Originaltexten und
Farben. Routenlinien-Klicks setzen wie in der App zunächst einen freien Punkt;
das Einrasten erfolgt beim Ziehen. Flughäfen ab Zoom 6, Funkfeuer/RPP ab Zoom 8.

Die Kandidaten werden über den bestehenden lokalen `/api/v1/profile-data`
Transport vorgeladen. `tracker-navpoints.js` nutzt die vorhandene Hosted Aviation
DB, deren Region-Fallback, sowie die eigenen Flughäfen-, Navaid- und RPP-Dateien.
Große Kartenausschnitte verwenden statische Daten statt unbeschränkt viele Packs
anzufordern. Die vollständigen Daten bleiben im gemeinsamen, auf 4 GiB begrenzten
`navigation-cache` im Tracker-Datenordner. Über Loopback gehen nur Kandidaten;
über das App-Relay weiterhin nur die bearbeitete Route, keine Datenbank.

Cache-Lebenszyklus:
- Aviation-Versionskatalog: beim ersten Zugriff und danach stündlich revalidieren;
  neue Cycles erhalten eigene Pack-URLs/Cache-Keys, immutable Packs bleiben lange
  lokal erhalten.
- Veränderliche Flughäfen-/Navpunkt-/Hindernisquellen: stündliche TTL-Prüfung bei
  Nutzung; auch RAM-Caches laufen ab. Je nach Zugriff und RAM-Zwischenspeicher kann
  die Übernahme bis zum nächsten fälligen Abruf dauern; kein Hintergrund-Volldownload.
- Terrarium: tägliche Revalidierung bei Nutzung; decodierte RAM-Bilder werden
  spätestens nach einer Stunde erneut gegen den Disk-Cache gelesen.
- ETag/Last-Modified erlauben HTTP 304 ohne erneuten Nutzdatentransfer. Validatoren
  sind über den Body-Hash an die gespeicherte Datei gebunden. Ungültige Downloads
  ersetzen keine gültigen Daten. Bei Netzausfall bleibt der letzte gültige Stand
  verfügbar, mit bestehendem Retry-Cooldown. Alte Cache-Dateien ohne Metadaten
  bleiben lesbar und werden beim nächsten fälligen Abruf aktualisiert.

Geprüft: Datenstandwechsel inklusive neuen Pack-URLs, Offline-Neustart,
Fallback bei fehlgeschlagenen Collections, 304/Änderung/ungültige Antwort,
Einrasten und freies Ziehen in echten App-/EFB-/Toolbar-Electron-Fenstern sowie
Routen-Synchronisierung. Lokaler Stand, kein Release; MSFS-/Coherent-Feldtest offen.

### 2026-09-10 — Nachprüfung Routenbearbeitung/Navpunkt-Cache

Gezielte Korrekturen nach Code- und Standalone-Vergleich:
- Während eines offenen Routen-ACK werden ältere nachgereichte Snapshots nicht
  mehr über neuere gelegt. Auch ein fehlerhaftes/veraltetes ACK verwirft keine
  inzwischen empfangene bestätigte Route; unpassende Folgeänderungen entfallen.
- Der 44-px-Klickbereich zieht im EFB/Toolbar mit dem Wegpunkt mit, wie die
  sichtbare Linie und wie in `map.js`.
- Änderungen an Routen-ID, Name und geschützten Punktflags lösen auch ohne
  Koordinatenänderung den notwendigen Neuaufbau der Marker aus.
- Ein gemeinsamer Cache-Download prüft Größe und Validator für jeden Aufrufer.
  Die Validierung eines weniger strengen ersten Aufrufers ersetzt die eigene
  Prüfung nicht mehr. Aviation-Kataloge, Manifeste und Packs werden bereits vor
  dem Speichern auf Dokumentstruktur geprüft; HTTP-200-Fehlerdokumente verdrängen
  keinen gültigen lokalen Datenstand.

Regressionen für verspätete Revisionen, Konflikt-ACK, unterschiedliche
Cache-Validatoren/Größenlimits und defekten veröffentlichten Katalog ergänzt.
Der Drei-Fenster-Test prüft zusätzlich die während Drag mitlaufende Hitbox und
Punktschutz ohne Positionsänderung. Darstellungs- und Seitenmenütests vergleichen
Originalmodule mit ihrem Coherent-Kompilat einschließlich Portrait/Landscape,
Umlauten, Schaltern, Radar-Layer und E6B-Beschriftung.

Verbleibende bekannte Bedienabweichung: Start-/Zielflugplatz-Popups und der
Flughafen-Info-Knopf an Zwischenwegpunkten sind im EFB noch nicht vollständig wie
in `map.js` angeschlossen; Flughafen-Einzelklick bleibt deaktiviert. Der bestehende
EFB-Kartenkontext ersetzt diesen Standalone-Ablauf nicht vollständig. Wetter und
Traffic bleiben wie vereinbart außerhalb dieser Stufe. Kein Rollout und kein
Nachweis vollständiger MSFS-/Coherent-Parität durch die lokalen Browserprüfungen.

### Gemeinsame Flughafen- und Kartenkontext-Popups (10.09.2026, lokal)

Der oben dokumentierte Popup-Nachbau ist ersetzt. `map-airport-popup.js`,
`map-context-popup.js` und `airport-weather.js` enthalten die aus `map.js` und
`app.js` herausgezogenen Originalimplementierungen. App, EFB und Toolbar verwenden
sie gemeinsam; das EFB lädt das Coherent-Kompilat. Dazu gehören Start-/Zielmarker,
Flughafen-Info an Zwischenpunkten, Direct To, Pisten, Frequenzen, METAR-Windrose,
„Was ist hier?“, anklickbare Lufträume/Objekte, ihre Kartenmarkierungen und das
Höhenband mit eigener Live-Höhe. Die alten EFB-Kontext-Renderer und deren eigene
CSS-Regeln sind entfernt.

Die Host-Brücke liefert rohe Aviation-Geometrien und Höhen-/Frequenzangaben aus
`profile-data/aviation`, begrenzt auf einen lokalen Kartenausschnitt. Darstellung,
Trefferradius und Normalisierung bleiben im gemeinsamen Code. Terrain kommt aus
dem vorhandenen Terrarium-Cache, METAR über den vorhandenen lokalen Ressourcenweg.
Ein fehlgeschlagener Terrainabruf wird nicht mehr als 0 ft ausgegeben. Geschlossene
Kontextfenster verwerfen verspätete Antworten; Scrollen/Tippen im Popup löst keinen
neuen Longpress aus.

AIP-Links sind im EFB als „im PC-Browser öffnen“ gekennzeichnet und delegieren an
den vorhandenen authentifizierten `open_airport_aip`-Cockpit-Befehl. Der Tracker
baut den Link aus ICAO/Land und öffnet den Windows-Standardbrowser außerhalb von
MSFS. Keine beliebigen URLs oder Shell-Kommandos werden aus dem Popup angenommen.
Die App behält normale Browser-Links. Fehler erlauben erneuten Klick.

Prüfung: Original und Kompilat mit realen Leaflet-Popups und lokalen Fixtures;
Flughafen/Navaid/VRP, Luftraum-/Objektmarkierung, eigene Höhe, METAR, AIP-Weitergabe
und Fehler/Wiederholung, Portrait/Landscape, spätes ACK nach Schließen und
Routenmarker. Zusätzlich der vollständige App/EFB/Toolbar-Routentest. Wetter und
Traffic als eigenständige Kartenfunktionen bleiben zurückgestellt; das originale
METAR-Widget ist Teil der Flughafen-Popup-Parität. Der allgemeine Karten-Einzelklick
(Tooltip/Panel-Schalter) ist weiterhin ein separater offener Punkt. Kein Rollout;
MSFS/Coherent und der tatsächliche externe Windows-Browser müssen im Sim getestet
werden.

### Lokale Telemetrie und verbleibende Kartenbedienung (10.09.2026, lokal)

Der lokale EFB-/Toolbar-Snapshot folgt jetzt jedem verfügbaren SimConnect-Sample
(bestehende Abfrage alle drei Sim-Frames). Der Tracker veröffentlicht ihn vor der
500-ms-Schranke. Missionsverarbeitung, Warnungsberechnung und Cloudflare-Telemetrie
behalten ihren bisherigen Takt; die lokale Beschleunigung erzeugt keinen
zusätzlichen Cloudflare-Traffic. Ein HTTP-Aufruf mit `after=localRevision` wartet
auf eine neue Revision, höchstens 1,5 Sekunden. Pro Ansicht bleibt nur ein Abruf
offen; langsamere Ansichten erhalten den neuesten Stand ohne Frame-Warteschlange.
Ältere Tracker ohne Revision behalten begrenztes Polling. Verbindungsabbrüche
entfernen Flugzeug, Live-Anzeigen und eigene Höhe im Kartenkontext.

Die Struktur der Route wird weiterhin separat abgefragt. Die aktuelle Position,
Peilung und der Fortschritt werden mit `map-navigation-geometry.js` aus frischer
lokaler Telemetrie berechnet; Tracker und EFB verwenden dieselben Funktionen.
Fehlende Flugplatzhöhen bleiben unbekannt und werden, soweit vorhanden, aus der
Flugplatzdatenbank ergänzt. Direct To erhält vorhandene Höhen einschließlich
echter 0 ft.

`map-drawing.js` und `map-single-click.js` enthalten die extrahierten
Standalone-Implementierungen: Zeichenleiste, Freihand/Linien, gezielter Radierer,
Lineal mit verschiebbaren Endpunkten sowie Karten-Einzelklick mit Tooltip und
Flughafen-/Funkfeuer-/Meldepunkt-Panels. Das EFB stellt lokale Daten und den
SVG-Renderer bereit, verwendet aber keine eigene vereinfachte Bedienlogik mehr.
Der zuvor offene Einzelklick-Punkt ist damit angeschlossen. Der METAR-Link
„Manuell suchen“ verwendet im EFB ebenfalls den authentifizierten PC-Browser-Weg
mit validierter ICAO und festem URL-Muster; die App behält den normalen Link.

Prüfung: 53 gezielte Node-Tests erfolgreich, darunter wartender lokaler Abruf,
parallel erreichbare Endpoints, zusammengefasste Samples und Disconnect.
Original-/Coherent-Kompilat-Popuptest mit Zeichnen, gezieltem Löschen, Lineal,
Einzelklick-Modi, verspäteten Antworten und Höhen-Fallback erfolgreich.
Vollständiger App/EFB/Toolbar-Routentest erfolgreich. Windows-Test-EXE gebaut
(53.054.991 Bytes, PE-Signatur geprüft). Noch kein Rollout; tatsächliche Bildrate,
Touchbedienung in Coherent und Browseröffnung unter Windows bleiben Sim-Prüfungen.

### Wegpunktführung und Vorhersagelinien (10.09.2026, lokal)

Die vier anschließenden Review-Befunde sind behoben:

- Lokale Telemetrie fordert nur den dynamischen Profilframe an. Sie markiert
  nicht mehr bei jedem Sample den gesamten Profilhintergrund als veraltet.
- CDI-Querabweichung und Anflugkurs stammen aus der originalen Standalone-
  Wegpunktauswahl. Das zuvor spiegelverkehrte Querabweichungsvorzeichen entfällt.
- `map-navigation-geometry.js` enthält jetzt die aus `sync.js` extrahierte
  Auswahl des aktiven Legs, den bestehenden 0,5-NM-Wechsel und die manuelle
  Wegpunktwahl. App, Tracker und EFB verwenden diese Funktionen gemeinsam.
  Die Auswahl bleibt bestehen, wenn das Flugzeug nach dem Wechsel noch näher
  am vorherigen Segment liegt. Schnelle lokale Samples aktualisieren die
  Geometrie sofort; automatisches Weiterschalten behält den Standalone-Takt.
- Ein explizit leerer Routensnapshot entfernt Route, Fortschritt und magentafarbene
  Ziellinie. Profilzoom-/Höhendaten werden ebenfalls bereinigt. Verspätete
  Höhenantworten dürfen eine gelöschte oder inzwischen geänderte Route nicht
  wieder darstellen. Ein einzelner fehlgeschlagener Abruf löscht keine Route.

Die Kartenvorhersage fehlte im EFB bisher, obwohl Punkte für das Höhenband
vorhanden waren. `map-prediction.js` enthält nun die originalen 1-/2-/5-/10-Minuten-
Punkte und ihre Leaflet-Darstellung für beide Oberflächen: gleiche GS-/V/S-
Glättung, gestrichelte Linie, Zeitmarker und Terrain-/Luftraumfarben. Das
Höhenband verwendet dieselben Punkte im originalen `profile.js`, sowohl in RTE
als auch HDG. Terrainfarben bleiben während des nächsten Abrufs sichtbar;
nach Disconnect oder unter der ursprünglichen Geschwindigkeitsgrenze werden
Karten- und Profilvorhersage gemeinsam entfernt. Verspätete Antworten werden
verworfen. Die Darstellung erzeugt keine neuen Warnungen oder Audioaufträge.

Die magentafarbene Linie verwendet bereits den gemeinsamen Standalone-Stil.
Ihre Zielauswahl und die dazugehörigen Kurs-/Distanzanzeigen hängen jetzt an
derselben Wegpunktlogik und reagieren sofort auf manuelle Auswahl. Lokaler
Telemetrietakt und der unveränderte 500-ms-Cloudflare-Takt bleiben getrennt.

Prüfung: 43 gezielte Node-Tests erfolgreich. Electron-Vergleich mit Original-
und Coherent-kompilierten Modulen prüft echte Kartenlinien, Farbpriorität bei
fehlender Terrainhöhe, manuelle Zielwahl, Vorhersagemarker im RTE-/HDG-Canvas,
Routenlöschung und verspätete Antworten. Bei 20 Positionssamples werden keine
vollständigen Profil-Neuzeichnungen angefordert. Der bestehende Profil-/Layout-
Test und der vollständige App/EFB/Toolbar-Routentest bestehen ebenfalls.
Sichtvergleich der Original-/Kompilat-Screenshots durchgeführt; bestehende
Anzeige-/Kartentisch-Tests ebenfalls erfolgreich. Windows-Test-EXE gebaut
(53.081.536 Bytes, PE-Signatur geprüft). Kein Rollout; die Prüfung im
tatsächlichen MSFS/Coherent bleibt erforderlich.

### Abschlussprüfung und Releasekandidat v399 / Desktop 1.6.10 (10.09.2026)

Die Abschlussprüfung korrigiert zusätzlich eine stehenbleibende magentafarbene
Ziellinie bei Telemetrieabbruch sowie einen möglichen Drag-Abschluss nach bereits
gelöschter Route. Der gemeinsame Autozoom wurde erneut mit Original-/Kompilat-
Szenarien für Boden, Abflug, Reiseflug, Zielnähe, manuellen Zoom, Follow und
Terrain-Avoid verglichen. Ergebnis: gleiche Entscheidungen und Pixelwerte.

534 App-/Runtime-Regressionen, 28 EFB-Shell-Tests und 48 Desktop-Tests bestehen.
Die lokale Navigations-/Prediction-Prüfung bestätigt auch das Ausblenden von
Ziellinie und CDI bei Disconnect. Cache v1735, EFB-Assetrevision 39901 und Tracker
v399 bilden den Releasekandidaten. Desktop 1.6.10 enthält die gemeinsame
Pax-Filterkette für die PC-Ausgabe; die Cloud-Audiospeicherung übernimmt das
zusätzliche Klangfeld. Das EFB-Community-Paket bleibt unverändert. Die Prüfung
auf dem echten Windows-/MSFS-System ist weiterhin der anschließende Feldtest.

Rollout: Quellstand `d30b8df64` ist auf origin/main veröffentlicht. Die Releases
`v399` und `tracker-desktop-v1.6.10` sind veröffentlicht; beide EXE-Downloads
wurden vollständig heruntergeladen und gegen lokale Größe und SHA-256 geprüft.
Der Alpha-Runtime-Zeiger wird auf v399 gesetzt; Stable bleibt unverändert.
Der Desktop-Installer 1.6.10 steht zum manuellen Feldtest bereit. Der automatische
Desktop-Update-Zeiger bleibt bis zum Windows-Installations-/Start-/Update-Test
unverändert (Release-Workflow Abschnitt 3a).

Die Cloud-Audiospeicherung mit `audioStyle` wurde als Worker-Version
`27c2431f-bc08-4d7c-bf2c-e31b192b75fc` veröffentlicht. Das isolierte Ausgangsbundle
war bytegleich zum bisherigen Live-Worker; fremde Admin-Änderungen aus dem
Worktree sind nicht Teil dieses Deployments.

### EFB-Feldbefund: fehlende Glyphen und überhohe Audio-Checkboxen (10.09.2026)

Das Foto nach v399 zeigt fehlende Emoji-/Symbolglyphen und vertikal verzogene
Checkboxen. Die gemeinsame Classic-Formularregel setzt auch Checkboxen auf
mindestens 48px. `#mapVoiceMenu` begrenzt nun ausdrücklich alle Checkboxmaße
auf 14px und neutralisiert deren Formular-Padding/Schattierung; die volle
Label-Fläche bleibt klickbar. Diese Korrektur gilt in App und EFB gemeinsam.

Coherent besitzt keinen verlässlichen systemweiten Unicode-Fallback. Der
EFB-Host liefert deshalb fest versionierte, unveränderte Noto-Text-/Mono-/
Symbolfonts und OpenMoji 16.0.0 als COLRv0-TTF lokal aus der Tracker-EXE.
Quellen und Lizenzen liegen in `ga-tracker-client/efb-fonts`. Die vorhandenen
namentlichen App-/Instrumentenschriften bleiben zuerst im Stapel; nur der
EFB-Adapter ergänzt fehlende Zeichen vor dem generischen Last-Resort-Font.
Canvas-Schriftzuweisungen des gemeinsamen Höhenbands bekommen beim EFB-Build
denselben Fallback. Ein kleiner DOM-Adapter hält ZWJ-Emojis wie den Piloten in
einer gemeinsamen Schrift, auch bei dynamisch nachgeladenen Inhalten.
Text, Handler und Missionslogik ändern sich dadurch nicht.

23 Node-Tests bestehen, einschließlich lokaler Font-Endpunkte, COLR-Version 0,
CSS-/HTML-Escaping und Canvas-Fallback. Der Electron-Test mit dem ausgelieferten
EFB-HTML prüft geladene lokale Fonts, 14px-Checkboxen, Label-Klicks, dynamische
ZWJ-Symbole sowie 784px-/440px-Menügrenzen; Screenshots wurden geprüft.
Der bestehende Navigations-/Prediction-/RTE-/HDG-Test besteht ebenfalls.
Windows-Test-EXE `/tmp/GA-Tracker-efb-font-check.exe` erfolgreich gebaut.
Assetrevision 39902 ist ein lokaler Folgestand; noch kein Rollout. Der tatsächliche
MSFS-/Coherent-Sichttest steht aus.

Ergänzung auf Nutzerwunsch: Auch die bisher extern geladenen Original-App-Fonts
DSEG7 Classic Bold 0.46.0, Caveat 600, Oleo Script 400/700 und Share Tech Mono
werden lokal als statische TTF gebündelt. Der Kompass behält MS33558. Nur beim
Ausliefern der EFB-Styles entfallen die Google-Fonts-Imports und die externe
DSEG-WOFF2-Quelle; die ursprünglichen Familien und Gewichte bleiben erhalten.
Noto Sans Math schließt zusätzlich die durch direkte cmap-Prüfung gefundenen
Lücken für Minuszeichen und Pfeile (−, →, ↻). Die reine Electron-Sichtprüfung
hatte diese zunächst durch Systemfont-Fallback verdeckt.

25 Node-Tests prüfen jetzt auch die tatsächlichen Glyphen, statische TTFs ohne
variable Achsen, lokale Originalfont-URLs und unveränderte App-Quellen. Der
EFB-Render-Test lädt alle zehn lokalen Font-Dateien bei blockierten externen
Ressourcen und besteht für 784px und 440px. Noch kein Rollout dieses Folgestands.


### Abschließende Schrift-/Menüprüfung, Release v400 (10.09.2026)

Die Abdeckung umfasst Toolbar, Audio, Anzeige/Untermenüs, Höhenband/Canvas,
Kompass, Kartenpopups, Layer, Seitenmenü mit Checklisten/Frequenzen/Platzdetails,
Manifest/Banner sowie E6B im eigenen iframe. Dynamische HTML-/SVG-Knoten mit
expliziten Schriftstapeln erhalten nun ebenfalls denselben Fallback; der
Adapter verarbeitet hinzugefügte Teilbäume, keine vollständigen DOM-Scans pro
Telemetrietakt. SVG-Inhalte und Inline-Schriftprioritäten bleiben erhalten.
Die bisherigen Zeichenersetzungen (FLIP/X/ASCII-Minus) im Kartentisch-Fragment
entfallen zugunsten der Originalsymbole aus index.html.

Das Audio-Menü nutzte im EFB bisher den vereinfachten Cockpit-Client-Fallback.
Die bisherigen Inline-Funktionen aus index.html liegen jetzt in der bereits
geteilten map-profile-controls.js. Dadurch verwenden App und EFB dieselbe
Portalpositionierung, Buttonmarkierung und Resize-/Orientierungsbereinigung.
Audio-/Profileinstellungen verlieren ihren Außenklick-Handler nicht mehr nach
einem Innenklick (bisher once-Listener). Keine Änderung der Missionsaktionen.

25 Node-Tests sowie sechs lokale Electron-UI-Läufe bestehen: Font/Audio/E6B,
Anzeige, Sidebar/Layer, Kartentisch, Popups und Navigation/Prediction. Der
Menütest vergleicht Originalquelle und kompiliertes EFB-Modul bei Toggle,
Innen-/Außenklick und Orientationchange; E6B prüft die tatsächlichen geladenen
SVG-Textstapel. Die übrigen Vergleichsläufe prüfen unter anderem Checklisten,
Frequenzen, Platzdetails, AIP-Weitergabe, Toolbar-Handle und Layer-Außenklick.
Schriften laden im Test ausschließlich lokal; MSFS/Coherent bleibt separat
im Feld zu prüfen. Releaseziel: Tracker v400, EFB-Assetrevision 40001,
Web-Cache v1737. Desktop 1.6.10 und das Community-Package bleiben verwendbar.

Rollout: Quellstand 115887ded als Origin-Release v400 veröffentlicht und
Release-Asset über Größe/SHA-256 verifiziert (58.321.367 Bytes,
287129c312ac6d6f62731b6b763dc88d7d1a05ee932e7efb3d6f8221d896b79b).
Alpha-Kanal zeigt auf dieses unveränderte Artefakt; Stable bleibt v356.
Der abschließende Kanal-Push erhöht den Web-Cache auf v1738.


### Alpha v401: Nachbesserung nach dem Symbol-/Seitenmenü-Feldtest vom 10.09.2026

- v400-Feldtest zeigt weiterhin fehlende Glyphen. Farbfont-Unterstützung neuerer
  Coherent-Produkte darf nicht für MSFS vorausgesetzt werden. EFB-Symbole werden
  daher aus den bereits lizenzierten Fonts als lokale SVG-Pfadgrafiken exportiert;
  HTML-Text bleibt erhalten. Gemeinsames Profil nutzt in der EFB-Kompilierung
  dieselben Grafiken für Canvas-Icons, auch in gemischten Labels.
- Shared-Drawer behält die App-Breiten 86vw/max.390px bzw.94vw/max.420px. Der EFB
  berechnet das bisherige CSS-min-Ergebnis in Pixeln (inkl. Scrollbarbreite), ohne
  die gemeinsamen Quelldateien oder Menünavigation zu verändern. Warnungs-/Radio-
  Zeilen erhalten die gleichen Spaltenmaße per Flex; E6B-Flip behält die App-Größe.
- `font-ui-probe` protokolliert Assetstand, geladene Symbolgrafiken, Theme,
  Drawerbreite und Font-API/CSS-min-Unterstützung. Keine Telemetrie-Scans.
- Nachweis lokal: getrennte Browser-Session blockiert zusätzliche Fonts; Icons
  und Text bleiben erhalten. Breitenvergleich gegen die unveränderte CSS-Regel
  bei 440/590/894px, gemeinsame Menü-/Sidebar-Interaktionen und Canvas-Labels.
  Dies ersetzt **keinen** MSFS-Test. SVG-Text/native Select-Optionen bleiben auf
  Fontdarstellung angewiesen; kein vollständiger Glyphenersatz für diese Flächen.

Tracker v401 enthält Assetrevision 40101. Das bestehende EFB-Community-Paket
und der Desktop-Installer 1.6.10 können diesen Host unverändert laden.

### 11.09.2026: Feldbefund v401 – Symbole und Karteninstrumente (lokale Korrektur)

Der neue Trackerlog belegt die Ursache des Symbolausfalls: `symbols.js` und
alle 231 Basisgrafiken werden geladen (`loadedSymbols=233` einschließlich
Farbvarianten), `emoji-text.js` scheitert dagegen mit `Unexpected identifier
'code'` in Zeile 1. Der Server erzeugte den Browser-Fonthelfer über
`fontFallback.toString()`. In pkg-Bytecode liefert dies `[native code]` und
keinen auslieferbaren JavaScript-Quelltext. Der gemeinsame Helfer liegt jetzt
als explizites Quelltext-Asset vor; Node und Browser verwenden dieselbe Datei.
Keine zusätzliche Schrift-/Unicode-Heuristik oder periodischen DOM-Scans.
Der Log zeigt außerdem einen Coherent-Parserfehler bei `!await unlock()`;
die gemeinsame Audio-Player-Datei klammert das Await-Ergebnis jetzt explizit.

Weitere verifizierte Korrekturen:
- E6B: explizite Coherent-Pixelmaße werden mit der Zeichenauflösung erhöht.
  Zuvor blieben sie fest, während die Gegenskalierung kleiner wurde; daher
  schien Plus an den Auflösungsgrenzen zu verkleinern. Der zusätzliche EFB-
  Faktor 0.7 entfällt. Außenring-Pan nutzt dieselben Trefferradien wie die App
  (Front 0.36–0.58 der Referenzbreite; Wind 240–286 SVG-Einheiten).
- Uhr/Rechner: gleiche Maus-Fallbacks neben Pointer-Events; Verschieben löst
  keine Dial-Aktion aus, Pointer-Cancel startet keinen Timer. Die vorhandene
  Uhr-Größenwahl wird auf 50/100/150/200 Prozent erweitert; der Rechner erhält
  denselben Größenknopf. Beide Oberflächen übernehmen die gemeinsamen Änderungen.
- Uhr: 60 Teilstriche werden im EFB als SVG-Geometrie mit den vorhandenen
  Radien/Farben gezeichnet, statt conic-gradient und CSS-Masken vorauszusetzen.
- E6B-Kontrast: vorhandene Workbench-SVGs verwenden `xlink:href` ohne xmlns:xlink.
  HTML-Insertion toleriert das, der XML-Parser der Halo-Korrektur nicht. Die
  fehlende Namespace-Deklaration wird ergänzt. Coherent erhält getrennte Halo-
  und Tintenschichten in den originalen Farben statt paint-order vorauszusetzen.

Recherchebasis: Coherent GT dokumentiert TTF, TTC und OTF sowie separate Dateien
für Fett/Kursiv (keine garantierte Synthese fehlender Schnitte):
https://coherent-labs.com/Documentation/cpp-gt/dd/d09/font_usage.html
Das ist keine pauschale MSFS-Unicode-Whitelist. Normale Schriftzeichen hängen
von Fontabdeckung und geladenem Schnitt ab; Emoji-/UI-Symbole werden durch die
lokalen SVG-Pfade von diesen Font- und Farbschriftabhängigkeiten getrennt.
SVG-Text und native Select-Optionen bleiben Schrifttext. Moderne Gameface-
Dokumentation ist weiterhin kein Beleg für die konkrete MSFS-Engine.

Nachweise: `tools/efb-packaged-font-smoke.cjs` wurde mit dem Tracker-pkg-Manifest
als node18-macos-x64-Binary gebaut und ausgeführt: `packaged=true`,
`helperSourceStripped=true`, `ok=true`. Dies prüft reale Bytecode-/Asset-
Auslieferung, ersetzt aber keinen Windows-/MSFS-Test. Der Instrumententest
`tools/efb-utility-input-ui-selftest.cjs` prüft echte Mausereignisse, Dial-Aktionen,
Größenwahl, Pan und monotones Zoom auf beiden E6B-Seiten sowie die tatsächlichen
Workbench-Labels (180 Halo-Zahlen, dunkle Füllung, kein überlagernder Strich).
Der erste parallel zu Electron gestartete Audio-Test überschritt seinen festen
700-ms-Testzeitraum; isoliert bestehen alle 38 EFB-/Audio-Tests. Der In-Sim-Sicht-/Bedienungstest bleibt offen.

Abschlussprüfung: Instrumenttest (einschließlich Pointer-Cancel und unterdrücktem
Doppel-Klick durch kompatible Mausereignisse), Font-/Audio-Menütest mit gesperrten
Font-Downloads und Seitenmenü-/Layer-Differentialtest bestehen. Gemeinsame
Drag-/Skalierungsfunktionen sind in App und EFB-Fork textgleich. Die Uhr-Skala
liegt als eigenes lokales SVG-Asset vor; Screenshot wurde visuell geprüft.
Rollout am 11.09.2026: Tracker v402 ist als Origin-Release veröffentlicht;
GitHub-Asset und erneuter Download sind per Größe und SHA-256 verifiziert.
Alpha-Kanal v402, EFB-Assetrevision 40201, Web-Cache v1742. Das vorhandene EFB-Community-Paket kann unverändert bleiben.
EXE: 59059143 Bytes, SHA-256 7902b1d34e84bb0f0c6ebabad1747057d613841002f0ef14f1a99d21eedc4684.


### 11.09.2026: Feldbefund v402 – doppelte Zeichen und E6B-Text (lokal)

Der Nutzer bestätigt sichtbare Icons, meldet aber doppelte Zeichen auf
Bedienelementen und helle Schrift in den unteren E6B-Erklärfeldern.
Die Originalzeichen unter der SVG-Ersetzung waren nur mit font-size:0
ausgeblendet. Sie erhalten jetzt display:none; textContent bleibt erhalten,
die Bilddarstellung übernimmt weiterhin das vorhandene Symbol. Dies gilt
zentral für alle ersetzten HTML-Symbole, einschließlich E6B und Menüs.

Die E6B-Kompatibilität setzt dunkle Tinte und den getrennten hellen Halo
explizit auch auf tspan/textPath. So hängen mehrzeilige Felder nicht von
Coherents SVG-Paint-Vererbung ab. Farben und Inhalte bleiben die der Vorlage.
Die genaue Rendererursache ist ohne neuen In-Sim-Test nicht bewiesen.

Font-/Audio-UI-Test und Instrument-UI-Test bestehen: Originalzeichen verborgen,
Text erhalten, Symbolbilder geladen; alle acht Zeilen der unteren beiden
Erklärfelder mit expliziter dunkler Tinte ohne Strich.
Release v403 veröffentlicht, Assetrevision 40301; Windows-EXE gebaut, 27
Font-/EFB-Tests bestanden. Erneuter Download ist bytegleich mit dem Build;
Alpha-Zeiger auf v403 umgestellt, Web-Cache v1746.

### 2026-09-15 – Tracker v406: Luftraum-/Frequenzbanner

Die Banner sind wieder an mapArea und dessen Sichtbarkeit gebunden.
Luftraum-/Frequenzzeilen erhalten mindestens 44 px Hoehe und mehr vertikalen
Innenabstand; Missionszeilen behalten ihre bisherigen Groessen.
Assetrevision 40601 liefert die Anpassung ueber den tracker-gehosteten
Kartentisch aus. Kein neues EFB-Community-Paket erforderlich.

Validierung: 29 Presentation-/EFB-Webclient-/Font-Tests bestanden. EXE mit
`npm run build:tracker -- --no-bytecode --public --public-packages "*"`
gebaut, da die x64-Bytecode-Hilfsruntime auf diesem Mac nicht startet.
Windows-/In-Sim-Sichtpruefung steht aus; Stable bleibt unveraendert.

### 2026-09-15 – Tracker v407: Banner-Aenderung aus v406 zurueckgenommen

Nach dem Fotovergleich hat der Nutzer die vollstaendige Ruecknahme der
Banner-Aenderung freigegeben. Der gemeinsame Host liegt wieder an body mit
fixed-Positionierung oben; urspruengliche Zeilenhoehe und Innenabstaende sind
wiederhergestellt. Dies korrigiert auch den mitverschobenen Bordbuchhinweis.
Presentation und Banner-CSS entsprechen exakt dem Stand vor v406.
EFB und Toolbar verwenden dieselben Tracker-Assets, Revision 40701;
kein neues Community-Paket.

Validierung: 29 Tests bestanden; Presentation sowie App-/EFB-Styles
bytegleich mit dem Stand vor v406. Windows-x64-EXE mit dem dokumentierten
Build ohne Bytecode erstellt. Keine Windows-/In-Sim-Ausfuehrung auf dem Mac.

### 15.09.2026: POI-Taskkern aus Passenger-Voice (lokal, keine Rezeptfreigabe)

Der allgemeine Dwell-/Flyover-Detektor ist in `mission-poi-task-core.js`
ausgelagert; die Standalone-App verwendet denselben Originalablauf über einen
Kompatibilitätsadapter. Eine eigene Tracker-POI-Runtime bindet den Zustand
über revisionsgebundene `POI_TASK_OBSERVED`-Ereignisse an die vorhandene Authority.
Original-/App-Vergleich: 10.450 Prüfungen bestanden; Authority-Tests prüfen
Neustart, Pause, Revisionskonflikte und Replay-Kompaktierung.

Die POI-Integrationsoption bleibt standardmäßig aus; die Produktions-Gates
bleiben APT-spezifisch. Voice, Szenen, kompletter Abschluss und App/EFB-Projektion
sind vor einer POI-Freigabe zu vervollständigen. Aufbau, Nachweise und
Fortsetzung: [POI Tracker Migration Implementation](POI%20Tracker%20Migration%20Implementation.md).

Nachprüfung des POI-Umbaus: Radius-Austritt, Pause ohne Positionsdaten und
verschachtelte Sonderrezepte sind jetzt durch Regressionstests abgesichert
und korrigiert. 99 Node-Tests sowie 10.450 Original-/App-Vergleiche bestehen.
Vor Telemetrieanbindung ist die Persistenzfrequenz zu überarbeiten: Der
synthetische 5-Hz-Test außerhalb des Arbeitsradius erzeugte 300 Schreibvorgänge
und 26,22 MiB pro simulierter Minute. Einzelheiten und die Aussagegrenzen
stehen in Abschnitt 6 der POI-Migrationsdokumentation.


### 15.09.2026: POI-Persistenz gebündelt (lokal)

Der POI-Treiber berechnet weiter jedes Sample und bündelt reguläre Checkpoints
auf fünf Sekunden. Radius-/Höhenwechsel, Pause, Erfüllung, Abbruch und Voice-Effekte
werden sofort gespeichert. Revision, Hash und Replay bleiben gemeinsam verbindlich;
App/EFB sehen ausschließlich bestätigten Fortschritt. Flush/Disconnect sowie
Fehlerwiederholung sind im Treiber implementiert und getestet, vor produktiver
Freigabe aber noch in den Scheduler und den Abschlussablauf einzubinden.

Die gleiche synthetische 5-Hz-Minute benötigt jetzt 12 statt 300 lokale
Schreibvorgänge und 0,217 statt 26,22 MiB serialisierte Daten. 109 Regressionstests,
10.450 Original-/App-Vergleiche sowie Resume-/Phase-View-Selbsttests bestehen.
Verlustfenster bei hartem Abbruch, Messgrenzen und Integrationsvertrag:
[POI-Implementierung, Abschnitt 7](POI%20Tracker%20Migration%20Implementation.md#7-gebündelte-lokale-checkpoints-15092026).


### 15.09.2026: POI-Treiber an Execution-Runtime angebunden (lokal)

Intern freigegebene POI-Runs erhalten einen eigenen Telemetriepfad sowie die
Taskprüfung gegen das bestätigte Manifest. Disconnect sichert den Puffer;
vor Intents erfolgt erst die Gerätevalidierung, dann ein synchroner Flush.
Bestätigte Checkpoints nutzen die bestehende Authority-Benachrichtigung.
Eine POI-Arbeitsposition löst keine APT-Ankunft/Farewell aus.

116 Regressionstests (27 POI), 168 Manifest-/App-Kombinationen im Differentialtest,
10.450 Original-/App-Taskvergleiche und Resume-/Phase-View-Selbsttests bestehen.
Recorder und neue Cargo-Schäden, Seed, Voice-Effektpumpe, Szenen, vollständiger
Abschluss und Bedienprojektion bleiben vor produktiver Freigabe offen.
Das POI-Gate bleibt geschlossen. Details und Lifecycle-Grenzen:
[POI-Implementierung, Abschnitt 8](POI%20Tracker%20Migration%20Implementation.md#8-poi-telemetrie-in-der-execution-runtime-15092026).


### 15.09.2026: POI-Voice mit den bestehenden APT-Delivery-Pfaden (lokal)

Die sieben gewöhnlichen POI-Prompts und ihre dynamischen Hilfsfunktionen werden
unverändert aus der Standalone-Quelle generiert. Task-Commit speichert fertigen
Prompt und Befund; Text-Ready sichert das Erzählgedächtnis vor Playback.
VoiceService, Job-Deduplizierung, kurze Claim-Prüfung, Playback-Lease, Best-Effort
und gemeinsame ACK-Nachbearbeitung verwenden die vorhandenen APT-Bausteine.
Langsame POI-Ansagen blockieren keine Cargo-Intents; verspätete Generation nach
Missionsende bleibt gesperrt. Szeneneffekte sind für POI noch nicht ausführbar.

185 erweiterte Regressionstests, 1.344 Original-Promptvergleiche, 10.450 Taskvergleiche
sowie Boarding-/Farewell-Differentialtests und Generator-Driftprüfungen bestehen.
Provider und Audioclients sind dabei simuliert. Kontextbuilder ist vorhanden,
Seed-Aufruf und vollständiger MSFS-/UI-/Abschlussnachweis bleiben offen;
kein produktives POI-Gate wurde geöffnet. Vergleich mit den APT-Feldbefunden:
[POI-Implementierung, Abschnitt 9](POI%20Tracker%20Migration%20Implementation.md#9-originale-poi-voice-und-apt-erfahrungen-15092026).

### POI-Reviewkorrektur: Text vor Audiosynthese (15.09.2026)

Der POI-VoiceService bestätigt Text und Original-Erzählgedächtnis jetzt vor
TTS im autoritativen Missionseffekt. Schreibfehler stoppen Audio und halten
den Text für denselben Effekt bereit; bestätigter Text wird bei Wiederaufnahme
ohne erneute Textgenerierung verwendet. TTS-Ausfall erhält Text und Gedächtnis.
Cache-Restore bewahrt den POI-Jobtyp. Die zusätzlichen Hooks gelten nur für POI;
APT-Playback, Lease und Best-Effort bleiben unverändert.

192 gemeinsame Tests einschließlich sieben neuer Fälle bestanden; 1.344 Prompt-
und 10.450 Taskvergleiche unverändert grün. Flug-/Bodenbeobachtung, Recorder,
Start-/Abschlusskette, Seed und Produktionsfreigabe bleiben offen.
[Details und Grenzen](POI%20Tracker%20Migration%20Implementation.md#11-poi-textbestätigung-vor-tts-15092026).

### 15.09.2026: Vollständiger Standard-POI-Pfad lokal angeschlossen

Ergänzung v406: Die Nachprüfung hat Pause-Weiterleitung, exakte App-Projektion,
gemeinsame APT-/POI-Komfortfrequenz und manuelle POI-Sprachaktionen korrigiert.
EFB bietet „Missionsstatus“ und „Orientierung“ als Tracker-Intents an und zeigt
bestätigte POI-Texte schließbar an; späte ACKs öffnen sie nicht erneut.
Code-/Originalvergleichsnachweise und ausstehende Feldtests:
[POI-Implementierung, Abschnitt 15](POI%20Tracker%20Migration%20Implementation.md#15-korrekturen-vor-dem-ersten-feldtest-v406).

Die offenen Code-Anschlüsse der bisherigen POI-Teilschritte sind umgesetzt:
Original-Lifecycle und Cargo-Stress, gemeinsame Flugbeobachtung/Voice, vollständige
PAX-/Cargo-/Szenen-/Abschlusskette, Recorder-Recovery nach Close-ACK, App-/Cloud-Seed,
Navigation und eigene POI-UI. Tracker v405 hat dafür die separate Capability
`mission.poi.v1`, nur bei aktivierter Alpha/APT-Ausführung plus
`VFR_MULTITOOL_POI_EXECUTION=1`; Standardfreigabe bleibt aus.

255 gemeinsame Tests und Original-Differentialtests bestehen. Lokaler Windows-Build
ohne V8-Bytecode erstellt; nicht veröffentlicht und nicht im MSFS/auf zwei echten
Geräten geprüft. Die genaue Befundauflösung, Nachweise und Release-Grenzen stehen
in [POI-Implementierung, Abschnitt 13](POI%20Tracker%20Migration%20Implementation.md#13-vollständiger-standard-poi-anschluss).
Für weitere Missionsfamilien gilt der neue
[Tracker-Migrationsleitfaden](Tracker%20Mission%20Migration%20Guide.md).

### 2026-09-15 – Banner-Ruecknahme v407

Auf Nutzerwunsch nach Fotovergleich den Banner-Fix v406 vollstaendig
zurueckgenommen. Urspruengliche Position und Hoehe wiederhergestellt,
einschliesslich Bordbuchhinweis. Isolierter Release: Tracker v407,
Assetrevision 40701. 29 Tests bestanden; Dateien exakt wie vor v406.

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

### 2026-09-16 – Cloud-Profiltransport V2 / Tracker v413

Die persoenliche Cloud-Speicherung wird verlustfrei paketiert; Mission und
Tracker-Startseed werden atomar veroeffentlicht. Siehe
[Cloud Profile Sync V2](Cloud%20Profile%20Sync%20V2.md) fuer Grenzen, Migration,
Konflikte, Quoten und Tests. Keine Aenderung an EFB-Verbindungsports oder APT-/POI-
Lifecycle. Feldtest: lokal vollstaendige POI-Mission erneut hochladen, App schliessen,
Tracker aktualisieren und Startbanner/Manifest/Voice kontrollieren.

## 16.09.2026 – v417: gemeinsame PAX-Abfragen

EFB-PAX-Menue bietet die gleichen kontextabhaengigen Wohlbefinden-/Cargo-/Wetterabfragen
wie Standalone. Bei Tracker-Autoritaet gehen auch App-Abfragen als Intents an den
Tracker; originale Texte und Verfuegbarkeit bleiben erhalten. EFB-Assets 41701.
Private Heimreise-Abflugtext und bestaetigte Gespraechskontinuitaet jetzt im Tracker.
299 Missions-/Voice- und 105 EFB-Tests erfolgreich; In-Sim-Test offen.
Autonome Folgeangebote und Sightseeing-Gate bleiben nachfolgende Integrationsschritte.

## 2026-09-16 – Tracker v418: Folgeangebote und Sightseeing

Sightseeing verwendet den vorhandenen EFB-POI-Ablauf mit Original-Wissensansagen
und persistenter Erinnerung. Kein zusaetzlicher Lern-Guide-Button fuer Sightseeing.
Autonome Folgeangebote entstehen nach bestaetigtem Tracker-Abschluss, werden lokal
atomar vorgemerkt und per V2-Profil konfliktfest synchronisiert. Angebot/Annahme
bleiben in der vorhandenen App-Oberflaeche. Noch nicht migrierte Folgeprofile bleiben
gesperrt. Nachweise, Quotenverhalten und Legacy-Profil-Grenze: `Tracker-v418-Release.md`.

### 2026-09-16 – v419 Sightseeing-Gate korrigiert

Fehlender Wissenskontext blockiert kein Sightseeing-Angebot mehr. Der gemeinsame
App-/Tracker-Core behandelt ihn optional wie Standalone; die gespeicherte Mission
muss nach dem App-Update erneut synchronisiert werden, damit ihr Seed entsteht.

## 2026-09-16 – v420 grosse Cloud-Missionen

Lokales Resume-Budget gemeinsam mit Cloud-Angebotspruefung auf 12 MiB gesetzt;
EFB-Startfehler direkt im Banner und als mission-intent-result protokolliert.
Assets 42001. Kleine Intent-Requests behalten ihr Limit; Mission-HTTP-Antworten
sind davon getrennt. Remote-Relay bleibt 512 KiB; explizite Oversize-Fehler statt
Verbindungsabbruch. Details/Export-Audit: `Mission Lossless Transport Audit.md`.

### 16.09.2026 – v421: verlustfreier App-/Tracker-Transfer

Remote-Snapshots und Geraetewechsel ueber 512 KiB verwenden jetzt quittierte,
SHA-256-gepruefte Teilpakete in beide Richtungen. Empfaengerkennung schuetzt vor
Vermischung mehrerer offener Apps, Pacing/Rueckstaugrenze schuetzen Telemetrie.
Lokale EFB-/Kartentisch-HTTP-Projektionen bleiben unveraendert; Transport ist kein
zweiter Missionszustand. Fehlertexte nennen Update, Prueffehler oder Timeout.
Siehe `Mission Lossless Transport Audit.md`, Ergaenzung v421.

### 16.09.2026: Cargo-Antwortpfad ohne blockierenden Anzeigeabruf (lokal, Basis v421)

Der Loopback-Intent-ACK enthält nach erfolgreichem Commit direkt `missionSnapshot`
mit derselben Projektion wie GET `/api/v1/mission`. EFB/Toolbar wenden diese
bestätigte Projektion an und geben ihre Queue ohne weiteren Pflicht-GET frei.
Bei älteren Hosts oder fehlgeschlagener Projektion erfolgt der Abgleich im
Hintergrund; eine Projektion darf einen bereits bestätigten Commit nicht als
Fehler umdeuten. Laufende Polls von vor der Antwort werden verworfen, bekannte
ältere Revisionen desselben Runs ebenfalls.

Die gemeinsame App-/EFB-Intent-Queue hat keine 500/2000-ms-Sammelpause mehr.
Nur bereits wartende benachbarte Cargo-Aktionen werden gebündelt (maximal 32,
verschiedene Items, gleicher Run/Phase). Erste Aktion sofort; Signaturen,
PAX-Intents und gegenläufige Itemaktionen bleiben Reihenfolgegrenzen.
Deduplizierung gilt nur für direkt benachbarte identische Anfragen.
Gewichts-Synchronisierung behält ihre eigene Bündelung und Recovery.

Parallelitätsentscheidung: Fachliche Manifest-Commits bleiben geordnet und
revisionsgeprüft. Voice, gewöhnlicher Payload-Abgleich und Objektwirkungen haben
bereits unabhängige asynchrone Effekte; ein wartender Voice-Effekt blockiert Cargo
nicht. Dasselbe SimObject und dieselben Payloadstationen benötigen weiterhin
Reihenfolge. Keine parallelen ungeprüften Manifest-Schreibvorgänge.

Diagnose: EFB protokolliert Command-ID, Queuezeit und Antwortzeit;
`MISSION_INTENT_RECEIVED` und `MISSION_INTENT_HTTP` trennen Backend-Verarbeitung
und Projektion. Vorhandene Simulator- und Persistenzmarker ergänzen die Kette.
EFB-Logzustellung ist selbst asynchron: ihre Empfangszeit ist nicht die Klickzeit.

Noch offen: Die Telemetrieauswertung teilt in `tracker.js` die bisherige
500-ms-Grenze mit der Sendestrecke; Cargo-Intents laufen außerhalb dieser Grenze.
Eine Änderung der Detektorkadenz ist kein notwendiger Bestandteil dieses Fixes
und benötigt separate Last-/Paritätstests. Netzwerk-Bündelung soll künftig nur
Transport steuern. Die im Feld gemessene Event-Loop-Last wird mit den neuen
Markern weiter eingegrenzt; keine pauschale Lockerung der persistenten Commits.

Validierung: 130 Tests bestanden (35 Queue/UI, 22 HTTP, 73 Runtime/Effekte/Client).
Tests verwenden künstlich wartende ACKs/GETs/Voice und einen echten lokalen
HTTP-Testserver. MSFS-/Windows-Feldtest und EXE-Veröffentlichung ausstehend.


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


### 2026-09-17 – v428: RAM-Commits und Fuenf-Sekunden-Sicherung

EFB/Relay bestaetigen den aktuellen RAM-Zustand des Workers ohne Dateischreibung
pro Klick. Periodische Gesamtsicherung und Cargo-Wiederabgleich ersetzen die
sekundengenaue lokale Persistenz; das bewusst akzeptierte Verlustfenster gilt
auch fuer bereits bestaetigte Aktionen. Protokoll/Client brauchen keine neue
Datei-Anbindung. Details und Recovery-Grenzen im Authority Contract, Abschnitt v428.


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


## v431: EFB-Feldkorrekturen
POI-Bedingungen zeigen Live-Distanz/Live-MSL sowie die bereits geltende effektive
Verweilzeit statt alter Briefing-Beobachtungen. POI-Phasen erhalten passende
Anflug/Arbeitsbereich/Rueckflug/Landung/Abschluss-Stufen. Missionsregeln unveraendert.
PAX-Dragging unterstuetzt Maus und Touch ohne Pointer-Events und unterdrueckt
Klicks nach Ziehen. Die Magenta-Linie nutzt einen eigenen SVG-Renderer, analog
zu den bestehenden Routen, statt asynchroner Canvas-Neuzeichnung.
Das Anzeigemenue nutzt im EFB deckende Farben ohne Filter/Animationen als
Popout-Kompatibilitaetsmassnahme. Schwarze Flaeche/erst bei Hover sichtbare
Inhalte ist in Electron nicht reproduziert; im MSFS-Popout nachpruefen.
Assetrevision 43101 erzwingt frische Host-Dateien.


## v432: Kachelabbruch und Zoom-Paritaet
Resiliente Kacheln behandeln jetzt Leaflets tileabort beim Zoomwechsel genauso
wie tileunload: Ersatzserver-Timer stoppen, Bildanfrage abbrechen und spaete
Callbacks ignorieren. Die bestehende Folge Direktserver -> OpenTopo-Backup ->
lokaler Proxy sowie 4500/7000-ms-Budgets bleibt erhalten.
Globale Kartenobergrenze 18 wie Standalone; FAA-Overlay ab Zoom 8 statt 5.
Aero native 12, DFS native 11, FAA native 8–12 und DWD unveraendert.
Assetrevision 43201. Kein Eingriff in Missionsausfuehrung.


## v433: Flugplatz-Windrose und Direct To
Kompakte EFB-Wetterkarten verwenden einen quadratischen CSS-Spacer statt
aspect-ratio/min() fuer ihre Hoehe. Piste und SVG-Windrose bleiben dadurch in
Coherent sichtbar. Standalone-Markup bleibt unveraendert.
confirmAirportDirectTo wird im EFB bereitgestellt und ruft nach Bestaetigung
den vorhandenen applyAirportDirectTo-/Cockpit-Tool-Pfad auf. Frisches GPS wird
als Start bevorzugt; bestehende Missions-/Revisionsguards bleiben erhalten.
Assetrevision 43301. UI-Test prueft schmale Windrose, SVG-Hoehe, Direct-To-Payload
und Abbruch ohne Befehl fuer originale und kompilierte Popup-Skripte.


## v434: Zoomverhalten, Routenklicks, Wettertexte und Bewegungsdiagnose
Aero-Zoomwerte sind bereits identisch: native 12, Karte bis 18. EFB-Sonderregeln
updateWhenIdle=true/updateWhenZooming=false werden auf Desktop-Standalone-Timing
umgestellt; Zoomanimationen aktiv, CSS-Unterdrueckung der Layer-Uebergaenge entfernt.
Allgemeines Fading bleibt aus, damit geschlossene Popups sofort entfernt werden.
Die 44px-Routenklickflaeche nutzt denselben SVG-Renderer wie Standalone. Die
sichtbare Linie ist nicht interaktiv; Wegpunkte liegen mit voller 34px-Klickflaeche
auf einem hoeheren eigenen Pane. Keine vergroesserte Klickbreite eingefuehrt.
Kompakte Wetterdaten sind untereinander und mit expliziten Abstaenden angeordnet,
unabhaengig von Coherent-flex-gap-Support. Assetrevision 43401.
MISSION_MOTION_DIAGNOSTIC meldet alle 10s kumulative empfangene Belastungsmaxima,
Wertanzahlen, Pause-/Menuezaehler sowie aktuellen Run und uebernommenen Schutzstatus.
Die Maxima gelten seit Prozessstart, nicht fuer einen einzelnen Run. Keine neuen
Missionsereignisse, keine Aenderung an Komfort-/Schadensschwellen. Fehlende Meldungen
im Slew-Feldtest sind damit noch nicht erklaert; neue Logs erforderlich.

### v435 – Pistenkennungen im kompakten Wetterwidget

Piste und beide Kennungen im EFB in einem gemeinsamen SVG-Koordinatensystem
zeichnen. Dadurch entfallen feste Pixelabmessungen und verschachtelte
CSS-/Flex-Drehungen, die in der schmalen Windrose versetzte Zahlen erzeugen
koennen. Der Host-Hook gilt fuer Ladezustand und geladenes METAR; die Standalone
behaelt ihre bisherige Darstellung. Die Wettertext-Umstellung aus v434 wird
zurueckgenommen. Zoom-/Wegpunktkorrekturen und Bewegungsdiagnose bleiben enthalten.

### 2026-09-17 — v436 Lernfuehrer

PAX-Menue bietet fuer aktive Tracker-Lernfuehrer »Erzaehl mal«, sofern akzeptierte
Fakten vorhanden sind. Aktion und Faktenverbrauch gehoeren dem Mission-Worker;
App und EFB verwenden dessen `allowedActions`. Die Standalone-Funktion bleibt
erhalten. Gate: `poi_learning_guide` offen; Survey/Ketten noch nicht freigegeben.
Keine Aenderung an Telemetrie-Loop oder periodischer Checkpoint-Strategie.


### 2026-09-22 — v437 Mapping / Survey

Survey-Pattern wird aus dem freigegebenen Tracker-Rezept auch vor Missionsstart
projiziert. Das originale Leaflet-Modul wird fuer Coherent kompiliert und rendert
abgeschlossene/aktive Linien sowie Orbits. Es fuehrt im EFB keine zweite
Missionsauswertung aus. Missionsstatus zeigt Linien/Kreise und Abschnittsabdeckung;
PAX-Status/Orientierung verwenden die originalen Survey-Antworten. Fortschritt,
Cargo und Start/Abschluss bleiben an dieselbe Tracker-Autoritaet gebunden.
Weitere Implementierungsregeln: Tracker Mission Migration Guide, Abschnitt v437.

## POI-Ketten im Mission-Worker, Alpha v438 (22.09.2026)

`infra_chain_recon` verwendet den extrahierten Standalone-Kettendetektor im
Mission-Worker. Parent-Telemetrie und SimConnect bleiben unveraendert getrennt.
Cloud/Gate, Verladen, Rueckflug und Abschluss verwenden die gemeinsame
POI-/APT-Authority. EFB und App projizieren Kettenpunkte, Korridorfortschritt und
progressiven Kartenoverlay aus demselben Checkpoint.

PAX-Ereignisse uebernehmen originale Textauswahl und Reihenfolge. Fuer Fotoaufnahmen
transportiert die bestehende Voice-Ausgabe begrenzte Vor-/Nach-Soundsequenzen mit
separaten Playback-Cursorn innerhalb derselben Geraete-Lease. Bei Wechsel des
Audiogeraets sollen abgeschlossene Clips nicht wiederholt werden. Tests pruefen
Wiederaufnahme, Mute-Schalter und weiterhin die normalen APT-/Warnungs-Clips.

## Feuerwache, Alpha v440

Das PAX-Menü erhält die autoritativen Aktionen „Kein Rauch sichtbar“ und „Rauch
sichtbar“. Missionsstatus/Orientierung verwenden bei Feuerwache den originalen
Positionsbericht. Fortschritt zeigt Such- bzw. Lagebildzeit; generische POI-
Höhen-/Dwell-Blockaden gelten für diese spezialisierte Aufgabe nicht.
Die öffentliche Fortschrittsprojektion enthält keine vorbereitete Lagewahrheit.

## POI-Training, Alpha v442 (23.09.2026)

PAX bietet Uebung starten, Durchgang abbrechen und Zusatzuebung nach den vom
Missionsworker freigegebenen Aktionen. Alle Klicks verwenden den gemeinsamen
Revisionsschutz. Fortschritt zeigt erledigte Pflichtuebungen und die aktuelle
Uebung; generische POI-Hoehen-/Verweilzeitbedingungen werden fuer Training nicht
angezeigt. Die App unter Tracker-Autoritaet verwendet denselben Snapshot und
tickt die POI-Trainingslogik nicht parallel. Standalone und APT bleiben erhalten.


### Training: dauerhafte Tracker-Aufgabenfuehrung (v443)

Gemeinsame nummerierte Banneranzeige fuer App und EFB aus `trainingGuidance`;
Sollwerte, Phasen, Wiederholungen und Voice bleiben im Missionsworker.
Siehe [Tracker Training Migration](Tracker%20Training%20Migration.md#tracker-coaching-und-dauerhaftes-aufgabenbanner-v443)
fuer die bewussten Tracker-Abweichungen, Timeouts, Audio-Scopes und Prueffaelle.
Standalone-Prozedur unveraendert. Keine Auswertung aus dem UI-/Telemetrieloop.

## Fixed-wing SAR im Tracker (v446)

PAX-Menue in App und EFB bietet `Fund melden` ueber `poi_report_found` nur aus
kanonischen allowedActions an. Der Missionsworker entscheidet am originalen
Missionsanker mit frischen Telemetriedaten; UI und Hauptprozess fuehren keine
SAR-State-Machine. Automatische Sucharbeit, manuelle Bestaetigung, Voice und
Rueckflug nutzen den gemeinsamen POI-Lifecycle. Helikopter bleibt ausgeklammert.
Details: Tracker Mission Migration Guide, Abschnitt SAR mit Flaechenflugzeugen.

### Tracker v447: Bush-Zielmissionen

Supply Strip, Charter Strip und Scenic Hopper verwenden den gemeinsamen
APT-Verlade-/Abschlussablauf und veröffentlichen Bush-Fortschritt aus dem separaten
Missionsprozess. Gate: `mission.bush-strip.v1` plus vollständiges validiertes
Bush-Rezept. PAX-Cue/Ausstieg bleiben ACK-geführt; Bodenaktionen brauchen frische
Telemetrie und Entladung am Missionsziel darf nicht auf einer alten Zielfreigabe
beruhen. Navigation verändert den Missionsanker nicht. Pickup/Recon sind noch
nicht freigegeben. Details und Originalfunktions-Mapping im Migration Guide,
Abschnitt v447.


### Bush-Rückflugprofile im Tracker

Die zusätzliche Capability `mission.bush-return.v1` umfasst Passenger-Pickup,
Cargo-Pickup und Recon mit Heimkehr. EFB verwendet weiter die bestehenden
Manifest-, Signatur-, PAX- und Abschlussaktionen. Für Pickup ist `on_task` der
Aufnahmeschritt, `return_leg` der bestätigte Heimflug. Die generische Cargo-
Projektion berücksichtigt `deliverAtHome`, ohne das Originalmanifest umzuschreiben.
Recon darf trotz POI-Arbeitsabschluss nicht an einem fremden Platz abgeschlossen
werden. Simulator-ACKs und Missionseffekte bleiben im Missionsprozess; die
Telemetrieschleife bekommt keine zusätzliche fachliche Arbeit.

## v449: Historiker-Rundflug im Tracker

Historiker verwendet die vorhandenen autoritativen POI-Status-, Orientierungs-,
PAX-Text- und Abschlussansichten. Kein Lern-Guide-Button fuer `poi_tell_more`.
Historische Erzaehlung und kompakte Wiederholungserinnerung bleiben bei
Neustart erhalten; keine lokale EFB-Faktenauswahl. Testgrundlage siehe
`Tracker Mission Migration Guide.md`, Abschnitt v449.

## v450: Freiflug-Briefing

Navigation-only Cloud-Plaene werden in die bestehende Tracker-Navigation
uebernommen. Die Karte zeigt Titel/Text scrollbar vor dem Routenfortschritt,
ohne Missionsaktionen. Bestehender Map-Refresh reicht; keine weitere Polling-
Schleife. Missionskarten blenden die Freiflugkarte aus. Original-App-Pläne
bleiben ohne Missionsruntime. Details: Tracker Mission Migration Guide v450.

## Trainingsfreigabe sichtbar machen (25.09.2026)

App und EFB erhalten aus demselben Tracker-Guidance-Modell schon vor der ersten
Einweisung Abflugentfernung, aktuelle AGL und die tatsaechliche Rezept-Mindesthoehe.
Damit bleiben eine hoehere Freigabehoehe (z.B. 2500 ft bei verpflichtendem Stall)
oder fehlende Flugdaten nicht mehr hinter einem unsichtbaren Banner verborgen.
Die vorhandenen Start- und Stabilitaetsgates bleiben autoritativ im Tracker.
Offene Pflichtuebungen werden beim Trainingsabschluss nicht als Ladungsmangel
formuliert. Details, Nachweise und Feldtestgrenzen: `Tracker Training Migration.md`.

## Trainingsführung nach Pflichtteil (27.09.2026)

APT- und POI-Training verwenden nach dem Pflichtteil unterschiedliche nächste
Schritte. APT führt weiter zum Zielflugplatz und zur Landung gemäß Flugplan;
POI gibt die Rückkehr frei. Die Freigabeanzeige beschreibt Entfernung und
Sicherheitshöhe in eigenen nummerierten Zeilen und verwendet darüber eine
vollständige, nicht nummerierte Einleitung.

Banner-Darstellung: oben zentriert, Desktop bis 640 px, mobil Viewportbreite minus 16 px. Kopf und Bedienleiste bleiben außerhalb des scrollbaren Inhalts sichtbar. Ausgangskurs und Ausgangshöhe werden nicht durchgestrichen. Kurzes Einblenden von oben respektiert reduzierte Bewegung. Alte seitliche gespeicherte Positionen werden nicht übernommen; neue manuelle Positionen verwenden v2.

Höhenanpassung: unterer Ziehgriff für Maus/Touch sowie Pfeiltasten. Oberkante bleibt stehen; Mindesthöhe umfasst Kopf, feste Bedienleiste, Griff und ein vollständiges Aufgabenfeld. Die Höhe bleibt bei Projektion, Einklappen/Aufklappen und lokalem Neuladen erhalten; Viewport begrenzt die Maximalhöhe. Einklappen zeigt weiterhin nur die Kopfzeile.

Alpha-Release 30.09.2026: App v1886 / Tracker v457 mit variabler Bannerhöhe und manueller Kurs-/Höhenreferenz. 42 Runtime-/Integrationstests sowie UI-Bedienungs- und Höhenlimitprüfungen bestanden.


## Kartenattribution, Alpha v458 (30.09.2026)

Der tracker-gehostete Kartentisch zeigt Leaflet als Text und verhindert
Klicknavigation innerhalb der Quellenleiste, damit Coherent die EFB-Karte
nicht auf eine externe Seite umleitet. Quellenangaben bleiben sichtbar.
Host-Assetrevision 45801; das Community-Paket bleibt unveraendert.
Der Release wurde vom Nutzer beauftragt; der In-Sim-Nachweis steht aus.

Validierung: 20 EFB-Host-Tests erfolgreich, einschliesslich abbrechbarer
Klicknavigation und Coherent-Syntax-Gate. Windows-x64-EXE auf Apple Silicon
mit `--no-bytecode --public-packages '*' --public` gebaut; keine native
Windows-/MSFS-Ausfuehrung auf diesem Rechner.

Alpha-Release `v458` veroeffentlicht und erneut heruntergeladen: 173068379
Bytes, SHA-256 `f361718afc4ff011c601a6fb2b4d9c9111436e7125ce434d20effb43a1466e30`. Alpha-Kanal auf dieses Artefakt gesetzt;
Stable unveraendert.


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


### v465: Stabile Schrift im EFB-Seitenmenue (03.10.2026)

Gezielter Alpha-Folgefix auf der veroeffentlichten v464-Basis, ohne weitere
Aenderungen des lokalen Missions-Worktrees. Bei vorhandenem Tracker-Host mit
`missionView` entfaellt der redundante Sekunden-Neuaufbau von Mission Control.
Snapshot-Aenderungen aktualisieren weiterhin die Darstellung; Live-Hoehe und
Zielwerte werden in bestehenden Feldern aktualisiert. Standalone behaelt den
Sekunden-Timer.

Der Font-Observer verarbeitet neue Inhalte unmittelbar vor dem naechsten
Paint statt nach 40 ms. Reine Textupdates setzen keine vorhandenen
Schriftgroessen mehr zurueck. Neue Knoten werden gegen unskalierte Vorfahren
vermessen und im selben Durchlauf skaliert; deren Vorfahren werden sofort
restauriert. Damit bleiben vererbte/em-basierte Groessen frei von doppelter
Skalierung. Ein Wechsel der Schriftpraeferenz berechnet die Basis neu;
100 Prozent restauriert CSS-Vererbung. Identische Live-Texte erzeugen keine
DOM-Mutation mehr. EFB-Assetrevision `46501`, Web-Cache `v1901`.

Validierung: 30 Node-Tests fuer Web-Client, Fonts, Coherent-Syntax, Asset-Sync
und Polling bestanden. Der Chromium-Test
`tools/efb-font-stability-ui-selftest.mjs` prueft 90/110/130 Prozent, korrekte
vererbte/em/px-Schrift bereits im ersten Frame, keine Font-Style-Mutationen
bei reinen Textupdates, CSS-Rueckstellung, stabilen Missions-DOM ueber mehrere
Sekunden, weiterhin aktuelle Live-Hoehe, semantische Snapshot-Wechsel und den
erhaltenen Standalone-Timer. Der reale MSFS-/Coherent-Test steht noch aus.
Das vorhandene EFB-Community-Package 0.4.14 und Stable v356 bleiben erhalten.

Windows-PE-x64-Build mit pkg 6.18.1/Node18 erfolgreich. Wie bei den bisherigen
Apple-ARM-Releases wurde ohne Bytecode (`--no-bytecode --public
--public-packages '*'`) gebaut, da die x64-Bytecode-Hilfsruntime auf diesem
Mac nicht startet. Weitere fuenf Publisher-Tests bestehen.

Alpha-Release `v465` veroeffentlicht und dessen oeffentlicher Download erneut
geprueft: 173436284 Bytes, SHA-256
`a39b46a7c3d4d1d47e31a1a7147e58f6aa67e0588d688d74d2c9daf7b0272d63`.
Der Alpha-Updater verwendet exakt dieses unveraenderliche Artefakt.

Fire Watch, lokale Erweiterung 04.10.2026: Authority-Fundmeldungen sind pro Stelle nummeriert; EFB zeigt nur freigegebene Kreuze. Der erste Fund schließt die Suche nicht. Vollständige Lage verlangt Mindest-Suche plus Lagebeobachtung; ein begrenztes Suchbudget erlaubt unvollständige Luftbefunde. `groundAdditional` bleibt während des Fluges privat und gelangt erst bei Bodentelemetrie in den Abschlusskontext. Ein Teilbefund wurde im Integrationstest durch Rückkehr, Cargo-Entladung, Farewell und Closed geführt. Gemeinsame App-/POI-Voice- und Fire-Cores sowie EFB-Assets wurden lokal regeneriert. Reale Simulator-/Providerprüfung und Tracker-Veröffentlichung stehen noch aus.

### SAR-Suchauftrag V2 — Alpha v467 / Web v1905, 2026-10-04

Der Kartentisch verwendet die gemeinsame Wachsstift-Suchgebietsanzeige auch für
`control.poiTask.sarSearch.searchArea`. Vorab nur Kreis/Referenzzentrum; ein Kreuz
entsteht erst nach bestätigter Beobachtung. „Sichtmeldung prüfen“ ersetzt bei
neuen SAR-Aufgaben die missverständliche Beschriftung „Fund melden“.
Suchzeit, Sichtung, Lageaufnahme, Status-/Orientierungsantworten und Abschluss
liegen vollständig beim Tracker. App/EFB sind Steuerung und Anzeige.
Die gepackten EFB-Assets werden aus denselben Quellen erstellt. Lokale Karten-
und Tracker-Tests bestehen; der Electron-UI-Selbsttest konnte in diesem Worktree
wegen fehlender Electron-Abhängigkeit nicht gestartet werden. MSFS-Sichtprüfung
steht weiterhin aus. Der Tracker-Build v467 ist erstellt; Veröffentlichung erfolgt über den Alpha-Kanal.


### Missions-Recovery v1908 (04.10.2026)

Web-Fix auf dem veroeffentlichten Alpha-Stand a446aa0e8b1ec43b50fbcba30ab4fc544739e3f4,
Tracker v467 bleibt unveraendert. Der aeltere gemischte lokale Checkout wurde
nicht veroeffentlicht. Die bereits freigegebenen Fire-/SAR-/Bush-/POI-Rezepte
und der vorhandene POI-Seed-Builder bleiben erhalten.

Ein bestaetigtes Acquire mit resumed=true liest vor dem neuen Upload den privaten
Run-Snapshot. Vorhandener Web-Fortschritt wird wiederhergestellt; ein neuerer
lokaler Fortschrittsstand ersetzt einen aelteren geplanten Tracker-Snapshot.
Aktive App-Runtime wird nicht zurueckgespult. Acquire/Recovery sperrt sowohl
Hintergrund-Uploads als auch schon geplante lokale Snapshot-Timer. Eine fehlende
Tracker-Ausfuehrungsprojektion wird auch bei gleicher lokaler Missions-ID ueber
den Beobachterpfad erneut geladen. Kein Reset oder Midflight-Handoff.

Fehlende executionStateHash-Werte erreichen die unveraenderte Prepare-Validierung,
damit deren konkreter Projektions-/Driftblocker sichtbar wird. Commit benoetigt
weiterhin gueltige Hashes, Revision und Handoff-ID. Fehlerstufe und Driftfelder
werden protokolliert; die App zeigt einen lesbaren Fehler und gibt die
Aktionssperre fuer erneute Versuche frei.

Regressionen: mission-start-resume-selftest, Tracker-Interface-, Authority-Handoff-,
Resume-Adapter- und Update-Sync-Selftests; Authority/UI/APT/POI- und Fire-Integration-
Tests. Alte VM-Fixtures wurden um bereits vorhandene optionale Helfer ergaenzt.
Realer MSFS-/Mehrgeraete-Neustarttest nach diesem Web-Rollout steht noch aus.
Bereits verworfener Flugfortschritt kann nicht aus dem Briefing rekonstruiert
werden; der bestehende Auftrag kann ohne Neugenerierung neu begonnen werden.

### Vorstart-Recovery v1909 / Tracker v468 (04.10.2026)

Feldlog v467: Cargo-only-Journal vor Simulatoranbindung behaelt unbekannte
onGround-/groundStill-Flags; Prepare blockiert mit legacy:flags. Der Journal-Seed
folgt jetzt Telemetrie und Payload nur in planned, ohne Start-/Airborne-Evidenz
und ausschliesslich mit Cargo-Ereignissen. Vor der Uebergabe wird ein driftfreier,
effektfreier Vorstartstand als Revision-0-Checkpoint mit aktuellem Manifest
uebertragen. Boarding-/Flug-/Effektverlaeufe werden nicht so uebernommen.
Expliziter Missionsreset entfernt das alte Journal; Reconnect tut das nicht.

Fire Watch nutzt die fireScenario.missionId als Runtime-ID. Die Cloud-Pruefung
akzeptiert diese bestehende Identitaet nur bei aktivem fire_watch-Szenario und
passendem POI-/Fire-Watch-Seed. Fremde oder deaktivierte Szenen bleiben blockiert.
Der Auftrag kann nach dem bereits erfolgten Reset ohne neue Generierung beginnen;
verlorener Flugfortschritt wird nicht erfunden. Neuer Windows-Tracker v468 ist
erforderlich fuer die Cloud-Pruefung. Stable-Kanal bleibt unveraendert.

Regressionen pruefen sieben Cargo-Ereignisse mit spaeter Telemetrie bis Prepare/
Commit, den echten Web-Upload-Checkpoint, Boarding-Schutz und Fire-Cloud-IDs.
Realer MSFS-Test folgt beim Tester.


### 05.10.2026: Schnelle Modelle für manuelle Pax-Anfragen (Alpha v469)

Nur ausdrücklich gekennzeichnete Pax-Menüanfragen verwenden bei Gemini
3.8 Flash mit Thinking low und 3.8 Flash TTS. Der App-Audioclient trägt
die Kennzeichnung zum Tracker; autoritative POI-Status-/Orientierungsrezepte
setzen sie am manuellen Effekt. Die vorhandene zentrale Voice-Pipeline,
Textbestätigung, Playback-Lease und End-Lock bleiben bestehen. Automatische
POI-/Flugmeldungen, Boarding, Farewell und Briefings behalten ihre Modelle.
Die vorhandenen Modelle dienen weiterhin als sequenzielle Fehler-Fallbacks.

Wetter-Button benennt fehlende Daten auch im festen Fallback; der
Orientierungs-Button unterscheidet Zielposition von eigener Position und
Landmarkenwissen von bestätigter Sichtbarkeit. Keine Änderung an Parsern,
Klassifikation, Missionsbedingungen oder Authority. Prompt-Parität ist um
diese genehmigte manuelle Klarstellung ergänzt. Technische Regressionstests
bestehen; aktualisierte Tracker-EXE wird als Alpha v469 ausgeliefert.
Der reale MSFS-Test steht aus. Die neuere autoritative Pax-Query-Route fuer
Wetter, Wohlbefinden und Ladung setzt dieselbe manuelle Modellkennzeichnung.


### Alpha UI Integration v470 und EFB 0.4.15 (05.10.2026)

Windows-Rueckgabe gezielt auf Alpha 19abb1103 (v469) integriert. Der isolierte
Windows-v469-Testbuild auf v465-Basis wird nicht ausgeliefert. Der neue
Tracker v470 erhaelt alle spaeteren Alpha-Aenderungen, Assetrevision 47001,
Webcache v1913. Anzeige bietet A-/100 %/A+ fuer 90-130 Prozent mit Persistenz.
Checkboxen zeichnen weisse Haken, PAX-/Menuekontrollen priorisieren den lokalen
Textfont. Der bestehende Font-Stabilitaetsfix bleibt erhalten.

Toolbar nutzt ToggleMinimized(), da die native minimized-Eigenschaft keinen
Setter hat. Knopfleiste folgt Header/action-list und reserviert Titelplatz.
Das Windows-SDK-Paket 0.4.15 wird unveraendert uebernommen: 440229 Bytes,
SHA256 605ab6d0d188fa9dafb8f95dea2afb86f6b67a04c3312c988123c99eaad3b75e.
Toolbarquellen bytegleich, alle Layoutgroessen und Archiv geprueft.

67 Node-Tests und beide Chromium-Pruefungen bestehen, einschliesslich realer
Schriftknopf-Klicks, Grenzen, Reload/Persistenz, Reset und stabiler Missions-DOM.
Tracker-EXE auf Apple ARM mit pkg 6.18.1/node18-win-x64 ohne Bytecode gebaut.
Die reale Simulator-/Coherent-/VR-Abnahme bleibt offen; der Nutzer hat den
Alpha-Rollout am 05.10. beauftragt. Stable/Beta bleiben unveraendert.

Alpha-Releases v470 und efb-app-v0.4.15 veroeffentlicht. Beide oeffentlichen
Downloads erneut nach Groesse und SHA256 geprueft. Tracker: 173494172 Bytes,
SHA256 9bcbc5c6779aa4e84b46f170f35e6832566e0cc0725a603a3ada91c1b1c2b991.
Nur Alpha-Zeiger aktiviert; reale MSFS-/VR-Abnahme bleibt offen.

## 2026-10-05: VR-Schriftprofile in Alpha v473 / EFB 0.4.16

Windows-Handoff gezielt auf Alpha v472 (195e27529) integriert. Die SDK-gebaute Community-ZIP 0.4.16 wird unveraendert verwendet; native TSX-Quelle und Toolbar-Payload stimmen mit dem Handoff/Archiv ueberein. Tracker v473 enthaelt die aktuelle Missionsbasis und die neue Display-Konfiguration. Schriftwahl 90-200 Prozent mit getrennt persistenten 2D-/VR-Profilen in tracker-config.json. Native VR-Erkennung ueber E:IS IN VR und SwitchVRModeState; kein automatisch erzwungener 200-Prozent-Default. Bestehende Schriftwahl wird bei der Migration uebernommen.

139 Node-Tests bestanden. Browser prueft Profilwechsel, Persistenz und stabile Menues bis 200 Prozent. Der Stabilitaetstest erfasst seine Hoehen-Baseline nach dem Live-Flugdaten-Update: Platzhalter zu echten Texten darf die Hoehe aendern, danach muss sie stabil bleiben. Ein Test mit echtem VR-Headset/MSFS bleibt erforderlich.

## 2026-10-05: Windows-SDK-Kandidat 0.4.17, lesbare Fenstersteuerung

Recovery-Handoff auf aktueller Alpha-v473-Basis d5696d774 integriert. Toolbar-Knoepfe kompensieren den nativen Overlay-Transform fuer Groesse und Position; sichtbare Zielhoehe 28–64 Pixel aus der gemessenen Headerhoehe. Native Titelpadding wird ueber die eigene Headerskalierung berechnet, Border-Box stabilisiert die Messung. Im Windows-Chrome-Screenshot blieben die festen 2-CSS-Pixel-Symbolstriche bei scale(0.25) nur 0.5 sichtbare Pixel breit; deshalb kompensiert --vfr-icon-stroke zusaetzlich Kreuz-, Minimieren- und Wiederherstellenstriche auf mindestens 2 sichtbare Pixel bei gleichmaessiger Skalierung.

32 relevante Node-Tests und Windows-Chrome-Pruefung PASS. Bei 0.25-/0.5-/1-/2-Transform und geaenderter Panelposition: 54×48 sichtbare Pixel, 2-Pixel-Symbolstrich, korrektes Alignment zu Header und action-list. Die vorhandenen nativen Schliessen-/ToggleMinimized-APIs, iframe-/VR-Lifecycle und Trackerdateien bleiben unveraendert. SDK-Testkandidat 0.4.17 ist beim Remote-Tagcheck frei; 0.4.16 bleibt unveraendert. Offizieller Build und Nachweise im OneDrive-Ergebnisordner VFR-Multitool-EFB-Window-Controls-Result-2026-10-05.

Reale MSFS-/Coherent-/VR-Abnahme offen. Keine Community-Installation oder Kanalaktivierung. Der im Handoff dokumentierte Tester-Bindfehler EACCES auf 127.0.0.1:49880 ist ein separater, noch zu diagnostizierender Fall; diese Fensterkorrektur behebt ihn nicht und aendert keine Port-/Security-Einstellungen.
### 2026-10-05: Alpha v474, Schriftwahl 90-300 Prozent

Tracker-gehostete Schriftwahl und persistente 2D-/VR-Konfiguration erlauben nun 300 Prozent. Der mittlere Reset-Knopf zeigt den aktuellen Prozentwert; Klick setzt weiterhin auf 100 Prozent zurueck und Tooltip/ARIA benennen die Aktion. Assetrevision 47401; SDK-Paket bleibt 0.4.17. Keine Aenderung an Ports, Missionen oder nativer VR-Erkennung. Regressionen pruefen 300-Prozent-Persistenz, Profile, schmale Menues und stabilen DOM/Fonts; realer VR-Test bleibt offen.

### Alpha v475: Sichtbare Reset-Bestaetigung und Portmeldung

EFB-Reset verwendet einen HTML-Dialog statt window.confirm mit Abbrechen als Default und Escape/Tab-Bedienung. Erst explizite Zustimmung sendet abort_mission; ein zwischenzeitlich geaenderter Missionslauf wird nicht zurueckgesetzt. Bestehende Webapp-/Desktop-Rueckfragen bleiben erhalten. EADDRINUSE/EACCES erzeugen auf Windows eine nicht blockierende Meldung in einem separaten PowerShell-MessageBox-Prozess; Logs bleiben erhalten. Keine automatische Port- oder Windows-Konfigurationsaenderung. Enthaelt die Schriftwahl bis 300 Prozent aus v474. v474 wurde veroeffentlicht, aber nicht als Alpha aktiviert.

### 2026-10-05: UI-Nachpruefung nach v475 (noch nicht ausgerollt)

Tester meldet weiter anwachsende Zahnrad-/RTE-Schrift, unskalierte Kartenknopf-Hitboxen und Canvas-Beschriftungen. Browser-Reproduktion zeigt Font-Transition-Zwischenwerte; Basisgroessen bleiben nun ueber Schriftwechsel und Reset hinweg erhalten, Font-Transitions fuer Buttons sind ausgeschlossen. Kartentasten/Profil-Mindesthoehe folgen einer lokalen UI-Skala. Profile-Canvas skaliert Beschriftung und Achsenabstand mit derselben Skala wie die Hit-Test-Geometrie; Standalone bleibt unveraendert. Native Fensterknopf-Platzierung und Klickverhalten muessen im Windows-SDK/Coherent reproduziert und korrigiert werden; bisherige Browser-Freigabe war dafuer unzureichend. Kein neues Release bestaetigt.

Alpha-Rollout v476: vorbereitete Font-/Kartenknopf-/Canvas-Korrektur mit Assetrevision 47601. Native SDK-Fenstersteuerung bleibt unveraendert 0.4.17 und im gesonderten Windows-Handoff offen. Node-/Browserpruefungen bestanden; echter Coherent-/VR-Feldtest weiterhin erforderlich.

### Trainingsbanner-Aktionsfreigaben, 2026-10-05 (Tracker v477 / App v1924)

Das Banner in Webapp und EFB schneidet seine Start-/Abbruch-/Wiederholen-
Angebote mit `control.allowedActions` des Trackers. Ein gespeicherter
Guidance-Status allein darf keine aktuell gesperrte Aktion anbieten. Die
Missions-State-Machine und Voice-Sperren bleiben unveraendert. Der UI-Test
prueft leere Freigaben, ausschliesslich Wiederholen und Legacy-Aufrufer.

Der Oct5-Log belegt vollstaendige Telemetrie und erfuellte Distanz-/AGL-Gates,
aber eine dauerhaft gesetzte Suspension. Die damalige Diagnostik enthaelt
nicht die einzelnen Sperrgruende. Sie protokolliert nun Beobachtungsgrund,
Pause, Menu, Boden, Slew, GS und Pause-Flags. Keine Sicherheitspruefung
wurde auf Verdacht entfernt.

Die Cockpit-Transport-Allowlist enthielt keine Trainingsaktionen und wies
sie bereits vor dem Executor mit mission_intent_not_allowed ab. Die vier
bestehenden Trainingsaktionen sind nun zugelassen; fachliche State-/Revision-
Pruefungen bleiben beim Executor. Ein Test prueft Web- und EFB-Sessions.
Alpha-Rollout v477 enthaelt diese Korrekturen; die Ursache der Suspension im realen Oct5-Lauf bleibt offen.

Empfangene Trainingswerte werden nun auch auf dem Suspend-/Invalid-Pfad
in den Guidance-Snapshot uebernommen (POI und APT). Das aendert keine
Freigabe oder Uebungsergebnisse. Ein Integrationstest prueft fortlaufende
AGL-/Distanz-Anzeige bei pausiertem Training ohne Startfreigabe.

### 2026-10-06: Alpha v478 / SDK 0.4.18

Gepruefte Windows-Rueckgabe auf unveraenderter v477-Basis integriert; Trainingskorrekturen erhalten. SDK-ZIP unveraendert, SHA-256 9470832f45b77c717ed4780be128da5100b7b956d0cf584f0b60e8dce9f9de66. Tracker frisch gebaut, UI-Assetrevision 47801. Einheitliche UI-Skala 90-300 Prozent, Grundfaktor 2 nur fuer bestaetigte schwebende VR-Hosts. Native Headeraktionen ersetzen Zusatzoverlay. Node-/Browserpruefungen und Archivvalidierung bestanden; echte MSFS-/Quest-3-/Pimax-Abnahme offen. Nur Alpha-Rollout autorisiert.

### 2026-10-06: Feldnachpruefung v478, Verfeinerung vorbereitet

Nutzer meldet zu grossen VR-Faktor, abgeschnittene physische Telemetrie, verzerrtes Popout-Profil und fehlende native Fensterknopfe. Kandidat: VR-Grundfaktor 1.5 statt 2, Telemetriehoehe passt zwei Textzeilen und Banner startet unter Telemetrie. Canvas-CSS-Groesse wird auch bei unveraendertem Pixelpuffer aktualisiert; ganzzahlige Puffer und absolute ctx-Transformation vermeiden Rundungs-/Transformdrift. Native Sichtbarkeitskorrektur nutzt isVisible statt ausschliesslich CSS-hide-Klasse. Diese SDK-Quellaenderung ist noch nicht offiziell neu gebaut oder im Simulator bestaetigt. Windows-Handoff VFR-Multitool-UI-Refinement-Handoff-2026-10-06, kein Rollout erfolgt.


## 2026-10-06: Windows-Verfeinerung nach v478-Feldtest, Basis v479 / SDK-Kandidat 0.4.19

Eingang VFR-Multitool-UI-Refinement-Handoff-2026-10-06 geprüft und auf Alpha-v479-Basis 08c09fff15f7a962e857d46a2a15cbdda7466653 übernommen. VR-Grundfaktor für bestätigte Popout-/Toolbar-Hosts jetzt 1.5; vorhandene Benutzerprofile unverändert. Telemetriebar wächst mit ihren zwei Textzeilen, Banneroberkante berücksichtigt deren Unterkante und Resize.

Profilfehler konkret: gleicher Pixelpuffer bei anderem logischem Layout ließ CSS-Leinwandgröße veraltet. CSS-Größe wird unabhängig aktualisiert, Hintergrund auch bei geändertem Layout neu gezeichnet und Transform absolut aus Puffer/Layout gesetzt. Der tatsächliche Renderer besteht die Browserfolge 1/1.5/3/4.5/1 bei konstantem 900x180-Puffer, mit richtigen CSS-Größen und Zeichentransformationen.

Kompass: Host blendete ohne Navigationsziel das ganze CDI-SVG einschließlich Gradzahl aus. CDI liegt nun in eigener Gruppe; gültiges Heading bleibt unabhängig von Navigation sichtbar. Keine Font-Ersetzung. Fehlendes/abgeschnittenes SVG in realem Coherent weiterhin per Diagnose prüfen.

Native Fensteraktionen: SDK-Hierarchie bleibt unverändert statt Custom-Element-Nachfahren umzuhängen; Sichtbarkeit nutzt native isVisible und Titelbreite auto. VfrToolbarDiagnostics liefert auch alle Vorfahren mit berechneten Styles, Rechtecken und hasParentHidden. Browser prüft originale SDK-Sichtbarkeitsmethoden und absichtlich versteckten Vorfahren. Ursache des realen Knopfverschwindens und Coherent-Klicknachweis bleiben offen; Browser-PASS ist keine Simulatorfreigabe.

70 Node-Tests, Typecheck/App-Bundle und Browserprüfungen erfolgreich. Offizielles SDK 1.7.2 erzeugt 0.4.19: 0 Fehler, 20 Layout-Einträge, 19 Nutzdatei-Quellhashes, 22 Archivdateien geprüft. ZIP SHA-256 029397df5b06882a4c042cc0f523a765896331d44175e1698e595b4eed4632fa. Ergebnis in OneDrive/VFR-Multitool-UI-Refinement-Result-2026-10-06. Keine Veröffentlichung/Installation, keine neue Tracker-EXE. Hauptagent integriert auf aktuelle Alpha, baut frische EXE und testet gemeinsam mit SDK-ZIP; echtes MSFS/VR bleibt erforderlich.

### 2026-10-06: Alpha v480 / SDK 0.4.19

SDK-Rueckgabe auf unveraenderter aktueller v479-Basis integriert; Trainings-/Slew-/Portkorrekturen erhalten. Frischer EXE-Build, Assetrevision48001. VR-Grundfaktor1.5, flexible Telemetrie und Banner darunter, Profil-CSS/Layout unabhaengig von Pixelpuffer sowie Hintergrund-Neuzeichnung bei Layoutwechsel. Kompassheading bleibt ohne Navigationsziel sichtbar; CDI getrennt. SDK-ZIP0.4.19 unveraendert, SHA-256029397df5b06882a4c042cc0f523a765896331d44175e1698e595b4eed4632fa. Node- und Vollrenderer-Browserpruefungen bestanden. Native Fensterkorrekturen bleiben im echten Simulator unbestaetigt; Alpha-Feldtestfreigabe durch Nutzer, keine Stable-Promotion.

### 2026-10-06: SDK 0.4.20 – nativer Toolbar-Button-Import

Alpha-Freigabe durch Nutzer. Reales Coherent zeigte in 0.4.19 ein nicht registriertes icon-button mit leerem Markup. Panel.html importiert NewPushButton vor ingameUi/ingameUiHeader; native Reduce/Extern/Detach/Close behalten SDK-Handler und einheitliche Groessen. Live-Import erzeugte SVG und Klickhandler; programmatisches Minimieren/Wiederherstellen/Schliessen bestaetigt. Physische Mausbedienung, dauerhafte Paketinstallation und VR-Nachtest bleiben offen. Offizielles SDK 1.7.2: 0 Fehler, 20 Layout-Dateien, 22 ZIP-Dateien. 61 Handoff-Dateihashes, Desktop-Entpacker/Paketvalidierung und 8 Toolbar-Tests geprueft. Unveraendertes SDK-ZIP SHA-256 3eb56e90db7002915cf42244996b9323c3e372e2cc29e3a948fb6a6e796e230d. SDK-only-Update auf v480; keine Tracker-EXE-Aenderung, keine Stable-Promotion. Kanalaktivierung erst nach oeffentlicher Downloadpruefung.

### 2026-10-06: Popout-/Toolbar-Layout beim 2D-/VR-Wechsel, Fix vorbereitet

Auf Alpha-v483-Basis d809649 gezielt fuer bestaetigte Popout-/Toolbar-Hosts umgesetzt. Das saubere angeheftete 3D-EFB bleibt Referenz; App-Quellen und SDK-Paket 0.4.20 werden nicht geaendert. Grundfaktor 1.5 und Benutzerwahl 90–300 Prozent sowie getrennte 2D-/VR-Profile bleiben erhalten.

Ursachen: dynamische Viewport-Einheiten umgingen die logische Fenstergroesse; Drawer-Breite nutzte rohe Fensterpixel; die Profilzeile lief ueber und schwebende Werkzeuge wurden nach dem Wechsel nicht vollstaendig neu begrenzt. Zudem verdeckte die feste Standardposition des PAX-Knopfs die Profilaktionen.

Tracker-Host berechnet jetzt dynamische Viewport-Einheiten und Drawer-Groesse aus dem logischen Fenster. Profil-Eingaben sind horizontal scrollbar, Zahnrad/RTE bleiben daneben erreichbar. Profilhoehe wird im Popout auf verfuegbaren Platz begrenzt; Canvas wird nach dem Reflow aktualisiert. Offene Menues, Telemetrieboxen und Zeichenknopf werden neu angeordnet/begrenzt. Der unverschobene PAX-Knopf steht oberhalb der Zielauswahl im Kartenbereich; gespeicherte manuelle Positionen bleiben erhalten. Der native Header bekommt einen konstanten 28-Pixel-Inset unabhaengig von UI-Skala. Beim Wiederanheften werden originale Profil-DOM-Knoten und temporaere Inline-Stile wiederhergestellt. ResizeObserver ist optional; Host-Layoutaktualisierung und Resize liefern den Fallback.

Neue lokale Hostdatei tracker-efb-floating-layout.js wird allowlisted, vor host.js geladen und in pkg.assets aufgenommen. UI-Assetrevision 48002 verhindert alte Cacheantworten. Keine Aenderung an Missionen, Ports, nativen Schliessen-/Minimieren-Handlern oder Tracker-Transport. Rollout benoetigt eine frisch gebaute Tracker-EXE; kein neuer SDK-Build. Reales MSFS-/Coherent-/VR-Feldtesting bleibt nach dem Browsernachweis erforderlich. Noch keine Kanalaktivierung.

Nachweis: 33 Node-Tests bestanden, inklusive Coherent-Syntax und SDK-Lifecycle. Browsermatrix mit 60 Faellen (600/838/1024 Pixel Breite, 2D/VR, 90/100/150/200/300 Prozent, Popout/Toolbar) und 20 Faellen ohne ResizeObserver bestanden. Geprueft: Drawer-/Menuegrenzen, echte Hit-Tests von Zahnrad/RTE, offene Menues beim Wechsel, native Insetgroesse, nicht ueberlappende Telemetrie, Zeichenknopf, Rueckkehr zu denselben physischen DOM-Knoten und Abmessungen, wiederholte Wechsel ohne Groessendrift. Gear-Menue per Browserklick oeffnet/schliesst. Bestehende Schrift-/Reset-/Drag-/Canvas-Regressionspruefung ebenfalls bestanden. Kartenkacheln und echte SDK-Fenster wurden im Offline-Browser nicht abgenommen.

### 2026-10-06: Tracker v484 Alpha – Popout-/VR-Vergleichsrelease

Nutzer autorisiert den Release zum direkten Vergleich mit dem verbesserten oeffentlichen v483. Unveraenderte v483-Basis plus gepruefter Popout-/Toolbar-Fix; SDK 0.4.20 bleibt unveraendert. Assetrevision 48401, SW v1939 fuer den Quellpush. Frischer Windows-x64-EXE-Build mit dokumentierter pkg-Option --no-bytecode --public --public-packages '*'; PE-Header, Version und enthaltene neue Layout-/Scale-/CSS-Assets verifiziert. 33 Node-Tests und 60 Browserfaelle auf dem Buildstand bestanden; die vorherigen 20 Fallbackfaelle und Schrift-/Drag-/Canvas-Pruefungen gelten fuer dieselben unveraenderten UI-Dateien. Echter MSFS-/VR-Vergleich folgt durch den Tester.

EXE: 173552664 Bytes, SHA-256 3888ad74a58ec1196adc663b64f11c9cebaa676ed4ecc2c589e013f51d985d68. Alpha-Kanal wird erst nach Release-Upload und oeffentlicher Download-/Hashpruefung aktiviert. Stable bleibt unveraendert. Vergleichsanleitung: docs/tracker-v484-release-notes.md.

Alpha-Aktivierung v484 nach verifiziertem oeffentlichem Download: 173552664 Bytes und SHA-256 3888ad74a58ec1196adc663b64f11c9cebaa676ed4ecc2c589e013f51d985d68. Release-Quellcommit/Tag v484: 55436458c1221089b72f082fa8967dd239765095. alpha.json verweist exakt auf dieses EXE-Asset; SW v1940 fuer den Aktivierungspush. SDK-Alpha 0.4.20 und Tracker-Stable unveraendert. Tester vergleicht v483/v484 mit identischen UI-Profilen, Mission und Fensterabmessungen; physisches 3D-EFB als Referenz.


### 2026-10-06 Livevergleich der EFB Rendergrößen in 2D

Tracker v484, tatsächlich installiertes SDK 0.4.19, MSFS 1.8.16.0, A2A Comanche. Cockpit außen 558x831 / iframe 558x791, Popout außen 550x727 / iframe 408x578, Toolbar außen 573x749 / iframe 569x709. Überall DPR 1 und UI Skala 100 %. Profilpuffer je Ebene 558x138, 408x81 und 569x118. Cockpit Tablet panel.cfg definiert pixel_size und size_mm 558,831. Tab Wechsel bleibt in derselben EFB WebView; Toolbar erzeugt eigenen Tracker iframe samt Profilpuffern. Wiederanheften stellt Ausgangsgrößen wieder her. Kein Nachweis höherer 2D Popout Layoutauflösung, keine native GPU Textur oder FPS Messung. Nutzer beschränkt diese Abnahme auf 2D; VR offen. Profilkandidat nur apply --check, keine Quell-/Paketänderung. Ergebnis OneDrive/VFR-Multitool-VR-Performance-Result-2026-10-06. Keine Installation/Veröffentlichung.


### 2026-10-06 Fake VR Performance Diagnose nach Livevergleich

OneDrive Ergebnisordner VFR-Multitool-VR-Performance-Result-2026-10-06 enthält sechs separate Nutzer Overlaybilder, Kontextnachweise und temporäre Funktionsprobe. Ohne Tracker Hauptansichten ruhige Grafiklimitierung; einzelne Popout und Cockpit App zeigen zusätzliche UI Last. Bestbelegter Code Hotspot: MutationObserver auf Textänderungen ruft applyEfbFontScale; GAEfbUiScale.apply schreibt Layout auch bei identischen Werten. Live Cockpit Probe 48 apply in 8129ms, 763ms inklusive Unteraufrufen, max23ms bei konstantem100 Prozent Zoom. SDK Pause stoppt Parent Timer, lässt Tracker Child iframe geladen; dessen Polling braucht explizite Aktivitätssteuerung. Zweite physische App war nach Wiederanheften erneut geladen; erster Cockpit Screenshot deshalb nicht als Einzeltest werten. Letzter Screenshot und Kontextprüfung genau ein Host. Profil Background clear0 im Probeintervall; Foreground42 Frames/407ms, daher Profilcandidate nicht als bewiesene Ursache darstellen. Toolbar Header RAF nur weiterer Kandidat. Keine Produktkorrektur/Installation, native GPU Textur und echte Headset Abnahme offen.

### 2026-10-06 Performancekorrektur auf Nutzerauftrag, Integrationskandidat

Auf Basis 04967c4d53ba94587d6fec3f666296ad005fa89e (v484) entkoppelt die Textnormalisierung ihre MutationObserver-Updates vom Root-Layout. UI-Scale schreibt das Layout nur bei geaendertem Body, Viewport, DPR, effektivem Zoom oder Surface. Resize, echter Zoom und Physical/Popout-Wechsel bleiben aktiv. Assetrevision 48402 ist fuer den Kandidaten reserviert und muss bei Integration auf den aktuellen Tracker angepasst werden.

SDK onPause/onClose entladen den Tracker-iframe nach dem Stoppen der Parent-Timer. Bestehendes onOpen/onResume erzeugt einen neuen Channel und eine neue UI mit aktuellen Snapshots. Dies nutzt den bereits vorhandenen Reload beim Resume, statt einen zweiten partiellen Polling-Lebenszyklus einzufuehren. SimConnect, Authority, Missionsworker und Trigger werden nicht geaendert; SDK UI-Pause ist keine Simulatorpause. Native Sichtbarkeit muss die SDK-Callbacks tatsaechlich ausloesen; die Feldabnahme bleibt erforderlich. Audio-Lease und rein lokale, nicht persistierte UI-Zustaende sind beim Feldtest ebenfalls zu pruefen.

Livevergleich mit temporaerem gleichwertigem Scale-Guard: 48 Aufrufe/8058ms kosten 1,1ms statt 763,4ms im Ausgangsfenster; Profile-Bridge 45 Updates, Foreground 43 Frames/517ms. Kein Nachweis eines Gesamt-FPS-Gewinns. Zwei weitere Flight-Samples sind 227/250ms alt und zeigen fortlaufende Daten. Guard gilt nur fuer das aktuelle Dokument, nicht als installierter Produktstand. 36 Node-Tests, Typecheck/App-Bundle und 60 Browser-Layoutfaelle bestehen; native SDK-Pause/Resume, echte Headsets und eine Hintergrundmission bleiben Feldtestpunkte. Kandidat und Nachweise in OneDrive/VFR-Multitool-VR-Performance-Result-2026-10-06/candidate-performance-fix. Noch kein neuer offizieller SDK-Paketbau, EXE-Release oder Community-Update.

Folgeauftrag desselben Tages: SDK-Kandidat 0.4.21 offiziell mit SDK 1.7.2 und fspackagetool -forcesteam -rebuild -nopause gebaut, nachdem der Nutzer MSFS beendet hat. Der Batch-Baulauf beendet sich erfolgreich; RPTErrors leer, 20 Layout-Eintraege und 19 Copy-Quelldateihashes geprueft, alle 22 Archivdateien hashgleich zum Paket. ZIP 443178 Bytes, SHA-256 c00d3d8d413f895f7c6cee54528627b2ffd84b1b616c4498706056918ab90d82. App-Bundle/Typecheck unter 0.4.21 neu gebaut. Version in package.json, Lockfile und PackageDefinition konsistent. Archiv und Quellen im bestehenden OneDrive-Handoff; Kanalvorlage bleibt inaktiv. Keine Installation oder Veroeffentlichung. Hauptagent integriert Tracker-Korrektur und stellt passende neue Test-EXE bereit; danach dieselbe In-Sim-Vergleichsreihe mit SDK 0.4.21, nativem Lifecycle und Hintergrundtriggern.

### 2026-10-06: Alpha-Vergleichsrelease v485 / SDK 0.4.21

Nutzer autorisiert den gemeinsamen Alpha-Rollout fuer den Vergleichstest. Basis ist der aktuelle oeffentliche v484-Aktivierungscommit 04967c4d53ba94587d6fec3f666296ad005fa89e plus die gepruefte Windows-Rueckgabe. Textmutationen skalieren nicht mehr global neu; Root-Layout dedupliziert identische Viewport-/DPR-/Faktor-/Surfacewerte. SDK onPause/onClose entladen den Tracker-Child, onOpen/onResume laden wie bisher mit frischem Channel. Aktive Pollintervalle, Mission-Authority, SimConnect und native Toolbar-Handler sind unveraendert. Separater Profil-Invalidierungskandidat und Header-RAF-Optimierung sind nicht Bestandteil dieses Vergleichsreleases.

Assetrevision 48501, SW v1941 fuer den Quellpush; frischer Windows-x64-Tracker-Build. Offizielles SDK-1.7.2-ZIP 0.4.21 wird unveraendert verwendet: 443178 Bytes, SHA-256 c00d3d8d413f895f7c6cee54528627b2ffd84b1b616c4498706056918ab90d82. 44 Node-Tests und 60 Browser-Layoutproben bei der unabhaengigen Rueckgabepruefung bestanden; SDK-Archivhash, CRC, 20 Layoutgroessen und 19 Quellhashes geprueft. Lifecycle-Tests lokal mit TypeScript 5.9.3 transpiliert, offizieller Windows-App-Build mit gelocktem 5.6.3.

Die Live-Scale-Probe (763.4 auf 1.1 ms in etwa acht Sekunden) belegt reduzierte Funktionsarbeit, keinen Gesamt-FPS-Gewinn. Fake VR ist kein echtes Headset. SDK-Lifecycle-Kandidat war vor Rollout nicht installiert. Reale VR-FPS sowie Mission-/Audioverhalten bei Schliessen, Pause und Wiedereroeffnen bleiben Gegenstand des anschliessenden Feldvergleichs. Nutzer hat diesen Alpha-Testrollout explizit freigegeben; keine Stable-Promotion. Kanalaktivierung erst nach Release-Download und Paketvalidierung.

Alpha-Artefakte v485 und efb-app-v0.4.21 veroeffentlicht und erneut oeffentlich heruntergeladen: EXE 173555904 Bytes, SHA-256 7cc20e701f4dddec1848a600f56312dc43cd2bfb4997bc03aa3fa228a4b10a87; SDK-Archiv exakt wie oben, Desktop-Entpacker/Paketvalidierung erfolgreich. 44 Node-Tests, Interface-Regressionspruefung und weitere 20 Browser-Fallbackfaelle ohne ResizeObserver bestanden. Nur Alpha-Kanalaktivierung; SW v1942 fuer diesen Zeigerpush. Echt-VR-Vergleich v484/SDK0.4.20 gegen v485/SDK0.4.21 steht noch aus.


### 2026-10-06: DOM-Redraw-Deduplizierung nach v485, lokaler Integrationskandidat

OneDrive-Handoff VFR-Multitool-EFB-UI-Redraw-Handoff-2026-10-06 auf oeffentlicher Alpha-Basis 1bf9a8f9b62852a527cca237235d4832c4ee3c18 ausgewertet. Der Windows-Befund stammt aus Fake VR bei stehendem Flugzeug: temporaere Gleichheitspruefung reduziert 976 auf 18 DOM-Mutationen in etwa zehn Sekunden bei Profil/Follow Aus. Overlay und Nutzerbestaetigung zeigen ruhigere Coherent-Last, aber keinen gemessenen Gesamt-FPS-Gewinn oder echten Headset-Test. Alte Source-Reference nicht ueber die aktuelle Alpha kopiert.

Kandidat prueft Text, Attribute und Inline-CSS vor dem Schreiben am aktuellen Element. CSS-Normalisierung und Prioritaet werden beruecksichtigt; ersetzte Knoten und externe Aenderungen bleiben aktualisierbar. Unveraenderte Wegpunkt-/Frequenzbeschriftung behaelt ihre Kindknoten und Glyph-Spans. Kompass, Telemetrie, Toolbar-ARIA und Profiltelemetrie schreiben nur geaenderte Ausgaben. Pro EFB-Leaflet-SVG-Renderer wird ausschliesslich der abschliessende, exakt gleiche d-Attributwert ausgelassen; Projektion, Clipping, neue Layer, Zoom und Pan bleiben aktiv. Keine globale DOM-/Leaflet-Prototypaenderung, keine Koordinatenquantisierung und keine Pollintervall-Aenderung. Root profile.js bleibt kanonisch; EFB-Profilasset neu generiert. SDK 0.4.21 unveraendert, kein neuer SDK-Bau notwendig.

Reproduzierbare Offline-Browserprobe tools/efb-redraw-ui-selftest.mjs vergleicht v485 mit dem Kandidaten bei 24 identischen synthetischen Flugsamples. Physisches EFB, Profil/Follow Aus: 431 auf 24 Mutationen; Profil/Follow An: 681 auf 228. Popout/Toolbar ebenfalls geprueft; deren andere Layoutgroessen sind kein identischer A/B-Vergleich zur physischen Ansicht. Bewegte Samples aktualisieren Heading (359/0-Uebergang), Hoehe, Steigrate, Profil, Vorhersage und Follow. Neue Pfade, Zoom/Pan, Frequenzwechsel und Knotenersatz bestehen. 53 Node-Tests, Interface-Regressionspruefung, 60 Layoutfaelle und Schrift-/Reset-/Canvas-Browserregression bestehen. Kartenkacheln sind in der Offline-Probe nicht verfuegbar.

Assetrevision 48502 fuer diesen lokalen Kandidaten. Keine Veroeffentlichung, neue Tracker-EXE, Kanalaktivierung oder Stable-Aenderung. DOM-Zaehler sind keine FPS- oder CPU-Zeitmessung. Echt-VR-Vergleich bei bewegtem Flugzeug, gleichzeitigem 3D-EFB/Toolbar und Mission/PC-Audio bleibt erforderlich. Hintergrund-/Canvas-Invalidierung und nativer Header-RAF sind nicht Teil dieser Aenderung. Patch und Nachweise: efb-dom-redraw-20261006 im dauerhaften Aufgaben-Artefaktordner.


### 2026-10-06: Alpha v486 – DOM-Redraw-Vergleichsrelease

Nutzer autorisiert Bau und Alpha-Rollout nach dem Nachweis, dass echte Aenderungen weiter aktualisiert werden. Der zuvor dokumentierte Kandidat wird mit Tracker v486 / Assetrevision 48601 ausgeliefert; SW v1943 fuer den Quellpush. Exact-output-Guards verwerfen keine Snapshots, veraendern keine Aktualisierungsintervalle und quantisieren keine Koordinaten. Neue/ersetzte DOM-Knoten und externe Style-Aenderungen werden aktualisiert. Vorliegende 53 Node-Tests, 60 Layoutproben, Schrift-/Reset-/Canvas-Probe und Interface-Regressionspruefung bestehen. Bewegter Browserlauf prueft Kurs, Hoehe, Steigrate, Profil, Follow, Vorhersage, Zoom/Pan und neue Linien. SDK 0.4.21 und die Stable-Kanaele bleiben unveraendert. Neue EXE wird vor Alpha-Kanalaktivierung heruntergeladen und gegen Groesse/SHA-256 geprueft. Gesamt-FPS und echtes VR-Headset sind damit noch nicht abgenommen; der reale Vergleich folgt mit diesem Release.

Windows-x64-EXE v486 erfolgreich im gleichen Cross-Build-Modus wie v485 gebaut (no-bytecode/public). 173557031 Bytes, SHA-256 a8f64a5be7a36ff145c6def1066985ff827e52d58e9b7b25063b462fde1a1b29. PE-Machine x64 und exakte eingebettete Inhalte von Shared-Presentation, Host, Profil-Bridge, generiertem Profil und Web-Client geprueft; eingebettete Version v486 und Assetrevision 48601 bestaetigt. 46 betroffene Node-Tests und Interface-Regressionspruefung nach Versionsanpassung erneut bestanden; unveraenderte SDK-Lifecycle-Pruefung umfasst weitere sieben Tests.

Tracker v486 als unveraenderliches GitHub-Release veroeffentlicht; erneuter oeffentlicher Download byte-identisch zur geprueften EXE (173557031 Bytes, SHA-256 a8f64a5be7a36ff145c6def1066985ff827e52d58e9b7b25063b462fde1a1b29). Nur Tracker-Alpha-Zeiger auf v486 gesetzt, SW v1944 fuer die Kanalaktivierung. EFB-Alpha bleibt exakt 0.4.21, beide Stable-Zeiger unveraendert. Reales VR-FPS-/Frametime-Ergebnis ist noch offen.

### 07.10.2026 – frühe Boarding-Wetterreaktion (lokal)

Boarding-Recipe enthält bis zwei kompakte örtliche Wetterbaselines. Tracker
wertet aktuelle Bodentelemetrie erst bei Wiedergabe aus, nicht im Prewarm.
Veraltete vorbereitete Ansagen werden über den bestehenden Job-Konfliktpfad
ersetzt. `weatherMismatchUsed` bleibt im Voice-Outcome und Snapshot erhalten;
Anflug/Farewell verwenden diesen autoritativen Merker. Web/EFB präsentieren
weiterhin dieselbe Tracker-Ansage; keine eigene EFB-Erkennungslogik.
Release/Tracker-Build und Prüfung im laufenden Simulator stehen aus.


### 07.10.2026 – optionale Preset-Wechselerkennung (lokal, experimentell)

Die native EFB-App fragt `JS_LISTENER_WEATHER` / `ASK_UPDATE_PRESET` im
Fünf-Sekunden-Takt ab. `UpdatePreset.index` unterscheidet Live (0) und Presets.
Das ist aus Entwicklerberichten abgeleitet und noch nicht im Simulator bestätigt.
Die Host-Nachricht ist an Parent und Frame-Kanal gebunden; das bestehende
authentifizierte Cockpit-Heartbeat liefert die reine Beobachtung an den Tracker.
Nur EFB-Sessions mit `sim.weather-preset.v1` dürfen berichten. Fehlende API,
fehlendes Paket, abgelaufene Antworten und widersprüchliche EFBs liefern unbekannt.
Das EFB ändert kein Wetter und löst selbst keine Missionsereignisse aus.

Der gemeinsame `mission-weather-preset-core.js` vergleicht Telemetrie vor/nach
bestätigten Indexwechseln. Gleiche Bedingungen bleiben stumm. Deutliche Änderungen
müssen mindestens zwei Sekunden und drei Samples anhalten; Übergänge haben ein
40-Sekunden-Fenster. Zwei Minuten Cooldown, gespeicherter Tracker-Voice-Zustand.
Ohne frischen Preset-Status erkennt der Tracker kurzfristige Wetterwertänderungen,
kommentiert aber nur deren Beobachtung, ohne einen Regler-/Presetwechsel zu behaupten.
Damit läuft der Fallback ohne EFB-Paket im Tracker-Hintergrund. Native Polls laufen
solange die Simulator-View lebt; SLEEP/Pause kann sie aussetzen, dann greift der
Fallback. Kein garantierter Hintergrundservice des geschlossenen EFB.

Web-Authority nutzt denselben Kern über bestehende Flugtelemetrie; Tracker-Authority
nutzt zentrale `voice.flight`-Effekte und projiziert `weather_preset` zum EFB/App.
Das bestehende Migrationsgate bleibt erhalten: neue Bush-Kapitel sind weiterhin
nicht vollständig in Tracker-Authority migriert. Neuer Tracker- und EFB-Build
vor Veröffentlichung erforderlich; kein Release, noch kein In-Sim-Nachweis.

Validierung: 83 Core-, Session-, Runtime-, Voice- und transpilierten nativen
EFB-Mocktests bestanden. Vollständiger EFB-SDK-Typecheck/Package-Build ist in
diesem isolierten Checkout mangels SDK-Abhängigkeiten noch nicht durchgeführt.


### 07.10.2026 – Wetterwechsel ohne EFB nachgeschärft (lokal)

Starke Messwertänderungen werden unabhängig vom Preset-Status erkannt, auch
bei unverändertem Live-/Preset-Index. Nur ein tatsächlich beobachteter, noch
frisch bestätigter Indexwechsel erlaubt eine Preset-Anspielung. Ohne diesen
Nachweis beschreibt der Passagier ausschließlich das Wetter; diese Vorgabe
hat auch gegenüber Simulator-Humor im übrigen Missionskontext Vorrang.
EFB-Abbruch setzt die Messbaseline neu; spätere Änderungen bleiben erkennbar.
Mehrfachmessung, Bewegungsprüfung und Zwei-Minuten-Cooldown bleiben bestehen.
Regressionen prüfen Erkennung ohne EFB, nach Verbindungsabbruch, bei gleichem
Preset und Unterdrückung einzelner Ausreißer. In-Sim-/Release-Nachweis offen.


### 07.10.2026 – starke Zeitsprünge (lokal)

Optionale SimConnect-Felder ABSOLUTE TIME, LOCAL TIME und SIMULATION RATE
gehen in Tracker-Telemetrie und Web-Relay. SDK-Quelle:
https://docs.flightsimulator.com/msfs2024/html/6_Programming_APIs/Environment_Variables.htm
Der gemeinsame Beobachtungskern erkennt abrupte Verschiebungen von mehr als
3600 Sekunden in beide Richtungen, nach Abzug des normalen Zeitablaufs und
der gemeldeten Zeitbeschleunigung. Die absolute Uhr vermeidet Mitternachts-
und Zeitzonenfehler. Fehlende Uhrwerte deaktivieren nur diese Beobachtung.
Kurze Pause-/Menübesuche behalten die Ausgangsuhr bis zwei Minuten, damit
eine dort vorgenommene Änderung nach Rückkehr erkennbar ist. Lange Lücken,
Missionstart/-ende und einzelne rückgängig gemachte Ausreißer bleiben stumm.
Drei Messungen über mindestens zwei Sekunden bestätigen den Sprung; Busy
wartet bis höchstens 40 Sekunden. Wetter und Zeit teilen zwei Minuten Cooldown.
Der bestehende Voice-Effect time_shift nutzt denselben Authority-/Queuepfad
und dieselbe Präsentation in App/EFB; bestehende Familiengates bleiben erhalten.
PAX darf über die Uhr scherzen, aber keine Lichtverhältnisse, konkrete Ursache
oder Terminfolgen erfinden. Kein EFB-Paket erforderlich. Build/Release und
In-Sim-Prüfung stehen aus.

Validierung: 61 Wetter-/Zeit-Core-, Tracker-Runtime- und Boarding-Voice-Tests
bestanden, darunter ein autoritativer Tracker-Run mit ausgeführtem
voice.flight/time_shift-Effect und gespeichertem gemeinsamen Cooldown.
Syntaxprüfungen und git diff --check bestanden. Keine echte TTS-/In-Sim-Probe.


### 07.10.2026 – Bush-/Umgebungs-Build-Kandidat v487

Fortschreibung der vorherigen lokalen Abschnitte: Bush-Kapitel sind jetzt auch
in Tracker-Authority migriert, inklusive stabiler Claims, vorbereiteter Kapitel,
Sprecher-/Abschnittsprüfung, erneuter Geo-/Pause-/Slew-Prüfung vor Playback und
persistenter tatsächlich gesprochener Kontinuität bis Farewell. Die zentrale
Mission-Voice-Lane spielt Ansagen seriell; der Voice-Service sperrt Wiedergabe
auch über mehrere Clients. Bestehende Bush-Rezepte bleiben aktiviert.

Umgebungskontext ist nur für Bush freigeschaltet. Wetter bleibt optional;
Telemetrie-basierte Wetter- und Zeitsprungreaktionen funktionieren ohne natives
EFB. Preset-Ursache wird nur bei frischem authentifiziertem Nachweis erwähnt.
Windows-Tracker lokal gebaut, gepackter macOS-IPC/Authority-Smoke-Test bestanden.
SDK-Mocktests prüfen Listener-Ausfall und Heartbeat. Vollständiger nativer
EFB-SDK-Build sowie Windows/SimConnect/In-Sim-Abnahme fehlen noch; keine
Veröffentlichung. Die früher genannten offenen Kapitel-Gates sind damit
fortgeschrieben, nicht die bestehenden Freigaben anderer Rezeptfamilien.


### 07.10.2026 – Windows-SDK-Handoff in OneDrive

Auf Nutzerauftrag liegt der nächste Build-/Prüfauftrag unter `OneDrive/VFR-Multitool-Bush-Weather-SDK-Handoff-2026-10-07/HANDOFF.md`. Enthalten sind die vollständigen benötigten SDK-Projektquellen auf Basis 5ab9d3197/Quellversion 0.4.21, der gezielte native Preset-Patch, Quell-/Archivhashes, aktuelle Testlogs sowie die frisch gebaute Tracker-Test-EXE v487. Vorgeschlagene isolierte SDK-Kandidatenversion 0.4.22, vor Veröffentlichung auf Verfügbarkeit prüfen. Der optionale PowerShell-Helfer baut/validiert und legt Ergebnisse in OneDrive ab; er installiert oder veröffentlicht nichts und wurde auf dem Mac nicht ausgeführt.

Windows muss den realen Listener-Vertrag einschließlich Bereitschaft, Payload/Index, Live-Bedeutung und Cleanup anhand offizieller SDK-/Simulatorquellen bestätigen. Die zwei lokalen Mocktests sind kein API-Nachweis. SDK-Build, SimConnect, tatsächliche Wetter-/Zeitsprungreaktionen und serielle Voices mit/ohne EFB bleiben Abnahmepunkte. Nutzer startet den Run selbst.


### 07.10.2026 – SDK-Rückgabe integriert, Tracker-Teststand v488

Fortschreibung des v487-Handoffs: Die offizielle SDK-Rückgabe liefert den
nativen Listener-Vertrag und das gebaute EFB-Paket 0.4.22. Native Quelle exakt
hashgleich, Archiv/Manifest/Layout/CRC verifiziert. Feldname sPresetName,
Listener-Readiness, TTL und Destroy-Abbruch sind abgesichert. Echte In-Sim-
Abnahme fehlt weiterhin; keine Veröffentlichung oder Installation.

Menü-/Pause-/Slew-Behandlung der Wetter-/Zeitbeobachtung korrigiert; gemeinsame
Niederschlagskorrektur nach ausdrücklicher Nutzerfreigabe: STATE 2 ist trocken,
4 Regen, 8 Schnee, 12 gemischt; RATE erhält keine erfundene Stundenbasis oder
Intensitätsbewertung. Worker, Relay, Runtime-/Ankunftssnapshot, Flugprotokoll und
alle gemeinsamen Voice-Familien nutzen die kanonische Normalisierung. Kern aus
passenger-voice.js generiert; sieben Drift-Prüfungen bestehen.

Im EFB-Session-Client neue optionale Verkettung/Spread-Ausdrücke für Coherent
ersetzt. Asset-Revision 48801, Tracker-Test-EXE v488. 359 unterschiedliche
Automatik-/Browserfälle bestanden; gepackter IPC-/Authority-Test erfolgreich.
Einzelne letzte Formulierungs-/Speicheränderungen gezielt erneut geprüft.
Vollständige Details und Feldprobe: analysis/bush-live-20261007/integration-result.md.


### 2026-10-07: Alpha-Hotfix v487 fuer Audio-Menue-Eingabefelder

Nutzer autorisiert die unmittelbare Alpha-Auslieferung nach dem Feldvideo mit
intermittierend fehlenden Audioausgabe-/Warnstimme-Selects und Lautstaerkeregler.
Die genaue Tester-Runtime ist nicht bestaetigt; Basis ist oeffentliches v486
(5ab9d31970a392b8765ac2a2788aa06583f0771f). Der gemeinsame Audioclient
vergleicht value, checked, Statuslabel und Menuesichtbarkeit vor dem Schreiben
am aktuellen Knoten. Fokussierte Select-/Range-Werte bleiben bis zum naechsten
Poll nach Fokusverlust unangetastet. Partial/stale-Warnstatus wird direkt als
finaler Text dargestellt. Echte Settingsaenderungen, Ersatzknoten und externe
DOM-Aenderungen werden weiter synchronisiert. Pollintervalle, Settings-ACKs,
Playback-Lease und Mission-Authority bleiben unveraendert.

Instrumentierte Node-DOM-Probe: 20 identische Polls schreiben in v486 280 Mal
auf die getesteten Felder, im Hotfix kein Mal. Geaenderte Werte, Fokus,
Fokusverlust, Ersatzknoten und partial-Warnstatus bestehen. Dies beweist den
vermiedenen Schreibzyklus, noch keine Behebung des Flackerns im Simulator.
Ein Z-Layer-/Coherent-Paint-Fehler bleibt bis zum realen Vergleich offen.

Tracker v487 / Assetrevision 48701; SW v1945 fuer den Quellpush.
Der Fix wird aus einem separaten Checkout gebaut. SDK-Paket 0.4.21 bleibt
unveraendert, da die betroffenen Assets vom Tracker geliefert werden.
Stable bleibt auf seinem bisherigen Artefakt. Alpha-Kanal wird erst nach
verifiziertem Release-Download umgeschaltet.

45 Node-Tests und Interface-Regressionspruefung bestanden. Windows-x64-EXE
mit pkg 6.18.1/Node18 ohne Bytecode gebaut; 173566255 Bytes, SHA-256
1618552c4041bead3f1077badaca3e6f506cef722d06f24ee5ed1d589910302f. Die exakten Audioclient-/Web-Client-Quellen,
Tracker v487 und Assetrevision 48701 sind in der EXE nachgewiesen.

Release v487 veroeffentlicht; erneuter oeffentlicher Download ist byte-identisch
zu der geprueften EXE (Groesse/SHA-256 wie oben). Browser-Menueprobe mit
dauerhaft verfuegbarem synthetischen Audio-Snapshot besteht: Checkbox-Kontrast,
Maus-/Tastatur-Change, deutsche Schrift und PAX-Schliessen. Die unveraenderte
Offline-Fixture ohne Audio-Snapshot schliesst das Audio-Untermenue beim naechsten
Poll und scheitert daher erst beim Screenshot; kein realer Simulatornachweis.
Nur Tracker-Alpha wird auf v487 gesetzt, SW v1946 fuer den Kanalpush.
SDK 0.4.21 und beide Stable-Zeiger bleiben exakt unveraendert.
Tester soll den Tracker aktualisieren/neustarten und EFB/Toolbar neu oeffnen.
Reale Coherent-Aussetzer und Settings-ACKs im Simulator bleiben zu bestaetigen.


### 2026-10-07: Alpha-Hotfix v488 – offene Menues behalten Fokus und DOM

Nach weiterhin gemeldetem Flackern/Klickausfall unter v487 wurde der gestrige
Floating-Layoutpfad auf Quellbasis und im Browser reproduziert. Das zusaetzliche
Testerlog stammt vom 04.10.2026 (v467/SDK0.4.14/Assets46501); es ist kein
v487-Testnachweis. Unabhaengig davon verliert die veroeffentlichte v487-Basis
im Browser den Fokus: syncToolbarLayout -> FloatingLayout.refresh ->
positionMenus ruft fuer bereits geoeffnete Menues erneut die Oeffnungsfunktion
auf. Zehn identische Flugupdates erzeugen zehn DOM-Remove-/Add-Zyklen und
130 Menue-Stylemutationen. Das Auswahlfeld verliert den Fokus an BODY.
Der Floating-Pfad wurde mit v484 am 06.10.2026 eingefuehrt.

Nutzer autorisiert Korrektur und unmittelbaren Alpha-Rollout. Die kanonische
map-profile-controls.js trennt einmaliges Oeffnen von reinem Repositionieren.
Der Floating-Host verwendet bei offenen Audio-/Anzeige-/Profilmenues nur noch
die Positionierung: keine DOM-Neueinsetzung und kein visibility-Umschalten.
Positions-/Groessenwerte werden nur bei Aenderung geschrieben; natuerliche
Inhaltshoehe wird ohne Zuruecksetzen der bisherigen max-height gemessen.
Erstes Oeffnen, Viewportbegrenzung und echte Groessen-/2D-/VR-Wechsel bleiben
aktiv. Das EFB-Asset wird aus derselben kanonischen App-Quelle neu generiert.
Keine Aenderung an Telemetrietakt, Mission, Audio-Lease oder SDK-Lifecycle.

49 Node-Tests und Interface-Regressionspruefung bestehen. Neuer Browsertest
tools/efb-menu-focus-ui-selftest.mjs prueft 18 Kombinationen aus drei Menues,
physical/popout/toolbar und 2D/VR: nach zehn Updates keine DOM-Neueinsetzung,
keine Menue-Stylemutationen und kein Fokusverlust. Echte Mausklicks kommen
auch bei einem Flugupdate zwischen mousedown und mouseup an. Derselbe Test
mit GA_MENU_BASELINE_REF=v487 reproduziert den alten Fokusverlust. Bestehende
60 Popout-/Toolbar-Layoutfaelle einschliesslich offener Menues bei VR-Wechsel
und Rueckkehr zur physischen Ansicht bestehen. Dies ist ein Browsernachweis;
Coherent-Flackern und Bedienung im MSFS bleiben im Feld zu bestaetigen.

Separater Releasecheckout auf oeffentlichem v487-Aktivierungscommit
52ce450d687e9cf2dabbc80cda2c05db6670a0f0. Tracker v488 / Assetrevision 48801,
SW v1947 fuer den Quellpush. SDK-Paket 0.4.21 und Stable-Kanaele unveraendert.
Windows-x64-EXE mit pkg 6.18.1/Node18 ohne Bytecode gebaut.
173568049 Bytes, SHA-256 67d354a18d0ad93747a43f7003e5c1c480a9b81cf61f43768f9b9157475806f2.
Exakte Floating-Layout-, generierte Profilmenue- und Web-Client-Quellen sowie
Version/Assetrevision sind in der EXE geprueft. Kanalaktivierung erst nach
verifiziertem oeffentlichem Download.

Weitere 20 bestehende Layoutfaelle ohne ResizeObserver bestehen.

Tracker v488 als unveraenderliches GitHub-Release veroeffentlicht. Erneuter
oeffentlicher Download byte-identisch zur geprueften EXE (Groesse/SHA-256
wie oben). Nur Tracker-Alpha-Zeiger auf v488 gesetzt, SW v1948 fuer den
Kanalpush. SDK 0.4.21 und Stable-Zeiger unveraendert. Tester aktualisiert
und startet den Tracker neu und oeffnet EFB/Toolbar erneut. Reale
MSFS-/Coherent-Bedienung und Flackern bleiben im Feld zu bestaetigen.
Release: https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v488


### 2026-10-07: UI-Lifecycle-Kandidat nach v488-Feldbestaetigung

Nutzer bestaetigt die Behebung des urspruenglichen Menueflackerns und beauftragt
Korrektur weiterer UI-Probleme sowie Pruefung weiterer Performance-Konflikte.
Arbeit isoliert auf veroeffentlichtem v488 (7eb2c4610); der gemischte
Hauptworktree wird nicht ueberschrieben. Keine Screenshots auf Nutzerwunsch.
Dieser Stand ist ein Quellkandidat, noch kein neuer Tracker-/SDK-Release.

- Root-Layout sendet ga-efb-layout-change nur bei geaenderter Layoutsignatur.
  Werkzeuge erhalten dadurch Skalierungs-/Surfacewechsel auch ohne nativen
  resize oder ResizeObserver. Identische Telemetrie-Skalierungsaufrufe senden
  weder neue Ereignisse noch Body-Layoutschreibvorgaenge.
- Zeichnen verwendet einheitlich logische Koordinaten fuer Position und
  Bildschirmgrenzen; Pointer-Drag wird aus Bildschirmkoordinaten umgerechnet.
  Bei wenig Platz ist der Werkzeugstapel scrollbar. EFB-Sichtbarkeit verwendet
  display statt einer Coherent-Opacity-Transition; Standalone behaelt Animationen.
- Telemetrie bleibt nach Transportausfall/veralteten Samples mit sichtbarem
  Hinweis Letzte Flugdaten erhalten. Neue gueltige Daten entfernen den Hinweis;
  explizit fehlende/ungueltige Simulatorpositionen blenden die Box aus. Navigation,
  Marker und Profil behalten ihre bisherige Disconnect-Semantik. Nutzerpraeferenz
  fuer ausgeblendete Telemetrie wird weiter respektiert.
- E6B-Hidden-Shells duerfen keine 1px-Basisgroessen an den Rechner senden.
  Oeffnen, Child-Load und echte Layoutwechsel synchronisieren die sichtbare Groesse
  und fordern eine neu gemessene View an. Bewusster Coherent-Fork bleibt erhalten.
- Stoppuhr und Rechner werden beim ersten Oeffnen im EFB in denselben Body-Layer
  wie E6B verschoben; ein vorderer Rechner kann damit tatsaechlich Klicks bekommen.
  Bereits offene Werkzeuge werden weder umgehaengt noch bei jedem Poll erneuert.
  Offene Formeldrawer werden bei Skalierung ebenfalls neu positioniert.
- Offene Anzeige-/Audio-/Profilmenues werden ohne erneutes Oeffnen positioniert;
  erstmaliges Oeffnen behaelt seinen eigenen Pfad. Checklistenbreite benutzt auch
  im physischen EFB den logischen Viewport statt unskaliertem vw.
- Toolbar vertraegt einen einzelnen fehlgeschlagenen Check; zwei Fehler entladen
  das Child. Neuer viewSessionId stellt den Kartentisch auch ohne beobachteten
  Ausfall neu her. Ready-Timeout beendet die Wiederverbindung nicht mehr.
  Generation/Channel/Source schuetzen weiterhin vor spaeten Antworten.

Auslieferung erfordert eine neue Tracker-EXE fuer Host-Assets und ein neues
Community-Paket fuer Panel.js. Keine Kanalaktivierung in diesem Arbeitsauftrag.


Validierung: 35 Node-Tests und Tracker-Interface-Regressionspruefung bestehen.
60 bestehende Popout-/Toolbar-Layoutfaelle sowie 20 ohne ResizeObserver bestehen
(Checklisten, Profilaktionen, Telemetrie, Zeichnen-Hitbox, offene Menues bei VR-
und Surfacewechsel). 18 Menuefaelle pruefen stabilen DOM/Fokus und echte Klicks
waehrend Flugupdates. 24 neue Lifecycle-Faelle pruefen physical/popout/toolbar,
Skalierung 1/1.5/3/1, mit/ohne ResizeObserver, geoeffnete Werkzeuge, reale
Schliessen-Klicks bei gleichzeitig offenen Fenstern, Telemetrie-Stale/Recovery
und keine 1px-E6B-Basisnachrichten. Insgesamt 122 Browserfaelle, ohne Screenshots.
Ein paralleler Browserlauf scheiterte einmal vor dem ersten Fokus-Update an
fehlendem Initialfokus; isolierter finaler Menue-Lauf besteht. Eine Hidden-
Bootstrap-Testwartebedingung wurde gegen noch fehlenden iframe-Body abgesichert.
SDK-Lifecycle-Test konnte im isolierten Checkout mangels SDK-TypeScript-
node_modules nicht geladen werden; SDK-TSX selbst ist unveraendert. Echtes MSFS/
Coherent bleibt Feldabnahme; Browser- und VM-Nachweise ersetzen diese nicht.


### 2026-10-07: Persistente Anzeigeoptionen und Hoehenprofil-Paritaet (Kandidat)

Nutzer fordert dauerhaft deaktivierte Kartenfenster, weiteren Skalierungs-/VR-
Check und Vergleich der Hoehenprofil-Buttons zwischen EFB und Toolbar. Bisher
sind ga_map_hint_* und Profiloptionen nur im Storage der jeweiligen Simulator-
Webansicht gespeichert. Erweiterung von efbDisplay.ui speichert die erlaubten
Anzeigeoptionen im Tracker. Boot-Initialisierung ergaenzt nur fehlende Werte;
vorhandenes false bleibt erhalten. Aenderungen sind Feld-Patches mit persistenter
uiRevision. Ausstehende lokale Wahlen und aeltere Statusantworten duerfen eine
neue Wahl nicht ueberschreiben. Legacy-2D-/VR-Schriftmigration bleibt unabhaengig.
Ein RAM-publicState des Displaycontrollers wird im bestehenden Statusstrom
mitgeliefert: kein weiterer Poll-Timer und keine Config-Dateilesung je Tick.

Profilmoduswahl AUTO/RTE/HDG, Profilsichtbarkeit und eingeklappte Toolbar sowie
explizit geaenderte Reiseflughoehe/Steigrate sind gemeinsam gespeichert.
LocalStorage dient weiter als Fallback. Bekannte GS aus dem ersten Live-Snapshot
initialisiert HDG konsistent, statt pro Ansicht auf verschiedene EMA-Anlaufzeiten
zu warten. Manuelles RTE unterdrueckt erneutes Auto-HDG; Reconnect wendet die Wahl
wieder an. Gleiche fachliche Daten/Einstellungen bedeuten weiterhin unterschiedliche
Pixelgroessen bei verschiedenen Fensterabmessungen oder dem bestaetigten VR-
Grundfaktor 1.5 fuer Toolbar/Popout.

EFB-Bridge stellt den fehlenden throttledRenderProfiles-Einstieg bereit; Y-Achse,
Zoom und Layeraktionen invalidieren den Hintergrund und fordern explizit einen
coalescierten Profilframe an. Native prompt()-Aufrufe fuer ALT/V/S sind durch
lokale HTML-Zahleneingabe mit Uebernehmen/Abbrechen ersetzt. Y-Achse benutzt die
aktive Profil-Datenbasis, damit HDG ohne Route bedienbar bleibt. Routenupdates
respektieren profile-hidden statt den Profilbutton wieder auf An zu stellen;
verborgene Profile fuehren keine sichtbaren Frame-Loops aus. Resize-Handle wird
nur einmal gebunden. Floating-Profilgrenze folgt mit 60 Prozent demselben Limit
wie der gemeinsame Split-Regler statt der bisherigen 32-Prozent-Kappung.
VR-Nachrichten ohne Surface behalten die bekannte Surface, statt auf unknown
zurueckzufallen und damit den Grundfaktor zu verlieren. Keine andere Aenderung
an der nativen VR-Erkennung oder an Mission-Authority.

Validierung: 65 Node-/HTTP-Tests plus Interface-Regressionspruefung bestehen.
33 neue Profil-/Skalierungsfaelle testen frische Storage-Kontexte und einen
neuen Displaycontroller, dauerhaft deaktivierte Boxen/Profil, RTE/HDG-Paritaet,
ALT/V/S-Eingabe ohne native Dialoge, unmittelbare Canvas-Neuzeichnung durch
Buttons, HDG-Y-Achse ohne Route und 0.9/1.5/3 mit VR/2D auf drei Surfaces.
60 bestehende Layoutfaelle und 20 ohne ResizeObserver, 18 Menue-/Fokusfaelle und
24 Werkzeug-/Lifecyclefaelle bestehen: insgesamt 155 Browserfaelle, ohne Bilder.
Echtes MSFS/Coherent bleibt Feldabnahme. Noch kein neuer Release oder Kanalpush.
### 07.10.2026 – gemeinsamer Release-Kandidat v489 mit Menü-Hotfixes

Bush-/Wetter-/Platzintegration auf veröffentlichten Alpha-v488-Stand integriert.
Die früheren lokalen v487/v488-Bush-Artefakte bleiben überholte Teststände; neuer
gemeinsamer Kandidat ist v489 / Assets 48901, Web-Cache vorbereitet auf v1949.
Audio-/Floating-Menü-Hotfix bytegleich erhalten. 1127 Tracker-/Core- und 524
Missionsfamilien-Tests bestehen nach Ergänzung echter Hilfsfunktionen in fünf
isolierten Vergleichsfixtures. 58 native/Paketchecks, 18 Menü- und 60 Layoutfälle,
Font/Canvas/Redraw und Zielseiten-Browserprobe bestanden. Neue Windows-EXE gebaut,
echter gepackter IPC-/Authority-Prozess getestet; SDK-0.4.22-Archiv unverändert
validiert. Kein Deployment/Release/Kanalwechsel. Windows/MSFS-Abnahme und bekannte
einzelne Platztext-Ungenauigkeiten offen. Details: Tracker-v489-Release.md.

### 2026-10-07: Windows-SDK-Rueckgabe und Alpha-Paket 0.4.23

Windows-Verbindung nach App-Freigabe wieder erreichbar. Bestehenden SDK-Task
beauftragt, Quellen mit Manifesten geprueft und frisches Paket 0.4.23 offiziell
gebaut. Typecheck/App-Bundle/37 Tests bestanden, SDK-Fehlerbericht leer;
20 Layoutgroessen, 19 Copy-Hashes und 22 Archivdateien geprueft.
ZIP 443860 Bytes, SHA-256
97c7647411f2d936ca0210d7ed3fbf5bfcb221150f32adea3e75d35a7e56b0d1.
Release efb-app-v0.4.23 veroeffentlicht, oeffentlich heruntergeladen und lokal
erneut mit produktivem Entpacker/Layout-/Toolbarhashpruefung validiert.
Alpha-Paket 0.4.23 gemeinsam mit bereits aktivem Tracker v490; Cache v1960.
Alle nativen 0.4.22-Aenderungen inklusive Wetterpreset-Erkennung erhalten.
Reale Coherent-Neustart-/Simulator-/VR-Abnahme offen. Stable unveraendert,
keine Installation oder Screenshots. SDK-Rueckgabe unter OneDrive/
VFR-Multitool-UI-Hotfix-SDK-Result-2026-10-07-2211.

### 2026-10-08: Reproduzierter Profilbeschnitt bei UI-Skalierung (Kandidat)

Nutzer reproduziert in Simulator: physisches EFB bei manueller Vergroesserung,
Popout/Toolbar bereits bei VR-Grundfaktor 1.5. Bisheriger Browsernachweis war
zu eng: Menuebuttons/oberer Profilrand statt gesamtem Profil/Canvas innerhalb
der Hostgrenzen. Frischer Kandidat auf Alpha-v491-Basis 60dcbf1e4.

Alle Hosts erhalten logische dvh/dvw/svh/lvh-Einheiten. Map-Shell bekommt
absolute logische Pixelbreite/-hoehe und skalenbereinigten nativen Inset;
keine Abhaengigkeit von Coherent-Aufloesung fester/prozentualer Viewporthoehen.
Flex-Mindesthoehen von Scrollbereich/Inhalt entfernt; skalierte Header und
Profil begrenzt, mobiler Resize-Griff auf 8 logische Pixel, Telemetriepadding
kompakter. Profilrahmen wird in die Hoehe eingerechnet. Physisch 100 Prozent
behaelt bisherige Groessen, Hostbasis bleibt physisch 1/VR-Floating 1.5.
Identische Telemetriepolls erzeugen weiterhin keine Layoutschreibvorgaenge.

62 Node-/HTTP-Tests und Interface-Regression bestanden. Neuer Browsernachweis:
90 Unterkantenfaelle (physisch/popout/toolbar, VR/2D, 90/100/150/200/300 Prozent,
838x883, 838x600, 600x400) mit eingebettetem Statusinset und absichtlich nativer
Viewport-CSS-Deklaration, auch ohne ResizeObserver bestanden. Sichtbare Canvas-
Grenzen geprueft; bei normaler/VR-Default-Skala und Hoehen >=600 muss der
Canvas positiv gross sein. Extrem kleine Fenster mit maximaler effektiver
Skala koennen keinen positiven Canvas garantieren, obwohl die Profilbox
innerhalb der Grenzen bleibt; dies ist keine Simulator-Abnahme dieser Extreme.
33 Profil-/Persistenz- und 24 Tool-/Lifecyclefaelle bestanden. Layoutmatrix
wird separat protokolliert. Keine Screenshots. Reales Coherent bleibt Feldtest.

EFB-Assets aus aktuellen gemeinsamen Alpha-Quellen neu synchronisiert,
einschliesslich bereits freigegebener Profil-/Styleaenderungen. Native SDK-
Quellen nicht geaendert: Paket 0.4.23 bleibt, Auslieferung braucht frische
Tracker-EXE und Assetrevision. Noch kein Build/Release/Kanalwechsel.

Abschliessende bestehende Layoutmatrix: 60 Popout-/Toolbarfaelle einschliesslich
Menues, Hit-Tests, Host-Rueckwechsel und Statusinset nach finalem Fix bestanden.

### 2026-10-08: Rechte Profilbegrenzung im selben Kandidaten

Nutzer weist auf seitliches Auslaufen im Simulatorbild hin. Rechte Kante von
Profilbox, sichtbarem Scrollbereich und Canvas in neue Matrix aufgenommen.
Logische Pixelbreite der Map-Shell deckt auch diesen Root-Beschnitt ab.
Zusaetzliche Luecke bei physischer manueller Skalierung: Profil-Bedienleiste
hatte keinen horizontalen Overflow-Container. Leiste jetzt innerhalb der
Profilbreite scrollbar; sichtbarer Scrollbereich hat explizite Breite und
Min-/Max-Breiten. Virtuelle Routenbreite fuer Profilzoom bleibt erhalten.
Drei zusaetzliche Faelle pruefen echten Profilrenderer mit Terrainpunkten,
25-Prozent-Sichtfenster und horizontalem Scroll, beide Canvas-Layer sowie
Erreichbarkeit des Einstellungen-Buttons nach ScrollIntoView. Insgesamt
93 Unter-/Rechtskantenfaelle; Simulator-Abnahme weiter offen. Kein Release.

Abschluss: 93 neue Unter-/Rechtskanten-/Zoomfaelle jeweils mit und ohne
ResizeObserver bestanden, 60 bestehende Layout-/Menue-/Hit-Testfaelle nach
horizontaler Leistenbegrenzung ebenfalls bestanden. Keine Screenshots.

### 2026-10-08: Alpha v492 profile viewport rollout

- User-authorized rollout of the complete profile bottom/right scaling correction; current Alpha source merged before packaging.
- Tracker v492 / EFB asset revision 49201; Community package 0.4.23 remains compatible.
- After merge: 93 profile viewport browser cases and 62 Node/HTTP tests pass; tracker interface regressions pass. Windows EXE MZ signature and 13 embedded UI source files verified. Real MSFS/VR remains Alpha field validation.
- Released source/tag v492: d540b4bd91387a6e0e543f1385371060bd77d78f. Public EXE download verified: 173655327 bytes; SHA-256 46c3b239b34484c99aade0cb726048286060fe4d66bfb7b01a7cf2d7bcd04f5c. Alpha channel activated separately after verification; Stable unchanged.

### 2026-10-08: Profile content still clipped after v492 (follow-up)

User confirms outer frame now fits, but painted profile content still runs below it when scaling. Previous viewport matrix seeded terrain only in three zoom cases; its main cases checked an empty profile. The strengthened matrix seeds terrain before every scaling transition and requires the inner scroll area and both painted layers to fit the profile, including a 402x580 tablet viewport. A deliberately stale 220px flex height reproduces the clipping before the fix.

EFB-only renderer viewport now derives logical width/remaining height from the visible profile border, subtracts controls/border, explicitly sizes scroll/wrapper/canvases and clamps stale client measurements. Hit-testing uses the same budget. Controls cannot consume the complete profile at extreme scales; their overflow remains scrollable. Real layout events invalidate the profile explicitly; unchanged sizes produce no style writes. Standalone sizing is unchanged. A menu hit-test also exposed the oversized drawer handle overlapping profile buttons at maximum VR scale; its hit area is now centered and bounded within the map area.

Validation: 123 painted-content cases each normal, without ResizeObserver and with stale native dimensions; includes painted lower-region pixels, horizontal zoom/scroll and unchanged-layout mutation check. Native MSFS/Coherent verification remains pending; no screenshots taken.

Follow-up release v494 / asset revision 49401 merges current v493 first.
Final merged build passes 65 Node/HTTP tests, interface regressions and 123
painted viewport cases with stale client dimensions. Browser geometry is read
atomically after the queued layout frame to avoid mixing two scaling frames.
Existing 60 menu/layout/hit tests pass. Windows EXE MZ and 14 embedded UI sources
verified. Community 0.4.23 and Stable unchanged; real simulator test pending.

Published v494 tag/source 6a9fecbb78614ba30777c7ed6eb64f4c6bf4cb3d. Public
Windows EXE verified: 173663617 bytes, SHA-256
374c70631b36ac8d6a0bc4d0a48e0df5676b01979b1b82647de598184c7d4fcf.
Alpha activation follows download verification; cache v1967. Stable and
Community package channels unchanged.

### Öffnungsabgleich der App (2026-10-08, noch nicht veröffentlicht)

- Bei aktiviertem Auto-Sync liest die App beim Öffnen, Anmelden und Wiederanzeigen zuerst das vollständige Cloud-Profil. Vorgemerkte lokale Uploads werden nicht vorher gesendet. Die angenommene lokale Mission wird auch bei bereits bekannter Revision durch den aktuellen Cloud-Missionsslot ersetzt; ein leerer Slot entfernt die lokale Mission.
- Ein lokaler Entwurf wird weder ersetzt noch hochgeladen. Die App vergleicht nur die Cloud-Missionsidentität mit der zuvor angenommenen lokalen Mission und zeigt im Entwurfsbereich einen Hinweis auf eine andere aktivierte Mission oder eine Cloud-Löschung. Eine reine Profilrevision erzeugt keinen Missionswechsel-Hinweis.
- Bei Netzwerkfehlern bleibt die lokale Mission erhalten. Antworten nach Pilotwechsel oder neuer Generierung werden verworfen; gleichzeitige Öffnungsereignisse teilen einen Abruf.
- Nach erfolgreichem Cloud-Abgleich darf ein abweichender alter Tracker-Lauf die App-Mission nicht wiederherstellen. Die Darstellung der App wird ohne Sim-Clear/Abort neu aufgebaut. Die bestätigte Übernahme veröffentlicht anschließend einen Server-Aktivierungsvermerk; ab Tracker v500 bereinigt und ersetzt der Tracker den alten Run anhand dieses Vermerks (siehe Gemeinsamer Missionsslot).
- Automatische reine Missionsuploads vergleichen vor der CAS-Schreiboperation die frisch gelesene Cloud-Missionsidentität. Ein anderer oder gelöschter Cloud-Auftrag darf nicht durch eine alte lokale Mission wiederbelebt werden. Beim Verwerfen eines Entwurfs wird zuerst der Cloud-Missionsslot geladen.


## 08.10.2026 – Gemeinsamer Missionsslot mit Serverrevision (Tracker v500)

Annehmen und bestätigtes Löschen veröffentlichen einen ausdrücklichen `missionChange` (`activate`/`clear`, erwartete Missionsrevision, Operation-ID). Der Worker vergibt atomar mit dem Profil-Commit `missionControl` im Head: Schema `ga.cloud-mission-control.v1`, Server-Epoch, unabhängige Missionsrevision, Missions-ID oder Löschstatus, Hash der Missionskomponente und Serverzeit. Profil-/Fortschrittsänderungen erhöhen diese Missionsrevision nicht. Ein Client ohne ausdrücklichen Missionswechsel darf den kontrollierten Slot auch mit `force` nicht durch eine andere Mission oder einen alten leeren Stand ersetzen.

Der Tracker prüft den bestehenden Cloud-Poll, verifiziert Kontrollvermerk und Seed und ersetzt den älteren Run über den vorhandenen Abbruch-/Sim-Bereinigungspfad. Nach Bereinigung liest er nochmals den Head; ein inzwischen ersetzter Auftrag wird nicht geladen. Der neue Seed wird als `planned` mit Tracker Authority übernommen, ohne `prepare_mission`, Boarding oder Voice. Löschung erfordert explizit `activeMission=null` und `activeMissionTrackerSeed=null`; Netzwerkfehler, HTTP 404, fehlender Kontrollvermerk und ungültige Seeds sind keine Löschung. Benötigte Sim-Bereinigung bleibt bei fehlender Verbindung ausstehend. Die angewandte Revision wird pro Pilot/Kanal erst nach erfolgreichem Authority-Checkpoint gespeichert, damit abgebrochene/beendete Aufträge nach Neustart nicht erneut laden. Legacy-Profile behalten den manuellen Ladeweg. Nicht unterstützte oder fehlende Tracker-Seeds werden abgewiesen, ohne den alten Run abzubrechen.

App-Entwürfe bleiben lokal isoliert. Beim Öffnen ersetzt der aktuelle Cloud-Slot eine angenommene alte App-Mission; während eines Entwurfs erscheint nur ein Hinweis. Vor destruktiver Annahme-/Löschbereinigung muss der Worker `capabilities.missionControl=true` liefern. Rollout: zuerst Worker, dann Web-App und Tracker-EXE v500. Kein neues SDK-Paket erforderlich. Kontrollmetadata verwendet denselben Head-Abruf; nur bei Missionswechseln werden zusätzliche frische Kontrolllesungen vor/nach Bereinigung benötigt.

Validierung dieses Kandidaten: 228 gezielte Node-Tests bestanden (Entwurf, App-Öffnung/Cloud, Worker-CAS/Idempotenz, Tracker-Übernahme, Runtime, Boarding und Voice-Abbruch), vier Sync-/Storage-/Replacement-Selbsttests bestanden. Gepackter ARM64-Missionsprozess: `MISSION_PACKAGED_PROCESS_SMOKE_OK`, Worker-Exit 0. Windows-EXE v496 ohne Bytecode gebaut (Intel-Hilfsprozess auf ARM-Mac nicht ausführbar), 173721163 Bytes, SHA-256 `faee340c3dae4487b556439e8e132e8b9f7670e9b65ac3634fe40b04912de1ab`. EXE/Worker/Web noch nicht veröffentlicht. MSFS/SimConnect-Feldtest bleibt offen. Der Legacy-Folgeanfragen-Einstieg bestätigt ebenfalls nur einen lokalen Entwurf und bricht vor dem Generieren keinen Tracker-Run ab.

### 2026-10-08: Audio checkbox display and central master setting

User reports invisible checks and ignored Audio aktiviert clicks. Menu is portaled outside mapTableOverlay, so the input skin scoped to that ancestor cannot reach it; Coherent native checks remain unreliable. EFB audio controls now use real button/mark elements with role=checkbox and aria-checked; hidden original inputs retain the existing handlers. Menu-specific host styling follows the portal. Rendering still deduplicates unchanged properties/attributes.

Central enabled setting is now labelled Multitool-Audio aktivieren, explained as warnings, mission/story/passenger voices and effects on the selected output, synchronized across connected devices. The separate voice toggle explicitly says Missions-/Story- und Passagierstimmen (Text bleibt sichtbar). Pending settings survive intervening polls; a revision conflict is retried once against the newest central revision, changing only requested fields. Failed saves restore authoritative state and show the error. Older revisions are ignored.

Two isolated browser devices verify visible marks in the portal, delayed ACK/old poll, concurrent volume update plus mute retry, bidirectional master/warning sync and rejected-save recovery. Node tests also cover web-relay client synchronization; playback/core tests remain unchanged. No screenshots, no new release/channel activation yet. Requires fresh tracker build and EFB asset revision before shipping.
Final candidate validation: 34 audio client/core/player/stability tests, 22 EFB
host tests and the two-device browser test pass. No Tracker build or release
performed for this audio candidate; Alpha remains v494.

## Audio-Kandidat: vorhandenen Voice-Schalter konsolidiert (08.10.2026)

Der unveröffentlichte zusätzliche `paxGenerationEnabled`-Schalter entfällt. Ein
Voice-Häkchen nutzt den bestehenden zentralen `paxEnabled`-Wert und synchronisiert
den lokalen `awm_pax_voice`-/Runtime-Zustand über den vorhandenen Setter, ohne alte
Nachrichten erneut abzuspielen. Beschriftung: Missions-/Story- und Passagierstimmen
generieren und abspielen. Aus verhindert neue TTS-Anfragen und Stimmenwiedergabe;
Texte bleiben sichtbar. Der Audio-Master bleibt der gemeinsame Mute-Schalter.
Neue lokale Einstellungen sind standardmäßig an; explizit gespeichertes Aus bleibt.

Tracker-Jobs übernehmen die bestehende Unterdrückung als `synthesizeAudio:false`,
inklusive Text-only-Persistenz und normalem Missionsabschluss. Vor neuen Provider-
Versuchen wird derselbe zentrale Voice-/Master-Zustand geprüft; bereits laufende
Anfragen dürfen enden. Keine zweite Generationseinstellung, kein separates
`generationSkipped`-Jobformat und keine neue Worker-Einstellung erforderlich.

Sichtbare EFB-Häkchen, Revision-/Fehlerbehandlung und der horizontal wie vertikal
zentrierte Lautstärke-Regler bleiben erhalten. Browserprüfung ohne Screenshots:
Voice bidirektional auf zwei Geräten, lokaler Runtime-Zustand, Rücknahme bei
Speicherfehlern, 18 Reglerpositionen bei 100/150/300 Prozent in physischem und
Toolbar-Host. Node-Prüfung umfasst Provider-Abbruch/Fallback, Text-only-Recovery,
Boarding, Farewell, Compliance, Audio-Player und Missionslebenszyklus.
Noch nicht veröffentlicht; Windows/MSFS-Feldtest bleibt offen.


## TTS-Standard und Start-Migration geprüft (08.10.2026)

TTS ist ohne gespeicherte Einstellung standardmäßig an: Tracker-Normalisierung,
Standalone-Initialisierung und HTML-Häkchen. Unvollständige zentrale Snapshots
behandeln fehlende Master-/Voice-Felder ebenfalls als an. Legacy-Übernahme nimmt
nur explizites `awm_pax_voice=0/1`; fehlende/ungültige Werte erzeugen keine Sperre.
Bewusst gespeichertes Aus bleibt erhalten. Hintergrundmigration darf einen
inzwischen neueren zentralen Benutzerwert weder aus einer wartenden Queue noch
durch einen Konflikt-Retry überschreiben. Normale Benutzeränderungen behalten
ihren bestehenden Revision-Retry.

178 Node-Tests bestanden: echte lokale Initialisierung, Legacy-Werte, neuere
Zentralwerte, Cloud-Restore, unabhängige Lautstärkeänderungen und Voice-Lifecycle.
Browserprüfung mit zwei Geräten und 18 Reglerpositionen bestanden. Weiterhin
unveröffentlichter Kandidat; kein Alpha-/Stable-Kanalwechsel.


## Alpha v496: Audio-UI und ein gemeinsamer Voice-Schalter (08.10.2026)

Release-Kandidat integriert den aktuellen Alpha-Stand v495 einschließlich
Diagnose-Hotfix und veröffentlichter Charter-Webänderungen. Neue EXE liefert
Audio-Häkchen mit sichtbarem Zustand, Synchronisierung/Revision-Retry und
Rücknahme bei Speicherfehlern sowie den in seinem Rahmen zentrierten Regler.
Ein vorhandener `paxEnabled`-Schalter steuert TTS-Generierung und Wiedergabe
geräteübergreifend. Standard an; ausdrücklich gespeichertes Aus bleibt.
Keine zweite Generationseinstellung. Legacy-Migration kann neuere zentrale
Benutzerwerte nicht überschreiben. Text-only-Jobs nutzen `synthesizeAudio:false`.
EFB-Assets 49601, Web-Cache v1971. Gemeinsames SDK-Paket 0.4.23 bleibt erhalten;
Stable-Kanal unverändert. Simulator-/VR-Audio-Abnahme folgt auf Alpha.

Rollout-Preflight v496: Windows-pkg-Bau erfolgreich; Audio-/Host-/Voice-,
Environment-Wiring- und Charter-Contract-Prüfungen bestanden. Interface-Selbsttest
und Browser mit zwei Geräten/18 Reglerpositionen bestanden. Die zusätzliche
Bush-Live-Plan-Prüfung benötigt nicht eingecheckte JSON-Fixtures, die im sauberen
Release-Checkout fehlen; dieser externe Nachweis bleibt unverändert offen.

Alpha v496 aktiviert nach unveränderlicher Veröffentlichung und öffentlichem
Download-/Hash-Nachweis: 173678207 Bytes, SHA-256
`ba3efbae902101fb95104a7cb750bf3381af3637ae4e7c0190b2c0a9c04d80fc`.
Release-Tag `v496`, Quellstand `ef9864e57dadfe1b28a5e31ef14c3f9f356683dd`.
183 automatisierte Tests, Interface und Browser erfolgreich. Alpha-Zeiger und
Web-Cache v1972 aktualisiert; Stable und SDK-Paket 0.4.23 erhalten.
Windows/MSFS-/VR-Feldabnahme bleibt offen.


## Offener Feldfehler nach Alpha v496: Profilinhalt und Kompass (08.10.2026)

Nutzer bestätigt aktuelle Audio-Oberfläche, meldet weiterhin überlaufenden
Profilinhalt beim Skalieren und wandernde Kompass-Kursanzeige unter das Profil.
Der Profilinhalt-Fix aus 57cb2725e/v494 ist nachweislich in v496 enthalten,
inklusive generierter EFB-Profil-Datei. Fehlende Auslieferung ist damit nicht
die Erklärung. Die bisherige Simulatorabnahme bleibt offen.

Browser-Regression erweitert um die tatsächliche SVG-Kursanzeige relativ zur
unteren Kartenkante. 123 Fälle bestehen regulär sowie kombiniert ohne
ResizeObserver/mit künstlich alten Profil-Clientmaßen. Das reproduziert den
Feldfehler noch nicht; Chrome-Ergebnis bestätigt keine Coherent-Abnahme.
Host und konkreter Skalierungswert beim Nutzer sind angefragt. Keine weitere
Produktänderung oder Veröffentlichung aufgrund einer unbestätigten Ursache.


## Alpha-Diagnose v497: Skalierungsfehler im Simulator eingrenzen (08.10.2026)

Vor Benutzer-Skalierung und 350 ms nach Layoutänderung/Start schreibt der
bestehende EFB-Clientlog-Kanal begrenzte `layout-geometry`-/`layout-element`-
Messungen ins Tracker-Debuglog. Body, Kartenrahmen, Profilrahmen, Scrollbereich,
Wrapper, beide Canvas, Kompass und Kurs-SVG liefern Rechtecke, CSS-/Clientmaße,
Transformation und Canvas-Pixelgröße. Letzter tatsächlicher Profil-Paint meldet
logische Maße, Backing-Pixelgröße und wirksamen Faktor. Unsupported SVG getBBox
bleibt separat vermerkt; Positionsdaten bleiben erhalten.

Nur ereignisgebundene Messungen; kein neuer regelmäßiger Refresh/Detektor und
keine UI-Geometrieänderung. Nachlauf wird bei schnellen Änderungen zusammen-
gefasst und beim Entladen gestoppt. Bestehendes 800-Zeichen-Detail-Limit erhalten.
Feldtest: EFB/Toolbar frisch öffnen, UI-Größe 100→150→200→100 Prozent,
Tracker-Debuglog sichern. In VR sind Benutzerwert und Hostbasis getrennt im Log.
Chrome-Skalierungsmatrix und Diagnose-Tests bestanden; Coherent-Ursache bleibt
bis zum Feldlog unbestätigt. Keine Behauptung eines neuen Geometrie-Fixes.

Diagnose-Rollout verwendet v498: v497 bleibt unveränderlicher, nicht
aktivierter Zwischenstand. Gruppierte Elementmessungen und ein gemeinsamer
Vorher-/Nachher-Snapshot für schnelle Klickfolgen reduzieren Requests unter
dem vorhandenen Clientlog-Limit von 120/Minute. Details bleiben unter 800
Zeichen. Nutzer testet zunächst nur einen geöffneten Host.

Alpha v498 aktiviert nach öffentlicher Download-/SHA-Prüfung: 173682161 Bytes,
SHA-256 `0e80c02b20f91507c4e537c8b5756f1be10fc66a8ef2b1e3b81a2e194bc9d61c`.
Quelltag v498 / cbf90098840793d1de6196e4d423ea57084b03e6; Assets 49801,
Web-Cache v1975. Initiale 192 Tests und 123 Browserfälle erfolgreich; finale
Bündelung mit 32 gezielten Tests und 123 Browserfällen geprüft. Paket 0.4.23
und Stable bleiben unverändert. Die Feldursache ist bis zum Nutzerlog offen.


## Alpha v500: Gemeinsamer Missionsslot und themengerechte Entwurfsbuttons
Aktuellen Alpha-v499-Stand einschließlich Audio-, Scaling- und Umgebungsdiagnose integriert. Annehmen/Nicht annehmen folgen Modern, Retro, Nav/Com, Ops1940 und Win95; mobile Buttons stehen untereinander, beide mindestens 44 CSS-Pixel hoch. Browservergleich bei 360/440/1100 Pixeln bestanden. 229 Missions-/Cloud-/Authority-/Voice-Tests, vollständige Worker-Suite, Interface- und Sync-Selbsttests bestanden. EFB-Assetrevision 50001, Web-Cache v1978. Worker zuerst deployed: Version 8abff805-dce7-4f89-97ac-de6a96acca08. Neue Windows-EXE v500 ohne Bytecode gebaut. Das bestehende SDK-Paket bleibt erhalten; Stable wird nicht promoviert. MSFS-Feldtest der neuen Übernahme/Löschung bleibt offen.

Alpha v500 nach unveränderlicher Veröffentlichung und öffentlicher Downloadprüfung aktiviert: 173744526 Bytes, SHA-256 `b11dd12c43573a670c65ac63ca53033b40f0e6c4efeb69848d49d510c4d68b6b`. Release-Quellstand `f7630e1a48e547942a22a77c0baaab70ac8dadfc`. Worker-Version `8abff805-dce7-4f89-97ac-de6a96acca08`. Kanalzeiger v500, Web-Cache v1979. Stable und SDK 0.4.23 unverändert.


## UI-Skalierung und Menue-Repaint weiterhin offen (08.10.2026)

Feldtest nach erneutem EFB-Oeffnen bestaetigt weiterhin leere Anzeige-Menueoptionen
(bis Klick/Scrollen) und falsch skalierten Hoehenband-Inhalt. Gemeint ist A-/A+
im Anzeige-Menue, nicht der horizontale Profilzoom. Korrekte DOM-Rechtecke sind
kein Nachweis einer korrekten Coherent-Darstellung. Windows-Inspector erreichbar;
physisches EFB hielt zuvor Revision 49001, wurde auf aktuelle Quellen neu geladen;
Fehler tritt laut Nutzer dennoch wieder auf. Kein neuer Hauptfehler-Fix freigegeben.

Separater lokaler Kandidat: Standalone-Mobile-Regel fuer Viewports <=767 darf im
EFB Zoom- und Y-Achsencontrols nicht entfernen. GAEfbUiScale verhindert diese
Ausblendung; bestehende begrenzte, scrollbare EFB-Controlrow bleibt zustaendig.
Babelasset synchronisiert. Browser-DOM-Test ohne Screenshots: physisch/popout/toolbar
bei 665x756 und UI90/100/150 Prozent, originale Zoomfunktion und Controls vorhanden.
Kandidat noch nicht veroeffentlicht. Hauptfehler werden separat im Simulator untersucht.


### Anzeige-Menue: sichtbarer Positionsversuch bestaetigt (08.10.2026)

Nutzer bestaetigt im laufenden 2D-EFB, dass Anzeige-/Terrain-Untermenue mit
position:absolute statt fixed sichtbar bleibt. Das portierte Scrollmenue sitzt
unter dem skalierten BODY; Coherent verlor zuvor gezeichnete Optionszeilen bis
zum Klick/Scrollen. Dauerhafter Kandidat setzt nur mapHintsMenu bei GAEfbUiScale
auf absolute!important; andere Menues und Standalone bleiben unveraendert.
Babelasset synchronisiert. Ohne Screenshots: Browser-DOM-/Hit-Test aller drei
EFB-Oberflaechen bei UI90/100/150 Prozent bestanden, inkl. Scrollen zu Telemetrie
und erhaltenen Profil-Zoom-/Y-Achsencontrols. Noch kein Release.
Hoehenband-Inhalt/Kompass separat offen; geplante reversible Canvas-Probe
entfernt nur den effektiven UI-Faktor aus der Canvas-Backingstore-Aufloesung.


## Alpha v501: bestaetigte Coherent-Fixes, UI50–300 Prozent (08.10.2026)

Menueposition und natives Canvas-DPR aus dem Windows-Handoff integriert.
Beide Aenderungen im 2D-Popout vom Nutzer sichtbar bestaetigt; andere Hosts/VR
bleiben Feldtest. Nur grosses Profil renderMapProfileFrames angepasst, keine
pauschale Canvas-Aenderung. Profilzoom/Y-Achsencontrols im EFB erhalten.
UI-Untergrenze50% in Host, Skalierungsmodul und Tracker-Persistenz gemeinsam;
Default/Reset100%, separate2D/VR-Praeferenzen und VR-Hostbasis unveraendert.
Hoehenbudget bei200% bleibt auf Nutzerwunsch offene Realbetriebsabnahme;
keine Behauptung einer behobenen Mindesthoehe. Tracker-EXE fuer Alpha neu bauen.

Audio-Ergaenzung vor Release: Erklaertexte als title-Tooltips an Master-/
Stimmenlabels und EFB-Checkboxbuttons, globale Stumm-/TTS-Bedeutung erhalten.
Sichtbares Stimmenlabel gekuerzt; Master-Hilfetext nur fuer aria-describedby
versteckt erhalten. Keine Aenderung an Audioflags, TTS-Defaults oder Synchronisierung.

Alpha v501:70 gezielte Node-Tests,171 Profil-Browserfaelle,15 Menue-/
Profilknopfkonstellationen,Audio-Sync mit2 Clients inkl.Tooltips und18
Lautstaerkegeometrien bestanden. Windows-EXE veroeffentlicht und oeffentlicher
Download byte-/SHA-gleich:173709980 Bytes,
d36fb872616c553c5411afaaf022db383ba13b85a873d651eed57e76f4468eab.
Quelltag v501/cf361ee39227c4914283c44dab26dbb30c157d95,UI-Assets50101,
Aktivierung mit SW1981. SDK0.4.23 unveraendert.200%-Hoehenbudget/VR bleiben
vereinbarte Feldabnahme; beide Paint-Fixes im 2D-Popout sichtbar bestaetigt.


## Alpha v502 – Cloud-Kontrollinitialisierung korrigiert (08.10.2026)
Feldlogs zeigen v501-Starts um 10:11:21Z und 10:16:23Z: alter Run geladen, Missionsworker bereit, danach fehlen Cloud-Poll/Relay-/SimConnect-Start. Der neue Initialisierungsblock referenzierte die nicht deklarierte Konstante TRACKER_CHANNEL statt TRACKER_RUNTIME_CHANNEL. Zwei Tests führen diesen produktiven Block für Alpha/Stable aus und reproduzieren vor dem Fix ReferenceError; nach dem Fix initialisieren beide. READY-Diagnose dokumentiert das Passieren dieses Schritts. Keine Änderung an Missionstypen, Klassifikation, Cloud-Daten oder Seeds; alte Missionsdateien bleiben erhalten. Clock-Identitätsfehler im vorherigen v499-Lauf sind ein separater, weiterhin offener Feldbefund.

Hotfix-Validierung: 93 gezielte Startup-/Cloud-/Runtime-/Authority-/Voice-Tests und Interface-Selbsttest bestanden. Neue Windows-EXE v502 gebaut; Web-Cache v1982. Der Fix verändert nur Kanalreferenz und Startup-Diagnose. Keine Worker-/SDK-Aktualisierung erforderlich.

Alpha-Hotfix v502 veröffentlicht und öffentlicher Download hashgleich geprüft: 173745916 Bytes, SHA-256 `7d0c36ecc30c3d9ab5a19a4dfb79c4505733802996a93b67386bf4f691e607eb`, Quellstand `80242f8c0`. Alpha-Zeiger auf v502 aktiviert, Cache v1983. Stable und SDK bleiben unverändert.


## Bush-Recon-Zeitvertrag, Alpha v504

Neue Bush-Recon-Missionen mit bush-recon-plan.v1 zaehlen im gemeinsamen POI-Task-Core exakt die vertraglichen Beobachtungssekunden in der Zone und im Hoehenband. Die bisherigen Easy-/Naehe-Boni gelten fuer alte Missionen weiter. Tracker und Browser uebergeben denselben Bush-Vertrag. EFB-/Toolbar-Protokoll und SDK-Package unveraendert; Runtime-EXE neu gebaut.

Recon-Briefing (09.10.2026, Alpha v506): additive bushReconInfo.flightBriefing-Daten, keine Protokoll- oder SDK-Paketänderung. Web-Zieleinschätzung und bestehende Restore-Pfade; gemeinsame Bush-Core-Datei im Tracker neu gebündelt.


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

## Stable-Veröffentlichung 09.10.2026: Tracker v507 / Desktop 1.6.13

Release-Basis Origin 65394ba0e (v506); gezielte Stable-Änderungen und Tags auf
9ac1febe6915602a1eb9f776983e589423456e95. Runtime v507: 173702295 Bytes,
SHA-256 cf4e167a2518f18215b965ddee9d07eaed76d4a9ad274a7351188a09187eba4f.
Desktop 1.6.13: 100241700 Bytes, SHA-256
fe218c2ba96025ca86cdfdd7b374143fb950dfa36b683c2633519a6fabbb65fa.
GitHub-Upload und öffentliche Downloads werden vor Kanalaktivierung verifiziert.

54 Desktop-, 55 Authority-Gate- und 80 Runtime-/HTTP-/Prozess-Tests bestanden;
Interface-Regressions-, Authority-Handoff- und gepackter Missionsprozess-Smoke
bestanden (Worker-Exit 0). Gepackte Updater-Abhängigkeiten vollständig geprüft.
Stable und Alpha verwenden dieselbe unveränderliche v507-EXE; Stable-EFB nutzt
das bestehende unveränderte, per Download/Hash geprüfte Alpha-Paket 0.4.23.
Web-Cache v1992; App-Installerlink zeigt auf Desktop 1.6.13.

Desktop-Autoupdater bleibt unverändert auf 1.6.2, bis der in
github-push-workflow.md geforderte Windows-Installations-/Start-/Update-Test
bestätigt ist. 1.6.13 ist als manueller Installer verfügbar. Ältere Desktops
können v507 mit normaler Tracker-Missionslogik starten; für den neuen wirksamen
Debug-Schalter muss Desktop 1.6.13 installiert sein. Kein neuer Windows-/MSFS-
Feldtest auf diesem macOS-Rechner behauptet. Beta wird nicht verändert; die
Stable-Promotion erfolgt auf ausdrücklichen Wunsch direkt aus Origin.

## Desktop-Updatekanal auf Nutzerwunsch aktiviert, 09.10.2026

Der Nutzer verlangt auch die Bereitstellung über den automatischen Downloader
und bestätigt den bestehenden Zustimmungsablauf ausdrücklich: initial wird das
Update angeboten; erst die Auswahl „Automatisch“ speichert die Zustimmung für
künftige automatische Downloads/Installationen. „Einmal“ und „Später“ bleiben
vorhanden. Die bisherigen `ask`-Defaults und gespeicherten Einstellungen bleiben
unverändert. Desktop-Updates werden nach dem geprüften Download beim regulären
Beenden oder über den vorhandenen Neustart-Button installiert. Runtime-Updates
werden vor dem Engine-Start anhand von Größe und SHA-256 geprüft und aktiviert.

`channel/desktop/latest.yml` zeigt nun auf den bereits unveränderlich
veröffentlichten und öffentlich heruntergeladenen Installer 1.6.13. Installer,
Blockmap und Release-Metadaten wurden per Größe/SHA-256 geprüft; der Kanal
übernimmt die vom Builder erzeugte SHA-512 und exakte Installergröße.
54 Desktop-Tests einschließlich initialer Zustimmung und automatischem Download
bestehen. Die vom Nutzer beauftragte Kanalaktivierung ersetzt die zuvor
zurückgestellte Auslieferung; ein zusätzlicher realer Windows-Installations-,
Start- und Update-Feldtest bleibt offen und wird nicht als bestanden behauptet.


## Folgeauftrags-Rollout auf Origin, Alpha und Stable, 09.10.2026

Der aktuelle Origin-/Stable-Stand enthaelt bereits den seit v418 integrierten
autonomen Folgeauftrags-Pfad; die verifizierten Alpha-/Stable-Kanaele bleiben
auf Tracker v508. Der Tracker erzeugt Angebote mit den vorhandenen App-Domain-
Funktionen und persistiert Abschluss plus pilotgebundenen Postausgang atomar.
Cloud-Sync V2 synchronisiert ohne geoeffnete App und behaelt Angebote bei
Netzfehlern, CAS-Konflikten und fehlgeschlagenem lokalen ACK. Voraussetzung
bleibt ein nach V2 migriertes Profil; der Tracker muss fuer den Versand laufen.

Erneut geprueft: vier Folgeauftrags-Tests, 111 Authority-/Handoff-/Runtime-Tests
und die komplette Worker-Suite, einschliesslich Cloud-Outbox-Konflikt/Retry.
Der produktive V2-Endpunkt ist vorhanden und verlangt Pilot-ID/PIN.
Kein neuer EXE-Build oder zweiter Cloud-Folgeauftrags-Endpunkt erforderlich.
Web-Cache v1998 aktiviert den aktuellen Stand erneut. Stable bleibt unter
https://inherjer.github.io/VFR-Multitool/ erreichbar. Die separate Produktseite
www.vfr-multitool.de ist kein App-Hosting-Ziel. Der veraltete CNAME-Standard
des Deploy-Tools wurde beim Rollout erkannt und die temporaere Zuordnung
wieder entfernt; beide App-Repositories liefern denselben finalen Stand aus.
Narrative Verbesserungen und neue Generierungslogik bleiben Folgearbeit.
Ein neuer realer Windows-/MSFS-Flug wird nicht als getestet behauptet.


## Infrastruktur-Erzählübergabe, 09.10.2026 (lokal, nicht veröffentlicht)

Der Hauptinspektions-Writer speichert eine strukturierte Erinnerung im bestehenden
`followUpNarrative`-Vertrag. Der bestätigte Tracker-Abschluss und dessen vorhandene
Cloud-Outbox transportieren sie ohne offene App; keine Tracker-Ausführungs-,
Worker- oder SDK-Änderung. Der vorhandene Nachkontroll-Writer bekommt Erinnerung
und Befund getrennt. Nachkontrollen der Erstinspektion behalten dieselbe
Fachperson; Aufgabe und technische Rolle bleiben beim vorhandenen Rezept.
Weitere Details und offene Live-Qualitätsprüfung in der Infrastruktur-Briefing-
Migration. Dieser Arbeitsstand wird mit diesem Schritt nicht veröffentlicht.


## Alpha-Freigabe 10.10.2026

Die in diesem Chat umgesetzten Writer-Übergaben, dynamischen Zwischenideen,
PAX-Kontinuitätsregeln und Folgeangebots-UI-Korrekturen werden auf Origin/Alpha
mit Tracker v509 veröffentlicht. Stable bleibt auf v508 unverändert.
101 relevante Node-Tests bestanden; die vierteilige Live-Kette wurde mit
simulierten Abschlüssen geprüft. Keine neue MSFS-/Mehrgeräte-Abnahme behauptet.


## Bush-Erzählübergabe 10.10.2026 (lokal)
Neue optionale Writer-Erinnerung reist mit dem bestehenden Missionspaket und
den bestätigten Tracker-Folgeangeboten. Keine Runtime-, EFB-Protokoll- oder
Authority-Änderung. Vor Veröffentlichung Tracker wegen eingebundener Core-
Module neu bauen. Details: Bush Narrative Voices.md.

## Bush-Folgen Alpha v510, 10.10.2026

Die Bush-Übergaben werden auf Nutzerwunsch auf Origin/Alpha veröffentlicht.
264 relevante Tests und der gepackte Missionsprozess bestanden; finale Live-
Technikerkette vollständig und terminal. Tracker v510 bündelt die neuen Core-
Dateien, Web-Cache v2001. Keine EFB-Protokoll- oder Worker-Deploy-Änderung.
Stable bleibt v508. Details: Tracker-v510-Release.md.

## Persönlicher Aufenthalt bei älteren Charter-Abholungen (10.10.2026, lokal)

Optionale Hauptwriter-Erinnerung und persönliche Folgebegrüßung reisen im
bestehenden Missions-/Folgepaket. Die App hält weiterhin die gesperrte
Gastidentität und das technische Pickup-Rezept. 103 Regressionstests und
gezielte Produktions-KI-Probe bestanden; Flugabschluss und Zeit lokal simuliert.
Kein EFB-Protokoll- oder Worker-Endpoint-Ausbau. Vor Veröffentlichung neuen
Tracker mit dem zusätzlichen Core-Modul bauen. Details: Mission Charter Ideas V1.md.

Adventure-Hopper, 10.10.2026 (lokal): Neue Aufenthalte 7–30 Tage, Dauer schon
vor Hauptplanner/-writer gewählt und über bestehenden Tracker-/Cloud-Folgepfad
weitergereicht; alte geplante Termine erhalten. Adventure-Abholungen planen vier
feste persönliche Voice-Kapitel mit Zeitkontext. Bestehende Leg-/Boarding-/
Voice-Sperren gelten weiter, keine Authority-Änderung. Details und Testgrenzen
in Bush Narrative Voices.md. Noch kein Rollout oder In-Sim-/Audio-Test.

Origin-/Alpha-Release v511, 10.10.2026: Persönliche Legacy-Charter-Abholungen
und Adventure-Aufenthalte 7–30 Tage mit vier festen Rückflugkapiteln vom Nutzer
freigegeben. 133 Regressionstests bestanden; fehlende historische Live-Fixture
gezielt ausgenommen. Gepackter Host-Missionsprozess startet/endet erfolgreich
(MISSION_PACKAGED_PROCESS_SMOKE_OK). Windows-x64-EXE frisch im dokumentierten
no-bytecode/public-Cross-Build erzeugt, v511 und die exakten drei aktualisierten
Follow-up-/Erzählmodule eingebettet geprüft. 173608554 Bytes, SHA-256
4f252e32b5b88bf56b82f7b7a738c559217c89cb44e4377bf03aa55e3ddd0941.
Stable v508 bleibt unverändert; echte MSFS-/Audio-Abnahme bleibt offen.

Tracker v511 auf GitHub unter unveränderlichem Tag veröffentlicht. Upload und
öffentlicher Download stimmen in Größe und SHA-256 exakt mit dem geprüften Build
überein. Alpha-Kanal auf dieses Artefakt aktiviert, SW v2004. Stable-Kanaldateien
und Stable-Remote werden nicht geändert. Simulator-/Audio-Abnahme folgt im
Alpha-Feldtest.

Origin/Alpha v512, 10.10.2026: Nutzerfreigabe für natürlichere Aufenthaltsangaben
und selbstverständlich gebuchte Transportflüge. 79 Regressionstests bestanden.
Frischer Windows-x64-Cross-Build (no-bytecode/public), v512 und die exakten
Tracker-Abhängigkeiten charter-continuation/legacy-charter-narrative geprüft.
Die Ideen-/Hauptwriter werden in der Web-App ausgeliefert. Unveränderliches
GitHub-Release v512 veröffentlicht; Upload und öffentlicher Download stimmen
exakt mit dem Build überein: 173609370 Bytes, SHA-256 854d5b0d5faffb6b8205d495026caf2f2ba731b87f0236653356b9d6d6c262d0.
Alpha auf dieses Artefakt aktiviert, Web-Cache v2006. Stable bleibt v508.
Keine neue Live-/Simulator-/Audio-Abnahme der Prompt-Präzisierung.

### 2026-10-11: Alpha-Hotfix v515 – verlorenen Bordbestand vor Abflug ersetzen

App und EFB bieten fuer verlorenes Bordbuch, Chocks, Verbandzeug und Feuerloescher vor Missionsbeginn die Aktion „Ersatz einladen“. Die gemeinsame Manifest-Transition prueft Boden/Stillstand, noch nicht gestarteten Lauf und Kontrolldaten. Missionsfracht bleibt von Ersatz ausgeschlossen. Ersatz wird atomar gespeichert; Ablaufartikel erhalten neue Seriennummer und Gueltigkeit, das neue Bordbuch beginnt ohne alte Flugdaten. Eine vorhandene Frachtlisten-Unterschrift wird geloescht, bestaetigtes Boarding bleibt erhalten. Ausgeladene Gegenstaende koennen mit aktueller Vorflugposition innerhalb von 200 m wieder eingeladen werden; zu grosse oder unbekannte Entfernungen erhalten eine konkrete Meldung. Die aktuelle Alpha-Runtime besitzt bereits die Vorflug-Positionsbeobachtung; sie bleibt erhalten und ist durch den neuen Regressionstest abgedeckt.

Der separate EFB-Bodenservice ausserhalb einer Mission bleibt eine Folgeaufgabe. Der Hotfix nutzt bestehende Missionsaktionen und benoetigt kein neues Community-Package.

Validierung: 72 gezielte Manifest-/UI-/Tracker-/App-Tests bestanden, einschliesslich Ersatz nach abgeschlossenem Boarding, erneuter Unterschrift, Neustart-Persistenz und 200-m-Grenze. 153 relevante Manifest-/UI-/Tracker-/App-/EFB-Tests sowie drei Persistenz-/Legacy-/Schnittstellen-Selbsttests bestanden. Der breitere Lauf umfasst 172 Tests; nach Aktualisierung der Asset-Revisions-Erwartung bleibt ein bereits auf dem unveraenderten v514-Stand reproduzierbarer Testfehler (veraltete Erwartung `VFR_MULTITOOL_APT_EXECUTION` in `mission-execution-core.test.js`). Windows-x64-EXE mit pkg 6.18.1 gebaut (`--no-bytecode --public --public-packages *`, da der x64-Bytecode-Compiler auf diesem ARM-Mac nicht startet). PE-Format und eingebettete Hotfix-Quellen geprueft. Kein Live-MSFS-Test durchgefuehrt.

Alpha-Hotfix v515 veroeffentlicht: Quellstand `49d8da8cc`, oeffentlicher EXE-Download bytegleich geprueft (173626376 Bytes, SHA-256 `907fb532b64cd8f00e946fc06b3b1cf29fc0ce7bf5f051606a10422845b591ad`). Alpha-Zeiger auf v515 aktiviert, Web-Cache v2012, EFB-Asset-Revision 51501. Tester: Alpha-Runtime aktualisieren/neustarten, App/EFB neu laden, vor Start „Ersatz einladen“ und Frachtliste erneut unterschreiben.

### 2026-10-11: Crewboard-Speicherung im Tracker, Kandidat v516

Nutzer beauftragt unabhaengige Speicherung, ausdruecklich ohne manuellen Kontrollschalter. Wahrscheinlichkeit unveraendert 0 %. Neue `tracker-compliance-sanctions.js` speichert Sanktionen pilotgebunden atomar in `compliance-sanctions-v1.json`, bevor der Missionseffekt bestaetigt wird. ACK bedeutet dauerhafte lokale Vormerkung; Cloud-Upload ueber bestehenden Sync-v2-Client laeuft alle fuenf Sekunden unabhaengig von Web/EFB und dem jeweiligen Mission-Run. Konflikt -> neu lesen/zusammenfuehren; Offline -> begrenztes Backoff; Neustart -> persistente Warteschlange. Deduplizierung nach Pilot und Flug, feste originale Frist, Position vorhandener Crewboard-Zettel erhalten; fremde Profilfelder/Accounts werden nicht ueberschrieben. Nicht migrierte Profile bleiben vorgemerkt. Keine neue Worker-Schnittstelle oder Datenbankmigration.

Produktiver Worker -> Parent-Callback -> Outbox ist verdrahtet; Simulatorverbindung wird fuer den Callback nicht vorausgesetzt. Runtime ohne Writer bestaetigt Sanktionen nicht mehr faelschlich. Eine lokal nicht gespeicherte Sanktion bleibt als offener Effekt bestehen und verhindert finale Run-Freigabe. Tests erfassen echten Kindprozess ohne App/Simulator, Offline/Neustart, verlorene Upload-Antwort, 409 mit paralleler Pinnwandbearbeitung, Speicherausfall, Accountwechsel, abgelaufene Eintraege und gleichzeitige Vormerkungen.

Neue Flug-/Kontrollsequenztests: Flug -> Landung -> Kontrollankunft -> Farewell -> Ausladen -> Evidence. Geladene bzw. wieder eingeladene verlangte Artikel blockieren; Sammelausladen ist atomar bei ungueltigem Item; doppelte Aktionen erzeugen keine Revision/Effekte; Manifest und Kontrollphase ueberleben Neustart.

Nutzerfreigabe fuer beide uebergreifenden Boden-Korrekturen erteilt. Aktuelle Telemetrie entzieht die Bodenfreigabe bei Rollen (> 2 kt), unbekannter Geschwindigkeit, Pause oder Menue, ohne Missionsphase zu wechseln. Bodenaktionen und Evidence pruefen zusaetzlich die Frische (5 s); nach Neustart/Disconnect wird neue Telemetrie verlangt. Eine gesetzte Parkbremse ueberstimmt keine gemessene Bewegung. Bewusstes Abwerfen normaler Fracht im Flug bleibt erhalten. Kontrollgegenstaende sind in bestehenden Endphasen auch ohne Zielfracht ausladbar.

Zusaetzlicher beauftragter Fix: Ausgeladener Bordbestand wird im Tracker beim Abheben als verloren gespeichert. Vor Missionsbeginn wird ein Artikel aus einem anderen Manifest bei bekannter Entfernung > 200 m ebenfalls verloren; <= 200 m bleibt wiederladbar. Unbekannte Position und Pause/Menue loesen keinen distanzbasierten Verlust aus. Neue Ausladeaktionen speichern den Manifest-Schluessel auch im Flugzeugbestand/Cloudprofil; damit bleiben Gegenstaende derselben Mission beim Rollen ueber 200 m ausgeladen und muessen zur Wiederladung erreicht werden. Alte Inventardaten ohne Herkunftsschluessel werden vor Abflug als Altbestand behandelt, um bereits blockierte Testerbestaende zu reparieren. Alle vier IDs (Bordbuch, Chocks, Verbandzeug, Feuerloescher) nutzen denselben Core; Missionsfracht ist ausgeschlossen. Die App persistiert das autoritative Tracker-Manifest in den Flugzeugbestand, ohne es selbst zu veraendern. Dadurch koennen alte Bordbestandsdaten beim Missionswechsel nicht wieder auftauchen.

Validierung vor Release: 158 Core-/Manifest-/UI-/Voice-/Adapter-/Runtime-/Outbox-/EFB-/Bush-Tests und 12 echte Kindprozess-/HTTP-Tests bestanden; App-Bordbestand-/Persistenz-/Manifest-Differential-/Compliance-/Schnittstellen-Selbsttests bestanden. Gepackter ARM64-Host-Missionsprozess startet und endet erfolgreich (MISSION_PACKAGED_PROCESS_SMOKE_OK, Worker-Exit 0). Windows-x64 v516 frisch im dokumentierten no-bytecode/public-Cross-Build erzeugt; PE-Format und eingebettete Quellen geprueft. Keine neue Community-Package-Version erforderlich. Kein Live-MSFS- oder produktiver Crewboard-Schreibtest ausgefuehrt; Simulatorabnahme folgt im Alpha-Feldtest. Wahrscheinlichkeit bleibt 0 %, kein neuer manueller Schalter.

Alpha-Hotfix v516 veroeffentlicht: Quellstand `6c4f61da507b300cb940ba6729ccfb76e37a3271`, unveraenderliches Release https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v516 . Upload und oeffentlicher EXE-Download bytegleich geprueft: 173640586 Bytes, SHA-256 `3f9f636c4500f19fcf7d388ef37b95606d1d668ece1831d75abfbf6f19cef791`. Oeffentliche App-Core-Datei entspricht dem Release. Alpha-Zeiger auf v516, Web-Cache v2014 und EFB-Asset-Revision 51601. Stable bleibt unveraendert. Tester: Alpha-Tracker aktualisieren/neustarten, App/EFB neu laden, aktuelle Bodenposition abwarten, verlorene Bordartikel per „Ersatz einladen“ laden und Frachtliste neu unterschreiben.


### EFB-Debrief und gemeinsames Schließen (12.10.2026, lokal)

Der abgeschlossene Tracker-Lauf wird im EFB/Toolbar-Panel mit dem aus der App
extrahierten `flight-debrief.js` angezeigt. Die kompakte Authority-Projektion
enthält Run-ID, terminale Revision, gespeicherte Flugwerte und Abschlussstatus.
Die Schließen-Aktion `close_debrief` benötigt eine authentifizierte Cockpit-Sitzung
sowie exakt die Mission, Run-ID und Revision des terminalen Tracker-Laufs.
Sie speichert nur `debriefClosedAt`; Execution-State, Flightlog, Effekte und
Payload-Recovery bleiben erhalten. Ein aktiver neuer Lauf sperrt die Aktion.
Schreibfehler behalten das offene Debrief. Derselbe bestätigte Abschluss wird
in allen EFB-Ansichten und der verbundenen App übernommen; eine später
verbundene App übernimmt den Marker und räumt nur ihren passenden lokalen
Auftrag auf. Ohne App-Verbindung bleibt deren lokaler/Cloudstand bis zur
Wiederverbindung bestehen. Standalone und ältere Tracker behalten den
bestehenden App-Abschluss. Die Schaltfläche bleibt unten im Debrief erreichbar;
PDF wird nur in der App angeboten, wo der vorhandene Export geladen ist.

Assetrevision 52001 enthält das für Coherent kompilierte gemeinsame Modul.
Tests: `ga-tracker-client/tracker-debrief.test.js`, bestehende Cockpit-/Runtime-
und EFB-Tests, `tools/tracker-interface-regression-selftest.mjs` und lokaler
Electron-Nachweis `tools/efb-debrief-ui-selftest.cjs` (900×640, 440×894, 894×440).
Noch kein Release oder realer MSFS-Feldnachweis. Das frühere Debrief-Backlog
ist damit für Anzeige und synchrones Schließen lokal umgesetzt; Flightlog-
Explorer und terminales Wiederöffnen nach bestätigtem Schließen bleiben offen.


### Alpha-Rollout v520: EFB-Debrief (12.10.2026)

v520 ist als unveränderlicher Tracker-Release veröffentlicht und erneut von
GitHub heruntergeladen: 173321881 Bytes, SHA-256
`936fed9fc471d74ef54e6782f21589bc6d79e9d8fa7a5d4fccf49f5dd97e22aa`.
Alpha zeigt auf v520, EFB-Hostassets auf 52001 und Web-Cache auf v2022.
Die Übertragung erfolgte gezielt auf dem aktuellen v519-Alpha-Stand in einem
sauberen Release-Worktree; unabhängige lokale Änderungen wurden nicht übernommen.
Der aktuelle Mission-Worker veröffentlicht den Debrief-Marker; sein ACK wartet
auch bei periodischen Checkpoints auf die bestätigte Speicherung.
154 Release-Tests, Interface-/Electron-UI-Test und gepackter Worker-Start
mit Exit 0 sind grün. Das EFB-Community-Paket und Stable bleiben unverändert.
Windows-/MSFS-Feldnachweis bleibt offen.


### Alpha-Web v2023: Missionswechsel ohne Reload (12.10.2026)

Direkte Cockpit-Snapshots laufen durch denselben Authority-Handler wie Relay-
Projektionen. Ein bestaetigtes `activeRun: null` entfernt alte Status-/Control-
Fallbacks und aktualisiert die Aktions-UI. Verspaetete aktive Projektionen eines
bereits bestaetigt abgeschlossenen oder abgebrochenen Run werden verworfen;
ein neuer Run derselben Mission und echte fremde aktive Runs bleiben erlaubt.
Die Abschlussmarkierung der alten Mission darf Late-Bind und Wiederverbindung
nur fuer diese Mission unterdruecken, nicht fuer den naechsten Auftrag.

Auch bewusstes Ersetzen einer noch laufenden Mission ist abgesichert: Der
aktuelle Alpha-Entwurf bleibt bis zur Annahme lokal. Bei Annahme wartet die
bestehende Ersetzungs-Transaktion auf den bestaetigten Tracker-Abbruch und
Cleanup. Fehler behalten den alten Run und verhindern Cloud-Publish/Install
der neuen Mission. Historisches Debrief und Payload-Recovery werden nicht
pauschal geloescht. Der Fix benoetigt keine Tracker-Aenderung; Alpha v520
bleibt kompatibel. Web-Cache wird von v2022 auf v2023 angehoben.

Nachweise: 10 deterministische Wechseltests mit echtem Authority-/Runtime-/
Cockpit-Core, 5 Web-Regressionsfaelle, 92 bestehende Runtime-/Cockpit-/Debrief-/
Entwurfs-Tests sowie Start-/Resume- und Interface-Selftests. Vier der fuenf
neuen Web-Regressionsfaelle scheitern am unveraenderten v2022-Stand und
bestehen mit dem Fix. Die Start-/Resume-Fixture ergaenzt die bereits vorhandenen
Restore-Guard-Abhaengigkeiten. Simulator-, Voice- und Netzwerk-IO sind
simuliert; keine Aussage ueber die physische Entfernung aller MSFS-Objekte.
Kein neuer Tracker-Build, kein Worker- oder Community-Package-Deployment;
Stable/Beta werden durch diesen Alpha-Web-Rollout nicht promotet.

Alpha v521 veröffentlicht und aktiviert: öffentlicher Download bytegleich mit dem Build (173804850 Bytes, SHA-256 b2f595feae62da8fd262383c43d6cb70545fa3524e52a7f282b0216198c2d99b). 22 EFB-Tests und Button-Prüfung an Quell-/Build-Datei bestanden. Windows-x64 ohne Bytecode gebaut; MSFS-Feldnachtest offen.


### 12.10.2026: Tracker v523 / EFB 0.4.24 Alpha-Release

Gemeinsamer, vom Nutzer beauftragter Release fuer Flugplanuebergabe und UI-Fixes.
Auf aktuellem origin/main mit NAVCOM v522 integriert; dessen Funk-/Squawk-
Intents bleiben erhalten. Der SDK-Testtracker mit gleicher Versionsnummer v522
war ein separater Kandidat und wird nicht als oeffentliche Tracker-EXE verwendet.
Neuer Tracker v523 mit Assetrevision 52301. Erstes Missionsstartbanner bietet
native MSFS-/Avionikuebergabe; Missionsstart bleibt unabhaengig von Exportfehlern.
EFB 0.4.24 einschliesslich Toolbar 0.2.2 verwendet exakt das auf dem SDK-PC
gebaute und laut Nutzer im Simulator positiv getestete Archiv.
SVG-Pfeile/Trennpunkte und initiale Floating-Messung mit signaturgeschuetzter
Geometriepruefung sind tracker-gehostete Fixes. 102 gezielte Tests, 24 HTTP-Tests
und Interface-Regressionspruefung bestanden. Windows-PE-x64 und eingebettete
Quellen geprueft. Lokaler pkg-Build ohne Bytecode: die x64-Fabricator-Laufzeit
kann auf diesem Mac nicht starten; keine Funktionsaenderung durch Bytecodeverzicht.
UI-Fixes noch ohne eigenen In-Sim-Nachweis. Stable bleibt unveraendert.

Beide unveraenderlichen Releases veroeffentlicht und oeffentlich erneut
heruntergeladen: v523 173864717 Bytes / SHA-256
`d6c58257e85ade1b6b006c68072858d7a80e9e5e0dc87a65ff8b2bac79984281`,
EFB 0.4.24 452419 Bytes / SHA-256
`1be7307b7952bc908f952bbcca7380c1febe88115c81dbdd44c5046483061b6d`.
Alpha-Zeiger auf diese Artefakte aktiviert. Gepackter Missionsprozess-Smoke-Test
bestanden. Keine SDK-Agentkommunikation; kein neues SDK-Paket gebaut.


### 13.10.2026: Lokaler Kandidat fuer manuelle Flugplanuebergabe

Missionsseitenmenue erhaelt zwei native-gegatete Aktionen: Flugplan an MSFS
oder MSFS und Avionik senden. Ohne passenden Parent, aktiven Run oder bei
geschlossener Mission bleiben sie verborgen. Ein Klick verwendet den bestehenden
authentifizierten Export mit aktueller Navigationsrevision und vollstaendiger
Tracker-Route; kein Missionsstart/Restart-Intent. Doppelklicks und parallele
Exportauftraege bleiben gesperrt, Fehler melden Status und lassen die Mission
unberuehrt. Waehrend der Anfrage geaenderte Routen werden vor nativen Writes
verworfen; spaetere Antworten auf alte Routenversionen fordern erneute Uebertragung.
Shared Checklist-Adapter-Hooks bleiben in der Standalone ohne Host inaktiv.
25 gezielte Tests und echter EFB-Host-Klicktest bei 440px bestanden.
Keine nativen Paketaenderungen und keine zurueckgestellte Timing-Aenderung
integriert; kein Release. Quellen separat auf veroeffentlichter v523-Basis,
Primary-Worktree wegen gemischtem Altstand unangetastet.


### 13.10.2026: Manuelle Flugplanuebergabe als Tracker v526 Alpha

Auf Nutzerauftrag ausgerollt: Missionsseitenmenue kann die aktuelle
Tracker-Missionsroute nachtraeglich an MSFS oder MSFS und Avionik senden.
Neuere Alpha-Fixes aus v524/v525 bleiben enthalten. Nativer Host und aktiver
Run sind vorausgesetzt; Exportfehler blockieren Missionen nicht. Aktuelle
Navigationsrevision, veraltete Antworten und Doppelklicks sind abgesichert.
105 gezielte Tests, 24 HTTP-Tests, Interface-Regressionspruefung und echter
440px-Host-Klicktest bestanden. Windows-PE-x64 und eingebettete Host-/Export-/
Checklist-Quellen stimmen mit dem Release-Quellstand ueberein. Tracker lokal
ohne Bytecode gebaut wie v523; kein SDK-Agentkontakt. EFB 0.4.24, Toolbar
und Stable unveraendert. Zurueckgestellter Timing-Kandidat nicht integriert.

Tracker v526 veroeffentlicht und oeffentlich erneut heruntergeladen: 173870482
Bytes, SHA-256 `b6857ef43c8d1524207d935d49f6e58f84c80157db5c418b440e16c79dc35a64`.
Alpha-Zeiger auf das gepruefte Artefakt aktiviert. EFB 0.4.24 und Stable
bleiben unveraendert. Release: https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v526

## 13.10.2026: Web-Debug startet eine reguläre Tracker-Kontrolle, Alpha v530

Basis `18b2262e3`, frisch gegen origin/main geprueft (0/0). Bestehender Button „Kontrolle forcieren“ sendet im Tracker-Betrieb den authentifizierten/revisionsgebundenen Intent `debug_force_compliance`. Neue additive Capability `mission.compliance-debug.v1`; die aktuelle Run-Projektion bietet den Intent erst nach Missionsstart und bis zum Ende des kontrollierbaren Laufs an. Aeltere Tracker/ungeeignete Phasen, Verbindungsfehler und Ablehnungen erzeugen keinen lokalen Ersatzablauf. Doppelklicks teilen eine Anfrage; bereits ausgewaehlte Kontrollen sind idempotent und werden nicht zurueckgesetzt. Wahrscheinlichkeit bleibt 0 %, kein weiterer Schalter, missionsloser Standtest unveraendert.

Der Reducer waehlt nur die Kontrolle. Im Flug entstehen weder Szene noch Beweissnapshot. Beim regulaeren Endstopp laufen bestehende Visit-/Farewell-/Evidence-/Ergebnis-/Crewboard-/Freigabe-Effekte. Spaetes Forcieren am noch offenen Endstopp verlangt frische laufende Boden-Telemetrie und verwendet denselben Ankunftspfad. Der Bestand beim Endstopp wird auch bei einer nicht ausgewaehlten Kontrolle als unveraenderlicher Snapshot behalten: Bereits ausgeladene Artikel duerfen beim spaeteren Debug-Forcieren nicht faelschlich als nie mitgefuehrt bewertet werden. Ersatz-/Bordbuch-/Boden-Gates bleiben regulaer. Kein SDK-Community-Package-Ausbau.

Validierung: Web-Button-Tests fuer ACK, Doppelklick, Offline, Ablehnung und alte Tracker; authentifizierter HTTP-/Relay-Pfad; echter Missions-Kindprozess inklusive regulaerem Missionsstart und persistenter Debug-Auswahl; Flug-/Ankunft-/Farewell-/Vorlage-/Ergebnis-Sequenz vor und nach Ankunft einschliesslich schon ausgeladenem Bordbuch. Quell-Assertion fuer den bereits zuvor entfernten APT-Opt-in auf den tatsaechlichen Debug-Opt-out aktualisiert. Kein Live-MSFS-/Pruefer-Szenen-Test.

Release-Pruefungen: 143 Core-/Adapter-/Runtime-/Outbox-/Web-/Protokolltests, 27 Kindprozess-/Cockpit-Tests und 34 Bush-/EFB-HTTP-Tests bestanden (204 gesamt). Compliance-/App-Differential-/Schnittstellen-Selbsttests bestanden. Gepackter ARM64-Missionsprozess-Smoke-Test bestanden (Worker-Exit 0). Frischer Windows-PE-x64-Cross-Build ohne Bytecode/public; die zwei vom lokalen Compiler abweichend generierten, fachlich unbeteiligten Profile-/Navigation-Assets bleiben exakt auf dem geprueften Origin-Basisstand. Neue Debug-/Core-/Capability-Quellen im EXE-Asset verifiziert. Tracker v530, EFB-Assetrevision 53001, kein neues SDK-Paket.

Alpha v530 veroeffentlicht, Quellstand `a75d3fb59`. Upload und oeffentlicher Download bytegleich geprueft: 173780641 Bytes, SHA-256 `02ea20fa57ec7b170104a6aaf5ba33480d7306988c4f6d74eed93327cf037640`. Alpha auf das gepruefte Artefakt aktiviert; Web-Cache v2044, EFB-Assetrevision 53001. Stable und Community-Pakete unveraendert. Primaerer Worktree basiert auf dem Release-Stand; fremde AGENTS.md-Aenderung und vorhandene ungetrackte Referenzartefakte wurden nicht gestaged. Tester: Alpha aktualisieren/neustarten, Web-App neu laden, Mission regulaer starten und „Kontrolle forcieren“ anklicken, vorzugsweise im Flug. Der Pruefer kommt am regulaeren Endstopp; nach Abschluss keine neue Kontrolle fuer denselben Lauf.

## Pruefer-Feldbefund: Wiederanlauf und Szenenstart, Alpha v543

Aktuelle Basis `57304d639` nach erfolgreichem Fetch, HEAD/Origin 0/0. Nutzerlogs zeigen: Debug-Force im Tracker angenommen, Wiederholungen noop; finaler Stillstand erreicht `end_unloading`, aber nachfolgende Warenaktionen in Web und EFB mit `manifest_ground_handling_required` blockiert. Vor Ort angeforderter Pruefer-Effekt bleibt bis zu einer weiteren Aktion ungestartet. Beide Ursachen getrennt auf dem aktuellen Stand reproduziert.

1. POI-Pause/Disconnect beziehungsweise ungueltige Telemetrie hinterlegt fuer die Bodenfreigabe einen ungueltigen Zeitstempel (`NaN`). Der alte Vergleich `neueZeit > NaN` ist immer falsch; laufende frische Messungen konnten die Freigabe dadurch nie wiederherstellen. Vergleiche gelten nun nur gegen einen endlichen Vorgaenger. Ohne aktuelle Messung bleibt die Sperre bestehen; nach frischen Daten greifen weiterhin Boden/Stillstand, Pause/Menue, 5-s-Alter und Stale-Sample-Schutz.
2. `GROUND_STILL` erzeugt den regulären `scene.compliance_visit`-Effekt, startete aber dessen Ausfuehrung nicht zwingend. Der Runtime-Pfad startet nun die bestehende Effektwarteschlange gezielt, wenn beim Endstopp ein Pruefer-Besuch angefordert wurde; kein neuer Szenenpfad und keine pauschale Freigabe/Erfolgsbestaetigung.

Regressionen: fehlende Bodenfreigabe nach Suspension/ungueltigem Zeitstempel, anschliessende Wiederherstellung und Abwehr alter Flug-Samples; echter POI-Ketten-Rueckflug mit Pause/Fortsetzen und Ausladen/Abschluss; regulärer Runtime-Flug mit sofortigem `mission_scene_ground_visit` am Endstopp ohne Cargo-/Voice-Klick, ohne doppelte Szene. Im bestehenden POI-Test verwendet der kontrollierte Zeitverlauf jetzt denselben Takt fuer Telemetrie und Intent-Pruefung. Wahrscheinlichkeit bleibt 0 %, Debug-Button, Kontrollfolgen und Mindestversion unveraendert. Kein Live-MSFS-Test; Logs allein ersetzen keinen Szenen-Feldnachweis.

Validierung: 147 Core-/Adapter-/Runtime-/Szenen-/Effekt-/POI-/Outbox-Tests und 37 echte Kindprozess-/Bush-/Cockpit-Tests bestanden (184 gesamt). Der Kindprozess-Test fuehrt Debug-Auswahl -> echter Runtime-Flug -> Landung/Stillstand -> automatischen Pruefer-Simulatorauftrag durch; kein weiterer UI-Intent zwischen Landung und Besuch. Compliance-/App-Differential-/Tracker-Interface-Selbsttests bestanden. Gepackter ARM64-Host-Missionsprozess: MISSION_PACKAGED_PROCESS_SMOKE_OK, Worker-Exit 0. Windows-x64-Cross-Build ohne Bytecode/public, PE-Format, eingebettete Hotfix-Quellen und unveraenderte gebuendelte UI-Basis-Assets geprueft. Zwei bestehende Flight-Fixtures verwenden nun die passende Intent-Zeit statt veralteter Testuhren. Keine neue Coherent-/MSFS-Szenenabnahme.

Hotfix v543 veroeffentlicht (Quellstand `429da6acb`). Upload und oeffentlicher Download bytegleich: 173924324 Bytes, SHA-256 `f5f829a441161850adcd4aa8e530481bd3d936a13e288b1f953fb43c33b29e6c`. Alpha-Kanal auf den geprueften Build aktiviert, Web-Cache v2102. EFB-Assetrevision 54001, Community-Pakete und Stable bleiben unveraendert: reine Tracker-Ablaufkorrektur, keine UI-Dateiaenderung. Primaerer Worktree liegt auf dem aktuellen Release; nur fremde AGENTS.md-Aenderung/ungetrackte Referenzartefakte bleiben lokal. Sichtbare MSFS-Pruefer-Ankunft nach Rollout erneut testen; Erfolg im Simulator wird hier nicht behauptet.


## 16.10.2026 – Tracker v545: Cloud-Vorrang und Cockpit-Startfreigabe

Cloud-Auftrag ersetzt abweichende Tracker-Laeufe erst nach bestaetigter
Payload-/Szenenbereinigung. Bereits konsumierte Serverrevisionen verhindern
keine Korrektur eines anderen aktiven lokalen Laufs. Auch validierte Legacy-
Cloud-Seeds koennen ueber denselben Pfad automatisch laden; kein erzwungener
App-Push und keine Browser-Owner-Uebernahme. Die App zeigt beim Warten auf
Bereinigung den Cloud-Synchronisationshinweis ohne Uebernahmeaktion.

Oeffentliche Tracker-Control-Projektionen erhalten `startReadiness` und bieten
Vorbereitung/Boarding/Load-Bestaetigung/Start nur bei frischer geladener
Simulatorwelt und drei Sekunden Stillstand am Boden an (<=0,5 kt, <=3 m Drift,
<=2,5 s Samplealter). Isolierte INT32-Kameraquelle, Sim=1, Live-Flugansicht,
keine Pause/Slew, keine bekannten Menuekoordinaten. Kein Ortszwang am geplanten
Abflugplatz. EFB-/App-Intents bleiben durch dieselbe Runtime-Pruefung geschuetzt;
verzoegerte Vorbereitungseffekte warten auf die Freigabe. DialogMode durch
ein geoeffnetes EFB ist kein Menuebeweis. Keine neue Community-Paketversion
noetig: die geaenderte Freigabe kommt vom Tracker-Control-Snapshot.

246 gezielte Tests inkl. echter Kindprozess-/Loopback-Protokolltests bestanden.
Windows-/MSFS-Abnahme (Hauptmenue -> Flug laden -> Stillstand -> Mission beginnen;
fremder Startplatz; alte aktive Mission; Rollbewegung; Rueckkehr ins Menue)
bleibt als Alpha-Feldtest offen. Details im Mission Runtime Authority Contract.


Tracker v545 veroeffentlicht, Quellcommit `96da40ce3`. Isolierter Windows-x64-
Cross-Build mit pkg/Node 18 ohne Bytecode; neue Kamera-/Readiness-/Legacy-
Bereinigungspfade im PE-Artefakt nachgewiesen. Gepackter ARM64-Missionsprozess:
`MISSION_PACKAGED_PROCESS_SMOKE_OK`, Worker-Exit 0. Upload und oeffentlicher
Download identisch: 174102672 Bytes, SHA-256
`e8d8440776cc4776fd62c9cd4db4405eff296f169a4fc893ab1b4b8637f1192b`.
Alpha-Kanal auf dieses Artefakt gestellt, Web-Cache v2106. Stable und
Community-Pakete bleiben unveraendert. Simulatorabnahme weiter offen.


## 16.10.2026 – Vorflugplanung an ATC/World Map, Kandidat v546 / EFB 0.4.25

Nutzerbefund: Uebertragung an den EFB-Planner alleine traegt die Route nicht in
die World-Map-Planung ein; die native Aktion „An Flugsicherung uebertragen“
fehlte. Offizielle FlightPlanRouteManager-Implementierung bestaetigt
`fileRouteWithAtc` -> `FILE_ROUTE_WITH_ATC` und `getAtcRoute` -> `GET_ATC_ROUTE`.
Die bisherige MSFS-/Avionikuebergabe bleibt kompatibel; zusaetzlicher ATC-Auftrag
verwendet Save/Send/Read des EFB-Plans, reicht exakt dieselbe Route einmal bei
ATC ein und bestaetigt sie erst nach begrenztem Readback. Scheduling-ACK allein
ist keine Uebernahmebestaetigung. Hash-/Run-/Routenwechsel-, Herkunfts-, Channel-,
Timeout- und Deduplizierungspruefungen bleiben erhalten.

Lesender PC-Befund mit v545: auf der vom Nutzer geoeffneten World Map
CAMERA STATE=12, startReadiness.ready=false, Hibernate/menu_zero. Natives EFB und Parent melden zugleich gamestate=ingame; Sim=1 und dieses
GameState-Attribut sind daher ebenfalls kein Cockpit-Nachweis. Die Mission
ist dabei korrekt planned, prepared=false, started=false und Cloud-Sync ready.
Kamera 12
bezeichnet laut SDK Hangar Custom und ist somit kein eindeutiger World-Map-
Nachweis. Die neue reine Planungsaktion wird daher in der frischen geplanten
Vorflug-/Menuephase angeboten, wenn der native Host ATC-Readback unterstuetzt;
kein Kamera-12-gleich-World-Map-Vertrag und keine Seattle-Koordinaten-Sonderregel.
Abweichende Cloud-Auswahl, laufender Cloud-Bereinigungsabgleich, alte oder
unbekannte Daten, Cockpit/Flug und fehlende ATC-Capability verbergen die Aktion.
Ein Klick exportiert die geplante Route ohne prepare_mission, Boarding oder
Missionsbeginn. Die v545-Cockpit-Startfreigabe bleibt erhalten.

Kandidat: Tracker v546, EFB-Assetrevision 54601 und offizielles gemeinsames
EFB-/Toolbar-Paket 0.4.25. Aeltere native Pakete bewerben keine ATC-Capability.
Offizieller SDK-Build, Archivpruefung und Simulator-/World-Map-Readback stehen
vor Auslieferung noch aus. Keine Installation in den laufenden Simulator.
Quellen: https://github.com/microsoft/msfs-avionics-mirror/blob/main/src/sdk/flightplan/FlightPlanRouteManager.ts

Lokaler Kandidat: 112 gezielte Konvertierungs-/Native-/EFB-Host-/Toolbar-/
Export-/Startfreigabe-/Paket-/Frame-Tests bestanden. Live-ATC-Readback wurde
bisher nicht ausgefuehrt; reine SDK-Bestaetigung darf nicht als bestandener
World-Map-Test bezeichnet werden. Offizielle Windows-Bauumgebung vom PC-Agenten
bestaetigt: SDK 1.7.2, Microsoft-SDK 2.1.1.


## 16.10.2026 – Alpha-Auslieferung v546 / EFB-/Toolbar 0.4.25

Nutzer hat GitHub-Veroeffentlichung und gemeinsame Alpha-Aktivierung
ausdruecklich freigegeben. Quellbasis `b4bf475ef3b8651ef888e089ce0c76da752718fb`.
Windows-x64-Tracker unveraendert als `v546` veroeffentlicht; oeffentlicher
Download auf 174100315 Bytes und SHA-256
`2887da778b8ba79e77715fe46b1e443642aa3caf45267044c743809433375e05`
geprueft.

Offizieller Windows-SDK-Bau des gemeinsamen EFB-/Toolbar-Pakets 0.4.25:
Typecheck und Bundle erfolgreich, 59/59 Native-/Toolbar-Tests im seriellen
Lauf bestanden (paralleler Lauf zuvor mit Timing-Timeout). SDK Exitcode 0,
keine SDK-Fehler. 22 Layout-Eintraege, 21 Payload-Hashes und 24 ZIP-Dateien
geprueft. Unveraendertes Archiv als `efb-app-v0.4.25` veroeffentlicht;
oeffentlicher Download auf 453474 Bytes und SHA-256
`1cbc6b95b9bc64f230664a401273404d71c2f68a7cc5bee0d629a13e1fd9f0d0`
geprueft. Beide Alpha-Zeiger gemeinsam aktiviert, Web-Cache v2108.

Simulator-/World-Map-/ATC-Abnahme bleibt offen: Vorflugaktion anzeigen, Route
an Flugsicherung senden und in World Map pruefen; Missionsstart weiterhin
erst im geladenen Cockpit am Boden im Stillstand. Keine Behauptung einer
bestandenen Simulatorabnahme. Keine manuelle Installation vorgenommen.
Stable-Zeiger unveraendert.


## 16.10.2026 – Startfreigabe nach World-Map-Transfer, Tracker v547

Nutzer bestaetigt erfolgreichen World-Map-/ATC-Transfer mit v546 und
EFB/Toolbar 0.4.25. Nach Laden des Cockpits fehlten die Missionsstartaktionen.
Logs: Auftrag weiter planned, `slew_packet_identity_invalid`; isolierte
Clock-Telemetrie meldet konkrete Flugzeug-ID 540672. Slew-Reader verwechselte
USER=0 (Request-Selektor) mit der konkreten Objekt-ID einer Antwort. Dadurch
blieb Slew unbekannt und die Startfreigabe korrekt gesperrt.

Gezielter Fix: nur zur eigenen Request-/Definitionskennung gehoerende
Einzelantworten mit gueltiger UINT32-Objekt-ID akzeptieren; Count, Bytegroesse
und entryNumber/outOf weiter pruefen. Kein Bulk-Fallback und keine Annahme
Slew=false bei Fehlern. Paketkennung im Slew-Log sowie Rohwert/Paketkennung
bei Kamera-Fehlern ergaenzt. Kamerazustaende/Startfreigabe unveraendert.
Regression fuer konkrete Objekt-ID bis zur echten Startfreigabe sowie
Menue, Slew aktiv, Stale und fehlerhafte Pakete. 117 relevante Tests bestanden;
ein Loopback-Test separat ausserhalb der Sandbox ausgefuehrt (zuvor EPERM).
Unabhaengige PC-/SimConnect-Messung bestaetigt im geladenen Cockpit:
User-Objekt-ID 540672 in Slew- und Kameraantwort, Slew aus, keine Pause,
Kamera stabil 2. Live-Test mit den korrigierten Produktionsdecodern und
StartReadiness aus Quellcommit `435f39705`: 13 echte SimConnect-Samples,
Slew raw=0/active=false/status=ok, Kamera 2, am Boden/GS praktisch 0.
Erste Freigabe nach 3057 ms, weiter stabil bis 11982 ms. Kein synthetischer
Slew-Ersatz. 36 Decoder-/Readiness-Tests auch auf Windows bestanden.
Aktuelle Authority korrekt tracker, Cloud ready, Auftrag planned,
prepared=false/started=false, keine offenen Effekte. Kein weiterer
Authority-Blocker erkennbar. Kein Runtimewechsel ausserhalb des regulaeren
Desktop-Start-/Auth-Pfads; volle v547-Runtime-/UI-Abnahme bleibt offen.
Kein neues natives EFB-Paket erforderlich.


Nutzer hat v547-Rollout ausdruecklich freigegeben. Unveraenderliches
Windows-x64-Artefakt (pkg/Node18 ohne Bytecode) unter Tag v547, Quellcommit
`435f39705`, veroeffentlicht. Upload und oeffentlicher Download auf
174097524 Bytes und SHA-256
`1dd7cd41c871713184b6c7af2e242f9f4c56d1346b74fc7413b248cb244fd558`
geprueft. Alpha auf v547 aktiviert, Web-Cache v2110.
EFB/Toolbar 0.4.25 und Stable-Zeiger unveraendert. Vollstaendige
v547-Runtime-/UI-Abnahme nach regulaerem Desktop-Update noch offen.


## 16.10.2026 – Cloud-Revisionsbestätigung und Banner-Wartezustand, Kandidat v548

Handoff vom PC: Cloud-Hinweis kommt auch nach Ja erneut; Mission/Run und
Authority-Revision bleiben unveraendert. Reproduziert mit echten Sync-Funktionen:
`tracker-observer-current` meldet erfolgreiches Laden, lieferte aber das von
`_syncAcknowledgeProfile` erforderliche `cloudMatchesTracker` nicht. Gleiche
Revision blieb dadurch neu. Nur der bereits explizit identitaetsgepruefte
Tracker/current-Pfad liefert jetzt diesen Nachweis. Abgelehnte/teilweise
Restores quittieren weiterhin nichts; spaetere Revisionen bleiben erkennbar.
Idle-Singleflight wird nach fruehen Rueckgaben im finally wieder freigegeben.
Kein stilles Uebernehmen/Quittieren unbekannter Cloud-Inhalte.

Gemeinsamer App-/Tracker-APT-/POI-Presenter zeigt bei geplantem Auftrag bzw.
vor Missionsstart einen deaktivierten Wartezustand bei Stale/Stabilisierung
oder unbekannter Kamera. Bekannte Menuekameras bieten keinen Missionsstart;
Flug-/Abschlussphasen behalten ihren bisherigen Vertrag. Vorflug-Planungsbanner
im EFB bleibt bei kurzzeitiger Daten-/ATC-Lease-Luecke deaktiviert sichtbar,
sofern derselbe native Host zuvor ATC unterstuetzte. Der ausfuehrende ATC-Pfad
verlangt unveraendert frische Menue-/Missionsdaten und aktuelle Capability.
Klicks im Wartezustand sind wirkungslos. Keine Verlaengerung von Start-/
Transfer-Frischegrenzen, keine Aenderung an Mission Authority oder Szenen.
EFB-Web-Assets 54801; natives EFB/Toolbar-Paket 0.4.25 bleibt kompatibel.

109 gezielte Node-Tests und die beiden bestehenden Sync-/Storage-Selftests
bestanden. PC-Vergleich: unabhaengige Kamera-/Slew-Streams per SIM_FRAME/
VISUAL_FRAME ~76 ms Mittelwert, max301–304 ms; SECOND max~1.4s. Parallel
Tracker-Stale und HTTP-Antwort ~3.6s. Keine Grundlage fuer pauschalen Wechsel
auf SECOND oder Lockerung der Frische. Genauere Ursache im Tracker-/HTTP-Pfad
weiter offen; Kandidat behebt bestaetigten Cloud-Loop und Darstellung, nicht
behauptet die langen Telemetrieluecken zu beseitigen.


### Alpha-Rollout v548

Nutzer hat Veroeffentlichung der v548-EXE auf GitHub und Aktivierung in Alpha
ausdruecklich freigegeben. Unveraenderliches Windows-x64-Artefakt unter Tag
`v548`, Quellcommit `f765bf97e`, veroeffentlicht. Upload und oeffentlicher
Download auf 174107634 Bytes und SHA-256
`0f3b97b800b04afc574589cdaaf5fbfbeb5ac03f0678b270d74222074fc61552`
geprueft. Alpha-Tracker v548, EFB-Web-Assets54801, Web-Cache v2112.
Natives EFB/Toolbar0.4.25 und Stable-Zeiger unveraendert. Vollstaendige
Simulator-/UI-Abnahme der Wartezustaende und Browser-Revisionskontrolle
nach Update bleiben offen. Die Ursache der langen Tracker-/HTTP-Luecken
ist weiterhin nicht als behoben oder eindeutig lokalisiert zu betrachten.


## 16.10.2026 – Unabhaengige Startpruefung, Kandidat v550

Nutzer hat die Entkopplung der gemeinsamen Startpruefung ausdruecklich
freigegeben. Die Cockpit-/Bodenfreigabe benutzt eine eigene kleine, rein
lesende SimConnect-Verbindung. Ein erforderliches FLOAT64-Paket enthaelt
Kamera, Slew, Position, Hoehe, Bodenstatus, Geschwindigkeit und Kurs; Sim/Pause
werden auf derselben Verbindung durch Systemzustand und Ereignisse belegt.
Period SECOND ohne Frame-Intervall, passend zur unabhaengigen PC-Messung.
Keine optionalen GPS-/Wetter-/Payload-Felder und kein Rueckfall auf alte GPS-
Daten bei fehlender Startquelle. Keine pauschale Frischeverlaengerung.

Eigener begrenzter Latest-value-IPC-Pfad zum Missionsprozess, an die aktuelle
Simulatorgeneration gebunden. Neue Quelle aktualisiert nur die fluechtige
Startfreigabe, keine Missionsevents oder Fortschrittsflags. Die bisherige
Missionstelemetrie bleibt fuer eigentliche Missionsausfuehrung bestehen und
darf die dedizierte Startfreigabe nicht mehr ueberschreiben. Frische Position
der Quelle steht der Szenen-/Simulatoranbindung zur Verfuegung, wenn das
grosse GPS-Paket ausbleibt. Hauptverbindungsende stoppt die Startquelle;
Fehler/Detach/Neuverbindung starten ohne Vertrauensvorschuss. Systemereignisse
erneuern nicht das Alter einer alten Position. Diagnostik: startReadinessSource
independent-simconnect, MISSION_START_SOURCE.

Bisherige Regeln bleiben: Kamera-Liveansicht, Sim laeuft, keine Pause/Slew,
keine Menueposition, Bodenstillstand drei Sekunden, maximal2.5s Datenalter.
Kein automatischer Missionsbeginn, kein Abflugplatzvergleich. Keine Aenderung
an node-simconnect-Empfangsparsern: separat reproduzierter Backpressurefehler
ist weiterhin nicht als Ursache im Live-Tracker bewiesen.

109 relevante Tests (108 Lauf mit einem Sandbox-EPERM und separat erfolgreichem
Loopback-Test plus weiterer Lifecycle-Test). Echter Kindprozess belegt:
Freigabe ohne GPS-Updates, alte GPS-Werte wirkungslos fuer diese Freigabe,
keine Fortschrittsrevision allein durch Startdaten, Bewegung/Verlust sperrt.
Gepackter Node18-ARM64-Prozess: MISSION_PACKAGED_INDEPENDENT_READINESS_OK
und MISSION_PACKAGED_PROCESS_SMOKE_OK, Worker-Exit0. Windows-/Sim-Liveprobe
der neuen Quelle noch offen.
Kein neues EFB-/Toolbar-SDK-Paket erforderlich.

Ergaenzung vor Auslieferung: der Worker behaelt eine separate frische
Startposition samt Kurs. Alte GPS-/Kontextwerte koennen diese Szenenposition
nicht ueberschreiben. Echter IPC-Test bereitet die Szene vor und prueft
Lat/Lon/Kurs gegen die neue Quelle bei absichtlich abweichender alter Position.
Der fruehe Quellkandidat v549 wurde nicht als EXE ausgerollt; finaler Kandidat
v550 enthaelt diesen vollstaendigen Szenenpfad.

Rollout v550: Windows-x64-EXE isoliert aus Tag v550 gebaut. Release unveraenderlich
veroeffentlicht, oeffentlicher Download geprueft: 174061331 Bytes, SHA-256
`3810c5b5222d3abff7b4f5a2fbd268623b96f377128f15c9dcd3206f8bf8bba4`.
Alpha zeigt auf dieses Artefakt; SW-Cache v2115. Neue PC-Liveprobe konnte wegen
technisch nicht zugestellter Threadnachricht nicht erfolgen; Simulatorabnahme
bleibt offen. Native EFB-Pakete und Stable unveraendert.

## Winamp-Spulslider: deckungsgleiche Klickfläche / v551 Alpha (16.10.2026)

Globale Standard-/Retro-Designregeln verschoben den unsichtbaren Range-Input
unter die sichtbare Schiene (Position, Höhe, Margin und Input-Transition).
Der Winamp-Overlay-Input samt Track/Thumb ist nun gezielt stärker gekapselt:
explizite top/left/right/bottom-Werte für Coherent, feste Innengeometrie ohne
Padding/Margin oder Transition. Thumbbreite entspricht dem sichtbaren Griff.
Regression mit echten App-Styles in Standard, Retro, Win95 und Ops1940 sowie
85-%-Skalierung prüft Rechtecke und echten Mittelpunkt-Klick. Webquelle,
gepinnte EFB-CSS und Runtime-Asset identisch. Vom Nutzer für Webapp und Tracker
Alpha freigegeben; Desktop, Stable-Runtime und Community-Paket unverändert.

Rollout v551: öffentliche EXE vollständig heruntergeladen und gegen den Build
verifiziert (173956773 Bytes, SHA-256
`a9bf5f564f818a070ece36e122b5b635826bfd6d3964b01248138c304819c0e1`).
Alpha aktiviert; Webapp-SW-Cache v2117. Desktop und Stable unverändert.


## Lokaler Kandidat: Zieh-Zoom am linken Kartenrand (18.10.2026)

Dezente halbtransparente Lupe mit Auf-/Ab-Pfeilen, 20 Layoutpixel Ruhezone.
Vertikaler Abstand steuert die Zoomgeschwindigkeit; Loslassen, Pointer-Abbruch,
Fokusverlust oder ausgeblendetes Dokument stoppen den Zoom. Kurzes Antippen
schaltet Follow aus bzw. mit aktivierter Autozoom-Einstellung ein. Ein Drag
schaltet Follow nicht um. EFB-Skalierung wird bei der Abstandsmessung beachtet.
Der Zieh-Zoom verwendet Leaflets internen Pinch-Pfad (`_moveStart`, `_move`,
`_moveEnd`), damit geladene Tile-Ebenen während der Bewegung erhalten bleiben.
Bei Leaflet-Upgrades diesen Pfad mitprüfen. Syntax und isolierte Bedienlogik
geprüft; Sichtprüfung auf iPhone und im Simulator steht aus. Nicht veröffentlicht.

Die neue Zoomsteuerung ist im Anzeige-Menü optional (Standard: Aus) und wird
als `ga_map_hint_zoomControl` lokal gespeichert. Aktiviert ersetzt sie die
bisherigen Plus-/Minus-Tasten und den Follow-Button; deaktiviert kehren diese
zurück. Die Umschaltung verändert den aktuellen Follow-/Autozoom-Status nicht.


## Lokaler EFB-Kandidat: optionale Zieh-Zoomsteuerung (18.10.2026)

Web und EFB laden das gemeinsame `map-zoom-control.js`; EFB kompiliert es für
Coherent/Chrome 49. Installation im bestehenden Leaflet-Container ohne
Reparenting, Filter, neue Compositing-Flächen oder neue Shell-Nachrichten.
Der Anzeige-Schalter `zoomControl` verwendet die bestehende revisionsgeführte
`/api/v1/display/settings`-UI-Persistenz gemeinsam für EFB und Toolbar.
Assetrevision 56202; Community-Package-/iframe-Protokoll bleibt unverändert.

Pointer, Maus und Touch sind getrennt identifiziert. Window-Listener übernehmen
Move/Release auch ohne Pointer-Capture; synthetische Mausfolgen werden unterdrückt.
Abstände werden aus dem tatsächlichen Control-Rechteck in Layoutpixel umgerechnet.
Loslassen, Cancel, Capture-Verlust, Blur, Pagehide, Hidden und Deaktivieren stoppen
den Zoom und stellen vorher aktives Kartendragging wieder her. Leaflets Pinch-Pfad
behält geladene Tiles während der Bewegung; Abschluss gibt Tile-Pruning wieder frei.

Lokaler Browsernachweis mit kompilierten Assets bei 100/150/300 Prozent umfasst
alle drei Eingabearten, 20-Pixel-Ruhezone, beide Zoomrichtungen, Geschwindigkeit,
Tile-Erhalt, stabiles Zentrum, Tap/Drag-Trennung, Follow/Autozoom, Ersatz der alten
Controls, Abbrüche und Wiederherstellung nach Reload. Settings-Tests prüfen
zusätzlich Controller-Neustart und konkurrierende UI-Patches. Echte Coherent-/MSFS-
und VR-Abnahme bleibt offen; keine EXE gebaut, keine Veröffentlichung/Installation.


Web-Nachtrag vor weiterer EFB-Übernahme: Der Beginn eines Zieh-Zooms verwendet
Leaflets `_stop()` statt `stop()`, da `stop()` einen fractional Zoom nachträglich
über `zoomSnap` rundet. Die Web-Lupe zeigt bei aktivem Follow einen Standortpfeil
mit `aria-pressed`; der bestehende Follow-Umschalter meldet Zustandsänderungen
auch an dieses Control. Web-Regression prüft exakten Zoom nach erneutem Berühren
und Antippen sowie Indikatorwechsel bei externen Follow-Änderungen. EFB-Assets
für diesen Nachtrag bewusst noch nicht neu generiert (Nutzerwunsch: Web zuerst).

Web-Folgekorrektur: Ein tatsächlicher Zieh-Zoom außerhalb der Ruhezone schaltet
Autozoom explizit über den vorhandenen Anzeige-Schalter aus und beendet offene
Smooth-Continuation-Timer sowie laufende Leaflet-Zoomanimationen. Follow bleibt
aktiv. Fractional Zoom bleibt auch bei nachfolgenden Follow-Pans exakt erhalten;
Deaktivieren der Zoomsteuerung stellt den vorherigen zoomSnap wieder her.
Berühren/Tappen und Bewegung innerhalb der Ruhezone deaktivieren Autozoom nicht.
Browserregression prüft Timer-Abbruch, gesperrte Autozoom-Anwendung auch mit force
und den unveränderten manuellen Zoom nach einem Follow-Pan. Weiterhin Web zuerst.


## Tracker v563: finaler gemeinsamer Alpha-Kandidat (18.10.2026)

Die oben zunächst zurückgestellten Web-Nachträge sind auf Nutzerauftrag jetzt
in den EFB-Kandidaten übernommen: exakter Zoom beim Berühren, Follow-Standortpfeil
und explizite Autozoom-Abschaltung beim Ziehen. Neu kompilierte Assets, Revision
56301, Web-Cache v2148. 30 betroffene Node-Tests plus Web-Browserregression und
EFB-Matrix bei 100/150/300 Prozent bestehen. Windows-x64-EXE gebaut und fünf
vollständige eingebettete UI-Assets bytegenau geprüft. Details und Abnahmegrenzen:
[Tracker v563](Tracker-v563-Release.md). Nutzer hat den Alpha-Rollout beauftragt;
Aktivierung nach öffentlicher Downloadverifikation. Stable und Community-Paket
unverändert; echte Coherent-/MSFS-/VR-Abnahme weiterhin offen.


Rollout v563: Release unveränderlich veröffentlicht und öffentliche EXE erneut
heruntergeladen: 174023633 Bytes, SHA-256
`eecd0d935bb0f2c14cf7e5fbadc23fed05721f3495ee208434f726d98b3fc616`.
Alpha-Zeiger auf dieses Artefakt gesetzt, Aktivierungs-Cache v2149. Stable und
Community-Paket unverändert. Simulator-/Coherent-/VR-Feldtest bleibt offen.

## Tracker v613 Alpha: Kontrast im Karten-Wetterpopup (03.11.2026)

Im dunklen Flugplatzpopup sind Stationsname, Wind und QNH heller. Die farbigen
Flugkategorien stehen auf dunklem Grund und bleiben unterscheidbar. Der
Browser-Test des EFB-Markups misst mindestens 6,27:1 Textkontrast. Das EFB
behält den tatsächlichen Zielflugplatz im Popup, die Web-App zeigt bei einem
POI-Rundflug am gemeinsamen Start- und Rückkehrplatz DEP.

EFB-Asset-Revision 61301. Die Windows-x64-EXE enthält die geprüften CSS- und
JavaScript-Assets. Die Abnahme im MSFS-EFB steht noch aus.


## 10.11.2026 – EFB-/Toolbar 0.4.26: ATC-Readback-Diagnose, Wartezeit, Toleranz

Feldbefund 09.11.2026: „Route laden“ auf der World Map scheitert seit 01.11.2026 jedes Mal mit
`flightplan_atc_readback_mismatch` (bis 30.10.2026 fünfmal bestätigt, gleicher Tracker v605 und
EFB 0.4.25). EFB-Route bestätigt, erst der ATC-Plan weicht ab; die World Map zeigt die umgebaute
Route. Vermutlich MSFS-seitige Änderung.

Änderung nur in `flightplan-bridge-core.js` (EFB und identische Toolbar-Kopie): ATC-Readback bis
≈ 5 s (20 × 250 ms), 50-m-Toleranz statt ≈ 1 m, bei Abweichung `atcReadback` (erwartete
Punktzahl, Start/Ziel, erste 16 Punkte) im Ergebnis und Tracker-Log. Tracker v628 zeigt bereits
die Meldung und den empfohlenen Avionik-Start.

Offizieller Windows-SDK-Bau (SDK 1.7.2, `fspackagetool -forcesteam -rebuild -nopause`) auf
Quellbasis `8006faa50`: Exit 0, leeres RPTErrors, App-Build/Typecheck, 64 EFB-/Toolbar-Tests,
22 Layout-Einträge, 21 Copy-Payloads, 24 ZIP-Dateien. Archiv 455765 Bytes, SHA-256
`3ce8c5e059179e027b8a2c5a777ec5e04991c56499b87f14879a9acae95e31b6`. Mac-Gegenprüfung:
Brücke im Archiv bytegleich mit Git; E6B-Dateien gleich dem Repository-Stand (inkl. E6B-Commit
`c6d3e32cc` vom 29.10.2026, nur Windows-Zeilenenden). Als `efb-app-v0.4.26` veröffentlicht,
Alpha-Zeiger aktiviert, Stable unverändert. Simulator-/World-Map-Abnahme offen.


## 10.11.2026 – EFB-/Toolbar 0.4.27: ATC-Route mit Flugplatz-Fixes und Benutzer-Wegpunkten

Feldtest 0.4.26 (Tracker-Log 10.11.2026 09:11 UTC): `atcReadback` zeigt
`expectedCount 9`, zurück `LOWZ → EDTW`, VFR, **0 Wegpunkte**. Der EFB-Planer hatte die Route
vollständig. Zweiter Versuch: `flightplan_timeout` in `read_atc` (8 s).

Änderung nur für die ATC-Einreichung (`buildAtcRoute`): Flugplätze in der Route (über
`point.icao` oder Name „APT XXXX“, `resolveAirport`) als Flugplatz-Fix, übrige Punkte mit
Lat/Lon plus Benutzer-Fix `type 'U'`, Kennung `WP01…`. EFB-Planer und Avionik unverändert.
`matchesAtc` vergleicht Fix-Kennungen bzw. Koordinaten (50 m); ATC-Readback eigene Frist 15 s;
`atcReadback` enthält gesendete und zurückgelesene Route. Start, Ziel und Reiseflughöhe werden
im ATC-Readback nicht geprüft (Hinweis SDK-Agent) – im Feldtest auf der World Map kontrollieren.

Offizieller Windows-SDK-Bau auf `27ebf30a4`: Exit 0, leeres RPTErrors, 65 Tests,
22 Layout-Einträge, 21 Copy-Payloads, 24 ZIP-Dateien, Archiv 456305 Bytes, SHA-256
`6cb56431520160082ccbc1dc79d0483bd38dadb5be1b451203920847ef307c88`. Mac-Gegenprüfung gegen
0.4.26: inhaltlich nur Brücke, App-Bundle, Layout, Manifest (übrige Abweichung nur
Zeilenenden). Als `efb-app-v0.4.27` veröffentlicht, Alpha aktiviert, Stable unverändert.
Zusammen mit Tracker v631 (Flugplan-Meldung obenauf).

## 17.11.2026 – Tracker v640 Alpha: EFB-Kartenmenü mit Esri Topo, regionalen Basiskarten, Abblendstufen

Anlass: Seit 15.11.2026 blendet OpenTopoMap (Betreiber Top-O-Map) im EFB auf
manchen Kacheln ein Werbebanner ein (Gratisstufe, „You like this map, pilot?“).
Die Web-App hat seit v2431/v2432 globale und regionale Basiskarten; das EFB
übernimmt davon, was ohne Schlüssel und Coherent-tauglich geht.

- Globale Basiskarte zusätzlich „Esri Topo (Welt)“ (Esri-Direktabruf wie
  Terrain/Satellit). OSM/CyclOSM nicht im EFB: Die OSM-Kachelregeln verlangen
  bei Browserabrufen einen Referrer bzw. eine eigene App-Kennung; der
  Coherent-Direktabruf erfüllt das nicht.
- Regionale Basiskarten `REGIONAL_BASE_LAYERS` (basemap.de, swisstopo) in
  `map-shell-core.js`, im Menü vor den Overlays, gemeinsam mit der globalen
  Karte in `gaBasePane`. Stapelung über zIndex = Priorität × 1000 + Aktivierung;
  basemap.de (20) liegt immer über swisstopo (10, undurchsichtige Kacheln bis
  ca. 48,3° N). `L.control.layers` vergibt beim Anlegen eigene zIndex-Werte,
  deshalb wird nach dem Anlegen neu gestapelt.
- Einstellungen: `regionalBases` (Aktivierungsreihenfolge) und
  `baseDimPercent` (0–90, Standard 50) in `normalizePreferences`;
  `baseLayerOpacity` = 1 − baseDimPercent/100 bei aktivem Aero-Overlay.
- Abblenden als Opacity auf `gaBasePane`, Kachel-Layer bleiben bei 1 (eine
  Opacity-Stufe, keine Mischung überlappender Basiskarten). Im Sim zu prüfen,
  ob Coherent die Ebenen-Opacity wie die bisherige Layer-Opacity darstellt;
  Rückfall wäre Opacity je Basiskarten-Layer.
- Stärke per −/+ (10er-Stufen) statt Range-Regler, wegen Coherent und VR.
- Gruppenüberschriften per Klasse `ga-layer-groups` statt `:has()`.
- Tracker-Proxy kennt `esri-topo`, `basemap-de`, `swisstopo` als letzte
  Ausweichstufe. Das EFB-Paket (VfrMultitool.tsx) liest `BASE_LAYERS` und
  zeigt Esri Topo erst nach einem neuen Paket-Build; regionale Karten nutzt es
  nicht.

Ausgeliefert mit Tracker v640 Alpha (`docs/Tracker-v640-Release.md`); im MSFS-EFB noch
nicht geprüft.

## 19.11.2026 – Kartenspeicher auf dem PC, Flugplan holen, Senden ohne Mission

Vorbild FSPM/OSM VFR Map (Connector mit lokalem Kachelspeicher, EFB-Route auf der Karte).

- **Kartenspeicher (Tracker):** `tracker-efb-tile-proxy.js` speichert Kacheln unter
  `%LOCALAPPDATA%\VFR Multitool\Map Tile Cache` (nicht im synchronisierten Dokumente-Ordner),
  gemeinsam für Stable und Alpha. Frisch 7–30 Tage (`max-age`, mindestens 7 Tage nach OSM-Regel),
  danach Nachfrage mit `If-None-Match`/`If-Modified-Since` (304 verlängert), bei Ausfall des
  Servers alte Kopie (`X-EFB-Tile-Cache: disk|revalidated|stale|miss`). Grenze 1 GiB, älteste
  Kacheln zuerst raus (auf 90 %). Kein Komplett-Download, kein Vorladen.
  Endpunkte: `GET /api/v1/tracker/map-tile-cache` (Größe), `POST /api/v1/tracker/map-tile-cache/clear`
  (nur mit Desktop-Steuertoken).
- **EFB lädt zuerst über den Tracker** (Einstellung `tileCache`, Standard an), direkt und Backup
  bleiben Rückfall. Im Kartenmenü Block „Kartenspeicher“ mit Ein/Aus. Hintergrund: v334 zeigte
  Loopback-Bilder in Coherent schwarz; FSPM liefert seine EFB-Karte über einen lokalen Server
  aus, deshalb erneuter Feldtest. Bleibt es schwarz → Schalter aus, Rückfall wie vor v335.
- **Desktop-App:** Knopf „Karten-Cache leeren“ neben „Datenordner“ mit Rückfrage (Größe und
  Kachelzahl). Läuft der Tracker, leert er über seinen Endpunkt (Speicher und Platte), sonst
  löscht die App den Ordner.
- **Flugplan holen / Senden ohne Mission:** siehe `docs/MSFS Flight Plan Transfer.md`
  (19.11.2026) und `docs/EFB-0.4.28-SDK-Handoff.md`. Holen braucht EFB-/Toolbar-Paket 0.4.28
  (offizieller Windows-SDK-Bau) und Tracker v651.

Im Simulator noch nicht geprüft: Kacheln über den Tracker sichtbar (nicht schwarz) in EFB,
Toolbar und VR; Holen/Senden wie im Handoff beschrieben.

Ausgeliefert: Tracker v651 Alpha und Desktop 1.6.41 (`docs/Tracker-v651-Release.md`,
`docs/Tracker-Desktop-1.6.41-Release.md`). EFB-/Toolbar-Paket 0.4.28 am 20.11.2026 auf Windows gebaut, als `efb-app-v0.4.28` veröffentlicht
und im Alpha-Kanal aktiviert (`docs/EFB-0.4.28-SDK-Handoff.md`, Abschnitt Ergebnis). Simulatortest offen.

## 20.11.2026 – OSM- und NASA-Karten (wie FSPM/OSM VFR Map), Quelle; Release nach Feldtest Kartenspeicher

Online-Karten ohne Schlüssel, die FSPM anbietet, jetzt auch bei uns (Web-App live ab v2474, EFB mit nächstem Tracker):

- **Nur über den Tracker** (`proxyOnly: true` in `map-shell-core.js`, unabhängig vom Schalter „Kartenspeicher“):
  OpenStreetMap (`tile.openstreetmap.org`), OpenStreetMap.de (FOSSGIS, deutscher Stil), OSM Swiss Style
  (`tile.osm.ch/osm-swiss-style`, Europa mit Relief), CyclOSM. Grund: Die Kachelregeln dieser Server verlangen eine
  eindeutige App-Kennung bzw. Referrer, Zwischenspeicherung (mind. 7 Tage) und kein Vorladen. Der Tracker-Proxy
  schickt `VFR-Multitool-Tracker-EFB/1.1 (+https://github.com/iNherjer/GA-Dispatcher-Alpha)` und speichert auf der
  Platte; Coherent ruft diese Server nie direkt ab.
- **Direkt mit Tracker als Rückfall:** NASA Blue Marble und NASA Earth at Night (GIBS, gemeinfrei), nur bis
  Zoomstufe 8 (Proxy lehnt höhere Stufen ab, Leaflet vergrößert).
- FSPM-Karten mit Schlüssel (MapTiler, CARTO-Key) und deren Offline-Pakete bleiben außen vor.
- Paket-Notfallkarte (`VfrMultitool.tsx`) überspringt `proxyOnly`-Karten (wirkt ab dem nächsten SDK-Bau; lokal kein
  Typecheck möglich, SDK-Typen fehlen auf dem Mac).

Voraussetzung im Feld: Kacheln über den Tracker sind in Coherent sichtbar (Feldtest v651+). Erst danach Tracker-Build.

Feldtest 20.11.2026 (v654): Kacheln über den Tracker in Coherent sichtbar (`source=tracker-proxy`).
Ausgeliefert mit Tracker v655 Alpha (`docs/Tracker-v655-Release.md`), dazu eindeutiger Kartenspeicher-Schalter.

## 24.11.2026 – Satellit, GAFOR-Sektoren und METAR im EFB-Kartenwetter

Feldtest mit Tracker v660: DWD-Höhenband bleibt mit sichtbaren Wolken performant.
Radar ist sichtbar. Satellit fehlt, der VFR-Index zeigt nur Kacheln und die
Kartenwetterquelle lässt sich nicht auf METAR stellen.

Tracker v661 Alpha mit Host-Assetrevision 66101:

- Der Tracker wandelt die EUMETSAT-Wolkenmaske in transparente PNG-Kacheln um.
  Coherent lädt Wolkenmaske und Infrarot als normale Leaflet-Bildkacheln.
  Das Schnellmenü verwendet DOM-Methoden, die auch in Chrome 49 verfügbar
  sind. Der Standalone-Pfad verwendet weiterhin seinen Canvas.
- Der VFR-Index erhält im Karten-Layermenü GAFOR-Sektoren (DE) und Kacheln.
  Die Sektoren verwenden das gemeinsame Polygon-Dataset und die klassische
  Einstufung für die aktuelle Open-Meteo-Stunde. Der Tracker fragt nur Sektoren
  im sichtbaren Bereich in Gruppen von bis zu 20 Punkten ab. Die Ansicht hat
  zunächst keine Zeitampel und gibt keine amtliche GAFOR-Meldung wieder.
- Die Kartenquelle wechselt zwischen DWD, Open-Meteo und METAR. Die METAR-Ansicht
  zeigt gemeldete Wolkenschichten und Wind an Stationen im Kartenausschnitt.
  Höhenband und Punktwetter behalten ihre eigene Wetterquellenauswahl.

EUMETSAT lieferte beide Bildmodi als gültige 256-Pixel-PNGs. Der lokale
Browsertest bei 440 und 665 CSS-Pixeln deckt beide Satellitenmodi, Radar,
Sektoren, Kacheln, METAR und DWD-Punktwetter ab. Sichtbarkeit und Performance
im echten Coherent sind im nächsten Tracker-Feldtest zu prüfen.

## 24.11.2026 – Wetterquelle für Seitenmenü und Start-/Zieltafel

Lokaler Kandidat mit Host-Assetrevision 66102. Die Tafeln und die Wetteransicht
im Seitenmenü teilen eine Geräteeinstellung für METAR, DWD ICON-EU und
Open-Meteo. DWD verwendet den vorhandenen Profilkachelcache. Open-Meteo
ergänzt im Live-Modus ganze Punkte bei fehlender DWD-Abdeckung. Der Quellenname
wechselt zwischen DWD (Standard), Open-Meteo und METAR. Auch Platz, Flughafen-
Widgets und Punktpopup folgen dieser Auswahl. Die DWD-Zeitsteuerung bündelt
schnell aufeinanderfolgende Tippereignisse, lädt die gewählte UTC-Stunde und
kehrt beim Tipp auf die Uhrzeit zu Live zurück. Kartenlayer und Höhenband
haben weiterhin eigene Bedienelemente.

METAR übernimmt gemeldete Wolkenschichten und die Höhe der niedrigsten
BKN-/OVC-/VV-Schicht. Modellprofile liefern eine geschätzte Wolkenbasis,
DWD zusätzlich das eigene CEILING-Feld. Die Windrose im Seitenmenü
verwendet Wind und, für einen bekannten Flugplatz, die dortige Piste.
Modellereignisse nutzen die WMO-Symbole. Zeitlich und räumlich passende
AWC-SIGMETs erscheinen separat. Hover zeigt die Kurzbeschreibung und
Antippen öffnet die Details. Die Wetteransicht ist damit auch im lokalen
Tracker-Host auswählbar. Abnahme in MSFS Coherent steht noch aus.

Anpassung nach dem lokalen Mobiltest: Ein niedrigeres DWD-CEILING erscheint
allein, falls das Profil die tiefere Schicht überspringt. Eine Wolkenbasis
steht separat, wenn das Profil sie in niedrigerer Höhe auflöst.
Die Briefing-Widgets rahmen Quelle, Werte und Warnungen gemeinsam
ein. Klicks in diesem Rahmen blättern die Briefingseite nicht um. Fehlende
Wolkenhöhen und SIGMETs lassen die entsprechenden Zeilen entfallen.
Der lokale WebKit-Test bei 440 CSS-Pixeln prüft den Fall 18.320/2.440 ft,
eine fehlende Modellbasis, Warnsymbole und das Blättern außerhalb des Widgets.

Wetterkarten und Briefing-Widgets zeigen VFR, MVFR, IFR oder LIFR.
METAR liefert die Stationskategorie. Bei Modellwerten gelten die AWC-Grenzen
für Sichtweite und Ceiling über Grund. Bei ausreichender Sicht und höchstens
50 % Gesamtbedeckung kann das Modell ohne Ceiling eingestuft werden. Fehlt
die Sichtweite oder bleibt das Ceiling unklar, entfällt das Abzeichen.
Die WX- und SIGMET-Symbole zeigen weiterhin einzelne Wetterereignisse.

Beim Stunden- oder Quellenwechsel lädt das Wetter-Seitenmenü die neuen Werte
ohne KI-Aufruf. „Briefing aktualisieren“ startet die Einschätzung manuell für
die gerade angezeigten Daten. Der Prompt nennt die gewählte UTC-Stunde und
kennzeichnet Modellwerte als Prognose und METAR-Werte als Beobachtung. Beim
ersten Öffnen in Live kann die bisherige automatische Einschätzung laufen.

Assetrevision 66103: Das Punktpopup behält seine kompakte Typografie auch
im Papier-Theme. Die Papier-Windrose mit gezeichneter Piste erscheint auf
der Start- und Zieltafel für Modellwetter und METAR. Beim Stundenwechsel
bleiben die vorhandenen Werte während des Abrufs sichtbar. Im Punktpopup
werden Karte und Höhenband gezielt am Wetterinhalt aktualisiert.

Assetrevision 66104: Wetterfelder markieren laufende Abrufe an der Uhrzeit
bzw. an der Quelle. Die Windrose übernimmt die quadratische Größe des
SVG. Der lokale Webserver bevorzugt den geteilten DWD-Kachelcache und
fragt fehlende Punkte beim lokalen DWD-Dienst ab. Satellit verwendet die
kleineren produktspezifischen EUMETView-WMS-Endpunkte. Die Webapp kann
bei vorübergehend fehlenden Metadaten das WMS-Standardbild anzeigen.
Bei einem fehlgeschlagenen Abruf wird nach einer Minute erneut geprüft.

Assetrevision 66105: In Punktwetter, Flugplatz und Briefing steht der
MSL-/AGL-Schalter direkt am Höhenwert. Der gewählte Bezug gilt für alle
Wetterkarten. Höhen mit nur einem Bezug behalten ihre vorhandene Einheit.
Fehlt die Sichtweite, kann das Ceiling eine obere Flugwetterkategorie
bestimmen, die als Grenze erscheint. Ein VFR-Abzeichen setzt weiterhin
eine bekannte Sichtweite voraus.

Assetrevision 66106: Das Wetter-Seitenmenü im EFB nutzt dieselbe Ansicht
wie die Webapp. Es übernimmt die Tracker-Route und aktualisiert die offene
Wetterseite bei einem Routenwechsel oder sobald der DWD-Abruf verfügbar
ist. Der Hauptbutton und die Favoriten bilden gemeinsam eine Tab-Leiste
in der Mitte der sichtbaren Karte. Der EFB-Host setzt nur noch die
Schubladenbreite. Eine Änderung des Community-Pakets ist dafür nicht nötig.

25.11.2026: Der EFB-Host verwendet für die Wetterkarten eine feste helle Farbe,
da Coherent GT das `color-mix()` des Weblayouts nicht berechnet. Bei der
Vektorkarte bestimmt weiterhin der Renderer-Status des laufenden Trackers,
ob „VFR Vektor (OSM, über Desktop-App)“ angeboten wird.

25.11.2026: Das separate OpenAIP-Overlay zeichnet Lufträume, Flugplätze,
Funkfeuer und Meldepunkte. Das EFB nutzt Leaflet-SVG, die gemeinsamen
Darstellungseinstellungen, Farbfelder und Schrittschalter. Der Tracker
lädt Lufträume ab Zoom 7, Flugplätze ab Zoom 8 sowie Funkfeuer und
OpenAIP-Meldepunkte ab Zoom 9. Weite Ausschnitte werden in begrenzte
Regionen aufgeteilt. Die Flugplatzdatenbank ergänzt fehlende Plätze.
Die mitgelieferten open-flightmaps-Meldepunkte haben Vorrang vor nahen
OpenAIP-Treffern.

Das EFB übernimmt die Nahbereichsautomatik der Webapp. Standardmäßig
zeigen Zoom 12 bis 14 die Aero-Kacheln, ab Zoom 15 wieder das OpenAIP-
Overlay. Die Automatik lässt sich abschalten und ihre Startzoomstufe
ändern. Automatisch eingefügte Kacheln ändern die manuelle Aero-Auswahl
nicht. Luftraumwarnungen verwenden weiterhin ihre bisherigen Daten und
Farben. Die Prüfung im Simulator steht aus.

04.12.2026: Das Intercom-Fenster im EFB bekommt wie die Webapp das Textfeld
„Rede mit dem Passagier …“ (User-Entscheidung: einheitlich, trotz Tippen im
Cockpit). Es erscheint nur, wenn der Tracker `paxFreeQuestion` meldet, und
sendet `pax_free_question` über die bestehende Intent-Warteschlange.
Tastatur- und Zeigerereignisse im Feld werden nicht an Karte oder Simulator
weitergereicht. Ob MSFS 2024 Tastatureingaben im EFB-iframe an das Feld
gibt, ist im Simulator noch zu prüfen (gleiche Lage wie die Kartensuche).

### 13.12.2026 – Gemeinsame Flugideen im Web-Hauptmenü

Die zusätzliche Fähigkeit `companion.ideas.v1` wird nur im Web-Relay-Handshake veröffentlicht. Abruf und Verwerfen verwenden die adressierte Companion-Anfrage mit Pilot-PIN, aktivem Profil und passender Revision. Es gibt keinen neuen lokalen EFB-Endpunkt. Auf die Karte kommt erst der ausdrücklich übernommene Freiflug über den bestehenden Direct-To-Weg. [Ablauf und Grenzen](Flight%20Companions.md)

### 30.12.2026 – SAR als freie Suche (nicht ausgerollt)

Das EFB-Paket bleibt unverändert. Die Suchknöpfe kommen als fertige Einträge mit `key` und `payload` im `paxMenu` und nutzen die vorhandene Knopfliste; jeder Eintrag braucht einen eigenen `key`, weil der Host den Inhalt beim Anlegen festhält. Die Karte (`mission-fire-search-map.js`) zeichnet Sektoren, Abdeckung, eigenen Verdacht und geprüfte Stellen aus `poiTask.sarSearch.searchArea`; die übersetzte Kopie in `efb-web-assets` ist erzeugt. Darstellung im Simulator ist noch nicht geprüft.
