const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const os = require('node:os');
const { normalizePaxTalkSettings, savePaxRecording, savePaxTranscript, MAX_SAVED_RECORDINGS, MAX_DAY_RECORDINGS } = require('../lib/pax-talk');
const { TrackerProcess } = require('../lib/tracker-process');

const root = path.resolve(__dirname, '..');

test('pax talk settings keep at most four valid inputs and default to off', () => {
  assert.deepEqual(normalizePaxTalkSettings(), { enabled: false, bindings: [], micDeviceId: '', micLevelMode: 'auto', micGainDb: 0, sttModel: '', saveRecordings: false });
  assert.deepEqual(normalizePaxTalkSettings({ micLevelMode: 'manual', micGainDb: 40, sttModel: 'lite' }),
    { enabled: false, bindings: [], micDeviceId: '', micLevelMode: 'manual', micGainDb: 24, sttModel: 'lite', saveRecordings: false });
  assert.equal(normalizePaxTalkSettings({ micLevelMode: 'x', micGainDb: 'abc', sttModel: 'pro' }).sttModel, '');
  assert.equal(normalizePaxTalkSettings({ micGainDb: -30 }).micGainDb, -12);
  assert.equal(normalizePaxTalkSettings({ micDeviceId: 'abc123' }).micDeviceId, 'abc123');
  assert.equal(normalizePaxTalkSettings({ micDeviceId: 'bad id\n' }).micDeviceId, '');
  const keys = [0x41, 0x42, 0x43, 0x44, 0x45, 0x41].map(vk => ({ type: 'key', vk }));
  const settings = normalizePaxTalkSettings({ enabled: true, bindings: [{ type: 'key', vk: 1 }, ...keys] });
  assert.equal(settings.enabled, true);
  assert.deepEqual(settings.bindings.map(binding => binding.vk), [0x41, 0x42, 0x43, 0x44]);
});

test('intercom messages say why recognition failed and when free questions are closed (Desktop 1.7.16)', () => {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const script = read('ui/pax-talk.js'), en = read('ui/i18n-en.js');
  for (const code of ['transcription_busy', 'transcription_auth', 'transcription_network', 'free_closed']) assert.match(script, new RegExp(`${code}: '`), code);
  assert.match(script, /result\.error === 'transcription_failed' && ERRORS\['transcription_' \+ result\.sttReason\]/);
  assert.match(script, /result\.freeClosed === true && \['no_match', 'no_pax_menu'\]\.includes\(result\.error\)/);
  assert.doesNotMatch(script, /Schlüssel oder Verbindung prüfen/, 'no blanket key hint any more');
  for (const text of ['Die Spracherkennung (Google) ist gerade überlastet. Bitte gleich nochmal versuchen.', 'Frei fragen kannst du den Pax ab dem Einsteigen bis zum Abschied.',
    'freie Fragen erst ab dem Einsteigen', 'Spracherkennung fehlgeschlagen. Bitte nochmal versuchen.']) assert.ok(en.includes(JSON.stringify(text) + ':'), text);
});

test('dead microphone handling: reopen on tracker restart, periodically, on silence and on muted/ended tracks (Desktop 1.7.15)', () => {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const script = read('ui/pax-talk.js'), main = read('main.js');
  assert.match(script, /MIC_REFRESH_MS = 15 \* 60 \* 1000/);
  for (const reason of ['tracker_restart', 'periodic', 'silent_stream', 'silent_recording', 'no_blocks', 'silent_test', 'ended', 'muted']) assert.match(script, new RegExp(`reopenMic\\('${reason}'`), reason);
  const stop = script.slice(script.indexOf('async function stop('), script.indexOf('// Probe abspielen'));
  assert.ok(stop.indexOf("reopenMic('silent_recording'") < stop.indexOf('queue.push'), 'a silent recording is never sent');
  assert.match(main, /ipcMain\.handle\('pax-talk:mic-event'/);
  assert.match(main, /INTERCOM MIC_\$\{event\}/);
});

test('pax talk is wired from window to main process, microphone stays audio-only', () => {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const html = read('ui/index.html'), script = read('ui/pax-talk.js'), preload = read('preload.js'), main = read('main.js');
  for (const id of Array.from(script.matchAll(/\$\('([^']+)'\)/g), match => match[1])) assert.match(html, new RegExp(`id="${id}"`), id);
  for (const method of new Set(Array.from(script.matchAll(/api\.([A-Za-z]+)/g), match => match[1]))) assert.match(preload, new RegExp(`\\b${method}\\s*:`), method);
  assert.match(html, /<script src="\.\/pax-talk\.js"><\/script>/);
  assert.match(read('ui/view.js'), /id: 'intercom', icon: 'mic'/);
  assert.match(html, /data-part="intercom"/);
  for (const channel of ['pax-talk:learn', 'pax-talk:remove', 'settings:set-pax-talk', 'pax-talk:submit', 'pax-talk:test']) assert.match(main, new RegExp(`ipcMain\\.handle\\('${channel}'`));
  assert.match(main, /permission === 'media' && audioOnly\(details\)/);
  assert.match(main, /paxTalkInput\.close\(\)/);
  assert.match(html, /pax-talk-queue\.js"><\/script>\s*<script src="\.\/pax-talk-capture\.js"><\/script>\s*<script src="\.\/pax-talk\.js">/);
  assert.match(script, /MIC_IDLE_MS = 10 \* 60 \* 1000/);
  assert.doesNotMatch(script.slice(script.indexOf('async function start('), script.indexOf('async function stop(')), /talkSound\.open/,
    'the hiss is not played on the key press, only once the microphone delivers sound');
});

test('tracker process sends the recording with the desktop control token', async t => {
  const seen = [];
  const server = http.createServer((request, response) => {
    const chunks = [];
    request.on('data', chunk => chunks.push(chunk));
    request.on('end', () => {
      seen.push({ path: request.url, token: request.headers['x-ga-tracker-desktop-control'], bytes: Buffer.concat(chunks).length, ...(request.headers['x-ga-pax-mic'] ? { mic: request.headers['x-ga-pax-mic'] } : {}) });
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ message: { payload: { ok: true, intent: 'pax_eta', transcript: 'Wie lange noch?' } } }));
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const tracker = Object.create(TrackerProcess.prototype);
  Object.assign(tracker, { child: {}, desktopControlToken: 'secret-token', localControlPort: server.address().port });
  const result = await tracker.paxSpeech(new Uint8Array(2000));
  assert.deepEqual(result, { ok: true, intent: 'pax_eta', transcript: 'Wie lange noch?' });
  assert.deepEqual(seen[0], { path: '/api/v1/pax/speech', token: 'secret-token', bytes: 2000 });
  assert.equal((await tracker.paxSpeech(new Uint8Array(700 * 1024))).error, 'audio_too_long');
  await tracker.paxSpeech(new Uint8Array(2000), { test: true });
  assert.equal(seen[1].path, '/api/v1/pax/speech-test');
  await tracker.paxSpeech(new Uint8Array(2000), { mic: { waitMs: 912.4, cold: true } });
  assert.equal(seen[2].mic, 'wait=912;cold=1', 'only the microphone measurements, as plain numbers');
  tracker.child = null;
  assert.equal((await tracker.paxSpeech(new Uint8Array(10))).error, 'tracker_not_running');
});

test('the tracker always gets the recognition test switch from the intercom menu, overriding an old setx value (1.7.12)', () => {
  const previous = process.env.VFR_MULTITOOL_PAX_STT_MODEL;
  process.env.VFR_MULTITOOL_PAX_STT_MODEL = 'lite';
  try {
    const make = sttModel => {
      const tracker = Object.create(TrackerProcess.prototype);
      Object.assign(tracker, { getCredentials: () => null, getRuntimeChannel: () => 'alpha', getPaxSttModel: () => sttModel,
        ensureDesktopControlToken: () => 't', dataDirectory: '/tmp/x', getMediaEndpoint: () => null, getVectorTileEndpoint: () => null,
        getUiLanguage: () => 'de', runtimeManager: { resolveExecutable: () => null, packagedExecutable: () => null } });
      return tracker;
    };
    const source = fs.readFileSync(path.join(root, 'lib/tracker-process.js'), 'utf8');
    assert.match(source, /VFR_MULTITOOL_PAX_STT_MODEL: this\.getPaxSttModel\(\) === 'lite' \? 'lite' : ''/);
    assert.equal(typeof make('').getPaxSttModel, 'function');
  } finally {
    if (previous === undefined) delete process.env.VFR_MULTITOOL_PAX_STT_MODEL; else process.env.VFR_MULTITOOL_PAX_STT_MODEL = previous;
  }
});

test('diagnostic recordings keep raw and sent wav; older days keep only the last questions', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pax-rec-'));
  const wav = () => { const bytes = new Uint8Array(100); bytes.set(Buffer.from('RIFF'), 0); bytes.set(Buffer.from('WAVE'), 8); return bytes; };
  assert.equal(savePaxRecording(dir, { raw: new Uint8Array(100) }).ok, false);
  const first = savePaxRecording(dir, { raw: wav(), sent: wav(), now: new Date(Date.UTC(2026, 11, 6, 10, 0, 0)) });
  assert.deepEqual(first.files, ['intercom-2026-12-06T10-00-00-000Z-roh.wav', 'intercom-2026-12-06T10-00-00-000Z-gesendet.wav']);
  for (let i = 1; i <= MAX_SAVED_RECORDINGS; i++) savePaxRecording(dir, { raw: wav(), sent: wav(), test: i % 2 === 0, now: new Date(Date.UTC(2026, 11, 7, 10, i, 0)) });
  const names = fs.readdirSync(dir);
  assert.equal(names.length, MAX_SAVED_RECORDINGS * 2);
  assert.equal(names.some(name => name.startsWith('intercom-2026-12-06T10-00-00')), false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('all intercom recordings of today stay, not only the last 20 questions (field test v732)', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pax-day-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const wav = () => { const bytes = new Uint8Array(100); bytes.set(Buffer.from('RIFF'), 0); bytes.set(Buffer.from('WAVE'), 8); return bytes; };
  const count = MAX_SAVED_RECORDINGS * 3;
  for (let i = 0; i < count; i++) savePaxRecording(dir, { raw: wav(), sent: wav(), now: new Date(2026, 11, 18, 10, i, 0) });
  assert.equal(fs.readdirSync(dir).length, count * 2, 'every question of the day is kept');
  // Next day: yesterday shrinks to the last questions, today's first one is there.
  savePaxRecording(dir, { raw: wav(), sent: wav(), now: new Date(2026, 11, 19, 9, 0, 0) });
  assert.equal(fs.readdirSync(dir).length, MAX_SAVED_RECORDINGS * 2);
  assert.ok(MAX_DAY_RECORDINGS >= 200, 'a day keeps a long flight, but the folder stays bounded');
});

test('diagnostic recordings stay off by default and are saved only when switched on', () => {
  const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
  assert.match(main, /paxTalk\?\.saveRecordings !== true\) return \{ ok: false, error: 'disabled' \}/);
  const ui = fs.readFileSync(path.join(root, 'ui', 'pax-talk.js'), 'utf8');
  assert.match(ui, /settings\.saveRecordings !== true/);
});

test('recognised text lands next to the recording and is pruned with it (Desktop 1.7.14)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pax-txt-'));
  const wav = () => { const bytes = new Uint8Array(100); bytes.set(Buffer.from('RIFF'), 0); bytes.set(Buffer.from('WAVE'), 8); return bytes; };
  const first = savePaxRecording(dir, { raw: wav(), now: new Date(Date.UTC(2026, 11, 6, 9, 0, 0)) });
  assert.deepEqual(savePaxTranscript(dir, first.base, 'Test 123, kannst du mich hören?'), { ok: true, file: `${first.base}-erkannt.txt` });
  assert.equal(fs.readFileSync(path.join(dir, `${first.base}-erkannt.txt`), 'utf8'), 'Test 123, kannst du mich hören?\n');
  assert.equal(savePaxTranscript(dir, '../evil', 'x').ok, false);
  for (let i = 1; i <= MAX_SAVED_RECORDINGS; i++) savePaxRecording(dir, { raw: wav(), now: new Date(Date.UTC(2026, 11, 7, 9, i, 0)) });
  assert.equal(fs.existsSync(path.join(dir, `${first.base}-erkannt.txt`)), false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('intercom mic runs without browser echo and noise suppression and stays ready while the tracker runs', () => {
  const ui = fs.readFileSync(path.join(root, 'ui', 'pax-talk.js'), 'utf8');
  assert.match(ui, /echoCancellation: false, noiseSuppression: false, autoGainControl: false/);
  assert.match(ui, /standbyWanted = \(\) => Boolean\(settings && settings\.enabled && trackerUp\)/);
  const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
  assert.match(main, /trackerProcess\.setVoicePlan\(configStore\.publicSettings\(\)\.geminiPlan, settings\.sttModel === 'lite' \? 'lite' : ''\)/);
});

test('diagnostic transcripts cannot move to a skipped or pruned queue entry',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pax-pair-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const clips=[1,2,3].map(n=>{
    const sent=Buffer.alloc(100,n);
    sent.write('RIFF');sent.write('WAVE',8);
    return {...savePaxRecording(dir,{raw:sent,sent,now:new Date(1000*n)}),sent};
  });
  const [first,skipped,last]=clips;
  assert.equal(savePaxTranscript(dir,first.base,'first',first.sent).ok,true);
  assert.equal(savePaxTranscript(dir,skipped.base,'last',last.sent).ok,false);
  assert.equal(savePaxTranscript(dir,last.base,'last',last.sent).ok,true);
  assert.equal(fs.existsSync(path.join(dir,skipped.base+'-erkannt.txt')),false);
  fs.unlinkSync(path.join(dir,skipped.base+'-gesendet.wav'));
  assert.equal(savePaxTranscript(dir,skipped.base,'late',skipped.sent).ok,false);
});

test('PTT release stops the microphone (Desktop 1.7.18 regression, 14.12.2026): no local variable shadows the recording flag', () => {
  // stop() and runTest() declared `const recording` further down; the earlier `if (!recording)` then threw
  // (temporal dead zone), stop() never ran and the microphone stayed open after the first press.
  const script = fs.readFileSync(path.join(root, 'ui/pax-talk.js'), 'utf8');
  const declarations = script.match(/\b(?:let|const|var)\s+recording\b/g) || [];
  assert.equal(declarations.length, 1, 'only the module flag `let recording` may exist');
  for (const name of ['stop', 'runTest']) {
    const body = script.slice(script.indexOf(`async function ${name}(`), script.indexOf('\n  }\n', script.indexOf(`async function ${name}(`)));
    assert.doesNotMatch(body, /\b(?:let|const|var)\s+recording\b/, name);
  }
});

test('recording runs in the audio thread, a failed load is reported and never falls back silently (plan §23.12)', () => {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const script = read('ui/pax-talk.js'), main = read('main.js');
  assert.match(script, /MIN_MS = 300,/, '300 ms are enough');
  assert.doesNotMatch(script + read('ui/pax-talk-capture.js'), /createScriptProcessor|lowpass/);
  assert.match(script, /new URL\('pax-talk-worklet\.js', document\.currentScript\.src\)/);
  assert.match(read('ui/index.html'), /script-src 'self'/, 'the worklet is a file next to the script, no blob');
  assert.ok(JSON.parse(read('package.json')).build.files.includes('ui/**/*'), 'the worklet is packaged');
  assert.match(script, /micEvent\('WORKLET_FAILED'/);
  assert.ok(read('ui/i18n-en.js').includes(JSON.stringify('Die Aufnahme konnte nicht gestartet werden. Bitte die App neu starten.') + ':'));
  assert.match(main, /active: false, releasedAt/, 'release time is taken in the main process');
  assert.match(script, /stop\(state && state\.releasedAt\)/);
  for (const key of ['audioMs', 'repeatMs', 'missingMs', 'clockMs', 'stallMs']) assert.ok(main.includes(`'${key}'`), key);
});
