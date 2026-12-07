# Tracker v687 Alpha – Intercom: keine erfundenen Erkennungstexte, schlanke Schreibhilfe, Kirchturm-Suche

Nur Tracker; Desktop 1.7.14 bleibt.

- **Befund (Testprotokoll 07.12.2026, 6 Sätze × 3 Durchgänge, ausgewertet auf dem Testsystem):**
  3 Flash Preview (Qualität) schrieb in 3 von 7 Aufnahmen nach dem echten Satz frei weiter – aus Ladung
  („Rucksack mit warmer Kleidung“), Sehenswürdigkeiten, Konzerttitel und Fliegerwörtern der Schreibhilfe – bis zur
  Kürzung bei 300 Zeichen. Der erfundene Text landete im Gesprächsverlauf. Flash-Lite: 2,9–6,9 % Wortfehler
  („da vor“, „Dann“ statt „Wann“), keine Erfindungen. „Siehst du da vorne links den Kirchturm?“ löste keine
  Landschaftssuche aus (nur ganze Wörter „Kirche“/„Turm“ bekannt).
- **Längenprüfung** (`tracker-voice-service.js`): Mehr als 25 Zeichen je Sekunde Aufnahme (mindestens 40 erlaubt)
  → Antwort verworfen, nächstes Modell gefragt; Log `PAX_STT model=… status=implausible chars=… audioMs=…`. Kein
  Modellwechsel für den Rest des Fluges. Echte Sprache lag bei höchstens 15 Zeichen/s, Erfindungen bei 104–180.
  Kürzung auf 450 statt 300 Zeichen, damit 15 s Dauerreden durchgeht.
- **Schreibhilfe nur noch Namen** (`mission-pax-speech-core.transcriptionHints`): Pax-Name, Start, Ziel, Zielort
  (höchstens 3 Wörter je Eintrag). Keine Ladung, Sehenswürdigkeiten, Titel und Fliegerwörter mehr; ohne Mission
  keine Schreibhilfe.
- **Landschaftssuche erkennt zusammengesetzte Wörter** (`mission-pax-landscape-core.js`): Kirchturm, Kirchtürme,
  Klosterkirche, Münster, Kathedrale; alles auf „-turm“ (Fernsehturm, Wasserturm). Ortsnamen wie „Kirchheim“ lösen
  keine Kirchen-Suche aus. Betrifft nur Intercom-Landschaftsfragen.
- EFB-Assets 68701 (nur Revision), Web v2635. Nächster Schritt: zweistufige Such-Aktion durch die KI
  (`docs/Pax Conversation Plan.md`, Abschnitt „Such-Aktion“).
