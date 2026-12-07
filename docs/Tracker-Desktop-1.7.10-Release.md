# Desktop 1.7.10 – Intercom-Modell: Standard oder Qualität

Nur die Windows-App, Tracker unverändert.

- **Neue Namen (User 07.12.2026):** Im Intercom-Menü heißt die Auswahl „Intercom-Modell“ mit
  „Standard · Flash-Lite“ (Wert `free`, Voreinstellung) und „Qualität · 3.8 Flash“ (Wert `paid`).
  „Kostenlos“ war für Nutzer mit bezahltem Schlüssel irreführend.
- Die mittlere Wahl „Bezahlt · Intercom mit Flash-Lite“ (`paid_lite`) entfällt; sie unterschied sich nur
  in der Erkennung und fällt auf Standard.
- Hinweis unter der Auswahl: Qualität braucht einen bezahlten Schlüssel, kostet je Intercom-Antwort etwa
  das Doppelte, ab 01.01.2027 etwa das Vierfache (Preise Google, Stand 07.12.2026: 3.8 Flash 0,75/3,75 $
  je 1 Mio. Tokens, ab Januar 1,50/7,50 $; 3.5 Flash-Lite 0,30/2,50 $ unverändert).

## Prüfen unter Windows

- Intercom-Menü zeigt „Intercom-Modell: Standard · Flash-Lite“; auf Qualität umstellen → „Gespeichert und im Tracker aktiv.“, Log `VOICE_GEMINI_PLAN plan=paid`.

## Startfehler 1.7.7–1.7.9 behoben

- **Befund (User 07.12.2026):** Nach dem Update auf 1.7.9 startete die App nicht:
  „Cannot find module 'fs-extra'“ aus `electron-updater`. Die Installer von 1.7.4, 1.7.7, 1.7.8 und 1.7.9
  (je ~100,37 MB statt ~100,59 MB) enthielten im `app.asar` nur `electron-updater` und `semver`,
  14 Laufzeit-Module fehlten. Ursache: Build im Worktree mit verlinktem `node_modules`.
- Wer 1.7.7–1.7.9 installiert hat, kann sich nicht selbst aktualisieren und muss 1.7.10 einmal von Hand
  installieren (Download-Knopf auf der Webseite oder Release-Seite).
- Seit Commit `a8270add9` bricht der Build ab, wenn im `app.asar` eine Laufzeit-Abhängigkeit fehlt
  (`scripts/verify-packed-dependencies.js` als `afterPack`).

## Artefakt

- NSIS-Installer für Windows x64 aus Commit `a8270add9` (Tag `tracker-desktop-v1.7.10`), 100598045 Bytes,
  SHA-256 `b9f38f9b9a96f37c473b3e7ac5efdf56104c5372da1ca3e0c10bec0a723dab9a`.
- Gebaut mit kopiertem `node_modules`; Build-Log `packed runtime dependencies verified count=16`.
  Installer ausgepackt: alle 16 Module im `app.asar`, `electron-updater` lädt daraus (bei 1.7.9 derselbe
  Fehler wie beim User). Desktop-Tests 174 bestanden, 3 übersprungen.
- Öffentlicher Download bytegenau geprüft; über `latest.yml` und `alpha.yml` für alle, Download-Knopf
  auf der Webseite (Web v2628). Kein Windows-Test. Rückfall: `latest.yml`/`alpha.yml` auf 1.7.6
  (letzte heile Version vor 1.7.10), nicht auf 1.7.7–1.7.9.
