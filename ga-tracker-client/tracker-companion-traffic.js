'use strict';
// Verkehr des Freiflug-Passagiers (Werkzeugkasten, Umbauplan §12/§23.4) über den Verkehrs-Spotter des Missions-Pax:
// - verkehr_ansehen (read): ein Blick auf Abruf.
// - verkehr_beobachten (direct): zehn Minuten besonders achten.
// - observe: gesichteter Verkehr als Ereignis der Eigeninitiative, höchstens alle 2 s und nur in der Luft;
//   bei Ruhe nur, wenn der Pilot um Beobachtung gebeten hat.

const {createPaxTrafficSpotter} = require('./tracker-pax-traffic-spotter-core');

const TRAFFIC_STEP_MS = 2000;
const RELATION = {higher: 'höher als wir', lower: 'tiefer als wir', level: 'etwa auf unserer Höhe', unknown: 'Höhe unklar'};

const TOOLS = [
    {name: 'verkehr_ansehen', kind: 'read', description: 'Schaut gezielt nach anderen Flugzeugen in der Nähe. Kann etwas übersehen.'},
    {name: 'verkehr_beobachten', kind: 'direct', flight: true, description: 'Der Pilot bittet dich, die nächsten zehn Minuten besonders auf Verkehr zu achten und ihn zu melden.'}
];

/** sample: createFlightSample (Verkehr nur auf Abruf über die Abfragefunktion in der Telemetrie). */
function createTraffic({sample, random, now = Date.now, log = () => {}} = {}) {
    const spotter = createPaxTrafficSpotter({random});
    let lastTrafficAt = -Infinity;

    function glance() {
        const contacts = sample.contacts();
        const result = spotter.glance({runId: 'companion', contacts: contacts?.contacts || [], own: sample.own()});
        if (result.status === 'ground') return {status: 'ihr steht am Boden, in der Luft ist von hier nichts Bestimmtes zu erkennen'};
        if (result.status === 'cloud') return {status: 'ihr seid in einer Wolke, draußen ist nichts zu sehen'};
        if (result.status !== 'looked') return {status: 'Lage unklar'};
        if (!contacts) return {status: 'keine Verkehrsdaten'};
        return {gesehen: result.seen.map(row => ({uhr: row.clock, hoehe: RELATION[row.relation] || RELATION.unknown, entfernung_nm: row.distNm})),
            hinweis: 'Was du nicht siehst, kann trotzdem da sein.'};
    }

    function run(name) {
        if (name === 'verkehr_ansehen') return {response: glance()};
        if (name === 'verkehr_beobachten') {
            if (sample.get()?.onGround) return {response: {status: 'nicht möglich, ihr steht am Boden'}, final: true};
            spotter.watch('companion', now());
            log('COMPANION_TOOL watch_traffic minutes=10');
            return {response: {status: 'du achtest jetzt zehn Minuten besonders auf Verkehr'}, final: true};
        }
        return null;
    }

    function promptLines() {
        return spotter.watching('companion', now()) ? ['Du achtest gerade besonders auf Verkehr.'] : [];
    }

    // Telemetrie je Takt (t aus observedAt); state: {available, quiet}. Liefert ein Verkehrsereignis oder null.
    function observe(input, t, state = {}) {
        if (typeof input.traffic !== 'function' || input.onGround || t - lastTrafficAt < TRAFFIC_STEP_MS) return null;
        lastTrafficAt = t;
        const contacts = sample.contacts();
        if (!contacts) return null;
        const sighting = spotter.observe({runId: 'companion', t, ready: state.available === true, own: sample.own(),
            contacts: contacts.contacts, alerting: contacts.alerting});
        if (!sighting) return null;
        // Ruhe: nur melden, wenn der Pilot ausdrücklich um Beobachtung gebeten hat.
        if (state.quiet && !sighting.watching) return null;
        return {kind: 'traffic', facts: {uhr: sighting.clock, entfernung_nm: sighting.distNm,
            hoehe: RELATION[sighting.relation] || RELATION.unknown, beobachtet: sighting.watching}};
    }

    return Object.freeze({tools: TOOLS, offers: () => true, run, promptLines, observe});
}

module.exports = {createTraffic, TRAFFIC_STEP_MS, TOOLS};
