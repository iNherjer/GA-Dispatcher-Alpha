'use strict';
// Landungskommentar des Freiflug-Passagiers (Werkzeugkasten, Umbauplan §23.13). Kein Werkzeug.
// Ein Satz je Landung, abgestuft nach der Aufsetzrate. Stufe und Stimmung legt der Code fest, das Modell bekommt keine Zahl.
// Eigener Rahmen: spricht schon ab 40 kt am Boden, ohne die Pausen und das Stundenkontingent aus
// tracker-companion-reactions; Eigeninitiative 0 und die Stilleregeln gelten. Ins Log kommen Stufe und Grund, keine Worte.

const {finite, distanceNm} = require('./tracker-companion-tool-base');
const {MOODS, STAGES, landingMood} = require('./tracker-companion-mood');

const SEC = 1000, MIN = 60 * SEC;
const GAP_MS = 5 * SEC, BEFORE_TOUCH_MS = 10 * SEC, MAX_TOUCHDOWN_FPM = 6000;
// So lange muss sie seit dem letzten Kontakt geflogen sein, damit es eine neue Landung ist (User 22.12.2026): Hüpfer sind
// dieselbe, nach Platzrunde oder Touch-and-Go kommt wieder ein Kommentar.
const FLIGHT_MS = 30 * SEC;
const SPEAK_KTS = 40;
// So lange am Stück am Boden: Der SimVar kommt mitunter einige Pakete nach dem Aufsetzen, und Hüpfer sind vorbei.
const SETTLE_MS = 2 * SEC;
const ROLLOUT_KTS = 20, ROLLOUT_MS = 3 * SEC;
// Stört etwas, wartet sie höchstens so lange; der fertige Satz darf wegen der Erzeugung etwas später kommen.
const WAIT_MS = 30 * SEC, SAY_MS = 45 * SEC;
// Nach einem Gespräch reicht hier eine kurze Pause; die üblichen 3 min wären immer zu spät.
const AFTER_TALK_MS = 15 * SEC;
const FEEL_NOW_MS = 5 * MIN, VOICE_MS = MIN;
// Weiter weg ist es ein anderer Platz: neu geladen oder versetzt.
const SAME_PLACE_NM = 5;

const stageFor = fpm => (fpm < 200 ? 'soft' : fpm < 350 ? 'smooth' : fpm <= 500 ? 'firm' : 'hard');

// sick/feeling: ihr ist gerade übel, und wie in Worten.
function createLanding({sample, reactions, feeling = () => '', sick = () => false, now = Date.now, log = () => {}} = {}) {
    let owner = null, lastAt = null, land;
    let last = null;       // {at, peak, lat, lon}: letzte Landung, bis zum nächsten Start
    let waiting = false;   // sie ist noch nicht kommentiert
    let logged = '';

    // air: Flugzeit; clock: Zeit ohne Pausen; base: Aufsetzwert vor dem Anflug; known: letzter lesbarer Wert; recent:
    // Änderungen, die noch zum Aufsetzen gehören können; peak: härtester Kontakt; down/up: Zeit am Boden/wieder in der Luft.
    const fresh = () => ({air: 0, clock: 0, base: null, known: null, recent: [], touched: false, peak: 0, down: 0, up: 0, slow: 0, done: false});
    const forget = () => { last = null; waiting = false; logged = ''; };
    const stage = () => stageFor(last.peak);
    const moodNow = () => landingMood(owner, stage(), sick());
    const write = reason => log(`COMPANION_REACTION kind=landing change=${stage()} reason=${reason} level=${reactions.level()}`);

    // PLANE TOUCHDOWN NORMAL VELOCITY hält den Wert des letzten Kontakts: Nur eine Änderung ist eine neue Rate.
    function follow(input, dt, t) {
        const value = finite(input.touchdownFpm);
        if (value !== null && Math.abs(value) <= MAX_TOUCHDOWN_FPM) land.known = value;
        const changed = land.known !== null && land.base !== null && land.known !== land.base;
        land.clock += dt;
        if (input.onGround === false) {
            land.air += dt;
            land.slow = 0; land.down = 0;
            if (land.touched) {
                land.up += dt;
                if (changed) land.peak = Math.max(land.peak, Math.abs(land.known));
                if (land.up < FLIGHT_MS) return;
                // Durchgestartet: was vorher aufsetzte, zählt nicht mehr.
                Object.assign(land, {touched: false, peak: 0, up: 0, recent: [], base: land.known, done: false});
                forget();
                return;
            }
            if (land.air >= FLIGHT_MS) forget();
            if (land.base === null) land.base = land.known;
            else if (changed && land.known !== land.recent.at(-1)?.value) land.recent.push({at: land.clock, value: land.known});
            // Ohne Bodenkontakt danach war die Änderung kein Aufsetzen: sie wird zum neuen Bezug.
            while (land.recent.length && land.clock - land.recent[0].at > BEFORE_TOUCH_MS) land.base = land.recent.shift().value;
        } else if (input.onGround === true) {
            if (land.air < FLIGHT_MS) { land = fresh(); return; }
            if (!land.touched) {
                land.touched = true;
                land.peak = Math.max(0, ...land.recent.map(entry => Math.abs(entry.value)));
                land.recent = [];
            }
            land.up = 0;
            land.down += dt;
            if (changed) land.peak = Math.max(land.peak, Math.abs(land.known));
            const gs = finite(input.gsKts);
            // Ein härterer Hüpfer danach ändert die Stufe, bringt aber keine zweite Meldung.
            if (land.done && last) last.peak = land.peak;
            else if (!land.done && land.peak > 0 && land.down >= SETTLE_MS && gs !== null && gs <= SPEAK_KTS) {
                land.done = true;
                last = {at: t, peak: land.peak, lat: finite(input.lat), lon: finite(input.lon)};
                waiting = true; logged = '';
                log(`COMPANION_LANDING stage=${stage()} mood=${moodNow()}`);
            }
            land.slow = gs !== null && gs <= ROLLOUT_KTS ? land.slow + dt : 0;
            if (land.slow >= ROLLOUT_MS) land = fresh();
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
        return {kind: 'landing', at: last.at, stage: stage(), mood, facts: {anlass: STAGES[stage()].cause, ...(mood === 'queasy' ? {befinden: feeling()} : {})}};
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
        return [`Eure letzte Landung, nur falls der Pilot danach fragt: ${STAGES[stage()].word}${feeling ? `, ${feeling}` : ''}. Zahlen dazu kennst du nicht.`];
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
