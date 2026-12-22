# Tracker Desktop 1.7.26 – Intercom-Aufnahme ohne Tonverlust

22.12.2026 · Alpha-Download und `alpha.yml` · [Tracker v738](Tracker-v738-Release.md) · `latest.yml` bleibt auf 1.7.25

- Die Aufnahme läuft im Audiothread (`pax-talk-worklet.js`). Hängt das Fenster, geht kein Ton mehr verloren. Geschnitten wird nach der Audiouhr, von 300 ms vor dem Drücken bis zum Loslassen.
- Kurze Antworten ab 300 ms Tastendruck werden angenommen, bisher ab 400 ms.
- Messwerte je Aufnahme im Log: `INTERCOM MIC_RECORDING heldMs audioMs repeatMs missingMs clockMs stallMs`.
- Lädt der Aufnahmebaustein nicht, meldet das Fenster den Fehler. Im Log steht dann `INTERCOM MIC_WORKLET_FAILED`.

## Feldtest

Installer von Hand über die Alpha-Web-App laden, die App bietet ihn nicht selbst an. Mit dem echten Headset die zehn Sätze aus `Intercom Test Protocol.md` sprechen, möglichst bei laufendem Sim. Im Log sollen `repeatMs` und `missingMs` 0 sein. `stallMs` zeigt, wie lange das Fenster hing.

## Verifikation

