'use strict';
// Empfindlicher Magen des Freiflug-Passagiers (Werkzeugkasten, Umbauplan §23.13, Paket I2). Kein Werkzeug.
// Wert, Stufen, Abklingen und Stimmklang kommen aus tracker-pax-nausea-core, die Manöverereignisse aus
// mission-comfort-core, beides wie bei den Missions-Passagieren. Hier liegen nur Regler, Umgang mit rauschender
// Telemetrie und der Anlass, sich von selbst zu melden: einmal je Verschlechterung ab „deutlich“, einmal bei Erholung.
// Mainloop: je Takt nur Zahlen. Ins Log kommen Stufe, Wert und Grund, keine Worte.

const comfort = require('../mission-comfort-core');
const nausea = require('./tracker-pax-nausea-core');
const {stomachDefault, stomachValue} = require('../pax-companion-profile-core');
const {limits} = require('./tracker-companion-initiative');
const {AFTER_TALK_MS} = require('./tracker-companion-reactions');
const {finite} = require('./tracker-companion-tool-base');

// Die Flugbewertung zählt jede Überschreitung neu. Rauscht ein Wert um seine Grenze, bleibt es dasselbe Ereignis,
// bis er so lange darunter war.
const PILOT_HOLD_MS = 5 * 1000, WEATHER_HOLD_MS = 60 * 1000;
const HOLD_MS = {g: PILOT_HOLD_MS, bank: PILOT_HOLD_MS, descent: PILOT_HOLD_MS,
    wind: WEATHER_HOLD_MS, gust: WEATHER_HOLD_MS, turb: WEATHER_HOLD_MS, precip: WEATHER_HOLD_MS};
// Nach Pause, Slew oder Datenlücke setzt sich das Flugzeug erst; wie die Schonfrist der Missionen.
const GRACE_MS = 20 * 1000;
const VS_SMOOTH_MS = 2 * 1000;
// Eine Erholung, die so lange nicht zu sagen war, ist keine Neuigkeit mehr.
const BETTER_MAX_AGE_MS = 20 * 60 * 1000;
const NOTABLE = nausea.STAGE_ORDER.indexOf('deutlich');
const LOG_GAP_MS = 30 * 1000;

// Regler 0–10 als Faktor auf die Belastung: 0 nie, 5 wie mittlere Missions-Toleranz (1), 10 doppelt so schnell.
const factorFor = value => value / 5;
const rankOf = state => nausea.STAGE_ORDER.indexOf(nausea.voiceStage(state));

function createStomach({sample, reactions, now = Date.now, log = () => {}} = {}) {
    let value = stomachDefault;
    let state = null, score = null, vs = null, lastAt = null, graceUntil = null, active = {};
    // told: höchste Stufe, die sie gesagt hat. owed: Erholung davon steht noch aus. felt: ihr war in letzter Zeit flau.
    let told = 0, owed = false, felt = false, wellSince = null, logged = '', loggedAt = -Infinity;

    function clear() {
        state = null; score = null; vs = null; lastAt = null; graceUntil = null; active = {};
        told = 0; owed = false; felt = false; wellSince = null; logged = '';
    }

    function evaluate(input, t, dt) {
        const raw = finite(input.vsFpm);
        vs = raw === null ? null : vs === null ? raw : vs + (raw - vs) * (1 - Math.exp(-dt / VS_SMOOTH_MS));
        if (score) for (const key of Object.keys(active)) if (t - active[key] < HOLD_MS[key]) score.flags[key] = true;
        const result = comfort.evaluate(score, {gForce: finite(input.gForce), bankDeg: finite(input.bankDeg), vsFpm: vs,
            windKts: finite(input.windKts), windGustKts: finite(input.windGustKts), turbulencePct: finite(input.turbulencePct)}, {}, t);
        score = result.state;
        for (const [key, on] of Object.entries(score.flags)) if (on) active[key] = t;
        return result.summary;
    }

    // Je Takt, auch wenn gerade nichts gesprochen werden darf.
    function update(input, t) {
        if (!value) return;
        const gap = lastAt === null || t - lastAt > limits.sampleGapMs || t < lastAt;
        const dt = gap ? 0 : t - lastAt;
        lastAt = t;
        if (gap || input.simPaused !== false || input.slewActive === true) { graceUntil = t + GRACE_MS; vs = null; }
        if (input.simPaused !== false || input.slewActive === true) return;
        const settled = t >= graceUntil;
        const summary = settled ? evaluate(input, t, dt) : comfort.evaluate(score, null, {}, t).summary;
        const before = nausea.voiceStage(state);
        state = nausea.observe(state, {now: t, summary, onGround: input.onGround, sensitivity: factorFor(value),
            turbulencePct: settled ? finite(input.turbulencePct) : null});
        if (!state) return;
        const stage = nausea.voiceStage(state);
        if (stage) felt = true;
        else if (state.value < 5) felt = false;
        if (rankOf(state) < NOTABLE) told = 0;
        wellSince = stage ? null : wellSince ?? t;
        if (stage !== before) log(`COMPANION_NAUSEA stage=${stage || 'ok'} value=${Math.round(state.value)}`);
    }

    // Was sie von sich aus sagen würde: 'worse', 'better' oder ''.
    function change(t) {
        const rank = rankOf(state);
        if (rank >= NOTABLE && rank > told) return 'worse';
        if (owed && wellSince !== null) {
            if (t - wellSince <= BETTER_MAX_AGE_MS) return 'better';
            owed = false;
        }
        return '';
    }

    function event(input, t, silence) {
        if (!state) return null;
        const what = change(t);
        if (!what) { logged = ''; return null; }
        const reason = reactions.blocked('nausea', input) || (typeof silence === 'function' ? silence(null, AFTER_TALK_MS) : 'activity_unknown');
        if (reason) {
            // Je Anlass und Grund eine Zeile, höchstens alle 30 s.
            const key = `${what}|${reason}`;
            if (key !== logged && now() - loggedAt >= LOG_GAP_MS) { logged = key; loggedAt = now(); write(what, reason); }
            return null;
        }
        reactions.take('nausea');
        write(what, 'spoken');
        return {kind: 'nausea', change: what, rank: rankOf(state), facts: {befinden: nausea.feelingText(state, t) || 'dir geht es wieder gut'}};
    }
    function write(what, reason) { log(`COMPANION_REACTION kind=nausea change=${what} reason=${reason} level=${reactions.level()}`); }

    // Kurz vor dem Sprechen: noch derselbe Anlass und hoch genug.
    function fits(own) {
        const same = own.change === 'worse' ? rankOf(state) >= NOTABLE : !!state && !nausea.voiceStage(state);
        const ok = same && reactions.speakable(sample.get());
        if (!ok) write(own.change, 'outdated');
        return ok;
    }

    // Zu hören gewesen, auch wenn unterbrochen: nicht noch einmal.
    function heard(own) {
        if (own?.kind !== 'nausea') return false;
        if (own.change === 'worse') { told = Math.max(told, own.rank); owed = true; }
        else owed = false;
        return true;
    }

    // In einem anderen Satz (Landung) schon erwähnt: dieselbe Stufe nicht noch einmal melden.
    function mentioned() { if (rankOf(state) >= NOTABLE) heard({kind: 'nausea', change: 'worse', rank: rankOf(state)}); }

    // Befinden in Worten, '' = nichts zu sagen.
    const feelingNow = () => (state && (nausea.voiceStage(state) || felt) ? nausea.feelingText(state, now()) : '');
    function promptLines() {
        const feeling = feelingNow();
        return feeling ? [`Dein Befinden, nur falls der Pilot danach fragt: ${feeling}. Der Grund ist das Fliegen, sonst nichts.`] : [];
    }

    return Object.freeze({tools: [], offers: () => false, run: () => null, update, event, fits, heard, mentioned, promptLines, feeling: feelingNow, reset: clear,
        voiceStage: () => nausea.voiceStage(state),
        // Neuer Reglerwert: Befinden läuft weiter, bei 0 ist es sofort vorbei.
        setStomach(next) { value = stomachValue(next) ?? stomachDefault; if (!value) clear(); }});
}

module.exports = {createStomach, factorFor};
