/*
  v1.33.0 ผู้เข้าชมโปรไฟล์ (Profile Visitors)
  บันทึกเมื่อ: ผู้ชมเปิดหน้าโปรไฟล์ของคนอื่น "สำเร็จ" ผ่านหน้าโปรไฟล์ (GET /api/profile/:id?visit=1 — หน้าเว็บส่งเฉพาะตอนเปิดหน้านี้)
  ไม่บันทึกเมื่อ: ดูของตัวเอง · โปรไฟล์ส่วนตัว/ดูไม่ได้ · บล็อกกัน (ทิศใดก็ได้) · ผู้ชมหรือเจ้าของปิด "ประวัติผู้เข้าชม" · โหลดเบื้องหลัง/รายชื่อผู้เล่น
  กันปั๊ม: 1 แถวต่อคู่ (PRIMARY KEY) · จำนวนครั้งเพิ่มได้ไม่เกิน 1 ครั้งต่อ 30 นาทีต่อคู่ · เวลาล่าสุดอัปเดตไม่เกินนาทีละครั้ง ·
          ผู้ชม 1 คนบันทึกได้ไม่เกิน 60 โปรไฟล์ต่อชั่วโมง (เกินแล้วยังเปิดดูได้ แต่ไม่บันทึก)
  ความเป็นธรรม (ตั้งค่า "ประวัติผู้เข้าชม"): ปิดแล้ว = การเข้าชมของคุณไม่ถูกบันทึก และคุณก็ดูประวัติผู้เข้าชมของตัวเองไม่ได้ (เหมือนกันทุกคน)
  ดูได้เฉพาะเจ้าของ (userId จาก token) · ข้อมูลผู้เข้าชม (เลเวล/แรงก์) แสดงตามสิทธิ์ความเป็นส่วนตัวของผู้เข้าชมเอง
  เก็บรักษา 180 วันนับจากเข้าชมล่าสุด
*/
const pool = require('../config/db');
const { createLimiter } = require('../utils/rateLimit');

const RULES = { countCooldownMin: 30, touchCooldownSec: 60, perHour: 60, windowDays: 30, keepDays: 180, pageMax: 30 };
const recordLimiter = createLimiter({ limit: RULES.perHour, windowMs: 3600 * 1000 });

async function historyOn(userId) {
  const r = (await pool.query('SELECT visit_history FROM user_privacy_settings WHERE user_id = $1', [userId])).rows[0];
  return !r || r.visit_history === null || r.visit_history === undefined ? true : Boolean(r.visit_history);
}

/** เรียกหลังจาก getProfile สำเร็จและผู้ชมเห็นหน้าโปรไฟล์จริง (profile = ผลของ getProfile) */
async function record(viewerId, ownerId, profile) {
  const owner = Number(ownerId);
  if (!profile || profile.isSelf || viewerId === owner || profile.private || profile.blocked || profile.blockedByMe) return { recorded: false, why: 'not-visible' };
  const [vOn, oOn] = await Promise.all([historyOn(viewerId), historyOn(owner)]);
  if (!vOn || !oOn) return { recorded: false, why: 'off' };
  const blocked = await pool.query('SELECT 1 FROM user_blocks WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)', [viewerId, owner]);
  if (blocked.rows[0]) return { recorded: false, why: 'blocked' };
  // คู่เดิมภายในเวลาสั้น ๆ ไม่ใช้โควตา
  const prev = (await pool.query('SELECT last_at FROM profile_visits WHERE owner_id = $1 AND visitor_id = $2', [owner, viewerId])).rows[0];
  if (prev && Date.now() - new Date(prev.last_at).getTime() < RULES.touchCooldownSec * 1000) return { recorded: false, why: 'cooldown' };
  if (recordLimiter.check(`visit:${viewerId}`)) return { recorded: false, why: 'rate' };
  const { rows } = await pool.query(
    `INSERT INTO profile_visits (owner_id, visitor_id) VALUES ($1, $2)
     ON CONFLICT (owner_id, visitor_id) DO UPDATE SET
       visit_count = profile_visits.visit_count + CASE WHEN profile_visits.last_at < NOW() - ($3 || ' minutes')::interval THEN 1 ELSE 0 END,
       last_at = NOW()
     WHERE profile_visits.last_at < NOW() - ($4 || ' seconds')::interval
     RETURNING visit_count, (xmax = 0) AS inserted`,
    [owner, viewerId, String(RULES.countCooldownMin), String(RULES.touchCooldownSec)]);
  return rows[0] ? { recorded: true, first: rows[0].inserted, count: rows[0].visit_count } : { recorded: false, why: 'cooldown' };
}

/* ---------- ข้อมูลผู้เข้าชม (ตามสิทธิ์ของผู้เข้าชมแต่ละคน) ---------- */
async function enrich(ownerId, rows) {
  if (!rows.length) return [];
  const PV = require('./privacy');
  const ids = rows.map((r) => Number(r.visitor_id));
  const [users, looks, friends] = await Promise.all([
    pool.query('SELECT id, username, avatar, avatar_image, exp, ranked_title, raid_title, ipa_title, shop_title, boss_title, mode_title, role, title_pref FROM users WHERE id = ANY($1)', [ids]),
    require('./avatar').looks(ids),
    pool.query(`SELECT CASE WHEN requester_id = $1 THEN addressee_id ELSE requester_id END AS id FROM friendships
      WHERE status = 'accepted' AND (requester_id = $1 OR addressee_id = $1)`, [ownerId]),
  ]);
  const U = new Map(users.rows.map((u) => [Number(u.id), u]));
  const F = new Set(friends.rows.map((r) => Number(r.id)));
  const out = [];
  for (const r of rows) {
    const u = U.get(Number(r.visitor_id)); if (!u) continue;
    const rel = F.has(Number(u.id)) ? 'friend' : 'other';
    const s = await PV.getSettings(u.id);
    const lk = looks[u.id] || { enabled: false };
    const item = {
      id: Number(u.id), username: u.username, avatar: u.avatar || 'fox', avatarImage: u.avatar_image || null,
      pframe: lk.pframe || null, title: PV.titleOf(u), titleStyle: PV.titleStyleOf(u), lastAt: r.last_at, firstAt: r.first_at, count: r.visit_count, friend: rel === 'friend',
      isNew: Boolean(r.is_new),
    };
    if (PV.allowed(s.level, rel)) item.level = require('../utils/leveling').getLevelInfo(u.exp || 0).level;
    if (PV.allowed(s.rank, rel)) { const rk = await PV.readRank(u); item.rank = rk.length ? rk[0].label : null; }
    out.push(item);
  }
  return out;
}
const BLOCK_FILTER = `NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id = v.owner_id AND b.blocked_id = v.visitor_id) OR (b.blocker_id = v.visitor_id AND b.blocked_id = v.owner_id))`;

async function summary(ownerId) {
  const enabled = await historyOn(ownerId);
  if (!enabled) return { enabled: false, rules: RULES };
  const seen = (await pool.query('SELECT visitors_seen_at FROM users WHERE id = $1', [ownerId])).rows[0];
  const seenAt = seen && seen.visitors_seen_at ? seen.visitors_seen_at : new Date(0);
  const [cnt, recent] = await Promise.all([
    pool.query(`SELECT COUNT(*) FILTER (WHERE v.last_at > NOW() - ($2 || ' days')::interval)::int AS unique_window,
        COUNT(*) FILTER (WHERE v.last_at > $3)::int AS unseen, COUNT(*)::int AS total
      FROM profile_visits v WHERE v.owner_id = $1 AND ${BLOCK_FILTER}`, [ownerId, String(RULES.windowDays), seenAt]),
    pool.query(`SELECT v.*, (v.last_at > $2) AS is_new FROM profile_visits v WHERE v.owner_id = $1 AND ${BLOCK_FILTER} ORDER BY v.last_at DESC LIMIT 3`, [ownerId, seenAt]),
  ]);
  const c = cnt.rows[0];
  return { enabled: true, uniqueWindow: c.unique_window, windowDays: RULES.windowDays, unseen: c.unseen, total: c.total, recent: await enrich(ownerId, recent.rows) };
}

/** รายการทั้งหมด (เรียงจากล่าสุด) · cursor = "<last_at ISO>|<visitor_id>" ของแถวสุดท้ายหน้าก่อน */
async function list(ownerId, { cursor, limit } = {}) {
  if (!(await historyOn(ownerId))) return { enabled: false, visitors: [], next: null };
  const n = Math.min(RULES.pageMax, Math.max(1, Number(limit) || 20));
  const seen = (await pool.query('SELECT visitors_seen_at FROM users WHERE id = $1', [ownerId])).rows[0];
  const seenAt = seen && seen.visitors_seen_at ? seen.visitors_seen_at : new Date(0);
  let curAt = null; let curId = 0;
  if (cursor) {
    const [a, b] = String(cursor).split('|');
    const d = new Date(a);
    if (!Number.isNaN(d.getTime()) && Number(b) > 0) { curAt = d.toISOString(); curId = Number(b); }
  }
  const { rows } = await pool.query(
    `SELECT v.*, (v.last_at > $2) AS is_new FROM profile_visits v WHERE v.owner_id = $1 AND ${BLOCK_FILTER}
       ${curAt ? 'AND (v.last_at, v.visitor_id) < ($4::timestamptz, $5::int)' : ''}
     ORDER BY v.last_at DESC, v.visitor_id DESC LIMIT $3`,
    curAt ? [ownerId, seenAt, n + 1, curAt, curId] : [ownerId, seenAt, n + 1]);
  const page = rows.slice(0, n);
  const last = page[page.length - 1];
  return { enabled: true, visitors: await enrich(ownerId, page), next: rows.length > n && last ? `${new Date(last.last_at).toISOString()}|${last.visitor_id}` : null };
}

/** เจ้าของเปิดดูรายชื่อแล้ว = รับทราบผู้เข้าชมใหม่ทั้งหมด */
async function markSeen(ownerId) {
  await pool.query('UPDATE users SET visitors_seen_at = NOW() WHERE id = $1', [ownerId]);
  return { ok: true };
}

async function purge() {
  const r = await pool.query(`DELETE FROM profile_visits WHERE last_at < NOW() - ($1 || ' days')::interval`, [String(RULES.keepDays)]);
  return { purged: r.rowCount };
}

module.exports = { RULES, record, summary, list, markSeen, purge, historyOn, _limiter: recordLimiter };
