'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const farewellVoiceCore = require('../mission-farewell-voice-core.js');
const { createTrackerMissionFarewellVoice } = require('./tracker-mission-farewell-voice.js');

function activeRun(recipe = {}) {
  return {
    missionId: 'mission-farewell',
    runId: 'run-farewell',
    executionAuthority: 'tracker',
    resumeBundle: {
      executionEffectPlan: {
        schema: 'ga.mission-apt-effect-plan.v1',
        effects: {
          'voice.farewell': {
            recipe: farewellVoiceCore.createRecipe({
              missionId: 'mission-farewell',
              prompt: 'Verabschiede dich beim Piloten.',
              speaker: { name: 'Mara', role: 'Passagier', gender: 'female' },
              cueId: 'deboarding_pax',
              missionAudioKey: 'farewell:mission-farewell',
              ...recipe
            })
          }
        }
      }
    }
  };
}

function authorityContext(overrides = {}) {
  return farewellVoiceCore.createContext({
    missionId: 'mission-farewell',
    missionAudioKey: 'farewell:mission-farewell',
    key: 'farewell:mission-farewell',
    mode: 'passenger',
    baseContext: 'ROLLE: Mara (Fotografin)\nAUSGABE: Nur gesprochener Text.',
    taskDomain: 'charter',
    speaker: { name: 'Mara', role: 'Fotografin', gender: 'female', taskDomain: 'charter' },
    passenger: { role: 'Fotografin', gTolerance: 'niedrig', bankTolerance: 'niedrig' },
    aptFarewellHint: 'Wir stehen am Vorfeld; dort wartet der Abholer.',
    playCue: true,
    cueId: 'deboarding_pax',
    ...overrides
  });
}

function activeRunWithContext(context, recipe = {}) {
  const run = activeRun({ prompt: 'Veralteter Prompt aus dem Handoff.', ...recipe });
  run.resumeBundle.executionEffectPlan.effects['voice.farewell'].context = context;
  return run;
}

function request() {
  return {
    commandId: 'mfx-farewell',
    missionId: 'mission-farewell',
    runId: 'run-farewell',
    effect: { effectId: 'mfx-farewell', type: 'voice.farewell' }
  };
}

test('farewell uses one selected-device job with the App deboarding cue before TTS', async () => {
  const requests = [], spoken = [];
  let playbackWaits = 0;
  const handler = createTrackerMissionFarewellVoice({
    authorityManager: { getActiveRun: () => activeRun() },
    voiceService: {
      publicState: () => ({ configured: true }),
      request: value => requests.push(value),
      wait: async () => ({
        effectId: 'mfx-farewell',
        status: 'ready',
        audioAvailable: true,
        text: 'Danke fuers Mitnehmen.',
        speaker: { name: 'Mara', gender: 'female' },
        provider: 'gemini',
        model: 'tts',
        voiceName: 'Kore'
      }),
      waitForPlayback: async () => {
        playbackWaits += 1;
        return { status: 'completed', completed: true };
      }
    },
    getAudioPlaybackCandidates: () => 2,
    onSpoken: value => spoken.push(value)
  });
  const result = await handler.dispatch(request());
  assert.equal(result.ok, true);
  // logbook note: the spoken words reach the flight logbook
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].text, 'Danke fuers Mitnehmen.');
  assert.equal(spoken[0].speaker, 'Mara');
  assert.equal(spoken[0].runId, activeRun().runId);
  assert.equal(result.voiceOutcome.kind, 'farewell');
  assert.equal(result.voiceOutcome.text, 'Danke fuers Mitnehmen.');
  assert.equal(result.voiceStatus, 'completed');
  assert.equal(playbackWaits, 1);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].kind, 'farewell');
  assert.equal(requests[0].cue.id, 'deboarding_pax');
  assert.equal(requests[0].cue.gain, 0.38);
});

test('touchdown prewarm generates once and stays silent until Farewell dispatch', async () => {
  const requests = [];
  const activations = [];
  const jobs = new Map();
  const voiceService = {
    publicState: () => ({ configured: true }),
    get: effectId => jobs.get(effectId),
    request: value => {
      requests.push(value);
      const existing = jobs.get(value.effectId);
      if (existing) return existing;
      const job = { effectId: value.effectId, status: 'ready', audioAvailable: true, text: 'Vorbereitet.', speaker: value.speaker };
      jobs.set(value.effectId, job);
      return job;
    },
    activatePlayback: effectId => {
      activations.push(effectId);
      return { activated: true, job: jobs.get(effectId) };
    },
    wait: async effectId => jobs.get(effectId),
    waitForPlayback: async () => ({ status: 'completed', completed: true })
  };
  const handler = createTrackerMissionFarewellVoice({
    authorityManager: { getActiveRun: () => activeRun() },
    voiceService,
    getAudioPlaybackCandidates: () => 1
  });
  const dynamic = { record: { durationSec: 1200, distanceNm: 40, maxAltFt: 5000, touchdownVsFpm: -160 } };
  const prepared = handler.prepare({
    missionId: 'mission-farewell',
    runId: 'run-farewell',
    farewellDynamicContext: dynamic
  });
  assert.equal(prepared.ok, true);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].deferPlayback, true);
  assert.equal(activations.length, 0);

  const result = await handler.dispatch({ ...request(), farewellDynamicContext: dynamic });
  assert.equal(result.voiceStatus, 'completed');
  assert.equal(requests.length, 2);
  assert.equal(requests[1].effectId, requests[0].effectId);
  assert.equal(activations[0], requests[0].effectId);
});

test('direct failure text and unavailable voice remain best effort', async () => {
  const directRequests = [];
  const direct = createTrackerMissionFarewellVoice({
    authorityManager: { getActiveRun: () => activeRun({
      prompt: '',
      text: 'Der Auftrag ist heute nicht abgeschlossen.',
      playCue: false,
      audioEnabled: false
    }) },
    voiceService: {
      publicState: () => ({ configured: true }),
      request: value => directRequests.push(value),
      wait: async () => ({ status: 'ready', audioAvailable: false, text: 'Der Auftrag ist heute nicht abgeschlossen.', speaker: {} })
    }
  });
  assert.equal((await direct.dispatch(request())).voiceStatus, 'audio_disabled');
  assert.equal(directRequests[0].text, 'Der Auftrag ist heute nicht abgeschlossen.');

  const unavailable = createTrackerMissionFarewellVoice({
    authorityManager: { getActiveRun: () => activeRun() },
    voiceService: { publicState: () => ({ configured: false }) }
  });
  const result = await unavailable.dispatch(request());
  assert.equal(result.ok, true);
  assert.equal(result.voiceStatus, 'voice_not_configured');
  assert.equal(result.voiceOutcome.status, 'warning');
});

test('hosted EFB farewell is built from current tracker flight data instead of the stale handoff recipe', async () => {
  const requests = [];
  const context = authorityContext();
  const handler = createTrackerMissionFarewellVoice({
    authorityManager: { getActiveRun: () => activeRunWithContext(context) },
    voiceService: {
      publicState: () => ({ configured: true }),
      request: value => requests.push(value),
      wait: async () => ({
        status: 'ready',
        audioAvailable: true,
        text: 'Danke fuers Mitnehmen.',
        speaker: context.speaker
      })
    },
    getAudioPlaybackCandidates: () => 0
  });
  const result = await handler.dispatch({
    ...request(),
    farewellContext: context,
    farewellDynamicContext: {
      record: {
        durationSec: 1800,
        distanceNm: 82.14,
        maxAltFt: 6500,
        maxBankDeg: 31.2,
        maxGForce: 1.24,
        maxDescentFpm: -700,
        touchdownVsFpm: -180
      },
      liveWeather: { windKts: 7, windDeg: 260, visKm: 20 }
    }
  });
  assert.equal(result.ok, true);
  assert.equal(requests.length, 1);
  assert.match(requests[0].prompt, /30 min, 82\.1 NM, max 6500 ft/);
  assert.doesNotMatch(requests[0].prompt, /Veralteter Prompt/);
});

test('unsupported special farewell context fails closed and cannot fall back to a generic handoff prompt', async () => {
  let voiceRequests = 0;
  const context = authorityContext({
    supported: false,
    unsupportedReason: 'farewell_context_training_not_migrated'
  });
  const handler = createTrackerMissionFarewellVoice({
    authorityManager: { getActiveRun: () => activeRunWithContext(context) },
    voiceService: {
      publicState: () => ({ configured: true }),
      request: () => { voiceRequests += 1; }
    }
  });
  const result = await handler.dispatch({
    ...request(),
    farewellContext: context,
    farewellDynamicContext: { record: { durationSec: 1200, distanceNm: 40 } }
  });
  assert.equal(result.ok, true);
  assert.equal(result.voiceStatus, 'farewell_context_training_not_migrated');
  assert.equal(result.voiceOutcome.status, 'skipped');
  assert.equal(voiceRequests, 0);
});

test('tracker context keeps close-time App recipes from discarding the touchdown preload', async () => {
  const requests = [];
  const context = authorityContext();
  const handler = createTrackerMissionFarewellVoice({
    authorityManager: { getActiveRun: () => activeRunWithContext(context) },
    voiceService: {
      publicState: () => ({ configured: true }),
      request: value => requests.push(value),
      wait: async () => ({ status: 'ready', audioAvailable: true, text: 'App aktuell.', speaker: context.speaker })
    },
    getAudioPlaybackCandidates: () => 0
  });
  const result = await handler.dispatch({
    ...request(),
    farewellRecipe: farewellVoiceCore.createRecipe({
      missionId: 'mission-farewell',
      prompt: 'Aktueller App-Prompt.',
      speaker: context.speaker,
      audioEnabled: true
    }),
    farewellContext: context,
    farewellDynamicContext: { record: { durationSec: 1800, distanceNm: 82.14, maxAltFt: 6500 } }
  });
  assert.equal(result.ok, true);
  assert.match(requests[0].prompt, /30 min, 82\.1 NM/);
  assert.doesNotMatch(requests[0].prompt, /Aktueller App-Prompt/);
});

for (const reversed of [false, true]) test(`stale farewell preload cannot override the current delivery outcome (reverse=${reversed})`, async () => {
  const jobs = new Map();
  const cancelled = [];
  const activated = [];
  const service = {
    publicState: () => ({ configured: true }),
    get: id => jobs.get(id),
    request: value => {
      const signature = JSON.stringify({ ...value, effectId: null, deferPlayback: null });
      const prior = jobs.get(value.effectId);
      if (prior && prior.signature !== signature) throw Object.assign(new Error('changed recipe'), { code: 'effect_id_conflict' });
      if (prior) return prior;
      const job = { effectId: value.effectId, status: 'ready', audioAvailable: true,
        text: value.text || 'Danke, der Auftrag ist abgeschlossen.', signature };
      jobs.set(value.effectId, job);
      return job;
    },
    cancel: (id, reason) => cancelled.push({ id, reason }),
    activatePlayback: id => activated.push(id),
    wait: async id => jobs.get(id),
    waitForPlayback: async () => ({ status: 'completed', completed: true })
  };
  const context = authorityContext();
  const handler = createTrackerMissionFarewellVoice({
    authorityManager: { getActiveRun: () => activeRunWithContext(context) },
    voiceService: service, getAudioPlaybackCandidates: () => 1
  });
  const failed = { cargoOutcome: { failed: true, notDeliveredRequired: ['Serumpaket'] }, missionFailed: true };
  const success = { cargoOutcome: { failed: false }, missionFailed: false };
  handler.prepare({ ...request(), farewellDynamicContext: reversed ? success : failed });
  const result = await handler.dispatch({ ...request(), farewellDynamicContext: reversed ? failed : success });
  assert.equal(cancelled[0].reason, 'farewell_preload_stale');
  assert.equal(activated.length, 0, 'stale prepared audio must never be activated');
  assert.equal(result.voiceOutcome.text.includes('Die Uebergabe dieser Ladung ist noch offen: Serumpaket'), reversed);
  assert.equal(jobs.has('mfx-farewell'), true, 'fresh result is generated under the live effect ID');
});

for (const profile of [
  { taskDomain: 'sightseeing_tour', narrativeSchema: 'sightseeing-idea.v1', history: 'clubHistory' },
  { taskDomain: 'private_return', history: 'privateReturnHistory' }
]) for (const source of ['context', 'recipe']) {
  test(`${profile.taskDomain} farewell ${source} keeps restored speech history through prewarm and dispatch`, async () => {
    const speaker = { name: 'Mara', gender: 'female', taskDomain: profile.taskDomain,
      ...(profile.narrativeSchema ? { narrativeSchema: profile.narrativeSchema } : {}) };
    const recipe = { taskDomain: profile.taskDomain, speaker, audioEnabled: false };
    const active = source === 'context' ? activeRunWithContext(authorityContext(recipe)) : activeRun(recipe);
    active.state = 'active'; // publicRun carries a lifecycle string, not execution state.
    const snapshot = JSON.parse(JSON.stringify({ missionId: active.missionId, runId: active.runId, state: {
      voice: {
        [profile.history]: [{ id: 'route-story-0', text: 'Am Markt möchte ich den alten Brunnen ansehen.' }],
        [profile.history === 'clubHistory' ? 'privateReturnHistory' : 'clubHistory']:
          [{ id: 'unrelated', text: 'Dieses andere Gespräch gehört nicht dazu.' }]
      }
    } }));
    const calls = [];
    const handler = createTrackerMissionFarewellVoice({
      authorityManager: { getActiveRun: () => active, getExecutionSnapshot: () => snapshot },
      voiceService: { publicState: () => ({ configured: true }),
        request: value => { calls.push(value); return { status: 'ready' }; },
        wait: async () => ({ status: 'ready', audioAvailable: false, text: 'Danke für den Flug.', speaker }) }
    });
    assert.equal(handler.prepare(request()).sideEffect, true);
    const result = await handler.dispatch(request());
    assert.equal(result.ok, true);
    assert.equal(calls.length, 2);
    assert.equal(calls[0].deferPlayback, true);
    for (const call of calls) {
      assert.match(call.prompt, /BEREITS GESPROCHEN/);
      assert.equal(call.prompt.split('Am Markt möchte ich den alten Brunnen ansehen.').length - 1, 1);
      assert.doesNotMatch(call.prompt, /Dieses andere Gespräch/);
      assert.equal(call.speaker.name, 'Mara');
      assert.equal(call.speaker.taskDomain, profile.taskDomain);
    }
  });
}

test('ordinary farewell does not inherit specialized conversation histories', async () => {
  const calls = [];
  const handler = createTrackerMissionFarewellVoice({
    authorityManager: { getActiveRun: () => activeRun(), getExecutionSnapshot: () => ({ state: { voice: {
      clubHistory: [{ id: 'club', text: 'Unrelated sightseeing conversation.' }],
      privateReturnHistory: [{ id: 'private', text: 'Unrelated private conversation.' }]
    } } }) },
    voiceService: { publicState: () => ({ configured: true }), request: value => calls.push(value),
      wait: async () => ({ status: 'ready', audioAvailable: true, text: 'Danke.' }) }
  });
  await handler.dispatch(request());
  assert.equal(calls.length, 1);
  assert.equal(calls[0].prompt, 'Verabschiede dich beim Piloten.');
});

test('APT prewarm survives minor changes until deboarding, but not a different outcome or landing', async () => {
  const context = authorityContext();
  const touchdown = { record: { durationSec: 1200, distanceNm: 40.2, maxAltFt: 5000, maxBankDeg: 21.4, maxGForce: 1.21, landingHint: "Die Landung war ordentlich." },
    cargoOutcome: { failed: false }, liveWeather: { windKts: 8, windDeg: 250, tempC: 14 } };
  const minor = { record: { durationSec: 1260, distanceNm: 40.6, maxAltFt: 5000, maxBankDeg: 22.9, maxGForce: 1.27, landingHint: "Die Landung war ordentlich." },
    cargoOutcome: { failed: false }, liveWeather: { windKts: 11, windDeg: 260, tempC: 15 } };
  const hardLanding = { ...minor, record: { ...minor.record, landingHint: "Die Landung war hart." } };
  const failedDelivery = { ...minor, cargoOutcome: { failed: true, notDeliveredRequired: ['Koffer'] }, missionFailed: true };
  for (const [dynamic, reused] of [[minor, true], [hardLanding, false], [failedDelivery, false]]) {
    const jobs = new Map(), requests = [], cancelled = [], activated = [];
    const run = activeRunWithContext(context);
    run.executionRecipe = 'apt';
    const handler = createTrackerMissionFarewellVoice({
      authorityManager: { getActiveRun: () => run },
      voiceService: {
        publicState: () => ({ configured: true }),
        get: id => jobs.get(id),
        request: value => {
          requests.push(value);
          const signature = JSON.stringify({ ...value, effectId: null, deferPlayback: null, isPlaybackAllowed: null });
          const prior = jobs.get(value.effectId);
          if (prior && prior.signature !== signature) throw Object.assign(new Error('changed'), { code: 'effect_id_conflict' });
          if (prior) return prior;
          const job = { effectId: value.effectId, status: 'ready', audioAvailable: true, text: value.text || 'Danke fürs Mitnehmen.', signature };
          jobs.set(value.effectId, job);
          return job;
        },
        cancel: (id, reason) => cancelled.push(reason),
        activatePlayback: id => activated.push(id),
        wait: async id => jobs.get(id),
        waitForPlayback: async () => ({ status: 'completed', completed: true })
      },
      getAudioPlaybackCandidates: () => 0
    });
    assert.equal(handler.prepare({ ...request(), farewellDynamicContext: touchdown }).sideEffect, true);
    const result = await handler.dispatch({ ...request(), farewellDynamicContext: dynamic });
    assert.equal(result.ok, true);
    assert.equal(requests.length, reused ? 1 : 3, JSON.stringify(dynamic.record)); // strict: re-request, conflict, fresh job
    assert.equal(activated.length, reused ? 1 : 0);
    assert.equal(cancelled.includes('farewell_preload_stale'), !reused);
  }
});

test('SAR and fire watch farewells are not prewarmed: their end summary only exists at deboarding', async () => {
  const requests = [];
  const logs = [];
  const handler = createTrackerMissionFarewellVoice({
    authorityManager: { getActiveRun: () => activeRun() },
    voiceService: { publicState: () => ({ configured: true }), get: () => undefined, request: value => { requests.push(value); return { status: 'pending' }; } },
    log: line => logs.push(line)
  });
  const prepared = handler.prepare({ missionId: 'mission-farewell', runId: 'run-farewell',
    farewellDynamicContext: { summaryAtDeboarding: true, record: { touchdownVsFpm: -160 } } });
  assert.equal(prepared.status, 'skipped');
  assert.equal(prepared.sideEffect, false);
  assert.equal(requests.length, 0, 'no text or speech paid at touchdown');
  assert.ok(logs.some(line => line.includes('reason=summary_at_deboarding')));
});
