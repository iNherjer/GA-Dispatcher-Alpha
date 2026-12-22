'use strict';
// Rundflug für den Zeitrafferflug der eigenen Bemerkungen (Umbauplan §23.13): Lahr, Kinzigtal, Triberg, Titisee,
// Freiburg, Colmar, Straßburg, Offenburg; 100 kt, ein Punkt je stepS Sekunden. Kacheln: companion-remark-tiles.json.gz.
const ROUTE = [[48.369, 7.828], [48.287, 8.170], [48.290, 8.345], [48.131, 8.235], [47.900, 8.155], [47.997, 7.853],
    [48.079, 7.359], [48.320, 7.560], [48.583, 7.745], [48.473, 7.945], [48.369, 7.828]].map(([lat, lon]) => ({lat, lon}));
const GS_KTS = 100;
// Strecke für den Landschaftswechsel (§23.14): Ludwigsburg, Stuttgart, Filder, Schönbuch, Alb, längs über den Bodensee, Schweizer
// Grenze, Gäbris, Säntis. groundFt: grobe Geländehöhe, dazwischen geradlinig. Flächen und Grenzen: companion-landscape-tiles.json.gz.
const SCENERY_ROUTE = [[48.92, 9.20, 900], [48.79, 9.19, 900], [48.69, 9.17, 1300], [48.55, 9.05, 1500], [48.10, 9.10, 2100], [47.72, 9.20, 1300],
    [47.55, 9.50, 1300], [47.48, 9.487, 1310], [47.40, 9.47, 4100], [47.25, 9.34, 8200]]
    .map(([lat, lon, groundFt]) => ({lat, lon, groundFt}));

function track(route = ROUTE, stepS = 1) {
    const step = GS_KTS * 1852 / 3600 * stepS, points = [];
    let carry = 0;
    for (let i = 1; i < route.length; i++) {
        const a = route[i - 1], b = route[i], k = Math.cos(a.lat * Math.PI / 180);
        const dx = (b.lon - a.lon) * 111320 * k, dy = (b.lat - a.lat) * 111320, length = Math.hypot(dx, dy);
        const hdg = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
        let d = carry;
        for (; d < length; d += step) points.push({lat: a.lat + (b.lat - a.lat) * d / length, lon: a.lon + (b.lon - a.lon) * d / length, hdg,
            ...(a.groundFt === undefined ? {} : {groundFt: a.groundFt + (b.groundFt - a.groundFt) * d / length})});
        carry = d - length;
    }
    return points;
}
module.exports = {ROUTE, SCENERY_ROUTE, GS_KTS, track};
