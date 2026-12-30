'use strict';
// Anschluss der freien Suche (sar-search.v3) an die POI-Laufzeit: Rezeptprüfung, Messwerte, Szenenmeldung aus S0,
// Pilotenbefehle und öffentliche Sicht. Knöpfe und Sprache (tracker-mission-sar-v3-dialog.js) benutzen denselben Weg: action().
// Geheim bleiben Rezept (truth, target, seed, aftermath), state.hidden und das log des Kerns. Nach außen geht nur project().
// Nach dem Ende der Suche läuft hier das Nachspiel (sar-aftermath.v1, docs/SAR Nachspiel.md): Nachrichten der Bodenteams.
const core = require('../mission-sar-search-v3-core.js');
const aftermath = require('../mission-sar-aftermath-core.js');
const scenePlace = require('./tracker-sar-scene-place.js');
const voice = require('./tracker-mission-sar-v3-voice.js');

const NM_M = 1852, SPEECH_BACKDATE_MS = 30000, SUPPORTED_ACTIONS = core.ACTIONS;
const finite = Number.isFinite;
const scenario = recipe => recipe?.sarSearchV3 || null;
const publicArea = s => ({ center: { lat: s.center.lat, lon: s.center.lon }, radiusNm: s.radiusNm });

/** Der v3-Teil muss zur Szene (v2-Block) passen, sonst suchte der Kern woanders als gebaut wird. */
function validate(recipe) {
  const v3 = scenario(recipe), base = recipe.sarScenario;
  if (!v3) return null;
  if (recipe.taskDomain !== 'search_and_rescue' || base?.schema !== 'sar-search.v2') return 'sar_v3_scene_required';
  const error = core.validate(v3);
  if (error) return error;
  if (v3.truth !== base.truth || v3.radiusNm !== base.radiusNm || core.distance(v3.center, base.center) * NM_M > 1) return 'sar_v3_scene_mismatch';
  if (v3.target && core.distance(v3.target, base.source) * NM_M > 1) return 'sar_v3_scene_mismatch';
  // Diese Punkte stehen im Stimmenkontext und dürfen den Fundort nicht verraten.
  const report = recipe.sarReport?.confirmCoords;
  if (!report || core.distance(report, base.center) * NM_M > 1) return 'sar_v3_report_leaks_target';
  return null;
}

function createState(recipe, previous) {
  const s = scenario(recipe);
  return { state: core.create(s, previous?.state), area: publicArea(s), sceneKey: previous?.sceneKey || null, lines: { ...(previous?.lines || {}) },
    ...(previous?.aftermath ? { aftermath: aftermath.create({}, null, previous.aftermath) } : {}) };
}
/** Beginnt, sobald der Suchkern ein Ergebnis hat. Die Planerfakten liegen nur im geheimen sarScenario. */
function startAftermath(recipe, sar) {
  const result = sar.aftermath ? null : core.outcome(sar.state);
  if (result) sar.aftermath = aftermath.create({ ...recipe.sarScenario.aftermath, seed: scenario(recipe).seed }, result);
}
function tickAftermath(recipe, sar, sample, facts) {
  if (!sar.aftermath) return [];
  const home = recipe.home, homeDistanceNm = home && finite(sample.lat) && finite(sample.lon) ? core.distance(home, sample) : null;
  const result = aftermath.observe(sar.aftermath, { ...sample, homeDistanceNm }, sample.observedAt, { conversationActive: facts.conversationActive === true });
  sar.aftermath = result.state;
  return result.events.map(event => voice.groundCue(recipe.voiceContext, event, sample.observedAt));
}
function pause(recipe, sar) { sar.state = core.pause(scenario(recipe), sar.state); }

// S0 meldet Aufbau, Ersatzplatz oder „nichts gebaut“; jede Änderung geht genau einmal in den Kern.
function feedScene(s, recipe, sar, scene, now) {
  if (s.truth !== 'incident') return;
  // Läufe ohne eigene Szenenlage haben die Szene schon beim Start gebaut.
  const status = scene ? scene.status : 'built', key = scene ? `${status}:${scene.placeId || ''}` : 'built:main';
  if (!['built', 'unavailable'].includes(status) || key === sar.sceneKey) return;
  const place = status === 'built' ? scenePlace.places(recipe.sarScenario).find(p => p.id === (scene?.placeId || 'main')) : null;
  sar.state = core.setScene(s, sar.state, place ? { status: 'built', lat: place.lat, lon: place.lon, altFt: place.altFt, placement: place.id }
    : { status: 'missing', reason: scene?.reason || 'build_failed' }, now).state;
  sar.sceneKey = key;
}

function applyDetector(detector, sar, at) {
  const ended = sar.state.phase === 'return';
  // Jede beendete Suche lässt sich abschließen, auch eine vor dem Gebiet abgebrochene. Was dabei herauskam,
  // steht ehrlich in summary() („nicht abgesucht“), nicht in diesem Schalter.
  const satisfied = ended;
  Object.assign(detector, { satisfied, atTargetDone: satisfied, entryDone: sar.state.areaVisited, inRadius: sar.state.inside && !ended,
    dwellSec: Math.round(sar.state.areaSec), lastTickTime: at });
}
function cuesFor(recipe, sar, events, now) {
  const made = voice.cues(recipe.voiceContext, events, { memory: sar.lines, view: project(sar), seed: sar.state.seed, now });
  sar.lines = made.memory;
  return made.cues;
}

/** Ein Messpunkt. `state` ist der POI-Zustand (state.sarV3), facts: {sarScene, conversationActive}. */
function observe(recipe, state, sample, facts = {}) {
  const s = scenario(recipe), sar = state.sarV3;
  feedScene(s, recipe, sar, facts.sarScene, sample.observedAt);
  const measured = finite(sample.visKm) && sample.visKm > 0 ? { ...sample, visibilityM: sample.visKm * 1000 } : sample;
  const result = core.observe(s, sar.state, measured, sample.observedAt, { conversationActive: facts.conversationActive === true });
  sar.state = result.state;
  applyDetector(state.detector, sar, sample.observedAt);
  const news = tickAftermath(recipe, sar, sample, facts);
  startAftermath(recipe, sar);
  const cues = [...cuesFor(recipe, sar, result.events, sample.observedAt), ...news];
  return { state, effects: cues.length ? [{ type: 'sar_v3', cues }] : [], changed: true, reason: 'sar_v3_observed' };
}

/** Nur bekannte Felder und Werte; `speechStartAt` ist der Sprechbeginn in Tracker-Zeit. */
function normalizeAction(payload = {}, now) {
  const type = String(payload.action || '');
  if (!SUPPORTED_ACTIONS.includes(type)) return null;
  const number = (value, low, high) => value !== null && value !== '' && finite(Number(value)) && Number(value) >= low && Number(value) <= high ? Number(value) : undefined;
  const action = { type, at: now };
  const set = (key, value) => { if (value !== undefined) action[key] = value; };
  if (Object.hasOwn(core.SIDES, String(payload.side || ''))) action.side = String(payload.side);
  if (payload.clock !== undefined) { const clock = number(payload.clock, 1, 12); if (Number.isInteger(clock)) action.clock = clock; }
  if (payload.relativeDeg !== undefined) set('relativeDeg', number(payload.relativeDeg, -360, 360));
  if (payload.distanceNm !== undefined) set('distanceNm', number(payload.distanceNm, 0.01, 10));
  if (payload.below === true) action.below = true;
  if (typeof payload.value === 'boolean') action.value = payload.value;
  if (core.SECTORS.includes(payload.sector) || payload.sector === 'area' && type === 'set_guidance') action.sector = payload.sector;
  if (/^[a-z0-9-]{1,40}$/i.test(String(payload.siteId || ''))) action.siteId = String(payload.siteId);
  if (payload.confirmed === true) action.confirmed = true;
  // Ein Knopf zählt im Moment des Drucks. Eine Sprachzeit gilt nur kurz zurück, sonst passt die Position nicht mehr.
  const spoken = Number(payload.speechStartAt);
  action.speechStartAt = finite(spoken) && payload.speechStartAt !== null && spoken <= now && now - spoken <= SPEECH_BACKDATE_MS ? spoken : now;
  return action;
}

/**
 * Geprüfter Befehl des Piloten. Ergebnis: {ok, reason} oder {ok, action, poiTask, voiceEffects, events}.
 * Kam er über die Sprache (`spoken`), antwortet der Beobachter im Gespräch: Die Ansage entfällt, ihr Satz geht als `reply` mit.
 */
function action(recipe, previous, payload, now) {
  if (!previous?.sarV3) return { ok: false, reason: 'sar_search_missing' };
  if (previous.suspendedAt !== null) return { ok: false, reason: 'position_unavailable' };
  const s = scenario(recipe), at = Math.max(now, (Number(previous.observedAt) || 0) + 1), wanted = normalizeAction(payload, now);
  if (!wanted) return { ok: false, reason: 'action_invalid' };
  const state = JSON.parse(JSON.stringify(previous)), sar = state.sarV3;
  const result = core.act(s, sar.state, wanted, now);
  if (!result.accepted) return { ok: false, reason: result.reason };
  sar.state = result.state;
  state.sequence = (Number(state.sequence) || 0) + 1;
  state.observedAt = at;
  applyDetector(state.detector, sar, at);
  startAftermath(recipe, sar);
  const cues = cuesFor(recipe, sar, result.events, now), spoken = payload.spoken === true;
  const reply = spoken && cues.length ? { de: cues[0].fixedLine.de, en: cues[0].fixedLine.en } : null;
  return { ok: true, action: wanted.type, poiTask: state, voiceEffects: spoken ? [] : cues, ...(reply ? { reply } : {}), events: result.events.map(event => ({ ...event })) };
}

const mark = (kind, position, extra = {}) => ({ kind, lat: position.lat, lon: position.lon, ...extra });
/** Sicht für Karte, Knöpfe und Gespräch. Der alte Rahmen {state, searchSec, searchArea} trägt auch ältere Karten. */
function project(sar) {
  const view = core.project(sar.area, sar.state), findings = [];
  if (view.found?.position) findings.push(mark('sar_contact', view.found.position, { label: 'Fund' }));
  if (view.suspect?.mark) findings.push(mark('sar_suspect', view.suspect.mark.position, { exact: view.suspect.mark.kind === 'fix' }));
  for (const site of view.sites) if (site.position && site.result !== 'confirmed') findings.push(mark('sar_site', site.position, { result: site.result, id: site.id }));
  return { ...view, state: view.ended ? 'complete' : view.found ? 'contact' : 'searching',
    searchArea: { center: { ...view.area.center }, radiusM: Math.round(view.area.radiusNm * NM_M), findings,
      sectors: view.sectors.map(({ id, level }) => ({ id, level, suggested: id === (view.selectedSector || view.suggestedSector) })) },
    ...(sar.aftermath ? { aftermath: aftermath.project(sar.aftermath) } : {}) };
}

/** Richtung und Entfernung zum Heimatplatz oder null. */
function homeOf(recipe, sample) {
  const home = recipe.home;
  if (!home || !finite(sample?.lat) || !finite(sample?.lon)) return null;
  const rad = Math.PI / 180, dLat = (home.lat - sample.lat) * 60, dLon = (home.lon - sample.lon) * 60 * Math.cos(sample.lat * rad);
  const relative = (Math.atan2(dLon, dLat) / rad - (Number(sample.hdg) || 0) + 720) % 360;
  return { distanceNm: Math.hypot(dLat, dLon), clock: Math.round(relative / 30) % 12 || 12 };
}
const news = sar => sar?.aftermath ? { de: aftermath.news(sar.aftermath, 'de'), en: aftermath.news(sar.aftermath, 'en') } : null;
/** „Was fehlt noch?“, nach der Suche „Gibt es was Neues?“, und „Wo müssen wir hin?“ ohne Führung. `sample` gibt die Richtung nach Hause. */
function statusCue(recipe, poiTask, kind, now, sample = null) {
  const sar = poiTask?.sarV3 || createState(recipe);
  return voice.statusCue(recipe.voiceContext, project(sar), kind, { now, home: homeOf(recipe, sample), news: news(sar) });
}
/** Führung statt fester Auskunft, solange die Suche läuft und eine Position bekannt ist. */
const guides = poiTask => !!poiTask?.sarV3?.state.pos && !['return', 'assessment'].includes(poiTask.sarV3.state.phase) && poiTask.suspendedAt === null;
/**
 * Abschied, Bericht und Flugbuch. Was die Bodenteams bis hier nicht gemeldet haben, kommt jetzt dazu (rein gerechnet,
 * der gespeicherte Stand bleibt); eine nie beendete Suche hat kein Nachspiel.
 */
function summary(poiTask, now = 0) {
  if (!poiTask?.sarV3) return null;
  const base = voice.summary(project(poiTask.sarV3)), story = poiTask.sarV3.aftermath;
  if (!story) return base;
  const done = aftermath.farewell(story, now).state;
  return voice.withAftermath(base, aftermath.texts(done, 'de'), aftermath.texts(done, 'en'));
}

module.exports = { validate, createState, pause, observe, action, project, statusCue, homeOf, guides, summary, normalizeAction };
