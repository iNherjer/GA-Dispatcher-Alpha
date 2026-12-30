# Personen auf `SimObjects/Humans` umstellen – Plan und Auftrag für den SDK-Agenten

Stand 31.12.2026 · Planung. Start, sobald das neue Set des 3D-Artists da ist.
User-Entscheidung 30.12.2026: Alle Personen liegen künftig unter `Humans`. Ziel ist, alles
zu nutzen, was die Modelle mitbringen, zum Beispiel mehrere Stand-Animationen.
User-Entscheidungen 31.12.2026: Der alte Asset-Publisher wird nicht mehr benutzt, das Pack entsteht nach
dem Fahrplan in Abschnitt 4. Der Weihnachtsmann bleibt vorerst draußen. Die Cosplay-Frau kommt in
eine Kategorie `special`, die noch keine Mission benutzt.
Das Pack behält einen gemeinsamen Kanal für Alpha und Stable. **Bedingung: Bei Stable-Nutzern darf nichts
kaputtgehen.** Neue Figuren nutzt zuerst nur Alpha, Tracker und Web-App für Stable bleiben, wie sie sind.

Grundlagen: [SDK Handoff](Person%20Asset%20SDK%20Handoff.md) (Katalogfelder, Abnahme, Release),
`HOMEBASE-INTEGRATION-ANIMIERTE-FIGUREN.md` (Bewegung, liegt am SDK-PC im Publisher-Ordner).
Dieser Plan ersetzt im Handoff nur die Ablage aus Abschnitt 5 und erweitert den Release-Ablauf.

## 1. Was feststeht und was nicht

Belegt:

- Die 5 Figuren im Pack 0.6.27 tragen schon `category = Human`. Die Wanderin lief als Testpaket
  unter `Humans` und im Pack unter `Misc`, beide Male mit bestandener Abnahme.
- Im Code belegt: Tracker v631, v666 und der aktuelle Stand verlangen `SimObjects/Misc` nur für die 32 fest
  eingebauten Objekte. Personen stehen nicht in dieser Liste. Nachgerechnet mit dem Dateiindex
  von 0.6.27: Personen nach `Humans` verschoben, fehlende Pflichtdateien = 0.
- Das neue Pack braucht damit keinen neuen Tracker. Durchgespielt am 31.12.2026 mit dem echten Code von v666 und
  dem aktuellen Stand, Platzhalterdateien in der Struktur von 0.6.27: Update auf ein nachgestelltes 0.6.28
  (Personen unter `Humans`, drei Titel in einem Ordner, neue Katalogfelder) läuft, das Pack gilt als vollständig,
  alle 49 bisherigen Katalogeinträge bleiben gleich, alte `Misc`-Personenordner sind weg, ein Neustart erkennt alles.
  Offen ist die Probe mit echten Modellen unter Windows und im Sim.
- Die Stable-Web-App hat eine eigene Figurenliste mit den 5 bisherigen Titeln. Missionen dort wählen keine neue Figur.
- Fest auf `Misc` stehen der alte Publisher und `tools/release-homebase-pack.mjs`.
- Die Rohquellen aller 49 Objekte aus 0.6.27 liegen vollständig im Repo (`homebase/assets/source`), der
  Katalog in `homebase/assets/catalog.json`. Der Publisher wird dafür nicht gebraucht.
- Die Tracker laden nur das Gesamt-ZIP. Die 49 Einzelarchive, die der Publisher erzeugt, liest keiner.

Offen:

- **Nicht belegt ist, dass der Ordnername allein mehr Animationen freischaltet.** Nach
  bisherigem Stand zählen `category = Human`, die Clips im Modell und die Modell-XML.
  Mehrere Stand-Animationen brauchen deshalb Arbeit an der XML (Abschnitt 5).
- Ob Farbvarianten über `texture=` mit gemeinsamem Modell sauber laden (Abschnitt 3, Test B).

## 2. Zielbild

```
SimObjects/
├── Misc/     Hangars, Ausstattung, Fracht: unverändert
└── Humans/
    └── tw-pod-worker-m/
        ├── sim.cfg                       ein [fltsim.N] je Titel
        ├── model/                        ein Modell, 3 LODs, Clips inkl. locomotion
        ├── texture.tw-pod-worker-m-01/
        ├── texture.tw-pod-worker-m-02/
        └── texture.tw-pod-worker-m-03/
```

- Ein Ordner je Modell, Farbvarianten teilen ihn. Jeder Titel hat einen eigenen Katalogeintrag.
- **Keys und Titel der 5 vorhandenen Figuren bleiben gleich.** Ihre alten `Misc`-Ordner entfallen
  im selben Pack, sonst gibt es doppelte Titel.
- `sim.cfg`: `category = Human`, dazu `max_speed_knots`, Beschleunigung, Bremsung und
  `[WAYPOINT]` wie bei `tw-pod-worker-m` in 0.6.27.

Neue Katalogfelder:

| Feld | Bedeutung |
|---|---|
| `simObjectRoot` | `Humans` oder `Misc`. Fehlt es, gilt `Misc` |
| `variantOf` | bei Farbvarianten der Key der Grundfigur, sonst weglassen |
| `person.idles` | Liste der eingebauten Stand-Animationen |

## 3. Schritt 1: Kleiner Vorabtest

Vor dem Umbau, als eigenes Testpaket. Vorher das Paket des Artists und andere Pakete mit
denselben Titeln aus dem Community-Ordner nehmen.

- **A – Ordner:** Arbeiter 01 unverändert aus 0.6.27, einmal unter `Misc`, einmal unter
  `Humans`, nacheinander. Spawn, 12 m Gang, Halt, Entfernen vergleichen.
- **B – Varianten:** Arbeiter 01 bis 03 mit einem Modell und drei Texturordnern. Alle drei
  gleichzeitig zeigen. Jede muss ihre eigene Textur haben, auch in LOD01 und LOD02.
- **C – SDK-Nachschlag:** Die Beispiele zur `sim.cfg` im SDK zeigen Menschen mit `animation=` je
  Eintrag. Kurz prüfen, ob das für eigene Figuren nutzbar ist. Den bewährten
  `locomotion`-Ablauf deswegen nicht ersetzen.

Scheitert B, bekommt jede Variante einen eigenen Ordner unter `Humans`. Der Rest gilt weiter.

## 4. Schritt 2: Pack ohne Publisher bauen

Der Publisher hat drei Dinge vermischt: Quellen verwalten, SDK aufrufen, veröffentlichen. Quellen
und Katalog leben künftig nur im Repo, veröffentlicht wird von Hand nach Freigabe. Übrig bleibt ein
kleines Skript, `tools/build-homebase-pack.mjs`, ohne Oberfläche und ohne Git- oder GitHub-Zugriff. Der
Integrations-Agent schreibt es, der SDK-Agent führt es am PC aus.

**Warum nicht ganz von Hand:** Der Tracker vergleicht jede Datei mit Größe und SHA-256 und lehnt das Pack bei
einer einzigen Abweichung ab. Rund 500 Prüfsummen soll niemand frei zusammenstellen.

### Zuerst: den Publisher-Ordner am PC sichern

`C:\RohDaten\VFR-Multitool-Homebase-Asset-Publisher` **nicht löschen**. Dort liegen auch Dinge, die weiter
gebraucht werden: `asset-tools` (Blender-Skripte und Testskripte), Masterdateien und alte Releases.

1. Quellen und Katalog dort mit `homebase/assets/source` und `catalog.json` im Repo vergleichen. Unterschiede melden.
2. `publisher-core.mjs` mit der Repo-Kopie v0.4.0 vergleichen. Neuere Prüfungen auflisten, damit sie ins Skript kommen.
3. Personen- und Testskripte aus `asset-tools` nach `tools/homebase-person-pipeline/` im Repo übernehmen.
   Das Repo ist öffentlich: vorher Benutzerpfade und Namen entfernen. Große Masterdateien bleiben am PC,
   ihr Ort und ihre Prüfsumme gehören in die Rückmeldung.

### Fahrplan für jeden Pack-Bau

| Nr. | Schritt | Wer |
|---|---|---|
| 1 | Frisches `origin/main`, eigener Worktree, Branch `staging/homebase-assets-<version>` | SDK-Agent |
| 2 | Quellen und Katalog ändern, Version in `catalog.json` erhöhen | SDK-Agent |
| 3 | `check`: Quellen gegen Katalog prüfen | Skript |
| 4 | Simulator beenden. `build`: SDK-Projekt erzeugen, `fspackagetool.exe` starten, Ergebnis prüfen | Skript |
| 5 | Pack in den Community-Ordner, Abnahme im Sim (Abschnitt 6) | SDK-Agent, User |
| 6 | `index`: Gesamt-ZIP und `package-index.json` schreiben | Skript |
| 7 | Branch pushen, GitHub-Release als **Entwurf** mit ZIP und Index | SDK-Agent |
| 8 | Nach OK des Users: Release veröffentlichen, dann `release-homebase-pack.mjs` | Integrations-Agent |
| 9 | Nach OK des Users: `--write-channel`, Commit, Push | Integrations-Agent |

Das Prüfskript lädt das veröffentlichte Release, deshalb Schritt 8 vor 9. Bis zum Kanal bekommt niemand das Update.

### Was das Skript können muss

- **`check`:** Jeder Katalogtitel steht in der `sim.cfg` seines Ordners und jeder `title` im Katalog. Kein Titel
  doppelt, kein Ordner ohne Eintrag. glTF und Puffer vollständig und Rohmodell statt SDK-Ausgabe.
  Clipnamen in der XML gibt es im Modell (das hätte die Fehler dieser Lieferung gefunden). Variablen für
  Tore und Licht stehen in der XML.
- **`build`:** Eine SDK-Baugruppe je **Ordner**, Pfad aus `simObjectRoot`. Kollisionsmodell der Halle
  (`ModelLib`) wie bisher. Bau in einem kurzen Pfad, weil der SDK-Compiler an tiefen Windows-Pfaden scheitert.
  Bei laufendem Simulator abbrechen. Danach `_RPTErrors.xml`, `manifest.json`, `layout.json` und die
  kompilierten Modelle prüfen. Der Rückgabewert allein genügt nicht.
- **`index`:** Gleiches Format wie `homebase/assets/releases/0.6.27/package-index.json`, damit alte Tracker es
  lesen. Einzelarchive entfallen. `changedAssets` und `removedAssets` gegen das Pack im Stable-Kanal rechnen.
- SDK-Pfad als Parameter, keine festen Benutzerpfade.

**Probe vor dem ersten neuen Pack:** 0.6.27 aus dem Repo mit dem neuen Skript bauen und mit dem veröffentlichten
Index vergleichen. Dateiliste, Katalogfelder und Titel müssen gleich sein. Ob das SDK bei gleichem Eingang
bytegleiche Dateien liefert, ist nicht bekannt. Abweichende Prüfsummen deshalb melden und erklären.

Erst wenn 0.6.28 so veröffentlicht ist, fliegt die alte Publisher-Kopie aus dem Repo (22 Dateien unter `tools/`).
Sie bleibt in der Git-Historie.

## 5. Schritt 3: Figuren aufbereiten

Das neue Set zuerst mit dieser Liste (Lieferung vom 30.12.2026, 20 Titel) abgleichen:

| Modell | Titel | Stand |
|---|---|---|
| Wanderin | `hiker-f-01` bis `-03` | 01 im Pack, 02/03 neu |
| Wanderer | `hiker-m-01` bis `-03` | 01 im Pack, 02/03 neu |
| Freizeitmann | `casual-m-01` bis `-03` | 01 im Pack, 02/03 neu |
| Arbeiter | `worker-m-01` bis `-03` | 01 im Pack, 02/03 neu |
| Patient | `patient-m-01` | im Pack |
| Fluglehrer | `instructor-m-01` bis `-03` | neues Modell |
| Freizeitfrau | `casual-w-01` bis `-03` | neues Modell |
| Cosplay-Frau | `cosplay-w-01` | neues Modell, Look `special`, keine Missionen |
| Weihnachtsmann | `santa-m-01` | **nicht ins Pack** (nur `dance_04`, kein Gang) |

Alle Titel mit Präfix `tw-pod-`.

1. **Eingang prüfen.** Bekannte Fehler: Fluglehrer und Cosplay-Frau sprechen im Stand `look_around`
   an, das es dort nicht gibt (richtig `standing_relax` bzw. `idle`). Beim Freizeitmann verlangt die XML
   `locomotion`, der Clip fehlt im Export.
2. **Vorhandene 5 Modelle aus dem Pack behalten.** Nur übernehmen, was der Artist wirklich geändert hat.
   Die gelieferten Rohmodelle nicht über die aufbereiteten kopieren.
3. **Neue Modelle:** `locomotion` je Figur mit `prepare-tumbleweed-person.py` erzeugen, Schrittstrecke
   und Fußkontakte je Figur messen, drei LODs mit gleichen Clips.
4. **Mehrere Stand-Animationen:** Der Generator nimmt alle geeigneten Clips auf. Die XML wählt am
   Ende eines Durchlaufs zufällig den nächsten. Bedingungen:
   - Füße bleiben am Boden, Übergänge ohne Sprung.
   - Losgehen klappt aus jedem Stand, mit den bisherigen Schwellen.
   - Zwei gleiche Figuren nebeneinander bewegen sich nicht im Gleichtakt.
   - Alle Clips stecken in allen LODs. Genutzte Clips stehen in `person.clips` und `person.idles`.
5. **Steckbrief** je Titel (`person-appearance.json`, ein Eintrag je Variante). Die Farben in der
   Beschreibung müssen zur jeweiligen Textur passen.
6. **Cosplay-Frau:** `appearance.look = "special"` und `missionSpawnable: false`. Der Schalter hält sie aus der
   Missionsliste, der Look allein reicht nicht: Ohne Wunsch-Look darf die Figurenwahl jede gelistete Figur nehmen.
   Ansonsten wird sie wie alle anderen aufbereitet und abgenommen.

**Später, nicht in diesem Pack:** gezielte Haltungen auf Zuruf (winken, sitzen, tanzen). Naheliegend ist
derselbe Weg wie bei Toren und Licht, eine Variable je Objekt (`L:1:VFR_HOMEBASE_…`). Dafür braucht es
Tracker-Arbeit und einen Plan, wann welche Haltung passt. Der Agent notiert nur, welche Clips sich eignen.

## 6. Schritt 4: Bauen und abnehmen

Vorgeschlagene Version 0.6.28.

1. SDK-Bau mit leerem Fehlerbericht. Dateien, LODs, Clips und `layout.json` prüfen.
2. Im fertigen Paket: keine Person unter `Misc`, kein Titel doppelt, alle übrigen Objekte weiter unter `Misc`.
3. Abnahme nach Handoff Abschnitt 6: je Modell voller Lauf bei 1,5 / 2,5 / 3 kt. Je Farbvariante Spawn,
   Textur in allen LODs und ein Lauf.
4. Zusätzlich je Modell mindestens zwei Minuten Stand ansehen: Wechsel, Füße, kein Einfrieren.
5. Hangar und Reisekoffer spawnen weiter.
6. **Update von 0.6.27, Pflicht vor der Freigabe:** mit dem Stable-Tracker v666 und dem aktuellen Alpha-Tracker über einen Testkanal
   (`VFR_HOMEBASE_ASSET_CHANNEL_URL`). Danach muss das Pack als vollständig gelten und die
   Wanderin als Homebase-Mitarbeiterin und als Passagierin erscheinen. Mit v666 zusätzlich alle 5 bisherigen
   Figuren spawnen und gehen lassen, dazu Tore, Licht und Kollision der Halle. Der gemeinsame Kanal bietet das
   Pack sofort allen an, deshalb gibt es hier keine Abkürzung.
7. Paketgröße nennen (0.6.27: rund 105 MB als ZIP). Jede Textur belegt gebaut rund 11 MB.

## 7. Was der Integrations-Agent macht (Mac)

Vor dem Pack-Release nötig:

- Figurenliste der Alpha-Web-App (`data/mission-person-assets.js`): Klären, was passiert, wenn sie eine neue Figur
  wählt, beim Nutzer aber noch 0.6.27 installiert ist (das Update muss er selbst bestätigen). Neue Figuren erst
  wählen, wenn sie installiert sind, sonst Ersatzfigur.
- `tools/release-homebase-pack.mjs`: `simObjectRoot`, mehrere Titel je `sim.cfg`, Steckbriefpfad,
  Prüfung auf doppelte Titel. Tests dazu.
- `tools/build-homebase-pack.mjs` nach Abschnitt 4, mit Selbsttest: ein Ordner mit drei Titeln, `Misc` und `Humans` gemischt.
- Look `special` in `data/mission-person-vocabulary.json`, Handoff und Artist-Briefing aufnehmen (User-Freigabe
  31.12.2026). Er darf nicht in die Look-Liste gelangen, die die Missions-KI zur Auswahl bekommt. Dazu ein Test,
  dass keine Mission eine `special`-Figur wählt.
- Handoff Abschnitt 5 und 7, `homebase-asset-delivery.md` und Personenplan nachziehen (Ablage, Bau ohne Publisher).
- Figurenwahl: Farbvarianten einer Figur nicht zusammen in eine Gruppe setzen und Modelle mit drei Farben
  nicht dreimal so oft wählen (`variantOf`). Betrifft alle Missionsarten, daher Vorschlag vorab an den User.

Mit einem späteren Tracker, kein Hindernis für das Pack:

- Installationsprüfung liest die Pfade aus dem Paketindex statt fest `Misc`, und zwar an allen drei
  Stellen (`homebase-asset-updater.js`, `homebase-package-service.js`, `homebase-self-test.js`).
  Fehlt `simObjectRoot`, gilt `Misc`, damit alte Packs weiter gehen.
- Personen mitprüfen. Heute fällt eine fehlende Figur bei dieser Prüfung nicht auf.

## 8. Reihenfolge und Freigaben

1. Neues Set kommt an, Abgleich mit Abschnitt 5.
2. SDK-Agent: Vorabtest (Schritt 1), Ergebnis melden. **Halt.**
3. SDK-Agent: Publisher-Ordner sichern und vergleichen. Integrations-Agent: Bau- und Prüfskript.
   Probe mit 0.6.27, dann Figuren.
4. SDK-Agent: Bau, Abnahme, Staging-Branch, Release-**Entwurf** mit Tag `homebase-assets-v0.6.28`.
   `stable.json` nicht ändern.
5. Integrations-Agent prüft. **Veröffentlichung und Kanal erst nach OK des Users.**
6. Tracker-Umbau als eigener Schritt, zuerst nur Alpha, Build und Release wieder nur nach OK.

Rückweg vor der Freigabe: Pack 0.6.27 am PC aufheben. Danach nur mit
neuer, höherer Version zurück, weil der Tracker Updates an der Versionsnummer erkennt.

## 9. Entscheidungen des Users (31.12.2026)

- **Weihnachtsmann:** vorerst nicht ins Pack.
- **Cosplay-Frau:** Kategorie `special`, wird noch von keiner Mission benutzt.
- **Kanal:** ein Pack für alle, solange bei Stable nichts kaputtgeht.
- **Publisher:** wird abgelöst, Bau nach Fahrplan in Abschnitt 4.

## 10. Rückmeldung des SDK-Agenten

Ergebnis der Tests A bis C, Vergleich des Publisher-Ordners mit dem Repo, Ergebnis der Probe mit 0.6.27, Tabelle je Figur (Clips, Stand-Animationen,
Maße, Schrittstrecke, Tempi, LODs), Abnahmeprotokolle, Paketgröße, offene Punkte.
