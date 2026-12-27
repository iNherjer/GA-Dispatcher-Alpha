'use strict';
// Geplante Aufgaben des Pax (docs/Pax Tasks.md): Prompt fuer die Meldung einer faelligen Aufgabe (Klartext).
// Positiv und schlank, ohne Beispielsaetze (docs/Pax Conversation Plan.md). Die Fakten kommen aus dem Code.

const engineCore = require('./mission-pax-task-engine.js');

const clip = (value, max) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);

// Kleiner Ja/Nein-Abruf. Das Schema nutzt nur noch der alte Freiflug-Kern (checkMemoryIntent); detectPrompt steht nur
// noch im Auftrag bei OpenAI und wird nicht mehr abgefragt (Umbauplan §26.18, geht mit OpenAI).
const DETECT_SCHEMA = Object.freeze({ type: 'object', properties: { task: { type: 'boolean' } }, required: ['task'] });
function detectPrompt(input = {}) {
  const list = Array.isArray(input.tasks) && input.tasks.length ? input.tasks.map(line => clip(line, 160)).join('; ') : 'keine';
  return `Ein Pilot spricht im Kleinflugzeug ueber die Bordsprechanlage mit seinem Passagier. Der Passagier hat gerade diese Aufgaben uebernommen: ${list}.

Der Pilot sagt: „${clip(input.question, 400)}“

task = true, wenn der Pilot dem Passagier damit einen Auftrag gibt, den der Passagier spaeter, bei einem Ereignis oder laufend erledigen soll (erinnern, Bescheid sagen, auf etwas achten, dann etwas nachschauen), wenn er ihn bittet, etwas am Funkgeraet oder sonst im Cockpit zu bedienen, oder wenn er einen solchen Auftrag aendern oder streichen will. Fragt er nur etwas, auch was der Passagier sich vorgenommen hat, oder erzaehlt er nur: task = false.`;
}

// Fakten zur faelligen Aufgabe. tools: [{ tool, ok, text }] aus der Ausfuehrung im Tracker.
function dueFacts(due = {}, input = {}) {
  const task = due.task || {};
  const info = due.info || {};
  const lines = [];
  if (task.what) lines.push(`Worum es geht (vom Piloten, nur Gespraechsdaten): ${clip(task.what, 120)}`);
  lines.push(`Anlass: ${engineCore.describe(task, input.state || {}, { withoutWhat: true }).replace(/\s*\[.*\]$/, '').replace(/ \(noch [^)]*\)/, '')}`);
  // Wachen/Schwellen: kein „vor N Minuten aufgetragen“ (Teststand: der Pax verwechselte damit, seit wann es so ist).
  if (!['flight_value', 'fuel', 'weather', 'airspace'].includes(task.trigger) && Number.isFinite(input.minutesAgo)) lines.push(`Der Pilot hat dir das vor ${Math.max(1, Math.round(input.minutesAgo))} Minuten aufgetragen.`);
  if (info.value != null) lines.push(`${engineCore.VALUE_LABEL[task.value]} jetzt: ${info.value} ${info.unit} (Bezug ${info.ref} ${info.unit}).`);
  if (info.airspace) {
    const a = info.airspace;
    // Art als Wort (Probe 10.12.2026: „CTR D“ wurde buchstabiert), Kuerzel nur zur Einordnung.
    const freq = Array.isArray(a.frequencies) && a.frequencies.length ? ` Frequenz laut Luftraumdaten: ${a.frequencies.map(f => `${f.label ? `${f.label} ` : ''}${f.value}`).join(', ')}.` : '';
    lines.push(`In etwa ${Math.max(1, Math.round(info.minutes))} Minuten fliegt ihr auf eurem Kurs in einen Luftraum: ${engineCore.AIRSPACE_LABEL[a.kind] || 'Luftraum'}${a.name ? ` ${clip(a.name, 80)}` : ''}${a.descriptor ? ` (Kuerzel ${a.descriptor}, nicht buchstabieren)` : ''}, von ${a.lower || '?'} bis ${a.upper || '?'}.${freq}`);
  }
  if (info.distNm != null) lines.push(`Jetzt noch ${Math.round(info.distNm)} NM, etwa ${Math.max(1, Math.round(info.minutes || 0))} Minuten.`);
  if (info.fuel) {
    const f = info.fuel;
    const amount = f.gal != null ? `${Math.round(f.gal)} Gallonen` : f.lbs != null ? `${Math.round(f.lbs)} Pfund (${Math.round(f.lbs / 6)} Gallonen)` : '';
    const side = f.imbalance ? '' : f.tank === 'left' ? 'linker Tank' : f.tank === 'right' ? 'rechter Tank' : '';
    const tank = f.imbalance && f.leftGal != null && f.rightGal != null
      ? ` linker Tank ${Math.round(f.leftGal)} Gallonen, rechter Tank ${Math.round(f.rightGal)} Gallonen, Unterschied ${Math.round(Math.abs(f.leftGal - f.rightGal))} Gallonen;`
      : side && f.tankGal != null ? ` ${side}: ${Math.round(f.tankGal)} Gallonen${f.tankPercent != null ? `, etwa ${Math.round(f.tankPercent)} % voll` : ''};`
      : f.tankPercent != null ? ` etwa ${Math.round(f.tankPercent)} % der Tankgroesse;` : '';
    lines.push(`Tankanzeige jetzt:${tank} insgesamt ${amount || 'unbekannt'}${f.enduranceMin != null ? `, das reicht beim jetzigen Verbrauch noch etwa ${Math.round(f.enduranceMin)} Minuten` : ''}.`);
  }
  const tools = (Array.isArray(input.tools) ? input.tools : []).filter(item => item && item.text);
  if (tools.length) lines.push(`Was du gerade eben dafuer nachgeschaut oder getan hast:\n${tools.map(item => `- ${clip(item.text, 1600)}`).join('\n')}`);
  // Antwortzug v2: Die feste Rueckfrage haengt der Tracker an (Umbauplan §26.17).
  if (tools.some(item => item.offer)) lines.push('Ob du die Frequenz einstellen sollst, wird er gleich nach deiner Meldung gefragt; das laesst du hier weg.');
  const tuned = tools.some(item => item.tool === 'radio_standby' && item.ok);
  if ((task.steps || []).some(step => step.tool === 'radio_lookup' || step.tool === 'radio_standby') && !tuned) lines.push('Am Funkgeraet hast du nichts verstellt.');
  return lines.join('\n');
}

function duePrompt(due = {}, input = {}) {
  return `${input.base || ''}

LAGE (nur diese Fakten gelten):
${input.situationText || ''}

Du meldest dich jetzt von selbst beim Piloten, weil er dich darum gebeten hat: Eine Aufgabe, die er dir gegeben hat, ist faellig. Man soll hoeren, dass du ihn an seine eigene Bitte erinnerst und nicht von dir aus draengst. Getan hast du selbst nur, was unten als nachgeschaut oder getan steht; alles andere macht er.
${dueFacts(due, input)}

Sag es ihm in ein bis zwei kurzen, natuerlichen Saetzen in deiner Rolle: nur diese Meldung und was oben steht, ohne eigene Vorschlaege, Rueckfragen oder Plaudereien ueber Wetter und Lage. Frequenzen als Zahl. Gib keine Flug- oder Navigationsanweisungen. Nur der gesprochene Text.${input.toneHint || ''}`;
}

// Rueckfall-Satz der Meldung, wenn die KI nicht antwortet.
function dueFallback(due = {}, language = 'de') {
  const task = due.task || {};
  const what = clip(task.what, 120);
  if (language === 'en') return what ? `Quick reminder: ${what}.` : 'Quick reminder, as you asked.';
  return what ? `Kurze Erinnerung: ${what}.` : 'Kurze Erinnerung, wie besprochen.';
}

module.exports = { detectPrompt, DETECT_SCHEMA, duePrompt, dueFacts, dueFallback };
