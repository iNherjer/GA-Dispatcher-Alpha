'use strict';
// Virtuelle Uhr für den Probeflug. Date, setTimeout, setInterval und AbortSignal.timeout laufen nach ihr, alles andere
// (Dateien, IPC, lokales HTTP) bleibt echt. Weitergestellt wird erst, wenn der Prozess nichts mehr zu tun hat; damit
// hängt kein Ergebnis davon ab, wie schnell der Rechner gerade ist. process.hrtime bleibt echt: nur Diagnosewerte.
const timers = require('node:timers');
const timersPromises = require('node:timers/promises');
const util = require('node:util');

const echt = {now: Date.now, setTimeout, clearTimeout, setImmediate};
// Dauerhaft offene Dinge. Alles andere in getActiveResourcesInfo (FSReq…, zlib, crypto) ist laufende Arbeit.
const DAUERHAFT = new Set(['Timeout', 'Immediate', 'TCPServerWrap', 'TCPSocketWrap', 'PipeWrap', 'ProcessWrap', 'TTYWrap', 'MessagePort',
    'FSEventWrap', 'StatWatcher', 'SignalWrap', 'CloseReq', 'TickObject', 'Pipe', 'HTTPParser']);
const UNGEDULD_MS = 4000;
let jetzt = 0, folge = 0;
const wartend = [];     // binärer Heap nach (faellig, nr)
const vorher = (a, b) => a.faellig < b.faellig || (a.faellig === b.faellig && a.nr < b.nr);
function hinein(t) {
    let i = wartend.push(t) - 1;
    for (; i > 0;) {
        const p = (i - 1) >> 1;
        if (!vorher(wartend[i], wartend[p])) break;
        [wartend[i], wartend[p]] = [wartend[p], wartend[i]]; i = p;
    }
}
function heraus() {
    const kopf = wartend[0], letzter = wartend.pop();
    if (!wartend.length) return kopf;
    wartend[0] = letzter;
    for (let i = 0; ;) {
        let k = i;
        for (const c of [2 * i + 1, 2 * i + 2]) if (c < wartend.length && vorher(wartend[c], wartend[k])) k = c;
        if (k === i) return kopf;
        [wartend[i], wartend[k]] = [wartend[k], wartend[i]]; i = k;
    }
}
const nummern = new Map();
class Zeitgeber {
    constructor(fn, ms, args, wiederholt) {
        if (typeof fn !== 'function') throw new TypeError('callback');
        Object.assign(this, {fn, args, wiederholt, ms: Math.max(1, Number(ms) > 2147483647 ? 1 : Number(ms) || 1), offen: null, haelt: true, id: ++folge});
        this.refresh();
    }
    refresh() {
        if (this.offen) this.offen.fn = null;
        this.offen = {faellig: jetzt + this.ms, nr: ++folge, fn: this};
        hinein(this.offen);
        nummern.set(this.id, this);
        return this;
    }
    ref() { this.haelt = true; return this; }
    unref() { this.haelt = false; return this; }
    hasRef() { return this.haelt; }
    close() { if (this.offen) { this.offen.fn = null; this.offen = null; } nummern.delete(this.id); return this; }
    [Symbol.toPrimitive]() { return this.id; }
    [Symbol.dispose]() { this.close(); }
}
const stelle = (fn, ms, ...args) => new Zeitgeber(fn, ms, args, false);
const stelleWiederholt = (fn, ms, ...args) => new Zeitgeber(fn, ms, args, true);
const loesche = t => { if (t instanceof Zeitgeber) t.close(); else if (t != null && nummern.has(Number(t))) nummern.get(Number(t)).close(); };
const schlafe = (ms, wert, {signal} = {}) => new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const t = stelle(() => { signal?.removeEventListener('abort', ab); resolve(wert); }, ms), ab = () => { t.close(); reject(signal.reason); };
    signal?.addEventListener('abort', ab, {once: true});
});

const melder = {ungeduld: () => {}, zusatzarbeit: () => false};
const runde = () => new Promise(resolve => echt.setImmediate(resolve));
function arbeit() {
    for (const art of process.getActiveResourcesInfo()) if (!DAUERHAFT.has(art)) return art;
    return melder.zusatzarbeit();
}
// Kehrt zurück, wenn zwei Runden hintereinander nichts mehr offen war.
async function ruhe() {
    const beginn = echt.now();
    for (let still = 0, runden = 0; still < 2; runden++) {
        await runde();
        const offen = arbeit();
        still = offen ? 0 : still + 1;
        if (offen && runden > 40) await new Promise(resolve => echt.setTimeout(resolve, 1));
        if (offen && echt.now() - beginn > UNGEDULD_MS) { melder.ungeduld(String(offen)); return; }
    }
}
// Alle Zeitgeber bis zur Zielzeit in ihrer Reihenfolge. Zwischen zwei Fälligkeiten kommt der Prozess zur Ruhe.
async function bis(ziel) {
    while (wartend.length && wartend[0].faellig <= ziel) {
        jetzt = Math.max(jetzt, wartend[0].faellig);
        while (wartend.length && wartend[0].faellig <= jetzt) {
            const eintrag = heraus(), t = eintrag.fn;
            if (!t) continue;
            t.offen = null;
            if (t.wiederholt) t.refresh(); else nummern.delete(t.id);
            // Wie in Node: Ein Fehler im Zeitgeber geht an uncaughtException, die übrigen laufen weiter.
            try { t.fn.apply(t, t.args); } catch (error) { process.emit('uncaughtException', error, 'uncaughtException'); }
        }
        await ruhe();
    }
    jetzt = Math.max(jetzt, ziel);
}

function einbauen(start) {
    jetzt = start;
    const RealDate = Date;
    RealDate.now = () => Math.floor(jetzt);
    globalThis.Date = new Proxy(RealDate, {
        construct: (ziel, args, neu) => Reflect.construct(ziel, args.length ? args : [Math.floor(jetzt)], neu === globalThis.Date ? ziel : neu),
        apply: () => new RealDate(Math.floor(jetzt)).toString()
    });
    const neu = {setTimeout: stelle, setInterval: stelleWiederholt, clearTimeout: loesche, clearInterval: loesche};
    Object.defineProperty(stelle, util.promisify.custom, {value: schlafe});
    Object.assign(globalThis, neu);
    Object.assign(timers, neu);
    timersPromises.setTimeout = schlafe;
    const beginn = jetzt;
    performance.now = () => jetzt - beginn;
    AbortSignal.timeout = ms => {
        const c = new AbortController();
        stelle(() => c.abort(new DOMException('The operation was aborted due to timeout', 'TimeoutError')), ms).unref();
        return c.signal;
    };
}
module.exports = {einbauen, bis, ruhe, schlafe, melder, echt, jetzt: () => jetzt};
