#!/usr/bin/env node
'use strict';
// Kacheln für den Zeitrafferflug der eigenen Bemerkungen (Umbauplan §23.13) einmal laden und als Fixture ablegen.
//   node tools/companion-remark-tiles.cjs <Ordner für Rohkacheln>
// Rohkacheln bleiben im Ordner (nicht im Repo). Die Fixture enthält je Kachel nur die ausgelesenen Objekte, die für
// Bemerkungen zählen; Flusslinien auf 4 Nachkommastellen gerundet. Quelle: OpenFreeMap, © OpenStreetMap-Mitwirkende.
const fs = require('fs'), path = require('path');
const client = path.join(__dirname, '..', 'ga-tracker-client');
const {createSurroundings, tilesAround} = require(path.join(client, 'tracker-surroundings'));
const {ROUTE, track} = require(path.join(client, 'fixtures', 'companion-remark-flight'));
const dir = process.argv[2];
if (!dir) { console.error('Ordner fehlt'); process.exit(1); }
fs.mkdirSync(dir, {recursive: true});

const wanted = new Map();
for (const p of track(ROUTE, 10)) for (const t of [...tilesAround(p.lat, p.lon, 14, 4000), ...tilesAround(p.lat, p.lon, 12, 15000)]) wanted.set(`${t.z}/${t.x}/${t.y}`, t);
const file = key => path.join(dir, key.replace(/\//g, '-') + '.pbf');

(async () => {
    const info = await (await fetch('https://tiles.openfreemap.org/planet')).json();
    const queue = [...wanted.values()].filter(t => !fs.existsSync(file(`${t.z}/${t.x}/${t.y}`)));
    console.log(`Kacheln ${wanted.size}, zu laden ${queue.length}`);
    await Promise.all(Array.from({length: 8}, async () => {
        for (let t; (t = queue.pop());) {
            const response = await fetch(info.tiles[0].replace('{z}', t.z).replace('{x}', t.x).replace('{y}', t.y));
            if (!response.ok && ![204, 404].includes(response.status)) throw Error(`http ${response.status}`);
            fs.writeFileSync(file(`${t.z}/${t.x}/${t.y}`), response.ok ? Buffer.from(await response.arrayBuffer()) : Buffer.alloc(0));
        }
    }));
    // Je Kachel durch den echten Umgebungsspeicher lesen (gleiche Auswertung wie im Tracker).
    const tiles = {};
    const round = value => Math.round(value * 1e4) / 1e4;
    for (const [key, t] of wanted) {
        const n = 2 ** t.z, lon = (t.x + 0.5) / n * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (t.y + 0.5) / n))) * 180 / Math.PI;
        const cache = createSurroundings({nearRadiusM: 1, farRadiusM: 1, fetchRemote: async url => {
            if (url.endsWith('/planet')) return {ok: true, json: async () => ({tiles: ['https://tiles.openfreemap.org/planet/{z}/{x}/{y}.pbf']})};
            if (!url.includes(`/${key}.pbf`)) return {ok: false, status: 404};
            const body = fs.readFileSync(file(key));
            return body.length ? {ok: true, status: 200, arrayBuffer: async () => body.buffer.slice(body.byteOffset, body.byteOffset + body.length)} : {ok: false, status: 404};
        }});
        await cache.update({lat, lon});
        const rows = cache.readyElements({lat, lon}).elements.filter(({tags: g}) => g.historic || g.aeroway || g.amenity || g.man_made || g.waterway || g.natural)
            .map(({tags, lat: a, lon: b, members}) => ({tags, ...(members ? {members: members.map(m => ({geometry: m.geometry
                .map(p => ({lat: round(p.lat), lon: round(p.lon)})).filter((p, i, all) => !i || p.lat !== all[i - 1].lat || p.lon !== all[i - 1].lon)}))} : {lat: a, lon: b})}));
        if (rows.length) tiles[key] = rows;
    }
    const out = path.join(client, 'fixtures', 'companion-remark-tiles.json.gz');
    fs.writeFileSync(out, require('zlib').gzipSync(JSON.stringify({source: 'OpenFreeMap, © OpenStreetMap-Mitwirkende', tiles}), {level: 9}));
    console.log(`Fixture ${Object.keys(tiles).length} Kacheln, ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
})().catch(error => { console.error(error.message); process.exit(1); });
