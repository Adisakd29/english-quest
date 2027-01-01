/*
  v1.41.0 จุดพักใจ (Calm Lobby) — ล็อบบี้สาธารณะ เดินเล่นด้วยตัวละครของตัวเอง คุยกันได้ และได้ "EXP ใจสงบ" ตลอดเวลาที่อยู่
  (เจ้าของสั่งเปิดเอง 21 ธ.ค. 2569: ทุกคนเข้าได้ · แชทอิสระ · EXP ขึ้นตลอดเวลา · เลเวลแยกจากโหมดปกติ — ยกเว้นกฎเดิมที่ห้าม Walking Lobby เฉพาะฟีเจอร์นี้)

  ความปลอดภัย (ผู้ใช้ส่วนใหญ่เป็นนักเรียน · มีเด็กต่ำกว่า 13 ปี):
    · แชทผ่านตัวกรองเดิม utils/chatFilter: ข้อมูลติดต่อ/ลิงก์ = ไม่ส่งเลย · คำหยาบ = ปิดด้วย * · ติดธงซ้ำ → ปิดแชทอัตโนมัติ (moderation เดิม)
    · ผู้ดูแลสั่งห้ามแชท (kind = chat) มีผลที่นี่ด้วย · จำกัดการพิมพ์ (kind = text) = ส่งได้เฉพาะข้อความสำเร็จรูป
    · จำกัดอัตรา: ห่าง ≥ 2 วิ · ≤ 6 ข้อความ/30 วิ · ข้อความซ้ำภายใน 60 วิ = ไม่ส่ง · เดิน ≤ 8 ครั้ง/วิ
    · Block (สองทาง) = ไม่เห็นตัวละคร/ข้อความกันเลย · รายงานข้อความได้ (บันทึกหลักฐานใน world_chat_log mode = 'calm')
    · ข้อมูลที่ส่งออก: id · ชื่อผู้ใช้ · เลเวลหลัก · ฉายาที่เลือกแสดง · เลเวลใจสงบ · ตำแหน่งในฉาก · ท่าทาง — ไม่มีอีเมล/เบอร์/ตำแหน่งจริง/ข้อมูลส่วนตัว
  EXP ใจสงบ: คิดจากเวลาฝั่งเซิร์ฟเวอร์ (ไม่เชื่อตัวเลขจากเครื่องผู้เล่น) · นับเฉพาะตอนหน้าจอเปิดอยู่ (visibility) · หลายแท็บ = นับครั้งเดียว
    · ช่วงที่ขาดการติดต่อเกิน 90 วิ ไม่นับ · ไม่ให้ Coin หรือ EXP หลัก
  ข้อจำกัด: สถานะห้องอยู่ในหน่วยความจำของเครื่องเซิร์ฟเวอร์ (Railway 1 เครื่อง) — ถ้าเพิ่มเครื่อง ผู้เล่นจะเห็นเฉพาะคนที่ต่อเครื่องเดียวกัน
*/
const pool = require('../../config/db');
const realtime = require('../../realtime');
const chatFilter = require('../../utils/chatFilter');
const { blockedSet } = require('../../utils/blocks');
const { getLevelInfo } = require('../../utils/leveling');
const mod = require('../moderation/chat');
const TITLES = require('../titles');
const { QUICK_BY_ID } = require('../../config/quickChat');

const CFG = {
  cap: 30,                                  // คนต่อห้อง (เต็ม → เปิดห้องใหม่)
  // v1.41.0 (แพตช์เดิม) ขยายแมป ≈ 2.3 เท่า: ฉาก 3 มิติ X = (x−800)/100 · Z = (y−645)/100 × 1.6 → X −17..17 · Z −3.4..12.9 (ทะเลสาบอยู่ด้านบน y < 430)
  // v1.42.0 (แพตช์เดิม) ขยายแมปอีก: X −23..23 · Z −3.4..16.9 (ซ้าย/ขวา/ด้านใต้) + สะพานปล่อยโคมยื่นลงทะเลสาบ (extra)
  // v1.42.0 (แพตช์เดิม) โซนอุทยาน: ตะวันตก = ลานกางเต็นท์ · ตะวันออก = บ้านพัก + น้ำตก (X −40..40)
  bounds: { x0: -3200, x1: 4800, y0: 430, y1: 1700, extra: [{ id: 'pier', x0: 900, x1: 1000, y0: 110, y1: 430 }] },
  spawn: { x0: 350, x1: 1250, y0: 480, y1: 820 },
  speed: 260,                               // หน่วยฉาก/วินาที (สูงสุด · ควบคุมแบบจอยสติ๊ก/WASD — client เดินด้วยความเร็วเท่ากันทุกทิศในฉาก 3 มิติ)
  moveMax: 12, moveWindowMs: 1000,   // ปุ่ม/จอยสติ๊กส่งเป้าหมายใหม่ทุก ~120 ms ระหว่างเดิน
  chat: { maxLen: 160, minIntervalMs: 2000, burst: 6, burstWindowMs: 30000, dupWindowMs: 60000, history: 30, bubbleMs: 6000 },
  exp: { perMin: 60, maxGapMs: 90000, persistMs: 15000, tickMs: 5000,
    // v1.43.0 เจ้าของโปรเจกต์ตัดสิน (30 ธ.ค. 2569): ไม่มีเพดานรายวัน และเปิดทิ้งไว้ (AFK) ก็ยังได้ EXP — idleMs: null · dailyCapMs: null
    // (โค้ดรองรับการเปิดกลับ: ตั้ง idleMs / dailyCapMs เป็นมิลลิวินาที) · ยังบันทึกเวลาที่นับได้ต่อวัน (day_ms) ไว้ดูสถิติ
    idleMs: null, dailyCapMs: null },   // 1 EXP/วินาที · บันทึกทุก 15 วิ (หน้าจอนับเองทุกวินาทีระหว่างนั้น)
  // ปลากินเบ็ดหลัง 2.5–7 วิ · ต้องกดดึงภายใน 1.5 วิ · v1.41.2 ยากขึ้น: ทุ่นตอดหลอก 0–2 ครั้งก่อนกินจริง (กดดึงตอนตอด = ปลาหนี)
  fish: { biteMinMs: 2500, biteSpanMs: 4500, windowMs: 1500, nibbleMax: 2, nibbleGapMs: 700 },
  // ทายคำศัพท์ตอนปลาติดเบ็ด: 15–25 วิ ตามแบบ (+ เผื่อเครือข่าย 3 วิ) · EXP เลเวลหลักสูงสุด 100/วัน (reason calm_fish)
  // v1.41.4 (แพตช์เดิม) ความยากตามระดับเบ็ด: เบ็ดดี = ตกได้ของหายาก แต่ดึงต้องไวขึ้น · ทุ่นตอดหลอกบ่อยขึ้น · โจทย์ยาก (เติมคำ/จับคู่) บ่อยขึ้น · เวลาตอบสั้นลง
  //   ตอบถูกได้ EXP มากขึ้น (เลเวลหลัก +bonus · ใจสงบ ×calmMul) · ระดับ 1 = เหมือนเดิมทุกค่า
  rodHard: {
    1: { windowMs: 1500, nibbleMax: 2, hardP: 0, secsMul: 1, bonus: 0, calmMul: 1, upP: 0 },
    2: { windowMs: 1300, nibbleMax: 3, hardP: 0.25, secsMul: 0.9, bonus: 1, calmMul: 1.2, upP: 0.25 },
    3: { windowMs: 1150, nibbleMax: 3, hardP: 0.5, secsMul: 0.8, bonus: 2, calmMul: 1.4, upP: 0.5 },
    4: { windowMs: 1000, nibbleMax: 4, hardP: 0.75, secsMul: 0.7, bonus: 3, calmMul: 1.6, upP: 0.75 },
  },
  rejoinGraceMs: 8000,   // v1.41.5 การเชื่อมต่อหลุด (พับแอป/เน็ตสะดุด) → ยังไม่ลบตัวละคร 8 วิ · ต่อใหม่ทัน = ตัวเดิม โจทย์ค้างยังอยู่ · กดออกเอง = ออกทันที
  quiz: { graceSecs: 3, minHumanMs: 600, dailyCap: null },   // v1.41.4 (แพตช์เดิม) ไม่มีเพดาน EXP หลักรายวันจากการตกปลา (ยังกันตอบเร็วเกินคน)   // เวลาต่อแบบ: services/calm/quiz.js SECS   // ปลากินเบ็ดหลัง 2.5–7 วิ · ต้องกดดึงภายใน 2 วิ (เด็กเล่นบนมือถือได้)
  emotes: ['wave', 'heart', 'laugh', 'sit', 'dance', 'sparkle', 'jump', 'splash'],   // v1.42.0 (แพตช์เดิม) splash = วักน้ำสาดไปข้างหน้า (ในแอ่งน้ำตก)   // jump = กระโดด (ปุ่มกระโดดแบบเกม 3 มิติ)
};
/* ---------- กิจกรรมในแมป (ส่งให้ client สร้างฉากจากข้อมูลชุดเดียวกัน) ---------- */
// ม้านั่ง: [x, y, หมุน(rad)] · ที่นั่ง 2 ที่ต่อม้านั่ง · ขอนไม้รอบกองไฟ 4 ที่ · ตกปลาริมฝั่ง (หันหน้าเข้าทะเลสาบ)
// ม้านั่งริมทะเลสาบหันหน้าออกไปทางน้ำ (หมุน π) · ไม่ทับท่าเรือตกปลา
const BENCHES = [[280, 560, Math.PI], [1300, 700, -0.2], [1000, 520, Math.PI], [-540, 764, Math.PI - 0.38], [2000, 1000, -0.1], [600, 1250, 0], [1700, 1330, 0.2], [-300, 560, Math.PI],
  [-1250, 1250, 0.2], [2750, 1300, -0.2], [900, 1630, 0]];   // v1.42.0 (แพตช์เดิม) +3 ม้านั่งในพื้นที่ที่ขยาย (id ที่นั่งเดิมไม่เปลี่ยน) // v1.43.0 (รอบ 7) ม้านั่ง #3 ย้ายจากหลังร้านเมล็ดพืช (หันเข้าหลังร้าน) มาริมทางเดินฝั่งเหนือ หันมองแปลงผัก
const CAMPFIRE = { x: 1150, y: 1080 };
/* v1.42.0 (แพตช์เดิม) โซนอุทยาน — พิกัดแมป (x = X·100+800 · y = 645 + Z/1.6·100) · client สร้างฉากจากข้อมูลชุดนี้
   ลานกางเต็นท์ (ตะวันตก): เต็นท์ 5 หลัง · กองไฟที่ 2 + ขอนไม้นั่ง c0..c3 · โต๊ะปิกนิก · เปลญวน
   บ้านพัก (ตะวันออกล่าง): บ้านไม้ซุง 3 หลัง · น้ำตก (ตะวันออกบน): หน้าผา + แอ่งน้ำเดินลุยได้ (ตื้น) + ลำธารลงทะเลสาบ */
const tm = (X, Z) => ({ x: Math.round(X * 100 + 800), y: Math.round(645 + (Z / 1.6) * 100) });
const PARK = {
  camp: { fire: tm(-31, 7.5), sign: tm(-24.6, 4.6),
    tents: [[-26.6, 1.7, 0.2, '#E8743A'], [-35.6, 2.6, -0.3, '#3E8E7E'], [-30.8, 13.2, Math.PI / 2, '#5B7FC4']]   /* v1.42.0 (แพตช์เดิม) เต็นท์ใหญ่ 3 เท่าของเดิม (ห้องราว 4.8 × 6.9 ม.) → เหลือ 3 หลัง */.map(([X, Z, r, c]) => ({ ...tm(X, Z), r, c })),
    table: tm(-27.4, 7.6), hammock: [tm(-38.6, 14.6), tm(-35.4, 15.8)] },
  lodge: { sign: tm(24.6, 7.4), cabins: [[27.5, 11.6, -0.2], [36, 12.1, 0.25]].map(([X, Z, r]) => ({ ...tm(X, Z), r })) },   // v1.42.0 (แพตช์เดิม) บ้านใหญ่ขึ้น (ห้อง 6×4.4) → 2 หลัง
  fall: { pool: { ...tm(31, 1.2), rx: 420, ry: 188 }, cliffX: tm(35.4, 0).x, sign: tm(25.2, -1.2) },
};
const CAMP2 = PARK.camp.fire;
const SHOP = { x: 1620, y: 600 };   // v1.41.5 (แพตช์เดิม) ร้านเบ็ดในแมป (เดินไปใกล้ ๆ แล้วกดปุ่ม "ร้านเบ็ด")
const SEATS = [];
BENCHES.forEach(([x, y, r], i) => {
  // แกน X ของม้านั่งในฉาก = (cos r, −sin r) · หน้าม้านั่ง (ฝั่งตรงข้ามพนักพิง) = ทิศ heading r
  for (const k of [-1, 1]) SEATS.push({ id: `b${i}${k < 0 ? 'l' : 'r'}`, x: Math.round(x + Math.cos(r) * 35 * k), y: Math.round(y - (Math.sin(r) * 35 * k) / 1.6), hd: r });
});
[0, 1, 2, 3].forEach((i) => { const a = Math.PI / 4 + (i * Math.PI) / 2; SEATS.push({ id: `c${i}`, x: Math.round(CAMP2.x + Math.cos(a) * 120), y: Math.round(CAMP2.y + (Math.sin(a) * 120) / 1.6), hd: Math.atan2(-Math.cos(a), -Math.sin(a)) }); });   // v1.42.0 ขอนไม้รอบกองไฟลานกางเต็นท์
[0, 1, 2, 3].forEach((i) => { const a = Math.PI / 4 + (i * Math.PI) / 2; SEATS.push({ id: `f${i}`, x: Math.round(CAMPFIRE.x + Math.cos(a) * 120), y: Math.round(CAMPFIRE.y + (Math.sin(a) * 120) / 1.6), hd: Math.atan2(-Math.cos(a), -Math.sin(a)) }); });
/* v1.42.0 (แพตช์เดิม) เข้าไปในบ้านพัก/เต็นท์ได้: ที่นั่งข้างใน (ฉากสร้างผนัง/ประตู/เฟอร์นิเจอร์ตรงกับพิกัดชุดนี้ — public/js/calm3d.js)
   บ้านพักแต่ละหลัง: โซฟาหน้าเตาผิง 2 ที่ (h<i>a, h<i>b) + เตียง (h<i>c) + ม้านั่งโต๊ะอาหาร 2 ที่ (h<i>d, h<i>e) · เต็นท์แต่ละหลัง: เบาะนั่งหันหน้าเข้าหากัน 2 ที่ (t<i>a, t<i>b) เล่นไพ่จับคู่คำศัพท์ */
const INSIDE = { HW: 3.0, HD: 2.2, TS: 2.4 };   // v1.43.0 เต็นท์ย่อ 20% (เดิม TS 3.0)   // ครึ่งกว้าง/ลึกบ้านพัก · ขนาดเต็นท์ (เท่าของเดิม) — ตรงกับ public/js/calm3d.js
const toWorld = (pt) => ({ X: (pt.x - 800) / 100, Z: ((pt.y - 645) / 100) * 1.6 });
const local = (pt, r, dx, dz) => { const { X, Z } = toWorld(pt); return tm(X + Math.cos(r) * dx + Math.sin(r) * dz, Z - Math.sin(r) * dx + Math.cos(r) * dz); };
const hdOf = (r, lx, lz) => Math.atan2(Math.cos(r) * lx + Math.sin(r) * lz, -Math.sin(r) * lx + Math.cos(r) * lz);   // ทิศหน้า (ทิศในพิกัดของวัตถุ → heading ของฉาก)
const INSIDE_SEATS = [];
PARK.lodge.cabins.forEach((cb, i) => {
  INSIDE_SEATS.push({ id: `h${i}a`, ...local(cb, cb.r, 0.92, 0.35), hd: hdOf(cb.r, 0, -1), inside: 'cabin' });   // โซฟาหน้าเตาผิง
  INSIDE_SEATS.push({ id: `h${i}b`, ...local(cb, cb.r, 1.48, 0.35), hd: hdOf(cb.r, 0, -1), inside: 'cabin' });
  INSIDE_SEATS.push({ id: `h${i}c`, ...local(cb, cb.r, -1.75, -1.2), hd: hdOf(cb.r, 1, 0), inside: 'cabin' });   // ขอบเตียง
  INSIDE_SEATS.push({ id: `h${i}d`, ...local(cb, cb.r, -2.1, 0.85), hd: hdOf(cb.r, 1, 0), inside: 'cabin' });   // ม้านั่งโต๊ะอาหาร
  INSIDE_SEATS.push({ id: `h${i}e`, ...local(cb, cb.r, -0.5, 0.85), hd: hdOf(cb.r, -1, 0), inside: 'cabin' });
});
PARK.camp.tents.forEach((t, i) => {
  INSIDE_SEATS.push({ id: `t${i}a`, ...local(t, t.r, 0, -1.3), hd: hdOf(t.r, 0, 1), inside: 'tent' });   // เบาะ 2 ใบหันหน้าเข้าหากัน (ผ้าปูเล่นไพ่ตรงกลาง)
  INSIDE_SEATS.push({ id: `t${i}b`, ...local(t, t.r, 0, 1.1), hd: hdOf(t.r, 0, -1), inside: 'tent' });
});
INSIDE_SEATS.forEach((q) => SEATS.push({ id: q.id, x: q.x, y: q.y, hd: q.hd }));
const NEAR_INSIDE = 110;   // ที่นั่งในบ้านพัก/เต็นท์: ต้องเข้าไปข้างในก่อน (ไม่ให้นั่งทะลุผนังจากข้างนอก)
const MG = require('./minigames');   // v1.42.0 (แพตช์เดิม) มินิเกม: ปาหินแฉลบ · จับหิ่งห้อย · XO ที่โต๊ะปิกนิก · แข่งเรือกระดาษ
MG.TABLE_SEATS.forEach((q) => SEATS.push({ id: q.id, x: q.x, y: q.y, hd: q.hd }));   // ที่นั่งโต๊ะปิกนิก g0/g1 (นั่งแล้วเล่น XO คำศัพท์)
const SPOTS = [[-600, 438], [150, 438], [700, 438], [1220, 438], [1900, 438], [2300, 438]].map(([x, y], i) => ({ id: `s${i}`, x, y }));
const SEAT_BY = Object.fromEntries(SEATS.map((q) => [q.id, q])); const SPOT_BY = Object.fromEntries(SPOTS.map((q) => [q.id, q]));
const NEAR = 240;   // ต้องอยู่ใกล้ที่นั่ง/จุดตกปลา (หน่วยฉาก) — client เดินไปก่อนแล้วค่อยขอ
const FISH = require('../../config/calmFish');
const LANTERN = require('./lantern');
const VOICE = require('./voice');   // v1.43.0 (แพตช์เดิม) คุยเสียง (ได้ยินเฉพาะคนที่อยู่ใกล้ · ไม่อัดเสียง)
const GARDEN = require('./garden');   // v1.41.5 (แพตช์เดิม) แปลงผัก + ร้านเมล็ดพืช
const GCFG = require('../../config/calmGarden');
const { grantExp } = require('../../utils/exp');
const REPORT_REASONS = ['harassment', 'spam', 'personal_info', 'violence', 'other'];   // ต้องอยู่ในชุดที่ user_reports รับ
class CalmError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code; } }

/* ---------------- เลเวลใจสงบ (แยกจากเลเวลหลัก) — utils/calmLevel.js ---------------- */
const { calmLevel, needFor } = require('../../utils/calmLevel');

/* ---------------- ห้อง ---------------- */
const rooms = new Map();      // roomId -> { id, n, players: Map<uid, P>, chat: [] }
const where = new Map();      // uid -> roomId
let roomSeq = 0;

function clampPt(x, y) {
  const b = CFG.bounds;
  const nx = Number(x); const ny = Number(y);
  if (!Number.isFinite(nx) || !Number.isFinite(ny)) return null;
  // นอกพื้นที่ → จุดที่ใกล้ที่สุดในพื้นที่เดินได้ (แมปหลัก หรือสะพาน) — เดินสุดปลาย/ข้างสะพานแล้วไม่ถูกดึงกลับเข้าฝั่ง
  let best = null;
  for (const r of [b, ...(b.extra || [])]) {
    const x = Math.min(r.x1, Math.max(r.x0, nx)); const y = Math.min(r.y1, Math.max(r.y0, ny)); const d = Math.hypot(x - nx, (y - ny) * 1.6);
    if (!best || d < best.d) best = { x, y, d };
  }
  return { x: Math.round(best.x), y: Math.round(best.y) };
}
/** ตำแหน่งปัจจุบันของผู้เล่น (เดินเส้นตรงจาก from → to ด้วยความเร็วคงที่) */
function posAt(p, now = Date.now()) {
  const dx = p.tx - p.fx; const dy = p.ty - p.fy; const dist = Math.hypot(dx, dy);
  if (!dist) return { x: p.tx, y: p.ty, moving: false };
  const t = Math.min(1, ((now - p.at) / 1000) * CFG.speed / dist);
  return { x: Math.round(p.fx + dx * t), y: Math.round(p.fy + dy * t), moving: t < 1 };
}
const roomByNo = (n) => [...rooms.values()].find((r) => r.n === n) || null;
function pickRoom(pref = 0) {
  // v1.42.0 (แพตช์เดิม) มาจากคำเชิญในแชทโลก → เข้าห้องที่ชวนไว้ ถ้ายังเปิดอยู่และไม่เต็ม
  const want = pref ? roomByNo(pref) : null;
  if (want && want.players.size < CFG.cap) return want;
  // ห้องที่คนเยอะที่สุดแต่ยังไม่เต็ม (คนจะได้เจอกัน) · ไม่มี → เปิดห้องใหม่
  let best = null;
  for (const r of rooms.values()) if (r.players.size < CFG.cap && (!best || r.players.size > best.players.size)) best = r;
  if (best) return best;
  // เลขห้อง = เลขว่างที่น้อยที่สุด (ห้องว่างถูกปิด → เลขกลับมาใช้ใหม่ ผู้เล่นเห็น "ห้อง 1" เป็นหลัก)
  const used = new Set([...rooms.values()].map((x) => x.n));
  roomSeq = 1; while (used.has(roomSeq)) roomSeq += 1;
  const r = { id: `calm-${roomSeq}`, n: roomSeq, players: new Map(), chat: [] };
  rooms.set(r.id, r); return r;
}
function publicPlayer(p, now = Date.now()) {
  const pos = posAt(p, now);
  return { id: p.id, name: p.name, level: p.level, title: p.title, calm: p.calmLevel, ct: calmLevel(p.calmExp).title, x: pos.x, y: pos.y, tx: p.tx, ty: p.ty, face: p.face,
    v: p.voice ? (p.voice.mic ? 2 : 1) : 0,   // คุยเสียง: 0 ปิด · 1 ฟังอย่างเดียว · 2 เปิดไมค์
    emote: p.emote && now - p.emoteAt < 8000 ? p.emote : null, pose: p.pose ? { kind: p.pose, at: p.seat || p.spot, hd: p.poseHd, ...(p.pose === 'fish' ? { rod: p.poseRod || 'bamboo' } : {}) } : null };
}
async function userRow(uid) {
  const { rows } = await pool.query(`SELECT u.id, u.username, u.exp, ${TITLES.colsOf('u')} FROM users u WHERE u.id = $1`, [uid]);
  return rows[0] || null;
}
async function calmRow(uid, db = pool) {
  const { rows } = await db.query('SELECT exp, carry_ms, total_ms, rod, day_key::text AS day_key, day_ms FROM user_calm WHERE user_id = $1', [uid]);
  return rows[0] || { exp: 0, carry_ms: 0, total_ms: 0, rod: 'bamboo', day_key: null, day_ms: 0 };
}
const BKK_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' });
const bkkDay = (t = Date.now()) => BKK_FMT.format(new Date(t));
/** สถานะการนับ EXP ตามเวลา (ส่งให้หน้าเว็บอธิบายกติกา/หยุดนับเอง) */
const rateOf = (p, now = Date.now()) => ({ idle: Boolean(CFG.exp.idleMs) && now - (p.lastAct || 0) > CFG.exp.idleMs, capped: Boolean(p.capped && p.capDay === bkkDay(now)),
  usedMs: p.capDay === bkkDay(now) ? Number(p.capUsed || 0) : 0, capMs: CFG.exp.dailyCapMs || null, idleMs: CFG.exp.idleMs });

/** ผู้รับในห้องที่ไม่มีความสัมพันธ์บล็อกกับ uid — ใช้รายการบล็อกที่แคชไว้ในตัวผู้เล่น (โหลดตอนเข้า · ทุก 60 วิ · ตอนกดเข้าใหม่หลังบล็อก)
 *  เช็กทั้งสองฝั่ง (ผู้ส่ง ∪ ผู้รับ) → คนที่เพิ่งกดบล็อกมีผลทันทีแม้แคชอีกฝั่งยังไม่รีเฟรช · ไม่ยิงฐานข้อมูลทุกครั้งที่มีคนเดิน */
function related(a, b) { return Boolean((a.blocked && a.blocked.has(b.id)) || (b.blocked && b.blocked.has(a.id))); }
async function sendRoom(room, type, payload, { about = null } = {}) {
  const src = about ? room.players.get(about) || { id: about, blocked: await blockedSet(about) } : null;
  for (const q of room.players.values()) {
    if (src && q.id !== src.id && related(src, q)) continue;
    for (const s of q.sockets) realtime.send(s, type, payload);
  }
}

async function join(socket, msg = {}) {
  const uid = Number(socket.userId);
  if (!uid) return;
  const pref = Number.isInteger(msg && msg.room) && msg.room >= 1 && msg.room <= 999 ? msg.room : 0;
  let room = rooms.get(where.get(uid));
  let p = room && room.players.get(uid);
  // v1.42.0 (แพตช์เดิม) อยู่จุดพักใจอยู่แล้วแต่กดคำเชิญห้องอื่น → ย้ายห้อง (ห้องปลายทางต้องยังเปิดและไม่เต็ม)
  let moveSockets = null;
  if (p && pref && room.n !== pref) {
    const to = roomByNo(pref);
    if (!to) { realtime.send(socket, 'calm:note', { code: 'ROOM_GONE', message: `ห้อง ${pref} ปิดไปแล้ว — คุณยังอยู่ห้อง ${room.n} นะ` }); }
    else if (to.players.size >= CFG.cap) { realtime.send(socket, 'calm:note', { code: 'ROOM_FULL', message: `ห้อง ${pref} เต็มแล้ว — คุณยังอยู่ห้อง ${room.n} นะ` }); }
    else { moveSockets = [...p.sockets]; await leave(uid); room = null; p = null; }
  }
  if (!p) {
    const u = await userRow(uid);
    if (!u) return;
    const c = await calmRow(uid);
    room = pickRoom(pref);
    if (pref && room.n !== pref) realtime.send(socket, 'calm:note', { code: roomByNo(pref) ? 'ROOM_FULL' : 'ROOM_GONE', message: `ห้อง ${pref} ${roomByNo(pref) ? 'เต็มแล้ว' : 'ปิดไปแล้ว'} — พาไปห้อง ${room.n} แทนนะ` });
    const b = CFG.bounds;
    const sp = CFG.spawn; void b;
    const x = Math.round(sp.x0 + Math.random() * (sp.x1 - sp.x0)); const y = Math.round(sp.y0 + Math.random() * (sp.y1 - sp.y0));
    p = { id: uid, name: u.username, level: getLevelInfo(u.exp || 0).level, title: TITLES.publicTitle(u), calmExp: c.exp, calmLevel: calmLevel(c.exp).level, rod: FISH.ROD_BY_ID[c.rod] ? c.rod : 'bamboo',
      fx: x, fy: y, tx: x, ty: y, at: Date.now(), face: 1, emote: null, emoteAt: 0, sockets: new Set(), visible: true, lastSeen: Date.now(),
      lastCredit: Date.now(), pendMs: 0, lastPersist: Date.now(), moves: [], chat: { last: 0, times: [], lastText: '', lastAt: 0 },
      lastAct: Date.now(), capDay: c.day_key || null, capUsed: Number(c.day_ms || 0), capped: false };
    p.capped = Boolean(CFG.exp.dailyCapMs) && p.capDay === bkkDay() && p.capUsed >= CFG.exp.dailyCapMs;
    p.blocked = await blockedSet(uid); p.blockedAt = Date.now();
    room.players.set(uid, p); where.set(uid, room.id);
    await sendRoom(room, 'calm:enter', { player: publicPlayer(p) }, { about: uid });
  }
  clearTimeout(p.leaveT); p.leaveT = null;   // ต่อใหม่ทันช่วงผ่อนผัน
  p.sockets.add(socket); socket.calmRoom = room.id;
  if (moveSockets) for (const s2 of moveSockets) if (s2 !== socket) { p.sockets.add(s2); s2.calmRoom = room.id; realtime.send(s2, 'calm:rejoin', {}); }   // แท็บอื่นของคนเดียวกันย้ายตาม (ขอสถานะห้องใหม่)
  const hide = await blockedSet(uid); p.blocked = hide; p.blockedAt = Date.now();
  const now = Date.now();
  realtime.send(socket, 'calm:state', {
    serverNow: Date.now(),   // v1.42.0 (แพตช์เดิม) ฉากกลางวัน–กลางคืนตามเวลาจริง (เวลาไทย) ใช้นาฬิกาเซิร์ฟเวอร์
    room: room.n, me: uid, bounds: CFG.bounds, speed: CFG.speed, emotes: CFG.emotes, maxLen: CFG.chat.maxLen,
    world: { benches: BENCHES, campfire: CAMPFIRE, seats: SEATS, spots: SPOTS, shop: SHOP, garden: { plots: GARDEN.PLOTS, seedShop: GARDEN.SEED_SHOP }, pier: CFG.bounds.extra[0], park: PARK, lantern: LANTERN.worldInfo(room, uid, hide), mg: MG.worldInfo() }, taken: Object.fromEntries([...room.seats || []]),
    players: [...room.players.values()].filter((q) => q.id === uid || !related(p, q)).map((q) => publicPlayer(q, now)),
    chat: room.chat.filter((m) => !hide.has(m.uid)),
    rate: rateOf(p),   // v1.43.0 กติกา EXP ตามเวลา (เพดานรายวัน · หยุดนับเมื่อไม่ได้ขยับ)
    calm: calmLevel(p.calmExp + Math.floor((p.pendMs + (p.visible ? Math.max(0, Math.min(Date.now() - p.lastCredit, CFG.exp.maxGapMs)) : 0)) / (60000 / CFG.exp.perMin))), canChat: await chatStatus(uid),   // รวมเวลาที่ยังไม่ได้บันทึก (หน้าจอไม่ถอยหลังเมื่อเข้าห้องใหม่)
  });
  // v1.41.5 กลับเข้ามา (ต่อใหม่หลังพับแอป) ระหว่างมีโจทย์ค้าง → ส่งโจทย์เดิมให้อีกครั้ง พร้อมเวลาที่เหลือจริง (ตอบต่อได้ ไม่ค้าง)
  const f = p.fish; const q = f && f.quiz;
  if (q && !q.done) {
    const left = Math.floor((q.issuedAt + q.secs * 1000 - now) / 1000);
    if (left >= 3) realtime.send(socket, 'calm:quiz', { ...QZ.publicQ(q), secs: left, big: FISH.BIG.has(q.fish.rarity), rod: f.rod, resumed: true });
  }
  const gq = p.gq;   // โจทย์รดน้ำค้าง (แปลงผัก) — ส่งให้ตอบต่อเหมือนกัน
  if (gq && !gq.done) {
    const left = Math.floor((gq.issuedAt + gq.secs * 1000 - now) / 1000);
    if (left >= 3) realtime.send(socket, 'calm:quiz', { ...QZ.publicQ(gq), secs: left, src: 'garden', plot: gq.plot, crop: gq.cropTh, tier: gq.tier, resumed: true });
  }
}

async function leave(uid, socket = null, { grace = 0 } = {}) {
  const room = rooms.get(where.get(uid)); if (!room) return;
  const p = room.players.get(uid); if (!p) return;
  if (socket) p.sockets.delete(socket);
  if (socket && p.sockets.size) return;   // ยังเปิดอีกแท็บ
  if (grace > 0) {   // หลุดเอง (ไม่ได้กดออก): รอให้ต่อใหม่ก่อน
    clearTimeout(p.leaveT);
    p.leaveT = setTimeout(() => { if (!p.sockets.size && room.players.get(uid) === p) leave(uid).catch((e) => console.error('[calm/leave]', e.message)); }, grace);
    return;
  }
  clearTimeout(p.leaveT);
  clearPose(room, p, { silent: true });
  MG.cleanup(p);
  if (p.voice) await VOICE.leaveVoice(room, p, { notify: false }).catch(() => {});   // ตัดสายเสียงทุกคู่ (อีกฝั่งได้ bye)
  await credit(p, Date.now(), { force: true });
  room.players.delete(uid); where.delete(uid);
  await sendRoom(room, 'calm:leave', { id: uid });
  if (!room.players.size) rooms.delete(room.id);
}

function move(socket, msg) {
  const uid = Number(socket.userId); const room = rooms.get(where.get(uid)); const p = room && room.players.get(uid);
  if (!p) return;
  const now = Date.now();
  p.moves = p.moves.filter((t) => now - t < CFG.moveWindowMs);
  if (p.moves.length >= CFG.moveMax) return;
  p.moves.push(now);
  const to = clampPt(msg.x, msg.y); if (!to) return;
  const cur = posAt(p, now);
  p.fx = cur.x; p.fy = cur.y; p.tx = to.x; p.ty = to.y; p.at = now; p.lastSeen = now;
  if (to.x !== cur.x) p.face = to.x > cur.x ? 1 : -1;
  if (p.emote === 'sit') p.emote = null;
  clearPose(room, p);
  sendRoom(room, 'calm:move', { id: uid, x: cur.x, y: cur.y, tx: to.x, ty: to.y, face: p.face }, { about: uid }).catch(() => {});
}
/* ---------------- กิจกรรม: นั่งม้านั่ง/ขอนไม้ · ตกปลา ---------------- */
function clearPose(room, p, { silent = false } = {}) {
  if (!p.pose) return;
  if (p.seat && /^(g\d|t\d[ab])$/.test(p.seat)) MG.onSeatLeft(mgCtxFor(room, p), p.id, p.seat);   // + ลุกจากเบาะในเต็นท์ระหว่างเล่นไพ่   // v1.42.0 ลุกจากโต๊ะปิกนิกระหว่างเกม XO = แพ้ · ยกเลิกคำชวน
  if (p.seat && room.seats) room.seats.delete(p.seat);
  if (p.fish && p.fish.timers) p.fish.timers.forEach(clearTimeout);
  p.pose = null; p.seat = null; p.spot = null; p.fish = null; p.poseHd = null;
  if (!silent) sendRoom(room, 'calm:pose', { id: p.id, pose: null }, { about: p.id }).catch(() => {});
}
function snapTo(p, pt, now) { p.fx = pt.x; p.fy = pt.y; p.tx = pt.x; p.ty = pt.y; p.at = now; }
function sit(socket, msg) {
  const uid = Number(socket.userId); const room = rooms.get(where.get(uid)); const p = room && room.players.get(uid);
  const q = SEAT_BY[String(msg.seat || '')];
  if (!p || !q) return;
  const now = Date.now(); const cur = posAt(p, now);
  if (Math.hypot(cur.x - q.x, (cur.y - q.y) * 1.6) > (/^[ht]\d/.test(q.id) ? NEAR_INSIDE : NEAR)) { realtime.send(socket, 'calm:error', { code: 'FAR', message: /^[ht]\d/.test(q.id) ? 'เดินเข้าไปข้างในก่อนนะ' : 'เดินเข้าไปใกล้ที่นั่งก่อนนะ' }); return; }
  if (!room.seats) room.seats = new Map();
  const by = room.seats.get(q.id);
  if (by && by !== uid) { realtime.send(socket, 'calm:error', { code: 'TAKEN', message: 'มีคนนั่งที่นี่แล้ว' }); return; }
  clearPose(room, p, { silent: true });
  room.seats.set(q.id, uid);
  snapTo(p, q, now); p.pose = 'sit'; p.seat = q.id; p.poseHd = q.hd; p.lastSeen = now;
  sendRoom(room, 'calm:pose', { id: uid, pose: { kind: 'sit', at: q.id, hd: q.hd }, x: q.x, y: q.y }, { about: uid }).catch(() => {});
}
/** ตกปลา: เหวี่ยงเบ็ด → ปลากินเบ็ดหลัง 2.5–7 วิ (เซิร์ฟเวอร์สุ่ม) → ต้องกด "ดึง" ภายใน 2 วิ · เร็ว/ช้าไป = หลุด */
function cast(socket, msg) {
  const uid = Number(socket.userId); const room = rooms.get(where.get(uid)); const p = room && room.players.get(uid);
  const q = SPOT_BY[String(msg.spot || '')];
  if (!p || !q) return;
  const now = Date.now(); const cur = posAt(p, now);
  if (Math.hypot(cur.x - q.x, (cur.y - q.y) * 1.6) > NEAR) { realtime.send(socket, 'calm:error', { code: 'FAR', message: 'เดินไปที่ริมน้ำก่อนนะ' }); return; }
  if (p.fish && !p.fish.done && now - p.fish.castAt < 1500) return;
  const taken = [...room.players.values()].some((o) => o.id !== uid && o.spot === q.id);
  if (taken) { realtime.send(socket, 'calm:error', { code: 'TAKEN', message: 'มีคนตกปลาตรงนี้อยู่ ลองจุดอื่นนะ' }); return; }
  if (p.fish && p.fish.timers) p.fish.timers.forEach(clearTimeout);
  if (p.seat && room.seats) room.seats.delete(p.seat);
  snapTo(p, q, now); p.pose = 'fish'; p.spot = q.id; p.seat = null; p.poseHd = Math.PI; p.poseRod = p.rod || 'bamboo'; p.lastSeen = now;
  const biteAt = now + CFG.fish.biteMinMs + Math.floor(Math.random() * CFG.fish.biteSpanMs);
  const tier = (FISH.ROD_BY_ID[p.poseRod] || FISH.RODS[0]).tier; const H = hardOf(tier);   // ระดับเบ็ดตอนเหวี่ยง → ความยาก
  const f = { castAt: now, biteAt, window: tier === 1 ? CFG.fish.windowMs : H.windowMs, done: false, timers: [], rod: tier };
  p.fish = f;
  f.timers.push(setTimeout(() => { if (p.fish === f && !f.done) for (const s of p.sockets) realtime.send(s, 'calm:bite', {}); }, biteAt - now));
  // ทุ่นตอดหลอก: เวลาสุ่มระหว่าง 0.8 วิหลังเหวี่ยง ถึง 0.7 วิก่อนกินจริง · ดึงตอนนี้ = ก่อนเวลากิน = ปลาหนี (early)
  const nNib = Math.floor(Math.random() * ((tier === 1 ? CFG.fish.nibbleMax : H.nibbleMax) + 1));
  for (let i = 0; i < nNib; i += 1) {
    const lo = 800; const hi = biteAt - now - CFG.fish.nibbleGapMs;
    if (hi <= lo) break;
    const at = lo + Math.floor(Math.random() * (hi - lo));
    f.timers.push(setTimeout(() => { if (p.fish === f && !f.done) for (const s of p.sockets) realtime.send(s, 'calm:nibble', {}); }, at));
  }
  f.timers.push(setTimeout(() => { if (p.fish === f && !f.done) { f.done = true; for (const s of p.sockets) realtime.send(s, 'calm:fishres', { ok: false, reason: 'late' }); } }, biteAt - now + f.window + 50));
  sendRoom(room, 'calm:pose', { id: uid, pose: { kind: 'fish', at: q.id, hd: Math.PI, rod: p.poseRod }, x: q.x, y: q.y }, { about: uid }).catch(() => {});
}
/** ดึงเบ็ดทันเวลา → ทายคำศัพท์ (ระดับตามผลวัดระดับล่าสุดของผู้เล่น · ยังไม่ได้วัด = A1 เหมือน Ranked — ไม่เดาระดับเอง)
 *  ถูก = ได้ปลา + EXP จุดพักใจ + EXP เลเวลหลัก (ตามระดับคำ · เพดานต่อวัน) · ผิด/หมดเวลา = ปลาหลุด แต่เห็นเฉลย */
const QZ = require('./quiz');
const hardOf = (tier) => CFG.rodHard[tier] || CFG.rodHard[1];
async function reel(socket) {
  const uid = Number(socket.userId); const room = rooms.get(where.get(uid)); const p = room && room.players.get(uid);
  if (!p || !p.fish || p.fish.done) return;
  const f = p.fish; const now = Date.now();
  f.done = true; f.timers.forEach(clearTimeout); f.timers = [];
  // ผ่อน 50 ms: ตัวจับเวลาปลากินเบ็ด (นาฬิกา monotonic) กับ Date.now() อาจต่างกันเสี้ยว ms → ดึงทันทีที่ได้ "ปลากินเบ็ด" บางครั้งถูกนับว่าดึงก่อน (คนจริงดึงเร็วขนาดนั้นไม่ได้)
  if (now < f.biteAt - 50) { realtime.send(socket, 'calm:fishres', { ok: false, reason: 'early' }); return; }
  if (now > f.biteAt + f.window) { realtime.send(socket, 'calm:fishres', { ok: false, reason: 'late' }); return; }
  const base = (await require('../ranked/matchService').getUserCefr(uid)).cefr;   // ระดับจากแบบทดสอบวัดระดับ (ไม่มี = A1)
  // เบ็ดดีขึ้น = คำยากขึ้น: มีโอกาส upP ได้คำสูงกว่าระดับตัวเอง 1 ขั้น (สูงสุด C1 · C2 คงเดิม)
  const LV = ['A1', 'A2', 'B1', 'B2', 'C1']; const bi = LV.indexOf(base);
  const cefr = bi >= 0 && Math.random() < hardOf(f.rod).upP ? LV[Math.min(bi + 1, LV.length - 1)] : base;
  if (p.fish !== f) return;   // เดินหนีระหว่างรอฐานข้อมูล
  p.quizUsed = (p.quizUsed || []).slice(-60);
  // ปลา/ขยะที่ติดเบ็ดสุ่มก่อน · ปลาตัวใหญ่ (หายาก–ตำนาน) = โจทย์แบบยากเท่านั้น (เติมคำ/จับคู่) + บอกว่า "ตัวใหญ่!"
  const catchIt = FISH.pick(Math.random, f.rod || 1); const big = FISH.BIG.has(catchIt.rarity);   // เบ็ดดีขึ้น = ตกได้หลายชนิดขึ้น
  const H = hardOf(f.rod);
  const hard = big || Math.random() < H.hardP;   // เบ็ดระดับสูง = โจทย์ยากบ่อยขึ้นแม้ตัวเล็ก
  const type = hard ? (Math.random() < 0.5 ? 'spell' : 'match') : QZ.pickType();
  const q = QZ.build(type, cefr, p.quizUsed);   // หลายแบบ: เลือกความหมาย · เลือกคำอังกฤษ · เติมคำ · จับคู่
  for (const id of q.senses) { const w = require('../endless').bank().byId.get(id); p.quizUsed.push(id, `w:${w.word.toLowerCase()}`); }
  const secs = Math.max(8, Math.round(QZ.SECS[q.type] * H.secsMul));
  f.quiz = { ...q, secs, issuedAt: Date.now(), fish: catchIt };
  f.timers.push(setTimeout(() => { if (p.fish === f && f.quiz && !f.quiz.done) settleQuiz(room, p, f, null).catch((err) => console.error('[calm] quiz timeout', err.message)); }, (secs + CFG.quiz.graceSecs) * 1000));
  for (const s of p.sockets) realtime.send(s, 'calm:quiz', { ...QZ.publicQ(q), secs, big, rod: f.rod });
}
async function answer(socket, msg) {
  const uid = Number(socket.userId); const room = rooms.get(where.get(uid)); const p = room && room.players.get(uid);
  const ans0 = { choice: msg.choice, text: typeof msg.text === 'string' ? msg.text.slice(0, 12) : undefined, pairs: Array.isArray(msg.pairs) ? msg.pairs.slice(0, 3) : undefined };
  if (p && p.gq && !p.gq.done && String(msg.key || '') === p.gq.key) { await settleGarden(room, p, p.gq, ans0); return; }
  const f = p && p.fish; const q = f && f.quiz;
  if (!q || q.done || String(msg.key || '') !== q.key) return;
  await settleQuiz(room, p, f, { choice: msg.choice, text: typeof msg.text === 'string' ? msg.text.slice(0, 12) : undefined, pairs: Array.isArray(msg.pairs) ? msg.pairs.slice(0, 3) : undefined });
}
async function settleQuiz(room, p, f, ans) {
  const q = f.quiz; if (q.done) return; q.done = true;
  f.timers.forEach(clearTimeout); f.timers = [];
  const uid = p.id; const now = Date.now();
  const late = now > q.issuedAt + (q.secs + CFG.quiz.graceSecs) * 1000;
  const ok = !late && ans !== null && QZ.check(q, ans);
  const reveal = QZ.reveal(q);
  if (!ok) {
    for (const s of p.sockets) realtime.send(s, 'calm:fishres', { ok: false, reason: ans === null || late ? 'quiz_time' : 'quiz_wrong', quiz: reveal });
    return;
  }
  const fish = q.fish; const H = hardOf(f.rod); const calmGain = Math.round(fish.exp * H.calmMul);
  const { rows } = await pool.query(`INSERT INTO calm_fish (user_id, fish_id, count) VALUES ($1, $2, 1)
    ON CONFLICT (user_id, fish_id) DO UPDATE SET count = calm_fish.count + 1, last_at = NOW() RETURNING count`, [uid, fish.id]);
  await pool.query(`INSERT INTO user_calm (user_id, exp) VALUES ($1, $2)
    ON CONFLICT (user_id) DO UPDATE SET exp = user_calm.exp + $2, updated_at = NOW()`, [uid, calmGain]);
  // EXP เลเวลหลัก: ตามระดับคำ (เท่าทายศัพท์ไม่รู้จบ) · ตอบเร็วกว่าคนอ่านทัน = ไม่ได้ · เพดานต่อวัน (ไม่ใช่โหมดฟาร์ม)
  const tooFast = now - q.issuedAt < CFG.quiz.minHumanMs;
  const want = tooFast ? 0 : QZ.expOf(q) + H.bonus;   // เบ็ดยากขึ้น = โบนัสมากขึ้น
  const g = await grantExp(uid, want, { reason: 'calm_fish', dailyCap: CFG.quiz.dailyCap });
  const main = { gained: g.gained, levelInfo: g.levelInfo, leveledUp: g.leveledUp, capped: want > 0 && g.gained < want, tooFast };
  const before = p.calmLevel;
  await credit(p, now, { force: true });
  const info = calmLevel(Number((await calmRow(uid)).exp)); p.calmExp = info.exp; p.calmLevel = info.level;
  const out = { id: fish.id, en: fish.en, th: fish.th, rarity: fish.rarity, exp: calmGain, count: rows[0].count, img: fish.img };
  for (const s of p.sockets) { realtime.send(s, 'calm:fishres', { ok: true, fish: out, quiz: reveal, main }); realtime.send(s, 'calm:exp', { calm: info, levelUp: info.level > before }); }
  sendRoom(room, 'calm:caught', { id: uid, fish: { en: fish.en, rarity: fish.rarity } }, { about: uid }).catch(() => {});
  if (info.level > before) {
    sendRoom(room, 'calm:lvl', { id: uid, calm: info.level, ct: info.title }, { about: uid }).catch(() => {});
    require('../modeTitles').syncSoon(uid, ['calm']);
  }
}

/* ---------------- แปลงผัก (v1.41.5 แพตช์เดิม) ---------------- */
// แบบโจทย์ตอนรดน้ำ: หลากหลายกว่าตกปลา (เพิ่ม "เติมคำในประโยค" และ "เรียงตัวอักษร") · เมล็ดระดับสูง = โจทย์แบบยากบ่อยขึ้น (ค่าความยากชุดเดียวกับเบ็ด)
const GARDEN_W = { en2th: 22, th2en: 20, sent: 20, scramble: 14, spell: 14, match: 10 };
const GARDEN_HARD = ['sent', 'scramble', 'spell', 'match'];
/** v1.42.0 (แพตช์เดิม) บริบทสำหรับมินิเกม (services/calm/minigames.js) */
function mgCtxFor(room, p) { return { p, room, nearPt, sendRoom, related, calmExpChanged }; }
function mgCtx(socket) {
  const uid = Number(socket.userId); const room = rooms.get(where.get(uid)); const p = room && room.players.get(uid);
  if (!p) throw new CalmError(409, 'ยังไม่ได้อยู่ในจุดพักใจ', 'NOT_IN_ROOM');
  p.lastSeen = Date.now();
  return mgCtxFor(room, p);
}
function lanCtx(socket) {
  const uid = Number(socket.userId); const room = rooms.get(where.get(uid)); const p = room && room.players.get(uid);
  if (!p) throw new CalmError(409, 'ยังไม่ได้อยู่ในจุดพักใจ', 'NOT_IN_ROOM');
  return { p, room, nearPt, sendRoom };
}
const nearPt = (p, pt, now = Date.now()) => { const c = posAt(p, now); return Math.hypot(c.x - pt.x, (c.y - pt.y) * 1.6) <= NEAR; };
function gardenPlot(socket, msg) {
  const uid = Number(socket.userId); const room = rooms.get(where.get(uid)); const p = room && room.players.get(uid);
  const plot = GARDEN.PLOTS[Number(msg.plot)];
  if (!p) throw new CalmError(409, 'ยังไม่ได้อยู่ในจุดพักใจ', 'NOT_IN_ROOM');
  if (!plot || !Number.isInteger(Number(msg.plot))) throw new CalmError(400, 'ไม่พบแปลงนี้', 'NO_PLOT');
  if (!nearPt(p, plot)) throw new CalmError(400, 'เดินไปที่แปลงผักก่อนนะ', 'FAR');
  return { uid, room, p, plot };
}
async function gardenPlant(socket, msg) {
  const { uid, plot } = gardenPlot(socket, msg);
  const plots = await GARDEN.plant(uid, plot.id, msg.seed);
  realtime.send(socket, 'calm:garden', { plots, seeds: await GARDEN.seedsOf(uid), planted: plot.id });
}
async function gardenWater(socket, msg) {
  const { uid, p, plot } = gardenPlot(socket, msg);
  if ((p.gq && !p.gq.done) || (p.fish && p.fish.quiz && !p.fish.quiz.done)) return;   // ตอบข้อเดิมก่อน
  if (p.fish && !p.fish.done) throw new CalmError(409, 'เก็บเบ็ดก่อนแล้วค่อยรดน้ำนะ', 'BUSY');
  const w = await GARDEN.canWater(uid, plot.id);
  const base = (await require('../ranked/matchService').getUserCefr(uid)).cefr;   // ระดับจากแบบทดสอบวัดระดับ (ไม่มี = A1)
  const H = hardOf(w.seed.tier);
  const LV = ['A1', 'A2', 'B1', 'B2', 'C1']; const bi = LV.indexOf(base);
  const cefr = bi >= 0 && Math.random() < H.upP ? LV[Math.min(bi + 1, LV.length - 1)] : base;
  if (p.gq && !p.gq.done) return;   // กดซ้ำระหว่างรอฐานข้อมูล
  p.quizUsed = (p.quizUsed || []).slice(-60);
  const type = Math.random() < H.hardP ? GARDEN_HARD[Math.floor(Math.random() * GARDEN_HARD.length)] : QZ.pickType(undefined, GARDEN_W);
  const q = QZ.build(type, cefr, p.quizUsed);
  for (const id of q.senses) { const wd = require('../endless').bank().byId.get(id); p.quizUsed.push(id, `w:${wd.word.toLowerCase()}`); }
  const secs = Math.max(8, Math.round(QZ.SECS[q.type] * H.secsMul));
  const gq = { ...q, secs, issuedAt: Date.now(), plot: plot.id, seedId: w.seed.id, cropTh: w.seed.th, tier: w.seed.tier, done: false };
  p.gq = gq;
  gq.timer = setTimeout(() => { if (p.gq === gq && !gq.done) settleGarden(rooms.get(where.get(uid)), p, gq, null).catch((e) => console.error('[calm] garden timeout', e.message)); }, (secs + CFG.quiz.graceSecs) * 1000);
  for (const s of p.sockets) realtime.send(s, 'calm:quiz', { ...QZ.publicQ(q), secs, src: 'garden', plot: plot.id, crop: w.seed.th, tier: w.seed.tier });
}
async function settleGarden(room, p, gq, ans) {
  if (gq.done) return; gq.done = true; clearTimeout(gq.timer);
  const uid = p.id; const now = Date.now();
  const late = now > gq.issuedAt + (gq.secs + CFG.quiz.graceSecs) * 1000;
  const ok = !late && ans !== null && QZ.check(gq, ans);
  const reveal = QZ.reveal(gq);
  const plot = await GARDEN.settleWater(uid, gq.plot, gq.seedId, ok);
  if (!ok || !plot) {
    for (const s of p.sockets) realtime.send(s, 'calm:waterres', { ok: false, reason: ans === null || late ? 'quiz_time' : 'quiz_wrong', quiz: reveal, plot, wrongSec: GCFG.WRONG_SEC });
    return;
  }
  const seed = GCFG.SEED_BY_ID[gq.seedId]; const H = hardOf(seed.tier);
  await pool.query(`INSERT INTO user_calm (user_id, exp) VALUES ($1, $2)
    ON CONFLICT (user_id) DO UPDATE SET exp = user_calm.exp + $2, updated_at = NOW()`, [uid, seed.waterExp]);
  const tooFast = now - gq.issuedAt < CFG.quiz.minHumanMs;
  const want = tooFast ? 0 : QZ.expOf(gq) + H.bonus;
  const g = await grantExp(uid, want, { reason: 'calm_garden', dailyCap: CFG.quiz.dailyCap });
  const main = { gained: g.gained, levelInfo: g.levelInfo, leveledUp: g.leveledUp, capped: want > 0 && g.gained < want, tooFast };
  for (const s of p.sockets) realtime.send(s, 'calm:waterres', { ok: true, quiz: reveal, plot, calmGain: seed.waterExp, main });
  await calmExpChanged(room, p, now);
}
async function gardenHarvest(socket, msg) {
  const { uid, room, p, plot } = gardenPlot(socket, msg);
  const r = await GARDEN.harvest(uid, plot.id);
  for (const s of p.sockets) realtime.send(s, 'calm:harvested', { crop: r.crop, plots: await GARDEN.plotsOf(uid) });
  sendRoom(room, 'calm:harvest', { id: uid, crop: { en: r.crop.en } }, { about: uid }).catch(() => {});
  await calmExpChanged(room, p, Date.now());
}
/** EXP จุดพักใจเพิ่มจากกิจกรรม → ปิดยอดเวลา + แจ้งเลเวลใหม่ (เหมือนตอนตกปลาได้) */
async function calmExpChanged(room, p, now) {
  const before = p.calmLevel;
  await credit(p, now, { force: true });
  const info = calmLevel(Number((await calmRow(p.id)).exp)); p.calmExp = info.exp; p.calmLevel = info.level;
  for (const s of p.sockets) realtime.send(s, 'calm:exp', { calm: info, levelUp: info.level > before });
  if (info.level > before) {
    if (room) sendRoom(room, 'calm:lvl', { id: p.id, calm: info.level, ct: info.title }, { about: p.id }).catch(() => {});
    require('../modeTitles').syncSoon(p.id, ['calm']);
  }
}

/** ชุดของผู้เล่นในห้องเดียวกัน = ชุดที่แต่งไว้จริง ตาม Privacy (ช่อง "Avatar" — ค่าเริ่มต้น ทุกคนดูได้) · ตัวเอง = ชุดของตัวเองเสมอ
 *  ไม่อนุญาต/ยังไม่มี Avatar → null (client ใช้ชุดเริ่มต้น) · ขอได้เฉพาะคนที่อยู่ห้องเดียวกันตอนนี้ */
async function looksFor(viewer, ids) {
  const room = rooms.get(where.get(viewer));
  const want = [...new Set((ids || []).map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 60)
    .filter((id) => room && (id === viewer || room.players.has(id)));
  const out = {};
  if (!want.length) return out;
  // ไม่แคชผลการตรวจ Privacy — เจ้าของเปลี่ยนเป็น "ส่วนตัว" แล้วมีผลทันที (เรียกเฉพาะตอนเข้า/มีคนเข้าห้อง)
  const PV = require('../privacy'); const AV = require('../avatar');
  const { rows } = await pool.query('SELECT * FROM user_avatar WHERE user_id = ANY($1::int[])', [want]);
  const byUser = new Map(rows.map((r) => [r.user_id, r]));
  for (const id of want) {
    let v = null; const r = byUser.get(id);
    if (r) {
      const ok = id === viewer || PV.allowed((await PV.getSettings(id)).avatar, (await PV.relationOf(viewer, id)).relation);
      if (ok) {
        const outfit = Object.fromEntries(Object.entries(AV.rowToOutfit(r)).filter(([, x]) => x));
        if (Object.keys(outfit).length) v = { outfit, colors: await AV.colorsOf(id, Object.values(outfit)) };
      }
    }
    out[id] = v;
  }
  return out;
}
/* ---------------- ร้านเบ็ด (ซื้อด้วย Coin · ครั้งเดียวใช้ถาวร · ไม่มีเงินจริง) ---------------- */
class RodError extends Error { constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; } }
async function rodsOf(uid) {
  const own = new Set((await pool.query('SELECT rod_id FROM calm_rods WHERE user_id = $1', [uid])).rows.map((r) => r.rod_id));
  const eq = (await calmRow(uid)).rod || 'bamboo';
  const bal = (await pool.query('SELECT balance FROM coin_wallets WHERE user_id = $1', [uid])).rows[0];
  return {
    balance: bal ? bal.balance : 0,
    rods: FISH.RODS.map((r) => ({
      id: r.id, tier: r.tier, en: r.en, th: r.th, price: r.price, img: r.img,
      owned: r.price === 0 || own.has(r.id), equipped: eq === r.id,
      hard: (({ windowMs, bonus, calmMul }) => ({ windowMs, bonus, calmMul }))(CFG.rodHard[r.tier] || CFG.rodHard[1]),
      unlocks: FISH.FISH.filter((f) => (f.minRod || 1) === r.tier && r.tier > 1).map((f) => ({ id: f.id, rarity: f.rarity })),   // ไม่บอกชื่อ (ให้ไปตกเอง)
    })),
  };
}
function setRodLive(uid, rodId) { const room = rooms.get(where.get(uid)); const p = room && room.players.get(uid); if (p) p.rod = rodId; }
/** ซื้อเบ็ด: ราคาจาก config เท่านั้น · ล็อกกระเป๋า · ยอดพอ · ซื้อซ้ำไม่ได้ · ตัดเงิน + บันทึก + ใส่ทันที ใน transaction เดียว */
async function buyRod(uid, rodId) {
  const r = FISH.ROD_BY_ID[String(rodId || '')];
  if (!r) throw new RodError('NO_ROD', 'ไม่พบเบ็ดนี้', 404);
  if (r.price === 0) throw new RodError('FREE', 'เบ็ดนี้ใช้ได้อยู่แล้ว', 409);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await require('../coins').ensureWallet(client, uid);
    const w = (await client.query('SELECT balance FROM coin_wallets WHERE user_id = $1 FOR UPDATE', [uid])).rows[0];
    const owned = await client.query('SELECT 1 FROM calm_rods WHERE user_id = $1 AND rod_id = $2', [uid, r.id]);
    if (owned.rows[0]) throw new RodError('ALREADY_OWNED', 'คุณมีเบ็ดนี้แล้ว', 409);
    if (w.balance < r.price) throw new RodError('INSUFFICIENT', `Coin ไม่พอ (มี ${w.balance} · ต้องใช้ ${r.price})`, 402);
    const balance = (await client.query('UPDATE coin_wallets SET balance = balance - $2, updated_at = NOW() WHERE user_id = $1 RETURNING balance', [uid, r.price])).rows[0].balance;
    await client.query(`INSERT INTO coin_transactions (user_id, amount, type, source_key, source_id, description, balance_after)
      VALUES ($1, $2, 'CALM_ROD', $3, $4, $5, $6)`, [uid, -r.price, `rod:${r.id}`, r.id, `ซื้อ${r.th} (จุดพักใจ)`, balance]);
    await client.query('INSERT INTO calm_rods (user_id, rod_id, price_paid) VALUES ($1, $2, $3)', [uid, r.id, r.price]);
    await client.query(`INSERT INTO user_calm (user_id, rod) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET rod = $2, updated_at = NOW()`, [uid, r.id]);
    await client.query('COMMIT');
    setRodLive(uid, r.id);
    return { rod: r.id, price: r.price, balance };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err.code === '23505') throw new RodError('ALREADY_OWNED', 'คุณมีเบ็ดนี้แล้ว', 409);
    throw err;
  } finally { client.release(); }
}
async function equipRod(uid, rodId) {
  const r = FISH.ROD_BY_ID[String(rodId || '')];
  if (!r) throw new RodError('NO_ROD', 'ไม่พบเบ็ดนี้', 404);
  if (r.price > 0 && !(await pool.query('SELECT 1 FROM calm_rods WHERE user_id = $1 AND rod_id = $2', [uid, r.id])).rows[0]) throw new RodError('NOT_OWNED', 'ยังไม่ได้ซื้อเบ็ดนี้', 403);
  await pool.query(`INSERT INTO user_calm (user_id, rod) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET rod = $2, updated_at = NOW()`, [uid, r.id]);
  setRodLive(uid, r.id);
  return { rod: r.id };
}
async function fishDex(uid) {
  const { rows } = await pool.query('SELECT fish_id, count, first_at, last_at FROM calm_fish WHERE user_id = $1', [uid]);
  const have = Object.fromEntries(rows.map((r) => [r.fish_id, r]));
  // สมุดสะสม: ปลาที่ยังไม่เคยได้ = ส่งแค่ระดับความหายาก (ชื่อ/ภาพเปิดเมื่อตกได้ครั้งแรก)
  return FISH.FISH.map((f) => {
    const h = have[f.id];
    if (!h || !h.count) return { id: f.id, rarity: f.rarity, count: 0, img: f.img, minRod: f.minRod || 1 };   // ภาพใช้ทำเงาดำ · บอกว่าต้องใช้เบ็ดระดับไหน
    return { id: f.id, en: f.en, th: f.th, rarity: f.rarity, count: h.count, firstAt: h.first_at, lastAt: h.last_at, about: f.about, example: f.example, img: f.img, minRod: f.minRod || 1 };
  });
}
/** กระดานอันดับจุดพักใจ: by = level (EXP ใจสงบรวม) | fish (จำนวนปลาที่ตกได้ ไม่นับรองเท้าเก่า)
 *  เหมือนกระดานหลัก: บัญชีทดสอบไม่ขึ้น (เจ้าของยังเห็นของตัวเอง) · คะแนนเท่ากัน = ถึงก่อนอยู่สูงกว่า · ส่งเฉพาะชื่อผู้ใช้/เลเวล ไม่มีข้อมูลส่วนตัว */
async function leaderboard(uid, by = 'level') {
  const fish = by === 'fish';
  const base = fish
    ? `SELECT user_id, SUM(count)::int AS score, MAX(last_at) AS at FROM calm_fish WHERE fish_id <> ALL($2::text[]) GROUP BY user_id HAVING SUM(count) > 0`
    : 'SELECT user_id, exp AS score, updated_at AS at FROM user_calm WHERE exp > 0';
  const ranked = `WITH s AS (${base}),
    r AS (SELECT u.id, u.username, s.score, c.exp AS cexp, ROW_NUMBER() OVER (ORDER BY s.score DESC, s.at ASC, u.id ASC) AS rank
            FROM s JOIN users u ON u.id = s.user_id LEFT JOIN user_calm c ON c.user_id = u.id
           WHERE (NOT u.is_test OR u.id = $1))`;
  const row = (r) => { const c = calmLevel(Number(r.cexp) || 0); return { id: r.id, name: r.username, score: Number(r.score), rank: r.rank === null ? null : Number(r.rank), level: c.level, title: c.title, isMe: r.id === uid }; };
  const args = fish ? [uid, FISH.JUNK_IDS] : [uid];   // กระดานนักตกปลาไม่นับขยะทุกชนิด
  const top = (await pool.query(`${ranked} SELECT * FROM r ORDER BY rank LIMIT 50`, args)).rows.map(row);
  let me = top.find((e) => e.isMe) || null;
  if (!me) {
    const m = (await pool.query(`${ranked} SELECT * FROM r WHERE id = $1`, args)).rows[0];
    if (m) me = row(m);
    else { const u = (await pool.query('SELECT u.id, u.username, c.exp AS cexp FROM users u LEFT JOIN user_calm c ON c.user_id = u.id WHERE u.id = $1', [uid])).rows[0]; if (u) me = row({ ...u, score: 0, rank: null }); }
  }
  return { by: fish ? 'fish' : 'level', top, me };
}
function emote(socket, msg) {
  const uid = Number(socket.userId); const room = rooms.get(where.get(uid)); const p = room && room.players.get(uid);
  if (!p || !CFG.emotes.includes(msg.emote)) return;
  const now = Date.now();
  if (now - p.emoteAt < (msg.emote === 'jump' || msg.emote === 'splash' ? 500 : 800)) return;
  p.emote = msg.emote; p.emoteAt = now; p.lastSeen = now;
  sendRoom(room, 'calm:emote', { id: uid, emote: msg.emote }, { about: uid }).catch(() => {});
}
function visibility(socket, msg) {
  const uid = Number(socket.userId); const room = rooms.get(where.get(uid)); const p = room && room.players.get(uid);
  if (!p) return;
  const now = Date.now();
  credit(p, now).catch(() => {});      // ปิดยอดช่วงก่อนเปลี่ยนสถานะ
  p.visible = msg.visible !== false; p.lastSeen = now; p.lastCredit = now;
}

/* ---------------- EXP ใจสงบ ---------------- */
/** สะสมเวลาที่นับได้ (หน้าจอเปิด · ติดต่อล่าสุดไม่เกิน 90 วิ) แล้วบันทึกทุก 60 วิ / ตอนออก */
async function credit(p, now = Date.now(), { force = false } = {}) {
  if (p.capped && p.capDay !== bkkDay(now)) { p.capped = false; p.capUsed = 0; }   // ข้ามวัน (เวลาไทย) → นับใหม่
  const counting = p.visible && now - p.lastSeen <= CFG.exp.maxGapMs && (!CFG.exp.idleMs || now - (p.lastAct || 0) <= CFG.exp.idleMs) && !p.capped;
  if (counting) p.pendMs += Math.max(0, Math.min(now - p.lastCredit, CFG.exp.maxGapMs));
  const rs = rateOf(p, now); const key = `${rs.idle ? 1 : 0}${rs.capped ? 1 : 0}`;
  if (p.rateKey !== key) { p.rateKey = key; const msg = { ...rs, calm: calmLevel(p.calmExp + Math.floor(p.pendMs / (60000 / CFG.exp.perMin))) }; for (const s of p.sockets) realtime.send(s, 'calm:rate', msg); }
  p.lastCredit = now;
  if (!force && now - p.lastPersist < CFG.exp.persistMs) return null;
  p.lastPersist = now;
  if (p.pendMs <= 0) return null;
  const ms = p.pendMs; p.pendMs = 0;
  const per = 60000 / CFG.exp.perMin;   // ms ต่อ 1 EXP
  // เพดานรายวันตัดที่ฐานข้อมูล (กันหลายแท็บ/หลายเครื่องเซิร์ฟเวอร์นับซ้อน) · เวลาที่เกินเพดานไม่ถูกนับ
  const day = bkkDay(now);
  const { rows } = await pool.query(
    `WITH a AS (SELECT GREATEST(0, LEAST($2::bigint, $5::bigint - COALESCE((SELECT CASE WHEN day_key = $4::date THEN day_ms ELSE 0 END FROM user_calm WHERE user_id = $1), 0))) AS ms)
     INSERT INTO user_calm (user_id, exp, carry_ms, total_ms, day_key, day_ms, updated_at)
       SELECT $1, FLOOR(a.ms / $3)::int, MOD(a.ms, $3)::int, a.ms, $4::date, a.ms, NOW() FROM a
     ON CONFLICT (user_id) DO UPDATE SET
       exp = user_calm.exp + FLOOR((user_calm.carry_ms + EXCLUDED.total_ms) / $3)::int,
       carry_ms = MOD(user_calm.carry_ms + EXCLUDED.total_ms, $3)::int,
       total_ms = user_calm.total_ms + EXCLUDED.total_ms,
       day_ms = (CASE WHEN user_calm.day_key = $4::date THEN user_calm.day_ms ELSE 0 END) + EXCLUDED.total_ms,
       day_key = $4::date, updated_at = NOW()
     RETURNING exp, day_ms`, [p.id, Math.round(ms), per, day, CFG.exp.dailyCapMs || Number.MAX_SAFE_INTEGER]);
  p.capDay = day; p.capUsed = Number(rows[0].day_ms);
  if (CFG.exp.dailyCapMs && p.capUsed >= CFG.exp.dailyCapMs) {
    p.capped = true; p.pendMs = 0;
    const rs2 = rateOf(p, now); const k2 = `${rs2.idle ? 1 : 0}1`;
    if (p.rateKey !== k2) { p.rateKey = k2; for (const s of p.sockets) realtime.send(s, 'calm:rate', { ...rs2, calm: calmLevel(p.calmExp) }); }
  }
  const before = p.calmLevel;
  p.calmExp = rows[0].exp; const info = calmLevel(p.calmExp); p.calmLevel = info.level;
  for (const s of p.sockets) realtime.send(s, 'calm:exp', { calm: info, levelUp: info.level > before });
  if (info.level > before) {
    const room = rooms.get(where.get(p.id)); if (room) sendRoom(room, 'calm:lvl', { id: p.id, calm: info.level, ct: info.title }, { about: p.id }).catch(() => {});
    // ถึงขั้นฉายาประจำโหมด (Lv5/15/30) → บันทึกฉายา (ระบบเดิมแจ้ง "ได้ฉายาใหม่" ตอนเปิดแอป · ใส่แสดงได้ที่หน้าฉายา)
    require('../modeTitles').syncSoon(p.id, ['calm']);
  }
  return info;
}
async function tick(now = Date.now()) {
  for (const room of rooms.values()) {
    VOICE.sweep(room, now);
    for (const p of room.players.values()) {
      await credit(p, now).catch((e) => console.error('[calm/exp]', e.message));
      if (now - (p.blockedAt || 0) > 60000) { p.blockedAt = now; blockedSet(p.id).then((b) => { p.blocked = b; }).catch(() => {}); }
    }
  }
}

/* ---------------- แชท ---------------- */
async function chatStatus(uid) {
  const act = await mod.activeRestrictions(uid);
  if (act.find((x) => x.kind === 'chat')) return { ok: false, quickOnly: false };
  return { ok: true, quickOnly: Boolean(act.find((x) => x.kind === 'text')) };
}
async function chat(uid, raw, { quick } = {}) {
  const room = rooms.get(where.get(uid)); const p = room && room.players.get(uid);
  if (!p) throw new CalmError(409, 'ยังไม่ได้อยู่ในจุดพักใจ', 'NOT_IN_ROOM');
  const st = await chatStatus(uid);
  if (!st.ok) throw new CalmError(403, 'ถูกปิดการแชทชั่วคราว', 'RESTRICTED');
  const q = quick ? QUICK_BY_ID[String(quick)] : null;
  if (quick && !q) throw new CalmError(400, 'ไม่พบข้อความสำเร็จรูปนี้', 'BAD_QUICK');
  if (!q && st.quickOnly) throw new CalmError(403, 'ผู้ดูแลจำกัดการพิมพ์ — ส่งได้เฉพาะข้อความสำเร็จรูป', 'QUICK_ONLY');
  if (!q && typeof raw !== 'string') throw new CalmError(400, 'ข้อความไม่ถูกต้อง', 'BAD_INPUT');
  const text0 = q ? q.text : raw.replace(/\s+/g, ' ').trim();
  if (!text0) throw new CalmError(400, 'พิมพ์ข้อความก่อนส่ง', 'EMPTY');
  if (text0.length > CFG.chat.maxLen) throw new CalmError(400, `ยาวได้ไม่เกิน ${CFG.chat.maxLen} ตัวอักษร`, 'TOO_LONG');
  const T = Date.now(); const r = p.chat;
  if (T - r.last < CFG.chat.minIntervalMs) throw new CalmError(429, 'ส่งเร็วเกินไป รอสักครู่', 'RATE');
  r.times = r.times.filter((x) => T - x < CFG.chat.burstWindowMs);
  if (r.times.length >= CFG.chat.burst) throw new CalmError(429, 'ส่งข้อความถี่เกินไป พักสักครู่นะ', 'RATE');
  let text = text0; let flagged = null;
  if (!q) {
    const f = chatFilter.filter(text0);
    if (f.block) {
      await mod.logChat({ roomId: room.id, userId: uid, mode: 'calm', kind: 'text', content: text0, flagged: f.flags[0] || 'blocked' });
      r.last = T; r.times.push(T);
      await mod.maybeAutoMute(uid);
      throw new CalmError(400, f.flags.includes('contact') ? 'ส่งไม่ได้: ห้ามแชร์ลิงก์ เบอร์โทร อีเมล หรือช่องทางติดต่อส่วนตัว เพื่อความปลอดภัย' : 'ส่งข้อความนี้ไม่ได้', 'FILTERED');
    }
    text = f.text; flagged = f.flags.find((x) => x === 'profanity' || x === 'spam') || null;
  }
  if (text === r.lastText && T - r.lastAt < CFG.chat.dupWindowMs) throw new CalmError(429, 'ส่งข้อความซ้ำเดิม', 'DUPLICATE');
  r.last = T; r.times.push(T); r.lastText = text; r.lastAt = T;
  const logId = await mod.logChat({ roomId: room.id, userId: uid, mode: 'calm', kind: q ? 'phrase' : 'text', content: text, flagged, delivered: room.players.size - 1 });
  if (flagged) await mod.maybeAutoMute(uid);
  const m = { id: Number(logId), uid, name: p.name, text, at: new Date(T).toISOString() };
  room.chat.push(m); if (room.chat.length > CFG.chat.history) room.chat.shift();
  p.lastSeen = T;
  await sendRoom(room, 'calm:chat', { message: m }, { about: uid });
  let nyWish = null;   // v1.43.0 (รอบ 7) รางวัลลับปีใหม่ (พิมพ์เองเท่านั้น · ไม่ติดธง) — แจ้งเฉพาะผู้ส่ง
  if (!q && !flagged) { try { nyWish = await require('../nySecretWish').onChat(uid, text, 'calm'); } catch (err) { console.error('[ny-wish]', err.message); } }
  return { message: m, masked: flagged === 'profanity', nyWish };
}
/** รายงานข้อความในจุดพักใจ (หลักฐาน = world_chat_log mode calm) */
async function report(uid, msgId, reason, details) {
  const id = Number(msgId);
  if (!Number.isInteger(id) || id <= 0) throw new CalmError(400, 'ข้อความไม่ถูกต้อง', 'BAD_INPUT');
  const { rows } = await pool.query("SELECT id, user_id, content, room_id FROM world_chat_log WHERE id = $1 AND mode = 'calm'", [id]);
  const m = rows[0];
  if (!m) throw new CalmError(404, 'ไม่พบข้อความนี้', 'NOT_FOUND');
  if (m.user_id === uid) throw new CalmError(400, 'รายงานข้อความของตัวเองไม่ได้', 'SELF');
  const why = REPORT_REASONS.includes(reason) ? reason : 'other';
  const out = await mod.report({ reporterId: uid, reportedId: m.user_id, reason: why, details: `[จุดพักใจ log#${id}] ${String(details || '').slice(0, 300)}`.trim(), roomId: m.room_id });
  if (out.limited) throw new CalmError(429, 'รายงานบ่อยเกินไป ลองใหม่ภายหลัง', 'RATE');
  return { ok: true };
}

async function me(uid) {
  const c = await calmRow(uid);
  let online = 0; for (const r of rooms.values()) online += r.players.size;
  return { calm: calmLevel(c.exp), totalMinutes: Math.floor(Number(c.total_ms) / 60000), online, perMin: CFG.exp.perMin, fish: await fishDex(uid) };
}

/* ---------------- v1.42.0 (แพตช์เดิม) ชวนเพื่อนในแชทโลกมาจุดพักใจ ----------------
   ข้อความแบบฟอร์มคงที่จากเซิร์ฟเวอร์ (ไม่มีข้อความพิมพ์เอง · ไม่มีอีเมล/เบอร์/ตำแหน่ง) + รหัสห้อง (C + เลขห้อง)
   ผ่านกติกาแชทโลกทั้งหมด (ต้องเปิดแชท · ถูกปิดแชท = ส่งไม่ได้ · จำกัดอัตรา) + ชวนได้ 1 ครั้ง/2 นาที/คน · ต้องอยู่ในจุดพักใจก่อน */
const INVITE_GAP_MS = 2 * 60 * 1000;
const inviteAt = new Map();
const calmRef = (n) => `C${String(n).padStart(3, '0')}`;
async function invite(uid) {
  uid = Number(uid);
  const room = rooms.get(where.get(uid));
  if (!room || !room.players.has(uid)) throw new CalmError(409, 'เข้าจุดพักใจก่อนแล้วค่อยชวนเพื่อนนะ', 'NOT_IN_CALM');
  const wait = INVITE_GAP_MS - (Date.now() - (inviteAt.get(uid) || 0));
  if (wait > 0) throw new CalmError(429, `ชวนได้อีกครั้งใน ${Math.ceil(wait / 1000)} วินาที`, 'INVITE_WAIT');
  const WC = require('../worldChat');
  let msg;
  try { msg = await WC.postInvite(uid, { kind: 'calm', ref: calmRef(room.n), text: `มาพักใจด้วยกันที่จุดพักใจ ห้อง ${room.n} นะ — ตกปลา ปลูกผัก เล่นมินิเกมคำศัพท์กัน` }); }
  catch (e) { if (e instanceof WC.ChatError) throw new CalmError(e.status || 400, e.message, e.code || 'CHAT'); throw e; }
  inviteAt.set(uid, Date.now());
  return { ok: true, room: room.n, ref: calmRef(room.n), messageId: msg && msg.message ? Number(msg.message.id) : null, nextInSec: INVITE_GAP_MS / 1000 };
}
/** สถานะห้องสำหรับการ์ดคำเชิญ — มีแค่ เปิดอยู่ไหม / จำนวนคน / ความจุ (ไม่มีชื่อหรือข้อมูลผู้เล่น) */
function roomInfo(n) {
  n = Number(n);
  if (!Number.isInteger(n) || n < 1 || n > 999) throw new CalmError(400, 'ไม่พบห้องนี้', 'BAD_ROOM');
  const r = roomByNo(n);
  return { room: n, open: Boolean(r), count: r ? r.players.size : 0, cap: CFG.cap, full: Boolean(r && r.players.size >= CFG.cap) };
}

/* ---------------- WebSocket ---------------- */
function onMessage(socket, msg) {
  if (!msg || typeof msg.type !== 'string' || !msg.type.startsWith('calm:')) return false;
  const run = (fn) => Promise.resolve().then(fn).catch((e) => {
    const known = e instanceof CalmError || e instanceof VOICE.VoiceError || e instanceof GARDEN.GardenError || e instanceof LANTERN.LanternError || e instanceof MG.MgError;
    realtime.send(socket, 'calm:error', { code: e.code || 'ERROR', message: known ? e.message : 'เกิดข้อผิดพลาด' });
    if (!known) console.error('[calm]', e.message);
  });
  if (!/^calm:(vis|ping|join|leave|pong)$/.test(msg.type)) {   // v1.43.0 มีการกระทำจริง → นับเวลาพักใจต่อ (กัน AFK)
    const rm = rooms.get(where.get(Number(socket.userId))); const pl = rm && rm.players.get(Number(socket.userId));
    if (pl) { const was = Boolean(CFG.exp.idleMs) && Date.now() - (pl.lastAct || 0) > CFG.exp.idleMs; pl.lastAct = Date.now(); if (was) { pl.lastCredit = pl.lastAct; credit(pl, pl.lastAct).catch(() => {}); } }
  }
  if (msg.type.startsWith('calm:voice:')) { run(() => VOICE.handle(lanCtx(socket), msg)); return true; }   // v1.43.0 (แพตช์เดิม) คุยเสียง — ส่งสัญญาณ/สถานะเท่านั้น
  if (msg.type.startsWith('calm:mg:')) { run(() => MG.handle(mgCtx(socket), msg)); return true; }   // v1.42.0 (แพตช์เดิม) มินิเกม
  switch (msg.type) {
    case 'calm:join': run(() => join(socket, msg)); break;
    case 'calm:leave': run(() => leave(Number(socket.userId), socket)); break;
    case 'calm:move': move(socket, msg); break;
    case 'calm:emote': emote(socket, msg); break;
    case 'calm:seat': sit(socket, msg); break;
    case 'calm:fish': cast(socket, msg); break;
    case 'calm:reel': run(() => reel(socket)); break;
    case 'calm:answer': run(() => answer(socket, msg)); break;
    case 'calm:plant': run(() => gardenPlant(socket, msg)); break;
    case 'calm:water': run(() => gardenWater(socket, msg)); break;
    case 'calm:harvest': run(() => gardenHarvest(socket, msg)); break;
    case 'calm:vis': visibility(socket, msg); break;
    case 'calm:lan:take': run(() => LANTERN.take(lanCtx(socket))); break;   // v1.42.0 (แพตช์เดิม) ลอยโคมคืนที่ 31
    case 'calm:lan:ans': run(() => LANTERN.answer(lanCtx(socket), msg)); break;
    case 'calm:lan:release': run(() => LANTERN.release(lanCtx(socket), msg)); break;
    case 'calm:ping': {   // v1.41.5 ตอบกลับเสมอ → หน้าเว็บรู้ว่าการเชื่อมต่อยังใช้ได้ · in:false = เซิร์ฟเวอร์ไม่มีตัวเราในห้องแล้ว (ต้องเข้าใหม่)
      const room = rooms.get(where.get(Number(socket.userId))); const p = room && room.players.get(Number(socket.userId));
      if (p) p.lastSeen = Date.now();
      realtime.send(socket, 'calm:pong', { n: Number(msg.n) || 0, in: Boolean(p && p.sockets.has(socket)) }); break;
    }
    case 'calm:chat': run(async () => { const r = await chat(Number(socket.userId), msg.text, { quick: msg.quick }); realtime.send(socket, 'calm:sent', { cid: String(msg.cid || '').slice(0, 40), masked: r.masked, ...(r.nyWish ? { nyWish: r.nyWish } : {}) }); }); break;
    default: return false;
  }
  return true;
}
let timer = null;
VOICE.bind({ posAt, sendRoom, related, realtime, rooms, where });
function init() {
  realtime.registerMessageHandler(onMessage);
  realtime.registerDisconnectHandler((uid, socket) => { leave(Number(uid), socket, { grace: CFG.rejoinGraceMs }).catch((e) => console.error('[calm/leave]', e.message)); });
  timer = setInterval(() => { tick().catch(() => {}); }, CFG.exp.tickMs); timer.unref();
}
function _reset() { LANTERN._reset(); VOICE._reset(); inviteAt.clear(); for (const r of rooms.values()) for (const p of r.players.values()) clearTimeout(p.leaveT); rooms.clear(); where.clear(); roomSeq = 0; }

module.exports = { VOICE, invite, roomInfo, calmRef, INVITE_GAP_MS, _inviteAt: inviteAt, MG, INSIDE, INSIDE_SEATS, PARK, init, CFG, GARDEN, GARDEN_W, REPORT_REASONS, leaderboard, rodsOf, buyRod, equipRod, RodError, SEATS, SPOTS, BENCHES, CAMPFIRE, SHOP, looksFor, fishDex, calmLevel, needFor, clampPt, posAt, me, chat, report, join, leave, credit, tick, rooms, where, CalmError, _reset, _onMessage: onMessage };
