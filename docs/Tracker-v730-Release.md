# Tracker v730 Alpha – Profilregler im neuen Passagier-Kern (Paket B)

18.12.2026 · Origin Alpha · Web v2716 · EFB-Webassets 73001

## Änderungen gegenüber v729

Folgen aus dem Codex-Audit von v728, Plan `docs/Freiflug-Passagier Umbauplan.md` §23.2.

- **Eigeninitiative 0 wirkt im neuen Kern:** Maren meldet sich nur noch bei Erinnerungen, die der Pilot bestellt hat, und bei Verkehr. Keine Frage nach dem Ziel, kein Ausflugsvorschlag zu Flugbeginn, kein Vorschlag des Suchers, keine Nachfrage bei geänderter Route. Antworten auf Ansprache bleiben. Stufe 1–10 verhält sich wie bisher; eigene Bemerkungen je Stufe sind als spätere Etappe geplant (§23.2a).
- **Editor (Web):** Ortsgedächtnis, „Passende Erinnerungen“ und „Kennt das VFR Multitool“ sind ausgeblendet, weil der neue Kern sie nicht nutzt. Die Werte bleiben im Profil (alter Kern mit OpenAI-Stimme oder Notschalter). Hinweis unter dem Regler beschreibt Stufe 0 und 1–10. Die Dateizeile nennt die Langzeitdatei `.longterm.json`.
- **Texte (de/en):** Gedächtnishinweis auf den neuen Kern (acht Gesprächspaare, Hintergrundauswertung, Langzeitgedächtnis nur mit Merken-Schalter), Dateihinweis ohne `.experiences.json`.

## Feldtest

- Profil mit Eigeninitiative 0: am Boden ohne Route stumm? Bestellte Erinnerung kommt? Verkehrsmeldung kommt?
- Profil Standard-Maren: Zielfrage bzw. Ausflugsvorschlag zu Flugbeginn wie bisher.
- Editor: drei Schalter nicht sichtbar, Speichern lässt ihre Werte unverändert.

Desktop-Installer, EFB-Community-Paket, Mindestversion und Stable bleiben unverändert.

## Bekannt (nicht in diesem Release behoben)

- Ein anderes Anliegen auf einen offenen Vorschlag kann ihn über `bestaetigen` ausführen (Live-Probe X, `docs/Technische Befunde.md` 18.12.2026). Entscheidung offen.
- Neugier, Flugangst und Abenteuerlust wirken im neuen Kern nicht (User: später entscheiden).

## Verifikation

- Gesamte Suite: 2368 Tests, 2366 bestanden, 0 fehlgeschlagen, 2 übersprungen.
- Editor-Selbsttest `tools/flight-companion-settings-selftest.cjs` grün in Chromium (Desktop, mobil); WebKit lokal nicht installiert.
- Gemini-Live: Probe X/Y (11 Abrufe), Stufe 0 gegen Mitte am Boden in Lahr.
- EXE: 201.181.568 Bytes, SHA-256 `eed1fc59ee3ccc95df252b4278d7f2c9b8a7933c0d541e996fbe1174c83472ee`; öffentlicher Download geprüft. Release-Commit `d6c487a6c`.
