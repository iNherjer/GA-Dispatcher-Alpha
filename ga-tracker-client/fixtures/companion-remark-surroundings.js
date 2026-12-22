'use strict';
// Umgebungsspeicher aus gespeicherten Kacheln (companion-remark-tiles.json.gz), ohne Netz: gleiche Ringe wie im Tracker.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const {tilesAround, areasFrom} = require('../tracker-surroundings');
const {tiles} = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'companion-remark-tiles.json.gz'))));

const scenery = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'companion-landscape-tiles.json.gz')))).tiles;
const areas = Object.fromEntries(Object.entries(scenery).map(([key, tile]) => [key, {grid: Buffer.from(tile.grid, 'base64'), borders: tile.borders}]));

function createStoredSurroundings(seen = {}) {
    const loaded = new Set();
    seen.updates ||= 0;
    const wanted = p => [...tilesAround(p.lat, p.lon, 14, 4000), ...tilesAround(p.lat, p.lon, 12, 15000)].map(t => `${t.z}/${t.x}/${t.y}`);
    return {
        update: async p => { seen.updates++; for (const key of wanted(p)) loaded.add(key); return true; },
        readyElements: p => {
            const keys = wanted(p);
            return {elements: keys.filter(key => loaded.has(key)).flatMap(key => tiles[key] || []), partial: keys.some(key => !loaded.has(key))};
        },
        loadAreas: async p => { seen.areas = (seen.areas || 0) + 1; for (const t of tilesAround(p.lat, p.lon, 12, 5000)) loaded.add(`${t.z}/${t.x}/${t.y}`); return true; },
        areasAround: p => areasFrom(t => { const key = `${t.z}/${t.x}/${t.y}`; return loaded.has(key) && !seen.missing?.(p) ? areas[key] : undefined; }, p, 3000),
        lookup: async () => ({status: 'ok', features: []})
    };
}
module.exports = {createStoredSurroundings};
