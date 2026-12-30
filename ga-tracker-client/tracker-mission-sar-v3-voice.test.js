'use strict';
// Feste Sätze der freien SAR-Suche: vollständig in beiden Sprachen, wechselnd, mit Vorrang und Verfall.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const voice = require('./tracker-mission-sar-v3-voice.js');
const context = { missionId: 'm', audioEnabled: true, speaker: { voice: 'x' }, textModels: [], ttsModels: [] };
const event = (type, extra = {}) => ({ type, priority: 2, validSec: 30, solicited: true, clock: 3, relativeDeg: 90, distanceNm: 2.4, to: 'n', sector: 'ne', nextSector: 'sw', reason: 'too_vague',
  request: 'circle', by: 'observer', landmark: 'Seestraße', target: 'ein Auto', label: 'ein Auto', reported: 'nothing', ...extra });

test('every event the core can send has clean German and English lines', () => {
  const source = require('node:fs').readFileSync(require.resolve('../mission-sar-search-v3-core.js'), 'utf8');
  const meta = source.slice(source.indexOf('const EVENT_META'), source.indexOf('});', source.indexOf('const EVENT_META')));
  const types = [...meta.matchAll(/([a-z_]+): \[/g)].map(m => m[1]);
  assert.ok(types.length >= 25);
  for (const type of types) {
    for (let index = 0; index < 8; index += 1) for (const sector of ['n', 'ne', 'center', null]) {
      const lines = voice.lineOf(event(type, { sector, nextSector: sector }), index);
      assert.equal(lines?.length, 2, type);
      for (const line of lines) assert.ok(line.length > 5 && !/undefined|null|NaN|\[object/.test(line), `${type}: ${line}`);
      assert.notEqual(lines[0], lines[1], type);
      assert.doesNotMatch(lines[1].replace(/Seestraße|ein Auto/g, ''), /[äöüß]|\b(wir|nicht|Seemeilen|Uhr)\b/, type);
    }
  }
});
test('a repeated event gets another wording; memory is kept by the caller', () => {
  let memory = {}, last = ''; const seen = new Set();
  for (let i = 0; i < 6; i += 1) {
    const made = voice.cues(context, [event('look_closer')], { memory, seed: 's', now: 1000 });
    const text = made.cues[0].fixedLine.de; assert.notEqual(text, last); last = text; seen.add(text); memory = made.memory;
  }
  assert.ok(seen.size >= 2);
});
test('one step gives one cue: strongest priority, longest validity, both languages, numbers stay out of the store', () => {
  const made = voice.cues(context, [event('guidance', { priority: 3, validSec: 15 }), event('target_confirmed', { priority: 2, validSec: 60 })], { seed: 's', now: 5000 });
  assert.equal(made.cues.length, 1);
  const cue = made.cues[0];
  assert.equal(cue.priority, 'result');
  assert.equal(cue.expiresAt, 5000 + 60000 + voice.TTS_GRACE_MS);
  assert.deepEqual(cue.sarEvents, ['guidance', 'target_confirmed']);
  assert.equal(cue.fixedLine.keep, false);
  assert.ok(cue.fixedLine.en.length > 10);
  assert.equal(cue.resolvedRecipe.prompt, '', 'no AI text');
});
