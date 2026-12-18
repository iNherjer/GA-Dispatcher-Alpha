# Tracker v729 Alpha – Absicherung des Freiflug-Passagiers (Paket A)

18.12.2026 · Origin Alpha · Web v2715 · EFB-Webassets 72901

## Änderungen gegenüber v728

Folgen aus dem Codex-Audit von v728, Plan `docs/Freiflug-Passagier Umbauplan.md` §23.1.

- **Bestätigung nur über `bestaetigen`:** Ruft das Modell eine vorgeschlagene Aktion mit gleichen Argumenten oder gleicher Wirkung noch einmal auf, wird nichts ausgeführt und nichts erneut vorgelesen. Das Modell erfährt „Vorschlag offen“ mit der ID. Eine Rückfrage zum Vorschlag führt ihn damit nicht mehr aus. Ein Zug, der nur nachschaut (etwa in der Funkliste), hält den Vorschlag offen, sodass ein späteres Ja ihn bestätigt (höchstens 60 s).
- **Späte Antworten verworfen:** Ausflugsplanung, Erweitern, Briefing und Landungszuordnung prüfen nach jedem Warten Profil und Sitzung. Nach Profil-, Missions- oder Sim-Wechsel wird nichts mehr gesetzt oder ins falsche Profil geschrieben.
- **Nur die eigene Route abräumen:** Zurückstellen löscht nur die Route des Ausflugs (Ausflugs-ID im Briefing oder dessen Ziel). Eine fremde Route bleibt. Beim Ausflugsstart wird zuerst der Cloud-Eintrag geschrieben, dann die Route gesetzt; scheitert die Route, sagt Maren das.
- **Vergessen vollständig:** `vergessen` entfernt auch die gleichlautende Flugnotiz aus `merken`.
- **Dauerhaft merken ehrlich:** „dauerhaft gemerkt“ erst nach erfolgreichem Schreiben, sonst Rücknahme und „nur für diesen Flug“.
- **Messen:** Logzeile `COMPANION_CALLS` (Abrufe je Modell, ohne Inhalte) zu Flug- und Sim-Ende; `COMPANION_MEMORY event=extract_skipped`, wenn eine Auswertung wegen Stau ausfällt.

## Feldtest

- Funkvorschlag, dann Rückfrage („War das wirklich …?“): nichts gedreht? Danach Ja.
- Merken und Vergessen: weiß Maren es danach nicht mehr, auch nicht im selben Flug?
- Ausflug zurückstellen, während in der App eine andere Route liegt: bleibt sie?
- Nach dem Flug `COMPANION_CALLS` im Log ansehen.

Desktop-Installer, EFB-Community-Paket, Mindestversion und Stable bleiben unverändert.

## Verifikation

- Gesamte Suite: 2365 Tests, 2363 bestanden, 0 fehlgeschlagen, 2 übersprungen (im Lauf davor fiel einmal `intercom v699` der Missions-Runtime aus: lädt keine geänderte Datei, Logprüfung `/118|Freiburg/` trifft gelegentlich).
- Gemini-Live: Probe U erneut nach „Nachschau hält offen“ (5 Abrufe): Ja nach Rückfrage bestätigt einmal. Probe U–W (21 Abrufe): Rückfrage zum Funkvorschlag, Ja ohne Bezug, Ja nach Zielfrage, Vergessen nach Merken.
- EXE: 201.181.240 Bytes, SHA-256 `695492154474488067b4fed2d295df935aca079aca51f07837954bdb02e0c528`; öffentlicher Download geprüft. Release-Commit `f4059bbe8`.
