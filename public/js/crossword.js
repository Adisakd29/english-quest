/*
  v1.29.0 หน้า Crossword (#/crossword) — 2 แท็บ: "ประจำวัน" (public/js/daily-crossword.js) · "เล่นกับเพื่อน" (ไฟล์นี้)
  เล่นกับเพื่อน — ช่วยกันไขกระดานเดียว
  - ล็อบบี้: สร้างห้อง (เลือกระดับ A1–C1) · เข้าด้วยรหัสห้อง · คำเชิญจากเพื่อน · กระดานล่าสุด
  - ห้อง: พิมพ์ลงช่องบนตาราง (public/js/crossword-grid.js · แป้นพิมพ์จริง/แป้นบนจอ) + คำใบ้ Across/Down · กด "ส่งคำ" → เซิร์ฟเวอร์ตรวจ
  - ตัวอักษรที่พิมพ์ค้างไว้ (ยังไม่ส่ง) อยู่ในเครื่องนี้เท่านั้น · คำที่เพื่อนไขแล้วล็อกในตาราง
  - อัปเดตสด: WebSocket cw:update (มีแค่ version) → ดึงสถานะใหม่ · สำรองด้วย Polling ทุก 5 วินาที
  - หน้าเว็บไม่มีคำตอบของคำที่ยังไม่ไข · ข้อความจากผู้เล่น/คลังคำทุกชิ้นผ่าน esc()
*/
(function () {
  'use strict';
  const app = () => window.EQApp;
  const api = (p, o) => app().api(p, o);
  const esc = (x) => String(x === null || x === undefined ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n, cls = 'icon') => (window.EQG && window.EQG.icon ? window.EQG.icon(n, cls) : '');
  const avatar = (id, img, cls) => (window.EQG && window.EQG.avatar ? window.EQG.avatar(id, img, cls) : '');
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* - */ } };
  const LEVEL_TH = { A1: 'เริ่มต้น', A2: 'พื้นฐาน', B1: 'กลาง', B2: 'กลาง-สูง', C1: 'สูง' };
  const DIR_TH = { across: 'แนวนอน', down: 'แนวตั้ง' };
  const POS_TH = { noun: 'คำนาม', verb: 'คำกริยา', adjective: 'คำคุณศัพท์', adverb: 'คำวิเศษณ์', preposition: 'บุพบท', pronoun: 'สรรพนาม', conjunction: 'คำสันธาน', determiner: 'ตัวกำหนด', exclamation: 'คำอุทาน' };

  const S = { root: null, tab: lsGet('eq_cw_tab') === 'friends' ? 'friends' : 'daily', drafts: {}, grid: null, host: null, mode: 'lobby', ov: null, v: null, sel: null, draft: '', poll: null, busy: false, showEn: lsGet('eq_cw_en') === '1', level: lsGet('eq_cw_level') || 'A2', ro: null, open: false, loading: false };

  /* ================================================================ เปิดหน้า */
  function shell() {
    S.root = document.getElementById('screen-crossword-root');
    if (!S.root) return false;
    if (!S.root.querySelector('.cw-shell')) {
      S.root.innerHTML = `<div class="cw-shell">
        <div class="cw-top"><button class="game-exit gl-back" type="button" data-cw="back">${ic('arrow-left', 'icon icon-sm')} เล่น</button>
        <div class="vd-seg cw-tabs" role="tablist" aria-label="โหมด Crossword">
          <button class="vd-seg-btn" type="button" role="tab" data-cw-tab="daily" id="cw-tab-daily" aria-controls="cw-body">${ic('calendar', 'icon icon-sm')} ประจำวัน</button>
          <button class="vd-seg-btn" type="button" role="tab" data-cw-tab="friends" id="cw-tab-friends" aria-controls="cw-body">${ic('users', 'icon icon-sm')} เล่นกับเพื่อน</button>
        </div></div>
        <div id="cw-body" role="tabpanel"></div></div>`;
      S.root.querySelector('[data-cw="back"]').addEventListener('click', () => app().navigateTo('play'));
      S.root.querySelectorAll('[data-cw-tab]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.cwTab !== S.tab) openTab(b.dataset.cwTab); }));
    }
    S.host = S.root.querySelector('#cw-body');
    S.root.querySelectorAll('[data-cw-tab]').forEach((b) => { const on = b.dataset.cwTab === S.tab; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    S.host.setAttribute('aria-labelledby', `cw-tab-${S.tab}`);
    return true;
  }
  /** เปิดแท็บ (ใช้จากการ์ดหน้าแรก/คำเชิญด้วย) */
  async function openTab(tab, code = null) {
    S.tab = tab === 'friends' ? 'friends' : 'daily'; lsSet('eq_cw_tab', S.tab);
    if (!onScreen()) { S.pendingTab = S.tab; if (code) S.pendingJoin = code; app().navigateTo('crossword'); return; }
    await open(code);
  }
  async function open(code) {
    if (!document.getElementById('screen-crossword-root')) return;
    app().showScreen('screen-crossword');
    if (code) S.tab = 'friends';
    if (!shell()) return;
    S.open = true;
    if (S.tab === 'daily') { stopPoll(); if (S.grid) { S.grid.destroy(); S.grid = null; } if (window.EQDaily) await window.EQDaily.render(S.host); return; }
    if (code) { await enter(code); return; }
    if (S.v && S.v.status === 'playing') { await refresh(); if (S.v) { renderRoom(); startPoll(); return; } }
    await lobby();
  }
  function close() { S.open = false; stopPoll(); }

  /* ================================================================ ล็อบบี้ */
  async function lobby() {
    S.mode = 'lobby'; S.v = null; S.sel = null; S.drafts = {}; stopPoll(); if (S.grid) { S.grid.destroy(); S.grid = null; }
    S.host.innerHTML = `<div class="cw cw-loading">${ic('loader-circle', 'icon spin')} กำลังโหลด…</div>`;
    try { S.ov = await api('/crossword'); } catch (e) { S.host.innerHTML = `<div class="cw"><p class="cw-error">${esc(e.message)}</p><button class="btn btn-secondary" type="button" data-cw="retry">ลองใหม่</button></div>`; bindRetry(); return; }
    renderLobby();
  }
  function bindRetry() { const b = S.host.querySelector('[data-cw="retry"]'); if (b) b.addEventListener('click', () => lobby()); }

  function renderLobby() {
    const o = S.ov; const L = o.limits;
    const lv = o.levels.includes(S.level) ? S.level : 'A2';
    S.host.innerHTML = `<div class="cw">
      <header class="page-hero cw-hero"><div class="page-hero-text"><h1 class="page-title">Crossword เล่นกับเพื่อน</h1>
        <p class="page-sub">ช่วยกันไขอักษรไขว้กระดานเดียวกัน 2–${L.maxMembers} คน · ใครตอบคำไหนได้ก่อน ทุกคนเห็นทันที</p></div>
        <div class="page-hero-art">${window.EQG && window.EQG.illo ? window.EQG.illo('crossword') : ''}</div></header>
      ${o.active ? `<div class="cw-resume" role="status">${ic('grid-3x3')}<span>คุณมีกระดานที่ยังเล่นค้างอยู่ · ห้อง <b>${esc(o.active.code)}</b> (${esc(o.active.level)})</span>
        <button class="btn btn-primary" type="button" data-cw-join="${esc(o.active.code)}">เล่นต่อ</button></div>` : ''}
      ${o.invites.length ? `<section class="cw-card cw-invites" aria-labelledby="cw-inv-h"><h2 class="cw-h" id="cw-inv-h">${ic('mail')} คำเชิญจากเพื่อน</h2><ul class="cw-list">
        ${o.invites.map((x) => `<li><span class="cw-li-main"><b>${esc(x.from.name)}</b> ชวนไขกระดาน ${esc(x.level)} <small>· ในห้อง ${Number(x.members)}/${L.maxMembers} คน</small></span>
          <button class="btn btn-primary btn-sm" type="button" data-cw-join="${esc(x.code)}">เข้าร่วม</button></li>`).join('')}</ul></section>` : ''}
      <div class="cw-cols">
        <section class="cw-card" aria-labelledby="cw-new-h"><h2 class="cw-h" id="cw-new-h">${ic('plus')} สร้างห้องใหม่</h2>
          <p class="cw-muted">เลือกระดับคำศัพท์ (CEFR) — คำตอบและคำใบ้มาจากคลังศัพท์ของแอป</p>
          <div class="cw-levels" role="radiogroup" aria-label="ระดับคำศัพท์">
            ${o.levels.map((x) => `<button type="button" role="radio" aria-checked="${x === lv}" class="cw-lv${x === lv ? ' is-on' : ''}" data-cw-lv="${x}"><b>${x}</b><small>${LEVEL_TH[x] || ''}</small></button>`).join('')}
          </div>
          <button class="btn btn-primary btn-lg cw-create" type="button" data-cw="create">${ic('grid-3x3')} สร้างกระดานแล้วชวนเพื่อน</button>
        </section>
        <section class="cw-card" aria-labelledby="cw-join-h"><h2 class="cw-h" id="cw-join-h">${ic('log-in')} เข้าห้องด้วยรหัส</h2>
          <form class="cw-joinform" data-cw="joinform" autocomplete="off">
            <label class="sr-only" for="cw-code">รหัสห้อง 6 ตัว</label>
            <input id="cw-code" class="cw-code-input" maxlength="6" inputmode="text" autocapitalize="characters" spellcheck="false" placeholder="รหัสห้อง เช่น K7M2QX" />
            <button class="btn btn-secondary" type="submit">เข้าห้อง</button>
          </form>
          <ul class="cw-rules">
            <li>${ic('zap')}<span>ตอบถูกคำละ <b>${L.expWord} EXP</b> (คำที่เปิดคำใบ้ได้ครึ่งเดียว)</span></li>
            <li>${ic('trophy')}<span>ไขครบกระดาน โบนัส <b>${L.expFinish} EXP</b> ทุกคนที่ช่วยไขได้</span></li>
            <li>${ic('lightbulb')}<span>คำใบ้ทั้งห้อง ${L.hints} ครั้งต่อกระดาน (เปิดตัวอักษร 1 ตัว)</span></li>
            <li>${ic('gauge')}<span>วันนี้ได้จาก Crossword แล้ว <b>${Number(o.expToday)}/${L.dailyCap} EXP</b></span></li>
          </ul>
        </section>
      </div>
      ${o.recent.length ? `<section class="cw-card" aria-labelledby="cw-rec-h"><h2 class="cw-h" id="cw-rec-h">${ic('history')} กระดานล่าสุด</h2><ul class="cw-list">
        ${o.recent.map((x) => `<li><span class="cw-li-main"><b>${esc(x.level)}</b> · ${x.status === 'finished' ? 'ไขครบ' : 'ยังไม่ครบ'} ${Number(x.solved)}/${Number(x.total)} คำ <small>· คุณไขได้ ${Number(x.mine)} คำ</small></span>
          <small class="cw-muted">${esc(new Date(x.at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' }))}</small></li>`).join('')}</ul></section>` : ''}
    </div>`;
    const q = (s) => S.host.querySelector(s);
    S.host.querySelectorAll('[data-cw-lv]').forEach((b) => b.addEventListener('click', () => { S.level = b.dataset.cwLv; lsSet('eq_cw_level', S.level); renderLobby(); }));
    q('[data-cw="create"]').addEventListener('click', (e) => create(e.currentTarget));
    S.host.querySelectorAll('[data-cw-join]').forEach((b) => b.addEventListener('click', () => enter(b.dataset.cwJoin, b)));
    q('[data-cw="joinform"]').addEventListener('submit', (e) => {
      e.preventDefault(); const c = q('#cw-code').value.trim().toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(c)) { app().toast('รหัสห้องมี 6 ตัว (ตัวอักษร/ตัวเลข)', 'error'); return; }
      enter(c, e.submitter || null);
    });
    const ci = q('#cw-code'); ci.addEventListener('input', () => { ci.value = ci.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); });
  }

  async function create(btn) {
    if (S.busy) return; S.busy = true; if (btn) btn.disabled = true;
    try { S.v = await api('/crossword/rooms', { method: 'POST', body: { level: S.level } }); afterEnter(); }
    catch (e) { app().toast(e.message, 'error'); } finally { S.busy = false; if (btn) btn.disabled = false; }
  }
  async function enter(code, btn) {
    if (S.busy) return; S.busy = true; if (btn) btn.disabled = true;
    try { S.v = await api('/crossword/rooms/join', { method: 'POST', body: { code } }); afterEnter(); }
    catch (e) { app().toast(e.message, 'error'); if (S.mode !== 'lobby' || !S.ov) await lobby(); } finally { S.busy = false; if (btn) btn.disabled = false; }
  }
  function afterEnter() {
    S.mode = 'room'; S.sel = null; S.drafts = {}; S.tab = 'friends'; lsSet('eq_cw_tab', 'friends');
    if (location.hash !== '#/crossword') { try { history.replaceState(null, '', '#/crossword'); } catch (_) { /* - */ } }
    if (!S.open || !onScreen()) { app().navigateTo('crossword'); return; }
    renderRoom(); startPoll();
  }

  /* ================================================================ ห้อง */
  const wordById = (i) => (S.v ? S.v.words.find((w) => w.idx === i) : null);
  const cellsOfWord = (w) => Array.from({ length: w.len }, (_, k) => [w.row + (w.dir === 'down' ? k : 0), w.col + (w.dir === 'across' ? k : 0)]);
  function firstOpen() { const w = S.v.words.find((x) => !x.solved); return w ? w.idx : (S.v.words[0] ? S.v.words[0].idx : null); }
  function memberColor(id) { const m = S.v.members.find((x) => x.id === id); return m ? m.color : null; }

  function renderRoom() {
    const v = S.v; if (!v) return;
    if (S.sel === null || !wordById(S.sel) || (wordById(S.sel).solved && v.status === 'playing' && !S.keepSel)) S.sel = firstOpen();
    S.keepSel = false; S.shown = v.version;
    const done = v.status !== 'playing';
    // ตัวอักษรที่รู้แล้ว (ไขแล้ว/คำใบ้) ทับตัวที่พิมพ์ค้างไว้
    Object.keys(v.letters).forEach((k) => { delete S.drafts[k]; });
    S.host.innerHTML = `<div class="cw cw-room${done ? ' is-done' : ''}">
      <div class="cw-bar">
        <button class="game-exit gl-back" type="button" data-cw="tolobby" aria-label="กลับล็อบบี้ เล่นกับเพื่อน">${ic('arrow-left', 'icon icon-sm')}</button>
        <span class="cw-chip cw-chip-code" title="รหัสห้อง">${ic('grid-3x3', 'icon icon-sm')} ${esc(v.code)}</span>
        <button class="cw-chip cw-chip-btn" type="button" data-cw="copy" aria-label="คัดลอกรหัสห้อง">${ic('copy', 'icon icon-sm')} คัดลอก</button>
        <span class="cw-chip">${esc(v.level)}</span>
        <span class="cw-chip cw-prog" aria-live="polite"><b>${v.progress.solved}</b>/${v.progress.total} คำ</span>
        <span class="cw-chip" title="คำใบ้ที่เหลือของทั้งห้อง">${ic('lightbulb', 'icon icon-sm')} ${v.hintsLeft}/${v.hintsMax}</span>
      </div>
      <div class="cw-progress" aria-hidden="true"><span style="width:${Math.round((v.progress.solved / Math.max(1, v.progress.total)) * 100)}%"></span></div>
      <div class="cw-members" aria-label="สมาชิกในห้อง">
        ${v.members.map((m) => `<span class="cw-mem cw-c${Number(m.color)}${m.id === v.me ? ' is-me' : ''}">${avatar(m.avatar, m.avatarImage, 'cw-av')}<span class="cw-mem-name">${esc(m.name)}${m.id === v.me ? ' (ฉัน)' : ''}</span><b>${Number(m.solved)}</b>${m.online ? '<i class="cw-dot" title="ออนไลน์"></i>' : ''}</span>`).join('')}
        ${!done && v.members.length < v.limits.maxMembers ? `<button class="cw-mem cw-mem-add" type="button" data-cw="invite">${ic('user-plus', 'icon icon-sm')} ชวนเพื่อน</button>` : ''}
      </div>
      ${done ? finishedPanel() : ''}
      <div class="cwp${done ? ' is-done' : ''}">
        <div class="cwp-gridwrap"><div class="cwp-grid" data-cw="grid"></div></div>
        <div class="cwp-list">
          <div class="cw-clues-head"><h2 class="cw-h">คำใบ้</h2>
            <label class="cw-toggle"><input type="checkbox" data-cw="en"${S.showEn ? ' checked' : ''}/> แสดงนิยามภาษาอังกฤษ</label></div>
          ${['across', 'down'].map((d) => `<h3 class="cw-dir">${d === 'across' ? 'Across' : 'Down'} <small>· ${DIR_TH[d]}</small></h3>
            <ol class="cw-clue-list">${v.words.filter((w) => w.dir === d).map(clueHtml).join('')}</ol>`).join('')}
        </div>
        ${done ? '' : `<div class="cwp-panel">
          <div class="cwp-clue" data-cw="ans"></div>
          <div class="cwp-actions">
            <button class="btn btn-primary" type="button" data-cw="submit">${ic('send', 'icon icon-sm')} ส่งคำ</button>
            <button class="btn btn-secondary" type="button" data-cw="hint"${v.hintsLeft ? '' : ' disabled'} title="เปิดตัวอักษร 1 ตัว (ใช้ร่วมกันทั้งห้อง)">${ic('lightbulb', 'icon icon-sm')} คำใบ้ (${v.hintsLeft})</button>
          </div>
          <p class="cwp-fb" data-cw="fb" aria-live="polite"></p>
          <div class="cwp-kb" data-cw="kb"></div>
        </div>`}
      </div>
    </div>`;
    bindRoom();
    mountGrid(done);
  }
  function ownerColor() {
    const owner = new Map();
    S.v.words.forEach((w) => { if (w.solved && w.by) cellsOfWord(w).forEach(([r, c]) => { const k = `${r},${c}`; if (!owner.has(k)) owner.set(k, memberColor(w.by.id)); }); });
    return owner;
  }
  function mountGrid(done) {
    const v = S.v; const owner = ownerColor();
    if (S.grid) S.grid.destroy();
    S.grid = window.EQCWGrid.mount(S.host.querySelector('[data-cw="grid"]'), {
      rows: v.rows, cols: v.cols, words: v.words, letters: { ...S.drafts, ...v.letters },
      locked: done ? v.cells.map((x) => `${x.r},${x.c}`) : Object.keys(v.letters),
      label: `กระดานอักษรไขว้ ${v.rows} แถว ${v.cols} คอลัมน์`,
      cellClass: (k) => { if (owner.has(k)) { const o = owner.get(k); return o === null ? 'is-ok' : `is-ok cw-c${o}`; } return v.letters[k] ? 'is-hint' : ''; },
      onChange: (k, ch) => { if (ch) S.drafts[k] = ch; else delete S.drafts[k]; if (S.fb && S.fb.kind === 'bad') fb('', null); },
      onSelect: (w) => { if (S.sel !== w.idx) S.fb = null; S.sel = w.idx; renderAns(); markClues(); },
      onEnter: () => submit(),
    });
    if (!done && window.EQCWGrid.touchy()) window.EQCWGrid.keyboard(S.host.querySelector('[data-cw="kb"]'), S.grid);
    if (S.sel !== null) S.grid.select(S.sel, { cell: S.cur || null, scroll: false });
    fitBoard();
  }

  function clueHtml(w) {
    const c = w.solved && w.by ? memberColor(w.by.id) : null;
    return `<li><button type="button" class="cw-clue${w.idx === S.sel ? ' is-sel' : ''}${w.solved ? ' is-solved' : ''}" data-cw-w="${w.idx}" aria-pressed="${w.idx === S.sel}">
      <b class="cw-num">${w.num}</b><span class="cw-clue-body"><span class="cw-th">${esc(w.th)}</span>
      ${S.showEn ? `<span class="cw-en">${esc(w.en)}</span>` : ''}
      <small class="cw-meta">${w.len} ตัว${w.pos ? ` · ${esc(POS_TH[w.pos] || w.pos)}` : ''}${w.hinted && !w.solved ? ` · ${ic('lightbulb', 'icon icon-xs')} ใช้คำใบ้` : ''}</small>
      ${w.solved ? `<span class="cw-solved"><b class="cw-word">${esc(String(w.answer || '').toUpperCase())}</b>${w.by ? ` <span class="cw-by${c !== null ? ` cw-c${c}` : ''}">${esc(w.by.name || '')}</span>` : ''}</span>` : ''}
      </span></button></li>`;
  }

  function renderAns() {
    const el = S.host.querySelector('[data-cw="ans"]'); if (!el) return;
    const w = wordById(S.sel);
    if (!w) { el.innerHTML = '<p class="cw-muted">แตะช่องหรือคำใบ้เพื่อเลือกข้อ</p>'; return; }
    el.innerHTML = `<div class="cwp-clue-head"><b>${w.num} ${w.dir === 'across' ? 'Across' : 'Down'}</b> <small>${DIR_TH[w.dir]} · ${w.len} ตัวอักษร</small>
        ${w.solved ? `<span class="dcw-ok">${ic('circle-check', 'icon icon-xs')} ${esc(w.by ? w.by.name : '')} ไขแล้ว</span>` : ''}</div>
      <p class="cwp-clue-th">${esc(w.th)}</p>
      ${S.showEn ? `<p class="cwp-clue-en">${esc(w.en)}</p>` : ''}`;
    const sb = S.host.querySelector('[data-cw="submit"]'); if (sb) sb.disabled = w.solved;
    const hb = S.host.querySelector('[data-cw="hint"]'); if (hb) hb.disabled = w.solved || !S.v.hintsLeft;
    const f = S.host.querySelector('[data-cw="fb"]');
    if (f) { const x = S.fb && S.fb.idx === w.idx ? S.fb : null; f.textContent = x ? x.msg : ''; f.className = `cwp-fb${x && x.kind ? ` is-${x.kind}` : ''}`; }
  }
  function markClues() { S.host.querySelectorAll('[data-cw-w]').forEach((b) => { const on = Number(b.dataset.cwW) === S.sel; b.classList.toggle('is-sel', on); b.setAttribute('aria-pressed', String(on)); }); }

  function finishedPanel() {
    const v = S.v;
    const ranked = v.members.slice().sort((a, b) => b.solved - a.solved);
    const ok = v.status === 'finished';
    return `<section class="cw-card cw-finish" aria-labelledby="cw-fin-h">
      <h2 class="cw-h" id="cw-fin-h">${ic(ok ? 'trophy' : 'info')} ${ok ? 'ไขครบกระดานแล้ว!' : 'ห้องนี้ปิดแล้ว'}</h2>
      ${ok ? `<p class="cw-muted">ทุกคนที่ไขได้อย่างน้อย 1 คำได้โบนัส ${v.limits.expFinish} EXP (ภายในเพดานรายวัน ${v.limits.dailyCap} EXP)</p>` : '<p class="cw-muted">ไม่มีการเล่นนานเกินไป ห้องจึงปิดอัตโนมัติ — คำตอบทั้งหมดแสดงในคำใบ้ด้านล่าง</p>'}
      <ul class="cw-list">${ranked.map((m) => `<li><span class="cw-li-main"><span class="cw-swatch cw-c${Number(m.color)}"></span>${esc(m.name)}</span><b>${Number(m.solved)} คำ</b></li>`).join('')}</ul>
      <div class="cw-fin-act"><button class="btn btn-primary" type="button" data-cw="again">${ic('rotate-cw', 'icon icon-sm')} เล่นกระดานใหม่ (${esc(v.level)})</button>
        <button class="btn btn-secondary" type="button" data-cw="tolobby2">กลับล็อบบี้</button></div>
    </section>`;
  }

  function bindRoom() {
    const q = (s) => S.host.querySelector(s);
    q('[data-cw="tolobby"]').addEventListener('click', () => lobby());
    q('[data-cw="copy"]').addEventListener('click', copyCode);
    const inv = q('[data-cw="invite"]'); if (inv) inv.addEventListener('click', openInvite);
    const ag = q('[data-cw="again"]'); if (ag) ag.addEventListener('click', (e) => { S.level = S.v.level; create(e.currentTarget); });
    const tl = q('[data-cw="tolobby2"]'); if (tl) tl.addEventListener('click', () => lobby());
    q('[data-cw="en"]').addEventListener('change', (e) => { S.showEn = e.target.checked; lsSet('eq_cw_en', S.showEn ? '1' : '0'); S.keepSel = true; S.cur = S.grid ? S.grid.cur() : null; renderRoom(); });
    S.host.querySelectorAll('[data-cw-w]').forEach((b) => b.addEventListener('click', () => {
      if (S.grid) S.grid.select(Number(b.dataset.cwW));
      if (window.innerWidth < 1024) { const g = S.host.querySelector('.cwp-gridwrap'); if (g) g.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    }));
    const sb = q('[data-cw="submit"]'); if (sb) sb.addEventListener('click', submit);
    const hb = q('[data-cw="hint"]'); if (hb) hb.addEventListener('click', hint);
  }

  /* ขนาดช่องให้พอดีจอจริง (390 → 1920) */
  function fitBoard() {
    const wrap = S.host.querySelector('.cwp-gridwrap'); const board = S.host.querySelector('.cwg-board'); const panel = S.host.querySelector('.cwp-panel');
    if (!wrap || !board || !S.v) return;
    const apply = () => {
      const w = wrap.clientWidth; if (!w) return;
      const desk = window.innerWidth >= 1024;
      const h = Math.max(220, window.innerHeight - (desk ? 200 : 64 + 71 + (panel ? panel.offsetHeight : 0) + 120));
      const gap = 3;
      const size = Math.floor(Math.min(desk ? 50 : 44, (w - gap * (S.v.cols - 1)) / S.v.cols, (h - gap * (S.v.rows - 1)) / S.v.rows));
      board.style.setProperty('--cell', `${Math.max(22, size)}px`);
    };
    apply();
    if (S.ro) S.ro.disconnect();
    if (window.ResizeObserver) { S.ro = new ResizeObserver(apply); S.ro.observe(wrap); }
  }

  /* ================================================================ การกระทำในห้อง */
  function fb(msg, kind) { S.fb = msg ? { msg, kind, idx: S.sel } : null; const el = S.host.querySelector('[data-cw="fb"]'); if (el) { el.textContent = msg || ''; el.className = `cwp-fb${kind ? ` is-${kind}` : ''}`; } }
  function shakeWord() {
    const keys = new Set(S.grid.wordCells(S.sel));
    S.host.querySelectorAll('.cwg-cell').forEach((b) => { if (keys.has(b.dataset.k)) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); } });
  }
  async function submit() {
    const w = wordById(S.sel); if (!w || w.solved || S.busy || !S.grid) return;
    const letters = S.grid.wordLetters(w.idx);
    const missing = letters.filter((x) => !x).length;
    if (missing) { fb(`ยังขาดอีก ${missing} ตัว (คำนี้มี ${w.len} ตัวอักษร)`, 'warn'); return; }
    S.busy = true; const btn = S.host.querySelector('[data-cw="submit"]'); if (btn) btn.disabled = true;
    try {
      const r = await api(`/crossword/rooms/${encodeURIComponent(S.v.code)}/answer`, { method: 'POST', body: { idx: w.idx, answer: letters.join('') } });
      if (r.already) { if (r.view) S.v = r.view; renderRoom(); app().toast('เพื่อนไขคำนี้ไปแล้ว', 'info'); return; }
      if (!r.correct) { fb('ยังไม่ใช่ — แก้ตัวอักษรแล้วส่งใหม่ได้เลย', 'bad'); shakeWord(); return; }
      S.v = r.view; S.fb = null;
      if (r.exp && r.exp.gained > 0 && app().applyLevelInfo) app().applyLevelInfo(r.exp.levelInfo, r.exp.leveledUp);
      const extra = r.exp && r.exp.capped ? ' (ถึงเพดาน EXP วันนี้แล้ว)' : '';
      app().toast(`ถูกต้อง! ${String(r.word.answer).toUpperCase()} +${r.exp ? r.exp.gained : 0} EXP${extra}`, 'success');
      if (r.finished) app().toast(`ไขครบกระดาน! โบนัส +${Number(r.finishBonus || 0)} EXP`, 'success');
      S.sel = null; S.cur = null; renderRoom();
    } catch (e) {
      if (e.status === 409 || /จบแล้ว/.test(e.message)) { await refresh(); renderRoom(); }
      fb(e.message, 'bad');
    } finally { S.busy = false; const b2 = S.host.querySelector('[data-cw="submit"]'); if (b2 && wordById(S.sel) && !wordById(S.sel).solved) b2.disabled = false; }
  }
  async function hint() {
    const w = wordById(S.sel); if (!w || w.solved || S.busy) return;
    S.busy = true;
    try {
      const r = await api(`/crossword/rooms/${encodeURIComponent(S.v.code)}/hint`, { method: 'POST', body: { idx: w.idx } });
      S.v = r.view; S.keepSel = true; S.cur = S.grid ? S.grid.cur() : null; renderRoom(); fb(`เปิดตัวอักษรที่ ${r.pos + 1} แล้ว · คำนี้จะได้ EXP ครึ่งเดียว`, 'info');
    } catch (e) { fb(e.message, 'bad'); } finally { S.busy = false; }
  }
  async function copyCode() {
    const code = S.v.code;
    try { await navigator.clipboard.writeText(code); app().toast(`คัดลอกรหัสห้อง ${code} แล้ว — ส่งให้เพื่อนกด "เข้าห้องด้วยรหัส"`, 'success'); }
    catch (_) { app().toast(`รหัสห้อง: ${code}`, 'info'); }
  }

  async function openInvite() {
    let list = [];
    try { list = (await api('/friends')).friends || []; } catch (e) { app().toast(e.message, 'error'); return; }
    const inRoom = new Set(S.v.members.map((m) => m.id));
    const ov = document.createElement('div');
    ov.className = 'modal-overlay cw-modal';
    ov.innerHTML = `<div class="modal-card">
      <h2 class="modal-title" id="cw-inv-t">ชวนเพื่อนมาช่วยไข</h2>
      <p class="cw-muted">ชวนได้เฉพาะเพื่อนในแอป · เพื่อนที่ออนไลน์จะได้รับแจ้งทันที คนอื่นจะเห็นคำเชิญในหน้า Crossword · หรือส่งรหัสห้อง <b>${esc(S.v.code)}</b></p>
      ${list.length ? `<ul class="cw-list cw-friend-list">${list.map((f) => `<li><span class="cw-li-main">${avatar(f.avatar, f.avatarImage, 'cw-av')}<span class="cw-fname">${esc(f.username)}</span>${f.online ? '<i class="cw-dot" title="ออนไลน์"></i>' : ''}</span>
        ${inRoom.has(f.id) ? '<small class="cw-muted">อยู่ในห้องแล้ว</small>' : `<button class="btn btn-secondary btn-sm" type="button" data-cw-inv="${Number(f.id)}">ชวน</button>`}</li>`).join('')}</ul>`
        : '<p class="cw-empty">ยังไม่มีเพื่อนในแอป — ส่งรหัสห้องให้เพื่อนแทนได้</p>'}
      </div>`;
    document.body.appendChild(ov);
    if (app().makeDialog) app().makeDialog(ov, { label: 'ชวนเพื่อนมาช่วยไข' });
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
    ov.querySelectorAll('[data-cw-inv]').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      try {
        const r = await api(`/crossword/rooms/${encodeURIComponent(S.v.code)}/invite`, { method: 'POST', body: { friendId: Number(b.dataset.cwInv) } });
        b.textContent = r.online ? 'ส่งแล้ว' : 'ส่งแล้ว (ออฟไลน์)';
      } catch (e) { app().toast(e.message, 'error'); b.disabled = false; }
    }));
  }

  /* ================================================================ อัปเดตสด */
  async function refresh() {
    if (!S.v || S.loading) return;
    S.loading = true;
    try { S.v = await api(`/crossword/rooms/${encodeURIComponent(S.v.code)}`); }
    catch (e) { if (e.status === 403 || e.status === 404) { S.v = null; app().toast(e.message, 'error'); if (S.open) lobby(); } }
    finally { S.loading = false; }
  }
  async function refreshAndPaint() {
    if (!S.v || !S.open || S.mode !== 'room') return;
    const before = S.shown; const wasSolved = new Set(S.v.words.filter((w) => w.solved).map((w) => w.idx));
    await refresh();
    if (!S.v || S.v.version === before) return;
    const meId = S.v.me;
    S.v.words.filter((w) => w.solved && !wasSolved.has(w.idx) && w.by && w.by.id !== meId)
      .forEach((w) => app().toast(`${w.by.name} ไข ${w.num} ${w.dir === 'across' ? 'Across' : 'Down'} ได้: ${String(w.answer || '').toUpperCase()}`, 'info'));
    // คงคำที่กำลังพิมพ์ไว้ ถ้าคำที่เลือกยังไม่ถูกไข
    const sw = wordById(S.sel); if (sw && !sw.solved) S.keepSel = true;
    S.cur = S.grid ? S.grid.cur() : null;   // คงช่องที่เลือก + ตัวที่พิมพ์ค้าง (S.drafts) ไว้
    renderRoom();
  }
  const onScreen = () => { const el = document.getElementById('screen-crossword'); return Boolean(el && !el.classList.contains('hidden')); };
  function startPoll() {
    stopPoll();
    S.poll = setInterval(() => {
      if (!onScreen()) { S.open = false; stopPoll(); return; }   // ออกจากหน้าแล้ว → หยุดดึงสถานะ (กลับมา = open() เริ่มใหม่)
      if (document.visibilityState === 'visible') refreshAndPaint();
    }, 5000);
  }
  function stopPoll() { if (S.poll) clearInterval(S.poll); S.poll = null; }

  function onMessage(msg) {
    if (msg.type === 'cw:update') {
      if (S.v && msg.code === S.v.code && msg.version > S.v.version && onScreen()) refreshAndPaint();
      return;
    }
    if (msg.type === 'cw:invite') {
      const name = msg.from && msg.from.name ? msg.from.name : 'เพื่อน';
      app().toast(`${name} ชวนคุณเล่น Crossword (${msg.level || ''})`, 'info', { action: { label: 'เข้าร่วม', onClick: () => { openTab('friends', msg.code) } } });
      if (S.open && S.tab === 'friends' && S.mode === 'lobby' && onScreen()) lobby();
      return;
    }
    if (msg.type === 'cw:bonus') {
      if (msg.levelInfo && app().applyLevelInfo) app().applyLevelInfo(msg.levelInfo);
      if (msg.gained > 0) app().toast(`ไขครบกระดาน! โบนัส +${Number(msg.gained)} EXP`, 'success');
    }
  }

  async function openFromNav() { const c = S.pendingJoin; S.pendingJoin = null; if (S.pendingTab) { S.tab = S.pendingTab; S.pendingTab = null; } await open(c || null); }
  window.addEventListener('eq:screen', (e) => { if (e.detail && e.detail.id !== 'screen-crossword' && S.grid) { S.grid.destroy(); } });

  window.EQCrossword = { open: openFromNav, openTab, close, onMessage };
}());
