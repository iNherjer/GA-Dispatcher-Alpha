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
    assert.equal(odd.rawOb, 'METAR XXXX, odd'); assert.equal(odd.wdir, 'VRB'); assert.equal(odd.vertVis, 200); assert.equal(odd.clouds, null); assert.equal(odd.cover, null);
    assert.equal(row.cover, 'OVC'); assert.equal(row.visib, '6+'); assert.equal(row.reportTime, '2026-12-01T19:50:00.000Z');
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
  assert.equal(topUpIds(Array.from({ length: 60 }, (_, i) => ({ icaoId: 'X' + i, obsTime: 0 })), { box: [0, 0, 1, 1] }, now).length, 40);
  const fresh = [{ icaoId: 'EDSB', obsTime: now - 6 * 60, rawOb: 'new' }, { icaoId: 'EDDS', obsTime: now - 36 * 60 }, { icaoId: 'EDTL', obsTime: now }];
  const box = mergeNewer(rows, fresh, { box: [0, 0, 1, 1] });
  assert.equal(box.replaced, 1); assert.equal(box.rows[0].rawOb, 'new'); assert.equal(box.rows[1].obsTime, now - 6 * 60); assert.equal(box.rows.length, 2);
  const ids = mergeNewer(rows, fresh, { ids: ['EDTL'] });
  assert.equal(ids.rows.length, 3); assert.equal(ids.replaced, 2);
});

test('pressure and visibility read like the API', () => {
  const h = 'raw_text,station_id,observation_time,latitude,longitude,visibility_statute_mi,altim_in_hg,sea_level_pressure_mb,sky_cover,cloud_base_ft_agl';
  const index = buildIndex([h, 'METAR ETHN 020732Z Q1030,ETHN,2026-12-02T07:32:00Z,49.2,9.9,0.37,30.38,,OVX,0',
    'METAR KBOS 020654Z A3028,KBOS,2026-12-02T06:54:00Z,42.36,-71.01,10+,30.28,1025.3,FEW,22000', ''].join('\n'));
  const [ethn, kbos] = find(index, q('ids=ETHN,KBOS'));
  assert.equal(ethn.altim, 1030); assert.equal(ethn.slp, null); assert.equal(ethn.visib, 0.37); assert.equal(ethn.cover, 'OVX');
  assert.equal(kbos.altim, 1025.4); assert.equal(kbos.slp, 1025.3); assert.equal(kbos.visib, '10+'); assert.equal(kbos.cover, 'FEW');
});
