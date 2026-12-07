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

function createPaxTalkCapture(options = {}) {
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const onReady = typeof options.onReady === 'function' ? options.onReady : () => {};
  const prerollMs = Number.isFinite(options.prerollMs) ? options.prerollMs : PREROLL_MS;
  let recording = false, waiting = false, startedAt = 0, micWaitMs = null, cold = false;
  let chunks = [], frames = 0, preroll = [], prerollFrames = 0;

  // micOpen: Mikrofon lief schon (kein Kaltstart); dann zaehlt der Vorlauf mit.
  function start(micOpen) {
    recording = true; waiting = true; startedAt = now(); micWaitMs = null; cold = !micOpen;
    chunks = micOpen ? preroll.slice() : []; frames = micOpen ? prerollFrames : 0;
    preroll = []; prerollFrames = 0;
  }
  // Jeder Block vom Mikrofon; ausserhalb der Aufnahme nur als kurzer Vorlauf behalten.
  function feed(data, sampleRate) {
    const copy = new Float32Array(data);
    if (!recording) {
      preroll.push(copy); prerollFrames += copy.length;
      const keep = sampleRate * prerollMs / 1000;
      while (preroll.length > 1 && prerollFrames - preroll[0].length >= keep) prerollFrames -= preroll.shift().length;
      return;
    }
    chunks.push(copy); frames += copy.length;
    if (waiting) { waiting = false; micWaitMs = now() - startedAt; onReady({ micWaitMs, cold }); }
  }
  // Ergebnis der Aufnahme; ready=false: das Mikrofon hat bis zum Loslassen keinen Ton geliefert.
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

return { createPaxTalkCapture, PREROLL_MS };
});
