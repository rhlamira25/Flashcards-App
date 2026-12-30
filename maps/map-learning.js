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
  const COLORS = ['#c94f4f', '#3f73b8'];
  const uuid = () => {
    if (root.crypto.randomUUID) return root.crypto.randomUUID();
    const b = root.crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  };
  const el = (tag, attrs = {}, text) => { const n = document.createElement(tag); Object.assign(n, attrs); if (text != null) n.textContent = text; return n; };
  const button = (label, onclick, cls = 'btn') => el('button', { type: 'button', className: cls, onclick }, label);

  ML.init = (c) => { cfg = Object.assign({ base: 'maps/', fn: 'grade-map-exercise' }, c); };

  async function server(body) {
    const { data } = await cfg.db.auth.getSession();
    const res = await fetch(`${cfg.supabaseUrl}/functions/v1/${cfg.fn}`, { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + data.session.access_token }, body: JSON.stringify(body) });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error || 'server_error');
    return out;
  }

  const viewedKey = (id) => `map-viewed:${cfg.userId()}:${id}`;
  const viewed = (id) => { try { return !!localStorage.getItem(viewedKey(id)); } catch (e) { return ML._seen?.has(id); } };
  const markViewed = (id) => { (ML._seen ||= new Set()).add(id); try { localStorage.setItem(viewedKey(id), '1'); } catch (e) {} };

  // ---------- lists inside the plan screens ----------
  function row(title, actions, note) {
    const d = el('div'); d.style.cssText = 'border:1px solid var(--border,#ddd);border-radius:12px;padding:12px;margin-top:8px;';
    d.appendChild(el('div', {}, '🗺️ ' + title)).style.fontWeight = '700';
    const a = d.appendChild(el('div')); a.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;';
    actions.forEach(x => a.appendChild(x));
    if (note) d.appendChild(el('div', {}, note)).style.cssText = 'font-size:.8rem;opacity:.75;margin-top:6px;';
    return d;
  }

  ML.renderPlan = async (box, plan) => {
    box.textContent = '';
    if (!plan) return;
    const { data, error } = await cfg.db.rpc('get_plan_map_items', { p_plan_id: plan.id });
    if (error) { box.textContent = 'تعذّر تحميل خرائط الخطة. أعد فتح الصفحة.'; return; }
    box.textContent = '';
    (data || []).filter(m => m.status === 'pending' && m.scheduled_date <= cfg.today()).forEach(m => {
      const id = m.map_exercise_id, seen = viewed(id);
      const a1 = button(m.a1_at ? 'تم التدريب A1' : 'تدريب A1 (اختياري)', () => ML.open(id, 'plan_a1'));
      a1.disabled = !seen || !!m.a1_at;
      const a2 = button('التقييم النهائي A2', () => ML.open(id, 'plan_a2'), 'btn btn-primary');
      a2.disabled = !seen || m.next_step !== 'a2';
      box.appendChild(row(m.title, [button('الخريطة المصححة', () => ML.study(id)), a1, a2],
        !seen ? 'ابدأ بمشاهدة الخريطة المصححة.' : m.next_step !== 'a2' ? 'يُفتح A2 بعد إنهاء بقية أنشطة اليوم.' : ''));
    });
  };

  ML.renderReviews = async (box) => {
    box.textContent = '';
    const due = await cfg.db.from('concept_progress').select('map_exercise_id').eq('user_id', cfg.userId())
      .eq('is_paused', false).not('map_exercise_id', 'is', null).lte('next_review_at', cfg.today());
    if (due.error) { box.textContent = 'تعذّر تحميل مراجعات الخرائط.'; return; }
    if (!due.data.length) return;
    const ex = await cfg.db.from('map_exercises').select('id, title').in('id', due.data.map(r => r.map_exercise_id));
    box.textContent = '';
    (ex.data || []).forEach(m => box.appendChild(row(m.title, [button('راجع الخريطة', () => ML.open(m.id, 'review'), 'btn btn-primary')])));
  };

  // ---------- map canvas ----------
  async function canvas(host, ex) {
    const res = await fetch(cfg.base + ex.base);
    if (!res.ok) throw new Error('base map missing');
    const wrap = host.appendChild(el('div')); wrap.dir = 'ltr';
    wrap.style.cssText = 'overflow:auto;max-height:65vh;border:1px solid var(--border,#ccc);border-radius:8px;touch-action:pan-x pan-y pinch-zoom;';
    wrap.innerHTML = await res.text();
    const svg = wrap.querySelector('svg');
    let zoom = 2;
    const size = (z) => { zoom = Math.min(8, Math.max(1, z)); svg.style.width = zoom * 100 + '%'; svg.style.height = 'auto'; };
    size(zoom);
    wrap.scrollLeft = (wrap.scrollWidth - wrap.clientWidth) / 2;
    const bar = host.appendChild(el('div'));
    bar.append(button('تكبير +', () => size(zoom * 1.5)), button('تصغير −', () => size(zoom / 1.5)));
    return svg;
  }
  const paths = (svg, unit) => svg.querySelectorAll(`path[data-unit="${unit}"]`);
  const paint = (svg, unit, classes, keys) => {
    let fill = '';
    if (classes && classes.length) {
      const c = classes.map(k => COLORS[keys.indexOf(k)]);
      fill = c[0];
      if (c.length > 1) {
        if (!svg.querySelector('#ml-both')) svg.insertAdjacentHTML('afterbegin', `<defs><pattern id="ml-both" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)"><rect width="3" height="6" fill="${COLORS[0]}"/><rect x="3" width="3" height="6" fill="${COLORS[1]}"/></pattern></defs>`);
        fill = 'url(#ml-both)';
      }
    }
    paths(svg, unit).forEach(p => { p.style.fill = fill; });
  };
  // Marker position is illustrative: only the country is part of the correction.
  const centre = (svg, unit) => {
    let best = null;
    paths(svg, unit).forEach(p => p.getAttribute('d').split(/(?=M)/).forEach(d => {
      const t = svg.appendChild(document.createElementNS(svg.namespaceURI, 'path')); t.setAttribute('d', d);
      const b = t.getBBox(); t.remove();
      if (!best || b.width * b.height > best.width * best.height) best = b;
    }));
    return best && [best.x + best.width / 2, best.y + best.height / 2];
  };
  const marker = (svg, x, y, label) => {
    const g = svg.appendChild(document.createElementNS(svg.namespaceURI, 'g'));
    g.innerHTML = `<circle cx="${x}" cy="${y}" r="7" fill="#222" stroke="#fff" stroke-width="2"/><text x="${x}" y="${y - 10}" text-anchor="middle" font-size="28" font-weight="700" fill="#111" stroke="#fff" stroke-width="6" paint-order="stroke">${esc(label)}</text>`;
    return g;
  };

  function screen(title) {
    const host = document.getElementById('mb-root'); host.textContent = '';
    cfg.show();
    host.append(button('← رجوع', cfg.onBack), el('h3', {}, title));
    return host;
  }

  // ---------- completed map ----------
  ML.study = async (id) => {
    const host = screen('الخريطة المصححة');
    try {
      const [ex, { study }] = await Promise.all([json(`exercises/${id}.json`), server({ action: 'study', exerciseId: id })]);
      host.querySelector('h3').textContent = ex.title;
      const svg = await canvas(host, ex);
      study.parts.forEach(p => {
        if (p.kind === 'pins') {
          const used = {};
          p.pins.forEach((pin, i) => {
            const u = pin.units[0], c = centre(svg, u), n = used[u] = (used[u] || 0) + 1;
            if (c) marker(svg, c[0], c[1] + (n - 1) * 24, String(i + 1));
            host.appendChild(el('div', {}, `${i + 1}. ${pin.labels.join('، ')}`));
          });
        } else {
          const keys = (p.classes || []).map(c => c.key);
          (p.classes || []).forEach((c, i) => { host.appendChild(el('div', {}, '■ ' + c.label_ar)).style.color = COLORS[i]; });
          p.units.forEach(u => {
            if (p.classes) paint(svg, u.unit, u.classes, keys); else paths(svg, u.unit).forEach(x => { x.style.fill = '#2e9e6b'; });
            const c = centre(svg, u.unit); if (c) marker(svg, c[0], c[1], u.name);
          });
        }
      });
      markViewed(id);
      host.appendChild(button('تمت المشاهدة', cfg.onBack, 'btn btn-primary'));
    } catch (e) { console.error(e); host.appendChild(el('p', {}, 'تعذّر تحميل الخريطة المصححة. ارجع ثم أعد المحاولة.')); }
  };

  // ---------- blank-map attempt ----------
  ML.open = async (id, context) => {
    known ||= await json('exercises/index.json');
    if (!known.includes(id)) return cfg.fallback(id, context);   // exercises that already have their own screen
    const host = screen('');
    try {
      const ex = await json(`exercises/${id}.json`);
      host.querySelector('h3').textContent = ex.title + (context === 'plan_a1' ? ' (تدريب، لا يُحتسب)' : '');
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
      const msg = el('p'), ids = new Map();
      const send = button('إرسال', async () => {
        const parts = readers.map(r => r());
        const bad = parts.find(p => p.error);
        if (bad) { msg.textContent = bad.error; return; }
        const submission = { type: ex.type, parts };
        const key = JSON.stringify([id, context, submission]);
        if (!ids.has(key)) ids.set(key, uuid());
        send.disabled = true; msg.textContent = 'جارٍ التصحيح…';
        try {
          const out = await server({ action: 'grade', exerciseId: id, context, submission, requestId: ids.get(key) });
          host.textContent = '';
          host.append(el('h3', {}, `النتيجة: ${out.scores.total20} / 20`),
            el('p', {}, context === 'plan_a1' ? 'هذا تدريب فقط ولا يؤثر في تقدمك.' : 'سُجّلت نتيجتك.'), button('متابعة', cfg.onBack, 'btn btn-primary'));
        } catch (e) {
          console.error(e); send.disabled = false;
          msg.textContent = e.message === 'end_waiting_for_session_tests' ? 'أنهِ بقية أنشطة اليوم أولاً.' : 'لم تصل النتيجة. اضغط إرسال مرة أخرى.';
        }
      }, 'btn btn-primary');
      host.append(send, msg);
    } catch (e) { console.error(e); host.appendChild(el('p', {}, 'تعذّر تحميل التمرين. ارجع ثم أعد المحاولة.')); }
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
    i.style.cssText = 'width:100%;margin-top:6px;padding:8px;';
    return i;
  };
  const INCOMPLETE = 'أكمل كل الخانات باختيار اسم من الاقتراحات.';

  async function regionPart(host, ex, part, lists) {
    let brush = part.classes ? part.classes[0].key : null;
    const keys = (part.classes || []).map(c => c.key), chosen = new Map(), texts = new Map();
    if (part.classes) {
      const bar = host.appendChild(el('div'));
      part.classes.forEach((c, i) => {
        const b = bar.appendChild(button(c.label_ar, () => { brush = c.key; [...bar.children].forEach(x => x.style.outline = ''); b.style.outline = '3px solid #222'; }));
        b.style.cssText = `background:${COLORS[i]};color:#fff;margin:4px;`;
        if (!i) b.style.outline = '3px solid #222';
      });
    }
    const svg = await canvas(host, ex), form = host.appendChild(el('div'));
    const names = lists[part.lists.country];
    const redraw = () => {
      form.textContent = '';
      (part.classes || [{ key: null }]).forEach(c => {
        const inGroup = [...chosen].filter(([, set]) => !c.key || set.has(c.key));
        if (c.label_ar) form.appendChild(el('h4', {}, c.label_ar));
        inGroup.forEach(([unit], n) => {
          form.appendChild(el('label', {}, `${n + 1}.`));
          const i = form.appendChild(input(part, part.fields[0]));
          i.value = texts.get(unit) || ''; i.dataset.unit = unit;
          i.oninput = () => { texts.set(unit, i.value); form.querySelectorAll(`[data-unit="${unit}"]`).forEach(o => { if (o !== i) o.value = i.value; }); };
          i.onfocus = () => paths(svg, unit).forEach(p => { p.style.stroke = '#000'; p.style.strokeWidth = '3'; });
          i.onblur = () => paths(svg, unit).forEach(p => { p.style.stroke = ''; p.style.strokeWidth = ''; });
        });
      });
    };
    svg.addEventListener('click', (e) => {
      const unit = e.target.getAttribute('data-unit');
      if (!unit || !names[unit]) return;
      const set = chosen.get(unit) || new Set();
      if (!part.classes) { if (chosen.has(unit)) chosen.delete(unit); else chosen.set(unit, set); }
      else { set.has(brush) ? set.delete(brush) : set.add(brush); set.size ? chosen.set(unit, set) : chosen.delete(unit); }
      if (part.classes) paint(svg, unit, [...set], keys);
      else paths(svg, unit).forEach(p => { p.style.fill = chosen.has(unit) ? '#e8a33d' : ''; });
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
    const svg = await canvas(host, ex), form = host.appendChild(el('div')), pins = [];
    const redraw = () => {
      form.textContent = '';
      pins.forEach((pin, n) => {
        pin.g.querySelector('text').textContent = n + 1;
        form.appendChild(el('h4', {}, `الدبوس ${n + 1}`));
        form.appendChild(button('احذف', () => { pin.g.remove(); pins.splice(pins.indexOf(pin), 1); redraw(); }));
        pin.inputs.forEach(i => form.appendChild(i));
      });
    };
    svg.addEventListener('click', (e) => {
      if (pins.length >= part.maxPins) return;
      const at = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
      pins.push({ x: +at.x.toFixed(2), y: +at.y.toFixed(2), g: marker(svg, at.x, at.y, ''), inputs: part.fields.map(f => input(part, f)) });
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
