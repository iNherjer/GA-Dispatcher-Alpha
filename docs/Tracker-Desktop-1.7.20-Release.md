# Tracker-Desktop 1.7.20 – Mit Windows starten, Fernstart der Autostart-Kette

17.12.2026 · Alpha (Download in der Alpha-Web-App, `channel/desktop/alpha.yml`). Der reguläre Updater
(`latest.yml`) bleibt bis zum Windows-Test auf 1.7.19. Zusammen mit [Tracker v724 Alpha](Tracker-v724-Release.md).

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
