'use strict';
// Bordanzeigen des Freiflug-Passagiers (Werkzeugkasten, Umbauplan §12/§23.4): Tank und Wetter am Flugzeug.
// Beide lesen nur die Telemetrie; der Verbrauch kommt aus dem Mengenabfall (eine Probe je 5 s).

const {createFuelRate} = require('../mission-pax-task-engine.js');
const {finite, clean, decimal, readResult} = require('./tracker-companion-tool-base');

const TOOLS = [
    {name: 'tank_ansehen', kind: 'read', description: 'Schaut auf die Tankanzeige: Menge an Bord, je Tank und wie lange es reicht.'},
    {name: 'wetter_ansehen', kind: 'read', description: 'Liest das Wetter am Flugzeug ab: Wind, Temperatur, Sicht, Niederschlag.'}
];

/** sample: tracker-companion-tool-base createFlightSample. */
function createInstruments({sample} = {}) {
    let fuelRate = createFuelRate(), lastFuelAt = -Infinity;

    function fuelText() {
        const last = sample.get();
        if (!last) return '';
        const lbs = finite(last.fuelWeightLbs);
        if (lbs == null || lbs <= 0) return '';
        const perGal = finite(last.fuelWeightPerGallonLbs) || finite(last.fuelDensityLbsPerGal) || 6;
        const gal = finite(last.fuelTotalGallons) ?? lbs / perGal;
        const pct = (value, cap) => (value != null && cap > 0 ? `, etwa ${Math.round(value / cap * 100)} % voll` : '');
        const left = finite(last.fuelLeftGal), right = finite(last.fuelRightGal);
        const sides = left != null && right != null
            ? ` Linker Tank ${Math.round(left)} Gallonen${pct(left, finite(last.fuelLeftCapacityGal))}, rechter Tank ${Math.round(right)} Gallonen${pct(right, finite(last.fuelRightCapacityGal))}.` : '';
        const endurance = last.onGround ? null : fuelRate.enduranceMin(lbs);
        const rest = endurance != null ? ` Beim jetzigen Verbrauch reicht das noch etwa ${Math.round(endurance)} Minuten.`
            : ' Wie lange das reicht, lässt sich erst nach einigen Minuten im Flug am Verbrauch ablesen.';
        return `Tankanzeige: ${Math.round(gal)} Gallonen (${Math.round(gal * 3.785)} Liter)${pct(gal, finite(last.fuelCapacityGal))} an Bord.${sides}${rest}`;
    }

    function weatherText() {
        const last = sample.get();
        if (!last) return '';
        const parts = [];
        const wind = finite(last.windKts), dir = finite(last.windDeg), gust = finite(last.windGustKts);
        if (wind != null) parts.push(wind < 2 ? 'Wind: fast still'
            : `Wind: aus ${dir != null ? `${Math.round(dir / 10) * 10} Grad` : 'unbekannter Richtung'} mit ${Math.round(wind)} Knoten${gust != null && gust > wind + 3 ? `, Böen bis ${Math.round(gust)}` : ''}`);
        const temp = finite(last.tempC);
        if (temp != null) parts.push(`Temperatur draußen: ${Math.round(temp)} °C`);
        const vis = finite(last.visKm);
        if (vis != null) parts.push(`Sicht: ${vis >= 10 ? 'über 10 km' : `etwa ${decimal(Math.round(vis * 10) / 10)} km`}`);
        if (typeof last.precipLabel === 'string' && last.precipLabel) parts.push(`Niederschlag: ${last.precipLabel}`);
        if (last.inCloud === true) parts.push('Ihr seid gerade in einer Wolke');
        if (typeof last.weatherFacts === 'string' && last.weatherFacts) parts.push(clean(last.weatherFacts, 200));
        return parts.length ? `Wetter jetzt am Flugzeug (Simulator):\n${parts.map(line => `- ${line}`).join('\n')}` : '';
    }

    function run(name) {
        if (name === 'tank_ansehen') return readResult(fuelText(), 'keine Tankanzeige verfügbar');
        if (name === 'wetter_ansehen') return readResult(weatherText(), 'keine Wetterwerte verfügbar');
        return null;
    }

    // Verbrauch: eine Probe je 5 s genügt (Fenster 5 bis 10 min), am Boden setzt sie zurück.
    function observe(input, t) {
        const lbs = finite(input.fuelWeightLbs);
        if (lbs != null && (input.onGround || t - lastFuelAt >= 5000)) { lastFuelAt = t; fuelRate.add(t / 1000, lbs, !input.onGround); }
    }

    function reset() { fuelRate = createFuelRate(); }

    return Object.freeze({tools: TOOLS, offers: () => true, run, observe, reset});
}

module.exports = {createInstruments, TOOLS};
