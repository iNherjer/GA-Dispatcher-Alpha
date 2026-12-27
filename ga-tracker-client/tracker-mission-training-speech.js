'use strict';

// Spoken coaching is deliberately shorter than the detailed visual checklist.
// This module reads detector values; it never changes exercise criteria or phases.
const core = require('../mission-training-core.js').create({}, { now: () => 0 });
const tendency = require('./tracker-mission-training-tendency.js');
const history = require('./tracker-mission-training-history.js');
const finite = Number.isFinite;
const angle = (a,b) => Math.abs(((a-b+540)%360)-180);
function context(recipe,state) {
  const raw=state.checkpoint.procedureState.activeState;
  return {raw,a:raw.active,ex:core.normalizeExercise(recipe.trainingRecipe.exercises[raw.activeIndex]),sample:state.coaching?.sample||{}};
}
function memory(state) {
  return state.coaching.speech ||= {lastSpokenAt:null,lastFeedbackAt:null,lastCorrectionAt:null,lastKey:'',scope:'',candidate:'',since:0,corrected:false};
}
function mark(state,now) { memory(state).lastSpokenAt=now; }
const ENDED='Das Training ist für diesen Flug beendet.';
function instruction(recipe,state,starting=false) {
  const {raw,ex,a}=context(recipe,state);
  if(raw.ended)return ENDED;
  if(!ex)return 'Die Übungen sind abgeschlossen.';
  const direction=ex.direction==='left'?' nach links':ex.direction==='right'?' nach rechts':'';
  if(a && !starting) return phase(recipe,state) || (ex.type==='altitude_step_hold'
    ? 'Halte Kurs und Höhe stabil.' : ex.type==='stall_recovery'
      ? 'Arbeite ruhig weiter an der Stallübung.' : 'Führe die Kurve ruhig weiter und halte deine Höhe.');
  const maneuver=ex.type==='constant_bank_360'?`dem Vollkreis${direction}`:ex.type==='turn_180'?`der Kursumkehr${direction}`
    :ex.type==='altitude_step_hold'?'dem Geradeausflug':'der Stallübung';
  if(starting) return ex.type==='altitude_step_hold'?'Gut, halte jetzt Kurs und Höhe.'
    :ex.type==='stall_recovery'?'Gut, stabilisiere jetzt die Ausgangslage.'
      :`Gut, beginne jetzt mit ${maneuver}. Achte dabei auf deine Höhe.`;
  return `Als Nächstes beginnen wir mit ${maneuver}. Stabilisiere dich und sag mir Bescheid oder starte über das Banner, sobald du bereit bist.`;
}
// Vorschlag zu Beginn: einmal je Flug statt der ersten Ansage, mit Grund aus dem letzten Training und der Frage nach Wünschen.
const NAMES={constant_bank_360:['beim','dem','den','Vollkreis'],constant_bank_360_steep:['beim','dem','den','Vollkreis mit 45 Grad'],turn_180:['bei der','der','die','Kursumkehr'],
  altitude_step_hold:['beim','dem','den','Höhenwechsel'],stall_recovery:['bei der','der','die','Stallübung']};
function suggestion(recipe,state) {
  const plan=state.coaching?.suggestion,{raw}=context(recipe,state);
  if(!plan||plan.spoken)return '';
  plan.spoken=true;
  const list=recipe.trainingRecipe.exercises,ids=[raw.exercises[raw.activeIndex]?.id,...plan.ids].filter((id,index,all)=>id&&all.indexOf(id)===index);
  const names=ids.map(id=>NAMES[history.skill(list.find(ex=>ex.id===id))]).slice(0,3);
  if(names.length<2)return '';
  const [first,second,third]=names,last=plan.last[ids[0]],subject=SUBJECTS[last?.reason];
  const why=!last||last.grade==='good'?'':subject?`${first[0][0].toUpperCase()}${first[0].slice(1)} ${first[3]} hat zuletzt ${subject} noch nicht gestimmt. `
    :`${first[0][0].toUpperCase()}${first[0].slice(1)} ${first[3]} hat es zuletzt noch nicht geklappt. `;
  return `${why}Ich schlage vor, wir beginnen ${why?'damit':`mit ${first[1]} ${first[3]}`}${third?` und fliegen danach ${second[2]} ${second[3]}`:''}. `
    +`Möchtest du lieber ${(third||second)[2]} ${(third||second)[3]}, sag es mir. Sonst stabilisiere dich und gib Bescheid, sobald du bereit bist.`;
}
function phase(recipe,state) {
  const {ex,a}=context(recipe,state);
  if(!a||!ex)return '';
  if(ex.type==='turn_180'||ex.type==='constant_bank_360')return a.phase==='rollout'?'Jetzt sauber auf den Zielkurs ausleiten.':'';
  if(ex.type==='altitude_step_hold')return {
    hold_initial:'Halte Kurs und Höhe stabil.',
    altitude_change:ex.direction==='descent'?'Jetzt auf die Zielhöhe sinken. Halte dabei deinen Kurs.':'Jetzt auf die Zielhöhe steigen. Halte dabei deinen Kurs.',
    hold_final:'Zielhöhe erreicht. Halte Kurs und Höhe stabil.'
  }[a.phase]||'';
  return {stabilize:'Stabilisiere die Ausgangslage.',approach:'Jetzt langsam verzögern und die Höhe halten.',
    hold_to_break:'Das Abkippen abwarten.',recovery:'Abkippen erkannt. Anstellwinkel reduzieren und sauber abfangen.'}[a.phase]||'';
}
function notice(text) {
  if(!text)return '';
  if(/Sicherheitshöhe|mindestens.*AGL|Für die Einweisung/.test(text))return 'Für diese Übung brauchst du wieder mehr Höhe.';
  if(/pausiert/.test(text))return 'Training pausiert.';
  if(/Menü/.test(text))return 'Training pausiert. Kehre zum Flug zurück.';
  if(/am Boden/.test(text))return 'Das Training geht erst im Flug weiter.';
  if(/Flugdaten/.test(text))return 'Flugdaten unterbrochen. Bitte kurz warten.';
  if(/aktualisiert/.test(text))return 'Trainingsauswertung aktualisiert. Diesen Versuch bitte neu starten.';
  return 'Diesen Versuch setzen wir neu an. Stabilisiere die Ausgangslage.';
}
function deviation(recipe,state) {
  const {ex,a,sample:s}=context(recipe,state);
  if(!a||!ex)return null;
  const issue=(key,text)=>({key,text});
  const bank=Math.abs(s.bankDeg),heading=angle(s.hdg,a.startHeadingDeg);
  const height=(target,tolerance)=>finite(s.altFt)&&Math.abs(s.altFt-target)>tolerance
    ? issue('height',s.altFt>target?'Du steigst aus der Höhe. Korrigiere sanft.':'Du verlierst Höhe. Korrigiere sanft.') : null;
  if(ex.type==='turn_180'||ex.type==='constant_bank_360') {
    if(!['turning','rollout'].includes(a.phase))return null;
    if(finite(s.gForce)&&s.gForce>ex.maxG)return issue('g','Belastung reduzieren.');
    const altitude=height(a.startAltFt,ex.maxAltitudeDeltaFt);if(altitude)return altitude;
    if(a.phase==='rollout') {
      if(bank>ex.rolloutBankDeg)return issue('bank','Flügel waagerecht.');
      if(angle(s.hdg,a.targetHeadingDeg)>ex.rolloutHeadingToleranceDeg)return issue('heading','Den Zielkurs noch etwas korrigieren.');
    } else {
      if(state.coaching.turnDirectionGood===false)return issue('direction','Kurvenrichtung prüfen.');
      if(Math.abs(bank-ex.targetBankDeg)>ex.bankToleranceDeg)return issue('bank',bank>ex.targetBankDeg?'Etwas weniger Querneigung.':'Etwas mehr Querneigung.');
    }
  } else if(ex.type==='altitude_step_hold') {
    if(!['hold_initial','altitude_change','hold_final'].includes(a.phase))return null;
    if(a.phase!=='altitude_change') {
      const altitude=height(a.phase==='hold_final'?a.targetAltFt:a.startAltFt,ex.maxAltitudeDeltaFt);if(altitude)return altitude;
    }
    if(heading>ex.maxHeadingDeltaDeg)return issue('heading','Kurs halten.');
    if(bank>ex.maxBankDeg)return issue('bank','Flügel waagerecht.');
    // Climbing and descending change the speed; only level flight is judged.
    if(a.phase!=='altitude_change'&&finite(a.refIasKts)&&finite(s.iasKts)&&Math.abs(s.iasKts-a.refIasKts)>ex.speedToleranceKts)return issue('speed','Achte auf deine Geschwindigkeit.');
    if(a.phase==='altitude_change'&&Math.abs(s.altFt-a.targetAltFt)<=ex.maxAltitudeDeltaFt&&Math.abs(s.vsFpm)>350)return issue('leveloff','Jetzt auf der Zielhöhe abfangen.');
    if(a.phase==='altitude_change'&&Math.abs(s.vsFpm)>ex.maxVsFpm+250)return issue('vs',ex.direction==='descent'?'Sinkrate etwas reduzieren.':'Steigrate etwas reduzieren.');
  } else if(a.phase==='recovery') {
    if(s.stallState||(finite(s.aoaDeg)&&s.aoaDeg>ex.targetAoaDeg-2))return issue('stall','Anstellwinkel reduzieren.');
    if(bank>ex.maxRecoveryBankDeg)return issue('bank','Flügel waagerecht.');
    if(s.vsFpm<=-450)return issue('vs','Sinken abfangen.');
  } else {
    const altitude=height(a.startAltFt,a.phase==='stabilize'?60:ex.preBreakAltitudeToleranceFt);if(altitude)return altitude;
    const bankLimit=a.phase==='stabilize'?8:ex.maxBankBeforeBreakDeg+(a.phase==='hold_to_break'?12:0);
    if(bank>bankLimit)return issue('bank','Flügel waagerecht.');
    if(heading>(a.phase==='stabilize'?8:ex.maxHeadingDriftDeg))return issue('heading','Kurs halten.');
  }
  return null;
}
// Sprechpausen. overdue: Die Grenze ist trotz Warnung überschritten und der Wert kehrt nicht um; dann wartet die
// Korrektur nur diese Zeit und schweigt erst knapp vor „Gleich ausleiten“ (overdueCueSec), sonst käme sie in kurzen Kurven nie.
const PAUSE={any:8000,warning:20000,overdue:5000,overdueCueSec:3,sameWorse:15000,same:30000,advice:15000};
const ADVICE_REST_SEC=20;
const since=(at,now)=>at==null?Infinity:now-at;
/** Einmal je Messwert, bevor etwas gesagt wird: Verlauf fortschreiben und eine Empfehlung vormerken. */
function track(recipe,state,events,now,turbulencePct=null) {
  const {ex,a,sample}=context(recipe,state),m=memory(state);
  tendency.update(m,ex,a,sample,now,turbulencePct);
  if(!a){m.advice=null;return;}
  if(m.advice?.attempt!==a.startedAt)m.advice={attempt:a.startedAt,given:false,open:[]};
  for(const e of events)if(e.type==='training_abort_recommended')m.advice.open.push({criterion:e.criterion,direction:e.direction});
}
// Höchstens einmal je Versuch, nur solange der Wert noch deutlich daneben liegt, und nicht mehr kurz vor dem Ende.
function recommend(recipe,state,now) {
  const {ex,a}=context(recipe,state),m=memory(state);
  if(!a||!m.advice||m.advice.given||!m.advice.open.length)return '';
  const rest=tendency.remainingSec(ex,a,now);
  if(rest!==null&&rest<ADVICE_REST_SEC)return '';
  if(since(m.lastSpokenAt,now)<PAUSE.any||since(m.lastWarningAt,now)<PAUSE.advice||since(m.lastCorrectionAt,now)<PAUSE.advice)return '';
  const item=m.advice.open.find(({criterion,direction})=>
    a.evaluation?.criteria?.[criterion]?.[['high','right','steep'].includes(direction)?'plus':'minus']?.over?.[1]);
  if(!item)return '';
  m.advice.given=true;
  // Danach nicht gleich noch die Korrektur zum selben Wert.
  m.lastKey=item.criterion;m.lastCorrectionAt=now;m.lastFeedbackAt=now;
  tendency.remember(m,item.criterion,now);
  return advice(item);
}
function warning(recipe,state,now) {
  const {ex,a}=context(recipe,state),m=memory(state);
  if(!a||since(m.lastSpokenAt,now)<PAUSE.any||since(m.lastFeedbackAt,now)<PAUSE.warning||since(m.lastWarningAt,now)<PAUSE.warning)return '';
  const next=tendency.due(m,ex,a,now);
  if(!next)return '';
  tendency.remember(m,next.key,now);
  m.lastWarningAt=now;m.warnings=(m.warnings||0)+1;m.watch={kind:'warning',key:next.key,side:next.side};
  return next.text;
}
// Vergaservereisung: höchstens einmal je Flug, nie in einer Übung. Ob das Wetter danach ist, sagt sample.carbIcing
// (tracker-carb-icing.js); hier zählt nur, ob jetzt wenig Leistung oder ein längerer Sinkflug ansteht.
const CARB={sinkFpm:-300,sinkMs:15000,minAglFt:1000,landingMs:20000};
const CARB_TEXTS={
  low_power:'bevor du die Leistung zurücknimmst',descent:'solange du mit wenig Leistung sinkst',landing:'bevor du in den Sinkflug gehst'};
function carbOccasion(recipe,state,sample,now) {
  const {raw,ex}=context(recipe,state),c=state.coaching,watch=c.carb;
  const flight=state.flight||{},homeward=!!(flight.landingBriefDone||flight.aptLandingBriefDone);
  if(!homeward)watch.homeSince=null;else watch.homeSince??=now;
  const sinking=finite(sample.vsFpm)&&sample.vsFpm<=CARB.sinkFpm&&finite(sample.aglFt)&&sample.aglFt>CARB.minAglFt;
  if(!sinking)watch.sinkSince=null;else watch.sinkSince??=now;
  if(sinking&&now-watch.sinkSince>=CARB.sinkMs)return 'descent';
  if(homeward)return now-watch.homeSince>=CARB.landingMs&&finite(sample.aglFt)&&sample.aglFt>CARB.minAglFt?'landing':'';
  const lowPower=ex&&(ex.type==='stall_recovery'||(ex.type==='altitude_step_hold'&&ex.direction==='descent'));
  return lowPower&&raw.readyPrompted&&!raw.ready&&(!raw.requiredComplete||raw.optionalRequested)?'low_power':'';
}
function carbHeat(recipe,state,sample,now) {
  const {raw}=context(recipe,state),c=state.coaching,watch=c.carb||={said:false,sinkSince:null,homeSince:null};
  if(watch.said)return '';
  if(raw.active){watch.sinkSince=null;return '';}
  const when=carbOccasion(recipe,state,sample,now),risk=sample.carbIcing;
  if(!when||!['heat','ask'].includes(risk?.heat)||since(memory(state).lastSpokenAt,now)<PAUSE.any)return '';
  watch.said=true;watch.heat=risk.heat;watch.cause=risk.cause;
  return risk.heat==='heat'?`Bei diesem Wetter kann der Vergaser vereisen. Denk an die Vergaservorwärmung, ${CARB_TEXTS[when]}.`
    :`Bei diesem Wetter kann ein Vergaser vereisen. Hat dein Flugzeug eine Vergaservorwärmung? Dann denk daran, ${CARB_TEXTS[when]}.`;
}
// Diese Korrekturen dulden keinen Aufschub, auch nicht kurz vor dem nächsten Abschnitt.
const URGENT_KEYS=new Set(['g','stall','vs','leveloff']);
/** Gilt eine Warnung oder Korrektur noch, wenn sie gleich zu hören wäre? watch: {kind,key,side}, text: ihr Satz. */
function due(recipe,state,watch,text) {
  if(!watch)return true;
  if(watch.kind==='warning')return tendency.holds(memory(state),watch.key,watch.side);
  return deviation(recipe,state)?.text===text;
}
/** Merkmal der zuletzt gewählten Warnung oder Korrektur; nur einmal abholbar. */
function takeWatch(state) { const m=memory(state),watch=m.watch||null;m.watch=null;return watch; }
function feedback(recipe,state,now) {
  const {raw,ex,a}=context(recipe,state),m=memory(state);
  if(!a)return '';
  const scope=`${raw.activeIndex}:${raw.exercises[raw.activeIndex]?.attempts}:${a.phase}`;
  if(m.scope!==scope){m.scope=scope;m.candidate='';m.since=now;m.corrected=false;}
  const bad=deviation(recipe,state),key=bad?.key||'good';
  if(m.candidate!==key){m.candidate=key;m.since=now;}
  // Short excursions stay silent; spoken corrections leave room to fly.
  const warned=bad?tendency.warnedAt(m,key):null;
  const overdue=warned!=null&&warned===m.lastWarningAt&&!tendency.improving(m,key);
  if(now-m.since<3000 || since(m.lastSpokenAt,now)<(overdue&&m.lastSpokenAt===warned?PAUSE.overdue:PAUSE.any)
      || (m.lastFeedbackAt!=null&&now-m.lastFeedbackAt<30000))return '';
  // Kurz vor „Gleich ausleiten“ und dem nächsten Abschnitt stiehlt eine Korrektur diesem Satz den Platz.
  if(!URGENT_KEYS.has(key)&&tendency.cueSoon(ex,a,now,overdue?PAUSE.overdueCueSec:undefined))return '';
  if(bad) {
    if(m.lastKey===key&&m.lastCorrectionAt!=null&&now-m.lastCorrectionAt<60000)return '';
    // Vorgewarnt: Korrigiert der Pilot schon, bleibt es still, sonst folgt die Korrektur mit Abstand.
    if(warned!=null&&!overdue&&now-warned<(tendency.worsening(m,key)?PAUSE.sameWorse:PAUSE.same))return '';
    tendency.remember(m,key,now);
    m.lastKey=key;m.lastCorrectionAt=now;m.lastFeedbackAt=now;m.corrected=true;m.watch={kind:'correction',key};
    return bad.text;
  }
  if(m.corrected){m.corrected=false;m.lastKey='';m.lastFeedbackAt=now;return 'Passt wieder, so halten.';}
  return '';
}
// Fixed sentences for grade and reason. Numbers stay in the report; the AI wording follows in package T3.
const PLACES={entry:'Beim Einleiten',first_half:'In der ersten Hälfte',second_half:'In der zweiten Hälfte',rollout:'Beim Ausleiten',
  throughout:'Über die ganze Übung',hold_initial:'Beim Halten der Ausgangshöhe',climb:'Im Steigen',descent:'Im Sinken',
  level_off:'Beim Abfangen auf der Zielhöhe',hold_final:'Beim Halten der neuen Höhe',approach:'Beim Verzögern',
  hold_to_break:'Kurz vor dem Abkippen',recovery:'Beim Abfangen'};
const FAULTS={height:{high:'warst du zu hoch',low:'warst du zu tief'},target_altitude:{high:'warst du zu hoch',low:'warst du zu tief'},
  heading:{right:'bist du nach rechts vom Kurs abgekommen',left:'bist du nach links vom Kurs abgekommen'},
  bank:{steep:'war die Querneigung zu groß',shallow:'war die Querneigung zu klein',left:'hing die linke Fläche',right:'hing die rechte Fläche'},
  speed:{fast:'warst du zu schnell',slow:'warst du zu langsam'},g_load:{high:'war die Belastung zu hoch'}};
const RESULTS={rollout:{late:'Du hast zu spät ausgeleitet.',early:'Du hast zu früh ausgeleitet.'},
  height_loss:{high:'Beim Abfangen hast du viel Höhe verloren.'},recovery:{slow:'Das Abfangen war noch nicht sauber.'}};
const INCOMPLETE={not_started:'Die Kurve wurde nicht eingeleitet.',not_finished:'Die Kurve wurde nicht zu Ende geflogen.',
  no_rollout:'Du hast über den Zielkurs hinaus gedreht.',target_not_reached:'Die Zielhöhe wurde nicht erreicht.',
  not_stable:'Die Ausgangslage wurde nicht stabil.',speed_not_falling:'Die Fahrt ging nicht weiter zurück.',
  not_recovered:'Das Flugzeug kam nicht wieder in eine stabile Lage.',safety_altitude:'Die Sicherheitshöhe war unterschritten.'};
const ADVICE={height:{high:'Du bist deutlich zu hoch.',low:'Du bist deutlich zu tief.'},target_altitude:{high:'Du bist deutlich zu hoch.',low:'Du bist deutlich zu tief.'},
  heading:{right:'Du bist deutlich nach rechts vom Kurs abgekommen.',left:'Du bist deutlich nach links vom Kurs abgekommen.'},
  bank:{steep:'Die Querneigung ist deutlich zu groß.',shallow:'Die Querneigung ist deutlich zu klein.'}};
const GRADES={good:'gut',average:'durchschnittlich',poor:'schlecht'};
function reason(report) {
  if(report?.incomplete)return INCOMPLETE[report.incomplete]||'';
  const item=report?.criteria?.find(entry=>entry.id===report.reason);
  if(!item)return '';
  if(RESULTS[item.id])return RESULTS[item.id][item.direction]||'';
  const fault=FAULTS[item.id]?.[item.direction];
  return fault?`${PLACES[item.where]||'Unterwegs'} ${fault}.`:'';
}
// Vergleich mit dem vorigen Versuch, nur aus den gespeicherten Berichten und nur bei deutlichem Unterschied.
const SUBJECTS={height:'die Höhe',target_altitude:'die Zielhöhe',heading:'der Kurs',bank:'die Querneigung',speed:'die Fahrt',
  g_load:'die Belastung',rollout:'das Ausleiten',height_loss:'das Abfangen',recovery:'das Abfangen'};
const levelOf=grade=>core.grading.grades.indexOf(grade);
const LIMIT=200;
/** 1 = deutlich besser als davor, -1 = deutlich schlechter, 0 = kein klarer Unterschied oder nicht vergleichbar. */
function change(previous,report,id) {
  const [before,after]=[previous,report].map(item=>Array.isArray(item.criteria)?item.criteria.find(entry=>entry?.id===id):null);
  if(!before||!after)return 0;
  const size=item=>id==='g_load'?(item.maxDeviation>0?1+item.maxDeviation/core.grading.gStep:0):item.maxDeviation/item.limit;
  const steps=levelOf(before.grade)-levelOf(after.grade),gain=size(before)-size(after);
  if(levelOf(before.grade)<0||levelOf(after.grade)<0||!finite(gain))return 0;
  // Note und Messwert müssen in dieselbe Richtung zeigen; knapp über oder unter einer Notengrenze zählt nicht.
  if(steps)return Math.sign(steps)===Math.sign(gain)&&Math.abs(gain)>=0.25?Math.sign(steps):0;
  if(!levelOf(after.grade)||Math.abs(gain)<0.5)return 0;
  const longer=(after.durationSec||0)-(before.durationSec||0);
  return gain>0?(longer<=0?1:0):(longer>=0?-1:0);
}
/** Teilsätze ohne Punkt, der ausführlichere zuerst; [] ohne Vergleich. reports: gespeicherte Berichte derselben Übung. */
function comparison(reports,report) {
  if(!report||report.incomplete||!Array.isArray(reports))return [];
  const previous=reports.find(item=>item?.attempt===report.attempt-1);
  // Abgebrochen, unterbrochen oder nicht zu Ende geflogen: dazu gibt es keinen ehrlichen Vergleich.
  if(!previous||previous.incomplete)return [];
  const overall=Math.sign(levelOf(previous.grade)-levelOf(report.grade));
  const ids=[...new Set([report.reason,previous.reason])].filter(id=>SUBJECTS[id]);
  const better=ids.find(id=>change(previous,report,id)>0),worse=ids.find(id=>change(previous,report,id)<0);
  if(better&&worse)return SUBJECTS[better]===SUBJECTS[worse]?[]
    :[`${SUBJECTS[better]} war besser als im Versuch davor, ${SUBJECTS[worse]} schlechter`,
      overall<0?`${SUBJECTS[worse]} war schlechter als im Versuch davor`:`${SUBJECTS[better]} war besser als im Versuch davor`];
  if(better)return overall<0?[]:[`${SUBJECTS[better]} war besser als im Versuch davor`];
  return worse&&overall<=0?[`${SUBJECTS[worse]} war schlechter als im Versuch davor`]:[];
}
/** Hängt den Vergleich an das fertige Ergebnis: an den Grund mit Strichpunkt, sonst als eigener Satz. */
function compared(text,clauses,report) {
  if(!clauses?.length)return text;
  const join=clause=>{
    if(reason(report))return text.replace(/\.$/,`; ${clause}.`);
    const [first,...more]=text.split(/(?<=\.) /);
    return more.length?[first.replace(/\.$/,`; ${clause}.`),...more].join(' '):`${text} ${clause[0].toUpperCase()}${clause.slice(1)}.`;
  };
  return join(clauses.find(clause=>join(clause).length<=LIMIT)||clauses.at(-1));
}
function result(report,passed,event=null) {
  const why=reason(report);
  // Wiederholt: Der beste Versuch zaehlt, eine schwaechere Wiederholung aendert die Note nicht.
  if(passed&&event?.repeated&&report&&event.bestGrade&&event.bestGrade!==report.grade)
    return `Diesmal Note ${GRADES[report.grade]}, deine Note ${GRADES[event.bestGrade]} bleibt.${why?` ${why}`:''}`;
  if(!passed)return why?`Der Versuch zählt nicht. ${why}`:'Diesen Versuch setzen wir neu an. Stabilisiere die Ausgangslage.';
  if(report?.grade==='good'||!report)return 'Gut gemacht, die Übung ist geschafft.';
  return `Die Übung zählt, Note ${GRADES[report.grade]}.${why?` ${why}`:''}`;
}
function completed(report,apt) {
  return [`Die geplanten Übungen sind geflogen, zuletzt mit Note ${GRADES[report.grade]}; ${apt?'weiter zum Zielflugplatz.':'du kannst zurückfliegen oder wiederholen.'}`,reason(report)].filter(Boolean).join(' ');
}
function banner(report) {
  const why=reason(report);
  return report?`Letzter Versuch: ${GRADES[report.grade]?`Note ${GRADES[report.grade]}`:'zählt nicht'}.${why?` ${why}`:''}`:'';
}
function advice(event) { return `${ADVICE[event.criterion]?.[event.direction]||'Die Abweichung ist deutlich zu groß.'} Brich den Versuch besser ab und setz neu an, per Sprache oder Knopf.`; }
// Absagen und Bestätigungen der Trainingsbefehle; '' heißt: der bisherige feste Satz bleibt.
function reply(intent,result) {
  if(result.reason==='ended')return ENDED;
  if(intent==='training_end')return result.ok
    ? result.state?.exercises?.some(ex=>GRADES[ex.grade])?'In Ordnung, wir beenden das Training. Deine Noten bleiben.':'In Ordnung, wir beenden das Training.'
    : 'Das Beenden hat gerade nicht geklappt.';
  if(intent==='training_ready'&&result.reason==='active')return 'Du bist schon mitten in der Übung.';
  if(intent==='training_abort'&&result.ok&&!result.repeatEnded)
    return 'Übung abgebrochen. Geh zurück in eine ruhige Ausgangslage. Ich sage die Übung gleich noch einmal an; danach startest du sie erneut per Sprache oder Knopf.';
  return '';
}
// Antwort auf eine gewählte Übung; die Ansage der Übung folgt gleich danach.
function chosen(result) {
  if(result.ok)return 'In Ordnung, dann diese Übung.';
  return {ended:ENDED,active:'Du fliegst gerade noch eine Übung.',lined:'Die Übung ist schon als Nächstes dran.',flown:'Diese Übung hast du heute schon geflogen.'}[result.reason]||'Diese Übung gehört heute nicht zum Training.';
}
function again(result) {
  if(result.ok)return 'Gut, die Übung noch einmal. Der beste Versuch zählt.';
  return {active:'Du fliegst gerade noch eine Übung.',repeat_pending:'Eine Wiederholung ist schon angesetzt.',
    not_flown:'Diese Übung hast du heute noch nicht geflogen.'}[result.reason]||'Du hast heute noch keine Übung geflogen, die wir wiederholen können.';
}
module.exports={due,takeWatch,track,recommend,warning,comparison,compared,reply,again,chosen,suggestion,carbHeat,SUBJECTS,instruction,phase,notice,feedback,mark,reason,result,completed,banner,advice};
