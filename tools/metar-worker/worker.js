import { DurableObject } from 'cloudflare:workers';
import { buildIndex, find, mergeNewer, parseQuery, topUpIds } from './metar-core.mjs';

const SOURCE = 'https://aviationweather.gov/data/cache/metars.cache.csv.gz';
const MIN_STATIONS = 2500;           // a cut or broken file never replaces a good one
const MAX_BYTES = 4 * 1024 * 1024;
const STALE_MS = 12 * 60 * 1000;     // a query then starts a refresh of its own
const RETRY_MS = 60 * 1000;
const API = 'https://aviationweather.gov/api/data/metar?format=json&ids=';
const TOP_UP_TIMEOUT_MS = 1200;   // what a query waits for the direct reports
const TOP_UP_LIMIT_MS = 10000;    // how long the direct request may run on for the next queries
const TOP_UP_REMEMBER_MS = 3 * 60 * 1000;  // one direct try per station and 3 minutes, also when nothing newer came
const CORS = { 'Access-Control-Allow-Origin': '*' };
const json = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), {
    status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache } });

async function unpack(bytes) {
    // Cloudflare may already have unpacked the file in transit.
    if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return new TextDecoder().decode(bytes);
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}

export class MetarStore extends DurableObject {
    constructor(ctx, env) {
        super(ctx, env);
        ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS store (id INTEGER PRIMARY KEY, data BLOB, meta TEXT)');
        this.index = null; this.refreshing = null; this.lastTry = 0; this.lastError = null; this.direct = new Map();
    }
    meta() {
        const row = this.ctx.storage.sql.exec('SELECT meta FROM store WHERE id = 1').toArray()[0];
        return row ? JSON.parse(row.meta) : null;
    }
    async loadIndex() {
        if (this.index) return this.index;
        const row = this.ctx.storage.sql.exec('SELECT data FROM store WHERE id = 1').toArray()[0];
        if (!row) return null;
        this.index = buildIndex(await unpack(new Uint8Array(row.data)));
        return this.index;
    }
    refresh() {
        this.refreshing ||= this.load().finally(() => { this.refreshing = null; });
        return this.refreshing;
    }
    async load() {
        this.lastTry = Date.now();
        // Cleared at the end: a pending timer keeps the object awake (and billed) after the run.
        const abort = new AbortController(), timer = setTimeout(() => abort.abort(), 20000);
        try {
            const old = this.meta();
            const response = await fetch(SOURCE, { signal: abort.signal,
                headers: { 'User-Agent': 'ga-metar/1.0', ...(old?.etag ? { 'If-None-Match': old.etag } : {}) } });
            if (response.status === 304 && old) {
                this.ctx.storage.sql.exec('UPDATE store SET meta = ? WHERE id = 1', JSON.stringify({ ...old, checkedAt: Date.now() }));
                this.lastError = null;
                return { ok: true, unchanged: true };
            }
            if (!response.ok) throw new Error('upstream_' + response.status);
            const bytes = new Uint8Array(await response.arrayBuffer());
            if (bytes.length > MAX_BYTES) throw new Error('too_large');
            const index = buildIndex(await unpack(bytes));
            if (index.ids.length < MIN_STATIONS) throw new Error('too_few_' + index.ids.length);
            const now = Date.now();
            const meta = { etag: response.headers.get('etag'), lastModified: response.headers.get('last-modified'),
                checkedAt: now, loadedAt: now, loadMs: now - this.lastTry, stations: index.ids.length, bytes: bytes.length, loads: (old?.loads || 0) + 1 };
            this.ctx.storage.sql.exec('INSERT OR REPLACE INTO store (id, data, meta) VALUES (1, ?, ?)', bytes, JSON.stringify(meta));
            this.index = index; this.lastError = null;
            return { ok: true, stations: meta.stations, loadMs: meta.loadMs };
        } catch (error) {
            this.lastError = { at: Date.now(), error: String(error?.message || error).slice(0, 160) };
            return { ok: false, ...this.lastError };
        } finally { clearTimeout(timer); }
    }
    async query(query) {
        let meta = this.meta();
        const due = !meta || Date.now() - meta.checkedAt > STALE_MS;
        if (due && Date.now() - this.lastTry > RETRY_MS) {
            const run = this.refresh();
            if (!meta) { await run; meta = this.meta(); } else this.ctx.waitUntil(run);
        }
        const index = await this.loadIndex();
        if (!index) return null;
        const found = await this.topUp(find(index, query), query);
        return { ageSec: Math.round((Date.now() - meta.checkedAt) / 1000), ...found };
    }
    async topUp(rows, query) {
        const now = Date.now();
        for (const [id, entry] of this.direct) if (!entry.pending && now - entry.at > TOP_UP_REMEMBER_MS) this.direct.delete(id);
        const ids = topUpIds(rows, query, now / 1000, id => this.direct.has(id));
        if (ids.length) {
            // The query waits at most TOP_UP_TIMEOUT_MS; a slower answer still lands for the next queries.
            for (const id of ids) this.direct.set(id, { at: now, row: null, pending: true });
            const abort = new AbortController(), timer = setTimeout(() => abort.abort(), TOP_UP_LIMIT_MS);
            const run = fetch(API + ids.join(','), { signal: abort.signal, headers: { 'User-Agent': 'ga-metar/1.0' } })
                .then(response => response.ok && response.status !== 204 ? response.json() : [])
                .catch(() => [])
                .then(fresh => {
                    const at = Date.now();
                    for (const id of ids) this.direct.set(id, { at, row: null });
                    for (const row of Array.isArray(fresh) ? fresh : []) if (row?.icaoId) this.direct.set(row.icaoId, { at, row });
                })
                .finally(() => clearTimeout(timer));
            this.ctx.waitUntil(run);
            let wait;
            await Promise.race([run, new Promise(resolve => { wait = setTimeout(resolve, TOP_UP_TIMEOUT_MS); })]);
            clearTimeout(wait);
        }
        const known = [...this.direct.values()].map(entry => entry.row).filter(Boolean);
        const merged = mergeNewer(rows, known, query);
        return { rows: merged.rows, direct: merged.replaced };
    }
    status() {
        const meta = this.meta();
        return { ...meta, ageSec: meta ? Math.round((Date.now() - meta.checkedAt) / 1000) : null, lastError: this.lastError, databaseBytes: this.ctx.storage.sql.databaseSize };
    }
}

const store = env => env.METAR_STORE.get(env.METAR_STORE.idFromName('world'));

export default {
    async scheduled(_controller, env, ctx) {
        ctx.waitUntil(store(env).refresh().then(result => console.log('METAR_REFRESH ' + JSON.stringify(result))));
    },
    async fetch(request, env) {
        if (request.method === 'OPTIONS') return new Response(null, { headers: { ...CORS, 'Access-Control-Allow-Methods': 'GET' } });
        if (request.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
        const url = new URL(request.url);
        try {
            if (url.pathname === '/status') return json(await store(env).status());
            if (url.pathname !== '/metar') return json({ error: 'not_found' }, 404);
            const query = parseQuery(url.searchParams);
            if (!query) return json({ error: 'invalid_query' }, 400);
            const result = await store(env).query(query);
            return result ? json(result, 200, 'public, max-age=30') : json({ error: 'no_data' }, 503);
        } catch (error) {
            console.log('METAR_ERROR ' + String(error?.message || error).slice(0, 160));
            return json({ error: 'failed' }, 500);
        }
    }
};
