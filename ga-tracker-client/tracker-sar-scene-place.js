'use strict';
// Fundort der SAR-Suche: wann die Szene entsteht, welche geprüften Plätze es gibt und welchen Platz Suche und
// Hinweise benutzen. Ohne `state.sarScene` (Lauf vor dieser Fassung gestartet) bleibt alles beim ursprünglichen Fundort.
const search = require('../mission-sar-search-core.js');

const BUILD_DISTANCE_NM = 6;   // Aufbau so weit vor dem Rand des Suchgebiets
const MAX_ALTERNATES = 2;
const clone = value => JSON.parse(JSON.stringify(value));
const finite = Number.isFinite;

const owns = recipe => recipe?.sarScenario?.schema === 'sar-search.v2' && recipe.sarScenario.truth === 'incident' && !!recipe.sarScenario.source;

// Gemeldeter Fund: v2 im eigenen Suchstand, v3 im Kernzustand.
const foundOf = state => state?.poiTask?.sarSearchState?.found || state?.poiTask?.sarV3?.state?.found || null;

// Hauptplatz zuerst, danach nur Ersatzplätze, die der Suchkern als Fundort annimmt.
function places(scenario) {
  const spare = (Array.isArray(scenario.alternates) ? scenario.alternates : []).slice(0, MAX_ALTERNATES)
    .map((entry, index) => ({ id: `spare-${index + 1}`, lat: entry?.lat, lon: entry?.lon, altFt: entry?.altFt }))
    .filter(place => search.validate({ ...scenario, source: { ...scenario.source, lat: place.lat, lon: place.lon, altFt: place.altFt } }) === null);
  return [{ id: 'main', lat: scenario.source.lat, lon: scenario.source.lon, altFt: scenario.source.altFt }, ...spare];
}

// 'build' beim Anflug, 'entry' einmal beim ersten Einflug ins Gebiet, sonst null.
function dueRequest(recipe, state, sample) {
  const scene = state?.sarScene;
  if (!scene || !owns(recipe) || state.flags?.active !== true || state.flags?.closed || state.flags?.closingPending) return null;
  if (state.poiTask?.detector?.satisfied || foundOf(state)) return null;
  if (!finite(sample?.lat) || !finite(sample?.lon) || sample.simPaused === true || sample.inMenuOrMap === true) return null;
  if ((state.effects || []).some(effect => effect.type === 'scene.target' && effect.status === 'requested')) return null;
  const toEdgeNm = search.distance(sample, recipe.sarScenario.center) - recipe.sarScenario.radiusNm;
  if (scene.status === 'waiting') return toEdgeNm <= BUILD_DISTANCE_NM ? 'build' : null;
  return !scene.entryChecked && toEdgeNm <= 0 ? 'entry' : null;
}

// Prüfauftrag für den Aufbau im Simulator; null = Aufbau wie bisher.
function targetCheck(recipe, state, effectPayload = {}) {
  if (!state?.sarScene || !owns(recipe)) return null;
  const all = places(recipe.sarScenario), found = foundOf(state);
  const wanted = all.find(place => place.id === state.sarScene.placeId) || all[0];
  // Nach gemeldetem Fund steht der Ort fest: dort wieder aufbauen oder gar nicht.
  const ordered = found ? [wanted] : [wanted, ...all.filter(place => place !== wanted)];
  return { mode: effectPayload?.operation === 'target_check' ? 'verify' : 'build', primaryKind: `sar_${recipe.sarScenario.scenePrimaryFeature}_0`,
    title: state.sarScene.title || null, mainPlace: all[0], places: ordered };
}

// v3 bekommt den gebauten Platz über setScene; dort bleibt das Rezept, wie es ist.
// Rezept mit dem tatsächlich gebauten Platz. Solange nichts Geprüftes steht, sucht der Kern ohne Fund.
function effectiveRecipe(recipe, state) {
  if (!state?.sarScene || !owns(recipe) || recipe.sarSearchV3) return recipe;
  const scenario = clone(recipe.sarScenario), found = state.poiTask?.sarSearchState?.found;
  const place = found || (state.sarScene.status === 'built' ? places(scenario).find(entry => entry.id === state.sarScene.placeId) : null);
  if (place) Object.assign(scenario.source, { lat: place.lat, lon: place.lon, ...(finite(place.altFt) ? { altFt: place.altFt } : {}) });
  else { scenario.truth = 'no_contact'; delete scenario.source; }
  return { ...recipe, sarScenario: scenario };
}

module.exports = { BUILD_DISTANCE_NM, places, dueRequest, targetCheck, effectiveRecipe };
