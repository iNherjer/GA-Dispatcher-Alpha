'use strict';
// Extra weather facts for the pax prompts (User 09.12.2026: the pax should know the real sim
// conditions instead of talking about snow just because it is winter).
//
// MSFS has no snow-cover variable. What it does have, directly under the aircraft:
//   SURFACE CONDITION (0 normal, 1 wet, 2 icy, 3 snow; meaningful while SURFACE INFO VALID)
//   SURFACE TYPE      (8 snow, 9 ice, ...)
// Testers report SURFACE CONDITION often stays "normal" on snowy fields, so only a positive
// snow/ice/wet reading is passed on; "normal" never becomes "no snow".
// Only sim values: the nearest METAR is deliberately not used for the pax (User 10.12.2026: matching
// the report to the sim weather needed too many guesses; the METAR stays in the weather menu and map).

function finite(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function groundSurfaceFact(sample = {}) {
  if (sample.onGround !== true) return '';
  const extra = sample.extra || {};
  const valid = finite(extra.surfaceInfoValid);
  const condition = valid !== null && valid > 0.5 ? finite(extra.surfaceCondition) : null;
  const type = finite(extra.surfaceType);
  if (condition === 3 || type === 8) return 'Boden unter dem Flugzeug: Schnee';
  if (condition === 2 || type === 9) return 'Boden unter dem Flugzeug: vereist';
  if (condition === 1) return 'Boden unter dem Flugzeug: nass';
  return '';
}

function paxWeatherFacts(sample = {}) {
  const ground = groundSurfaceFact(sample);
  return { text: ground, ground: ground ? 1 : 0 };
}

module.exports = { paxWeatherFacts, groundSurfaceFact };
