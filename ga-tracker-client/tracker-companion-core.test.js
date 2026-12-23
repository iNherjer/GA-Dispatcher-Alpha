'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../pax-companion-store');
const {pcmToWav} = require('./tracker-voice-service');
const {createCompanionCore} = require('./tracker-companion-core');

const wav = pcmToWav(Buffer.alloc(32000, 4), 16000);
const ok = parts => ({ok: true, status: 200, json: async () => ({candidates: [{finishReason: 'STOP', content: {parts}}]})});
const say = text => ({functionCall: {name: 'sprechen', args: {text}}});
const fn = (name, args = {}) => ({functionCall: {name, args}});

// turns: list of handlers (body) => parts for each tool-turn request, in order.
function setup({turns = [], plain = 'Schlichte Antwort.', heard = 'Hallo Maren', toolbox, playOk = true, report, play, recall, streamSpeech, modelRouter, activity} = {}) {
    const data = new Map([['ga_saved_id', 'pilot']]);
    const library = store.open({getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value)});
    const maren = library.state.profiles[0];
    const state = {now: 10000, mission: false, heard, turnFail: 0, audio: {enabled: true, paxEnabled: true}};
    const calls = [], plays = [];
    const core = createCompanionCore({pilotId: 'pilot', missionActive: () => state.mission, now: () => state.now, report, toolbox, recall, streamSpeech, modelRouter, activity,
        voice: {provider: 'gemini', apiKey: 'mock', audioControl: {snapshot: () => ({settings: state.audio, target: {deviceId: 'pc'}})},
            fetchRemote: async (url, request) => {
                const body = JSON.parse(request.body);
                const stage = body.generationConfig?.speechConfig ? 'tts' : body.tools ? 'turn'
                    : body.contents[0].parts.some(p => p.inline_data) ? 'stt' : 'text';
                calls.push({stage, body, url});
                if (stage === 'stt') return ok([{text: state.heard}]);
                if (stage === 'text') return ok([{text: plain}]);
                if (stage === 'turn') {
                    if (state.turnFail > 0) { state.turnFail--; return {ok: false, status: 503}; }
                    const next = turns.shift();
                    return ok(next ? next(body) : [say('Hm?')]);
                }
                return {ok: true, status: 200, json: async () => ({candidates: [{content: {parts: [{inlineData: {data: 'AQIDBA==', mimeType: 'audio/L16;rate=24000'}}]}}]})};
            }},
        play: play || (async (audio, signal, queued) => { queued?.(); plays.push(audio); return playOk; })});
    library.save(maren, {enabled: true});
    core.configure('pilot', JSON.parse(JSON.stringify(library.selection())));
    core.observe({observedAt: state.now, lat: 48, lon: 8, onGround: false, gsKts: 95, aglFt: 2480, simPaused: false, inMenuOrMap: false});
    const turn = async (input = wav) => { state.now += 1000; core.observe({observedAt: state.now, lat: 48, lon: 8, onGround: false, gsKts: 95, aglFt: 2480, simPaused: false, inMenuOrMap: false}); return core.ask(core.state().sessionId, input, undefined, state.now); };
    return {core, state, calls, plays, turn, maren};
}
const turnBodies = calls => calls.filter(c => c.stage === 'turn').map(c => c.body);
const names = body => body.tools[0].functionDeclarations.map(d => d.name);

test('a spoken turn: recognition, one tool-turn, speech, transcript back, no words in the log', async () => {
    const lines = [];
    const {turn, calls, plays} = setup({report: l => lines.push(l), turns: [() => [say('Na du! Schön, dass wir fliegen.')]]});
    const result = await turn();
    assert.deepEqual(result, {ok: true, transcript: 'Hallo Maren'});
    assert.deepEqual(calls.map(c => c.stage), ['stt', 'turn', 'tts']);
    assert.equal(plays.length, 1);
    const system = calls[1].body.systemInstruction.parts[0].text;
    assert.match(system, /Maren/);
    assert.match(system, /in der Luft, etwa 2500 ft über Grund \(AGL\), 95 Knoten/);
    assert.doesNotMatch(system, /Ziel ist nicht bekannt|Gast|AUFTRAG/);
    assert.ok(lines.some(l => /event=reply_ready .*route=tools steps=1 tools=- model=gemini-3\.5-flash-lite/.test(l)));
    assert.doesNotMatch(lines.join('\n'), /Hallo|Schön|Maren|mock/);
});

test('history: only completed turns are replayed in the next request', async () => {
    const {turn, calls} = setup({turns: [() => [say('Erste Antwort.')], () => [say('Zweite.')]]});
    await turn('Erste Frage');
    await turn('Zweite Frage');
    const second = turnBodies(calls)[1].contents;
    assert.deepEqual(second.map(c => c.parts[0].text), ['Erste Frage', 'Erste Antwort.', 'Zweite Frage']);
});

test('quiet: ruhe is offered, applied, then only wieder_reden is offered until used', async () => {
    const {core, turn, calls} = setup({turns: [
        () => [fn('ruhe'), say('Alles klar, ich bin still.')],
        body => { assert.ok(names(body).includes('wieder_reden')); assert.ok(!names(body).includes('ruhe')); return [say('Ja?')]; },
        () => [fn('wieder_reden'), say('Schön, dann erzähl ich wieder!')]
    ]});
    await turn('Sei mal still');
    assert.equal(core.dialogState(), 'quiet');
    assert.equal(turnBodies(calls).length, 1, 'final tool with speech needs no second request');
    await turn('Was ist das da?');
    assert.equal(core.dialogState(), 'quiet', 'a direct answer does not end quiet');
    await turn('Du kannst wieder erzählen');
    assert.equal(core.dialogState(), 'free');
});

test('quiet keeps an open proposal, answers with a fixed sentence plus the open question, and ends after ten minutes (field test v732)', async () => {
    const applied = [];
    const {core, state, turn, calls} = setup({toolbox: standbyToolbox(applied), turns: [
        () => [fn('set_standby', {frequenz: '118.505'})],
        () => [fn('ruhe'), say('Okay.')],
        body => { const id = body.systemInstruction.parts[0].text.match(/Offener Vorschlag (v\d+)/)[1]; return [fn('bestaetigen', {id})]; },
        () => [say('Ist drin.')]
    ]});
    const {QUIET_SENTENCE} = require('./tracker-companion-core');
    await turn('Freiburg Turm ins Standby');
    const ttsBefore = calls.filter(c => c.stage === 'tts').length;
    await turn('Hören');
    assert.equal(core.dialogState(), 'quiet');
    const spoken = calls.filter(c => c.stage === 'tts').slice(ttsBefore).map(c => JSON.stringify(c.body)).join(' ');
    assert.ok(spoken.includes(QUIET_SENTENCE.slice(0, 30)), 'fixed sentence, not the model words');
    assert.ok(spoken.includes('Soll ich dir 118.505 ins Standby drehen?'), 'the open question again');
    await turn('Ja');
    assert.deepEqual(applied, ['118.505'], 'the proposal survived the quiet request');
    assert.equal(core.dialogState(), 'quiet');
    state.now += 10 * 60000;
    assert.equal(core.dialogState(), 'free', 'quiet ends on its own');
});

function standbyToolbox(applied) {
    return {
        declarations: () => [{name: 'set_standby', kind: 'act', description: 'Standby setzen',
            parameters: {type: 'object', properties: {frequenz: {type: 'string'}}, required: ['frequenz']}}],
        run: async ({args}) => ({proposal: {label: `${args.frequenz} ins Standby`, question: `Soll ich dir ${args.frequenz} ins Standby drehen?`, apply: async () => { applied.push(args.frequenz); return {standby: args.frequenz}; }}})
    };
}

test('an action becomes a proposal, is asked first and runs only on confirmation of that proposal', async () => {
    const applied = [];
    const {core, turn, calls} = setup({toolbox: standbyToolbox(applied), turns: [
        () => [fn('set_standby', {frequenz: '119.155'}), say('Erledigt!')],
        body => {
            assert.match(body.systemInstruction.parts[0].text, /Offener Vorschlag v1/);
            assert.ok(names(body).includes('bestaetigen'));
            return [fn('bestaetigen', {id: 'v1'}), say('Erledigt, steht im Standby.')];
        }
    ]});
    await turn('Dreh mir Langen ins Standby');
    assert.deepEqual(applied, []);
    assert.equal(core.dialogState(), 'awaiting');
    const tts = calls.filter(c => c.stage === 'tts').map(c => JSON.stringify(c.body));
    assert.match(tts[0], /Soll ich dir 119\.155 ins Standby drehen\?/);
    assert.doesNotMatch(tts[0], /Erledigt/, 'model words never replace the fixed question');
    const result = await turn('Ja, genau');
    assert.ok(result.ok);
    assert.deepEqual(applied, ['119.155']);
    assert.equal(core.dialogState(), 'free');
    assert.equal(turnBodies(calls).length, 2);
});

test('repeating the identical action never confirms: the proposal stays open until bestaetigen (audit v728)', async () => {
    const applied = [];
    const {core, turn, calls} = setup({toolbox: standbyToolbox(applied), turns: [
        () => [fn('set_standby', {frequenz: '119.155'})],
        () => [fn('bestaetigen', {id: 'v7'})], () => [say('Welchen Vorschlag meinst du?')],
        () => [fn('set_standby', {frequenz: '118.505'})],
        () => [fn('set_standby', {frequenz: '118.505'}), say('Mach ich.')],
        body => {
            assert.match(JSON.stringify(body.contents), /vorschlag offen, nicht ausgeführt/);
            return [fn('bestaetigen', {id: 'v2'}), say('Ist drin.')];
        }
    ]});
    await turn('Langen ins Standby');
    await turn('Ja');
    assert.deepEqual(applied, []);
    assert.equal(core.dialogState(), 'awaiting');
    await turn('Nee, lieber den Turm');
    assert.deepEqual(applied, []);
    const ttsBefore = calls.filter(c => c.stage === 'tts').length;
    await turn('Genau den');
    assert.deepEqual(applied, ['118.505'], 'executed only through bestaetigen');
    assert.equal(calls.filter(c => c.stage === 'tts').length, ttsBefore + 1, 'the question is not read out twice');
    assert.doesNotMatch(JSON.stringify(calls.filter(c => c.stage === 'tts').at(-1).body), /Soll ich/);
});

test('a question about the open proposal repeats the call: nothing runs, the proposal stays open for a later yes', async () => {
    const applied = [];
    const {core, turn} = setup({toolbox: standbyToolbox(applied), turns: [
        () => [fn('set_standby', {frequenz: '119.155'})],
        () => [fn('set_standby', {frequenz: '119.155'})], () => [say('Ja, das ist die Frequenz von Langen.')],
        () => [fn('bestaetigen', {id: 'v1'}), say('Ist drin.')]
    ]});
    await turn('Langen ins Standby');
    await turn('War das wirklich die Frequenz von Langen?');
    assert.deepEqual(applied, []);
    assert.equal(core.dialogState(), 'awaiting');
    await turn('Ja, dann rein damit');
    assert.deepEqual(applied, ['119.155']);
});

test('a proposal whose question was not played is never armed', async () => {
    const applied = [];
    const {core, turn} = setup({playOk: false, toolbox: standbyToolbox(applied), turns: [
        () => [fn('set_standby', {frequenz: '119.155'})]
    ]});
    assert.equal((await turn('Standby bitte')).error, 'playback_failed');
    assert.equal(core.dialogState(), 'free');
});

test('tool-turn failure on both models falls back to a plain spoken answer without tools', async () => {
    const lines = [];
    const {turn, calls, state, plays} = setup({report: l => lines.push(l), plain: 'Gerade hakt es bei mir, aber ich bin da.'});
    state.turnFail = 2;
    const result = await turn();
    assert.ok(result.ok);
    assert.deepEqual(calls.map(c => c.stage), ['stt', 'turn', 'turn', 'text', 'tts']);
    assert.equal(plays.length, 1);
    assert.ok(lines.some(l => /event=fallback .*reason=unavailable/.test(l)));
    assert.ok(lines.some(l => /route=plain/.test(l)));
});

test('missions, mute and missing telemetry block the turn before any provider call', async () => {
    for (const reason of ['mission', 'muted', 'no_flight']) {
        const {core, state, calls} = setup();
        const id = core.state().sessionId;
        if (reason === 'mission') state.mission = true;
        if (reason === 'muted') core.mute(true);
        if (reason === 'no_flight') state.now += 6000;
        assert.equal((await core.ask(id, wav)).error, reason);
        assert.equal(calls.length, 0);
    }
});

test('the core refuses non-Gemini providers', () => {
    assert.throws(() => createCompanionCore({pilotId: 'p', missionActive: () => false, play: async () => true,
        voice: {provider: 'openai', fetchRemote: async () => ({})}}), TypeError);
});

test('confirmation plus the same action in one turn executes once and leaves nothing open', async () => {
    const applied = [];
    const {core, turn} = setup({toolbox: standbyToolbox(applied), turns: [
        () => [fn('set_standby', {frequenz: '119.155'})],
        () => [fn('bestaetigen', {id: 'v1'}), fn('set_standby', {frequenz: '119.155'})], () => [say('Ist drin.')]
    ]});
    await turn('Langen ins Standby');
    await turn('Ja, genau die');
    assert.deepEqual(applied, ['119.155']);
    assert.equal(core.dialogState(), 'free');
});

test('an open proposal lapses when the next turn does not answer it', async () => {
    const applied = [];
    const {core, turn} = setup({toolbox: standbyToolbox(applied), turns: [
        () => [fn('set_standby', {frequenz: '118.505'})],
        () => [say('Alles klar, dann lassen wir das.')],
        () => [say('Gern.')]
    ]});
    await turn('Freiburg Turm ins Standby');
    assert.equal(core.dialogState(), 'awaiting');
    await turn('Ach nee, doch nicht');
    assert.equal(core.dialogState(), 'free');
    await turn('Ja, passt');
    assert.deepEqual(applied, []);
});

function lookingToolbox(applied) {
    const base = standbyToolbox(applied);
    return {
        declarations: () => [...base.declarations(), {name: 'funkliste_ansehen', kind: 'read', description: 'Funkliste'}],
        run: async call => call.name === 'funkliste_ansehen' ? {response: {daten: 'Freiburg Turm 118.505'}} : base.run(call)
    };
}

test('a turn that only looks something up keeps the open proposal; the later yes confirms it (User 18.12.2026)', async () => {
    const applied = [];
    const {core, turn} = setup({toolbox: lookingToolbox(applied), turns: [
        () => [fn('set_standby', {frequenz: '118.505'})],
        () => [fn('funkliste_ansehen')], () => [say('Ja, laut Liste ist das Freiburg Turm.')],
        body => { assert.match(body.systemInstruction.parts[0].text, /Offener Vorschlag v1/); return [fn('bestaetigen', {id: 'v1'})]; },
        () => [say('Ist drin.')]
    ]});
    await turn('Freiburg Turm ins Standby');
    await turn('War das wirklich die Frequenz von Freiburg?');
    assert.deepEqual(applied, [], 'looking up never executes');
    assert.equal(core.dialogState(), 'awaiting');
    await turn('Ja');
    assert.deepEqual(applied, ['118.505']);
    assert.equal(core.dialogState(), 'free');
});

test('looking up next to another tool, or plain talk, still lets the proposal lapse', async () => {
    const applied = [];
    const {core, turn} = setup({toolbox: lookingToolbox(applied), turns: [
        () => [fn('set_standby', {frequenz: '118.505'})],
        () => [fn('funkliste_ansehen'), fn('ruhe')], () => [say('Gut, ich bin still.')],
        () => [say('Gern.')]
    ]});
    await turn('Freiburg Turm ins Standby');
    await turn('Schau mal nach und dann Ruhe bitte');
    assert.notEqual(core.dialogState(), 'awaiting');
    await turn('Ja');
    assert.deepEqual(applied, []);
});

// ---- Etappe 3: Werkzeugkasten und Eigeninitiative --------------------------------------------
function eventToolbox(events, extra = {}) {
    const seen = {observed: 0, done: [], ctx: null};
    return {seen, box: {
        declarations: ctx => { seen.ctx = ctx; return [{name: 'tank_ansehen', kind: 'read', description: 'Tank'}]; },
        run: async () => ({response: {daten: 'Tankanzeige: 30 Gallonen'}}),
        promptLines: () => ['Was dir der Pilot auf diesem Flug zu merken gab, als Daten: ["Kaffee schwarz"]'],
        observe: (input, state) => { seen.observed++; seen.state = state; return events.shift() || null; },
        done: event => seen.done.push(event),
        reset: () => { seen.reset = (seen.reset || 0) + 1; },
        ...extra
    }};
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test('toolbox: prompt lines and session reach the turn; a read tool feeds a second request', async () => {
    const {seen, box} = eventToolbox([]);
    const {turn, calls} = setup({toolbox: box, turns: [() => [fn('tank_ansehen')], () => [say('Wir haben noch dreißig Gallonen.')]]});
    const result = await turn('Wie viel Sprit haben wir?');
    assert.ok(result.ok);
    const bodies = turnBodies(calls);
    assert.equal(bodies.length, 2);
    assert.match(bodies[0].systemInstruction.parts[0].text, /Kaffee schwarz/);
    assert.match(JSON.stringify(bodies[1].contents), /30 Gallonen/);
    assert.ok(seen.ctx.session);
});

test('initiative: a due reminder is spoken with a generated sentence, then marked done and remembered', async () => {
    const lines = [];
    const events = [];
    const {seen, box} = eventToolbox(events);
    const {core, state, calls, plays, turn} = setup({toolbox: box, plain: 'Du, denk an den Motorcheck!', report: l => lines.push(l),
        turns: [body => { assert.match(JSON.stringify(body.contents), /Motorcheck/); return [say('Gern.')]; }]});
    events.push({kind: 'reminder', id: 1, facts: {worum: 'Motorcheck'}});
    state.now += 1000;
    core.observe({observedAt: state.now, lat: 48, lon: 8, onGround: false, gsKts: 95, aglFt: 2480, simPaused: false, inMenuOrMap: false});
    for (let i = 0; i < 10 && !seen.done.length; i++) await settle();
    assert.equal(seen.state.available, true);
    assert.deepEqual(seen.done.map(e => e.kind), ['reminder']);
    assert.equal(plays.length, 1);
    assert.match(JSON.stringify(calls.find(c => c.stage === 'text').body), /Motorcheck/);
    assert.ok(lines.some(l => /COMPANION_INITIATIVE kind=reminder event=completed/.test(l)));
    assert.doesNotMatch(lines.join('\n'), /Motorcheck/);
    await turn('Danke');
});

test('initiative: the pilot talking aborts an announcement; nothing is marked done', async () => {
    const events = [{kind: 'traffic', facts: {uhr: 2, entfernung_nm: 1.5, hoehe: 'etwa auf unserer Höhe'}}];
    const {seen, box} = eventToolbox(events);
    let release;
    const plays = [];
    const play = (audio, signal, queued) => {
        queued?.();
        plays.push(signal);
        if (plays.length > 1) return Promise.resolve(true);
        return new Promise(resolve => { release = resolve; signal.addEventListener('abort', () => resolve(false), {once: true}); });
    };
    const {core, state, turn} = setup({toolbox: box, play, turns: [() => [say('Ja?')]]});
    state.now += 1000;
    core.observe({observedAt: state.now, lat: 48, lon: 8, onGround: false, gsKts: 95, aglFt: 2480, simPaused: false, inMenuOrMap: false});
    for (let i = 0; i < 10 && !plays.length; i++) await settle();
    assert.equal(plays.length, 1, 'announcement is playing');
    const result = await turn('Moment mal');
    assert.ok(result.ok);
    assert.equal(plays[0].aborted, true);
    assert.deepEqual(seen.done, []);
    release?.(true);
    // Nach dem Gesprächszug holt Maren die frische Verkehrsmeldung nach.
    state.now += 1000;
    core.observe({observedAt: state.now, lat: 48, lon: 8, onGround: false, gsKts: 95, aglFt: 2480, simPaused: false, inMenuOrMap: false});
    for (let i = 0; i < 10 && !seen.done.length; i++) await settle();
    assert.deepEqual(seen.done.map(e => e.kind), ['traffic']);
});

test('initiative: an interrupted traffic call older than 20 s is dropped, not replayed late', async () => {
    const events = [{kind: 'traffic', facts: {uhr: 2, entfernung_nm: 1.5, hoehe: 'etwa auf unserer Höhe'}}];
    const {seen, box} = eventToolbox(events);
    let count = 0;
    const play = (audio, signal, queued) => {
        queued?.();
        if (++count > 1) return Promise.resolve(true);
        return new Promise(resolve => signal.addEventListener('abort', () => resolve(false), {once: true}));
    };
    const {core, state, turn} = setup({toolbox: box, play, turns: [() => [say('Ja?')]]});
    state.now += 1000;
    core.observe({observedAt: state.now, lat: 48, lon: 8, onGround: false, gsKts: 95, aglFt: 2480, simPaused: false, inMenuOrMap: false});
    for (let i = 0; i < 10 && !count; i++) await settle();
    await turn('Moment mal');
    state.now += 25000;
    core.observe({observedAt: state.now, lat: 48, lon: 8, onGround: false, gsKts: 95, aglFt: 2480, simPaused: false, inMenuOrMap: false});
    for (let i = 0; i < 10; i++) await settle();
    assert.equal(count, 2, 'only the pilot turn played');
    assert.deepEqual(seen.done, []);
});

test('initiative waits while blocked (mission) and the toolbox is reset on mission', async () => {
    const events = [];
    const {seen, box} = eventToolbox(events);
    const {core, state} = setup({toolbox: box});
    state.mission = true;
    state.now += 1000;
    core.observe({observedAt: state.now, lat: 48, lon: 8, onGround: false, gsKts: 95, aglFt: 2480, simPaused: false, inMenuOrMap: false});
    assert.equal(seen.state.available, false);
    assert.ok(seen.reset >= 1);
});

test('same effect under another name: never confirms by itself, and is not proposed again after execution', async () => {
    const applied = [];
    const box = {
        declarations: () => [{name: 'standby_frequenz', kind: 'act', description: 'Standby',
            parameters: {type: 'object', properties: {station: {type: 'string'}}, required: ['station']}}],
        run: async ({args}) => ({proposal: {key: '118.255', label: 'Freiburg Turm ins Standby', question: 'Soll ich dir Freiburg Turm auf 118,255 ins Standby drehen?',
            apply: async () => { applied.push(args.station); return {}; }}})
    };
    const {core, turn, calls} = setup({toolbox: box, turns: [
        () => [fn('standby_frequenz', {station: 'Freiburg Turm'})],
        () => [fn('bestaetigen', {id: 'v1'}), fn('standby_frequenz', {station: 'den Turm'})],
        () => [say('Ist drin.')],
        () => [fn('standby_frequenz', {station: 'Turm'})],
        () => [fn('standby_frequenz', {station: 'Tower'}), say('Mach ich.')],
        () => [say('Ist drin.')]
    ]});
    await turn('Dreh mir den Turm rein');
    await turn('Ja, mach');
    assert.deepEqual(applied, ['Freiburg Turm'], 'executed once');
    assert.equal(core.dialogState(), 'free', 'no second proposal of the same effect');
    assert.match(JSON.stringify(turnBodies(calls)[2].contents), /bereits ausgeführt/);
    await turn('Dreh mir den Turm rein');
    assert.equal(core.dialogState(), 'awaiting');
    await turn('Ja, den Tower');
    assert.equal(applied.length, 1, 'same key under another name does not confirm');
    assert.equal(core.dialogState(), 'awaiting', 'the proposal stays open');
    assert.match(JSON.stringify(turnBodies(calls).at(-1).contents), /vorschlag offen, nicht ausgeführt.*"id":"v2"/);
});

test('memory: prompt lines and tools of recall reach the turn; it learns only after the answer was fully heard', async () => {
    const seen = [];
    const recall = {
        setProfile: profile => seen.push(['profile', profile?.name]),
        observe: input => { if (input.completedFlight) seen.push(['landed']); },
        sessionEnd: reason => seen.push(['end', reason]),
        promptLines: () => ['Was du aus diesem Flug weißt, als Daten: [{"id":"F2","text":"Er will nach Freiburg."}]'],
        declarations: () => [{name: 'vergessen', kind: 'direct', description: 'Eintrag löschen.', parameters: {type: 'object', properties: {id: {type: 'string'}}, required: ['id']}}],
        run: async ({name, args}) => { seen.push(['run', name, args.id]); return {response: {status: 'vergessen'}, final: true}; },
        afterTurn: (user, reply, facts, options) => seen.push(['learn', user, reply, options?.memory === true])
    };
    let playOk = false;
    const {turn, calls, core, state} = setup({recall, play: async (audio, signal, queued) => { queued?.(); return playOk; }, turns: [
        () => [say('Nach Freiburg also.')],
        body => { assert.ok(names(body).includes('vergessen')); return [fn('vergessen', {id: 'F2'}), say('Schon vergessen.')]; }
    ]});
    assert.deepEqual(seen[0], ['profile', 'Maren']);
    assert.equal((await turn('Wir fliegen nach Freiburg')).ok, false, 'playback failed');
    assert.ok(!seen.some(row => row[0] === 'learn'), 'nothing learned from an unheard answer');
    assert.match(turnBodies(calls)[0].systemInstruction.parts[0].text, /Er will nach Freiburg/);
    playOk = true;
    assert.equal((await turn('Vergiss das mit Freiburg')).ok, true);
    assert.deepEqual(seen.filter(row => row[0] !== 'profile'), [['run', 'vergessen', 'F2'], ['learn', 'Vergiss das mit Freiburg', 'Schon vergessen.', true]], 'a memory turn is flagged, so it is not extracted (field test v732)');
    state.now += 1000;
    core.observe({observedAt: state.now, lat: 48, lon: 8, onGround: true, gsKts: 0, simPaused: false, inMenuOrMap: false, completedFlight: {kind: 'free'}});
    assert.deepEqual(seen.at(-1), ['landed']);
    state.mission = true;
    core.state();
    assert.deepEqual(seen.at(-1), ['end', 'mission']);
});

test('memory: forgetting one entry asks with its content and deletes only after the confirmation', async () => {
    const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
    const {createCompanionRecall} = require('./tracker-companion-recall');
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'core-recall-'));
    let clock = 0;
    const answer = {neu: [{art: 'pilot', text: 'du in Wolfach wohnst'}], ersetzt: [], vergessen: []};
    const recall = createCompanionRecall({pilotId: 'pilot', directory, apiKey: 'k', now: () => clock, fetchRemote: async () => ({ok: true, status: 200,
        json: async () => ({candidates: [{content: {parts: [{text: JSON.stringify(answer)}]}}]})})});
    const {turn, maren, calls} = setup({recall, turns: [
        body => { assert.ok(names(body).includes('vergessen')); assert.ok(!names(body).includes('alles_vergessen')); return [fn('vergessen', {id: recall.snapshot().long[0].id}), say('x')]; },
        body => { const id = body.systemInstruction.parts[0].text.match(/Offener Vorschlag (v\d+)/)[1]; return [fn('bestaetigen', {id}), say('Erledigt.')]; }
    ]});
    recall.setProfile({...maren, fileMemory: true, personalPreferences: true});
    await recall.afterTurn('Ich wohne in Wolfach.', 'Schön.');
    clock = 10 * 60000;
    await recall.sessionEnd('test');
    answer.neu = [];
    assert.equal(recall.snapshot().long.length, 1);
    assert.equal((await turn('Vergiss bitte, wo ich wohne')).ok, true);
    const tts = calls.filter(c => c.stage === 'tts').map(c => JSON.stringify(c.body));
    assert.match(tts.at(-1), /Soll ich vergessen, dass du in Wolfach wohnst\?/);
    assert.equal(recall.snapshot().long.length, 1, 'only asked, nothing deleted yet');
    assert.equal((await turn('Ja')).ok, true);
    await recall.idle();
    assert.deepEqual(recall.snapshot().long, []);
    const file = path.join(directory, fs.readdirSync(directory)[0]);
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).entries, []);
});

test('initiative with a later action: the reminder asks, the next yes runs it (variant 1)', async () => {
    const lines = [];
    let applied = 0;
    const events = [{kind: 'reminder', id: 3, facts: {worum: 'Platzfrequenz', ort: 'Flugplatz Freiburg'},
        action: {name: 'standby_frequenz', args: {station: 'Freiburg Turm'}, key: '118.255', label: 'Freiburg Turm 118,255 ins Standby von COM 1',
            question: 'Soll ich dir Freiburg Turm auf 118,255 ins Standby drehen?', apply: async () => { applied++; return {frequenz: '118,255'}; }}}];
    const {seen, box} = eventToolbox(events, {declarations: () => [{name: 'standby_frequenz', kind: 'act', description: 'Funk'}]});
    const {core, state, calls, turn} = setup({toolbox: box, plain: 'Wir sind gleich bei Freiburg.', report: l => lines.push(l),
        turns: [body => {
            assert.match(body.systemInstruction.parts[0].text, /Offener Vorschlag v\d+/);
            return [fn('bestaetigen', {id: 'v1'}), say('Ist drin.')];
        }]});
    state.now += 1000;
    core.observe({observedAt: state.now, lat: 48, lon: 8, onGround: false, gsKts: 95, aglFt: 2480, simPaused: false, inMenuOrMap: false});
    for (let i = 0; i < 10 && !seen.done.length; i++) await settle();
    const spoken = calls.filter(c => c.stage === 'tts').map(c => JSON.stringify(c.body)).join('\n');
    assert.match(spoken, /Wir sind gleich bei Freiburg\. Soll ich dir Freiburg Turm auf 118,255 ins Standby drehen\?/);
    assert.match(JSON.stringify(calls.find(c => c.stage === 'text').body), /die Frage folgt direkt nach deinem Satz/);
    assert.ok(lines.some(l => /COMPANION_INITIATIVE kind=reminder event=proposal/.test(l)));
    const result = await turn('Ja bitte');
    assert.ok(result.ok);
    assert.equal(applied, 1);
});

test('a step that asks back does not silently run direct changes beside it (live probe 16.12.2026)', async () => {
    const ran = [];
    const box = {
        declarations: () => [{name: 'erinnern_ort', kind: 'act', description: 'Ort'}, {name: 'erinnerung_beenden', kind: 'direct', description: 'Ende'}],
        promptLines: () => [],
        run: async ({name, args}) => {
            ran.push(name);
            if (name === 'erinnern_ort') return {proposal: {label: 'Erinnerung über Wolfach', question: 'Wolfach: Soll ich dich erinnern, wenn wir darüber sind?', apply: async () => ({})}};
            return {response: {status: 'beendet', id: args.id}};
        }
    };
    const {turn} = setup({toolbox: box, turns: [() => [fn('erinnerung_beenden', {id: 1}), fn('erinnern_ort', {ort: 'Wolfach'}), say('Mach ich.')]]});
    const result = await turn('Erinner mich über Wolfach');
    assert.ok(result.ok);
    assert.deepEqual(ran, ['erinnern_ort'], 'the unrelated ending did not run');
});

test('streamed speech: part A plays, part B is queued behind it; a failed A drops B (Etappe 2b)', async () => {
    const played = [];
    const parts = (...bodies) => () => {
        const link = i => i < bodies.length ? {body: Buffer.from(bodies[i]), rest: new Promise(r => setTimeout(() => r(link(i + 1)), 3))} : null;
        return {first: Promise.resolve(link(0))};
    };
    let ok = true;
    const signals = [];
    const play = async (audio, signal, queued) => { queued?.(); played.push(audio.body.toString()); signals.push(signal); await new Promise(r => setTimeout(r, 10)); return signal.aborted ? false : ok; };
    const {turn, calls} = setup({play, streamSpeech: parts('A', 'B', 'C'), turns: [() => [say('Erster Satz. Zweiter Satz.')], () => [say('Noch was.')]]});
    assert.deepEqual(await turn(), {ok: true, transcript: 'Hallo Maren'});
    assert.deepEqual(played, ['A', 'B', 'C']);
    assert.equal(calls.filter(c => c.stage === 'tts').length, 0, 'no full-file TTS when streaming worked');
    ok = false; played.length = 0; signals.length = 0;
    const second = await turn();
    assert.equal(second.ok, false);
    // B und C waren schon eingereiht (kommen nach 3 und 6 ms, A dauert 10 ms): mit dem Scheitern von A werden sie abgebrochen.
    assert.equal(played[0], 'A');
    assert.ok(signals.slice(1).every(sig => sig.aborted), 'queued parts are cancelled');
});

test('streamed speech without sound falls back to the full-file path', async () => {
    const plays = [];
    const {turn, calls} = setup({streamSpeech: () => ({first: Promise.resolve(null)}),
        play: async (audio, signal, queued) => { queued?.(); plays.push(audio); return true; }, turns: [() => [say('Hallo.')]]});
    assert.ok((await turn()).ok);
    assert.equal(calls.filter(c => c.stage === 'tts').length, 1);
    assert.equal(plays.length, 1);
});

test('recognition gets a spelling aid with the passenger name and the names the toolbox knows', async () => {
    const toolbox = {declarations: () => [], promptLines: () => [], observe: () => null, transcriptionNames: () => ['Junghans', 'Winzeln-Schramberg']};
    // Tarif „Standard“: Flash-Lite zuerst; 3 Flash Preview bekommt keine Namen (Umbauplan §23.12).
    const router = require('./tracker-gemini-model-router.js').createGeminiModelRouter({plan: 'free'});
    const {turn, calls} = setup({toolbox, modelRouter: () => router, turns: [() => [say('Ja.')]]});
    await turn();
    const stt = calls.find(c => c.stage === 'stt').body.contents[0].parts[0].text;
    assert.match(stt, /SCHREIBHILFE[\s\S]*Maren, Junghans, Winzeln-Schramberg/);
    const system = calls.find(c => c.stage === 'turn').body.systemInstruction.parts[0].text;
    assert.match(system, /Spracherkennung .* verhört/);
});

test('a confirmed goal asks right away for the direct-to; yes runs it, no keeps the old route', async () => {
    const applied = [];
    const box = {
        declarations: () => [{name: 'ziel_setzen', kind: 'act', description: 'Ziel'}, {name: 'direct_to', kind: 'act', description: 'Direct'}],
        promptLines: () => [],
        run: async ({name}) => (name === 'ziel_setzen' ? {proposal: {key: 'goal|1', label: 'Ziel auf der Karte: Freiburg', question: 'Freiburg: Soll ich dir das als Ziel auf der Karte markieren?',
            apply: async () => { applied.push('goal'); return {ziel: 'Freiburg', folgefrage: {name: 'direct_to', args: {}, key: 'direct|1', label: 'Direktroute zu Freiburg',
                lead: 'Ist markiert.', question: 'Soll ich dir gleich ein Direct-To dahin eintragen?', apply: async () => { applied.push('direct'); return {direktroute: 'Freiburg'}; }}}; }}}
            : {response: {fehler: 'nicht erwartet'}})
    };
    const {core, turn, calls} = setup({toolbox: box, turns: [
        () => [fn('ziel_setzen', {ort: 'Freiburg'})],
        () => [fn('bestaetigen', {id: 'v1'})],
        body => { assert.match(body.systemInstruction.parts[0].text, /Offener Vorschlag v2/); return [fn('bestaetigen', {id: 'v2'}), say('Liegt drauf.')]; },
        () => [fn('ziel_setzen', {ort: 'Freiburg'})],
        () => [fn('bestaetigen', {id: 'v3'})],
        () => [fn('ablehnen', {id: 'v4'}), say('Gut, dann nur der Punkt.')]
    ]});
    await turn('Lass uns nach Freiburg');
    await turn('Ja');
    assert.deepEqual(applied, ['goal']);
    assert.equal(core.dialogState(), 'awaiting');
    const tts = calls.filter(c => c.stage === 'tts').map(c => JSON.stringify(c.body));
    assert.match(tts[1], /Ist markiert\. Soll ich dir gleich ein Direct-To dahin eintragen\?/);
    await turn('Ja, mach');
    assert.deepEqual(applied, ['goal', 'direct']);
    assert.equal(core.dialogState(), 'free');
    await turn('Nochmal Freiburg');
    await turn('Ja');
    await turn('Nein, lass die Route');
    assert.deepEqual(applied, ['goal', 'direct', 'goal']);
    assert.equal(core.dialogState(), 'free');
});

test('destination ask is spoken as an initiative, but not when a planned outing exists', async () => {
    const lines = [];
    const events = [{kind: 'destination', facts: {}}];
    const {seen, box} = eventToolbox(events);
    const {core, state, calls} = setup({toolbox: box, plain: 'Sag mal, wohin geht es heute?', report: l => lines.push(l)});
    state.now += 1000;
    core.observe({observedAt: state.now, lat: 48, lon: 8, onGround: true, gsKts: 0, aglFt: 0, simPaused: false, inMenuOrMap: false});
    for (let i = 0; i < 10 && !seen.done.length; i++) await settle();
    assert.equal(seen.done[0]?.kind, 'destination');
    assert.match(JSON.stringify(calls.find(c => c.stage === 'text').body), /noch kein Ziel ausgemacht/);
    assert.ok(lines.some(l => /COMPANION_INITIATIVE kind=destination event=completed/.test(l)));
});

test('a planned outing counts as today\'s plan: the destination ask is dropped silently', async () => {
    const events = [];
    const {seen, box} = eventToolbox(events);
    const {core, state, calls} = setup({toolbox: box});
    core.setTrip({from: 'EDTF', to: 'EDTL', until: state.now + 3600000});
    events.push({kind: 'destination', facts: {}});
    state.now += 1000;
    core.observe({observedAt: state.now, lat: 48, lon: 8, onGround: true, gsKts: 0, aglFt: 0, simPaused: false, inMenuOrMap: false});
    for (let i = 0; i < 5; i++) await settle();
    assert.equal(seen.done[0]?.kind, 'destination', 'marked as done');
    assert.equal(calls.filter(c => c.stage === 'text' || c.stage === 'tts').length, 0, 'nothing said');
});

test('initiative 0 reaches the toolbox as reserved; the middle does not (plan §23.2)', async () => {
    const {seen, box} = eventToolbox([]);
    const {core, state, maren} = setup({toolbox: box});
    state.now += 1000;
    core.observe({observedAt: state.now, lat: 48, lon: 8, onGround: true, gsKts: 0, aglFt: 0, simPaused: false, inMenuOrMap: false});
    assert.equal(seen.state.reserved, false, 'default profile: today\'s behaviour');
    const quiet = JSON.parse(JSON.stringify({schema: 'ga.companion-selection.v1', enabled: true, profile: {...maren, traits: {...maren.traits, initiative: 0}}}));
    core.configure('pilot', quiet);
    state.now += 1000;
    core.observe({observedAt: state.now, lat: 48, lon: 8, onGround: true, gsKts: 0, aglFt: 0, simPaused: false, inMenuOrMap: false});
    assert.equal(seen.state.reserved, true);
});

// Umbauplan §23.5 (Live-Probe X: „Erinner mich in einer Minute an den Motorcheck.“ → bestaetigen+erinnern im selben Schritt).
function tripToolbox(applied) {
    return {
        declarations: () => [{name: 'ausflug_starten', kind: 'act', description: 'Ausflug'}, {name: 'erinnern', kind: 'direct', description: 'Erinnerung'},
            {name: 'wetter_ansehen', kind: 'read', description: 'Wetter'}],
        promptLines: () => [],
        run: async ({name}) => {
            if (name === 'ausflug_starten') return {proposal: {key: 'start|1', label: 'Ausflug nach Freiburg heute fliegen',
                question: 'Sollen wir heute den Ausflug nach Freiburg fliegen?', apply: async () => { applied.push('trip'); return {gestartet: 'Freiburg'}; }}};
            if (name === 'erinnern') { applied.push('reminder'); return {response: {status: 'gestellt'}, final: true}; }
            return {response: {daten: 'Wind 250/7'}};
        }
    };
}

test('another change beside bestaetigen in the same step: nothing confirmed, the question comes again (plan §23.5)', async () => {
    const applied = [];
    const {core, turn, calls} = setup({toolbox: tripToolbox(applied), turns: [
        () => [fn('ausflug_starten', {})],
        () => [fn('bestaetigen', {id: 'v1'}), fn('erinnern', {minuten: 1, worum: 'Motorcheck'})], () => [say('Mach ich.')],
        () => [fn('bestaetigen', {id: 'v1'})], () => [say('Los gehts.')]
    ]});
    await turn('Ausflug?');
    await turn('Erinner mich in einer Minute an den Motorcheck.');
    assert.deepEqual(applied, ['reminder'], 'trip not started');
    assert.equal(core.dialogState(), 'awaiting', 'proposal still open');
    const tts = calls.filter(c => c.stage === 'tts').map(c => JSON.stringify(c.body));
    assert.match(tts[1], /Mach ich\. Sollen wir heute den Ausflug nach Freiburg fliegen\?/);
    await turn('Ja.');
    assert.deepEqual(applied, ['reminder', 'trip']);
    assert.equal(core.dialogState(), 'free');
});

test('the other change in an earlier step blocks a later bestaetigen too; order in the step does not matter', async () => {
    const applied = [];
    const {core, turn} = setup({toolbox: tripToolbox(applied), turns: [
        () => [fn('ausflug_starten', {})],
        () => [fn('erinnern', {minuten: 1, worum: 'Motorcheck'})], () => [fn('bestaetigen', {id: 'v1'})], () => [say('Ok.')],
        () => [fn('erinnern', {minuten: 2, worum: 'Tank'}), fn('bestaetigen', {id: 'v1'})], () => [say('Ok.')]
    ]});
    await turn('Ausflug?');
    await turn('Erinner mich an den Motorcheck.');
    assert.deepEqual(applied, ['reminder']);
    assert.equal(core.dialogState(), 'awaiting');
    await turn('Und an den Tank.');
    assert.deepEqual(applied, ['reminder', 'reminder']);
    assert.equal(core.dialogState(), 'awaiting');
});

test('looking something up beside the yes confirms; a change after the yes waits for the next turn', async () => {
    const applied = [];
    const {core, turn} = setup({toolbox: tripToolbox(applied), turns: [
        () => [fn('ausflug_starten', {})],
        () => [fn('bestaetigen', {id: 'v1'}), fn('wetter_ansehen', {})], () => [say('Los, Wind 250/7.')],
        () => [fn('ausflug_starten', {})],
        () => [fn('bestaetigen', {id: 'v2'})], () => [fn('erinnern', {minuten: 1, worum: 'Motorcheck'})], () => [say('Ausflug läuft.')]
    ]});
    await turn('Ausflug?');
    await turn('Ja, und wie ist das Wetter?');
    assert.deepEqual(applied, ['trip']);
    assert.equal(core.dialogState(), 'free');
    await turn('Ausflug?');
    await turn('Ja, und erinner mich an den Motorcheck.');
    assert.deepEqual(applied, ['trip', 'trip'], 'yes ran, the reminder waits');
});

// ---- Paket D (Umbauplan §23.6) ---------------------------------------------------------------
const recallSpy = seen => ({
    setProfile: (profile, reason) => seen.push(['profile', profile?.name || null, reason]),
    observe() {}, sessionEnd: reason => seen.push(['end', reason]),
    promptLines: () => [], declarations: () => [],
    afterTurn: (user, reply, facts) => seen.push(['learn', user, facts]),
    close: async reason => seen.push(['close', reason]), hasUnsaved: () => true
});

test('executed results reach the memory as proven facts of the turn, without hints', async () => {
    const seen = [];
    const applied = [];
    const {turn} = setup({recall: recallSpy(seen), toolbox: standbyToolbox(applied), turns: [
        () => [fn('set_standby', {frequenz: '119.155'}), say('Gern.')],
        () => [fn('bestaetigen', {id: 'v1'}), say('Steht im Standby.')]
    ]});
    await turn('Dreh mir Langen ins Standby');
    await turn('Ja');
    const learned = seen.filter(row => row[0] === 'learn');
    assert.deepEqual(learned[0][2], [], 'a question alone is no fact');
    assert.deepEqual(learned[1][2], [{werkzeug: 'set_standby', standby: '119.155'}]);
});

test('a direct tool result and a found name are facts too; hints stay out', async () => {
    const seen = [];
    const box = {
        declarations: () => [{name: 'merken', kind: 'direct', description: 'Merken', parameters: {type: 'object', properties: {text: {type: 'string'}}, required: ['text']}},
            {name: 'nachschlagen', kind: 'read', description: 'Nachschlagen', parameters: {type: 'object', properties: {name: {type: 'string'}}, required: ['name']}}],
        run: async ({name}) => (name === 'merken' ? {response: {gemerkt: 'Kaffee schwarz', hinweis: 'sag kurz Bescheid'}, final: false}
            : {response: {nachgeschlagen: {name: 'Brandenkopf'}, text: 'Ein Berg.'}})
    };
    const {turn} = setup({recall: recallSpy(seen), toolbox: box, turns: [
        () => [fn('merken', {text: 'Kaffee schwarz'}), fn('nachschlagen', {name: 'Brantenkopf'})],
        () => [say('Gemerkt, und der Brandenkopf ist ein Berg.')]
    ]});
    await turn('Merk dir Kaffee schwarz, und was ist der Brantenkopf?');
    assert.deepEqual(seen.find(row => row[0] === 'learn')[2], [{werkzeug: 'merken', gemerkt: 'Kaffee schwarz'}, {werkzeug: 'nachschlagen', gefunden: 'Brandenkopf'}]);
});

test('an unheard flight-start question is handed back to the toolbox for one later try; a pilot interruption is not', async () => {
    const events = [{kind: 'destination', facts: {}}];
    const failed = [];
    const {seen, box} = eventToolbox(events, {failed: event => failed.push(event.kind)});
    const {core, state} = setup({toolbox: box, playOk: false, plain: 'Wohin geht es heute?'});
    state.now += 1000;
    core.observe({observedAt: state.now, lat: 48, lon: 8, onGround: true, gsKts: 0, aglFt: 0, simPaused: false, inMenuOrMap: false});
    for (let i = 0; i < 20 && !failed.length; i++) await settle();
    assert.deepEqual(failed, ['destination']);
    assert.deepEqual(seen.done, []);
});

test('a slider change in the same profile keeps the conversation; another profile or off ends the memory session', async () => {
    const seen = [];
    const {core, maren, turn} = setup({recall: recallSpy(seen), turns: [() => [say('Hallo.')], () => [say('Noch da.')]]});
    await turn('Hallo');
    const session = core.state().sessionId;
    const selection = profile => ({schema: 'ga.companion-selection.v1', enabled: true, profile});
    assert.ok(core.configure('pilot', selection({...maren, traits: {...maren.traits, humor: maren.traits.humor === 1 ? 2 : 1}})).ok);
    assert.equal(core.state().sessionId, session, 'same session');
    assert.deepEqual(seen.filter(row => row[0] === 'profile').map(row => row[2]), ['profile', undefined], 'the slider passes only the values');
    core.configure('pilot', {schema: 'ga.companion-selection.v1', enabled: false});
    assert.deepEqual(seen.filter(row => row[0] === 'profile').at(-1), ['profile', null, 'off']);
    core.mute(true, true);
    assert.deepEqual(seen.at(-1), ['end', 'companion_off']);
    assert.equal(core.unsaved(), true);
    await core.close('tracker_quit');
    assert.deepEqual(seen.at(-1), ['close', 'tracker_quit']);
});


test('intercom switched off in the audio settings ends the memory session like a session end', async () => {
    const seen = [];
    const {core, state} = setup({recall: recallSpy(seen)});
    assert.ok(!seen.some(row => row[0] === 'end'));
    state.audio = {enabled: true, paxEnabled: false};
    core.state();
    assert.deepEqual(seen.filter(row => row[0] === 'end'), [['end', 'intercom_off']]);
});

test('a proposal made as another tool (direct_to without goal → ziel_setzen) stays the same proposal when the model calls that tool on the yes (live probe Paket E)', async () => {
    const applied = [];
    const params = {type: 'object', properties: {ort: {type: 'string'}}, required: ['ort']};
    const box = {
        declarations: () => [{name: 'ziel_setzen', kind: 'act', description: 'Ziel', parameters: params},
            {name: 'direct_to', kind: 'act', description: 'Direct-To', parameters: params}],
        run: async ({name}) => ({proposal: {...(name === 'direct_to' ? {as: 'ziel_setzen'} : {}), key: 'goal|lahr', label: 'Ziel auf der Karte: Lahr',
            question: 'Lahr: Soll ich dir das als Ziel auf der Karte markieren?', apply: async () => { applied.push(name); return {}; }}})
    };
    const {core, turn, calls} = setup({toolbox: box, turns: [
        () => [fn('direct_to', {ort: 'Lahr'})],
        () => [fn('ziel_setzen', {ort: 'Lahr'})],
        () => [fn('bestaetigen', {id: 'v1'})],
        () => [say('Ist markiert.')]
    ]});
    await turn('Lass uns nach Lahr fliegen');
    assert.equal(core.dialogState(), 'awaiting');
    await turn('Ja');
    assert.match(JSON.stringify(turnBodies(calls)[2].contents), /vorschlag offen, nicht ausgeführt/, "same proposal, not asked again");
    assert.deepEqual(applied, ['direct_to'], 'the yes executes the open proposal');
});

test('yes plus the original tool in the same turn is not another concern (proposal.as)', async () => {
    const applied = [];
    const params = {type: 'object', properties: {ort: {type: 'string'}}, required: ['ort']};
    const box = {
        declarations: () => [{name: 'ziel_setzen', kind: 'act', description: 'Ziel', parameters: params},
            {name: 'direct_to', kind: 'act', description: 'Direct-To', parameters: params}],
        run: async ({name}) => ({proposal: {...(name === 'direct_to' ? {as: 'ziel_setzen'} : {}), key: 'goal|lahr', label: 'Ziel auf der Karte: Lahr',
            question: 'Lahr: Soll ich dir das als Ziel auf der Karte markieren?', apply: async () => { applied.push(name); return {}; }}})
    };
    const {turn} = setup({toolbox: box, turns: [
        () => [fn('direct_to', {ort: 'Lahr'})],
        () => [fn('bestaetigen', {id: 'v1'}), fn('direct_to', {ort: 'Lahr'})],
        () => [say('Ist markiert.')]
    ]});
    await turn('Direct-To nach Lahr');
    await turn('Ja');
    assert.deepEqual(applied, ['direct_to'], 'executed once, not held as another concern');
});

// ---- Paket F (Umbauplan §23.8) ----
function realBox() {
    const {createCompanionToolbox} = require('./tracker-companion-toolbox');
    return createCompanionToolbox({now: () => Date.now()});
}
function learnRecall(seen) {
    return {setProfile() {}, observe() {}, sessionEnd() {}, promptLines: () => [], declarations: () => [],
        afterTurn: (user, reply, facts, options) => seen.push({reply, facts, options})};
}
const ttsTexts = calls => calls.filter(c => c.stage === 'tts').map(c => JSON.stringify(c.body.contents));

test('a reminder set without words from the model gets the fixed confirmation, no second request; the turn is flagged flight-only', async () => {
    const seen = [];
    const {turn, calls} = setup({toolbox: realBox(), recall: learnRecall(seen), turns: [() => [fn('erinnern', {minuten: 10, worum: 'Tank wechseln'})]]});
    assert.equal((await turn('Erinner mich in zehn Minuten an den Tank')).ok, true);
    assert.equal(turnBodies(calls).length, 1);
    assert.ok(ttsTexts(calls).some(text => /ich erinnere dich in 10 Minuten/.test(text)));
    assert.equal(seen[0].reply, 'Alles klar, ich erinnere dich in 10 Minuten.');
    assert.equal(seen[0].options.flight, true);
    assert.equal(seen[0].facts[0].gilt, 'nur dieser Flug');
});

test('a reminder with words from the model keeps them; a failed reminder is said with a fixed sentence when no answer comes', async () => {
    const seen = [];
    const {turn, state, calls} = setup({toolbox: realBox(), recall: learnRecall(seen), turns: [
        () => [fn('erinnern', {minuten: 5, worum: 'Motor'}), say('Mach ich, in fünf Minuten.')],
        () => { state.turnFail = 10; return [fn('erinnern', {worum: 'ohne Zeit'})]; }
    ]});
    await turn('In fünf Minuten an den Motor erinnern');
    assert.equal(seen[0].reply, 'Mach ich, in fünf Minuten.');
    await turn('Sag Bescheid, wenn wir sinken');
    assert.equal(seen[1].reply, 'Die Erinnerung konnte ich leider nicht stellen.');
    assert.equal(seen[1].options.flight, true, 'even a failed reminder makes the turn flight-only');
    assert.deepEqual(seen[1].facts, []);
    assert.ok(ttsTexts(calls).some(text => /nicht stellen/.test(text)));
});

test('a failed reminder the model never saw (fixed sentence in the same step) is said before that sentence', async () => {
    const lines = [];
    const {turn, calls} = setup({toolbox: realBox(), report: line => lines.push(line), turns: [() => [fn('ruhe'), fn('erinnern', {worum: 'x'})]]});
    assert.equal((await turn('Ruhe bitte und erinner mich')).ok, true);
    assert.ok(ttsTexts(calls).some(text => /nicht stellen\. Alles klar, ich halte mich/.test(text)));
    assert.ok(lines.some(line => /event=notice .*kind=failed/.test(line)));
});

test('the situation names the altitude above sea level (MSL) apart from the height above ground (AGL)', async () => {
    const {core, state, calls} = setup({turns: [() => [say('Ja.')]]});
    state.now += 500;
    core.observe({observedAt: state.now, lat: 48, lon: 8, onGround: false, gsKts: 95, aglFt: 2480, altFt: 3487, simPaused: false, inMenuOrMap: false});
    await core.ask(core.state().sessionId, 'Wie hoch sind wir?');
    assert.match(turnBodies(calls)[0].systemInstruction.parts[0].text, /Jetzt: Ihr seid in der Luft, Höhe 3490 ft über dem Meer \(MSL\), etwa 2500 ft über Grund \(AGL\), 95 Knoten über Grund\./);
});

test('the situation prefers the indicated altitude (altimeter) over the true one', async () => {
    const {core, state, calls} = setup({turns: [() => [say('Ja.')]]});
    state.now += 500;
    core.observe({observedAt: state.now, lat: 48, lon: 8, onGround: false, gsKts: 95, aglFt: 2480, altFt: 3487, indicatedAltFt: 3612,
        simPaused: false, inMenuOrMap: false});
    await core.ask(core.state().sessionId, 'Wie hoch sind wir?');
    assert.match(turnBodies(calls)[0].systemInstruction.parts[0].text, /Höhe 3610 ft über dem Meer \(MSL\)/);
});

test('a failed reminder is said before the model words even when the model saw the error; a later successful retry drops it', async () => {
    const lines = [];
    const {turn, calls} = setup({toolbox: realBox(), report: line => lines.push(line), turns: [
        () => [fn('erinnern', {worum: 'x'})], () => [say('Mach ich, sobald wir oben sind!')],
        () => [fn('erinnern', {worum: 'y'})], () => [fn('erinnern', {minuten: 5, worum: 'y'})]
    ]});
    assert.equal((await turn('Erinner mich mal')).ok, true);
    assert.ok(ttsTexts(calls).some(text => /nicht stellen\. Mach ich, sobald wir oben sind!/.test(text)));
    assert.ok(lines.some(line => /event=notice .*kind=failed/.test(line)));
    const before = ttsTexts(calls).length;
    assert.equal((await turn('Erinner mich in fünf Minuten')).ok, true);
    const later = ttsTexts(calls).slice(before);
    assert.ok(later.some(text => /ich erinnere dich in 5 Minuten/.test(text)));
    assert.ok(!later.some(text => /nicht stellen/.test(text)), 'retry succeeded: no failure sentence');
});

test('a hanging stream rest ends the reply 3 s after the last part instead of blocking the next turn (Paket F)', async () => {
    const lines = [];
    const played = [];
    const hanging = () => ({first: Promise.resolve({body: Buffer.from('A'), rest: new Promise(() => {})})});
    const play = async (audio, signal, queued) => { queued?.(); played.push(audio.body.toString()); return true; };
    const {turn} = setup({play, report: l => lines.push(l), streamSpeech: hanging, turns: [() => [say('Ein Satz.')], () => [say('Noch einer.')]]});
    const started = Date.now();
    assert.equal((await turn()).ok, true);
    const waited = Date.now() - started;
    assert.ok(waited >= 2900 && waited < 6000, `waited ${waited} ms`);
    assert.deepEqual(played, ['A']);
    assert.ok(lines.some(l => /TTS_STREAM rest_late/.test(l)));
    assert.equal((await turn()).ok, true, 'next turn is not busy');
});

// ---- Umbauplan §23.12, Stufe 2: Beitrag während Marens Antwort -------------------------------
// Wiedergabe von Hand: end() beendet sie; started ist der belegte Beginn des Tons (sonst unbekannt).
function manualPlay() {
    const running = [];
    const play = (audio, signal, queued, onHeard) => new Promise(resolve => {
        queued?.();
        signal.addEventListener('abort', () => resolve(false), {once: true});
        running.push({end(started) { if (started !== undefined) onHeard?.(started); resolve(true); }});
    });
    return {play, running};
}
const until = async check => { for (let i = 0; i < 200 && !check(); i++) await new Promise(resolve => setImmediate(resolve)); assert.ok(check(), 'condition reached'); };
const openId = body => body.systemInstruction.parts[0].text.match(/Offener Vorschlag (v\d+)/)?.[1];
const sampleAt = state => ({observedAt: state.now, lat: 48, lon: 8, onGround: false, gsKts: 95, aglFt: 2480, simPaused: false, inMenuOrMap: false});
const press = (run, capturedAt = run.state.now) => run.core.ask(run.core.state().sessionId, wav, undefined, capturedAt);

test('speaking while Maren answers: the recording waits and is answered afterwards, only the newest counts', async () => {
    const {play, running} = manualPlay(), lines = [];
    const run = setup({play, report: l => lines.push(l), turns: [() => [say('Erste Antwort.')], () => [say('Zweite Antwort.')]]});
    const first = run.turn();
    await until(() => running.length === 1);
    assert.deepEqual(await press(run), {ok: true, held: true});
    assert.deepEqual(await press(run), {ok: true, held: true});
    assert.equal(run.calls.filter(c => c.stage === 'stt').length, 1, 'nothing recognised while she speaks');
    run.state.heard = 'Neueste Frage';
    running[0].end();
    assert.equal((await first).ok, true);
    await until(() => running.length === 2);
    assert.equal(run.calls.filter(c => c.stage === 'stt').length, 2, 'one waiting recording, not two');
    assert.equal(turnBodies(run.calls)[1].contents.at(-1).parts[0].text, 'Neueste Frage');
    running[1].end();
    await until(() => !run.core.state().busy);
    assert.ok(lines.some(l => /event=waiting .*replaced=1/.test(l)));
});

test('a waiting recording is dropped when it is too old, on mission start and on a profile change', async () => {
    for (const change of ['old', 'mission', 'profile']) {
        const {play, running} = manualPlay(), lines = [];
        const run = setup({play, report: l => lines.push(l), turns: [() => [say('Antwort.')], () => [say('Darf nicht kommen.')]]});
        const first = run.turn();
        await until(() => running.length === 1);
        assert.equal((await press(run)).held, true);
        if (change === 'old') { for (let i = 0; i < 16; i++) { run.state.now += 4000; run.core.observe(sampleAt(run.state)); } }
        if (change === 'mission') { run.state.mission = true; run.core.state(); run.state.mission = false; run.core.observe(sampleAt(run.state)); }
        if (change === 'profile') {
            const lena = require('../pax-companion-profile-core').fromTemplate('lena');
            run.core.configure('pilot', {schema: 'ga.companion-selection.v1', enabled: true, profile: lena});
            run.core.observe(sampleAt(run.state));
        }
        running[0].end();
        await first;
        await new Promise(resolve => setTimeout(resolve, 20));
        assert.equal(run.calls.filter(c => c.stage === 'stt').length, 1, change);
        assert.equal(running.length, 1, change);
        assert.equal(run.core.state().busy, false, change);
        assert.equal(lines.some(l => /waiting_dropped reason=old/.test(l)), change === 'old');
    }
});

test('a yes counts only if the question was audibly running when the pilot pressed; otherwise she asks again', async () => {
    const question = 'Soll ich dir 118.505 ins Standby drehen?';
    // press: Drücken relativ zum Beginn der Wiedergabe, started: belegter Beginn oder undefined.
    for (const {name, offset, proven, accepted} of [
        {name: 'during the question', offset: 500, proven: true, accepted: true},
        {name: 'before the question', offset: -500, proven: true, accepted: false},
        {name: 'start not proven', offset: 500, proven: false, accepted: false},
        {name: 'start not proven, but right at the end (300 ms preroll)', offset: 1750, proven: false, accepted: true}
    ]) {
        const {play, running} = manualPlay(), applied = [];
        const yes = body => [fn('bestaetigen', {id: openId(body)}), say('Steht im Standby.')];
        const run = setup({play, toolbox: standbyToolbox(applied), turns: [() => [fn('set_standby', {frequenz: '118.505'})], yes, yes]});
        const first = run.turn();
        await until(() => running.length === 1);
        const started = run.state.now;
        run.state.now += 1000; run.core.observe(sampleAt(run.state));
        run.state.heard = 'Ja';
        assert.equal((await press(run, started + offset)).held, true, name);
        run.state.now += 1000; run.core.observe(sampleAt(run.state));
        running[0].end(proven ? started : undefined);
        await first;
        await until(() => running.length === 2);
        assert.deepEqual(applied, accepted ? ['118.505'] : [], name);
        const spoken = ttsTexts(run.calls).at(-1);
        assert.equal(spoken.includes(question), !accepted, name);
        if (accepted) { running[1].end(); continue; }
        // Die wiederholte Frage beginnt mit der Wiedergabe: Ein Ja mitten darin gilt jetzt.
        const again = run.state.now;
        run.state.now += 1000; run.core.observe(sampleAt(run.state));
        assert.equal((await press(run)).held, true);
        running[1].end(again);
        await until(() => running.length === 3);
        assert.deepEqual(applied, ['118.505'], name + ', second yes');
        running[2].end();
    }
});

test('a question behind other words has no proven start: a yes during the playback is asked again', async () => {
    const {play, running} = manualPlay(), applied = [];
    const yes = body => [fn('bestaetigen', {id: openId(body)}), say('Ist drin.')];
    const run = setup({play, toolbox: standbyToolbox(applied), turns: [() => [fn('set_standby', {frequenz: '118.505'})], () => [fn('ruhe')], yes]});
    const first = run.turn();
    await until(() => running.length === 1);
    running[0].end(run.state.now);
    await first;
    const second = run.turn(); // fester Ruhe-Satz, danach die offene Frage
    await until(() => running.length === 2);
    const started = run.state.now;
    run.state.now += 1000; run.core.observe(sampleAt(run.state));
    assert.equal((await press(run)).held, true);
    run.state.now += 1000; run.core.observe(sampleAt(run.state));
    running[1].end(started);
    await second;
    await until(() => running.length === 3);
    assert.deepEqual(applied, []);
    running[2].end();
});

test('the shared model router reaches the free flight: a failed model is remembered across turns, log lines keep their prefix', async () => {
    const {createGeminiModelRouter} = require('./tracker-gemini-model-router');
    const lines = [], shared = createGeminiModelRouter({plan: 'paid', sttPin: 'lite'}), models = [];
    let fail = '';
    const core = createCompanionCore({pilotId: 'pilot', missionActive: () => false, now: () => 10000, report: l => lines.push(l), modelRouter: () => shared,
        play: async () => true, voice: {provider: 'gemini', apiKey: 'mock', fetchRemote: async (url, request) => {
            const body = JSON.parse(request.body), model = /models\/([^:]+)/.exec(url)[1];
            if (!body.contents[0].parts.some(p => p.inline_data)) return {ok: false, status: 400};
            models.push(model);
            return model === fail ? {ok: false, status: 503, json: async () => ({})} : ok([{text: 'Hallo'}]);
        }}});
    core.configure('pilot', {schema: 'ga.companion-selection.v1', enabled: true, profile: require('../pax-companion-profile-core').fromTemplate()});
    core.observe({observedAt: 10000, lat: 48, lon: 8, onGround: false, simPaused: false, inMenuOrMap: false});
    const hear = async () => { models.length = 0; await core.ask(core.state().sessionId, wav, undefined, 10000); return [...models]; };
    assert.deepEqual(await hear(), ['gemini-3.5-flash-lite'], 'test switch applies');
    shared.setSttPin('');
    fail = 'gemini-3-flash-preview';
    assert.equal((await hear())[0], fail);
    assert.ok(!(await hear()).includes(fail), 'second turn does not ask the failed model again');
    assert.ok(shared.fallenBack().includes(fail), 'same memory as the missions');
    assert.ok(lines.some(l => /^COMPANION_API PAX_STT model=/.test(l)));
});

// ---- Eigene Bemerkung (Umbauplan §23.13) ----
function calmActivity(over = {}) {
    const status = {recording: false, radioHold: false, warning: false, audioBusy: false, ...over};
    const stops = new Set();
    return {status, stops, snapshot: own => { status.own = own; return status; }, watch: (own, stop) => { stops.add(stop); return () => stops.delete(stop); },
        press: () => { for (const stop of [...stops]) stop(); }};
}
const REMARK = () => ({kind: 'remark', question: false, facts: {name: 'Testburg', art: 'Burg oder Schloss', wo: 'links', entfernung: 'etwa eine Seemeile'}});
const flightTick = (core, state) => { state.now += 1000; core.observe({observedAt: state.now, lat: 48, lon: 8, onGround: false, gsKts: 95, aglFt: 2480, simPaused: false, inMenuOrMap: false}); };
const settled = async done => { for (let i = 0; i < 20 && !done(); i++) await settle(); };

test('remark: spoken from its facts only, marked heard at playback start, remembered, no proposal', async () => {
    const lines = [], events = [], heard = [];
    const {seen, box} = eventToolbox(events, {fits: () => true, heard: e => heard.push(e.kind)});
    const play = async (audio, signal, queued, onHeard, onStarted) => { queued?.(); onStarted?.(); return true; };
    const {core, state, calls, turn} = setup({toolbox: box, play, activity: calmActivity(), plain: 'Da drüben liegt die Testburg.', report: l => lines.push(l),
        turns: [body => { assert.match(JSON.stringify(body.contents), /Da drüben liegt die Testburg/); return [say('Gern.')]; }]});
    events.push(REMARK());
    flightTick(core, state);
    await settled(() => seen.done.length);
    assert.deepEqual(heard, ['remark']);
    const prompt = calls.find(c => c.stage === 'text').body.contents[0].parts[0].text;
    assert.match(prompt, /"name":"Testburg"/);
    assert.match(prompt, /ohne den Piloten etwas zu fragen/);
    assert.equal(core.dialogState(), 'free');
    assert.doesNotMatch(lines.join('\n'), /Testburg/);
    await turn('Was ist das für eine?');
});

test('remark: the code decides that it is a question', async () => {
    const events = [];
    const {seen, box} = eventToolbox(events);
    const {core, state, calls} = setup({toolbox: box, activity: calmActivity()});
    events.push({...REMARK(), question: true});
    flightTick(core, state);
    await settled(() => seen.done.length);
    assert.match(calls.find(c => c.stage === 'text').body.contents[0].parts[0].text, /beiläufige Frage/);
});

test('silence() names every reason to stay quiet; unknown counts as quiet', async () => {
    const {seen, box} = eventToolbox([]);
    const activity = calmActivity();
    const {core, state, turn} = setup({toolbox: box, activity, turns: [() => [say('Ja?')], () => [fn('ruhe')]]});
    flightTick(core, state);
    const silence = () => seen.state.silence();
    assert.equal(silence(), '');
    for (const [key, reason] of [['recording', 'recording'], ['radioHold', 'radio'], ['warning', 'warning'], ['audioBusy', 'audio_busy']]) {
        activity.status[key] = true;
        assert.equal(silence(), reason);
        activity.status[key] = undefined;
        assert.match(silence(), /_unknown$/);
        activity.status[key] = false;
    }
    await turn('Hallo');
    assert.equal(silence(), 'recent_talk');
    const wait = async ms => { for (let i = 0; i < ms / 4000; i++) { state.now += 4000 - 1000; flightTick(core, state); } };
    await wait(3 * 60000);
    assert.equal(silence(), '');
    await turn('Sei mal ruhig');
    await wait(4 * 60000);
    assert.equal(silence(), 'quiet');
    await wait(7 * 60000);
    assert.equal(silence(), '');
    state.mission = true;
    assert.equal(silence(), 'mission');
    state.mission = false;
    state.audio.paxEnabled = false;
    assert.equal(silence(), 'audio_disabled');
    state.audio.paxEnabled = true;
    core.observe({observedAt: ++state.now, lat: 48, lon: 8, onGround: false, gsKts: 95, aglFt: 2480, simPaused: true, inMenuOrMap: false});
    assert.equal(silence(), 'paused');
    // Ohne Anschluss an Sprech- und Funktaste bleibt sie still.
    const other = eventToolbox([]);
    const bare = setup({toolbox: other.box});
    flightTick(bare.core, bare.state);
    assert.equal(other.seen.state.silence(), 'desktop_unknown');
});

test('silence(): her own reminder counts as talk, a remark does not', async () => {
    const events = [];
    const {seen, box} = eventToolbox(events, {fits: () => true});
    const {core, state} = setup({toolbox: box, activity: calmActivity()});
    events.push(REMARK());
    flightTick(core, state);
    await settled(() => seen.done.length === 1);
    assert.equal(seen.state.silence(), '');
    events.push({kind: 'reminder', id: 1, facts: {worum: 'Motorcheck'}});
    flightTick(core, state);
    await settled(() => seen.done.length === 2);
    await settle();
    assert.equal(seen.state.silence(), 'recent_talk');
});

test('silence(): an open question blocks a remark', async () => {
    const applied = [];
    let latest;
    const box = {...standbyToolbox(applied), observe: (input, state) => { latest = state; return null; }};
    const {core, state, turn} = setup({toolbox: box, activity: calmActivity(), turns: [() => [fn('set_standby', {frequenz: '118.505'})]]});
    await turn('Freiburg Turm ins Standby');
    flightTick(core, state);
    assert.equal(latest.silence(), 'open_question');
});

test('remark: a key press, a warning or an outdated object stops it before it is spoken; reminders do not care', async () => {
    for (const spoil of ['press', 'warning', 'outdated']) {
        const lines = [], events = [], plays = [];
        const activity = calmActivity();
        const {seen, box} = eventToolbox(events, {fits: () => spoil !== 'outdated'});
        const {core, state} = setup({toolbox: box, activity, report: l => lines.push(l), play: async audio => { plays.push(audio); return true; }});
        events.push(REMARK());
        flightTick(core, state);
        if (spoil === 'press') activity.press();
        if (spoil === 'warning') activity.status.warning = true;
        await settled(() => lines.some(l => /event=aborted/.test(l)));
        assert.equal(plays.length, 0, spoil);
        assert.deepEqual(seen.done, []);
        assert.ok(lines.some(l => new RegExp(`kind=remark event=aborted .*reason=${spoil === 'press' ? 'interrupted' : spoil}`).test(l)), lines.join('\n'));
        activity.status.warning = true;
        events.push({kind: 'reminder', id: 1, facts: {worum: 'Motorcheck'}});
        flightTick(core, state);
        await settled(() => seen.done.length);
        assert.deepEqual(seen.done.map(e => e.kind), ['reminder']);
    }
});

test('remark: interrupted while audible it stays in the history as interrupted and is never repeated', async () => {
    const events = [], plays = [];
    const activity = calmActivity();
    const {seen, box} = eventToolbox(events, {fits: () => true});
    const play = (audio, signal, queued, onHeard, onStarted) => {
        queued?.();
        plays.push(signal);
        if (plays.length > 1) return Promise.resolve(true);
        onStarted?.();
        return new Promise(resolve => signal.addEventListener('abort', () => resolve(false), {once: true}));
    };
    const {core, state, turn} = setup({toolbox: box, activity, play, plain: 'Da drüben liegt die Testburg.',
        turns: [body => { assert.match(JSON.stringify(body.contents), /mitten im Satz unterbrochen.*Testburg/); return [say('Eine Burg.')]; }]});
    events.push(REMARK());
    flightTick(core, state);
    await settled(() => plays.length);
    activity.press();
    assert.equal(plays[0].aborted, true);
    assert.ok((await turn('Was meinst du?')).ok);
    for (let i = 0; i < 5; i++) { flightTick(core, state); await settle(); }
    assert.equal(plays.length, 2, 'only the answer followed');
    assert.deepEqual(seen.done, []);
    assert.equal(activity.stops.size, 0);
});

test('remark: a mission ends it without writing into the cleared history', async () => {
    const events = [], plays = [];
    const {box} = eventToolbox(events, {fits: () => true});
    const play = (audio, signal, queued, onHeard, onStarted) => {
        plays.push(signal); onStarted?.();
        return plays.length > 1 ? Promise.resolve(true) : new Promise(resolve => signal.addEventListener('abort', () => resolve(false), {once: true}));
    };
    const {core, state, turn} = setup({toolbox: box, activity: calmActivity(), play, plain: 'Testburg voraus.',
        turns: [body => { assert.doesNotMatch(JSON.stringify(body.contents), /Testburg/); return [say('Na?')]; }]});
    events.push(REMARK());
    flightTick(core, state);
    await settled(() => plays.length);
    state.mission = true;
    flightTick(core, state);
    assert.equal(plays[0].aborted, true);
    state.mission = false;
    flightTick(core, state);
    assert.ok((await turn('Hallo')).ok);
});

// ---- Übelkeit (Umbauplan §23.13, I2) ----
const NAUSEA = (change = 'worse', rank = 2) => ({kind: 'nausea', change, rank, facts: {befinden: change === 'better' ? 'dir geht es wieder gut' : 'dir ist deutlich flau im Magen'}});

test('nausea: said from the code-made cause, no advice on flying, sick voice in stream and fallback, counts as talk', async () => {
    const events = [], heard = [], styles = [];
    const {seen, box} = eventToolbox(events, {fits: () => true, heard: e => heard.push(e.kind), voiceStage: () => 'deutlich'});
    const play = async (audio, signal, queued, onHeard, onStarted) => { queued?.(); onStarted?.(); return true; };
    const streamSpeech = options => { styles.push(options.ttsStyle); return {first: Promise.resolve(null)}; };
    const {core, state, calls} = setup({toolbox: box, play, activity: calmActivity(), streamSpeech, plain: 'Puh, mir ist flau.'});
    events.push(NAUSEA());
    flightTick(core, state);
    await settled(() => seen.done.length);
    assert.deepEqual(heard, ['nausea']);
    const prompt = calls.find(c => c.stage === 'text').body.contents[0].parts[0].text;
    assert.match(prompt, /übel geworden/);
    assert.match(prompt, /sag ihm nicht, wie er fliegen soll/);
    assert.match(styles[0], /Klinge deutlich angeschlagen/);
    assert.match(JSON.stringify(calls.find(c => c.stage === 'tts').body), /Klinge deutlich angeschlagen/);
    assert.equal(core.dialogState(), 'free');
    assert.equal(seen.state.silence(), 'recent_talk');
});

test('nausea: without a stage the speech request is unchanged; without a model sentence the fixed one fits the cause', async () => {
    for (const [event, words] of [[NAUSEA(), /ziemlich flau im Magen/], [NAUSEA('worse', 3), /richtig übel/], [NAUSEA('better'), /wieder gut/]]) {
        const events = [], styles = [];
        const {seen, box} = eventToolbox(events, {fits: () => true, heard() {}, voiceStage: () => ''});
        const {core, state, calls} = setup({toolbox: box, activity: calmActivity(), plain: '',
            streamSpeech: options => { styles.push('ttsStyle' in options); return {first: Promise.resolve(null)}; }});
        events.push(event);
        flightTick(core, state);
        await settled(() => seen.done.length);
        assert.deepEqual(styles, [false]);
        const body = JSON.stringify(calls.find(c => c.stage === 'tts').body);
        assert.match(body, words);
        assert.doesNotMatch(body, /Klinge/);
    }
});

test('nausea and fear: said 20 s after a talk, while a remark still waits three minutes', async () => {
    const cases = [[NAUSEA(), true], [FEAR(false), true], [REMARK(), false]];
    for (const [event, spoken] of cases) {
        const events = [], heard = [];
        const {seen, box} = eventToolbox(events, {fits: () => true, heard: e => heard.push(e.kind), voiceStage: () => ''});
        const play = async (audio, signal, queued, onHeard, onStarted) => { queued?.(); onStarted?.(); return true; };
        const {core, state, turn} = setup({toolbox: box, play, activity: calmActivity(), plain: 'Puh.', turns: [() => [say('Ja?')]]});
        flightTick(core, state);
        await turn('Hallo');
        assert.equal(seen.state.silence(null, 15000), 'recent_talk', 'not right after the talk');
        for (let i = 0; i < 20; i++) flightTick(core, state);
        assert.equal(seen.state.silence(), 'recent_talk');
        events.push(event);
        flightTick(core, state);
        await settled(() => seen.done.length);
        assert.deepEqual(heard, spoken ? [event.kind] : [], event.kind);
    }
});

test('nausea: a key press or a landing in between stops it before it is spoken', async () => {
    for (const spoil of ['press', 'outdated']) {
        const events = [], lines = [], activity = calmActivity();
        const {seen, box} = eventToolbox(events, {fits: () => { if (spoil === 'press') activity.press(); return spoil !== 'outdated'; }, heard: () => assert.fail('not heard')});
        const {core, state, plays} = setup({toolbox: box, activity, report: l => lines.push(l)});
        events.push(NAUSEA());
        flightTick(core, state);
        await settled(() => lines.some(l => /kind=nausea event=aborted/.test(l)));
        assert.equal(plays.length, 0);
        assert.equal(seen.done.length, 0);
    }
});

test('the stomach slider reaches the toolbox beside the profile and keeps the conversation', async () => {
    const values = [];
    const {seen, box} = eventToolbox([], {setStomach: value => values.push(value)});
    const {core, maren} = setup({toolbox: box});
    const session = core.state().sessionId, resets = seen.reset;
    core.configure('pilot', {schema: 'ga.companion-selection.v1', enabled: true, profile: maren, stomach: 8});
    assert.deepEqual(values, [undefined, 8]);
    assert.equal(core.state().sessionId, session);
    assert.equal(seen.reset, resets);
});

// ---- Flugangst (Umbauplan §23.13, I3) ----
const FEAR = (question, mood = 'uneasy') => ({kind: 'fear', cause: 'turbulence', mood, question, facts: {anlass: 'die Turbulenz in den letzten Minuten'}});

test('fear: the code decides cause and question, the model gets only the cause and no licence to advise', async () => {
    for (const question of [false, true]) {
        const events = [], heard = [];
        const {seen, box} = eventToolbox(events, {fits: () => true, heard: e => heard.push(e.kind)});
        const play = async (audio, signal, queued, onHeard, onStarted) => { queued?.(); onStarted?.(); return true; };
        const {core, state, calls} = setup({toolbox: box, play, activity: calmActivity(), plain: 'Mir ist mulmig.'});
        events.push(FEAR(question));
        flightTick(core, state);
        await settled(() => seen.done.length);
        assert.deepEqual(heard, ['fear']);
        const prompt = calls.find(c => c.stage === 'text').body.contents[0].parts[0].text;
        assert.match(prompt, question ? /Frag den Piloten von dir aus kurz, ob das normal ist/ : /ohne ihn etwas zu fragen/);
        assert.match(prompt, /sag ihm nicht, wie er fliegen soll/);
        assert.match(prompt, /die Turbulenz in den letzten Minuten/);
        assert.equal(core.dialogState(), 'free', 'no proposal, his answer is an ordinary turn');
        assert.equal(seen.state.silence(), 'recent_talk');
    }
});

test('fear: fixed sentence without a model answer; a key press or an outdated cause stops it unheard', async () => {
    for (const [question, words] of [[false, /mulmig\./], [true, /Ist das normal\?/]]) {
        const events = [];
        const {seen, box} = eventToolbox(events, {fits: () => true, heard() {}});
        const {core, state, calls} = setup({toolbox: box, activity: calmActivity(), plain: ''});
        events.push(FEAR(question));
        flightTick(core, state);
        await settled(() => seen.done.length);
        assert.match(JSON.stringify(calls.find(c => c.stage === 'tts').body), words);
    }
    for (const spoil of ['press', 'outdated']) {
        const events = [], lines = [], activity = calmActivity();
        const {seen, box} = eventToolbox(events, {fits: () => { if (spoil === 'press') activity.press(); return spoil !== 'outdated'; }, heard: () => assert.fail('not heard')});
        const {core, state, plays} = setup({toolbox: box, activity, report: l => lines.push(l)});
        events.push(FEAR(false));
        flightTick(core, state);
        await settled(() => lines.some(l => /kind=fear event=aborted/.test(l)));
        assert.equal(plays.length, 0);
        assert.equal(seen.done.length, 0);
    }
});

test('mood: every one has its own task and voice, never asks for more; the fallback voice gets it too', async () => {
    const words = {thrilled: /Spaß/, amused: /amüsiert/, mixed: /erschrocken/, dry: /trockenem Humor/, uneasy: /mulmig/, scared: /richtig Angst/};
    const tones = {thrilled: /begeistert/, amused: /amüsiert/, mixed: /erschrocken/, dry: /trocken/, uneasy: /mulmig/, scared: /ängstlich/};
    for (const mood of Object.keys(words)) {
        for (const plain of ['Hallo.', '']) {
            const events = [], styles = [];
            const {seen, box} = eventToolbox(events, {fits: () => true, heard() {}, voiceMood: () => 'amused'});
            const {core, state, calls} = setup({toolbox: box, activity: calmActivity(), plain,
                streamSpeech: options => { styles.push(options.ttsStyle); return {first: Promise.resolve(null)}; }});
            events.push(FEAR(false, mood));
            flightTick(core, state);
            await settled(() => seen.done.length);
            const prompt = calls.find(c => c.stage === 'text').body.contents[0].parts[0].text;
            assert.match(prompt, words[mood]);
            assert.match(prompt, /ohne ihn etwas zu fragen/);
            assert.match(prompt, /sag ihm nicht, wie er fliegen soll/);
            if (['thrilled', 'amused', 'mixed'].includes(mood)) assert.match(prompt, /nicht um mehr davon/);
            assert.match(styles[0], tones[mood]);
            assert.match(JSON.stringify(calls.find(c => c.stage === 'tts').body), tones[mood]);
        }
    }
});

test('mood: a stage direction in the sentence is not spoken; nothing else left means the fixed sentence', async () => {
    for (const [plain, said] of [['Huch! *lacht leise* Das war was.', 'Huch! Das war was.'], ['*lacht*', 'Huch, jetzt habe ich mich kurz erschrocken!']]) {
        const events = [];
        const {seen, box} = eventToolbox(events, {fits: () => true, heard() {}});
        const {core, state, calls} = setup({toolbox: box, activity: calmActivity(), plain});
        events.push(FEAR(false, 'mixed'));
        flightTick(core, state);
        await settled(() => seen.done.length);
        assert.equal(calls.find(c => c.stage === 'tts').body.contents[0].parts[0].text, said);
    }
});

test('mood: answers shortly after sound like it, a sick voice goes first, without a mood nothing changes', async () => {
    for (const [stage, mood, tone] of [['', 'thrilled', /begeistert/], ['deutlich', 'thrilled', /deutlich angeschlagen/], ['', '', null]]) {
        const styles = [];
        const {box} = eventToolbox([], {voiceStage: () => stage, voiceMood: () => mood});
        const {turn} = setup({toolbox: box, streamSpeech: options => { styles.push(options.ttsStyle); return {first: Promise.resolve(null)}; }});
        assert.ok((await turn('Na, wie war das?')).ok);
        if (tone) { assert.match(styles[0], tone); assert.equal(/begeistert/.test(styles[0]), !stage); }
        else assert.equal(styles[0], undefined);
    }
});

test('remark about the weather: fixed sentence fits without a place', async () => {
    const events = [];
    const {seen, box} = eventToolbox(events, {fits: () => true, heard() {}});
    const {core, state, calls} = setup({toolbox: box, activity: calmActivity(), plain: ''});
    events.push({kind: 'remark', question: false, facts: {wetter: 'es hat angefangen: Regen'}});
    flightTick(core, state);
    await settled(() => seen.done.length);
    const body = JSON.stringify(calls.find(c => c.stage === 'tts').body);
    assert.match(body, /es hat angefangen: Regen/);
    assert.doesNotMatch(body, /undefined/);
});

test('remark: landscape, border and memory get their own task and a fixed sentence that fits (§23.14)', async () => {
    const cases = [
        [{facts: {landschaft: 'unter uns ist jetzt Wald, vorher war es Stadt'}}, 'Du, unter uns ist jetzt Wald, vorher war es Stadt.', /Dir fällt draußen etwas auf/],
        [{facts: {grenze: 'wir haben die Landesgrenze überflogen'}}, 'Du, wir haben die Landesgrenze überflogen.', /Dir fällt draußen etwas auf/],
        [{question: true, memory: {id: 'L1'}, facts: {eintrag: 'wir nach Konstanz wollten', gemerkt: 'vor 3 Tagen'}},
            'Sag mal, ist das eigentlich noch offen, dass wir nach Konstanz wollten?', /offen geblieben/],
        [{memory: {id: 'L1'}, facts: {eintrag: 'wir in Colmar waren', gemerkt: 'vor 3 Tagen'}},
            'Ich musste gerade daran denken, dass wir in Colmar waren.', /ohne ihn etwas zu fragen/]
    ];
    for (const [event, sentence, task] of cases) {
        const events = [], lines = [], {seen, box} = eventToolbox(events, {fits: () => true, heard() {}});
        const {core, state, calls} = setup({toolbox: box, activity: calmActivity(), plain: '', report: l => lines.push(l)});
        events.push({kind: 'remark', question: false, ...event});
        flightTick(core, state);
        await settled(() => seen.done.length);
        const prompt = calls.find(c => c.stage === 'text').body.contents[0].parts[0].text;
        assert.match(prompt, task);
        assert.ok(prompt.includes(JSON.stringify(event.facts).slice(1, -1)) || Object.values(event.facts).every(value => prompt.includes(value)));
        assert.ok(JSON.stringify(calls.find(c => c.stage === 'tts').body).includes(sentence), sentence);
        assert.doesNotMatch(lines.join('\n'), /Konstanz|Colmar/, 'no memory content in the log');
        assert.equal(core.dialogState(), 'free');
    }
});

// ---- Landungskommentar (Umbauplan §23.13), mit echtem Werkzeugkasten ----
function landingRig({play, activity = calmActivity(), recall, plain = 'Schön gelandet.', traits, turns} = {}) {
    const {createCompanionToolbox} = require('./tracker-companion-toolbox');
    const lines = [], clock = {};
    const toolbox = createCompanionToolbox({now: () => clock.state.now, log: l => lines.push(l),
        createSurroundings: () => ({update: async () => {}, readyElements: () => ({elements: [], partial: false})})});
    const run = setup({toolbox, activity, recall, plain, turns, report: l => lines.push(l), play: play || (async (audio, signal, queued, onHeard, onStarted) => { queued?.(); onStarted?.(); return true; })});
    clock.state = run.state;
    run.core.configure('pilot', {schema: 'ga.companion-selection.v1', enabled: true, stomach: 0,
        profile: {...run.maren, traits: {...run.maren.traits, anxiety: 0, humor: 8, initiative: 5, ...traits}}});
    const fly = async (ms, over = {}) => {
        for (const end = run.state.now + ms; run.state.now < end;) {
            run.state.now += 500;
            run.core.observe({observedAt: run.state.now, lat: 48, lon: 8, onGround: false, gsKts: 80, aglFt: 800, bankDeg: 0, vsFpm: -300,
                touchdownFpm: -900, simPaused: false, inMenuOrMap: false, ...over});
            await settle();
        }
    };
    const ground = (gsKts, fpm, over) => ({onGround: true, aglFt: null, vsFpm: 0, gsKts, touchdownFpm: fpm, ...over});
    const prompts = () => run.calls.filter(c => c.stage === 'text').map(c => c.body.contents[0].parts[0].text).filter(text => /gelandet|Landung|aufgesetzt/.test(text));
    return {...run, lines, fly, ground, prompts};
}

test('landing: spoken below 40 kt from the stage alone, no rate in the prompt, kept in the conversation', async () => {
    const rig = landingRig({turns: [body => { assert.match(JSON.stringify(body.contents), /Schön gelandet/);
        assert.match(body.systemInstruction.parts[0].text, /letzte Landung, nur falls der Pilot danach fragt: sehr weich/); return [say('Weich.')]; }]});
    await rig.fly(2 * 60000);
    await rig.fly(5000, rig.ground(55, -107));
    assert.equal(rig.prompts().length, 0);
    await rig.fly(3000, rig.ground(38, -107));
    await settled(() => rig.lines.some(l => /kind=landing event=completed/.test(l)));
    assert.equal(rig.prompts().length, 1);
    assert.match(rig.prompts()[0], /ehrliches Lob/);
    assert.doesNotMatch(rig.prompts()[0], /107/);
    rig.state.now += 500;
    assert.ok((await rig.core.ask(rig.core.state().sessionId, 'Und, wie war sie?', undefined, rig.state.now)).ok);
});

test('landing: a bounce and the distance from the centreline reach the prompt in words', async () => {
    const rig = landingRig({turns: []}), touch = {hop: true, off: {side: 'rechts', far: false}};
    await rig.fly(2 * 60000);
    await rig.fly(5000, {...rig.ground(38, -107), touch});
    await settled(() => rig.lines.some(l => /kind=landing event=completed/.test(l)));
    assert.match(rig.prompts()[0], /ordentlich gelandet.*hochgehüpft und etwas rechts der Bahnmitte aufgekommen/);
    assert.doesNotMatch(rig.prompts()[0], /ehrliches Lob/);
});

test('landing: a talk shortly before only delays it, three minutes of silence are not needed; radio keeps it back until it is too late', async () => {
    const rig = landingRig({turns: [() => [say('Ja.')]]});
    await rig.fly(2 * 60000);
    assert.ok((await rig.core.ask(rig.core.state().sessionId, 'Gleich sind wir da.', undefined, rig.state.now)).ok);
    await rig.fly(3000, rig.ground(55, -300));
    await rig.fly(5000, rig.ground(30, -300));
    assert.equal(rig.prompts().length, 0);
    await rig.fly(12000, rig.ground(15, -300));
    assert.equal(rig.prompts().length, 1);
    await settled(() => rig.lines.some(l => /kind=landing event=completed/.test(l)));
    assert.ok(rig.lines.some(l => /kind=landing event=completed/.test(l)), 'the talk does not stop the finished sentence either');
    const activity = calmActivity({radioHold: true});
    const busy = landingRig({activity});
    await busy.fly(2 * 60000);
    await busy.fly(45000, busy.ground(15, -300));
    activity.status.radioHold = false;
    await busy.fly(60000, busy.ground(0, -300));
    assert.equal(busy.prompts().length, 0);
    assert.ok(busy.lines.some(l => /kind=landing change=smooth reason=radio/.test(l)));
});

test('landing: flight end and engine off while she speaks neither cut her off nor bring a second comment', async () => {
    const seen = [], plays = [];
    let finish;
    const recall = {observe: input => { if (input.completedFlight) seen.push('completed'); }, setProfile() {}, sessionEnd: reason => seen.push(reason)};
    const rig = landingRig({recall, plain: '', play: (audio, signal, queued, onHeard, onStarted) => { queued?.(); onStarted?.(); plays.push(signal); return new Promise(resolve => { finish = resolve; }); }});
    await rig.fly(2 * 60000);
    await rig.fly(4000, rig.ground(30, -620));
    await settled(() => plays.length);
    await rig.fly(500, rig.ground(0, -620, {engRpm: 0, completedFlight: {endReason: 'landed'}}));
    await rig.fly(2000, rig.ground(0, -620, {engRpm: 0}));
    assert.equal(plays[0].aborted, false);
    finish(true);
    await settled(() => rig.lines.some(l => /kind=landing event=completed/.test(l)));
    await rig.fly(20 * 60000, rig.ground(0, -620, {engRpm: 0}));
    assert.equal(plays.length, 1);
    assert.deepEqual(seen, ['completed']);
    assert.match(JSON.stringify(rig.calls.find(c => c.stage === 'tts').body), /unten sind wir auf jeden Fall/);
});

test('landing: pilot talks, or takes off again, while the sentence is made: never spoken, never made up for', async () => {
    for (const spoil of ['press', 'go']) {
        const activity = calmActivity(), plays = [];
        const rig = landingRig({activity, play: async audio => { plays.push(audio); return true; }});
        await rig.fly(2 * 60000);
        await rig.fly(1500, rig.ground(38, -300));
        rig.state.now += 500;
        rig.core.observe({observedAt: rig.state.now, lat: 48, lon: 8, simPaused: false, inMenuOrMap: false, ...rig.ground(38, -300)});
        if (spoil === 'press') activity.press();
        else rig.core.observe({observedAt: rig.state.now, lat: 48, lon: 8, simPaused: false, inMenuOrMap: false, ...rig.ground(48, -300)});
        await settled(() => rig.lines.some(l => /kind=landing event=aborted/.test(l)));
        assert.ok(rig.lines.some(l => /kind=landing event=aborted/.test(l)), spoil);
        await rig.fly(60000, rig.ground(10, -300));
        assert.equal(plays.length, 0, spoil);
    }
});

test('fuel reminder: the pilot always hears the fixed promise with amount and unit (plan §23.15)', async () => {
    const {createCompanionToolbox} = require('./tracker-companion-toolbox');
    const toolbox = createCompanionToolbox({now: () => 10000});
    const tank = (args = {}) => fn('erinnern_tank', {menge: 10, einheit: 'gallonen', ...args});
    const fuel = {observedAt: 10000, lat: 48, lon: 8, onGround: false, gsKts: 95, aglFt: 2480, fuelWeightLbs: 180, fuelCapacityGal: 53};
    // setup() meldet je Zug Telemetrie ohne Tank: hier zählt die mit Tank.
    const withFuel = {...toolbox, run: call => { toolbox.observe(fuel, {}); return toolbox.run(call); }};
    const {turn, calls} = setup({toolbox: withFuel, turns: [
        () => [tank(), say('Mach ich, ich sag Bescheid!')],
        () => [tank({menge: 20}), fn('tank_ansehen')],
        () => [say('Gerade sind es dreißig.')],
        () => [tank({menge: 99}), say('Mach ich!')]
    ]});
    const heard = () => JSON.stringify(calls.filter(c => c.stage === 'tts').pop().body);
    await turn('Sag Bescheid');
    assert.match(heard(), /ich sag Bescheid, wenn der Sprit insgesamt unter 10 Gallonen fällt/);
    assert.doesNotMatch(heard(), /Mach ich/);
    await turn('Und wie viel haben wir?');
    assert.match(heard(), /insgesamt unter 20 Gallonen fällt\. Gerade sind es dreißig/);
    await turn('Zu viel');
    assert.match(heard(), /So viel passt gar nicht hinein/);
});

test('weather reminder: without a generated sentence the fixed report with the measured state is spoken (plan §23.16)', async () => {
    const events = [];
    const {seen, box} = eventToolbox(events);
    const {core, state, calls} = setup({toolbox: box, plain: ''});
    events.push({kind: 'reminder', id: 1, facts: {worum: 'Regen', wetter_meldung: 'Es regnet hier bei uns.'}});
    state.now += 1000;
    core.observe({observedAt: state.now, lat: 48, lon: 8, onGround: false, gsKts: 95, aglFt: 2480, simPaused: false, inMenuOrMap: false});
    for (let i = 0; i < 10 && !seen.done.length; i++) await settle();
    assert.match(JSON.stringify(calls.find(c => c.stage === 'tts').body), /Es regnet hier bei uns\./);
});
