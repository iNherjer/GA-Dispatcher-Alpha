# Desktop 1.7.9 – Kostenloser Gemini-Tarif als Standard

Nur die Windows-App, Tracker unverändert (funktioniert mit v683 und neuer).

- **Standard „Kostenlos“:** Ohne eigene Wahl schickt die App dem Tracker `geminiPlan=free`
  (Flash-Lite zuerst für Intercom und Erkennung). Grund: Tester hatten mit „Bezahlt“ massive
  Verzögerungen (User 06.12.2026).
- **Gilt für alle:** Ein Tarif, der in 1.7.7/1.7.8 gespeichert wurde, hat keinen Wahl-Vermerk und
  wird einmalig als „Kostenlos“ gelesen. Erst eine Wahl ab 1.7.9 (`voice.geminiPlanChoice = 2`) bleibt
  bestehen. Wer „Bezahlt“ will, stellt es im Intercom-Menü neu ein.
- „Kostenlos“ steht oben in der Liste und ist als „(Standard)“ markiert.

## Prüfen unter Windows

- Nach dem Update: Intercom-Menü zeigt „Kostenlos“, Tracker-Log beim Start `VOICE_GEMINI_PLAN plan=free source=start`.
- Auf „Bezahlt“ umstellen, App neu starten: Wahl bleibt.

## Artefakt

- NSIS-Installer für Windows x64 aus Commit `27ea1a8e0`, 100378540 Bytes,
  SHA-256 `d8821235d0d16326f77e85c3ef49c0419fea7f122d1cce1fd44144fb1b36c8ed`.
- Öffentlicher Download bytegenau geprüft; über `latest.yml` und `alpha.yml` für alle (Web v2626).
  Desktop-Tests 170 bestanden, kein Windows-Test. Rückfall: `latest.yml`/`alpha.yml` auf 1.7.8.
