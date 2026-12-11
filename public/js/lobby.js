/* =====================================================================
   Game Lobby หน้าหลัก — v1.16.0 — window.EQLobby
   - ตัวละคร 3D ของผู้ใช้ยืนกลางล็อบบี้ (ชุดที่สวมจริง · Idle · ลากหมุนได้) ผ่าน EQAvatar.lobbyStage
     ไม่มีแผนที่ ไม่เดิน ไม่ส่ง/รับตำแหน่งกับผู้เล่นอื่น (EnglishQuest World ถูกนำออกแล้ว)
   - ข้อมูลจาก GET /api/lobby ครั้งเดียว: Level/EXP · Coin · แรงค์ · เควสต์ประจำวัน · กิจกรรม · เพื่อนออนไลน์ · แชทโลกล่าสุด
   - ข้อความจากผู้ใช้ทุกชิ้นผ่าน esc() ก่อนแสดง
   ===================================================================== */
(function () {
  const App = () => window.EQApp;
  const ICON = (id, cls = 'icon icon-sm') => `<svg class="${cls}" aria-hidden="true"><use href="/assets/icons/icons.svg#${id}"></use></svg>`;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => Number(n || 0).toLocaleString('th-TH');
  const MODE_TH = { vocab: 'คำศัพท์', grammar: 'แกรมม่า' };
  const Q_ICON = { answers: 'target', grammar: 'languages', ranked: 'swords' };
  const st = { stage: null, mounting: false, seq: 0, data: null };

  /* ---------------- ตัวละครกลางล็อบบี้ ---------------- */
  function stageAlive() {
    const A = window.EQAvatar;
    return Boolean(st.stage && A && A._stages && A._stages().includes(st.stage));
  }
  async function mountAvatar() {
    const box = $('hl-stage');
    if (!box || !window.EQAvatar || !window.EQAvatar.lobbyStage) return;
    if (stageAlive() || st.mounting) return;
    st.stage = null; st.mounting = true;
    try {
      const s = await window.EQAvatar.lobbyStage(box, {
        label: 'Avatar ของฉัน',
        onState: (state) => { const h = $('hl-hint'); if (h) h.hidden = state === 'fallback'; },
      });
      // ระหว่างรอโหลด ผู้ใช้อาจกดไปหน้าอื่นแล้ว → ปิดทิ้งทันที (ไม่ render เบื้องหลัง)
      const home = $('screen-home');
      if (home && home.classList.contains('hidden')) { s.dispose(); return; }
      st.stage = s;
      const h = $('hl-hint'); if (h) h.hidden = !s.is3D;
    } catch (_) {
      box.innerHTML = '<p class="hl-empty" role="status">โหลดตัวละครไม่สำเร็จ — ลองรีเฟรชหน้า</p>';
    } finally { st.mounting = false; }
  }

  /* ---------------- แถบสถานะ ---------------- */
  function renderAccount(a) {
    $('hl-name').textContent = a.username || '';
    $('hl-lv').textContent = String(a.level);
    $('hl-lvring').style.setProperty('--p', String(a.progressPercent || 0));
    $('hl-exp-bar').style.width = `${a.progressPercent || 0}%`;
    $('hl-exp-wrap').setAttribute('aria-valuenow', String(a.progressPercent || 0));
    $('hl-exp-text').textContent = `EXP ${fmt(a.expIntoLevel)} / ${fmt(a.expForNextLevel)} · รวม ${fmt(a.exp)}`;
    const bal = window.EQAvatar && Number.isFinite(window.EQAvatar.balance) ? window.EQAvatar.balance : a.coins;
    $('hl-coins').textContent = fmt(bal);
  }
  function renderRank(rank) {
    const modes = Object.entries(rank || {}).filter(([, r]) => r);
    const img = $('hl-rank-img');
    if (!modes.length) { $('hl-rank-label').textContent = 'เริ่มแข่งเลย'; img.hidden = true; return; }
    const [mode, best] = modes.sort((x, y) => (y[1].questRating || 0) - (x[1].questRating || 0))[0];
    $('hl-rank-mode').textContent = `แรงค์${MODE_TH[mode] || ''}`;
    $('hl-rank-label').textContent = best.label;
    $('hl-rank').setAttribute('aria-label', `แรงค์${MODE_TH[mode] || ''}: ${best.label} — เปิด Ranked`);
    if (best.badge) { img.src = best.badge; img.hidden = false; img.onerror = () => { img.hidden = true; }; } else img.hidden = true;
    $('hl-ranked-sub').textContent = modes.map(([m, r]) => `${MODE_TH[m] || m} ${r.label}`).join(' · ');
  }

  /* ---------------- เควสต์ (v1.26.0 QuestCard แบบเกม RPG) ----------------
     กลุ่ม: "รายวัน" (/api/lobby · รางวัล EXP + Coin จริง กดรับเมื่อเซิร์ฟเวอร์ตรวจว่าครบ) · "คริสต์มาส" (ช่วงเทศกาล · /api/christmas · Snowflake Token)
     ไม่มีเมนูซ้ำ: การ์ดคริสต์มาสบนหน้าแรกไม่แสดงรายการเควสต์ซ้ำ (แสดงเฉพาะที่นี่) */
  const Q_GEM = { answers: ['target', 'gem-blue'], grammar: ['languages', 'gem-violet'], ranked: ['swords', 'gem-red'], ipa: ['audio-lines', 'gem-teal'], online10: ['clock', 'gem-teal'], online30: ['clock', 'gem-teal'], online60: ['hourglass', 'gem-teal'], online120: ['trophy', 'gem-teal'] };   // v1.30.0 + เควสต์ออนไลน์
  const STATE_TH = { progress: 'กำลังทำ', ready: 'สำเร็จแล้ว', claimed: 'รับแล้ว' };
  const coinImg = '<img class="gq-coin" src="/assets/coin/coin-sm.svg" alt="" width="16" height="16">';
  const flakeSvg = '<svg class="gq-flake" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M4 6.5l16 11M20 6.5l-16 11M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
  function questCard(q) {
    const [ic, gem] = q.gem || Q_GEM[q.id] || ['target', 'gem-blue'];
    const pct = Math.round((Math.min(q.progress, q.goal) / Math.max(1, q.goal)) * 100);
    const busy = st.busy && st.busy.has(q.key);
    const act = q.state === 'ready'
      ? `<button class="gq-claim" type="button" data-gq-claim="${esc(q.key)}"${busy ? ' disabled aria-busy="true"' : ''}>${ICON('gift')} รับรางวัล</button>`
      : q.state === 'claimed' ? `<span class="gq-state is-claimed">${ICON('circle-check')} รับแล้ว</span>`
        : q.kind === 'online' ? `<span class="gq-state is-progress">${ICON('clock')} กำลังนับ</span>`   // v1.30.0 นับเองขณะใช้งาน ไม่ต้องไปหน้าอื่น
          : `<button class="gq-go" type="button" data-nav-to="${esc(q.nav)}" aria-label="ไปทำเควสต์: ${esc(q.title)}">${ICON('play')}</button>`;
    const rewards = [q.reward.exp ? `<span class="gq-rw gq-rw-exp"><b>+${fmt(q.reward.exp)}</b> EXP</span>` : '',
      q.reward.coins ? `<span class="gq-rw gq-rw-coin">${coinImg}<b>+${fmt(q.reward.coins)}</b></span>` : '',
      q.reward.tokens ? `<span class="gq-rw gq-rw-tok">${flakeSvg}<b>+${fmt(q.reward.tokens)}</b></span>` : ''].join('');
    return `<li class="gq is-${q.state}" data-gq="${esc(q.key)}">
      <span class="gq-gem ${gem}" aria-hidden="true">${ICON(q.state === 'claimed' ? 'circle-check' : ic, 'icon')}</span>
      <div class="gq-body">
        <div class="gq-head"><b class="gq-title">${esc(q.title)}</b><span class="gq-state is-${q.state}">${STATE_TH[q.state]}</span></div>
        ${q.desc ? `<small class="gq-desc">${esc(q.desc)}</small>` : ''}
        <div class="gq-prog"><span class="gq-bar" role="progressbar" aria-label="ความคืบหน้า ${esc(q.title)}" aria-valuemin="0" aria-valuemax="${esc(q.goal)}" aria-valuenow="${esc(Math.min(q.progress, q.goal))}"><i style="width:${pct}%"></i></span><span class="gq-num">${fmt(Math.min(q.progress, q.goal))}/${fmt(q.goal)}${q.unit ? ` ${esc(q.unit)}` : ''}</span></div>
        <div class="gq-foot"><span class="gq-rws" aria-label="รางวัล">${rewards}</span>${act}</div>
      </div></li>`;
  }
  /** v1.30.0 การ์ดเวลาออนไลน์: หลอดเดียว + จุดรางวัล 4 ขั้น (เว้นระยะเท่ากันเพื่อให้อ่านง่ายบนมือถือ — ความยาวหลอดแต่ละช่วงเติมตามสัดส่วนของช่วงนั้น)
      จุดที่ถึงแล้วกดรับได้ด้วยปุ่มเดิม (data-gq-claim="dq:<ขั้น>") · ใช้แอนิเมชันรับรางวัลเดิม */
  function onlineCard(tiers) {
    if (!tiers.length) return '';
    const n = tiers.length;
    const mins = Math.max(0, ...tiers.map((t) => t.progress));
    const pos = (i) => ((i + 0.5) / n) * 100;
    let fill = 0;
    for (let i = 0; i < n; i += 1) {
      const lo = i ? tiers[i - 1].goal : 0; const a = i ? pos(i - 1) : 0;
      if (mins >= tiers[i].goal) { fill = i === n - 1 ? 100 : pos(i); continue; }
      fill = a + ((pos(i) - a) * Math.max(0, mins - lo)) / (tiers[i].goal - lo);
      break;
    }
    const ready = tiers.filter((t) => t.state === 'ready').length;
    const next = tiers.find((t) => mins < t.goal);
    const chip = ready ? `<span class="gq-state is-ready">พร้อมรับ ${ready}</span>` : next ? `<span class="gq-state is-progress">${ICON('clock')} กำลังนับ</span>` : '<span class="gq-state is-claimed">ครบทุกขั้น</span>';
    const node = (t, i) => {
      const busy = st.busy && st.busy.has(t.key);
      const rw = `<span class="ol-rw"><b>+${fmt(t.reward.exp)}</b> EXP</span><span class="ol-rw ol-rw-coin">${coinImg}<b>+${fmt(t.reward.coins)}</b></span>`;
      const dot = t.state === 'ready'
        ? `<button class="ol-dot gq-claim" type="button" data-gq-claim="${esc(t.key)}" aria-label="รับรางวัลออนไลน์ครบ ${esc(t.goal)} นาที: ${esc(t.reward.exp)} EXP และ ${esc(t.reward.coins)} Coin"${busy ? ' disabled aria-busy="true"' : ''}>${ICON('gift')}</button>`
        : `<span class="ol-dot" aria-hidden="true">${ICON(t.state === 'claimed' ? 'circle-check' : 'lock')}</span>`;
      return `<li class="ol-node is-${t.state}" data-gq="${esc(t.key)}" style="left:${pos(i)}%">${dot}
        <b class="ol-min">${t.goal >= 60 ? `${fmt(t.goal / 60)} ชม.` : `${fmt(t.goal)} นาที`}</b>
        <span class="ol-rws">${rw}</span>
        <span class="ol-st">${t.state === 'claimed' ? 'รับแล้ว' : t.state === 'ready' ? 'กดรับ' : ''}</span></li>`;
    };
    return `<li class="gq gq-online${ready ? ' is-ready' : ''}" data-gq-online>
      <span class="gq-gem gem-teal" aria-hidden="true">${ICON('clock', 'icon')}</span>
      <div class="gq-body">
        <div class="gq-head"><b class="gq-title">รางวัลเวลาออนไลน์</b>${chip}</div>
        <small class="gq-desc">วันนี้อยู่ในแอป <b>${fmt(mins)} นาที</b>${next ? ` · อีก ${fmt(next.goal - mins)} นาทีถึงขั้นถัดไป` : ''}</small>
      </div>
      <div class="ol-track"><span class="ol-bar" role="progressbar" aria-label="เวลาออนไลน์วันนี้" aria-valuemin="0" aria-valuemax="${esc(tiers[n - 1].goal)}" aria-valuenow="${esc(Math.min(mins, tiers[n - 1].goal))}" aria-valuetext="${esc(mins)} นาที"><i style="width:${fill.toFixed(1)}%"></i></span>
        <ol class="ol-nodes">${tiers.map(node).join('')}</ol></div>
      <small class="gq-desc ol-hint">นับเฉพาะตอนอยู่ในแอปและใช้งานอยู่ · สลับไปแอปอื่นหรือไม่ขยับเกิน 3 นาทีหยุดนับ</small></li>`;
  }
  function xmasQuests() {
    const d = st.xmas; if (!d || !(d.quests || []).length) return [];
    return d.quests.map((q) => ({ key: `xm:${q.id}`, id: q.id, title: q.titleTh, desc: q.detail || q.titleEn, progress: q.progress, goal: q.target, nav: q.go || 'christmas',
      state: q.claimed ? 'claimed' : q.canClaim ? 'ready' : 'progress', reward: { exp: q.exp, tokens: q.tokens }, gem: [q.icon || 'gift', 'gem-xmas'] }));
  }
  function renderQuests(qs) {
    st.quests = qs;
    const daily = qs.map((q) => ({ ...q, key: `dq:${q.id}`, reward: q.reward || {}, state: q.state || (q.done ? 'ready' : 'progress') }));
    const xm = xmasQuests();
    const tab = xm.length && st.qtab === 'xmas' ? 'xmas' : 'daily';
    const list = tab === 'xmas' ? xm : daily;
    const done = list.filter((q) => q.state !== 'progress').length;
    $('hl-q-count').textContent = `${done}/${list.length}`;
    const tabs = $('hl-q-tabs');
    if (tabs) {
      tabs.hidden = !xm.length;
      tabs.innerHTML = xm.length ? `<button type="button" role="tab" class="gq-tab${tab === 'daily' ? ' active' : ''}" aria-selected="${tab === 'daily'}" data-gq-tab="daily">รายวัน <small>${daily.filter((q) => q.state === 'ready').length ? '●' : ''}</small></button>
        <button type="button" role="tab" class="gq-tab gq-tab-xmas${tab === 'xmas' ? ' active' : ''}" aria-selected="${tab === 'xmas'}" data-gq-tab="xmas">${flakeSvg} คริสต์มาส <small>${xm.filter((q) => q.state === 'ready').length ? '●' : ''}</small></button>` : '';
    }
    const isOl = (q) => q.kind === 'online';
    $('hl-quests').innerHTML = list.filter((q) => !isOl(q)).map(questCard).join('') + (tab === 'daily' ? onlineCard(list.filter(isOl)) : '')
      + `<li><p class="hl-note">${tab === 'xmas' ? 'เควสต์เทศกาล: รางวัลเป็น Snowflake Token · รายละเอียดที่ Christmas Hub' : 'นับจากกิจกรรมจริงของวันนี้ (เวลาไทย) · รีเซ็ตเที่ยงคืน · รับรางวัลได้วันละครั้งต่อเควสต์'}</p></li>`;
  }
  /* แอนิเมชันรับรางวัล: เหรียญ/ดาว EXP ลอยเข้าแถบสถานะ + ประกายบนการ์ด (ปิดเมื่อลดการเคลื่อนไหว) */
  function rewardBurst(card, r) {
    if (!card) return;
    card.classList.add('is-celebrate'); setTimeout(() => card.classList.remove('is-celebrate'), 1400);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !card.animate) return;
    const from = card.querySelector('.gq-claim, .gq-state') || card; const a = from.getBoundingClientRect();
    const target = (sel) => { const el = document.querySelector(sel); const b = el && el.getBoundingClientRect(); return b && b.width ? { x: b.left + 22, y: b.top + b.height / 2 } : { x: a.left, y: 20 }; };
    const spawn = (n, cls, to) => {
      for (let i = 0; i < n; i += 1) {
        const p = document.createElement('span'); p.className = `gq-fly ${cls}`; p.setAttribute('aria-hidden', 'true');
        if (cls === 'is-coin') p.innerHTML = coinImg;
        document.body.appendChild(p);
        const sx = a.left + a.width / 2; const sy = a.top + a.height / 2; const ang = Math.random() * Math.PI * 2; const rad = 30 + Math.random() * 40;
        const mx = sx + Math.cos(ang) * rad; const my = sy + Math.sin(ang) * rad - 20;
        p.animate([{ transform: `translate(${sx}px, ${sy}px) scale(.4)`, opacity: 0 }, { transform: `translate(${mx}px, ${my}px) scale(1.1)`, opacity: 1, offset: 0.3 },
          { transform: `translate(${to.x}px, ${to.y}px) scale(.5)`, opacity: 0.2 }], { duration: 900 + i * 60, delay: i * 45, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' })
          .finished.then(() => p.remove(), () => p.remove());
      }
    };
    if (r.coins || r.tokens) spawn(Math.min(10, 4 + Math.round((r.coins || r.tokens) / 3)), 'is-coin', target('.hl-coin'));
    if (r.exp) spawn(Math.min(10, 4 + Math.round(r.exp / 5)), 'is-exp', target('.hl-lvring'));
    setTimeout(() => { ['.hl-coin', '.hl-lvring'].forEach((s2) => { const el = document.querySelector(s2); if (el) { el.classList.remove('is-bump'); void el.offsetWidth; el.classList.add('is-bump'); } }); }, 950);
  }
  /** หลังเซิร์ฟเวอร์ยืนยัน: เปลี่ยนสถานะการ์ดเป็น "รับแล้ว" ทันที (ไม่รอโหลดข้อมูลหน้าแรกใหม่) */
  function markClaimed(key) {
    if (key.startsWith('dq:')) (st.quests || []).forEach((q) => { if (`dq:${q.id}` === key) { q.state = 'claimed'; q.claimed = true; } });
    else if (st.xmas && st.xmas.quests) st.xmas.quests.forEach((q) => { if (`xm:${q.id}` === key) { q.claimed = true; q.canClaim = false; } });
    st.busy.delete(key);
    renderQuests(st.quests || []);
  }
  async function claim(key) {
    st.busy = st.busy || new Set();
    if (st.busy.has(key)) return;
    st.busy.add(key); renderQuests(st.quests || []);
    const card = document.querySelector(`[data-gq="${CSS.escape(key)}"]`);
    try {
      let r;
      if (key.startsWith('xm:')) {
        r = await App().api(`/christmas/quests/${encodeURIComponent(key.slice(3))}/claim`, { method: 'POST' });
        App().toast(`รับรางวัลเควสต์แล้ว +${r.tokens} Snowflake Token${r.exp ? ` · +${r.exp} EXP` : ''}`, 'success');
      } else {
        r = await App().api(`/lobby/quests/${encodeURIComponent(key.slice(3))}/claim`, { method: 'POST' });
        if (r.already) App().toast('รับรางวัลเควสต์นี้ไปแล้ว', 'info');
        else App().toast(`รับรางวัลแล้ว +${r.exp} EXP${r.coins ? ` · +${r.coins} Coin` : ''}${r.coinsNote ? ` (${r.coinsNote})` : ''}`, 'success');
        if (Number.isFinite(r.balance) && window.EQAvatar) window.EQAvatar.balance = r.balance;
      }
      if (r.levelInfo && App().applyLevelInfo) App().applyLevelInfo(r.levelInfo, r.leveledUp);
      markClaimed(key);
      const fresh = document.querySelector(`[data-gq="${CSS.escape(key)}"]`);
      if (!r.already) rewardBurst(fresh || card, r);
    } catch (e) { App().toast((e && e.message) || 'รับรางวัลไม่สำเร็จ', 'error'); }
    st.busy.delete(key);
    setTimeout(refresh, 700);
  }
  document.addEventListener('click', (e) => {
    const c = e.target.closest('[data-gq-claim]'); if (c) { claim(c.dataset.gqClaim); return; }
    const t = e.target.closest('[data-gq-tab]'); if (t) { st.qtab = t.dataset.gqTab; renderQuests(st.quests || []); }
  });

  function renderFriends(f) {
    $('hl-friends').textContent = f.total ? `ออนไลน์ ${fmt(f.online)} จาก ${fmt(f.total)} คน` : 'ยังไม่มีเพื่อน — แตะเพื่อเพิ่ม';
  }

  /* ---------------- เปิดหน้า ---------------- */
  async function refresh() {
    const my = ++st.seq;
    let d;
    try { d = await App().api('/lobby'); } catch (err) {
      if (my !== st.seq) return;
      $('hl-quests').innerHTML = `<li><p class="hl-empty" role="status">โหลดข้อมูลล็อบบี้ไม่สำเร็จ — ${esc(err.message || 'ลองใหม่อีกครั้ง')}</p></li>`;
      return;
    }
    if (my !== st.seq) return;
    st.data = d;
    renderAccount(d.account);
    renderRank(d.rank);
    st.xmas = null;
    if (window.EQSeason && window.EQSeason.key === 'christmas') { try { st.xmas = await App().api('/christmas'); } catch (_) { st.xmas = null; } }
    if (my !== st.seq) return;
    renderQuests(d.quests || []);
    renderFriends(d.friends || { total: 0, online: 0 });
    if (window.EQEventCarousel) window.EQEventCarousel.render(d.carousel || []);   // v1.17.0 Event Carousel (กิจกรรมจริง)
    if (window.EQStreak) window.EQStreak.refresh();   // v1.18.0 Learning Streak (ซิงก์จากคำตอบจริงฝั่งเซิร์ฟเวอร์)
  }
  function open() {
    if (!$('home-lobby')) return;
    // v1.26.0 แอนิเมชันเปิดการ์ด (ครั้งแรกที่เข้าหน้าแรกในรอบนี้เท่านั้น — ไม่เล่นซ้ำทุกครั้งที่สลับหน้า)
    if (!st.intro) { st.intro = true; const h = $('home-lobby'); h.classList.add('hl-intro'); setTimeout(() => h.classList.remove('hl-intro'), 1600); }
    mountAvatar();
    refresh();
    if (window.EQWorldChat) window.EQWorldChat.mountMini();   // v1.17.0 แชทโลกย่อบน Lobby
  }

  /** v1.30.0 อัปเดตเควสต์ออนไลน์จากสัญญาณล่าสุด (public/js/online.js) โดยไม่โหลดหน้าแรกใหม่ — คงสถานะ "รับแล้ว" ที่เพิ่งกด */
  function updateOnline(qs) {
    if (!st.quests || !Array.isArray(qs)) return;
    const byId = new Map(qs.map((q) => [q.id, q]));
    let changed = false; let stateChanged = false;
    st.quests = st.quests.map((q) => {
      const n = byId.get(q.id);
      if (!n || q.state === 'claimed' || (st.busy && st.busy.has(`dq:${q.id}`))) return q;
      if (n.progress !== q.progress) changed = true;
      if (n.state !== q.state) stateChanged = true;
      return n;
    });
    if (!document.getElementById('hl-quests')) return;
    if (stateChanged) { renderQuests(st.quests); return; }   // มีขั้นพร้อมรับใหม่ → วาดรายการใหม่
    if (!changed) return;
    // v1.30.0 แค่นาทีเพิ่ม → แก้เฉพาะหลอด/ข้อความในการ์ดออนไลน์ (เดิมวาดเควสต์ทั้งรายการใหม่ทุกนาที → การ์ดกะพริบ/แอนิเมชันเริ่มใหม่)
    const card = document.querySelector('#hl-quests [data-gq-online]'); if (!card) return;
    const tmp = document.createElement('ul');
    tmp.innerHTML = onlineCard(st.quests.map((q) => ({ ...q, key: `dq:${q.id}`, reward: q.reward || {}, state: q.state || (q.done ? 'ready' : 'progress') })).filter((q) => q.kind === 'online'));
    const n = tmp.firstElementChild; if (!n) return;
    const a = card.querySelector('.ol-bar'); const b = n.querySelector('.ol-bar');
    if (a && b) { a.querySelector('i').style.width = b.querySelector('i').style.width; ['aria-valuenow', 'aria-valuetext'].forEach((k) => a.setAttribute(k, b.getAttribute(k))); }
    const d1 = card.querySelector('.gq-body .gq-desc'); const d2 = n.querySelector('.gq-body .gq-desc');
    if (d1 && d2 && d1.innerHTML !== d2.innerHTML) d1.innerHTML = d2.innerHTML;
  }
  window.EQLobby = { open, refresh, updateOnline, _state: () => st };
}());
