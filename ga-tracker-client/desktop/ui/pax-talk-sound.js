(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GAPaxTalkSound = api;
})(typeof window !== 'undefined' ? window : null, function() {
'use strict';
// Intercom-Rueckmeldung (User 04.12.2026, Hoerprobe „Leerlauf“): Knacken beim Oeffnen,
// solange die Taste gedrueckt ist leises, unregelmaessig wechselndes Rauschen mit
// Lichtmaschinen-Fiepen und Zuendknistern, beim Loslassen Knacken und Rauschfahne.
// Rein synthetisch (WebAudio), keine Audiodateien. Kein gleichmaessiger LFO und keine
// tiefen Frequenzen, damit es nicht nach laufendem Haushaltsgeraet klingt.
const PRESET = Object.freeze({ master: 0.55, noise: 0.22, wobble: 0.40, whine: 0.12, whineHz: 1050, ign: 0.16, rpm: 1000, click: 0.55, tail: 0.40 });

function createPaxTalkSound(options = {}) {
  const p = Object.assign({}, PRESET, options.preset || {});
  const AudioCtx = options.AudioContext || (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext));
  const random = typeof options.random === 'function' ? options.random : Math.random;
  let ctx = null, master = null, noiseBuf = null, ignBuf = null, bed = null;

  function ensure() {
    if (ctx || !AudioCtx) return !!ctx;
    ctx = new AudioCtx();
    master = ctx.createGain(); master.gain.value = Math.pow(p.master, 2) * 1.6; master.connect(ctx.destination);
    // Rosa Rauschen (Paul Kellet), 4 s Schleife
    const len = ctx.sampleRate * 4; noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856; b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
    }
    // Zuendimpulse: Vierzylinder, zwei Magnete -> 4 Funken pro Umdrehung, leicht unregelmaessig
    const rate = p.rpm / 60 * 4, n = ctx.sampleRate * 2; ignBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    const g = ignBuf.getChannelData(0), period = ctx.sampleRate / rate, clickLen = Math.floor(ctx.sampleRate * 0.0009);
    for (let pos = 0, k = 0; pos < n; k++) {
      const amp = (k % 2 ? 0.55 : 1) * (0.75 + random() * 0.5);
      for (let i = 0; i < clickLen && pos + i < n; i++) g[Math.floor(pos) + i] += amp * (random() * 2 - 1) * Math.exp(-i / (clickLen * 0.25));
      pos += period * (1 + (random() - 0.5) * 0.03);
    }
    return true;
  }
  function band(input, lo, hi) {
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = lo; hp.Q.value = 0.7;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = hi; lp.Q.value = 0.7;
    input.connect(hp); hp.connect(lp); return lp;
  }
  function loop(buffer) { const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; return s; }

  // Knacken: Kontakt mit kurzem Nachprellen + tiefer Plopp; beim Schliessen etwas dunkler.
  function crack(open) {
    if (!p.click) return;
    const t = ctx.currentTime, peak = 1.1 * p.click;
    const s = loop(noiseBuf), bp = ctx.createBiquadFilter(), gain = ctx.createGain();
    bp.type = 'bandpass'; bp.frequency.value = open ? 2200 : 1500; bp.Q.value = 0.9;
    s.connect(bp); bp.connect(gain); gain.connect(master);
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(peak, t + 0.002);
    gain.gain.exponentialRampToValueAtTime(peak * 0.25, t + 0.012); gain.gain.linearRampToValueAtTime(peak * 0.5, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + (open ? 0.07 : 0.05));
    s.start(t, random() * 3); s.stop(t + 0.1);
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(open ? 190 : 140, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.03);
    og.gain.setValueAtTime(0.35 * p.click, t); og.gain.exponentialRampToValueAtTime(0.0005, t + 0.035);
    o.connect(og); og.connect(master); o.start(t); o.stop(t + 0.05);
  }

  function wander() {
    if (!bed) return;
    const t = ctx.currentTime;
    bed.nWob.gain.setTargetAtTime(1 - p.wobble * 0.7 * random(), t, 0.08 + random() * 0.25);
    const f = p.whineHz * (1 + (random() - 0.5) * 0.012);
    bed.o1.frequency.setTargetAtTime(f, t, 0.15); bed.o2.frequency.setTargetAtTime(f * 2.01, t, 0.15);
    bed.wWob.gain.setTargetAtTime(0.75 + random() * 0.25, t, 0.2);
    bed.timer = setTimeout(wander, 140 + random() * 320);
  }

  function open() {
    if (bed || !ensure()) return;
    const sinkId = typeof options.getOutputDeviceId === 'function' ? (options.getOutputDeviceId() || '') : null;
    if (sinkId !== null && typeof ctx.setSinkId === 'function' && ctx.sinkId !== sinkId) ctx.setSinkId(sinkId).catch(() => {});
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(() => {});
    crack(true);
    const t = ctx.currentTime, out = ctx.createGain();
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(1.6, t + 0.015); out.gain.setTargetAtTime(1, t + 0.02, 0.06);
    out.connect(master);
    const ns = loop(noiseBuf), nWob = ctx.createGain(), ng = ctx.createGain();
    ng.gain.value = Math.pow(p.noise, 1.6) * 0.9;
    band(ns, 350, 3200).connect(nWob); nWob.connect(ng); ng.connect(out); ns.start(t, random() * 3);
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), o2g = ctx.createGain(), wWob = ctx.createGain(), wg = ctx.createGain();
    o1.type = 'sine'; o2.type = 'sine'; o1.frequency.value = p.whineHz; o2.frequency.value = p.whineHz * 2.01;
    o2g.gain.value = 0.18; wg.gain.value = Math.pow(p.whine, 1.8) * 0.12;
    o1.connect(wWob); o2.connect(o2g); o2g.connect(wWob); wWob.connect(wg); wg.connect(out); o1.start(t); o2.start(t);
    const ig = loop(ignBuf), igg = ctx.createGain();
    igg.gain.value = Math.pow(p.ign, 1.6) * 0.6;
    band(ig, 900, 4000).connect(igg); igg.connect(out); ig.start(t);
    bed = { out, ns, ng, nWob, o1, o2, wg, wWob, ig, igg, timer: null };
    wander();
  }

  function close() {
    if (!bed) return;
    const b = bed; bed = null; clearTimeout(b.timer);
    const t = ctx.currentTime;
    b.wg.gain.cancelScheduledValues(t); b.wg.gain.setTargetAtTime(0, t, 0.008);
    b.igg.gain.cancelScheduledValues(t); b.igg.gain.setTargetAtTime(0, t, 0.008);
    b.out.gain.cancelScheduledValues(t); b.out.gain.setValueAtTime(b.out.gain.value, t);
    const end = t + 0.03 + p.tail * 0.22;
    if (p.tail > 0) {
      b.ng.gain.setTargetAtTime(Math.max(b.ng.gain.value, 0.12) * (0.6 + p.tail), t, 0.01);
      b.out.gain.linearRampToValueAtTime(1.3, t + 0.02); b.out.gain.exponentialRampToValueAtTime(0.0005, end);
    } else b.out.gain.setTargetAtTime(0, t, 0.01);
    [b.ns, b.o1, b.o2, b.ig].forEach(node => { try { node.stop(end + 0.05); } catch (_) {} });
    crack(false);
  }

  return { open, close, get active() { return !!bed; } };
}

return { createPaxTalkSound, PRESET };
});
