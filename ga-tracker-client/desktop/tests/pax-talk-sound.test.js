'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createPaxTalkSound, PRESET } = require('../ui/pax-talk-sound.js');

function fakeAudio() {
  const started = [], stopped = [];
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const node = extra => Object.assign({ connect() {}, disconnect() {} }, extra);
  class Ctx {
    constructor() { this.sampleRate = 8000; this.currentTime = 0; this.state = 'running'; this.destination = node(); this.sinks = []; this.sinkId = ''; }
    setSinkId(id) { this.sinks.push(id); this.sinkId = id; return Promise.resolve(); }
    createGain() { return node({ gain: param() }); }
    createBiquadFilter() { return node({ frequency: param(), Q: param(), type: '' }); }
    createOscillator() { return node({ frequency: param(), type: '', start: () => started.push('osc'), stop: () => stopped.push('osc') }); }
    createBufferSource() { return node({ buffer: null, loop: false, start: () => started.push('src'), stop: () => stopped.push('src') }); }
    createBuffer(ch, len) { const data = new Float32Array(len); return { duration: len / 8000, getChannelData: () => data }; }
  }
  return { Ctx, started, stopped };
}

test('intercom key sound opens once, closes with a tail and follows the voice output device', () => {
  const audio = fakeAudio();
  let ctxRef = null;
  class Ctx extends audio.Ctx { constructor() { super(); ctxRef = this; } }
  const sound = createPaxTalkSound({ AudioContext: Ctx, getOutputDeviceId: () => 'headset', random: () => 0.5 });
  sound.open(); sound.open();
  assert.equal(sound.active, true);
  assert.deepEqual(ctxRef.sinks, ['headset']);
  const afterOpen = audio.started.length;
  assert.ok(afterOpen >= 5, 'crack + noise + whine + ignition started');
  sound.close(); sound.close();
  assert.equal(sound.active, false);
  assert.ok(audio.stopped.length >= 4, 'bed sources are stopped');
  assert.ok(audio.started.length > afterOpen, 'closing crack plays');
  assert.equal(PRESET.rpm, 1000, 'Leerlauf preset chosen by the user');
});

test('without WebAudio the key sound is a silent no-op', () => {
  const sound = createPaxTalkSound({ AudioContext: null });
  sound.open(); sound.close();
  assert.equal(sound.active, false);
});
