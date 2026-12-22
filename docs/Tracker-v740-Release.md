# Tracker v740 Alpha – Freiflug-Passagier: empfindlicher Magen

22.12.2026 · Web v2736 (neuer Regler im Profil-Editor) · EFB-Webassets 74001 · Desktop unverändert (1.7.26 Alpha-Download, 1.7.25 regulär)

## Änderungen gegenüber v739

- **Paket I2 (Umbauplan §23.13):** Dem Freiflug-Passagier kann übel werden, gerechnet wie bei den Missions-Passagieren.
  - Regler „Empfindlicher Magen“ 0–10: 0 nie, 5 wie mittlere Missions-Toleranz, 10 doppelt so stark. Ohne gespeicherten Wert gilt 5.
  - Die Stimme klingt je Stufe angeschlagen, auf Nachfrage kennt er sein Befinden. Von selbst meldet er sich ab „deutlich“ und bei Erholung, höchstens alle 15 min, ab Eigeninitiative 1 und 1000 ft AGL.
  - Der Wert liegt neben dem Profil in einem eigenen Cloud-Feld. Ältere Web- und Trackerstände übergehen ihn.
- **Missionen:** Bei dauernder Turbulenz heißt es auf Nachfrage nicht mehr „es wird langsam besser“. Werte, Stufen und Bewertung sind unverändert.
- `tracker.js`: Version; `gForce`, `turbulencePct` und `touchdownFpm` gehen an den Freiflug-Passagier.

## Feldtest

- Regler 5 und 10: Steilkurven über 45° oder längere Turbulenz über 1000 ft AGL, danach ruhig fliegen. Auf Stimme, Meldung und Erholung achten, zwischendurch nach dem Befinden fragen.
- Regler 0: keine Übelkeit.
- Im Log: `COMPANION_NAUSEA stage value`, `COMPANION_REACTION kind change reason level`.

## Bekannt

- Der Profil-Export enthält den Wert nicht, ein Import beginnt mit 5. Mit OpenAI-Stimme (alter Kern) wirkt der Regler nicht.

## Verifikation

- 2.521 Tracker-Tests bestanden, zwei übersprungen (im sauberen Worktree des Release-Commits), dazu Profil-Tests und Cloud-Abgleich. EXE enthält v740, EFB-Webassets 74001 und Paket I2. Unter Windows, im Sim und im MSFS-EFB noch nicht geprüft.
- Release-Commit `ef02960c0`. Öffentlicher Download bytegenau geprüft.
- `VFR-Multitool-Tracker.exe` · 201345720 Bytes · SHA-256 `ba783aa3e27c06b8cf682eaaa65ca1855ec5aeedeeaa185e512f7259add96816`
