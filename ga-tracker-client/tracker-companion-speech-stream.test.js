'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {streamSpeech, findCut, BYTES_PER_S} = require('./tracker-companion-speech-stream');

// PCM: Ton (Sinus) mit Stille-Abschnitten [vonS, bisS].
function pcm(seconds, silences = []) {
    const samples = Math.round(seconds * 24000), out = Buffer.alloc(samples * 2);
    for (let i = 0; i < samples; i++) {
        const t = i / 24000;
        const quiet = silences.some(([a, b]) => t >= a && t < b);
        out.writeInt16LE(quiet ? 0 : Math.round(8000 * Math.sin(i / 5)), i * 2);
    }
    return out;
}
// SSE-Antwort mit dem PCM in kleinen Stücken, Zeilenenden \r\n wie bei Google.
function sse(audio, piece = 4800) {
    const events = [];
    for (let i = 0; i < audio.length; i += piece) {
        events.push('data: ' + JSON.stringify({candidates: [{content: {parts: [{inlineData: {mimeType: 'audio/l16; rate=24000; channels=1', data: audio.subarray(i, i + piece).toString('base64')}}]}}]}) + '\r\n\r\n');
    }
    return {ok: true, status: 200, body: (async function* () { for (const e of events) yield Buffer.from(e); })()};
}
const wavSeconds = wav => (wav.length - 44) / BYTES_PER_S;

test('cut lands in the first pause after 1.5 s; none without pause before 4 s', () => {
    const at = findCut(pcm(3, [[0.8, 1.0], [1.9, 2.0]]));
    assert.ok(at / BYTES_PER_S > 1.9 && at / BYTES_PER_S < 2.0, String(at / BYTES_PER_S));
    assert.equal(at % 2, 0);
    assert.equal(findCut(pcm(5)), -1);
});

const collect = async promise => { const out = []; for (let item = await promise; item; item = await item.rest) out.push(wavSeconds(item.body)); return out; };

test('stream: parts at pauses, each at least twice the previous, nothing lost', async () => {
    const audio = pcm(12, [[1.7, 1.85], [3.0, 3.1], [5.4, 5.55], [9.0, 9.1]]);
    const parts = await collect(streamSpeech({fetchRemote: async () => sse(audio), apiKey: 'k', text: 'x', speaker: {}, voiceName: '', signal: new AbortController().signal}).first);
    assert.equal(parts.length, 3, JSON.stringify(parts));
    assert.ok(parts[0] > 1.7 && parts[0] < 1.85);
    assert.ok(parts[1] >= 2 * parts[0], 'second at least double: the 3.0 pause is skipped');
    assert.ok(Math.abs(parts.reduce((a, b) => a + b) - 12) < 0.001);
});

test('stream: short answer is one part; failure before any sound means fallback (null)', async () => {
    const short = streamSpeech({fetchRemote: async () => sse(pcm(1.2)), apiKey: 'k', text: 'x', speaker: {}, signal: new AbortController().signal});
    assert.deepEqual((await collect(short.first)).map(v => Math.round(v * 10) / 10), [1.2]);
    const lines = [];
    const failed = streamSpeech({fetchRemote: async () => ({ok: false, status: 429}), apiKey: 'k', text: 'x', speaker: {}, signal: new AbortController().signal, log: l => lines.push(l)});
    assert.equal(await failed.first, null);
    assert.match(lines.join('\n'), /TTS_STREAM failed .*error=http_429/);
});

test('a style reaches the request, without one it stays as before', async () => {
    const bodies = [];
    const fetchRemote = async (url, options) => { bodies.push(JSON.parse(options.body)); return {ok: false, status: 500}; };
    for (const extra of [{}, {ttsStyle: 'Klinge müde.'}]) {
        await require('./tracker-companion-speech-stream').streamSpeech({fetchRemote, apiKey: 'mock', text: 'Hallo', speaker: {gender: 'female'}, ...extra}).first;
    }
    assert.doesNotMatch(JSON.stringify(bodies[0]), /Klinge/);
    assert.match(JSON.stringify(bodies[1]), /Klinge müde\./);
});
