# Tracker v672 Alpha – Intercom-Mikrofontest

Der Tracker liefert EFB-Webassets mit Revision 67201.

## Intercom: Mikrofon-Test (docs/Pax Conversation Plan.md, E4)

- Neuer lokaler Endpunkt `POST /api/v1/pax/speech-test` (nur mit Desktop-Token): erkennt die Probeaufnahme mit dem
  Stimmen-Schlüssel und meldet, welcher Frage sie zugeordnet würde. Er stellt nie eine Frage an den Pax und braucht
  keine laufende Mission. Log `PAX_SPEECH_TEST status= intent= by= chars= ms=` (ohne Inhalt).
- Gehört zur Desktop-App 1.7.3 (Mikrofon-Auswahl, Pegel, „Mikrofon testen“).

## Im Simulator prüfen

- „Mikrofon testen“ in der Desktop-App mit Headset-Mikrofon, mit und ohne laufende Mission.

## Artefakt

- [Tracker v672 Alpha](https://github.com/iNherjer/GA-Dispatcher-Alpha/releases/tag/v672) aus Commit `4c0d4abde`.
  Windows-x64-EXE mit 177327342 Bytes, SHA-256 `ccd05f9b87fb86f27580c58b0f960ab60d4ba35a28063f626c0f20a675d86c52`.
- Öffentlicher Download bytegenau geprüft. Aktivierung im Tracker-Alpha-Kanal. Tests: 1689 bestanden, 2 übersprungen.
