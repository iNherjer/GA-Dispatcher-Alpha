# Tracker v718 Alpha – Standby findet alle Plätze der Umgebung

16.12.2026 · Origin Alpha · Web v2699 · EFB-Webassets 71801

## Änderungen gegenüber v717

- Funkliste im Freiflug: Die Umgebung umfasst jetzt bis zu 14 Plätze bis 30 NM. Nearest im Tracker liefert dafür 16 statt 10 Plätze. Bisher war die Liste bei 8 Plätzen abgeschnitten, und Segelfluggelände verdrängten größere Plätze wie Donaueschingen (Feldtest v717).
- Antwortzug: Im letzten Schritt ohne Werkzeuge erfährt das Modell, dass es nichts mehr nachsehen oder einstellen kann. Es verspricht dann keine Suche mehr, die nicht stattfindet.
- Standby-Rückfrage: Trägt die Frequenz schon den Stationsnamen, wird nur dieser genannt („Donaueschingen Information“).

## Feldtest

Bei Winzeln ohne Route „Leg mir Donaueschingen ins Standby“ sagen, mit Ja bestätigen und prüfen, ob 126,690 im Standby steht. Danach einen Sender nennen, den es nicht gibt: Es sollte ein ehrlicher Satz kommen, keine Zusage.

Desktop-Installer, EFB-Community-Paket, Mindestversion und Stable bleiben unverändert.

## Verifikation

- Tracker-Lauf: 2.247 bestanden, 2 übersprungen, 0 Fehler. Mit echten Daten bei EDTW nachgestellt: „Donaueschingen“ ergibt EDTD 126,690.
- Quellstand `2c731b627` · [Release v718](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v718)
- Windows x64 · 200.911.500 Bytes · öffentlicher Download bytegleich mit dem Build
- SHA-256 `19470fb5e0f9662d7abd77182c768da0bb55b58c26532ab4185bebd6cf0d04c2`
