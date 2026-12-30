'use strict';
// Automatischer Probeflug: feste Testflüge durch den echten tracker.js, danach automatische Prüfung (siehe README.md).
//   node ga-tracker-client/teststand/probeflug.js [--lang] [--nur name,name] [--gleichzeitig 4] [--tracker ordner] [--liste]
//   node ga-tracker-client/teststand/probeflug.js --abspielen ordner [--tracker ordner]      aufgezeichnete Flüge vom Sim-Rechner
//   node ga-tracker-client/teststand/probeflug.js --auswerten datei [datei …]      Muster aus Logs des Sim-Rechners
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), net = require('node:net');
const {spawn} = require('node:child_process'), {randomBytes} = require('node:crypto');

const args = process.argv.slice(2), wert = name => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
if (args.includes('--auswerten')) { require('./probeflug/auswerten').auswerten(args.slice(args.indexOf('--auswerten') + 1)); return; }
const {FLUEGE, LANG} = require('./probeflug/drehbuecher'), {pruefe} = require('./probeflug/pruefer');
const vorlader = path.join(__dirname, 'probeflug', 'vorlader.js');
// Andere Kopie des Trackers prüfen (Gegenprobe); der Teststand kommt dann auch von dort.
const trackerOrdner = path.resolve(wert('--tracker') || path.join(__dirname, '..'));

const freierPort = () => new Promise((resolve, reject) => { const s = net.createServer().on('error', reject).listen(0, '127.0.0.1', () => { const {port} = s.address(); s.close(() => resolve(port)); }); });
function start(ordner) {
    return freierPort().then(port => new Promise(resolve => {
        const daten = path.join(ordner, 'daten'), konsole = fs.openSync(path.join(ordner, 'konsole.txt'), 'a');
        // Nur das Nötigste aus der eigenen Umgebung: keine Schlüssel, keine Konten.
        const env = {PATH: process.env.PATH, HOME: ordner, USERPROFILE: ordner, TMPDIR: ordner, TEMP: ordner, TMP: ordner, LOCALAPPDATA: ordner, APPDATA: ordner, SystemRoot: process.env.SystemRoot || '', TZ: 'Europe/Berlin',
            PROBEFLUG: path.join(ordner, 'auftrag.json'), NODE_OPTIONS: `--require ${JSON.stringify(path.join(trackerOrdner, path.relative(path.join(__dirname, '..'), vorlader)))}`,
            VFR_MULTITOOL_TRACKER_DATA_DIR: daten, VFR_MULTITOOL_TRACKER_HEADLESS: '1', VFR_MULTITOOL_TRACKER_CHANNEL: 'alpha', VFR_MULTITOOL_APT_EXECUTION: '1', VFR_MULTITOOL_MISSION_EXECUTION_DEBUG_DISABLED: '0',
            VFR_MULTITOOL_DESKTOP_AUDIO_PLAYER: '1', VFR_MULTITOOL_DESKTOP_PAX_CAPTURE_TIME: '1', VFR_MULTITOOL_DESKTOP_NAVIGATION_PLAYER: '1', VFR_MULTITOOL_DESKTOP_CONTROL_TOKEN: randomBytes(32).toString('hex'),
            VFR_MULTITOOL_UI_LANGUAGE: 'de', VFR_MULTITOOL_EFB_PORT: String(port)};
        const kind = spawn(process.execPath, [path.join(trackerOrdner, 'tracker.js')], {cwd: ordner, env, stdio: ['pipe', konsole, konsole]});
        kind.stdin.on('error', () => {});
        kind.stdin.write(JSON.stringify({pilotId: 'PROBEFLUG', pin: '1234', voice: {provider: 'gemini', apiKey: 'attrappe-kein-schluessel', geminiPlan: 'free'}}) + '\n');
        const wache = setTimeout(() => { fs.appendFileSync(path.join(ordner, 'ereignisse.jsonl'), JSON.stringify({typ: 'ablauf-fehler', fehler: 'Wachhund: Lauf hängt'}) + '\n'); kind.kill('SIGKILL'); }, 240000);
        kind.on('exit', () => { clearTimeout(wache); fs.closeSync(konsole); resolve(); });
    }));
}

async function fliege(name, flug, wurzel) {
    const ordner = path.join(wurzel, name), daten = path.join(ordner, 'daten'), beginn = Date.now();
    fs.mkdirSync(daten, {recursive: true});
    const lade = datei => require(path.join(trackerOrdner, datei));
    const auftrag = {ordner, start: new Date().setUTCHours(10, 0, 0, 0), nachlauf: 40, kiAus: flug.kiAus, langeAntwort: flug.langeAntwort, gespraech: flug.gespraech, szene: flug.szene, mission: !!flug.mission, flug: {...flug.flug, startwert: flug.startwert || 1}};
    const schreibe = extra => fs.writeFileSync(path.join(ordner, 'auftrag.json'), JSON.stringify({...auftrag, ...extra}));
    const maren = lade('../pax-companion-profile-core').fromTemplate('maren');
    lade('tracker-companion-selection').createSelectionStore({directory: daten, pilotId: 'PROBEFLUG'})
        .save({revision: 1, selection: {schema: 'ga.companion-selection.v1', enabled: true, profile: {...maren, traits: {...maren.traits, ...flug.maren?.traits}}, ...(flug.maren?.stomach === undefined ? {} : {stomach: flug.maren.stomach})}}, 'on', 0);
    if (flug.mission) require(path.join(trackerOrdner, 'teststand/probeflug/mission')).lege(daten, {...flug.mission, jetzt: auftrag.start - 60000});
    if (flug.neustart) {
        schreibe({bis: flug.neustart.bei});
        await start(ordner);
        const signale = (fs.existsSync(path.join(ordner, 'ereignisse.jsonl')) ? fs.readFileSync(path.join(ordner, 'ereignisse.jsonl'), 'utf8') : '').split('\n').filter(Boolean).map(z => JSON.parse(z)).filter(e => e.typ === 'mission' && e.fertig).map(e => [e.s, e.fertig]);
        schreibe({ab: flug.neustart.bei + flug.neustart.pause, signale});
    } else schreibe({});
    await start(ordner);
    let ergebnis;
    try { ergebnis = pruefe(flug, ordner); } catch (error) { ergebnis = {fehler: [`Prüfung nicht möglich: ${error.message}`], hinweise: []}; }
    return {name, text: flug.text, sekunden: (Date.now() - beginn) / 1000, ordner, ...ergebnis};
}

async function main() {
    const echt = wert('--abspielen'), alle = echt ? require('./probeflug/abspielen').fluegeAus(echt, FLUEGE['reise-ruhig'].flug.ort) : {...FLUEGE, ...LANG}, nur = wert('--nur')?.split(',');
    const namen = nur || Object.keys(echt || args.includes('--lang') ? alle : FLUEGE), fremd = namen.filter(n => !alle[n]);
    if (args.includes('--liste')) { for (const [n, f] of Object.entries(alle)) console.log(`${echt ? 'echt' : n in LANG ? 'lang' : 'kurz'}  ${n.padEnd(24)} ${f.text}`); return; }
    if (fremd.length) throw new Error(`unbekannter Flug: ${fremd.join(', ')} (--liste zeigt alle)`);
    const wurzel = fs.mkdtempSync(path.join(process.env.PROBEFLUG_ABLAGE || os.tmpdir(), 'probeflug-')), beginn = Date.now(), ergebnisse = [], offen = [...namen];
    const gleichzeitig = Math.max(1, Number(wert('--gleichzeitig')) || Math.min(4, Math.floor(os.cpus().length / 2)));
    await Promise.all(Array.from({length: gleichzeitig}, async () => {
        for (let n; (n = offen.shift());) {
            const e = await fliege(n, alle[n], wurzel); ergebnisse.push(e);
            console.log(`${e.fehler.length ? 'ROT ' : 'ok  '} ${n.padEnd(24)} ${String(e.dauer ?? '-').padStart(3)} min in ${e.sekunden.toFixed(0).padStart(2)} s | Landung ${(e.landungen || []).join(', ') || '-'} | Bemerkungen ${e.bemerkungen ?? '-'} | ${e.vorgaenge ? 'Vorgänge ' + Object.values(e.vorgaenge).join('/') : 'Reaktionen ' + ((e.reaktionen || []).join(', ') || '-')}`);
            for (const f of e.fehler) console.log(`       ✗ ${f}`);
            for (const h of e.hinweise) console.log(`       · ${h}`);
        }
    }));
    const rot = ergebnisse.filter(e => e.fehler.length);
    fs.writeFileSync(path.join(wurzel, 'ergebnis.json'), JSON.stringify(ergebnisse, null, 1));
    console.log(`\n${ergebnisse.length - rot.length} von ${ergebnisse.length} Flügen in Ordnung, ${((Date.now() - beginn) / 1000).toFixed(0)} s. Logs: ${wurzel}`);
    console.log(`Gesperrte Ziele: ${[...new Set(ergebnisse.flatMap(e => e.abgelehnt || []))].join(', ') || 'keine'}`);
    process.exitCode = rot.length ? 1 : 0;
}
main().catch(error => { console.error(error); process.exitCode = 1; });
