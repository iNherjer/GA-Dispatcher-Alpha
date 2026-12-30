'use strict';
// Wird mit NODE_OPTIONS=--require vor den unveränderten Tracker und seine Kindprozesse geladen (Auftrag in $PROBEFLUG).
// Hauptprozess: Uhr, Simulator, Netz und Desktop. Kindprozesse: Uhr im Gleichschritt und Netz.
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), childProcess = require('node:child_process');
const uhr = require('./uhr'), netz = require('./netz');

const auftrag = JSON.parse(fs.readFileSync(process.env.PROBEFLUG, 'utf8'));
const haupt = !process.send;
const rolle = haupt ? 'haupt' : process.argv.at(-1).replace(/^--/, '');
const beginn = auftrag.start + (auftrag.ab || 0) * 1000;
const melde = (typ, daten = {}) => fs.appendFileSync(path.join(auftrag.ordner, 'ereignisse.jsonl'), JSON.stringify({s: Math.round((uhr.jetzt() - auftrag.start) / 100) / 10, typ, ...(haupt ? {} : {prozess: rolle}), ...daten}) + '\n');
uhr.einbauen(haupt ? beginn : Number(process.env.PROBEFLUG_JETZT));
uhr.melder.ungeduld = woran => melde('uhr-ungeduld', {woran});
netz.einbauen({melde, plan: auftrag, start: auftrag.start});

if (!haupt) {
    let gesendet = 0, reihe = Promise.resolve();
    const frueh = [], senden = process.send, melden = process.emit;
    process.send = function (...args) { gesendet++; return senden.apply(this, args); };
    process.on('message', () => {}); // hält den Kanal offen, bis der Tracker selbst zuhört
    process.emit = function (name, nachricht, ...rest) {
        if (name !== 'message') return melden.call(this, name, nachricht, ...rest);
        if (nachricht?.uhrVor) { reihe = reihe.then(() => uhr.bis(nachricht.uhrVor)); return true; }
        if (nachricht?.uhr) {
            reihe = reihe.then(async () => { await uhr.bis(nachricht.uhr); await uhr.ruhe(); if (process.connected) senden.call(process, {uhrFertig: nachricht.uhr, gesendet}); });
            return true;
        }
        if (this.listenerCount('message') < 2) { frueh.push([nachricht, rest]); return true; }
        reihe = reihe.then(() => melden.call(this, name, nachricht, ...rest));
        return true;
    };
    process.on('newListener', name => { if (name === 'message') setImmediate(() => { for (const [n, r] of frueh.splice(0)) process.emit('message', n, ...r); }); });
} else {
    const {Flug, DT} = require('./flug'), {Abspiel} = require('./abspielen'), {Welt} = require('./sim'), {createDesktop} = require('./player');
    const flug = new (auftrag.flug.datei ? Abspiel : Flug)(auftrag.flug), welt = new Welt(flug, {uhrzeit: auftrag.uhrzeit, szene: auftrag.szene});
    // Neustart im Flug: gleicher Startwert, also derselbe Flug, nur schon weiter.
    for (let i = 0; i < Math.round((auftrag.ab || 0) / DT); i++) { for (const [s, auf] of auftrag.signale || []) if (flug.t >= s) flug.signale.add(auf); flug.schritt(); }
    flug.ereignisse.length = 0; welt.t = flug.t; welt.stand();
    const echt = require('node-simconnect'), ersatz = {ws: netz.Leitung, 'node-simconnect': {...echt, open: () => welt.oeffnen()}}, laden = Module._load;
    Module._load = function (name, ...rest) { return Object.hasOwn(ersatz, name) && !/teststand/.test(rest[0]?.filename || '') ? ersatz[name] : laden.call(this, name, ...rest); };

    const kinder = new Set(), fork = childProcess.fork;
    childProcess.fork = (datei, args, optionen = {}) => {
        const kind = fork(datei, args, {...optionen, env: {...process.env, ...optionen.env, PROBEFLUG_JETZT: String(uhr.jetzt())}});
        const k = {kind, gesendet: 0, quittiert: 0, gesehen: 0, stand: 0, wartet: null}, senden = kind.send, melden = kind.emit;
        kind.send = function (...a) {
            // Erst die Uhr des Kindes nachstellen: Eine Nachricht aus der Zukunft verwirft der Tracker als veraltet.
            if (k.vor !== uhr.jetzt() && kind.connected) { k.vor = uhr.jetzt(); senden.call(kind, {uhrVor: k.vor}); }
            k.gesendet++; return senden.apply(this, a);
        };
        kind.emit = function (name, nachricht, ...rest) {
            if (name === 'message' && nachricht?.uhrFertig) { k.wartet?.(nachricht); return true; }
            if (name === 'exit' || name === 'disconnect') { if (kinder.delete(k) && name === 'exit') melde('kind-beendet', {rolle: args[0]}); k.wartet?.(null); }
            return melden.call(this, name, nachricht, ...rest);
        };
        k.frage = T => new Promise(resolve => { k.wartet = resolve; if (kind.connected) senden.call(kind, {uhr: T}, e => { if (e) resolve(null); }); else resolve(null); });
        kinder.add(k); melde('kind-gestartet', {rolle: args[0]});
        return kind;
    };
    async function alleRuhig(T) {
        for (let bewegt = true; bewegt;) {
            await uhr.ruhe(); bewegt = false;
            for (const k of [...kinder]) {
                if (k.stand === T && k.gesendet === k.quittiert) continue;
                k.quittiert = k.gesendet; k.stand = T;
                const antwort = await k.frage(T);
                if (antwort && antwort.gesendet !== k.gesehen) { k.gesehen = antwort.gesendet; bewegt = true; }
            }
            bewegt ||= [...kinder].some(k => k.gesendet !== k.quittiert);
        }
    }

    const desktop = createDesktop({port: Number(process.env.VFR_MULTITOOL_EFB_PORT), token: process.env.VFR_MULTITOOL_DESKTOP_CONTROL_TOKEN, melde});
    uhr.melder.zusatzarbeit = () => (desktop.offen() ? 'eigene Anfrage' : false);
    const pilot = auftrag.mission ? require('./pilot').createPilot({relay: netz.relay, flug, melde}) : null;
    const helfer = {sprich: e => desktop.sprich(e), funk: e => desktop.funk(e), befehl: e => pilot?.tu(e)};
    (async () => {
        await new Promise(resolve => uhr.echt.setTimeout(resolve, 400)); // Zugangsdaten über stdin, Module laden
        let T = beginn, rest = auftrag.nachlauf ?? 40;
        const echtBeginn = uhr.echt.now ? process.hrtime.bigint() : 0n;
        while (rest > 0 && !(auftrag.bis && flug.t >= auftrag.bis)) {
            T += DT * 1000;
            await uhr.bis(T);
            welt.schritt();
            for (const e of flug.ereignisse.splice(0)) {
                const {typ, t, ...daten} = e;
                melde(typ, daten);
                if (helfer[typ]) Promise.resolve(helfer[typ](daten)).catch(error => melde('ablauf-fehler', {bei: typ, fehler: error.message}));
            }
            if (flug.fertig) rest -= DT;
            await alleRuhig(T);
        }
        melde('lauf-ende', {echteSekunden: Number(process.hrtime.bigint() - echtBeginn) / 1e9, wie: rest > 0 ? 'abbruch' : 'fertig'});
        await new Promise(resolve => uhr.echt.setTimeout(resolve, 150)); // letzte Logzeilen
        // Neustart im Flug: kein geordnetes Ende, wie bei einem Absturz.
        for (const k of kinder) k.kind.kill('SIGKILL');
        process.kill(process.pid, 'SIGKILL');
    })().catch(error => { melde('ablauf-fehler', {fehler: error.stack}); process.kill(process.pid, 'SIGKILL'); });
}
