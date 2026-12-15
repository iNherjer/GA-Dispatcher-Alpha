# Tracker v715 Alpha – Neuer Gesprächskern für den Freiflug-Passagier

15.12.2026 · Origin Alpha · Web v2696 · EFB-Webassets 71501

## Änderungen gegenüber v714

- Der Freiflug-Passagier nutzt mit Gemini einen neuen Gesprächskern (docs/Freiflug-Passagier Umbauplan.md, Etappen 0 bis 3). Worte und Aktionen kommen aus einem Abruf. Das Sprechen ist ein Pflicht-Werkzeug, und es gibt kein Wort- oder Regex-Routing mehr.
- Werkzeuge: Tank, Wetter, Funkliste, nächste Plätze, Rausschauen, Verkehr ansehen und beobachten, Merken, Erinnern, Standby-Frequenz.
- Eine Frequenz ins Standby zu drehen ist ein Vorschlag mit fester Rückfrage. Gedreht wird erst nach Zustimmung zu genau diesem Vorschlag. Ein Vorschlag gilt nur für den nächsten Gesprächszug. Eine Korrektur ersetzt ihn, gleiche Frequenz unter anderem Namen gilt als Zustimmung.
- Ruhe stoppt nur das Melden von selbst, auf direkte Fragen antwortet der Passagier weiter.
- Eigeninitiative: fällige Erinnerungen und gesichteter Verkehr. Drückt der Pilot die Sprechtaste, hat er Vorrang. Eine unterbrochene Erinnerung kommt danach wieder, eine Verkehrsmeldung nur, solange sie höchstens 20 s alt ist.
- Diagnose: `COMPANION_CORE selected=v2`, Zugzeilen `COMPANION_TURN … core=2`, `COMPANION_TOOL`, `COMPANION_INITIATIVE`, `COMPANION_API`. Logs enthalten keine Worte des Piloten. Die `-erkannt.txt`-Dateien zeigen jetzt auch bei Companion-Beiträgen den erkannten Text.
- Noch nicht im neuen Kern: Gedächtnis über Flüge hinweg, Ortswissen, Zielvorschläge und Ausflüge, Landschafts-Initiative, Englisch. OpenAI-Stimmen bleiben beim alten Weg.
- Notausgang zum alten Weg: `companion-core.json` mit `{"core":"legacy"}` im Tracker-Datenordner, wirkt ab dem nächsten Tracker-Start. Der alte Weg wird nach Abschluss des Umbaus entfernt.

## Feldtest

Zuerst am Boden: Begrüßung, Ruhe und wieder reden, Tank, Wetter, Funkliste, nächste Plätze, Rausschauen. Dann Standby mit Bestätigung, Korrektur und Themenwechsel; nach dem Themenwechsel darf ein späteres Ja nichts auslösen. Danach Merken und Erinnern. Auf die Zeit vom Loslassen der Sprechtaste bis zum ersten Ton achten (erwartet 3 bis 4 s, Streaming folgt in Etappe 2b), auf ehrliche Zusagen und auf den Ton. Verkehrsmeldungen erst im Flug.

Desktop-Installer, EFB-Community-Paket, Mindestversion und Stable bleiben unverändert. Windows, MSFS-EFB, das echte Funkgerät und die Kartenabfrage sind noch im Feld zu prüfen.

## Verifikation

- Tracker-Lauf vor dem Release-Commit: 2.245 bestanden, 2 übersprungen, 0 Fehler. Live-Probe mit echtem Gemini und Werkzeugkasten auf Testdaten (18 Bodensätze plus Nachprobe): Auskünfte richtig, jede Frequenz genau einmal gedreht.
- Quellstand `fedd82b6d` · [Release v715](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v715)
- Windows x64 · 200.896.460 Bytes · öffentlicher Download bytegleich mit dem Build
- SHA-256 `5ba97b153fe51aee5e6b61d44f39b2b8459502a1f0f23c3f37d0e14737dde405`
