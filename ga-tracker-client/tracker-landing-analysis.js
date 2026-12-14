'use strict';

// Local tangent plane, coordinates in degrees. Positive lateral distance is
// right of the aircraft's direction of travel, including reciprocal approaches.
const rad = Math.PI / 180;
const valid = p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon)
  && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && !!(p.lat || p.lon);
function delta(a, b) {
  const east = ((b.lon - a.lon + 540) % 360 - 180) * 111195 * Math.cos(a.lat * rad);
  const north = (b.lat - a.lat) * 111195;
  return { east, north, meters: Math.hypot(east, north) };
}

function measureRunway(point, track, rows, info = {}) {
  info.reason = 'invalid';
  if (!valid(point) || !Number.isFinite(track) || !Array.isArray(rows)) return null;
  let match = null;
  for (const r of rows) {
    if (!valid(r) || ![r.heading, r.width, r.length].every(Number.isFinite)
      || r.heading < 0 || r.heading > 360 || r.width <= 0 || r.length <= 0) return null;
    const { east, north } = delta(r, point);
    const angle = r.heading * rad;
    const along = east * Math.sin(angle) + north * Math.cos(angle);
    const cross = east * Math.cos(angle) - north * Math.sin(angle);
    if (Math.abs(along) > r.length / 2 || Math.abs(cross) > r.width / 2) continue;
    const alignment = Math.cos((track - r.heading) * rad);
    if (match || Math.abs(alignment) < Math.cos(30 * rad)) {
      info.reason = match ? 'overlap' : 'direction';
      return null;
    }
    const direction = Math.sign(alignment);
    match = { icao: r.icao, offsetM: Math.round(direction * cross * 10) / 10,
      fromStartM: Math.round(r.length / 2 + direction * along),
      lengthM: Math.round(r.length), widthM: Math.round(r.width) };
  }
  info.reason = match ? 'matched' : 'outside';
  return match;
}

function createLandingAnalysis(log) {
  // Local field diagnostics only. No raw samples, identifiers or airport names.
  function report(at, event, fields) {
    if (!log) return;
    try { log('LANDING_SAMPLE ' + JSON.stringify({ at, event, ...fields })); }
    catch { /* Diagnostics cannot affect capture. */ }
  }
  function stopWaiting(reason) {
    if (pending) report(last.at, 'missing', { field: pending.point ? 'rate' : 'position', reason });
    pending = null;
  }
  let prev, history, first, last, count, pending, dirty;
  function reset() {
    stopWaiting('reset');
    prev = first = last = null;
    history = [];
    count = 0;
    dirty = false;
  }
  reset();
  function restore(saved) {
    reset();
    // Only completed facts survive a restart, never an edge or pending lookup.
    if (saved?.version !== 1 || !Number.isSafeInteger(saved.count) || saved.count < 1
      || !Number.isFinite(saved.last?.at) || (saved.count > 1 && !(Number.isFinite(saved.first?.at)
        && saved.first.at < saved.last.at))) return;
    count = saved.count;
    last = saved.last;
    first = count === 1 ? last : saved.first;
  }
  function observe(s, lookup, isMissionActive) {
    const t = s.observedAt;
    if (!valid(s) || !Number.isFinite(t) || typeof s.onGround !== 'boolean'
      || (s.onGround && (pending || prev?.onGround === false) && isMissionActive?.())
      || s.simPaused || s.inMenuOrMap || s.slewActive
      || (prev && (t <= prev.observedAt || t - prev.observedAt > 1200
        || delta(prev, s).meters > 10 + (t - prev.observedAt) * 0.2))) {
      stopWaiting('interrupted');
      prev = null;
      history = [];
      return;
    }
    history = history.filter(p => t - p.observedAt <= 1200);
    if (!s.onGround) {
      stopWaiting('airborne');
      history.push(s);
    } else if (prev && !prev.onGround) {
      const motion = delta(history[0], s);
      const track = motion.meters >= 5 ? Math.atan2(motion.east, motion.north) / rad : null;
      // If the prior contact is still waiting for its SimVars, a late update
      // could belong to either contact. Keep the count but omit attribution.
      const ambiguous = last && !last.source && t - last.at <= 1500;
      const ambiguousRate = last && last.normalFpm == null && t - last.at <= 750;
      last = { at: t };
      dirty = true;
      if (!first) first = last;
      count++;
      report(t, 'contact', { index: count, gapMs: t - prev.observedAt, motionM: Math.round(motion.meters) });
      if (ambiguous) report(t, 'missing', { field: 'position', reason: 'overlap' });
      pending = ambiguous ? null : { before: prev, ground: s, track, ambiguousRate };
      history = [];
    }
    if (pending && t - last.at > 750) stopWaiting(pending.unavailable || 'timeout');
    if (pending) {
      const { before, ground, track } = pending;
      const point = { lat: s.touchdownLat, lon: s.touchdownLon };
      const contact = last;
      if (!pending.point && valid(point) && Number.isFinite(before.touchdownLat) && Number.isFinite(before.touchdownLon)
        && (point.lat !== before.touchdownLat || point.lon !== before.touchdownLon)
        && delta(point, ground).meters <= 50 && delta(point, before).meters <= 80) {
        pending.point = point;
        report(contact.at, 'position', { delayMs: t - contact.at, distanceM: Math.round(delta(point, ground).meters) });
        contact.source = 'sim-touchdown';
        dirty = true;
        if (track !== null && typeof lookup === 'function') {
          lookup(point, (rows, error) => {
            if (error) return report(contact.at, 'runway', { reason: error });
            const info = {};
            const runway = measureRunway(point, track, rows, info);
            if (runway && (contact === first || contact === last)) { contact.runway = runway; dirty = true; }
            report(contact.at, 'runway', { reason: info.reason, offsetM: runway?.offsetM,
              fromStartM: runway?.fromStartM, widthM: runway?.widthM, lengthM: runway?.lengthM });
          });
        } else report(contact.at, 'runway', { reason: track === null ? 'short-track' : 'unavailable' });
      }
      if (!pending.point) {
        pending.unavailable = !valid(point) || !Number.isFinite(before.touchdownLat) || !Number.isFinite(before.touchdownLon)
          ? 'unavailable' : point.lat === before.touchdownLat && point.lon === before.touchdownLon ? 'unchanged' : 'distance';
      } else {
        pending.unavailable = !Number.isFinite(s.touchdownFps) || !Number.isFinite(before.touchdownFps)
          ? 'unavailable' : s.touchdownFps === before.touchdownFps ? 'unchanged' : 'range';
        // SimVars can update in different frames. Only accept a later rate
        // while the same position is still latched on the ground.
        if (pending.ambiguousRate || pending.point.lat !== point.lat || pending.point.lon !== point.lon) {
          stopWaiting(pending.ambiguousRate ? 'overlap' : 'position-changed');
        } else if (Number.isFinite(before.touchdownFps) && Number.isFinite(s.touchdownFps)
          && Math.abs(s.touchdownFps * 60) >= 1 && s.touchdownFps !== before.touchdownFps && Math.abs(s.touchdownFps) < 100) {
          contact.normalFpm = Math.round(s.touchdownFps * 60);
          report(contact.at, 'rate', { delayMs: t - contact.at, normalFpm: contact.normalFpm });
          dirty = true;
          pending = null;
        }
      }
    }
    prev = s;
  }
  // Snapshot before finalizing. Late facility responses must never mutate a saved flight.
  function summary() {
    return count ? { version: 1, count, ...(count > 1 ? { first: { ...first } } : {}), last: { ...last } } : null;
  }
  return { reset, restore, observe, summary, changed: () => dirty, saved: () => { dirty = false; } };
}

module.exports = { createLandingAnalysis, measureRunway, delta, valid };
