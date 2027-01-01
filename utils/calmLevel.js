'use strict';
/*
  v1.41.0 เลเวลใจสงบ (จุดพักใจ) — แยกจากเลเวลหลัก · ใช้ร่วมกันระหว่าง services/calm (ล็อบบี้) และ services/modeTitles (ฉายาประจำโหมด)
  EXP ขึ้นทุกวินาที (1 EXP/วินาที) · Lv L → L+1 ใช้ (40 + 20·L) × 6 EXP (Lv1→2 = 6 นาที · Lv10→11 = 24 นาที — เวลาต่อเลเวลเท่าเดิม)
  v1.41.0 เดิม 10 EXP/นาที → migration 111 คูณ EXP ที่มีอยู่ × 6 (เลเวลไม่ลด)
  ฉายาบนป้ายชื่อในจุดพักใจไล่ตามเลเวล (แทนคำว่า "ใจสงบ N") · 3 ขั้นบนสุดเป็นฉายาประจำโหมด calm-1..3 (ใส่แสดงที่อื่นได้ — config/modeTitles.js)
*/
function needFor(level) { return (40 + 20 * level) * 6; }
// [เลเวลขั้นต่ำ, ชื่อฉายา] — ขั้นที่ Lv5 / 15 / 30 ต้องตรงกับ config/modeTitles.js (calm)
const LADDER = [[1, 'Quiet Visitor'], [3, 'Garden Stroller'], [5, 'Peaceful Soul'], [15, 'Serene Spirit'], [30, 'Zen Master']];
function titleFor(level) { let t = LADDER[0][1]; for (const [lv, name] of LADDER) if (level >= lv) t = name; return t; }
// v1.41.1 เพดานเลเวลจุดพักใจ = 1000 (ถึงแล้ว EXP ยังสะสมต่อในฐานข้อมูล/กระดานอันดับ แต่เลเวลหยุด · max = true)
const MAX_LEVEL = 1000;
function calmLevel(exp) {
  const total = Math.max(0, Math.floor(exp || 0));
  let level = 1; let rest = total;
  while (level < MAX_LEVEL && rest >= needFor(level)) { rest -= needFor(level); level += 1; }
  if (level >= MAX_LEVEL) return { level: MAX_LEVEL, into: needFor(MAX_LEVEL), need: needFor(MAX_LEVEL), exp: total, title: titleFor(MAX_LEVEL), max: true };
  return { level, into: rest, need: needFor(level), exp: total, title: titleFor(level) };
}
/** EXP รวมที่ต้องใช้ถึงเลเวล L (ใช้ในเทสต์/เอกสาร) */
function expToReach(L) { let n = 0; for (let l = 1; l < Math.min(L, MAX_LEVEL); l += 1) n += needFor(l); return n; }
module.exports = { needFor, calmLevel, titleFor, expToReach, LADDER, MAX_LEVEL };
