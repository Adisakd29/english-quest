'use strict';
/*
  v1.42.0 (แพตช์เดิม) มินิเกมจุดพักใจ — ทุกผลตัดสินที่เซิร์ฟเวอร์ (ไม่เชื่อคะแนนจากหน้าเว็บ)
    skip  ปาหินแฉลบน้ำ (ริมทะเลสาบฝั่งตะวันตก): ผู้เล่นส่งแค่ "แรง + มุมเอียง" → เซิร์ฟเวอร์คำนวณด้วยตัวจำลองชุดเดียวกัน (public/js/calm-mg-sim.js) + ลม/seed ที่เซิร์ฟเวอร์สุ่ม
          คนในห้องเห็นก้อนหินแฉลบด้วย (ไม่มีข้อมูลส่วนตัว)
    fly   จับหิ่งห้อยคำศัพท์ (ทุ่งหญ้า): เห็นความหมายไทย → แตะหิ่งห้อยที่ถือตัวอักษรตามลำดับ · เซิร์ฟเวอร์ตรวจทีละตัว · 5 คำต่อรอบ (A1 → B1)
          คำ/ความหมายจากคลังเดียวกับคำถามตกปลา (services/calm/quiz.js — ระดับ CEFR จากคลัง ไม่เดาเอง)
    board XO คำศัพท์ที่โต๊ะปิกนิกลานกางเต็นท์: นั่งที่โต๊ะ (g0/g1) → ชวนคนที่นั่งฝั่งตรงข้าม (ต้องกดยอมรับ) หรือเล่นกับบอท
          ตาของเรา: เลือกช่อง → ตอบคำถามคำศัพท์ให้ถูกจึงได้ลงช่องนั้น (ผิด/หมดเวลา = เสียตา) · ลุก/ออก = แพ้
          ผู้ที่บล็อกกันชวนกันไม่ได้ · ไม่มีช่องพิมพ์ข้อความในเกม
    boat  แข่งเรือกระดาษ (ลำธารน้ำตก): สนามสร้างจาก seed ของเซิร์ฟเวอร์ · ผู้เล่นส่ง "การบังคับ" ทั้งรอบ → เซิร์ฟเวอร์เล่นซ้ำทีละ tick
          ส่งเร็วกว่าเวลาจริงของรอบ = ไม่รับ
  รางวัล: EXP ใจสงบ (ไม่ให้ Coin · ไม่ให้ EXP หลัก) · เพดานต่อเกมต่อวัน (เวลาไทย) · สถิติส่วนตัวในตาราง calm_minigames
*/
const crypto = require('crypto');
const pool = require('../../config/db');
const realtime = require('../../realtime');
const SIM = require('../../public/js/calm-mg-sim');
const QZ = require('./quiz');

const tm = (X, Z) => ({ x: Math.round(X * 100 + 800), y: Math.round(645 + (Z / 1.6) * 100) });
// ตำแหน่งในแมป (พิกัดเดียวกับ services/calm/index.js) · client สร้างฉาก/ป้ายจากข้อมูลชุดนี้
const TABLE = { X: -27.4, Z: 7.6, r: 0.2 };   // โต๊ะปิกนิกลานกางเต็นท์ (calm3d.js)
const TABLE_SEATS = [-1, 1].map((k, i) => {
  const X = TABLE.X + Math.sin(TABLE.r) * 0.62 * k; const Z = TABLE.Z + Math.cos(TABLE.r) * 0.62 * k;
  return { id: `g${i}`, ...tm(X, Z), hd: k < 0 ? TABLE.r : TABLE.r + Math.PI, table: true };   // หันหน้าเข้าโต๊ะ
});
const PLACES = {
  skip: { ...tm(-21, -3.3), name: 'ลานหินริมน้ำ', en: 'STONE SKIPPING' },
  fly: { ...tm(-10.5, 12.6), name: 'ทุ่งหิ่งห้อย', en: 'FIREFLY MEADOW' },
  boat: { ...tm(29.2, -2.6), name: 'ท่าเรือกระดาษ', en: 'PAPER BOATS' },
  board: { ...tm(TABLE.X, TABLE.Z), name: 'XO คำศัพท์', en: 'WORD XO' },
};
const CFG = {
  dailyCap: { skip: 300, fly: 360, board: 400, boat: 300, card: 360, boathi: 300 },   // v1.43.0 boathi = แข่งเรือแบบทำคะแนนสูงสุด (แถว boat เดิมเก็บไว้)
  skip: { cooldownMs: 2200, expPer: 3 },
  fly: { words: 5, secs: 25, graceSecs: 3, maxMiss: 3, decoys: 3, minTapMs: 60, revealMs: 1300, levels: ['A1', 'A1', 'A2', 'A2', 'B1'], expWord: 12, expPerfect: 6 },
  board: { inviteMs: 20000, pickMs: 20000, graceSecs: 3, expCorrect: 4, expWin: 40, expDraw: 20, expLose: 10, minOwnTurns: 3, maxTurns: 40, botAcc: 0.7, botDelayMs: 1100, cefr: 'A2' },
  boat: { expBase: 8, expPer: 400, expPerStep: 4, expMax: 48, slackMs: 1500 },   // v1.43.0 EXP = 8 + 4 ต่อทุก 400 คะแนน (สูงสุด 48 ต่อรอบ)
  // v1.42.0 (แพตช์เดิม) ไพ่จับคู่คำศัพท์ในเต็นท์: 6 คู่ (คำอังกฤษ ↔ ความหมายไทย) · เปิดทีละ 2 ใบ · คู่ถูก = ได้คะแนนและเปิดต่อ · ไม่มีการเดิมพัน
  card: { pairs: 6, flipMs: 20000, backMs: 1300, inviteMs: 20000, expPair: 3, expWin: 30, expDraw: 15, expLose: 8, expSolo: 15, soloGoodFlips: 18, expSoloGood: 12, minPairsForBonus: 4, cefr: ['A1', 'A2'] },
};

class MgError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code; } }
const send = (p, type, payload) => { for (const s of p.sockets) realtime.send(s, type, payload); };
const rnd = (n) => crypto.randomInt(n);
const seed32 = () => crypto.randomInt(1, 2 ** 31);
let nowFn = () => Date.now();
const now = () => nowFn();

/* ---------------------------------------------------------------- สถิติ + EXP (เพดานต่อเกมต่อวัน) ---------------------------------------------------------------- */
async function stats(uid) {
  const { rows } = await pool.query('SELECT game, best, plays, wins, exp_today, exp_day = (NOW() AT TIME ZONE \'Asia/Bangkok\')::date AS today FROM calm_minigames WHERE user_id = $1', [uid]);
  const out = {};
  for (const g of Object.keys(CFG.dailyCap)) {
    const r = rows.find((x) => x.game === g);
    out[g] = { best: r ? r.best : 0, plays: r ? r.plays : 0, wins: r ? r.wins : 0, expToday: r && r.today ? r.exp_today : 0, cap: CFG.dailyCap[g] };
  }
  return out;
}
/** บันทึกผล 1 รอบ: คะแนนดีที่สุด · จำนวนรอบ · ชนะ · EXP (ตัดตามเพดานวันนี้) → เพิ่มใน user_calm */
async function record(uid, game, { score = 0, win = false, exp = 0 }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('INSERT INTO calm_minigames (user_id, game) VALUES ($1, $2) ON CONFLICT DO NOTHING', [uid, game]);
    const cur = (await client.query(`SELECT best, exp_today, exp_day = (NOW() AT TIME ZONE 'Asia/Bangkok')::date AS today FROM calm_minigames WHERE user_id = $1 AND game = $2 FOR UPDATE`, [uid, game])).rows[0];
    const used = cur.today ? cur.exp_today : 0;
    const want = Math.max(0, Math.round(exp));
    const gained = Math.max(0, Math.min(want, CFG.dailyCap[game] - used));
    const sc = Math.max(0, Math.round(score));
    await client.query(`UPDATE calm_minigames SET best = GREATEST(best, $3), plays = plays + 1, wins = wins + $4, exp_day = (NOW() AT TIME ZONE 'Asia/Bangkok')::date,
        exp_today = $5, updated_at = NOW() WHERE user_id = $1 AND game = $2`, [uid, game, sc, win ? 1 : 0, used + gained]);
    if (gained > 0) {
      await client.query(`INSERT INTO user_calm (user_id, exp) VALUES ($1, $2)
        ON CONFLICT (user_id) DO UPDATE SET exp = user_calm.exp + $2, updated_at = NOW()`, [uid, gained]);
    }
    await client.query('COMMIT');
    return { gained, capped: gained < want, best: Math.max(cur.best, sc), newBest: sc > cur.best && sc > 0, expToday: used + gained, cap: CFG.dailyCap[game] };
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
}
async function finish(ctx, p, game, result) {
  const r = await record(p.id, game, result);
  if (r.gained > 0) await ctx.calmExpChanged(ctx.room, p, now());
  return r;
}

/* ---------------------------------------------------------------- ปาหินแฉลบน้ำ ---------------------------------------------------------------- */
async function skipStart(ctx) {
  const { p, nearPt } = ctx;
  if (!nearPt(p, PLACES.skip)) throw new MgError(400, 'เดินไปที่ลานหินริมน้ำก่อนนะ', 'FAR');
  const g = { game: 'skip', id: crypto.randomBytes(5).toString('hex'), seed: seed32(), wind: rnd(7) - 3, at: now(), last: 0 };
  p.mg = g;
  const st = (await stats(p.id)).skip;
  send(p, 'calm:mg:skip:ready', { id: g.id, wind: g.wind, best: st.best, expToday: st.expToday, cap: st.cap });
}
async function skipThrow(ctx, msg) {
  const { p, room, sendRoom } = ctx; const g = p.mg;
  if (!g || g.game !== 'skip' || msg.id !== g.id) throw new MgError(409, 'กด "ปาหินแฉลบ" ที่ลานหินก่อนนะ', 'MG_NO_GAME');
  const t = now();
  if (t - g.last < CFG.skip.cooldownMs) throw new MgError(429, 'รอหินก้อนเดิมจมก่อนนะ', 'MG_COOLDOWN');
  const power = Number(msg.power); const angle = Number(msg.angle);
  if (!Number.isFinite(power) || !Number.isFinite(angle)) throw new MgError(400, 'ข้อมูลการปาไม่ถูกต้อง', 'MG_BAD');
  if (!ctx.nearPt(p, PLACES.skip)) throw new MgError(400, 'เดินกลับไปที่ลานหินริมน้ำก่อนนะ', 'FAR');
  g.last = t;
  const r = SIM.skip(g.seed, g.wind, power, angle);
  const rec = await finish(ctx, p, 'skip', { score: r.skips, exp: r.skips * CFG.skip.expPer });
  // รอบถัดไป: seed ใหม่ · ลมเปลี่ยนได้เล็กน้อย
  g.seed = seed32(); g.wind = Math.max(-3, Math.min(3, g.wind + rnd(3) - 1));
  send(p, 'calm:mg:skip:result', { id: g.id, ...r, exp: rec.gained, capped: rec.capped, best: rec.best, newBest: rec.newBest, expToday: rec.expToday, cap: rec.cap, nextWind: g.wind });
  sendRoom(room, 'calm:mg:stone', { id: p.id, path: r.path, sunk: r.sunk, skips: r.skips }, { about: p.id }).catch(() => {});
}

/* ---------------------------------------------------------------- จับหิ่งห้อยคำศัพท์ ---------------------------------------------------------------- */
function flyWord(lv, used) {
  for (let k = 0; k < 8; k += 1) {
    const q = QZ.build('scramble', lv, used);
    const w = String(q.answer || '').toLowerCase();
    if (!/^[a-z]{4,8}$/.test(w) || used.includes(w)) continue;
    const decoys = []; const abc = 'abcdefghijklmnopqrstuvwxyz';
    while (decoys.length < CFG.fly.decoys) { const c = abc[rnd(26)]; if (!w.includes(c) && !decoys.includes(c)) decoys.push(c); }
    const letters = [...w, ...decoys].map((c) => ({ c })); for (let i = letters.length - 1; i > 0; i -= 1) { const j = rnd(i + 1); [letters[i], letters[j]] = [letters[j], letters[i]]; }
    return { w, th: q.prompt, cefr: q.cefr, letters: letters.map((x, i) => ({ i, c: x.c, used: false })), pos: 0, miss: 0 };
  }
  throw new MgError(503, 'เตรียมคำศัพท์ไม่สำเร็จ ลองใหม่อีกครั้งนะ', 'MG_WORD');
}
function flyPublic(g) {
  const W = g.word;
  return { id: g.id, round: g.round + 1, of: CFG.fly.words, th: W.th, cefr: W.cefr, len: W.w.length, letters: W.letters.map((l) => ({ i: l.i, c: l.c })), secs: CFG.fly.secs, score: g.score };
}
function flyArm(ctx, g) {
  clearTimeout(g.timer);
  const W = g.word; const due = Math.max(0, (W.at || now()) - now()) + (CFG.fly.secs + CFG.fly.graceSecs) * 1000;   // v1.43.0 (รอบ 7) นับเวลาจากตอนคำเริ่มจริง (หลังช่วงเฉลยคำก่อน)
  const rd = g.round;
  g.timer = setTimeout(() => { if (ctx.p.mg === g && !g.done && g.round === rd) flyNext(ctx, g, false).catch((e) => console.error('[calm/mg fly]', e.message)); }, due);
  if (g.timer.unref) g.timer.unref();
}
async function flyStart(ctx) {
  const { p, nearPt } = ctx;
  if (!nearPt(p, PLACES.fly)) throw new MgError(400, 'เดินไปที่ทุ่งหิ่งห้อยก่อนนะ', 'FAR');
  if (p.mg && p.mg.timer) clearTimeout(p.mg.timer);
  const g = { game: 'fly', id: crypto.randomBytes(5).toString('hex'), round: 0, score: 0, ok: 0, perfect: 0, usedWords: [], lastTap: 0, done: false };
  g.word = flyWord(CFG.fly.levels[0], g.usedWords); g.usedWords.push(g.word.w); g.word.at = now();
  p.mg = g; flyArm(ctx, g);
  const st = (await stats(p.id)).fly;
  send(p, 'calm:mg:fly:word', { ...flyPublic(g), best: st.best, expToday: st.expToday, cap: st.cap, first: true });
}
/** จบคำนี้ (ok = สะกดครบ) → คำถัดไป หรือจบรอบ */
async function flyNext(ctx, g, ok) {
  const { p } = ctx; const W = g.word;
  clearTimeout(g.timer);
  let pts = 0;
  if (ok) {
    const secs = Math.floor((now() - W.at) / 1000);
    pts = Math.max(2, 10 + Math.max(0, 10 - Math.floor(secs / 2)) - W.miss * 2);
    g.score += pts; g.ok += 1; if (!W.miss) g.perfect += 1;
  }
  const reveal = { word: W.w, th: W.th, ok, pts, miss: W.miss };
  g.round += 1;
  if (g.round >= CFG.fly.words) {
    g.done = true; p.mg = null;
    const rec = await finish(ctx, p, 'fly', { score: g.score, exp: g.ok * CFG.fly.expWord + g.perfect * CFG.fly.expPerfect });
    send(p, 'calm:mg:fly:end', { id: g.id, reveal, score: g.score, ok: g.ok, perfect: g.perfect, of: CFG.fly.words, exp: rec.gained, capped: rec.capped, best: rec.best, newBest: rec.newBest, expToday: rec.expToday, cap: rec.cap });
    return;
  }
  g.word = flyWord(CFG.fly.levels[g.round], g.usedWords); g.usedWords.push(g.word.w); g.word.at = now() + CFG.fly.revealMs;   // v1.43.0 (รอบ 7) คำใหม่เริ่มนับหลังเฉลยคำเดิมจบ
  flyArm(ctx, g);
  send(p, 'calm:mg:fly:word', { ...flyPublic(g), reveal });
}
async function flyTap(ctx, msg) {
  const { p } = ctx; const g = p.mg;
  if (!g || g.game !== 'fly' || g.done || msg.id !== g.id) throw new MgError(409, 'เริ่มเกมจับหิ่งห้อยก่อนนะ', 'MG_NO_GAME');
  const t = now(); const W = g.word; const i = Number(msg.i);
  // v1.43.0 (รอบ 7) ตรวจสถานะก่อนนับทุกครั้ง: การแตะต้องเป็นของ "คำนี้" (round ตรง) — การแตะที่ค้างจากคำก่อน/ช่วงเฉลย ไม่นับ (เดิมไปตกที่ตัวอักษรของคำใหม่ = ผิดเอง/ข้ามคำ)
  const ign = (why) => send(p, 'calm:mg:fly:tap', { id: g.id, i, ignored: why, round: g.round + 1, pos: W.pos });
  if (msg.round !== undefined && Number(msg.round) !== g.round + 1) { ign('stale'); return; }
  if (t < W.at - 250) { ign('early'); return; }
  if (t - g.lastTap < CFG.fly.minTapMs) { ign('fast'); return; }   // แตะรัวเกินคน = ไม่นับ (ไม่ลงโทษ · แจ้งกลับให้หน้าจอปลด "รอผล")
  g.lastTap = t;
  if (t > W.at + (CFG.fly.secs + CFG.fly.graceSecs) * 1000) { await flyNext(ctx, g, false); return; }
  const L = W.letters.find((x) => x.i === i);
  if (!L || L.used) { ign('used'); return; }
  if (L.c === W.w[W.pos]) {
    L.used = true; W.pos += 1;
    // ตัวอักษรสุดท้าย: แจ้งว่า "จับได้" ก่อนเสมอ (หน้าจอเติมช่องสุดท้ายให้เห็น) แล้วค่อยส่งเฉลย/คำถัดไป
    send(p, 'calm:mg:fly:tap', { id: g.id, i: L.i, ok: true, pos: W.pos, round: g.round + 1, done: W.pos >= W.w.length });
    if (W.pos >= W.w.length) { await flyNext(ctx, g, true); return; }
  } else {
    W.miss += 1;
    if (W.miss >= CFG.fly.maxMiss) { await flyNext(ctx, g, false); return; }
    send(p, 'calm:mg:fly:tap', { id: g.id, i: L.i, ok: false, pos: W.pos, miss: W.miss, left: CFG.fly.maxMiss - W.miss, round: g.round + 1 });
  }
}

/* ---------------------------------------------------------------- XO คำศัพท์ (โต๊ะปิกนิก) ---------------------------------------------------------------- */
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const winner = (b) => { for (const [a, c, d] of LINES) if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a]; return null; };
const tableOf = (room) => { if (!room.xo) room.xo = { invite: null, game: null }; return room.xo; };
const seatOf = (room, uid) => { for (const q of TABLE_SEATS) if (room.seats && room.seats.get(q.id) === uid) return q.id; return null; };
const otherSeated = (room, uid) => { for (const q of TABLE_SEATS) { const o = room.seats && room.seats.get(q.id); if (o && o !== uid) return o; } return null; };
function xoView(G, forUid) {
  const me = G.sides.X === forUid ? 'X' : 'O';
  const nm = (s) => (G.sides[s] === 'bot' ? 'บอท' : (G.names[s] || ''));
  return { gid: G.id, board: G.board, me, turn: G.turn, myTurn: G.sides[G.turn] === forUid, names: { X: nm('X'), O: nm('O') }, bot: G.bot, pending: G.q ? G.q.cell : null, turnSecs: Math.round(CFG.board.pickMs / 1000) };
}
function xoPlayers(ctx, G) { return ['X', 'O'].map((s) => G.sides[s]).filter((u) => u !== 'bot').map((u) => ctx.room.players.get(u)).filter(Boolean); }
function xoBroadcast(ctx, G, extra = {}) { for (const q of xoPlayers(ctx, G)) send(q, 'calm:mg:xo:state', { ...xoView(G, q.id), ...extra }); }
function xoArmPick(ctx, G) {
  clearTimeout(G.timer);
  if (G.sides[G.turn] === 'bot') { G.timer = setTimeout(() => botTurn(ctx, G).catch((e) => console.error('[calm/mg xo bot]', e.message)), CFG.board.botDelayMs); }
  else G.timer = setTimeout(() => { if (ctx.room.xo && ctx.room.xo.game === G && !G.q) xoAfterTurn(ctx, G, null, false, 'pick_time').catch(() => {}); }, CFG.board.pickMs);
  if (G.timer.unref) G.timer.unref();
}
function xoNewGame(ctx, xUid, oUid) {
  const T = tableOf(ctx.room);
  const name = (u) => (u === 'bot' ? 'บอท' : (ctx.room.players.get(u) || {}).name || '');
  const G = { id: crypto.randomBytes(5).toString('hex'), board: Array(9).fill(null), sides: { X: xUid, O: oUid }, names: { X: name(xUid), O: name(oUid) }, turn: 'X', bot: oUid === 'bot',
    turns: 0, own: { X: 0, O: 0 }, correct: { X: 0, O: 0 }, q: null, timer: null, used: [], done: false };
  T.game = G; T.invite = null;
  xoBroadcast(ctx, G, { start: true });
  xoArmPick(ctx, G);
  return G;
}
async function xoInvite(ctx) {
  const { p, room } = ctx; const T = tableOf(room);
  if (!seatOf(room, p.id)) throw new MgError(400, 'นั่งที่โต๊ะปิกนิกก่อนนะ', 'MG_NOT_SEATED');
  if (T.game && !T.game.done) throw new MgError(409, 'โต๊ะนี้กำลังเล่นกันอยู่', 'MG_BUSY');
  const oid = otherSeated(room, p.id); const o = oid && room.players.get(oid);
  if (!o) throw new MgError(409, 'ยังไม่มีใครนั่งฝั่งตรงข้าม — ลองเล่นกับบอทก่อนได้นะ', 'MG_NO_OPP');
  if (ctx.related(p, o)) throw new MgError(403, 'ชวนผู้เล่นคนนี้ไม่ได้', 'MG_BLOCKED');
  if (T.invite && now() - T.invite.at < CFG.board.inviteMs) throw new MgError(409, 'มีคำชวนค้างอยู่ รอคำตอบก่อนนะ', 'MG_PENDING');
  const inv = { from: p.id, to: o.id, at: now(), timer: null };
  inv.timer = setTimeout(() => { if (T.invite === inv) { T.invite = null; send(p, 'calm:mg:xo:declined', { reason: 'timeout' }); send(o, 'calm:mg:xo:invite-off', {}); } }, CFG.board.inviteMs);
  if (inv.timer.unref) inv.timer.unref();
  T.invite = inv;
  send(o, 'calm:mg:xo:invited', { from: { id: p.id, name: p.name }, secs: CFG.board.inviteMs / 1000 });
  send(p, 'calm:mg:xo:waiting', { to: { id: o.id, name: o.name }, secs: CFG.board.inviteMs / 1000 });
}
async function xoReply(ctx, msg) {
  const { p, room } = ctx; const T = tableOf(room); const inv = T.invite;
  if (!inv || inv.to !== p.id) throw new MgError(409, 'คำชวนหมดเวลาแล้ว', 'MG_NO_INVITE');
  clearTimeout(inv.timer); T.invite = null;
  const from = room.players.get(inv.from);
  if (!msg.ok) { if (from) send(from, 'calm:mg:xo:declined', { reason: 'no' }); return; }
  if (!from || !seatOf(room, from.id) || !seatOf(room, p.id)) throw new MgError(409, 'อีกฝ่ายลุกจากโต๊ะไปแล้ว', 'MG_NO_OPP');
  if (T.game && !T.game.done) throw new MgError(409, 'โต๊ะนี้กำลังเล่นกันอยู่', 'MG_BUSY');
  xoNewGame(ctx, from.id, p.id);
}
async function xoBot(ctx) {
  const { p, room } = ctx; const T = tableOf(room);
  if (!seatOf(room, p.id)) throw new MgError(400, 'นั่งที่โต๊ะปิกนิกก่อนนะ', 'MG_NOT_SEATED');
  if (T.game && !T.game.done) throw new MgError(409, 'โต๊ะนี้กำลังเล่นกันอยู่', 'MG_BUSY');
  if (T.invite) { clearTimeout(T.invite.timer); T.invite = null; }
  xoNewGame(ctx, p.id, 'bot');
}
function myGame(ctx) {
  const T = tableOf(ctx.room); const G = T.game;
  if (!G || G.done || (G.sides.X !== ctx.p.id && G.sides.O !== ctx.p.id)) throw new MgError(409, 'ยังไม่ได้เริ่มเกม XO', 'MG_NO_GAME');
  return G;
}
async function xoPick(ctx, msg) {
  const G = myGame(ctx); const side = G.sides.X === ctx.p.id ? 'X' : 'O';
  if (G.turn !== side) throw new MgError(409, 'ยังไม่ถึงตาของเรา', 'MG_NOT_TURN');
  if (G.q) return;
  const cell = Number(msg.cell);
  if (!Number.isInteger(cell) || cell < 0 || cell > 8 || G.board[cell]) throw new MgError(400, 'เลือกช่องที่ยังว่างนะ', 'MG_BAD_CELL');
  clearTimeout(G.timer);
  const type = rnd(2) ? 'en2th' : 'th2en';
  const q = QZ.build(type, CFG.board.cefr, G.used); G.used.push(...q.senses);
  G.q = { q, cell, side, at: now() };
  const secs = QZ.SECS[q.type];
  G.timer = setTimeout(() => { if (G.q && G.q.q === q) xoAnswer(ctx, { gid: G.id, choice: null }, side).catch(() => {}); }, (secs + CFG.board.graceSecs) * 1000);
  if (G.timer.unref) G.timer.unref();
  send(ctx.p, 'calm:mg:xo:q', { gid: G.id, cell, q: QZ.publicQ(q) });
  for (const o of xoPlayers(ctx, G)) if (o.id !== ctx.p.id) send(o, 'calm:mg:xo:state', { ...xoView(G, o.id), thinking: cell });
}
async function xoAnswer(ctx, msg, forceSide = null) {
  const G = (ctx.room.xo || {}).game;
  if (!G || G.done || !G.q || msg.gid !== G.id) return;
  const side = forceSide || (G.sides.X === ctx.p.id ? 'X' : G.sides.O === ctx.p.id ? 'O' : null);
  if (!side || G.q.side !== side) return;
  const { q, cell, at } = G.q; G.q = null; clearTimeout(G.timer);
  const late = now() > at + (QZ.SECS[q.type] + CFG.board.graceSecs) * 1000;
  const ok = !late && msg.choice !== null && QZ.check(q, { choice: msg.choice });
  const answerer = ctx.room.players.get(G.sides[side]);
  if (answerer) send(answerer, 'calm:mg:xo:reveal', { gid: G.id, ok, quiz: QZ.reveal(q) });
  await xoAfterTurn(ctx, G, cell, ok, ok ? null : late || msg.choice === null ? 'time' : 'wrong');
}
/** หลังจบตา: ลงช่อง (ถ้าตอบถูก) → ชนะ/เสมอ/ตาถัดไป */
async function xoAfterTurn(ctx, G, cell, ok, why) {
  if (G.done) return;
  const side = G.turn;
  if (ok && cell !== null) { G.board[cell] = side; G.own[side] += 1; G.correct[side] += 1; }
  G.turns += 1;
  const w = winner(G.board);
  const full = G.board.every(Boolean);
  if (w || full || G.turns >= CFG.board.maxTurns) { await xoEnd(ctx, G, w || 'draw', { last: { cell, ok, by: side, why } }); return; }
  G.turn = side === 'X' ? 'O' : 'X';
  xoBroadcast(ctx, G, { last: { cell, ok, by: side, why } });
  xoArmPick(ctx, G);
}
async function botTurn(ctx, G) {
  if (G.done || G.sides[G.turn] !== 'bot') return;
  const b = G.board; const me = G.turn; const op = me === 'X' ? 'O' : 'X';
  const empty = b.map((v, i) => (v ? null : i)).filter((i) => i !== null);
  const finishing = (s) => empty.find((i) => { const t = b.slice(); t[i] = s; return winner(t) === s; });
  let cell = finishing(me); if (cell === undefined) cell = finishing(op);
  if (cell === undefined) cell = !b[4] ? 4 : empty[rnd(empty.length)];
  const ok = Math.random() < CFG.board.botAcc;   // บอทตอบถูก 70%
  await xoAfterTurn(ctx, G, cell, ok, ok ? null : 'wrong');
}
async function xoEnd(ctx, G, result, extra = {}) {
  G.done = true; clearTimeout(G.timer);
  const T = tableOf(ctx.room); if (T.game === G) T.game = null;
  for (const side of ['X', 'O']) {
    const uid = G.sides[side]; if (uid === 'bot') continue;
    const q = ctx.room.players.get(uid);
    const out = result === 'draw' ? 'draw' : result === side ? 'win' : 'lose';
    // เพิ่งเริ่มแล้วลุก/แพ้เร็ว: ไม่ได้ EXP รางวัลจบเกม (กันเปิด-ปิดเกมเก็บ EXP) · EXP ตอบถูกยังได้
    const played = G.turns >= CFG.board.minOwnTurns * 2 || (extra.forfeit && extra.forfeit !== side && G.turns >= 4);   // เล่นครบอย่างน้อย 6 ตา (อีกฝ่ายลุกหนี: 4 ตา)
    const bonus = !played ? 0 : out === 'win' ? CFG.board.expWin : out === 'draw' ? CFG.board.expDraw : CFG.board.expLose;
    const exp = G.correct[side] * CFG.board.expCorrect + bonus;
    let rec = null;
    try { rec = await record(uid, 'board', { score: G.correct[side], win: out === 'win', exp }); if (q && rec.gained > 0) await ctx.calmExpChanged(ctx.room, q, now()); } catch (e) { console.error('[calm/mg xo]', e.message); }
    if (q) send(q, 'calm:mg:xo:end', { gid: G.id, board: G.board, result: out, line: LINES.find((l) => result !== 'draw' && l.every((i) => G.board[i] === result)) || null, forfeit: extra.forfeit || null, bot: G.bot,
      exp: rec ? rec.gained : 0, capped: rec ? rec.capped : false, expToday: rec ? rec.expToday : 0, cap: CFG.dailyCap.board, last: extra.last || null });
  }
}
/** ลุกจากโต๊ะ / ออกจากห้อง ระหว่างเกม = แพ้ · ระหว่างชวน = ยกเลิกคำชวน (เรียกจาก services/calm/index.js) */
function onSeatLeft(ctx, uid, seat = null) {
  if (tentOf(seat) !== null) { onCardSeatLeft(ctx, uid, seat); return; }   // เบาะในเต็นท์ = เกมไพ่
  const T = ctx.room.xo; if (!T) return;
  if (T.invite && (T.invite.from === uid || T.invite.to === uid)) {
    clearTimeout(T.invite.timer);
    const other = ctx.room.players.get(T.invite.from === uid ? T.invite.to : T.invite.from);
    if (other) send(other, T.invite.from === uid ? 'calm:mg:xo:invite-off' : 'calm:mg:xo:declined', { reason: 'left' });
    T.invite = null;
  }
  const G = T.game;
  if (G && !G.done && (G.sides.X === uid || G.sides.O === uid)) {
    const side = G.sides.X === uid ? 'X' : 'O'; const win = side === 'X' ? 'O' : 'X';
    xoEnd(ctx, G, win, { forfeit: side }).catch((e) => console.error('[calm/mg xo]', e.message));
  }
}

/* ---------------------------------------------------------------- แข่งเรือกระดาษ ---------------------------------------------------------------- */
async function boatStart(ctx) {
  const { p, nearPt } = ctx;
  if (!nearPt(p, PLACES.boat)) throw new MgError(400, 'เดินไปที่ท่าเรือกระดาษริมลำธารก่อนนะ', 'FAR');
  if (p.mg && p.mg.timer) clearTimeout(p.mg.timer);
  const g = { game: 'boat', id: crypto.randomBytes(5).toString('hex'), seed: seed32(), at: now() };
  p.mg = g;
  const st = (await stats(p.id)).boathi;
  send(p, 'calm:mg:boat:ready', { id: g.id, seed: g.seed, best: st.best, expToday: st.expToday, cap: st.cap, tps: SIM.BOAT.tps });
}
async function boatDone(ctx, msg) {
  const { p } = ctx; const g = p.mg;
  if (!g || g.game !== 'boat' || msg.id !== g.id) throw new MgError(409, 'เริ่มแข่งเรือที่ท่าเรือก่อนนะ', 'MG_NO_GAME');
  p.mg = null;
  if (!SIM.validInputs(msg.inputs)) throw new MgError(400, 'ข้อมูลการบังคับเรือไม่ถูกต้อง', 'MG_BAD');
  const r = SIM.boatRun(SIM.course(g.seed), msg.inputs);
  const realMs = now() - g.at; const needMs = (r.ticks / SIM.BOAT.tps) * 1000;
  if (realMs + CFG.boat.slackMs < needMs) throw new MgError(400, 'ผลการแข่งเร็วกว่าเวลาจริง — ไม่บันทึกรอบนี้', 'MG_TOO_FAST');
  const B = CFG.boat; const exp = r.ticks < SIM.BOAT.tps * 5 ? 0 : Math.min(B.expMax, B.expBase + Math.floor(r.score / B.expPer) * B.expPerStep);   // เล่นไม่ถึง 5 วิ = ไม่ได้ EXP
  const rec = await finish(ctx, p, 'boathi', { score: r.score, exp });
  let top = [];   // v1.43.0 อันดับคะแนนสูงสุด 5 อันดับ (ไม่บังคับ · ชื่อที่แสดงในเกมเท่านั้น)
  try { top = (await pool.query("SELECT u.username AS name, m.best FROM calm_minigames m JOIN users u ON u.id = m.user_id WHERE m.game = 'boathi' AND m.best > 0 ORDER BY m.best DESC, m.updated_at ASC LIMIT 5")).rows; } catch (_) { top = []; }
  send(p, 'calm:mg:boat:result', { id: g.id, ...r, exp: rec.gained, capped: rec.capped, best: rec.best, newBest: rec.newBest, expToday: rec.expToday, cap: rec.cap, top: top.map((x) => ({ name: x.name, best: x.best, me: x.name === p.name })) });
}

/* ---------------------------------------------------------------- ไพ่จับคู่คำศัพท์ (ในเต็นท์) ---------------------------------------------------------------- */
const tentOf = (seat) => { const m = /^t(\d)[ab]$/.exec(String(seat || '')); return m ? Number(m[1]) : null; };
const cardTables = (room) => { if (!room.cards) room.cards = new Map(); return room.cards; };
function cardTable(room, tent) { const M = cardTables(room); if (!M.has(tent)) M.set(tent, { invite: null, game: null }); return M.get(tent); }
function mySeat(room, uid) { for (const [sid, u] of room.seats || []) if (u === uid) return sid; return null; }
function tentMate(room, tent, uid) { for (const k of ['a', 'b']) { const u = room.seats && room.seats.get(`t${tent}${k}`); if (u && u !== uid) return u; } return null; }
/** สำรับ: 6 คู่ คำไม่ซ้ำ ความหมายไม่ชนกัน (ผ่านตัวกรองคำไม่เหมาะกับเด็กใน services/calm/quiz.js) */
/* v1.43.0 (รอบ 7) ไพ่หลายโหมด — คำ/ภาพ/ประโยคตัวอย่างมาจากชุด Picture Quest ที่ตรวจแล้ว (data/picture-quest/*.json: ภาพเรนเดอร์ Blender
   ไม่มีตัวอักษรในภาพ · คำแปล + ประโยคตัวอย่างของแต่ละวัตถุ) — ไม่ใช้เนื้อหาที่ AI สร้างใหม่ ไม่ระบุ CEFR รายคำ
   meaning = คำ ↔ ความหมายไทย (เดิม) · picture = คำ ↔ ภาพวัตถุ (ครอปจากภาพฉาก) · sound = คำ ↔ เสียงอ่าน (เครื่องอ่านออกเสียงฝั่งผู้เล่น)
   sentence = คำ ↔ ประโยคตัวอย่างที่เว้นช่องคำนั้น · theme = คำ ↔ ความหมาย จากหมวดเดียวกัน (ครัว ห้องเรียน สวน ฯลฯ) */
const CARD_MODES = ['meaning', 'picture', 'sound', 'sentence', 'theme'];
let PQ = null;
function pqSets() {
  if (PQ) return PQ;
  const fs = require('fs'); const path = require('path'); const dir = path.join(__dirname, '..', '..', 'data', 'picture-quest');
  PQ = [];
  try {
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
      const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      const [vw, vh] = j.view || [1800, 1200];
      const objs = (j.objects || []).map((o) => {
        const w = String(o.word || '').trim(); const th = String(o.th || '').trim();
        if (!/^[a-z][a-z' -]{1,15}$/i.test(w) || !th || !Array.isArray(o.poly) || o.poly.length < 3) return null;
        const xs = o.poly.map((q) => q[0]); const ys = o.poly.map((q) => q[1]);
        let x0 = Math.max(0, Math.min(...xs)); let x1 = Math.min(vw, Math.max(...xs)); let y0 = Math.max(0, Math.min(...ys)); let y1 = Math.min(vh, Math.max(...ys));
        const bw = x1 - x0; const bh = y1 - y0; if (bw < 40 || bh < 40) return null;   // วัตถุเล็กเกินไป = ภาพไม่ชัดบนไพ่
        const side = Math.max(bw, bh) * 1.12; const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2;   // ครอปจัตุรัสรอบวัตถุ (+12%)
        x0 = Math.max(0, Math.min(vw - side, cx - side / 2)); y0 = Math.max(0, Math.min(vh - side, cy - side / 2));
        const re = new RegExp(`\\b${w.replace(/[^a-z' -]/gi, '').replace(/ /g, '\\s+')}s?\\b`, 'i');
        const ex = typeof o.example === 'string' && re.test(o.example) ? o.example.replace(re, '_____') : null;
        return { w, th, ex, pic: { src: j.photo, vw, vh, x: Math.round(x0), y: Math.round(y0), s: Math.round(Math.min(side, vw, vh)) } };
      }).filter(Boolean);
      if (objs.length >= CFG.card.pairs) PQ.push({ id: j.id, th: j.titleTh || j.title || j.id, objs });
    }
  } catch (e) { console.error('[calm/mg card pq]', e.message); }
  return PQ;
}
function shuffle(a) { for (let i = a.length - 1; i > 0; i -= 1) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
/** สำรับตามโหมด · คืน { cards, theme } (theme = ชื่อหมวดภาษาไทยถ้ามี) */
function dealMode(mode) {
  if (!CARD_MODES.includes(mode) || mode === 'meaning') return { cards: deal(), theme: null };
  const sets = pqSets(); if (!sets.length) return { cards: deal(), theme: null };
  const need = mode === 'sentence' ? (o) => o.ex : () => true;
  const usable = sets.filter((st) => st.objs.filter(need).length >= CFG.card.pairs);
  const set = usable.length ? usable[rnd(usable.length)] : null;
  const pool = set ? shuffle(set.objs.filter(need).slice()) : shuffle(sets.flatMap((st) => st.objs).filter(need));
  const pick = [];
  for (const o of pool) { if (pick.length >= CFG.card.pairs) break; if (!pick.some((q) => q.w.toLowerCase() === o.w.toLowerCase() || q.th === o.th)) pick.push(o); }
  if (pick.length < CFG.card.pairs) return { cards: deal(), theme: null };
  const cards = [];
  pick.forEach((o, k) => {
    cards.push({ k, side: 'en', text: o.w });
    if (mode === 'picture') cards.push({ k, side: 'pic', text: o.w, pic: o.pic });
    else if (mode === 'sound') cards.push({ k, side: 'snd', text: o.w });
    else if (mode === 'sentence') cards.push({ k, side: 'ex', text: o.ex });
    else cards.push({ k, side: 'th', text: o.th });
  });
  shuffle(cards);
  return { cards: cards.map((c) => ({ ...c, open: false, done: false, by: null })), theme: set ? set.th : null };
}
function deal() {
  const pairs = []; const used = [];
  for (let k = 0; k < 6 && pairs.length < CFG.card.pairs; k += 1) {
    const q = QZ.build('match', CFG.card.cefr[k % 2], used);
    if (q.type !== 'match') continue;
    q.left.forEach((en, j) => {
      const th = q.right[q.answer[j]];
      if (pairs.length < CFG.card.pairs && !pairs.some((p) => p.en.toLowerCase() === en.toLowerCase() || p.th === th)) pairs.push({ en, th });
    });
    used.push(...q.senses);
  }
  if (pairs.length < CFG.card.pairs) throw new MgError(503, 'เตรียมไพ่ไม่สำเร็จ ลองใหม่อีกครั้งนะ', 'MG_WORD');
  const cards = [];
  pairs.forEach((p, k) => { cards.push({ k, side: 'en', text: p.en }); cards.push({ k, side: 'th', text: p.th }); });
  for (let i = cards.length - 1; i > 0; i -= 1) { const j = rnd(i + 1); [cards[i], cards[j]] = [cards[j], cards[i]]; }
  return cards.map((c) => ({ ...c, open: false, done: false, by: null }));
}
function cardView(G, forUid) {
  const me = G.solo ? 'A' : G.sides.A === forUid ? 'A' : 'B';
  return { gid: G.id, solo: G.solo, me, turn: G.turn, myTurn: G.solo || G.sides[G.turn] === forUid, names: G.names, score: G.score, flips: G.flips, n: G.cards.length,
    mode: G.mode || 'meaning', theme: G.theme || null,
    cards: G.cards.map((c) => (c.open || c.done ? { side: c.side, text: c.side === 'pic' && !c.done ? '' : c.text, done: c.done, by: c.by, ...(c.pic ? { pic: c.pic } : {}) } : null)) };
}
function cardPlayers(ctx, G) { return ['A', 'B'].map((s) => G.sides[s]).filter(Boolean).map((u) => ctx.room.players.get(u)).filter(Boolean); }
function cardBroadcast(ctx, G, extra = {}) { for (const q of cardPlayers(ctx, G)) send(q, 'calm:mg:card:state', { ...cardView(G, q.id), ...extra }); }
function cardArm(ctx, G) {
  clearTimeout(G.timer);
  G.timer = setTimeout(() => { if (G.done) return; G.cards.forEach((c) => { if (!c.done) c.open = false; }); G.picked = []; if (!G.solo) G.turn = G.turn === 'A' ? 'B' : 'A'; cardBroadcast(ctx, G, { note: 'time' }); cardArm(ctx, G); }, CFG.card.flipMs);
  if (G.timer.unref) G.timer.unref();
}
function cardNew(ctx, tent, aUid, bUid, mode = 'meaning') {
  const T = cardTable(ctx.room, tent);
  const nm = (u) => (u ? (ctx.room.players.get(u) || {}).name || '' : '');
  const dk = dealMode(mode);
  const G = { id: crypto.randomBytes(5).toString('hex'), tent, mode: CARD_MODES.includes(mode) ? mode : 'meaning', theme: dk.theme, cards: dk.cards, sides: { A: aUid, B: bUid || null }, names: { A: nm(aUid), B: nm(bUid) }, solo: !bUid,
    turn: 'A', score: { A: 0, B: 0 }, flips: 0, picked: [], busy: false, timer: null, done: false };
  T.game = G; T.invite = null;
  cardBroadcast(ctx, G, { start: true });
  cardArm(ctx, G);
  return G;
}
function cardSeatCheck(ctx) {
  const seat = mySeat(ctx.room, ctx.p.id); const tent = tentOf(seat);
  if (tent === null) throw new MgError(400, 'เข้าไปนั่งในเต็นท์ก่อนนะ', 'MG_NOT_SEATED');
  return tent;
}
async function cardInvite(ctx, msg = {}) {
  const { p, room } = ctx; const mode = CARD_MODES.includes(msg.mode) ? msg.mode : 'meaning'; const tent = cardSeatCheck(ctx); const T = cardTable(room, tent);
  if (T.game && !T.game.done) throw new MgError(409, 'กำลังเล่นไพ่กันอยู่', 'MG_BUSY');
  const oid = tentMate(room, tent, p.id); const o = oid && room.players.get(oid);
  if (!o) throw new MgError(409, 'ยังไม่มีใครนั่งในเต็นท์นี้ — เล่นคนเดียวก่อนได้นะ', 'MG_NO_OPP');
  if (ctx.related(p, o)) throw new MgError(403, 'ชวนผู้เล่นคนนี้ไม่ได้', 'MG_BLOCKED');
  if (T.invite && now() - T.invite.at < CFG.card.inviteMs) throw new MgError(409, 'มีคำชวนค้างอยู่ รอคำตอบก่อนนะ', 'MG_PENDING');
  const inv = { from: p.id, to: o.id, at: now(), timer: null, mode };
  inv.timer = setTimeout(() => { if (T.invite === inv) { T.invite = null; send(p, 'calm:mg:card:declined', { reason: 'timeout' }); send(o, 'calm:mg:card:invite-off', {}); } }, CFG.card.inviteMs);
  if (inv.timer.unref) inv.timer.unref();
  T.invite = inv;
  send(o, 'calm:mg:card:invited', { from: { id: p.id, name: p.name }, secs: CFG.card.inviteMs / 1000, mode });
  send(p, 'calm:mg:card:waiting', { to: { id: o.id, name: o.name }, secs: CFG.card.inviteMs / 1000 });
}
async function cardReply(ctx, msg) {
  const { p, room } = ctx; const tent = tentOf(mySeat(room, p.id)); if (tent === null) throw new MgError(409, 'คำชวนหมดเวลาแล้ว', 'MG_NO_INVITE');
  const T = cardTable(room, tent); const inv = T.invite;
  if (!inv || inv.to !== p.id) throw new MgError(409, 'คำชวนหมดเวลาแล้ว', 'MG_NO_INVITE');
  clearTimeout(inv.timer); T.invite = null;
  const from = room.players.get(inv.from);
  if (!msg.ok) { if (from) send(from, 'calm:mg:card:declined', { reason: 'no' }); return; }
  if (!from || tentOf(mySeat(room, from.id)) !== tent) throw new MgError(409, 'อีกฝ่ายออกจากเต็นท์ไปแล้ว', 'MG_NO_OPP');
  if (T.game && !T.game.done) throw new MgError(409, 'กำลังเล่นไพ่กันอยู่', 'MG_BUSY');
  cardNew(ctx, tent, from.id, p.id, inv.mode);
}
async function cardSolo(ctx, msg = {}) {
  const tent = cardSeatCheck(ctx); const T = cardTable(ctx.room, tent);
  if (T.game && !T.game.done) throw new MgError(409, 'กำลังเล่นไพ่กันอยู่', 'MG_BUSY');
  if (T.invite) { clearTimeout(T.invite.timer); T.invite = null; }
  cardNew(ctx, tent, ctx.p.id, null, CARD_MODES.includes(msg.mode) ? msg.mode : 'meaning');
}
async function cardFlip(ctx, msg) {
  const { p, room } = ctx; const tent = tentOf(mySeat(room, p.id));
  const G = tent !== null && (cardTables(room).get(tent) || {}).game;
  if (!G || G.done || msg.gid !== G.id) throw new MgError(409, 'ยังไม่ได้เริ่มเกมไพ่', 'MG_NO_GAME');
  const side = G.sides.A === p.id ? 'A' : G.sides.B === p.id ? 'B' : null;
  if (!side || (!G.solo && G.turn !== side)) throw new MgError(409, 'ยังไม่ถึงตาของเรา', 'MG_NOT_TURN');
  if (G.busy) return;   // กำลังคว่ำไพ่คู่ที่ไม่ตรงกลับ
  const i = Number(msg.i); const c = G.cards[i];
  if (!Number.isInteger(i) || !c || c.done || c.open) throw new MgError(400, 'เลือกไพ่ที่ยังคว่ำอยู่นะ', 'MG_BAD_CARD');
  c.open = true; G.picked.push(i); G.flips += 1;
  if (G.picked.length < 2) { cardBroadcast(ctx, G, { flipped: i }); cardArm(ctx, G); return; }
  const [a, b] = G.picked.map((k) => G.cards[k]); G.picked = [];
  if (a.k === b.k && a.side !== b.side) {
    a.done = true; b.done = true; a.by = side; b.by = side; G.score[side] += 1;
    if (G.cards.every((x) => x.done)) { await cardEnd(ctx, G, null); return; }
    cardBroadcast(ctx, G, { flipped: i, match: true }); cardArm(ctx, G);   // จับคู่ได้ = เปิดต่อ
    return;
  }
  G.busy = true; clearTimeout(G.timer);
  cardBroadcast(ctx, G, { flipped: i, match: false });
  const t = setTimeout(() => {
    if (G.done) return;
    a.open = false; b.open = false; G.busy = false;
    if (!G.solo) G.turn = G.turn === 'A' ? 'B' : 'A';
    cardBroadcast(ctx, G); cardArm(ctx, G);
  }, CFG.card.backMs);
  if (t.unref) t.unref();
}
async function cardEnd(ctx, G, forfeit) {
  G.done = true; clearTimeout(G.timer);
  const T = cardTables(ctx.room).get(G.tent); if (T && T.game === G) T.game = null;
  const total = G.score.A + G.score.B;
  for (const side of G.solo ? ['A'] : ['A', 'B']) {
    const uid = G.sides[side]; const q = ctx.room.players.get(uid);
    let out; let exp = G.score[side] * CFG.card.expPair; let win = false;
    if (G.solo) {
      out = forfeit ? 'quit' : 'done';
      if (!forfeit) exp += CFG.card.expSolo + (G.flips <= CFG.card.soloGoodFlips ? CFG.card.expSoloGood : 0);
    } else {
      const o = side === 'A' ? 'B' : 'A';
      out = forfeit ? (forfeit === side ? 'lose' : 'win') : G.score[side] > G.score[o] ? 'win' : G.score[side] < G.score[o] ? 'lose' : 'draw';
      win = out === 'win';
      const played = !forfeit || total >= CFG.card.minPairsForBonus;   // ลุกหนีเร็ว ๆ = ไม่มีรางวัลจบเกม (กันเปิด-ปิดเก็บ EXP)
      if (played) exp += out === 'win' ? CFG.card.expWin : out === 'draw' ? CFG.card.expDraw : CFG.card.expLose;
    }
    const score = G.solo ? (forfeit ? 0 : Math.max(0, 100 - Math.max(0, G.flips - 12) * 3)) : G.score[side];
    let rec = null;
    try { rec = await record(uid, 'card', { score, win, exp }); if (q && rec.gained > 0) await ctx.calmExpChanged(ctx.room, q, now()); } catch (e) { console.error('[calm/mg card]', e.message); }
    if (q) send(q, 'calm:mg:card:end', { gid: G.id, ...cardView(G, uid), result: out, forfeit: forfeit || null, exp: rec ? rec.gained : 0, capped: rec ? rec.capped : false, best: rec ? rec.best : 0, newBest: rec ? rec.newBest : false, expToday: rec ? rec.expToday : 0, cap: CFG.dailyCap.card });
  }
}
function onCardSeatLeft(ctx, uid, seat) {
  const tent = tentOf(seat); if (tent === null) return;
  const T = cardTables(ctx.room).get(tent); if (!T) return;
  if (T.invite && (T.invite.from === uid || T.invite.to === uid)) {
    clearTimeout(T.invite.timer);
    const other = ctx.room.players.get(T.invite.from === uid ? T.invite.to : T.invite.from);
    if (other) send(other, T.invite.from === uid ? 'calm:mg:card:invite-off' : 'calm:mg:card:declined', { reason: 'left' });
    T.invite = null;
  }
  const G = T.game;
  if (G && !G.done && (G.sides.A === uid || G.sides.B === uid)) cardEnd(ctx, G, G.sides.A === uid ? 'A' : 'B').catch((e) => console.error('[calm/mg card]', e.message));
}

/* ---------------------------------------------------------------- รับข้อความ ---------------------------------------------------------------- */
async function handle(ctx, msg) {
  switch (msg.type) {
    case 'calm:mg:stats': send(ctx.p, 'calm:mg:stats', { stats: await stats(ctx.p.id) }); return;
    case 'calm:mg:skip:start': await skipStart(ctx); return;
    case 'calm:mg:skip:throw': await skipThrow(ctx, msg); return;
    case 'calm:mg:fly:start': await flyStart(ctx); return;
    case 'calm:mg:fly:tap': await flyTap(ctx, msg); return;
    case 'calm:mg:boat:start': await boatStart(ctx); return;
    case 'calm:mg:boat:done': await boatDone(ctx, msg); return;
    case 'calm:mg:xo:invite': await xoInvite(ctx); return;
    case 'calm:mg:xo:reply': await xoReply(ctx, msg); return;
    case 'calm:mg:xo:bot': await xoBot(ctx); return;
    case 'calm:mg:xo:pick': await xoPick(ctx, msg); return;
    case 'calm:mg:xo:ans': await xoAnswer(ctx, msg); return;
    case 'calm:mg:xo:quit': onSeatLeft(ctx, ctx.p.id); return;
    case 'calm:mg:card:invite': await cardInvite(ctx, msg); return;
    case 'calm:mg:card:reply': await cardReply(ctx, msg); return;
    case 'calm:mg:card:solo': await cardSolo(ctx, msg); return;
    case 'calm:mg:card:flip': await cardFlip(ctx, msg); return;
    case 'calm:mg:card:quit': { const seat = mySeat(ctx.room, ctx.p.id); onCardSeatLeft(ctx, ctx.p.id, seat); return; }
    case 'calm:mg:quit': if (ctx.p.mg) { clearTimeout(ctx.p.mg.timer); ctx.p.mg = null; } return;
    default: throw new MgError(400, 'ไม่รู้จักคำสั่ง', 'MG_UNKNOWN');
  }
}
function worldInfo() { return { places: PLACES, tableSeats: TABLE_SEATS.map((q) => q.id), caps: CFG.dailyCap }; }
function cleanup(p) { if (p && p.mg) { clearTimeout(p.mg.timer); p.mg = null; } }

module.exports = { tentOf, MgError, CFG, PLACES, TABLE_SEATS, handle, onSeatLeft, worldInfo, stats, record, cleanup, _setNow: (f) => { nowFn = f || (() => Date.now()); }, _LINES: LINES, _winner: winner, _dealMode: dealMode, _pqSets: pqSets, CARD_MODES };
