# Tracker v723 Alpha – Gestreamte Sprachausgabe des Freiflug-Passagiers

16.12.2026 · Origin Alpha · Web v2704 · EFB-Webassets 72301

## Änderungen gegenüber v722

Gilt für den neuen Gesprächskern (Freiflug-Passagier, Umbauplan Etappe 2b, §18). Missionen und der alte Weg bleiben unberührt.

- **Schneller erster Ton:** Der Tracker liest die Sprachausgabe als Stream und gibt sie in Teilen weiter. Der erste Teil endet in der ersten Sprechpause nach etwa 1,5 s, jeder weitere ist mindestens doppelt so lang. Live kam der erste Ton nach 0,9 bis 1,1 s statt nach 3,2 bis 4,2 s ab fertigem Antworttext.
- **Abspielgeräte unverändert:** Die Teile sind normale Wiedergabeaufträge. Keine neue Desktop-Version nötig.
- **Rückfall:** Bringt der Stream keinen Ton (Fehler, Drosselung), wird wie bisher am Stück erzeugt.
- **Log:** `COMPANION_API TTS_STREAM part=1 …`, `… done … parts=…`, `… failed …`.

## Feldtest

- Längere Fragen stellen („Erzähl mir was über die Gegend“): Die Antwort soll deutlich früher beginnen.
- Auf die Übergänge zwischen den Teilen hören: Sie liegen in Sprechpausen. Hörbare Lücken oder doppeltes Rauschen bitte melden.
- Sprechtaste während einer langen Antwort: Die Antwort soll wie bisher pausieren und weiterlaufen.

Desktop-Installer, EFB-Community-Paket, Mindestversion und Stable bleiben unverändert.

## Verifikation

- Gesamte Suite: 2289 Tests, 2287 bestanden, 0 fehlgeschlagen, 2 übersprungen. Ein schwankender Missionstest lief einzeln 4 von 4 Mal fehlerfrei.
- TTS-Abrufe: Messung 10, Live-Tests 6.
