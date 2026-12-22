'use strict';
// Verlauf der Zielvorschläge je Profil (Umbauplan §23.11, Paket H): Kennung (QID/ICAO), Art, Zeitpunkt, angenommen.
// - Dauerhaft nur mit eingeschaltetem Dateigedächtnis (fileMemory), sonst im RAM bis zum Trackerende.
// - Eigene Datei <profil>-<hash>.goals.json neben der Langzeitdatei, damit ältere Tracker diese unverändert weiter lesen.
//   Schreibweise wie tracker-companion-recall: vor jedem Schreiben neu lesen, eine Fassung von Hand gilt (gelöscht =
//   vergessen), eine unlesbare Datei wird nie überschrieben. Dateizugriffe laufen in einer Reihe im Hintergrund.
// Ins Log nur Ereignis, Status und Anzahl, keine Namen und keine Kennungen.

const fs = require('node:fs');
const path = require('node:path');
const {createHash, randomUUID} = require('node:crypto');

const SCHEMA = 'ga.companion-goals.v1';
const HOLD_MS = 14 * 24 * 60 * 60 * 1000; // so lange rückt ein Vorschlag nach hinten, linear abnehmend
const MAX = 200;

function createGoalHistory({pilotId = '', directory = null, now = Date.now, log = () => {}} = {}) {
    const report = line => { try { log(line); } catch { /* Diagnose darf nichts stören. */ } };
    const ram = new Map(); // Profil-ID -> Einträge der Profile ohne Datei
    let current = null;    // {id, fileMemory, file, owner, rows, written, broken}
    let chain = Promise.resolve();
    const queue = task => (chain = chain.then(task).catch(() => report('COMPANION_GOALS history event=task status=error')));

    // Abgelaufenes ohne Zusage hat keine Wirkung mehr und fällt weg; danach zählt die Länge.
    function trim(rows) {
        return new Map([...rows].filter(([, row]) => row.accepted || now() - row.at < HOLD_MS)
            .sort((a, b) => a[1].at - b[1].at).slice(-MAX));
    }
    function decode(ctx, raw) {
        const data = JSON.parse(raw);
        if (data?.schema !== SCHEMA || data.owner !== ctx.owner || !Array.isArray(data.goals)) throw Error('invalid_goals');
        return trim(new Map(data.goals.filter(row => typeof row?.key === 'string' && /^[A-Z0-9-]{2,16}$/.test(row.key)
            && typeof row.art === 'string' && /^[a-z]{1,20}$/.test(row.art) && Number.isFinite(row.at))
            // Zeit aus der Zukunft (verstellte Uhr) zählt ab jetzt, sonst bliebe das Ziel unbegrenzt zurückgestellt.
            .map(row => [row.key, {art: row.art, at: Math.min(row.at, now()), accepted: row.accepted === true}])));
    }
    // Datei einlesen, wenn sie nicht mehr dem zuletzt gelesenen oder geschriebenen Stand entspricht.
    async function sync(ctx) {
        let raw = null;
        try { raw = await fs.promises.readFile(ctx.file, 'utf8'); }
        catch (error) { if (error?.code !== 'ENOENT') { ctx.broken = true; report('COMPANION_GOALS history event=load status=unreadable'); return; } }
        if (raw === ctx.written) { ctx.broken = false; return; }
        try { ctx.rows = raw === null ? new Map() : decode(ctx, raw); ctx.written = raw; ctx.broken = false; }
        catch { ctx.broken = true; report('COMPANION_GOALS history event=load status=unreadable'); return; }
        report(`COMPANION_GOALS history event=load status=ok entries=${ctx.rows.size}`);
    }
    async function save(ctx) {
        const payload = JSON.stringify({schema: SCHEMA, owner: ctx.owner,
            goals: [...ctx.rows].map(([key, row]) => ({key, ...row}))}, null, 2) + '\n';
        const tmp = `${ctx.file}.${randomUUID()}.tmp`;
        try {
            await fs.promises.mkdir(path.dirname(ctx.file), {recursive: true, mode: 0o700});
            await fs.promises.writeFile(tmp, payload, {flag: 'wx', mode: 0o600});
            await fs.promises.rename(tmp, ctx.file);
            ctx.written = payload;
        } catch { report('COMPANION_GOALS history event=save status=error'); fs.promises.unlink(tmp).catch(() => {}); }
    }
    function change(ctx, apply) {
        if (!ctx) return chain;
        const update = () => { apply(ctx.rows); ctx.rows = trim(ctx.rows); if (!ctx.file) ram.set(ctx.id, ctx.rows); };
        if (!ctx.file) { update(); return chain; }
        return queue(async () => {
            await sync(ctx);
            update();
            if (!ctx.broken) await save(ctx);
        });
    }

    // Anderer Reglerwert im selben Profil ändert den Verlauf nicht; anderes Profil oder anderer Dateischalter lädt neu.
    function setProfile(profile) {
        const id = typeof profile?.id === 'string' ? profile.id : '';
        const fileMemory = profile?.fileMemory === true && !!directory && !!pilotId;
        if (current ? current.id === id && current.fileMemory === fileMemory : !id) return chain;
        const before = current;
        current = null;
        if (!id) return chain;
        const owner = createHash('sha256').update(JSON.stringify([SCHEMA, pilotId, id])).digest('hex');
        const ctx = current = {id, fileMemory, owner, written: null, broken: false,
            file: fileMemory ? path.join(directory, `${id}-${owner.slice(0, 32)}.goals.json`) : null,
            rows: ram.get(id) || new Map()};
        // Datei im selben Profil ausgeschaltet: der bekannte Verlauf gilt bis zum Trackerende im RAM weiter.
        if (!fileMemory && before?.id === id) { ctx.rows = new Map(before.rows); ram.set(id, ctx.rows); }
        if (!fileMemory) return chain;
        // Eingeschaltet: was schon im RAM lag, kommt zur Datei dazu.
        const earlier = ctx.rows;
        ram.delete(id);
        return queue(async () => {
            await sync(ctx);
            if (!earlier.size || ctx.broken) return;
            for (const [key, row] of earlier) if (!(ctx.rows.get(key)?.at > row.at)) {
                ctx.rows.set(key, {...row, accepted: row.accepted || ctx.rows.get(key)?.accepted === true});
            }
            await save(ctx);
        });
    }

    /** goals: [{key, art}], eben vorgeschlagen. Eine frühere Zusage bleibt erhalten. */
    function offered(goals) {
        const at = now();
        return goals.length ? change(current, rows => {
            for (const {key, art} of goals) rows.set(key, {art, at, accepted: rows.get(key)?.accepted === true});
        }) : chain;
    }
    function accepted(key) {
        return change(current, rows => { const row = rows.get(key); if (row) row.accepted = true; });
    }
    // 1 = eben vorgeschlagen, linear bis 0 nach 14 Tagen.
    function held(key) {
        const row = current?.rows.get(key);
        return row ? Math.min(1, Math.max(0, 1 - (now() - row.at) / HOLD_MS)) : 0;
    }
    function acceptedArts() {
        return new Set([...(current?.rows.values() || [])].filter(row => row.accepted).map(row => row.art));
    }
    return Object.freeze({setProfile, offered, accepted, held, acceptedArts, ready: () => chain});
}

module.exports = {createGoalHistory, SCHEMA, HOLD_MS, MAX};
