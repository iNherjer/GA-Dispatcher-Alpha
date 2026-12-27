'use strict';
// Testhilfe für den Missions-Intercom v2 (Umbauplan §26, M1): echte Stimme, echter Voice-Service und echter
// Antwortzug über einem echten Missionslauf; nur Gemini und die Sprachausgabe sind Attrappen.
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const execution = require('../mission-execution-core.js');
const { createMissionAuthorityManager } = require('./mission-authority-core.js');
const { createTrackerMissionExecutionRuntime } = require('./tracker-mission-execution-runtime.js');
const { createMissionPaxTurn } = require('./tracker-mission-pax-turn.js');
const { createTrackerMissionBoardingVoice } = require('./tracker-mission-boarding-voice.js');
const { createTrackerVoiceService } = require('./tracker-voice-service.js');
const { RADIO_LIST_SCHEMA, normalizeRadioList } = require('./tracker-pax-lookups.js');
const { createMissionVoiceScopeGuard } = require('./tracker-mission-voice-scope.js');

const tick = () => new Promise(resolve => setImmediate(resolve));
const call = (name, args = {}) => ({ functionCall: { name, args } });
const say = text => call('sprechen', { text });
const RADIO = () => normalizeRadioList({ schema: RADIO_LIST_SCHEMA, dest: { icao: 'EDTW', name: 'Winzeln', freqs: [{ label: 'INFO', value: '122.105' }] },
  nearest: { airports: [{ icao: 'EDTW', name: 'Winzeln', lat: 48.28, lon: 8.43, frequency: { label: 'INFO', value: '122.105' } }] },
  current: { station: 'Langen Information', frequency: '128.950' } });
const SAMPLE = { lat: 48.3, lon: 8.5, hdg: 0, onGround: false, altFt: 3000, indicatedAltFt: 2950, aglFt: 1000, gsKts: 90, windKts: 7, windDeg: 250, tempC: 9, visKm: 30,
  fuelWeightLbs: 180, fuelTotalGallons: 30, fuelWeightPerGallonLbs: 6, traffic: () => ({ contacts: [], alerting: [] }) };

// Reserve, wenn der Antwortzug nichts liefert: fester Satz ohne weiteren Abruf (Umbauplan §26.18).
const RESERVE = require('../mission-pax-intent-core.js').RESERVE_ANSWER;

/** script: je Gemini-Schritt eine Liste Aufrufe oder eine Funktion(body, url, options) => Response. */
function createIntercomV2({ script = [], language = 'de', plain = 'Rückfallantwort ohne Werkzeuge.', turnOptions = {}, serviceOptions = {}, boardingOptions = {} } = {}) {
  const requests = [], logs = [], decisions = [], requestedPlain = [];
  const v2 = { script, requests, logs, decisions, requestedPlain, tuned: [], runtime: null, handler: null, service: null, turn: null, call, say };
  const json = parts => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts }, finishReason: 'STOP' }] }) });
  v2.json = json;
  const fetchRemote = async (url, options) => {
    const body = JSON.parse(options.body);
    const speech = !!body.generationConfig?.responseModalities;
    if (speech) throw new Error('no speech in tests');
    if (!JSON.stringify(body.tools || body.system_instruction || body.systemInstruction || '').includes('Bordsprechanlage')
        && !body.tools) { requestedPlain.push(body); return typeof plain === 'function' ? plain(body, url, options) : json([{ text: plain }]); }
    requests.push(body);
    const next = v2.script.shift();
    assert.ok(next, 'unexpected model step');
    return typeof next === 'function' ? next(body, url, options) : json(next);
  };
  v2.options = { missionIntercom: 'v2', playBoardingVoice: request => (v2.handler ? v2.handler.dispatch(request) : { ok: true, status: 'completed' }) };
  v2.attach = ({ manager, runtime }) => {
    v2.manager = manager; v2.runtime = runtime;
    v2.turn = createMissionPaxTurn({ authorityManager: manager, radioList: RADIO, log: line => logs.push(line),
      applyTask: info => v2.runtime.paxTaskApply?.(info), tuneRadio: async request => { v2.tuned.push(request); return { ok: true }; }, ...turnOptions });
    v2.service = createTrackerVoiceService({ provider: 'gemini', apiKey: 'test-key', audioCueDirectory: false, fetchRemote, log: line => logs.push(line),
      isMissionPlaybackAllowed: createMissionVoiceScopeGuard(manager), missionLanguage: () => language, ...serviceOptions });
    v2.handler = createTrackerMissionBoardingVoice({ authorityManager: manager, voiceService: v2.service, paxTurn: v2.turn, paxAnswerTable: null,
      getAudioSettings: () => ({ enabled: false, paxEnabled: false, effectsEnabled: false }), log: line => logs.push(line),
      onPaxTextReady: info => { decisions.push(info); return v2.runtime.paxTextReady?.(info); }, ...boardingOptions });
    v2.turn.observe({ ...SAMPLE, observedAt: Date.now() });
    return v2;
  };
  v2.effects = action => manager().getExecutionSnapshot().state.effects.filter(effect => effect.payload?.action === (action || 'pax_free_question'));
  const manager = () => v2.manager;
  v2.settled = async (count = 400) => { for (let i = 0; i < count; i++) { await tick(); if (v2.effects().every(effect => effect.status !== 'requested')) return; await new Promise(resolve => setTimeout(resolve, 2)); } };
  v2.offered = (index = 0) => (requests[index].tools?.[0]?.functionDeclarations || requests[index].tools?.[0]?.function_declarations || []).map(item => item.name);
  v2.system = (index = 0) => (requests[index].systemInstruction || requests[index].system_instruction).parts.map(part => part.text).join('');
  v2.answers = () => manager().getExecutionSnapshot().state.voice.paxConversation || [];
  return v2;
}

const complete = () => ({ ok: true, status: 'completed' });
const CARGO = [{ id: 'protocols', label: 'Messprotokolle', status: 'loaded', required: false, weightLbs: 15 }, { id: 'case', label: 'Instrumentenkoffer', status: 'loaded', required: false, weightLbs: 22 }];

/** APT-Lauf bis in den Flug. runtimeOptions kommt aus createIntercomV2 (v2) oder ist leer (alter Weg). */
async function aptMission(t, { taskDomain = 'charter', passenger = true, runtimeOptions = {}, runId = 'run-v2', cargo = CARGO } = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-pax-turn-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const missionId = 'mission-pax-turn';
  const bundle = { version: 2, missionId, adapter: 'apt', descriptor: { primaryAdapter: 'apt' },
    missionState: { currentMissionData: { missionId, missionType: 'apt', start: 'EDTW', dest: 'EDTL', aptArrivalPlan: { lat: 48.6, lon: 8.9 } }, routeWaypoints: [{ lat: 48.1, lng: 8.2 }, { lat: 48.6, lng: 8.9 }] },
    runtime: { missionId, startPhase: 'planned', lastLiveFlightData: { onGround: true, gsKts: 0, simPaused: false, inMenuOrMap: false }, runtime: { missionId, phase: 'planned', active: false },
      cargoManifest: { version: 6, key: 'pax-turn', dispatchSignature: { scope: 'departure' },
        items: [...(passenger ? [{ id: 'pax', itemType: 'passenger', status: 'pending', required: true, passengerCount: 1 }] : []), ...cargo] } },
    executionEffectPlan: { schema: 'ga.mission-apt-effect-plan.v1', recipe: 'apt', missionId, effects: {
      'scene.prepare': { command: { type: 'mission_scene_spawn', sceneId: 'scene-pax-turn', items: [{ kind: 'person_boarder_1', objectTitle: 'Tarmac_Male' }] } },
      'scene.boarding': { command: { type: 'mission_scene_boarding', sceneId: 'scene-pax-turn', path: [{ forwardM: 16, rightM: -8 }, { forwardM: 4.5, rightM: 8.5 }] } },
      'voice.approach': { context: { supported: true, mode: passenger ? 'passenger' : 'solo', passenger: passenger ? { name: 'Mara' } : null, taskDomain, baseContext: 'Passenger', departure: { lat: 48.1, lng: 8.2 } } }
    } } };
  bundle.executionReplay = execution.createExecutionBundle(bundle);
  bundle.execution = execution.createReplayShadowEnvelope(bundle.executionReplay, { sourceRevision: 1, legacyBundle: bundle });
  const manager = createMissionAuthorityManager({ storageFile: path.join(directory, 'authority.json'), executionAuthorityEnabled: true, idFactory: () => runId });
  const acquired = manager.acquire({ missionId, clientId: 'app', stateHash: 'web', resumeBundle: bundle });
  const prepared = manager.prepareExecutionAuthority({ missionId, runId: acquired.activeRun.runId, clientId: 'app', expectedRevision: acquired.activeRun.revision,
    expectedStateHash: acquired.activeRun.stateHash, expectedExecutionStateHash: execution.replay(bundle.executionReplay).stateHash });
  assert.equal(prepared.ok, true, JSON.stringify(prepared));
  assert.equal(manager.commitExecutionAuthority({ missionId, runId: acquired.activeRun.runId, clientId: 'app', expectedRevision: prepared.activeRun.revision,
    expectedExecutionStateHash: prepared.activeRun.executionStateHash, handoffId: prepared.handoff.handoffId }).ok, true);
  const logs = [];
  const runtime = createTrackerMissionExecutionRuntime({ authorityManager: manager, enabled: true, random: () => 0, log: line => logs.push(String(line)), playBoardingVoice: complete, ...runtimeOptions });
  runtime.attachSimulator({ getLivePosition: () => ({ lat: 48.1, lon: 8.2 }), dispatchCommand: complete, syncPayloadBeforeStart: complete, syncPayloadManifestState: complete, cleanupMission: complete });
  let seq = 0;
  async function intent(name, payload = {}) {
    const run = manager.getActiveRun();
    const result = await runtime.executeIntent({ missionId, runId: run.runId, expectedRevision: run.revision, commandId: `v2-${++seq}`, intent: name, payload });
    for (let i = 0; i < 8; i++) await tick();
    return result;
  }
  for (const name of ['prepare_mission', 'start_boarding', 'sign_manifest', 'confirm_load', 'start_mission'])
    if (manager.getExecutionSnapshot().view.allowedActions.includes(name)) assert.equal((await intent(name)).ok, true, name);
  assert.equal(manager.getExecutionSnapshot().state.flags.active, true);
  const epoch = Date.now();
  let offset = 0;
  const sample = async (patch = {}) => {
    runtime.observeTelemetry({ observedAt: epoch + (offset += 1000), lat: 48.2, lon: 8.3, hdg: 0, onGround: false, altFt: 3000, gsKts: 90, aglFt: 2000, gForce: 1, bankDeg: 0, vsFpm: 0, windKts: 0, ...patch });
    for (let i = 0; i < 5; i++) await tick();
  };
  offset = 99000; await sample(); await sample();
  return { manager, runtime, intent, sample, logs, missionId, runId };
}
async function v2Mission(t, options = {}, intercom = {}) {
  const v2 = createIntercomV2(intercom);
  const h = await aptMission(t, { ...options, runtimeOptions: { ...v2.options, ...(options.runtimeOptions || {}) } });
  v2.attach(h);
  return { v2, h, ask: text => h.intent('pax_free_question', { text }) };
}

/** Standardprüfung je Missionsart: eine Frage mit Blick auf Auftrag und Ladung, Antwort im Verlauf, nichts Verborgenes sichtbar. */
async function assertMissionTurn(v2, intent, { secrets = [], cargo = true, front = 'Du bist Passagier in einem Kleinflugzeug' } = {}) {
  v2.script.push([call('auftrag_ansehen'), ...(cargo ? [call('ladung_ansehen')] : [])], [say('Schau ich gern, alles dabei.')]);
  const before = v2.requests.length;
  const asked = await intent('pax_free_question', { text: 'Wie weit sind wir und was haben wir dabei?' });
  assert.equal(asked.ok, true, JSON.stringify(asked));
  await v2.settled();
  const effect = v2.effects().at(-1);
  assert.equal(effect.status, 'completed');
  assert.equal(effect.payload.paxActions, undefined);
  assert.equal(effect.payload.taskProbe, undefined);
  assert.deepEqual(Object.keys(effect.payload.paxTurn).sort(), ['at', 'capturedAt', 'tasks', 'watch', 'watching'], 'only the marker, no mission data in the checkpoint');
  assert.equal(v2.requests.length, before + 2, v2.logs.join('\n'));
  assert.equal(v2.answers().at(-1).answer, 'Schau ich gern, alles dabei.');
  const offered = v2.offered(before);
  for (const name of ['tank_ansehen', 'wetter_ansehen', 'funkliste_ansehen', 'naechste_plaetze', 'position_bestimmen', 'verkehr_ansehen', 'auftrag_ansehen', 'merken', 'standby_frequenz', 'erinnern_zeit', 'erinnern_strecke', 'erinnern_luftraum', 'erinnern_flugwert', 'spritstand_ueberwachen', 'erinnern_wetter', 'aufgabe_streichen', ...(cargo ? ['ladung_ansehen'] : [])]) assert.ok(offered.includes(name), `${name} fehlt: ${offered}`);
  const system = v2.system(before);
  assert.ok(system.startsWith(front));
  assert.doesNotMatch(system, /AUSGABE: Nur gesprochener Text|\[AKTION:/);
  const sent = JSON.stringify(v2.requests.slice(before));
  assert.match(sent, /functionResponse[\s\S]*daten/, 'tool data came back');
  if (cargo) assert.match(sent, /Kilogramm \(\d+ Pfund\)|Ladungsmanifest/);
  for (const secret of secrets) assert.ok(!sent.includes(secret), `verborgene Angabe sichtbar: ${secret}`);
  assert.ok(!v2.logs.some(line => /Wie weit sind wir|alles dabei/.test(line) && !/^VOICE_TEXT /.test(line)), 'no words in the new log lines');
  return { effect, offered, sent };
}

module.exports = { RESERVE, createIntercomV2, aptMission, v2Mission, assertMissionTurn, call, say, tick, SAMPLE };
