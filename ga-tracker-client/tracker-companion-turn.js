'use strict';
// Antwortzug des neuen Gesprächskerns (Umbauplan Etappe 1/2): Sprechen ist selbst eine Funktion,
// functionCallingConfig ANY zwingt jeden Zug durch die Werkzeugliste. Worte und Aktionen kommen aus
// demselben Abruf. Höchstens maxSteps Abrufe pro Zug; lesende Werkzeuge liefern Daten für den nächsten.
// Kein Inhalt geht ins Log: nur Modell, Status, Dauer, Schritt und Werkzeugnamen.

const API = 'https://generativelanguage.googleapis.com/v1beta/models/';
const SPEAK = 'sprechen';
const SPEAK_DECLARATION = Object.freeze({
    name: SPEAK,
    description: 'Das, was du jetzt laut zum Piloten sagst.',
    parameters: {type: 'object', properties: {text: {type: 'string', description: 'gesprochene Sätze'}}, required: ['text']}
});
// Probe 15.12.2026: Flash-Lite mit ANY 0,45 s p50; 3 Flash mit AUTO 0,68 s als Rückfall.
const MODELS = Object.freeze([
    Object.freeze({model: 'gemini-3.5-flash-lite', mode: 'ANY', thinking: null}),
    Object.freeze({model: 'gemini-3-flash-preview', mode: 'AUTO', thinking: 'minimal'})
]);
const NAME = /^[a-z_]{2,40}$/;

function cleanText(value) {
    return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 700) : '';
}

// One attempt with its own deadline, chained to the turn signal. Works without AbortSignal.any (node18).
async function call({fetchRemote, apiKey, entry, body, signal, timeoutMs}) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    const timer = setTimeout(abort, timeoutMs);
    if (signal?.aborted) abort();
    signal?.addEventListener('abort', abort, {once: true});
    try {
        const response = await fetchRemote(API + entry.model + ':generateContent', {
            method: 'POST',
            headers: {'Content-Type': 'application/json', 'x-goog-api-key': apiKey},
            body: JSON.stringify(body),
            signal: controller.signal
        });
        const status = Number(response?.status) || 0;
        if (!response?.ok) return {status};
        return {status, data: await response.json()};
    } catch {
        return {status: controller.signal.aborted ? (signal?.aborted ? 'aborted' : 'timeout') : 'network'};
    } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
    }
}

function requestBody({entry, system, contents, declarations}) {
    return {
        systemInstruction: {parts: [{text: system}]},
        contents,
        tools: [{functionDeclarations: [SPEAK_DECLARATION, ...declarations]}],
        toolConfig: {functionCallingConfig: {mode: entry.mode}},
        ...(entry.thinking ? {generationConfig: {thinkingConfig: {thinkingLevel: entry.thinking}}} : {})
    };
}

/**
 * tools: {declarations(): object[], run(call:{name,args}): Promise<{response:object, final?:boolean}>|{...}}
 * A tool whose result is final ends the turn when speech is already present (no extra request).
 * A tool result with speak:"..." ends the turn at once with exactly that sentence.
 * A final tool result with confirm:"..." ends the turn with that sentence when the model said nothing in that step
 * (Umbauplan §23.8: fester Bestätigungssatz statt eines weiteren Abrufs).
 * Returns {ok, text, calls, steps, model} or {ok:false, error}.
 */
async function runTurn({fetchRemote, apiKey, system, history = [], input, tools, signal, log = () => {},
    now = Date.now, models = MODELS, maxSteps = 4, attemptMs = 6000, turnMs = 11000}) {
    const started = now();
    const contents = [];
    for (const row of history) {
        if (row.user) contents.push({role: 'user', parts: [{text: row.user}]});
        if (row.model) contents.push({role: 'model', parts: [{text: row.model}]});
    }
    contents.push({role: 'user', parts: [{text: input}]});
    const calls = [];
    let entryIndex = 0, text = '', filler = '';
    for (let step = 1; step <= maxSteps; step++) {
        let result, entry;
        // Model fallback only for the request itself; the conversation contents stay identical.
        while (entryIndex < models.length) {
            entry = models[entryIndex];
            const left = turnMs - (now() - started);
            if (left < 800 || signal?.aborted) return {ok: false, error: signal?.aborted ? 'aborted' : 'deadline', calls, steps: step - 1};
            const t0 = now();
            // Letzter Schritt: nur noch sprechen. Das Modell sagt ehrlich, was es gefunden hat oder was nicht
            // ging, statt weiter zwischen Werkzeugen zu pendeln (Feldtest v715: Funkliste/Standby im Kreis).
            const last = step === maxSteps;
            // Ohne Werkzeuge darf das Modell nichts mehr zusagen (Feldtest v717: „ich such das mal raus“, dann nichts).
            if (last && step > 1) contents[contents.length - 1] = {role: 'user', parts: [...contents[contents.length - 1].parts,
                {text: 'In diesem Zug kannst du nichts mehr nachsehen oder einstellen. Sag knapp, was du gefunden hast oder was nicht ging.'}]};
            result = await call({fetchRemote, apiKey, entry, signal, timeoutMs: Math.min(attemptMs, left),
                body: requestBody({entry, system, contents, declarations: last ? [] : tools.declarations()})});
            log(`COMPANION_API CORE_TURN model=${entry.model} status=${result.status} ms=${Math.max(0, now() - t0)} step=${step}`);
            if (result.data) break;
            if (result.status === 'aborted') return {ok: false, error: 'aborted', calls, steps: step - 1};
            entryIndex++;
        }
        if (!result?.data) return {ok: false, error: 'unavailable', calls, steps: step - 1};
        const parts = Array.isArray(result.data?.candidates?.[0]?.content?.parts) ? result.data.candidates[0].content.parts : [];
        const functionCalls = parts.filter(part => part?.functionCall && NAME.test(String(part.functionCall.name || '')))
            .map(part => ({name: part.functionCall.name, args: part.functionCall.args && typeof part.functionCall.args === 'object' ? part.functionCall.args : {}}));
        const spoken = functionCalls.filter(fc => fc.name === SPEAK).map(fc => cleanText(fc.args.text)).filter(Boolean).join(' ')
            || parts.filter(part => typeof part?.text === 'string' && !part.thought).map(part => cleanText(part.text)).filter(Boolean).join(' ');
        const actions = functionCalls.filter(fc => fc.name !== SPEAK);
        if (!actions.length) {
            if (!spoken) return {ok: false, error: 'empty', calls, steps: step};
            return {ok: true, text: spoken, filler, calls, steps: step, model: entry.model};
        }
        // Responses in call order. The spoken part of this step was not played yet; say so.
        const responses = [];
        let final = true, fixed = '';
        const confirms = [];
        for (const fc of functionCalls) {
            if (fc.name === SPEAK) {
                responses.push({functionResponse: {name: SPEAK, response: {gesprochen: false}}});
                continue;
            }
            let outcome;
            try { outcome = await tools.run(fc, functionCalls); }
            catch { outcome = {response: {fehler: 'nicht verfügbar'}, final: false}; }
            if (signal?.aborted) return {ok: false, error: 'aborted', calls, steps: step};
            calls.push({name: fc.name, args: fc.args, outcome, step});
            responses.push({functionResponse: {name: fc.name, response: outcome?.response || {}}});
            if (outcome?.final !== true) final = false;
            // Ein Werkzeug kann den Satz festlegen (z. B. die Rückfrage zu einem Vorschlag): Er ersetzt
            // die Modellworte, damit nie eine Zusage gesprochen wird, die der Tracker nicht trägt.
            if (typeof outcome?.speak === 'string' && outcome.speak.trim()) fixed = cleanText(outcome.speak);
            if (typeof outcome?.confirm === 'string' && outcome.confirm.trim()) confirms.push(cleanText(outcome.confirm));
        }
        if (fixed) return {ok: true, text: fixed, filler, calls, steps: step, model: entry.model, fixed: true};
        if (spoken && final) return {ok: true, text: spoken, filler, calls, steps: step, model: entry.model};
        if (!spoken && final && confirms.length) return {ok: true, text: [...new Set(confirms)].join(' '), filler, calls, steps: step, model: entry.model, fixed: true, confirmed: true};
        if (spoken) filler = spoken;
        text = spoken;
        contents.push({role: 'model', parts});
        contents.push({role: 'user', parts: responses});
    }
    return text ? {ok: true, text, filler, calls, steps: maxSteps, model: models[entryIndex]?.model}
        : {ok: false, error: 'steps', calls, steps: maxSteps};
}

module.exports = {runTurn, MODELS, SPEAK, SPEAK_DECLARATION};
