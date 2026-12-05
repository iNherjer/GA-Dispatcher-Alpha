'use strict';
// Boeen und Turbulenz aus vorhandenen Simulator-Werten (User 04.12.2026).
// MSFS kennt weder AMBIENT WIND GUST noch AMBIENT TURBULENCE. Der Pax soll messen, was
// der Pilot (auch auf der Motion-Plattform) spuert:
// - Turbulenz: schnelle G-Schwankung (Hochpass: G minus gleitender Mittelwert ueber ~1 s,
//   damit gewollte Manoever nicht zaehlen) und Schwankung des Vertikalwinds am Flugzeug
//   (AIRCRAFT WIND Y), jeweils nur bei mehreren Richtungswechseln. Die Stufen folgen der Bewegungsanalyse in tracker-flight-voice-core.js
//   (G-Ausschlag 0,16 = spuerbar/60 %, 0,28 = stark/80 %).
// - Boeen: Windspitze der letzten 15 s, mindestens 5 kt ueber dem Grundwind (untere Haelfte),
//   nur wenn der Grundwind am Anfang und Ende des Fensters gleich ist (kein Sprung).
// Am Boden gibt es keine Turbulenz (Rollen auf Gras ist keine Luftunruhe).

const TURB_WINDOW_MS = 5000;
const TURB_MIN_SPAN_MS = 2000;
const TURB_MIN_SAMPLES = 8;
const HIGH_PASS_TAU_MS = 1000;
const GUST_WINDOW_MS = 15000;
const GUST_MIN_SPAN_MS = 5000;
const GUST_MIN_SPREAD_KTS = 5;
const GUST_MAX_BASE_SHIFT_KTS = 3;  // mehr Unterschied = Grundwind hat sich geaendert

const finite = value => (value === null || value === undefined || value === '' ? null : (Number.isFinite(Number(value)) ? Number(value) : null));

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)));
  return sorted[index];
}
function swing(values) { return values.length ? Math.max(0, percentile(values, 0.9) - percentile(values, 0.1)) : 0; }
// Richtungswechsel um den Mittelwert mit Hysterese (Viertel des Ausschlags): Turbulenz pendelt,
// ein gewolltes Manoever (Hochziehen, Einleiten einer Kurve) laeuft nur einmal hin und zurueck.
function reversals(values, spread) {
  if (values.length < 3 || !(spread > 0)) return 0;
  const mid = values.reduce((sum, value) => sum + value, 0) / values.length, band = spread * 0.25;
  let side = 0, count = 0;
  for (const value of values) {
    const next = value > mid + band ? 1 : (value < mid - band ? -1 : side);
    if (side !== 0 && next !== side) count++;
    side = next;
  }
  return count;
}
const MIN_REVERSALS = 4;
function felt(values, points) {
  const spread = swing(values);
  return reversals(values, spread) >= MIN_REVERSALS ? scale(spread, points) : 0;
}

// Stueckweise linear: [[x, pct], ...] aufsteigend.
function scale(value, points) {
  if (!(value > points[0][0])) return 0;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i];
    if (value <= x1) return y0 + (y1 - y0) * (value - x0) / (x1 - x0);
  }
  return points[points.length - 1][1];
}
const G_SCALE = [[0.04, 0], [0.16, 60], [0.28, 80], [0.45, 100]];
const WIND_Y_SCALE = [[1.5, 0], [6, 60], [10, 80], [16, 100]];

function createTurbulenceGustTracker(options = {}) {
  const turbWindowMs = options.turbWindowMs || TURB_WINDOW_MS;
  const gustWindowMs = options.gustWindowMs || GUST_WINDOW_MS;
  let motion = [], wind = [], gMean = null, lastT = null;

  function reset() { motion = []; wind = []; gMean = null; lastT = null; }

  // sample: { t, gForce, windYKts, windKts, onGround, bankDeg, paused }
  function observe(sample = {}) {
    const t = finite(sample.t);
    if (t === null) return current();
    if (lastT !== null && (t < lastT || t - lastT > 3000)) reset();   // Zeitsprung, Pause, Neuverbindung
    if (sample.paused === true) { reset(); return current(t); }
    const dt = lastT === null ? 0 : t - lastT;
    lastT = t;
    const g = finite(sample.gForce);
    if (g !== null) gMean = gMean === null ? g : gMean + (g - gMean) * (1 - Math.exp(-dt / HIGH_PASS_TAU_MS));
    motion.push({ t, gHp: g === null || gMean === null ? null : g - gMean, wy: finite(sample.windYKts),
      ground: sample.onGround === true, bank: finite(sample.bankDeg) });
    const windKts = finite(sample.windKts);
    if (windKts !== null && windKts >= 0) wind.push({ t, v: windKts });
    motion = motion.filter(entry => t - entry.t <= turbWindowMs);
    wind = wind.filter(entry => t - entry.t <= gustWindowMs);
    return current(t);
  }

  function turbulence(t) {
    if (motion.length < TURB_MIN_SAMPLES || t - motion[0].t < TURB_MIN_SPAN_MS) return null;
    if (motion[motion.length - 1].ground) return 0;
    // Steile Kurven sind Manoever: dann zaehlt nur der Vertikalwind.
    const steep = motion.some(entry => entry.bank !== null && Math.abs(entry.bank) >= 45);
    const gValues = steep ? [] : motion.map(entry => entry.gHp).filter(value => value !== null);
    const wyValues = motion.map(entry => entry.wy).filter(value => value !== null);
    if (!gValues.length && !wyValues.length) return null;
    const pct = Math.max(felt(gValues, G_SCALE), felt(wyValues, WIND_Y_SCALE));
    return Math.round(Math.min(100, Math.max(0, pct)));
  }

  function gust(t) {
    if (wind.length < 3 || t - wind[0].t < GUST_MIN_SPAN_MS) return null;
    const values = wind.map(entry => entry.v);
    const max = Math.max(...values);
    // Eine Boee ist eine Spitze ueber dem Grundwind. Ein Sprung des Grundwinds (Laden,
    // Wetterwechsel, Hoehenschicht) ist keine Boee (Feldtest 05.12.2026: 10 -> 3 kt meldete
    // „Boeen 10“): unterscheidet sich der Grundwind im ersten und letzten Drittel, keine Meldung.
    const span = wind[wind.length - 1].t - wind[0].t;
    const base = rows => {
      const sorted = rows.map(entry => entry.v).sort((a, b) => a - b);
      const lower = sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 2)));
      return lower.reduce((sum, value) => sum + value, 0) / lower.length;
    };
    const head = wind.filter(entry => entry.t - wind[0].t <= span / 3);
    const tail = wind.filter(entry => wind[wind.length - 1].t - entry.t <= span / 3);
    if (Math.abs(base(head) - base(tail)) > GUST_MAX_BASE_SHIFT_KTS) return null;
    return max - base(wind) >= GUST_MIN_SPREAD_KTS ? Math.round(max * 10) / 10 : null;
  }

  function current(t = lastT) {
    if (t === null) return { turbulencePct: null, windGustKts: null };
    return { turbulencePct: turbulence(t), windGustKts: gust(t) };
  }

  return { observe, current, reset };
}

module.exports = { createTurbulenceGustTracker, G_SCALE, WIND_Y_SCALE, GUST_MIN_SPREAD_KTS };
