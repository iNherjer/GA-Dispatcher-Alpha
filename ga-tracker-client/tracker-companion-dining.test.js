'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {pickDining} = require('./tracker-companion-dining');

const poi = (cls, name, lat, lon, subclass = '') => ({layer: 'poi', type: 'point', props: {class: cls, subclass, name, name_de: name}, parts: [[{lat, lon}]]});

test('pickDining keeps eating places by tile class within the radius, nearest first, without duplicates', () => {
    const center = {lat: 48.2792, lon: 8.4283};
    const list = pickDining([
        poi('restaurant', 'Fliegerklause Ristorante-Pizzeria', 48.2795, 8.4290),
        poi('beer', 'Ratstube', 48.2673, 8.3983, 'pub'),
        poi('cafe', 'Cafe am Platz', 48.2800, 8.4283),
        poi('cafe', 'Cafe am Platz', 48.2800, 8.4283),
        poi('shop', 'Bäcker ohne Klasse', 48.2792, 8.4284),
        poi('restaurant', '', 48.2792, 8.4284),
        poi('restaurant', 'Weit weg', 48.40, 8.43)
    ], center);
    assert.deepEqual(list.map(row => [row.name, row.art]), [['Fliegerklause Ristorante-Pizzeria', 'Restaurant'], ['Cafe am Platz', 'Café']]);
    assert.equal(list[0].entfernung_m % 50, 0);
});
