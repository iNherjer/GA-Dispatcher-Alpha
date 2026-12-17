'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const lookups = require('./tracker-pax-lookups');

const raw = { schema: 'ga.radio-list.v1', routeKey: 'k', generatedAt: 1000,
  dep: { icao: 'edtf', name: 'Freiburg', freqs: [{ label: 'TWR', value: '118.255' }, { label: 'ATIS', value: '' }] },
  dest: { icao: 'EDTD', name: 'Donaueschingen', freqs: [{ label: 'INFO', value: '122.255' }] },
  enroute: [{ title: 'Langen Information', meta: 'FIS', freqs: [{ label: 'FIS', value: '123.325' }] }, { title: 'ohne', freqs: [] }],
  airports: [{ icao: 'EDSN', name: 'Neuhausen', routeDistNm: 2.34, freqs: [{ label: 'INFO', value: '123.65' }] }, { icao: 'EDTS', name: 'Schwenningen', freqs: [] }],
  navaids: [{ type: 'VOR', ident: 'TRA', name: 'Trasadingen', freq: '114.3', routeDistNm: 8.1 }, { type: 'NDB', ident: '', name: '', freq: '400' }],
  injected: '<script>' };

test('radio list from the EFB is cleaned and read like the radio menu', () => {
  const list = lookups.normalizeRadioList(raw, 5000);
  assert.equal(list.dep.icao, 'EDTF');
  assert.equal(list.dep.freqs.length, 1, 'empty frequencies drop');
  assert.equal(list.enroute.length, 1);
  assert.equal(list.navaids.length, 1, 'navaid without name and ident drops');
  assert.equal(list.injected, undefined);
  assert.equal(lookups.frequencyCount(list), 5);
  assert.equal(lookups.normalizeRadioList({ ...raw, schema: 'x' }), null);
  const text = lookups.radioListText(list);
  assert.match(text, /Start: EDTF Freiburg: TWR 118,255/);
  assert.match(text, /Enroute \/ FIS: Langen Information \(FIS\): FIS 123,325/);
  assert.match(text, /EDSN Neuhausen \(2,3 NM neben der Route\): INFO 123,65/);
  assert.match(text, /Ohne Frequenz auf der Liste: EDTS/);
  assert.match(text, /VOR TRA Trasadingen \(8,1 NM neben der Route\): 114,3/);
  assert.match(text, /Ziel: EDTD Donaueschingen: INFO 122,255/);
  assert.equal(lookups.radioListUsable(list, 5000 + lookups.RADIO_LIST_MAX_AGE_MS - 1), true);
  assert.equal(lookups.radioListUsable(list, 5000 + lookups.RADIO_LIST_MAX_AGE_MS + 1), false, 'old lists are not offered');
});

test('mission status reads the EFB mission menu without percentages', () => {
  const text = lookups.missionStatusText({ view: { status: 'Mission aktiv', currentTask: 'Arbeitsbereich anfliegen',
    progress: [{ label: 'Kettenpunkte', percent: 66, detail: '2/3 dokumentiert' }],
    requirements: [{ label: 'POI-Kette', detail: 'Nächster Punkt: Mast Süd · Radius 0.12 NM' }], feedback: [] } });
  assert.match(text, /Status: Mission aktiv/);
  assert.match(text, /Fortschritt: Kettenpunkte: 2\/3 dokumentiert/);
  assert.doesNotMatch(text, /66/);
  assert.equal(lookups.missionStatusText(null), '');
});

test('pax tasks: standby frequency from the radio list (destination, station words, label), only COM, else null', () => {
  const { normalizeRadioList, pickStandbyFrequency } = require('./tracker-pax-lookups');
  const list = normalizeRadioList({ schema: 'ga.radio-list.v1', generatedAt: Date.now(),
    dep: { icao: 'EDTF', name: 'Freiburg', freqs: [{ label: 'ATIS', value: '127.180' }, { label: 'TWR', value: '118.255' }] },
    dest: { icao: 'EDTD', name: 'Donaueschingen', freqs: [{ label: 'INFO', value: '124.230' }] },
    enroute: [{ title: 'Langen Information', meta: 'FIS', freqs: [{ label: 'FIS', value: '128.950' }] }], airports: [],
    navaids: [{ type: 'VOR', ident: 'TGO', name: 'Tango', freq: '112.500' }], waypoints: [] }, Date.now());
  assert.deepEqual(pickStandbyFrequency(list, 'Ziel'), { station: 'EDTD Donaueschingen INFO', value: '124.230' });
  assert.deepEqual(pickStandbyFrequency(list, 'Freiburg Turm'), { station: 'EDTF Freiburg TWR', value: '118.255' });
  // Kategorie wie in der Liste angezeigt (international, auch Rohnamen): Radio statt Segelflug.
  const offenburg = { nearby: { stations: [], airports: [{ icao: 'EDTO', name: 'Offenburg', distNm: 6,
    freqs: [{ label: 'Segelflug', value: '123.505' }, { label: 'Radio', value: '129.780' }] }] } };
  assert.deepEqual(pickStandbyFrequency(offenburg, 'Offenburg Radio'), { station: 'EDTO Offenburg Radio', value: '129.780' });
  assert.deepEqual(pickStandbyFrequency(offenburg, 'Offenburg Segelflug'), { station: 'EDTO Offenburg Segelflug', value: '123.505' });
  assert.deepEqual(pickStandbyFrequency(offenburg, 'die Radio Frequenz'), { station: 'EDTO Offenburg Radio', value: '129.780' });
  const abroad = { nearby: { stations: [], airports: [{ icao: 'EGKB', name: 'Biggin Hill', distNm: 4,
    freqs: [{ label: 'BIGGIN HILL APPROACH', value: '129.405' }, { label: 'Turm', value: '134.805' }] }] } };
  assert.deepEqual(pickStandbyFrequency(abroad, 'Biggin Hill Approach'), { station: 'BIGGIN HILL APPROACH', value: '129.405' });
  assert.deepEqual(pickStandbyFrequency(list, 'Langen Information'), { station: 'Langen Information FIS', value: '128.950' });
  assert.equal(pickStandbyFrequency(list, 'Tango'), null, 'navaids are no COM frequency');
  assert.equal(pickStandbyFrequency(list, 'Stuttgart'), null);
});
