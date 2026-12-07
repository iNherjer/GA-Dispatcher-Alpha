'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const asar = require('@electron/asar');
const pkg = require('../package.json');
const { verifyPackedDependencies, runtimeDependencies } = require('../scripts/verify-packed-dependencies.js');

const projectDir = path.join(__dirname, '..');

test('electron-builder runs the packed-dependency check after packing', () => {
  assert.equal(pkg.build.afterPack, 'scripts/verify-packed-dependencies.js');
});

test('electron-updater needs fs-extra at runtime', () => {
  const { names, missing } = runtimeDependencies(projectDir);
  assert.deepEqual(missing, []);
  assert.ok(names.includes('electron-updater'));
  assert.ok(names.includes('fs-extra'));
});

async function packAsar(modules) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'packed-deps-'));
  const src = path.join(dir, 'app');
  fs.mkdirSync(src);
  fs.writeFileSync(path.join(src, 'main.js'), '');
  for (const name of modules) {
    fs.mkdirSync(path.join(src, 'node_modules', name), { recursive: true });
    fs.writeFileSync(path.join(src, 'node_modules', name, 'package.json'), JSON.stringify({ name }));
  }
  const out = path.join(dir, 'app.asar');
  await asar.createPackage(src, out);
  return { out, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

test('an asar with only electron-updater and semver fails (Desktop 1.7.7-1.7.9)', async () => {
  const { out, cleanup } = await packAsar(['electron-updater', 'semver']);
  try {
    assert.throws(() => verifyPackedDependencies({ projectDir, asarPath: out }), /misses runtime dependencies: .*fs-extra/);
  } finally { cleanup(); }
});

test('an asar with every runtime dependency passes', async () => {
  const { out, cleanup } = await packAsar(runtimeDependencies(projectDir).names);
  try {
    assert.ok(verifyPackedDependencies({ projectDir, asarPath: out }).length >= 10);
  } finally { cleanup(); }
});
