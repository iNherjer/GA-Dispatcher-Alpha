# Geplante Aufgaben des Pax (Erinnerungen)

Stand 10.12.2026, ab Tracker v705 (noch nicht ausgeliefert). User-Wunsch vom 10.12.2026.
Luftraum-Infos kommen nur auf Nachfrage: Ohne Auftrag meldet der Pax keine Lufträume.

## Was der Pilot sagen kann

- „Erinner mich in 5 Minuten, den Tank zu wechseln.“ → Zeit, läuft in Sim-Zeit (Pause zählt nicht).
- „Sag mir Bescheid, wenn wir an Wegpunkt 1 sind“ / „am nächsten Wegpunkt“ → Wegpunkt der Route (wie im EFB, 1 = erster nach dem Start).
- „Sag mir 10 NM vor dem Ziel …“ / „kurz vor der Landung“ (= 5 NM) → Entfernung zum Ziel.
- „Sag Bescheid, bevor wir in einen Luftraum fliegen“ / „… in eine Kontrollzone“, „jedes Mal …“ → Luftraum-Vorausschau.
- Kombiniert: „… dann die Frequenz des Ziels“ → beim Auslösen schaut der Pax frisch in die Funk-Liste.
- „Was hast du dir gemerkt?“ (DEINE ERINNERUNGEN im Prompt), „Vergiss das mit dem Tank“ (cancel_reminder).

Höchstens 5 offene Erinnerungen. Sie gelten für einen Missionslauf und überstehen einen Tracker-Neustart.

## Ablauf

1. Freie Intercom-Frage: Die KI wählt `set_reminder` und schreibt den Auslöser in eine feste Kurzform
   `[AKTION: set_reminder; wann=<zeit:5 | wegpunkt:1 | wegpunkt:naechster | ziel:10 | landung | luftraum:alle|ctr,c,d,tmz,rmz,sperr,gefahr>; was=…; nachschauen=funk; immer=ja]`.
   Regel: `mission-pax-reminder-core.js` (`actionRule`), ohne Beispielsätze.
2. Sprachausgabe (`tracker-voice-service.js`): Die Zeile wird nie gesprochen. Ist der Auslöser nicht prüfbar, fragt der Pax
   nach („Moment, wann genau soll ich dich erinnern?“) statt zuzusagen (`VOICE_PAX_REMINDER … status=ask_back`).
   Wählt die KI Erinnerung und Nachschauen zugleich, gilt die Erinnerung mit `nachschauen=funk`.
3. Mission (`tracker-mission-execution-adapter.js`): legt die Erinnerung in `pax-notes/pax-reminders.json` ab
   (`tracker-pax-reminders-store.js`, enthält Pilotenworte: nie Log, Cloud oder Relay).
4. Telemetrie-Takt: Auslöser prüfen. Gemeldet wird erst, wenn der Pax reden darf (Mission gestartet, keine andere
   Pax-Antwort offen, keine Pause, Pax nicht verstummt). Der Pax meldet sich mit `pax_reminder_due` in seiner Rolle.

## Luftraum-Vorausschau

- `tracker-pax-airspace-ahead.js` im Missionsprozess, nur solange eine Luftraum-Erinnerung offen ist.
- Daten: gehosteter OpenAIP-Monats-Build wie „Was ist hier?“ (Rückfall Region-Cache), Region ±0,5° um die Position,
  neu geladen nach 15 NM oder 30 min.
- Kurs (Heading), Geschwindigkeit und Steig-/Sinkrate bis 120 s voraus in 15-s-Schritten, mit Ober- und Untergrenze.
  Unter einer Grenze durchfliegen löst nichts aus; ist man schon drin, auch nicht.
- Gemeldet werden CTR, C, D, TMZ, RMZ, Sperr- und Gefahrengebiete; E, F, G und FIS nie.
  Die Luftraumart geht als Wort in den Prompt („Kontrollzone“), weil Flash-Lite „CTR D“ sonst buchstabiert.
- Bleibt eine Hilfe des Pax, keine Luftraumwarnung. Aktivierungszeiten (HX/NOTAM) werden nicht geprüft.

## Logs (ohne Pilotenworte)

`PAX_REMINDER add ok=… type=… count=…`, `PAX_REMINDER due type=… ok=…`, `PAX_REMINDER cancel ok=…`,
`PAX_AIRSPACE load ok=… relevant=…`, `VOICE_PAX_REMINDER … status=ask_back reason=…`.

## Probe (10.12.2026)

Live mit Gemini, 12 typische Sätze: Flash-Lite 11–12/12 je Durchgang, 3.8 Flash 12/12. Verbleibender Ausreißer bei
Flash-Lite: einmal Zusage ohne Steuerzeile („am nächsten Wegpunkt, da muss ich … rufen“). Die Ansagen beim Auslösen
klangen in beiden Modellen natürlich und nannten die Frequenz aus der Funk-Liste.

## Grenzen / offen

- Vor dem Start (boarded) gesetzte Erinnerungen melden sich erst nach dem Missionsstart (Missionskern erlaubt vorher
  nur die freie Frage).
- Etappe 2: Orte („über Wolfach“) über den Umgebungsspeicher.
- Feldtest offen.
