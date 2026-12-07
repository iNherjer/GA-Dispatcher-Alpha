# Tracker v690 Alpha – Intercom: Pax schaut ohne Füllsatz nach und antwortet einmal

- **Befund (Testflug 07.12.2026, v689):** Frage nach dem Dorf rechts → zwei Antworten. Die erste („frag mich nicht,
  ich kenne mich nicht aus …“) war statt eines kurzen Füllsatzes eine ganze Ausweichantwort mit Such-Aktion, die
  zweite nannte den Ort, widersprach der ersten, klang wie eine eigene Entdeckung und war erst ~45 s nach dem
  Loslassen der Taste fertig gesprochen.
- **Kein Füllsatz mehr:** Mit `look_outside` ist die erste KI-Antwort nur noch die Entscheidung (nur die
  Aktionszeile, Text wird verworfen und nie gesprochen; Log `VOICE_PAX_DECISION`, `MISSION_BOARDING_VOICE_DECISION`).
  Sofort danach entsteht die eine Antwort mit den Kartentreffern als normale Stimme.
- **Antwort statt Aussage:** Der Pax antwortet direkt auf die Frage des Piloten, kurz, ohne sein Anliegen.
- **Faktenregel** widerspricht der Such-Aktion nicht mehr („weiß ich nicht“ gilt nicht für Fragen nach draußen).
- Entfernt: Füllsatz-Prompt, `afterEffectId`, Warten auf den Füllsatz in der Boarding-Voice, Parallelspur in der
  Sprachspur, Start der zweiten Antwort aus der Gesprächszeile.
- Echte Probe (Lite): 8/8 Entscheidungen richtig, Antwort samt Sprachausgabe nach 6,9–8,3 s, 96–163 Zeichen.
  Details `docs/Pax Conversation Plan.md`, Abschnitt „Tracker v690“.
- EFB-Assets 69001 (nur Revision), Web v2642.

## Prüfen im Flug

- „Was ist das für ein Dorf rechts von uns?“ → genau eine Antwort mit Ortsnamen, als Antwort formuliert.
- Log: `VOICE_PAX_DECISION … discardedChars=0`, `PAX_LANDSCAPE by=ai from=decision … hits=`, danach nur eine
  `VOICE_TEXT` mit der Antwort.
- „Wie geht es dir?“ → normale Antwort, kein `VOICE_PAX_DECISION`.

## Artefakt

- `VFR-Multitool-Tracker.exe` aus Commit `af2fd07cb` (Tag `v690`), 177386510 Bytes,
  SHA-256 `9bc5c990b643e9fba1009259035112ad3bc3e49ef3c8d974af490641939e5482`; enthält v690, 69001,
  `VOICE_PAX_DECISION`, kein `afterEffectId` mehr.
- Tracker-Tests 1752 (1750 bestanden, 2 übersprungen, 0 Fehler).
- Öffentlicher Download bytegenau geprüft; Alpha-Kanal aktiv seit Web v2643 (07.12.2026). Kein Windows-Test.
