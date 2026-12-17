# Tracker-Desktop 1.7.20 – Mit Windows starten, Fernstart der Autostart-Kette

17.12.2026 · Download in der Alpha-Web-App und `channel/desktop/alpha.yml`; seit dem 17.12.2026 auch über den
regulären Updater (`latest.yml`). Zusammen mit [Tracker v724 Alpha](Tracker-v724-Release.md).

## Änderungen

- **Mit Windows starten** (Tracker → Startverhalten, Standard aus): Eintrag unter `HKCU\…\CurrentVersion\Run`, Name
  „VFR Multitool Tracker“, Argument `--login-start` (`lib/login-item.js`). Der Zustand wird aus Windows gelesen; ist
  der Eintrag im Task-Manager abgeschaltet, zeigt die App das an. Das Fenster folgt „Minimiert im Tray starten“, die
  Engine „Tracker automatisch starten“. Log: `START … via=login`, `LOGIN_ITEM set=… ok=…`. Der Deinstaller entfernt
  den Eintrag (`installer/uninstall-login-item.nsh`), Updates lassen ihn stehen.
- **Fernstart aus der Web-App erlauben** (Autostart, Standard aus, `autostart.remoteAllowed`): lokale Schnittstelle
  für den Tracker (`lib/desktop-bridge-server.js`), Prüfung in `AutostartLauncher.remoteLaunch` (Freigabe, Liste an,
  Programm vorhanden, Kette läuft nicht). Log im `autostart-log.txt`.

## Feldtest

- Schalter „Mit Windows starten“ ein, abmelden/anmelden: App startet, `desktop-log.txt` zeigt `via=login`.
- Im Task-Manager unter „Autostart-Apps“ abschalten: Hinweis in der App erscheint.
- Deinstallieren: Eintrag unter `HKCU\…\Run` ist weg. Update auf eine spätere Version: Eintrag bleibt.
- Fernstart siehe Tracker v724.

## Tests

- `npm test` (Desktop), neu `tests/login-item.test.js`, `tests/desktop-bridge-server.test.js`, Fernstart-Fälle in
  `tests/autostart-launcher.test.js`. UI-Vorschau auf macOS geprüft. Kein Windows-Test.

## Artefakt

- `VFR-Multitool-Tracker-Setup-1.7.20.exe` aus Commit `6d085710a` (Tag `tracker-desktop-v1.7.20`), 100611426 Bytes,
  SHA-512 `5m5P/p1RfXA0DKaHvY6gZWsa/s7k2Bnids3IjxhkmCcVxO6b58IRu0w5e36NP6UoBCWT3SpoPPEb76QIL7kfcw==`,
  SHA-256 `3df8b223b8b1f344e92abe28f6a2f1bc45d6c5849b3d91263de6e9746bb73ab0`;
  Build-Prüfung „packed runtime dependencies verified count=16“.
- Öffentlicher Download bytegenau geprüft; `alpha.yml` und Download-Knopf der Alpha-Web-App seit Web v2706.
  `latest.yml` (regulärer Updater) auf Wunsch des Users am 17.12.2026 ebenfalls auf 1.7.20 gestellt, vor dem
  Windows-Test. Rückfall: `latest.yml` auf 1.7.19. Kein Windows-Test.
