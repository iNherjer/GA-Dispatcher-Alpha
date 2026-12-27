# Tracker v757 Alpha – Mildere Übelkeit, altes Missions-Intercom entfernt

27.12.2026 · Web v2761 · EFB-Webassets 75701 · EFB-Paket (0.4.28) und Desktop (1.7.27) unverändert

## Änderungen gegenüber v756

- **Übelkeit:** Ein Manöver zählt nur noch mit seinem stärksten Wert, nicht mehr mit Schräglage, g-Kraft und Sinkrate zusammen. Das gilt für alle Passagiere und die Freiflug-Begleitung. Mehrere wilde Manöver hintereinander machen weiterhin übel.
- **Fluglehrer:** Er verträgt deutlich mehr (Faktor 0,4). Von ihm angesagte Übungen zählen nicht, solange sie im üblichen Rahmen geflogen werden.
- Die Flugbewertung bleibt unverändert.
- **Missions-Intercom (M4):** Mit Gemini gibt es nur noch den neuen Weg. Der Umschalter `mission-intercom.json` bzw. `GA_MISSION_INTERCOM` mit `legacy` wird ignoriert und im Log vermerkt. OpenAI und der Betrieb ohne Schlüssel bleiben unverändert.
- **Ausfall einer Antwort:** Der Passagier bittet mit einem festen Satz um Wiederholung und sagt nichts mehr zu, was niemand ausführt.

## Feldtest

- Mit dem Fluglehrer ein einzelnes steiles Manöver fliegen: keine Übelkeitsansage.
- Im Missionsflug etwas merken lassen, eine Erinnerung setzen, eine Frequenz in den Standby stellen und eine Aufgabe streichen: alles wie bisher.
- Log: `MISSION_INTERCOM core=v2` beim Start; `MISSION_PAX_TURN ok=0` zählt mögliche Ausfälle.

## Verifikation

- Unter Windows und im Simulator noch nicht geprüft.
- Tracker-Tests: 3022 bestanden, 2 übersprungen, 0 rot. Übrige Tests: 17 rot, 15 davon auch auf v756, 2 wegen eines fehlenden Pakets im Testordner.
- Probeflug mit `--lang`: 45 von 45.
- Release-Commit `4846bba6d`. Öffentlicher Download bytegenau geprüft. Web v2762 schaltet den Alpha-Kanal um.
- `VFR-Multitool-Tracker.exe` · 201662087 Bytes · SHA-256 `de770b7d5f8163b4e9a5c4dda3fac68b52e40f2d40052f814352f42591885c5d`
