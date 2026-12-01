// Checks recorded Gemini answers against the facts in their own prompt. No network, no key.
//   node tools/mission-text-fact-check.mjs report.json [more.json] (benchmark or thinking-compare reports; prompts via --prompts=a.json,b.json)
// Flags are hints for a human reader: the checker proves neither correctness nor quality.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const DIR = { nord: 'N', nördlich: 'N', norden: 'N', nordöstlich: 'NO', nordosten: 'NO', östlich: 'O', osten: 'O', südöstlich: 'SO', südosten: 'SO', südlich: 'S', süden: 'S', südwestlich: 'SW', südwesten: 'SW', westlich: 'W', westen: 'W', nordwestlich: 'NW', nordwesten: 'NW' };
const OPP = { N: 'S', NO: 'SW', O: 'W', SO: 'NW', S: 'N', SW: 'NO', W: 'O', NW: 'SO' };
// Statements about an airfield or the flight that need a source in the prompt.
const CLAIMS = [['Hochplateau|Plateau', 'Platzlage'], ['Heuberg', 'Platzlage'], ['Militär', 'Platzgeschichte'], ['Lärmschutz|Lärmvermeid|Lärmbelast', 'örtliches Verfahren'], ['Platzrunde', 'örtliches Verfahren'], ['Thermik|thermisch', 'Wetter'], ['Verkehrslandeplatz', 'Platzart'], ['unkontrolliert', 'Platzart'], ['Geschäftsreise', 'Platznutzung'], ['Eigenversorgung', 'Platzausstattung'], ['dicht besiedelt', 'Platzlage'], ['Hügelland', 'Gelände'], ['Einrichtungen zur Flugvorbereitung', 'Platzausstattung'], ['Vorwärm', 'Technik']];
const norm = v => String(v).replace(/ /g, ' ');
const esc = v => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function check(prompt, text) {
  const flags = [];
  let data; try { data = JSON.parse(text.replace(/^```(?:json)?\s*/, '').replace(/\s*```\s*$/, '')); } catch { return [{ kind: 'json', detail: 'kein gültiges JSON' }]; }
  const strings = []; (function walk(v, path) { if (typeof v === 'string') strings.push([path, norm(v)]); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, Array.isArray(v) ? path : (path ? path + '.' : '') + k); })(data, '');
  const source = norm(prompt), known = new Set([...source.matchAll(/"([A-Za-z0-9_.-]+)":/g)].map(m => m[1]).concat([...source.matchAll(/\[\[([^\[\]]+)\]\]/g)].map(m => m[1])));
  const numbers = new Set([...source.matchAll(/\d+(?:[.,]\d+)?/g)].map(m => Number(m[0].replace(',', '.'))));
  // Where each landmark lies, seen from the target (positionReference states the opposite: the target seen from the landmark).
  const place = new Map();
  for (const m of source.matchAll(/"(f\d+)\.targetLocation":"etwa [\d,.]+ k?m ([a-zäöü]+) von (?:der |dem )?([^"]+)"/g)) if (DIR[m[2]]) place.set(m[3].replace(/^(?:Straßenbrücke|Ort) /, ''), OPP[DIR[m[2]]]);
  for (const [path, s] of strings) {
    for (const m of s.matchAll(/\[\[([^\[\]]+)\]\]/g)) if (!known.has(m[1])) flags.push({ kind: 'platzhalter', path, detail: m[0] });
    if (/evidence|memory|betweenFlights|sourceId|usedFacts|statement/i.test(path)) continue;
    for (const m of s.matchAll(/(\d+(?:[.,]\d+)?)\s?(ft|Fuß|NM|km|Meter|m|kt|Knoten|°C|lbs)(?![A-Za-zäöü])/g)) {
      const v = Number(m[1].replace(',', '.'));
      if (![...numbers].some(n => Math.abs(n - v) <= Math.max(0.051, Math.abs(v) * 0.011))) flags.push({ kind: 'zahl', path, detail: m[0] });
    }
    if (!/idea|Event|events|intent|memory|persona/i.test(path)) for (const [pattern, what] of CLAIMS) { const m = s.match(new RegExp(`[^.]*(?:${pattern})[^.]*\\.?`, 'i')); if (m && !new RegExp(pattern, 'i').test(source)) flags.push({ kind: 'fliegerisch', path, detail: `${what}: ${m[0].trim().slice(0, 140)}` }); }
    for (const [name, side] of place) {
      const words = Object.keys(DIR).sort((a, b) => b.length - a.length).join('|');
      const near = s.match(new RegExp(`${esc(name)}\\s*(?:\\(|,|etwa|ca\\.|rund|liegt|im|\\d|km|m|\\s)*[\\d,.]*\\s*(?:km|m|Meter)?\\s*(?:im\\s+)?(${words})(?![a-zäöü])`, 'i'));
      if (near && DIR[near[1].toLowerCase()] !== side && !/Ziel liegt/i.test(s.slice(Math.max(0, near.index - 40), near.index))) flags.push({ kind: 'richtung', path, detail: `${near[0].trim()} (richtig: ${side})` });
    }
  }
  // Weather was delivered: the weather paragraph must use it (field test 01.12.2026: all runs had none and nobody noticed).
  const values = source.match(/WERTE: (\{[^\n]*\})/)?.[1]; let keys = [], valueOf = () => undefined; try { const all = JSON.parse(values); keys = Object.keys(all); valueOf = k => all[k]; } catch {}
  const weather = keys.filter(k => /^(start|target)\.(wind|gust|visibility|ceiling|cloudBase|station)$/.test(k));
  if (typeof data.story === 'string' && typeof data.flightBriefing === 'string') {
    if (!weather.length) flags.push({ kind: 'hinweis', path: 'flightBriefing', detail: 'Prompt ohne Wetterwerte: Wetterverhalten ungeprüft' });
    else for (const scope of ['start', 'target']) {
      if (scope === 'target' && valueOf('start.station') === valueOf('target.station') && valueOf('start.station')) continue;
      if (weather.some(k => k.startsWith(scope)) && !data.flightBriefing.includes(`[[${scope}.`) && !/gemeinsam/i.test(data.flightBriefing)) flags.push({ kind: 'wetter', path: 'flightBriefing', detail: `${scope}: Werte geliefert, aber nicht verwendet` });
      for (const k of ['ceiling', 'gust', 'visibility']) if (keys.includes(`${scope}.${k}`) && !data.flightBriefing.includes(`[[${scope}.${k}]]`)) flags.push({ kind: 'wetter', path: 'flightBriefing', detail: `${scope}.${k} fehlt im Text` });
    }
  }
  // A value of the departure station told for the destination (or the reverse) reads right as long as both happen to be equal.
  if (typeof data.flightBriefing === 'string') for (const k of ['wind', 'direction', 'visibility', 'ceiling', 'cloudBase']) for (const [a, b] of [['start', 'target'], ['target', 'start']])
    if (keys.includes(`${b}.${k}`) && valueOf(`${a}.${k}`) !== valueOf(`${b}.${k}`) && data.flightBriefing.split(`[[${a}.${k}]]`).length > 2 && !data.flightBriefing.includes(`[[${b}.${k}]]`)) flags.push({ kind: 'verwechselt', path: 'flightBriefing', detail: `${a}.${k} zweimal, ${b}.${k} fehlt` });
  for (const [path, s] of strings) {
    if (/^(story|flightBriefing|greeting|title)|greetingText|destinationInfo|departureInfo|poiInformation|airportInformation\.flightBriefing/.test(path)) {
      const inner = s.match(/Datenbest[aä]nd\w*|Datenlage|Zeitpunkt der Erstellung|Status\s*:?\s*(?:unbekannt|unknown)|\bunknown\b|Basisdaten|geliefert\w* Daten/i); if (inner) flags.push({ kind: 'intern', path, detail: inner[0] });
    }
    if (/greeting/i.test(path) && /\b(?:Sie|Ihnen|Ihr(?:e|en|em)?)\b/.test(s.replace(/(^|[.!?–-]\s+)(Sie|Ihr\w*)/g, '$1')) && /\b(?:du|dir|dich|dein\w*)\b/i.test(s)) flags.push({ kind: 'anrede', path, detail: 'Sie und du gemischt' });
    if (/destinationInfo|departureInfo|airportInformation\.flightBriefing/.test(path)) { const j = s.match(/solide\w*|ideal\w*|hervorragend\w*|gute Bedingungen|bestens|exponiert\w*|ausreichend\w*/i); if (j) flags.push({ kind: 'wertung', path, detail: j[0] }); }
  }
  const pax = data.passenger?.name?.split(/\s+/)[0];
  if (pax && typeof data.story === 'string' && !data.story.includes(pax)) flags.push({ kind: 'person', path: 'story', detail: `${data.passenger.name} kommt in story nicht vor` });
  return flags;
}
export const answerText = response => { try { return (JSON.parse(response).candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join(''); } catch { return ''; } };
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const prompts = new Map();
  for (const f of (process.argv.find(x => x.startsWith('--prompts='))?.slice(10) || '').split(',').filter(Boolean)) { const r = JSON.parse(fs.readFileSync(f, 'utf8')); r.requests.filter(q => q.kind === 'gemini' && q.status === 200 && !q.key.includes('Scene Composer')).forEach((q, i) => prompts.set(`${r.case} #${i + 1}`, q.prompt)); }
  const total = {};
  for (const f of process.argv.slice(2).filter(x => !x.startsWith('--'))) {
    const r = JSON.parse(fs.readFileSync(f, 'utf8'));
    const rows = r.rows ? r.rows.filter(x => x.text).map(x => [x.id, x.level || x.model, prompts.get(x.id) || '', x.text]) : r.requests.filter(q => q.kind === 'gemini' && q.status === 200 && !q.key.includes('Scene Composer')).map((q, i) => [`${r.case} #${i + 1}`, r.ref ? 'before' : 'after', q.prompt, answerText(q.response)]);
    for (const [id, variant, prompt, text] of rows) for (const x of check(prompt, text)) { (total[variant] ??= {})[x.kind] = (total[variant][x.kind] || 0) + 1; console.log(`${id} | ${variant} | ${x.kind} | ${x.path} | ${x.detail}`); }
  }
  console.log(JSON.stringify(total));
}
