/*
  v1.31.0 ดูโฆษณาแลก EXP x2 (Google Ad Manager · Rewarded ads for web)
  - ปิดอยู่จนกว่าจะตั้ง ADS_REWARDED_UNIT (รหัส Ad unit จาก Ad Manager เช่น /1234567/eq_rewarded_exp) — ไม่มีปุ่ม/โฆษณาปลอม
  - ผู้ใช้มีเด็กต่ำกว่า 13 ปี (เจ้าของยืนยัน 6 ธ.ค.) และแอปไม่เก็บอายุ → ขอโฆษณาแบบ "เด็ก" (tagForAgeTreatment: 1) + ไม่ปรับตามบุคคล กับทุกคน
  - เว็บไม่มีการยืนยันฝั่งเซิร์ฟเวอร์ (SSV มีเฉพาะแอป) → กันโกงด้วย: โทเคนจากเซิร์ฟเวอร์ใช้ครั้งเดียว · ต้องผ่านเวลาดูขั้นต่ำ · วันละไม่เกิน PER_DAY ครั้ง
*/
const ADBOOST = {
  MULT: 2,                     // EXP x2
  MINUTES: 30,                 // นานต่อการดู 1 ครั้ง
  PER_DAY: 3,                  // ครั้งต่อวัน (เวลาไทย)
  MIN_WATCH_MS: 8000,          // ขอรับรางวัลได้หลังเริ่มขอโฆษณาอย่างน้อยเท่านี้ (โฆษณาสั้นสุดราว 5–15 วิ + เวลาโหลด)
  SESSION_TTL_MS: 10 * 60 * 1000,
  // ไม่คูณ: รางวัลที่กดรับ/โบนัสคงที่/การแก้ไขโดยระบบ (คูณเฉพาะ EXP จากการเรียน/เล่น)
  EXCLUDE: new Set(['online_reward', 'streak', 'daily_quest', 'raid', 'xmas_checkin', 'xmas_quest', 'ny70_checkin', 'ny70_quest', 'admin', 'restricted', 'surrender', 'disconnect', 'hp_zero']),
  EXCLUDE_PREFIX: ['admin', 'event', 'xmas_', 'refund', 'correction'],
};
const UNIT_RE = /^\/\d{3,20}(\/[A-Za-z0-9._-]{1,100}){1,5}$/;
function adUnit() {
  if (String(process.env.ADS_ENABLED || '').toLowerCase() === 'off') return null;
  const u = String(process.env.ADS_REWARDED_UNIT || '').trim();
  return UNIT_RE.test(u) ? u : null;
}
function boostable(reason) {
  const r = String(reason || '');
  return !ADBOOST.EXCLUDE.has(r) && !ADBOOST.EXCLUDE_PREFIX.some((p) => r.startsWith(p));
}
module.exports = { ADBOOST, adUnit, boostable, UNIT_RE };
