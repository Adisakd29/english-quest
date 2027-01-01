/* =====================================================================
   v1.43.0 จุดพักใจ — นำทางไปสถานที่ (window.EQCalmNav)
   ไม่ใช้ป้ายในฉาก (เจ้าของให้เอาป้ายออกตั้งแต่ 1.42.0) → ปุ่ม "สถานที่" ที่แถบล่าง:
   - รายการสถานที่จริงจากข้อมูลโลกของเซิร์ฟเวอร์ (เต็นท์ 3 หลัง · บ้านพัก 2 หลัง · น้ำตก · ร้าน · ท่าเรือ · กองไฟ) + ระยะทางจริง
   - เลือกแล้ว: ลูกศรชี้ทาง (ตามมุมกล้อง) + ระยะ · "เดินไปให้" = หาเส้นทางเลี่ยงสิ่งกีดขวางจริง (ตาราง 0.2 ม. + A*)
     แล้วเดินด้วยระบบเดินปกติ (ชนผนัง/ของเหมือนเดินเอง · ส่งตำแหน่งให้เซิร์ฟเวอร์ตามปกติ — ไม่วาร์ป)
   - แตะจอย/กด W A S D = หยุดเดินอัตโนมัติทันที (ลูกศรยังอยู่) · ถึงแล้ว = แจ้งและปิด
   ===================================================================== */
(function () {
  'use strict';
  const App = () => window.EQApp;
  const C = () => window.EQCalm && window.EQCalm._S;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (n, cls = 'icon icon-sm') => `<svg class="${cls}" aria-hidden="true"><use href="/assets/icons/icons.svg#${n}"></use></svg>`;
  const toX = (x) => (x - 800) / 100; const toZ = (y) => ((y - 645) / 100) * 1.6;
  const fromX = (X) => X * 100 + 800; const fromZ = (Z) => 645 + (Z / 1.6) * 100;
  const rot = (X, Z, r, dx, dz) => [X + Math.cos(r) * dx + Math.sin(r) * dz, Z - Math.sin(r) * dx + Math.cos(r) * dz];
  const PR = 0.26; const CELL = 0.2;
  const N = { root: null, target: null, walk: false, path: null, i: 0, grid: null, last: null, stuckAt: 0, replans: 0, hud: null };

  /** สถานที่จากข้อมูลโลกจริง (world.park ฯลฯ) — tx/tz = จุดหมาย (ข้างในอาคาร = กลางห้องใกล้ประตู) */
  function places() {
    const S = C(); const w = S && S.world; if (!w) return [];
    const out = []; const P = w.park || {};
    // จุดหมายในอาคาร = ข้างที่นั่งแรกที่ยังว่าง (ถึงแล้วกดนั่งได้ทันที · ไม่ไปยืนซ้อนคนที่นั่งอยู่)
    const seat = (pre) => { const L = (w.seats || []).filter((q) => q.id.startsWith(pre)); return L.find((q) => !(S.taken && S.taken.has(q.id))) || L[0]; };
    const TENT = ['สีส้ม', 'สีเขียว', 'สีฟ้า'];
    if (P.camp) {
      (P.camp.tents || []).forEach((t, i) => { const q = seat(`t${i}`); const [X, Z] = q ? [toX(q.x), toZ(q.y)] : rot(toX(t.x), toZ(t.y), t.r, 0, 2.2); out.push({ id: `tent${i}`, icon: 'trees', th: `เต็นท์${TENT[i] || ` ${i + 1}`}`, en: 'Tent', zone: 'ลานกางเต็นท์', X, Z, inside: true }); });
      if (P.camp.fire) out.push({ id: 'campfire2', icon: 'flame', th: 'กองไฟลานกางเต็นท์', en: 'Camp Fire', zone: 'ลานกางเต็นท์', X: toX(P.camp.fire.x) + 0.2, Z: toZ(P.camp.fire.y) - 2.1 });
    }
    if (P.lodge) (P.lodge.cabins || []).forEach((cb, i) => { const q = seat(`h${i}`); const [X, Z] = q ? [toX(q.x), toZ(q.y)] : rot(toX(cb.x), toZ(cb.y), cb.r, -0.1, 1.2); out.push({ id: `cabin${i}`, icon: 'house', th: `บ้านพักหลังที่ ${i + 1}`, en: 'Log Cabin', zone: 'บ้านพัก', X, Z, inside: true }); });
    if (P.fall && P.fall.pool) out.push({ id: 'fall', icon: 'droplet', th: 'น้ำตกและแอ่งน้ำ', en: 'Waterfall', zone: 'น้ำตก', X: toX(P.fall.pool.x) - 4.9, Z: toZ(P.fall.pool.y) });
    if (w.shop) out.push({ id: 'shop', icon: 'store', th: 'ร้านเบ็ด', en: 'Rod Shop', zone: 'ร้านในแมป', X: toX(w.shop.x), Z: toZ(w.shop.y) + 2.3 });
    if (w.garden && w.garden.seedShop) out.push({ id: 'seed', icon: 'sprout', th: 'ร้านเมล็ดพืชและแปลงผัก', en: 'Seed Shop', zone: 'สวน', X: toX(w.garden.seedShop.x), Z: toZ(w.garden.seedShop.y) + 2.3 });
    if (w.pier) out.push({ id: 'pier', icon: 'sailboat', th: 'ปลายสะพานท่าเรือ', en: 'Pier', zone: 'ทะเลสาบ', X: toX((w.pier.x0 + w.pier.x1) / 2), Z: toZ(w.pier.y0 + 40) });
    { const L = w.lantern; const st = window.EQCalm && EQCalm.lanState && EQCalm.lanState(); if (L && st) out.push({ id: 'lantern', icon: 'sparkles', th: st === 'open' ? 'ร้านโคมลอย (เปิดแล้ว)' : 'ร้านโคมลอย (เปิด 17:00)', en: 'Wish Lanterns', zone: 'ริมทะเลสาบ', X: toX(L.stall.x), Z: toZ(L.stall.y) + 2.3 }); }   // v1.43.0 (รอบ 8)
    if (w.campfire) out.push({ id: 'campfire', icon: 'flame', th: 'กองไฟกลางลาน', en: 'Campfire', zone: 'ลานกลาง', X: toX(w.campfire.x), Z: toZ(w.campfire.y) - 2.2 });
    return out;
  }
  function meXZ() { const S = C(); const m = S && S.players && S.players.get(S.me); return m ? { X: toX(m.x), Z: toZ(m.y), m } : null; }

  /* ---------------- ตารางพื้นที่เดินได้ + A* ---------------- */
  function buildGrid(margin = 0) {
    const S = C(); const b = S.bounds; if (!b) return null;
    const rects = [b, ...(b.extra || [])].map((r) => ({ X0: toX(r.x0), X1: toX(r.x1), Z0: toZ(r.y0), Z1: toZ(r.y1) }));
    const X0 = Math.min(...rects.map((r) => r.X0)); const X1 = Math.max(...rects.map((r) => r.X1));
    const Z0 = Math.min(...rects.map((r) => r.Z0)); const Z1 = Math.max(...rects.map((r) => r.Z1));
    const W = Math.ceil((X1 - X0) / CELL) + 1; const H = Math.ceil((Z1 - Z0) / CELL) + 1;
    const g = new Uint8Array(W * H).fill(1);   // 1 = เดินไม่ได้
    for (const r of rects) {
      const i0 = Math.ceil((r.X0 + 0.05 - X0) / CELL); const i1 = Math.floor((r.X1 - 0.05 - X0) / CELL);
      const j0 = Math.ceil((r.Z0 + 0.05 - Z0) / CELL); const j1 = Math.floor((r.Z1 - 0.05 - Z0) / CELL);
      for (let j = j0; j <= j1; j += 1) for (let i = i0; i <= i1; i += 1) g[j * W + i] = 0;
    }
    for (const s of (S.g3 && S.g3.solids) || []) {
      const rr = s.r + PR + 0.02 + margin;
      const i0 = Math.max(0, Math.floor((s.x - rr - X0) / CELL)); const i1 = Math.min(W - 1, Math.ceil((s.x + rr - X0) / CELL));
      const j0 = Math.max(0, Math.floor((s.z - rr - Z0) / CELL)); const j1 = Math.min(H - 1, Math.ceil((s.z + rr - Z0) / CELL));
      for (let j = j0; j <= j1; j += 1) for (let i = i0; i <= i1; i += 1) { const x = X0 + i * CELL; const z = Z0 + j * CELL; if ((x - s.x) ** 2 + (z - s.z) ** 2 < rr * rr) g[j * W + i] = 1; }
    }
    return { g, W, H, X0, Z0, margin, n: ((S.g3 && S.g3.solids) || []).length };
  }
  const cellOf = (G, X, Z) => [Math.round((X - G.X0) / CELL), Math.round((Z - G.Z0) / CELL)];
  const free = (G, i, j) => i >= 0 && j >= 0 && i < G.W && j < G.H && !G.g[j * G.W + i];
  function nearestFree(G, i, j) {
    if (free(G, i, j)) return [i, j];
    for (let r = 1; r < 25; r += 1) for (let dj = -r; dj <= r; dj += 1) for (let di = -r; di <= r; di += 1) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      if (free(G, i + di, j + dj)) return [i + di, j + dj];
    }
    return null;
  }
  function astar(G, s, t) {
    const W = G.W; const n = G.W * G.H; const gS = new Float32Array(n).fill(Infinity); const from = new Int32Array(n).fill(-1); const closed = new Uint8Array(n);
    const heap = []; const push = (k, f) => { heap.push([f, k]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const top = heap[0]; const last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1; const r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
    const sk = s[1] * W + s[0]; const tk = t[1] * W + t[0];
    const h = (k) => { const i = k % W; const j = (k / W) | 0; const dx = Math.abs(i - t[0]); const dy = Math.abs(j - t[1]); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
    gS[sk] = 0; push(sk, h(sk)); let iter = 0;
    const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    while (heap.length && iter < 400000) {
      iter += 1; const [, k] = pop(); if (closed[k]) continue; closed[k] = 1;
      if (k === tk) break;
      const i = k % W; const j = (k / W) | 0;
      for (const [di, dj, c] of NB) {
        const ni = i + di; const nj = j + dj; if (!free(G, ni, nj)) continue;
        if (di && dj && (!free(G, i + di, j) || !free(G, i, j + dj))) continue;   // ไม่ตัดมุม
        const nk = nj * W + ni; const ng = gS[k] + c;
        if (ng < gS[nk]) { gS[nk] = ng; from[nk] = k; push(nk, ng + h(nk)); }
      }
    }
    if (from[tk] < 0 && tk !== sk) return null;
    const out = []; for (let k = tk; k >= 0; k = from[k]) { out.push([k % W, (k / W) | 0]); if (k === sk) break; }
    return out.reverse();
  }
  function los(G, a, b) {   // มองเห็นกันโดยไม่ผ่านช่องที่เดินไม่ได้ (เส้นตรง)
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2);
    for (let k = 0; k <= n; k += 1) { const u = k / Math.max(1, n); const i = Math.round(a[0] + (b[0] - a[0]) * u); const j = Math.round(a[1] + (b[1] - a[1]) * u); if (!free(G, i, j)) return false; }
    return true;
  }
  function plan(target) {
    const me = meXZ(); if (!me) return null;
    const S = C(); const nSol = ((S.g3 && S.g3.solids) || []).length;
    // เผื่อระยะห่างจากของ 10 ซม. ก่อน (ไม่เฉียดมุมผนัง/เสา) · ไม่มีทาง (ช่องประตูแคบ) = ใช้ระยะพอดีตัว
    let raw = null; let G = null;
    for (const margin of [0.1, 0]) {
      N.grids = N.grids || {};
      if (!N.grids[margin] || N.grids[margin].n !== nSol) N.grids[margin] = buildGrid(margin);
      G = N.grids[margin]; if (!G) return null;
      const s = nearestFree(G, ...cellOf(G, me.X, me.Z)); const t = nearestFree(G, ...cellOf(G, target.X, target.Z));
      if (!s || !t) continue;
      raw = astar(G, s, t); if (raw) break;
    }
    if (!raw) return null;
    const pts = [raw[0]]; let a = 0;   // ตัดจุดที่ไม่จำเป็น (string pulling)
    while (a < raw.length - 1) { let b2 = raw.length - 1; while (b2 > a + 1 && !los(G, raw[a], raw[b2])) b2 -= 1; pts.push(raw[b2]); a = b2; }
    return pts.slice(1).map(([i, j]) => ({ X: G.X0 + i * CELL, Z: G.Z0 + j * CELL }));
  }

  /* ---------------- เดินอัตโนมัติ: ป้อนทิศเหมือนจอย (ระบบชน/ส่งตำแหน่งเดิมทำงานตามปกติ) ---------------- */
  function input(yaw) {
    if (!N.walk || !N.path) return null;
    const me = meXZ(); if (!me) return null;
    const c0 = Math.cos(yaw); const s0 = Math.sin(yaw);
    if (N.back && performance.now() < N.back.until) {   // ติดมุม: ถอยออกมาสั้น ๆ ก่อนวางทางใหม่
      const { wx, wz } = N.back; return { ix: wx * c0 - wz * s0, iy: -wx * s0 - wz * c0, m: 1 };
    }
    let wp = N.path[N.i];
    while (wp && Math.hypot(wp.X - me.X, wp.Z - me.Z) < (N.i === N.path.length - 1 ? 0.3 : 0.5)) { N.i += 1; wp = N.path[N.i]; }
    if (!wp) { arrive(); return null; }
    const dx = wp.X - me.X; const dz = wp.Z - me.Z; const d = Math.hypot(dx, dz); const wx = dx / d; const wz = dz / d;
    const c = Math.cos(yaw); const s = Math.sin(yaw);
    const m = N.i === N.path.length - 1 ? Math.min(1, 0.45 + d) : 1;
    return { ix: (wx * c - wz * s) * m, iy: (-wx * s - wz * c) * m, m };
  }
  function tick(now) {
    if (!N.target) return;
    const S = C(); const me = meXZ(); if (!me || !S) return;
    if (N.walk) {
      S.activeAt = now;   // ไม่ลดเฟรมระหว่างเดินอัตโนมัติ
      if (!N.last || Math.hypot(me.X - N.last.X, me.Z - N.last.Z) > 0.3) { N.last = { X: me.X, Z: me.Z }; N.stuckAt = now; }
      else if (now - N.stuckAt > 2400) {   // ติด → ถอยออก 0.7 วิ (ทิศตรงข้ามจุดถัดไป เฉียงเล็กน้อย) แล้ววางเส้นทางใหม่ · 4 ครั้งแล้วยอมแพ้
        N.stuckAt = now; N.replans += 1;
        if (N.replans > 4) { stopWalk(); App() && App().toast('เดินต่อไม่ได้ — ลองเดินเองตามลูกศรนะ', 'info'); }
        else {
          const wp = (N.path && N.path[N.i]) || N.target; const dx = wp.X - me.X; const dz = wp.Z - me.Z; const d = Math.hypot(dx, dz) || 1;
          const sgn = N.replans % 2 ? 1 : -1; const bx = -dx / d + (-dz / d) * 0.7 * sgn; const bz = -dz / d + (dx / d) * 0.7 * sgn; const bl = Math.hypot(bx, bz) || 1;
          N.back = { wx: bx / bl, wz: bz / bl, until: now + 700 };
          setTimeout(() => { if (!N.walk) return; N.back = null; N.path = plan(N.target); N.i = 0; N.last = null; N.stuckAt = performance.now(); if (!N.path) stopWalk(); }, 720);
        }
      }
    }
    const dist = Math.hypot(N.target.X - me.X, N.target.Z - me.Z);
    if (!N.walk && dist < 0.9) { arrive(); return; }
    hud(dist);
  }
  function arrive() {
    const t = N.target; stopAll();
    if (t) App() && App().toast(`ถึงแล้ว: ${t.th}`, 'success');
  }
  function stopWalk() { N.walk = false; N.path = null; N.back = null; renderHud(); }
  function stopAll() { N.walk = false; N.path = null; N.target = null; renderHud(); }
  function userMoved() { if (N.walk) stopWalk(); }

  /* ---------------- UI: แผงรายการ + แถบลูกศร ---------------- */
  function open() {
    if (!N.root) return;
    const S = C(); let p = N.root.querySelector('#cl-nav');
    if (!p) { p = document.createElement('div'); p.id = 'cl-nav'; p.className = 'cl-board cl-rx cl-nav'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'สถานที่'); N.root.querySelector('#cl-stage').appendChild(p); }
    const me = meXZ(); const L = places().map((q) => ({ ...q, d: me ? Math.hypot(q.X - me.X, q.Z - me.Z) : 0 }));
    p.hidden = false;
    p.innerHTML = `<div class="cl-board-head"><b>${icon('map')} สถานที่ในจุดพักใจ</b><button type="button" class="cl-iconbtn sm" data-nav="close" aria-label="ปิด">${icon('x', 'icon')}</button></div>
      <p class="cl-rx-sub">เลือกที่หมาย แล้วเดินตามลูกศร หรือกด "เดินไปให้" · แตะจอย/กดปุ่มเดินเมื่อไรก็หยุดเดินอัตโนมัติ</p>
      <div class="cl-rx-list">${L.map((q) => `<button type="button" class="cl-rx-item" data-nav-go="${esc(q.id)}">${icon(q.icon)}<span><b>${esc(q.th)}</b><small>${esc(q.zone)}${q.inside ? ' · เข้าไปข้างในได้' : ''}</small></span><em class="cl-nav-d">${Math.round(q.d)} ม.</em></button>`).join('')}</div>`;
    const f = p.querySelector('[data-nav-go]'); if (f) f.focus();
    if (S) S.navOpen = true;
  }
  function close() { const p = N.root && N.root.querySelector('#cl-nav'); if (p) p.hidden = true; const S = C(); if (S) S.navOpen = false; }
  function isOpen() { const p = N.root && N.root.querySelector('#cl-nav'); return Boolean(p && !p.hidden); }
  function choose(id, walk) {
    const q = places().find((x) => x.id === id); if (!q) return;
    N.target = q; N.replans = 0; N.last = null; N.stuckAt = performance.now();
    close();
    if (walk) startWalk(); else renderHud();
  }
  function startWalk() {
    if (!N.target) return;
    const S = C();
    if (!S || !S.g3) { App() && App().toast('เดินอัตโนมัติใช้ได้ในฉาก 3 มิติ — เดินตามลูกศรได้เลย', 'info'); return; }
    if (window.EQCalm.freeToWalk && !window.EQCalm.freeToWalk()) { App() && App().toast('กด "ลุกขึ้น" หรือทำกิจกรรมที่ค้างอยู่ให้เสร็จก่อน แล้วค่อยเดินไปนะ (ลูกศรชี้ทางยังอยู่)', 'info'); renderHud(); return; }
    N.path = plan(N.target); N.i = 0; N.walk = Boolean(N.path); N.last = null; N.stuckAt = performance.now();
    if (!N.path) App() && App().toast('หาทางไปไม่เจอ — ลองเดินเองตามลูกศรนะ', 'info');
    renderHud();
  }
  function renderHud() {
    if (!N.root) return;
    let h = N.root.querySelector('#cl-navhud');
    if (!N.target) { if (h) h.remove(); N.hud = null; return; }
    if (!h) { h = document.createElement('div'); h.id = 'cl-navhud'; h.className = 'cl-navhud'; h.setAttribute('role', 'status'); N.root.querySelector('#cl-stage').appendChild(h); }
    h.innerHTML = `<span class="cl-navhud-ar" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 2 L20 20 L12 15 L4 20 Z" fill="currentColor"/></svg></span>
      <span class="cl-navhud-t"><b>${esc(N.target.th)}</b><small id="cl-navhud-d"></small></span>
      ${N.walk ? `<button type="button" class="cl-navhud-b" data-nav="pause">${icon('pause')} หยุด</button>` : `<button type="button" class="cl-navhud-b" data-nav="walk">${icon('footprints')} เดินไปให้</button>`}
      <button type="button" class="cl-navhud-x" data-nav="end" aria-label="เลิกนำทาง">${icon('x')}</button>`;
    N.hud = h; tick(performance.now());
  }
  function hud(dist) {
    const h = N.hud; if (!h || !N.target) return;
    const me = meXZ(); const S = C(); const yaw = S && S.g3 ? S.g3.cam.yaw : 0;
    const dx = N.target.X - me.X; const dz = N.target.Z - me.Z;
    const fx = -Math.sin(yaw); const fz = -Math.cos(yaw); const rx = Math.cos(yaw); const rz = -Math.sin(yaw);
    const ang = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz);
    const ar = h.querySelector('.cl-navhud-ar'); if (ar) ar.style.transform = `rotate(${ang.toFixed(3)}rad)`;
    const d = h.querySelector('#cl-navhud-d'); const txt = `${dist < 1.5 ? 'ใกล้แล้ว' : `${Math.round(dist)} ม.`}${N.walk ? ' · กำลังเดินไปให้' : ''}`;
    if (d && d.textContent !== txt) d.textContent = txt;
  }

  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-nav], [data-nav-go]'); if (!t || !N.root || !N.root.contains(t)) return;
    if (t.dataset.navGo) { choose(t.dataset.navGo, true); return; }
    const k = t.dataset.nav;
    if (k === 'close') close(); else if (k === 'walk') startWalk(); else if (k === 'pause') stopWalk(); else if (k === 'end') stopAll();
  });
  document.addEventListener('keydown', (e) => { if (e.code === 'Escape' && isOpen()) close(); });

  function init(root) { N.root = root; N.grids = null; }
  function reset() { stopAll(); close(); N.grids = null; }
  window.EQCalmNav = { init, open, close, isOpen, toggle: () => (isOpen() ? close() : open()), input, tick, userMoved, reset, places, plan, choose, _N: N,
    toggleFor: (id) => choose(id, true) };
}());
