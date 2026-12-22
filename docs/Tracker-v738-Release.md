# Tracker v738 Alpha – Freiflug-Passagier: Zielideen nach Persona, Erkennung

22.12.2026 · Web v2733/v2734 (nur Cache-Version und Desktop-Link) · EFB-Webassets 73801 · [Desktop 1.7.26](Tracker-Desktop-1.7.26-Release.md)

## Änderungen gegenüber v737

- **Paket H (Umbauplan §23.11):** Zielvorschläge richten sich nach der Persona. Ein Verlauf je Profil verhindert, dass täglich dieselben Ziele kommen.
- **Spracherkennung (§23.12):**
  - Wer spricht, während der Passagier noch redet, wird nicht mehr mit `busy` abgewiesen. Der neueste Beitrag wartet bis zum Ende der Antwort.
  - Eine Zustimmung gilt nur, wenn die Rückfrage vorher hörbar war. Sonst wird die Frage noch einmal gestellt.
  - Testschalter und gemerkte Modellausfälle gelten auch im Freiflug.
  - 3 Flash Preview (Intercom-Modell „Qualität“) bekommt keine Namensliste mehr, auch in Missionen. „Standard“ ist unverändert.
- `tracker.js`: nur die Version.

## Feldtest

- An zwei Tagen am selben Platz nach Zielideen fragen: Die Vorschläge sollen wechseln und zur Persona passen.
- Während der Antwort die Sprechtaste drücken und etwas sagen. Im Log `COMPANION_TURN event=waiting`, danach kommt die Antwort.
- Auf eine Rückfrage mit „Ja“ antworten, einmal nach der Frage und einmal schon davor.

## Verifikation

