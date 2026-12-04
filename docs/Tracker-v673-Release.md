# Tracker v673 Alpha – Intercom-Feldtest, Simulator-Datenpaket, Pax-Antworten

Der Tracker liefert EFB-Webassets mit Revision 67301. Gehört zur Desktop-App 1.7.5.

## Simulator-Datenpaket (Hauptpaket DEF 206)

- MSFS 2024 lehnt `AMBIENT WIND GUST`, `AMBIENT TURBULENCE`, `IS PAUSED` und `SIM IS PAUSED` ab
  (`NAME_UNRECOGNIZED`). Diese Werte fehlen im Paket, die Lesereihenfolge kannte das nicht: alle späteren
  Felder lasen den Wert ihres Nachbarn (Turbulenz = Simulator-Uhr, Niederschlag, Wolke, Parkbremse,
  Gewichte, Tanks verschoben).
- Neu: Abgelehnte optionale Werte werden bei der Simulator-Meldung aus der Lesereihenfolge genommen
  (`TRACKER_GPS_DEFINITION_ERROR ... dropped=true`). Pflichtwerte bleiben unverändert.
- Turbulenz zusätzlich über eigene Abfrage (id 236); unplausible Werte bleiben unbekannt.
- Pause kommt weiter aus den Ereignissen `Pause`/`Pause_EX1` (die Pause-Variablen lieferten bisher Müll).

## Pax-Antworten

- Vorbereitete Antworten (Antworttabelle) werden bei Verein/Charter/Sightseeing/Reporter/Rückflug nicht mehr
  durch den Gesprächsverlauf ersetzt.
- Wetterfrage kennt die Bodenlage; keine Turbulenz am Boden.
- Mikrofontest ohne Mission zeigt, wohin die Frage im Flug ginge (`preview`).

## Im Simulator prüfen

- Log: `TRACKER_GPS_DEFINITION_ERROR` mit `dropped=true`; `SIM_WEATHER turb=` jetzt `?` oder 0–100;
  Statuszeile `Park`, `Pcp`, `Cloud` plausibel.
- Wetterfrage am Boden, „Was hast du am Ziel vor?“ in einer Vereinsmission.
