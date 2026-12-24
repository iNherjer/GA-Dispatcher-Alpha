# Tracker v751 Alpha – Missionspassagier handelt und erinnert

24.12.2026 · Web v2748 · EFB-Webassets 75101 · Desktop unverändert (1.7.27)

## Änderungen gegenüber v750

- **Frequenz ins Standby:** Der Passagier fragt mit Station und Frequenz nach. Erst ein kurzes Ja stellt sie, nur im Standby. Jede andere Antwort stellt nichts.
- **Erinnerungen:** nach Zeit, Wegpunkt oder Ziel, an einem Ort, beim Überflug von Fluss, Straße oder Grenze, vor Lufträumen, bei Höhe und anderen Flugwerten, bei Tankstand und Wetter. Er bestätigt kurz, ohne zusätzliches Ja.
- **Ehrliche Absage:** Was er nicht bedienen oder überwachen kann, sagt er ab.
- **Fluglehrer:** Beides gilt auch im Flugtraining. Übungen wählt oder startet er dadurch nicht, das bleibt beim Banner.
- **Freiflug-Passagier:** gemeinsames Regelmodul, Verhalten unverändert.
- **Höhenband im EFB:** Ist DWD gespeichert, fragt das EFB nach dem Start wiederholt nach, bis DWD antwortet. Bisher fiel es nach einer gescheiterten Abfrage auf METAR zurück. Der Rückfall des Wolkenstils auf Classic ist nicht erklärt.

Gilt mit Gemini. Mit OpenAI, ohne Schlüssel oder mit ausgeschalteter KI bleibt der bisherige Weg. Einzelheiten: [Umbauplan §26.17](Freiflug-Passagier%20Umbauplan.md), [Pax Tasks](Pax%20Tasks.md).

## Feldtest

- Frequenz ins Standby mit Ja und mit einer anderen Antwort.
- Erinnerung an einem Ort und beim Überflug eines Flusses oder einer Grenze.
- DWD und Kontur wählen, Sim neu starten: Bleibt beides?

## Verifikation

- Unter Windows, im Sim und mit echter Spracherkennung noch nicht geprüft.
- 3.237 Tests: 3.235 bestanden, 2 übersprungen, 0 rot. Probeflug auf dem Release-Stand: 20 von 20 und mit `--lang` 45 von 45.
- Release-Commit `0cf809a5f`. Öffentlicher Download bytegenau geprüft. Web v2749 schaltet den Alpha-Kanal um.
- `VFR-Multitool-Tracker.exe` · 201616098 Bytes · SHA-256 `ddb7a924416fde7bb8b6dd539922a5b77f4cf58cac2707c6c1537b1336bae127`
