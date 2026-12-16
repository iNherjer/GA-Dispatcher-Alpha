# Tracker v719 Alpha – Wetter, Warnungen und Platz im Freiflug

16.12.2026 · Origin Alpha · Web v2700 · EFB-Webassets 71901

## Änderungen gegenüber v718

Gilt für die Kartenwerkzeuge in Web und EFB, wenn keine Route geplant ist und eine Live-Position vorliegt:

- **Wetter:** Punkte „Hier“, „Voraus 15 NM“ und „Voraus 30 NM“ in Flugrichtung, mit derselben Quelle und Bewertung wie entlang einer Route.
- **Warnungen:** Lufträume auf den nächsten 20 NM in Flugrichtung, mit Höhen und Frequenzen, ohne Höhenbewertung. Die Routen-Warnungen und die Karte bleiben unberührt.
- **Platz:** Der nächste Platz aus Nearest steht vor Start und Ziel.

Mit Route bleibt alles wie bisher.

## Feldtest

Ohne Route im EFB Wetter, Warnungen und Platz öffnen. Prüfen, ob die Punkte in Flugrichtung liegen, ob die Lufträume voraus stimmen und ob der nächste Platz passt. Nach einer Kursänderung von mindestens 30° sollten Wetter und Warnungen neu laden.

Desktop-Installer, EFB-Community-Paket, Mindestversion und Stable bleiben unverändert.

## Verifikation

- Tracker-Lauf: 2.247 bestanden, 2 übersprungen, 0 Fehler. `tools/radio-menu.test.cjs` 14/14, `tools/mission-weather.test.cjs` 15/15, i18n-Prüfung ok.
- Im Browser geprüft:
  - EDTW Kurs 200: Wetter an drei Punkten.
  - EDTQ Kurs 180: Stuttgart CTR, C und D.
  - Platzkarte EDTW mit Frequenz, Piste und Wetter.
- Quellstand `2bb7d80a5` · [Release v719](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v719)
- Windows x64 · 200.918.647 Bytes · öffentlicher Download bytegleich mit dem Build
- SHA-256 `4f6e397a73051730a7a62b0ee6f9c1c04c089bc5cea251a3087733fe0a14f53c`
