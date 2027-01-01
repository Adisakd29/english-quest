/*
  v1.41.0 จุดพักใจ (#/calm) — ล็อบบี้สาธารณะ เดินเล่นด้วยตัวละคร 3D ของตัวเอง · คุยกันได้ · EXP ใจสงบขึ้นตลอดเวลา (เลเวลแยก)
  ข้อมูลจากเซิร์ฟเวอร์ทาง WebSocket (calm:*) เท่านั้น · ทุกข้อความ/ชื่อผ่าน esc() ก่อนแสดง
  สไปรต์ตัวละคร: วาดจากโมเดล 3D ของแต่ละคนด้วย viewer ตัวเดียวที่ซ่อนไว้ (ท่ายืน · ก้าวเดิน 4 เฟรม · นั่ง · โบกมือ) → แคชตามชุด
    · ชุด = ชุดที่ผู้เล่นแต่งไว้จริงนอกโหมด (GET /api/calm/looks — ตาม Privacy ช่อง Avatar · ตัวเองเห็นชุดตัวเองเสมอ) · ไม่มีชุด/ไม่อนุญาต = ชุดเริ่มต้น
    · เครื่องไม่รองรับ 3D = ตัวละครวาดแบบเรียบ
  ควบคุมแบบเกม 3 มิติ (คล้าย Roblox): จอยสติ๊กมุมซ้ายล่าง (จอสัมผัส) / WASD · ↑↓ เดินหน้า-ถอยหลัง · ←→ หรือ , . หมุนกล้อง · ลากจอหมุนกล้อง
    · ล้อเมาส์/สองนิ้ว ซูม · Space/ปุ่มกระโดด · E/ปุ่มกิจกรรม = นั่งม้านั่ง/ขอนไม้ · ตกปลาที่ท่าเรือ · ดึงเบ็ด
    · เดินแบบมีแรงเฉื่อย (เร่ง/ผ่อน) · หันตัวนุ่ม ๆ · ผู้เล่นอื่นไล่ตามตำแหน่งล่าสุดอย่างนุ่มนวล (ไม่วาร์ป/ไม่กระตุก)
*/
(function () {
  const App = () => window.EQApp;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ICON = (n, c = 'icon') => `<svg class="${c}" aria-hidden="true"><use href="/assets/icons/icons.svg#${n}"></use></svg>`;
  const W = 1600; const H = 900;
  const EMOTE = { wave: ['hand', 'โบกมือ'], heart: ['heart', 'ส่งใจ'], laugh: ['smile', 'หัวเราะ'], sit: ['coffee', 'นั่งพัก'], dance: ['music', 'เต้น'], sparkle: ['sparkles', 'ประกาย'] };
  const DEFAULT_LOOK = { body: 'body_warm', face: 'face_smile', hair: 'hair_crop', top: 'top_tee_blue', bottom: 'bottom_jeans', shoes: 'shoes_sneaker_white' };
  /* สไปรต์หลายทิศ (สมจริง: หันตามทางเดิน · เห็นหลังเมื่อเดินออกจากกล้อง): 5 มุม (0°/45°/90°/135°/180° · อีกด้านใช้กลับภาพ = 8 ทิศ)
     แต่ละมุม = ยืน + ก้าวเดิน 8 เฟรม (ครบรอบก้าว) → ดัชนี d*9+k · ต่อท้าย นั่ง · โบกมือ 2 เฟรม จากด้านหน้า
     เฟรมเดินเลือกจาก "ระยะที่เดินได้จริง" (ไม่ใช่เวลา) → เท้าก้าวตรงกับพื้น ไม่ไถล/ไม่กระตุก */
  const DIRS = 5; const WSTEPS = 8; const PER = WSTEPS + 1;
  const WALK = [[null, 0], ...Array.from({ length: WSTEPS }, (_, i) => ['walk', i / WSTEPS])];
  const EXTRA = [['wave', 0.35], ['wave', 0.6]];
  // ความละเอียดภาพตัวละคร: จอคมชัด (iPad/iPhone · dpr ≥ 2) 224 px · จอทั่วไป 168 px (เดิม 150 → แตกบนจอใหญ่)
  const SPX = (window.devicePixelRatio || 1) >= 2 ? 224 : 168;
  // เฟรมเอฟเฟกต์ต่อรอบ 3 วิ: 48 = 16 เฟรม/วิ (เดิม 24 = 8 เฟรม/วิ ดูกระตุก) · เครื่องสเปกต่ำ 36 (12 เฟรม/วิ) · ภาพเอฟเฟกต์ใช้ความละเอียด 3/4 ของตัวละคร (ประหยัดหน่วยความจำ)
  const FX_LOW = (navigator.hardwareConcurrency || 4) <= 4 && Math.min(window.innerWidth, window.innerHeight) < 500;
  const FX_N = FX_LOW ? 36 : 48;
  /* v1.41.5 (แพตช์เดิม) ตั้งค่ากราฟิกแบบ Roblox — โหมดอัตโนมัติ/ด้วยตัวเอง + คุณภาพ 1–10 (จำไว้ในเครื่อง)
     คุณภาพต่ำ = เฟรมเรตต่ำลง ความละเอียดต่ำลง เงา/หญ้า/แสงโคมน้อยลง เอฟเฟกต์หยุดนิ่ง → เครื่องเย็นลง แบตอยู่นานขึ้น */
  const GFX_KEY = 'eq_calm_gfx';
  const MOBILE = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || Math.min(window.innerWidth, window.innerHeight) < 600;
  const QCAP = [20, 24, 30, 30, 30, 40, 45, 60, 60, 0];   // เฟรม/วิสูงสุดตามระดับ (0 = ไม่จำกัด)
  const AUTO_START = MOBILE ? (FX_LOW ? 3 : 4) : 7; const AUTO_MAX = MOBILE ? 6 : 9;
  function gfxLoad() {
    try { const g = JSON.parse(localStorage.getItem(GFX_KEY) || '{}'); const qa = Math.round(Number(g.qa)); return { mode: g.mode === 'manual' ? 'manual' : 'auto', q: Math.max(1, Math.min(10, Math.round(Number(g.q) || AUTO_START))), stats: g.stats === true, fps: [30, 60, 120].includes(g.fps) ? g.fps : 'auto', qa: qa >= 1 && qa <= AUTO_MAX ? qa : null }; } catch (_) { return { mode: 'auto', q: AUTO_START, stats: false, fps: 'auto' }; }
  }
  function gfxSave() { try { localStorage.setItem(GFX_KEY, JSON.stringify(S.gfx)); } catch (_) { /* - */ } }
  const SIT_DIRS = 9;   // v1.41.5 (แพตช์เดิม) ท่านั่ง 9 มุม (0–180° ทีละ 22.5° + กลับด้าน = 16 ทิศ) — หมุนกล้องแล้วเปลี่ยนมุมนุ่มขึ้น
  const F_SIT = DIRS * PER; const F_WAVE = F_SIT + SIT_DIRS;   // โบกมือ 2 เฟรม
  const STRIDE = 1.25;   // ระยะ (หน่วยฉาก 3 มิติ) ต่อหนึ่งรอบก้าว (ซ้าย+ขวา)
  /** เลือกเฟรมตามทิศที่ตัวละครหันเทียบกับกล้อง → { i, flip } */
  function pickFrame(p, now, moving, camYaw) {
    let a = (p.heading || 0) - (camYaw || 0);
    a = Math.atan2(Math.sin(a), Math.cos(a));
    const d = Math.min(DIRS - 1, Math.round(Math.abs(a) / (Math.PI / 4)));
    const flip = a < -0.01 && d > 0 && d < DIRS - 1;
    if (!moving && ((p.pose && p.pose.kind === 'sit') || p.emote === 'sit')) {
      const ds = Math.min(SIT_DIRS - 1, Math.round(Math.abs(a) / (Math.PI / 8)));
      return { i: F_SIT + ds, flip: a < -0.01 && ds > 0 && ds < SIT_DIRS - 1 };
    }
    if (!moving && p.emote === 'wave' && now - p.emoteAt < 2400) return { i: F_WAVE + (Math.floor(now / 300) % 2), flip: false };
    let k = 0;
    if (moving && !reduce()) k = 1 + (Math.floor(((p.dist || 0) / STRIDE) * WSTEPS) % WSTEPS);
    else if (!moving && p.emote === 'dance') k = 1 + (Math.floor(now / 110) % WSTEPS);
    return { i: d * PER + k, flip };
  }
  const reduce = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const S = { open: false, root: null, me: null, room: null, bounds: null, speed: 170, players: new Map(), chat: [], calm: null, canChat: { ok: true },
    raf: 0, cam: 0, scale: 1, keys: new Set(), ping: 0, logOpen: false, emoOpen: false, joined: false,
    joy: null, auto: null, sentAt: 0, rest: true, world: null, taken: new Map(), near: null, bite: false, boardOpen: false };

  /* ------------------------------------------------------------------ สไปรต์ ------------------------------------------------------------------ */
  const SP = { cache: new Map(), queue: [], busy: false, viewer: null, host: null, byId: null, failed: false, looks: new Map() };
  const keyOf = (look) => JSON.stringify([look.outfit, look.colors || {}]);
  async function ensureViewer() {
    if (SP.viewer || SP.failed) return SP.viewer;
    if (!window.EQAvatar3D || !hasWebGL()) { SP.failed = true; refreshFlat(); return null; }
    if (!SP.byId) { const r = await App().api('/avatar/catalog'); SP.byId = Object.fromEntries((r.items || []).map((x) => [x.id, x])); }
    SP.host = document.createElement('div');
    SP.host.setAttribute('aria-hidden', 'true');
    SP.host.style.cssText = 'position:fixed;left:-4000px;top:0;width:220px;height:220px;pointer-events:none;';
    document.body.appendChild(SP.host);
    SP.viewer = window.EQAvatar3D.mount(SP.host, { api: App().api, byId: SP.byId, outfit: DEFAULT_LOOK, controls: false, lite: true });   // v1.43.0 รุ่นปกติ (ไม่โหลด HD)
    const t0 = Date.now();
    while (!SP.viewer.isReady() && Date.now() - t0 < 25000) {
      if (SP.viewer.tier === 'none') break;
      await new Promise((r) => setTimeout(r, 80));
    }
    if (!SP.viewer.isReady()) { SP.failed = true; try { SP.viewer.dispose(); } catch (_) { /* - */ } SP.viewer = null; refreshFlat(); }
    return SP.viewer;
  }
  function hasWebGL() {
    if (SP.gl !== undefined) return SP.gl;
    try { const c = document.createElement('canvas'); SP.gl = Boolean(c.getContext('webgl2') || c.getContext('webgl')); } catch (_) { SP.gl = false; }
    return SP.gl;
  }
  function refreshFlat() { for (const p of S.players.values()) applySprite(p); }
  function want(look) {
    const k = keyOf(look);
    if (SP.cache.has(k)) return SP.cache.get(k);
    if (!SP.queue.some((q) => q.k === k)) SP.queue.push({ k, look });
    pump();
    return null;
  }
  async function pump() {
    if (SP.busy || !SP.queue.length) return;
    SP.busy = true;
    try {
      while (SP.queue.length && S.open) {
        const { k, look } = SP.queue.shift();
        if (SP.cache.has(k)) continue;
        const v = await ensureViewer();
        if (!v) { SP.cache.set(k, null); continue; }
        try {
          // ตัวละครไม่รวมเอฟเฟกต์ (เอฟเฟกต์ทำเป็นชั้นแยกที่เคลื่อนไหวได้ ด้านล่าง)
          const fxId = look.outfit && look.outfit.effect;
          const base = fxId ? { ...look.outfit, effect: null } : look.outfit;
          await v.setOutfit(base, look.colors || {});
          await new Promise((r) => setTimeout(r, 60));
          const frames = [];
          for (let d = 0; d < DIRS; d += 1) frames.push(...v.snapshotPoses(SPX, d * (Math.PI / 4), WALK));
          for (let d = 0; d < SIT_DIRS; d += 1) frames.push(...v.snapshotPoses(SPX, d * (Math.PI / 8), [['sit', 0.6]]));
          frames.push(...v.snapshotPoses(SPX, 0.3, EXTRA));
          if (fxId && S.open) {
            try {
              await v.setOutfit(look.outfit, look.colors || {});
              await new Promise((r) => setTimeout(r, 60));
              if (v.hasFx && v.hasFx()) {
                // v1.42.0 (แพตช์เดิม) อนุภาคเล่นสดในฉาก 3D (ลื่นตามจอ) → อบเฉพาะโมเดลเอฟเฟกต์ · ฉาก 2 มิติ/ไม่มีชุดอนุภาค = อบรวมแบบเดิม
                const live = Boolean(window.EQCalm3D && window.EQAvatar3D && window.EQAvatar3D.fxLive && window.EQAvatar3D.fxLive.spec(fxId));
                frames.fx = v.snapshotFx(Math.round(SPX * 0.75), 0.3, reduce() ? 1 : FX_N, 3, { aura: false, particles: !live });
                frames.fxId = live ? fxId : null;
                frames.aura = (v.snapshotFx(SPX, 0.3, 1, 0, { aura: 'only' }) || [])[0] || null;
              }
            } catch (_) { /* เอฟเฟกต์ทำไม่ได้ = แสดงตัวละครอย่างเดียว */ }
          }
          SP.cache.set(k, frames);
        } catch (_) { SP.cache.set(k, null); }
        if (SP.cache.size > 60) SP.cache.delete(SP.cache.keys().next().value);
        for (const p of S.players.values()) if (p.key === k) applySprite(p);
        await new Promise((r) => setTimeout(r, 30));
      }
    } finally { SP.busy = false; }
  }
  async function loadLooks(ids) {
    const need = ids.filter((id) => !SP.looks.has(id));
    if (need.length) {
      try {
        // ชุดที่แต่งไว้จริง (เซิร์ฟเวอร์ตรวจ Privacy + ต้องอยู่ห้องเดียวกัน) · null = ชุดเริ่มต้น
        const r = await App().api(`/calm/looks?ids=${need.join(',')}`);
        for (const id of need) {
          const l = (r.looks || {})[id];
          SP.looks.set(id, l && l.outfit ? { outfit: { body: DEFAULT_LOOK.body, face: DEFAULT_LOOK.face, ...l.outfit }, colors: l.colors || {} } : { outfit: DEFAULT_LOOK, colors: {} });
        }
      } catch (_) { need.forEach((id) => SP.looks.set(id, { outfit: DEFAULT_LOOK, colors: {} })); }
    }
    for (const id of ids) { const p = S.players.get(id); if (p) { p.key = keyOf(SP.looks.get(id)); applySprite(p); } }
    // คิว: ตัวเองก่อน แล้วคนที่อยู่ใกล้
    const me = S.players.get(S.me);
    const order = [...ids].sort((a, b) => (a === S.me ? -1 : b === S.me ? 1 : dist(S.players.get(a), me) - dist(S.players.get(b), me)));
    for (const id of order) { const l = SP.looks.get(id); if (l) want(l); }
  }
  const dist = (a, b) => (a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0);
  /** ตัวละครวาดแบบเรียบ (เครื่องไม่รองรับ 3D) — สีเสื้อตาม id (ไม่มีข้อมูลส่วนตัว) */
  function flatSprite(id) {
    const hue = (Number(id) * 47) % 360;
    return `<svg class="cl-flat" viewBox="0 0 60 100" aria-hidden="true"><ellipse cx="30" cy="22" rx="17" ry="17" fill="#F3C9A4"/><path d="M14 18q16-18 32 0q-6-8-16-8t-16 8z" fill="#4A3426"/>`
      + `<circle cx="24" cy="23" r="2" fill="#2B2B3A"/><circle cx="36" cy="23" r="2" fill="#2B2B3A"/><path d="M25 30q5 4 10 0" stroke="#B4574A" stroke-width="1.6" fill="none" stroke-linecap="round"/>`
      + `<rect x="15" y="40" width="30" height="30" rx="10" fill="hsl(${hue} 60% 58%)"/><rect x="18" y="68" width="10" height="22" rx="4" fill="#3E5C8A"/><rect x="32" y="68" width="10" height="22" rx="4" fill="#3E5C8A"/>`
      + '<ellipse cx="23" cy="92" rx="7" ry="3.4" fill="#fff"/><ellipse cx="37" cy="92" rx="7" ry="3.4" fill="#fff"/></svg>';
  }
  function flatUrl(id) { return `data:image/svg+xml,${encodeURIComponent(flatSprite(id).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="150" '))}`; }
  function applySprite(p) {
    if (!p.el) return;
    const frames = p.key ? SP.cache.get(p.key) : undefined;
    const box = p.el.querySelector('.cl-sprite');
    if (frames && frames.length) {
      p.frames = frames;
      if (S.g3 && (frames.fx || frames.aura)) S.g3.preload([...(frames.fx || []), frames.aura]);   // เอฟเฟกต์วนลื่นตั้งแต่รอบแรก
      if (!box.querySelector('img')) box.innerHTML = '<img alt="" draggable="false" decoding="async">';
      p.img = box.querySelector('img'); p.frameShown = -1;
    } else if (frames === null || SP.failed) {
      p.frames = null; p.img = null; box.innerHTML = flatSprite(p.id);
      if (S.g3) p.frames = [flatUrl(p.id)];
    } else if (!box.children.length) box.innerHTML = '<span class="cl-loading" aria-hidden="true"></span>';
  }

  /* ------------------------------------------------------------------ ฉาก ------------------------------------------------------------------ */
  function sceneSvg() {
    const rnd = (k) => { const v = Math.sin(k * 91.7 + 13.1) * 43758.5453; return v - Math.floor(v); };
    let stars = ''; for (let i = 0; i < 46; i += 1) stars += `<circle class="cl-star" style="animation-delay:${(rnd(i) * 4).toFixed(2)}s" cx="${(rnd(i + 3) * W).toFixed(0)}" cy="${(rnd(i + 7) * 250).toFixed(0)}" r="${(1 + rnd(i + 11) * 1.8).toFixed(1)}" fill="#FFF8E0"/>`;
    let trees = '';
    const tree = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-6" y="-10" width="12" height="40" rx="4" fill="#5B3E2B"/><ellipse cx="0" cy="-48" rx="46" ry="52" fill="${c}"/><ellipse cx="-14" cy="-62" rx="22" ry="20" fill="#FFFFFF" opacity=".08"/></g>`;
    const pine = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-5" y="-6" width="10" height="26" fill="#4A3324"/><path d="M0-110L42-30H-42Z" fill="#2E6B4F"/><path d="M0-80L36-10H-36Z" fill="#357A59"/><path d="M0-130L28-70H-28Z" fill="#3E8A64"/></g>`;
    [[70, 440, 1.1, '#4F8F5E'], [210, 425, 0.8, '#5A9C67'], [380, 432, 0.9, '#4A875A'], [1480, 438, 1.15, '#4F8F5E'], [1330, 424, 0.85, '#5A9C67'], [620, 420, 0.7, '#5A9C67']].forEach(([x, y, s, c]) => { trees += tree(x, y, s, c); });
    [[300, 430, 0.8], [520, 418, 0.65], [1150, 420, 0.7], [1560, 430, 0.9], [20, 436, 0.75], [1240, 428, 0.6]].forEach(([x, y, s]) => { trees += pine(x, y, s); });
    let flowers = '';
    for (let i = 0; i < 60; i += 1) { const x = (rnd(i + 21) * W).toFixed(0); const y = (470 + rnd(i + 29) * 420).toFixed(0); const c = ['#FFD6E8', '#FFF2A8', '#CDE8FF', '#FFC1A1'][i % 4]; flowers += `<g transform="translate(${x} ${y})"><circle r="3.2" fill="${c}"/><circle r="1.3" fill="#F2A93B"/></g>`; }
    let grass = '';
    for (let i = 0; i < 70; i += 1) { const x = (rnd(i + 51) * W).toFixed(0); const y = (460 + rnd(i + 57) * 430).toFixed(0); grass += `<path class="cl-grass" style="animation-delay:${(rnd(i) * 3).toFixed(2)}s;transform-origin:${x}px ${y}px" d="M${x} ${y}q-3-12-1-18M${x} ${y}q2-10 6-14M${x} ${y}q-6-6-9-9" stroke="#3F7F4E" stroke-width="2" fill="none" stroke-linecap="round"/>`; }
    let flies = '';
    for (let i = 0; i < 18; i += 1) flies += `<circle class="cl-fly" style="animation-delay:${(rnd(i + 71) * 6).toFixed(2)}s;--dx:${((rnd(i + 3) - 0.5) * 80).toFixed(0)}px;--dy:${(-20 - rnd(i + 5) * 60).toFixed(0)}px" cx="${(rnd(i + 81) * W).toFixed(0)}" cy="${(450 + rnd(i + 91) * 380).toFixed(0)}" r="3" fill="#FFF3A6"/>`;
    const lantern = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-3" y="-70" width="6" height="74" rx="2" fill="#4A3A2C"/><circle class="cl-glow" cy="-78" r="22" fill="#FFD27A" opacity=".35"/><rect x="-10" y="-92" width="20" height="24" rx="5" fill="#FFE6A8" stroke="#8A6A3A" stroke-width="2"/></g>`;
    const bench = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-58" y="-28" width="116" height="10" rx="4" fill="#9A6B45"/><rect x="-58" y="-44" width="116" height="9" rx="4" fill="#A97A52"/><rect x="-50" y="-18" width="8" height="22" fill="#6B4A31"/><rect x="42" y="-18" width="8" height="22" fill="#6B4A31"/></g>`;
    return `<svg class="cl-scene" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="cl-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#26335E"/><stop offset=".55" stop-color="#6B5D95"/><stop offset="1" stop-color="#F3A889"/></linearGradient>
        <linearGradient id="cl-lake" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7C8FC2"/><stop offset="1" stop-color="#4E6DA3"/></linearGradient>
        <linearGradient id="cl-grassg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8CC48A"/><stop offset="1" stop-color="#5E9A63"/></linearGradient>
        <radialGradient id="cl-moon" cx=".5" cy=".5" r=".5"><stop offset=".55" stop-color="#FFF6D6"/><stop offset="1" stop-color="#FFF6D6" stop-opacity="0"/></radialGradient></defs>
      <rect width="${W}" height="380" fill="url(#cl-sky)"/>${stars}
      <circle cx="1250" cy="140" r="110" fill="url(#cl-moon)" opacity=".5"/><circle cx="1250" cy="140" r="46" fill="#FFF4CF"/>
      <path d="M0 300L120 230L240 290L380 210L520 285L660 225L820 292L980 215L1140 290L1300 230L1460 288L1600 240V380H0Z" fill="#4C4A7E" opacity=".75"/>
      <path d="M0 340L160 290L300 335L460 280L640 338L820 290L1000 336L1180 288L1360 335L1600 295V380H0Z" fill="#3D5B73" opacity=".85"/>
      <rect y="330" width="${W}" height="110" fill="url(#cl-lake)"/>
      <g class="cl-shine" opacity=".55"><path d="M180 360h120M420 378h90M760 362h140M1180 372h110M1380 392h80M560 405h110M980 400h100" stroke="#DDE8FF" stroke-width="3" stroke-linecap="round"/></g>
      <path d="M1250 345v80" stroke="#FFF4CF" stroke-width="16" opacity=".22" stroke-linecap="round"/>
      <path d="M0 420Q400 395 800 418T1600 412V900H0Z" fill="url(#cl-grassg)"/>
      <path d="M-20 880C300 760 360 640 700 610S1180 560 1640 520" stroke="#E9D9A6" stroke-width="70" fill="none" stroke-linecap="round" opacity=".75"/>
      <path d="M-20 880C300 760 360 640 700 610S1180 560 1640 520" stroke="#F3E6BC" stroke-width="46" fill="none" stroke-linecap="round" opacity=".7"/>
      ${trees}${grass}${flowers}${lantern(470, 560)}${lantern(1110, 600)}${lantern(820, 820)}${bench(280, 560)}${bench(1300, 700)}${flies}
    </svg>`;
  }

  /* ------------------------------------------------------------------ หน้าจอ ------------------------------------------------------------------ */
  function shell() {
    S.root.innerHTML = `
      <div class="cl-top">
        <button type="button" class="cl-iconbtn" data-cl="back" aria-label="กลับ">${ICON('arrow-left')}</button>
        <div class="cl-title"><b>จุดพักใจ</b><span id="cl-sub">กำลังเชื่อมต่อ…</span></div>
        <div class="cl-lvl" id="cl-lvl" title="ฉายาและเลเวลจุดพักใจ (แยกจากเลเวลหลัก) — ได้ 1 EXP ต่อวินาทีตลอดเวลาที่อยู่ในจุดพักใจขณะเปิดหน้าจอ (วางทิ้งไว้ก็นับ · ไม่มีเพดาน) · ไม่ต้องแชทก็ได้ EXP · ฉายา Lv5/15/30 ใส่แสดงที่อื่นได้">
          <span class="cl-lvl-badge">${ICON('leaf', 'icon icon-sm')} <span id="cl-ct">–</span> <b id="cl-lv">–</b></span>
          <span class="cl-lvl-bar"><i id="cl-lvbar"></i></span><small id="cl-lvtxt">+1 EXP/วินาที</small>
        </div>
        <button type="button" class="cl-iconbtn" data-cl="invite" aria-label="ชวนเพื่อนในแชทโลกมาห้องนี้" title="ชวนเพื่อนในแชทโลกมาห้องนี้">${ICON('user-plus')}</button>
        <button type="button" class="cl-iconbtn" data-cl="book" aria-label="สมุดสะสมปลา" title="สมุดสะสมปลา">${ICON('book-open')}</button>
        <button type="button" class="cl-iconbtn" data-cl="gfx" aria-label="เมนู · ผู้ใช้ · ตั้งค่า" title="เมนู · ผู้ใช้ · ตั้งค่า">${ICON('settings')}</button>
        <button type="button" class="cl-iconbtn" data-cl="board" aria-label="กระดานอันดับและสมุดปลา" title="กระดานอันดับจุดพักใจ">${ICON('trophy')}</button>
      </div>
      <div class="cl-stage" id="cl-stage" tabindex="0" aria-label="ฉากจุดพักใจ — เดินด้วยจอยสติ๊กหรือ W A S D · ลากจอหรือ ← → เพื่อหมุนกล้อง · Space กระโดด · E นั่ง/ตกปลา">
        <div class="cl-world" id="cl-world">${sceneSvg()}<div class="cl-players" id="cl-players"></div><div class="cl-tap" id="cl-tap" hidden></div></div>
        <div class="cl-ov" id="cl-ov" hidden></div>
        <div class="cl-rot" id="cl-rot" hidden><button type="button" class="cl-iconbtn sm cl-relax-btn" data-cl="relax" aria-label="พักผ่อน: หายใจ ชมดาว เสียงธรรมชาติ" title="พักผ่อน">${ICON('wind')}</button><button type="button" class="cl-iconbtn sm" data-cl="rotl" aria-label="หมุนกล้องไปทางซ้าย">${ICON('rotate-ccw')}</button><button type="button" class="cl-iconbtn sm" data-cl="rotr" aria-label="หมุนกล้องไปทางขวา">${ICON('rotate-cw')}</button><button type="button" class="cl-iconbtn sm" data-cl="tiltu" aria-label="มุมกล้องสูงขึ้น (มองลงมากขึ้น)" title="มุมกล้องสูงขึ้น">${ICON('chevron-up')}</button><button type="button" class="cl-iconbtn sm" data-cl="tiltd" aria-label="มุมกล้องต่ำลง (มองไปข้างหน้ามากขึ้น)" title="มุมกล้องต่ำลง">${ICON('chevron-down')}</button>
          <button type="button" class="cl-iconbtn sm" data-cl="zin" aria-label="ซูมเข้า">${ICON('zoom-in')}</button><button type="button" class="cl-iconbtn sm" data-cl="zout" aria-label="ซูมออก">${ICON('zoom-out')}</button></div>
        <div class="cl-joy" id="cl-joy" role="application" aria-label="จอยสติ๊กเดิน — ลากไปทิศที่ต้องการ"><i></i></div>
        <div class="cl-ctl"><button type="button" class="cl-stop" id="cl-stop" data-cl="stopfish" hidden>${ICON('x', 'icon icon-sm')}<span>เลิกตกปลา</span></button>
          <button type="button" class="cl-act" id="cl-act" data-cl="act" hidden></button>
          <button type="button" class="cl-jump" data-cl="jump" aria-label="กระโดด">${ICON('chevron-up')}<span>กระโดด</span></button></div>
        <div class="cl-hint" id="cl-hint" hidden>${ICON('gamepad-2', 'icon icon-sm')}<span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> เดิน · <kbd>←</kbd><kbd>→</kbd> หรือลากเมาส์ หมุนกล้อง · ล้อเมาส์ ซูม · <kbd>Space</kbd> กระโดด · <kbd>E</kbd> นั่ง/ตกปลา · <kbd>Enter</kbd> แชท</span>
          <button type="button" class="cl-iconbtn sm" data-cl="hint-x" aria-label="ปิดคำแนะนำ">${ICON('x')}</button></div>
        <div class="cl-ny" id="cl-ny" hidden role="status" aria-live="off"></div>
        <div class="cl-lanhint" id="cl-lanhint" hidden role="status"></div>
        <div class="cl-quiz cl-lan" id="cl-lan" hidden role="dialog" aria-label="ลอยโคม"></div>
        <div class="cl-nyhi" id="cl-nyhi" hidden role="status"><b>สวัสดีปีใหม่ 2570</b><span lang="en">Happy New Year 2027</span></div>
        <div class="cl-catch" id="cl-catch" hidden role="status"></div>
        <div class="cl-quiz" id="cl-quiz" hidden role="dialog" aria-label="ทายคำศัพท์เพื่อดึงปลาขึ้นมา"></div>
        <div class="cl-board cl-gfx" id="cl-gfx" hidden role="dialog" aria-label="เมนู"><div class="cl-board-head"><b>${ICON('settings', 'icon icon-sm')} เมนู</b><button type="button" class="cl-iconbtn sm" data-cl="gfx" aria-label="ปิด">${ICON('x')}</button></div>
          <div class="cl-tabs" role="tablist"><button type="button" role="tab" data-cl-mtab="users">${ICON('users', 'icon icon-sm')} ผู้ใช้</button><button type="button" role="tab" data-cl-mtab="settings">${ICON('settings', 'icon icon-sm')} การตั้งค่า</button></div><div class="cl-gfx-body"></div></div>
        <div class="cl-stats" id="cl-stats" hidden aria-hidden="true"></div>
        <div class="cl-board" id="cl-board" hidden role="dialog" aria-label="กระดานอันดับจุดพักใจ"><div class="cl-board-head"><b>${ICON('trophy', 'icon icon-sm')} กระดานอันดับจุดพักใจ</b><button type="button" class="cl-iconbtn sm" data-cl="board-x" aria-label="ปิด">${ICON('x')}</button></div>
          <div class="cl-tabs six" role="tablist"><button type="button" role="tab" data-cl-tab="level">เลเวลใจสงบ</button><button type="button" role="tab" data-cl-tab="fish">นักตกปลา</button><button type="button" role="tab" data-cl-tab="dex">สมุดสะสมปลา</button><button type="button" role="tab" data-cl-tab="rods">ร้านเบ็ด</button><button type="button" role="tab" data-cl-tab="garden">แปลงผัก</button><button type="button" role="tab" data-cl-tab="seeds">ร้านเมล็ดพืช</button></div>
          <div class="cl-board-body"></div></div>
        <div class="cl-safety" id="cl-safety"><span>${ICON('shield', 'icon icon-sm')} แชทนี้ทุกคนเห็น — อย่าบอกชื่อจริง ที่อยู่ โรงเรียน เบอร์โทร หรือนัดเจอคนที่ไม่รู้จัก · เจอข้อความไม่ดี กดรายงานได้</span>
          <button type="button" class="cl-iconbtn sm" data-cl="safety-ok" aria-label="รับทราบ">${ICON('x')}</button></div>
        <div class="cl-up" id="cl-up" hidden></div>
      </div>
      <div class="cl-bar">
        <button type="button" class="cl-iconbtn" data-cl="emotes" aria-expanded="false" aria-label="ท่าทาง">${ICON('smile')}</button>
        <button type="button" class="cl-iconbtn cl-vbtn" data-cl="voice" aria-pressed="false" aria-label="เปิดคุยเสียง — ได้ยินคนที่อยู่ใกล้" title="เปิดคุยเสียง — ได้ยินคนที่อยู่ใกล้">${ICON('volume-x')}</button>
        <button type="button" class="cl-iconbtn cl-vbtn cl-mic" data-cl="mic" aria-pressed="false" aria-label="เปิดไมค์" hidden>${ICON('mic-off')}</button>
        <button type="button" class="cl-iconbtn" data-cl="nav" aria-label="สถานที่ · นำทางไปเต็นท์ บ้านพัก น้ำตก ร้าน" title="สถานที่ · นำทาง">${ICON('map')}</button>
        <div class="cl-emotes" id="cl-emotes" hidden role="group" aria-label="ท่าทาง">${Object.entries(EMOTE).map(([k, [ic, th]]) => `<button type="button" class="cl-emo" data-cl-emote="${k}" title="${th}" aria-label="${th}">${ICON(ic)}</button>`).join('')}</div>
        <form class="cl-chat" id="cl-chat" autocomplete="off"><input id="cl-input" type="text" maxlength="160" placeholder="พิมพ์คุยกับทุกคน…" aria-label="ข้อความแชท" enterkeyhint="send">
          <button type="submit" class="cl-iconbtn primary" aria-label="ส่ง">${ICON('send')}</button></form>
        <button type="button" class="cl-iconbtn" data-cl="log" aria-expanded="false" aria-label="ประวัติแชท">${ICON('message-circle')}<span class="cl-dot" id="cl-dot" hidden></span></button>
      </div>
      <div class="cl-log" id="cl-log" hidden role="log" aria-live="polite"><div class="cl-log-head"><b>แชทในห้อง</b><button type="button" class="cl-iconbtn sm" data-cl="log" aria-label="ปิด">${ICON('x')}</button></div><ol id="cl-log-list"></ol></div>
      <div class="cl-card" id="cl-card" hidden role="dialog" aria-label="ผู้เล่น"></div>`;
    try { if (localStorage.getItem('eq_calm_safety') === '1') S.root.querySelector('#cl-safety').hidden = true; } catch (_) { /* - */ }
    try { if (!coarse() && localStorage.getItem('eq_calm_hint') !== '1') S.root.querySelector('#cl-hint').hidden = false; } catch (_) { /* - */ }
  }

  function setSub() {
    const n = S.players.size;
    const sub = S.root && S.root.querySelector('#cl-sub');
    if (sub) sub.textContent = S.room ? `ห้อง ${S.room} · อยู่ด้วยกัน ${n} คน` : 'กำลังเชื่อมต่อ…';
  }
  /* EXP ขึ้นทุกวินาที: ค่าจริงจากเซิร์ฟเวอร์ (บันทึกทุก 15 วิ) + วินาทีที่เปิดหน้าจออยู่นับจากค่าล่าสุด → ไม่ถอยหลังเมื่อค่าจริงมาถึง */
  const needFor = (lv) => (40 + 20 * lv) * 6;
  const LADDER = [[1, 'Quiet Visitor'], [3, 'Garden Stroller'], [5, 'Peaceful Soul'], [15, 'Serene Spirit'], [30, 'Zen Master']];
  const MAX_LEVEL = 1000;   // ตรงกับ utils/calmLevel.js
  function levelOf(exp) {
    let level = 1; let rest = Math.max(0, Math.floor(exp));
    while (level < MAX_LEVEL && rest >= needFor(level)) { rest -= needFor(level); level += 1; }
    let title = LADDER[0][1]; for (const [lv, n] of LADDER) if (level >= lv) title = n;
    if (level >= MAX_LEVEL) return { level: MAX_LEVEL, into: needFor(MAX_LEVEL), need: needFor(MAX_LEVEL), exp: Math.floor(exp), title, max: true };
    return { level, into: rest, need: needFor(level), exp: Math.floor(exp), title };
  }
  // นับจากเวลาจริงที่ผ่านไป (ไม่ใช่จำนวนครั้งของตัวจับเวลา — เครื่องช้า/แท็บหน่วงก็ไม่ตกหล่น) · หยุดนับตอนซ่อนหน้าจอ
  function expBase(c) { S.expBase = c.exp; S.expMs = 0; S.expAt = performance.now(); S.expShown = c.exp; }
  function expTick() {
    const now = performance.now(); const dt = now - (S.expAt || now); S.expAt = now;
    if (!S.open || !S.joined || document.hidden || !App().rtConnected || S.expBase === undefined) return;
    if (S.rate && (S.rate.idle || S.rate.capped)) return;   // v1.43.0 เซิร์ฟเวอร์หยุดนับ (ไม่ได้ขยับนาน / ครบเพดานวันนี้) → หน้าจอไม่นับต่อเอง
    S.expMs += Math.min(dt, 5000);
    const val = S.expBase + Math.floor(S.expMs / 1000);
    if (val === S.expShown) return;
    S.expShown = val;
    const c = levelOf(val);
    const before = S.calm ? S.calm.level : c.level;
    setLevel(c, true, true);
    if (c.level > before) { levelUp(c.level, c.title); S.shownLevel = c.level; const me = S.players.get(S.me); if (me && me.el) { me.calm = c.level; me.ct = c.title; me.el.querySelector('.cl-name i').textContent = c.title; } }
  }
  function setLevel(c, gained, local) {
    if (!c || !S.root) return;
    if (!local) expBase(c);
    S.calm = c;
    S.root.querySelector('#cl-lv').textContent = c.max ? `Lv.${c.level} MAX` : `Lv.${c.level}`;
    S.root.querySelector('#cl-ct').textContent = c.title || '';
    S.root.querySelector('#cl-lvbar').style.width = `${Math.min(100, Math.round((c.into / c.need) * 100))}%`;
    S.root.querySelector('#cl-lvtxt').textContent = S.rate && S.rate.capped ? 'ครบ 60 นาทีของวันนี้แล้ว · พรุ่งนี้นับใหม่' : S.rate && S.rate.idle ? 'หยุดนับชั่วคราว — ขยับตัวละครเพื่อนับต่อ' : c.max ? `เลเวลสูงสุด · EXP รวม ${Number(c.exp).toLocaleString('th-TH')}` : `${c.into}/${c.need} EXP`;
    if (gained) { const b = S.root.querySelector('#cl-lvl'); b.classList.remove('cl-tick'); void b.offsetWidth; b.classList.add('cl-tick'); }
  }
  function levelUp(level, title) {
    const el = S.root && S.root.querySelector('#cl-up'); if (!el) return;
    el.innerHTML = `${ICON('sparkles', 'icon')} <b>${esc(title || '')}</b><span>จุดพักใจ Lv.${esc(level)} · พักใจได้ดีมาก!</span>`;
    el.hidden = false; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(S.upT); S.upT = setTimeout(() => { el.hidden = true; }, 3600);
  }

  function playerEl(p) {
    const el = document.createElement('div');
    el.className = `cl-p${p.id === S.me ? ' me' : ''}`; el.dataset.id = String(p.id);
    el.innerHTML = `<div class="cl-shadow"></div><button type="button" class="cl-sprite" data-cl-player="${p.id}" aria-label="${esc(p.name)}"></button>
      <div class="cl-name"><span>${esc(p.name)}</span><i>${esc(p.ct || '')}</i></div><div class="cl-bubble" hidden></div><div class="cl-emote-ic" hidden></div>`;
    return el;
  }

  function addPlayer(d, now = performance.now()) {
    let p = S.players.get(d.id);
    if (!p) { p = { id: d.id, vx: 0, vz: 0, dist: 0, heading: 0 }; S.players.set(d.id, p); }
    Object.assign(p, { name: d.name, calm: d.calm, ct: d.ct, level: d.level, face: d.face || 1, x: d.x, y: d.y, gx: d.tx, gy: d.ty, pose: d.pose || null });
    if (p.pose) { p.heading = p.pose.hd || 0; p.gx = p.x; p.gy = p.y; }
    if (!p.el) { p.el = playerEl(p); S.root.querySelector(S.g3 ? '#cl-ov' : '#cl-players').appendChild(p.el); }
    if (S.g3 && !p.obj) p.obj = S.g3.addChar(d.id === S.me);
    else p.el.querySelector('.cl-name i').textContent = d.ct || '';
    if (d.emote) showEmote(p, d.emote);
    applySprite(p);
    void now;
    return p;
  }
  function removePlayer(id) {
    const p = S.players.get(id); if (!p) return;
    if (p.el) p.el.remove(); if (p.obj && S.g3) S.g3.removeChar(p.obj);
    for (const [k, v] of S.taken) if (v === id) S.taken.delete(k);
    S.players.delete(id); setSub();
  }
  function showEmote(p, e) {
    if (!p || !p.el) return;
    if (e === 'splash') { splashFx(p); return; }   // v1.42.0 (แพตช์เดิม) วักน้ำสาด (ไม่กระโดด)
    if (e === 'jump') { p.jumpAt = performance.now(); if (S.g3 && S.g3.inPool && S.g3.inPool(toX(p.x), toZ(p.y))) S.g3.splash(toX(p.x), toZ(p.y), 0.8); return; }   // v1.42.0 กระโดดในแอ่งน้ำตก = น้ำกระเซ็น (ทุกคนในห้อง)
    if (!EMOTE[e]) return;
    p.emote = e; p.emoteAt = performance.now();
    const ic = p.el.querySelector('.cl-emote-ic');
    ic.innerHTML = ICON(EMOTE[e][0]); ic.hidden = false; ic.classList.remove('pop'); void ic.offsetWidth; ic.classList.add('pop');
    p.el.classList.toggle('dance', e === 'dance');
    clearTimeout(p.emT); p.emT = setTimeout(() => { ic.hidden = true; p.el.classList.remove('dance'); if (p.emote !== 'sit') p.emote = null; }, e === 'sit' ? 2500 : 4000);
  }

  function bubble(p, text) {
    if (!p || !p.el) return;
    const b = p.el.querySelector('.cl-bubble');
    b.textContent = text; b.hidden = false; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    clearTimeout(p.bT); p.bT = setTimeout(() => { b.hidden = true; }, 6000);
  }
  function addLog(m) {
    S.chat.push(m); if (S.chat.length > 60) S.chat.shift();
    const ol = S.root && S.root.querySelector('#cl-log-list'); if (!ol) return;
    const li = document.createElement('li'); li.dataset.id = String(m.id);
    li.innerHTML = `<b>${esc(m.name)}</b> <span>${esc(m.text)}</span>${m.uid !== S.me ? `<button type="button" class="cl-rep" data-cl-report="${Number(m.id)}" aria-label="รายงานข้อความนี้" title="รายงาน">${ICON('flag', 'icon icon-sm')}</button>` : ''}`;
    ol.appendChild(li); while (ol.children.length > 60) ol.firstChild.remove();
    ol.scrollTop = ol.scrollHeight;
    if (!S.logOpen && m.uid !== S.me) S.root.querySelector('#cl-dot').hidden = false;
  }

  /* ------------------------------------------------------------------ วงจรภาพ ------------------------------------------------------------------ */
  const ZK = 1.6;
  const toX = (x) => (x - 800) / 100; const toZ = (y) => ((y - 645) / 100) * ZK;
  const fromX = (X) => X * 100 + 800; const fromZ = (Z) => (Z / ZK) * 100 + 645;
  const SPD = () => (S.speed || 260) / 100;   // ความเร็วเดินในฉาก (หน่วย 3 มิติ/วินาที) เท่ากันทุกทิศ
  const angLerp = (a, b, k) => { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + d * k; };
  // ฉาก 2 มิติ (เครื่องไม่รองรับ 3D): ย่อแมปที่ขยายแล้วลงภาพเดิม 1600×900 (ส่วนเดินได้ y 430..890)
  const m2x = (x) => ((x + 1500) / 4600) * W; const m2y = (y) => 430 + ((Math.max(430, y) - 430) / 1270) * 460;
  const BOUNDS0 = { x0: -1500, x1: 3100, y0: 430, y1: 1700, extra: [] };
  const inRect = (r, x, y, e = 0.5) => x >= r.x0 - e && x <= r.x1 + e && y >= r.y0 - e && y <= r.y1 + e;   // เผื่อทศนิยม (ยืนชิดขอบสะพานพอดี)
  /** จุดที่ใกล้ที่สุดในพื้นที่เดินได้ (แมปหลัก + สะพาน) — ตรงกับเซิร์ฟเวอร์ clampPt */
  function nearestWalk(x, y) {
    const b = S.bounds || BOUNDS0; let best = null;
    for (const r of [b, ...(b.extra || [])]) { const cx = Math.min(r.x1, Math.max(r.x0, x)); const cy = Math.min(r.y1, Math.max(r.y0, y)); const d = Math.hypot(cx - x, (cy - y) * 1.6); if (!best || d < best.d) best = { x: cx, y: cy, d }; }
    return best;
  }
  /** จุดนี้เดินได้ไหม (แมปหลัก หรือพื้นที่เสริม เช่น สะพาน) */
  const walkable = (x, y) => { const b = S.bounds || BOUNDS0; return inRect(b, x, y) || (b.extra || []).some((r) => inRect(r, x, y)); };
  const coarse = () => window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const VO = () => window.EQCalmVoice;   // v1.43.0 (แพตช์เดิม) คุยเสียง (public/js/calm-voice.js)
  const MG = () => window.EQCalmMG;   // v1.42.0 (แพตช์เดิม) มินิเกม (public/js/calm-mg.js)


  /** จัดขนาด: จอสัมผัส = ยึดตำแหน่งกับ visual viewport (คีย์บอร์ด iOS เปิดแล้วหน้าไม่เลื่อน/ไม่ยืด) · ฉาก 3 มิติปรับตามขนาดจริงของกล่อง */
  function layout() {
    const st = S.root && S.root.querySelector('#cl-stage'); if (!st) return;
    const nav = document.getElementById('bottom-nav');
    const nr = nav && nav.offsetParent !== null ? nav.getBoundingClientRect() : null;
    const vv = window.visualViewport;
    const vh = vv ? vv.height : window.innerHeight;
    const kb = Boolean(vv && window.innerHeight - vv.height > 120);   // คีย์บอร์ดเปิดอยู่
    const navH = !kb && nr && nr.top > window.innerHeight / 2 ? nr.height : 0;
    if (S.fixed) {
      if (S.topPx === undefined) S.topPx = Math.max(0, Math.round(S.root.getBoundingClientRect().top));
      const top = kb ? 0 : S.topPx;   // พิมพ์แชท: ขยายเต็มพื้นที่ที่มองเห็น (แถบบนของหน้านี้ยังอยู่)
      S.root.style.top = `${Math.round((vv ? vv.offsetTop : 0) + top)}px`;
      S.root.style.height = `${Math.max(260, Math.round(vh - top - navH))}px`;
    } else {
      const top = S.root.getBoundingClientRect().top + window.scrollY;
      S.root.style.height = `${Math.max(380, Math.round(window.innerHeight - top - navH - (window.innerWidth >= 900 ? 16 : 0)))}px`;
    }
    sizeStage();
  }
  function sizeStage() {
    const st = S.root && S.root.querySelector('#cl-stage'); if (!st) return;
    const w = st.clientWidth; const h = st.clientHeight; if (!w || !h) return;
    S.scale = Math.max(h / H, w / W); S.vw = w; S.vh = h;
    if (S.g3) S.g3.resize(w, h);
  }
  function inputVec() {
    let ix = 0; let iy = 0; const K = S.keys;
    if (K.has('a')) ix -= 1; if (K.has('d')) ix += 1;
    if (K.has('w') || K.has('ArrowUp')) iy += 1; if (K.has('s') || K.has('ArrowDown')) iy -= 1;
    if (!S.g3) { if (K.has('ArrowLeft')) ix -= 1; if (K.has('ArrowRight')) ix += 1; }   // ฉาก 2 มิติไม่มีกล้องให้หมุน
    if (S.joy) { ix += S.joy.x; iy += S.joy.y; }
    const m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; }
    // v1.43.0 นำทาง: ผู้เล่นเดินเอง = หยุดเดินอัตโนมัติ · ไม่ได้เดินเอง = ใช้ทิศจากเส้นทาง
    if (window.EQCalmNav) {
      if (m > 0.08) window.EQCalmNav.userMoved();
      else { const v = window.EQCalmNav.input(S.g3 ? S.g3.cam.yaw : 0); if (v) return v; }
    }
    return { ix, iy, m: Math.min(1, m) };
  }
  function sendMove(x, y) {
    const b = S.bounds; if (!b) return;
    const q = nearestWalk(x, y);
    App().rtSend('calm:move', { x: Math.round(q.x), y: Math.round(q.y) });
  }
  /** ตัวเอง: เดินตามจอย/ปุ่ม (ทิศตามมุมกล้อง: เดินหน้า = ออกห่างจากกล้อง) · เร่ง-ผ่อนแบบนุ่ม · ส่งตำแหน่งล่วงหน้า 0.3 วิ ทุก ~120 ms */
  function stepSelf(p, dt, now) {
    const yaw = S.g3 ? S.g3.cam.yaw : 0;
    // ทำกิจกรรม (ตกปลา · ทายศัพท์ · นั่งม้านั่ง/ขอนไม้): ล็อกตัวละคร (ไม่เดิน ไม่หัน) · เลิกด้วยปุ่ม "เลิกตกปลา"/"ลุกขึ้น" หรือ Esc · หมุนกล้องได้ตามปกติ
    const locked = busy(p);
    const { ix, iy, m } = locked ? { ix: 0, iy: 0, m: 0 } : inputVec();
    let wx = 0; let wz = 0;
    if (m > 0.08) {
      wx = ix * Math.cos(yaw) - iy * Math.sin(yaw);
      wz = -ix * Math.sin(yaw) - iy * Math.cos(yaw);
    }
    const want = Math.hypot(wx, wz);
    if (want > 0.05 && p.pose) standUp(p, false);
    const k = 1 - Math.exp(-dt * (want > 0.05 ? 9 : 12));
    p.vx += (wx * SPD() - p.vx) * k; p.vz += (wz * SPD() - p.vz) * k;
    if (Math.hypot(p.vx, p.vz) < 0.02 && want < 0.05) { p.vx = 0; p.vz = 0; }
    const b = S.bounds || BOUNDS0;
    let nx = fromX(toX(p.x) + p.vx * dt); let ny = fromZ(toZ(p.y) + p.vz * dt);
    // v1.42.0 (แพตช์เดิม) พื้นที่เดิน = แมปหลัก + สะพานปล่อยโคม · ชนขอบแล้วไถลตามแนวขอบ
    //   ก้าวที่ออกนอกพื้นที่ = ตัดให้หยุดที่ขอบของพื้นที่ที่ยืนอยู่ (ไม่ทิ้งทั้งก้าว — เฟรมเรตต่ำ ก้าวยาวกว่าความกว้างสะพานครึ่งหนึ่งก็ยังเดินได้)
    if (!walkable(nx, ny)) {
      const r = [b, ...(b.extra || [])].find((q) => inRect(q, p.x, p.y));
      if (!r) { const q = nearestWalk(p.x, p.y); p.x = q.x; p.y = q.y; }   // หลุดขอบ (ไม่ควรเกิด) → กลับเข้าจุดที่ใกล้ที่สุด ไม่ดึงข้ามไปพื้นที่อื่น
      const R = r || [b, ...(b.extra || [])].find((q) => inRect(q, p.x, p.y)) || b;
      const cx = Math.min(R.x1, Math.max(R.x0, nx)); const cy = Math.min(R.y1, Math.max(R.y0, ny));
      if (cx !== nx) p.vx = 0; if (cy !== ny) p.vz = 0;
      nx = cx; ny = cy;
    }
    if (nx !== p.x || ny !== p.y) {
      // v1.41.5 (แพตช์เดิม) แบ่งก้าวเป็นช่วงสั้น ๆ (≤ 0.15 หน่วย) แล้วชนทีละช่วง — เฟรมเรตต่ำ (ก้าวยาว) ไม่ทะลุผ่านกลางสิ่งของไปโผล่อีกฝั่ง (เดิมทะลุเข้าหลังร้านเบ็ดได้)
      const dX = toX(nx) - toX(p.x); const dZ = toZ(ny) - toZ(p.y); const n = Math.max(1, Math.ceil(Math.hypot(dX, dZ) / 0.15));
      const ox = p.x; const oy = p.y; let cx = p.x; let cy = p.y;
      for (let i = 0; i < n; i += 1) {
        p.x = cx; p.y = cy;
        ({ nx: cx, ny: cy } = collide(p, fromX(toX(cx) + dX / n), fromZ(toZ(cy) + dZ / n)));
      }
      p.x = ox; p.y = oy; nx = cx; ny = cy;
    } else if (!locked && !p.pose) ({ nx, ny } = unstick(nx, ny, dt));
    if (nx !== p.x || ny !== p.y) S.activeAt = performance.now();   // กำลังเดิน = ไม่ใช่ยืนนิ่ง (เฟรมเต็มระดับ)
    p.dist += Math.hypot(toX(nx) - toX(p.x), toZ(ny) - toZ(p.y));
    p.x = nx; p.y = ny;
    const v = Math.hypot(p.vx, p.vz);
    p.moving = v > 0.25;
    if (v > 0.12 && !reduce()) p.heading = angLerp(p.heading, Math.atan2(p.vx, p.vz), 1 - Math.exp(-dt * 12));
    else if (v > 0.12) p.heading = Math.atan2(p.vx, p.vz);
    if (v > 0.05 || want > 0.05) {
      if (now - S.sentAt > 120) { S.sentAt = now; S.rest = false; sendMove(p.x + p.vx * 30, p.y + (p.vz * 30) / ZK); }
    } else if (!S.rest) { S.rest = true; S.sentAt = now; sendMove(p.x, p.y); }
  }
  /** ชนสิ่งของ (พุ่มไม้ ต้นไม้ โคมไฟ ม้านั่ง กองไฟ ขอนไม้): ถ้าก้าวใหม่อยู่ในวง → ดันออกตามแนวรัศมี และตัดความเร็วที่พุ่งเข้าหา = ไถลไปตามขอบ
      ตอนลุกจากม้านั่ง/ขอนไม้ (ตัวอยู่ในวงอยู่แล้ว) ไม่ดันกลับเข้า — เดินออกทางไหนก็ได้ · ใช้เฉพาะตัวเอง (คนอื่นเห็นตามตำแหน่งจากเซิร์ฟเวอร์) */
  const PR = 0.26;   // รัศมีตัวละคร
  function collide(p, nx, ny) {
    const solids = (S.g3 && S.g3.solids) || []; if (!solids.length) return { nx, ny };
    let X = toX(nx); let Z = toZ(ny); const X0 = toX(p.x); const Z0 = toZ(p.y);
    for (let it = 0; it < 5; it += 1) {   // หลายวงติดกัน (กองไฟ+ขอนไม้) ต้องดันหลายรอบ · เฟรมเรตต่ำ = ก้าวยาว
      let hit = false;
      for (const s of solids) {
        const dx = X - s.x; const dz = Z - s.z; const rr = s.r + PR;
        if (Math.abs(dx) > rr || Math.abs(dz) > rr) continue;
        const d = Math.hypot(dx, dz); if (d >= rr) continue;
        const d0 = Math.hypot(X0 - s.x, Z0 - s.z);
        if (d0 < rr && d >= d0) continue;   // อยู่ในวงอยู่แล้ว (เพิ่งลุก) และกำลังเดินออก = ปล่อย
        const ux = d > 1e-4 ? dx / d : 1; const uz = d > 1e-4 ? dz / d : 0;
        const push = (d0 < rr ? Math.max(0, d0 - 1e-3) : rr) - d;   // ดันกลับไม่เกินที่เดิม
        X += ux * push; Z += uz * push; hit = true;
        const vn = p.vx * ux + p.vz * uz; if (vn < 0) { p.vx -= vn * ux; p.vz -= vn * uz; }
      }
      if (!hit) break;
    }
    // ตรวจผลสุดท้าย: สิ่งของซ้อนกัน (ม้านั่ง 3 วง · กองไฟ+ขอนไม้ · พุ่มไม้ติดกัน) มีซอกที่การดันสลับกันไม่จบ
    //   → ยังจมอยู่ = ลองขยับทีละแกน (ยังไถลได้) · ไม่ได้ทั้งคู่ = อยู่ที่เดิม (ที่เดิมถูกต้องเสมอ) → ไม่มีทางทะลุ
    //   เริ่มจากข้างใน (เพิ่งลุกจากม้านั่ง/ขอนไม้) = ยอมให้ก้าวที่ "จมรวม" ไม่เพิ่ม (ออกได้ทุกทาง) · เริ่มจากข้างนอก = ห้ามจมเลย
    const depth = (x, z) => {
      let t = 0;
      for (const s of solids) {
        const rr = s.r + PR; const dx = x - s.x; const dz = z - s.z;
        if (Math.abs(dx) > rr || Math.abs(dz) > rr) continue;
        const d = Math.hypot(dx, dz); if (d < rr) t += rr - d;
      }
      return t;
    };
    const d0 = depth(X0, Z0); const allow = d0 > 2e-3 ? d0 : 0;
    const sink = (x, z) => depth(x, z) > allow + 2e-3;
    if (sink(X, Z)) {
      const tx = toX(nx); const tz = toZ(ny);
      if (!sink(tx, Z0)) { X = tx; Z = Z0; p.vz = 0; } else if (!sink(X0, tz)) { X = X0; Z = tz; p.vx = 0; } else { X = X0; Z = Z0; p.vx = 0; p.vz = 0; }
    }
    return { nx: fromX(X), ny: fromZ(Z) };
  }
  /** ยืนนิ่งแต่ตัวทับสิ่งของ (เกิดใหม่/เข้าห้องตรงเสาไฟ · ลุกจากม้านั่ง) → ค่อย ๆ ดันออกไปที่ขอบ */
  function unstick(nx, ny, dt) {
    const solids = (S.g3 && S.g3.solids) || []; let X = toX(nx); let Z = toZ(ny); let moved = false;
    for (const s of solids) {
      const dx = X - s.x; const dz = Z - s.z; const rr = s.r + PR;
      if (Math.abs(dx) > rr || Math.abs(dz) > rr) continue;
      const d = Math.hypot(dx, dz); if (d >= rr - 0.01) continue;
      const ux = d > 1e-4 ? dx / d : 1; const uz = d > 1e-4 ? dz / d : 0;
      const step = Math.min(rr - d, dt * 2.5); X += ux * step; Z += uz * step; moved = true;
    }
    if (moved) { S.rest = false; return { nx: fromX(X), ny: fromZ(Z) }; }
    return { nx, ny };
  }
  /** ผู้เล่นอื่น: ไล่ตามตำแหน่งเป้าหมายล่าสุดจากเซิร์ฟเวอร์ (ความเร็วตามระยะที่เหลือ) → ลื่น ไม่หยุด-ไป */
  function stepOther(p, dt) {
    if (p.pose) { p.vx = 0; p.vz = 0; p.moving = false; p.heading = angLerp(p.heading, p.pose.hd || 0, 1 - Math.exp(-dt * 10)); return; }
    const dx = toX(p.gx) - toX(p.x); const dz = toZ(p.gy) - toZ(p.y); const d = Math.hypot(dx, dz);
    if (d > 8) { p.x = p.gx; p.y = p.gy; p.vx = 0; p.vz = 0; return; }   // ไกลมาก (เพิ่งกลับมาจากแท็บซ่อน) = วางตรงที่
    const sp = Math.min(d / 0.32, SPD() * 1.35);
    const wx = d > 0.01 ? (dx / d) * sp : 0; const wz = d > 0.01 ? (dz / d) * sp : 0;
    const k = 1 - Math.exp(-dt * 10);
    p.vx += (wx - p.vx) * k; p.vz += (wz - p.vz) * k;
    let sx = p.vx * dt; let sz = p.vz * dt;
    if (Math.hypot(sx, sz) > d) { sx = dx; sz = dz; }
    p.x = fromX(toX(p.x) + sx); p.y = fromZ(toZ(p.y) + sz);
    p.dist += Math.hypot(sx, sz);
    const v = Math.hypot(p.vx, p.vz);
    p.moving = v > 0.25 && d > 0.03;
    if (v > 0.12) p.heading = angLerp(p.heading, Math.atan2(p.vx, p.vz), reduce() ? 1 : 1 - Math.exp(-dt * 10));
  }
  const JUMP_MS = 560;
  function jumpH(p, now) { if (!p.jumpAt) return 0; const t = (now - p.jumpAt) / JUMP_MS; if (t >= 1 || t < 0) return 0; return 4 * 0.62 * t * (1 - t); }
  const SIT_LIFT = 0.16;   // ภาพท่านั่งวางบนเบาะม้านั่ง/ขอนไม้
  /** ท่านั่ง: ภาพตัวละครเป็นแผ่นแบน (billboard) อยู่กลางเบาะ → แผ่นไม้ด้านหน้าตัดตัวละคร ดูเหมือนยืนหลังม้านั่ง
   *  แก้: เลื่อนภาพเข้าหากล้องตามแนวสายตา (ตำแหน่งบนจอเท่าเดิม · ย่อขนาดชดเชยให้ดูเท่าเดิม)
   *  มองจากด้านหน้าม้านั่ง = เลื่อนมาก (ตัวทับเบาะ) · มองจากด้านหลัง = เลื่อนน้อย (พนักพิงยังบังหลังช่วงล่างตามจริง) */
  /** เลื่อนภาพตัวละครเข้าหากล้อง "ตามแนวเส้นสายตาพอดี" แล้วย่อตามความลึก → บนจอภาพอยู่ที่เดิม ขนาดเดิม (ไม่ขยับ/ไม่วน)
   *  แต่ในความลึกอยู่หน้าของที่ติดหลังตัว → ไม่จมเข้าพนักพิง/เคาน์เตอร์/พุ่มไม้เวลากล้องมองลงชัน
   *  v1.41.5 (แพตช์เดิม) เดิมเลื่อนจากจุดเหนือหัว 0.8 หน่วยและย่อด้วยระยะตรง → ภาพเลื่อนไปมาบนจอเมื่อหมุนกล้อง (ดูเหมือนตัวละครขยับ/หมุนตาม) */
  const _ofs = { f: null };
  function sitOffset(p, sitting) {
    const sp = p.obj && p.obj.userData.sprite; if (!sp) return;
    sp.position.x = 0; sp.position.z = 0;
    const camO = S.g3.camera; const C = camO.position;
    const ax = p.obj.position.x; const ay = sp.position.y; const az = p.obj.position.z;   // จุดยึดภาพ (กลางล่างของภาพ)
    let dx = C.x - ax; let dy = C.y - ay; let dz = C.z - az; const dist = Math.hypot(dx, dy, dz) || 1; dx /= dist; dy /= dist; dz /= dist;
    let off;
    if (sitting) {
      const hd = (p.pose && p.pose.hd) || 0; const hz = Math.hypot(dx, dz) || 1;
      const front = (dx * Math.sin(hd) + dz * Math.cos(hd)) / hz;   // 1 = กล้องอยู่หน้าที่นั่ง · −1 = อยู่หลัง (หลัง = พนักพิงบังได้ตามจริง)
      off = 0.12 + 0.55 * Math.max(0, front);
      // v1.43.0 (รอบ 7) นั่งที่โต๊ะ (โต๊ะกลมในบ้าน · XO · ไพ่ในเต็นท์) และกล้องอยู่ด้านหลัง: ภาพตัวละครเอนไปหาโต๊ะ → ขอบโต๊ะทับหัว/ตัว
      //   ดึงภาพเข้าหากล้องเพิ่ม (มุมมองเหมือนเดิม ขนาดชดเชยด้านล่าง) ให้ตัวละครอยู่หน้าโต๊ะเสมอ
      if (/^(h\d[de]|g\d|t\d[ab])$/.test((p.pose && p.pose.at) || '')) off += Math.max(0, -front) * (0.6 + 0.35 * Math.max(0, dy));
    } else off = 0.1 + 0.75 * Math.max(0, dy);
    if (!_ofs.f) _ofs.f = new S.g3.T.Vector3();
    const F = camO.getWorldDirection(_ofs.f);
    const depth = (ax - C.x) * F.x + (ay - C.y) * F.y + (az - C.z) * F.z;
    const depth2 = depth - off * (-(dx * F.x + dy * F.y + dz * F.z));
    const k = depth > 0.05 ? Math.max(0.5, depth2 / depth) : 1;
    sp.position.x = dx * off; sp.position.z = dz * off; sp.position.y = ay + dy * off;
    sp.scale.x *= k; sp.scale.y *= k;
  }
  function applyQuality(q) {
    S.qNow = Math.max(1, Math.min(10, q));
    // v1.42.0 (แพตช์เดิม) โหมดอัตโนมัติจำระดับที่เครื่องนี้ไหวไว้ (เฉพาะเครื่องนี้ · localStorage) → ครั้งหน้าเริ่มที่ระดับนั้นเลย ไม่ต้องเรียนใหม่ทุกครั้ง
    if (S.gfx.mode === 'auto') { S.qAuto = S.qNow; if (S.qNow <= AUTO_MAX && S.gfx.qa !== S.qNow) { S.gfx.qa = S.qNow; gfxSave(); } }
    if (S.g3 && S.g3.setQuality) S.g3.setQuality(S.qNow);
    S.perf = null; S.lastDraw = 0;
    if (S.root && S.gfxOpen && S.menuTab === 'settings') renderGfx();
  }
  /** วัดเฟรมเรตจริง: แสดงสถิติทุก 1 วิ · โหมดอัตโนมัติประเมินทุก 4 วิ (ช้ากว่าเป้า 40% ติดกัน 2 รอบ = ลด 1 ขั้น · ลื่นติดกัน 5 รอบ = เพิ่ม 1 ขั้น) */
  function perfTick(now, cap) {
    if (!S.perf) { S.perf = { t: now, n: 0, ratio: 0, sec: now, fr: 0, bad: 0, good: 0, prev: now }; return; }
    const P = S.perf; const iv = now - P.prev; P.prev = now;
    if (iv > 0 && iv < 1000) { P.n += 1; P.ratio += iv / (1000 / cap); }
    P.fr += 1;
    if (now - P.sec >= 1000) {
      S.fps = Math.round((P.fr * 1000) / (now - P.sec)); P.fr = 0; P.sec = now;
      if (S.gfxOpen && (S.menuTab || 'users') === 'users') {   // มีคนเข้า/ออก หรือภาพตัวละครเพิ่งพร้อม → อัปเดตรายชื่อ
        const sig = [...S.players.values()].sort((a, b) => (a.id === S.me ? -1 : b.id === S.me ? 1 : String(a.name).localeCompare(String(b.name), 'th'))).map((p) => `${p.id}:${p.frames ? 1 : 0}`).join(',');
        if (sig !== S.menuSig) renderMenu();
      }
      if (S.gfx.stats) { const el = S.root && S.root.querySelector('#cl-stats'); if (el) { el.hidden = false; el.textContent = `FPS ${S.fps} · คุณภาพ ${S.qNow}${S.gfx.mode === 'auto' ? ' (อัตโนมัติ)' : ''}`; } }
    }
    if (now - P.t < 4000 || P.n < 10) return;
    const r = P.ratio / P.n; P.t = now; P.n = 0; P.ratio = 0;
    if (S.gfx.mode !== 'auto') return;
    if (r > 1.4) { P.bad += 1; P.good = 0; } else if (r < 1.12) { P.good += 1; P.bad = 0; } else { P.bad = 0; P.good = 0; }
    if (P.bad >= 2 && S.qNow > 1) applyQuality(S.qNow - 1);
    else if (P.good >= 5 && S.qNow < AUTO_MAX) applyQuality(S.qNow + 1);
  }
  /** ภาพเต็มตัวสำหรับแท็บผู้ใช้: ตัดขอบโปร่งใสรอบตัวละครออก (หัวถึงรองเท้า) · ทำครั้งเดียวต่อภาพ (แคช) */
  const FULL = new Map();
  function fullBody(url) {
    if (FULL.has(url)) return FULL.get(url);
    if (FULL.size > 80) FULL.clear();
    FULL.set(url, null);
    const im = new Image();
    im.onload = () => {
      try {
        const w = im.naturalWidth; const h = im.naturalHeight; const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, w, h).data;
        let x0 = w; let y0 = h; let x1 = -1; let y1 = -1;
        for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (d[(y * w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        if (x1 < 0) return;
        const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.04); x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
        const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
        o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
        FULL.set(url, o.toDataURL('image/png'));
        if (S.open && S.gfxOpen && (S.menuTab || 'users') === 'users') renderMenu();
      } catch (_) { /* ใช้ภาพเดิม */ }
    };
    im.src = url;
    return null;
  }
  /** v1.41.5 (แพตช์เดิม) เมนูแบบ Roblox: แท็บ "ผู้ใช้" (ทุกคนในห้อง + ตัวละครจริง) · "การตั้งค่า" (กราฟิก/อัตราเฟรม/สถิติ) */
  function renderMenu() {
    const box = S.root.querySelector('#cl-gfx'); if (!box) return;
    const tab = S.menuTab || 'users';
    box.querySelectorAll('[data-cl-mtab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.clMtab === tab)));
    if (tab === 'settings') { renderGfx(); return; }
    const list = [...S.players.values()].sort((a, b) => (a.id === S.me ? -1 : b.id === S.me ? 1 : String(a.name).localeCompare(String(b.name), 'th')));
    S.menuSig = list.map((p) => `${p.id}:${p.frames ? 1 : 0}`).join(',');
    const card = (p) => {
      const src = p.frames && p.frames[0];
      const img = (src && (fullBody(src) || src)) || flatUrl(p.id);   // ภาพตัวละครจริง (หันหน้า เต็มตัว) จากชุดที่ใส่อยู่
      return `<li><button type="button" class="cl-user" data-cl-user="${Number(p.id)}" aria-label="${esc(p.name)}">
        <span class="cl-user-pic"><img src="${esc(img)}" alt="" loading="lazy"></span>
        <b>${esc(p.name)}${p.id === S.me ? ' <small>(คุณ)</small>' : ''}</b><small>${p.ct ? `${esc(p.ct)} · ` : ''}ใจสงบ Lv.${esc(p.calm)}</small></button></li>`;
    };
    box.querySelector('.cl-gfx-body').innerHTML = `
      <div class="cl-menu-acts"><button type="button" class="btn btn-ghost btn-sm" data-cl="back">${ICON('arrow-left', 'icon icon-sm')} ออก</button><button type="button" class="btn btn-primary btn-sm" data-cl="gfx">เล่นต่อ</button></div>
      <p class="cl-menu-h">ในห้องนี้ <b>${list.length}</b> คน</p>
      <ul class="cl-users">${list.map(card).join('')}</ul>
      <p class="cl-gfx-note">แตะที่ผู้เล่นเพื่อดูข้อมูล รายงาน หรือบล็อก · แสดงเฉพาะชื่อในเกม ฉายา และเลเวล (ไม่มีข้อมูลส่วนตัว)</p>`;
  }
  function renderGfx() {
    const box = S.root.querySelector('#cl-gfx'); if (!box) return;
    const auto = S.gfx.mode === 'auto'; const q = auto ? S.qNow || AUTO_START : S.gfx.q;
    const seg = Array.from({ length: 10 }, (_, i) => `<button type="button" class="cl-gfx-seg${i < q ? ' on' : ''}" data-cl-gfxseg="${i + 1}" aria-label="ระดับ ${i + 1}" ${auto ? 'disabled' : ''}></button>`).join('');
    box.querySelector('.cl-gfx-body').innerHTML = `
      <div class="cl-gfx-row"><span>โหมดกราฟิก</span><div class="cl-gfx-pick"><button type="button" data-cl-gfxmode="auto" aria-pressed="${auto}" class="${auto ? 'on' : ''}">อัตโนมัติ</button><button type="button" data-cl-gfxmode="manual" aria-pressed="${!auto}" class="${!auto ? 'on' : ''}">ด้วยตัวเอง</button></div></div>
      <div class="cl-gfx-row col"><span>คุณภาพกราฟิก <b>${q}</b>/10${auto ? ' <small>(เครื่องเลือกให้)</small>' : ''}</span>
        <div class="cl-gfx-q"><button type="button" class="cl-gfx-pm" data-cl-gfxq="-1" aria-label="ลดคุณภาพ" ${auto || q <= 1 ? 'disabled' : ''}>${ICON('minus')}</button><div class="cl-gfx-bar">${seg}</div><button type="button" class="cl-gfx-pm" data-cl-gfxq="1" aria-label="เพิ่มคุณภาพ" ${auto || q >= 10 ? 'disabled' : ''}>${ICON('plus')}</button></div></div>
      <div class="cl-gfx-row col"><span>อัตราเฟรมสูงสุด</span><div class="cl-gfx-pick wide">${[['auto', 'ค่าเริ่มต้น'], [30, '30'], [60, '60'], [120, '120']].map(([v, t]) => `<button type="button" data-cl-gfxfps="${v}" aria-pressed="${S.gfx.fps === v}" class="${S.gfx.fps === v ? 'on' : ''}">${t}</button>`).join('')}</div>
        <small class="cl-gfx-sub">เฟรมสูงขึ้นภาพลื่นขึ้น แต่ใช้แบตมากขึ้นและเครื่องร้อนขึ้น · ค่าเริ่มต้น = ตามคุณภาพกราฟิก และลดเองตอนยืนนิ่ง · 120 ได้เฉพาะจอที่รองรับ (เบราว์เซอร์บางตัวจำกัดไว้ที่ 60) — ดูค่าจริงได้จากสถิติ</small></div>
      <div class="cl-gfx-row"><span>แสดงสถิติ (FPS)</span><div class="cl-gfx-pick"><button type="button" data-cl-gfxstats="0" class="${!S.gfx.stats ? 'on' : ''}">ปิด</button><button type="button" data-cl-gfxstats="1" class="${S.gfx.stats ? 'on' : ''}">เปิด</button></div></div>
      <p class="cl-gfx-note">${ICON('gauge', 'icon icon-sm')} ถ้าเครื่องร้อนหรือกระตุก ลดคุณภาพลง — ภาพเรียบขึ้น แต่เครื่องเย็นลงและแบตอยู่นานขึ้น · อัตโนมัติ = ปรับให้เองตามความเร็วเครื่อง</p>`;
  }
  function gfxAction(t) {
    if (t.dataset.clGfxmode) { S.gfx.mode = t.dataset.clGfxmode; if (S.gfx.mode === 'manual') S.gfx.q = S.qNow || S.gfx.q; gfxSave(); applyQuality(S.gfx.mode === 'auto' ? (S.qAuto || S.gfx.qa || AUTO_START) : S.gfx.q); renderGfx(); return; }
    if (t.dataset.clGfxfps) { const v = t.dataset.clGfxfps; S.gfx.fps = v === 'auto' ? 'auto' : Number(v); gfxSave(); S.lastDraw = 0; S.perf = null; renderGfx(); return; }
    if (t.dataset.clGfxstats) { S.gfx.stats = t.dataset.clGfxstats === '1'; gfxSave(); const el = S.root.querySelector('#cl-stats'); if (el) el.hidden = !S.gfx.stats; renderGfx(); return; }
    if (S.gfx.mode !== 'manual') return;
    if (t.dataset.clGfxq) S.gfx.q = Math.max(1, Math.min(10, S.gfx.q + Number(t.dataset.clGfxq)));
    if (t.dataset.clGfxseg) S.gfx.q = Number(t.dataset.clGfxseg);
    gfxSave(); applyQuality(S.gfx.q); renderGfx();
  }
  function frame(now) {
    S.raf = requestAnimationFrame(frame);
    if (!S.open || document.hidden) return;
    if (VO()) VO().tick(now);   // v1.43.0 (แพตช์เดิม) คุยเสียง: ต่อ/ตัดสายตามระยะ · ความดังตามระยะ
    // จำกัดเฟรมตามระดับกราฟิก · ยืนนิ่ง/ไม่ได้แตะจอเกิน 1.5 วิ = ลดเหลือครึ่ง (ไม่ต่ำกว่า 15) — ประหยัดแบต/ลดความร้อน
    if (S.g3) {
      const q = S.qNow || 5; let cap = QCAP[q - 1];
      const fx = S.gfx && S.gfx.fps;   // v1.41.5 (แพตช์เดิม) อัตราเฟรมสูงสุดที่ผู้เล่นเลือก (30/60/120) — เลือกเองแล้วไม่ลดตอนยืนนิ่ง · 120 = ไม่จำกัด (ได้จริงเท่าที่จอ/เบราว์เซอร์ยอม)
      if (fx === 30 || fx === 60) cap = fx; else if (fx === 120) cap = 0;
      const idle = fx === 'auto' && now - (S.activeAt || 0) > 1500 && now - (S.seenMoveAt || 0) > 1500 && !(S.quiz && !S.quiz.sent) && !S.bite;
      if (idle) cap = Math.max(15, Math.round((cap || 60) / 2));
      if (cap && S.lastDraw && now - S.lastDraw < 1000 / cap - 2) return;
      perfTick(now, cap || 60);
      S.lastDraw = now;
    }
    // เครื่องช้า (เฟรมห่าง) ยังเดิน/หมุนตามเวลาจริงได้ถึง 4 เฟรม/วิ · ช้ากว่านั้น (แท็บค้าง) ไม่กระโดดไกล
    const dt = S.lastNow ? Math.min(0.25, (now - S.lastNow) / 1000) : 0.016; S.lastNow = now;
    if (window.EQCalmNav && S.root && S.world) { if (!S.navInit) { window.EQCalmNav.init(S.root); S.navInit = true; } window.EQCalmNav.tick(now); }   // v1.43.0 นำทาง
    if (S.g3) {   // ←→ / , . หมุนกล้อง (แบบ Roblox)
      const K = S.keys; let r = 0;
      if (K.has('ArrowLeft') || K.has(',')) r -= 1; if (K.has('ArrowRight') || K.has('.')) r += 1;
      if (r) S.g3.cam.yaw += r * dt * 2.2;
    }
    for (const p of S.players.values()) {
      if (p.id === S.me) stepSelf(p, dt, now); else stepOther(p, dt);
      const moving = p.moving;
      const jh = jumpH(p, now);
      if (S.g3 && p.obj) {
        p.obj.position.set(toX(p.x), 0, toZ(p.y));
        let url = null; let flip = false;
        if (p.frames) {
          if (p.frames.length > 1) {
            // นั่ง: ภาพท่านั่งตามมุมกล้องจริง (หลัง = เห็นหลัง · ข้าง = เห็นข้าง) 16 ทิศ · ตำแหน่งบนจอคงที่ (sitOffset แบบแม่นยำ)
            const f = pickFrame(p, now, moving || jh > 0, S.g3.cam.yaw);
            url = p.frames[f.i] || p.frames[0]; flip = f.flip;
          } else url = p.frames[0];
        }
        const sitting = !moving && p.pose && p.pose.kind === 'sit';
        const bob = moving && !reduce() ? Math.abs(Math.sin((p.dist / STRIDE) * Math.PI * 2)) * 0.04 : 0;
        const wading = S.g3.inPool && S.g3.inPool(toX(p.x), toZ(p.y)) && !sitting;   // v1.42.0 (แพตช์เดิม) ลุยน้ำในแอ่งน้ำตก: ตัวจมถึงเข่า + ระลอกน้ำ
        if (wading && jh <= 0 && p.wasAir) S.g3.splash(toX(p.x), toZ(p.y), 1.2);   // กระโดดตกน้ำ = น้ำกระเซ็น (ทุกเครื่องเห็นจากท่ากระโดดที่ส่งถึงห้อง)
        p.wasAir = jh > 0.02;
        p.wading = wading;
        S.g3.setWade(p.obj, wading, moving);
        const st = p.splashAt && !reduce() ? (now - p.splashAt) / SPLASH_MS : 1;   // สาดน้ำ: ก้มวัก (ยุบลง) → ยืดตัวตอนน้ำพุ่ง
        const dip = st < 1 ? -Math.sin(Math.min(1, st * 1.6) * Math.PI) * 0.13 : 0;
        const fl = sitting || !S.g3.floorAt ? 0 : S.g3.floorAt(toX(p.x), toZ(p.y));   // v1.42.0 (แพตช์เดิม) พื้นบ้านพัก/ระเบียง/ขั้นบันไดยกสูง
        p.fl = p.fl === undefined || reduce() ? fl : p.fl + (fl - p.fl) * Math.min(1, dt * 14);
        S.g3.setFrame(p.obj, url, flip ? -1 : 1, bob + jh + dip + p.fl + (sitting ? SIT_LIFT : 0) - (wading ? 0.26 : 0));
        sitOffset(p, sitting);
        const fxf = p.frames && p.frames.fx; const aur = p.frames && p.frames.aura;
        if (fxf || aur) {
          // v1.42.0 (แพตช์เดิม) โมเดลเอฟเฟกต์: ผสมเฟรมติดกันตามเวลาจริง (ลื่นเท่าอัตราเฟรมจอ) · อนุภาค: เล่นสด
          const still = reduce() || (S.qNow || 5) <= 2; const n = fxf ? fxf.length : 0; const fpos = n ? (now / (3000 / n)) % n : 0; const fi = Math.floor(fpos);
          S.g3.setFx(p.obj, n ? fxf[still ? 0 : fi] : null, aur, reduce() ? 1 : 0.5 + 0.5 * Math.sin(now / 700), n && !still ? fxf[(fi + 1) % n] : null, still ? 0 : fpos - fi);
        }
        if (S.g3.setFxLive) { S.g3.setFxLive(p.obj, p.frames && p.frames.fxId, window.EQAvatar3D && window.EQAvatar3D.fxLive); S.g3.animFxLive(p.obj, dt, reduce()); }
        else if (p.obj.userData.fx && (p.obj.userData.fx.visible || p.obj.userData.aura.visible)) S.g3.setFx(p.obj, null, null);
        const fishing = Boolean(p.pose && p.pose.kind === 'fish');
        S.g3.setFishing(p.obj, fishing, fishing && p.pose.rod);
        if (fishing) {
          p.obj.rotation.y = 0;
          const nk = p.id === S.me && S.nibbleAt ? (now - S.nibbleAt) / 380 : 1;
          S.g3.animFishing(p.obj, S.g3.time.value, p.id === S.me && S.bite, nk < 1 ? nk : 0);
        }
        if (p.el) p.el.classList.toggle('walking', moving);
        continue;
      }
      if (p.el) {
        p.el.style.transform = `translate(${m2x(p.x).toFixed(1)}px, ${(m2y(p.y) - jh * 60).toFixed(1)}px)`;
        p.el.style.zIndex = String(Math.round(p.y));
        p.el.classList.toggle('walking', moving);
        if (p.frames && p.img) {
          const f = pickFrame(p, now, moving, 0);
          if (f.i !== p.frameShown && p.frames[f.i]) { p.img.src = p.frames[f.i]; p.frameShown = f.i; }
          p.el.style.setProperty('--face', f.flip ? -1 : 1);
        }
      }
    }
    const me = S.players.get(S.me);
    if (now - (S.nearAt || 0) > 150) { S.nearAt = now; updateAction(me); }
    if (S.g3) {
      if (me) S.g3.follow(me.x, me.y, dt);
      if (S.g3.animSplash) S.g3.animSplash(dt);
      if (S.lan && S.g3.animSkyLanterns) { S.g3.setLanternStall(lanOpen() ? 'open' : lanSoon() ? 'soon' : false); S.g3.animSkyLanterns(nyNow()); }
      if (S.g3.setDayTime && (!S.dayAt || now - S.dayAt > 1000)) { S.dayAt = now; S.g3.setDayTime(bkkHour()); }   // v1.42.0 (แพตช์เดิม) กลางวัน–กลางคืนตามเวลาจริง
      if (S.ny && S.g3.setFireworks) { const sh = nyShow(); S.g3.setFireworks(Boolean(sh), sh ? sh.t % 896.4 : 0); }   // รอบยาว 5 ชม.: วนเวลาทุก 166 รอบยิง (ค่าเล็ก = สุ่มใน shader แม่นยำ · ทุกคนยังเห็นลูกเดียวกัน)
      S.g3.render(now);
      for (const p of S.players.values()) {
        if (!p.el) continue;
        const lift = jumpH(p, now) + (p.pose && p.pose.kind === 'sit' ? SIT_LIFT - 0.35 : 0);
        const f = S.g3.project(p.x, p.y, lift, S.vw, S.vh); const hd = S.g3.project(p.x, p.y, S.g3.SIZE * 0.9 + lift, S.vw, S.vh);
        p.el.hidden = !f.vis || Boolean(S.g3.hiddenAt && S.g3.hiddenAt(toX(p.x), toZ(p.y)));   // v1.42.0 (แพตช์เดิม) อยู่ในบ้าน/เต็นท์: ไม่เห็นชื่อ/ฟองแชทของคนข้างนอก
        p.el.style.transform = `translate(${f.x.toFixed(1)}px, ${f.y.toFixed(1)}px)`;
        p.el.style.zIndex = String(Math.round(f.y));
        p.el.style.setProperty('--hh', `${Math.max(24, f.y - hd.y).toFixed(1)}px`);
      }
      return;
    }
    const world = S.root.querySelector('#cl-world');
    const ww = W * S.scale; const wh = H * S.scale;
    let cx = (S.vw - ww) / 2; let cy = (S.vh - wh) / 2;
    if (me && ww > S.vw) cx = Math.min(0, Math.max(S.vw - ww, S.vw / 2 - m2x(me.x) * S.scale));
    if (me && wh > S.vh) cy = Math.min(0, Math.max(S.vh - wh, S.vh * 0.6 - m2y(me.y) * S.scale));
    S.cam = cx; S.camY = cy;
    world.style.transform = `translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px) scale(${S.scale.toFixed(4)})`;
  }


  /* ------------------------------------------------------------------ กิจกรรม: นั่ง · ตกปลา ------------------------------------------------------------------ */
  const NEAR_SIT = 1.7; const NEAR_FISH = 2.2; const NEAR_SHOP = 2.0; const NEAR_PLOT = 1.15;   // แปลงผักห่างกัน 1.6 → เลือกแปลงที่ใกล้ที่สุด   // ระยะ (หน่วยฉาก 3 มิติ) ที่ขึ้นปุ่มกิจกรรม — เซิร์ฟเวอร์ยอมรับถึง 240 หน่วยแผนที่
  const wd = (a, b) => Math.hypot(toX(a.x) - toX(b.x), toZ(a.y) - toZ(b.y));
  const seatLabel = (id) => (id[0] === 'f' || id[0] === 'c' ? 'นั่งข้างกองไฟ' : /^h\dc$/.test(id) ? 'นั่งพักบนเตียง' : /^h\d[de]$/.test(id) ? 'นั่งที่โต๊ะอาหาร' : id[0] === 'h' ? 'นั่งโซฟาหน้าเตาผิง' : id[0] === 't' ? 'นั่งเบาะในเต็นท์' : 'นั่งม้านั่ง');   // v1.42.0 + ในบ้านพัก/เต็นท์
  function updateAction(me) {
    const btn = S.root && S.root.querySelector('#cl-act'); if (!btn) return;
    let mode = null; let label = ''; let icon = '';
    if (S.quiz) mode = null;
    else if (me && me.pose && me.pose.kind === 'fish') { mode = 'reel'; label = S.bite ? 'ดึงเบ็ด!' : 'รอปลากินเบ็ด…'; icon = 'fish'; }
    else if (me && me.pose && me.pose.kind === 'sit' && MG() && MG().tableSeat(me.pose.at)) { mode = 'xo'; label = 'XO คำศัพท์'; icon = 'grid-3x3'; }
    else if (me && me.pose && me.pose.kind === 'sit' && MG() && MG().cardSeat(me.pose.at)) { mode = 'card'; label = 'ไพ่จับคู่คำศัพท์'; icon = 'layers'; }   // v1.42.0 นั่งในเต็นท์   // v1.42.0 นั่งที่โต๊ะปิกนิก (ลุกได้ในแผง XO)
    else if (me && me.pose && me.pose.kind === 'sit') { mode = 'stand'; label = 'ลุกขึ้น'; icon = 'arrow-left'; }
    else if (me && S.world && !me.moving) {
      let best = null;
      for (const q of S.world.seats || []) { const t = S.taken.get(q.id); if (t && t !== S.me) continue; const d = wd(me, q); if (d < (/^[ht]\d/.test(q.id) ? 0.9 : NEAR_SIT) && (!best || d < best.d)) best = { d, kind: 'sit', q }; }   // ในบ้าน/เต็นท์: ต้องเข้าไปข้างในก่อน
      for (const q of S.world.spots || []) { const busy = [...S.players.values()].some((o) => o.id !== S.me && o.pose && o.pose.at === q.id); if (busy) continue; const d = wd(me, q); if (d < NEAR_FISH && (!best || d < best.d - 0.3)) best = { d, kind: 'fish', q }; }
      if (S.world.shop) { const d = wd(me, S.world.shop); if (d < NEAR_SHOP && (!best || d < best.d)) best = { d, kind: 'shop', q: S.world.shop }; }   // ร้านเบ็ดในแมป
      const gw = S.world.garden;   // v1.41.5 (แพตช์เดิม) แปลงผัก + ร้านเมล็ดพืช
      if (gw && gw.seedShop) { const d = wd(me, gw.seedShop); if (d < NEAR_SHOP && (!best || d < best.d)) best = { d, kind: 'seeds', q: gw.seedShop }; }
      if (S.g3 && S.g3.inPool && S.g3.inPool(toX(me.x), toZ(me.y)) && (!best || best.d > 0.5)) best = { d: 0.5, kind: 'splash', q: null };   // v1.42.0 (แพตช์เดิม) ในแอ่งน้ำตก
      if (S.lan && lanSoon()) { const d0 = wd(me, S.lan.stall); if (d0 < NEAR_SHOP && (!best || d0 < best.d)) best = { d: d0, kind: 'lansoon', q: S.lan.stall }; }
      if (S.lan && lanOpen()) {   // v1.42.0 (แพตช์เดิม) ร้านโคมลอย · ปลายสะพาน
        const d1 = wd(me, S.lan.stall); if (d1 < NEAR_SHOP && (!best || d1 < best.d)) best = { d: d1, kind: 'lantern', q: S.lan.stall };
        const d2 = wd(me, S.lan.release); if (S.lanHold && d2 < 1.8 && (!best || d2 < best.d)) best = { d: d2, kind: 'release', q: S.lan.release };
      }
      const mgq = MG() && MG().nearest(me, wd);   // v1.42.0 (แพตช์เดิม) จุดมินิเกม: ปาหินแฉลบ · จับหิ่งห้อย · แข่งเรือกระดาษ
      if (mgq && (!best || mgq.d < best.d)) best = { d: mgq.d, kind: 'mg', mg: mgq.kind, q: mgq.q };
      if (gw && S.garden) for (const q of gw.plots || []) { const d = wd(me, q); if (d < NEAR_PLOT && (!best || d < best.d)) best = { d, kind: 'plot', q }; }
      if (best && best.kind === 'plot') {
        const st = plotState(best.q.id); S.near = best.q;
        if (!st || !st.seed) { mode = 'plant'; label = 'ปลูกผัก'; icon = 'sprout'; }
        else if (st.ready) { mode = 'harvest'; label = `เก็บ${seedTh(st.seed)}`; icon = 'shovel'; }
        else { const left = plotLeft(st); if (left > 0) { mode = 'gwait'; label = `รดน้ำได้ใน ${left} วิ`; icon = 'clock'; } else { mode = 'water'; label = `รดน้ำ (${Number(st.waters)}/${Number(st.need)})`; icon = 'droplet'; } }
      } else if (best && best.kind === 'mg') { const L = MG().label(best.mg); mode = 'mg'; S.mgKind = best.mg; S.near = best.q; label = L.label; icon = L.icon;   // v1.42.0 (แพตช์เดิม) มินิเกม
      } else if (best && best.kind === 'lantern') { mode = 'lantern'; S.near = best.q; label = !S.lan.left ? 'ปล่อยโคมครบแล้ว' : S.lanHold ? 'ถือโคมแล้ว — ไปปลายสะพาน' : 'รับโคมลอย'; icon = 'sparkles'; }
      else if (best && best.kind === 'lansoon') { mode = 'lansoon'; S.near = best.q; label = `ร้านโคมลอย · เปิด 17:00 (${lanLeftTxt()})`; icon = 'clock'; }
      else if (best && best.kind === 'release') { mode = 'release'; S.near = best.q; label = 'ปล่อยโคม'; icon = 'sparkles'; }
      else if (best && best.kind === 'splash') { mode = 'splash'; S.near = null; label = 'สาดน้ำ'; icon = 'droplet'; }
      else if (best) { mode = best.kind; S.near = best.q; label = best.kind === 'shop' ? 'ร้านเบ็ด' : best.kind === 'seeds' ? 'ร้านเมล็ดพืช' : best.kind === 'sit' ? seatLabel(best.q.id) : 'ตกปลา'; icon = best.kind === 'shop' ? 'shopping-bag' : best.kind === 'seeds' ? 'store' : best.kind === 'sit' ? 'coffee' : 'fish'; }
    }
    const stop = S.root.querySelector('#cl-stop');
    // v1.42.0 (แพตช์เดิม) นั่งที่โต๊ะ XO / เบาะในเต็นท์: ปุ่มกิจกรรมเป็นเกม → ปุ่ม "ลุกขึ้น" แยกให้เห็นตลอด (เดิมลุกได้เฉพาะในแผงเกม)
    const mgSeat = Boolean(me && me.pose && me.pose.kind === 'sit' && MG() && (MG().tableSeat(me.pose.at) || MG().cardSeat(me.pose.at)));
    if (stop) {
      stop.hidden = !((me && me.pose && me.pose.kind === 'fish' && !S.quiz) || mgSeat);
      const lb = mgSeat ? 'ลุกขึ้น' : 'เลิกตกปลา';
      if (stop.dataset.lb !== lb) { stop.dataset.lb = lb; stop.innerHTML = `${ICON(mgSeat ? 'arrow-left' : 'x', 'icon icon-sm')}<span>${lb}</span>`; }
    }
    const jy = S.root.querySelector('#cl-joy'); if (jy) jy.classList.toggle('locked', busy(me));
    const key = `${mode}|${label}`;
    if (key === S.actKey) return; S.actKey = key;
    btn.hidden = !mode; btn.dataset.mode = mode || '';
    btn.classList.toggle('bite', mode === 'reel' && S.bite);
    btn.classList.toggle('wait', mode === 'gwait');
    if (mode) btn.innerHTML = `${ICON(icon)}<span>${esc(label)}</span>${coarse() ? '' : '<kbd>E</kbd>'}`;
  }
  function doAction() {
    const btn = S.root.querySelector('#cl-act'); const me = S.players.get(S.me);
    if (!btn || btn.hidden || !me) return;
    const mode = btn.dataset.mode;
    if (mode === 'sit' && S.near) App().rtSend('calm:seat', { seat: S.near.id });
    else if (mode === 'fish' && S.near) App().rtSend('calm:fish', { spot: S.near.id });
    else if (mode === 'stand') standUp(me, true);
    else if (mode === 'mg' && S.mgKind && MG()) MG().open(S.mgKind);   // v1.42.0 (แพตช์เดิม) มินิเกม
    else if (mode === 'xo' && MG()) MG().open('xo');
    else if (mode === 'card' && MG()) MG().open('card');
    else if (mode === 'reel') { App().rtSend('calm:reel'); }
    else if (mode === 'shop') { if (S.gfxOpen) { S.gfxOpen = false; S.root.querySelector('#cl-gfx').hidden = true; } openBoard('rods', true); }
    else if (mode === 'seeds') openBoard('seeds', true);
    else if (mode === 'plant' && S.near) { S.plantPlot = S.near.id; openBoard('garden', true); }
    else if (mode === 'water' && S.near) { if (!S.waterAt || performance.now() - S.waterAt > 1200) { S.waterAt = performance.now(); App().rtSend('calm:water', { plot: S.near.id }); } }
    else if (mode === 'harvest' && S.near) App().rtSend('calm:harvest', { plot: S.near.id });
    else if (mode === 'lansoon') App().toast(`ร้านโคมลอยเปิดคืนนี้ 17:00–24:00 (${lanLeftTxt()}) · รับโคมฟรีคนละ 3 ดวง ตอบคำศัพท์ 1 ข้อ แล้วไปปล่อยที่ปลายสะพาน`, 'info');
    else if (mode === 'lantern') { if (!S.lan.left) App().toast('ปล่อยโคมครบแล้ว ขอบคุณที่มาร่วมลอยโคมนะ', 'info'); else if (S.lanHold) App().toast('มีโคมอยู่ในมือแล้ว — เดินไปปลายสะพานแล้วกด "ปล่อยโคม"', 'info'); else App().rtSend('calm:lan:take'); }
    else if (mode === 'release') lanWishes();
    else if (mode === 'splash') splashAct();
    else if (mode === 'gwait') App().toast('ดินยังชื้นอยู่ — รอให้ครบเวลาก่อนแล้วค่อยรดน้ำครั้งต่อไปนะ', 'info');
  }
  /** กำลังทำกิจกรรมอยู่ (ล็อกการเดิน/หัน) */
  function busy(p) { return Boolean(p && (S.quiz || S.lanUI || S.mgOpen || (p.pose && (p.pose.kind === 'fish' || p.pose.kind === 'sit')))); }   // v1.42.0 + เปิดมินิเกมอยู่
  /** เลิกกิจกรรมเอง (ปุ่ม/Esc) — ระหว่างทายศัพท์เลิกไม่ได้ (ตอบก่อน) */
  function stopFishing() {
    const me = S.players.get(S.me);
    if (!me || !me.pose || S.quiz) return;
    if (me.pose.kind === 'sit' && MG()) MG().close(false);   // ลุกจากโต๊ะ XO/เบาะเต็นท์ (กลางเกม = แพ้ — เซิร์ฟเวอร์ตัดสิน)
    standUp(me, true); S.actKey = '';
  }
  function standUp(me, send) {
    me.pose = null; S.bite = false; S.actKey = '';
    for (const [k, v] of S.taken) if (v === S.me) S.taken.delete(k);
    if (send) sendMove(me.x, me.y);
  }
  function setPose(p, pose, x, y) {
    for (const [k, v] of S.taken) if (v === p.id) S.taken.delete(k);
    p.pose = pose || null;
    if (pose) {
      if (x !== undefined) { p.x = x; p.y = y; p.gx = x; p.gy = y; }
      p.vx = 0; p.vz = 0; p.heading = pose.hd || 0; if (pose.kind === 'sit') S.taken.set(pose.at, p.id);
      if (p.id === S.me) { S.rest = true; }
    }
    if (p.id === S.me) { S.bite = false; S.actKey = ''; }
  }
  const ROD_TH = { 1: 'เบ็ดไม้ไผ่', 2: 'เบ็ดไฟเบอร์กลาส', 3: 'เบ็ดคาร์บอน', 4: 'เบ็ดทองคำ' };   // ชื่อตามระดับ (ตรงกับ config/calmFish.js RODS)
  const RARE = { common: ['ทั่วไป', '#8FA6B8'], uncommon: ['ไม่บ่อย', '#7BC88A'], rare: ['หายาก', '#6FA8F0'], epic: ['หายากมาก', '#B78AF0'], legendary: ['ตำนาน', '#F4C542'], junk: ['ขยะ', '#A08A72'] };
  // ภาพปลา: เซิร์ฟเวอร์บอกไฟล์ (img: <id>.webp ภาพ AI ที่ตรวจแล้ว / <id>.svg ภาพวาดเอง) · ไม่มี = svg
  const FISH_IMG = (f) => `/assets/fish/${encodeURIComponent((f && f.img) || `${f && f.id}.svg`)}?v=1.42.0`;   // ภาพประกอบวาดเอง (scripts/calm/fish-art.py)
  const fishImg = (f, cls = '', lazy = false) =>   // 10 ภาพเล็ก (~250 KB รวม) โหลดทันที — เงาดำในสมุดไม่ว่างตอนเลื่อน
    `<img class="${cls}" src="${FISH_IMG(f)}" alt="" width="160" height="100" decoding="async"${lazy ? ' loading="lazy"' : ''} draggable="false">`;
  function showCatch(f, main) {
    const el = S.root.querySelector('#cl-catch'); if (!el) return;
    const [rth, rc] = RARE[f.rarity] || RARE.common;
    const junk = f.rarity === 'junk';
    const m = main && main.gained > 0 ? `<em>+${Number(main.gained)} EXP เลเวลหลัก</em>` : main && main.capped ? '<em class="off">EXP เลเวลหลักจากการตกปลาวันนี้ครบแล้ว</em>' : '';
    el.innerHTML = `<div class="cl-catch-fish">${fishImg(f, '', false)}</div><div><b lang="en">${esc(f.en)}</b><span>${esc(f.th)} · <i style="color:${rc}">${esc(rth)}</i></span><small>${junk ? 'เก็บขยะขึ้นจากทะเลสาบ · ' : ''}+${Number(f.exp)} EXP จุดพักใจ · ${junk ? 'เก็บได้' : 'ตกได้'} ${Number(f.count)} ครั้ง</small>${m}</div>`;
    el.hidden = false; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(S.catchT); S.catchT = setTimeout(() => { el.hidden = true; }, 4200);
  }

  /* ---------- ปลาติดเบ็ด → ทายคำศัพท์ (คำตอบอยู่ที่เซิร์ฟเวอร์ · หน้าเว็บได้แค่โจทย์+ตัวเลือก) ---------- */
  const QZ_HEAD = { en2th: 'เลือกความหมายให้ถูก', th2en: 'เลือกคำอังกฤษให้ถูก', spell: 'เติมตัวอักษรให้ครบคำ', match: 'จับคู่คำกับความหมายให้ครบ', sent: 'เลือกคำที่เติมในประโยคได้', scramble: 'เรียงตัวอักษรให้เป็นคำ' };
  function showQuiz(q) {
    const el = S.root.querySelector('#cl-quiz'); if (!el) return;
    clearTimeout(S.quizT);   // การ์ดเฉลยของข้อก่อน (ถ้ายังค้าง) ไม่ปิดโจทย์ใหม่
    S.quiz = { key: q.key, type: q.kind || 'en2th', at: performance.now(), secs: q.secs || 15, sent: false, fill: [], pairs: [null, null, null], selL: null, q };
    S.keys.clear(); S.joy = null; S.actKey = '';
    const t = S.quiz.type; const en = t === 'en2th' || t === 'sent';
    const hk = q.scramble ? 'scramble' : t;
    const head = q.src === 'garden'
      ? `<div class="cl-quiz-head garden">${ICON('droplet', 'icon icon-sm')}<b>รดน้ำ${esc(q.crop || 'ต้นไม้')}: ${QZ_HEAD[hk] || QZ_HEAD.en2th} แล้วต้นไม้จะโตขึ้น</b>${Number(q.tier) > 1 ? `<small class="cl-quiz-rod">เมล็ดระดับ ${Number(q.tier)} · ${Number(q.secs)} วิ</small>` : ''}</div>`
      : `<div class="cl-quiz-head${q.big ? ' big' : ''}">${ICON('fish', 'icon icon-sm')}<b>${q.big ? 'ตัวใหญ่มาก! ดึงหนักมือ — ' : 'ปลาติดเบ็ด! '}${QZ_HEAD[hk] || QZ_HEAD.en2th} เพื่อดึงขึ้นมา</b>${Number(q.rod) > 1 ? `<small class="cl-quiz-rod">${esc(ROD_TH[q.rod] || '')} · ${Number(q.secs)} วิ</small>` : ''}</div>`;
    const meta = `${esc(q.posTh || '')}${q.cefr ? `${q.posTh ? ' · ' : ''}${esc(q.cefr)}` : ''}`;
    const bar = `<div class="cl-quiz-bar"><i style="animation-duration:${Number(S.quiz.secs)}s"></i></div>`;
    let body = '';
    if (t === 'spell') {
      body = `<div class="cl-quiz-q"><span class="cl-quiz-p cl-quiz-th">${esc(q.prompt)}</span><small>${meta}</small></div>${bar}
        <div class="cl-spell" lang="en" aria-live="polite">${[...q.pattern].map((c, i) => (c === '_' ? `<span class="cl-sl blank" data-cl-slot="${i}"></span>` : `<span class="cl-sl">${esc(c)}</span>`)).join('')}</div>
        <div class="cl-tiles">${q.tiles.map((c, i) => `<button type="button" class="cl-tile" data-cl-tile="${i}" lang="en">${esc(c)}</button>`).join('')}
          <button type="button" class="cl-tile undo" data-cl-undo aria-label="ลบตัวอักษรล่าสุด">${ICON('delete', 'icon icon-sm')}</button></div>`;
    } else if (t === 'match') {
      body = `<div class="cl-quiz-q"><small>แตะคำอังกฤษ แล้วแตะความหมายที่คู่กัน${meta ? ` · ${meta}` : ''}</small></div>${bar}
        <div class="cl-match"><div class="cl-mcol">${q.left.map((w, i) => `<button type="button" class="cl-mi" data-cl-ml="${i}" lang="en">${esc(w)}</button>`).join('')}</div>
        <div class="cl-mcol">${q.right.map((w, i) => `<button type="button" class="cl-mi" data-cl-mr="${i}">${esc(w)}</button>`).join('')}</div></div>`;
    } else {
      const sent = t === 'sent';   // เติมคำในประโยค: ประโยคอังกฤษ + ตัวเลือกอังกฤษ
      const prompt = sent ? esc(q.prompt).replace(/_{3,}/g, '<span class="cl-blank" aria-label="ช่องว่าง"></span>') : esc(q.prompt);
      body = `<div class="cl-quiz-q"><span class="cl-quiz-p${en ? '' : ' cl-quiz-th'}${sent ? ' sent' : ''}"${en ? ' lang="en"' : ''}>${prompt}</span><small>${meta}</small></div>${bar}
        <div class="cl-quiz-ops">${q.options.map((o, i) => `<button type="button" class="cl-quiz-op" data-cl-ans="${i}"${en && !sent ? '' : ' lang="en"'}><kbd>${i + 1}</kbd><span>${esc(o)}</span></button>`).join('')}</div>`;
    }
    el.className = `cl-quiz t-${t}`; el.innerHTML = head + body;
    el.classList.remove('done'); el.hidden = false;
    S.root.querySelector('#cl-catch').hidden = true;
    const b = el.querySelector('button'); if (b && !coarse()) b.focus({ preventScroll: true });
  }
  function sendAnswer(payload) {
    if (!S.quiz || S.quiz.sent) return;
    S.quiz.sent = true;
    const el = S.root.querySelector('#cl-quiz'); el.classList.add('done');
    el.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    App().rtSend('calm:answer', { key: S.quiz.key, ...payload });
    // คำตอบต้องได้ผลกลับภายใน 4 วิ — ไม่ได้ = การเชื่อมต่อตาย (เช่นพับแอป) → ต่อใหม่ แล้วเซิร์ฟเวอร์ส่งโจทย์เดิมให้ตอบอีกครั้ง
    clearTimeout(S.ansT); const sentAt = performance.now();
    S.ansT = setTimeout(() => {
      if (!S.open || !S.quiz || !S.quiz.sent) return;
      if ((S.lastMsgAt || 0) > sentAt) { join(); return; }   // ยังได้ข้อความอื่นอยู่ = เชื่อมต่อได้ → ขอสถานะห้องใหม่ (โจทย์ค้างจะถูกส่งมาอีกครั้ง)
      App().toast('คำตอบส่งไม่ถึง — กำลังเชื่อมต่อใหม่ แล้วตอบอีกครั้งได้เลย', 'info'); relink();
    }, 6000);
  }
  /** ตรวจว่าการเชื่อมต่อยังใช้ได้จริง (ส่ง ping ต้องได้ pong ใน 3 วิ) — ไม่ได้ = ทิ้งแล้วต่อใหม่ (ต่อแล้วเข้าห้องเองผ่าน onRt) */
  function relink() { if (App().rtKick) App().rtKick(); }
  function checkLink() {
    if (!S.open) return;
    if (!App().rtConnected) return;   // กำลังต่อใหม่อยู่แล้ว (แอปต่อเองแล้วเข้าห้องผ่าน onRt)
    clearTimeout(S.pongT); const at = performance.now();
    App().rtSend('calm:ping', { n: Date.now() % 1e6 });
    // 5 วิไม่มีข้อความใด ๆ จากเซิร์ฟเวอร์เลย (ไม่ใช่แค่ pong) = ตายจริง → ต่อใหม่ · เครื่องช้า/ข้อความมาช้าไม่ถูกตัดผิด
    S.pongT = setTimeout(() => { S.pongT = null; if (S.open && !((S.lastMsgAt || 0) > at)) relink(); }, 5000);
  }
  function answerQuiz(i) {
    if (!S.quiz || S.quiz.sent || (S.quiz.type !== 'en2th' && S.quiz.type !== 'th2en' && S.quiz.type !== 'sent')) return;
    S.quiz.choice = i;
    const b = S.root.querySelector(`#cl-quiz [data-cl-ans="${i}"]`); if (b) b.classList.add('picked');
    sendAnswer({ choice: i });
  }
  /** เติมคำ: แตะตัวอักษร → ลงช่องว่างถัดไป · ครบทุกช่อง = ส่ง */
  function spellTap(i) {
    const Q = S.quiz; if (!Q || Q.sent || Q.type !== 'spell') return;
    const el = S.root.querySelector('#cl-quiz'); const tile = el.querySelector(`[data-cl-tile="${i}"]`);
    if (!tile || tile.disabled) return;
    const slots = [...el.querySelectorAll('.cl-sl.blank')];
    const slot = slots[Q.fill.length]; if (!slot) return;
    Q.fill.push(i); tile.disabled = true; slot.textContent = Q.q.tiles[i]; slot.classList.add('on');
    if (Q.fill.length === slots.length) setTimeout(() => sendAnswer({ text: Q.fill.map((k) => Q.q.tiles[k]).join('') }), 250);
  }
  function spellUndo() {
    const Q = S.quiz; if (!Q || Q.sent || Q.type !== 'spell' || !Q.fill.length) return;
    const el = S.root.querySelector('#cl-quiz'); const k = Q.fill.pop();
    const slot = el.querySelectorAll('.cl-sl.blank')[Q.fill.length]; slot.textContent = ''; slot.classList.remove('on');
    el.querySelector(`[data-cl-tile="${k}"]`).disabled = false;
  }
  /** จับคู่: แตะซ้าย (คำอังกฤษ) แล้วแตะขวา (ความหมาย) · แตะคำที่จับแล้ว = ยกเลิกคู่นั้น · ครบ 3 คู่ = ส่ง */
  const PAIR_C = ['#5B8FD6', '#E59A3A', '#9A6BD6'];
  function matchTap(side, i) {
    const Q = S.quiz; if (!Q || Q.sent || Q.type !== 'match') return;
    const el = S.root.querySelector('#cl-quiz');
    if (side === 'l') {
      if (Q.pairs[i] !== null) { Q.pairs[i] = null; Q.selL = null; }
      else Q.selL = Q.selL === i ? null : i;
    } else {
      const owner = Q.pairs.indexOf(i);
      if (owner >= 0) Q.pairs[owner] = null;
      else if (Q.selL !== null) { Q.pairs[Q.selL] = i; Q.selL = null; }
    }
    el.querySelectorAll('[data-cl-ml]').forEach((b) => {
      const k = Number(b.dataset.clMl); const pr = Q.pairs[k];
      b.classList.toggle('sel', Q.selL === k); b.classList.toggle('paired', pr !== null); b.style.setProperty('--pc', pr !== null ? PAIR_C[k] : '');
    });
    el.querySelectorAll('[data-cl-mr]').forEach((b) => {
      const k = Number(b.dataset.clMr); const owner = Q.pairs.indexOf(k);
      b.classList.toggle('paired', owner >= 0); b.style.setProperty('--pc', owner >= 0 ? PAIR_C[owner] : '');
    });
    if (Q.pairs.every((v) => v !== null)) setTimeout(() => sendAnswer({ pairs: Q.pairs.slice() }), 300);
  }
  /** ผลทายศัพท์: เฉลยบนการ์ด ค้างไว้ให้อ่านก่อนปิด */
  function settleQuizUi(res) {
    const el = S.root.querySelector('#cl-quiz'); if (!el || el.hidden) { S.quiz = null; return 0; }
    el.classList.add('done');
    el.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    const qz = res.quiz; const Q = S.quiz;
    if (qz) {
      if (qz.type === 'spell') {
        el.querySelectorAll('.cl-spell .cl-sl').forEach((c, i) => { c.textContent = qz.text[i] || ''; });
        el.querySelector('.cl-spell').classList.add(res.ok ? 'right' : 'wrong-show');
      } else if (qz.type === 'match') {
        el.querySelectorAll('[data-cl-ml]').forEach((b) => {
          const k = Number(b.dataset.clMl); const good = Q && Q.pairs[k] === qz.pairs[k];
          b.classList.add(good ? 'right' : 'wrong');
        });
      } else {
        el.querySelectorAll('.cl-quiz-op').forEach((b) => {
          const i = Number(b.dataset.clAns);
          if (i === qz.answer) b.classList.add('right'); else if (Q && i === Q.choice) b.classList.add('wrong');
        });
      }
      const lead = res.ok ? 'ถูกต้อง!' : res.reason === 'quiz_time' ? 'หมดเวลา — ' : 'ยังไม่ถูก — ';
      const list = (qz.words || [{ word: qz.word, th: qz.th }]).map((w) => `<b lang="en">${esc(w.word)}</b> = ${esc(w.th)}`).join(' · ');
      el.insertAdjacentHTML('beforeend', `<p class="cl-quiz-ans">${lead}${list}</p>`);
    }
    S.quiz = null;
    clearTimeout(S.quizT); S.quizT = setTimeout(() => { el.hidden = true; }, res.ok ? 1100 : (qz && qz.type === 'match' ? 3800 : 2600));
    return res.ok ? 1100 : 0;
  }

  /** หน้าปลาในสมุดสะสม: ภาพใหญ่ · คำศัพท์ · ข้อมูลสั้น · ประโยคตัวอย่าง · ครั้งแรก/ล่าสุดที่ตกได้ */
  function dexPage(i) {
    const f = (S.dex || [])[i]; if (!f || !f.count) return;
    const [rth, rc] = RARE[f.rarity] || RARE.common;
    const d = (t) => (t ? new Date(t).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' }) : '–');
    const body = S.root.querySelector('#cl-board .cl-board-body');
    body.innerHTML = `<div class="cl-dex-page" style="--rc:${rc}">
      <button type="button" class="cl-dex-back" data-cl="dex-back">${ICON('arrow-left', 'icon icon-sm')} สมุดสะสม</button>
      <div class="cl-dex-big">${fishImg(f)}</div>
      <h3 lang="en">${esc(f.en)}</h3><p class="cl-dex-th">${esc(f.th)} · <i>${esc(rth)}</i></p>
      ${f.about ? `<p class="cl-dex-about">${esc(f.about)}</p>` : ''}
      ${f.example ? `<p class="cl-dex-ex" lang="en">“${esc(f.example)}”</p>` : ''}
      <dl class="cl-dex-stat"><div><dt>ตกได้</dt><dd>${Number(f.count)} ครั้ง</dd></div><div><dt>ครั้งแรก</dt><dd>${esc(d(f.firstAt))}</dd></div><div><dt>ล่าสุด</dt><dd>${esc(d(f.lastAt))}</dd></div></dl></div>`;
    body.scrollTop = 0;
  }

  /* ------------------------------------------------------------------ กระดานอันดับ + สมุดปลา ------------------------------------------------------------------ */
  // v1.41.5 (แพตช์เดิม) เปิดจากร้านในแมป/แปลงผัก (solo) = เห็นแค่หน้านั้น ไม่มีแท็บกระดานอันดับ · เปิดจากปุ่มถ้วยรางวัล = มีแท็บครบเหมือนเดิม
  //   solo ไม่ระบุ = คงโหมดเดิมของแผงที่เปิดอยู่ (เช่น ซื้อเบ็ดแล้วรีเฟรชหน้าร้าน)
  const SOLO = { rods: ['shopping-bag', 'ร้านเบ็ด'], seeds: ['store', 'ร้านเมล็ดพืช'], garden: ['sprout', 'แปลงผัก'] };
  async function openBoard(tab = 'level', solo = null) {
    const el = S.root.querySelector('#cl-board');
    if (solo === null) solo = Boolean(S.boardOpen && S.boardSolo);
    solo = Boolean(solo && SOLO[tab]); S.boardSolo = solo;
    el.classList.toggle('solo', solo);
    const [ic, title] = solo ? SOLO[tab] : ['trophy', 'กระดานอันดับจุดพักใจ'];
    el.querySelector('.cl-board-head b').innerHTML = `${ICON(ic, 'icon icon-sm')} ${esc(title)}`;
    el.setAttribute('aria-label', title);
    S.boardOpen = true; el.hidden = false;
    if (S.gfxOpen) { S.gfxOpen = false; S.root.querySelector('#cl-gfx').hidden = true; }
    el.querySelectorAll('[data-cl-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.clTab === tab)));
    const body = el.querySelector('.cl-board-body'); body.innerHTML = '<p class="cl-board-note">กำลังโหลด…</p>';
    const tok = (S.boardTok = (S.boardTok || 0) + 1);   // สลับแท็บเร็ว ๆ: ผลที่มาช้าของแท็บเก่าไม่ทับแท็บใหม่
    try {
      if (tab === 'dex') {
        const r = await App().api('/calm/me');
        if (tok !== S.boardTok) return;
        S.dex = r.fish || [];
        const isJunk = (f) => f.rarity === 'junk';
        const fish = S.dex.filter((f) => !isJunk(f)); const junk = S.dex.filter(isJunk);
        const gf = fish.filter((f) => f.count > 0).length; const gj = junk.filter((f) => f.count > 0).length;
        const card = (f) => {
          const i = S.dex.indexOf(f); const [rth, rc] = RARE[f.rarity] || RARE.common;
          return f.count
            ? `<li><button type="button" class="cl-dex-card" data-cl-dex="${i}" style="--rc:${rc}"><span class="cl-dex-ic">${fishImg(f)}</span><b lang="en">${esc(f.en)}</b><small>${esc(f.th)}</small><em>${esc(rth)} · ×${Number(f.count)}</em></button></li>`
            : `<li><div class="cl-dex-card locked" style="--rc:${rc}"><span class="cl-dex-ic">${fishImg(f)}</span><b>???</b><small>ยังไม่เคย${isJunk(f) ? 'เก็บได้' : 'ตกได้'}</small><em>${esc(rth)}</em>${Number(f.minRod) > 1 ? `<span class="cl-need-rod">${ICON('lock')} ต้องใช้${esc(ROD_TH[f.minRod] || 'เบ็ดที่ดีขึ้น')}</span>` : ''}</div></li>`;
        };
        const bar = (a, b) => `<span class="cl-book-bar"><i style="width:${b ? Math.round((a / b) * 100) : 0}%"></i></span>`;
        body.innerHTML = `<div class="cl-book-prog"><b>ปลาและสัตว์น้ำ ${gf}/${fish.length} ชนิด</b>${bar(gf, fish.length)}
          <small>${gf === fish.length && fish.length ? 'สะสมครบทุกชนิดแล้ว เก่งมาก!' : 'ตกปลาแล้วทายศัพท์ให้ถูกเพื่อเปิดหน้าใหม่ · ตัวหายากต้องตอบโจทย์ยาก และบางชนิดต้องใช้เบ็ดที่ดีขึ้น (ร้านเบ็ด) · ชื่ออังกฤษคือคำศัพท์ที่ได้ไปด้วย'}</small></div>
          <ul class="cl-dex">${fish.map(card).join('')}</ul>
          <div class="cl-book-prog cl-book-junk"><b>ขยะที่ช่วยเก็บ ${gj}/${junk.length} ชนิด</b>${bar(gj, junk.length)}<small>ทะเลสาบมีขยะมากกว่าปลา — เก็บขึ้นมาก็ได้ศัพท์และ EXP</small></div>
          <ul class="cl-dex">${junk.map(card).join('')}</ul>`;
        return;
      }
      if (tab === 'garden' || tab === 'seeds') {
        await loadGarden();
        if (tok !== S.boardTok) return;
        if (tab === 'garden') renderGarden(body); else renderSeeds(body);
        return;
      }
      if (tab === 'rods') {
        const r = await App().api('/calm/rods');
        if (tok !== S.boardTok) return;
        S.rods = r.rods || []; S.rodConfirm = null; renderRods(body, r.balance);
        return;
      }
      const r = await App().api(`/calm/leaderboard?by=${tab === 'fish' ? 'fish' : 'level'}`);
      if (tok !== S.boardTok) return;
      const unit = tab === 'fish' ? 'ตัว' : 'EXP';
      const row = (e) => `<li class="${e.isMe ? 'me' : ''}"><span class="cl-rk">${e.rank ? `#${Number(e.rank)}` : '–'}</span><span class="cl-rn"><b>${esc(e.name)}</b><small>${esc(e.title)} · Lv.${Number(e.level)}</small></span><span class="cl-rs">${Number(e.score).toLocaleString('th-TH')} ${unit}</span></li>`;
      body.innerHTML = (r.top || []).length ? `<ol class="cl-rank">${r.top.map(row).join('')}</ol>` : '<p class="cl-board-note">ยังไม่มีใครติดอันดับ — มาเป็นคนแรกกัน!</p>';
      if (r.me && !(r.top || []).some((e) => e.isMe)) body.insertAdjacentHTML('beforeend', `<ol class="cl-rank mine">${row(r.me)}</ol>`);
      body.insertAdjacentHTML('beforeend', `<p class="cl-board-note">${tab === 'fish' ? 'นับปลาทุกชนิดที่ตกได้ (ไม่นับรองเท้าเก่า)' : 'เรียงตาม EXP จุดพักใจทั้งหมด (เลเวลแยกจากเลเวลหลัก)'} · คะแนนเท่ากัน ใครถึงก่อนอยู่สูงกว่า</p>`);
    } catch (err) { if (tok === S.boardTok) body.innerHTML = `<p class="cl-board-note">${esc(err.message || 'โหลดไม่สำเร็จ')}</p>`; }
  }

  /* ------------------------------------------------------------------ v1.41.5 (แพตช์เดิม) แปลงผัก + ร้านเมล็ดพืช ------------------------------------------------------------------
     ข้อมูลจริงจากเซิร์ฟเวอร์ทั้งหมด (GET /calm/garden) · ปลูก/รดน้ำ/เก็บเกี่ยว ส่งทาง WebSocket (เซิร์ฟเวอร์ตรวจว่ายืนอยู่ที่แปลงจริง) */
  const seedInfo = (id) => (S.garden && (S.garden.shop || []).find((x) => x.id === id)) || null;
  const seedTh = (id) => { const s0 = seedInfo(id); return s0 ? s0.th : 'ผัก'; };
  const plotState = (id) => (S.garden && (S.garden.plots || []).find((x) => x.id === id)) || null;
  const plotLeft = (st) => Math.max(0, Math.ceil(((Number(st.waitMs) || 0) - (performance.now() - (st.at || 0))) / 1000));
  async function loadGarden() {
    const r = await App().api('/calm/garden');
    const at = performance.now(); (r.plots || []).forEach((x) => { x.at = at; });
    S.garden = r; S.actKey = '';
    if (S.g3 && S.g3.setGarden) S.g3.setGarden(r.plots, Object.fromEntries((r.shop || []).map((x) => [x.id, x])));
    return r;
  }
  /** อัปเดตบางแปลง (ผลจาก calm:garden / calm:waterres / calm:harvested) → ฉาก 3 มิติ + ปุ่ม + แผงที่เปิดอยู่ */
  function gardenUpdate(plots, seeds) {
    if (!S.garden) { loadGarden().catch(() => {}); return; }
    const at = performance.now();
    for (const p0 of plots || []) { if (!p0) continue; p0.at = at; const i = S.garden.plots.findIndex((x) => x.id === p0.id); if (i >= 0) S.garden.plots[i] = p0; }
    if (seeds) S.garden.seeds = seeds;
    if (S.g3 && S.g3.setGarden) S.g3.setGarden(S.garden.plots, Object.fromEntries((S.garden.shop || []).map((x) => [x.id, x])));
    S.actKey = '';
    const tab = S.boardOpen && S.root.querySelector('#cl-board [data-cl-tab][aria-selected="true"]');
    if (tab && tab.dataset.clTab === 'garden') renderGarden(S.root.querySelector('#cl-board .cl-board-body'));
  }
  /** ไอคอนผัก: ภาพสมจริงจากร้าน (img) หรือ SVG วาดจากสี/รูปทรง (ไม่ใช้อีโมจิ) */
  function cropIcon(sd, size = 44) {
    if (!sd) return '';
    // v1.41.6 (แพตช์เดิม) ภาพผักสมจริง (AI ตรวจแล้ว · พื้นหลังโปร่ง) · ไม่มีภาพ = ไอคอนวาดด้วยโค้ดด้านล่าง
    if (sd.img) return `<img class="cl-crop-ic" src="/assets/fish/${encodeURIComponent(sd.img)}?v=1.41.6" alt="" width="${size}" height="${size}" decoding="async" draggable="false">`;
    const C = esc(sd.color); const L = esc(sd.leaf);
    const body = {
      leafy: `<ellipse cx="22" cy="30" rx="15" ry="9" fill="${L}"/><ellipse cx="15" cy="23" rx="8" ry="11" fill="${C}" transform="rotate(-25 15 23)"/><ellipse cx="29" cy="23" rx="8" ry="11" fill="${C}" transform="rotate(25 29 23)"/><ellipse cx="22" cy="20" rx="7" ry="12" fill="${L}"/><path d="M22 34V14" stroke="#E9F5DC" stroke-width="1.4" opacity=".7"/>`,
      root: `<path d="M16 15 L28 15 L22 41 Z" fill="${C}"/><path d="M18 21h6M19 27h5M20 33h3" stroke="#B85E17" stroke-width="1.3"/><path d="M22 15 C18 8 14 6 12 4 M22 15 C22 8 22 5 22 2 M22 15 C26 8 30 6 32 4" stroke="${L}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
      fruit: sd.id === 'chili'
        ? `<path d="M14 14 C30 12 34 26 26 40 C25 30 20 22 14 18 Z" fill="${C}"/><path d="M14 14 C11 11 12 7 16 6" stroke="${L}" stroke-width="3" fill="none" stroke-linecap="round"/>`
        : `<circle cx="22" cy="26" r="13" fill="${C}"/><ellipse cx="17" cy="21" rx="3.5" ry="2.4" fill="#fff" opacity=".35"/><path d="M15 14 L22 17 L29 14 L25 19 L22 13 L19 19 Z" fill="${L}"/>`,
      tall: `<ellipse cx="22" cy="24" rx="8" ry="15" fill="${C}"/><path d="M18 14v20M22 11v26M26 14v20" stroke="#D9A21E" stroke-width="1.2"/><path d="M12 40 C12 26 16 18 22 12 C17 22 16 30 18 40 Z" fill="${L}"/><path d="M32 40 C32 26 28 18 22 12 C27 22 28 30 26 40 Z" fill="${L}"/>`,
      big: `<ellipse cx="22" cy="27" rx="17" ry="12" fill="${C}"/><path d="M13 18 C10 26 10 33 14 38 M22 15v24 M31 18 C34 26 34 33 30 38" stroke="#B9661C" stroke-width="1.5" fill="none"/><path d="M21 15 C21 10 23 7 26 5" stroke="#5E7A2E" stroke-width="3" fill="none" stroke-linecap="round"/>`,
      berry: `<path d="M22 40 C10 32 9 20 14 16 C18 13 26 13 30 16 C35 20 34 32 22 40 Z" fill="${C}"/><g fill="#FFE9A8">${[[17, 22], [22, 20], [27, 22], [19, 28], [25, 28], [22, 34]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="1" ry="1.5"/>`).join('')}</g><path d="M13 16 L22 11 L31 16 L26 18 L22 14 L18 18 Z" fill="${L}"/>`,
    }[sd.shape] || '';
    return `<svg class="cl-crop-ic" viewBox="0 0 44 44" width="${size}" height="${size}" aria-hidden="true">${body}</svg>`;
  }
  function plotCard(pl) {
    const sd = pl.seed ? seedInfo(pl.seed) : null;
    if (!sd) {
      return `<li class="cl-plot empty"><span class="cl-plot-n">แปลง ${pl.id + 1}</span><span class="cl-plot-ic">${ICON('sprout')}</span><b>แปลงว่าง</b><small>เดินไปที่แปลง แล้วกด "ปลูกผัก"</small></li>`;
    }
    const left = pl.ready ? 0 : plotLeft(pl);
    const stat = pl.ready ? '<em class="ok">พร้อมเก็บเกี่ยว</em>' : left > 0 ? `<em>รดน้ำได้ใน ${left} วิ</em>` : '<em class="go">รดน้ำได้แล้ว</em>';
    return `<li class="cl-plot${pl.ready ? ' ready' : ''}"><span class="cl-plot-n">แปลง ${pl.id + 1}</span>${cropIcon(sd, 40)}<b>${esc(sd.th)}</b>
      <span class="cl-book-bar" aria-label="รดน้ำแล้ว ${Number(pl.waters)} จาก ${Number(pl.need)} ครั้ง"><i style="width:${Math.round((pl.waters / pl.need) * 100)}%"></i></span><small>รดน้ำ ${Number(pl.waters)}/${Number(pl.need)}</small>${stat}</li>`;
  }
  function renderGarden(body) {
    const G = S.garden; if (!G || !body) return;
    const plant = S.plantPlot !== undefined && S.plantPlot !== null ? plotState(S.plantPlot) : null;
    let pick = '';
    if (plant && !plant.seed) {
      const own = (sd) => (sd.price === 0 || Number(G.seeds[sd.id] || 0) > 0 ? Infinity : 0);   // ซื้อครั้งเดียว ปลูกได้ไม่จำกัด
      pick = `<div class="cl-book-prog cl-plant-pick"><b>${ICON('sprout')} เลือกเมล็ดที่จะปลูกในแปลง ${S.plantPlot + 1}</b>
        <ul class="cl-seed-pick">${(G.shop || []).map((sd) => { const n = own(sd); return `<li><button type="button" class="cl-seed-btn" data-cl-plant="${esc(sd.id)}" ${n > 0 ? '' : 'disabled'}>${cropIcon(sd, 34)}<b>${esc(sd.th)}</b><small>${n === Infinity ? (sd.price === 0 ? 'ฟรี ไม่จำกัด' : 'ปลูกได้ไม่จำกัด') : 'ยังไม่มี'}</small></button></li>`; }).join('')}</ul>
        <small>เมล็ดที่ยังไม่มี ซื้อได้ที่ร้านเมล็ดพืชข้างแปลงผัก</small></div>`;
    }
    const got = (G.crops || []).filter((c) => c.count > 0).length;
    body.innerHTML = `${pick}<div class="cl-book-prog"><b>แปลงผักของฉัน</b><small>รดน้ำ 1 ครั้ง = ตอบคำถามภาษาอังกฤษ 1 ข้อ (หลายแบบ) · ตอบถูกต้นไม้โตขึ้น · รดครบแล้วเก็บเกี่ยวได้ EXP จุดพักใจ · ต้นไม้อยู่ในแปลงแม้ออกจากเกม</small></div>
      <ul class="cl-plots">${(G.plots || []).map(plotCard).join('')}</ul>
      <div class="cl-book-prog"><b>สมุดสะสมผัก ${got}/${(G.crops || []).length} ชนิด</b><span class="cl-book-bar"><i style="width:${(G.crops || []).length ? Math.round((got / G.crops.length) * 100) : 0}%"></i></span></div>
      <ul class="cl-dex">${(G.crops || []).map((c) => { const sd = seedInfo(c.id); return c.count
        ? `<li><button type="button" class="cl-dex-card" data-cl-crop="${esc(c.id)}" style="--rc:${esc(sd ? sd.color : '#7BC88A')}"><span class="cl-dex-ic">${cropIcon(sd, 56)}</span><b lang="en">${esc(c.en)}</b><small>${esc(c.th)}</small><em>เก็บได้ ×${Number(c.count)}</em></button></li>`
        : `<li><div class="cl-dex-card locked"><span class="cl-dex-ic">${cropIcon(sd, 56)}</span><b>${esc(c.th)}</b><small>ยังไม่เคยเก็บเกี่ยว</small></div></li>`; }).join('')}</ul>`;
  }
  function cropPage(id) {
    const c = ((S.garden && S.garden.crops) || []).find((x) => x.id === id); if (!c || !c.count) return;
    const sd = seedInfo(id); const d = (t) => (t ? new Date(t).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' }) : '–');
    const body = S.root.querySelector('#cl-board .cl-board-body');
    body.innerHTML = `<div class="cl-dex-page" style="--rc:${esc(sd ? sd.color : '#7BC88A')}">
      <button type="button" class="cl-dex-back" data-cl="garden-back">${ICON('arrow-left', 'icon icon-sm')} แปลงผัก</button>
      <div class="cl-dex-big">${cropIcon(sd, 120)}</div>
      <h3 lang="en">${esc(c.en)}</h3><p class="cl-dex-th">${esc(c.th)}</p>
      ${c.about ? `<p class="cl-dex-about">${esc(c.about)}</p>` : ''}${c.example ? `<p class="cl-dex-ex" lang="en">“${esc(c.example)}”</p>` : ''}
      <dl class="cl-dex-stat"><div><dt>เก็บได้</dt><dd>${Number(c.count)} ครั้ง</dd></div><div><dt>ครั้งแรก</dt><dd>${esc(d(c.firstAt))}</dd></div><div><dt>ล่าสุด</dt><dd>${esc(d(c.lastAt))}</dd></div></dl></div>`;
    body.scrollTop = 0;
  }
  /* ร้านเมล็ดพืช — ซื้อครั้งเดียว ปลูกได้ไม่จำกัด (เหมือนเบ็ด) · ราคาจากเซิร์ฟเวอร์ · กดซื้อแล้วกดยืนยันอีกครั้ง (กันเด็กกดพลาด) */
  function renderSeeds(body) {
    const G = S.garden; if (!G || !body) return;
    const fmt = (n) => Number(n).toLocaleString('th-TH');
    const card = (sd) => {
      const owned = sd.price === 0 || Number(G.seeds[sd.id] || 0) > 0;
      let btn;
      if (owned) btn = `<span class="cl-rod-btn on">${sd.price === 0 ? 'ฟรี ปลูกได้ไม่จำกัด' : `${ICON('check', 'icon icon-sm')} มีแล้ว ปลูกได้ไม่จำกัด`}</span>`;
      else if (S.seedConfirm === sd.id) btn = `<button type="button" class="cl-rod-btn buy sure" data-cl-seedbuy="${esc(sd.id)}">ยืนยันซื้อ ${fmt(sd.price)} Coin</button>`;
      else btn = `<button type="button" class="cl-rod-btn buy" data-cl-seedask="${esc(sd.id)}" ${G.balance < sd.price ? 'aria-disabled="true"' : ''}>${ICON('coins')} ${fmt(sd.price)}</button>`;
      return `<li class="cl-rod cl-seed${owned ? ' eq' : ''}" style="--tier:${Number(sd.tier)}">${cropIcon(sd, 52)}
        <div class="cl-rod-info"><b>${esc(sd.th)}</b><small lang="en">${esc(sd.en)} · ${sd.price ? `${fmt(sd.price)} Coin (ซื้อครั้งเดียว)` : 'ฟรี'}</small>
        <span class="cl-rod-desc">รดน้ำ ${Number(sd.waters)} ครั้ง (ห่างกัน ${Number(sd.cdSec)} วิ) · เก็บเกี่ยว +${Number(sd.harvestExp)} EXP จุดพักใจ</span>
        <span class="cl-rod-hard" aria-label="ความยากระดับ ${Number(sd.tier)} จาก 4"><span class="cl-stars">${'★'.repeat(Number(sd.tier))}<i>${'★'.repeat(4 - Number(sd.tier))}</i></span> โจทย์${['ง่าย', 'ปานกลาง', 'ยากขึ้น', 'ยาก'][Number(sd.tier) - 1] || ''}</span></div>${btn}</li>`;
    };
    body.innerHTML = `<div class="cl-book-prog cl-rod-head"><b>${ICON('coins')} <span data-coin-balance>${fmt(G.balance)}</span> Coin</b>
      <small>ซื้อเมล็ดแต่ละชนิดครั้งเดียว แล้วปลูกได้ไม่จำกัด · เมล็ดดีขึ้น = เก็บเกี่ยวได้ EXP มากขึ้น แต่โจทย์ตอนรดน้ำยากขึ้น · ผักบุ้งฟรี · ใช้ Coin จากการเรียนเท่านั้น (ไม่ใช้เงินจริง)</small></div>
      <ul class="cl-rods">${(G.shop || []).map(card).join('')}</ul><p class="cl-board-note" id="cl-seed-msg" role="status"></p>`;
  }
  async function seedAction(kind, id) {
    const body = S.root.querySelector('#cl-board .cl-board-body'); const msg = () => body.querySelector('#cl-seed-msg');
    const G = S.garden; const sd = seedInfo(id); if (!G || !sd) return;
    if (kind === 'ask') {
      if (G.balance < sd.price) { const m = msg(); if (m) m.textContent = `Coin ยังไม่พอ (มี ${G.balance.toLocaleString('th-TH')} · ต้องใช้ ${sd.price.toLocaleString('th-TH')}) — เรียน ทำภารกิจ และรักษาสตรีคเพื่อสะสม Coin`; return; }
      S.seedConfirm = id; renderSeeds(body); return;
    }
    if (S.seedBusy) return; S.seedBusy = true;
    try {
      const r = await App().api('/calm/seeds/buy', { method: 'POST', body: { seed: id } });
      document.querySelectorAll('[data-coin-balance]').forEach((n) => { n.textContent = Number(r.balance).toLocaleString('th-TH'); });
      S.seedConfirm = null;
      await loadGarden(); renderSeeds(body);
      const m = msg(); if (m) m.textContent = `ได้เมล็ด${sd.th}แล้ว — ปลูกได้ไม่จำกัด ไปที่แปลงผักแล้วกด "ปลูกผัก" ได้เลย`;
    } catch (err) { S.seedConfirm = null; renderSeeds(body); const m = msg(); if (m) m.textContent = err.message || 'ทำรายการไม่สำเร็จ'; }
    finally { S.seedBusy = false; }
  }
  function showHarvest(c) {
    const el = S.root.querySelector('#cl-catch'); if (!el) return;
    const sd = seedInfo(c.id);
    el.innerHTML = `<div class="cl-catch-fish cl-catch-crop">${cropIcon(sd, 88)}</div><div><b lang="en">${esc(c.en)}</b><span>${esc(c.th)} · <i style="color:#9ED46A">เก็บเกี่ยวแล้ว</i></span><small>+${Number(c.exp)} EXP จุดพักใจ · เก็บได้ ${Number(c.count)} ครั้ง</small></div>`;
    el.hidden = false; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(S.catchT); S.catchT = setTimeout(() => { el.hidden = true; }, 4200);
  }

  /* ร้านเบ็ด — ราคา/สิทธิ์มาจากเซิร์ฟเวอร์ทั้งหมด · ซื้อต้องกดยืนยันอีกครั้ง (กันเด็กกดพลาด) */
  function renderRods(body, balance) {
    S.rodBal = Number(balance) || 0;
    const fmt = (n) => Number(n).toLocaleString('th-TH');
    const card = (r) => {
      const unl = (r.unlocks || []).map((f) => `<span class="cl-rod-unl" title="${esc((RARE[f.rarity] || RARE.common)[0])}">${fishImg({ id: f.id, img: `${f.id}.webp` }, 'cl-rod-sil')}</span>`).join('');
      let btn;
      if (r.equipped) btn = `<button type="button" class="cl-rod-btn on" disabled>${ICON('check')} ใช้อยู่</button>`;
      else if (r.owned) btn = `<button type="button" class="cl-rod-btn" data-cl-rodeq="${esc(r.id)}">ใช้เบ็ดนี้</button>`;
      else if (S.rodConfirm === r.id) btn = `<button type="button" class="cl-rod-btn buy sure" data-cl-rodbuy="${esc(r.id)}">ยืนยันซื้อ ${fmt(r.price)} Coin</button>`;
      else btn = `<button type="button" class="cl-rod-btn buy" data-cl-rodask="${esc(r.id)}" ${S.rodBal < r.price ? 'aria-disabled="true"' : ''}>${ICON('coins')} ${fmt(r.price)}</button>`;
      return `<li class="cl-rod${r.equipped ? ' eq' : ''}" style="--tier:${Number(r.tier)}"><img class="cl-rod-img" src="/assets/fish/${encodeURIComponent(r.img)}?v=1.42.0" alt="" width="120" height="120">
        <div class="cl-rod-info"><b>${esc(r.th)}</b><small lang="en">${esc(r.en)} · ระดับ ${Number(r.tier)}</small>
        <span class="cl-rod-desc">${r.tier === 1 ? 'ตกปลาทั่วไปและเก็บขยะได้' : `ตกได้เพิ่ม ${Number((r.unlocks || []).length)} ชนิด`}</span>
        <span class="cl-rod-hard" aria-label="ความยากระดับ ${Number(r.tier)} จาก 4"><span class="cl-stars">${'★'.repeat(Number(r.tier))}<i>${'★'.repeat(4 - Number(r.tier))}</i></span>${r.hard ? ` ดึงภายใน ${(Number(r.hard.windowMs) / 1000).toFixed(1)} วิ${r.tier > 1 ? ` · โจทย์ยากขึ้น · EXP หลัก +${Number(r.hard.bonus)} · ใจสงบ ×${Number(r.hard.calmMul)}` : ''}` : ''}</span>${unl ? `<span class="cl-rod-unls">${unl}</span>` : ''}</div>${btn}</li>`;
    };
    body.innerHTML = `<div class="cl-book-prog cl-rod-head"><b>${ICON('coins')} <span data-coin-balance>${fmt(S.rodBal)}</span> Coin</b>
      <small>เบ็ดดีขึ้น = ตกสัตว์น้ำหายากที่เบ็ดถูกตกไม่ได้ · ซื้อครั้งเดียวใช้ได้ตลอด · ใช้ Coin จากการเรียนเท่านั้น (ไม่ใช้เงินจริง) · ขยะยังติดเบ็ดได้ทุกคัน</small></div>
      <ul class="cl-rods">${(S.rods || []).map(card).join('')}</ul><p class="cl-board-note" id="cl-rod-msg" role="status"></p>`;
  }
  async function rodAction(kind, id) {
    const body = S.root.querySelector('#cl-board .cl-board-body'); const msg = () => body.querySelector('#cl-rod-msg');
    if (kind === 'ask') {
      const r = (S.rods || []).find((x) => x.id === id); if (!r) return;
      if (S.rodBal < r.price) { const m = msg(); if (m) m.textContent = `Coin ยังไม่พอ (มี ${S.rodBal.toLocaleString('th-TH')} · ต้องใช้ ${r.price.toLocaleString('th-TH')}) — เรียน ทำภารกิจ และรักษาสตรีคเพื่อสะสม Coin`; return; }
      S.rodConfirm = id; renderRods(body, S.rodBal); return;
    }
    if (S.rodBusy) return; S.rodBusy = true;
    try {
      const r = await App().api(kind === 'buy' ? '/calm/rods/buy' : '/calm/rods/equip', { method: 'POST', body: { rod: id } });
      if (r && typeof r.balance === 'number') document.querySelectorAll('[data-coin-balance]').forEach((n) => { n.textContent = Number(r.balance).toLocaleString('th-TH'); });
      const rod = (S.rods || []).find((x) => x.id === id);
      await openBoard('rods');
      const m = msg(); if (m && rod) m.textContent = kind === 'buy' ? `ซื้อ${rod.th}แล้ว และใส่ให้ทันที — ลองไปตกปลาดูนะ` : `เปลี่ยนเป็น${rod.th}แล้ว (มีผลตอนเหวี่ยงเบ็ดครั้งถัดไป)`;
    } catch (err) { S.rodConfirm = null; renderRods(body, S.rodBal); const m = msg(); if (m) m.textContent = err.message || 'ทำรายการไม่สำเร็จ'; }
    finally { S.rodBusy = false; }
  }

  /* ------------------------------------------------------------------ เหตุการณ์ ------------------------------------------------------------------ */
  function onMessage(msg) {
    S.lastMsgAt = performance.now();   // ได้ข้อความจากเซิร์ฟเวอร์ = การเชื่อมต่อยังใช้ได้
    if (!S.open) return;
    if (msg.type.startsWith('calm:voice:')) { if (VO()) VO().onMessage(msg); return; }
    const now = performance.now();
    switch (msg.type) {
      case 'calm:state': {
        if (S.room && msg.room !== S.room && MG()) MG().reset();   // v1.42.0 (แพตช์เดิม) ย้ายห้องจากคำเชิญ → ปิดมินิเกมของห้องเดิม
        S.rate = msg.rate || null;
        S.joined = true; if (msg.serverNow) S.skew = Number(msg.serverNow) - Date.now(); S.me = msg.me; S.room = msg.room; S.bounds = msg.bounds; S.speed = msg.speed || 260; S.canChat = msg.canChat || { ok: true };
        S.world = msg.world || null; S.taken = new Map(Object.entries(msg.taken || {}).map(([k, v]) => [k, Number(v)]));
        if (S.g3 && S.world) S.g3.setWorld(S.world);
        lanInit(S.world && S.world.lantern);   // v1.42.0 (แพตช์เดิม) ลอยโคมคืนที่ 31
        for (const p of S.players.values()) { if (p.el) p.el.remove(); if (p.obj && S.g3) S.g3.removeChar(p.obj); }
        S.players.clear(); S.bite = false; S.actKey = ''; S.quiz = null; S.root.querySelector('#cl-quiz').hidden = true;
        (msg.players || []).forEach((d) => addPlayer(d, now));
        if (VO()) VO().onState(msg.players);
        const ol = S.root.querySelector('#cl-log-list'); ol.innerHTML = ''; S.chat = [];
        (msg.chat || []).forEach(addLog); S.root.querySelector('#cl-dot').hidden = true;
        setLevel(msg.calm); S.shownLevel = msg.calm && msg.calm.level; setSub(); chatState();
        loadLooks([...S.players.keys()]);
        if (S.world && S.world.garden) loadGarden().catch(() => {});   // แปลงผักของตัวเอง (ฉาก 3 มิติ + ปุ่มกิจกรรม)
        break;
      }
      case 'calm:enter': addPlayer(msg.player, now); if (VO()) VO().onEnter(msg.player); setSub(); loadLooks([msg.player.id]); break;
      case 'calm:leave': if (VO()) VO().onLeave(msg.id); removePlayer(msg.id); break;
      case 'calm:move': {
        S.seenMoveAt = performance.now();   // มีคนเดินอยู่ในห้อง = ภาพต้องลื่น (ไม่ลดเฟรมช่วงยืนนิ่ง)
        const p = S.players.get(msg.id); if (!p || msg.id === S.me) break;   // ตัวเองเดินในเครื่องแล้ว
        p.gx = msg.tx; p.gy = msg.ty; if (p.pose) setPose(p, null);
        if (p.emote === 'sit') p.emote = null;
        break;
      }
      case 'calm:pose': {
        const p = S.players.get(msg.id); if (p) setPose(p, msg.pose, msg.x, msg.y);
        if (p && msg.id === S.me) { S.actKey = ''; updateAction(p); if (MG()) MG().onPose(p); }   // ท่าของตัวเองเปลี่ยน → ล็อก/ปุ่มเลิกทันที (ไม่รอเฟรมถัดไป)
        break;
      }
      case 'calm:nibble': S.nibbleAt = performance.now(); if (navigator.vibrate) try { navigator.vibrate(15); } catch (_) { /* - */ } break;
      case 'calm:bite': S.bite = true; S.actKey = ''; if (navigator.vibrate) try { navigator.vibrate(60); } catch (_) { /* - */ } break;
      case 'calm:quiz': S.bite = false; showQuiz(msg); break;
      case 'calm:lan:q': lanQuiz(msg); break;
      case 'calm:lan:hold': lanClose(); S.lanHold = true; if (S.lan) S.lan.left = msg.left; lanHint(); S.actKey = '';
        if (msg.correct) App().toast(`ถูกต้อง! "${msg.word}" แปลว่า ${msg.meaning} — ได้รับโคมแล้ว เดินไปปลายสะพานแล้วกด "ปล่อยโคม"`, 'success'); break;
      case 'calm:lan:done': lanClose(); S.lanHold = false; if (S.lan) S.lan.left = msg.left; lanHint(); S.actKey = '';
        App().toast(`ปล่อยโคมแล้ว: "${msg.wish.en}" ${msg.left ? `· เหลืออีก ${msg.left} ดวง` : ''}`, 'success'); break;
      case 'calm:lantern': { lanAdd(msg.lantern); const p = S.players.get(msg.lantern.uid); if (p && msg.lantern.uid !== S.me) bubble(p, 'ปล่อยโคมแล้ว'); break; }
      case 'calm:garden': gardenUpdate(msg.plots, msg.seeds); if (msg.planted !== undefined && S.boardOpen) { S.boardOpen = false; S.root.querySelector('#cl-board').hidden = true; } break;
      case 'calm:waterres': {
        clearTimeout(S.ansT);
        const wait = settleQuizUi(msg);
        if (msg.plot) gardenUpdate([msg.plot]);
        if (msg.ok) {
          if (msg.main && msg.main.levelInfo && App().applyLevelInfo) App().applyLevelInfo(msg.main.levelInfo, msg.main.leveledUp);
          const st = msg.plot; const done = st && st.ready;
          setTimeout(() => App().toast(done ? `${seedTh(st.seed)}โตเต็มที่แล้ว! กดเก็บเกี่ยวได้เลย` : `รดน้ำแล้ว ต้นไม้โตขึ้น (${st ? `${Number(st.waters)}/${Number(st.need)}` : ''}) · +${Number(msg.calmGain) || 0} EXP จุดพักใจ${msg.main && msg.main.gained > 0 ? ` · +${Number(msg.main.gained)} EXP เลเวลหลัก` : ''}`, 'success'), wait);
        } else App().toast(`น้ำยังไม่ถึงราก — จำคำนี้ไว้ แล้วรดใหม่ได้ใน ${Number(msg.wrongSec) || 8} วิ`, 'info');
        break;
      }
      case 'calm:harvested': gardenUpdate(msg.plots); if (msg.crop) showHarvest(msg.crop); break;
      case 'calm:harvest': { const p = S.players.get(msg.id); if (p && msg.crop && msg.id !== S.me) bubble(p, `เก็บ ${msg.crop.en} ได้!`); break; }
      case 'calm:pong': clearTimeout(S.pongT); S.pongT = null; if (!msg.in) join(); break;   // เซิร์ฟเวอร์ไม่มีเราในห้องแล้ว → เข้าใหม่
      case 'calm:fishres': {
        clearTimeout(S.ansT);
        S.bite = false; S.actKey = '';
        const me = S.players.get(S.me);
        const wait = settleQuizUi(msg);
        if (msg.ok && msg.fish) {
          setTimeout(() => showCatch(msg.fish, msg.main), wait);
          if (msg.main && msg.main.levelInfo && App().applyLevelInfo) App().applyLevelInfo(msg.main.levelInfo, msg.main.leveledUp);
        } else if (msg.reason === 'quiz_wrong' || msg.reason === 'quiz_time') App().toast('ปลาหลุดไปแล้ว — จำคำนี้ไว้ แล้วลองตกใหม่นะ', 'info');
        else App().toast(msg.reason === 'early' ? 'ดึงเร็วไป ปลาแค่ตอดเฉย ๆ — รอให้ทุ่นจมจริงก่อนนะ' : 'ช้าไปนิด ปลาหลุดเบ็ดแล้ว — ลองใหม่นะ', 'info');
        if (me && me.pose && me.pose.kind === 'fish') { const spot = me.pose.at; setPose(me, null); S.near = (S.world.spots || []).find((q) => q.id === spot) || S.near; }
        break;
      }
      case 'calm:caught': { const p = S.players.get(msg.id); if (p && msg.fish && msg.id !== S.me) bubble(p, `ตกได้ ${msg.fish.en}!`); break; }   // ตัวเองเห็นการ์ดปลาแล้ว
      case 'calm:emote': { const p = S.players.get(msg.id); if (p) showEmote(p, msg.emote); break; }
      case 'calm:chat': { const m = msg.message; addLog(m); bubble(S.players.get(m.uid), m.text); break; }
      case 'calm:sent': if (msg.masked) App().toast('บางคำถูกปิดด้วย * ตามกติกาแชท', 'info'); if (msg.nyWish && App().nyWishGot) App().nyWishGot(msg.nyWish); break;
      case 'calm:rate': S.rate = msg; if (msg.calm) setLevel(msg.calm); break;   // v1.43.0 กติกา EXP ตามเวลา
      case 'calm:exp': {
        setLevel(msg.calm, true); if (msg.levelUp && S.shownLevel !== msg.calm.level) levelUp(msg.calm.level, msg.calm.title); S.shownLevel = msg.calm.level;
        const me = S.players.get(S.me); if (me && me.el) { me.calm = msg.calm.level; me.ct = msg.calm.title; me.el.querySelector('.cl-name i').textContent = msg.calm.title || ''; }
        break;
      }
      case 'calm:lvl': { const p = S.players.get(msg.id); if (p && p.el) { p.calm = msg.calm; p.ct = msg.ct; p.el.querySelector('.cl-name i').textContent = msg.ct || ''; } break; }
      case 'calm:note': App().toast(msg.message || '', 'info'); break;
      case 'calm:rejoin': if (S.joined) App().rtSend('calm:join'); break;
      case 'calm:error': if (VO() && /^(VOICE_|NOT_HEARD)/.test(msg.code || '') && VO().onError(msg)) break; if (MG()) MG().onError(msg); if (/^LAN_/.test(msg.code || '')) { lanClose(); if (msg.code === 'LAN_CLOSED' || msg.code === 'LAN_NO_LANTERN') { S.lanHold = false; lanHint(); } } App().toast(msg.message || 'ทำรายการไม่สำเร็จ', 'error'); break;
      default: if (typeof msg.type === 'string' && msg.type.startsWith('calm:mg:') && MG()) MG().onMsg(msg); break;   // v1.42.0 (แพตช์เดิม) มินิเกม
    }
  }

  function chatState() {
    const inp = S.root && S.root.querySelector('#cl-input'); if (!inp) return;
    inp.disabled = !S.canChat.ok;
    inp.placeholder = !S.canChat.ok ? 'ถูกปิดการแชทชั่วคราว — ยังเดินเล่นได้' : 'พิมพ์คุยกับทุกคน…';
  }

  async function openCard(id) {
    const p = S.players.get(id); if (!p) return;
    const card = S.root.querySelector('#cl-card');
    const mine = id === S.me;
    card.innerHTML = `<div class="cl-card-in"><button type="button" class="cl-iconbtn sm cl-card-x" data-cl="card-x" aria-label="ปิด">${ICON('x')}</button>
      <b class="cl-card-name">${esc(p.name)}</b><div class="cl-card-meta">${esc(p.ct || '')} · จุดพักใจ Lv.${esc(p.calm)} · เลเวลหลัก ${esc(p.level)}</div>
      ${mine ? '<p class="cl-card-note">นี่คือคุณ — เดินด้วยจอยสติ๊ก หรือ WASD บนคีย์บอร์ด</p>' : `<div class="cl-card-acts"><a class="btn btn-secondary btn-sm" href="#/user/${Number(id)}">${ICON('user', 'icon icon-sm')} ดูโปรไฟล์</a>
        <button type="button" class="btn btn-ghost btn-sm" data-cl-block="${Number(id)}">${ICON('ban', 'icon icon-sm')} บล็อก</button></div>
        ${VO() ? VO().cardHtml(Number(id)) : ''}<p class="cl-card-note">บล็อกแล้วจะไม่เห็นตัวละคร ข้อความ และไม่ได้ยินเสียงของกันและกัน · รายงานข้อความได้ที่ประวัติแชท</p>`}</div>`;
    card.hidden = false;
  }
  async function block(id) {
    const p = S.players.get(id);
    const ok = window.EQApp && await confirmBox(`บล็อก ${p ? p.name : 'ผู้เล่นนี้'}? จะไม่เห็นตัวละครและข้อความของกันและกัน (ยกเลิกได้ที่หน้าเพื่อน)`);
    if (!ok) return;
    try {
      await App().api(`/friends/block/${Number(id)}`, { method: 'POST' });
      App().toast('บล็อกแล้ว', 'success');
      removePlayer(id); S.root.querySelector('#cl-card').hidden = true;
      if (S.joined) App().rtSend('calm:join');   // ขอสถานะห้องใหม่ (กรองคนที่บล็อกออก)
    } catch (err) { App().toast(err.message || 'บล็อกไม่สำเร็จ', 'error'); }
  }
  /* v1.42.0 (แพตช์เดิม) ชวนเพื่อนในแชทโลกมาห้องนี้ — ยืนยันก่อน (ทุกคนในแชทโลกเห็น) · ข้อความคงที่จากเซิร์ฟเวอร์ ไม่มีข้อมูลส่วนตัว */
  let inviting = false;
  async function inviteWorld() {
    if (inviting) return;
    if (!S.joined || !S.room) { App().toast('รอเชื่อมต่อจุดพักใจสักครู่นะ', 'info'); return; }
    const ok = await confirmBox(`ส่งคำเชิญไปที่แชทโลก? ทุกคนในแชทโลกจะเห็นข้อความชวนมาจุดพักใจ ห้อง ${S.room} (ไม่มีข้อมูลส่วนตัว · ชวนได้ทุก 2 นาที)`);
    if (!ok) return;
    inviting = true;
    try {
      const r = await App().api('/calm/invite', { method: 'POST' });
      App().toast(`ส่งคำเชิญในแชทโลกแล้ว — เพื่อนกดการ์ดเพื่อมาห้อง ${r.room} ได้เลย`, 'success');
    } catch (err) { App().toast(err.message || 'ส่งคำเชิญไม่สำเร็จ', 'error'); }
    inviting = false;
  }
  /** มาจากการ์ดคำเชิญในแชทโลก → เข้าห้องที่ชวน (เปิดจุดพักใจอยู่แล้ว = ย้ายห้อง) */
  function joinRoom(n) {
    n = Number(n); if (!Number.isInteger(n) || n < 1) return;
    if (S.open && S.joined && App().rtConnected) { if (S.room === n) App().toast(`อยู่ห้อง ${n} อยู่แล้ว`, 'info'); else App().rtSend('calm:join', { room: n }); return; }
    window.EQCalmPref = { n, at: Date.now() };
  }
  function confirmBox(text) {
    return new Promise((resolve) => {
      const ov = document.createElement('div');
      ov.className = 'modal-overlay';
      ov.innerHTML = `<div class="modal-card" role="dialog" aria-modal="true" aria-label="ยืนยัน"><p>${esc(text)}</p><div class="modal-actions"><button type="button" class="btn btn-ghost" data-v="0">ยกเลิก</button><button type="button" class="btn btn-danger" data-v="1">ยืนยัน</button></div></div>`;
      document.body.appendChild(ov);
      ov.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b || e.target === ov) { ov.remove(); resolve(Boolean(b && b.dataset.v === '1')); } });
    });
  }
  function reportMsg(id) {
    const li = S.root.querySelector(`#cl-log-list li[data-id="${Number(id)}"]`); if (!li || li.querySelector('.cl-repform')) return;
    li.insertAdjacentHTML('beforeend', `<div class="cl-repform"><select aria-label="เหตุผล"><option value="harassment">ก่อกวน/ด่าทอ</option><option value="personal_info">ขอ/เปิดเผยข้อมูลส่วนตัว</option><option value="spam">สแปม</option><option value="violence">รุนแรง</option><option value="other">อื่น ๆ</option></select>
      <button type="button" class="btn btn-danger btn-sm" data-cl-report-send="${Number(id)}">ส่งรายงาน</button></div>`);
  }
  async function sendReport(id, btn) {
    const sel = btn.parentElement.querySelector('select');
    btn.disabled = true;
    try { await App().api('/calm/report', { method: 'POST', body: { messageId: Number(id), reason: sel.value } }); App().toast('ส่งรายงานแล้ว ผู้ดูแลจะตรวจสอบ', 'success'); btn.parentElement.remove(); }
    catch (err) { btn.disabled = false; App().toast(err.message || 'รายงานไม่สำเร็จ', 'error'); }
  }

  function bind() {
    const r = S.root;
    // #cl-root อยู่ถาวร (ออกจากโหมดแค่ล้างเนื้อหา) → ผูก click ครั้งเดียว · เดิมผูกซ้ำทุกครั้งที่เข้าใหม่ = กดหนึ่งครั้งทำงานสองรอบ
    //   (จับคู่: เลือกแล้วยกเลิกทันที · เติมคำ: ลงสองตัว) → "ออกแล้วเข้าใหม่ตอบคำถามไม่ได้"
    if (!r.dataset.clBound) r.dataset.clBound = '1', r.addEventListener('click', (e) => {
      const a = e.target.closest('[data-cl]');
      const k = a && a.dataset.cl;
      if (k === 'back') { App().navigateTo ? App().navigateTo('play') : (window.location.hash = '#/play'); return; }
      if (k === 'safety-ok') { r.querySelector('#cl-safety').hidden = true; try { localStorage.setItem('eq_calm_safety', '1'); } catch (_) { /* - */ } return; }
      if (k === 'emotes') { S.emoOpen = !S.emoOpen; r.querySelector('#cl-emotes').hidden = !S.emoOpen; a.setAttribute('aria-expanded', String(S.emoOpen)); return; }
      if (k === 'log') { S.logOpen = !S.logOpen; r.querySelector('#cl-log').hidden = !S.logOpen; r.querySelector('#cl-dot').hidden = true; r.querySelectorAll('[data-cl="log"]')[0].setAttribute('aria-expanded', String(S.logOpen)); return; }
      if (k === 'card-x') { r.querySelector('#cl-card').hidden = true; return; }
      if (k === 'invite') { inviteWorld(); return; }
      if (k === 'voice') { if (VO()) VO().toggle(); return; }   // v1.43.0 (แพตช์เดิม) คุยเสียง
      if (k === 'mic') { if (VO()) VO().micToggle(); return; }
      { const vm = e.target.closest('[data-cl-vmute]'); if (vm && VO()) { VO().toggleMute(vm.dataset.clVmute, vm); return; } }
      { const vr = e.target.closest('[data-cl-vrep]'); if (vr && VO()) { VO().reportForm(vr.dataset.clVrep, vr); return; } }
      { const vs = e.target.closest('[data-cl-vrep-send]'); if (vs && VO()) { VO().reportSend(vs.dataset.clVrepSend, vs); return; } }   // v1.42.0 (แพตช์เดิม) ชวนเพื่อนในแชทโลก
      if (k === 'board') { if (S.boardOpen) { S.boardOpen = false; r.querySelector('#cl-board').hidden = true; } else openBoard('level', false); return; }
      if (k === 'board-x') { S.boardOpen = false; S.plantPlot = null; r.querySelector('#cl-board').hidden = true; return; }
      if (k === 'hint-x') { r.querySelector('#cl-hint').hidden = true; try { localStorage.setItem('eq_calm_hint', '1'); } catch (_) { /* - */ } return; }
      const tb = e.target.closest('[data-cl-tab]'); if (tb) { S.plantPlot = null; openBoard(tb.dataset.clTab, false); return; }
      // v1.41.5 (แพตช์เดิม) แปลงผัก / ร้านเมล็ดพืช
      const gp = e.target.closest('[data-cl-plant]'); if (gp && !gp.disabled && S.plantPlot !== null && S.plantPlot !== undefined) { App().rtSend('calm:plant', { plot: S.plantPlot, seed: gp.dataset.clPlant }); S.plantPlot = null; return; }
      const cr = e.target.closest('[data-cl-crop]'); if (cr) { cropPage(cr.dataset.clCrop); return; }
      const sa = e.target.closest('[data-cl-seedask]'); if (sa) { seedAction('ask', sa.dataset.clSeedask); return; }
      const sb = e.target.closest('[data-cl-seedbuy]'); if (sb) { seedAction('buy', sb.dataset.clSeedbuy); return; }
      if (k === 'garden-back') { openBoard('garden'); return; }
      const dx = e.target.closest('[data-cl-dex]'); if (dx) { dexPage(Number(dx.dataset.clDex)); return; }
      const ra = e.target.closest('[data-cl-rodask]'); if (ra) { rodAction('ask', ra.dataset.clRodask); return; }
      const rb = e.target.closest('[data-cl-rodbuy]'); if (rb) { rodAction('buy', rb.dataset.clRodbuy); return; }
      const re = e.target.closest('[data-cl-rodeq]'); if (re) { rodAction('equip', re.dataset.clRodeq); return; }
      if (k === 'dex-back') { openBoard('dex'); return; }
      if (k === 'rods') { if (S.boardOpen) { S.boardOpen = false; r.querySelector('#cl-board').hidden = true; } else openBoard('rods', true); return; }
      if (k === 'gfx') { S.gfxOpen = !S.gfxOpen; r.querySelector('#cl-gfx').hidden = !S.gfxOpen; if (S.gfxOpen) { if (S.boardOpen) { S.boardOpen = false; r.querySelector('#cl-board').hidden = true; } renderMenu(); } return; }
      const mt = e.target.closest('[data-cl-mtab]'); if (mt) { S.menuTab = mt.dataset.clMtab; renderMenu(); return; }
      const us = e.target.closest('[data-cl-user]'); if (us) { S.gfxOpen = false; r.querySelector('#cl-gfx').hidden = true; openCard(Number(us.dataset.clUser)); return; }
      const gx = e.target.closest('[data-cl-gfxmode],[data-cl-gfxq],[data-cl-gfxseg],[data-cl-gfxstats],[data-cl-gfxfps]'); if (gx) { gfxAction(gx); return; }
      if (k === 'book') { if (S.boardOpen) { S.boardOpen = false; r.querySelector('#cl-board').hidden = true; } else openBoard('dex', false); return; }
      if (k === 'act') { doAction(); return; }
      if (k === 'stopfish') { stopFishing(); return; }
      const an = e.target.closest('[data-cl-ans]'); if (an) { answerQuiz(Number(an.dataset.clAns)); return; }
      const tl = e.target.closest('[data-cl-tile]'); if (tl) { spellTap(Number(tl.dataset.clTile)); return; }
      if (e.target.closest('[data-cl-undo]')) { spellUndo(); return; }
      const ml = e.target.closest('[data-cl-ml]'); if (ml) { matchTap('l', Number(ml.dataset.clMl)); return; }
      const mr = e.target.closest('[data-cl-mr]'); if (mr) { matchTap('r', Number(mr.dataset.clMr)); return; }
      if (k === 'jump') { jump(); return; }
      const em = e.target.closest('[data-cl-emote]');
      if (em) { const me = S.players.get(S.me); App().rtSend('calm:emote', { emote: em.dataset.clEmote }); if (me) showEmote(me, em.dataset.clEmote); S.emoOpen = false; r.querySelector('#cl-emotes').hidden = true; return; }
      const pl = e.target.closest('[data-cl-player]'); if (pl) { openCard(Number(pl.dataset.clPlayer)); return; }
      const bl = e.target.closest('[data-cl-block]'); if (bl) { block(Number(bl.dataset.clBlock)); return; }
      const rp = e.target.closest('[data-cl-report]'); if (rp) { reportMsg(rp.dataset.clReport); return; }
      const rs = e.target.closest('[data-cl-report-send]'); if (rs) { sendReport(rs.dataset.clReportSend, rs); return; }
      if (k === 'nav') { if (window.EQCalmNav) window.EQCalmNav.toggle(); return; }
      if (k === 'relax') { if (window.EQCalmRelax) window.EQCalmRelax.toggle(); return; }
      if (k === 'fwgaze') { const R = window.EQCalmRelax; if (R && R.gaze) { R.gaze(!R.gazing()); nyTick(); } return; }   // v1.43.0 ปุ่มบนป้ายพลุ: กล้องเงยดูฟ้า (ขยับตัวละคร = เลิก)
      if (k === 'rotl' || k === 'rotr') { if (S.g3) S.g3.cam.yaw += k === 'rotl' ? -Math.PI / 6 : Math.PI / 6; return; }
      if (k === 'tiltu' || k === 'tiltd') { if (S.g3 && S.g3.tilt) S.g3.tilt(k === 'tiltu' ? 0.09 : -0.09); return; }   // v1.43.0 (รอบ 7) ก้ม/เงยกล้อง (ข้างนอกและในบ้าน/เต็นท์)
      if (k === 'zin' || k === 'zout') { if (S.g3) S.g3.cam.zoom *= k === 'zin' ? 0.85 : 1.18; return; }
      // v1.41.4 (แพตช์เดิม) แตะพื้นไม่เดินแล้ว — เดินด้วยจอยสติ๊ก/WASD เท่านั้น
    });
    const inp = r.querySelector('#cl-input');
    r.querySelector('#cl-chat').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = inp.value.trim();
      if (!text) return;
      if (!App().rtConnected) { App().toast('ยังไม่ได้เชื่อมต่อ ลองใหม่อีกครั้ง', 'error'); return; }
      App().rtSend('calm:chat', { text, cid: `c${Date.now().toString(36)}` });
      inp.value = '';
    });
    // iOS: ปิดคีย์บอร์ดแล้วหน้าต้องกลับที่เดิม (ไม่ค้างเลื่อนขึ้น)
    inp.addEventListener('focus', () => { S.keys.clear(); S.joy = null; setTimeout(layout, 60); setTimeout(layout, 350); });
    inp.addEventListener('blur', () => { setTimeout(() => { window.scrollTo(0, 0); layout(); }, 60); setTimeout(layout, 400); });

    // ฉาก 3 มิติ: ลาก = หมุนกล้อง (ซ้าย-ขวา) / ก้ม-เงย · สองนิ้ว = ซูม · แตะ = ไม่เดิน (ใช้จอยสติ๊ก)
    const st = r.querySelector('#cl-stage');
    let drag = null; const touches = new Map(); let pinch = null;
    const skip = (t) => t.closest('button,.cl-safety,.cl-up,.cl-card,.cl-log,.cl-board,.cl-joy,.cl-ctl,.cl-hint,.cl-quiz,a,input,select');
    st.addEventListener('pointerdown', (e) => {
      if (!S.g3 || e.button > 0 || skip(e.target)) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) { const [p1, p2] = [...touches.values()]; pinch = { d: Math.hypot(p1.x - p2.x, p1.y - p2.y), z: S.g3.cam.zoom }; drag = null; return; }
      drag = { x: e.clientX, y: e.clientY, moved: false, yaw: S.g3.cam.yaw, pitch: S.g3.cam.pitch, tilt: S.g3.cam.tiltIn || 0, id: e.pointerId };
    });
    st.addEventListener('pointermove', (e) => {
      if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && touches.size === 2) { const [p1, p2] = [...touches.values()]; const d = Math.hypot(p1.x - p2.x, p1.y - p2.y); S.g3.cam.zoom = pinch.z * (pinch.d / Math.max(20, d)); return; }
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x; const dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 8) { drag.moved = true; try { st.setPointerCapture(e.pointerId); } catch (_) { /* - */ } }
      if (drag.moved) { S.g3.cam.yaw = drag.yaw - dx * 0.007; if (S.g3.insideNow && S.g3.insideNow()) S.g3.cam.tiltIn = drag.tilt + dy * 0.004; else S.g3.cam.pitch = drag.pitch + dy * 0.004; }
    });
    const up = (e) => {
      touches.delete(e.pointerId); if (touches.size < 2) pinch = null;
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag; drag = null;
      if (d.moved || !S.g3 || e.type === 'pointercancel') return;
      r.querySelector('#cl-card').hidden = true;   // แตะฉาก = ปิดการ์ด (ไม่เดิน — บังคับด้วยจอยสติ๊กเท่านั้น)
    };
    st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
    st.addEventListener('wheel', (e) => { if (!S.g3) return; e.preventDefault(); S.g3.cam.zoom *= Math.exp(e.deltaY * 0.0012); }, { passive: false });

    // จอยสติ๊ก (มุมซ้ายล่าง): ลากจากกลางวง → ทิศ/ความแรง · ปล่อย = หยุด
    const joy = r.querySelector('#cl-joy'); const knob = joy.querySelector('i');
    let jid = null; let jc = null;
    const JR = 46;
    const jset = (e) => {
      let dx = e.clientX - jc.x; let dy = e.clientY - jc.y; const m = Math.hypot(dx, dy);
      if (m > JR) { dx = (dx / m) * JR; dy = (dy / m) * JR; }
      knob.style.transform = `translate(${dx.toFixed(0)}px, ${dy.toFixed(0)}px)`;
      const n = Math.min(1, m / JR); const dead = n < 0.12;
      S.joy = dead ? null : { x: dx / JR, y: -dy / JR };
    };
    joy.addEventListener('pointerdown', (e) => {
      e.preventDefault(); jid = e.pointerId; try { joy.setPointerCapture(jid); } catch (_) { /* - */ }
      const rc = joy.getBoundingClientRect(); jc = { x: rc.left + rc.width / 2, y: rc.top + rc.height / 2 };
      joy.classList.add('on'); jset(e);
    });
    joy.addEventListener('pointermove', (e) => { if (e.pointerId === jid) jset(e); });
    const jend = (e) => { if (e.pointerId !== jid) return; jid = null; S.joy = null; knob.style.transform = ''; joy.classList.remove('on'); };
    joy.addEventListener('pointerup', jend); joy.addEventListener('pointercancel', jend); joy.addEventListener('lostpointercapture', jend);
  }
  /** แป้นพิมพ์ทั้งหน้า (ยกเว้นตอนพิมพ์ในช่องแชท/ฟอร์ม) */
  const KEYS = ['w', 'a', 's', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ',', '.'];
  function onKey(e) {
    if (!S.open) return;
    S.activeAt = performance.now();
    const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (document.querySelector('.modal-overlay')) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (S.mgOpen && MG() && MG().onKey(e, k)) { S.keys.delete(k); return; }
    if (!S.quiz && !S.lanUI && VO() && VO().onKey(e)) { e.preventDefault(); return; }   // v1.43.0 V = เปิด/ปิดไมค์   // v1.42.0 (แพตช์เดิม) มินิเกมใช้แป้นเอง (เรือ: A/D · หิน: Space)
    if (e.type === 'keyup') { S.keys.delete(k); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (S.quiz && S.quiz.type === 'spell' && !e.repeat) {   // เติมคำ: พิมพ์ตัวอักษรบนแป้น = แตะไทล์ตัวนั้น · Backspace = ลบ
      if (k === 'Backspace') { e.preventDefault(); spellUndo(); return; }
      if (/^[a-z]$/.test(k)) { e.preventDefault(); const i = S.quiz.q.tiles.findIndex((c, n) => c === k && !S.root.querySelector(`[data-cl-tile="${n}"]`).disabled); if (i >= 0) spellTap(i); return; }
    }
    if (S.quiz && /^[1-6]$/.test(k)) { e.preventDefault(); answerQuiz(Number(k) - 1); return; }
    if (S.lanUI) {   // v1.42.0 (แพตช์เดิม) แผงลอยโคม: 1–4 ตอบ · Esc ปิด · ไม่เดินระหว่างเปิดแผง
      if (S.lanUI === 'quiz' && /^[1-4]$/.test(k)) { e.preventDefault(); const b = S.root.querySelector(`[data-lan-ans="${Number(k) - 1}"]`); if (b) b.click(); return; }
      if (k === 'Escape' && !e.repeat) { lanClose(); return; }
      if (KEYS.includes(k)) return;
    }
    if (S.quiz && KEYS.includes(k)) return;
    if (KEYS.includes(k)) { e.preventDefault(); S.keys.add(k); return; }
    if (k === ' ' && !e.repeat) { e.preventDefault(); jump(); return; }
    if ((k === 'e' || k === 'f') && !e.repeat) { e.preventDefault(); doAction(); return; }
    if (k === 'Escape' && !e.repeat) { stopFishing(); return; }
    if (k === 'Enter' && !e.repeat) { e.preventDefault(); S.root.querySelector('#cl-input').focus(); return; }
    if ((k === 'i' || k === 'o') && S.g3) { S.g3.cam.zoom *= k === 'i' ? 0.9 : 1.1; }
    if ((k === 'PageUp' || k === 'PageDown') && S.g3 && S.g3.tilt) { e.preventDefault(); S.g3.tilt(k === 'PageUp' ? 0.07 : -0.07); }   // v1.43.0 (รอบ 7) ก้ม/เงยกล้องด้วยแป้น
  }
  function onBlurWin() { S.keys.clear(); S.joy = null; }
  /** v1.42.0 (แพตช์เดิม) สาดน้ำ: ก้มวักน้ำ (ตัวยุบลงเล็กน้อย) แล้วน้ำพุ่งโค้งไปข้างหน้าตามทิศที่หัน — เดิมใช้ท่ากระโดด (ตัวลอยขึ้นจากน้ำ ดูแปลก) */
  const SPLASH_MS = 650;
  function splashFx(p) {
    p.splashAt = performance.now();
    if (S.g3 && S.g3.splashThrow && S.g3.inPool && S.g3.inPool(toX(p.x), toZ(p.y))) setTimeout(() => { if (S.g3) S.g3.splashThrow(toX(p.x), toZ(p.y), p.heading || 0); }, reduce() ? 0 : 260);
  }
  function splashAct() {
    const me = S.players.get(S.me); if (!me) return;
    const now = performance.now();
    if (me.splashAt && now - me.splashAt < SPLASH_MS) return;
    if (busy(me)) return;
    App().rtSend('calm:emote', { emote: 'splash' }); splashFx(me);
  }
  function jump() {
    const me = S.players.get(S.me); if (!me) return;
    const now = performance.now();
    if (me.jumpAt && now - me.jumpAt < JUMP_MS) return;
    if (busy(me)) return;   // นั่ง/ตกปลาอยู่: กระโดดไม่ได้ (ลุกด้วยปุ่ม "ลุกขึ้น")
    me.jumpAt = now; App().rtSend('calm:emote', { emote: 'jump' });
    if (S.g3 && S.g3.inPool && S.g3.inPool(toX(me.x), toZ(me.y))) S.g3.splash(toX(me.x), toZ(me.y), 0.8);
  }

  /* ------------------------------------------------------------------ เปิด/ปิด ------------------------------------------------------------------ */
  /** ฉาก 3 มิติ (calm3d.js) — สร้างไม่ได้ (ไม่มี WebGL/โหลดไม่ได้) = ใช้ฉาก 2 มิติเดิมต่อ */
  async function init3d() {
    if (!window.EQCalm3D || S.g3 || S.g3Busy) return;
    S.g3Busy = true;
    const st = S.root.querySelector('#cl-stage');
    let g = null;
    try { g = await window.EQCalm3D.create(st); } catch (_) { g = null; }
    S.g3Busy = false;
    if (!g) return;
    if (!S.open) { g.dispose(); return; }
    S.g3 = g; if (g.setDayTime) g.setDayTime(bkkHour());
    if (window.EQCalmRelax) { window.EQCalmRelax.init(S.root, g); window.EQCalmRelax.resume(); }   // v1.43.0 กิจกรรมผ่อนคลาย
    applyQuality(S.gfx.mode === 'auto' ? (S.qAuto || S.gfx.qa || AUTO_START) : S.gfx.q);
    st.classList.add('is-3d');
    S.root.querySelector('#cl-world').hidden = true; S.root.querySelector('#cl-ov').hidden = false; S.root.querySelector('#cl-rot').hidden = false;
    if (S.world) g.setWorld(S.world);
    const ov = S.root.querySelector('#cl-ov'); ov.appendChild(S.root.querySelector('#cl-tap'));
    for (const p of S.players.values()) {
      if (p.el) ov.appendChild(p.el);
      if (!p.obj) p.obj = g.addChar(p.id === S.me);
      if (!p.frames && (SP.failed || (p.key && SP.cache.get(p.key) === null))) p.frames = [flatUrl(p.id)];
    }
    layout();
  }
  function join() {
    if (!S.open || !App().rtConnected) return;
    const pf = window.EQCalmPref; const pref = pf && Date.now() - pf.at < 5 * 60 * 1000 ? pf.n : 0;
    window.EQCalmPref = null;
    App().rtSend('calm:join', pref ? { room: pref } : {});
  }
  function onVis() {
    if (S.open && App().rtConnected) App().rtSend('calm:vis', { visible: !document.hidden });
    if (S.open && !document.hidden) checkLink();   // กลับมาจากพับแอป/ล็อกจอ: socket อาจตายไปแล้วโดยหน้าเว็บไม่รู้
  }
  function onPageShow() { if (S.open) checkLink(); }
  function onRt(e) { if (S.open && e.detail && e.detail.connected) join(); }
  function onResize() { layout(); }
  function onVV() { if (S.open) { if (S.fixed && window.scrollY) window.scrollTo(0, 0); layout(); } }
  // จอเมาส์: โฟกัสช่องแชทแล้วเบราว์เซอร์เลื่อนหน้า (แม้ล็อก overflow) → ดึงกลับ · จอสัมผัสใช้ visualViewport (onVV)
  function onScroll() { if (S.open && !S.fixed && window.scrollY) window.scrollTo(0, 0); }
  /* ---------- v1.42.0 คืนข้ามปี: นาฬิกานับถอยหลัง + พลุ (ดูอย่างเดียว · ไม่มีรางวัล) ----------
     เวลาทั้งหมดจากเซิร์ฟเวอร์ (/api/events/newyear-2027 → serverNow, countdownFrom/To, shows) — เวลาในเครื่องผู้เล่นไม่มีผล
     ทุกคนเห็นพลุชุดเดียวกันพร้อมกัน เพราะลวดลายคำนวณจาก "วินาทีนับจากเริ่มการแสดง" ล้วน ๆ */
  /* ---------- v1.42.0 (แพตช์เดิม) ลอยโคมคืนที่ 31 ธ.ค. (services/calm/lantern.js) ----------
     ร้านโคมเปิดตามเวลาเซิร์ฟเวอร์ (17:00–24:00 คืน 31 ธ.ค.) — เลยเที่ยงคืน ร้านหายจากแมป · ตอบคำศัพท์ 1 ข้อ → ถือโคม → ปลายสะพาน → เลือกคำอธิษฐาน → ปล่อย */
  function lanInit(info) {
    S.lan = info ? { ...info, fromMs: Date.parse(info.from), toMs: Date.parse(info.to) } : null; S.lanHold = false; S.lanUI = null;
    if (S.lan) for (const l of S.lan.lanterns || []) lanAdd(l);
    lanHint();
  }
  const lanOpen = () => Boolean(S.lan) && nyNow() >= S.lan.fromMs && nyNow() < S.lan.toMs;
  // v1.43.0 (รอบ 8) ก่อนเปิด (วันเดียวกันตั้งแต่ 00:00 จนถึง 17:00): ร้านตั้งรออยู่ในแมป มีป้าย "เปิด 17:00" — เดิมร้านหายจนถึงเวลาเปิด ผู้เล่นหาไม่เจอ
  const lanSoon = () => Boolean(S.lan) && nyNow() >= S.lan.fromMs - 17 * 3600000 && nyNow() < S.lan.fromMs;
  const lanLeftTxt = () => { const L = Math.max(0, S.lan.fromMs - nyNow()); const h = Math.floor(L / 3600000); const m = Math.floor((L % 3600000) / 60000); return h ? `อีก ${h} ชม. ${m} นาที` : `อีก ${m} นาที`; };
  function lanAdd(l) { if (S.g3 && S.g3.addSkyLantern && S.lan) S.g3.addSkyLantern(l, toX(S.lan.release.x), toZ(S.lan.release.y)); }
  function lanHint() {
    const el = S.root && S.root.querySelector('#cl-lanhint'); if (!el) return;
    el.hidden = !S.lanHold;
    if (S.lanHold) el.innerHTML = `${ICON('sparkles', 'icon icon-sm')}<span>ถือโคมอยู่ — เดินไปปลายสะพาน แล้วกด "ปล่อยโคม"</span>`;
    placeHud();
  }
  /** ป้ายปีใหม่/ถือโคม อยู่ใต้กล่องคำเตือนแชท (ไม่บังข้อความเตือน) · ปิดคำเตือนแล้วขึ้นไปบนสุด */
  function placeHud() {
    if (!S.root) return;
    const sf = S.root.querySelector('#cl-safety'); const ny = S.root.querySelector('#cl-ny'); const lh = S.root.querySelector('#cl-lanhint');
    let top = sf && !sf.hidden && sf.offsetParent ? sf.offsetTop + sf.offsetHeight + 8 : 10;
    if (ny) { ny.style.top = `${top}px`; if (!ny.hidden) top += ny.offsetHeight + 6; }
    if (lh) lh.style.top = `${top}px`;
  }
  function lanClose() { clearTimeout(S.lanT); S.lanUI = null; const el = S.root && S.root.querySelector('#cl-lan'); if (el) el.hidden = true; S.actKey = ''; }
  function lanQuiz(q) {
    const el = S.root.querySelector('#cl-lan'); if (!el) return;
    S.keys.clear(); S.joy = null; S.lanUI = 'quiz'; S.actKey = '';
    el.innerHTML = `<div class="cl-quiz-head lan">${ICON('sparkles', 'icon icon-sm')}<b>รับโคมลอย: คำนี้แปลว่าอะไร?</b><button type="button" class="cl-lan-x" data-lan-x aria-label="ปิด">${ICON('x', 'icon icon-sm')}</button></div>
      ${q.wrong ? `<p class="cl-lan-was">ยังไม่ใช่ — <b lang="en">${esc(q.was)}</b> แปลว่า ${esc(q.meaning)} · ลองข้อใหม่นะ</p>` : ''}
      <div class="cl-quiz-q"><span class="cl-quiz-p" lang="en">${esc(q.en)}</span><small>คำศัพท์ปีใหม่</small></div>
      <div class="cl-quiz-bar"><i style="animation-duration:${Number(q.secs) || 30}s"></i></div>
      <div class="cl-quiz-ops">${q.choices.map((c, i) => `<button type="button" class="cl-quiz-op" data-lan-ans="${i}"><kbd>${i + 1}</kbd><span>${esc(c)}</span></button>`).join('')}</div>`;
    el.hidden = false;
    clearTimeout(S.lanT); S.lanT = setTimeout(() => { if (S.lanUI === 'quiz') App().rtSend('calm:lan:ans', { i: -1 }); }, ((Number(q.secs) || 30) + 1) * 1000);   // หมดเวลา = ข้อใหม่
  }
  function lanWishes() {
    const el = S.root.querySelector('#cl-lan'); if (!el || !S.lan) return;
    S.keys.clear(); S.joy = null; S.lanUI = 'wish'; S.actKey = '';
    el.innerHTML = `<div class="cl-quiz-head lan">${ICON('sparkles', 'icon icon-sm')}<b>เลือกคำอธิษฐานแล้วปล่อยโคม</b><button type="button" class="cl-lan-x" data-lan-x aria-label="ปิด">${ICON('x', 'icon icon-sm')}</button></div>
      <ul class="cl-wishes">${S.lan.wishes.map((w) => `<li><button type="button" class="cl-wish" data-lan-wish="${esc(w.id)}"><b lang="en">${esc(w.en)}</b><small>${esc(w.th)}</small></button></li>`).join('')}</ul>`;
    el.hidden = false;
  }
  function lanClick(e) {
    const b = e.target.closest('[data-lan-ans],[data-lan-wish],[data-lan-x]'); if (!b) return;
    if (b.hasAttribute('data-lan-x')) { lanClose(); return; }
    if (b.dataset.lanAns !== undefined) { if (S.lanUI !== 'quiz') return; S.lanUI = 'sent'; b.classList.add('picked'); App().rtSend('calm:lan:ans', { i: Number(b.dataset.lanAns) }); return; }
    if (b.dataset.lanWish && S.lanUI === 'wish') { S.lanUI = 'sent'; App().rtSend('calm:lan:release', { wish: b.dataset.lanWish }); }
  }

  function nyLoad() {
    S.ny = null;
    App().api('/events/newyear-2027').then((r) => {
      if (!r || !r.lanterns || r.status === 'ended') return;
      S.ny = { skew: new Date(r.serverNow).getTime() - Date.now(), from: r.countdownFrom ? Date.parse(r.countdownFrom) : null, to: r.countdownTo ? Date.parse(r.countdownTo) : null,
        shows: (r.shows || []).map((x) => ({ a: Date.parse(x.start), b: Date.parse(x.start) + x.minutes * 60000 })) };
      nyTick();
    }).catch(() => {});
  }
  const nyNow = () => Date.now() + (S.ny ? S.ny.skew : (S.skew || 0));
  /** ชั่วโมงเวลาไทย (ทศนิยม) จากนาฬิกาเซิร์ฟเวอร์ */
  const bkkHour = () => (((nyNow() / 3600000) + 7) % 24 + 24) % 24;
  function nyShow() {
    const t = nyNow();
    const sh = S.ny && S.ny.shows.find((x) => t >= x.a && t < x.b);
    return sh ? { t: (t - sh.a) / 1000, left: sh.b - t, first: sh === S.ny.shows[0] } : null;
  }
  function nyTick() {
    const el = S.root && S.root.querySelector('#cl-ny'); if (!el || !S.ny) return;
    const t = nyNow(); const sh = nyShow();
    let html = '';
    if (sh) {
      const L = sh.left; const lt = L >= 3600000 ? `${Math.floor(L / 3600000)} ชม. ${Math.floor((L % 3600000) / 60000)} นาที` : `${Math.ceil(L / 60000)} นาที`;
      const gz = window.EQCalmRelax && window.EQCalmRelax.gazing && window.EQCalmRelax.gazing();
      html = `${ICON('sparkles', 'icon icon-sm')}<span>${sh.first ? 'พลุฉลองปีใหม่ 2570' : 'พลุถึงเที่ยงคืน'}${reduced3d() ? ' (ปิดภาพเคลื่อนไหวอยู่)' : ''} · อีก ${lt}</span>${reduced3d() || !window.EQCalmRelax ? '' : `<button type="button" class="cl-ny-btn" data-cl="fwgaze" aria-pressed="${gz ? 'true' : 'false'}">${gz ? 'เลิกดู' : 'เงยดูพลุ'}</button>`}`;
      if (sh.first && sh.t < 30 && !S.nyHi) { S.nyHi = true; const hi = S.root.querySelector('#cl-nyhi'); if (hi) { hi.hidden = false; setTimeout(() => { hi.hidden = true; }, 6000); } }
    } else if (S.ny.from && S.ny.to && t >= S.ny.from && t < S.ny.to) {
      const L = S.ny.to - t; const h = Math.floor(L / 3600000); const m = Math.floor((L % 3600000) / 60000); const sec = Math.floor((L % 60000) / 1000);
      html = `${ICON('clock', 'icon icon-sm')}<span>ปีใหม่ 2570 ในอีก <b>${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}</b>${lanOpen() ? ' · ร้านโคมลอยเปิดแล้ว' : lanSoon() ? ' · ร้านโคมลอยเปิด 17:00' : ''}</span>`;
      S.nyHi = false;
    } else {
      if (lanOpen()) html = `${ICON('sparkles', 'icon icon-sm')}<span>ร้านโคมลอยเปิดแล้ว · ปล่อยโคมได้ถึงเที่ยงคืน</span>`;
      else if (lanSoon()) html = `${ICON('clock', 'icon icon-sm')}<span>ร้านโคมลอยเปิดวันนี้ 17:00–24:00 ริมทะเลสาบ (${lanLeftTxt()})</span>`;
      const next = S.ny.shows.find((x) => t < x.a);
      if (!html && next && S.ny.to && t >= S.ny.to && next.a - t < 20 * 3600000) html = `${ICON('sparkles', 'icon icon-sm')}<span>พลุรอบเย็น ${new Date(next.a).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' })} น. — มาดูด้วยกันนะ</span>`;
    }
    el.hidden = !html; if (html && el.innerHTML !== html) el.innerHTML = html;
    placeHud();
  }
  const reduced3d = () => Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function open() {
    S.root = document.getElementById('cl-root'); if (!S.root) return;
    App().showScreen('screen-calm');
    if (S.open) { layout(); return; }
    S.open = true; S.players.clear(); S.joined = false;
    if (VO()) { VO().init({ S, App, ICON, esc, send: (t, p) => App().rtSend(t, p) }); VO().reset(); }
    if (MG()) { MG().reset(); MG().init({ S, App, ICON, esc, coarse, toX, toZ, send: (t, p) => App().rtSend(t, p), standUp: () => { const me = S.players.get(S.me); if (me) standUp(me, true); } }); }
    S.gfx = gfxLoad(); S.gfxOpen = false; S.qNow = S.gfx.mode === 'auto' ? (S.qAuto || S.gfx.qa || AUTO_START) : S.gfx.q; S.activeAt = performance.now();
    if (!S.root.dataset.clAct) { S.root.dataset.clAct = '1'; ['pointerdown', 'pointermove', 'wheel', 'touchstart'].forEach((ev) => S.root.addEventListener(ev, () => { S.activeAt = performance.now(); }, { passive: true })); }
    window.scrollTo(0, 0); document.documentElement.classList.add('cl-lock');
    SP.looks.clear();   // ชุดอาจเปลี่ยนมาจากหน้าแต่งตัว → โหลดใหม่ทุกครั้งที่เข้า
    S.fixed = coarse(); S.root.classList.remove('cl-fixed'); S.root.style.top = ''; S.root.style.height = '';
    S.topPx = S.fixed ? Math.max(0, Math.round(S.root.getBoundingClientRect().top)) : undefined;   // วัดก่อนยึดตำแหน่ง (ใต้ HUD ของแอป)
    S.root.classList.toggle('cl-fixed', S.fixed);
    S.keys.clear(); S.joy = null; S.world = null; S.taken = new Map(); S.boardOpen = false; S.actKey = '';
    shell(); bind(); layout();
    if (window.ResizeObserver) { S.ro = new ResizeObserver(() => sizeStage()); S.ro.observe(S.root.querySelector('#cl-stage')); }
    init3d();
    cancelAnimationFrame(S.raf); S.raf = requestAnimationFrame(frame);
    window.addEventListener('resize', onResize); document.addEventListener('visibilitychange', onVis); window.addEventListener('eq:rt', onRt);
    window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey); window.addEventListener('blur', onBlurWin); window.addEventListener('scroll', onScroll);
    if (window.visualViewport) { window.visualViewport.addEventListener('resize', onVV); window.visualViewport.addEventListener('scroll', onVV); }
    clearInterval(S.ping); S.ping = setInterval(() => { if (S.open && !document.hidden) checkLink(); }, 30000);
    window.addEventListener('pageshow', onPageShow);
    clearInterval(S.expT); S.expT = setInterval(expTick, 250);
    clearInterval(S.nyT); S.nyHi = false; nyLoad(); S.nyT = setInterval(nyTick, 500);
    { const ln = S.root.querySelector('#cl-lan'); if (ln && !ln.dataset.wired) { ln.dataset.wired = '1'; ln.addEventListener('click', lanClick); } }
    join(); setTimeout(checkLink, 1500);   // เข้าใหม่: ตรวจการเชื่อมต่อด้วย (ถ้าเคยพับแอป socket อาจตาย)
    App().api('/calm/me').then((r) => { if (!S.calm) setLevel(r.calm); }).catch(() => {});
    setTimeout(() => { const st = S.root && S.root.querySelector('#cl-stage'); if (st) st.focus({ preventScroll: true }); }, 50);
  }
  function close() {
    if (!S.open) return;
    if (VO()) VO().reset();
    if (MG()) MG().reset();
    S.open = false; S.joined = false;
    document.documentElement.classList.remove('cl-lock');
    if (App().rtConnected) App().rtSend('calm:leave');
    cancelAnimationFrame(S.raf); clearInterval(S.ping); clearInterval(S.expT); clearInterval(S.nyT); S.expBase = undefined; clearTimeout(S.pongT); clearTimeout(S.ansT); window.removeEventListener('pageshow', onPageShow);
    window.removeEventListener('resize', onResize); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('eq:rt', onRt);
    window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey); window.removeEventListener('blur', onBlurWin); window.removeEventListener('scroll', onScroll);
    if (window.visualViewport) { window.visualViewport.removeEventListener('resize', onVV); window.visualViewport.removeEventListener('scroll', onVV); }
    if (S.ro) { S.ro.disconnect(); S.ro = null; }
    if (S.root) { S.root.classList.remove('cl-fixed'); S.root.style.top = ''; S.root.style.height = ''; }
    S.players.clear(); SP.queue.length = 0;
    if (window.EQCalmRelax) window.EQCalmRelax.stop();
    if (window.EQCalmNav) window.EQCalmNav.reset(); S.navInit = false;
    if (S.g3) { S.g3.dispose(); S.g3 = null; }
    if (S.root) S.root.innerHTML = '';
  }
  window.addEventListener('eq:screen', (e) => { if (e.detail.id !== 'screen-calm') close(); });

  /** v1.43.0 นำทาง: ลุกจากที่นั่ง/เลิกตกปลาก่อนเดินอัตโนมัติ · คืน false ถ้ากำลังเล่นมินิเกม/ตอบคำถามอยู่ (ไม่ขัดจังหวะ) */
  function freeToWalk() { const m = S.players.get(S.me); if (!m) return false; if (S.quiz || S.lanUI || S.mgOpen) return false; if (m.pose) standUp(m, true); return true; }
  window.EQCalm = { open, close, onMessage, joinRoom, isOpen: () => Boolean(S.open), freeToWalk, lanState: () => (lanOpen() ? 'open' : lanSoon() ? 'soon' : null), _S: S, _SP: SP };
}());
