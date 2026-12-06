# Desktop 1.7.8 – Gemini-Tarif im Intercom-Menü

Gehört zu Tracker v683 (unverändert).

- **Tarifwahl verschoben:** Die Auswahl „Gemini-Tarif“ steht jetzt im Intercom-Menü (unter „Mikrofon testen“)
  statt unter „KI-Schlüssel“ (User 06.12.2026). Funktion unverändert, bei OpenAI ausgeblendet.

## Prüfen unter Windows

- Intercom → Gemini-Tarif umstellen: „Tarif gespeichert und im Tracker aktiv.“, Tracker-Log `VOICE_GEMINI_PLAN plan=…`.

## Artefakt

- NSIS-Installer für Windows x64 aus Commit `061aa65d4`, 100378414 Bytes,
  SHA-256 `c1a9f354aa59cd04fde1f8ae6265165b264cf40e73438d0d4d01f5c4c71cdf87`.
- Öffentlicher Download bytegenau geprüft; über `latest.yml` für alle. Desktop-Tests 169 bestanden.
  Oberfläche per Electron-Vorschau geprüft (kein Windows-Test). Rückfall: `latest.yml`/`alpha.yml` auf 1.7.7.
