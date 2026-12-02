// Reads the AviationWeather CSV cache. Only station and position are read per line; the rest of a line is read
// when a query hits it (the free plan allows very little computing time per run).
const num = text => text === undefined || text === '' || !Number.isFinite(Number(text)) ? null : Number(text);

export function buildIndex(csv) {
    const start = csv.indexOf('raw_text,');
    if (start < 0) throw new Error('metar_header_missing');
    let pos = csv.indexOf('\n', start);
    const header = csv.slice(start, pos < 0 ? csv.length : pos).trim().split(',');
    if (header[1] !== 'station_id' || header[3] !== 'latitude' || header[4] !== 'longitude') throw new Error('metar_columns_changed');
    const ids = [], lats = [], lons = [], starts = [], ends = [];
    while (pos >= 0 && pos < csv.length - 1) {
        const from = pos + 1;
        pos = csv.indexOf('\n', from);
        const end = pos < 0 ? csv.length : pos;
        const a = csv[from] === '"' ? csv.indexOf('",', from + 1) + 1 : csv.indexOf(',', from);
        if (a <= 0 || a >= end) continue;
        const b = csv.indexOf(',', a + 1), c = csv.indexOf(',', b + 1), d = csv.indexOf(',', c + 1), e = csv.indexOf(',', d + 1);
        if (b < 0 || c < 0 || d < 0 || e < 0 || e > end || d === c + 1 || e === d + 1) continue;
        const lat = +csv.slice(c + 1, d), lon = +csv.slice(d + 1, e);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        ids.push(csv.slice(a + 1, b)); lats.push(lat); lons.push(lon); starts.push(from); ends.push(end);
    }
    return { csv, header, ids, lats, lons, starts, ends };
}

function splitLine(line) {
    if (!line.includes('"')) return line.split(',');
    return [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(m => m[1] !== undefined ? m[1].replace(/""/g, '"') : m[2]);
}

// Same field names as the AviationWeather JSON API, so the apps read both alike.
export function rowAt(index, i) {
    const cells = splitLine(index.csv.slice(index.starts[i], index.ends[i]).trim());
    const cell = name => cells[index.header.indexOf(name)];
    const clouds = [];
    index.header.forEach((name, k) => {
        if (name === 'sky_cover' && cells[k]) clouds.push({ cover: cells[k], base: num(cells[k + 1]) });
    });
    const observed = Date.parse(cell('observation_time'));
    const text = name => { const value = cell(name); return value && value !== 'null' ? value : null; };
    // The file writes 0 for a variable wind; only the report itself tells (01.12.2026, against the JSON API).
    const wdir = /\bVRB\d{2,3}(G\d{2,3})?(KT|MPS|KMH)\b/.test(cell('raw_text') || '') ? 'VRB' : cell('wind_dir_degrees');
    const raw = cell('raw_text') || '';
    // QNH as the API gives it: whole hPa from Q, otherwise converted from inches.
    const q = raw.match(/\bQ(\d{4})\b/), inHg = num(cell('altim_in_hg'));
    const altim = q ? Number(q[1]) : inHg !== null ? Math.round(inHg * 338.639) / 10 : null;
    // The file writes 0 when a report has no visibility at all; the API leaves it empty.
    const visibText = text('visibility_statute_mi');
    const visib = visibText !== null && Number(visibText) === 0 && !/\s(0000|0SM|M1\/4SM)\s/.test(` ${raw} `) ? null : visibText;
    // Summary cover like the API: the densest layer, VV as OVX, otherwise the clear-sky code.
    const rank = ['FEW', 'SCT', 'BKN', 'OVC', 'OVX'];
    let cover = clouds.reduce((best, layer) => rank.indexOf(layer.cover) > rank.indexOf(best) ? layer.cover : best, null)
        || clouds.find(layer => /^(CAVOK|CLR|SKC|NSC|NCD)$/.test(layer.cover))?.cover
        || (/\sVV(\d{3}|\/\/\/)\s/.test(` ${raw} `) ? 'OVX' : (` ${raw} `.match(/\s(CAVOK|CLR|SKC|NSC|NCD)\s/) || [])[1]) || null;
    if (cover === 'NSC' || cover === 'NCD') cover = 'CLR';  // as the API writes it
    // Without layers the API gives [] when the report states the sky (CAVOK, VV, NCD ...) and null when it does not.
    const cloudList = clouds.length ? clouds : cover ? [] : null;
    return { icaoId: cell('station_id'), rawOb: raw, obsTime: Number.isFinite(observed) ? observed / 1000 : null,
        reportTime: Number.isFinite(observed) ? new Date(observed).toISOString() : null, metarType: text('metar_type'),
        lat: num(cell('latitude')), lon: num(cell('longitude')), elev: num(cell('elevation_m')),
        temp: num(cell('temp_c')), dewp: num(cell('dewpoint_c')), wdir: wdir === 'VRB' ? 'VRB' : num(wdir), wspd: num(cell('wind_speed_kt')),
        wgst: num(cell('wind_gust_kt')), visib: visib === null ? null : num(visib) ?? visib, altim, slp: num(cell('sea_level_pressure_mb')),
        wxString: text('wx_string'), vertVis: num(cell('vert_vis_ft')), cover, clouds: cloudList,
        fltCat: text('flight_category'), precip: num(cell('precip_in')) };
}

export function parseQuery(params) {
    const ids = (params.get('ids') || '').toUpperCase().split(',').filter(Boolean);
    if (ids.length) return ids.length <= 50 && ids.every(id => /^[A-Z0-9]{3,4}$/.test(id)) ? { ids } : null;
    const parts = (params.get('bbox') || '').split(',');
    const box = parts.map(Number);
    if (parts.length !== 4 || parts.some(part => !part.trim()) || !box.every(Number.isFinite)) return null;
    const [south, west, north, east] = box;
    return south <= north && west <= east && north - south <= 20 && east - west <= 40 ? { box } : null;
}

export function find(index, query, limit = 400) {
    const rows = [];
    for (let i = 0; i < index.ids.length && rows.length < limit; i++) {
        if (query.ids ? query.ids.includes(index.ids[i])
            : index.lats[i] >= query.box[0] && index.lats[i] <= query.box[2]
                && (index.lons[i] >= query.box[1] && index.lons[i] <= query.box[3]
                    || index.lons[i] + 360 <= query.box[3] || index.lons[i] - 360 >= query.box[1])) rows.push(rowAt(index, i));
    }
    return rows;
}

// The package lags behind the API by a few minutes after the :20/:50 reports (measured 02.12.2026).
// Stations whose report is older than this, or that are asked for by id and missing, are fetched once directly.
export const TOP_UP_AGE_SEC = 35 * 60;
export const TOP_UP_MAX = 40;
export function topUpIds(rows, query, nowSec, recent = () => false) {
    const have = new Set(rows.map(row => row.icaoId));
    const ids = rows.filter(row => !(Number(row.obsTime) > nowSec - TOP_UP_AGE_SEC)).map(row => row.icaoId);
    if (query.ids) ids.push(...query.ids.filter(id => !have.has(id)));
    return [...new Set(ids)].filter(id => !recent(id)).slice(0, TOP_UP_MAX);
}
// Newer direct reports replace stored ones; a station missing from the package is added when it was asked for by id.
export function mergeNewer(rows, fresh, query) {
    const byId = new Map(fresh.filter(row => row && row.icaoId && Number.isFinite(Number(row.obsTime))).map(row => [row.icaoId, row]));
    let replaced = 0;
    const out = rows.map(row => {
        const next = byId.get(row.icaoId);
        byId.delete(row.icaoId);
        if (next && Number(next.obsTime) > Number(row.obsTime || 0)) { replaced++; return next; }
        return row;
    });
    for (const row of byId.values()) if (query.ids?.includes(row.icaoId)) { out.push(row); replaced++; }
    return { rows: out, replaced };
}
