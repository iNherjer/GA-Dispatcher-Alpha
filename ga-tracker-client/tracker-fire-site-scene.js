'use strict';
// Brandstellen im Sim (Brandwache v3): jede Stelle wird einzeln gebaut, geändert und entfernt.
// Der Kern verlangt immer eine Zielstufe, hier wird gebaut, zurückgelesen und die wirklich stehende Stufe gemeldet.
// Höhere Stufen enthalten die Objekte der niedrigeren. Ein Wechsel setzt daher nur Fehlendes dazu und nimmt erst danach
// Überzähliges weg: keine Lücke und nie mehr Objekte als nötig. Ob man etwas sieht, klärt nur die Sichtprobe.
const { evaluate } = require('./tracker-sar-target-scene.js');

const MAX_VFX = 31;            // Rauch und Feuer zusammen, wie im größten Fall der bisherigen Brandwache
const MODELS_PER_SLOT = 3;     // so viele gesetzte, aber falsch stehende Modelle je Objekt
const SETTLE_MS = 1200, RECHECK_MS = 1500;
const GHOST_MS = 120000;       // unbeantwortete Anfrage kann noch ein Objekt liefern und zählt so lange mit
const COMPANION_M = 10;
const MAX_LEVEL = Object.freeze({ fire: 3, ember: 3, harmless: 1, vehicle: 1 });
const COUNTS = Object.freeze({ 1: { smoke: 3, fire: 0 }, 2: { smoke: 6, fire: 0 }, 3: { smoke: 6, fire: 2 } });
const SMOKE_SLOTS = [[0, 0], [0, 15], [180, 15], [90, 32], [210, 32], [330, 32]], FIRE_SLOTS = [[90, 8], [270, 8]]; // [Richtung, Meter]
// Herkunft und Belege: data/mission-scene-asset-strategy.md, Abschnitt „Smoke, fire and fire brigade models“.
const TITLES = Object.freeze({
  smoke: ['Chimney_Smoke_V1', 'Chimney_Smoke_V2', 'Chimney_Smoke_V3', 'Chimney_Smoke_V4', 'VO_Smoke_R1_100_White', 'VO_Smoke_R1_100_Black'],
  fire: ['VO_Fire_R1_40', 'VO_Fire_R1_100', 'VO_Fire_R1_105'],
  person: ['tw-pod-worker-m-01', 'Tarmac_Male_Summer_Caucasian', 'Tarmac_Female_Summer_Caucasian', 'Tarmac_Male_Winter_Caucasian'],
  car: ['Microsoft_Van_EUR', 'Microsoft_Car_EUR_01', 'Microsoft_Car_EUR_02'],
  fireVehicle: ['Car Bush Firefighting', 'Car Bush Firefighting (FIREFIGHTING_DEFAULT)', 'Microsoft_Truck_Fire_Medium_Red', 'Microsoft_Van_EUR', 'Microsoft_Car_EUR_01']
});
const finite = Number.isFinite;
const isVfx = slot => slot.role === 'smoke' || slot.role === 'fire';
const offset = (site, bearingDeg, m) => ({ lat: site.lat + m * Math.cos(bearingDeg * Math.PI / 180) / 111320,
  lon: site.lon + m * Math.sin(bearingDeg * Math.PI / 180) / (111320 * Math.cos(site.lat * Math.PI / 180)) });
const samePlace = (a, b) => a.kind === b.kind && Math.abs(a.altFt - b.altFt) < 1 && Math.abs(a.lat - b.lat) < 1e-5 && Math.abs(a.lon - b.lon) < 1e-5;

// Ungültige Anforderung → null.
function normalize(raw) {
  const site = { requestId: String(raw?.requestId || '').trim(), siteId: String(raw?.siteId || '').trim(), kind: raw?.kind, lat: raw?.lat, lon: raw?.lon,
    altFt: raw?.altFt, level: raw?.level, hdg: finite(raw?.hdg) ? raw.hdg : 0 };
  if (!site.siteId || !Object.hasOwn(MAX_LEVEL, site.kind) || ![site.lat, site.lon, site.altFt].every(finite) || Math.abs(site.lat) > 85 || Math.abs(site.lon) > 180) return null;
  if (!Number.isInteger(site.level) || site.level < 0 || site.level > MAX_LEVEL[site.kind]) return null;
  site.companion = ['person', 'vehicle'].includes(raw.companion) ? raw.companion
    : [...site.siteId].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 2 ? 'vehicle' : 'person';
  return site;
}

function plan(site, level, titles = TITLES) {
  if (!level) return [];
  const slot = (role, index, [bearing, m], list, hdg = site.hdg) => ({ key: `${role}-${index}`, role, kind: `fire_site_${role}`, label: `${site.siteId} ${role} ${index}`,
    index, title: list[0], titleCandidates: list, ...offset(site, bearing, m), altFt: site.altFt, hdg });
  if (site.kind === 'vehicle') return [slot('vehicle', 1, [0, 0], titles.fireVehicle)];
  if (site.kind === 'harmless') return [slot('smoke', 1, [0, 0], titles.smoke),
    slot(site.companion, 1, [90, COMPANION_M], site.companion === 'person' ? titles.person : titles.car, site.companion === 'person' ? 270 : 0)];
  const count = COUNTS[level];
  return [...SMOKE_SLOTS.slice(0, count.smoke).map((at, i) => slot('smoke', i + 1, at, titles.smoke)),
    ...FIRE_SLOTS.slice(0, count.fire).map((at, i) => slot('fire', i + 1, at, titles.fire))];
}

class Stop extends Error { constructor(reason) { super(reason); this.reason = reason; } }

// spawn(plan, title, onLate) → Objekt mit objectId oder wirft (code sim_no_response = Sim schweigt; kommt das Objekt doch noch, ruft der Aufrufer onLate(object))
// read(objectId) → {lat, lon, altFt, aglFt, onGround} oder wirft; objectId 0 = eigenes Flugzeug
// remove(object, reason) → false, wenn das Entfernen nicht abgeschickt werden konnte
function createFireSiteScene({ spawn, read, remove, log = () => {}, sleep, now = Date.now, titles = TITLES }) {
  const sites = new Map(), answers = new Map(), inFlight = new Set();
  let ghosts = [], queue = Promise.resolve(), epoch = 0, owner = '';

  const vfxCount = () => {
    ghosts = ghosts.filter(ghost => now() - ghost.at < GHOST_MS);
    return [...sites.values()].reduce((sum, site) => sum + [...site.slots.values()].filter(isVfx).length, 0) + [...inFlight].filter(isVfx).length + ghosts.filter(isVfx).length;
  };
  const standingLevel = site => {
    for (let level = MAX_LEVEL[site.kind]; level > 0; level--) if (plan(site, level, titles).every(slot => site.slots.has(slot.key))) return level;
    return 0;
  };
  const levelOf = siteId => sites.has(siteId) ? standingLevel(sites.get(siteId)) : 0;
  const drop = (site, key, reason) => { if (remove(site.slots.get(key), reason) === false) return false; site.slots.delete(key); return true; };
  // Entfernt alles, was nicht zur Stufe gehört.
  const trim = (site, level, reason) => {
    const wanted = new Set(plan(site, level, titles).map(slot => slot.key));
    let clean = true;
    for (const key of [...site.slots.keys()]) if (!wanted.has(key)) clean = drop(site, key, reason) && clean;
    if (!site.slots.size) sites.delete(site.siteId);
    return clean;
  };
  const tryRead = async objectId => { try { return await read(objectId); } catch (_) { return {}; } };

  // Liefert die schlechten Objekte. Ein schlechter Wert zählt erst beim zweiten Lesen: frisch Gesetztes fällt noch auf den Boden.
  const inspect = async (site, slots, alive) => {
    const readAll = list => Promise.all(list.map(async slot => ({ slot, result: evaluate(await tryRead(slot.objectId), slot) })));
    let results = await readAll(slots);
    alive();
    const bad = results.filter(entry => !entry.result.ok).map(entry => entry.slot);
    if (bad.length) {
      await sleep(RECHECK_MS);
      const again = await readAll(bad);
      alive();
      results = [...results.filter(entry => entry.result.ok), ...again];
      // Antwortet der Sim auch für das eigene Flugzeug nicht, ist das Lesen gestört: nichts Stehendes anfassen, nichts bestätigen.
      if (again.some(entry => entry.result.reason === 'unreadable')) {
        const own = await tryRead(0);
        alive();
        if (!finite(own.altFt)) throw new Stop('not_checkable');
      }
    }
    for (const { slot, result } of results) log(`FIRE_SITE_CHECK site=${site.siteId} object=${slot.key} objectId=${slot.objectId} title="${slot.title}" result=${result.reason}`
      + (result.offM === undefined ? '' : ` offM=${result.offM} altFt=${result.altFt} deltaFt=${result.deltaFt} aglFt=${result.aglFt ?? '-'} onGround=${result.onGround ?? '-'}`));
    return results.filter(entry => !entry.result.ok).map(entry => ({ slot: entry.slot, reason: entry.result.reason }));
  };

  const buildMissing = async (site, missing, alive, fresh) => {
    const unusable = new Set();
    let pending = missing.map(slot => ({ slot, tried: new Set(), wrong: 0, reason: 'no_model' }));
    while (pending.length) {
      const placed = [];
      for (const entry of pending) {
        let object = null;
        for (const title of entry.slot.titleCandidates) {
          if (unusable.has(title) || entry.tried.has(title)) continue;
          entry.tried.add(title);
          // Das Original bleibt unverändert, damit die Prüfung gegen die geplante Höhe rechnet.
          const ghost = { role: entry.slot.role, at: 0 };
          const late = result => { ghosts = ghosts.filter(other => other !== ghost); log(`FIRE_SITE_LATE_REMOVED site=${site.siteId} object=${entry.slot.key} objectId=${result.objectId}`); remove(result, 'fire-site-late'); };
          try { object = { ...entry.slot, title, objectId: (await spawn({ ...entry.slot }, title, late)).objectId }; }
          catch (error) {
            if (error?.code === 'sim_no_response') { ghost.at = now(); ghosts.push(ghost); alive(); throw new Stop('sim_silent'); }
            alive();
            unusable.add(title);
            log(`FIRE_SITE_MODEL_FAILED site=${site.siteId} object=${entry.slot.key} title="${title}" error=${error?.message || error}`);
            continue;
          }
          try { alive(); } catch (stop) { remove(object, 'fire-site-cancelled'); throw stop; }
          break;
        }
        if (!object) throw new Stop(entry.reason);
        inFlight.add(object); fresh.add(object); placed.push({ entry, object });
      }
      await sleep(SETTLE_MS);
      alive();
      const bad = new Map((await inspect(site, placed.map(item => item.object), alive)).map(item => [item.slot, item.reason]));
      pending = [];
      for (const { entry, object } of placed) {
        if (!bad.has(object)) continue;
        entry.reason = bad.get(object);
        if (remove(object, `fire-site-${entry.reason}`) === false) throw new Stop('remove_failed');
        inFlight.delete(object); fresh.delete(object);
        if (++entry.wrong >= MODELS_PER_SLOT) throw new Stop(entry.reason);
        pending.push(entry);
      }
    }
  };

  const apply = async (request, startEpoch) => {
    const answer = (status, reason) => {
      const level = levelOf(request.siteId);
      log(`FIRE_SITE_${status === 'built' ? 'BUILT' : 'FAILED'} site=${request.siteId} kind=${request.kind} wanted=${request.level} level=${level} reason=${reason} vfx=${vfxCount()}`);
      return { requestId: request.requestId, siteId: request.siteId, level, status, reason };
    };
    const alive = () => { if (epoch !== startEpoch) throw new Stop('cancelled'); };
    const fresh = new Set();
    let site = sites.get(request.siteId);
    log(`FIRE_SITE_START site=${request.siteId} kind=${request.kind} level=${levelOf(request.siteId)} wanted=${request.level}`);
    try {
      alive();
      if (site && !samePlace(site, request)) throw new Stop('site_conflict');
      site = site || { ...request, slots: new Map() };
      const wanted = plan(site, request.level, titles), keep = wanted.filter(slot => site.slots.has(slot.key));
      if (vfxCount() + wanted.filter(slot => isVfx(slot) && !site.slots.has(slot.key)).length > MAX_VFX) throw new Stop('limit');
      if (keep.length) for (const { slot, reason } of await inspect(site, keep.map(slot => site.slots.get(slot.key)), alive)) {
        if (!drop(site, slot.key, `fire-site-${reason}`)) throw new Stop('remove_failed');
      }
      await buildMissing(site, wanted.filter(slot => !site.slots.has(slot.key)), alive, fresh);
      for (const object of fresh) { site.slots.set(object.key, object); inFlight.delete(object); }
      fresh.clear();
      if (site.slots.size) sites.set(site.siteId, site);
      if (!trim(site, request.level, 'fire-site-level')) return answer('failed', 'remove_failed');
      const substitute = site.kind === 'vehicle' && request.level && !site.slots.get('vehicle-1').title.startsWith('Car Bush Firefighting');
      return answer('built', substitute ? 'fallback_model' : 'ok');
    } catch (error) {
      for (const object of fresh) { if (inFlight.delete(object)) remove(object, 'fire-site-rollback'); }
      // Fehlte schon vorher etwas, bleibt die höchste noch vollständige Stufe stehen.
      if (sites.has(request.siteId) && error.reason !== 'not_checkable' && error.reason !== 'site_conflict') trim(sites.get(request.siteId), levelOf(request.siteId), 'fire-site-partial');
      if (!(error instanceof Stop)) log(`FIRE_SITE_ERROR site=${request.siteId} error=${error?.message || error}`);
      return answer('failed', error instanceof Stop ? error.reason : 'error');
    }
  };

  const enqueue = operation => { const run = queue.then(operation); queue = run.catch(() => {}); return run; };
  const refused = (raw, reason) => ({ requestId: raw?.requestId ?? null, siteId: raw?.siteId ?? null, level: levelOf(raw?.siteId), status: 'failed', reason });

  // Entfernt sofort alles, auch gerade im Aufbau. Mit missionId nur, wenn die Stellen zu diesem Auftrag gehören.
  const clear = (reason = 'clear', missionId = null) => {
    if (missionId !== null && owner && String(missionId) !== owner) return 0;
    const objects = [...inFlight, ...[...sites.values()].flatMap(site => [...site.slots.values()])];
    epoch++; inFlight.clear(); sites.clear(); answers.clear(); owner = '';
    for (const object of objects) remove(object, reason);
    if (objects.length) log(`FIRE_SITE_CLEAR removed=${objects.length} reason=${reason}`);
    return objects.length;
  };
  const claim = missionId => {
    const id = String(missionId || '');
    if (owner && id !== owner) clear('fire-site-other-mission');
    owner = id;
  };

  // Gleiche requestId → dieselbe Antwort. Neue requestId mit gleicher Stufe → Nachprüfung, Fehlendes wird ersetzt.
  const request = (raw, { missionId = '' } = {}) => {
    const wanted = normalize(raw);
    if (!wanted || !wanted.requestId) return Promise.resolve(refused(raw, 'invalid_request'));
    claim(missionId);
    const signature = JSON.stringify(wanted), known = answers.get(wanted.requestId);
    if (known) return known.signature === signature ? known.promise.then(answer => ({ ...answer })) : Promise.resolve(refused(raw, 'request_conflict'));
    const startEpoch = epoch, promise = enqueue(() => apply(wanted, startEpoch));
    answers.set(wanted.requestId, { signature, promise });
    if (answers.size > 200) answers.delete(answers.keys().next().value);
    return promise.then(answer => ({ ...answer }));
  };

  // Stellt genau das übergebene Verzeichnis her: Fremdes weg, Stehendes nachprüfen, Fehlendes bauen. Je Eintrag eine Antwort.
  const restore = (directory, { missionId = '' } = {}) => {
    claim(missionId);
    const startEpoch = epoch, entries = (Array.isArray(directory) ? directory : []).map(raw => ({ raw, wanted: normalize(raw) }));
    return enqueue(async () => {
      if (epoch === startEpoch) for (const site of [...sites.values()]) {
        if (!entries.some(({ wanted }) => wanted?.siteId === site.siteId && samePlace(site, wanted))) trim(site, 0, 'fire-site-restore');
      }
      const results = [];
      for (const { raw, wanted } of entries) {
        results.push(wanted ? await apply({ ...wanted, requestId: wanted.requestId || `restore:${wanted.siteId}` }, startEpoch) : refused(raw, 'invalid_request'));
      }
      return results;
    });
  };

  const snapshot = () => [...sites.values()].map(({ siteId, kind, lat, lon, altFt, hdg, companion, slots }) => ({ siteId, kind, lat, lon, altFt, hdg, companion, level: levelOf(siteId), objects: slots.size }));
  return { request, restore, clear, snapshot, vfxCount };
}

module.exports = { MAX_VFX, MAX_LEVEL, TITLES, normalize, plan, createFireSiteScene };
