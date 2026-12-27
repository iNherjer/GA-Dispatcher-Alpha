'use strict';
// Der Desktop im Probeflug: echter Player und echte Tracker-Anfragen, nur Lautsprecher und Mikrofon sind nachgestellt.
const {randomUUID} = require('node:crypto');
const {TrackerProcess} = require('../../desktop/lib/tracker-process');
// Beim Desktop-Bau liegt pax-audio-style.js neben ui/, im Quellordner in der Projektwurzel. Als Browser-Skript geladen
// nimmt der Player den Baustein aus window.
const {createPlayer} = (() => {
    const window = {GAPaxAudioStyle: require('../../../pax-audio-style')};
    new Function('window', 'module', require('node:fs').readFileSync(require.resolve('../../desktop/ui/tracker-audio-player'), 'utf8'))(window, undefined);
    return window.GATrackerAudioPlayer;
})();
const uhr = require('./uhr');

const knoten = () => new Proxy({connect() {}, disconnect() {}}, {get: (o, k) => (k in o ? o[k] : typeof k === 'string' ? (o[k] = {value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}}) : undefined)});
function dauer(bytes) {
    const b = Buffer.from(bytes);
    if (b.toString('latin1', 0, 4) !== 'RIFF') return 1.5;
    const rate = b.readUInt32LE(28), daten = b.indexOf('data', 12, 'latin1');
    return Math.min(b.length - daten - 8, b.readUInt32LE(daten + 4)) / rate;
}
class Lautsprecher {
    constructor() { this.state = 'running'; this.sampleRate = 100; this.destination = knoten(); }
    get currentTime() { return uhr.jetzt() / 1000; }
    async resume() {} async close() {}
    decodeAudioData(bytes) { return Promise.resolve({duration: dauer(bytes)}); }
    createBuffer(_, laenge) { return {duration: laenge / this.sampleRate, getChannelData: () => new Float32Array(laenge)}; }
    createBufferSource() {
        let ende = null, t = null;
        const enden = um => { ende = Math.min(ende ?? Infinity, um); clearTimeout(t); t = setTimeout(() => { t = null; q.onended?.(); }, Math.max(0, ende - uhr.jetzt() / 1000) * 1000); };
        const q = {buffer: null, onended: null, connect() {}, disconnect() {}, start(_, ab = 0) { enden(uhr.jetzt() / 1000 + (q.buffer.duration - ab)); },
            // stop() vor dem Ende verschiebt nach hinten, wenn die Leihfrist verlängert wurde.
            stop(um = 0) { const natuerlich = q.natuerlich ?? (q.natuerlich = ende); ende = null; enden(Math.min(natuerlich ?? Infinity, Math.max(um, uhr.jetzt() / 1000))); }};
        return q;
    }
}
for (const name of ['createGain', 'createBiquadFilter', 'createWaveShaper', 'createDynamicsCompressor']) Lautsprecher.prototype[name] = knoten;

function createDesktop({port, token, melde}) {
    let offen = 0, nimmtAuf = false, funkt = false;
    const verwalter = Object.assign(Object.create(TrackerProcess.prototype), {child: {}, desktopControlToken: token, localControlPort: port, activitySequence: 0, lastPaxPress: 0,
        getPaxActivity: () => ({recording: nimmtAuf, held: funkt})});
    const zaehle = fn => async (...args) => { offen++; try { return await fn(...args); } finally { offen--; } };
    const audioRequest = zaehle((...a) => verwalter.audioRequest(...a)), aktiv = zaehle(() => verwalter.notifyPaxActivity());
    const player = createPlayer({deviceId: 'pc', clientId: 'desktop-audio-' + randomUUID(), AudioContext: Lautsprecher,
        request: payload => audioRequest('playback', payload),
        fetchClip: async (job, stage, signal, pack) => {
            const bytes = job.clips ? new Uint8Array(0) : await audioRequest(stage, {effectId: job.effectId});
            return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        },
        onAudible: (an, job, stufe) => melde('wiedergabe', {an, effekt: job.effectId, art: job.kind, stufe}),
        onPlayback: job => { if (job) melde('stimme', {effekt: job.effectId, art: job.kind, text: String(job.text || '').slice(0, 80), saetze: String(job.text || '').match(/Testsatz [HMP]\d+/g) || []}); },
        onError: fehler => melde('player-fehler', {fehler})});
    (async () => { for (;;) { try { player.update((await audioRequest('settings')).audio); } catch { player.update(null); } await uhr.schlafe(1000); } })();
    const wav = s => { const b = Buffer.alloc(44 + s * 32000); b.write('RIFF', 0); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
        b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(b.length - 44, 40);
        for (let i = 0; i < s * 16000; i++) b.writeInt16LE(Math.round(5000 * Math.sin(i * 0.08)), 44 + 2 * i); return b; };
    return {
        offen: () => offen,
        async sprich({s = 2} = {}) {
            nimmtAuf = true; await aktiv(); await uhr.schlafe(s * 1000);
            const capturedAt = Date.now(); nimmtAuf = false; await aktiv();
            // Der Tracker antwortet erst nach der Spracherkennung, und die braucht laufende Uhr: nur auf das Hochladen warten.
            offen++; uhr.echt.setTimeout(() => offen--, 100);
            const r = await verwalter.paxSpeech(wav(s), {mic: {capturedAt, waitMs: 40, cold: false}});
            melde('pilot-antwort', {ok: r.ok === true, fehler: r.error});
        },
        async funk({s = 6} = {}) { funkt = true; player.setHold({mode: 'pause'}); await aktiv(); await uhr.schlafe(s * 1000); funkt = false; player.setHold(null); await aktiv(); }
    };
}
module.exports = {createDesktop};
