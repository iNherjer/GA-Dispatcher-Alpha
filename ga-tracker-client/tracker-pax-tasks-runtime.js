'use strict';
// Geplante Aufgaben des Pax im Missionsprozess (docs/Pax Tasks.md).
// - decide(): die Intercom hat `task` gewaehlt -> Planer-Abruf (Hauptprozess) -> Engine -> Zusage/Rueckfrage sprechen.
// - observe(): im Telemetrie-Takt Lage bauen, Engine ticken, faellige Aufgaben mit Werkzeugen ausfuehren und melden.
// Pilotenworte (Frage, task, spoken) nie ins Log; geloggt werden nur Art, Ausloeser, Werkzeuge, Zeiten.

const engineCore = require('../mission-pax-task-engine.js');
const registry = require('../mission-pax-task-registry.js');
const prompts = require('../mission-pax-task-prompts.js');
const radioCore = require('../radio-tuning-core.js');
const { weatherStates } = require('./tracker-weather-states.js');
const { checkLines, LINE_CHECK_MS } = require('./tracker-overflight.js');
const { norm: placeNorm } = require('./tracker-place-knowledge.js');

const SPEAK_GAP_MS = 8000;        // hoechstens eine Meldung je 8 s
const MAX_QUEUE = 8;
const TICK_MAX_S = 30;
const DUE_MAX_AGE_S = 180;      // faellige Meldung verfaellt nach 3 min Laufzeit ohne Sprechgelegenheit
const LANDED_MAX_GS_KT = 30;     // gelandet = am Boden nach dem Flug und ausgerollt (nicht erst im Stand: dort beginnt der Abschied)
const TASK_DUE = 'pax_task_due';
const DUE_QUESTION = '[Pax meldet sich]';

const finite = value => (value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value));
const clip = (value, max) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);

// deps: log, now, store, planPaxTask, tunePaxRadio, airspaceAhead, telemetry(), route() -> { plan, facts },
//   context(), flightState(snapshot), situation(snapshot, flightState), lookupData(id, snapshot), radioList(), nextRadio(),
//   surroundings (Kacheln fuer Fluss/Strasse/Grenze), offerStandby (Antwortzug v2: Funk nur nach Rueckfrage),
//   canSpeak(snapshot), submit(snapshot, cue, eventId, reason), speechQueued(), hadAirborne(), manifestAvailable(snapshot)
function createPaxTasksRuntime(deps = {}) {
  const log = typeof deps.log === 'function' ? deps.log : () => {};
  const now = typeof deps.now === 'function' ? deps.now : Date.now;
  const store = deps.store;
  let run = null; // { runId, engine, t, lastAt, fuelRate, queue, lastSpokeAt, busy, decided }

  function current(runId) {
    if (run && run.runId === runId) return run;
    const saved = store ? store.load(runId) : { t: 0, engine: { tasks: [], nextId: 1 } };
    run = { runId, engine: engineCore.createEngine(saved.engine), t: saved.t || 0, lastAt: null, fuelRate: engineCore.createFuelRate(),
      queue: [], lastSpokeAt: 0, busy: false, decided: new Set(), linesHit: new Set(), lineCheckAt: -Infinity, lineChecking: false };
    return run;
  }
  const persist = (entry, force) => { if (store) store.save(entry.runId, { t: entry.t, engine: entry.engine.exportState() }, now(), force); };

  // Lage fuer die Engine aus Telemetrie und Route (gleiche Route und Wegpunktwahl wie das EFB).
  function state(entry) {
    const fd = deps.telemetry() || {};
    const { plan, facts } = deps.route() || {};
    const waypoints = plan && Array.isArray(plan.waypoints) ? plan.waypoints.map(wp => clip(wp && wp.name, 60)) : [];
    const cum = waypoints.map((_, i) => (i === 0 ? 0 : finite(plan.legs?.[i - 1]?.endDistanceNm)));
    const nextIndex = facts && finite(facts.nextIndex) != null ? facts.nextIndex : null;
    const nextNm = facts ? finite(facts.nextNm) : null;
    const waypointsNm = waypoints.map((_, i) => (nextIndex == null || i < nextIndex || nextNm == null || cum[i] == null || cum[nextIndex] == null ? null
      : Math.max(0, nextNm + cum[i] - cum[nextIndex])));
    const totalNm = facts ? finite(facts.totalNm) : null;
    const remainingNm = facts ? finite(facts.remainingNm) : null;
    const dest = deps.destination ? deps.destination() || {} : {};
    const destNm = [dest.dArrivalNm, dest.dMissionNm, remainingNm].map(finite).find(value => value != null);
    const lbs = finite(fd.fuelWeightLbs);
    const onGround = fd.onGround === true;
    const gs = finite(fd.gsKts ?? fd.gs);
    return {
      t: entry.t, clockS: finite(fd.simLocalTimeSeconds), altFt: finite(fd.altFt ?? fd.mslFt ?? fd.alt), gsKt: gs, vsFpm: finite(fd.vsFpm), onGround,
      flown: deps.hadAirborne() === true,
      landed: onGround && (gs == null || gs < LANDED_MAX_GS_KT) && deps.hadAirborne() === true,
      waypoints, waypointsNm, nextIndex, destination: waypoints.length ? waypoints[waypoints.length - 1] : '', destNm: destNm ?? null,
      routeFraction: totalNm && remainingNm != null ? Math.max(0, Math.min(1, 1 - remainingNm / totalNm)) : null,
      airspacesAhead: [], lat: finite(fd.lat), lon: finite(fd.lon), linesHit: [...entry.linesHit],
      // Unbekannt (null) zaehlt hier wie bisher als nein.
      weather: Object.fromEntries(Object.entries(weatherStates(fd)).map(([key, on]) => [key, on === true])),
      fuel: { lbs, gal: finite(fd.fuelTotalGallons), lbsPerGal: finite(fd.fuelWeightPerGallonLbs) ?? finite(fd.fuelDensityLbsPerGal),
        enduranceMin: lbs != null ? entry.fuelRate.enduranceMin(lbs) : null, capGal: finite(fd.fuelCapacityGal),
        leftGal: finite(fd.fuelLeftGal), rightGal: finite(fd.fuelRightGal), leftCapGal: finite(fd.fuelLeftCapacityGal), rightCapGal: finite(fd.fuelRightCapacityGal) }
    };
  }

  function capabilities(snapshot) {
    const fd = deps.telemetry() || {};
    return {
      radio: typeof deps.tunePaxRadio === 'function',
      radioList: Boolean(deps.lookupData('check_radio', snapshot)),
      fuel: (finite(fd.fuelWeightLbs) || 0) > 0,
      airspace: Boolean(deps.airspaceAhead),
      weather: true,
      route: Boolean(deps.route()?.plan),
      manifest: Boolean(deps.lookupData('check_manifest', snapshot)),
      look: false // Hinausschauen bleibt die eigene Such-Aktion (Kartentreffer); als geplantes Werkzeug spaeter
    };
  }

  // Blick auf die Tankanzeige (Intercom-Frage nach dem Treibstoff): Menge und, wenn bekannt, Restflugzeit.
  function fuelText(snapshot) {
    if (!snapshot?.runId) return '';
    const s = state(current(snapshot.runId));
    const f = s.fuel;
    if (f.lbs == null || f.lbs <= 0) return '';
    // Standardflugzeuge liefern nur das Gewicht (resolveFuelWeightData): in Gallonen umrechnen wie die Aufgaben (AvGas 6 lbs/gal).
    const gal = f.gal != null ? f.gal : f.lbs / (f.lbsPerGal || 6);
    const pct = (value, cap) => (value != null && cap > 0 ? `, etwa ${Math.round(value / cap * 100)} % voll` : '');
    const amount = `${Math.round(gal)} Gallonen (${Math.round(gal * 3.785)} Liter, ${Math.round(f.lbs)} Pfund)${pct(gal, f.capGal)}`;
    const sides = f.leftGal != null && f.rightGal != null
      ? ` Linker Tank ${Math.round(f.leftGal)} Gallonen${pct(f.leftGal, f.leftCapGal)}, rechter Tank ${Math.round(f.rightGal)} Gallonen${pct(f.rightGal, f.rightCapGal)}.` : '';
    const endurance = f.enduranceMin != null
      ? `Beim jetzigen Verbrauch reicht das noch etwa ${Math.round(f.enduranceMin)} Minuten.`
      : 'Wie lange das reicht, laesst sich erst nach einigen Minuten im Flug am Verbrauch ablesen.';
    const dest = s.destNm != null ? ` Bis zum Ziel sind es noch ${Math.round(s.destNm)} NM.` : '';
    return `Tankanzeige: ${amount} an Bord.${sides} ${endurance}${dest}`;
  }

  // Fuer den Intercom-Prompt: Liste DEINE AUFGABEN (deutsche Kurzbeschreibung).
  function listLines(snapshot) {
    if (!snapshot?.runId) return [];
    const entry = current(snapshot.runId);
    const s = state(entry);
    return entry.engine.list().map(task => engineCore.describe(task, s).replace(/\s*\[[^\]]*\]$/, '').slice(0, 240));
  }

  const taskIds = snapshot => (snapshot?.runId ? current(snapshot.runId).engine.list().map(task => task.id) : []);

  // Wegpunkt nach Namen („naechster“ = 0): gleicher Name vor Teilnamen, was noch kommt vor dem, was schon vorbei ist.
  function waypointIndex(name, s) {
    const said = placeNorm(name);
    if (!said) return null;
    if (/^\d+$/.test(said) && Number(said) < s.waypoints.length) return Number(said);
    const words = said.split(' ');
    const rows = s.waypoints.map((title, index) => ({ index, title: placeNorm(title) })).filter(row => row.index > 0 && row.title);
    const hits = rows.filter(row => row.title === said).concat(rows.filter(row => words.every(word => row.title.split(' ').includes(word))));
    return (hits.find(row => s.nextIndex == null || row.index >= s.nextIndex) || hits[0])?.index ?? null;
  }

  // Antwortzug v2 (Umbauplan §26.17): fertiger Plan aus festen Werkzeugfeldern, kein Planer. Liefert den festen Satz.
  function apply(snapshot, input = {}) {
    if (!snapshot?.runId || !input.plan) return { ok: false, status: 'ignored' };
    const entry = current(snapshot.runId);
    const s = state(entry);
    const { waypointName, ...plan } = input.plan;
    if (waypointName != null) plan.waypoint = waypointName === '' ? 0 : waypointIndex(waypointName, s) ?? -1;
    const missing = (plan.trigger === 'airspace' && !deps.airspaceAhead) || (plan.trigger === 'line' && !deps.surroundings);
    const result = missing ? { kind: 'refused', reason: 'not_possible' } : entry.engine.apply({ ...plan, feasible: true }, clip(input.question, 400), s);
    const task = result.task;
    if (result.kind === 'changed') entry.linesHit.delete(task.id);
    log(`PAX_TASK apply op=${clip(plan.op, 10) || 'create'} result=${result.kind}${result.error ? ` reason=${result.error}` : ''}`
      + `${task ? ` trigger=${task.trigger} tools=${task.steps.map(step => step.tool).join('>')} repeat=${task.repeat ? 1 : 0}${task.repeatDropped ? ' repeatDropped=1' : ''}` : ''}`
      + `${result.count != null ? ` count=${result.count}` : ''} open=${entry.engine.list().length}`);
    persist(entry, true);
    return { ok: ['created', 'changed', 'cancelled'].includes(result.kind), status: result.kind, text: engineCore.resultText(result, input.language) };
  }

  // Fluss, Strasse, Grenze: hoechstens alle 15 s in der Luft die Kacheln unter dem Flugzeug (wie beim Freiflug-Passagier).
  function watchLines(entry, fd, observedAt) {
    const open = entry.engine.list().filter(task => task.trigger === 'line' && !entry.linesHit.has(task.id));
    if (!open.length || !deps.surroundings || fd.onGround !== false || entry.lineChecking || observedAt - entry.lineCheckAt < LINE_CHECK_MS) return;
    const lat = finite(fd.lat), lon = finite(fd.lon);
    if (lat == null || lon == null) return;
    entry.lineCheckAt = observedAt; entry.lineChecking = true;
    const ids = new Map(open.map(task => [task.line, task.id]));
    checkLines(deps.surroundings, { lat, lon, hdg: finite(fd.hdg) }, [...ids.keys()], line => entry.linesHit.add(ids.get(line)))
      .catch(() => {}).finally(() => { entry.lineChecking = false; });
  }

  function routeText(s) {
    if (!s.waypoints.length) return '';
    return `Route (Nummern wie im EFB): ${s.waypoints.map((name, i) => `${i} ${name || 'Wegpunkt'}${i === 0 ? ' (Start)' : i === s.waypoints.length - 1 ? ' (Ziel)' : ''}`).join(', ')}.`;
  }

  // Die Intercom hat `task` gewaehlt. question: Worte des Piloten (nur Speicher), effectId der stummen Entscheidung.
  async function decide(snapshot, input = {}) {
    if (!snapshot?.runId || !input.effectId) return { ok: false, status: 'ignored' };
    const entry = current(snapshot.runId);
    if (entry.decided.has(input.effectId)) return { ok: false, status: 'duplicate' };
    entry.decided.add(input.effectId);
    const question = clip(input.question, 400);
    const s = state(entry);
    const caps = capabilities(snapshot);
    const context = deps.context() || {};
    const flightState = deps.flightState(snapshot);
    const prompt = prompts.plannerPrompt({ base: context.baseContext || '', situationText: deps.situation(snapshot, flightState, { withTalk: false }), routeText: routeText(s),
      listText: entry.engine.numbered(s), question, spoken: input.spoken === true, capabilities: caps,
      talkText: prompts.talkText(snapshot.state?.voice?.paxConversation, now()) });
    const startedAt = now();
    let planned = { ok: false, error: 'planner_unavailable' };
    try { planned = typeof deps.planPaxTask === 'function' ? await deps.planPaxTask({ prompt, schema: registry.schema(caps) }) : planned; }
    catch (error) { planned = { ok: false, error: clip(error?.message, 60) || 'planner_failed' }; }
    const ms = now() - startedAt;
    // Mission in der Zwischenzeit beendet oder gewechselt: nichts anlegen, nichts schreiben.
    if (run !== entry) { log(`PAX_TASK plan stale=1 ms=${ms}`); return { ok: false, status: 'stale' }; }
    let spoken;
    if (!planned || !planned.ok || !planned.plan) {
      log(`PAX_TASK plan ok=0 error=${clip(planned?.error, 60) || 'planner_failed'} ms=${ms}`);
      spoken = engineCore.askBackText('planner_failed', 'de');
    } else {
      const plan = planned.plan;
      // Engine mit frischer Lage (der Abruf dauerte ~1 s).
      const result = entry.engine.apply(plan, question, state(entry));
      const task = result.task;
      log(`PAX_TASK plan op=${clip(plan.op, 10) || '-'} result=${result.kind}${result.error ? ` reason=${result.error}` : ''}${result.reason ? ` reason=${clip(result.reason, 30)}` : ''}`
        + `${task ? ` trigger=${task.trigger} tools=${task.steps.map(step => step.tool).join('>')} repeat=${task.repeat ? 1 : 0}${task.repeatDropped ? ' repeatDropped=1' : ''}` : ''}`
        + `${result.count != null ? ` count=${result.count}` : ''} open=${entry.engine.list().length} model=${clip(planned.model, 40)} ms=${ms}`);
      persist(entry, true);
      spoken = result.kind === 'ask_back' ? engineCore.askBackText(result.error, 'de') : prompts.speakable(plan.spoken) || (result.kind === 'refused' ? 'Das kann ich leider nicht.' : 'Mach ich.');
    }
    // Gesprochen wie die Abwehr-Antwort: fester Text (bei englischer Mission uebersetzt die Stimme ihn).
    const cue = { kind: 'pax_query', action: input.action, prompt: null, label: 'Frage', question: input.cueQuestion || question, delayMs: 0,
      fallbackText: spoken.slice(0, 400), afterEffectId: input.effectId };
    const result = deps.submit(snapshot, cue, `${snapshot.runId}:task:${input.effectId}`, 'intent:pax_task');
    if (result?.ok) deps.speechQueued();
    return { ok: result?.ok === true, status: 'planned' };
  }

  // Werkzeuge einer faelligen Aufgabe ausfuehren. Liefert [{ tool, ok, text }] (Text nur fuer den Prompt, nie ins Log).
  async function runTools(snapshot, task) {
    const out = [];
    let found = null;
    for (const step of task.steps) {
      if (step.tool === 'remind') continue;
      if (step.tool === 'radio_lookup') {
        const list = deps.radioList();
        found = list ? deps.pickFrequency(list, step.station) : null;
        const data = deps.lookupData('check_radio', snapshot);
        out.push({ tool: step.tool, ok: Boolean(data), text: data ? `Gesucht: ${step.station || 'Ziel'}${found ? ` (passend: ${found.station} ${found.value})` : ''}\n${data}` : 'Funk-Liste: dort steht gerade nichts.' });
      } else if (step.tool === 'radio_standby') {
        const value = step.frequency != null ? Number(step.frequency).toFixed(3) : found?.value || null;
        const index = step.radio === 'COM2' ? 2 : 1;
        let ok = false; let reason = 'no_frequency';
        // Antwortzug v2: nie von selbst drehen; die Meldung endet mit der festen Rueckfrage, gestellt wird nach dem Ja.
        if (value && deps.offerStandby === true) {
          log(`PAX_TASK radio_standby offered=1 com=${index}`);
          out.push({ tool: step.tool, ok: false, offer: { value, station: step.frequency == null ? clip(found?.station, 80) : '', com: index },
            text: `Funkgeraet: gefunden ist ${value}${found && step.frequency == null ? ` (${found.station})` : ''}, noch nicht eingestellt.` });
          continue;
        }
        if (value) {
          try { radioCore.normalize({ kind: 'COM', index, slot: 'standby', value }); reason = ''; } catch (error) { reason = 'invalid'; }
          if (!reason) {
            try {
              const tuned = await deps.tunePaxRadio({ index, value });
              ok = tuned?.ok === true; reason = ok ? '' : clip(tuned?.error, 40) || 'failed';
            } catch (error) { reason = 'failed'; }
          }
        }
        log(`PAX_TASK radio_standby ok=${ok ? 1 : 0} com=${index}${reason ? ` reason=${reason}` : ''}`);
        out.push({ tool: step.tool, ok, text: ok ? `Funkgeraet: ${value}${found && step.frequency == null ? ` (${found.station})` : ''} auf COM${index} STANDBY gestellt, bestaetigt; umschalten muss der Pilot.`
          : value ? `Funkgeraet: ${value} liess sich auf COM${index} nicht einstellen.` : 'Funkgeraet: nichts eingestellt, auf der Funk-Liste war keine passende Frequenz.' });
      } else if (['manifest_lookup', 'mission_status', 'nearest_airports'].includes(step.tool)) {
        const id = { manifest_lookup: 'check_manifest', mission_status: 'check_mission_status', nearest_airports: 'check_nearest' }[step.tool];
        const data = deps.lookupData(id, snapshot);
        out.push({ tool: step.tool, ok: Boolean(data), text: data || 'Dort steht dazu gerade nichts.' });
      }
    }
    return out;
  }

  // Im Telemetrie-Takt. observedAt in ms.
  function observe(snapshot, observedAt) {
    try {
      if (!snapshot?.runId) return;
      const entry = current(snapshot.runId);
      const fd = deps.telemetry() || {};
      const running = fd.simPaused !== true && fd.inMenuOrMap !== true;
      const delta = running && entry.lastAt != null && observedAt > entry.lastAt ? Math.min(TICK_MAX_S, (observedAt - entry.lastAt) / 1000) : 0;
      entry.lastAt = observedAt;
      entry.t += delta;
      if (finite(fd.fuelWeightLbs) != null && delta) entry.fuelRate.add(entry.t, Number(fd.fuelWeightLbs), fd.onGround !== true);
      if (!entry.engine.list().length && !entry.queue.length) return;
      watchLines(entry, fd, observedAt);
      const s = state(entry);
      if (entry.engine.needs('airspace') && deps.airspaceAhead && fd.onGround !== true) {
        deps.airspaceAhead.ensure({ lat: Number(fd.lat), lon: Number(fd.lon) });
        const result = deps.airspaceAhead.check({ lat: fd.lat, lon: fd.lon, altFt: s.altFt, aglFt: fd.aglFt, hdg: fd.hdg, gsKts: s.gsKt, vsFpm: s.vsFpm },
          ['alle'], entry.engine.airspaceHorizonS(s));
        s.airspacesAhead = result.ahead;
      }
      const due = entry.engine.tick(s);
      for (const item of due) {
        log(`PAX_TASK due trigger=${item.task.trigger} tools=${item.task.steps.map(step => step.tool).join('>')}${item.info.airspace ? ` kind=${item.info.airspace.kind} inS=${item.info.airspace.seconds}` : ''} open=${entry.engine.list().length}`);
        if (entry.queue.length < MAX_QUEUE) entry.queue.push({ task: JSON.parse(JSON.stringify(item.task)), info: item.info, state: s, dueT: entry.t });
      }
      persist(entry, due.length > 0);
      // Zu lange nicht gesprochen (Menue, andere Ansagen, Abschied): Meldung waere veraltet, verwerfen.
      while (entry.queue.length && entry.t - entry.queue[0].dueT > DUE_MAX_AGE_S) {
        const dropped = entry.queue.shift();
        log(`PAX_TASK dropped trigger=${dropped.task.trigger} reason=too_old ageS=${Math.round(entry.t - dropped.dueT)}`);
      }
      // Abstand im Takt der Telemetrie (observedAt), nicht in Rechnerzeit.
      if (!entry.queue.length || entry.busy || observedAt - entry.lastSpokeAt < SPEAK_GAP_MS || !deps.canSpeak(snapshot)) return;
      const item = entry.queue.shift();
      entry.busy = true;
      entry.lastSpokeAt = observedAt;
      deliver(snapshot, entry, item).catch(error => log(`PAX_TASK error=${clip(error?.message, 120)}`)).finally(() => { entry.busy = false; entry.lastSpokeAt = entry.lastAt; });
    } catch (error) {
      log(`PAX_TASK error=${clip(error?.message, 120)}`);
    }
  }

  async function deliver(snapshot, entry, item) {
    const tools = await runTools(snapshot, item.task);
    const context = deps.context() || {};
    const flightState = deps.flightState(snapshot);
    const prompt = context.baseContext ? prompts.duePrompt(item, { base: context.baseContext, situationText: deps.situation(snapshot, flightState), tools,
      minutesAgo: (entry.t - (item.task.createdS || 0)) / 60, state: item.state, toneHint: context.toneHint || '' }) : null;
    const cue = { kind: 'pax_query', action: TASK_DUE, prompt, label: 'Aufgabe', question: DUE_QUESTION, delayMs: 0, fallbackText: prompts.dueFallback(item) };
    const offer = tools.find(row => row.offer)?.offer;
    if (offer) cue.paxOffer = offer;
    const result = deps.submit(snapshot, cue, `${snapshot.runId}:task-due:${item.task.id}:${item.task.fired}:${Math.round(entry.t)}`, 'telemetry:pax_task_due');
    log(`PAX_TASK spoken trigger=${item.task.trigger} ok=${result?.ok === true ? 1 : 0}`);
    if (result?.ok) deps.speechQueued();
  }

  function clear() {
    run = null;
    if (store) store.clear();
  }

  return { decide, apply, observe, listLines, taskIds, clear, capabilities, fuelText };
}

module.exports = { createPaxTasksRuntime, TASK_DUE };
