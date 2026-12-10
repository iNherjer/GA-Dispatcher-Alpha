'use strict';

const { normalizePilotWeightKg, pilotSeat } = require('../mission-payload-core');

const READBACK_DELAYS_MS = [300, 600, 1200];
const TOLERANCE_LBS = 0.5;

function canPrepare(snapshot) {
  return snapshot?.onGround === true && Number.isFinite(snapshot.groundSpeedKts)
    && Math.abs(snapshot.groundSpeedKts) < 1;
}

function identifiesSamePilot(before, beforePilot, after, afterPilot) {
  return !!afterPilot && !!before.aircraft?.title && before.aircraft.title === after.aircraft?.title
    && before.payloadAdapter === after.payloadAdapter
    && before.payloadStationCount === after.payloadStationCount
    && beforePilot.character === afterPilot.character;
}

function matchesWeight(snapshot, pilot, target) {
  const close = weight => Number.isFinite(weight) && Math.abs(weight - target) <= TOLERANCE_LBS;
  return close(pilot.weightLbs) && (pilot.character === null || close(snapshot.pa24.characterWeights[pilot.character]));
}

function createPilotWeightPreparation({ readWeightKg, readSnapshot, writePilot, sleep, log = () => {} }) {
  // Share an overlapping request so the amount is never written in parallel.
  let active;
  return function prepare(maxStations, isCurrent = () => true) {
    // PA24 needs all four seat station reads to rule out a reused character.
    maxStations = Math.max(5, maxStations);
    if (active) return active;
    active = (async () => {
      const initial = await readSnapshot(maxStations);
      if (!canPrepare(initial) || !isCurrent()) return initial;
      let kg;
      try { kg = normalizePilotWeightKg(await readWeightKg()); }
      catch (_) {
        log('PILOT_WEIGHT status=profile_unavailable');
        return initial;
      }
      if (kg === null || !isCurrent()) return initial;
      const before = await readSnapshot(maxStations);
      const pilot = pilotSeat(before);
      const status = (snapshot, value) => ({ ...snapshot, pilotWeightStatus: value });
      if (!canPrepare(before) || !isCurrent() || initial.aircraft?.title !== before.aircraft?.title
          || initial.payloadAdapter !== before.payloadAdapter) return before;
      if (!pilot) return status(before, 'station_unconfirmed');
      const target = Math.round(kg * 2.20462262185 * 10) / 10;
      if (matchesWeight(before, pilot, target)) return status(before, 'applied');

      let latest = before;
      let stable = 0;
      try {
        await writePilot(pilot, target);
        for (const delay of READBACK_DELAYS_MS) {
          await sleep(delay);
          latest = await readSnapshot(maxStations);
          const actual = pilotSeat(latest);
          if (!identifiesSamePilot(before, pilot, latest, actual)) break;
          const expectedDelta = target - pilot.weightLbs;
          const fuelDelta = (latest.fuelWeightLbs ?? 0) - (before.fuelWeightLbs ?? 0);
          const totalDelta = latest.totalWeightLbs - before.totalWeightLbs - fuelDelta;
          const totalMatches = Number.isFinite(before.totalWeightLbs) && Number.isFinite(latest.totalWeightLbs)
            && Math.abs(totalDelta - expectedDelta) <= 1;
          stable = matchesWeight(latest, actual, target) && totalMatches ? stable + 1 : 0;
        }
      } catch (_) {
        // A send can fail after reaching the sim. Always plan from a fresh value.
        latest = await readSnapshot(maxStations);
        stable = 0;
      }
      if (stable >= 2) return status(latest, 'applied');
      log('PILOT_WEIGHT status=unverified');
      return status(latest, 'unverified');
    })().finally(() => { active = null; });
    return active;
  };
}

module.exports = { createPilotWeightPreparation };
