'use strict';
// Spielt einen aufgezeichneten Flug ab statt eines Drehbuchs. Drei Formen vom Sim-Rechner:
//   telemetrie.csv  Halbsekunden-Werte, werden übernommen (zwischen zwei Punkten gerade verbunden, G und Wind gehalten)
//   *.jsonl         Flugprotokoll des Trackers im selben Takt (flightlogs/free-<Start>.jsonl oder mission-….jsonl)
//   spur.csv        ausgedünnte Spur (alle 4–10 s): Steigrate, Querlage und G werden daraus errechnet, dazu die geeichte Unruhe
// Der Weg beginnt an einem festen Ort des Teststands. Aufzeichnungen bleiben außerhalb des Repos, nur der Pfad wird übergeben.
const fs = require('node:fs'), path = require('node:path');
const {Flug, DT, UNRUHE} = require('./flug');
const NEU_S = 30; // so lange in der Luft = neue Landung (§23.13)
const G = 9.81, FT = 0.3048, KT = 1852 / 3600, RAD = Math.PI / 180;

function csv(datei) {
    const [kopf, ...rest] = fs.readFileSync(datei, 'utf8').trim().split(/\r?\n/).map(z => z.split(','));
    const wert = x => (x === 'true' ? true : x === 'false' ? false : x === '' || x === 'null' || x === '?' || x === undefined ? null : Number.isFinite(Number(x)) ? Number(x) : x);
    return rest.map(z => Object.fromEntries(kopf.map((k, i) => [k, wert(z[i])])));
}
// Zeilen des Flugprotokolls in dieselbe Form wie telemetrie.csv, Meter ab dem ersten Punkt.
function protokoll(datei) {
    const werte = fs.readFileSync(datei, 'utf8').split('\n').map(z => { try { return JSON.parse(z); } catch { return null; } })
        .filter(z => z?.type === 'telemetry' && z.sample?.lat != null && z.sample.lon != null).map(z => z.sample).sort((a, b) => a.observedAt - b.observedAt), start = werte[0];
    return werte.map(s => ({...s, t_s: (s.observedAt - start.observedAt) / 1000, nord_m: (s.lat - start.lat) * 111320, ost_m: (s.lon - start.lon) * 111320 * Math.cos(start.lat * RAD)}));
}
function ausTelemetrie(datei) {
    let versatz = 0, vorher = null; const punkte = [];
    for (const p of datei.endsWith('.jsonl') ? protokoll(datei) : csv(datei)) {
        // Pausen werden herausgeschnitten.
        if (p.simPaused) { if (vorher !== null) versatz += p.t_s - vorher; vorher = p.t_s; continue; }
        vorher = p.t_s;
        punkte.push({t: p.t_s - versatz, x: p.ost_m, y: p.nord_m, alt: p.altFt, agl: p.onGround ? 0 : Math.max(0.3, p.aglFt - 3), gs: p.gsKts, vs: p.vsFpm, bank: -p.bankDeg, g: p.gForce, kurs: p.hdg,
            wind: p.windKts, grad: p.windDeg, boden: p.onGround, touch: p.touchdownFpm || 0});
    }
    return {punkte, bahn: null};
}
function ausSpur(ordner) {
    const roh = csv(path.join(ordner, 'spur.csv')), buch = JSON.parse(fs.readFileSync(path.join(ordner, 'flugbuch.json'), 'utf8').replace(/^\uFEFF/, ''));
    const wetterDatei = path.join(ordner, 'wetter.csv'), wetter = fs.existsSync(wetterDatei) ? csv(wetterDatei) : [], beginn = Date.parse(roh[0].zeit_utc);
    const p = roh.map(r => ({t: r.t_s, x: r.ost_m, y: r.nord_m, alt: r.hoehe_msl_ft, boden: r.onGround === 1, grund: r.gelaende_ft})), punkte = [];
    const lin = (t, k, i) => { const a = p[i], b = p[i + 1] || a, f = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0; return a[k] + (b[k] - a[k]) * f; };
    // Auf 0,5 s bringen und über rund 4 s glätten, sonst wären alle Kurven Knicke und alle Höhen Stufen.
    let i = 0; for (let t = 0; t <= p.at(-1).t; t += 0.5) { while (p[i + 1] && p[i + 1].t <= t) i++; punkte.push({t, x: lin(t, 'x', i), y: lin(t, 'y', i), alt: lin(t, 'alt', i), grund: lin(t, 'grund', i), boden: p[i].boden, touch: 0, wind: 0, grad: 0}); }
    for (const k of ['x', 'y', 'alt']) for (let n = 0; n < 3; n++) { const w = punkte.map(q => q[k]); punkte.forEach((q, j) => { let s = 0, m = 0; for (let d = -4; d <= 4; d++) if (w[j + d] !== undefined) { s += w[j + d]; m++; } q[k] = s / m; }); }
    let kurs = 0;
    punkte.forEach((q, j) => {
        const a = punkte[Math.max(0, j - 1)], b = punkte[Math.min(punkte.length - 1, j + 1)], dt = Math.max(0.5, b.t - a.t), m = Math.hypot(b.x - a.x, b.y - a.y);
        q.gs = m / dt / KT; q.vs = q.boden ? 0 : (b.alt - a.alt) / dt * 60; if (m > 1) kurs = (Math.atan2(b.x - a.x, b.y - a.y) / RAD + 360) % 360; q.kurs = kurs;
        q.agl = q.boden ? 0 : Math.max(0.3, q.alt - q.grund);
        const w = wetter.filter(z => Date.parse(z.zeit_utc) <= beginn + q.t * 1000).at(-1); if (w?.wind_kt != null) { q.wind = w.wind_kt; q.grad = w.wind_deg; }
    });
    punkte.forEach((q, j) => {
        const a = punkte[Math.max(0, j - 2)], b = punkte[Math.min(punkte.length - 1, j + 2)], rate = (((b.kurs - a.kurs + 540) % 360) - 180) * RAD / Math.max(0.5, b.t - a.t);
        q.bank = q.boden ? 0 : Math.max(-50, Math.min(50, Math.atan(rate * q.gs * KT / G) / RAD)); q.g = q.boden ? 1 : 1 / Math.cos(q.bank * RAD);
    });
    const letzte = buch.landingAnalysis?.last;
    if (buch.touchdownVsFpm) { let j = punkte.length - 1; while (j > 0 && punkte[j - 1].boden) j--; for (; j < punkte.length; j++) punkte[j].touch = Math.abs(buch.touchdownVsFpm); }
    return {punkte, bahn: letzte?.runway || null, unruhe: 'normal'};
}
// Was die Prüfung erwartet, allein aus der Aufzeichnung: Flug ab 30 s, Hüpfer 0,5–10 s, härtester Kontakt zählt.
function landungen(punkte, bahn) {
    const liste = []; let luft = 0, offen = null;
    punkte.forEach((p, i) => {
        const dt = i ? p.t - punkte[i - 1].t : 0;
        if (!p.boden) { luft += dt; if (offen && luft >= NEU_S) offen = null; return; }
        if (luft >= NEU_S) {
            // Einen kurzen Kontakt zwischen zwei Messpunkten sieht man nicht als „am Boden“, nur an der neuen Rate: Dann war das schon der Hüpfer.
            const vor = punkte.slice(0, i).filter(q => q.t >= p.t - 10), k = vor.findIndex((q, n) => n && q.touch !== vor[n - 1].touch);
            offen = {t: p.t, fpm: 0, ablage: bahn?.offsetM || 0, breite: bahn?.widthM || 16, laenge: bahn?.lengthM || 1000, huepfer: k > 0 && p.t - vor[k].t >= 0.5, vorT: vor[0]?.t ?? p.t, bahn: bahn ? 'ok' : 'leer', unten: 0, langsam: false}; liste.push(offen); }
        else if (offen && luft >= 0.5 && luft <= 10) offen.huepfer = true;
        if (offen) { offen.unten = luft ? 0 : offen.unten + dt; offen.langsam ||= offen.unten >= 2 && p.gs <= 40; }
        luft = 0;
    });
    for (const l of liste) {
        const ab = punkte.filter(p => p.t >= l.vorT && p.t < l.t + 20), vor = punkte.filter(p => p.t < l.vorT).at(-1)?.touch;
        // Die Rate des Kontakts steht im selben oder nächsten Messpunkt; der Wert davor stammt von früher.
        l.fpm = Math.max(0, ...ab.map(p => p.touch).filter(x => x !== vor));
        if (!l.langsam) l.still = 'gleich wieder gestartet';
    }
    return liste;
}
class Abspiel extends Flug {
    constructor({ort, datei, startwert, gespraeche = []}) {
        super({ort, abschnitte: [], startwert});
        const {punkte, bahn, unruhe} = lies(datei);
        Object.assign(this, {punkte, ort0: ort, i: 0, unruheArt: unruhe, soll: landungen(punkte, bahn), rx: {vs1: 0, vs: 0, bank: 0, g: 0}, fertig: false, gespraeche: [...gespraeche], motor: true, bremse: false, bahnAntwort: 'leer'});
        this.setze();
    }
    setze() {
        const P = this.punkte, t = this.t; while (P[this.i + 1] && P[this.i + 1].t <= t) this.i++;
        const a = P[this.i], b = P[this.i + 1] || a, sprung = Math.hypot(b.x - a.x, b.y - a.y) > 60 + 3 * Math.max(a.gs, 30) * KT * Math.max(0.5, b.t - a.t), f = b.t > a.t && !sprung ? (t - a.t) / (b.t - a.t) : 0, lin = k => a[k] + (b[k] - a[k]) * f;
        const x = lin('x'), y = lin('y');
        this.lat = this.ort0.lat + y / 111320; this.lon = this.ort0.lon + x / (111320 * Math.cos(this.ort0.lat * RAD));
        this.gs = lin('gs'); this.vs = lin('vs'); this.bank = lin('bank'); this.g = a.g; this.agl = a.boden ? 0 : Math.max(0.3, b.boden ? a.agl : lin('agl')); this.bodenFt = lin('alt') - this.agl - 4;
        this.kurs = (a.kurs + (((b.kurs - a.kurs + 540) % 360) - 180) * f + 360) % 360; this.wind = {grad: a.grad ?? 0, kt: a.wind ?? 0}; this.boden = a.boden;
        // Mehr als 2 s ohne Messpunkt gilt als Aussetzer des Sims.
        this.pakete = b.t - a.t <= 2 || t - a.t < 0.05;
        if (a.touch && a.touch / 60 !== this.touch) { this.touch = a.touch / 60; if (this.boden) this.touchOrt = {lat: this.lat, lon: this.lon}; }
        if (this.unruheArt && !this.boden) {
            const u = UNRUHE[this.unruheArt], r = this.rx, vorher = r.vs;
            r.vs1 = this.rausch(r.vs1, u.vs * 1.15, 6); r.vs += (r.vs1 - r.vs) * DT / 1.5; r.bank = this.rausch(r.bank, u.bank, 3); r.g = this.rausch(r.g, u.g, 0.45);
            if (this.agl > 100) { this.vs += r.vs; this.bank += r.bank; } this.g += r.g + (r.vs - vorher) / 60 * FT / DT / G;
        }
    }
    schritt() {
        this.t += DT;
        if (this.fertig) return;
        this.setze();
        while (this.gespraeche[0] <= this.t) { this.gespraeche.shift(); this.melde('sprich'); }
        const l = this.soll[0];
        if (l && this.t >= l.t) {
            this.soll.shift();
            if (l.bahn === 'ok') { const quer = (this.kurs + 90) * RAD, m = -l.ablage; this.bahnen = [{icao: 'EDTL', heading: this.kurs, length: l.laenge, width: l.breite, lat: this.lat + (m * Math.cos(quer) + 100 * Math.cos(this.kurs * RAD)) / 111320, lon: this.lon + (m * Math.sin(quer) + 100 * Math.sin(this.kurs * RAD)) / (111320 * Math.cos(this.lat * RAD))}]; }
            this.bahnAntwort = l.bahn; this.landungen.push(l); this.melde('landung', {...l, t: undefined});
        }
        if (this.t >= this.punkte.at(-1).t) { this.fertig = true; this.pakete = true; this.melde('ende'); }
    }
}
const lies = datei => (path.basename(datei) === 'spur.csv' ? ausSpur(path.dirname(datei)) : ausTelemetrie(datei));
// Testflüge aus einem Ordner: je Unterordner einer. Der Name ist nur eine laufende Nummer.
function fluegeAus(ordner, ort) {
    const dateien = fs.readdirSync(ordner, {recursive: true}).filter(d => /(^|[\\/])((telemetrie|spur)\.csv|(free-\d+|mission-.+--.+)\.jsonl)$/.test(d)).sort(), fluege = {};
    let logs = 0;
    for (const d of dateien) {
        const datei = path.resolve(ordner, d), {punkte} = lies(datei), log = d.endsWith('.jsonl'),
            nr = log ? String(++logs).padStart(2, '0') : path.basename(path.dirname(datei)).slice(0, 2), art = log ? 'protokoll' : d.endsWith('spur.csv') ? 'spur' : 'telemetrie';
        // Zeiten, zu denen der Pilot gesprochen hat (Anfang der Aufnahme, rund 2 s vor dem Eingang).
        const zeiten = path.join(path.dirname(datei), 'gespraech-zeiten.csv'), beginn = art === 'spur' && fs.existsSync(zeiten) ? Date.parse(csv(datei)[0].zeit_utc) : 0;
        const gespraeche = beginn ? csv(zeiten).filter(z => z.art === 'COMPANION_TURN' && z.ereignis === 'received').map(z => (Date.parse(z.zeit_utc) - beginn) / 1000 - 2).filter(s => s > 0) : [];
        const sprung = art === 'spur' && punkte.some(p => p.gs > 400);
        if (sprung) { console.log(`ausgelassen: ${art}-${nr}, Ortswechsel im Flugweg`); continue; }
        fluege[`${art}-${nr}`] = {text: `Aufzeichnung ${art} ${nr}, ${Math.round(punkte.at(-1).t / 60)} min`, echt: true, inDerLuft: !punkte.at(-1).boden, flug: {ort, datei, abschnitte: []}};
        if (gespraeche.length) fluege[`${art}-${nr}-gespraech`] = {...fluege[`${art}-${nr}`], text: `wie ${art}-${nr}, dazu ${gespraeche.length} Gespräche zu den echten Zeiten`, flug: {ort, datei, abschnitte: [], gespraeche}};
    }
    if (!dateien.length) throw new Error('keine telemetrie.csv, spur.csv oder Flugprotokolle (free-….jsonl, mission-….jsonl) gefunden');
    return fluege;
}
module.exports = {Abspiel, fluegeAus, lies, landungen};
