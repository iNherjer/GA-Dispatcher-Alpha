# Flight Companions – Übergabe vor dem Alpha-Release

14.12.2026 · Basis `893449d1e` (lokal = `origin/main`, nichts committet) · [Fahrplan](Flight%20Companions.md) · [Prüfprotokoll](Flight%20Companions%20Pruefung.md)

Für den Agenten, der Commit, Build und Release macht. Codereview der lokalen Companion-Arbeit (C1–C14) mit zwei Korrekturen. Der Release braucht eine ausdrückliche Freigabe vom User.

## Review-Ergebnis

Gelesen: Runtime, Intercom-Weiche, Planer-Unterprozess, Speicher, Auswahl, Aktivität, Voice-Service-, Audio-Client-, Desktop- und Web-Diff. Die Sitzungs-, Abbruch- und Besitzerprüfungen sind schlüssig. Ein abgebrochener Sprechversuch verbraucht ein offenes Angebot. Das ist laut Kommentar gewollt und kein Fehler.

### Korrigiert

1. **Fehler beim Companion-Start legte EFB-Server und Intercom lahm.** `createCompanionIntercom` stand im selben `try` wie `createTrackerEfbHttpServer`, `paxSpeech` lief fest über `trackerCompanion.handle`. Eine Ausnahme beim Companion-Aufbau hätte EFB-HTTP, Desktop-Intercom und PC-Audio auch für Missionen abgeschaltet.
   Jetzt hat der Companion in `tracker.js` einen eigenen `try`. Bei einem Fehler wird `trackerCompanion = null` gesetzt und `COMPANION_START_ERROR` geloggt. Das Missions-Intercom läuft dann wie vor dem Companion über `createPaxSpeech(missionSpeechOptions)`.
2. **Geplanter Ausflug ging beim ESC-Menü oder bei einer Telemetrielücke über 5 s verloren.** `disconnect()` und die Lückenprüfung in `tracker-companion-runtime.js` setzten einen gebundenen Trip auf `null`.
   Neu ist die Unterscheidung `pause()` und `disconnect()`:
   - `pause()` gilt für Sim-Menü, ungültige Position und ungültige Probe. Sitzung und Gespräch enden, der gebundene Trip bleibt.
   - `disconnect()` gilt für `EVT_SIM_STOP` und für das Schließen von SimConnect. Der Trip wird beendet.
   - Telemetrielücken beenden den Trip nicht mehr.
   - Slew, Flugende (`completedFlight`), Rekorder-Reset nach der Luftphase, Mission und Profilwechsel beenden ihn weiterhin.

   Der Rückblick zählt nach einer Unterbrechung weiterhin nicht als ununterbrochener Ausflug, weil `outings` an die Sitzung gebunden ist. Das ist bewusst konservativ: Es entsteht kein falscher Eintrag.

Tests:
- Neu in `tracker-companion-intercom.test.js`: „a bound outing survives the sim menu and telemetry gaps, sim stop ends it“.
- Neu in `tracker-environment-wiring.test.js`: Strukturtest für den Rückfall.
- Angepasst in `tracker-companion-poi-speech.test.js`: Der Test verankerte bisher, dass eine Lücke den Trip beendet. Jetzt beendet ihn `disconnect()`.
- Ergebnis: 695/698 bestanden, 3 übersprungen wie vorher (Companion, Pax, Voice, Free-Flight, EFB-HTTP, Desktop, Missions-Pax).

### Offen, nur am gepackten Build prüfbar

- `pkg` zielt auf **node18-win-x64**, getestet wurde unter Node 25. Eine Suche nach neueren APIs (`toSorted`, `withResolvers`, `AbortSignal.any`, Set-Methoden, Iterator-Helfer) fand nichts. Trotzdem die EXE starten.
- Planer-Unterprozess `--companion-planner` (Fork von `tracker.js` wie beim Missions-Worker) und `../airports.json` und `../cities.json` als pkg-Assets.
- Im Sim:
  - ESC-Menü mitten im Ausflug: Der Trip bleibt, Ziel und Anlass sind danach noch im Gespräch.
  - Hauptmenü bzw. Sim-Stop beendet den Trip.
  - PTT während einer Mission: Missionsfrage funktioniert unverändert, kein „Pax gewechselt“.

## Vor dem Commit

- **Nur explizit stagen**, nie `git add -A`. `AGENTS.md` bleibt lokal. Fremde Altdateien im Arbeitsordner nicht mitnehmen: `analysis/`, `exports/`, CSV-, Log- und PNG-Dateien, `zz-local-harness*`, `accusim-router-desktop/`, Gemini-Vergleichstools, `audio-warnings/voices/*`.
- **Pflichtdateien, die noch untracked sind.** Fehlen sie, startet kein Tracker:
  - `ga-tracker-client/tracker-landing-analysis.js` und `tracker-landing-runways.js`. `tracker-free-flight-recorder.js` bzw. `tracker.js` laden sie beim Start.
  - alle `ga-tracker-client/tracker-companion-*.js`, Tests eingeschlossen
  - `pax-companion-*.js` und `pax-companion-settings.css` im Wurzelordner. `pax-companion-profile-core.js` und `pax-companion-outing-core.js` lädt auch der Tracker per `require`.
  - Doku: `docs/Flight Companions*.md`, diese Datei, `docs/Technische Befunde.md`
  - Tests und Werkzeuge: `tools/flight-companion-*`, `tools/landing-report.cjs`, `tools/mission-completion-followup.test.cjs`, `tools/cloudflare-worker/mission-followups.test.mjs`. Vor dem Stagen prüfen, ob sie zu dieser Arbeit gehören.
- **Gemischte Dateien hunkweise prüfen:** `index.html`, `sw.js`, `sync.js`, `map.js`, `app.js`, i18n. Siehe Memory „Gemeinsame Dateien hunkweise stagen“.
- **`sw.js`:** Die neuen Companion-Dateien stehen im Precache, die Version steht noch auf `ga-dispatcher-v2683`. Vor dem Push erhöhen.
- `git diff --check` laufen lassen, den pre-push-Datenschutzcheck nicht umgehen.

## Release-Reihenfolge (nur nach User-OK)

`docs/github-push-workflow.md` Abschnitt 2/2b und `docs/Release Queue.md` beachten.

1. Push nach `origin/main` mit erhöhter `sw.js`-Version. Danach ist der Web-Teil live. Der Eintrag „Meine Flugbegleiter“ erscheint in den Einstellungen sofort für alle Web-Nutzer. Das Audiomenü-Panel erscheint nur, wenn der Tracker `companion.v1` meldet.
2. **Tracker v709 Alpha**, weil `tracker.js` geändert wurde: EXE bauen, Release-Asset, Alpha-Kanal.
3. **Desktop 1.7.18 Alpha**: `tracker-process.js`, `main.js`, `preload.js` und `ui/pax-talk*.js` wurden geändert. Erst der neue Desktop setzt `VFR_MULTITOOL_DESKTOP_PAX_CAPTURE_TIME=1`. Ohne ihn meldet der Tracker kein `companion.v1`, und der Companion bleibt aus.
   - Tracker v709 mit dem alten Desktop: Der Companion bleibt aus, die Missionen laufen unverändert.
   - Der neue Desktop mit einem alten Tracker ignoriert die neuen Header.
4. EFB-Assets: `efb-web-assets/i18n` und `tracker-audio-client.js` wurden geändert. Die EFB-Asset-Version wie üblich mitziehen.
5. Kein Stable-Release, bevor ein Sim-Feldtest gelaufen ist. Danach die Memory-Einträge und `docs/Flight Companions.md` mit Versionen nachziehen.

## Gegenprüfung am 14.12.2026

Beide Korrekturen waren im lokalen Stand vorhanden. Ein zusätzlicher Test in tracker-efb-http-server.test.js löst beim Companion-Aufbau eine Ausnahme aus, übernimmt den tatsächlichen Rückfallhandler und sendet eine synthetische Aufnahme an den lokalen EFB-HTTP-Server. Mit simulierter Transkription und Missionsverwaltung erreicht die Frage genau einmal den richtigen Missionslauf. In tracker-companion-poi-speech.test.js bleiben Start, Ziel und Anlass nach zehn Minuten simulierter Menüpause und acht Sekunden Telemetrielücke im Gesprächskontext. 323 gezielte Tests bestanden. Die Ereignisfolge des echten Simulators bei ESC und der gepackte Tracker bleiben zu prüfen.

## Verbindlicher Umfang für die vorbereitete Alpha-Auslieferung am 14.12.2026

Der Versionsentwurf liegt in [Tracker v709 Alpha](Tracker-v709-Release.md). Die höchsten geprüften Tags auf origin waren v708 und tracker-desktop-v1.7.17. Vor dem tatsächlichen Release erneut prüfen. Die Warteschlange war leer.

- Ausschließlich das Remote `origin` verwenden. Kein Push ins Stable-Repository, keine Stable-Promotion. Beide Releases mit `--latest false` veröffentlichen. Die Versionsänderungen im Quellcode schalten noch keinen Kanal um.
- Nach Freigabe Web und Tracker nach [Abschnitt 2b](github-push-workflow.md) ausliefern. Beim gepackten Tracker insbesondere den Start des Planer-Kindprozesses, die Auflösung von Plätzen samt Flugzeugfilter und eine Planung mit geschlossener Web-App prüfen. Erst nach überprüftem öffentlichen Download Größe und SHA-256 in `ga-tracker-client/channel/alpha.json` eintragen. `stable.json` bleibt unverändert.
- Desktop 1.7.18 separat aus sauberem Stand mit lokalen Abhängigkeiten bauen. Installer, Blockmap und vom Builder erzeugte Metadaten unter dem eigenen Release-Tag bereitstellen. Nach Freigabe für den regulären Desktop-Rollout den gemeinsamen Feed auf origin über `npm run prepare:channel` vorbereiten. `channel/desktop/latest.yml` erst nach erfolgreicher Download-, Installations-, Start- und Updateprüfung aktualisieren. Die Runtime-Auswahl bleibt getrennt. Keine Änderung am Stable-Repository, am Stable-Tracker oder an den EFB-Paketkanälen.
- Vor der Freigabe den Stand als vorbereitet kennzeichnen. Erst nach realer Veröffentlichung die Release-Warteschlange unter „Ausgeliefert“ aktualisieren. Bei Problemen zunächst den Companion deaktivieren. Die bisherige Tracker-Runtime v708 und der Desktop 1.7.17 bleiben als Referenz verfügbar.
