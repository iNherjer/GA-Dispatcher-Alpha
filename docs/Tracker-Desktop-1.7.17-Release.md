# Tracker-Desktop 1.7.17 – App hängt nicht mehr im Tray fest

Anlass: Tester (10.12.2026) und User bekamen das Tracker-Fenster nicht mehr auf. Das Tray-Symbol war noch da,
„Tracker anzeigen“ und „Beenden“ reagierten nicht, nur der Task-Manager half. Ein neuer Start zeigte kein Fenster,
weil er nur die alte, hängende Instanz anstößt.

## Ursachen im Code

- **Beenden ohne Zeitgrenze:** `before-quit` wartete auf alle Aufräum-Schritte (Tracker, Eingabe-/Intercom-Helfer,
  Mediensteuerung, Media-Server, Vektor-Kartenserver, Bridge, Autostart). Ein hängender Schritt hielt die App für
  immer im Tray; ein zweiter Klick auf „Beenden“ tat nichts.
- **Server schlossen nicht:** Media-Server und Vektor-Kartenserver warteten beim Schließen auf jede offene Verbindung.
  Eine Kachel-Anfrage des EFB, deren Zeichenfenster gerade zerstört wurde, endete nie. Mit altem Code hängt
  `mediaServer.close()` im neuen Test nachweislich.
- **Blockierendes Fehlerfenster:** Ohne eigene Behandlung zeigt Electron bei einem unerwarteten Fehler im Hauptprozess
  (auch bei einem nicht abgefangenen Promise) ein modales Fehlerfenster. Liegt es hinter dem Sim-Vollbild, reagiert
  die App gar nicht mehr. Wahrscheinlich bei „Anzeigen“ und „Beenden“ gehen beide nicht.

## Änderungen

- Beenden räumt höchstens 15 s auf, danach harter Abschluss (Hilfsprozesse und Tracker werden mit beendet).
  Ein zweiter Klick auf „Beenden“ im Tray beendet sofort.
- Beide lokalen Server trennen beim Schließen offene Verbindungen (`closeAllConnections`), auch beim App-Update.
- Fehler im Hauptprozess (`uncaughtException`, `unhandledRejection`) werden protokolliert statt als Fenster gezeigt.
- „Anzeigen“ holt auch ein minimiertes Fenster zurück. Eine seit über 5 s hängende Oberfläche wird dabei neu
  gestartet, eine abgestürzte Oberfläche lädt sich selbst neu.
- Neues Log `desktop-log.txt` im Tracker-Datenordner (neben `funk-pause-log.txt`, ab 512 KB neu): `START`,
  `SHOW_WINDOW source=…` (Tray, zweiter Start, App), `QUIT_START`/`QUIT_STEP <name> <ergebnis> <ms>`/`QUIT_STEPS_DONE`
  bzw. `QUIT_FORCED pending=…`/`QUIT_FORCE_EXIT reason=…`, `WINDOW_UNRESPONSIVE`/`WINDOW_RESPONSIVE`,
  `RENDER_PROCESS_GONE`, `CHILD_PROCESS_GONE` (GPU, Audio-Dienst …), `UNCAUGHT_EXCEPTION`, `UNHANDLED_REJECTION`.

## Bei der nächsten Meldung

`desktop-log.txt` anfordern: `QUIT_FORCED pending=…` nennt den hängenden Schritt, `UNCAUGHT_EXCEPTION` den Fehler,
der früher das Fenster auslöste, `CHILD_PROCESS_GONE type=Utility name=Audio Service` einen Audio-Absturz.

## Tests

- `npm test` (194, davon 3 übersprungen), neu `tests/desktop-log.test.js`.
- macOS-Lauf der echten App in leerem Datenordner: Start, zweiter Start (`SHOW_WINDOW source=second-instance`),
  Beenden mit allen Schritten im Log. Kein Windows-Test.

## Artefakt

- `VFR-Multitool-Tracker-Setup-1.7.17.exe` aus Commit `e24ce1574` (Tag `tracker-desktop-v1.7.17`), 100607651 Bytes,
  SHA-512 `BMk2Uwsg/hmSVTI6ez/y8bQXpDo+f2ufRvR5/mBvi8wIGtgFtetvnwNJx2hGXjfhI4bGG8FTkYRzS1lP7FLDWA==`,
  SHA-256 `2e9a13acea6017a939490f71a3517c99c0176eff6c73fe05255813a4c7c251b9`;
  Build-Prüfung „packed runtime dependencies verified count=16“.
- Öffentlicher Download bytegenau geprüft; alpha.yml/latest.yml und Download-Knopf seit Web v2660 (10.12.2026).
  Kein Windows-Test.
