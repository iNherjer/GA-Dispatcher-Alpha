'use strict';
// Simulated return flights for the pure SAR aftermath core. No simulator, no AI.
const test = require('node:test'), assert = require('node:assert/strict'), {execFileSync} = require('node:child_process'), path = require('node:path');
const core = require('../mission-sar-aftermath-core.js'), briefing = require('../mission-sar-briefing-core.js'), search = require('../mission-sar-search-v3-core.js');
const T = core.TUNING;
const FACTS = {incident: {condition: 'seriously_injured', cause: 'GEHEIMURSACHE hat den Kontakt unterbrochen.'}, noTarget: {resolution: 'GEHEIMAUFLÖSUNG war der Grund.'}};
const outcome = (kase, more = {}) => ({case: kase, targetPresent: kase.startsWith('target'), method: null, accuracyM: null, assessmentComplete: false, coverage: 0.6, ...more});
const RESULTS = {
    located: outcome('target_located', {method: 'mark', accuracyM: 277, assessmentComplete: true}),
    rough: outcome('target_located', {method: 'overflight', accuracyM: 551}),
    insisted: outcome('target_located'),
    wrong: outcome('target_wrong_place'), missed: outcome('target_not_found'),
    nothing: outcome('no_target_nothing'), site: outcome('no_target_site_reported')
};
const order = (seed = 's1', more = {}) => ({seed, incident: 'missing_hiker', facts: FACTS, language: 'de', ...more});
const kindsOf = state => core.project(state).messages.map(m => m.kind);
const stable = kinds => kinds.join('>');
function seedWhere(result, last) {
    for (let i = 0; i < 500; i++) { const s = core.create(order('q' + i), result, null); if (s.hidden.pending.at(-1).kind === last) return 'q' + i; }
    throw Error('no seed');
}
class Flight {
    constructor(result, {o = order(), home = 40, kt = 100, reload = true} = {}) {
        Object.assign(this, {o, home, kt, reload, now: 1e12, sec: 0, events: [], state: core.create(o, result)});
    }
    take({state, events}) {
        this.state = state;
        if (this.reload) { this.state = JSON.parse(JSON.stringify(state)); assert.deepStrictEqual(this.state, state); }
        for (const e of events) this.events.push({...e, sec: this.sec, home: this.home});
        checkPublic(this.state);
    }
    step(more = {}, facts, dt = 2) {
        this.now += dt * 1000; this.sec += dt;
        this.take(core.observe(this.state, {gsKts: this.kt, aglFt: 1500, onGround: false, simPaused: false, homeDistanceNm: this.home, ...more}, this.now, facts));
    }
    fly(sec, closing = 1, more, facts) { for (let t = 0; t < sec; t += 2) { this.home = Math.max(0, this.home - closing * this.kt / 1800); this.step(more, facts); } return this; }
    homeward() { while (this.home > 0.1) this.fly(2); return this; }
    land() { for (let i = 0; i < 30; i++) this.step({onGround: true, gsKts: 5, aglFt: 0}); this.take(core.farewell(this.state, this.now)); return this; }
}
const RESCUE = /gefunden, wonach|fündig|Vom Bodenteam (gefunden|erreicht)|Einschätzung|verletzt|found what|made the find|(Found|Reached) by the ground|assessment|injured/;
const ENDED = /aufgeklärt|Fehlalarm|cleared up|False alarm/;
// Runs after every single step: whatever is public must follow from released messages alone.
function checkPublic(state) {
    const released = state.released.map(m => m.kind), pending = state.hidden.pending;
    const open = JSON.stringify([core.project(state), ...['de', 'en'].flatMap(l => [core.news(state, l), core.texts(state, l)])]);
    if (!released.includes('found') && !released.includes('condition')) assert.doesNotMatch(open, RESCUE);
    if (!released.includes('resolved')) assert.doesNotMatch(open, ENDED);
    for (const m of pending) if (!['site_empty', 'no_trace'].includes(m.kind)) assert.ok(!open.includes(m.text.de), 'pending text is public');
    if (!released.includes('condition')) assert.ok(!open.includes('GEHEIMURSACHE'));
    if (!released.includes('resolved')) assert.ok(!open.includes('GEHEIMAUFLÖSUNG'));
    assert.ok(!/hidden|firstSec|speed/.test(JSON.stringify(core.project(state))));
}

test('all five cases, long return flight: two to four spread messages, silence near home, matching goodbye', () => {
    const expected = {
        located: 'position_passed>found>condition', rough: 'position_passed>found>condition', insisted: 'site_check>found>condition',
        wrong: 'site_check>site_empty>found>condition', nothing: 'search_continues>resolved', site: 'site_check>site_empty>resolved'
    };
    for (const [name, result] of Object.entries(RESULTS)) for (const seed of ['a', 'b', 'c', 'd']) {
        const f = new Flight(result, {o: order(seed), home: 60}).homeward(), inFlight = f.events.length;
        assert.equal(f.state.hidden.pending.length, 0, name);
        assert.ok(inFlight >= 2 && inFlight <= 4, name);
        assert.ok(f.events[0].sec >= 120 && f.events[0].sec <= 186, name);
        f.events.forEach((e, i) => { assert.ok(e.home > 5); if (i) assert.ok(e.sec - f.events[i - 1].sec >= T.minGapSec); });
        f.land();
        if (expected[name]) assert.equal(stable(kindsOf(f.state)), expected[name], name);
        const t = core.texts(f.state), view = core.project(f.state);
        assert.equal(f.events.at(-1).type, 'farewell'); assert.deepEqual(f.events.at(-1).messageIds, []);
        const word = {found: view.reported === 'contact' ? 'Vom Bodenteam erreicht' : 'Vom Bodenteam gefunden', false_alarm: 'Fehlalarm', open: 'lief bei Flugende noch'}[view.status];
        for (const text of [t.farewell, t.report, t.logbook]) assert.ok(text.includes(word), `${name}: ${text}`);
        for (const lang of ['de', 'en']) for (const text of Object.values(core.texts(f.state, lang))) assert.doesNotMatch(text, /undefined|null|\bNaN/);
    }
});
test('an open end exists only when a present target was not found, and stays rare', () => {
    let open = 0;
    for (const [name, result] of Object.entries(RESULTS)) for (let i = 0; i < 1000; i++) {
        const last = core.create(order('o' + i), result).hidden.pending.at(-1).kind;
        if (last === 'no_trace') { assert.equal(name, 'missed'); open++; }
        else assert.equal(last, RESULTS[name].targetPresent ? 'condition' : 'resolved');
    }
    assert.ok(open > 50 && open < 200, String(open));
    const f = new Flight(RESULTS.missed, {o: order(seedWhere(RESULTS.missed, 'no_trace'))}).homeward();
    assert.equal(core.project(f.state).status, 'pending');
    assert.equal(core.project(f.land().state).status, 'open');
});
test('the first message does not reveal the truth, neither in words nor in time', () => {
    for (let i = 0; i < 50; i++) for (const [a, b] of [['missed', 'nothing'], ['wrong', 'site'], ['insisted', 'site']]) for (const home of [9, 15, 60]) {
        const [x, y] = [a, b].map(n => { const f = new Flight(RESULTS[n], {o: order('t' + i), home, reload: false}); while (!f.events.length && f.home > 5) f.fly(2); return f; });
        assert.equal(x.events[0]?.sec, y.events[0]?.sec); assert.equal(x.events[0]?.text.de.split('. ')[0], y.events[0]?.text.de.split('. ')[0]);
        assert.deepEqual(core.project(core.create(order('t' + i), RESULTS[a])), core.project(core.create(order('t' + i), RESULTS[b])));
    }
});
test('precise position: earlier result and never worse, often better condition', () => {
    let better = 0, seconds = [0, 0];
    for (let i = 0; i < 100; i++) {
        const run = [RESULTS.located, RESULTS.rough].map(r => new Flight(r, {o: order('p' + i), home: 60, reload: false}).homeward());
        const level = run.map(f => core.CONDITIONS.indexOf(f.state.released.at(-1).condition));
        run.forEach((f, k) => { seconds[k] += f.events[1].sec; });
        assert.equal(level[1], 3); assert.ok(level[0] >= 2 && level[0] <= 3);
        if (level[0] < level[1]) better++;
    }
    assert.ok(better > 60 && better < 95, String(better)); assert.ok(seconds[0] < seconds[1]);
});
test('short return flights: bundled or kept for the goodbye, never lost', () => {
    for (const result of Object.values(RESULTS)) for (const home of [2, 5.5, 7, 9, 12, 16, 22]) {
        const f = new Flight(result, {home}), all = f.state.hidden.pending.map(m => m.id);
        f.homeward(); assert.ok(f.events.every(e => e.home > 5));
        f.land(); assert.deepEqual(f.events.flatMap(e => e.messageIds), all);
        if (home === 2) { assert.equal(f.events.length, 1); assert.deepEqual(f.events[0].messageIds, all); assert.doesNotMatch(f.events[0].text.de, /auf direktem Weg|Bestätigt ist dort|wird weitergesucht/); }
    }
    const f = new Flight(RESULTS.located, {home: 12}).homeward();
    assert.ok(f.events.some(e => e.messageIds.length > 1), 'nothing was bundled');
});
test('pause, menu, connection gap, restart and clock reset neither lose nor rush anything', () => {
    const plain = new Flight(RESULTS.wrong).homeward().land(), f = new Flight(RESULTS.wrong);
    f.fly(100);
    f.fly(3600, 0, {simPaused: true}); f.fly(600, 0, {inMenuOrMap: true});
    assert.equal(f.events.length, 0);
    f.now += 7200000; f.fly(10); assert.equal(f.events.length, 0); // tracker was off for two hours
    f.now -= 3600000;                                                // PC clock corrected
    f.state = core.create(order('other'), RESULTS.nothing, JSON.parse(JSON.stringify(f.state)));
    f.homeward().land();
    assert.deepEqual(kindsOf(f.state), kindsOf(plain.state)); assert.equal(core.project(f.state).messages[0].text.de, core.project(plain.state).messages[0].text.de);
    const again = core.farewell(f.state, f.now + 1); assert.deepEqual(again.events, []); assert.deepEqual(again.state, f.state);
    const late = core.observe(plain.state, {gsKts: 100, homeDistanceNm: 40}, plain.now + 2000); assert.deepEqual(late.events, []);
});
test('detour away from home and into the quiet zone: everything still arrives', () => {
    const f = new Flight(RESULTS.wrong, {home: 12}); f.fly(1500, -1); f.homeward(); f.fly(600, 0); f.fly(1800, -1); f.homeward().land();
    assert.equal(kindsOf(f.state).length, 4); assert.ok(f.events.every(e => e.type === 'farewell' || e.home > 5));
    const circling = new Flight(RESULTS.wrong, {home: 30}).fly(4000, 0);
    assert.equal(circling.state.hidden.pending.length, 0);
});
test('intermediate stop and landing elsewhere: quiet on the ground, rest in the air or with the goodbye', () => {
    const f = new Flight(RESULTS.wrong, {home: 30}); f.fly(60);
    f.fly(1200, 0, {onGround: true, gsKts: 0, aglFt: 0}); assert.equal(f.events.length, 0);
    f.fly(60, 0, {aglFt: 300}); assert.equal(f.events.length, 0);
    f.fly(10, 0); assert.equal(f.events.length, 1);
    f.land(); assert.equal(kindsOf(f.state).length, 4); assert.equal(core.project(f.state).status, 'found');
});
test('unknown home distance works; a conversation delays the news but cannot block it', () => {
    const f = new Flight(RESULTS.located); f.fly(1200, 0, {homeDistanceNm: null}); assert.equal(f.state.hidden.pending.length, 0);
    const g = new Flight(RESULTS.located); g.fly(200, 0, {}, {conversationActive: true}); assert.equal(g.events.length, 0);
    g.fly(200, 0, {}, {conversationActive: true}); assert.equal(g.events.length, 1);
});
test('"any news?" lists exactly the released messages', () => {
    const f = new Flight(RESULTS.wrong, {home: 60}); assert.deepEqual(core.news(f.state).messages, []); assert.match(core.news(f.state).text, /noch nichts/); assert.match(core.news(f.state, 'en').text, /yet/);
    while (f.home > 5) { f.fly(2); assert.deepEqual(core.news(f.state).messages.map(m => m.id), f.events.flatMap(e => e.messageIds)); }
});
test('missing or unusable planner facts fall back per part; no death, no exception', () => {
    const bad = [undefined, null, 7, 'x', [], {}, {incident: null, noTarget: 3}, {incident: {condition: 'dead', cause: 'Ein längerer gültiger Satz.'}},
        {incident: {condition: 'well', cause: 'Der Fahrer war tot, als das Team kam.'}}, {noTarget: {resolution: 'Die Person ist leider gestorben.'}}, {noTarget: {resolution: 'He was killed on the road.'}},
        {incident: {condition: 'well', cause: 'Er war schwer verletzt und konnte nicht rufen.'}}, {incident: {condition: 'well', cause: 'x'.repeat(400)}}, {noTarget: {resolution: 'kurz'}}, {noTarget: {resolution: 'Ein {{platzhalter}} blieb stehen.'}}];
    for (const facts of bad) {
        assert.equal(core.validateFacts(facts), null, JSON.stringify(facts));
        for (const incident of [...core.INCIDENTS, 'unknown', undefined]) for (const result of Object.values(RESULTS)) {
            const f = new Flight(result, {o: {seed: 'f', facts, incident}, home: 3}).land();
            assert.ok(kindsOf(f.state).length >= 2); assert.doesNotMatch(JSON.stringify(f.state.released), /undefined|\btot\b|gestorben|killed/);
        }
    }
    assert.deepEqual(core.validateFacts({incident: FACTS.incident, noTarget: {resolution: 5}}), {incident: FACTS.incident});
    assert.ok(core.validateFacts({incident: {condition: 'well', cause: 'The phone battery had died'}}).incident.cause.endsWith('died.'));
    assert.equal(core.create({}, null), null); assert.equal(core.create({}, {case: 'x'}), null);
    assert.ok(new Flight(RESULTS.nothing, {o: null, home: 3}).land().state.released.length);
});
test('planner facts appear only in the language of the mission', () => {
    const en = {incident: {condition: 'well', cause: 'SECRETCAUSE broke the contact.'}, noTarget: {resolution: 'SECRETANSWER was the reason.'}};
    for (const [result, word] of [[RESULTS.wrong, 'SECRETCAUSE'], [RESULTS.nothing, 'SECRETANSWER']]) {
        const s = new Flight(result, {o: order('l', {language: 'en', facts: en}), home: 3}).land().state;
        assert.ok(core.texts(s, 'en').farewell.includes(word)); assert.ok(!core.texts(s, 'de').farewell.includes(word));
    }
});
test('fits outcome() of the real search core and its case names', () => {
    assert.deepEqual([...core.CASES].sort(), Object.values(search.CASES).sort());
    const s = {schema: 'sar-search.v3', seed: 'x', center: {lat: 48, lon: 8}, radiusNm: 1.5, truth: 'no_contact'}, state = search.create(s);
    assert.equal(core.create(order(), search.outcome(state)), null);
    let r = search.act(s, state, {type: 'end_search', at: 1e12}); r = search.act(s, r.state, {type: 'answer_end', value: true, at: 1e12 + 1000});
    assert.equal(core.create(order(), search.outcome(r.state)).hidden.pending.at(-1).kind, 'resolved');
});

const context = {id: 'x', target: {name: 'Suchraum', lat: 48, lon: 8}, allowedIncidents: ['missing_hiker'], targetFacts: [], environmentFacts: [], facts: [], coverage: [], supplements: [], limitations: []};
const idea = {targetId: 'x', targetName: 'Suchraum', incident: 'missing_hiker', alarm: 'Überfällig', lastContact: 'Telefonat', uncertainty: 'Ort offen', searchFocus: 'Person suchen', person: {name: 'Mia', role: 'Beobachterin', gender: 'female', personality: 'ruhig'}, factIds: []};
test('planner: facts travel with the idea and never reach briefing, voice context, history or prompt', () => {
    const asked = briefing.ideaPrompt([context], [], {aftermath: true});
    assert.match(asked, /auch dir unbekannt/); assert.match(asked, /aftermath:\{incident:\{condition,cause\},noTarget:\{resolution\}\}/); assert.doesNotMatch(asked, /no_contact|truth/);
    const full = briefing.validateIdea({...idea, aftermath: FACTS}, context);
    assert.deepEqual(briefing.aftermathFacts(briefing.validateIdea(full, context)), FACTS); // choice stored and loaded again
    assert.deepEqual(briefing.validateIdea({...idea, aftermath: {incident: {condition: 'dead'}}}, context), briefing.validateIdea(idea, context));
    const contract = {}, writer = {targetId: 'x', title: 'Suche', story: 'Text', greetingSpeaker: 'Mia', greeting: 'Hallo', memory: 'm', usedFactIds: [], report: {orientationIds: []}, flightBriefing: 'Flug', flightBriefingStatus: 'ok'};
    const mission = briefing.mission(full, writer, context, contract), store = new Map(), storage = {getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v)};
    briefing.remember(storage, 'm1', mission.sarBriefing); assert.equal(briefing.history(storage).length, 1);
    const {_missionContractV4, ...plain} = mission;
    for (const value of [plain, contract, [...store.values()], briefing.voiceContext(mission.sarBriefing), briefing.writerPrompt(context, full, {context: {}, bindings: {}}, [])])
        assert.doesNotMatch(require('node:util').inspect(value, {depth: 20, maxStringLength: null}), /GEHEIM|aftermath/);
});
test('v2 orders: prompts, idea and mission are identical to the version before S4', t => {
    let source; try { source = execFileSync('git', ['show', '8153fda53:mission-sar-briefing-core.js'], {cwd: path.join(__dirname, '..'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}); } catch { return t.skip('base commit not available'); }
    const module = {exports: {}}; new Function('module', 'require', source)(module, id => require(path.join(__dirname, '..', id)));
    const old = module.exports, flight = {context: {}, bindings: {}}, writer = {targetId: 'x', title: 'Suche', story: 'Text', greetingSpeaker: 'Mia', greeting: 'Hallo', usedFactIds: [], report: {orientationIds: []}};
    assert.equal(briefing.ideaPrompt([context], []), old.ideaPrompt([context], []));
    assert.deepEqual(briefing.validateIdea(idea, context), old.validateIdea(idea, context));
    assert.equal(briefing.writerPrompt(context, idea, flight, []), old.writerPrompt(context, idea, flight, []));
    assert.deepEqual(briefing.mission(idea, writer, context, {}), old.mission(idea, writer, context, {}));
});
