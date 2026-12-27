# Tracker Desktop 1.7.28 – Nur noch Gemini

27.12.2026 · für alle über Web-Download und regulären Windows-Updater · [Tracker v758](Tracker-v758-Release.md)

- Die Einrichtung und die Einstellungen fragen nur noch nach einem Gemini-Schlüssel.
- Ein früher gespeicherter OpenAI-Schlüssel bleibt verschlüsselt liegen, wird aber nicht mehr benutzt oder an den Tracker gegeben. Die App weist darauf hin. „Entfernen“ löscht ihn, ein neuer Gemini-Schlüssel ersetzt ihn.
- Ein gespeicherter Gemini-Schlüssel bleibt unverändert.

## Verifikation

- Installation, Update und der Hinweis bei einem alten OpenAI-Schlüssel stehen unter Windows noch aus. Rückfall: `latest.yml` und `alpha.yml` auf 1.7.27.
- 216 Tests bestanden, drei übersprungen.
- Release-Commit `08817bcdb`. Alle 16 Laufzeitabhängigkeiten sind im Paket. Öffentlicher Download, Blockmap und Update-Metadaten bytegenau geprüft. Kanäle und Web-Knopf seit Web v2764.
- `VFR-Multitool-Tracker-Setup-1.7.28.exe` · 100615514 Bytes · SHA-256 `97c466e1cd0e6404a3f8fc56b3e18a5c50996ff47dfc6fa458bbd8afdca9741b`
- SHA-512 `xSKiCETLFgPd20jK3RA+xeDaUoVYcPjdeQ3DzNQcyuvu1G23jpqMvaKa7D5APCZOMJYojQyan2ZmIwViLt89Hg==`
