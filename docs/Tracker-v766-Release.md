# Tracker v766 Alpha – Freie SAR-Suche, erster Prototyp

30.12.2026 · Web v2782 · EFB-Webassets 76601 · Desktop (1.7.28) und EFB-Paket (0.4.29) unverändert

## Änderungen gegenüber v765

- **Ziel im Simulator:** Aufbau erst 6 NM vor dem Suchgebiet, danach Prüfung von Platz, Höhe und Bodenkontakt, bei Fehlern anderes Modell oder Ersatzplatz. Log: `SAR_TARGET_…`.
- **Freie Suche (`sar-search.v3`):** neun Sektoren, Sichtung mit Richtung, „jetzt drüber“, Kreis, Hinweise, Leitstelle über den Beobachter, Beenden mit Rückfrage. Bedienung per Sprache oder über Knöpfe in EFB und Web. [Suchkern](SAR%20Suchkern%20V3.md)
- **Nachspiel:** 2 bis 4 Nachrichten vom Bodenteam auf dem Rückflug, Ausgang in Abschied, Bericht und Flugbuch. Kein Todesfall. [Nachspiel](SAR%20Nachspiel.md)
- **Rückfall:** Ältere Tracker und laufende Aufträge nutzen weiter `sar-search.v2`. `localStorage.ga_sar_free_search = 'off'` stellt neue Aufträge im Web auf v2.

## Bekannte Grenzen

- Ein Suchflug braucht 12 bis 21 Tonausgaben. Der kostenlose Gemini-Tarif reicht dafür oft nicht.
- Erkennungsweiten sind Ersatzwerte bis zur [Sichtprobe](SAR%20Sichtprobe.md).
- Bei leeren Stellen rät der Beobachter manchmal eine Ursache.
- Fällt eine Szene durch die Geografieprüfung, bleibt der Auftrag ein Entwurf.
- Bei Rückflügen um 10 NM kommt das Nachspiel gebündelt oder erst beim Abschied.

## Verifikation

- Alle 512 Testdateien: 12 rot, dieselben Fehler auch auf `origin/main` (Stand v765). Probeflug mit `--lang`: 59 von 59.
- Simulierte Suchflüge mit echtem Gemini (56 Textabrufe, 4 Töne): richtige Werkzeuge, nichts Geheimes in KI-Aufträgen.
- Im Simulator, im echten EFB und mit Mikrofon noch nicht geprüft.
- Release-Commit `316539ec4`. EXE 203657486 Bytes, SHA-256 `88c41e6912ca52eb9c0630d7c2479cf371a56f2f5a18e39ef3a1827882c158ab`. Gepackter Missionsprozess startet. Öffentlicher Download bytegenau geprüft. Web v2783 schaltet den Alpha-Kanal um.
