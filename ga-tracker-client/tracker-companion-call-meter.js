'use strict';
// Abrufzähler des Freiflug-Passagiers (Codex-Audit v728, Umbauplan §23.1): zählt Gemini-Abrufe je Modell und Flug,
// ohne Inhalte. Zum Flugende (oder Sim-Ende) eine Logzeile, danach beginnt der Zähler neu. Grundlage für die
// Modellwahl (§23.3). Andere Adressen zählen nicht.

const MODEL = /^https:\/\/generativelanguage\.googleapis\.com\/[^/]+\/models\/([A-Za-z0-9.-]{1,60}):/;

function createCallMeter({log = () => {}} = {}) {
    let counts = new Map();
    const report = line => { try { log(line); } catch { /* Diagnose darf nichts stören. */ } };
    function count(url) {
        const match = MODEL.exec(String(url || ''));
        if (match) counts.set(match[1], (counts.get(match[1]) || 0) + 1);
    }
    function wrap(fetchRemote) {
        if (typeof fetchRemote !== 'function') return fetchRemote;
        return (url, options) => { count(url); return fetchRemote(url, options); };
    }
    function flush(reason = 'flight_end') {
        if (!counts.size) return null;
        const rows = [...counts].sort((a, b) => a[0].localeCompare(b[0]));
        const total = rows.reduce((sum, [, n]) => sum + n, 0);
        counts = new Map();
        const line = `COMPANION_CALLS reason=${String(reason).replace(/[^a-z_]/g, '').slice(0, 20) || 'end'} total=${total} `
            + rows.map(([model, n]) => `${model}=${n}`).join(' ');
        report(line);
        return line;
    }
    return {wrap, count, flush, snapshot: () => Object.fromEntries(counts)};
}

module.exports = {createCallMeter};
