# Tracker v714 Alpha – Gespräche im Freiflug

15.12.2026 · Origin Alpha · Web v2695 · EFB-Webassets 71401

## Änderungen gegenüber v713

- Die Begleitung reagiert im Freiflug persönlicher auf spontane Fragen und Kritik. Die aktuelle Szene am Boden steht näher an der Frage.
- Ein spontaner Vorschlag kann im Gespräch bleiben. Für eine Einladung zu einem späteren Ausflug muss das vorgeschlagene Ziel aus den Worten des Piloten stammen. Eine bestätigte Planung bleibt ein separater Vorgang.
- Eine Rückfrage soll eine angekündigte Erzählung offen lassen. Zum Schließen prüft der Tracker den angegebenen Abschlussgrund und ein Zitat aus der aktuellen Aussage. Beide Angaben stammen aus derselben Modellantwort und können missverstanden werden.
- Bei einer verworfenen Entscheidung über Gesprächsruhe oder Flugvorhaben kann die Begleitung um Wiederholung bitten. Bei technisch fehlgeschlagener Antwort auf eine direkte Auswahl fragt sie lokal nach. Ungültige Änderungen werden dadurch nicht bestätigt.

## Feldtest

Am Boden ohne Route mit PC-Audio und aktivierten passenden Erinnerungen nach einer spontanen Idee fragen und darauf eingehen. Auf Ton, Fluglage und Gesprächsanschluss achten. Ein persönliches Thema für später ankündigen, nach einer längeren Pause erfragen, korrigieren und erneut erfragen. Dann ausdrücklich zurückziehen. Bei einer Bitte um Ruhe die Eigeninitiative und die anschließende Wiederaufnahme prüfen. Im Log kennzeichnet unconfirmed_decision eine Rückfrage nach einer verworfenen Entscheidung.

Die experimentelle Umgebungssuche, persönliche Ortsbiografien und Kartenmarkierungen sind nicht enthalten. Desktop-Installer, EFB-Community-Paket, Mindestversion und Stable bleiben unverändert. Windows, MSFS-EFB und echte Sprachausgabe sind noch im Feld zu prüfen.

## Verifikation

- Quellstand `e04c79975` · [Release v714](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v714)
- Regulärer Tracker-Lauf mit Loopback 2.207 bestanden, zwei ohne externe Missionsdatei übersprungen. 18 zusätzliche Profiltests bestanden.
- In einem zusätzlichen Parallellauf verfehlte eine unterbrochene Navigationswarnung einmal das Testzeitfenster. Drei isolierte Wiederholungen bestanden. Im Feld auf die Wiederaufnahme nach Sprachausgabe achten.
- Windows x64 · 200.823.546 Bytes · öffentlicher Download bytegleich mit dem Build
- SHA-256 `9018be2115fb9c25400b97a1299b4a408b563887ec01b065b88d5576d8098d25`
