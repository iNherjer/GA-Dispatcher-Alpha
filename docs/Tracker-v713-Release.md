# Tracker v713 Alpha – Hotfix für Gespräche im Freiflug

15.12.2026 · Origin Alpha · Web v2694 · EFB-Webassets 71301

## Änderungen gegenüber v712

- Eine ungültige Gedächtnisänderung kann verworfen werden, während die Begleitung den gültigen Satz ausspricht. Ein unbelegter Abschluss lässt den Gesprächsfaden offen. Unabhängige belegte Ergänzungen können erhalten bleiben.
- Im freien Gespräch mit Fluggedächtnis folgt Gemini der eingestellten Tarifreihenfolge. Bei einem technischen Fehler oder unlesbarem JSON kann eine zusätzliche Textanfrage mit Gesprächskontext an das nächste Modell gehen. Diese Ersatzantwort kann keine Änderung speichern oder Planung starten.
- Bei passender Ziellandung bleibt der geplante Anlass auch dann gespeichert, wenn die Sitzung vor der optionalen Anekdote endet. Die Begleitung darf eine zwischenzeitliche Bearbeitung oder Löschung des Eintrags nicht rückgängig machen.
- Eine beschädigte oder zu große Erlebnisdatei blockiert den bestätigten Reset des Profils nicht mehr. Die Hauptdatei muss weiterhin lesbar sein.

## Feldtest

Mit PC-Audio und passenden Erinnerungen im freien Flug eine Stimmung beschreiben, später ändern und nach einem offenen Gesprächsthema fragen. Bei fehlender Antwort die zugehörigen COMPANION_TURN-Zeilen prüfen. speech_only mit discarded_update bedeutet, dass der vorhandene Satz ohne die verworfene Änderung gesprochen werden kann. text_fallback kennzeichnet einen erfolgreichen Ersatzabruf. Erst completed bestätigt die Wiedergabe.

Nach einem gemeinsamen Ausflug mit aktiviertem Dateispeicher und Ortsgedächtnis direkt nach bestätigter Landung ins Menü wechseln. Beim nächsten Start prüfen, ob der geplante Anlass erhalten ist. Eine fiktive Anekdote ist optional.

Desktop, Stable und die Mindestversion bleiben unverändert. Die Prüfung unter Windows und im MSFS-EFB steht aus.

## Verifikation

- Quellstand `ecc5ad697` · [Release v713](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v713)
- 2.290 Tests bestanden, zwei ohne externe Missionsdatei übersprungen.
- Windows x64 · 200.820.333 Bytes · öffentlicher Download bytegleich mit dem Build
- SHA-256 `833d733a70da81e0f40659dc5ce7fc836cd09b6ed413a849b89f45333a7b70a9`
