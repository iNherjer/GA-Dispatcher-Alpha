'use strict';
// Simulated flights for the pure sar-search.v3 core. No simulator, no AI.
const test = require('node:test'), assert = require('node:assert/strict');
const core = require('../mission-sar-search-v3-core.js');
const T = core.TUNING, RAD = Math.PI / 180, CENTER = {lat: 48.3, lon: 8.5};
const at = (xNm, yNm, center = CENTER) => ({lat: center.lat + yNm / 60, lon: (center.lon + xNm / (60 * Math.cos(center.lat * RAD)) + 540) % 360 - 180});
const TARGET = {x: 0.5, y: 0.6};
function scenario(over = {}) {
    const truth = over.truth || 'incident';
    return {schema: 'sar-search.v3', seed: 'flug-1', center: CENTER, radiusNm: 1.5, home: at(-15, 0), truth,
        ...(truth === 'incident' ? {target: {...at(TARGET.x, TARGET.y), label: 'ein Zelt mit Ausrüstung', size: 'medium', detectionRangeNm: 0.8}} : {}), ...over};
}
// Seeds with a chosen property keep each case independent of unrelated random draws.
function seedWhere(fits, prefix = 's') {
    for (let i = 0; i < 5000; i++) if (fits(core.create(scenario({seed: prefix + i})), prefix + i)) return prefix + i;
    throw Error('no seed');
}
const noLeads = state => state.hidden.leads.length === 0;
const QUIET = seedWhere(noLeads);

class Flight {
    constructor(s = scenario({seed: QUIET}), o = {}) {
        this.s = s; this.state = core.create(s); this.now = 1e12; this.x = o.x ?? -8; this.y = o.y ?? 0; this.hdg = o.hdg ?? 90;
        this.kt = o.kt ?? 100; this.agl = o.agl ?? 1000; this.wind = o.wind || {x: 0, y: 0}; this.step = o.step ?? 1; this.facts = {};
        this.events = []; this.log = []; this.vis = o.vis; this.views = o.views ? [] : null; this.onEvent = o.onEvent;
        if (s.truth === 'incident' && o.scene !== false) this.scene({status: 'built', ...s.target});
        this.sample();
    }
    take(r) {
        this.state = r.state;
        if (r.events.length || (this.steps = (this.steps || 0) + 1) % 10 === 0) { // saving and loading loses nothing
            this.state = JSON.parse(JSON.stringify(r.state)); assert.deepStrictEqual(this.state, r.state);
        }
        this.events.push(...r.events); this.log.push(...r.log);
        if (this.views) this.views.push(core.project(this.s, this.state));
        if (this.onEvent) for (const e of r.events) this.onEvent(e, this);
        return r;
    }
    scene(report) { return this.take(core.setScene(this.s, this.state, report, this.now)); }
    act(type, more = {}) { return this.take(core.act(this.s, this.state, {type, at: this.now, ...more})); }
    sample(more = {}) {
        return this.take(core.observe(this.s, this.state, {...at(this.x, this.y, this.s.center), hdg: this.hdg, gsKts: this.kt, aglFt: this.agl, altFt: this.agl + 1500,
            onGround: false, observedAt: this.now, ...(this.vis ? {visibilityM: this.vis} : {}), ...more}, this.now, this.facts));
    }
    move(turn = 0) {
        this.hdg = (this.hdg + turn * this.step + 360) % 360;
        const d = this.kt / 3600 * this.step;
        this.x += d * Math.sin(this.hdg * RAD) + this.wind.x / 3600 * this.step;
        this.y += d * Math.cos(this.hdg * RAD) + this.wind.y / 3600 * this.step;
        this.now += this.step * 1000;
        return this.sample();
    }
    run(sec, turn = 0) { for (let t = 0; t < sec; t += this.step) this.move(turn); return this; }
    /** Flies towards a point; returns when closest. */
    to(x, y, pass = 0) {
        for (let i = 0; i < 4000; i++) {
            const d = Math.hypot(x - this.x, y - this.y);
            if (d <= this.kt / 3600 * this.step) break;
            this.hdg = (Math.atan2(x - this.x, y - this.y) / RAD + 360) % 360;
            this.move();
        }
        return pass ? this.run(pass / this.kt * 3600) : this;
    }
    place(x, y, hdg) { this.x = x; this.y = y; this.hdg = hdg; this.now += 60000; this.sample(); return this.run(3); }
    find(type) { return this.events.filter(e => e.type === type); }
    get view() { return core.project(this.s, this.state); }
}
const near = (f, dx, dy, hdg = 90) => f.place(TARGET.x + dx, TARGET.y + dy, hdg);
/** Ground-referenced circle around (cx, cy): egg shape, pilot error and wind-dependent ground speed. */
function circle(f, cx, cy, r, o = {}) {
    const dir = o.left ? -1 : 1, egg = o.egg || 0, drift = o.drift || {x: 0, y: 0}, start = f.now;
    let a = o.start ?? 0;
    f.x = cx + r * (1 + egg) * Math.sin(a); f.y = cy + r * Math.cos(a);
    for (let turned = 0; turned < (o.deg ?? 365) * RAD;) {
        const heading = a + dir * Math.PI / 2, gs = f.kt + (o.windKt || 0) * Math.cos(heading - (o.windDir || 0));
        const da = Math.max(40, gs) / 3600 * f.step / r;
        a += dir * da; turned += da; f.now += f.step * 1000;
        const t = (f.now - start) / 3.6e6, wobble = 1 + (o.wobble || 0) * Math.sin(3 * a);
        f.x = cx + r * (1 + egg) * wobble * Math.sin(a) + drift.x * t; f.y = cy + r * wobble * Math.cos(a) + drift.y * t;
        f.hdg = ((a + dir * Math.PI / 2) / RAD + 720) % 360;
        f.sample();
        if (!f.state.suspect && o.stop !== false) return f;
    }
    return f;
}

test('scenario, state and purity', () => {
    assert.equal(core.validate(scenario()), null);
    assert.equal(core.validate(scenario({truth: 'no_contact'})), null);
    for (const bad of [{schema: 'sar-search.v2'}, {seed: ''}, {radiusNm: 9}, {target: null}, {center: null}, {target: {...at(5, 5), label: 'x', size: 'small'}}, {target: {...at(0, 0), label: 'x'}}])
        assert.ok(core.validate(scenario(bad)), JSON.stringify(bad));
    assert.equal(core.validate({...scenario({truth: 'no_contact'}), target: scenario().target}), 'sar_v3_unexpected_target');
    const s = scenario(), state = core.create(s), copy = JSON.stringify(state);
    core.observe(s, state, {...at(0, 0), hdg: 0, gsKts: 90, onGround: false, observedAt: 1000});
    core.act(s, state, {type: 'end_search', at: 1000});
    assert.equal(JSON.stringify(state), copy);
    assert.throws(() => core.create(scenario({seed: 'other'}), state), /mismatch/);
    assert.throws(() => core.create(s, {schema: 'sar-search-state.v2'}), /mismatch/);
    assert.ok(Object.isFrozen(T));
});

test('few spoken lines: straight ahead stays quiet, advice is limited per flight', () => {
    const f = new Flight(scenario({seed: QUIET, truth: 'no_contact'}));
    f.place(-9, 0, 90); f.kt = 60; f.act('set_guidance', {value: true}); f.run(200);
    assert.equal(f.find('guidance').length, 0, 'on course nothing new is said');
    f.hdg = 0; f.run(60); assert.ok(f.find('guidance').length >= 1, 'off course it speaks again');
    assert.ok(T.adviceMax <= 4);
});

test('finding the area: brief once, entry with sector, leaving after 30 s, guidance, situation', () => {
    const f = new Flight();
    f.to(0, 0);
    assert.equal(f.find('approach_brief').length, 1);
    const brief = f.find('approach_brief')[0];
    assert.ok(brief.distanceNm > 5.5 && brief.distanceNm < 6.6 && brief.bearingDeg === 90 && brief.clock === 12 && brief.minutes === 4, JSON.stringify(brief));
    assert.deepEqual(f.find('area_entered').map(e => [e.first, e.sector]), [[true, 'w']]);
    f.to(1.7, 0); assert.equal(f.view.situation.inArea, false);
    f.run(20); assert.equal(f.find('area_left').length, 0);
    f.run(20); assert.equal(f.find('area_left').length, 1);
    assert.equal(f.find('area_left')[0].clock, 6);
    assert.equal(f.act('set_guidance', {value: true}).events[0].type, 'guidance_on');
    f.run(100); assert.ok(f.find('guidance').length >= 2);
    f.to(0, 0); assert.equal(f.find('area_entered').at(-1).first, false); assert.equal(f.view.guidance, null);
    f.act('set_guidance', {value: true, sector: 'n'}); assert.equal(f.view.situation.nextSector.sector, 'n');
    f.to(0, 1); assert.equal(f.view.guidance, null);
    assert.equal(f.act('set_guidance', {sector: 'xx'}).reason, 'sector_invalid');
    // Works before take-off as well, once a position is known.
    const ground = core.observe(f.s, core.create(f.s), {...at(-15, 0), hdg: 0, gsKts: 0, onGround: true, observedAt: 1});
    assert.equal(core.situation(f.s, ground.state).areaCenter.clock, 3);
});

test('sector edges: equal areas and the eight directions', () => {
    const s = scenario(), names = {n: [0, 1], ne: [.7, .7], e: [1, 0], se: [.7, -.7], s: [0, -1], sw: [-.7, -.7], w: [-1, 0], nw: [-.7, .7], center: [.1, .3]};
    for (const [id, p] of Object.entries(names)) assert.equal(core.sectorOf(s, at(...p)), id);
});

test('wrong way: only when clearly flying away, never early, near home or while evading; at most every 4 min', () => {
    const away = new Flight(undefined, {x: -20, hdg: 270}); away.s = {...away.s}; 
    away.run(160); assert.equal(away.find('off_course').length, 0);
    away.run(500);
    const calls = away.find('off_course').map(e => e.at);
    assert.ok(calls.length >= 2 && calls.every((t, i) => !i || t - calls[i - 1] >= 240000), String(calls));
    const home = new Flight(scenario({seed: QUIET, home: at(-22, 0)}), {x: -19, hdg: 270}); home.run(230); assert.equal(home.find('off_course').length, 0);
    const evading = new Flight(undefined, {x: -20, hdg: 270}); evading.act('set_evading'); evading.run(500); assert.equal(evading.find('off_course').length, 0);
    evading.run(400); assert.ok(evading.find('off_course').length >= 1, 'evading never lasts forever');
    const detour = new Flight(undefined, {x: -20, hdg: 170}); detour.run(400); assert.equal(detour.find('off_course').length, 0);
    const slow = new Flight(undefined, {x: -20, hdg: 270, kt: 70}); slow.run(400); assert.ok(slow.find('off_course').length);
});

test('coverage only grows; height matters; a steady search covers 70 %', () => {
    const lawn = agl => {
        const f = new Flight(scenario({seed: QUIET, truth: 'no_contact'}), {agl, x: -1.2, y: 1.2});
        let last = 0;
        for (const [i, y] of [1.2, .8, .4, 0, -.4, -.8, -1.2].entries()) {
            f.to(i % 2 ? -1.2 : 1.2, y);
            const total = f.view.sectors.reduce((s, x) => s + x.coverage, 0); assert.ok(total >= last); last = total;
        }
        return f;
    };
    const good = lawn(1000), high = lawn(5000);
    const mean = f => f.view.sectors.reduce((s, x) => s + x.coverage, 0) / 9;
    assert.ok(mean(good) > 0.7, String(mean(good))); assert.ok(mean(high) < 0.45, String(mean(high)));
    assert.equal(good.view.sectors[0].quality, 'good'); assert.equal(high.view.sectors[0].quality, 'limited');
    assert.ok(high.find('lower_request').length >= 1);
    assert.ok(high.find('lower_request').every(e => !/\d+ ?ft/.test(JSON.stringify(e))));
});

test('direct confirmation: near and matching mostly at once, otherwise look closer; never for a wrong direction', () => {
    const counts = {good: 0, far: 0, wrong: 0, none: 0, high: 0, noScene: 0, far2: 0};
    for (let i = 0; i < 300; i++) {
        const base = {seed: 'd' + i};
        const shot = (dx, dy, report, o = {}) => {
            const f = new Flight(scenario({...base, ...o.s}), {agl: 700, ...o}); near(f, dx, dy, 0); f.act('report_sighting', report);
            return f.find('target_confirmed').length;
        };
        counts.good += shot(0.2, -0.1, {side: 'left'});
        counts.far += shot(0.65, -0.1, {side: 'left'});
        counts.wrong += shot(0.2, -0.1, {side: 'right'});
        counts.none += shot(0.2, -0.1, {});
        counts.high += shot(0.2, -0.1, {side: 'left'}, {agl: 6000});
        counts.noScene += shot(0.2, -0.1, {side: 'left'}, {scene: false});
        counts.far2 += shot(2, -0.1, {side: 'left'});
    }
    assert.ok(counts.good > 210 && counts.good < 270, JSON.stringify(counts)); assert.ok(counts.far > 45 && counts.far < 110, JSON.stringify(counts));
    for (const key of ['wrong', 'none', 'high', 'noScene', 'far2']) assert.equal(counts[key], 0, key);
    const f = new Flight(); near(f, 0.2, 0, 0); f.act('report_sighting', {});
    assert.equal(f.events.at(-1).type, 'ask_direction'); assert.equal(f.view.suspect.stage, 'reported');
    f.act('report_sighting', {side: 'right'}); assert.equal(f.events.at(-1).type, 'look_closer'); assert.equal(f.view.suspect.stage, 'narrowed');
});

test('speech start decides the position: 50 m and 300 m are hits, 2 NM never', () => {
    for (const kt of [70, 100, 140]) for (const offM of [50, 300]) {
        const f = new Flight(undefined, {kt}); near(f, -0.6, offM / 1852);
        while (f.x < TARGET.x) f.move();
        const spoken = f.now; f.run(12);
        f.act('mark_position', {speechStartAt: spoken});
        assert.equal(f.find('target_confirmed').length, 1, `${kt} kt ${offM} m`);
        assert.ok(core.distance(f.view.found.position, f.s.target) < 0.01, 'the real place is used');
    }
    for (let i = 0; i < 100; i++) {
        const f = new Flight(scenario({seed: 'm' + i})); f.place(TARGET.x - 2, TARGET.y, 90);
        for (let n = 0; n < 4; n++) { f.act('mark_position', {speechStartAt: f.now - 1000}); f.x = TARGET.x - 2; f.run(1); }
        assert.equal(f.find('target_confirmed').length, 0);
    }
    const f = new Flight(); near(f, -0.3, 0);
    assert.equal(f.act('mark_position', {speechStartAt: f.now - 40000}).reason, 'position_unavailable'); // before the gap
    assert.equal(f.state.suspectCount, 0);
});

test('nearly: one closer look, the second time counts; own recognition is enough; two misses end it', () => {
    const f = new Flight(undefined, {agl: 3000}); near(f, 0.45, 0); f.act('mark_position');
    assert.equal(f.events.at(-1).type, 'look_closer'); f.x = TARGET.x + 0.45; f.run(1); f.act('mark_position');
    assert.equal(f.find('target_confirmed').length, 1);
    const own = new Flight(undefined, {agl: 500}); near(own, 0.35, 0, 0); own.act('announce_circle'); own.run(5); own.act('mark_position');
    assert.equal(own.find('target_confirmed').length, 1);
    let direct = 0, second = 0;
    for (let i = 0; i < 200; i++) {
        const m = new Flight(scenario({seed: 'x' + i})); m.place(-0.8, -0.8, 90); m.act('mark_position');
        if (!m.state.suspect) { direct++; continue; }
        m.x = -0.8; m.run(1); m.act('mark_position'); second++;
        assert.equal(m.state.suspect, null); assert.equal(m.find('site_dismissed').length, 1);
    }
    assert.ok(second > 40 && second < 100 && direct > 100, `${direct}/${second}`);
});

test('circles: 70 to 140 kt, both directions, egg-shaped, wobbly, wind and drift; full and three quarters', () => {
    let hits = 0, all = 0, worst = 0;
    for (const kt of [70, 90, 110, 140]) for (const left of [false, true]) for (const deg of [285, 365]) for (const windKt of [0, 15, 30]) for (const r of [0.2, 0.3]) for (let k = 0; k < 4; k++) {
        const f = new Flight(scenario({seed: QUIET}), {kt}); near(f, r, 0);
        f.act('report_sighting', {side: 'ahead'}); // wrong side on purpose, so only the circle decides
        const o = {left, deg, windKt, windDir: k * 1.6, egg: 0.25, wobble: 0.08, start: k * 1.5, drift: {x: windKt * 0.15, y: 0}};
        circle(f, TARGET.x + 0.05, TARGET.y - 0.05, r, o);
        if (f.state.suspect) f.run(25);
        all++; hits += f.find('target_confirmed').length;
        const check = f.log.find(e => e.type === 'fix_check'); assert.ok(check, `no circle seen ${kt} ${deg} ${windKt} ${r}`);
        if (deg < 360) assert.equal(check.method, 'partial_circle');
        worst = Math.max(worst, check.distanceNm);
    }
    assert.equal(hits, all, `${hits}/${all}, worst ${worst}`); assert.ok(worst < 0.25, String(worst));
    const far = new Flight(); far.place(TARGET.x - 2, TARGET.y, 0); far.act('announce_circle');
    circle(far, TARGET.x - 2, TARGET.y, 0.3); circle(far, TARGET.x - 2, TARGET.y, 0.3); assert.equal(far.find('target_confirmed').length, 0);
});

test('circle details: target inside counts, wide circle asks for a tighter one, a single 200 degree turn is nothing', () => {
    const inside = new Flight(); near(inside, 0.3, 0); inside.act('announce_circle'); circle(inside, TARGET.x + 0.3, TARGET.y, 0.37);
    assert.equal(inside.find('target_confirmed').length, 1);
    const wide = new Flight(undefined, {agl: 3500}); near(wide, 0.7, 0); wide.act('announce_circle'); circle(wide, TARGET.x, TARGET.y, 0.7, {deg: 363});
    assert.equal(wide.find('look_closer').at(-1).request, 'tighter_circle'); assert.equal(wide.find('target_confirmed').length, 0);
    circle(wide, TARGET.x, TARGET.y, 0.3); assert.equal(wide.find('target_confirmed').length, 1);
    const half = new Flight(); near(half, 0.2, 0); half.act('announce_circle'); circle(half, TARGET.x, TARGET.y, 0.3, {deg: 200}); half.run(20);
    assert.equal(half.log.filter(e => e.type === 'fix_check').length, 0);
    const unasked = new Flight(scenario({seed: QUIET, truth: 'no_contact'})); unasked.place(0, 0, 90); circle(unasked, 0, 0, 0.3, {stop: false});
    assert.equal(unasked.events.filter(e => ['look_closer', 'site_dismissed'].includes(e.type)).length, 0);
});

test('wide circles never rule a place out, with or without a target', () => {
    for (const truth of ['incident', 'no_contact']) {
        const f = new Flight(scenario({seed: QUIET, truth}), {agl: 9000}); near(f, 0, 0.3); f.act('announce_circle');
        for (let i = 0; i < 3 && f.state.suspect; i++) circle(f, TARGET.x - 0.7, TARGET.y - 0.3, 0.8, {deg: 380});
        assert.equal(f.find('target_confirmed').length, 0); assert.equal(f.find('site_dismissed').length, 0);
        assert.deepEqual(f.find('look_closer').map(e => e.request), ['tighter_circle', 'tighter_circle']); assert.equal(f.find('suspect_lapsed').length, 1);
    }
});

test('overflight without a word: one question, yes counts as fix, no keeps the suspicion', () => {
    for (const value of [true, false]) {
        const f = new Flight(undefined, {agl: 6000}); near(f, 0, -0.4, 0); f.act('report_sighting', {side: 'ahead'}); f.run(35);
        assert.equal(f.find('overflight_question').length, 1);
        assert.ok(f.view.suspect.overflightQuestionOpen);
        f.act('answer_overflight', {value});
        assert.equal(f.find('target_confirmed').length, value ? 1 : 0);
        if (!value) { assert.ok(f.view.suspect); assert.equal(f.act('answer_overflight', {value: true}).reason, 'no_open_question'); }
    }
});

test('a silent suspicion gets one reminder and lapses; help clock stands still meanwhile', () => {
    const f = new Flight(scenario({seed: QUIET, truth: 'no_contact'}), {kt: 80}); f.place(0, 0, 90); f.act('report_sighting', {side: 'left', distanceNm: 3});
    const idle = f.state.idleSec;
    for (let i = 0; i < 250 && f.state.suspect; i++) f.move(i % 40 < 20 ? 6 : -6);
    assert.equal(f.find('suspect_prompt').length, 1); assert.equal(f.find('suspect_lapsed').length, 1); assert.ok(f.state.idleSec - idle < 2);
    assert.equal(f.view.sites[0].result, 'unclear'); assert.equal(f.view.sites[0].position, null);
    assert.equal(f.act('insist_site').reason, 'no_such_site');
});

const DISMISS_AT_ONCE = (() => { // a seed whose first miss is dismissed without a second look
    for (let i = 0; ; i++) {
        const seed = 'm' + i; if (!noLeads(core.create(scenario({seed})))) continue;
        const f = new Flight(scenario({seed})); f.place(-0.8, -0.8, 90); f.act('mark_position'); if (!f.state.suspect) return seed;
    }
})();
function flyTo(kind) {
    const truth = kind.startsWith('no_') ? 'no_contact' : 'incident';
    const f = new Flight(scenario({seed: DISMISS_AT_ONCE, truth}));
    if (kind.includes('site') || kind.includes('wrong')) { f.place(-0.8, -0.8, 90); f.act('mark_position'); assert.equal(f.act('insist_site').accepted, true); assert.equal(f.act('insist_site').reason, 'site_already_reported'); }
    else if (kind === 'target_located') { near(f, 0, 0); f.act('mark_position'); f.run(35, 4); }
    else f.place(-1, 0, 90);
    if (f.state.phase !== 'return') { f.act('end_search'); assert.equal(f.state.phase, 'search'); f.act('answer_end', {value: true}); }
    return f;
}
test('all five results of the aftermath', () => {
    const reported = {target_located: 'contact', target_wrong_place: 'unconfirmed_site', target_not_found: 'nothing', no_target_nothing: 'nothing', no_target_site_reported: 'unconfirmed_site'};
    for (const kind of Object.values(core.CASES)) {
        const f = flyTo(kind), out = core.outcome(f.state);
        assert.equal(out.case, kind); assert.equal(f.view.ended.reported, reported[kind]); assert.equal(f.state.phase, 'return');
        assert.equal(f.act('mark_position').reason, 'search_ended');
        assert.equal(out.targetPresent, kind.startsWith('target'));
    }
    const late = new Flight(scenario({seed: DISMISS_AT_ONCE}), {scene: false}); // reported before the scene was known
    late.scene({status: 'missing'}); near(late, 0.05, 0); late.act('mark_position'); if (late.state.suspect) late.act('dismiss_suspect'); late.act('insist_site');
    late.scene({status: 'built', ...late.s.target}); late.act('end_search', {confirmed: true}); assert.equal(core.outcome(late.state).case, 'target_located');
});

test('ending needs a yes that belongs to an open question; assessment ends by itself, also when flying off', () => {
    const f = new Flight(); f.place(0, 0, 90);
    assert.equal(f.act('answer_end', {value: true}).reason, 'no_open_question');
    f.act('end_search'); assert.equal(f.view.endQuestion, 'pilot'); f.act('answer_end', {value: false}); assert.equal(f.events.at(-1).type, 'search_continues');
    f.act('end_search'); f.run(70, 3); assert.equal(f.view.endQuestion, null, 'an old question cannot be answered later');
    const off = new Flight(); near(off, 0, 0); off.act('mark_position'); assert.equal(off.view.phase, 'assessment');
    assert.equal(off.act('report_sighting', {side: 'left'}).events[0].type, 'already_found');
    off.x += 3; off.now += 20000; off.run(160);
    assert.equal(off.find('assessment_prompt').length, 1); assert.equal(off.state.phase, 'return'); assert.equal(core.outcome(off.state).assessmentComplete, false);
});

test('scene input: moved place is used, missing or unreported becomes a search without find, late build still works', () => {
    const moved = new Flight(undefined, {scene: false}); moved.scene({status: 'built', ...at(-0.7, 0.3), altFt: 900, placement: 'alternate_1', label: 'ein Boot'});
    near(moved, 0, 0); moved.act('mark_position'); if (moved.state.suspect) { near(moved, 0, 0); moved.act('mark_position'); }
    assert.equal(moved.find('target_confirmed').length, 0, 'planned place is no longer a hit');
    moved.place(-0.7, 0.3, 90); moved.act('mark_position'); assert.equal(moved.view.found.label, 'ein Boot');
    assert.equal(moved.scene({status: 'missing'}).reason, 'scene_already_settled');
    const missing = new Flight(undefined, {scene: false}); missing.scene({status: 'missing', reason: 'model'});
    near(missing, 0, 0); missing.act('mark_position'); missing.act('end_search', {confirmed: true}); assert.equal(core.outcome(missing.state).case, 'no_target_nothing');
    const pending = new Flight(undefined, {scene: false, agl: 3000}); near(pending, 0, 0); pending.act('mark_position');
    assert.equal(pending.events.at(-1).type, 'look_closer'); pending.scene({status: 'built', ...pending.s.target}); near(pending, 0, 0); pending.act('mark_position');
    assert.equal(pending.find('target_confirmed').length, 1);
    const never = new Flight(undefined, {scene: false}); never.place(0, 0, 0); never.run(130, 4); assert.equal(never.state.hidden.scene.reason, 'timeout');
    const outside = new Flight(undefined, {scene: false}); outside.scene({status: 'built', ...at(4, 0)}); assert.equal(outside.state.hidden.scene.reason, 'outside_area');
    assert.equal(outside.scene({status: 'built'}).reason, 'scene_report_invalid');
    assert.equal(new Flight(scenario({truth: 'no_contact'})).scene({status: 'built', ...at(0, 0)}).reason, 'scene_not_expected');
});

test('help steps come at 2, 3.5, 5.5 and 7.5 min; hint leads to the target sector, then to part and landmark', () => {
    const s = scenario({seed: QUIET, landmarks: [{name: 'Mühlbach', ...at(0.6, 0.7)}, {name: 'weit weg', ...at(-1, -1)}]});
    const f = new Flight(s, {x: -0.6, y: -0.3, agl: 9000}); // much too high: never sees anything
    for (let i = 0; i < 800; i++) f.move(5);
    const first = f.find('area_entered')[0].at, minute = type => f.find(type).map(e => Math.round((e.at - first) / 6000) / 10);
    assert.equal(minute('suggest_sector')[0], 2); assert.deepEqual(minute('control_hint'), [3.5, 5.8], 'the second hint waits for the 45 s gap after a request to descend'); assert.equal(minute('end_question')[0], 7.5);
    const [one, two] = f.find('control_hint');
    assert.equal(one.sector, core.sectorOf(s, s.target)); assert.equal(one.confirmed, false); assert.equal(two.sector, one.sector); assert.equal(two.landmark, 'Mühlbach'); assert.ok(two.part);
    const talk = new Flight(s, {x: -0.6, y: -0.3, agl: 9000}); talk.facts = {conversationActive: true}; talk.run(170, 5); assert.equal(talk.state.idleSec, 0);
    for (let i = 0; i < 1000; i++) talk.move(5); assert.ok(talk.find('end_question').length, 'a stuck conversation flag blocks nothing');
    const chatty = f.events.filter(e => !e.solicited || e.type === 'area_entered').map(e => e.at);
    assert.ok(chatty.every((t, i) => !i || t - chatty[i - 1] >= 45000));
});

test('observer sees target or false lead, only as a suspicion, after giving the pilot time', () => {
    const f = new Flight(); near(f, -0.9, 0.1); const start = f.now;
    for (let i = 0; i < 200 && !f.state.suspect; i++) f.move(5);
    const seen = f.find('observer_sighting')[0]; assert.ok(seen, 'seen'); assert.ok(seen.at - start >= 20000); assert.equal(f.find('target_confirmed').length, 0);
    assert.equal(f.view.suspect.source, 'observer');
    const seeds = Array.from({length: 400}, (_, i) => core.create(scenario({seed: 'l' + i})).hidden.leads.length);
    for (const n of [0, 1, 2]) assert.ok(seeds.filter(x => x === n).length > 60);
    for (let i = 0; i < 50; i++) assert.deepEqual(core.create(scenario({seed: 'l' + i})).hidden.leads, core.create(scenario({seed: 'l' + i, truth: 'no_contact'})).hidden.leads);
});

// ------------------------------------------------------------------ secrecy
const shape = v => Array.isArray(v) ? [...new Set(v.map(x => JSON.stringify(shape(x))))].sort() : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, shape(v[k])])) : v === null ? 'null' : typeof v;
function assertPublic(f) {
    const text = JSON.stringify([f.events, f.views]);
    for (const word of ['truth', 'hidden', 'lead-', 'scene', 'targetPresent', 'accuracyM', 'spot', 'recognizedSec', 'nearCount', 'sar_v3', 'target_not', 'no_target']) assert.ok(!text.includes(word), word);
    const before = JSON.stringify([f.events.slice(0, f.events.findIndex(e => e.type === 'target_confirmed') + 1 || undefined).filter(e => e.type !== 'target_confirmed'), f.views.filter(v => !v.found)]);
    if (f.s.target) for (const n of [f.s.target.lat.toFixed(4), f.s.target.lon.toFixed(4), f.s.target.label]) assert.ok(!before.includes(n), n);
}
test('same flight with and without target: hints, requests and public view are built alike and equally timed', () => {
    for (let i = 0; i < 25; i++) {
        const fly = truth => {
            const f = new Flight(scenario({seed: 'v' + i, truth}), {views: true, x: -2, agl: 1200});
            // Search at the far side; the pilot reports wrong things on the way.
            for (let n = 0; n < 760; n++) { if (n === 200 || n === 420) f.act('report_sighting', {side: 'right'}); if (n === 230) f.act('mark_position'); f.move(n < 60 ? 0 : 4.5); if (n === 60) { f.x = -0.9; f.y = -0.7; } }
            assertPublic(f); return f;
        };
        const a = fly('incident'), b = fly('no_contact');
        assert.equal(a.find('target_confirmed').length + b.find('target_confirmed').length, 0);
        assert.deepEqual(a.events.map(e => [e.type, e.at, JSON.stringify(Object.keys(e))]), b.events.map(e => [e.type, e.at, JSON.stringify(Object.keys(e))]), 'v' + i);
        assert.deepEqual(a.events.filter(e => e.type !== 'control_hint'), b.events.filter(e => e.type !== 'control_hint'));
        a.views.splice(0, a.views.length - b.views.length); // the scene report is an extra step
        for (const k in a.views) assert.deepEqual(shape({...a.views[k], hints: a.views[k].hints.length}), shape({...b.views[k], hints: b.views[k].hints.length}));
        for (const [n, hint] of a.find('control_hint').entries()) assert.deepEqual(Object.keys(hint), Object.keys(b.find('control_hint')[n]));
    }
});
test('look closer is the same for a right and a wrong report', () => {
    let compared = 0;
    for (let i = 0; i < 80; i++) {
        const report = truth => { const f = new Flight(scenario({seed: 'k' + i, truth})); near(f, 0.6, 0, 0); f.act('report_sighting', {side: 'left'}); return f.events.at(-1); };
        const a = report('incident'), b = report('no_contact'); assert.equal(b.type, 'look_closer');
        if (a.type === 'look_closer') { assert.deepEqual(a, b); compared++; }
    }
    assert.ok(compared > 30);
});

// ------------------------------------------------------------------ interruptions
test('pause, data gap, slew and clock reset keep all progress and add none', () => {
    const f = new Flight(); f.place(0, 0, 90); f.run(100, 4); const before = {...f.state}, cover = JSON.stringify(f.state.coverage);
    for (let i = 0; i < 600; i++) { f.now += 1000; f.sample({simPaused: true}); }
    assert.equal(f.state.areaSec, before.areaSec); assert.equal(JSON.stringify(f.state.coverage), cover);
    f.sample(); assert.equal(f.state.areaSec, before.areaSec); f.run(10, 4); assert.ok(f.state.areaSec > before.areaSec);
    f.now += 300000; const gapStart = f.state.areaSec; f.sample(); assert.equal(f.state.areaSec, gapStart);
    f.take(core.observe(f.s, f.state, {observedAt: f.now + 1}, f.now + 1)); f.state = core.pause(f.s, f.state); f.run(5); assert.ok(f.state.areaSec - gapStart <= 5);
    const late = f.now; f.now = late - 2000; const same = JSON.stringify(f.state); f.sample(); assert.equal(JSON.stringify(f.state), same);
    f.now = late - 3.6e6; f.run(20); assert.ok(f.state.areaSec > gapStart + 10, 'PC clock set back does not freeze the search');
    // Speaking while paused: the position stands still.
    const p = new Flight(); near(p, 0, 0); p.now += 1000; p.sample({simPaused: true}); p.now += 120000; assert.equal(p.act('mark_position', {speechStartAt: p.now - 3000}).accepted, true); assert.equal(p.find('target_confirmed').length, 1);
    // A pause inside a circle does not spoil it.
    const c = new Flight(); near(c, 0.3, 0); c.act('announce_circle'); circle(c, TARGET.x, TARGET.y, 0.3, {deg: 180});
    for (let i = 0; i < 100; i++) { c.now += 1000; c.sample({simPaused: true}); }
    circle(c, TARGET.x, TARGET.y, 0.3, {deg: 200, start: 180 * RAD}); assert.equal(c.find('target_confirmed').length, 1);
});

test('landing at home ends an unanswered search; fuel stop and touch-and-go do not', () => {
    const land = (x, sec) => { const f = new Flight(undefined, {kt: 90}); f.place(0, 0, 90); f.run(320, 4); f.x = x; f.y = 0; f.now += 9e5; f.kt = 5;
        for (let i = 0; i < sec; i++) { f.now += 1000; f.sample({onGround: true}); } return f; };
    assert.equal(land(-15, 40).state.ended.reason, 'landed'); assert.equal(land(-15, 10).state.phase, 'search'); assert.equal(land(6, 200).state.phase, 'search');
    const early = new Flight(); early.act('end_search', {confirmed: true}); assert.equal(core.outcome(early.state).case, 'target_not_found'); assert.equal(early.view.ended.reason, 'pilot');
});

test('a silent pilot who stays away after the question gets a clear end before landing; a taking part pilot does not', () => {
    const f = new Flight(scenario({seed: QUIET, truth: 'no_contact'})); f.place(0, 0, 270); f.run(480, 3); assert.equal(f.find('end_question').length, 1, 'asked in the area');
    f.place(-4, 0, 270); f.run(140); assert.equal(f.state.phase, 'search'); f.run(60);
    assert.equal(f.state.ended.reason, 'left_area'); assert.equal(f.events.at(-1).type, 'search_ended');
    const early = new Flight(scenario({seed: QUIET, truth: 'no_contact'})); early.place(0, 0, 270); early.run(60, 6); early.place(-4, 0, 180); early.run(290); // never asked in the area
    assert.equal(early.find('end_question').length, 0); early.run(30); assert.equal(early.find('end_question')[0].reason, 'left_area');
    early.run(90); assert.equal(early.state.ended.reason, 'left_area');
    const home = new Flight(scenario({seed: QUIET, truth: 'no_contact', home: at(-6, 0)})); home.place(0, 0, 270); home.run(60, 6); home.place(-4, 0, 270); home.run(100); // short way home
    assert.equal(home.find('end_question').length, 1); home.run(60); assert.equal(home.state.ended.reason, 'left_area'); assert.equal(home.state.groundSec, 0);
    const no = new Flight(scenario({seed: QUIET, truth: 'no_contact'})); no.place(0, 0, 270); no.run(480, 3); no.act('answer_end', {value: false}); no.place(-4, 0, 270); no.run(200); assert.equal(no.state.phase, 'search');
    const back = new Flight(scenario({seed: QUIET, truth: 'no_contact'})); back.place(0, 0, 270); back.run(480, 3); back.place(-4, 0, 90); back.run(100); back.place(0, 0, 90); back.run(20); assert.equal(back.state.phase, 'search');
    const guided = new Flight(scenario({seed: QUIET, truth: 'no_contact'})); guided.place(0, 0, 270); guided.run(480, 3); guided.place(-5, 0, 90); guided.act('set_guidance'); guided.kt = 40; guided.run(200); assert.equal(guided.state.phase, 'search');
});

test('own mark is public only from the pilot words, never from the observer', () => {
    const f = new Flight(); f.place(-0.8, -0.8, 90); f.act('report_sighting', {side: 'left'});
    assert.equal(f.view.suspect.mark.kind, 'sighting'); assert.ok(Math.abs(f.view.suspect.mark.position.lat - at(0, -0.4).lat) < 0.002);
    const g = new Flight(scenario({seed: QUIET, target: {...at(TARGET.x, TARGET.y), label: 'x', detectionRangeNm: 1.1}}), {agl: 600}); near(g, -0.3, 0); for (let i = 0; i < 60 && !g.view.suspect; i++) g.run(5, 6);
    assert.equal(g.view.suspect.source, 'observer'); assert.equal(g.view.suspect.mark, null);
});

// ------------------------------------------------------------------ nobody hangs
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const PILOTS = {
    cooperative: {agl: 900, look: true, circle: true, answer: true}, marker: {agl: 900, look: true, answer: true}, high: {agl: 5500, look: true, circle: true, answer: true},
    planless: {agl: 1200, wander: true, answer: true}, silent: {agl: 1000}, pausing: {agl: 1000, look: true, circle: true, answer: true, pauses: true}, chatterbox: {agl: 1000, spam: true, answer: true}
};
for (const [name, p] of Object.entries(PILOTS)) for (const truth of ['incident', 'no_contact']) test(`no simulated pilot hangs, no find without a target: ${name} ${truth}`, () => {
    const stats = {};
    for (const kt of [70, 100, 140]) for (let n = 0; n < 6; n++) {
        const random = rng(1 + n * 977 + kt), f = new Flight(scenario({seed: `${name}-${kt}-${n}`, truth}), {kt, agl: p.agl, x: -7, views: false});
        let way = {x: 0, y: 0}, seconds = 0;
        const known = truth === 'incident' ? TARGET : null, limit = 45 * 60;
        for (; seconds < limit && f.state.phase !== 'return'; seconds++) {
            const e = f.events.slice(f.read || 0); f.read = f.events.length;
            if (p.answer && e.some(x => x.type === 'end_question')) f.act('answer_end', {value: true});
            if (p.answer && e.some(x => x.type === 'overflight_question')) f.act('answer_overflight', {value: random() < 0.7});
            if (f.state.phase === 'return') break;
            if (p.pauses && seconds % 97 === 0) { f.now += 50000; f.sample({simPaused: true}); f.now += 50000; }
            const d = known ? Math.hypot(f.x - known.x, f.y - known.y) : 9;
            if (p.look && known && d < 0.6 && !f.state.suspect && seconds % 20 === 0) f.act('report_sighting', {relativeDeg: Math.atan2(known.x - f.x, known.y - f.y) / RAD - f.hdg});
            if (p.spam && seconds % 30 === 0) f.act('report_sighting', {clock: 1 + Math.floor(random() * 12)});
            if (p.look && f.state.suspect && f.state.suspect.hidden.spot) {
                const spot = f.state.suspect.hidden.object === 'target' || known && d < 1.2 ? known : f.state.suspect.hidden.spot;
                if (p.circle && Math.hypot(f.x - spot.x, f.y - spot.y) < 0.35) { circle(f, spot.x, spot.y, 0.3, {start: Math.atan2(f.x - spot.x, f.y - spot.y), egg: 0.2, wobble: 0.05}); continue; }
                if (Math.hypot(f.x - spot.x, f.y - spot.y) < 0.06) f.act('mark_position');
                way = spot;
            } else if (Math.hypot(f.x - way.x, f.y - way.y) < 0.2) { const a = random() * 6.28, r = (p.wander ? 5 : 1.4) * Math.sqrt(random()); way = {x: r * Math.sin(a), y: r * Math.cos(a)}; }
            const want = Math.atan2(way.x - f.x, way.y - f.y) / RAD, diff = ((want - f.hdg + 540) % 360 + 360) % 360 - 180;
            f.move(Math.max(-6, Math.min(6, diff)));
        }
        if (name === 'silent') { // asked again and again, then lands
            if (f.state.phase !== 'return') { assert.ok(f.find('end_question').length >= 1, JSON.stringify([kt, truth, n, f.state.phase, f.state.areaSec, f.state.idleSec, f.state.flightSec, f.events.map(e => [e.type, Math.round((e.at - 1e12) / 1000)].join(' '))])); f.x = -15; f.y = 0; f.kt = 0; f.now += 6e5; for (let i = 0; i < 30; i++) { f.now += 1000; f.sample({onGround: true}); } }
        } else if (name === 'chatterbox') { // reports every 30 s, talks over the question: still asked in time
            assert.ok(seconds < limit); const ask = f.find('end_question')[0]; if (ask) assert.ok(ask.at - f.find('area_entered')[0].at < 30 * 60000);
        } else assert.ok(seconds < 32 * 60, `${name} ${kt} ${truth} ${n}: ${seconds} area ${f.state.areaSec} ${f.events.filter(e => !['look_closer'].includes(e.type)).map(e => e.type + Math.round((e.at - 1e12) / 1000))}`);
        assert.equal(f.state.phase, 'return', `${name} ${kt} ${truth}`);
        if (['cooperative', 'marker', 'high'].includes(name) && truth === 'no_contact') assert.ok(f.state.areaSec >= 5 * 60 && f.state.areaSec <= 12 * 60, `search without a target: ${f.state.areaSec} s`);
        if (truth === 'no_contact') assert.equal(f.find('target_confirmed').length, 0);
        const key = `${name}/${truth}`; (stats[key] ||= []).push([core.outcome(f.state).case, seconds, f.events.length, f.state.areaSec, f.state.ended.reason]);
    }
    if (process.env.SAR_STATS) for (const [k, rows] of Object.entries(stats)) {
        const count = {}; rows.forEach(r => count[r[0]] = (count[r[0]] || 0) + 1);
        console.log(k, JSON.stringify(count), 'min', (Math.min(...rows.map(r => r[1])) / 60).toFixed(1), 'max', (Math.max(...rows.map(r => r[1])) / 60).toFixed(1), 'events max', Math.max(...rows.map(r => r[2])), 'area min', rows.map(r => (r[3] / 60).toFixed(1)).sort((a, b) => a - b).join(' '), [...new Set(rows.map(r => r[4]))].join());
    }
    const located = name !== 'cooperative' || truth !== 'incident' ? 18 : stats['cooperative/incident'].filter(r => r[0] === 'target_located').length; assert.ok(located >= 15, `cooperative ${located}/18`);
});

test('size and speed stay fit for one step per sample', () => {
    const f = new Flight(undefined, {step: 1}); f.place(0, 0, 90); f.act('announce_circle'); f.run(400, 1);
    assert.ok(JSON.stringify(f.state).length < 25000, String(JSON.stringify(f.state).length));
    const t = process.hrtime.bigint(); for (let i = 0; i < 500; i++) f.move(3); assert.ok(Number(process.hrtime.bigint() - t) / 500e6 < 20);
    const fast = new Flight(undefined, {step: 0.2}), slow = new Flight(undefined, {step: 2});
    for (const x of [fast, slow]) { x.place(-1, 0, 90); x.run(60); }
    const sum = x => x.view.sectors.reduce((s, y) => s + y.coverage, 0); assert.ok(Math.abs(sum(fast) - sum(slow)) < 0.25, `${sum(fast)} ${sum(slow)}`);
});

test('geometry works at the date line and far north', () => {
    for (const center of [{lat: -17, lon: 179.995}, {lat: 69.5, lon: 18}]) {
        const target = at(0.6, 0.2, center);
        const s = scenario({seed: QUIET, center, home: null, target: {...target, label: 'ein Boot', size: 'medium'}});
        assert.equal(core.validate(s), null);
        const f = new Flight(s); f.place(0.55, 0.2, 90); f.sample(); f.act('mark_position');
        assert.ok(core.distance(f.view.found.position, target) < 0.01);
    }
});
