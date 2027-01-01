(() => {
  'use strict';

  const API = '/api';
  const TOKEN_KEY = 'wq_token';   // v1.25.2 เลิกเก็บ token ใน localStorage — ใช้ httpOnly cookie (ค่านี้เหลือไว้ย้ายของเดิมครั้งเดียว)
  const SESSION_FLAG = 'eq_has_session';   // แค่ "เคยเข้าสู่ระบบในเครื่องนี้" (ไม่ใช่ความลับ) — ไว้รู้ว่าควรถามเซิร์ฟเวอร์ตอนเปิดแอป
  const COOKIE = 'cookie';                  // state.token = COOKIE → ยืนยันตัวด้วย cookie (JavaScript อ่าน token จริงไม่ได้)
  const flagSet = (on) => { try { if (on) localStorage.setItem(SESSION_FLAG, '1'); else localStorage.removeItem(SESSION_FLAG); localStorage.removeItem(TOKEN_KEY); } catch (_) { /* โหมดส่วนตัว */ } };
  const SESSION_SIZE = 12;

  const LEVEL_META = {
    A1: { name: 'หมู่บ้านเริ่มต้น', sub: 'คำศัพท์พื้นฐานที่สุด', color: '#047857' },
    A2: { name: 'ทุ่งหญ้ากว้าง', sub: 'คำศัพท์ใช้ในชีวิตประจำวัน', color: '#0369A1' },
    B1: { name: 'เทือกเขาสูง', sub: 'คำศัพท์ระดับกลาง', color: '#6D28D9' },
    B2: { name: 'ยอดเขาเมฆหมอก', sub: 'คำศัพท์ระดับสูง', color: '#C2410C' },
    C1: { name: 'แดนเหนือเมฆ', sub: 'คำศัพท์ระดับสูงมาก (Oxford 5000)', color: '#BE185D' },
    C2: { name: 'ดินแดนผู้เชี่ยวชาญ', sub: 'ความแม่นยำ ความหมายแฝง สำนวน และการใช้จริง', color: '#1E3A8A' },
  };

  // ภาพประจำระดับใช้ตรา CEFR จากระบบกราฟิกกลาง (G.emblem) แทนฉากวาดแยกสไตล์แบบเดิม

  const CATEGORY_TH = {
    noun: 'คำนาม (noun)',
    verb: 'คำกริยา (verb)',
    adj: 'คำคุณศัพท์ (adjective)',
    adv: 'คำกริยาวิเศษณ์ (adverb)',
    prep: 'คำบุพบท (preposition)',
    pron: 'คำสรรพนาม (pronoun)',
    det: 'คำกำหนด (determiner)',
    conj: 'คำสันธาน (conjunction)',
    number: 'ตัวเลข (number)',
    exclam: 'คำอุทาน (exclamation)',
    modal: 'กริยาช่วย (modal verb)',
    aux: 'กริยาช่วย (auxiliary verb)',
    other: 'คำศัพท์',
  };

  // ระบบกราฟิกกลาง (public/js/graphics.js) — ไอคอน/ภาพประกอบ/อวตาร/ตรา ใช้จากที่เดียว ไม่มี emoji ใน UI
  const G = window.EQG;
  const ic = G.icon;
  const AVATARS = G.AVATAR_IDS.map((id) => ({ id, name: G.AVATAR_NAMES[id] }));

  // ---------------------------------------------------------------
  // State
  // ---------------------------------------------------------------
  const state = {
    token: localStorage.getItem(TOKEN_KEY) || (localStorage.getItem(SESSION_FLAG) ? COOKIE : null),
    user: null,
    summary: null,
    session: null, // { level, queue: [words], index, results: [], expGained: 0 }
  };

  // ---------------------------------------------------------------
  // API helper
  // ---------------------------------------------------------------
  async function api(path, { method = 'GET', body } = {}) {
    const headers = { 'Content-Type': 'application/json', 'X-EQ-CSRF': '1' };   // v1.25.2 cookie session ต้องมี header นี้ (กัน CSRF)
    if (state.token && state.token !== COOKIE) headers.Authorization = `Bearer ${state.token}`;   // token เดิมช่วงย้ายเท่านั้น

    let res;
    try {
      res = await fetch(API + path, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        credentials: 'same-origin',
      });
    } catch (networkErr) {
      const e = new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่');
      e.network = true; // ให้ Ranked แยก "เน็ตหลุด" ออกจาก error ของเซิร์ฟเวอร์ได้
      throw e;
    }

    let data = {};
    try { data = await res.json(); } catch (_e) { /* no body */ }

    if (!res.ok) {
      const e = new Error(data.error || 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง');
      e.code = data.code || null; // ให้หน้าเว็บแยกกรณีได้ เช่น ACCOUNT_EXISTS
      e.status = res.status;
      if (data.retryAfter) e.retryAfter = data.retryAfter;
      e.data = data; // รายละเอียดเพิ่มเติม (เช่น errors จาก validator ในหน้า C2 Audit)
      // v1.18.4 บัญชีถูกระงับโดยผู้ดูแล -> ออกจากระบบพร้อมแจ้งเหตุผล (ครั้งเดียว)
      if (e.code === 'ACCOUNT_SUSPENDED' && state.token) {
        rtDisconnect(); state.token = null; state.user = null; serverLogout();
        showAuth(); setTimeout(() => toast(e.message, 'error'), 50);
      }
      throw e;
    }
    return data;
  }

  // ---------------------------------------------------------------
  // Toast
  // ---------------------------------------------------------------
  function toast(message, type = 'info', opts = {}) {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    // v1.20.0 ปุ่มในข้อความแจ้งเตือน (เช่น "เข้าร่วม" เมื่อเพื่อนชวนเล่น)
    if (opts.action && opts.action.label && typeof opts.action.onClick === 'function') {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'toast-action'; b.textContent = opts.action.label;
      b.addEventListener('click', () => { el.remove(); opts.action.onClick(); });
      el.appendChild(document.createTextNode(' ')); el.appendChild(b);
    }
    container.appendChild(el);
    // ข้อผิดพลาด: role="alert" ให้ screen reader อ่านทันที
    if (type === 'error') el.setAttribute('role', 'alert');
    // ระยะเวลาแสดงตามความยาวข้อความ (เดิม 3.2 วินาทีเสมอ — ข้อความยาวอ่านไม่ทัน)
    const ms = opts.ms || (opts.action ? 12000 : Math.min(8000, Math.max(3200, String(message).length * 70)));
    setTimeout(() => el.remove(), ms);
    return el;
  }

  // ---------------------------------------------------------------
  // Screen routing
  // ---------------------------------------------------------------
  // ---------------------------------------------------------------
  // ROUTER — ผูก URL hash กับหน้าจอ เพื่อให้ปุ่ม Back/แชร์ลิงก์ใช้ได้
  // ---------------------------------------------------------------
  // แมพ path <-> screen id และบอกว่าปุ่ม nav ล่างตัวไหน active
  const ROUTES = {
    // เมนูหลัก 5 กลุ่ม: home / learn / ranked / play / profile (โหมดทบทวนถูกนำออกแล้ว — ลิงก์เก่า #/review พาไปหน้าเรียน)
    home:         { screen: 'screen-home',          nav: 'home' },
    learn:        { screen: 'screen-path',          nav: 'learn' },
    vocab:        { screen: 'screen-path',          nav: 'learn' },   // ลิงก์เก่า -> หน้าเรียน (แผนที่ระดับเดิมเลิกใช้)
    path:         { screen: 'screen-path',          nav: 'learn' },
    words:        { screen: 'screen-vocab',         nav: 'learn' },
    grammar:      { screen: 'screen-gl',            nav: 'grammar' },   // ระบบเรียนแกรมม่า A1–C1 (public/js/grammar.js)
    'grammar-topic':    { screen: 'screen-gl-topic',     nav: 'grammar' },
    'grammar-practice': { screen: 'screen-gl-practice',  nav: 'grammar' },
    'grammar-lesson':   { screen: 'screen-gl-lesson',    nav: 'grammar' },
    'grammar-placement':{ screen: 'screen-gl-placement', nav: 'grammar' },
    'grammar-mistakes': { screen: 'screen-gl-mistakes',  nav: 'grammar' },
    'grammar-progress': { screen: 'screen-gl-progress',  nav: 'grammar' },
    'grammar-writing':  { screen: 'screen-gl-writing',   nav: 'grammar' },
    'grammar-classic':  { screen: 'screen-grammar-list', nav: 'grammar' },   // บทเรียนแกรมม่าชุดเดิม 16 บท (ยังใช้ได้)
    c2:           { screen: 'screen-c2',            nav: 'learn' },
    speak:        { screen: 'screen-speak',         nav: 'learn' },     // ฝึกพูด / ออกเสียง (public/js/speak.js)
    'speak-play': { screen: 'screen-speak-play',    nav: 'learn' },     // คำศัพท์ C2 (public/js/c2.js)
    ipa:          { screen: 'screen-ipa',           nav: 'learn' },     // v1.30.0 ฝึกออกเสียงตาม IPA (public/js/ipa.js)
    picquest:     { screen: 'screen-picquest',      nav: 'play' },      // v1.30.0 Picture Quest (public/js/picture-quest.js)
    'c2-lesson':  { screen: 'screen-c2-lesson',     nav: 'learn' },
    'c2-practice':{ screen: 'screen-c2-practice',   nav: 'learn' },
    toeic:          { screen: 'screen-toeic',       nav: 'learn' },   // TOEIC-style Practice (public/js/toeic.js)
    'toeic-p1':     { screen: 'screen-toeic',       nav: 'learn' },
    'toeic-p1-review': { screen: 'screen-toeic',    nav: 'learn' },
    'toeic-p1-vocab':  { screen: 'screen-toeic',    nav: 'learn' },
    'toeic-p1-play':   { screen: 'screen-toeic-play', nav: 'learn' },
    'toeic-p2':        { screen: 'screen-toeic2',     nav: 'learn' },   // Listening Part 2 (public/js/toeic2.js)
    'toeic-p2-review': { screen: 'screen-toeic2',     nav: 'learn' },
    'toeic-p2-play':   { screen: 'screen-toeic2-play', nav: 'learn' },
    'toeic-p3':        { screen: 'screen-toeic34',    nav: 'learn' },   // Listening Part 3–4 (public/js/toeic34.js)
    'toeic-p3-review': { screen: 'screen-toeic34',    nav: 'learn' },
    'toeic-p3-play':   { screen: 'screen-toeic34-play', nav: 'learn' },
    'toeic-p4':        { screen: 'screen-toeic34',    nav: 'learn' },
    'toeic-p4-review': { screen: 'screen-toeic34',    nav: 'learn' },
    'toeic-p4-play':   { screen: 'screen-toeic34-play', nav: 'learn' },
    'toeic-full':      { screen: 'screen-toeicfull',  nav: 'learn' },   // Full Mock Test (public/js/toeicfull.js)
    'toeic-weak':      { screen: 'screen-toeicweak',  nav: 'learn' },
    'toeic-academy':   { screen: 'screen-toeicacademy', nav: 'learn' }, // TOEIC Academy (public/js/toeicacademy.js)   // วิเคราะห์จุดอ่อน (public/js/toeicweak.js)
    'dashboard':       { screen: 'screen-dashboard',  nav: 'profile' },  // แดชบอร์ดการเรียน (public/js/dashboard.js · v1.11.0 ทุกคนใช้ได้)
    'premium':         { screen: 'screen-dashboard',  nav: 'profile' },  // ลิงก์เก่า (สมาชิก Premium ยกเลิกแล้ว) → แดชบอร์ดการเรียน
    'work':            { screen: 'screen-work',       nav: 'learn' },
    tcas:              { screen: 'screen-tcas',       nav: 'learn' },    // v1.19.0 ติวสอบ TGAT / A-Level (public/js/tcas.js)
    'tcas-play':       { screen: 'screen-tcas',       nav: 'learn' },    // ภาษาอังกฤษเพื่อการทำงาน (public/js/work.js)
    'raid':            { screen: 'screen-raid',       nav: 'play' },
    'calm':            { screen: 'screen-calm',       nav: 'play' },     // v1.41.0 จุดพักใจ (ล็อบบี้สาธารณะ · เลเวลใจสงบ)
    'wordtiles':       { screen: 'screen-wordtiles',  nav: 'play' },     // v1.39.0 Word Tiles เกมเรียงคำบนกระดาน (public/js/wordtiles.js)
    'crossword':       { screen: 'screen-crossword',  nav: 'play' },     // v1.29.0 Crossword เล่นกับเพื่อน (public/js/crossword.js)     // v1.27.0 World Raid Boss (public/js/raid.js)
    'draw':            { screen: 'screen-raid',       nav: 'play' },     // ลิงก์เก่า วาดทายศัพท์ (นำออกแล้ว v1.27.0) → World Raid
    'draw-room':       { screen: 'screen-raid',       nav: 'play' },
    'endless':         { screen: 'screen-endless',    nav: 'play' },     // v1.21.0 ทายศัพท์ไม่รู้จบ
    'frames':          { screen: 'screen-frames',     nav: 'profile' },  // v1.21.0 กรอบโปรไฟล์/กรอบแชท/รางวัลเลเวล
    'themes':          { screen: 'screen-themes',     nav: 'learn' },
    phrases:           { screen: 'screen-phrases',    nav: 'learn' },    // v1.32.0 Collocations + Phrasal Verbs (public/js/phrases.js)    // v1.12.0 หมวดคำศัพท์ตามเทศกาล (public/js/themevocab.js)
    'flashcards':      { screen: 'screen-flashcards', nav: 'learn' },    // v1.17.0 Flashcard ดาวน์โหลด (public/js/flashcards.js)
    'atlas':           { screen: 'screen-atlas',      nav: 'learn' },    // v1.14.0 Word Atlas — Vocabulary Quiz A–Z (public/js/wordatlas.js)
    'write':           { screen: 'screen-write',      nav: 'grammar' },  // Writing Studio (public/js/studio.js · ไม่ใช้ AI)
    'help':            { screen: 'screen-help',       nav: 'grammar' },  // ผู้ช่วยค้นคำตอบ (public/js/studio.js · ไม่ใช้ AI)
    'graded':          { screen: 'screen-graded',     nav: 'learn' },    // Graded Reading & Listening (public/js/graded.js)
    'toeic-p5':        { screen: 'screen-toeic5',     nav: 'learn' },   // Reading Part 5 (public/js/toeic5.js)
    'toeic-p5-review': { screen: 'screen-toeic5',     nav: 'learn' },
    'toeic-p5-play':   { screen: 'screen-toeic5-play', nav: 'learn' },
    'toeic-p6':        { screen: 'screen-toeic6',     nav: 'learn' },   // Reading Part 6 (public/js/toeic6.js)
    'toeic-p6-review': { screen: 'screen-toeic6',     nav: 'learn' },
    'toeic-p6-play':   { screen: 'screen-toeic6-play', nav: 'learn' },
    'toeic-p7':        { screen: 'screen-toeic7',     nav: 'learn' },   // Reading Part 7 (public/js/toeic7.js)
    'toeic-p7-review': { screen: 'screen-toeic7',     nav: 'learn' },
    'toeic-p7-play':   { screen: 'screen-toeic7-play', nav: 'learn' },
    placement:    { screen: 'screen-placement',     nav: 'learn' },
    play:         { screen: 'screen-play',          nav: 'play' },
    battle:       { screen: 'screen-battle-home',   nav: 'play' },
    friends:      { screen: 'screen-friends',       nav: 'play' },
    leaderboard:  { screen: 'screen-leaderboard',   nav: 'play' },
    chat:         { screen: 'screen-chat',          nav: 'play' },
    ranked:       { screen: 'screen-ranked',        nav: 'ranked' },
    'ranked-journey': { screen: 'screen-ranked-journey', nav: 'ranked' },
    'ranked-leaderboard': { screen: 'screen-ranked-leaderboard', nav: 'ranked' },
    'ranked-history': { screen: 'screen-ranked-history', nav: 'ranked' },
    event:        { screen: 'screen-event',         nav: 'play' },
    festival:     { screen: 'screen-festival',      nav: 'play' },      // Halloween Costume Festival 2026 (public/js/festival.js)
    christmas:    { screen: 'screen-christmas',     nav: 'play' },      // v1.25.0 Christmas 2026 Event Hub (public/js/christmas.js)
    'new-year':   { screen: 'screen-newyear',       nav: 'play' },      // v1.43.0 New Year 2570 Event Hub (public/js/newyear.js)
    profile:      { screen: 'screen-profile',       nav: 'profile' },
    avatar:       { screen: 'screen-avatar',        nav: 'profile' },   // v1.8.0 Avatar / Coin / Shop (public/js/avatar.js)
    wardrobe:     { screen: 'screen-wardrobe',      nav: 'profile' },
    shop:         { screen: 'screen-shop',          nav: 'profile' },
    coins:        { screen: 'screen-coins',         nav: 'profile' },
    achievements: { screen: 'screen-achievements',  nav: 'profile' },
    stats:        { screen: 'screen-stats',         nav: 'profile' },
    privacy:      { screen: 'screen-privacy',       nav: 'profile' },   // Profile → Settings → Privacy
    user:         { screen: 'screen-user',          nav: 'play' },      // โปรไฟล์ผู้ใช้อื่น #/user/:id (ตรวจสิทธิ์ที่ /api/profile)
    admin:        { screen: 'screen-admin',         nav: 'profile' },
  };
  // หา path จาก screen id (ย้อนกลับ)
  const SCREEN_TO_PATH = {};
  // v1.16.0: หน้าที่ถูกนำออก — ลิงก์เดิม (บุ๊กมาร์ก/แจ้งเตือนเก่า) พากลับหน้าหลักพร้อมข้อความ แทนหน้าว่าง
  const REMOVED_ROUTES = { world: 'EnglishQuest World ปิดให้บริการแล้ว — ตัวละครของคุณย้ายมาอยู่ที่ Lobby หน้าหลัก' };
  Object.entries(ROUTES).forEach(([path, v]) => { SCREEN_TO_PATH[v.screen] = path; });
  SCREEN_TO_PATH['screen-raid'] = 'raid';   // v1.27.1 ลิงก์เก่า draw/draw-room ชี้มาหน้าเดียวกัน — แถบที่อยู่ต้องเป็น #/raid (เดิมกลายเป็น #/draw-room)

  // หน้าจอที่ "ไม่ควรโชว์ nav ล่าง" (กำลังทำกิจกรรมเต็มจอ)
  const NAV_HIDDEN_SCREENS = new Set([
    'screen-game', 'screen-summary',
    'screen-gl-practice', 'screen-gl-placement', 'screen-gl-lesson', 'screen-c2-lesson', 'screen-c2-practice', 'screen-picquest', 'screen-toeic-play', 'screen-toeic2-play', 'screen-toeic34-play', 'screen-toeic5-play', 'screen-toeic6-play', 'screen-toeic7-play', 'screen-speak-play',
    'screen-grammar-lesson', 'screen-grammar-quiz', 'screen-grammar-result',
    'screen-battle-lobby', 'screen-battle-play', 'screen-battle-result',
    'screen-placement', 'screen-assessment', 'screen-ranked-match',
    'screen-calm',   // v1.41.0 จุดพักใจ: ฉากเต็มจอ (มีปุ่มกลับเอง)
  ]);

  let suppressHashSync = false; // กัน loop ตอนอัปเดต hash เอง
  // hash ที่แอปเพิ่งเขียนเอง — event hashchange ที่ตามมา (มาแบบ async) ไม่ต้องเปิดหน้าซ้ำ
  let selfSetHash = null;

  function showScreen(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.add('hidden'));
    const el = document.getElementById(id);
    if (el) el.classList.remove('hidden');

    updateNavUI(id);
    window.dispatchEvent(new CustomEvent('eq:screen', { detail: { id } })); // ระบบเสียงกลางใช้หยุดเพลงเมื่อออกจาก Ranked

    // อัปเดต URL hash ให้ตรงกับหน้า (ถ้ามี path) โดยไม่ยิง event ซ้ำ
    // hash ปัจจุบันชี้ไปหน้าจอนี้อยู่แล้ว (เช่น #/toeic-p3-play/12 กับหน้าจอที่ใช้ร่วมกันหลาย path) → ไม่เขียนทับ
    const curPath = window.location.hash.replace(/^#\/?/, '').split('/')[0];
    const path = ROUTES[curPath] && ROUTES[curPath].screen === id ? null : SCREEN_TO_PATH[id];
    if (path && !suppressHashSync) {
      const target = `#/${path}`;
      // hash ที่เจาะจงกว่า (เช่น #/c2-lesson/C2-words-1) ถือว่าตรงแล้ว — ไม่เขียนทับ (กันเปิดหน้าซ้ำจาก hashchange)
      if (window.location.hash !== target && !window.location.hash.startsWith(`${target}/`)) {
        suppressHashSync = true;
        selfSetHash = target;
        window.location.hash = target;
        suppressHashSync = false;
      }
    }
  }

  function updateNavUI(screenId) {
    const nav = document.getElementById('bottom-nav');
    if (!nav) return;
    // ซ่อน nav ตอนทำกิจกรรมเต็มจอ หรือตอนยังไม่ล็อกอิน
    const hide = NAV_HIDDEN_SCREENS.has(screenId) || !state.token;
    nav.classList.toggle('hidden', hide);

    const activeNav = (ROUTES[SCREEN_TO_PATH[screenId]] || {}).nav || null;
    nav.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.nav === activeNav);
    });
  }

  // ผูก event แบบปลอดภัย: ถ้าไม่มี element (ถูกย้าย/ลบจากหน้า) ข้ามไป — ไม่ทำให้ทั้งแอปพังตอนโหลด
  function on(id, evt, fn) {
    const el = document.getElementById(id);
    if (el) el.addEventListener(evt, fn);
    return el;
  }

  // ไปยัง path (ใช้โดยปุ่ม nav) — เรียกฟังก์ชันเปิดหน้าที่เหมาะสม
  // เพื่อให้หน้าที่ต้องโหลดข้อมูล (vocab/friends/leaderboard) ทำงานครบ
  // ตัวกั้นการออกจากหน้าเกม (เช่น Ranked Match ที่ยังเล่นอยู่) — คืน true = หยุดการนำทาง (ตัวกั้นแสดงกล่องยืนยันเอง)
  let leaveGuard = null;
  function navigateTo(path) {
    if (leaveGuard && leaveGuard(path)) return;
    if (path === 'world-chat') {   // v1.17.0: ลิงก์เดิมของหน้าแชทโลก → หน้าแรก + เปิดแผงแชท
      openHome(); if (window.location.hash !== '#/home') history.replaceState(null, '', '#/home');
      if (window.EQWorldChat) window.EQWorldChat.open();
      return;
    }
    if (REMOVED_ROUTES[path]) {
      toast(REMOVED_ROUTES[path], 'info'); openHome();
      if (window.location.hash !== '#/home') history.replaceState(null, '', '#/home');   // ลบลิงก์เดิมออกจากแถบที่อยู่ (กด Back ไม่วนกลับมา)
      return;
    }
    switch (path) {
      case 'home': openHome(); break;
      case 'learn': openPath(); break;
      case 'review': openDueReview(); break;   // v1.10.0: ทบทวนคำที่ถึงกำหนด (SRS) — ระดับที่ค้างมากสุดก่อน
      case 'play': openPlay(); break;
      case 'profile': openProfile(); profileTab(window.location.hash === '#/profile/settings' ? 'settings' : 'overview'); break;
      case 'vocab': openPath(); break; // ปุ่มคำศัพท์ไปเส้นทางการเรียน (แผนที่ระดับเดิมยังเข้าได้จากในนั้น)
      case 'path': openPath(); break;
      case 'words': openVocab(); break;
      case 'battle':
        document.getElementById('battle-error').textContent = '';
        showScreen('screen-battle-home');
        break;
      case 'friends': openFriends(); break;
      case 'chat': openChat(); break;
      case 'leaderboard':
        showScreen('screen-leaderboard');
        loadLeaderboard();
        break;
      case 'grammar': if (window.EQGrammar) window.EQGrammar.open('hub'); else openGrammarList(); break;
      case 'grammar-topic': case 'grammar-lesson': case 'grammar-practice': case 'grammar-placement': case 'grammar-mistakes': case 'grammar-progress': case 'grammar-writing':
        if (window.EQGrammar) window.EQGrammar.open(path.replace('grammar-', ''), window.location.hash.split('/')[2] || null); break;
      case 'grammar-classic': openGrammarList(); break;
      case 'c2': case 'c2-lesson': case 'c2-practice':
        if (window.EQC2) window.EQC2.open(path === 'c2' ? 'hub' : path.replace('c2-', ''), window.location.hash.split('/')[2] || null); break;
      case 'toeic': case 'toeic-p1': case 'toeic-p1-review': case 'toeic-p1-vocab': case 'toeic-p1-play':
        if (window.EQToeic) window.EQToeic.open(path === 'toeic' ? 'hub' : path === 'toeic-p1' ? 'p1' : path.replace('toeic-p1-', ''), window.location.hash.split('/')[2] || null); break;
      case 'toeic-p2': case 'toeic-p2-review': case 'toeic-p2-play':
        if (window.EQToeic2) window.EQToeic2.open(path === 'toeic-p2' ? 'p2' : path.replace('toeic-p2-', ''), window.location.hash.split('/')[2] || null); break;
      case 'toeic-p3': case 'toeic-p3-review': case 'toeic-p3-play': case 'toeic-p4': case 'toeic-p4-review': case 'toeic-p4-play':
        if (window.EQToeic34) window.EQToeic34.open(Number(path[7]), path.length === 8 ? 'p' : path.slice(9), window.location.hash.split('/')[2] || null); break;
      case 'flashcards': if (window.EQFlashcards) window.EQFlashcards.open(); break;
      case 'atlas':
        if (window.EQWordAtlas) window.EQWordAtlas.open(window.location.hash.startsWith('#/atlas') ? window.location.hash : '#/atlas'); break;
      case 'phrases':
        if (window.EQPhrases) window.EQPhrases.open(window.location.hash.split('/').slice(2)); break;
      case 'themes':
        if (window.EQThemeVocab) window.EQThemeVocab.open(window.location.hash.startsWith('#/themes/') ? window.location.hash.split('/')[2] : null); break;
      case 'tcas': case 'tcas-play':
        if (window.EQTcas) window.EQTcas.open(path === 'tcas-play' ? window.location.hash.split('/')[2] || null : null); break;
      case 'endless': if (window.EQEndless) window.EQEndless.open(); break;
      case 'frames': if (window.EQCos) window.EQCos.open(window.location.hash.split('/')[2] || null); break;
      case 'draw': case 'draw-room':   // v1.27.0 วาดทายศัพท์นำออกแล้ว — ลิงก์เก่า/คำเชิญเก่าพาไป World Raid
        try { history.replaceState(null, '', '#/raid'); } catch (_) { /* - */ }
        if (window.EQRaid) window.EQRaid.open(); break;
      case 'raid': if (window.EQRaid) window.EQRaid.open(); break;
      case 'calm': if (window.EQCalm) window.EQCalm.open(); break;
      case 'crossword': if (window.EQCrossword) window.EQCrossword.open(); break;
      case 'wordtiles': if (window.EQWordTiles) window.EQWordTiles.open(); break;
      case 'work':
        if (window.EQWork) window.EQWork.open(window.location.hash.startsWith('#/work/') ? window.location.hash.split('/')[2] : null); break;
      case 'dashboard': case 'premium':   // #/premium = ลิงก์เก่า → แดชบอร์ดการเรียน
        if (window.EQDashboard) window.EQDashboard.open(); break;
      case 'write':
        if (window.EQStudio) window.EQStudio.openWrite(); break;
      case 'help':
        if (window.EQStudio) window.EQStudio.openHelp(); break;
      case 'graded':
        if (window.EQGraded) window.EQGraded.open(window.location.hash.startsWith('#/graded/') ? window.location.hash.slice('#/graded/'.length) : null); break;
      case 'toeic-weak':
        if (window.EQToeicWeak) window.EQToeicWeak.open(); break;
      case 'toeic-academy':
        if (window.EQToeicAcademy) window.EQToeicAcademy.open(window.location.hash.startsWith('#/toeic-academy/') ? window.location.hash.split('/')[2] : null); break;
      case 'toeic-full':
        if (window.EQToeicFull) window.EQToeicFull.open(window.location.hash.startsWith('#/toeic-full/') ? window.location.hash.split('/')[2] : null); break;
      case 'toeic-p5': case 'toeic-p5-review': case 'toeic-p5-play':
        if (window.EQToeic5) window.EQToeic5.open(path === 'toeic-p5' ? 'p5' : path.replace('toeic-p5-', ''), window.location.hash.split('/')[2] || null); break;
      case 'toeic-p6': case 'toeic-p6-review': case 'toeic-p6-play':
        if (window.EQToeic6) window.EQToeic6.open(path === 'toeic-p6' ? 'p6' : path.replace('toeic-p6-', ''), window.location.hash.split('/')[2] || null); break;
      case 'toeic-p7': case 'toeic-p7-review': case 'toeic-p7-play':
        if (window.EQToeic7) window.EQToeic7.open(path === 'toeic-p7' ? 'p7' : path.replace('toeic-p7-', ''), window.location.hash.split('/')[2] || null); break;
      case 'speak': case 'speak-play':
        if (window.EQSpeak) window.EQSpeak.open(path === 'speak' ? 'hub' : 'play', decodeURIComponent(window.location.hash.split('/').slice(2).join('/') || '') || null); break;
      case 'picquest':
        if (window.EQPicQuest) window.EQPicQuest.open(window.location.hash.split('/')[2] || null); break;
      case 'ipa':   // v1.34.0 IPA Quest 2.0 (อ่านเส้นทางย่อยจาก location.hash เอง)
        if (window.EQIpaQuest) window.EQIpaQuest.open(); break;
      case 'admin': openAdmin(); break;
      case 'avatar': case 'wardrobe': case 'shop': case 'coins': case 'achievements': case 'stats': case 'privacy': case 'user':
        if (window.EQAvatar) window.EQAvatar.open(path, window.location.hash.split('/')[2] || null); break;
      case 'placement': openPlacement(); break;
      case 'ranked': if (window.EQRanked) window.EQRanked.openLobby(); break;
      case 'ranked-journey': if (window.EQRanked) window.EQRanked.openJourney(); break;
      case 'ranked-leaderboard': if (window.EQRanked) window.EQRanked.openLeaderboard(); break;
      case 'ranked-history': if (window.EQRanked) window.EQRanked.openHistory(); break;
      case 'event': if (window.EQEvent) window.EQEvent.open(); break;
      case 'festival': if (window.EQFestival) window.EQFestival.open(); break;
      case 'christmas': if (window.EQChristmas) window.EQChristmas.open(); else openHome(); break;
      case 'new-year': if (window.EQNewYear) window.EQNewYear.open(); else openHome(); break;
      default: openHome();
    }
  }

  // ตอบสนองเมื่อ hash เปลี่ยน (ปุ่ม Back/Forward หรือเปิดลิงก์ตรง)
  function handleHashChange() {
    if (suppressHashSync) return;
    if (selfSetHash && window.location.hash === selfSetHash) { selfSetHash = null; return; }
    selfSetHash = null;
    if (!state.token) return; // ยังไม่ล็อกอิน ไม่ต้อง route
    const raw = window.location.hash.replace(/^#\/?/, '');
    const path = raw.split('/')[0] === 'review' ? 'learn' : raw.split('/')[0];
    if (ROUTES[path] || REMOVED_ROUTES[path] || path === 'world-chat') {
      if (leaveGuard && leaveGuard(path)) return; // ปุ่ม Back ระหว่างเกม -> ถามยืนยันก่อน
      suppressHashSync = true;
      navigateTo(path);
      suppressHashSync = false;
    }
  }
  // v1.22.2 จำหน้าก่อนหน้า (hash) — หน้ากิจกรรม/เทศกาลใช้ทำปุ่ม "กลับ" ให้กลับหน้าที่เข้ามาจริง (เดิม history.back() วนกลับไปหน้าลูก เช่น เรื่องอ่าน)
  let curHashSeen = window.location.hash; let prevHashSeen = null;
  window.addEventListener('hashchange', () => { if (window.location.hash !== curHashSeen) { prevHashSeen = curHashSeen; curHashSeen = window.location.hash; } });
  window.addEventListener('hashchange', handleHashChange);
  // หน้าที่นับเป็น "ต้นทาง" ได้ (เมนูหลัก) — หน้าลูก เช่น เรื่องอ่าน/ตู้เสื้อผ้า/ด่าน ไม่นับ จะได้ไม่วนกลับไปหน้าลูก
  const ORIGIN_PATHS = new Set(['home', 'learn', 'path', 'play', 'ranked', 'profile', 'leaderboard', 'grammar', 'friends', 'chat', 'words', 'vocab', 'event', 'festival', 'christmas', 'new-year']);
  const pathOf = (h) => String(h || '').replace(/^#\/?/, '').split('/')[0];
  /** เรียกตอนเปิดหน้า key: จำหน้าที่เข้ามา (ถ้าเป็นเมนูหลัก) */
  function rememberOrigin(key) {
    const from = pathOf(curHashSeen) === key ? prevHashSeen : curHashSeen;   // เปิดด้วย navigateTo: hashchange ของหน้านี้ยังไม่มา
    const p = pathOf(from);
    if (!from || p === key || !ORIGIN_PATHS.has(p)) return;
    try { sessionStorage.setItem(`eq_back_${key}`, from); } catch (_) { /* โหมดส่วนตัว */ }
  }
  /** ปุ่ม "กลับ" ของหน้า key: ไปหน้าที่เข้ามา · ไม่รู้ = หน้าแรก */
  function goBackFrom(key) {
    let to = null;
    try { to = sessionStorage.getItem(`eq_back_${key}`); } catch (_) { /* โหมดส่วนตัว */ }
    const p = pathOf(to);
    if (to && p !== key && ORIGIN_PATHS.has(p)) { if (window.location.hash === to) navigateTo(p); else window.location.hash = to; }
    else navigateTo('home');
  }

  // ผูกปุ่ม nav ล่าง
  document.getElementById('bottom-nav').addEventListener('click', (e) => {
    const btn = e.target.closest('.nav-item');
    if (!btn) return;
    navigateTo(btn.dataset.nav);
  });

  function showAuth() {
    document.getElementById('app-shell').classList.add('hidden');
    document.getElementById('screen-auth').classList.remove('hidden');
    const nav = document.getElementById('bottom-nav');
    if (nav) nav.classList.add('hidden');
    window.dispatchEvent(new CustomEvent('eq:auth', { detail: { visible: true } }));   // เปิดพื้นหลัง Parallax
  }

  function showApp() {
    document.getElementById('screen-auth').classList.add('hidden');
    document.getElementById('app-shell').classList.remove('hidden');
    window.dispatchEvent(new CustomEvent('eq:auth', { detail: { visible: false } }));  // หยุดพื้นหลัง Parallax (ไม่กินแบตเตอรี่)
    // v1.8.0: ตัวละคร Avatar ทุกที่ + ชิป Coin · v1.10.0: ถ้า avatar.js ยังโหลดไม่เสร็จ รอ DOMContentLoaded (avatar.js ก็เริ่มเองเมื่อโหลดเสร็จ)
    const startAvatar = () => {
      if (window.EQAvatar) window.EQAvatar.start();
      // v1.21.0 มีรางวัลเลเวลค้างรับ (รวมผู้ใช้เดิมที่เลเวลเกินแล้ว) → แจ้งครั้งเดียวพร้อมปุ่ม "รับรางวัล"
      if (window.EQCos) setTimeout(() => window.EQCos.checkPending({ toast: true }), 2500);
    };
    if (window.EQAvatar) setTimeout(startAvatar, 0);
    else document.addEventListener('DOMContentLoaded', startAvatar, { once: true });
  }

  // ---------------------------------------------------------------
  // Auth tabs
  // ---------------------------------------------------------------
  const tabLogin = document.getElementById('tab-login');
  const tabRegister = document.getElementById('tab-register');
  const formLogin = document.getElementById('form-login');
  const formRegister = document.getElementById('form-register');
  const formForgot = document.getElementById('form-forgot');
  const formReset = document.getElementById('form-reset');
  const authTabs = document.querySelector('#screen-auth .tabs');

  // สลับแผงในการ์ดล็อกอิน: 'login' | 'register' | 'forgot' | 'reset'
  function showAuthPanel(which) {
    [formLogin, formRegister, formForgot, formReset].forEach((f) => f.classList.add('hidden'));
    // แท็บโชว์เฉพาะตอนล็อกอิน/สมัคร
    authTabs.classList.toggle('hidden', which === 'forgot' || which === 'reset');
    if (which === 'login') {
      formLogin.classList.remove('hidden');
      tabLogin.classList.add('active');
      tabRegister.classList.remove('active');
    } else if (which === 'register') {
      formRegister.classList.remove('hidden');
      tabRegister.classList.add('active');
      tabLogin.classList.remove('active');
    } else if (which === 'forgot') {
      formForgot.classList.remove('hidden');
    } else if (which === 'reset') {
      formReset.classList.remove('hidden');
    }
    const WELCOME = { login: ['Welcome Back', 'เข้าสู่ระบบเพื่อเรียนต่อจากที่ค้างไว้'], register: ['Create your account', 'สมัครฟรี แล้วเริ่มผจญภัยจาก A1 ถึง C1'],
      forgot: ['Forgot Password', 'รับลิงก์ตั้งรหัสผ่านใหม่ทางอีเมล'], reset: ['Set a new password', 'ตั้งรหัสผ่านใหม่สำหรับบัญชีของคุณ'] };
    const [wt, ws] = WELCOME[which] || WELCOME.login;
    document.getElementById('auth-welcome-title').textContent = wt;
    document.getElementById('auth-welcome-sub').textContent = ws;
    // ปุ่ม Google: แท็บสมัคร = "สมัครด้วย Google" · แท็บเข้าสู่ระบบ = "ลงชื่อเข้าใช้ด้วย Google" (ระบบเดียวกัน — บัญชีใหม่ถูกสร้างให้อัตโนมัติ)
    if ((which === 'login' || which === 'register') && googleState.clientId && googleState.ready) {
      renderGoogleButton(document.getElementById('google-btn'), onGoogleCredential, which === 'register' ? 'signup_with' : 'signin_with').catch(() => {});
      document.getElementById('google-divider-text').textContent = which === 'register' ? 'หรือสมัครด้วยอีเมล' : 'หรือใช้อีเมล';
    }
  }

  tabLogin.addEventListener('click', () => showAuthPanel('login'));
  tabRegister.addEventListener('click', () => showAuthPanel('register'));
  document.getElementById('btn-forgot').addEventListener('click', () => {
    document.getElementById('forgot-error').textContent = '';
    document.getElementById('forgot-success').classList.add('hidden');
    // เติมอีเมลให้อัตโนมัติถ้าผู้ใช้พิมพ์อีเมลไว้ในช่องล็อกอินแล้ว
    const typed = document.getElementById('login-identifier').value.trim();
    if (typed.includes('@')) document.getElementById('forgot-email').value = typed;
    showAuthPanel('forgot');
  });
  document.getElementById('btn-back-login').addEventListener('click', () => showAuthPanel('login'));
  document.getElementById('btn-reset-cancel').addEventListener('click', () => {
    clearResetParam();
    showAuthPanel('login');
  });

  // ---- ขอลิงก์ตั้งรหัสผ่านใหม่ ----
  formForgot.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('forgot-email').value.trim();
    const errEl = document.getElementById('forgot-error');
    const okEl = document.getElementById('forgot-success');
    const btn = document.getElementById('forgot-submit');
    errEl.textContent = '';
    okEl.classList.add('hidden');
    btn.disabled = true;
    try {
      const res = await api('/auth/forgot-password', { method: 'POST', body: { email } });
      okEl.textContent = res.message;
      okEl.classList.remove('hidden');
      if (res.mailEnabled === false) {
        okEl.textContent += ' (หมายเหตุ: ระบบยังส่งอีเมลไม่ได้ในตอนนี้ — กรุณาติดต่อผู้ดูแลระบบ)';
      }
    } catch (err) {
      errEl.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  });

  // ---- ตั้งรหัสผ่านใหม่ ----
  let resetToken = null;

  function clearResetParam() {
    resetToken = null;
    // ลบ ?reset=... ออกจาก URL เพื่อไม่ให้โทเคนค้างอยู่ในช่องที่อยู่เว็บ
    if (window.history && window.history.replaceState) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }

  formReset.addEventListener('submit', async (e) => {
    e.preventDefault();
    const p1 = document.getElementById('reset-password').value;
    const p2 = document.getElementById('reset-password2').value;
    const errEl = document.getElementById('reset-error');
    const btn = document.getElementById('reset-submit');
    errEl.textContent = '';
    if (p1 !== p2) {
      errEl.textContent = 'รหัสผ่านทั้งสองช่องไม่ตรงกัน';
      return;
    }
    if (p1.length < authConfig.minPasswordLength) {
      errEl.textContent = `รหัสผ่านต้องมีอย่างน้อย ${authConfig.minPasswordLength} ตัวอักษร`;
      return;
    }
    btn.disabled = true;
    try {
      const { token, user } = await api('/auth/reset-password', {
        method: 'POST',
        body: { token: resetToken, password: p1 },
      });
      clearResetParam();
      toast('ตั้งรหัสผ่านใหม่เรียบร้อย ยินดีต้อนรับกลับ!', 'success');
      onAuthSuccess(token, user);
    } catch (err) {
      errEl.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  });

  // ถ้าเปิดเว็บมาพร้อม ?reset=<token> ให้เช็คลิงก์แล้วโชว์ฟอร์มตั้งรหัสใหม่

  // ---------- ยืนยันอีเมล ----------
  let verifyIdentifier = null;
  function showVerifyPanel(email, identifier) {
    verifyIdentifier = identifier;
    [formLogin, formRegister, formForgot, formReset].forEach((f) => f.classList.add('hidden'));
    authTabs.classList.add('hidden');
    document.getElementById('google-auth').classList.add('hidden');
    document.getElementById('verify-email-to').textContent = email;
    document.getElementById('verify-msg').textContent = '';
    document.getElementById('auth-verify-panel').classList.remove('hidden');
  }
  async function resendVerification(identifier, msgEl, btn) {
    btn.disabled = true;
    try {
      const r = await api('/auth/resend-verification', { method: 'POST', body: identifier ? { identifier } : {} });
      msgEl.textContent = r.message;
      msgEl.classList.add('form-ok');
    } catch (err) {
      msgEl.textContent = err.message;
      msgEl.classList.remove('form-ok');
    } finally {
      setTimeout(() => { btn.disabled = false; }, 4000); // กันกดรัว
    }
  }
  document.getElementById('verify-resend').addEventListener('click', (e) => {
    resendVerification(verifyIdentifier, document.getElementById('verify-msg'), e.currentTarget);
  });
  document.getElementById('verify-back').addEventListener('click', () => {
    document.getElementById('auth-verify-panel').classList.add('hidden');
    if (googleState.clientId) document.getElementById('google-auth').classList.remove('hidden');
    showAuthPanel('login');
  });
  document.getElementById('login-resend').addEventListener('click', (e) => {
    const id = document.getElementById('login-identifier')?.value.trim();
    resendVerification(id, document.getElementById('login-error'), e.currentTarget);
  });
  // ลิงก์ในอีเมล: /?verify=<token> -> ยืนยันแล้วเข้าสู่ระบบทันที
  async function checkVerifyLink() {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('verify');
    if (!token) return false;
    history.replaceState(null, '', window.location.pathname + window.location.hash); // ไม่ทิ้ง token ใน URL
    try {
      const r = await api('/auth/verify-email', { method: 'POST', body: { token } });
      onAuthSuccess(r.token, r.user);
      toast('ยืนยันอีเมลเรียบร้อย — ยินดีต้อนรับ!', 'success');
    } catch (err) {
      showAuth();
      showAuthPanel('login');
      document.getElementById('login-error').textContent = err.message;
    }
    return true;
  }
  // แถบชวนยืนยันอีเมล (บัญชีที่ยังไม่ยืนยันแต่ไม่ถูกบังคับ เช่น ผู้ใช้เดิม)
  function renderVerifyBanner() {
    const b = document.getElementById('verify-banner');
    if (!b) return;
    b.classList.toggle('hidden', !state.user || state.user.emailVerified !== false);
  }
  on('verify-banner-send', 'click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const r = await api('/auth/resend-verification', { method: 'POST', body: {} });
      toast(r.message, 'success');
    } catch (err) { toast(err.message, 'error'); }
    setTimeout(() => { btn.disabled = false; }, 4000);
  });
  async function checkResetLink() {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('reset');
    if (!token) return false;
    showAuth();
    try {
      const res = await api(`/auth/reset-password/${encodeURIComponent(token)}`);
      resetToken = token;
      document.getElementById('reset-greeting').textContent =
        `สวัสดีคุณ ${res.username} — ตั้งรหัสผ่านใหม่ได้เลย`;
      showAuthPanel('reset');
    } catch (err) {
      clearResetParam();
      showAuthPanel('login');
      document.getElementById('login-error').textContent = err.message;
    }
    return true;
  }

  formLogin.addEventListener('submit', async (e) => {
    e.preventDefault();
    const identifier = document.getElementById('login-identifier').value.trim();
    const password = document.getElementById('login-password').value;
    const errEl = document.getElementById('login-error');
    const btn = document.getElementById('login-submit');
    errEl.textContent = '';
    btn.disabled = true;
    try {
      const { token, user } = await api('/auth/login', { method: 'POST', body: { identifier, password } });
      onAuthSuccess(token, user);
    } catch (err) {
      errEl.textContent = err.message;
      document.getElementById('login-resend').classList.toggle('hidden', err.code !== 'EMAIL_NOT_VERIFIED');
    } finally {
      btn.disabled = false;
    }
  });

  formRegister.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('reg-username').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const password = document.getElementById('reg-password').value;
    const errEl = document.getElementById('register-error');
    const btn = document.getElementById('register-submit');
    errEl.textContent = '';
    btn.disabled = true;
    try {
      const res = await api('/auth/register', { method: 'POST', body: { username, email, password } });
      if (res.requiresVerification) {
        showVerifyPanel(res.email, username);
        return;
      }
      onAuthSuccess(res.token, res.user);
      toast('สร้างบัญชีสำเร็จ! ยินดีต้อนรับ', 'success');
    } catch (err) {
      errEl.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  });

  /** ออกจากระบบเครื่องนี้: ลบ cookie ฝั่งเซิร์ฟเวอร์ + ธงในเครื่อง */
  function serverLogout() {
    flagSet(false);
    fetch(`${API}/auth/logout`, { method: 'POST', credentials: 'same-origin', headers: { 'X-EQ-CSRF': '1' } }).catch(() => {});
  }
  function onAuthSuccess(token, user) {
    // v1.25.2 เซิร์ฟเวอร์ตั้ง httpOnly cookie ให้แล้วในคำตอบเดียวกัน → หน้าเว็บไม่เก็บ token เอง (สคริปต์อ่านไม่ได้)
    state.token = COOKIE;
    state.user = user;
    flagSet(true);
    renderHud();
    showApp();
    openHome();
    rtConnect();      // เริ่มเชื่อมต่อ realtime หลังล็อกอินสำเร็จ
    syncThemes();
    if (window.EQEvent) window.EQEvent.refresh();
    if (window.EQFestival) window.EQFestival.refresh();
    loadFriendData(); // ดึงข้อมูลเพื่อนไว้โชว์ badge บนหน้าหลัก
    // v1.18.4 กลับมาที่แอป (สลับแท็บ/ปลดล็อกจอ) -> ดึงคำขอเพื่อนใหม่ (การเชื่อมต่อสดอาจหลุดระหว่างแอปอยู่เบื้องหลัง) · ไม่เกินทุก 30 วิ
    if (!window.__eqFrVis) {
      window.__eqFrVis = true;
      let lastFr = Date.now();
      document.addEventListener('visibilitychange', () => {
        if (document.hidden || !state.token || Date.now() - lastFr < 30000) return;
        lastFr = Date.now(); loadFriendData();
      });
    }
  }

  document.getElementById('btn-logout').addEventListener('click', () => {
    rtDisconnect();   // ตัดการเชื่อมต่อ realtime ก่อนออกจากระบบ
    state.token = null;
    state.user = null;
    serverLogout();
    showAuth();
  });

  // ---------------------------------------------------------------
  // HUD
  // ---------------------------------------------------------------
  function renderHud() {
    const u = state.user;
    if (!u) return;
    const hudAvatar = document.getElementById('hud-avatar');
    // v1.8.0: G.avatar + user id -> ตัวละคร Avatar (หรือรูปโปรไฟล์/สัตว์แบบเดิมถ้าผู้ใช้เลือก classic)
    hudAvatar.style.backgroundImage = '';
    hudAvatar.classList.toggle('has-image', Boolean(u.avatarImage));
    hudAvatar.innerHTML = G.avatar(u.avatar, u.avatarImage || null, '', u.id);
    document.getElementById('hud-username').textContent = u.username;
    document.getElementById('hud-level-tag').textContent = `LV.${u.level}`;
    const pct = Math.max(0, Math.min(100, Number(u.progressPercent) || 0));
    document.getElementById('hud-exp-fill').style.width = `${pct}%`;
    document.getElementById('hud-exp-label').textContent = `${u.expIntoLevel} / ${u.expForNextLevel} EXP`;
    // v1.28.1 แถบ EXP เล็กบนมือถือ (ผู้ใช้แจ้ง "exp progress bar ไม่แสดง" — แถบเต็มซ่อนบนจอ < 768px)
    const mini = document.getElementById('hud-mini-exp');
    if (mini) {
      document.getElementById('hud-mini-exp-fill').style.width = `${pct}%`;
      mini.setAttribute('aria-valuenow', String(pct));
      mini.title = `EXP ${u.expIntoLevel} / ${u.expForNextLevel}`;
    }
  }

  document.getElementById('hud-avatar').addEventListener('click', () => navigateTo('profile'));
  document.getElementById('hud-username').addEventListener('click', () => navigateTo('profile'));

  // ---------------------------------------------------------------
  // DIALOG / BOTTOM SHEET — component กลางของ popup ทุกชนิด
  // อัปเกรด overlay (.modal-overlay > .modal-card) ให้:
  //  - เลื่อนดูเนื้อหาได้เสมอ (เดิมเนื้อหายาวกว่าจอถูกตัดบน-ล่างและเลื่อนไม่ได้)
  //  - ปิดด้วย Esc / แตะพื้นหลัง · กัก focus ด้วย Tab · คืน focus เดิมเมื่อปิด
  //  - ล็อกการเลื่อนหน้าข้างหลัง · role="dialog" + aria-modal สำหรับ screen reader
  //  - variant 'sheet' = Bottom Sheet บนจอ < 768px (จอกว้างแสดงเป็น dialog กลางจอ)
  // ---------------------------------------------------------------
  const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  let openDialogs = 0;
  // กด Tab วนอยู่ในกล่อง (ไม่หลุดไปปุ่มข้างหลัง dialog)
  function trapTab(e, card) {
    if (e.key !== 'Tab') return;
    const items = Array.from(card.querySelectorAll(FOCUSABLE)).filter((el) => el.offsetParent !== null);
    if (items.length === 0) { e.preventDefault(); return; }
    const first = items[0]; const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  function makeDialog(overlay, { label, variant = 'center', onClose, closeButton = true } = {}) {
    const card = overlay.querySelector('.modal-card');
    if (closeButton && !card.querySelector('.sheet-close')) {
      // ปุ่มปิดมุมขวาบนแบบเดียวกันทุก dialog (ติดอยู่ด้านบนขณะเลื่อนเนื้อหา)
      card.insertAdjacentHTML('afterbegin', '<button class="sheet-close" type="button" aria-label="ปิด"><svg class="icon" aria-hidden="true"><use href="/assets/icons/icons.svg#x"></use></svg></button>');
      card.querySelector('.sheet-close').addEventListener('click', () => overlay.remove());
    }
    const opener = document.activeElement;
    overlay.classList.add('ui-overlay', variant === 'sheet' ? 'is-sheet' : 'is-center');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    if (label) card.setAttribute('aria-label', label);
    card.tabIndex = -1;
    openDialogs += 1;
    document.body.classList.add('dialog-open');

    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); overlay.remove(); return; }
      trapTab(e, card);
    };
    overlay.addEventListener('keydown', onKey);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });

    // ปิดผ่าน overlay.remove() ได้จากทุกที่ในโค้ดเดิม — ทำความสะอาดครบในจุดเดียว
    const nativeRemove = overlay.remove.bind(overlay);
    let closed = false;
    overlay.remove = () => {
      if (closed) return;
      closed = true;
      nativeRemove();
      openDialogs = Math.max(0, openDialogs - 1);
      if (openDialogs === 0) document.body.classList.remove('dialog-open');
      if (onClose) onClose();
      if (opener && typeof opener.focus === 'function' && document.contains(opener)) opener.focus({ preventScroll: true });
    };
    requestAnimationFrame(() => {
      const first = card.querySelector('[data-autofocus]') || card.querySelector(FOCUSABLE) || card;
      first.focus({ preventScroll: true });
    });
    return overlay;
  }


  function showProfileModal() {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';

    const optionsHtml = AVATARS.map((a) => {
      const selected = state.user && state.user.avatar === a.id ? ' selected' : '';
      return `<button class="avatar-option${selected}" data-avatar-id="${a.id}" type="button" aria-label="อวตาร${a.name}" aria-pressed="${selected ? 'true' : 'false'}">${G.avatar(a.id)}</button>`;
    }).join('');

    const hasCustomImage = !!(state.user && state.user.avatarImage);
    const previewContent = hasCustomImage
      ? `<img src="${escapeHtml(state.user.avatarImage)}" alt="รูปโปรไฟล์" />`
      : G.avatar(state.user.avatar);

    overlay.innerHTML = `
      <div class="modal-card">
        <h2>โปรไฟล์ของฉัน</h2>

        <p class="profile-section-label" style="margin-top:8px;">รูปโปรไฟล์</p>
        <div class="profile-pic-section">
          <div class="profile-pic-preview ${hasCustomImage ? 'has-image' : ''}" id="profile-pic-preview">
            ${previewContent}
          </div>
          <div class="profile-pic-controls">
            <input type="file" id="profile-pic-input" accept="image/png,image/jpeg,image/webp" style="display:none;" />
            <button class="btn btn-primary btn-sm" id="profile-pic-upload">${ic('camera', 'icon-sm')} อัปโหลดรูป</button>
            <button class="btn btn-secondary btn-sm ${hasCustomImage ? '' : 'hidden'}" id="profile-pic-remove">ลบรูป</button>
            <div class="profile-pic-hint">รองรับ PNG / JPG / WebP</div>
          </div>
        </div>
        <div class="form-error" id="profile-pic-error"></div>

        <p class="profile-section-label">ชื่อผู้ใช้</p>
        <div class="profile-username-row">
          <input type="text" id="profile-username-input" value="${escapeHtml(state.user.username)}" maxlength="20" />
          <button class="btn btn-primary" id="profile-username-save">บันทึก</button>
        </div>
        <div class="form-error" id="profile-username-error"></div>

        <p class="profile-section-label">หรือเลือกอวตารสำเร็จรูป</p>
        <div class="avatar-grid">${optionsHtml}</div>

        <p class="profile-section-label">บัญชี Google</p>
        <div class="profile-google" id="profile-google"><div class="loading-spinner"></div></div>

        <p class="profile-section-label">ความปลอดภัย</p>
        <button class="btn btn-secondary btn-block" id="profile-logout-all">ออกจากระบบทุกอุปกรณ์</button>
        <div class="profile-pic-hint" style="margin-top:6px;">ใช้เมื่อสงสัยว่ามีคนอื่นเข้าถึงบัญชี — อุปกรณ์อื่นจะหลุดทั้งหมด</div>

        <button class="btn btn-secondary btn-block" style="margin-top:18px;" id="profile-close">ปิด</button>
      </div>`;
    document.body.appendChild(overlay);

    overlay.querySelector('#profile-logout-all').addEventListener('click', () => logoutAllDevices(overlay));
    renderProfileGoogle(overlay);

    overlay.querySelectorAll('.avatar-option').forEach((btn) => {
      btn.addEventListener('click', () => selectAvatar(btn.dataset.avatarId, overlay));
    });
    overlay.querySelector('#profile-username-save').addEventListener('click', () => saveUsername(overlay));
    overlay.querySelector('#profile-username-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') saveUsername(overlay);
    });
    makeDialog(overlay, { label: 'แก้ไขโปรไฟล์และบัญชี', variant: 'sheet' });
    overlay.querySelector('#profile-close').addEventListener('click', () => overlay.remove());

    // Profile picture upload wiring
    const picInput = overlay.querySelector('#profile-pic-input');
    overlay.querySelector('#profile-pic-upload').addEventListener('click', () => picInput.click());
    picInput.addEventListener('change', (e) => handleAvatarUpload(e, overlay));
    overlay.querySelector('#profile-pic-remove').addEventListener('click', () => removeAvatarImage(overlay));
  }


  // ---------------------------------------------------------------
  // GOOGLE SIGN-IN (Google Identity Services — ป๊อปอัป ไม่ redirect)
  // ---------------------------------------------------------------
  const googleState = { clientId: null, loaded: null };
  // กติการหัสผ่านจากเซิร์ฟเวอร์ (ค่าเริ่มต้นตรงกับ MIN_PASSWORD_LEN ฝั่งเซิร์ฟเวอร์)
  const authConfig = { minPasswordLength: 8 };
  function applyPasswordRule(n) {
    if (!Number.isInteger(n) || n < 1) return;
    authConfig.minPasswordLength = n;
    document.querySelectorAll('[data-min-pw]').forEach((el) => { el.textContent = String(n); });
    document.querySelectorAll('[data-min-pw-input]').forEach((el) => { el.minLength = n; });
  }
  const GOOGLE_ERRORS = {
    AUTH_FAILED: 'ยืนยันตัวตนกับ Google ไม่สำเร็จ กรุณาลองใหม่',
    EMAIL_UNVERIFIED: 'อีเมลของบัญชี Google นี้ยังไม่ได้รับการยืนยัน',
    PROVIDER_ERROR: 'ติดต่อ Google ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง',
    NOT_CONFIGURED: 'ยังไม่ได้เปิดใช้การเข้าสู่ระบบด้วย Google',
    IDENTITY_IN_USE: 'บัญชี Google นี้เชื่อมกับผู้ใช้อื่นอยู่แล้ว',
  };

  function loadGoogleScript() {
    if (googleState.loaded) return googleState.loaded;
    googleState.loaded = new Promise((resolve, reject) => {
      const sc = document.createElement('script');
      sc.src = 'https://accounts.google.com/gsi/client';
      sc.async = true; sc.defer = true;
      sc.onload = () => resolve(window.google);
      sc.onerror = () => { googleState.loaded = null; reject(new Error('โหลดปุ่ม Google ไม่สำเร็จ')); };
      document.head.appendChild(sc);
    });
    return googleState.loaded;
  }

  // ปุ่ม Google ใช้ callback เดียวต่อหน้า — ตั้งใหม่ทุกครั้งก่อนวาดปุ่ม (หน้าเข้าสู่ระบบ / หน้าโปรไฟล์)
  const isDarkTheme = () => {
    const t = document.documentElement.dataset.theme;   // ธีมพิเศษ (data-skin) ใช้ฐานมืด
    return t === 'dark' || (!t && window.matchMedia('(prefers-color-scheme: dark)').matches);
  };
  async function renderGoogleButton(container, callback, text = 'continue_with') {
    googleState.last = { container, callback, text };   // จำไว้วาดใหม่เมื่อเปลี่ยนธีม
    const g = await loadGoogleScript();
    g.accounts.id.initialize({
      client_id: googleState.clientId, callback, ux_mode: 'popup',
      auto_select: false, cancel_on_tap_outside: true, use_fedcm_for_prompt: true,
    });
    container.innerHTML = '';
    g.accounts.id.renderButton(container, {
      // ธีมมืด = ปุ่มสีเข้มของ Google (ไม่เป็นแถบขาวโดดบนพื้นมืด)
      theme: isDarkTheme() ? 'filled_black' : 'outline', size: 'large', shape: 'pill', text, logo_alignment: 'left',
      width: Math.min(Math.max(container.clientWidth || 300, 200), 400), locale: 'th',
    });
  }

  async function initGoogleAuth() {
    try {
      const cfg = await api('/auth/config');
      googleState.clientId = cfg.googleClientId;
      applyPasswordRule(cfg.minPasswordLength);
    } catch (_) { googleState.clientId = null; }
    const box = document.getElementById('google-auth');
    if (!googleState.clientId) { box.classList.add('hidden'); return; } // ไม่ตั้งค่า = ระบบเดิมทำงานปกติ
    box.classList.remove('hidden');
    try {
      const onRegister = document.getElementById('tab-register').classList.contains('active');
      await renderGoogleButton(document.getElementById('google-btn'), onGoogleCredential, onRegister ? 'signup_with' : 'signin_with');
      googleState.ready = true;
    } catch (err) {
      document.getElementById('google-error').textContent = err.message;
    }
  }

  async function onGoogleCredential(resp) {
    const errEl = document.getElementById('google-error');
    const loading = document.getElementById('google-loading');
    errEl.textContent = '';
    loading.classList.remove('hidden');
    try {
      const { token, user, created } = await api('/auth/google', { method: 'POST', body: { credential: resp.credential } });
      onAuthSuccess(token, user);
      if (created) toast(`สร้างบัญชีใหม่แล้ว — ชื่อผู้ใช้ของคุณคือ ${user.username} (เปลี่ยนได้ในหน้าโปรไฟล์)`, 'success');
    } catch (err) {
      if (err.code === 'ACCOUNT_EXISTS') {
        // มีบัญชีอีเมลนี้อยู่แล้ว -> พาไปแท็บเข้าสู่ระบบ พร้อมบอกขั้นตอนเชื่อมบัญชี
        document.getElementById('tab-login').click();
        document.getElementById('login-error').textContent = err.message;
      } else {
        errEl.textContent = GOOGLE_ERRORS[err.code] || err.message;
      }
    } finally {
      loading.classList.add('hidden');
    }
  }

  async function renderProfileGoogle(overlay) {
    const box = overlay.querySelector('#profile-google');
    if (!googleState.clientId) {
      box.innerHTML = '<div class="profile-pic-hint">การเข้าสู่ระบบด้วย Google ยังไม่เปิดใช้</div>';
      return;
    }
    try {
      const { user } = await api('/auth/me');
      if (user.googleLinked) {
        box.innerHTML = `<div class="profile-google-linked">${ic('circle-check', 'icon-sm')} เชื่อมกับ Google แล้ว${user.googleEmail ? ` (${escapeHtml(user.googleEmail)})` : ''}</div>
          ${user.hasPassword ? '<button class="btn btn-secondary btn-block" id="profile-google-unlink">ยกเลิกการเชื่อม Google</button>'
            : '<div class="profile-pic-hint">บัญชีนี้เข้าสู่ระบบด้วย Google เท่านั้น — ตั้งรหัสผ่านผ่าน "ลืมรหัสผ่าน" ก่อนจึงจะยกเลิกการเชื่อมได้</div>'}
          <div class="form-error" id="profile-google-error" role="alert"></div>`;
        const un = box.querySelector('#profile-google-unlink');
        if (un) un.addEventListener('click', async () => {
          un.disabled = true;
          try { await api('/auth/google/link', { method: 'DELETE' }); toast('ยกเลิกการเชื่อม Google แล้ว', 'success'); renderProfileGoogle(overlay); }
          catch (err) { box.querySelector('#profile-google-error').textContent = err.message; un.disabled = false; }
        });
        return;
      }
      box.innerHTML = `<div class="profile-pic-hint">เชื่อมแล้วเข้าสู่ระบบด้วย Google ได้ — ความก้าวหน้าและ EXP อยู่ในบัญชีเดิม</div>
        <div class="google-btn-wrap" id="profile-google-btn"></div>
        <div class="form-error" id="profile-google-error" role="alert"></div>`;
      await renderGoogleButton(box.querySelector('#profile-google-btn'), async (resp) => {
        try {
          await api('/auth/google/link', { method: 'POST', body: { credential: resp.credential } });
          toast('เชื่อมบัญชี Google แล้ว', 'success');
          renderProfileGoogle(overlay);
        } catch (err) {
          box.querySelector('#profile-google-error').textContent = GOOGLE_ERRORS[err.code] || err.message;
        }
      });
    } catch (err) {
      box.innerHTML = `<div class="form-error">${escapeHtml(err.message)}</div>`;
    }
  }

  async function logoutAllDevices(overlay) {
    const btn = overlay.querySelector('#profile-logout-all');
    btn.disabled = true;
    try {
      // เซิร์ฟเวอร์จะออก token ใหม่ให้เครื่องนี้ แล้วเพิกถอน token เก่าทั้งหมด
      const res = await api('/auth/logout-all', { method: 'POST' });
      if (res.token) { state.token = COOKIE; flagSet(true); }   // cookie ใหม่ถูกตั้งในคำตอบนี้แล้ว
      overlay.remove();
      toast('ออกจากระบบอุปกรณ์อื่นทั้งหมดแล้ว', 'success');
    } catch (err) {
      toast(err.message || 'ทำรายการไม่สำเร็จ', 'error');
      btn.disabled = false;
    }
  }

  // ย่อรูปให้เป็น 256x256 (คง aspect ratio, crop กลาง) แล้วเข้ารหัส JPEG คุณภาพ 0.82
  // เพื่อไม่ให้ไฟล์บวมเกินไป (ปกติจะได้ ~30-70KB)
  function processAvatarImage(file) {
    return new Promise((resolve, reject) => {
      if (!file.type.match(/^image\/(png|jpe?g|webp)$/)) {
        reject(new Error('รองรับเฉพาะไฟล์ PNG / JPG / WebP'));
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        reject(new Error('ไฟล์ใหญ่เกินไป (สูงสุด 10MB)'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('อ่านไฟล์ไม่สำเร็จ'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('รูปเสียหรือรูปแบบไม่ถูกต้อง'));
        img.onload = () => {
          const SIZE = 256;
          const canvas = document.createElement('canvas');
          canvas.width = SIZE;
          canvas.height = SIZE;
          const ctx = canvas.getContext('2d');
          // Crop กลางแบบ square
          const side = Math.min(img.width, img.height);
          const sx = (img.width - side) / 2;
          const sy = (img.height - side) / 2;
          ctx.drawImage(img, sx, sy, side, side, 0, 0, SIZE, SIZE);
          // ลองย่อคุณภาพลงเรื่อย ๆ ถ้ายังใหญ่เกินขีดจำกัด
          let quality = 0.82;
          let dataUrl = canvas.toDataURL('image/jpeg', quality);
          while (dataUrl.length > 140 * 1024 && quality > 0.4) {
            quality -= 0.1;
            dataUrl = canvas.toDataURL('image/jpeg', quality);
          }
          if (dataUrl.length > 140 * 1024) {
            reject(new Error('รูปใหญ่เกินไปแม้ย่อแล้ว ลองใช้รูปอื่น'));
            return;
          }
          resolve(dataUrl);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleAvatarUpload(event, overlay) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const errEl = overlay.querySelector('#profile-pic-error');
    const uploadBtn = overlay.querySelector('#profile-pic-upload');
    errEl.textContent = '';
    uploadBtn.disabled = true;
    uploadBtn.textContent = 'กำลังอัปโหลด...';
    try {
      const dataUrl = await processAvatarImage(file);
      const { user } = await api('/auth/avatar-image', {
        method: 'PATCH',
        body: { image: dataUrl },
      });
      state.user.avatarImage = user.avatarImage;
      renderHud();
      // อัพเดตการแสดงผลใน modal
      const preview = overlay.querySelector('#profile-pic-preview');
      preview.innerHTML = `<img src="${dataUrl}" alt="profile" />`;
      preview.classList.add('has-image');
      overlay.querySelector('#profile-pic-remove').classList.remove('hidden');
      toast('อัปโหลดรูปโปรไฟล์แล้ว!', 'success');
    } catch (err) {
      errEl.textContent = err.message || 'อัปโหลดไม่สำเร็จ';
    } finally {
      uploadBtn.disabled = false;
      uploadBtn.innerHTML = `${ic('camera', 'icon-sm')} อัปโหลดรูป`;
      event.target.value = ''; // ให้เลือกไฟล์เดิมซ้ำได้
    }
  }

  async function removeAvatarImage(overlay) {
    try {
      const { user } = await api('/auth/avatar-image', { method: 'DELETE' });
      state.user.avatarImage = user.avatarImage;
      renderHud();
      const preview = overlay.querySelector('#profile-pic-preview');
      preview.innerHTML = G.avatar(state.user.avatar);
      preview.classList.remove('has-image');
      overlay.querySelector('#profile-pic-remove').classList.add('hidden');
      toast('ลบรูปโปรไฟล์แล้ว', 'success');
    } catch (err) {
      toast(err.message || 'ลบไม่สำเร็จ', 'error');
    }
  }

  async function saveUsername(overlay) {
    const input = overlay.querySelector('#profile-username-input');
    const errEl = overlay.querySelector('#profile-username-error');
    const newUsername = input.value.trim();
    errEl.textContent = '';

    if (newUsername === state.user.username) return;

    try {
      const { user } = await api('/auth/username', { method: 'PATCH', body: { username: newUsername } });
      state.user.username = user.username;
      renderHud();
      toast('เปลี่ยนชื่อผู้ใช้แล้ว!', 'success');
    } catch (err) {
      errEl.textContent = err.message;
    }
  }

  async function selectAvatar(avatarId, overlay) {
    try {
      const { user } = await api('/auth/avatar', { method: 'PATCH', body: { avatar: avatarId } });
      state.user.avatar = user.avatar;
      renderHud();
      overlay.querySelectorAll('.avatar-option').forEach((b) => {
        b.classList.toggle('selected', b.dataset.avatarId === avatarId);
        b.setAttribute('aria-pressed', b.dataset.avatarId === avatarId ? 'true' : 'false');
      });
      toast('เปลี่ยนอวตารแล้ว!', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  // +EXP ลอยขึ้น — ใช้ตัวกลาง (public/js/lesson-kit.js) ร่วมกับบทเรียนแกรมม่า
  function popExp(amount) { if (window.EQLesson) window.EQLesson.floatExp(amount); }

  function showLevelUp(levelInfo) {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    const colors = ['#ff6f3c', '#ffd166', '#4f9d69', '#4d6fa8', '#7c5cbf'];
    let confetti = '';
    for (let i = 0; i < 18; i++) {
      const left = Math.random() * 100;
      const delay = Math.random() * 0.4;
      const color = colors[i % colors.length];
      confetti += `<div class="confetti-dash" style="left:${left}%;background:${color};animation-delay:${delay}s;"></div>`;
    }
    overlay.innerHTML = `
      <div class="modal-card">
        ${confetti}
        <div class="levelup-art">${G.mascot('celebration', 'mascot-lg')}<span class="levelup-num" aria-hidden="true">${levelInfo.level}</span></div>
        <h2>เลเวลอัป!</h2>
        <p>ยินดีด้วย ตอนนี้คุณคือเลเวล <strong>${levelInfo.level}</strong> แล้ว</p>
        <button class="btn btn-primary btn-block" style="margin-top:20px;" id="levelup-ok">เยี่ยมมาก ไปต่อ!</button>
      </div>`;
    document.body.appendChild(overlay);
    makeDialog(overlay, { label: `เลเวลอัป! เลเวล ${levelInfo.level}`, closeButton: false });
    overlay.querySelector('#levelup-ok').addEventListener('click', () => overlay.remove());
    // v1.21.0 รางวัลทุก 10 เลเวล: ถึงขั้นใหม่ → ปุ่มรับรางวัลในหน้าต่างเลเวลอัป + ป้ายในเมนู
    if (window.EQCos) {
      window.EQCos.checkPending().then((n) => {
        if (!(n > 0) || !overlay.isConnected) return;
        const card = overlay.querySelector('.modal-card');
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'btn btn-secondary btn-block cos-lvup-btn'; b.id = 'levelup-reward';
        b.textContent = n > 1 ? `รับรางวัลเลเวล (${n} ขั้น)` : 'มีรางวัลเลเวลรอรับ — ไปรับเลย';
        b.addEventListener('click', () => { overlay.remove(); window.EQCos._state.tab = 'levels'; navigateTo('frames'); });
        card.appendChild(b);
      });
    }
  }

  // ---------------------------------------------------------------
  // ---------------------------------------------------------------
  // HOME screen — เมนูหลัก 2 อย่าง (เรียนแกรมม่า / เรียนคำศัพท์)
  // ---------------------------------------------------------------
  const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  // สีระดับชุดเดียวกับ LEVEL_META (เดิมมีสองชุดที่ไม่ตรงกัน) — เฉดเข้ม ตัวอักษรขาวผ่าน contrast 4.5:1
  const LEVEL_COLORS = Object.fromEntries(Object.entries(LEVEL_META).map(([k, v]) => [k, v.color]));
  let dashSummaryCache = null;

  /* ---------- คำทักทายหน้าหลัก: ตามช่วงเวลา / วันในสัปดาห์ / สุ่มจากชุดใหญ่ (ไม่ซ้ำกับครั้งก่อน) ----------
     มีทั้งไทยและอังกฤษ — ประโยคอังกฤษเป็นสำนวนทักทายจริงที่ผู้เรียนใช้ได้ (มีคำแปลในบรรทัดรอง) */
  const GREETINGS = {
    morning: [
      ['อรุณสวัสดิ์, {n}', 'เช้านี้เก็บศัพท์ใหม่สัก 10 คำไหม?'],
      ['Good morning, {n}!', 'อรุณสวัสดิ์ — สมองสดใสตอนเช้า จำศัพท์ได้ดีเป็นพิเศษ'],
      ['Rise and shine, {n}!', 'ตื่นมาลุยกัน — เริ่มวันด้วยบทเรียนสั้น ๆ'],
      ['เช้าวันใหม่ พร้อมเลเวลอัปไหม {n}', 'ทำต่อจากที่ค้างไว้ได้เลย'],
    ],
    afternoon: [
      ['สวัสดียามบ่าย, {n}', 'พักเบรกมาฝึกสักรอบ 5 นาทีก็พอ'],
      ['Good afternoon, {n}!', 'สวัสดีตอนบ่าย — มาต่อจากที่ค้างไว้กัน'],
      ['How\'s your day going, {n}?', 'วันนี้เป็นยังไงบ้าง — เติมพลังด้วยศัพท์ใหม่สักหน่อย'],
      ['บ่ายนี้ขอสักบทนะ {n}', 'เป้าหมายวันนี้ใกล้แล้ว'],
    ],
    evening: [
      ['สวัสดีตอนเย็น, {n}', 'ฝึกตอนเย็นช่วยให้จำได้นานขึ้น'],
      ['Good evening, {n}!', 'สวัสดีตอนเย็น — ปิดท้ายวันด้วยบทเรียนสั้น ๆ'],
      ['Welcome home, {n}!', 'กลับมาแล้ว — มาฝึกสักรอบก่อนพักผ่อน'],
      ['เย็นนี้ลุยแรงค์สักตาไหม {n}', 'หรือเรียนต่ออีกสักหน่วยก่อนก็ได้'],
    ],
    night: [
      ['ดึกแล้วนะ {n}', 'ฝึกสั้น ๆ แล้วพักผ่อน — การนอนช่วยให้สมองจำศัพท์'],
      ['Night owl mode, {n}?', 'โหมดนกฮูก — ฝึกเบา ๆ ก่อนนอนก็พอ'],
      ['Sweet dreams soon, {n}', 'อีกนิดก่อนนอน แล้วฝันดีนะ'],
    ],
    any: [
      ['ยินดีต้อนรับกลับมา, {n}', 'พร้อมสำหรับบทเรียนวันนี้หรือยัง?'],
      ['Welcome back, {n}!', 'ยินดีต้อนรับกลับมา — คิดถึงนะ'],
      ['Hey {n}, ready to learn?', 'พร้อมเรียนหรือยัง? มาเริ่มกันเลย'],
      ['{n} มาแล้ว! วันนี้ลุยอะไรดี', 'คำศัพท์ แกรมม่า หรือแรงค์ — เลือกได้เลย'],
      ['Let\'s level up, {n}!', 'มาอัปเลเวลกัน — ทีละนิดก็ไปได้ไกล'],
      ['Nice to see you, {n}!', 'ดีใจที่ได้เจอกันอีก'],
      ['Keep it up, {n}!', 'ทำต่อไปนะ — ความสม่ำเสมอชนะทุกอย่าง'],
      ['Every word counts, {n}', 'ทุกคำที่จำได้ คือก้าวที่เดินหน้า'],
      ['Practice makes progress, {n}', 'ฝึกบ่อย ๆ แล้วจะเก่งขึ้นเรื่อย ๆ'],
      ['พร้อมเก็บ EXP หรือยัง {n}', 'ตอบถูกคำใหม่ได้ EXP เต็ม'],
      ['Small steps, big wins, {n}!', 'ก้าวเล็ก ๆ ทุกวัน = ชัยชนะใหญ่'],
      ['You\'ve got this, {n}!', 'คุณทำได้ — เริ่มจากบทสั้น ๆ ก่อน'],
    ],
    monday: [['Happy Monday, {n}!', 'เริ่มสัปดาห์ใหม่ด้วยศัพท์ใหม่สักชุด']],
    friday: [['Happy Friday, {n}!', 'ศุกร์แล้ว! ปิดสัปดาห์ด้วยแรงค์สักตาไหม']],
    weekend: [['Happy weekend, {n}!', 'สุดสัปดาห์ชิล ๆ — เรียนสบาย ๆ ตามจังหวะตัวเอง'], ['วันหยุดก็ไม่หยุดเก่งนะ {n}', 'ทบทวนสั้น ๆ ให้ความจำยังสดใหม่']],
  };
  function pickGreeting(name) {
    const now = new Date();
    const h = now.getHours(); const day = now.getDay();
    const part = h >= 5 && h < 11 ? 'morning' : h >= 11 && h < 17 ? 'afternoon' : h >= 17 && h < 22 ? 'evening' : 'night';
    const pool = [...GREETINGS[part], ...GREETINGS[part], ...GREETINGS.any];   // ช่วงเวลามีน้ำหนักมากกว่า
    if (day === 1) pool.push(...GREETINGS.monday);
    if (day === 5) pool.push(...GREETINGS.friday);
    if (day === 0 || day === 6) pool.push(...GREETINGS.weekend);
    let last = null;
    try { last = sessionStorage.getItem('eq_greet'); } catch (_) { /* - */ }
    // เปิดหน้าหลักซ้ำในรอบเดียวกัน = คำทักทายเดิม (ไม่กระพริบเปลี่ยนทุกครั้งที่กดกลับหน้าหลัก)
    if (last) { const [t, sub] = last.split('\u0001'); if (t && pool.some(([x]) => x === t)) return { title: t.replace('{n}', name), sub }; }
    const [t, sub] = pool[Math.floor(Math.random() * pool.length)];
    try { sessionStorage.setItem('eq_greet', `${t}\u0001${sub}`); } catch (_) { /* - */ }
    return { title: t.replace('{n}', name), sub };
  }

  function openHome() {
    showScreen('screen-home');
    const greetEl = document.getElementById('home-greeting');
    if (greetEl && state.user) {
      const g = pickGreeting(state.user.username);
      greetEl.textContent = g.title;
      const sub = document.querySelector('#screen-home .home-hero-sub');
      if (sub) sub.textContent = g.sub;
      renderVerifyBanner();
    }
    renderDashboard();
    if (window.EQLobby) window.EQLobby.open();   // v1.16.0 Game Lobby (public/js/lobby.js)
  }

  function renderDashboard() {
    if (!state.user) return;

    // วงแหวนเลเวล + EXP
    const lv = state.user.level || 1;
    const into = state.user.expIntoLevel || 0;
    const need = state.user.expForNextLevel || 1;
    const pct = Math.max(0, Math.min(100, state.user.progressPercent || 0));

    const numEl = document.getElementById('dash-lv-num');
    if (numEl) numEl.textContent = lv;
    const expEl = document.getElementById('dash-hero-exp');
    if (expEl) expEl.textContent = `${into} / ${need} EXP`;
    const nextEl = document.getElementById('dash-hero-next');
    if (nextEl) nextEl.textContent = `อีก ${Math.max(0, need - into)} EXP ถึงเลเวลถัดไป`;

    const ring = document.getElementById('dash-ring-fill');
    if (ring) {
      const circ = 2 * Math.PI * 31; // r=31
      ring.style.strokeDasharray = `${circ}`;
      ring.style.strokeDashoffset = `${circ * (1 - pct / 100)}`;
    }

    // เพื่อน
    const friendsStat = document.getElementById('dash-stat-friends');
    if (friendsStat) friendsStat.innerHTML = `${ic('users', 'icon-sm')} ${friendState.friends.length} เพื่อน`;

    // โหลดสรุปความก้าวหน้าคำศัพท์ แล้วค่อยหา Unit ถัดไป
    // (ต้องต่อกันตามลำดับ — ทั้งคู่ตั้งเป้าหมายปุ่ม "เรียนต่อ" ถ้าเสร็จสลับกัน Unit จะถูกทับ)
    loadDashProgress().then(() => { loadDashNextUnit(); loadSkillProgress(); });
    // เป้าหมายวันนี้ + ความแม่นยำ + คำที่ถึงกำหนด (คำขอเดียว)
    loadHomeSummary();
    // โหลดความแม่นยำ (mastery) + จุดที่ต้องแก้
    loadDashMistakes();

    // ผลแบบทดสอบวัดระดับล่าสุด
    loadDashPlacement();

    // การ์ดผู้ดูแล — แสดงเฉพาะ admin (ซ่อนแค่ในหน้าเว็บ สิทธิ์จริงตรวจที่เซิร์ฟเวอร์)
    const adminCard = document.getElementById('dash-admin');
    adminCard.classList.toggle('hidden', !isAdmin());
    if (isAdmin()) loadAdminStats();
  }

  let mistakesTarget = null;
  async function loadDashMistakes() {
    const card = document.getElementById('dash-mistakes');
    try {
      const { count, suggestedLevel } = await api('/mistakes/practice-session');
      if (!count || count === 0) {
        card.classList.add('hidden');
        mistakesTarget = null;
        return;
      }
      mistakesTarget = suggestedLevel;
      document.getElementById('dash-mistakes-count').textContent = `${count} คำ`;
      card.classList.remove('hidden');
    } catch (_err) {
      card.classList.add('hidden');
    }
  }

  document.getElementById('dash-mistakes').addEventListener('click', () => {
    if (mistakesTarget) startSession(mistakesTarget);
  });

  // ---------- Home: เป้าหมายวันนี้ + ความแม่นยำ (Mastery แยกจาก EXP) ----------
  let homeSummaryCache = null;
  async function loadHomeSummary() {
    const box = document.getElementById('home-mastery');
    try {
      const d = await api('/progress/home');
      homeSummaryCache = d;
      const done = d.today.answers;
      const goal = d.today.goal;
      document.getElementById('goal-done').textContent = String(done);
      document.getElementById('goal-target').textContent = String(goal);
      document.getElementById('goal-bar').style.width = `${Math.min(100, Math.round((done / goal) * 100))}%`;
      const wrap = document.getElementById('goal-bar-wrap');
      wrap.setAttribute('aria-valuemax', String(goal)); wrap.setAttribute('aria-valuenow', String(Math.min(done, goal)));
      document.getElementById('goal-sub').textContent = done >= goal
        ? `ครบเป้าหมายแล้ว! ตอบถูก ${d.today.correct} จาก ${done} ข้อ`
        : `อีก ${goal - done} ข้อถึงเป้าหมาย — นับทั้งคำศัพท์และแกรมม่า`;
      document.getElementById('home-words-known').textContent = String(d.words.known);
      const rows = [['คำศัพท์', d.mastery.vocab], ['แกรมม่า', d.mastery.grammar], ['การฟัง', d.mastery.listening], ['รวมทุกทักษะ', d.mastery.overall]];
      // v1.10.0 Phase 5: แสดงเฉพาะทักษะที่มีข้อมูลพอ · ที่เหลือรวมเป็นบรรทัดเดียว (เดิม 4 แถว "ยังไม่พอประเมิน" ซ้ำกัน)
      const ready = rows.filter(([, m]) => m.accuracy !== null);
      const pending = rows.filter(([, m]) => m.accuracy === null);
      box.innerHTML = ready.map(([label, m]) => `
        <div class="mastery-row">
          <span class="mastery-label">${label}</span>
          <span class="home-progress" aria-hidden="true"><span style="width:${m.accuracy}%"></span></span><b class="mastery-pct">${m.accuracy}%</b>
        </div>`).join('')
        + (pending.length === rows.length
          ? `<p class="mastery-empty">ตอบอีก ${d.mastery.overall.needed} ข้อ แล้วจะเห็นความแม่นยำของแต่ละทักษะ</p>`
          : pending.length ? `<p class="mastery-pending">ยังไม่พอประเมิน: ${pending.map(([label, m]) => `${label} (อีก ${m.needed} ข้อ)`).join(' · ')}</p>` : '');
      renderMascot(d);
    } catch (err) {
      box.innerHTML = `<div class="state-error">โหลดไม่สำเร็จ <button class="mini-btn ghost" type="button" id="home-mastery-retry">ลองอีกครั้ง</button></div>`;
      document.getElementById('home-mastery-retry').addEventListener('click', loadHomeSummary);
    }
  }


  // ---------- Mascot: ข้อความเดียวที่มีประโยชน์ที่สุดตอนนี้ (Supporting character — ไม่แย่งความสนใจจากเนื้อหา) ----------
  // ข้อความเชิงข้อมูล (ความแม่นยำดีขึ้น / คำที่ผิดบ่อย) แสดงได้วันละครั้งต่อแบบ — ไม่รบกวน
  const MASCOT_SEEN_KEY = 'eq_mascot_seen';
  function mascotSeenToday(kind) {
    try { return (JSON.parse(localStorage.getItem(MASCOT_SEEN_KEY) || '{}')[kind]) === new Date().toDateString(); } catch (_) { return false; }
  }
  function markMascotSeen(kind) {
    try {
      const m = JSON.parse(localStorage.getItem(MASCOT_SEEN_KEY) || '{}');
      m[kind] = new Date().toDateString();
      localStorage.setItem(MASCOT_SEEN_KEY, JSON.stringify(m));
    } catch (_) { /* ignore */ }
  }
  function renderMascot(d) {
    const el = document.getElementById('home-mascot');
    if (!el) return;
    const acc = (d.insights && d.insights.accuracy) || {};
    const miss = d.insights && d.insights.topMistake;
    const candidates = [
      // 1) ความแม่นยำดีขึ้นอย่างน้อย 3 จุด (เทียบ 7 วันก่อนหน้า) — ฉลองความก้าวหน้า
      acc.recent !== null && acc.previous !== null && acc.recent - acc.previous >= 3 && {
        kind: 'accuracy', mood: 'celebration', text: `ความแม่นยำเพิ่มจาก ${acc.previous}% เป็น ${acc.recent}% ในสัปดาห์นี้ เก่งมาก!` },
      // 3) คำที่ตอบผิดบ่อย
      miss && { kind: 'mistake', mood: 'thinking', text: `คำว่า “${miss.word}” ยังตอบผิดบ่อย ลองทบทวนอีกครั้งไหม?`, action: { label: 'ดูคำนี้', id: miss.wordId } },
      d.today.answers >= d.today.goal && { kind: 'goal', mood: 'success', repeat: true, text: 'ครบเป้าหมายวันนี้แล้ว เก่งมาก!' },
      d.today.answers === 0 && d.words.known === 0 && { kind: 'start', mood: 'welcome', repeat: true, text: 'เริ่มจากหน่วยแรกได้เลย — วันละนิดก็พอ' },
    ].filter(Boolean);
    const pick = candidates.find((c) => c.repeat || !mascotSeenToday(c.kind));
    const wrap = document.getElementById('home-mascot-wrap');
    if (!pick) { el.textContent = ''; if (wrap) wrap.classList.add('hidden'); return; }
    if (!pick.repeat) markMascotSeen(pick.kind);
    if (wrap) wrap.classList.remove('hidden');
    const fox = document.getElementById('home-mascot-fox');
    if (fox) fox.innerHTML = G.mascot(pick.mood || 'normal');
    el.innerHTML = `${escapeHtml(pick.text)}${pick.action
      ? ` <button class="link-btn mascot-action" type="button" data-mascot-word="${escapeHtml(pick.action.id)}">${escapeHtml(pick.action.label)}</button>` : ''}`;
  }
  document.getElementById('home-mascot').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mascot-word]');
    if (b) openVocabCard(b.dataset.mascotWord);
  });

  // ---------- หน้า "เล่น" (Battle / เพื่อน / อันดับ) ----------
  function openPlay() {
    showScreen('screen-play');
    if (window.EQRanked) window.EQRanked.playCard();
    if (rt.onlineCount !== null && rt.onlineCount !== undefined) setOnlineCount(rt.onlineCount);
  }

  // ---------- หน้า "โปรไฟล์" (EXP/เลเวล + บัญชี + ออกจากระบบ) ----------
  // v1.10.0 Phase 5: แท็บโปรไฟล์ (ภาพรวม / ตั้งค่า) — จอกว้าง ≥1024px แสดงคู่กันอยู่แล้ว (CSS)
  function profileTab(name, focus = false) {
    const tab = name === 'settings' ? 'settings' : 'overview';
    document.querySelectorAll('[data-pf-tab]').forEach((b) => {
      const on = b.dataset.pfTab === tab;
      b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus();
    });
    document.getElementById('pf-panel-overview').classList.toggle('is-off', tab !== 'overview');
    document.getElementById('pf-panel-settings').classList.toggle('is-off', tab !== 'settings');
  }
  document.querySelector('.pf-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-pf-tab]'); if (b) profileTab(b.dataset.pfTab); });
  document.querySelector('.pf-tabs').addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const cur = document.querySelector('[data-pf-tab].active').dataset.pfTab;
    profileTab(e.key === 'Home' ? 'overview' : e.key === 'End' ? 'settings' : (cur === 'overview' ? 'settings' : 'overview'), true);
  });

  function openProfile() {
    showScreen('screen-profile');
    const u = state.user;
    if (!u) return;
    document.getElementById('profile-name').textContent = u.username;
    document.getElementById('profile-level').textContent = `เลเวล ${u.level || 1}`;
    const av = document.getElementById('profile-avatar-lg');
    // ใช้ตัวแปลงเดียวกับ header — u.avatar เป็นรหัส (เช่น 'tiger') ไม่ใช่ emoji
    av.innerHTML = G.avatar(u.avatar, u.avatarImage || null, '', u.id);   // รูปตามที่เจ้าของบัญชีเลือก (รูปเดิม หรือ Avatar)
    const into = u.expIntoLevel || 0; const need = u.expForNextLevel || 1;
    document.getElementById('profile-exp').textContent = `${into} / ${need}`;
    document.getElementById('profile-exp-bar').style.width = `${Math.max(0, Math.min(100, u.progressPercent || 0))}%`;
    document.getElementById('profile-admin').classList.toggle('hidden', !isAdmin());
    if (window.EQAvatar) window.EQAvatar.renderProfile();   // v1.8.0: ตัวละครเต็มตัว + Coin + ความก้าวหน้า
  }
  on('profile-edit', 'click', () => showProfileModal());

  // ---------- ธีม: ตามระบบ / สว่าง / มืด / พาสเทล + ธีมพิเศษที่ได้จากกิจกรรม (จำค่าไว้ + บันทึกในบัญชี) ----------
  // ธีมพิเศษ = ธีมมืดเป็นฐาน (data-theme="dark") + ชั้นสีของธีม (data-skin) — สิทธิ์ใช้ตรวจที่เซิร์ฟเวอร์ (/api/themes)
  const FREE_THEMES = ['system', 'light', 'dark', 'cute'];
  const PREMIUM_SKINS = { 'halloween-2026': { skin: 'halloween', meta: '#140F24', fx: 'EQHalloweenFx' }, astronomy: { skin: 'astronomy', meta: '#070B22', fx: 'EQAstroFx' }, 'loykrathong-2026': { skin: 'loykrathong', meta: '#0B1238', fx: null }, 'christmas-2026': { skin: 'christmas', meta: '#174B36', fx: 'EQWonderland' }, 'newyear-2570': { skin: 'newyear', meta: '#0B1240', fx: null } };   // v1.33.0 ธีมคริสต์มาสถาวร (Christmas Magic Words)
  const themeState = { owned: [], premium: [], loaded: false };
  // ---------- v1.23.0 ธีมเทศกาลตามฤดูกาล (config/season.js → /api/season → season.js) ----------
  const SEASON_SKINS = { loykrathong: 'loykrathong', christmas: 'christmas', newyear: 'newyear' };   // v1.43.0 + ปีใหม่ 2570 (A New Chapter)
  // v1.25.0 ข้อความในตั้งค่า "ธีมเทศกาล" ตามฤดูกาล · ปิดธีมแยกตามฤดูกาล (ปิดลอยกระทงไว้ ไม่ทำให้คริสต์มาสปิดตาม)
  const FEST_TEXT = {
    loykrathong: { title: 'ธีมเทศกาลลอยกระทง', name: 'บรรยากาศคืนลอยกระทง', fx: 'โคมลอย หิ่งห้อย กระทงลอยน้ำ · ปิดแล้วฉากยังอยู่แต่ไม่เคลื่อนไหว (ประหยัดแบต)', meta: '#0B1028' },
    christmas: { title: 'ธีมเทศกาลคริสต์มาส', name: 'Christmas Wonderland 2026', fx: 'หิมะ ไฟประดับกะพริบ ฉากหมู่บ้านขยับตามการเลื่อน ซานตาคลอสผ่านท้องฟ้า · ปิดแล้วฉากยังอยู่แต่ไม่เคลื่อนไหว (ประหยัดแบต)', meta: '#174B36' },
    newyear: { title: 'ธีมปีใหม่ 2570', name: 'A New Chapter — New Year 2570', fx: 'หิมะ (ตามสวิตช์หิมะ) และประกายดาวทอง · ปิดแล้วเป็นภาพนิ่ง' },
  };
  const festOff = (k) => lsGet('eq_fest_theme') === 'off' && (lsGet('eq_fest_season') || 'loykrathong') === k;
  const setFestOff = (k, off) => { lsSet('eq_fest_theme', off ? 'off' : null); lsSet('eq_fest_season', off ? k : null); };
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const lsSet = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (_) { /* โหมดส่วนตัว */ } };
  function seasonKey() { return (window.EQSeason && window.EQSeason.key) || document.documentElement.dataset.season || null; }
  function seasonalSkin() {
    const k = seasonKey();
    return k && SEASON_SKINS[k] && !festOff(k) ? SEASON_SKINS[k] : null;
  }
  function renderFestSettings() {
    const box = document.getElementById('fest-settings');
    if (!box) return;
    const k = seasonKey();
    box.classList.toggle('hidden', !(k && SEASON_SKINS[k]));
    const th = document.getElementById('fest-theme-toggle'); const fx = document.getElementById('fest-fx-toggle');
    if (th) th.checked = !(k && festOff(k));
    if (fx) { fx.checked = lsGet('eq_fest_fx') !== 'off'; fx.disabled = !(th && th.checked) && !['loykrathong', 'christmas', 'newyear'].includes(document.documentElement.dataset.skin); }
    const tx = FEST_TEXT[k];
    if (tx) {
      const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
      set('fest-settings-title', tx.title); set('fest-theme-name', tx.name); set('fest-fx-sub', tx.fx);
    }
  }
  document.addEventListener('change', (e) => {
    if (e.target.id === 'fest-theme-toggle') { const k = seasonKey(); setFestOff(k, !e.target.checked); applyTheme(currentThemeChoice()); if (e.target.checked && k === 'christmas' && window.EQWonderland) window.EQWonderland.celebrate(); toast(e.target.checked ? `เปิด${(FEST_TEXT[k] || FEST_TEXT.loykrathong).name}แล้ว` : 'ปิดธีมเทศกาลแล้ว — ใช้ธีมที่เลือกไว้', 'success'); }
    else if (e.target.id === 'fest-fx-toggle') { lsSet('eq_fest_fx', e.target.checked ? null : 'off'); if (window.EQLanternFx) window.EQLanternFx.refresh(); if (window.EQSnowFx) window.EQSnowFx.refresh(); toast(e.target.checked ? 'เปิดเอฟเฟกต์เคลื่อนไหวแล้ว' : 'ปิดเอฟเฟกต์เคลื่อนไหวแล้ว', 'success'); }
  });
  window.addEventListener('eq:season', () => applyTheme(currentThemeChoice()));
  function currentThemeChoice() {
    try {
      const t = localStorage.getItem('eq_theme');
      return FREE_THEMES.includes(t) || PREMIUM_SKINS[t] ? t : 'system';
    } catch (_) { return 'system'; }
  }
  function applyTheme(choice, { save = false, celebrate = false } = {}) {
    if (!FREE_THEMES.includes(choice) && !PREMIUM_SKINS[choice]) choice = 'system';
    const prem = PREMIUM_SKINS[choice];
    const root = document.documentElement;
    const lookBefore = `${root.dataset.theme || ''}|${root.dataset.skin || ''}`;
    const fest = !prem && seasonalSkin();   // v1.23.0 ธีมเทศกาลอัตโนมัติ (ผู้ที่เลือกธีมพิเศษอื่นไว้ ใช้ธีมของตัวเอง)
    if (prem) { root.dataset.theme = 'dark'; root.dataset.skin = prem.skin; } else if (fest) {
      root.dataset.theme = 'dark'; root.dataset.skin = fest;
    } else {
      delete root.dataset.skin;
      if (choice === 'system') delete root.dataset.theme; else root.dataset.theme = choice;
    }
    if (fest) root.dataset.fest = 'season'; else delete root.dataset.fest;
    renderFestSettings();
    try { if (choice === 'system') localStorage.removeItem('eq_theme'); else localStorage.setItem('eq_theme', choice); } catch (_) { /* ignore */ }
    const dark = choice === 'dark' || (choice === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.querySelector('meta[name="theme-color"]').setAttribute('content',
      prem ? prem.meta : fest ? (FEST_TEXT[seasonKey()] || FEST_TEXT.loykrathong).meta : dark ? '#12141F' : choice === 'cute' ? '#FFF4F8' : '#F6F7FB');
    // ปุ่ม Google วาดใน iframe ของ Google -> ต้องวาดใหม่ให้ตรงธีม
    // v1.24.0 วาดใหม่เฉพาะเมื่อธีมเปลี่ยนจริง (เดิมวาดทุกครั้งที่เรียก — ช่วงเทศกาลเรียก 2 ครั้งตอนเปิด ปุ่มกระพริบ)
    const lookChanged = lookBefore !== `${root.dataset.theme || ''}|${root.dataset.skin || ''}` || choice === 'system';
    if (lookChanged && googleState.ready && googleState.last && document.contains(googleState.last.container)) {
      const { container, callback, text } = googleState.last;
      renderGoogleButton(container, callback, text).catch(() => {});
    }
    document.querySelectorAll('[data-theme-choice]').forEach((b) => {
      const on = !fest && b.dataset.themeChoice === choice;   // v1.23.1 ระหว่างแสดงธีมเทศกาล ไม่ไฮไลต์ปุ่มธีมอื่น (กดแล้วเปลี่ยนได้ทันที)
      b.classList.toggle('active', on); b.setAttribute('aria-checked', String(on));
    });
    renderPremiumThemes();
    // เปิดธีมพิเศษเอง -> แอนิเมชันต้อนรับ (ธีมจัดการตกแต่ง/เอฟเฟกต์ใน public/js/halloween-fx.js)
    if (celebrate && prem && window[prem.fx]) window[prem.fx].celebrate();
    if (save && state.token) {
      api('/themes/current', { method: 'PUT', body: { theme: choice } }).catch((err) => {
        if (err && err.code === 'THEME_LOCKED') { applyTheme('system'); toast('ยังไม่ได้ปลดล็อกธีมนี้', 'error'); }
      });
    }
  }
  /** ดึงคลังธีมของบัญชี: ธีมที่บันทึกไว้ในบัญชีมาก่อน (ใช้ได้ทุกเครื่องหลังล็อกอินใหม่) · ธีมพิเศษที่ไม่ได้เป็นเจ้าของ -> กลับเป็นตามระบบ */
  async function syncThemes() {
    if (!state.token) return;
    try {
      const r = await api('/themes');
      themeState.owned = r.owned || []; themeState.premium = r.premium || []; themeState.loaded = true;
      const local = currentThemeChoice();
      if (r.current && r.current !== local) applyTheme(r.current);
      else if (PREMIUM_SKINS[local] && !themeState.owned.includes(local)) applyTheme('system');
      else renderPremiumThemes();
    } catch (_) { /* ออฟไลน์: ใช้ค่าที่จำไว้ในเครื่อง */ }
  }
  function renderPremiumThemes() {
    const box = document.getElementById('theme-premium');
    if (!box) return;
    if (!themeState.loaded || !themeState.premium.length) { box.innerHTML = ''; return; }
    const cur = currentThemeChoice();
    box.innerHTML = `<p class="theme-premium-title">ธีมพิเศษ</p>` + themeState.premium.map((t) => {
      const owned = themeState.owned.includes(t.id);
      const on = cur === t.id;
      const action = on
        ? '<span class="theme-prem-state"><svg class="icon icon-sm" aria-hidden="true"><use href="/assets/icons/icons.svg#check"></use></svg> กำลังใช้</span>'
        : owned
          ? `<button class="mini-btn" type="button" data-theme-use="${escapeHtml(t.id)}">ใช้ธีมนี้</button>`
          : `<button class="mini-btn ghost" type="button" data-theme-locked="${escapeHtml(t.id)}"><svg class="icon icon-sm" aria-hidden="true"><use href="/assets/icons/icons.svg#lock"></use></svg> วิธีปลดล็อก</button>`;
      return `<div class="theme-prem ${owned ? '' : 'locked'} ${on ? 'on' : ''}">
        <span class="theme-prem-swatch skin-${escapeHtml(t.css)}" aria-hidden="true"></span>
        <span class="theme-prem-text"><b>${escapeHtml(t.name)}</b><small>${owned ? 'ธีมถาวรในคลังของคุณ' : escapeHtml(t.unlockTh || 'รางวัลจากกิจกรรม')}</small></span>
        ${action}</div>`;
    }).join('');
  }
  document.addEventListener('click', (e) => {
    const use = e.target.closest('[data-theme-use]');
    if (use) { applyTheme(use.dataset.themeUse, { save: true, celebrate: true }); toast('เปลี่ยนธีมแล้ว', 'success'); return; }
    const lk = e.target.closest('[data-theme-locked]');
    if (!lk) return;
    const info = themeState.premium.find((t) => t.id === lk.dataset.themeLocked);
    if (lk.dataset.themeLocked === 'astronomy') { toast(`วิธีปลดล็อก: ${info && info.unlockTh ? info.unlockTh : 'ไปถึงแรงค์สูงสุดใน Ranked'}`, 'info'); return; }
    if (lk.dataset.themeLocked !== 'halloween-2026') { toast(`วิธีปลดล็อก: ${info && info.unlockTh ? info.unlockTh : 'รางวัลจากกิจกรรม'}`, 'info'); return; }
    if (window.EQEvent) window.EQEvent.explainLocked(lk.dataset.themeLocked);
  });
  document.querySelector('.theme-seg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-theme-choice]');
    if (!b) return;
    // v1.23.1 ช่วงเทศกาล: ผู้ใช้เลือกธีมเอง = ต้องการธีมนั้นจริง → ปิดธีมเทศกาลให้ (เดิมกดแล้วยังเป็นลอยกระทง ดูเหมือนเปลี่ยนไม่ได้)
    const wasFest = document.documentElement.dataset.fest === 'season';
    if (wasFest) setFestOff(seasonKey(), true);
    applyTheme(b.dataset.themeChoice, { save: true });
    if (wasFest) toast(`เปลี่ยนธีมแล้ว — เปิด${(FEST_TEXT[seasonKey()] || FEST_TEXT.loykrathong).name}กลับได้ที่ ตั้งค่า → ธีมเทศกาล`, 'success');
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => applyTheme(currentThemeChoice()));
  applyTheme(currentThemeChoice());
  on('profile-admin', 'click', () => navigateTo('admin'));


  async function loadDashProgress() {
    const wrap = document.getElementById('dash-progress');
    try {
      const { summary } = await api('/progress/summary');
      dashSummaryCache = summary;

      let totalKnown = 0;
      let firstIncomplete = null;
      const rows = CEFR_LEVELS.map((lvl) => {
        const s = summary[lvl] || { known: 0, learning: 0, total: 0 };
        totalKnown += s.known;
        const total = s.total || 0;
        const pct = total ? Math.round((s.known / total) * 100) : 0;
        if (!firstIncomplete && pct < 100) firstIncomplete = lvl;
        return { lvl, known: s.known, total, pct };
      });

      // สถิติคำที่รู้แล้วรวม
      const wordsStat = document.getElementById('dash-stat-words');
      if (wordsStat) wordsStat.innerHTML = `${ic('book', 'icon-sm')} ${totalKnown} คำ`;

      // ปุ่มเรียนต่อ: ชี้ไประดับแรกที่ยังไม่ครบ
      const contDetail = document.getElementById('dash-continue-detail');
      const target = firstIncomplete || 'C2';
      if (contDetail) {
        contDetail.textContent = firstIncomplete
          ? `เรียนคำศัพท์ ${target} ต่อ`
          : 'ทบทวนคำศัพท์ หรือลองแกรมม่า';
      }
      dashContinueTarget = firstIncomplete ? { type: 'vocab', level: target } : { type: 'grammar' };

      // v1.10.0 Phase 5: แสดงเฉพาะระดับที่เริ่มแล้ว + ระดับที่กำลังเรียน · ที่เหลือกด "ดูทุกระดับ" (เดิมแสดง 6 แถว 0% สำหรับผู้ใช้ใหม่)
      const shown = (r) => r.known > 0 || r.lvl === target;
      const hiddenN = rows.filter((r) => !shown(r)).length;
      wrap.innerHTML = rows.map((r) => `
        <div class="dash-level-row${shown(r) ? '' : ' is-more hidden'}" data-level="${r.lvl}">
          ${G.emblem(r.lvl, { size: 'xs' })}
          <div class="dash-level-bar">
            <div class="dash-level-fill" style="width:${r.pct}%;background:${LEVEL_COLORS[r.lvl]}"></div>
          </div>
          <div class="dash-level-count">${r.known}/${r.total}</div>
        </div>
      `).join('') + (hiddenN ? `<button class="mini-btn ghost dash-level-more" type="button" data-dash-all aria-expanded="false">ดูทุกระดับ (${rows.length})</button>` : '');
    } catch (_err) {
      wrap.innerHTML = '<div class="dash-progress-loading">โหลดความคืบหน้าไม่สำเร็จ</div>';
    }
  }

  let dashContinueTarget = { type: 'vocab', level: 'A1' };

  /* Learning Progress: แยกตามทักษะ (คำศัพท์ / แกรมม่า) แต่ EXP + เลเวลบัญชีเดียว · การ์ดเรียนต่อแกรมม่า */
  let dashGrammarTarget = null;
  function setSkill(key, pct, sub) {
    const bar = document.getElementById(`skill-${key}-bar`); if (!bar) return;
    bar.style.width = `${pct}%`;
    document.getElementById(`skill-${key}-wrap`).setAttribute('aria-valuenow', String(pct));
    document.getElementById(`skill-${key}-pct`).textContent = `${pct}%`;
    document.getElementById(`skill-${key}-sub`).textContent = sub;
  }
  async function loadSkillProgress() {
    const u = state.user || {};
    const expEl = document.getElementById('skill-exp');
    if (expEl) expEl.textContent = (u.exp || 0).toLocaleString();
    const lvEl = document.getElementById('skill-lv');
    if (lvEl) lvEl.textContent = `LV.${u.level || 1}`;
    try {
      const sum = dashSummaryCache || (await api('/progress/summary')).summary;
      const known = CEFR_LEVELS.reduce((a, l) => a + ((sum[l] && sum[l].known) || 0), 0);
      const total = CEFR_LEVELS.reduce((a, l) => a + ((sum[l] && sum[l].total) || 0), 0);
      setSkill('vocab', total ? Math.round((known / total) * 100) : 0, `รู้แล้ว ${known.toLocaleString()} / ${total.toLocaleString()} คำ`);
    } catch (_) { /* แสดง — ต่อไป */ }
    try {
      const g = await api('/gl/summary');
      setSkill('gl', g.percent, `ผ่าน ${g.completed} / ${g.total} บท${g.mastered ? ` · เชี่ยวชาญ ${g.mastered}` : ''}`);
      const btn = document.getElementById('dash-continue-gl');
      const c = g.continue;
      if (c || g.next) {
        dashGrammarTarget = c ? { lesson: c.topicId } : { topic: g.next.topicId };
        const t = c || g.next;
        document.getElementById('dash-continue-gl-detail').innerHTML = `<span class="cont-meta">${G.emblem(t.cefr, { size: 'xs' })}<span>${escapeHtml(t.cefr)} · Grammar</span></span><span class="cont-title">${escapeHtml(t.title)}</span>`;
        document.getElementById('dash-continue-gl-bar').style.width = `${c ? c.percent : 0}%`;
        document.getElementById('dash-continue-gl-pct').textContent = c ? `Step ${c.step} of ${c.total} · ${c.percent}%` : 'บทถัดไปที่ปลดล็อกแล้ว';
        document.getElementById('dash-continue-gl-cta').textContent = c ? 'เรียนต่อ' : 'เริ่มบทนี้';
        btn.classList.remove('hidden');
      } else btn.classList.add('hidden');
    } catch (_) { /* ไม่มีข้อมูลแกรมม่า */ }
    try {   // Listening (TOEIC-style Part 1–2): ความแม่นยำรวม + จำนวนข้อที่ตอบ
      const ls4 = await Promise.all(['p1', 'p2', 'p3', 'p4'].map((p) => api(`/toeic/${p}/summary?range=all`).catch(() => null)));
      const n = ls4.reduce((a, r) => a + (r ? r.answered : 0), 0);
      const ok = ls4.reduce((a, r) => a + (r ? r.correct : 0), 0);
      const acc = n ? Math.round((ok / n) * 100) : 0;
      setSkill('tq', acc, n ? `Part 1–4 · แม่นยำ ${acc}% · ตอบ ${n.toLocaleString()} ข้อ` : 'TOEIC Part 1–4 · ยังไม่เริ่ม');
      if (!n) document.getElementById('skill-tq-pct').textContent = '—';
    } catch (_) { /* ไม่มีข้อมูล Listening */ }
    try {   // Reading (TOEIC-style Part 5)
      const rs = await Promise.all(['p5', 'p6', 'p7'].map((p) => api(`/toeic/${p}/summary?range=all`).catch(() => null)));
      const n = rs.reduce((a, r) => a + (r ? r.answered : 0), 0);
      const ok = rs.reduce((a, r) => a + (r ? r.correct : 0), 0);
      const acc = n ? Math.round((ok / n) * 100) : 0;
      setSkill('rd', acc, n ? `Part 5–7 · แม่นยำ ${acc}% · ตอบ ${n.toLocaleString()} ข้อ` : 'TOEIC Part 5–7 · ยังไม่เริ่ม');
      if (!n) document.getElementById('skill-rd-pct').textContent = '—';
    } catch (_) { /* ไม่มีข้อมูล Reading */ }
    try {   // Speaking: คะแนนความชัดเจนเฉลี่ย (ดีที่สุดต่อประโยค) + จำนวนที่ผ่าน
      const s = await api('/speak/summary');
      setSkill('sp', s.avg || 0, s.tried ? `พูดผ่าน ${s.passed.toLocaleString()} ประโยค/คำ · ความชัดเจนเฉลี่ย ${s.avg}%` : 'ฝึกออกเสียง · ยังไม่เริ่ม');
      if (!s.tried) document.getElementById('skill-sp-pct').textContent = '—';
    } catch (_) { /* ไม่มีข้อมูล Speaking */ }
  }
  document.getElementById('dash-continue-gl').addEventListener('click', () => {
    if (!dashGrammarTarget || !window.EQGrammar) { navigateTo('grammar'); return; }
    if (dashGrammarTarget.lesson) window.EQGrammar.openLesson(dashGrammarTarget.lesson);
    else window.EQGrammar.openTopic(dashGrammarTarget.topic);
  });

  // Unit ถัดไปจาก Learning Path (ถ้ามี) — ใช้แทนเป้าหมายแบบระดับ
  async function loadDashNextUnit() {
    try {
      const { next, levels } = await api('/path');
      if (!next) return;
      // next ไม่มีจำนวนคำ — หา Unit ตัวเดียวกันในรายการระดับ (มี known/total)
      const unit = (levels || []).flatMap((l) => l.units || []).find((u) => u.id === next.id) || {};
      next.known = unit.known; next.total = unit.total;
      dashContinueTarget = { type: 'unit', unitId: next.id, level: next.level };
      document.getElementById('dash-continue-detail').innerHTML = `<span class="cont-meta">${G.emblem(next.level, { size: 'xs' })}<span>${escapeHtml(next.level)} · ${ic(G.iconName(next.icon), 'icon-sm')}</span></span><span class="cont-title">${escapeHtml(next.title)}</span>`;
      const total = next.total || 0;
      const pct = total ? Math.round(((next.known || 0) / total) * 100) : 0;
      document.getElementById('dash-continue-bar').style.width = `${pct}%`;
      document.getElementById('dash-continue-pct').textContent = total ? `ความคืบหน้า ${pct}% · รู้แล้ว ${next.known || 0}/${total} คำ` : '';
    } catch (_err) { /* ใช้เป้าหมายแบบเดิม */ }
  }

  // ปุ่มเรียนต่อ
  document.getElementById('dash-continue').addEventListener('click', () => {
    if (dashContinueTarget.type === 'unit') {
      startUnit(dashContinueTarget.unitId);
      return;
    }
    if (dashContinueTarget.type === 'grammar') {
      navigateTo('grammar');
    } else {
      openPath();   // หน้าเรียนปัจจุบัน (Learning Path) — แผนที่ระดับเดิมเลิกใช้แล้ว
    }
  });

  // คลิกแถวระดับ -> ไปหน้าคำศัพท์
  document.getElementById('dash-progress').addEventListener('click', (e) => {
    const more = e.target.closest('[data-dash-all]');
    if (more) {
      const open = more.getAttribute('aria-expanded') !== 'true';
      document.querySelectorAll('#dash-progress .dash-level-row.is-more').forEach((r) => r.classList.toggle('hidden', !open));
      more.setAttribute('aria-expanded', String(open));
      more.textContent = open ? 'ย่อ' : `ดูทุกระดับ (${document.querySelectorAll('#dash-progress .dash-level-row').length})`;
      return;
    }
    const row = e.target.closest('.dash-level-row');
    if (!row) return;
    pathState.openLevel = row.dataset.level || pathState.openLevel;
    openPath();
  });

  document.getElementById('home-btn-grammar').addEventListener('click', () => navigateTo('grammar'));
  on('home-btn-words', 'click', () => navigateTo('words'));
  document.getElementById('btn-map-back').addEventListener('click', openHome);
  on('home-btn-friends', 'click', openFriends);

  // ---------------------------------------------------------------
  // REALTIME — เชื่อมต่อ WebSocket เพื่อดูว่าใครออนไลน์
  // ---------------------------------------------------------------
  const rt = {
    socket: null,
    onlineCount: 0,
    onlineIds: new Set(),
    retryDelay: 1000,   // เริ่มลองใหม่หลัง 1 วินาที แล้วค่อย ๆ ถ่างออก
    retryTimer: null,
    manuallyClosed: false,
    failures: 0,        // ล้มเหลวติดกันกี่ครั้ง (ยังไม่เคยเปิดได้)
    giveUp: false,      // token ใช้ไม่ได้ -> หยุดลองใหม่
    ticketing: false,   // กำลังขอตั๋ว WebSocket
    gen: 0,             // รุ่นการเชื่อมต่อ (เพิ่มเมื่อ rtDisconnect)
    slowTimer: null,
  };
  const RT_OFFLINE_AFTER = 2;     // ล้มเหลวติดกันเท่านี้ = แสดงสถานะออฟไลน์ (ไม่ใช่ "กำลังเชื่อมต่อ" ตลอดไป)
  const RT_SLOW_MS = 8000;        // เชื่อมครั้งแรกเกินเท่านี้ = แสดงออฟไลน์พร้อมปุ่มลองใหม่
  // v1.10.0 Phase 5: ขอ "ตั๋ว" ใช้ครั้งเดียว (30 วิ) ผ่าน REST ก่อน แล้วต่อ /ws?ticket=… — JWT ไม่อยู่ใน URL อีก
  function rtConnect() {
    if (!state.token || rt.ticketing) return;
    if (rt.socket && (rt.socket.readyState === WebSocket.OPEN
      || rt.socket.readyState === WebSocket.CONNECTING)) return;
    rt.manuallyClosed = false;
    rt.ticketing = true;
    const gen = rt.gen; // rtDisconnect() เพิ่ม gen → ผลตั๋วที่ค้างอยู่ถูกทิ้ง (กันต่อหลังออกจากระบบ/ต่อซ้อน)
    api('/realtime/ticket', { method: 'POST', body: {} }).then((r) => {
      if (gen !== rt.gen) return;
      rt.ticketing = false;
      if (rt.manuallyClosed || !state.token) return;
      if (rt.socket && (rt.socket.readyState === WebSocket.OPEN || rt.socket.readyState === WebSocket.CONNECTING)) return;
      rtOpen(r.ticket);
    }).catch((err) => {
      if (gen !== rt.gen) return;
      rt.ticketing = false;
      if (err && err.status === 401) { rt.giveUp = true; renderRealtimeOffline(); return; }
      rt.failures += 1;
      if (rt.failures >= RT_OFFLINE_AFTER) renderRealtimeOffline();
      if (!rt.manuallyClosed) scheduleReconnect();
    });
  }
  function rtOpen(ticket) {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws?ticket=${encodeURIComponent(ticket)}`;
    let socket;
    try {
      socket = new WebSocket(url);
    } catch (_err) {
      scheduleReconnect();
      return;
    }
    rt.socket = socket;
    clearTimeout(rt.slowTimer);
    rt.slowTimer = setTimeout(() => { if (!rt.socket || rt.socket.readyState !== WebSocket.OPEN) renderRealtimeOffline(); }, RT_SLOW_MS);
    let opened = false;
    // ระหว่าง Ranked Match: ต่อไม่ติดใน 4 วินาที (เช่นเน็ตเพิ่งกลับมา socket ค้าง CONNECTING) -> ปิดแล้วลองใหม่ทันที
    if (rt.fast) setTimeout(() => { if (!opened && rt.socket === socket) { try { socket.close(); } catch (_e) { /* - */ } } }, 4000);
    socket.onopen = () => {
      opened = true;
      rt.retryDelay = 1000; // เชื่อมได้แล้ว รีเซ็ตเวลารอ
      rt.failures = 0;
      clearTimeout(rt.slowTimer);
      socket.send(JSON.stringify({ type: 'presence:who' }));
      window.dispatchEvent(new CustomEvent('eq:rt', { detail: { connected: true } }));
    };
    socket.onmessage = (event) => {
      let msg;
      try { msg = JSON.parse(event.data); } catch (_e) { return; }
      handleRealtimeMessage(msg);
    };
    socket.onclose = () => {
      rt.socket = null;
      if (!opened) rt.failures += 1;
      if (rt.manuallyClosed) return;
      if (opened) window.dispatchEvent(new CustomEvent('eq:rt', { detail: { connected: false } }));
      if (rt.failures >= RT_OFFLINE_AFTER) {
        renderRealtimeOffline();
        // ล้มเหลวซ้ำ: ตรวจว่า token ยังใช้ได้ไหม (เซิร์ฟเวอร์ปฏิเสธ WebSocket ด้วย 401 ตอน handshake
        // ซึ่งเบราว์เซอร์แยกไม่ออกจากเน็ตหลุด) — ถ้าหมดอายุ หยุดลองใหม่แทนการยิงทุก 30 วินาทีไปตลอด
        if (rt.failures === RT_OFFLINE_AFTER) {
          api('/auth/me').catch((err) => { if (err.status === 401) { rt.giveUp = true; renderRealtimeOffline(); } });
        }
      } else {
        setOnlineCount(null); // หลุดครั้งแรก — กำลังเชื่อมต่อใหม่
      }
      if (!rt.giveUp) scheduleReconnect();
    };
    socket.onerror = () => {
      try { socket.close(); } catch (_e) { /* ปิดไปแล้ว */ }
    };
  }
  function scheduleReconnect() {
    if (rt.retryTimer) return;
    rt.retryTimer = setTimeout(() => {
      rt.retryTimer = null;
      rtConnect();
    }, rt.retryDelay);
    // ถ่างเวลารอออกไปเรื่อย ๆ สูงสุด 30 วินาที กันยิงถี่ตอนเซิร์ฟเวอร์ล่ม
    // ระหว่าง Ranked Match: ลองใหม่ทุก ≤ 2 วินาที (ต้องกลับเข้าเกมให้ทันช่วง grace 30 วินาที)
    rt.retryDelay = Math.min(rt.retryDelay * 1.8, rt.fast ? 2000 : 30000);
  }
  function rtSetFast(on) {
    rt.fast = Boolean(on);
    if (on) rt.retryDelay = Math.min(rt.retryDelay, 1000);
    if (on && !rt.socket && rt.retryTimer && !rt.giveUp) { clearTimeout(rt.retryTimer); rt.retryTimer = null; rtConnect(); }
  }
  // เน็ตกลับมา -> ต่อ WebSocket ใหม่ทันที (ไม่ต้องรอรอบถัดไป)
  window.addEventListener('online', () => {
    if (!state.token || rt.giveUp) return;
    if (rt.socket && rt.socket.readyState === 1) return;
    if (rt.socket) { const old = rt.socket; rt.socket = null; old.onclose = null; try { old.close(); } catch (_e) { /* - */ } }
    clearTimeout(rt.retryTimer); rt.retryTimer = null; rt.retryDelay = 1000; rtConnect();
  });
  // v1.41.5 ทิ้งการเชื่อมต่อเดิมแล้วต่อใหม่ทันที — ใช้เมื่อสงสัยว่าเป็น "socket ผี" (พับแอปบน iOS: หน้าแอปยังเห็น OPEN แต่ส่งไม่ถึงเซิร์ฟเวอร์แล้ว)
  function rtKick() {
    if (!state.token || rt.giveUp) return;
    if (rt.socket) {
      const old = rt.socket; rt.socket = null; old.onclose = null; old.onerror = null; old.onmessage = null;
      try { old.close(); } catch (_e) { /* - */ }
      window.dispatchEvent(new CustomEvent('eq:rt', { detail: { connected: false } }));
    }
    clearTimeout(rt.retryTimer); rt.retryTimer = null; rt.retryDelay = 1000; rtConnect();
  }
  // สถานะออฟไลน์ที่ชัดเจน + ให้ผู้ใช้กดลองใหม่เองได้ (ห้ามค้าง "กำลังเชื่อมต่อ…" ตลอดเวลา)
  function renderRealtimeOffline() {
    const textEl = document.getElementById('online-count-text');
    const badgeEl = document.getElementById('online-badge');
    if (!badgeEl || !textEl) return;
    badgeEl.classList.add('offline');
    badgeEl.setAttribute('role', 'button');
    badgeEl.setAttribute('tabindex', '0');
    textEl.textContent = rt.giveUp ? 'ไม่ได้เชื่อมต่อ' : 'ไม่สามารถเชื่อมต่อได้ · แตะเพื่อลองใหม่';
  }
  function rtRetryNow() {
    if (rt.giveUp || (rt.socket && rt.socket.readyState === WebSocket.OPEN)) return;
    if (rt.retryTimer) { clearTimeout(rt.retryTimer); rt.retryTimer = null; }
    rt.retryDelay = 1000;
    setOnlineCount(null);
    rtConnect();
  }
  document.getElementById('online-badge').addEventListener('click', rtRetryNow);
  document.getElementById('online-badge').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); rtRetryNow(); }
  });
  function rtDisconnect() {
    rt.manuallyClosed = true;
    rt.gen += 1; rt.ticketing = false;
    clearTimeout(rt.slowTimer);
    rt.failures = 0;
    rt.giveUp = false;
    if (rt.retryTimer) { clearTimeout(rt.retryTimer); rt.retryTimer = null; }
    if (rt.socket) { try { rt.socket.close(); } catch (_e) { /* ปิดไปแล้ว */ } }
    rt.socket = null;
    rt.onlineIds.clear();
  }
  function handleRealtimeMessage(msg) {
    // แชทโลก — โมดูล public/js/worldchat.js (v1.15.0)
    if (typeof msg.type === 'string' && msg.type.startsWith('wt:')) {   // v1.39.0 Word Tiles
      if (window.EQWordTiles) window.EQWordTiles.onMessage(msg);
      return;
    }
    if (typeof msg.type === 'string' && msg.type.startsWith('cw:')) {   // v1.29.0 Crossword เล่นกับเพื่อน
      if (window.EQCrossword) window.EQCrossword.onMessage(msg);
      return;
    }
    if (typeof msg.type === 'string' && msg.type.startsWith('calm:')) {   // v1.41.0 จุดพักใจ
      if (window.EQCalm) window.EQCalm.onMessage(msg);
      return;
    }
    if (typeof msg.type === 'string' && msg.type.startsWith('raid:')) {   // v1.27.0 World Raid Boss
      if (window.EQRaid) window.EQRaid.onMessage(msg);
      return;
    }
    if (typeof msg.type === 'string' && msg.type.startsWith('gchat:')) {
      if (window.EQWorldChat) window.EQWorldChat.onMessage(msg);
      return;
    }
    // Ranked Quest (PvP) — โมดูล public/js/ranked.js
    if (typeof msg.type === 'string' && msg.type.startsWith('ranked:')) {
      if (window.EQRanked) window.EQRanked.onMessage(msg);
      return;
    }
    // ข้อความของระบบห้องแข่งให้โมดูลนั้นจัดการก่อน
    if (typeof msg.type === 'string' && msg.type.startsWith('room:')) {
      if (handleRoomMessage(msg)) return;
    }
    switch (msg.type) {
      case 'connected':
        setOnlineCount(msg.onlineCount);
        break;

      case 'presence:count':
        setOnlineCount(msg.count);
        break;

      case 'presence:list':
        rt.onlineIds = new Set(msg.userIds || []);
        setOnlineCount(msg.count);
        if (currentScreenIs('screen-friends')) renderFriendsScreen();
        if (chatState.peer) renderPeer();
        break;

      case 'friend:presence':
        if (msg.online) rt.onlineIds.add(msg.userId);
        else rt.onlineIds.delete(msg.userId);
        if (currentScreenIs('screen-friends')) renderFriendsScreen();
        if (chatState.peer && chatState.peer.id === msg.userId) renderPeer();
        break;

      case 'friend:request': {
        // v1.18.4 บอกชื่อผู้ส่ง + แตะเพื่อเปิดหน้าเพื่อน · จุดแดงบนเมนู "เล่น" ขึ้นทันที (updateFriendBadges)
        loadFriendData().then(() => {
          if (currentScreenIs('screen-friends')) markFriendRequestsSeen();   // อยู่หน้าเพื่อนอยู่แล้ว = เห็นแล้ว
          const rq = friendState.incoming.find((x) => Number(x.friendshipId) === Number(msg.friendshipId));
          const el = toast(rq ? `${rq.username} ส่งคำขอเป็นเพื่อน — แตะเพื่อดู` : 'มีคำขอเป็นเพื่อนใหม่ — แตะเพื่อดู', 'success', { ms: 7000 });
          if (el) {
            el.classList.add('toast-action'); el.setAttribute('role', 'button'); el.tabIndex = 0;
            const go = () => { el.remove(); navigateTo('friends'); };
            el.addEventListener('click', go);
            el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
          }
        });
        break;
      }

      case 'friend:accepted':
        toast('มีคนตอบรับคำขอเป็นเพื่อนของคุณแล้ว', 'success');
        loadFriendData();
        break;

      case 'friend:removed':
        loadFriendData();
        break;

      case 'chat:message':
        onChatMessage(msg);
        break;

      case 'chat:read':
        onChatRead(msg);
        break;

      default:
        break;
    }
  }

  function currentScreenIs(id) {
    const el = document.getElementById(id);
    return el && !el.classList.contains('hidden');
  }

  function setOnlineCount(count) {
    rt.onlineCount = count;
    const textEl = document.getElementById('online-count-text');
    const badgeEl = document.getElementById('online-badge');
    const friendsBadge = document.getElementById('friends-online-badge');

    if (count === null || count === undefined) {
      if (textEl) textEl.textContent = 'กำลังเชื่อมต่อ…';
      if (badgeEl) badgeEl.classList.add('offline');
      return;
    }
    if (badgeEl) {
      badgeEl.classList.remove('offline');
      badgeEl.removeAttribute('role');
      badgeEl.removeAttribute('tabindex');
    }
    if (textEl) {
      textEl.textContent = count === 1
        ? 'มีคุณคนเดียวที่ออนไลน์อยู่'
        : `กำลังใช้งานอยู่ ${count} คน`;
    }
    if (friendsBadge) friendsBadge.textContent = `ออนไลน์ ${count} คน`;
  }


  // ---------------------------------------------------------------
  // BATTLE ROOM — ห้องแข่งคำศัพท์
  // ---------------------------------------------------------------
  const battle = {
    room: null,
    level: 'A1',
    count: 10,
    myScore: 0,
    answered: false,
    timerRAF: null,
    questionEndsAt: 0,
  };

  function rtSend(type, payload = {}) {
    if (!rt.socket || rt.socket.readyState !== WebSocket.OPEN) {
      toast('ยังไม่ได้เชื่อมต่อ กำลังลองใหม่…', 'error');
      rtConnect();
      return false;
    }
    rt.socket.send(JSON.stringify({ type, ...payload }));
    return true;
  }

  document.getElementById('home-btn-battle').addEventListener('click', () => {
    document.getElementById('battle-error').textContent = '';
    showScreen('screen-battle-home');
  });
  document.getElementById('btn-battle-back').addEventListener('click', openHome);

  document.getElementById('battle-level-picker').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-level]');
    if (!chip) return;
    document.querySelectorAll('#battle-level-picker .level-chip')
      .forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    battle.level = chip.dataset.level;
  });
  document.getElementById('battle-count-picker').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-count]');
    if (!chip) return;
    document.querySelectorAll('#battle-count-picker .level-chip')
      .forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    battle.count = Number(chip.dataset.count);
  });

  document.getElementById('btn-create-room').addEventListener('click', () => {
    rtSend('room:create', { level: battle.level, questionCount: battle.count });
  });

  document.getElementById('btn-join-room').addEventListener('click', joinByCode);
  document.getElementById('join-code-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); joinByCode(); }
  });

  function joinByCode() {
    const code = document.getElementById('join-code-input').value.trim().toUpperCase();
    const errEl = document.getElementById('battle-error');
    errEl.textContent = '';
    if (code.length !== 6) {
      errEl.textContent = 'รหัสห้องต้องมี 6 ตัวอักษร';
      return;
    }
    rtSend('room:join', { code });
  }

  document.getElementById('btn-lobby-leave').addEventListener('click', () => {
    rtSend('room:leave');
    battle.room = null;
    openHome();
  });

  document.getElementById('btn-ready').addEventListener('click', () => {
    const me = battle.room && battle.room.players.find((p) => state.user && p.id === state.user.id);
    rtSend('room:ready', { ready: !(me && me.ready) });
  });
  document.getElementById('btn-start-battle').addEventListener('click', () => {
    rtSend('room:start');
  });

  document.getElementById('btn-copy-code').addEventListener('click', async () => {
    const code = battle.room ? battle.room.code : '';
    try {
      await navigator.clipboard.writeText(code);
      toast('คัดลอกรหัสแล้ว', 'success');
    } catch (_err) {
      toast(`รหัสห้อง: ${code}`);
    }
  });

  document.getElementById('btn-battle-again').addEventListener('click', () => {
    if (battle.room) {
      showScreen('screen-battle-lobby');
      renderLobby();
    } else {
      openHome();
    }
  });
  document.getElementById('btn-battle-exit').addEventListener('click', () => {
    rtSend('room:leave');
    battle.room = null;
    openHome();
  });

  document.getElementById('lobby-invite-list').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-invite]');
    if (!btn) return;
    rtSend('room:invite', { userId: Number(btn.dataset.invite) });
    btn.disabled = true;
    btn.textContent = 'ชวนแล้ว';
  });

  function renderLobby() {
    const room = battle.room;
    if (!room) return;

    document.getElementById('room-code').textContent = room.code;
    document.getElementById('lobby-level').textContent =
      `${room.level} · ${room.questionCount} ข้อ`;
    document.getElementById('lobby-player-count').textContent = room.players.length;

    document.getElementById('lobby-players').innerHTML = room.players.map((p) => {
      const tags = [];
      if (p.isHost) tags.push('<span class="relation-tag">เจ้าของห้อง</span>');
      if (!p.connected) tags.push(`<span class="relation-tag tag-off">${ic('wifi-off', 'icon-sm')} หลุด · รอกลับมา</span>`);
      else if (!p.isHost) tags.push(p.ready ? `<span class="relation-tag tag-ready">${ic('check', 'icon-sm')} พร้อม</span>` : '<span class="relation-tag tag-wait">รอ…</span>');
      return `
        <div class="friend-row">
          <div class="friend-avatar-wrap">
            ${friendAvatarHtml(p)}
            <span class="status-dot ${p.connected ? 'online' : 'offline'}"></span>
          </div>
          <div class="friend-info">
            <div class="friend-name">${escapeHtml(p.username)}</div>
          </div>
          <div class="friend-actions">${tags.join('')}</div>
        </div>`;
    }).join('');

    const isHost = state.user && room.hostId === state.user.id;
    const startBtn = document.getElementById('btn-start-battle');
    const hint = document.getElementById('lobby-hint');
    const readyBtn = document.getElementById('btn-ready');
    const others = room.players.filter((p) => !p.isHost && p.connected);
    const readyN = others.filter((p) => p.ready).length;
    const me = room.players.find((p) => state.user && p.id === state.user.id);
    startBtn.classList.toggle('hidden', !isHost);
    hint.classList.toggle('hidden', isHost);
    readyBtn.classList.toggle('hidden', isHost || !me);
    if (me && !isHost) {
      readyBtn.innerHTML = me.ready ? `${ic('check', 'icon-sm')} พร้อมแล้ว (แตะเพื่อยกเลิก)` : 'ฉันพร้อมแล้ว';
      readyBtn.setAttribute('aria-pressed', String(Boolean(me.ready)));
      readyBtn.classList.toggle('btn-primary', !me.ready);
      readyBtn.classList.toggle('btn-secondary', Boolean(me.ready));
    }
    document.getElementById('lobby-ready-count').textContent = others.length ? `พร้อมแล้ว ${readyN}/${others.length} คน` : '';
    if (isHost) {
      const allReady = readyN === others.length;
      startBtn.disabled = !allReady;
      startBtn.textContent = room.players.length < 2 ? 'เริ่มแข่ง (เล่นคนเดียวไม่ได้ EXP)'
        : allReady ? 'เริ่มแข่ง' : `รอให้ทุกคนพร้อม (${readyN}/${others.length})`;
    }

    const inRoom = new Set(room.players.map((p) => p.id));
    const invitable = friendState.friends.filter((f) => isUserOnline(f.id) && !inRoom.has(f.id));
    const section = document.getElementById('lobby-invite-section');
    section.classList.toggle('hidden', invitable.length === 0);
    document.getElementById('lobby-invite-list').innerHTML = invitable.map((f) =>
      friendRowHtml(f, `<button class="mini-btn accept" data-invite="${f.id}">ชวน</button>`)
    ).join('');
  }

  function renderScoreboard(players) {
    const el = document.getElementById('battle-scoreboard');
    if (!el || !players) return;
    el.innerHTML = players.slice(0, 6).map((p, i) => `
      <div class="sb-item ${state.user && p.id === state.user.id ? 'me' : ''}">
        <span class="sb-rank">${i + 1}</span>
        <span class="sb-name">${escapeHtml(p.username)}</span>
        <span class="sb-score">${p.score}</span>
        ${p.answered ? `<span class="sb-check" aria-label="ตอบแล้ว">${ic('check', 'icon-sm')}</span>` : ''}
      </div>
    `).join('');
  }

  function startQuestionTimer(durationMs) {
    cancelAnimationFrame(battle.timerRAF);
    battle.questionEndsAt = Date.now() + durationMs;
    const fill = document.getElementById('battle-timer-fill');

    function tick() {
      const remain = Math.max(0, battle.questionEndsAt - Date.now());
      const pct = (remain / durationMs) * 100;
      fill.style.width = `${pct}%`;
      fill.classList.toggle('warning', pct < 33);
      if (remain > 0) battle.timerRAF = requestAnimationFrame(tick);
    }
    tick();
  }

  function renderBattleQuestion(msg) {
    battle.answered = false;
    showScreen('screen-battle-play');

    document.getElementById('battle-q-count').textContent =
      `ข้อ ${msg.index + 1} / ${msg.total}`;
    document.getElementById('battle-my-score').textContent = battle.myScore;
    document.getElementById('battle-q-kind').innerHTML =
      msg.kind === 'spelling' ? `${ic('pencil-line', 'icon-sm')} เลือกคำที่สะกดถูก` : `${ic('book-open', 'icon-sm')} คำนี้แปลว่าอะไร`;
    document.getElementById('battle-q-prompt').textContent = msg.prompt;
    document.getElementById('battle-progress').textContent = '';

    const wrap = document.getElementById('battle-choices');
    wrap.innerHTML = '';
    msg.choices.forEach((choice, i) => {
      const btn = document.createElement('button');
      btn.className = 'quiz-choice';
      btn.textContent = choice;
      btn.dataset.index = i;
      btn.addEventListener('click', () => {
        if (battle.answered) return;
        battle.answered = true;
        btn.classList.add('chosen');
        wrap.querySelectorAll('.quiz-choice').forEach((b) => { b.disabled = true; });
        rtSend('room:answer', { index: i });
      });
      wrap.appendChild(btn);
    });

    startQuestionTimer(msg.durationMs || 12000);
  }

  function showBattleReveal(msg) {
    cancelAnimationFrame(battle.timerRAF);
    const wrap = document.getElementById('battle-choices');
    wrap.querySelectorAll('.quiz-choice').forEach((btn, i) => {
      btn.disabled = true;
      if (i === msg.correctIndex) btn.classList.add('correct');
      else if (btn.classList.contains('chosen')) btn.classList.add('wrong');
    });
    renderScoreboard(msg.players);
  }

  function showBattleResult(msg) {
    showScreen('screen-battle-result');
    const me = msg.ranking.find((r) => state.user && r.id === state.user.id);
    // อันดับ 1–3 = เหรียญ (รูปทรงต่างกัน) · อันดับอื่น = Mascot ให้กำลังใจ
    const resultTier = me && { 1: 'gold', 2: 'silver', 3: 'bronze' }[me.rank];
    document.getElementById('battle-result-icon').innerHTML = resultTier
      ? G.tierBadge(resultTier, String(me.rank), 'tier-xl tier-unlock', `อันดับ ${me.rank}`)
      : G.mascot(me ? 'encouragement' : 'normal', 'mascot-lg');
    document.getElementById('battle-result-title').textContent =
      me && me.rank === 1 ? (msg.draw ? 'เสมอ!' : 'ชนะแล้ว!') : 'จบเกม!';
    document.getElementById('battle-result-rank').textContent =
      me ? `อันดับ ${me.rank}${me.tied ? ' (เท่ากัน)' : ''} · ${me.score} คะแนน · ตอบถูก ${me.correctCount}/${me.total}` : '';

    const expEl = document.getElementById('battle-result-exp');
    if (msg.noExpReason) expEl.textContent = msg.noExpReason;
    else expEl.textContent = msg.gainedExp > 0
      ? `ได้รับ ${msg.gainedExp} EXP`
      : 'ไม่ได้ EXP รอบนี้';

    document.getElementById('battle-ranking').innerHTML = msg.ranking.map((r) => `
      <div class="friend-row ${state.user && r.id === state.user.id ? 'me-row' : ''}">
        <div class="rank-num">${G.rankBadge(r.rank)}${r.tied ? '<small>=</small>' : ''}</div>
        <div class="friend-info">
          <div class="friend-name">${escapeHtml(r.username)}</div>
          <div class="friend-meta">ตอบถูก ${r.correctCount}/${r.total}</div>
        </div>
        <div class="rank-score">${r.score}</div>
      </div>
    `).join('');

    if (msg.levelInfo && state.user) {
      const before = state.user.level;
      Object.assign(state.user, {
        exp: msg.levelInfo.exp,
        level: msg.levelInfo.level,
        expIntoLevel: msg.levelInfo.expIntoLevel,
        expForNextLevel: msg.levelInfo.expForNextLevel,
        progressPercent: msg.levelInfo.progressPercent,
      });
      renderHud();
      if (msg.levelInfo.level > before) showLevelUp(msg.levelInfo);
    }
  }

  // v1.18.4 คำเชิญเข้าห้อง: กล่องในหน้าเว็บ (เดิม window.confirm ที่ค้างทั้งแท็บ — ถูกส่งรัว ๆ แล้วใช้งานไม่ได้)
  //   แสดงทีละคำเชิญ · ปิดเองใน 30 วินาที
  function showInvite(msg) {
    if (document.getElementById('room-invite-ov')) return;
    const ov = document.createElement('div');
    ov.className = 'modal-overlay';
    ov.id = 'room-invite-ov';
    ov.innerHTML = `<div class="modal-card"><h2>คำเชิญเข้าห้องแข่ง</h2><p class="room-invite-text"></p>
      <div class="room-invite-actions" style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">
        <button class="btn btn-secondary" type="button" data-inv="no">ไม่ใช่ตอนนี้</button>
        <button class="btn btn-primary" type="button" data-inv="yes">เข้าร่วม</button></div></div>`;
    ov.querySelector('.room-invite-text').textContent = `${msg.from} ชวนคุณเข้าห้องแข่งคำศัพท์ (ระดับ ${msg.level}) — เข้าร่วมเลยไหม?`;
    document.body.appendChild(ov);
    makeDialog(ov, { label: 'คำเชิญเข้าห้องแข่ง' });
    const t = setTimeout(() => ov.remove(), 30000);
    ov.querySelector('[data-inv="no"]').addEventListener('click', () => { clearTimeout(t); ov.remove(); });
    ov.querySelector('[data-inv="yes"]').addEventListener('click', () => { clearTimeout(t); ov.remove(); rtSend('room:join', { code: msg.code }); });
  }

  function handleRoomMessage(msg) {
    switch (msg.type) {
      case 'room:joined':
        battle.room = msg;
        battle.myScore = 0;
        showScreen('screen-battle-lobby');
        renderLobby();
        return true;

      case 'room:state':
        battle.room = msg;
        if (currentScreenIs('screen-battle-lobby')) renderLobby();
        if (msg.status === 'lobby' && currentScreenIs('screen-battle-play')) {
          showScreen('screen-battle-lobby');
          renderLobby();
        }
        return true;

      case 'room:left':
        battle.room = null;
        return true;

      // เชื่อมต่อใหม่หลังรีเฟรช/เน็ตหลุด: กลับเข้าห้องเดิมอัตโนมัติ (ไม่ต้องจำรหัส)
      case 'room:resume': {
        battle.room = msg.room;
        toast('กลับเข้าห้องแข่งเดิมแล้ว', 'success');
        if (msg.question) {
          renderBattleQuestion({ ...msg.question, durationMs: msg.question.remainingMs });
          if (msg.answered) document.querySelectorAll('#battle-choices button').forEach((b) => { b.disabled = true; });
        } else if (msg.room.status === 'lobby') {
          showScreen('screen-battle-lobby');
          renderLobby();
        } else {
          showScreen('screen-battle-play');
          document.getElementById('battle-q-kind').textContent = 'กำลังกลับเข้าเกม…';
        }
        return true;
      }

      case 'room:host':
        toast(msg.message, 'info');
        return true;

      case 'room:countdown':
        showScreen('screen-battle-play');
        document.getElementById('battle-q-kind').textContent = 'เตรียมตัว…';
        document.getElementById('battle-q-prompt').textContent = msg.seconds;
        document.getElementById('battle-choices').innerHTML = '';
        document.getElementById('battle-progress').textContent = '';
        return true;

      case 'room:question':
        renderBattleQuestion(msg);
        return true;

      case 'room:answered':
        battle.myScore = msg.score;
        document.getElementById('battle-my-score').textContent = msg.score;
        if (msg.gained > 0) toast(`+${msg.gained} คะแนน`, 'success');
        return true;

      case 'room:progress':
        document.getElementById('battle-progress').textContent =
          `ตอบแล้ว ${msg.answered} / ${msg.total} คน`;
        return true;

      case 'room:reveal':
        showBattleReveal(msg);
        return true;

      case 'room:ended':
        showBattleResult(msg);
        return true;

      case 'room:invited':
        showInvite(msg);
        return true;

      case 'room:inviteSent':
        toast('ส่งคำเชิญแล้ว', 'success');
        return true;

      case 'room:error': {
        toast(msg.message || 'เกิดข้อผิดพลาด', 'error');
        const errEl = document.getElementById('battle-error');
        if (errEl && currentScreenIs('screen-battle-home')) errEl.textContent = msg.message;
        return true;
      }

      default:
        return false;
    }
  }

  // ---------------------------------------------------------------
  // ADMIN — จัดการเนื้อหาคำศัพท์ (แสดงเฉพาะ admin; สิทธิ์จริงตรวจที่เซิร์ฟเวอร์)
  // ---------------------------------------------------------------
  const adminState = { page: 1, total: 0, pageSize: 30, words: [], editing: null, topics: [] };

  function isAdmin() {
    return Boolean(state.user && state.user.role === 'admin');
  }

  async function openAdmin() {
    if (!isAdmin()) { openHome(); return; }
    showScreen('screen-admin');
    adminState.page = 1;
    await Promise.all([loadAdminStats(), loadAdminWords(), loadAdminReports()]);
    if (window.EQC2) window.EQC2.mountAdmin().catch(() => {});
    if (window.EQAvatar) window.EQAvatar.mountAdmin();   // v1.8.0: จัดการของตกแต่ง
    if (window.EQTcas) window.EQTcas.mountAdmin();   // v1.19.0 ข้อสอบ TCAS: แจ้งข้อผิด / ซ่อนข้อ
    if (window.EQEventCarousel) window.EQEventCarousel.mountAdmin();   // v1.17.0 แบนเนอร์กิจกรรม
    if (window.EQSupporters) window.EQSupporters.mountAdmin();   // v1.28.0 บอร์ดผู้สนับสนุน
    if (window.EQChristmas) window.EQChristmas.mountAdmin();
    if (window.EQNewYear) window.EQNewYear.mountAdmin();   // v1.43.0 ตั้งค่ากิจกรรมปีใหม่ 2570   // v1.25.0 ตั้งค่าคริสต์มาส (ไม่ต้อง deploy)
    if (window.EQDashboard) window.EQDashboard.mountAdmin();  // v1.11.0: ผู้ใช้ — บัญชีทดสอบ / ประวัติ (ระบบตรวจสลิปสมาชิกยกเลิกแล้ว)
  }

  // ---------- รายงานผู้ใช้ (Social Safety) ----------
  const REASON_TH = { spam: 'สแปม', harassment: 'คุกคาม', inappropriate_name: 'ชื่อ/รูปไม่เหมาะสม', cheating: 'โกง', other: 'อื่น ๆ' };
  async function loadAdminReports() {
    const box = document.getElementById('admin-reports-list');
    try {
      const { reports, openCount } = await api('/admin/reports?status=open');
      const badge = document.getElementById('admin-reports-count');
      badge.textContent = String(openCount); badge.classList.toggle('hidden', openCount === 0);
      box.innerHTML = reports.length ? reports.map((r) => `
        <div class="admin-report">
          <div><b>${escapeHtml(r.reported)}</b> · ${escapeHtml(REASON_TH[r.reason] || r.reason)}
            <span class="admin-tag">${r.total_reports} รายงานทั้งหมด</span></div>
          <div class="admin-row-src">โดย ${escapeHtml(r.reporter)} · ${new Date(r.created_at).toLocaleString('th-TH')}</div>
          ${r.details ? `<p class="admin-report-details">${escapeHtml(r.details)}</p>` : ''}
          ${/^\[วาดทายศัพท์\]/.test(r.details || '') ? `<div class="dg-evidence" id="dg-ev-${r.id}"><button class="mini-btn ghost" type="button" data-dg-evidence="${r.id}">ดูภาพวาดที่ถูกรายงาน</button></div>` : ''}
          <div class="admin-report-actions">
            <button class="mini-btn" type="button" data-report="${r.id}" data-status="reviewed">ตรวจแล้ว</button>
            <button class="mini-btn ghost" type="button" data-report="${r.id}" data-status="dismissed">ไม่ผิด / ยกเลิก</button>
          </div>
        </div>`).join('') : G.emptyState({ art: 'empty-review', title: 'ไม่มีรายงานที่รอตรวจ', text: 'รายงานใหม่จากผู้ใช้จะแสดงที่นี่', compact: true });
    } catch (err) {
      box.innerHTML = `<div class="form-error">${escapeHtml(err.message)}</div>`;
    }
  }
  document.getElementById('admin-reports-list').addEventListener('click', async (e) => {
    // v1.20.0 หลักฐานภาพวาด (วาดทายศัพท์) — เส้นที่บันทึกตอนกดรายงาน วาดลงกระดานให้ผู้ดูแลดู
    const ev = e.target.closest('[data-dg-evidence]');
    if (ev) {
      const id = ev.dataset.dgEvidence; const box = document.getElementById(`dg-ev-${id}`);
      try {
        const d = await api(`/draw/admin/evidence/${id}`);
        box.innerHTML = `<p class="admin-row-src">คำ: <b>${escapeHtml(d.word || '-')}</b> · ห้อง ${escapeHtml(d.room)} · ${d.strokes.length} เส้น</p><canvas width="1000" height="750" class="dg-ev-canvas" style="width:100%;max-width:420px;aspect-ratio:4/3;background:#fff;border:1px solid var(--color-border);border-radius:10px"></canvas>`;
        const c = box.querySelector('canvas').getContext('2d');
        c.fillStyle = '#fff'; c.fillRect(0, 0, 1000, 750); c.lineCap = 'round'; c.lineJoin = 'round';
        const last = new Map();
        for (const st of d.strokes) {
          if (!st || !Array.isArray(st.p) || !st.p.length) continue;
          c.strokeStyle = st.e ? '#fff' : (d.palette.colors[st.c] || '#111827'); c.lineWidth = (d.palette.sizes[st.w] || 9) * (st.e ? 2.2 : 1);
          c.beginPath(); const p0 = last.get(st.id) || st.p[0]; c.moveTo(p0[0], p0[1]);
          for (const [x, y] of st.p) c.lineTo(x, y);
          c.stroke(); last.set(st.id, st.p[st.p.length - 1]);
        }
      } catch (err) { box.innerHTML = `<p class="form-error">${escapeHtml(err.message)}</p>`; }
      return;
    }
    const b = e.target.closest('[data-report]');
    if (!b) return;
    b.disabled = true;
    try { await api(`/admin/reports/${b.dataset.report}`, { method: 'POST', body: { status: b.dataset.status } }); loadAdminReports(); }
    catch (err) { toast(err.message, 'error'); b.disabled = false; }
  });

  async function loadAdminStats() {
    const el = document.getElementById('admin-stats');
    try {
      const s = await api('/admin/stats');
      adminState.topics = s.topics || [];
      const pct = s.total ? Math.round((s.reviewed / s.total) * 100) : 0;
      el.innerHTML = `
        <div class="admin-stat"><b>${s.reviewed}</b><span>ตรวจแล้ว (${pct}%)</span></div>
        <div class="admin-stat"><b>${s.auto}</b><span>ยังไม่ตรวจ</span></div>
        <div class="admin-stat warn"><b>${s.risky}</b><span>เสี่ยงผิด</span></div>
        <div class="admin-stat"><b>${s.with_thai}</b><span>มีคำแปลไทยที่ตรวจ</span></div>`;
      const badge = document.getElementById('dash-admin-badge');
      if (badge) badge.textContent = s.risky > 0 ? `${s.risky} คำเสี่ยง` : '';
    } catch (err) {
      el.innerHTML = `<div class="form-error">${escapeHtml(err.message)}</div>`;
    }
  }

  async function loadAdminWords() {
    const list = document.getElementById('admin-word-list');
    list.innerHTML = G.skeleton('list', 5);
    const params = new URLSearchParams({
      status: document.getElementById('admin-filter-status').value,
      level: document.getElementById('admin-filter-level').value,
      sort: document.getElementById('admin-filter-sort').value,
      q: document.getElementById('admin-filter-q').value.trim(),
      page: String(adminState.page),
    });
    try {
      const data = await api(`/admin/words?${params.toString()}`);
      adminState.words = data.words;
      adminState.total = data.total;
      adminState.pageSize = data.pageSize;

      if (data.words.length === 0) {
        list.innerHTML = G.emptyState({ art: 'empty-search', title: 'ไม่พบคำตามเงื่อนไขนี้', text: 'ลองเปลี่ยนคำค้นหรือตัวกรอง', compact: true });
      } else {
        list.innerHTML = data.words.map((w) => `
          <div class="admin-row">
            <div class="admin-row-main">
              <div class="admin-row-word">
                ${escapeHtml(w.word)}
                <span class="admin-tag">${escapeHtml(w.level)}</span>
                <span class="admin-tag">${escapeHtml(w.category || '')}</span>
                ${w.flagNote ? `<span class="admin-tag warn">${ic('triangle-alert', 'icon-sm')} ต้องตรวจ</span>` : ''}
                ${w.status === 'reviewed' ? '<span class="admin-tag ok">ตรวจแล้ว</span>' : ''}
              </div>
              <div class="admin-row-ipa">${w.ipa ? `/${escapeHtml(w.ipa)}/` : ''} ${w.thai ? `· ${escapeHtml(w.thai)}` : ''}</div>
              <div class="admin-row-def">${escapeHtml(w.definition || '(ไม่มีความหมายภาษาอังกฤษ)')}</div>
              ${w.flagNote ? `<div class="admin-row-flag">${ic('triangle-alert', 'icon-sm')} ${escapeHtml(w.flagNote)}</div>` : ''}
              ${w.sourceRawEntry ? `<div class="admin-row-src">ต้นฉบับ Oxford: <code>${escapeHtml(w.sourceRawEntry)}</code></div>` : ''}
            </div>
            <div class="admin-row-actions">
              <button class="mini-btn accept" data-edit="${escapeHtml(w.id)}">แก้ไข</button>
              ${w.status === 'auto' ? `<button class="mini-btn ghost" data-approve="${escapeHtml(w.id)}">ถูกแล้ว</button>` : ''}
            </div>
          </div>`).join('');
      }

      const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
      document.getElementById('admin-page-info').textContent = `หน้า ${data.page} / ${pages} · ${data.total} คำ`;
      document.getElementById('admin-prev').disabled = data.page <= 1;
      document.getElementById('admin-next').disabled = data.page >= pages;
    } catch (err) {
      list.innerHTML = `<div class="form-error">${escapeHtml(err.message)}</div>`;
    }
  }

  function openAdminEdit(id) {
    const w = adminState.words.find((x) => x.id === id);
    if (!w) return;
    adminState.editing = w;
    document.getElementById('admin-edit-title').textContent = w.word;
    document.getElementById('admin-edit-meta').textContent =
      `${w.id} · ${w.level} · ${w.category || ''}${w.senseCount ? ` · WordNet มี ${w.senseCount} ความหมาย` : ''}`;
    const topicSel = document.getElementById('admin-edit-topic');
    topicSel.innerHTML = adminState.topics
      .map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.th)}</option>`).join('');
    topicSel.value = w.topic || '';
    document.getElementById('admin-edit-thai').value = w.thai || '';
    document.getElementById('admin-edit-ipa').value = w.ipa || '';
    document.getElementById('admin-edit-def').value = w.definition || '';
    document.getElementById('admin-edit-ex').value = w.example || '';
    document.getElementById('admin-edit-error').textContent = '';
    adminState.opener = document.activeElement;
    document.getElementById('admin-modal').classList.remove('hidden');
    document.body.classList.add('dialog-open');
    document.getElementById('admin-edit-thai').focus();
  }

  function closeAdminEdit() {
    document.getElementById('admin-modal').classList.add('hidden');
    document.body.classList.remove('dialog-open');
    adminState.editing = null;
    if (adminState.opener && document.contains(adminState.opener)) adminState.opener.focus({ preventScroll: true });
  }
  document.getElementById('admin-modal').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); closeAdminEdit(); return; }
    trapTab(e, document.querySelector('#admin-modal .admin-modal-card'));
  });

  async function saveAdminEdit() {
    const w = adminState.editing;
    if (!w) return;
    const btn = document.getElementById('admin-edit-save');
    btn.disabled = true;
    try {
      await api(`/admin/words/${encodeURIComponent(w.id)}`, {
        method: 'PATCH',
        body: (() => {
          const b = {
            thai: document.getElementById('admin-edit-thai').value,
            ipa: document.getElementById('admin-edit-ipa').value,
            definition: document.getElementById('admin-edit-def').value,
            example: document.getElementById('admin-edit-ex').value,
          };
          // ส่งหัวข้อเฉพาะเมื่อเปลี่ยนจริง (กันเปลี่ยนสถานะหัวข้อเป็น manual โดยไม่ตั้งใจ)
          const topic = document.getElementById('admin-edit-topic').value;
          if (topic && topic !== w.topic) b.topic = topic;
          return b;
        })(),
      });
      closeAdminEdit();
      toast(`บันทึก "${w.word}" แล้ว`, 'success');
      await Promise.all([loadAdminStats(), loadAdminWords()]);
    } catch (err) {
      document.getElementById('admin-edit-error').textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  }

  document.getElementById('dash-admin').addEventListener('click', openAdmin);
  document.getElementById('btn-admin-back').addEventListener('click', openHome);
  document.getElementById('admin-edit-cancel').addEventListener('click', closeAdminEdit);
  document.getElementById('admin-edit-save').addEventListener('click', saveAdminEdit);
  document.getElementById('admin-modal').addEventListener('click', (e) => {
    if (e.target.id === 'admin-modal') closeAdminEdit(); // กดพื้นหลังเพื่อปิด
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && adminState.editing) closeAdminEdit();
  });

  ['admin-filter-status', 'admin-filter-level', 'admin-filter-sort'].forEach((id) => {
    document.getElementById(id).addEventListener('change', () => { adminState.page = 1; loadAdminWords(); });
  });
  let adminSearchTimer = null;
  document.getElementById('admin-filter-q').addEventListener('input', () => {
    clearTimeout(adminSearchTimer);
    adminSearchTimer = setTimeout(() => { adminState.page = 1; loadAdminWords(); }, 350);
  });
  document.getElementById('admin-prev').addEventListener('click', () => {
    if (adminState.page > 1) { adminState.page -= 1; loadAdminWords(); }
  });
  document.getElementById('admin-next').addEventListener('click', () => {
    adminState.page += 1; loadAdminWords();
  });

  document.getElementById('admin-word-list').addEventListener('click', async (e) => {
    const editBtn = e.target.closest('[data-edit]');
    if (editBtn) { openAdminEdit(editBtn.dataset.edit); return; }
    const approveBtn = e.target.closest('[data-approve]');
    if (approveBtn) {
      approveBtn.disabled = true;
      try {
        await api(`/admin/words/${encodeURIComponent(approveBtn.dataset.approve)}/approve`, { method: 'POST' });
        toast('ยืนยันว่าถูกต้องแล้ว', 'success');
        await Promise.all([loadAdminStats(), loadAdminWords()]);
      } catch (err) {
        toast(err.message, 'error');
        approveBtn.disabled = false;
      }
    }
  });

  // ---------------------------------------------------------------
  // PLACEMENT TEST — แบบทดสอบวัดระดับ (เซิร์ฟเวอร์เก็บเฉลยและให้คะแนนเอง)
  // ---------------------------------------------------------------
  const plState = { attemptId: null, questions: [], answers: [], index: 0, result: null, review: null };

  const LEVEL_LABEL = {
    'Pre-A1': 'เริ่มต้น (ต่ำกว่า A1)', A1: 'A1 ระดับเริ่มต้น', A2: 'A2 ระดับพื้นฐาน',
    B1: 'B1 ระดับกลาง', B2: 'B2 ระดับกลางค่อนสูง', C1: 'C1 ระดับสูง',
  };

  function showPlPanel(which) {
    ['pl-intro', 'pl-quiz', 'pl-result'].forEach((id) => {
      document.getElementById(id).classList.toggle('hidden', id !== which);
    });
  }

  // ---------- ทำต่อได้: เก็บคำตอบไว้ในเครื่อง (ข้อสอบไม่มีเฉลยฝั่งหน้าเว็บ) · เซิร์ฟเวอร์คืนชุดเดิมภายใน 2 ชม. ----------
  const PL_SAVE_KEY = 'eq_placement_progress';
  const PL_SAVE_HOURS = 2;
  function plSave() {
    try { localStorage.setItem(PL_SAVE_KEY, JSON.stringify({ attemptId: plState.attemptId, answers: plState.answers, index: plState.index, at: Date.now() })); } catch (_) { /* ignore */ }
  }
  function plSaved() {
    try {
      const v = JSON.parse(localStorage.getItem(PL_SAVE_KEY) || 'null');
      return v && Date.now() - v.at < PL_SAVE_HOURS * 3600000 ? v : null;
    } catch (_) { return null; }
  }
  function plClear() { try { localStorage.removeItem(PL_SAVE_KEY); } catch (_) { /* ignore */ } }

  function openPlacement() {
    showScreen('screen-placement');
    document.getElementById('pl-error').textContent = '';
    const saved = plSaved();
    document.getElementById('pl-start').textContent = saved && saved.index > 0
      ? `ทำต่อจากข้อ ${saved.index + 1}` : 'เริ่มทำแบบทดสอบ';
    showPlPanel('pl-intro');
  }

  async function startPlacement() {
    const btn = document.getElementById('pl-start');
    btn.disabled = true;
    document.getElementById('pl-error').textContent = '';
    try {
      const data = await api('/placement/start', { method: 'POST' });
      plState.attemptId = data.attemptId;
      plState.questions = data.questions;
      plState.answers = new Array(data.questions.length).fill(undefined);
      plState.index = 0;
      const saved = plSaved();
      if (data.resumed && saved && saved.attemptId === data.attemptId) {
        plState.answers = saved.answers.slice(0, data.questions.length);
        plState.index = Math.min(saved.index, data.questions.length - 1);
        toast(`ทำต่อจากข้อ ${plState.index + 1}`, 'success');
      }
      plSave();
      showPlPanel('pl-quiz');
      renderPlQuestion();
    } catch (err) {
      document.getElementById('pl-error').textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  }

  function renderPlQuestion() {
    const q = plState.questions[plState.index];
    const total = plState.questions.length;
    document.getElementById('pl-counter').textContent = `ข้อ ${plState.index + 1} / ${total}`;
    document.getElementById('pl-skill-tag').textContent = q.skill === 'vocab' ? 'คำศัพท์' : 'แกรมม่า';
    document.getElementById('pl-progress-fill').style.width = `${(plState.index / total) * 100}%`;
    document.getElementById('pl-question-label').textContent =
      q.skill === 'vocab' ? 'คำไหนตรงกับความหมายนี้?' : 'เลือกคำตอบที่ถูกต้อง';
    // ใช้ textContent — เนื้อหามาจากพจนานุกรม/ข้อมูลภายนอก
    document.getElementById('pl-question').textContent = q.prompt;

    const wrap = document.getElementById('pl-choices');
    wrap.innerHTML = '';
    q.choices.forEach((choice, i) => {
      const btn = document.createElement('button');
      btn.className = 'quiz-choice';
      if (plState.answers[plState.index] === i) btn.classList.add('chosen');
      btn.textContent = choice;
      btn.addEventListener('click', () => answerPl(i));
      wrap.appendChild(btn);
    });
    document.getElementById('pl-prev').disabled = plState.index === 0;
  }

  function answerPl(choiceIndex) {
    plState.answers[plState.index] = choiceIndex; // null = ข้าม
    if (plState.index < plState.questions.length - 1) {
      plState.index += 1;
      plSave();
      renderPlQuestion();
    } else {
      submitPlacement();
    }
  }

  async function submitPlacement() {
    // ข้อที่ยังไม่ได้ตอบ (undefined) ส่งเป็น null = ไม่รู้
    const answers = plState.answers.map((a) => (Number.isInteger(a) ? a : null));
    document.getElementById('pl-question').textContent = 'กำลังประเมินผล…';
    document.getElementById('pl-choices').innerHTML = '';
    try {
      const data = await api(`/placement/${encodeURIComponent(plState.attemptId)}/submit`, {
        method: 'POST', body: { answers },
      });
      plState.result = data.result;
      plState.review = data.review;
      plClear();
      renderPlResult();
    } catch (err) {
      toast(err.message, 'error');
      showPlPanel('pl-intro');
      document.getElementById('pl-error').textContent = err.message;
    }
  }

  function renderPlResult() {
    const r = plState.result;
    showPlPanel('pl-result');
    // ระดับที่ได้ = ตรา CEFR ขนาดใหญ่ (รูปทรงประจำระดับ + ตัวอักษร) + Mascot ฉลองแบบเล็ก
    document.getElementById('pl-result-overall').innerHTML = G.LEVELS[r.overall]
      ? `${G.emblem(r.overall, { size: 'xl' })}<span class="pl-result-name">${escapeHtml(r.overall)} ${G.LEVELS[r.overall].name}</span>` : escapeHtml(r.overall);
    const plArt = document.getElementById('pl-result-art');
    if (plArt) plArt.innerHTML = G.mascot('celebration', 'mascot-md');
    document.getElementById('pl-result-vocab').textContent = r.vocab;
    document.getElementById('pl-result-grammar').textContent = r.grammar;
    document.getElementById('pl-result-score').textContent = `${r.correct}/${r.total}`;
    const li = (arr, emptyText) => (arr && arr.length ? arr.map((x) => `<li>${escapeHtml(x)}</li>`).join('') : `<li class="pl-empty">${emptyText}</li>`);
    document.getElementById('pl-strengths').innerHTML = li(r.strengths, 'ยังไม่มีส่วนที่ตอบได้ถึง 80% — เริ่มจากพื้นฐานได้เลย');
    document.getElementById('pl-practice').innerHTML = li(r.practice, 'ทำได้ดีทุกส่วนที่ทดสอบ');
    const u = r.recommendedUnit;
    document.getElementById('pl-recommend').innerHTML = `<span class="pl-rec-label">จุดเริ่มต้นที่แนะนำ</span>
      <b>${u ? `${G.emblem(u.level, { size: 'xs' })} ${escapeHtml(u.level)} · ${ic(G.iconName(u.icon), 'icon-sm')} ${escapeHtml(u.title)}` : `คำศัพท์ระดับ ${escapeHtml(r.recommendedStart)}`}</b>
      <span>${escapeHtml(LEVEL_LABEL[r.overall] || r.overall)}</span>`;
    document.getElementById('pl-review').classList.add('hidden');
    document.getElementById('pl-go-learn').textContent = u ? 'เริ่มเรียนจุดที่แนะนำ' : `เริ่มเรียนระดับ ${r.recommendedStart}`;
  }

  function renderPlReview() {
    const el = document.getElementById('pl-review');
    el.innerHTML = (plState.review || []).map((q, i) => {
      const chosen = q.chosen === null || q.chosen === undefined ? 'ข้าม' : q.choices[q.chosen];
      // ใช้ทั้งสัญลักษณ์และข้อความ ไม่บอกถูก/ผิดด้วยสีอย่างเดียว (accessibility)
      return `
        <div class="pl-review-row ${q.correct ? 'ok' : 'bad'}">
          <div class="pl-review-q">${i + 1}. ${escapeHtml(q.prompt)} <span class="admin-tag">${escapeHtml(q.level)}</span></div>
          <div class="pl-review-a">${G.mark(q.correct ? 'ok' : 'bad', q.correct ? 'ถูก' : 'ผิด')} · คุณตอบ: ${escapeHtml(chosen)}${q.correct ? '' : ` · เฉลย: <b>${escapeHtml(q.choices[q.correctIndex])}</b>`}</div>
        </div>`;
    }).join('');
    el.classList.toggle('hidden');
  }

  async function loadDashPlacement() {
    try {
      const { result } = await api('/placement/latest');
      if (!result) return;
      document.getElementById('dash-placement-title').textContent =
        `ระดับของคุณ: ${result.overall} (โดยประมาณ)`;
      document.getElementById('dash-placement-sub').textContent =
        `คำศัพท์ ${result.vocab} · แกรมม่า ${result.grammar} · แตะเพื่อทำแบบทดสอบอีกครั้ง`;
    } catch (_err) { /* ไม่มีผลก็แสดงข้อความเชิญชวนตามเดิม */ }
  }

  document.getElementById('dash-placement').addEventListener('click', openPlacement);
  document.getElementById('btn-placement-back').addEventListener('click', openHome);
  document.getElementById('pl-start').addEventListener('click', startPlacement);
  document.getElementById('pl-skip').addEventListener('click', () => answerPl(null));
  document.getElementById('pl-prev').addEventListener('click', () => {
    if (plState.index > 0) { plState.index -= 1; renderPlQuestion(); }
  });
  document.getElementById('pl-show-review').addEventListener('click', renderPlReview);
  document.getElementById('pl-go-learn').addEventListener('click', () => {
    const r = plState.result;
    if (!r) return;
    if (r.recommendedUnit) {
      // Unit ที่แนะนำอาจยังล็อกตามลำดับ -> เปิดในโหมดสำรวจ (ผู้เรียนพิสูจน์ระดับแล้ว)
      startUnit(r.recommendedUnit.id, { explore: r.recommendedUnit.locked });
    } else {
      startSession(r.recommendedStart);
    }
  });

  // ---------------------------------------------------------------
  // LEARNING PATH — เส้นทางการเรียน A1–C1 แบ่งเป็น Units ตามหัวข้อ
  // ---------------------------------------------------------------
  const pathState = { data: null, openLevel: null, mode: 'read', moreOpen: new Set() };
  try { if (localStorage.getItem('eq_path_mode') === 'listening') pathState.mode = 'listening'; } catch (_) { /* ignore */ }
  // ซิงก์ปุ่มอ่าน/ฟังกับโหมดที่จำไว้ (เรียกตอนเปิดหน้าเส้นทาง — tts พร้อมแล้ว)
  function syncPathModeUi() {
    if (pathState.mode === 'listening' && !tts.supported) pathState.mode = 'read';
    document.querySelectorAll('.path-mode-btn').forEach((b) => {
      const on = b.dataset.mode === pathState.mode;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', String(on));
    });
    const note = document.getElementById('path-mode-note');
    note.innerHTML = pathState.mode === 'listening'
      ? `${ic('headphones', 'icon-sm')} โหมดฟัง: ได้ยินเสียงแล้วเลือกคำที่ได้ยิน — ความคืบหน้านับแยกจากโหมดอ่าน · เปิดเสียงด้วยนะ` : '';
    note.classList.toggle('hidden', pathState.mode !== 'listening');
  }

  // สลับโหมดฝึก อ่าน/ฟัง
  document.querySelector('.path-mode').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mode]');
    if (!btn) return;
    const note = document.getElementById('path-mode-note');
    if (btn.dataset.mode === 'listening' && !tts.supported) {
      note.textContent = 'เบราว์เซอร์นี้ไม่รองรับเสียงอ่าน — ลองใช้ Chrome หรือ Safari';
      note.classList.remove('hidden');
      return;
    }
    if (btn.dataset.mode === pathState.mode) return;
    pathState.mode = btn.dataset.mode;
    // ความคืบหน้าแยกตามโหมด -> โหลดเส้นทางของโหมดที่เลือกใหม่
    try { localStorage.setItem('eq_path_mode', pathState.mode); } catch (_) { /* ignore */ }
    openPath();
  });

  // ---------- เส้นทางแนะนำ / สำรวจอิสระ ----------
  const PATH_VIEW_KEY = 'eq_path_view';
  try { pathState.view = localStorage.getItem(PATH_VIEW_KEY) === 'explore' ? 'explore' : 'recommended'; } catch (_) { pathState.view = 'recommended'; }
  const LEVEL_IDX = { A1: 0, A2: 1, B1: 2, B2: 3, C1: 4, C2: 5 };
  function syncPathViewUi() {
    document.querySelectorAll('.path-view-btn').forEach((b) => {
      const on = b.dataset.view === pathState.view;
      b.classList.toggle('active', on); b.setAttribute('aria-checked', String(on));
    });
    document.getElementById('path-view-sub').textContent = pathState.view === 'explore'
      ? 'เปิดเรียนได้ทุก Unit ทุกระดับ · Unit ที่สูงกว่าระดับแนะนำมีป้ายบอก · สอบ Unit และ Boss ยังต้องผ่านตามลำดับ'
      : 'เรียนตามลำดับ · รู้ 80% ของคำใน Unit = ผ่าน · ผ่าน 60% ของระดับ = ปลดล็อกระดับถัดไป';
  }
  document.querySelector('.path-view').addEventListener('click', (e) => {
    const b = e.target.closest('[data-view]');
    if (!b) return;
    pathState.view = b.dataset.view;
    try { localStorage.setItem(PATH_VIEW_KEY, pathState.view); } catch (_) { /* โหมดส่วนตัว */ }
    syncPathViewUi();
    if (pathState.data) renderPath();
  });

  async function openPath() {
    syncPathViewUi();
    syncPathModeUi();
    showScreen('screen-path');
    const wrap = document.getElementById('path-levels');
    wrap.innerHTML = G.skeleton('list', 5);
    try {
      pathState.data = await api(`/path?mode=${pathState.mode}`);
      // เปิดระดับที่มี Unit ถัดไปไว้ก่อน ที่เหลือพับไว้ (ลดความรก 267 Units)
      if (!pathState.openLevel) {
        pathState.openLevel = (pathState.data.next && pathState.data.next.level) || 'A1';
      }
      renderPath();
    } catch (err) {
      wrap.innerHTML = `<div class="state-error-card"><p>โหลดเส้นทางการเรียนไม่สำเร็จ</p><button class="btn btn-secondary" type="button" id="path-retry">ลองอีกครั้ง</button></div>`;
      document.getElementById('path-retry').addEventListener('click', openPath);
    }
  }

  /** v1.26.1 แถบ "ตำแหน่งปัจจุบัน" บนหัวหน้าเส้นทาง (ข้อมูลจริงจาก /path: Unit ที่แนะนำ + ความคืบหน้าระดับ) */
  function renderPathNow(current, levels) {
    const box = document.getElementById('path-now'); if (!box) return;
    if (!current) { box.hidden = true; return; }
    const lv = levels.find((x) => x.level === current.level);
    const u = lv && lv.units.find((x) => x.id === current.id);
    const pct = lv && lv.totalUnits ? Math.round((lv.completedUnits / lv.totalUnits) * 100) : 0;
    box.hidden = false;
    box.innerHTML = `<span class="path-now-emblem">${G.emblem(current.level, { size: 'md' })}</span>
      <span class="path-now-text"><small>คุณอยู่ที่ ${escapeHtml(current.level)} · ${escapeHtml(lv ? lv.world.name : '')}</small>
        <b>${escapeHtml(u ? u.title : current.title || '')}</b>
        <span class="path-now-bar" role="progressbar" aria-label="ความคืบหน้าระดับ ${escapeHtml(current.level)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></span>
        <small>${lv ? `${lv.completedUnits}/${lv.totalUnits} Units · ${pct}%` : ''}${u ? ` · รู้แล้ว ${u.known}/${u.total} คำ` : ''}</small></span>
      <button class="path-now-go" type="button" data-unit="${escapeHtml(current.id)}">${ic('play', 'icon-sm')} เรียนต่อ</button>`;
  }
  function renderPath() {
    const { levels } = pathState.data;
    const explore = pathState.view === 'explore';
    const current = pathState.data.next || null;           // Unit ที่แนะนำให้เรียนต่อ = ตำแหน่งปัจจุบัน
    const recIdx = current ? LEVEL_IDX[current.level] : 0;
    const wrap = document.getElementById('path-levels');
    renderPathNow(current, levels);
    wrap.innerHTML = levels.map((lv) => {
      const pct = lv.totalUnits ? Math.round((lv.completedUnits / lv.totalUnits) * 100) : 0;
      const open = pathState.openLevel === lv.level;
      const unitHtml = (u) => {
        const upct = u.total ? Math.round((u.known / u.total) * 100) : 0;
        // บอกสถานะด้วยไอคอน+ข้อความ ไม่ใช้สีอย่างเดียว (accessibility)
        const isCurrent = current && current.id === u.id;
        const above = LEVEL_IDX[lv.level] > recIdx;
        const canOpen = u.status !== 'locked' || explore;
        const badgeText = u.status === 'completed' ? (u.masteredUnit ? 'ชำนาญ' : 'ผ่าน')
          : u.status === 'locked' ? (explore ? (above ? 'สูงกว่าที่แนะนำ' : 'สำรวจ') : 'ล็อก') : `${upct}%`;
        const badge = u.status === 'completed' ? G.mark('ok', badgeText)
          : u.status === 'locked' ? G.mark(explore ? (above ? 'up' : 'open') : 'lock', badgeText) : `<span class="path-pct">${badgeText}</span>`;
        // Node บนเส้นทาง: ผ่าน = Check · ปัจจุบัน = วงแหวนเน้น · ล็อก = Lock · กำลังเรียน = วงความคืบหน้า + ไอคอนหมวด
        const nodeState = u.status === 'completed' ? 'done' : isCurrent ? 'current' : u.status === 'locked' ? 'locked' : 'active';
        const nodeIcon = nodeState === 'done' ? 'check' : nodeState === 'locked' ? 'lock' : G.iconName(u.icon);
        // ปุ่มฝึกกับปุ่มสอบแยกกัน (ห้ามซ้อนปุ่มในปุ่ม — HTML ผิดมาตรฐาน ใช้คีย์บอร์ด/screen reader ไม่ได้)
        return `
          <div class="path-unit-row node-${nodeState}${isCurrent ? ' is-current' : ''}">
            <span class="path-node" style="--p:${upct}" aria-hidden="true">${ic(nodeIcon)}</span>
            <div class="path-unit-body">
              ${isCurrent ? '<span class="path-here">คุณอยู่ตรงนี้</span>' : ''}
              <div class="path-unit-line">
                <button class="path-unit ${u.status}${explore && u.status === 'locked' ? ' explorable' : ''}" data-unit="${escapeHtml(u.id)}"
                        data-locked="${u.status === 'locked'}"
                        ${canOpen ? '' : 'disabled aria-disabled="true"'} ${isCurrent ? 'aria-current="step"' : ''}
                        aria-label="ฝึก ${escapeHtml(u.title)} ${badgeText}${isCurrent ? ' (ตำแหน่งปัจจุบัน)' : ''}">
                  <span class="path-unit-text">
                    <span class="path-unit-title">${escapeHtml(u.title)}${u.testPassed ? G.tierBadge('bronze', '', 'tier-inline', 'สอบผ่านแล้ว') : ''}</span>
                    <span class="path-unit-meta">${u.known}/${u.total} คำ${u.mastered ? ` · ชำนาญ ${u.mastered}` : ''}</span>
                    <span class="path-unit-bar"><span style="width:${upct}%"></span></span>
                  </span>
                  <span class="path-unit-badge">${badge}</span>
                </button>
                ${u.status !== 'locked' ? `<button class="path-test-btn" data-test-unit="${escapeHtml(u.id)}"
                    aria-label="สอบ Unit ${escapeHtml(u.title)}">${ic('file-pen-line')}<span>สอบ</span></button>` : ''}
              </div>
            </div>
          </div>`;
      };
      // v1.10.0 Phase 5: เส้นทางแนะนำ — Unit ที่ล็อกติดกัน ≥ 3 ตัว แสดงตัวแรก + ปุ่ม "อีก N Unit" (เดิมแสดงครบ 47 Unit ยาว ~4,500px)
      let units = '';
      if (open) {
        const list = lv.units;
        for (let k = 0; k < list.length;) {
          if (explore || list[k].status !== 'locked') { units += unitHtml(list[k]); k += 1; continue; }
          let e2 = k; while (e2 < list.length && list[e2].status === 'locked') e2 += 1;
          const run = list.slice(k, e2);
          if (run.length < 3) { units += run.map(unitHtml).join(''); k = e2; continue; }
          const key = `${lv.level}:${list[k].id}`;
          const more = pathState.moreOpen.has(key);
          units += unitHtml(run[0]) + (more ? run.slice(1).map(unitHtml).join('') : '')
            + `<div class="path-unit-row path-more-row"><span class="path-node" aria-hidden="true">${ic('ellipsis')}</span>
                 <button class="path-more" type="button" data-path-more="${escapeHtml(key)}" aria-expanded="${more}">
                   ${more ? `${ic('chevron-up', 'icon-sm')} ย่อ Unit ที่ยังล็อก` : `${ic('lock', 'icon-sm')} อีก ${run.length - 1} Unit ที่ยังล็อก — ${escapeHtml(run[1].title)} ถึง ${escapeHtml(run[run.length - 1].title)}`}
                 </button></div>`;
          k = e2;
        }
      }

      // การ์ด Boss ท้ายระดับ
      const bossHtml = !open ? '' : lv.boss === 'cleared'
        ? `<div class="path-boss cleared">${G.tierBadge('gold', '', 'tier-md', 'เคลียร์ Boss แล้ว')}<span>เคลียร์ Boss ${lv.level} แล้ว</span> <button class="link-btn" data-boss="${lv.level}">ท้าทายอีกครั้ง</button></div>`
        : lv.boss === 'available'
          ? `<button class="path-boss available" data-boss="${lv.level}"><span class="path-boss-icon">${ic('crown', 'icon-lg')}</span><b>Boss Challenge ${lv.level}</b><small>20 ข้อ · ผ่าน 70% เพื่อเคลียร์ระดับ</small></button>`
          : (lv.unlocked ? `<div class="path-boss locked">${ic('lock')} Boss ${lv.level} — ผ่าน 60% ของ Unit เพื่อเรียก Boss</div>` : '');

      return `
        <div class="path-level ${lv.unlocked ? '' : 'locked'}${open ? ' is-open' : ''}" style="--lv:${LEVEL_COLORS[lv.level]}">
          <button class="path-level-head" data-level="${lv.level}" aria-expanded="${open}">
            ${G.emblem(lv.level, { size: 'md' })}
            <span class="path-level-name">
              <b>${lv.level} ${G.LEVELS[lv.level].name} <span class="path-level-world">· ${escapeHtml(lv.world.name)}</span></b>
              <small>${lv.unlocked ? `${lv.completedUnits}/${lv.totalUnits} Units · ${pct}%`
                : (explore ? `${ic('arrow-up-right', 'icon-sm')} สูงกว่าระดับแนะนำ — เปิดเรียนได้` : `${ic('lock', 'icon-sm')} ผ่าน 60% ของระดับก่อนเพื่อปลดล็อก`)}</small>
            </span>
            <span class="path-level-chev${open ? ' open' : ''}" aria-hidden="true">${ic('chevron-right')}</span>
            ${lv.unlocked ? `<span class="path-level-prog" aria-hidden="true"><i style="width:${pct}%"></i></span>` : ''}
          </button>
          ${open ? `
            <div class="path-units path-journey" style="--lv:${LEVEL_COLORS[lv.level]}">${units}</div>
            ${bossHtml}
            ${lv.level === 'C2' ? `<button class="btn btn-secondary c2-hub-btn" type="button" data-c2-hub>${ic('award', 'icon-sm')} ศูนย์ C2 · Challenge · Guess from Context</button>` : ''}
            ${(lv.unlocked || explore) && lv.level !== 'C2' ? `<button class="link-btn" data-whole-level="${lv.level}">ฝึกคำทั้งระดับ ${lv.level}</button>` : ''}
          ` : ''}
        </div>`;
    }).join('');
  }

  async function startUnit(unitId, opts = {}) {
    // C2: บทเรียน 12 ขั้นเฉพาะ (ความหมายในบริบท · collocation · ความแม่นยำ · register) — ความคืบหน้าเก็บที่ word_progress เดียวกัน
    if (/^C2-/.test(unitId) && window.EQC2 && pathState.mode !== 'listening') {
      window.EQC2.openLesson(unitId, { explore: Boolean(opts.explore || pathState.view === 'explore') });
      return;
    }
    try {
      const qs = (opts.explore || pathState.view === 'explore') ? '?explore=1' : '';
      const unit = await api(`/path/units/${encodeURIComponent(unitId)}${qs}${qs ? '&' : '?'}mode=${pathState.mode}`);
      if (unit.explored) toast('โหมดสำรวจ: Unit นี้สูงกว่าเส้นทางแนะนำ — เรียนได้ตามสบาย', 'info');
      startSession(unit.level, { id: unit.id, title: unit.title, explore: Boolean(qs) },
        { listening: pathState.mode === 'listening' });
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  document.getElementById('path-now').addEventListener('click', (e) => { const b = e.target.closest('.path-now-go'); if (b) startUnit(b.dataset.unit); });
  document.getElementById('path-levels').addEventListener('click', (e) => {
    const moreBtn = e.target.closest('[data-path-more]');
    if (moreBtn) {
      const k = moreBtn.dataset.pathMore;
      if (pathState.moreOpen.has(k)) pathState.moreOpen.delete(k); else pathState.moreOpen.add(k);
      renderPath();
      const again = document.querySelector(`[data-path-more="${CSS.escape(k)}"]`); if (again) again.focus();
      return;
    }
    const head = e.target.closest('[data-level]');
    if (head) {
      pathState.openLevel = pathState.openLevel === head.dataset.level ? null : head.dataset.level;
      renderPath();
      return;
    }
    if (e.target.closest('[data-c2-hub]')) { if (window.EQC2) window.EQC2.openHub(); return; }
    const testBtn = e.target.closest('[data-test-unit]');
    if (testBtn) { startAssessment('unit', testBtn.dataset.testUnit); return; }
    const bossBtn = e.target.closest('[data-boss]');
    if (bossBtn) { startAssessment('boss', bossBtn.dataset.boss); return; }
    const unitBtn = e.target.closest('[data-unit]');
    if (unitBtn && !unitBtn.disabled) { startUnit(unitBtn.dataset.unit); return; }
    const whole = e.target.closest('[data-whole-level]');
    if (whole) startSession(whole.dataset.wholeLevel, null, { listening: pathState.mode === 'listening' });
  });

  // ---------------------------------------------------------------
  // ASSESSMENT — Unit Test และ Boss Challenge (เซิร์ฟเวอร์เก็บเฉลยและให้คะแนน)
  // ---------------------------------------------------------------
  const asState = { attemptId: null, kind: null, title: '', questions: [], answers: [], index: 0, review: null };

  async function startAssessment(kind, ref) {
    const url = kind === 'boss'
      ? `/assessments/boss/${encodeURIComponent(ref)}/start`
      : `/assessments/unit/${encodeURIComponent(ref)}/start`;
    try {
      const data = await api(url, { method: 'POST' });
      Object.assign(asState, {
        attemptId: data.attemptId, kind, title: data.title || '',
        questions: data.questions, answers: new Array(data.questions.length).fill(undefined), index: 0, review: null,
      });
      showScreen('screen-assessment');
      document.getElementById('as-badge').innerHTML = kind === 'boss' ? `${ic('crown', 'icon-sm')} Boss Challenge` : `${ic('file-pen-line', 'icon-sm')} Unit Test`;
      document.getElementById('as-quiz').classList.remove('hidden');
      document.getElementById('as-result').classList.add('hidden');
      if (data.resumed) toast('ทำข้อสอบชุดเดิมต่อ', 'success');
      renderAsQuestion();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function renderAsQuestion() {
    const q = asState.questions[asState.index];
    const total = asState.questions.length;
    document.getElementById('as-counter').textContent = `ข้อ ${asState.index + 1} / ${total}`;
    document.getElementById('as-title').textContent = asState.title;
    document.getElementById('as-progress-fill').style.width = `${(asState.index / total) * 100}%`;
    const label = q.skill === 'grammar' ? 'เลือกคำตอบที่ถูกต้อง'
      : q.kind === 'thai' ? 'คำนี้แปลว่าอะไร?' : 'คำไหนตรงกับความหมายนี้?';
    document.getElementById('as-question-label').textContent = label;
    document.getElementById('as-question').textContent = q.prompt; // textContent: เนื้อหาจากภายนอก

    const wrap = document.getElementById('as-choices');
    wrap.innerHTML = '';
    q.choices.forEach((choice, i) => {
      const btn = document.createElement('button');
      btn.className = 'quiz-choice';
      if (asState.answers[asState.index] === i) btn.classList.add('chosen');
      btn.textContent = choice;
      btn.addEventListener('click', () => answerAs(i));
      wrap.appendChild(btn);
    });
    document.getElementById('as-prev').disabled = asState.index === 0;
  }

  function answerAs(i) {
    asState.answers[asState.index] = i;
    if (asState.index < asState.questions.length - 1) {
      asState.index += 1;
      renderAsQuestion();
    } else {
      submitAssessment();
    }
  }

  async function submitAssessment() {
    const answers = asState.answers.map((a) => (Number.isInteger(a) ? a : null));
    document.getElementById('as-question').textContent = 'กำลังตรวจคำตอบ…';
    document.getElementById('as-choices').innerHTML = '';
    try {
      const data = await api(`/assessments/${encodeURIComponent(asState.attemptId)}/submit`, {
        method: 'POST', body: { answers },
      });
      asState.review = data.review;
      renderAsResult(data);
    } catch (err) {
      toast(err.message, 'error');
      openPath();
    }
  }

  function renderAsResult(data) {
    const r = data.result;
    document.getElementById('as-quiz').classList.add('hidden');
    document.getElementById('as-result').classList.remove('hidden');
    const isBoss = data.kind === 'boss';
    const need = isBoss ? 70 : 80;
    document.getElementById('as-result-label').textContent = r.passed ? (isBoss ? 'เคลียร์ Boss แล้ว!' : 'ผ่าน Unit แล้ว!') : 'ยังไม่ผ่าน';
    // Achievement: Unit = Bronze · Boss = Gold (รูปทรงต่างกัน) · ไม่ผ่าน = Mascot ให้กำลังใจ
    document.getElementById('as-result-art').innerHTML = r.passed
      ? G.tierBadge(isBoss ? 'gold' : 'bronze', '', 'tier-xl tier-unlock', isBoss ? 'เหรียญทอง เคลียร์ Boss' : 'เหรียญทองแดง ผ่าน Unit')
      : G.mascot('encouragement', 'mascot-md');
    document.getElementById('as-result-big').textContent = `${r.percent}%`;
    document.getElementById('as-result-msg').textContent = r.passed
      ? `ตอบถูก ${r.correct}/${r.total} ข้อ${isBoss ? ` — ปลดล็อกระดับถัดไปแล้ว` : ''}`
      : `ตอบถูก ${r.correct}/${r.total} ข้อ — ต้องได้อย่างน้อย ${need}% ลองฝึกคำที่ผิดแล้วสอบใหม่ได้เลย`;
    document.getElementById('as-result-exp').textContent = r.gainedExp > 0
      ? `ได้รับ ${r.gainedExp} EXP` : (r.passed ? 'เคยผ่านแล้ว (EXP ให้เฉพาะครั้งแรก)' : '');
    document.getElementById('as-review').classList.add('hidden');

    if (data.levelInfo && state.user) {
      const before = state.user.level;
      Object.assign(state.user, {
        exp: data.levelInfo.exp, level: data.levelInfo.level,
        expIntoLevel: data.levelInfo.expIntoLevel, expForNextLevel: data.levelInfo.expForNextLevel,
        progressPercent: data.levelInfo.progressPercent,
      });
      renderHud();
      if (data.levelInfo.level > before) showLevelUp(data.levelInfo);
    }
  }

  function renderAsReview() {
    const el = document.getElementById('as-review');
    el.innerHTML = (asState.review || []).map((q, i) => {
      const chosen = q.chosen === null || q.chosen === undefined ? 'ข้าม' : q.choices[q.chosen];
      return `
        <div class="pl-review-row ${q.correct ? 'ok' : 'bad'}">
          <div class="pl-review-q">${i + 1}. ${escapeHtml(q.prompt)}</div>
          <div class="pl-review-a">${G.mark(q.correct ? 'ok' : 'bad', q.correct ? 'ถูก' : 'ผิด')} · คุณตอบ: ${escapeHtml(chosen)}${q.correct ? '' : ` · เฉลย: <b>${escapeHtml(q.choices[q.correctIndex])}</b>`}</div>
        </div>`;
    }).join('');
    el.classList.toggle('hidden');
  }

  document.getElementById('btn-as-back').addEventListener('click', openPath);
  document.getElementById('as-continue').addEventListener('click', openPath);
  document.getElementById('as-show-review').addEventListener('click', renderAsReview);
  document.getElementById('as-skip').addEventListener('click', () => answerAs(null));
  document.getElementById('as-prev').addEventListener('click', () => {
    if (asState.index > 0) { asState.index -= 1; renderAsQuestion(); }
  });

  // ---------------------------------------------------------------
  // VOCABULARY BROWSER + CARD — ค้นหา/ดูคำศัพท์ Oxford
  // ---------------------------------------------------------------
  const vbState = { level: '', page: 1, total: 0, pageSize: 30, words: [], timer: null };
  const VB_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  const POS_TH = {
    noun: 'คำนาม', verb: 'คำกริยา', adjective: 'คำคุณศัพท์', adverb: 'คำกริยาวิเศษณ์', pronoun: 'คำสรรพนาม',
    preposition: 'คำบุพบท', conjunction: 'คำเชื่อม', determiner: 'คำนำหน้านาม', exclamation: 'คำอุทาน',
    number: 'ตัวเลข', 'modal verb': 'กริยาช่วย', 'auxiliary verb': 'กริยาช่วย',
    'phrasal verb': 'Phrasal verb', idiom: 'สำนวน', collocation: 'Collocation', 'fixed expression': 'วลีตายตัว', 'discourse marker': 'คำเชื่อมความ',
    'indefinite article': 'คำนำหน้านาม', 'definite article': 'คำนำหน้านาม', 'infinitive marker': 'คำนำหน้ากริยา',
  };
  const STATUS_TH = { new: 'ยังไม่เคยเรียน', learning: 'กำลังเรียน', reviewing: 'กำลังทบทวน', mastered: 'จำได้แม่นแล้ว' };
  // สถานะการจำ = วงความคืบหน้า (CSS) 0% / 40% / 75% / 100% + ข้อความ (ไม่พึ่งสัญลักษณ์ตัวอักษร)
  const STATUS_ICON = Object.fromEntries(['new', 'learning', 'reviewing', 'mastered'].map((k) => [k, `<span class="mem-ring mem-${k}" aria-hidden="true"></span>`]));

  function vbWord(w) {
    if (w.displayForm && w.displayForm !== w.headword) return escapeHtml(w.displayForm);   // C2: วลี/สำนวนเต็ม
    return `${w.headword}${w.homograph ? `<sup>${w.homograph}</sup>` : ''}`;
  }

  function openVocab() {
    showScreen('screen-vocab');
    vbState.page = 1;
    loadVocab();
  }

  async function loadVocab() {
    const list = document.getElementById('vb-list');
    list.innerHTML = G.skeleton('list', 6);
    const params = new URLSearchParams({
      q: document.getElementById('vb-q').value.trim(),
      level: vbState.level,
      pos: document.getElementById('vb-pos').value,
      status: document.getElementById('vb-status').value,
      source: document.getElementById('vb-source').value,
      page: String(vbState.page),
    });
    try {
      const d = await api(`/vocab/search?${params.toString()}`);
      Object.assign(vbState, { total: d.total, pageSize: d.pageSize, words: d.words });
      // ชิประดับ: แสดงจำนวนคำตามตัวกรองอื่น
      document.getElementById('vb-levels').innerHTML = [['', 'ทุกระดับ', Object.values(d.countsByLevel).reduce((a, b) => a + b, 0)],
        ...VB_LEVELS.map((l) => [l, l, d.countsByLevel[l]])].map(([v, label, n]) => `
        <button class="vb-chip ${vbState.level === v ? 'active' : ''}" data-vb-level="${v}" aria-pressed="${vbState.level === v}"
                style="${v ? `--chip:${LEVEL_COLORS[v]}` : ''}">${label} <span>${n}</span></button>`).join('');
      document.getElementById('vb-count').textContent = `พบ ${d.total.toLocaleString()} ความหมาย`;
      vbUpdateFilterBtn();
      list.innerHTML = d.words.length ? d.words.map((w) => `
        <button class="vb-row" data-vb-id="${escapeHtml(w.id)}">
          <span class="vb-row-main">
            <span class="vb-row-word">${vbWord(w)}${w.senseLabel ? ` <i>(${escapeHtml(w.senseLabel)})</i>` : ''}</span>
            <span class="vb-row-thai">${escapeHtml(w.thai || '—')}${w.thaiPending ? ' <span class="vb-pending">รอตรวจ</span>' : ''}</span>
          </span>
          <span class="vb-row-meta">
            <span class="vb-badge" style="--chip:${LEVEL_COLORS[w.cefr]}">${w.cefr}</span>
            <span class="vb-pos">${escapeHtml(POS_TH[w.pos] || w.pos || '')}</span>
            <span class="vb-status" title="${STATUS_TH[w.status]}">${STATUS_ICON[w.status]} ${STATUS_TH[w.status]}</span>
          </span>
        </button>`).join('') : G.emptyState({ art: 'empty-search', title: 'ไม่พบคำที่ตรงกับเงื่อนไข', text: 'ลองพิมพ์คำอื่น หรือค้นเป็นภาษาไทย เช่น “ธนาคาร” แล้วล้างตัวกรองระดับ', compact: true });
      const pages = Math.max(1, Math.ceil(d.total / d.pageSize));
      document.getElementById('vb-page').textContent = `หน้า ${d.page} / ${pages}`;
      document.getElementById('vb-prev').disabled = d.page <= 1;
      document.getElementById('vb-next').disabled = d.page >= pages;
    } catch (err) {
      list.innerHTML = `<div class="form-error">${escapeHtml(err.message)}</div>`;
    }
  }

  // ---------- หน้ารายละเอียดคำศัพท์: รวมทุกความหมายของคำในหน้าเดียว ----------
  // เรียงตามลำดับในต้นฉบับ Oxford · ความหมายที่เปิดมาถูกเน้นและขยายไว้ · ประเมินความจำได้ทีละความหมาย
  const CEFR_ORDER = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 };
  let vdState = { senses: [], selectedId: null };

  function senseLine(o) {
    return `${escapeHtml(POS_TH[o.pos] || o.pos || 'ไม่ระบุชนิดคำ')}${o.senseLabel ? ` · ${escapeHtml(o.senseLabel)}` : ''}`;
  }

  function renderPronunciation(word) {
    if (!tts.supported) return '<p class="vd-note">อุปกรณ์นี้ไม่รองรับเสียงอ่าน</p>';
    const both = tts.voices.US && tts.voices.GB;
    const seg = (name, items, current) => `<div class="vd-seg" role="group" aria-label="${name}">${items.map(([v, label]) =>
      `<button type="button" class="vd-seg-btn${String(current) === String(v) ? ' active' : ''}" aria-pressed="${String(current) === String(v)}" data-${name === 'สำเนียง' ? 'accent' : 'speed'}="${v}">${label}</button>`).join('')}</div>`;
    return `<div class="vd-sound">
        <button class="btn btn-primary vd-speak" id="vd-speak" type="button" aria-label="ฟังเสียง ${escapeHtml(word)}">
          <svg class="icon" aria-hidden="true"><use href="/assets/icons/icons.svg#headphones"></use></svg> ฟังเสียง</button>
        ${both ? seg('สำเนียง', [['GB', 'UK'], ['US', 'US']], tts.accent) : ''}
        ${seg('ความเร็ว', [['1', '1x'], ['0.75', '0.75x']], tts.speed)}
      </div>
      ${both ? '' : `<p class="vd-note">${tts.voices.GB || tts.voices.US
        ? `อุปกรณ์นี้มีเสียงสำเนียง ${tts.voices.GB ? 'UK' : 'US'} เท่านั้น`
        : 'ใช้เสียงภาษาอังกฤษเริ่มต้นของอุปกรณ์'}</p>`}`;
  }

  function renderVocabDetail() {
    const el = document.getElementById('vc-card');
    const list = vdState.senses;
    const sel = list.find((x) => x.id === vdState.selectedId) || list[0];
    const head = list[0];
    const ipa = (list.find((x) => x.ipa && !x.homograph) || {}).ipa;
    const homographs = new Set(list.map((x) => x.homograph || 0)).size > 1;
    let lastHomo = null;
    const items = list.map((o, i) => {
      const homoHead = homographs && o.homograph !== lastHomo
        ? `<li class="vd-homo" aria-hidden="true">${escapeHtml(o.headword)}<sup>${o.homograph || ''}</sup>${o.ipa ? ` /${escapeHtml(o.ipa)}/` : ''}</li>` : '';
      lastHomo = o.homograph;
      const isSel = o.id === sel.id;
      return `${homoHead}<li class="vd-sense${isSel ? ' is-selected' : ''}" ${isSel ? 'aria-current="true"' : ''}>
        <details ${isSel ? 'open' : ''}>
          <summary data-vd-select="${escapeHtml(o.id)}">
            <span class="vd-num">${i + 1}</span>
            <span class="vd-sense-main">
              <span class="vd-thai">${escapeHtml(o.thai || 'ยังไม่มีคำแปล')}${o.thaiPending ? ' <span class="vb-pending">รอตรวจ</span>' : ''}</span>
              <span class="vd-meta"><span class="vb-badge" style="--chip:${LEVEL_COLORS[o.cefr]}">${o.cefr}</span> ${senseLine(o)}</span>
              <span class="vd-status">${STATUS_ICON[o.status]} ${STATUS_TH[o.status]}</span>
            </span>
          </summary>
          <div class="vd-sense-body">
            ${o.definition ? `<p class="vd-def"><span class="vd-label">Definition</span>${escapeHtml(o.definition)}</p>` : ''}
            ${o.example ? `<p class="vd-ex"><span class="vd-label">Example</span>“${escapeHtml(o.example)}”
              <button class="mini-btn ghost" type="button" data-vd-say="${escapeHtml(o.example)}" aria-label="ฟังประโยคตัวอย่าง">${ic('volume-2', 'icon-sm')}</button></p>` : ''}
            ${!o.definition && !o.example ? '<p class="vd-note">ยังไม่มีความหมายภาษาอังกฤษและตัวอย่างสำหรับความหมายนี้</p>' : ''}
            ${o.cefr === 'C2' && vdState.raw && vdState.raw.id === o.id && vdState.raw.c2 ? c2DetailHtml(vdState.raw.c2, o) : ''}
            ${o.cefr === 'C2' && !(vdState.raw && vdState.raw.id === o.id) ? `<button class="link-btn" type="button" data-vd-open="${escapeHtml(o.id)}">ดูรายละเอียด C2 (collocation · คำใกล้เคียง · ระดับภาษา)</button>` : ''}
          </div>
        </details>
      </li>`;
    }).join('');
    const listName = sel.sourceList === 'OXFORD_3000' ? 'Oxford 3000' : sel.sourceList === 'C2_BANK' ? 'คลัง C2 ของ EnglishQuest (เนื้อหาเขียนเอง ไม่ได้คัดลอกพจนานุกรม)' : 'Oxford 5000 (เพิ่มเติม)';
    el.innerHTML = `
      <header class="vd-head">
        <h1 class="vc-word">${escapeHtml(head.headword)}</h1>
        ${ipa ? `<div class="vc-ipa">/${escapeHtml(ipa)}/</div>` : ''}
        ${/^[a-z' -]{1,48}$/i.test(head.headword) ? `<button type="button" class="ipaq-word-btn" data-ipaq-word="${escapeHtml(head.headword.toLowerCase())}">${ic('audio-lines', 'icon-sm')} แตะเสียงในคำนี้ (IPA Quest)</button>` : ''}
        ${renderPronunciation(head.headword)}
      </header>
      <section aria-labelledby="vd-senses-title">
        <h2 class="vd-section-title" id="vd-senses-title">ความหมาย (${list.length})</h2>
        <ol class="vd-senses">${items}</ol>
      </section>
      <section class="vc-rate">
        <div class="vc-section-label">คุณรู้จักความหมาย “${escapeHtml(sel.thai || sel.headword)}” แค่ไหน?</div>
        <div class="vc-rate-btns">
          <button class="vc-rate-btn" data-rate="dont_know" type="button">${ic('circle-x', 'icon-sm')} ไม่รู้</button>
          <button class="vc-rate-btn" data-rate="unsure" type="button">${ic('circle-help', 'icon-sm')} ไม่แน่ใจ</button>
          <button class="vc-rate-btn" data-rate="know" type="button">${ic('circle-check', 'icon-sm')} รู้</button>
        </div>
        <div class="vc-note">บันทึกว่าคุณรู้จักคำนี้แค่ไหน (ไม่ได้ EXP — EXP มาจากแบบฝึกที่ตรวจคำตอบ)</div>
        <div class="vc-rate-result" id="vc-rate-result" aria-live="polite"></div>
      </section>
      <footer class="vc-source">แหล่งข้อมูล: ${listName} · CEFR ${sel.cefr}<br>
        <span>${sel.sourceList === 'C2_BANK' ? 'coverage-driven C2 vocabulary bank — ขยายเพิ่มได้ · ตรวจอัตโนมัติแล้ว รอคนตรวจทาน' : `ต้นฉบับ: <code>${escapeHtml(sel.sourceRawEntry || '')}</code> · คำแปลไทยไม่ได้มาจาก Oxford`}</span></footer>`;
  }

  // รายละเอียดเฉพาะ C2: ความหมายไทยเต็ม · การใช้ · ระดับภาษา/น้ำเสียง · collocation · คำใกล้เคียง · จุดที่มักผิด
  function c2DetailHtml(c, o) {
    const REG = { formal: 'ทางการ', neutral: 'ทั่วไป', informal: 'ไม่เป็นทางการ', academic: 'วิชาการ', professional: 'งาน/อาชีพ', literary: 'วรรณกรรม' };
    const row = (label, html) => (html ? `<p class="vd-c2-row"><span class="vd-label">${label}</span>${html}</p>` : '');
    return `<div class="vd-c2">
      ${row('ความหมาย', escapeHtml(c.meaningTH))}
      ${c.baseMeaningTH ? row('ความหมายพื้นฐาน', `${escapeHtml(c.baseLemma || '')}: ${escapeHtml(c.baseMeaningTH)} (ระดับต่ำกว่า)`) : ''}
      ${row('การใช้', escapeHtml(c.usageNoteTH))}
      ${row('ระดับภาษา', `${escapeHtml(REG[c.register] || c.register || '')}${c.connotation && c.connotation !== 'neutral' ? ` · น้ำเสียง ${escapeHtml(c.connotation)}` : ''}${c.variant && c.variant !== 'both' ? ` · ${escapeHtml(c.variant)}` : ''}${c.tier === 'extended' ? ' · Extended' : ''}`)}
      ${row('Collocations', c.collocations.length ? `<span lang="en">${c.collocations.map(escapeHtml).join(' · ')}</span>` : '')}
      ${c.nearSynonyms.length ? `<ul class="vd-c2-near">${c.nearSynonyms.map((n) => `<li><b lang="en">${escapeHtml(n.word)}</b> — ${escapeHtml(n.differenceTH)}</li>`).join('')}</ul>` : ''}
      ${c.literalTH ? row('ตามตัวอักษร', escapeHtml(c.literalTH)) : ''}
      ${c.separable !== null && c.separable !== undefined ? row('แยกกรรม', c.separable ? 'ได้ (separable)' : 'ไม่ได้') : ''}
      ${c.wordFamily.length ? row('ตระกูลคำ', `<span lang="en">${c.wordFamily.map((w) => `${escapeHtml(w.form)} (${escapeHtml(w.pos)})`).join(' · ')}</span>`) : ''}
      ${c.commonMistakes.map((m) => `<p class="gl-wrong" lang="en"><s>${escapeHtml(m.wrong)}</s></p><p class="gl-right" lang="en">${escapeHtml(m.right)}</p><p class="gl-why">${escapeHtml(m.whyTH)}</p>`).join('')}
    </div>`;
  }

  async function openVocabCard(id) {
    showScreen('screen-vocab-card');
    const el = document.getElementById('vc-card');
    el.innerHTML = '<div class="skeleton skeleton-card"></div>';
    try {
      const w = await api(`/vocab/${encodeURIComponent(id)}`);
      const all = [w, ...w.otherSenses].sort((x, y) => (x.homograph || 0) - (y.homograph || 0)
        || (CEFR_ORDER[x.cefr] - CEFR_ORDER[y.cefr]) || ((x.order || 0) - (y.order || 0)));
      vdState = { senses: all, selectedId: w.id, raw: w };
      // ข้อมูลต้นฉบับของความหมายอื่น (สำหรับส่วนแหล่งข้อมูล) — ความหมายหลักมีมาแล้ว
      renderVocabDetail();
    } catch (err) {
      el.innerHTML = `<div class="state-error-card"><p>${escapeHtml(err.message)}</p>
        <button class="btn btn-secondary" type="button" id="vc-retry">ลองอีกครั้ง</button></div>`;
      document.getElementById('vc-retry').addEventListener('click', () => openVocabCard(id));
    }
  }

  // event ของหน้ารายละเอียด (ผูกครั้งเดียวที่กล่องหลัก)
  document.getElementById('vc-card').addEventListener('click', async (e) => {
    const t = e.target;
    const sayBtn = t.closest('[data-vd-say]');
    if (sayBtn) { speak(sayBtn.dataset.vdSay, 0.85); return; }
    if (t.closest('#vd-speak')) { speak(speakableWord(vdState.senses[0].headword)); return; }
    const acc = t.closest('[data-accent]');
    if (acc) { setTtsAccent(acc.dataset.accent); renderVocabDetail(); speak(speakableWord(vdState.senses[0].headword)); return; }
    const sp = t.closest('[data-speed]');
    if (sp) { setTtsSpeed(Number(sp.dataset.speed)); renderVocabDetail(); speak(speakableWord(vdState.senses[0].headword)); return; }
    const more = t.closest('[data-vd-open]');
    if (more) { openVocabCard(more.dataset.vdOpen); return; }
    const pick = t.closest('[data-vd-select]');
    if (pick && pick.dataset.vdSelect !== vdState.selectedId) {
      // เลือกความหมายอื่น (เพื่อประเมินความจำ) — ให้ <details> เปิด/ปิดตามปกติ แล้วค่อยวาดใหม่
      e.preventDefault();
      vdState.selectedId = pick.dataset.vdSelect;
      renderVocabDetail();
      return;
    }
    const rate = t.closest('[data-rate]');
    if (rate) {
      try {
        const r = await api(`/vocab/${encodeURIComponent(vdState.selectedId)}/rate`, { method: 'POST', body: { rating: rate.dataset.rate } });
        const msg = { dont_know: 'ลองฝึกคำนี้ในบทเรียนอีกครั้งนะ', unsure: 'ฝึกอีกนิดก็จำได้แม่น', know: 'เยี่ยม — จำคำนี้ได้แล้ว' };
        document.getElementById('vc-rate-result').textContent = `บันทึกแล้ว — ${msg[r.rating]}`;
      } catch (err) { toast(err.message, 'error'); }
    }
  });

  // ---------- ตัวกรองบนมือถือ: ปุ่ม + Bottom Sheet (จอกว้างแสดงตัวกรองในหน้าตามเดิม) ----------
  const VB_FILTER_IDS = ['vb-pos', 'vb-status', 'vb-source'];
  function vbActiveFilters() { return VB_FILTER_IDS.filter((id) => document.getElementById(id).value).length; }
  function vbUpdateFilterBtn() {
    const n = vbActiveFilters();
    const badge = document.getElementById('vb-filter-count');
    badge.textContent = String(n);
    badge.classList.toggle('hidden', n === 0);
    document.getElementById('vb-filter-btn').setAttribute('aria-label', n ? `ตัวกรอง (ใช้อยู่ ${n} รายการ)` : 'ตัวกรอง');
    const apply = document.getElementById('vb-sheet-apply');
    if (apply) apply.textContent = `ดูผลลัพธ์ (${vbState.total.toLocaleString()})`;
  }
  function openVocabFilterSheet() {
    const fields = document.getElementById('vb-filter-fields');
    const home = fields.parentNode;
    const anchor = fields.nextSibling;
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `<div class="modal-card vb-sheet">
        <h2 class="vb-sheet-title">ตัวกรอง</h2>
        <div class="vb-sheet-body"></div>
        <div class="vb-sheet-actions">
          <button class="btn btn-secondary" id="vb-sheet-clear" type="button">ล้างตัวกรอง</button>
          <button class="btn btn-primary" id="vb-sheet-apply" type="button" data-autofocus>ดูผลลัพธ์</button>
        </div>
      </div>`;
    overlay.querySelector('.vb-sheet-body').appendChild(fields); // ย้ายช่องชุดเดิม ไม่สร้างซ้ำ
    document.body.appendChild(overlay);
    makeDialog(overlay, {
      label: 'ตัวกรองคำศัพท์', variant: 'sheet',
      onClose: () => { home.insertBefore(fields, anchor); vbUpdateFilterBtn(); },
    });
    overlay.querySelector('#vb-sheet-apply').addEventListener('click', () => overlay.remove());
    overlay.querySelector('#vb-sheet-clear').addEventListener('click', () => {
      VB_FILTER_IDS.forEach((id) => { document.getElementById(id).value = ''; });
      vbState.page = 1; loadVocab();
    });
    vbUpdateFilterBtn();
  }
  document.getElementById('vb-filter-btn').addEventListener('click', openVocabFilterSheet);

  document.getElementById('vb-q').addEventListener('input', () => {
    clearTimeout(vbState.timer);
    vbState.timer = setTimeout(() => { vbState.page = 1; loadVocab(); }, 300);
  });
  ['vb-pos', 'vb-status', 'vb-source'].forEach((id) => document.getElementById(id)
    .addEventListener('change', () => { vbState.page = 1; loadVocab(); }));
  document.getElementById('vb-levels').addEventListener('click', (e) => {
    const b = e.target.closest('[data-vb-level]');
    if (!b) return;
    vbState.level = b.dataset.vbLevel; vbState.page = 1; loadVocab();
  });
  document.getElementById('vb-prev').addEventListener('click', () => { if (vbState.page > 1) { vbState.page -= 1; loadVocab(); } });
  document.getElementById('vb-next').addEventListener('click', () => { vbState.page += 1; loadVocab(); });
  document.getElementById('vb-list').addEventListener('click', (e) => {
    const r = e.target.closest('[data-vb-id]');
    if (r) openVocabCard(r.dataset.vbId);
  });

  document.getElementById('vc-back').addEventListener('click', () => { showScreen('screen-vocab'); });
  document.getElementById('path-open-vocab').addEventListener('click', () => navigateTo('words'));

  // ---------------------------------------------------------------
  // FRIENDS — ระบบเพื่อน
  // ---------------------------------------------------------------
  const friendState = { friends: [], incoming: [], outgoing: [], searchResults: [] };

  document.getElementById('btn-friends-back').addEventListener('click', openHome);
  document.getElementById('friend-search-btn').addEventListener('click', doFriendSearch);
  document.getElementById('friend-search-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); doFriendSearch(); }
  });

  async function openFriends() {
    showScreen('screen-friends');
    await loadFriendData();
    markFriendRequestsSeen();   // v1.18.4 เปิดหน้าเพื่อนแล้ว = เห็นคำขอแล้ว -> จุดแดงบนเมนู "เล่น" หาย (ตัวเลขคำขอที่ค้างยังแสดงในหน้าเพื่อน)
    loadBlockedList();
    // ขอรายชื่อคนออนไลน์ล่าสุดอีกครั้ง เผื่อข้อมูลเก่า
    if (rt.socket && rt.socket.readyState === WebSocket.OPEN) {
      rt.socket.send(JSON.stringify({ type: 'presence:who' }));
    }
  }

  async function loadFriendData() {
    try {
      const [fr, rq] = await Promise.all([
        api('/friends'),
        api('/friends/requests'),
      ]);
      friendState.friends = fr.friends || [];
      friendState.incoming = rq.incoming || [];
      friendState.outgoing = rq.outgoing || [];
      // รายชื่อเพื่อนเปลี่ยน (เช่น เพิ่งตอบรับกัน) -> ขอสถานะออนไลน์ใหม่ ให้จุดเขียว/แชทแสดงถูก
      if (rt.socket && rt.socket.readyState === WebSocket.OPEN) rt.socket.send(JSON.stringify({ type: 'presence:who' }));
      renderFriendsScreen();
      updateFriendBadges();
    } catch (err) {
      const list = document.getElementById('friends-list');
      if (list) list.innerHTML = `<div class="form-error">${escapeHtml(err.message)}</div>`;
    }
  }

  /* v1.18.4 จุดแดงคำขอเป็นเพื่อน
     - เมนู "เล่น" (แถบล่าง/แถบข้าง): จำนวนคำขอ "ใหม่ที่ยังไม่ได้เปิดดู" — หายเมื่อเปิดหน้าเพื่อน
     - การ์ด "เพื่อน" ในหน้าเล่น + แท็บคำขอ: จำนวนคำขอที่ค้างอยู่ทั้งหมด — หายเมื่อตอบรับ/ปฏิเสธครบ
     จำว่าเห็นถึงคำขอไหนแล้ว (friendship id สูงสุด) ในเครื่องนี้ต่อบัญชี */
  const frSeenKey = () => `eq_fr_seen_${(state.user && state.user.id) || 0}`;
  function frSeenId() { try { return Number(localStorage.getItem(frSeenKey())) || 0; } catch (_e) { return 0; } }
  function markFriendRequestsSeen() {
    const max = friendState.incoming.reduce((m, r) => Math.max(m, Number(r.friendshipId) || 0), 0);
    if (max > frSeenId()) { try { localStorage.setItem(frSeenKey(), String(max)); } catch (_e) { /* โหมดส่วนตัว */ } }
    updateFriendBadges();
  }
  function updateFriendBadges() {
    const n = friendState.incoming.length;
    const seen = frSeenId();
    const fresh = friendState.incoming.filter((r) => (Number(r.friendshipId) || 0) > seen).length;
    const playBadge = document.getElementById('nav-play-badge');
    if (playBadge) {
      playBadge.textContent = fresh > 9 ? '9+' : String(fresh);
      playBadge.classList.toggle('hidden', fresh === 0);
      const sr = document.getElementById('nav-play-badge-sr');
      if (sr) sr.textContent = fresh ? ` (คำขอเป็นเพื่อนใหม่ ${fresh} รายการ)` : '';
    }
    const badge = document.getElementById('friend-request-badge');
    if (badge) {
      badge.textContent = n;
      badge.classList.toggle('hidden', n === 0);
    }
    // v1.20.0 แท็บ "เพื่อน" ในหน้าเพื่อน/แชท
    document.querySelectorAll('.fc-badge-fr').forEach((x) => { x.textContent = n; x.classList.toggle('hidden', n === 0); });
    // ป้ายเดียวกันบน bottom nav
    const navBadge = document.getElementById('nav-friend-badge');
    if (navBadge) {
      navBadge.textContent = n;
      navBadge.classList.toggle('hidden', n === 0);
    }
    const sub = document.getElementById('home-friends-sub');
    if (sub) {
      const onlineFriends = friendState.friends.filter((f) => isUserOnline(f.id)).length;
      sub.textContent = friendState.friends.length === 0
        ? 'ยังไม่มีเพื่อน — ค้นหาเพื่อนได้เลย'
        : `เพื่อน ${friendState.friends.length} คน · ออนไลน์ ${onlineFriends} คน`;
    }
  }

  // ใช้ข้อมูลสด ๆ จาก WebSocket ถ้ามี ไม่งั้นใช้ค่าที่ API ส่งมา
  function isUserOnline(userId) {
    if (rt.onlineIds.size > 0) return rt.onlineIds.has(userId);
    const f = friendState.friends.find((x) => x.id === userId);
    return f ? f.online : false;
  }

  function friendAvatarHtml(u) {
    // v1.8.0: ตัวละคร Avatar (ถ้าเจ้าของเลือก) — แสดงรูปเดิมระหว่างโหลด
    return `<div class="friend-avatar${u.avatarImage ? ' has-image' : ''}">${G.avatar(u.avatar, u.avatarImage || null, '', u.id || u.userId)}</div>`;
  }

  function friendRowHtml(u, actionsHtml, { showStatus = true, menu = true } = {}) {
    const known = showStatus && u.online !== null;      // คนที่ไม่ใช่เพื่อน: เซิร์ฟเวอร์ไม่บอกสถานะ (ความเป็นส่วนตัว)
    const online = known && isUserOnline(u.id);
    return `
      <div class="friend-row">
        <div class="friend-avatar-wrap">
          ${friendAvatarHtml(u)}
          ${known ? `<span class="status-dot ${online ? 'online' : 'offline'}"></span>` : ''}
        </div>
        <div class="friend-info">
          <div class="friend-name">${escapeHtml(u.username)}</div>
          <div class="friend-meta">
            LV.${u.level}${known ? ` · ${online ? '<span class="online-text">ออนไลน์</span>' : 'ออฟไลน์'}` : ''}
          </div>
        </div>
        <div class="friend-actions">${actionsHtml}${menu ? `<button class="mini-btn ghost friend-more" type="button" data-user-menu="${u.id}" data-user-name="${escapeHtml(u.username)}" aria-label="ตัวเลือกสำหรับ ${escapeHtml(u.username)}">⋯</button>` : ''}</div>
      </div>
    `;
  }

  function renderFriendsScreen() {
    // --- คำขอที่เข้ามา ---
    const reqSection = document.getElementById('friend-requests-section');
    const reqList = document.getElementById('friend-requests-list');
    reqSection.classList.toggle('hidden', friendState.incoming.length === 0);
    document.getElementById('requests-count').textContent = friendState.incoming.length;
    reqList.innerHTML = friendState.incoming.map((u) => friendRowHtml(u, `
      <button class="mini-btn accept" data-accept="${u.friendshipId}">ตอบรับ</button>
      <button class="mini-btn ghost" data-decline="${u.friendshipId}">ปฏิเสธ</button>
    `)).join('');

    // --- คำขอที่ส่งไป ---
    const outSection = document.getElementById('friend-outgoing-section');
    const outList = document.getElementById('friend-outgoing-list');
    outSection.classList.toggle('hidden', friendState.outgoing.length === 0);
    outList.innerHTML = friendState.outgoing.map((u) => friendRowHtml(u, `
      <button class="mini-btn ghost" data-cancel="${u.friendshipId}">ยกเลิก</button>
    `)).join('');

    // --- รายชื่อเพื่อน ---
    const list = document.getElementById('friends-list');
    document.getElementById('friends-count').textContent = friendState.friends.length;
    if (friendState.friends.length === 0) {
      list.innerHTML = G.emptyState({ art: 'empty-friends', title: 'ยังไม่มีเพื่อน', text: 'ค้นหาชื่อผู้ใช้เพื่อเพิ่มเพื่อน แล้วชวนมาแข่งคำศัพท์ด้วยกัน', cta: { label: 'ค้นหาเพื่อน', icon: 'user-plus', secondary: true, attrs: 'data-focus-friend-search' }, compact: true });
    } else {
      // เรียงใหม่ทุกครั้ง เพราะสถานะออนไลน์เปลี่ยนได้ตลอด
      const sorted = [...friendState.friends].sort((a, b) => {
        const ao = isUserOnline(a.id), bo = isUserOnline(b.id);
        if (ao !== bo) return ao ? -1 : 1;
        return b.exp - a.exp;
      });
      list.innerHTML = sorted.map((u) => friendRowHtml(u, `
        <button class="mini-btn accept" type="button" data-chat-open="${u.id}" aria-label="แชทกับ ${escapeHtml(u.username)}"><svg class="icon icon-sm" aria-hidden="true"><use href="/assets/icons/icons.svg#message-circle"></use></svg> แชท</button>
        <button class="mini-btn ghost" data-remove="${u.friendshipId}">ลบ</button>
      `)).join('');
    }

    updateFriendBadges();
  }

  // ---------- Social Safety: บล็อก / รายงาน ----------
  const REPORT_REASONS_TH = [
    ['spam', 'สแปม / ส่งคำขอหรือคำเชิญรบกวน'], ['harassment', 'คุกคาม / พฤติกรรมไม่เหมาะสม'],
    ['inappropriate_name', 'ชื่อหรือรูปไม่เหมาะสม'], ['cheating', 'โกงในการแข่ง'], ['other', 'อื่น ๆ'],
  ];
  function openUserMenu(userId, name) {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `<div class="modal-card user-menu">
        <h2 class="vb-sheet-title">${escapeHtml(name)}</h2>
        <button class="home-link" type="button" data-act="report">รายงานผู้ใช้นี้</button>
        <button class="home-link home-link-danger" type="button" data-act="block">บล็อก</button>
        <p class="vd-note">บล็อกแล้ว: เลิกเป็นเพื่อน · ส่งคำขอ/เชิญเข้าห้อง/ค้นหาชื่อกันไม่ได้ · ปลดบล็อกได้ในหน้าเพื่อน</p>
      </div>`;
    document.body.appendChild(overlay);
    makeDialog(overlay, { label: `ตัวเลือกสำหรับ ${name}`, variant: 'sheet' });
    overlay.querySelector('[data-act="report"]').addEventListener('click', () => { overlay.remove(); openReportDialog(userId, name); });
    overlay.querySelector('[data-act="block"]').addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      try {
        await api(`/friends/block/${userId}`, { method: 'POST' });
        overlay.remove();
        toast(`บล็อก ${name} แล้ว`, 'success');
        loadFriendData(); loadBlockedList();
      } catch (err) { toast(err.message, 'error'); e.currentTarget.disabled = false; }
    });
  }
  function openReportDialog(userId, name) {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `<form class="modal-card report-form" novalidate>
        <h2 class="vb-sheet-title">รายงาน ${escapeHtml(name)}</h2>
        <fieldset class="report-reasons"><legend>เหตุผล</legend>
          ${REPORT_REASONS_TH.map(([v, t], i) => `<label class="report-reason"><input type="radio" name="reason" value="${v}" ${i === 0 ? 'data-autofocus' : ''}> ${t}</label>`).join('')}
        </fieldset>
        <label class="report-label" for="report-details">รายละเอียดเพิ่มเติม (ไม่บังคับ)</label>
        <textarea id="report-details" maxlength="500" rows="3"></textarea>
        <div class="form-error" role="alert" id="report-error"></div>
        <button class="btn btn-primary btn-block" type="submit">ส่งรายงาน</button>
      </form>`;
    document.body.appendChild(overlay);
    makeDialog(overlay, { label: `รายงาน ${name}`, variant: 'sheet' });
    overlay.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const reason = (overlay.querySelector('input[name="reason"]:checked') || {}).value;
      if (!reason) { overlay.querySelector('#report-error').textContent = 'กรุณาเลือกเหตุผล'; return; }
      try {
        const r = await api('/friends/report', { method: 'POST', body: { userId, reason, details: overlay.querySelector('#report-details').value } });
        overlay.remove();
        toast(r.message, 'success');
      } catch (err) { overlay.querySelector('#report-error').textContent = err.message; }
    });
  }
  async function loadBlockedList() {
    const box = document.getElementById('blocked-list');
    try {
      const { blocked } = await api('/friends/blocked');
      document.getElementById('blocked-section').classList.toggle('hidden', blocked.length === 0);
      box.innerHTML = blocked.map((u) => friendRowHtml(u, `<button class="mini-btn ghost" type="button" data-unblock="${u.id}">ปลดบล็อก</button>`, { showStatus: false, menu: false })).join('');
    } catch (_) { /* ไม่ critical */ }
  }
  document.getElementById('screen-friends').addEventListener('click', async (e) => {
    const m = e.target.closest('[data-user-menu]');
    if (m) { openUserMenu(Number(m.dataset.userMenu), m.dataset.userName); return; }
    const ub = e.target.closest('[data-unblock]');
    if (ub) {
      ub.disabled = true;
      try { await api(`/friends/block/${ub.dataset.unblock}`, { method: 'DELETE' }); toast('ปลดบล็อกแล้ว', 'success'); loadBlockedList(); }
      catch (err) { toast(err.message, 'error'); ub.disabled = false; }
    }
  });

  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-focus-friend-search]')) {
      const inp = document.getElementById('friend-search-input');
      if (inp) { inp.scrollIntoView({ block: 'center' }); inp.focus({ preventScroll: true }); }
    }
  });

  async function doFriendSearch() {
    const input = document.getElementById('friend-search-input');
    const box = document.getElementById('friend-search-results');
    const q = input.value.trim();
    if (q.length < 2) {
      box.innerHTML = '<div class="friend-empty">พิมพ์อย่างน้อย 2 ตัวอักษร</div>';
      return;
    }
    box.innerHTML = G.skeleton('list', 2);
    try {
      const { results } = await api(`/friends/search?q=${encodeURIComponent(q)}`);
      friendState.searchResults = results;
      if (results.length === 0) {
        box.innerHTML = G.emptyState({ art: 'empty-search', title: 'ไม่พบผู้ใช้ที่ตรงกับคำค้นหา', text: 'ตรวจตัวสะกดชื่อผู้ใช้ แล้วลองใหม่อีกครั้ง', compact: true });
        return;
      }
      box.innerHTML = results.map((u) => {
        let action;
        if (u.relation === 'friend') action = '<span class="relation-tag">เป็นเพื่อนแล้ว</span>';
        else if (u.relation === 'requested') action = '<span class="relation-tag">รอตอบรับ</span>';
        else if (u.relation === 'incoming') {
          action = `<button class="mini-btn accept" data-accept="${u.friendshipId}">ตอบรับ</button>`;
        } else {
          action = `<button class="mini-btn accept" data-add="${u.id}">+ เพิ่มเพื่อน</button>`;
        }
        return friendRowHtml(u, action, { showStatus: u.relation === 'friend' });
      }).join('');
    } catch (err) {
      box.innerHTML = `<div class="form-error">${escapeHtml(err.message)}</div>`;
    }
  }

  // ใช้ event delegation ตัวเดียวคุมปุ่มทั้งหน้า (ปุ่มถูกสร้างใหม่บ่อย)
  document.getElementById('screen-friends').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-add], button[data-accept], button[data-decline], button[data-cancel], button[data-remove]');
    if (!btn) return;
    btn.disabled = true;
    try {
      if (btn.dataset.add) {
        const res = await api('/friends/request', {
          method: 'POST', body: { userId: Number(btn.dataset.add) },
        });
        toast(res.message || 'ส่งคำขอแล้ว', 'success');
        await doFriendSearch();
      } else if (btn.dataset.accept) {
        await api(`/friends/${btn.dataset.accept}/accept`, { method: 'POST' });
        toast('เป็นเพื่อนกันแล้ว!', 'success');
        document.getElementById('friend-search-results').innerHTML = '';
      } else if (btn.dataset.decline) {
        await api(`/friends/${btn.dataset.decline}/decline`, { method: 'POST' });
        toast('ปฏิเสธคำขอแล้ว');
      } else if (btn.dataset.cancel) {
        await api(`/friends/${btn.dataset.cancel}`, { method: 'DELETE' });
        toast('ยกเลิกคำขอแล้ว');
      } else if (btn.dataset.remove) {
        await api(`/friends/${btn.dataset.remove}`, { method: 'DELETE' });
        toast('ลบเพื่อนแล้ว');
      }
      await loadFriendData();
    } catch (err) {
      toast(err.message || 'ทำรายการไม่สำเร็จ', 'error');
      btn.disabled = false;
    }
  });


  // ---------------------------------------------------------------
  // ปุ่ม "เพิ่มเพื่อน" บนกระดานอันดับ (EXP และ Ranked)
  //   แถวที่มี data-uid + ช่อง .lb-friend -> ถามสถานะความสัมพันธ์ทีเดียวทั้งหน้า แล้วใส่ปุ่มตามสถานะ
  // ---------------------------------------------------------------
  const ICON = (n) => `<svg class="icon icon-sm" aria-hidden="true"><use href="/assets/icons/icons.svg#${n}"></use></svg>`;
  function friendButtonHtml(uid, rel, name) {
    const nm = escapeHtml(name || '');
    switch (rel) {
      case 'none': return `<button class="lb-fr-btn" type="button" data-fr-add="${uid}" aria-label="เพิ่ม ${nm} เป็นเพื่อน" title="เพิ่มเพื่อน">${ICON('user-plus')}</button>`;
      case 'pending_in': return `<button class="lb-fr-btn is-accept" type="button" data-fr-add="${uid}" aria-label="ตอบรับคำขอจาก ${nm}" title="ตอบรับคำขอ">${ICON('user-check')}</button>`;
      case 'pending_out': return `<span class="lb-fr-chip" title="ส่งคำขอแล้ว">${ICON('hourglass')}<span class="sr-only">ส่งคำขอแล้ว</span></span>`;
      case 'friend': return `<button class="lb-fr-btn is-friend" type="button" data-chat-open="${uid}" aria-label="แชทกับ ${nm}" title="แชท">${ICON('message-circle')}</button>`;
      default: return '';
    }
  }
  async function attachFriendButtons(container) {
    if (!container) return;
    const rows = [...container.querySelectorAll('[data-uid]')];
    const ids = [...new Set(rows.map((r) => Number(r.dataset.uid)).filter((x) => x > 0))];
    if (!ids.length) return;
    try {
      const { relations } = await api(`/friends/relations?ids=${ids.join(',')}`);
      rows.forEach((r) => {
        const slot = r.querySelector('.lb-friend');
        if (!slot) return;
        const name = (r.querySelector('.leaderboard-username, .rk-lb-main b') || {}).textContent || '';
        slot.innerHTML = friendButtonHtml(Number(r.dataset.uid), relations[r.dataset.uid], name.replace(/ \(คุณ\)$/, ''));
      });
    } catch (_) { /* ไม่มีปุ่มก็ยังดูอันดับได้ */ }
  }
  document.addEventListener('click', async (e) => {
    const add = e.target.closest('[data-fr-add]');
    if (add) {
      e.preventDefault();
      add.disabled = true;
      try {
        const r = await api('/friends/request', { method: 'POST', body: { userId: Number(add.dataset.frAdd) } });
        toast(r.message || 'ส่งคำขอเป็นเพื่อนแล้ว', 'success');
        const accepted = r.status === 'accepted';
        add.outerHTML = friendButtonHtml(Number(add.dataset.frAdd), accepted ? 'friend' : 'pending_out', '');
        loadFriendData();
      } catch (err) { toast(err.message, 'error'); add.disabled = false; }
      return;
    }
    const ch = e.target.closest('[data-chat-open]');
    if (ch) { e.preventDefault(); openChat(Number(ch.dataset.chatOpen)); return; }
    const nv = e.target.closest('[data-nav-to]');
    if (nv) navigateTo(nv.dataset.navTo);
  });

  // ---------------------------------------------------------------
  // แชทกับเพื่อน (DM) — ข้อความตัวอักษรล้วน · escape ทุกครั้ง · ส่งผ่าน REST รับแบบ realtime
  // ---------------------------------------------------------------
  const chatState = { peer: null, messages: [], more: false, loading: false, unread: 0, convos: [] };

  function setChatUnread(n) {
    chatState.unread = Math.max(0, n | 0);
    const b = document.getElementById('hud-chat-badge');
    if (b) { b.textContent = chatState.unread > 99 ? '99+' : chatState.unread; b.classList.toggle('hidden', chatState.unread === 0); }
    // v1.20.0 แท็บ "แชท" ในหน้าเพื่อน/แชท
    document.querySelectorAll('.fc-badge-chat').forEach((x) => { x.textContent = chatState.unread > 99 ? '99+' : chatState.unread; x.classList.toggle('hidden', chatState.unread === 0); });
  }
  async function refreshChatUnread() {
    try { const { unread } = await api('/chat/unread'); setChatUnread(unread); } catch (_) { /* ไม่ critical */ }
  }
  on('hud-chat', 'click', () => navigateTo('chat'));
  on('chat-back-home', 'click', () => navigateTo('play'));
  on('chat-thread-back', 'click', () => { closeThread(); loadConversations(); });

  function chatTime(at) {
    const d = new Date(at);
    const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    return sameDay ? d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
  }
  function chatAvatar(u) {
    return `<div class="friend-avatar${u.avatarImage ? ' has-image' : ''}">${G.avatar(u.avatar, u.avatarImage || null, '', u.userId || u.id)}</div>`;
  }

  async function openChat(userId) {
    showScreen('screen-chat');
    window.scrollTo(0, 0);
    // เพื่อนใหม่ที่เพิ่งตอบรับ: ขอสถานะออนไลน์ล่าสุด
    if (rt.socket && rt.socket.readyState === WebSocket.OPEN) rt.socket.send(JSON.stringify({ type: 'presence:who' }));
    if (userId) { await openThread(userId); return; }
    closeThread();
    loadConversations();
  }

  async function loadConversations() {
    const box = document.getElementById('chat-convos');
    box.innerHTML = G.skeleton('list', 3);
    try {
      const { conversations, unreadTotal } = await api('/chat/conversations');
      chatState.convos = conversations;
      setChatUnread(unreadTotal);
      if (!conversations.length) {
        box.innerHTML = G.emptyState({ art: 'empty-friends', title: 'ยังไม่มีเพื่อนให้คุยด้วย', text: 'เพิ่มเพื่อนจากหน้าเพื่อนหรือจากกระดานอันดับ แล้วกลับมาคุยกันที่นี่', cta: { label: 'ไปหน้าเพื่อน', icon: 'user-plus', secondary: true, attrs: 'data-nav-to="friends"' }, compact: true });
        return;
      }
      box.innerHTML = conversations.map((c) => `
        <button class="chat-convo${c.unread ? ' has-unread' : ''}" type="button" data-chat-open="${c.userId}">
          <span class="friend-avatar-wrap">${chatAvatar(c)}<span class="status-dot ${isUserOnline(c.userId) || c.online ? 'online' : 'offline'}"></span></span>
          <span class="chat-convo-main">
            <b>${escapeHtml(c.username)}</b>
            <small>${c.last ? `${c.last.mine ? 'คุณ: ' : ''}${escapeHtml(c.last.body)}` : 'ยังไม่มีข้อความ — ทักทายกันเลย'}</small>
          </span>
          <span class="chat-convo-meta">${c.last ? `<small>${chatTime(c.last.at)}</small>` : ''}${c.unread ? `<span class="nav-badge">${c.unread}</span>` : ''}</span>
        </button>`).join('');
    } catch (err) {
      box.innerHTML = `<div class="form-error">${escapeHtml(err.message)}</div>`;
    }
  }

  function closeThread() {
    chatState.peer = null;
    chatState.messages = [];
    document.getElementById('chat-thread-view').classList.add('hidden');
    document.getElementById('chat-list-view').classList.remove('hidden');
  }

  async function openThread(userId) {
    const friend = friendState.friends.find((f) => f.id === userId) || chatState.convos.find((c) => c.userId === userId);
    chatState.peer = {
      id: userId,
      username: friend ? friend.username : 'เพื่อน',
      avatar: friend ? friend.avatar : 'fox',
      avatarImage: friend ? (friend.avatarImage || null) : null,
    };
    chatState.messages = [];
    document.getElementById('chat-list-view').classList.add('hidden');
    document.getElementById('chat-thread-view').classList.remove('hidden');
    renderPeer();
    const box = document.getElementById('chat-messages');
    box.innerHTML = G.skeleton('list', 2);
    try {
      const { messages, more } = await api(`/chat/${userId}/messages`);
      if (!chatState.peer || chatState.peer.id !== userId) return;
      chatState.messages = messages;
      chatState.more = more;
      renderMessages(true);
      markRead(userId);
    } catch (err) {
      box.innerHTML = `<div class="form-error">${escapeHtml(err.message)}</div>`;
      document.getElementById('chat-compose').classList.toggle('hidden', true);
      return;
    }
    document.getElementById('chat-compose').classList.remove('hidden');
    const inp = document.getElementById('chat-input');
    if (window.matchMedia('(pointer: fine)').matches) inp.focus();
  }

  function renderPeer() {
    const p = chatState.peer;
    const online = isUserOnline(p.id);
    document.getElementById('chat-peer').innerHTML = `
      <span class="friend-avatar-wrap">${chatAvatar(p)}<span class="status-dot ${online ? 'online' : 'offline'}"></span></span>
      <span><b>${escapeHtml(p.username)}</b><small>${online ? 'ออนไลน์' : 'ออฟไลน์'}</small></span>`;
  }

  function bubbleHtml(m, prev) {
    const day = new Date(m.at).toDateString();
    const sep = !prev || new Date(prev.at).toDateString() !== day
      ? `<div class="chat-day">${new Date(m.at).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' })}</div>` : '';
    const cfUid = Number(m.mine ? (state.user && state.user.id) : (chatState.peer && chatState.peer.id)) || 0;   // v1.21.0 กรอบแชทของผู้ส่ง
    return `${sep}<div class="chat-bubble ${m.mine ? 'mine' : 'theirs'}${m.pending ? ' pending' : ''}" data-mid="${m.id}" data-cf-uid="${cfUid}">
      <span class="chat-text">${escapeHtml(m.body)}</span>
      <small class="chat-meta">${new Date(m.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}${m.mine && m.readAt ? ' · อ่านแล้ว' : ''}</small>
    </div>`;
  }

  function renderMessages(scrollBottom) {
    const box = document.getElementById('chat-messages');
    const msgs = chatState.messages;
    const head = chatState.more ? '<button class="mini-btn ghost chat-older" type="button" id="chat-older">โหลดข้อความก่อนหน้า</button>' : '';
    const body = msgs.length ? msgs.map((m, i) => bubbleHtml(m, msgs[i - 1])).join('')
      : `<div class="chat-empty">เริ่มคุยกับ ${escapeHtml(chatState.peer.username)} ได้เลย — สุภาพกันนะ</div>`;
    const prevH = box.scrollHeight, prevTop = box.scrollTop;
    box.innerHTML = head + body;
    if (scrollBottom) box.scrollTop = box.scrollHeight;
    else box.scrollTop = box.scrollHeight - prevH + prevTop;   // โหลดข้อความเก่า: คงตำแหน่งที่อ่านอยู่
    const older = document.getElementById('chat-older');
    if (older) older.addEventListener('click', loadOlder);
  }

  async function loadOlder() {
    if (chatState.loading || !chatState.messages.length) return;
    chatState.loading = true;
    try {
      const peer = chatState.peer.id;
      const { messages, more } = await api(`/chat/${peer}/messages?before=${chatState.messages[0].id}`);
      if (!chatState.peer || chatState.peer.id !== peer) return;
      chatState.messages = messages.concat(chatState.messages);
      chatState.more = more;
      renderMessages(false);
    } catch (err) { toast(err.message, 'error'); }
    finally { chatState.loading = false; }
  }

  async function markRead(userId) {
    try { await api(`/chat/${userId}/read`, { method: 'POST' }); refreshChatUnread(); } catch (_) { /* ไม่ critical */ }
  }

  const chatInput = document.getElementById('chat-input');
  if (chatInput) {
    chatInput.addEventListener('input', () => {
      chatInput.style.height = 'auto';
      chatInput.style.height = `${Math.min(120, chatInput.scrollHeight)}px`;
    });
    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); document.getElementById('chat-compose').requestSubmit(); }
    });
  }
  on('chat-compose', 'submit', async (e) => {
    e.preventDefault();
    const peer = chatState.peer;
    const body = chatInput.value.trim();
    if (!peer || !body) return;
    if (body.length > 500) { toast('ข้อความยาวได้ไม่เกิน 500 ตัวอักษร', 'error'); return; }
    const tmp = { id: `tmp-${Date.now()}`, mine: true, body, at: new Date().toISOString(), pending: true };
    chatState.messages.push(tmp);
    chatInput.value = '';
    chatInput.style.height = 'auto';
    renderMessages(true);
    try {
      const { message } = await api(`/chat/${peer.id}/messages`, { method: 'POST', body: { body } });
      const i = chatState.messages.indexOf(tmp);
      if (i >= 0) {
        if (chatState.messages.some((m) => m.id === message.id)) chatState.messages.splice(i, 1);   // echo มาก่อนแล้ว
        else chatState.messages[i] = message;
      }
      renderMessages(true);
    } catch (err) {
      chatState.messages = chatState.messages.filter((m) => m !== tmp);
      renderMessages(true);
      chatInput.value = body;
      toast(err.message, 'error');
    }
  });
  on('chat-peer-menu', 'click', () => { if (chatState.peer) openUserMenu(chatState.peer.id, chatState.peer.username); });

  function chatThreadOpenWith(userId) {
    return chatState.peer && chatState.peer.id === userId && currentScreenIs('screen-chat')
      && !document.getElementById('chat-thread-view').classList.contains('hidden');
  }

  function onChatMessage(msg) {
    const m = msg.message;
    if (!m) return;
    const other = m.mine ? m.to : m.from;
    if (chatThreadOpenWith(other)) {
      if (!chatState.messages.some((x) => x.id === m.id)) {
        // ข้อความของเราจากแท็บนี้เองจะมาแทน tmp ตอน REST ตอบ — echo จากแท็บอื่นค่อยเพิ่ม
        if (!(m.mine && chatState.messages.some((x) => x.pending && x.body === m.body))) {
          chatState.messages.push(m);
          renderMessages(true);
        }
      }
      if (!m.mine) markRead(other);
      return;
    }
    if (msg.echo || m.mine) return;
    setChatUnread(chatState.unread + 1);
    if (currentScreenIs('screen-chat')) loadConversations();
    // ระหว่างแข่ง Ranked ไม่เด้งแจ้งเตือน (ไม่รบกวนสมาธิ) — มีป้ายบนปุ่มแชทพอ
    if (!currentScreenIs('screen-ranked-match') && msg.from) {
      toast(`${msg.from.username}: ${m.body.length > 40 ? `${m.body.slice(0, 40)}…` : m.body}`, 'info');
    }
  }

  function onChatRead(msg) {
    if (!chatThreadOpenWith(msg.by)) return;
    const now = new Date().toISOString();
    chatState.messages.forEach((m) => { if (m.mine && !m.readAt && !m.pending) m.readAt = now; });
    renderMessages(true);
  }

  // ---------------------------------------------------------------
  // MAP screen
  // ---------------------------------------------------------------
  async function loadMap() {
    const track = document.getElementById('trail-track');
    track.innerHTML = G.skeleton('grid', 3);
    try {
      const { summary } = await api('/progress/summary');
      state.summary = summary;
      renderMap();
    } catch (err) {
      track.innerHTML = `<div class="form-error" style="text-align:center;">${err.message}</div>`;
    }
  }

  function renderMap() {
    const track = document.getElementById('trail-track');
    const levels = ['A1', 'A2', 'B1', 'B2', 'C1'];
    track.innerHTML = '';

    levels.forEach((lvl, idx) => {
      const meta = LEVEL_META[lvl];
      const s = state.summary[lvl];
      const pct = s.total ? (s.known >= s.total ? 100 : Math.floor((s.known / s.total) * 100)) : 0;

      const row = document.createElement('div');
      row.className = 'trail-node-row';
      row.innerHTML = `
        <button class="trail-node node-${lvl.toLowerCase()}" data-level="${lvl}">
          <div class="node-scene">${G.emblem(lvl, { size: 'lg' })}</div>
          <div class="node-info">
            <div class="node-title">${lvl} ${G.LEVELS[lvl].name} <span class="node-world">· ${meta.name}</span></div>
            <div class="node-sub">${meta.sub} · ${s.total} คำ</div>
            <div class="node-progress-bar-bg"><div class="node-progress-bar-fill" style="width:${pct}%;"></div></div>
          </div>
          <div class="node-cta">${pct}%<br>รู้แล้ว</div>
        </button>`;
      track.appendChild(row);

      if (idx < levels.length - 1) {
        const rail = document.createElement('div');
        rail.className = 'rail';
        track.appendChild(rail);
      }
    });

    track.querySelectorAll('.trail-node').forEach((btn) => {
      btn.addEventListener('click', () => startSession(btn.dataset.level));
    });
  }

  // ---------------------------------------------------------------
  // LEADERBOARD screen
  // ---------------------------------------------------------------
  document.getElementById('btn-leaderboard').addEventListener('click', () => {
    showScreen('screen-leaderboard');
    loadLeaderboard();
  });
  document.getElementById('btn-leaderboard-back').addEventListener('click', () => navigateTo('play'));

  // แท็บ: สัปดาห์นี้ (ค่าเริ่มต้น — ผู้ใช้ใหม่แข่งได้) / เดือนนี้ / ตลอดกาล / เพื่อน (สัปดาห์นี้)
  const LB_TABS = {
    week: { q: 'period=week', sub: 'EXP ที่ได้ตั้งแต่วันจันทร์ — ทุกคนเริ่มนับใหม่ทุกสัปดาห์', unit: 'EXP สัปดาห์นี้', empty: 'ยังไม่มีใครได้ EXP สัปดาห์นี้ — เริ่มเรียนเพื่อขึ้นเป็นอันดับแรก!' },
    month: { q: 'period=month', sub: 'EXP ที่ได้ตั้งแต่วันที่ 1 ของเดือนนี้', unit: 'EXP เดือนนี้', empty: 'ยังไม่มีใครได้ EXP เดือนนี้' },
    all: { q: 'period=all', sub: 'EXP สะสมทั้งหมดตั้งแต่เริ่มเล่น', unit: 'EXP', empty: 'ยังไม่มีข้อมูลผู้เล่น' },
    friends: { q: 'period=week&scope=friends', sub: 'เทียบ EXP สัปดาห์นี้กับเพื่อนของคุณ', unit: 'EXP สัปดาห์นี้', empty: 'ยังไม่มีเพื่อนที่ได้ EXP สัปดาห์นี้ — ชวนเพื่อนมาเรียนด้วยกันได้ที่เมนูเพื่อน' },
  };
  let lbTab = 'week';
  async function loadLeaderboard() {
    const list = document.getElementById('leaderboard-list');
    const tab = LB_TABS[lbTab];
    // เฉพาะแท็บของกระดาน EXP (หน้า Ranked มีแท็บชุดของตัวเอง — ห้ามแตะ)
    document.querySelectorAll('#lb-tabs .lb-tab').forEach((b) => {
      const on = b.dataset.lb === lbTab;
      b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on));
    });
    document.getElementById('lb-sub').textContent = tab.sub;
    list.innerHTML = '<div class="skeleton skeleton-row"></div><div class="skeleton skeleton-row"></div><div class="skeleton skeleton-row"></div>';
    try {
      const { top, me } = await api(`/leaderboard?${tab.q}`);
      renderLeaderboard(top, me, tab);
    } catch (err) {
      list.innerHTML = `<div class="state-error-card"><p>${escapeHtml(err.message)}</p><button class="btn btn-secondary" type="button" id="lb-retry">ลองอีกครั้ง</button></div>`;
      document.getElementById('lb-retry').addEventListener('click', loadLeaderboard);
    }
  }
  document.getElementById('lb-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-lb]');
    if (!b || b.dataset.lb === lbTab) return;
    lbTab = b.dataset.lb;
    loadLeaderboard();
  });

  function leaderboardRowHtml(entry, unit = 'EXP') {
    const rankClass = entry.rank && entry.rank <= 3 ? ` rank-${entry.rank}` : '';
    const meClass = entry.isMe ? ' is-me' : '';
    const medal = G.rankBadge(entry.rank);
    const avatarContent = G.avatar(entry.avatar, entry.avatarImage || null, '', entry.userId);
    const avatarClass = entry.avatarImage ? 'leaderboard-avatar has-image' : 'leaderboard-avatar';
    return `
      <div class="leaderboard-row${rankClass}${meClass}"${entry.userId ? ` data-uid="${Number(entry.userId)}"` : ''}>
        <div class="leaderboard-rank">${medal}</div>
        <div class="${avatarClass}">${avatarContent}</div>
        <div class="leaderboard-info">
          <div class="leaderboard-username">${escapeHtml(entry.username)}${entry.isMe ? ' (คุณ)' : ''}</div>
          <div class="leaderboard-level">LV.${entry.level}</div>
        </div>
        <div class="leaderboard-exp"><b>${(entry.score ?? entry.exp).toLocaleString()}</b> <small>${unit}</small></div>
        <span class="lb-friend"></span>
      </div>`;
  }

  function renderLeaderboard(top, me, tab = LB_TABS.all) {
    const list = document.getElementById('leaderboard-list');
    const row = (e) => leaderboardRowHtml(e, tab.unit);
    if (!top || top.length === 0) {
      list.innerHTML = `${G.emptyState({ art: 'leaderboard', title: 'ยังไม่มีอันดับในช่วงนี้', text: tab.empty, cta: { label: 'ไปเรียนเก็บ EXP', id: 'lb-empty-learn', icon: 'play' } })}${me ? row(me) : ''}`;
      const go = document.getElementById('lb-empty-learn');
      if (go) go.addEventListener('click', () => navigateTo('learn'));
      return;
    }
    // v1.18.0 อันดับ 1–3 บนแท่นรางวัล (ตัวละครยืนด้านบน) · อันดับ 4 ขึ้นไปเป็นรายการเดิม
    const podium = window.EQPodium ? top.filter((r) => r.rank >= 1 && r.rank <= 3).slice(0, 3) : [];
    const rest = top.filter((r) => !podium.includes(r));
    let html = window.EQPodium ? window.EQPodium.html(podium.map((e) => ({
      rank: e.rank, userId: e.userId, name: e.username, isMe: e.isMe, avatar: e.avatar, avatarImage: e.avatarImage,
      sub: `LV.${Number(e.level) || 1}`, scoreHtml: `<b>${Number(e.score ?? e.exp).toLocaleString()}</b> <small>${escapeHtml(tab.unit)}</small>`,
    })), { label: 'อันดับ 1–3' }) : '';
    html += rest.map(row).join('');
    // อันดับของตัวเองแสดงเสมอ แม้ไม่ติด Top (หรือยังไม่มีคะแนนในช่วงนี้)
    if (me && !top.some((r) => r.isMe)) {
      html += `<div class="leaderboard-divider" aria-hidden="true">⋯</div>${row(me)}`;
    }
    list.innerHTML = html;
    attachFriendButtons(list);
    if (window.EQPodium) window.EQPodium.hydrate(list);
  }

  document.getElementById('btn-exit-game').addEventListener('click', () => {
    if (state.session && state.session.index > 0) {
      const ok = confirm('ออกจากด่านนี้ตอนนี้เลยไหม? ความก้าวหน้าที่ทำไปแล้วจะถูกบันทึกไว้');
      if (!ok) return;
    }
    state.session = null;
    openPath();   // กลับหน้าเรียน (เดิมพาไปแผนที่ระดับเก่า)
  });

  // ---------------------------------------------------------------
  // GAME screen
  // ---------------------------------------------------------------
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ---------------------------------------------------------------
  // เสียงอ่าน (Text-to-Speech) — ใช้ Web Speech API ของเบราว์เซอร์ (ฟรี ไม่ต้องมีไฟล์เสียง)
  // คุณภาพเสียงขึ้นกับเครื่อง/เบราว์เซอร์ของผู้ใช้
  // ---------------------------------------------------------------
  // ---------- เสียงอ่าน (Web Speech API) + การตั้งค่าสำเนียง/ความเร็ว (จำค่าไว้) ----------
  const TTS_PREF_KEY = 'eq_tts_pref';
  const tts = {
    supported: typeof window !== 'undefined' && 'speechSynthesis' in window
      && typeof window.SpeechSynthesisUtterance === 'function',
    voice: null,
    voices: { US: null, GB: null },
    accent: 'US',   // 'US' | 'GB'
    speed: 1,       // 1 | 0.75
  };
  try {
    const p = JSON.parse(localStorage.getItem(TTS_PREF_KEY) || '{}');
    if (p.accent === 'GB' || p.accent === 'US') tts.accent = p.accent;
    if (p.speed === 0.75 || p.speed === 1) tts.speed = p.speed;
  } catch (_) { /* ไม่มีค่าที่บันทึก */ }
  function saveTtsPref() {
    try { localStorage.setItem(TTS_PREF_KEY, JSON.stringify({ accent: tts.accent, speed: tts.speed })); } catch (_) { /* โหมดส่วนตัว */ }
  }
  // เลือกเสียงภาษาอังกฤษ — บนมือถือที่ตั้งภาษาไทย เสียงเริ่มต้นอาจเป็นเสียงไทยซึ่งอ่านอังกฤษเพี้ยน
  function pickEnglishVoice() {
    if (!tts.supported) return;
    const voices = window.speechSynthesis.getVoices() || [];
    tts.voices.US = voices.find((v) => /^en[-_]US/i.test(v.lang)) || null;
    tts.voices.GB = voices.find((v) => /^en[-_]GB/i.test(v.lang)) || null;
    tts.voice = tts.voices[tts.accent] || tts.voices.US || tts.voices.GB
      || voices.find((v) => /^en/i.test(v.lang)) || null;
  }
  if (tts.supported) {
    pickEnglishVoice();
    // บางเบราว์เซอร์ (Chrome) โหลดรายชื่อเสียงทีหลัง
    window.speechSynthesis.onvoiceschanged = pickEnglishVoice;
  }
  function setTtsAccent(accent) { tts.accent = accent; pickEnglishVoice(); saveTtsPref(); }
  function setTtsSpeed(speed) { tts.speed = speed; saveTtsPref(); }
  function speak(text, rate = 0.9) {
    if (!tts.supported || !text) return false;
    window.speechSynthesis.cancel(); // หยุดเสียงเดิมก่อน กันเสียงซ้อน
    const u = new SpeechSynthesisUtterance(text);
    u.lang = (tts.voice && tts.voice.lang) || (tts.accent === 'GB' ? 'en-GB' : 'en-US');
    if (tts.voice) u.voice = tts.voice;
    u.rate = rate * tts.speed;
    // หรี่เพลงประกอบระหว่างอ่านออกเสียง ให้ได้ยินคำศัพท์ชัด แล้วค่อยกลับมาเท่าเดิม
    if (window.EQAudio) {
      window.EQAudio.duck(true);
      const restore = () => window.EQAudio.duck(false);
      u.onend = restore; u.onerror = restore;
      setTimeout(restore, 8000);   // กันกรณีเบราว์เซอร์ไม่ส่ง onend
    }
    window.speechSynthesis.speak(u);
    return true;
  }
  // ตัดวงเล็บอธิบายออกก่อนอ่าน เช่น "bank (money)" -> "bank"
  function speakableWord(word) {
    return String(word || '').replace(/\s*\([^)]*\)/g, '').split(',')[0].trim();
  }

  let currentSpeakWord = '';
  let currentSpeakExample = '';

  document.getElementById('card-speak').addEventListener('click', () => speak(currentSpeakWord));
  document.getElementById('word-dict-ex-speak').addEventListener('click', () => speak(currentSpeakExample, 0.85));

  /*
    v1.10.0 Phase 2 — บทเรียนคำศัพท์ v2: เซิร์ฟเวอร์สร้างโจทย์และเก็บเฉลย (/api/lesson) · หน้าเว็บได้แค่รหัสตัวเลือก
    แบบฝึก: meaning (คำ→ความหมาย) · reverse (ความหมาย→คำ) · context (เติมคำในประโยค) · spell (พิมพ์คำ) · listen (ฟัง→เลือกคำ)
  */
  const TYPE_META = {
    meaning: { label: 'ความหมาย', q: 'เลือกความหมายที่ถูกต้อง' },
    reverse: { label: 'ทายคำ', q: 'คำภาษาอังกฤษของความหมายนี้คือคำใด' },
    context: { label: 'เติมคำในประโยค', q: 'เลือกคำที่เติมลงในช่องว่างได้ถูกต้อง' },
    spell: { label: 'สะกดคำ', q: 'พิมพ์คำภาษาอังกฤษที่หายไป' },
    listen: { label: 'ฟัง', q: 'ฟังแล้วเลือกคำที่ได้ยิน (กดปุ่มลำโพงเพื่อฟังซ้ำได้)' },
  };

  /** แผงข้อมูลคำหลังตอบ: ความหมาย · ตัวอย่าง + คำแปล · คำที่มักใช้คู่กัน · เคล็ดลับ */
  function showWordDict(w) {
    const panel = document.getElementById('word-dict');
    if (!w || (!w.definition && !w.example)) { panel.classList.add('hidden'); return; }
    const set = (id, text) => { const el = document.getElementById(id); el.textContent = text || ''; el.classList.toggle('hidden', !text); };
    set('word-dict-def', w.definition);
    set('word-dict-ex', w.example ? `“${w.example}”` : '');
    set('word-dict-ex-th', w.exampleTH);
    set('word-dict-col', w.collocations && w.collocations.length ? `ใช้คู่กันบ่อย: ${w.collocations.join(' · ')}` : '');
    set('word-dict-note', w.noteTH ? `เคล็ดลับ: ${w.noteTH}` : '');
    set('word-dict-syn', w.synonyms && w.synonyms.length ? `คำพ้อง: ${w.synonyms.join(', ')}` : '');
    currentSpeakExample = w.example || '';
    document.getElementById('word-dict-ex-speak').classList.toggle('hidden', !(w.example && tts.supported));
    panel.classList.remove('hidden');
  }

  /** ทบทวนคำที่ถึงกำหนด (SRS): เลือกระดับที่มีคำค้างมากที่สุด แล้วเริ่มรอบทบทวน */
  async function openDueReview() {
    try {
      const d = await api('/progress/due');
      const lvl = Object.entries(d.byLevel || {}).sort((a, b) => b[1] - a[1])[0];
      if (!lvl) { toast('ยังไม่มีคำที่ถึงกำหนดทบทวน — เรียนคำใหม่ต่อได้เลย', 'info'); openPath(); return; }
      startSession(lvl[0], null, { reviewOnly: true, dueOnly: true });
    } catch (err) { toast(err.message || 'โหลดไม่สำเร็จ', 'error'); openPath(); }
  }

  // unit (ไม่บังคับ): { id, title, explore } — ฝึกเฉพาะคำใน Unit · opts.listening: โหมดฟัง · opts.reviewOnly/dueOnly: รอบทบทวน
  async function startSession(level, unit = null, opts = {}) {
    const listening = Boolean(opts.listening);
    if (listening && !tts.supported) {
      toast('เบราว์เซอร์นี้ไม่รองรับเสียงอ่าน ลองใช้ Chrome หรือ Safari', 'error');
      return;
    }
    showScreen('screen-game');
    document.getElementById('game-level-chip').textContent = `${unit ? `${level} · ${unit.title}` : level}${listening ? ' · โหมดฟัง' : ''}`;
    document.getElementById('game-level-chip').style.background = LEVEL_META[level].color;
    document.getElementById('footprints').innerHTML = '<div class="skeleton skel-line" style="width:60%;margin:0 auto"></div>';
    document.getElementById('quiz-choices').innerHTML = '';
    document.getElementById('quiz-feedback').innerHTML = '';
    document.getElementById('word-dict').classList.add('hidden');
    document.getElementById('btn-quiz-next').classList.add('hidden');
    document.getElementById('card-word-front').textContent = '...';
    setQuizLoading(true);
    try {
      const mode = listening ? 'listen' : opts.dueOnly ? 'due' : opts.reviewOnly ? 'review' : 'learn';
      const d = await api('/lesson/start', { method: 'POST', body: { level, unitId: unit ? unit.id : null, explore: Boolean(unit && unit.explore), mode } });
      if (d.reviewAll) toast(unit ? 'Unit นี้รู้ครบแล้ว — รอบนี้เป็นการทบทวน' : 'ระดับนี้รู้ครบแล้ว — รอบนี้เป็นการทบทวน', 'success');
      state.session = {
        id: d.sessionId, level, queue: d.questions, index: 0, knownCount: 0, learningCount: 0, expGained: 0,
        mode: listening ? 'listening' : 'read', unit, listening, opts, answered: false,
      };
      renderFootprints();
      renderQuizCard();
    } catch (err) {
      toast(err.message || 'เริ่มรอบฝึกไม่สำเร็จ', ['NOTHING_DUE', 'NO_WORDS'].includes(err.code) ? 'info' : 'error');
      openPath();
    } finally {
      setQuizLoading(false);
    }
  }

  function setQuizLoading(isLoading) {
    document.getElementById('quiz-loading').classList.toggle('hidden', !isLoading);
  }

  // จุดความคืบหน้า — ตัวกลางเดียวกับขั้นบทเรียนแกรมม่า (EQLesson.footprints)
  function renderFootprints() {
    const { queue, index } = state.session;
    window.EQLesson.footprints(document.getElementById('footprints'), queue.length, index);
  }

  /** ประโยคเว้นช่อง: escape ก่อน แล้วค่อยแทน _____ ด้วยกล่องช่องว่าง */
  const gapHtml = (sentence) => escapeHtml(sentence).replace('_____', '<span class="gap-blank" aria-label="ช่องว่าง">_____</span>');

  function renderQuizCard() {
    const session = state.session;
    const q = session.queue[session.index];
    const meta = LEVEL_META[session.level];
    const tm = TYPE_META[q.type] || TYPE_META.meaning;
    session.answered = false;
    document.getElementById('card-level-tag-front').textContent = session.level;
    document.getElementById('card-level-tag-front').style.background = meta.color;
    document.getElementById('card-pos-chip-front').textContent = [tm.label, q.pos].filter(Boolean).join(' · ');
    const front = document.getElementById('card-word-front');
    const ipaEl = document.getElementById('card-ipa');
    front.className = `card-word is-${q.type}`;
    ipaEl.classList.add('hidden');
    currentSpeakWord = q.speak || '';
    // ปุ่มเสียงก่อนตอบ: เฉพาะแบบที่เห็นคำอยู่แล้ว/ต้องฟัง — แบบอื่นการอ่านออกเสียงจะเฉลยคำ
    document.getElementById('card-speak').classList.toggle('hidden', !(tts.supported && (q.type === 'meaning' || q.type === 'listen')));
    document.getElementById('card-question').textContent = tm.q;
    if (q.type === 'meaning') {
      front.textContent = q.word;
      if (q.ipa) { ipaEl.textContent = `/${q.ipa}/`; ipaEl.classList.remove('hidden'); }
    } else if (q.type === 'listen') {
      front.innerHTML = `<span class="listen-glyph">${ic('headphones', 'icon-xl', 'ฟังเสียง')}</span>`;
      setTimeout(() => speak(currentSpeakWord), 250);
    } else if (q.type === 'reverse') {
      front.textContent = q.promptTH;
    } else if (q.type === 'context') {
      front.innerHTML = `<span class="card-sentence">${gapHtml(q.sentence)}</span>`;
    } else if (q.type === 'spell') {
      front.innerHTML = `<span class="card-prompt-th">${escapeHtml(q.promptTH)}</span><span class="card-sentence">${gapHtml(q.sentence)}</span>`;
    }
    document.getElementById('word-dict').classList.add('hidden');

    const choicesWrap = document.getElementById('quiz-choices');
    choicesWrap.innerHTML = '';
    choicesWrap.classList.toggle('is-en', q.type !== 'meaning');
    if (q.type === 'spell') {
      choicesWrap.innerHTML = `<form class="spell-form" novalidate>
          <label for="spell-input">พิมพ์คำตอบ <span class="spell-hint">ขึ้นต้นด้วย “${escapeHtml(q.hint.first)}” · ${q.hint.length} ตัวอักษร</span></label>
          <div class="spell-row"><input id="spell-input" class="spell-input" type="text" inputmode="latin" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="40" required>
          <button class="btn btn-primary" type="submit">ตรวจคำตอบ</button></div>
          <button class="btn btn-ghost spell-skip" type="button">ไม่รู้ — ดูเฉลย</button>
        </form>`;
      const form = choicesWrap.querySelector('.spell-form');
      const input = form.querySelector('input');
      form.addEventListener('submit', (e) => { e.preventDefault(); if (input.value.trim()) submitAnswer({ text: input.value }); else input.focus(); });
      form.querySelector('.spell-skip').addEventListener('click', () => submitAnswer({ text: '' }));
      setTimeout(() => input.focus({ preventScroll: true }), 50);
    } else {
      q.options.forEach((opt) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quiz-choice';
        btn.textContent = opt.text;
        btn.dataset.key = opt.key;   // รหัสสุ่มจากเซิร์ฟเวอร์ — หน้าเว็บไม่รู้ว่าข้อไหนถูก
        btn.addEventListener('click', () => submitAnswer({ key: opt.key }, btn));
        choicesWrap.appendChild(btn);
      });
    }
    document.getElementById('btn-quiz-next').classList.add('hidden');
    document.getElementById('quiz-feedback').innerHTML = '';
    document.getElementById('srs-next-info').textContent = '';
  }

  // ---------- ตอบคำถาม ---------- เซิร์ฟเวอร์ตัดสินเอง แล้วค่อยไฮไลต์ · ตอบได้ครั้งเดียวต่อข้อ
  async function submitAnswer(payload, clickedBtn) {
    const session = state.session;
    if (!session || session.answered) return;
    session.answered = true;
    const q = session.queue[session.index];
    const choicesWrap = document.getElementById('quiz-choices');
    choicesWrap.querySelectorAll('button, input').forEach((b) => { b.disabled = true; });
    try {
      const result = await api(`/lesson/${encodeURIComponent(session.id)}/answer`, { method: 'POST', body: { i: q.i, ...payload } });
      const isCorrect = result.correct;
      if (q.type === 'spell') {
        const input = choicesWrap.querySelector('.spell-input');
        if (input) input.classList.add(isCorrect ? 'correct' : 'wrong');
      } else {
        choicesWrap.querySelectorAll('.quiz-choice').forEach((b) => { if (b.dataset.key === result.correctKey) b.classList.add('correct'); });
        if (!isCorrect && clickedBtn) clickedBtn.classList.add('wrong');
      }
      const w = result.word || {};
      // เฉลยคำบนการ์ด (แบบที่ซ่อนคำไว้ก่อนตอบ) + คำอ่าน + ปุ่มฟัง
      if (q.type !== 'meaning') {
        const front = document.getElementById('card-word-front');
        if (q.type === 'context' || q.type === 'spell') {
          const sent = (q.sentence || '').replace('_____', `\u0000${w.head || result.correctText}\u0001`);
          front.innerHTML = `${q.type === 'spell' ? `<span class="card-prompt-th">${escapeHtml(q.promptTH)}</span>` : ''}<span class="card-sentence">${escapeHtml(sent).replace('\u0000', '<b class="gap-fill">').replace('\u0001', '</b>')}</span>`;
        } else {
          front.textContent = w.word || result.correctText;
        }
        const ipaEl = document.getElementById('card-ipa');
        if (w.ipa) { ipaEl.textContent = `/${w.ipa}/`; ipaEl.classList.remove('hidden'); }
        currentSpeakWord = w.head || '';
        document.getElementById('card-speak').classList.toggle('hidden', !tts.supported);
      }
      const answerText = q.type === 'meaning' ? `<b>${escapeHtml(w.word || '')}</b> = ${escapeHtml(result.correctText || '')}`
        : `<b>${escapeHtml(result.correctText || '')}</b>${w.thai ? ` = ${escapeHtml(w.thai)}` : ''}`;
      document.getElementById('quiz-feedback').innerHTML = isCorrect
        ? G.feedback(true, 'ถูกต้อง', answerText)
        : G.feedback(false, 'ยังไม่ถูก', `คำตอบที่ถูก: ${answerText}`);
      showWordDict(w);

      // บอก EXP ในแผงผลตอบเสมอ: ได้เท่าไร หรือทำไมไม่ได้
      const fbText = document.querySelector('#quiz-feedback .feedback-text');
      const kindLabel = { new: ' (คำใหม่)', review: ' (ทวนคำเดิม)', attempt: ' (กำลังใจ)' }[result.expKind] || '';
      const hrs = (result.expRules && result.expRules.cooldownHours) || 20;
      const expNote = result.gainedExp > 0 ? `+${result.gainedExp} EXP${kindLabel}`
        : result.noExpReason === 'cooldown' ? `ไม่ได้ EXP — คำนี้ได้ EXP ไปแล้วภายใน ${hrs} ชั่วโมง (ทวนอีกครั้งพรุ่งนี้ได้ EXP)`
        : result.noExpReason === 'repeat' ? 'ไม่ได้ EXP — ตอบผิดคำนี้ซ้ำ'
        : result.noExpReason === 'daily_cap' ? 'ครบเพดาน EXP จากการ์ดคำศัพท์ของวันนี้แล้ว — ฝึกต่อได้ ความคืบหน้ายังนับ'
        : result.noExpReason === 'too_fast' ? 'ไม่ได้ EXP — ตอบเร็วเกินกว่าคนอ่านโจทย์ทัน (ต่ำกว่า 0.6 วินาที) · ความคืบหน้ายังนับ' : '';
      if (fbText && expNote) {
        fbText.insertAdjacentHTML('beforeend', `<span class="feedback-exp ${result.gainedExp > 0 ? 'is-gain' : 'is-none'}">${ic(result.gainedExp > 0 ? 'sparkles' : 'info', 'icon-sm')} ${escapeHtml(expNote)}</span>`);
      }
      if (result.gainedExp > 0) popExp(result.gainedExp);
      session.expGained += result.gainedExp;
      if (isCorrect) session.knownCount += 1; else session.learningCount += 1;
      Object.assign(state.user, {
        exp: result.levelInfo.exp, level: result.levelInfo.level, expIntoLevel: result.levelInfo.expIntoLevel,
        expForNextLevel: result.levelInfo.expForNextLevel, progressPercent: result.levelInfo.progressPercent,
      });
      renderHud();
      if (result.leveledUp) showLevelUp(result.levelInfo);
    } catch (err) {
      toast(err.message, 'error');
      if (err.status === 410) { state.session = null; openPath(); return; }
      if (err.status !== 409) {   // บันทึกไม่สำเร็จ → ให้ลองตอบใหม่ได้
        session.answered = false;
        choicesWrap.querySelectorAll('button, input').forEach((b) => { b.disabled = false; });
        return;
      }
    }
    showNextButton();
  }

  /*
    ปุ่ม "ถัดไป" ลอยติดขอบล่างจอเสมอ (ไม่ต้องเลื่อนลงไปหา) · ไม่ข้ามข้อเอง — ผู้เรียนกดเองเมื่อพร้อม · Enter / Space = ถัดไป
  */
  function showNextButton() {
    document.getElementById('btn-quiz-next').classList.remove('hidden');
  }
  document.getElementById('btn-quiz-next').addEventListener('click', () => nextCard());
  document.addEventListener('keydown', (e) => {
    if ((e.key !== 'Enter' && e.key !== ' ') || !currentScreenIs('screen-game')) return;
    const btn = document.getElementById('btn-quiz-next');
    if (btn.classList.contains('hidden') || document.body.classList.contains('dialog-open')) return;
    if (e.target.closest && e.target.closest('button:not(.quiz-choice), input:not(:disabled), textarea, select, a') && e.target !== btn) return;
    e.preventDefault(); nextCard();
  });

  function nextCard() {
    const session = state.session;
    if (!session) return;
    session.index += 1;
    if (session.index >= session.queue.length) {
      finishSession();
      return;
    }
    renderFootprints();
    renderQuizCard();
  }

  function finishSession() {
    const session = state.session;
    document.getElementById('summary-known').textContent = session.knownCount;
    document.getElementById('summary-learning').textContent = session.learningCount;
    document.getElementById('summary-exp').textContent = session.expGained;
    const total = session.knownCount + session.learningCount;
    const good = total && session.knownCount / total >= 0.7;
    document.getElementById('session-result-art').innerHTML = G.mascot(good ? 'success' : 'encouragement', 'mascot-lg');
    document.getElementById('summary-sub').textContent = good ? 'เก่งมาก ไปต่อกันเลย' : 'ฝึก Unit นี้อีกรอบเพื่อจำให้แม่นขึ้นได้เลย';
    showScreen('screen-summary');
  }

  document.getElementById('btn-summary-map').addEventListener('click', () => {
    state.session = null;
    openPath();
  });
  document.getElementById('btn-summary-again').addEventListener('click', () => {
    const ss = state.session;
    const lvl = ss ? ss.level : 'A1';
    startSession(lvl, ss && ss.unit ? ss.unit : null, { listening: Boolean(ss && ss.listening), reviewOnly: Boolean(ss && ss.opts && ss.opts.reviewOnly) });
  });

  // ---------------------------------------------------------------
  // GRAMMAR — บทเรียน + ข้อสอบท้ายบท (หลายโหมด: basic → expert + TOEIC/TOEFL)
  // ---------------------------------------------------------------
  // โหมดข้อสอบแกรมม่า — icon = ชื่อไอคอน Lucide · color = สีจาก design tokens (เข้มพอให้ไอคอนขาวผ่าน contrast)
  const MODE_META = {
    basic:        { icon: 'sprout',         name: 'พื้นฐาน',  color: 'var(--a1-strong)', tier: 1 },
    intermediate: { icon: 'leaf',           name: 'ปานกลาง',  color: 'var(--a2-strong)', tier: 2 },
    advanced:     { icon: 'trees',          name: 'ยาก',      color: 'var(--b1-strong)', tier: 3 },
    expert:       { icon: 'mountain',       name: 'ยากมาก',   color: 'var(--b2-strong)', tier: 4 },
    toeic:        { icon: 'briefcase',      name: 'TOEIC',    color: 'var(--c1-strong)', tier: 5 },
    toefl:        { icon: 'graduation-cap', name: 'TOEFL',    color: 'var(--color-primary)', tier: 6 },
  };
  const chapterIcon = (c) => G.iconName(c.icon, G.CHAPTER_ICON[c.id || c.chapterId] || 'book');

  const grammarState = {
    chapters: [],
    currentChapter: null,
    currentModes: [],   // modes summary from GET /grammar/:id
    quiz: null,         // { chapterId, mode, title, questions[], answers[], index }
  };

  document.getElementById('btn-grammar-back').addEventListener('click', () => {
    openHome();
  });
  document.getElementById('btn-lesson-back').addEventListener('click', openGrammarList);
  document.getElementById('btn-quiz-back').addEventListener('click', () => {
    if (grammarState.currentChapter) {
      openLesson(grammarState.currentChapter.id);
    } else {
      openGrammarList();
    }
  });
  document.getElementById('btn-gr-lesson').addEventListener('click', () => {
    if (grammarState.currentChapter) openLesson(grammarState.currentChapter.id);
    else openGrammarList();
  });
  document.getElementById('btn-gr-retry').addEventListener('click', () => {
    if (grammarState.quiz && grammarState.currentChapter) {
      startQuiz(grammarState.currentChapter.id, grammarState.quiz.mode);
    }
  });

  // ---------- Grammar Learning Path ----------
  async function openGrammarList() {
    showScreen('screen-grammar-list');
    const wrap = document.getElementById('grammar-chapters');
    wrap.innerHTML = '<div class="skeleton skeleton-card"></div>';
    try {
      grammarState.path = await api('/grammar/path');
      if (!grammarState.openStage) grammarState.openStage = grammarState.path.recommendedMode;
      renderGrammarList();
    } catch (err) {
      wrap.innerHTML = `<div class="state-error-card"><p>โหลดเส้นทางแกรมม่าไม่สำเร็จ</p><button class="btn btn-secondary" type="button" id="gp-retry">ลองอีกครั้ง</button></div>`;
      document.getElementById('gp-retry').addEventListener('click', openGrammarList);
    }
  }

  function renderGrammarList() {
    const d = grammarState.path;
    const next = document.getElementById('gp-next');
    if (d.next) {
      next.classList.remove('hidden');
      next.innerHTML = `<span class="gp-next-label">${d.placementBased ? 'แนะนำจากผลวัดระดับ' : 'บทถัดไปที่แนะนำ'}</span>
        <b>${ic(chapterIcon(d.next))} ${escapeHtml(d.next.title)}</b><span>${G.emblem(d.next.level, { size: 'xs' })} ${escapeHtml(d.next.level)}</span>
        <button class="btn btn-primary" type="button" data-gp-open="${escapeHtml(d.next.chapterId)}" data-gp-mode="${escapeHtml(d.next.mode)}">เรียนต่อ</button>`;
    } else next.classList.add('hidden');
    document.getElementById('grammar-chapters').innerHTML = d.stages.map((st) => {
      const open = grammarState.openStage === st.mode;
      const rec = d.recommendedMode === st.mode;
      const chapters = !open ? '' : `<ol class="gp-chapters">${st.chapters.map((c) => `
        <li><button class="gp-ch${c.passed ? ' passed' : ''}" type="button" data-gp-open="${escapeHtml(c.id)}" data-gp-mode="${st.mode}">
          <span class="gp-ch-icon" aria-hidden="true">${ic(c.passed ? 'check' : chapterIcon(c))}</span>
          <span class="gp-ch-main">
            <span class="gp-ch-title">${escapeHtml(c.title)}</span>
            <span class="gp-ch-meta">${ic('clock', 'icon-sm')} ~${c.minutes} นาที · ${c.questions} ข้อ${c.mastery !== null ? ` · ความแม่นยำ ${c.mastery}%` : ''}</span>
            <span class="home-progress" aria-hidden="true"><span style="width:${c.percent}%"></span></span>
          </span>
          <span class="gp-ch-status">${c.passed ? G.mark('ok', 'ผ่าน') : c.attempted ? `${c.percent}%` : 'เริ่ม'}</span>
        </button></li>`).join('')}</ol>`;
      return `<section class="gp-stage${open ? ' open' : ''}">
        <button class="gp-stage-head" type="button" data-gp-stage="${st.mode}" aria-expanded="${open}">
          ${G.LEVELS[st.level] ? G.emblem(st.level, { size: 'sm' }) : `<span class="gp-level">${escapeHtml(st.level)}</span>`}
          <span class="gp-stage-name"><b>${escapeHtml(st.title)}</b><small>${st.passed}/${st.total} บท${rec ? ' · แนะนำ' : ''}</small></span>
          <span class="path-level-chev${open ? ' open' : ''}" aria-hidden="true">${ic('chevron-right')}</span>
        </button>${chapters}</section>`;
    }).join('');
  }
  document.getElementById('screen-grammar-list').addEventListener('click', (e) => {
    const st = e.target.closest('[data-gp-stage]');
    if (st) { grammarState.openStage = grammarState.openStage === st.dataset.gpStage ? null : st.dataset.gpStage; renderGrammarList(); return; }
    const op = e.target.closest('[data-gp-open]');
    if (op) { grammarState.preferMode = op.dataset.gpMode; openLesson(op.dataset.gpOpen); }
  });

  async function openLesson(chapterId) {
    showScreen('screen-grammar-lesson');
    const head = document.getElementById('lesson-head');
    const body = document.getElementById('lesson-body');
    head.innerHTML = G.skeleton('card');
    body.innerHTML = '';
    const actionsWrap = document.querySelector('.grammar-lesson-actions');
    if (actionsWrap) actionsWrap.innerHTML = '';
    try {
      const { chapter, modes } = await api(`/grammar/${chapterId}`);
      grammarState.currentChapter = chapter;
      grammarState.currentModes = modes || [];
      document.getElementById('lesson-badge').textContent = `บทที่ ${chapter.num}`;
      head.style.background = `linear-gradient(135deg, ${chapter.color}22, var(--bg-night-2))`;
      head.innerHTML = `
        <div class="lesson-icon">${ic(chapterIcon(chapter), 'icon-xl')}</div>
        <div class="lesson-title">${chapter.title}</div>
        <div class="lesson-intro">${chapter.intro}</div>
      `;
      body.innerHTML = chapter.sections.map((s) => renderSectionCard(s)).join('');
      // เนื้อหาบทเรียนมีเครื่องหมาย ✅ ❌ ⚠️ 💡 จำนวนมาก -> แปลงเป็นไอคอนชุดเดียวกับทั้งเว็บตอนแสดงผล
      G.iconize(head);
      G.iconize(body);
      renderModeSelector();
    } catch (err) {
      head.innerHTML = `<div class="form-error">${err.message}</div>`;
    }
  }

  function renderModeSelector() {
    const actionsWrap = document.querySelector('.grammar-lesson-actions');
    if (!actionsWrap) return;
    const modes = grammarState.currentModes || [];
    if (!modes.length) {
      actionsWrap.innerHTML = '<div class="mode-selector-empty">บทนี้ยังไม่มีข้อสอบ</div>';
      return;
    }
    // แยกกลุ่ม: tier (basic-expert) กับ exam (toeic/toefl)
    const tierModes = modes.filter((m) => ['basic','intermediate','advanced','expert'].includes(m.mode));
    const examModes = modes.filter((m) => ['toeic','toefl'].includes(m.mode));

    let html = `<div class="mode-selector-title">${ic('list-checks')} เลือกโหมดข้อสอบ</div>`;
    if (tierModes.length) {
      html += '<div class="mode-selector-sub">ระดับความยาก</div>';
      html += '<div class="mode-selector-grid">';
      tierModes.forEach((m) => { html += renderModeCard(m); });
      html += '</div>';
    }
    if (examModes.length) {
      html += '<div class="mode-selector-sub">แนวข้อสอบมาตรฐาน</div>';
      html += '<div class="mode-selector-grid">';
      examModes.forEach((m) => { html += renderModeCard(m); });
      html += '</div>';
    }
    actionsWrap.innerHTML = html;
    actionsWrap.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        startQuiz(grammarState.currentChapter.id, btn.dataset.mode);
      });
    });
  }

  function renderModeCard(m) {
    const meta = MODE_META[m.mode] || { icon: 'file-pen-line', name: m.mode, color: 'var(--color-text-muted)', tier: 0 };
    const p = m.progress;
    const scoreLine = p
      ? `<div class="mode-card-score">${p.score === p.total ? ic('award', 'icon-sm', 'คะแนนเต็ม') : ''} ${p.score}/${p.total}</div>`
      : `<div class="mode-card-score not-done">ยังไม่ทำ</div>`;
    const perfectClass = p && p.score === p.total && p.total > 0 ? ' perfect' : '';
    return `
      <button class="mode-card${perfectClass}${grammarState.preferMode === m.mode ? ' recommended' : ''}" data-mode="${m.mode}" style="border-color: ${meta.color};">
        ${grammarState.preferMode === m.mode ? '<span class="mode-card-rec">ขั้นที่เลือกจากเส้นทาง</span>' : ''}
        <div class="mode-card-icon" style="background: ${meta.color};">${ic(meta.icon, 'icon-lg')}</div>
        <div class="mode-card-body">
          <div class="mode-card-name">${meta.name}</div>
          <div class="mode-card-count">${m.count} ข้อ</div>
        </div>
        ${scoreLine}
      </button>
    `;
  }

  function renderSectionCard(section) {
    const examples = (section.examples || []).map((ex) => `
      <div class="example-item">
        <div class="example-en">${ex.en}</div>
        <div class="example-th">${escapeHtml(ex.th)}</div>
      </div>
    `).join('');
    const practiceHtml = (section.practice || []).map((p, pi) => {
      const choices = p.choices.map((c, ci) =>
        `<button class="practice-choice" data-correct="${ci === p.correctIndex ? '1' : '0'}" data-explain="${escapeHtml(p.explain)}">${escapeHtml(c)}</button>`
      ).join('');
      return `
        <div class="practice-block" data-idx="${pi}">
          <div class="practice-label">${ic('lightbulb', 'icon-sm')} ลองทำดู</div>
          <div class="practice-prompt">${escapeHtml(p.prompt)}</div>
          <div class="practice-choices">${choices}</div>
          <div class="practice-feedback hidden"></div>
        </div>
      `;
    }).join('');

    return `
      <div class="section-card">
        <div class="section-heading">${escapeHtml(section.heading)}</div>
        <div class="section-content">${section.content}</div>
        ${examples ? `<div class="examples-list">${examples}</div>` : ''}
        ${practiceHtml ? `<div class="practice-wrap">${practiceHtml}</div>` : ''}
      </div>
    `;
  }

  // Event delegation for practice choices — bound once, works for all sections
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.practice-choice');
    if (!btn) return;
    const block = btn.closest('.practice-block');
    if (!block || block.dataset.answered === '1') return;
    block.dataset.answered = '1';

    const isCorrect = btn.dataset.correct === '1';
    const explain = btn.dataset.explain;
    block.querySelectorAll('.practice-choice').forEach((b) => {
      b.disabled = true;
      if (b.dataset.correct === '1') b.classList.add('correct');
      else if (b === btn) b.classList.add('wrong');
    });
    const fb = block.querySelector('.practice-feedback');
    fb.classList.remove('hidden');
    fb.className = `practice-feedback ${isCorrect ? 'correct' : 'wrong'}`;
    fb.innerHTML = G.feedback(isCorrect, isCorrect ? 'ถูกต้อง' : 'ยังไม่ถูก', `<span class="practice-explain">${explain}</span>`);
    G.iconize(fb);
  });

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  async function startQuiz(chapterId, mode = 'basic') {
    showScreen('screen-grammar-quiz');
    const choicesEl = document.getElementById('grammar-quiz-choices');
    choicesEl.innerHTML = '<div class="loading-spinner"></div>';
    // ซ่อน passage ระหว่าง loading
    const passageEl = document.getElementById('grammar-quiz-passage');
    if (passageEl) passageEl.classList.add('hidden');
    try {
      const data = await api(`/grammar/${chapterId}/quiz?mode=${encodeURIComponent(mode)}`);
      grammarState.quiz = {
        chapterId: data.chapterId,
        mode: data.mode,
        title: data.title,
        questions: data.quiz,
        answers: new Array(data.quiz.length).fill(null),
        index: 0,
        attemptId: data.attemptId,
        typing: false,
      };
      const meta = MODE_META[data.mode] || { icon: 'file-pen-line', name: data.mode };
      document.getElementById('quiz-badge').innerHTML = `${ic(G.iconName(meta.icon, 'file-pen-line'), 'icon-sm')} ${escapeHtml(meta.name)}`;
      renderQuizQuestion();
    } catch (err) {
      choicesEl.innerHTML = `<div class="form-error">${err.message}</div>`;
    }
  }

  function renderQuizQuestion() {
    const q = grammarState.quiz;
    const question = q.questions[q.index];
    const pct = ((q.index) / q.questions.length) * 100;
    document.getElementById('quiz-progress-fill').style.width = `${pct}%`;
    document.getElementById('quiz-count').textContent = `ข้อ ${q.index + 1} / ${q.questions.length}`;
    document.getElementById('grammar-quiz-question').textContent = question.question;

    // Passage display (สำหรับ TOEIC/TOEFL)
    const passageEl = document.getElementById('grammar-quiz-passage');
    if (passageEl) {
      if (question.passage) {
        // แสดง passage แบบยุบ/ขยายได้ ถ้าข้อก่อนหน้ามี passage เดียวกันจะแสดงย่ออยู่แล้ว
        const prevQuestion = q.index > 0 ? q.questions[q.index - 1] : null;
        const sameGroup = prevQuestion && prevQuestion.groupId === question.groupId && question.groupId;
        passageEl.classList.remove('hidden');
        passageEl.classList.toggle('collapsed', !!sameGroup);
        passageEl.innerHTML = `
          <div class="passage-header">
            <span class="passage-title">${ic('book-open', 'icon-sm')} ${escapeHtml(question.passageTitle || 'บทอ่าน')}</span>
            <button class="passage-toggle" type="button">${sameGroup ? 'แสดงบทอ่าน' : 'ซ่อน'}</button>
          </div>
          <div class="passage-body">${escapeHtml(question.passage).replace(/\n/g, '<br>')}</div>
        `;
        passageEl.querySelector('.passage-toggle').addEventListener('click', () => {
          passageEl.classList.toggle('collapsed');
          passageEl.querySelector('.passage-toggle').textContent =
            passageEl.classList.contains('collapsed') ? 'แสดงบทอ่าน' : 'ซ่อน';
        });
      } else {
        passageEl.classList.add('hidden');
        passageEl.innerHTML = '';
      }
    }

    const choicesWrap = document.getElementById('grammar-quiz-choices');
    choicesWrap.innerHTML = '';
    question.choices.forEach((choice, i) => {
      const btn = document.createElement('button');
      btn.className = 'quiz-choice';
      btn.textContent = choice;
      btn.addEventListener('click', () => chooseAnswer(i));
      choicesWrap.appendChild(btn);
    });
    document.getElementById('gq-feedback').classList.add('hidden');
    document.getElementById('gq-next').classList.add('hidden');
    const canType = Boolean(question.typeable);
    document.getElementById('gq-type-toggle').classList.toggle('hidden', !canType);
    setTypingMode(canType && q.typing);
  }
  function setTypingMode(on) {
    const q = grammarState.quiz;
    q.typing = on;
    document.getElementById('gq-type').classList.toggle('hidden', !on);
    document.getElementById('grammar-quiz-choices').classList.toggle('hidden', on);
    document.getElementById('gq-type-toggle').textContent = on ? 'เลือกจากตัวเลือกแทน' : 'พิมพ์คำตอบเอง (ยากขึ้น)';
    const input = document.getElementById('gq-type-input');
    input.value = ''; input.disabled = false;
    document.getElementById('gq-type-submit').disabled = false;
    if (on) input.focus({ preventScroll: true });
  }
  document.getElementById('gq-type-toggle').addEventListener('click', () => setTypingMode(!grammarState.quiz.typing));
  document.getElementById('gq-type-submit').addEventListener('click', () => {
    const v = document.getElementById('gq-type-input').value.trim();
    if (v) checkGrammar({ text: v });
  });
  document.getElementById('gq-type-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); document.getElementById('gq-type-submit').click(); }
  });

  function chooseAnswer(choiceIndex) { checkGrammar({ choice: choiceIndex }); }

  // ตรวจทีละข้อ -> แสดงผล + คำอธิบายทันที (รูปแบบ: ผิด -> คำตอบที่ถูก -> เหตุผล)
  async function checkGrammar(answer) {
    const q = grammarState.quiz;
    const question = q.questions[q.index];
    const btns = Array.from(document.querySelectorAll('#grammar-quiz-choices .quiz-choice'));
    btns.forEach((b) => { b.disabled = true; });
    document.getElementById('gq-type-input').disabled = true;
    document.getElementById('gq-type-submit').disabled = true;
    try {
      const r = await api(`/grammar/${q.chapterId}/check`, {
        method: 'POST', body: { attemptId: q.attemptId, index: q.index, ...answer },
      });
      q.answers[q.index] = r.chosenIndex;
      document.getElementById('gq-type-toggle').classList.add('hidden'); // ตอบแล้ว = ล็อก สลับวิธีตอบไม่ได้
      btns.forEach((b, i) => {
        if (i === r.correctIndex) b.classList.add('correct');
        else if (i === r.chosenIndex) b.classList.add('wrong');
      });
      const filled = (word) => escapeHtml(question.question).replace(/_{2,}/, `<u><b>${escapeHtml(word)}</b></u>`);
      const fb = document.getElementById('gq-feedback');
      fb.className = `gq-feedback ${r.correct ? 'ok' : 'bad'}`;
      fb.innerHTML = r.correct
        ? `<div class="gq-verdict">${ic('circle-check', 'icon-lg')} ถูกต้อง</div>
           ${/_{2,}/.test(question.question) ? `<p class="gq-sentence">${filled(r.correctAnswer)}</p>` : ''}
           <p class="gq-explain"><b>คำอธิบาย:</b> ${escapeHtml(r.explain)}</p>`
        : `<div class="gq-verdict">${ic('circle-x', 'icon-lg')} ยังไม่ถูก${answer.text !== undefined ? ` — คุณพิมพ์ “${escapeHtml(answer.text)}”` : ''}</div>
           <p class="gq-correct"><b>คำตอบที่ถูก:</b> ${/_{2,}/.test(question.question) ? filled(r.correctAnswer) : escapeHtml(r.correctAnswer)}</p>
           <p class="gq-explain"><b>คำอธิบาย:</b> ${escapeHtml(r.explain)}</p>`;
      G.iconize(fb);
      const nextBtn = document.getElementById('gq-next');
      nextBtn.innerHTML = q.index < q.questions.length - 1 ? `ข้อถัดไป ${ic('chevron-right', 'icon-sm')}` : 'ดูผลคะแนน';
      nextBtn.classList.remove('hidden');
      fb.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      nextBtn.focus({ preventScroll: true });
    } catch (err) {
      if (err.code === 'ATTEMPT_EXPIRED') { toast(err.message, 'error'); startQuiz(q.chapterId, q.mode); return; }
      toast(err.message, 'error');
      btns.forEach((b) => { b.disabled = false; });
      document.getElementById('gq-type-input').disabled = false;
      document.getElementById('gq-type-submit').disabled = false;
    }
  }
  document.getElementById('gq-next').addEventListener('click', () => {
    const q = grammarState.quiz;
    if (q.index < q.questions.length - 1) { q.index += 1; renderQuizQuestion(); } else { submitQuizAnswers(); }
  });

  async function submitQuizAnswers() {
    const q = grammarState.quiz;
    try {
      // เซิร์ฟเวอร์ให้คะแนนจากคำตอบที่ตรวจ/ล็อกไว้ใน attempt
      const result = await api(`/grammar/${q.chapterId}/submit`, {
        method: 'POST',
        body: { attemptId: q.attemptId },
      });
      showQuizResult(result);
    } catch (err) {
      toast(err.message || 'ส่งคำตอบไม่สำเร็จ', 'error');
    }
  }

  function showQuizResult(result) {
    showScreen('screen-grammar-result');
    const wrongCount = result.total - result.score;
    const pct = result.score / result.total;
    // คะแนนเต็ม = Platinum · ผ่าน 70% = Silver · ต่ำกว่านั้น = Mascot (คิด/ให้กำลังใจ) — ไม่มีหน้าตาตลก
    const art = result.perfect ? G.tierBadge('platinum', '', 'tier-xl tier-unlock', 'เหรียญแพลทินัม คะแนนเต็ม')
      : pct >= 0.7 ? G.tierBadge('silver', '', 'tier-xl tier-unlock', 'เหรียญเงิน ผ่านเกณฑ์')
      : G.mascot(pct >= 0.4 ? 'thinking' : 'encouragement', 'mascot-lg');
    const title = result.perfect ? 'สุดยอด! ตอบถูกหมดเลย' : pct >= 0.7 ? 'เก่งมาก!' : pct >= 0.4 ? 'พอใช้ได้' : 'ลองใหม่นะ';
    const modeMeta = MODE_META[result.mode] || { icon: 'file-pen-line', name: result.mode };
    document.getElementById('gr-icon').innerHTML = art;
    document.getElementById('gr-title').textContent = title;
    document.getElementById('gr-score').textContent = `${result.score} / ${result.total}`;
    document.getElementById('gr-correct-num').textContent = result.score;
    document.getElementById('gr-wrong-num').textContent = wrongCount;
    document.getElementById('gr-exp-num').textContent = result.gainedExp;
    let msg = `โหมด: ${modeMeta.name}`;
    if (result.gainedExp > 0) msg += ` · ได้ EXP เพิ่ม ${result.gainedExp} คะแนน!`;
    else if (result.previousBest > 0) msg += ' · ต้องทำได้ดีกว่าสถิติเดิมจึงจะได้ EXP เพิ่ม';
    document.getElementById('gr-message').textContent = msg;

    const reviewWrap = document.getElementById('gr-review');
    reviewWrap.innerHTML = result.results.map((r) => {
      const yourAnswer = r.chosenIndex != null ? r.choices[r.chosenIndex] : '(ไม่ตอบ)';
      const correctAnswer = r.choices[r.correctIndex];
      return `
        <div class="gr-review-item ${r.correct ? 'correct' : 'wrong'}">
          <div class="gr-review-q">${G.mark(r.correct ? 'ok' : 'bad')} ${escapeHtml(r.question)}</div>
          <div class="gr-review-a">
            คำตอบของคุณ: <b>${escapeHtml(yourAnswer)}</b>${r.correct ? '' : `<br>คำตอบที่ถูก: <b>${escapeHtml(correctAnswer)}</b>`}
            <br>${escapeHtml(r.explain)}
          </div>
        </div>
      `;
    }).join('');
    G.iconize(reviewWrap);

    if (result.levelInfo) {
      state.user.exp = result.levelInfo.exp;
      state.user.level = result.levelInfo.level;
      state.user.expIntoLevel = result.levelInfo.expIntoLevel;
      state.user.expForNextLevel = result.levelInfo.expForNextLevel;
      state.user.progressPercent = result.levelInfo.progressPercent;
      renderHud();
      if (result.leveledUp) showLevelUp(result.levelInfo);
    }
  }

  // ---------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------
  // สะพานให้โมดูลแยก (public/js/ranked.js) ใช้ตัวช่วยกลางของแอป — ไม่ต้องรวมโค้ดทั้งหมดไว้ในไฟล์นี้
  function applyLevelInfo(info, leveledUp) {
    if (!info || !state.user || info.exp < (state.user.exp || 0)) return;   // ข้อมูลเก่ากว่าที่มีอยู่ -> ไม่ย้อน
    Object.assign(state.user, { exp: info.exp, level: info.level, expIntoLevel: info.expIntoLevel,
      expForNextLevel: info.expForNextLevel, progressPercent: info.progressPercent });
    renderHud();
    if (leveledUp) setTimeout(() => showLevelUp(info), 1600);   // ให้เห็นผลการแข่งก่อน
    if (window.EQAvatar) window.EQAvatar.checkCoins();   // v1.8.0: แจ้ง "+N Coins" (ยอดจริงจากเซิร์ฟเวอร์)
  }
  /** v1.43.0 (รอบ 7) รางวัลลับปีใหม่: แจ้งเฉพาะผู้เล่นคนนี้แบบเงียบ ๆ (toast เล็ก ไม่มีแบนเนอร์/ประกาศ) + อัปเดตคลังธีม */
  function nyWishGot(w) {
    if (!w || !w.granted) return;
    toast(`ขอบคุณสำหรับคำอวยพรนะ ขอให้ปีใหม่นี้ใจดีกับคุณ — ได้รับธีม${w.themeName || 'ปีใหม่ 2570'}แล้ว เลือกใช้ได้ที่ตั้งค่า › ธีม`, 'success');
    syncThemes().catch(() => {});
  }
  window.EQApp = {
    nyWishGot,
    applyLevelInfo, profileTab, prevHash: () => prevHashSeen, rememberOrigin, goBackFrom,
    api, showScreen, navigateTo, toast, escapeHtml, makeDialog, renderHud, openPlacement, openGrammarList, openVocabCard, speak,
    rtSend, rtKick, get rtConnected() { return Boolean(rt.socket && rt.socket.readyState === 1); },
    rtSetFast, setLeaveGuard: (fn) => { leaveGuard = fn; }, attachFriendButtons, openChat,
    get user() { return state.user; },
    get token() { return state.token; },   // ใช้โหลดไฟล์ที่ต้องยืนยันตัวตน (เช่น รูปสลิปในหน้าผู้ดูแล)
    openDueReview: () => openDueReview(),   // v1.10.0: ทบทวนคำที่ถึงกำหนด (ใช้จากแดชบอร์ด)
    applyTheme, syncThemes, get themeChoice() { return currentThemeChoice(); }, themeState,
  };

  async function boot() {
    versionReady = loadVersion();
    initGoogleAuth(); // ไม่ await — ปุ่ม Google ไม่ควรทำให้หน้าเข้าสู่ระบบช้า
    // มาจากลิงก์ยืนยันอีเมล -> ยืนยันแล้วเข้าสู่ระบบ
    if (await checkVerifyLink()) return;
    // มาจากลิงก์รีเซ็ตรหัสผ่านในอีเมล → แสดงฟอร์มตั้งรหัสใหม่ก่อนเสมอ
    if (await checkResetLink()) return;
    if (!state.token) {
      showAuth();
      return;
    }
    try {
      // v1.25.2 ย้าย token เดิม (localStorage) → httpOnly cookie ครั้งเดียว แล้วลบออกจาก localStorage
      if (state.token !== COOKIE) { await api('/auth/session', { method: 'POST', body: {} }); state.token = COOKIE; flagSet(true); }
      const { user } = await api('/auth/me');
      state.user = user;
      renderHud();
      showApp();
      // ถ้าเปิดมาพร้อมลิงก์เฉพาะหน้า (เช่น #/friends) ให้ไปหน้านั้น ไม่งั้นไปหน้าหลัก
      // v1.10.0: รอให้สคริปต์โมดูลอื่น (premium/work/toeic/c2 ที่โหลดหลัง app.js) ทำงานครบก่อน — ไม่งั้นลิงก์ตรง เช่น #/premium อาจได้หน้าว่าง
      if (document.readyState === 'loading') await new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true }));
      let initialPath = window.location.hash.replace(/^#\/?/, '').split('/')[0];
      if (initialPath === 'review') initialPath = 'learn';   // ลิงก์เก่าของโหมดทบทวน
      if (ROUTES[initialPath] || REMOVED_ROUTES[initialPath] || initialPath === 'world-chat') navigateTo(initialPath);
      else openHome();
      rtConnect();
      loadFriendData();
      refreshChatUnread();
      syncThemes();
      if (window.EQEvent) window.EQEvent.refresh();
    if (window.EQFestival) window.EQFestival.refresh();
    } catch (err) {
      // เน็ตหลุด/เซิร์ฟเวอร์ล่มชั่วคราว (เช่นเปิดแอป PWA ตอนออฟไลน์) ไม่ใช่ token เสีย -> ห้ามออกจากระบบ · บอกสถานะ + ลองใหม่เองเมื่อกลับมาออนไลน์
      if (err && (err.network || err.status >= 500)) { showBootOffline(err); return; }
      state.token = null;
      flagSet(false);
      showAuth();
    }
  }
  function showBootOffline(err) {
    let ov = document.getElementById('boot-offline');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'boot-offline'; ov.className = 'modal-overlay'; ov.setAttribute('role', 'alertdialog'); ov.setAttribute('aria-labelledby', 'boot-offline-t');
      ov.innerHTML = `<div class="modal-card"><h2 id="boot-offline-t">ยังเชื่อมต่อไม่ได้</h2><p class="page-sub" id="boot-offline-msg"></p>
        <p class="page-sub">คุณยังอยู่ในระบบ — ข้อมูลของคุณไม่หาย เมื่อกลับมาออนไลน์แอปจะโหลดต่อให้เอง</p>
        <button class="btn btn-primary" type="button" id="boot-offline-retry">ลองใหม่</button></div>`;
      document.body.appendChild(ov);
      const retry = () => { if (!document.getElementById('boot-offline')) return; ov.remove(); window.removeEventListener('online', retry); boot(); };
      ov.querySelector('#boot-offline-retry').addEventListener('click', retry);
      window.addEventListener('online', retry);
    }
    ov.querySelector('#boot-offline-msg').textContent = (err && err.message) || 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้';
  }

  let versionReady = null;
  let loadedVersion = null;   // เวอร์ชันเกมของหน้าที่เปิดอยู่ (ใช้แยก "อัปเดตเวอร์ชันใหม่" กับ "ปรับปรุงไฟล์ในเวอร์ชันเดิม")
  async function loadVersion() {
    try {
      const res = await fetch(API + '/health');
      const data = await res.json();
      if (data.version) {
        loadedVersion = data.version;
        document.getElementById('version-tag').textContent = `EnglishQuest v${data.version}`;
      }
    } catch (_err) {
      // ไม่ต้องทำอะไรถ้าดึงเวอร์ชันไม่ได้ ไม่ใช่ส่วนสำคัญของแอป
    }
  }

  // ลงทะเบียน Service Worker — ทำให้ติดตั้งเป็นแอปบนหน้าจอโทรศัพท์ได้
  // และเปิดใช้งานได้บ้างตอนออฟไลน์ (ใช้กลยุทธ์ network-first จึงไม่ค้างเวอร์ชันเก่า)
  // + แจ้งเวอร์ชันใหม่: sw.js ถูกประทับ hash ทุก deploy -> เบราว์เซอร์ติดตั้ง SW ใหม่ไว้รอ -> ผู้ใช้กด "อัปเดต"
  // ไฟล์หน้าเว็บเปลี่ยนแต่เลขเวอร์ชันเกมเท่าเดิม (ปรับปรุงภายในแพตช์เดิม) -> ใช้ไฟล์ใหม่เงียบ ๆ ไม่แสดงแถบ "เวอร์ชันใหม่"
  //   (SW เป็น network-first อยู่แล้ว หน้าถัดไปที่เปิดจึงได้ไฟล์ล่าสุดเอง ไม่ต้องรีโหลดกลางเกม)
  let silentSwap = false;
  async function onUpdateReady(worker) {
    if (versionReady) await versionReady.catch(() => {});
    let latest = null;
    try { latest = (await (await fetch(API + '/health', { cache: 'no-store' })).json()).version || null; } catch (_) { /* ออฟไลน์ */ }
    if (latest && loadedVersion && latest === loadedVersion) {
      silentSwap = true;
      worker.postMessage('SKIP_WAITING');
      return;
    }
    showUpdateBar(worker);
  }
  function showUpdateBar(worker) {
    const bar = document.getElementById('update-bar');
    bar.classList.remove('hidden');
    document.getElementById('update-apply').onclick = () => { worker.postMessage('SKIP_WAITING'); };
    document.getElementById('update-later').onclick = () => bar.classList.add('hidden');
  }
  if ('serviceWorker' in navigator) {
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (silentSwap) { silentSwap = false; return; }   // อัปเดตไฟล์ในเวอร์ชันเดิม: ไม่รีโหลด ไม่ขัดจังหวะผู้เล่น
      if (reloading) return;
      reloading = true;
      window.location.reload(); // SW ใหม่เริ่มทำงานแล้ว -> โหลดไฟล์ชุดใหม่ทั้งหมดพร้อมกัน
    });
    window.addEventListener('load', async () => {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js');
        if (reg.waiting && navigator.serviceWorker.controller) onUpdateReady(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const w = reg.installing;
          if (!w) return;
          w.addEventListener('statechange', () => {
            // มี SW เดิมคุมหน้าอยู่ = นี่คือ "อัปเดต" (ไม่ใช่การติดตั้งครั้งแรก)
            if (w.state === 'installed' && navigator.serviceWorker.controller) onUpdateReady(w);
          });
        });
        // แอปที่เปิดค้างไว้นาน: ตรวจเวอร์ชันใหม่ทุก 30 นาที และเมื่อกลับมาที่แท็บ
        setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
      } catch (_) { /* ลงทะเบียนไม่ได้ก็ไม่เป็นไร แอปยังใช้งานได้ปกติ */ }
    });
  }
  // แถบออฟไลน์: บอกผู้ใช้ตรง ๆ แทนการที่ปุ่มต่าง ๆ ล้มเหลวเงียบ ๆ
  function syncOnline() { document.getElementById('offline-bar').classList.toggle('hidden', navigator.onLine); }
  window.addEventListener('online', syncOnline);
  window.addEventListener('offline', syncOnline);
  syncOnline();

  // แจ้งว่าแอปพร้อมแล้ว (ปิดหน้าโหลดของธีมพิเศษ ฯลฯ)
  boot().finally(() => window.dispatchEvent(new Event('eq:ready')));
})();
