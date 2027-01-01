/*
  v1.42.0 (แพตช์เดิม) มินิเกมจุดพักใจ — ตัวจำลองที่ใช้ร่วมกันระหว่างหน้าเว็บกับเซิร์ฟเวอร์ (window.EQCalmSim / require)
  ผลคะแนนตัดสินที่เซิร์ฟเวอร์เสมอ: เซิร์ฟเวอร์รันตัวจำลองชุดเดียวกันซ้ำจากค่าที่ผู้เล่นกด (ไม่เชื่อคะแนนที่หน้าเว็บส่งมา)
  · ปาหินแฉลบน้ำ: แรง (0–1) + มุมเอียงหิน (องศา) + ลมของรอบนั้น (เซิร์ฟเวอร์สุ่ม) + seed → จำนวนครั้งที่แฉลบ/ระยะ/จุดแตะน้ำ
  · แข่งเรือกระดาษ (v1.43.0 High Score ไม่มีเส้นชัย): สนาม (หิน · ดอกบัว) สร้างจาก seed ของเซิร์ฟเวอร์ · ผู้เล่นส่ง "การบังคับ" ([tick, ทิศ]) → เซิร์ฟเวอร์เล่นซ้ำทีละ tick
  ใช้แค่ + − × ÷ และการเปรียบเทียบ (ไม่ใช้ sin/cos/exp) → ผลเหมือนกันทุกเบราว์เซอร์/เครื่อง
*/
(function (root) {
  'use strict';

  /** สุ่มแบบกำหนดได้ (mulberry32) — seed เดียวกัน = ลำดับเดียวกันทุกเครื่อง */
  function rng(seed) {
    let a = (Number(seed) >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const r3 = (v) => Math.round(v * 1000) / 1000;

  /* ---------------------------------------------------------------- ปาหินแฉลบน้ำ ---------------------------------------------------------------- */
  const SKIP = { bestAngle: 20, angleSpan: 22, plopAngle: 45, sinkV: 4, maxSkips: 25, angleMax: 60 };
  /**
   * power 0–1 (แถบแรง · เกิน 0.93 = แรงเกิน หินจิกน้ำ) · angle 0–60 องศา (ดีที่สุด ~20 · เกิน 45 = จมทันที) · wind −3..3 (ลมส่ง/ลมต้าน)
   * → { skips, dist, path: [ระยะจุดแตะน้ำแต่ละครั้ง], sunk: ระยะที่จม }
   */
  function skip(seed, wind, power, angle) {
    const p = r3(clamp(Number(power) || 0, 0, 1)); const a = Math.round(clamp(Number(angle) || 0, 0, SKIP.angleMax) * 10) / 10;
    const w = clamp(Math.round(Number(wind) || 0), -3, 3);
    const rand = rng(seed);
    let q = 1 - Math.abs(a - SKIP.bestAngle) / SKIP.angleSpan; if (q < 0) q = 0;
    if (a > SKIP.plopAngle) q = 0;
    if (p > 0.93) q *= 1 - 0.5 * ((p - 0.93) / 0.07);   // แรงเกิน: หินจิกน้ำ
    let v = 4 + 18 * p;
    const windK = 1 + w * 0.04;
    let x = v * 0.55 * windK;   // ระยะลอยก่อนแตะน้ำครั้งแรก
    const path = [];
    let skips = 0;
    if (q > 0.05 && p >= 0.08) {
      for (;;) {
        const keep = (0.55 + 0.33 * q) * (0.97 + rand() * 0.06);
        v *= keep;
        if (v < SKIP.sinkV || skips >= SKIP.maxSkips) break;
        path.push(r3(x)); skips += 1;
        x += v * 0.28 * windK;
      }
    }
    return { skips, dist: Math.round(x * 10) / 10, path, sunk: r3(x), power: p, angle: a, wind: w };
  }

  /* ---------------------------------------------------------------- แข่งเรือกระดาษ ---------------------------------------------------------------- */
  /* v1.43.0 แข่งเรือกระดาษแบบทำคะแนนสูงสุด (High Score) — ไม่มีเส้นชัย · ลำธารยาวไม่สิ้นสุด (สร้างทีละช่วงจาก seed ตามระยะ)
     หัวใจ 3 ดวง: ชนหิน = เสีย 1 ดวง (กะพริบกันชนซ้ำ ~1.3 วิ) · หมด = จบเกม · ยิ่งไปไกลน้ำยิ่งเร็ว หินยิ่งถี่ (อาร์เคด ~1–3 นาที)
     คะแนน: ระยะทาง (1 แต้ม/10 หน่วย) + ดอกบัว 50 แต้ม × คอมโบ (เก็บต่อเนื่องไม่พลาด/ไม่ชน: +10 ต่อขั้น สูงสุด +150)
           + โบนัสอยู่รอดทุก 15 วิ (+100) · ครบ 5 นาที = จบเกมเอง (ไม่ยืดจนเหนื่อย) */
  const BOAT = { tps: 30, half: 45, boatR: 3, lives: 3, iframes: 40, maxTicks: 9000, maxInputs: 9000, hitSlowTicks: 18,
    lotusPts: 50, comboStep: 10, comboMax: 15, distPer: 10, surviveTicks: 450, survivePts: 100 };
  /** สนามจาก seed (สร้างต่อเรื่อย ๆ ตามระยะ · ลำดับเดียวกันทุกเครื่อง) */
  function course(seed) {
    return { seed: Number(seed) >>> 0, half: BOAT.half, endless: true, rand: rng(seed), rocks: [], lotus: [], genY: 90 };
  }
  /** สร้างแถวหิน/ดอกบัวจนถึงระยะ y (เรียงตาม y เสมอ) — ยิ่งไกลยิ่งยาก */
  function ensure(c, y) {
    const rand = c.rand;
    while (c.genY < y) {
      const d = Math.min(1, c.genY / 6000);   // ความยาก 0 → 1 ที่ระยะ 6000
      const n = rand() < 0.3 + 0.4 * d ? 2 : (rand() < 0.12 * d ? 3 : 1);
      const gap = -28 + rand() * 56;   // ช่องผ่านของแถวนี้ (กว้างพอเสมอ)
      const gw = 17 - 3 * d;
      const row = c.genY;
      for (let k = 0; k < n; k += 1) {
        let x = -38 + rand() * 76;
        if (Math.abs(x - gap) < gw) x = gap + (x < gap ? -gw : gw);
        c.rocks.push({ x: r3(clamp(x, -40, 40)), y: r3(row + rand() * 18), r: r3(4.5 + rand() * (3.5 + 1.5 * d)) });
      }
      if (rand() < 0.62) {   // ดอกบัวในช่องผ่านหรือเยื้องเล็กน้อย (ต้องเลี้ยวไปเก็บ)
        c.lotus.push({ x: r3(clamp(gap + (rand() - 0.5) * 26, -38, 38)), y: r3(row + 34 + rand() * 14) });
      }
      c.genY = row + Math.round(78 - 26 * d + rand() * 34);
    }
  }
  function boatInit(c) {
    return { c, t: 0, x: 0, y: 0, vx: 0, slow: 0, inv: 0, lives: BOAT.lives, hits: 0, stars: 0, combo: 0, bestCombo: 0,
      lotusPts: 0, bonus: 0, missed: 0, got: new Set(), ri: 0, li: 0, done: false, bump: 0, pick: 0 };
  }
  /** 1 tick (1/30 วิ) · steer −1 ซ้าย · 0 ปล่อย · 1 ขวา */
  function boatStep(s, steer) {
    if (s.done) return s;
    const c = s.c;
    ensure(c, s.y + 420);
    const st = steer > 0 ? 1 : steer < 0 ? -1 : 0;
    s.t += 1; s.bump = 0; s.pick = 0;
    s.vx = (s.vx + st * 0.38) * 0.86;
    s.x += s.vx;
    if (s.x > BOAT.half - BOAT.boatR) { s.x = BOAT.half - BOAT.boatR; s.vx = 0; if (s.slow < 6) s.slow = 6; }
    if (s.x < -BOAT.half + BOAT.boatR) { s.x = -BOAT.half + BOAT.boatR; s.vx = 0; if (s.slow < 6) s.slow = 6; }
    const k = s.x / BOAT.half;
    const ramp = 1 + Math.min(0.75, s.y / 8000);   // น้ำเร็วขึ้นตามระยะ (สูงสุด ×1.75)
    let v = (1.0 + 0.3 * (1 - k * k)) * ramp;
    if (s.slow > 0) { v *= 0.45; s.slow -= 1; }
    s.y += v;
    if (s.inv > 0) s.inv -= 1;
    while (s.ri < c.rocks.length && c.rocks[s.ri].y < s.y - 30) s.ri += 1;
    if (s.inv === 0) {
      for (let i = s.ri; i < c.rocks.length; i += 1) {
        const rk = c.rocks[i]; if (rk.y > s.y + 20) break;
        const dx = s.x - rk.x; const dy = s.y - rk.y; const rr = rk.r + BOAT.boatR;
        if (dx * dx + dy * dy < rr * rr) {
          s.hits += 1; s.lives -= 1; s.bump = 1; s.combo = 0; s.inv = BOAT.iframes; s.slow = BOAT.hitSlowTicks; s.vx = dx >= 0 ? 1.6 : -1.6;
          if (s.lives <= 0) s.done = true;
          break;
        }
      }
    }
    for (let i = s.li; i < c.lotus.length; i += 1) {
      const l = c.lotus[i]; if (l.y > s.y + 10) break;
      if (s.got.has(i)) { if (i === s.li) s.li += 1; continue; }
      const dx = s.x - l.x; const dy = s.y - l.y;
      if (dx * dx + dy * dy < 56) {
        s.got.add(i); s.stars += 1; s.combo += 1; if (s.combo > s.bestCombo) s.bestCombo = s.combo;
        const pts = BOAT.lotusPts + BOAT.comboStep * Math.min(BOAT.comboMax, s.combo - 1);
        s.lotusPts += pts; s.pick = pts;
      } else if (l.y < s.y - 8) { s.missed += 1; s.combo = 0; if (i === s.li) s.li += 1; }   // ผ่านไปแล้วไม่เก็บ = คอมโบขาด
    }
    if (s.t % BOAT.surviveTicks === 0) s.bonus += BOAT.survivePts;
    if (s.t >= BOAT.maxTicks) s.done = true;
    return s;
  }
  function boatScore(s) { return Math.max(0, Math.round(Math.floor(s.y / BOAT.distPer) + s.lotusPts + s.bonus)); }
  /** ตรวจรูปแบบการบังคับ: [[tick, steer], ...] tick เพิ่มขึ้นเรื่อย ๆ · steer −1/0/1 · ไม่เกินจำนวนที่กำหนด */
  function validInputs(inputs) {
    if (!Array.isArray(inputs) || inputs.length > BOAT.maxInputs) return false;
    let last = -1;
    for (const it of inputs) {
      if (!Array.isArray(it) || it.length !== 2) return false;
      const [t, s] = it;
      if (!Number.isInteger(t) || t < 0 || t > BOAT.maxTicks || t < last) return false;
      if (s !== -1 && s !== 0 && s !== 1) return false;
      last = t;
    }
    return true;
  }
  /** เล่นซ้ำทั้งรอบจากการบังคับ (เซิร์ฟเวอร์ใช้ตัดสินผล) */
  function boatRun(c, inputs) {
    const s = boatInit(c); let i = 0; let steer = 0;
    while (!s.done) {
      while (i < inputs.length && inputs[i][0] <= s.t) { steer = inputs[i][1]; i += 1; }
      boatStep(s, steer);
    }
    return { ticks: s.t, secs: Math.round((s.t / BOAT.tps) * 10) / 10, stars: s.stars, hits: s.hits, lives: s.lives, dist: Math.round(s.y),
      bestCombo: s.bestCombo, lotusPts: s.lotusPts, bonus: s.bonus, timeUp: s.lives > 0, score: boatScore(s) };
  }

  const API = { rng, skip, SKIP, course, ensure, boatInit, boatStep, boatScore, boatRun, validInputs, BOAT };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.EQCalmSim = API;
}(typeof window !== 'undefined' ? window : this));
