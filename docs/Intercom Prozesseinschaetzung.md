# Intercom – Einschätzung für die Prozessaufteilung

Stand 13.12.2026 · Basis 893449d1e mit lokalen Änderungen

**Empfehlung:** Den Intercom-Ablauf im Tracker koordinieren. Rechenintensive Teile bei messbaren Lastspitzen schrittweise in einen eigenen Prozess verlagern. Asynchrone Modellanfragen allein rechtfertigen den zusätzlichen Prozess nicht.

## Zuständigkeiten

- Im Hauptprozess bleiben Aufnahmebeginn, aktive Figur und Sitzung, Abbruch, Priorität von Funk und Warnungen, Freigabe der Wiedergabe sowie alle Entscheidungen über Aktionen und Speicherung. Ein Ergebnis eines Hilfsprozesses darf diese Prüfungen nie umgehen.
- PCM-Verarbeitung, Konvertierung, Zusammenführen großer Audiopuffer und aufwendige Aufbereitung von Kontextdaten zuerst messen. Bei Bedarf separat ausführen. Für Sprache einen eigenen Prozess vorsehen, damit langsame Karten- oder Rechercheaufträge die Antwortzeit nicht verlängern.
- Jede Anfrage an Aufnahme, Sitzung und Empfänger binden. Bei Missionswechsel, Profilwechsel oder neuer Aufnahme verspätete Ergebnisse verwerfen. Nach Prozessabbruch keine Gesprächsaktion automatisch wiederholen.

## Messung und Gegenprobe

Der [Companion-Planer](../ga-tracker-client/tracker-companion-planner.js) zeigt den Effekt bei großen Katalogen. Beim kalten Platzkatalog lag die größte Lücke eines 1-ms-Timers im Hauptprozess einmal bei 145 ms. Nach Auslagerung waren es bei drei Kaltstarts 6, 12 und 5 ms. Der zusätzliche Prozessstart erhöhte die Zeit bis zur ersten Antwort. Diese Messung betrifft ausschließlich Platzdaten.

Für das Intercom fehlen Messwerte unter Simulatorlast. Empfohlen sind Event-Loop-Verzögerung und Telemetrieabstände als p95, p99 und Maximum, dazu Zeiten von PTT-Ende bis Erkennung, Modellantwort, erstem hörbaren Ton und Abbruch. Leerlauf, gleichzeitige Kartensuche und Warnungen vergleichen. Mit synthetischem Audio und anonymen Zeitwerten arbeiten. Vor einer Verlagerung den gepackten Windows-Tracker einschließlich Kindprozessabbruch prüfen.

[Weitere Intercom-Befunde zur Gesprächshistorie und Aktionsfreigabe](Intercom%20Uebergabe%20C10.md)
