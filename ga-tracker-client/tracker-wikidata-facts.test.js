'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {buildFacts, referencedIds, formatTime} = require('./tracker-wikidata-facts');

const day = text => ({time: `+${text}T00:00:00Z`, precision: 11});
const claim = (type, value, extra = {}) => ({rank: 'normal', mainsnak: {datavalue: {type, value}}, ...extra});

test('dates in German form at their precision; the age is computed, also at death', () => {
    assert.equal(formatTime(day('1984-11-07')), '7.11.1984');
    assert.equal(formatTime({time: '+1015-00-00T00:00:00Z', precision: 9}), '1015');
    assert.equal(formatTime({time: '-0044-03-15T00:00:00Z', precision: 11}), '15.3.44 v. Chr.');
    const now = Date.UTC(2026, 11, 17);
    assert.equal(buildFacts({claims: {P569: [claim('time', day('1984-11-07'))]}}, {}, now)['Alter heute'], '42 Jahre');
    assert.equal(buildFacts({claims: {P569: [claim('time', day('1984-12-24'))]}}, {}, now)['Alter heute'], '41 Jahre', 'birthday still ahead');
    const dead = buildFacts({claims: {P569: [claim('time', day('1879-03-14'))], P570: [claim('time', day('1955-04-18'))]}}, {}, now);
    assert.equal(dead['Alter beim Tod'], '76 Jahre');
    assert.equal(dead['Alter heute'], undefined);
    assert.equal(buildFacts({claims: {P569: [claim('time', {time: '+1500-00-00T00:00:00Z', precision: 9})]}}, {}, now)['Alter heute'], undefined, 'only a year: no age');
});

test('deprecated and ended statements drop out; references keep their id; unknown labels are left out', () => {
    const entity = {claims: {
        P6: [claim('wikibase-entityid', {id: 'Q1'}, {qualifiers: {P582: [{}]}}), claim('wikibase-entityid', {id: 'Q2'})],
        P17: [claim('wikibase-entityid', {id: 'Q183'}, {rank: 'deprecated'}), claim('wikibase-entityid', {id: 'Q3'})],
        P2043: [claim('quantity', {amount: '+1232.7', unit: 'http://www.wikidata.org/entity/Q828224'})]}};
    assert.deepEqual(referencedIds(entity), ['Q3', 'Q2'], 'in property order (Staat before Bürgermeister)');
    assert.deepEqual(buildFacts(entity, {Q2: 'Martin Horn'}), {'Bürgermeister oder Regierungschef': 'Martin Horn (Q2)', 'Länge': '1.232,7 km'});
});
