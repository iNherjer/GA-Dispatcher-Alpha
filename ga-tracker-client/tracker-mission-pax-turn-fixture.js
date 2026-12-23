'use strict';
// Testhilfe für den Missions-Intercom v2 (Umbauplan §26, M1): echte Stimme, echter Voice-Service und echter
// Antwortzug über einem echten Missionslauf; nur Gemini und die Sprachausgabe sind Attrappen.
const assert = require('node:assert/strict');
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

/** script: je Gemini-Schritt eine Liste Aufrufe oder eine Funktion(body, url, options) => Response. */
function createIntercomV2({ script = [], language = 'de', plain = 'Rückfallantwort ohne Werkzeuge.', turnOptions = {}, serviceOptions = {}, boardingOptions = {} } = {}) {
  const requests = [], logs = [], decisions = [], requestedPlain = [];
  const v2 = { script, requests, logs, decisions, requestedPlain, runtime: null, handler: null, service: null, turn: null, call, say };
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
    v2.turn = createMissionPaxTurn({ authorityManager: manager, radioList: RADIO, log: line => logs.push(line), ...turnOptions });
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

/** Standardprüfung je Missionsart: eine Frage mit Blick auf Auftrag und Ladung, Antwort im Verlauf, nichts Verborgenes sichtbar. */
async function assertMissionTurn(v2, intent, { secrets = [], cargo = true } = {}) {
  v2.script.push([call('auftrag_ansehen'), ...(cargo ? [call('ladung_ansehen')] : [])], [say('Schau ich gern, alles dabei.')]);
  const before = v2.requests.length;
  const asked = await intent('pax_free_question', { text: 'Wie weit sind wir und was haben wir dabei?' });
  assert.equal(asked.ok, true, JSON.stringify(asked));
  await v2.settled();
  const effect = v2.effects().at(-1);
  assert.equal(effect.status, 'completed');
  assert.equal(effect.payload.paxActions, undefined);
  assert.equal(effect.payload.taskProbe, undefined);
  assert.deepEqual(Object.keys(effect.payload.paxTurn).sort(), ['at', 'watch', 'watching'], 'only the marker, no mission data in the checkpoint');
  assert.equal(v2.requests.length, before + 2, v2.logs.join('\n'));
  assert.equal(v2.answers().at(-1).answer, 'Schau ich gern, alles dabei.');
  const offered = v2.offered(before);
  for (const name of ['tank_ansehen', 'wetter_ansehen', 'funkliste_ansehen', 'naechste_plaetze', 'position_bestimmen', 'verkehr_ansehen', 'auftrag_ansehen', 'merken', 'aufgabe', ...(cargo ? ['ladung_ansehen'] : [])]) assert.ok(offered.includes(name), `${name} fehlt: ${offered}`);
  const system = v2.system(before);
  assert.ok(system.startsWith('Du bist Passagier in einem Kleinflugzeug'));
  assert.doesNotMatch(system, /AUSGABE: Nur gesprochener Text|\[AKTION:/);
  const sent = JSON.stringify(v2.requests.slice(before));
  assert.match(sent, /functionResponse[\s\S]*daten/, 'tool data came back');
  if (cargo) assert.match(sent, /Kilogramm \(\d+ Pfund\)|Ladungsmanifest/);
  for (const secret of secrets) assert.ok(!sent.includes(secret), `verborgene Angabe sichtbar: ${secret}`);
  assert.ok(!v2.logs.some(line => /Wie weit sind wir|alles dabei/.test(line) && !/^VOICE_TEXT /.test(line)), 'no words in the new log lines');
  return { effect, offered, sent };
}

module.exports = { createIntercomV2, assertMissionTurn, call, say, tick, SAMPLE };
