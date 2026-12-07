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
