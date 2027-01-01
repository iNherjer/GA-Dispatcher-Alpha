# Brandwache-Sichtprobe

Klärt, was kein Test belegen kann: ab wann Rauch zu sehen ist, ob er mit dem Wind zieht, ob er weit weg stehen bleibt und ob ein Stufenwechsel ohne Lücke aussieht.

## Ablauf (rund 25 Minuten)

Voraussetzung: Rechner mit MSFS 2024, dieses Projekt mit den Änderungen des Zweigs, Node und einmal `npm install` in `ga-tracker-client`. Tracker und Mission sind nicht nötig. Im Sim klares Wetter und rund 10 kt Wind einstellen.

1. Flugzeug an einem Platz mit freiem Land in Startrichtung abstellen, Nase in diese Richtung.
2. Zuerst die Modellliste:

   ```bash
   node ga-tracker-client/brand-sichtprobe.js --modelle
   ```

3. Dann aufbauen:

   ```bash
   node ga-tracker-client/brand-sichtprobe.js
   ```

   Voraus stehen: Feuerwehrfahrzeug bei 1,5 NM, harmlose Stelle mit Person bei 2,5 NM, bei 8 NM drei Rauchstellen: links wenig Rauch, Mitte viel Rauch, rechts mit Flammen. Jede Zeile muss mit `STEHT` beginnen.
4. Losfliegen und auf die drei Rauchstellen zu. Sobald eine zu sehen ist, `1`, `2` oder `3` und die Eingabetaste drücken. Das Programm schreibt Entfernung, Höhe und Wind dazu. Siehst du alle drei schon am Start, mit `--nm 15` wiederholen.
5. In der Nähe ansehen: Zieht der Rauch in die angezeigte Richtung? Steht er am Boden?
6. `w` setzt 2 NM voraus eine Wechselstelle. Jedes weitere `w` ändert sie: wenig, viel, mit Flammen, viel, wenig, weg. Dabei auf Lücken und Sprünge achten.
7. 10 bis 15 NM wegfliegen, `p` drücken, zurückfliegen. `p` liest alle Objekte erneut. Steht in einer Zeile `result=unreadable`, war das Objekt weg und wurde ersetzt.
8. `e` entfernt alles und beendet das Programm.

Alles Ausgegebene steht auch in `brand-sichtprobe-ergebnis.txt`. Andere Modelle lassen sich direkt vergleichen:

```bash
node ga-tracker-client/brand-sichtprobe.js --rauch VO_Smoke_R1_115_Black --flammen VO_Fire_R1_150
```

## Zum Ausfüllen

| Was | Sichtbar ab | Wirkt richtig? |
|---|---|---|
| Stufe 1, wenig Rauch | | |
| Stufe 2, viel Rauch | | |
| Stufe 3, mit Flammen | | |
| Harmlose Stelle: Rauch / Person | | |
| Feuerwehrfahrzeug | | |

| Frage | Antwort |
|---|---|
| Sind die drei Stufen klar zu unterscheiden? | |
| Zieht der Rauch mit dem Wind? | |
| Bleibt er stehen, wenn du weit weg bist? | |
| Ist beim Wechsel eine Lücke oder ein Sprung zu sehen? | |
| Steht das Fahrzeug ruhig und gerade neben dem Rauch? | |

Steht überall `FEHLT` mit `unreadable`, lässt der Sim sich bei Rauch nicht zurücklesen. Dann muss die Prüfregel geändert werden, bitte die Ergebnisdatei aufheben.
