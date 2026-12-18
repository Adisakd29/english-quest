/* =====================================================================
   v1.30.0 ฝึกออกเสียงตาม IPA — window.EQIpa
   หน้าจอ (#/ipa · #/ipa/<id เสียง>):
     hub     แผนผัง 40 เสียง (สระสั้น · สระยาว · สระประสม · พยัญชนะ) + ฝึกรวม "เสียงที่คนไทยมักพลาด"
     lesson  วิธีออกเสียง (ไทย) · จุดที่คนไทยมักพลาด · เคล็ดลับ · คำตัวอย่าง · คู่คำเสียงใกล้กัน
     play    ฝึก 4 แบบ: ฟังแยกคู่เสียง · อ่าน IPA เลือกคำ · ดูคำเลือก IPA · พูดตาม (รู้จำเสียงของเบราว์เซอร์)
   - เสียงต้นแบบ = เสียงสังเคราะห์ของอุปกรณ์ (ใช้ร่วมกับหน้า "ฝึกพูด" ผ่าน window.EQSpeak)
   - เฉลยอยู่ฝั่งเซิร์ฟเวอร์ · ไม่ส่งไฟล์เสียง (ส่งเฉพาะข้อความที่เบราว์เซอร์ได้ยิน เพื่อตรวจแล้วทิ้ง)
   ===================================================================== */
(function () {
  const App = () => window.EQApp;
  const SP = () => window.EQSpeak || {};
  const api = (p, o) => App().api(`/ipa${p}`, o);
  const ICON = (id, cls = 'icon') => `<svg class="${cls}" aria-hidden="true"><use href="/assets/icons/icons.svg#${id}"></use></svg>`;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const root = () => document.getElementById('screen-ipa-root');
  const tts = () => Boolean(SP().ttsSupported && SP().ttsSupported());
  const sr = () => Boolean(SP().srSupported && SP().srSupported());
  const say = (t, slow) => { if (SP().say) SP().say(t, slow); };
  const KIND_IC = { pair: 'headphones', read: 'eye', write: 'type', speak: 'mic', mix: 'shuffle' };
  const KIND_HINT = {
    pair: 'ฟังคำ แล้วเลือกว่าได้ยินคำไหนจากคู่ที่เสียงใกล้กัน',
    read: 'อ่านสัญลักษณ์ IPA แล้วเลือกคำที่ตรงกัน',
    write: 'ดูคำ แล้วเลือก IPA ที่ถูกต้อง',
    speak: 'พูดคำที่เห็น เครื่องจะบอกว่าฟังออกเป็นคำนั้นไหม',
    mix: 'รวมทุกแบบ สุ่มจากเสียงที่คนไทยมักพลาด',
  };
  let H = null;          // ข้อมูลหน้า hub
  let P = null;          // รอบฝึกปัจจุบัน
  let busy = false;

  function setHash(p) { const t = `#/ipa${p ? `/${encodeURIComponent(p)}` : ''}`; if (location.hash !== t) history.replaceState(null, '', t); }
  const focusTitle = (id) => requestAnimationFrame(() => { const h = document.getElementById(id); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } window.scrollTo(0, 0); });
  function loading(el) { el.innerHTML = '<div class="gl-loading" role="status"><span class="gl-spin" aria-hidden="true"></span>กำลังโหลด…</div>'; }
  function errorBox(el, err, retry) {
    el.innerHTML = `<div class="gl-empty" role="alert">${ICON('wifi-off', 'icon icon-lg')}<p>${esc((err && err.message) || 'โหลดไม่สำเร็จ')}</p>
      <button class="btn btn-secondary" type="button" data-retry>ลองใหม่</button></div>`;
    el.querySelector('[data-retry]').addEventListener('click', retry);
  }
  const wordBtn = (w, cls = '') => `<button type="button" class="ipa-word ${cls}" data-say="${esc(w.word)}" ${tts() ? '' : 'disabled'} aria-label="ฟังเสียง ${esc(w.word)}">
      <b lang="en">${esc(w.word)}</b><span class="ipa-sym" lang="en">${esc(w.ipa)}</span>${w.th ? `<small>${esc(w.th)}</small>` : ''}</button>`;

  /* ---------------- hub ---------------- */
  async function openHub() {
    if (SP().stopSay) SP().stopSay();
    P = null;
    App().showScreen('screen-ipa');
    setHash(null);
    const el = root();
    loading(el);
    try { H = await api(''); } catch (err) { errorBox(el, err, openHub); return; }
    const done = H.sounds.filter((s) => s.progress.lesson).length;
    const tile = (s) => {
      const best = Math.max(0, ...['pair', 'read', 'write', 'speak'].map((k) => s.progress[k] || 0));
      const state = best >= 80 ? ' is-good' : s.progress.lesson ? ' is-seen' : '';
      return `<li><button type="button" class="ipa-tile${state}" data-sound="${esc(s.id)}" aria-label="เสียง ${esc(s.ipa)}${s.example ? ` เช่น ${esc(s.example.word)}` : ''}${s.trouble ? ' · คนไทยมักพลาด' : ''}${best ? ` · ดีที่สุด ${best}%` : ''}">
        <span class="ipa-tile-sym" lang="en">${esc(s.ipa)}</span>
        <small lang="en">${s.example ? esc(s.example.word) : ''}</small>
        ${s.trouble ? `<i class="ipa-flag" title="คนไทยมักพลาด">${ICON('target', 'icon icon-xs')}</i>` : ''}
        ${best ? `<i class="ipa-best">${best}%</i>` : ''}</button></li>`;
    };
    el.innerHTML = `
      <button class="game-exit gl-back" type="button" data-ipa-learn>${ICON('arrow-left', 'icon icon-sm')} เรียน</button>
      <header class="ipa-hero">
        <p class="gl-kicker">${ICON('audio-lines', 'icon icon-sm')} IPA · Pronunciation</p>
        <h1 class="page-title" id="ipa-hub-title">ฝึกออกเสียงตาม IPA</h1>
        <p class="gl-note">เรียนทีละเสียงพร้อมคำอธิบายภาษาไทย แล้วฝึกฟัง อ่าน IPA และพูดตาม</p>
        <ul class="sp-stats" aria-label="สรุป">
          <li><b>${done}/${H.sounds.length}</b><small>เปิดบทเรียนแล้ว</small></li>
          <li><b>${H.exp.today}/${H.exp.cap}</b><small>EXP วันนี้</small></li>
        </ul>
      </header>
      <button type="button" class="ipa-mix" data-start="trouble" data-kind="mix">
        <span class="ipa-mix-ic">${ICON('target')}</span>
        <span><b>ฝึกเสียงที่คนไทยมักพลาด</b><small>${esc(KIND_HINT.mix)} · ${H.sounds.filter((s) => s.trouble).length} เสียง</small></span>
        ${ICON('chevron-right', 'icon icon-sm')}</button>
      ${H.groups.map((g) => `<section class="ipa-group" aria-labelledby="ipa-g-${esc(g.id)}">
        <h2 id="ipa-g-${esc(g.id)}">${esc(g.th)}</h2>
        <ul class="ipa-grid">${H.sounds.filter((s) => s.group === g.id).map(tile).join('')}</ul></section>`).join('')}
      <p class="ipa-legend">${ICON('target', 'icon icon-xs')} = เสียงที่คนไทยมักพลาด · เปอร์เซ็นต์ = ผลฝึกดีที่สุดของเสียงนั้น</p>
      <p class="sp-disclaimer">${ICON('info', 'icon icon-sm')} ${esc(H.note)} · ตอบถูก ${H.exp.correct} EXP · พูดผ่าน ${H.exp.speak} EXP (สูงสุด ${H.exp.cap} EXP/วัน) · ไม่บันทึกเสียง${tts() ? '' : ' · อุปกรณ์นี้ไม่มีเสียงอ่านภาษาอังกฤษ จึงฝึกฟังไม่ได้'}</p>`;
    focusTitle('ipa-hub-title');
  }

  /* ---------------- lesson ---------------- */
  async function openLesson(id) {
    if (SP().stopSay) SP().stopSay();
    P = null;
    App().showScreen('screen-ipa');
    setHash(id);
    const el = root();
    loading(el);
    let L;
    try { L = await api(`/sound/${encodeURIComponent(id)}`); } catch (err) { errorBox(el, err, () => openLesson(id)); return; }
    const kinds = ['pair', 'read', 'write', 'speak'];
    const why = (k) => {
      if (!L.kinds[k]) return 'คลังคำยังมีคู่คำ/คำตัวอย่างของเสียงนี้ไม่พอ';
      if (k === 'pair' && !tts()) return 'อุปกรณ์นี้ไม่มีเสียงอ่านภาษาอังกฤษ';
      if (k === 'speak' && !sr()) return 'เบราว์เซอร์นี้ไม่รองรับการรู้จำเสียง (ลอง Chrome / Edge / Safari)';
      return '';
    };
    const first = L.examples[0];
    el.innerHTML = `
      <button class="game-exit gl-back" type="button" data-ipa-hub>${ICON('arrow-left', 'icon icon-sm')} แผนผังเสียง</button>
      <header class="ipa-lesson-head">
        <button type="button" class="ipa-big" ${first && tts() ? `data-say="${esc(first.word)}"` : 'disabled'} aria-label="ฟังตัวอย่างเสียง ${esc(L.ipa)}${first ? ` คำว่า ${esc(first.word)}` : ''}">
          <span lang="en">/${esc(L.ipa)}/</span>${tts() && first ? ICON('volume-2', 'icon icon-sm') : ''}</button>
        <div>
          <p class="gl-kicker">${esc(L.groupTh)}${L.trouble ? ` · <span class="ipa-tag">${ICON('target', 'icon icon-xs')} คนไทยมักพลาด</span>` : ''}</p>
          <h1 class="page-title" id="ipa-lesson-title">เสียง <span lang="en">/${esc(L.ipa)}/</span></h1>
          ${first ? `<p class="gl-note">เช่น <b lang="en">${esc(first.word)}</b> <span class="ipa-sym" lang="en">${esc(first.ipa)}</span></p>` : ''}
        </div>
      </header>
      <div class="ipa-explain">
        <section><h2>${ICON('mic', 'icon icon-sm')} วิธีออกเสียง</h2><p>${esc(L.howTh)}</p></section>
        <section class="is-warn"><h2>${ICON('triangle-alert', 'icon icon-sm')} คนไทยมักพลาด</h2><p>${esc(L.mistakeTh)}</p></section>
        <section class="is-tip"><h2>${ICON('lightbulb', 'icon icon-sm')} เคล็ดลับ</h2><p>${esc(L.tipTh)}</p></section>
      </div>
      <section class="ipa-block" aria-labelledby="ipa-ex-h"><h2 id="ipa-ex-h">คำตัวอย่าง <small>${tts() ? 'แตะเพื่อฟัง' : ''}</small></h2>
        <div class="ipa-words">${L.examples.map((w) => wordBtn(w)).join('')}</div></section>
      ${L.pairs.length ? `<section class="ipa-block" aria-labelledby="ipa-pr-h"><h2 id="ipa-pr-h">คู่คำเสียงใกล้กัน <small>ต่างกันแค่เสียงเดียว</small></h2>
        <ul class="ipa-pairs">${L.pairs.map((p) => `<li><span class="ipa-contrast" lang="en">${esc(p.contrast.join(' – '))}</span>${wordBtn(p.a)}<span class="ipa-vs" aria-hidden="true">/</span>${wordBtn(p.b)}</li>`).join('')}</ul></section>` : ''}
      ${L.confuse.length ? `<p class="ipa-confuse">มักสับสนกับ ${L.confuse.map((c) => `<button type="button" class="ipa-chip" data-sound="${esc(c.id)}" lang="en">/${esc(c.ipa)}/</button>`).join(' ')}</p>` : ''}
      <section class="ipa-block" aria-labelledby="ipa-act-h"><h2 id="ipa-act-h">ฝึกเสียงนี้</h2>
        <div class="ipa-acts">${kinds.map((k) => { const w = why(k); return `<button type="button" class="ipa-act" data-start="${esc(L.id)}" data-kind="${k}" ${w ? 'disabled' : ''}>
          ${ICON(KIND_IC[k], 'icon')}<b>${esc(L.kindsTh[k])}</b><small>${esc(w || KIND_HINT[k])}</small></button>`; }).join('')}</div></section>`;
    focusTitle('ipa-lesson-title');
  }

  /* ---------------- play ---------------- */
  async function start(scope, kind) {
    if (busy) return;
    busy = true;
    const el = root();
    loading(el);
    try {
      const d = await api('/session', { method: 'POST', body: { sound: scope, kind, speak: sr() } });
      P = { ...d, at: 0, results: [], gained: 0, back: scope };
      renderQ();
    } catch (err) {
      App().toast((err && err.message) || 'เริ่มไม่สำเร็จ', 'error');
      if (scope === 'trouble') openHub(); else openLesson(scope);
    } finally { busy = false; }
  }

  function head() {
    const n = P.results.filter((r) => r && r.correct).length;
    return `<div class="ipa-play-head">
      <button class="game-exit" type="button" data-ipa-quit aria-label="ออกจากการฝึก">${ICON('x', 'icon icon-sm')}</button>
      <div class="home-progress ipa-prog" role="progressbar" aria-label="ความคืบหน้า" aria-valuemin="0" aria-valuemax="${P.total}" aria-valuenow="${P.at}"><span style="width:${Math.round((P.at / P.total) * 100)}%"></span></div>
      <span class="ipa-count">${P.at + 1}/${P.total} · ถูก ${n}</span></div>`;
  }

  function renderQ() {
    const q = P.questions[P.at];
    const el = root();
    P.answered = false;
    const kindTh = { pair: 'ฟังแล้วเลือกคำที่ได้ยิน', read: 'อ่าน IPA แล้วเลือกคำ', write: 'เลือก IPA ที่ถูกต้อง', speak: 'พูดคำนี้' }[q.kind];
    let body = '';
    if (q.kind === 'pair') {
      body = `<div class="ipa-q-main">
          <button type="button" class="ipa-listen" data-play aria-label="ฟังอีกครั้ง">${ICON('volume-2')}<span>ฟัง</span></button>
          <button type="button" class="btn btn-secondary btn-sm" data-play-slow>${ICON('snail', 'icon icon-sm')} ช้า</button>
          <p class="gl-note">คู่เสียง <span lang="en">${esc(q.contrast.join(' – '))}</span></p></div>
        <div class="ipa-opts is-two" role="group" aria-label="ตัวเลือก">${q.options.map((o) => `<button type="button" class="ipa-opt" data-key="${o.key}" lang="en">${esc(o.text)}</button>`).join('')}</div>`;
    } else if (q.kind === 'read') {
      body = `<div class="ipa-q-main"><p class="ipa-show" lang="en">${esc(q.ipa)}</p></div>
        <div class="ipa-opts" role="group" aria-label="ตัวเลือก">${q.options.map((o) => `<button type="button" class="ipa-opt" data-key="${o.key}" lang="en">${esc(o.text)}</button>`).join('')}</div>`;
    } else if (q.kind === 'write') {
      body = `<div class="ipa-q-main"><p class="ipa-show is-word" lang="en">${esc(q.word)}</p><p class="gl-note">${esc(q.th)}</p></div>
        <div class="ipa-opts is-ipa" role="group" aria-label="ตัวเลือก">${q.options.map((o) => `<button type="button" class="ipa-opt" data-key="${o.key}" lang="en">${esc(o.text)}</button>`).join('')}</div>`;
    } else {
      body = `<div class="ipa-q-main">
          <p class="ipa-show is-word" lang="en">${esc(q.word)}</p><p class="ipa-sym is-lg" lang="en">${esc(q.ipa)}</p><p class="gl-note">${esc(q.th)}</p>
          <div class="ipa-speak-row">
            <button type="button" class="btn btn-secondary btn-sm" data-play ${tts() ? '' : 'disabled'}>${ICON('volume-2', 'icon icon-sm')} ฟังต้นแบบ</button>
            <button type="button" class="btn btn-secondary btn-sm" data-play-slow ${tts() ? '' : 'disabled'}>${ICON('snail', 'icon icon-sm')} ช้า</button>
          </div>
          <button type="button" class="ipa-mic" data-mic aria-label="กดแล้วพูดคำ ${esc(q.word)}">${ICON('mic')}<span>กดแล้วพูด</span></button>
          <p class="ipa-heard" id="ipa-heard" aria-live="polite">เหลือ ${q.tries} ครั้ง</p>
          <button type="button" class="btn btn-secondary btn-sm ipa-skip" data-skip>ข้ามข้อนี้</button></div>`;
    }
    el.innerHTML = `${head()}
      <div class="ipa-q" data-kind="${q.kind}">
        <p class="gl-kicker">${ICON(KIND_IC[q.kind], 'icon icon-sm')} ${esc(kindTh)} · เสียง <span lang="en">/${esc(q.soundIpa)}/</span></p>
        <h1 class="sr-only" id="ipa-q-title">ข้อ ${P.at + 1} ${esc(kindTh)}</h1>
        ${body}
        <div class="ipa-fb" id="ipa-fb" aria-live="polite"></div>
      </div>`;
    focusTitle('ipa-q-title');
    if (q.kind === 'pair' && tts()) setTimeout(() => { if (P && P.questions[P.at] === q) say(q.say); }, 350);
  }

  function showFeedback(r, q) {
    const fb = document.getElementById('ipa-fb');
    if (!fb) return;
    const words = [];
    if (r.reveal) {
      if (r.reveal.words) words.push(...r.reveal.words);
      else { if (r.reveal.target) words.push(r.reveal.target); if (r.reveal.partner) words.push(r.reveal.partner); }
    }
    let msg;
    if (q.kind === 'speak') {
      if (r.correct) msg = `ผ่าน! เครื่องฟังออกเป็น "${esc(r.heard || q.word)}"`;
      else if (r.heardPartner) msg = `เครื่องได้ยินเป็นคำว่า <b lang="en">${esc(r.partner)}</b> — ลองเน้นเสียง /${esc(q.soundIpa)}/ ให้ชัดขึ้น`;
      else msg = r.heard ? `เครื่องได้ยินเป็น "${esc(r.heard)}"` : 'ข้ามข้อนี้';
    } else msg = r.correct ? 'ถูกต้อง!' : 'ยังไม่ถูก';
    fb.className = `ipa-fb ${r.correct ? 'is-ok' : 'is-bad'}`;
    fb.innerHTML = `<p class="ipa-fb-msg">${ICON(r.correct ? 'check' : 'x', 'icon icon-sm')} ${msg}${r.exp && r.exp.gained ? ` <span class="ipa-exp">+${r.exp.gained} EXP</span>` : ''}</p>
      ${words.length ? `<div class="ipa-words is-compact">${words.map((w) => wordBtn(w, w.word === (r.reveal.target && (r.reveal.target.word || r.reveal.target)) ? 'is-target' : '')).join('')}</div>` : ''}
      <button type="button" class="btn btn-primary" data-next data-autofocus>${P.at + 1 >= P.total ? 'ดูผล' : 'ข้อต่อไป'} ${ICON('chevron-right', 'icon icon-sm')}</button>`;
    const nx = fb.querySelector('[data-next]');
    if (nx) nx.focus({ preventScroll: true });
    fb.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  async function send(payload) {
    const q = P.questions[P.at];
    busy = true;
    try {
      const r = await api(`/session/${P.id}/answer`, { method: 'POST', body: { i: q.i, ...payload } });
      if (r.exp) { P.gained += r.exp.gained || 0; if (r.exp.levelInfo && App().applyLevelInfo) App().applyLevelInfo(r.exp.levelInfo, r.exp.leveledUp); }
      return r;
    } finally { busy = false; }
  }

  async function choose(key) {
    if (busy || P.answered) return;
    const q = P.questions[P.at];
    let r;
    try { r = await send({ key }); } catch (err) { App().toast((err && err.message) || 'ส่งคำตอบไม่สำเร็จ', 'error'); return; }
    P.answered = true;
    P.results[P.at] = r;
    root().querySelectorAll('.ipa-opt').forEach((b) => {
      b.disabled = true;
      if (b.dataset.key === r.answerKey) b.classList.add('is-right');
      else if (b.dataset.key === key) b.classList.add('is-wrong');
    });
    showFeedback(r, q);
    const t = r.reveal && r.reveal.target;
    if (tts() && t) say(t.word || t);
  }

  async function mic() {
    if (busy || P.answered) return;
    const q = P.questions[P.at];
    const heard = document.getElementById('ipa-heard');
    const ok = await SP().consent();
    if (ok !== true) { if (heard) heard.textContent = 'ไม่ได้ใช้ไมโครโฟน — กด "ข้ามข้อนี้" เพื่อไปต่อ'; return; }
    const btn = root().querySelector('[data-mic]');
    if (btn) btn.classList.add('is-rec');
    if (heard) heard.textContent = 'กำลังฟัง… พูดได้เลย';
    let alts;
    try {
      alts = await SP().listen((t) => { if (heard && t) heard.textContent = `ได้ยิน: ${t}`; });
    } catch (e) {
      if (btn) btn.classList.remove('is-rec');
      if (heard) heard.textContent = (SP().MIC_ERR || {})[e.code] || 'ใช้ไมโครโฟนไม่สำเร็จ ลองอีกครั้ง';
      return;
    }
    if (btn) btn.classList.remove('is-rec');
    let r;
    try { r = await send({ transcripts: alts }); } catch (err) { App().toast((err && err.message) || 'ส่งไม่สำเร็จ', 'error'); return; }
    if (!r.done) {
      if (heard) {
        heard.innerHTML = r.heardPartner
          ? `เครื่องได้ยินเป็น <b lang="en">${esc(r.partner)}</b> — ลองอีกครั้ง (เหลือ ${r.triesLeft} ครั้ง)`
          : `เครื่องได้ยินเป็น "${esc(r.heard)}" — ลองอีกครั้ง (เหลือ ${r.triesLeft} ครั้ง)`;
      }
      return;
    }
    finishSpeak(r, q);
  }
  function finishSpeak(r, q) {
    P.answered = true;
    P.results[P.at] = r;
    root().querySelectorAll('[data-mic],[data-skip]').forEach((b) => { b.disabled = true; });
    const heard = document.getElementById('ipa-heard');
    if (heard) heard.textContent = '';
    showFeedback(r, q);
  }
  async function skip() {
    if (busy || P.answered) return;
    const q = P.questions[P.at];
    let r;
    try { r = await send({ skip: true }); } catch (err) { App().toast((err && err.message) || 'ส่งไม่สำเร็จ', 'error'); return; }
    finishSpeak(r, q);
  }

  function next() {
    if (SP().stopSay) SP().stopSay();
    P.at += 1;
    if (P.at >= P.total) { renderEnd(); return; }
    renderQ();
  }

  function renderEnd() {
    const n = P.results.filter((r) => r && r.correct).length;
    const pct = Math.round((n / P.total) * 100);
    const missed = P.results.filter((r) => r && !r.correct && r.reveal && r.reveal.target).map((r) => r.reveal.target);
    root().innerHTML = `
      <div class="ipa-end">
        <p class="gl-kicker">${ICON('sparkles', 'icon icon-sm')} จบรอบฝึก</p>
        <h1 class="page-title" id="ipa-end-title">ถูก ${n} จาก ${P.total} ข้อ</h1>
        <p class="ipa-end-pct">${pct}%</p>
        <p class="gl-note">${P.gained ? `ได้ +${P.gained} EXP` : 'รอบนี้ไม่ได้ EXP เพิ่ม (ตอบไม่ถูก หรือครบเพดานวันนี้แล้ว)'}</p>
        ${missed.length ? `<section class="ipa-block"><h2>ทบทวนคำที่พลาด</h2><div class="ipa-words">${missed.map((w) => wordBtn(w)).join('')}</div></section>` : ''}
        <div class="gl-actions">
          <button class="btn btn-primary" type="button" data-again>${ICON('refresh-cw', 'icon icon-sm')} ฝึกอีกรอบ</button>
          <button class="btn btn-secondary" type="button" data-ipa-back>${P.back === 'trouble' ? 'กลับแผนผังเสียง' : 'กลับบทเรียนเสียงนี้'}</button>
        </div>
      </div>`;
    focusTitle('ipa-end-title');
  }

  function quit() {
    if (!P) return;
    const back = P.back;
    if (SP().stopSay) SP().stopSay();
    P = null;
    if (back === 'trouble') openHub(); else openLesson(back);
  }

  /* ---------------- events ---------------- */
  document.addEventListener('click', (e) => {
    const el = root();
    if (!el || !el.contains(e.target)) return;
    const t = e.target;
    const sb = t.closest('[data-say]');
    if (sb && !sb.disabled) { say(sb.dataset.say); return; }
    if (t.closest('[data-ipa-learn]')) { App().navigateTo('learn'); return; }
    if (t.closest('[data-ipa-hub]')) { openHub(); return; }
    const snd = t.closest('[data-sound]');
    if (snd) { openLesson(snd.dataset.sound); return; }
    const st = t.closest('[data-start]');
    if (st && !st.disabled) { start(st.dataset.start, st.dataset.kind); return; }
    if (!P) return;
    const q = P.questions[P.at];
    if (t.closest('[data-play]')) { say(q.kind === 'pair' ? q.say : q.word); return; }
    if (t.closest('[data-play-slow]')) { say(q.kind === 'pair' ? q.say : q.word, true); return; }
    const op = t.closest('.ipa-opt');
    if (op && !op.disabled) { choose(op.dataset.key); return; }
    if (t.closest('[data-mic]')) { mic(); return; }
    if (t.closest('[data-skip]')) { skip(); return; }
    if (t.closest('[data-next]')) { next(); return; }
    if (t.closest('[data-again]')) { const { back, kind } = P; start(back, kind); return; }
    if (t.closest('[data-ipa-back]') || t.closest('[data-ipa-quit]')) quit();
  });
  // ตัวเลข 1–5 เลือกคำตอบ · Enter = ข้อต่อไป
  document.addEventListener('keydown', (e) => {
    if (!P || e.altKey || e.ctrlKey || e.metaKey) return;
    const sc = document.getElementById('screen-ipa');
    if (!sc || sc.classList.contains('hidden') || document.querySelector('.modal-overlay')) return;
    if (/^[1-5]$/.test(e.key) && !P.answered) {
      const b = root().querySelectorAll('.ipa-opt')[Number(e.key) - 1];
      if (b && !b.disabled) { e.preventDefault(); choose(b.dataset.key); }
    }
  });
  window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#/ipa') && SP().stopSay && P) SP().stopSay(); });

  function open(param) {
    if (param && param !== 'hub') openLesson(decodeURIComponent(param)); else openHub();
  }
  window.EQIpa = { open, _state: () => P };
}());
