'use strict';

// Der eine aktive Schritt fuer das Banner: was zu tun ist, Soll, Ist und was noch fehlt.
// Nur Anzeige. Grenzen, Fristen und Noten gehoeren weiter dem Detektor, die Pruefwerte kommen aus checks().
const angle = (a,b) => Math.abs(((a-b+540)%360)-180);
const finite = value => typeof value==='number' && Number.isFinite(value);
const hdg = value => String(Math.round((value+360)%360)%360).padStart(3,'0')+'°';
const ft = value => finite(value)?`${Math.round(value)} ft`:'–';
const course = value => finite(value)?hdg(value):'–';
const GRADES={good:'gut',average:'durchschnittlich',poor:'schlecht'};

// MSFS meldet eine Schraeglage nach links positiv.
function side(bankDeg) {
  if(!finite(bankDeg)) return '–';
  const value=Math.round(Math.abs(bankDeg));
  return value?`${value}° ${bankDeg>0?'links':'rechts'}`:'0°';
}
const value=(name,target,now,ok)=>({name,target,now,ok:ok!==false});
const seconds=ms=>`Noch ${Math.max(0,Math.ceil(ms/1000))} s`;

// Der wichtigste Wert steht vorn. An zweiter Stelle steht der erste, der gerade nicht passt, sonst der uebliche.
// Die Anzahl bleibt je Abschnitt gleich, damit nichts springt.
function pick(first,others) { return [first,others.find(item=>!item.ok)||others[0]].filter(Boolean); }

function step({recipe,ex,active,ready,startAvailable,stableSince,suspended,reference,checks:x,sample,holdMs,lastAt,turnGood,gate}) {
  const make=(id,action,values=[],rest='',progress=null)=>({id,action,values,rest,...(progress===null?{}:{progress:Math.max(0,Math.min(1,progress))})});
  if(suspended) return make('suspended','Auf gültige Flugdaten warten');
  const agl=minimum=>value('Höhe über Grund',`mindestens ${Math.round(minimum)} ft`,ft(sample.aglFt),finite(sample.aglFt)&&sample.aglFt>=minimum);
  if(gate) {
    if(!gate.distanceReady) return make('distance','Weiter vom Startplatz wegfliegen',
      [value('Entfernung',`mindestens ${gate.distanceRequired.toFixed(1)} NM`,finite(gate.distance)?`${gate.distance.toFixed(1)} NM`:'–',false)],
      '',finite(gate.distance)&&gate.distanceRequired>0?gate.distance/gate.distanceRequired:0);
    if(!gate.altitudeReady) return make('climb','Höher steigen',[agl(gate.altitudeRequired)],'',finite(sample.aglFt)?sample.aglFt/gate.altitudeRequired:0);
    return make('settle','Geradeaus und ruhig fliegen');
  }
  const height=(target,tolerance=x.altTolerance,ok=x.height)=>value('Höhe',`${Math.round(target)} ft ±${tolerance}`,ft(sample.altFt),ok);
  const heading=(target,tolerance,ok)=>value('Kurs',`${hdg(target)} ±${tolerance}°`,course(sample.hdg),ok);
  const bank=(limit,ok=finite(sample.bankDeg)&&Math.abs(sample.bankDeg)<=limit)=>value('Schräglage',`höchstens ${limit}°`,side(sample.bankDeg),ok);
  const stable=(since,sec)=>seconds(sec*1000-(since?Math.max(0,(lastAt||0)-since):0));

  if(!active) {
    if(ready) return make('starting','Es geht los');
    if(startAvailable) return make('start','Bereit zum Start',[value('Höhe','',ft(reference.altFt)),value('Kurs','',hdg(reference.headingDeg))]);
    if(!x.altitudeGate) return make('climb','Höher steigen',[agl(x.minimumAgl)],'',finite(sample.aglFt)?sample.aglFt/x.minimumAgl:0);
    const level=bank(Number(ex.maxBankDeg||8),x.bank),vertical=value('Steigen und Sinken','höchstens 350 ft/min',finite(sample.vsFpm)?`${Math.round(sample.vsFpm)} ft/min`:'–',x.stable);
    if(!x.bank) return make('level','Flügel waagerecht halten',[level,vertical]);
    if(!x.stable) return make('level','Höhe halten',[vertical,level]);
    return make('settle','Geradeaus und ruhig fliegen',[level,vertical],stable(stableSince,3));
  }
  const phase=active.phase;
  if(ex.type==='turn_180'||ex.type==='constant_bank_360') {
    const target=ex.type==='turn_180'?180:360;
    const direction=active.direction===-1||(!active.direction&&ex.direction==='left')?'links':active.direction===1||(!active.direction&&ex.direction==='right')?'rechts':'';
    if(phase==='rollout') {
      const goal=(reference.headingDeg+target)%360,tolerance=Number(ex.rolloutHeadingToleranceDeg||6),sec=Number(ex.stableSec||4);
      return make('rollout',`Ausleiten auf Kurs ${hdg(goal)}`,
        pick(heading(goal,tolerance,finite(sample.hdg)&&angle(sample.hdg,goal)<=tolerance),[height(reference.altFt),bank(Number(ex.rolloutBankDeg||12))]),
        stable(active.stableSince,sec),active.stableSince?((lastAt||0)-active.stableSince)/(sec*1000):0);
    }
    const bankOk=finite(sample.bankDeg)&&Math.abs(Math.abs(sample.bankDeg)-Number(ex.targetBankDeg||30))<=Number(ex.bankToleranceDeg||6);
    const g=Number(sample.gForce||1);
    return make('turn',direction?`${target}° nach ${direction} kurven`:`${target}° nach links oder rechts kurven`,
      pick(value('Schräglage',`${ex.targetBankDeg}°${direction?` ${direction}`:''} ±${ex.bankToleranceDeg||6}°`,side(sample.bankDeg),bankOk&&turnGood!==false),
        [height(reference.altFt),value('Belastung',`höchstens ${ex.maxG} G`,`${g.toFixed(1)} G`,g<=ex.maxG)]),
      `Noch ${Math.max(0,Math.round(target-(active.progressDeg||0)))}°`,(active.progressDeg||0)/target);
  }
  const keepCourse=heading(reference.headingDeg,x.headingTolerance,x.heading);
  if(ex.type==='altitude_step_hold') {
    const target=reference.altFt+(ex.direction==='descent'?-1:1)*Number(ex.altitudeStepFt||500);
    const level=bank(Number(ex.maxBankDeg),x.bank);
    const speed=finite(active.refIasKts)?[value('Fahrt',`${Math.round(active.refIasKts)} kt ±${ex.speedToleranceKts}`,finite(sample.iasKts)?`${Math.round(sample.iasKts)} kt`:'–',x.speed)]:[];
    if(phase==='altitude_change') {
      const missing=finite(sample.altFt)?Math.abs(sample.altFt-target):Number(ex.altitudeStepFt||500);
      return make('altitude_change',`Auf ${target} ft ${ex.direction==='descent'?'sinken':'steigen'}`,
        // Unterwegs ist die alte Hoehe kein Fehler.
        pick(height(target,x.altTolerance,true),[keepCourse,level]),
        x.height?stable(active.stableSince,Number(ex.stableSec)):`Noch ${Math.round(missing)} ft`,1-missing/Number(ex.altitudeStepFt||500));
    }
    const altitude=phase==='hold_final'?target:reference.altFt;
    return make(phase,'Höhe halten',pick(height(altitude),[keepCourse,level,...speed]),
      seconds(ex.holdSec*1000-(holdMs||0)),(holdMs||0)/(ex.holdSec*1000));
  }
  const altOk=limit=>finite(sample.altFt)&&Math.abs(sample.altFt-reference.altFt)<=limit;
  const headingOk=limit=>finite(sample.hdg)&&angle(sample.hdg,reference.headingDeg)<=limit;
  if(phase==='recovery') {
    const sinking=finite(sample.vsFpm)?Math.max(0,Math.round(-sample.vsFpm)):null;
    return make('recovery','Abfangen: Nase senken, Flügel gerade',
      pick(value('Überziehwarnung','aus',sample.stallState?'aktiv':'aus',!sample.stallState),
        [value('Sinken','unter 250 ft/min',sinking===null?'–':`${sinking} ft/min`,sinking!==null&&sinking<250),bank(Number(ex.maxRecoveryBankDeg||12))]),
      stable(active.stableSince,Number(ex.recoveryStableSec)),active.stableSince?((lastAt||0)-active.stableSince)/(ex.recoveryStableSec*1000):0);
  }
  if(phase==='approach'||phase==='hold_to_break') {
    const altitude=Number(ex.preBreakAltitudeToleranceFt||100),drift=Number(ex.maxHeadingDriftDeg||15);
    const limit=Number(ex.maxBankBeforeBreakDeg||15)+(phase==='hold_to_break'?12:0);
    return make(phase,phase==='approach'?'Langsamer werden, Höhe halten':'Weiter ziehen bis zum Strömungsabriss',
      pick(height(reference.altFt,altitude,altOk(altitude)),[bank(limit),heading(reference.headingDeg,drift,headingOk(drift))]));
  }
  return make('stabilize','Höhe und Kurs halten',
    pick(height(reference.altFt,60,altOk(60)),[heading(reference.headingDeg,8,headingOk(8)),bank(8)]),
    stable(active.stableSince,Number(ex.setupStableSec)),active.stableSince?((lastAt||0)-active.stableSince)/(ex.setupStableSec*1000):0);
}

// "Übung 1 von 2", eine Wiederholung oder eine Uebung ueber den Plan hinaus.
function position(recipe,s) {
  if(!s.exercises?.length||s.activeIndex>=s.exercises.length) return '';
  if(s.repeat) return 'Wiederholung';
  const planned=Math.max(1,Math.min(s.exercises.length,Math.round(Number(recipe.trainingRecipe.requiredCount||2))));
  // Gezählt wird, was geflogen ist: Der Pilot darf die Reihenfolge wählen.
  const flown=s.exercises.filter((ex,index)=>index!==s.activeIndex&&(ex.status==='complete'||GRADES[ex.grade])).length;
  return !s.requiredComplete&&flown<planned?`Übung ${flown+1} von ${planned}`:'Zusatzübung';
}
// Beste Note je geflogener Uebung.
function grades(s) {
  return (s.exercises||[]).filter(ex=>GRADES[ex.grade]).map(ex=>({id:ex.id,label:ex.label,grade:GRADES[ex.grade]}));
}
module.exports={step,position,grades,side};
