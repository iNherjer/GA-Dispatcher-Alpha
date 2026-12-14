'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');

// Execute the real logger declarations in their original entry-point scopes,
// without starting Windows SimConnect, authentication, HTTP or mission IPC.
function entryPoint(worker = null) {
  const source = fs.readFileSync(require.resolve('./tracker.js'), 'utf8');
  const ast = babel.parseSync(source, { sourceType: 'script' });
  const isLogger = node => node.type === 'VariableDeclaration'
    && node.declarations.some(d => ['debugLog', 'environmentDiagnostics'].includes(d.id.name));
  const branch = ast.program.body.find(node => node.type === 'IfStatement'
    && source.slice(node.test.start, node.test.end).includes('--companion-planner'));
  assert.ok(branch, 'entry point retains a separate companion planner');
  const mission = branch.alternate;
  assert.ok(mission.type === 'IfStatement' && source.slice(mission.test.start, mission.test.end).includes('--mission-worker'),
    'entry point retains a separate mission-worker branch');
  mission.alternate.body = mission.alternate.body.filter(isLogger);
  mission.alternate.body.push(...babel.parseSync(`
    environmentDiagnostics.observe({observedAt:1000,simAbsoluteTimeSeconds:100000});
    environmentDiagnostics.observe({observedAt:2000,simAbsoluteTimeSeconds:110000});
  `).program.body);
  ast.program.body = ast.program.body.filter(node => isLogger(node) || node === branch);
  const rows = [], systemRows = [], loaded = [];
  vm.runInNewContext(babel.transformFromAstSync(ast, null, {configFile:false, babelrc:false}).code, {
    process: {argv: worker ? [worker] : [], send: worker ? () => {} : undefined},
    require(name) {
      loaded.push(name);
      if (name === './tracker-companion-planner.js') return {runWorker() {}};
      if (name === './tracker-mission-worker.js') return {runMissionWorker() {}};
      return require(name);
    },
    writeDebugLog(line) {rows.push(line); return true;},
    missionTestLog: {recordSystemLine(line) {systemRows.push(line);}}
  });
  return {rows, systemRows, loaded};
}

test('entry-point environment diagnostics reach both logs without aborting telemetry', () => {
  const {rows, systemRows} = entryPoint();
  assert.equal(rows.length, 3);
  assert.match(rows[0], /SIM_ENV_PRESET/);
  assert.match(rows[1], /SIM_ENV_TIME.*initial/);
  assert.match(rows[2], /SIM_ENV_TIME.*jump/);
  assert.deepEqual(systemRows, rows);
});

test('mission-worker entry point does not initialize main-process diagnostics', () => {
  const {rows, loaded} = entryPoint('--mission-worker');
  assert.deepEqual(rows, []);
  assert.deepEqual(loaded, ['./tracker-mission-worker.js']);
});

test('companion planner starts without mission or main-process diagnostics', () => {
  const {rows, loaded} = entryPoint('--companion-planner');
  assert.deepEqual(rows, []);
  assert.deepEqual(loaded, ['./tracker-companion-planner.js']);
});

test('a companion setup failure falls back to the mission intercom and keeps the EFB server', () => {
  const source = fs.readFileSync(require.resolve('./tracker.js'), 'utf8');
  const setup = source.indexOf("trackerCompanion = require('./tracker-companion-intercom').createCompanionIntercom(");
  const server = source.indexOf('_efbHttpServer = createTrackerEfbHttpServer(');
  assert.ok(setup > 0 && server > setup);
  const block = source.slice(setup, server);
  assert.match(block, /\} catch \(error\) \{\s*trackerCompanion = null;/);
  assert.match(block, /createPaxSpeech\(missionSpeechOptions\)/);
  assert.match(source, /paxSpeech: paxSpeechHandler,/);
  assert.doesNotMatch(source, /paxSpeech: trackerCompanion\.handle/);
});
