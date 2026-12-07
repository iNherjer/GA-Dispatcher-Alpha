# Tracker v692 Alpha – Pax: Lagesatz „Jetzt“ aus echten Werten

- **Befund (Testflug 07.12.2026, Log-Abgleich):** Am Boden (gs 0, nie in der Luft) sprach der Pax bei freien
  Fragen von „hier oben“ und „gleich da“. Die Phase kam an („am Boden, Rollen zum Start“), aber: kein Hinweis,
  dass das Flugzeug steht und der Flug noch nicht begonnen hat; Kartentreffer in mehreren NM beim Hinausschauen;
  Gesprächsverlauf mit „von hier oben“. Menü-Knöpfe hatten gar keine Phase (Tester-Log 06.12.: „Baumkronen da unten“).
- **Lagesatz „Jetzt“** (positiv, nur echte Werte, User-Vorgabe): Flugplatz, steht/rollt mit kt, Startbahn oder
  Rollweg/Vorfeld, Motor läuft/aus (`engRpm`, neu an die Pax durchgereicht), Höhe über Grund, Reststrecke,
  Wolken („draußen nur Grau“), was als Nächstes kommt. Erste Zeile der Lage bei freien Fragen, direkt vor jeder
  Knopf-Frage (auch Wohlbefinden/Ladung/Wetter). Wird bei jeder Frage aus der aktuellen Telemetrie neu gebaut.
- Gesprächsverlauf: „wo ihr gerade seid, sagt allein der Jetzt-Satz“. Hinausschauen am Boden nur bis 2 NM,
  „fast unter uns“ → „ganz nah“ (Log `PAX_LANDSCAPE … ground=<alle Treffer>`). Wetterzeile nennt Regen/Schnee.
  Zusatzdaten „Befinden bisher“ statt „seit Start“.
- Echte Probe (Lage aus dem Log, alter Verlauf): Flash-Lite 5/16 → 0/16, 3.8 Flash 0/16 → 1/16 (Antwort korrekt);
  in Wolken keine Landschaft. Web ohne Zustand unverändert.
- EFB-Assets 69201 (nur Revision), Web v2646.

## Prüfen im Flug

- Am Stand/Rollhalt: „Wie findest du es bisher?“ → keine Aussicht von oben, Bezug auf den bevorstehenden Start.
- Knopf Wohlbefinden am Boden → keine Landschaft von oben.
- Am Boden „Was ist das für ein Dorf?“ → nur Nahes oder ehrliche Vermutung; Log `ground=`.

## Artefakt

- `VFR-Multitool-Tracker.exe` aus Commit `31c6ab5ab` (Tag `v692`), 177394605 Bytes,
  SHA-256 `9b145dd48ff3f03b367b1864a465722fb504e4f830c2d10607e2eeb3a22eb075`; enthält v692, 69201, `nowText`,
  `GROUND_VIEW_NM`.
- Tracker-Tests 1757 (1755 bestanden, 2 übersprungen, 0 Fehler).
- Öffentlicher Download bytegenau geprüft; Alpha-Kanal aktiv seit Web v2647 (07.12.2026). Kein Windows-Test.
