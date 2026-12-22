# Tracker v743 Alpha – Freiflug-Passagier: Landschaft, Grenzen, Gesprächsanfang

22.12.2026 · Web unverändert (v2737) · EFB-Webassets 74301 · Desktop unverändert (1.7.26 Alpha-Download, 1.7.25 regulär)

## Änderungen gegenüber v742

- **Landschaftswechsel** (Umbauplan §23.14): Größere Stadt, viel Wasser, großes Waldgebiet, dessen Ende oder Gebirge, wenn es sich deutlich von den letzten zehn Minuten abhebt. Stadt und See mit Namen, wenn die Karte ihn eindeutig hergibt.
- **Landesgrenze** beim Überflug, mit dem neuen Land, wenn die Karte es nennt.
- **Gesprächsanfang aus dem Gedächtnis:** Findet sich drei Minuten lang nichts, greift der Passagier etwas aus einem früheren Treffen auf. Höchstens einmal je Sitzung, derselbe Eintrag frühestens nach 14 Tagen.
- Alles im vorhandenen Takt der eigenen Bemerkungen; Pause und Stundenlimit gelten unverändert, Eigeninitiative 0 bleibt still.
- **Behoben:** Ein schnelles „Ja“ direkt nach einer Rückfrage zählt. Übelkeit in ihrer eigenen Pause hält Angstreaktionen nicht mehr auf. Ein nachgeholter Rückblick trägt den Tag des Gesprächs.

## Feldtest

- Kommen Landschaftswechsel zu selten oder zu oft, stimmen die Namen?
- Grenzüberflug; Gesprächsanfang bei einem Flug mindestens zwölf Stunden nach dem letzten Gespräch.
- „Ja“ sofort nach einer Rückfrage am Ende einer Durchsage.
- Im Log: `COMPANION_REMARK kind=landscape|border|memory_open|memory_shared`, `COMPANION_MEMORY event=opener`.

## Bekannt

- Landschaftswechsel brauchen mindestens fünfeinhalb Minuten Vorlauf. Wo die Karte kaum Flächen kennt (Alb, Ostschweiz), bleibt er eher still.
- Beim Einflug nach Deutschland fehlt oft der Landesname.
- Schreibt ein älterer Tracker die Langzeitdatei, geht der 14-Tage-Vermerk verloren.

## Verifikation

- 2.622 Tracker-Tests bestanden, zwei übersprungen (im sauberen Worktree des Release-Commits), dazu 21 Profil-Tests und der Cloud-Abgleich. Unter Windows, im Sim und im MSFS-EFB noch nicht geprüft.
- Release-Commit `0e4fe386f`. Öffentlicher Download bytegenau geprüft.
- `VFR-Multitool-Tracker.exe` · 201416310 Bytes · SHA-256 `299192acf41e06ace31c6d2810947caf01c53606ca1ca060abf22f0089f7fd47`
