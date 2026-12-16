# Tracker v720 Alpha – Gedächtnis des Freiflug-Passagiers

16.12.2026 · Origin Alpha · Web v2701 · EFB-Webassets 72001

## Änderungen gegenüber v719

Gilt für den neuen Gesprächskern (Freiflug-Passagier, Umbauplan Etappe 4). Missionen und der alte Weg bleiben unberührt.

- **Sitzungsgedächtnis:** Maren merkt sich nach jeder vollständig gehörten Antwort still, was du erzählst, vorhast oder offen lässt.
  - Korrekturen ersetzen den alten Eintrag.
  - Eine Sitzung läuft vom Tracker- bzw. Sim-Start bis zum Sim-Ende, zum Missionsstart oder zum Trackerende, auch ohne Flug.
  - Landungen zählen als gemeinsamer Flug, beenden die Sitzung aber nicht.
- **Langzeitgedächtnis:** Am Sitzungsende verdichtet ein Rückblick (ein KI-Abruf) die Notizen. Nach einem Trackerende oder Absturz holt der nächste Start ihn im Hintergrund nach. Gesichert wird jede Änderung sofort, ohne zusätzlichen KI-Abruf.
- **Eigene Datei** je Pilot und Profil: `companion-memory/<profil>-….longterm.json`. Sie gilt nur, wenn im Profil das Gedächtnis in Datei eingeschaltet ist. Der alte Speicher bleibt unverändert.
- **Vergessen:**
  - Per Sprache nur einzeln, mit Rückfrage, die den Inhalt nennt („Soll ich vergessen, dass du in Wolfach wohnst?“).
  - Mehr oder alles löschst du in der Datei. Änderungen von Hand gelten, eine gelöschte Datei heißt alles vergessen, eine unlesbare Datei wird nie überschrieben.
- **Log:** `COMPANION_MEMORY event=…` nur mit Anzahlen und Dauer, ohne Inhalte.

## Feldtest

- Mit eingeschalteten Gedächtnis-Schaltern im Profil am Boden über dich erzählen.
- Den Flug verlassen, im Log nach `event=session_end` und `event=recap status=ok` schauen.
- Im nächsten Flug fragen, was Maren noch weiß, und einen einzelnen Eintrag vergessen lassen.
- Den Tracker einmal mitten im Gespräch beenden; nach dem Neustart sollte `event=recap reason=restart` kommen.

Desktop-Installer, EFB-Community-Paket, Mindestversion und Stable bleiben unverändert.

## Verifikation

- Companion-Tests: 404 bestanden.
- Live-Proben: 80 + 20 + 20 Abrufe (Umbauplan Abschnitt 14).
