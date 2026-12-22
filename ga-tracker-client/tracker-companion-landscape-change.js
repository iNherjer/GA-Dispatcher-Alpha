'use strict';
// Landschaftswechsel und Landesgrenzen für die eigenen Bemerkungen: aus Flächenanteilen, Grenzlinien und Flugspur
// wird ein Anlass. Reine Rechnung ohne Uhr, Netz oder Log; Takt, Stille und ruhige Fluglage prüft der Aufrufer.
// Bemerkenswert ist, was sich deutlich von den letzten zehn Minuten abhebt (§23.14). Feld, Wald und Dorf wechseln
// ständig; offenes Land ist deshalb nie ein Anlass.
// Im Zweifel bleibt das Modul still.

const MIN = 60 * 1000;
const limits = Object.freeze({
    evalMs: 30 * 1000, evalM: 2000,
    gapMs: MIN, jumpM: 5000, unknownMs: 2 * MIN,
    // jetzt: Mittel der letzten 75 s; davor: Mittel bis 11,5 min zurück, mindestens 5,5 min weit.
    nowMs: 75 * 1000, beforeMs: 11.5 * MIN, minBeforeMs: 5.5 * MIN,
    // Dieselbe Art frühestens nach 20 min wieder, ausgesprochen ohne Namen erst nach 45 min.
    againMs: 20 * MIN, saidAgainMs: 45 * MIN,
    maxAgeMs: 5 * MIN,
    reliefWindowM: 10000, sameCrossingM: 50,
    // [Einstieg, Ausstieg]
    mountainRock: Object.freeze([0.25, 0.15]), mountainReliefM: Object.freeze([700, 450])
});
// now: ab diesem Anteil jetzt, before: höchstens so viel davor, stay: Anteil, solange der Anlass gilt. Bei gone umgekehrt.
// Trifft mehreres zugleich zu, gilt das Erste. named: Der Name kommt dazu, wenn die Karte ihn eindeutig hergibt.
const RULES = [
    {id: 'mountain', share: 'mountain', now: 0.99, before: 0.2, stay: 0.5, text: 'unter uns ist jetzt Gebirge, davor war es lange flacher'},
    {id: 'water', share: 'water', now: 0.25, before: 0.08, stay: 0.15, named: true, text: 'unter uns ist jetzt viel Wasser, davor war lange fast nur Land'},
    {id: 'city', share: 'city', now: 0.35, before: 0.18, stay: 0.2, named: true, text: 'unter uns ist jetzt eine Stadt, davor war lange wenig Bebauung'},
    {id: 'wood', share: 'wood', now: 0.6, before: 0.35, stay: 0.45, text: 'unter uns ist jetzt ein großes Waldgebiet, davor war lange viel weniger Wald'},
    {id: 'wood_end', share: 'wood', gone: true, now: 0.25, before: 0.55, stay: 0.4, text: 'das große Waldgebiet liegt jetzt hinter uns'}
];
const applies = (rule, value, limit) => (rule.gone ? value <= limit : value >= limit);
const mean = (rows, key) => rows.reduce((sum, row) => sum + (row.shares[key] || 0), 0) / rows.length;
const COUNTRIES = {
    ALB: 'in Albanien', AND: 'in Andorra', AUT: 'in Österreich', BEL: 'in Belgien', BGR: 'in Bulgarien',
    BIH: 'in Bosnien und Herzegowina', BLR: 'in Belarus', CHE: 'in der Schweiz', CYP: 'auf Zypern', CZE: 'in Tschechien',
    DEU: 'in Deutschland', DNK: 'in Dänemark', ESP: 'in Spanien', EST: 'in Estland', FIN: 'in Finnland',
    FRA: 'in Frankreich', GBR: 'in Großbritannien', GRC: 'in Griechenland', HRV: 'in Kroatien', HUN: 'in Ungarn',
    IRL: 'in Irland', ISL: 'auf Island', ITA: 'in Italien', LIE: 'in Liechtenstein', LTU: 'in Litauen',
    LUX: 'in Luxemburg', LVA: 'in Lettland', MCO: 'in Monaco', MDA: 'in Moldau', MKD: 'in Nordmazedonien',
    MLT: 'auf Malta', MNE: 'in Montenegro', NLD: 'in den Niederlanden', NOR: 'in Norwegen', POL: 'in Polen',
    PRT: 'in Portugal', ROU: 'in Rumänien', RUS: 'in Russland', SMR: 'in San Marino', SRB: 'in Serbien',
    SVK: 'in der Slowakei', SVN: 'in Slowenien', SWE: 'in Schweden', TUR: 'in der Türkei', UKR: 'in der Ukraine',
    VAT: 'im Vatikan', XKX: 'im Kosovo'
};
const M_PER_DEG = 111320, FT_M = 0.3048;

function distanceM(a, b) {
    const east = (b.lon - a.lon) * Math.cos((a.lat + b.lat) * Math.PI / 360);
    return Math.hypot(east, b.lat - a.lat) * M_PER_DEG;
}

// Auf welcher Seite der Geraden a→b liegt p? Punkte genau darauf zählen zu einer Seite (halboffene Regel).
// Gerechnet wird in Grad: Die Streckung der Achsen ändert weder Seiten noch die Lage des Schnittpunkts.
const side = (a, b, p) => (b.lon - a.lon) * (p.lat - a.lat) - (b.lat - a.lat) * (p.lon - a.lon);
const leftOf = (a, b, p) => side(a, b, p) >= 0;

// Alle Schnittpunkte der Strecke prev→now, in Flugrichtung sortiert; from/to sind verlassenes und betretenes Land.
function crossings(prev, now, borders) {
    const legM = distanceM(prev, now), hits = [];
    let part = 0;
    for (const line of borders) for (const points of line.parts || []) {
        part++;
        for (let i = 1; i < points.length; i++) {
            const a = points[i - 1], b = points[i], startsLeft = leftOf(a, b, prev);
            if (startsLeft === leftOf(a, b, now) || leftOf(prev, now, a) === leftOf(prev, now, b)) continue;
            const before = side(a, b, prev), share = before / (before - side(a, b, now));
            const left = line.left || '', right = line.right || '';
            hits.push({m: share * legM, part, from: startsLeft ? left : right, to: startsLeft ? right : left});
        }
    }
    return hits.sort((x, y) => x.m - y.m);
}

// Dieselbe Linie aus zwei Kacheln zählt einmal. Zwei Schnittpunkte desselben Linienstücks bleiben zwei.
function mergeDuplicates(hits) {
    const same = (x, y) => !x || !y || x === y;
    const merged = [];
    for (const hit of hits) {
        const twin = merged.find(row => hit.m - row.m < limits.sameCrossingM && !row.parts.has(hit.part)
            && same(row.from, hit.from) && same(row.to, hit.to));
        if (!twin) { merged.push({...hit, parts: new Set([hit.part])}); continue; }
        twin.parts.add(hit.part);
        twin.from = twin.from || hit.from;
        twin.to = twin.to || hit.to;
    }
    return merged;
}

const codesOf = hit => [...new Set([hit.from, hit.to].filter(Boolean))].sort();
const subset = (a, b) => a.every(code => b.includes(code));

// Letzte gültige Kreuzung der Strecke: je Grenze zählt nur eine ungerade Anzahl (sonst hin und zurück).
function lastCrossing(hits) {
    const groups = new Map();
    for (const hit of hits) {
        const key = codesOf(hit).join();
        const group = groups.get(key) || {count: 0};
        groups.set(key, {count: group.count + 1, hit});
    }
    return [...groups.values()].filter(group => group.count % 2 === 1).map(group => group.hit)
        .sort((x, y) => y.m - x.m)[0] || null;
}

function createLandscapeChange() {
    // Uhr: Pausenzeit wird herausgerechnet, alle Fristen laufen auf der bereinigten Zeit.
    let lastCall = null, pauseStart = null, paused = 0;
    // Zustand seit dem Abheben bzw. der letzten Unterbrechung; samples: [{at, shares}] der letzten Minuten.
    let last, travelled, track, samples, mountain, unknown;
    // Neuester Anlass je Art; open heißt noch nicht ausgesprochen.
    let landscape, border;
    // Vermerke für den Flug: ab wann eine Art wieder darf, genannte Namen, genannte Grenzen.
    const restUntil = new Map(), saidNames = new Set(), saidBorders = [];

    function dropLandscape() { samples = []; mountain = false; landscape = null; }
    function discard() {
        dropLandscape();
        last = border = null;
        travelled = unknown = 0;
        track = [];
    }
    discard();

    const clock = t => (pauseStart === null ? t : pauseStart) - paused;

    function relief(input) {
        if (Number.isFinite(input.altFt) && Number.isFinite(input.aglFt)) {
            track.push({d: travelled, h: (input.altFt - input.aglFt) * FT_M});
        }
        track = track.filter(point => travelled - point.d <= limits.reliefWindowM);
        const heights = track.map(point => point.h);
        return heights.length < 2 ? 0 : Math.max(...heights) - Math.min(...heights);
    }

    // Gebirge hält sich über die Ausstiegsschwelle, sonst flattert es am Rand.
    function isMountain(shares, reliefM) {
        const step = mountain ? 1 : 0;
        return (shares.rock || 0) >= limits.mountainRock[step] || reliefM >= limits.mountainReliefM[step];
    }

    // Gilt der Landschaftsanlass noch, nach Alter und letzter Messung?
    function valid(entry, now) {
        const latest = samples[samples.length - 1];
        return now - entry.row.born <= limits.maxAgeMs && Boolean(latest) && applies(entry.rule, latest.shares[entry.rule.share] || 0, entry.rule.stay);
    }

    function follow(data, reliefM, now, t) {
        mountain = isMountain(data.shares, reliefM);
        samples = samples.filter(row => now - row.at <= limits.beforeMs);
        samples.push({at: now, shares: {...data.shares, mountain: mountain ? 1 : 0}});
        const current = samples.filter(row => now - row.at < limits.nowMs), before = samples.filter(row => now - row.at >= limits.nowMs);
        if (current.length < 2 || !before.length || now - before[0].at < limits.minBeforeMs) return;
        const rule = RULES.find(row => applies(row, mean(current, row.share), row.now)
            && applies({gone: !row.gone}, mean(before, row.share), row.before) && !(now < restUntil.get(row.id)));
        // Solange etwas Bemerkenswerteres gilt, verdrängt es nichts von weiter hinten in der Liste.
        if (!rule || (landscape && valid(landscape, now) && RULES.indexOf(landscape.rule) < RULES.indexOf(rule))) return;
        const name = (rule.named && data.nameFor?.(rule.id)) || '';
        restUntil.set(rule.id, now + limits.againMs);
        // Wo etwas Neues beginnt, ist das Ende des Waldes keine eigene Meldung mehr.
        restUntil.set('wood_end', now + limits.againMs);
        if (name && saidNames.has(name)) return;
        landscape = {open: true, rule, row: Object.freeze({what: 'landscape', at: t, text: rule.text, ...(name ? {name} : {}), born: now})};
    }

    function cross(prev, position, borders, now, t) {
        const hit = lastCrossing(mergeDuplicates(crossings(prev, position, borders)));
        if (!hit) return;
        const codes = codesOf(hit), open = border && border.open && now - border.row.born <= limits.maxAgeMs ? border.row : null;
        border = null;
        // Gleich wieder zurück, bevor davon die Rede war: kein Anlass.
        if (open && subset(open.codes, codes) && subset(codes, open.codes)) return;
        if (saidBorders.some(said => subset(said, codes) || subset(codes, said))) return;
        const where = Object.hasOwn(COUNTRIES, hit.to) ? `, jetzt sind wir ${COUNTRIES[hit.to]}` : '';
        const text = `wir haben die Landesgrenze überflogen${where}`;
        border = {open: true, row: Object.freeze({what: 'border', at: t, text, born: now, codes: Object.freeze(codes)})};
    }

    function evaluate(input, position, around, now, t) {
        const prev = last;
        travelled += prev ? distanceM(prev, position) : 0;
        last = {...position, at: now};
        const reliefM = relief(input), data = around();
        if (!data || !data.shares) {
            unknown += prev ? now - prev.at : 0;
            if (unknown > limits.unknownMs) dropLandscape();
            return;
        }
        unknown = 0;
        if (prev) cross(prev, position, data.borders || [], now, t);
        follow(data, reliefM, now, t);
    }

    function update(input, t, around) {
        const backwards = lastCall !== null && t < lastCall;
        const gap = lastCall !== null && pauseStart === null && t - lastCall > limits.gapMs;
        if (backwards || gap) discard();
        if (backwards) { pauseStart = null; restUntil.clear(); }
        if (input.simPaused === true) {
            lastCall = t;
            if (pauseStart === null) pauseStart = t;
            return;
        }
        if (pauseStart !== null) { paused += t - pauseStart; pauseStart = null; }
        if (input.onGround !== false || input.slewActive === true) { lastCall = t; discard(); return; }
        // Ein Takt ohne Position zählt wie keiner.
        if (!Number.isFinite(input.lat) || !Number.isFinite(input.lon)) return;
        lastCall = t;
        const position = {lat: input.lat, lon: input.lon}, now = clock(t);
        const movedM = last ? distanceM(last, position) : 0;
        if (movedM > limits.jumpM) discard();
        if (last && now - last.at < limits.evalMs && movedM < limits.evalM) return;
        evaluate(input, position, around, now, t);
    }

    function holds(row, input, t) {
        if (!row || input.onGround !== false || clock(t) - row.born > limits.maxAgeMs) return false;
        if (row.what === 'border') return Boolean(border) && border.row === row;
        return Boolean(landscape) && landscape.row === row && valid(landscape, clock(t));
    }

    function pending(input, t) {
        const found = [border, landscape].find(entry => entry && entry.open && holds(entry.row, input, t));
        return found ? found.row : null;
    }

    function take(row) {
        if (!row) return;
        if (row.what === 'border') saidBorders.push(row.codes);
        else if (row.name) saidNames.add(row.name);
        else if (landscape?.row === row) restUntil.set(landscape.rule.id, row.born + limits.saidAgainMs);
        for (const entry of [border, landscape]) if (entry && entry.row === row) entry.open = false;
    }

    function reset() {
        discard();
        restUntil.clear();
        saidNames.clear();
        saidBorders.length = 0;
        lastCall = pauseStart = null;
        paused = 0;
    }

    return Object.freeze({update, pending, holds, take, reset});
}

module.exports = {createLandscapeChange, limits};
