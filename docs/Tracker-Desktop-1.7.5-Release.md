# Desktop 1.7.5 – Intercom: Taste kommt an, Tastengeräusch

Gehört zu Tracker v673.

- **Eingabe-Helfer:** Nach dem Anlernen einer Taste (Intercom oder Funk-Pause) überschrieb der Helfer die
  direkt folgende Überwachung mit „idle“; die neue Taste wurde nie beobachtet. Jetzt wird nur zurückgesetzt,
  wenn kein neuerer Befehl kam. Ziffernblock-Tasten haben Namen („Taste Num Komma“).
- **Tastengeräusch „Leerlauf“:** Knacken auf/zu, leises wechselndes Rauschen mit Fiepen und Zündknistern,
  Rauschfahne. Spielt auf dem Ausgang der Stimmen (`ui/pax-talk-sound.js`).
- **Mikrofontest:** ohne laufende Mission Hinweis „(im Flug; gerade läuft keine Mission)“.

## Prüfen unter Windows

- Intercom-Taste neu anlernen → Funk-Pause-Log `INTERCOM INPUT watch key vk=…` und beim Drücken
  `INTERCOM INPUT button down`, `INTERCOM SPEECH status=…`.
- Geräusch hörbar, nicht aufdringlich.
