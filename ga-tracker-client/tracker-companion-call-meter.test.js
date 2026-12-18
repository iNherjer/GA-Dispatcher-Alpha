'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createCallMeter} = require('./tracker-companion-call-meter');

test('call meter counts Gemini calls per model, logs once per flight without contents, then starts over', async () => {
    const lines = [];
    const meter = createCallMeter({log: line => lines.push(line)});
    const seen = [];
    const fetch = meter.wrap(async (url, options) => { seen.push([url, options.body]); return {ok: true}; });
    const api = 'https://generativelanguage.googleapis.com/v1beta/models/';
    await fetch(api + 'gemini-3.5-flash-lite:generateContent', {body: 'geheim'});
    await fetch(api + 'gemini-3.5-flash-lite:generateContent', {body: 'geheim'});
    await fetch(api + 'gemini-3-flash-preview:streamGenerateContent?alt=sse', {body: 'x'});
    await fetch('https://query.wikidata.org/sparql', {body: 'q'});
    assert.equal(seen.length, 4, 'every call passes through unchanged');
    assert.equal(meter.flush('flight_end'), 'COMPANION_CALLS reason=flight_end total=3 gemini-3-flash-preview=1 gemini-3.5-flash-lite=2');
    assert.doesNotMatch(lines.join('\n'), /geheim/);
    assert.equal(meter.flush('sim_end'), null, 'nothing new, no line');
    await fetch(api + 'gemini-3.5-flash-lite:generateContent', {});
    assert.match(meter.flush('sim_end'), /reason=sim_end total=1 /);
});
