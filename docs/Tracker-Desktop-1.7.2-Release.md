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

## Artefakt

- NSIS-Installer für Windows x64 aus Commit `6433118a7`, 100591109 Bytes,
  SHA-256 `c4a438450808608c70c2d3830953136619d5b5280f9dc85b3cce52ef37733bb0`.
- Öffentlicher Download bytegenau geprüft (SHA-512 wie in `alpha.yml`). Desktop-Tests 164/164.
- Nur Alpha-Kanal (`channel/desktop/alpha.yml`); `latest.yml` bleibt 1.7.1. Windows-Test steht aus.
- Rückfall: `alpha.yml` auf 1.7.1 setzen.
