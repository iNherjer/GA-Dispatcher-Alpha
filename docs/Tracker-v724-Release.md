# Tracker v724 Alpha – Fernstart der Autostart-Kette aus der Web-App

17.12.2026 · Origin Alpha · Web v2705 · EFB-Webassets 72401 · zusammen mit Desktop 1.7.20

## Änderungen gegenüber v723

- **Fernstart:** Neuer Relay-Befehl `desktop_autostart_request` (PIN-Pflicht wie Funk/Medien). Der Tracker reicht ihn
  nur weiter, wenn er unter der Desktop-App läuft und SimConnect nicht verbunden ist (`tracker-desktop-autostart.js`).
  Antwort an die Web-App als `desktop_autostart_ack` (`code`: `started`, `sim_connected`, `remote_not_allowed`,
  `autostart_disabled`, `already_running`, `empty`, `desktop_unavailable`).
- **Status:** Der Tracker-Status (alle 5 s) enthält `trackerDesktopAutostart` (`available`, `remoteAllowed`,
  `enabled`, `hasSim`, `phase`, `simConnected`). Den Stand liest der Tracker höchstens alle 10 s bei der Desktop-App.
  Ohne Desktop-App fehlt das Feld (`null`), die Web-App zeigt dann keinen Knopf.
- **Weg zur Desktop-App:** lokale Schnittstelle `VFR_MULTITOOL_DESKTOP_BRIDGE_PORT/_TOKEN` (Loopback, Zufallstoken je
  App-Start). Ältere Desktop-Versionen setzen sie nicht; dann bleibt alles wie bisher.
- **Log:** `DESKTOP_AUTOSTART_REMOTE command=… ok=… code=…`, `DESKTOP_AUTOSTART_REMOTE_REJECT … reason=sim_connected`.
  Die Desktop-App schreibt `AUTOSTART_REMOTE_START`/`AUTOSTART_REMOTE_REJECT` ins `autostart-log.txt`.

## Web v2705

Einstellungen → Cloud & Mission: Knopf „🚀 Sim am PC starten“ mit Statuszeile. Sichtbar nur bei verbundenem Tracker
und Freigabe am PC. Gesperrt, solange der Sim läuft oder die Kette schon läuft. Deutsch und Englisch.

## Feldtest

- Desktop 1.7.20 installieren, Autostart-Liste mit Sim einrichten, „Fernstart aus der Web-App erlauben“ einschalten.
- Tracker läuft, Sim aus: In der Web-App den Knopf drücken. Sim und Kette sollen starten, Statuszeile folgt
  („läuft“, „wartet auf SimConnect“), danach verschwindet der Knopf hinter „Der Sim läuft bereits“.
- Freigabe am PC ausschalten: Der Knopf verschwindet innerhalb von etwa 15 s.
- Programm „als Admin“ in der Kette: Windows-Abfrage erscheint am PC (erwartet).

Mindestversion und Stable bleiben unverändert. EFB-Community-Paket unverändert.

## Artefakt

- `VFR-Multitool-Tracker.exe` aus Commit `6d085710a` (Tag `v724`), 201003524 Bytes,
  SHA-256 `3a5392f464098e2a2a4ee499fd97e6152afc08cd5b0a7c6ef950e4d2f39f8695`; Build ohne Bytecode im sauberen Worktree.
- Öffentlicher Download bytegenau geprüft; `channel/alpha.json` auf v724 (Web v2706). Im MSFS-EFB und auf Windows noch nicht geprüft.
- Tests: Tracker 2292 (2290 bestanden, 2 übersprungen), Desktop 205 (202, 3 übersprungen), Web 268.
