'use strict';
// Crew presence from the tracker: while the tracker runs the pilot counts as online
// for the crew, and (if shared) the current flight goes to the crew board, also
// when the pilot flies with tracker and EFB only.
//
// Traffic: one status beat every 5 minutes, plus one on a flight event (start,
// phase change, landing, end) at most once a minute. Crew and sharing switches
// come from the cloud profile (field:groupName, field:crewShare), read every
// 10 minutes. Rules shared with web app and worker: crew-presence-core.js.
//
// Crew fleet (Where I Left It, worker crew-fleet.mjs): with the aircraft identity from the
// sim, the tracker reports "claim" when a live flight with this aircraft starts (also on the
// ground), "takeoff", "parked" (standing still 60 s after landing) and "left" when the pilot
// leaves the aircraft (another aircraft, 60 s in the main menu / world map, sim closed,
// tracker stopped). The worker matches the aircraft against the crew fleet and marks it
// busy / flying / landed, and free again only after "left": until then he could fly on. Off when the pilot switched the crew fleet off on the crew board (crewShare.fleet).
const core = require('../crew-presence-core.js');
const cloudSync = require('../cloud-sync-client');
const { requestJson } = require('./tracker-navcom-preferences');
const zlib = require('node:zlib');

const DEFAULT_PRESENCE_URL = 'https://ga-proxy.einherjer.workers.dev/api/crew-presence-v1/';
const DEFAULT_PROFILE_URL = 'https://ga-proxy.einherjer.workers.dev/api/sync-v2/';
const DEFAULT_FLEET_URL = 'https://ga-proxy.einherjer.workers.dev/api/crew-fleet-v1/';
const MAX_FLEET_QUEUE = 6;
const FLEET_MENU_LEAVE_MS = 60 * 1000;
const TICK_MS = 15000;
const PROFILE_REFRESH_MS = 10 * 60 * 1000;
const BACKOFF_MS = 10 * 60 * 1000;
const FREE_FLIGHT_END_STILL_MS = 60 * 1000;
const STALE_SAMPLE_MS = 2 * 60 * 1000;
const MAX_MISSION_BYTES = 1000 * 1024;      // compressed request body (worker accepts 1 MiB, like the crew pinboard)
const MAX_MISSION_RAW_BYTES = 8 * 1024 * 1024;
const MENU_HOLD_MS = 10 * 1000;               // menu/sim switch must hold this long before it triggers a beat
const PHASE_HOLD_MS = 30 * 1000;              // a new phase must hold this long (VS jitter in manual flight)
// Flugzeugwechsel (Log 10.12.2026): Beim Laden meldet die Sim kurz eine Platzhalter-Lage in der Luft. So lange
// startet kein Flug; ein Start kurz vor dem Wechsel gilt als Fehlstart.
const AIRCRAFT_SWITCH_HOLD_MS = 30 * 1000;
const AIRCRAFT_SWITCH_FALSE_TAKEOFF_MS = 2 * 60 * 1000;
const FREE_ROUTE_MAX_OFF_NM = 15;             // a saved Direct To route farther away than this is not this flight's route

const normalizeGroupName = value => String(value || '').trim().toUpperCase().slice(0, 80);

function createCrewPresence(options = {}) {
  const pilotId = String(options.pilotId || '').trim();
  const pin = String(options.pin || '').trim();
  const request = typeof options.request === 'function' ? options.request : requestJson;
  const presenceUrl = String(options.presenceUrl || DEFAULT_PRESENCE_URL);
  const fleetUrl = String(options.fleetUrl || DEFAULT_FLEET_URL);
  const profileUrl = String(options.profileUrl || DEFAULT_PROFILE_URL);
  const log = typeof options.log === 'function' ? options.log : () => {};
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const getRoute = typeof options.getRoute === 'function' ? options.getRoute : () => null;
  const schedule = options.setInterval || setInterval;
  const cancel = options.clearInterval || clearInterval;
  const available = Boolean(pilotId && pin);
  const profileClient = available && typeof options.readProfile !== 'function'
    ? cloudSync.create({ pilotId, pin, request, baseUrl: profileUrl })
    : null;

  let groupName = '';
  let share = core.normalizeShare(null);
  let profileReadAt = -Infinity;
  let profileReading = null;
  let blockedUntil = 0;
  let sample = null;
  let sampleAt = 0;
  let inMenu = false;      // camera shows the main menu, world map or a loading screen
  let menuChangedAt = 0;
  let menuReported = null; // menu state of the last beat
  let current = null;      // flight being reported { kind, id, takeoffAt, landedAt, endedAt, leg, progress, ... }
  let airborne = { takeoffAt: 0, landedAt: 0, stillSince: 0 };
  let lastBeat = null;
  let offlineSent = false;
  let sending = null;
  let timer = null;
  let stopped = false;
  let aircraftSwitchedAt = 0;
  let aircraft = null;        // { title, tail } of the aircraft in the sim
  let fleetShow = true;       // crew board: crew fleet not hidden
  let lastGroundPos = null;   // parking spot before the takeoff, to find the fleet aircraft
  let fleetAirborne = false;
  let fleetStillSince = 0;
  const fleetQueue = [];
  let fleetSending = null;
  let fleetClaim = null;      // { flightId, tookOff } of the live flight that claimed the aircraft
  let fleetHeld = null;       // { title, tail } of the aircraft this pilot uses (claimed or flown)

  async function readProfile() {
    if (typeof options.readProfile === 'function') return options.readProfile();
    const result = await profileClient.read(['field:groupName', 'field:crewShare']);
    if (result.migrated) return result.profile || {};
    const response = await request(profileUrl.replace(/\/sync-v2\/?$/, '/sync/') + encodeURIComponent(pilotId), { headers: { 'X-Pilot-PIN': pin } });
    if (!response.ok) throw new Error(`profile_status_${response.status}`);
    return response.json();
  }

  function refreshProfile(force = false) {
    if (profileReading || (!force && now() - profileReadAt < PROFILE_REFRESH_MS)) return profileReading;
    profileReading = readProfile().then(profile => {
      const nextGroup = normalizeGroupName(profile?.groupName);
      if (nextGroup !== groupName) {
        log(`CREW_PRESENCE_GROUP group=${nextGroup || '-'}`);
        groupName = nextGroup;
        lastBeat = null;
        offlineSent = false;
      }
      const nextShare = core.normalizeShare(profile?.crewShare);
      if (nextShare.at >= share.at) share = nextShare;
      fleetShow = share.fleet !== false;
      profileReadAt = now();
    }).catch(error => {
      profileReadAt = now() - PROFILE_REFRESH_MS + 60000; // retry in a minute
      log(`CREW_PRESENCE_ERROR code=profile_unavailable error=${error?.message || error}`);
    }).finally(() => { profileReading = null; });
    return profileReading;
  }

  // Called with every telemetry sample; only updates local state. In the menu the sim
  // reports a placeholder position (often in the air), which must not start a flight.
  function observe(flight) {
    if (!flight || typeof flight !== 'object') return;
    const t = now();
    const menu = !!flight.inMenu;
    if (menu !== inMenu) { inMenu = menu; menuChangedAt = t; }
    if (menu) return;
    if (aircraftSwitchedAt && t - aircraftSwitchedAt < AIRCRAFT_SWITCH_HOLD_MS) return;
    sample = { lat: Number(flight.lat), lon: Number(flight.lon), altFt: Number(flight.altFt), hdg: Number(flight.hdg), onGround: !!flight.onGround, gsKts: Number(flight.gsKts ?? flight.gs) || 0, vsFpm: Number(flight.vsFpm) || 0 };
    sampleAt = t;
    // Slew moves the aircraft without flying it: no takeoff, landing or fleet event.
    if (flight.slewing === true) return;
    observeFleet(t);
    if (!sample.onGround) {
      // A touch-and-go keeps the flight; a new flight starts only after the last one ended.
      airborne = { takeoffAt: airborne.takeoffAt || t, landedAt: 0, stillSince: 0 };
      return;
    }
    if (airborne.takeoffAt && !airborne.landedAt) airborne.landedAt = t;
    if (airborne.landedAt) airborne.stillSince = sample.gsKts < 3 ? (airborne.stillSince || t) : 0;
  }

  const resetAirborne = () => { airborne = { takeoffAt: 0, landedAt: 0, stillSince: 0 }; };

  // One "takeoff" and one "parked" per flight, independent of missions and sharing switches.
  function observeFleet(t) {
    if (!aircraft?.title) return;
    const queue = event => queueFleet(event, event === 'takeoff' && lastGroundPos ? lastGroundPos : null);
    if (!sample.onGround) {
      if (!fleetAirborne) { fleetAirborne = true; if (fleetClaim) fleetClaim.tookOff = true; queue('takeoff'); }
      fleetStillSince = 0;
      return;
    }
    if (!fleetAirborne) { lastGroundPos = { lat: sample.lat, lon: sample.lon }; return; }
    fleetStillSince = sample.gsKts < 3 ? (fleetStillSince || t) : 0;
    if (fleetStillSince && t - fleetStillSince >= FREE_FLIGHT_END_STILL_MS) {
      queue('parked');
      fleetAirborne = false;
      fleetStillSince = 0;
      lastGroundPos = { lat: sample.lat, lon: sample.lon };
    }
  }

  function queueFleet(event, where = null, identity = aircraft) {
    if (!identity?.title) return;
    const pos = where || (sample ? { lat: sample.lat, lon: sample.lon } : {});
    fleetQueue.push({ event, title: identity.title, tail: identity.tail || '', ...pos });
    if (fleetQueue.length > MAX_FLEET_QUEUE) fleetQueue.shift();
    if (event === 'claim' || event === 'takeoff') fleetHeld = { title: identity.title, tail: identity.tail || '' };
  }

  // The pilot is no longer in the aircraft he used: the crew may take it.
  function leaveFleetAircraft(reason) {
    if (!fleetHeld) return;
    log(`CREW_FLEET_LEFT reason=${reason} title="${fleetHeld.title}" tail="${fleetHeld.tail}"`);
    queueFleet('left', null, fleetHeld);
    fleetHeld = null;
    fleetClaim = null;
    fleetAirborne = false;
    fleetStillSince = 0;
  }

  // The live flight on the crew board claims the aircraft. It stays claimed after the flight
  // ended (aborted or landed) until the pilot leaves the aircraft.
  function updateFleetClaim(flight, t) {
    if (inMenu && fleetHeld && t - menuChangedAt >= FLEET_MENU_LEAVE_MS) leaveFleetAircraft('menu');
    const live = flight && !flight.endedAt && !inMenu && aircraft?.title ? flight.id : '';
    if (live && fleetClaim?.flightId !== live) {
      fleetClaim = { flightId: live, tookOff: fleetAirborne };
      queueFleet('claim', sample?.onGround && lastGroundPos ? lastGroundPos : null);
    }
  }

  function sendFleetEvents() {
    if (fleetSending || !fleetQueue.length || !groupName || !fleetShow) return fleetSending;
    fleetSending = (async () => {
      while (fleetQueue.length) {
        const event = fleetQueue[0];
        let response;
        try {
          response = await request(fleetUrl + encodeURIComponent(groupName) + '/event', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Pilot-ID': pilotId, 'X-Pilot-PIN': pin },
            body: JSON.stringify(event)
          });
        } catch (error) {
          log(`CREW_FLEET_ERROR code=cloud_unavailable error=${error?.message || error}`);
          return; // stays queued, next tick tries again
        }
        fleetQueue.shift();
        let data = null;
        try { data = await response.json(); } catch (_) {}
        if (!response.ok) log(`CREW_FLEET_ERROR code=status status=${response.status} event=${event.event}`);
        else if (data?.matched) log(`CREW_FLEET_EVENT event=${event.event} key="${data.key}" ${data.refused ? `refused holder="${data.holder?.nick || ''}" state=${data.holder?.state || ''}` : `state=${data.lock?.state || 'free'}`}`);
      }
    })().finally(() => { fleetSending = null; });
    return fleetSending;
  }

  const aircraftLabel = () => (aircraft?.title ? (aircraft.tail ? `${aircraft.tail} · ${aircraft.title}` : aircraft.title) : '');
  const withAircraft = flight => (aircraftLabel() ? { ...flight, aircraft: aircraftLabel() } : flight);

  // Start or update the flight that belongs to the current mission run or free flight.
  function routeFlight(route, t, missionId) {
    const live = sample && t - sampleAt <= STALE_SAMPLE_MS ? sample : null;
    if (missionId) {
      if (!current || current.id !== missionId) {
        current = { kind: 'mission', id: missionId, startedAt: Number(route.startedAt) || t, leg: 0, progress: null, takeoffAt: 0, landedAt: 0, endedAt: 0 };
        if (live?.onGround) resetAirborne();
      }
      if (airborne.takeoffAt && !current.takeoffAt) current.takeoffAt = airborne.takeoffAt;
    } else {
      // Free flight: from takeoff until standing still after the landing.
      if (!airborne.takeoffAt) return null;
      const id = `free-${airborne.takeoffAt}`;
      if (!current || current.id !== id) {
        current = { kind: 'free', id, startedAt: airborne.takeoffAt, leg: 0, progress: null, takeoffAt: airborne.takeoffAt, landedAt: 0, endedAt: 0 };
      }
    }
    // Free flights only use the saved navigation route while the aircraft is near it; the
    // tracker keeps the last Direct To route across sessions.
    let usable = route;
    if (!missionId && live && Array.isArray(route?.waypoints) && route.waypoints.length >= 2) {
      const check = core.routeProgress(route.waypoints, live, current.leg);
      if (!check || check.offNm > FREE_ROUTE_MAX_OFF_NM) usable = { title: '' };
    }
    Object.assign(current, {
      title: usable?.title || '', dep: usable?.dep || '', depName: usable?.depName || '',
      dest: usable?.dest || '', destName: usable?.destName || '',
      route: Array.isArray(usable?.waypoints) ? usable.waypoints : [],
      missionState: missionId ? route?.missionState || null : null
    });
    current.landedAt = current.takeoffAt ? airborne.landedAt : 0;
    if (live) {
      const progress = core.routeProgress(usable?.waypoints, live, current.leg);
      if (progress) {
        current.leg = Math.max(current.leg, progress.leg);
        current.progress = Math.max(current.progress ?? 0, progress.progress);
      }
      const candidate = core.flightPhase(live, !!current.takeoffAt);
      if (!current.phase || candidate === current.phase || candidate === 'landed') {
        current.phase = candidate;
        current.phaseCandidate = null;
      } else if (current.phaseCandidate?.phase !== candidate) {
        current.phaseCandidate = { phase: candidate, since: t };
      } else if (t - current.phaseCandidate.since >= PHASE_HOLD_MS) {
        current.phase = candidate;
        current.phaseCandidate = null;
      }
      current.pos = { lat: live.lat, lon: live.lon, altFt: live.altFt, hdg: live.hdg, gsKts: live.gsKts, at: sampleAt };
    }
    if (!missionId && current.landedAt && airborne.stillSince && t - airborne.stillSince >= FREE_FLIGHT_END_STILL_MS) {
      current.endedAt = t;
      resetAirborne();
    }
    return current;
  }

  function buildFlight(t) {
    let route = null;
    try { route = getRoute(); } catch (error) { log(`CREW_PRESENCE_ERROR code=route error=${error?.message || error}`); }
    const missionId = route?.kind === 'mission' ? String(route.id || '') : '';
    if (current?.kind === 'mission' && !current.endedAt && current.id !== missionId) {
      // Run finished or aborted: a flown run shows as landed, an unflown one disappears.
      if (current.takeoffAt) Object.assign(current, { endedAt: t, progress: 1 });
      else current = null;
      if (sample?.onGround) resetAirborne();
    }
    if (current?.endedAt) {
      const replaced = !!missionId || airborne.takeoffAt > 0;
      if (!replaced && t - current.endedAt <= core.LANDED_VISIBLE_MS) return core.cleanFlight(withAircraft({ ...current, phase: 'landed' }));
      current = null;
    }
    const flight = routeFlight(route, t, missionId);
    return flight ? core.cleanFlight(withAircraft({ ...flight, phase: flight.endedAt ? 'landed' : flight.phase })) : null;
  }

  async function post(body) {
    const response = await request(presenceUrl + encodeURIComponent(groupName), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Pilot-ID': pilotId, 'X-Pilot-PIN': pin },
      body: JSON.stringify(body)
    });
    if (response.status === 401 || response.status === 403) {
      blockedUntil = now() + BACKOFF_MS;
      profileReadAt = -Infinity; // crew may have changed
      log(`CREW_PRESENCE_ERROR code=${response.status === 403 ? 'not_member' : 'unauthorized'} group=${groupName}`);
      return false;
    }
    if (!response.ok) {
      log(`CREW_PRESENCE_ERROR code=status status=${response.status}`);
      return false;
    }
    return true;
  }

  // Once per mission flight: the planned mission, so crew members can fly it themselves.
  let missionUploaded = '';
  async function uploadMission(flight) {
    if (flight?.kind !== 'mission' || flight.endedAt || missionUploaded === flight.id || !current?.missionState) return;
    const json = JSON.stringify(core.sharedMissionState(current.missionState));
    const data = json.length <= MAX_MISSION_RAW_BYTES ? zlib.gzipSync(json).toString('base64') : '';
    const body = JSON.stringify({ flightId: flight.id, encoding: 'gzip-base64', data });
    if (!data || body.length > MAX_MISSION_BYTES) {
      missionUploaded = flight.id;
      log(`CREW_PRESENCE_MISSION_SKIPPED id=${flight.id} raw=${json.length} bytes=${body.length}`);
      return;
    }
    const response = await request(presenceUrl + encodeURIComponent(groupName) + '/mission', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Pilot-ID': pilotId, 'X-Pilot-PIN': pin },
      body
    });
    if (response.ok) {
      missionUploaded = flight.id;
      log(`CREW_PRESENCE_MISSION id=${flight.id} raw=${json.length} bytes=${body.length}`);
    }
  }

  async function tick() {
    if (!available || stopped || sending) return;
    const t = now();
    if (t < blockedUntil) return;
    await refreshProfile(false);
    if (!groupName) return;
    const flight = buildFlight(t);
    updateFleetClaim(flight, t);
    void sendFleetEvents();
    sending = (async () => {
      try {
        if (!share.online && !share.flight) {
          if (!offlineSent && await post({ offline: true })) offlineSent = true;
          lastBeat = null;
          return;
        }
        offlineSent = false;
        if (share.flight) await uploadMission(flight);
        // Switching between menu and sim (camera) reports at once, once the switch has held.
        const menuSwitch = menuReported !== null && menuReported !== inMenu && t - menuChangedAt >= MENU_HOLD_MS;
        if (!menuSwitch && !core.shouldBeat(lastBeat, flight, t)) return;
        if (await post({ source: 'tracker', share, flight })) {
          menuReported = inMenu;
          if (core.flightEvent(lastBeat?.flight || null, flight)) {
            log(`CREW_PRESENCE_FLIGHT id=${flight?.id || '-'} phase=${flight?.phase || '-'} progress=${flight?.progress ?? '-'} ended=${flight?.endedAt ? 1 : 0}`);
          }
          lastBeat = { at: t, flight };
        }
      } catch (error) {
        log(`CREW_PRESENCE_ERROR code=cloud_unavailable error=${error?.message || error}`);
      }
    })().finally(() => { sending = null; });
    return sending;
  }

  return {
    available,
    observe,
    tick,
    // For the crew live room (tracker-crew-live.js).
    groupName: () => groupName,
    shareFlight: () => share.flight !== false,
    aircraftTail: () => aircraft?.tail || '',
    setAircraft(identity) {
      const next = identity?.title ? { title: String(identity.title).slice(0, 200), tail: String(identity.tail || '').slice(0, 40) } : null;
      // Another aircraft or none (sim closed): the used one is left.
      if (fleetHeld && (next?.title !== fleetHeld.title || (next?.tail || '') !== fleetHeld.tail)) leaveFleetAircraft(next ? 'other-aircraft' : 'sim-closed');
      // Nur ein Wechsel von einem Flugzeug zu einem anderen; das erste Flugzeug nach dem Start zaehlt nicht.
      const switched = !!aircraft?.title && !!next?.title && (next.title !== aircraft.title || (next.tail || '') !== (aircraft.tail || ''));
      aircraft = next;
      if (switched) {
        const t = now();
        aircraftSwitchedAt = t;
        if (airborne.takeoffAt && t - airborne.takeoffAt < AIRCRAFT_SWITCH_FALSE_TAKEOFF_MS) resetAirborne();
        if (current && !current.endedAt && current.takeoffAt && t - current.takeoffAt < AIRCRAFT_SWITCH_FALSE_TAKEOFF_MS) {
          current.takeoffAt = 0; current.landedAt = 0; current.phase = null; current.phaseCandidate = null;
        }
      }
      // Another aircraft was loaded: a running fleet flight of the old one does not continue.
      fleetAirborne = false;
      fleetStillSince = 0;
      lastGroundPos = null;
      fleetClaim = null;
    },
    // App told us about a crew change (join/leave) before the profile sync ran.
    setGroup(name) {
      const next = normalizeGroupName(name);
      if (next === groupName) return;
      groupName = next;
      lastBeat = null;
      offlineSent = false;
      blockedUntil = 0;
      profileReadAt = now();
    },
    start() {
      if (!available || timer || stopped) return;
      timer = schedule(() => { void tick(); }, TICK_MS);
      timer?.unref?.();
      setTimeout(() => { void tick(); }, 5000).unref?.();
    },
    // Best effort on shutdown: the crew sees the pilot offline at once.
    async stop() {
      stopped = true;
      if (timer) cancel(timer);
      timer = null;
      // Tracker ends: the aircraft is left; send at once (best effort, bounded by the caller).
      leaveFleetAircraft('tracker-stopped');
      if (fleetQueue.length && groupName && fleetShow) {
        try { await sendFleetEvents(); } catch (_) {}
      }
      if (!available || !groupName || !lastBeat) return;
      try { await post({ offline: true }); } catch (_) {}
    },
    publicState: () => ({ groupName, share: { ...share }, lastBeatAt: lastBeat?.at || 0, flight: lastBeat?.flight || null, aircraft, fleetShow, fleetQueue: fleetQueue.length })
  };
}

module.exports = { createCrewPresence };
