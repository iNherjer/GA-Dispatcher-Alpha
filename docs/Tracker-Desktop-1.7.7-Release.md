# Desktop 1.7.7 – Gemini-Tarif

Gehört zu Tracker v683.

- **Gemini-Tarif:** Im Bereich „KI-Schlüssel“ (nur bei Gemini) Auswahl „Bezahlt · Intercom mit 3.8 Flash“,
  „Bezahlt · Intercom mit Flash-Lite (günstiger)“ oder „Kostenlos · Flash-Lite zuerst“. Gespeichert neben dem
  Schlüssel (`voice.geminiPlan`), beim Start an den Tracker übergeben und bei laufendem Tracker sofort umgestellt
  (ohne Neustart). Ältere Tracker: gilt ab dem nächsten Start mit v683.
- **Pax schweigt:** Fragt man per Intercom-Taste, während der Pax schweigt (ab Tracker v676), zeigt die App
  „Der Passagier schweigt gerade …“ statt „Frage konnte nicht gestellt werden.“ (Commit `f08894209`).

## Prüfen unter Windows

- KI-Schlüssel → Gemini-Tarif umstellen: Meldung „Tarif gespeichert und im Tracker aktiv.“, im Tracker-Log `VOICE_GEMINI_PLAN plan=…`.

## Artefakt

- NSIS-Installer für Windows x64 aus Commit `5481f9e59`, 100378349 Bytes,
  SHA-256 `f29cbbf953ed561c361d16808dc65929e0cadf43ebec38de3aac9b4110a4809a`.
- Öffentlicher Download bytegenau geprüft; über `latest.yml` für alle (wie 1.7.6). Desktop-Tests 169 bestanden.
  Oberfläche per Electron-Vorschau geprüft (Auswahl, Umstellen, Meldung; kein Windows-Test). Rückfall: `latest.yml`/`alpha.yml` auf 1.7.6.
