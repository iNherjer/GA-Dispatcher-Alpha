# Tracker v734 Alpha – CLEAR räumt die Route ab, Ausflüge wieder im Banner, Briefing-Karte schließbar

18.12.2026 · Origin Alpha · Web v2725 · EFB-Webassets 73401 · Desktop unverändert (1.7.24 für alle freigeschaltet)

## Änderungen gegenüber v733

- **CLEAR räumt die Freiflug-Route ab, auch ohne Verbindung:** Die App schreibt bei CLEAR zusätzlich `freeflightNavigation: null` in die Cloud. Der Tracker übernimmt jede neue Löschung mit Kennung `clear:…` genau einmal, auch beim ersten Start Stunden später. Dabei räumt er die Freiflug-Route samt Zielmarke ab, auch die gespeicherte Datei, und meldet das an App und EFB (Log `FREEFLIGHT_CLOUD_CLEARED`). Während eines Missionslaufs passiert das nie. Der Abschluss einer Mission (`completed:…`) räumt nichts ab.
- **Briefing-Karte im EFB schließbar:** Die Freiflug-Briefing-Karte über dem Routenfortschritt hat ein ×. Dasselbe Briefing bleibt danach zu, ein neues erscheint wieder.
- **Web:**
  - Geplante Ausflüge stehen wieder im Banner der Folgemissionen und zusätzlich im Seitenmenü.
  - Ein zurückgestellter Ausflug, der noch in Planung ist, bleibt sichtbar.
  - CLEAR stellt einen heute angenommenen Ausflug zurück (Web v2724).

## Feldtest

- Ausflug annehmen, in der App CLEAR drücken, Tracker erst danach starten: Route und Zielmarke sind weg, im Log steht `FREEFLIGHT_CLOUD_CLEARED`.
- Dasselbe bei laufendem Tracker: Die Route verschwindet in EFB und App.
- Mission abschließen, danach Direct-To legen: Die Route bleibt stehen.
- Im EFB auf das × der Briefing-Karte drücken: Die Karte bleibt zu, bis ein neues Briefing kommt.

## Bekannt (nicht in diesem Release behoben)

- Ein Tracker ohne gemerkte Revision (Neuinstallation) wendet die zuletzt gespeicherte Löschung einmal an.
- Ein CLEAR, das v733 schon verarbeitet hat, holt v734 nicht nach.

## Verifikation

- Tracker-Suite grün, Desktop-Tests grün, Browser-Selbsttest Ausflüge grün, `mission-draft-sync`-Test grün.
- EXE: 201.257.088 Bytes, SHA-256 `18c6ec490e63330a9bc7aa2ad60f3aeb7258640bc3ef2375450e79f69b1aa9cd`; öffentlicher Download bytegenau geprüft. Release-Commit `0e2f0c841`. Im MSFS-EFB noch nicht geprüft.
