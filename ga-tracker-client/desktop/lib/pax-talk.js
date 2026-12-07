'use strict';
// Intercom (docs/Pax Conversation Plan.md, E4): eigene Tasten/Joystick-
// Buttons, unabhaengig von der Funk-Pause. Aufgenommen wird nur, solange eine
// davon gedrueckt ist; die Erkennung macht der Tracker.
const { normalizeBindings } = require('./windows-input');

const MAX_PAX_TALK_BINDINGS = 4;
const MAX_PAX_SPEECH_BYTES = 640 * 1024;

function normalizePaxTalkSettings(value = {}) {
  const source = value && typeof value === 'object' ? value : {};
  return {
    enabled: source.enabled === true,
    bindings: normalizeBindings(source.bindings).slice(0, MAX_PAX_TALK_BINDINGS),
    // Mikrofon-Geraete-ID aus dem Fenster (enumerateDevices); leer = Windows-Standard.
    micDeviceId: typeof source.micDeviceId === 'string' && /^[\x21-\x7e]{1,256}$/.test(source.micDeviceId) ? source.micDeviceId : '',
    // Pegel (1.7.12): auto = jede Aufnahme auf festen Pegel; manual = feste Verstaerkung micGainDb.
    micLevelMode: source.micLevelMode === 'manual' ? 'manual' : 'auto',
    micGainDb: Number.isFinite(Number(source.micGainDb)) ? Math.max(-12, Math.min(24, Math.round(Number(source.micGainDb)))) : 0,
    // Testschalter Erkennung: '' = nach Intercom-Modell, 'lite' = immer Flash-Lite (Tracker-Umgebung, ab Trackerstart).
    sttModel: source.sttModel === 'lite' ? 'lite' : ''
  };
}

module.exports = { normalizePaxTalkSettings, MAX_PAX_TALK_BINDINGS, MAX_PAX_SPEECH_BYTES };
