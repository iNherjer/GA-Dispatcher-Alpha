# Tracker-Desktop 1.7.21 – „Mit Windows starten“ springt nicht mehr zurück

17.12.2026 · Download in der Alpha-Web-App, `channel/desktop/alpha.yml` und regulärer Updater (`latest.yml`).
Tracker unverändert.

## Änderungen

- **„Mit Windows starten“ bleibt an** (`lib/login-item.js`): Der Zustand wird aus `launchItems` gelesen (Wertname
  „VFR Multitool Tracker“, Bereich Benutzer). In 1.7.20 fiel der Schalter sofort zurück, weil Electron unter Windows
  `openAtLogin` nur unter der AppUserModelId prüft und einen eigenen Namen beim Lesen ignoriert. Der Eintrag wurde
  trotzdem geschrieben; 1.7.21 erkennt ihn und kann ihn wieder entfernen. Im Task-Manager abgeschaltete Einträge
  zeigt die App als an mit Hinweis.

## Feldtest

- Schalter einschalten bleibt an; aus- und wieder einschalten; App-Neustart zeigt den Zustand richtig.
- Abmelden/Anmelden startet die App, `desktop-log.txt` zeigt `via=login`.
- Ausschalten: `LOGIN_ITEM set=false ok=true enabled=false`, Eintrag im Task-Manager weg.

## Tests

- `npm test` (Desktop) 202 bestanden, 3 übersprungen. `tests/login-item.test.js` bildet das Windows-Verhalten nach
  (`openAtLogin` immer false, Eintrag nur in `launchItems`) und schlägt mit dem Code aus 1.7.20 fehl. Kein Windows-Test.

## Artefakt

- `VFR-Multitool-Tracker-Setup-1.7.21.exe` aus Commit `53099c17d` (Tag `tracker-desktop-v1.7.21`), 100611627 Bytes,
  SHA-512 `lxHyMlkFfg+P4mSE/E0q7lLhHBtqAtz461Nx6XwEEg12731rlvmumeIWuiXoL+p2hCIIDHXIvMmUpJPmnqtv1w==`,
  SHA-256 `5723e2773ebe75e38637213da4ed4a466ab117f7cfc5d0b23a0c50823b5d22cb`;
  Build-Prüfung „packed runtime dependencies verified count=16“.
- Öffentlicher Download bytegenau geprüft; `alpha.yml`, `latest.yml` und Download-Knopf der Web-App seit Web v2708.
  Rückfall: beide Kanaldateien auf 1.7.20.
