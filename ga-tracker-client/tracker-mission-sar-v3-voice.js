'use strict';
// Feste Sätze der freien SAR-Suche (sar-search.v3), deutsch und englisch, ohne KI. Der Beobachter spricht;
// die Leitstelle kommt nur über ihn zu Wort. Eingabe sind Ereignisse und die öffentliche Sicht des Suchkerns,
// nie der geheime Zustand. Wortlaut und Reihenfolge der Varianten hängen deshalb nie von der Wahrheit ab.

const TTS_GRACE_MS = 10000; // Erzeugen und Abholen des Tons
// Rang im Sprachdienst: Antwort und Fund, Gebiet, Leitstelle, Hilfe.
const RANK = { 1: 'result', 2: 'result', 3: 'reply', 4: 'reminder', 5: 'hint' };

const SECTORS = {
  center: ['in der Mitte', 'in the centre'], n: ['im Norden', 'in the north'], ne: ['im Nordosten', 'in the northeast'],
  e: ['im Osten', 'in the east'], se: ['im Südosten', 'in the southeast'], s: ['im Süden', 'in the south'],
  sw: ['im Südwesten', 'in the southwest'], w: ['im Westen', 'in the west'], nw: ['im Nordwesten', 'in the northwest']
};
// Die Fundbezeichnung steht nur in der Sprache der Szene; die vier festen gibt es auch englisch.
const LABELS_EN = {
  'ein Fahrzeug abseits der kartierten Straße': 'a vehicle off the road',
  'eine Person im Gelände': 'a person out in the open',
  'ein luftfahrzeugähnliches Wrack im Gelände': 'what looks like an aircraft wreck',
  'ein kleines Boot auf der Wasserfläche': 'a small boat on the water'
};
const at = (id, lang) => (SECTORS[id] || SECTORS.center)[lang];
const nm = (value, lang) => {
  const n = value < 1 ? Math.max(0.1, Math.round(value * 10) / 10) : Math.round(value);
  if (lang) return `${n} nautical ${n === 1 ? 'mile' : 'miles'}`;
  return n === 1 ? 'eine Seemeile' : `${String(n).replace('.', ',')} Seemeilen`;
};
const min = (value, lang) => lang ? (value === 1 ? 'a minute' : `${value} minutes`) : value === 1 ? 'eine Minute' : `${value} Minuten`;
const clock = (value, lang) => lang ? `at your ${value} o'clock` : `auf ${value} Uhr`;
const next = (e, lang) => !e.nextSector ? '' : lang ? ` Let's carry on ${at(e.nextSector, 1)}.` : ` Machen wir ${at(e.nextSector, 0)} weiter.`;

const REASONS = {
  not_recognized: [['Ich kann es von hier noch nicht erkennen.', "I can't make it out from here."], ['Hm, das ist mir noch zu undeutlich.', "Hm, that's still too unclear for me."]],
  position_needed: [['Dafür brauche ich die genaue Stelle.', 'I need the exact spot for that.'], ['Ich muss wissen, wo das genau ist.', 'I need to know exactly where that is.']],
  too_vague: [['Das ist mir für eine Meldung noch zu vage.', "That's too vague for a report yet."], ['So kann ich das noch nicht weitergeben.', "I can't pass that on yet."]]
};
const REQUESTS = {
  overfly: [['Flieg bitte direkt drüber und sag mir Bescheid, wenn wir genau darüber sind.', "Please fly right over it and tell me when we're exactly above it."],
    ['Kannst du genau drüberfliegen und dich melden, wenn es unter uns ist?', "Can you fly directly over it and call out when it's below us?"]],
  circle: [['Flieg bitte einen engen Kreis um die Stelle.', 'Please fly a tight circle around the spot.'],
    ['Kreis bitte einmal eng darum, dann haben wir die Position.', 'Circle it tightly once, then we have the position.']],
  tighter_circle: [['Der Kreis war mir zu weit. Bitte noch einmal enger.', 'That circle was too wide for me. Once more, tighter please.'],
    ['Das war zu großzügig. Flieg bitte einen engeren Kreis.', 'That was too generous. Please fly a tighter circle.']]
};
const pick = (list, index) => list[index % list.length];

// Je Ereignis: Varianten mit Funktionen (deutsch, englisch).
const LINES = {
  ask_direction: [() => ['Wo genau? Links, rechts oder vor uns?', 'Where exactly? Left, right or ahead?'],
    () => ['Ich schaue. In welcher Richtung?', "I'm looking. Which direction?"], () => ['Auf welcher Seite siehst du es?', 'Which side do you see it on?']],
  look_closer: [0, 1].map(i => e => [0, 1].map(lang => `${e.request === 'tighter_circle' ? '' : `${pick(REASONS[e.reason] || REASONS.not_recognized, i)[lang]} `}${pick(REQUESTS[e.request] || REQUESTS.overfly, i)[lang]}`)),
  search_continues: [e => [`Gut, wir suchen weiter.${next(e, 0)}`, `Good, we keep searching.${next(e, 1)}`],
    e => [`Alles klar, wir bleiben dran.${next(e, 0)}`, `All right, we stay on it.${next(e, 1)}`]],
  already_found: [() => ['Wir haben den Fund schon bestätigt. Bleib nur noch kurz in der Nähe, dann ist die Lage aufgenommen.', "We've already confirmed the find. Just stay close for a moment while I record the scene."],
    () => ['Die Stelle ist schon gemeldet. Ich brauche nur noch einen Moment in der Nähe.', 'The spot is already reported. I just need another moment close by.']],
  site_reported_unconfirmed: [() => ['Gut, ich gebe die Stelle als unbestätigt an die Leitstelle weiter. Die Kräfte am Boden sehen nach.', "Okay, I'm passing the spot to the control centre as unconfirmed. The ground team will check it."],
    () => ['Dann melde ich sie, ausdrücklich unbestätigt. Darum kümmert sich das Bodenteam.', "Then I'll report it, explicitly unconfirmed. The ground team will take care of it."]],
  guidance_on: [e => e.to === 'area' ? [`Zum Suchgebiet ${clock(e.clock, 0)}, rund ${nm(e.distanceNm)}, etwa ${min(e.minutes, 0)}. Ich sage dir zwischendurch die Richtung.`, `The search area is ${clock(e.clock, 1)}, about ${nm(e.distanceNm, 1)}, roughly ${min(e.minutes, 1)}. I'll keep giving you the direction.`]
    : [`Schauen wir ${at(e.to, 0)} nach. Das liegt ${clock(e.clock, 0)}, rund ${nm(e.distanceNm)}.`, `Let's check ${at(e.to, 1)}. That's ${clock(e.clock, 1)}, about ${nm(e.distanceNm, 1)}.`]],
  guidance_off: [() => ['Gut, dann keine Richtungsansagen mehr.', 'Okay, no more directions then.'], () => ['Alles klar, du findest es allein.', "All right, you'll find it on your own."]],
  sector_selected: [e => [`Gut, dann suchen wir ${at(e.sector, 0)}.`, `Good, then we search ${at(e.sector, 1)}.`], e => [`Einverstanden, ${at(e.sector, 0)}.`, `Agreed, ${at(e.sector, 1)}.`]],
  circle_expected: [() => ['Gut, kreis eng darum, ich schaue runter.', "Good, circle it tightly, I'm looking down."], () => ['Alles klar, ich behalte die Stelle im Auge.', "All right, I'm keeping my eyes on the spot."]],
  target_confirmed: [e => [`Ja, jetzt sehe ich es auch: ${e.label}. Ich gebe die Position durch. Bleib bitte noch kurz in der Nähe, ich nehme die Lage auf.`, `Yes, now I see it too: ${LABELS_EN[e.label] || 'that is what we are looking for'}. I'm passing on the position. Please stay close for a moment while I record the scene.`],
    e => [`Das ist es: ${e.label}. Position geht an die Leitstelle. Halt dich noch einen Moment in der Nähe, damit ich alles notieren kann.`, `That's it: ${LABELS_EN[e.label] || 'exactly what we are looking for'}. The position goes to the control centre. Stay nearby for a moment so I can note everything.`]],
  site_dismissed: [e => e.by === 'pilot' ? [`Gut, dann war da nichts.${next(e, 0)}`, `Okay, then it was nothing.${next(e, 1)}`] : [`Da ist nichts, was zu unserem Auftrag passt.${next(e, 0)}`, `There's nothing there that fits our search.${next(e, 1)}`],
    e => e.by === 'pilot' ? [`Alles klar, gestrichen.${next(e, 0)}`, `All right, crossed off.${next(e, 1)}`] : [`Ich habe genau hingeschaut, das ist es nicht.${next(e, 0)}`, `I had a good look, that's not it.${next(e, 1)}`]],
  observer_sighting: [e => [`Moment, ${clock(e.clock, 0)} fällt mir etwas auf. ${pick(REQUESTS[e.request] || REQUESTS.overfly, 0)[0]}`, `Hold on, something catches my eye ${clock(e.clock, 1)}. ${pick(REQUESTS[e.request] || REQUESTS.overfly, 0)[1]}`],
    e => [`Schau mal ${clock(e.clock, 0)}, da könnte etwas sein. ${pick(REQUESTS[e.request] || REQUESTS.overfly, 1)[0]}`, `Look ${clock(e.clock, 1)}, there might be something. ${pick(REQUESTS[e.request] || REQUESTS.overfly, 1)[1]}`]],
  overflight_question: [() => ['War das eben die Stelle?', 'Was that the spot just now?'], () => ['Waren wir gerade genau drüber?', 'Were we right above it just now?']],
  suspect_prompt: [() => ['Was ist mit der Stelle von eben? Flieg noch einmal drüber, oder sag mir, dass da nichts war.', 'What about that spot from before? Fly over it again, or tell me it was nothing.'],
    () => ['Die Stelle ist noch offen. Schauen wir sie uns an, oder lassen wir sie?', 'That spot is still open. Do we check it or drop it?']],
  suspect_lapsed: [e => [`Die Stelle lasse ich als unklar stehen.${next(e, 0)}`, `I'll leave that spot as unclear.${next(e, 1)}`], e => [`Daraus werde ich nicht schlau, ich notiere sie als unklar.${next(e, 0)}`, `I can't make sense of it, I'm noting it as unclear.${next(e, 1)}`]],
  assessment_prompt: [e => [`Ich brauche noch einen Moment an der Fundstelle. Sie liegt ${clock(e.clock, 0)}, ${nm(e.distanceNm)}.`, `I need another moment at the site. It's ${clock(e.clock, 1)}, ${nm(e.distanceNm, 1)}.`]],
  approach_brief: [e => [`Gleich sind wir da. Das Suchgebiet beginnt ${clock(e.clock, 0)}. Such am besten in ruhigen, langen Bahnen, und ruf sofort, wenn dir etwas auffällt.`, `We're almost there. The search area starts ${clock(e.clock, 1)}. Calm, long legs work best, and call out right away if you notice anything.`],
    e => [`Das Suchgebiet kommt ${clock(e.clock, 0)} näher. Wir schauen beide raus. Wenn du etwas siehst, sag mir die Seite.`, `The search area is coming up ${clock(e.clock, 1)}. We both look outside. If you see something, tell me which side.`]],
  area_entered: [e => e.first ? ['Wir sind im Suchgebiet. Ab jetzt zählt jeder Blick nach draußen.', "We're in the search area. From now on every look outside counts."] : ['Gut, wir sind wieder im Gebiet.', "Good, we're back in the area."],
    e => e.first ? ['So, ab hier wird gesucht. Ich schaue rechts, du links, und wir reden miteinander.', 'Right, the search starts here. I look right, you look left, and we keep talking.'] : ['Wieder drin. Weiter geht es.', 'Back inside. On we go.']],
  area_left: [e => [`Wir sind aus dem Suchgebiet raus. Es liegt jetzt ${clock(e.clock, 0)}.`, `We've left the search area. It's now ${clock(e.clock, 1)}.`], e => [`Das Gebiet ist hinter uns, zurück geht es ${clock(e.clock, 0)}.`, `We're past the area, it's back ${clock(e.clock, 1)}.`]],
  off_course: [e => [`Wir entfernen uns gerade. Das Suchgebiet liegt ${clock(e.clock, 0)}, rund ${nm(e.distanceNm)}.`, `We're moving away. The search area is ${clock(e.clock, 1)}, about ${nm(e.distanceNm, 1)}.`], e => [`Fliegen wir einen Umweg? Zum Suchgebiet geht es ${clock(e.clock, 0)}.`, `Are we taking a detour? The search area is ${clock(e.clock, 1)}.`]],
  guidance: [e => [`${clock(e.clock, 0)[0].toUpperCase()}${clock(e.clock, 0).slice(1)}, noch ${nm(e.distanceNm)}.`, `${e.clock} o'clock, ${nm(e.distanceNm, 1)} to go.`]],
  control_hint: [e => e.number === 1 ? [`Die Leitstelle hat einen Hinweis bekommen, noch unbestätigt: Wir sollen ${at(e.sector, 0)} des Gebiets schauen.${e.revisit ? ' Dort waren wir schon, aber ein zweiter Blick lohnt sich.' : ''}`, `The control centre got a tip, still unconfirmed: we should look ${at(e.sector, 1)} of the area.${e.revisit ? " We've been there, but a second look is worth it." : ''}`]
    : [`Neues von der Leitstelle: Der Hinweis wird genauer, ${at(e.sector, 0)}, dort eher der Teil ${at(e.part, 0)}.${e.landmark ? ` In der Nähe von ${e.landmark}.` : ''}`, `News from the control centre: the tip is getting more precise, ${at(e.sector, 1)}, and there rather the part ${at(e.part, 1)}.${e.landmark ? ` Near ${e.landmark}.` : ''}`],
    e => e.number === 1 ? [`Die Leitstelle meldet sich. Ein Anrufer spricht von etwas ${at(e.sector, 0)}. Sicher ist das nicht.${e.revisit ? ' Da haben wir schon gesucht, aber schauen wir noch einmal.' : ''}`, `The control centre is calling. A caller mentions something ${at(e.sector, 1)}. It's not certain.${e.revisit ? " We've searched there, but let's look again." : ''}`]
      : [`Die Leitstelle grenzt es ein: ${at(e.sector, 0)}, dort am ehesten ${at(e.part, 0)}.${e.landmark ? ` Orientier dich an ${e.landmark}.` : ''}`, `The control centre narrows it down: ${at(e.sector, 1)}, most likely ${at(e.part, 1)} of that part.${e.landmark ? ` Use ${e.landmark} as a reference.` : ''}`]],
  suggest_sector: [e => [`${at(e.sector, 0)[0].toUpperCase()}${at(e.sector, 0).slice(1)} haben wir noch nicht genug gesehen. Wollen wir dort weitermachen?`, `We haven't seen enough ${at(e.sector, 1)} yet. Shall we continue there?`], e => [`Ich würde als Nächstes ${at(e.sector, 0)} schauen.`, `I'd look ${at(e.sector, 1)} next.`]],
  lower_request: [() => ['Kannst du etwas tiefer gehen? Von hier oben erkenne ich kaum Einzelheiten.', 'Can you go a bit lower? I can hardly make out details from up here.'], () => ['Etwas tiefer wäre gut, wenn es das Gelände zulässt.', 'A little lower would be good, if the terrain allows.']],
  end_question: [e => ({ pilot: ['Willst du die Suche wirklich beenden?', 'Do you really want to end the search?'], coverage: ['Wir haben das Gebiet gut abgesucht. Sollen wir die Suche beenden?', "We've covered the area well. Shall we end the search?"],
    left_area: ['Wir sind schon eine Weile draußen. Sollen wir die Suche beenden?', "We've been outside for a while. Shall we end the search?"] })[e.reason] || ['Wir suchen schon eine ganze Weile. Sollen wir es dabei belassen?', "We've been searching for quite a while. Shall we leave it at that?"],
    e => ({ pilot: ['Soll ich der Leitstelle sagen, dass wir aufhören?', "Shall I tell the control centre we're stopping?"], coverage: ['Viel mehr sehen wir hier nicht. Hören wir auf, oder drehen wir noch eine Runde?', "We won't see much more here. Do we stop, or make another round?"],
      left_area: ['Fliegen wir noch einmal hin, oder ist die Suche für uns vorbei?', 'Do we go back, or is the search over for us?'] })[e.reason] || ['Bisher nichts. Machen wir weiter, oder beenden wir die Suche?', 'Nothing so far. Do we carry on, or end the search?']]
};
// Suchende: Grund und Meldung ergeben zusammen einen Satzpaar-Baukasten.
const ENDED = {
  contact: ['Die Lage ist aufgenommen, die Position ist gemeldet. Den Rest übernehmen die Kräfte am Boden. Wir können zurückfliegen.', 'The scene is recorded and the position is reported. The ground team takes it from here. We can head back.'],
  unconfirmed_site: ['Ich habe die unbestätigte Stelle und die abgesuchten Bereiche gemeldet. Das Bodenteam sieht dort nach. Wir können zurückfliegen.', "I've reported the unconfirmed spot and the areas we searched. The ground team will check it. We can head back."],
  nothing: ['Ich melde der Leitstelle, wo wir gesucht haben. Gefunden haben wir nichts, die Kräfte am Boden machen weiter. Wir können zurückfliegen.', "I'm telling the control centre where we searched. We found nothing, and the ground team carries on. We can head back."]
};
const ENDED_UNVISITED = ['Dann melde ich der Leitstelle, dass wir das Suchgebiet nicht abgesucht haben. Fliegen wir zurück.', "Then I'll tell the control centre that we did not search the area. Let's head back."];
const ENDED_LEAD = { pilot: ['Gut, wir beenden die Suche.', 'Okay, we end the search.'], left_area: ['Wir sind auf dem Heimweg, ich schließe die Suche ab.', "We're on our way home, so I'm closing the search."], landed: ['Wir sind unten, damit ist die Suche beendet.', "We're down, so the search is over."] };
function ended(e, visited) {
  const lead = ENDED_LEAD[e.reason] || ['', ''];
  const body = !visited && e.reported === 'nothing' ? ENDED_UNVISITED : ENDED[e.reported] || ENDED.nothing;
  // Am Boden gibt es keinen Rückflug mehr.
  const strip = e.reason === 'landed' ? text => text.replace(/ (Wir können zurückfliegen|Fliegen wir zurück|We can head back|Let's head back)\.$/, '') : text => text;
  return [0, 1].map(lang => strip(`${lead[lang]} ${body[lang]}`.trim()));
}
const LABELS = { target_confirmed: 'Fund bestätigt', search_ended: 'Suchabschluss', control_hint: 'Hinweis der Leitstelle', area_entered: 'Suchgebiet', approach_brief: 'Suchgebiet', area_left: 'Suchgebiet',
  observer_sighting: 'Sichtung', look_closer: 'Sichtung', ask_direction: 'Sichtung', overflight_question: 'Sichtung', suspect_prompt: 'Sichtung', site_dismissed: 'Sichtung', suspect_lapsed: 'Sichtung',
  end_question: 'Suche beenden?', guidance: 'Richtung', guidance_on: 'Richtung', off_course: 'Richtung' };

/** Text eines Ereignisses: [deutsch, englisch] oder null. */
function lineOf(event, index = 0, view = null) {
  if (event?.type === 'search_ended') return ended(event, view?.ended?.areaVisited !== false);
  const variants = LINES[event?.type];
  return variants ? variants[index % variants.length](event) : null;
}
function hash(text) {
  let h = 2166136261;
  for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

function recipeFor(context, text) {
  return { schema: 'ga.mission-poi-voice-recipe.v1', missionId: context.missionId, kind: 'poi', enabled: true, audioEnabled: context.audioEnabled,
    taskDomain: 'search_and_rescue', prompt: '', fallbackText: text, playCue: false, speaker: context.speaker, textModels: context.textModels,
    ttsModels: context.ttsModels, ttsHedgeEnabled: context.ttsHedgeEnabled, ttsHedgeDelayMs: context.ttsHedgeDelayMs };
}
// Sätze mit Uhrzeit, Entfernung oder Sektor wiederholen sich kaum; sie gehören nicht in den Tonvorrat auf dem PC.
const cueOf = (context, lines, { now, label, events, priority, validSec }) => ({
  label, notBefore: now, sarV3: true, sarEvents: events, priority, expiresAt: now + validSec * 1000 + TTS_GRACE_MS,
  fixedLine: { de: lines[0], en: lines[1], keep: !/\d/.test(lines[0] + lines[1]) },
  resolvedRecipe: recipeFor(context, lines[0])
});

/**
 * Ereignisse eines Schritts als eine Ansage. `memory` merkt sich je Ereignis die letzte Variante, damit sich
 * nichts sofort wiederholt; sie gehört in den gespeicherten Zustand.
 */
function cues(context, events, { memory = {}, view = null, seed = '', now }) {
  const used = { ...memory }, spoken = [];
  for (const event of events) {
    const index = Number.isInteger(used[event.type]) ? used[event.type] + 1 : hash(`${seed}|${event.type}`) % 7;
    const lines = lineOf(event, index, view);
    if (!lines) continue;
    used[event.type] = index % 60;
    spoken.push({ event, lines });
  }
  if (!spoken.length || !context) return { cues: [], memory: used };
  const first = spoken.reduce((a, b) => b.event.priority < a.event.priority ? b : a).event;
  return { memory: used, cues: [cueOf(context, [0, 1].map(lang => spoken.map(s => s.lines[lang]).join(' ')), {
    now, label: LABELS[first.type] || 'Suche', events: spoken.map(s => s.event.type), priority: RANK[first.priority] || 'reply',
    validSec: Math.max(...spoken.map(s => s.event.validSec))
  })] };
}

/** Nachricht der Bodenteams auf dem Rückflug; der Text kommt fertig aus dem Nachspiel. */
const groundCue = (context, event, now) => cueOf(context, [event.text.de, event.text.en], { now, label: 'Nachricht vom Bodenteam',
  events: ['ground_team'], priority: RANK[event.priority] || 'reminder', validSec: event.validSec });

// ---------------------------------------------------------------- Auskunft auf Knopfdruck
const list = (ids, lang) => {
  const names = ids.map(id => at(id, lang));
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${lang ? 'and' : 'und'} ${names[names.length - 1]}`;
};
/** „Was fehlt noch?“ aus der öffentlichen Sicht. */
function statusLines(view) {
  const place = view.situation?.areaCenter;
  if (view.ended) return endedStatus(view);
  if (view.phase === 'approach') return place
    ? [`Wir sind noch auf dem Weg. Das Suchgebiet liegt ${clock(place.clock, 0)}, rund ${nm(place.distanceNm)}.`, `We're still on our way. The search area is ${clock(place.clock, 1)}, about ${nm(place.distanceNm, 1)}.`]
    : ['Erst einmal müssen wir ins Suchgebiet.', 'First we have to get to the search area.'];
  if (view.phase === 'assessment') return ['Der Fund ist bestätigt. Bleib noch kurz in der Nähe, dann ist die Lage aufgenommen und wir können heim.', 'The find is confirmed. Stay close for a moment, then the scene is recorded and we can go home.'];
  if (view.phase === 'suspect') return ['Wir haben eine offene Sichtung. Flieg genau drüber und melde dich dort, oder kreis eng darum. War da nichts, streichen wir sie.', "We have an open sighting. Fly right over it and call it, or circle it tightly. If it was nothing, we cross it off."];
  const open = view.sectors.filter(s => s.level === 'none').map(s => s.id), partial = view.sectors.filter(s => s.level === 'partial').map(s => s.id);
  const hint = view.hints[view.hints.length - 1];
  const tip = lang => !hint ? '' : lang ? ` The last tip pointed to somewhere ${at(hint.sector, 1)}.` : ` Der letzte Hinweis deutet auf etwas ${at(hint.sector, 0)}.`;
  if (open.length > 5) return [`Wir stehen noch am Anfang, das meiste ist offen. ${view.suggestedSector ? `Als Nächstes am besten ${at(view.suggestedSector, 0)}.` : 'Flieg ruhige Bahnen durch das Gebiet.'}${tip(0)}`, `We're just starting, most of it is open. ${view.suggestedSector ? `Best to look ${at(view.suggestedSector, 1)} next.` : 'Fly calm legs through the area.'}${tip(1)}`];
  if (open.length) return [`Noch nicht gesehen haben wir es ${list(open.slice(0, 3), 0)}${open.length > 3 ? ' und noch etwas mehr' : ''}.${tip(0)}`, `We haven't looked ${list(open.slice(0, 3), 1)}${open.length > 3 ? ' and a bit more' : ''} yet.${tip(1)}`];
  if (partial.length) return [`Überall waren wir schon einmal. Gründlicher schauen könnten wir noch ${list(partial.slice(0, 3), 0)}.${tip(0)}`, `We've been everywhere once. We could look more closely ${list(partial.slice(0, 3), 1)}.${tip(1)}`];
  return [`Das Gebiet ist gründlich abgesucht. Wenn du willst, beenden wir die Suche.${tip(0)}`, `The area is thoroughly searched. If you like, we end the search.${tip(1)}`];
}
function endedStatus(view, home = null) {
  const back = lang => !home ? (lang ? 'We can fly home.' : 'Wir können nach Hause fliegen.') : lang ? `Home is ${clock(home.clock, 1)}, about ${nm(home.distanceNm, 1)}.` : `Zurück geht es ${clock(home.clock, 0)}, rund ${nm(home.distanceNm)}.`;
  const what = { contact: ['Der Fund ist gemeldet, unsere Suche ist beendet.', 'The find is reported, our search is over.'], unconfirmed_site: ['Die unbestätigte Stelle ist gemeldet, unsere Suche ist beendet.', 'The unconfirmed spot is reported, our search is over.'] }[view.ended.reported]
    || ['Unsere Suche ist beendet.', 'Our search is over.'];
  return [0, 1].map(lang => `${what[lang]} ${back(lang)}`);
}
/** „Wo müssen wir hin?“, wenn keine Führung möglich ist: vor dem Start, ohne Position oder nach der Suche. */
function orientationLines(view, home = null) {
  return view.ended ? endedStatus(view, home) : statusLines(view);
}
function statusCue(context, view, action, { now, home = null, news = null }) {
  const lines = action === 'poi_orientation' ? orientationLines(view, home) : view.ended ? news ? [news.de.text, news.en.text] : endedStatus(view, home) : statusLines(view);
  return { ...cueOf(context, lines, { now, label: action === 'poi_orientation' ? 'Orientierung' : 'Missionsstatus', events: [], priority: 'reply', validSec: 30 }), action };
}

/** Abschied und Flugbuch, nur aus dem, was der Pilot weiß. */
function summary(view) {
  if (!view?.ended) {
    if (view?.found) return { ...SUMMARY.contact };
    return { ...SUMMARY.unfinished };
  }
  if (view.ended.reported === 'nothing' && !view.ended.areaVisited) return { ...SUMMARY.unvisited };
  return { ...SUMMARY[view.ended.reported] || SUMMARY.nothing };
}
/** Mit Nachspiel: Abschied samt letzten Nachrichten, Flugbuchzeile und Bericht. Ohne Suche im Gebiet bleibt das der erste Satz. */
function withAftermath(base, de, en) {
  const own = base.outcome === 'not_searched' ? base : null, lead = (text, fixed, first) => own ? text.replace(fixed, first) : text;
  const [firstDe, firstEn] = ['Das Suchgebiet haben wir nicht abgesucht.', 'We did not search the area.'];
  const [nothingDe, nothingEn] = ['Aus der Luft nichts gefunden.', 'Nothing found from the air.'];
  return { ...base, text: lead(de.logbook, nothingDe, firstDe), textEn: lead(en.logbook, nothingEn, firstEn), farewell: de.farewell, farewellEn: en.farewell,
    report: lead(de.report, nothingDe, firstDe), reportEn: lead(en.report, nothingEn, firstEn) };
}
const line = (outcome, searchComplete, text, textEn) => Object.freeze({ schema: 'sar-outcome.v3', searchComplete, outcome, text, textEn });
const SUMMARY = {
  contact: line('contact_reported', true, 'Wir haben den Fund bestätigt und die Position gemeldet. Die Kräfte am Boden haben übernommen.', 'We confirmed the find and reported the position. The ground team has taken over.'),
  unconfirmed_site: line('site_reported', true, 'Wir haben eine unbestätigte Stelle gemeldet, das Bodenteam sieht dort nach.', 'We reported an unconfirmed spot, the ground team is checking it.'),
  nothing: line('no_contact', true, 'Wir haben nichts gefunden und die abgesuchten Bereiche gemeldet. Die Kräfte am Boden suchen weiter.', 'We found nothing and reported the areas we searched. The ground team continues the search.'),
  unvisited: line('not_searched', false, 'Das Suchgebiet haben wir nicht abgesucht. Das wissen die Kräfte am Boden.', 'We did not search the area. The ground team knows that.'),
  unfinished: line('no_contact', false, 'Unsere Suche blieb ohne Abschluss, gefunden haben wir nichts. Die Kräfte am Boden suchen weiter.', 'Our search was not completed and we found nothing. The ground team continues the search.')
};

module.exports = { TTS_GRACE_MS, EVENT_TYPES: Object.freeze([...Object.keys(LINES), 'search_ended']), cues, lineOf, statusCue, statusLines, orientationLines, groundCue, summary, withAftermath, sectorName: id => at(id, 0) };
