# Tracker Desktop 1.7.26 – Intercom-Aufnahme ohne Tonverlust

22.12.2026 · Alpha-Download und `alpha.yml` · [Tracker v738](Tracker-v738-Release.md) · `latest.yml` bleibt auf 1.7.25

- Die Aufnahme läuft im Audiothread (`pax-talk-worklet.js`). Hängt das Fenster, geht kein Ton mehr verloren. Geschnitten wird nach der Audiouhr, von 300 ms vor dem Drücken bis zum Loslassen.
- Kurze Antworten ab 300 ms Tastendruck werden angenommen, bisher ab 400 ms.
- Messwerte je Aufnahme im Log: `INTERCOM MIC_RECORDING heldMs audioMs repeatMs missingMs clockMs stallMs`.
- Lädt der Aufnahmebaustein nicht, meldet das Fenster den Fehler. Im Log steht dann `INTERCOM MIC_WORKLET_FAILED`.

## Feldtest

Installer von Hand über die Alpha-Web-App laden, die App bietet ihn nicht selbst an. Mit dem echten Headset die zehn Sätze aus `Intercom Test Protocol.md` sprechen, möglichst bei laufendem Sim. Im Log sollen `repeatMs` und `missingMs` 0 sein. `stallMs` zeigt, wie lange das Fenster hing.

## Verifikation

- 213 Tests bestanden, drei übersprungen. Alle 16 Laufzeitabhängigkeiten und `pax-talk-worklet.js` sind im Paket. Hängertest mit demselben Aufnahmecode in Electron 43.2 am Mac ohne Tonverlust. Installation, Update und Aufnahme unter Windows stehen aus.
- Release-Commit `555b38b50`. Öffentlicher Download, Blockmap und Update-Metadaten bytegenau geprüft.
- `VFR-Multitool-Tracker-Setup-1.7.26.exe` · 100615401 Bytes · SHA-256 `3d9371eef09a5572c2ea821d4b710493599f80632c1543cd9854ae4339a0ff9d`
- SHA-512 `RnResZ5VZt+mlo8TMiD1uZwwzRnPFyoSNSXvPhVM5d5ISUdhSv5MdrwY1o3OQrxcBt3pI1iNi4B5RZIqMWohBg==`
