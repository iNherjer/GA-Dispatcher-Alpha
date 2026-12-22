# Tracker v741 Alpha – Freiflug-Passagier: Flugangst und Stimmungen

22.12.2026 · Web v2737 (Hinweistexte im Profil-Editor) · EFB-Webassets 74101 · Desktop unverändert (1.7.26 Alpha-Download, 1.7.25 regulär)

## Änderungen gegenüber v740

- **Paket I3 (Umbauplan §23.13):** Der Regler Flugangst wirkt jetzt im Freiflug.
  - Anlässe: Turbulenz, starke Schräglage, starkes Sinken, harte Landung, Einflug in Wolken, deutlich schlechtere Sicht.
  - Stimmung nach Flugangst: 0–2 sportlich (Abenteuerlust ab 7 begeistert, 4–6 amüsiert, darunter still), 3–4 kurz erschrocken und dann belustigt, 5–7 mulmig, 8–10 richtig ängstlich. Harte Landung bei 0–2: trockener Satz ab Humor 7.
  - Man hört es an der Stimme, auch in Antworten bis etwa eine Minute danach. Übelkeit geht vor.
  - Höchstens alle 15 min, mit Übelkeit zusammen dreimal je Stunde, ab Eigeninitiative 1 und 1000 ft AGL.
- **Wetterwechsel:** Einsetzender Niederschlag und deutlich schlechtere Sicht sind Anlass für eine gewöhnliche Bemerkung im ruhigen Reiseflug.
- `tracker.js`: Version; `precipActive` geht an den Freiflug-Passagier.

## Feldtest

- Flugangst 1, 4, 6 und 9 mit schnellem Sinken über 1000 ft AGL: Stimmung und Klang, danach nach dem Befinden fragen.
- Harte Landung bei Flugangst 1 und Humor 8: Satz nach dem Ausrollen.
- Schnelle Flugzeuge: Kommt „Sinken“ im normalen Abstieg zu oft?
- Im Log: `COMPANION_FEAR cause anxiety mood`, `COMPANION_REACTION kind=fear`, `COMPANION_REMARK kind=precipitation|visibility`.

## Bekannt

- Bestehende Profile haben schon einen Wert für Flugangst; er wirkt ab diesem Update.
- „Amüsiert“ und die Frageform wurden nicht mit echter Stimme angehört. Mit OpenAI-Stimme (alter Kern) wirkt die Reaktion nicht.

## Verifikation

- 2.566 Tracker-Tests bestanden, zwei übersprungen (im sauberen Worktree des Release-Commits), dazu Profil-Tests und Cloud-Abgleich. EXE enthält v741, EFB-Webassets 74101 und Paket I3. Unter Windows, im Sim und im MSFS-EFB noch nicht geprüft.
- Release-Commit `40a34a4fd`. Öffentlicher Download bytegenau geprüft.
- `VFR-Multitool-Tracker.exe` · 201376264 Bytes · SHA-256 `b2437e46a186373ba4ea0753cfc74ab2ecef1e6994b3d0d0d9dc72cb2d376eb8`
