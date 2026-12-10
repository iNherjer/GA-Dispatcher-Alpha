'use strict';
const nodeFs = require('node:fs');

// Diagnose-Log der Desktop-App selbst (Start, Fenster, Beenden, Haenger, Fehler).
// Zeilen vor dem Setzen des Pfads werden gepuffert; ab maxBytes neu begonnen.
function createDesktopLog({ fs = nodeFs, maxBytes = 512 * 1024, bufferLimit = 200, now = () => new Date() } = {}) {
  let filePath = '';
  const buffer = [];
  function append(entry) {
    try {
      if (fs.existsSync(filePath) && fs.statSync(filePath).size > maxBytes) fs.writeFileSync(filePath, '');
      fs.appendFileSync(filePath, entry);
    } catch (_) {}
  }
  function write(line) {
    const entry = `[${now().toISOString()}] ${String(line).replace(/[\r\n]+/g, ' ').slice(0, 800)}\n`;
    if (!filePath) {
      buffer.push(entry);
      if (buffer.length > bufferLimit) buffer.shift();
      return;
    }
    append(entry);
  }
  function setPath(nextPath) {
    filePath = String(nextPath || '');
    if (!filePath) return;
    for (const entry of buffer.splice(0)) append(entry);
  }
  return { write, setPath, get path() { return filePath; } };
}

// Fuehrt alle Aufraeum-Schritte parallel aus, notiert Dauer und Ergebnis je Schritt
// und gibt nach limitMs auf, damit ein einzelner haengender Schritt das Beenden
// nicht endlos blockiert.
function runShutdownSteps(steps, { limitMs = 15000, log = () => {}, clock = Date.now } = {}) {
  const startedAt = clock();
  const pending = new Set(steps.map(step => step.name));
  return new Promise((resolve) => {
    let settled = false;
    const finish = (forced) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (forced) log(`QUIT_FORCED after=${clock() - startedAt}ms pending=${[...pending].join(',') || 'none'}`);
      else log(`QUIT_STEPS_DONE after=${clock() - startedAt}ms`);
      resolve({ forced, pending: [...pending] });
    };
    const timer = setTimeout(() => finish(true), limitMs);
    timer.unref?.();
    const runs = steps.map(async (step) => {
      const stepStart = clock();
      let outcome = 'ok';
      try {
        const result = await step.run();
        if (result && result.ok === false) outcome = 'failed';
      } catch (error) {
        outcome = `error:${String(error && error.message || error).slice(0, 120)}`;
      }
      pending.delete(step.name);
      if (!settled) log(`QUIT_STEP ${step.name} ${outcome} ${clock() - stepStart}ms`);
    });
    Promise.allSettled(runs).then(() => finish(false));
  });
}

module.exports = { createDesktopLog, runShutdownSteps };
