'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {runTurn, SPEAK} = require('./tracker-companion-turn');

const ok = parts => ({ok: true, status: 200, json: async () => ({candidates: [{content: {parts}}]})});
const say = text => ({functionCall: {name: SPEAK, args: {text}}});
const fn = (name, args = {}, sig) => ({functionCall: {name, args}, ...(sig ? {thoughtSignature: sig} : {})});

function fake(replies) {
    const bodies = [], urls = [];
    return {bodies, urls, fetchRemote: async (url, options) => {
        urls.push(url);
        bodies.push(JSON.parse(options.body));
        const next = replies.shift();
        return typeof next === 'function' ? next(options) : next;
    }};
}
const tools = (map = {}) => ({
    declarations: () => Object.keys(map).map(name => ({name, description: name})),
    run: async ({name, args}) => map[name](args)
});

test('speech only: one request, ANY mode, sprechen declared first', async () => {
    const f = fake([ok([say('Mir geht es gut!')])]);
    const r = await runTurn({fetchRemote: f.fetchRemote, apiKey: 'k', system: 'S', input: 'Wie geht es dir?', tools: tools()});
    assert.deepEqual([r.ok, r.text, r.steps], [true, 'Mir geht es gut!', 1]);
    assert.equal(f.bodies[0].toolConfig.functionCallingConfig.mode, 'ANY');
    assert.equal(f.bodies[0].tools[0].functionDeclarations[0].name, SPEAK);
    assert.match(f.urls[0], /gemini-3\.5-flash-lite:generateContent$/);
});

test('a read tool feeds a second step; responses follow call order and the signature is resent', async () => {
    const f = fake([ok([say('Moment.'), fn('check_fuel', {}, 'SIG')]), ok([say('Wir haben 82 Liter.')])]);
    const r = await runTurn({fetchRemote: f.fetchRemote, apiKey: 'k', system: 'S', input: 'Sprit?',
        tools: tools({check_fuel: () => ({response: {liter: 82}})})});
    assert.equal(r.text, 'Wir haben 82 Liter.');
    assert.equal(r.filler, 'Moment.');
    const second = f.bodies[1].contents;
    assert.equal(second.at(-2).parts[1].thoughtSignature, 'SIG');
    assert.deepEqual(second.at(-1).parts.map(p => p.functionResponse.name), [SPEAK, 'check_fuel']);
    assert.deepEqual(second.at(-1).parts[1].functionResponse.response, {liter: 82});
});

test('a final tool with speech ends the turn without another request', async () => {
    const f = fake([ok([fn('ruhe'), say('Klar, ich bin still.')])]);
    const r = await runTurn({fetchRemote: f.fetchRemote, apiKey: 'k', system: 'S', input: 'Ruhe bitte',
        tools: tools({ruhe: () => ({response: {status: 'ok'}, final: true})})});
    assert.equal(f.bodies.length, 1);
    assert.equal(r.text, 'Klar, ich bin still.');
    assert.deepEqual(r.calls.map(c => c.name), ['ruhe']);
});

test('model failure falls back to the second model with the same contents; both failing reports unavailable', async () => {
    const f = fake([{ok: false, status: 429}, ok([say('Hallo!')])]);
    const lines = [];
    const r = await runTurn({fetchRemote: f.fetchRemote, apiKey: 'k', system: 'S', input: 'Hi', tools: tools(), log: l => lines.push(l)});
    assert.equal(r.text, 'Hallo!');
    assert.match(f.urls[1], /gemini-3-flash-preview/);
    assert.equal(f.bodies[1].toolConfig.functionCallingConfig.mode, 'AUTO');
    assert.deepEqual(f.bodies[0].contents, f.bodies[1].contents);
    assert.ok(lines.every(l => /^COMPANION_API CORE_TURN model=\S+ status=\w+ ms=\d+ step=\d$/.test(l)));
    const g = fake([{ok: false, status: 500}, {ok: false, status: 503}]);
    assert.equal((await runTurn({fetchRemote: g.fetchRemote, apiKey: 'k', system: 'S', input: 'Hi', tools: tools()})).error, 'unavailable');
});

test('a hanging request times out per attempt; an aborted turn stops without fallback', async () => {
    const hang = options => new Promise((_, reject) => {
        if (options.signal.aborted) return reject(Error('abort'));
        options.signal.addEventListener('abort', () => reject(Error('abort')));
    });
    const f = fake([hang, ok([say('Da bin ich.')])]);
    const r = await runTurn({fetchRemote: f.fetchRemote, apiKey: 'k', system: 'S', input: 'Hi', tools: tools(), attemptMs: 30});
    assert.equal(r.text, 'Da bin ich.');
    const controller = new AbortController();
    const g = fake([options => { controller.abort(); return hang(options); }, ok([say('nie')])]);
    const s = await runTurn({fetchRemote: g.fetchRemote, apiKey: 'k', system: 'S', input: 'Hi', tools: tools(), signal: controller.signal});
    assert.equal(s.error, 'aborted');
    assert.equal(g.bodies.length, 1);
});

test('history is replayed as plain turns and an empty answer is reported, not invented', async () => {
    const f = fake([ok([])]);
    const r = await runTurn({fetchRemote: f.fetchRemote, apiKey: 'k', system: 'S', input: 'Und?',
        history: [{user: 'Hallo', model: 'Hi!'}], tools: tools()});
    assert.equal(r.error, 'empty');
    assert.deepEqual(f.bodies[0].contents.map(c => c.role), ['user', 'model', 'user']);
});

test('a fixed sentence from a tool ends the turn and replaces the model words', async () => {
    const f = fake([ok([say('Erledigt!'), fn('set_standby', {frequenz: '119.155'})])]);
    const r = await runTurn({fetchRemote: f.fetchRemote, apiKey: 'k', system: 'S', input: 'Standby',
        tools: tools({set_standby: () => ({response: {status: 'vorschlag'}, final: true, speak: 'Soll ich 119.155 ins Standby drehen?'})})});
    assert.deepEqual([r.text, r.fixed, f.bodies.length], ['Soll ich 119.155 ins Standby drehen?', true, 1]);
});

test('the last step offers only speech, so a tool loop ends with an honest sentence', async () => {
    const {runTurn} = require('./tracker-companion-turn');
    const seen = [];
    let n = 0;
    const fetchRemote = async (url, request) => {
        const body = JSON.parse(request.body);
        seen.push(body.tools[0].functionDeclarations.map(d => d.name));
        n++;
        const parts = n < 4 ? [{functionCall: {name: 'funkliste', args: {}}}] : [{functionCall: {name: 'sprechen', args: {text: 'Langen finde ich in der Liste nicht.'}}}];
        return {ok: true, status: 200, json: async () => ({candidates: [{content: {parts}}]})};
    };
    const tools = {declarations: () => [{name: 'funkliste', description: 'x'}], run: async () => ({response: {fehler: 'nicht gefunden'}})};
    const r = await runTurn({fetchRemote, apiKey: 'k', system: 's', input: 'Langen ins Standby', tools});
    assert.equal(r.ok, true);
    assert.equal(r.text, 'Langen finde ich in der Liste nicht.');
    assert.equal(r.steps, 4);
    assert.deepEqual(seen.at(-1), ['sprechen']);
    assert.deepEqual(seen[0], ['sprechen', 'funkliste']);
});
