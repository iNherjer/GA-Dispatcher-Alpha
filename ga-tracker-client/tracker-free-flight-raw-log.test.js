const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createFreeFlightRuntime } = require('./tracker-free-flight-runtime.js');
const { createFreeFlightRawLog } = require('./tracker-free-flight-raw-log.js');

const T0 = 1790000000000;
function samples(phases, t0 = T0) {
  const out = []; let t = t0, lat = 48, alt = 1500;
  for (const p of phases) for (let i = 0; i < p.sec * 2; i += 1) {
    t += 500; lat += (p.gs * 0.514444 / 2) / 111195; alt = p.ground ? 1500 : alt + (p.vs || 0) / 120;
    out.push({ observedAt: t, lat, lon: 9, altFt: alt, aglFt: alt - 1500, gsKts: p.gs, onGround: !!p.ground, vsFpm: p.vs || 0,
      bankDeg: 12.3, gForce: 1.07, touchdownFpm: 0, simPaused: !!p.paused });
  }
  return out;
}
const taxi = [{ sec: 30, gs: 15, ground: true }, { sec: 20, gs: 55, ground: true }];
const flown = samples([...taxi, { sec: 300, gs: 85, vs: 500 }]);
const extras = { hdg: 211, windKts: 14.2, windDeg: 250, turbulencePct: 7, inCloud: false };
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ff-raw-'));
const runtime = (directory = temp(), extra = {}) => ({ directory, rt: createFreeFlightRuntime({ directory, backfill: false, ...extra }) });
const rawFiles = directory => fs.readdirSync(directory).filter(name => /^free-\d+\.jsonl$/.test(name));
const rows = (directory, name) => fs.readFileSync(path.join(directory, name), 'utf8').trim().split('\n').map(line => JSON.parse(line));

test('a free flight leaves a 2 Hz raw file named like its logbook entry', async () => {
  const { rt, directory } = runtime();
  flown.forEach(s => rt.observe(s, extras));
  const entry = rt.simClosed();
  await rt.rawLog.idle();
  assert.deepEqual(rawFiles(directory), [`${entry.runId}.jsonl`]);
  const [head, ...data] = rows(directory, `${entry.runId}.jsonl`);
  assert.equal(head.type, 'run_started');
  assert.ok(data.length > 680 && data.every(row => row.type === 'telemetry'));
  data.slice(1).forEach((row, i) => assert.equal(row.sample.observedAt - data[i].sample.observedAt, 500));
  const { sample } = data.at(-1);
  assert.deepEqual([sample.bankDeg, sample.gForce, sample.vsFpm, sample.hdg, sample.windKts, sample.turbulencePct], [12.3, 1.07, 500, 211, 14.2, 7]);
  // The logbook entry stays as small as before.
  assert.equal(JSON.stringify(rt.store.getTrack(entry.runId)).includes('bankDeg'), false);
});

test('discarded flights leave no raw file: taxi only, mission start', async () => {
  let mission = false;
  const { rt, directory } = runtime(undefined, { isMissionActive: () => mission });
  samples(taxi).forEach(s => rt.observe(s));
  await rt.rawLog.idle();
  assert.equal(rawFiles(directory).length, 1);
  rt.simClosed();
  await rt.rawLog.idle();
  assert.deepEqual(rawFiles(directory), []);
  flown.forEach(s => rt.observe({ ...s, observedAt: s.observedAt + 1e6 }));
  mission = true;
  rt.observe({ ...flown.at(-1), observedAt: flown.at(-1).observedAt + 1e6 + 500 });
  await rt.rawLog.idle();
  assert.deepEqual(rawFiles(directory), []);
});

test('tracker exit writes the last values synchronously', async () => {
  const { rt, directory } = runtime();
  flown.forEach(s => rt.observe(s));
  await rt.rawLog.idle();
  const entry = rt.shutdown();
  const data = rows(directory, `${entry.runId}.jsonl`);
  assert.equal(data.at(-1).sample.observedAt, flown.at(-1).observedAt);
});

test('a tracker restart in flight continues the same file', async () => {
  const a = runtime();
  flown.slice(0, 500).forEach(s => a.rt.observe(s));
  await a.rt.rawLog.idle(); await a.rt.store.journal.idle();
  const { rt, directory } = runtime(a.directory);
  assert.equal(rt.start().status, 'suspended');
  flown.slice(500).forEach(s => rt.observe(s));
  const entry = rt.simClosed();
  await rt.rawLog.idle();
  assert.deepEqual(rawFiles(directory), [`${entry.runId}.jsonl`]);
  const data = rows(directory, `${entry.runId}.jsonl`);
  assert.equal(data.filter(row => row.type === 'run_started').length, 1);
  assert.equal(data.at(-1).sample.observedAt, flown.at(-1).observedAt);
});

test('only the first and last value of a pause are kept', async () => {
  const { rt, directory } = runtime();
  const all = samples([...taxi, { sec: 60, gs: 85, vs: 500 }, { sec: 600, gs: 0, paused: true }, { sec: 60, gs: 85 }]);
  all.forEach(s => rt.observe(s));
  const entry = rt.simClosed();
  await rt.rawLog.idle();
  const paused = rows(directory, `${entry.runId}.jsonl`).filter(row => row.sample?.simPaused);
  assert.equal(paused.length, 2);
  assert.equal(paused[1].sample.observedAt - paused[0].sample.observedAt, 599500);
});

test('old raw files are pruned, other files stay, the sample limit holds', async () => {
  const directory = temp();
  for (const name of ['free-1.jsonl', 'free-20.jsonl', 'free-3.jsonl', 'free-flight-active.jsonl', 'mission-a--b.jsonl']) fs.writeFileSync(path.join(directory, name), '');
  const raw = createFreeFlightRawLog({ directory, maxFiles: 2, maxSamples: 5 });
  for (let i = 0; i < 50; i += 1) raw.record(100, { observedAt: 100 + i });
  raw.end(true);
  await raw.idle();
  assert.deepEqual(fs.readdirSync(directory).sort(), ['free-100.jsonl', 'free-20.jsonl', 'free-flight-active.jsonl', 'mission-a--b.jsonl']);
  assert.equal(rows(directory, 'free-100.jsonl').length, 6);
});

test('a write error is logged once and never reaches the flight', async () => {
  const lines = [], directory = temp();
  const { rt } = runtime(directory, { log: line => lines.push(line),
    rawLog: createFreeFlightRawLog({ directory: path.join(directory, 'tracks', 'x.txt'), log: line => lines.push(line) }) });
  fs.writeFileSync(path.join(directory, 'tracks', 'x.txt'), '');
  flown.forEach(s => rt.observe(s));
  assert.equal(rt.simClosed().endReason, 'sim-closed');
  await rt.rawLog.idle();
  assert.equal(lines.filter(line => line.startsWith('FREE_FLIGHT_RAW_ERROR')).length, 1);
});

test('the test flight player reads raw files and cuts pauses out', async () => {
  const { rt, directory } = runtime();
  samples([...taxi, { sec: 60, gs: 85, vs: 500 }, { sec: 600, gs: 0, paused: true }, { sec: 60, gs: 85 }]).forEach(s => rt.observe(s, extras));
  rt.simClosed();
  await rt.rawLog.idle();
  const { fluegeAus, lies } = require('./teststand/probeflug/abspielen.js');
  const fluege = fluegeAus(directory, { lat: 48, lon: 9 });
  assert.deepEqual(Object.keys(fluege), ['protokoll-01']);
  const { punkte } = lies(fluege['protokoll-01'].flug.datei);
  assert.ok(punkte.at(-1).t > 160 && punkte.at(-1).t < 172);
  assert.equal(punkte.at(-1).wind, 14.2);
  assert.ok(punkte.at(-1).y > 5000);
});
