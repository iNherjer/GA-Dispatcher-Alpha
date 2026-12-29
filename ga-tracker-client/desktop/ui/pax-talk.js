(function () {
  'use strict';
  // Intercom (docs/Pax Conversation Plan.md, E4): Intercom-Taste halten, sprechen,
  // loslassen. Aufgenommen wird nur, solange die Taste gedrueckt ist; die Aufnahme
  // geht als WAV (16 kHz mono) an den Tracker, der erkennt und die Frage stellt.
  // Das Mikrofon bleibt nach der letzten Frage zehn Minuten offen (vorher eine; im Flug liegen
  // Fragen meist weiter auseinander, jedes Oeffnen kostete den Satzanfang, Testflug 07.12.2026).
  // Das Rauschen kommt erst, wenn das Mikrofon wirklich Ton liefert (pax-talk-capture.js).
  // Mikrofon-Test: 4 s aufnehmen, vorspielen, Erkennung zeigen (ohne Frage an den Pax).
  const _dT = text => (window.gaDesktopT ? window.gaDesktopT(text) : window.GAI18n ? window.GAI18n.phrase(text) : text);
  const api = window.trackerDesktop;
  // Neben dieser Datei: im Paket ui/, im Pruefstand /ui/.
  const WORKLET_URL = new URL('pax-talk-worklet.js', document.currentScript.src).href;
  const $ = id => document.getElementById(id);
  if (!api || !api.setPaxTalk || !$('paxTalkEnabled')) return;

  const talkSound = window.GAPaxTalkSound ? window.GAPaxTalkSound.createPaxTalkSound({
    getOutputDeviceId: () => (window.GADesktopAudioOutputId ? window.GADesktopAudioOutputId() : '') }) : null;
  const TARGET_RATE = 16000, MAX_SECONDS = 15, MIN_MS = 300, MIC_IDLE_MS = 10 * 60 * 1000, TEST_MS = 4000;
  // Desktop 1.7.15 (Testflug 07.12.2026): Das dauerhaft offene Mikrofon lieferte nach Stunden (Tracker-Update
  // dazwischen) nur noch Nullen, ohne Fehlermeldung. Darum neu oeffnen: bei Tracker-Neustart, im Leerlauf alle
  // 15 min, nach 5 s reiner Nullen, wenn der Kanal stumm/beendet meldet und nach einer stillen Aufnahme.
  const MIC_REFRESH_MS = 15 * 60 * 1000, MIC_DEAD_MS = 5000, MIC_AUTO_REOPEN_GAP_MS = 30000;
  let openedAt = 0, zeroSince = 0, lastDeadReopenAt = 0, lastAutoReopenAt = 0, lastPressAt = 0, trackerPid = null, pendingReopen = '';
  let settings = null, learning = false, message = '', busy = false, testing = false, testMessage = '';
  let stream = null, context = null, source = null, recorder = null, idleTimer = null, openedFor = null;
  let recording = false, level = 0, meterTimer = null, workletFailed = false;
  // Aufnahme ueber die Taste: Vorlauf, Bereitsignal und Messwerte (Mikro-Wartezeit, Kaltstart).
  const capture = window.GAPaxTalkCapture.createPaxTalkCapture({
    onReady: () => { if (testing) return; try { talkSound && talkSound.open(); } catch (_) {} render(); }
  });
  // Fragen nacheinander an den Tracker; die Taste bleibt waehrenddessen bereit.
  const queue = window.GAPaxTalkQueue.createPaxTalkQueue({
    submit: async item => api.submitPaxSpeech(item.wav, { ...item.mic, recording: await item.recording }),
    onResult: (result, info) => {
      if (result && result.thrown) message = errorText('');
      else message = result && result.ok
        ? result.companion ? '' : _dT('Gehört: ') + '„' + result.transcript + '“'
        : (result && result.transcript ? _dT('Gehört: ') + '„' + result.transcript + '“ – ' : '') + errorText(resultError(result));
      if (info.more) message = '';
    },
    onChange: () => { busy = queue ? queue.busy : false; render(); }
  });

  const ERRORS = {
    nothing_heard: 'Nichts verstanden. Bitte nochmal deutlicher.',
    no_match: 'Das passt gerade zu keiner Frage an den Pax.',
    no_pax_menu: 'Gerade ist keine Frage an den Pax möglich.',
    pax_recipient_changed: 'Pax gewechselt. Bitte erneut sprechen.',
    pax_not_available: 'Gerade ist keine Frage an den Pax möglich.',
    voice_key_missing: 'Für die Spracherkennung fehlt der Stimmen-Schlüssel (Konto).',
    transcription_failed: 'Spracherkennung fehlgeschlagen. Bitte nochmal versuchen.',
    // Grund vom Tracker (ab v691): ueberlastet, Schluessel abgelehnt, keine Verbindung.
    transcription_busy: 'Die Spracherkennung (Google) ist gerade überlastet. Bitte gleich nochmal versuchen.',
    // Kontingent leer (ab Tracker v765): Tageslimit des kostenlosen Tarifs oder kurzes Limit.
    quota_day: 'Dein Gemini-Kontingent ist für heute aufgebraucht. Mit einem bezahlten Gemini-Tarif kannst du weiterreden.',
    quota_short: 'Gemini nimmt gerade keine Anfragen mehr an. Versuch es in ein paar Minuten noch einmal.',
    transcription_auth: 'Die Spracherkennung lehnt den Schlüssel ab. Schlüssel im Konto prüfen.',
    transcription_network: 'Keine Verbindung zur Spracherkennung. Internet prüfen.',
    // Freie Frage gerade zu (ab Tracker v691 gemeldet): vor dem Einsteigen oder beim Abschied.
    free_closed: 'Frei fragen kannst du den Pax ab dem Einsteigen bis zum Abschied.',
    audio_too_short: 'Zu kurz – Intercom-Taste beim Sprechen gedrückt halten.',
    audio_too_long: 'Zu lang – bitte höchstens 15 Sekunden.',
    pax_speech_busy: 'Die letzte Frage wird noch erkannt.',
    // Ab Tracker v704: Die vorige Antwort laeuft noch (der Tracker hat die Frage schon einige Sekunden gehalten).
    pax_answering: 'Der Pax antwortet noch. Frag gleich nochmal.',
    pax_silent: 'Der Passagier schweigt gerade und will eine Weile nicht reden.',
    tracker_not_running: 'Tracker ist nicht gestartet.',
    tracker_too_old: 'Der Tracker kennt das Intercom noch nicht (Update nötig).',
    mission_intent_not_allowed: 'Diese Frage ist gerade nicht möglich.',
    mic_denied: 'Kein Zugriff aufs Mikrofon.',
    mic_recorder: 'Die Aufnahme konnte nicht gestartet werden. Bitte die App neu starten.',
    mic_not_ready: 'Das Mikrofon war noch nicht bereit – erst nach dem Rauschen sprechen.',
    mic_missing: 'Das gewählte Mikrofon wurde nicht gefunden. Windows-Standardmikrofon wird verwendet.',
    mic_silent: 'Das Mikrofon lieferte keinen Ton und wird neu geöffnet. Bitte nochmal sprechen.',
    audio_silent: 'Das Mikrofon lieferte keinen Ton und wird neu geöffnet. Bitte nochmal sprechen.'
  };
  const errorText = code => _dT(ERRORS[code] || 'Frage konnte nicht gestellt werden.');
  // Genauere Meldung, wenn der Tracker den Grund mitliefert; aeltere Tracker: wie bisher.
  const resultError = result => {
    if (!result) return '';
    if (result.error === 'transcription_failed' && ERRORS['quota_' + result.quota]) return 'quota_' + result.quota;
    if (result.error === 'transcription_failed' && ERRORS['transcription_' + result.sttReason]) return 'transcription_' + result.sttReason;
    if (result.freeClosed === true && ['no_match', 'no_pax_menu'].includes(result.error)) return 'free_closed';
    return result.error;
  };
  const levelOptions = () => ({ mode: settings && settings.micLevelMode === 'manual' ? 'manual' : 'auto', gainDb: settings ? settings.micGainDb : 0 });
  const LEVEL_TEXT = {
    quiet: 'Pegel: sehr leise. Mikrofon in Windows lauter stellen oder näher sprechen.',
    loud: 'Pegel: zu laut. Verstärkung verringern.',
    clipped: 'Pegel: am Mikrofon übersteuert. In Windows das Mikrofon leiser stellen.',
    ok: 'Pegel: gut.'
  };
  const TEST_TARGETS = {
    pax_eta: 'Wie lange noch?', pax_wellbeing: 'Wohlbefinden', pax_cargo: 'Ladung', pax_weather: 'Wetter',
    pax_flight_mood: 'Wie gefällt dir der Flug?', pax_destination_plans: 'Was hast du am Ziel vor?',
    pax_flight_review: 'Wie war der Flug?', pax_watch_airspace: 'Luftraum beobachten', training_repeat_instruction: 'Anweisung wiederholen', pax_free_question: 'Freie Frage'
  };

  function renderMeter() {
    const bar = $('paxTalkMeter');
    if (!bar) return;
    // Wahrnehmungsnahe Skala wie bei der Funk-Pause: 0,001 (-60 dB) .. 1 (0 dB).
    const percent = level <= 0.001 ? 0 : Math.min(100, Math.max(0, (Math.log10(level) + 3) / 3 * 100));
    bar.firstChild.style.width = percent + '%';
    bar.hidden = !(recording || testing);
  }
  function render() {
    if (settings) {
      if (document.activeElement !== $('paxTalkEnabled')) $('paxTalkEnabled').checked = settings.enabled;
      const list = $('paxTalkBindings');
      list.replaceChildren();
      settings.bindings.forEach((binding, index) => {
        const item = document.createElement('li'), label = document.createElement('span'), remove = document.createElement('button');
        label.textContent = _dT(binding.label);
        remove.type = 'button'; remove.className = 'secondary-button'; remove.textContent = '✕';
        remove.setAttribute('aria-label', binding.label + _dT(' entfernen')); remove.disabled = learning;
        remove.onclick = async () => {
          message = '';
          try { const result = await api.removePaxTalkButton(index); if (result && result.settings) settings = result.settings; }
          catch (error) { message = error.message; }
          render();
        };
        item.append(label, remove); list.append(item);
      });
      if (!settings.bindings.length) { const empty = document.createElement('li'); empty.className = 'empty'; empty.textContent = _dT('Noch keine Eingabe belegt.'); list.append(empty); }
      if (document.activeElement !== $('paxTalkLevelMode')) $('paxTalkLevelMode').value = settings.micLevelMode === 'manual' ? 'manual' : 'auto';
      $('paxTalkGainRow').hidden = settings.micLevelMode !== 'manual';
      if (document.activeElement !== $('paxTalkGain')) $('paxTalkGain').value = String(settings.micGainDb || 0);
      $('paxTalkGainValue').textContent = (settings.micGainDb > 0 ? '+' : '') + (settings.micGainDb || 0) + ' dB';
      if (document.activeElement !== $('paxRecordingsCheckbox')) $('paxRecordingsCheckbox').checked = settings.saveRecordings === true;
      if (document.activeElement !== $('paxTalkSttModel')) $('paxTalkSttModel').value = settings.sttModel === 'lite' ? 'lite' : '';
      const mic = $('paxTalkMic');
      if (document.activeElement !== mic && mic.value !== (settings.micDeviceId || '')) {
        if (settings.micDeviceId && ![...mic.options].some(option => option.value === settings.micDeviceId)) mic.append(new Option(_dT('Gespeichertes Mikrofon'), settings.micDeviceId));
        mic.value = settings.micDeviceId || '';
      }
    }
    $('paxTalkLearn').disabled = learning || (settings && settings.bindings.length >= 4);
    $('paxTalkLearn').textContent = _dT(learning ? 'Warte auf Button …' : '+ Intercom-Taste hinzufügen');
    $('paxTalkTest').disabled = testing || recording || busy;
    $('paxTalkTest').textContent = _dT(testing ? 'Test läuft – bitte sprechen …' : 'Mikrofon testen');
    if (testMessage) $('paxTalkTestStatus').textContent = testMessage;
    $('paxTalkStatus').textContent = message || _dT(recording ? (capture.ready ? 'Höre zu …' : 'Mikrofon wird geöffnet …') : busy ? (queue.waiting ? 'Erkenne … (nächste Frage wartet)' : 'Erkenne …')
      : !settings || !settings.enabled ? 'Intercom ist aus.' : settings.bindings.length ? 'Bereit: Intercom-Taste halten und sprechen.' : 'Bitte zuerst eine Intercom-Taste hinzufügen.');
    $('paxTalkStatus').classList.toggle('active', recording);
    renderMeter();
  }

  // Mikrofonliste; Namen gibt Windows erst nach einer Freigabe heraus (unlock).
  async function refreshMics(unlock) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
    try {
      let devices = await navigator.mediaDevices.enumerateDevices();
      if (unlock && devices.filter(device => device.kind === 'audioinput').every(device => !device.label)) {
        const probe = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        probe.getTracks().forEach(track => track.stop());
        devices = await navigator.mediaDevices.enumerateDevices();
      }
      const mic = $('paxTalkMic');
      const chosen = settings ? settings.micDeviceId || '' : mic.value;
      const inputs = devices.filter(device => device.kind === 'audioinput' && device.deviceId && device.deviceId !== 'default' && device.deviceId !== 'communications');
      mic.replaceChildren(new Option(_dT('Windows-Standardmikrofon'), ''));
      inputs.forEach((device, index) => mic.append(new Option(device.label || _dT('Mikrofon ') + (index + 1), device.deviceId)));
      if (chosen && !inputs.some(device => device.deviceId === chosen)) mic.append(new Option(_dT('Gespeichertes Mikrofon (nicht verbunden)'), chosen));
      mic.value = chosen;
    } catch (_) { message = errorText('mic_denied'); }
    render();
  }

  function closeMic() {
    clearTimeout(idleTimer); idleTimer = null;
    try { if (recorder) { recorder.port.onmessage = null; recorder.disconnect(); } source && source.disconnect(); } catch (_) {}
    if (stream) stream.getTracks().forEach(track => track.stop());
    capture.reset();
    if (context) context.close().catch(() => {});
    stream = context = source = recorder = null; openedFor = null; level = 0;
  }
  async function getStream(deviceId) {
    // Ohne Browser-Automatik (startete leise, regelte bis an den Anschlag); gepegelt wird je Aufnahme (levelAudio).
    // Ohne Echo-/Rauschunterdrueckung (Testflug 07.12.2026, Desktop 1.7.14): sie lieferte waehrend des
    // Funkrauschens Bloecke mit exakt 0 und schluckte Satzanfaenge („Test 123“). Intercom laeuft ueber Headset.
    const base = { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false };
    if (!deviceId) return navigator.mediaDevices.getUserMedia({ audio: base, video: false });
    try { return await navigator.mediaDevices.getUserMedia({ audio: { ...base, deviceId: { exact: deviceId } }, video: false }); }
    catch (error) {
      if (error && (error.name === 'OverconstrainedError' || error.name === 'NotFoundError')) {
        message = errorText('mic_missing');
        return navigator.mediaDevices.getUserMedia({ audio: base, video: false });
      }
      throw error;
    }
  }
  // Bereitschaft (Desktop 1.7.14): Mikrofon offen, solange Intercom an ist und der Tracker laeuft, damit die
  // erste Frage nach einem Neustart keinen Kaltstart hat (Testflug: 2,3 s, Satzanfang fehlte). Aufgenommen und
  // verschickt wird weiterhin nur bei gedrueckter Taste; ausserhalb nur der kurze Vorlauf im Arbeitsspeicher.
  let trackerUp = false, standbyOpening = false, standbyFailedAt = 0, opening = null;
  const standbyWanted = () => Boolean(settings && settings.enabled && trackerUp);
  function idleClose() { idleTimer = null; if (!standbyWanted()) closeMic(); }
  function syncStandby() {
    if (standbyWanted()) {
      if (stream || standbyOpening || recording || testing || Date.now() - standbyFailedAt < 60000) return;
      standbyOpening = true;
      openMic().catch(() => { standbyFailedAt = Date.now(); if (!recording && !testing) closeMic(); }).then(() => { standbyOpening = false; });
    } else if (stream && !recording && !testing && !idleTimer) {
      idleTimer = setTimeout(idleClose, MIC_IDLE_MS);
    }
  }
  // Diagnose ins Desktop-Log (nur Ereignis, Grund und Geraetename, nie Ton).
  function deviceLabel() {
    try { const track = stream && stream.getAudioTracks()[0]; return track ? String(track.label || '').slice(0, 80) : ''; } catch (_) { return ''; }
  }
  function micEvent(event, extra = {}) {
    try { if (api.logPaxMic) api.logPaxMic({ event, device: deviceLabel(), ...extra }).catch(() => {}); } catch (_) {}
  }
  // Neu oeffnen; waehrend Aufnahme oder Test erst danach. auto: hoechstens alle 30 s (keine Schleife).
  function reopenMic(reason, auto = true) {
    if (recording || testing) { pendingReopen = pendingReopen || reason; return; }
    if (auto && Date.now() - lastAutoReopenAt < MIC_AUTO_REOPEN_GAP_MS) return;
    if (auto) lastAutoReopenAt = Date.now();
    pendingReopen = '';
    micEvent('REOPEN', { reason });
    closeMic();
    standbyFailedAt = 0;
    syncStandby();
  }
  function afterUse() { if (pendingReopen) reopenMic(pendingReopen, false); }
  setInterval(() => {
    if (stream && !recording && !testing && Date.now() - openedAt > MIC_REFRESH_MS && Date.now() - lastPressAt > 60000) reopenMic('periodic');
  }, 60000);

  // Gemeinsames Oeffnen: Bereitschaft und Taste duerfen nicht zwei Mikrofon-Streams anlegen.
  function openMic() {
    if (!opening) opening = doOpenMic().finally(() => { opening = null; });
    return opening;
  }
  async function doOpenMic() {
    clearTimeout(idleTimer); idleTimer = null;
    const wanted = (settings && settings.micDeviceId) || '';
    if (stream && openedFor === wanted) return;
    if (stream) closeMic();
    stream = await getStream(wanted);
    openedFor = wanted;
    openedAt = Date.now(); zeroSince = 0;
    const mine = stream, track = stream.getAudioTracks()[0];
    if (track) {
      track.onended = () => { if (stream === mine) reopenMic('ended'); };
      track.onmute = () => { if (stream === mine) reopenMic('muted'); };
    }
    const audio = context = new AudioContext();
    try { await audio.audioWorklet.addModule(WORKLET_URL); }
    catch (error) {
      if (context !== audio) return;
      // Kein Rueckfall auf den ScriptProcessor: der verliert unbemerkt Ton. Einmal melden, nicht bei jedem Versuch.
      if (!workletFailed) micEvent('WORKLET_FAILED', { reason: String(error && error.name || 'error').toLowerCase() });
      workletFailed = true;
      throw Object.assign(new Error('worklet'), { code: 'mic_recorder' });
    }
    if (context !== audio) return; // inzwischen geschlossen
    workletFailed = false;
    source = audio.createMediaStreamSource(stream);
    const node = recorder = new AudioWorkletNode(audio, 'pax-talk-recorder', { channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1] });
    node.port.onmessage = event => { if (recorder === node) takeBlock(event.data, audio.sampleRate); };
    source.connect(node); node.connect(audio.destination);
  }
  // Ein Block aus dem Audiothread (pax-talk-worklet.js); at = Uhrzeit am Blockende.
  function takeBlock({ data, frame, at }, rate) {
    capture.feed(data, rate, at, frame);
    if (!recording && !testing) {
      // Bereitschaft: laenger als 5 s exakt 0 = toter Kanal (echtes Grundrauschen ist nie 0).
      if (window.GAPaxTalkCapture.hasSignal(data)) zeroSince = 0;
      else if (!zeroSince) zeroSince = at;
      // Hoechstens alle 5 min: Headsets mit Rauschsperre liefern im Leerlauf ebenfalls exakt 0.
      else if (at - zeroSince > MIC_DEAD_MS && Date.now() - lastDeadReopenAt > 5 * 60 * 1000) {
        zeroSince = 0; lastDeadReopenAt = Date.now(); setTimeout(() => reopenMic('silent_stream'), 0);
      }
      return;
    }
    let peak = 0;
    for (let i = 0; i < data.length; i++) { const value = Math.abs(data[i]); if (value > peak) peak = value; }
    // Abfall je Zeit, unabhaengig von der Blockgroesse (0,6 je 4096 Werte).
    level = Math.max(peak, level * Math.pow(0.6, data.length / 4096));
    const end = recording ? capture.limit(MAX_SECONDS * 1000) : null;
    if (end !== null) stop(end);
  }

  // Lineares Heruntertakten auf 16 kHz, 16 bit PCM, WAV-Kopf.
  function encodeWav(input, sampleRate) {
    const ratio = sampleRate / TARGET_RATE, length = Math.floor(input.length / ratio);
    const buffer = new ArrayBuffer(44 + length * 2), view = new DataView(buffer);
    const text = (at, value) => { for (let i = 0; i < value.length; i++) view.setUint8(at + i, value.charCodeAt(i)); };
    text(0, 'RIFF'); view.setUint32(4, 36 + length * 2, true); text(8, 'WAVE'); text(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, TARGET_RATE, true);
    view.setUint32(28, TARGET_RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, length * 2, true);
    for (let i = 0; i < length; i++) {
      const position = i * ratio, base = Math.floor(position), next = Math.min(base + 1, input.length - 1);
      const sample = Math.max(-1, Math.min(1, input[base] + (input[next] - input[base]) * (position - base)));
      view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
    }
    return new Uint8Array(buffer);
  }
  function startMeter() { clearInterval(meterTimer); meterTimer = setInterval(() => { level *= 0.85; renderMeter(); }, 80); }
  function stopMeter() { clearInterval(meterTimer); meterTimer = null; level = 0; renderMeter(); }

  const openError = error => errorText(error && error.code === 'mic_recorder' ? 'mic_recorder' : 'mic_denied');
  // Eine Zeile je Aufnahme, nur Zahlen (Umbauplan §23.12).
  function logShot(shot, rate, extra) {
    if (shot.quality) micEvent('RECORDING', { heldMs: shot.heldMs, audioMs: Math.round(shot.frames * 1000 / rate), ...shot.quality, ...extra });
  }
  // pressedAt/releasedAt: Uhrzeit der Taste aus dem Hauptprozess; hier kommt sie bei einem Haenger verspaetet an.
  async function start(pressedAt = Date.now()) {
    if (!settings || !settings.enabled || recording || testing) return;
    const wanted = (settings && settings.micDeviceId) || '';
    message = ''; recording = true; lastPressAt = Date.now();
    // Hoerbare Rueckmeldung erst mit dem ersten Mikrofonton (capture onReady), nicht schon beim Druecken.
    capture.start(Boolean(recorder) && openedFor === wanted, pressedAt);
    startMeter(); render();
    try { await openMic(); }
    catch (error) { recording = false; stopMeter(); try { talkSound && talkSound.close(); } catch (__) {} message = openError(error); closeMic(); capture.reset(true); render(); }
  }
  async function stop(releasedAt = Date.now()) {
    if (!recording) return;
    recording = false; stopMeter();
    try { talkSound && talkSound.close(); } catch (_) {}
    const rate = context ? context.sampleRate : 48000;
    clearTimeout(idleTimer); idleTimer = setTimeout(idleClose, MIC_IDLE_MS);
    render();
    const shot = await capture.stop(releasedAt);
    logShot(shot, rate);
    // Waehrend des Wartens kann schon die naechste Aufnahme laufen; deren Anzeige bleibt stehen.
    const say = code => { if (!recording) message = errorText(code); render(); };
    // Bloecke kamen, aber nur Nullen: Mikrofon tot. Nicht senden (die Erkennung erfindet sonst Saetze), neu oeffnen.
    if (!shot.ready && shot.frames > 0 && shot.heldMs >= MIN_MS) {
      micEvent('SILENT', { heldMs: shot.heldMs }); say('mic_silent'); reopenMic('silent_recording', false); return;
    }
    // Offenes Mikrofon, aber gar keine Bloecke trotz langem Druecken: ebenfalls tot.
    if (!shot.ready && !shot.cold && shot.frames === 0 && shot.heldMs >= 1500) {
      micEvent('SILENT', { heldMs: shot.heldMs, blocks: 0 }); say('mic_silent'); reopenMic('no_blocks', false); return;
    }
    if (!shot.ready) { say('mic_not_ready'); afterUse(); return; }
    if (shot.heldMs < MIN_MS || shot.frames < rate * MIN_MS / 1000) { say('audio_too_short'); afterUse(); return; }
    const options = levelOptions();
    const level = window.GAPaxTalkCapture.levelAudio(shot.input, options);
    if (level.rawPeakDb <= -90) {
      micEvent('SILENT', { heldMs: shot.heldMs }); say('mic_silent'); reopenMic('silent_recording', false); return;
    }
    const wav = encodeWav(level.output, rate);
    const saved = keepRecording(shot.input, wav, rate, false);
    if (!recording) message = '';
    queue.push({ wav, recording: saved, mic: { capturedAt: shot.capturedAt, quality: shot.quality, waitMs: shot.micWaitMs, cold: shot.cold, gainDb: level.gainDb, rawPeakDb: level.rawPeakDb, levelMode: options.mode } });
    afterUse();
  }

  // Probe abspielen ueber das Standard-Ausgabegeraet (AudioContext, keine Blob-URL wegen CSP).
  async function playBack(input, rate) {
    const player = new AudioContext();
    const buffer = player.createBuffer(1, input.length, rate);
    buffer.copyToChannel(input, 0);
    const node = player.createBufferSource();
    node.buffer = buffer; node.connect(player.destination); node.start();
    await new Promise(resolve => { node.onended = resolve; setTimeout(resolve, input.length / rate * 1000 + 500); });
    player.close().catch(() => {});
  }
  async function runTest() {
    if (testing || recording || busy) return;
    testing = true; testMessage = _dT('Bitte jetzt 4 Sekunden sprechen, zum Beispiel „Wie lange noch?“'); startMeter(); render();
    try { await openMic(); }
    catch (error) { testing = false; stopMeter(); testMessage = openError(error); closeMic(); render(); return; }
    capture.start(true, Date.now(), 0);
    await new Promise(resolve => setTimeout(resolve, TEST_MS));
    const rate = context ? context.sampleRate : 48000;
    const shot = await capture.stop(), raw = shot.input;
    testing = false; stopMeter();
    logShot(shot, rate, { test: 1 });
    clearTimeout(idleTimer); idleTimer = setTimeout(idleClose, MIC_IDLE_MS);
    if (!(window.GAPaxTalkCapture.hasSignal(raw))) { micEvent('SILENT', { test: 1 }); testMessage = errorText('mic_silent'); render(); reopenMic('silent_test', false); return; }
    afterUse();
    const level = window.GAPaxTalkCapture.levelAudio(raw, levelOptions());
    // Fast Stille: kein Pegeln, sondern Hinweis aufs Mikrofon.
    if (level.rawPeakDb < -60) { testMessage = _dT('Fast nichts zu hören. Richtiges Mikrofon gewählt und nicht stummgeschaltet?'); render(); return; }
    const levelText = _dT(LEVEL_TEXT[level.verdict] || LEVEL_TEXT.ok) + ' (' + level.rawPeakDb + ' dB'
      + (level.gainDb ? ', ' + (level.gainDb > 0 ? '+' : '') + level.gainDb + ' dB' : '') + ')';
    const input = level.output;
    const wav = encodeWav(input, rate);
    const saved = keepRecording(raw, wav, rate, true);
    testMessage = levelText + ' ' + _dT('Aufnahme wird abgespielt …'); render();
    await playBack(input, rate).catch(() => {});
    testMessage = _dT('Erkenne …'); render();
    try {
      const result = await api.testPaxSpeech(wav, await saved);
      if (result && result.ok) {
        const target = result.intent ? _dT(TEST_TARGETS[result.intent] || 'Frage')
          : result.freeClosed === true ? _dT('freie Fragen erst ab dem Einsteigen') : _dT('keine passende Frage gerade');
        testMessage = _dT('Verstanden: ') + '„' + result.transcript + '“ → ' + target
          + (result.preview ? ' ' + _dT('(im Flug; gerade läuft keine Mission)') : '') + ' · ' + levelText;
      } else testMessage = (result && result.transcript ? _dT('Verstanden: ') + '„' + result.transcript + '“ – ' : '') + errorText(resultError(result)) + ' · ' + levelText;
    } catch (_) { testMessage = errorText('') + ' · ' + levelText; }
    render();
  }

  // Diagnose (Hilfe & Diagnose): Roh- und gesendete Fassung lokal ablegen, nur wenn eingeschaltet.
  // Die Rohfassung in voller Mikrofon-Abtastrate, ungepegelt.
  async function keepRecording(raw, sent, rate, test) {
    if (!settings || settings.saveRecordings !== true || !api.savePaxRecording) return;
    try {
      const result = await api.savePaxRecording(encodeRaw(raw, rate), sent, test);
      return result?.ok ? result.base : undefined;
    } catch (_) { return undefined; }
  }
  function encodeRaw(input, sampleRate) {
    const buffer = new ArrayBuffer(44 + input.length * 2), view = new DataView(buffer);
    const text = (at, value) => { for (let i = 0; i < value.length; i++) view.setUint8(at + i, value.charCodeAt(i)); };
    text(0, 'RIFF'); view.setUint32(4, 36 + input.length * 2, true); text(8, 'WAVE'); text(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, input.length * 2, true);
    for (let i = 0; i < input.length; i++) { const sample = Math.max(-1, Math.min(1, input[i])); view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true); }
    return new Uint8Array(buffer);
  }

  async function save(patch) {
    message = '';
    if (settings) settings = { ...settings, ...patch };
    try { const result = await api.setPaxTalk(patch); if (result && result.settings) settings = result.settings; }
    catch (error) { message = error.message; }
    if (settings && !settings.enabled) closeMic();
    syncStandby();
    render();
  }
  $('paxTalkEnabled').onchange = () => save({ enabled: $('paxTalkEnabled').checked });
  $('paxTalkMic').onchange = () => { closeMic(); save({ micDeviceId: $('paxTalkMic').value }); };
  $('paxTalkLevelMode').onchange = () => save({ micLevelMode: $('paxTalkLevelMode').value === 'manual' ? 'manual' : 'auto' });
  $('paxTalkGain').oninput = () => { if (settings) { settings.micGainDb = Number($('paxTalkGain').value) || 0; $('paxTalkGainValue').textContent = (settings.micGainDb > 0 ? '+' : '') + settings.micGainDb + ' dB'; } };
  $('paxTalkGain').onchange = () => save({ micGainDb: Number($('paxTalkGain').value) || 0 });
  $('paxRecordingsCheckbox').onchange = () => save({ saveRecordings: $('paxRecordingsCheckbox').checked });
  $('paxRecordingsFolderButton').onclick = () => { api.openPaxRecordings().catch(() => {}); };
  $('paxTalkSttModel').onchange = () => save({ sttModel: $('paxTalkSttModel').value === 'lite' ? 'lite' : '' });
  $('paxTalkMicRefresh').onclick = () => { message = ''; refreshMics(true); };
  $('paxTalkTest').onclick = () => runTest();
  $('paxTalkLearn').onclick = async () => {
    learning = true; message = ''; render();
    try {
      const result = await api.learnPaxTalkButton();
      if (result && result.settings) settings = result.settings;
      message = result && result.ok ? (result.added ? result.added.label : _dT('Eingabe')) + _dT(' hinzugefügt.') : (result && result.error) || _dT('Kein Button erkannt.');
    } catch (error) { message = error.message; }
    learning = false; render();
  };
  api.onPaxTalkRecord(state => { if (state && state.active) start(state.pressedAt); else stop(state && state.releasedAt); });
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', () => refreshMics(false));
  window.addEventListener('pagehide', closeMic);
  if (window.GAI18n) window.GAI18n.onChange(() => { refreshMics(false); render(); });
  const takeTracker = state => {
    const pid = state && state.tracker && state.tracker.pid;
    trackerUp = Boolean(pid);
    // Tracker neu gestartet (z. B. Update): Mikrofon frisch oeffnen (Testflug 07.12.2026).
    if (pid && trackerPid && pid !== trackerPid && stream) reopenMic('tracker_restart', false);
    if (pid) trackerPid = pid;
  };
  api.getState().then(state => { settings = (state.settings && state.settings.paxTalk) || null; takeTracker(state); refreshMics(false); syncStandby(); }).catch(() => {});
  if (api.onStateChanged) api.onStateChanged(state => {
    if (state && state.tracker !== undefined) takeTracker(state);
    if (state && state.settings && state.settings.paxTalk) { settings = state.settings.paxTalk; render(); }
    syncStandby();
  });
})();
