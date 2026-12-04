(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GAPaxTalkQueue = api;
})(typeof window !== 'undefined' ? window : null, function() {
'use strict';
// Intercom-Warteschlange (User 04.12.2026): Die Taste nimmt immer auf, auch waehrend die
// vorige Frage noch erkannt wird. Fragen laufen nacheinander zum Tracker; hoechstens eine
// wartet, eine neuere ersetzt sie (mehrmaliges Druecken stapelt keine alten Fragen).
function createPaxTalkQueue(options = {}) {
  const submit = options.submit;
  const onResult = typeof options.onResult === 'function' ? options.onResult : () => {};
  const onChange = typeof options.onChange === 'function' ? options.onChange : () => {};
  let running = false, waiting = null;

  async function drain() {
    if (running) return;
    running = true;
    try {
      while (waiting !== null) {
        const item = waiting; waiting = null; onChange();
        let result;
        try { result = await submit(item); } catch (error) { result = { ok: false, error: '', thrown: true }; }
        onResult(result, { more: waiting !== null });
      }
    } finally { running = false; onChange(); }
  }

  function push(item) {
    const replaced = waiting !== null;
    waiting = item; onChange();
    drain();
    return { replaced };
  }

  return { push, get busy() { return running; }, get waiting() { return waiting !== null; } };
}
return { createPaxTalkQueue };
});
