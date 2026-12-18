# Tracker v731 Alpha – Fremder Beitrag ist kein Ja, Kartenaktionen zurücknehmen (Paket C)

18.12.2026 · Origin Alpha · Web v2717 · EFB-Webassets 73101

## Änderungen gegenüber v730

Folgen aus dem Codex-Audit von v728 und dem Befund der Live-Probe von Paket B, Plan `docs/Freiflug-Passagier Umbauplan.md` §23.5.

- **Fremder Beitrag ist kein Ja:** `bestaetigen` führt nur aus, wenn derselbe Beitrag sonst nichts ändert (anderes act- oder direct-Werkzeug, `ablehnen`, `ruhe`, `wieder_reden`), im selben Schritt oder davor. Sonst bleibt der Vorschlag offen, Maren stellt am Ende ihrer Antwort die feste Frage noch einmal (Frist neu, Log `event=held`). Nachschauen neben dem Ja ist erlaubt. Nach einem ausgeführten Ja wartet ein weiteres Anliegen auf den nächsten Beitrag. Keine Wortliste.
- **Zurücknehmen:** Neues Werkzeug `rueckgaengig` für die letzte Aktion an Karte oder Ausflug (Ziel markieren, Direct-To, Markierung entfernen, ohne Ziel weiter, Ausflug starten oder zurückstellen). Feste Rückfrage, erst das Ja stellt Route samt Briefing, Zielmarke und Ausflugsstatus wieder her. Nur 5 Minuten, einmal, und nicht, wenn Karte oder Ausflug inzwischen anders geändert wurden.

## Feldtest

- Offener Vorschlag, dann ein anderes Anliegen mit „Ja“ („Ja, und erinner mich …“): Erinnerung steht, Vorschlag nicht ausgeführt, Frage kommt wieder.
- Direct-To oder Ausflug starten, dann „mach das rückgängig“ + Ja: Route und Ausflug wie vorher, auch in Web-App und EFB.
- Nach Routenänderung in der App: Zurücknehmen wird abgelehnt.

Desktop-Installer, EFB-Community-Paket, Mindestversion und Stable bleiben unverändert.

## Bekannt (nicht in diesem Release behoben)

- Ruft das Modell auf einen fremden Satz nur `bestaetigen` auf, greift die Regel nicht; dann hilft das Zurücknehmen.
- Ein Gedächtnisvermerk zum Zurückstellen eines Ausflugs bleibt nach dem Zurücknehmen stehen.

## Verifikation

- Gesamte Suite: 2374 Tests, 2366 bestanden, 6 fehlgeschlagen, 2 übersprungen. Der SAR-Integrationsfall ist auch auf v730 (a6e4b35af) rot; Brand, Warnungen und Flugjournal einzeln grün (Schwankung in der vollen Suite).
- Gemini-Live: Probe Z1–Z3 (15 Abrufe), Ja mit Fremdanliegen zurückgehalten, Direct-To zurückgenommen.
- EXE: 201.193.810 Bytes, SHA-256 `f14817b84f07e98899cc4d2c1efc296fd0c03fd80bbec4e34d6f7bc55185cea9`; öffentlicher Download geprüft. Release-Commit `51577b33e`.
