// Same recorded prompts, different thinking levels: time, tokens and texts side by side.
//   node tools/mission-thinking-compare.mjs --from=analysis/x/before-apt-charter.json --levels=app,medium,low --runs=1 [--live] --out=analysis/x/compare-charter
// Without --live only the number of planned requests is shown. 'app' = request exactly as recorded (no thinking level set).
// Writes <out>.json (all data), <out>-blind.md (texts as A/B/C without levels) and <out>-key.md (which letter is which level).
import fs from 'node:fs';
const arg = (n, d = '') => process.argv.find(x => x.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const live = process.argv.includes('--live'), out = arg('out'), runs = Number(arg('runs', '1')), levels = arg('levels', 'app,medium,low').split(',');
if (levels.some(l => !['app', 'low', 'medium', 'high'].includes(l))) throw Error('Unknown level');
const skipComposer = !process.argv.includes('--with-composer');
const only = arg('only').split(',').filter(Boolean), models = arg('models').split(',').filter(Boolean);
if (models.length && levels.length !== 1) throw Error('With --models use exactly one level');
const variants = models.length ? models : levels;
const items = arg('from').split(',').flatMap(file => { const r = JSON.parse(fs.readFileSync(file, 'utf8'));
  return r.requests.filter(q => q.kind === 'gemini' && q.status === 200).filter(q => !skipComposer || !q.key.includes('Scene Composer')).map((q, i) => ({ id: `${r.case} #${i + 1}`, q })); }).filter(x => !only.length || only.includes(x.id));
console.log(`${items.length} prompts x ${variants.length} variants x ${runs} = ${items.length * variants.length * runs} requests: ${items.map(i => i.id).join(', ')}`);
if (!live) process.exit(0);
if (!out || fs.existsSync(out + '.json')) throw Error('Missing --out or report exists');
if (items.length * variants.length * runs > 40) throw Error('More than 40 requests');
const key = process.env.GEMINI_API_KEY || (() => { const l = fs.readFileSync('key.env.local', 'utf8').split(/\r?\n/).map(x => x.trim()).filter(x => x && !x.startsWith('#')); const m = l.find(x => /^GEMINI_API_KEY\s*=/.test(x)); return m ? m.slice(m.indexOf('=') + 1).trim().replace(/^(['"])(.*)\1$/, '$2') : l[0]; })();
const rows = [];
let stop = false;
for (const { id, q } of items) for (let run = 1; run <= runs; run++) for (const variant of [...variants].sort(() => Math.random() - 0.5)) {
  const model = models.length ? variant : q.model, level = models.length ? levels[0] : variant;
  if (stop) break;
  const config = { response_mime_type: 'application/json', ...(level === 'app' ? {} : { thinkingConfig: { thinkingLevel: level } }) }, began = Date.now(), row = { id, run, level: models.length ? model : level, model, thinking: level };
  rows.push(row);
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ contents: [{ parts: [{ text: q.prompt }] }], generationConfig: config }), signal: AbortSignal.timeout(90000) });
    const body = await res.json(); row.status = res.status; row.ms = Date.now() - began; row.usage = body.usageMetadata;
    if (!res.ok) row.error = String(body?.error?.message || '').slice(0, 200);
    row.text = (body.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
    try { JSON.parse(row.text.replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '')); row.json = true; } catch { row.json = false; }
    if ([401, 403, 429].includes(res.status)) stop = true;
  } catch (e) { row.status = 'error'; row.error = String(e.message).replaceAll(key, '[redacted]'); row.ms = Date.now() - began; }
  console.log(id, variant, row.status, row.ms + 'ms', 'out', row.usage?.candidatesTokenCount, 'think', row.usage?.thoughtsTokenCount || 0, 'json', row.json);
}
fs.writeFileSync(out + '.json', JSON.stringify({ at: new Date().toISOString(), rows }, null, 1));
let blind = '', keyText = '';
for (const { id } of items) for (let run = 1; run <= runs; run++) {
  const set = rows.filter(r => r.id === id && r.run === run && r.text).sort(() => Math.random() - 0.5);
  blind += `\n# ${id}, Lauf ${run}\n` + set.map((r, i) => `\n## ${'ABCD'[i]}\n\n\`\`\`json\n${r.text}\n\`\`\`\n`).join('');
  keyText += `${id}, Lauf ${run}: ` + set.map((r, i) => `${'ABCD'[i]}=${r.level} (${(r.ms / 1000).toFixed(1)} s)`).join(', ') + '\n';
}
fs.writeFileSync(out + '-blind.md', blind); fs.writeFileSync(out + '-key.md', keyText);
