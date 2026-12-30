'use strict';
// Auftrag der freien Suche für Tests und Probeflug: v2-Block für die Szene, v3-Block für den Suchkern.
const v2 = require('./tracker-mission-sar-search-fixture.js'), execution = require('../mission-execution-core.js');
function searchV3(base, { seed = 'probe-1', home, landmarks = [{ name: 'Seedorf', lat: 48.31, lon: 8.505 }] } = {}) {
  return { schema: 'sar-search.v3', seed, center: { ...base.center }, radiusNm: base.radiusNm, truth: base.truth, landmarks,
    ...(home ? { home: { lat: home.lat, lon: home.lon } } : {}),
    ...(base.truth === 'incident' ? { target: { lat: base.source.lat, lon: base.source.lon, altFt: base.source.altFt, label: base.source.label, size: 'medium' } } : {}) };
}
function seal(b) {
  b.executionReplay = execution.createExecutionBundle(b);
  b.execution = execution.createReplayShadowEnvelope(b.executionReplay, { sourceRevision: 0, legacyBundle: b });
  return b;
}
// Planerfakten fürs Nachspiel, wie der Web-Planer sie liefert (erfunden).
const AFTERMATH = { incident: 'road_vehicle', language: 'de', facts: {
  incident: { condition: 'exhausted', cause: 'Der Fahrer war auf dem Forstweg von der Spur abgekommen.' },
  noTarget: { resolution: 'Der Fahrer hatte bei Verwandten übernachtet und sich nicht gemeldet.' } } };
/** Hängt den v3-Teil an einen fertigen v2-Auftrag. */
function upgrade(b, options = {}) {
  const r = b.executionPoiRecipe, point = { lat: r.sarScenario.center.lat, lon: r.sarScenario.center.lon };
  r.sarSearchV3 = searchV3(r.sarScenario, { home: r.home, ...options });
  if (options.aftermath) r.sarScenario.aftermath = structuredClone(options.aftermath);
  r.sarReport.confirmCoords = { ...point };
  r.voiceContext.sarReport = structuredClone(r.sarReport);
  b.executionEffectPlan.effects['voice.approach'].context = { ...b.executionEffectPlan.effects['voice.approach'].context, sarReport: structuredClone(r.sarReport) };
  return b;
}
const bundle = (truth, options) => seal(upgrade(v2.bundle(truth), options));
module.exports = { bundle, upgrade, seal, AFTERMATH };
