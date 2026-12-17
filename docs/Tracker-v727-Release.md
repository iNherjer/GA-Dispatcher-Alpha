# Tracker v727 Alpha – Direct-To als Folgefrage, „Wohin?“ zu Flugbeginn

17.12.2026 · Origin Alpha · Web v2711 · EFB-Webassets 72701

## Änderungen gegenüber v726

Freiflug-Passagier (neuer Gesprächskern). Begründung: `docs/Freiflug-Passagier Umbauplan.md` §20.2.

- **Ziel, dann Direct-To-Frage:** Nach dem Ja zum Ziel setzt Maren den Punkt und fragt sofort „Ist markiert. Soll ich dir gleich ein Direct-To dahin eintragen?“. Ja legt das Direct-To um, Nein lässt die bisherige Route stehen. Gilt auch beim Zielwechsel.
- **„Wohin soll's gehen?“:** einmal je Flug, rund 45 s nach Gesprächsbeginn, nur ohne Route, ohne markiertes Ziel, ohne geplanten Ausflug und nicht bei Ruhe.

## Feldtest

- Freiflug ohne Route starten: Kommt die Frage nach dem Wohin einmal? Mit Route oder Flugvorschlag starten: Bleibt sie aus?
- Ziel nennen, Ja, dann Direct-To mit Ja und mit Nein; Ziel wechseln.

Desktop-Installer, EFB-Community-Paket, Mindestversion und Stable bleiben unverändert.

## Verifikation

- Gesamte Suite: 2328 Tests, 2325 bestanden, 1 fehlgeschlagen (schwankender SAR-Test, einzeln 3 von 3 fehlerfrei), 2 übersprungen.
- Gemini-Live: Sitzung H (3 Abrufe): Ziel Lahr, Folgefrage, Nein lässt nur den Punkt.
- EXE: 201.104.590 Bytes, SHA-256 `9102b66c31201910a602661c845573f167a6ebc0d654f7f5ba241725009e5a12`; öffentlicher Download geprüft.
