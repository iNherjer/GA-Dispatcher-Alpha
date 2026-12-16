'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { PNG } = require('pngjs');
const { createTerrainAvoidTiles, colorFor, encodePng } = require('./tracker-terrain-avoid-tiles');

// Terrarium-Kachel: linke Hälfte 0 m, rechte Hälfte 1000 m (3281 ft).
function terrarium() {
  const png = new PNG({ width: 256, height: 256 });
  for (let i = 0; i < 256 * 256; i++) {
    const meters = (i % 256) < 128 ? 0 : 1000;
    const v = meters + 32768;
    png.data[i * 4] = Math.floor(v / 256); png.data[i * 4 + 1] = v % 256; png.data[i * 4 + 2] = 0; png.data[i * 4 + 3] = 255;
  }
  return PNG.sync.write(png);
}
const pixel = (png, x, y) => Array.from(PNG.sync.read(png).data.subarray((y * 256 + x) * 4, (y * 256 + x) * 4 + 4));

test('color contract matches the web layer (red below, amber in the warn band, dark when safe)', () => {
  assert.deepEqual(colorFor(-10, 500, 1000), [255, 52, 52, 208]);
  assert.deepEqual(colorFor(250, 500, 1000), [255, 118, 26, 194]);
  assert.deepEqual(colorFor(1000, 500, 1000), [0, 0, 0, 182]);
  assert.deepEqual(colorFor(750, 500, 1000), [128, 92, 0, 182]);
});

test('renders a valid PNG from the source tile; cached per altitude; overzoom reuses the z13 source', async () => {
  const sources = [];
  const tiles = createTerrainAvoidTiles({ sourceTile: async (z, x, y) => { sources.push([z, x, y]); return terrarium(); } });
  const png = await tiles.render(13, 4000, 2800, 3500, 500, 1000);
  assert.deepEqual(pixel(png, 10, 10), [0, 0, 0, 182], '3500 ft over 0 ft: safe');
  assert.deepEqual(pixel(png, 200, 10), colorFor(3500 - 3281, 500, 1000), '219 ft over the ridge: warn band');
  assert.strictEqual(await tiles.render(13, 4000, 2800, 3500, 500, 1000), png, 'cached');
  const low = await tiles.render(13, 4000, 2800, 3000, 500, 1000);
  assert.deepEqual(pixel(low, 200, 10), [255, 52, 52, 208], 'below the ridge: red');
  // z15 Kachel (0,0 innerhalb von 4000/2800) zeigt das linke Viertel der Quelle: nur 0 m.
  const zoomed = await tiles.render(15, 16000, 11200, 3000, 500, 1000);
  assert.deepEqual(pixel(zoomed, 255, 10), [0, 0, 0, 182]);
  assert.deepEqual(sources, [[13, 4000, 2800]], 'one decode for all');
  await assert.rejects(tiles.render(13, 1, 1, 100, 500, 400), /invalid_terrain_avoid_tile/);
});

test('encoder output decodes with pngjs', async () => {
  const rgba = Buffer.alloc(4 * 4 * 4, 7);
  const png = await encodePng(rgba, 4, 4);
  const back = PNG.sync.read(png);
  assert.equal(back.width, 4);
  assert.deepEqual(Array.from(back.data.subarray(0, 4)), [7, 7, 7, 7]);
});
