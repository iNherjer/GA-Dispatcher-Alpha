'use strict';
// Liest Muster aus Logs des Sim-Rechners: ga-tracker-debug.txt oder Flugprotokoll (.jsonl). Gibt nur Kennzahlen aus,
// keine Texte, Namen oder Orte. Daraus werden die Werte in flug.js abgeglichen.
const fs = require('node:fs');
const {zeilen} = require('./pruefer');

const zahl = x => (Number.isFinite(parseFloat(x)) ? parseFloat(x) : null);
function verteilung(werte) {
    const w = werte.filter(x => x !== null).sort((a, b) => a - b), p = q => w[Math.min(w.length - 1, Math.floor(q * w.length))];
    return w.length ? `n=${w.length} p10=${p(0.1)} p50=${p(0.5)} p90=${p(0.9)} max=${w.at(-1)}` : 'keine Werte';
}
function auswerten(dateien) {
    if (!dateien.length) throw new Error('--auswerten braucht mindestens eine Datei');
    for (const datei of dateien) {
        const text = fs.readFileSync(datei, 'utf8');
        console.log(`\n${datei.split(/[\\/]/).at(-1)} (${text.length} Zeichen)`);
        const erste = text.slice(0, text.indexOf('\n'));
        if (erste.startsWith('{')) { protokoll(text); continue; }
        const log = zeilen(text, 0), von = art => log.filter(z => z.art === art);
        for (const [art, feld] of [['SIM_WEATHER', 'turb'], ['SIM_WEATHER', 'gust'], ['TRACKER_TELEMETRY_DELAY', 'sourceGapMs'], ['TRACKER_TELEMETRY_DELAY', 'loopLagMs'], ['MISSION_START_SOURCE_LATE', 'gapMs']])
            if (von(art).length) console.log(`  ${art} ${feld}: ${verteilung(von(art).map(z => zahl(z[feld])))}`);
        const wind = von('SIM_WEATHER').map(z => zahl(String(z.wind || '').split('/')[0]));
        if (wind.length) console.log(`  SIM_WEATHER wind kt: ${verteilung(wind)}`);
        // Ablauf je Aufsetzen: Kontakt, danach wie spät Ort und Rate eintreffen.
        const proben = von('LANDING_SAMPLE').map(z => { try { return {s: z.s, ...JSON.parse(z.rest)}; } catch { return null; } }).filter(Boolean);
        for (const p of proben) console.log(`  LANDING_SAMPLE ${p.event} ${Object.entries(p).filter(([k, v]) => !['s', 'at', 'event'].includes(k) && typeof v !== 'object').map(([k, v]) => `${k}=${v}`).join(' ')}`);
        for (const art of ['COMPANION_LANDING', 'MISSION_LANDING_VOICE']) for (const z of von(art)) console.log(`  ${art} ${['form', 'stage', 'hop', 'off', 'reason'].filter(k => z[k]).map(k => `${k}=${z[k]}`).join(' ')}`);
        const gruende = {}; for (const z of von('COMPANION_REMARK')) gruende[z.reason] = (gruende[z.reason] || 0) + 1;
        console.log(`  COMPANION_REMARK Gründe: ${JSON.stringify(gruende)}`);
        const fehlt = ['LANDING_SAMPLE', 'SIM_WEATHER', 'TRACKER_TELEMETRY_DELAY', 'COMPANION_REMARK'].filter(art => !von(art).length);
        if (fehlt.length) console.log(`  nicht enthalten: ${fehlt.join(', ')}`);
    }
}
// Flugprotokoll: je Zeile ein Messpunkt; Namen wie im Protokoll des Trackers.
function protokoll(text) {
    const punkte = text.split('\n').filter(Boolean).map(z => { try { const p = JSON.parse(z); return p.sample || p.data || p; } catch { return null; } }).filter(p => p && typeof p === 'object');
    const nimm = (...namen) => punkte.map(p => { const n = namen.find(k => typeof p[k] === 'number'); return n ? p[n] : null; });
    const luft = punkte.map(p => p.onGround === false);
    const zeit = nimm('observedAt', 'at', 't', 'ts').map(t => (t === null ? null : t > 1e6 ? t / 1000 : t));
    console.log(`  Abstand der Punkte s: ${verteilung(zeit.slice(1).map((t, i) => (t === null || zeit[i] === null ? null : Math.round((t - zeit[i]) * 100) / 100)))}`);
    for (const [name, ...k] of [['Steigrate ft/min', 'vsFpm', 'verticalSpeedFpm', 'vs'], ['Querlage Grad', 'bankDeg', 'bank'], ['G', 'gForce', 'g'], ['Wind kt', 'windKts'], ['Turbulenz %', 'turbulencePct']])
        console.log(`  ${name} in der Luft: ${verteilung(nimm(...k).map((x, i) => (luft[i] && x !== null ? Math.abs(x) : null)))}`);
}
module.exports = {auswerten};
