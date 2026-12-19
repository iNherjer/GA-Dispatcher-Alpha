# Tracker v735 Alpha – Freiflug-Passagier Paket F: Höhe, Bestätigung, Gedächtnis, Wiedergabe-Ende, Log-Rotation

19.12.2026 · Origin Alpha · Web v2727/v2728 (nur Cache-Version) · EFB-Webassets 73501 · Desktop unverändert (1.7.24)

## Änderungen gegenüber v734 (Umbauplan §23.8, Sim-PC-Flug 18.12.2026)

- **Höhe:**
  - Maren nennt die Höhe über dem Meer (MSL) und getrennt die Höhe über Grund (AGL).
  - MSL ist die angezeigte Höhe: Der Tracker liest dafür neu `INDICATED ALTITUDE`, optional am Ende des SimConnect-Hauptpakets. Fehlt sie, gilt die wahre Höhe.
  - Neue Höhenerinnerung `erinnern_hoehe`: unter X, über X oder „Höhe halten“ mit ±100 ft (Standard). Der Bezug ist MSL, AGL nur auf ausdrücklichen Wunsch.
  - Maren meldet sich nach 3 s außerhalb und wieder erst nach der Rückkehr in den erlaubten Bereich.
  - Am Boden angelegt gilt „unter“ erst, wenn die Höhe einmal darüber war.
- **Bestätigung:**
  - Erinnerungen bestätigt Maren mit einem festen Satz, wenn das Modell nichts sagt; dafür braucht es keinen zweiten Abruf.
  - Fehler stehen im Log (`COMPANION_TOOL reminder_failed`).
  - Ein Fehlschlag ist immer hörbar, auch wenn das Modell ihn überspielt.
- **Gedächtnis:** Erinnerungen, Standby, Ziel/Direct-To und Verkehrsbeobachtung landen als Notizart `flug`, nicht als „offen“ im Langzeitgedächtnis. Diese Notizen kommen nicht in den Rückblick und werden nach Landung mit Motor aus gelöscht.
- **Wiedergabe-Ende:**
  - Hängt der Rest eines gestreamten TTS-Beitrags, endet die Antwort 3 s nach dem letzten Teil (`COMPANION_API TTS_STREAM rest_late`).
  - Kommt kein Ende-Signal des Abspielgeräts, gilt ein Beitrag nach Dauer + 4 s + 25 % als gespielt (`VOICE_PLAYBACK_END_ASSUMED`).
- **Log-Rotation:** Beim Rotieren ging bisher alles bis auf die letzten 512 KB verloren, etwa 35 min je Rotation. Jetzt wird die Datei umbenannt.

## Feldtest

- „Sag Bescheid, wenn wir unter 2400 Fuß sinken“, dann sinken: genau eine Meldung, dabei Höhenmesser und Ansage vergleichen.
- „Pass auf, dass ich die Höhe halte“: ±100 ft nach oben und unten, dazwischen zurück ins Band.
- Im Log darf kein `TRACKER_GPS_DEFINITION_ERROR` für `INDICATED ALTITUDE` stehen.
- Bei einem Hänger im Gespräch nach `rest_late` bzw. `VOICE_PLAYBACK_END_ASSUMED` suchen.
- Rotierte Debug-Logs (`.1`, `.2`) müssen lückenlos an das aktuelle Log anschließen.
- Nach dem Flug: kein Flugbezogenes als offener Punkt im Gedächtnis.

## Verifikation

- Tracker-Suite grün (2436/2438, 2 übersprungen). Live-Probe F1–F5 mit höchstens 24 Gemini-Abrufen.
- EXE: 201.277.555 Bytes, SHA-256 `4e96a158e4f7fc3a4336afbdc3c52d9fd2faef1471fc509adf1a6ccf57739ce2`; öffentlicher Download bytegenau geprüft. Release-Commit `1ba3c2895`. Im MSFS-EFB noch nicht geprüft.
