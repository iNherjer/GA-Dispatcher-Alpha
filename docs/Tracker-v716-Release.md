# Tracker v716 Alpha – Funk für den Freiflug-Passagier

15.12.2026 · Origin Alpha · Web v2697 · EFB-Webassets 71601

## Änderungen gegenüber v715

- Funkliste ohne geplante Route: Zur zuständigen Stelle kommen jetzt die Umgebung hinzu, also Lufträume mit Funkstellen (FIS, Kontrollzonen und ähnliche) und Plätze bis 30 NM mit allen Frequenzen. Mit Route bleibt die Liste unverändert.
- Standby-Frequenz findet die zuständige Stelle beim Namen („Langen“), die Plätze und Lufträume der Umgebung (Platz vor Luftraum) und bei bloßem „Turm“ den nächsten Platz bis 10 NM.
- Der letzte Schritt eines Antwortzugs bietet nur noch Sprechen an. Statt der Schleife „nicht verstanden“ sagt der Passagier ehrlich, was nicht ging.
- Stationsnamen aus der Datenbank werden lesbar gesprochen („Langen Information“ statt „LANGEN INFORMATION“, ohne „[CTR]“).
- Der Missions-Pax nutzt dieselbe Funkliste: Ohne Route bekommt auch er die Umgebung.

## Feldtest

Am Boden ohne Route: „Welche Frequenzen gibt's hier?“, „Leg mir Langen aufs Funkgerät“, „Ja“, dann einen Platz der Umgebung, eine Korrektur und einen Sender, den es nicht gibt. Prüfen, ob die Frequenz wirklich im Standby von COM 1 steht.

Desktop-Installer, EFB-Community-Paket, Mindestversion und Stable bleiben unverändert.

## Verifikation

- Tracker-Lauf: 2.247 bestanden, 2 übersprungen, 0 Fehler. Live-Probe ohne Route mit echtem Gemini (12 Abrufe): Langen, Winzeln und Freiburg Turm samt Korrektur jeweils genau einmal gedreht, unbekannter Sender ehrlich beantwortet.
- Quellstand `06b524f8f` · [Release v716](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v716)
- Windows x64 · 200.903.021 Bytes · öffentlicher Download bytegleich mit dem Build
- SHA-256 `990cedbcb11cd2a91cabd080a88c0d73620700485c471c3c0ccfb02beefa3b24`
