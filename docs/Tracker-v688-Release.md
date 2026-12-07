# Tracker v688 Alpha – Intercom: der Pax schaut nach (Such-Aktion über die KI, Umgebungsspeicher)

Nur Tracker; Desktop 1.7.14 bleibt.

- **Such-Aktion über die KI** (User 07.12.2026): Ob nach etwas draußen gefragt ist, entscheidet nur noch die KI
  (`look_outside`, `mission-pax-intent-core.js`). Dann sagt der Pax einen kurzen Füllsatz („Moment, ich schau mal
  raus“), die Karte liefert die Treffer und eine zweite Antwort nennt sie („Müsste die Dreisam sein“). Die Wortliste
  löst keine Suche mehr aus – Fehlauslöser wie „Schau mal nach dem Rucksack, nicht dass der nach vorne rutscht“ oder
  „Nachher auf dem Weihnachtsmarkt will ich den Kirchturm anschauen“ entfallen. Eine neuere Frage verwirft die
  zweite Antwort. Log `PAX_LANDSCAPE by=ai from=text|played …`.
- **Zweite Antwort ohne lange Pause:** Sie wird schon erzeugt, sobald der Füllsatz-Text steht, und spielt direkt
  nach dem Füllsatz (nie davor, nie doppelt). Gemessen mit echten Abrufen: Pause nach dem Füllsatz 0–2,7 s statt
  4,0–6,3 s. Der Pax spricht dabei, als sähe er es selbst (keine „laut Karte“-Sätze).
- **Prüfung vor Auslieferung (07.12.2026):** Ohne Abspielgerät bzw. ohne Pax-Audio wartet die zweite Antwort nicht
  auf einen Füllsatz, der nie hörbar endet (sonst hätte die Sprachspur bis zu 60 s gehangen); Wartegrenze 20 s.
  „Pax an Bord“ für den Umgebungsspeicher wird einmal je Lauf ermittelt statt bei jedem Telemetrie-Takt.
- **Umgebungsspeicher statt Overpass** (`tracker-surroundings.js`, `tracker-vector-tile.js`): Overpass war im Feld
  nie erfolgreich (Zeitüberschreitung/502). Jetzt OpenFreeMap-Vektorkacheln (dieselbe Quelle wie „VFR Vektor
  (OSM)“), im Hintergrund rund ums Flugzeug geladen, solange ein Passagier an Bord ist: 4 km Nahbereich (Kirchen,
  Türme, Burgen, Gipfel, Seen, Flugplätze), 15 km Umkreis (Orte, Flüsse, Autobahnen). Abfrage in Millisekunden;
  läuft das Laden noch, wartet die Abfrage höchstens 2,5 s darauf. Log `SURROUNDINGS update …`.
- **Probe mit echten KI-Abrufen** (Freiburg, 3 Passagiere, 7 Sätze, 2 Durchgänge, Flash-Lite und 3.8):
  Hinschau-Fragen 36/36 erkannt, Rucksack/Pläne/Ankunftszeit 0/36 Fehlauslöser; „Links vom Weihnachtsmarkt steht
  übrigens die Kirche …“ mit Lite 3/6 hingeschaut (harmlos), mit 3.8 0/6.
- Verworfene Erkennungstexte (Längenprüfung v687) werden nie zur Frage und lösen damit auch keine Suche aus.
- EFB-Assets 68801 (nur Revision), Web v2638/v2639. Details: `docs/Pax Conversation Plan.md`, „Umsetzung Tracker v688“.

## Artefakt

- `VFR-Multitool-Tracker.exe` aus Commit `a101de187` (Tag `v688`), PE32+ x86-64, 177384685 Bytes,
  SHA-256 `a1de91b0599c849b0eb603fa9abed1113a44fe75f12f1256a9ce0d6e592fed3f`. Im Binary: v688, Assets 68801,
  Umgebungsspeicher, Kachel-Decoder, `look_outside`, `paxTextReady`, Wartesperre ohne Audio. Gebaut mit
  `--no-bytecode --public`.
- Tracker-Tests 1748 bestanden, 2 übersprungen. Öffentlicher Download bytegenau geprüft, Alpha-Kanal aktiv
  (Web v2639). Im MSFS/EFB noch nicht geprüft.
