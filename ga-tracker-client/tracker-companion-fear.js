'use strict';
// Gefühl des Freiflug-Passagiers beim Fliegen, von sportlich bis ängstlich (Werkzeugkasten, Umbauplan §23.13,
// Paket I3). Kein Werkzeug.
// Ein Gefühl, getrennt vom Magen (tracker-companion-stomach). Den Anlass findet tracker-companion-fear-triggers aus
// der Telemetrie, die Stimmung dazu tracker-companion-mood aus dem Profil. Hier liegen nur: wie lange ein Anlass noch zu
// sagen ist, ob es eine Frage wird, wie lange man es hört und was sie auf Nachfrage über ihr Gefühl weiß. Pausen und Vorrang der Übelkeit
// stehen in tracker-companion-reactions. Ins Log kommen Anlass und Grund, keine Worte.

const {createFearTriggers} = require('./tracker-companion-fear-triggers');
const {MOODS, moodFor, triggerLevel} = require('./tracker-companion-mood');

const MIN = 60 * 1000;
// maxAgeMs: so lange nach dem Erkennen darf sie noch davon anfangen. lasting: nur, solange es anhält.
const CAUSES = {
    landing: {text: 'die harte Landung gerade eben', maxAgeMs: 3 * MIN},
    turbulence: {text: 'die Turbulenz in den letzten Minuten', maxAgeMs: 5 * MIN, lasting: true},
    bank: {text: 'die starke Schräglage gerade eben', maxAgeMs: 2 * MIN},
    sink: {text: 'das starke Sinken gerade eben', maxAgeMs: 2 * MIN},
    cloud: {text: 'ihr seid in Wolken geflogen', maxAgeMs: 5 * MIN, lasting: true},
    visibility: {text: 'die Sicht ist deutlich schlechter geworden', maxAgeMs: 5 * MIN, lasting: true}
};
const CAUSE_KEYS = Object.keys(CAUSES);
// Das Gefühl klingt nach dem Anlass ab; an einen dauernden Zustand gewöhnt sie sich.
const UNEASY_MS = 5 * MIN, REMEMBER_MS = 15 * MIN, HABIT_MS = 15 * MIN;
// So lange nach dem Erkennen und nach ihrer eigenen Meldung klingt ihre Stimme danach.
const VOICE_MS = MIN;
const LOG_GAP_MS = 30 * 1000;

// sick(): Ihr ist gerade übel. Dann ist es mit Spaß und Lachen vorbei (Übelkeit geht vor).
function createFear({sample, reactions, sick = () => false, now = Date.now, log = () => {}} = {}) {
    const triggers = createFearTriggers();
    let owner = null, asks = false;
    let sound = null;            // {cause, until}
    let waiting = [];            // {cause, at}, noch nicht gesagt, neueste zuerst
    let felt = new Map();        // Anlass → {since, last}
    let logged = '', loggedAt = -Infinity;

    function clear() { waiting = []; felt = new Map(); asks = false; sound = null; logged = ''; }
    // Stimmung zu einem Anlass in diesem Augenblick.
    function moodNow(cause) {
        const mood = moodFor(owner, cause);
        return mood && sick() ? MOODS[mood].sick : mood;
    }

    // Je Takt, auch wenn gerade nichts gesprochen werden darf.
    function update(input, t) {
        for (const row of triggers.update(input, t)) {
            const mood = moodFor(owner, row.cause);
            if (!mood) continue;
            waiting = [row, ...waiting.filter(other => other.cause !== row.cause)];
            felt.set(row.cause, {since: t, last: t});
            sound = {cause: row.cause, until: t + VOICE_MS};
            log(`COMPANION_FEAR cause=${row.cause} anxiety=${owner.traits.anxiety} mood=${mood}`);
        }
        for (const [cause, row] of felt) if (triggers.active(cause) && t - row.since < HABIT_MS) row.last = t;
    }

    function holds(row, input, t) {
        const cause = CAUSES[row.cause];
        if (t - row.at > cause.maxAgeMs || (cause.lasting && !triggers.active(row.cause))) return false;
        return row.cause === 'landing' ? input.onGround === true : input.onGround === false;
    }

    function event(input, t, silence) {
        waiting = waiting.filter(row => holds(row, input, t));
        // Aus der Wolke heraus stimmt „ihr seid in Wolken“ nicht mehr; am Rand wartet sie, bis es wieder so ist.
        const row = waiting.find(item => item.cause !== 'cloud' || input.inCloud === true);
        if (!row) return null;
        const mood = moodNow(row.cause);
        const reason = (mood ? '' : 'nausea') || reactions.blocked('fear', input) || (typeof silence === 'function' ? silence() : 'activity_unknown');
        if (reason) {
            const key = `${row.cause}|${reason}`;
            if (key !== logged && now() - loggedAt >= LOG_GAP_MS) { logged = key; loggedAt = now(); write(row.cause, reason); }
            return null;
        }
        reactions.take('fear');
        // Einmal gesagt gilt für alles, was gerade ansteht; auch ein abgebrochener Satz wird nicht nachgeholt.
        waiting = [];
        const question = asks && !!MOODS[mood].ask;
        if (MOODS[mood].ask) asks = !asks;
        write(row.cause, question ? 'question' : 'spoken');
        return {kind: 'fear', cause: row.cause, at: row.at, mood, question, facts: {anlass: CAUSES[row.cause].text}};
    }
    function write(cause, reason) { log(`COMPANION_REACTION kind=fear change=${cause} reason=${reason} level=${reactions.level()}`); }

    // Kurz vor dem Sprechen: Anlass und Stimmung gelten noch, und sie ist hoch genug bzw. steht fast.
    function fits(own) {
        const input = sample.get();
        const ok = !!input && moodNow(own.cause) === own.mood && reactions.speakable(input) && holds(own, input, input.observedAt ?? now());
        if (!ok) write(own.cause, 'outdated');
        return ok;
    }

    // Für die Nachfrage „Wie geht es dir?“; '' = nichts Besonderes. Der Werkzeugkasten verbindet es mit dem Magen.
    function feeling() {
        const t = now();
        let latest = null;
        for (const [cause, row] of felt) {
            if (t - row.last > REMEMBER_MS) felt.delete(cause);
            else if (!latest || row.last > latest.last || (row.last === latest.last && row.since > latest.since)) latest = {cause, ...row};
        }
        const mood = latest && MOODS[moodNow(latest.cause)];
        if (!mood) return '';
        const reason = `Grund: ${CAUSES[latest.cause].text.replace(/ gerade eben$/, '')}`;
        return `${t - latest.last <= UNEASY_MS ? mood.now : mood.later}, ${reason}`;
    }

    // Stimmung, nach der ihre Stimme gerade klingt, '' = wie immer.
    const voiceMood = () => (sound && now() <= sound.until ? MOODS[moodNow(sound.cause)]?.after || '' : '');

    return Object.freeze({tools: [], offers: () => false, run: () => null, update, event, fits, feeling, voiceMood,
        heard(own) {
            if (own?.kind !== 'fear') return false;
            sound = {cause: own.cause, until: now() + VOICE_MS};
            return true;
        },
        // Nur, was sie auch selbst zur Sprache bringt.
        active: cause => !!moodFor(owner, cause) && triggers.active(cause),
        reset() { triggers.reset(); clear(); },
        setProfile(profile) {
            const before = owner;
            owner = profile;
            triggers.setLevel(triggerLevel(owner));
            // Andere Stimmung: Was sie vorhin fühlte, passt nicht mehr zu ihr. Der laufende Anlass kommt nicht noch einmal.
            if (CAUSE_KEYS.some(cause => moodFor(before, cause) !== moodFor(owner, cause))) clear();
        }});
}

module.exports = {createFear};
