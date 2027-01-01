/* =====================================================================
   v1.43.0 New Year Festival 2570 — "A New Chapter" — window.EQNewYear
   - Event Hub (#/new-year): นับถอยหลังวันปีใหม่ · ของขวัญต้อนรับ · ของขวัญวันปีใหม่ · เช็กอินรายวัน (ต้องเรียนก่อน) · เควสต์การเรียนรายวัน
     · ลิงก์กิจกรรมที่มีอยู่แล้ว (โคมอธิษฐาน · พลุในจุดพักใจ · World Raid) · รายการที่ยังไม่มีระบบจริงแสดงเป็น "เร็ว ๆ นี้" (ไม่มีปุ่มกด)
   - ผู้ดูแล: แก้วันเวลา/สวิตช์/ค่ารางวัล (PUT /api/admin/new-year — เซิร์ฟเวอร์ตรวจสิทธิ์จาก token)
   ทุกตัวเลข (Coin / EXP / ความคืบหน้า / สถานะ) มาจากเซิร์ฟเวอร์ (/api/new-year) — หน้าเว็บไม่คำนวณรางวัลเอง
   พลุในหัวหน้า: นุ่ม ไม่กะพริบแรง · ปิดได้ (ปุ่มในหน้า + ตั้งค่า "เอฟเฟกต์เคลื่อนไหว") · ลดการเคลื่อนไหว = ภาพนิ่ง
   ===================================================================== */
(function () {
  'use strict';
  const App = () => window.EQApp;
  const esc = (s) => (App() ? App().escapeHtml(String(s == null ? '' : s)) : String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const icon = (n, cls = 'icon-sm') => `<svg class="icon ${cls}" aria-hidden="true"><use href="/assets/icons/icons.svg#${n}"></use></svg>`;
  const coin = '<img class="coin-ico" src="/assets/coin/coin-sm.svg" alt="" aria-hidden="true" width="16" height="16">';
  const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const lsSet = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (_) { /* โหมดส่วนตัว */ } };
  const ST = { data: null, err: null, offset: 0, busy: new Set(), timer: null, fw: null };
  const now = () => Date.now() + ST.offset;

  async function load() {
    try {
      const d = await App().api('/new-year');
      ST.offset = Date.parse(d.serverNow) - Date.now(); ST.data = d; ST.err = null;
    } catch (e) { ST.err = (e && e.message) || 'โหลดกิจกรรมไม่สำเร็จ'; }
    return ST.data;
  }
  const fmtDate = (iso) => new Date(iso).toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: 'numeric' });
  function left(ms) {
    if (ms <= 0) return null;
    const d = Math.floor(ms / 86400000); const h = Math.floor((ms % 86400000) / 3600000); const m = Math.floor((ms % 3600000) / 60000); const s = Math.floor((ms % 60000) / 1000);
    return { d, h, m, s };
  }
  const pad = (n) => String(n).padStart(2, '0');

  /* ---------- ส่วนประกอบ ---------- */
  function countdownHtml(d) {
    const to = Date.parse(d.celebrationAt);
    const L = left(to - now());
    if (L) {
      return `<div class="nyh-count" role="timer" aria-label="นับถอยหลังสู่ปีใหม่ 2570">
        <span class="nyh-count-lbl">นับถอยหลังสู่ปีใหม่ 2570</span>
        <div class="nyh-count-cells" data-nyh-count>${[[L.d, 'วัน'], [L.h, 'ชม.'], [L.m, 'นาที'], [L.s, 'วินาที']].map(([v, u]) => `<span class="ny-cell"><b>${pad(v)}</b><small>${u}</small></span>`).join('')}</div>
      </div>`;
    }
    return `<div class="nyh-count is-done"><span class="nyh-count-lbl">ยินดีต้อนรับสู่ปีใหม่</span><b class="ny-hny" lang="en">Happy New Year 2570!</b></div>`;
  }
  const STATUS_TH = { scheduled: 'ยังไม่เริ่ม', active: 'กำลังจัด', claim_only: 'จบแล้ว · รับรางวัลค้างได้', ended: 'จบแล้ว', disabled: 'ปิดอยู่ชั่วคราว' };
  function hero(d) {
    const fwOn = d && d.flags && d.flags.ny_fireworks && lsGet('eq_ny_fw') !== 'off' && lsGet('eq_fest_fx') !== 'off';
    return `<header class="ny-hero">
      <canvas class="ny-fw" id="ny-fw" aria-hidden="true"></canvas>
      <div class="ny-clock" aria-hidden="true">${clockSvg()}</div>
      <div class="ny-hero-txt">
        <p class="ny-kicker" lang="en">A New Chapter</p>
        <h1 id="ny-title"><span lang="en">New Year 2570</span></h1>
        <p class="ny-dates">${d ? `${esc(fmtDate(d.startsAt))} – ${esc(fmtDate(new Date(Date.parse(d.endsAt) - 1000).toISOString()))} · <b>${esc(STATUS_TH[d.status] || '')}</b>` : ''}</p>
        ${d && d.status !== 'disabled' ? countdownHtml(d) : ''}
      </div>
      ${d && d.flags && d.flags.ny_fireworks ? `<button class="ny-fw-toggle" type="button" data-ny-fw aria-pressed="${fwOn ? 'true' : 'false'}">${icon(fwOn ? 'sparkles' : 'pause')} ${fwOn ? 'พลุ: เปิด' : 'พลุ: ปิด'}</button>` : ''}
    </header>`;
  }
  function clockSvg() {
    let ticks = '';
    for (let i = 0; i < 12; i += 1) { const a = (i * 30 - 90) * Math.PI / 180; const r1 = i % 3 === 0 ? 33 : 36; ticks += `<line x1="${(50 + Math.cos(a) * r1).toFixed(1)}" y1="${(50 + Math.sin(a) * r1).toFixed(1)}" x2="${(50 + Math.cos(a) * 41).toFixed(1)}" y2="${(50 + Math.sin(a) * 41).toFixed(1)}" stroke="#F3D987" stroke-width="${i % 3 === 0 ? 2.6 : 1.4}" stroke-linecap="round"/>`; }
    return `<svg viewBox="0 0 100 100"><defs><radialGradient id="nyc-f" cx=".4" cy=".35"><stop offset="0" stop-color="#2C3E92"/><stop offset="1" stop-color="#0B1240"/></radialGradient><linearGradient id="nyc-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF4C2"/><stop offset=".5" stop-color="#E8C45A"/><stop offset="1" stop-color="#A8781A"/></linearGradient></defs>
      <circle cx="50" cy="50" r="46" fill="url(#nyc-f)" stroke="url(#nyc-g)" stroke-width="4"/>${ticks}
      <line class="ny-hand-h" x1="50" y1="50" x2="50" y2="26" stroke="#FFF4C2" stroke-width="3.4" stroke-linecap="round"/>
      <line class="ny-hand-m" x1="50" y1="50" x2="50" y2="15" stroke="#FFF4C2" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="50" cy="50" r="3.6" fill="url(#nyc-g)"/></svg>`;
  }
  const frameSvg = (id) => `<svg class="ny-frame" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="38" fill="#1B2A6B"/><image href="/img/logo-fox-96.png" x="22" y="22" width="56" height="56"/><use href="/assets/frames/frames.svg#${esc(id)}"/></svg>`;
  function btn(key, label, attrs, enabled, cls = 'btn-primary') {
    const busy = ST.busy.has(key);
    return `<button class="btn ${cls} ny-btn" type="button" ${attrs} ${enabled && !busy ? '' : 'disabled'}>${busy ? '<span class="spinner" aria-hidden="true"></span> กำลังรับ…' : label}</button>`;
  }
  function giftCards(d) {
    const out = [];
    const s = d.starter;
    if (s && s.enabled) {
      out.push(`<article class="ny-card ny-gift">
        <div class="ny-gift-art">${frameSvg(s.frame)}</div>
        <div class="ny-card-body"><h3>ของขวัญต้อนรับ</h3>
          <p>กรอบโปรไฟล์ <b lang="en">Midnight 2570</b> + ${coin} ${esc(s.coins)} Coins · รับได้ครั้งเดียวต่อบัญชี</p>
          ${s.claimed ? `<span class="ny-state is-claimed">${icon('check')} รับแล้ว — ใส่กรอบได้ที่ ตู้เสื้อผ้า › กรอบโปรไฟล์</span>` : btn('starter', `${icon('gift')} รับของขวัญ`, 'data-ny-starter', s.canClaim)}
        </div></article>`);
    }
    const g = d.newYearGift;
    if (g && g.enabled) {
      out.push(`<article class="ny-card ny-gift">
        <div class="ny-gift-art"><span class="ny-title-chip" lang="en">${icon('sparkles', 'icon-xs')} New Beginning</span></div>
        <div class="ny-card-body"><h3>ของขวัญวันปีใหม่</h3>
          <p>ฉายา <b lang="en">New Beginning</b> + ${coin} ${esc(g.coins)} Coins · เปิดรับตั้งแต่ ${esc(fmtDate(g.opensAt))} จนจบกิจกรรม — <b>ไม่ต้องรอตอนเที่ยงคืน</b></p>
          ${g.claimed ? `<span class="ny-state is-claimed">${icon('check')} รับแล้ว — เลือกแสดงฉายาได้ที่หน้าโปรไฟล์</span>`
    : g.open ? btn('gift', `${icon('gift')} เปิดของขวัญปีใหม่`, 'data-ny-gift', g.canClaim) : `<span class="ny-state is-locked">${icon('lock')} ล็อกอยู่ — เปิดวันที่ 1 ม.ค. 2570</span>`}
        </div></article>`);
    }
    return out.join('');
  }
  function checkinCard(d) {
    const c = d.checkin;
    if (!c || !c.enabled) return '';
    const pct = Math.min(100, Math.round((c.correctToday / c.need) * 100));
    return `<article class="ny-card ny-checkin">
      <div class="ny-card-head">${icon('calendar-check')}<h3>เช็กอินรายวัน</h3><span class="ny-pill">${esc(c.days)} วันแล้ว</span></div>
      <p>ตอบให้ถูก ${esc(c.need)} ข้อวันนี้ (บทเรียนไหนก็ได้) แล้วกดเช็กอิน รับ ${coin} ${esc(c.coins)} Coins + ${esc(c.exp)} EXP · ขาดวันได้ ไม่รีเซ็ต</p>
      <div class="ny-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${esc(c.need)}" aria-valuenow="${esc(Math.min(c.correctToday, c.need))}" aria-label="ตอบถูกวันนี้"><i style="width:${pct}%"></i></div>
      <p class="ny-sub">วันนี้ตอบถูก ${esc(Math.min(c.correctToday, c.need))}/${esc(c.need)} ข้อ</p>
      ${c.claimedToday ? `<span class="ny-state is-claimed">${icon('check')} เช็กอินวันนี้แล้ว — พรุ่งนี้มาใหม่นะ</span>`
    : c.canClaim ? btn('checkin', `${icon('calendar-check')} เช็กอินวันนี้`, 'data-ny-checkin', true)
      : `<button class="btn btn-secondary ny-btn" type="button" data-ny-go="#/learn">${icon('book-open')} ไปฝึกอีก ${esc(Math.max(0, c.need - c.correctToday))} ข้อ</button>`}
    </article>`;
  }
  function questsCard(d) {
    if (!d.quests || !d.quests.length) return '';
    const b = d.bonus;
    return `<article class="ny-card ny-quests">
      <div class="ny-card-head">${icon('target')}<h3>เควสต์ปีใหม่วันนี้</h3><span class="ny-pill">เปลี่ยนทุกเที่ยงคืน</span></div>
      <ul class="ny-qlist">${d.quests.map((q) => `<li class="ny-q${q.claimed ? ' is-claimed' : q.done ? ' is-done' : ''}">
        <span class="ny-q-ic">${icon(q.icon)}</span>
        <div class="ny-q-body"><b lang="en">${esc(q.titleEn)}</b><span>${esc(q.titleTh)}${q.detail ? ` · ${esc(q.detail)}` : ''}</span>
          <div class="ny-bar sm" role="progressbar" aria-valuemin="0" aria-valuemax="${esc(q.target)}" aria-valuenow="${esc(q.progress)}" aria-label="${esc(q.titleTh)}"><i style="width:${Math.round((q.progress / q.target) * 100)}%"></i></div>
          <small>${esc(q.progress)}/${esc(q.target)} · ${coin} ${esc(q.coins)} · ${esc(q.exp)} EXP</small></div>
        <div class="ny-q-act">${q.claimed ? `<span class="ny-state is-claimed">${icon('check')} รับแล้ว</span>` : q.canClaim ? btn(`q:${q.id}`, 'รับรางวัล', `data-ny-claim="${esc(q.id)}"`, true) : `<button class="btn btn-secondary btn-sm" type="button" data-ny-go="${esc(q.go)}">ไปฝึก</button>`}</div>
      </li>`).join('')}</ul>
      ${b ? `<div class="ny-bonus${b.claimed ? ' is-claimed' : ''}">${icon('gift')}<span><b>${esc(b.titleTh)}</b> · ${coin} ${esc(b.coins)} · ${esc(b.exp)} EXP (${esc(b.progress)}/${esc(b.target)})</span>
        ${b.claimed ? `<span class="ny-state is-claimed">${icon('check')} รับแล้ว</span>` : btn('q:bonus', 'รับโบนัส', `data-ny-claim="${esc(b.id)}"`, b.canClaim, 'btn-secondary')}</div>` : ''}
    </article>`;
  }
  /* ---------- P1: My English Resolution ---------- */
  function resolutionCard(d) {
    const R = d.resolution;
    if (!R || !R.enabled) return '';
    const head = `<div class="ny-card-head">${icon('target')}<h3 lang="en">My English Resolution</h3><span class="ny-pill">ไม่ต้องทำติดกัน</span></div>`;
    const picker = (cur) => `<div class="ny-res-opts" role="radiogroup" aria-label="เลือกเป้าหมายปีใหม่">${R.options.map((o) => `<button type="button" role="radio" aria-checked="${o.id === cur ? 'true' : 'false'}" class="ny-res-opt${o.id === cur ? ' is-on' : ''}" data-ny-res="${esc(o.id)}" ${ST.busy.has('res') ? 'disabled' : ''}>${icon(o.icon)}<span><b lang="en">${esc(o.titleEn)}</b><small>${esc(o.titleTh)}</small></span></button>`).join('')}</div>`;
    if (!R.goal) {
      return `<article class="ny-card ny-res">${head}<p>เลือก 1 เป้าหมายภาษาอังกฤษสำหรับปีใหม่ ระบบนับ "วันที่ทำได้" จากการเรียนจริง ขาดวันได้ไม่ลงโทษ เปลี่ยนเป้าได้วันละครั้ง</p>${picker(null)}</article>`;
    }
    const cur = R.options.find((o) => o.id === R.goal) || {}; const T = R.today || { progress: 0, target: 1 };
    return `<article class="ny-card ny-res">${head}
      <div class="ny-res-cur">${icon(cur.icon || 'target')}<span><b lang="en">${esc(cur.titleEn)}</b><small>${esc(cur.titleTh)}</small></span></div>
      <div class="ny-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${esc(T.target)}" aria-valuenow="${esc(T.progress)}" aria-label="ความคืบหน้าวันนี้"><i style="width:${Math.round((T.progress / T.target) * 100)}%"></i></div>
      <p class="ny-sub">วันนี้ ${esc(T.progress)}/${esc(T.target)} ${T.met ? '· ทำได้แล้ว เก่งมาก' : ''} · ทำได้แล้วทั้งหมด <b>${esc(R.daysMet)}</b> วัน</p>
      ${T.met ? '' : `<button class="btn btn-secondary ny-btn" type="button" data-ny-go="${esc(T.go || cur.go)}">${icon('book-open')} ไปฝึกตามเป้าหมาย</button>`}
      <ul class="ny-miles">${R.milestones.map((m) => `<li class="${m.claimed ? 'is-claimed' : R.daysMet >= m.days ? 'is-done' : ''}"><span><b>${esc(m.days)} วัน</b> · ${coin} ${esc(m.coins)} · ${esc(m.exp)} EXP</span>
        ${m.claimed ? `<span class="ny-state is-claimed">${icon('check')} รับแล้ว</span>` : btn(`res:${m.id}`, 'รับ', `data-ny-resclaim="${esc(m.id)}"`, m.canClaim, 'btn-secondary btn-sm')}</li>`).join('')}</ul>
      ${R.canChange ? `<details class="ny-res-change"><summary>เปลี่ยนเป้าหมาย (วันละครั้ง · วันที่ทำได้แล้วนับตามเป้าใหม่)</summary>${picker(R.goal)}</details>` : '<p class="ny-sub">เปลี่ยนเป้าหมายได้อีกครั้งพรุ่งนี้</p>'}
    </article>`;
  }
  /* ---------- P1: Wishing Star Tree ---------- */
  function treeSvg(total, stage) {
    // ต้นสนดาว: ดาวที่แสดง = จำนวนจริง (สูงสุด 60 ดวงบนภาพ) · ไฟสว่างขึ้นตามขั้น
    const pts = [];
    const n = Math.min(60, total);
    for (let i = 0; i < n; i += 1) {
      const row = Math.floor(Math.sqrt(i * 2)); const y = 24 + row * 9.5; const half = 6 + row * 5.2;
      const k = ((i * 37) % 11) / 10; const x = 60 - half + k * half * 2;
      pts.push(`<circle cx="${x.toFixed(1)}" cy="${Math.min(y, 98).toFixed(1)}" r="${(1.6 + (i % 3) * 0.5).toFixed(1)}" fill="${i % 4 ? '#FFE9A8' : '#FFFFFF'}"/>`);
    }
    const glow = [0.15, 0.3, 0.45, 0.6, 0.75][Math.min(4, stage)];
    return `<svg viewBox="0 0 120 120" class="ny-tree-svg" role="img" aria-label="ต้นไม้ดาวอธิษฐาน มีดาว ${total} ดวง">
      <defs><radialGradient id="nyt-g"><stop offset="0" stop-color="#FFE9A8" stop-opacity="${glow}"/><stop offset="1" stop-color="#FFE9A8" stop-opacity="0"/></radialGradient></defs>
      <circle cx="60" cy="62" r="56" fill="url(#nyt-g)"/>
      <path d="M60 10 L92 58 L78 58 L102 96 L18 96 L42 58 L28 58 Z" fill="#17306B" stroke="#F3D987" stroke-width="1.6" stroke-linejoin="round"/>
      <rect x="54" y="96" width="12" height="14" rx="2" fill="#6B4A2B"/>
      <path d="M60 3 l2.6 5.4 5.9.9-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.9z" fill="#FFE29A"/>
      ${pts.join('')}</svg>`;
  }
  function treeCard(d) {
    const T = d.tree;
    if (!T || !T.enabled) return '';
    const today = T.todayWish ? T.wishes.find((w) => w.id === T.todayWish) : null;
    const next = T.stages.find((x) => x > T.total);
    return `<article class="ny-card ny-tree"><div class="ny-card-head">${icon('sparkles')}<h3 lang="en">Wishing Star Tree</h3><span class="ny-pill">${esc(T.total.toLocaleString('th-TH'))} ดวง</span></div>
      <div class="ny-tree-row">${treeSvg(T.total, T.stage)}
        <div class="ny-tree-txt"><p>เลือกคำอวยพรภาษาอังกฤษแล้วฝากดาวไว้บนต้นไม้ของทุกคน วันละ 1 ดวง${T.reward.coins ? ` · ได้ ${coin} ${esc(T.reward.coins)} Coins ถ้าวันนั้นตอบถูกแล้วอย่างน้อย ${esc(T.reward.needCorrect)} ข้อ` : ''}</p>
          <p class="ny-sub">ดาวของฉัน ${esc(T.myStars)} ดวง${next ? ` · อีก ${esc((next - T.total).toLocaleString('th-TH'))} ดวงต้นไม้จะสว่างขึ้น` : ' · ต้นไม้สว่างเต็มที่แล้ว'}</p></div></div>
      ${today ? `<p class="ny-state is-claimed">${icon('check')} วันนี้ฝากดาวแล้ว: <span lang="en">"${esc(today.en)}"</span></p>`
    : `<div class="ny-wishes" role="list">${T.wishes.map((w) => `<button type="button" role="listitem" class="ny-wish" data-ny-wish="${esc(w.id)}" ${T.canWish && !ST.busy.has('wish') ? '' : 'disabled'}><b lang="en">${esc(w.en)}</b><small>${esc(w.th)} · ${esc(w.count)} ดวง</small></button>`).join('')}</div>`}
    </article>`;
  }
  /* ---------- P1: Server Learning Goal ---------- */
  function goalCard(d) {
    const G = d.goal;
    if (!G || !G.enabled || !G.tiers || !G.tiers.length) return '';
    const max = G.tiers[G.tiers.length - 1].target;
    return `<article class="ny-card ny-goal"><div class="ny-card-head">${icon('users')}<h3 lang="en">Server Learning Goal</h3><span class="ny-pill">ช่วยกันทั้งเซิร์ฟเวอร์</span></div>
      <p>ทุกคำตอบที่ถูกของทุกคนในช่วงกิจกรรมช่วยกันเติมเป้า ถึงเป้าแล้วทุกคนที่เคยตอบถูกรับรางวัลได้</p>
      <div class="ny-goal-num"><b>${esc(G.correct.toLocaleString('th-TH'))}</b><small>คำตอบที่ถูกแล้ว</small></div>
      <div class="ny-bar ny-goal-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${esc(max)}" aria-valuenow="${esc(Math.min(G.correct, max))}" aria-label="ความคืบหน้าเป้าร่วม"><i style="width:${Math.min(100, (G.correct / max) * 100).toFixed(1)}%"></i>
        ${G.tiers.map((t) => `<span class="ny-goal-mark${t.reached ? ' is-on' : ''}" style="left:${((t.target / max) * 100).toFixed(1)}%"></span>`).join('')}</div>
      <ul class="ny-miles">${G.tiers.map((t) => `<li class="${t.claimed ? 'is-claimed' : t.reached ? 'is-done' : ''}"><span><b>${esc(t.target.toLocaleString('th-TH'))}</b> คำตอบ · ${coin} ${esc(t.coins)} · ${esc(t.exp)} EXP</span>
        ${t.claimed ? `<span class="ny-state is-claimed">${icon('check')} รับแล้ว</span>` : btn(`goal:${t.tier}`, t.reached ? 'รับ' : `${icon('lock', 'icon-xs')} ยังไม่ถึง`, `data-ny-goal="${esc(t.tier)}"`, t.canClaim, 'btn-secondary btn-sm')}</li>`).join('')}</ul>
      <p class="ny-sub">${G.eligible ? 'คุณช่วยเติมเป้าแล้ว รับรางวัลได้เมื่อถึงเป้า' : 'ตอบคำถามให้ถูกสัก 1 ข้อในช่วงกิจกรรม เพื่อร่วมรับรางวัล'}${G.by === 'auto' && G.active != null ? ` · เป้าตั้งจากผู้เล่นที่ฝึกจริงใน 7 วัน (${esc(G.active)} คน)` : ''}</p>
    </article>`;
  }
  /* ---------- P1: Letter to Future Me (ส่วนตัว) ---------- */
  function letterCard(d) {
    const L = d.letter;
    if (!L || !L.enabled) return '';
    const E = ST.letter;
    const head = `<div class="ny-card-head">${icon('mail')}<h3 lang="en">Letter to Future Me</h3><span class="ny-pill">${icon('lock', 'icon-xs')} ส่วนตัว</span></div>`;
    if (!E || !E.open) {
      return `<article class="ny-card ny-letter">${head}<p>เขียนจดหมายภาษาอังกฤษถึงตัวเองในอนาคต มีแม่แบบและคำศัพท์ช่วยตามระดับ A1–C1 · <b>เห็นได้เฉพาะคุณ</b> ไม่แสดงในแชทโลกหรือโปรไฟล์ แก้หรือลบได้ตลอด${L.rewarded ? '' : ` · เขียนครบ ${esc(L.rules.rewardMinWords)} คำครั้งแรกได้ ${coin} ${esc(L.rules.rewardCoins)} Coins + ${esc(L.rules.rewardExp)} EXP`}</p>
        <button class="btn btn-primary ny-btn" type="button" data-ny-letter-open>${icon('pencil')} ${L.written ? 'เปิดอ่าน / แก้จดหมาย' : 'เขียนจดหมาย'}</button></article>`;
    }
    if (E.loading) return `<article class="ny-card ny-letter">${head}<p><span class="spinner" aria-hidden="true"></span> กำลังเปิดจดหมาย…</p></article>`;
    const lv = E.level; const tpl = E.templates[lv];
    return `<article class="ny-card ny-letter is-open">${head}
      <div class="ny-letter-lv" role="radiogroup" aria-label="ระดับภาษา">${['A1', 'A2', 'B1', 'B2', 'C1'].map((x) => `<button type="button" role="radio" aria-checked="${x === lv ? 'true' : 'false'}" class="ny-chip${x === lv ? ' is-on' : ''}" data-ny-letter-lv="${x}">${x}</button>`).join('')}</div>
      <div class="ny-letter-hints"><span class="ny-sub">คำช่วยเขียน (${esc(lv)}) — แตะเพื่อเติม:</span>${tpl.words.map((w) => `<button type="button" class="ny-chip" lang="en" data-ny-letter-word="${esc(w)}">${esc(w)}</button>`).join('')}</div>
      <label class="ny-letter-lbl" for="ny-letter-body">จดหมายของฉัน <span class="ny-sub" id="ny-letter-count">${esc(E.words)} คำ · ${esc(E.body.length)}/${esc(E.rules.maxChars)}</span></label>
      <textarea id="ny-letter-body" class="ny-letter-ta" lang="en" maxlength="${esc(E.rules.maxChars)}" rows="9" spellcheck="true" placeholder="Dear Future Me, …">${esc(E.body)}</textarea>
      <div class="ny-letter-act">
        <button class="btn btn-secondary btn-sm" type="button" data-ny-letter-tpl>${icon('file-text', 'icon-xs')} ใส่แม่แบบ ${esc(lv)}</button>
        ${btn('letter', `${icon('save', 'icon-xs')} บันทึก`, 'data-ny-letter-save', E.canWrite)}
        ${E.saved ? `<button class="btn btn-ghost btn-sm ny-danger" type="button" data-ny-letter-del>${icon('trash-2', 'icon-xs')} ลบจดหมาย</button>` : ''}
        <button class="btn btn-ghost btn-sm" type="button" data-ny-letter-close>ปิด</button>
      </div>
      <p class="ny-sub">${icon('lock', 'icon-xs')} เก็บเป็นส่วนตัว ไม่มีใครเห็นนอกจากคุณ · ไม่ใช้ในการวิเคราะห์ใด ๆ · ลบแล้วหายจริง${E.updatedAt ? ` · บันทึกล่าสุด ${esc(new Date(E.updatedAt).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' }))}` : ''}</p>
    </article>`;
  }
  /* ---------- Vocabulary Hunt (ตาราง 8×8 · แตะช่องแรกแล้วแตะช่องสุดท้ายของคำ) ---------- */
  function cellsOf(at) { const out = []; const dr = Math.sign(at.r1 - at.r0); const dc = Math.sign(at.c1 - at.c0); const n = Math.max(Math.abs(at.r1 - at.r0), Math.abs(at.c1 - at.c0)); for (let k = 0; k <= n; k += 1) out.push(`${at.r0 + dr * k},${at.c0 + dc * k}`); return out; }
  function huntCard(d) {
    const H = d.hunt;
    if (!H || !H.enabled) return '';
    const foundCells = new Set(); H.words.forEach((w) => { if (w.found && w.at) cellsOf(w.at).forEach((c) => foundCells.add(c)); });
    const sel = ST.huntSel; const nFound = H.words.filter((w) => w.found).length;
    return `<article class="ny-card ny-hunt"><div class="ny-card-head">${icon('search')}<h3 lang="en">Vocabulary Hunt</h3><span class="ny-pill">${esc(nFound)}/${esc(H.words.length)} คำ</span></div>
      <p>หาคำภาษาอังกฤษจากความหมายในตาราง (อ่านจากซ้ายไปขวา แนวนอน แนวตั้ง หรือแนวทแยง) — <b>แตะตัวแรก แล้วแตะตัวสุดท้าย</b>ของคำ · ชุดใหม่ทุกวัน${H.done ? '' : ` · ครบ ${esc(H.words.length)} คำได้ ${coin} ${esc(H.reward.coins)} Coins + ${esc(H.reward.exp)} EXP`}</p>
      <div class="ny-hunt-wrap">
        <div class="ny-hunt-grid" role="grid" aria-label="ตารางค้นหาคำ ${esc(H.size)} คูณ ${esc(H.size)}" style="--n:${esc(H.size)}">${H.rows.map((row, r) => `<div role="row" class="ny-hunt-row">${row.split('').map((ch, c) => {
    const k = `${r},${c}`; const isSel = sel && sel.r === r && sel.c === c;
    return `<button type="button" role="gridcell" class="ny-hc${foundCells.has(k) ? ' is-found' : ''}${isSel ? ' is-sel' : ''}" data-ny-hc="${r},${c}" aria-label="แถว ${r + 1} ช่อง ${c + 1} ตัว ${ch}${isSel ? ' (เลือกเป็นตัวแรกแล้ว)' : ''}" ${H.canPlay && !H.done ? '' : 'disabled'}>${ch}</button>`;
  }).join('')}</div>`).join('')}</div>
        <ul class="ny-hunt-words">${H.words.map((w) => `<li class="${w.found ? 'is-found' : ''}">${w.found ? `${icon('check', 'icon-xs')}<span><b lang="en">${esc(w.w)}</b> · ${esc(w.th)}<small lang="en">${esc(w.ex)}</small></span>`
    : `${icon('search', 'icon-xs')}<span>${esc(w.th)} <small>ขึ้นต้นด้วย <b lang="en">${esc(w.first)}</b> · ${esc(w.len)} ตัวอักษร</small></span>`}</li>`).join('')}</ul>
      </div>
      <p class="ny-sub ny-hunt-last" id="ny-hunt-live" role="status">${ST.huntLast && !H.done ? `เจอแล้ว: <b lang="en">${esc(ST.huntLast)}</b>` : ''}</p>
      ${H.done ? `<p class="ny-state is-claimed">${icon('check')} หาครบแล้ววันนี้ เก่งมาก! พรุ่งนี้มีชุดใหม่</p>` : sel ? '<p class="ny-sub" role="status">เลือกตัวแรกแล้ว — แตะตัวสุดท้ายของคำ (แตะตัวเดิมอีกครั้งเพื่อยกเลิก)</p>' : ''}
    </article>`;
  }
  async function huntTap(r, c) {
    const sel = ST.huntSel;
    if (!sel) { ST.huntSel = { r, c }; render(); return; }
    if (sel.r === r && sel.c === c) { ST.huntSel = null; render(); return; }
    ST.huntSel = null;
    try {
      const res = await App().api('/new-year/hunt/find', { method: 'POST', body: { r1: sel.r, c1: sel.c, r2: r, c2: c } });
      ST.data.hunt = res.state;
      if (res.hit && !res.already) {
        if (res.reward) afterReward(res.reward, `เจอคำว่า ${res.word.w}! ครบทุกคำแล้ว`);
        else { const live = document.getElementById('ny-hunt-live'); if (live) live.textContent = `เจอแล้ว ${res.word.w} แปลว่า ${res.word.th}`; ST.huntLast = res.word.w; }
      } else if (res.already) App().toast('คำนี้เจอไปแล้ว', 'info');
      else App().toast('ยังไม่ใช่คำในรายการ ลองใหม่นะ', 'info');
    } catch (e) { App().toast(e.message || 'ลองใหม่อีกครั้ง', 'error'); }
    render();
  }
  /* ---------- New Year Story (5 ตอน · เปิดวันละตอน) ---------- */
  function storyCard(d) {
    const S = d.story;
    if (!S || !S.enabled) return '';
    const head = `<div class="ny-card-head">${icon('book-open')}<h3 lang="en">New Year Story</h3><span class="ny-pill">${esc(S.doneCount)}/${esc(S.chapters.length)} ตอน</span></div>`;
    const R = ST.story;
    if (R && R.loading) return `<article class="ny-card ny-story">${head}<p><span class="spinner" aria-hidden="true"></span> กำลังเปิดตอน…</p></article>`;
    if (R && R.ch) {
      const ch = R.ch; const res = R.result;
      return `<article class="ny-card ny-story is-open">${head}
        <h4 class="ny-story-h"><span lang="en">Chapter ${esc(ch.n)}: ${esc(ch.titleEn)}</span><small>${esc(ch.titleTh)}</small></h4>
        <div class="ny-story-text" lang="en">${ch.text.map((t) => `<p>${esc(t)}</p>`).join('')}</div>
        <ol class="ny-story-q">${ch.questions.map((q) => {
    const rr = res && res.results[q.i];
    return `<li><fieldset ${res ? 'disabled' : ''}><legend lang="en">${esc(q.i + 1)}. ${esc(q.q)}</legend>${q.o.map((o, oi) => {
      const cls = rr ? (oi === rr.answer ? ' is-right' : R.picks[q.i] === oi ? ' is-wrong' : '') : '';
      return `<label class="ny-opt${cls}"><input type="radio" name="nyq${q.i}" value="${oi}" data-ny-pick="${q.i}:${oi}" ${R.picks[q.i] === oi ? 'checked' : ''}><span lang="en">${esc(o)}</span></label>`;
    }).join('')}${rr ? `<p class="ny-why ${rr.correct ? 'ok' : 'no'}">${icon(rr.correct ? 'check' : 'info', 'icon-xs')} ${rr.correct ? 'ถูกต้อง' : 'ยังไม่ถูก'} — ${esc(rr.why)}</p>` : ''}</fieldset></li>`;
  }).join('')}</ol>
        ${res ? `<p class="ny-story-score" role="status"><b>${esc(res.score)}/${esc(res.of)}</b> ${res.perfect ? `เยี่ยมมาก!${res.reward ? ` ได้ ${coin} ${esc(res.reward.coins)} Coins` : ''}${res.bonus ? ` · อ่านครบ 5 ตอน รับโบนัส ${coin} ${esc(res.bonus.coins)}` : ''}` : 'อ่านอีกครั้งแล้วลองใหม่ได้เลย'}</p>` : ''}
        <div class="ny-letter-act">
          ${res ? (res.perfect ? '' : `<button class="btn btn-secondary btn-sm" type="button" data-ny-story-retry>${icon('refresh-cw', 'icon-xs')} ลองใหม่</button>`)
    : btn('story', `${icon('check', 'icon-xs')} ส่งคำตอบ`, 'data-ny-story-submit', R.picks.filter((x) => x !== undefined && x !== null).length === ch.questions.length)}
          <button class="btn btn-ghost btn-sm" type="button" data-ny-story-close>กลับไปรายชื่อตอน</button>
        </div></article>`;
    }
    return `<article class="ny-card ny-story">${head}
      <p>เรื่องสั้นภาษาอังกฤษ 5 ตอน ของจิ้งจอก Mika กับนาฬิกาเก่าประจำหมู่บ้าน เปิดวันละตอน (อ่านย้อนหลังได้) · ตอบคำถามถูกครบได้ ${coin} ${esc(S.reward.coins)} Coins + ${esc(S.reward.exp)} EXP ต่อตอน · อ่านครบ 5 ตอนรับโบนัส ${coin} ${esc(S.allBonus.coins)}</p>
      <ul class="ny-chapters">${S.chapters.map((c) => `<li><button type="button" class="ny-link" data-ny-story="${esc(c.n)}" ${c.unlocked ? '' : 'disabled'}>
        ${icon(c.done ? 'check' : c.unlocked ? 'book-open' : 'lock')}<span><b lang="en">${esc(c.n)}. ${esc(c.titleEn)}</b><small>${esc(c.titleTh)} · ${c.done ? 'อ่านจบแล้ว' : c.unlocked ? (c.best ? `ดีที่สุด ${esc(c.best)}/${esc(c.of)}` : 'ยังไม่ได้อ่าน') : `เปิด ${esc(fmtDate(c.opensAt))}`}</small></span>${c.unlocked ? icon('chevron-right') : ''}</button></li>`).join('')}</ul>
    </article>`;
  }
  async function openStory(n) {
    ST.story = { loading: true }; render();
    try { const ch = await App().api(`/new-year/story/${encodeURIComponent(n)}`); ST.story = { ch, picks: [], result: null }; }
    catch (e) { ST.story = null; App().toast(e.message || 'เปิดตอนนี้ไม่ได้', 'error'); }
    render();
    const h = document.querySelector('.ny-story-h'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: false }); }
  }

  /* ---------- New Year Collection 2570 ---------- */
  function colPreview(it) {
    if (it.kind === 'pframe') return frameSvg(it.id);
    if (it.kind === 'title') return `<span class="ny-title-chip" lang="en">${icon('sparkles', 'icon-xs')} ${esc(it.nameEn.replace(/ Title$/, ''))}</span>`;
    if (it.kind === 'pbg') return `<span class="pbg-thumb ny-col-pbg" data-pbg="${esc(it.id)}"></span>`;
    if (it.kind === 'cframe') return `<span class="cos-thumb-chat has-cf" data-cf="${esc(it.id)}"><span lang="en">Happy 2570!</span></span>`;
    return '';
  }
  function collectionCard(d) {
    const C = d.collection;
    if (!C || !C.enabled) return '';
    return `<article class="ny-card ny-col"><div class="ny-card-head">${icon('gem')}<h3 lang="en">New Year Collection 2570</h3><span class="ny-pill">${esc(C.ownedN)}/${esc(C.total)} ชิ้น</span></div>
      <p>ของสะสมปีใหม่ ได้จากกิจกรรมการเรียนใน Hub นี้ (ไม่มีขาย) · ทุกชิ้นใช้งานได้จริงในตู้เสื้อผ้า/โปรไฟล์ · ครบ ${esc(C.total)} ชิ้นรับตรา <b lang="en">Golden Clock 2570</b></p>
      <ul class="ny-col-grid">${C.items.map((it) => `<li class="${it.owned ? 'is-owned' : ''}">
        <div class="ny-col-art">${colPreview(it)}</div>
        <b lang="en">${esc(it.nameEn)}</b><small>${esc(it.how)}${it.target ? ` · ${esc(it.progress)}/${esc(it.target)} วัน` : ''}</small>
        ${it.owned ? `<span class="ny-state is-claimed">${icon('check', 'icon-xs')} มีแล้ว</span>` : it.claim ? btn(`col:${it.claim}`, 'รับ', `data-ny-col="${esc(it.claim)}"`, it.canClaim, 'btn-secondary btn-sm') : `<span class="ny-state is-locked">${icon('lock', 'icon-xs')} ยังไม่มี</span>`}
      </li>`).join('')}
        <li class="ny-col-badge ${C.badge.owned ? 'is-owned' : ''}"><div class="ny-col-art"><span class="ny-badge-ic">${icon('clock')}</span></div>
          <b lang="en">Golden Clock Badge</b><small>สะสมครบทั้ง ${esc(C.total)} ชิ้น</small>
          ${C.badge.owned ? `<span class="ny-state is-claimed">${icon('check', 'icon-xs')} มีแล้ว</span>` : btn('col:golden', 'รับตรา', 'data-ny-col="golden"', C.badge.canClaim, 'btn-primary btn-sm')}</li>
      </ul></article>`;
  }

  /* v1.43.0 รอบ 5 ชุด Avatar 3D ปีใหม่ — รางวัลจากการเรียนจริง (ซื้อไม่ได้) · ภาพย่อจากโมเดล 3D จริง */
  function avatarCard(d) {
    const A = d.avatar;
    if (!A || !A.enabled) return '';
    return `<article class="ny-card ny-av"><div class="ny-card-head">${icon('shirt')}<h3>ชุด Avatar 3D ปีใหม่</h3><span class="ny-pill">รางวัลกิจกรรม</span></div>
      <p>สวมได้จริงในตัวละคร 3D (ตู้เสื้อผ้า › แต่งตัว) · ไม่มีขาย · ได้แล้วเป็นของถาวร · นับวันที่ทำได้จริงในช่วงกิจกรรม ไม่ต้องติดกัน</p>
      <ul class="ny-av-grid">${A.items.map((it) => `<li class="${it.owned ? 'is-owned' : ''}">
        <div class="ny-av-art">${it.thumbnailUrl ? `<img src="${esc(it.thumbnailUrl)}" alt="" loading="lazy" width="120" height="120">` : icon(it.slot === 'hat' ? 'party-popper' : 'shirt')}</div>
        <div class="ny-av-txt"><b lang="en">${esc(it.nameEn)}</b><small>${esc(it.nameTh)}</small>
          <span class="ny-av-how">${esc(it.how)}</span>
          <span class="ny-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${esc(it.target)}" aria-valuenow="${esc(it.progress)}" aria-label="${esc(it.how)}"><i style="width:${Math.round((100 * it.progress) / it.target)}%"></i></span>
          <small>${esc(it.progress)}/${esc(it.target)} วัน</small></div>
        <div class="ny-av-act">${it.owned ? `<span class="ny-state is-claimed">${icon('check', 'icon-xs')} มีแล้ว</span><a class="btn btn-ghost btn-sm" href="#/avatar">สวมเลย</a>`
          : btn(`av:${it.claim}`, 'รับชุด', `data-ny-av="${esc(it.claim)}"`, it.canClaim, 'btn-primary btn-sm')}</div>
      </li>`).join('')}</ul></article>`;
  }

  const countWords = (t) => (String(t).match(/[A-Za-z]+(?:['’][A-Za-z]+)?/g) || []).length;
  async function openLetter() {
    ST.letter = { open: true, loading: true }; render();
    try {
      const r = await App().api('/new-year/letter');
      ST.letter = { open: true, loading: false, templates: r.templates, rules: r.rules, canWrite: r.canWrite, level: r.letter ? r.letter.level : 'A2',
        body: r.letter ? r.letter.body : '', words: r.letter ? r.letter.words : 0, saved: Boolean(r.letter), updatedAt: r.letter ? r.letter.updatedAt : null };
    } catch (e) { ST.letter = null; App().toast(e.message || 'เปิดจดหมายไม่สำเร็จ', 'error'); }
    render();
    const ta = document.getElementById('ny-letter-body'); if (ta) ta.focus();
  }
  function letterSync() { const ta = document.getElementById('ny-letter-body'); if (ta && ST.letter) { ST.letter.body = ta.value; ST.letter.words = countWords(ta.value); } }

  function linksCard() {
    const items = [
      { go: '#/festival/newyear-2027', icon: 'sparkles', en: 'Wish Lanterns', th: 'จุดโคมอธิษฐาน 7 ดวง (31 ธ.ค. – 10 ม.ค.) · รับกรอบ Wish Lantern + ฉายา New Year Spark' },
      { go: '#/calm', icon: 'leaf', en: 'Countdown in จุดพักใจ', th: 'นาฬิกานับถอยหลังคืน 31 ธ.ค. · พลุเที่ยงคืน และรอบเย็น 1 ม.ค. สำหรับคนที่นอนเร็ว · ลอยโคมริมสะพาน' },
      { go: '#/raid', icon: 'swords', en: 'World Raid — Chronos', th: 'บอสเทศกาล Chronos ผู้พิทักษ์กาลเวลา · ตอบคำถามภาษาอังกฤษช่วยกันทั้งเซิร์ฟเวอร์ 3 เฟส · ล้มได้กรอบ Chronos + ตรา Guardian of Time 2570' },
    ];
    return `<article class="ny-card ny-links"><div class="ny-card-head">${icon('party-popper')}<h3>กิจกรรมปีใหม่ที่เล่นได้แล้ว</h3></div>
      <ul>${items.map((x) => `<li><button type="button" class="ny-link" data-ny-go="${esc(x.go)}">${icon(x.icon)}<span><b lang="en">${esc(x.en)}</b><small>${esc(x.th)}</small></span>${icon('chevron-right')}</button></li>`).join('')}</ul></article>`;
  }
  function soonCard(d) {
    const list = (d.comingSoon || []).filter((c) => !c.enabled);
    if (!list.length) return '';
    return `<article class="ny-card ny-soon"><div class="ny-card-head">${icon('clock')}<h3>เร็ว ๆ นี้</h3><span class="ny-pill">ยังไม่เปิด</span></div>
      <p class="ny-sub">กิจกรรมเหล่านี้กำลังพัฒนา จะเปิดเมื่อพร้อมและทดสอบครบแล้วเท่านั้น</p>
      <ul class="ny-soon-list">${list.map((c) => `<li>${icon(c.icon)}<span><b lang="en">${esc(c.titleEn)}</b><small>${esc(c.titleTh)}</small></span></li>`).join('')}</ul></article>`;
  }

  function render() {
    const host = document.getElementById('ny-root');
    if (!host) return;
    const d = ST.data;
    if (!d) {
      host.innerHTML = `<div class="ny-hub">${hero(null)}<div class="ny-state-box">${ST.err ? `<p>${esc(ST.err)}</p><button class="btn btn-secondary" type="button" data-ny-reload>${icon('refresh-cw')} ลองใหม่</button>` : '<span class="spinner" aria-hidden="true"></span> กำลังโหลดกิจกรรม…'}</div></div>`;
      return;
    }
    let body = '';
    if (d.status === 'disabled') body = `<div class="ny-state-box">${icon('pause')}<p>กิจกรรมปีใหม่ปิดอยู่ชั่วคราว</p></div>`;
    else if (d.status === 'scheduled') body = `<div class="ny-state-box">${icon('clock')}<p>กิจกรรมเริ่ม ${esc(fmtDate(d.startsAt))} — กลับมาเจอกันนะ</p></div>`;
    else if (d.status === 'ended') body = `<div class="ny-state-box">${icon('flag')}<p>กิจกรรมปีใหม่ 2570 จบแล้ว ขอบคุณที่มาร่วมสนุกกัน</p></div>`;
    else {
      body = `${d.status === 'claim_only' ? `<p class="ny-note">${icon('info')} กิจกรรมจบแล้ว — รับรางวัลของขวัญที่ยังไม่ได้รับได้ถึง ${esc(fmtDate(new Date(Date.parse(d.claimUntil) - 1000).toISOString()))}</p>` : ''}
        <section class="ny-grid" aria-label="ของขวัญ">${giftCards(d)}</section>
        <section class="ny-grid ny-grid-2" aria-label="กิจกรรมรายวัน">${d.status === 'active' ? checkinCard(d) + questsCard(d) : ''}</section>
        <section class="ny-grid ny-grid-2" aria-label="เป้าหมายปีใหม่">${resolutionCard(d)}${goalCard(d)}</section>
        <section class="ny-grid" aria-label="ของสะสมปีใหม่">${collectionCard(d)}</section>
        <section class="ny-grid" aria-label="ชุด Avatar ปีใหม่">${avatarCard(d)}</section>
        <section class="ny-grid ny-grid-2" aria-label="กิจกรรมภาษาอังกฤษ">${huntCard(d)}${storyCard(d)}</section>
        <section class="ny-grid ny-grid-2" aria-label="ต้นไม้ดาวและจดหมาย">${treeCard(d)}${letterCard(d)}</section>
        <section class="ny-grid ny-grid-2" aria-label="กิจกรรมอื่น">${linksCard()}${soonCard(d)}</section>
        <p class="ny-foot">${icon('shield-check')} ทุกรางวัลคำนวณที่เซิร์ฟเวอร์จากการเรียนจริง · ไม่มีการสุ่ม ไม่มีการขายโอกาส · ไม่ต้องเล่นต่อเนื่องทุกวัน</p>`;
    }
    host.innerHTML = `<div class="ny-hub">${hero(d)}${body}</div>`;
    startFireworks();
  }

  function tick() {
    const d = ST.data; const cells = document.querySelector('[data-nyh-count]');
    if (!d || !cells) return;
    const L = left(Date.parse(d.celebrationAt) - now());
    if (!L) { render(); return; }
    const v = [L.d, L.h, L.m, L.s];
    cells.querySelectorAll('.ny-cell b').forEach((b, i) => { const t = pad(v[i]); if (b.textContent !== t) b.textContent = t; });
  }

  /* ---------- พลุนุ่ม ๆ (Canvas เล็กเฉพาะหัวหน้า · ไม่มีแฟลชทั้งจอ · หยุดเมื่อออกจากหน้า/ซ่อนแท็บ/ลดการเคลื่อนไหว) ---------- */
  function stopFireworks() { if (ST.fw) { cancelAnimationFrame(ST.fw.raf); ST.fw = null; } }
  function startFireworks() {
    stopFireworks();
    const cv = document.getElementById('ny-fw'); const d = ST.data;
    if (!cv || !d || !d.flags || !d.flags.ny_fireworks || lsGet('eq_ny_fw') === 'off' || lsGet('eq_fest_fx') === 'off' || reduced()) return;
    const g = cv.getContext('2d'); const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = () => cv.clientWidth; const H = () => cv.clientHeight;
    cv.width = Math.round(W() * dpr); cv.height = Math.round(H() * dpr);
    const COLORS = ['#FFE29A', '#F3D987', '#BFD3FF', '#FFC8D8', '#FFFFFF'];
    const sparks = []; let next = 0; let last = performance.now();
    const fw = { raf: 0 }; ST.fw = fw;
    const burst = () => {
      const x = W() * (0.15 + Math.random() * 0.7); const y = H() * (0.18 + Math.random() * 0.35); const col = COLORS[Math.floor(Math.random() * COLORS.length)];
      const n = 26 + Math.floor(Math.random() * 14);
      for (let i = 0; i < n; i += 1) { const a = (i / n) * Math.PI * 2; const sp = 34 + Math.random() * 30; sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1.6 + Math.random() * 0.6, age: 0, col }); }
    };
    const frame = (t) => {
      if (ST.fw !== fw) return;
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      if (!document.hidden) {
        if (t > next) { burst(); next = t + 1400 + Math.random() * 1400; }
        g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W(), H());
        for (let i = sparks.length - 1; i >= 0; i -= 1) {
          const p = sparks[i]; p.age += dt; if (p.age > p.life) { sparks.splice(i, 1); continue; }
          p.vy += 16 * dt; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx * dt; p.y += p.vy * dt;
          const k = 1 - p.age / p.life;   // ค่อย ๆ จาง (ไม่กะพริบ)
          g.globalAlpha = 0.75 * k; g.fillStyle = p.col; g.beginPath(); g.arc(p.x, p.y, 1.6 + k, 0, Math.PI * 2); g.fill();
        }
        g.globalAlpha = 1;
      }
      fw.raf = requestAnimationFrame(frame);
    };
    fw.raf = requestAnimationFrame(frame);
  }

  /* ---------- เปิดหน้า / การกระทำ ---------- */
  async function open() {
    if (!App()) return;
    App().showScreen('screen-newyear'); App().rememberOrigin('new-year');
    if (!ST.data) render();
    await load(); render();
    const h = document.getElementById('ny-title'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    clearInterval(ST.timer); ST.timer = setInterval(tick, 1000);
  }
  function close() { clearInterval(ST.timer); ST.timer = null; stopFireworks(); }
  window.addEventListener('eq:screen', (e) => { if (e.detail && e.detail.id !== 'screen-newyear') close(); });

  function afterReward(r, label) {
    if (r.levelInfo && App().applyLevelInfo) App().applyLevelInfo(r.levelInfo, r.leveledUp);
    if (window.EQAvatar && window.EQAvatar.checkCoins) window.EQAvatar.checkCoins(0);
    App().toast(`${label}${r.coins ? ` +${r.coins} Coins` : ''}${r.exp ? ` · +${r.exp} EXP` : ''}`, 'success');
  }
  async function act(key, fn) {
    if (ST.busy.has(key)) return;
    letterSync(); ST.busy.add(key); render();
    try { await fn(); } catch (e) { App().toast((e && e.message) || 'ทำรายการไม่สำเร็จ', 'error'); }
    finally { ST.busy.delete(key); await load(); render(); }
  }
  document.addEventListener('change', (e) => {
    const pk = e.target.dataset && e.target.dataset.nyPick;
    if (!pk || !ST.story || ST.story.result) return;
    const [qi, oi] = pk.split(':').map(Number); ST.story.picks[qi] = oi;
    const sb = document.querySelector('[data-ny-story-submit]');
    if (sb) sb.disabled = ST.story.picks.filter((x) => x !== undefined && x !== null).length !== ST.story.ch.questions.length;
  });
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'ny-letter-body' || !ST.letter) return;
    letterSync();
    const c = document.getElementById('ny-letter-count'); if (c) c.textContent = `${ST.letter.words} คำ · ${ST.letter.body.length}/${ST.letter.rules.maxChars}`;
  });
  document.addEventListener('click', (e) => {
    const AV = e.target.closest('[data-ny-av]');
    if (AV && App()) { const w = AV.dataset.nyAv; act(`av:${w}`, async () => { await App().api(`/new-year/avatar/${encodeURIComponent(w)}/claim`, { method: 'POST' }); App().toast('ได้ชุดใหม่แล้ว — ไปสวมได้ที่หน้าแต่งตัว', 'success'); }); return; }
    const CO = e.target.closest('[data-ny-col]');
    if (CO && App()) { const w = CO.dataset.nyCol; act(`col:${w}`, async () => { const r = await App().api(`/new-year/collection/${encodeURIComponent(w)}/claim`, { method: 'POST' }); if (w === 'golden') App().toast('ได้ตรา Golden Clock 2570 แล้ว! สะสมครบทั้งชุด', 'success'); else afterReward(r, 'ได้กรอบแชท Midnight Gold แล้ว!'); }); return; }
    const HS = e.target.closest('[data-ny-hc], [data-ny-story], [data-ny-story-close], [data-ny-story-submit], [data-ny-story-retry]');
    if (HS && App()) {
      if (HS.dataset.nyHc) { const [r, c] = HS.dataset.nyHc.split(',').map(Number); huntTap(r, c); return; }
      if (HS.dataset.nyStory) { openStory(HS.dataset.nyStory); return; }
      if (HS.hasAttribute('data-ny-story-close')) { ST.story = null; render(); load().then(render); return; }
      if (HS.hasAttribute('data-ny-story-retry')) { ST.story.result = null; ST.story.picks = []; render(); return; }
      if (HS.hasAttribute('data-ny-story-submit')) {
        const R = ST.story; ST.busy.add('story'); render();
        App().api(`/new-year/story/${R.ch.n}/answer`, { method: 'POST', body: { answers: R.picks } }).then((res) => {
          R.result = res;
          if (res.reward) afterReward(res.reward, `ตอบถูกครบ! ตอนที่ ${R.ch.n}`);
          if (res.bonus) afterReward(res.bonus, 'อ่านครบ 5 ตอนแล้ว! โบนัส');
        }).catch((err) => App().toast(err.message || 'ส่งคำตอบไม่สำเร็จ', 'error')).finally(() => { ST.busy.delete('story'); render(); });
        return;
      }
    }
    const L = e.target.closest('[data-ny-res], [data-ny-resclaim], [data-ny-wish], [data-ny-goal], [data-ny-letter-open], [data-ny-letter-close], [data-ny-letter-lv], [data-ny-letter-word], [data-ny-letter-tpl], [data-ny-letter-save], [data-ny-letter-del]');
    if (L && App()) {
      if (L.dataset.nyRes) { act('res', async () => { await App().api('/new-year/resolution', { method: 'POST', body: { goal: L.dataset.nyRes } }); App().toast('ตั้งเป้าหมายปีใหม่แล้ว สู้ ๆ นะ', 'success'); }); return; }
      if (L.dataset.nyResclaim) { const id = L.dataset.nyResclaim; act(`res:${id}`, async () => afterReward(await App().api(`/new-year/resolution/${encodeURIComponent(id)}/claim`, { method: 'POST' }), 'รับรางวัลเป้าหมายแล้ว!')); return; }
      if (L.dataset.nyWish) { act('wish', async () => { const r = await App().api('/new-year/wish', { method: 'POST', body: { wishId: Number(L.dataset.nyWish) } }); if (r.coins) afterReward(r, 'ฝากดาวแล้ว!'); else App().toast(`ฝากดาวแล้ว! ${r.noCoinReason || ''}`, 'success'); }); return; }
      if (L.dataset.nyGoal) { const tier = L.dataset.nyGoal; act(`goal:${tier}`, async () => afterReward(await App().api(`/new-year/goal/${encodeURIComponent(tier)}/claim`, { method: 'POST' }), 'รับรางวัลเป้าร่วมแล้ว!')); return; }
      if (L.hasAttribute('data-ny-letter-open')) { openLetter(); return; }
      if (L.hasAttribute('data-ny-letter-close')) { ST.letter = null; render(); load().then(render); return; }
      if (L.dataset.nyLetterLv) { letterSync(); ST.letter.level = L.dataset.nyLetterLv; render(); return; }
      if (L.dataset.nyLetterWord) {
        const ta = document.getElementById('ny-letter-body'); if (!ta) return;
        const w = L.dataset.nyLetterWord; const a = ta.selectionStart; const b2 = ta.selectionEnd; const pre = ta.value.slice(0, a);
        const ins = `${pre && !/\s$/.test(pre) ? ' ' : ''}${w} `;
        ta.setRangeText(ins, a, b2, 'end'); ta.focus(); ta.dispatchEvent(new Event('input', { bubbles: true })); return;
      }
      if (L.hasAttribute('data-ny-letter-tpl')) {
        const ta = document.getElementById('ny-letter-body'); if (!ta) return;
        const tpl = ST.letter.templates[ST.letter.level].starter;
        ta.value = ta.value.trim() ? `${ta.value.trim()}\n\n${tpl}` : tpl; ta.focus(); ta.dispatchEvent(new Event('input', { bubbles: true })); return;
      }
      if (L.hasAttribute('data-ny-letter-save')) {
        letterSync(); const E = ST.letter;
        if (!E.body.trim()) { App().toast('เขียนจดหมายก่อนบันทึกนะ', 'error'); return; }
        ST.busy.add('letter'); render();
        App().api('/new-year/letter', { method: 'PUT', body: { level: E.level, body: E.body } }).then((r) => {
          Object.assign(ST.letter, { saved: true, updatedAt: r.letter.updatedAt, body: r.letter.body, words: r.letter.words });
          if (r.reward) afterReward(r.reward, 'บันทึกจดหมายแล้ว! ได้รางวัลเขียนครบ'); else App().toast('บันทึกจดหมายแล้ว (เก็บเป็นส่วนตัว)', 'success');
        }).catch((err) => App().toast(err.message || 'บันทึกไม่สำเร็จ', 'error')).finally(() => { ST.busy.delete('letter'); render(); });
        return;
      }
      if (L.hasAttribute('data-ny-letter-del')) {
        // ยืนยัน 2 จังหวะในปุ่มเดียว (ไม่ใช้กล่อง confirm ของเบราว์เซอร์)
        if (L.dataset.armed !== '1') { L.dataset.armed = '1'; L.classList.add('is-armed'); L.innerHTML = `${icon('trash-2', 'icon-xs')} กดอีกครั้งเพื่อลบถาวร (กู้คืนไม่ได้)`; setTimeout(() => { if (L.isConnected && L.dataset.armed === '1') { L.dataset.armed = ''; L.classList.remove('is-armed'); L.innerHTML = `${icon('trash-2', 'icon-xs')} ลบจดหมาย`; } }, 5000); return; }
        App().api('/new-year/letter', { method: 'DELETE' }).then(async () => { ST.letter = null; App().toast('ลบจดหมายแล้ว', 'success'); await load(); render(); }).catch((err) => App().toast(err.message || 'ลบไม่สำเร็จ', 'error'));
        return;
      }
    }
    const t = e.target.closest('[data-ny-starter], [data-ny-gift], [data-ny-checkin], [data-ny-claim], [data-ny-go], [data-ny-fw], [data-ny-reload], #ny-back');
    if (!t || !App()) return;
    if (t.id === 'ny-back') { App().goBackFrom('new-year'); return; }
    if (t.hasAttribute('data-ny-reload')) { ST.err = null; render(); load().then(render); return; }
    if (t.dataset.nyGo) { window.location.hash = t.dataset.nyGo; return; }
    if (t.hasAttribute('data-ny-fw')) { lsSet('eq_ny_fw', lsGet('eq_ny_fw') === 'off' ? null : 'off'); render(); return; }
    if (t.hasAttribute('data-ny-starter')) { act('starter', async () => afterReward(await App().api('/new-year/starter', { method: 'POST' }), 'รับของขวัญต้อนรับแล้ว! กรอบ Midnight 2570')); return; }
    if (t.hasAttribute('data-ny-gift')) { act('gift', async () => afterReward(await App().api('/new-year/gift', { method: 'POST' }), 'สวัสดีปีใหม่ 2570! ได้ฉายา New Beginning')); return; }
    if (t.hasAttribute('data-ny-checkin')) { act('checkin', async () => afterReward(await App().api('/new-year/checkin', { method: 'POST' }), 'เช็กอินแล้ว!')); return; }
    if (t.dataset.nyClaim) {
      const id = t.dataset.nyClaim;
      act(id === 'nyAllClear' ? 'q:bonus' : `q:${id}`, async () => afterReward(await App().api(`/new-year/quests/${encodeURIComponent(id)}/claim`, { method: 'POST' }), 'รับรางวัลเควสต์แล้ว!'));
    }
  });

  /* ---------- ผู้ดูแล: วันเวลา · สวิตช์ · ค่ารางวัล ---------- */
  const FLAG_TH = { ny_hub: 'Event Hub ปีใหม่', ny_avatar_items: 'ชุด Avatar 3D ปีใหม่ (รางวัลกิจกรรม)', ny_music: 'เพลงปีใหม่ทั้งแอป', ny_theme: 'ธีมปีใหม่อัตโนมัติ (ทั้งแอป)', ny_snow: 'หิมะตก (ตามการตั้งค่าผู้ใช้)', ny_fireworks: 'พลุนุ่มในหน้า Hub',
    ny_checkin: 'เช็กอินรายวัน', ny_quests: 'เควสต์รายวัน', ny_rewards: 'ของขวัญต้อนรับ', ny_newyear_gift: 'ของขวัญวันปีใหม่',
    ny_resolution: 'My English Resolution', ny_wish_tree: 'Wishing Star Tree', ny_story: 'New Year Story (P1)', ny_server_goal: 'Server Learning Goal',
    ny_collection: 'New Year Collection (P1)', ny_raid_chronos: 'World Raid Chronos (บอสเทศกาล)', ny_letter: 'Letter to Future Me', ny_vocab_hunt: 'Vocabulary Hunt (P1)' };
  const REWARD_TH = { checkinCoins: 'Coin เช็กอิน/วัน', checkinExp: 'EXP เช็กอิน/วัน', starterCoins: 'Coin ของขวัญต้อนรับ', giftCoins: 'Coin ของขวัญวันปีใหม่' };
  const toLocal = (iso) => new Date(Date.parse(iso) + 7 * 3600000).toISOString().slice(0, 16);
  const fromLocal = (v) => `${v}:00+07:00`;
  async function mountAdmin() {
    const box = document.getElementById('admin-ny-body');
    if (!box || !App()) return;
    let d;
    try { d = await App().api('/admin/new-year'); } catch (e) { box.innerHTML = `<p class="form-error">${esc(e.message || 'โหลดไม่สำเร็จ')}</p>`; return; }
    const s = d.settings;
    box.innerHTML = `<p>สถานะตอนนี้: <b>${esc(STATUS_TH[d.status] || d.status)}</b> · ผู้เล่นที่เช็กอิน ${esc(d.stats.players)} คน · เช็กอิน ${esc(d.stats.checkins)} · รับเควสต์ ${esc(d.stats.quest_claims)} · ของขวัญต้อนรับ ${esc(d.stats.starters)} · ของขวัญวันปีใหม่ ${esc(d.stats.newyear_gifts)}</p>
      <form id="admin-ny-form" class="admin-xmas-form">
        <label class="fest-switch"><input type="checkbox" name="enabled" role="switch" ${s.enabled ? 'checked' : ''}><span class="fest-switch-ui" aria-hidden="true"></span><span class="fest-switch-text"><b>เปิดกิจกรรมปีใหม่ 2570</b></span></label>
        <div class="admin-xmas-dates">${[['startsAt', 'เริ่ม'], ['celebrationAt', 'เวลาปีใหม่ (นับถอยหลัง/ของขวัญวันปีใหม่)'], ['endsAt', 'จบ'], ['claimUntil', 'รับรางวัลค้างได้ถึง']].map(([k, n]) => `<label>${n} (เวลาไทย)<input type="datetime-local" name="${k}" value="${esc(toLocal(s[k]))}" required></label>`).join('')}</div>
        <fieldset><legend>สวิตช์ฟีเจอร์ (ปิด = ซ่อนส่วนนั้นจากผู้เล่นภายในไม่กี่นาที)</legend>${d.flagKeys.map((k) => `<label class="admin-xmas-flag"><input type="checkbox" name="flag:${esc(k)}" ${s.flags[k] ? 'checked' : ''} ${d.p1Flags.includes(k) ? 'disabled' : ''}> ${esc(FLAG_TH[k] || k)}</label>`).join('')}</fieldset>
        <div class="admin-xmas-dates">${d.rewardKeys.map((k) => `<label>${esc(REWARD_TH[k] || k)}<input type="number" min="0" max="500" step="1" name="rw:${esc(k)}" value="${esc(s.rewards[k])}" required></label>`).join('')}</div>
        <fieldset><legend>เป้าร่วมทั้งเซิร์ฟเวอร์ (คำตอบที่ถูก · ตอนนี้ ${esc(Number(d.goalCorrect || 0).toLocaleString('th-TH'))}) — ${s.serverGoal ? `ตั้งโดย${s.serverGoal.by === 'admin' ? 'ผู้ดูแล' : `ระบบ (ผู้เล่น Active ${esc(s.serverGoal.active)} คน)`}` : 'ระบบจะคำนวณจากผู้เล่น Active เมื่อมีคนเปิด Hub ครั้งแรก'}</legend>
          <div class="admin-xmas-dates">${[0, 1, 2, 3].map((i) => `<label>เป้าขั้น ${i + 1}<input type="number" min="10" max="10000000" step="1" name="goal:${i}" value="${esc(s.serverGoal ? s.serverGoal.tiers[i] : '')}" placeholder="อัตโนมัติ"></label>`).join('')}</div></fieldset>
        <button class="btn btn-primary" type="submit">บันทึก</button> <span class="admin-xmas-msg" role="status"></span>
      </form>
      ${d.log && d.log.length ? `<p class="au-note">แก้ล่าสุด: ${d.log.map((l) => `${esc(new Date(l.created_at).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' }))} (${esc(l.username || '-')})`).join(' · ')}</p>` : ''}`;
    box.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target; const msg = f.querySelector('.admin-xmas-msg');
      const body = { enabled: f.enabled.checked, flags: {}, rewards: {} };
      for (const k of ['startsAt', 'celebrationAt', 'endsAt', 'claimUntil']) body[k] = fromLocal(f.elements[k].value);
      d.flagKeys.forEach((k) => { const el = f.elements[`flag:${k}`]; if (el && !el.disabled) body.flags[k] = el.checked; });
      d.rewardKeys.forEach((k) => { body.rewards[k] = Number(f.elements[`rw:${k}`].value); });
      const g = [0, 1, 2, 3].map((i) => f.elements[`goal:${i}`].value.trim());
      if (g.every((v) => v !== '') && (!s.serverGoal || g.some((v, i) => Number(v) !== s.serverGoal.tiers[i]))) body.serverGoalTiers = g.map(Number);
      try { await App().api('/admin/new-year', { method: 'PUT', body }); msg.textContent = 'บันทึกแล้ว — ผู้เล่นเห็นผลภายใน ~2 นาที'; App().toast('บันทึกการตั้งค่ากิจกรรมปีใหม่แล้ว', 'success'); mountAdmin(); }
      catch (err) { msg.textContent = err.message || 'บันทึกไม่สำเร็จ'; }
    });
  }

  window.EQNewYear = { open, mountAdmin, _state: () => ST.data };
}());
