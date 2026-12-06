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

- Wird nach Build und Download-Prüfung ergänzt.
