// Pure SAR aftermath core (sar-aftermath.v1): what the ground team reports after the search has ended.
// Input: outcome() of sar-search.v3, planner facts, telemetry. Output: new state and events. No voice, no AI, no I/O.
// state.hidden holds the whole story and is private. Only events, project(), news() and texts() may leave the code.
// Interface and wiring: docs/SAR Nachspiel.md
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.MissionSarAftermathCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
'use strict';

const STATE_SCHEMA = 'sar-aftermath-state.v1';
const VIEW_SCHEMA = 'sar-aftermath-view.v1';
const TUNING = Object.freeze({
    gapSec: 10,                 // longer silence is never bridged, as in the search core
    firstSec: Object.freeze([120, 180]),
    firstMinSec: 60,            // very short return flight
    firstShare: 0.7,
    minGapSec: 75,
    // Longest pause between two messages; also the pace on a long return flight.
    paceSec: Object.freeze({precise: 360, rough: 540, late: 840}),
    // The team cannot know the result earlier than this.
    resultSec: Object.freeze({precise: 120, rough: 180, late: 300}),
    quietHomeNm: 5,
    quietAglFt: 500,            // take-off and landing anywhere else
    conversationHoldMaxSec: 180,
    minSpeedKt: 50,
    preciseM: 350,
    improveChance: 0.6,
    improveAssessedChance: 0.8,
    openChance: Object.freeze([0.25, 0.1]), // nothing searched, thoroughly searched
    helpfulCoverage: 0.25,
    validSec: 600
});
const CASES = Object.freeze(['target_located', 'target_wrong_place', 'target_not_found', 'no_target_nothing', 'no_target_site_reported']);
const CONDITIONS = Object.freeze(['well', 'exhausted', 'lightly_injured', 'seriously_injured']); // never a death
const INCIDENTS = Object.freeze(['road_vehicle', 'missing_hiker', 'missing_aircraft', 'overdue_boat']);

const finite = Number.isFinite;
const clone = value => JSON.parse(JSON.stringify(value));
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
function chance(seed, key) {
    let h = 2166136261;
    for (const c of `${seed}|${key}`) h = Math.imul(h ^ c.codePointAt(0), 16777619);
    h = Math.imul(h ^ h >>> 16, 2246822507);
    h = Math.imul(h ^ h >>> 13, 3266489909);
    return ((h ^ h >>> 16) >>> 0) / 4294967296;
}

// ---- Facts -------------------------------------------------------------------------------------
// Fixed facts per incident; used whenever the planner's are missing or unusable.
const FIXED = Object.freeze({
    road_vehicle: {
        incident: [
            {condition: 'lightly_injured', de: 'Der Wagen ist von der Straße abgekommen, und an der Stelle gab es kein Netz.', en: 'The car had left the road, and there was no phone coverage at that spot.'},
            {condition: 'exhausted', de: 'Der Wagen ist neben der Straße liegen geblieben, und das Telefon war leer.', en: 'The car had broken down beside the road, and the phone battery was dead.'}
        ],
        noTarget: [
            {de: 'Der Wagen war auf einer anderen Strecke unterwegs und ist längst angekommen. Niemand ist in Gefahr.', en: 'The car had taken a different route and arrived long ago. Nobody is in danger.'},
            {de: 'Der Wagen steht unbeschädigt an einer Unterkunft. Dort hat nur niemand Bescheid gegeben, und niemand ist in Gefahr.', en: 'The car is parked undamaged at a guest house. Nobody had passed that on, and nobody is in danger.'}
        ]
    },
    missing_hiker: {
        incident: [
            {condition: 'exhausted', de: 'Der Weg war im Gelände nicht mehr zu erkennen, und das Telefon hatte keinen Empfang.', en: 'The path could no longer be made out, and the phone had no signal.'},
            {condition: 'lightly_injured', de: 'Nach einem Sturz ging es zu Fuß nicht mehr weiter, und das Telefon hatte keinen Empfang.', en: 'After a fall, walking on was no longer possible, and the phone had no signal.'}
        ],
        noTarget: [
            {de: 'Der Rückweg führte über eine andere Strecke, und das Telefon war leer. Inzwischen ist alles geklärt und niemand in Gefahr.', en: 'The way back followed a different route, and the phone battery was dead. Everything is cleared up and nobody is in danger.'},
            {de: 'Die Tour war früher zu Ende als gedacht, nur die Abmeldung fehlte. Niemand ist in Gefahr.', en: 'The trip had ended earlier than expected, only the sign-off was missing. Nobody is in danger.'}
        ]
    },
    missing_aircraft: {
        incident: [
            {condition: 'lightly_injured', de: 'Der Motor hat an Leistung verloren, und die Landung im Gelände war hart.', en: 'The engine lost power, and the landing in open terrain was a hard one.'},
            {condition: 'seriously_injured', de: 'Nach einem technischen Problem blieb nur die Landung im Gelände, danach war das Funkgerät ausgefallen.', en: 'After a technical problem, landing in open terrain was the only choice, and the radio failed afterwards.'}
        ],
        noTarget: [
            {de: 'Das Flugzeug steht unbeschädigt auf einem anderen Platz. Die Landemeldung war liegen geblieben, und niemand ist in Gefahr.', en: 'The aircraft is parked undamaged at another airfield. The arrival message had not been passed on, and nobody is in danger.'},
            {de: 'Nach einem Funkausfall ist das Flugzeug sicher auf einem anderen Platz gelandet. Niemand ist in Gefahr.', en: 'After a radio failure the aircraft landed safely at another airfield. Nobody is in danger.'}
        ]
    },
    overdue_boat: {
        incident: [
            {condition: 'exhausted', de: 'Der Motor ist ausgefallen, und das Boot trieb ohne Funkverbindung.', en: 'The engine had failed, and the boat was drifting without radio contact.'},
            {condition: 'well', de: 'Der Motor ließ sich nicht mehr starten, und das Telefon war nass geworden.', en: 'The engine would not start again, and the phone had got wet.'}
        ],
        noTarget: [
            {de: 'Das Boot liegt unbeschädigt an einem anderen Anleger. Niemand ist in Gefahr.', en: 'The boat is moored undamaged at another jetty. Nobody is in danger.'},
            {de: 'Das Boot war früher zurück als gedacht, nur die Rückmeldung fehlte. Niemand ist in Gefahr.', en: 'The boat had come back earlier than expected, only the message was missing. Nobody is in danger.'}
        ]
    }
});
// Safety contract, not style: no death, and health is told only through `condition`.
const DEATH = /(^|[^\p{L}])(tot|tote[nrsm]?|tod|todes\p{L}*|tödlich\p{L}*|leblos\p{L}*|leiche\p{L}*|(ver|ge)storben\p{L}*|starb\p{L}*|getötet\p{L}*|ums leben|dead|death\p{L}*|die[ds]|killed|deceased|fatal\p{L}*|lifeless)(?![\p{L}])/iu;
// "The phone battery had died" is about a device.
const DEVICE = /dead (battery|spot|zone|phone|engine)|(battery|phone|radio|engine|motor)( (had|was|were|has|went|is|suddenly))* (dead|died)/gi;
const HEALTH = /(verletz|bewusstlos|injur|unconscious|unhurt|wohlauf)/iu;
function sentence(value, health) {
    const line = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
    if (line.length < 12 || line.length > 260 || /[{}<>[\]]/.test(line) || DEATH.test(line.replace(DEVICE, '')) || health && HEALTH.test(line)) return null;
    return /[.!?]$/.test(line) ? line : line + '.';
}
/** Clean planner facts {incident?: {condition, cause}, noTarget?: {resolution}} or null. Never throws. */
function validateFacts(raw) {
    const cause = sentence(raw?.incident?.cause, true), resolution = sentence(raw?.noTarget?.resolution, false), facts = {};
    if (cause && CONDITIONS.includes(raw.incident.condition)) facts.incident = {condition: raw.incident.condition, cause};
    if (resolution) facts.noTarget = {resolution};
    return Object.keys(facts).length ? facts : null;
}
const pick = (rows, seed, key) => rows[Math.floor(chance(seed, key) * rows.length)];
// Planner text exists only in the mission's language; the other language stays general instead of telling another story.
const bilingual = (line, language, other) => language === 'en' ? {de: other.de, en: line} : {de: line, en: other.en};

// ---- Story -------------------------------------------------------------------------------------
const CONDITION_TEXT = Object.freeze({
    well: {de: 'Erste Einschätzung vor Ort: unverletzt und wohlauf.', en: 'First assessment on site: unhurt and well.', shortDe: 'unverletzt und wohlauf', shortEn: 'unhurt and well'},
    exhausted: {de: 'Erste Einschätzung vor Ort: erschöpft, aber ansprechbar und nicht ernsthaft verletzt.', en: 'First assessment on site: exhausted, but responsive and not seriously hurt.', shortDe: 'erschöpft, nicht ernsthaft verletzt', shortEn: 'exhausted, not seriously hurt'},
    lightly_injured: {de: 'Erste Einschätzung vor Ort: leicht verletzt und ansprechbar. Die Versorgung läuft.', en: 'First assessment on site: lightly injured and responsive. Care is under way.', shortDe: 'leicht verletzt', shortEn: 'lightly injured'},
    seriously_injured: {de: 'Erste Einschätzung vor Ort: schwer verletzt, aber ansprechbar. Die Versorgung läuft, der Transport ins Krankenhaus wird vorbereitet.', en: 'First assessment on site: seriously injured but responsive. Care is under way and transport to hospital is being prepared.', shortDe: 'schwer verletzt, in ärztlicher Versorgung', shortEn: 'seriously injured, receiving medical care'}
});
const LINES = Object.freeze({
    position_passed_precise: {de: 'Die Leitstelle hat unsere Position. Sie ist genau genug, ein Team ist auf direktem Weg dorthin.', en: 'The control centre has our position. It is accurate enough, and a team is heading straight there.'},
    position_passed_rough: {de: 'Die Leitstelle hat unsere Position. Ein Team ist unterwegs und muss die Stelle vor Ort noch eingrenzen.', en: 'The control centre has our position. A team is on its way and still has to narrow it down on site.'},
    site_check: {de: 'Die Leitstelle schickt ein Team zu der Stelle, die wir gemeldet haben. Bestätigt ist dort noch nichts.', en: 'The control centre is sending a team to the spot we reported. Nothing there is confirmed yet.'},
    search_continues: {de: 'Die Leitstelle hat unseren Stand. Am Boden wird weitergesucht.', en: 'The control centre has our report. The search continues on the ground.'},
    search_continues_helped: {de: 'Die Leitstelle hat unseren Stand. Am Boden wird weitergesucht, und die abgesuchten Sektoren helfen beim Eingrenzen.', en: 'The control centre has our report. The search continues on the ground, and the sectors we covered help to narrow it down.'},
    site_empty: {de: 'An der Stelle, die wir gemeldet haben, hat das Team nichts gefunden. Die Suche geht weiter.', en: 'The team found nothing at the spot we reported. The search continues.'},
    found_position: {de: 'Das Team ist an unserer Position angekommen und hat gefunden, wonach wir gesucht haben.', en: 'The team has reached our position and found what we were looking for.'},
    found_site: {de: 'Das Team hat die gemeldete Stelle erreicht und dort gefunden, wonach wir gesucht haben.', en: 'The team has reached the spot we reported and found what we were looking for.'},
    found_elsewhere: {de: 'Das Team hat an anderer Stelle weitergesucht und ist dort fündig geworden.', en: 'The team kept searching elsewhere and has now made the find.'},
    found_ground: {de: 'Das Team am Boden hat gefunden, wonach wir gesucht haben.', en: 'The team on the ground has found what we were looking for.'},
    no_trace: {de: 'Am Boden gibt es bisher keine Spur. Die Suche läuft weiter.', en: 'There is no trace on the ground so far. The search is still going on.'},
    resolved: {de: 'Die Leitstelle beendet die Suche, die Sache hat sich aufgeklärt.', en: 'The control centre is ending the search, the matter has been cleared up.'},
    resolved_general: {de: 'Niemand ist in Gefahr.', en: 'Nobody is in danger.'}
});
const join = (...parts) => ({de: parts.map(p => p.de).filter(Boolean).join(' '), en: parts.map(p => p.en).filter(Boolean).join(' ')});

function story(order, result) {
    const seed = String(order.seed ?? 'sar'), facts = validateFacts(order.facts), language = order.language === 'en' ? 'en' : 'de';
    const fixed = FIXED[INCIDENTS.includes(order.incident) ? order.incident : 'missing_hiker'];
    const contact = result.case === 'target_located' && !!result.method, coverage = clamp(Number(result.coverage) || 0, 0, 1);
    const precise = contact && (result.method === 'direct' || finite(result.accuracyM) && result.accuracyM > 0 && result.accuracyM <= TUNING.preciseM);
    const speed = precise ? 'precise' : result.case === 'target_located' ? 'rough' : 'late', messages = [];
    const add = (kind, text, extra) => messages.push({id: `ground-${messages.length + 1}`, kind, text: clone(text), ...extra});
    // The opening depends only on what was reported. It is the same with and without a target.
    const reported = contact ? 'contact' : ['target_not_found', 'no_target_nothing'].includes(result.case) ? 'nothing' : 'unconfirmed_site';
    if (contact) add('position_passed', LINES[precise ? 'position_passed_precise' : 'position_passed_rough']);
    else if (reported === 'unconfirmed_site') add('site_check', LINES.site_check);
    else add('search_continues', LINES[coverage >= TUNING.helpfulCoverage ? 'search_continues_helped' : 'search_continues']);
    if (['target_wrong_place', 'no_target_site_reported'].includes(result.case)) add('site_empty', LINES.site_empty);
    if (result.case.startsWith('no_target')) {
        const own = facts?.noTarget?.resolution;
        const detail = clone(own ? bilingual(own, language, LINES.resolved_general) : pick(fixed.noTarget, seed, 'resolution'));
        add('resolved', join(LINES.resolved, detail), {detail});
    } else if (result.case === 'target_not_found' && chance(seed, 'open') < openChance(coverage)) {
        add('no_trace', LINES.no_trace);
    } else {
        const own = facts?.incident, base = own || pick(fixed.incident, seed, 'cause');
        let level = CONDITIONS.indexOf(base.condition);
        if (precise && level > 0 && chance(seed, 'improve') < (result.assessmentComplete ? TUNING.improveAssessedChance : TUNING.improveChance)) level--;
        const condition = CONDITIONS[level], {de, en} = CONDITION_TEXT[condition];
        add('found', LINES[contact ? 'found_position' : result.case === 'target_located' ? 'found_site' : result.case === 'target_wrong_place' ? 'found_elsewhere' : 'found_ground']);
        const cause = own ? bilingual(own.cause, language, {de: '', en: ''}) : base, detail = {de: cause.de, en: cause.en};
        add('condition', join({de, en}, detail), {condition, detail});
    }
    return {speed, reported, messages};
}
const openChance = coverage => TUNING.openChance[0] + (TUNING.openChance[1] - TUNING.openChance[0]) * Math.min(1, coverage / 0.7);

// ---- State -------------------------------------------------------------------------------------
const validState = state => state?.schema === STATE_SCHEMA && Array.isArray(state.released) && Array.isArray(state.hidden?.pending);
/**
 * order: {seed, incident, facts?, language?}. result: outcome() of sar-search.v3. previous: stored state, returned unchanged.
 * Returns null only without a usable outcome (search still running).
 */
function create(order, result, previous = null) {
    if (validState(previous)) return clone(previous);
    if (!CASES.includes(result?.case)) return null;
    const {speed, reported, messages} = story(order || {}, result), [low, high] = TUNING.firstSec;
    return {
        schema: STATE_SCHEMA, phase: 'return', reported, activeSec: 0, lastReleaseSec: 0, lastAt: null, speedKt: null, holdSec: 0,
        released: [], hidden: {speed, firstSec: Math.round(low + chance(order?.seed ?? 'sar', 'first') * (high - low)), pending: messages}
    };
}
function release(state, count, now) {
    const batch = state.hidden.pending.splice(0, count).map(message => ({...message, at: now}));
    state.released.push(...batch);
    state.lastReleaseSec = state.activeSec;
    return batch;
}
// "On the way" is stale as soon as the same breath reports the arrival.
const OPENING = ['position_passed', 'site_check', 'search_continues'];
const current = messages => messages.filter((message, i) => !(OPENING.includes(message.kind) && i < messages.length - 1));
const spoken = messages => join(...current(messages).map(message => message.text));
const newsEvent = (batch, now) => ({
    type: 'ground_team', id: batch[batch.length - 1].id, messageIds: batch.map(m => m.id), kinds: batch.map(m => m.kind),
    text: spoken(batch), at: now, priority: 4, validSec: TUNING.validSec, solicited: false
});
const minimumSec = (state, message) => OPENING.includes(message.kind) ? 0 : TUNING.resultSec[state.hidden.speed];
/** Flying time until the quiet zone around home; null when the distance is unknown. */
const timeLeft = (state, sample) => finite(sample.homeDistanceNm)
    ? Math.max(0, sample.homeDistanceNm - TUNING.quietHomeNm) / Math.max(TUNING.minSpeedKt, state.speedKt || 0) * 3600 : null;
function dueCount(state, sample) {
    const {pending, firstSec, speed} = state.hidden, need = pending.length, since = state.activeSec - state.lastReleaseSec, left = timeLeft(state, sample);
    if (!need) return 0;
    const first = !state.released.length, pace = TUNING.paceSec[speed];
    const wait = first ? left === null ? firstSec : Math.min(firstSec, Math.max(TUNING.firstMinSec, (since + left) * TUNING.firstShare))
        : left === null ? pace : clamp((since + left) / (need + 0.5), TUNING.minGapSec, pace);
    if (since < wait || state.activeSec < minimumSec(state, pending[0])) return 0;
    // Whatever would no longer fit before the quiet zone comes along now.
    const wanted = left === null ? 1 : Math.max(1, need - Math.floor(left / TUNING.minGapSec));
    let count = 1;
    while (count < wanted && state.activeSec >= minimumSec(state, pending[count])) count++;
    return count;
}
/** One telemetry sample {gsKts, aglFt, onGround, simPaused, inMenuOrMap, homeDistanceNm, observedAt?}; now in ms. */
function observe(previous, sample, now, {conversationActive = false} = {}) {
    const state = clone(previous), at = finite(sample?.observedAt) ? sample.observedAt : now, events = [];
    if (state.phase !== 'return' || !sample || !finite(at)) return {state, events};
    if (sample.simPaused || sample.inMenuOrMap) { state.lastAt = null; return {state, events}; }
    const dt = state.lastAt === null ? 0 : (at - state.lastAt) / 1000;
    if (dt < 0 && dt > -5) return {state, events}; // late packet
    state.lastAt = at;
    const step = dt > 0 && dt <= TUNING.gapSec ? dt : 0;
    state.activeSec += step;
    if (finite(sample.gsKts)) state.speedKt = state.speedKt === null ? sample.gsKts : state.speedKt + (sample.gsKts - state.speedKt) * Math.min(1, step / 30);
    const quiet = !!sample.onGround || finite(sample.homeDistanceNm) && sample.homeDistanceNm <= TUNING.quietHomeNm || finite(sample.aglFt) && sample.aglFt < TUNING.quietAglFt;
    const count = quiet ? 0 : dueCount(state, sample);
    if (!count) { state.holdSec = 0; return {state, events}; }
    if (conversationActive && state.holdSec < TUNING.conversationHoldMaxSec) { state.holdSec += step; return {state, events}; }
    state.holdSec = 0;
    events.push(newsEvent(release(state, count, now), now));
    return {state, events};
}
/** Mission ends here, at home or elsewhere: the rest comes out with the goodbye. Safe to call twice. */
function farewell(previous, now) {
    const state = clone(previous);
    if (state.phase === 'done') return {state, events: []};
    const batch = release(state, state.hidden.pending.length, now);
    Object.assign(state, {phase: 'done', lastAt: null, farewellIds: batch.map(m => m.id)});
    return {state, events: [{type: 'farewell', messageIds: state.farewellIds, text: both(state, 'farewell'), at: now, priority: 1, validSec: TUNING.validSec, solicited: true}]};
}

// ---- Public view: built from released messages only ----------------------------------------------
function status(state) {
    const last = state.released[state.released.length - 1]?.kind;
    if (last === 'condition') return 'found';
    if (last === 'found') return 'found_condition_pending';
    if (last === 'resolved') return 'false_alarm';
    return state.phase === 'done' ? 'open' : 'pending';
}
function resultLine(state, en) {
    const condition = CONDITION_TEXT[state.released.find(m => m.condition)?.condition], located = state.reported === 'contact';
    const by = en ? located ? 'Reached by the ground team' : 'Found by the ground team' : located ? 'Vom Bodenteam erreicht' : 'Vom Bodenteam gefunden';
    switch (status(state)) {
        case 'found': return en ? `${by}, ${condition.shortEn}.` : `${by}, ${condition.shortDe}.`;
        case 'found_condition_pending': return en ? `${by}, condition not reported yet.` : `${by}, der Zustand ist noch nicht gemeldet.`;
        case 'false_alarm': return en ? 'False alarm, the matter has been cleared up.' : 'Fehlalarm, die Sache hat sich aufgeklärt.';
        case 'open': return en ? 'The search on the ground was still going on at the end of the flight.' : 'Die Suche am Boden lief bei Flugende noch.';
        default: return en ? 'The result of the ground search is still pending.' : 'Das Ergebnis der Bodensuche steht noch aus.';
    }
}
const FLIGHT = Object.freeze({
    contact: {de: 'Ziel aus der Luft geortet und gemeldet.', en: 'Target located from the air and reported.'},
    unconfirmed_site: {de: 'Eine unbestätigte Stelle gemeldet.', en: 'One unconfirmed spot reported.'},
    nothing: {de: 'Aus der Luft nichts gefunden.', en: 'Nothing found from the air.'}
});
/** Texts for goodbye, report and logbook in one language; all three follow the released messages. */
function texts(state, language = 'de') {
    const en = language === 'en', key = en ? 'en' : 'de', flight = FLIGHT[state.reported][key], result = resultLine(state, en);
    const fresh = current(state.released).filter(m => state.farewellIds?.includes(m.id)).map(m => m.text[key]);
    const thanks = en ? 'Thank you for flying this search.' : 'Danke, dass du die Suche geflogen bist.';
    return {
        farewell: fresh.length ? `${en ? 'There is news from the ground team.' : 'Es gibt noch Nachricht vom Bodenteam.'} ${fresh.join(' ')} ${thanks}`
            : `${thanks} ${en ? 'As it stands:' : 'Der Stand:'} ${result}`,
        report: [flight, result, ...state.released.map(m => m.detail?.[key])].filter(Boolean).join(' '),
        logbook: `${flight} ${result}`
    };
}
const both = (state, field) => ({de: texts(state, 'de')[field], en: texts(state, 'en')[field]});
/** Answer to "any news?": exactly what has been released, nothing about what is still to come. */
function news(state, language = 'de') {
    const en = language === 'en', key = en ? 'en' : 'de', messages = state.released.map(m => ({id: m.id, kind: m.kind, at: m.at, text: m.text[key]}));
    return {messages, text: messages.length ? spoken(state.released)[key] : en ? 'Nothing from the ground team yet.' : 'Vom Bodenteam gibt es noch nichts.'};
}
function project(state) {
    return {schema: VIEW_SCHEMA, phase: state.phase, reported: state.reported, status: status(state), messages: clone(state.released)};
}
return {STATE_SCHEMA, VIEW_SCHEMA, TUNING, CASES, CONDITIONS, INCIDENTS, validateFacts, create, observe, farewell, project, news, texts};
});
