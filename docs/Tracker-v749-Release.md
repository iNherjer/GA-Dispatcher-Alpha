# Tracker v749 Alpha – gerechtere Flugbewertung

23.12.2026 · Web v2744 · EFB-Webassets 74901 · Desktop unverändert (1.7.27)

## Änderungen gegenüber v748

- **Pendeln zählt einmal:** Ein Vorgang endet erst, wenn der Wert deutlich unter der Grenze liegt. Böen, Turbulenz und Schauer brauchen zusätzlich eine Minute Ruhe. Getrennte Manöver zählen weiter einzeln.
- **Schwer zählt jetzt:** Steigert sich ein laufender Vorgang über die Schweregrenze, kommt der Schwere-Anteil einmal dazu. Bisher ging er beim normalen Einrollen verloren. Eine Kurve mit 50° kostet 19 statt 9 Punkte, bei reiner Fracht 35 statt 17.
- **Übelkeit:** hängt an denselben Vorgängen. Bei Wind und Turbulenz wird Missionspassagieren seltener schlecht, bei harten Manövern ihnen und Maren eher.
- Fehlende Messwerte beginnen und beenden keinen Vorgang. Laufende Missionen aus älteren Versionen gehen weiter.

Schwellen und Vergleich: [Umbauplan §26.16](Freiflug-Passagier%20Umbauplan.md).

## Feldtest

- Mission mit Passagier, Steilkurven mit 40° und mit 50°: Passen Befinden und Bewertung am Ende?
- Mission bei böigem Wind: Bleibt die Bewertung fair, und meldet sich Übelkeit noch, wenn es passt?
- Freiflug mit harten Manövern: Kommt Marens Übelkeit nicht zu früh?

## Verifikation

- 3.158 Tests bestanden, zwei übersprungen (Tracker, Hauptordner, Flugbewertung).
- Unter Windows und im Sim noch nicht geprüft.
- Release-Commit `466f4b497`. Öffentlicher Download bytegenau geprüft. Web v2745 schaltet den Alpha-Kanal um.
- `VFR-Multitool-Tracker.exe` · 201514329 Bytes · SHA-256 `218ca49c1c728109a9031a088d9c7a924c30976b71443e812f1508b39e8f0d2b`
