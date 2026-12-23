'use strict';
// Gestreamte Sprachausgabe, Mittelweg (Umbauplan §18, User 16.12.2026): Der Tracker liest den TTS-Stream
// (rohes PCM, etwa 3,4-fache Echtzeit) und gibt ihn als zwei normale Wiedergabeaufträge weiter: Teil A bis zur
// ersten Sprechpause nach MIN_FIRST_S, Teil B der Rest. B ist fertig, bevor A ausgesprochen ist. Abspielgeräte
// bleiben unverändert. Ohne Pause bis MAX_FIRST_S oder bei kurzer Antwort bleibt es ein Teil.
const boardingVoiceCore = require('../mission-boarding-voice-core.js');
const {pcmToWav} = require('./tracker-voice-service');

const RATE = 24000;
const BYTES_PER_S = RATE * 2;
const MIN_FIRST_S = 1.5;
const MAX_FIRST_S = 4;
const PAUSE_MS = 60;
const PAUSE_RMS = 300;

// Erste Stelle ab minBytes, an der PAUSE_MS lang fast Stille ist; geschnitten wird in deren Mitte.
function findCut(pcm, minBytes = MIN_FIRST_S * BYTES_PER_S, maxBytes = MAX_FIRST_S * BYTES_PER_S) {
    const win = Math.round(RATE * PAUSE_MS / 1000) * 2;
    const step = 480; // 10 ms
    for (let start = minBytes - (minBytes % 2); start + win <= Math.min(pcm.length, maxBytes + win); start += step) {
        let sum = 0;
        for (let i = start; i < start + win; i += 2) { const v = pcm.readInt16LE(i); sum += v * v; }
        if (Math.sqrt(sum / (win / 2)) < PAUSE_RMS) return start + win / 2 - ((win / 2) % 2);
    }
    return -1;
}

// Liefert eine Kette: first = Promise auf {body, rest} oder null; rest = Promise auf das nächste Glied oder null.
// Jeder weitere Teil ist mindestens doppelt so lang wie der vorige: Weil der Stream etwa 3,4-mal schneller als
// Echtzeit kommt, ist er fertig, bevor der vorige ausgesprochen ist (Live-Messung 16.12.2026: mit nur zwei Teilen
// kam der Rest langer Antworten etwa 1 s zu spät). Geschnitten wird immer in einer Sprechpause.
// first ist null, wenn der Stream gar keinen Ton brachte: Dann nimmt der Aufrufer den bisherigen Weg.
// ended = Promise auf {ok, error}: ok false heißt, der Stream brach ab, der letzte Teil ist also nicht das Ende.
function streamSpeech({fetchRemote, apiKey, text, speaker, voiceName, language = 'de', ttsStyle = '', signal, log = () => {}}) {
    const slots = [];
    const slot = index => {
        while (slots.length <= index) { let resolve; const promise = new Promise(r => { resolve = r; }); slots.push({promise, resolve}); }
        return slots[index];
    };
    const model = boardingVoiceCore.LIBRARY_TTS_MODEL;
    const voice = boardingVoiceCore.voiceCandidates('gemini', speaker, voiceName, {model, language})[0];
    const started = Date.now();
    let finish;
    const ended = new Promise(resolve => { finish = resolve; });
    (async () => {
        let pcm = Buffer.alloc(0), sent = 0, count = 0, lastLength = 0, cutting = true, firstChunkMs = 0;
        const emit = until => {
            const body = pcmToWav(pcm.subarray(sent, until), RATE);
            lastLength = until - sent;
            sent = until;
            slot(count).resolve({body, rest: slot(count + 1).promise});
            count++;
        };
        try {
            const response = await fetchRemote(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`, {
                method: 'POST', signal,
                headers: {'Content-Type': 'application/json', 'x-goog-api-key': apiKey},
                body: JSON.stringify({
                    contents: [{role: 'user', parts: [boardingVoiceCore.geminiTtsPart(model, text, speaker, ttsStyle, language)]}],
                    generationConfig: {responseModalities: ['AUDIO'], speechConfig: {voiceConfig: {prebuiltVoiceConfig: {voiceName: voice}}}}
                })
            });
            if (!response?.ok || !response.body) throw new Error('http_' + (response?.status || 0));
            const decoder = new TextDecoder();
            let pending = '';
            for await (const chunk of response.body) {
                pending += decoder.decode(chunk, {stream: true}).replace(/\r/g, '');
                let end;
                while ((end = pending.indexOf('\n\n')) >= 0) {
                    const event = pending.slice(0, end);
                    pending = pending.slice(end + 2);
                    const line = event.split('\n').find(row => row.startsWith('data:'));
                    if (!line) continue;
                    const parts = JSON.parse(line.slice(5)).candidates?.[0]?.content?.parts || [];
                    for (const part of parts) {
                        const inline = part.inlineData || part.inline_data;
                        const mime = String(inline?.mimeType || inline?.mime_type || '');
                        if (!inline?.data) continue;
                        if (!/^audio\/l16/i.test(mime) || !/rate=24000/.test(mime)) throw new Error('format');
                        if (!firstChunkMs) firstChunkMs = Date.now() - started;
                        pcm = Buffer.concat([pcm, Buffer.from(String(inline.data), 'base64')]);
                    }
                    const min = count ? 2 * lastLength : MIN_FIRST_S * BYTES_PER_S;
                    if (cutting && pcm.length - sent >= min) {
                        const searchEnd = sent + min + (MAX_FIRST_S - MIN_FIRST_S) * BYTES_PER_S;
                        const cut = findCut(pcm, sent + min, searchEnd);
                        if (cut > 0) {
                            emit(cut);
                            if (count === 1) log(`COMPANION_API TTS_STREAM part=1 ms=${Date.now() - started} first=${firstChunkMs} s=${(cut / BYTES_PER_S).toFixed(1)}`);
                        } else if (pcm.length > searchEnd + BYTES_PER_S / 10) cutting = false; // keine Pause: Rest am Stück
                    }
                }
            }
            if (!pcm.length) throw new Error('empty');
            if (pcm.length - sent >= BYTES_PER_S / 20 || !count) emit(pcm.length);
            slot(count).resolve(null);
            finish({ok: true, error: ''});
            log(`COMPANION_API TTS_STREAM done ms=${Date.now() - started} first=${firstChunkMs} parts=${count} s=${(pcm.length / BYTES_PER_S).toFixed(1)}`);
        } catch (error) {
            const reason = String(error?.name === 'AbortError' ? 'aborted' : error?.message || 'error').replace(/\W+/g, '_').slice(0, 30);
            log(`COMPANION_API TTS_STREAM failed ms=${Date.now() - started} sent=${count} error=${reason}`);
            slot(count).resolve(null);
            finish({ok: false, error: reason});
        }
    })();
    return {first: slot(0).promise, ended, voiceName: voice};
}

module.exports = {streamSpeech, findCut, BYTES_PER_S};
