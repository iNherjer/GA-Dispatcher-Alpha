# Tracker Desktop 1.7.25 – Sprechtaste am CLS-60

20.12.2026 · Alpha-Download und `alpha.yml` · [Tracker v737](Tracker-v737-Release.md)

Intercom und Funk-Pause prüfen beim Start und Wiederverbinden zuerst die angelernte Geräte-ID und die Zahl der Tasten. Bei geänderter ID wechselt die App nur zu einem eindeutig passenden Anschluss. Bei mehreren möglichen Anschlüssen die Taste erneut anlernen.

## Feldtest

Am CLS-60 Button 15 halten, sprechen und loslassen. Im Funk-Pause-Log die Geräte-ID mit der angelernten ID vergleichen und auf `INTERCOM INPUT button down`, `button up` und `INTERCOM SPEECH` achten. Nach erneutem Anschließen wiederholen.

## Verifikation

- 206 Tests bestanden, drei übersprungen. Alle 16 Laufzeitabhängigkeiten und der Windows-Eingabehelfer sind im Paket geprüft. Installation, Update und CLS-60 am Windows-PC stehen aus.
- Release-Commit `a378b0d3f`. Öffentlicher Download bytegenau geprüft.
- `VFR-Multitool-Tracker-Setup-1.7.25.exe` · 100612777 Bytes · SHA-256 `4c47f8035794d7bdba12af197a28d248051185d5ae3ba34b7c7f093193b9fdac`
- SHA-512 `uOvoJFbqbhX1lGM5+csIgtcvezMTdvIpydQgMuhDIZ+l+xm1qXADQYUgWBCA4xCA+fQbgINAG9mffPXt2igAtQ==`. Blockmap und Update-Metadaten ebenfalls bytegenau geprüft.

## Regulärer Windows-Updater am 21.12.2026

Auf ausdrücklichen Wunsch für alle über `latest.yml` freigegeben. Der Installer ist unverändert. SHA-512 des öffentlichen Downloads stimmt mit dem Manifest überein, Blockmap abrufbar. Erneut 206 Tests bestanden, drei übersprungen. Installation, Start, Update von 1.7.24 und CLS-60-Feldtest unter Windows stehen noch aus.
