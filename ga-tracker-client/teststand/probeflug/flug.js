'use strict';
// Flugverlauf aus wiederverwendbaren Abschnitten. Gleicher Startwert = gleicher Flug, Schritt für Schritt (0,1 s).
// Streuung und Takt nach den Aufzeichnungen vom 05.08.2026, „normal“ geeicht an fünf Flügen vom November/Dezember 2026 (README): Steigrate, Querlage und G schwanken auch dann,
// wenn der Pilot „geradeaus“ fliegt. Rohdaten stehen hier nicht, nur die daraus abgeleiteten Kennzahlen.
const DT = 0.1, RAD = Math.PI / 180, FT = 0.3048, KT = 1852 / 3600;
// vs: ft/min, bank: Grad, g: g, windY: kt; jeweils Standardabweichung. alle: Sekunden zwischen Korrekturen von Kurs (Grad Querlage) und Höhe (ft).
const UNRUHE = {
    keine: {vs: 0, bank: 0, g: 0, windY: 0, alle: 0},
    ruhig: {vs: 60, bank: 1, g: 0.015, windY: 0.5, alle: 0},
    normal: {vs: 150, bank: 1.8, g: 0.025, windY: 1.2, alle: 75, korrektur: 14, hoehe: 180},
    boeig: {vs: 350, bank: 5, g: 0.08, windY: 3, alle: 45, korrektur: 18, hoehe: 200, boe: 45},
    sturm: {vs: 700, bank: 10, g: 0.3, windY: 9, alle: 25, korrektur: 25, boe: 15}
};
const klemme = (x, a) => Math.max(-a, Math.min(a, x));
const kursdiff = (a, b) => ((a - b + 540) % 360) - 180;
function versetzt(p, kurs, meter) {
    return {lat: p.lat + meter * Math.cos(kurs * RAD) / 111320, lon: p.lon + meter * Math.sin(kurs * RAD) / (111320 * Math.cos(p.lat * RAD))};
}
function peilung(a, b) {
    const dy = (b.lat - a.lat) * 111320, dx = (b.lon - a.lon) * 111320 * Math.cos(a.lat * RAD);
    return {kurs: (Math.atan2(dx, dy) / RAD + 360) % 360, meter: Math.hypot(dx, dy)};
}

class Flug {
    // paketVerzug: Pakete zwischen Bodenkontakt und neuer Aufsetzrate (im Sim nicht im selben Paket, siehe README).
    constructor({ort, kurs = 30, bodenFt = 510, startwert = 1, abschnitte, paketVerzug = 1, wind = {grad: 240, kt: 10}}) {
        Object.assign(this, {lat: ort.lat, lon: ort.lon, kurs, bodenFt, paketVerzug, wind, abschnitte, saat: startwert >>> 0 || 1});
        Object.assign(this, {t: 0, gs: 0, vs: 0, agl: 0, bank: 0, g: 1, boden: true, unruhe: 'keine', pause: false, pakete: true, slew: false,
            touch: 0, touchOrt: null, bahnen: [], bahnAntwort: 'ok', motor: false, bremse: true, spritGal: 38, fertig: false});
        this.r = {vs1: 0, vs: 0, bank: 0, g: 0, windY: 0, wind: 0}; this.boe = 0; this.naechsteKorrektur = 60; this.korrektur = 0; this.versatz = 0;
        this.befehl = {}; this.ereignisse = []; this.signale = new Set(); this.landungen = [];
        this.lauf = this.plan();
    }
    zufall() { let x = this.saat; x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; this.saat = x >>> 0; return this.saat / 4294967296; }
    normal() { return Math.sqrt(-2 * Math.log(this.zufall() || 1e-9)) * Math.cos(2 * Math.PI * this.zufall()); }
    rausch(alt, sd, tau) { const k = Math.exp(-DT / tau); return alt * k + sd * Math.sqrt(1 - k * k) * this.normal(); }
    melde(typ, daten = {}) { this.ereignisse.push({typ, t: this.t, ...daten}); }
    *plan() { for (const [art, p = {}] of this.abschnitte) { this.melde('abschnitt', {art}); yield* ABSCHNITTE[art](this, p); } this.fertig = true; this.melde('ende'); }

    // befehl: {gs, hoehe|vs, kurs|bank, fpmMax}. Alles Übrige ergibt sich.
    schritt() {
        this.t += DT;
        if (!this.fertig) this.lauf.next();
        const b = this.befehl, u = UNRUHE[this.unruhe], r = this.r, vorher = this.vs;
        this.gs += klemme((b.gs ?? this.gs) - this.gs, (b.gsRate || 3) * DT);
        if (this.boden) {
            this.agl = 0; this.vs = 0; this.bank *= 0.8;
            if (b.kurs !== undefined && this.gs > 1) this.kurs = (this.kurs + klemme(kursdiff(b.kurs, this.kurs), 8 * DT) + 360) % 360;
            this.g += (1 + (this.gs > 5 ? 0.02 * this.normal() : 0) - this.g) * 0.4;
        } else {
            // Zweifach geglättet: Die Steigrate wandert über Sekunden, ohne dass das G bei jedem Schritt springt.
            r.vs1 = this.rausch(r.vs1, u.vs * 1.15, 6); r.vs += (r.vs1 - r.vs) * DT / 1.5;
            r.bank = this.rausch(r.bank, u.bank, 3); r.g = this.rausch(r.g, u.g, 0.45); r.windY = this.rausch(r.windY, u.windY, 0.5);
            if (u.alle && this.t > this.naechsteKorrektur) {
                this.korrektur = this.korrektur ? 0 : u.korrektur * (this.zufall() < 0.5 ? -1 : 1);
                // Der Pilot bügelt eine Höhenabweichung aus: rund 20 s mit 500 ft/min.
                if (this.korrektur) this.versatz = this.versatz ? 0 : u.hoehe || 0;
                this.naechsteKorrektur = this.t + (this.korrektur ? 6 : u.alle * (0.7 + 0.6 * this.zufall()));
            }
            if (!u.alle) this.korrektur = 0;
            const vsZiel = b.vs ?? klemme(((b.hoehe ?? this.agl) + (u.hoehe && b.hoehe ? this.versatz : 0) - this.agl) * 5, b.fpmMax || 700);
            this.vsRuhe = (this.vsRuhe ?? this.vs) + (vsZiel - (this.vsRuhe ?? this.vs)) * DT / (b.traege || 2);
            this.vs = this.vsRuhe + r.vs;
            const bankZiel = b.bank ?? klemme(kursdiff(b.kurs ?? this.kurs, this.kurs) * 1.5, 25);
            this.bankRuhe = (this.bankRuhe ?? 0) + klemme(bankZiel + this.korrektur - (this.bankRuhe ?? 0), 15 * DT);
            this.bank = this.bankRuhe + r.bank;
            this.kurs = (this.kurs + 9.81 * Math.tan(this.bank * RAD) / Math.max(20, this.gs * KT) / RAD * DT + 360) % 360;
            this.agl = Math.max(0, this.agl + this.vs / 60 * DT);
            this.g = 1 / Math.max(0.3, Math.cos(this.bank * RAD)) + (this.vs - vorher) / 60 * FT / DT / 9.81 + r.g + (b.g || 0);
        }
        this.boe = u.boe ? (this.zufall() < DT / u.boe ? 14 : this.boe * (1 - DT / 4)) : 0;
        r.wind = this.rausch(r.wind, 1.5, 20);
        Object.assign(this, versetzt(this, this.kurs, this.gs * KT * DT));
        if (this.gs > 0 || this.motor) this.spritGal = Math.max(2, this.spritGal - 9 / 3600 * DT);
        if (this.touchOffen && --this.touchOffen.pakete < 0) { this.touch = this.touchOffen.fps; this.touchOrt = this.touchOffen.ort; this.touchOffen = null; }
    }
    kontakt(fpm) {
        this.boden = true; this.agl = 0; this.vs = 0; this.vsRuhe = 0; this.g = 1 + fpm / 600;
        this.touchOffen = {pakete: this.paketVerzug, fps: fpm / 60, ort: {lat: this.lat, lon: this.lon}};
    }
    vars() {
        const hoehe = this.bodenFt + this.agl + 4, v = {
            'PLANE LATITUDE': this.lat, 'PLANE LONGITUDE': this.lon, 'PLANE ALTITUDE': hoehe, 'INDICATED ALTITUDE': hoehe, 'PRESSURE ALTITUDE': hoehe,
            'PLANE HEADING DEGREES TRUE': this.kurs, 'PLANE HEADING DEGREES MAGNETIC': (this.kurs + 357) % 360, 'PLANE ALT ABOVE GROUND': this.agl,
            'PLANE BANK DEGREES': -this.bank /* im Sim ist links positiv */, 'PLANE PITCH DEGREES': this.boden ? 0 : -klemme(this.vs / 150, 15), 'G FORCE': this.g, 'VERTICAL SPEED': this.vs,
            'GROUND VELOCITY': this.gs, 'AIRSPEED INDICATED': this.gs > 5 ? this.gs + this.boe / 3 : 0, 'INCIDENCE ALPHA': 3, 'STALL WARNING': 0,
            'GENERAL ENG RPM:1': this.motor ? this.boden && this.gs < 20 ? 900 : 2350 : 0, 'SIM ON GROUND': this.boden ? 1 : 0, 'BRAKE PARKING POSITION': this.bremse ? 1 : 0,
            'PLANE TOUCHDOWN NORMAL VELOCITY': this.touch, 'PLANE TOUCHDOWN LATITUDE': this.touchOrt?.lat || 0, 'PLANE TOUCHDOWN LONGITUDE': this.touchOrt?.lon || 0,
            'AMBIENT WIND VELOCITY': Math.max(0, this.wind.kt + this.r.wind + this.boe), 'AMBIENT WIND DIRECTION': this.wind.grad, 'AIRCRAFT WIND Y': this.r.windY,
            'IS SLEW ACTIVE': this.slew ? 1 : 0, 'ON ANY RUNWAY': this.aufBahn ? 1 : 0, 'FUEL LEFT QUANTITY': this.spritGal / 2, 'FUEL RIGHT QUANTITY': this.spritGal / 2,
            'FUEL TOTAL QUANTITY WEIGHT': this.spritGal * 6
        };
        return v;
    }
}

function* fuer(f, s, tu) { for (let i = 0; i < Math.round(s / DT); i++) { tu?.(i * DT); yield; } }
function* bis(f, fertig, hoechstens = 7200, tu) { for (let i = 0; i < hoechstens / DT && !fertig(); i++) { tu?.(); yield; } }
const ABSCHNITTE = {
    *stand(f, {s = 10, motor}) { if (motor !== undefined) f.motor = motor; f.befehl = {gs: 0, gsRate: 4}; f.bremse = f.gs < 0.5; yield* fuer(f, s, () => { f.bremse = f.gs < 0.5; }); },
    // Wartet am Boden, bis der Missionsteil etwas fertig meldet (Einsteigen, Aussteigen).
    *warte(f, {auf, hoechstens = 600}) { f.befehl = {gs: 0}; yield* bis(f, () => f.signale.has(auf), hoechstens); if (!f.signale.has(auf)) f.melde('wartezeit', {auf}); },
    // Mit Ziel rollt er dorthin, sonst für eine feste Zeit.
    *rollen(f, {s = 60, kt = 12, ziel}) {
        f.motor = true; f.bremse = false;
        if (ziel) { yield* bis(f, () => peilung(f, ziel).meter < 60, 600, () => { f.befehl = {gs: 15, kurs: peilung(f, ziel).kurs}; }); return; }
        f.befehl = {gs: kt, kurs: (f.kurs + 5) % 360}; yield* fuer(f, s);
    },
    *start(f, {unruhe = 'normal', kurs = f.kurs}) {
        f.motor = true; f.bremse = false; f.aufBahn = true; f.befehl = {gs: 80, gsRate: 3.5, kurs};
        yield* bis(f, () => f.gs >= 60);
        f.boden = false; f.aufBahn = false; f.agl = 0.5; f.vsRuhe = 100; f.unruhe = unruhe; f.befehl = {gs: 80, vs: 650, kurs};
        yield* bis(f, () => f.agl > 500);
    },
    *steigen(f, {hoehe, unruhe, kurs = f.kurs, ziel, fpm = 650}) {
        if (unruhe) f.unruhe = unruhe;
        yield* bis(f, () => f.agl > hoehe - 60, 3600, () => { f.befehl = {gs: 90, vs: fpm, kurs: ziel ? peilung(f, ziel).kurs : kurs}; });
    },
    // Reiseflug über Zeit, entlang einer Strecke oder bis kurz vor ein Ziel.
    *reise(f, {s = 7200, hoehe = f.agl, unruhe, strecke, ziel, bisM = 0, gs = 105}) {
        if (unruhe) f.unruhe = unruhe;
        let i = 0;
        yield* bis(f, () => (strecke && i >= strecke.length) || (ziel && peilung(f, ziel).meter < bisM), s, () => {
            const p = ziel || strecke?.[i], w = p && peilung(f, p);
            f.befehl = {gs, hoehe, fpmMax: 500, kurs: w ? w.kurs : f.befehl.kurs ?? f.kurs};
            if (strecke && w.meter < 800) i++;
        });
    },
    // dabei: [Sekunde in der Kurve, Meldung], z. B. eine Frage des Piloten.
    *kurve(f, {grad = 360, bank = 45, g = 0, dabei = []}) {
        const hoehe = f.agl, ab = f.t, offen = [...dabei]; let rest = Math.abs(grad), alt = f.kurs;
        yield* bis(f, () => rest <= 0, 300, () => { if (offen.length && f.t - ab >= offen[0][0]) { const {typ, ...daten} = offen.shift()[1]; f.melde(typ, daten); } rest -= Math.abs(kursdiff(f.kurs, alt)); alt = f.kurs; f.befehl = {gs: f.befehl.gs, hoehe, bank: bank * Math.sign(grad), g}; });
        f.befehl = {gs: f.befehl.gs, hoehe, kurs: f.kurs}; yield* fuer(f, 6);
    },
    // Steil hoch, steil runter, enge Kurven: das, was Übelkeit und Angst auslösen soll.
    *toben(f, {s = 60}) {
        const hoehe = f.agl;
        yield* fuer(f, s, t => { const p = t % 16; f.befehl = {gs: 105, vs: (p < 6 ? 2400 : p < 12 ? -2600 : 0) + (hoehe - f.agl) * 0.4, bank: (t % 32 < 16 ? 1 : -1) * (p > 8 ? 55 : 15), traege: 0.7}; });
        f.befehl = {gs: 105, hoehe, kurs: f.kurs}; yield* fuer(f, 5);
    },
    // Anhaltend steil sinken, danach zurück auf die alte Höhe.
    *sturz(f, {s = 20, vs = -2800}) {
        const hoehe = f.agl, kurs = f.kurs;
        f.befehl = {gs: 120, vs, kurs}; yield* fuer(f, s);
        f.befehl = {gs: 100, hoehe, kurs}; yield* bis(f, () => f.agl > hoehe - 100, 180);
    },
    // Endanflug auf Ziel oder geradeaus, rund 500 ft/min; endet 60 ft über der Schwelle.
    *anflug(f, {ziel, unruhe, luecke}) {
        if (unruhe) f.unruhe = unruhe;
        let kurs = f.kurs;
        yield* bis(f, () => f.agl <= 60, 1800, () => {
            const w = ziel && peilung(f, ziel);
            if (w && w.meter > 1800) kurs = w.kurs;
            // Mit Ziel fliegt er einen Gleitweg von gut 3° und holt Abweichungen durch Böen auf, damit das Aufsetzen am Platz liegt.
            const gs = f.agl > 900 ? 90 : 72, WEG = 0.19, soll = w && Math.max(0, w.meter - 200) * WEG; // ft je Meter
            f.befehl = {gs, vs: w ? Math.max(-900, Math.min(300, (soll - f.agl) * 6 - gs * KT * WEG * 60)) : -500, kurs};
            if (luecke && f.agl < 250 && !f.luecke) { f.luecke = f.t + luecke; f.pakete = false; f.melde('paketluecke', {s: luecke}); }
            if (f.luecke && f.t >= f.luecke) f.pakete = true;
        });
    },
    // fpm: Aufsetzrate; ablage: Meter rechts (+) der Mitte; huepfer: {s, fpm} = Zeit in der Luft und zweiter Kontakt.
    *landung(f, {fpm, ablage = 0, breite = 16, huepfer, bahn = 'ok'}) {
        const kurs = f.kurs, anflugUnruhe = f.unruhe;
        yield* bis(f, () => f.agl <= 0, 60, () => {
            // Ab 15 ft kommt die Aufsetzrate aus dem Drehbuch, ohne Zufall dazwischen. Abgefangen wird weich, mit höchstens 0,2 g.
            if (f.agl < 15) { f.unruhe = 'keine'; f.r.vs1 = f.r.vs = f.r.bank = 0; f.r.g = 0; }
            f.befehl = {gs: 62, vs: f.agl > 15 ? -300 : -fpm, kurs, traege: 0.5};
            if (f.agl < 15) { f.vsRuhe = f.vs + klemme(-fpm - f.vs, 38); f.befehl.vs = f.vsRuhe; }
        });
        const mitte = versetzt(versetzt(f, f.kurs + 90, -ablage), f.kurs, 350);
        f.bahnen = [{icao: 'EDTL', lat: mitte.lat, lon: mitte.lon, heading: f.kurs, length: 1600, width: breite}]; f.bahnAntwort = bahn;
        f.aufBahn = true;
        const eintrag = {t: f.t, fpm: Math.max(fpm, huepfer?.fpm || 0), ablage, breite, huepfer: !!huepfer, bahn};
        f.kontakt(fpm); f.landungen.push(eintrag); f.melde('landung', eintrag);
        f.befehl = {gs: 62, kurs: f.kurs}; yield* fuer(f, 0.3);
        if (huepfer) {
            f.boden = false; f.agl = 0.3;
            yield* fuer(f, huepfer.s, t => { f.vsRuhe = f.vs = 0; f.befehl = {gs: 60, vs: 0, kurs: f.kurs}; f.agl = 0.3 + 4 * Math.sin(Math.PI * Math.min(1, t / huepfer.s)); });
            f.kontakt(huepfer.fpm); yield* fuer(f, 0.3);
        }
        f.unruhe = anflugUnruhe;
    },
    *ausrollen(f, {s = 40}) { f.befehl = {gs: 0, gsRate: 3.5, kurs: f.kurs}; yield* bis(f, () => f.gs <= 12); f.aufBahn = false; f.befehl = {gs: 10, kurs: f.kurs}; yield* fuer(f, s); },
    // Vom Endanflug (oder kurz nach dem Aufsetzen) wieder hoch.
    *durchstarten(f) { if (f.boden) { yield* ABSCHNITTE.start(f, {}); return; } f.befehl = {gs: 80, vs: 700, kurs: f.kurs}; yield* bis(f, () => f.agl > 500); },
    *platzrunde(f, {hoehe = 1000}) {
        for (let i = 0; i < 4; i++) { const kurs = (f.kurs + 270) % 360; yield* bis(f, () => false, i % 2 ? 60 : 35, () => { f.befehl = {gs: 90, hoehe, kurs, fpmMax: 600}; }); }
    },
    // Etwas außerhalb des Flugzeugs: Pilot spricht, Funkpause, Missionsbefehl, Neustart. Der Flug läuft weiter.
    *melden(f, {typ, ...daten}) { f.melde(typ, daten); yield; }
};
module.exports = {Flug, DT, UNRUHE, peilung, versetzt};
