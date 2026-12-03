# Tracker v672 Alpha – Intercom-Mikrofontest

Der Tracker liefert EFB-Webassets mit Revision 67201.

## Intercom: Mikrofon-Test (docs/Pax Conversation Plan.md, E4)

- Neuer lokaler Endpunkt `POST /api/v1/pax/speech-test` (nur mit Desktop-Token): erkennt die Probeaufnahme mit dem
  Stimmen-Schlüssel und meldet, welcher Frage sie zugeordnet würde. Er stellt nie eine Frage an den Pax und braucht
  keine laufende Mission. Log `PAX_SPEECH_TEST status= intent= by= chars= ms=` (ohne Inhalt).
- Gehört zur Desktop-App 1.7.3 (Mikrofon-Auswahl, Pegel, „Mikrofon testen“).

## Im Simulator prüfen

- „Mikrofon testen“ in der Desktop-App mit Headset-Mikrofon, mit und ohne laufende Mission.
