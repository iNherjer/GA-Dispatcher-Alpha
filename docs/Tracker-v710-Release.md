# Tracker v710 Alpha – Flugbegleiter auf mehreren Geräten

14.12.2026 · Origin · Basis 973fe5d05 · Web v2686 · EFB-Webassets 71001 · Desktop wird separat aktualisiert

## Erste Übernahme

1. Öffne die aktualisierte Alpha-App zuerst auf dem Gerät mit deinen bisherigen Profilen. Melde dich mit deiner Piloten-ID an und aktiviere Auto-Sync.
2. Unter **Einstellungen → Meine Flugbegleiter** kannst du die Begleitung ein- oder ausschalten und ein Profil auswählen. **Profile verwalten** öffnet alle bisherigen Felder in einem separaten Fenster. Die Hilfe steht unter **?**.
3. Warte vor dem Schließen auf **Mit der Cloud synchronisiert**. „Lokal gespeichert“ im Editor bestätigt nur die Speicherung im Browser. Öffne die App auf dem zweiten Gerät mit derselben Piloten-ID. Bei abweichenden lokalen Änderungen kannst du vor der Entscheidung einzelne Profile exportieren. Die gewählte Fassung ersetzt die jeweils andere Bibliothek komplett.
4. Starte den Alpha-Tracker v710 auch bei geschlossener App. Beim Start und alle 90 Sekunden liest er die aktive Auswahl. Offline bleibt die zuletzt bestätigte Auswahl erhalten. Der bisherige Relay-Weg übermittelt bestätigte Änderungen auch direkt. Die Schalter in EFB und Karte für temporäre Ruhe und Aus bleiben getrennt.

Die Cloud speichert die Profile einschließlich persönlicher Beschreibungen, Einstellungen und Auswahl. Gesprächsinhalte, Erinnerungsdateien und Ausflugsspeicher werden durch diese Funktion nicht hochgeladen. Die Tracker-Auswahl liegt wie bisher im Klartext auf dem PC. Beim Wechsel der Piloten-ID bleiben die Bibliotheken getrennt.

## Technik und Prüfung

Sync V2 schreibt die Felder companionLibrary und companionSelection gemeinsam mit Versionsprüfung. Der Tracker liest nur die Auswahl. Es ist kein Worker-Deployment erforderlich. Bei parallelen Änderungen gibt es keine automatische Zusammenführung. Die Preview von Maren allein legt kein Cloud-Profil an.

Tracker-Suite 2093 bestanden, 2 übersprungen. 264 gezielte Nachtests, 48 Sync-Tests und 18 Companion-Webtests bestanden. Lokaler Worker-Rundlauf mit synthetischen Kontodaten und echtem Intercom, Browserprüfung der Einstellungen und Ausflüge in Chromium und WebKit. Offene Gegenprobe mit zwei physischen Geräten, Windows und MSFS-EFB.

## Verifizierter Download

[Tracker v710 Alpha](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/download/v710/VFR-Multitool-Tracker.exe) · Windows x64 · 200.761.829 Bytes · Build d7206c437

SHA-256 `b83cf9bf76e952ffcfb3fd1d4e10b14dc75884be954c8c99702f1bd4b246e5c5`
