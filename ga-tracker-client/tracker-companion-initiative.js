'use strict';

// Shared decision logic. One instance per tracker pilot. Session changes discard
// flight state, but cannot bypass the pilot's rolling quiet-time limits.
const {initiativePacing}=require('../pax-companion-profile-core');
const minute=60000;
const limits=Object.freeze({
  stableMs:2*minute, rearmMs:30000, afterTalkMs:3*minute,
  windowMs:60*minute,
  sampleGapMs:5000, opportunityMs:20000,
  minAglFt:1500, maxBankDeg:10, maxVsFpm:250, minGsKts:30
});
const activity=['speaking','recording','confirmation','radio','warning','audioBusy'];
function cruiseTime(seconds) {
  if (!Number.isFinite(seconds) || seconds<0 || seconds>=86400) return '';
  const hour=seconds/3600;
  if (hour>=6 && hour<11) return 'morgens';
  if (hour>=18 && hour<22) return 'abends';
  return '';
}
function flightState(s) {
  if (typeof s.onGround!=='boolean') return 'unknown';
  if (s.onGround) return 'ground';
  if (![s.aglFt,s.vsFpm,s.bankDeg,s.gsKts].every(Number.isFinite)) return 'unknown';
  return s.aglFt>=limits.minAglFt && Math.abs(s.vsFpm)<=limits.maxVsFpm &&
    Math.abs(s.bankDeg)<=limits.maxBankDeg && s.gsKts>=limits.minGsKts ? 'stable' : 'maneuver';
}
function createInitiative({now=Date.now,random=Math.random,followup,desktop,previewOnly=false}={}) {
  let controller,playing,unwatch;
  function busy() {
    if (!desktop) return '';
    const status=desktop.snapshot(opportunity?.effectId);
    if (status.recording===undefined || status.radioHold===undefined) return 'desktop_unknown';
    if (status.warning===undefined || status.audioBusy===undefined) return 'audio_unknown';
    return ['recording','radioHold','warning','audioBusy'].find(key=>status[key]!==false);
  }
  function detach() {
    unwatch?.();
    unwatch=undefined;
  }
  let session,profileId,level,lastAt=-Infinity,lastClock=-Infinity,lastTalk=-Infinity;
  let stableSince,unstableSince,consumed=false,opportunity;
  let attempts=[];
  function quietPeriod(t,pace,requested=false) {
    if (!requested && t-lastTalk<limits.afterTalkMs) return 'recent_talk';
    while (attempts.length && t-attempts[0]>=limits.windowMs) attempts.shift();
    if (attempts.length>=pace.attempts) return 'hour_limit';
    if (attempts.length && t-attempts.at(-1)<pace.minutes*minute) return 'cooldown';
  }
  const spentTopics=new Set();
  let lastPoiDecision=-Infinity;

  function resetFlight() {
    stableSince=unstableSince=opportunity=undefined;
    consumed=false;
    spentTopics.clear();
  }
  function interrupt(reason) {
    const cancelled=!!opportunity;
    detach();
    const pending=controller;
    playing=opportunity=controller=undefined;
    pending?.abort();
    return {reason,cancelled};
  }
  function observe(s) {
    const t=now();
    if (!Number.isSafeInteger(t) || t<lastClock) {
      stableSince=unstableSince=undefined;
      return interrupt('clock');
    }
    lastClock=t;
    if (!Number.isSafeInteger(s?.observedAt) || s.observedAt>t || t-s.observedAt>limits.sampleGapMs ||
        s.observedAt<lastAt) {
      stableSince=unstableSince=undefined;
      return interrupt('telemetry');
    }
    const at=s.observedAt;
    const gap=at-lastAt>limits.sampleGapMs;
    if (gap) stableSince=unstableSince=undefined;
    lastAt=at;
    // Count conversation activity even on a transition sample that cancels a turn.
    if (s.speaking===true || s.recording===true || s.confirmation===true) lastTalk=t;
    const validSession=typeof s.sessionId==='string' && s.sessionId.length>0 &&
      s.freeFlight===true && s.muted===false && s.simPaused===false && s.inMenuOrMap===false &&
      Number.isInteger(s.initiative) && s.initiative>0 && s.initiative<=10;
    const changed=session!==s.sessionId || profileId!==s.profileId || level!==s.initiative;
    if (!validSession || changed) followup?.clear();
    if (!validSession && session===s.sessionId && s.freeFlight===true) {
      // A pause inside the same session cannot create a fresh opportunity.
      stableSince=unstableSince=undefined;
      return interrupt('inactive');
    }
    if (!validSession || changed) {
      const result=interrupt(validSession?'session_changed':'inactive');
      resetFlight();
      session=validSession?s.sessionId:undefined;
      profileId=validSession?s.profileId:undefined;
      level=s.initiative;
      if (!validSession || result.cancelled) return result;
    }
    if (desktop?.inputState().recording===true) lastTalk=t;
    const state=flightState(s);
    if (state!=='stable') {
      stableSince=undefined;
      if (state==='unknown') unstableSince=undefined;
      else {
        unstableSince??=at;
        if (at-unstableSince>=limits.rearmMs) consumed=false;
      }
      return interrupt(state);
    }
    unstableSince=undefined;
    stableSince??=at;
    if (gap && opportunity) return interrupt('telemetry');
    const poiMode=Object.hasOwn(s,'poi');
    const pace=initiativePacing(level);
    const requested=s.poi?.kind==='outing' && s.poi?.requested===true;
    if (opportunity && poiMode && opportunity.poiId!==s.poi?.id) return interrupt('poi_changed');
    if (!opportunity && poiMode && !s.poi) return {reason:'waiting_for_poi'};
    if (!opportunity && (poiMode ? spentTopics.has(requested?s.poi.id:s.poi.kind) : consumed)) return {reason:'consumed'};
    if (!opportunity && at-stableSince<limits.stableMs) return {reason:'settling'};
    // A sight encountered during a cooldown can still be relevant afterwards.
    // No queue scan, draw or model request until the quiet period has elapsed.
    if (poiMode && !opportunity) {
      // Several eligible objects can share a frame. A declined or blocked
      // topic must not turn into a rapid series of fresh draws.
      if (!requested && t-lastPoiDecision<limits.rearmMs) return {reason:'settling'};
      const reason=quietPeriod(t,pace,requested);
      if (reason) return {reason};
    }
    // Scan the playback queue only at a decision or while a clip is pending.
    // Unknown external radio can only yield a hypothetical result, never audio.
    const blocked=(s.guardSilent===true && 'guard') || busy() || activity.find(key=>s[key]!==false &&
      !(previewOnly && key==='radio' && s.radio===undefined));
    if (opportunity) {
      if (opportunity.time && opportunity.time!==cruiseTime(s.simLocalTimeSeconds)) return interrupt('time_changed');
      if (blocked || t>=opportunity.until) return interrupt(blocked || 'expired');
      return {reason:'pending'};
    }

    // A researched outing is a response to an agreed plan. Hold it while
    // the channel is occupied. Stability and rolling speech limits still apply.
    if (requested && blocked) return {reason:blocked};
    // Even a blocked or declined event is spent. No polling until a lucky draw.
    if (poiMode) {
      spentTopics.add(requested?s.poi.id:s.poi.kind);
      lastPoiDecision=t;
    }
    else consumed=true;
    const event=poiMode?'poi':'cruise';
    if (blocked) return {event,reason:blocked};
    if (!poiMode) {
      const reason=quietPeriod(t,pace,requested);
      if (reason) return {event,reason};
    }
    const draw=requested ? 0 : random();
    if (!Number.isFinite(draw) || draw<0 || draw>=pace.chance) return {event,reason:'silent'};
    attempts.push(t);
    if (previewOnly) return {event,reason:'would_speak'};
    controller=new AbortController();
    opportunity=Object.freeze({until:t+limits.opportunityMs,signal:controller.signal,time:cruiseTime(s.simLocalTimeSeconds),
      ...(poiMode ? {poiId:s.poi.id} : {}),
      ...(desktop ? {effectId:'companion:'+require('node:crypto').randomUUID()} : {})});
    if (desktop) {
      const current=opportunity;
      unwatch=desktop.watch(current.effectId,()=>cancel(current));
    }
    return {event,reason:'eligible',opportunity};
  }

  // Identity, not just the deadline, binds a hypothetical utterance to one event.
  function valid(token,expectedSession,expectedProfile) {
    const t=now();
    if (!token || token!==opportunity || (expectedSession!==undefined && session!==expectedSession)
        || (expectedProfile!==undefined && profileId!==expectedProfile)) return false;
    if (!Number.isSafeInteger(t) || t<lastClock || t-lastAt>limits.sampleGapMs || t>=token.until || busy()) {
      interrupt('expired');
      return false;
    }
    lastClock=t;
    return true;
  }
  function finish(token) {
    if (playing || !valid(token)) return false;
    detach();
    playing=opportunity=controller=undefined;
    return true;
  }
  // The caller supplies the existing abort-aware playback service. Only a
  // completed clip may open the one-turn conversational slot.
  async function play(token,reply,playback) {
    if (playing || !valid(token)) return false;
    playing=token;
    let stop;
    const aborted=new Promise(resolve=>{stop=()=>resolve(false);});
    token.signal.addEventListener('abort',stop,{once:true});
    const watchdog=setInterval(()=>valid(token),250);
    try {
      const completed=await Promise.race([playback(token.signal,token.effectId),aborted]);
      if (completed!==true || !valid(token)) return false;
      playing=undefined;
      if (!finish(token)) return false;
      if (reply) followup?.played(session,reply);
      return true;
    } catch { return false; }
    finally {
      clearInterval(watchdog);
      token.signal.removeEventListener('abort',stop);
      cancel(token);
    }
  }
  // Fast path for events between telemetry samples. A late cancellation
  // for an older utterance cannot stop a later one.
  function cancel(token) {
    return !!token && token===opportunity && interrupt('cancelled').cancelled;
  }
  function conversation() { lastTalk=now(); }
  function suspend(keepFlightState=false) {
    interrupt('suspended');
    if (!keepFlightState) stableSince=unstableSince=undefined;
  }
  function disconnect() {
    interrupt('disconnect');
    followup?.clear();
    session=profileId=undefined;
    resetFlight();
  }
  // Keep the active clip eligible for validation until it finishes or loses its POI.
  function canConsider(kind,id) {
    return !spentTopics.has(kind) || opportunity?.poiId===id;
  }
  return Object.freeze({observe,valid,finish,play,cancel,disconnect,suspend,conversation,canConsider,active:()=>opportunity?.poiId});
}
// No access to prompts, clips, profile data or coordinates. The only output is
// one bounded local diagnostic per cruise transition, including rejected ones.
function createInitiativePreview({now=Date.now,desktop,write}) {
  const policy=createInitiative({now,desktop,previewOnly:true,
    random:()=>require('node:crypto').randomInt(10)/10});
  let start;
  function observe(sample,initiative,speaking,confirmation,guardSilent) {
    if (!initiative) return;
    start??=sample.observedAt;
    const event=policy.observe({
      sessionId:'preview',initiative,freeFlight:true,muted:false,simPaused:false,inMenuOrMap:false,
      observedAt:sample.observedAt,onGround:sample.onGround,aglFt:sample.aglFt,
      bankDeg:sample.bankDeg,gsKts:sample.gsKts,vsFpm:sample.vsFpm,
      speaking,confirmation,guardSilent,radio:undefined,
      // Actual desktop/queue vetoes are read via the injected activity source.
      recording:false,warning:false,audioBusy:false
    });
    if (event.event) {
      const elapsed=Math.floor((sample.observedAt-start)/1000);
      try {
        write('COMPANION_PREVIEW elapsedSec='+elapsed+' event='+event.event+' reason='+event.reason+' externalRadio=unknown');
      } catch { /* A log failure does not reopen a consumed phase. */ }
    }
  }
  function end(reason) {
    if (start===undefined) return;
    if (reason==='paused' || reason==='muted' || reason==='audio_disabled') policy.suspend();
    else {
      start=undefined;
      policy.disconnect();
    }
  }
  return Object.freeze({observe,end,conversation:policy.conversation});
}
module.exports={createInitiative,createInitiativePreview,limits,flightState};
