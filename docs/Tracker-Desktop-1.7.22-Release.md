# Tracker-Desktop 1.7.22 – „Mit Windows starten“ erkennt den Eintrag bei Pfad mit Leerzeichen

17.12.2026 · Download in der Alpha-Web-App, `channel/desktop/alpha.yml` und regulärer Updater (`latest.yml`).
Tracker unverändert.

## Änderungen

- **Schalter bleibt an** (`lib/login-item.js`): `getLoginItemSettings` bekommt den eigenen EXE-Pfad gequotet als
  `path`. In 1.7.21 sprang der Schalter auf dem Test-PC weiter zurück, obwohl der Run-Eintrag stand: Electron 43
  zerlegt ohne `path` den eigenen Pfad ungequotet; bei `…\Programs\VFR Multitool Tracker\…` bleibt `…\Programs\VFR`,
  kein Eintrag passt (`shell/browser/browser_win.cc`). Der von 1.7.20/1.7.21 geschriebene Eintrag wird erkannt und
  lässt sich ausschalten.

## Feldtest

- Schalter einschalten bleibt an; aus- und wieder einschalten; App-Neustart zeigt den Zustand richtig.
- Log `LOGIN_ITEM set=true ok=true enabled=true`; Abmelden/Anmelden startet die App (`via=login`).
- Ausschalten: `LOGIN_ITEM set=false ok=true enabled=false`, Eintrag unter `HKCU\…\Run` weg.

## Tests

- `npm test` (Desktop) 203 bestanden, 3 übersprungen. `tests/login-item.test.js` bildet Electrons Pfadzerlegung nach
  (Installationspfad mit Leerzeichen) und schlägt mit dem Code aus 1.7.21 fehl. Kein Windows-Test.

## Artefakt

- `VFR-Multitool-Tracker-Setup-1.7.22.exe` aus Commit `7b5ee47d1` (Tag `tracker-desktop-v1.7.22`), 100611882 Bytes,
  SHA-512 `isR/oLaonvZL0t0Df6eWbavHqWRY3INfA+viPheR78SgYRXjiaUU9vRlvYKoeuU9PfeirVndSc116uHfagTp6w==`,
  SHA-256 `1ac8c2eaa5f7eebea2f67028b68862248c441c40f1b2dd3fa158dfd6fdf03054`;
  Build-Prüfung „packed runtime dependencies verified count=16“.
- Öffentlicher Download bytegenau geprüft; `alpha.yml`, `latest.yml` und Download-Knopf der Web-App seit Web v2709.
  Rückfall: beide Kanaldateien auf 1.7.21.
