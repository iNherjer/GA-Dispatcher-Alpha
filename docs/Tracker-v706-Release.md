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
- **Neue Logs:** `VOICE_PHRASE`, `PAX_NOT_UNDERSTOOD`, `PAX_SPEECH_NOT_UNDERSTOOD`.

Die EFB-Asset-Revision ist 70601, der Web-Cache v2678. Web und EFB zeigen nichts Neues an.

## Prüfung

- Tracker-Suite grün.
- Live-Probe Planer: 5 von 5 Tank-Sätzen richtig (Prozent, links, rechts, Gallonen, Restminuten).
- Im MSFS noch nicht geprüft.
- Feldtest:
  - Tankfrage und Treibstoff-Aufgabe nach Tank
  - eine verlorene Frage (Satz „nicht verstanden“)
  - „10 Minuten vor Ziel“ erst nach dem Start
  - Logs `PAX_TASK`, `VOICE_PHRASE`, `PAX_NOT_UNDERSTOOD`

## Bekannt, nicht in v706

- Eine im Stand vor dem Missionsstart gesetzte Zeit-Erinnerung meldet sich erst nach dem Start.
- Eine Wetter-Ansage (`weather_preset`) mit etwa 1675 Zeichen lief in einen TTS-Timeout und blockierte das Intercom
  etwa 65 s. Das gehört zu einem anderen Bereich und ist hier nicht behoben.
