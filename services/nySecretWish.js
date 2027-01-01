/*
  v1.43.0 (รอบ 7) รางวัลลับปีใหม่ 2570 — "คำอวยพรจากใจ"
  - ผู้เล่น "พิมพ์เอง" ว่า happy new year (ไม่สนตัวพิมพ์ใหญ่/เล็ก · ตัดช่องว่างหัวท้ายและช่องว่างซ้อน · ยอม ! . ท้ายประโยค)
    ในแชทโลก หรือแชทจุดพักใจ ระหว่างกิจกรรมปีใหม่ (สถานะ active) → ได้ธีมปีใหม่ 2570 ถาวร
  - ครั้งเดียวต่อบัญชี (PRIMARY KEY ny_secret_wish.user_id) · ตรวจฝั่งเซิร์ฟเวอร์ · userId จาก token/socket เท่านั้น
  - ไม่มีประกาศ ไม่มีแบนเนอร์ ไม่มี endpoint ให้ขอรางวัลตรง ๆ · แจ้งเฉพาะผู้เล่นคนนั้นแบบเงียบ ๆ
  - ข้อความที่ติดธง (คำหยาบ/สแปม) หรือข้อความสำเร็จรูปไม่นับ
*/
const pool = require('../config/db');
const { PREMIUM_THEMES } = require('../config/events');

const THEME_ID = 'newyear-2570';
const norm = (t) => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim().replace(/[!.。]+$/u, '').trim();
const isWish = (t) => norm(t) === 'happy new year';

async function eventActive() {
  try {
    const NY = require('./newyear2570');
    const s = await NY.loadSettings();
    return NY.statusOf(s) === 'active';
  } catch (_) { return false; }
}

/** คืน { granted:true, themeId, themeName } เมื่อเพิ่งได้รับ · null ถ้าไม่เข้าเงื่อนไข/เคยได้แล้ว */
async function onChat(userId, text, source) {
  if (!userId || !isWish(text) || !PREMIUM_THEMES[THEME_ID]) return null;
  if (!(await eventActive())) return null;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const ins = await client.query('INSERT INTO ny_secret_wish (user_id, source) VALUES ($1, $2) ON CONFLICT (user_id) DO NOTHING RETURNING user_id', [userId, source === 'calm' ? 'calm' : 'world']);
    if (!ins.rows[0]) { await client.query('ROLLBACK'); return null; }
    await client.query('INSERT INTO user_themes (user_id, theme_id, source) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [userId, THEME_ID, 'ny-secret-wish']);
    await client.query('COMMIT');
    return { granted: true, themeId: THEME_ID, themeName: PREMIUM_THEMES[THEME_ID].name };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally { client.release(); }
}

module.exports = { onChat, isWish, norm, THEME_ID };
