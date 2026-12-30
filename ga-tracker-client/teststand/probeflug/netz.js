'use strict';
// Ersatz für alles, was im Flug aus dem Netz käme: Gemini, Cloud, Relay, Karten, Wetter. Unbekannte Adressen werden
// abgelehnt und gemeldet. Echte Verbindungen sind nur zum eigenen Rechner möglich.
const {EventEmitter} = require('node:events');
const {Readable, Writable} = require('node:stream');
const net = require('node:net'), dns = require('node:dns'), https = require('node:https'), http = require('node:http');
const {kachel} = require('./kachel');
const uhr = require('./uhr');

const {GEHEIMES} = require('./pilot');
const LOKAL = /^(127\.0\.0\.1|localhost|::1|\[::1\])$/;
const TON = 24000;
let melde = () => {}, plan = {}, start = 0, satz = 0, gehoert = 0;

const json = (daten, status = 200) => ({status, typ: 'application/json', inhalt: Buffer.from(JSON.stringify(daten))});
const kiAus = () => { const s = (uhr.jetzt() - start) / 1000; return (plan.kiAus || []).some(([von, bis]) => s >= von && s < bis); };
// Je Prozess ein eigener Buchstabe, damit jeder Satz im Protokoll genau einem Abruf gehört.
const kennung = process.argv.includes('--mission-worker') ? 'M' : process.argv.includes('--companion-planner') ? 'P' : 'H';
const testsatz = () => `Testsatz ${kennung}${++satz}.`;

// Leiser Ton mit Sprechpausen alle 1,5 s, wie sie die Sprachausgabe zum Teilen braucht.
function sprache(text) {
    const s = Math.min(12, Math.max(1.5, String(text).length / 15)), werte = new Int16Array(Math.round(s * TON));
    for (let i = 0; i < werte.length; i++) if ((i / TON) % 1.5 < 1.25) werte[i] = Math.round(3000 * Math.sin(i * 2 * Math.PI * 180 / TON));
    return Buffer.from(werte.buffer);
}
function nachSchema(s = {}) {
    const art = String(s.type || (s.properties ? 'object' : 'string')).toLowerCase();
    if (s.enum) return s.enum[0];
    if (art === 'object') return Object.fromEntries(Object.entries(s.properties || {}).map(([k, v]) => [k, nachSchema(v)]));
    if (art === 'array') return Array.from({length: Number(s.minItems) || 0}, () => nachSchema(s.items));
    if (art === 'integer' || art === 'number') return Number(s.minimum) || 0;
    return art === 'boolean' ? false : testsatz();
}

async function gemini(url, body, signal) {
    // Was die Suche geheim hält, darf in keinem KI-Auftrag stehen.
    if (GEHEIMES.test(JSON.stringify(body))) melde('geheimnis', {art: 'KI-Auftrag'});
    const modell = /models\/([^:/]+)/.exec(url.pathname)?.[1] || '', strom = url.pathname.endsWith(':streamGenerateContent');
    const g = body.generationConfig || {}, teile = (body.contents || []).flatMap(c => c.parts || []);
    const ton = teile.some(p => p.inline_data || p.inlineData), werkzeuge = (body.tools || []).flatMap(t => t.functionDeclarations || t.function_declarations || []).map(f => f.name);
    const schema = g.responseSchema || g.response_schema || g.responseJsonSchema;
    const art = (g.responseModalities || []).includes('AUDIO') ? 'tts' : ton ? 'stt' : werkzeuge.length ? 'werkzeuge' : schema || g.responseMimeType === 'application/json' ? 'json' : 'text';
    if (kiAus()) {
        melde('ki', {auftrag: art, modell, antwort: 'keine'});
        await new Promise((_, reject) => signal?.addEventListener('abort', () => reject(signal.reason || new DOMException('aborted', 'AbortError')), {once: true}));
    }
    const gesagt = art === 'tts' ? teile.map(p => p.text || '').join(' ') : '';
    const fertig = (teileListe, extra = {}) => ({candidates: [{content: {role: 'model', parts: teileListe}, finishReason: 'STOP'}], usageMetadata: {}, ...extra});
    if (art === 'tts') {
        const pcm = sprache(gesagt.slice(-200)), audio = b => fertig([{inlineData: {mimeType: `audio/L16;codec=pcm;rate=${TON}`, data: b.toString('base64')}}]);
        melde('ki', {auftrag: art, modell, strom, saetze: gesagt.match(/Testsatz [HMP]\d+/g) || [], sekunden: pcm.length / 2 / TON});
        await uhr.schlafe(700, null, {signal});
        if (!strom) return json(audio(pcm));
        const stueck = TON; // je Teil 0,5 s Ton, dreimal so schnell wie gesprochen
        return {status: 200, typ: 'text/event-stream', strom: (async function* () {
            for (let i = 0; i < pcm.length; i += stueck) {
                yield Buffer.from(`data: ${JSON.stringify(audio(pcm.subarray(i, i + stueck)))}\r\n\r\n`);
                await uhr.schlafe(160, null, {signal});
            }
        })()};
    }
    await uhr.schlafe(art === 'stt' ? 400 : 600, null, {signal});
    let text = '', antwort;
    // Gespräch nach Drehbuch: Der Satz des Piloten bestimmt das Werkzeug, danach wird gesprochen.
    const plansatz = art === 'werkzeuge' && !teile.some(p => p.functionResponse || p.function_response) && (plan.gespraech || []).find(z => teile.some(p => String(p.text || '').includes(z.satz)));
    if (plansatz?.werkzeug) {
        const id = /Offener Vorschlag (\S+?),/.exec(JSON.stringify(body.systemInstruction || body.system_instruction || ''))?.[1];
        melde('gespraech', {werkzeug: plansatz.werkzeug, angeboten: werkzeuge.includes(plansatz.werkzeug)});
        antwort = fertig([{functionCall: {name: plansatz.werkzeug, args: plansatz.werkzeug === 'bestaetigen' ? {id} : plansatz.angaben || {}}}]);
    }
    else if (art === 'werkzeuge') { text = testsatz() + (plan.langeAntwort ? ' Das ist eine lange Antwort'.repeat(6) + '.' : ''); antwort = fertig([{functionCall: {name: werkzeuge.includes('sprechen') ? 'sprechen' : werkzeuge[0], args: {text}}}]); }
    else { text = art === 'stt' ? plan.gespraech?.[gehoert++]?.satz || plan.pilotSatz || 'Wie geht es dir?' : art === 'json' ? JSON.stringify(nachSchema(schema)) : testsatz(); antwort = fertig([{text}]); }
    melde('ki', {auftrag: art, modell, werkzeuge: werkzeuge.length ? werkzeuge : undefined, satz: text.match(/Testsatz [HMP]\d+/)?.[0], fragen: teile.length});
    if (strom) return {status: 200, typ: 'text/event-stream', strom: (async function* () { yield Buffer.from(`data: ${JSON.stringify(antwort)}\r\n\r\n`); })()};
    return json(antwort);
}

const metar = icao => ({icaoId: icao, rawOb: `METAR ${icao} 101020Z 24008KT 9999 FEW040 12/06 Q1018`, temp: 12, dewp: 6, wdir: 240, wspd: 8, visib: '6+', altim: 1018, clouds: [{cover: 'FEW', base: 4000}],
    reportTime: new Date(uhr.jetzt()).toISOString(), obsTime: Math.floor(uhr.jetzt() / 1000) - 900});
async function antwort(adresse, {body, signal} = {}) {
    const url = new URL(adresse), h = url.hostname;
    const daten = () => { try { return JSON.parse(Buffer.isBuffer(body) ? body.toString() : body || '{}'); } catch { return {}; } };
    if (h === 'generativelanguage.googleapis.com') return gemini(url, daten(), signal);
    await uhr.schlafe(80, null, {signal});
    if (h === 'tiles.openfreemap.org') {
        if (url.pathname === '/planet') return json({tiles: ['https://tiles.openfreemap.org/planet/probeflug/{z}/{x}/{y}.pbf']});
        const [z, x, y] = url.pathname.match(/\d+/g).slice(-3).map(Number), bytes = kachel(z, x, y, !!plan.flug?.datei);
        return bytes ? {status: 200, typ: 'application/x-protobuf', inhalt: bytes} : {status: 204, inhalt: Buffer.alloc(0)};
    }
    if (h === 'ga-proxy.einherjer.workers.dev') {
        if (url.pathname === '/api/auth/verify') return json({ok: true, pilotId: daten().pilotId});
        melde('cloud', {pfad: url.pathname.split('/').slice(0, 3).join('/')});
        return json({error: 'not_found'}, 404); // neues Konto ohne Cloud-Stand
    }
    if (h === 'aviationweather.gov' || h.startsWith('ga-metar')) return json((url.searchParams.get('ids') || 'EDTL').split(',').map(metar));
    if (h.endsWith('open-meteo.com')) return json({current: {temperature_2m: 12, wind_speed_10m: 8, wind_direction_10m: 240, weather_code: 1, cloud_cover: 20}});
    if (h.endsWith('wikipedia.org') || h.endsWith('wikidata.org')) return json({batchcomplete: '', query: {}, search: []});
    if (h.includes('overpass')) return json({elements: []});
    melde('netz-abgelehnt', {ziel: h + url.pathname.slice(0, 60)});
    throw Object.assign(new Error('probeflug_kein_netz'), {code: 'ENETUNREACH'});
}

async function holen(ziel, init = {}) {
    const adresse = String(ziel?.url || ziel), signal = init.signal;
    if (signal?.aborted) throw signal.reason;
    if (LOKAL.test(new URL(adresse).hostname)) return echtesFetch(ziel, init);
    const r = await antwort(adresse, {body: init.body, signal});
    if (signal?.aborted) throw signal.reason;
    return new Response(r.status === 204 ? null : r.strom ? Readable.toWeb(Readable.from(r.strom)) : r.inhalt, {status: r.status, headers: {'content-type': r.typ || 'application/octet-stream'}});
}
const echtesFetch = globalThis.fetch;

function anfrage(echte) {
    return function request(a, b, c) {
        const args = [a, b, c].filter(x => x !== undefined), rueckruf = args.find(x => typeof x === 'function');
        const o = {...(args.find(x => x && typeof x === 'object' && !(x instanceof URL)) || {})}, u = typeof a === 'string' || a instanceof URL ? new URL(a) : null;
        const host = u?.hostname || o.hostname || o.host || 'localhost';
        if (LOKAL.test(host)) return echte.apply(this, args);
        const teile = [], abbruch = new AbortController();
        const req = new Writable({autoDestroy: false, write(x, _, fertig) { teile.push(Buffer.from(x)); fertig(); }, final(fertig) {
            fertig();
            antwort(u?.href || `https://${host}${o.path || '/'}`, {body: Buffer.concat(teile), signal: abbruch.signal}).then(r => {
                if (req.destroyed) return;
                const res = Readable.from(r.strom || [r.inhalt].filter(x => x.length));
                Object.assign(res, {statusCode: r.status, headers: {'content-type': r.typ || ''}});
                req.emit('response', res);
            }, error => { if (!req.destroyed) req.destroy(error); });
        }});
        req.on('close', () => abbruch.abort());
        req.setTimeout = (ms, fn) => { if (fn) req.once('timeout', fn); return req; };
        req.setHeader = () => req; req.setNoDelay = () => req; req.abort = () => req.destroy();
        if (rueckruf) req.once('response', rueckruf);
        return req;
    };
}

// Relay- und Web-Verbindungen: öffnen, bleiben still, merken sich, was der Tracker sendet.
const verbindungen = new Set();
class Leitung extends EventEmitter {
    constructor(adresse) {
        super();
        Object.assign(this, {url: String(adresse), readyState: 0, tracker: false});
        verbindungen.add(this);
        setTimeout(() => { if (this.readyState === 0) { this.readyState = 1; this.emit('open'); } }, 60);
    }
    send(text, ...rest) {
        rest.find(x => typeof x === 'function')?.();
        let nachricht; try { nachricht = JSON.parse(String(text)); } catch { return; }
        if (nachricht.type === 'join' && nachricht.relayRole === 'tracker') this.tracker = true;
        relay.emit('gesendet', nachricht, this);
    }
    ping() { setTimeout(() => this.emit('pong'), 30); }
    pong() {}
    close() { if (this.readyState > 1) return; this.readyState = 3; verbindungen.delete(this); setTimeout(() => this.emit('close', 1000, ''), 1); }
    terminate() { this.close(); }
    addEventListener(name, fn) { this.on(name, x => fn(name === 'message' ? {data: x} : {})); }
    removeEventListener(name, fn) { this.off(name, fn); }
}
for (const [name, wert] of Object.entries({CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3})) { Leitung[name] = wert; Leitung.prototype[name] = wert; }
const relay = new EventEmitter();
relay.sende = nachricht => { const l = [...verbindungen].find(v => v.tracker && v.readyState === 1); l?.emit('message', JSON.stringify(nachricht)); return !!l; };

function einbauen(optionen) {
    ({melde, plan, start} = optionen);
    globalThis.fetch = holen;
    globalThis.WebSocket = Leitung;
    https.request = anfrage(https.request);
    https.get = (...args) => { const r = https.request(...args); r.end(); return r; };
    const httpRequest = http.request;
    http.request = anfrage(httpRequest);
    http.get = (...args) => { const r = http.request(...args); r.end(); return r; };
    // Letzter Riegel, falls ein Baustein an den Ersatzfunktionen vorbeigeht.
    const verbinden = net.Socket.prototype.connect;
    net.Socket.prototype.connect = function (...args) {
        const o = Array.isArray(args[0]) ? args[0][0] : args[0], host = o && typeof o === 'object' ? o.path ? 'localhost' : o.host || 'localhost' : typeof args[1] === 'string' ? args[1] : 'localhost';
        if (LOKAL.test(host)) return verbinden.apply(this, args);
        melde('netz-abgelehnt', {ziel: `tcp ${host}`});
        process.nextTick(() => this.destroy(Object.assign(new Error('probeflug_kein_netz'), {code: 'ENETUNREACH'})));
        return this;
    };
    const suchen = dns.lookup;
    dns.lookup = (host, ...rest) => {
        if (LOKAL.test(host)) return suchen(host, ...rest);
        melde('netz-abgelehnt', {ziel: `dns ${host}`});
        process.nextTick(rest.at(-1), Object.assign(new Error('probeflug_kein_netz'), {code: 'ENOTFOUND'}));
    };
}
module.exports = {einbauen, relay, Leitung};
