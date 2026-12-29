# Tracker v765 Alpha – Ansage bei erschöpftem Gemini-Kontingent

29.12.2026 · Web v2780 · EFB-Webassets 76501 · Desktop (1.7.28) und EFB-Paket (0.4.29) unverändert

## Befund

- Ein Tester meldete, dass der Pax nach vielen Fragen verstummt. Log (Tracker v763, kostenloser Tarif, 28.12.2026): Engpass ist die Sprachausgabe. Je Stimmmodell kamen 10 bis 11 Tonausgaben zustande (3.8 Flash 11, 3.1 Flash 11, 2.5 Flash 10), dazu ein Füllsatz. Mit jedem Modellwechsel änderte sich die Stimme, danach scheiterte jede Ausgabe lautlos. Antworttexte und Spracherkennung liefen weiter.
- Ein Tageslimit von etwa zehn je Modell ist daraus geschlossen, nicht belegt: Die Kennung des Limits stand nicht im Log.
- Nachgestellt: Eine stumme Antwort kostete elf Stimmabrufe in rund 5 s.

## Änderungen gegenüber v764

- **Feste Ansage** (`audio-pax/gemini-quota-v1`, Deutsch und Englisch): „für heute aufgebraucht“ nur beim Tageslimit des kostenlosen Tarifs, sonst „in ein paar Minuten noch einmal“. Nach einer Frage höchstens alle fünf Minuten, ohne Frage höchstens einmal je Stunde. Erzeugung: `tools/generate-quota-notice-clips.cjs`.
- **Kontingentwächter** (`tracker-gemini-quota.js`): sperrt ein Modell nach einem genannten Limit (Tag: Neuversuch alle zehn Minuten, kurz: 10 bis 60 s). Eine Limit-Absage probiert keine weiteren Stimmen desselben Modells mehr.
- **Log:** `GEMINI_LIMIT` (Modell, Art, Kennung, Grenze), `GEMINI_CALLS` (Abrufe je Mission bzw. Freiflug und Modell), `GEMINI_QUOTA_NOTICE`. Nicht gezählt: Charter-Rückblick, Ausflugsplaner, Missionserzeugung in der Web-App.

## Feldtest

- Punkt `quota765` im Feldtest-Plan.

## Verifikation

- Tracker-Tests: 3145 bestanden, 2 übersprungen, 0 rot. Probeflug mit `--lang`: 47 von 47.
- Abspielen der Ansage unter Windows und im Sim noch nicht geprüft.
- Release-Commit `89b78a0f3`. EXE 203477028 Bytes, SHA-256 `0525e8d544ef034baa9425473cf590d61cdbefadac6e0adcbe40b6b78e224c64`. Öffentlicher Download bytegenau geprüft. Web v2781 schaltet den Alpha-Kanal um.
