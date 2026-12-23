(function (root, factory) {
  var api = factory(typeof module === 'object' && module.exports ? require('../pax-audio-style.js') : root.GAPaxAudioStyle);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GATrackerAudioPlayer = api;
})(typeof window !== 'undefined' ? window : null, function (audioStyle) {
  'use strict';
  function createPlayer(options) {
    var context = null, active = null, state = null, fetching = false, stopped = false;
    var deviceId = options.deviceId, clientId = options.clientId, lastNotice = '', retryTimer = null;
    // Radio hold: { mode: 'pause' } returns the job to the tracker queue, { mode: 'dim', factor } attenuates.
    // { mode: 'pause', replies: true } still plays the answer to the pilot's own question (job.reply).
    var hold = null;
    function held(job) { return !!hold && hold.mode === 'pause' && !(hold.replies && (!job || job.reply === true)); }
    function holdFactor() { return hold && hold.mode === 'dim' ? hold.factor : 1; }
    var request = function (payload) { return bounded(Promise.resolve().then(function () {
      return options.request(Object.assign({}, payload, { deviceId: deviceId, clientId: clientId }));
    }), 'audio_control_timeout', null, options.controlTimeoutMs || 2500); };
    var warningBuffers = new Map();
    function warningKind(kind) { return ['airspace', 'airspaceVertical', 'terrain', 'waypoint', 'traffic'].indexOf(kind) >= 0; }
    function sequenceStage(stage) { return /^(before|after):[0-7]$/.test(stage); }
    function effectStage(stage) { return stage === 'cue' || sequenceStage(stage); }
    function setStage(current, stage) {
      if (current.stage !== stage) { current.stage = stage; current.offset = 0; }
    }
    function selected(job) {
      var kind = typeof job === 'string' ? job : job && job.kind;
      if (!state || !state.target || state.target.deviceId !== deviceId || !state.settings.enabled) return false;
      if (warningKind(kind)) return state.settings[kind] !== false;
      if (kind === 'cargo') return state.settings.effectsEnabled;
      if (kind === 'boarding' || kind === 'farewell') return state.settings.paxEnabled || state.settings.effectsEnabled;
      if (kind === 'poi' && job && job.cueSequence
        && ((job.cueSequence.before && job.cueSequence.before.length) || (job.cueSequence.after && job.cueSequence.after.length))) {
        return state.settings.paxEnabled || state.settings.effectsEnabled;
      }
      return state.settings.paxEnabled;
    }
    function getContext() { if (!context) context = new options.AudioContext(); return context; }
    async function unlock() { try { var ctx = getContext(); if (ctx.state !== 'running') await bounded(ctx.resume(), 'audio_unlock_timeout'); return ctx.state === 'running'; } catch (_) { return false; } }
    function bounded(operation, error, abort, timeoutMs) {
      var timer;
      var settled = Promise.race([operation, new Promise(function (_, reject) {
        timer = setTimeout(function () { if (abort) abort(); reject(new Error(error)); }, timeoutMs || options.preparationTimeoutMs || 15000);
      })]);
      return settled.then(function(value) { clearTimeout(timer); return value; }, function(error) { clearTimeout(timer); throw error; });
    }
    function position(current) {
      return { stage: current.stage, offset: Math.max(0, current.offset + (current.source ? Math.min(getContext().currentTime, current.stopAt || Infinity) - current.startedAt : 0)) };
    }
    function silence(current) {
      if (current.download) current.download.abort();
      if (current.preloadController) current.preloadController.abort();
      if (current.source) { try { current.source.stop(); } catch (_) {} }
      if (current.resolveClip) current.resolveClip();
      current.source = null;
      if (current.delayTimer) clearTimeout(current.delayTimer);
      if (current.delayResolve) current.delayResolve();
      current.delayTimer = null; current.delayResolve = null;
      clearTimeout(current.leaseTimer); clearTimeout(current.renewTimer); clearTimeout(current.watchdog);
    }
    function waitEffectDelay(current, delayMs) {
      if (!delayMs || current.offset > 0 || !state || !state.settings.effectsEnabled || current.done) return Promise.resolve();
      return new Promise(function (resolve) {
        current.delayResolve = function () { if (!current.delayTimer) return; clearTimeout(current.delayTimer); current.delayTimer = null; current.delayResolve = null; resolve(); };
        current.delayTimer = setTimeout(current.delayResolve, delayMs);
      });
    }
    async function finish(current, completed, deviceSwitch) {
      if (current.done) return;
      current.done = true;
      var cursor = position(current);
      if (current.holdPaused) {
        // Resume speech slightly earlier for context; a warning segment restarts from its beginning.
        cursor = { stage: cursor.stage, offset: cursor.stage === 'audio' ? Math.max(0, cursor.offset - 1.5) : /^warning:/.test(cursor.stage) ? 0 : cursor.offset };
      }
      silence(current);
      try { await request({ action: 'release', effectId: current.job.effectId, completed: completed,
        retryable: !completed && !!deviceSwitch, deviceSwitch: !!deviceSwitch, position: cursor, error: current.error || '' }); } catch (_) {}
      if (active === current) active = null;
      if (typeof options.onPlayback === 'function') options.onPlayback(null);
      if ((!deviceSwitch || current.preempted) && !stopped) pump();
    }
    function armLease(current, sentAt) {
      clearTimeout(current.leaseTimer);
      // Stop locally before the server's five-second lease can be reassigned.
      var remaining = Math.max(0, 4000 - (Date.now() - (sentAt || Date.now())));
      current.leaseDeadline = Date.now() + remaining;
      if (current.source) {
        current.stopAt = getContext().currentTime + remaining / 1000;
        try { current.source.stop(current.stopAt);
        if (current.noise) current.noise.stop(current.stopAt); } catch (_) {}
      }
      current.leaseTimer = setTimeout(function () { finish(current, false, true); }, remaining);
    }
    async function renew(current) {
      if (current.done) return;
      try {
        var sentAt = Date.now();
        var result = await request({ action: 'renew', effectId: current.job.effectId, position: position(current) });
        if (current.done) return;
        if (!result.continued) { await finish(current, false, true); return; }
        armLease(current, sentAt);
      } catch (_) { /* The local lease timer stops playback if the tracker cannot be reached. */ }
      if (!current.done) current.renewTimer = setTimeout(function () { renew(current); }, 1000);
    }
    function decode(bytes) {
      return bounded(new Promise(function(resolve, reject) {
        var result = getContext().decodeAudioData(bytes, resolve, reject);
        if (result && result.then) result.then(resolve, reject);
      }), 'audio_decode_timeout');
    }
    function warningBuffer(job, stage, signal, pack) {
      var key = pack + ':' + job.clips[Number(stage.split(':')[1])];
      if (warningBuffers.has(key)) return warningBuffers.get(key);
      var pending = bounded(options.fetchClip(job, stage, signal, pack), 'warning_download_timeout').then(decode)
        .catch(function(error) { warningBuffers.delete(key); throw error; });
      warningBuffers.set(key, pending);
      while (warningBuffers.size > 64) warningBuffers.delete(warningBuffers.keys().next().value);
      return pending;
    }
    function prewarm(current) {
      current.preloadController = typeof AbortController === 'function' ? new AbortController() : null;
      var index = 0, pack = state.settings.voicePack || '';
      async function worker() {
        while (!current.done && index < current.job.clips.length) {
          var stage = 'warning:' + index++;
          try { await warningBuffer(current.job, stage, current.preloadController && current.preloadController.signal, pack); } catch (_) {}
        }
      }
      for (var i = 0; i < 4; i++) worker();
    }
    async function playClip(current, stage, gain) {
      if (current.done || (effectStage(stage) && !state.settings.effectsEnabled) || (stage === 'audio' && !state.settings.paxEnabled)) return;
      if (current.stage === 'audio' && stage === 'cue') return;
      setStage(current, stage);
      var download = typeof AbortController === 'function' ? new AbortController() : null;
      current.download = download;
      var ctx = getContext(), buffer;
      if (current.job.clips) buffer = await warningBuffer(current.job, stage, download && download.signal, state.settings.voicePack || '');
      else {
        var bytes = await bounded(options.fetchClip(current.job, stage, download && download.signal), stage + '_download_timeout', function () { if (download) download.abort(); });
        if (current.done) return;
        buffer = await decode(bytes);
      }
      if (current.done || current.offset >= buffer.duration) return;
      if (ctx.state !== 'running') await bounded(ctx.resume(), 'audio_unlock_timeout');
      if (current.done) return;
      if (ctx.state !== 'running') throw new Error('audio_locked');
      var sinkId = options.getOutputDeviceId ? options.getOutputDeviceId() : '';
      if (typeof ctx.setSinkId === 'function' && ctx.sinkId !== sinkId) await ctx.setSinkId(sinkId || '');
      if (current.done) return;
      var source = ctx.createBufferSource(), volume = ctx.createGain();
      current.source = source; current.gain = volume; current.clipGain = gain;
      source.buffer = buffer; volume.connect(ctx.destination);
      var style = state.settings.audioStyle || 'intercom_noise';
      var chain = stage === 'audio' && style !== 'clear'
        ? audioStyle.buildIntercomChain(ctx, volume, buffer.duration - current.offset, { noise: style === 'intercom_noise' }) : null;
      current.noise = chain && chain.noise;
      source.connect(chain ? chain.input : volume);
      volume.gain.value = state.settings.volume * gain * holdFactor();
      current.startedAt = ctx.currentTime;
      await new Promise(function (resolve, reject) {
        var done = false;
        var playbackTimer = setTimeout(function () { end(new Error('audio_playback_stalled')); }, Math.max(1000, (buffer.duration - current.offset + 2.5) * 1000));
        function end(error) {
          if (done) return; done = true;
          clearTimeout(playbackTimer);
          source.onended = null;
          if (typeof options.onAudible === 'function') {
            try { options.onAudible(false, current.job, stage); } catch (_) {}
          }
          try { if (current.noise) current.noise.stop(); } catch (_) {}
          current.noise = null;
          if (chain) chain.disconnect();
          try { source.disconnect(); volume.disconnect(); } catch (_) {}
          if (error) reject(error); else resolve();
        }
        current.resolveClip = function () { end(); };
        source.onended = function () { end(); };
        try { source.start(0, current.offset); }
        catch (error) { end(error); return; }
        if (typeof options.onAudible === 'function') {
          try { options.onAudible(true, current.job, stage); } catch (_) {}
        }
        if (current.noise) current.noise.start();
        current.stopAt = ctx.currentTime + Math.max(0, current.leaseDeadline - Date.now()) / 1000;
        source.stop(current.stopAt);
        if (current.noise) current.noise.stop(current.stopAt);
      });
      if (current.skipEffect && effectStage(stage)) { current.skipEffect = false; current.source = null; current.offset = 0; return; }
      if (current.skipSpeech && stage === 'audio') { current.skipSpeech = false; current.source = null; current.offset = 0; return; }
      if (!current.done && position(current).offset + 0.1 < buffer.duration) throw new Error('audio_lease_expired');
      if (!current.done) { current.source = null; current.offset = 0; }
    }
    async function pump() {
      if (stopped || fetching || active || held() || !state || !state.target || state.target.deviceId !== deviceId || !state.settings.enabled) return;
      clearTimeout(retryTimer); retryTimer = null;
      fetching = true;
      var ownsFetch = true;
      try {
        var next = await request(hold && hold.replies ? { action: 'next', repliesOnly: true } : { action: 'next' });
        if (!next.job || stopped || !selected(next.job) || held(next.job)) return;
        if (!(await unlock())) { if (options.onError) options.onError('Audio bitte durch Antippen aktivieren.'); return; }
        var started = Date.now();
        var claim = await request({ action: 'claim', effectId: next.job.effectId });
        if (!claim.claimed) return;
        var cursor = claim.job && claim.job.playback && claim.job.playback.position || { stage: 'cue', offset: 0 };
        if (typeof options.onDiagnostic === 'function' && (cursor.offset > 0 || cursor.stage !== 'cue')) {
          try { options.onDiagnostic('claim ' + next.job.effectId + ' kind=' + next.job.kind + ' resume stage=' + cursor.stage + ' offset=' + Number(cursor.offset).toFixed(2)); } catch (_) {}
        }
        var current = { job: next.job, stage: cursor.stage, offset: cursor.offset, startedAt: 0, done: false };
        active = current;
        if (stopped || !selected(next.job) || held(next.job) || Date.now() - started > 3000) { current.holdPaused = !!hold; await finish(current, false, true); return; }
        armLease(current, started); current.renewTimer = setTimeout(function () { renew(current); }, 1000);
        current.watchdog = setTimeout(function () { finish(current, false, false); }, 180000);
        if (options.onPlayback) options.onPlayback(next.job);
        if (next.job.clips) prewarm(current);
        // Do not hold the pump lock during the clip: completion can request the next job.
        fetching = false; ownsFetch = false;
        try {
          if (next.job.cue && next.job.cue.audioAvailable && current.stage === 'cue' && state.settings.effectsEnabled) {
            try { await playClip(current, 'cue', Number(next.job.cue.gain) || 0.38); }
            catch (error) {
              if (!next.job.audioAvailable || error.message === 'audio_lease_expired') throw error;
              if (current.source) { try { current.source.stop(); } catch (_) {} current.source = null; }
              current.offset = 0;
              if (options.onError) options.onError(error.message);
            }
          }
          var before = next.job.cueSequence && next.job.cueSequence.before || [];
          var after = next.job.cueSequence && next.job.cueSequence.after || [];
          if (!current.done && current.stage === 'cue') setStage(current, before.length ? 'before:0' : 'audio');
          var beforeStart = /^before:/.test(current.stage) ? Number(current.stage.split(':')[1]) : (current.stage === 'cue' ? 0 : before.length);
          for (var beforeIndex = beforeStart; beforeIndex < before.length && !current.done; beforeIndex++) {
            setStage(current, 'before:' + beforeIndex);
            await waitEffectDelay(current, before[beforeIndex].delayMs);
            if (state.settings.effectsEnabled && before[beforeIndex].audioAvailable) await playClip(current, current.stage, Number(before[beforeIndex].gain) || 0.38);
            if (current.done) break;
            setStage(current, beforeIndex + 1 < before.length ? 'before:' + (beforeIndex + 1) : 'audio');
          }
          if (!current.done && next.job.audioAvailable && current.stage !== 'after:0' && !/^after:/.test(current.stage)) {
            setStage(current, 'audio');
            await playClip(current, 'audio', 1);
            if (!current.done) setStage(current, after.length ? 'after:0' : 'after:done');
          }
          var afterStart = /^after:/.test(current.stage) ? Number(current.stage.split(':')[1]) : 0;
          for (var afterIndex = afterStart; afterIndex < after.length && !current.done; afterIndex++) {
            setStage(current, 'after:' + afterIndex);
            await waitEffectDelay(current, after[afterIndex].delayMs);
            if (state.settings.effectsEnabled && after[afterIndex].audioAvailable) await playClip(current, current.stage, Number(after[afterIndex].gain) || 0.38);
            if (current.done) break;
            setStage(current, afterIndex + 1 < after.length ? 'after:' + (afterIndex + 1) : 'after:done');
          }
          if (next.job.clips) {
            var first = /^warning:/.test(current.stage) ? Number(current.stage.split(':')[1]) : 0;
            for (var index = first; index < next.job.clips.length && !current.done; index++) {
              await playClip(current, 'warning:' + index, 1);
              if (!current.done && index + 1 < next.job.clips.length) {
                current.stage = 'warning:' + (index + 1);
                await new Promise(function (resolve) { setTimeout(resolve, 80); });
              }
            }
          }
          if (!current.done) await finish(current, true, false);
        } catch (error) {
          current.error = error.message || 'audio_playback_failed';
          if (!current.done && options.onError) options.onError(current.error);
          // The scheduled AudioBufferSource stop can beat the JS lease timer.
          // Preserve the cursor just like that timer; this is not a completed voice.
          await finish(current, false, current.error === 'audio_lease_expired');
        }
      } catch (error) {
        if (options.onError) options.onError(error.message || 'Tracker nicht erreichbar.');
        if (!stopped) retryTimer = setTimeout(pump, options.retryDelayMs || 1000);
      }
      finally { if (ownsFetch) fetching = false; }
    }
    function update(value) {
      state = value;
      if (active && active.job.clips && state && state.playback && state.playback.priorityAvailable && !active.preempted) {
        // The same serial player owns warnings and voices. Return the current
        // warning segment to the queue, then resume it after the voice job.
        active.preempted = true;
        finish(active, false, true);
      }
      if (active && !selected(active.job)) finish(active, false, true);
      else if (active && state && active.stage === 'audio' && !state.settings.paxEnabled && active.source) {
        active.skipSpeech = true; try { active.source.stop(); } catch (_) {}
        if (active.resolveClip) active.resolveClip();
      }
      else if (active && state && effectStage(active.stage) && !state.settings.effectsEnabled && active.source) {
        active.skipEffect = true; try { active.source.stop(); } catch (_) {}
        if (active.resolveClip) active.resolveClip();
      }
      if (active && state && !state.settings.effectsEnabled && active.delayResolve) active.delayResolve();
      if (active && active.gain && state) active.gain.gain.value = state.settings.volume * active.clipGain * holdFactor();
      var notice = state ? state.revision + ':' + (state.playback && state.playback.notification || '') : '';
      if (notice !== lastNotice) {
        lastNotice = notice;
        if (state && state.playback && state.playback.playbackAvailable) pump();
      }
    }
    function setHold(value) {
      var next = value && value.mode === 'pause' ? { mode: 'pause', replies: value.replies === true }
        : value && value.mode === 'dim' ? { mode: 'dim', factor: Math.max(0, Math.min(1, Number(value.factor) || 0)) } : null;
      var wasPaused = hold && hold.mode === 'pause';
      hold = next;
      if (typeof options.onDiagnostic === 'function') {
        var cursor = active && !active.done ? position(active) : null;
        try { options.onDiagnostic('hold ' + (next ? next.mode + (next.mode === 'dim' ? ':' + next.factor : next.replies ? ':replies' : '') : 'off')
          + (cursor ? ' active=' + active.job.effectId + ' kind=' + active.job.kind + ' stage=' + cursor.stage + ' offset=' + cursor.offset.toFixed(2) : ' active=none')
          + (wasPaused && !next ? ' resume=queue' : '')); } catch (_) {}
      }
      if (next && next.mode === 'pause') {
        clearTimeout(retryTimer); retryTimer = null;
        if (active && !active.done && held(active.job)) { active.holdPaused = true; finish(active, false, true); }
        if (next.replies && !stopped) pump();
        return;
      }
      if (active && active.gain && state) active.gain.gain.value = state.settings.volume * active.clipGain * holdFactor();
      if (wasPaused && !stopped) pump();
    }
    async function stop() { stopped = true; clearTimeout(retryTimer); if (active) await finish(active, false, true); if (context) await context.close(); }
    return { update: update, pump: pump, unlock: unlock, stop: stop, setHold: setHold,
      setOutputDevice: async function (id) { var ctx = getContext(); if (typeof ctx.setSinkId !== 'function') throw new Error('Ausgangswahl wird auf diesem Gerät nicht unterstützt.'); await ctx.setSinkId(id || ''); },
      get active() { return !!active; } };
  }
  return { createPlayer: createPlayer };
});
