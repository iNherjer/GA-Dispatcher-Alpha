import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, find, mergeNewer, parseQuery, rowAt, topUpIds } from './metar-core.mjs';
const head = 'raw_text,station_id,observation_time,latitude,longitude,temp_c,dewpoint_c,wind_dir_degrees,wind_speed_kt,wind_gust_kt,visibility_statute_mi,wx_string,sky_cover,cloud_base_ft_agl,sky_cover,cloud_base_ft_agl,flight_category,vert_vis_ft,elevation_m';
const csv = [head,
    'METAR EDDS 011950Z 17004KT,EDDS,2026-12-01T19:50:00.000Z,48.69,9.22,3,1,170,4,,6+,,FEW,500,OVC,900,IFR,,362',
    '"METAR XXXX, odd",XXXX,2026-12-01T19:50:00Z,-17.5,179.9,20,,VRB,2,15,,-RA,,,,,,200,0',
    'METAR NOPE 011950Z,NOPE,2026-12-01T19:50:00Z,,,1,,,,,,,,,,,,,', ''].join('\n');
const q = text => parseQuery(new URLSearchParams(text));
test('rows carry the API names; missing stays null, never 0', () => {
    const index = buildIndex(csv);
    assert.deepEqual(index.ids, ['EDDS', 'XXXX']);
    const [row] = find(index, q('bbox=48.2,8.4,49.4,10'));
    assert.equal(row.icaoId, 'EDDS'); assert.equal(row.wgst, null); assert.equal(row.elev, 362); assert.equal(row.obsTime, Date.UTC(2026, 11, 1, 19, 50) / 1000);
    assert.deepEqual(row.clouds, [{ cover: 'FEW', base: 500 }, { cover: 'OVC', base: 900 }]);
    const [odd] = find(index, q('ids=xxxx'));
    assert.equal(odd.rawOb, 'METAR XXXX, odd'); assert.equal(odd.wdir, 'VRB'); assert.equal(odd.vertVis, 200); assert.deepEqual(odd.clouds, []);
});
test('a box over the date line finds both sides', () => {
    assert.equal(find(buildIndex(csv), q('bbox=-18,-180.5,-17,-179')).length, 1);
    assert.equal(find(buildIndex(csv), q('bbox=-18,179,-17,181')).length, 1);
});
test('broken queries and files are refused', () => {
    for (const bad of ['', 'bbox=1,2,3', 'bbox=1,2,,4', 'bbox=50,8,48,10', 'bbox=-90,-180,90,180', 'ids=<x>']) assert.equal(q(bad), null, bad);
    assert.throws(() => buildIndex('<html>')); assert.throws(() => buildIndex(head.replace('latitude', 'lat') + '\n'));
});
test('variable wind comes from the report, calm stays 0, the word null is no value', () => {
    const line = (raw, wdir) => `${raw},AAAA,2026-12-01T19:50:00Z,48,9,1,1,${wdir},1,,6+,,,,,,null,,0`;
    const row = (raw, wdir) => rowAt(buildIndex([head, line(raw, wdir)].join('\n')), 0);
    assert.equal(row('METAR AAAA 011950Z VRB02KT 9999', 0).wdir, 'VRB');
    assert.equal(row('METAR AAAA 011950Z VRB03G15KT 9999', 0).wdir, 'VRB');
    assert.equal(row('METAR AAAA 011950Z 00000KT 9999', 0).wdir, 0);
    assert.equal(row('METAR AAAA 011950Z 00000KT 9999', 0).fltCat, null);
});

test('old or missing reports are fetched directly once; newer ones replace the stored', () => {
  const now = 1_800_000_000;
  const rows = [{ icaoId: 'EDSB', obsTime: now - 36 * 60 }, { icaoId: 'EDDS', obsTime: now - 6 * 60 }];
  assert.deepEqual(topUpIds(rows, { box: [0, 0, 1, 1] }, now), ['EDSB']);
  assert.deepEqual(topUpIds(rows, { ids: ['EDSB', 'EDDS', 'EDTL'] }, now), ['EDSB', 'EDTL']);
  assert.deepEqual(topUpIds(rows, { ids: ['EDTL'] }, now, id => id === 'EDTL'), ['EDSB']);
  assert.deepEqual(topUpIds(Array.from({ length: 31 }, (_, i) => ({ icaoId: 'X' + i, obsTime: 0 })), { box: [0, 0, 1, 1] }, now), []);
  const fresh = [{ icaoId: 'EDSB', obsTime: now - 6 * 60, rawOb: 'new' }, { icaoId: 'EDDS', obsTime: now - 36 * 60 }, { icaoId: 'EDTL', obsTime: now }];
  const box = mergeNewer(rows, fresh, { box: [0, 0, 1, 1] });
  assert.equal(box.replaced, 1); assert.equal(box.rows[0].rawOb, 'new'); assert.equal(box.rows[1].obsTime, now - 6 * 60); assert.equal(box.rows.length, 2);
  const ids = mergeNewer(rows, fresh, { ids: ['EDTL'] });
  assert.equal(ids.rows.length, 3); assert.equal(ids.replaced, 2);
});
