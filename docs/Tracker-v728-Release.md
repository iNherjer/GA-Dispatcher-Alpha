# Tracker v728 Alpha – Ausflüge mit dem Passagier planen und fliegen

17.12.2026 · Origin Alpha · Web v2714 · EFB-Webassets 72801

## Änderungen gegenüber v727

Freiflug-Passagier (neuer Gesprächskern), Etappe 7. Begründung und Ablauf: `docs/Freiflug-Passagier Umbauplan.md` §22–§22.3, Ablaufbild `analysis/companion-flight-modes-2026-12-17/index.html`.

- **Ausflug planen:** Aus dem Gespräch („Wir sollten mal wieder nach Freiburg“) hält Maren nach einer festen Frage einen Ausflug fest (`ausflug_planen`), ergänzt Vorhaben und Bodenziele, schlägt bei Bedarf einmal einen Platz vor (Sucher) und schreibt nach 5 min Ruhe, Flugende oder Sim-Ende ein kurzes Briefing. Gespeichert im Cloud-Feld `companionTrips` (ga.companion-trips.v1).
- **Web-App:** Die Ausflüge erscheinen unter Missionsanfragen. ✓ öffnet ihn als Freiflug mit Briefing, ✗ entfernt ihn; angenommen/zurückgestellt wird angezeigt.
- **Drei Flugarten:** Freiflug ohne Ziel, spontanes Ziel/Direct-To, geplanter Ausflug, jederzeit wechselbar. Zu Flugbeginn schlägt Maren einen geplanten Ausflug vor (sonst „Wohin?“), nach Nein fragt sie einmal nach einem anderen Ziel. `ausflug_starten` legt Route und Briefing vom Tracker (EFB-Briefing-Karte, App-Briefing-Fenster). Zurückstellen (`ausflug_verschieben`, `ohne_ziel_weiter`) räumt Route und Ziel ab, auch in der App, nur wenn sie noch dorthin fliegt. Direct-To während eines Ausflugs stellt ihn in derselben Frage zurück. Ändert die App die Route, fragt Maren einmal nach.
- **Gedächtnis:** Geflogene und zurückgestellte Ausflüge werden als Sitzungsnotiz vermerkt.

## Feldtest

- Im Gespräch einen Ausflug planen, Banner in der App prüfen, ✓ und im Sim fliegen: Route + Briefing im EFB?
- Flugbeginn mit geplantem Ausflug: Vorschlag, Ja/Nein; „Wo wollten wir nochmal hin?“, Ausflug starten, zurückstellen: Karte in App und EFB leer?
- Spontanes Direct-To während eines Ausflugs; Route in der App ändern.

Desktop-Installer, EFB-Community-Paket, Mindestversion und Stable bleiben unverändert.

## Verifikation

- Gesamte Suite: 2353 Tests, 2351 bestanden, 0 fehlgeschlagen, 2 übersprungen.
- Gemini-Live: Probe M–T (Planung, Vorschlag zu Flugbeginn, Ablehnen, Starten, Zurückstellen, Direct-To, Brandenkopf).
- EXE: 201.173.938 Bytes, SHA-256 `801ebfc96baeff3e634bfb944ab28f63a10f6b8a7a265e1486e9508741b63386`; öffentlicher Download geprüft.
