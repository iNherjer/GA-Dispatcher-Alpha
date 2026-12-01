// Several sources for the same map data, started one after the other without giving up the earlier ones.
// A slow server keeps its time while the faster substitute already runs; a better answer that comes
// late still replaces the substitute (onBetter). Who needs the data decides how long to wait (need).
(function (root) {
'use strict';
const hasTimers = () => typeof setTimeout === 'function';
// sources: [{ name, level, delayMs, run(signal) }] – level 0 is the full answer, higher levels are substitutes.
// A source starts after delayMs or as soon as every source before it has failed. null/throw = failed.
function open(sources, { onBetter = null } = {}) {
  const openedAt = Date.now(), rows = sources.map(s => ({ ...s, state: 'waiting' })), waiters = new Set();
  const trace = rows.map(r => ({ name: r.name, status: 'waiting', startMs: null, ms: null }));
  let best = null, delivered = null, done = false, settle;
  const finished = new Promise(resolve => { settle = resolve; });
  const wake = () => { for (const w of [...waiters]) w(); };
  const finish = () => {
    if (done) return;
    done = true;
    rows.forEach((r, i) => { clearTimer(r); if (r.state !== 'waiting' && r.state !== 'running') return; trace[i].status = r.state === 'running' ? 'not-needed' : 'not-asked'; r.state = 'ended'; try { r.controller?.abort(); } catch (_) {} });
    wake(); settle(best ? best.value : null);
  };
  function clearTimer(r) { if (r.timer && typeof clearTimeout === 'function') clearTimeout(r.timer); r.timer = null; }
  function failover() {
    const next = rows.findIndex(r => r.state === 'waiting');
    if (next >= 0 && !rows.some(r => r.state === 'running')) start(next);
    else if (next < 0 && !rows.some(r => r.state === 'running')) finish();
  }
  function start(i) {
    const row = rows[i];
    if (done || row.state !== 'waiting') return;
    clearTimer(row); row.state = 'running'; trace[i].status = 'running'; trace[i].startMs = Date.now() - openedAt;
    row.controller = typeof AbortController === 'function' ? new AbortController() : null;
    let answer;
    try { answer = Promise.resolve(row.run(row.controller?.signal)); } catch (error) { answer = Promise.reject(error); }
    answer.catch(() => null).then(value => {
      trace[i].ms = Date.now() - openedAt - trace[i].startMs;
      if (done) return;
      row.state = 'ended'; trace[i].status = value == null ? 'failed' : 'ok';
      if (value == null) return failover();
      if (!best || row.level < best.level) {
        best = { value, level: row.level, name: row.name };
        if (delivered && row.level < delivered.level) { const late = best; delivered = best; trace[i].late = true; try { onBetter?.(late.value, late.name); } catch (_) {} }
      }
      if (best.level === 0) return finish();
      wake(); failover();
    });
  }
  // Waits for the full answer. With only a substitute at hand it stops waiting once the request is
  // minAgeMs old and at least minWaitMs passed here; with nothing at hand it waits for the first answer.
  async function need({ minAgeMs = 0, minWaitMs = 0 } = {}) {
    const until = Math.max(openedAt + minAgeMs, Date.now() + minWaitMs);
    while (!done && !(best && Date.now() >= until)) {
      await new Promise(resolve => {
        let timer = null;
        const go = () => { waiters.delete(go); if (timer) clearTimeout(timer); resolve(); };
        waiters.add(go);
        if (best && hasTimers()) timer = setTimeout(go, Math.max(1, until - Date.now()));
      });
    }
    if (best && (!delivered || best.level < delivered.level)) delivered = best;
    return best ? best.value : null;
  }
  if (!rows.length) finish();
  else {
    rows.forEach((r, i) => { if (i && hasTimers()) r.timer = setTimeout(() => start(i), Math.max(0, r.delayMs || 0)); });
    start(0);
  }
  return { need, finished, trace, openedAt, isDone: () => done, name: () => best?.name || '', level: () => (best ? best.level : null) };
}
const api = { open };
root.MissionSourceRace = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
