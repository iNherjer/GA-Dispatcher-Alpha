'use strict';
// Terrain-Avoid-Kacheln fertig eingefärbt aus dem Tracker (User 16.12.2026, Lösung B).
// Coherent GT (Ingame-EFB) kann kein Canvas-Readback (getImageData), siehe docs/Technische Befunde.md
// 16.12.2026 und docs/EFB-Development-Plan.md „Terrain-Avoid-Analyse“. Der Tracker dekodiert die
// Terrarium-Höhenkacheln (pngjs, wie Profil und Geländewarnung), färbt sie nach demselben Farbvertrag wie
// map-terrain-avoid.js und liefert ein fertiges PNG. Das EFB zeigt nur noch Bilder.
// Hauptloop: Quellkachel einmal dekodiert (Cache), Einfärben ~2 ms je Kachel, Komprimieren im zlib-Thread-Pool.
const { PNG } = require('pngjs');

const SOURCE_MAX_Z = 13;
const MAX_Z = 18;
const SOURCE_CACHE_MAX = 64;     // dekodierte Höhen (je 128 KB)
const RENDER_CACHE_MAX = 160;    // fertige PNGs (meist wenige KB)

// Farbvertrag wie getTerrainAvoidRgbaBytes in map-terrain-avoid.js.
function lerpByte(a, b, t) {
  const clamped = Math.max(0, Math.min(1, t));
  return Math.round(a + ((b - a) * clamped));
}
function colorFor(clearanceFt, warnFt, safeFt) {
  if (!Number.isFinite(clearanceFt)) return [0, 0, 0, 0];
  if (clearanceFt <= 0) return [255, 52, 52, 208];
  if (clearanceFt <= warnFt) {
    const t = clearanceFt / Math.max(1, warnFt);
    return [255, lerpByte(52, 184, t), lerpByte(52, 0, t), 194];
  }
  if (clearanceFt >= safeFt) return [0, 0, 0, 182];
  const t = (clearanceFt - warnFt) / Math.max(1, safeFt - warnFt);
  return [lerpByte(255, 0, t), lerpByte(184, 0, t), 0, lerpByte(186, 178, t)];
}

// Wie terrainAvoidResolveSourceTile: über Zoom 13 wird die Quellkachel vergrößert.
function resolveSource(z, x, y) {
  const srcZ = Math.min(SOURCE_MAX_Z, z);
  const scale = 1 << Math.max(0, z - srcZ);
  return { srcZ, srcX: Math.floor(x / scale), srcY: Math.floor(y / scale), scale, subX: x % scale, subY: y % scale };
}

// PNG über pngjs; der zlib-Stream komprimiert im Thread-Pool, nicht im Hauptloop.
function encodePng(rgba, width, height) {
  const png = new PNG({ width, height, deflateLevel: 1, filterType: 0 });
  rgba.copy(png.data);
  return new Promise((resolve, reject) => {
    const parts = [];
    png.pack().on('data', part => parts.push(part)).on('end', () => resolve(Buffer.concat(parts))).on('error', reject);
  });
}

function createTerrainAvoidTiles({ sourceTile, log = () => {} } = {}) {
  if (typeof sourceTile !== 'function') throw new TypeError('sourceTile required');
  const sources = new Map();   // srcKey -> Promise<Int16Array ft> | Int16Array
  const rendered = new Map();  // key -> Promise<Buffer> | Buffer
  const remember = (cache, key, value, max) => {
    cache.delete(key);
    cache.set(key, value);
    while (cache.size > max) cache.delete(cache.keys().next().value);
  };

  function heights(z, x, y) {
    const key = `${z}/${x}/${y}`;
    if (sources.has(key)) { const hit = sources.get(key); remember(sources, key, hit, SOURCE_CACHE_MAX); return Promise.resolve(hit); }
    const promise = Promise.resolve(sourceTile(z, x, y)).then(body => {
      const png = PNG.sync.read(Buffer.from(body));
      if (png.width !== 256 || png.height !== 256) throw new Error('terrain_tile_size');
      const ft = new Int16Array(256 * 256);
      for (let i = 0, p = 0; i < ft.length; i++, p += 4) {
        const meters = (png.data[p] * 256 + png.data[p + 1] + png.data[p + 2] / 256) - 32768;
        ft[i] = Math.max(0, Math.min(32767, Math.round(meters * 3.28084)));
      }
      remember(sources, key, ft, SOURCE_CACHE_MAX);
      return ft;
    });
    remember(sources, key, promise, SOURCE_CACHE_MAX);
    promise.catch(() => { if (sources.get(key) === promise) sources.delete(key); });
    return promise;
  }

  async function paint(z, x, y, altFt, warnFt, safeFt) {
    const spec = resolveSource(z, x, y);
    const ft = await heights(spec.srcZ, spec.srcX, spec.srcY);
    const rgba = Buffer.alloc(256 * 256 * 4);
    // Höhe -> Farbe einmal je vorkommender Höhe statt je Pixel.
    const palette = new Map();
    for (let py = 0; py < 256; py++) {
      const srcPy = spec.scale === 1 ? py : Math.min(255, Math.floor(((spec.subY * 256) + py) / spec.scale));
      for (let px = 0; px < 256; px++) {
        const srcPx = spec.scale === 1 ? px : Math.min(255, Math.floor(((spec.subX * 256) + px) / spec.scale));
        const terrain = ft[srcPy * 256 + srcPx];
        let color = palette.get(terrain);
        if (!color) { color = colorFor(altFt - terrain, warnFt, safeFt); palette.set(terrain, color); }
        const out = (py * 256 + px) * 4;
        rgba[out] = color[0]; rgba[out + 1] = color[1]; rgba[out + 2] = color[2]; rgba[out + 3] = color[3];
      }
    }
    return encodePng(rgba, 256, 256);
  }

  // altFt/warnFt/safeFt ganzzahlig, vom Aufrufer geprüft.
  function render(z, x, y, altFt, warnFt, safeFt) {
    if (![z, x, y, altFt, warnFt, safeFt].every(Number.isInteger) || z < 0 || z > MAX_Z || x < 0 || y < 0
      || x >= 2 ** z || y >= 2 ** z || warnFt < 0 || safeFt < warnFt || altFt < -2000 || altFt > 60000) {
      return Promise.reject(new Error('invalid_terrain_avoid_tile'));
    }
    const key = `${z}/${x}/${y}/${altFt}/${warnFt}/${safeFt}`;
    if (rendered.has(key)) return Promise.resolve(rendered.get(key));
    const started = Date.now();
    const promise = paint(z, x, y, altFt, warnFt, safeFt).then(png => {
      remember(rendered, key, png, RENDER_CACHE_MAX);
      const ms = Date.now() - started;
      if (ms > 250) log(`TERRAIN_AVOID_TILE slow ms=${ms} z=${z}`);
      return png;
    });
    remember(rendered, key, promise, RENDER_CACHE_MAX);
    promise.catch(() => { if (rendered.get(key) === promise) rendered.delete(key); });
    return promise;
  }

  return Object.freeze({ render });
}

module.exports = { createTerrainAvoidTiles, colorFor, resolveSource, encodePng };
