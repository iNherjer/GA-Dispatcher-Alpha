# Desktop 1.7.10 – Intercom-Modell: Standard oder Qualität

Nur die Windows-App, Tracker unverändert.

- **Neue Namen (User 07.12.2026):** Im Intercom-Menü heißt die Auswahl „Intercom-Modell“ mit
  „Standard · Flash-Lite“ (Wert `free`, Voreinstellung) und „Qualität · 3.8 Flash“ (Wert `paid`).
  „Kostenlos“ war für Nutzer mit bezahltem Schlüssel irreführend.
- Die mittlere Wahl „Bezahlt · Intercom mit Flash-Lite“ (`paid_lite`) entfällt; sie unterschied sich nur
  in der Erkennung und fällt auf Standard.
- Hinweis unter der Auswahl: Qualität braucht einen bezahlten Schlüssel, kostet je Intercom-Antwort etwa
  das Doppelte, ab 01.01.2027 etwa das Vierfache (Preise Google, Stand 07.12.2026: 3.8 Flash 0,75/3,75 $
  je 1 Mio. Tokens, ab Januar 1,50/7,50 $; 3.5 Flash-Lite 0,30/2,50 $ unverändert).

## Prüfen unter Windows

- Intercom-Menü zeigt „Intercom-Modell: Standard · Flash-Lite“; auf Qualität umstellen → „Gespeichert und im Tracker aktiv.“, Log `VOICE_GEMINI_PLAN plan=paid`.
