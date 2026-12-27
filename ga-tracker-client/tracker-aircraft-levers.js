'use strict';
// Klappen, Fahrwerk und Autopilot für die Erinnerungen des Fluglehrers (docs/Training Fluglehrer Plan.md §7c, Paket T9).
// Hier wird nur beurteilt, was der Simulator meldet; ob und wann der Lehrer etwas sagt, steht in
// tracker-mission-training-remarks.js. Manche Flugzeuge melden ihre Hebel nicht richtig. Ein Hebel gilt deshalb erst als
// belegt, wenn er sich seit dem Verbinden bewegt hat. Fehlt ein Wert oder ist er unplausibel, ist das Ergebnis null.
// Namen und Einheiten: MSFS-Doku, Aircraft Control / Brake & Landing Gear / Autopilot Variables (27.12.2026).
const LEVER_VARS = Object.freeze([
  { key: 'flapsAvailable', name: 'FLAPS AVAILABLE', units: 'Bool' },
  { key: 'flapsHandle', name: 'FLAPS HANDLE PERCENT', units: 'Percent Over 100' },
  { key: 'gearRetractable', name: 'IS GEAR RETRACTABLE', units: 'Bool' },
  { key: 'gearFloats', name: 'IS GEAR FLOATS', units: 'Bool' },
  { key: 'gearHandle', name: 'GEAR HANDLE POSITION', units: 'Percent Over 100' },
  { key: 'autopilot', name: 'AUTOPILOT MASTER', units: 'Bool' }
]);
const WATER = 2, UP = 0.02, DOWN = 0.9; // SURFACE TYPE; Hebelweg 0..1
const finite = value => typeof value === 'number' && Number.isFinite(value);
const bool = value => (finite(value) ? value > 0.5 : null);
const lever = value => (finite(value) && value >= 0 && value <= 1 ? value : null);

function createAircraftLevers({ log = () => {}, minLogMs = 2000 } = {}) {
  let kind = '', flapsFirst = null, flapsMoved = false, brakeFirst = null, brakeMoved = false, gearWasDown = false, water = false, lastKey = '', lastAt = -Infinity;
  return { observe({ extra = {}, onGround, surfaceType, parkingBrake = null, now }) {
    const flapsAvailable = bool(extra.flapsAvailable), retractable = bool(extra.gearRetractable), floats = bool(extra.gearFloats);
    const flaps = lever(extra.flapsHandle), gear = lever(extra.gearHandle);
    // Anderes Flugzeug: alles neu belegen. Ein kurz fehlender Wert ist kein Wechsel.
    if ([flapsAvailable, retractable, floats].every(value => value !== null)) {
      const next = `${flapsAvailable}:${retractable}:${floats}`;
      if (kind && kind !== next) { flapsFirst = null; flapsMoved = false; brakeFirst = null; brakeMoved = false; gearWasDown = false; }
      kind = next;
    }
    if (flaps !== null) { flapsFirst ??= flaps; if (Math.abs(flaps - flapsFirst) > UP) flapsMoved = true; }
    if (typeof parkingBrake === 'boolean') { brakeFirst ??= parkingBrake; if (parkingBrake !== brakeFirst) brakeMoved = true; }
    if (gear !== null && gear >= DOWN) gearWasDown = true;
    if (onGround === true && finite(surfaceType)) water = Math.round(surfaceType) === WATER;
    // Auf Wasser wäre „Fahrwerk raus“ falsch: Schwimmer, Start vom Wasser oder gerade Wasser unter dem Flugzeug schweigen.
    const overWater = water || !finite(surfaceType) || Math.round(surfaceType) === WATER;
    const gearKnown = retractable === true && floats === false && gear !== null && gearWasDown && !overWater;
    const show = value => (finite(value) ? Math.round(value * 10) / 10 : '?');
    const key = `flapsAvailable=${show(extra.flapsAvailable)} flaps=${show(extra.flapsHandle)} retractable=${show(extra.gearRetractable)} floats=${show(extra.gearFloats)} gear=${show(extra.gearHandle)} autopilot=${show(extra.autopilot)}`;
    if (key !== lastKey && now - lastAt >= minLogMs) {
      lastKey = key; lastAt = now;
      try { log(`AIRCRAFT_LEVERS ${key} surface=${show(surfaceType)}`); } catch (_) {}
    }
    return {
      flaps: flapsAvailable === true && flaps !== null ? flaps <= UP ? 'up' : 'set' : null, flapsProven: flapsMoved, brakeProven: brakeMoved,
      gearUp: gearKnown ? gear <= UP : null, autopilot: bool(extra.autopilot)
    };
  } };
}
module.exports = { LEVER_VARS, createAircraftLevers };
