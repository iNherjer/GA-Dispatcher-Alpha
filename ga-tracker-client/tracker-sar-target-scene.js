'use strict';
// Geprüfter Aufbau der SAR-Fundstelle: Hauptziel setzen, aus dem Simulator zurücklesen, bei Fehlern anderes Modell,
// dann Ersatzplatz, zuletzt keine Szene. Erst wenn das Hauptziel stimmt, kommen die Begleitobjekte dazu.
// Ob man etwas sieht, kann diese Prüfung nicht wissen; sie belegt Vorhandensein, Platz, Höhe und Bodenkontakt.
const LIMITS = Object.freeze({
  positionM: 25,          // Abstand zum geplanten Platz
  terrainDeltaFt: 300,    // Kartenhöhe gegen Sim-Höhe; das Sim-Gelände weicht von der Höhenkarte ab
  aboveGroundFt: 30,
  belowGroundFt: -15,
  modelsPerPlace: 3       // so viele gesetzte, aber falsch stehende Modelle je Platz
});
const SETTLE_MS = 1200, RECHECK_MS = 1500;
const finite = Number.isFinite;

function distanceM(a, b) {
  const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) * r / 2), y = (b.lat - a.lat) * r;
  return Math.hypot(x, y) * 6371008.8;
}

// Verschiebt die ganze Gruppe so, dass das Hauptziel auf `place` steht.
function commandForPlace(command, place, main) {
  const { targetCheck: _spec, ...rest } = command;
  const north = (place.lat - main.lat) * 111320, east = (place.lon - main.lon) * 111320 * Math.cos(command.lat * Math.PI / 180);
  return { ...rest, altFt: place.altFt, items: command.items.map(item => ({ ...item, forwardM: item.forwardM + north, rightM: item.rightM + east })) };
}

function evaluate(read, plan) {
  if (![read?.lat, read?.lon, read?.altFt].every(finite)) return { ok: false, reason: 'unreadable' };
  const offM = distanceM(read, plan), deltaFt = read.altFt - plan.altFt, groundFt = finite(read.aglFt) ? read.altFt - read.aglFt : null;
  const values = { offM: Math.round(offM), altFt: Math.round(read.altFt), deltaFt: Math.round(deltaFt),
    aglFt: finite(read.aglFt) ? Math.round(read.aglFt) : null, onGround: read.onGround };
  if (offM > LIMITS.positionM) return { ok: false, reason: 'position', ...values };
  if (Math.abs(deltaFt) > LIMITS.terrainDeltaFt) return { ok: false, reason: 'height', ...values };
  // Höhe über Grund zählt nur, wenn die daraus folgende Geländehöhe zur Karte passt; einfache Objekte liefern sie nicht sicher.
  if (groundFt !== null && Math.abs(groundFt - plan.altFt) <= LIMITS.terrainDeltaFt
      && (read.aglFt < LIMITS.belowGroundFt || (read.aglFt > LIMITS.aboveGroundFt && read.onGround !== true))) return { ok: false, reason: 'ground_contact', ...values };
  return { ok: true, reason: 'ok', ...values };
}

// spawn(plan, title, sceneId) → Objekt oder wirft (code sim_no_response = Sim schweigt, Anfrage läuft weiter)
// read(objectId) → {lat, lon, altFt, aglFt, onGround} oder wirft; objectId 0 = eigenes Flugzeug
function createSarTargetScene({ buildScenePlan, spawn, read, remove, log = () => {}, sleep }) {
  const describe = check => `result=${check.reason}${check.offM === undefined ? '' : ` offM=${check.offM} altFt=${check.altFt} deltaFt=${check.deltaFt} aglFt=${check.aglFt ?? '-'} onGround=${check.onGround ?? '-'}`}`;
  const tryRead = async objectId => { try { return await read(objectId); } catch (error) { return { error: error?.message || String(error) }; } };

  // Ein schlechter Wert zählt erst beim zweiten Lesen: frisch gesetzte Objekte fallen noch auf den Boden.
  const check = async (scene, place, object, plan) => {
    let result = evaluate(await tryRead(object.objectId), plan);
    if (!result.ok) { await sleep(RECHECK_MS); result = evaluate(await tryRead(object.objectId), plan); }
    // Antwortet der Sim auch für das eigene Flugzeug nicht, ist das Lesen gestört und nicht das Objekt weg.
    if (result.reason === 'unreadable' && !finite((await tryRead(0)).altFt)) result = { ok: true, reason: 'not_checkable' };
    log(`SAR_TARGET_CHECK scene=${scene} place=${place.id} objectId=${object.objectId} title="${object.title}" ${describe(result)}`);
    return result;
  };

  // Steht schon etwas, reicht beim Einflug die Nachprüfung.
  const verify = async (command, standing) => {
    const spec = command.targetCheck, object = standing?.objects?.find(entry => entry.kind === spec.primaryKind);
    if (!object) { log(`SAR_TARGET_CHECK scene=${command.sceneId} place=${spec.places[0].id} result=missing`); return null; }
    const place = spec.places[0], result = await check(command.sceneId, place, object, { lat: place.lat, lon: place.lon, altFt: place.altFt });
    return result.ok ? { status: 'built', placeId: place.id, title: object.title, reason: result.reason } : null;
  };

  const build = async command => {
    const spec = command.targetCheck, scene = command.sceneId, unusable = new Set();
    let reason = 'no_model';
    log(`SAR_TARGET_BUILD_START scene=${scene} mode=${spec.mode} places=${spec.places.map(place => place.id).join(',')}`);
    for (const place of spec.places) {
      const positions = buildScenePlan(commandForPlace(command, place, spec.mainPlace));
      const primary = positions.find(entry => entry.kind === spec.primaryKind);
      if (!primary) { reason = 'plan_invalid'; continue; }
      const titles = [...new Set([spec.title, ...(primary.titleCandidates?.length ? primary.titleCandidates : [primary.title])])].filter(title => title && !unusable.has(title));
      let wrong = 0;
      for (const title of titles) {
        let object;
        try { object = await spawn(primary, title, scene); }
        catch (error) {
          if (error?.code === 'sim_no_response') {
            // Kein weiteres Modell: die Anfrage kann noch ankommen, sonst stünden zwei Ziele da.
            log(`SAR_TARGET_UNAVAILABLE scene=${scene} place=${place.id} reason=sim_silent`);
            return { status: 'unavailable', placeId: place.id, title: null, reason: 'sim_silent', objects: [], positions };
          }
          unusable.add(title);
          log(`SAR_TARGET_MODEL_FAILED scene=${scene} place=${place.id} title="${title}" error=${error?.message || error}`);
          continue;
        }
        await sleep(SETTLE_MS);
        const result = await check(scene, place, object, primary);
        if (result.ok) {
          const objects = [object];
          for (const plan of positions.filter(entry => entry !== primary)) {
            for (const candidate of plan.titleCandidates?.length ? plan.titleCandidates : [plan.title]) {
              if (unusable.has(candidate)) continue;
              try { objects.push(await spawn(plan, candidate, scene)); break; }
              catch (error) {
                if (error?.code === 'sim_no_response') break;
                unusable.add(candidate);
              }
            }
          }
          log(`SAR_TARGET_BUILT scene=${scene} place=${place.id} title="${title}" companions=${objects.length - 1}/${positions.length - 1}`);
          return { status: 'built', placeId: place.id, title, reason: result.reason, objects, positions };
        }
        reason = result.reason;
        remove(object, `sar-target-${result.reason}`);
        if (++wrong >= LIMITS.modelsPerPlace) break;
      }
      if (!wrong) break; // kein Modell lässt sich setzen; ein anderer Platz ändert daran nichts
      log(`SAR_TARGET_PLACE_FAILED scene=${scene} place=${place.id} reason=${reason}`);
    }
    log(`SAR_TARGET_UNAVAILABLE scene=${scene} reason=${reason}`);
    return { status: 'unavailable', placeId: null, title: null, reason, objects: [], positions: [] };
  };

  return { verify, build };
}

module.exports = { LIMITS, commandForPlace, evaluate, createSarTargetScene };
