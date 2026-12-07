# Tracker v684 Alpha – Missionen erkennen den Flug wieder, Stimme hängt nicht mehr fest

Der Tracker liefert EFB-Webassets mit Revision 68401. Keine Web- oder Desktop-Änderung
(Web nur `sw.js`-Cache-Version).

- **Befund (Tester, v681, Shark, APT EDRY→EDDS, 06.12.2026):** Mission kam nach dem Start nicht
  weiter, Landung in Stuttgart zählte nicht, im Flug keine Passagierstimme.
- **Flug nicht erkannt (seit v678):** Der Pax-Ausguck las in der SimConnect-Schleife eine Variable,
  die nur in einer anderen Funktion existiert. Der Zweig läuft nur in der Luft, daher warf jedes
  Flug-Sample einen Fehler, der still verschluckt wurde: Kein Missions-Sample zwischen Abheben und
  Ausrollen, `AIRBORNE` kam nie an, die Ankunft zählte nicht. Ab derselben Stelle fehlten in der
  Luft auch Relay-GPS und Crew-Status. Betraf alle Missionsarten ab v678 Alpha; Stable v666 nicht.
  Behoben, ebenso eine zweite Stelle derselben Art im Fehlerpfad von Missionsbefehlen.
- **Nie mehr still:** Lesefehler der Telemetrie stehen jetzt als `TRACKER_TELEMETRY_READ_ERROR`
  im Debug-Log (höchstens 1×/min je Fehler). Neuer Test prüft alle Tracker-Node-Dateien auf
  Namen, die an ihrer Stelle nicht deklariert sind.
- **Stimme:** Ein TTS-Abruf ohne Antwort hielt einen der zwei Erzeugungsplätze dauerhaft. Jetzt
  TTS-Versuch je Modell/Stimme max. 40 s, Texte außerhalb des Intercoms 25 s je Modell, kein
  Auftrag hält einen Platz länger als 150 s (`VOICE_SLOT_RELEASED`), abgebrochene Aufträge
  starten nicht mehr.
- **Diagnose:** `MISSION_EXECUTION_TELEMETRY_REJECTED` (abgelehnte Telemetrie-Entscheidung) und
  `MISSION_AIRBORNE_MISMATCH` (30 s in der Luft ohne `AIRBORNE`).
- Code: `tracker.js`, `tracker-voice-service.js`, `tracker-gemini-model-router.js`,
  `tracker-mission-execution-runtime.js`; Test `tracker-simconnect-scope.test.js`.

## Im Simulator prüfen

- Eine APT-Mission fliegen: nach dem Abheben `MISSION_EXECUTION_TELEMETRY event=AIRBORNE` im Log,
  Landung am Ziel schließt die Mission ab; der Flugschreiber hat keine Lücke im Flug.
- Passagierstimme im Flug (Bemerkungen, Anflug) kommt; im Log kein `TRACKER_TELEMETRY_READ_ERROR`.

## Artefakt

- [Tracker v684 Alpha](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v684) aus Commit `3bfbf8479`.
  Windows-x64-EXE mit 177339316 Bytes, SHA-256 `03fd605138544de3b3e5c2846aedcade00c61cdc29a6494b4cc029034b2dc867`.
- Öffentlicher Download bytegenau geprüft. Aktivierung im Tracker-Alpha-Kanal. Tests: 1730 bestanden, 2 übersprungen.
  Im MSFS noch nicht geprüft.
