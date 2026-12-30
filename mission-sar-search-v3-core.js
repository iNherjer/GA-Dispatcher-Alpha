// Pure SAR V3 search core (sar-search.v3): free search flight with conversation.
// Input: scenario, previous state, telemetry sample or action. Output: new state, events, private log.
// Everything secret (truth, built place, false leads, hint point) lives in state.hidden or in `log`.
// Only project(), situation() and events may reach UI, voice or AI.
// Interface and tuning notes: docs/SAR Suchkern V3.md. sar-search.v2 stays in mission-sar-search-core.js.
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.MissionSarSearchV3Core = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
'use strict';

const SCHEMA = 'sar-search.v3';
const STATE_SCHEMA = 'sar-search-state.v3';
const VIEW_SCHEMA = 'sar-search-view.v3';

// All start values in one place. Distances NM, times s, speeds kt, heights ft, unless named otherwise.
const TUNING = Object.freeze({
    // Telemetry
    gapSec: 10,                 // longer silence is never bridged
    clockResetSec: 5,           // PC clock set back by more than this: new time base
    maxPlausibleKt: 700,        // faster means slew/teleport
    trackSpacingSec: 2,
    trackKeepSec: 360,          // long enough for a slow, wide circle
    trackKeepOutsideSec: 60,
    pausedSameSpotNm: 0.1,
    positionFreshSec: 10,
    // Position calls
    areaExitMarginNm: 0.1,      // hysteresis at the area edge
    approachBriefNm: 5,
    approachBriefDelaySec: 20,
    leftAreaSec: 30,
    offCourseWindowSec: 90,
    offCourseGrowthNm: 1,
    offCourseAngleDeg: 110,
    offCourseRepeatSec: 240,
    offCourseQuietAfterTakeoffSec: 180,
    offCourseHomeNm: 4,
    evadingMaxSec: 600,
    guidanceFarNm: 10,
    guidanceFarSec: 90,
    guidanceNearSec: 45,
    guidanceSteadySec: 300,     // straight ahead: nothing new to say
    adviceMax: 4,               // sector and altitude advice per flight, spoken lines are scarce
    unsolicitedGapSec: 45,
    conversationHoldMaxSec: 180, // a stuck "talking" flag must not block help
    // Search raster
    gridSize: 30,
    sweepNm: 0.5,
    sweepVisibilityShare: 0.25,
    sweepRate: 0.08,            // one direct pass at 100 kt gives about 85 %
    heightFullFt: 1500,
    heightPoorFt: 4000,
    heightPoorFactor: 0.2,
    levelPartial: 0.25,
    levelThorough: 0.7,
    // Seeing and direct confirmation
    detectionRangeNm: Object.freeze({small: 0.5, medium: 0.8, large: 1.1}),
    visibilityShare: 0.6,
    directAngleDeg: 60,
    directGoodRangeShare: 0.5,
    directGoodMaxKt: 110,
    directGoodVisibilityM: 5000,
    directChanceGood: 0.8,
    directChanceOther: 0.25,
    // Locating
    hitNm: 0.25,
    nearNm: 0.6,
    tightCircleNm: 0.4,
    maxCircleNm: 0.9,           // wider is searching, not circling
    markAccuracyM: 277,
    markLateAccuracyM: 551,
    circleAccuracyM: 308,
    partialCircleAccuracyM: 338,
    fullCircleDeg: 350,
    partialCircleDeg: 250,      // 270 flown, less one coarse sample at each end
    circleSpacingNm: 0.03,
    turnEndedSec: 8,
    turnEndedDeg: 5,
    missRecheckChance: 0.35,    // masks that "nearly" exists only with a target
    maxAttempts: 3,
    // Life of a suspicion
    assumedSightingNm: 0.4,
    overflightNm: 0.25,
    overflightPassedNm: 0.1,
    overflightAnswerSec: 45,
    suspectPromptSec: 90,
    suspectLapseSec: 240,
    suspectLapseTurningSec: 480,
    suspectLapseIgnoredSec: 150, // observer's own suspicion without any reaction by the pilot
    suspectMaxSec: 480,         // repeated vague reports cannot keep one open forever
    turningDeg: 90,
    recognizeRangeShare: 0.7,
    recognizeSec: 3,
    // Observer
    observerAttention: Object.freeze([0.65, 1]),
    observerExposureSec: Object.freeze([6, 14]),
    observerHoldSec: 20,        // the pilot gets the first chance
    observerReportShare: 1.5,
    observerRepeatSec: 180,
    observerMaxReports: 2,
    observerSpotErrorNm: 0.15,
    leadRangeNm: 0.8,
    leadCountChance: Object.freeze([0.4, 0.75]), // below: 0, below: 1, else 2
    // Help
    suggestSec: 120,
    hint1Sec: 210,
    hint2Sec: 330,
    hintEarlyGapSec: 60,
    endQuestionSec: 450,
    endCoverage: 0.6,
    endQuestionRepeatSec: 300,
    endQuestionAreaSec: 660,   // also counts time with open suspicions
    endQuestionAreaRepeatSec: 480,
    endQuestionOpenSec: 60,
    endQuestionOutsideSec: 300,
    // A pilot who never answers and stays away gets a clear end before the landing.
    leftForGoodSec: 180,
    leftForGoodAfterQuestionSec: 75,
    homeboundOutsideSec: 60,    // same steps, but quicker close to home
    homeboundAfterQuestionSec: 45,
    homeboundNm: 6,
    homeboundEdgeNm: 1.5,
    hintRevisitChance: 0.2,
    landmarkNm: 0.5,
    lowerAglFt: 2500,
    lowerAfterSec: 60,
    lowerRepeatSec: 240,
    // Scene, assessment, end
    scenePendingMaxSec: 120,
    assessmentNm: 0.8,
    assessmentSec: 30,
    assessmentPromptSec: 45,
    assessmentMaxSec: 150,
    landedSec: 20,
    landedMaxKt: 35,
    landedMinFlightSec: 300,
    landedHomeNm: 3
});

const SECTORS = Object.freeze(['center', 'n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']);
const CASES = Object.freeze({
    LOCATED: 'target_located',
    WRONG_PLACE: 'target_wrong_place',
    NOT_FOUND: 'target_not_found',
    FALSE_ALARM: 'no_target_nothing',
    FALSE_ALARM_SITE: 'no_target_site_reported'
});
// 1 answer, 2 suspicion/find, 3 area, 4 control centre, 5 help. solicited: not limited by the 45 s gap.
const EVENT_META = Object.freeze({
    ask_direction: [1, true, 20], look_closer: [1, true, 20], end_question: [5, false, 45],
    search_continues: [1, true, 20], already_found: [1, true, 20], site_reported_unconfirmed: [1, true, 30],
    guidance_on: [1, true, 20], guidance_off: [1, true, 20], sector_selected: [1, true, 20], circle_expected: [1, true, 15],
    target_confirmed: [2, true, 60], site_dismissed: [2, true, 45], observer_sighting: [2, false, 15],
    overflight_question: [2, true, 15], suspect_prompt: [2, true, 30], suspect_lapsed: [2, true, 45],
    assessment_prompt: [2, true, 30], search_ended: [2, true, 120],
    approach_brief: [3, false, 45], area_entered: [3, true, 30], area_left: [3, false, 30], off_course: [3, false, 30],
    guidance: [3, true, 15], control_hint: [4, false, 90], suggest_sector: [5, false, 60], lower_request: [5, false, 45]
});

const RAD = Math.PI / 180;
// Plain JSON data only; much faster than a JSON round trip for every sample.
function clone(value) {
    if (Array.isArray(value)) return typeof value[0] === 'number' ? value.slice() : value.map(clone);
    if (!value || typeof value !== 'object') return value;
    const copy = {};
    for (const key of Object.keys(value)) copy[key] = clone(value[key]);
    return copy;
}
const finite = value => typeof value === 'number' && Number.isFinite(value);
const isPoint = p => !!p && finite(p.lat) && finite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;
const round = (value, digits) => Number(value.toFixed(digits)) + 0; // + 0: no negative zero, it would not survive saving
const wrap180 = deg => ((deg + 180) % 360 + 360) % 360 - 180;
const wrap360 = deg => (deg % 360 + 360) % 360;
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const bearing = (from, to) => wrap360(Math.atan2(to.x - from.x, to.y - from.y) / RAD);
const clockOf = relDeg => (Math.round(wrap360(relDeg) / 30) + 11) % 12 + 1;

// Repeatable chance: depends only on the stored seed and a purpose, never on the truth.
function chance(seed, key) {
    let h = 2166136261;
    for (const c of `${seed}|${key}`) h = Math.imul(h ^ c.codePointAt(0), 16777619);
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Local plane around the area centre: x east, y north, in NM.
function toLocal(center, p) {
    return {x: wrap180(p.lon - center.lon) * 60 * Math.cos(center.lat * RAD), y: (p.lat - center.lat) * 60};
}
function toGeo(center, p) {
    return {lat: round(center.lat + p.y / 60, 6), lon: round(wrap180(center.lon + p.x / (60 * Math.cos(center.lat * RAD))), 6)};
}
function distance(a, b) {
    const mid = {lat: (a.lat + b.lat) / 2, lon: a.lon};
    return gap(toLocal(mid, a), toLocal(mid, b));
}
// Centre disc with a third of the radius: all nine sectors have the same size.
function sectorOf(p, radiusNm) {
    return Math.hypot(p.x, p.y) <= radiusNm / 3 ? 'center' : SECTORS[1 + Math.round(bearing({x: 0, y: 0}, p) / 45) % 8];
}
const CELLS = (() => {
    const cells = [], n = TUNING.gridSize;
    for (let row = 0; row < n; row++) for (let col = 0; col < n; col++) {
        const p = {x: (col + 0.5) / n * 2 - 1, y: (row + 0.5) / n * 2 - 1};
        if (Math.hypot(p.x, p.y) <= 1) cells.push({...p, sector: SECTORS.indexOf(sectorOf(p, 1))});
    }
    return cells;
})();
const SECTOR_CENTERS = SECTORS.map((id, i) => {
    const own = CELLS.filter(c => c.sector === i);
    return {x: own.reduce((s, c) => s + c.x, 0) / own.length, y: own.reduce((s, c) => s + c.y, 0) / own.length};
});

function validate(s) {
    if (s?.schema !== SCHEMA || !isPoint(s.center) || !finite(s.radiusNm) || s.radiusNm < 0.5 || s.radiusNm > 5
        || !['incident', 'no_contact'].includes(s.truth)
        || !(typeof s.seed === 'string' && s.seed || finite(s.seed))) return 'sar_v3_scenario_invalid';
    if (s.truth === 'incident') {
        if (!isPoint(s.target) || !s.target.label || !(finite(s.target.detectionRangeNm) && s.target.detectionRangeNm > 0
            || TUNING.detectionRangeNm[s.target.size])) return 'sar_v3_target_invalid';
        if (distance(s.center, s.target) > s.radiusNm) return 'sar_v3_target_outside_area';
    } else if (s.target) return 'sar_v3_unexpected_target';
    if (s.home && !isPoint(s.home)) return 'sar_v3_home_invalid';
    if (s.landmarks && !(Array.isArray(s.landmarks) && s.landmarks.every(l => isPoint(l) && l.name))) return 'sar_v3_landmarks_invalid';
    return null;
}

function createLeads(s) {
    const draw = chance(s.seed, 'leads');
    const count = draw < TUNING.leadCountChance[0] ? 0 : draw < TUNING.leadCountChance[1] ? 1 : 2;
    return Array.from({length: count}, (_, i) => {
        const r = s.radiusNm * 0.9 * Math.sqrt(chance(s.seed, `lead-r-${i}`)), a = 2 * Math.PI * chance(s.seed, `lead-a-${i}`);
        return {id: `lead-${i + 1}`, x: round(r * Math.sin(a), 4), y: round(r * Math.cos(a), 4)};
    });
}
const between = (range, x) => range[0] + (range[1] - range[0]) * x;

function create(s, previous) {
    const error = validate(s);
    if (error) throw new TypeError(error);
    if (previous) {
        if (previous.schema !== STATE_SCHEMA || previous.seed !== String(s.seed)) throw new TypeError('sar_v3_state_mismatch');
        return clone(previous);
    }
    return {
        schema: STATE_SCHEMA, seed: String(s.seed), radiusNm: s.radiusNm, phase: 'approach',
        lastAt: null, paused: true, pos: null, track: [],
        // Active seconds only: pauses and gaps never count.
        flightSec: 0, areaSec: 0, idleSec: 0, outsideSec: 0, groundSec: 0, talkSec: 0,
        inside: false, areaVisited: false, leftAnnounced: false, approachBriefed: false,
        ring: [], offCourseAt: null, evadingUntil: null, guidance: null,
        lastUnsolicitedAt: null, highSec: 0, lowerAt: null,
        coverage: CELLS.map(() => 0), pendingSweepSec: 0,
        sectors: SECTORS.map(() => ({lastSeenAt: null, seenSec: 0, goodSec: 0})),
        suspect: null, suspectCount: 0, reportCount: 0, sites: [],
        hints: [], suggestedAt: null, suggestedSector: null, selectedSector: null, lastHintAt: null,
        endQuestion: null, unanswered: null, nextQuestionAt: null, found: null, assessment: null, ended: null,
        hidden: {
            scene: {status: s.truth === 'incident' ? 'pending' : 'none', pendingSec: 0, target: null, reason: null},
            leads: createLeads(s), seen: {}, hintPoint: null,
            attention: round(between(TUNING.observerAttention, chance(s.seed, 'attention')), 3),
            exposureSec: round(between(TUNING.observerExposureSec, chance(s.seed, 'exposure')), 1)
        }
    };
}

// ---------------------------------------------------------------- one run over a cloned state
function begin(s, previous, at) {
    return {s, state: create(s, previous), at, events: [], log: []};
}
function emit(ctx, type, data = {}) {
    const [priority, solicited, validSec] = EVENT_META[type];
    ctx.events.push({type, at: ctx.at, priority, solicited, validSec, ...data});
}
function mayTalk(ctx) {
    const last = ctx.state.lastUnsolicitedAt;
    return !ctx.quiet && (last === null || ctx.state.flightSec - last >= TUNING.unsolicitedGapSec);
}
function volunteer(ctx, type, data) {
    emit(ctx, type, data);
    ctx.state.lastUnsolicitedAt = ctx.state.flightSec;
}
const longInArea = state => state.areaSec >= (state.nextQuestionAt?.area ?? TUNING.endQuestionAreaSec);
function finish(ctx, extra) {
    const state = ctx.state;
    // A pilot who reports again at once would otherwise never hear the question.
    if (ctx.closedSuspect && state.phase === 'search' && !state.suspect && !state.endQuestion && longInArea(state)) askEnd(ctx, 'time');
    return {state, events: ctx.events, log: ctx.log, satisfied: state.phase === 'return', ...extra};
}

function relative(state, target) {
    const p = state.pos, brg = bearing(p, target), d = gap(p, target);
    const kt = p.gsKts > 25 ? p.gsKts : 95;
    return {distanceNm: round(d, 1), bearingDeg: Math.round(brg) % 360, clock: clockOf(brg - p.hdg), minutes: Math.max(1, Math.round(d / kt * 60))};
}
function guidanceTarget(s, state) {
    const i = SECTORS.indexOf(state.guidance?.to);
    return i < 0 ? {x: 0, y: 0} : {x: SECTOR_CENTERS[i].x * s.radiusNm, y: SECTOR_CENTERS[i].y * s.radiusNm};
}

// The target counts only where it was really built. Pending or missing scenes never confirm anything.
const builtTarget = state => state.hidden.scene.status === 'built' ? state.hidden.scene.target : null;
function visibleRange(rangeNm, pos) {
    const byVisibility = finite(pos.visibilityM) ? pos.visibilityM / 1852 * TUNING.visibilityShare : Infinity;
    return Math.min(rangeNm, byVisibility);
}
const slant = (pos, target) => Math.hypot(gap(pos, target), (finite(pos.aglFt) ? Math.max(0, pos.aglFt) : 0) / 6076.12);

// ---------------------------------------------------------------- track
function remember(state, now, broken) {
    const p = state.pos, last = state.track[state.track.length - 1];
    if (last && !broken && now - last.t < TUNING.trackSpacingSec * 1000) return;
    state.track.push({t: now, x: round(p.x, 4), y: round(p.y, 4), hdg: Math.round(p.hdg), ...(broken ? {gap: true} : {})});
    const keep = (state.inside || state.suspect ? TUNING.trackKeepSec : TUNING.trackKeepOutsideSec) * 1000;
    let drop = 0;
    while (state.track[drop].t < now - keep) drop++;
    if (drop) state.track.splice(0, drop);
}
function positionAt(state, at) {
    if (!state.pos || !finite(at)) return null;
    const points = [...state.track];
    if (finite(state.pos.t) && state.pos.t > (points[points.length - 1]?.t ?? -Infinity)) points.push(state.pos);
    const last = points[points.length - 1];
    if (!last || at < points[0].t) return null;
    if (at >= last.t) return state.paused || at - last.t <= TUNING.positionFreshSec * 1000 ? {x: last.x, y: last.y, hdg: state.pos.hdg} : null;
    let i = points.length - 1;
    while (points[i].t > at) i--;
    const a = points[i], b = points[i + 1];
    if ((b.gap || b.t - a.t > TUNING.gapSec * 1000) && gap(a, b) > TUNING.pausedSameSpotNm) return null;
    const k = (at - a.t) / (b.t - a.t);
    return {x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, hdg: k < 0.5 ? a.hdg : b.hdg};
}

// ---------------------------------------------------------------- circles
function turnProfile(track, from) {
    const path = [];
    for (const p of track) {
        if (p.t < from) continue;
        if (p.gap && path.length && gap(path[path.length - 1], p) > TUNING.pausedSameSpotNm) path.length = 0;
        if (!path.length || gap(path[path.length - 1], p) >= TUNING.circleSpacingNm) path.push(p);
    }
    const legs = [];
    for (let i = 1; i < path.length; i++) {
        const dir = bearing(path[i - 1], path[i]), before = legs[legs.length - 1];
        legs.push({a: path[i - 1], b: path[i], dir, turn: before ? before.turn + wrap180(dir - before.dir) : 0});
    }
    return legs;
}
function fitCircle(points) {
    const n = points.length, mx = points.reduce((s, p) => s + p.x, 0) / n, my = points.reduce((s, p) => s + p.y, 0) / n;
    let uu = 0, uv = 0, vv = 0, uz = 0, vz = 0;
    for (const p of points) {
        const u = p.x - mx, v = p.y - my, z = u * u + v * v;
        uu += u * u; uv += u * v; vv += v * v; uz += u * z; vz += v * z;
    }
    const det = uu * vv - uv * uv;
    const c = det > 1e-12 ? {x: mx + (uz * vv - vz * uv) / det / 2, y: my + (vz * uu - uz * uv) / det / 2} : {x: mx, y: my};
    return {...c, radiusNm: points.reduce((s, p) => s + gap(p, c), 0) / n};
}
function encloses(points, p) {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const a = points[i], b = points[j];
        if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
}
// Directions of n chords span only n - 1 turns; the missing chord is added back.
const turned = (legs, i, j) => j > i ? Math.abs(legs[j].turn - legs[i].turn) * (j - i + 1) / (j - i) : 0;
// Full circle as soon as it closes; three quarters once the turn has ended. Direction and shape do not matter.
function findCircle(legs, now) {
    if (legs.length < 6) return null;
    const end = legs.length - 1;
    const build = (i, j, full) => {
        const points = [legs[i].a, ...legs.slice(i, j + 1).map(leg => leg.b)];
        return {...fitCircle(points), points, full};
    };
    for (let i = end; i >= 0; i--)
        if (turned(legs, i, end) >= TUNING.fullCircleDeg) return build(i, end, true);
    let recent = end;
    while (recent > 0 && now - legs[recent].b.t < TUNING.turnEndedSec * 1000) recent--;
    if (Math.abs(legs[end].turn - legs[recent].turn) >= TUNING.turnEndedDeg) return null;
    let low = 0, high = 0, best = null;
    for (let j = 1; j <= end; j++) {
        for (const i of [low, high]) {
            const turn = turned(legs, i, j);
            if (turn >= TUNING.partialCircleDeg && (!best || turn > best.turn + TUNING.turnEndedDeg)) best = {i, j, turn};
        }
        // Later equal extremes win: straight flight before the turn does not belong to the circle.
        if (legs[j].turn <= legs[low].turn + 2) low = j;
        if (legs[j].turn >= legs[high].turn - 2) high = j;
    }
    return best ? build(best.i, best.j, false) : null;
}
function currentTurn(legs) {
    if (!legs.length) return 0;
    const end = legs[legs.length - 1].turn;
    return Math.max(...legs.map(leg => Math.abs(end - leg.turn)));
}

// ---------------------------------------------------------------- suspicion
function openSuspect(ctx, source, at) {
    const state = ctx.state;
    state.suspectCount++;
    state.endQuestion = null;
    state.suspect = {
        id: `suspect-${state.suspectCount}`, source, mark: null, openedAt: at, stage: 'reported', clock: null, request: null,
        attempts: 0, idleSec: 0, ageSec: 0, prompted: false, overflightAskedSec: null, circleAnnounced: false,
        hidden: {answered: source === 'pilot', object: null, spot: null, closest: null, circleFrom: at, nearCount: 0, wideCount: 0, recognizedSec: 0, fix: null}
    };
    return state.suspect;
}
function setSpot(suspect, spot, own = false) {
    suspect.hidden.spot = spot;
    // Public only when it comes from the pilot's own words; the observer's spot is close to the truth.
    suspect.mark = own && spot ? {x: spot.x, y: spot.y, kind: 'sighting'} : null;
    suspect.hidden.closest = null;
    suspect.overflightAskedSec = null;
}
// Same wording, reason and fields whether the report was right or wrong.
function lookCloser(ctx, request) {
    const {state} = ctx, suspect = state.suspect, key = `look-${state.suspectCount}-${suspect.attempts}-${state.reportCount}`;
    const reasons = ['not_recognized', 'position_needed', 'too_vague'];
    suspect.stage = 'narrowed';
    suspect.request = request || (chance(state.seed, `${key}-request`) < 0.5 ? 'overfly' : 'circle');
    emit(ctx, 'look_closer', {
        suspectId: suspect.id, clock: suspect.clock, request: suspect.request, attempts: suspect.attempts,
        reason: reasons[Math.floor(chance(state.seed, `${key}-reason`) * reasons.length)]
    });
}
function addSite(state, suspect, result, by) {
    const fix = suspect.hidden.fix;
    const site = {
        id: `site-${state.sites.length + 1}`, result, by, source: suspect.source, attempts: suspect.attempts,
        sector: fix && Math.hypot(fix.x, fix.y) <= state.radiusNm ? sectorOf(fix, state.radiusNm) : null,
        ...(fix ? {x: fix.x, y: fix.y, accuracyM: fix.accuracyM} : {})
    };
    state.sites.push(site);
    return site;
}
function closeSuspect(ctx, result, by) {
    const {state} = ctx, suspect = state.suspect, site = addSite(state, suspect, result, by);
    const seen = suspect.hidden.object && state.hidden.seen[suspect.hidden.object];
    if (seen) Object.assign(seen, {quietUntil: state.flightSec + TUNING.observerRepeatSec, sec: 0, readyAt: null});
    state.suspect = null;
    ctx.closedSuspect = true;
    return site;
}
function confirm(ctx, method, accuracyM) {
    const {state} = ctx, target = builtTarget(state), suspect = state.suspect;
    state.found = {
        x: target.x, y: target.y, label: target.label, method, accuracyM, attempts: suspect.attempts,
        firstSeenBy: suspect.source, at: ctx.at
    };
    state.suspect = null;
    state.endQuestion = null;
    state.guidance = null;
    state.phase = 'assessment';
    state.assessment = {sec: 0, totalSec: 0, awaySec: 0, prompted: false, complete: false};
    emit(ctx, 'target_confirmed', {method, label: target.label, position: toGeo(ctx.s.center, target)});
}
function directlyConfirmed(ctx, pos, relDeg, below) {
    const {state} = ctx, target = builtTarget(state);
    if (!target) return false;
    const seenFrom = {...state.pos, x: pos.x, y: pos.y};
    const d = slant(seenFrom, target), range = visibleRange(target.rangeNm, seenFrom);
    const angle = below ? (gap(pos, target) <= TUNING.hitNm ? 0 : 180) : Math.abs(wrap180(bearing(pos, target) - pos.hdg - relDeg));
    const possible = d <= range && angle <= TUNING.directAngleDeg;
    const good = d <= range * TUNING.directGoodRangeShare && target.size !== 'small'
        && !(state.pos.gsKts > TUNING.directGoodMaxKt) && !(state.pos.visibilityM < TUNING.directGoodVisibilityM);
    const yes = possible && chance(state.seed, `direct-${state.reportCount}`) < (good ? TUNING.directChanceGood : TUNING.directChanceOther);
    ctx.log.push({type: 'sighting_check', distanceNm: round(d, 2), rangeNm: round(range, 2), angleDeg: Math.round(angle), possible, good, confirmed: yes});
    return yes;
}
// fix: {x, y, accuracyM, method, circle?}
function evaluateFix(ctx, fix) {
    const {state} = ctx, suspect = state.suspect, h = suspect.hidden;
    const last = ++suspect.attempts >= TUNING.maxAttempts;
    suspect.idleSec = 0;
    suspect.prompted = false;
    h.fix = {x: round(fix.x, 4), y: round(fix.y, 4), accuracyM: fix.accuracyM};
    h.circleFrom = ctx.at;
    setSpot(suspect, {x: h.fix.x, y: h.fix.y});
    suspect.mark = {x: h.fix.x, y: h.fix.y, kind: 'fix'};
    const scenePending = state.hidden.scene.status === 'pending';
    const target = builtTarget(state), d = target ? gap(fix, target) : null;
    const circle = fix.circle, wide = !!circle && circle.radiusNm > TUNING.tightCircleNm;
    const inCircle = !!target && !!circle && !wide && encloses(circle.points, target);
    let result;
    // A wide circle asks for a tighter one; it may still find, but never rules a place out.
    if (wide && (h.wideCount++ === 0 || d === null || d > TUNING.nearNm)) result = last && !scenePending ? 'unclear' : 'wide';
    else if (scenePending) result = 'recheck'; // bounded by scenePendingMaxSec
    else if (target && (d <= TUNING.hitNm && !wide || inCircle)) result = 'hit';
    else if (target && d <= TUNING.nearNm) result = h.recognizedSec >= TUNING.recognizeSec || h.nearCount++ > 0 || last ? 'hit' : 'recheck';
    else if (suspect.attempts === 1 && chance(state.seed, `recheck-${state.suspectCount}`) < TUNING.missRecheckChance) result = 'recheck';
    else result = 'miss';
    ctx.log.push({
        type: 'fix_check', method: fix.method, accuracyM: fix.accuracyM, distanceNm: d === null ? null : round(d, 2),
        radiusNm: circle ? round(circle.radiusNm, 2) : null, attempt: suspect.attempts, scene: state.hidden.scene.status, result
    });
    if (result === 'hit') confirm(ctx, fix.method, fix.accuracyM);
    else if (result === 'wide') lookCloser(ctx, 'tighter_circle');
    else if (result === 'recheck') lookCloser(ctx, 'overfly');
    else if (result === 'unclear') {
        const site = closeSuspect(ctx, 'unclear', 'observer');
        emit(ctx, 'suspect_lapsed', {siteId: site.id, nextSector: suggestSector(ctx)});
    } else {
        const site = closeSuspect(ctx, 'dismissed', 'observer');
        emit(ctx, 'site_dismissed', {siteId: site.id, by: 'observer', nextSector: suggestSector(ctx)});
    }
}

function tickSuspect(ctx, dt) {
    const {state} = ctx, suspect = state.suspect, h = suspect.hidden;
    if (!ctx.quiet) suspect.idleSec += dt;
    suspect.ageSec += dt;
    const target = builtTarget(state);
    if (target && slant(state.pos, target) <= visibleRange(target.rangeNm, state.pos) * TUNING.recognizeRangeShare) h.recognizedSec += dt;
    const legs = turnProfile(state.track, h.circleFrom), circle = findCircle(legs, ctx.at);
    if (circle && circle.radiusNm <= TUNING.maxCircleNm) {
        const method = circle.full ? 'circle' : 'partial_circle';
        return evaluateFix(ctx, {x: circle.x, y: circle.y, method, circle, accuracyM: circle.full ? TUNING.circleAccuracyM : TUNING.partialCircleAccuracyM});
    }
    const turn = currentTurn(legs);
    if (h.spot) {
        const d = gap(state.pos, h.spot);
        if (!h.closest || d < h.closest.d) h.closest = {d, x: state.pos.x, y: state.pos.y};
        // Only the reported spot decides, never the real target. A pilot already circling is left alone.
        else if (suspect.overflightAskedSec === null && turn < TUNING.turningDeg
            && h.closest.d <= TUNING.overflightNm && d > h.closest.d + TUNING.overflightPassedNm) {
            suspect.overflightAskedSec = state.flightSec;
            emit(ctx, 'overflight_question', {suspectId: suspect.id});
            return;
        }
    }
    const lapse = turn >= TUNING.turningDeg ? TUNING.suspectLapseTurningSec : h.answered ? TUNING.suspectLapseSec : TUNING.suspectLapseIgnoredSec;
    if (suspect.idleSec >= lapse || suspect.ageSec >= TUNING.suspectMaxSec && turn < TUNING.turningDeg) {
        const site = closeSuspect(ctx, 'unclear', 'timeout');
        emit(ctx, 'suspect_lapsed', {siteId: site.id, nextSector: suggestSector(ctx)});
    } else if (!suspect.prompted && suspect.idleSec >= TUNING.suspectPromptSec && turn < TUNING.turningDeg) {
        suspect.prompted = true;
        emit(ctx, 'suspect_prompt', {suspectId: suspect.id, clock: suspect.clock, request: suspect.request});
    }
}

// The observer may notice the target or a false lead first, but only as a suspicion.
function tickObserver(ctx, dt) {
    const {state} = ctx, hidden = state.hidden, target = builtTarget(state);
    const objects = [...(target ? [{id: 'target', x: target.x, y: target.y, rangeNm: target.rangeNm}] : []),
        ...hidden.leads.map(lead => ({...lead, rangeNm: TUNING.leadRangeNm}))];
    for (const object of objects) {
        const seen = hidden.seen[object.id] ||= {sec: 0, readyAt: null, reports: 0, quietUntil: 0};
        if (seen.reports >= TUNING.observerMaxReports || state.flightSec < seen.quietUntil) continue;
        const d = slant(state.pos, object), range = visibleRange(object.rangeNm, state.pos) * hidden.attention;
        if (d <= range) seen.sec += dt;
        if (seen.sec >= hidden.exposureSec && seen.readyAt === null) seen.readyAt = state.flightSec + TUNING.observerHoldSec;
        if (seen.readyAt === null || state.flightSec < seen.readyAt || d > range * TUNING.observerReportShare || !mayTalk(ctx)) continue;
        if (state.sites.some(site => finite(site.x) && site.result !== 'unclear' && gap(site, object) <= TUNING.hitNm)) continue;
        seen.reports++;
        const suspect = openSuspect(ctx, 'observer', ctx.at), n = state.suspectCount;
        const a = 2 * Math.PI * chance(state.seed, `spot-a-${n}`), r = TUNING.observerSpotErrorNm * chance(state.seed, `spot-r-${n}`);
        suspect.hidden.object = object.id;
        suspect.stage = 'narrowed';
        suspect.clock = clockOf(bearing(state.pos, object) - state.pos.hdg);
        suspect.request = chance(state.seed, `observer-request-${n}`) < 0.5 ? 'overfly' : 'circle';
        setSpot(suspect, {x: object.x + r * Math.sin(a), y: object.y + r * Math.cos(a)});
        volunteer(ctx, 'observer_sighting', {suspectId: suspect.id, clock: suspect.clock, request: suspect.request});
        ctx.log.push({type: 'observer_sighting', object: object.id, distanceNm: round(d, 2)});
        return;
    }
}

// ---------------------------------------------------------------- coverage
const found = exposure => 1 - Math.exp(-exposure / 1000);
function sweep(ctx, dt) {
    const {s, state} = ctx, pos = state.pos;
    state.pendingSweepSec += dt;
    if (state.pendingSweepSec < 1) return;
    const seconds = state.pendingSweepSec;
    state.pendingSweepSec = 0;
    const agl = finite(pos.aglFt) ? pos.aglFt : TUNING.heightFullFt;
    const height = Math.max(TUNING.heightPoorFactor, Math.min(1, 1 - (agl - TUNING.heightFullFt)
        / (TUNING.heightPoorFt - TUNING.heightFullFt) * (1 - TUNING.heightPoorFactor)));
    const reach = Math.min(TUNING.sweepNm, finite(pos.visibilityM) ? pos.visibilityM / 1852 * TUNING.sweepVisibilityShare : Infinity);
    if (!(reach > 0)) return;
    const touched = new Set();
    CELLS.forEach((cell, i) => {
        const d = Math.hypot(cell.x * s.radiusNm - pos.x, cell.y * s.radiusNm - pos.y) / reach;
        if (d >= 1) return;
        state.coverage[i] = Math.min(5000, state.coverage[i] + Math.round(1000 * TUNING.sweepRate * seconds * height * (1 - d * d)));
        touched.add(cell.sector);
    });
    for (const i of touched) {
        const sector = state.sectors[i];
        sector.lastSeenAt = round(state.flightSec, 1);
        sector.seenSec = round(sector.seenSec + seconds, 1);
        if (height >= 0.7 && reach >= TUNING.sweepNm * 0.7) sector.goodSec = round(sector.goodSec + seconds, 1);
    }
}
function sectorCoverage(state) {
    const sum = SECTORS.map(() => 0), count = SECTORS.map(() => 0);
    CELLS.forEach((cell, i) => { sum[cell.sector] += found(state.coverage[i]); count[cell.sector]++; });
    return sum.map((v, i) => v / count[i]);
}
const totalCoverage = state => state.coverage.reduce((sum, v) => sum + found(v), 0) / CELLS.length;
const levelOf = share => share >= TUNING.levelThorough ? 'thorough' : share >= TUNING.levelPartial ? 'partial' : 'none';
// Most worthwhile open sector: little searched and not far away. Never depends on the target.
function suggestSector(ctx) {
    const {s, state} = ctx, cover = sectorCoverage(state);
    let best = 0, bestScore = Infinity;
    cover.forEach((share, i) => {
        const center = {x: SECTOR_CENTERS[i].x * s.radiusNm, y: SECTOR_CENTERS[i].y * s.radiusNm};
        const score = share + 0.15 * gap(state.pos, center) / s.radiusNm;
        if (score < bestScore) { best = i; bestScore = score; }
    });
    state.suggestedSector = SECTORS[best];
    state.suggestedAt = state.idleSec;
    return SECTORS[best];
}

// ---------------------------------------------------------------- help
function hintPoint(ctx) {
    const {s, state} = ctx, hidden = state.hidden;
    if (builtTarget(state)) return builtTarget(state);
    if (hidden.scene.status === 'pending') return toLocal(s.center, s.target);
    if (hidden.hintPoint) return hidden.hintPoint;
    const cover = sectorCoverage(state), all = SECTORS.map((_, i) => i);
    const open = all.filter(i => levelOf(cover[i]) !== 'thorough'), done = all.filter(i => !open.includes(i));
    const pool = !open.length || done.length && chance(state.seed, 'hint-revisit') < TUNING.hintRevisitChance ? done : open;
    const sector = pool[Math.floor(chance(state.seed, 'hint-sector') * pool.length)];
    const cells = CELLS.filter(c => c.sector === sector), cell = cells[Math.floor(chance(state.seed, 'hint-cell') * cells.length)];
    return {x: cell.x * s.radiusNm, y: cell.y * s.radiusNm};
}
function giveHint(ctx) {
    const {s, state} = ctx, p = hintPoint(ctx), number = state.hints.length + 1;
    state.hidden.hintPoint = {x: p.x, y: p.y};
    const sector = sectorOf(p, s.radiusNm), i = SECTORS.indexOf(sector);
    const hint = {number, sector, confirmed: false, revisit: levelOf(sectorCoverage(state)[i]) === 'thorough'};
    if (number === 2) {
        const center = {x: SECTOR_CENTERS[i].x * s.radiusNm, y: SECTOR_CENTERS[i].y * s.radiusNm};
        hint.part = SECTORS[1 + 2 * (Math.round(bearing(center, p) / 90) % 4)];
        const near = (s.landmarks || []).map(l => ({name: l.name, d: gap(toLocal(s.center, l), p)}))
            .filter(l => l.d <= TUNING.landmarkNm).sort((a, b) => a.d - b.d)[0];
        hint.landmark = near ? near.name : null;
    }
    state.hints.push(hint);
    state.lastHintAt = state.idleSec;
    volunteer(ctx, 'control_hint', {...hint});
}
function askEnd(ctx, reason) {
    const state = ctx.state;
    state.endQuestion = {reason, askedAt: round(state.flightSec, 1)};
    state.unanswered = {askedAt: state.endQuestion.askedAt};
    state.nextQuestionAt = {idle: state.idleSec + TUNING.endQuestionRepeatSec, outside: state.outsideSec + TUNING.endQuestionRepeatSec,
        area: state.areaSec + TUNING.endQuestionAreaRepeatSec};
    if (reason === 'pilot') emit(ctx, 'end_question', {reason, solicited: true, priority: 1});
    else volunteer(ctx, 'end_question', {reason});
}
function tickHelp(ctx) {
    const state = ctx.state, idle = state.idleSec;
    if (!mayTalk(ctx) || state.endQuestion) return;
    const covered = totalCoverage(state) >= TUNING.endCoverage;
    const sinceHint = state.lastHintAt === null ? Infinity : idle - state.lastHintAt;
    const questionDue = state.nextQuestionAt === null || idle >= state.nextQuestionAt.idle;
    if (longInArea(state) || idle >= TUNING.endQuestionSec && questionDue) return askEnd(ctx, 'time');
    if (state.hints.length < 2) {
        const due = state.hints.length ? TUNING.hint2Sec : TUNING.hint1Sec;
        if (idle >= due || covered && sinceHint >= TUNING.hintEarlyGapSec) return giveHint(ctx);
    } else if (covered && questionDue && sinceHint >= TUNING.hintEarlyGapSec) return askEnd(ctx, 'coverage');
    if ((state.adviceCount || 0) >= TUNING.adviceMax) return;
    if (idle >= TUNING.suggestSec && idle - Math.max(state.suggestedAt ?? -Infinity, state.lastHintAt ?? -Infinity) >= TUNING.suggestSec) {
        const sector = suggestSector(ctx);
        state.adviceCount = (state.adviceCount || 0) + 1;
        return volunteer(ctx, 'suggest_sector', {sector, level: levelOf(sectorCoverage(state)[SECTORS.indexOf(sector)])});
    }
    if (state.highSec >= TUNING.lowerAfterSec && (state.lowerAt === null || state.flightSec - state.lowerAt >= TUNING.lowerRepeatSec)) {
        state.lowerAt = state.flightSec;
        state.adviceCount = (state.adviceCount || 0) + 1;
        volunteer(ctx, 'lower_request');
    }
}

// ---------------------------------------------------------------- where are we
function tickPosition(ctx, dt, sample) {
    const {s, state} = ctx, pos = state.pos, d = Math.hypot(pos.x, pos.y), before = state.inside;
    state.inside = d <= s.radiusNm + (before ? TUNING.areaExitMarginNm : 0);
    if (state.evadingUntil !== null && (state.inside || state.flightSec >= state.evadingUntil)) state.evadingUntil = null;
    if (state.inside) {
        state.outsideSec = 0;
        const first = !state.areaVisited;
        if (first || state.leftAnnounced) {
            state.areaVisited = true;
            state.leftAnnounced = false;
            state.approachBriefed = true;
            if (state.phase === 'approach') state.phase = 'search';
            if (state.guidance?.to === 'area') state.guidance = null;
            volunteer(ctx, 'area_entered', {first, sector: sectorOf(pos, s.radiusNm)});
        }
        state.ring = [];
    } else {
        state.outsideSec += dt;
        const last = state.ring[state.ring.length - 1];
        if (!last || state.flightSec - last.f >= 10) state.ring.push({f: round(state.flightSec, 1), d: round(d, 2)});
        while (state.ring.length > 1 && state.flightSec - state.ring[1].f >= TUNING.offCourseWindowSec) state.ring.shift();
    }
    if (state.guidance) {
        const target = guidanceTarget(s, state), away = gap(pos, target);
        if (state.guidance.to !== 'area' && sectorOf(pos, s.radiusNm) === state.guidance.to && state.inside) state.guidance = null;
        else if (state.flightSec >= (relative(state, target).clock === 12 ? Math.max(state.guidance.nextAt, state.guidance.steadyAt ?? 0) : state.guidance.nextAt) && !ctx.quiet) {
            state.guidance.nextAt = state.flightSec + (away > TUNING.guidanceFarNm ? TUNING.guidanceFarSec : TUNING.guidanceNearSec);
            state.guidance.steadyAt = state.flightSec + TUNING.guidanceSteadySec;
            emit(ctx, 'guidance', {to: state.guidance.to, ...relative(state, target)});
            return;
        }
    }
    if (state.inside || state.evadingUntil !== null) return;
    // The question stayed open, nobody answered and nobody came back: finish instead of asking forever.
    if (state.unanswered && state.areaVisited && !state.guidance && !ctx.quiet && !state.suspect) {
        const near = s.home && distance(s.home, sample) <= TUNING.homeboundNm && d - s.radiusNm >= TUNING.homeboundEdgeNm;
        if (state.outsideSec >= (near ? TUNING.homeboundOutsideSec : TUNING.leftForGoodSec)
            && state.flightSec - state.unanswered.askedAt >= (near ? TUNING.homeboundAfterQuestionSec : TUNING.leftForGoodAfterQuestionSec)) return end(ctx, 'left_area');
    }
    if (!mayTalk(ctx)) return;
    const back = {x: 0, y: 0};
    if (!state.approachBriefed && state.flightSec >= TUNING.approachBriefDelaySec && d - s.radiusNm <= TUNING.approachBriefNm) {
        state.approachBriefed = true;
        return volunteer(ctx, 'approach_brief', relative(state, back));
    }
    if (state.areaVisited && !state.leftAnnounced && state.outsideSec >= TUNING.leftAreaSec) {
        state.leftAnnounced = true;
        state.offCourseAt = state.flightSec;
        return volunteer(ctx, 'area_left', relative(state, back));
    }
    const homeNm = s.home ? distance(s.home, sample) : Infinity, home = homeNm <= TUNING.offCourseHomeNm;
    const homebound = homeNm <= TUNING.homeboundNm && d - s.radiusNm >= TUNING.homeboundEdgeNm;
    if (state.areaVisited && !state.endQuestion && !state.suspect
        && state.outsideSec >= (homebound && !state.unanswered ? TUNING.homeboundOutsideSec
            : Math.max(TUNING.endQuestionOutsideSec, state.nextQuestionAt?.outside ?? 0))) return askEnd(ctx, 'left_area');
    const ring = state.ring, covers = state.flightSec - ring[0].f >= TUNING.offCourseWindowSec;
    if (covers && !home && !state.suspect && state.flightSec >= TUNING.offCourseQuietAfterTakeoffSec && d - ring[0].d >= TUNING.offCourseGrowthNm
        && Math.abs(wrap180(bearing(pos, back) - pos.dir)) >= TUNING.offCourseAngleDeg
        && (state.offCourseAt === null || state.flightSec - state.offCourseAt >= TUNING.offCourseRepeatSec)) {
        state.offCourseAt = state.flightSec;
        volunteer(ctx, 'off_course', relative(state, back));
    }
}

// ---------------------------------------------------------------- assessment and end
function tickAssessment(ctx, dt) {
    const state = ctx.state, a = state.assessment;
    a.totalSec += dt;
    if (gap(state.pos, state.found) <= TUNING.assessmentNm) { a.sec += dt; a.awaySec = 0; } else a.awaySec += dt;
    a.complete = a.sec >= TUNING.assessmentSec;
    if (a.complete || a.totalSec >= TUNING.assessmentMaxSec) end(ctx, 'found');
    else if (!a.prompted && a.awaySec >= TUNING.assessmentPromptSec && !ctx.quiet) {
        a.prompted = true;
        emit(ctx, 'assessment_prompt', relative(state, state.found));
    }
}
function classify(state) {
    const target = builtTarget(state), reported = state.sites.filter(site => site.result === 'reported_unconfirmed');
    // An insisted site at the real place counts, e.g. when the scene was confirmed late.
    if (state.found || target && reported.some(site => gap(site, target) <= TUNING.hitNm)) return CASES.LOCATED;
    if (target) return reported.length ? CASES.WRONG_PLACE : CASES.NOT_FOUND;
    return reported.length ? CASES.FALSE_ALARM_SITE : CASES.FALSE_ALARM;
}
function end(ctx, reason) {
    const {s, state} = ctx;
    if (state.suspect) closeSuspect(ctx, 'unclear', 'search_ended');
    // A scene never confirmed is treated as missing, so the story matches what was really there.
    if (state.hidden.scene.status === 'pending') Object.assign(state.hidden.scene, {status: 'missing', reason: 'not_reported'});
    const target = builtTarget(state), cover = sectorCoverage(state), reported = state.sites.filter(site => site.result === 'reported_unconfirmed');
    state.phase = 'return';
    state.guidance = null;
    state.endQuestion = null;
    state.unanswered = null;
    state.ended = {
        reason, at: ctx.at, areaVisited: state.areaVisited,
        reported: state.found ? 'contact' : reported.length ? 'unconfirmed_site' : 'nothing'
    };
    state.hidden.outcome = {
        case: classify(state), targetPresent: !!target, scene: state.hidden.scene.status, method: state.found?.method || null,
        accuracyM: state.found?.accuracyM || null, attempts: state.found?.attempts || 0, assessmentComplete: !!state.assessment?.complete,
        searchSec: Math.round(state.areaSec), coverage: round(totalCoverage(state), 2),
        targetPosition: target ? toGeo(s.center, target) : null,
        targetSectorCoverage: target ? round(cover[SECTORS.indexOf(sectorOf(target, s.radiusNm))], 2) : null,
        reportedSites: reported.map(site => ({id: site.id, ...toGeo(s.center, site), targetDistanceNm: target ? round(gap(site, target), 2) : null}))
    };
    state.track = [];
    state.ring = [];
    ctx.log.push({type: 'outcome', ...state.hidden.outcome});
    emit(ctx, 'search_ended', {reason, reported: state.ended.reported});
}

function pauseClock(state) {
    state.lastAt = null;
    state.paused = true;
}
/** Known interruption (sim pause, disconnect): nothing is lost, nothing keeps running. */
function pause(s, previous) {
    const state = create(s, previous);
    pauseClock(state);
    return state;
}

/** One telemetry sample. facts.conversationActive holds unsolicited speech and the help clock. */
function observe(s, previous, sample, now = sample?.observedAt, facts = {}) {
    const ctx = begin(s, previous, now), state = ctx.state;
    if (!finite(now)) return finish(ctx);
    if (!isPoint(sample) || sample.simPaused || sample.inMenuOrMap) { pauseClock(state); return finish(ctx); }
    const previousPos = state.pos;
    if (previousPos && now <= previousPos.t) {
        if (previousPos.t - now <= TUNING.clockResetSec * 1000) return finish(ctx); // late or duplicate packet
        state.track = [];
        pauseClock(state);
        if (state.suspect) { state.suspect.openedAt = now; state.suspect.hidden.circleFrom = now; }
    }
    const p = toLocal(s.center, sample);
    let dt = state.lastAt === null ? 0 : (now - state.lastAt) / 1000;
    const moved = previousPos ? gap(previousPos, p) : 0, sinceLast = previousPos ? (now - previousPos.t) / 1000 : 0;
    const jumped = !!previousPos && dt > 0 && moved > 0.2 && moved / dt * 3600 > TUNING.maxPlausibleKt;
    const broken = jumped || dt > TUNING.gapSec || !!previousPos && state.lastAt === null && moved > TUNING.pausedSameSpotNm;
    if (dt > TUNING.gapSec || jumped) dt = 0;
    const dir = !broken && moved > 0.005 ? bearing(previousPos, p) : previousPos?.dir;
    const hdg = finite(sample.hdg) ? wrap360(sample.hdg) : dir ?? 0;
    state.pos = {
        ...p, t: now, hdg, dir: dir ?? hdg,
        gsKts: finite(sample.gsKts) ? sample.gsKts : dt > 0 && sinceLast > 0 ? moved / sinceLast * 3600 : previousPos?.gsKts ?? 0,
        ...(finite(sample.aglFt) ? {aglFt: sample.aglFt} : {}), ...(finite(sample.visibilityM) ? {visibilityM: sample.visibilityM} : {})
    };
    state.lastAt = now;
    state.paused = false;
    if (state.phase === 'return') return finish(ctx);

    if (sample.onGround !== false) {
        // Landing ends an unanswered search, so a silent pilot never hangs. Touch-and-go and fuel stops do not.
        const home = !s.home || distance(s.home, sample) <= TUNING.landedHomeNm;
        state.groundSec = state.pos.gsKts <= TUNING.landedMaxKt ? state.groundSec + dt : 0;
        if (home && state.groundSec >= TUNING.landedSec && state.flightSec >= TUNING.landedMinFlightSec) end(ctx, 'landed');
        return finish(ctx);
    }
    state.groundSec = 0;
    if (broken) state.ring = [];
    state.flightSec += dt;
    remember(state, now, broken);
    state.talkSec = facts.conversationActive ? state.talkSec + dt : 0;
    ctx.quiet = !!facts.conversationActive && state.talkSec < TUNING.conversationHoldMaxSec;
    if (state.endQuestion && !ctx.quiet && state.flightSec - state.endQuestion.askedAt >= TUNING.endQuestionOpenSec) state.endQuestion = null;

    if (state.phase === 'assessment') { tickAssessment(ctx, dt); return finish(ctx); }
    tickPosition(ctx, dt, sample);
    if (state.phase === 'return') return finish(ctx);
    if (state.phase === 'approach' && !state.suspect) return finish(ctx);
    if (state.inside) {
        state.areaSec += dt;
        sweep(ctx, dt);
        const scene = state.hidden.scene;
        if (scene.status === 'pending' && (scene.pendingSec += dt) >= TUNING.scenePendingMaxSec) {
            Object.assign(scene, {status: 'missing', reason: 'timeout'});
            ctx.log.push({type: 'scene', status: 'missing', reason: 'timeout'});
        }
    }
    if (state.suspect) tickSuspect(ctx, dt);
    else if (state.inside) {
        if (!ctx.quiet) state.idleSec += dt;
        state.highSec = state.pos.aglFt > TUNING.lowerAglFt ? state.highSec + dt : 0;
        tickObserver(ctx, dt);
        if (!state.suspect) tickHelp(ctx);
    }
    return finish(ctx);
}

// ---------------------------------------------------------------- scene input from S0
/**
 * Result of building the scene, any time and repeatedly until the find:
 * {status:'built', lat, lon, altFt?, typeId?, label?, size?, detectionRangeNm?, placement?} or {status:'missing', reason?}.
 * 'built' means checked: object exists, place and height were read back.
 */
function setScene(s, previous, report, now) {
    const ctx = begin(s, previous, now), state = ctx.state, planned = s.target;
    const reject = reason => finish(ctx, {accepted: false, reason});
    if (s.truth !== 'incident') return reject('scene_not_expected');
    if (state.found || state.phase === 'return') return reject('scene_already_settled');
    if (!['built', 'missing'].includes(report?.status)) return reject('scene_report_invalid');
    if (report.status === 'built' && !isPoint(report)) return reject('scene_report_invalid');
    const scene = state.hidden.scene, p = report.status === 'built' ? toLocal(s.center, report) : null;
    if (p && Math.hypot(p.x, p.y) <= s.radiusNm) {
        const size = report.size || planned.size || null;
        const range = [report.detectionRangeNm, TUNING.detectionRangeNm[report.size], planned.detectionRangeNm, TUNING.detectionRangeNm[planned.size]]
            .find(value => finite(value) && value > 0);
        if (scene.target && gap(scene.target, p) > TUNING.hitNm) delete state.hidden.seen.target;
        Object.assign(scene, {status: 'built', reason: null, target: {
            x: round(p.x, 5), y: round(p.y, 5), altFt: finite(report.altFt) ? report.altFt : null, rangeNm: range, size,
            typeId: report.typeId || planned.typeId || null, label: report.label || planned.label, placement: report.placement || 'main'
        }});
    } else Object.assign(scene, {status: 'missing', target: null, reason: p ? 'outside_area' : report.reason || 'build_failed'});
    ctx.log.push({type: 'scene', status: scene.status, reason: scene.reason, placement: scene.target?.placement || null});
    return finish(ctx, {accepted: true, reason: null});
}

// ---------------------------------------------------------------- pilot actions
const SIDES = Object.freeze({ahead: 0, right_ahead: 45, right: 90, right_behind: 135, behind: 180, left_behind: -135, left: -90, left_ahead: -45});
function relativeBearing(action) {
    if (finite(action.relativeDeg)) return wrap180(action.relativeDeg);
    if (Number.isInteger(action.clock) && action.clock >= 1 && action.clock <= 12) return wrap180(action.clock * 30);
    return Object.hasOwn(SIDES, action.side || '') ? SIDES[action.side] : null;
}
const ACTIONS = {
    /** "Ich sehe etwas": clock, side or relativeDeg; below:true for "unter uns"; optional distanceNm. */
    report_sighting(ctx, action) {
        const {state} = ctx, at = finite(action.speechStartAt) ? action.speechStartAt : ctx.at;
        const pos = positionAt(state, at) || positionAt(state, ctx.at);
        if (!pos) return 'position_unavailable';
        const rel = relativeBearing(action), below = action.below === true && rel === null;
        const suspect = state.suspect || openSuspect(ctx, 'pilot', Math.min(at, ctx.at));
        state.reportCount++;
        suspect.idleSec = 0;
        suspect.prompted = false;
        if (rel === null && !below) {
            if (suspect.stage === 'reported') emit(ctx, 'ask_direction', {suspectId: suspect.id});
            else lookCloser(ctx);
            return null;
        }
        suspect.clock = below ? null : clockOf(rel);
        const brg = (pos.hdg + (rel || 0)) * RAD, d = finite(action.distanceNm) && action.distanceNm > 0 ? Math.min(action.distanceNm, 3) : TUNING.assumedSightingNm;
        setSpot(suspect, below ? null : {x: pos.x + d * Math.sin(brg), y: pos.y + d * Math.cos(brg)}, true);
        if (directlyConfirmed(ctx, pos, rel || 0, below)) confirm(ctx, 'direct', 0);
        else lookCloser(ctx);
        return null;
    },
    /** "Jetzt drüber": position at the beginning of the words or the button press. */
    mark_position(ctx, action) {
        const {state} = ctx, exact = finite(action.speechStartAt);
        const pos = positionAt(state, exact ? action.speechStartAt : ctx.at);
        if (!pos) return 'position_unavailable';
        if (!state.suspect) openSuspect(ctx, 'pilot', ctx.at);
        evaluateFix(ctx, {x: pos.x, y: pos.y, method: 'mark', accuracyM: exact ? TUNING.markAccuracyM : TUNING.markLateAccuracyM});
        return null;
    },
    answer_overflight(ctx, action) {
        const suspect = ctx.state.suspect, closest = suspect?.hidden.closest;
        if (!closest || suspect.overflightAskedSec === null
            || ctx.state.flightSec - suspect.overflightAskedSec > TUNING.overflightAnswerSec) return 'no_open_question';
        suspect.idleSec = 0;
        if (action.value === true) evaluateFix(ctx, {x: closest.x, y: closest.y, method: 'overflight', accuracyM: TUNING.markLateAccuracyM});
        else if (action.value === false) { suspect.overflightAskedSec = -1e9; lookCloser(ctx); }
        else return 'answer_invalid';
        return null;
    },
    announce_circle(ctx) {
        if (!positionAt(ctx.state, ctx.at)) return 'position_unavailable';
        const suspect = ctx.state.suspect || openSuspect(ctx, 'pilot', ctx.at);
        Object.assign(suspect, {idleSec: 0, prompted: false, circleAnnounced: true});
        emit(ctx, 'circle_expected', {suspectId: suspect.id});
        return null;
    },
    dismiss_suspect(ctx) {
        if (!ctx.state.suspect) return 'no_open_suspect';
        const site = closeSuspect(ctx, 'dismissed', 'pilot');
        emit(ctx, 'site_dismissed', {siteId: site.id, by: 'pilot', nextSector: suggestSector(ctx)});
        return null;
    },
    /** The pilot insists on a located place: goes to the control centre as unconfirmed. */
    insist_site(ctx, action) {
        const {state} = ctx;
        if (state.suspect?.hidden.fix && !action.siteId) closeSuspect(ctx, 'unclear', 'pilot');
        const site = action.siteId ? state.sites.find(x => x.id === action.siteId) : [...state.sites].reverse().find(x => finite(x.x));
        if (!site) return 'no_such_site';
        if (!finite(site.x)) return 'site_position_missing';
        if (site.result === 'reported_unconfirmed') return 'site_already_reported';
        site.result = 'reported_unconfirmed';
        emit(ctx, 'site_reported_unconfirmed', {siteId: site.id, sector: site.sector});
        return null;
    },
    set_guidance(ctx, action) {
        const {s, state} = ctx;
        if (action.value === false) { state.guidance = null; emit(ctx, 'guidance_off'); return null; }
        if (!state.pos) return 'position_unavailable';
        const to = action.sector || (state.inside ? state.selectedSector || state.suggestedSector || suggestSector(ctx) : 'area');
        if (to !== 'area' && !SECTORS.includes(to)) return 'sector_invalid';
        state.guidance = {to, nextAt: state.flightSec + TUNING.guidanceNearSec, steadyAt: state.flightSec + TUNING.guidanceSteadySec};
        state.evadingUntil = null;
        emit(ctx, 'guidance_on', {to, ...relative(state, guidanceTarget(s, state))});
        return null;
    },
    set_evading(ctx, action) {
        ctx.state.evadingUntil = action.value === false ? null : ctx.state.flightSec + TUNING.evadingMaxSec;
        if (action.value !== false) ctx.state.guidance = null;
        return null;
    },
    select_sector(ctx, action) {
        if (!SECTORS.includes(action.sector)) return 'sector_invalid';
        ctx.state.selectedSector = action.sector;
        emit(ctx, 'sector_selected', {sector: action.sector});
        return null;
    },
    /** Asks first. confirmed:true only for a button that already asked. */
    end_search(ctx, action) {
        if (action.confirmed === true) end(ctx, ctx.state.found ? 'found' : 'pilot');
        else askEnd(ctx, 'pilot');
        return null;
    },
    answer_end(ctx, action) {
        if (!ctx.state.endQuestion) return 'no_open_question';
        if (action.value === true) end(ctx, ctx.state.found ? 'found' : 'pilot');
        else if (action.value === false) { ctx.state.endQuestion = null; emit(ctx, 'search_continues', {nextSector: ctx.state.pos ? suggestSector(ctx) : null}); }
        else return 'answer_invalid';
        return null;
    }
};
const NEEDS_FLIGHT = new Set(['report_sighting', 'mark_position', 'announce_circle', 'answer_overflight']);
const LOCKED_AFTER_FIND = new Set([...NEEDS_FLIGHT, 'dismiss_suspect', 'insist_site', 'select_sector', 'set_guidance', 'set_evading']);

/** One pilot action {type, at, ...}. A rejected action leaves the state unchanged. */
function act(s, previous, action, now = action?.at) {
    const ctx = begin(s, previous, now), state = ctx.state;
    const reject = reason => ({state: create(s, previous), events: [], log: [], satisfied: state.phase === 'return', accepted: false, reason});
    if (!Object.hasOwn(ACTIONS, action?.type || '') || !finite(now)) return reject('action_invalid');
    if (state.phase === 'return') return reject('search_ended');
    if (state.found && LOCKED_AFTER_FIND.has(action.type)) { emit(ctx, 'already_found'); return finish(ctx, {accepted: true, reason: null}); }
    if (NEEDS_FLIGHT.has(action.type) && (!state.flightSec || state.groundSec > 0)) return reject('not_airborne');
    if (state.suspect && NEEDS_FLIGHT.has(action.type)) state.suspect.hidden.answered = true;
    state.unanswered = null; // the pilot is taking part again
    const reason = ACTIONS[action.type](ctx, action);
    return reason ? reject(reason) : finish(ctx, {accepted: true, reason: null});
}

// ---------------------------------------------------------------- public views
/** "Wo sind wir, wo ist das Gebiet?" Works at any time once a position is known. */
function situation(s, state) {
    if (!state.pos) return null;
    const next = SECTORS.includes(state.guidance?.to) ? state.guidance.to : state.selectedSector || state.suggestedSector;
    const i = SECTORS.indexOf(next);
    return {
        inArea: state.inside, sector: state.inside ? sectorOf(state.pos, s.radiusNm) : null,
        areaCenter: relative(state, {x: 0, y: 0}), edgeDistanceNm: round(Math.max(0, Math.hypot(state.pos.x, state.pos.y) - s.radiusNm), 1),
        nextSector: i < 0 ? null : {sector: next, ...relative(state, {x: SECTOR_CENTERS[i].x * s.radiusNm, y: SECTOR_CENTERS[i].y * s.radiusNm})}
    };
}
/** Everything UI, voice and AI may know. Built field by field; hidden values are never copied. */
function project(s, state) {
    const cover = sectorCoverage(state), suspect = state.suspect, foundPosition = state.found && toGeo(s.center, state.found);
    return {
        schema: VIEW_SCHEMA, phase: suspect ? 'suspect' : state.phase,
        area: {center: {lat: s.center.lat, lon: s.center.lon}, radiusNm: s.radiusNm},
        situation: situation(s, state),
        sectors: SECTORS.map((id, i) => ({
            id, level: levelOf(cover[i]), coverage: round(cover[i], 2),
            quality: state.sectors[i].seenSec ? (state.sectors[i].goodSec / state.sectors[i].seenSec >= 0.5 ? 'good' : 'limited') : null,
            lastSeenAgoSec: state.sectors[i].lastSeenAt === null ? null : Math.round(state.flightSec - state.sectors[i].lastSeenAt),
            siteIds: state.sites.filter(site => site.sector === id).map(site => site.id)
        })),
        searchSec: Math.round(state.areaSec), idleSec: Math.round(state.idleSec),
        suspect: suspect && {
            id: suspect.id, source: suspect.source, stage: suspect.stage, clock: suspect.clock, request: suspect.request, attempts: suspect.attempts,
            circleAnnounced: suspect.circleAnnounced,
            mark: suspect.mark ? {kind: suspect.mark.kind, position: toGeo(s.center, suspect.mark)} : null,
            overflightQuestionOpen: suspect.overflightAskedSec !== null && state.flightSec - suspect.overflightAskedSec <= TUNING.overflightAnswerSec
        },
        sites: state.sites.map(site => ({
            id: site.id, result: site.result, by: site.by, source: site.source, sector: site.sector,
            position: finite(site.x) ? toGeo(s.center, site) : null
        })),
        hints: state.hints.map(hint => ({...hint})),
        suggestedSector: state.suggestedSector, selectedSector: state.selectedSector,
        guidance: state.guidance ? state.guidance.to : null, evading: state.evadingUntil !== null,
        endQuestion: state.endQuestion ? state.endQuestion.reason : null,
        found: state.found && {label: state.found.label, method: state.found.method, position: foundPosition},
        ended: state.ended && {reason: state.ended.reason, reported: state.ended.reported, areaVisited: state.ended.areaVisited}
    };
}
/** Private result for the aftermath (S4); null until the search has ended. Never hand to UI, voice or AI. */
function outcome(state) {
    return state.hidden.outcome ? clone(state.hidden.outcome) : null;
}

return {SCHEMA, STATE_SCHEMA, VIEW_SCHEMA, TUNING, SECTORS, CASES, SIDES, ACTIONS: Object.freeze(Object.keys(ACTIONS)),
    validate, create, observe, pause, setScene, act, situation, project, outcome, distance, sectorOf: (s, p) => sectorOf(toLocal(s.center, p), s.radiusNm)};
});
