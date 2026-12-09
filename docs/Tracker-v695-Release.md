# Tracker v695 Alpha – Pax: Stimmung überall, Übelkeit hörbar im Ton, Gedächtnis je Modell, Sim-Ende nach dem Ausladen

- **Stimmung in allen Pax-Ansagen (User 09.12.2026):** STIMMUNG-Zeile im Missionskontext (Web `passenger-voice.js`),
  feste „Vorfreude“ in den Persona-Vorgaben ersetzt; Anflug ohne „bleib positiv“, Abschied ohne „schließ positiv ab“
  (fair zum Piloten, Dank bleibt). Befinden aus der Flugbewertung in Anflug und Abschied als kurzer Halbsatz; im
  Intercom nur „Wenn er nach deinem Befinden fragt: …“ (Probe: als Lagezeile 4–5/10 Antworten ungefragt vom Magen).
- **Übelkeit hörbar im Ton:** neuer abklingender Übelkeitswert (`tracker-pax-nausea-core.js`), getrennt von der
  Flugbewertung; Empfindlichkeit aus den Pax-Toleranzen; Stufen 30/50/80 färben die Stimme („tapfer“), nicht den Text.
  Einmalige Andeutung beim Anstieg und bei der Erholung (nächste freie Intercom-Frage), ab 50 % kürzere Antworten.
  Übelkeits-Ansage hängt jetzt an diesem Wert (≥ 50 / ≥ 80) und darf nach voller Erholung erneut kommen.
- **Intercom-Gedächtnis ganzer Flug:** bis 24 Wechsel, 4 h statt 30 min; Flash-Lite sieht 12 wörtlich, stärkere Modelle
  die kompakte Fassung (3 wörtlich + Fragenliste), je Versuch im Voice-Service (auch im Rückfall richtig).
- **Sim-Ende nach dem Ausladen** schließt die Mission ab (Flugbuch „completed“); vorher Unterbrechung wie bisher.
- **Textabbrüche gehärtet:** alle Gemini-Teile, `finishReason` im Log, Kürzung auf ganze Sätze; **Wetter** nur aus
  belegten Werten; **Intercom ab Einsteigen** (Pax sitzt und hat begrüßt).
- Web v2652, EFB-Assets 69501. Doku `docs/Pax Persona Roadmap.md`.

## Prüfen im Flug

- Ruppig fliegen (steile Kurven, G, starkes Sinken): Log `PAX_NAUSEA stage=…`; Stimme klingt angeschlagen ohne Worte,
  einmal Andeutung im Intercom (`PAX_NAUSEA nod=up`), ruhig weiterfliegen → nach einigen Minuten `nod=down`, ~15 min ok.
- „Wie geht es dir?“ ehrlich mit Richtung; andere Fragen ohne Magen.
- Lange Intercom-Unterhaltung: Rückfrage auf frühere Antworten (z. B. „Was hattest du vorhin gesagt?“).
- Nach dem Ausladen Sim beenden → `MISSION_SIM_END_CLOSE`, Flugbuch-Eintrag.
- `VOICE_TEXT … finish=` / `VOICE_TTS_READY … parts=`.

## Artefakt

- `VFR-Multitool-Tracker.exe` aus Commit `42ef259f9` (Tag `v695`), 177426867 Bytes,
  SHA-256 `51bc08d29e604f65eb5e8a448ba618715e5a7b2fbecce713e7e513e90e7ff41e`; enthält v695, 69501, Übelkeitskern, compactTalk, Sim-Ende-Abschluss.
- Tracker-Tests 1778 (1776 bestanden, 2 übersprungen, 0 Fehler); Root-Tests 225/225.
- Öffentlicher Download bytegenau geprüft; Alpha-Kanal aktiv seit Web v2653 (09.12.2026). Kein Windows-Test.
