# SAR-Sichtprobe

Klärt zwei Dinge, die kein Test belegen kann: Welche Modelle hat der Rechner, und ab welcher Entfernung ist ein Suchziel aus normaler Höhe zu erkennen?

## Ablauf (rund 20 Minuten)

Voraussetzung: Rechner mit MSFS 2024, dieses Projekt mit den Änderungen des Zweigs, Node und einmal `npm install` in `ga-tracker-client`. Tracker und Mission sind nicht nötig.

1. Flugzeug an einem Platz mit freiem Land in Startrichtung abstellen, Nase in diese Richtung.
2. Im Projektordner starten:

   ```bash
   node ga-tracker-client/sar-sichtprobe.js
   ```

   Das Skript listet zuerst die Modelle auf (ja/nein). Dann stehen voraus: Fahrzeug bei 1,5 NM, Person bei 2,5 NM, Wrack bei 3,5 NM, jeweils mit Begleitobjekten. Die Koordinaten stehen im Fenster.
3. Losfliegen und in 1.000 ft über Grund auf jede Gruppe zu. Notieren, ab welcher Entfernung etwas auffällt und ab wann klar ist, was es ist. Danach in 2.000 ft und in 3.000 ft wiederholen.
4. Eingabetaste im Fenster entfernt alles wieder.
5. Boot getrennt prüfen: vor einem See mit der Nase zum Wasser abstellen, `--erstes-nm` auf die Entfernung zur Wassermitte setzen:

   ```bash
   node ga-tracker-client/sar-sichtprobe.js --nur boot --erstes-nm 1
   ```

Nur die Modellliste, ohne Aufbau:

```bash
node ga-tracker-client/sar-sichtprobe.js --modelle
```

Alles Ausgegebene steht auch in `sar-sichtprobe-ergebnis.txt`.

## Zum Ausfüllen

| Ziel | Fällt auf ab (1.000 / 2.000 / 3.000 ft) | Klar erkannt ab | Steht richtig am Boden? | Taugt als Hauptziel? |
|---|---|---|---|---|
| Fahrzeug, Person, Kiste | | | | |
| Person, Zelt, Kiste | | | | |
| Wrack, zwei Trümmerteile | | | | |
| Boot, Rettungsinsel | | | | |

Die Entfernungen werden zu den Erkennungsweiten des Suchkerns. Was aus normaler Höhe nicht zu sehen ist, wird kein Hauptziel.

## Stand der Modelle vor der Probe

| Ziel | Erste Wahl | Sicher in der Grundausstattung |
|---|---|---|
| Fahrzeug | `Microsoft_Car_EUR_01` bis `04` | ja, bestätigt |
| Person | `mmh_HikerRescue`, `mmh_SkierRescue`, `mmh_ArcticRescue` | erste Wahl unbestätigt, danach bestätigte `Tarmac_*`-Personen |
| Wrack | Cessna 172 und andere Flugzeuge, alle intakt | **nicht bestätigt**, kein sicherer Rückfall |
| Boot | `boat01`, `boat02` | unbestätigt, danach bestätigt `LifeRaft` |
| Zelt | `LFPB_AS_Tent_*` | unbestätigt, danach Palette oder Karton |
| Kleinteile, Trümmer | `Cardboard`, `Pallet01_*`, `Log_01` | Karton und Paletten bestätigt |

„Bestätigt“ heißt: steht als geprüft in `data/mission-scene-asset-strategy.md`.
