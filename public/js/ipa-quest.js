/* =====================================================================
   v1.34.0 IPA Quest 2.0 — window.EQIpaQuest (แทนหน้า "ฝึกออกเสียงตาม IPA" เดิม · เส้นทาง #/ipa)
   ไฟล์นี้: แกนกลาง (เสียง · API · เส้นทาง) · Dashboard · Learning Path · ตัวเล่นบทเรียน 7 ขั้น · แบบฝึก 12+ แบบ · หน้าผลลัพธ์
   ipa-quest-lab.js: IPA Library (ตาราง IPA) · Listening/Speaking Lab · Arena · Decoder · Review · Mastery · Achievements
   หลักการ
   - เฉลยอยู่ที่เซิร์ฟเวอร์ · ทุกข้อความจากเซิร์ฟเวอร์ผ่าน esc()
   - ไม่ส่งสัญลักษณ์ IPA ให้ TTS อ่าน: TTS อ่านเฉพาะคำ/ประโยค · เสียงเดี่ยวใช้ไฟล์ที่ผู้ดูแลอนุมัติแล้วเท่านั้น
   - ขอไมโครโฟนเมื่อกด "อัดเสียง" เท่านั้น · เสียงที่อัดอยู่ในหน่วยความจำของเครื่อง (ไม่อัปโหลด เว้นแต่กด "ส่งประเมิน" เมื่อผู้ดูแลเปิดระบบ)
   ===================================================================== */
(function () {
  'use strict';
  const App = () => window.EQApp;
  const api = (p, o) => App().api(`/ipa-quest${p}`, o);
  const ICON = (id, cls = 'icon') => `<svg class="${cls}" aria-hidden="true"><use href="/assets/icons/icons.svg#${id}"></use></svg>`;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const root = () => document.getElementById('screen-ipa-root');
  const b64 = (s) => { try { return decodeURIComponent(escape(atob(s))); } catch (_) { return ''; } };

  /* ---------------------------------------------------------------- เสียง */
  const S = { accent: 'us', speed: 1 };
  const ttsOk = () => 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
  function voiceFor(accent) {
    const vs = (window.speechSynthesis.getVoices && window.speechSynthesis.getVoices()) || [];
    const want = accent === 'gb' ? /^en[-_]GB/i : /^en[-_]US/i;
    return vs.find((v) => want.test(v.lang)) || null;
  }
  let audioEl = null;
  function stopAll() { if (ttsOk()) window.speechSynthesis.cancel(); if (audioEl) { audioEl.pause(); audioEl = null; } }
  /** อ่านคำ/ประโยค (ห้ามส่ง IPA) · accent ของข้อ (ถ้ามี) มาก่อนสำเนียงที่เลือก */
  function sayText(text, { accent, rate } = {}) {
    stopAll();
    if (!ttsOk() || !text) return false;
    const a = accent || S.accent;
    const u = new SpeechSynthesisUtterance(String(text));
    const v = voiceFor(a);
    if (v) u.voice = v;
    u.lang = v ? v.lang : (a === 'gb' ? 'en-GB' : 'en-US');
    u.rate = 0.9 * (rate || S.speed);
    if (window.EQAudio) { window.EQAudio.duck(true); u.onend = () => window.EQAudio.duck(false); u.onerror = u.onend; }
    window.speechSynthesis.speak(u);
    return true;
  }
  /** เสียงเดี่ยวจากไฟล์ที่อนุมัติแล้ว */
  function playSound(id, accent, rate) {
    stopAll();
    audioEl = new Audio(`/audio/ipa/${encodeURIComponent(accent || S.accent)}/${encodeURIComponent(id)}.mp3`);
    audioEl.playbackRate = rate || S.speed;
    audioEl.preservesPitch = true;
    audioEl.play().catch(() => App().toast('เล่นเสียงไม่ได้', 'error'));
  }
  const hasVoice = () => ttsOk();
  const voiceWarn = () => (ttsOk() ? '' : `<p class="iq-warn" role="note">${ICON('volume-x', 'icon icon-sm')} อุปกรณ์นี้ไม่มีเสียงอ่านภาษาอังกฤษ — ข้อฟังเสียงจะถูกแทนด้วยข้ออ่าน IPA</p>`);
  const speedBar = () => `<div class="iq-speed" role="radiogroup" aria-label="ความเร็วเสียง">${[0.75, 1, 1.25].map((r) => `<button type="button" role="radio" aria-checked="${S.speed === r}" class="${S.speed === r ? 'is-on' : ''}" data-iq-speed="${r}">${r}x</button>`).join('')}</div>`;

  /* ---------------------------------------------------------------- ส่วนประกอบ */
  const sym = (t, cls = '') => `<span class="iq-ipa ${cls}" lang="en-fonipa">${esc(t)}</span>`;
  const STATUS = { not_started: ['ยังไม่เริ่ม', 'circle'], learning: ['กำลังเรียน', 'book-open'], practicing: ['กำลังฝึก', 'target'], mastered: ['เชี่ยวชาญ', 'badge-check'], review: ['ต้องทบทวน', 'rotate-ccw'] };
  const stars = (n, max = 3) => `<span class="iq-stars" aria-label="${n} ดาว จาก ${max}">${Array.from({ length: max }, (_, i) => `<svg class="iq-star${i < n ? ' is-on' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.5 1.3 6.6L12 17.2l-5.9 3.3 1.3-6.6-4.9-4.5 6.6-.8z"/></svg>`).join('')}</span>`;
  const pct = (v) => (v === null || v === undefined ? '—' : `${v}%`);
  function loading(el) { el.innerHTML = '<div class="gl-loading" role="status"><span class="gl-spin" aria-hidden="true"></span>กำลังโหลด…</div>'; }
  function errorBox(el, err, retry) {
    el.innerHTML = `<div class="gl-empty" role="alert">${ICON('wifi-off', 'icon icon-lg')}<p>${esc((err && err.message) || 'โหลดไม่สำเร็จ')}</p><button class="btn btn-secondary" type="button" data-retry>ลองใหม่</button></div>`;
    el.querySelector('[data-retry]').addEventListener('click', retry);
  }
  const focusTitle = (id) => requestAnimationFrame(() => { const h = document.getElementById(id); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } window.scrollTo(0, 0); });
  function setHash(p) { const t = `#/ipa${p ? `/${p}` : ''}`; if (location.hash !== t) history.replaceState(null, '', t); }
  const topbar = (title, back = 'home', extra = '') => `<div class="iq-top"><button type="button" class="game-exit" data-iq-go="${back}">${ICON('arrow-left', 'icon icon-sm')} ${back === 'home' ? 'IPA Quest' : 'กลับ'}</button>
    <h1 class="iq-title" id="iq-title">${title}</h1>${extra}</div>`;
  const accentSwitch = () => `<div class="iq-accent" role="radiogroup" aria-label="สำเนียง">${[['us', 'อเมริกัน', 'US'], ['gb', 'บริติช', 'UK']].map(([a, th, tag]) => `<button type="button" role="radio" aria-checked="${S.accent === a}" class="${S.accent === a ? 'is-on' : ''}" data-iq-accent="${a}"><b>${tag}</b> ${th}</button>`).join('')}</div>`;

  /* ---------------------------------------------------------------- Dashboard */
  const MENUS = [
    ['path', 'map', 'Learning Path', 'เส้นทาง 10 บท 114 ด่าน'], ['library', 'library', 'IPA Library', 'ตาราง IPA แตะฟังทุกเสียง'],
    ['listening', 'headphones', 'Listening Lab', 'ฝึกแยกเสียงด้วยหู'], ['speaking', 'mic', 'Speaking Lab', 'อัดเสียงตัวเองฟังเทียบ'],
    ['arena', 'swords', 'Minimal Pair Arena', 'ประลองคู่เสียงใกล้กัน'], ['decoder', 'scan-face', 'IPA Decoder', 'ถอดรหัส IPA เป็นคำ'],
    ['challenge', 'calendar-check', 'Daily Challenge', 'ภารกิจรายวัน/รายสัปดาห์'], ['review', 'rotate-ccw', 'Weak Sound Review', 'ทบทวนเสียงที่พลาดบ่อย'],
    ['mastery', 'chart-column', 'Mastery Dashboard', 'ความเชี่ยวชาญแยกทักษะ'], ['achievements', 'trophy', 'Achievements', 'ความสำเร็จ · ฉายา · กรอบ'],
  ];
  let D = null;
  async function openHome() {
    stopAll(); R = null;
    App().showScreen('screen-ipa'); setHash(null);
    const el = root(); loading(el);
    try { D = await api(''); } catch (err) { errorBox(el, err, openHome); return; }
    S.accent = D.settings.accent; S.speed = D.settings.speed;
    const t = D.totals; const c = D.continue;
    const sk = D.skills;
    el.innerHTML = `
      <div class="iq-hero">
        <div class="iq-hero-text"><p class="iq-kicker">${ICON('sparkles', 'icon icon-sm')} Pronunciation Learning System</p>
          <h1 class="iq-title is-hero" id="iq-title">IPA Quest</h1>
          <p class="iq-sub">เรียนเสียงภาษาอังกฤษทีละเสียง อ่าน IPA ได้จริง ฟังแยกเสียงออก แล้วฝึกพูดตาม</p></div>
        <div class="iq-hero-set">${accentSwitch()}${speedBar()}</div>
      </div>
      <div class="iq-stats">
        <div class="iq-stat"><b>${t.cleared}<small>/${t.levels}</small></b><span>ด่านที่ผ่าน</span></div>
        <div class="iq-stat"><b>${t.stars}<small>/${t.levels * 3}</small></b><span>ดาว</span></div>
        <div class="iq-stat"><b>${(D.counts.mastered || 0)}</b><span>เสียงที่เชี่ยวชาญ</span></div>
        <div class="iq-stat"><b>${D.expTotal}</b><span>EXP จาก IPA Quest</span></div>
      </div>
      ${t.inReview ? `<p class="iq-note">${ICON('shield-check', 'icon icon-sm')} มี ${t.inReview} ด่านที่รอผู้ดูแลตรวจเนื้อหาก่อนเปิดให้เล่น</p>` : ''}
      ${c ? `<button type="button" class="iq-continue" data-iq-continue>
          <span class="iq-continue-ic">${ICON(c.kind === 'resume' ? 'circle-play' : 'play', 'icon')}</span>
          <span><small>${c.kind === 'resume' ? 'เล่นต่อจากที่ค้างไว้' : 'ด่านถัดไป'}</small><b lang="en">${esc(c.title)}</b>${c.titleTh ? `<em>${esc(c.titleTh)}</em>` : ''}</span>
          ${ICON('chevron-right', 'icon')}</button>` : `<p class="iq-note">ยังไม่มีด่านที่เปิดให้เล่นในตอนนี้</p>`}
      <div class="iq-skills" aria-label="ทักษะ">
        ${[['knowledge', 'ความรู้ IPA', sk.knowledge, `${sk.knowledgeSeen} ข้อ`], ['listening', 'การฟัง', sk.listening, `${sk.listeningSeen} ข้อ`],
    ['speaking', 'การพูด', sk.speaking, sk.speakingAssessed ? `ประเมิน ${sk.speakingAssessed} ครั้ง` : 'ยังไม่ได้ประเมิน']].map(([k, n, v, sub]) => `
          <div class="iq-skill is-${k}"><span>${n}</span><div class="iq-bar"><i style="width:${v || 0}%"></i></div><b>${k === 'speaking' && v === null ? 'ยังไม่ได้ประเมิน' : pct(v)}</b><small>${esc(sub)}</small></div>`).join('')}
      </div>
      <div class="iq-challenges">
        <button type="button" class="iq-chal${D.daily.done ? ' is-done' : ''}" data-iq-start="daily">${ICON('calendar-check', 'icon')}<span><b>Daily Challenge</b><small>${D.daily.done ? `ทำแล้ววันนี้ · ${D.daily.pct}%` : '10 ข้อจากเสียงที่เรียนแล้ว · +EXP'}</small></span></button>
        <button type="button" class="iq-chal${D.weekly.done ? ' is-done' : ''}" data-iq-start="weekly">${ICON('calendar-days', 'icon')}<span><b>Weekly Challenge</b><small>${D.weekly.done ? `ทำแล้วสัปดาห์นี้ · ${D.weekly.pct}%` : '20 ข้อ รวมทุกทักษะ · +EXP'}</small></span></button>
        ${D.due ? `<button type="button" class="iq-chal is-due" data-iq-go="review">${ICON('rotate-ccw', 'icon')}<span><b>ถึงเวลาทบทวน ${D.due} เสียง</b><small>ทบทวนตามรอบ 1/3/7/14/30 วัน</small></span></button>` : ''}
      </div>
      <nav class="iq-menu" aria-label="เมนู IPA Quest">
        ${MENUS.map(([id, ic, n, sub]) => `<button type="button" class="iq-menu-btn" data-iq-go="${id}"><span class="iq-menu-ic">${ICON(ic, 'icon')}</span><b lang="en">${n}</b><small>${sub}</small></button>`).join('')}
      </nav>
      <section class="iq-chapters"><h2>บทเรียน</h2><div class="iq-ch-strip">
        ${D.chapters.map((ch) => `<button type="button" class="iq-ch-chip" style="--ch:${esc(ch.color)}" data-iq-go="path" data-ch="${ch.n}" ${ch.unlocked ? '' : 'aria-disabled="true"'}>
          <i>${ch.n}</i><span lang="en">${esc(ch.title)}</span><small>${ch.cleared}/${ch.total} · ${ICON('star', 'icon icon-xs')} ${ch.stars}</small>${ch.unlocked ? '' : ICON('lock', 'icon icon-xs')}</button>`).join('')}
      </div></section>`;
    focusTitle('iq-title');
  }

  /* ---------------------------------------------------------------- Learning Path */
  let P = null;
  async function openPath(ch) {
    stopAll(); R = null;
    App().showScreen('screen-ipa'); setHash('path');
    const el = root(); loading(el);
    try { P = await api('/path'); } catch (err) { errorBox(el, err, () => openPath(ch)); return; }
    const node = (l, i) => {
      const lab = l.symbol ? sym(`/${l.symbol}/`) : l.pair ? sym(`/${l.pair[0]}/ /${l.pair[1]}/`) : `<span>${l.n}</span>`;
      const st = { review: ['shield-check', 'รอตรวจเนื้อหา'], locked: ['lock', 'ล็อกอยู่'], open: ['play', 'เล่นได้'], cleared: ['check', 'ผ่านแล้ว'] }[l.state];
      return `<li class="iq-node is-${l.state}${i % 2 ? ' is-alt' : ''}"><button type="button" ${l.state === 'open' || l.state === 'cleared' ? `data-iq-level="${esc(l.id)}"` : 'aria-disabled="true"'}
          aria-label="ด่าน ${l.n}: ${esc(l.title)} · ${st[1]}${l.stars ? ` · ${l.stars} ดาว` : ''}">
        <span class="iq-node-ball">${l.state === 'locked' || l.state === 'review' ? ICON(st[0], 'icon') : lab}</span>
        <span class="iq-node-text"><b lang="en">${esc(l.title)}</b><small>${esc(l.titleTh)}${l.state === 'review' ? ' · รอตรวจเนื้อหา' : ''}</small>${l.stars || l.state === 'cleared' ? stars(l.stars) : ''}${l.best !== null && l.best !== undefined ? `<em>ดีสุด ${l.best}%</em>` : ''}</span>
      </button></li>`;
    };
    el.innerHTML = `${topbar('Learning Path', 'home', accentSwitch())}
      <p class="iq-sub">ได้อย่างน้อย 1 ดาว (80% ขึ้นไป) เพื่อปลดล็อกด่านถัดไป · 90% = 2 ดาว · 100% = 3 ดาว</p>
      ${P.chapters.map((c) => `<section class="iq-chapter${c.unlocked ? '' : ' is-locked'}" style="--ch:${esc(c.color)}" id="iq-ch-${c.n}">
        <header><i class="iq-ch-num">${c.n}</i><div><h2 lang="en">${esc(c.title)}</h2><p>${esc(c.titleTh)} · ผ่าน ${c.cleared}/${c.levels.length} · ${ICON('star', 'icon icon-xs')} ${c.stars}/${c.maxStars}</p></div></header>
        <ol class="iq-path">${c.levels.map(node).join('')}</ol></section>`).join('')}`;
    focusTitle('iq-title');
    if (ch) requestAnimationFrame(() => { const s = document.getElementById(`iq-ch-${ch}`); if (s) s.scrollIntoView({ block: 'start' }); });
  }

  /* ---------------------------------------------------------------- ตัวเล่นรอบ */
  let R = null;   // { run, content, at:{practice,quiz,speak}, last }
  const STEPS = [['learn', 'Learn'], ['articulation', 'Articulation'], ['listen', 'Listen'], ['practice', 'Mini Practice'], ['speak', 'Speak'], ['quiz', 'Final Quiz'], ['result', 'Result']];
  const SOUNDLESS = (c) => !(c && (c.sound || c.contrast));
  const caps = () => ({ tts: hasVoice() });
  async function startLevel(id) {
    stopAll();
    App().showScreen('screen-ipa');
    const el = root(); loading(el);
    let run;
    try { run = await api(`/lesson/${encodeURIComponent(id)}`, { method: 'POST', body: caps() }); } catch (err) { errorBox(el, err, () => startLevel(id)); return; }
    begin(run);
    if (run.resumed) App().toast('เล่นต่อจากที่ค้างไว้', 'info');
  }
  async function startMode(mode, body = {}) {
    stopAll();
    App().showScreen('screen-ipa');
    const el = root(); loading(el);
    let run;
    try { run = await api(`/practice/${mode}`, { method: 'POST', body: { ...body, ...caps() } }); } catch (err) {
      el.innerHTML = `${topbar('IPA Quest')}<div class="gl-empty" role="alert">${ICON('info', 'icon icon-lg')}<p>${esc(err.message)}</p><button class="btn btn-secondary" type="button" data-iq-go="home">กลับ</button></div>`; return;
    }
    begin(run);
  }
  async function resumeRun(id) {
    const el = root(); loading(el);
    let run; try { run = await api(`/run/${id}`); } catch (err) { errorBox(el, err, openHome); return; }
    begin(run);
  }
  function begin(run) {
    const first = (list) => { const i = list.findIndex((q) => !q.answered); return i < 0 ? list.length : i; };
    R = { run, content: run.content || null, at: { practice: first(run.practice), quiz: first(run.quiz), speak: 0 }, last: null, level: run.level || null };
    setHash(`run/${run.id}`);
    render();
  }
  const MODE_TITLE = { daily: 'Daily Challenge', weekly: 'Weekly Challenge', review: 'Weak Sound Review', arena: 'Minimal Pair Arena', decoder: 'IPA Decoder', listening: 'Listening Lab' };
  function stepBar() {
    if (R.run.mode !== 'lesson') return '';
    const cur = STEPS.findIndex(([k]) => k === R.run.stage);
    return `<ol class="iq-steps" aria-label="ขั้นของบทเรียน">${STEPS.map(([k, n], i) => `<li class="${i < cur ? 'is-done' : i === cur ? 'is-cur' : ''}${SOUNDLESS(R.content) && (k === 'articulation') ? ' is-skip' : ''}" ${i === cur ? 'aria-current="step"' : ''}><i>${i < cur ? ICON('check', 'icon icon-xs') : i + 1}</i><span>${n}</span></li>`).join('')}</ol>
      <div class="iq-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${STEPS.length - 1}" aria-valuenow="${cur}"><i style="width:${Math.round((cur / (STEPS.length - 1)) * 100)}%"></i></div>`;
  }
  function frame(inner) {
    const title = R.run.mode === 'lesson' ? (R.content ? `<span lang="en">${esc(R.content.title)}</span>` : 'บทเรียน') : MODE_TITLE[R.run.mode] || 'IPA Quest';
    root().innerHTML = `${topbar(title, R.run.mode === 'lesson' ? 'path' : 'home', R.run.mode === 'lesson' && R.content ? `<p class="iq-sub">${esc(R.content.titleTh)}</p>` : '')}${stepBar()}<div class="iq-stage">${inner}</div>`;
  }
  async function go(stage) {
    try {
      const r = await api(`/run/${R.run.id}/stage`, { method: 'POST', body: { stage } });
      R.run.stage = r.stage;
      if (r.exp && r.exp.gained) App().toast(`เรียนเสียงใหม่ +${r.exp.gained} EXP`, 'success');
      if (r.exp && App().applyLevelInfo && r.exp.levelInfo) App().applyLevelInfo(r.exp.levelInfo, r.exp.leveledUp);
      render();
    } catch (err) { App().toast(err.message, 'error'); }
  }
  const nextBtn = (stage, label) => `<div class="iq-actions"><button type="button" class="btn btn-primary btn-lg" data-iq-stage="${stage}">${label} ${ICON('chevron-right', 'icon icon-sm')}</button></div>`;
  function render() {
    stopAll();
    const st = R.run.mode === 'lesson' ? R.run.stage : 'quiz';
    if (st === 'learn') return renderLearn();
    if (st === 'articulation') return renderArticulation();
    if (st === 'listen') return renderListen();
    if (st === 'practice') return renderQuestions('practice');
    if (st === 'speak') return window.EQIpaQuestLab ? window.EQIpaQuestLab.renderSpeakStage(R) : go('quiz');
    return renderQuestions('quiz');
  }

  /* ----- Learn ----- */
  const wordBtn = (w, cls = '') => `<button type="button" class="iq-word ${cls}" data-iq-say="${esc(w.word)}" ${hasVoice() ? '' : 'disabled'} aria-label="ฟัง ${esc(w.word)}">
      <b lang="en">${esc(w.word)}</b>${sym(w.ipa)}${w.th ? `<small>${esc(w.th)}</small>` : ''}</button>`;
  function soundHead(s) {
    return `<div class="iq-sound-head">
      <button type="button" class="iq-big" ${s.audio ? `data-iq-play="${esc(s.id)}"` : 'disabled'} aria-label="${s.audio ? 'ฟังเสียงเดี่ยว' : 'ยังไม่มีไฟล์เสียงเดี่ยวที่ตรวจแล้ว'}">${sym(`/${s.sym}/`)}${s.audio ? ICON('volume-2', 'icon icon-sm') : ''}</button>
      <div><p class="iq-kicker">${esc(s.nameTh)}</p><h2 lang="en">${esc(s.name)}</h2>${s.set ? `<p class="iq-sub">ชุดคำ <span lang="en">${esc(s.set)}</span></p>` : ''}
      ${s.audio ? (s.audioNote ? `<p class="iq-note is-sm">${esc(s.audioNote)}</p>` : '') : '<p class="iq-note is-sm">ยังไม่มีเสียงเดี่ยวที่ผู้ดูแลตรวจแล้ว — ฟังจากคำตัวอย่างแทน</p>'}</div></div>`;
  }
  function renderLearn() {
    const c = R.content || {};
    let body = '';
    if (c.cards) body += `<div class="iq-cards">${c.cards.map((k) => `<article class="iq-card"><h3>${esc(k.h)}</h3><p>${esc(k.t)}</p>${k.ex ? `<p class="iq-card-ex">${esc(k.ex)}</p>` : ''}</article>`).join('')}</div>`;
    if (c.sound) {
      const s = c.sound;
      body += `${soundHead(s)}${s.howTh ? `<section class="iq-box"><h3>${ICON('lightbulb', 'icon icon-sm')} วิธีออกเสียง</h3><p>${esc(s.howTh)}</p></section>` : ''}
        ${c.examples && c.examples.length ? `<section class="iq-box"><h3>${ICON('volume-2', 'icon icon-sm')} คำตัวอย่าง <small>แตะเพื่อฟัง</small></h3>${speedBar()}<div class="iq-words">${c.examples.map((w) => wordBtn(w)).join('')}</div></section>` : ''}`;
    }
    if (c.contrast) {
      body += `<div class="iq-pair-head">${c.contrast.map((s) => soundHead(s)).join('<span class="iq-vs">VS</span>')}</div>`;
    }
    if (!body) body = '<p class="iq-sub">อ่านคำอธิบายในแต่ละข้อระหว่างฝึก</p>';
    frame(`<h2 class="iq-h">${ICON('book-open', 'icon icon-sm')} Learn</h2>${voiceWarn()}${body}${nextBtn('articulation', SOUNDLESS(c) ? 'ต่อไป' : 'ดูวิธีออกเสียง')}`);
  }
  /* ----- Articulation (แผนภูมิสระ / ตำแหน่งเกิดเสียง — ไม่วาดอวัยวะในปาก) ----- */
  const PLACES = [['bilabial', 'ริมฝีปากทั้งสอง'], ['labiodental', 'ริมฝีปากล่าง–ฟันบน'], ['dental', 'ปลายลิ้น–ฟัน'], ['alveolar', 'ปุ่มเหงือก'], ['postalveolar', 'หลังปุ่มเหงือก'], ['palatal', 'เพดานแข็ง'], ['velar', 'เพดานอ่อน'], ['glottal', 'เส้นเสียง']];
  function vowelChart(points, { big = false } = {}) {
    // แผนภูมิสระ IPA มาตรฐาน (รูปสี่เหลี่ยมคางหมู) · x: หน้า→หลัง · y: ลิ้นสูง→ต่ำ
    const W = 320; const H = 240; const X = (x, y) => 44 + 0.3 * y * (W - 72) + x * (W - 72) * (1 - 0.3 * y); const Y = (y) => 34 + y * (H - 56);
    const poly = `${X(0, 0)},${Y(0)} ${X(1, 0)},${Y(0)} ${X(1, 1)},${Y(1)} ${X(0, 1)},${Y(1)}`;
    return `<svg class="iq-vchart${big ? ' is-big' : ''}" viewBox="0 0 ${W} ${H}" role="img" aria-label="แผนภูมิตำแหน่งลิ้นของสระ">
      <polygon points="${poly}" class="iq-vq"/><line x1="${X(0, 0.5)}" y1="${Y(0.5)}" x2="${X(1, 0.5)}" y2="${Y(0.5)}" class="iq-vgrid"/><line x1="${X(0.5, 0)}" y1="${Y(0)}" x2="${X(0.5, 1)}" y2="${Y(1)}" class="iq-vgrid"/>
      <text x="${X(0, 0)}" y="14" class="iq-vlab">หน้า</text><text x="${X(1, 0) - 22}" y="14" class="iq-vlab">หลัง</text>
      <text x="2" y="${Y(0) + 4}" class="iq-vlab">สูง</text><text x="2" y="${Y(1) + 4}" class="iq-vlab">ต่ำ</text>
      ${points.map((p) => (p.path ? `<line x1="${X(...p.path[0])}" y1="${Y(p.path[0][1])}" x2="${X(...p.path[1])}" y2="${Y(p.path[1][1])}" class="iq-vpath${p.on ? ' is-on' : ''}" marker-end="url(#iq-arrow)"/>` : '')
        + (p.at ? `<g class="iq-vpt${p.on ? ' is-on' : ''}" ${p.id ? `data-iq-pick="${esc(p.id)}" tabindex="0" role="button" aria-label="/${esc(p.sym)}/"` : ''}><circle cx="${X(...p.at)}" cy="${Y(p.at[1])}" r="${p.on ? 14 : 12}"/><text x="${X(...p.at)}" y="${Y(p.at[1]) + 5}" text-anchor="middle" lang="en-fonipa">${esc(p.sym)}</text></g>` : '')).join('')}
      <defs><marker id="iq-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" class="iq-varrow"/></marker></defs></svg>`;
  }
  function articulationBox(s) {
    let fig = '';
    if (s.kind === 'mono' && s.chart) fig = vowelChart([{ at: s.chart, sym: s.sym, on: true }]);
    else if (s.kind === 'diph' && s.path) fig = vowelChart([{ path: s.path, on: true }, { at: s.path[0], sym: '', on: true }]);
    else if (s.kind === 'cons') {
      fig = `<div class="iq-places" aria-label="ตำแหน่งเกิดเสียง จากริมฝีปากถึงลำคอ">${PLACES.map(([k, th]) => `<span class="${s.place === k || (s.place === 'labial-velar' && (k === 'bilabial' || k === 'velar')) ? 'is-on' : ''}">${esc(th)}</span>`).join('')}</div>
        <div class="iq-tags"><span>${s.voiced ? 'ก้อง (เส้นเสียงสั่น)' : 'ไม่ก้อง (มีแต่ลม)'}</span><span lang="en">${esc(s.manner)}</span></div>`;
    }
    return `<div class="iq-artic">${fig}<ul class="iq-artic-list">${(s.articulation || []).map((a) => `<li>${esc(a.th)}</li>`).join('')}</ul></div>
      ${s.mistakeTh ? `<section class="iq-box is-warn"><h3>${ICON('triangle-alert', 'icon icon-sm')} คนไทยมักพลาด</h3><p>${esc(s.mistakeTh)}</p></section>` : ''}
      ${s.tipTh ? `<section class="iq-box is-tip"><h3>${ICON('lightbulb', 'icon icon-sm')} เคล็ดลับ</h3><p>${esc(s.tipTh)}</p></section>` : ''}
      ${s.accentNote ? `<section class="iq-box"><h3>${ICON('globe', 'icon icon-sm')} หมายเหตุสำเนียง</h3><p>${esc(s.accentNote)}</p></section>` : ''}`;
  }
  function renderArticulation() {
    const c = R.content || {};
    if (SOUNDLESS(c)) { frame(`<h2 class="iq-h">${ICON('info', 'icon icon-sm')} Articulation</h2><p class="iq-sub">บทนี้ไม่ใช่บทเรียนเสียงเดี่ยว จึงไม่มีขั้นตำแหน่งการออกเสียง</p>${nextBtn('listen', 'ต่อไป')}`); return; }
    const list = c.sound ? [c.sound] : c.contrast;
    frame(`<h2 class="iq-h">${ICON('scan-face', 'icon icon-sm')} Articulation</h2>
      ${list.map((s) => `<section class="iq-artic-wrap"><h3>${sym(`/${s.sym}/`, 'is-lg')} ${esc(s.nameTh)}</h3>${s.articulation ? articulationBox(s) : '<p class="iq-note">คำอธิบายเสียงนี้รอผู้ดูแลตรวจ</p>'}</section>`).join('')}
      ${nextBtn('listen', 'ไปฝึกฟัง')}`);
  }
  /* ----- Listen ----- */
  function renderListen() {
    const c = R.content || {};
    let body = '';
    if (c.pairs && c.pairs.length) {
      body = `<p class="iq-sub">ฟังคู่คำที่ต่างกันแค่เสียงเดียว สลับฟังซ้าย–ขวาหลาย ๆ รอบ</p>${speedBar()}<ul class="iq-pairs">${c.pairs.map((p) => `<li>${wordBtn(p.a)}<span class="iq-vs">vs</span>${wordBtn(p.b)}</li>`).join('')}</ul>`;
    } else if (c.examples && c.examples.length) {
      body = `<p class="iq-sub">ฟังเสียงเดี่ยว แล้วฟังเสียงเดียวกันในคำ</p>${c.sound && c.sound.audio ? `<button type="button" class="btn btn-secondary" data-iq-play="${esc(c.sound.id)}">${ICON('volume-2', 'icon icon-sm')} เสียงเดี่ยว ${sym(`/${c.sound.sym}/`)}</button>` : ''}${speedBar()}<div class="iq-words">${c.examples.map((w) => wordBtn(w)).join('')}</div>`;
    } else body = '<p class="iq-sub">บทนี้ฝึกฟังผ่านข้อในแบบฝึก</p>';
    frame(`<h2 class="iq-h">${ICON('headphones', 'icon icon-sm')} Listen</h2>${voiceWarn()}${body}${nextBtn('practice', 'เริ่ม Mini Practice')}`);
  }

  /* ----- คำถาม ----- */
  function promptBlock(q) {
    let out = `<p class="iq-q-prompt">${esc(q.prompt)}</p>`;
    if (q.say) {
      out += `<div class="iq-listen"><button type="button" class="iq-play" data-iq-q-say aria-label="ฟังเสียง">${ICON('volume-2', 'icon icon-lg')}</button>${speedBar()}${q.about ? `<small>เสียงอ่านสำเนียง${q.about === 'gb' ? 'บริติช' : 'อเมริกัน'}</small>` : ''}</div>`;
    }
    if (q.audio) out += `<div class="iq-listen"><button type="button" class="iq-play" data-iq-play="${esc(q.audio)}" aria-label="ฟังเสียงเดี่ยว">${ICON('audio-lines', 'icon icon-lg')}</button>${speedBar()}</div>`;
    if (q.symbol && q.type !== 'odd') out += `<p class="iq-q-sym">${sym(q.symbol, 'is-xl')}</p>`;
    if (q.ipa) out += `<p class="iq-q-sym">${sym(q.ipa, 'is-xl')}</p>`;
    if (q.word && !q.say) out += `<p class="iq-q-word"><b lang="en">${esc(q.word)}</b>${q.th ? `<small>${esc(q.th)}</small>` : ''}</p>`;
    else if (q.word && q.type !== 'dictation') out += `<p class="iq-q-word"><b lang="en">${esc(q.word)}</b>${q.th ? `<small>${esc(q.th)}</small>` : ''}</p>`;
    if (q.ipaPlain) out += `<p class="iq-q-sym">${sym(q.ipaPlain)}</p>`;
    if (q.sentence) out += `<p class="iq-q-sentence" lang="en">${esc(q.sentence)}</p>`;
    return out;
  }
  const isIpaOpt = (q) => ['word2ipa', 'soundmatch', 'hetero'].includes(q.type);
  function optionsBlock(q, res) {
    return `<div class="iq-opts${q.options.length > 4 ? ' is-5' : ''}" role="group" aria-label="ตัวเลือก">${q.options.map((o, i) => {
      let cls = '';
      if (res) { if (o.key === res.answer) cls = ' is-right'; else if (o.key === res.given) cls = ' is-wrong'; }
      return `<button type="button" class="iq-opt${cls}" data-iq-key="${o.key}" ${res ? 'disabled' : ''}><i>${i + 1}</i>${isIpaOpt(q) ? sym(o.text) : `<span lang="${q.type === 'mcq' || q.type === 'stress' || q.type === 'weak' || q.type === 'count' ? 'th' : 'en'}">${esc(o.text)}</span>`}</button>`;
    }).join('')}</div>`;
  }
  function buildBlock(q, res) {
    const sel = R.sel || [];
    const map = new Map(q.tiles.map((t) => [t.id, t.text]));
    return `<div class="iq-build">
      <div class="iq-slots" aria-label="ช่องคำตอบ ${q.slots} ช่อง">/${Array.from({ length: q.slots }, (_, i) => `<button type="button" class="iq-slot${sel[i] ? ' is-filled' : ''}" ${res || !sel[i] ? 'disabled' : ''} data-iq-unslot="${i}">${sel[i] ? sym(map.get(sel[i])) : ''}</button>`).join('')}/</div>
      <div class="iq-tiles">${q.tiles.map((t) => `<button type="button" class="iq-tile" data-iq-tile="${t.id}" ${res || sel.includes(t.id) ? 'disabled' : ''}>${sym(t.text)}</button>`).join('')}</div>
      ${res ? `<p class="iq-build-ans">เฉลย: ${sym(`/${(res.answerSeq || '').replace(/ /g, '')}/`)}</p>` : `<div class="iq-actions is-inline"><button type="button" class="btn btn-secondary" data-iq-clear>${ICON('eraser', 'icon icon-sm')} ล้าง</button>
        <button type="button" class="btn btn-primary" data-iq-submit ${sel.length === q.slots ? '' : 'disabled'}>ตรวจคำตอบ</button></div>`}</div>`;
  }
  function feedback(res) {
    if (!res) return '';
    const words = res.reveal && res.reveal.words ? `<div class="iq-words is-compact">${res.reveal.words.map((w) => wordBtn(w, w.word === res.reveal.target ? 'is-target' : '')).join('')}</div>`
      : res.reveal && res.reveal.target ? `<div class="iq-words is-compact">${wordBtn(res.reveal.target, 'is-target')}</div>` : '';
    return `<div class="iq-feedback ${res.correct ? 'is-ok' : 'is-bad'}" role="status">
      <p class="iq-fb-head">${ICON(res.correct ? 'circle-check' : 'circle-x', 'icon')} ${res.correct ? 'ถูกต้อง' : 'ยังไม่ถูก'}${res.exp && res.exp.gained ? `<em>+${res.exp.gained} EXP</em>` : ''}</p>
      <p class="iq-fb-explain">${esc(res.explain || '')}</p>${words}
      <button type="button" class="iq-flag-btn" data-iq-flag>${ICON('flag', 'icon icon-xs')} แจ้งข้อนี้ผิด</button></div>`;
  }
  function renderQuestions(part) {
    const list = R.run[part]; const i = R.at[part];
    if (i >= list.length) {
      if (part === 'practice') { frame(`<div class="iq-done-part">${ICON('circle-check', 'icon icon-lg')}<h2>ทำ Mini Practice ครบแล้ว</h2><p class="iq-sub">ต่อไปฝึกพูด (ไม่นับคะแนน) แล้วเข้าสู่ Final Quiz</p></div>${nextBtn('speak', 'ไปฝึกพูด')}`); return; }
      frame(`<div class="iq-done-part">${ICON('flag', 'icon icon-lg')}<h2>ตอบครบ ${list.length} ข้อแล้ว</h2></div><div class="iq-actions"><button type="button" class="btn btn-primary btn-lg" data-iq-finish>ดูผลลัพธ์ ${ICON('chevron-right', 'icon icon-sm')}</button></div>`);
      return;
    }
    const q = list[i]; const res = q.answered ? q.result : null;
    if (!res && (q.type === 'build' || q.type === 'dictation') && (!R.sel || R.selFor !== `${part}:${i}`)) { R.sel = []; R.selFor = `${part}:${i}`; }
    const head = `<div class="iq-q-top"><span class="iq-q-type" lang="en">${esc(TYPE_NAME[q.type] || q.type)}</span><span class="iq-q-count">${part === 'practice' ? 'Mini Practice' : R.run.mode === 'lesson' ? 'Final Quiz' : 'ข้อ'} ${i + 1}/${list.length}</span></div>
      <div class="iq-progress is-q"><i style="width:${Math.round((i / list.length) * 100)}%"></i></div>`;
    const body = q.type === 'build' || q.type === 'dictation' ? buildBlock(q, res) : optionsBlock(q, res);
    frame(`<article class="iq-q" data-part="${part}">${head}${promptBlock(q)}${body}${feedback(res)}
      ${res ? `<div class="iq-actions"><button type="button" class="btn btn-primary btn-lg" data-iq-next>${i + 1 < list.length ? 'ข้อต่อไป' : part === 'practice' ? 'ไปต่อ' : 'ดูผลลัพธ์'} ${ICON('chevron-right', 'icon icon-sm')}</button></div>` : ''}</article>`);
    if (!res && q.say && hasVoice()) setTimeout(() => { if (R && R.run[part][R.at[part]] === q) sayText(b64(q.say), { accent: q.sayAccent }); }, 350);
    const f = root().querySelector(res ? '[data-iq-next]' : '.iq-opt, .iq-tile');
    if (f) f.focus({ preventScroll: true });
  }
  const TYPE_NAME = { listen: 'Listen & Choose', sym2word: 'Symbol to Word', word2ipa: 'Word to IPA', ipa2word: 'IPA Decoder', soundmatch: 'Sound Matching', pair: 'Minimal Pairs', odd: 'Odd One Out',
    build: 'IPA Builder', dictation: 'IPA Dictation', stress: 'Stress Challenge', weak: 'Weak Syllable', count: 'Count the Sounds', mcq: 'Quiz', hetero: 'Same Spelling, Different Sound' };
  let sending = false;
  async function answer(body) {
    if (sending) return;
    const part = root().querySelector('.iq-q').dataset.part; const i = R.at[part];
    sending = true;
    try {
      const res = await api(`/run/${R.run.id}/answer`, { method: 'POST', body: { part, i, ...body } });
      const r = res.already ? res.result : res;
      R.run[part][i].answered = true; R.run[part][i].result = r;
      if (r.exp && App().applyLevelInfo && r.exp.levelInfo) App().applyLevelInfo(r.exp.levelInfo, r.exp.leveledUp);
      if (window.EQSfx) window.EQSfx.play(r.correct ? 'correct' : 'wrong');
      renderQuestions(part);
    } catch (err) { App().toast(err.message, 'error'); } finally { sending = false; }
  }
  function nextQ() {
    const part = root().querySelector('.iq-q').dataset.part;
    R.at[part] += 1; R.sel = null;
    if (part === 'quiz' && R.at.quiz >= R.run.quiz.length) return finish();
    renderQuestions(part);
  }

  /* ----- ผลลัพธ์ ----- */
  async function finish() {
    const el = root(); loading(el);
    let r;
    try { r = await api(`/run/${R.run.id}/finish`, { method: 'POST' }); } catch (err) { errorBox(el, err, finish); return; }
    if (r.exp && r.exp.levelInfo && App().applyLevelInfo) App().applyLevelInfo(r.exp.levelInfo, r.exp.leveledUp);
    const lesson = r.mode === 'lesson';
    const title = lesson ? (r.stars ? ['', 'ผ่านแล้ว!', 'ยอดเยี่ยม!', 'สมบูรณ์แบบ!'][r.stars] : 'ต้องทบทวนอีกนิด') : r.passed ? 'ทำสำเร็จ!' : 'จบรอบ';
    const expAll = (r.answerExp || 0) + ((r.exp && r.exp.gained) || 0);
    if (R.run.mode === 'lesson') R.run.stage = 'result';
    root().innerHTML = `${topbar('ผลลัพธ์', lesson ? 'path' : 'home')}${R.run.mode === 'lesson' ? stepBar() : ''}
      <section class="iq-result ${r.passed ? 'is-pass' : 'is-fail'}">
        ${lesson ? `<div class="iq-result-stars">${stars(r.stars)}</div>` : ''}
        <h2 class="iq-result-title">${title}</h2>
        <p class="iq-result-pct">${r.pct}%</p><p class="iq-sub">ถูก ${r.correct} จาก ${r.total} ข้อ${lesson ? ` · ดีที่สุด ${r.best}%` : ''}</p>
        ${r.needsReview ? '<p class="iq-note">ต้องได้ 80% ขึ้นไปจึงจะได้ดาวและปลดล็อกด่านถัดไป — ลองทบทวนข้อที่พลาดแล้วเล่นใหม่</p>' : ''}
        <ul class="iq-rewards">${expAll ? `<li>${ICON('sparkles', 'icon icon-sm')} รวม +${expAll} EXP${r.answerExp ? ` <small>(ตอบถูกครั้งแรก ${r.answerExp})</small>` : ''}</li>` : '<li>รอบนี้ไม่มี EXP เพิ่ม (ข้อที่เคยตอบถูกแล้ว / เพดานวันนี้)</li>'}
          ${r.rewards.map((x) => `<li>${ICON('award', 'icon icon-sm')} ${esc(x.label)} +${x.exp} EXP</li>`).join('')}
          ${r.unlockedNext ? `<li class="is-unlock">${ICON('lock-open', 'icon icon-sm')} ปลดล็อก <b lang="en">${esc(r.unlockedNext.title)}</b></li>` : ''}
          ${r.chapterDone ? `<li class="is-unlock">${ICON('crown', 'icon icon-sm')} ผ่านครบบทที่ ${r.chapterDone}</li>` : ''}
          ${(r.achievements || []).map((a) => `<li class="is-unlock">${ICON('trophy', 'icon icon-sm')} ปลดล็อก Achievement</li>`).join('')}</ul>
        <div class="iq-actions">
          ${lesson && r.unlockedNext ? `<button type="button" class="btn btn-primary btn-lg" data-iq-level="${esc(r.unlockedNext.id)}">ด่านถัดไป ${ICON('chevron-right', 'icon icon-sm')}</button>` : ''}
          ${lesson ? `<button type="button" class="btn btn-secondary" data-iq-level="${esc(r.levelId)}">${ICON('refresh-cw', 'icon icon-sm')} เล่นอีกครั้ง</button>` : ''}
          <button type="button" class="btn btn-secondary" data-iq-go="${lesson ? 'path' : 'home'}">${lesson ? 'กลับเส้นทาง' : 'กลับหน้า IPA Quest'}</button></div>
      </section>
      ${r.mistakes.length ? `<section class="iq-mistakes"><h2>${ICON('rotate-ccw', 'icon icon-sm')} ทบทวนข้อที่พลาด (${r.mistakes.length})</h2>${r.mistakes.map((m) => `<article class="iq-mistake">
          <p class="iq-q-prompt">${esc(m.prompt)}${m.word ? ` · <b lang="en">${esc(m.word)}</b>` : ''}${m.symbol ? ` ${sym(m.symbol)}` : ''}${m.ipa ? ` ${sym(m.ipa)}` : ''}</p>
          <p>คำตอบที่ถูก: <b class="iq-ans">${m.type === 'word2ipa' || m.type === 'hetero' || m.type === 'soundmatch' || m.type === 'build' || m.type === 'dictation' ? sym(m.type === 'build' || m.type === 'dictation' ? `/${String(m.answer || '').replace(/ /g, '')}/` : m.answer) : esc(m.answer)}</b></p>
          <p class="iq-fb-explain">${esc(m.explain)}</p></article>`).join('')}</section>` : ''}`;
    if (window.EQSfx && r.passed) window.EQSfx.play('levelup');
    focusTitle('iq-title');
    R = null;
  }

  /* ---------------------------------------------------------------- ตั้งค่า */
  async function setAccent(a) {
    if (a === S.accent) return;
    try { await api('/settings', { method: 'PUT', body: { accent: a } }); S.accent = a; App().toast(a === 'gb' ? 'เปลี่ยนเป็นสำเนียงบริติชแล้ว' : 'เปลี่ยนเป็นสำเนียงอเมริกันแล้ว', 'success'); route(); } catch (err) { App().toast(err.message, 'error'); }
  }
  async function setSpeed(r) {
    S.speed = r;
    root().querySelectorAll('[data-iq-speed]').forEach((b) => { const on = Number(b.dataset.iqSpeed) === r; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); });
    api('/settings', { method: 'PUT', body: { speed: r } }).catch(() => {});
  }

  /* ---------------------------------------------------------------- เส้นทาง (#/ipa/...) */
  function route() {
    const parts = location.hash.replace(/^#\/ipa\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    const [a, b] = parts;
    const L = window.EQIpaQuestLab;
    if (!a) return openHome();
    if (a === 'path') return openPath(b);
    if (a === 'lesson' && b) return startLevel(b);
    if (a === 'run' && b) return resumeRun(b);
    if (L && L.routes[a]) return L.routes[a](b);
    return openHome();
  }
  function goto(id, extra) {
    const L = window.EQIpaQuestLab;
    if (id === 'home') { setHash(null); return openHome(); }
    if (id === 'path') { setHash('path'); return openPath(extra); }
    if (L && L.routes[id]) { setHash(id); return L.routes[id](extra); }
    return openHome();
  }

  /* ---------------------------------------------------------------- เหตุการณ์ */
  document.addEventListener('click', (e) => {
    const el = root(); if (!el || !el.contains(e.target)) return;
    const t = e.target;
    const g = t.closest('[data-iq-go]'); if (g && g.getAttribute('aria-disabled') !== 'true') { goto(g.dataset.iqGo, g.dataset.ch); return; }
    const ac = t.closest('[data-iq-accent]'); if (ac) { setAccent(ac.dataset.iqAccent); return; }
    const sp = t.closest('[data-iq-speed]'); if (sp) { setSpeed(Number(sp.dataset.iqSpeed)); return; }
    const sy = t.closest('[data-iq-say]'); if (sy && !sy.disabled) { sayText(sy.dataset.iqSay); return; }
    const pl = t.closest('[data-iq-play]'); if (pl && !pl.disabled) { playSound(pl.dataset.iqPlay); return; }
    if (t.closest('[data-iq-continue]') && D && D.continue) { const c = D.continue; if (c.kind === 'resume') resumeRun(c.runId); else startLevel(c.levelId); return; }
    const lv = t.closest('[data-iq-level]'); if (lv) { startLevel(lv.dataset.iqLevel); return; }
    const sm = t.closest('[data-iq-start]'); if (sm) { startMode(sm.dataset.iqStart, sm.dataset.body ? JSON.parse(sm.dataset.body) : {}); return; }
    if (!R) return;
    const st = t.closest('[data-iq-stage]'); if (st) { go(st.dataset.iqStage); return; }
    if (t.closest('[data-iq-finish]')) { finish(); return; }
    const q = root().querySelector('.iq-q'); const part = q && q.dataset.part; const cur = part ? R.run[part][R.at[part]] : null;
    if (t.closest('[data-iq-q-say]') && cur && cur.say) { sayText(b64(cur.say), { accent: cur.sayAccent }); return; }
    const op = t.closest('[data-iq-key]'); if (op && !op.disabled) { answer({ key: op.dataset.iqKey }); return; }
    const tl = t.closest('[data-iq-tile]'); if (tl && !tl.disabled && cur && R.sel.length < cur.slots) { R.sel.push(tl.dataset.iqTile); renderQuestions(part); return; }
    const us = t.closest('[data-iq-unslot]'); if (us && !us.disabled) { R.sel.splice(Number(us.dataset.iqUnslot), 1); renderQuestions(part); return; }
    if (t.closest('[data-iq-clear]')) { R.sel = []; renderQuestions(part); return; }
    if (t.closest('[data-iq-submit]') && cur) { answer({ seq: R.sel }); return; }
    if (t.closest('[data-iq-next]')) { nextQ(); return; }
    if (t.closest('[data-iq-flag]') && part) { flagQ(part, R.at[part]); }
  });
  document.addEventListener('keydown', (e) => {
    if (!R || e.altKey || e.ctrlKey || e.metaKey) return;
    const sc = document.getElementById('screen-ipa');
    if (!sc || sc.classList.contains('hidden') || document.querySelector('.modal-overlay')) return;
    if (/^[1-5]$/.test(e.key)) { const b = root().querySelectorAll('.iq-opt')[Number(e.key) - 1]; if (b && !b.disabled) { e.preventDefault(); b.click(); } }
  });
  async function flagQ(part, i) {
    const reasons = [['wrong_answer', 'เฉลยผิด'], ['two_answers', 'ถูกได้มากกว่า 1 ข้อ'], ['bad_ipa', 'IPA ไม่ถูกต้อง'], ['bad_audio', 'เสียงไม่ถูกต้อง'], ['typo', 'พิมพ์ผิด'], ['other', 'อื่น ๆ']];
    const box = root().querySelector('.iq-feedback'); if (!box || box.querySelector('.iq-flag-form')) return;
    box.insertAdjacentHTML('beforeend', `<form class="iq-flag-form"><label>เหตุผล <select name="reason">${reasons.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label>
      <label>รายละเอียด (ไม่บังคับ) <input name="note" maxlength="300" autocomplete="off"></label><button class="btn btn-secondary" type="submit">ส่งรายงาน</button></form>`);
    box.querySelector('.iq-flag-form').addEventListener('submit', async (ev) => {
      ev.preventDefault(); const f = ev.target;
      try { await api(`/run/${R.run.id}/flag`, { method: 'POST', body: { part, i, reason: f.reason.value, note: f.note.value } }); f.outerHTML = '<p class="iq-sub">ขอบคุณ ส่งให้ผู้ดูแลตรวจแล้ว</p>'; } catch (err) { App().toast(err.message, 'error'); }
    });
  }
  window.addEventListener('eq:screen', (e) => { if (e.detail && e.detail.id !== 'screen-ipa') stopAll(); });
  if (ttsOk() && window.speechSynthesis.onvoiceschanged !== undefined) window.speechSynthesis.addEventListener('voiceschanged', () => {});

  /* ---------------------------------------------------------------- ลิงก์จากหน้าคำศัพท์: แตะเสียงในคำ → บทเรียนของเสียงนั้น */
  async function wordPopover(word, anchor) {
    let d;
    try { d = await api(`/word/${encodeURIComponent(word)}`); } catch (err) { App().toast(err.message, 'error'); return; }
    if (!d.found) { App().toast('ยังไม่มีข้อมูลเสียงของคำนี้ใน IPA Quest', 'info'); return; }
    const old = document.getElementById('iq-word-pop'); if (old) old.remove();
    const pop = document.createElement('div');
    pop.id = 'iq-word-pop'; pop.className = 'iq-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'เสียงในคำ ' + String(d.word));
    pop.innerHTML = `<p><b lang="en">${esc(d.word)}</b> ${sym(d.ipa)} <small>(${d.accent === 'gb' ? 'บริติช' : 'อเมริกัน'})</small></p>
      <div class="iq-pop-units">${d.units.map((u) => (u.id ? `<a href="#/ipa/${u.lessonId ? `lesson/${encodeURIComponent(u.lessonId)}` : `sound/${encodeURIComponent(u.id)}`}" class="iq-pop-u">${sym(u.u)}</a>` : `<span class="iq-pop-u">${sym(u.u)}</span>`)).join('')}</div>
      ${d.senses ? `<ul class="iq-pop-senses">${d.senses.map((s) => `<li>${esc(s.ctxTh)} ${sym(s.ipa)}</li>`).join('')}</ul>` : ''}
      ${d.note ? `<p class="iq-note is-sm">${esc(d.note)}</p>` : ''}<p class="iq-sub is-sm">แตะสัญลักษณ์เพื่อไปบทเรียนเสียงนั้น</p>
      <button type="button" class="iq-pop-x" aria-label="ปิด">${ICON('x', 'icon icon-sm')}</button>`;
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect();
    pop.style.top = `${Math.min(window.innerHeight - pop.offsetHeight - 8, r.bottom + 6) + window.scrollY}px`;
    pop.style.left = `${Math.max(8, Math.min(window.innerWidth - pop.offsetWidth - 8, r.left))}px`;
    const close = () => { pop.remove(); document.removeEventListener('click', outside, true); };
    const outside = (ev) => { if (!pop.contains(ev.target) || ev.target.closest('.iq-pop-x') || ev.target.closest('a')) setTimeout(close, 0); };
    setTimeout(() => document.addEventListener('click', outside, true), 0);
    pop.querySelector('.iq-pop-x').focus();
  }
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-ipaq-word]'); if (b) { e.preventDefault(); wordPopover(b.dataset.ipaqWord, b); } });

  window.EQIpaQuest = {
    open: route, S, api, esc, ICON, sym, stars, pct, STATUS, sayText, playSound, stopAll, hasVoice, voiceWarn, speedBar, topbar, accentSwitch, loading, errorBox, focusTitle, setHash,
    vowelChart, articulationBox, wordBtn, startMode, startLevel, go, frame, nextBtn, PLACES, _state: () => R,
  };
}());
