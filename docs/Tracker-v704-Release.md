# Tracker v704 Alpha – Intercom unter Last, Homebase-Status ohne Blockieren, Füllsatz bei gespeicherter Begrüßung

Anlass: Feldtest 10.12.2026 auf einem stark ausgelasteten Test-PC (i5-2500K, iCloud Drive belegte dauerhaft einen Kern).
Die Missionsschleife hing im Mittel 4 s, einzelne Spitzen bis 18 s.

## Was sich ändert

- **Frage, während der Pax noch antwortet:** Bisher galt die freie Frage als „zu“, bis der Missionsprozess das Abspielen
  bestätigt hatte. Unter Last war das bis zu 24 s nach dem Ende, Fragen gingen verloren („free=closed“).
  - Der Tracker hält eine solche Frage jetzt bis kurz vor dem Desktop-Limit zurück (rund 19 s ab Aufnahme).
  - Dann reicht er sie mit frischer Revision ein.
  - Läuft die Antwort noch länger, kommt `pax_answering`; ab dem nächsten Desktop-Build steht dort „Der Pax antwortet noch“.
  - Neu im öffentlichen Missionsstand: `paxAnswering`.
- **Homebase-Paketstatus:** `homebase_v1.package.status` und `simulator.status` fragen den MSFS-Prozess im Hintergrund
  mit 4 s Zeitlimit ab (vorher synchrones `tasklist`, einmal 17,6 s Stillstand). Bei Zeitüberschreitung gilt der letzte Wert
  (`HOMEBASE_SIM_STATUS_SLOW`). Bau und Installation prüfen weiter synchron.
- **Füllsatz:** Er wird auch vorbereitet, wenn die Begrüßung aus dem Zwischenspeicher kommt (v703 lief dann nicht an),
  und spätestens bei der ersten Intercom-Frage. Gleichzeitige Vorbereitung und erster Blick erzeugen ihn nur einmal.

Die EFB-Asset-Revision ist 70401, der Web-Cache v2674.

## Prüfung

- Vollständige Tracker-Suite: 1.815 Tests, 1.813 bestanden, 2 übersprungen. Desktop-Tests grün.
- Im MSFS-EFB noch nicht geprüft.
- Feldtest: zwei Fragen kurz hintereinander stellen. Logs: `PAX_SPEECH … answeringWaitMs=`, `VOICE_FILLER_PREPARED`,
  `HOMEBASE_SIM_STATUS_SLOW`.

## Veröffentlichung

- Alpha-Kanal aktiv, Web-Cache v2675.
- Öffentlicher Windows-Download bytegenau mit dem Build abgeglichen. Größe 177.593.397 Byte.
- SHA-256 `86de65846b2ca9aebdee0fafeee0dc61c0966604d9318a5c3fde2855cca569a7`.
- [GitHub-Release v704](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v704)
