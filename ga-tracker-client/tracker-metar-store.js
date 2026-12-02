'use strict';
// Own METAR store (worker ga-metar, tools/metar-worker/README.md). AviationWeather METAR requests ask it first;
// null means: take the direct way as before.
const STORE_URL = 'https://ga-metar.einherjer.workers.dev/metar';
const MAX_AGE_SEC = 20 * 60;

async function fetchMetarStoreRows(sourceUrl, { fetchImpl = fetch, timeoutMs = 2000, signal } = {}) {
  let source;
  try { source = new URL(String(sourceUrl)); } catch { return null; }
  if (source.origin !== 'https://aviationweather.gov' || source.pathname !== '/api/data/metar') return null;
  const ids = source.searchParams.get('ids'), bbox = source.searchParams.get('bbox');
  if (!ids && !bbox) return null;
  const abort = new AbortController(), timer = setTimeout(() => abort.abort(), timeoutMs);
  const onAbort = () => abort.abort();
  signal?.addEventListener?.('abort', onAbort, { once: true });
  try {
    const query = ids ? 'ids=' + encodeURIComponent(ids) : 'bbox=' + encodeURIComponent(bbox);
    const response = await fetchImpl(STORE_URL + '?' + query, { redirect: 'error', signal: abort.signal });
    if (!response?.ok) return null;
    const body = await response.json();
    const rows = Array.isArray(body?.rows) ? body.rows : [];
    return rows.length && Number(body.ageSec) <= MAX_AGE_SEC ? rows : null;
  } catch { return null; } finally {
    clearTimeout(timer);
    signal?.removeEventListener?.('abort', onAbort);
  }
}

module.exports = { fetchMetarStoreRows, METAR_STORE_URL: STORE_URL };
