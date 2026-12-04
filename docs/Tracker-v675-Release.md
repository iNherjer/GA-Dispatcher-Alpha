# Tracker v675 Alpha – Pax kennt Rolle und Piste

Der Tracker liefert EFB-Webassets mit Revision 67501. Gehört zur Desktop-App 1.7.6.

- **Fachwissen je Rolle:** Bei freien Fragen richtet sich das Fachwissen nach der Rolle. Wer laut Rolle nicht
  selbst fliegt, antwortet zu Pisten, Rollwegen, Funk und Technik als Laie und sagt ehrlich, wenn er etwas
  nicht weiß.
- **Piste oder Rollweg:** `ON ANY RUNWAY` als letztes Feld im Hauptpaket. Am Boden (Rollen zum Start,
  gelandet) steht im Lagezettel „Position: auf einer Piste“ oder „nicht auf einer Piste (Rollweg oder Vorfeld)“.
  Ohne Wert vom Simulator keine Zeile.

## Im Simulator prüfen

- Statuszeile `Rwy Y/N/?`; kein `TRACKER_GPS_DEFINITION_ERROR` für `ON ANY RUNWAY`.
- Auf der Piste fragen „Stehen wir auf der richtigen Piste?“; privater Rundflug mit Laien-Pax.

## Artefakt

- [Tracker v675 Alpha](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v675) aus Commit `067afb569`.
  Windows-x64-EXE mit 177336589 Bytes, SHA-256 `e7abd3db59a08f1cb435278921589eb2d198dc2668c6e3a90b4574242708b7c3`.
- Öffentlicher Download bytegenau geprüft. Aktivierung im Tracker-Alpha-Kanal. Tests: 1697 bestanden, 2 übersprungen.
