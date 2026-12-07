# Desktop 1.7.15 – Intercom: totes Mikrofon erkennen und neu öffnen

Windows-App; passt zu Tracker v689 (der verwirft stille Aufnahmen zusätzlich auch von älteren Desktops).

- **Befund (Testflug 07.12.2026, Tracker v688, Auswertung auf dem Testsystem):** Drei Fragen („Hi, hörst du mich?“,
  „Kannst mich hören?“, „Kannst du mich verstehen?“) kamen als „Schau mal nach rechts unten, da siehst du den
  Stausee“, „Genau so“, „und der Luftraum, der ist völlig frei“ an. Alle 6 WAVs (roh und gesendet) waren zu 100 %
  digitale Stille (jedes Sample 0, auch kein Grundrauschen; vorher −57 dBFS), `rawPeakDb=-96`. Flash-Lite erfand
  die Sätze. Das Rauschen kam trotzdem, weil es auf den ersten Block wartete, nicht auf echten Ton. Das seit 1.7.14
  dauerhaft offene Mikrofon lief seit dem Vormittag; der Tracker war um 14:22 neu gestartet (Update auf v688).
  Im Desktop-Log keine Fehler- oder Gerätemeldung.
- **Rauschen nur bei echtem Ton** (`ui/pax-talk-capture.js`): Bereit erst mit dem ersten Block, der nicht exakt 0
  ist. Bei totem Mikrofon kommt im Sim kein Rauschen – hörbar, dass etwas nicht stimmt.
- **Stille Aufnahme wird nicht verschickt**, Mikrofon sofort neu geöffnet; Meldung „Das Mikrofon lieferte keinen Ton
  und wird neu geöffnet. Bitte nochmal sprechen.“ Ebenso bei offenem Mikrofon ohne Blöcke und im Mikrofon-Test.
- **Neu öffnen automatisch:** bei Tracker-Neustart (neue Prozess-ID, z. B. Update), im Leerlauf alle 15 min, nach 5 s
  reiner Nullen in Bereitschaft (höchstens alle 5 min, Headsets mit Rauschsperre), wenn Windows den Kanal stumm
  oder beendet meldet. Nie während Aufnahme oder Test (dann direkt danach); automatisch höchstens alle 30 s.
- **Desktop-Log:** `INTERCOM MIC_REOPEN reason=tracker_restart|periodic|silent_stream|silent_recording|no_blocks|silent_test|ended|muted device="…"`,
  `INTERCOM MIC_SILENT heldMs=… device="…"`. Nie Ton oder Inhalte.

## Prüfen unter Windows

- Intercom an, Tracker läuft → Frage stellen, normal.
- Tracker neu starten → im Desktop-Log `MIC_REOPEN reason=tracker_restart`, nächste Frage normal.
- Mikrofon in Windows stummschalten oder abziehen → kein Rauschen beim Drücken, Meldung im Fenster, Log `MIC_SILENT`.

## Artefakt

- NSIS-Installer für Windows x64 aus Commit `840dbb033` (Tag `tracker-desktop-v1.7.15`), 100605124 Bytes,
  SHA-256 `3c548f02a2bd505adeacafaf28e78fb36e7468279c51e3d56aa87430735696ea`.
- Gebaut mit kopiertem `node_modules`; Build-Log `packed runtime dependencies verified count=16`, im `app.asar`
  16 Module. Desktop-Tests 185 bestanden.
- Öffentlicher Download bytegenau geprüft; über `latest.yml` und `alpha.yml` für alle, Download-Knopf auf der
  Webseite (Web v2641). Kein Windows-Test. Rückfall: `latest.yml`/`alpha.yml` auf 1.7.14.
