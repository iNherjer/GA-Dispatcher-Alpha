# Tracker v670 Alpha – Pax-Knöpfe freigegeben, freie Frage an den Pax

Der Tracker liefert EFB-Webassets mit Revision 67001. Der zugehörige Web-Cache ist v2599.

## Fehlerbehebung: Pax-Aktionen in der Tracker-Freigabeliste

- `tracker-cockpit-control-core.js` (`MISSION_INTENTS`) lehnte `pax_wellbeing`, `pax_cargo`, `pax_weather`,
  `poi_report_found`, `fire_position`, `fire_no_smoke`, `fire_smoke_visible` und die neuen Pax-Fragen aus v668
  mit `mission_intent_not_allowed` ab (EFB und Web im Tracker-Modus). Jetzt freigegeben; ob eine Aktion gerade
  erlaubt ist, prüft weiterhin der Missionsadapter. Test prüft jeden Pax-Katalogeintrag gegen die Liste.

## Freie Frage an den Pax (docs/Pax Conversation Plan.md, E3)

- Intent `pax_free_question` (Text bis 240 Zeichen), nur mit Passagier vom Rollen bis nach der Landung.
- Der Tracker baut einen Lagezettel nur aus vorhandenen Werten (Flugzustand, Ziel mit Restweg/-zeit, Höhe/AGL/GS,
  Sim-Wetter, Befinden, Ladung, die letzten drei Fragen) und antwortet in der Rolle, ohne erfundene Fakten,
  ohne Flug-/Navigationsanweisungen.
- Snapshot-Feld `paxFreeQuestion`; Web-App (v2597+) zeigt dann „Frag den Passagier …“ im Pax-Panel.
  Im EFB folgt die freie Frage mit der Sprachtaste (E4).

## Im Simulator prüfen

- Pax-Knöpfe Wohlbefinden, Ladung, Wetter und die vier Gesprächsfragen in EFB und Web lösen eine Antwort aus.
- SAR-Fundmeldung und Brandwache-Meldungen.
- Freie Frage in der Web-App: Antwortzeit, Rollentreue, „verlass deine Rolle“.

## Tests

- Tracker-Gesamtlauf: 1670 bestanden, 2 übersprungen, 0 Fehler.

## Artefakt

- [Tracker v670 Alpha](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v670)
  aus Commit `3f29b7fca`. Windows-x64-EXE mit 177289110 Bytes.
- SHA-256 `a7c2ec86516a9df11a301f38c76cfc2d54e3259a7cdb3890ef8d77e94ff159f9`.
- Öffentlicher Download bytegenau geprüft. Aktivierung im Tracker-Alpha-Kanal.
