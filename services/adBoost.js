/*
  v1.31.0 ดูโฆษณาแลก EXP x2 — ฝั่งเซิร์ฟเวอร์ (userId จาก token เท่านั้น)
  start(userId)        → โทเคนใช้ครั้งเดียว (ต้องเปิดระบบ · ไม่มี x2 ค้างอยู่ · ยังไม่ครบโควตาวันนี้)
  grant(userId, token) → เมื่อโฆษณาแจ้ง "ได้รางวัล" (rewardedSlotGranted) · ตรวจโทเคน/เวลาดูขั้นต่ำ/โควตาอีกครั้งใน transaction
  multiplier(db, userId, reason) → 2 ถ้ามี x2 ที่ยังไม่หมดเวลาและเหตุผลนี้คูณได้ · ไม่งั้น 1
*/
const crypto = require('crypto');
const pool = require('../config/db');
const { ADBOOST, adUnit, boostable } = require('../config/adBoost');

class AdBoostError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code; } }
const BKK_DAY = "(NOW() AT TIME ZONE 'Asia/Bangkok')::date";

async function active(db, userId) {
  return (await db.query('SELECT mult, starts_at, ends_at FROM exp_boosts WHERE user_id = $1 AND ends_at > NOW() ORDER BY ends_at DESC LIMIT 1', [userId])).rows[0] || null;
}
async function usedToday(db, userId) {
  return (await db.query(`SELECT COUNT(*)::int AS n FROM exp_boosts WHERE user_id = $1 AND day = ${BKK_DAY}`, [userId])).rows[0].n;
}

async function status(userId) {
  const unit = adUnit();
  const [a, used] = await Promise.all([active(pool, userId), usedToday(pool, userId)]);
  return {
    enabled: Boolean(unit), adUnit: unit, mult: ADBOOST.MULT, minutes: ADBOOST.MINUTES, perDay: ADBOOST.PER_DAY,
    usedToday: used, left: Math.max(0, ADBOOST.PER_DAY - used),
    active: a ? { mult: a.mult, startsAt: a.starts_at, endsAt: a.ends_at } : null,
    serverTime: new Date().toISOString(),
  };
}

async function start(userId) {
  if (!adUnit()) throw new AdBoostError(404, 'ยังไม่เปิดใช้การดูโฆษณาแลก EXP', 'DISABLED');
  if (await active(pool, userId)) throw new AdBoostError(409, 'EXP x2 ยังทำงานอยู่ — ดูได้อีกเมื่อหมดเวลา', 'ACTIVE');
  if (await usedToday(pool, userId) >= ADBOOST.PER_DAY) throw new AdBoostError(429, `วันนี้ใช้ครบ ${ADBOOST.PER_DAY} ครั้งแล้ว พรุ่งนี้มาใหม่นะ`, 'DAILY_LIMIT');
  const id = crypto.randomBytes(18).toString('base64url');
  // โทเคนเก่าที่ยังไม่ได้ใช้ของผู้ใช้นี้ → หมดอายุ (มีได้ทีละ 1)
  await pool.query("UPDATE ad_reward_sessions SET status = 'expired' WHERE user_id = $1 AND status = 'pending'", [userId]);
  await pool.query('INSERT INTO ad_reward_sessions (id, user_id) VALUES ($1, $2)', [id, userId]);
  return { token: id, adUnit: adUnit(), minWatchMs: ADBOOST.MIN_WATCH_MS };
}

async function grant(userId, token) {
  if (!adUnit()) throw new AdBoostError(404, 'ยังไม่เปิดใช้การดูโฆษณาแลก EXP', 'DISABLED');
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{20,40}$/.test(token)) throw new AdBoostError(400, 'โทเคนไม่ถูกต้อง', 'BAD_TOKEN');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId]);   // กันหลายแท็บรับพร้อมกัน
    const s = (await client.query('SELECT status, created_at, NOW() - created_at AS age FROM ad_reward_sessions WHERE id = $1 AND user_id = $2', [token, userId])).rows[0];
    if (!s) throw new AdBoostError(404, 'ไม่พบรายการดูโฆษณานี้', 'NO_SESSION');
    if (s.status === 'granted') throw new AdBoostError(409, 'รับรางวัลของโฆษณานี้ไปแล้ว', 'ALREADY');
    if (s.status !== 'pending') throw new AdBoostError(410, 'รายการดูโฆษณานี้หมดอายุแล้ว', 'EXPIRED');
    const ageMs = Date.now() - new Date(s.created_at).getTime();
    if (ageMs > ADBOOST.SESSION_TTL_MS) { await client.query("UPDATE ad_reward_sessions SET status = 'expired' WHERE id = $1", [token]); await client.query('COMMIT'); throw new AdBoostError(410, 'รายการดูโฆษณานี้หมดอายุแล้ว', 'EXPIRED'); }
    if (ageMs < ADBOOST.MIN_WATCH_MS) throw new AdBoostError(425, 'ยังดูโฆษณาไม่ครบ', 'TOO_SOON');
    if (await active(client, userId)) throw new AdBoostError(409, 'EXP x2 ยังทำงานอยู่', 'ACTIVE');
    if (await usedToday(client, userId) >= ADBOOST.PER_DAY) throw new AdBoostError(429, `วันนี้ใช้ครบ ${ADBOOST.PER_DAY} ครั้งแล้ว`, 'DAILY_LIMIT');
    await client.query("UPDATE ad_reward_sessions SET status = 'granted', granted_at = NOW() WHERE id = $1", [token]);
    await client.query(`INSERT INTO exp_boosts (user_id, session_id, mult, day, ends_at) VALUES ($1, $2, $3, ${BKK_DAY}, NOW() + make_interval(mins => $4))`,
      [userId, token, ADBOOST.MULT, ADBOOST.MINUTES]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally { client.release(); }
  return status(userId);
}

/** ตัวคูณ EXP ตอนนี้ (ใช้ใน utils/exp.js และจุดที่ให้ EXP ตรง) */
async function multiplier(db, userId, reason) {
  if (!boostable(reason)) return 1;
  try {
    const a = await active(db || pool, userId);
    return a ? Math.max(1, Number(a.mult) || 1) : 1;
  } catch (_) { return 1; }   // ตารางยังไม่มี (ก่อน migration) → ไม่คูณ
}

module.exports = { AdBoostError, status, start, grant, multiplier, active };
