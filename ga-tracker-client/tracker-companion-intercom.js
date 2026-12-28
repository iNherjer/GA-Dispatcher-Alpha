'use strict';

const {createCompanionRuntime} = require('./tracker-companion-runtime');
const {createPaxSpeech} = require('./tracker-pax-speech');
const {createHash,randomUUID} = require('node:crypto');
const {normalizeCommand,createSelectionStore}=require('./tracker-companion-selection');
const changed = () => ({ok:false,error:'pax_recipient_changed'});
const off = {schema:'ga.companion-selection.v1',enabled:false};

// A recording belongs to one uninterrupted recipient epoch, even across A -> B -> A.
function createCompanionIntercom({pilotId, readRun, missionSpeech, voice, output, memory, previewLog, selectionDirectory, plannerProcess, lookout, random, core, tools, now=Date.now}) {
  const store=selectionDirectory && pilotId?.trim() ? createSelectionStore({directory:selectionDirectory,pilotId}) : null;
  const ideas=store && require('./tracker-companion-ideas').createIdeaStore({
    pilotId,directory:require('node:path').join(selectionDirectory,'companion-ideas'),now
  });
  let savedCommand=null, retryAt=0;
  const activity=require('./tracker-companion-activity').createCompanionActivity({now,output});
  let binding, expires=0, revision=0, selected='', used=false;
  // „Empfindlicher Magen“ je Profil (§23.13): Ein älterer Web-Stand meldet die Auswahl ohne den Wert, dann bleibt der letzte.
  const stomachs=new Map();
  // The control version is independent of audio preferences and conversation IDs.
  const instance=randomUUID();
  let profileId='', name='', mode='on', quietUntil=0, version=0, status=null;
  // Testschalter Umbau (Etappe 2a): neuer Gesprächskern nur für Gemini, sonst der bisherige Weg.
  const useCore=core==='v2' && voice?.provider==='gemini';
  // Abrufzähler je Flug und Modell (Codex-Audit v728): nur der neue Kern, Logzeile zum Flug- bzw. Sim-Ende.
  const callMeter = voice && useCore && typeof voice.fetchRemote==='function' ? require('./tracker-companion-call-meter').createCallMeter({log:previewLog}) : null;
  if (callMeter) voice={...voice, fetchRemote:callMeter.wrap(voice.fetchRemote)};
  if (core) previewLog?.(`COMPANION_CORE selected=${useCore?'v2':'legacy'}${useCore?'':core==='v2'?' reason=provider':' reason=switch'}`);
  // Gedächtnis (Etappe 4): eigene Langzeitdatei je Pilot und Profil, nur mit fileMemory des Profils.
  const coreRecall = voice && useCore && typeof voice.fetchRemote==='function' ? require('./tracker-companion-recall').createCompanionRecall({pilotId,
    directory:tools?.recallDirectory || null, fetchRemote:voice.fetchRemote, apiKey:voice.apiKey, now, log:previewLog,
    // Vergessen nimmt auch die gleichlautende Flugnotiz aus merken mit (Codex-Audit v728).
    onForget:text=>coreToolbox?.forgetNote?.(text),
    // Abrufzähler zu jedem Sitzungsende und Sicherungspunkt (Umbauplan §23.6).
    onEnd:reason=>callMeter?.flush(reason==='sim' ? 'sim_end' : reason)}) : undefined;
  let coreToolbox=null;
  const runtime = voice && (useCore ? require('./tracker-companion-core').createCompanionCore({
    pilotId, voice, now, report:previewLog,
    // Werkzeugkasten (Etappe 3): Datenquellen kommen vom Tracker, ohne sie bleibt der Kern beim Gespräch.
    // keep: ausdrückliches Merken über den Piloten geht direkt ins Langzeitgedächtnis (Feldtest v725).
    toolbox:tools ? coreToolbox=require('./tracker-companion-toolbox').createCompanionToolbox({...tools, pilotId, keep:coreRecall ? text=>coreRecall.keep(text) : null,
      // Gesprächsanfang aus früheren Treffen, im Takt der eigenen Bemerkungen (Umbauplan §23.14).
      memory:coreRecall?.opening || null,
      // Späterer Ausflug (Etappe 7): Platzarten und Tempo aus der Ausflugseinstellung der App, geflogener Ausflug ins Gedächtnis.
      outing:()=>savedCommand?.outing || null,
      onTripFlown:row=>coreRecall?.note(`Gemeinsam geplanten Ausflug von ${row.from} nach ${row.to} geflogen${row.activities.length ? `, vorgehabt: ${row.activities.join(', ')}` : ''}`.slice(0,200)),
      onTripPostponed:row=>coreRecall?.note(`Gemeinsam geplanten Ausflug nach ${row.to} zurückgestellt, nicht geflogen${row.reason ? ` (${row.reason})` : ''}${row.activities.length ? `, vorgehabt war: ${row.activities.join(', ')}` : ''}`.slice(0,200)),
      // Briefing des Ausflugs, wenn die Planung ruht (Umbauplan §22): ein Abruf Flash-Lite, sonst aus den Daten.
      tripBriefing:useCore && voice ? require('./tracker-companion-trip-briefing').createTripBriefing({fetchRemote:voice.fetchRemote,apiKey:voice.apiKey,log:previewLog}) : null,
      now, random, log:previewLog}) : undefined,
    recall:coreRecall,
    currentPlan:()=>output?.geminiPlan?.() ?? voice.geminiPlan,
    missionActive:()=>now()>=expires || !!readRun(),
    // Gestreamte Sprachausgabe in zwei Teilen (Etappe 2b, Umbauplan §18).
    streamSpeech:require('./tracker-companion-speech-stream').streamSpeech,
    // Derselbe Modell-Router wie bei Missionen: Testschalter und gemerkte Ausfälle gelten auch hier (§23.12).
    modelRouter:()=>output?.modelRouter?.() || null,
    // Sprechtaste, Funktaste, Warnungen und laufender Ton: entscheidet, ob sie von selbst etwas bemerkt (§23.13).
    activity,
    play:(audio,signal,onQueued,onHeard,onStarted)=>output.playCompanion(audio,signal,onQueued,onHeard,onStarted)
  }) : createCompanionRuntime({
    pilotId, voice, memory, ideas, plannerProcess, now, lookout, desktop:activity, random, report:previewLog,
    currentPlan:()=>output?.geminiPlan?.() ?? voice.geminiPlan,
    preview:!lookout && typeof previewLog==='function' ? require('./tracker-companion-initiative')
      .createInitiativePreview({now,desktop:activity,write:previewLog}) : null,
    missionActive:()=>now()>=expires || !!readRun(),
    play:(audio,signal,onQueued)=>output.playCompanion(audio,signal,onQueued)
  }));

  function refresh() {
    if (retryAt && now()>=retryAt) persist();
    if (expires && now() >= expires) {
      expires=0;
      name='';
      status=null;
      version++;
      runtime.configure(pilotId,off);
      runtime.disconnect();
    }
    if (expires && mode==='quiet' && now()>=quietUntil) {
      mode='on';
      quietUntil=0;
      runtime.mute(false);
    }
    let run;
    try { run=readRun(); }
    catch { run={}; }
    if (run && !binding?.mission) runtime?.disconnect();
    const state=runtime?.state();
    const session=!run && state?.sessionId;
    const key=run ? JSON.stringify([run.missionId,run.runId]) : session || '';
    if (binding?.key !== key) binding={key,since:now(),session,mission:!!(run?.missionId && run?.runId)};
    if (expires) {
      const reason=run ? 'mission' : state.reason || 'ready';
      const displayName=run ? '' : name;
      if (!status || status.reason!==reason || status.mode!==mode || status.name!==displayName) {
        status=Object.freeze({instance,version:++version,reason,mode,name:displayName});
      }
    }
    return binding;
  }

  function persist() {
    if (!store) return true;
    try { store.save(savedCommand,mode,quietUntil); retryAt=0; return true; }
    catch {
      retryAt=now()+30000;
      previewLog?.('COMPANION_SELECTION save_failed');
      return false;
    }
  }

  function apply(owner,input,restored) {
    if ((!runtime && !store) || owner!==pilotId) return false;
    let command;
    try { command=normalizeCommand(input); } catch { return false; }
    if (command.revision<revision) return false;
    // Der Magenwert zählt nicht zur Kennung: dieselbe Fassung kommt von älteren Web-Ständen ohne ihn.
    const {stomach,...identity}=command.selection;
    const value=createHash('sha256').update(JSON.stringify(identity)).digest('hex');
    if (revision===command.revision && value!==selected) return false;
    const owned=command.selection.profile?.id;
    if (owned && stomach===undefined && stomachs.has(owned)) command.selection.stomach=stomachs.get(owned);
    if (revision!==command.revision) runtime?.setTrip(null);
    refresh();
    if (runtime && !runtime.configure(owner,command.selection,command.helpRevision,command.outing).ok) return false;
    if (owned && command.selection.stomach!==undefined) stomachs.set(owned,command.selection.stomach);
    const changedSelection=command.revision!==revision || command.selection.stomach!==savedCommand?.selection.stomach || command.helpRevision!==savedCommand?.helpRevision
      || JSON.stringify(command.outing)!==JSON.stringify(savedCommand?.outing);
    savedCommand=command;
    // A changed selection invalidates old map controls even when the visible
    // name and status are identical. Periodic renewals must not churn versions.
    if (value!==selected) status=null;
    revision=command.revision;
    selected=value;
    used ||= command.selection.enabled;
    const profile=command.selection.enabled ? command.selection.profile : null;
    if (profileId!==(profile?.id || '')) {
      if (!profile) version++;
      profileId=profile?.id || '';
      mode='on';
      quietUntil=0;
      status=null;
    }
    name=profile?.name || '';
    if (restored && profile) {
      mode=restored.mode;
      quietUntil=restored.quietUntil;
    }
    if (!profile) runtime?.disconnect();
    expires=profile && runtime ? (store ? Infinity : now()+90000) : 0;
    if (profile && mode!=='on') runtime?.mute(true,mode==='off');
    refresh();
    if (restored) return true;
    return changedSelection ? persist() : !retryAt;
  }

  function configureCloud(owner,command) {
    // The relay supplies aircraft filters separately. Do not clear them on a cloud refresh.
    return apply(owner,{...command,outing:savedCommand?.outing},null);
  }

  function configure(owner,command) { return apply(owner,command,null); }

  function snapshot() {
    if (expires || retryAt) refresh();
    return status;
  }

  // Keep the ordering marker after deselection so an older poll cannot restore a name.
  function publicStatus() {
    return snapshot() || (used ? {instance,version,reason:'disabled'} : null);
  }

  function control(command) {
    const current=snapshot();
    // Never replay a tap against another profile, another tracker or a newer selection.
    if (!current || command.instance!==instance || command.version!==current.version
        || current.reason==='mission' || command.mode===mode || !['on','quiet','off'].includes(command.mode)) {
      return {ok:false,companion:current};
    }
    mode=command.mode;
    quietUntil=mode==='quiet' ? now()+600000 : 0;
    runtime.mute(mode!=='on',mode==='off');
    return {ok:persist(),companion:snapshot()};
  }

  async function handle(audio,options={}) {
    const recipient=refresh();
    const current=()=>refresh()===recipient;
    const at=options.capturedAt;
    if (!options.test) {
      if (!recipient.key) return {ok:false,error:'pax_not_available'};
      // Older desktops can keep talking to missions until a companion has been enabled.
      if (at==null ? used || !recipient.mission :
          !Number.isSafeInteger(at) || at<=recipient.since || at>now() || now()-at>60000) return changed();
      if (recipient.session) {
        // Acknowledge before the desktop HTTP deadline, keeping the session busy through playback.
        let queued;
        const ready=new Promise(resolve=>{ queued=transcript=>resolve({ok:true,...(typeof transcript==='string'?{transcript}:{})}); });
        const result=await Promise.race([runtime.ask(recipient.session,audio,queued,at),ready]);
        if (!current()) return changed();
        if (result.error==='busy') return {ok:false,error:'pax_answering'};
        if (result.error==='silent') return {ok:false,error:'pax_silent'};
        return {...result,companion:true};
      }
      if (!recipient.mission) return changed();
    }
    recipient.speech ||= createPaxSpeech({
      ...missionSpeech,
      getActiveRun:()=>current() ? missionSpeech.getActiveRun() : null,
      getExecutionView:()=>current() ? missionSpeech.getExecutionView() : {},
      submitIntent:request=>current() ? missionSpeech.submitIntent(request) : Promise.resolve(changed())
    });
    const result=await recipient.speech.handle(audio,options);
    return current() ? result : changed();
  }

  if (store) {
    try {
      const restored=store.load();
      if (restored) apply(pilotId,restored.command,restored);
    } catch { previewLog?.('COMPANION_SELECTION load_failed'); }
  }
  refresh();
  function flightIdeas(command) {
    refresh();
    if (!ideas || !expires || !profileId || profileId!==command.profileId || revision!==command.revision
        || !status || ['mission','status_unavailable'].includes(status.reason)
        || !['list','remove','start','stop','renew'].includes(command.operation)) return {ok:false};
    try {
      const library=ideas.open(profileId);
      const active=runtime.activeTrip();
      const ack={ok:true,profileId,revision};
      if (command.operation==='stop' || command.operation==='renew') {
        if (!active || active.token!==command.token) return {ok:false};
        if (command.operation==='stop') runtime.setTrip(null);
        else if (!active.bound) active.until=now()+120000;
        return {...ack,bound:!!active.bound};
      }
      if (command.operation==='start') {
        const {from,to}=command;
        const item=library.list().find(row=>row.id===command.ideaId);
        if (!item || from===to || ![from,to].every(code=>typeof code==='string' && /^[A-Z0-9-]{2,12}$/.test(code))) return {ok:false};
        const token=randomUUID();
        runtime.setTrip({token,id:item.id,from,to,region:item.to===to?item.region:undefined,reason:item.to===to?item.reason:'',extra:item.to===to?item.extra:undefined,until:now()+120000});
        return {...ack,token,bound:!!runtime.activeTrip()?.bound};
      }
      const items=command.operation==='remove' ? library.remove(command.ideaId) : library.list();
      if (command.operation==='remove') runtime.removeIdea(command.ideaId);
      if (active && !items.some(row=>row.id===active.id)) runtime.setTrip(null);
      const stamp=createHash('sha256').update(JSON.stringify(items)).digest('hex');
      return {ok:true,profileId,revision,stamp,...(stamp===command.stamp ? {} : {items})};
    } catch { return {ok:false}; }
  }
  return {configure,configureCloud,handle,refresh,snapshot,publicStatus,control,activity,flightIdeas,
    observe(sample) {
      if (sample?.completedFlight) callMeter?.flush('flight_end');
      if (!expires && !retryAt) return;
      const active=refresh();
      if (active.mission || !expires) return;
      runtime.observe(sample);
      refresh();
    },
    // Sim menu: keep a bound trip. Sim stop/close: end it.
    pause() { runtime?.pause(); refresh(); },
    disconnect() { runtime?.disconnect(); callMeter?.flush('sim_end'); refresh(); },
    // Trackerende (Umbauplan §23.6): Gibt es etwas zu sichern, meldet unsaved true; close sichert und wartet.
    unsaved() { return !!runtime?.unsaved?.(); },
    async close(reason='tracker_quit') { output?.flushCallCount?.(reason); await runtime?.close?.(reason); callMeter?.flush(reason); }};
}

module.exports={createCompanionIntercom};
