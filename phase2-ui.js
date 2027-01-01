// Phase 2: due list, mental test (response then complete-definition QCM) and official map entry. Load after the app scripts.
(function () {
  'use strict';
  var RESPONSES = [['forgotten', 'نسيته'], ['difficult', 'بصعوبة'], ['half', 'تذكرت نصفه تقريباً'], ['perfect', 'تذكرته تماماً']];
  var page = document.createElement('div');
  page.id = 'pg-mental'; page.className = 'page';
  document.getElementById('pg-review-hub').after(page);
  var open = document.createElement('button');
  open.className = 'btn btn-ghost'; open.id = 'p2-open'; open.textContent = '🧠 الاختبار الذهني والخرائط المستحقة';
  document.getElementById('rh-start-btn').after(open);
  open.onclick = list;

  function el(tag, text, onclick) {
    var e = document.createElement(tag); e.textContent = text || '';
    if (tag === 'button') { e.className = 'btn btn-ghost'; e.style.margin = '6px 0'; e.onclick = onclick; }
    return e;
  }
  function view(title) {
    page.textContent = '';
    page.appendChild(el('button', '← المراجعة', function () { openReviewHub(); }));
    page.appendChild(el('h3', title));
    showPage('mental');
  }
  var busy = false;                              // one request at a time: no double submission
  async function call(name, args) {
    if (busy || !requireOnline()) return null;
    busy = true; page.style.opacity = '0.6';
    var r;
    try { r = await db.rpc(name, args); } catch (e) { r = { error: e }; }
    busy = false; page.style.opacity = '';
    if (!r.error) return r.data === null || r.data === undefined ? true : r.data;
    var m = r.error.message || '';
    if (/assessment_reset|assessment_abandoned|request id/.test(m)) {
      Object.keys(localStorage).forEach(function (k) { if (k.indexOf('p2-j0-') === 0) localStorage.removeItem(k); });
      showErrorToast(ASSESSMENT_RESET_MSG); list();
    }
    else if (/not_due/.test(m)) { list(); }
    else if (/writing_in_progress/.test(m)) showErrorToast('لديك اختبار كتابي لهذا المفهوم لم يكتمل. أكمله أولاً.');
    else showErrorToast(navigator.onLine ? 'حدث خطأ، أعد المحاولة.' : OFFLINE_LOST_MSG);      // the screen stays as it is, so the same tap retries
    return null;
  }
  var session = null;                          // words still waiting for their J0 assessment in a plan session
  var planId = null;
  async function done() {
    if (!session) return list();
    if (session.length) return j0(session.shift());
    session = null;
    if (window.MapLearning && mapScreens()) await MapLearning.final(planId);   // official plan map comes after the words
    showPage('review-hub'); openReviewHub();   // the hub completes the plan when nothing is pending
  }
  window.p2PlanFinal = async function (words, id) {
    planId = id;
    var d = await call('get_due_assessments');
    if (!d) { openReviewHub(); return; }        // the words stay pending and can be taken from the due list
    session = words.map(function (w) {
      var due = d.words.find(function (x) { return x.word_id === w.id; });
      return { word_id: w.id, term: w.term, plan_id: planId, mental: !!(due && due.mental), checkpoint: 'J0' };
    });
    done();
  };
  async function list() {
    session = null;
    var d = await call('get_due_assessments'); if (!d) return;
    view('المستحق اليوم');
    d.words.forEach(function (w) {
      var box = el('div'); box.className = 'dash';
      box.appendChild(el('div', w.term + ' — ' + (w.checkpoint === 'R' ? 'مراجعة' : w.checkpoint)));
      if (w.checkpoint === 'J0') box.appendChild(el('button', 'التقييم الأول', function () { j0(w); }));
      else if (w.mental) box.appendChild(el('button', 'اختبار ذهني', function () { start(w.word_id); }));
      page.appendChild(box);
    });
    if (d.words.some(function (w) { return w.checkpoint !== 'J0'; })) page.appendChild(el('button', '✍️ اختبار كتابي للمستحقات', function () { startReviewSession(); }));
    if (d.maps.length) page.appendChild(el('button', '🗺️ الخرائط المستحقة', async function () { if (mapScreens()) { await MapLearning.reviews(); list(); } }));
    if (!d.words.length && !d.maps.length) page.appendChild(el('p', 'لا يوجد شيء مستحق الآن.'));
  }
  // J0: optional practice (stays on this device, nothing is sent), then ONE final assessment chosen by the student.
  function key(w) { return 'p2-j0-' + currentUser.id + '-' + w.word_id; }
  function load(w) { try { return JSON.parse(localStorage.getItem(key(w))); } catch (e) { return null; } }
  function field(value) { var t = el('textarea'); t.className = 'rw-input'; t.rows = 4; t.style.width = '100%'; t.value = value || ''; return t; }
  function j0(w) {
    if (load(w)) return writing(w);
    view(w.term);
    page.appendChild(el('p', 'التقييم النهائي (يُحتسب):'));
    page.appendChild(el('button', '✍️ كتابي', function () { writing(w); }));
    if (w.mental) page.appendChild(el('button', '🧠 ذهني', function () { start(w.word_id); }));
  }
  async function writing(w) {
    var s = load(w);
    if (!s) {                                  // choosing writing is recorded on the server before the answer
      var id = await call('create_rewrite_test', { p_subject: 'plan', p_group_number: null, p_word_ids: [w.word_id] });
      if (!id) return;
      s = { test: id, rid: newSubmissionId(), text: '' };
      localStorage.setItem(key(w), JSON.stringify(s));
    }
    view(w.term);
    var box = field(s.text);
    box.oninput = function () { s.text = box.value; localStorage.setItem(key(w), JSON.stringify(s)); };
    page.appendChild(box);
    page.appendChild(el('button', 'إرسال الإجابة النهائية', async function () {
      s.text = box.value; localStorage.setItem(key(w), JSON.stringify(s));
      var saved = await call('persist_answer_and_progress', { p_test_id: s.test, p_word_id: w.word_id, p_raw_answer: s.text,
        p_normalized_answer: null, p_match_type: null, p_similarity: null, p_score: null, p_request_id: s.rid });
      if (!saved) return;
      var finished = await call('finalize_rewrite_test', { p_test_id: s.test });
      if (!finished) return;
      // if this fails the draft is kept: sending again replays the answer and retries the marking
      if (w.plan_id && !(await call('mark_plan_concepts_learned', { p_plan_id: w.plan_id, p_test_id: s.test, p_word_ids: [w.word_id] }))) return;
      localStorage.removeItem(key(w));
      view('تم تسجيل التقييم'); page.appendChild(el('button', 'متابعة', done));
    }));
    if (w.mental) page.appendChild(el('button', 'إلغاء الكتابي واختيار طريقة أخرى', async function () {
      if (await call('abandon_writing_selection', { p_word_id: w.word_id }) === null) return;
      localStorage.removeItem(key(w)); j0(w);
    }));
  }
  async function start(wordId) {
    var a = await call('start_mental_assessment', { p_word_id: wordId }); if (!a) return;
    view(a.term);
    if (a.options) return qcm(a.id, a.options);
    a.word_id = wordId; flash(a);
  }
  var RANGE = { forgotten: '0–39%', difficult: '40–59%', half: '60–79%', perfect: '80–100%' };
  function flash(a) {   // front: the term. Turns only on the button; back: self-grade (no definition, the QCM follows)
    view('استحضر التعريف');
    var wrap = el('div'), inner = el('div'), front = el('div'), back = el('div');
    wrap.className = 'card-wrap'; inner.className = 'card-inner'; inner.style.minHeight = '540px';
    front.className = 'card-face card-front'; back.className = 'card-face card-back';
    var term = el('div', a.term); term.className = 'card-term'; front.appendChild(term);
    RESPONSES.forEach(function (r) {
      var btn = el('button', r[1] + '  \u2066(' + RANGE[r[0]] + ')\u2069', async function () {
        var res = await call('submit_mental_response', { p_id: a.id, p_response: r[0] }); if (!res) return;
        view(a.term); qcm(a.id, res.options);
      });
      btn.style.width = '100%'; back.appendChild(btn);
    });
    back.appendChild(el('p', 'إذا أخطأت في السؤال التالي تنخفض النتيجة.'));
    var def = el('div'); def.className = 'card-def'; def.style.cssText = 'max-height:190px;overflow-y:auto;width:100%;';
    back.insertBefore(def, back.firstChild);
    back.style.visibility = 'hidden';
    inner.appendChild(front); inner.appendChild(back); wrap.appendChild(inner); page.appendChild(wrap);
    var go = el('button', 'استحضرت', async function () {
      if (!requireOnline()) return;
      var r = await db.from('words').select('definition').eq('id', a.word_id).maybeSingle();
      if (!r || !r.data) { showErrorToast('تعذر تحميل التعريف، أعد المحاولة.'); return; }   // no grading without it
      def.textContent = r.data.definition;
      back.style.visibility = ''; inner.classList.add('flipped'); go.remove();
    });
    page.appendChild(go);
  }
  function qcm(id, options) {
    page.appendChild(el('p', 'اختر التعريف الكامل الصحيح:'));
    options.forEach(function (text, i) {
      page.appendChild(el('button', text, async function () {
        var r = await call('submit_mental_qcm', { p_id: id, p_choice: i }); if (!r) return;
        view(r.qcm_correct ? '✅ إجابة صحيحة' : '❌ إجابة خاطئة');
        if (!r.qcm_correct) page.appendChild(el('p', options[r.correct_index]));
        if (r.next_review_at) page.appendChild(el('p', 'الموعد القادم: ' + r.next_review_at));
        if (r.exam_warning) page.appendChild(el('p', '⚠️ الموعد القادم بعد تاريخ الامتحان.'));
        page.appendChild(el('button', 'متابعة', done));
      }));
    });
  }
})();
