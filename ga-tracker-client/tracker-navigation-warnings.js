'use strict';
const crypto = require('node:crypto');
const core = require('../navigation-warning-core');
const { classifyTraffic, trafficDisplayLevel } = require('../map-live-presentation');
const { createTrafficWarningDetector } = require('../traffic-warning-core');

// Traffic arrives every 5 s; move each contact along its heading to "now" so a
// collision 20 s ahead is not announced up to 5 s late.
const TRAFFIC_MAX_AGE_MS = 12000;
function extrapolateTraffic(list, ageMs) {
  const sec = Math.max(0, Math.min(ageMs, TRAFFIC_MAX_AGE_MS)) / 1000;
  return list.map(ac => {
    if (!ac || ac.gnd || !Number.isFinite(ac.lat) || !Number.isFinite(ac.lon)) return ac;
    const nm = (Number(ac.gs) || 0) * sec / 3600, rad = (Number(ac.hdg) || 0) * Math.PI / 180;
    return { ...ac, lat: ac.lat + nm * Math.cos(rad) / 60,
      lon: ac.lon + nm * Math.sin(rad) / (60 * Math.cos(ac.lat * Math.PI / 180)),
      alt: (Number(ac.alt) || 0) + (Number(ac.vs) || 0) * sec / 60 };
  });
}

function createNavigationWarnings({ data, voice, getSettings, getRoute = () => null, now = Date.now, log = () => {} }) {
  const airspace = core.createAirspaceDetector(), terrain = core.createTerrainDetector(), waypoint = core.createWaypointDetector();
  const vertical = core.createVerticalAirspaceDetector(), verticalQueued = new Map();
  const traffic = createTrafficWarningDetector({ classify: classifyTraffic });
  let trafficTick = 0, trafficAlerting = [], trafficLevels = {};
  const session = crypto.randomUUID();
  const geometries = new Map();
  let sequence = 0, revision = 0, lastTick = 0, busy = false, latest = null, gs = 0, vs = 0, epoch = 0;
  let motionSample = null;
  let spaceRetryAt = 0;
  let spaces = [], spaceAt = 0, spaceBounds = null, spacePending = null, obstacleAt = 0;
  let active = true;
  let status = 'waiting', health = '', events = [], lastGoodAt = 0;
  function emit(event) {
    const at = now(), as = event.as;
    if (event.kind === 'airspaceVertical') for (const [id, queued] of verticalQueued) {
      const identity = value => value._id || value.id || `${value.type}:${value.name}:${JSON.stringify(value.lowerLimit)}:${JSON.stringify(value.upperLimit)}`;
      if (identity(queued.as) !== identity(as) || queued.direction !== event.direction) continue;
      voice.cancel(id, 'vertical-warning-superseded'); verticalQueued.delete(id);
      events = events.filter(e => e.id !== id); geometries.delete(id);
    }
    const text = event.text || `${as.name || 'Luftraum'} in ${event.minutes} min`;
    const lifetime = event.kind === 'airspaceVertical' ? 10000 : event.kind === 'traffic' ? 8000 : 60000;
    const item = { id: `warning-${session}-${++sequence}`, kind: event.kind, text: text.slice(0, 240), at, expiresAt: at + lifetime,
      ...(event.kind === 'traffic' ? { level: event.level, contactId: event.contactId, clock: event.clock } : {}),
      ...(event.kind === 'airspaceVertical' ? { direction: event.direction, distanceFt: event.distanceFt, spokenFt: event.spokenFt } : {}),
      ...(as ? { airspace: { id: as._id || as.id || '', name: String(as.name || '').slice(0, 120), type: as.type, icaoClass: as.icaoClass,
        lowerLimit: as.lowerLimit, upperLimit: as.upperLimit,
        frequencies: (as.frequencies || []).slice(0, 4).map(f => ({ name: String(f.name || '').slice(0, 50), value: String(f.value || '').slice(0, 30), primary: !!f.primary })) }, minutes: event.minutes, level: event.level } : {}) };
    if (as?.geometry) { item.hasGeometry = true; geometries.set(item.id, JSON.stringify(as.geometry)); }
    if (event.kind === 'airspaceVertical') verticalQueued.set(item.id, { as, direction: event.direction, level: event.level });
    events = [...events.filter(e => e.expiresAt > at), item].slice(-12); revision++;
    for (const key of geometries.keys()) if (!events.some(e => e.id === key)) geometries.delete(key);
    voice.enqueueWarning({ effectId: item.id, kind: item.kind, text: item.text, clips: event.clips, expiresAt: item.expiresAt });
    log(`NAV_WARNING kind=${item.kind} id=${item.id} text=${text}`);
  }
  function setStatus(value, error = '') {
    if (status !== value || health !== error) { status = value; health = error; revision++; }
  }
  function invalidateVertical(point, settings, at) {
    const terrainFt = Number.isFinite(point.agl) ? point.alt - point.agl : null;
    for (const [id, queued] of verticalQueued) {
      const gap = core.verticalAirspaceGap(queued.as, point, terrainFt);
      if (point.paused || point.onGround === true || settings.airspaceVertical === false || !gap
          || gap.direction !== queued.direction || gap.distanceFt > queued.level + 150
          || !events.some(e => e.id === id && e.expiresAt > at)) {
        voice.cancel(id, 'vertical-warning-outdated'); verticalQueued.delete(id);
        events = events.filter(e => e.id !== id); geometries.delete(id); revision++;
      }
    }
  }
  function reset(preserveVertical = false) {
    epoch++; latest = null; motionSample = null; gs = 0; vs = 0; lastTick = 0;
    spaces = []; spaceAt = 0; spaceBounds = null; spaceRetryAt = 0; obstacleAt = 0;
    airspace.reset(); terrain.reset(); waypoint.reset(); if (!preserveVertical) { vertical.reset(); traffic.reset(); trafficAlerting = []; trafficLevels = {}; }
    verticalQueued.clear();
    events.forEach(e => voice.cancel(e.id, 'navigation-reset')); events = []; geometries.clear(); revision++;
    setStatus('waiting');
  }
  function spacesCover(points, at) {
    return !!spaceBounds && at - spaceAt < 120000 && points.every(p => p.lon >= spaceBounds.west && p.lon <= spaceBounds.east
      && p.lat >= spaceBounds.south && p.lat <= spaceBounds.north);
  }
  async function evaluate(point, captured, token) {
    const settings = getSettings() || {}, moving = gs > 30, points = core.predictions(point, gs, vs), ahead = [point, ...points];
    if (!spacesCover(ahead, captured)) setStatus('partial', 'Luftraumdaten für die Flugbahn unvollständig');
    // Reuse cached geometry only while it covers the CURRENT standalone
    // prediction, including turns and changes of speed. Downloads stay async.
    if (!spacePending && captured >= spaceRetryAt && (!spacesCover(ahead, captured) || captured - spaceAt > 30000)) {
      const bounds = core.predictionBounds(ahead);
      spacePending = data.airspaces(ahead).then(value => {
        if (token === epoch) { spaces = value; spaceAt = now(); spaceBounds = bounds; spaceRetryAt = 0; }
      }).catch(() => { if (token === epoch) spaceRetryAt = now() + 10000; }).finally(() => { spacePending = null; });
    }
    // Obstacle access is prewarmed independently; it never delays terrain/audio or telemetry.
    if (captured - obstacleAt > 60000) {
      obstacleAt = captured;
      data.obstacles(ahead).catch(() => {});
    }
    const sampled = await Promise.all(points.map(async p => {
      try { return { ...p, terrainFt: await data.terrain(p) }; }
      catch (_) { return { ...p, terrainFt: null }; }
    }));
    if (token !== epoch || now() - captured > 3000 || !latest || latest.paused) return;
    // A response captured before a turn must not announce the old flight path.
    if (Math.abs((latest.hdg - point.hdg + 540) % 360 - 180) > 5) return;
    const currentTerrain = Number.isFinite(point.agl) ? point.alt - point.agl : null;
    const missingTerrain = sampled.some(p => p.terrainFt === null);
    const covered = spacesCover(ahead, captured);
    setStatus(missingTerrain || !covered ? 'partial' : 'ready',
      [missingTerrain ? 'Geländedaten unvollständig' : '', !covered ? 'Luftraumdaten für die Flugbahn unvollständig' : ''].filter(Boolean).join(' · '));
    lastGoodAt = captured;
    // Ground preparation fills the same caches, without producing flight alerts.
    if (!moving || point.onGround === true) return;
    const currentSettings = getSettings() || {};
    invalidateVertical(latest, currentSettings, now());
    if (currentSettings.airspaceVertical !== false && covered && latest.onGround !== true) {
      const latestTerrain = Number.isFinite(latest.agl) ? latest.alt - latest.agl : null;
      for (const event of vertical.evaluate({ airspaces: spaces, gps: latest, terrainFt: latestTerrain, now: now() })) emit(event);
    }
    if (active && settings.airspace !== false && covered) {
      // Match the standalone fallback to the terrain beneath the aircraft for missing prediction samples.
      const awmPoints = sampled.filter(p => p.min !== 0.25).map(p => ({ ...p, terrainFt: p.terrainFt ?? currentTerrain }));
      for (const event of airspace.evaluate({ airspaces: spaces, points: awmPoints, gps: point,
        lastTerrainFt: currentTerrain, now: captured, readFreq: settings.readFreq !== false })) emit(event);
    }
    if (active && settings.terrain !== false) for (const event of terrain.evaluate(sampled, point.gs, captured)) {
      const near = sampled.find(p => p.min === 0.25);
      log(`NAV_TERRAIN_EVIDENCE altFt=${Math.round(point.alt)} aglFt=${Math.round(point.agl)} gsKts=${point.gs.toFixed(1)} predictedVsFpm=${Math.round(vs)} terrainFt=${near?.terrainFt} predictedAltFt=${Math.round(near?.alt)} clearanceFt=${Math.round(near?.alt - near?.terrainFt)}`);
      emit(event);
    }
  }
  function observe(point) {
    if (!point || ![point.lat, point.lon, point.alt, point.gs, point.vs, point.hdg].every(Number.isFinite)) return;
    if (latest && (now() - latest.at > 15000 || core.calcNav(point.lat, point.lon, latest.lat, latest.lon).dist > 10)) reset();
    latest = { ...point, at: now() };
    invalidateVertical(latest, getSettings() || {}, latest.at);
    if (point.paused) { motionSample = null; vs = 0; setStatus('paused'); return; }
    // Match sync.js: altitude-derived VS and one EMA sample per second,
    // independent of the SimConnect delivery rate. Raw VS spikes must not
    // become an almost unfiltered terrain prediction at 30+ packets/second.
    if (!motionSample) {
      motionSample = latest; gs = point.gs; vs = 0;
    } else if (latest.at - motionSample.at > 1000) {
      const measuredVs = (point.alt - motionSample.alt) * 60000 / (latest.at - motionSample.at);
      gs = gs === 0 ? point.gs : gs * 0.7 + point.gs * 0.3;
      vs = vs === 0 ? measuredVs : vs * 0.7 + measuredVs * 0.3;
      motionSample = latest;
    }
    const settings = getSettings() || {}, route = getRoute();
    observeTraffic(point, settings);
    if (active && settings.waypoint !== false && route?.points) {
      for (const event of waypoint.evaluate(point, route.points, route.id)) emit(event);
    }
    if (busy || now() - lastTick <= (gs > 30 ? 1000 : 5000)) return;
    lastTick = now(); busy = true;
    const generation = epoch;
    evaluate(latest, lastTick, generation).catch(error => { if (generation === epoch) setStatus('partial', error.message); })
      .finally(() => { busy = false; });
  }
  function eventsOfKind(kind) { return events.filter(e => e.kind === kind && e.expiresAt > now()); }
  // Traffic is tracker-owned like vertical airspace warnings: it also runs during
  // web-authoritative missions, because only the tracker has the contacts.
  function observeTraffic(point, settings) {
    const at = now();
    if (!Array.isArray(point.traffic) || at - trafficTick < 1000) return;
    trafficTick = at;
    const age = Number.isFinite(point.trafficAt) ? at - point.trafficAt : 0;
    if (age > TRAFFIC_MAX_AGE_MS || point.paused) {
      if (trafficAlerting.length || Object.keys(trafficLevels).length) { trafficAlerting = []; trafficLevels = {}; revision++; }
      return;
    }
    const own = { lat: point.lat, lon: point.lon, alt: point.alt, hdg: point.hdg, gs: point.gs, vs: vs || point.vs, onGround: point.onGround === true };
    const current = extrapolateTraffic(point.traffic, age);
    const events = traffic.evaluate({ traffic: current, own, now: at });
    const alerting = traffic.alerting();
    if (alerting.join() !== trafficAlerting.join()) { trafficAlerting = alerting; revision++; }
    // Display level per contact, from the extrapolated positions: map, EFB and
    // profile only draw it (the tracker is the single source, like the warnings).
    const levels = {};
    for (const ac of current) {
      if (!ac || ac.id == null) continue;
      levels[String(ac.id)] = trafficDisplayLevel(ac, classifyTraffic(ac, own), alerting);
    }
    if (JSON.stringify(levels) !== JSON.stringify(trafficLevels)) { trafficLevels = levels; revision++; }
    if (settings.traffic === false) return;
    for (const event of events) {
      // "Ausweichen" replaces a traffic warning that is still waiting to be spoken.
      if (event.level === 'resolve') for (const queued of events.length ? eventsOfKind('traffic') : []) {
        if (queued.level === 'warning') voice.cancel(queued.id, 'traffic-resolve-superseded');
      }
      emit(event);
    }
  }
  return { observe, reset, trafficAlerting: () => trafficAlerting.slice(), geometry(id, offset = 0) {
    const value = geometries.get(id);
    if (!value || !events.some(e => e.id === id && e.expiresAt > now())) throw new Error('warning_geometry_unavailable');
    if (!Number.isSafeInteger(offset) || offset < 0 || offset >= value.length) throw new Error('warning_geometry_range_invalid');
    return { offset, total: value.length, data: value.slice(offset, offset + 12000) };
  }, setEnabled(enabled) {
    if (active === enabled) return;
    reset(true); active = enabled; setStatus(enabled ? 'waiting' : 'standalone');
  }, snapshot() {
    return { schema: 'ga.navigation-warnings.v1', active, session, revision, status: latest && now() - latest.at > 10000 ? 'stale' : status,
      health, lastGoodAt, events: events.filter(e => e.expiresAt > now()),
      capabilities: { verticalAirspace: true, traffic: true, trafficLevels: true }, verticalActive: (getSettings() || {}).airspaceVertical !== false,
      trafficActive: (getSettings() || {}).traffic !== false, trafficAlerting, trafficLevels,
      cache: { bytes: data.cache.snapshot().bytes, files: data.cache.snapshot().files, maxBytes: data.cache.snapshot().maxBytes } };
  } };
}
module.exports = { createNavigationWarnings, extrapolateTraffic, TRAFFIC_MAX_AGE_MS };
