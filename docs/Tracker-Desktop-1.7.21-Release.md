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

- Wird beim Release ergänzt.
