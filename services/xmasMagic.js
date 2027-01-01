/*
  v1.33.0 Christmas Magic Words — ฝั่งเซิร์ฟเวอร์
  - เงื่อนไข: ระหว่างกิจกรรมคริสต์มาส (สถานะ active) + flag christmas_magic_words เปิด
    + ข้อความแชทโลกที่ "พิมพ์เอง" ผ่านตัวกรองโดยไม่ติดธง และมีคำว่า "Merry Christmas" (ไม่สนตัวพิมพ์)
  - รางวัล: ธีมคริสต์มาสถาวร (user_themes 'christmas-2026') — ครั้งเดียวต่อบัญชี (PRIMARY KEY) · บันทึกพร้อมกันใน transaction เดียว
  - userId จาก token เท่านั้น (ผ่าน worldChat.post) · ไม่มี endpoint ให้ขอรางวัลตรง ๆ
*/
const pool = require('../config/db');
const X = require('../config/christmas');
const XS = require('./christmas');
const { PREMIUM_THEMES } = require('../config/events');

const M = X.MAGIC;
const theme = () => PREMIUM_THEMES[M.themeId];

async function activeNow() {
  const s = await XS.loadSettings();
  return { s, active: XS.statusOf(s) === 'active' && Boolean(s.flags.christmas_magic_words), status: XS.statusOf(s) };
}

async function status(userId) {
  const { s, active } = await activeNow();
  const row = userId ? (await pool.query('SELECT claimed_at FROM xmas_magic_words WHERE user_id = $1', [userId])).rows[0] : null;
  const owns = userId ? Boolean((await pool.query('SELECT 1 FROM user_themes WHERE user_id = $1 AND theme_id = $2', [userId, M.themeId])).rows[0]) : false;
  return {
    id: M.id, active, flag: Boolean(s.flags.christmas_magic_words), startsAt: s.startsAt, endsAt: s.endsAt,
    claimed: Boolean(row) || owns, claimedAt: row ? row.claimed_at : null,
    sample: M.sample, keyword: 'Merry Christmas', themeId: M.themeId, themeName: theme() ? theme().name : 'คริสต์มาส',
  };
}

/** เรียกจาก worldChat.post หลังบันทึกข้อความที่พิมพ์เองและไม่ติดธงแล้ว · คืน { granted } เมื่อได้รางวัลครั้งนี้ */
async function onWorldChat(userId, text, messageId) {
  if (!M.pattern.test(String(text || ''))) return null;
  const { active } = await activeNow();
  if (!active) return null;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const ins = await client.query('INSERT INTO xmas_magic_words (user_id, event_id, message_id) VALUES ($1, $2, $3) ON CONFLICT (user_id) DO NOTHING RETURNING user_id',
      [userId, X.EVENT_ID, messageId || null]);
    if (!ins.rows[0]) { await client.query('ROLLBACK'); return { granted: false, already: true }; }
    await client.query('INSERT INTO user_themes (user_id, theme_id, source) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [userId, M.themeId, M.id]);
    await client.query('COMMIT');
    return { granted: true, themeId: M.themeId, themeName: theme() ? theme().name : 'คริสต์มาส' };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally { client.release(); }
}

module.exports = { status, onWorldChat, MAGIC: M };
