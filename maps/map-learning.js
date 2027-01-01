/* Map screens inside the study plan: completed map (J0), A1, A2, checkpoint/Revision review.
   Grading and completed-map data come from the server; this file holds no answers. */
(function (root) {
  'use strict';
  const ML = {};
  let cfg, known;
  const json = async (p) => { const r = await fetch(cfg.base + p); if (!r.ok) throw new Error('load ' + p); return r.json(); };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = (s) => String(s || '').replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
  const digits = (s) => String(s || '').replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 1776).replace(/\s/g, '');
  const COLORS = ['#4f8dc4', '#eca442'];   // same two colours as the first map
  const PICK = '#2e9e6b';
  const uuid = () => {
    if (root.crypto.randomUUID) return root.crypto.randomUUID();
    const b = root.crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  };
  const el = (tag, attrs = {}, text) => { const n = document.createElement(tag); Object.assign(n, attrs); if (text != null) n.textContent = text; return n; };
  const button = (label, onclick, cls = 'mb-btn') => el('button', { type: 'button', className: cls, onclick }, label);

  ML.init = (c) => { cfg = Object.assign({ base: 'maps/', fn: 'grade-map-exercise' }, c); };

  // Same look as the first map exercise (its stylesheet, unchanged), plus the text inputs.
  const CSS = `
  .mb{max-width:1000px;margin:0 auto;padding:10px;color:var(--text,#1d2433);font-family:Cairo,system-ui,sans-serif}
  .mb *{box-sizing:border-box}.mb h2{font-size:1.05rem;margin:4px 0 8px}
  .mb-top{display:flex;align-items:center;gap:8px;margin-bottom:6px}
  .mb-steps{display:flex;gap:6px;margin-bottom:8px}.mb-steps span{flex:1;text-align:center;font-size:.78rem;padding:5px 2px;border:1px solid var(--border,#d7dce4);border-radius:8px;opacity:.65}
  .mb-steps .on{background:var(--accent,#2b6cb0);color:#fff;opacity:1;border-color:var(--accent,#2b6cb0)}
  .mb-map{background:#dfeaf2;border:1px solid var(--border,#d7dce4);border-radius:10px;overflow:hidden;aspect-ratio:2520/1300;width:100%}
  .mb-map svg{width:100%;height:100%;display:block;user-select:none;-webkit-user-select:none}
  .mb-msg{min-height:1.6em;margin:6px 0;opacity:.85;font-size:.9rem}.mb-msg.err{color:#c0392b;opacity:1}
  .mb-bar{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
  .mb-btn{font:inherit;color:inherit;background:var(--card-bg,#fff);border:1px solid var(--border,#d7dce4);border-radius:8px;padding:8px 12px;min-height:44px;cursor:pointer}
  .mb-btn.on,.mb-btn.pri{background:var(--accent,#2b6cb0);color:#fff;border-color:var(--accent,#2b6cb0)}.mb-btn:disabled{opacity:.45;cursor:default}
  .mb-sw{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0}.mb-sw button{width:48px;height:48px;border-radius:50%;border:3px solid var(--border,#d7dce4);cursor:pointer;padding:0}.mb-sw button.sel{border-color:var(--text,#222)}
  .mb-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:8px 0}.mb-row label{min-width:120px}.mb-row select{font:inherit;padding:8px;min-height:44px;border-radius:8px;border:1px solid var(--border,#d7dce4);background:var(--card-bg,#fff);color:inherit}
  .mb-score{font-size:1.6rem;font-weight:700;margin:6px 0}.mb-tbl{width:100%;border-collapse:collapse;margin:6px 0}.mb-tbl td{padding:6px 4px;border-bottom:1px solid var(--border,#d7dce4)}
  .mb-leg{display:flex;gap:14px;flex-wrap:wrap;margin:8px 0;font-size:.9rem}.mb-leg i{display:inline-block;width:18px;height:18px;border-radius:4px;vertical-align:middle;margin-left:6px}
  .mb-hide{display:none}
  .mb-row input{font:inherit;flex:1;min-width:160px;padding:8px;min-height:44px;border-radius:8px;border:1px solid var(--border,#d7dce4);background:var(--card-bg,#fff);color:inherit}
  .mb-num{display:inline-flex;align-items:center;justify-content:center;min-width:26px;height:26px;border-radius:50%;background:#1e1e1e;color:#fff;font-size:.8rem;font-weight:700}
  .mb-list{padding:0;margin:6px 0;list-style:none}.mb-list li{display:flex;gap:8px;align-items:center;padding:5px 0;border-bottom:1px solid var(--border,#d7dce4)}
  .mb-sw button{color:#fff;font-weight:700}.mb-map{touch-action:none}`;

  async function server(body) {
    const { data } = await cfg.db.auth.getSession();
    const res = await fetch(`${cfg.supabaseUrl}/functions/v1/${cfg.fn}`, { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + data.session.access_token }, body: JSON.stringify(body) });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error || 'server_error');
    return out;
  }

  const key = (kind, id) => `map-${kind}:${cfg.userId()}:${id}`;
  const memory = new Set();
  const has = (k) => { try { return !!localStorage.getItem(k) || memory.has(k); } catch (e) { return memory.has(k); } };
  const mark = (k) => { memory.add(k); try { localStorage.setItem(k, '1'); } catch (e) {} };

  function screen(title, step) {
    if (!document.getElementById('ml-css')) document.head.appendChild(el('style', { id: 'ml-css' }, CSS));
    const host = document.getElementById('mb-root'); host.textContent = '';
    cfg.show();
    const wrap = host.appendChild(el('div', { className: 'mb' }));
    const top = wrap.appendChild(el('div', { className: 'mb-top' }));
    top.append(button('→ رجوع', cfg.onBack), el('h2', {}, title));
    if (step) {
      const bar = wrap.appendChild(el('div', { className: 'mb-steps' }));
      ['١ · الخريطة الموقعة', '٢ · تدريب (اختياري)', '٣ · التقييم'].forEach((t, i) => bar.appendChild(el('span', { className: i + 1 === step ? 'on' : '' }, t)));
    }
    return wrap;
  }
  const actions = (host, ...buttons) => { const d = host.appendChild(el('div', { className: 'mb-bar' })); d.append(...buttons); return d; };

  // ---------- map with drag, pinch and buttons, like the first exercise ----------
  async function mapView(host, ex) {
    const res = await fetch(cfg.base + ex.base);
    if (!res.ok) throw new Error('base map missing');
    const box = host.appendChild(el('div', { className: 'mb-map' })); box.dir = 'ltr';
    box.innerHTML = await res.text();
    const svg = box.querySelector('svg');
    svg.removeAttribute('width'); svg.removeAttribute('height');
    const home = svg.getAttribute('viewBox').split(/[\s,]+/).map(Number);
    box.style.aspectRatio = `${home[2]}/${home[3]}`;
    let v = home.slice(), dragged = false, dist = 0;
    const markers = [];
    const unitsPerPx = () => v[2] / (svg.getBoundingClientRect().width || 360);
    const scaleMarkers = () => { const k = unitsPerPx(); markers.forEach(m => m.g.setAttribute('transform', `translate(${m.x} ${m.y}) scale(${k})`)); };
    const apply = () => {
      v[2] = Math.min(home[2], Math.max(home[2] / 10, v[2])); v[3] = v[2] * home[3] / home[2];
      v[0] = Math.min(home[0] + home[2] - v[2], Math.max(home[0], v[0])); v[1] = Math.min(home[1] + home[3] - v[3], Math.max(home[1], v[1]));
      svg.setAttribute('viewBox', v.join(' ')); scaleMarkers();
    };
    const zoom = (factor, cx = v[0] + v[2] / 2, cy = v[1] + v[3] / 2) => {
      const w = Math.min(home[2], Math.max(home[2] / 10, v[2] / factor)), r = w / v[2];
      v = [cx - (cx - v[0]) * r, cy - (cy - v[1]) * r, w, v[3] * r]; apply();
    };
    const pts = new Map();
    svg.addEventListener('pointerdown', e => { if (!pts.size) { dragged = false; dist = 0; } pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size > 1) dragged = true; });
    svg.addEventListener('pointermove', e => {
      const last = pts.get(e.pointerId); if (!last) return;
      const before = [...pts.values()];
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      const k = unitsPerPx();
      if (pts.size === 1) {
        dist += Math.hypot(e.clientX - last[0], e.clientY - last[1]);
        if (dist > 8) dragged = true;
        if (dragged) { v[0] -= (e.clientX - last[0]) * k; v[1] -= (e.clientY - last[1]) * k; apply(); }
      } else {
        const now = [...pts.values()], d = a => Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]), r = svg.getBoundingClientRect();
        if (d(before)) zoom(d(now) / d(before), v[0] + ((now[0][0] + now[1][0]) / 2 - r.left) * k, v[1] + ((now[0][1] + now[1][1]) / 2 - r.top) * k);
      }
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => svg.addEventListener(t, e => pts.delete(e.pointerId)));
    actions(host, button('＋', () => zoom(1.6)), button('－', () => zoom(1 / 1.6)), button('⟲ كامل الخريطة', () => { v = home.slice(); apply(); }));
    return {
      svg,
      onTap: fn => svg.addEventListener('click', e => { if (!dragged) fn(e); }),
      // numbered pin that keeps the same size on screen at every zoom level
      pin(x, y, n) {
        const g = svg.appendChild(document.createElementNS(svg.namespaceURI, 'g'));
        g.style.pointerEvents = 'none';
        g.innerHTML = `<circle r="10" fill="#1e1e1e" stroke="#fff" stroke-width="2"/><text text-anchor="middle" y="4" font-size="11" font-weight="700" fill="#fff">${esc(n)}</text>`;
        const m = { g, x, y }; markers.push(m); scaleMarkers();
        return { number: t => { g.querySelector('text').textContent = t; }, remove: () => { g.remove(); markers.splice(markers.indexOf(m), 1); } };
      },
    };
  }
  const paths = (svg, unit) => svg.querySelectorAll(`path[data-unit="${unit}"]`);
  const paint = (svg, unit, classes, keys) => {
    let fill = '';
    if (classes && classes.length) {
      const c = classes.map(k => COLORS[keys.indexOf(k)]);
      fill = c[0];
      if (c.length > 1) {
        if (!svg.querySelector('#ml-both')) svg.insertAdjacentHTML('afterbegin', `<defs><pattern id="ml-both" patternUnits="userSpaceOnUse" width="12" height="12" patternTransform="rotate(45)"><rect width="6" height="12" fill="${COLORS[0]}"/><rect x="6" width="6" height="12" fill="${COLORS[1]}"/></pattern></defs>`);
        fill = 'url(#ml-both)';
      }
    }
    paths(svg, unit).forEach(p => { p.style.fill = fill; });
  };
  // Pin position is illustrative: only the country is part of the correction.
  const centre = (svg, unit) => {
    let best = null;
    paths(svg, unit).forEach(p => p.getAttribute('d').split(/(?=M)/).forEach(d => {
      const t = svg.appendChild(document.createElementNS(svg.namespaceURI, 'path')); t.setAttribute('d', d);
      const b = t.getBBox(); t.remove();
      if (!best || b.width * b.height > best.width * best.height) best = b;
    }));
    return best && [best.x + best.width / 2, best.y + best.height / 2];
  };
  const listItem = (list, n, text) => { const li = list.appendChild(el('li')); li.append(el('span', { className: 'mb-num' }, n), el('span', {}, text)); };
  const legend = (host, classes) => {
    const d = host.appendChild(el('div', { className: 'mb-leg' }));
    classes.forEach((c, i) => { const s = d.appendChild(el('span')); s.appendChild(el('i')).style.background = COLORS[i]; s.append(c.label_ar); });
  };

  // Corrected map: coloured countries with numbered pins, names listed underneath.
  async function drawCorrection(host, ex, study) {
    const map = await mapView(host, ex), svg = map.svg;
    for (const p of study.parts) {
      if (p.kind === 'pins') {
        const used = {}, list = el('ul', { className: 'mb-list' });
        p.pins.forEach((pin, i) => {
          const u = pin.units[0], c = centre(svg, u), k = used[u] = (used[u] || 0) + 1;
          if (c) map.pin(c[0] + (k - 1) * 40, c[1], i + 1);
          listItem(list, i + 1, pin.labels.join('، '));
        });
        host.appendChild(list);
        continue;
      }
      const keys = (p.classes || []).map(c => c.key), number = new Map();
      p.units.forEach((u, i) => {
        number.set(u.unit, i + 1);
        if (p.classes) paint(svg, u.unit, u.classes, keys); else paths(svg, u.unit).forEach(x => { x.style.fill = PICK; });
        const c = centre(svg, u.unit); if (c) map.pin(c[0], c[1], i + 1);
      });
      if (p.classes) legend(host, p.classes);
      for (const group of p.classes || [null]) {
        if (group) host.appendChild(el('h2', {}, group.label_ar));
        const list = host.appendChild(el('ul', { className: 'mb-list' }));
        p.units.filter(u => !group || u.classes.includes(group.key)).forEach(u => listItem(list, number.get(u.unit), u.name));
      }
    }
  }

  // ---------- step 1: completed map ----------
  ML.study = async (id, next) => {
    const host = screen('الخريطة الموقعة', next ? 1 : 0);
    try {
      const [ex, { study }] = await Promise.all([json(`exercises/${id}.json`), server({ action: 'study', exerciseId: id })]);
      host.querySelector('h2').textContent = ex.title;
      await drawCorrection(host, ex, study);
      mark(key('viewed', id));
      actions(host, button('التالي ▶', next || cfg.onBack, 'mb-btn pri'));
    } catch (e) {
      console.error(e);
      host.appendChild(el('div', { className: 'mb-msg err' }, 'تعذّر تحميل الخريطة الموقعة.'));
      actions(host, button('أعد المحاولة', () => ML.study(id, next), 'mb-btn pri'));
    }
  };

  // ---------- steps 2 and 3 (and reviews): blank-map attempt ----------
  ML.open = async (id, context, { done = cfg.onBack, skip } = {}) => {
    known ||= await json('exercises/index.json');
    if (!known.includes(id)) return cfg.fallback(id, context, done);   // exercises that already have their own screen
    const host = screen('', context === 'plan_a1' ? 2 : context === 'plan_a2' ? 3 : 0);
    if (context === 'plan_a1') {   // step 1 can be tapped to see the completed map again
      const first = host.querySelector('.mb-steps span');
      first.style.cursor = 'pointer'; first.style.opacity = '1'; first.style.textDecoration = 'underline';
      first.onclick = () => ML.study(id, () => ML.open(id, context, { done, skip }));
    }
    try {
      const ex = await json(`exercises/${id}.json`);
      host.querySelector('h2').textContent = ex.title + (context === 'plan_a1' ? ' (تدريب، لا يُحتسب)' : '');
      const lists = {};
      for (const p of ex.parts) for (const f of Object.values(p.lists)) lists[f] ||= await json('exercises/' + f);
      Object.entries(lists).forEach(([f, data]) => {
        const dl = host.appendChild(el('datalist', { id: 'ml-' + f }));
        Object.values(data).forEach(names => dl.appendChild(el('option', { value: names[0] })));
      });
      const readers = [];
      for (const part of ex.parts) {
        host.appendChild(el('p', {}, part.prompt));
        readers.push(await (part.kind === 'pins' ? pinsPart : regionPart)(host, ex, part, lists));
      }
      // official stages: the server issues the id when the test opens, so a later reset rejects it
      let issued = null;
      if (context !== 'plan_a1') {
        const r = await cfg.db.rpc('issue_map_assessment', { p_exercise: id });
        if (r.error || !r.data) throw r.error || new Error('no_assessment_id');
        issued = r.data;
      }
      const msg = el('div', { className: 'mb-msg' }), ids = new Map();
      const say = (t, bad) => { msg.textContent = t; msg.className = 'mb-msg' + (bad ? ' err' : ''); };
      const send = button('إرسال', async () => {
        const parts = readers.map(r => r());
        const bad = parts.find(p => p.error);
        if (bad) return say(bad.error, true);
        const submission = { type: ex.type, parts };
        const k = JSON.stringify([id, context, submission]);
        if (!ids.has(k)) ids.set(k, uuid());
        send.disabled = true; say('جارٍ التصحيح…');
        try {
          const out = await server({ action: 'grade', exerciseId: id, context, submission, requestId: issued || ids.get(k) });
          await result(ex, id, context, out, done);
        } catch (e) {
          console.error(e); send.disabled = false;
          if (e.message === 'plan_assessments_done') return done();
          say(e.message === 'end_waiting_for_session_tests' ? 'أنهِ بقية أنشطة اليوم أولاً.' : 'لم تصل النتيجة. اضغط إرسال مرة أخرى.', true);
        }
      }, 'mb-btn pri');
      actions(host, ...(skip ? [button('تخطّي التدريب', skip)] : []), send);
      host.appendChild(msg);
    } catch (e) { console.error(e); host.appendChild(el('div', { className: 'mb-msg err' }, 'تعذّر تحميل التمرين. ارجع ثم أعد المحاولة.')); }
  };

  async function result(ex, id, context, out, done) {
    const host = screen(ex.title, context === 'plan_a1' ? 2 : context === 'plan_a2' ? 3 : 0);
    host.appendChild(el('div', { className: 'mb-score' }, `${out.scores.total20} / 20`));
    host.appendChild(el('div', { className: 'mb-msg' }, context === 'plan_a1' ? 'هذا تدريب فقط ولا يؤثر في تقدمك.' : 'سُجّلت نتيجتك.'));
    const next = actions(host, button('التالي ▶', done, 'mb-btn pri'));
    try {
      const { study } = await server({ action: 'study', exerciseId: id });
      host.appendChild(el('h2', {}, 'الإجابة الصحيحة'));
      await drawCorrection(host, ex, study);
      host.appendChild(next);
    } catch (e) { console.error(e); }   // the score is already stored; the correction is extra
  }

  // ---------- the day's lesson ----------
  ML.due = async (planId) => {
    const { data, error } = await cfg.db.rpc('get_plan_map_items', { p_plan_id: planId });
    if (error) { console.error(error); return []; }
    return (data || []).filter(m => m.status === 'pending' && m.scheduled_date <= cfg.today());
  };
  // before the words: completed map, then optional practice
  ML.intro = async (planId) => {
    for (const m of await ML.due(planId)) {
      const id = m.map_exercise_id, skipped = key('skip', m.plan_concept_id);
      known ||= await json('exercises/index.json');
      if (m.a1_at || has(skipped)) continue;
      // the completed map always comes before practice, even if this device has shown it before
      if (known.includes(id)) await new Promise(next => ML.study(id, next));
      await new Promise(next => ML.open(id, 'plan_a1', { done: next, skip: () => { mark(skipped); next(); } }));
    }
  };
  // with the final tests: the official assessment (the server opens it only when the words are done)
  ML.final = async (planId) => {
    for (const m of await ML.due(planId)) {
      if (m.next_step === 'a2') await new Promise(next => ML.open(m.map_exercise_id, 'plan_a2', { done: next }));
    }
  };

  // ---------- due map reviews (review hub) ----------
  ML.renderReviews = async (box) => {
    box.textContent = '';
    const due = await cfg.db.from('concept_progress').select('map_exercise_id').eq('user_id', cfg.userId())
      .eq('is_paused', false).not('map_exercise_id', 'is', null).lte('next_review_at', cfg.today());
    if (due.error) { box.textContent = 'تعذّر تحميل مراجعات الخرائط.'; return; }
    if (!due.data.length) return;
    const ex = await cfg.db.from('map_exercises').select('id, title').in('id', due.data.map(r => r.map_exercise_id));
    box.textContent = '';
    (ex.data || []).forEach(m => {
      const b = box.appendChild(button('🗺️ راجع: ' + m.title, () => ML.open(m.id, 'review'), 'btn btn-primary'));
      b.style.cssText = 'width:100%;margin-top:8px;';
    });
  };

  // A typed answer must match a suggestion (spelling differences tolerated), except free "exact" fields.
  function answer(input, field, list) {
    const text = input.value.trim();
    if (field.kind === 'exact') return text || field.optional ? { text: digits(text) } : null;
    const hit = Object.entries(list).find(([, names]) => names.some(n => norm(n) === norm(text)));
    return hit ? { id: hit[0], text } : null;
  }
  const input = (part, field) => {
    const i = el('input', { placeholder: field.label_ar, autocomplete: 'off' });
    if (field.kind !== 'exact') i.setAttribute('list', 'ml-' + part.lists[field.list]);
    return i;
  };
  const INCOMPLETE = 'أكمل كل الخانات باختيار اسم من الاقتراحات.';

  async function regionPart(host, ex, part, lists) {
    let brush = part.classes ? part.classes[0].key : null;
    const keys = (part.classes || []).map(c => c.key), chosen = new Map(), texts = new Map(), pins = new Map();
    if (part.classes) {
      host.appendChild(el('div', { className: 'mb-msg' }, 'اختر لونًا ثم المس الدول لتلوينها.'));
      const sw = host.appendChild(el('div', { className: 'mb-sw' }));
      part.classes.forEach((c, i) => {
        const b = sw.appendChild(el('button', { type: 'button', title: c.label_ar, onclick: () => { brush = c.key; [...sw.children].forEach(x => x.classList.remove('sel')); b.classList.add('sel'); } }));
        b.style.background = COLORS[i];
        if (!i) b.classList.add('sel');
      });
      legend(host, part.classes);
    } else host.appendChild(el('div', { className: 'mb-msg' }, 'المس الدول المطلوبة على الخريطة.'));
    const map = await mapView(host, ex), svg = map.svg, form = host.appendChild(el('div'));
    const names = lists[part.lists.country];
    const redraw = () => {
      form.textContent = '';
      const number = new Map([...chosen.keys()].map((u, i) => [u, i + 1]));
      pins.forEach((pin, unit) => { if (!chosen.has(unit)) { pin.remove(); pins.delete(unit); } });
      chosen.forEach((_, unit) => {
        if (!pins.has(unit)) { const c = centre(svg, unit); if (c) pins.set(unit, map.pin(c[0], c[1], '')); }
        pins.get(unit)?.number(number.get(unit));
      });
      (part.classes || [{ key: null }]).forEach(c => {
        if (c.label_ar) form.appendChild(el('h2', {}, c.label_ar));
        [...chosen].filter(([, set]) => !c.key || set.has(c.key)).forEach(([unit]) => {
          const row = form.appendChild(el('div', { className: 'mb-row' }));
          row.appendChild(el('span', { className: 'mb-num' }, number.get(unit)));
          const i = row.appendChild(input(part, part.fields[0]));
          i.value = texts.get(unit) || ''; i.dataset.unit = unit;
          i.oninput = () => { texts.set(unit, i.value); form.querySelectorAll(`[data-unit="${unit}"]`).forEach(o => { if (o !== i) o.value = i.value; }); };
        });
      });
    };
    map.onTap(e => {
      const unit = e.target.getAttribute('data-unit');
      if (!unit || !names[unit]) return;
      const set = chosen.get(unit) || new Set();
      if (!part.classes) { if (chosen.has(unit)) chosen.delete(unit); else chosen.set(unit, set); }
      else { set.has(brush) ? set.delete(brush) : set.add(brush); set.size ? chosen.set(unit, set) : chosen.delete(unit); }
      if (part.classes) paint(svg, unit, [...set], keys);
      else paths(svg, unit).forEach(p => { p.style.fill = chosen.has(unit) ? PICK : ''; });
      redraw();
    });
    return () => {
      if (!chosen.size) return { error: 'حدّد الدول على الخريطة أولاً.' };
      const selections = [...chosen].map(([unit, set]) => ({ unit, classes: keys.filter(k => set.has(k)),
        name: answer({ value: texts.get(unit) || '' }, part.fields[0], names) }));
      return selections.some(s => !s.name) ? { error: INCOMPLETE } : { key: part.key, selections };
    };
  }

  async function pinsPart(host, ex, part, lists) {
    host.appendChild(el('div', { className: 'mb-msg' }, 'المس الخريطة لوضع دبوس.'));
    const map = await mapView(host, ex), svg = map.svg, form = host.appendChild(el('div')), pins = [];
    const redraw = () => {
      form.textContent = '';
      pins.forEach((pin, n) => {
        pin.mark.number(n + 1);
        const row = form.appendChild(el('div', { className: 'mb-row' }));
        row.append(el('span', { className: 'mb-num' }, n + 1), ...pin.inputs,
          button('🗑', () => { pin.mark.remove(); pins.splice(pins.indexOf(pin), 1); redraw(); }));
      });
    };
    map.onTap(e => {
      if (pins.length >= part.maxPins) return;
      const at = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
      pins.push({ x: +at.x.toFixed(2), y: +at.y.toFixed(2), mark: map.pin(at.x, at.y, ''), inputs: part.fields.map(f => input(part, f)) });
      redraw();
    });
    return () => {
      if (!pins.length) return { error: 'ضع دبوسًا على الخريطة أولاً.' };
      const out = pins.map(p => ({ x: p.x, y: p.y, answers: Object.fromEntries(part.fields.map((f, k) =>
        [f.key, answer(p.inputs[k], f, lists[part.lists[f.list]])])) }));
      return out.some(p => Object.values(p.answers).some(a => !a)) ? { error: INCOMPLETE } : { key: part.key, pins: out };
    };
  }
  root.MapLearning = ML;
})(window);
