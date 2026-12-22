# Tracker v739 Alpha – Freiflug-Passagier: eigene Bemerkungen im Reiseflug

22.12.2026 · Web v2735 (Hinweistext im Profil-Editor) · EFB-Webassets 73901 · Desktop unverändert (1.7.26 Alpha-Download, 1.7.25 regulär)

## Änderungen gegenüber v738

- **Paket I1 (Umbauplan §23.13):** Der Passagier bemerkt im ruhigen Reiseflug von sich aus benannte Objekte in der Nähe (Burg, Ruine, Kirche, Turm, Flugplatz, See, Fluss, Gipfel).
  - Wie oft, bestimmt die Eigeninitiative: 0 nie, 5 höchstens zwei je Stunde, 9 höchstens fünf, 10 höchstens sechs.
  - Neugier senkt die Schwelle und erhöht den Anteil der Bemerkungen, die als Frage kommen.
  - Still bei Ruhe-Wunsch, offener Rückfrage, Aufnahme, gehaltener Funktaste, Warnung, laufendem Ton, Mission und 3 min nach einem Gespräch. Funkverkehr, den nur der Sim abspielt, erkennt der Tracker nicht.
  - „Was ist das genau?“ geht danach über das Nachschlagen.
- `tracker.js`: nur die Version.

## Feldtest

- Ein Flug mit Eigeninitiative 5, einer mit 9, jeweils längere ruhige Strecken über 1500 ft AGL.
- Nach einer Bemerkung zum Objekt nachfragen. Eine Bemerkung mit der Sprechtaste unterbrechen.
- Im Log: `COMPANION_REMARK kind reason level` und `COMPANION_INITIATIVE kind=remark`.

## Bekannt

- Bei Flüssen kann der Artikel einer gleichnamigen Gemeinde kommen („Gutach“). Manche Kartennamen sagen wenig („Schloß“).
- Bricht eine Bemerkung vor dem Sprechen ab, zählt sie trotzdem für die Pause.

## Verifikation

- 2.500 Tests bestanden, zwei übersprungen (im sauberen Worktree des Release-Commits). EXE enthält v739, EFB-Webassets 73901 und Paket I1. Unter Windows, im Sim und im MSFS-EFB noch nicht geprüft.
- Release-Commit `81135836a`. Öffentlicher Download bytegenau geprüft.
- `VFR-Multitool-Tracker.exe` · 201329949 Bytes · SHA-256 `856621c5d9d46de9b7609012e2e6f4a3f88802eff64f23b476ed61f692598b1b`
