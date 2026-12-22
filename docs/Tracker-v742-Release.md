# Tracker v742 Alpha – Freiflug-Passagier: Landungskommentar

22.12.2026 · Web unverändert (v2737) · EFB-Webassets 74201 · Desktop unverändert (1.7.26 Alpha-Download, 1.7.25 regulär)

## Änderungen gegenüber v741

- Ein Satz je Landung (Umbauplan §23.13), abgestuft nach Aufsetzrate: unter 200 ft/min Lob, bis unter 350 zufrieden, bis 500 Augenzwinkern, darüber trocken, mulmig oder erschrocken. Humor und Flugangst färben den Ton, bei Übelkeit kein Scherz.
- Gesprochen wird ab 40 kt am Boden. Stört etwas, wartet der Passagier höchstens 30 s. Eigeninitiative 0 bleibt still.
- Eine neue Landung zählt erst nach 30 s in der Luft: Hüpfer bringen keine zweite Meldung, Platzrunden und Touch-and-Go schon.
- Auf Nachfrage weiß er bis zum nächsten Start, wie die Landung war.
- Die harte Landung aus v741 geht darin auf. Der trockene Satz kommt jetzt ab Humor 4.

## Feldtest

- Weiche, normale und harte Landung; Platzrunde mit Ausrollen; Hüpfer; Touch-and-Go mit anschließender Landung.
- Kommt der Satz früh genug? Passen die Grenzen auch zu schweren Mustern?
- Im Log: `COMPANION_LANDING stage mood`, `COMPANION_REACTION kind=landing change reason level`.

## Bekannt

- Ein Touch-and-Go, das nie unter 40 kt kommt, bleibt selbst ohne Kommentar.
- Genau dieselbe Aufsetzrate wie bei der Landung davor ist nicht erkennbar, dann bleibt er still.

## Verifikation

- 2.583 Tracker-Tests bestanden, zwei übersprungen (im sauberen Worktree des Release-Commits). `tracker-mission-fire-process.test.js` fiel im ersten Lauf unter Last einmal mit `mission_revision_conflict` (feste 40 ms Wartezeit im Test), im zweiten Lauf der Gruppe bestanden. Dazu Profil-Tests und Cloud-Abgleich. Unter Windows, im Sim und im MSFS-EFB noch nicht geprüft.
- Release-Commit `380310799`. Öffentlicher Download bytegenau geprüft.
- `VFR-Multitool-Tracker.exe` · 201386695 Bytes · SHA-256 `7114e998054bba96c1bfcc9d918428999f2b836ba61956d22704fb1c62794399`
