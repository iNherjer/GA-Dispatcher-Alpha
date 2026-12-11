# Tracker v708 Alpha – Intercom-Dialoge und Funk-Bitten

Anlass: Feldtest des Users am 11.12.2026 spät mit v707. Details stehen in `docs/Pax Tasks.md`.

## Was sich ändert

- **Dialoge:** Die Aufgabenplanung sieht die letzten drei Intercom-Wechsel der letzten 10 min. „Na gut, dann mach das
  bitte“ bezieht sich auf das zuvor Besprochene.
- **Frequenz einstellen/eindrehen:** Der Pax legt die Frequenz immer in den Standby-Slot, statt abzulehnen. Er weiß, dass
  die Spracherkennung Namen falsch schreiben kann.
- **„Moment, ich rede noch“:** Der Hinweis kommt jetzt auch, während eine Antwort noch aussteht. Vorher sperrte die
  Mission ihn genau dann.

Die EFB-Asset-Revision ist 70801, der Web-Cache v2682. Web und EFB zeigen nichts Neues an.

## Prüfung

- Tracker-Suite 1831/1833 grün, 2 übersprungen.
- Planer-Probe:
  - Eindrehen → Standby 6/6
  - Nachsatz mit Gesprächsbezug 9/9
- Im MSFS noch nicht geprüft.
- Feldtest: Frequenz-Bitte mit Nachsatz, schnelle Frage während einer Antwort; Logs `PAX_TASK`, `PAX_NOT_UNDERSTOOD`.

## Veröffentlichung

- Alpha-Kanal aktiv, Web-Cache v2683.
- Öffentlicher Windows-Download bytegenau mit dem Build abgeglichen. Größe 177.706.376 Byte.
- SHA-256 `014208d28da48ebf46b29ae1bf48159806871b0f500cc23efd83926419ddb561`.
- [GitHub-Release v708](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v708)
