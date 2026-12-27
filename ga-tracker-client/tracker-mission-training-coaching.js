'use strict';

// Tracker-only pilot guidance. The extracted original detector still owns phases,
// exercise results and optional exercises. This layer fixes continuity, waiting
// limits and hold clocks and publishes the same criteria used by the banner.
const bannerStep = require('./tracker-mission-training-step.js');
const procedure = require('../mission-training-core.js').create({}, { now: () => 0 });
const angle = (a,b) => Math.abs(((a-b+540)%360)-180);
const delta = (a,b) => ((b-a+540)%360)-180;
const hdg = value => String(Math.round((value+360)%360)%360).padStart(3,'0')+'°';
const finite = value => typeof value==='number' && Number.isFinite(value);
const raw = state => state.checkpoint.procedureState.activeState;
// Use the same effective limits as the detector, including persisted old recipes.
const exercise = (recipe,state) => procedure.normalizeExercise(recipe.trainingRecipe.exercises[raw(state).activeIndex]);
const SAMPLE_KEYS=['altFt','hdg','aglFt','bankDeg','vsFpm','iasKts','aoaDeg','stallState','pitchDeg','gForce','observedAt','departureDistanceNm','onGround','levers','gsKts','parkingBrake'];
function pickSample(sample) { return Object.fromEntries(SAMPLE_KEYS.map(k=>[k,sample[k]??null])); }
// Pilot reads altimeter and compass: use the indicated values, falling back to the true ones.
// The source stays fixed during an attempt so that a missing value never looks like a deviation.
function indicated(state,sample) {
  const c=init(state);
  if(!raw(state).active||!c.sources) c.sources={altitude:finite(sample.indicatedAltFt)?'indicatedAltFt':'altFt',heading:finite(sample.hdgMagDeg)?'hdgMagDeg':'hdg'};
  const altFt=sample[c.sources.altitude]??null,hdg=sample[c.sources.heading]??null;
  return {...sample,altFt,mslFt:altFt,hdg,headingDeg:hdg};
}
function init(state) {
  return state.coaching ||= {reference:null,history:[],notice:'',lastAt:null,holdMs:0,
    phaseKey:'',result:'',lastFeedbackAt:0,lastFeedbackKey:'',pendingNotice:''};
}
function minimum(recipe,ex,starting=false) { return procedure.minimumAglFt(recipe.trainingRecipe,ex,starting); }
function readyMinimum(recipe) { return procedure.readyMinimumAglFt(recipe.trainingRecipe); }
function departureMinimum(recipe) {
  const value=Number(recipe.trainingRecipe.minDepartureDistanceNm);
  return Number.isFinite(value)?value:5;
}
function altitudeGateMinimum(recipe,state,ex) {
  const s=raw(state);
  return Math.max(minimum(recipe,ex,!s.active),(!s.ready&&!s.requiredComplete)?readyMinimum(recipe):0);
}
function checks(recipe,state,sample) {
  const c=init(state), s=raw(state), ex=exercise(recipe,state), a=s.active;
  if(!ex || !c.reference) return null;
  const alt=a?.phase==='hold_final' || a?.phase==='altitude_change' ? a.targetAltFt : c.reference.altFt;
  const altTolerance=Number(ex.maxAltitudeDeltaFt||50), headingTolerance=Number(ex.maxHeadingDeltaDeg||5);
  const step=ex.type==='altitude_step_hold' ? procedure.altitudeStepChecks(ex,a||{
    startAltFt:c.reference.altFt,startHeadingDeg:c.reference.headingDeg,refIasKts:null},sample) : {};
  return {ex,a,alt,altTolerance,headingTolerance,
    height:finite(sample.altFt)&&Math.abs(sample.altFt-alt)<=altTolerance,
    heading:finite(sample.hdg)&&angle(sample.hdg,c.reference.headingDeg)<=headingTolerance,
    bank:finite(sample.bankDeg)&&Math.abs(sample.bankDeg)<=Number(ex.maxBankDeg||8),
    speed:!finite(a?.refIasKts)||(finite(sample.iasKts)&&Math.abs(sample.iasKts-a.refIasKts)<=Number(ex.speedToleranceKts||7)),
    altitudeGate:finite(sample.aglFt)&&sample.aglFt>=altitudeGateMinimum(recipe,state,ex),
    stable:finite(sample.vsFpm)&&Math.abs(sample.vsFpm)<=350,...step};
}
function prepare(recipe,state,sample) {
  const c=init(state), s=raw(state), ex=exercise(recipe,state);
  if(!ex)return null;
  c.sample=pickSample(sample);
  if (!c.reference && s.active) c.reference={exerciseId:ex.id,altFt:s.active.startAltFt,headingDeg:s.active.startHeadingDeg};
  // A turn starts from the pilot-selected heading at manual release.
  // While preparing, the displayed heading is a live preview, not a target to return to.
  // The preview shows the rounded values that the start will fix (50 ft, 5 degrees).
  if(!s.active && !s.ready && c.reference?.exerciseId===ex.id && finite(sample.hdg) && finite(sample.altFt)) setReference(c,ex,sample);
  const x=checks(recipe,state,sample), a=s.active, now=sample.observedAt;
  if(!finite(sample.altFt)||!finite(sample.hdg)||!finite(sample.bankDeg)||!finite(sample.vsFpm)||!finite(sample.aglFt)) return 'Flugdaten unvollständig. Durchgang unterbrochen; auf gültige Messwerte warten.';
  if(!a && x && !(x.height&&x.heading&&x.bank&&x.stable&&x.altitudeGate)) {
    s.startAvailable=false;s.preStartStableSince=0;
    if(s.ready) s.ready=false;
  }
  if(!a) {c.lastAt=now;return null;}
  // The detector owns limits, deadlines and grades. Here only the values for the banner are derived.
  const key=`${ex.id}:${s.exercises[s.activeIndex].attempts}:${a.phase}`;
  if(c.phaseKey!==key){c.phaseKey=key;c.holdMs=0;}
  c.lastAt=now;
  if(['hold_initial','hold_final'].includes(a.phase)) c.holdMs=Math.max(0,now-a.phaseStartedAt);
  else if(a.phase==='turning') {
    const directed=finite(a.prevHeadingDeg)?delta(a.prevHeadingDeg,sample.hdg)*a.direction:0;
    c.turnDirectionGood=directed>=-0.5 && (!ex.direction || ex.direction==='either' || (ex.direction==='left'?sample.bankDeg>0:sample.bankDeg<0));
  }
  return null;
}
function setReference(c,ex,sample) {
  const fixed=procedure.roundReference(sample.altFt,sample.hdg);
  c.reference={exerciseId:ex.id,altFt:fixed.startAltFt,headingDeg:fixed.startHeadingDeg};
}
function record(state,text,now) {
  if(!text)return;
  const c=init(state);c.history.push({at:now,text});c.history=c.history.slice(-30);
}
function after(recipe,state,sample,events) {
  const c=init(state),s=raw(state),ex=exercise(recipe,state);
  if(events.some(e=>e.type==='exercise_instruction')&&ex) {
    setReference(c,ex,sample);
    c.notice='';c.phaseKey='';c.turnDirectionGood=true;
  }
  if(events.some(e=>e.type==='exercise_started')&&s.active) {
    c.notice='';c.result='';c.turnDirectionGood=true;
    c.reference={exerciseId:ex.id,altFt:s.active.startAltFt,headingDeg:s.active.startHeadingDeg};
  }
  const x=checks(recipe,state,sample);
  if(!s.active&&x&&!(x.height&&x.heading&&x.bank&&x.stable&&x.altitudeGate)) {
    s.startAvailable=false;s.preStartStableSince=0;
    events=events.filter(e=>e.type!=='training_start_available');
  }
  if(events.some(e=>e.type==='phase_started'))c.holdMs=0;
  c.sample=pickSample(sample);
  return events;
}
// Geflogene Übungen bekommen im Banner je einen Knopf zum Wiederholen, offene einen zum Wählen, solange keine läuft.
function project(recipe,state) {
  const s=raw(state),view={...projectView(recipe,state),canEnd:!s.ended,grades:bannerStep.grades(s),selectable:state.progress?.selectable||[]},repeatable=state.progress?.repeatable||[];
  if(!repeatable.length) return view;
  // Zwischen den Übungen und danach bleibt das Banner dafür in der Luft sichtbar.
  if(!view.visible&&state.coaching.sample?.onGround===false) return {...view,visible:true,repeatable,
    instruction:view.instruction||'Geflogene Übungen kannst du beliebig oft wiederholen. Der beste Versuch zählt.'};
  return {...view,repeatable};
}
function projectView(recipe,state) {
  const c=init(state),s=raw(state),ex=exercise(recipe,state),a=s.active,sample=c.sample||{};
  const stepFor=input=>({position:bannerStep.position(recipe,s),step:bannerStep.step({recipe,ex,active:a,ready:s.ready,startAvailable:s.startAvailable===true,
    stableSince:s.preStartStableSince,suspended:c.suspended===true,reference:c.reference,sample,holdMs:c.holdMs,lastAt:c.lastAt,turnGood:c.turnDirectionGood,...input})});
  if(s.ended) return {visible:false,title:'Training beendet',rows:[],history:c.history,notice:'',
    instruction:`Du hast das Training beendet. Deine Noten bleiben. ${recipe.missionMode==='APT'?'Weiter zum Zielflugplatz und dort gemäß Flugplan landen.':'Du kannst jederzeit zurückfliegen.'}`};
  if(!ex || (s.requiredComplete&&!s.optionalRequested&&!a)) {
    const nextStep=recipe.missionMode==='APT'
      ? 'Weiter zum Zielflugplatz und dort gemäß Flugplan landen.'
      : 'Du kannst jederzeit zurückfliegen.';
    return {visible:false,title:'Training abgeschlossen',rows:[],history:c.history,notice:c.notice,
      instruction:`Die geplanten Übungen sind geflogen. ${nextStep} Zusatzübungen findest du im PAX-Menü.`};
  }
  if(!s.active && !s.readyPrompted && s.completedCount>0 && !s.repeat) return {visible:false,title:'Übung abgeschlossen',rows:[],history:c.history};
  if(!c.reference || c.reference.exerciseId!==ex.id) {
    const distanceRequired=departureMinimum(recipe);
    const altitudeRequired=altitudeGateMinimum(recipe,state,ex);
    const reserveText=ex.type==='stall_recovery'?` · einschließlich ${ex.startReserveFt} ft Startreserve`:'';
    const distance=sample.departureDistanceNm,agl=sample.aglFt;
    const distanceKnown=finite(distance),altitudeKnown=finite(agl),suspended=c.suspended===true;
    const distanceReady=(s.departureGatePassed||distanceRequired<=0||(distanceKnown&&distance>=distanceRequired))&&!suspended;
    const altitudeReady=altitudeKnown&&agl>=altitudeRequired&&!suspended;
    const distanceText=distanceKnown?`${distance.toFixed(1)} / ${distanceRequired.toFixed(1)} NM${suspended?' (letzter Messwert)':''}`:`nicht verfügbar / ${distanceRequired.toFixed(1)} NM`;
    const altitudeText=altitudeKnown?`${Math.round(agl)} / ${Math.round(altitudeRequired)} ft AGL${suspended?' (letzter Messwert)':''}`:`nicht verfügbar / ${Math.round(altitudeRequired)} ft AGL`;
    const distanceProgress=distanceRequired<=0?1:distanceKnown?Math.max(0,Math.min(1,distance/distanceRequired)):0;
    const rows=[
      {id:'distance',label:`Mindestens ${distanceRequired.toFixed(1)} NM vom Start entfernen`,status:suspended?'pending':distanceReady?'complete':distanceKnown?'error':'pending',progress:distanceProgress,detail:distanceText},
      {id:'altitude',label:`Mindestens ${Math.round(altitudeRequired)} ft AGL erreichen${reserveText}`,status:suspended?'pending':altitudeReady?'complete':altitudeKnown?'error':'pending',progress:altitudeKnown&&altitudeRequired>0?Math.max(0,Math.min(1,agl/altitudeRequired)):altitudeReady?1:0,detail:altitudeText}
    ];
    const missing=[];
    if(!distanceKnown)missing.push('Position/Entfernung');
    if(!altitudeKnown)missing.push('AGL-Höhe');
    const telemetryNotice=missing.length?`Flugdaten unvollständig: ${missing.join(' und ')} nicht verfügbar.`:'';
    const notice=[c.notice,telemetryNotice,suspended&&!c.notice?'Training pausiert. Auf gültige Simulatordaten warten.':''].filter(Boolean).join(' ');
    const instruction='Vor der Einweisung müssen Entfernung und Sicherheitshöhe passen.';
    return {...stepFor({gate:{distance,distanceRequired,distanceReady,altitudeRequired,altitudeReady}}),visible:true,title:'Training freischalten',phaseLabel:'Freigabe',rows,history:c.history,notice,instruction,
      currentInstruction:distanceReady&&altitudeReady?'Voraussetzungen erfüllt. Ausgangslage stabilisieren.':'Voraussetzungen für die Einweisung herstellen.',canRepeat:true,
      // Auch vor der Freigabe: Eine angesetzte Wiederholung lässt sich hier abbrechen, der Startknopf ist noch gesperrt.
      preparing:true,canAbort:!!s.repeat};
  }
  const x=checks(recipe,state,sample),phase=a?.phase||'preparation',done=s.exercises[s.activeIndex]?.status==='complete';
  const rows=[];const row=(id,label,status,progress=0,detail='')=>rows.push({id,label,status,progress:Math.max(0,Math.min(1,progress)),detail});
  const completedOr=(yes)=>yes?'complete':'error';
  const preparing=!a;
  row('altitude',`${preparing&&!s.ready?'Starthöhen-Vorschau':'Höhe'} ${c.reference.altFt} ft MSL · ±${x.altTolerance} ft`,preparing?completedOr(x.height):'complete',preparing&&x.height?1:0,`Aktuell ${Math.round(sample.altFt||0)} ft`);
  const headingPreview=preparing&&!s.ready;
  row('heading',headingPreview?`Startkurs bei „Übung starten“ festlegen · aktuell ${hdg(c.reference.headingDeg)}`:`Kurs ${hdg(c.reference.headingDeg)} · ±${x.headingTolerance}°`,preparing?completedOr(x.heading):'complete',preparing&&x.heading?1:0,`Aktuell ${hdg(sample.hdg||0)}`);
  const currentMinAgl=altitudeGateMinimum(recipe,state,ex);
  const reserveNote=!a&&ex.type==='stall_recovery'?` · einschließlich ${ex.startReserveFt} ft Startreserve`:'';
  row('ready',`Flügel waagerecht, Vertikalgeschwindigkeit ≤350 ft/min · mindestens ${currentMinAgl} ft AGL${reserveNote}`,a?'complete':s.startAvailable?'complete':x.bank&&x.stable&&x.altitudeGate?'active':'error',s.startAvailable||a?1:0,
    `${a?'Gestartet':s.startAvailable?'Bereit – Übung starten':'Drei Sekunden stabilisieren'} · Bank ${bannerStep.side(sample.bankDeg||0)} (max. ${ex.maxBankDeg||8}°), VS ${Math.round(sample.vsFpm||0)} ft/min, AGL ${Math.round(sample.aglFt||0)} ft`);
  let phaseLabel='Vorbereitung';
  const status=(current,past,ok=true)=>past?'complete':current?(ok?'active':'error'):'pending';
  const turn=ex.type==='turn_180'||ex.type==='constant_bank_360';
  if(turn) {
    const target=ex.type==='turn_180'?180:360;
    const direction=a?.direction===-1?'links':a?.direction===1?'rechts':ex.direction==='left'?'links':ex.direction==='right'?'rechts':'links oder rechts';
    const bankGood=finite(sample.bankDeg)&&Math.abs(Math.abs(sample.bankDeg)-Number(ex.targetBankDeg||30))<=Number(ex.bankToleranceDeg||6);
    row('turn',`${target}° ${direction} · Bank ${ex.targetBankDeg}° ±${ex.bankToleranceDeg||6}° · Höhe ±${x.altTolerance} ft · maximal ${ex.maxG} G · Abweichungen zählen in die Note`,status(['entry','turning'].includes(phase),phase==='rollout',x.height&&bankGood&&c.turnDirectionGood!==false&&Number(sample.gForce||1)<=ex.maxG),phase==='rollout'?1:(a?.progressDeg||0)/target,`${Math.round(a?.progressDeg||0)}° / ${target}° · Bank ${bannerStep.side(sample.bankDeg||0)}, Höhe ${Math.round(sample.altFt||0)} ft, ${Number(sample.gForce||1).toFixed(1)} G`);
    row('rollout',`${headingPreview?'Zielkurs-Vorschau':'Ausleiten auf'} ${hdg((c.reference.headingDeg+target)%360)} · ±${ex.rolloutHeadingToleranceDeg||6}°, Bank ≤${ex.rolloutBankDeg}°, Höhe ±${x.altTolerance} ft; ${ex.stableSec||4} s stabil`,status(phase==='rollout',done,x.height&&angle(sample.hdg||0,(c.reference.headingDeg+target)%360)<=Number(ex.rolloutHeadingToleranceDeg||6)&&Math.abs(sample.bankDeg||0)<=Number(ex.rolloutBankDeg||12)),a?.stableSince?((c.lastAt||0)-a.stableSince)/((ex.stableSec||4)*1000):0);
    phaseLabel={entry:'Kurve einleiten',turning:'Kurve fliegen',rollout:'Ausleiten'}[phase]||phaseLabel;
  } else if(ex.type==='altitude_step_hold') {
    const target=c.reference.altFt+(ex.direction==='descent'?-1:1)*Number(ex.altitudeStepFt||500);
    const speed=finite(a?.refIasKts)?`IAS ${Math.round(a.refIasKts)} ±${ex.speedToleranceKts} kt`:`Geschwindigkeit bei Übungsstart ±${ex.speedToleranceKts} kt halten`;
    const course=`Kurs ${hdg(c.reference.headingDeg)} ±${x.headingTolerance}°, Bank ≤${ex.maxBankDeg}°`;
    const limits=`${course}, ${speed} · Abweichungen zählen in die Note`;
    const actual=`Höhe ${Math.round(sample.altFt||0)} ft · Kurs ${hdg(sample.hdg||0)} · Bank ${bannerStep.side(sample.bankDeg||0)} · IAS ${finite(sample.iasKts)?Math.round(sample.iasKts)+' kt':'nicht verfügbar'} · VS ${Math.round(sample.vsFpm||0)} ft/min`;
    row('hold_initial',`${ex.holdSec} s auf ${c.reference.altFt} ft ±${x.altTolerance} ft halten · ${limits}`,status(phase==='hold_initial',['altitude_change','hold_final'].includes(phase),x.height&&x.heading&&x.bank&&x.speed),phase==='hold_initial'?c.holdMs/(ex.holdSec*1000):['altitude_change','hold_final'].includes(phase)?1:0,phase==='hold_initial'?`${Math.round(c.holdMs/1000)} / ${ex.holdSec} s · ${actual}`:['altitude_change','hold_final'].includes(phase)?'Erfüllt':'');
    row('altitude_change',`${ex.direction==='descent'?'Sinken':'Steigen'} auf ${target} ft MSL · Höhe ±${x.altTolerance} ft · VS maximal ${Number(ex.maxVsFpm)+250} ft/min · am Ziel ≤350 ft/min für ${ex.stableSec} s · ${course} · Abweichungen zählen in die Note`,status(phase==='altitude_change',phase==='hold_final',x.height?x.levelOff:x.change),phase==='hold_final'?1:phase==='altitude_change'?1-Math.abs((sample.altFt||0)-target)/ex.altitudeStepFt:0,actual);
    row('hold_final',`${ex.holdSec} s auf ${target} ft MSL · ±${x.altTolerance} ft halten · ${limits}`,status(phase==='hold_final',done,x.height&&x.heading&&x.bank&&x.speed),phase==='hold_final'?c.holdMs/(ex.holdSec*1000):0,phase==='hold_final'?`${Math.round(c.holdMs/1000)} / ${ex.holdSec} s · ${actual}`:'');
    phaseLabel={hold_initial:'Ausgangslage halten',altitude_change:'Höhenwechsel',hold_final:'Neue Höhe halten'}[phase]||phaseLabel;
  } else {
    const stages=['stabilize','approach','hold_to_break','recovery'],i=stages.indexOf(phase);
    const altDev=Math.abs((sample.altFt||0)-c.reference.altFt), headingDev=angle(sample.hdg||0,c.reference.headingDeg), bank=Math.abs(sample.bankDeg||0);
    const valid=[altDev<=60&&headingDev<=8&&bank<=8,
      altDev<=Number(ex.preBreakAltitudeToleranceFt||100)&&headingDev<=Number(ex.maxHeadingDriftDeg||15)&&bank<=Number(ex.maxBankBeforeBreakDeg||15),
      altDev<=Number(ex.preBreakAltitudeToleranceFt||100)&&headingDev<=Number(ex.maxHeadingDriftDeg||15)&&bank<=Number(ex.maxBankBeforeBreakDeg||15)+12,
      !sample.stallState&&(!finite(sample.aoaDeg)||sample.aoaDeg<=Number(ex.targetAoaDeg||12)-2)&&bank<=Number(ex.maxRecoveryBankDeg||12)&&sample.vsFpm>-250];
    [`Ausgangslage ${ex.setupStableSec} s stabilisieren · Höhe ±60 ft, Kurs ±8°, Bank ≤8°`,
      `Stall annähern · Höhe ±${ex.preBreakAltitudeToleranceFt} ft, Kurs ±${ex.maxHeadingDriftDeg}°, Bank ≤${ex.maxBankBeforeBreakDeg}° halten`,
      `Bis zum erkannten Break halten · Höhe ±${ex.preBreakAltitudeToleranceFt} ft, Kurs ±${ex.maxHeadingDriftDeg}°, Bank ≤${Number(ex.maxBankBeforeBreakDeg)+12}°`,
      `Recovery · Bank ≤${ex.maxRecoveryBankDeg}°, Stallwarnung beenden${finite(sample.aoaDeg)?`, AOA ≤${Number(ex.targetAoaDeg)-2}°`:''}, Sinkrate unter 250 ft/min · ${ex.recoveryStableSec} s stabil`]
      .forEach((label,j)=>{
        const stableSec=j===0?ex.setupStableSec:j===3?ex.recoveryStableSec:null;
        const elapsed=i===j&&valid[j]&&a?.stableSince?Math.max(0,(Number(sample.observedAt)-a.stableSince)/1000):0;
        const detail=`Höhe ${Math.round(sample.altFt||0)} ft · Kurs ${hdg(sample.hdg||0)} · Bank ${bannerStep.side(sample.bankDeg||0)} · VS ${Math.round(sample.vsFpm||0)} ft/min${finite(sample.aoaDeg)?` · AOA ${sample.aoaDeg.toFixed(1)}°`:''}${j===3?` · Stallwarnung ${sample.stallState?'aktiv':'aus'}`:''}`;
        row(stages[j],label,status(i===j,i>j,valid[j]),i>j?1:stableSec?elapsed/stableSec:0,
          i===j?`${stableSec?`${Math.round(elapsed)} / ${stableSec} s · `:''}${detail}`:'');
      });
    phaseLabel=['Stabilisieren','Stall annähern','Break abwarten','Recovery'][i]||phaseLabel;
  }
  if(c.notice&&!a) for(const r of rows)if(!['altitude','heading','ready'].includes(r.id))r.status='error';
  if(c.suspended) for(const r of rows)if(r.status!=='pending')r.status='error';
  const activeRow=rows.find(r=>r.status==='active'||r.status==='error');
  const instruction=`${ex.label}. ${rows.map((r,i)=>`${i+1}. ${r.label}`).join(' ')} ${preparing?'Stabilisiere die Ausgangslage. Kurs und Höhe laufen im Banner als Vorschau mit. Mit Übung starten legst du sie fest; dann beginnt die Fortschrittsanzeige.':''} ${String(ex.inflightTip || '').trim().slice(0,600)}`;
  return {...stepFor({checks:{...x,minimumAgl:currentMinAgl}}),visible:true,title:ex.label,phaseLabel,attempt:(s.exercises[s.activeIndex]?.attempts||0)+(a?0:1),rows,
    notice:c.notice||c.result||((s.exercises[s.activeIndex]?.attempts||0)>=Number(ex.maxAttempts||4)?'Mehrere Versuche: Anweisung erneut lesen. Bei Bedarf Durchgang abbrechen und in Ruhe neu ansetzen.':'')||(!x.altitudeGate?`Mindestens ${currentMinAgl} ft AGL erforderlich.`:''),instruction,
    currentInstruction:`${phaseLabel}. ${activeRow?.label||'Abschnitt abgeschlossen.'}`,history:c.history,canRepeat:true,preparing:preparing&&!s.ready,canStart:s.startAvailable===true&&!s.ready&&!c.suspended,canAbort:!!a||!!s.repeat};
}
module.exports={init,indicated,pickSample,prepare,after,project,record,minimum,readyMinimum,departureMinimum,altitudeGateMinimum,checks};
