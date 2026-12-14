'use strict';
// Read only structured landing diagnostics. Never echo unrelated log lines.
function landingReport(text) {
  const rows = new Map();
  const number = value => Number.isFinite(value) ? value : null;
  const code = value => typeof value === 'string' && /^[a-z-]{1,24}$/.test(value) ? value : 'unknown';
  for (const line of text.split(/\r?\n/)) {
    const match = /^(?:\[[^\]]+\] )?LANDING_SAMPLE (\{.*\})$/.exec(line);
    if (!match) continue;
    let e;
    try { e = JSON.parse(match[1]); } catch { continue; }
    if (!Number.isSafeInteger(e.at) || e.at <= 0 || e.at > 8640000000000000) continue;
    if (e.event === 'contact') {
      rows.set(e.at, { UTC: new Date(e.at).toISOString(), Kontakt: number(e.index), AbstandMs: number(e.gapMs),
        PositionMs: null, DistanzM: null, RateMs: null, ftMin: null, Bahn: null, QuerM: null,
        AbAnfangM: null, BreiteM: null, LängeM: null, Fehlt: null });
    }
    const row = rows.get(e.at);
    if (!row) continue;
    if (e.event === 'position') {
      row.PositionMs = number(e.delayMs);
      row.DistanzM = number(e.distanceM);
    } else if (e.event === 'rate') {
      row.RateMs = number(e.delayMs);
      row.ftMin = number(e.normalFpm);
    } else if (e.event === 'runway') {
      row.Bahn = code(e.reason);
      row.QuerM = number(e.offsetM);
      row.AbAnfangM = number(e.fromStartM);
      row.BreiteM = number(e.widthM);
      row.LängeM = number(e.lengthM);
    } else if (e.event === 'missing') row.Fehlt = code(e.field) + '/' + code(e.reason);
  }
  return [...rows.values()];
}
if (require.main === module) {
  try {
    const rows = landingReport(require('node:fs').readFileSync(process.argv[2], 'utf8'));
    if (rows.length) console.table(rows);
    else console.log('Keine vollständigen Kontaktanfänge gefunden.');
  } catch {
    console.error('Bitte eine lesbare ga-tracker-debug.txt als Dateipfad angeben.');
    process.exitCode = 1;
  }
}
module.exports = { landingReport };
