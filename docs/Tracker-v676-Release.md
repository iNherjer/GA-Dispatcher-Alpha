# Tracker v676 Alpha – Intercom E6: Gespräch, Filter, Textfeld im EFB

Der Tracker liefert EFB-Webassets mit Revision 67601. Keine neue Desktop-App (1.7.6 bleibt; die
Desktop-Meldung zum Schweigen wartet in der Release-Warteschlange).

- **Textfeld im EFB:** Intercom-Fenster (ICS) mit „Frag den Passagier …“, nur bei `paxFreeQuestion`.
- **Gesprächsverlauf:** `state.voice.paxConversation` speichert Frage und tatsächliche Antwort; die freie
  Frage knüpft an die letzten drei Wortwechsel an.
- **Vorfilter** (`tracker-pax-guard-core.js`): Beleidigung → Pax reagiert gekränkt, ohne dass der Wortlaut
  an die KI geht; harte Inhalte → fester Ablenkungssatz ohne KI.
- **Schweigen:** zwei Treffer in 10 Minuten → 5 Minuten `pax_silent` für freie und Menüfragen.

## Im Simulator prüfen

- Prüfprotokoll `docs/Intercom Pruefprotokoll.md`, Punkte A7 und G1–G6; Log `PAX_GUARD`.

## Artefakt

- [Tracker v676 Alpha](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v676) aus Commit `40c65cca9`.
  Windows-x64-EXE mit 177347918 Bytes, SHA-256 `145fa7be8dd06724820c54c69e276fab4e73031ce0081cb6424523138799e247`.
- Öffentlicher Download bytegenau geprüft. Aktivierung im Tracker-Alpha-Kanal. Tests: 1701 bestanden, 2 übersprungen.
