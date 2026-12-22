'use strict';
// Reiner Erkenner für Angst-Anlässe des Freiflug-Passagiers: Telemetrie hinein, Anlass heraus.
// Kein Text, keine Pausen oder Budgets, kein Log, keine Uhr (Zeit kommt nur als t in ms). Je Takt nur Zahlen.

const {finite} = require('./tracker-companion-tool-base');

const CAUSES = Object.freeze(['landing', 'turbulence', 'bank', 'sink', 'cloud', 'visibility']);
const EPISODES = CAUSES.slice(1);

// Beleg, bis ein Anlass zählt (Wolke: je Regler, siehe thresholds), und Ruhe, bis die Episode vorbei ist.
const NEED_MS = {turbulence: 10 * 1000, bank: 3 * 1000, sink: 5 * 1000, visibility: 20 * 1000};
const QUIET_MS = {turbulence: 180 * 1000, bank: 60 * 1000, sink: 60 * 1000, cloud: 180 * 1000, visibility: 180 * 1000};
// Hysterese: ruhig ist erst, was klar unter der Schwelle liegt.
const CALM_SHARE = 0.8, SINK_CALM_SHARE = 0.7;
const GAP_MS = 5 * 1000, GRACE_MS = 20 * 1000, VS_SMOOTH_MS = 2 * 1000;
// Sicht zählt relativ zum Bezug vorher.
const VIS_SMOOTH_MS = 10 * 1000, VIS_REF_MS = 5 * 60 * 1000, VIS_REF_MIN_MS = 120 * 1000;
const VIS_DROP_SHARE = 0.5, VIS_BACK_SHARE = 0.7, VIS_BACK_FACTOR = 1.5;
// Landung
const FLIGHT_MS = 60 * 1000, BEFORE_TOUCH_MS = 10 * 1000, GO_AROUND_MS = 20 * 1000;
const ROLLOUT_KTS = 20, ROLLOUT_MS = 3 * 1000, MAX_TOUCHDOWN_FPM = 6000;

const thresholds = a => ({turbulencePct: 90 - 5 * a, bankDeg: 60 - 2.5 * a, sinkFpm: 2600 - 160 * a,
    landingFpm: 650 - 40 * a, cloudMs: (60 - 5 * a) * 1000, visKm: 2 + 0.6 * a});

const clamp = (value, max) => Math.min(max, Math.max(0, value));
const smooth = (prior, raw, dt, tau) => (prior === null ? raw : prior + (raw - prior) * (1 - Math.exp(-dt / tau)));

function createFearTriggers() {
    let level = 0, limit = thresholds(0);
    let lastAt, graceUntil, vs, vis, ref, refSeen, cloudKnown, episodes, land;

    // air: Flugzeit; clock: Zeit ohne Pausen; base: Aufsetzwert vor dem Anflug; recent: Änderungen, die noch zum
    // Aufsetzen gehören können; known: letzter lesbarer Wert.
    const freshLanding = () => ({air: 0, clock: 0, base: null, known: null, recent: [], touched: false, peak: 0, up: 0, slow: 0});
    const episode = () => ({proof: 0, calm: 0, active: false});

    function clear() {
        lastAt = null; graceUntil = null; vs = null; vis = null; ref = null; refSeen = 0; cloudKnown = false;
        episodes = Object.fromEntries(EPISODES.map(cause => [cause, episode()]));
        land = freshLanding();
    }

    // signal: 'over', 'calm', 'between' oder null (Messwert fehlt: Speicher frieren ein).
    // Undichte Speicher: ein einzelner Ausschlag oder Aussetzer kippt nichts.
    function step(cause, signal, dt, t, found) {
        if (signal === null) return;
        const own = episodes[cause];
        if (own.active) {
            own.calm = clamp(own.calm + (signal === 'calm' ? dt : signal === 'over' ? -dt : 0), QUIET_MS[cause]);
            if (own.calm < QUIET_MS[cause]) return;
            episodes[cause] = episode();
            if (cause === 'visibility') { ref = null; refSeen = 0; }
            return;
        }
        const need = cause === 'cloud' ? limit.cloudMs : NEED_MS[cause];
        own.proof = clamp(own.proof + (signal === 'over' ? dt : -dt), need);
        if (signal !== 'over' || own.proof < need) return;
        episodes[cause] = {proof: 0, calm: 0, active: true};
        found.push({cause, at: t});
    }

    const grade = (value, max, calmShare) => (value === null ? null : value > max ? 'over' : value < max * calmShare ? 'calm' : 'between');

    function sight(input, dt, t, found) {
        const raw = finite(input.visKm);
        // In der Wolke ist die Wolke der Anlass, nicht die Sicht.
        if (raw === null || input.inCloud === true) return;
        vis = smooth(vis, raw, dt, VIS_SMOOTH_MS);
        const own = episodes.visibility;
        const over = refSeen >= VIS_REF_MIN_MS && vis <= limit.visKm && vis <= ref * VIS_DROP_SHARE;
        const back = own.active && (vis > ref * VIS_BACK_SHARE || vis > limit.visKm * VIS_BACK_FACTOR);
        step('visibility', over ? 'over' : back ? 'calm' : 'between', dt, t, found);
        // Während Beleg oder Episode wandert der Bezug nicht mit.
        const held = over || episodes.visibility.active || episodes.visibility.proof > 0;
        if (held || dt <= 0) return;
        refSeen += dt;
        // Am Anfang einfacher Mittelwert, damit der erste Wert nicht minutenlang überwiegt.
        ref = ref === null ? vis : ref + (vis - ref) * Math.max(dt / refSeen, 1 - Math.exp(-dt / VIS_REF_MS));
    }

    function airborne(input, dt, t, found) {
        const raw = finite(input.vsFpm);
        vs = raw === null ? null : smooth(vs, raw, dt, VS_SMOOTH_MS);
        const bank = finite(input.bankDeg);
        step('turbulence', grade(finite(input.turbulencePct), limit.turbulencePct, CALM_SHARE), dt, t, found);
        step('bank', grade(bank === null ? null : Math.abs(bank), limit.bankDeg, CALM_SHARE), dt, t, found);
        step('sink', grade(vs === null ? null : -vs, limit.sinkFpm, SINK_CALM_SHARE), dt, t, found);
        const cloud = typeof input.inCloud === 'boolean' ? input.inCloud : null;
        // Nur ein Einflug zählt: wer schon drin ist, hat die Episode ohne Meldung.
        if (cloud !== null && !cloudKnown) {
            cloudKnown = true;
            if (cloud) episodes.cloud = {proof: 0, calm: 0, active: true};
        }
        step('cloud', cloud === null ? null : cloud ? 'over' : 'calm', dt, t, found);
        sight(input, dt, t, found);
    }

    function grounded(dt, t, found) {
        vs = null; vis = null; ref = null; refSeen = 0; cloudKnown = false;
        for (const cause of EPISODES) {
            episodes[cause].proof = 0;
            if (episodes[cause].active) step(cause, 'calm', dt, t, found);
        }
    }

    // PLANE TOUCHDOWN NORMAL VELOCITY hält den Wert des letzten Kontakts: Nur eine Änderung ist eine neue Rate.
    function landing(input, dt, t, found) {
        const value = finite(input.touchdownFpm);
        if (value !== null && Math.abs(value) <= MAX_TOUCHDOWN_FPM) land.known = value;
        const changed = land.known !== null && land.base !== null && land.known !== land.base;
        land.clock += dt;
        if (input.onGround === false) {
            land.air += dt;
            land.slow = 0;
            if (land.touched) {
                land.up += dt;
                if (changed) land.peak = Math.max(land.peak, Math.abs(land.known));
                // Durchgestartet: was vorher aufsetzte, zählt nicht mehr.
                if (land.up >= GO_AROUND_MS) Object.assign(land, {touched: false, peak: 0, up: 0, recent: [], base: land.known});
                return;
            }
            if (land.base === null) land.base = land.known;
            else if (changed && land.known !== land.recent.at(-1)?.value) land.recent.push({at: land.clock, value: land.known});
            // Ohne Bodenkontakt danach war die Änderung kein Aufsetzen: sie wird zum neuen Bezug.
            while (land.recent.length && land.clock - land.recent[0].at > BEFORE_TOUCH_MS) land.base = land.recent.shift().value;
        } else if (input.onGround === true) {
            if (land.air < FLIGHT_MS) { land = freshLanding(); return; }
            if (!land.touched) {
                land.touched = true;
                land.peak = Math.max(0, ...land.recent.map(entry => Math.abs(entry.value)));
                land.recent = [];
            }
            land.up = 0;
            if (changed) land.peak = Math.max(land.peak, Math.abs(land.known));
            const gs = finite(input.gsKts);
            land.slow = gs !== null && gs <= ROLLOUT_KTS ? land.slow + dt : 0;
            if (land.slow < ROLLOUT_MS) return;
            if (land.peak >= limit.landingFpm) found.push({cause: 'landing', at: t});
            land = freshLanding();
        }
    }

    function update(input, t) {
        const found = [];
        if (!level) return found;
        const gap = lastAt === null || t - lastAt > GAP_MS || t < lastAt;
        const dt = gap ? 0 : t - lastAt;
        lastAt = t;
        const paused = input.simPaused !== false, slew = input.slewActive === true;
        // Anderer Ort oder andere Zeit: Aufsetzwert und Sicht von vorher taugen nicht mehr als Bezug.
        if (gap || slew) { land = freshLanding(); ref = null; refSeen = 0; }
        if (gap || paused || slew) {
            graceUntil = t + GRACE_MS;
            vs = null; vis = null; cloudKnown = false;
            for (const cause of EPISODES) episodes[cause].proof = 0;
        }
        if (paused || slew) return found;
        landing(input, dt, t, found);
        if (t < graceUntil) return found;
        if (input.onGround !== false) grounded(dt, t, found);
        else airborne(input, dt, t, found);
        return found;
    }

    function setLevel(n) {
        level = Number.isInteger(n) && n >= 0 && n <= 10 ? n : 0;
        limit = thresholds(level);
        if (!level) clear();
    }

    clear();
    return Object.freeze({setLevel, update, active: cause => episodes[cause]?.active === true, reset: clear});
}

module.exports = {createFearTriggers, thresholds, CAUSES};
