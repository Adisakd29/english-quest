/*
  v1.42.0 (แพตช์เดิม) มินิเกมจุดพักใจ (หน้าเว็บ) — window.EQCalmMG · เรียกใช้จาก public/js/calm.js
    skip  ปาหินแฉลบน้ำ — แผงด้านล่าง (เห็นทะเลสาบ): กด "ปา!" ครั้งแรกหยุดแถบแรง · ครั้งที่สองหยุดมุมเอียง → เซิร์ฟเวอร์คำนวณ → หินแฉลบในฉาก 3 มิติ
    fly   จับหิ่งห้อยคำศัพท์ — หิ่งห้อยถือตัวอักษรลอยไปมา · แตะตามลำดับให้สะกดคำจากความหมายไทย (พิมพ์บนแป้นได้)
    xo    XO คำศัพท์ — นั่งที่โต๊ะปิกนิก → ชวนคนฝั่งตรงข้าม / เล่นกับบอท · เลือกช่องแล้วตอบคำถามให้ถูกจึงได้ลง
    boat  แข่งเรือกระดาษ — บังคับซ้าย/ขวา หลบหิน เก็บดอกบัว · ตัวจำลองเดียวกับเซิร์ฟเวอร์ (public/js/calm-mg-sim.js) ส่งแค่การบังคับไปตรวจ
  ข้อความทุกตัวผ่าน esc · ไม่มีช่องพิมพ์ข้อความหาผู้เล่นอื่น · คะแนนทุกเกมตัดสินที่เซิร์ฟเวอร์
*/
(function () {
  'use strict';
  let A = null;   // { S, App, ICON, esc, send, toX, toZ, standUp }
  const SIM = () => window.EQCalmSim;
  const M = { kind: null, el: null, raf: 0, skip: null, fly: null, boat: null, xo: null, inv: null, stats: null };
  /* v1.43.0 หิ่งห้อยจริง: ตัวเล็ก (หัว อก ปีกแข็ง ปีกบางกระพือ) · ก้นเรืองแสงกะพริบเบา ๆ (จังหวะต่างกันทุกตัว) · ตัวอักษรเป็นป้ายเล็กใต้ตัว */
  const FF_BUG = '<span class="ff-halo" aria-hidden="true"></span><svg class="ff-bug" viewBox="0 0 40 40" aria-hidden="true"><g class="ff-wings"><ellipse cx="13" cy="17" rx="9" ry="4.2" transform="rotate(-28 13 17)" fill="rgba(220,235,255,.55)" stroke="rgba(255,255,255,.7)" stroke-width=".6"/><ellipse cx="27" cy="17" rx="9" ry="4.2" transform="rotate(28 27 17)" fill="rgba(220,235,255,.55)" stroke="rgba(255,255,255,.7)" stroke-width=".6"/></g>'
    + '<ellipse class="ff-tail" cx="20" cy="27.5" rx="4.6" ry="6.2" fill="#FFF58A"/><path d="M15.6 20.5 Q20 17.5 24.4 20.5 L23.6 25 Q20 26.4 16.4 25 Z" fill="#3B2A1E"/><path d="M15.8 20.6 L14.6 14 Q20 11.6 25.4 14 L24.2 20.6 Q20 19 15.8 20.6 Z" fill="#5A3E2A"/>'
    + '<path d="M20 13.6 L20 20" stroke="#2A1D14" stroke-width=".7"/><circle cx="20" cy="11.4" r="2.6" fill="#C0533A"/><path d="M18.6 9.6 Q16.6 6 14.6 5.2 M21.4 9.6 Q23.4 6 25.4 5.2" stroke="#3B2A1E" stroke-width=".8" fill="none" stroke-linecap="round"/></svg>';
  const GAME_TH = { skip: 'ปาหินแฉลบน้ำ', fly: 'จับหิ่งห้อยคำศัพท์', xo: 'XO คำศัพท์', boat: 'แข่งเรือกระดาษ', card: 'ไพ่จับคู่คำศัพท์' };
  const NEAR = 2.0;
  const reduce = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = (s) => A.esc(String(s === null || s === undefined ? '' : s));
  const I = (n, c = 'icon icon-sm') => A.ICON(n, c);
  const num = (n) => Number(n || 0).toLocaleString('en-US');

  function init(api) { A = api; }
  /** จุดมินิเกมที่ใกล้ที่สุด (สำหรับปุ่มกิจกรรม) */
  function nearest(me, wd) {
    const P = A.S.world && A.S.world.mg && A.S.world.mg.places; if (!P || !me) return null;
    let best = null;
    for (const k of ['skip', 'fly', 'boat']) { const q = P[k]; if (!q) continue; const d = wd(me, q); if (d < NEAR && (!best || d < best.d)) best = { d, kind: k, q }; }
    return best;
  }
  const LABEL = { skip: ['ปาหินแฉลบ', 'target'], fly: ['จับหิ่งห้อย', 'sparkles'], boat: ['แข่งเรือกระดาษ', 'sailboat'], xo: ['XO คำศัพท์', 'grid-3x3'], card: ['ไพ่จับคู่คำศัพท์', 'layers'] };
  const label = (k) => ({ label: LABEL[k][0], icon: LABEL[k][1] });
  const tableSeat = (id) => /^g\d$/.test(String(id || ''));
  const cardSeat = (id) => /^t\d[ab]$/.test(String(id || ''));   // v1.42.0 เบาะในเต็นท์
  const isOpen = () => Boolean(M.kind);

  /* ---------------------------------------------------------------- แผง ---------------------------------------------------------------- */
  function panel(kind, cls) {
    const host = A.S.root && A.S.root.querySelector('#cl-quiz'); if (!host) return null;
    let el = A.S.root.querySelector('#cl-mg');
    if (!el) { el = document.createElement('div'); el.id = 'cl-mg'; el.setAttribute('role', 'dialog'); host.parentElement.appendChild(el); el.addEventListener('click', onClick); }
    el.className = `cl-mg ${cls}`; el.hidden = false; el.setAttribute('aria-label', GAME_TH[kind]);
    M.kind = kind; M.el = el; A.S.mgOpen = kind; A.S.actKey = '';
    host.parentElement.classList.add('cl-mg-on');   // v1.43.0 (รอบ 6) เปิดมินิเกม = ซ่อนจอยสติ๊ก/ปุ่มกระโดด (ล็อกการเดินอยู่แล้ว) ไม่ให้แผงทับปุ่ม
    return el;
  }
  function head(kind, extra = '') {
    return `<div class="cl-mg-head">${I(LABEL[kind][1])}<b>${esc(GAME_TH[kind])}</b>${extra}<button type="button" class="cl-iconbtn sm" data-mg="close" aria-label="ปิด">${I('x')}</button></div>`;
  }
  const expLine = (r) => `${r.exp > 0 ? `<span class="cl-mg-exp">+${num(r.exp)} EXP ใจสงบ</span>` : ''}${r.capped ? '<small class="cl-mg-cap">ได้ EXP จากเกมนี้ครบของวันนี้แล้ว (เล่นต่อได้ ไม่ได้ EXP เพิ่ม)</small>' : ''}${r.newBest ? `<span class="cl-mg-best">${I('trophy', 'icon icon-xs')} สถิติใหม่!</span>` : ''}`;
  function close(send = true) {
    cancelAnimationFrame(M.raf); M.raf = 0;
    if (!A) return;
    const k = M.kind;
    if (send && (k === 'fly' || k === 'boat' || k === 'skip')) A.send('calm:mg:quit');
    if (k === 'boat' && M.boat) M.boat.dead = true;
    M.flyQ = []; clearTimeout(M.flyT); M.flyT = 0;
    M.kind = null; M.skip = null; M.fly = null; M.boat = null;
    if (M.el) { M.el.hidden = true; M.el.innerHTML = ''; if (M.el.parentElement) M.el.parentElement.classList.remove('cl-mg-on'); }
    if (A.S) { A.S.mgOpen = null; A.S.actKey = ''; }
  }

  /* ---------------------------------------------------------------- ปาหินแฉลบ ---------------------------------------------------------------- */
  const tri = (t, period) => { const u = (t % period) / period; return u < 0.5 ? u * 2 : 2 - u * 2; };
  function openSkip() { A.send('calm:mg:skip:start'); const el = panel('skip', 'cl-mg-skip'); el.innerHTML = `${head('skip')}<p class="cl-mg-wait">กำลังเตรียมหิน…</p>`; }
  function skipReady(msg) {
    if (M.kind !== 'skip') return;
    M.skip = { id: msg.id, wind: msg.wind, best: msg.best, step: 0, t0: performance.now(), power: 0, angle: 0, busy: false, last: null };
    if (A.S.g3) A.S.g3.cam.yaw = 0;   // หันกล้องไปทางทะเลสาบ
    const me = A.S.players.get(A.S.me); if (me) me.heading = Math.PI;   // ตัวละครหันหน้าไปทางน้ำ (−Z)
    renderSkip();
    loopSkip();
  }
  const windTh = (w) => (w > 0 ? `ลมส่ง ${'›'.repeat(w)}` : w < 0 ? `ลมต้าน ${'‹'.repeat(-w)}` : 'ลมสงบ');
  function renderSkip() {
    const k = M.skip; if (!k || !M.el) return;
    const tip = k.busy ? 'หินกำลังลอย…' : k.step === 0 ? 'กด "ปา!" เพื่อหยุดแถบแรง (แรงเกินไปหินจะจิกน้ำ)' : 'กดอีกครั้งเพื่อหยุดมุมเอียง — ช่วงสีเขียวแฉลบดีที่สุด';
    M.el.innerHTML = `${head('skip', `<small class="cl-mg-sub">สถิติ ${num(k.best)} ครั้ง</small>`)}
      <div class="cl-mg-row"><span class="cl-mg-wind">${I('wind', 'icon icon-xs')} ${esc(windTh(k.wind))}</span></div>
      <div class="cl-mg-meter" aria-hidden="true"><span>แรง</span><div class="cl-mg-bar"><i class="cl-mg-hot" style="left:80%;width:13%"></i><b data-mg-pw style="left:${(k.power * 100).toFixed(1)}%"></b></div></div>
      <div class="cl-mg-meter" aria-hidden="true"><span>มุมเอียง</span><div class="cl-mg-bar"><i class="cl-mg-hot" style="left:${(15 / 60) * 100}%;width:${(10 / 60) * 100}%"></i><b data-mg-ag style="left:${((k.angle / 60) * 100).toFixed(1)}%"></b></div></div>
      <p class="cl-mg-tip" aria-live="polite">${esc(tip)}</p>
      <div class="cl-mg-res" data-mg-res aria-live="polite">${k.last ? skipResText(k.last) : ''}</div>
      <button type="button" class="cl-mg-go" data-mg="skip-go" ${k.busy ? 'disabled' : ''}>${I('target')} <span>ปา!</span>${A.coarse && A.coarse() ? '' : ' <kbd>Space</kbd>'}</button>`;
  }
  const skipResText = (r) => `<b class="cl-mg-title">${r.skips ? `แฉลบ ${num(r.skips)} ครั้ง!` : 'จ๋อม! หินจมทันที'}</b><small>ระยะ ${esc(r.dist)} ม. · แรง ${Math.round(r.power * 100)}% · มุม ${esc(r.angle)}°</small>${expLine(r)}`;
  function loopSkip() {
    cancelAnimationFrame(M.raf);
    const f = (now) => {
      const k = M.skip; if (!k || M.kind !== 'skip') return;
      const t = now - k.t0;
      if (!k.busy && k.step === 0) k.power = tri(t, 1300);
      if (!k.busy && k.step === 1) k.angle = 60 * tri(t, 1700);
      const pw = M.el && M.el.querySelector('[data-mg-pw]'); if (pw) pw.style.left = `${(k.power * 100).toFixed(1)}%`;
      const ag = M.el && M.el.querySelector('[data-mg-ag]'); if (ag) ag.style.left = `${((k.angle / 60) * 100).toFixed(1)}%`;
      M.raf = requestAnimationFrame(f);
    };
    M.raf = requestAnimationFrame(f);
  }
  function skipGo() {
    const k = M.skip; if (!k || k.busy) return;
    if (k.step === 0) { k.step = 1; k.t0 = performance.now(); renderSkip(); return; }
    k.busy = true; renderSkip();
    A.send('calm:mg:skip:throw', { id: k.id, power: Math.round(k.power * 1000) / 1000, angle: Math.round(k.angle * 10) / 10 });
  }
  function skipResult(msg) {
    const me = A.S.players.get(A.S.me);
    const secs = me && A.S.g3 && A.S.g3.throwStone ? A.S.g3.throwStone(A.toX(me.x), A.toZ(me.y), msg.path, msg.sunk) : 0;
    const k = M.skip; if (!k || M.kind !== 'skip') return;
    k.wind = msg.nextWind; k.best = msg.best;
    setTimeout(() => {
      if (M.skip !== k) return;
      k.last = msg; k.busy = false; k.step = 0; k.t0 = performance.now(); k.power = 0; k.angle = 0;
      renderSkip();
    }, reduce() ? 300 : Math.min(4500, Math.max(900, secs * 1000)));
  }
  /** หินของคนอื่นในห้อง */
  function stoneOf(msg) {
    if (msg.id === A.S.me) return;
    const p = A.S.players.get(msg.id); if (!p || !A.S.g3 || !A.S.g3.throwStone) return;
    A.S.g3.throwStone(A.toX(p.x), A.toZ(p.y), msg.path, msg.sunk);
  }

  /* ---------------------------------------------------------------- จับหิ่งห้อย ---------------------------------------------------------------- */
  function openFly() { A.send('calm:mg:fly:start'); const el = panel('fly', 'cl-mg-big'); el.innerHTML = `${head('fly')}<p class="cl-mg-wait">หิ่งห้อยกำลังมา…</p>`; }
  function flyWord(msg) {
    if (M.kind !== 'fly') return;
    M.flyQ = []; clearTimeout(M.flyT); M.flyT = 0;   // คำใหม่: ล้างการแตะที่ค้าง (เลขตัวอักษรเริ่มใหม่)
    const prev = M.fly;
    if (prev) { prev.lock = true; prev.letters.forEach((l) => { l.pending = false; }); }   // v1.43.0 (รอบ 7) ล็อกคำเดิมระหว่างเฉลย — แตะหิ่งห้อยเก่าไม่ไปตกที่คำใหม่
    const next = { id: msg.id, round: msg.round, of: msg.of, th: msg.th, cefr: msg.cefr, len: msg.len, secs: msg.secs, score: msg.score, best: msg.first ? msg.best : (prev && prev.best) || 0,
      letters: msg.letters.map((l) => ({ ...l, used: false, x: 0, y: 0, vx: 0, vy: 0, ph: Math.random() * 6.28 })), got: [], miss: 0, at: performance.now(), lock: false };
    if (msg.reveal && prev) { flyFill(msg.reveal); flyReveal(msg.reveal, () => { if (M.kind !== 'fly') return; M.fly = next; renderFly(); }); return; }
    M.fly = next; renderFly();
  }
  /** เฉลย: เติมช่องให้ครบทั้งคำ (สะกดถูก = ช่องทองทุกช่อง · ไม่ทัน = แสดงคำที่ถูก) */
  function flyFill(r) {
    const sl = M.el && M.el.querySelectorAll('.cl-mg-slots span'); if (!sl) return;
    [...String(r.word || '')].forEach((c, n) => { const x = sl[n]; if (!x) return; if (!x.classList.contains('on')) { x.textContent = c; x.classList.add(r.ok ? 'on' : 'ans'); } });
    const box = M.el.querySelector('.cl-mg-slots'); if (box && r.ok) box.classList.add('win');
  }
  function flyReveal(r, then) {
    const box = M.el && M.el.querySelector('[data-mg-pop]');
    if (!box) { then(); return; }
    box.hidden = false; box.className = `cl-mg-pop ${r.ok ? 'ok' : 'no'}`;
    box.innerHTML = `${I(r.ok ? 'circle-check' : 'circle-x')} <b lang="en">${esc(r.word)}</b> <span>= ${esc(r.th)}</span>${r.ok ? `<em>+${num(r.pts)}</em>` : ''}`;
    setTimeout(then, 1300);   // v1.43.0 (รอบ 7) เท่ากับช่วงเฉลยของเซิร์ฟเวอร์ (คำใหม่เริ่มนับหลังจากนี้)
  }
  function renderFly() {
    const f = M.fly; if (!f || !M.el) return;
    M.el.innerHTML = `${head('fly', `<small class="cl-mg-sub">คำที่ ${f.round}/${f.of} · คะแนน ${num(f.score)}</small>`)}
      <div class="cl-mg-q"><span class="cl-mg-th">${esc(f.th)}</span><small>${esc(f.cefr || '')} · แตะหิ่งห้อยตามลำดับตัวอักษร${A.coarse && A.coarse() ? '' : ' (พิมพ์บนแป้นได้)'}</small></div>
      <div class="cl-mg-slots" lang="en" aria-label="ตัวอักษรที่จับได้">${Array.from({ length: f.len }, (_, i) => `<span class="${i < f.got.length ? 'on' : ''}">${esc(f.got[i] || '')}</span>`).join('')}</div>
      <div class="cl-mg-tbar"><i style="animation-duration:${Number(f.secs)}s"></i></div>
      <div class="cl-mg-lives" aria-label="แตะผิดได้อีก ${3 - f.miss} ครั้ง">${[0, 1, 2].map((i) => `<i class="${i < f.miss ? 'off' : ''}"></i>`).join('')}</div>
      <div class="cl-mg-field ff-night" data-mg-field><i class="ff-moon" aria-hidden="true"></i><i class="ff-stars" aria-hidden="true"></i><i class="ff-reeds" aria-hidden="true"></i>${f.letters.map((l) => `<button type="button" class="cl-mgfly${l.used ? ' used' : ''}" data-mg-fly="${l.i}" lang="en" aria-label="หิ่งห้อยตัวอักษร ${esc(l.c)}" style="--ffd:${(1.6 + (l.i % 5) * 0.35).toFixed(2)}s;--ffo:${((l.i * 0.37) % 1.6).toFixed(2)}s">${FF_BUG}<span class="ff-tag">${esc(l.c)}</span></button>`).join('')}</div>
      <div class="cl-mg-pop" data-mg-pop hidden></div>`;
    placeFlies(true); loopFly();
  }
  function placeFlies(first) {
    const f = M.fly; const field = M.el && M.el.querySelector('[data-mg-field]'); if (!f || !field) return;
    const W = field.clientWidth || 300; const H = field.clientHeight || 220;
    f.letters.forEach((l, n) => {
      if (first) {
        const cols = Math.ceil(Math.sqrt(f.letters.length * 1.6));
        l.x = ((n % cols) + 0.5 + (Math.random() - 0.5) * 0.6) / cols * (W - 78); l.y = (Math.floor(n / cols) + 0.5 + (Math.random() - 0.5) * 0.5) / Math.ceil(f.letters.length / cols) * (H - 92);
        l.tx = l.x; l.ty = l.y; l.hd = Math.random() * 6.28; l.rest = 0; l.el = field.querySelector(`[data-mg-fly="${l.i}"]`); l.bug = l.el && l.el.querySelector('.ff-bug');
      }
      if (l.el) l.el.style.transform = `translate(${l.x.toFixed(1)}px, ${l.y.toFixed(1)}px)`;
      if (l.bug) l.bug.style.transform = `rotate(${(l.hd + Math.PI / 2).toFixed(3)}rad)`;
    });
  }
  /** บินแบบหิ่งห้อย: เลือกจุดหมายสุ่มใกล้ ๆ → เลี้ยวโค้งไปหา (ไม่ตรงดิ่ง) + ส่ายเล็กน้อย · บางครั้งหยุดลอยนิ่งเหมือนเกาะใบหญ้า */
  function loopFly() {
    cancelAnimationFrame(M.raf);
    if (reduce()) return;   // ลดการเคลื่อนไหว: หิ่งห้อยอยู่นิ่ง (ยังกะพริบด้วย CSS ที่ปิดตามการตั้งค่า)
    let last = performance.now();
    const step = (now) => {
      const f = M.fly; const field = M.el && M.el.querySelector('[data-mg-field]'); if (!f || !field || M.kind !== 'fly') return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const W = field.clientWidth - 78; const H = field.clientHeight - 92;
      for (const l of f.letters) {
        if (l.used) continue;
        if (l.rest > 0) { l.rest -= dt; l.ph += dt; l.y += Math.sin(l.ph * 3) * 0.08; continue; }
        const dx = l.tx - l.x; const dy = l.ty - l.y; const d = Math.hypot(dx, dy);
        if (d < 12) {   // ถึงจุดหมาย: เลือกจุดใหม่ (บางครั้งพักลอยนิ่ง)
          const a = Math.random() * 6.28; const r = 40 + Math.random() * 80;
          l.tx = Math.min(W, Math.max(0, l.x + Math.cos(a) * r)); l.ty = Math.min(H, Math.max(0, l.y + Math.sin(a) * r));
          if (Math.random() < 0.22) l.rest = 0.5 + Math.random() * 0.9;
          continue;
        }
        const want = Math.atan2(dy, dx); let da = want - l.hd; da = Math.atan2(Math.sin(da), Math.cos(da));
        l.ph += dt * 5; l.hd += Math.max(-2.6 * dt, Math.min(2.6 * dt, da)) + Math.sin(l.ph + l.i) * 0.9 * dt;   // เลี้ยวโค้ง + ส่าย
        const sp = 28 + (l.i % 3) * 6;   // v1.43.0 (รอบ 7) ช้าลงเล็กน้อย แตะโดนง่ายขึ้น
        l.x = Math.min(W, Math.max(0, l.x + Math.cos(l.hd) * sp * dt)); l.y = Math.min(H, Math.max(0, l.y + Math.sin(l.hd) * sp * dt));
      }
      placeFlies(false);
      M.raf = requestAnimationFrame(step);
    };
    M.raf = requestAnimationFrame(step);
  }
  /** จับได้: ประกายแตกออก + ตัวอักษรลอยขึ้น */
  function flyBurst(l, ch) {
    const field = M.el && M.el.querySelector('[data-mg-field]'); if (!field || !l) return;
    const e = document.createElement('span'); e.className = 'ff-burst'; e.style.left = `${(l.x + 39).toFixed(0)}px`; e.style.top = `${(l.y + 30).toFixed(0)}px`;
    e.innerHTML = `${'<i></i>'.repeat(8)}<b lang="en">${esc(ch)}</b>`; field.appendChild(e); setTimeout(() => e.remove(), 800);
  }
  /* แตะ/พิมพ์เร็ว: ทำเครื่องหมาย "รอผล" ทันที (ตัวอักษรซ้ำ เช่น ss จะไปเลือกอีกตัว) และส่งเว้นระยะ ≥ 110 ms
     (เซิร์ฟเวอร์ไม่นับการแตะที่ห่างกันน้อยกว่า 90 ms — เครื่องช้า/พิมพ์เร็วแล้วข้อความไปติดกันจะหายเงียบ) */
  function flyTap(i) {
    const f = M.fly; if (!f || f.lock) return;
    const l = f.letters.find((x) => x.i === i); if (!l || l.used || l.pending) return;
    l.pending = true;
    const b = M.el && M.el.querySelector(`[data-mg-fly="${i}"]`); if (b) b.classList.add('pending');
    M.flyQ = M.flyQ || []; M.flyQ.push({ id: f.id, i, round: f.round }); pumpFly();
  }
  function pumpFly() {
    if (M.flyT || !M.flyQ || !M.flyQ.length) return;
    const wait = Math.max(0, (M.flyAt || 0) + 110 - performance.now());
    M.flyT = setTimeout(() => { M.flyT = 0; const m = M.flyQ.shift(); if (m && M.fly && M.fly.id === m.id && M.fly.round === m.round && !M.fly.lock) { A.send('calm:mg:fly:tap', m); M.flyAt = performance.now(); } pumpFly(); }, wait);
  }
  function flyTapRes(msg) {
    const f = M.fly; if (!f || msg.id !== f.id) return;
    if (msg.round !== undefined && msg.round !== f.round) return;   // ผลของคำอื่น (ค้างในท่อ) ไม่แตะคำนี้
    const l = f.letters.find((x) => x.i === msg.i);
    const b = M.el && M.el.querySelector(`[data-mg-fly="${msg.i}"]`);
    if (l) l.pending = false;
    if (b) b.classList.remove('pending');
    if (msg.ignored) return;   // เซิร์ฟเวอร์ไม่นับ (แตะเร็วเกิน/ซ้ำ) — ปลด "รอผล" ให้แตะใหม่ได้ ไม่หักชีวิต
    if (msg.ok && l) {
      l.used = true; f.got.push(l.c); flyBurst(l, l.c);
      if (b) { b.classList.add('caught'); b.disabled = true; setTimeout(() => b.classList.add('used'), 420); }
      const s = M.el.querySelectorAll('.cl-mg-slots span')[f.got.length - 1]; if (s) { s.textContent = l.c; s.classList.add('on'); }
      if (msg.done) f.lock = true;   // ตัวสุดท้าย: ล็อกทันทีจนกว่าคำถัดไปจะขึ้น
      if (navigator.vibrate) try { navigator.vibrate(12); } catch (_) { /* - */ }
    } else {
      f.miss = msg.miss || f.miss + 1;
      if (b) { b.classList.remove('bad'); void b.offsetWidth; b.classList.add('bad'); }
      M.el.querySelectorAll('.cl-mg-lives i').forEach((x, n) => x.classList.toggle('off', n < f.miss));
      if (navigator.vibrate) try { navigator.vibrate(30); } catch (_) { /* - */ }
    }
  }
  function flyEnd(msg) {
    if (M.kind !== 'fly') return;
    const show = () => {
      cancelAnimationFrame(M.raf); M.fly = null;
      M.el.className = 'cl-mg cl-mg-big';
      M.el.innerHTML = `${head('fly')}<div class="cl-mg-end">${I('sparkles', 'icon icon-lg')}<b class="cl-mg-title">สะกดได้ ${num(msg.ok)}/${num(msg.of)} คำ</b>
        <small>ไม่พลาดเลย ${num(msg.perfect)} คำ · คะแนน ${num(msg.score)} · สถิติ ${num(msg.best)}</small>${expLine(msg)}
        <div class="cl-mg-btns"><button type="button" class="cl-mg-go" data-mg="fly-again">${I('rotate-ccw')} เล่นอีกรอบ</button><button type="button" class="cl-mg-sec" data-mg="close">ปิด</button></div></div>`;
    };
    if (msg.reveal && M.el && M.el.querySelector('[data-mg-pop]')) { if (M.fly) M.fly.lock = true; flyFill(msg.reveal); flyReveal(msg.reveal, show); } else show();
  }

  /* ---------------------------------------------------------------- แข่งเรือกระดาษ ---------------------------------------------------------------- */
  function openBoat() { A.send('calm:mg:boat:start'); const el = panel('boat', 'cl-mg-big cl-mg-boat'); el.innerHTML = `${head('boat')}<p class="cl-mg-wait">กำลังพับเรือ…</p>`; }
  /* v1.43.0 แข่งเรือกระดาษ — โหมดทำคะแนนสูงสุด (ไม่มีเส้นชัย · หัวใจ 3 ดวง · คอมโบดอกบัว · โบนัสอยู่รอด) */
  function boatReady(msg) {
    if (M.kind !== 'boat') return;
    const c = SIM().course(msg.seed);
    const b = { id: msg.id, c, s: SIM().boatInit(c), inputs: [], steer: 0, lastSent: null, acc: 0, start: performance.now() + 3000, best: msg.best, dead: false, keys: { l: false, r: false }, btn: { l: false, r: false }, pops: [], fx: [], lastBonus: 0 };
    M.boat = b;
    const B = SIM().BOAT;
    M.el.innerHTML = `${head('boat', `<small class="cl-mg-sub">${I('trophy', 'icon icon-xs')} สถิติของคุณ ${num(msg.best)}</small>`)}
      <div class="cl-mg-hud cl-bt-hud" aria-live="off">
        <span class="cl-bt-score"><small>คะแนน</small><b data-bh="sc">0</b></span>
        <span class="cl-bt-lives" data-bh="lv" aria-label="หัวใจ">${'<i class="on"></i>'.repeat(B.lives)}</span>
        <span class="cl-bt-combo" data-bh="cb"><small>คอมโบ</small><b>×0</b></span>
      </div>
      <div class="cl-mg-canvas"><canvas data-mg-cv aria-label="ลำธาร: เรือกระดาษไหลลงไม่หยุด หลบก้อนหิน เก็บดอกบัวต่อเนื่องเพื่อคอมโบ"></canvas><b class="cl-mg-count" data-mg-count>3</b>
        <p class="cl-bt-tip" data-mg-tip>${I('flower-2', 'icon icon-xs')} เก็บดอกบัวต่อเนื่อง = คอมโบ · ชนหินเสียหัวใจ · อยู่รอดทุก 15 วิ +${B.survivePts}</p></div>
      <div class="cl-mg-steer"><button type="button" data-mg-steer="-1" aria-label="เลี้ยวซ้าย">${I('chevron-left', 'icon icon-lg')}</button><small>${A.coarse && A.coarse() ? 'กดค้างเพื่อเลี้ยว' : 'A / ← · D / →'}</small><button type="button" data-mg-steer="1" aria-label="เลี้ยวขวา">${I('chevron-right', 'icon icon-lg')}</button></div>`;
    const hold = (dir, on) => { if (!M.boat) return; M.boat.btn[dir < 0 ? 'l' : 'r'] = on; };
    M.el.querySelectorAll('[data-mg-steer]').forEach((btn) => {
      const d = Number(btn.dataset.mgSteer);
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch (_) { /* - */ } hold(d, true); });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(ev, () => hold(d, false));
    });
    loopBoat();
  }
  function boatSteer(b) { const l = b.keys.l || b.btn.l; const r = b.keys.r || b.btn.r; return l && !r ? -1 : r && !l ? 1 : 0; }
  function loopBoat() {
    cancelAnimationFrame(M.raf);
    let last = performance.now();
    const step = (now) => {
      const b = M.boat; if (!b || b.dead || M.kind !== 'boat') return;
      const cnt = M.el.querySelector('[data-mg-count]');
      if (now < b.start) { if (cnt) cnt.textContent = String(Math.ceil((b.start - now) / 1000)); last = now; drawBoat(b, now); M.raf = requestAnimationFrame(step); return; }
      if (cnt && !cnt.hidden) { cnt.hidden = true; const tip = M.el.querySelector('[data-mg-tip]'); if (tip) setTimeout(() => { tip.hidden = true; }, 2500); }
      b.acc += Math.min(0.2, (now - last) / 1000); last = now;   // แท็บพัก/สะดุด: ไม่ไล่เร่ง (ช้ากว่าเวลาจริงได้ เร็วกว่าไม่ได้)
      const dtT = 1 / SIM().BOAT.tps; let n = 0;
      while (b.acc >= dtT && !b.s.done && n < 6) {
        const st = boatSteer(b);
        if (st !== b.lastSent) { b.inputs.push([b.s.t, st]); b.lastSent = st; }
        SIM().boatStep(b.s, st); b.acc -= dtT; n += 1;
        if (b.s.bump) { b.fx.push({ k: 'hit', x: b.s.x, y: b.s.y, at: now }); b.hitAt = now; boatBurst(b, 'hit', b.s.x, b.s.y + 3, now); const lv = M.el.querySelector('[data-bh="lv"]'); if (lv) { lv.classList.remove('hurt'); void lv.offsetWidth; lv.classList.add('hurt'); } if (navigator.vibrate) try { navigator.vibrate(40); } catch (_) { /* - */ } }
        if (b.s.pick) { b.pops.push({ txt: `+${b.s.pick}`, x: b.s.x, y: b.s.y, at: now, combo: b.s.combo }); boatBurst(b, 'pick', b.s.x, b.s.y + 2, now); const cb = M.el.querySelector('[data-bh="cb"]'); if (cb) { cb.classList.remove('pop'); void cb.offsetWidth; cb.classList.add('pop'); } }
        if (b.s.bonus !== b.lastBonus) { b.lastBonus = b.s.bonus; b.pops.push({ txt: `อยู่รอด +${SIM().BOAT.survivePts}`, x: 0, y: b.s.y + 30, at: now, big: true }); }
      }
      drawBoat(b, now);
      boatHud(b);
      if (b.s.done) { b.dead = true; A.send('calm:mg:boat:done', { id: b.id, inputs: b.inputs }); boatWait(); return; }
      M.raf = requestAnimationFrame(step);
    };
    M.raf = requestAnimationFrame(step);
  }
  function boatHud(b) {
    const q = (k) => M.el.querySelector(`[data-bh="${k}"]`);
    const sc = q('sc'); const v = num(SIM().boatScore(b.s)); if (sc && sc.textContent !== v) sc.textContent = v;
    const lv = q('lv'); if (lv) [...lv.children].forEach((h, i) => h.classList.toggle('on', i < b.s.lives));
    const cb = q('cb'); if (cb) { const t = `×${b.s.combo}`; const e = cb.querySelector('b'); if (e.textContent !== t) { e.textContent = t; cb.classList.toggle('hot', b.s.combo >= 3); } }
  }
  /* v1.43.0 (รอบ 7) แข่งเรือกระดาษ: กราฟิกใหม่ทั้งหมด (ยังเป็น canvas 2D เบา ๆ เล่นลื่นบนมือถือ)
     ลำธารยามสนธยาของจุดพักใจ: ตลิ่งมีหญ้า กก ก้อนกรวด เสาโคมเรืองแสง · ขอบน้ำมีฟองคลื่น · น้ำไล่เฉดลึก มีสายน้ำไหลและประกายแสง
     ใบบัว (มีรอยแหว่ง/เส้นใบ) + ดอกบัวกลีบซ้อนมีแสงรอบ · หินทรงธรรมชาติมีฟองวนรอบ · เรือกระดาษพับมีรอยพับ/เงา/โยกตามคลื่น
     ฟีดแบ็ก: เลี้ยว = ละอองน้ำข้างเรือ · เก็บดอกบัว = กลีบดอกไม้ + ประกายทอง + วงแสง · ชนหิน = น้ำกระเซ็น + จอสั่น + ขอบจอแดง + หัวใจสั่น */
  const hsh = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  function boatParts(b, now, W, H) {
    b.parts = b.parts || []; const s = b.s;
    if (!b.lastPartAt) b.lastPartAt = now;
    if (!reduce() && now - b.lastPartAt > 40 && !s.done && now >= b.start) {   // ฟองท้ายเรือ (อยู่ในพิกัดโลก = ไหลไปข้างหลังเอง)
      b.lastPartAt = now;
      for (const sd of [-1, 1]) b.parts.push({ k: 'wake', x: s.x + sd * 1.6, y: s.y - 2.2, vx: sd * 0.05 + s.vx * 0.1, vy: -0.02, at: now, life: 900, r: 0.6 + Math.random() * 0.5 });
      if (Math.abs(s.vx) > 0.55) for (let q = 0; q < 2; q += 1) b.parts.push({ k: 'spray', x: s.x - Math.sign(s.vx) * 2.2, y: s.y + Math.random() * 2, vx: -Math.sign(s.vx) * (0.25 + Math.random() * 0.25), vy: 0.15 + Math.random() * 0.2, at: now, life: 520, r: 0.35 + Math.random() * 0.3 });
    }
    b.parts = b.parts.filter((p2) => now - p2.at < p2.life);
    if (b.parts.length > 260) b.parts.splice(0, b.parts.length - 260);
  }
  function boatBurst(b, kind, x, y, now) {
    b.parts = b.parts || []; if (reduce()) return;
    if (kind === 'pick') {
      for (let q = 0; q < 10; q += 1) { const a = (q / 10) * Math.PI * 2; b.parts.push({ k: 'petal', x, y, vx: Math.cos(a) * 0.55, vy: Math.sin(a) * 0.55, at: now, life: 820, r: 1.1, rot: a }); }
      for (let q = 0; q < 8; q += 1) { const a = Math.random() * Math.PI * 2; const v = 0.3 + Math.random() * 0.6; b.parts.push({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, at: now, life: 650, r: 0.5 }); }
      b.parts.push({ k: 'ring', x, y, at: now, life: 600, r: 1 });
    } else {
      for (let q = 0; q < 16; q += 1) { const a = Math.random() * Math.PI * 2; const v = 0.4 + Math.random() * 0.9; b.parts.push({ k: 'splash', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, at: now, life: 600, r: 0.6 + Math.random() * 0.6 }); }
      b.parts.push({ k: 'ring2', x, y, at: now, life: 520, r: 1 });
    }
  }
  function drawBoat(b, now) {
    const cv = M.el && M.el.querySelector('[data-mg-cv]'); if (!cv) return;
    const box = cv.parentElement; const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = box.clientWidth; const H = box.clientHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const half = b.c.half; const bank = Math.max(26, W * 0.09); const k = (W - bank * 2) / (half * 2);
    const by = H * 0.74; const sx = (x) => bank + (x + half) * k; const sy = (y) => by - (y - b.s.y) * k;
    SIM().ensure(b.c, b.s.y + (H / k) + 60);
    const s = b.s; const c = b.c; const T = now / 1000; const top = s.y + (by / k) + 20; const bot = s.y - ((H - by) / k) - 20;
    boatParts(b, now, W, H);
    const hurt = b.hitAt ? Math.max(0, 1 - (now - b.hitAt) / 320) : 0;
    g.save();
    if (hurt && !reduce()) g.translate((hsh(now) - 0.5) * 7 * hurt, (hsh(now + 1) - 0.5) * 7 * hurt);
    // ---- น้ำ: ไล่เฉดลึกกลางลำธาร (สนธยา: น้ำเงินอมเขียว + แสงทองจากฟ้า) ----
    const wg = g.createLinearGradient(bank, 0, W - bank, 0);
    wg.addColorStop(0, '#1E5566'); wg.addColorStop(0.22, '#2C7A8C'); wg.addColorStop(0.5, '#3592A4'); wg.addColorStop(0.78, '#2C7A8C'); wg.addColorStop(1, '#1E5566');
    g.fillStyle = wg; g.fillRect(bank - 6, -10, W - bank * 2 + 12, H + 20);
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, 'rgba(255,214,150,0.16)'); sky.addColorStop(0.5, 'rgba(255,214,150,0.0)'); sky.addColorStop(1, 'rgba(10,30,60,0.18)');
    g.fillStyle = sky; g.fillRect(bank - 6, 0, W - bank * 2 + 12, H);
    // สายน้ำไหล (เส้นโค้งยาว ผูกพิกัดโลก) + ประกายแสงบนผิวน้ำ
    const D2 = 9;
    g.lineCap = 'round';
    for (let i = Math.floor(bot / D2); i <= Math.ceil(top / D2); i += 1) {
      const y0 = sy(i * D2); const hx = hsh(i * 3.1);
      const x0 = sx(-half + 2 + hx * (half * 2 - 4)); const len = (5 + hsh(i * 7.7) * 9) * k;
      g.strokeStyle = `rgba(210,240,255,${0.08 + hsh(i * 1.3) * 0.12})`; g.lineWidth = 1.1 + hsh(i) * 1.2;
      g.beginPath(); g.moveTo(x0, y0 - len / 2); g.bezierCurveTo(x0 + 4, y0 - len / 6, x0 - 4, y0 + len / 6, x0 + Math.sin(T + i) * 2, y0 + len / 2); g.stroke();
      if (hsh(i * 5.3) > 0.55) {
        const gx = sx(-half + 1 + hsh(i * 9.1) * (half * 2 - 2)); const a = 0.25 + 0.55 * Math.max(0, Math.sin(T * 2.6 + i * 1.7));
        g.fillStyle = `rgba(255,236,180,${a})`; g.beginPath(); g.moveTo(gx, y0 - 3); g.lineTo(gx + 1.6, y0); g.lineTo(gx, y0 + 3); g.lineTo(gx - 1.6, y0); g.closePath(); g.fill();
      }
    }
    // ---- ตลิ่ง: ดิน/ทราย + ฟองคลื่นตามขอบ (ขอบหยักขยับช้า) + หญ้า ----
    const D = 6;
    for (const side of [0, 1]) {
      const edge = (yy) => { const wv = Math.sin(yy * 0.035 + side * 2 + T * 0.8) * 3 + Math.sin(yy * 0.11 + side) * 2; return side ? W - bank + wv : bank + wv; };
      const gg = g.createLinearGradient(side ? W : 0, 0, side ? W - bank : bank, 0); gg.addColorStop(0, '#24452A'); gg.addColorStop(0.7, '#36663A'); gg.addColorStop(1, '#4F7A3E');
      g.fillStyle = gg; g.beginPath(); g.moveTo(side ? W : 0, -10);
      for (let yy = -10; yy <= H + 10; yy += 10) g.lineTo(edge(yy) + (side ? 5 : -5), yy);
      g.lineTo(side ? W : 0, H + 10); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(150,120,80,0.75)'; g.lineWidth = 4; g.beginPath();
      for (let yy = -10; yy <= H + 10; yy += 10) { const xx = edge(yy) + (side ? 3 : -3); if (yy === -10) g.moveTo(xx, yy); else g.lineTo(xx, yy); } g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1.6; g.setLineDash([7, 6]); g.lineDashOffset = -T * 14; g.beginPath();
      for (let yy = -10; yy <= H + 10; yy += 10) { const xx = edge(yy) + (side ? -2 : 2); if (yy === -10) g.moveTo(xx, yy); else g.lineTo(xx, yy); } g.stroke(); g.setLineDash([]);
      for (let i = Math.floor(bot / D); i <= Math.ceil(top / D); i += 1) {
        const yy = sy(i * D); const h1 = hsh(i * 2.3 + side * 91); const h2 = hsh(i * 4.1 + side * 37);
        const bx = side ? W - bank * (0.15 + h1 * 0.7) : bank * (0.15 + h1 * 0.7);
        if (h2 < 0.45) {   // กอหญ้า
          g.strokeStyle = h1 > 0.5 ? '#5E9A4A' : '#4C8A40'; g.lineWidth = 1.4; g.beginPath();
          for (let q = -1; q <= 1; q += 1) { g.moveTo(bx + q * 2, yy + 4); g.quadraticCurveTo(bx + q * 3, yy - 2, bx + q * 4 + Math.sin(T * 1.5 + i) * 1.5, yy - 7 - h2 * 6); } g.stroke();
        } else if (h2 < 0.62) {   // กก + ดอกธูปฤาษี
          g.strokeStyle = '#6E9A52'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(bx, yy + 6); g.quadraticCurveTo(bx + 2, yy - 6, bx + Math.sin(T + i) * 2, yy - 16); g.stroke();
          g.fillStyle = '#7A4F2A'; g.beginPath(); g.ellipse(bx + Math.sin(T + i) * 2, yy - 15, 1.8, 4, 0, 0, Math.PI * 2); g.fill();
        } else if (h2 < 0.72) {   // ก้อนกรวด
          g.fillStyle = '#8C8478'; g.beginPath(); g.ellipse(bx, yy, 4 + h1 * 3, 2.6 + h1 * 2, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.ellipse(bx - 1, yy - 1, 2, 1, 0, 0, Math.PI * 2); g.fill();
        } else if (h2 > 0.965) {   // เสาโคมริมน้ำ (แสงอุ่น)
          const lx = side ? W - bank * 0.45 : bank * 0.45;
          const rg = g.createRadialGradient(lx, yy - 14, 1, lx, yy - 14, 26); rg.addColorStop(0, 'rgba(255,214,140,0.55)'); rg.addColorStop(1, 'rgba(255,214,140,0)');
          g.fillStyle = rg; g.fillRect(lx - 26, yy - 40, 52, 52);
          g.fillStyle = '#2A2A30'; g.fillRect(lx - 1, yy - 12, 2, 16);
          g.fillStyle = '#FFE2A0'; g.fillRect(lx - 3.5, yy - 19, 7, 7); g.fillStyle = '#2A2A30'; g.fillRect(lx - 4.5, yy - 21, 9, 2.4);
        } else if (h2 < 0.8) {   // ดอกไม้เล็ก
          g.fillStyle = ['#F6A3C5', '#FFE27A', '#FFFFFF'][Math.floor(h1 * 3)]; g.beginPath(); g.arc(bx, yy, 1.8, 0, Math.PI * 2); g.fill();
        }
      }
    }
    // ---- ดอกบัว: ใบบัวมีรอยแหว่ง + เส้นใบ · ดอกกลีบซ้อน · แสงรอบดอก (ของที่เก็บได้อ่านง่าย) ----
    for (let i = Math.max(0, s.li - 2); i < c.lotus.length; i += 1) {
      const l = c.lotus[i]; if (l.y > top) break; if (l.y < bot || s.got.has(i)) continue;
      const x = sx(l.x); const y = sy(l.y); const R = 6.8 * k; const bob = 1 + Math.sin(T * 2.2 + i) * 0.04;
      const gl = g.createRadialGradient(x, y, R * 0.3, x, y, R * 1.6); gl.addColorStop(0, 'rgba(255,226,150,0.35)'); gl.addColorStop(1, 'rgba(255,226,150,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(x, y, R * 1.6, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(0,30,40,0.25)'; g.beginPath(); g.ellipse(x + 2, y + 3, R * 1.02, R * 0.9, 0, 0, Math.PI * 2); g.fill();
      const pr = i * 0.9;
      g.fillStyle = '#3C8C4A'; g.beginPath(); g.moveTo(x, y); g.arc(x, y, R, pr + 0.32, pr + Math.PI * 2 - 0.05); g.closePath(); g.fill();
      g.strokeStyle = '#2E6E3A'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, R * 0.97, pr + 0.32, pr + Math.PI * 2 - 0.05); g.stroke();
      g.strokeStyle = 'rgba(160,220,150,0.45)'; g.lineWidth = 0.8; g.beginPath(); for (let v = 0; v < 7; v += 1) { const a = pr + 0.5 + v * 0.83; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * R * 0.85, y + Math.sin(a) * R * 0.85); } g.stroke();
      g.save(); g.translate(x, y); g.scale(bob, bob);
      for (let q = 0; q < 8; q += 1) { const a = (q / 8) * Math.PI * 2 + T * 0.25; g.fillStyle = q % 2 ? '#F08DB8' : '#F6A3C5'; g.beginPath(); g.ellipse(Math.cos(a) * R * 0.36, Math.sin(a) * R * 0.36, R * 0.38, R * 0.17, a, 0, Math.PI * 2); g.fill(); }
      for (let q = 0; q < 5; q += 1) { const a = (q / 5) * Math.PI * 2 - T * 0.2; g.fillStyle = '#FCD3E4'; g.beginPath(); g.ellipse(Math.cos(a) * R * 0.18, Math.sin(a) * R * 0.18, R * 0.24, R * 0.12, a, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#FFD45A'; g.beginPath(); g.arc(0, 0, R * 0.15, 0, Math.PI * 2); g.fill(); g.restore();
    }
    // ---- หิน: ทรงไม่สม่ำเสมอ + เงาใต้น้ำ + ฟองวนรอบ + ระลอกด้านต้นน้ำ ----
    for (let i = Math.max(0, s.ri - 2); i < c.rocks.length; i += 1) {
      const r = c.rocks[i]; if (r.y > top + r.r) break; if (r.y < bot - r.r) continue;
      const x = sx(r.x); const y = sy(r.y); const rr = r.r * k;
      g.fillStyle = 'rgba(8,30,40,0.35)'; g.beginPath(); g.ellipse(x + 2, y + rr * 0.35, rr * 1.15, rr * 0.75, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2; g.setLineDash([5, 5]); g.lineDashOffset = -T * 20 - i * 7;
      g.beginPath(); g.ellipse(x, y + rr * 0.1, rr * 1.18, rr * 0.98, 0, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
      g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - rr * 1.3, y - rr * 1.5); g.quadraticCurveTo(x, y - rr * 0.6, x + rr * 1.3, y - rr * 1.5); g.stroke();
      const n = 8; const pts = []; for (let q = 0; q < n; q += 1) { const a = (q / n) * Math.PI * 2; const m = 0.78 + hsh(i * 13 + q) * 0.3; pts.push([x + Math.cos(a) * rr * m, y + Math.sin(a) * rr * m * 0.86]); }
      g.fillStyle = '#5F5A55'; g.beginPath(); pts.forEach(([px, py], q) => (q ? g.lineTo(px, py) : g.moveTo(px, py))); g.closePath(); g.fill();
      g.fillStyle = '#87817A'; g.beginPath(); pts.forEach(([px, py], q) => { const qx = x + (px - x) * 0.78 - rr * 0.1; const qy = y + (py - y) * 0.7 - rr * 0.16; if (q) g.lineTo(qx, qy); else g.moveTo(qx, qy); }); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.32)'; g.beginPath(); g.ellipse(x - rr * 0.3, y - rr * 0.34, rr * 0.3, rr * 0.14, -0.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(100,150,80,0.9)'; g.beginPath(); g.ellipse(x + rr * 0.28, y - rr * 0.42, rr * 0.32, rr * 0.13, 0.3, 0, Math.PI * 2); g.fill();
    }
    // ---- อนุภาค (ใต้เรือ: ฟองท้ายเรือ · ละอองเลี้ยว) ----
    for (const p2 of b.parts) {
      const t = (now - p2.at) / p2.life; const dt = (now - p2.at) / 16.7;
      const px = sx(p2.x + (p2.vx || 0) * dt); const py = sy(p2.y + (p2.vy || 0) * dt);
      if (p2.k === 'wake') { g.fillStyle = `rgba(240,252,255,${0.55 * (1 - t)})`; g.beginPath(); g.arc(px, py, p2.r * k * (1 + t * 1.8), 0, Math.PI * 2); g.fill(); }
      else if (p2.k === 'spray') { g.fillStyle = `rgba(220,245,255,${0.85 * (1 - t)})`; g.beginPath(); g.arc(px, py, p2.r * k, 0, Math.PI * 2); g.fill(); }
    }
    // ---- เรือกระดาษพับ: ตัวเรือ 2 ด้าน (แสง/เงา) · ใบเรือพับ + รอยพับ · ธงทอง · โยกตามคลื่น · เอียงตามการเลี้ยว ----
    const x = sx(s.x); const y = by + Math.sin(T * 3.2) * 1.4; const S2 = 4.2 * k;
    g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - S2 * 0.7, y + S2 * 0.5); g.quadraticCurveTo(x - S2 * 1.1, y + S2 * 1.6, x - S2 * 1.6, y + S2 * 2.8); g.moveTo(x + S2 * 0.7, y + S2 * 0.5); g.quadraticCurveTo(x + S2 * 1.1, y + S2 * 1.6, x + S2 * 1.6, y + S2 * 2.8); g.stroke();
    g.save(); g.translate(x, y); g.rotate(Math.max(-0.5, Math.min(0.5, s.vx * 0.25)));
    if (s.inv > 0 && Math.floor(now / 90) % 2) g.globalAlpha = 0.45;
    g.fillStyle = 'rgba(0,20,30,0.28)'; g.beginPath(); g.ellipse(3, 4, S2 * 1.05, S2 * 0.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#F4F1E6'; g.beginPath(); g.moveTo(-S2 * 1.1, -S2 * 0.05); g.lineTo(0, -S2 * 0.05); g.lineTo(0, S2 * 0.6); g.lineTo(-S2 * 0.6, S2 * 0.6); g.closePath(); g.fill();
    g.fillStyle = '#FFFFFF'; g.beginPath(); g.moveTo(0, -S2 * 0.05); g.lineTo(S2 * 1.1, -S2 * 0.05); g.lineTo(S2 * 0.6, S2 * 0.6); g.lineTo(0, S2 * 0.6); g.closePath(); g.fill();
    g.strokeStyle = '#CFC8B4'; g.lineWidth = 1; g.beginPath(); g.moveTo(-S2 * 1.1, -S2 * 0.05); g.lineTo(S2 * 1.1, -S2 * 0.05); g.moveTo(0, -S2 * 0.05); g.lineTo(0, S2 * 0.6); g.stroke();
    g.fillStyle = '#E4DECB'; g.beginPath(); g.moveTo(-S2 * 0.62, -S2 * 0.05); g.lineTo(0, -S2 * 1.3); g.lineTo(0, -S2 * 0.05); g.closePath(); g.fill();
    g.fillStyle = '#FBF9F2'; g.beginPath(); g.moveTo(0, -S2 * 1.3); g.lineTo(S2 * 0.62, -S2 * 0.05); g.lineTo(0, -S2 * 0.05); g.closePath(); g.fill();
    g.strokeStyle = '#BDB5A0'; g.beginPath(); g.moveTo(0, -S2 * 1.3); g.lineTo(0, -S2 * 0.05); g.stroke();
    g.strokeStyle = '#8A8270'; g.beginPath(); g.moveTo(0, -S2 * 1.3); g.lineTo(0, -S2 * 1.75); g.stroke();
    g.fillStyle = '#F2C14E'; g.beginPath(); g.moveTo(0, -S2 * 1.75); g.quadraticCurveTo(S2 * 0.35, -S2 * 1.7 + Math.sin(T * 8) * 1.5, S2 * 0.6, -S2 * 1.58); g.lineTo(0, -S2 * 1.45); g.closePath(); g.fill();
    g.restore();
    // ---- อนุภาคเหนือเรือ: กลีบดอก · ประกาย · วงแสง · น้ำกระเซ็น ----
    for (const p2 of b.parts) {
      const t = (now - p2.at) / p2.life; const dt = (now - p2.at) / 16.7;
      const px = sx(p2.x + (p2.vx || 0) * dt); const py = sy(p2.y + (p2.vy || 0) * dt);
      if (p2.k === 'petal') { g.save(); g.translate(px, py); g.rotate(p2.rot + t * 4); g.fillStyle = `rgba(246,163,197,${1 - t})`; g.beginPath(); g.ellipse(0, 0, 3.2, 1.6, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
      else if (p2.k === 'spark') { g.fillStyle = `rgba(255,226,122,${1 - t})`; g.beginPath(); g.arc(px, py, 1.8, 0, Math.PI * 2); g.fill(); }
      else if (p2.k === 'ring') { g.strokeStyle = `rgba(255,236,170,${0.9 * (1 - t)})`; g.lineWidth = 2.5; g.beginPath(); g.arc(sx(p2.x), sy(p2.y), 6 + t * 30, 0, Math.PI * 2); g.stroke(); }
      else if (p2.k === 'ring2') { g.strokeStyle = `rgba(255,255,255,${0.9 * (1 - t)})`; g.lineWidth = 3; g.beginPath(); g.ellipse(sx(p2.x), sy(p2.y), 8 + t * 34, (8 + t * 34) * 0.6, 0, 0, Math.PI * 2); g.stroke(); }
      else if (p2.k === 'splash') { g.fillStyle = `rgba(225,246,255,${1 - t})`; g.beginPath(); g.arc(px, py - Math.sin(t * Math.PI) * 10, p2.r * k * 0.9, 0, Math.PI * 2); g.fill(); }
    }
    // คะแนนลอย
    b.pops = b.pops.filter((p2) => now - p2.at < 900);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const p2 of b.pops) {
      const t = (now - p2.at) / 900; const px = p2.big ? W / 2 : sx(p2.x); const py = (p2.big ? H * 0.3 : sy(p2.y)) - t * 34;
      g.globalAlpha = 1 - t * t; g.font = `800 ${p2.big ? 19 : 16}px system-ui, sans-serif`;
      g.lineWidth = 4; g.strokeStyle = 'rgba(20,26,54,.85)'; g.strokeText(p2.txt, px, py); g.fillStyle = p2.big ? '#9BE3B6' : '#FFE27A'; g.fillText(p2.txt, px, py);
      if (!p2.big && p2.combo >= 2) { g.font = '800 12px system-ui, sans-serif'; g.strokeText(`คอมโบ ×${p2.combo}`, px, py + 16); g.fillStyle = '#F6A3C5'; g.fillText(`คอมโบ ×${p2.combo}`, px, py + 16); }
      g.globalAlpha = 1;
    }
    g.restore();
    // ขอบจอแดงจาง ๆ ตอนชน · ไฟส่องขอบจอ (vignette) ให้ดูมีมิติ
    const vg = g.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.35, W / 2, H * 0.55, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, hurt ? `rgba(220,40,40,${0.45 * hurt})` : 'rgba(6,14,30,0.35)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
  }
  function boatWait() { const h = M.el && M.el.querySelector('.cl-mg-hud'); if (h) h.insertAdjacentHTML('afterend', '<p class="cl-mg-wait" data-mg-chk>จบเกม! กำลังตรวจคะแนน…</p>'); }
  function boatResult(msg) {
    if (M.kind !== 'boat') return;
    cancelAnimationFrame(M.raf); M.boat = null;
    M.el.className = 'cl-mg cl-mg-big';
    const top = (msg.top || []).map((t, i) => `<li class="${t.me ? 'me' : ''}"><span>${i + 1}</span><b>${esc(t.name)}</b><em>${num(t.best)}</em></li>`).join('');
    M.el.innerHTML = `${head('boat')}<div class="cl-mg-end cl-bt-end">${I('sailboat', 'icon icon-lg')}
      ${msg.newBest ? `<span class="cl-bt-new">${I('trophy', 'icon icon-xs')} สถิติใหม่!</span>` : ''}
      <b class="cl-mg-title">${num(msg.score)} คะแนน</b>
      <small>${msg.timeUp ? 'ล่องครบ 5 นาที!' : 'เรือล่ม (หัวใจหมด)'} · เวลา ${esc(msg.secs)} วิ · ระยะ ${num(Math.round((msg.dist || 0) / 10))} ม.</small>
      <div class="cl-bt-break"><span>ระยะทาง<b>${num(Math.floor((msg.dist || 0) / 10))}</b></span><span>ดอกบัว ${num(msg.stars)} ดอก<b>${num(msg.lotusPts || 0)}</b></span><span>อยู่รอด<b>${num(msg.bonus || 0)}</b></span><span>คอมโบสูงสุด<b>×${num(msg.bestCombo || 0)}</b></span></div>
      <small>สถิติของคุณ ${num(msg.best)}</small>${expLine({ ...msg, newBest: false })}
      ${top ? `<div class="cl-bt-top"><b>${I('trophy', 'icon icon-xs')} คะแนนสูงสุดในจุดพักใจ</b><ol>${top}</ol></div>` : ''}
      <div class="cl-mg-btns"><button type="button" class="cl-mg-go" data-mg="boat-again">${I('rotate-ccw')} เล่นอีกรอบ</button><button type="button" class="cl-mg-sec" data-mg="close">ปิด</button></div></div>`;
  }

  /* ---------------------------------------------------------------- XO คำศัพท์ ---------------------------------------------------------------- */
  function opponentAtTable() {
    for (const id of ['g0', 'g1']) { const u = A.S.taken.get(id); if (u && u !== A.S.me) { const p = A.S.players.get(u); return p ? { id: u, name: p.name } : null; } }
    return null;
  }
  function openXO() {
    const el = panel('xo', 'cl-mg-big cl-mg-xo');
    if (M.xo && M.xo.game) { renderXO(); return; }
    M.xo = M.xo || {};
    const opp = opponentAtTable();
    const wait = M.xo.waiting;
    el.innerHTML = `${head('xo')}<div class="cl-mg-lobby">
      <p>เลือกช่องในตาของเรา แล้ว<b>ตอบคำศัพท์ให้ถูก</b>จึงได้ลงช่องนั้น — ตอบผิดหรือหมดเวลา = เสียตา · เรียงครบ 3 ช่องก่อนชนะ</p>
      ${wait ? `<p class="cl-mg-wait">รอ ${esc(wait.name)} ตอบรับคำชวน…</p>` : ''}
      <div class="cl-mg-btns col">
        ${opp ? `<button type="button" class="cl-mg-go" data-mg="xo-invite" ${wait ? 'disabled' : ''}>${I('users')} ชวน ${esc(opp.name)} เล่น</button>` : '<small class="cl-mg-note">ยังไม่มีใครนั่งฝั่งตรงข้าม — เพื่อนในห้องมานั่งที่โต๊ะนี้แล้วชวนเล่นได้</small>'}
        <button type="button" class="cl-mg-${opp ? 'sec' : 'go'}" data-mg="xo-bot">${I('cpu')} เล่นกับบอท</button>
        <button type="button" class="cl-mg-sec" data-mg="xo-stand">${I('arrow-left')} ลุกจากโต๊ะ</button>
      </div></div>`;
  }
  function renderXO(extra = {}) {
    const x = M.xo; const G = x && x.game; if (!G || !M.el || M.kind !== 'xo') return;
    const turnTxt = G.result ? '' : G.myTurn ? (x.q ? 'ตอบให้ถูกเพื่อลงช่องนี้' : 'ตาของเรา — เลือกช่องที่ว่าง') : `ตาของ ${esc(G.names[G.turn])}${G.thinking !== undefined && G.thinking !== null ? ' — กำลังตอบคำถาม…' : ''}`;
    const mark = (v) => (v === 'X' ? `<span class="xo-x" aria-label="X">✕</span>` : v === 'O' ? `<span class="xo-o" aria-label="O">◯</span>` : '');
    const cells = G.board.map((v, i) => `<button type="button" class="xo-cell${G.line && G.line.includes(i) ? ' win' : ''}${x.q && x.q.cell === i ? ' pick' : ''}${G.thinking === i ? ' think' : ''}" data-mg-cell="${i}" ${v || !G.myTurn || x.q || G.result ? 'disabled' : ''} aria-label="ช่อง ${i + 1}${v ? ` ${v}` : ' ว่าง'}">${mark(v)}</button>`).join('');
    let qhtml = '';
    if (x.q) {
      const q = x.q.q; const en = q.mode === 'en2th';
      qhtml = `<div class="cl-mg-xoq"><span class="cl-mg-th${en ? ' en' : ''}"${en ? ' lang="en"' : ''}>${esc(q.prompt)}</span><small>${en ? 'เลือกความหมายภาษาไทย' : 'เลือกคำภาษาอังกฤษ'}${q.posTh ? ` · ${esc(q.posTh)}` : ''}</small>
        <div class="cl-mg-tbar"><i style="animation-duration:${Number(q.secs)}s"></i></div>
        <div class="cl-quiz-ops">${q.options.map((o, i) => `<button type="button" class="cl-quiz-op${x.picked === i ? ' picked' : ''}${x.reveal ? (i === x.reveal.answer ? ' right' : x.picked === i ? ' wrong' : '') : ''}" data-mg-ans="${i}" ${x.reveal || x.picked !== undefined ? 'disabled' : ''}${en ? '' : ' lang="en"'}><kbd>${i + 1}</kbd><span>${esc(o)}</span></button>`).join('')}</div></div>`;
    }
    const res = G.result ? `<div class="cl-mg-end small"><b class="cl-mg-title">${G.result === 'win' ? 'ชนะ!' : G.result === 'draw' ? 'เสมอ' : 'แพ้'}${G.forfeit ? (G.result === 'win' ? ' (อีกฝ่ายลุกจากโต๊ะ)' : ' (ลุกจากโต๊ะ)') : ''}</b>${expLine(G)}
      <div class="cl-mg-btns"><button type="button" class="cl-mg-go" data-mg="${G.bot ? 'xo-bot' : 'xo-invite'}">${I('rotate-ccw')} ${G.bot ? 'เล่นกับบอทอีก' : 'ชวนเล่นอีก'}</button><button type="button" class="cl-mg-sec" data-mg="xo-lobby">กลับ</button></div></div>` : '';
    M.el.innerHTML = `${head('xo')}<div class="cl-mg-xohead"><span class="${G.me === 'X' ? 'me' : ''}">${mark('X')} ${esc(G.names.X)}</span><small>vs</small><span class="${G.me === 'O' ? 'me' : ''}">${mark('O')} ${esc(G.names.O)}</span></div>
      <p class="cl-mg-tip" aria-live="polite">${turnTxt}${extra.note ? ` <em>${esc(extra.note)}</em>` : ''}</p>
      <div class="xo-grid">${cells}</div>${qhtml}${res}`;
  }
  const WHY_TH = { wrong: 'ตอบผิด เสียตา', time: 'หมดเวลา เสียตา', pick_time: 'ไม่ได้เลือกช่องในเวลา เสียตา' };
  function xoState(msg) {
    M.xo = M.xo || {}; const x = M.xo;
    x.waiting = null;
    x.game = { ...(x.game || {}), ...msg, result: null, line: null };
    if (msg.start) { x.q = null; x.reveal = null; x.picked = undefined; if (M.kind !== 'xo') openXO(); }
    if (msg.last && msg.last.by === x.game.me) { /* ตาเราจบแล้ว — ล้างโจทย์ (ยกเว้นกำลังโชว์เฉลย) */ if (!x.reveal) x.q = null; }
    const note = msg.last && msg.last.why && msg.last.by !== x.game.me ? `${x.game.names[msg.last.by]}: ${WHY_TH[msg.last.why] || ''}` : msg.last && msg.last.why && msg.last.by === x.game.me && msg.last.why === 'pick_time' ? WHY_TH.pick_time : '';
    if (M.kind === 'xo') renderXO({ note });
  }
  function xoQ(msg) { const x = M.xo; if (!x || !x.game) return; x.q = { cell: msg.cell, q: msg.q }; x.reveal = null; x.picked = undefined; renderXO(); }
  function xoReveal(msg) {
    const x = M.xo; if (!x || !x.q) return;
    x.reveal = msg.quiz; renderXO({ note: msg.ok ? 'ตอบถูก ได้ลงช่อง!' : WHY_TH.wrong });
    setTimeout(() => { if (M.xo === x && x.reveal === msg.quiz) { x.q = null; x.reveal = null; x.picked = undefined; renderXO(); } }, 1400);
  }
  function xoEnd(msg) {
    const x = M.xo || (M.xo = {});
    x.game = { ...(x.game || { names: { X: '', O: '' }, me: 'X' }), board: msg.board, result: msg.result, line: msg.line, forfeit: msg.forfeit, bot: msg.bot, exp: msg.exp, capped: msg.capped, myTurn: false };
    x.q = null; x.reveal = null;
    if (M.kind !== 'xo') { const me = A.S.players.get(A.S.me); if (me && me.pose && tableSeat(me.pose.at)) openXO(); else { A.App().toast(`XO คำศัพท์: ${msg.result === 'win' ? 'ชนะ' : msg.result === 'draw' ? 'เสมอ' : 'แพ้'}`, 'info'); return; } }
    renderXO();
  }
  function xoInvited(msg) {
    const host = A.S.root && A.S.root.querySelector('#cl-quiz'); if (!host) return;
    let el = A.S.root.querySelector('#cl-mg-inv');
    if (!el) { el = document.createElement('div'); el.id = 'cl-mg-inv'; el.className = 'cl-mg-inv'; el.setAttribute('role', 'alertdialog'); host.parentElement.appendChild(el); el.addEventListener('click', onClick); }
    el.hidden = false;
    const g = msg.card ? 'card' : 'xo';
    el.innerHTML = `${I(msg.card ? 'layers' : 'grid-3x3')}<span><b>${esc(msg.from.name)}</b> ชวนเล่น${msg.card ? `ไพ่จับคู่คำศัพท์${msg.mode ? ` (${esc(modeTh(msg.mode))})` : ''}` : ' XO คำศัพท์'}</span><div class="cl-mg-btns"><button type="button" class="cl-mg-go" data-mg="${g}-yes">เล่น</button><button type="button" class="cl-mg-sec" data-mg="${g}-no">ไม่เล่น</button></div><i class="cl-mg-invt" style="animation-duration:${Number(msg.secs) || 20}s"></i>`;
    clearTimeout(M.invT); M.invT = setTimeout(hideInv, (Number(msg.secs) || 20) * 1000);
  }
  function hideInv() { if (!A) return; const el = A.S.root && A.S.root.querySelector('#cl-mg-inv'); if (el) { el.hidden = true; el.innerHTML = ''; } clearTimeout(M.invT); }

  /* ---------------------------------------------------------------- ไพ่จับคู่คำศัพท์ (ในเต็นท์) ---------------------------------------------------------------- */
  function cardMate() {
    const me = A.S.players.get(A.S.me); const at = me && me.pose && me.pose.at; if (!cardSeat(at)) return null;
    const other = at.slice(0, -1) + (at.endsWith('a') ? 'b' : 'a'); const u = A.S.taken.get(other);
    const p = u && u !== A.S.me ? A.S.players.get(u) : null; return p ? { id: u, name: p.name } : null;
  }
  /* v1.43.0 (รอบ 7) โหมดไพ่ 5 แบบ (สำรับสร้างที่เซิร์ฟเวอร์ · ภาพ/ประโยคจากชุด Picture Quest ที่ตรวจแล้ว) */
  const CARD_MODES = [
    { id: 'meaning', icon: 'languages', th: 'คำ ↔ ความหมาย', sub: 'อังกฤษ–ไทย', how: 'คำอังกฤษ 6 ใบ กับความหมายไทย 6 ใบ' },
    { id: 'picture', icon: 'image', th: 'คำ ↔ ภาพ', sub: 'จับคู่กับรูป', how: 'คำอังกฤษ 6 ใบ กับภาพสิ่งของ 6 ใบ' },
    { id: 'sound', icon: 'volume-2', th: 'คำ ↔ เสียง', sub: 'ฟังแล้วจับคู่', how: 'คำอังกฤษ 6 ใบ กับไพ่เสียง 6 ใบ (เปิดแล้วจะอ่านออกเสียง แตะซ้ำเพื่อฟังอีก)' },
    { id: 'sentence', icon: 'book-open', th: 'คำ ↔ ประโยค', sub: 'เติมคำในประโยค', how: 'คำอังกฤษ 6 ใบ กับประโยคตัวอย่างที่เว้นช่องไว้ 6 ใบ' },
    { id: 'theme', icon: 'layers', th: 'หมวดคำศัพท์', sub: 'ครัว สวน ห้องเรียน…', how: 'คำศัพท์หมวดเดียวกัน (สุ่มหมวด) กับความหมายไทย' },
  ];
  const modeTh = (id) => (CARD_MODES.find((m) => m.id === id) || CARD_MODES[0]).th;
  function sayWord(w) { try { if (A.App && A.App().speak) A.App().speak(String(w || ''), { lang: 'en-US' }); else if (window.speechSynthesis) { const u = new SpeechSynthesisUtterance(String(w || '')); u.lang = 'en-US'; u.rate = 0.9; speechSynthesis.cancel(); speechSynthesis.speak(u); } } catch (_) { /* - */ } }
  function cardFace(v) {
    if (!v) return '';
    if (v.side === 'pic' && v.pic) {
      const p = v.pic; const k = 100 / p.s;   // ครอปจัตุรัสจากภาพฉาก: ขนาดพื้นหลัง = ภาพเต็ม × (100/ด้านครอป)%
      return `<span class="mg-pic" role="img" aria-label="ภาพ${v.done ? ` ${esc(v.text)}` : 'สิ่งของ'}" style="background-image:url('${esc(p.src)}');background-size:${(p.vw * k).toFixed(1)}% ${(p.vh * k).toFixed(1)}%;background-position:${(p.vw - p.s > 0 ? (p.x / (p.vw - p.s)) * 100 : 0).toFixed(1)}% ${(p.vh - p.s > 0 ? (p.y / (p.vh - p.s)) * 100 : 0).toFixed(1)}%"></span>${v.done ? `<small lang="en">${esc(v.text)}</small>` : ''}`;
    }
    if (v.side === 'snd') return `<span class="mg-snd" data-mg-say="${esc(v.text)}">${I('volume-2', 'icon icon-lg')}<small>${v.done ? `<span lang="en">${esc(v.text)}</span>` : 'แตะฟังอีกครั้ง'}</small></span>`;
    if (v.side === 'ex') return `<span class="mg-ex" lang="en">${esc(v.text)}</span>`;
    return esc(v.text);
  }
  function openCard() {
    const el = panel('card', 'cl-mg-big cl-mg-card');
    if (M.card && M.card.game && !M.card.game.result) { renderCard(); return; }
    M.card = M.card || {};
    const opp = cardMate(); const wait = M.card.waiting;
    const md = M.card.mode || 'meaning';
    el.innerHTML = `${head('card')}<div class="cl-mg-lobby">
      <div class="mg-modes" role="radiogroup" aria-label="เลือกโหมดไพ่">${CARD_MODES.map((m) => `<button type="button" role="radio" aria-checked="${m.id === md}" class="mg-mode${m.id === md ? ' on' : ''}" data-mg-mode="${m.id}">${I(m.icon)}<b>${m.th}</b><small>${m.sub}</small></button>`).join('')}</div>
      <p>ไพ่คว่ำ 12 ใบ = 6 คู่ · ${esc((CARD_MODES.find((m) => m.id === md) || CARD_MODES[0]).how)} · เปิดทีละ 2 ใบ <b>ถ้าเป็นคู่กันได้ 1 แต้มและเปิดต่อ</b> ถ้าไม่ใช่ไพ่จะคว่ำกลับ — จำตำแหน่งให้ดี</p>
      ${wait ? `<p class="cl-mg-wait">รอ ${esc(wait.name)} ตอบรับคำชวน…</p>` : ''}
      <div class="cl-mg-btns col">
        ${opp ? `<button type="button" class="cl-mg-go" data-mg="card-invite" ${wait ? 'disabled' : ''}>${I('users')} ชวน ${esc(opp.name)} เล่น</button>` : '<small class="cl-mg-note">ยังไม่มีใครนั่งในเต็นท์นี้ — เพื่อนเข้ามานั่งอีกเบาะแล้วชวนเล่นได้</small>'}
        <button type="button" class="cl-mg-${opp ? 'sec' : 'go'}" data-mg="card-solo">${I('layers')} เล่นคนเดียว</button>
        <button type="button" class="cl-mg-sec" data-mg="card-stand">${I('arrow-left')} ลุกออกจากเต็นท์</button>
      </div></div>`;
  }
  function renderCard(extra = {}) {
    const c = M.card; const G = c && c.game; if (!G || !M.el || M.kind !== 'card') return;
    const nm = (k) => esc(G.names[k] || '');
    const turnTxt = G.result ? '' : G.solo ? `เปิดไปแล้ว ${num(G.flips)} ครั้ง` : G.myTurn ? 'ตาของเรา — เปิดไพ่ 2 ใบ' : `ตาของ ${nm(G.turn)}`;
    const cards = G.cards.map((v, i) => `<button type="button" class="mg-card${v ? ' up' : ''}${v && v.done ? ` done ${v.by === G.me ? 'mine' : 'theirs'}` : ''}" data-mg-card="${i}" ${(v && v.side !== 'snd') || (!v && (!G.myTurn || G.result)) ? 'disabled' : ''} aria-label="ไพ่ใบที่ ${i + 1}${v ? ` ${v.side === 'pic' ? 'ภาพ' : v.side === 'snd' ? 'เสียง' : esc(v.text)}` : ' คว่ำอยู่'}">
        <span class="mg-card-in"><span class="mg-card-back" aria-hidden="true">${I('layers')}</span><span class="mg-card-face${v && v.side === 'en' ? ' en' : ''}${v ? ` s-${v.side}` : ''}"${v && v.side === 'en' ? ' lang="en"' : ''}>${cardFace(v)}</span></span></button>`).join('');
    const scores = G.solo ? `<span class="me">คู่ที่เจอ ${num(G.score.A)}/6</span><small class="mg-mode-tag">${esc(modeTh(G.mode))}${G.theme ? ` · ${esc(G.theme)}` : ''}</small>` : `<span class="${G.me === 'A' ? 'me' : ''}">${nm('A')} ${num(G.score.A)}</span><small>vs</small><span class="${G.me === 'B' ? 'me' : ''}">${nm('B')} ${num(G.score.B)}</span>`;
    const RES = { win: 'ชนะ!', lose: 'แพ้', draw: 'เสมอ', done: 'จับคู่ครบแล้ว!', quit: 'เลิกเล่น' };
    const res = G.result ? `<div class="cl-mg-end small"><b class="cl-mg-title">${RES[G.result] || ''}${G.forfeit && !G.solo ? (G.result === 'win' ? ' (อีกฝ่ายลุกออกไป)' : '') : ''}</b>${G.solo && G.result === 'done' ? `<small>เปิดไพ่ ${num(G.flips)} ครั้ง · สถิติ ${num(G.best)}</small>` : ''}${expLine(G)}
      <div class="cl-mg-btns"><button type="button" class="cl-mg-go" data-mg="${G.solo ? 'card-solo' : 'card-invite'}">${I('rotate-ccw')} ${G.solo ? 'เล่นอีกรอบ' : 'ชวนเล่นอีก'}</button><button type="button" class="cl-mg-sec" data-mg="card-lobby">กลับ</button></div></div>` : '';
    M.el.innerHTML = `${head('card')}<div class="cl-mg-xohead">${scores}</div><p class="cl-mg-tip" aria-live="polite">${turnTxt}${extra.note ? ` <em>${esc(extra.note)}</em>` : ''}</p>
      <div class="mg-cards m-${esc(G.mode || 'meaning')}">${cards}</div>${res}`;
  }
  function cardState(msg) {
    M.card = M.card || {}; const c = M.card; c.waiting = null;
    c.game = { ...(c.game || {}), ...msg, result: null };
    if (Number.isInteger(msg.flipped) && msg.cards && msg.cards[msg.flipped] && msg.cards[msg.flipped].side === 'snd') sayWord(msg.cards[msg.flipped].text);   // ไพ่เสียง: อ่านออกเสียงทันทีที่เปิด
    if (msg.start && M.kind !== 'card') openCard();
    const note = msg.match === true ? 'จับคู่ได้! เปิดต่อเลย' : msg.match === false ? 'ไม่ใช่คู่กัน' : msg.note === 'time' ? 'หมดเวลา' : '';
    if (M.kind === 'card') renderCard({ note });
  }
  function cardEnd(msg) {
    const c = M.card || (M.card = {});
    c.game = { ...(c.game || {}), ...msg, myTurn: false };
    if (M.kind !== 'card') { const me = A.S.players.get(A.S.me); if (me && me.pose && cardSeat(me.pose.at)) openCard(); else return; }
    renderCard();
  }
  function cardInvited(msg) { xoInvited({ ...msg, card: true }); }

  /* ---------------------------------------------------------------- ข้อความ/ปุ่ม/แป้น ---------------------------------------------------------------- */
  function onMsg(msg) {
    switch (msg.type) {
      case 'calm:mg:skip:ready': skipReady(msg); break;
      case 'calm:mg:skip:result': skipResult(msg); break;
      case 'calm:mg:stone': stoneOf(msg); break;
      case 'calm:mg:fly:word': flyWord(msg); break;
      case 'calm:mg:fly:tap': flyTapRes(msg); break;
      case 'calm:mg:fly:end': flyEnd(msg); break;
      case 'calm:mg:boat:ready': boatReady(msg); break;
      case 'calm:mg:boat:result': boatResult(msg); break;
      case 'calm:mg:xo:state': xoState(msg); break;
      case 'calm:mg:xo:q': xoQ(msg); break;
      case 'calm:mg:xo:reveal': xoReveal(msg); break;
      case 'calm:mg:xo:end': xoEnd(msg); break;
      case 'calm:mg:xo:invited': xoInvited(msg); break;
      case 'calm:mg:card:state': cardState(msg); break;
      case 'calm:mg:card:end': cardEnd(msg); break;
      case 'calm:mg:card:invited': cardInvited(msg); break;
      case 'calm:mg:card:invite-off': hideInv(); break;
      case 'calm:mg:card:waiting': M.card = M.card || {}; M.card.waiting = msg.to; if (M.kind === 'card' && !(M.card.game && !M.card.game.result)) openCard(); break;
      case 'calm:mg:card:declined': if (M.card) M.card.waiting = null; A.App().toast(msg.reason === 'no' ? 'อีกฝ่ายยังไม่อยากเล่นตอนนี้' : msg.reason === 'left' ? 'อีกฝ่ายออกจากเต็นท์แล้ว' : 'คำชวนหมดเวลา', 'info'); if (M.kind === 'card' && !(M.card && M.card.game && !M.card.game.result)) openCard(); break;
      case 'calm:mg:xo:invite-off': hideInv(); break;
      case 'calm:mg:xo:waiting': M.xo = M.xo || {}; M.xo.waiting = msg.to; if (M.kind === 'xo' && !(M.xo.game && !M.xo.game.result)) openXO(); break;
      case 'calm:mg:xo:declined': if (M.xo) M.xo.waiting = null; A.App().toast(msg.reason === 'no' ? 'อีกฝ่ายยังไม่อยากเล่นตอนนี้' : msg.reason === 'left' ? 'อีกฝ่ายลุกจากโต๊ะแล้ว' : 'คำชวนหมดเวลา', 'info'); if (M.kind === 'xo' && !(M.xo && M.xo.game && !M.xo.game.result)) openXO(); break;
      default: break;
    }
  }
  /** calm:error ที่เกี่ยวกับมินิเกม → คืนสถานะปุ่ม (ข้อความแจ้งเตือนแสดงโดย calm.js) */
  function onError(msg) {
    const c = String(msg.code || '');
    if (M.kind === 'skip' && M.skip && (c === 'MG_COOLDOWN' || c === 'MG_BAD' || c === 'FAR')) { M.skip.busy = false; M.skip.step = 0; renderSkip(); }
    if (c === 'FAR' && (M.kind === 'fly' || M.kind === 'boat') && !M.fly && !M.boat) close(false);
    if (M.kind === 'boat' && (c === 'MG_TOO_FAST' || c === 'MG_BAD' || c === 'MG_NO_GAME')) { const w = M.el && M.el.querySelector('[data-mg-chk]'); if (w) w.textContent = msg.message || 'ตรวจผลไม่ผ่าน'; }
    if (M.kind === 'xo' && M.xo) { if (c === 'MG_PENDING' || c === 'MG_NO_OPP' || c === 'MG_BLOCKED') { M.xo.waiting = null; openXO(); } }
    if (M.kind === 'card' && M.card) { if (c === 'MG_PENDING' || c === 'MG_NO_OPP' || c === 'MG_BLOCKED') { M.card.waiting = null; openCard(); } }
  }
  function onClick(e) {
    { const say = e.target.closest && e.target.closest('[data-mg-say]'); if (say) { sayWord(say.dataset.mgSay); return; } }   // ไพ่เสียงที่เปิดอยู่: แตะฟังซ้ำ (ไม่ส่งเปิดไพ่)
    const t = e.target.closest('button'); if (!t || t.disabled) return;
    const a = t.dataset.mg;
    if (a === 'close') { close(); return; }
    if (a === 'skip-go') { skipGo(); return; }
    if (a === 'fly-again') { openFly(); return; }
    if (a === 'boat-again') { openBoat(); return; }
    if (a === 'xo-bot') { if (M.xo) M.xo.game = null; A.send('calm:mg:xo:bot'); return; }
    if (a === 'xo-invite') { if (M.xo) M.xo.game = null; A.send('calm:mg:xo:invite'); return; }
    if (a === 'xo-lobby') { if (M.xo) M.xo.game = null; openXO(); return; }
    if (a === 'xo-stand') { close(false); A.standUp(); return; }
    if (a === 'xo-yes' || a === 'xo-no') { A.send('calm:mg:xo:reply', { ok: a === 'xo-yes' }); hideInv(); return; }
    if (a === 'card-yes' || a === 'card-no') { A.send('calm:mg:card:reply', { ok: a === 'card-yes' }); hideInv(); return; }
    if (a === 'card-solo') { const md = (M.card && M.card.mode) || 'meaning'; if (M.card) M.card.game = null; A.send('calm:mg:card:solo', { mode: md }); return; }
    if (a === 'card-invite') { const md = (M.card && M.card.mode) || 'meaning'; if (M.card) M.card.game = null; A.send('calm:mg:card:invite', { mode: md }); return; }
    if (a === 'card-lobby') { if (M.card) M.card.game = null; openCard(); return; }
    if (a === 'card-stand') { close(false); A.standUp(); return; }
    if (t.dataset.mgMode !== undefined) { M.card = M.card || {}; M.card.mode = t.dataset.mgMode; openCard(); return; }
    if (t.dataset.mgCard !== undefined && M.card && M.card.game && !t.classList.contains('up')) { A.send('calm:mg:card:flip', { gid: M.card.game.gid, i: Number(t.dataset.mgCard) }); return; }
    if (t.dataset.mgFly !== undefined) { flyTap(Number(t.dataset.mgFly)); return; }
    if (t.dataset.mgCell !== undefined && M.xo && M.xo.game) { A.send('calm:mg:xo:pick', { cell: Number(t.dataset.mgCell) }); return; }
    if (t.dataset.mgAns !== undefined && M.xo && M.xo.q) { const i = Number(t.dataset.mgAns); M.xo.picked = i; renderXO(); A.send('calm:mg:xo:ans', { gid: M.xo.game.gid, choice: i }); }
  }
  /** แป้นพิมพ์ระหว่างเปิดเกม → true = ใช้แล้ว (calm.js ไม่ต้องทำต่อ) */
  function onKey(e, k) {
    if (!M.kind) return false;
    const down = e.type === 'keydown';
    if (M.kind === 'boat' && M.boat) {
      if (['a', 'ArrowLeft'].includes(k)) { M.boat.keys.l = down; e.preventDefault(); return true; }
      if (['d', 'ArrowRight'].includes(k)) { M.boat.keys.r = down; e.preventDefault(); return true; }
    }
    if (!down) return true;
    if (k === 'Escape' && !e.repeat) {
      if (M.kind === 'xo' && M.xo && M.xo.game && !M.xo.game.result) return true;   // กลางเกม XO: ปิดด้วยปุ่ม (กันเผลอ)
      if (M.kind === 'card' && M.card && M.card.game && !M.card.game.result) return true;
      close(); return true;
    }
    if (M.kind === 'skip' && (k === ' ' || k === 'e' || k === 'Enter') && !e.repeat) { e.preventDefault(); skipGo(); return true; }
    if (M.kind === 'fly' && M.fly && /^[a-z]$/.test(k) && !e.repeat) {
      e.preventDefault();
      const l = M.fly.letters.find((x) => x.c === k && !x.used && !x.pending); if (l) flyTap(l.i); return true;
    }
    if (M.kind === 'xo' && M.xo && M.xo.q && /^[1-4]$/.test(k) && !e.repeat) { const b = M.el.querySelector(`[data-mg-ans="${Number(k) - 1}"]`); if (b) b.click(); return true; }
    return true;   // เปิดเกมอยู่: ไม่เดิน/ไม่กระโดด
  }
  function open(kind) { if (kind === 'skip') openSkip(); else if (kind === 'fly') openFly(); else if (kind === 'boat') openBoat(); else if (kind === 'xo') openXO(); else if (kind === 'card') openCard(); }
  /** ผู้เล่นลุก/ออกจากโต๊ะ (pose เปลี่ยน) → ปิดแผง XO ที่ไม่มีเกม */
  function onPose(me) {
    if (M.kind === 'xo' && !(me && me.pose && tableSeat(me.pose.at)) && !(M.xo && M.xo.game && M.xo.game.result)) close(false);
    if (M.kind === 'card' && !(me && me.pose && cardSeat(me.pose.at)) && !(M.card && M.card.game && M.card.game.result)) close(false);
    if (me && me.pose && tableSeat(me.pose.at) && !M.kind) openXO();
    if (me && me.pose && cardSeat(me.pose.at) && !M.kind) openCard();
  }
  function reset() { close(false); hideInv(); M.xo = null; M.card = null; }

  window.EQCalmMG = { init, nearest, label, open, close, isOpen, onMsg, onError, onKey, onPose, reset, tableSeat, cardSeat, _M: M };
}());
