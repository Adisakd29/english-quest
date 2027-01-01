/* =====================================================================
   v1.32.0 โหมดเรียน Collocations + Phrasal Verbs — window.EQPhrases
     #/phrases/<bank>                 เลือกชุด (ความคืบหน้า · รายการที่ควรทบทวน · รอบที่ค้าง)
     #/phrases/<bank>/<setId>         เรียน (ความหมาย · ประโยคตัวอย่าง · ฟังเสียง · ตำแหน่งกรรมของ phrasal verb)
     #/phrases/session/<id>           แบบฝึก (รีเฟรชแล้วเล่นต่อจากข้อเดิม)
     #/phrases/result/<id>            ผล + ทบทวนข้อที่ผิด
   bank = collocations | phrasal · ตรวจคำตอบที่เซิร์ฟเวอร์ (/api/phrases) · ทุกข้อความผ่าน esc()
   EXP รวมบัญชีเดียวกับ Oxford (เกณฑ์เดียวกัน: ถูกครั้งแรก 15 · ทวน 5 · รายการเดิมภายใน 20 ชม. = 0)
   ===================================================================== */
(function () {
  const App = () => window.EQApp;
  const api = (p, o) => App().api(`/phrases${p}`, o);
  const ICON = (id, cls = 'icon') => `<svg class="${cls}" aria-hidden="true"><use href="/assets/icons/icons.svg#${id}"></use></svg>`;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const root = () => document.getElementById('screen-phrases-root');
  const BANK = { collocations: { th: 'Collocations', sub: 'คำที่มักใช้คู่กัน', icon: 'link', other: 'phrasal' }, phrasal: { th: 'Phrasal Verbs', sub: 'กริยาวลี · แยกตามความหมาย', icon: 'layers', other: 'collocations' } };
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const canSpeak = () => 'speechSynthesis' in window;
  const say = (t) => { try { App().speak(t, 0.9); } catch (_) { /* ไม่มีเสียงก็อ่านได้ */ } };
  const sayBtn = (text, label) => (canSpeak() ? `<button class="wk-say" type="button" data-ph-say="${esc(text)}" aria-label="ฟังเสียง: ${esc(label || text)}">${ICON('volume-2', 'icon icon-sm')}</button>` : '');
  const setHash = (h) => { if (location.hash !== h) history.replaceState(null, '', h); };
  const focusTitle = (id) => requestAnimationFrame(() => { const h = document.getElementById(id); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } window.scrollTo(0, 0); });
  const loading = (el) => { el.innerHTML = '<div class="gl-loading" role="status"><span class="gl-spin" aria-hidden="true"></span>กำลังโหลด…</div>'; };
  function errorBox(el, err, retry) {
    el.innerHTML = `<div class="gl-empty" role="alert">${ICON('wifi-off', 'icon icon-lg')}<p>${esc((err && err.message) || 'โหลดไม่สำเร็จ')}</p><button class="btn btn-secondary" type="button" data-ph-retry>ลองใหม่</button></div>`;
    el.querySelector('[data-ph-retry]').addEventListener('click', retry);
  }
  const show = () => App().showScreen('screen-phrases');
  const S = { bank: 'collocations', setId: null, ses: null, i: 0, fb: null, order: [], typed: '', busy: false };

  /* ----------------------------- เลือกชุด ----------------------------- */
  async function openHub(bank) {
    S.bank = BANK[bank] ? bank : 'collocations'; S.ses = null;
    setHash(`#/phrases/${S.bank}`); show();
    const el = root(); loading(el);
    let d; try { d = await api(`/${S.bank}`); } catch (err) { errorBox(el, err, () => openHub(S.bank)); return; }
    const B = BANK[S.bank];
    const setCard = (s) => `<li><button class="wk-topic ph-set" type="button" data-ph-set="${esc(s.id)}">
        <span class="wk-topic-ic ph-ic is-${esc(s.tier)}">${ICON(B.icon, 'icon')}</span>
        <span class="wk-topic-text"><b>${esc(s.title)} <span class="ph-tier is-${esc(s.tier)}">${esc(s.tierTh)}</span></b>
          <small><span lang="en">${esc(s.titleEn)}</span> · ${s.total} รายการ · <span lang="en">${esc(s.preview.join(' · '))}</span></small>
          <span class="gl-bar tq-bar wk-bar" aria-hidden="true"><span style="width:${pct(s.learned, s.total)}%"></span></span>
          <small>เรียนผ่าน ${s.learned}/${s.total} · ชำนาญ ${s.mastered}${s.resume ? ` · <b class="ph-resume">${ICON('play', 'icon icon-xs')} เล่นต่อ ข้อ ${s.resume.answered + 1}/${s.resume.total}</b>` : ''}</small></span>
        ${ICON('chevron-right', 'icon icon-sm')}</button></li>`;
    el.innerHTML = `
      <button class="game-exit gl-back" type="button" data-ph-nav="learn">${ICON('arrow-left', 'icon icon-sm')} เส้นทางการเรียน</button>
      <header class="wk-hero ph-hero"><p class="gl-kicker">${ICON(B.icon, 'icon icon-sm')} ${esc(B.th)}</p>
        <h1 class="page-title" id="ph-title">${esc(B.th)} <small class="ph-title-sub">${esc(B.sub)}</small></h1>
        <p class="gl-sub">เลือกชุด → เรียน → ทำแบบฝึก → ดูผล → ทบทวน · เรียนผ่าน ${d.learned}/${d.total} รายการ</p></header>
      <div class="ph-switch" role="tablist" aria-label="เลือกโหมด">${Object.entries(BANK).map(([k, v]) => `<button type="button" role="tab" class="ph-switch-btn${k === S.bank ? ' is-on' : ''}" aria-selected="${k === S.bank}" data-ph-bank="${k}">${ICON(v.icon, 'icon icon-sm')} ${esc(v.th)}</button>`).join('')}</div>
      ${d.reviewCount ? `<button class="wa-entry ph-review" type="button" data-ph-review><span class="wa-entry-ic">${ICON('rotate-ccw', 'icon')}</span>
        <span class="wa-entry-text"><b>ทบทวน ${d.reviewCount} รายการ</b><small>รายการที่ตอบผิดและที่ถึงเวลาทบทวน (ระบบทบทวนเว้นช่วงแบบเดียวกับ Oxford)</small></span>${ICON('chevron-right', 'icon icon-sm')}</button>` : ''}
      <ul class="wk-topics ph-sets">${d.sets.map(setCard).join('')}</ul>
      <p class="tq-disclaimer">${ICON('info', 'icon icon-sm')} EXP รวมบัญชีเดียวกับ Oxford · ถูกครั้งแรก +${d.expRules.new} · ทวนถูก +${d.expRules.review} · รายการเดิมได้ EXP อีกเมื่อผ่านไป ${d.expRules.cooldownHours} ชม. · ระดับชุด (พื้นฐาน/กลาง) เป็นระดับความยากของ EnglishQuest ไม่ใช่ CEFR · เนื้อหาเขียนเองและตรวจกับคลังข้อความภาษาอังกฤษจริง</p>`;
    focusTitle('ph-title');
  }

  /* ----------------------------- เรียน ----------------------------- */
  async function openSet(bank, setId) {
    S.bank = bank; S.setId = setId; S.ses = null;
    setHash(`#/phrases/${bank}/${encodeURIComponent(setId)}`); show();
    const el = root(); loading(el);
    let d; let ov;
    try { [d, ov] = await Promise.all([api(`/${bank}/sets/${encodeURIComponent(setId)}`), api(`/${bank}`)]); } catch (err) { errorBox(el, err, () => openSet(bank, setId)); return; }
    const meta = ov.sets.find((s) => s.id === setId) || {};
    const STATUS = { new: ['ใหม่', ''], learning: ['กำลังเรียน', 'is-warn'], learned: ['เรียนผ่าน', 'is-ok'], known: ['ชำนาญ', 'is-ok'] };
    const item = (it, n) => {
      const st = STATUS[it.status] || STATUS.new;
      const head = bank === 'collocations' ? it.phrase : it.verb;
      return `<li class="wk-item ph-item">
        <div class="wk-item-head"><span class="wk-n">${n + 1}</span><p class="wk-phrase" lang="en">${esc(head)}</p>${sayBtn(head)}
          <span class="wk-chip ${st[1]}">${esc(st[0])}</span></div>
        <p class="wk-th">${esc(it.th)}</p>
        ${bank === 'phrasal' ? `<p class="wk-chips"><span class="wk-chip ph-sep is-${esc(it.sep)}">${esc(it.sepTh)}</span></p>
          ${it.demo ? `<ul class="ph-demo" aria-label="ตำแหน่งกรรม">${it.demo.map((x) => `<li class="${x.ok ? 'is-ok' : 'is-no'}">${ICON(x.ok ? 'check' : 'x', 'icon icon-xs')}<span lang="en">${esc(x.text)}</span>${x.ok ? '' : '<small>ผิด</small>'}</li>`).join('')}</ul>` : ''}` : ''}
        <div class="wk-ex"><p lang="en">${esc(it.example)} ${sayBtn(it.example, 'ประโยคตัวอย่าง')}</p><small>${esc(it.exampleTh)}</small></div>
        ${it.note ? `<p class="ph-note">${ICON('lightbulb', 'icon icon-xs')} ${esc(it.note)}</p>` : ''}
        ${it.otherSenses && it.otherSenses.length ? `<p class="ph-note">${ICON('git-branch', 'icon icon-xs')} <span lang="en">${esc(it.verb)}</span> อีกความหมาย: ${it.otherSenses.map((o) => esc(o.th)).join(' · ')} — เรียน/ทบทวนแยกกัน</p>` : ''}
      </li>`;
    };
    const resume = meta.resume;
    const startBtns = `<div class="wk-actions ph-actions">
        <button class="btn btn-primary wk-start" type="button" data-ph-start>${ICON('play', 'icon icon-sm')} ${resume ? `เล่นต่อ (ข้อ ${resume.answered + 1}/${resume.total})` : `เริ่มแบบฝึก ${d.items.length} ข้อ (4 ตัวเลือก)`}</button>
        ${resume ? `<button class="btn btn-secondary" type="button" data-ph-restart>${ICON('refresh-cw', 'icon icon-sm')} เริ่มรอบใหม่</button>` : ''}</div>`;
    el.innerHTML = `
      <button class="game-exit gl-back" type="button" data-ph-hub>${ICON('arrow-left', 'icon icon-sm')} ${esc(BANK[bank].th)}</button>
      <header class="wk-hero ph-hero"><p class="gl-kicker">${ICON(BANK[bank].icon, 'icon icon-sm')} ${esc(BANK[bank].th)} · <span class="ph-tier is-${esc(d.set.tier)}">${esc(d.set.tierTh)}</span></p>
        <h1 class="page-title" id="ph-stitle">${esc(d.set.title)} <small class="ph-title-sub" lang="en">${esc(d.set.titleEn)}</small></h1>
        <p class="gl-sub">${d.items.length} รายการ · อ่านความหมายและประโยคตัวอย่าง กดลำโพงเพื่อฟังเสียง แล้วเริ่มแบบฝึก</p></header>
      ${startBtns}
      <ol class="wk-items ph-items">${d.items.map(item).join('')}</ol>
      ${startBtns}`;
    focusTitle('ph-stitle');
  }

  /* ----------------------------- แบบฝึก ----------------------------- */
  function firstOpen(ses) { const i = ses.questions.findIndex((q) => !(q.key in ses.answered)); return i < 0 ? ses.questions.length : i; }
  async function begin(p) {
    try {
      const ses = await p;
      S.ses = ses; S.bank = ses.bank; S.i = firstOpen(ses); S.fb = null; S.order = []; S.typed = '';
      if (ses.resumed) App().toast(`เล่นต่อจากข้อ ${S.i + 1}`, 'info');
      if (S.i >= ses.questions.length) { openResult(ses.sessionId); return; }
      setHash(`#/phrases/session/${ses.sessionId}`); show(); renderQ();
    } catch (err) { App().toast(err.message || 'เริ่มไม่สำเร็จ', err.code === 'NOTHING_TO_REVIEW' ? 'info' : 'error'); }
  }
  async function openSession(sid) {
    show(); const el = root(); loading(el);
    try { const ses = await api(`/session/${encodeURIComponent(sid)}`); if (ses.finished) { openResult(sid); return; } await begin(Promise.resolve(ses)); }
    catch (err) { errorBox(el, err, () => openSession(sid)); }
  }
  const blankHtml = (t) => esc(t).replace('___', '<span class="wk-blank ph-blank" aria-label="ช่องว่าง">_____</span>');
  function focusHtml(sentence, focus) {
    let i = sentence.toLowerCase().indexOf(String(focus).toLowerCase());
    if (i < 0) {   // วลีในประโยคมีคำแทรก (do my homework) → เน้นคำหลักคำแรกแทน
      const w = String(focus).split(' ')[0]; const m = new RegExp(`\\b${w.replace(/[^a-z']/gi, '')}`, 'i').exec(sentence);
      if (!m) return esc(sentence);
      i = m.index; focus = w;
    }
    return `${esc(sentence.slice(0, i))}<mark class="ph-focus">${esc(sentence.slice(i, i + focus.length))}</mark>${esc(sentence.slice(i + focus.length))}`;
  }
  function promptHtml(q) {
    if (q.type === 'pick') return `<p class="wk-qlabel">${esc(q.typeTh)} — เลือกคำที่ใช้คู่กันได้ในประโยคนี้</p><p class="wk-cloze" lang="en">${blankHtml(q.prompt)}</p>`;
    if (q.type === 'fill') return `<p class="wk-qlabel">${esc(q.typeTh)} — เลือก phrasal verb ที่เติมแล้วได้ความหมายถูกต้อง</p><p class="wk-cloze" lang="en">${blankHtml(q.prompt)}</p>`;
    if (q.type === 'mean') return `<p class="wk-qlabel">${esc(q.typeTh)} — ในประโยคนี้ <b lang="en">${esc(q.focus)}</b> หมายถึงอะไร</p><p class="wk-cloze" lang="en">${focusHtml(q.prompt, q.focus)} ${sayBtn(q.prompt, 'ประโยค')}</p>`;
    if (q.type === 'type') return `<p class="wk-qlabel">${esc(q.typeTh)} — พิมพ์คำที่หายไป <small>(ความหมาย: ${esc(q.meaning)})</small></p><p class="wk-cloze" lang="en">${blankHtml(q.prompt)}</p>
      <p class="ph-hint">${ICON('lightbulb', 'icon icon-xs')} ขึ้นต้นด้วย <b lang="en">${esc(q.hint.first)}</b> · ${q.hint.length} ตัวอักษร</p>`;
    if (q.type === 'order') return `<p class="wk-qlabel">${esc(q.typeTh)} — เรียงคำให้เป็นประโยคที่ถูกต้อง <small>(ใช้ <b lang="en">${esc(q.verb)}</b> = ${esc(q.prompt)})</small></p>`;
    return '';
  }
  function answerArea(q) {
    const fb = S.fb;
    if (q.type === 'type') {
      return `<form class="ph-type" data-ph-typeform autocomplete="off"><label class="sr-only" for="ph-typed">คำที่หายไป</label>
        <input class="gl-input ph-input" id="ph-typed" lang="en" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="30" value="${esc(fb ? fb.given : S.typed)}" ${fb ? 'disabled' : ''} placeholder="พิมพ์คำภาษาอังกฤษ">
        ${fb ? '' : `<button class="btn btn-primary" type="submit">${ICON('check', 'icon icon-sm')} ตรวจ</button>`}</form>`;
    }
    if (q.type === 'order') {
      const used = new Set(S.order);
      const line = S.order.map((ci, n) => `<button type="button" class="ph-chip is-placed" data-ph-unplace="${n}" ${fb ? 'disabled' : ''} lang="en">${esc(q.chips[ci])}</button>`).join('');
      return `<div class="ph-order"><div class="ph-line" aria-label="ประโยคที่เรียง" aria-live="polite">${line || '<span class="ph-line-empty">แตะคำด้านล่างตามลำดับ</span>'}</div>
        <div class="ph-bank" aria-label="คำที่ใช้ได้">${q.chips.map((c, ci) => `<button type="button" class="ph-chip" data-ph-place="${ci}" ${fb || used.has(ci) ? 'disabled' : ''} lang="en">${esc(c)}</button>`).join('')}</div>
        ${fb ? '' : `<div class="ph-order-actions"><button class="btn btn-secondary" type="button" data-ph-clear ${S.order.length ? '' : 'disabled'}>${ICON('rotate-ccw', 'icon icon-sm')} ล้าง</button>
          <button class="btn btn-primary" type="button" data-ph-check-order ${S.order.length === q.chips.length ? '' : 'disabled'}>${ICON('check', 'icon icon-sm')} ตรวจ</button></div>`}</div>`;
    }
    const enOpts = q.type !== 'mean';
    return `<ul class="wk-opts">${q.options.map((o, k) => {
      let cls = '';
      if (fb) { if (o === fb.answer) cls = ' is-right'; else if (o === fb.given) cls = ' is-wrong'; }
      return `<li><button class="wk-opt${cls}" type="button" data-ph-opt="${k}" ${fb ? 'disabled' : ''}${enOpts ? ' lang="en"' : ''}><span class="wk-opt-k">${'ABCD'[k]}</span><span>${esc(o)}</span></button></li>`;
    }).join('')}</ul>`;
  }
  function fbHtml(q) {
    const fb = S.fb; if (!fb) return '';
    const last = S.i + 1 >= S.ses.questions.length;
    return `<div class="wk-fb ${fb.correct ? 'is-right' : 'is-wrong'}" role="status">
        <b>${fb.correct ? `${ICON('circle-check', 'icon icon-sm')} ถูกต้อง` : `${ICON('circle-x', 'icon icon-sm')} ยังไม่ถูก — คำตอบคือ <span lang="en">${esc(fb.answer)}</span>`}</b>
        ${fb.exp > 0 ? `<span class="ph-exp">+${fb.exp} EXP</span>` : (fb.noExpReason === 'cooldown' ? '<small class="ph-noexp">รายการนี้ได้ EXP ไปแล้วภายใน 20 ชม.</small>' : '')}
        ${fb.accepted && fb.accepted.length > 1 ? `<p>ลำดับที่ถูกทั้งหมด: ${fb.accepted.map((a) => `<b lang="en">${esc(a)}</b>`).join(' · ')}</p>` : ''}
        ${fb.alsoOk && fb.alsoOk.length ? `<p>ใช้ได้เหมือนกัน: <span lang="en">${esc(fb.alsoOk.join(', '))}</span></p>` : ''}
        <p><b lang="en">${esc(fb.phrase)}</b> = ${esc(fb.th)}</p>
        <p class="wk-fb-ex" lang="en">${esc(fb.full)} ${sayBtn(fb.full, 'ประโยคตัวอย่าง')}</p><small>${esc(fb.fullTh)}</small>
        ${fb.note ? `<p class="ph-note">${ICON('lightbulb', 'icon icon-xs')} ${esc(fb.note)}</p>` : ''}</div>
      <button class="btn btn-primary wk-next" type="button" data-ph-next>${last ? 'ดูผล' : 'ข้อต่อไป'} ${ICON('chevron-right', 'icon icon-sm')}</button>`;
  }
  function renderQ() {
    const ses = S.ses; const q = ses.questions[S.i]; const n = ses.questions.length;
    const back = ses.kind === 'review' ? `ทบทวน · ${BANK[ses.bank].th}` : BANK[ses.bank].th;
    root().innerHTML = `
      <button class="game-exit gl-back" type="button" data-ph-leave>${ICON('arrow-left', 'icon icon-sm')} ${esc(back)}</button>
      <div class="wk-qtop"><b id="ph-qtitle">${ses.kind === 'review' ? 'ทบทวน · ' : ''}ข้อ ${S.i + 1} / ${n}</b><span class="gl-bar tq-bar" aria-hidden="true"><span style="width:${(S.i / n) * 100}%"></span></span></div>
      <section class="gl-card wk-q ph-q" aria-labelledby="ph-qtitle">${promptHtml(q)}${answerArea(q)}${fbHtml(q)}</section>`;
    focusTitle('ph-qtitle');
    if (q.type === 'type' && !S.fb) { const inp = document.getElementById('ph-typed'); if (inp) inp.focus({ preventScroll: true }); }
  }
  async function submit(answer) {
    if (S.busy || S.fb) return;
    const q = S.ses.questions[S.i];
    S.busy = true;
    try {
      const r = await api(`/session/${S.ses.sessionId}/answer`, { method: 'POST', body: { key: q.key, answer } });
      S.ses.answered[q.key] = r.correct; S.fb = r;
      if (r.levelInfo && App().applyLevelInfo) App().applyLevelInfo(r.levelInfo, r.leveledUp);
      renderQ();
      const nx = root().querySelector('[data-ph-next]'); if (nx) nx.focus({ preventScroll: true });
    } catch (err) { App().toast(err.message || 'ส่งคำตอบไม่สำเร็จ', 'error'); } finally { S.busy = false; }
  }
  function next() {
    S.fb = null; S.order = []; S.typed = '';
    S.i = firstOpen(S.ses);
    if (S.i >= S.ses.questions.length) openResult(S.ses.sessionId); else renderQ();
  }

  /* ----------------------------- ผล ----------------------------- */
  async function openResult(sid) {
    setHash(`#/phrases/result/${sid}`); show();
    const el = root(); loading(el);
    let r; try { r = await api(`/session/${encodeURIComponent(sid)}/finish`, { method: 'POST', body: {} }); } catch (err) { errorBox(el, err, () => openResult(sid)); return; }
    S.ses = null; S.bank = r.bank; if (r.setId) S.setId = r.setId;
    const p = pct(r.correct, r.total);
    el.innerHTML = `
      <button class="game-exit gl-back" type="button" data-ph-hub>${ICON('arrow-left', 'icon icon-sm')} ${esc(BANK[r.bank].th)}</button>
      <header class="tq-res-hero"><p class="gl-kicker">${ICON(BANK[r.bank].icon, 'icon icon-sm')} ${esc(BANK[r.bank].th)}${r.kind === 'review' ? ' · ทบทวน' : ''}</p>
        <h1 class="page-title" id="ph-rtitle">${p >= 80 ? 'เยี่ยมมาก!' : p >= 50 ? 'ดีแล้ว ทบทวนอีกนิด' : 'ลองทบทวนอีกรอบนะ'}</h1>
        <div class="tq-score"><b>${r.correct}</b><span>/ ${r.total}</span></div>
        <p class="tq-score-label">${r.exp > 0 ? `ได้ <b>+${r.exp} EXP</b> ในรอบนี้` : 'รอบนี้ไม่ได้ EXP เพิ่ม (รายการเดิมได้ EXP อีกเมื่อผ่านไป 20 ชม.)'}</p></header>
      <div class="gl-actions ph-res-actions">
        ${r.wrongCount ? `<button class="btn btn-primary" type="button" data-ph-review-session="${r.sessionId}">${ICON('rotate-ccw', 'icon icon-sm')} ทบทวนข้อที่ผิด (${r.wrongCount})</button>` : ''}
        ${r.setId ? `<button class="btn btn-secondary" type="button" data-ph-again="${esc(r.setId)}">${ICON('refresh-cw', 'icon icon-sm')} เล่นชุดนี้อีกครั้ง</button>
          <button class="btn btn-secondary" type="button" data-ph-set="${esc(r.setId)}">${ICON('book-open', 'icon icon-sm')} กลับไปหน้าเรียน</button>` : ''}
        <button class="btn btn-secondary" type="button" data-ph-hub>${ICON('library', 'icon icon-sm')} เลือกชุดอื่น</button></div>
      <ol class="ph-results">${r.results.map((x) => `<li class="${x.correct ? 'is-right' : 'is-wrong'}">${ICON(x.correct ? 'circle-check' : 'circle-x', 'icon icon-sm')}
        <div><b lang="en">${esc(x.phrase)}</b> <small>${esc(x.typeTh)}</small><p>${esc(x.th)}</p>
        ${x.correct ? '' : `<p class="ph-res-ans">คำตอบ: <b lang="en">${esc(x.answer)}</b>${x.given ? ` · คุณตอบ: <span lang="en">${esc(x.given)}</span>` : ''}</p>`}
        <p class="ph-res-ex" lang="en">${esc(x.example)}</p></div></li>`).join('')}</ol>`;
    focusTitle('ph-rtitle');
  }

  /* ----------------------------- เหตุการณ์ ----------------------------- */
  document.addEventListener('click', (e) => {
    const t = e.target; if (!t.closest) return;
    let b = t.closest('[data-ph-open]');
    if (b) { openHub(b.dataset.phOpen); return; }
    if (!t.closest('#screen-phrases')) return;
    b = t.closest('[data-ph-say]'); if (b) { say(b.dataset.phSay); return; }
    b = t.closest('[data-ph-nav]'); if (b) { App().navigateTo(b.dataset.phNav); return; }
    b = t.closest('[data-ph-bank]'); if (b) { openHub(b.dataset.phBank); return; }
    if (t.closest('[data-ph-hub]')) { openHub(S.bank); return; }
    b = t.closest('[data-ph-set]'); if (b) { openSet(S.bank, b.dataset.phSet); return; }
    if (t.closest('[data-ph-start]')) { begin(api(`/${S.bank}/sets/${encodeURIComponent(S.setId)}/start`, { method: 'POST', body: {} })); return; }
    if (t.closest('[data-ph-restart]')) { begin(api(`/${S.bank}/sets/${encodeURIComponent(S.setId)}/start`, { method: 'POST', body: { restart: true } })); return; }
    b = t.closest('[data-ph-again]'); if (b) { S.setId = b.dataset.phAgain; begin(api(`/${S.bank}/sets/${encodeURIComponent(S.setId)}/start`, { method: 'POST', body: { restart: true } })); return; }
    if (t.closest('[data-ph-review]')) { begin(api(`/${S.bank}/review`, { method: 'POST', body: {} })); return; }
    b = t.closest('[data-ph-review-session]'); if (b) { begin(api(`/${S.bank}/review`, { method: 'POST', body: { sessionId: Number(b.dataset.phReviewSession) } })); return; }
    if (t.closest('[data-ph-leave]')) { const s = S.ses; if (s && s.setId) openSet(s.bank, s.setId); else openHub(S.bank); return; }
    if (!S.ses) return;
    const q = S.ses.questions[S.i];
    b = t.closest('[data-ph-opt]'); if (b && !S.fb) { submit(q.options[Number(b.dataset.phOpt)]); return; }
    b = t.closest('[data-ph-place]'); if (b && !S.fb) { S.order.push(Number(b.dataset.phPlace)); renderQ(); return; }
    b = t.closest('[data-ph-unplace]'); if (b && !S.fb) { S.order.splice(Number(b.dataset.phUnplace), 1); renderQ(); return; }
    if (t.closest('[data-ph-clear]')) { S.order = []; renderQ(); return; }
    if (t.closest('[data-ph-check-order]')) { submit([...S.order]); return; }
    if (t.closest('[data-ph-next]')) { next(); }
  });
  document.addEventListener('submit', (e) => {
    if (!e.target.matches || !e.target.matches('[data-ph-typeform]')) return;
    e.preventDefault();
    const v = (document.getElementById('ph-typed') || {}).value || '';
    if (!v.trim()) { App().toast('พิมพ์คำตอบก่อน', 'info'); return; }
    S.typed = v; submit(v);
  });

  /** router: #/phrases/<bank>[/<setId>] · #/phrases/session/<id> · #/phrases/result/<id> */
  function open(parts) {
    const [a, b] = parts;
    if (a === 'session' && b) return openSession(b);
    if (a === 'result' && b) return openResult(b);
    if (BANK[a] && b) return openSet(a, decodeURIComponent(b));
    return openHub(BANK[a] ? a : 'collocations');
  }
  window.EQPhrases = { open, _state: () => S };
})();
