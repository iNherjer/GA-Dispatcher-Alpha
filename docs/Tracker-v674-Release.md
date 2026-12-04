# Tracker v674 Alpha – Böen und Turbulenz aus den Flugwerten

Der Tracker liefert EFB-Webassets mit Revision 67401. Keine neue Desktop-App (1.7.5 bleibt).

## Böen und Turbulenz (User 04.12.2026)

- MSFS kennt `AMBIENT TURBULENCE` und `AMBIENT WIND GUST` nicht. Beide Werte werden jetzt in
  `tracker-turbulence-gust-core.js` aus dem berechnet, was der Pilot spürt (auch auf der Motion-Plattform).
- **Turbulenz:** schnelle G-Schwankung (Hochpass ~1 s) und Schwankung von `AIRCRAFT WIND Y` über 5 s,
  nur bei mindestens 4 Richtungswechseln. Manöver zählen nicht; in steilen Kurven (≥45°) nur der
  Vertikalwind; am Boden 0. G-Ausschlag 0,16 = 60 %, 0,28 = 80 % (wie die Bewegungsanalyse).
- **Böen:** höchster Wind der letzten 15 s, gemeldet ab 5 kt über dem Mittel.
- `AIRCRAFT WIND Y` steht als letztes Feld im Hauptpaket. Gestrichen: die vier unbekannten Namen und
  die eigene Turbulenz-Abfrage (id 236). Pause kommt nur aus `Pause`/`Pause_EX1`.

## Im Simulator prüfen

- Statuszeile `Gust` und `Turb`: am Boden `Turb 0%`, ruhige Luft niedrig, Thermik/Lee spürbar.
- Schwankt `Wind` bei Böenwetter? Sonst meldet der Tracker nie eine Böe.
- Turbulenzstufe gegen das Gefühl auf der Motion-Plattform.

## Artefakt

- [Tracker v674 Alpha](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v674) aus Commit `9860df344`.
  Windows-x64-EXE mit 177335479 Bytes, SHA-256 `7945eb93ac01d096aa897fea991bc6c6a0ff01164d452399d1d9f4e68fb3fc9e`.
- Öffentlicher Download bytegenau geprüft. Aktivierung im Tracker-Alpha-Kanal. Tests: 1696 bestanden, 2 übersprungen.
