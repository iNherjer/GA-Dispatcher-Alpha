(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GAPaxTalkCapture = api;
})(typeof window !== 'undefined' ? window : null, function() {
'use strict';
// Intercom-Aufnahme (Testflug 07.12.2026): Das Rauschen kam beim Druecken sofort, das Mikrofon
// lieferte aber erst nach dem Oeffnen Ton - der Satzanfang ging verloren, kurze Saetze ganz.
// Darum: Bereitsignal erst mit dem ersten echten Mikrofonton (onReady), bei offenem Mikrofon
// ein kurzer Vorlauf (PREROLL_MS) vor dem Druecken, und Messwerte fuers Log (nie Inhalte).
const PREROLL_MS = 300;

function hasSignal(data) {
  for (let i = 0; i < data.length; i++) if (data[i] !== 0) return true;
  return false;
}

function createPaxTalkCapture(options = {}) {
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const onReady = typeof options.onReady === 'function' ? options.onReady : () => {};
  const prerollMs = Number.isFinite(options.prerollMs) ? options.prerollMs : PREROLL_MS;
  let recording = false, waiting = false, startedAt = 0, micWaitMs = null, cold = false;
  let chunks = [], frames = 0, preroll = [], prerollFrames = 0;

  // micOpen: Mikrofon lief schon (kein Kaltstart); dann zaehlt der Vorlauf mit.
  function start(micOpen) {
    recording = true; waiting = true; startedAt = now(); micWaitMs = null; cold = !micOpen;
    const earliest = micOpen && preroll.length ? preroll[0].at : startedAt;
    chunks = micOpen ? preroll.map(block => block.copy) : []; frames = micOpen ? prerollFrames : 0;
    preroll = []; prerollFrames = 0;
    return earliest;
  }
  // Jeder Block vom Mikrofon; ausserhalb der Aufnahme nur als kurzer Vorlauf behalten.
  function feed(data, sampleRate) {
    const copy = new Float32Array(data);
    if (!recording) {
      preroll.push({ copy, at: now() - Math.ceil(copy.length * 1000 / sampleRate) }); prerollFrames += copy.length;
      const keep = sampleRate * prerollMs / 1000;
      while (preroll.length > 1 && prerollFrames - preroll[0].copy.length >= keep) prerollFrames -= preroll.shift().copy.length;
      return;
    }
    chunks.push(copy); frames += copy.length;
    // Testflug 07.12.2026 (Desktop 1.7.15): Ein stillgelegtes Mikrofon lieferte Bloecke aus reinen Nullen,
    // das Rauschen kam trotzdem. Bereit erst bei echtem Ton (auch Grundrauschen ist nie exakt 0).
    if (waiting && hasSignal(copy)) { waiting = false; micWaitMs = now() - startedAt; onReady({ micWaitMs, cold }); }
  }
  // Ergebnis der Aufnahme; ready=false: das Mikrofon hat bis zum Loslassen keinen Ton geliefert
  // (frames > 0 dabei: Bloecke kamen, aber nur Stille = Mikrofon tot).
  function stop() {
    recording = false;
    const input = new Float32Array(frames);
    let offset = 0;
    for (const chunk of chunks) { input.set(chunk, offset); offset += chunk.length; }
    const result = { input, frames, heldMs: now() - startedAt, ready: !waiting, micWaitMs, cold };
    waiting = false; chunks = []; frames = 0;
    return result;
  }
  function reset() { recording = false; waiting = false; chunks = []; frames = 0; preroll = []; prerollFrames = 0; }

  return { start, feed, stop, reset, get recording() { return recording; }, get ready() { return recording && !waiting; },
    get frames() { return frames; } };
}

// Pegel (Testflug 07.12.2026): Die Windows-/Browser-Automatik startete nach jedem Oeffnen leise
// (-20/-17 dB, Erkennung leer) und regelte dann bis an den Anschlag (0 dB, verzerrt). Darum ohne
// Browser-Automatik aufnehmen und hier einmal je Aufnahme pegeln:
// auto: lautester Wert auf -3 dBFS (hoechstens +26 dB, hoechstens -6 dB leiser);
// manual: feste Verstaerkung gainDb (-12 … +24), Spitzen weich begrenzt.
const AUTO_TARGET_DB = -3, AUTO_MAX_GAIN_DB = 26, AUTO_MIN_GAIN_DB = -6;
const MANUAL_MIN_DB = -12, MANUAL_MAX_DB = 24;
const dbOf = value => (value > 0 ? 20 * Math.log10(value) : -96);
function peakOf(input) { let peak = 0; for (let i = 0; i < input.length; i++) { const v = Math.abs(input[i]); if (v > peak) peak = v; } return peak; }
// Weiche Begrenzung ab -1 dBFS, damit Spitzen nicht hart abgeschnitten klingen.
function softLimit(value) {
  const knee = 0.89, abs = Math.abs(value);
  if (abs <= knee) return value;
  return Math.sign(value) * (knee + (1 - knee) * Math.tanh((abs - knee) / (1 - knee)));
}
function clampGainDb(value) {
  const number = Math.round(Number(value));
  return Number.isFinite(number) ? Math.max(MANUAL_MIN_DB, Math.min(MANUAL_MAX_DB, number)) : 0;
}
function levelAudio(input, options = {}) {
  const rawPeak = peakOf(input), rawPeakDb = Math.round(dbOf(rawPeak));
  let gainDb = options.mode === 'manual' ? clampGainDb(options.gainDb) : 0;
  if (options.mode !== 'manual') gainDb = rawPeak > 0 ? Math.max(AUTO_MIN_GAIN_DB, Math.min(AUTO_MAX_GAIN_DB, AUTO_TARGET_DB - dbOf(rawPeak))) : 0;
  const gain = Math.pow(10, gainDb / 20);
  const output = new Float32Array(input.length);
  for (let i = 0; i < input.length; i++) output[i] = softLimit(input[i] * gain);
  // verdict fuer den Mikrofontest: zu leise / uebersteuert schon am Mikrofon / gut.
  const verdict = rawPeakDb >= -1 ? 'clipped' : options.mode === 'manual'
    ? (rawPeakDb + gainDb < -20 ? 'quiet' : rawPeakDb + gainDb > 0 ? 'loud' : 'ok')
    : (rawPeakDb < -45 ? 'quiet' : 'ok');
  return { output, gainDb: Math.round(gainDb), rawPeakDb, peakDb: Math.round(dbOf(peakOf(output))), verdict };
}

return { createPaxTalkCapture, hasSignal, levelAudio, clampGainDb, PREROLL_MS, MANUAL_MIN_DB, MANUAL_MAX_DB };
});
