'use strict';

// Spoken coaching is deliberately shorter than the detailed visual checklist.
// This module reads detector values; it never changes exercise criteria or phases.
const core = require('../mission-training-core.js').create({}, { now: () => 0 });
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
function feedback(recipe,state,now) {
  const {raw,a}=context(recipe,state),m=memory(state);
  if(!a)return '';
  const scope=`${raw.activeIndex}:${raw.exercises[raw.activeIndex]?.attempts}:${a.phase}`;
  if(m.scope!==scope){m.scope=scope;m.candidate='';m.since=now;m.corrected=false;}
  const bad=deviation(recipe,state),key=bad?.key||'good';
  if(m.candidate!==key){m.candidate=key;m.since=now;}
  // Short excursions stay silent; spoken corrections leave room to fly.
  if(now-m.since<3000 || (m.lastSpokenAt!=null&&now-m.lastSpokenAt<8000)
      || (m.lastFeedbackAt!=null&&now-m.lastFeedbackAt<30000))return '';
  if(bad) {
    if(m.lastKey===key&&m.lastCorrectionAt!=null&&now-m.lastCorrectionAt<60000)return '';
    m.lastKey=key;m.lastCorrectionAt=now;m.lastFeedbackAt=now;m.corrected=true;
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
function advice(event) { return `${ADVICE[event.criterion]?.[event.direction]||'Die Abweichung ist deutlich zu groß.'} Brich den Versuch besser ab.`; }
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
function again(result) {
  if(result.ok)return 'Gut, die Übung noch einmal. Der beste Versuch zählt.';
  return {active:'Du fliegst gerade noch eine Übung.',repeat_pending:'Eine Wiederholung ist schon angesetzt.',
    not_flown:'Diese Übung hast du heute noch nicht geflogen.'}[result.reason]||'Du hast heute noch keine Übung geflogen, die wir wiederholen können.';
}
module.exports={reply,again,instruction,phase,notice,feedback,mark,reason,result,completed,banner,advice};
