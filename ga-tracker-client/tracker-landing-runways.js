'use strict';

const { delta, valid } = require('./tracker-landing-analysis.js');
const DEFINITION = 47200;
const fields = ['OPEN AIRPORT', 'N_RUNWAYS', 'OPEN RUNWAY', 'LATITUDE', 'LONGITUDE',
  'HEADING', 'LENGTH', 'WIDTH', 'CLOSE RUNWAY', 'CLOSE AIRPORT'];

// Per connection. Only query after a fresh contact. A partial response cannot
// establish uniqueness at a crossing or near two adjacent airfields.
function createRunwayLookup(handle) {
  let seq = DEFINITION, defined = false;
  const jobs = new Map();
  const listeners = [];
  let disposed = false;
  function end(job, reason) {
    clearTimeout(job.timer);
    for (const id of job.ids) jobs.delete(id);
    for (const done of job.done) done(reason ? undefined : job.rows, reason);
  }
  function listen(event, key, processPacket) {
    const listener = packet => {
      const job = jobs.get(packet[key]);
      if (!job) return;
      try { processPacket(job, packet); }
      catch (_) { end(job, 'invalid-packet'); }
    };
    listeners.push([event, listener]);
    handle.on(event, listener);
  }
  listen('airportList', 'requestID', (job, p) => {
    if (p.requestID !== job.ids[0] || p.outOf < 1 || p.entryNumber < 0 || p.entryNumber >= p.outOf
      || (job.total && job.total !== p.outOf) || p.arraySize !== p.airports.length) return end(job, 'list');
    if (job.pages.has(p.entryNumber)) return;
    job.total = p.outOf;
    job.pages.add(p.entryNumber);
    for (const a of p.airports) {
      const center = { lat: a.latitude, lon: a.longitude };
      if (!valid(center) || delta(center, job.point).meters > 5000) continue;
      if (!a.icao || job.near.length >= 8) return end(job, 'airport');
      job.near.push(a);
    }
    if (job.pages.size !== job.total) return;
    jobs.delete(p.requestID);
    if (!job.near.length) return end(job, 'none-nearby');
    for (const airport of job.near) {
      const id = ++seq;
      job.ids.push(id);
      jobs.set(id, job);
      job.open.set(id, { icao: airport.icao, indices: new Set() });
      handle.requestFacilityData(DEFINITION, id, airport.icao, airport.region);
    }
  });
  listen('facilityData', 'userRequestId', (job, p) => {
    const airport = job.open.get(p.userRequestId);
    if (p.type === 0 && airport.count === undefined) {
      airport.count = p.data.readInt32();
      return;
    }
    if (p.type !== 1 || p.listSize !== airport.count || p.itemIndex < 0
      || p.itemIndex >= airport.count || airport.indices.has(p.itemIndex)) return end(job, 'runway-list');
    airport.indices.add(p.itemIndex);
    job.rows.push({ icao: airport.icao, lat: p.data.readFloat64(), lon: p.data.readFloat64(),
      heading: p.data.readFloat32(), length: p.data.readFloat32(), width: p.data.readFloat32() });
  });
  listen('facilityDataEnd', 'userRequestId', (job, p) => {
    const airport = job.open.get(p.userRequestId);
    if (airport.indices.size !== airport.count) return end(job, 'incomplete');
    jobs.delete(p.userRequestId);
    job.open.delete(p.userRequestId);
    if (!job.open.size) end(job);
  });
  const lookup = (point, done) => {
    if (disposed) return;
    // Flugbuch und Landungskommentar fragen denselben Kontakt im selben Paket: eine Abfrage genügt beiden.
    for (const job of jobs.values()) if (job.point.lat === point.lat && job.point.lon === point.lon) return void job.done.push(done);
    if (jobs.size >= 24) return done(undefined, 'busy');
    if (typeof handle.requestFacilitiesListEx1 !== 'function') return done(undefined, 'unsupported');
    const job = { point, done: [done], ids: [++seq], pages: new Set(), near: [], open: new Map(), rows: [] };
    job.timer = setTimeout(() => end(job, 'timeout'), 8000);
    job.timer.unref();
    try {
      if (!defined) {
        for (const field of fields) handle.addToFacilityDefinition(DEFINITION, field);
        defined = true;
      }
      jobs.set(job.ids[0], job);
      handle.requestFacilitiesListEx1(0, job.ids[0]);
    } catch (_) { end(job, 'unsupported'); }
  };
  lookup.dispose = () => {
    disposed = true;
    for (const [event, listener] of listeners) handle.removeListener(event, listener);
    for (const job of new Set(jobs.values())) clearTimeout(job.timer);
    jobs.clear();
  };
  return lookup;
}

module.exports = { createRunwayLookup };
