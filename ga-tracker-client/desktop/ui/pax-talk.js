(function () {
  'use strict';
  // Intercom (docs/Pax Conversation Plan.md, E4): Intercom-Taste halten, sprechen,
  // loslassen. Aufgenommen wird nur, solange die Taste gedrueckt ist; die Aufnahme
  // geht als WAV (16 kHz mono) an den Tracker, der erkennt und die Frage stellt.
  // Das Mikrofon bleibt nach der letzten Frage eine Minute offen, damit der
  // Anfang der naechsten Frage nicht verloren geht, und wird dann geschlossen.
  const _dT = text => (window.gaDesktopT ? window.gaDesktopT(text) : window.GAI18n ? window.GAI18n.phrase(text) : text);
  const api = window.trackerDesktop;
  const $ = id => document.getElementById(id);
  if (!api || !api.setPaxTalk || !$('paxTalkEnabled')) return;

  const TARGET_RATE = 16000, MAX_SECONDS = 15, MIN_MS = 400, MIC_IDLE_MS = 60000;
  let settings = null, learning = false, message = '', busy = false;
  let stream = null, context = null, source = null, processor = null, idleTimer = null;
  let recording = false, startedAt = 0, chunks = [], frames = 0;

  const ERRORS = {
    nothing_heard: 'Nichts verstanden. Bitte nochmal deutlicher.',
    no_match: 'Das passt gerade zu keiner Frage an den Pax.',
    no_pax_menu: 'Gerade ist keine Frage an den Pax möglich.',
    pax_not_available: 'Gerade ist keine Frage an den Pax möglich.',
    voice_key_missing: 'Für die Spracherkennung fehlt der Stimmen-Schlüssel (Konto).',
    transcription_failed: 'Spracherkennung fehlgeschlagen. Schlüssel oder Verbindung prüfen.',
    audio_too_short: 'Zu kurz – Intercom-Taste beim Sprechen gedrückt halten.',
    audio_too_long: 'Zu lang – bitte höchstens 15 Sekunden.',
    pax_speech_busy: 'Die letzte Frage wird noch erkannt.',
    tracker_not_running: 'Tracker ist nicht gestartet.',
    tracker_too_old: 'Der Tracker kennt das Intercom noch nicht (Update nötig).',
    mission_intent_not_allowed: 'Diese Frage ist gerade nicht möglich.',
    mic_denied: 'Kein Zugriff aufs Mikrofon.'
  };
  const errorText = code => _dT(ERRORS[code] || 'Frage konnte nicht gestellt werden.');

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
    }
    $('paxTalkLearn').disabled = learning || (settings && settings.bindings.length >= 4);
    $('paxTalkLearn').textContent = _dT(learning ? 'Warte auf Button …' : '+ Intercom-Taste hinzufügen');
    $('paxTalkStatus').textContent = message || _dT(recording ? 'Höre zu …' : busy ? 'Erkenne …'
      : !settings || !settings.enabled ? 'Intercom ist aus.' : settings.bindings.length ? 'Bereit: Intercom-Taste halten und sprechen.' : 'Bitte zuerst eine Intercom-Taste hinzufügen.');
    $('paxTalkStatus').classList.toggle('active', recording);
  }

  function closeMic() {
    clearTimeout(idleTimer); idleTimer = null;
    try { processor && processor.disconnect(); source && source.disconnect(); } catch (_) {}
    if (stream) stream.getTracks().forEach(track => track.stop());
    if (context) context.close().catch(() => {});
    stream = context = source = processor = null;
  }
  async function openMic() {
    clearTimeout(idleTimer); idleTimer = null;
    if (stream) return;
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
    context = new AudioContext();
    source = context.createMediaStreamSource(stream);
    processor = context.createScriptProcessor(4096, 1, 1);
    processor.onaudioprocess = event => {
      if (!recording) return;
      const data = event.inputBuffer.getChannelData(0);
      chunks.push(new Float32Array(data)); frames += data.length;
      if (frames > context.sampleRate * MAX_SECONDS) stop();
    };
    source.connect(processor); processor.connect(context.destination);
  }

  // Lineares Heruntertakten auf 16 kHz, 16 bit PCM, WAV-Kopf.
  function encodeWav(sampleRate) {
    const input = new Float32Array(frames);
    let offset = 0;
    for (const chunk of chunks) { input.set(chunk, offset); offset += chunk.length; }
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

  async function start() {
    if (!settings || !settings.enabled || recording || busy) return;
    message = ''; chunks = []; frames = 0; startedAt = Date.now(); recording = true; render();
    try { await openMic(); }
    catch (_) { recording = false; message = errorText('mic_denied'); closeMic(); render(); }
  }
  async function stop() {
    if (!recording) return;
    recording = false;
    const heldMs = Date.now() - startedAt, rate = context ? context.sampleRate : 48000;
    clearTimeout(idleTimer); idleTimer = setTimeout(closeMic, MIC_IDLE_MS);
    if (heldMs < MIN_MS || frames < rate * MIN_MS / 1000) { message = errorText('audio_too_short'); chunks = []; frames = 0; render(); return; }
    const wav = encodeWav(rate);
    chunks = []; frames = 0; busy = true; render();
    try {
      const result = await api.submitPaxSpeech(wav);
      message = result && result.ok
        ? _dT('Gehört: ') + '„' + result.transcript + '“'
        : (result && result.transcript ? _dT('Gehört: ') + '„' + result.transcript + '“ – ' : '') + errorText(result && result.error);
    } catch (error) { message = errorText(''); }
    busy = false; render();
  }

  async function save(patch) {
    message = '';
    if (settings) settings = { ...settings, ...patch };
    try { const result = await api.setPaxTalk(patch); if (result && result.settings) settings = result.settings; }
    catch (error) { message = error.message; }
    if (settings && !settings.enabled) closeMic();
    render();
  }
  $('paxTalkEnabled').onchange = () => save({ enabled: $('paxTalkEnabled').checked });
  $('paxTalkLearn').onclick = async () => {
    learning = true; message = ''; render();
    try {
      const result = await api.learnPaxTalkButton();
      if (result && result.settings) settings = result.settings;
      message = result && result.ok ? (result.added ? result.added.label : _dT('Eingabe')) + _dT(' hinzugefügt.') : (result && result.error) || _dT('Kein Button erkannt.');
    } catch (error) { message = error.message; }
    learning = false; render();
  };
  api.onPaxTalkRecord(state => { if (state && state.active) start(); else stop(); });
  window.addEventListener('pagehide', closeMic);
  if (window.GAI18n) window.GAI18n.onChange(render);
  api.getState().then(state => { settings = (state.settings && state.settings.paxTalk) || null; render(); }).catch(() => {});
  if (api.onStateChanged) api.onStateChanged(state => { if (state && state.settings && state.settings.paxTalk) { settings = state.settings.paxTalk; render(); } });
})();
