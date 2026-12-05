# Tracker v677 Alpha – kompakte Infofenster im EFB, Böen-Korrektur, Intercom-Textfeld

Der Tracker liefert EFB-Webassets mit Revision 67701. Keine neue Desktop-App (1.7.6 bleibt; die
Desktop-Meldung zum Schweigen wartet weiter in der Release-Warteschlange).

- **Infofenster im EFB:** GS/VS/ALT, AKTUELL und NEXT LEG mit kleinerer Schrift und engeren Zeilen
  (Flugplatz-Block im NEXT LEG 12 statt 18 px). Ein Klick ins Fenster (nicht auf Knopf/Frequenz, nicht
  beim Ziehen) minimiert: NEXT LEG nur Wegpunktname, AKTUELL nur Position, Telemetrie nur GS + Höhe;
  erneuter Klick vergrößert. Zustand bleibt gespeichert (Feld `min` in `ga_efb_tracker_info_boxes_v1`).
  Web schon live seit v2616.
- **Böen:** Ein Sprung im Grundwind (Laden, Wetterwechsel, Höhenschicht) gilt nicht mehr als Böe; gemeldet
  werden nur Spitzen über gleichbleibendem Grundwind (erstes und letztes Fensterdrittel ±3 kt).
- **Intercom-Textfeld im EFB:** „Rede mit dem Passagier …“ statt „Frag den Passagier …“
  (Englisch „Talk to the passenger …“).

## Im Simulator prüfen

- Klick in jedes Infofenster minimiert und vergrößert; Frequenz-Klick und ◀/▶ schalten nicht um; Ziehen
  verschiebt ohne Umschalten; Lesbarkeit in VR.
- Nach Laden/Windwechsel keine Böen-Meldung.

## Artefakt

- [Tracker v677 Alpha](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v677) aus Commit `306f824e0`.
  Windows-x64-EXE mit 177289952 Bytes, SHA-256 `024335d2507ed15b79bb7e55724451656de48ec74a0486dd0646143933cc1234`.
- Öffentlicher Download bytegenau geprüft. Aktivierung im Tracker-Alpha-Kanal. Tests: 1702 bestanden, 2 übersprungen.
