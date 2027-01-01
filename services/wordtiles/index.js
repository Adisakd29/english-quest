/*
  v1.39.0 Word Tiles — เกมเรียงคำบนกระดาน 11×11 แบบผลัดกันเล่น (กติกา: ./engine.js · บอท: ./bot.js)
  โหมด
  - เล่นกับบอท: ง่าย / ปกติ / ยาก · ผู้เล่นเริ่มก่อน · มีเกมกับบอทค้างได้ทีละ 1 เกม (เล่นต่อได้ทุกเมื่อ)
  - เล่นกับเพื่อน: สร้างเกม → ได้รหัส 6 ตัว · ชวนเพื่อน (ต้องเป็นเพื่อนกัน) หรือให้รหัส · สุ่มคนเริ่ม
    เล่นต่อเนื่องหรือกลับมาเล่นทีหลังก็ได้ · อีกฝ่ายไม่เล่นเกิน 72 ชม. → ขอชนะได้ · มีเกมกับเพื่อนค้างได้ไม่เกิน 6 เกม
  ความปลอดภัย / ความยุติธรรม
  - userId จาก token เท่านั้น · ถุงตัวอักษรและตัวในมืออีกฝ่ายอยู่ที่เซิร์ฟเวอร์ (หน้าเว็บเห็นแค่จำนวน)
  - เซิร์ฟเวอร์ตรวจทุกท่าเอง (ตัวในมือ · กติกาการวาง · คลังคำ · คะแนน) · ล็อกแถวเกม (FOR UPDATE) กันส่งซ้ำ/ส่งพร้อมกัน
  - ผู้ใช้ที่บล็อกกัน (ทิศใดก็ได้) เข้าเกมเดียวกันไม่ได้ · ไม่มีแชทในเกม
  EXP (เหตุผล 'wordtiles' · เพดาน 300/วัน) ให้ตอนจบเกม เฉพาะผู้ที่วางคำแล้วอย่างน้อย 3 ตา:
  - คะแนนในเกม ÷ 5 (สูงสุด 40) + โบนัสชนะ (เพื่อน 20 · บอทง่าย 5 / ปกติ 15 / ยาก 25 · เสมอได้ครึ่ง)
  - ยอมแพ้ = ไม่ได้โบนัส · ถูกขอชนะเพราะหายไปเกิน 72 ชม. = ไม่ได้ EXP
*/
'use strict';
const crypto = require('node:crypto');
const pool = require('../../config/db');
const realtime = require('../../realtime');
const { grantExp } = require('../../utils/exp');
const { isBlockedEither } = require('../../utils/blocks');
const E = require('./engine');
const Bot = require('./bot');

const CFG = {
  dailyCap: 300, minPlaysForExp: 3, expPerScore: 5, expScoreMax: 40,
  winBonus: { friend: 20, easy: 5, normal: 15, hard: 25 },
  maxFriendGames: 6, timeoutHours: 72, waitingDays: 7, botDelayMs: 900,
  previewPerMin: 90, actionsPerMin: 40, invitesPerMin: 12, createPerMin: 8,
};

class WordTilesError extends Error {
  constructor(status, message, code, extra = {}) { super(message); this.status = status; this.code = code; Object.assign(this, extra); }
}
const X = (status, message, code, extra) => new WordTilesError(status, message, code, extra);

/* ---------- จำกัดความถี่ (ในหน่วยความจำ) ---------- */
const hits = new Map();
function limited(key, max) {
  const now = Date.now(); const arr = (hits.get(key) || []).filter((t) => now - t < 60000);
  if (arr.length >= max) { hits.set(key, arr); return true; }
  arr.push(now); hits.set(key, arr); return false;
}
const rateCheck = (key, max) => { if (limited(key, max)) throw X(429, 'ทำรายการเร็วเกินไป รอสักครู่', 'RATE'); };

const newCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (const x of crypto.randomBytes(6)) s += A[x % A.length]; return s; };
const normCode = (c) => String(c || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
const rand = () => crypto.randomInt(0, 2 ** 32) / 2 ** 32;
const gid = (v) => { const n = Number(v); if (!Number.isInteger(n) || n <= 0) throw X(404, 'ไม่พบเกมนี้', 'NOT_FOUND'); return n; };

async function areFriends(a, b) {
  const { rows } = await pool.query(
    `SELECT 1 FROM friendships WHERE status = 'accepted'
       AND ((requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1))`, [a, b]);
  return Boolean(rows[0]);
}

/* ---------- อ่าน / ล็อก ---------- */
async function load(id, client = pool, lock = false) {
  const g = (await client.query(`SELECT * FROM wt_games WHERE id = $1${lock ? ' FOR UPDATE' : ''}`, [id])).rows[0];
  if (!g) throw X(404, 'ไม่พบเกมนี้', 'NOT_FOUND');
  const players = (await client.query('SELECT * FROM wt_players WHERE game_id = $1 ORDER BY slot', [id])).rows;
  return { g, players };
}
function mySlot(players, userId) {
  const p = players.find((x) => x.user_id === userId);
  if (!p) throw X(403, 'คุณไม่ได้อยู่ในเกมนี้', 'NOT_PLAYER');
  return p.slot;
}
async function tx(fn) {
  const client = await pool.connect();
  try { await client.query('BEGIN'); const r = await fn(client); await client.query('COMMIT'); return r; } catch (err) { await client.query('ROLLBACK').catch(() => {}); throw err; } finally { client.release(); }
}

/* ---------- ความหมายภาษาไทย (คลังศัพท์ของแอป · ช่วยเรียนคำที่เล่น) ---------- */
const thCache = new Map();
async function meanings(words) {
  const need = [...new Set(words.map((w) => String(w).toLowerCase()))].filter((w) => !thCache.has(w));
  if (need.length) {
    const { rows } = await pool.query(
      `SELECT DISTINCT ON (lower(e.headword)) lower(e.headword) AS w, s.thai_meaning AS th, s.cefr
         FROM vocab_entries e JOIN vocab_senses s ON s.entry_id = e.id
        WHERE lower(e.headword) = ANY($1::text[]) AND s.thai_meaning IS NOT NULL
        ORDER BY lower(e.headword), s.cefr NULLS LAST, s.id`, [need]);
    const got = new Map(rows.map((r) => [r.w, { th: r.th, cefr: r.cefr }]));
    for (const w of need) { thCache.set(w, got.get(w) || null); }
    if (thCache.size > 20000) thCache.clear();
  }
  return Object.fromEntries(words.map((w) => [w, thCache.get(String(w).toLowerCase()) || null]));
}

/* ---------- มุมมองของผู้เล่น (ไม่มีถุง/ตัวในมืออีกฝ่าย) ---------- */
const PREMIUM_LIST = [...E.PREMIUM.entries()].map(([k, kind]) => ({ r: Math.floor(k / E.SIZE), c: k % E.SIZE, kind }));
async function view(g, players, userId) {
  const me = mySlot(players, userId);
  const users = (await pool.query('SELECT id, username, avatar, avatar_image, exp FROM users WHERE id = ANY($1::int[])',
    [players.map((p) => p.user_id).filter(Boolean)])).rows;
  const U = new Map(users.map((u) => [u.id, u]));
  const moves = (await pool.query(
    'SELECT turn_no, slot, kind, tiles, words, score, created_at FROM wt_moves WHERE game_id = $1 ORDER BY id DESC LIMIT 40', [g.id])).rows.reverse();
  const th = await meanings(moves.flatMap((m) => (m.kind === 'play' && Array.isArray(m.words) ? m.words.map((w) => w.word) : [])));
  const lvl = Bot.LEVELS[g.bot_level] || null;
  const last = [...moves].reverse().find((m) => m.kind !== 'end') || null;
  const idleMs = Date.now() - new Date(g.last_move_at).getTime();
  const isTurn = g.status === 'playing' && g.turn_slot === me;
  return {
    id: g.id, mode: g.mode, status: g.status, version: g.version,
    code: g.mode === 'friend' && g.status === 'waiting' && g.created_by === userId ? g.code : null,
    bot: lvl ? { level: g.bot_level, levelTh: lvl.th, name: lvl.name } : null,
    size: E.SIZE, center: E.CENTER, premium: PREMIUM_LIST, values: E.VALUE, bingo: E.BINGO,
    board: g.board, bagCount: g.bag.length, turnNo: g.turn_no, scoreless: g.scoreless, scorelessEnd: E.SCORELESS_END,
    mySlot: me, turnSlot: g.turn_slot, myTurn: isTurn,
    rack: players[me].rack,
    // เกมที่ยังรอเพื่อน: มีผู้เล่นคนเดียว → ใส่ช่องว่าง "รอเพื่อนเข้าร่วม" ให้หน้าเว็บแสดงสองฝั่งเสมอ
    players: (players.length < 2 ? [...players, { slot: 1, user_id: null, waiting: true, rack: [], score: 0, plays: 0 }] : players).map((p) => {
      const u = p.user_id ? U.get(p.user_id) : null;
      return {
        slot: p.slot, me: p.slot === me, bot: !p.user_id && !p.waiting, waiting: Boolean(p.waiting),
        name: u ? u.username : (lvl ? `${lvl.name} (บอท${lvl.th})` : 'รอเพื่อนเข้าร่วม'),
        id: u ? u.id : null, avatar: u ? u.avatar : null, avatarImage: u ? u.avatar_image : null,
        score: p.score, rackCount: Array.isArray(p.rack) ? p.rack.length : 0, plays: p.plays,
        online: u ? realtime.isOnline(u.id) : !p.waiting, exp: p.slot === me ? p.exp : undefined,
      };
    }),
    moves: moves.map((m) => ({
      turn: m.turn_no, slot: m.slot, kind: m.kind, score: m.score, at: m.created_at,
      tiles: m.kind === 'play' ? m.tiles : undefined,
      count: m.kind === 'exchange' ? Number(m.tiles && m.tiles.n) || 0 : undefined,
      words: Array.isArray(m.words) ? m.words.map((w) => ({ ...w, th: m.kind === 'play' && th[w.word] ? th[w.word].th : null, cefr: m.kind === 'play' && th[w.word] ? th[w.word].cefr : null })) : undefined,
      adjust: m.kind === 'end' ? m.tiles : undefined,
    })),
    lastPlay: last && last.kind === 'play' ? { slot: last.slot, cells: last.tiles.map((t) => ({ r: t.r, c: t.c })) } : null,
    winnerSlot: g.winner_slot, endReason: g.end_reason, finishedAt: g.finished_at,
    canClaim: g.mode === 'friend' && g.status === 'playing' && !isTurn && idleMs > CFG.timeoutHours * 3600 * 1000,
    claimAt: g.mode === 'friend' && g.status === 'playing' && !isTurn ? new Date(new Date(g.last_move_at).getTime() + CFG.timeoutHours * 3600 * 1000) : null,
    limits: { dailyCap: CFG.dailyCap, minPlays: CFG.minPlaysForExp, expScoreMax: CFG.expScoreMax, expPerScore: CFG.expPerScore, winBonus: CFG.winBonus, timeoutHours: CFG.timeoutHours },
  };
}

/* ---------- แจ้งผู้เล่น (WebSocket) ---------- */
function notify(g, players, extra = {}) {
  for (const p of players) if (p.user_id) realtime.sendToUser(p.user_id, 'wt:update', { id: g.id, version: g.version, turnSlot: g.turn_slot, status: g.status, ...extra });
}

/* ---------- จบเกม + EXP ---------- */
async function finish(client, g, players, reason, forcedWinner = null) {
  const adjust = players.map(() => 0);
  if (reason === 'out') {
    const outSlot = players.findIndex((p) => !p.rack.length);
    players.forEach((p, i) => { if (i !== outSlot) { const v = E.rackValue(p.rack); adjust[i] -= v; adjust[outSlot] += v; } });
  } else if (reason === 'scoreless') {
    players.forEach((p, i) => { adjust[i] -= E.rackValue(p.rack); });
  }
  players.forEach((p, i) => { p.score += adjust[i]; });
  let winner = forcedWinner;
  if (winner === null) winner = players[0].score === players[1].score ? null : (players[0].score > players[1].score ? 0 : 1);
  for (const p of players) await client.query('UPDATE wt_players SET score = $3 WHERE game_id = $1 AND slot = $2', [g.id, p.slot, p.score]);
  await client.query('INSERT INTO wt_moves (game_id, turn_no, slot, kind, tiles, score) VALUES ($1, $2, $3, $4, $5, 0)',
    [g.id, g.turn_no + 1, g.turn_slot, 'end', JSON.stringify({ reason, adjust, left: players.map((p) => p.rack.length) })]);
  const r = (await client.query(
    `UPDATE wt_games SET status = 'finished', winner_slot = $2, end_reason = $3, finished_at = NOW(), version = version + 1, last_move_at = NOW()
      WHERE id = $1 RETURNING *`, [g.id, winner, reason])).rows[0];
  Object.assign(g, r);
  return { winner, reason };
}

/** EXP ตอนจบเกม (หลัง COMMIT) — ครั้งเดียวต่อผู้เล่นต่อเกม (exp IS NULL) */
async function awardExp(g, players, { resignedSlot = null, timedOutSlot = null } = {}) {
  const out = {};
  for (const p of players) {
    if (!p.user_id) continue;
    let amount = 0;
    if (p.plays >= CFG.minPlaysForExp && p.slot !== timedOutSlot) {
      amount = Math.min(CFG.expScoreMax, Math.floor(Math.max(0, p.score) / CFG.expPerScore));
      const bonus = g.mode === 'friend' ? CFG.winBonus.friend : CFG.winBonus[g.bot_level] || 0;
      if (p.slot !== resignedSlot) {
        if (g.winner_slot === p.slot) amount += bonus;
        else if (g.winner_slot === null) amount += Math.floor(bonus / 2);
      }
    }
    const claim = await pool.query('UPDATE wt_players SET exp = 0 WHERE game_id = $1 AND slot = $2 AND exp IS NULL RETURNING slot', [g.id, p.slot]);
    if (!claim.rows[0]) continue;   // ให้ไปแล้ว
    const r = amount > 0 ? await grantExp(p.user_id, amount, { reason: 'wordtiles', dailyCap: CFG.dailyCap }) : { gained: 0, levelInfo: null };
    await pool.query('UPDATE wt_players SET exp = $3 WHERE game_id = $1 AND slot = $2', [g.id, p.slot, r.gained]);
    p.exp = r.gained;
    out[p.user_id] = { gained: r.gained, levelInfo: r.levelInfo, leveledUp: r.leveledUp, capped: r.gained < amount, earned: amount };
    realtime.sendToUser(p.user_id, 'wt:exp', { id: g.id, gained: r.gained, levelInfo: r.levelInfo });
  }
  return out;
}

/* ---------- การกระทำในตา (ใช้ร่วมกันทั้งคนและบอท) — เรียกภายใน transaction ที่ล็อกเกมแล้ว ---------- */
async function applyTurn(client, g, players, slot, act) {
  const p = players[slot];
  let result = { kind: act.kind };
  if (act.kind === 'play') {
    const ev = E.evaluate(g.board, act.tiles);
    const rack = E.useRack(p.rack, ev.placements);
    g.board = E.place(g.board, ev.placements);
    const d = E.draw(g.bag, rack); p.rack = d.rack; g.bag = d.bag;
    p.score += ev.score; p.plays += 1; g.scoreless = 0;
    await client.query('INSERT INTO wt_moves (game_id, turn_no, slot, kind, tiles, words, score) VALUES ($1, $2, $3, $4, $5, $6, $7)',
      [g.id, g.turn_no, slot, 'play', JSON.stringify(ev.placements), JSON.stringify(ev.words.map((w) => ({ word: w.word, score: w.score }))), ev.score]);
    result = { kind: 'play', score: ev.score, words: ev.words.map((w) => ({ word: w.word, score: w.score })), bingo: ev.bingo };
  } else if (act.kind === 'exchange') {
    if (g.bag.length < E.RACK) throw X(409, `แลกตัวได้เมื่อในถุงเหลืออย่างน้อย ${E.RACK} ตัว`, 'BAG_LOW');
    const tiles = Array.isArray(act.tiles) ? act.tiles.map((t) => String(t).toLowerCase()) : [];
    if (!tiles.length || tiles.length > E.RACK || tiles.some((t) => !/^([a-z]|\?)$/.test(t))) throw X(400, 'เลือกตัวที่จะแลก 1–7 ตัว', 'BAD_TILES');
    const left = [...p.rack];
    for (const t of tiles) { const i = left.indexOf(t); if (i < 0) throw X(400, 'ตัวที่เลือกไม่อยู่ในมือ', 'NOT_IN_RACK'); left.splice(i, 1); }
    const d = E.draw(g.bag, left);
    const bag = [...d.bag, ...tiles];
    for (let i = bag.length - 1; i > 0; i -= 1) { const j = crypto.randomInt(i + 1); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    p.rack = d.rack; g.bag = bag; g.scoreless += 1;
    await client.query('INSERT INTO wt_moves (game_id, turn_no, slot, kind, tiles, score) VALUES ($1, $2, $3, $4, $5, 0)',
      [g.id, g.turn_no, slot, 'exchange', JSON.stringify({ n: tiles.length })]);
    result = { kind: 'exchange', count: tiles.length };
  } else if (act.kind === 'pass') {
    g.scoreless += 1;
    await client.query('INSERT INTO wt_moves (game_id, turn_no, slot, kind, score) VALUES ($1, $2, $3, $4, 0)', [g.id, g.turn_no, slot, 'pass']);
  } else {
    throw X(400, 'การกระทำไม่ถูกต้อง', 'BAD_ACTION');
  }
  for (const x of players) await client.query('UPDATE wt_players SET rack = $3, score = $4, plays = $5 WHERE game_id = $1 AND slot = $2', [g.id, x.slot, JSON.stringify(x.rack), x.score, x.plays]);
  let end = null;
  if (act.kind === 'play' && !p.rack.length && !g.bag.length) end = 'out';
  else if (g.scoreless >= E.SCORELESS_END) end = 'scoreless';
  const r = (await client.query(
    `UPDATE wt_games SET board = $2, bag = $3, scoreless = $4, turn_no = turn_no + 1, turn_slot = $5, version = version + 1, last_move_at = NOW()
      WHERE id = $1 RETURNING *`, [g.id, JSON.stringify(g.board), JSON.stringify(g.bag), g.scoreless, end ? g.turn_slot : 1 - slot])).rows[0];
  Object.assign(g, r);
  if (end) result.end = await finish(client, g, players, end);
  return result;
}

/* ---------- บอท ---------- */
const botRunning = new Set();
function scheduleBot(id, delay = CFG.botDelayMs) {
  if (botRunning.has(id)) return;
  botRunning.add(id);
  setTimeout(() => { botTurn(id).catch((err) => console.error('[wordtiles/bot]', err.message)).finally(() => botRunning.delete(id)); }, delay);
}
async function botTurn(id) {
  // คิดท่านอกล็อก (อาจใช้เวลา ≤ 1.5 วิ) แล้วล็อก + ตรวจว่าเกมยังเป็นสถานะเดิมก่อนบันทึก
  const { g: g0, players: p0 } = await load(id);
  if (g0.mode !== 'bot' || g0.status !== 'playing' || p0[g0.turn_slot].user_id) return null;
  const choice = Bot.choose(g0.board, p0[g0.turn_slot].rack, g0.bot_level, g0.bag.length);
  let res; let g; let players;
  await tx(async (client) => {
    ({ g, players } = await load(id, client, true));
    if (g.version !== g0.version || g.status !== 'playing' || players[g.turn_slot].user_id) { res = null; return; }
    const act = choice.kind === 'play' ? { kind: 'play', tiles: choice.placements } : choice;
    res = await applyTurn(client, g, players, g.turn_slot, act);
  });
  if (!res) return null;
  if (res.end) await awardExp(g, players);
  notify(g, players, { by: 'bot' });
  return res;
}

/* ---------- API ---------- */
async function overview(userId) {
  await pool.query(
    `UPDATE wt_games SET status = 'cancelled', end_reason = 'cancel', finished_at = NOW(), version = version + 1
      WHERE status = 'waiting' AND created_at < NOW() - ($1 || ' days')::interval AND created_by = $2`, [String(CFG.waitingDays), userId]);
  const games = (await pool.query(
    `SELECT g.id, g.mode, g.bot_level, g.status, g.code, g.turn_slot, g.created_by, g.last_move_at, g.created_at, me.slot AS my_slot, me.score AS my_score,
            op.score AS op_score, op.user_id AS op_id, u.username AS op_name, u.avatar AS op_avatar, u.avatar_image AS op_avatar_image
       FROM wt_players me JOIN wt_games g ON g.id = me.game_id
       LEFT JOIN wt_players op ON op.game_id = g.id AND op.slot <> me.slot
       LEFT JOIN users u ON u.id = op.user_id
      WHERE me.user_id = $1 AND g.status IN ('waiting', 'playing')
      ORDER BY (g.status = 'playing' AND g.turn_slot = me.slot) DESC, g.last_move_at DESC LIMIT 20`, [userId])).rows;
  const invites = (await pool.query(
    `SELECT g.id, g.code, i.created_at, u.id AS from_id, u.username AS from_name
       FROM wt_invites i JOIN wt_games g ON g.id = i.game_id JOIN users u ON u.id = i.from_id
      WHERE i.to_id = $1 AND g.status = 'waiting' ORDER BY i.created_at DESC LIMIT 10`, [userId])).rows;
  const recent = (await pool.query(
    `SELECT g.id, g.mode, g.bot_level, g.winner_slot, g.end_reason, g.finished_at, me.slot AS my_slot, me.score AS my_score, me.exp,
            op.score AS op_score, u.username AS op_name
       FROM wt_players me JOIN wt_games g ON g.id = me.game_id
       LEFT JOIN wt_players op ON op.game_id = g.id AND op.slot <> me.slot LEFT JOIN users u ON u.id = op.user_id
      WHERE me.user_id = $1 AND g.status = 'finished' ORDER BY g.finished_at DESC LIMIT 6`, [userId])).rows;
  const today = Number((await pool.query(
    `SELECT COALESCE(SUM(amount), 0)::int AS n FROM exp_log WHERE user_id = $1 AND reason = 'wordtiles'
        AND created_at >= (date_trunc('day', NOW() AT TIME ZONE 'Asia/Bangkok') AT TIME ZONE 'Asia/Bangkok')`, [userId])).rows[0].n);
  const lvName = (lv) => (Bot.LEVELS[lv] ? `${Bot.LEVELS[lv].name} (บอท${Bot.LEVELS[lv].th})` : '');
  return {
    games: games.map((x) => ({
      id: x.id, mode: x.mode, status: x.status, botLevel: x.bot_level,
      code: x.status === 'waiting' && x.created_by === userId ? x.code : null,
      myTurn: x.status === 'playing' && x.turn_slot === x.my_slot,
      myScore: x.my_score, opScore: x.op_score,
      opponent: x.mode === 'bot' ? { name: lvName(x.bot_level), bot: true } : (x.op_id ? { id: x.op_id, name: x.op_name, avatar: x.op_avatar, avatarImage: x.op_avatar_image, online: realtime.isOnline(x.op_id) } : null),
      at: x.last_move_at,
    })),
    invites: invites.map((x) => ({ id: x.id, code: x.code, from: { id: x.from_id, name: x.from_name }, at: x.created_at })),
    recent: recent.map((x) => ({
      id: x.id, mode: x.mode, botLevel: x.bot_level, opponent: x.mode === 'bot' ? lvName(x.bot_level) : x.op_name,
      result: x.winner_slot === null ? 'draw' : (x.winner_slot === x.my_slot ? 'win' : 'loss'), endReason: x.end_reason,
      myScore: x.my_score, opScore: x.op_score, exp: x.exp, at: x.finished_at,
    })),
    bots: Object.entries(Bot.LEVELS).map(([id, v]) => ({ id, name: v.name, th: v.th, winBonus: CFG.winBonus[id] })),
    expToday: today,
    limits: { dailyCap: CFG.dailyCap, minPlays: CFG.minPlaysForExp, expScoreMax: CFG.expScoreMax, expPerScore: CFG.expPerScore, winBonus: CFG.winBonus, maxFriendGames: CFG.maxFriendGames, timeoutHours: CFG.timeoutHours, bingo: E.BINGO },
  };
}

function deal(bagIn) {
  let bag = bagIn; const racks = [];
  for (let i = 0; i < 2; i += 1) { const d = E.draw(bag, []); racks.push(d.rack); bag = d.bag; }
  return { bag, racks };
}

async function createBot(userId, { level } = {}) {
  if (!Bot.LEVELS[level]) throw X(400, 'เลือกระดับบอท: ง่าย ปกติ หรือ ยาก', 'BAD_LEVEL');
  rateCheck(`wt:create:${userId}`, CFG.createPerMin);
  const active = (await pool.query(
    `SELECT g.id FROM wt_games g JOIN wt_players p ON p.game_id = g.id AND p.user_id = $1 WHERE g.mode = 'bot' AND g.status = 'playing' LIMIT 1`, [userId])).rows[0];
  if (active) throw X(409, 'คุณมีเกมกับบอทที่ยังเล่นค้างอยู่ — เล่นต่อหรือยอมแพ้เกมนั้นก่อน', 'ACTIVE_BOT', { gameId: active.id });
  const { bag, racks } = deal(E.newBag(rand));
  const id = await tx(async (client) => {
    const g = (await client.query(
      `INSERT INTO wt_games (mode, bot_level, status, board, bag, turn_slot, created_by) VALUES ('bot', $1, 'playing', $2, $3, 0, $4) RETURNING id`,
      [level, JSON.stringify(E.emptyBoard()), JSON.stringify(bag), userId])).rows[0];
    await client.query('INSERT INTO wt_players (game_id, slot, user_id, rack) VALUES ($1, 0, $2, $3), ($1, 1, NULL, $4)', [g.id, userId, JSON.stringify(racks[0]), JSON.stringify(racks[1])]);
    return g.id;
  });
  return state(userId, id);
}

async function activeFriendCount(userId) {
  return Number((await pool.query(
    `SELECT COUNT(*)::int AS n FROM wt_games g JOIN wt_players p ON p.game_id = g.id AND p.user_id = $1
      WHERE g.mode = 'friend' AND g.status IN ('waiting', 'playing')`, [userId])).rows[0].n);
}

async function createFriend(userId, { friendId } = {}) {
  rateCheck(`wt:create:${userId}`, CFG.createPerMin);
  if (await activeFriendCount(userId) >= CFG.maxFriendGames) throw X(409, `มีเกมกับเพื่อนค้างอยู่ครบ ${CFG.maxFriendGames} เกมแล้ว — เล่นให้จบหรือยกเลิกก่อน`, 'TOO_MANY');
  const id = await tx(async (client) => {
    let g = null;
    for (let t = 0; t < 5 && !g; t += 1) {
      try {
        g = (await client.query(
          `INSERT INTO wt_games (code, mode, status, board, bag, created_by) VALUES ($1, 'friend', 'waiting', $2, $3, $4) RETURNING id`,
          [newCode(), JSON.stringify(E.emptyBoard()), JSON.stringify(E.newBag(rand)), userId])).rows[0];
      } catch (err) { if (err.code !== '23505') throw err; }
    }
    if (!g) throw X(500, 'สร้างเกมไม่สำเร็จ ลองใหม่', 'CODE');
    await client.query('INSERT INTO wt_players (game_id, slot, user_id) VALUES ($1, 0, $2)', [g.id, userId]);
    return g.id;
  });
  if (friendId) await invite(userId, id, { friendId });
  return state(userId, id);
}

async function invite(userId, id, { friendId } = {}) {
  rateCheck(`wt:inv:${userId}`, CFG.invitesPerMin);
  const fid = Number(friendId);
  const { g, players } = await load(gid(id));
  mySlot(players, userId);
  if (g.mode !== 'friend' || g.status !== 'waiting') throw X(409, 'เกมนี้เริ่มแล้วหรือจบแล้ว', 'NOT_WAITING');
  if (!Number.isInteger(fid) || fid === userId || !(await areFriends(userId, fid))) throw X(403, 'ชวนได้เฉพาะเพื่อน', 'NOT_FRIEND');
  await pool.query(
    `INSERT INTO wt_invites (game_id, from_id, to_id) VALUES ($1, $2, $3) ON CONFLICT (game_id, to_id) DO UPDATE SET created_at = NOW()`, [g.id, userId, fid]);
  const me = (await pool.query('SELECT username FROM users WHERE id = $1', [userId])).rows[0];
  realtime.sendToUser(fid, 'wt:invite', { id: g.id, code: g.code, from: { id: userId, name: me ? me.username : '' } });
  return { ok: true, online: realtime.isOnline(fid) };
}

async function declineInvite(userId, id) {
  await pool.query('DELETE FROM wt_invites WHERE game_id = $1 AND to_id = $2', [gid(id), userId]);
  return { ok: true };
}

async function join(userId, code) {
  rateCheck(`wt:join:${userId}`, 20);
  const c = normCode(code);
  if (c.length !== 6) throw X(400, 'รหัสเกมมี 6 ตัว', 'BAD_CODE');
  const row = (await pool.query('SELECT id FROM wt_games WHERE code = $1', [c])).rows[0];
  if (!row) throw X(404, 'ไม่พบเกมนี้ ตรวจรหัสอีกครั้ง', 'NOT_FOUND');
  let g; let players;
  await tx(async (client) => {
    ({ g, players } = await load(row.id, client, true));
    if (players.some((p) => p.user_id === userId)) return;   // อยู่ในเกมแล้ว
    if (g.status !== 'waiting') throw X(409, g.status === 'playing' ? 'เกมนี้มีผู้เล่นครบแล้ว' : 'เกมนี้จบหรือถูกยกเลิกแล้ว', 'NOT_WAITING');
    if (await isBlockedEither(g.created_by, userId)) throw X(404, 'ไม่พบเกมนี้ ตรวจรหัสอีกครั้ง', 'NOT_FOUND');
    if (await activeFriendCount(userId) >= CFG.maxFriendGames) throw X(409, `คุณมีเกมกับเพื่อนค้างอยู่ครบ ${CFG.maxFriendGames} เกมแล้ว`, 'TOO_MANY');
    const { bag, racks } = deal(g.bag);
    await client.query('UPDATE wt_players SET rack = $2 WHERE game_id = $1 AND slot = 0', [g.id, JSON.stringify(racks[0])]);
    await client.query('INSERT INTO wt_players (game_id, slot, user_id, rack) VALUES ($1, 1, $2, $3)', [g.id, userId, JSON.stringify(racks[1])]);
    await client.query('DELETE FROM wt_invites WHERE game_id = $1', [g.id]);
    g = (await client.query(
      `UPDATE wt_games SET status = 'playing', bag = $2, turn_slot = $3, version = version + 1, last_move_at = NOW() WHERE id = $1 RETURNING *`,
      [g.id, JSON.stringify(bag), crypto.randomInt(2)])).rows[0];
    players = (await client.query('SELECT * FROM wt_players WHERE game_id = $1 ORDER BY slot', [g.id])).rows;
  });
  notify(g, players, { event: 'join' });
  return view(g, players, userId);
}

async function cancel(userId, id) {
  let g; let players;
  await tx(async (client) => {
    ({ g, players } = await load(gid(id), client, true));
    mySlot(players, userId);
    if (g.status !== 'waiting') throw X(409, 'ยกเลิกได้เฉพาะเกมที่ยังไม่มีเพื่อนเข้าร่วม — ถ้าเริ่มแล้วใช้ "ยอมแพ้"', 'NOT_WAITING');
    g = (await client.query(`UPDATE wt_games SET status = 'cancelled', end_reason = 'cancel', finished_at = NOW(), version = version + 1 WHERE id = $1 RETURNING *`, [g.id])).rows[0];
    await client.query('DELETE FROM wt_invites WHERE game_id = $1', [g.id]);
  });
  return { ok: true };
}

async function state(userId, id) {
  const { g, players } = await load(gid(id));
  mySlot(players, userId);
  // บอทค้าง (เช่น เซิร์ฟเวอร์รีสตาร์ตระหว่างรอบอท) → ให้บอทเล่นต่อ
  if (g.mode === 'bot' && g.status === 'playing' && !players[g.turn_slot].user_id && Date.now() - new Date(g.last_move_at).getTime() > 2500) scheduleBot(g.id, 0);
  return view(g, players, userId);
}

async function preview(userId, id, { tiles } = {}) {
  rateCheck(`wt:pv:${userId}`, CFG.previewPerMin);
  const { g, players } = await load(gid(id));
  const slot = mySlot(players, userId);
  if (g.status !== 'playing') throw X(409, 'เกมนี้จบแล้ว', 'ENDED');
  try {
    const ev = E.evaluate(g.board, tiles);
    E.useRack(players[slot].rack, ev.placements);
    return { ok: true, score: ev.score, bingo: ev.bingo, words: ev.words.map((w) => ({ word: w.word, score: w.score })) };
  } catch (err) {
    if (err instanceof E.EngineError) return { ok: false, error: err.message, code: err.code, invalid: err.invalid || [] };
    throw err;
  }
}

/** ตาของผู้เล่น: kind = play (tiles) | exchange (tiles = ตัวอักษร) | pass */
async function act(userId, id, body = {}) {
  rateCheck(`wt:act:${userId}`, CFG.actionsPerMin);
  const kind = String(body.kind || '');
  if (!['play', 'exchange', 'pass'].includes(kind)) throw X(400, 'การกระทำไม่ถูกต้อง', 'BAD_ACTION');
  let g; let players; let res; let slot;
  await tx(async (client) => {
    ({ g, players } = await load(gid(id), client, true));
    slot = mySlot(players, userId);
    if (g.status !== 'playing') throw X(409, g.status === 'waiting' ? 'รอเพื่อนเข้าร่วมก่อน' : 'เกมนี้จบแล้ว', 'NOT_PLAYING');
    if (g.turn_slot !== slot) throw X(409, 'ยังไม่ถึงตาคุณ', 'NOT_YOUR_TURN');
    if (body.version !== undefined && Number(body.version) !== g.version) throw X(409, 'กระดานเปลี่ยนแล้ว — โหลดใหม่', 'STALE');
    try { res = await applyTurn(client, g, players, slot, { kind, tiles: body.tiles }); } catch (err) {
      if (err instanceof E.EngineError) throw X(400, err.message, err.code, { invalid: err.invalid || [] });
      throw err;
    }
  });
  if (res.end) res.exp = (await awardExp(g, players))[userId] || null;
  notify(g, players, { by: userId });
  if (!res.end && g.mode === 'bot') scheduleBot(g.id);
  return { ...res, view: await view(g, players, userId) };
}

async function resign(userId, id) {
  let g; let players; let slot;
  await tx(async (client) => {
    ({ g, players } = await load(gid(id), client, true));
    slot = mySlot(players, userId);
    if (g.status !== 'playing') throw X(409, 'เกมนี้ยังไม่เริ่มหรือจบแล้ว', 'NOT_PLAYING');
    await client.query('INSERT INTO wt_moves (game_id, turn_no, slot, kind, score) VALUES ($1, $2, $3, $4, 0)', [g.id, g.turn_no, slot, 'resign']);
    await finish(client, g, players, 'resign', 1 - slot);
  });
  const exp = await awardExp(g, players, { resignedSlot: slot });
  notify(g, players, { event: 'resign' });
  return { ok: true, exp: exp[userId] || null, view: await view(g, players, userId) };
}

async function claim(userId, id) {
  let g; let players; let slot;
  await tx(async (client) => {
    ({ g, players } = await load(gid(id), client, true));
    slot = mySlot(players, userId);
    if (g.mode !== 'friend' || g.status !== 'playing') throw X(409, 'ขอชนะได้เฉพาะเกมกับเพื่อนที่กำลังเล่น', 'NOT_PLAYING');
    if (g.turn_slot === slot) throw X(409, 'ตอนนี้เป็นตาคุณ', 'YOUR_TURN');
    if (Date.now() - new Date(g.last_move_at).getTime() < CFG.timeoutHours * 3600 * 1000) throw X(409, `อีกฝ่ายยังมีเวลาเล่น (ครบ ${CFG.timeoutHours} ชั่วโมงก่อนจึงขอชนะได้)`, 'TOO_EARLY');
    await client.query('INSERT INTO wt_moves (game_id, turn_no, slot, kind, score) VALUES ($1, $2, $3, $4, 0)', [g.id, g.turn_no, 1 - slot, 'timeout']);
    await finish(client, g, players, 'timeout', slot);
  });
  const exp = await awardExp(g, players, { timedOutSlot: 1 - slot });
  notify(g, players, { event: 'timeout' });
  return { ok: true, exp: exp[userId] || null, view: await view(g, players, userId) };
}

module.exports = {
  WordTilesError, CFG, overview, createBot, createFriend, invite, declineInvite, join, cancel, state, preview, act, resign, claim,
  _botTurn: botTurn, _hits: hits, _botRunning: botRunning,
};
