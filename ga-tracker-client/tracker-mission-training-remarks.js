'use strict';
// Bemerkungen des Fluglehrers zwischen den Übungen (docs/Training Fluglehrer Plan.md §7c, Pakete T7 und T9).
// Eine Zeile je Situation, die wichtigste zuerst. Allein Messwerte lösen aus, die Sätze sind fest. Die gemeinsamen Regeln
// stehen nur in next(): nie in einer Übung, Sprechpause, Abstand zwischen zwei Bemerkungen, höchstens times je Flug.
// Fehlt ein Messwert, schweigt der Lehrer dazu. Die Grenzen sind Startwerte und bewusst vorsichtig.
const { distanceNm } = require('../mission-poi-task-core.js');
const approach = require('./tracker-mission-training-approach.js');
const { POOR_VISIBILITY_KM } = require('./tracker-weather-states.js');

const GAP_MS = 60000, DATA_GAP_MS = 5000;
const ICE = { pct: 0.05, maxTempC: 2 };
const CLEAR_MS = 60000, GOOD_VISIBILITY_KM = 10;
const LOW = { aglFt: 500, seenAglFt: 1000, levelFt: 150, fieldNm: 3, askedMs: 300000 };
const GUST = { kts: 20, briefSpreadKts: 4, aglFt: [500, 2500] };
const FINAL = { nm: 3, aglFt: [250, 500], dueAglFt: 150 };
const CARB = { sinkFpm: -300, sinkMs: 15000, minAglFt: 1000, landingMs: 20000 };
const CARB_WHEN = { low_power: 'bevor du die Leistung zurücknimmst', descent: 'solange du mit wenig Leistung sinkst', landing: 'bevor du in den Sinkflug gehst' };
const CARB_CAUSE = { precipitation: 'es regnet oder schneit', cloud: 'ihr in Wolken seid', humid: 'die Luft feucht ist' };

const finite = value => typeof value === 'number' && Number.isFinite(value);
const between = (value, [low, high]) => finite(value) && value >= low && value <= high;
function toPlace(sample, place) {
    const lon = place?.lon ?? place?.lng;
    return [sample.lat, sample.lon, place?.lat, lon].every(finite) ? distanceNm(sample.lat, sample.lon, place.lat, lon) : null;
}
const sinking = s => finite(s?.vsFpm) && s.vsFpm < -approach.SINK_FPM;

// when(x) liefert den Grund oder ''; er muss holdMs lang derselbe bleiben. x: {s Messwerte, m Gedächtnis, now, held, homeward, c, raw, ex, fromStart, toLanding}
const REMARKS = [
    // Der Satz liegt fertig auf dem PC und verfällt, wenn er zu spät käme (holds).
    { id: 'sink', times: 2, holdMs: approach.SINK_MS,
        when: x => (x.homeward && x.toLanding !== null && x.toLanding <= FINAL.nm && between(x.s.aglFt, FINAL.aglFt) && sinking(x.s) ? 'final' : ''),
        text: () => 'Sinkrate etwas reduzieren.',
        fact: () => `Sinkrate: Im Endteil hast du ihn darauf hingewiesen, weil ihr mit mehr als ${approach.SINK_FPM} Fuß pro Minute gesunken seid.` },
    { id: 'ice', times: 1, holdMs: 20000,
        when: x => (finite(x.s.icePct) && x.s.icePct >= ICE.pct && finite(x.s.tempC) && x.s.tempC <= ICE.maxTempC ? 'ice' : ''),
        text: () => 'Am Flugzeug setzt sich Eis an. Lass uns hier raus, am besten dorthin zurück, wo es frei war.',
        fact: () => 'Eisansatz: Du hast ihn gewarnt, weil der Simulator Eis am Flugzeug meldet. Ob und wie das Flugzeug enteist werden kann, steht im Flughandbuch.' },
    // Die Sichtangabe des Simulators kann im Nebel viel zu gut sein; dann bleibt es bei der Wolkenmeldung. 0 heißt: kein Wert (Menü).
    { id: 'weather', times: 1, holdMs: 15000,
        when: x => {
            const { s, m } = x;
            if (x.held('clear', s.inCloud === false, CLEAR_MS)) m.clear = true;
            if (s.inCloud === false && finite(s.visKm) && s.visKm >= GOOD_VISIBILITY_KM) m.goodVisibility = true;
            if (s.inCloud === true) return m.clear ? 'cloud' : '';
            return m.goodVisibility && finite(s.visKm) && s.visKm > 0 && s.visKm < POOR_VISIBILITY_KM ? 'visibility' : '';
        },
        text: cause => (cause === 'cloud' ? 'Wir sind in den Wolken. Achte auf deine Instrumente und such uns einen sicheren Weg hinaus.'
            : 'Die Sicht ist deutlich schlechter geworden. Überleg rechtzeitig, ob wir umkehren oder ausweichen.'),
        fact: entry => `Wetter: Du hast ihn darauf hingewiesen, weil ${entry.cause === 'cloud' ? 'ihr in Wolken geflogen seid' : `die gemeldete Sicht unter ${POOR_VISIBILITY_KM} km gefallen ist`}. Die Entscheidung trifft er.` },
    // „Länger tief“ heißt: annähernd gleiche Höhe. Wer steigt oder zur Landung sinkt, verlässt das Band vorher.
    { id: 'low', times: 1, holdMs: 45000,
        when: x => {
            const { s, m } = x;
            if (finite(s.aglFt) && s.aglFt >= LOW.seenAglFt) m.high = true;
            const away = [x.fromStart, x.toLanding].every(nm => nm !== null && nm > LOW.fieldNm);
            const asked = x.c.heightAsk?.at != null && x.now - x.c.heightAsk.at < LOW.askedMs;
            if (!m.high || !away || asked || !finite(s.aglFt) || s.aglFt >= LOW.aglFt || !finite(s.altFt)) { m.lowAltFt = null; return ''; }
            if (m.lowAltFt === null || m.lowAltFt === undefined || Math.abs(s.altFt - m.lowAltFt) > LOW.levelFt) { m.lowAltFt = s.altFt; return ''; }
            return 'low';
        },
        text: () => 'Wir fliegen schon eine Weile ziemlich tief. Steig lieber etwas, dann haben wir mehr Reserve.',
        fact: () => `Höhe: Du hast ihn erinnert, weil ihr länger unter ${LOW.aglFt} Fuß über Grund wart, weit weg vom Start- und vom Landeplatz.` },
    // Hat die Landevorbereitung die Böen schon genannt, folgt keine zweite Ansage. Böen misst der Tracker über 15 Sekunden,
    // deshalb braucht es mehr als eine Spitze.
    { id: 'gust', times: 1, holdMs: 20000,
        when: x => {
            const { s, m } = x;
            if (x.homeward && m.briefedGust === undefined) m.briefedGust = finite(s.windGustKts) && (!finite(s.windKts) || s.windGustKts - s.windKts >= GUST.briefSpreadKts);
            return x.homeward && !m.briefedGust && between(s.aglFt, GUST.aglFt) && finite(s.windGustKts) && s.windGustKts >= GUST.kts ? 'gust' : '';
        },
        text: () => 'Der Wind ist böig. Behalte im Anflug deine Fahrt gut im Blick und richte dich nach dem Flughandbuch.',
        fact: () => 'Böen: Du hast ihn vor der Landung darauf hingewiesen. Ob und wie viel Zuschlag auf die Anfluggeschwindigkeit gehört, steht im Flughandbuch; nenne keine Zahl.' },
    // Ob das Wetter danach ist, sagt sample.carbIcing (tracker-carb-icing.js); hier zählt, ob wenig Leistung oder ein Sinkflug ansteht.
    { id: 'carb', times: 1, holdMs: 0,
        when: x => {
            const { s, m, raw, ex } = x;
            if (!x.homeward) m.homeSince = null; else m.homeSince ??= x.now;
            const high = finite(s.aglFt) && s.aglFt > CARB.minAglFt;
            const descent = x.held('descent', high && finite(s.vsFpm) && s.vsFpm <= CARB.sinkFpm, CARB.sinkMs);
            const lowPower = ex && (ex.type === 'stall_recovery' || (ex.type === 'altitude_step_hold' && ex.direction === 'descent'))
                && raw.readyPrompted && !raw.ready && (!raw.requiredComplete || raw.optionalRequested);
            const when = descent ? 'descent' : x.homeward ? (high && x.now - m.homeSince >= CARB.landingMs ? 'landing' : '') : lowPower ? 'low_power' : '';
            return when && ['heat', 'ask'].includes(s.carbIcing?.heat) ? when : '';
        },
        text: (cause, s) => (s.carbIcing.heat === 'heat' ? `Bei diesem Wetter kann der Vergaser vereisen. Denk an die Vergaservorwärmung, ${CARB_WHEN[cause]}.`
            : `Bei diesem Wetter kann ein Vergaser vereisen. Hat dein Flugzeug eine Vergaservorwärmung? Dann denk daran, ${CARB_WHEN[cause]}.`),
        note: s => ({ heat: s.carbIcing.heat, weather: s.carbIcing.cause }),
        fact: entry => `Vergaservereisung: Du hast ihn daran erinnert, weil ${CARB_CAUSE[entry.weather] || 'das Wetter danach ist'} und die Temperatur dafür passt. ${entry.heat === 'heat'
            ? 'Das Flugzeug hat eine Vergaservorwärmung.' : 'Ob das Flugzeug eine Vergaservorwärmung hat, weißt du nicht; das sagt er dir. Einspritzmotoren brauchen keine.'} Wann und wie lange er sie zieht, steht im Flughandbuch.` }
];

function memory(state) { return state.coaching.remarks ||= { said: {}, since: {}, lastAt: null, sampleAt: null }; }
/** Der fällige Satz oder ''. resting: Der Lehrer hat gerade erst gesprochen. */
function next(recipe, state, sample, now, resting) {
    const m = memory(state), c = state.coaching, raw = state.checkpoint.procedureState.activeState, flight = state.flight || {};
    // In einer Übung gelten nur deren Ansagen; danach und nach einer Datenlücke beginnt jede Dauer neu.
    if (raw.active || (m.sampleAt !== null && now - m.sampleAt > DATA_GAP_MS)) { m.since = {}; m.lowAltFt = null; }
    m.sampleAt = now;
    if (raw.active) return '';
    const held = (key, on, ms) => {
        if (!on) { delete m.since[key]; return false; }
        m.since[key] ??= now;
        return now - m.since[key] >= ms;
    };
    const route = recipe.voiceContext?.routeWaypoints || [];
    const x = { s: sample, m, c, raw, now, held, ex: recipe.trainingRecipe.exercises[raw.activeIndex],
        homeward: !!(flight.landingBriefDone || flight.aptLandingBriefDone), fromStart: toPlace(sample, route[0]), toLanding: toPlace(sample, route.at(-1)) };
    let due = null;
    for (const remark of REMARKS) {
        const cause = remark.when(x), key = `${remark.id}:`;
        for (const old of Object.keys(m.since)) if (old.startsWith(key) && old !== key + cause) delete m.since[old];
        if (cause && held(key + cause, true, remark.holdMs) && !due && (m.said[remark.id]?.count || 0) < remark.times) due = { remark, cause };
    }
    if (!due || resting || (m.lastAt !== null && now - m.lastAt < GAP_MS)) return '';
    const { remark, cause } = due;
    m.lastAt = now;
    m.said[remark.id] = { count: (m.said[remark.id]?.count || 0) + 1, cause, ...remark.note?.(sample) };
    if (remark.id === 'sink') c.speech.watch = { kind: 'remark', key: remark.id };
    return remark.text(cause, sample);
}
/** Ist die vorbereitete Ansage zur Sinkrate noch rechtzeitig und nötig? */
function holds(state) {
    const s = state.coaching?.sample;
    return s?.onGround !== true && finite(s?.aglFt) && s.aglFt >= FINAL.dueAglFt && sinking(s);
}
/** Was der Lehrer schon bemerkt hat, für Rückfragen im Gespräch. */
function facts(coaching) {
    const said = coaching?.remarks?.said || {};
    return REMARKS.filter(remark => said[remark.id]).map(remark => remark.fact(said[remark.id]));
}
module.exports = { REMARKS, next, holds, facts };
