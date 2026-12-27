'use strict';
// Vergaservereisung für die Erinnerung des Fluglehrers (docs/Training Fluglehrer Plan.md §7c).
// Hier wird nur die Wetterlage und das Flugzeug beurteilt; ob und wann der Lehrer etwas sagt, entscheidet
// tracker-mission-training-speech.js. Der Simulator liefert Temperatur, Wolke und Niederschlag, aber weder Feuchte noch
// Taupunkt; die kommen aus der nächsten METAR und zählen nur, wenn sie zum Wetter im Simulator passt.
// Ob der Simulator die Flugzeugwerte bei jedem Flugzeug richtig meldet, ist nicht belegt: Fehlt der Wert, fragt der Lehrer.

const CARB_ICING_VARS = Object.freeze([
  { key: 'carbHeatAvailable', name: 'CARB HEAT AVAILABLE', units: 'Bool' },
  { key: 'engineType', name: 'ENGINE TYPE', units: 'Enum' },
  { key: 'antiIceOn', name: 'GENERAL ENG ANTI ICE POSITION:1', units: 'Bool' }
]);
const PISTON = 0;
const TEMP_C = [-5, 25], MAX_SPREAD_C = 8;
const METAR_MAX_AGE_MS = 90 * 60 * 1000, METAR_MAX_NM = 30, METAR_TEMP_DIFF_C = 6, LAPSE_C_PER_1000FT = 2;
const finite = value => typeof value === 'number' && Number.isFinite(value);

/** 'heat' = hat Vergaservorwärmung, 'ask' = Kolbenmotor, Vorwärmung unbekannt, null = keine Erinnerung nötig. */
function equipment(extra = {}) {
  if (finite(extra.engineType) && Math.round(extra.engineType) !== PISTON) return null;
  if (finite(extra.antiIceOn) && extra.antiIceOn > 0.5) return null;
  if (finite(extra.carbHeatAvailable)) return extra.carbHeatAvailable > 0.5 ? 'heat' : null;
  return finite(extra.engineType) ? 'ask' : null;
}

/** Abstand Temperatur/Taupunkt der METAR; null, wenn sie alt oder weit weg ist oder nicht zum Simulatorwetter passt. */
function metarSpread(metar, { tempC, aglFt, now }) {
  if (!metar || !finite(metar.tempC) || !finite(metar.dewpC) || !finite(metar.at) || !finite(aglFt)) return null;
  if (now - metar.at > METAR_MAX_AGE_MS || !finite(metar.distNm) || metar.distNm > METAR_MAX_NM) return null;
  const expected = metar.tempC - LAPSE_C_PER_1000FT * Math.max(0, aglFt) / 1000;
  return Math.abs(expected - tempC) <= METAR_TEMP_DIFF_C ? Math.max(0, metar.tempC - metar.dewpC) : null;
}

/** Grund für Vereisungsgefahr: 'precipitation', 'cloud', 'humid' oder ''. */
function weather({ tempC, aglFt, inCloud, precipActive, metar, now }) {
  if (!finite(tempC) || tempC < TEMP_C[0] || tempC > TEMP_C[1]) return '';
  if (precipActive === true) return 'precipitation';
  if (inCloud === true) return 'cloud';
  const spread = metarSpread(metar, { tempC, aglFt, now });
  return spread !== null && spread <= MAX_SPREAD_C ? 'humid' : '';
}

/** Ergebnis für das Flugmuster der Mission: {heat:'heat'|'ask', cause} oder null. */
function assess(input = {}) {
  const heat = equipment(input.extra);
  const cause = heat ? weather(input) : '';
  return cause ? { heat, cause } : null;
}

/** Schreibt die Lage ins Log, sobald sie sich ändert (höchstens alle 10 s). */
function createCarbIcing({ log = () => {}, minLogMs = 10000 } = {}) {
  let last = '', lastAt = -Infinity;
  return { observe(input) {
    const result = assess(input), show = value => (finite(value) ? Math.round(value * 10) / 10 : '?'), extra = input.extra || {};
    const key = `heat=${equipment(extra) || 'none'} cause=${result?.cause || 'none'} carbHeat=${show(extra.carbHeatAvailable)} engineType=${show(extra.engineType)} antiIce=${show(extra.antiIceOn)}`;
    if (key !== last && input.now - lastAt >= minLogMs) {
      last = key; lastAt = input.now;
      const spread = finite(input.tempC) ? metarSpread(input.metar, input) : null;
      try { log(`CARB_ICING ${key} temp=${show(input.tempC)} spread=${show(spread)}`); } catch (_) {}
    }
    return result;
  } };
}

module.exports = { CARB_ICING_VARS, assess, createCarbIcing };
