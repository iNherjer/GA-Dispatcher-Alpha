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
        nodes[i]._trainingSignature = ''; // the next tracker update redraws (aria-label included)
        translateNode(nodes[i]);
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

  function getRoot(doc, id) {
    var node = doc.getElementById(id);
    if (node) return node;
    node = el(doc, 'section', 'training-guidance', null);
    node.id = id;
    node.hidden = true;
    node.setAttribute('role', 'status');
    node.setAttribute('aria-live', 'polite');
    doc.body.appendChild(node);
    bindControls(node);
    return node;
  }

  function resizeHeight(node, requested) {
    var head = node.querySelector('.training-guidance-head');
    var actions = node.querySelector('.training-guidance-actions');
    var more = node.querySelector('.training-guidance-more');
    var grip = node.querySelector('.training-guidance-resize');
    var body = node.querySelector('.training-guidance-body');
    var row = node.querySelector('.training-guidance-row');
    var intro = node.querySelector('.training-guidance-instruction');
    var notice = node.querySelector('.training-guidance-notice');
    var height = function (element) { return element ? tgEfbRect(element).height : 0; };
    var minimum = height(head) + height(actions) + height(more) + height(grip) + height(row) + height(intro) + height(notice) + 38;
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

  // Kopf und Hauptknöpfe müssen immer ganz zu sehen sein, auch bei tiefer gespeicherter Position, auf kleinen
  // Flächen, mit großer Schrift und eingeklappt. Dafür weicht zuerst der Rest in den rollbaren Bereich, dann die Position.
  function fit(node) {
    if (node.hidden) return;
    var viewport = tgEfbViewport();
    var part = function (name) { return node.querySelector('.training-guidance-' + name); };
    var height = function (element) { return element ? tgEfbRect(element).height : 0; };
    var actions = part('actions'), more = part('more'), body = part('body'), saved = node._trainingPosition;
    var collapsed = node.classList.contains('is-collapsed');
    node.classList.remove('is-tight', 'is-dense');
    if (actions) actions.style.maxHeight = '';
    if (more && actions) node.insertBefore(more, actions.nextSibling);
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
    var fixed = function () { return height(part('head')) + height(actions) + (collapsed ? 0 : height(part('resize'))) + 4; };
    if (!collapsed && fixed() + height(more) + 90 > available) {
      node.classList.add('is-tight');
      if (more) body.insertBefore(more, part('rows'));
    }
    if (actions && fixed() + (collapsed ? 0 : 40) > available) node.classList.add('is-dense');
    // Letzter Ausweg: Die Knopfreihe selbst rollt.
    if (actions && fixed() > available) actions.style.maxHeight = Math.max(44, available - fixed() + height(actions)) + 'px';
    var needed = Math.min(available, fixed() + (collapsed ? 0 : (node.classList.contains('is-tight') ? 0 : height(more)) + 60));
    var top = tgEfbRect(node).top, lowest = viewport.height - 8 - needed;
    if (top > lowest) node.style.top = Math.max(8, lowest) + 'px';
    else if (saved && top < 8) node.style.top = '8px';
    if (!collapsed) resizeHeight(node, node._trainingHeight || tgEfbRect(node).height);
  }

  function bindControls(node) {
    node.addEventListener('click', function (event) {
      var action = event.target && event.target.getAttribute && event.target.getAttribute('data-training-action');
      if (action === 'collapse') {
        var collapsed = node.classList.toggle('is-collapsed');
        var button = node.querySelector('[data-training-action="collapse"]');
        if (button) {
          button.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
          button.textContent = collapsed ? 'Aufklappen' : 'Einklappen';
          translateNode(button);
        }
        fit(node);
      } else if (action === 'again') {
        if (node._trainingBusy || event.target.disabled || typeof node._trainingActions.again !== 'function') return;
        var exerciseId = event.target.getAttribute('data-training-exercise');
        node._trainingBusy = true;
        Promise.resolve().then(function () { return node._trainingActions.again(exerciseId); }).catch(function (error) {
          if (root.console) root.console.warn('Training action failed', error);
        }).finally(function () { node._trainingBusy = false; });
      } else if (action === 'start' || action === 'restart' || action === 'abort' || action === 'end') {
        if (node._trainingBusy || event.target.disabled) return;
        if (action !== 'start' && !root.confirm(displayText(action === 'end'
          ? 'Training für diesen Flug beenden? Geflogene Übungen und Noten bleiben erhalten.'
          : action === 'restart'
          ? 'Aktuellen Durchgang neu ansetzen? Bestandene Übungen bleiben erhalten.'
          : 'Aktuellen Durchgang abbrechen? Bestandene Übungen bleiben erhalten.'))) return;
        var callback = node._trainingActions[action];
        if (typeof callback !== 'function') return;
        node._trainingBusy = true;
        Promise.resolve().then(callback).catch(function (error) {
          if (root.console) root.console.warn('Training action failed', error);
        }).finally(function () { node._trainingBusy = false; });
      } else if (action === 'repeat') {
        if (typeof node._trainingRepeat === 'function') {
          var button = event.target;
          var result = node._trainingRepeat();
          if (result && typeof result.then === 'function') {
            button.disabled = true;
            result.then(function () { button.disabled = false; }, function () { button.disabled = false; });
          }
        }
      } else if (action === 'history') {
        var history = node.querySelector('.training-guidance-history');
        var historyButton = node.querySelector('[data-training-action="history"]');
        if (history) history.hidden = !history.hidden;
        if (historyButton) {
          var isOpen = history && !history.hidden;
          historyButton.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
          historyButton.textContent = (isOpen ? 'Verlauf ausblenden (' : 'Verlauf anzeigen (') + node._trainingHistoryCount + ')';
          translateNode(historyButton);
        }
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

  function render(guidance, options) {
    if (!root.document) return null;
    var view = buildViewModel(guidance, options && options.allowedActions);
    var id = options && options.id || 'trainingGuidanceBanner';
    var node = getRoot(root.document, id);
    node._trainingRepeat = options && options.onRepeat;
    node._trainingActions = { start: options && options.onStart, restart: options && options.onRestart, abort: options && options.onAbort, end: options && options.onEnd, again: options && options.onRepeatExercise };
    node.hidden = !view.visible;
    if (!view.visible) return node;
    var signature = JSON.stringify(view);
    if (node._trainingSignature === signature) return node;
    node._trainingSignature = signature;
    var previousHistory = node.querySelector('.training-guidance-history');
    var historyWasOpen = !!previousHistory && !previousHistory.hidden;
    var previousBody = node.querySelector('.training-guidance-body');
    var previousScrollTop = previousBody ? previousBody.scrollTop : 0;
    node._trainingHistoryCount = view.history.length;
    restorePosition(node);
    node.classList.toggle('has-error', view.rows.some(function (row) { return row.status === 'error'; }));
    node.setAttribute('aria-label', displayText(view.title) + (view.phaseLabel ? ', ' + displayText(view.phaseLabel) : ''));
    while (node.firstChild) node.removeChild(node.firstChild);

    var header = el(root.document, 'header', 'training-guidance-head', null);
    var titleBlock = el(root.document, 'div', 'training-guidance-title-block', null);
    titleBlock.appendChild(el(root.document, 'strong', 'training-guidance-title', view.title));
    if (view.phaseLabel) titleBlock.appendChild(el(root.document, 'span', 'training-guidance-phase', view.phaseLabel));
    header.appendChild(titleBlock);
    if (view.attempt) header.appendChild(el(root.document, 'span', 'training-guidance-attempt', 'Versuch ' + view.attempt));
    var collapse = el(root.document, 'button', 'training-guidance-collapse', node.classList.contains('is-collapsed') ? 'Aufklappen' : 'Einklappen');
    collapse.type = 'button';
    collapse.setAttribute('data-training-action', 'collapse');
    collapse.setAttribute('aria-expanded', node.classList.contains('is-collapsed') ? 'false' : 'true');
    header.appendChild(collapse);
    node.appendChild(header);

    var body = el(root.document, 'div', 'training-guidance-body', null);
    if (view.notice) body.appendChild(el(root.document, 'p', 'training-guidance-notice', view.notice));
    if (view.introduction) {
      var instruction = el(root.document, 'p', 'training-guidance-instruction', view.introduction);
      body.appendChild(instruction);
    }
    body.appendChild(renderRows(root.document, view.rows));
    var actions = el(root.document, 'div', 'training-guidance-actions', null);
    var more = el(root.document, 'div', 'training-guidance-more', null);
    function actionButton(action, label, disabled) {
      var button = el(root.document, 'button', 'training-guidance-' + action, label);
      button.type = 'button'; button.disabled = disabled || node._trainingBusy === true;
      button.setAttribute('data-training-action', action); actions.appendChild(button);
    }
    if (view.preparing) actionButton('start', 'Übung starten', !view.canStart);
    if (view.showAbort) {
      actionButton('restart', 'Übung neu starten', !view.canAbort);
      actionButton('abort', 'Übung abbrechen', !view.canAbort);
    }
    view.repeatable.forEach(function (exercise) {
      var again = el(root.document, 'button', 'training-guidance-again', 'Nochmal: ' + exercise.label);
      again.type = 'button'; again.setAttribute('data-training-action', 'again'); again.setAttribute('data-training-exercise', exercise.id);
      more.appendChild(again);
    });
    if (view.showRepeat) actionButton('repeat', 'Anweisung wiederholen', !view.canRepeat);
    if (view.showEnd) actionButton('end', 'Training beenden', !view.canEnd);
    if (view.history.length) {
      var historyButton = el(root.document, 'button', 'training-guidance-history-toggle', (historyWasOpen ? 'Verlauf ausblenden (' : 'Verlauf anzeigen (') + view.history.length + ')');
      historyButton.type = 'button'; historyButton.setAttribute('data-training-action', 'history'); historyButton.setAttribute('aria-expanded', historyWasOpen ? 'true' : 'false');
      more.appendChild(historyButton);
    }
    // Controls stay outside the scrolling detail area.
    if (view.history.length) {
      var history = el(root.document, 'div', 'training-guidance-history', null);
      history.hidden = !historyWasOpen;
      history.appendChild(renderHistory(root.document, view.history));
      body.appendChild(history);
    }
    node.appendChild(body);
    if (actions.childNodes.length) node.appendChild(actions);
    if (more.childNodes.length) node.appendChild(more);
    var grip = el(root.document, 'div', 'training-guidance-resize', null);
    grip.tabIndex = 0; grip.setAttribute('role', 'slider');
    grip.setAttribute('aria-label', 'Bannerhöhe anpassen');
    grip.setAttribute('aria-orientation', 'vertical');
    grip.title = 'Zum Verändern der Höhe nach oben oder unten ziehen';
    node.appendChild(grip);
    translateNode(node);
    fit(node);
    body.scrollTop = previousScrollTop;
    return node;
  }

  root.GATrainingGuidanceUi = { buildViewModel: buildViewModel, render: render };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.GATrainingGuidanceUi;
})(typeof window !== 'undefined' ? window : globalThis);
