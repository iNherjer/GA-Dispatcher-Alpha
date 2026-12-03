# Desktop 1.7.2 – Intercom

- Neuer Abschnitt „Intercom“ unter der Funk-Pause: Intercom-Taste (Taste oder Joystick-Button, max. 4)
  anlernen; eine Taste gehört entweder zur Funk-Pause oder zum Intercom.
- Taste halten, Frage an den Passagier sprechen, loslassen: Aufnahme nur solange gedrückt (0,4–15 s,
  WAV 16 kHz mono), der Tracker (ab v671) erkennt die Frage und der Pax antwortet. Anzeige „Gehört: …“.
- Mikrofon: nur Audio, nur dieses Fenster; bleibt nach einer Frage 60 s offen, dann geschlossen.
- Log `INTERCOM SPEECH status= intent= bytes=` (ohne Inhalt).
- Nur im Alpha-Kanal, weil der Stable-Tracker (v666) das Intercom noch nicht kennt.

## Im Feld prüfen

Windows-Mikrofonfreigabe, Joystick-Button, Taste geht weiter an den Sim (im Sim freie Taste wählen),
englische Oberfläche.
