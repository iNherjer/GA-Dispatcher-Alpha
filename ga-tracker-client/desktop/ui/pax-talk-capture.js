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
// Gerechnet wird nach der Audiouhr, nie nach der Ankunft der Bloecke (Umbauplan §23.12): Haengt das Fenster,
// kommen Tastendruck und Bloecke gesammelt und in beliebiger Reihenfolge an. Eine Aufnahme ist deshalb ein Fenster
// [Druecken - Vorlauf, Loslassen] auf einer gemeinsamen Zeitachse; das Ende wartet auf den Block, der es abdeckt.
const PREROLL_MS = 300;
// So lange bleibt Ton ausserhalb einer Aufnahme im Speicher: so spaet darf ein Tastendruck durch einen Haenger ankommen.
const HISTORY_MS = 2000;
// Laengste Wartezeit auf den letzten Block; danach zaehlt, was da ist (Audiothread steht).
const LAST_BLOCK_MS = 400;
const CLOCK_WINDOW_MS = 250;

function hasSignal(data) {
  for (let i = 0; i < data.length; i++) if (data[i] !== 0) return true;
  return false;
}
// Gegenprobe: bitgleich wiederholter Ton (Spur des frueheren Fehlers). Rauschen wiederholt sich nie; fast stille
// Stuecke zaehlen nicht. Raster 128 Werte = ein Schritt des Audiothreads. Der Schluessel ist nur eine Quersumme, damit
// die Probe nach 15 s Ton den Hauptthread nicht aufhaelt; Treffer werden Wert fuer Wert bestaetigt.
function repeatedFrames(blocks) {
  const seen = new Map();
  let count = 0;
  for (const block of blocks) for (let i = 0; i + 128 <= block.data.length; i += 128) {
    const part = block.data.subarray(i, i + 128);
    let key = 0;
    for (const value of part) key = (Math.imul(key, 31) + Math.round(value * 8388608)) | 0;
    const other = seen.get(key);
    if (!other) seen.set(key, part);
    else if (part.every((value, index) => value === other[index]) && new Set(part).size >= 8) count += 128;
  }
  return count;
}

function createPaxTalkCapture(options = {}) {
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const onReady = typeof options.onReady === 'function' ? options.onReady : () => {};
  const prerollMs = Number.isFinite(options.prerollMs) ? options.prerollMs : PREROLL_MS;
  let blocks = [], nextFrame = 0, active = null, lastRelease = -Infinity;
  const open = new Set(); // laufende Aufnahme und solche, die noch auf ihren letzten Block warten

  // Uhrzeit -> Nummer des Werts. Bloecke werden in Schueben gerechnet; der am wenigsten verspaetete in der Naehe gilt.
  function frameAt(time) {
    let offset = Infinity, nearest = null;
    for (const block of blocks) {
      const distance = Math.abs(block.at - time), own = block.at - (block.frame + block.data.length) * 1000 / block.rate;
      if (distance <= CLOCK_WINDOW_MS) offset = Math.min(offset, own);
      if (!nearest || distance < nearest.distance) nearest = { distance, own };
    }
    return Math.round((time - (offset < Infinity ? offset : nearest.own)) * blocks[0].rate / 1000);
  }
  // Bereit mit dem ersten echten Ton nach dem Druecken.
  function checkReady(shot, block) {
    if (shot.ready || block.at <= shot.pressedAt || block.at - block.data.length * 1000 / block.rate >= shot.releasedAt || !hasSignal(block.data)) return;
    shot.ready = true; shot.micWaitMs = Math.max(0, Math.round(block.at - shot.pressedAt));
    if (shot === active) onReady({ micWaitMs: shot.micWaitMs, cold: shot.cold });
  }
  // micOpen: Mikrofon lief schon (kein Kaltstart); dann zaehlt der Vorlauf mit, aber nie Ton der vorigen Aufnahme.
  function start(micOpen, pressedAt = now(), lead = prerollMs) {
    if (active) open.delete(active);
    active = { pressedAt, begin: Math.min(pressedAt, Math.max(micOpen ? pressedAt - lead : pressedAt, lastRelease)), releasedAt: Infinity,
      cold: !micOpen, ready: false, micWaitMs: null, resolve: null, timer: null };
    open.add(active);
    for (const block of blocks) checkReady(active, block);
    return active.begin;
  }
  // Jeder Block vom Mikrofon. at: Uhrzeit am Blockende, frame: Nummer des ersten Werts, beides aus dem Audiothread.
  function feed(data, rate, at = now(), frame = nextFrame) {
    const block = { data, rate, at, frame, lateMs: Math.max(0, now() - at) };
    blocks.push(block); nextFrame = frame + data.length;
    for (const shot of [...open]) { checkReady(shot, block); if (at >= shot.releasedAt) finish(shot); }
    let keep = at - HISTORY_MS;
    for (const shot of open) keep = Math.min(keep, shot.begin - CLOCK_WINDOW_MS);
    while (blocks.length > 1 && blocks[0].at < keep) blocks.shift();
  }
  // Loslassen. ready=false im Ergebnis: das Mikrofon hat bis dahin keinen Ton geliefert
  // (frames > 0 dabei: Bloecke kamen, aber nur Stille = Mikrofon tot).
  function stop(releasedAt = now()) {
    const shot = active;
    active = null;
    if (!shot) return Promise.resolve({ input: new Float32Array(0), frames: 0, heldMs: 0, ready: false, micWaitMs: null, cold: true, capturedAt: releasedAt, quality: null });
    shot.releasedAt = lastRelease = Math.max(shot.pressedAt, releasedAt);
    return new Promise(resolve => {
      shot.resolve = resolve;
      if (blocks.length && blocks[blocks.length - 1].at >= shot.releasedAt) finish(shot);
      // Zweiter kurzer Schritt: nach einem weiteren Haenger kommt der Zeitgeber sonst vor den wartenden Bloecken dran.
      else shot.timer = setTimeout(() => { shot.timer = setTimeout(() => finish(shot), 50); }, LAST_BLOCK_MS);
    });
  }
  function finish(shot) {
    if (!open.delete(shot)) return;
    clearTimeout(shot.timer);
    const from = blocks.length ? frameAt(shot.begin) : 0, to = blocks.length ? frameAt(shot.releasedAt) : 0;
    const used = blocks.filter(block => block.frame < to && block.frame + block.data.length > from);
    const parts = used.map(block => block.data.subarray(Math.max(0, from - block.frame), Math.max(0, to - block.frame)));
    const input = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
    let offset = 0;
    for (const part of parts) { input.set(part, offset); offset += part.length; }
    shot.resolve({ input, frames: input.length, heldMs: shot.releasedAt - shot.pressedAt, ready: shot.ready, micWaitMs: shot.micWaitMs, cold: shot.cold,
      capturedAt: shot.begin, quality: used.length ? measure(used) : null });
  }
  // Messwerte fuers Log: wiederholter Ton, Luecken der Audiouhr, Uhrzeit minus Audiozeit (Aussetzer im Treiber),
  // spaetester Block (= laengster Haenger des Hauptthreads, auf einen Block genau).
  function measure(used) {
    const first = used[0], last = used[used.length - 1], rate = first.rate, ms = frames => Math.round(frames * 1000 / rate);
    let missing = 0;
    for (let i = 1; i < used.length; i++) missing += Math.max(0, used[i].frame - used[i - 1].frame - used[i - 1].data.length);
    return { repeatMs: ms(repeatedFrames(used)), missingMs: ms(missing),
      clockMs: Math.round(last.at - first.at - (last.frame + last.data.length - first.frame - first.data.length) * 1000 / rate),
      stallMs: Math.round(Math.max(...used.map(block => block.lateMs))) };
  }
  // Mikrofon geschlossen: wartende Aufnahmen mit dem vorhandenen Ton beenden. cancel: auch die laufende verwerfen.
  function reset(cancel = false) {
    for (const shot of [...open]) if (shot !== active) finish(shot);
    if (cancel && active) { open.delete(active); active = null; }
    blocks = []; nextFrame = 0;
  }
  // Loslasszeit, sobald die laufende Aufnahme mehr als maxMs Ton hat, sonst null.
  function limit(maxMs) {
    if (!active || !blocks.length) return null;
    const first = blocks[0], begin = Math.max(active.begin, first.at - first.data.length * 1000 / first.rate);
    return blocks[blocks.length - 1].at - begin > maxMs ? Math.round(begin + maxMs) : null; // ganze ms: der Tracker lehnt andere Zeitpunkte ab
  }

  return { start, feed, stop, reset, limit, get recording() { return Boolean(active); }, get ready() { return Boolean(active && active.ready); } };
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

return { createPaxTalkCapture, hasSignal, levelAudio, clampGainDb, PREROLL_MS, HISTORY_MS, MANUAL_MIN_DB, MANUAL_MAX_DB };
});
