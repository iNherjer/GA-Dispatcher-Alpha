# Intercom-Testprotokoll (6 feste Sätze)

Stand 07.12.2026, ab Desktop 1.7.14 / Tracker v686. Ziel: Erkennung und Passagier-Antwort über Versionen und
Modelle vergleichbar machen. Jeder Satz wird wortgleich gesprochen; die Auswertung vergleicht `-erkannt.txt`
mit der Vorlage.

## Vorbereitung

- Hilfe & Diagnose: „Intercom-Aufnahmen speichern“ an.
- Kein Mikrofontest während eines Durchgangs.
- Uhrzeit von Start und Ende jedes Durchgangs merken (grob reicht).

## Die 6 Sätze

| # | Satz (genau so sprechen) | Prüft |
|---|---|---|
| S1 | Test eins zwei drei, kannst du mich hören? | Satzanfang, Zahlwörter |
| S2 | Wann sollten wir ungefähr da sein? | Standardfrage, Pax soll ETA nennen, nicht zurückfragen |
| S3 | Sollen wir davor noch was essen? | kleines Wort in der Mitte („davor“) |
| S4 | Wir steigen jetzt auf dreitausend Fuß. | Zahl, Fliegersprache, Aussage statt Frage |
| S5 | Siehst du da vorne links den Kirchturm? | Richtung, Landschaftswort |
| S6 | Okay, danke. | sehr kurz, leise am Ende |

## Ablauf je Durchgang

1. Ein Aufwärmsatz (zählt nicht), z. B. „Hallo“.
2. S1–S6 der Reihe nach, jeweils **nach dem Rauschen** beginnen, normal laut, **mindestens 5 s Pause**
   (bis der Passagier fertig ist).
3. Durchgänge: **A** Standard + „Immer Flash-Lite“ · **B** Standard + „Nach Intercom-Modell“ · **C** Qualität.
   Umschalten geht ohne Neustart (ab v686).

## Auswertung (Testsystem-Sitzung)

Je Satz und Durchgang: erkannter Text, Wortfehler (falsch/fehlend/zusätzlich) gegen die Vorlage, Satzanfang
vollständig ja/nein, Erkennungsmodell und -zeit (`PAX_STT`), Gesamtzeit (`PAX_SPEECH ms`), cold/micWaitMs,
rawPeakDb, Null-Blöcke in der Rohaufnahme, Beginn der Pax-Antwort (`VOICE_TEXT`) und ob sie zur Frage passt
(S2 Ankunftszeit, S3 Essen, S4 Steigflug/Höhe, S5 Kirchturm; S1 Funkcheck; S6 kurze Erwiderung oder nichts).
Zusammenfassung je Durchgang: Wortfehlerquote, Anzahl abgeschnittener Anfänge, Anzahl Rückfragen des Pax.

## Aufnahmen für den Erkennungsvergleich (Umbauplan §23.12)

Zurzeit für das Testsystem mit dem Logi-USB-Headset. Voicemeeter und CLS-60 folgen am Sim-PC.
Dauer etwa 5 Minuten. Es zählt nur die Aufnahme. Der Tracker muss laufen, ein Flug ist nicht nötig.

1. Intercom an, Mikrofon „Logi USB Headset“ gewählt, Pegel automatisch, eine Intercom-Taste belegt.
   Hilfe & Diagnose: „Intercom-Aufnahmen speichern“ an.
2. Die 10 Sätze der Reihe nach, je Satz einmal die Taste. Nach dem Rauschen sprechen, normal wie im Flug, und
   erst loslassen, wenn der Satz zu Ende ist. Läuft ein Flug, vor dem nächsten Satz die Antwort abwarten.
3. **Durchgang ruhig:** ohne Nebengeräusch. **Durchgang laut:** mit Cockpitgeräusch aus einem Lautsprecher im Raum.
   Ton nur im Kopfhörer kommt kaum ins Mikrofon und zählt nicht als laut.
4. Versprochen? Satz wiederholen und notieren, welcher doppelt ist. „Zu kurz“ gemeldet? Auch notieren
   (davon gibt es keine Datei).
5. Den Ordner `intercom-aufnahmen` lokal auf den Entwicklungsrechner kopieren (nach `analysis/`, nie ins Repo).

1. Ja.
2. Nein.
3. Ja, mach das.
4. Nein, lass mal.
5. Okay, danke.
6. Wir steigen jetzt auf dreitausend Fuß.
7. Stell bitte eins eins acht komma drei ein.
8. Wie weit ist es noch bis Friedrichshafen?
9. Flieg mit mir nach Tettnang zum Essen.
10. Siehst du da vorne links den Kirchturm?

Ohne Tracker am Mac: `node tools/intercom-pruefstand/server.cjs`, dann `http://localhost:8912` (dieselben Sätze, Vorlage
entsteht von selbst in `analysis/intercom-pruefstand/<Tag>/`).

Auswertung: `node tools/intercom-stt-compare.cjs --dir ORDNER --reference vorlage.tsv --variants heute --dry`
prüft zuerst Zuordnung und Pegel ohne Abruf. Aufbau der Vorlage steht im Kopf des Werkzeugs.
Für freie Aufnahmen ohne feste Sätze legt `--dir ORDNER --list` eine Seite zum Anhören und Berichtigen an.
