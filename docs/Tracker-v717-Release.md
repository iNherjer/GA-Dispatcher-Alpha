# Tracker v717 Alpha – Radio und Nearest im Freiflug

15.12.2026 · Origin Alpha · Web v2698 · EFB-Webassets 71701

## Änderungen gegenüber v716

- Kartenwerkzeuge (Web und EFB): Plätze kommen jetzt aus der gehosteten Luftfahrt-Datenbank. Bisher gingen sie an die stillgelegte OpenAIP-bbox-Abfrage (HTTP 410), deshalb blieben Nearest und „Plätze entlang der Route“ leer.
- Radio-Menü im Freiflug: Ohne Route, aber mit Live-Position zeigt es die Lufträume am Flugzeug (FIS, CTR …), Plätze bis 30 NM mit allen Frequenzen und Funkfeuer bis 40 NM. Die Liste wird nach etwa 6 NM neu geladen. Mit Route bleibt alles wie bisher.

## Feldtest

Ohne Route im EFB das Radio-Menü und Nearest öffnen. Prüfen, ob FIS, Plätze und Funkfeuer der Umgebung erscheinen, ob sich Frequenzen rasten lassen und ob die Liste nach einem Stück Flug mitwandert. Mit Route prüfen, ob „Plätze entlang der Route“ wieder gefüllt ist.

Desktop-Installer, EFB-Community-Paket, Mindestversion und Stable bleiben unverändert.

## Verifikation

- Tracker-Lauf: 2.247 bestanden, 2 übersprungen, 0 Fehler. `tools/radio-menu.test.cjs` 14/14, i18n-Prüfung ok. Im Browser ohne Route bei EDTW geprüft: FIS Langen, 12 Plätze mit Frequenzen, 4 Funkfeuer, Nearest wieder befüllt.
- Quellstand `e92a1b44c` · [Release v717](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v717)
- Windows x64 · 200.910.816 Bytes · öffentlicher Download bytegleich mit dem Build
- SHA-256 `70587a52da8d9e4391355ff99f62ca0d4c3712079e63879b8bdaab26c16b06b0`
