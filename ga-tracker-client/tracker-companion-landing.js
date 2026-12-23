'use strict';
// Landungskommentar des Freiflug-Passagiers (Werkzeugkasten, Umbauplan §23.13). Kein Werkzeug.
// Ein Satz je Landung, abgestuft nach der Aufsetzrate; Hüpfer und Ablage von der Bahnmitte kommen aus input.touch dazu. Stufe und Stimmung legt der Code fest, das Modell bekommt keine Zahl.
// Eigener Rahmen: spricht schon ab 40 kt am Boden, ohne die Pausen und das Stundenkontingent aus
// tracker-companion-reactions; Eigeninitiative 0 und die Stilleregeln gelten. Ins Log kommen Stufe und Grund, keine Worte.

const {finite, distanceNm} = require('./tracker-companion-tool-base');
const {MOODS, STAGES, stageWord, landingMood} = require('./tracker-companion-mood');
const {GAP_MS, SPEAK_KTS, SAME_PLACE_NM, stageFor, fresh, follow: step} = require('./tracker-landing-core');

const SEC = 1000, MIN = 60 * SEC;
// Stört etwas, wartet sie höchstens so lange; der fertige Satz darf wegen der Erzeugung etwas später kommen.
const WAIT_MS = 30 * SEC, SAY_MS = 45 * SEC;
// Nach einem Gespräch reicht hier eine kurze Pause; die üblichen 3 min wären immer zu spät.
const AFTER_TALK_MS = 15 * SEC;
const FEEL_NOW_MS = 5 * MIN, VOICE_MS = MIN;

// sick/feeling: ihr ist gerade übel, und wie in Worten.
function createLanding({sample, reactions, feeling = () => '', sick = () => false, now = Date.now, log = () => {}} = {}) {
    let owner = null, lastAt = null, land;
    let last = null;       // {at, peak, touch, lat, lon}: letzte Landung, bis zum nächsten Start
    let waiting = false;   // sie ist noch nicht kommentiert
    let logged = '';

    const forget = () => { last = null; waiting = false; logged = ''; };
    const stage = () => stageFor(last.peak, last.touch?.hop);
    const moodNow = () => landingMood(owner, stage(), sick());
    const write = reason => log(`COMPANION_REACTION kind=landing change=${stage()} reason=${reason} level=${reactions.level()}`);

    function follow(input, dt, t) {
        const seen = step(land, input, dt);
        land = seen.land;
        if (seen.event === 'flying') forget();
        else if (seen.event === 'harder') { if (last) Object.assign(last, {peak: seen.peak, touch: input.touch || null}); }
        else if (seen.event === 'landed') {
            last = {at: t, peak: seen.peak, touch: input.touch || null, lat: finite(input.lat), lon: finite(input.lon)};
            waiting = true; logged = '';
            log(`COMPANION_LANDING stage=${stage()} mood=${moodNow()} hop=${last.touch?.hop ? 1 : 0} off=${last.touch?.off ? (last.touch.off.far ? 'far' : 'some') : 'none'}`);
        }
    }

    function moved(input) {
        const here = {lat: finite(input.lat), lon: finite(input.lon)};
        return [last.lat, last.lon, here.lat, here.lon].every(value => value !== null) && distanceNm(last, here) > SAME_PLACE_NM;
    }

    // Je Takt, auch wenn gerade nichts gesprochen werden darf.
    function update(input, t) {
        const gap = lastAt === null || t - lastAt > GAP_MS || t < lastAt;
        const dt = gap ? 0 : t - lastAt;
        lastAt = t;
        // Neu geladener Flug: ein halber Anflug von vorher zählt nicht. Der Flugabschluss im Stand meldet das auch, dann ist schon alles erkannt.
        if (gap || input.slewActive === true || input.freeFlightReset) land = fresh();
        if (gap) waiting = false;
        if (last && (input.slewActive === true || input.completedFlight?.endReason === 'reposition' || moved(input))) forget();
        if (input.simPaused !== false || input.slewActive === true) return;
        follow(input, dt, t);
    }

    const rolling = input => input?.onGround === true && finite(input.gsKts) !== null && input.gsKts <= SPEAK_KTS;

    function event(input, t, silence) {
        if (!waiting) return null;
        if (t - last.at > WAIT_MS) { waiting = false; write('expired'); return null; }
        const reason = (reactions.level() ? '' : 'level') || (rolling(input) ? '' : 'rolling')
            || (typeof silence === 'function' ? silence(null, AFTER_TALK_MS) : 'activity_unknown');
        if (reason) {
            if (reason !== logged) { logged = reason; write(reason); }
            return null;
        }
        waiting = false;
        write('spoken');
        const mood = moodNow();
        return {kind: 'landing', at: last.at, stage: stage(), mood, touch: last.touch, facts: {anlass: STAGES[stage()].cause, ...(mood === 'queasy' ? {befinden: feeling()} : {})}};
    }

    // Kurz vor dem Sprechen: noch dieselbe Landung, Stufe und Stimmung, und sie rollen oder stehen.
    function fits(own) {
        const input = sample.get();
        const ok = !!last && own.at === last.at && own.stage === stage() && own.mood === moodNow()
            && rolling(input) && (finite(input.observedAt) ?? now()) - last.at <= SAY_MS;
        if (!ok && last) write('outdated');
        return ok;
    }

    // Auf Nachfrage bis zum nächsten Start. Nur eine harte Landung bleibt auch als Gefühl.
    function promptLines() {
        if (!last) return [];
        const mood = stage() === 'hard' ? MOODS[moodNow()] : null;
        const feeling = now() - last.at <= FEEL_NOW_MS ? mood?.now : mood?.later;
        return [`Eure letzte Landung, nur falls der Pilot danach fragt: ${stageWord(stage(), last.touch)}${feeling ? `, ${feeling}` : ''}. Zahlen dazu kennst du nicht.`];
    }

    land = fresh();
    return Object.freeze({tools: [], offers: () => false, run: () => null, update, event, fits, promptLines,
        heard: own => own?.kind === 'landing',
        // Klang ihrer Antworten kurz nach der Landung, null = die Landung sagt dazu nichts.
        voiceMood: () => (last && now() - last.at <= VOICE_MS ? MOODS[moodNow()]?.after ?? '' : null),
        forget,
        reset() { land = fresh(); lastAt = null; forget(); },
        setProfile(profile) { owner = profile; }});
}

module.exports = {createLanding, stageFor};
