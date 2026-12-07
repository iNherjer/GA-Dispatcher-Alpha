'use strict';

// electron-builder afterPack hook: fails the build when app.asar misses a
// runtime dependency. Desktop 1.7.4 and 1.7.7-1.7.9 were built from a worktree
// whose node_modules was a symlink; electron-builder then packed only
// electron-updater and semver, and the installed app died at start with
// "Cannot find module 'fs-extra'" (and could no longer update itself).

const fs = require('node:fs');
const path = require('node:path');

function findPackageDir(name, fromDir) {
  let dir = fromDir;
  for (;;) {
    const candidate = path.join(dir, 'node_modules', name);
    if (fs.existsSync(path.join(candidate, 'package.json'))) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

// Every package the app needs at runtime: production dependencies of
// package.json, followed recursively (optional dependencies only if installed).
function runtimeDependencies(projectDir) {
  const found = new Set();
  const missing = [];
  const queue = [{ dir: projectDir, optional: false }];
  const seenDirs = new Set();
  while (queue.length) {
    const { dir } = queue.shift();
    const real = fs.realpathSync(dir);
    if (seenDirs.has(real)) continue;
    seenDirs.add(real);
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    const deps = [
      ...Object.keys(pkg.dependencies || {}).map(name => ({ name, optional: false })),
      ...Object.keys(pkg.optionalDependencies || {}).map(name => ({ name, optional: true }))
    ];
    for (const dep of deps) {
      const depDir = findPackageDir(dep.name, dir);
      if (!depDir) {
        if (!dep.optional) missing.push(`${dep.name} (needed by ${pkg.name || dir})`);
        continue;
      }
      found.add(dep.name);
      queue.push({ dir: depDir });
    }
  }
  return { names: [...found].sort(), missing };
}

function packedPackageNames(asarPath) {
  const asar = require('@electron/asar');
  const names = new Set();
  for (const entry of asar.listPackage(asarPath)) {
    const match = /(?:^|[\\/])node_modules[\\/]((?:@[^\\/]+[\\/])?[^\\/]+)[\\/]package\.json$/.exec(entry);
    if (match) names.add(match[1].replace(/\\/g, '/'));
  }
  return names;
}

function verifyPackedDependencies({ projectDir, asarPath }) {
  const { names, missing } = runtimeDependencies(projectDir);
  if (missing.length) {
    throw new Error(`Runtime dependencies are not installed: ${missing.join(', ')}. Run npm ci first.`);
  }
  const packed = packedPackageNames(asarPath);
  const absent = names.filter(name => !packed.has(name));
  if (absent.length) {
    throw new Error(`app.asar misses runtime dependencies: ${absent.join(', ')}. `
      + 'Do not symlink node_modules into a build worktree; copy it (cp -cR) or run npm ci there.');
  }
  return names;
}

async function afterPack(context) {
  const projectDir = context.packager.info.projectDir;
  const resourcesDir = context.electronPlatformName === 'darwin'
    ? path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`, 'Contents', 'Resources')
    : path.join(context.appOutDir, 'resources');
  const names = verifyPackedDependencies({ projectDir, asarPath: path.join(resourcesDir, 'app.asar') });
  console.log(`  • packed runtime dependencies verified  count=${names.length}`);
}

module.exports = afterPack;
module.exports.default = afterPack;
module.exports.verifyPackedDependencies = verifyPackedDependencies;
module.exports.runtimeDependencies = runtimeDependencies;
