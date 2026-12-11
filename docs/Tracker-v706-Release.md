# Tracker v706 Alpha – Feldtest-Nachzug Pax-Aufgaben, Tanks, „nicht verstanden“

Anlass: Testflug des Users am 11.12.2026 mit v705 (nur am Boden) und Wünsche aus der Auswertung.
Details stehen in `docs/Pax Tasks.md`.

## Was sich ändert

- **Routen-Auslöser erst nach dem Start:** „10 Minuten vor Ziel“, Wegpunkt und Routenanteil lösen am Boden vor dem
  Start nicht mehr aus.
- **Erinnerung als Bitte des Piloten:** Die fällige Meldung klingt wie eine Erinnerung an seine eigene Bitte und
  nicht wie eine Aufforderung.
- **Tankanzeige im Gespräch (`check_fuel`):** Die Anzeige nennt Gallonen, Liter und Pfund, auch bei Flugzeugen, die nur
  das Gewicht melden. Dazu kommen Füllstand in Prozent, linker und rechter Tank sowie die Restflugzeit.
- **Treibstoff-Aufgaben nach Tank und Prozent:** Beispiele sind „wenn die Tanks halb voll sind“ und „wenn der linke Tank
  halb leer ist“. Dafür gibt es neue optionale SimVars für Tankgröße und Einzeltanks. Meldet das Flugzeug sie nicht,
  fragt der Pax nach einer Menge.
- **Verlorene Fragen:**
  - Freie Fragen scheitern nicht mehr an der Missionsrevision.
  - Der Desktop versucht es bis zu dreimal.
  - Geht eine Frage trotzdem verloren, sagt der Pax einen festen, je Stimme gespeicherten Satz, etwa „nicht
    mitbekommen“. Kam die Frage, während er noch sprach, fragt er nach: „Was hattest du gerade gesagt?“
  - Bei Stille oder Rauschen bleibt er still.
- **Weitere Korrekturen:**
  - Die Landung zählt erst nach dem Ausrollen.
  - Veraltete Fälligkeiten verfallen nach 3 Minuten.
  - Späte Nachschau-Antworten kommen noch bis 2 Minuten.
  - Der Ja/Nein-Abruf wartet höchstens 2 s.
- **Am Boden vor dem Start:** Timer laufen, sobald der Pax sitzt, und die Tankanzeige geht auch im Stand. Freie
  Fragen vor dem Start werden jetzt wirklich gesprochen. Seit v691 nahm die Mission sie an, die Sprachausgabe schloss
  sie aber still ab.
- **Wetterwechsel- und Zeitsprung-Ansage:** Die Vorgabe sagt jetzt „Bleib kurz und beim Wetter.“ statt „höchstens
  zwei Sätze“. Eine Anekdote wird nicht ausdrücklich erwähnt, damit die KI sie nicht als Aufforderung liest
  (User 11.12.2026). Etwas Geschichte am Rand ist in Ordnung, solange sie passt. Der Code kürzt auf höchstens vier Sätze. Mehr als 1200 Zeichen
  bedeutet, dass das Modell die Vorgabe ignoriert hat; dann kommt der feste Rückfallsatz. Im Feldtest 11.12. hatte eine Ansage mit 1675 Zeichen zum
  Missionsthema das Intercom etwa 65 s blockiert. Log `VOICE_TEXT_LIMITED`.
- **Diagnose A2A Aerostar 600 und Legacy RG550:** Die Zeile `FUEL_A2A_DIAG` erscheint alle 5 min, wenn eine
  A2A-Tank-LVar einen Wert hat. Sie zeigt LVars gegen Standard-SimVars. Erst danach entscheiden wir, ob diese
  Flugzeuge eine eigene Tankquelle wie die Comanche brauchen.
- **Neue Logs:** `VOICE_PHRASE`, `PAX_NOT_UNDERSTOOD`, `PAX_SPEECH_NOT_UNDERSTOOD`, `VOICE_TEXT_LIMITED`, `FUEL_A2A_DIAG`.

Die EFB-Asset-Revision ist 70601, der Web-Cache v2678 (Aktivierung v2679). Web und EFB zeigen nichts Neues an.

## Prüfung

- Tracker-Suite grün.
- Live-Probe Planer: 5 von 5 Tank-Sätzen richtig (Prozent, links, rechts, Gallonen, Restminuten).
- Im MSFS noch nicht geprüft.
- Feldtest:
  - Tankfrage und Treibstoff-Aufgabe nach Tank
  - eine verlorene Frage (Satz „nicht verstanden“)
  - „10 Minuten vor Ziel“ erst nach dem Start
  - Timer im Stand vor dem Start
  - eine freie Frage vor dem Start
  - ein Flug mit Aerostar oder Legacy: Log `FUEL_A2A_DIAG`
  - Logs `PAX_TASK`, `VOICE_PHRASE`, `PAX_NOT_UNDERSTOOD`, `VOICE_TEXT_LIMITED`

## Offen nach v706

- Tankquelle für die A2A Aerostar 600 (Flügel- plus Rumpftank) und die Legacy RG550 erst nach `FUEL_A2A_DIAG`-Logs.
  Bis dahin nutzen beide die Standard-SimVars.

## Veröffentlichung

- Alpha-Kanal aktiv, Web-Cache v2679.
- Öffentlicher Windows-Download bytegenau mit dem Build abgeglichen. Größe 177.702.100 Byte.
- SHA-256 `3ed5e915aa528921859801f3617803ed2a26989d3851473844cc93524a0b7eff`.
- [GitHub-Release v706](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v706)
