# Tracker v709 Alpha – Meine Flugbegleiter

**Veröffentlicht am 14.12.2026.** Tracker nur für Alpha, Desktop für den regulären Updatekanal auf origin. Basis `893449d1e`. Desktop 1.7.18, Web-Cache v2684, EFB-Webassets 70901.

## So testet ihr die Freiflugbegleitung

1. Die Desktop-App über die reguläre Aktualisierung auf 1.7.18 bringen. Alternativ den Installer des Desktop-Releases verwenden. In der Desktop-App **Alpha** auswählen und prüfen, dass Tracker **v709** läuft. Für den ersten Test PC-Audio, PAX-Stimmen und die Sprechtaste einrichten. Für KI-Gespräche braucht der Tracker einen konfigurierten Anbieter.
2. In der verbundenen Alpha-Web-App unter **Einstellungen → Meine Flugbegleiter** Maren oder ein eigenes Profil als Standard auswählen, für Freiflüge aktivieren und speichern. Die erste Vorschau allein aktiviert noch niemanden.
3. Ohne laufende Mission im Simulator einen Freiflug beginnen. Eine App-Route ist optional. Der Begleiter ist bereits an Bord. Über die Desktop-Sprechtaste sprechen. Auf Karte und EFB lässt sich die Begleitung im Audiomenü einschalten, zehn Minuten pausieren oder ausschalten.
4. Eine gemeinsame Flugidee besprechen. Vor der Bestätigung Start, Ziel und Anlass prüfen. Der Tracker berechnet die bestätigte Idee im Hintergrund. Im Hauptmenü den Ausflug öffnen, die Vorschau prüfen und auf die Karte übernehmen. Ein zusätzlicher Besuch wird erst nach Zustimmung eingetragen.

Das Profil wird im jeweiligen Browser verwaltet. Der Tracker behält die zuletzt übermittelte Auswahl. Persönliche Dateierinnerungen sind optional und nach Pilot und Profil getrennt. Bestätigte Ausflüge speichert der Tracker separat. Sprach- und Textanfragen können Kosten beim eingestellten KI-Anbieter verursachen. Die Ortsrecherche lädt öffentliche Kartenkacheln und übermittelt dabei die Zielregion. Kartenorte belegen weder Öffnungszeiten noch Zugänglichkeit.

## Feldtest und Grenzen

- Bei einem Missionsstart übernimmt der Missionspassagier. Auch eine Mission ohne Passagier sperrt den Companion. Nach Missionsende mit frischer Telemetrie den Freiflug erneut ansprechen. Profil wechseln und die Trennung der Erinnerungen prüfen.
- Während eines übernommenen Ausflugs ESC öffnen und danach Ziel und Anlass erfragen. Eine kurze Unterbrechung erhält den Ausflug, kann aber den Nachweis für eine gemeinsame Flugerinnerung unterbrechen. Bei echtem Simulatorstopp muss der gebundene Flug enden.
- Bei Funkbetrieb und während Warnungen auf spontane Sprache achten. Mit geschlossener Web-App die Hintergrundplanung und nach dem Neustart die Liste prüfen. Nach der Landung das Flugbuch kontrollieren. Die Anzeige der Pistenabweichung setzt verwertbare Aufsetzdaten und eine eindeutige Piste voraus.
- Bei einem Fehler bitte Versionen, Flugphase, Audiogerät, Bedienfolge sowie erwartetes und tatsächliches Verhalten nennen. Keine PINs, Schlüssel, persönlichen Erinnerungen oder privaten Gesprächsinhalte beifügen.

## Auslieferungsstand

Die lokale Prüfung ergab 2093 bestandene Tracker-Tests, 193 Desktop-Tests und 43 weitere Prüfungen. Zwei Tracker-Tests benötigen eine externe Missionsdatei, drei Desktop-Tests Windows. Alle fünf wurden übersprungen.

Die Desktop-Aktualisierung gilt auch für Nutzer der Stable-Runtime. Ihr gewählter Tracker-Kanal bleibt erhalten. Der Companion benötigt die Alpha-Runtime v709. Der Simulatorlauf steht aus.  Die [Release-Übergabe](Flight%20Companions%20Uebergabe%20Release.md) beschreibt die Kanaltrennung. Weitere Details stehen im [Prüfprotokoll](Flight%20Companions%20Pruefung.md).

## Verifizierte Downloads

Beide Builds stammen aus `3db5d9d0c`. Die öffentlichen Downloads von EXE, Installer, Blockmap und Update-Metadaten stimmten bytegenau mit den lokalen Dateien überein.

| Release | Bytes | SHA-256 |
| --- | ---: | --- |
| [Tracker v709 Alpha](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v709) | 200754284 | `16d9eeaa80e373817e83cbe17128119250d61b448d98f39bd5f35e0f30bb8a4a` |
| [Desktop 1.7.18](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/tracker-desktop-v1.7.18) | 100608501 | `2c84d22a24417087251ced55c88601b5aa48054859d9aa588264561265d19e28` |

Der [Windows-Test](https://github.com/iNherjer/GA-Dispatcher-Alpha/actions/runs/49224997238) prüfte die veröffentlichte Tracker-EXE mit dem ausgelagerten Planer und dem Platzkatalog. Desktop 1.7.17 lud über einen isolierten Testfeed den passenden Installer. Nach Hashprüfung wurde dieser als stilles Upgrade installiert. Die aktualisierte App 1.7.18 startete mit der bisherigen Kanalauswahl und dem Produktionsfeed. Der Test umfasst keine Simulatorverbindung.
