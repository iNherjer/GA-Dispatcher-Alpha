# Desktop 1.7.11 – Intercom: Rauschen erst, wenn das Mikrofon hört

Windows-App; die Messwerte im Tracker-Log und die Erkennungshilfe kommen mit dem nächsten Tracker.
Mit älterem Tracker funktioniert alles wie bisher, nur ohne die neuen Logwerte.

- **Befund (Testflug User 07.12.2026):** Beim Drücken der Intercom-Taste kam das Rauschen sofort, das Mikrofon
  wurde aber erst danach geöffnet. Wer nach dem Rauschen sprach, verlor den Satzanfang oder kurze Sätze ganz
  (Flash-Lite erkannte 2–7 Zeichen). Nach ein paar schnellen Versuchen ging es besser, weil das Mikrofon
  60 s offen blieb; im Flug liegen Fragen meist weiter auseinander.
- **Rauschen erst mit echtem Mikrofonton:** Bis dahin zeigt die App „Mikrofon wird geöffnet …“. Lässt man die
  Taste vorher los: „Das Mikrofon war noch nicht bereit – erst nach dem Rauschen sprechen.“
  (`ui/pax-talk-capture.js`).
- **Mikrofon bleibt 10 Minuten offen** (vorher 1 Minute). Windows zeigt so lange das Mikrofon-Symbol;
  aufgenommen und verschickt wird weiterhin nur, solange die Taste gedrückt ist.
- **Vorlauf:** Bei offenem Mikrofon kommen die letzten ~300 ms vor dem Drücken mit in die Aufnahme, damit ein
  zu früh begonnenes erstes Wort nicht fehlt. Der Vorlauf bleibt nur im Arbeitsspeicher.
- **Messwerte fürs Log, nie Inhalte:** Desktop-Log `INTERCOM SPEECH … micWaitMs=… cold=0|1`; an den Tracker
  geht der Kopf `X-GA-Pax-Mic: wait=…;cold=…`. Der neue Tracker schreibt `PAX_SPEECH … audioMs= leadMs= peakDb=
  micWaitMs= cold=` (`leadMs` nahe 0 = Satzanfang vermutlich abgeschnitten, sehr niedriges `peakDb` = leises
  oder falsches Mikrofon).

## Prüfen unter Windows

- Nach dem Start der App das erste Mal die Intercom-Taste drücken: kurz „Mikrofon wird geöffnet …“, dann
  Rauschen, dann sprechen → Satz vollständig erkannt. Log `cold=1` mit `micWaitMs`.
- Zweite Frage nach 2–3 Minuten: Rauschen sofort, `cold=0`.
