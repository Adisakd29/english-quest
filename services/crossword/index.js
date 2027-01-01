/*
  v1.29.0 Crossword เล่นกับเพื่อน — ช่วยกันไขกระดานเดียว (Co-op)
  - ห้องละไม่เกิน 4 คน · เข้าด้วยรหัสห้อง 6 ตัว หรือคำเชิญจากเพื่อน (ต้องเป็นเพื่อนกันเท่านั้น)
  - คำตอบอยู่ที่เซิร์ฟเวอร์เท่านั้น · ผู้เล่นเห็นเฉพาะช่อง เลขข้อ คำใบ้ และตัวอักษรของคำที่ไขแล้ว/เปิดด้วยคำใบ้
  - ใครตอบคำไหนถูกก่อนได้คำนั้น (PRIMARY KEY กันได้ซ้ำ) · ทุกคนเห็นทันที (WebSocket) + ดึงสถานะซ้ำทุก 5 วินาทีสำรอง
  - EXP: คำละ 6 (ใช้คำใบ้กับคำนั้น = 3) · ไขครบกระดาน โบนัส 20 ให้สมาชิกที่ไขได้อย่างน้อย 1 คำ · เพดาน 300 EXP/วัน (reason crossword)
  - คำใบ้ทั้งห้อง 3 ครั้ง/กระดาน (เปิดตัวอักษรที่ยังไม่รู้ 1 ตัว)
  - userId มาจาก token เท่านั้น · ข้อความทุกส่วนที่ผู้ใช้เห็นต้อง escape ฝั่งหน้าเว็บ
*/
const crypto = require('node:crypto');
const pool = require('../../config/db');
const realtime = require('../../realtime');
const { grantExp } = require('../../utils/exp');
const G = require('./generator');

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];
const CFG = {
  maxMembers: 4, hintsPerPuzzle: 3, expWord: 6, expWordHinted: 3, expFinish: 20, dailyCap: 300,
  idleCloseMs: 3 * 60 * 60 * 1000, attemptsPerMin: 40, invitesPerMin: 12,
};

class CrosswordError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}
const E = (status, message, code) => new CrosswordError(status, message, code);

/* ---------- จำกัดความถี่ (ในหน่วยความจำ) ---------- */
const hits = new Map();
function limited(key, max) {
  const now = Date.now(); const arr = (hits.get(key) || []).filter((t) => now - t < 60000);
  if (arr.length >= max) { hits.set(key, arr); return true; }
  arr.push(now); hits.set(key, arr); return false;
}

/* ---------- คลังคำ (แคชตามระดับ) ---------- */
const poolCache = new Map();
async function wordPool(level) {
  const c = poolCache.get(level);
  if (c && Date.now() - c.at < 30 * 60 * 1000) return c.rows;
  const { rows } = await pool.query(
    `SELECT e.headword AS word, s.thai_meaning AS th, s.simple_definition AS en, s.pos
       FROM vocab_senses s JOIN vocab_entries e ON e.id = s.entry_id
      WHERE s.cefr = $1 AND s.thai_meaning IS NOT NULL AND s.simple_definition IS NOT NULL`, [level]);
  poolCache.set(level, { at: Date.now(), rows });
  return rows;
}

const newCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; const b = crypto.randomBytes(6); for (const x of b) s += A[x % A.length]; return s; };
const normCode = (c) => String(c || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
const normAns = (a) => String(a || '').toLowerCase().replace(/[^a-z]/g, '');

async function roomByCode(code, client = pool, lock = false) {
  const { rows } = await client.query(`SELECT * FROM crossword_rooms WHERE code = $1${lock ? ' FOR UPDATE' : ''}`, [normCode(code)]);
  const r = rows[0];
  if (!r) throw E(404, 'ไม่พบห้องนี้ ตรวจรหัสห้องอีกครั้ง', 'NOT_FOUND');
  if (r.status === 'playing' && Date.now() - new Date(r.last_active).getTime() > CFG.idleCloseMs) {
    await client.query("UPDATE crossword_rooms SET status = 'closed' WHERE id = $1", [r.id]); r.status = 'closed';
  }
  return r;
}
async function activeMembers(roomId, client = pool) {
  const { rows } = await client.query(
    `SELECT m.user_id, m.color, u.username, u.avatar, u.avatar_image, u.exp
       FROM crossword_members m JOIN users u ON u.id = m.user_id
      WHERE m.room_id = $1 AND m.left_at IS NULL ORDER BY m.joined_at`, [roomId]);
  return rows;
}
async function isMember(roomId, userId, client = pool) {
  const { rows } = await client.query('SELECT 1 FROM crossword_members WHERE room_id = $1 AND user_id = $2 AND left_at IS NULL', [roomId, userId]);
  return Boolean(rows[0]);
}
async function areFriends(a, b) {
  const { rows } = await pool.query(
    `SELECT 1 FROM friendships WHERE status = 'accepted'
       AND ((requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1))`, [a, b]);
  return Boolean(rows[0]);
}

/** แจ้งสมาชิกทุกคน (WebSocket) ให้ดึงสถานะใหม่ */
async function notify(room, extra = {}) {
  const ms = await activeMembers(room.id);
  for (const m of ms) realtime.sendToUser(m.user_id, 'cw:update', { code: room.code, version: room.version, ...extra });
}

/* ---------- มุมมองสำหรับผู้เล่น (ไม่มีคำตอบของคำที่ยังไม่ไข) ---------- */
async function view(room, userId) {
  const pz = room.puzzle;
  const members = await activeMembers(room.id);
  const solves = (await pool.query(
    'SELECT s.word_idx, s.user_id, s.hinted, s.exp, s.solved_at, u.username FROM crossword_solves s LEFT JOIN users u ON u.id = s.user_id WHERE s.room_id = $1', [room.id])).rows;
  const solvedBy = new Map(solves.map((s) => [s.word_idx, s]));
  const done = room.status !== 'playing';
  const cells = G.cellsOf(pz);
  const letters = {};   // "r,c" → ตัวอักษรที่รู้แล้ว (จากคำที่ไขแล้ว หรือคำใบ้)
  for (const w of pz.words) {
    const s = solvedBy.get(w.idx);
    const rev = new Set((room.reveals || {})[w.idx] || []);
    for (let i = 0; i < w.len; i += 1) {
      if (!s && !rev.has(i) && !done) continue;
      const r = w.row + (w.dir === 'down' ? i : 0); const c = w.col + (w.dir === 'across' ? i : 0);
      letters[`${r},${c}`] = w.answer[i];
    }
  }
  const colorOf = new Map(members.map((m) => [m.user_id, m.color]));
  const per = new Map();
  for (const s of solves) per.set(s.user_id, (per.get(s.user_id) || 0) + 1);
  return {
    code: room.code, level: room.level, status: room.status, version: room.version,
    rows: pz.rows, cols: pz.cols, hintsLeft: Math.max(0, CFG.hintsPerPuzzle - room.hints_used), hintsMax: CFG.hintsPerPuzzle,
    isHost: room.host_id === userId, me: userId,
    cells: [...cells.values()].map((x) => ({ r: x.r, c: x.c })),
    letters,
    words: pz.words.map((w) => {
      const s = solvedBy.get(w.idx);
      return {
        idx: w.idx, num: w.num, dir: w.dir, row: w.row, col: w.col, len: w.len, th: w.th, en: w.en, pos: w.pos,
        solved: Boolean(s), by: s ? { id: s.user_id, name: s.username, color: colorOf.has(s.user_id) ? colorOf.get(s.user_id) : null } : null,
        hinted: Boolean((room.reveals || {})[w.idx]), ...(done || s ? { answer: w.answer } : {}),
      };
    }),
    progress: { solved: solves.length, total: pz.words.length },
    members: members.map((m) => ({ id: m.user_id, name: m.username, avatar: m.avatar, avatarImage: m.avatar_image, color: m.color, solved: per.get(m.user_id) || 0, online: realtime.isOnline(m.user_id) })),
    limits: { maxMembers: CFG.maxMembers, expWord: CFG.expWord, expWordHinted: CFG.expWordHinted, expFinish: CFG.expFinish, dailyCap: CFG.dailyCap },
    finishedAt: room.finished_at,
  };
}

/* ---------- การกระทำ ---------- */
async function myActiveRoom(userId) {
  const { rows } = await pool.query(
    `SELECT r.* FROM crossword_members m JOIN crossword_rooms r ON r.id = m.room_id
      WHERE m.user_id = $1 AND m.left_at IS NULL AND r.status = 'playing' ORDER BY m.joined_at DESC LIMIT 1`, [userId]);
  if (!rows[0]) return null;
  return roomByCode(rows[0].code).then((r) => (r.status === 'playing' ? r : null));
}

async function leaveAll(client, userId) {
  await client.query(
    `UPDATE crossword_members SET left_at = NOW() WHERE user_id = $1 AND left_at IS NULL
        AND room_id IN (SELECT id FROM crossword_rooms WHERE status = 'playing')`, [userId]);
}

async function create(userId, { level } = {}) {
  const lv = LEVELS.includes(String(level || '').toUpperCase()) ? String(level).toUpperCase() : null;
  if (!lv) throw E(400, 'เลือกระดับคำศัพท์ A1–C1', 'BAD_LEVEL');
  if (limited(`create:${userId}`, 6)) throw E(429, 'สร้างห้องถี่เกินไป รอสักครู่', 'RATE');
  const rows = await wordPool(lv);
  const puzzle = G.generate(rows, crypto.randomBytes(4).readUInt32BE(0));
  G.cellsOf(puzzle);   // ตรวจตัวอักษรตัดกันอีกชั้น
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await leaveAll(client, userId);
    let room = null;
    for (let t = 0; t < 5 && !room; t += 1) {
      try {
        room = (await client.query(
          'INSERT INTO crossword_rooms (code, host_id, level, size, puzzle) VALUES ($1, $2, $3, $4, $5) RETURNING *',
          [newCode(), userId, lv, Math.max(puzzle.rows, puzzle.cols), JSON.stringify(puzzle)])).rows[0];
      } catch (err) { if (err.code !== '23505') throw err; }
    }
    if (!room) throw E(500, 'สร้างห้องไม่สำเร็จ ลองใหม่', 'CODE');
    await client.query('INSERT INTO crossword_members (room_id, user_id, color) VALUES ($1, $2, 0)', [room.id, userId]);
    await client.query('COMMIT');
    return view(room, userId);
  } catch (err) { await client.query('ROLLBACK'); throw err; } finally { client.release(); }
}

async function join(userId, code) {
  const client = await pool.connect();
  let room;
  try {
    await client.query('BEGIN');
    room = await roomByCode(code, client, true);
    if (room.status !== 'playing') throw E(409, 'ห้องนี้จบเกมแล้ว', 'ENDED');
    const already = await isMember(room.id, userId, client);
    if (!already) {
      const ms = await activeMembers(room.id, client);
      if (ms.length >= CFG.maxMembers) throw E(409, `ห้องเต็มแล้ว (สูงสุด ${CFG.maxMembers} คน)`, 'FULL');
      await leaveAll(client, userId);
      const used = new Set(ms.map((m) => m.color));
      const color = [0, 1, 2, 3].find((c) => !used.has(c));
      await client.query(
        `INSERT INTO crossword_members (room_id, user_id, color) VALUES ($1, $2, $3)
         ON CONFLICT (room_id, user_id) DO UPDATE SET left_at = NULL, color = EXCLUDED.color, joined_at = NOW()`, [room.id, userId, color]);
      room = (await client.query('UPDATE crossword_rooms SET version = version + 1, last_active = NOW() WHERE id = $1 RETURNING *', [room.id])).rows[0];
    }
    await client.query('DELETE FROM crossword_invites WHERE room_id = $1 AND to_id = $2', [room.id, userId]);
    await client.query('COMMIT');
  } catch (err) { await client.query('ROLLBACK'); throw err; } finally { client.release(); }
  notify(room, { event: 'join' }).catch(() => {});
  return view(room, userId);
}

async function state(userId, code) {
  const room = await roomByCode(code);
  if (!(await isMember(room.id, userId))) throw E(403, 'คุณไม่ได้อยู่ในห้องนี้ — เข้าร่วมด้วยรหัสห้องก่อน', 'NOT_MEMBER');
  return view(room, userId);
}

async function leave(userId, code) {
  const room = await roomByCode(code);
  await pool.query('UPDATE crossword_members SET left_at = NOW() WHERE room_id = $1 AND user_id = $2 AND left_at IS NULL', [room.id, userId]);
  const left = await activeMembers(room.id);
  const r2 = (await pool.query(
    `UPDATE crossword_rooms SET version = version + 1, status = CASE WHEN $2 = 0 AND status = 'playing' THEN 'closed' ELSE status END,
            host_id = CASE WHEN host_id = $3 THEN $4 ELSE host_id END WHERE id = $1 RETURNING *`,
    [room.id, left.length, userId, left[0] ? left[0].user_id : null])).rows[0];
  notify(r2, { event: 'leave' }).catch(() => {});
  return { ok: true };
}

async function answer(userId, code, { idx, answer: ans } = {}) {
  if (limited(`ans:${userId}`, CFG.attemptsPerMin)) throw E(429, 'ส่งคำตอบถี่เกินไป รอสักครู่', 'RATE');
  const i = Number(idx);
  const client = await pool.connect();
  let room; let result;
  try {
    await client.query('BEGIN');
    room = await roomByCode(code, client, true);
    if (!(await isMember(room.id, userId, client))) throw E(403, 'คุณไม่ได้อยู่ในห้องนี้', 'NOT_MEMBER');
    if (room.status !== 'playing') throw E(409, 'เกมนี้จบแล้ว', 'ENDED');
    const w = room.puzzle.words.find((x) => x.idx === i);
    if (!w) throw E(400, 'ไม่พบข้อนี้', 'BAD_IDX');
    const guess = normAns(ans);
    if (guess.length !== w.len) throw E(400, `คำตอบต้องยาว ${w.len} ตัวอักษร`, 'BAD_LEN');
    const prev = (await client.query('SELECT user_id FROM crossword_solves WHERE room_id = $1 AND word_idx = $2', [room.id, i])).rows[0];
    if (prev) { await client.query('ROLLBACK'); return { correct: guess === w.answer, already: true, view: await view(room, userId) }; }
    if (guess !== w.answer) {
      await client.query('UPDATE crossword_rooms SET last_active = NOW() WHERE id = $1', [room.id]);
      await client.query('COMMIT');
      return { correct: false };
    }
    const hinted = Boolean((room.reveals || {})[i]);
    await client.query('INSERT INTO crossword_solves (room_id, word_idx, user_id, hinted) VALUES ($1, $2, $3, $4)', [room.id, i, userId, hinted]);
    const n = Number((await client.query('SELECT COUNT(*) AS n FROM crossword_solves WHERE room_id = $1', [room.id])).rows[0].n);
    const finished = n >= room.puzzle.words.length;
    room = (await client.query(
      `UPDATE crossword_rooms SET version = version + 1, last_active = NOW(),
              status = CASE WHEN $2 THEN 'finished' ELSE status END, finished_at = CASE WHEN $2 THEN NOW() ELSE finished_at END
        WHERE id = $1 RETURNING *`, [room.id, finished])).rows[0];
    await client.query('COMMIT');
    result = { correct: true, finished, hinted, word: { idx: i, answer: w.answer } };
  } catch (err) { await client.query('ROLLBACK').catch(() => {}); throw err; } finally { client.release(); }
  // EXP หลังบันทึกคำ (เพดานรายวันกันฟาร์ม)
  const g = await grantExp(userId, result.hinted ? CFG.expWordHinted : CFG.expWord, { reason: 'crossword', dailyCap: CFG.dailyCap });
  await pool.query('UPDATE crossword_solves SET exp = $3 WHERE room_id = $1 AND word_idx = $2', [room.id, i, g.gained]);
  result.exp = { gained: g.gained, levelInfo: g.levelInfo, leveledUp: g.leveledUp, capped: g.gained < (result.hinted ? CFG.expWordHinted : CFG.expWord) };
  if (result.finished) {
    const helpers = (await pool.query('SELECT DISTINCT user_id FROM crossword_solves WHERE room_id = $1 AND user_id IS NOT NULL', [room.id])).rows.map((x) => x.user_id);
    for (const uid of helpers) {
      const b = await grantExp(uid, CFG.expFinish, { reason: 'crossword', dailyCap: CFG.dailyCap });
      if (uid === userId) result.finishBonus = b.gained;
      else realtime.sendToUser(uid, 'cw:bonus', { code: room.code, gained: b.gained, levelInfo: b.levelInfo });
    }
  }
  notify(room, { event: 'solve', idx: i, by: userId, finished: result.finished }).catch(() => {});
  result.view = await view(room, userId);
  return result;
}

async function hint(userId, code, { idx } = {}) {
  const i = Number(idx);
  const client = await pool.connect();
  let room; let pos;
  try {
    await client.query('BEGIN');
    room = await roomByCode(code, client, true);
    if (!(await isMember(room.id, userId, client))) throw E(403, 'คุณไม่ได้อยู่ในห้องนี้', 'NOT_MEMBER');
    if (room.status !== 'playing') throw E(409, 'เกมนี้จบแล้ว', 'ENDED');
    if (room.hints_used >= CFG.hintsPerPuzzle) throw E(409, 'ใช้คำใบ้ครบแล้วสำหรับกระดานนี้', 'NO_HINTS');
    const w = room.puzzle.words.find((x) => x.idx === i);
    if (!w) throw E(400, 'ไม่พบข้อนี้', 'BAD_IDX');
    if ((await client.query('SELECT 1 FROM crossword_solves WHERE room_id = $1 AND word_idx = $2', [room.id, i])).rows[0]) throw E(409, 'คำนี้ไขแล้ว', 'SOLVED');
    // ตัวอักษรที่รู้แล้ว (จากคำที่ไขแล้วที่ตัดผ่าน + คำใบ้เดิม) ไม่เปิดซ้ำ
    const v = await view(room, userId);
    const unknown = [];
    for (let k = 0; k < w.len; k += 1) {
      const r = w.row + (w.dir === 'down' ? k : 0); const c = w.col + (w.dir === 'across' ? k : 0);
      if (!v.letters[`${r},${c}`]) unknown.push(k);
    }
    if (unknown.length <= 1) throw E(409, 'เหลือตัวอักษรเดียว ลองเดาดูก่อนนะ', 'LAST_LETTER');
    pos = unknown[crypto.randomInt(unknown.length)];
    const rev = { ...(room.reveals || {}) }; rev[i] = [...(rev[i] || []), pos];
    room = (await client.query('UPDATE crossword_rooms SET reveals = $2, hints_used = hints_used + 1, version = version + 1, last_active = NOW() WHERE id = $1 RETURNING *',
      [room.id, JSON.stringify(rev)])).rows[0];
    await client.query('COMMIT');
  } catch (err) { await client.query('ROLLBACK').catch(() => {}); throw err; } finally { client.release(); }
  notify(room, { event: 'hint', idx: i }).catch(() => {});
  return { ok: true, idx: i, pos, view: await view(room, userId) };
}

async function invite(userId, code, { friendId } = {}) {
  if (limited(`inv:${userId}`, CFG.invitesPerMin)) throw E(429, 'ชวนถี่เกินไป รอสักครู่', 'RATE');
  const fid = Number(friendId);
  const room = await roomByCode(code);
  if (room.status !== 'playing') throw E(409, 'ห้องนี้จบเกมแล้ว', 'ENDED');
  if (!(await isMember(room.id, userId))) throw E(403, 'คุณไม่ได้อยู่ในห้องนี้', 'NOT_MEMBER');
  if (!Number.isInteger(fid) || fid === userId || !(await areFriends(userId, fid))) throw E(403, 'ชวนได้เฉพาะเพื่อน', 'NOT_FRIEND');
  if (await isMember(room.id, fid)) throw E(409, 'เพื่อนอยู่ในห้องแล้ว', 'ALREADY');
  await pool.query(
    `INSERT INTO crossword_invites (room_id, from_id, to_id) VALUES ($1, $2, $3)
     ON CONFLICT (room_id, to_id) DO UPDATE SET created_at = NOW(), from_id = EXCLUDED.from_id`, [room.id, userId, fid]);
  const me = (await pool.query('SELECT username FROM users WHERE id = $1', [userId])).rows[0];
  realtime.sendToUser(fid, 'cw:invite', { code: room.code, level: room.level, from: { id: userId, name: me ? me.username : '' } });
  return { ok: true, online: realtime.isOnline(fid) };
}

async function overview(userId) {
  const active = await myActiveRoom(userId);
  const inv = (await pool.query(
    `SELECT i.created_at, r.code, r.level, u.id AS from_id, u.username AS from_name,
            (SELECT COUNT(*) FROM crossword_members m WHERE m.room_id = r.id AND m.left_at IS NULL)::int AS members
       FROM crossword_invites i JOIN crossword_rooms r ON r.id = i.room_id JOIN users u ON u.id = i.from_id
      WHERE i.to_id = $1 AND r.status = 'playing' AND r.last_active > NOW() - INTERVAL '3 hours'
      ORDER BY i.created_at DESC LIMIT 10`, [userId])).rows;
  const recent = (await pool.query(
    `SELECT r.code, r.level, r.status, r.finished_at, r.created_at,
            (SELECT COUNT(*) FROM crossword_solves s WHERE s.room_id = r.id AND s.user_id = $1)::int AS mine,
            jsonb_array_length(r.puzzle->'words') AS total,
            (SELECT COUNT(*) FROM crossword_solves s WHERE s.room_id = r.id)::int AS solved
       FROM crossword_members m JOIN crossword_rooms r ON r.id = m.room_id
      WHERE m.user_id = $1 AND r.status <> 'playing' ORDER BY r.created_at DESC LIMIT 5`, [userId])).rows;
  const today = Number((await pool.query(
    "SELECT COALESCE(SUM(amount),0) AS n FROM exp_log WHERE user_id = $1 AND reason = 'crossword' AND created_at >= date_trunc('day', NOW() AT TIME ZONE 'Asia/Bangkok') AT TIME ZONE 'Asia/Bangkok'", [userId])).rows[0].n);
  return {
    active: active ? { code: active.code, level: active.level } : null,
    invites: inv.map((x) => ({ code: x.code, level: x.level, from: { id: x.from_id, name: x.from_name }, members: x.members, at: x.created_at })),
    recent: recent.map((x) => ({ code: x.code, level: x.level, status: x.status, mine: x.mine, solved: x.solved, total: Number(x.total), at: x.finished_at || x.created_at })),
    levels: LEVELS, expToday: today, limits: { dailyCap: CFG.dailyCap, maxMembers: CFG.maxMembers, expWord: CFG.expWord, expFinish: CFG.expFinish, hints: CFG.hintsPerPuzzle },
  };
}

module.exports = { CrosswordError, CFG, LEVELS, create, join, state, leave, answer, hint, invite, overview, _hits: hits };
