# Tracker v744 Alpha – Tankerinnerung, Missions-Intercom v2 zum Testen

23.12.2026 · Web unverändert (v2737) · EFB-Webassets 74401 · Desktop unverändert (1.7.26 Alpha-Download, 1.7.25 regulär)

## Änderungen gegenüber v743

- **Tankerinnerung** (Freiflug-Passagier, Umbauplan §23.15): meldet sich, wenn die Spritmenge unter eine Grenze fällt, insgesamt oder im linken bzw. rechten Tank, in Gallonen, Litern oder Prozent. Die Zusage nennt immer Menge und Einheit.
- **Behoben:** Tankbitten wurden bisher als Höhenerinnerung gestellt (10 Gallonen als 10 Fuß).
- **Andere Messwerte** wie Geschwindigkeit, Restflugzeit oder Tankunterschied kann er nicht überwachen und sagt das jetzt.
- **Missions-Intercom v2** (Umbauplan §26, Paket M1): Der Missionspassagier beantwortet freie Fragen mit denselben Werkzeugen wie der Freiflug-Passagier. **Ausgeschaltet**, der bisherige Weg bleibt Standard.

## Missions-Intercom v2 einschalten

Im Tracker-Datenordner die Datei `mission-intercom.json` mit dem Inhalt `{"core":"v2"}` anlegen und den Tracker neu starten. Nötig ist Gemini als Anbieter. Im Log steht `MISSION_INTERCOM core=v2`. Zum Ausschalten die Datei löschen und neu starten.

## Feldtest

- Tankerinnerung mit einem Standardflugzeug und der Comanche: gesamt, je Tank, schon unter der Grenze, nach dem Nachtanken.
- Mit v2: Fragen zu Auftrag, Ladung, Funk, Position, Tank und Landschaft, Bitte um Verkehrsausschau, eine Aufgabe für später.
- Im Log: `COMPANION_TOOL`, `MISSION_PAX_TURN`, `MISSION_PAX_TOOL`.

## Bekannt

- v2: Auf ein knappes „Ja, mach“ nach einem Angebot kann der Aufgabenplaner falsch reagieren. Standby läuft weiter über den bisherigen Weg.
- v2: Ob Bitten ohne passendes Werkzeug beim falschen landen, ist nicht geprüft.

## Verifikation

- 2.661 Tracker-Tests bestanden, zwei übersprungen (in sauberer Kopie des Release-Stands), dazu 21 Profil-Tests und der Cloud-Abgleich. Ohne Schalter sind 357 Sprachaufträge aus neun Missionstests gleich wie in v743.
- Live-Proben mit Gemini: Umbauplan §23.15 und §26.11. Unter Windows, im Sim und im MSFS-EFB noch nicht geprüft.
- Release-Commit `5f85f826e`. Öffentlicher Download bytegenau geprüft.
- `VFR-Multitool-Tracker.exe` · 201453957 Bytes · SHA-256 `42ec08d072eaad8a48bb2a77e5a4faa39a1edc82cb4ebbabdd33c1574030f50a`
