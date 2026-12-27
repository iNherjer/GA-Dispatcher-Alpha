'use strict';
// Uebelkeit des Pax als eigener, abklingender Wert (User 09.12.2026, docs/Pax Persona Roadmap.md).
// Getrennt von der Flugbewertung (mission-comfort-core: 100 minus Strafpunkte, erholt sich nie und bleibt
// fuer Debrief/Logbuch so). Hier steigt die Belastung mit denselben Ereignissen (harte Manoever,
// Wetterereignisse) plus andauernder Turbulenz und klingt danach ab: eine mittlere Belastung ist nach
// etwa 15 Minuten fast weg. Wie stark sie steigt, haengt an den Toleranzen, die der Pax aus der Mission
// mitbringt. Die Stufe faerbt nur den Ton der Stimme; beim Stufenwechsel darf der Text es einmal andeuten.

const DECAY_TAU_MS = 5 * 60 * 1000; // 3 tau ~ 15 min: 95 % abgeklungen
const TURB_START_PCT = 30;
const TURB_RATE_PER_MIN = 0.15; // je Prozentpunkt ueber 30: Turbulenz 55 % ~ 3,8 pro Minute
// Turbulenz zaehlt nur zwischen zwei Messungen; nach Pause, Menue oder Teleport (keine Messung) nicht die
// ganze Luecke auf einmal (Durchsicht 09.12.2026: sonst sofort „elend“ nach dem Fortsetzen).
const TURB_MAX_STEP_MS = 10 * 1000;
const STAGES = Object.freeze([
  Object.freeze({ id: 'elend', at: 80 }),
  Object.freeze({ id: 'deutlich', at: 50 }),
  Object.freeze({ id: 'leicht', at: 30 })
]);
const STAGE_ORDER = Object.freeze(['', 'leicht', 'deutlich', 'elend']);
const HYSTERESIS = 8; // Stufe faellt erst 8 Punkte unter ihrer Schwelle (kein Flattern)
const FALLING_AFTER_MS = 2 * 60 * 1000;
// Dauernde Turbulenz hebt den Wert je Messung nur um Bruchteile. Ob er steigt, zeigt erst der Vergleich ueber 10 s;
// sonst hiesse es „wird langsam besser“, waehrend es schlimmer wird (22.12.2026). Betrifft nur den Zustandstext.
const TREND_MS = 10 * 1000;
const NOD_MAX_AGE_MS = 10 * 60 * 1000;
// Ein Manoever zeigt sich in Schraeglage, g-Kraft und Sinkrate zugleich. Dem Magen zaehlt davon nur der staerkste Wert,
// nicht die Summe (User 27.12.2026: ein einziges steiles Manoever brachte bis zu 57 Punkte). Beginnt derselbe Messwert
// neu, ist es ein weiteres Manoever. Nach 10 s ohne auffaelligen Wert ist der Vorgang zu Ende.
const BOUT_QUIET_MS = 10 * 1000;
const PILOT_KEYS = Object.freeze({ g: 'gEvents', bank: 'bankEvents', descent: 'descentEvents' });
// Ein Fluglehrer sitzt taeglich in Steilkurven: uebel wird ihm nur, wenn es lange wild zugeht.
const INSTRUCTOR_PROFILES = new Set(['instructor_calm_precise_v1']);
const INSTRUCTOR_FACTOR = 0.4;
const TOLERANCE_FACTOR = Object.freeze({ niedrig: 1.35, mittel: 1, hoch: 0.75 });

function finite(value) {
  const number = Number(value);
  return value != null && value !== '' && Number.isFinite(number) ? number : null;
}

function sensitivity(tolerance = {}) {
  if (INSTRUCTOR_PROFILES.has(String(tolerance.roleProfile || '').trim().toLowerCase())) return INSTRUCTOR_FACTOR;
  const factors = [tolerance.g, tolerance.bank].map(value => TOLERANCE_FACTOR[String(value || '').trim().toLowerCase()] || 1);
  return Math.round((factors.reduce((sum, value) => sum + value, 0) / factors.length) * 100) / 100;
}

// Dieselben Gewichte wie die Flugbewertung, ohne Ladungsrisiko (Ladung macht niemandem uebel).
function motionPenalty(summary) {
  if (!summary || typeof summary !== 'object') return null;
  return (Number(summary.pilotEvents) || 0) * 9 + (Number(summary.pilotSevere) || 0) * 10
    + (Number(summary.weatherEvents) || 0) * 3 + (Number(summary.weatherSevere) || 0) * 5;
}

function weatherPenalty(summary) {
  return (Number(summary.weatherEvents) || 0) * 3 + (Number(summary.weatherSevere) || 0) * 5;
}

const amounts = source => Object.fromEntries(Object.keys(PILOT_KEYS).map(key => [key, Math.max(0, finite(source?.[key]) || 0)]));
function normalizeBout(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return { seen: amounts(raw.seen), severe: Object.fromEntries(Object.keys(PILOT_KEYS).map(key => [key, raw.severe?.[key] === true])),
    points: amounts(raw.points), paid: Math.max(0, finite(raw.paid) || 0), charged: Math.max(0, finite(raw.charged) || 0),
    activeAt: Math.max(0, finite(raw.activeAt) || 0), weather: Math.max(0, finite(raw.weather) || 0) };
}

// Neue Belastung seit der letzten Messung. exercise: 'expected' = angesagte Uebung im ueblichen Rahmen, zaehlt nicht;
// 'exceeded' = in der Uebung deutlich darueber, zaehlt wie ein schweres Manoever; '' = keine Uebung.
function boutStep(previous, summary, now, exercise = '') {
  const count = key => Math.max(0, Number(summary[PILOT_KEYS[key]]) || 0);
  const isSevere = key => summary.flags?.[key] === true && summary.severeCounted?.[key] === true;
  const weather = weatherPenalty(summary);
  const keys = Object.keys(PILOT_KEYS);
  const fresh = { points: amounts(null), paid: 0, charged: 0, activeAt: 0 };
  let bout = normalizeBout(previous);
  if (!bout) return { rise: 0, bout: { ...fresh, weather, seen: Object.fromEntries(keys.map(key => [key, count(key)])),
    severe: Object.fromEntries(keys.map(key => [key, isSevere(key)])) } };
  const weatherRise = Math.max(0, weather - bout.weather);
  const active = keys.some(key => summary.flags?.[key] === true || count(key) > bout.seen[key]);
  if (active && now - bout.activeAt > BOUT_QUIET_MS) bout = { ...bout, ...fresh, points: amounts(null) };
  for (const key of keys) {
    const starts = Math.max(0, count(key) - bout.seen[key]);
    const severe = isSevere(key);
    bout.points[key] += starts * 9 + (severe && (starts > 0 || !bout.severe[key]) ? 10 : 0);
    bout.seen[key] = count(key);
    bout.severe[key] = severe;
  }
  bout.weather = weather;
  if (active) bout.activeAt = now;
  const total = Math.max(...keys.map(key => bout.points[key]));
  let rise = 0;
  if (exercise === 'exceeded' && active) rise = Math.max(0, Math.max(total, 19) - bout.charged);
  else if (exercise !== 'expected') rise = Math.max(0, total - bout.paid);
  bout.paid = Math.max(bout.paid, total);
  bout.charged += rise;
  return { rise: rise + weatherRise, bout };
}

/**
 * Laufender Uebungsversuch: exercise aus dem Rezept, null = keiner. Schraeglage bis 15 Grad ueber dem Ziel (mindestens 45)
 * und g-Kraft bis zur Grenze der Uebung sind verlangt. Sinken zaehlt nicht, das gehoert zum Stall.
 */
function exerciseLoad(exercise, sample = {}) {
  if (!exercise) return '';
  const bank = Math.abs(finite(sample.bankDeg) || 0), g = finite(sample.gForce) ?? 1;
  return bank <= Math.max(30, finite(exercise.targetBankDeg) || 0) + 15 && g <= (finite(exercise.maxG) || 2.2) ? 'expected' : 'exceeded';
}

function stageFor(value, previousStage = '') {
  const previousIndex = STAGE_ORDER.indexOf(previousStage);
  for (const stage of STAGES) {
    const index = STAGE_ORDER.indexOf(stage.id);
    const threshold = index <= previousIndex ? stage.at - HYSTERESIS : stage.at;
    if (value >= threshold) return stage.id;
  }
  return '';
}

function normalizeState(raw) {
  const source = raw && typeof raw === 'object' ? raw : null;
  if (!source) return null;
  const nod = source.nod && typeof source.nod === 'object' && ['up', 'down'].includes(source.nod.direction)
    ? { direction: source.nod.direction, stage: STAGE_ORDER.includes(source.nod.stage) ? source.nod.stage : '',
      at: Math.max(0, finite(source.nod.at) || 0), used: source.nod.used === true }
    : null;
  return {
    value: Math.max(0, Math.min(100, finite(source.value) || 0)),
    at: Math.max(0, finite(source.at) || 0),
    lastPenalty: Math.max(0, finite(source.lastPenalty) || 0),
    lastRiseAt: Math.max(0, finite(source.lastRiseAt) || 0),
    markAt: Math.max(0, finite(source.markAt) || 0),
    markValue: Math.max(0, finite(source.markValue) || 0),
    stage: STAGE_ORDER.includes(source.stage) ? source.stage : '',
    peakStage: STAGE_ORDER.includes(source.peakStage) ? source.peakStage : '',
    episode: Math.max(0, Math.round(finite(source.episode) || 0)),
    ...(source.bout ? { bout: normalizeBout(source.bout) } : {}),
    nod
  };
}

/**
 * facts: { now, summary (comfort summary), turbulencePct, onGround, tolerance: { g, bank }, motionProtectionEnabled }
 * exercise (optional): Ergebnis von exerciseLoad bei laufender Trainingsuebung.
 * sensitivity (optional): fertiger Faktor statt tolerance, vom Freiflug-Passagier (Regler „Empfindlicher Magen“).
 * Liefert den neuen Zustand; ohne Bewertung (Debug-Slew) bleibt es bei null.
 */
function observe(previous, facts = {}) {
  if (facts.motionProtectionEnabled === true || facts.summary?.debugMotionProtection) return null;
  const penalty = motionPenalty(facts.summary);
  const now = Math.max(0, finite(facts.now) || 0);
  if (penalty == null || !now) return normalizeState(previous);
  const prior = normalizeState(previous);
  // Erster Blick (auch nach Update mitten im Flug): bisherige Ereignisse zaehlen nicht nachtraeglich.
  const state = prior || { value: 0, at: now, lastPenalty: penalty, lastRiseAt: 0, markAt: 0, markValue: 0, stage: '', peakStage: '', episode: 0, nod: null };
  const dt = Math.max(0, Math.min(now - state.at, 30 * 60 * 1000));
  const own = finite(facts.sensitivity);
  const factor = own != null && own >= 0 ? own : sensitivity(facts.tolerance);
  let value = state.value * Math.exp(-dt / DECAY_TAU_MS);
  // Am Boden steigt nichts (Feldtest 10.12.2026: 83 Wetter-Ereignisse aus Wind am stehenden Flugzeug machten den
  // Pax vor dem Start flau); die Ereignisse zaehlen nur in der Luft.
  // Zusammenfassungen ohne Einzelzaehler (aeltere Daten): Summe wie frueher.
  const step = Number.isFinite(facts.summary.bankEvents) ? boutStep(state.bout, facts.summary, now, facts.exercise) : null;
  let rise = facts.onGround === true ? 0 : (step ? step.rise : Math.max(0, penalty - state.lastPenalty)) * factor;
  const turb = finite(facts.turbulencePct);
  if (facts.onGround === false && turb != null && turb > TURB_START_PCT) rise += (turb - TURB_START_PCT) * TURB_RATE_PER_MIN * factor * (Math.min(dt, TURB_MAX_STEP_MS) / 60000);
  value = Math.min(100, value + rise);
  // Ungerundet: bei ~2 Messungen pro Sekunde wuerde Runden das Abklingen bei ~30 anhalten (Durchsicht 09.12.2026).
  const next = { ...state, value, at: now, lastPenalty: penalty, ...(step ? { bout: step.bout } : {}) };
  if (rise >= 0.5) next.lastRiseAt = now;
  if (!state.markAt || now - state.markAt >= TREND_MS || now < state.markAt) {
    if (state.markAt && now >= state.markAt && value > 0 && value >= state.markValue) next.lastRiseAt = now;
    next.markAt = now;
    next.markValue = value;
  }
  const stage = stageFor(next.value, state.stage);
  if (stage !== state.stage) {
    const up = STAGE_ORDER.indexOf(stage) > STAGE_ORDER.indexOf(state.stage);
    // Erholung nur einmal andeuten (Probe 09.12.2026: „leicht“ und „wieder gut“ kurz hintereinander war zu viel).
    if (up || state.nod?.direction !== 'down') next.nod = { direction: up ? 'up' : 'down', stage, at: now, used: false };
    if (STAGE_ORDER.indexOf(stage) > STAGE_ORDER.indexOf(state.peakStage)) next.peakStage = stage;
    // Ganz erholt nach deutlicher Uebelkeit: die Uebelkeits-Ansagen duerfen bei neuen Manoevern wieder kommen.
    if (!stage && STAGE_ORDER.indexOf(state.peakStage) >= STAGE_ORDER.indexOf('deutlich')) { next.episode = state.episode + 1; next.peakStage = ''; }
    next.stage = stage;
  }
  return next;
}

function trend(state, now) {
  if (!state || state.value < 5) return 'steady';
  return now - state.lastRiseAt >= FALLING_AFTER_MS ? 'falling' : 'rising';
}

// Stufe fuer die Stimme; '' = normal.
function voiceStage(state) {
  return state && STAGE_ORDER.includes(state.stage) ? state.stage : '';
}

// Fuer die Wenn-gefragt-Zeile im Intercom: Zustand jetzt mit Richtung, in Worten.
function feelingText(state, now) {
  if (!state) return '';
  const falling = trend(state, now) === 'falling';
  if (state.stage === 'elend') return falling ? 'dir ist richtig uebel, es wird aber langsam etwas besser' : 'dir ist richtig uebel';
  if (state.stage === 'deutlich') return falling ? 'dir ist deutlich flau im Magen, es wird langsam besser' : 'dir ist deutlich flau im Magen';
  if (state.stage === 'leicht') return falling ? 'dir ist noch etwas flau, es wird langsam besser' : 'dir ist etwas flau im Magen';
  return state.value >= 10 || state.episode > 0 ? 'dir geht es wieder gut' : '';
}

// Einmalige Andeutung nach einem Stufenwechsel (Probe 09.12.2026: getaktet im Code statt dauerhafter Zeile).
function pendingNod(state, now) {
  const nod = state?.nod;
  if (!nod || nod.used || now - nod.at > NOD_MAX_AGE_MS) return null;
  if (nod.direction === 'up' && !nod.stage) return null;
  return nod;
}

function nodLine(nod) {
  if (!nod) return '';
  if (nod.direction === 'down') return nod.stage
    ? 'Dir geht es langsam wieder besser: in dieser Antwort darf ein kurzer Nebensatz das andeuten.'
    : 'Dir geht es wieder gut: in dieser Antwort darf ein kurzer Nebensatz das andeuten.';
  return nod.stage === 'elend'
    ? 'Dir ist gerade richtig uebel geworden: in dieser Antwort darf ein kurzer Nebensatz das andeuten.'
    : 'Dir ist gerade etwas flau geworden: in dieser Antwort darf ein kurzer Nebensatz das andeuten.';
}

function markNodUsed(state) {
  return state?.nod ? { ...state, nod: { ...state.nod, used: true } } : state;
}

// Ton-Regie je Stufe (Hoerprobe 09.12.2026); „tapfer“: die Worte duerfen froh oder sachlich sein.
const STAGE_STYLE = Object.freeze({
  leicht: 'Klinge hörbar leicht angeschlagen: eine Spur ruhiger und langsamer als sonst, an einer Stelle ein kleines, tiefes Durchatmen. Die Worte dürfen fröhlich oder sachlich sein; man hört trotzdem, dass du dich ein wenig zusammenreißt. Nicht übertrieben spielen.',
  deutlich: 'Klinge deutlich angeschlagen: leiser und langsamer, die Stimme etwas gepresst und müde, zwischen den Sätzen ein hörbares schweres Ausatmen oder Schlucken. Die Worte dürfen fröhlich oder sachlich sein; man hört trotzdem, dass es dir nicht gut geht und du dich zusammenreißt. Nicht übertrieben spielen.',
  elend: 'Klinge elend und schwach: leise, gepresst und kurzatmig, mit kurzen Pausen und schwerem Atmen oder Schlucken zwischen den Worten. Man hört deutlich, dass dir übel ist, auch wenn die Worte etwas anderes sagen. Nicht ins Lächerliche ziehen.'
});
const STAGE_STYLE_EN = Object.freeze({
  leicht: 'Sound slightly unwell: a touch calmer and slower than usual, with one small deep breath somewhere. The words may be cheerful or matter-of-fact; you can still hear that you are pulling yourself together a little. Do not overact.',
  deutlich: 'Sound clearly unwell: quieter and slower, the voice a little strained and tired, with an audible heavy exhale or swallow between sentences. The words may be cheerful or matter-of-fact; you can still hear that you do not feel well and are pulling yourself together. Do not overact.',
  elend: 'Sound miserable and weak: quiet, strained and short of breath, with short pauses and heavy breathing or swallowing between the words. It is clearly audible that you feel sick, even if the words say otherwise. Do not make it ridiculous.'
});
const END_DE = 'Wortlaut beibehalten; diese Regieanweisung nicht mitsprechen.';
const END_EN = 'Keep the wording exactly; do not speak this direction.';

// baseStyle: der Sprechstil der Rolle (mission-boarding-voice-core conversationalTtsStyle), kann leer sein.
function ttsStyle(stage, language = 'de', baseStyle = '') {
  const english = language === 'en';
  const text = (english ? STAGE_STYLE_EN : STAGE_STYLE)[stage];
  if (!text) return '';
  const end = english ? END_EN : END_DE;
  const base = String(baseStyle || '').replace(END_DE, '').replace(END_EN, '').trim();
  const lead = base || (english ? 'Speak in English, naturally as in a conversation in the cockpit.' : 'Sprich auf Deutsch natürlich wie im Gespräch im Cockpit.');
  return `${lead} ${text} ${end}`;
}

module.exports = {
  DECAY_TAU_MS, STAGES, STAGE_ORDER, HYSTERESIS, NOD_MAX_AGE_MS,
  sensitivity, exerciseLoad, motionPenalty, stageFor, normalizeState, observe, trend, voiceStage, feelingText,
  pendingNod, nodLine, markNodUsed, ttsStyle, STAGE_STYLE, STAGE_STYLE_EN
};
