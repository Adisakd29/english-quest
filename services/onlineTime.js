/*
  v1.30.0 รางวัลออนไลน์ประจำวัน — "ออนไลน์นานแล้วได้รางวัลประจำวัน" (คำขอเจ้าของ 5 ธ.ค. 2569)
  - หน้าเว็บ (public/js/online.js) ส่งสัญญาณ POST /api/online/beat ทุก ~60 วินาที เฉพาะตอนแท็บแสดงอยู่และมีการใช้งานภายใน 3 นาที
  - เซิร์ฟเวอร์เป็นผู้นับ: บวกเวลาจริงที่ผ่านไปตั้งแต่สัญญาณก่อนหน้า (สูงสุด 70 วิ/ครั้ง) · ห่างเกิน 100 วิ = เริ่มช่วงใหม่ (ไม่นับช่วงที่หายไป)
    คำสั่ง SQL เดียวแบบ atomic → ส่งถี่ / หลายแท็บ / หลายเครื่องพร้อมกัน ไม่ทำให้นับเร็วกว่าเวลาจริง · หน้าเว็บส่งจำนวนเวลามาเองไม่ได้
  - ขั้นรางวัล (config/onlineTime.js) แสดงเป็นเควสต์รายวันในหน้าแรก · กดรับได้เมื่อเวลาถึง · ครั้งเดียวต่อขั้นต่อวัน (EXP exp_awards + Coin coin_transactions key ไม่ซ้ำ)
  - วันตามเวลาไทย · ขั้นที่ไม่ได้กดรับภายในวันนั้นหมดอายุพร้อมรีเซ็ตเที่ยงคืน
*/
const pool = require('../config/db');
const CFG = require('../config/onlineTime');
const { RULES } = require('../config/coinRewards');
const { grantOnce } = require('../utils/exp');
const coins = require('./coins');

class OnlineError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}
const DAY_SQL = "(NOW() AT TIME ZONE 'Asia/Bangkok')::date";
const key = (day, tier) => `ol:${day}:${tier}`;

/** บันทึกสัญญาณ → วินาทีสะสมของวันนี้ · start = เริ่มช่วงใหม่ (เพิ่งเปิด/กลับมาจากแอปอื่น/หายไปนาน) ไม่นับเวลาก่อนหน้า */
async function beat(userId, { start = false } = {}) {
  const r = await pool.query(
    `INSERT INTO online_time_daily (user_id, day, seconds, last_beat) VALUES ($1, ${DAY_SQL}, 0, NOW())
     ON CONFLICT (user_id, day) DO UPDATE SET
       seconds = LEAST(86400, online_time_daily.seconds + CASE
         WHEN NOT $4 AND NOW() - online_time_daily.last_beat <= make_interval(secs => $2) AND NOW() >= online_time_daily.last_beat
           THEN LEAST($3, FLOOR(EXTRACT(EPOCH FROM NOW() - online_time_daily.last_beat)))::int
         ELSE 0 END),
       last_beat = GREATEST(online_time_daily.last_beat, NOW())
     RETURNING seconds, to_char(day, 'YYYY-MM-DD') AS day`,
    [userId, CFG.GAP_S, CFG.MAX_STEP_S, start === true]);
  return r.rows[0];
}

async function today(userId) {
  const r = await pool.query(`SELECT seconds FROM online_time_daily WHERE user_id = $1 AND day = ${DAY_SQL}`, [userId]);
  const d = await pool.query(`SELECT to_char(${DAY_SQL}, 'YYYY-MM-DD') AS day`);
  return { seconds: r.rows[0] ? r.rows[0].seconds : 0, day: d.rows[0].day };
}

async function claimedSet(userId, day) {
  const r = await pool.query('SELECT award_key FROM exp_awards WHERE user_id = $1 AND award_key LIKE $2', [userId, `ol:${day}:%`]);
  return new Set(r.rows.map((x) => x.award_key.split(':')[2]));
}

/** เควสต์ออนไลน์ (รูปแบบเดียวกับเควสต์รายวันใน /api/lobby) */
function buildQuests(seconds, claimed) {
  const mins = Math.floor(seconds / 60);
  return CFG.TIERS.map((t) => {
    const done = mins >= t.minutes;
    const isClaimed = claimed.has(t.id);
    return {
      id: t.id, kind: 'online', title: `ออนไลน์ครบ ${t.minutes} นาที`, desc: 'นับเฉพาะตอนอยู่ในแอปและใช้งานอยู่ · สลับไปแอปอื่นหรือไม่ขยับเกิน 3 นาทีหยุดนับ',
      progress: Math.min(mins, t.minutes), goal: t.minutes, unit: 'นาที', nav: 'learn',
      done, claimed: isClaimed, state: isClaimed ? 'claimed' : done ? 'ready' : 'progress', reward: { exp: t.exp, coins: t.coins },
    };
  });
}

async function quests(userId) {
  const t = await today(userId);
  return buildQuests(t.seconds, await claimedSet(userId, t.day));
}

async function status(userId) {
  const t = await today(userId);
  const claimed = await claimedSet(userId, t.day);
  return { day: t.day, seconds: t.seconds, minutes: Math.floor(t.seconds / 60), quests: buildQuests(t.seconds, claimed), beatMs: CFG.BEAT_MS, idleMs: CFG.IDLE_MS };
}

async function beatStatus(userId, opts = {}) {
  const b = await beat(userId, opts);
  const claimed = await claimedSet(userId, b.day);
  const qs = buildQuests(b.seconds, claimed);
  return { day: b.day, seconds: b.seconds, minutes: Math.floor(b.seconds / 60), ready: qs.filter((q) => q.state === 'ready').map((q) => q.id), quests: qs };
}

async function claim(userId, tierId) {
  const tier = CFG.TIERS.find((t) => t.id === tierId);
  if (!tier) throw new OnlineError(404, 'ไม่พบรางวัลนี้', 'NOT_FOUND');
  const t = await today(userId);
  if (Math.floor(t.seconds / 60) < tier.minutes) throw new OnlineError(409, `ยังออนไลน์ไม่ครบ ${tier.minutes} นาที`, 'NOT_YET');
  const k = key(t.day, tier.id);
  const exp = await grantOnce(userId, k, tier.exp, { reason: 'online_reward' });
  if (exp.already) return { already: true, exp: 0, coins: 0 };
  const c = await coins.grant(userId, { type: 'ONLINE_TIME', key: k, amount: tier.coins, sourceId: t.day, description: `${RULES.ONLINE_TIME.th}: ครบ ${tier.minutes} นาที` });
  const w = await coins.wallet(userId).catch(() => null);
  return { already: false, exp: exp.gained, coins: c.granted ? c.amount : 0, balance: w ? w.balance : null, levelInfo: exp.levelInfo, leveledUp: exp.leveledUp };
}

module.exports = { OnlineError, CFG, beat, beatStatus, status, quests, claim, buildQuests };
