'use strict';

const assert = require('node:assert/strict');
const ui = require('./mission-training-guidance-ui');

const view = ui.buildViewModel({
  visible: true,
  title: 'Anflugtraining',
  phaseLabel: 'Übung 2',
  instruction: 'Leite die Kurve mit gleichmäßigem Druck ein. Wiederhole die Ansage, wenn nötig.',
  attempt: 3,
  canRepeat: true,
  rows: [
    { id: 'prepare', label: 'Vorbereitung', status: 'complete', progress: 1 },
    { id: 'turn', label: 'Kurve einleiten', status: 'active', progress: 0.42 },
    { id: 'recover', label: 'Abfangen', status: 'error', progress: 1.4 }
  ],
  history: [
    { at: '10:02', text: 'Vorbereitung abgeschlossen' },
    { at: '10:03', text: 'Kurve zu steil' }
  ]
});

assert.equal(view.visible, true);
assert.equal(view.title, 'Anflugtraining');
assert.equal(view.introduction, 'Leite die Kurve mit gleichmäßigem Druck ein.');
assert.deepEqual(view.rows.map((row) => [row.number, row.id, row.status]), [
  [1, 'prepare', 'complete'],
  [2, 'turn', 'active'],
  [3, 'recover', 'error']
]);
assert.equal(view.rows[1].progress, 0.42);
assert.equal(view.rows[2].progress, 1, 'progress is capped at 100%');
assert.deepEqual(view.history.map((entry) => entry.text), ['Vorbereitung abgeschlossen', 'Kurve zu steil']);
const epochHistory = ui.buildViewModel({ history: [{ at: 1700000000000, text: 'Zeitstempel' }] }).history[0].at;
assert.match(epochHistory, /^\d{2}\.\d{2}\.2023 \d{2}:\d{2}:\d{2}$/);
assert.equal(ui.buildViewModel({ rows: [{ progress: -1 }] }).rows[0].progress, 0);
assert.equal(ui.buildViewModel({ rows: [{ status: 'unknown' }] }).rows[0].status, 'pending');
assert.equal(ui.buildViewModel({
  instruction: 'Vor der Einweisung müssen Entfernung und Sicherheitshöhe passen.'
}).introduction, 'Vor der Einweisung müssen Entfernung und Sicherheitshöhe passen.');

process.stdout.write('MISSION_TRAINING_GUIDANCE_UI_TESTS_OK\n');

// The EFB must redraw even if only an angle/hold counter changed, with no phase or voice event.
const hostSource = require('node:fs').readFileSync(require('node:path').join(__dirname, 'ga-tracker-client/tracker-efb-kartentisch-host.js'), 'utf8');
const signatureCode = hostSource.slice(hostSource.indexOf('  function missionRenderSignature('), hostSource.indexOf('  function missionActionBannerModel('));
const signature = new Function(signatureCode + '; return missionRenderSignature;')();
const payload = {control:{poiTask:{trainingGuidance:{rows:[{progress:0.2}]}}}};
const initialSignature = signature(payload);
payload.control.poiTask.trainingGuidance.rows[0].progress=0.3;
assert.notEqual(signature(payload), initialSignature, 'angle-only updates must reach the banner');
assert.equal(signature(null), 'none');

// Exercise controls must not submit destructive actions before the question card is answered.
(async function () {
  const source = require('node:fs').readFileSync(require('node:path').join(__dirname,'mission-training-guidance-ui.js'),'utf8');
  assert.doesNotMatch(source, /\bconfirm\(/, 'questions are cards in the banner, no browser window');
  const code = source.slice(source.indexOf('  function bindControls('), source.indexOf('  function restorePosition('));
  const listeners={}, sent=[];
  const note=name=>value=>{sent.push(value?name+':'+value:name);};
  const root={addEventListener:()=>{},console};
  const node={addEventListener:(name,fn)=>{listeners[name]=fn;},classList:{toggle(){}},
    _trainingActions:{start:note('start'),restart:note('restart'),abort:note('abort'),end:note('end'),again:note('again'),repeat:note('repeat'),extra:note('extra')}};
  let clock=1000;
  new Function('root','refreshControls','fit','Date',code+';return bindControls;')(root,()=>{},()=>{},{now:()=>clock})(node);
  const click=(action,options={})=>listeners.click({target:{disabled:!!options.disabled,getAttribute:name=>name==='data-training-action'?action:options.exercise||null}});
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  for (const action of ['abort','restart','end']) {
    click(action); await settle(); assert.deepEqual(sent.splice(0),[],action+' asks first');
    click('yes'); await settle(); assert.deepEqual(sent.splice(0),[],action+': a double click is no answer');
    clock+=500; click('no'); click('yes'); await settle(); assert.deepEqual(sent.splice(0),[],action+' declined');
    click(action); clock+=500; click('yes'); click('yes'); await settle(); assert.deepEqual(sent.splice(0),[action],action+' acts once');
  }
  click('start',{disabled:true}); await settle(); assert.deepEqual(sent.splice(0),[],'unavailable start cannot submit');
  click('start'); click('start'); await settle(); assert.deepEqual(sent.splice(0),['start'],'double clicks submit only one intent');
  click('choose'); clock+=500; click('again',{exercise:'turn1'}); await settle(); assert.deepEqual(sent.splice(0),['again:turn1'],'the button names its exercise');
  click('choose'); clock+=500; click('extra'); await settle(); assert.deepEqual(sent.splice(0),['extra']);
  const preparing=ui.buildViewModel({preparing:true,canStart:false,canAbort:false});
  assert.equal(preparing.preparing,true);
  assert.equal(preparing.canStart,false);
  assert.equal(preparing.canAbort,false);
  process.stdout.write('TRAINING_BANNER_CONTROLS_TESTS_OK\n');
})().catch(error=>{console.error(error);process.exitCode=1;});

// The active step comes from the tracker; older trackers without one show their active row.
{
  const step=ui.buildViewModel({position:'Übung 1 von 2',step:{action:'Höhe halten',values:[{name:'Höhe',target:'4000 ft ±100',now:'3850 ft',ok:false}],rest:'Noch 22 s',progress:2}});
  assert.equal(step.position,'Übung 1 von 2');
  assert.deepEqual(step.step,{action:'Höhe halten',values:[{name:'Höhe',target:'4000 ft ±100',now:'3850 ft',ok:false}],rest:'Noch 22 s',progress:1});
  assert.equal(view.step.action,'Kurve einleiten');
  assert.equal(ui.buildViewModel({rows:[]}).step,null);
  assert.equal(ui.buildViewModel({visible:true}).canExtra,false,'another exercise only when the tracker offers it');
  assert.equal(ui.buildViewModel({visible:true},['training_extra']).canExtra,true);
}

// Minimum height includes the step and the fixed controls; viewport limits growth.
{
  const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'mission-training-guidance-ui.js'),'utf8');
  const code=source.slice(source.indexOf('  function resizeHeight('),source.indexOf('  function fit('));
  const elements={};
  for(const [name,height] of Object.entries({head:40,step:90,actions:80,more:40,resize:24})) {
    elements['.training-guidance-'+name]={getBoundingClientRect:()=>({height}),setAttribute:()=>{}};
  }
  const node={style:{},querySelector:key=>elements[key]||null,getBoundingClientRect:()=>({top:12})};
  const helpers=source.slice(source.indexOf('function tgEfbDelta('),source.indexOf('  function clampProgress('));
  const resize=new Function('root',helpers+code.slice(0,code.lastIndexOf('  }\n')+4)+';return resizeHeight;')({innerHeight:894});
  assert.equal(resize(node,100),334);
  assert.equal(resize(node,2000),874);
  assert.equal(resize(node,500),500);
}

// The status must remain above the fullscreen Kartentisch, below modal dialogs.
const stylesheet = require('node:fs').readFileSync(require('node:path').join(__dirname, 'styles.css'), 'utf8');
const trainingLayer = Number(stylesheet.match(/\.training-guidance\s*\{[^}]*z-index:\s*(\d+)/)[1]);
const mapLayer = Number(stylesheet.match(/body\.map-is-fullscreen #mapTableOverlay\s*\{[^}]*z-index:\s*(\d+)/)[1]);
assert.ok(trainingLayer > mapLayer, 'training guidance must be above the fullscreen map');
assert.ok(trainingLayer < 130500, 'modal dialogs remain above training guidance');

// A persisted guidance projection must never offer actions the authority denies.
const offered = { visible: true, canRepeat: true, canStart: true, canAbort: true };
const blockedActions = ui.buildViewModel(offered, []);
assert.equal(blockedActions.canRepeat, false);
assert.equal(blockedActions.canStart, false);
assert.equal(blockedActions.canAbort, false);
const repeatOnly = ui.buildViewModel(offered, ['training_repeat_instruction']);
assert.equal(repeatOnly.canRepeat, true);
assert.equal(repeatOnly.canStart, false);
assert.equal(repeatOnly.canAbort, false);
// Geflogene Übungen wiederholen: ein Knopf je Übung, nur wenn der Tracker es erlaubt.
const flown = { visible: true, repeatable: [{ id: 'turn1', label: '180-Grad-Wende' }, null] };
assert.deepEqual(ui.buildViewModel(flown, ['training_repeat_exercise']).repeatable, [{ id: 'turn1', label: '180-Grad-Wende' }]);
assert.deepEqual(ui.buildViewModel(flown, []).repeatable, []);
assert.deepEqual(ui.buildViewModel(offered).repeatable, []);
assert.equal(ui.buildViewModel(offered).canRepeat, true, 'legacy callers retain guidance flags');

// Open exercises can be chosen, but only when the tracker offers the command.
const open = { visible: true, selectable: [{ id: 'climb', label: 'Höhenwechsel' }] };
assert.deepEqual(ui.buildViewModel(open, ['training_choose_exercise']).selectable, [{ id: 'climb', label: 'Höhenwechsel' }]);
assert.deepEqual(ui.buildViewModel(open, ['training_ready']).selectable, []);
assert.deepEqual(ui.buildViewModel(open).selectable, []);
