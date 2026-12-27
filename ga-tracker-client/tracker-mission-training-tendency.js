'use strict';

// Tendenz vor der Grenze (docs/Training Fluglehrer Plan.md §7c, Paket T5): Läuft ein Wert auf seine Toleranz zu, meldet
// der Lehrer es vorher. Hier wird nur gelesen und gerechnet; Messung und Note stehen in mission-training-procedure.js.
// Zwei Glättungen je Wert (schnell und langsam) liefern Verlauf und Änderung je Sekunde. Das hält den Missionsstand
// klein und übersteht einen Neustart.
const core = require('../mission-training-core.js').create({}, {now: () => 0});
const finite = Number.isFinite;
const GRADING = core.grading;
const LIMITS = {
    fastSec: 1.5, slowSec: 5,       // Zeitkonstanten der Glättung
    settleSec: 5,                   // nach einem neuen Abschnitt erst einschwingen lassen
    gapMs: 3000,                    // Lücke in den Messwerten: neu beginnen
    from: 0.4,                      // ab diesem Anteil der Toleranz kann es eine Tendenz sein
    horizonSec: 15,                 // Grenze wird bei gleicher Änderung in dieser Zeit erreicht
    minRate: 1 / 120,               // Anteil der Toleranz je Sekunde, darunter gilt der Wert als ruhig
    holdMs: 2500,                   // so lange muss die Tendenz anhalten
    turbulentFrom: 0.6, turbulentHoldMs: 5000,
    rearm: 0.25,                    // nächste Warnung zum selben Wert erst nach Rückkehr bis hier
    againMs: 60000,                 // und frühestens nach dieser Zeit
    againMaxMs: 480000,             // jede weitere Meldung zum selben Wert verdoppelt die Pause bis hier (langsames Pendeln)
    keepsPace: 0.6,                 // flacht die Bewegung schon ab, fängt der Pilot sie gerade ab
    beforeCueSec: 8                 // kurz vor „Gleich ausleiten“ und vor dem nächsten Abschnitt schweigen
};
const TEXTS = {
    height: {plus: ['Du beginnst zu steigen.', 'Deine Höhe nimmt zu.'], minus: ['Du beginnst zu sinken.', 'Deine Höhe nimmt ab.']},
    heading: {plus: ['Du driftest nach rechts.', 'Dein Kurs wandert nach rechts.'], minus: ['Du driftest nach links.', 'Dein Kurs wandert nach links.']},
    bank: {plus: ['Die Querneigung nimmt zu.', 'Die Kurve wird steiler.'], minus: ['Die Querneigung nimmt ab.', 'Die Kurve wird flacher.']},
    wing: {plus: ['Die linke Fläche geht nach unten.'], minus: ['Die rechte Fläche geht nach unten.']}
};
const TURNS = {turn_180: 180, constant_bank_360: 360};
const signed = (from, to) => ((to - from + 540) % 360) - 180;

/** Werte, die im aktuellen Abschnitt gehalten werden sollen: {key: [Abweichung mit Vorzeichen, Toleranz]}. Gewollte Bewegung fehlt. */
function channels(ex, a, s) {
    if (!ex || !a) return {};
    if (TURNS[ex.type]) {
        if (a.phase !== 'turning') return {};
        const list = {height: [s.altFt - a.startAltFt, ex.maxAltitudeDeltaFt]};
        // Zum Ausleiten darf die Querneigung abnehmen.
        if (a.progressDeg < TURNS[ex.type] - GRADING.rolloutLeadDeg)
            list.bank = [-s.bankDeg * (a.direction || 1) - ex.targetBankDeg, ex.bankToleranceDeg];
        return list;
    }
    if (ex.type === 'altitude_step_hold') {
        const heading = [signed(a.startHeadingDeg, s.hdg), ex.maxHeadingDeltaDeg];
        if (a.phase === 'altitude_change') return {heading};
        if (a.phase !== 'hold_initial' && a.phase !== 'hold_final') return {};
        return {height: [s.altFt - (a.phase === 'hold_final' ? a.targetAltFt : a.startAltFt), ex.maxAltitudeDeltaFt], heading};
    }
    // Ab „Abkippen abwarten“ gehören Sinken und eine kippende Fläche zum Manöver.
    if (a.phase !== 'approach') return {};
    return {height: [s.altFt - a.startAltFt, ex.preBreakAltitudeToleranceFt], heading: [signed(a.startHeadingDeg, s.hdg), ex.maxHeadingDriftDeg],
        bank: [s.bankDeg, ex.maxBankBeforeBreakDeg]};
}

/** Restzeit bis zum Ende der Übung in Sekunden, null = noch nicht absehbar. leadDeg: Grad vor dem Zielkurs, die als Ende gelten. */
function remainingSec(ex, a, now, leadDeg = 0) {
    if (!ex || !a) return null;
    const total = TURNS[ex.type];
    if (total) {
        if (a.phase === 'rollout') return 0;
        const stats = a.turnRateStats, rate = stats?.n ? stats.sum / stats.n : 0;
        return a.phase === 'turning' && rate > 0 ? Math.max(0, (total - leadDeg - a.progressDeg) / rate) : null;
    }
    if (ex.type === 'altitude_step_hold') return a.phase === 'hold_final' ? Math.max(0, ex.holdSec - (now - a.phaseStartedAt) / 1000) : null;
    return a.phase === 'hold_to_break' || a.phase === 'recovery' ? 0 : null;
}

function cueSoon(ex, a, now, withinSec = LIMITS.beforeCueSec) {
    const rest = a.phase === 'hold_initial' ? ex.holdSec - (now - a.phaseStartedAt) / 1000 : remainingSec(ex, a, now, GRADING.rolloutLeadDeg);
    return rest !== null && rest < withinSec;
}

/** Schreibt die Glättung mit einem Messwert fort. m: gespeichertes Gedächtnis der Ansagen. */
function update(m, ex, a, sample, now, turbulencePct = null) {
    if (!a || !ex) { m.trend = null; return; }
    const scope = `${a.startedAt}:${a.phase}`;
    let t = m.trend;
    if (!t || t.scope !== scope || now < t.at || now - t.at > LIMITS.gapMs) {
        const warned = t && t.attempt === a.startedAt ? t.warned : {};
        delete warned.bank;                                 // andere Aufgabe im nächsten Abschnitt
        const last = t && t.attempt === a.startedAt ? t.last : {}, count = t && t.attempt === a.startedAt && t.count || {};
        t = m.trend = {scope, attempt: a.startedAt, at: now, from: now, warned, last, count, values: {}};
    }
    const dt = (now - t.at) / 1000;
    t.at = now;
    const turbulent = finite(turbulencePct) && turbulencePct >= GRADING.turbulencePct;
    const list = channels(ex, a, sample);
    for (const key of Object.keys(t.values)) if (!list[key]) delete t.values[key];
    for (const [key, [deviation, limit]] of Object.entries(list)) {
        const value = deviation / limit;                    // Anteil der Toleranz, 1 = Grenze
        if (!finite(value)) { delete t.values[key]; continue; }
        const v = t.values[key] ||= {fast: value, slow: value, since: null, side: ''};
        v.fast += (value - v.fast) * (1 - Math.exp(-dt / LIMITS.fastSec));
        v.slow += (value - v.slow) * (1 - Math.exp(-dt / LIMITS.slowSec));
        v.now = value;
        v.rate = (v.fast - v.slow) / (LIMITS.slowSec - LIMITS.fastSec);
        const side = value >= 0 ? 'plus' : 'minus', sign = value >= 0 ? 1 : -1;
        const size = v.fast * sign, rate = v.rate * sign;
        const rising = size >= (turbulent ? LIMITS.turbulentFrom : LIMITS.from) && value * sign < 1 && rate >= LIMITS.minRate
            && (1 - v.fast * sign) / rate - LIMITS.fastSec <= LIMITS.horizonSec;
        if (!rising) v.since = null;
        else if (v.since === null || v.side !== side) v.since = now;
        v.side = side;
        v.ready = v.since !== null && now - v.since >= (turbulent ? LIMITS.turbulentHoldMs : LIMITS.holdMs)
            && (value - v.fast) * sign / LIMITS.fastSec >= rate * LIMITS.keepsPace;
        const warned = t.warned[key];
        if (warned && (warned.side !== side || Math.abs(value) <= LIMITS.rearm)) delete t.warned[key];
    }
}

const againMs = (t, key) => Math.min(LIMITS.againMaxMs, LIMITS.againMs * 2 ** Math.max(0, (t.count?.[key] || 1) - 1));

/** Fällige Warnung {key, side, text} oder null. Der Aufrufer entscheidet über Sprechpausen und meldet mit warned() zurück. */
function due(m, ex, a, now) {
    const t = m.trend;
    if (!t || !a || now - t.from < LIMITS.settleSec * 1000 || cueSoon(ex, a, now)) return null;
    // Was am schnellsten an seiner Grenze ist, kommt zuerst.
    const open = Object.entries(t.values).filter(([key, v]) => v.ready && !t.warned[key] && !(now - t.last[key] < againMs(t, key)))
        .sort(([, x], [, y]) => (1 - Math.abs(x.now)) / Math.abs(x.rate) - (1 - Math.abs(y.now)) / Math.abs(y.rate));
    if (!open.length) return null;
    const [key, v] = open[0], texts = TEXTS[key === 'bank' && !TURNS[ex.type] ? 'wing' : key][v.side];
    return {key, side: v.side, text: texts[(m.warnings || 0) % texts.length]};
}
/** Zu diesem Wert ist gerade etwas gesagt worden, als Warnung oder als Korrektur. */
function remember(m, key, now) {
    const v = m.trend?.values[key];
    if (!v) return;
    m.trend.warned[key] = {side: v.side, at: now};
    m.trend.last[key] = now;
    m.trend.count ||= {};
    m.trend.count[key] = (m.trend.count[key] || 0) + 1;
}
const warnedAt = (m, key) => m.trend?.warned[key]?.at ?? null;
/** Entfernt sich der Wert weiter vom Soll? */
function worsening(m, key) {
    const v = m.trend?.values[key];
    return !!v && v.rate * Math.sign(v.now) >= LIMITS.minRate && Math.abs(v.now) >= Math.abs(v.fast);
}
/** Kehrt der Wert zum Soll zurück? Ohne Verlauf gilt er als unklar und damit als ja: dann bleibt es bei der langen Pause. */
function improving(m, key) {
    const v = m.trend?.values[key];
    return !v || Math.abs(v.now) < Math.abs(v.fast);
}
/** Stimmt eine eben beschlossene Warnung noch? Nein, sobald der Wert umkehrt; ein einzelner Wackler zählt nicht. */
function holds(m, key, side) {
    const v = m.trend?.values[key];
    return !!v && v.side === side && !(v.rate * Math.sign(v.now) < LIMITS.minRate && Math.abs(v.now) < Math.abs(v.fast));
}

module.exports = {LIMITS, TEXTS, cueSoon, holds, update, due, remember, warnedAt, improving, worsening, remainingSec};
