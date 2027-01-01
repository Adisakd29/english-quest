/*
  v1.39.0 Word Tiles (#/wordtiles) — เกมเรียงคำบนกระดาน 11×11 · เล่นกับบอท (ง่าย/ปกติ/ยาก) หรือเพื่อน · API /api/wordtiles
  - ล็อบบี้: เริ่มเกมกับบอท · สร้างเกมกับเพื่อน (รหัส 6 ตัว + ชวนจากรายชื่อเพื่อน) · เข้าด้วยรหัส · คำเชิญ · เกมที่ค้าง · ผลล่าสุด
  - วางตัว: แตะตัวในมือแล้วแตะช่อง · หรือแตะช่องว่าง (ลูกศรบอกทิศ · แตะซ้ำสลับทิศ) แล้วแตะตัว/พิมพ์ตัวอักษร
    แตะตัวที่เพิ่งวางเพื่อเก็บคืน · ตัวว่าง (?) เลือกอักษรเอง · คะแนนตัวอย่างคำนวณที่เซิร์ฟเวอร์ก่อนกดส่ง
  - แป้นพิมพ์: A–Z วาง · Backspace เก็บตัวล่าสุด · Enter ส่ง · Esc เก็บคืนทั้งหมด · ลูกศรเลื่อนช่อง
  - อัปเดตสด: WebSocket wt:update → ดึงสถานะใหม่ · สำรองด้วยการดึงซ้ำทุก 3–5 วินาทีเมื่อรออีกฝ่าย
  - ข้อความจากผู้เล่น/คลังคำทุกชิ้นผ่าน esc() · หน้าเว็บไม่มีถุงตัวอักษรหรือตัวในมืออีกฝ่าย
*/
(function () {
  'use strict';
  const app = () => window.EQApp;
  const api = (p, o) => app().api(p, o);
  const esc = (x) => String(x === null || x === undefined ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n, cls = 'icon') => (window.EQG && window.EQG.icon ? window.EQG.icon(n, cls) : '');
  const avatar = (id, img, cls) => (window.EQG && window.EQG.avatar ? window.EQG.avatar(id, img, cls) : '');
  const illo = (n) => (window.EQG && window.EQG.illo ? window.EQG.illo(n) : '');
  const PM_LABEL = { TW: '3W', DW: '2W', TL: '3L', DL: '2L' };
  const PM_TH = { TW: 'คะแนนทั้งคำ ×3', DW: 'คะแนนทั้งคำ ×2', TL: 'ตัวอักษร ×3', DL: 'ตัวอักษร ×2' };
  const END_TH = { out: 'วางหมดมือ', scoreless: 'ไม่มีใครได้คะแนน 6 ตาติดกัน', resign: 'ยอมแพ้', timeout: 'ไม่เล่นเกินเวลา', cancel: 'ยกเลิก' };

  const S = {
    root: null, mode: 'lobby', ov: null, v: null, gameId: null,
    pending: [], sel: null, cursor: null, order: [], rackKey: '', exch: null,
    pv: null, pvSeq: 0, pvTimer: null, poll: null, busy: false, open: false, seenMoves: 0, friends: null,
    nav: 0, pendingJoin: null,   // nav: ลำดับการเปลี่ยนหน้า — ผลโหลดล็อบบี้ที่มาช้ากว่าการเปิดเกมจะถูกทิ้ง (ไม่ทับกระดาน)
  };
  const onScreen = () => { const el = document.getElementById('screen-wordtiles'); return Boolean(el && !el.classList.contains('hidden')); };

  /* ================================================================ เปิดหน้า */
  async function open(gameId = null) {
    S.root = document.getElementById('screen-wordtiles-root');
    if (!S.root) return;
    app().showScreen('screen-wordtiles');
    S.open = true;
    if (S.pendingJoin) { const c = S.pendingJoin; S.pendingJoin = null; await acceptCode(c); return; }
    if (gameId) { await enterGame(gameId); return; }
    if (S.mode === 'game' && S.gameId) { await enterGame(S.gameId); return; }
    await lobby();
  }
  function stopPoll() { if (S.poll) clearInterval(S.poll); S.poll = null; }
  function startPoll(ms) {
    stopPoll();
    S.poll = setInterval(() => {
      if (!onScreen()) { S.open = false; stopPoll(); return; }
      if (document.visibilityState === 'visible' && S.mode === 'game' && S.v && !S.v.myTurn) refresh();
    }, ms);
  }

  /* ================================================================ ล็อบบี้ */
  async function lobby() {
    const nav = ++S.nav;
    S.mode = 'lobby'; S.v = null; S.gameId = null; S.pending = []; stopPoll();
    if (!S.root.querySelector('.wt:not(.wt-game)')) S.root.innerHTML = `<div class="wt wt-loading">${ic('loader-circle', 'icon spin')} กำลังโหลด…</div>`;
    let ov;
    try { ov = await api('/wordtiles'); } catch (e) {
      if (nav !== S.nav) return;
      S.root.innerHTML = `<div class="wt"><p class="wt-error">${esc(e.message)}</p><button class="btn btn-secondary" type="button" data-wt="retry">ลองใหม่</button></div>`;
      S.root.querySelector('[data-wt="retry"]').addEventListener('click', lobby); return;
    }
    if (nav !== S.nav || S.mode !== 'lobby') return;   // ระหว่างโหลดผู้เล่นเปิดเกมไปแล้ว
    S.ov = ov;
    renderLobby();
  }
  /** รับคำชวน/รหัสจากที่ใดก็ได้ (การแจ้งเตือน) — เปิดหน้าก่อนถ้ายังไม่อยู่ */
  async function acceptCode(code) {
    if (!onScreen()) { S.pendingJoin = code; app().navigateTo('wordtiles'); return; }
    try { showGame(await api('/wordtiles/join', { method: 'POST', body: { code } })); } catch (e) { app().toast(e.message, 'error'); if (S.mode !== 'game') lobby(); }
  }
  function oppName(g) { return g.opponent ? g.opponent.name : 'รอเพื่อนเข้าร่วม'; }
  function renderLobby() {
    const o = S.ov; const L = o.limits;
    const games = o.games || [];
    S.root.innerHTML = `<div class="wt">
      <div class="wt-top"><button class="game-exit gl-back" type="button" data-wt="back">${ic('arrow-left', 'icon icon-sm')} เล่น</button></div>
      <header class="page-hero wt-hero"><div class="page-hero-text"><h1 class="page-title">Word Tiles</h1>
        <p class="page-sub">เรียงตัวอักษรเป็นคำภาษาอังกฤษบนกระดาน 11×11 แข่งกับบอทหรือเพื่อน · ได้ EXP ตอนจบเกม</p></div>
        <div class="page-hero-art">${illo('wordtiles')}</div></header>
      ${o.invites.length ? `<section class="wt-card" aria-labelledby="wt-inv-h"><h2 class="wt-h" id="wt-inv-h">${ic('mail')} คำเชิญจากเพื่อน</h2><ul class="wt-list">
        ${o.invites.map((x) => `<li><span class="wt-li-main"><b>${esc(x.from.name)}</b> ชวนเล่น Word Tiles</span>
          <span class="wt-li-btns"><button class="btn btn-primary btn-sm" type="button" data-wt-joincode="${esc(x.code)}">เข้าร่วม</button>
          <button class="btn btn-secondary btn-sm" type="button" data-wt-decline="${Number(x.id)}">ไม่รับ</button></span></li>`).join('')}</ul></section>` : ''}
      ${games.length ? `<section class="wt-card" aria-labelledby="wt-games-h"><h2 class="wt-h" id="wt-games-h">${ic('play')} เกมที่กำลังเล่น</h2><ul class="wt-list">
        ${games.map((g) => `<li class="${g.myTurn ? 'is-turn' : ''}"><span class="wt-li-main">
          <span class="wt-li-ico">${ic(g.mode === 'bot' ? 'cpu' : 'users')}</span>
          <span class="wt-li-text"><b>${esc(oppName(g))}</b>
          <small>${g.status === 'waiting' ? `รอเพื่อนเข้าร่วม${g.code ? ` · รหัส <b class="wt-code-inline">${esc(g.code)}</b>` : ''}` : `คุณ ${Number(g.myScore)} – ${Number(g.opScore)}`}</small></span></span>
          ${g.myTurn ? '<span class="wt-badge">ตาคุณ</span>' : ''}
          <button class="btn ${g.myTurn ? 'btn-primary' : 'btn-secondary'} btn-sm" type="button" data-wt-open="${Number(g.id)}">${g.status === 'waiting' ? 'ดู' : (g.myTurn ? 'เล่น' : 'ดูกระดาน')}</button></li>`).join('')}</ul></section>` : ''}
      <div class="wt-cols">
        <section class="wt-card" aria-labelledby="wt-bot-h"><h2 class="wt-h" id="wt-bot-h">${ic('cpu')} เล่นกับบอท</h2>
          <p class="wt-muted">คุณเริ่มก่อน · บอทระดับง่ายใช้คำพื้นฐาน ระดับยากใช้คำได้ทั้งคลัง</p>
          <div class="wt-bots" role="group" aria-label="เลือกระดับบอท">
            ${o.bots.map((b) => `<button type="button" class="wt-bot" data-wt-bot="${esc(b.id)}"><b>${esc(b.name)}</b><span>${esc(b.th)}</span><small>ชนะ +${Number(b.winBonus)} EXP</small></button>`).join('')}
          </div>
        </section>
        <section class="wt-card" aria-labelledby="wt-fr-h"><h2 class="wt-h" id="wt-fr-h">${ic('users')} เล่นกับเพื่อน</h2>
          <p class="wt-muted">สร้างเกมแล้วชวนเพื่อนหรือส่งรหัสให้ · เล่นสลับตาได้ทั้งพร้อมกันหรือกลับมาเล่นทีหลัง</p>
          <button class="btn btn-primary wt-wide" type="button" data-wt="friend">${ic('plus')} สร้างเกมกับเพื่อน</button>
          <form class="wt-joinform" data-wt="joinform" autocomplete="off">
            <label class="sr-only" for="wt-code">รหัสเกม 6 ตัว</label>
            <input id="wt-code" class="wt-code-input" maxlength="6" autocapitalize="characters" spellcheck="false" placeholder="รหัสเกม เช่น K7M2QX" />
            <button class="btn btn-secondary" type="submit">เข้าร่วม</button>
          </form>
        </section>
      </div>
      <section class="wt-card" aria-labelledby="wt-rule-h"><h2 class="wt-h" id="wt-rule-h">${ic('info')} วิธีเล่นและ EXP</h2>
        <ul class="wt-rules">
          <li>${ic('type')}<span>วางตัวอักษร 1–7 ตัวเป็นแถวเดียวให้ต่อกับคำบนกระดาน · ตาแรกต้องทับช่อง ★ ตรงกลาง · ทุกคำที่เกิดขึ้นต้องเป็นคำภาษาอังกฤษในคลังคำ</span></li>
          <li>${ic('star')}<span>ช่องพิเศษ: <b>2L/3L</b> คูณคะแนนตัวอักษร · <b>2W/3W</b> คูณทั้งคำ · ใช้ครบ 7 ตัวในตาเดียว โบนัส <b>+${Number(L.bingo)}</b></span></li>
          <li>${ic('shuffle')}<span>ไม่มีคำดี ๆ? แลกตัว (ในถุงต้องเหลืออย่างน้อย 7 ตัว) หรือผ่าน · ถ้าไม่มีใครได้คะแนน 6 ตาติดกัน เกมจบ</span></li>
          <li>${ic('zap')}<span>จบเกมได้ <b>คะแนน ÷ ${Number(L.expPerScore)}</b> EXP (สูงสุด ${Number(L.expScoreMax)}) + โบนัสชนะ · ต้องวางคำอย่างน้อย ${Number(L.minPlays)} ตา · ยอมแพ้ไม่ได้โบนัส</span></li>
          <li>${ic('gauge')}<span>วันนี้ได้จาก Word Tiles แล้ว <b>${Number(o.expToday)}/${Number(L.dailyCap)} EXP</b></span></li>
        </ul>
      </section>
      ${o.recent.length ? `<section class="wt-card" aria-labelledby="wt-rec-h"><h2 class="wt-h" id="wt-rec-h">${ic('history')} ผลล่าสุด</h2><ul class="wt-list">
        ${o.recent.map((x) => `<li><span class="wt-li-main"><span class="wt-res wt-res-${esc(x.result)}">${x.result === 'win' ? 'ชนะ' : x.result === 'loss' ? 'แพ้' : 'เสมอ'}</span>
          <span class="wt-li-text"><b>${esc(x.opponent || '')}</b><small>${Number(x.myScore)} – ${Number(x.opScore)} · ${esc(END_TH[x.endReason] || '')}${x.exp ? ` · +${Number(x.exp)} EXP` : ''}</small></span></span>
          <button class="btn btn-secondary btn-sm" type="button" data-wt-open="${Number(x.id)}">ดูกระดาน</button></li>`).join('')}</ul></section>` : ''}
    </div>`;
    const q = (s) => S.root.querySelector(s);
    q('[data-wt="back"]').addEventListener('click', () => app().navigateTo('play'));
    S.root.querySelectorAll('[data-wt-bot]').forEach((b) => b.addEventListener('click', () => startBot(b.dataset.wtBot, b)));
    S.root.querySelectorAll('[data-wt-open]').forEach((b) => b.addEventListener('click', () => enterGame(Number(b.dataset.wtOpen))));
    S.root.querySelectorAll('[data-wt-joincode]').forEach((b) => b.addEventListener('click', () => joinCode(b.dataset.wtJoincode, b)));
    S.root.querySelectorAll('[data-wt-decline]').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true; try { await api(`/wordtiles/games/${Number(b.dataset.wtDecline)}/decline`, { method: 'POST', body: {} }); } catch (_) { /* - */ } lobby();
    }));
    q('[data-wt="friend"]').addEventListener('click', (e) => createFriend(e.currentTarget));
    const ci = q('#wt-code'); ci.addEventListener('input', () => { ci.value = ci.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); });
    q('[data-wt="joinform"]').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!/^[A-Z0-9]{6}$/.test(ci.value)) { app().toast('รหัสเกมมี 6 ตัว (ตัวอักษร/ตัวเลข)', 'error'); return; }
      joinCode(ci.value, e.submitter || null);
    });
  }
  async function busyBtn(btn, fn) {
    if (S.busy) return; S.busy = true; if (btn) btn.disabled = true;
    try { await fn(); } catch (e) {
      if (e && e.data && e.data.gameId) { app().toast(e.message, 'info', { action: { label: 'เปิดเกมนั้น', onClick: () => enterGame(e.data.gameId) } }); } else app().toast(e.message || 'เกิดข้อผิดพลาด', 'error');
    } finally { S.busy = false; if (btn && btn.isConnected) btn.disabled = false; }
  }
  const startBot = (level, btn) => busyBtn(btn, async () => { const v = await api('/wordtiles/bot', { method: 'POST', body: { level } }); showGame(v); });
  const createFriend = (btn) => busyBtn(btn, async () => { const v = await api('/wordtiles/friend', { method: 'POST', body: {} }); showGame(v); });
  const joinCode = (code, btn) => busyBtn(btn, async () => { const v = await api('/wordtiles/join', { method: 'POST', body: { code } }); showGame(v); });

  /* ================================================================ เกม */
  async function enterGame(id) {
    S.nav += 1; S.mode = 'game'; S.gameId = id;
    if (!S.v || S.v.id !== id) S.root.innerHTML = `<div class="wt wt-loading">${ic('loader-circle', 'icon spin')} กำลังโหลดกระดาน…</div>`;
    try { showGame(await api(`/wordtiles/games/${id}`)); } catch (e) { app().toast(e.message, 'error'); lobby(); }
  }
  function showGame(v) {
    const fresh = !S.v || S.v.id !== v.id;
    if (fresh) { S.pending = []; S.sel = null; S.cursor = null; S.exch = null; S.pv = null; S.seenMoves = v.moves.length; }
    S.nav += 1; S.mode = 'game'; S.gameId = v.id;
    setView(v);
    renderGame();
    startPoll(v.mode === 'bot' ? 2500 : 5000);
  }
  function setView(v) {
    const key = (v.rack || []).join('');
    if (key !== S.rackKey || !S.order.length || S.order.length !== v.rack.length) { S.order = v.rack.map((_, i) => i); S.rackKey = key; S.pending = v.myTurn && S.v && S.v.version === v.version ? S.pending : []; }
    if (!v.myTurn) { S.pending = []; S.exch = null; S.pv = null; }
    // แจ้งท่าของอีกฝ่าย
    if (S.v && S.v.id === v.id && v.moves.length > S.seenMoves) {
      v.moves.slice(S.seenMoves).filter((m) => m.slot !== v.mySlot && m.kind !== 'end').forEach((m) => {
        const who = v.players[m.slot].name;
        if (m.kind === 'play') app().toast(`${who} วาง ${m.words.map((w) => w.word.toUpperCase()).join(', ')} +${m.score}`, 'info');
        else if (m.kind === 'exchange') app().toast(`${who} แลกตัว ${m.count} ตัว`, 'info');
        else if (m.kind === 'pass') app().toast(`${who} ผ่าน`, 'info');
      });
    }
    S.seenMoves = v.moves.length;
    S.v = v;
  }
  async function refresh() {
    if (!S.gameId || S.mode !== 'game') return;
    try {
      const v = await api(`/wordtiles/games/${S.gameId}`);
      if (S.v && v.version === S.v.version) return;
      setView(v); renderGame();
    } catch (_) { /* ลองใหม่รอบหน้า */ }
  }

  const tileAt = (r, c) => { const t = S.v.board[r * S.v.size + c]; return t || null; };
  const pendingAt = (r, c) => S.pending.find((p) => p.r === r && p.c === c) || null;
  const pmAt = (r, c) => { const x = S.v.premium.find((p) => p.r === r && p.c === c); return x ? x.kind : null; };
  const usedIdx = () => new Set(S.pending.map((p) => p.ri));
  const val = (l, blank) => (blank ? 0 : (S.v.values[l] || 0));

  function tileHtml(l, blank) {
    return `<span class="wt-tile${blank ? ' is-blank' : ''}"><b>${esc(String(l).toUpperCase())}</b><i>${val(l, blank) || ''}</i></span>`;
  }
  function boardHtml() {
    const v = S.v; const last = new Set((v.lastPlay ? v.lastPlay.cells : []).map((x) => `${x.r},${x.c}`));
    let h = '';
    for (let r = 0; r < v.size; r += 1) {
      for (let c = 0; c < v.size; c += 1) {
        const t = tileAt(r, c); const p = pendingAt(r, c); const pm = pmAt(r, c); const center = r === v.center && c === v.center;
        const cur = S.cursor && S.cursor.r === r && S.cursor.c === c && !t && !p;
        const cls = ['wt-cell', pm ? `pm-${pm}` : '', center ? 'is-center' : '', t ? 'has-tile' : '', p ? 'is-pending' : '', t && last.has(`${r},${c}`) ? 'is-last' : '', cur ? `is-cursor dir-${S.cursor.dir}` : ''].filter(Boolean).join(' ');
        const label = `แถว ${r + 1} คอลัมน์ ${c + 1}${t ? ` ตัว ${t.l.toUpperCase()}` : p ? ` ตัว ${p.l.toUpperCase()} (ยังไม่ส่ง)` : center ? ' ช่องกลาง' : pm ? ` ${PM_TH[pm]}` : ''}`;
        const inner = t ? tileHtml(t.l, t.b) : p ? tileHtml(p.l, p.b) : center ? `<span class="wt-pm">${ic('star', 'icon')}</span>` : pm ? `<span class="wt-pm">${PM_LABEL[pm]}</span>` : '';
        h += `<button type="button" class="${cls}" data-r="${r}" data-c="${c}" aria-label="${esc(label)}" ${t ? 'aria-disabled="true"' : ''}>${inner}${cur ? `<span class="wt-arrow" aria-hidden="true">${S.cursor.dir === 'across' ? '›' : '⌄'}</span>` : ''}</button>`;
      }
    }
    return h;
  }
  function rackHtml() {
    const v = S.v; const used = usedIdx();
    return S.order.map((i) => {
      const l = v.rack[i]; const blank = l === '?';
      const cls = ['wt-rtile', used.has(i) ? 'is-used' : '', S.sel === i ? 'is-sel' : '', S.exch && S.exch.has(i) ? 'is-ex' : ''].filter(Boolean).join(' ');
      return `<button type="button" class="${cls}" data-ri="${i}" aria-pressed="${S.sel === i || Boolean(S.exch && S.exch.has(i))}" aria-label="${blank ? 'ตัวว่าง (แทนอักษรใดก็ได้)' : `ตัว ${l.toUpperCase()} ${val(l)} คะแนน`}" ${used.has(i) ? 'disabled' : ''}>
        ${blank ? '<span class="wt-tile is-blank"><b>?</b><i></i></span>' : tileHtml(l, false)}</button>`;
    }).join('');
  }
  function statusText() {
    const v = S.v; const op = v.players[1 - v.mySlot];
    if (v.status === 'waiting') return 'รอเพื่อนเข้าร่วม — ส่งรหัสหรือชวนจากรายชื่อเพื่อน';
    if (v.status === 'finished') return v.winnerSlot === null ? 'เสมอ!' : v.winnerSlot === v.mySlot ? 'คุณชนะ!' : `${op.name} ชนะ`;
    if (v.status === 'cancelled') return 'เกมนี้ถูกยกเลิกแล้ว';
    if (v.myTurn) return S.exch ? `เลือกตัวที่จะแลก (${S.exch.size} ตัว)` : 'ตาคุณ — วางตัวอักษรบนกระดาน';
    return op.bot ? `${op.name} กำลังคิด…` : `รอ ${op.name} เล่น${op.online ? '' : ' (ออฟไลน์อยู่ จะได้รับแจ้งเมื่อกลับมา)'}`;
  }
  function previewHtml() {
    const v = S.v;
    if (!v.myTurn || S.exch) return '';
    if (!S.pending.length) return `<p class="wt-pv wt-pv-hint">${ic('lightbulb', 'icon icon-sm')} แตะตัวในมือ แล้วแตะช่องบนกระดาน (หรือแตะช่องก่อนแล้วพิมพ์)</p>`;
    if (!S.pv) return `<p class="wt-pv">${ic('loader-circle', 'icon icon-sm spin')} กำลังตรวจคำ…</p>`;
    if (!S.pv.ok) return `<p class="wt-pv is-bad" role="alert">${ic('circle-x', 'icon icon-sm')} ${esc(S.pv.error)}</p>`;
    return `<p class="wt-pv is-ok">${ic('circle-check', 'icon icon-sm')} ${S.pv.words.map((w) => `<b>${esc(w.word.toUpperCase())}</b> ${Number(w.score)}`).join(' · ')}${S.pv.bingo ? ` · <b>ครบ 7 ตัว +${Number(v.bingo)}</b>` : ''} = <b class="wt-pv-total">${Number(S.pv.score)}</b></p>`;
  }
  function movesHtml() {
    const v = S.v;
    const rows = v.moves.filter((m) => m.kind !== 'end').slice().reverse();
    if (!rows.length) return '<p class="wt-muted">ยังไม่มีใครเล่น</p>';
    return `<ol class="wt-moves">${rows.map((m) => {
      const who = v.players[m.slot] ? v.players[m.slot].name : '';
      let body;
      if (m.kind === 'play') body = m.words.map((w) => `<span class="wt-mw"><b>${esc(w.word.toUpperCase())}</b>${w.cefr ? ` <small class="wt-cefr">${esc(w.cefr)}</small>` : ''}${w.th ? ` <span class="wt-th">${esc(w.th)}</span>` : ''}</span>`).join('');
      else if (m.kind === 'exchange') body = `<span class="wt-mw">แลกตัว ${Number(m.count)} ตัว</span>`;
      else if (m.kind === 'pass') body = '<span class="wt-mw">ผ่าน</span>';
      else if (m.kind === 'resign') body = '<span class="wt-mw">ยอมแพ้</span>';
      else body = '<span class="wt-mw">ไม่เล่นเกินเวลา</span>';
      return `<li class="${m.slot === v.mySlot ? 'is-me' : ''}"><span class="wt-mwho">${esc(who)}</span><span class="wt-mbody">${body}</span><span class="wt-mscore">${m.kind === 'play' ? `+${Number(m.score)}` : ''}</span></li>`;
    }).join('')}</ol>`;
  }
  function endHtml() {
    const v = S.v; if (v.status !== 'finished') return '';
    const me = v.players[v.mySlot]; const op = v.players[1 - v.mySlot];
    const res = v.winnerSlot === null ? 'draw' : v.winnerSlot === v.mySlot ? 'win' : 'loss';
    const end = v.moves.find((m) => m.kind === 'end');
    const adj = end && end.adjust && Array.isArray(end.adjust.adjust) ? end.adjust.adjust : null;
    return `<section class="wt-end wt-end-${res}" role="status" aria-live="polite">
      <h2>${res === 'win' ? 'คุณชนะ!' : res === 'loss' ? 'คราวนี้แพ้ — ลองใหม่อีกครั้ง!' : 'เสมอ!'}</h2>
      <p class="wt-end-score"><b>${Number(me.score)}</b> – <b>${Number(op.score)}</b> <small>· ${esc(END_TH[v.endReason] || '')}${adj && (adj[0] || adj[1]) ? ` · ปรับคะแนนตัวที่เหลือในมือ ${adj[v.mySlot] > 0 ? '+' : ''}${Number(adj[v.mySlot])}` : ''}</small></p>
      <p class="wt-end-exp">${ic('zap', 'icon icon-sm')} ${me.exp === null || me.exp === undefined ? 'กำลังคิด EXP…' : me.exp > 0 ? `ได้ <b>+${Number(me.exp)} EXP</b>` : (me.plays < v.limits.minPlays ? `ไม่ได้ EXP (ต้องวางคำอย่างน้อย ${Number(v.limits.minPlays)} ตา)` : 'ไม่ได้ EXP เพิ่ม (ครบเพดานวันนี้หรือไม่เข้าเงื่อนไข)')}</p>
      <div class="wt-end-btns">${v.mode === 'bot' ? `<button class="btn btn-primary" type="button" data-wt-again="${esc(v.bot.level)}">${ic('rotate-ccw', 'icon icon-sm')} เล่นอีกครั้ง (${esc(v.bot.levelTh)})</button>` : ''}
        <button class="btn btn-secondary" type="button" data-wt="lobby">กลับหน้า Word Tiles</button></div>
    </section>`;
  }
  function waitingHtml() {
    const v = S.v; if (v.status !== 'waiting') return '';
    return `<section class="wt-card wt-wait" aria-labelledby="wt-wait-h"><h2 class="wt-h" id="wt-wait-h">${ic('users')} ชวนเพื่อนเข้าเกม</h2>
      ${v.code ? `<p class="wt-muted">ให้เพื่อนกด "เข้าร่วม" แล้วใส่รหัสนี้</p>
      <div class="wt-codebox"><span class="wt-code" aria-label="รหัสเกม">${esc(v.code)}</span><button class="btn btn-secondary btn-sm" type="button" data-wt="copy">${ic('copy', 'icon icon-sm')} คัดลอก</button></div>` : ''}
      <div class="wt-friends" data-wt-friends>${S.friends ? friendsHtml() : `<p class="wt-muted">${ic('loader-circle', 'icon icon-sm spin')} กำลังโหลดรายชื่อเพื่อน…</p>`}</div>
      <button class="btn btn-secondary" type="button" data-wt="cancel">${ic('x', 'icon icon-sm')} ยกเลิกเกมนี้</button>
    </section>`;
  }
  function friendsHtml() {
    if (!S.friends.length) return '<p class="wt-muted">ยังไม่มีเพื่อน — เพิ่มเพื่อนได้ที่หน้า "เพื่อนและแชท" หรือส่งรหัสให้เพื่อน</p>';
    return `<ul class="wt-list">${S.friends.slice(0, 30).map((f) => `<li><span class="wt-li-main"><span class="wt-av">${avatar(f.avatar, f.avatarImage || null, '')}</span>
      <span class="wt-li-text"><b>${esc(f.username)}</b><small>${f.online ? 'ออนไลน์' : 'ออฟไลน์'}</small></span></span>
      <button class="btn btn-primary btn-sm" type="button" data-wt-invite="${Number(f.id)}">ชวน</button></li>`).join('')}</ul>`;
  }

  function renderGame() {
    if (!S.root || S.mode !== 'game' || !S.v) return;
    const v = S.v; const me = v.players[v.mySlot]; const op = v.players[1 - v.mySlot];
    const chip = (p, active) => `<div class="wt-pl${active ? ' is-turn' : ''}${p.me ? ' is-me' : ''}">
      <span class="wt-av">${p.bot ? ic('cpu') : p.waiting ? ic('hourglass') : avatar(p.avatar, p.avatarImage || null, '')}</span>
      <span class="wt-pl-name">${esc(p.me ? 'คุณ' : (p.bot && v.bot ? v.bot.name : p.name))}</span><b class="wt-pl-score">${Number(p.score)}</b></div>`;
    const playing = v.status === 'playing';
    const scrollY = window.scrollY;
    S.root.innerHTML = `<div class="wt wt-game">
      <div class="wt-bar"><button class="game-exit gl-back" type="button" data-wt="lobby" aria-label="กลับหน้า Word Tiles">${ic('arrow-left', 'icon icon-sm')}</button>
        <div class="wt-players">${chip(me, playing && v.myTurn)}<span class="wt-vs">vs</span>${chip(op, playing && !v.myTurn)}</div>
        <span class="wt-bag" title="ตัวที่เหลือในถุง">${ic('package', 'icon icon-sm')} ${Number(v.bagCount)}</span></div>
      <p class="wt-status${v.myTurn && playing ? ' is-me' : ''}" role="status" aria-live="polite">${!v.myTurn && playing && op.bot ? ic('loader-circle', 'icon icon-sm spin') : ''} ${esc(statusText())}</p>
      ${endHtml()}${waitingHtml()}
      <div class="wt-main">
        <div class="wt-left">
          <div class="wt-boardwrap"><div class="wt-board" role="group" aria-label="กระดาน ${v.size}×${v.size}" style="--n:${v.size}">${boardHtml()}</div></div>
          ${playing ? `<div class="wt-pvbox" aria-live="polite">${previewHtml()}</div>
          <div class="wt-rack" role="group" aria-label="ตัวอักษรในมือ">${rackHtml()}</div>
          ${v.myTurn ? actionsHtml() : (v.canClaim ? `<div class="wt-actions"><button class="btn btn-secondary" type="button" data-wt="claim">${ic('flag', 'icon icon-sm')} อีกฝ่ายไม่เล่นเกิน ${Number(v.limits.timeoutHours)} ชม. — ขอชนะ</button></div>` : `<div class="wt-actions"><button class="btn btn-ghost btn-sm wt-resign" type="button" data-wt="resign">${ic('flag', 'icon icon-sm')} ยอมแพ้</button></div>`)}` : ''}
        </div>
        <aside class="wt-side">
          <section class="wt-card"><h2 class="wt-h">${ic('history')} คำที่เล่นแล้ว</h2>${movesHtml()}</section>
          <section class="wt-card wt-legend"><h2 class="wt-h">${ic('info')} ช่องพิเศษ</h2><ul>
            ${['DL', 'TL', 'DW', 'TW'].map((k) => `<li><span class="wt-sw pm-${k}">${PM_LABEL[k]}</span>${PM_TH[k]}</li>`).join('')}
            <li><span class="wt-sw is-center">${ic('star', 'icon icon-xs')}</span>ช่องกลาง (ตาแรก) · คะแนนทั้งคำ ×2</li></ul>
            <p class="wt-muted">ช่องพิเศษนับเฉพาะตัวที่เพิ่งวาง · ตัวว่างได้ 0 คะแนน · ใช้ครบ 7 ตัว +${Number(v.bingo)}</p></section>
        </aside>
      </div>
    </div>`;
    if (Math.abs(window.scrollY - scrollY) > 2) window.scrollTo(0, scrollY);
    bindGame();
    if (v.status === 'waiting' && !S.friends) loadFriends();
  }
  function actionsHtml() {
    if (S.exch) {
      return `<div class="wt-actions"><button class="btn btn-primary" type="button" data-wt="exch-ok" ${S.exch.size ? '' : 'disabled'}>${ic('shuffle', 'icon icon-sm')} แลก ${S.exch.size} ตัว</button>
        <button class="btn btn-secondary" type="button" data-wt="exch-no">ยกเลิก</button></div>`;
    }
    const ok = S.pending.length && S.pv && S.pv.ok;
    return `<div class="wt-actions">
      <button class="btn btn-primary wt-submit" type="button" data-wt="submit" ${ok ? '' : 'disabled'}>${ic('send', 'icon icon-sm')} ส่งคำ${ok ? ` +${Number(S.pv.score)}` : ''}</button>
      ${S.pending.length ? `<button class="btn btn-secondary" type="button" data-wt="recall">${ic('undo-2', 'icon icon-sm')} เก็บคืน</button>`
        : `<button class="btn btn-secondary" type="button" data-wt="shuffle">${ic('shuffle', 'icon icon-sm')} สลับ</button>`}
    </div>
    <div class="wt-actions wt-actions-sub">
      <button class="btn btn-ghost btn-sm" type="button" data-wt="exchange" ${S.v.bagCount >= 7 ? '' : 'disabled title="ในถุงเหลือไม่ถึง 7 ตัว"'}>${ic('refresh-cw', 'icon icon-sm')} แลกตัว</button>
      <button class="btn btn-ghost btn-sm" type="button" data-wt="pass">${ic('skip-forward', 'icon icon-sm')} ผ่าน</button>
      <button class="btn btn-ghost btn-sm wt-resign" type="button" data-wt="resign">${ic('flag', 'icon icon-sm')} ยอมแพ้</button>
    </div>`;
  }

  function bindGame() {
    const q = (s) => S.root.querySelector(s);
    const on = (s, fn) => { const el = q(s); if (el) el.addEventListener('click', fn); };
    on('[data-wt="lobby"]', () => lobby());
    S.root.querySelectorAll('[data-wt="lobby"]').forEach((b) => b.addEventListener('click', () => lobby()));
    on('[data-wt-again]', (e) => startBot(e.currentTarget.dataset.wtAgain, e.currentTarget));
    S.root.querySelectorAll('.wt-cell').forEach((b) => b.addEventListener('click', () => tapCell(Number(b.dataset.r), Number(b.dataset.c))));
    S.root.querySelectorAll('.wt-rtile').forEach((b) => b.addEventListener('click', () => tapRack(Number(b.dataset.ri))));
    on('[data-wt="submit"]', (e) => submit(e.currentTarget));
    on('[data-wt="recall"]', () => { S.pending = []; S.pv = null; S.sel = null; renderGame(); });
    on('[data-wt="shuffle"]', () => { for (let i = S.order.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [S.order[i], S.order[j]] = [S.order[j], S.order[i]]; } renderGame(); });
    on('[data-wt="exchange"]', () => { S.pending = []; S.pv = null; S.sel = null; S.cursor = null; S.exch = new Set(); renderGame(); });
    on('[data-wt="exch-no"]', () => { S.exch = null; renderGame(); });
    on('[data-wt="exch-ok"]', (e) => doMove({ kind: 'exchange', tiles: [...S.exch].map((i) => S.v.rack[i]) }, e.currentTarget));
    on('[data-wt="pass"]', () => confirmBox('ผ่านตานี้?', 'คุณจะไม่ได้คะแนนในตานี้ (ถ้าไม่มีใครได้คะแนน 6 ตาติดกัน เกมจะจบ)', 'ผ่าน', () => doMove({ kind: 'pass' })));
    S.root.querySelectorAll('[data-wt="resign"]').forEach((b) => b.addEventListener('click', () => confirmBox('ยอมแพ้เกมนี้?', 'อีกฝ่ายจะชนะทันที · คุณยังได้ EXP จากคะแนน (ถ้าวางคำครบ 3 ตา) แต่ไม่ได้โบนัสชนะ', 'ยอมแพ้', resign)));
    on('[data-wt="claim"]', (e) => busyBtn(e.currentTarget, async () => { const r = await api(`/wordtiles/games/${S.v.id}/claim`, { method: 'POST', body: {} }); afterEnd(r); }));
    on('[data-wt="copy"]', async () => { try { await navigator.clipboard.writeText(S.v.code); app().toast('คัดลอกรหัสแล้ว', 'success'); } catch (_) { app().toast(`รหัสเกม: ${S.v.code}`, 'info'); } });
    on('[data-wt="cancel"]', (e) => busyBtn(e.currentTarget, async () => { await api(`/wordtiles/games/${S.v.id}/cancel`, { method: 'POST', body: {} }); app().toast('ยกเลิกเกมแล้ว', 'info'); lobby(); }));
    S.root.querySelectorAll('[data-wt-invite]').forEach((b) => b.addEventListener('click', () => busyBtn(b, async () => {
      const r = await api(`/wordtiles/games/${S.v.id}/invite`, { method: 'POST', body: { friendId: Number(b.dataset.wtInvite) } });
      b.textContent = 'ชวนแล้ว'; app().toast(r.online ? 'ส่งคำชวนแล้ว' : 'ส่งคำชวนแล้ว — เพื่อนจะเห็นเมื่อเปิดแอป', 'success');
    })));
  }
  async function loadFriends() {
    try { S.friends = (await api('/friends')).friends || []; } catch (_) { S.friends = []; }
    const box = S.root && S.root.querySelector('[data-wt-friends]');
    if (box) { box.innerHTML = friendsHtml(); bindGame(); }
  }

  /* ---------- วางตัว ---------- */
  function nextCursor(r, c, dir) {
    const v = S.v; let rr = r; let cc = c;
    for (;;) {
      if (dir === 'across') cc += 1; else rr += 1;
      if (rr >= v.size || cc >= v.size) return null;
      if (!tileAt(rr, cc) && !pendingAt(rr, cc)) return { r: rr, c: cc, dir };
    }
  }
  function canPlay() { return S.v && S.v.status === 'playing' && S.v.myTurn && !S.busy; }
  function tapCell(r, c) {
    if (!canPlay() || S.exch) return;
    if (tileAt(r, c)) return;
    const p = pendingAt(r, c);
    if (p) { S.pending = S.pending.filter((x) => x !== p); S.cursor = { r, c, dir: S.cursor ? S.cursor.dir : 'across' }; changed(); return; }
    if (S.sel !== null) { const ri = S.sel; S.sel = null; placeAt(ri, r, c); return; }
    S.cursor = S.cursor && S.cursor.r === r && S.cursor.c === c ? { r, c, dir: S.cursor.dir === 'across' ? 'down' : 'across' } : { r, c, dir: S.cursor ? S.cursor.dir : 'across' };
    renderGame();
  }
  function tapRack(ri) {
    if (!S.v || S.v.status !== 'playing' || !S.v.myTurn) return;
    if (S.exch) { if (S.exch.has(ri)) S.exch.delete(ri); else S.exch.add(ri); renderGame(); return; }
    if (usedIdx().has(ri)) return;
    if (S.cursor && !tileAt(S.cursor.r, S.cursor.c) && !pendingAt(S.cursor.r, S.cursor.c)) { placeAt(ri, S.cursor.r, S.cursor.c); return; }
    S.sel = S.sel === ri ? null : ri; renderGame();
  }
  function placeAt(ri, r, c, letter = null) {
    const l = S.v.rack[ri];
    if (l === '?') {
      if (letter) { commitPlace(ri, r, c, letter, true); return; }
      pickLetter((x) => commitPlace(ri, r, c, x, true)); return;
    }
    commitPlace(ri, r, c, l, false);
  }
  function commitPlace(ri, r, c, l, b) {
    if (tileAt(r, c) || pendingAt(r, c) || usedIdx().has(ri)) return;
    const viaCursor = Boolean(S.cursor && S.cursor.r === r && S.cursor.c === c);
    S.pending.push({ r, c, l, b, ri });
    // เลื่อนช่องต่อไปเฉพาะเมื่อผู้เล่นเริ่มจากการแตะช่อง (โหมดพิมพ์) · แบบ "แตะตัว → แตะช่อง" ไม่เลื่อนเอง
    S.cursor = viaCursor ? nextCursor(r, c, S.cursor.dir) : null;
    changed();
  }
  function changed() {
    S.pv = null; renderGame();
    clearTimeout(S.pvTimer);
    if (!S.pending.length) return;
    const seq = ++S.pvSeq; const tiles = S.pending.map(({ r, c, l, b }) => ({ r, c, l, b }));
    S.pvTimer = setTimeout(async () => {
      try { const pv = await api(`/wordtiles/games/${S.v.id}/preview`, { method: 'POST', body: { tiles } }); if (seq === S.pvSeq) { S.pv = pv; renderGame(); } } catch (e) { if (seq === S.pvSeq) { S.pv = { ok: false, error: e.message }; renderGame(); } }
    }, 220);
  }
  function pickLetter(done) {
    const ov = document.createElement('div');
    ov.className = 'modal-overlay';
    ov.innerHTML = `<div class="modal-card wt-picker"><h2 class="wt-h">ตัวว่างจะเป็นตัวอะไร?</h2><p class="wt-muted">ตัวว่างแทนอักษรใดก็ได้ แต่ได้ 0 คะแนน</p>
      <div class="wt-picker-grid">${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((x) => `<button type="button" class="wt-pick" data-l="${x.toLowerCase()}">${x}</button>`).join('')}</div></div>`;
    document.body.appendChild(ov);
    app().makeDialog(ov, { label: 'เลือกตัวอักษรของตัวว่าง' });
    ov.querySelectorAll('[data-l]').forEach((b) => b.addEventListener('click', () => { ov.remove(); done(b.dataset.l); }));
    const f = ov.querySelector('[data-l]'); if (f) f.focus();
  }
  function confirmBox(title, text, okLabel, fn) {
    const ov = document.createElement('div');
    ov.className = 'modal-overlay';
    ov.innerHTML = `<div class="modal-card wt-confirm"><h2 class="wt-h">${esc(title)}</h2><p>${esc(text)}</p>
      <div class="av-dialog-actions"><button class="btn btn-primary" type="button" data-ok>${esc(okLabel)}</button><button class="btn btn-secondary" type="button" data-no>ยกเลิก</button></div></div>`;
    document.body.appendChild(ov);
    app().makeDialog(ov, { label: title });
    ov.querySelector('[data-no]').addEventListener('click', () => ov.remove());
    ov.querySelector('[data-ok]').addEventListener('click', () => { ov.remove(); fn(); });
    ov.querySelector('[data-ok]').focus();
  }

  /* ---------- ส่ง ---------- */
  async function doMove(body, btn = null) {
    if (S.busy) return;
    S.busy = true; if (btn) btn.disabled = true;
    try {
      const r = await api(`/wordtiles/games/${S.v.id}/move`, { method: 'POST', body: { ...body, version: S.v.version } });
      S.pending = []; S.pv = null; S.sel = null; S.cursor = null; S.exch = null;
      if (r.kind === 'play') app().toast(`${r.words.map((w) => w.word.toUpperCase()).join(', ')} +${r.score}${r.bingo ? ' · ครบ 7 ตัว!' : ''}`, 'success');
      else if (r.kind === 'exchange') app().toast(`แลกตัวแล้ว ${r.count} ตัว`, 'info');
      S.busy = false;
      S.seenMoves = r.view.moves.length;
      afterEnd(r);
    } catch (e) {
      app().toast(e.message || 'ส่งไม่สำเร็จ', 'error');
      if (e.data && e.data.code === 'STALE') refresh();
    } finally { S.busy = false; if (btn && btn.isConnected) btn.disabled = false; }
  }
  const submit = (btn) => doMove({ kind: 'play', tiles: S.pending.map(({ r, c, l, b }) => ({ r, c, l, b })) }, btn);
  async function resign() {
    if (S.busy) return; S.busy = true;
    try { const r = await api(`/wordtiles/games/${S.v.id}/resign`, { method: 'POST', body: {} }); S.busy = false; afterEnd(r); } catch (e) { app().toast(e.message, 'error'); } finally { S.busy = false; }
  }
  function afterEnd(r) {
    if (r.exp && r.exp.levelInfo && app().applyLevelInfo) app().applyLevelInfo(r.exp.levelInfo);
    setView(r.view); renderGame();
    if (r.view.status === 'finished') { stopPoll(); const el = S.root.querySelector('.wt-end'); if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  }

  /* ---------- แป้นพิมพ์ ---------- */
  document.addEventListener('keydown', (e) => {
    if (!onScreen() || S.mode !== 'game' || !canPlay() || S.exch) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (document.querySelector('.modal-overlay')) return;
    const k = e.key;
    if (/^[a-zA-Z]$/.test(k) && S.cursor && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const l = k.toLowerCase(); const used = usedIdx();
      let ri = S.order.find((i) => !used.has(i) && S.v.rack[i] === l);
      let blank = false;
      if (ri === undefined) { ri = S.order.find((i) => !used.has(i) && S.v.rack[i] === '?'); blank = ri !== undefined; }
      if (ri === undefined) { app().toast(`ไม่มีตัว ${k.toUpperCase()} ในมือ`, 'error'); e.preventDefault(); return; }
      e.preventDefault(); placeAt(ri, S.cursor.r, S.cursor.c, blank ? l : null); return;
    }
    if (k === 'Backspace' && S.pending.length) { e.preventDefault(); const p = S.pending.pop(); S.cursor = { r: p.r, c: p.c, dir: S.cursor ? S.cursor.dir : 'across' }; changed(); return; }
    if (k === 'Enter' && S.pending.length && S.pv && S.pv.ok) { e.preventDefault(); submit(null); return; }
    if (k === 'Escape' && S.pending.length) { e.preventDefault(); S.pending = []; S.pv = null; renderGame(); return; }
    if (S.cursor && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(k)) {
      e.preventDefault();
      const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[k];
      const r = Math.max(0, Math.min(S.v.size - 1, S.cursor.r + d[0])); const c = Math.max(0, Math.min(S.v.size - 1, S.cursor.c + d[1]));
      S.cursor = { r, c, dir: d[0] ? 'down' : 'across' }; renderGame();
      const el = S.root.querySelector(`.wt-cell[data-r="${r}"][data-c="${c}"]`); if (el) el.focus();
    }
  });

  /* ---------- WebSocket ---------- */
  function onMessage(msg) {
    if (msg.type === 'wt:update') {
      if (S.mode === 'game' && S.v && msg.id === S.v.id && msg.version > S.v.version && onScreen()) refresh();
      else if (S.mode === 'lobby' && onScreen()) lobby();
      return;
    }
    if (msg.type === 'wt:invite') {
      const name = msg.from && msg.from.name ? msg.from.name : 'เพื่อน';
      app().toast(`${name} ชวนคุณเล่น Word Tiles`, 'info', { action: { label: 'เข้าร่วม', onClick: () => acceptCode(msg.code) } });
      if (S.mode === 'lobby' && onScreen()) lobby();
      return;
    }
    if (msg.type === 'wt:exp') {
      if (msg.levelInfo && app().applyLevelInfo) app().applyLevelInfo(msg.levelInfo);
      if (S.v && msg.id === S.v.id && onScreen()) refresh();
    }
  }
  window.addEventListener('eq:screen', (e) => { if (e.detail && e.detail.id !== 'screen-wordtiles') { S.open = false; stopPoll(); } });

  window.EQWordTiles = { open, onMessage, _state: S };
}());
