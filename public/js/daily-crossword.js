/*
  v1.29.0 Daily Crossword — ปริศนาอักษรไขว้ประจำวัน (แท็บ "ประจำวัน" ในหน้า Crossword · การ์ดบนหน้าแรก)
  - เลือกระดับ A1–A2 / B1–B2 ก่อนเริ่ม · เปิดกลับมาเล่นต่อในระดับเดิม · ด่านใหม่ 00.00 น. เวลาไทย
  - พิมพ์ลงช่อง (public/js/crossword-grid.js) · บันทึกช่องที่กรอกอัตโนมัติ (หน่วง ~0.8 วินาที + ตอนตรวจคำ/ออกจากหน้า)
  - ตรวจคำปัจจุบัน: ขาดกี่ตัว / ผิด (แก้ต่อได้ทันที) / ถูก (ล็อกคำ) · ใบ้เพิ่ม (นิยามอังกฤษ) · เปิด 1 ตัวอักษร
  - จบด่าน: EXP (ครั้งเดียวต่อวัน) · ความหมาย · ประโยคตัวอย่าง · คำที่ใช้ตัวช่วย
  - ข้อความทุกชิ้นผ่าน esc() · ไม่มีเฉลยในหน้าเว็บจนกว่าคำนั้นจะตรวจถูก
*/
(function () {
  'use strict';
  const app = () => window.EQApp;
  const api = (p, o) => app().api(p, o);
  const esc = (x) => String(x === null || x === undefined ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n, cls = 'icon') => (window.EQG && window.EQG.icon ? window.EQG.icon(n, cls) : '');
  const DIR = { across: 'Across · แนวนอน', down: 'Down · แนวตั้ง' };
  const POS_TH = { noun: 'คำนาม', verb: 'คำกริยา', adjective: 'คำคุณศัพท์', adverb: 'คำวิเศษณ์' };
  const thDate = (d) => { try { return new Date(`${d}T12:00:00+07:00`).toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Bangkok' }); } catch (_) { return d; } };

  const S = { host: null, ov: null, v: null, grid: null, sel: null, pending: {}, saveT: null, busy: false, fb: null, ro: null, want: null };

  /* ================================================================ หน้ารวม (เลือกระดับ) */
  async function render(host) {
    S.host = host;
    const want = S.want; S.want = null;
    if (want && want.date) { await play(want.date, want.tier); return; }
    host.innerHTML = `<div class="dcw dcw-loading">${ic('loader-circle', 'icon spin')} กำลังโหลด…</div>`;
    try { S.ov = await api('/daily-crossword'); } catch (e) { host.innerHTML = `<div class="dcw"><p class="cw-error">${esc(e.message)}</p></div>`; return; }
    renderHome();
  }

  function tierCard(t, ov) {
    if (!t.available) {
      return `<div class="dcw-tier is-off"><div class="dcw-tier-top"><b class="dcw-lv">${esc(t.label)}</b><small>${esc(t.levelTh)}</small></div>
        <p class="cw-muted">ยังไม่มีด่านของวันนี้ในระดับนี้</p></div>`;
    }
    const pct = Math.round((t.solved / Math.max(1, t.words)) * 100);
    const label = t.status === 'done' ? 'ดูสรุป' : t.status === 'playing' ? 'เล่นต่อ' : 'เริ่ม';
    const status = t.status === 'done' ? `${ic('circle-check', 'icon icon-sm')} จบแล้ว${t.helped ? ` · ใช้ตัวช่วย ${t.helped} คำ` : ''}`
      : t.status === 'playing' ? `ตรวจถูก ${t.solved}/${t.words} คำ · กรอกแล้ว ${t.filled}/${t.cells} ช่อง` : `${t.words} คำ · ยังไม่เริ่ม`;
    return `<div class="dcw-tier${t.status === 'done' ? ' is-done' : ''}${ov.lastTier === t.tier ? ' is-last' : ''}">
      <div class="dcw-tier-top"><b class="dcw-lv">${esc(t.label)}</b><small>${esc(t.levelTh)}</small>${ov.lastTier === t.tier && t.status !== 'done' ? '<span class="dcw-tag">เล่นล่าสุด</span>' : ''}</div>
      <p class="dcw-theme"><small>ธีม</small> <b>${esc(t.theme.th)}</b> <span>${esc(t.theme.en)}</span></p>
      <div class="dcw-bar" role="progressbar" aria-label="ความคืบหน้า ${esc(t.label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>
      <p class="dcw-status">${status}</p>
      <button class="btn ${t.status === 'done' ? 'btn-secondary' : 'btn-primary'} dcw-go" type="button" data-dcw-tier="${esc(t.tier)}">${ic(t.status === 'done' ? 'list-checks' : 'play', 'icon icon-sm')} ${label}</button>
    </div>`;
  }

  function renderHome() {
    const ov = S.ov;
    S.host.innerHTML = `<div class="dcw">
      <header class="page-hero cw-hero"><div class="page-hero-text"><h1 class="page-title">Daily Crossword</h1>
        <p class="page-sub">ปริศนาอักษรไขว้ประจำวัน · ${esc(thDate(ov.today))}</p></div>
        <div class="page-hero-art">${window.EQG && window.EQG.illo ? window.EQG.illo('crossword') : ''}</div></header>
      ${ov.carry.map((c) => `<div class="cw-resume" role="status">${ic('clock')}<span>ด่าน${esc(c.label)} ของ${esc(thDate(c.date))} (${esc(c.theme.th)}) ยังเล่นไม่จบ — เล่นต่อได้ · EXP คิดเป็นของวันนั้น</span>
        <button class="btn btn-primary" type="button" data-dcw-carry="${esc(c.date)}|${esc(c.tier)}">เล่นต่อ</button></div>`).join('')}
      <p class="dcw-exp">${ov.exp.claimed ? `${ic('circle-check', 'icon icon-sm')} วันนี้รับ EXP จาก Daily Crossword แล้ว — เล่นอีกระดับเพื่อฝึกได้ (ไม่ได้ EXP เพิ่ม)` : `${ic('zap', 'icon icon-sm')} จบด่านแรกของวันรับ <b>${Number(ov.exp.amount)} EXP</b> (ครั้งเดียวต่อวัน)`}</p>
      <div class="dcw-tiers">${ov.tiers.map((t) => tierCard(t, ov)).join('')}</div>
      <ul class="cw-rules dcw-rules">
        <li>${ic('calendar')}<span>ด่านใหม่ทุกวัน 00.00 น. (เวลาไทย) · ทุกคนในระดับเดียวกันได้ผังเดียวกัน</span></li>
        <li>${ic('keyboard')}<span>แตะช่องแล้วพิมพ์ · แตะช่องเดิมตรงจุดตัดเพื่อสลับแนวนอน/แนวตั้ง · คอมพิวเตอร์ใช้ลูกศรและ Backspace ได้</span></li>
        <li>${ic('lightbulb')}<span>ติดตรงไหนกด "ใบ้เพิ่ม" (นิยามภาษาอังกฤษ) หรือ "เปิด 1 ตัว" — จบแล้วจะบอกว่าคำไหนใช้ตัวช่วย</span></li>
      </ul>
    </div>`;
    S.host.querySelectorAll('[data-dcw-tier]').forEach((b) => b.addEventListener('click', () => play(ov.today, b.dataset.dcwTier)));
    S.host.querySelectorAll('[data-dcw-carry]').forEach((b) => b.addEventListener('click', () => { const [d, t] = b.dataset.dcwCarry.split('|'); play(d, t); }));
  }

  /* ================================================================ เล่น */
  async function play(date, tier) {
    flush();
    S.host.innerHTML = `<div class="dcw dcw-loading">${ic('loader-circle', 'icon spin')} กำลังเปิดด่าน…</div>`;
    try { S.v = await api(`/daily-crossword/${encodeURIComponent(date)}/${encodeURIComponent(tier)}`); } catch (e) {
      app().toast(e.message, 'error'); S.v = null; await render(S.host); return;
    }
    S.pending = {}; S.fb = null; S.sel = null;
    if (S.v.progress.completed) { summary(); return; }
    renderPlay();
  }

  const wordBy = (i) => S.v.words.find((w) => w.idx === i);
  function renderPlay() {
    const v = S.v;
    const solved = v.progress.solved.length;
    S.host.innerHTML = `<div class="dcw dcw-play">
      <div class="cw-bar">
        <button class="game-exit gl-back" type="button" data-dcw="home" aria-label="กลับไปเลือกระดับ">${ic('arrow-left', 'icon icon-sm')}</button>
        <span class="cw-chip cw-chip-code">${esc(v.label)}</span>
        <span class="cw-chip dcw-theme-chip">${esc(v.theme.th)} · ${esc(v.theme.en)}</span>
        <span class="cw-chip cw-prog" aria-live="polite"><b data-dcw="solved">${solved}</b>/${v.words.length} คำ</span>
      </div>
      ${v.isToday ? '' : `<p class="dcw-note">${ic('clock', 'icon icon-sm')} ด่านของ${esc(thDate(v.date))} — เล่นต่อจนจบได้ · EXP คิดเป็นของวันนั้น</p>`}
      <div class="cwp">
        <div class="cwp-gridwrap"><div class="cwp-grid" data-dcw="grid"></div></div>
        <div class="cwp-list" data-dcw="list">${listHtml()}</div>
        <div class="cwp-panel" data-dcw="panel">
          <div class="cwp-clue" data-dcw="clue"></div>
          <div class="cwp-actions">
            <button class="btn btn-primary" type="button" data-dcw="check">${ic('check', 'icon icon-sm')} ตรวจคำ</button>
            <button class="btn btn-secondary" type="button" data-dcw="extra">${ic('lightbulb', 'icon icon-sm')} ใบ้เพิ่ม</button>
            <button class="btn btn-secondary" type="button" data-dcw="letter">${ic('eye', 'icon icon-sm')} เปิด 1 ตัว</button>
          </div>
          <p class="cwp-fb" data-dcw="fb" aria-live="polite"></p>
          <div class="cwp-kb" data-dcw="kb"></div>
        </div>
      </div>
    </div>`;
    const q = (s) => S.host.querySelector(s);
    q('[data-dcw="home"]').addEventListener('click', () => { flush(); render(S.host); });
    q('[data-dcw="check"]').addEventListener('click', check);
    q('[data-dcw="extra"]').addEventListener('click', () => hint('extra'));
    q('[data-dcw="letter"]').addEventListener('click', () => hint('letter'));
    bindList();
    if (S.grid) S.grid.destroy();
    S.grid = window.EQCWGrid.mount(q('[data-dcw="grid"]'), {
      rows: v.rows, cols: v.cols, words: v.words, letters: v.progress.cells, locked: v.progress.locked,
      label: `ตาราง Daily Crossword ${v.rows} แถว ${v.cols} คอลัมน์`,
      cellClass: (k) => cellClass(k),
      onChange: (k, ch) => { S.pending[k] = ch; scheduleSave(); if (S.fb && S.fb.kind === 'bad') setFb(null); },
      onSelect: (w) => { S.sel = w.idx; renderClue(); markList(); },
      onEnter: () => check(),
    });
    if (window.EQCWGrid.touchy()) window.EQCWGrid.keyboard(q('[data-dcw="kb"]'), S.grid);
    const first = v.words.find((w) => !v.progress.solved.includes(w.idx)) || v.words[0];
    S.grid.select(S.sel !== null && wordBy(S.sel) ? S.sel : first.idx, { scroll: false });
    fit();
  }
  function cellClass(k) {
    const v = S.v; const ok = new Set();
    v.words.forEach((w) => { if (v.progress.solved.includes(w.idx)) window.EQCWGrid.cellsOfWord(w).forEach((x) => ok.add(x)); });
    if (ok.has(k)) return 'is-ok';
    if ((v.progress.locked || []).includes(k)) return 'is-hint';
    return '';
  }
  function listHtml() {
    const v = S.v;
    return `<h2 class="cw-h">คำใบ้</h2>${['across', 'down'].map((d) => `<h3 class="cw-dir">${DIR[d]}</h3><ol class="cw-clue-list">${v.words.filter((w) => w.dir === d).map((w) => `
      <li><button type="button" class="cw-clue${w.solved ? ' is-solved' : ''}" data-dcw-w="${w.idx}"><b class="cw-num">${w.num}</b>
        <span class="cw-clue-body"><span class="cw-th">${esc(w.th)}</span><small class="cw-meta">${w.len} ตัว${w.pos ? ` · ${esc(POS_TH[w.pos] || w.pos)}` : ''}${w.helped ? ` · ${ic('lightbulb', 'icon icon-xs')} ใช้ตัวช่วย` : ''}</small>
        ${w.solved ? `<span class="cw-solved"><b class="cw-word">${esc(String(w.answer || '').toUpperCase())}</b> ${ic('circle-check', 'icon icon-xs')}</span>` : ''}</span></button></li>`).join('')}</ol>`).join('')}`;
  }
  function bindList() {
    S.host.querySelectorAll('[data-dcw-w]').forEach((b) => b.addEventListener('click', () => {
      S.grid.select(Number(b.dataset.dcwW));
      if (window.innerWidth < 1024) { const g = S.host.querySelector('.cwp-gridwrap'); if (g) g.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    }));
    markList();
  }
  function markList() { S.host.querySelectorAll('[data-dcw-w]').forEach((b) => { const on = Number(b.dataset.dcwW) === S.sel; b.classList.toggle('is-sel', on); b.setAttribute('aria-pressed', String(on)); }); }
  function renderClue() {
    const w = wordBy(S.sel); const el = S.host.querySelector('[data-dcw="clue"]'); if (!w || !el) return;
    const h = S.v.progress.hints[w.idx] || {};
    el.innerHTML = `<div class="cwp-clue-head"><b>${w.num} ${w.dir === 'across' ? 'Across' : 'Down'}</b> <small>${w.dir === 'across' ? 'แนวนอน' : 'แนวตั้ง'} · ${w.len} ตัวอักษร${w.pos ? ` · ${esc(POS_TH[w.pos] || w.pos)}` : ''}</small>
        ${w.solved ? `<span class="dcw-ok">${ic('circle-check', 'icon icon-xs')} ถูกแล้ว</span>` : w.helped ? `<span class="dcw-helped">${ic('lightbulb', 'icon icon-xs')} ใช้ตัวช่วย</span>` : ''}</div>
      <p class="cwp-clue-th">${esc(w.th)}</p>
      ${w.en ? `<p class="cwp-clue-en"><small>ใบ้เพิ่ม:</small> ${esc(w.en)}</p>` : ''}`;
    const q = (s) => S.host.querySelector(s);
    q('[data-dcw="check"]').disabled = w.solved;
    q('[data-dcw="extra"]').disabled = w.solved || Boolean(h.extra);
    q('[data-dcw="letter"]').disabled = w.solved;
    setFb(S.fb && S.fb.idx === w.idx ? S.fb : null);
  }
  function setFb(f) {
    S.fb = f; const el = S.host.querySelector('[data-dcw="fb"]'); if (!el) return;
    el.textContent = f ? f.msg : ''; el.className = `cwp-fb${f && f.kind ? ` is-${f.kind}` : ''}`;
  }
  /* ขนาดช่องพอดีจอ: กว้าง = คอลัมน์ตาราง · สูง = จอ − หัว − แผงคำใบ้/แป้นพิมพ์ (มือถือ) */
  function fit() {
    const wrap = S.host.querySelector('.cwp-gridwrap'); const board = S.host.querySelector('.cwg-board'); const panel = S.host.querySelector('.cwp-panel');
    if (!wrap || !board) return;
    const apply = () => {
      const w = wrap.clientWidth; if (!w) return;
      const desk = window.innerWidth >= 1024;
      const used = desk ? 150 : 64 + 71 + (panel ? panel.offsetHeight : 260) + 70;
      const h = Math.max(200, window.innerHeight - used);
      const gap = 3; const cols = S.v.cols; const rows = S.v.rows;
      const size = Math.floor(Math.min(desk ? 54 : 46, (w - gap * (cols - 1)) / cols, (h - gap * (rows - 1)) / rows));
      board.style.setProperty('--cell', `${Math.max(26, size)}px`);
      S.host.style.setProperty('--cwp-panel-h', `${panel ? panel.offsetHeight : 0}px`);
    };
    apply();
    if (S.ro) S.ro.disconnect();
    if (window.ResizeObserver) { S.ro = new ResizeObserver(apply); S.ro.observe(wrap); }
  }

  /* บันทึกช่องที่กรอก */
  function scheduleSave() { clearTimeout(S.saveT); S.saveT = setTimeout(save, 800); }
  async function save() {
    clearTimeout(S.saveT); S.saveT = null;
    const cells = S.pending; if (!S.v || !Object.keys(cells).length) return;
    S.pending = {};
    try { await api(`/daily-crossword/${S.v.date}/${S.v.tier}/cells`, { method: 'PUT', body: { cells } }); }
    catch (e) { S.pending = { ...cells, ...S.pending }; if (e.status !== 409 && e.status !== 410) scheduleSave(); }
  }
  /** ออกจากหน้า/ปิดแท็บ: ส่งที่ค้างทันที (keepalive) */
  function flush() {
    clearTimeout(S.saveT); S.saveT = null;
    const cells = S.pending; if (!S.v || !Object.keys(cells).length) return;
    S.pending = {};
    const headers = { 'Content-Type': 'application/json', 'X-EQ-CSRF': '1' };
    const t = app() && app().token; if (typeof t === 'string' && t.split('.').length === 3) headers.Authorization = `Bearer ${t}`;
    try { fetch(`/api/daily-crossword/${S.v.date}/${S.v.tier}/cells`, { method: 'PUT', headers, body: JSON.stringify({ cells }), credentials: 'same-origin', keepalive: true }); } catch (_) { /* - */ }
  }
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('eq:screen', (e) => { if (e.detail && e.detail.id !== 'screen-crossword') { flush(); if (S.grid) S.grid.destroy(); } });

  function applyView(nv) {
    S.v = nv;
    S.grid.setState({ letters: { ...nv.progress.cells, ...S.pending }, locked: nv.progress.locked });
    const list = S.host.querySelector('[data-dcw="list"]'); if (list) { list.innerHTML = listHtml(); bindList(); }
    const s = S.host.querySelector('[data-dcw="solved"]'); if (s) s.textContent = nv.progress.solved.length;
    renderClue();
  }
  function shake() {
    const keys = new Set(S.grid.wordCells(S.sel));
    S.host.querySelectorAll('.cwg-cell').forEach((b) => { if (keys.has(b.dataset.k)) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); } });
  }
  async function check() {
    const w = wordBy(S.sel); if (!w || w.solved || S.busy) return;
    const letters = S.grid.letters(); const keys = S.grid.wordCells(w.idx);
    const cells = { ...S.pending }; keys.forEach((k) => { cells[k] = letters[k] || ''; });
    const missing = keys.filter((k) => !letters[k]).length;
    if (missing) { setFb({ idx: w.idx, kind: 'warn', msg: `ยังขาดอีก ${missing} ตัว (คำนี้มี ${w.len} ตัวอักษร)` }); return; }
    S.busy = true; clearTimeout(S.saveT); S.pending = {};
    try {
      const r = await api(`/daily-crossword/${S.v.date}/${S.v.tier}/check`, { method: 'POST', body: { idx: w.idx, cells } });
      if (r.result === 'incomplete') { applyView(r.view); setFb({ idx: w.idx, kind: 'warn', msg: `ยังขาดอีก ${r.missing} ตัว` }); return; }
      if (r.result === 'wrong') {
        applyView(r.view); setFb({ idx: w.idx, kind: 'bad', msg: 'ยังไม่ถูก — แก้ตัวอักษรแล้วกดตรวจใหม่ได้เลย' }); shake();
        S.grid.select(w.idx, { cell: keys.find((k) => !r.view.progress.locked.includes(k)), scroll: false });
        return;
      }
      if (r.result === 'done' || r.finished) {
        S.v = r.view;
        if (r.exp && r.exp.gained > 0 && app().applyLevelInfo) app().applyLevelInfo(r.exp.levelInfo, r.exp.leveledUp);
        summary(r.exp); return;
      }
      applyView(r.view);
      setFb({ idx: w.idx, kind: 'ok', msg: `ถูกต้อง! ${String(r.word.answer).toUpperCase()}` });
      const next = S.v.words.find((x) => !x.solved && x.idx > w.idx) || S.v.words.find((x) => !x.solved);
      if (next) { S.fb = null; S.grid.select(next.idx); setFb({ idx: next.idx, kind: 'ok', msg: `ถูกต้อง! ${String(r.word.answer).toUpperCase()} — ไปข้อ ${next.num} ${next.dir === 'across' ? 'Across' : 'Down'}` }); }
    } catch (e) {
      Object.assign(S.pending, cells);
      setFb({ idx: w.idx, kind: 'bad', msg: e.message });
    } finally { S.busy = false; }
  }
  async function hint(kind) {
    const w = wordBy(S.sel); if (!w || w.solved || S.busy) return;
    S.busy = true; await save();
    try {
      const r = await api(`/daily-crossword/${S.v.date}/${S.v.tier}/hint`, { method: 'POST', body: { idx: w.idx, kind } });
      applyView(r.view);
      setFb({ idx: w.idx, kind: 'info', msg: kind === 'extra' ? 'เปิดคำใบ้เสริมแล้ว (นับว่าใช้ตัวช่วย)' : `เปิดตัวอักษรที่ ${r.pos + 1} แล้ว (นับว่าใช้ตัวช่วย)` });
    } catch (e) { setFb({ idx: w.idx, kind: 'bad', msg: e.message }); } finally { S.busy = false; }
  }

  /* ================================================================ สรุป */
  function highlight(sentence, word) {
    const s = esc(sentence); const stem = esc(word.slice(0, Math.max(3, word.length - 2)));
    return s.replace(new RegExp(`\\b(${stem}[a-z]*)`, 'i'), '<mark>$1</mark>');
  }
  function summary(exp) {
    if (S.grid) { S.grid.destroy(); S.grid = null; }
    const v = S.v; const helped = v.words.filter((w) => w.helped);
    const e = exp || {};
    const expLine = e.gained > 0 ? `<p class="dcw-exp-big">${ic('zap')} +${Number(e.gained)} EXP</p>`
      : v.progress.completed && v.exp && v.exp.gained > 0 ? `<p class="dcw-exp-big">${ic('zap')} +${Number(v.exp.gained)} EXP</p>`
        : `<p class="cw-muted">${v.exp && v.exp.claimed ? `วันที่ ${esc(thDate(v.date))} รับ EXP จากด่านแรกไปแล้ว — ด่านนี้ไม่ได้ EXP เพิ่ม (ได้ครั้งเดียวต่อวัน)` : 'ด่านนี้ไม่ได้ EXP'}</p>`;
    const other = S.ov && S.ov.tiers ? S.ov.tiers.find((t) => t.tier !== v.tier && t.available && t.status !== 'done') : null;
    S.host.innerHTML = `<div class="dcw dcw-sum">
      <div class="cw-bar"><button class="game-exit gl-back" type="button" data-dcw="home" aria-label="กลับไปเลือกระดับ">${ic('arrow-left', 'icon icon-sm')}</button>
        <span class="cw-chip cw-chip-code">${esc(v.label)}</span><span class="cw-chip">${esc(v.theme.th)} · ${esc(v.theme.en)}</span></div>
      <section class="cw-card cw-finish dcw-fin">
        <h1 class="page-title" tabindex="-1" id="dcw-sum-h">${ic('trophy')} จบด่านแล้ว!</h1>
        ${expLine}
        <ul class="dcw-stats">
          <li><b>${v.words.length}</b><small>คำ</small></li>
          <li><b>${v.words.length - helped.length}</b><small>ไขเองไม่ใช้ตัวช่วย</small></li>
          <li><b>${helped.length}</b><small>ใช้ตัวช่วย</small></li>
          <li><b>${Number(v.progress.wrong)}</b><small>ตรวจแล้วผิด</small></li>
        </ul>
        <div class="cw-fin-act">
          ${other ? `<button class="btn btn-primary" type="button" data-dcw-other="${esc(other.tier)}">${ic('play', 'icon icon-sm')} ลองระดับ ${esc(other.label)}</button>` : ''}
          <button class="btn btn-secondary" type="button" data-dcw="home2">กลับหน้า Daily Crossword</button>
        </div>
      </section>
      <section class="cw-card"><h2 class="cw-h">${ic('book-open')} คำศัพท์ในด่านนี้</h2>
        <ul class="dcw-words">${v.words.map((w) => {
          const h = (v.progress.hints || {})[w.idx] || {};
          const tags = [h.extra ? 'ใช้ใบ้เพิ่ม' : '', h.letters && h.letters.length ? `เปิดตัวอักษร ${h.letters.length} ตัว` : ''].filter(Boolean);
          return `<li class="${tags.length ? 'is-helped' : ''}">
            <div class="dcw-w-top"><b class="dcw-w">${esc(String(w.answer).toUpperCase())}</b> <small>${w.num} ${w.dir === 'across' ? 'Across' : 'Down'}${w.pos ? ` · ${esc(POS_TH[w.pos] || w.pos)}` : ''}</small>
              ${tags.length ? `<span class="dcw-helped">${ic('lightbulb', 'icon icon-xs')} ${esc(tags.join(' · '))}</span>` : `<span class="dcw-ok">${ic('circle-check', 'icon icon-xs')} ไขเอง</span>`}</div>
            <p class="dcw-w-th">${esc(w.th)}</p>
            <p class="dcw-w-en">${esc(w.en || '')}</p>
            ${w.example ? `<p class="dcw-w-ex">${highlight(w.example, w.answer)}${w.exampleTh ? `<br><small>${esc(w.exampleTh)}</small>` : ''}</p>` : ''}
          </li>`;
        }).join('')}</ul></section>
    </div>`;
    const q = (s) => S.host.querySelector(s);
    q('[data-dcw="home"]').addEventListener('click', () => render(S.host));
    q('[data-dcw="home2"]').addEventListener('click', () => render(S.host));
    const ot = S.host.querySelector('[data-dcw-other]'); if (ot) ot.addEventListener('click', () => play(S.ov.today, ot.dataset.dcwOther));
    const h = q('#dcw-sum-h'); if (h) h.focus({ preventScroll: false });
    if (e.gained > 0) app().toast(`จบ Daily Crossword! +${Number(e.gained)} EXP`, 'success');
  }

  /* ================================================================ การ์ดบนหน้าแรก (ล็อบบี้ · กิจกรรม) */
  async function homeCard() {
    const slot = document.getElementById('home-dcw-slot'); if (!slot) return;
    let ov;
    try { ov = await api('/daily-crossword'); } catch (_) { slot.innerHTML = ''; return; }
    S.ov = ov;
    const av = ov.tiers.filter((t) => t.available);
    if (!av.length) { slot.innerHTML = ''; return; }
    const playing = av.find((t) => t.status === 'playing' && t.tier === ov.lastTier) || av.find((t) => t.status === 'playing');
    const allDone = av.every((t) => t.status === 'done'); const anyDone = av.some((t) => t.status === 'done');
    const go = playing ? 'เล่นต่อ' : allDone ? 'ดูสรุป' : anyDone ? 'ลองอีกระดับ' : 'เริ่ม';
    slot.innerHTML = `<button type="button" class="dcw-home" data-dcw-home aria-label="Daily Crossword — ${go}">
      <span class="dcw-home-art">${ic('grid-3x3', 'icon icon-lg')}</span>
      <span class="dcw-home-body"><span class="dcw-kicker">DAILY CROSSWORD</span><b>ปริศนาอักษรไขว้ประจำวัน</b>
        <span class="dcw-home-tiers">${av.map((t) => `<span class="dcw-home-t${t.status === 'done' ? ' is-done' : ''}"><b>${esc(t.label)}</b> ${esc(t.theme.th)} <i>${t.status === 'done' ? 'จบแล้ว' : t.status === 'playing' ? `${t.solved}/${t.words}` : `${t.words} คำ`}</i></span>`).join('')}</span>
        <small class="dcw-home-exp">${ov.exp.claimed ? 'วันนี้รับ EXP แล้ว' : `จบด่านแรกของวัน +${Number(ov.exp.amount)} EXP`}</small></span>
      <span class="dcw-home-go">${ic(allDone ? 'circle-check' : 'play', 'icon icon-sm')}<span>${go}</span></span></button>`;
    slot.querySelector('[data-dcw-home]').addEventListener('click', () => {
      S.want = playing ? { date: ov.today, tier: playing.tier } : null;
      if (window.EQCrossword) window.EQCrossword.openTab('daily'); else app().navigateTo('crossword');
    });
  }
  window.addEventListener('eq:screen', (e) => { if (e.detail && e.detail.id === 'screen-home') homeCard(); });

  window.EQDaily = { render, homeCard, flush, _state: S };
}());
