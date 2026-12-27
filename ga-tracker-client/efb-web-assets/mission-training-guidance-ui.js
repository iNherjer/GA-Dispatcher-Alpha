(function (root) {
  'use strict';
function tgEfbDelta(value) { return root.GAEfbUiScale ? root.GAEfbUiScale.delta(value) : value; }
function tgEfbViewport() { return root.GAEfbUiScale ? root.GAEfbUiScale.viewport() : {width:root.innerWidth,height:root.innerHeight}; }
function tgEfbRect(element) { var r = element.getBoundingClientRect(); return {left:tgEfbDelta(r.left),right:tgEfbDelta(r.right),top:tgEfbDelta(r.top),bottom:tgEfbDelta(r.bottom),width:tgEfbDelta(r.width),height:tgEfbDelta(r.height)}; }


  // English UI: the shared mission control core translates the rendered banner in place
  // (display only; the tracker guidance stays German).
  function translateNode(node) {
    var core = root.GAMissionControlUiCore;
    if (node && core && typeof core.translateDom === 'function') core.translateDom(node);
  }
  function displayText(value) {
    var core = root.GAMissionControlUiCore;
    return core && typeof core.displayText === 'function' ? core.displayText(value) : value;
  }
  if (root.GAI18n && typeof root.GAI18n.onChange === 'function' && root.document) {
    root.GAI18n.onChange(function () {
      var nodes = root.document.querySelectorAll('.training-guidance');
      for (var i = 0; i < nodes.length; i++) {
        nodes[i]._trainingSignature = ''; // the next tracker update renews the aria-label
        translateNode(nodes[i]);
        if (nodes[i]._trainingParts) fit(nodes[i]);
      }
    });
  }

  function clampProgress(value) {
    var number = Number(value);
    return isFinite(number) ? Math.max(0, Math.min(1, number)) : 0;
  }

  function text(value, fallback) {
    var result = String(value == null ? '' : value).trim();
    return result || (fallback || '');
  }

  function formatHistoryTime(value) {
    if (value == null || value === '') return '';
    var raw = String(value).trim();
    if (/^\d{1,2}:\d{2}(?::\d{2})?$/.test(raw)) return raw;
    var timestamp = /^\d+(?:\.\d+)?$/.test(raw) ? Number(raw) : Date.parse(raw);
    if (!isFinite(timestamp)) return raw;
    if (timestamp < 100000000000) timestamp *= 1000;
    var date = new Date(timestamp);
    if (!isFinite(date.getTime())) return raw;
    function pad(part) { return part < 10 ? '0' + part : String(part); }
    return pad(date.getDate()) + '.' + pad(date.getMonth() + 1) + '.' + date.getFullYear()
      + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':' + pad(date.getSeconds());
  }

  function stepModel(step, rows) {
    if (step && typeof step === 'object' && step.action) {
      return {
        action: text(step.action),
        values: (Array.isArray(step.values) ? step.values : []).filter(Boolean).slice(0, 2).map(function (value) {
          return { name: text(value.name), target: text(value.target), now: text(value.now), ok: value.ok !== false };
        }),
        rest: text(step.rest),
        progress: step.progress == null ? null : clampProgress(step.progress)
      };
    }
    var row = rows.filter(function (item) { return item && (item.status === 'active' || item.status === 'error'); })[0];
    if (!row) return null;
    return { action: text(row.label).split(' · ')[0], values: [], rest: '', progress: clampProgress(row.progress) };
  }

  function buildViewModel(guidance, allowedActions) {
    function allowed(intent) {
      return !Array.isArray(allowedActions) || allowedActions.indexOf(intent) >= 0;
    }
    var source = guidance && typeof guidance === 'object' ? guidance : {};
    var rows = Array.isArray(source.rows) ? source.rows : [];
    var history = Array.isArray(source.history) ? source.history : [];
    return {
      visible: source.visible === true,
      title: text(source.title, 'Training'),
      phaseLabel: text(source.phaseLabel),
      notice: text(source.notice),
      introduction: (function () {
        var instruction = text(source.instruction);
        var match = instruction.match(/^[\s\S]*?[.!?](?:\s|$)/);
        if (match) instruction = match[0].trim();
        return instruction.length > 150 ? instruction.slice(0, 147).trim() + '…' : instruction;
      })(),
      position: text(source.position),
      // Trackers before v760 send no step: fall back to the row that is active now.
      step: stepModel(source.step, rows),
      grades: Array.isArray(source.grades) ? source.grades.filter(function (entry) { return entry && entry.grade; })
        .map(function (entry) { return { label: text(entry.label, 'Übung'), grade: text(entry.grade) }; }) : [],
      canExtra: Array.isArray(allowedActions) && allowedActions.indexOf('training_extra') >= 0,
      attempt: source.attempt == null ? '' : String(source.attempt),
      canRepeat: source.canRepeat === true && allowed('training_repeat_instruction'),
      canStart: source.canStart === true && allowed('training_ready'),
      preparing: source.preparing === true,
      canAbort: source.canAbort === true && allowed('training_abort'),
      canEnd: source.canEnd === true && allowed('training_end'),
      // Kurz gesperrte Knöpfe (zum Beispiel während einer Ansage) bleiben grau stehen, statt zu verschwinden.
      showRepeat: source.canRepeat === true,
      showAbort: source.canAbort === true,
      showEnd: source.canEnd === true,
      repeatable: allowed('training_repeat_exercise') && Array.isArray(source.repeatable)
        ? source.repeatable.filter(function (entry) { return entry && entry.id; }).map(function (entry) { return { id: String(entry.id), label: text(entry.label, 'Übung') }; }) : [],
      // Trackers from v761 on name the exercises that are still open; older ones only offer "Neue Übung".
      selectable: Array.isArray(allowedActions) && allowed('training_choose_exercise') && Array.isArray(source.selectable)
        ? source.selectable.filter(function (entry) { return entry && entry.id; }).map(function (entry) { return { id: String(entry.id), label: text(entry.label, 'Übung') }; }) : [],
      rows: rows.map(function (row, index) {
        row = row && typeof row === 'object' ? row : {};
        var status = ['pending', 'active', 'complete', 'error'].indexOf(row.status) >= 0 ? row.status : 'pending';
        return {
          number: index + 1,
          id: text(row.id, String(index + 1)),
          label: text(row.label, 'Schritt ' + (index + 1)),
          status: status,
          progress: clampProgress(row.progress),
          detail: text(row.detail)
        };
      }),
      history: history.map(function (entry) {
        entry = entry && typeof entry === 'object' ? entry : {};
        return { at: formatHistoryTime(entry.at), text: text(entry.text) };
      }).filter(function (entry) { return entry.text; })
    };
  }

  function el(doc, tag, className, value) {
    var node = doc.createElement(tag);
    if (className) node.className = className;
    if (value != null) node.textContent = String(value);
    return node;
  }

  // Write into the existing text node. A replaced node under the pressed finger costs the click in the EFB.
  function setText(node, value) {
    var next = String(value == null ? '' : value);
    if (node._trainingText === next) return;
    node._trainingText = next;
    if (node.firstChild && node.firstChild.nodeType === 3 && !node.firstChild.nextSibling) node.firstChild.nodeValue = next;
    else node.textContent = next;
    translateNode(node);
  }
  function show(node, visible) { if (node.hidden === visible) node.hidden = !visible; }

  // The banner is built once. Later updates only change texts, states and the buttons that really come or go.
  function getRoot(doc, id) {
    var node = doc.getElementById(id);
    if (node) return node;
    node = el(doc, 'section', 'training-guidance is-collapsed', null);
    node.id = id;
    node.hidden = true;
    var parts = node._trainingParts = {};
    function part(name, tag, parent) {
      parts[name] = el(doc, tag, 'training-guidance-' + name, null);
      parent.appendChild(parts[name]);
      return parts[name];
    }
    var head = part('head', 'header', node);
    var block = part('title-block', 'div', head);
    part('title', 'strong', block);
    part('phase', 'span', block);
    var collapse = part('collapse', 'button', head);
    collapse.type = 'button';
    collapse.setAttribute('data-training-action', 'collapse');
    var step = part('step', 'div', node);
    part('action', 'div', step).setAttribute('aria-live', 'polite');
    part('values', 'div', step);
    var meter = part('meter', 'div', step);
    part('rest', 'span', meter);
    var track = part('progress', 'div', meter);
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-label', 'Fortschritt');
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', '100');
    part('progress-fill', 'span', track);
    part('notice', 'p', step);
    var body = part('body', 'div', node);
    part('instruction', 'p', body);
    part('grades', 'div', body);
    part('list', 'div', body);
    part('history', 'div', body).hidden = true;
    var question = part('question', 'div', node);
    question.setAttribute('role', 'alertdialog');
    question.hidden = true;
    part('question-text', 'p', question).id = id + 'Question';
    question.setAttribute('aria-labelledby', id + 'Question');
    part('choices', 'div', question);
    part('actions', 'div', node);
    part('more', 'div', node);
    var grip = part('resize', 'div', node);
    grip.tabIndex = 0;
    grip.setAttribute('role', 'slider');
    grip.setAttribute('aria-label', 'Bannerhöhe anpassen');
    grip.setAttribute('aria-orientation', 'vertical');
    grip.title = 'Zum Verändern der Höhe nach oben oder unten ziehen';
    doc.body.appendChild(node);
    bindControls(node);
    bindPress(node, doc);
    translateNode(node);
    return node;
  }

  function resizeHeight(node, requested) {
    var height = function (name) {
      var element = node.querySelector('.training-guidance-' + name);
      return element ? tgEfbRect(element).height : 0;
    };
    var grip = node.querySelector('.training-guidance-resize');
    var minimum = height('head') + height('step') + height('question') + height('actions') + height('more') + height('resize') + 60;
    var maximum = Math.max(100, tgEfbViewport().height - tgEfbRect(node).top - 8);
    var chosen = Math.min(maximum, Math.max(minimum, requested));
    node.style.height = chosen + 'px';
    node.style.maxHeight = maximum + 'px';
    if (grip) {
      grip.setAttribute('aria-valuemin', String(Math.round(Math.min(minimum, maximum))));
      grip.setAttribute('aria-valuemax', String(Math.round(maximum)));
      grip.setAttribute('aria-valuenow', String(Math.round(chosen)));
    }
    return chosen;
  }

  // Der aktive Schritt und die Hauptknöpfe müssen immer ganz zu sehen sein, auch bei tiefer gespeicherter Position,
  // auf kleinen Flächen, mit großer Schrift und zugeklappt. Dafür weicht zuerst der Rest in den rollbaren Bereich,
  // dann wird alles enger, dann weicht die Position.
  function fit(node) {
    if (node.hidden) return;
    var viewport = tgEfbViewport(), parts = node._trainingParts, saved = node._trainingPosition;
    var height = function (name) { return tgEfbRect(parts[name]).height; };
    var collapsed = node.classList.contains('is-collapsed');
    // Whatever the pilot can press right now: the question while one is open, otherwise the button row.
    var pressable = parts.question.hidden ? 'actions' : 'question';
    var scrolled = [parts.body.scrollTop, parts[pressable].scrollTop];
    node.classList.remove('is-tight', 'is-dense', 'is-minimal');
    parts.actions.style.maxHeight = parts.question.style.maxHeight = '';
    node.style.maxHeight = '';
    if (collapsed || !node._trainingHeight) node.style.height = '';
    node.style.top = saved ? saved.top + 'px' : '';
    if (saved) {
      node.style.transform = 'none';
      node.style.left = Math.max(8, Math.min(viewport.width - tgEfbRect(node).width - 8, saved.left)) + 'px';
      node.style.right = 'auto';
      node.style.bottom = 'auto';
    }
    var available = viewport.height - 16;
    var fixed = function () { return height('head') + height('step') + height(pressable) + (collapsed ? 0 : height('resize')) + 4; };
    var tight = !collapsed && fixed() + height('more') + 90 > available;
    node.classList.toggle('is-tight', tight);
    // Moving the row detaches its buttons, so only do it when the layout really changes.
    if (tight && parts.more.parentNode !== parts.body) parts.body.insertBefore(parts.more, parts.body.firstChild);
    else if (!tight && parts.more.parentNode !== node) node.insertBefore(parts.more, parts.resize);
    var rest = collapsed ? 0 : 40;
    if (fixed() + rest > available) node.classList.add('is-dense');
    if (fixed() + rest > available) node.classList.add('is-minimal');
    // Letzter Ausweg: Die Knopfreihe selbst rollt.
    if (fixed() > available) parts[pressable].style.maxHeight = Math.max(44, available - fixed() + height(pressable)) + 'px';
    var needed = Math.min(available, fixed() + (collapsed ? 0 : (tight ? 0 : height('more')) + 60));
    var top = tgEfbRect(node).top, lowest = viewport.height - 8 - needed;
    if (top > lowest) node.style.top = Math.max(8, lowest) + 'px';
    else if (saved && top < 8) node.style.top = '8px';
    if (!collapsed) resizeHeight(node, node._trainingHeight || tgEfbRect(node).height);
    parts.body.scrollTop = scrolled[0];
    parts[pressable].scrollTop = scrolled[1];
  }

  // While a button is held down nothing moves under the finger. The newest update follows right after the click.
  function bindPress(node, doc) {
    var timer = null;
    function flush() {
      if (timer) root.clearTimeout(timer);
      timer = null;
      node._trainingPressed = false;
      var pending = node._trainingPending;
      node._trainingPending = null;
      if (pending) render(pending[0], pending[1]);
    }
    function later(delay) {
      if (timer) root.clearTimeout(timer);
      timer = root.setTimeout(flush, delay);
    }
    function press(event) {
      if (!event.target || !event.target.getAttribute || !event.target.getAttribute('data-training-action')) return;
      node._trainingPressed = true;
      later(3000);
    }
    function release() { if (node._trainingPressed) later(350); }
    // The EFB browser has no pointer events, so mouse and touch count as well.
    ['pointerdown', 'mousedown', 'touchstart'].forEach(function (name) { node.addEventListener(name, press); });
    ['pointerup', 'pointercancel', 'mouseup', 'touchend', 'touchcancel'].forEach(function (name) { doc.addEventListener(name, release, true); });
    node.addEventListener('click', function () { if (node._trainingPressed) later(0); });
  }

  var QUESTIONS = {
    end: { text: 'Training für diesen Flug beenden? Geflogene Übungen und Noten bleiben erhalten.', yes: 'Ja, beenden' },
    restart: { text: 'Aktuellen Durchgang neu ansetzen? Bestandene Übungen bleiben erhalten.', yes: 'Ja, neu starten' },
    abort: { text: 'Aktuellen Durchgang abbrechen? Bestandene Übungen bleiben erhalten.', yes: 'Ja, abbrechen' },
    choose: { text: 'Welche Übung möchtest du fliegen?' }
  };

  function bindControls(node) {
    function submit(name, value) {
      var callback = node._trainingActions[name];
      if (node._trainingBusy || typeof callback !== 'function') return;
      node._trainingBusy = name;
      refreshControls(node);
      Promise.resolve().then(function () { return callback(value); }).catch(function (error) {
        if (root.console) root.console.warn('Training action failed', error);
      }).finally(function () { node._trainingBusy = false; refreshControls(node); });
    }
    function ask(kind) {
      node._trainingQuestion = kind ? { kind: kind, at: Date.now() } : null;
      refreshControls(node);
    }
    node.addEventListener('click', function (event) {
      var target = event.target;
      var action = target && target.getAttribute && target.getAttribute('data-training-action');
      if (!action || target.disabled) return;
      if (action === 'collapse') {
        node.classList.toggle('is-collapsed');
        refreshControls(node);
      } else if (action === 'history') {
        node._trainingHistoryOpen = !node._trainingHistoryOpen;
        refreshControls(node);
      } else if (action === 'no') {
        ask(null);
      } else if (action === 'end' || action === 'restart' || action === 'abort' || action === 'choose') {
        if (!node._trainingBusy) ask(action);
      } else if (action === 'yes' || action === 'again' || action === 'pick' || action === 'extra') {
        var question = node._trainingQuestion;
        // The card opens where the button was: the second half of a double click is no answer.
        if (!question || Date.now() - question.at < 400) return;
        node._trainingQuestion = null;
        submit(action === 'yes' ? question.kind : action, target.getAttribute('data-training-exercise') || undefined);
      } else if (action === 'start' || action === 'repeat') {
        submit(action);
      }
    });

    var handle = node;
    var start = null;
    handle.addEventListener('pointerdown', function (event) {
      if (!event.target || !event.target.closest) return;
      if (event.target.closest('.training-guidance-resize')) {
        if (event.button != null && event.button !== 0) return;
        event.preventDefault();
        start = { resize:true, y:tgEfbDelta(event.clientY), height:tgEfbRect(node).height, id:event.pointerId };
        if (node.setPointerCapture && event.pointerId != null) node.setPointerCapture(event.pointerId);
        return;
      }
      if (!event.target.closest('.training-guidance-head')) return;
      if (event.target && event.target.closest && event.target.closest('button')) return;
      if (event.button != null && event.button !== 0) return;
      var rect = tgEfbRect(node);
      start = { x: tgEfbDelta(event.clientX), y: tgEfbDelta(event.clientY), left: rect.left, top: rect.top, id: event.pointerId };
      if (node.setPointerCapture && event.pointerId != null) node.setPointerCapture(event.pointerId);
    });
    handle.addEventListener('pointermove', function (event) {
      if (!start || (start.id != null && event.pointerId !== start.id)) return;
      if (start.resize) {
        node._trainingHeight = resizeHeight(node, start.height + tgEfbDelta(event.clientY) - start.y);
        return;
      }
      var left = Math.max(8, Math.min(tgEfbViewport().width - node.offsetWidth - 8, start.left + tgEfbDelta(event.clientX) - start.x));
      var top = Math.max(8, Math.min(tgEfbViewport().height - 40, start.top + tgEfbDelta(event.clientY) - start.y));
      node.style.transform = 'none';
      node._trainingPosition = { left: left, top: top };
      node.style.left = left + 'px';
      node.style.top = top + 'px';
      node.style.right = 'auto';
      node.style.bottom = 'auto';
    });
    function finish() {
      if (!start) return;
      var wasResize = start.resize;
      start = null;
      if (wasResize) {
        try { root.localStorage.setItem('ga_training_guidance_height', String(node._trainingHeight)); } catch (_) {}
        return;
      }
      try { root.localStorage.setItem('ga_training_guidance_position_v2', JSON.stringify({ left: node.style.left, top: node.style.top })); } catch (_) {}
      fit(node);
    }
    handle.addEventListener('pointerup', finish);
    handle.addEventListener('pointercancel', finish);
    node.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && node._trainingQuestion) { ask(null); return; }
      if (!event.target.closest || !event.target.closest('.training-guidance-resize')) return;
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      node._trainingHeight = resizeHeight(node, tgEfbRect(node).height + (event.key === 'ArrowUp' ? -24 : 24));
      try { root.localStorage.setItem('ga_training_guidance_height', String(node._trainingHeight)); } catch (_) {}
    });
    root.addEventListener('resize', function () {
      if (node.isConnected) fit(node);
    });
  }

  function restorePosition(node) {
    if (node._trainingPositionRestored) return;
    node._trainingPositionRestored = true;
    try {
      var savedHeight = Number(root.localStorage.getItem('ga_training_guidance_height'));
      if (isFinite(savedHeight) && savedHeight > 0) node._trainingHeight = savedHeight;
    } catch (_) {}
    try {
      var saved = JSON.parse(root.localStorage.getItem('ga_training_guidance_position_v2') || 'null');
      if (saved && typeof saved.left === 'string' && typeof saved.top === 'string') {
        var left = parseFloat(saved.left), top = parseFloat(saved.top);
        if (isFinite(left) && isFinite(top)) node._trainingPosition = { left: left, top: top };
      }
    } catch (_) {}
  }

  function renderRows(doc, rows) {
    var list = el(doc, 'ol', 'training-guidance-rows');
    rows.forEach(function (row) {
      var item = el(doc, 'li', 'training-guidance-row is-' + row.status);
      item.setAttribute('data-step-id', row.id);
      var number = el(doc, 'span', 'training-guidance-number', row.number);
      number.setAttribute('aria-hidden', 'true');
      var copy = el(doc, 'div', 'training-guidance-row-copy');
      var label = el(doc, 'span', 'training-guidance-row-label', row.label);
      if (row.status === 'complete' && ['altitude', 'heading'].indexOf(row.id) < 0) label.classList.add('is-struck');
      var detail = el(doc, 'span', 'training-guidance-row-detail', row.detail);
      var track = el(doc, 'div', 'training-guidance-progress', null);
      track.setAttribute('role', 'progressbar');
      track.setAttribute('aria-valuemin', '0');
      track.setAttribute('aria-valuemax', '100');
      track.setAttribute('aria-valuenow', String(Math.round(row.progress * 100)));
      var fill = el(doc, 'span', 'training-guidance-progress-fill', null);
      fill.style.width = Math.round(row.progress * 100) + '%';
      track.appendChild(fill);
      copy.appendChild(label);
      if (row.detail) copy.appendChild(detail);
      copy.appendChild(track);
      item.appendChild(number);
      item.appendChild(copy);
      list.appendChild(item);
    });
    return list;
  }

  function renderHistory(doc, history) {
    var list = el(doc, 'ol', 'training-guidance-history-list');
    history.forEach(function (entry) {
      var row = el(doc, 'li', 'training-guidance-history-entry');
      if (entry.at) row.appendChild(el(doc, 'time', 'training-guidance-history-time', entry.at));
      row.appendChild(el(doc, 'span', '', entry.text));
      list.appendChild(row);
    });
    return list;
  }

  // Keep every button that stays, in place. Only missing ones are created and obsolete ones removed.
  function syncButtons(container, wanted) {
    var existing = {}, child = container.firstChild;
    while (child) { existing[child._trainingKey] = child; child = child.nextSibling; }
    var keep = {};
    wanted.forEach(function (item) { keep[item.key || item.action] = true; });
    Object.keys(existing).forEach(function (key) { if (!keep[key]) container.removeChild(existing[key]); });
    var next = container.firstChild;
    wanted.forEach(function (item) {
      var key = item.key || item.action, button = existing[key];
      if (!button) {
        button = el(root.document, 'button', 'training-guidance-' + item.action, null);
        button.type = 'button';
        button._trainingKey = key;
        button.setAttribute('data-training-action', item.action);
        if (item.exercise) button.setAttribute('data-training-exercise', item.exercise);
      }
      if (button === next) next = next.nextSibling;
      else container.insertBefore(button, next);
      setText(button, item.label);
      if (button.disabled !== !!item.disabled) button.disabled = !!item.disabled;
    });
    show(container, wanted.length > 0);
  }

  function questionAllowed(view, kind) {
    if (kind === 'end') return view.showEnd;
    if (kind === 'choose') return view.repeatable.length > 0 || view.selectable.length > 0 || view.canExtra;
    return view.showAbort;
  }

  function refreshControls(node) {
    var view = node._trainingView, parts = node._trainingParts, busy = !!node._trainingBusy;
    if (!view) return;
    var collapsed = node.classList.contains('is-collapsed');
    setText(parts.collapse, collapsed ? 'Aufklappen' : 'Einklappen');
    parts.collapse.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    // A question whose exercise is over must not hit the next one.
    if (node._trainingQuestion && !questionAllowed(view, node._trainingQuestion.kind)) node._trainingQuestion = null;
    var kind = node._trainingQuestion && node._trainingQuestion.kind;
    var actions = [], more = [], choices = [];
    if (view.preparing) actions.push({ action: 'start', label: 'Übung starten', disabled: busy || !view.canStart });
    if (view.showAbort) actions.push({ action: 'abort', label: 'Übung abbrechen', disabled: busy || !view.canAbort });
    if (questionAllowed(view, 'choose')) actions.push({ action: 'choose', label: 'Andere Übung', disabled: busy });
    if (view.showRepeat) actions.push({ action: 'repeat', label: 'Anweisung wiederholen', disabled: busy || !view.canRepeat });
    if (view.showEnd) actions.push({ action: 'end', label: 'Training beenden', disabled: busy || !view.canEnd });
    if (view.showAbort) more.push({ action: 'restart', label: 'Übung neu starten', disabled: busy || !view.canAbort });
    if (view.history.length) more.push({ action: 'history', label: (node._trainingHistoryOpen ? 'Verlauf ausblenden (' : 'Verlauf anzeigen (') + view.history.length + ')' });
    syncButtons(parts.actions, actions);
    syncButtons(parts.more, more);
    parts.more.setAttribute('aria-hidden', collapsed ? 'true' : 'false');
    if (kind) {
      setText(parts['question-text'], QUESTIONS[kind].text);
      if (kind === 'choose') {
        view.selectable.forEach(function (exercise) {
          choices.push({ key: 'pick:' + exercise.id, action: 'pick', exercise: exercise.id, label: 'Als Nächstes: ' + exercise.label, disabled: busy });
        });
        view.repeatable.forEach(function (exercise) {
          choices.push({ key: 'again:' + exercise.id, action: 'again', exercise: exercise.id, label: 'Nochmal: ' + exercise.label, disabled: busy });
        });
        if (view.canExtra && !view.selectable.length) choices.push({ action: 'extra', label: 'Neue Übung', disabled: busy });
        choices.push({ action: 'no', label: 'Zurück' });
      } else {
        choices.push({ key: 'yes:' + kind, action: 'yes', label: QUESTIONS[kind].yes, disabled: busy || (kind === 'end' ? !view.canEnd : !view.canAbort) });
        choices.push({ action: 'no', label: 'Nein, weiterfliegen' });
      }
      syncButtons(parts.choices, choices);
    }
    show(parts.question, !!kind);
    node.classList.toggle('is-asking', !!kind);
    show(parts.history, !!node._trainingHistoryOpen && view.history.length > 0);
    fit(node);
  }

  function renderValues(doc, container, values) {
    while (container.childNodes.length > values.length) container.removeChild(container.lastChild);
    values.forEach(function (value, index) {
      var item = container.childNodes[index];
      if (!item) {
        item = el(doc, 'div', '', null);
        ['name', 'now', 'target'].forEach(function (name) { item.appendChild(el(doc, 'span', 'training-guidance-value-' + name, null)); });
        container.appendChild(item);
      }
      item.className = 'training-guidance-value' + (value.ok ? '' : ' is-off');
      setText(item.childNodes[0], value.name);
      setText(item.childNodes[1], value.now);
      setText(item.childNodes[2], value.target ? 'Soll ' + value.target : '');
    });
    show(container, values.length > 0);
  }

  function renderGrades(doc, grades) {
    var list = el(doc, 'ul', 'training-guidance-grade-list');
    grades.forEach(function (entry) {
      var row = el(doc, 'li', 'training-guidance-grade');
      row.appendChild(el(doc, 'span', '', entry.label));
      row.appendChild(el(doc, 'strong', '', 'Note ' + entry.grade));
      list.appendChild(row);
    });
    return list;
  }

  // Lists hold no buttons and are redrawn only when their own content changed.
  function setList(container, value, draw) {
    var signature = JSON.stringify(value);
    if (container._trainingSignature === signature) return;
    container._trainingSignature = signature;
    while (container.firstChild) container.removeChild(container.firstChild);
    container.appendChild(draw(root.document, value));
    translateNode(container);
  }

  function render(guidance, options) {
    if (!root.document) return null;
    var view = buildViewModel(guidance, options && options.allowedActions);
    var id = options && options.id || 'trainingGuidanceBanner';
    var node = getRoot(root.document, id);
    if (view.visible && node._trainingPressed) { node._trainingPending = [guidance, options]; return node; }
    node._trainingPending = null;
    node._trainingActions = { start: options && options.onStart, restart: options && options.onRestart, abort: options && options.onAbort, end: options && options.onEnd,
      again: options && options.onRepeatExercise, pick: options && options.onChooseExercise, extra: options && options.onExtra, repeat: options && options.onRepeat };
    show(node, view.visible);
    if (!view.visible) { node._trainingQuestion = null; node._trainingSignature = ''; return node; }
    var signature = JSON.stringify(view);
    if (node._trainingSignature === signature) return node;
    // The next exercise starts with a clean card: an open question belonged to the one before.
    if (node._trainingView && node._trainingQuestion && node._trainingQuestion.kind !== 'end'
      && (node._trainingView.title !== view.title || node._trainingView.attempt !== view.attempt)) node._trainingQuestion = null;
    node._trainingSignature = signature;
    node._trainingView = view;
    restorePosition(node);
    var parts = node._trainingParts, step = view.step;
    node.setAttribute('aria-label', displayText(view.title) + (view.phaseLabel ? ', ' + displayText(view.phaseLabel) : ''));
    node.classList.toggle('has-error', !!step && step.values.some(function (value) { return !value.ok; }));
    setText(parts.title, view.title);
    setText(parts.phase, [view.position, view.attempt ? 'Versuch ' + view.attempt : ''].filter(Boolean).join(' · ') || view.phaseLabel);
    show(parts.phase, !!(view.position || view.attempt || view.phaseLabel));
    // Without an active step (between exercises, way back) the short instruction takes its place.
    setText(parts.action, step ? step.action : view.introduction);
    parts.action.classList.toggle('is-text', !step);
    renderValues(root.document, parts.values, step ? step.values : []);
    setText(parts.rest, step ? step.rest : '');
    show(parts.meter, !!step && (!!step.rest || step.progress !== null));
    var percent = step && step.progress !== null ? Math.round(step.progress * 100) : 0;
    show(parts.progress, !!step && step.progress !== null);
    parts.progress.setAttribute('aria-valuenow', String(percent));
    parts['progress-fill'].style.width = percent + '%';
    setText(parts.notice, view.notice);
    show(parts.notice, !!view.notice);
    setText(parts.instruction, step ? view.introduction : '');
    show(parts.instruction, !!step && !!view.introduction);
    // Between the exercises the grades are the news, during one they wait in the details.
    var gradeHome = step ? parts.body : parts.step;
    if (parts.grades.parentNode !== gradeHome) gradeHome.insertBefore(parts.grades, step ? parts.list : null);
    setList(parts.grades, view.grades, renderGrades);
    show(parts.grades, view.grades.length > 0);
    setList(parts.list, view.rows, renderRows);
    setList(parts.history, view.history, renderHistory);
    refreshControls(node);
    return node;
  }

  root.GATrainingGuidanceUi = { buildViewModel: buildViewModel, render: render };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.GATrainingGuidanceUi;
})(typeof window !== 'undefined' ? window : globalThis);
