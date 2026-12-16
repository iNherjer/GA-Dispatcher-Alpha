# Tracker v721 Alpha – Ortswissen des Freiflug-Passagiers

16.12.2026 · Origin Alpha · Web v2702 · EFB-Webassets 72101

## Änderungen gegenüber v720

Gilt für den neuen Gesprächskern (Freiflug-Passagier, Umbauplan Etappe 5). Missionen und der alte Weg bleiben unberührt.

- **Nachschlagen:** Maren kann zu Orten, Bergen, Seen, Flüssen, Burgen und Kirchen bei Wikipedia nachschlagen, und zwar im Umkreis des Flugzeugs. Die Auswahl richtet sich nach Kartenname und Kartenart, nicht nach Schlüsselwörtern.
- **Vorladen beim Rausschauen:** Für die zwei nächsten passenden Orte lädt sie die Wikipedia-Einleitung still vor. „Erzähl mehr“ ist dann sofort beantwortet.
- **Rolle statt Lexikon:** Eigenes Wissen nur im Rahmen ihres Hintergrunds. Mehr holt sie per Nachschlagen und darf sagen, dass sie nachgeschaut hat. Unbekanntes sagt sie ehrlich.
- **Wikipedia-freundlich:**
  - Abrufe laufen nacheinander, mit Kennung.
  - Bei 429 macht sie eine Pause nach `retry-after`.
  - Ergebnisse bleiben 6 h im Speicher.
- **Log:** `COMPANION_PLACE lookup status=… ms=… chars=…`, ohne Namen.

## Feldtest

- Im Flug über eine Stadt oder an einem Berg fragen, was das ist, dann „Erzähl mehr“.
- Im Log auf `COMPANION_PLACE` achten: `status=ok` bei Treffern, `status=busy` heißt, Wikipedia hat gedrosselt.
- Nach etwas fragen, das es nicht gibt. Maren soll ehrlich sagen, dass sie nichts findet.

Desktop-Installer, EFB-Community-Paket, Mindestversion und Stable bleiben unverändert.

## Verifikation

- Gesamte Suite: 2272 Tests, 2270 bestanden, 0 fehlgeschlagen, 2 übersprungen.
- Live-Proben: 40 Gemini-Abrufe (Umbauplan Abschnitt 15).
