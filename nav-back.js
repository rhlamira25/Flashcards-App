// Android / browser Back support, v2. Load AFTER the app's own scripts. Uses history entries only; URLs never change.
(function () {
  'use strict';
  var HOME = 'menu';
  var GATES = ['loading', 'auth', 'forgot-password', 'reset-password', 'free-welcome', 'confirm-email']; // outside the app stack
  var REOPEN = { menu: function () { return goMenu(); }, dashboard: function () { return openDashboard(); }, 'review-hub': function () { return openReviewHub(); } };
  var CONFIRM = ['flashcard', 'qcm', 'rewrite', 'component-quiz', 'plan-learn', 'plan-setup', 'map-boundary'];
  var OVERLAYS = ['kb-explainer-overlay', 'category-order-overlay', 'outside-activity-overlay', 'upgrade-modal-overlay',
                  'final-report-overlay', 'plan-change-overlay', 'completion-popup-overlay', 'revision-fc-picker-overlay'];
  var MAP_MSG = 'الخروج وفقدان ما رسمته؟';
  var MSG = 'هل تريد الخروج من هذه الصفحة؟ قد تفقد ما لم يُحفظ.';

  var render = window.showPage;
  var stack = [null];          // stack[i] = screen id of history entry i
  var busy = false, queue = [], after = null, restoring = false;

  function top() { return stack[stack.length - 1]; }
  function mark(replace) { history[replace ? 'replaceState' : 'pushState']({ hp: stack.length - 1 }, ''); }
  var guard = null;
  function travel(delta, then) {
    busy = true; after = then || null;
    guard = setTimeout(function () { if (busy) settle(); }, 1000);
    history.go(delta);
  }
  function settle() { clearTimeout(guard); busy = false; var f = after; after = null; if (f) f(); flush(); }
  function run(op) { if (busy) queue.push(op); else op(); }
  function flush() { while (!busy && queue.length) queue.shift()(); }

  function record(id) {
    if (id === top()) return;                                   // no duplicate entries
    var depth = stack.length - 1;
    if (GATES.indexOf(id) >= 0 || id === HOME) {                // collapse to the base entry
      var set = function () { stack = [id]; mark(true); };
      if (depth) travel(-depth, set); else set();
      return;
    }
    var at = stack.indexOf(id);
    if (at >= 0) { travel(at - depth, function () { stack.length = at + 1; }); return; }  // in-app "back" button
    if (depth === 0 && GATES.indexOf(top()) >= 0) { stack = [id]; mark(true); return; }
    if (depth > 0 && !REOPEN[top()]) { stack[depth] = id; mark(true); return; }           // test -> results etc.
    stack.push(id); mark(false);
  }

  window.showPage = function (id) {
    render(id);
    if (!restoring) run(function () { record(id); });
  };

  function openOverlays() { return OVERLAYS.map(function (i) { return document.getElementById(i); }).filter(function (e) { return e && e.classList.contains('active'); }); }

  var CLOSERS = { 'upgrade-modal-overlay': 'closeUpgradeModal', 'revision-fc-picker-overlay': 'closeRevisionFlashcardPicker',
    'final-report-overlay': 'closeFinalReport', 'plan-change-overlay': 'closePlanChangePopup',
    'completion-popup-overlay': 'closeCompletionPopup', 'outside-activity-overlay': 'closePendingPracticePopup' };
  function closeOverlays() {
    openOverlays().forEach(function (el) {
      var f = window[CLOSERS[el.id]];
      if (typeof f === 'function') f(); else el.classList.remove('active');
      // the app declares this with `let`; the guard avoids creating a global if it is ever renamed
      if (el.id === 'kb-explainer-overlay' && typeof pendingRewriteEntry !== 'undefined') pendingRewriteEntry = null;
    });
  }

  function activePage() { var p = document.querySelector('.page.active'); return p ? p.id.replace('pg-', '') : null; }

  new MutationObserver(function () {
    run(function () {
      var page = activePage();                                   // also catches screens shown without showPage()
      if (page && page !== top() && top() !== 'overlay' && !restoring) record(page);
      if (GATES.indexOf(page) >= 0) { closeOverlays(); return; }
      var open = openOverlays().length > 0;
      if (open && top() !== 'overlay') { stack.push('overlay'); mark(false); }
      else if (!open && top() === 'overlay') travel(-1, function () { stack.pop(); });
    });
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.page.active [onclick]');
    if (!b || CONFIRM.indexOf(activePage()) < 0) return;
    if (!/^(goMenu\(\)|openReviewHub\(\)|exitFlashcards\(\)|editingPlanId=null)/.test(b.getAttribute('onclick'))) return;
    if (!window.confirm(MSG)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  window.addEventListener('beforeunload', function (e) {          // these have no saved draft
    var p = activePage();
    if (p === 'plan-setup' || (p === 'map-boundary' && hasDrawing())) { e.preventDefault(); e.returnValue = ''; }
  });

  function hasDrawing() {          // same rule as the map screen's own back button; false once the result is shown
    var d = window.MapBoundary && window.MapBoundary.D;
    return !!(document.getElementById('mb-p1') && d && d.segs && d.segs.length);
  }

  function leave(from) {
    if (from === 'plan-setup') editingPlanId = null;            // same as the Cancel button
    if (from === 'flashcard' && inRevisionFlashcards) { exitFlashcards(); return true; }
    return false;
  }

  window.addEventListener('popstate', function (e) {
    var target = (e.state && e.state.hp) || 0;
    if (busy) {                                                  // a move we started
      settle(); return;
    }
    var depth = stack.length - 1;
    if (target === depth) return;
    if (target > depth) { travel(depth - target); return; }      // Forward is not restored
    var from = top();
    if (from === 'overlay') {
      stack.pop();
      closeOverlays();
      return;
    }
    var ask = CONFIRM.indexOf(from) >= 0, msg = MSG;
    if (from === 'map-boundary') { ask = hasDrawing(); msg = MAP_MSG; }
    if (ask && !window.confirm(msg)) { travel(depth - target); return; }
    stack.length = target + 1;
    if (leave(from)) return;
    var back = top();
    restoring = true;
    try { if (REOPEN[back]) { render(back); REOPEN[back](); } else render(back); }
    finally { restoring = false; }
  });

  // After a reload the browser may still be on a deeper entry: return to the base one.
  var old = (history.state && history.state.hp) || 0;
  var current = document.querySelector('.page.active');
  stack = [current ? current.id.replace('pg-', '') : null];
  if (old > 0) travel(-old, function () { mark(true); }); else mark(true);
})();
