'use strict';
// Geplante Aufgaben des Pax (docs/Pax Tasks.md): Prompts fuer Planer (JSON) und Meldung (Klartext).
// Positiv und schlank, ohne Beispielsaetze (docs/Pax Conversation Plan.md). Die Fakten kommen aus dem Code.

const registry = require('./mission-pax-task-registry.js');
const engineCore = require('./mission-pax-task-engine.js');

const SPOKEN_NOTE = '(Gesprochen und per Spracherkennung mitgeschrieben; einzelne Woerter oder Namen koennen fehlen oder falsch geschrieben sein.)';
const clip = (value, max) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);

// base: Rolle/Flug wie im Intercom (context.baseContext); situationText: LAGE; routeText: nummerierte Wegpunkte.
function plannerPrompt(input = {}) {
  const capabilities = input.capabilities || {};
  const radioLine = capabilities.radio ? 'Funkgeraet: COM1 und COM2. Soll eine Frequenz eingestellt werden, legst du sie in den STANDBY-Slot; aktiv schaltet er selbst.' : '';
  return `${input.base || ''}

LAGE (nur diese Fakten gelten):
${[input.situationText, input.routeText, radioLine].filter(Boolean).join('\n')}

DEINE AUFGABEN (vom Piloten, nummeriert):
${input.listText || '(keine)'}
${input.talkText ? `\nZULETZT IM GESPRAECH (bezieht er sich darauf, ist das dort Besprochene sein Wunsch):\n${input.talkText}\n` : ''}
Der Pilot sagt zu dir: „${clip(input.question, 400)}“
${input.spoken ? SPOKEN_NOTE : ''}

Er hat dir eine Aufgabe gegeben, oder er will eine deiner Aufgaben aendern oder streichen.
- op=create: eine neue Aufgabe, jetzt oder spaeter. Ausloeser und Zeitpunkt kommen nur aus dem, was er jetzt sagt; nennt er keinen, gilt trigger=now.
- op=change: er sagt ausdruecklich, dass eine deiner Aufgaben anders sein soll (ref = ihre Nummer). Gib dann die korrigierte Aufgabe vollstaendig an. Ein aehnliches Thema allein ist eine neue Aufgabe.
- op=cancel: eine Aufgabe streichen (ref = Nummer, ref 0 = alle).
Du kannst nur, was unter WERKZEUGE steht, ausgeloest durch einen AUSLOESER.
${registry.catalogText(capabilities)}

Regeln:
- Im Cockpit fasst du ${capabilities.radio ? 'ausser dem Funkgeraet (STANDBY) ' : ''}nichts an. Bittet er dich, selbst etwas zu bedienen: feasible=false, reason=cockpit_control. Erinnern, Bescheid sagen und Werte im Blick behalten kannst du dagegen bei allem, worum es auch geht.
- Deckt kein Ausloeser oder Werkzeug seinen Wunsch genau ab: feasible=false, reason=not_possible. Biege seinen Wunsch nicht passend.
- Ist unklar, was er will: feasible=false, reason=unclear.
- spoken: was du ihm jetzt sagst, ein kurzer Satz in deiner Rolle, natuerlich gesprochen. Sag nur zu, was im Plan steht. Bei einer dauerhaften Aufgabe hoerbar, dass du ab jetzt laufend aufpasst; sonst, dass du einmal Bescheid sagst. Bei feasible=false ehrlich und freundlich, warum nicht, und was du stattdessen tun kannst, wenn es passt.
- task: worum es geht, kurz in seinen Worten.${input.language === 'en' ? '\nLanguage: write spoken and task in natural English.' : ''}`;
}

// Letzte Wechsel aus dem Intercom fuer den Planer (Feldtest 11.12.2026: „na gut, dann mach das bitte“ nach einer
// Absage wurde ohne Bezug zu einer leeren Erinnerung). Nur Zeilen der letzten 10 min, hoechstens drei.
const TALK_MAX_AGE_MS = 10 * 60 * 1000;
function talkText(conversation, nowMs) {
  return (Array.isArray(conversation) ? conversation : [])
    .filter(row => row && row.answer && !(Number.isFinite(nowMs) && Number.isFinite(row.at) && nowMs - row.at > TALK_MAX_AGE_MS))
    .slice(-3).map(row => `- Pilot: „${clip(row.question, 200)}“\n- Du: „${clip(row.answer, 300)}“`).join('\n');
}

// Kleiner Ja/Nein-Abruf parallel zur Intercom-Antwort (Probe 11.12.2026: die Intercom allein erkannte 8-10 von 12
// Auftraegen und sagte sonst nur „mach ich“; der Abruf allein 16/16, aber mit Fehlalarmen bei Fragen). Er zaehlt nur,
// wenn die Intercom selbst keine andere Aktion gewaehlt hat (tracker-voice-service.js).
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

// Was gesprochen wird: keine Sternchen-Einschuebe, Klammern oder Anfuehrungszeichen (Teststand 10.12.2026).
function speakable(text) {
  return String(text || '').replace(/\*\(?[^*]*\)?\*/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/["„“”*_]/g, '').replace(/\s+([,.!?])/g, '$1').replace(/\s+/g, ' ').trim();
}

// Rueckfall-Satz der Meldung, wenn die KI nicht antwortet.
function dueFallback(due = {}, language = 'de') {
  const task = due.task || {};
  const what = clip(task.what, 120);
  if (language === 'en') return what ? `Quick reminder: ${what}.` : 'Quick reminder, as you asked.';
  return what ? `Kurze Erinnerung: ${what}.` : 'Kurze Erinnerung, wie besprochen.';
}

module.exports = { talkText, plannerPrompt, detectPrompt, DETECT_SCHEMA, duePrompt, dueFacts, dueFallback, speakable };
