# Tracker v678 Alpha – Pax-Ausguck

Der Tracker liefert EFB-Webassets mit Revision 67801. Keine neue Desktop-App (1.7.6 bleibt; die
Desktop-Meldung zum Schweigen wartet weiter in der Release-Warteschlange).

- **Pax-Ausguck:** Der Pax meldet von sich aus anderen Verkehr, den er sieht. Sichtfeld nach vorne und
  rechts (er sitzt rechts), etwa 10 bis 4 Uhr; 10 bis 11:30 Uhr nur bedingt, hinten links nie. Bis 5 NM,
  begrenzt durch die Sicht, nicht in Wolken. Je näher, desto schneller entdeckt (5 NM ~2 min, 2 NM ~30 s,
  unter 1 NM wenige Sekunden). Jedes Flugzeug einmal, zwischen zwei Meldungen 60 s; Verkehr mit laufender
  Warnung meldet er nicht nach. Meldung in der Rolle mit Uhrzeit-Richtung und höher/tiefer, ohne Meilen,
  Fuß oder Typ; sie steht danach im Gesprächsverlauf.
- **„Luftraum beobachten“:** neue Pax-Frage im Menü (Web und EFB) und per Sprache („Halt mal die Augen
  offen“, „Keep an eye out for traffic“). Der Pax bestätigt; 10 Minuten lang entdeckt er dreimal so schnell
  (Meldeabstand 30 s).
- Web-Teil (Menüknopf, Sprachregel, Englisch) live seit v2618. Details: `docs/Pax Conversation Plan.md`,
  Prüfung: `docs/Intercom Pruefprotokoll.md` Abschnitt H. Logs `PAX_TRAFFIC …`.

## Im Simulator prüfen

- Verkehr vorne/rechts in der Nähe wird irgendwann gemeldet, Richtung und höher/tiefer stimmen.
- Nach „Luftraum beobachten“ spürbar schneller; links nur selten, hinten links nie.

## Artefakt

- Wird nach dem Build ergänzt.
