'use strict';
// Macht aus den gespeicherten Kartenobjekten (fixtures/companion-remark-tiles.json.gz) wieder echte Vektorkacheln, damit im
// Probeflug derselbe Weg läuft wie im Flug: Abruf, Kacheldecoder, Umgebungsspeicher. Gegenstück zu toElement in tracker-surroundings.js.
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const EXTENT = 4096;
let tiles;
const lade = () => (tiles ||= JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, '../../fixtures/companion-remark-tiles.json.gz')))).tiles);

const varint = n => { const out = []; while (n > 127) { out.push((n % 128) | 128); n = Math.floor(n / 128); } out.push(n); return Buffer.from(out); };
const feld = (nr, daten) => Buffer.concat([varint(nr * 8 + 2), varint(daten.length), daten]);
const zahl = (nr, wert) => Buffer.concat([varint(nr * 8), varint(wert)]);
const zick = n => (n < 0 ? -n * 2 - 1 : n * 2);

function ebene(tags) {
    if (tags.amenity) return ['poi', {class: 'place_of_worship', subclass: tags.religion || ''}];
    if (tags.historic) return ['poi', {class: 'castle', subclass: tags.historic === 'ruins' ? 'ruins' : 'castle'}];
    if (tags.man_made) return ['poi', {class: 'attraction', subclass: 'tower'}];
    if (tags.place) return ['place', {class: tags.place}];
    if (tags.natural === 'water') return ['water_name', {class: 'lake'}];
    if (tags.waterway) return ['waterway', {class: tags.waterway}];
    if (tags.highway) return ['transportation_name', {class: tags.highway, ...(tags.bridge ? {brunnel: 'bridge'} : {})}];
    if (tags.natural === 'peak') return ['mountain_peak', {class: 'peak', ...(tags.ele ? {ele: tags.ele} : {})}];
    if (tags.aeroway) return ['aerodrome_label', {class: 'other'}];
    return null;
}
function geometrie(element, z, x, y) {
    const n = 2 ** z, punkt = p => {
        const s = Math.sin(p.lat * Math.PI / 180);
        return [Math.round(((p.lon + 180) / 360 * n - x) * EXTENT), Math.round(((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n - y) * EXTENT)];
    };
    const teile = element.members ? element.members.map(m => m.geometry.map(punkt)) : [[punkt(element)]], werte = [];
    let cx = 0, cy = 0;
    const geh = ([px, py]) => { werte.push(zick(px - cx), zick(py - cy)); cx = px; cy = py; };
    for (const teil of teile) {
        if (!teil.length) continue;
        werte.push(1 | (1 << 3)); geh(teil[0]);
        if (teil.length > 1) { werte.push(2 | ((teil.length - 1) << 3)); teil.slice(1).forEach(geh); }
    }
    return [element.members ? 2 : 1, Buffer.concat(werte.map(varint))];
}
// null = dort liegt nichts Gespeichertes (leere Kachel). überall: beim Abspielen echter Flüge die gespeicherten Kacheln wiederholen.
function kachel(z, x, y, ueberall = false) {
    if (ueberall && !lade()[`${z}/${x}/${y}`]) { const da = Object.keys(lade()).filter(k => k.startsWith(`${z}/`)); if (da.length) [, x, y] = da[(x * 5 + y * 3) % da.length].split('/').map(Number); }
    const elemente = lade()[`${z}/${x}/${y}`];
    if (!elemente?.length) return null;
    const ebenen = new Map();
    for (const element of elemente) {
        const ziel = ebene(element.tags || {});
        if (!ziel) continue;
        const [name, merkmale] = ziel, e = ebenen.get(name) || {schluessel: [], werte: [], objekte: []};
        ebenen.set(name, e);
        const stelle = (liste, wert) => { let i = liste.indexOf(wert); if (i < 0) i = liste.push(wert) - 1; return i; };
        const alle = {...merkmale, ...(element.tags.name ? {name: element.tags.name} : {}), ...(element.tags.ref ? {ref: element.tags.ref} : {})};
        const tags = Object.entries(alle).flatMap(([k, v]) => [stelle(e.schluessel, k), stelle(e.werte, String(v))]);
        const [typ, geo] = geometrie(element, z, x, y);
        e.objekte.push(Buffer.concat([feld(2, Buffer.concat(tags.map(varint))), zahl(3, typ), feld(4, geo)]));
    }
    return Buffer.concat([...ebenen].map(([name, e]) => feld(3, Buffer.concat([feld(1, Buffer.from(name)), ...e.objekte.map(o => feld(2, o)),
        ...e.schluessel.map(k => feld(3, Buffer.from(k))), ...e.werte.map(v => feld(4, feld(1, Buffer.from(v)))), zahl(5, EXTENT), zahl(15, 2)]))));
}
module.exports = {kachel};
