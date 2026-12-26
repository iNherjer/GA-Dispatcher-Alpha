'use strict';
// Intercom (docs/Pax Conversation Plan.md, E4): ordnet den erkannten Text
// einer Frage aus dem Pax-Menue zu oder stellt ihn als freie Frage.
// Nur Fragen an den Pax: Missionsbefehle (Fund melden, Brandposition …) werden
// nie per Sprache ausgeloest, ein Verhoerer darf keine Mission veraendern.
// Einzige Ausnahme ist „Anweisung wiederholen“, die nichts veraendert.

const intentCore = require('./mission-pax-intent-core.js');
const landscapeCore = require('./mission-pax-landscape-core.js');

// Intercom Variante B (User 06.12.2026): Ist die freie Frage moeglich, geht jeder Satz frei
// an den Pax, mit allen Daten der Menuefragen; die KI entscheidet selbst, was passt, und waehlt
// Aktionen wie „Luftraum beobachten“ (mission-pax-intent-core PAX_ACTIONS). Stichwoerter lenken
// nicht mehr auf feste Fragen um. Fest bleibt nur „Anweisung wiederholen“ (wortgetreu, ohne KI).
// Ohne freie Frage gelten die Regeln unten als Rueckfall fuer kurze, klare Saetze.
const MAX_CATALOG_WORDS = 12;
const MIN_FREE_CHARS = 4;

// Reihenfolge = Vorrang (spezifisch vor allgemein).
const RULES = Object.freeze([
  ['training_repeat_instruction', /\b(wiederhol\w*|nochmal sagen|noch ?mal bitte|sag das noch ?mal|say again|repeat( that| the instruction)?)\b/i],
  ['pax_eta', /\b(wie lange (noch|dauert)|wann (sind|kommen) wir (da|an)|wie weit (ist es )?noch|how long|how far|when (do|will) we (arrive|get there|land))\b/i],
  ['pax_flight_review', /\b(wie war (der|dein|unser|dir der) flug|wie fandest du (den flug|es)|how was (the|your|our) flight|did you enjoy the flight)\b/i],
  ['pax_flight_mood', /\b(gef(ae|ä)llt (dir|es dir|ihnen) (der flug|das fliegen|es hier oben)|wie gef(ae|ä)llt (dir|ihnen) der flug|wie findest du den flug|genie(ss|ß)t du (den flug|es)|are you enjoying|do you like (the )?(flight|flying))\b/i],
  ['pax_destination_plans', /\b(was (hast|machst) du (am ziel|dort|da|nachher|danach)|was hast du (heute )?vor|was steht (bei dir )?an|deine pl(ae|ä)ne|what are your plans|what will you do (there|later))\b/i],
  ['pax_watch_airspace', /\b(halte?t? (mal |bitte |auch )*(die augen offen|ausschau)|(schau|guck|achte?) (mal |bitte |auch )*(nach|auf) (anderen? )?(verkehr|flugzeuge?n?|flieger)|beobachte?t? (mal |bitte |auch )*(den )?luftraum|(sag|melde?) (mir )?(bescheid|es)?,? wenn du (ein |einen |andere[nr]? )?(flugzeug|flieger|verkehr) siehst|keep (an )?eyes? (out|open)|look ?out for (traffic|other (aircraft|planes))|watch (for|out for) (traffic|other (aircraft|planes))|watch the (sky|airspace))\b/i],
  ['pax_wellbeing', /\b(wie geht'?s( dir)?|wie geht es (dir|ihnen)|alles (ok|okay|gut)( bei dir| hinten)|ist alles (ok|okay|gut)|geht'?s dir gut|ist dir (schlecht|(ü|ue)bel)|how are you|are you (ok|okay|alright|all right)|feeling (ok|okay|alright|sick))\b/i],
  ['pax_cargo', /\b(ladung|fracht|gep(ä|ae)ck|kisten?|pakete?|cargo|luggage|the load)\b/i],
  ['pax_weather', /\b(wetter|wind\w*|wolken|turbulen\w*|b(ö|oe)(e|en)?|regen|weather|clouds|bump(y|s)?)\b/i]
]);

function clean(text) {
  return intentCore.cleanQuestion(String(text || '').replace(/^(hey|hallo|du|sag mal|hi|say|okay|ok)[,!\s]+/i, ''));
}
function words(text) { return text.split(/\s+/).filter(Boolean).length; }

// view: { allowedActions: [...], freeQuestion: true|false, awaitingReply: true, wenn der Pax auf eine Antwort wartet }
// Ergebnis: { intent, payload, matchedBy } oder { intent: null, reason }.
function match(transcript, view = {}) {
  // Auf eine Rueckfrage zaehlt auch „Ja“ oder „Ok“ (Umbauplan §26.17); clean() naehme ein fuehrendes „Okay,“ weg.
  const reply = view.awaitingReply === true && view.freeQuestion === true;
  const text = reply ? intentCore.cleanQuestion(transcript) : clean(transcript);
  if (!text) return { intent: null, reason: 'empty' };
  const allowed = new Set(Array.isArray(view.allowedActions) ? view.allowedActions : []);
  const free = view.freeQuestion === true && (reply || text.length >= MIN_FREE_CHARS);
  const [repeatIntent, repeatPattern] = RULES[0];
  // Kann der Fluglehrer selbst handeln (view.tools), entscheidet er: „Übung wiederholen“ ist etwas anderes als „Anweisung wiederholen“.
  if (!(free && view.tools === true) && words(text) <= MAX_CATALOG_WORDS && allowed.has(repeatIntent) && repeatPattern.test(text)) {
    return { intent: repeatIntent, payload: {}, matchedBy: 'catalog' };
  }
  // Landschaftsfragen brauchen Karte und Lagezettel; die Kennung dient nur dem Log.
  // spoken: Herkunft Spracherkennung; der Antwort-Prompt rechnet dann mit Verhoerern.
  if (free) return { intent: intentCore.FREE_QUESTION, payload: { text, spoken: true }, matchedBy: landscapeCore.detect(text) ? 'landscape' : 'free' };
  if (words(text) <= MAX_CATALOG_WORDS) {
    for (const [intent, pattern] of RULES) {
      if (allowed.has(intent) && pattern.test(text)) return { intent, payload: {}, matchedBy: 'catalog' };
    }
  }
  return { intent: null, reason: allowed.size ? 'no_match' : 'no_pax_menu' };
}

// Erkennungshilfe (Testerbefund 07.12.2026: Flash-Lite verschluckte Saetze und Namen): Die Erkennung
// bekommt nur eine Wortliste aus dem Flug - Name des Pax, Plaetze, Ladung, Orte und Fliegerwoerter.
// Bewusst keine ganzen Saetze (Anlass, letzter Pax-Satz): Damit erfand 3 Flash Preview im Vergleich
// ganze Funksprueche und Absaetze aus den Flugdaten (analysis/intercom-model-compare-20261207).
// Testflug 07.12.2026 (Testprotokoll): Auch die Wortliste war zu viel - 3 Flash Preview dichtete aus Ladung
// („Rucksack mit warmer Kleidung“), Sehenswuerdigkeiten, Konzerttitel und Fliegerwoertern (Tower, Headset,
// Intercom) ganze Absaetze weiter. Darum nur noch das Noetigste: Name des Pax, Start, Ziel, Zielort -
// einzelne Namen, keine Wortgruppen. Sicherheitsnetz: Laengenpruefung in tracker-voice-service.js.
// voice: Voice-Kontext der Mission (passenger, departure, dest).
const HINT_GENERIC = /^(wichtige fracht|startplatz|zielflugplatz|frachtkontakt am ziel|0 pax|am geplanten empfangspunkt)$/i;
const HINT_MAX_WORDS = 3;
function hintWord(value, max = 40) {
  const text = String(value == null ? '' : value).replace(/\s+/g, ' ').split(/\s[-–]\s/)[0].trim();
  return text.length <= max && text.split(' ').length <= HINT_MAX_WORDS ? text : '';
}
function transcriptionHints(voice = {}, language = 'de') {
  const en = language === 'en';
  const v = voice && typeof voice === 'object' ? voice : {};
  const pax = v.passenger && typeof v.passenger === 'object' ? v.passenger : {};
  const target = String(pax.targetName || '').replace(/\s+(airport|flugplatz|airfield|aerodrome)$/i, '');
  const words = [pax.name, pax.start || v.departure?.icao, pax.dest || v.dest, target]
    .map(item => hintWord(item)).filter(item => item && !HINT_GENERIC.test(item));
  const list = [...new Set(words)];
  return list.length ? `${en ? 'Names that may occur' : 'Namen, die vorkommen koennen'}: ${list.join(', ')}` : '';
}

module.exports = { RULES, MAX_CATALOG_WORDS, clean, match, transcriptionHints };
