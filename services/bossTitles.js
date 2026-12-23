/*
  v1.39.0 ฉายาล้มบอส (config/bossTitles.js) — คำนวณจากผลการเล่นจริงในฐานข้อมูลทุกครั้ง แล้วบันทึกฉายาที่ได้ใหม่ (ไม่ถอดคืน)
  sync(userId): เรียกหลังเหตุการณ์ล้มบอส (Boss Challenge / Frost Giant / ผู้พิทักษ์ Ranked / World Raid) และตอนเปิดรายการฉายา
    ได้ฉายาล้มบอสครั้งแรก (ยังไม่เคยเลือก) → ตั้งเป็นฉายาล้มบอสที่แสดง (เลือกตัวหายากสุดที่เพิ่งได้) · ไม่ทับที่ผู้เล่นเลือกเอง
  unseen(userId): ฉายาที่ได้แต่ยังไม่ได้แจ้ง → แจ้งครั้งเดียว (หน้าเว็บแสดงข้อความ)
*/
const pool = require('../config/db');
const B = require('../config/bossTitles');

async function q1(sql, args) { try { return (await pool.query(sql, args)).rows; } catch (err) { if (err.code === '42P01') return []; throw err; } }   // ตารางของระบบที่ยังไม่เปิดใช้ = ไม่มีผล

/** สถิติล้มบอสของผู้ใช้ (ใช้ทั้งตัดสินฉายาและแสดงความคืบหน้า) */
async function stats(userId) {
  const path = new Set((await q1("SELECT DISTINCT ref FROM assessments WHERE user_id = $1 AND kind = 'boss' AND passed = TRUE", [userId])).map((r) => String(r.ref).toUpperCase()));
  const X = require('../config/christmas');
  const frost = Number(((await q1("SELECT COUNT(DISTINCT ref)::int AS n FROM xmas_wins WHERE user_id = $1 AND event_id = $2 AND kind = 'boss'", [userId, X.EVENT_ID]))[0] || {}).n || 0);
  const NPCS = require('../config/rankedNpcs');
  const { LEAGUES } = require('../config/leagues');
  const guardianIds = new Set(LEAGUES.map((l) => l.guardian).filter(Boolean));
  const apexIds = new Set(LEAGUES.map((l) => l.apexChallenge).filter(Boolean));
  const rk = await q1(`SELECT DISTINCT m.npc_id FROM ranked_matches m
      JOIN ranked_match_players p ON p.match_id = m.id AND p.user_id = $1
     WHERE m.status = 'finished' AND m.opponent_kind = 'npc' AND m.match_type IN ('promotion', 'apex') AND p.outcome = 'win'
       AND NOT EXISTS (SELECT 1 FROM ranked_integrity_flags f WHERE f.match_id = m.id AND f.user_id = $1)`, [userId]);
  const guardians = rk.filter((r) => guardianIds.has(r.npc_id) && NPCS.BY_ID[r.npc_id]).length;
  const apex = rk.some((r) => apexIds.has(r.npc_id));
  let minCorrect = 1;
  try { minCorrect = (await require('./raid').getSettings()).minCorrectForReward || 1; } catch (_) { /* ใช้ค่าต่ำสุด */ }
  const defeats = Number(((await q1(`SELECT COUNT(*)::int AS n FROM raid_contributions c JOIN raid_boss_instances i ON i.id = c.instance_id
     WHERE c.user_id = $1 AND i.status IN ('defeated', 'settled') AND c.correct >= $2`, [userId, minCorrect]))[0] || {}).n || 0);
  return { path, frost, guardians, apex, defeats };
}

function earned(t, s) {
  const n = t.need;
  if (t.source === 'path') return n.allLevels ? B.LEVELS.every((lv) => s.path.has(lv)) : s.path.has(n.level);
  if (t.source === 'frost') return s.frost >= n.wins;
  if (t.source === 'ranked') return n.apex ? s.apex : s.guardians >= n.guardians;
  if (t.source === 'raid') return s.defeats >= n.defeats;
  return false;
}

/** บันทึกฉายาที่ได้ใหม่ → [ฉายาใหม่] */
async function sync(userId) {
  const s = await stats(userId);
  const want = B.TITLES.filter((t) => earned(t, s));
  if (!want.length) return [];
  const ins = await pool.query(
    'INSERT INTO user_boss_titles (user_id, title_id) SELECT $1, x FROM unnest($2::text[]) x ON CONFLICT DO NOTHING RETURNING title_id',
    [userId, want.map((t) => t.id)]);
  const fresh = ins.rows.map((r) => B.BY_ID[r.title_id]).filter(Boolean);
  if (fresh.length) {
    const best = [...fresh].sort((a, b) => b.rank - a.rank)[0];
    await pool.query('UPDATE users SET boss_title = $2 WHERE id = $1 AND boss_title IS NULL', [userId, best.id]);   // ไม่ทับที่ผู้เล่นเลือกไว้
  }
  return fresh;
}
/** เรียกหลังเหตุการณ์ล้มบอส — ไม่ให้ความผิดพลาดของฉายากระทบเกม */
function syncSoon(userId) { if (userId) sync(userId).catch((err) => console.error('[bossTitles]', err.message)); }

async function owned(userId) {
  return (await pool.query('SELECT title_id, granted_at, seen_at FROM user_boss_titles WHERE user_id = $1 ORDER BY granted_at', [userId])).rows
    .filter((r) => B.BY_ID[r.title_id]);
}

/** ฉายาล้มบอสที่ได้แต่ยังไม่แจ้ง → แจ้งครั้งเดียว */
async function unseen(userId) {
  await sync(userId);
  const rows = (await pool.query('UPDATE user_boss_titles SET seen_at = NOW() WHERE user_id = $1 AND seen_at IS NULL RETURNING title_id', [userId])).rows;
  return rows.map((r) => B.BY_ID[r.title_id]).filter(Boolean).map((t) => ({ key: `boss:${t.id}`, name: t.name, style: t.style, how: t.how }));
}

/** ความคืบหน้าทุกฉายา (หน้าเลือกฉายา: ได้แล้ว / ยังไม่ได้ + วิธีได้) */
async function progress(userId) {
  const s = await stats(userId);
  const have = new Set((await owned(userId)).map((r) => r.title_id));
  return B.TITLES.map((t) => ({ id: t.id, name: t.name, style: t.style, source: t.source, how: t.how, owned: have.has(t.id) || earned(t, s) }));
}

module.exports = { stats, sync, syncSoon, owned, unseen, progress, earned };
