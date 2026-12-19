# Tracker v736 Alpha – Freiflug-Passagier Paket G: Position bestimmen

19.12.2026 · Origin Alpha · Web v2729/v2730 (nur Cache-Version) · EFB-Webassets 73601 · Desktop unverändert (1.7.24)

## Änderungen gegenüber v735 (Umbauplan §23.10)

- **Neues Lesewerkzeug `position_bestimmen`** (Baustein `tracker-companion-position.js`). Anlass: Ein Tester fragte „wo sind wir gerade?“, Maren konnte es nicht sagen.
  - Nächster Flugplatz mit Entfernung und Richtung vom Platz zum Flugzeug, 16-teilige Windrose, wie in einer Positionsmeldung. Dazu ein zweiter Platz mit Kennung als weiterer Bezug.
  - Am Boden heißt es „am Platz …“, in der Luft nahe am Platz „über dem Platz …“.
  - Nächster Ort laut Karte (bis 6 NM).
  - Höhe nach Höhenmesser, Kurs und Geschwindigkeit über Grund. Der Kurs über Grund wird aus Positionsproben abgeleitet, sonst gilt der Steuerkurs.
  - Zuständige FIS-Stelle aus der Funkliste.
  - VFR-Meldepunkte fehlen, weil der Companion sie nicht hat.
- Das Buchstabieren im Funkalphabet macht das Modell selbst.
- `tracker.js`: nur die Version.

## Feldtest

- Im Flug fragen: „Wo sind wir gerade?“ und „Mach mal eine Positionsmeldung für …“. Entfernung und Richtung mit der Karte vergleichen; die Richtung muss vom Platz aus stimmen.
- Am Boden fragen: Erwartet ist „am Platz“.
- Bei Seitenwind den Kurs über Grund mit der Anzeige im Sim vergleichen.
- Im Log steht `COMPANION_TOOL position apt=… place=… alt=… track=… fis=…`.

## Verifikation

- Tracker-Suite grün (2444/2446, 2 übersprungen). Live-Probe G1–G5 mit 11 Gemini-Abrufen (User-OK 12).
- EXE: 201.287.367 Bytes, SHA-256 `dd56c707b5ef9feefb8efb85b4d7dd74c1732e92151ec59f86d4e07404c1f2f0`; öffentlicher Download bytegenau geprüft. Release-Commit `4d94dd0df`. Im MSFS-EFB noch nicht geprüft.
