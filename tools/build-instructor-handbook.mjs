// Bereitet die FAA-Handbücher PHAK und AFH als Nachschlagewerk des Fluglehrers auf (docs/Training Fluglehrer Plan.md §7d).
// node tools/build-instructor-handbook.mjs <Ordner mit den PDFs>   (nur macOS, liest mit PDFKit)
// Ergebnis: ga-tracker-client/instructor-handbook.json.gz. Die PDFs selbst werden nie eingecheckt.
//
// Rechte: Beide Bücher sind Werke der US-Bundesbehörde FAA ohne Copyright-Vermerk. Übernommen wird nur Text, keine Bilder,
// Bildunterschriften oder Beschriftungen in Bildern. Abschnitte, für die die Danksagung Inhalte Dritter nennt, entfallen (OMIT).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.resolve(process.argv[2] || path.join(root, 'analysis/faa-handbooks'));
const MAX = 5200, MIN = 260;
const BOOKS = [
  {id: 'PHAK', file: 'phak-faa-h-8083-25c.pdf', title: 'Pilot’s Handbook of Aeronautical Knowledge (FAA-H-8083-25C, 2023)', chapters: [2, 17], columns: true,
    // Danksagung: „Boldmethod, for images and content on the topic of ground effect (Chapter 5)“,
    // „Abaris Training Resources, for images and information about composite aircraft (Chapter 3)“, „Dr. Pat Veillette for information used on decision-making (Chapter 2)“.
    omit: {5: [/^Ground Effect$/], 3: [/Composite/, /^Fluid Spills/, /^Lightning Strike/], 2: [/^Operational Pitfalls$/]}, omitText: /Veillette/},
  {id: 'AFH', file: 'afh-faa-full.pdf', title: 'Airplane Flying Handbook (FAA-H-8083-3C, 2021)', chapters: [1, 18], omit: {}, omitText: null}
];

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'handbook-'));
const bin = path.join(work, 'runs');
execFileSync('swiftc', ['-O', path.join(root, 'tools/handbook-pdf-runs.swift'), '-o', bin], {stdio: 'inherit'});

const clean = text => text.replace(/\uFFFC/g, ' ').replace(/[\u00A0\t]/g, ' ').replace(/\uFB01/g, 'fi').replace(/\uFB02/g, 'fl');
const sans = font => /^(Helvetica|Arial)/.test(font), bold = font => /Bold/.test(font);
const LABEL = /(?:^|\n)\s*(\d{1,2})-(\d{1,3})\s*(?=\n|$)/;

/** Lesereihenfolge zweispaltiger Seiten: Auf rund hundert Seiten steht im PDF die rechte Spalte vor der linken. */
function readingOrder(lines) {
  const main = line => line.runs.some(run => run[2] >= 9.6 && run[2] < 13 && run[0].trim().length > 2);
  const left = Math.min(...lines.filter(main).map(line => line.x0));
  if (!Number.isFinite(left)) return lines;
  const middle = left >= 60 ? 315 : 279, sorted = [...lines].sort((a, b) => b.y - a.y || a.x0 - b.x0), out = [];
  let band = [[], []];
  const flush = () => { out.push(...band[0], ...band[1]); band = [[], []]; };
  for (const line of sorted) {
    if (main(line) && line.x0 < middle - 20 && line.x1 > middle + 20) { flush(); out.push(line); }
    else band[line.x0 + line.x1 > 2 * middle ? 1 : 0].push(line);
  }
  flush();
  return out;
}

/** Aufeinanderfolgende Stücke gleicher Schrift wieder verbinden; eine Überschrift über zwei Zeilen wird so eine. */
function joined(lines) {
  const out = [];
  // Der letzten Zeile einer Seite fehlt der Umbruch; ohne ihn kleben zwei Wörter aneinander.
  const runs = lines.flatMap(line => line.runs.map((run, at) => at === line.runs.length - 1 && !/\n$/.test(run[0]) ? [`${run[0]}\n`, run[1], run[2]] : run));
  for (const [text, font, size] of runs) {
    const last = out[out.length - 1];
    if (last && last[1] === font && last[2] === size) last[0] += text; else out.push([text, font, size]);
  }
  return out;
}

/** Seite → [{heading}|{text}] ohne Bildunterschriften, Bildtexte, Seitenzahlen und Kopfzeilen. */
function pageParts(runs) {
  const parts = [];
  let caption = false;
  for (const [raw, font, size] of runs) {
    const text = clean(raw);
    if (!text.trim()) { if (parts.length && !caption) parts.push({text: text.includes('\n') ? '\n' : ' '}); continue; }
    if (sans(font) && bold(font) && /^\s*(Figure|Table)\s+\d/.test(text)) { caption = true; continue; }
    if (caption) {
      if (/Italic|Oblique/.test(font) || size < 9.4 || (sans(font) && size < 9.6)) { if (/Italic/.test(font) && /\n\s*$/.test(raw)) caption = false; continue; }
      if (text.trim().length < 3) continue;
      caption = false;
    }
    if (size > 13 || size < 6.5) continue;
    if (size < 9.4) { if (!sans(font) && text.trim().length <= 4) parts.push({text: text.replace(/\n/g, ' ')}); continue; }
    if (/^\s*\d{1,2}-\d{1,3}\s*$/.test(text)) continue;
    if (/Airplane Flying Handbook \(FAA-H/.test(text)) continue;
    const heading = (bold(font) && sans(font) && size >= 9.9) || (font === 'Times-BoldItalic' && size >= 10.9);
    // Fett gesetzter Fließtext ist keine Überschrift; hängt er an einer, bleibt nur die erste Zeile Überschrift.
    if (heading && text.trim().length > 110) {
      const [first, ...rest] = text.trim().split('\n');
      if (first.length < 80 && !/[.,;]$/.test(first.trim())) parts.push({heading: first.trim(), level: size >= 11.9 ? 1 : 2, ends: true}, {text: `${rest.join('\n')}\n`});
      else parts.push({text});
      continue;
    }
    if (heading && /^\s*[a-z]/.test(text)) { parts.push({text}); continue; }
    if (heading && text.trim().length > 2) { parts.push({heading: text.replace(/\s+/g, ' ').trim(), level: size >= 11.9 ? 1 : font === 'Times-BoldItalic' ? 3 : 2, ends: /\n\s*$/.test(raw)}); continue; }
    if (sans(font) && !bold(font) && text.trim().length < 25 && runs.filter(run => sans(run[1]) && run[2] === size).length < 30 && !/•/.test(text)) continue;
    parts.push({text});
  }
  return parts;
}

function tidy(text) {
  return text.replace(/\[?\s*\(?(?:see\s+)?Figures?\s+\d+-\d+[A-Z]?(?:\s*(?:,|and|through|to|&)\s*(?:Figures?\s+)?\d+-\d+[A-Z]?)*\s*\)?\s*\]/gi, '')
    .replace(/,? as (?:shown|illustrated|indicated|depicted) in Figure \d+-\d+/g, '').replace(/\n?\s*•\s*\n?\s*/g, '\n• ').replace(/([a-z])-\n([a-z])/g, '$1-$2').replace(/\n(?!•)/g, ' ')
    .replace(/[ ]{2,}/g, ' ').replace(/ ([.,;:])/g, '$1').replace(/ *\n */g, '\n').trim();
}

function split(text) {
  const out = [];
  let rest = text;
  while (rest.length > MAX) {
    const window = rest.slice(0, MAX), at = Math.max(window.lastIndexOf('. '), window.lastIndexOf('.\n'));
    const cut = at > MAX / 2 ? at + 1 : MAX;
    out.push(rest.slice(0, cut).trim()); rest = rest.slice(cut).trim();
  }
  if (out.length && rest.length < MIN * 2) out[out.length - 1] += ` ${rest}`; else out.push(rest);
  return out;
}

const books = [], sections = [], omitted = [];
for (const book of BOOKS) {
  const json = path.join(work, `${book.id}.json`);
  execFileSync(bin, [path.join(source, book.file), json], {stdio: ['ignore', 'inherit', 'ignore']});
  const pages = JSON.parse(fs.readFileSync(json, 'utf8')).map(lines => joined(book.columns ? readingOrder(lines) : lines));
  const chapters = {};
  let current = null, label = '', chapter = 0;
  const raw = [];
  for (const runs of pages) {
    const all = runs.map(run => clean(run[0])).join('');
    const mark = LABEL.exec(all.slice(0, 40)) || LABEL.exec(all.slice(-40)) || LABEL.exec(all);
    // Kapiteltitel: die größte Schrift der ersten Kapitelseite.
    const big = runs.filter(run => run[2] >= 14 && /Helvetica|Arial/.test(run[1])).map(run => clean(run[0]).replace(/\s+/g, ' ').trim()).join(' ').replace(/\s+/g, ' ').trim();
    const opened = /Chapter (\d{1,2})\b:?/.exec(big);
    if (opened) {
      const number = Number(opened[1]);
      if (number !== chapter && !chapters[number]) {
        chapter = number; current = null;
        chapters[number] = big.replace(/Airplane Flying Handbook \(FAA-H-[\dA-Z-]+\)/, '').replace(/Chapter \d{1,2}:?/, '').replace(/\s+/g, ' ').trim();
      }
    } else if (/^\s*(?:G-1|A-1|I-1)\s*$/m.test(all) || /^(?:Appendix|Glossary|Index)/.test(big)) { chapter = 0; current = null; }
    if (!chapter || chapter < book.chapters[0] || chapter > book.chapters[1]) continue;
    label = mark && Number(mark[1]) === chapter ? `${mark[1]}-${mark[2]}` : `${chapter}-${label.startsWith(`${chapter}-`) ? Number(label.split('-')[1]) + 1 : 1}`;
    if (!current) { current = {chapter, title: 'Introduction', level: 1, page: label, text: ''}; raw.push(current); }
    let open = null;
    for (const part of pageParts(runs)) {
      if (part.heading) {
        // Eine Überschrift über zwei Zeilen kommt als zwei Stücke.
        if (open && !current.text.trim() && open.level === part.level && !open.ends) { current.title = `${current.title} ${part.heading}`; open = part; continue; }
        current = {chapter, title: part.heading, level: part.level, page: label, text: ''}; raw.push(current); open = part;
      } else { current.text += part.text; if (part.text.trim()) open = null; }
    }
  }
  books.push({id: book.id, title: book.title, chapters: Object.fromEntries(Object.entries(chapters).filter(([number]) => number >= book.chapters[0] && number <= book.chapters[1]))});
  let parent = '', dropLevel = 0, carry = [], index = 0, last = 0;
  for (const item of raw) {
    if (item.chapter !== last) { last = item.chapter; index = 0; parent = ''; dropLevel = 0; carry = []; }
    if (dropLevel && item.level <= dropLevel) dropLevel = 0;
    if ((book.omit[item.chapter] || []).some(pattern => pattern.test(item.title))) dropLevel = item.level;
    if (item.level === 1) parent = item.title;
    const text = tidy(item.text);
    if (dropLevel || book.omitText?.test(text)) { omitted.push(`${book.id} ${item.page} ${item.title}`); continue; }
    if (/^(Chapter Summary|References?)$/.test(item.title) || text.length < MIN) { if (text && !/^(Chapter Summary|References?)$/.test(item.title)) carry.push({...item, text}); continue; }
    const title = parent && parent !== item.title && item.level > 1 ? `${parent}: ${item.title}` : item.title;
    const lead = carry.map(entry => `${entry.title}: ${entry.text}`).join('\n'); carry = [];
    const parts = split(lead ? `${lead}\n${item.title}: ${text}` : text);
    parts.forEach((entry, nth) => sections.push({id: `${book.id}-${item.chapter}.${++index}`, title: parts.length > 1 ? `${title} (${nth + 1}/${parts.length})` : title, page: item.page, text: entry}));
  }
}
fs.rmSync(work, {recursive: true, force: true});
const data = JSON.stringify({schema: 'ga.instructorHandbook.v1', books, sections});
const target = path.join(root, 'ga-tracker-client/instructor-handbook.json.gz');
fs.writeFileSync(target, zlib.gzipSync(data, {level: 9}));
console.log(`${sections.length} Abschnitte, ${data.length} Zeichen, ${fs.statSync(target).size} Bytes gepackt`);
console.log(`Weggelassen: ${omitted.join(' | ')}`);
