'use strict';
// Umgebungsspeicher aus gespeicherten Kacheln (companion-remark-tiles.json.gz), ohne Netz: gleiche Ringe wie im Tracker.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const {tilesAround} = require('../tracker-surroundings');
const {tiles} = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'companion-remark-tiles.json.gz'))));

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
        lookup: async () => ({status: 'ok', features: []})
    };
}
module.exports = {createStoredSurroundings};
