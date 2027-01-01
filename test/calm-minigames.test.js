/*
  v1.42.0 (แพตช์เดิม) มินิเกมจุดพักใจ — ผู้เล่นจริงผ่าน WebSocket + ฐานข้อมูลจริง
  ผลตัดสินที่เซิร์ฟเวอร์ · เพดาน EXP ต่อวัน · XO 2 คน/บอท/บล็อก/ลุกหนี · เรือ: เล่นซ้ำจากการบังคับ + กันส่งเร็วกว่าเวลาจริง
*/
process.env.NODE_ENV = 'test';
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const WebSocket = require('ws');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { createApp } = require('../app');
const realtime = require('../realtime');
const calm = require('../services/calm');
calm.CFG.rejoinGraceMs = 0;   // เทสต์ส่วนใหญ่: หลุด = ออกทันที (เทสต์ช่วงผ่อนผันตั้งเอง)

let server; let port;
test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  server = http.createServer(createApp());
  realtime.attach(server);
  calm.init();
  await new Promise((r) => server.listen(0, r));
  port = server.address().port;
});
test.after(async () => {
  setTimeout(() => process.exit(0), 4000).unref();   // เทสต์ล้มกลางทาง (socket ค้าง) ก็ไม่ค้างทั้งชุด
  calm._reset();
  if (server.closeAllConnections) server.closeAllConnections();
  await new Promise((r) => server.close(r));
  await pool.end();
  setTimeout(() => process.exit(0), 100).unref();
});

let seq = 0;
async function makeUser() {
  seq += 1;
  const name = `cl${Date.now() % 1e7}${seq}`;
  const { rows } = await pool.query("INSERT INTO users (username, email, password_hash) VALUES ($1, $2, 'x') RETURNING id, token_version", [name, `${name}@gmail.com`]);
  return { id: rows[0].id, name, email: `${name}@gmail.com`, token: jwt.sign({ userId: rows[0].id, tv: rows[0].token_version || 0 }, process.env.JWT_SECRET) };
}
function connect(user) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?token=${user.token}`);
    const inbox = []; const waiters = [];
    ws.on('message', (raw) => {
      const msg = JSON.parse(String(raw));
      const i = waiters.findIndex((w) => w.match(msg));
      if (i >= 0) { const [w] = waiters.splice(i, 1); w.resolve(msg); } else inbox.push(msg);
    });
    const c = {
      ws, inbox,
      send: (type, payload = {}) => ws.send(JSON.stringify({ type, ...payload })),
      wait: (type, pred = () => true, ms = 6000) => new Promise((res, rej) => {
        const match = (m) => m.type === type && pred(m);
        const j = inbox.findIndex(match);
        if (j >= 0) { res(inbox.splice(j, 1)[0]); return; }
        const t = setTimeout(() => rej(new Error(`รอ ${type} ไม่ทัน`)), ms);
        waiters.push({ match, resolve: (m) => { clearTimeout(t); res(m); } });
      }),
      none: async (type, pred = () => true, ms = 600) => { await new Promise((r) => setTimeout(r, ms)); return !inbox.some((m) => m.type === type && pred(m)); },
      close: () => new Promise((r) => { ws.once('close', r); ws.close(); }),
    };
    ws.once('open', async () => { await c.wait('connected'); resolve(c); });
    ws.once('error', reject);
  });
}
async function enter(u) { const c = await connect(u); c.send('calm:join'); const st = await c.wait('calm:state'); return { c, st }; }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SIM = require('../public/js/calm-mg-sim');
const MG = calm.MG;
const P = MG.PLACES;
const me = (u) => calm.rooms.get(calm.where.get(u.id)).players.get(u.id);
const roomOf = (u) => calm.rooms.get(calm.where.get(u.id));
/** วางตัวละครที่จุดนั้น (แทนการเดิน — ทดสอบเงื่อนไขระยะแยกต่างหาก) */
function place(u, pt) { const p = me(u); p.fx = p.tx = pt.x; p.fy = p.ty = pt.y; p.at = Date.now(); }
const calmExp = async (u) => Number((await pool.query('SELECT COALESCE((SELECT exp FROM user_calm WHERE user_id = $1), 0) AS n', [u.id])).rows[0].n);
const mgRow = async (u, g) => (await pool.query('SELECT best, plays, wins, exp_today FROM calm_minigames WHERE user_id = $1 AND game = $2', [u.id, g])).rows[0];

test('ข้อมูลฉาก: จุดมินิเกม 4 จุดอยู่ในพื้นที่เดินได้ · ที่นั่งโต๊ะ g0/g1 · ส่งให้หน้าเว็บตอนเข้าห้อง', async () => {
  for (const [k, pt] of Object.entries(P)) { const c = calm.clampPt(pt.x, pt.y); if (k !== 'board') assert.deepStrictEqual(c, { x: pt.x, y: pt.y }, k); }
  const ids = calm.SEATS.map((q) => q.id);
  assert.ok(ids.includes('g0') && ids.includes('g1'));
  const u = await makeUser(); const { c, st } = await enter(u);
  assert.deepStrictEqual(Object.keys(st.world.mg.places).sort(), ['board', 'boat', 'fly', 'skip']);
  assert.ok(st.world.seats.some((q) => q.id === 'g0'));
  await c.close();
});

test('ปาหินแฉลบ: ต้องอยู่ที่ลานหิน · ผลคำนวณที่เซิร์ฟเวอร์ (ไม่รับคะแนนจากหน้าเว็บ) · EXP ใจสงบ = แฉลบ × 3 · คนอื่นเห็นหิน · รอจมก่อน · ข้อมูลแปลก = ไม่รับ', async () => {
  const a = await makeUser(); const b = await makeUser();
  const A = await enter(a); const B = await enter(b);
  A.c.send('calm:mg:skip:start');
  assert.strictEqual((await A.c.wait('calm:error')).code, 'FAR');
  place(a, P.skip);
  A.c.send('calm:mg:skip:start');
  const rd = await A.c.wait('calm:mg:skip:ready');
  assert.ok(rd.wind >= -3 && rd.wind <= 3 && rd.best === 0 && rd.cap === 300);
  const seed = me(a).mg.seed; const wind = me(a).mg.wind;
  const e0 = await calmExp(a);
  A.c.send('calm:mg:skip:throw', { id: rd.id, power: 0.9, angle: 20, skips: 99, score: 999 });
  const r = await A.c.wait('calm:mg:skip:result');
  const want = SIM.skip(seed, wind, 0.9, 20);
  assert.deepStrictEqual([r.skips, r.dist, r.path], [want.skips, want.dist, want.path], 'ผลจากตัวจำลองของเซิร์ฟเวอร์ (ค่า skips ที่หน้าเว็บส่งมาไม่มีผล)');
  assert.ok(r.skips >= 8, `ปาดีควรแฉลบหลายครั้ง (${r.skips})`);
  assert.strictEqual(r.exp, r.skips * 3);
  assert.strictEqual(await calmExp(a), e0 + r.exp);
  const st = await B.c.wait('calm:mg:stone', (m) => m.id === a.id);
  assert.deepStrictEqual(st.path, r.path); assert.ok(!JSON.stringify(st).includes('@'));
  A.c.send('calm:mg:skip:throw', { id: rd.id, power: 0.9, angle: 20 });
  assert.strictEqual((await A.c.wait('calm:error')).code, 'MG_COOLDOWN');
  await sleep(2300);
  A.c.send('calm:mg:skip:throw', { id: rd.id, power: 'x', angle: 20 });
  assert.strictEqual((await A.c.wait('calm:error')).code, 'MG_BAD');
  A.c.send('calm:mg:skip:throw', { id: 'nope', power: 0.5, angle: 20 });
  assert.strictEqual((await A.c.wait('calm:error')).code, 'MG_NO_GAME');
  // มุมเกิน 45° = จมทันที (0 ครั้ง · ไม่ได้ EXP แต่นับรอบ)
  A.c.send('calm:mg:skip:throw', { id: rd.id, power: 0.9, angle: 55 });
  const r2 = await A.c.wait('calm:mg:skip:result');
  assert.deepStrictEqual([r2.skips, r2.exp], [0, 0]);
  const row = await mgRow(a, 'skip');
  assert.deepStrictEqual([row.best, row.plays], [r.skips, 2]);
  await A.c.close(); await B.c.close();
});

test('เพดาน EXP ต่อเกมต่อวัน: เหลือ 5 → ได้แค่ 5 (capped) · วันใหม่ (เวลาไทย) เริ่มนับใหม่', async () => {
  const a = await makeUser();
  await pool.query("INSERT INTO calm_minigames (user_id, game, exp_day, exp_today) VALUES ($1, 'skip', (NOW() AT TIME ZONE 'Asia/Bangkok')::date, 295)", [a.id]);
  let r = await MG.record(a.id, 'skip', { score: 10, exp: 30 });
  assert.deepStrictEqual([r.gained, r.capped, r.expToday], [5, true, 300]);
  r = await MG.record(a.id, 'skip', { score: 3, exp: 9 });
  assert.deepStrictEqual([r.gained, r.best, r.newBest], [0, 10, false]);
  await pool.query("UPDATE calm_minigames SET exp_day = exp_day - 1 WHERE user_id = $1", [a.id]);
  r = await MG.record(a.id, 'skip', { score: 12, exp: 36 });
  assert.deepStrictEqual([r.gained, r.expToday, r.best, r.newBest], [36, 36, 12, true]);
});

test('จับหิ่งห้อย (รอบ 7): ตัวสุดท้ายได้ผล "จับได้" ก่อนเฉลยเสมอ · การแตะค้างจากคำก่อน/ช่วงเฉลยไม่นับ · แตะเร็วเกินได้คำตอบ ignored ไม่หักชีวิต', async () => {
  const a = await makeUser(); const A = await enter(a);
  place(a, P.fly);
  A.c.send('calm:mg:fly:start');
  const w = await A.c.wait('calm:mg:fly:word');
  const word = me(a).mg.word.w; const used = new Set();
  const idx = [...word].map((ch) => { const L = w.letters.find((l) => l.c === ch && !used.has(l.i)); used.add(L.i); return L.i; });
  for (let n = 0; n < idx.length; n += 1) {
    A.c.send('calm:mg:fly:tap', { id: w.id, i: idx[n], round: 1 });
    const t = await A.c.wait('calm:mg:fly:tap', (m) => m.i === idx[n] && !m.ignored);
    assert.strictEqual(t.ok, true); assert.strictEqual(t.pos, n + 1); assert.strictEqual(Boolean(t.done), n === idx.length - 1, 'ตัวสุดท้าย done=true');
    await sleep(70);
  }
  const nx = await A.c.wait('calm:mg:fly:word');
  assert.strictEqual(nx.round, 2); assert.strictEqual(nx.reveal.ok, true); assert.strictEqual(nx.reveal.word, word);
  // แตะค้างของคำที่ 1 (round 1) ที่มาถึงหลังคำใหม่ → ไม่นับ (ไม่เพิ่ม miss ของคำใหม่)
  A.c.send('calm:mg:fly:tap', { id: w.id, i: nx.letters[0].i, round: 1 });
  const st = await A.c.wait('calm:mg:fly:tap', (m) => m.ignored === 'stale');
  assert.strictEqual(st.pos, 0); assert.strictEqual(me(a).mg.word.miss, 0);
  // แตะระหว่างช่วงเฉลย (ก่อนคำใหม่เริ่ม) → early ไม่นับ
  await sleep(120);
  A.c.send('calm:mg:fly:tap', { id: w.id, i: nx.letters[0].i, round: 2 });
  await A.c.wait('calm:mg:fly:tap', (m) => m.ignored === 'early');
  assert.strictEqual(me(a).mg.word.miss, 0); assert.strictEqual(me(a).mg.word.pos, 0);
  // หลังช่วงเฉลย: แตะได้ตามปกติ · แตะติดกันเร็วเกิน 60 ms → ignored 'fast' (ไม่หักชีวิต)
  await sleep(1300);
  const word2 = me(a).mg.word.w; const L0 = nx.letters.find((l) => l.c === word2[0]);
  A.c.send('calm:mg:fly:tap', { id: w.id, i: L0.i, round: 2 });
  A.c.send('calm:mg:fly:tap', { id: w.id, i: nx.letters.find((l) => l.i !== L0.i).i, round: 2 });
  await A.c.wait('calm:mg:fly:tap', (m) => m.i === L0.i && m.ok === true);
  await A.c.wait('calm:mg:fly:tap', (m) => m.ignored === 'fast');
  assert.strictEqual(me(a).mg.word.miss, 0); assert.strictEqual(me(a).mg.word.pos, 1);
  A.c.send('calm:mg:quit'); await A.c.close();
});

test('จับหิ่งห้อย: 5 คำ · เซิร์ฟเวอร์ตรวจตัวอักษรทีละตัว (ไม่ส่งคำเฉลยก่อนจบคำ) · แตะผิด 3 ครั้ง = ผ่านคำนั้นไป · EXP ตามคำที่สะกดได้', async () => {
  const a = await makeUser(); const A = await enter(a);
  place(a, P.fly);
  A.c.send('calm:mg:fly:start');
  let w = await A.c.wait('calm:mg:fly:word');
  const tap = async (i) => { A.c.send('calm:mg:fly:tap', { id: w.id, i }); await sleep(110); };
  let ok = 0;
  for (let round = 0; round < 5; round += 1) {
    const g = me(a).mg; const word = g.word.w;
    assert.strictEqual(w.round, round + 1); assert.strictEqual(w.len, word.length);
    assert.strictEqual(w.letters.length, word.length + 3, 'ตัวลวง 3 ตัว');
    assert.ok(w.th && !JSON.stringify(w).includes(`"${word}"`), 'ไม่ส่งคำตอบไปก่อน');
    if (round === 2) {   // คำที่ 3: แตะตัวลวง 3 ครั้ง → ผ่านไป (ไม่ได้คะแนน)
      const dec = w.letters.filter((l) => !word.includes(l.c));
      for (let k = 0; k < 2; k += 1) { await tap(dec[k].i); const t = await A.c.wait('calm:mg:fly:tap', (m) => m.ok === false && m.miss === k + 1); assert.strictEqual(t.left, 2 - k); }
      await tap(dec[2].i);
    } else {
      const used = new Set();
      for (const ch of word) { const L = w.letters.find((l) => l.c === ch && !used.has(l.i)); used.add(L.i); await tap(L.i); }
      ok += 1;
    }
    const nx = await A.c.wait(round < 4 ? 'calm:mg:fly:word' : 'calm:mg:fly:end');
    assert.strictEqual(nx.reveal.word, word);
    assert.strictEqual(nx.reveal.ok, round !== 2);
    if (nx.type === 'calm:mg:fly:end') { assert.strictEqual(round, 4); assert.strictEqual(nx.ok, 4); assert.strictEqual(nx.exp, 4 * 12 + 4 * 6); assert.ok(nx.score > 0); break; }
    w = nx; await sleep(1300);   // v1.43.0 (รอบ 7) ช่วงเฉลยคำก่อน — คำใหม่เริ่มรับการแตะหลังจากนี้
  }
  assert.strictEqual(ok, 4);
  assert.strictEqual((await mgRow(a, 'fly')).plays, 1);
  assert.strictEqual(me(a).mg, null);
  await A.c.close();
});

test('XO คำศัพท์: นั่งโต๊ะ 2 คน → ชวน/ยอมรับ → เลือกช่อง + ตอบถูกจึงได้ลง · ผิด = เสียตา · ช่องที่มีแล้ว/ไม่ใช่ตา = ไม่รับ · ชนะได้ EXP', async () => {
  const a = await makeUser(); const b = await makeUser();
  const A = await enter(a); const B = await enter(b);
  A.c.send('calm:mg:xo:bot');
  assert.strictEqual((await A.c.wait('calm:error')).code, 'MG_NOT_SEATED');
  const seat = (u, C, id) => { place(u, calm.SEATS.find((q) => q.id === id)); C.send('calm:seat', { seat: id }); return C.wait('calm:pose', (m) => m.id === u.id); };
  await seat(a, A.c, 'g0');
  A.c.send('calm:mg:xo:invite');
  assert.strictEqual((await A.c.wait('calm:error')).code, 'MG_NO_OPP');
  await seat(b, B.c, 'g1');
  A.c.send('calm:mg:xo:invite');
  const inv = await B.c.wait('calm:mg:xo:invited');
  assert.deepStrictEqual(inv.from, { id: a.id, name: a.name });
  B.c.send('calm:mg:xo:reply', { ok: true });
  const sA = await A.c.wait('calm:mg:xo:state', (m) => m.start); const sB = await B.c.wait('calm:mg:xo:state', (m) => m.start);
  assert.deepStrictEqual([sA.me, sA.myTurn, sB.me, sB.myTurn], ['X', true, 'O', false]);
  const G = () => roomOf(a).xo.game;
  const play = async (C, cell, right) => {
    C.send('calm:mg:xo:pick', { cell });
    const q = await C.wait('calm:mg:xo:q');
    assert.ok(!('answer' in q.q), 'ไม่ส่งเฉลย');
    const ans = G().q.q.answer;
    C.send('calm:mg:xo:ans', { gid: q.gid, choice: right ? ans : (ans + 1) % q.q.options.length });
    return C.wait('calm:mg:xo:reveal');
  };
  B.c.send('calm:mg:xo:pick', { cell: 0 });
  assert.strictEqual((await B.c.wait('calm:error')).code, 'MG_NOT_TURN');
  await play(A.c, 4, true); assert.strictEqual(G().board[4], 'X');
  B.c.send('calm:mg:xo:pick', { cell: 4 });
  assert.strictEqual((await B.c.wait('calm:error')).code, 'MG_BAD_CELL');
  const rv = await play(B.c, 0, false); assert.strictEqual(rv.ok, false); assert.strictEqual(G().board[0], null, 'ตอบผิด = ไม่ได้ลงช่อง');
  await play(A.c, 0, true);
  await play(B.c, 1, true);
  await play(A.c, 2, true);
  await play(B.c, 3, false);
  const e0 = await calmExp(a);
  A.c.send('calm:mg:xo:pick', { cell: 6 }); const q = await A.c.wait('calm:mg:xo:q');
  A.c.send('calm:mg:xo:ans', { gid: q.gid, choice: G().q.q.answer });
  const endA = await A.c.wait('calm:mg:xo:end'); const endB = await B.c.wait('calm:mg:xo:end');
  assert.deepStrictEqual([endA.result, endB.result], ['win', 'lose']);
  assert.deepStrictEqual(endA.line, [2, 4, 6]);
  assert.strictEqual(endA.exp, 4 * 4 + 40, 'ตอบถูก 4 ข้อ + ชนะ');
  assert.strictEqual(endB.exp, 1 * 4 + 10, 'ตอบถูก 1 ข้อ + แพ้ (เล่นครบ 6 ตา)');
  assert.strictEqual(await calmExp(a), e0 + endA.exp);
  assert.deepStrictEqual([(await mgRow(a, 'board')).wins, (await mgRow(b, 'board')).wins], [1, 0]);
  assert.strictEqual(roomOf(a).xo.game, null);
  await A.c.close(); await B.c.close();
});

test('XO: บล็อกกันชวนไม่ได้ · ปฏิเสธได้ · ลุกจากโต๊ะกลางเกม = แพ้ · เล่นกับบอทได้คนเดียว', async () => {
  const a = await makeUser(); const b = await makeUser();
  const A = await enter(a); const B = await enter(b);
  const seat = (u, C, id) => { place(u, calm.SEATS.find((q) => q.id === id)); C.send('calm:seat', { seat: id }); return C.wait('calm:pose', (m) => m.id === u.id); };
  await seat(a, A.c, 'g0'); await seat(b, B.c, 'g1');
  A.c.send('calm:mg:xo:invite'); await B.c.wait('calm:mg:xo:invited');
  B.c.send('calm:mg:xo:reply', { ok: false });
  assert.strictEqual((await A.c.wait('calm:mg:xo:declined')).reason, 'no');
  // เริ่มเกม → B ลุก (เดิน) → A ชนะเพราะอีกฝ่ายลุก (เพิ่ง 0 ตา: ไม่ได้รางวัลจบเกม)
  A.c.send('calm:mg:xo:invite'); await B.c.wait('calm:mg:xo:invited'); B.c.send('calm:mg:xo:reply', { ok: true });
  await A.c.wait('calm:mg:xo:state', (m) => m.start);
  B.c.send('calm:move', { x: 600, y: 900 });
  const e = await A.c.wait('calm:mg:xo:end');
  assert.deepStrictEqual([e.result, e.forfeit, e.exp], ['win', 'O', 0]);
  // บล็อก
  await pool.query('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2)', [b.id, a.id]);
  me(a).blocked = new Set([b.id]);
  await seat(b, B.c, 'g1');
  A.c.send('calm:mg:xo:invite');
  assert.strictEqual((await A.c.wait('calm:error')).code, 'MG_BLOCKED');
  // บอท
  A.c.send('calm:mg:xo:bot');
  const s = await A.c.wait('calm:mg:xo:state', (m) => m.start);
  assert.deepStrictEqual([s.bot, s.names.O, s.myTurn], [true, 'บอท', true]);
  A.c.send('calm:mg:xo:pick', { cell: 0 }); const q = await A.c.wait('calm:mg:xo:q');
  A.c.send('calm:mg:xo:ans', { gid: q.gid, choice: roomOf(a).xo.game.q.q.answer });
  const after = await A.c.wait('calm:mg:xo:state', (m) => m.last && m.last.by === 'O', 5000);   // บอทเล่นเองหลังเรา
  assert.strictEqual(after.board[0], 'X'); assert.strictEqual(after.myTurn, true);
  A.c.send('calm:mg:xo:quit');
  assert.strictEqual((await A.c.wait('calm:mg:xo:end')).result, 'lose');
  await A.c.close(); await B.c.close();
});

test('แข่งเรือกระดาษ: สนามจาก seed ของเซิร์ฟเวอร์ · เซิร์ฟเวอร์เล่นซ้ำจากการบังคับ · ส่งเร็วกว่าเวลาจริง = ไม่รับ · การบังคับผิดรูปแบบ = ไม่รับ', async () => {
  const a = await makeUser(); const A = await enter(a);
  place(a, P.boat);
  A.c.send('calm:mg:boat:start');
  let rd = await A.c.wait('calm:mg:boat:ready');
  const inputs = [[0, 1], [40, 0], [90, -1], [140, 0]];
  const want = SIM.boatRun(SIM.course(rd.seed), inputs);
  A.c.send('calm:mg:boat:done', { id: rd.id, inputs, score: 99999 });
  assert.strictEqual((await A.c.wait('calm:error')).code, 'MG_TOO_FAST', `รอบนี้ใช้เวลา ${want.secs} วิ แต่ส่งทันที`);
  A.c.send('calm:mg:boat:start'); rd = await A.c.wait('calm:mg:boat:ready');
  A.c.send('calm:mg:boat:done', { id: rd.id, inputs: [[5, 1], [2, 0]] });
  assert.strictEqual((await A.c.wait('calm:error')).code, 'MG_BAD');
  A.c.send('calm:mg:boat:start'); rd = await A.c.wait('calm:mg:boat:ready');
  const w2 = SIM.boatRun(SIM.course(rd.seed), inputs);
  MG._setNow(() => Date.now() + (w2.secs + 1) * 1000);
  try {
    A.c.send('calm:mg:boat:done', { id: rd.id, inputs, score: 99999 });
    const r = await A.c.wait('calm:mg:boat:result');
    // v1.43.0 โหมดทำคะแนนสูงสุด: เล่นจนหัวใจหมด · คะแนนจากเซิร์ฟเวอร์ (ไม่เชื่อ score ที่ส่งมา) · สถิติแยกแถว boathi (แถว boat เดิมไม่ถูกแตะ)
    assert.deepStrictEqual([r.score, r.ticks, r.stars, r.hits, r.lives, r.timeUp], [w2.score, w2.ticks, w2.stars, w2.hits, 0, false]);
    assert.ok(w2.hits === 3 && w2.score > 0 && w2.score === Math.floor(w2.dist / 10) + w2.lotusPts + w2.bonus);
    assert.strictEqual(r.exp, Math.min(48, 8 + Math.floor(w2.score / 400) * 4));
    assert.strictEqual((await mgRow(a, 'boathi')).best, w2.score);
    assert.ok(Array.isArray(r.top) && r.top.some((x) => x.me && x.best === w2.score), 'อันดับคะแนนสูงสุดมีชื่อเรา');
  } finally { MG._setNow(null); }
  await A.c.close();
});

test('บ้านพัก/เต็นท์: ที่นั่งข้างใน 16 ที่ (บ้าน 2×5 · เต็นท์ 3×2) · นั่งทะลุผนังจากข้างนอกไม่ได้ (ต้องเข้าไปก่อน)', async () => {
  assert.strictEqual(calm.INSIDE_SEATS.length, 16);
  for (const q of calm.INSIDE_SEATS) assert.deepStrictEqual(calm.clampPt(q.x, q.y), { x: q.x, y: q.y }, q.id);
  const a = await makeUser(); const A = await enter(a);
  const q = calm.SEATS.find((x) => x.id === 'h0a');
  place(a, { x: q.x + 200, y: q.y });   // อยู่นอกผนัง (ระยะ 2 หน่วย)
  A.c.send('calm:seat', { seat: 'h0a' });
  const e = await A.c.wait('calm:error'); assert.strictEqual(e.code, 'FAR'); assert.match(e.message, /ข้างใน/);
  place(a, { x: q.x + 40, y: q.y });
  A.c.send('calm:seat', { seat: 'h0a' });
  const ps = await A.c.wait('calm:pose', (m) => m.id === a.id);
  assert.deepStrictEqual([ps.pose.kind, ps.pose.at], ['sit', 'h0a']);
  await A.c.close();
});

test('ไพ่จับคู่คำศัพท์ (เต็นท์): 12 ใบคว่ำ (ไม่ส่งหน้าไพ่ก่อนเปิด) · ไม่ใช่คู่ = คว่ำกลับ + เปลี่ยนตา · คู่ถูก = ได้แต้มเปิดต่อ · ครบ 6 คู่ = จบ · ลุกกลางเกม = แพ้', async () => {
  const a = await makeUser(); const b = await makeUser();
  const A = await enter(a); const B = await enter(b);
  const seat = (u, C, id) => { place(u, calm.SEATS.find((x) => x.id === id)); C.send('calm:seat', { seat: id }); return C.wait('calm:pose', (m) => m.id === u.id); };
  await seat(a, A.c, 't0a'); await seat(b, B.c, 't0b');
  A.c.send('calm:mg:card:invite'); await B.c.wait('calm:mg:card:invited'); B.c.send('calm:mg:card:reply', { ok: true });
  const s0 = await A.c.wait('calm:mg:card:state', (m) => m.start); await B.c.wait('calm:mg:card:state', (m) => m.start);
  assert.strictEqual(s0.cards.length, 12); assert.ok(s0.cards.every((c) => c === null), 'ไพ่คว่ำทั้งหมด');
  const G = () => roomOf(a).cards.get(0).game;
  const words = G().cards; assert.strictEqual(new Set(words.map((c) => c.k)).size, 6);
  assert.ok(words.every((c) => !MG.CFG || !require('../services/calm/quiz').UNSUITABLE.test(c.text)), 'ไม่มีคำไม่เหมาะกับเด็ก');
  const pairOf = (i) => G().cards.findIndex((c, j) => j !== i && c.k === G().cards[i].k);
  const nonPair = (i) => G().cards.findIndex((c, j) => j !== i && c.k !== G().cards[i].k && !c.done);
  const flip = async (C, i) => { C.send('calm:mg:card:flip', { gid: s0.gid, i }); return C.wait('calm:mg:card:state', (m) => m.cards[i] !== null || m.match !== undefined); };
  // B ยังไม่ถึงตา
  B.c.send('calm:mg:card:flip', { gid: s0.gid, i: 0 }); assert.strictEqual((await B.c.wait('calm:error')).code, 'MG_NOT_TURN');
  // A: ไม่ใช่คู่ → คว่ำกลับ แล้วเป็นตา B
  await flip(A.c, 0); const m1 = await flip(A.c, nonPair(0));
  assert.strictEqual(m1.match, false);
  const back = await A.c.wait('calm:mg:card:state', (m) => m.turn === 'B', 4000);
  assert.ok(back.cards.every((c) => c === null), 'คว่ำกลับหมด');
  // B: จับคู่ได้ 1 คู่ (เปิดต่อได้) แล้วจับคู่ทั้งหมดที่เหลือ
  for (;;) {
    const i = G().cards.findIndex((c) => !c.done); if (i < 0) break;
    B.c.send('calm:mg:card:flip', { gid: s0.gid, i }); await sleep(60);
    B.c.send('calm:mg:card:flip', { gid: s0.gid, i: pairOf(i) }); await sleep(120);
    if (G() === null || G() === undefined) break;
  }
  const endB = await B.c.wait('calm:mg:card:end'); const endA = await A.c.wait('calm:mg:card:end');
  assert.deepStrictEqual([endB.result, endA.result, endB.score.B, endA.score.A], ['win', 'lose', 6, 0]);
  assert.strictEqual(endB.exp, 6 * 3 + 30); assert.strictEqual(endA.exp, 8, 'แพ้แต่เล่นจบ = รางวัลจบเกม');
  assert.ok(endB.cards.every((c) => c && c.done));
  assert.strictEqual((await mgRow(b, 'card')).wins, 1);
  // เล่นคนเดียว → ลุก (เดิน) กลางเกม = เลิก (ไม่ได้รางวัลจบเกม)
  A.c.send('calm:mg:card:solo'); const so = await A.c.wait('calm:mg:card:state', (m) => m.start && m.solo);
  assert.strictEqual(so.myTurn, true);
  A.c.send('calm:move', { x: 600, y: 900 });
  const q = await A.c.wait('calm:mg:card:end'); assert.deepStrictEqual([q.result, q.exp], ['quit', 0]);
  await A.c.close(); await B.c.close();
});

test('แข่งเรือกระดาษ (High Score): ไม่มีเส้นชัย 12 ดอก · สนามสร้างต่อเรื่อย ๆ เหมือนกันทุกเครื่อง · คอมโบ/โบนัสอยู่รอด · ครบ 5 นาทีจบเอง', () => {
  const SIM2 = require('../public/js/calm-mg-sim.js');
  // บอทหลบหินง่าย ๆ → ไปได้ไกลกว่าเดิมมาก (เดิมจบที่ 1200) และเก็บดอกบัวเกิน 12 ดอกได้
  const play = (seed) => { const c = SIM2.course(seed); const st = SIM2.boatInit(c); const inputs = []; let last = null;
    while (!st.done) { let steer = 0; for (const r of c.rocks) { if (r.y > st.y && r.y < st.y + 40 && Math.abs(r.x - st.x) < r.r + 5) steer = r.x > st.x ? -1 : 1; }
      const l = c.lotus.find((q, i) => !st.got.has(i) && q.y > st.y && q.y < st.y + 60); if (!steer && l) steer = l.x > st.x + 2 ? 1 : l.x < st.x - 2 ? -1 : 0;
      if (steer !== last) { inputs.push([st.t, steer]); last = steer; } SIM2.boatStep(st, steer); }
    return { inputs, st }; };
  let far = 0; let lotus = 0;
  for (const seed of [11, 22, 33]) {
    const { inputs, st } = play(seed);
    const r = SIM2.boatRun(SIM2.course(seed), inputs);
    assert.deepStrictEqual([r.score, r.ticks, r.stars], [SIM2.boatScore(st), st.t, st.stars], 'เล่นซ้ำได้ผลเดิม (สนามสร้างตามระยะเหมือนกัน)');
    far = Math.max(far, r.dist); lotus = Math.max(lotus, r.stars);
    assert.ok(r.ticks <= SIM2.BOAT.maxTicks);
  }
  assert.ok(far > 1200, `ไปไกลกว่าเส้นชัยเดิม ${far}`); assert.ok(lotus > 12, `เก็บดอกบัวเกิน 12 ดอกได้ ${lotus}`);
  // ไม่บังคับเลย → ชนหินจนหัวใจหมด (ไม่จบด้วยเส้นชัย)
  const idle = SIM2.boatRun(SIM2.course(5), []);
  assert.strictEqual(idle.lives, 0); assert.strictEqual(idle.hits, 3);
  // คอมโบ: เก็บต่อเนื่องได้แต้มเพิ่มขั้นละ 10
  const c = SIM2.course(7); const st = SIM2.boatInit(c); SIM2.ensure(c, 3000);
  st.y = c.lotus[0].y - 0.5; st.x = c.lotus[0].x; SIM2.boatStep(st, 0); assert.strictEqual(st.combo, 1); assert.strictEqual(st.lotusPts, 50);
  st.y = c.lotus[1].y - 0.5; st.x = c.lotus[1].x; st.inv = 999; SIM2.boatStep(st, 0); assert.strictEqual(st.combo, 2); assert.strictEqual(st.lotusPts, 50 + 60);
});
