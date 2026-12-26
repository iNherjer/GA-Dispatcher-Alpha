# Tracker v755 Alpha – Aussteigen ohne Wartezeit

26.12.2026 · Web v2757 · EFB-Webassets 75501 · EFB-Paket (0.4.28) und Desktop (1.7.27) unverändert

## Änderungen gegenüber v754

- **Aussteigen am Ziel:** Verabschiedung und Türöffnen beginnen direkt nach dem Klick, während das Fahrzeug noch vorfährt. Vorher vergingen bis zu 24 Sekunden Anfahrt ohne Reaktion.
- Der Passagier geht erst los, wenn er fertig gesprochen hat und das Fahrzeug steht. Gilt auch für Gruppen.
- Ein Abbruch der Verabschiedung wirkt auch während der Anfahrt sofort.
- Missionen ohne anfahrendes Fahrzeug laufen unverändert.

## Feldtest

- Am Ziel „Aussteigen lassen“ drücken: Die Tür geht sofort auf, die Verabschiedung kommt ohne lange Pause, der Passagier steigt in das stehende Fahrzeug.
- Log: `SCENE_DEBOARDING_VEHICLE_READY` nennt die Wartezeit nach der Verabschiedung.

## Verifikation

- Unter Windows und im Simulator noch nicht geprüft.
- Tracker-Tests: 3007 bestanden, 2 übersprungen, 0 rot, darunter vier neue zum Ablauf auf virtueller Uhr. Übrige Tests: 17 rot, dieselben wie auf v753.
- Probeflug mit `--lang`: 45 von 45. Er spielt keine Szenen im Simulator.
- Release-Commit `691bc467e`. Öffentlicher Download bytegenau geprüft. Web v2758 schaltet den Alpha-Kanal um.
- `VFR-Multitool-Tracker.exe` · 201675290 Bytes · SHA-256 `cecfcc213786e929d47fa2e35b227852ac616ca29f5fae2024bb838a8108479b`
