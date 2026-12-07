'use strict';

// The SimConnect loop (connectSimConnect) is a top-level function next to
// startTracker(). A name declared only inside startTracker() is not visible
// there: the reference throws at runtime, and the telemetry read catches it
// silently. 06.12.2026: `navigationWarnings` in the airborne-only pax lookout
// branch dropped every mission sample between take-off and landing, so
// AIRBORNE never reached the mission and the landing did not count.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const babel = require('@babel/core');

const source = fs.readFileSync(path.join(__dirname, 'tracker.js'), 'utf8');

// tracker.js runs its main code inside `if (worker) {...} else { ... }`; that
// else block is the module level of the tracker process.
function moduleBlock(ast) {
  let block = null;
  babel.traverse(ast, {
    FunctionDeclaration(fnPath) {
      if (fnPath.node.id?.name !== 'connectSimConnect') return;
      block = fnPath.parentPath;
      fnPath.stop();
    }
  });
  return block;
}

function moduleFunction(block, name) {
  return block.get('body').find(statement => statement.isFunctionDeclaration() && statement.node.id?.name === name) || null;
}

test('the SimConnect loop uses no name that only startTracker() declares', () => {
  const ast = babel.parseSync(source, { sourceType: 'script', configFile: false, babelrc: false });
  const block = moduleBlock(ast);
  assert.ok(block, 'connectSimConnect found');
  const startTracker = moduleFunction(block, 'startTracker');
  const connectSimConnect = moduleFunction(block, 'connectSimConnect');
  assert.ok(startTracker && connectSimConnect, 'both functions live on the same module level');

  const startTrackerOnly = new Set(Object.keys(startTracker.scope.bindings)
    .filter(name => !block.scope.hasBinding(name)));
  assert.ok(startTrackerOnly.size > 50, 'startTracker bindings were collected');

  const leaks = new Set();
  connectSimConnect.traverse({
    ReferencedIdentifier(idPath) {
      const name = idPath.node.name;
      if (startTrackerOnly.has(name) && !idPath.scope.hasBinding(name)) {
        leaks.add(`${name} (line ${idPath.node.loc.start.line})`);
      }
    }
  });
  assert.deepEqual([...leaks], []);
});

test('a failed telemetry read is written to the debug log, not only to the console', () => {
  assert.match(source, /catch \(e\) \{\s*trackerError\("❌ Lesefehler:", e\.message\);[\s\S]{0,400}debugLog\(`TRACKER_TELEMETRY_READ_ERROR /);
});

// Same failure class anywhere in the tracker's Node files: a name that no
// scope declares throws only when its branch runs (often only in flight).
// Browser files for the EFB page share globals across scripts and are excluded.
test('tracker Node files reference no undeclared names', () => {
  const nodeGlobals = new Set([...Object.getOwnPropertyNames(globalThis), 'require', 'module', 'exports',
    '__dirname', '__filename', 'arguments', 'undefined', 'NaN', 'Infinity']);
  const files = fs.readdirSync(__dirname)
    .filter(file => /\.(c?js)$/.test(file) && !/\.test\.|^tracker-efb-|selftest/.test(file));
  assert.ok(files.length > 100, 'tracker Node files were collected');
  const findings = [];
  for (const file of files) {
    let code = fs.readFileSync(path.join(__dirname, file), 'utf8');
    if (code.startsWith('#!')) code = `//${code}`;
    const ast = babel.parseSync(code, { sourceType: 'unambiguous', configFile: false, babelrc: false,
      filename: file, parserOpts: { allowReturnOutsideFunction: true } });
    babel.traverse(ast, {
      ReferencedIdentifier(idPath) {
        const name = idPath.node.name;
        if (idPath.scope.hasBinding(name, true) || nodeGlobals.has(name)) return;
        if (idPath.parentPath.isUnaryExpression({ operator: 'typeof' })) return;
        // Guarded in the same statement: `typeof window !== 'undefined' ? window : ...`.
        const statement = idPath.getStatementParent();
        if (statement && new RegExp(`typeof\\s*\\(?\\s*${name}\\b`).test(code.slice(statement.node.start, statement.node.end))) return;
        findings.push(`${file}:${idPath.node.loc.start.line} ${name}`);
      }
    });
  }
  assert.deepEqual(findings, []);
});
