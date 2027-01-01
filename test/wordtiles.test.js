/*
  v1.39.0 Word Tiles — กติกา (engine) · บอท · API จริง + ฐานข้อมูลจริง
  - คลังคำ: มีคำทั่วไป/รูปผัน · ไม่มีคำหยาบ/อักษรย่อ · ช่องพิเศษสมมาตร · ถุง 80 ตัว
  - กติกา: ตาแรกทับช่องกลาง · ต่อกับคำเดิม · ห้ามเว้นช่อง · แถวเดียว · คำขวางต้องเป็นคำ · คะแนน/ช่องพิเศษ/ตัวว่าง/ครบ 7 ตัว
  - บอท: ทุกท่าผ่านกติกาเดียวกับผู้เล่น · ระดับง่ายใช้แต่คำพื้นฐาน · ทำงานภายในเวลา
  - ข้อมูลลับ: ถุงและตัวในมืออีกฝ่ายไม่ถูกส่ง · ผู้อื่นเปิดเกมไม่ได้
  - เพื่อน: ชวนได้เฉพาะเพื่อน · รหัสเกม · บล็อกกัน = เข้าไม่ได้ · ห้องเต็ม · ไม่ใช่ตา · ยกเลิก · ขอชนะหลัง 72 ชม.
  - จบเกม: ผ่าน 6 ตา (หักค่าตัวในมือ) · วางหมดมือ (ได้ค่าตัวอีกฝ่าย) · ยอมแพ้ · EXP ตามกติกา ครั้งเดียว · เพดาน/วัน
*/
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/eq_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-phase0';
const pool = require('../config/db');
const { createApp } = require('../app');
const E = require('../services/wordtiles/engine');
const Bot = require('../services/wordtiles/bot');
const WT = require('../services/wordtiles');

let server; let base;
function req(method, p, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const h = { 'Content-Type': 'application/json' };
    if (token) h.Authorization = `Bearer ${token}`;
    const r = http.request(base + p, { method, headers: h }, (res) => {
      let buf = ''; res.on('data', (c) => { buf += c; });
      res.on('end', () => { let b = buf; try { b = buf ? JSON.parse(buf) : null; } catch (_) { /* text */ } resolve({ status: res.statusCode, body: b, raw: buf }); });
    });
    r.on('error', reject); if (data) r.write(data); r.end();
  });
}
async function makeUser() {
  const name = `wt${Date.now() % 1e7}${Math.floor(Math.random() * 1e4)}`.slice(0, 20);
  const r = await req('POST', '/api/auth/register', { body: { username: name, email: `${name}@gmail.com`, password: 'password123' } });
  return { token: r.body.token, id: r.body.user.id, name };
}
async function befriend(a, b) {
  await pool.query("INSERT INTO friendships (requester_id, addressee_id, status) VALUES ($1, $2, 'accepted')", [a.id, b.id]);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const row = (word, r, c, dir = 'across') => word.split('').map((l, i) => ({ r: r + (dir === 'down' ? i : 0), c: c + (dir === 'across' ? i : 0), l }));
async function setRack(gameId, slot, rack) { await pool.query('UPDATE wt_players SET rack = $3 WHERE game_id = $1 AND slot = $2', [gameId, slot, JSON.stringify(rack)]); }
async function waitBot(u, id) {
  for (let i = 0; i < 40; i += 1) { const v = (await req('GET', `/api/wordtiles/games/${id}`, { token: u.token })).body; if (v.myTurn || v.status !== 'playing') return v; await sleep(250); }
  throw new Error('bot did not move');
}
async function friendGame(a, b) {
  const g = (await req('POST', '/api/wordtiles/friend', { token: a.token })).body;
  const j = await req('POST', '/api/wordtiles/join', { token: b.token, body: { code: g.code } });
  assert.strictEqual(j.status, 200, JSON.stringify(j.body));
  return j.body;
}
const expRows = async (uid) => (await pool.query("SELECT amount FROM exp_log WHERE user_id = $1 AND reason = 'wordtiles' ORDER BY id", [uid])).rows.map((r) => r.amount);

test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => {
  for (let i = 0; i < 40 && WT._botRunning.size; i += 1) await sleep(200);   // รอบอทที่ค้างอยู่ทำงานเสร็จ
  await new Promise((r) => server.close(r)); await pool.end();
});

/* ---------------- คลังคำ / กระดาน ---------------- */
test('คลังคำ: คำทั่วไป + รูปผันมี · คำหยาบ/อักษรย่อ/คำซ่อนคำหยาบไม่มี · ยาว 2–11 ตัว', () => {
  for (const w of ['cat', 'cats', 'played', 'running', 'happiest', 'house', 'zebra', 'go', 'die', 'wine', 'analysis', 'method', 'spice', 'butter', 'heroine', 'cockpit', 'shaggy', 'mishit']) assert.ok(E.isWord(w), w);
  for (const w of ['fuck', 'shit', 'bullshit', 'cunt', 'bitch', 'sex', 'sexy', 'porn', 'penis', 'nigger', 'slut', 'whore', 'dick', 'kb', 'mph', 'cs', 'xyz', 'stupid', 'idiot']) assert.ok(!E.isWord(w), w);
  for (const w of E.dict().keys()) assert.match(w, /^[a-z]{2,11}$/);
  assert.ok(E.dict().size > 60000);
});

test('กระดาน: 11×11 · ช่องพิเศษสมมาตร (หมุน/สะท้อน) · ช่องกลาง = DW · ถุง 80 ตัว (ตัวว่าง 2)', () => {
  assert.strictEqual(E.SIZE, 11);
  assert.strictEqual(E.premium(5, 5), 'DW');
  for (let r = 0; r < 11; r += 1) for (let c = 0; c < 11; c += 1) {
    assert.strictEqual(E.premium(r, c), E.premium(c, r)); assert.strictEqual(E.premium(r, c), E.premium(10 - r, c)); assert.strictEqual(E.premium(r, c), E.premium(r, 10 - c));
  }
  const bag = E.newBag();
  assert.strictEqual(bag.length, 80);
  assert.strictEqual(bag.filter((t) => t === '?').length, 2);
  assert.strictEqual(new Set(bag.filter((t) => t !== '?')).size, 26, 'มีครบทุกตัวอักษร');
});

/* ---------------- กติกา / คะแนน ---------------- */
test('กติกา: ตาแรกต้องทับ ★ และ ≥ 2 ตัว · คำไม่มีในคลัง · ไม่ต่อ · เว้นช่อง · ไม่เป็นแถว · ช่องซ้ำ', () => {
  const b0 = E.emptyBoard();
  assert.throws(() => E.evaluate(b0, row('cat', 0, 0)), { code: 'FIRST_CENTER' });
  assert.throws(() => E.evaluate(b0, [{ r: 5, c: 5, l: 'a' }]), { code: 'FIRST_SHORT' });
  assert.throws(() => E.evaluate(b0, row('xqz', 5, 4)), (e) => e.code === 'BAD_WORD' && e.invalid[0] === 'xqz');
  const b1 = E.place(b0, E.evaluate(b0, row('house', 5, 3)).placements);
  assert.throws(() => E.evaluate(b1, row('cat', 0, 0)), { code: 'NOT_CONNECTED' });
  assert.throws(() => E.evaluate(b1, [{ r: 4, c: 3, l: 'a' }, { r: 4, c: 5, l: 'b' }]), { code: 'GAP' });
  assert.throws(() => E.evaluate(b1, [{ r: 4, c: 3, l: 'a' }, { r: 3, c: 4, l: 'b' }]), { code: 'NOT_LINE' });
  assert.throws(() => E.evaluate(b1, [{ r: 5, c: 3, l: 'a' }, { r: 6, c: 3, l: 'b' }]), { code: 'OCCUPIED' });
  assert.throws(() => E.evaluate(b1, [{ r: 4, c: 4, l: 'a' }, { r: 4, c: 4, l: 'b' }]), { code: 'DUP_POS' });
  assert.throws(() => E.evaluate(b1, [{ r: 4, c: 11, l: 'a' }]), { code: 'BAD_POS' });
  // คำขวางที่ไม่ใช่คำ → ไม่ผ่าน (ระบุคำที่ผิด)
  assert.throws(() => E.evaluate(b1, row('zz', 4, 3)), (e) => e.code === 'BAD_WORD' && e.invalid.includes('zz'));
});

test('คะแนน: ค่าตัวอักษร × ช่องพิเศษ (เฉพาะตัวที่เพิ่งวาง) · คำขวางนับด้วย · ตัวว่าง = 0 · ครบ 7 ตัว +30', () => {
  const b0 = E.emptyBoard();
  // HOUSE ทับช่องกลาง (DW): h3 o1 u2 s1 e1 = 8 × 2
  const m1 = E.evaluate(b0, row('house', 5, 3));
  assert.strictEqual(m1.score, 16);
  const b1 = E.place(b0, m1.placements);
  // WET ลงผ่าน E ที่ (5,7): w4 e(เดิม ไม่คูณ)1 t1 = 6
  const m2 = E.evaluate(b1, [{ r: 4, c: 7, l: 'w' }, { r: 6, c: 7, l: 't' }]);
  assert.deepStrictEqual(m2.words.map((w) => [w.word, w.score]), [['wet', 6]]);
  // ตัวว่างแทน H: 0 คะแนน · ตัวอื่นเท่าเดิม → (0+1+2+1+1) × 2
  const m3 = E.evaluate(b0, [{ r: 5, c: 3, l: 'h', b: true }, ...row('ouse', 5, 4)]);
  assert.strictEqual(m3.score, 10);
  // ช่อง TL (5,1): G = 2×3
  const m4 = E.evaluate(b0, row('guest', 5, 1));
  assert.strictEqual(m4.score, (6 + 2 + 1 + 1 + 1) * 2);
  // ครบ 7 ตัว
  const m5 = E.evaluate(b0, row('players', 5, 2));
  assert.ok(m5.bingo);
  assert.strictEqual(m5.score, m5.words[0].score + 30);
  // ตัวเดียวที่สร้างสองคำ (แนวนอน + แนวตั้ง) นับทั้งสอง
  const b2 = E.place(E.place(b0, row('at', 5, 5)), [{ r: 6, c: 6, l: 'o' }]);
  const m6 = E.evaluate(b2, [{ r: 6, c: 5, l: 't' }]);
  assert.deepStrictEqual(m6.words.map((w) => w.word).sort(), ['at', 'to']);
});

test('ตัวในมือ: ใช้ได้เฉพาะตัวที่มี · ตัวว่างใช้แทนได้', () => {
  assert.deepStrictEqual(E.useRack(['c', 'a', 't', '?'], [{ l: 'c' }, { l: 'a' }, { l: 'z', b: true }]), ['t']);
  assert.throws(() => E.useRack(['c', 'a'], [{ l: 'c' }, { l: 'c' }]), { code: 'NOT_IN_RACK' });
  assert.throws(() => E.useRack(['c', 'a'], [{ l: 'z', b: true }]), { code: 'NOT_IN_RACK' });
});

/* ---------------- บอท ---------------- */
test('บอท: ทุกท่าผ่านกติกาเต็ม · ระดับง่ายใช้คำพื้นฐาน (ระดับ ≤ 20 · ≤ 6 ตัว) · มือมีตัวว่าง 2 ตัวไม่เกินเวลา', () => {
  let board = E.place(E.emptyBoard(), E.evaluate(E.emptyBoard(), row('house', 5, 3)).placements);
  const moves = Bot.generate(board, ['r', 'a', 't', 'e', 's', 'n', 'o'], Bot.LEVELS.hard);
  assert.ok(moves.length > 50);
  for (const m of moves.slice(0, 300)) { const ev = E.evaluate(board, m.placements); assert.strictEqual(ev.score, m.score); }
  const easy = Bot.generate(board, ['r', 'a', 't', 'e', 's', 'n', 'o'], Bot.LEVELS.easy);
  for (const m of easy) for (const w of m.words) { if (w.word === 'house') continue; assert.ok(E.dict().get(w.word) <= 20, w.word); }
  for (const m of easy) assert.ok(m.words[0].word.length <= 6 || m.words.length > 1);
  const t = Date.now();
  const bl = Bot.generate(board, ['?', '?', 'e', 'r', 's', 't', 'a'], Bot.LEVELS.hard);
  assert.ok(Date.now() - t < 3000, `${Date.now() - t} ms`);
  assert.ok(bl.length > 0 && bl.every((m) => m.placements.filter((p) => p.b).length <= 1));
  // ไม่มีท่า → แลก/ผ่าน
  board = E.emptyBoard();
  assert.strictEqual(Bot.choose(board, ['q', 'q', 'x', 'z', 'j', 'v', 'k'], 'hard', 40).kind, 'exchange');
  assert.strictEqual(Bot.choose(board, ['q', 'q', 'x', 'z', 'j', 'v', 'k'], 'hard', 3).kind, 'pass');
});

/* ---------------- API: เล่นกับบอท ---------------- */
test('เล่นกับบอท: ข้อมูลลับไม่ถูกส่ง · ท่าผิดถูกปฏิเสธ (มีคำที่ผิด) · บอทเล่นต่อเอง · คะแนนตัวอย่าง = คะแนนจริง · คนอื่นเปิดไม่ได้', async () => {
  const u = await makeUser(); const other = await makeUser();
  assert.strictEqual((await req('POST', '/api/wordtiles/bot', { token: u.token, body: { level: 'impossible' } })).status, 400);
  const c = await req('POST', '/api/wordtiles/bot', { token: u.token, body: { level: 'easy' } });
  assert.strictEqual(c.status, 200, JSON.stringify(c.body));
  const v = c.body;
  assert.ok(v.myTurn && v.rack.length === 7 && v.bagCount === 66);
  assert.ok(!('bag' in v) && !/"bag"/.test(c.raw), 'ไม่มีถุงตัวอักษร');
  const botRack = (await pool.query('SELECT rack FROM wt_players WHERE game_id = $1 AND slot = 1', [v.id])).rows[0].rack;
  assert.ok(v.players[1].rackCount === 7 && !('rack' in v.players[1]));
  assert.ok(!c.raw.includes(JSON.stringify(botRack)), 'ไม่มีตัวในมือบอท');
  // เกมกับบอทค้างได้ทีละเกม
  const dup = await req('POST', '/api/wordtiles/bot', { token: u.token, body: { level: 'hard' } });
  assert.strictEqual(dup.status, 409); assert.strictEqual(dup.body.gameId, v.id);
  // คนอื่นเปิด/เล่นไม่ได้ · ไม่มี token = 401
  assert.strictEqual((await req('GET', `/api/wordtiles/games/${v.id}`, { token: other.token })).status, 403);
  assert.strictEqual((await req('POST', `/api/wordtiles/games/${v.id}/move`, { token: other.token, body: { kind: 'pass' } })).status, 403);
  assert.strictEqual((await req('GET', `/api/wordtiles/games/${v.id}`)).status, 401);
  // กำหนดมือเพื่อทดสอบท่าแน่นอน
  await setRack(v.id, 0, ['h', 'o', 'u', 's', 'e', 'x', 'q']);
  const notIn = await req('POST', `/api/wordtiles/games/${v.id}/move`, { token: u.token, body: { kind: 'play', tiles: row('cat', 5, 4) } });
  assert.strictEqual(notIn.status, 400); assert.strictEqual(notIn.body.code, 'NOT_IN_RACK');
  const bad = await req('POST', `/api/wordtiles/games/${v.id}/move`, { token: u.token, body: { kind: 'play', tiles: row('hoq', 5, 4) } });
  assert.strictEqual(bad.status, 400); assert.deepStrictEqual(bad.body.invalid, ['hoq']);
  const pv = (await req('POST', `/api/wordtiles/games/${v.id}/preview`, { token: u.token, body: { tiles: row('house', 5, 3) } })).body;
  assert.deepStrictEqual([pv.ok, pv.score], [true, 16]);
  const pvBad = (await req('POST', `/api/wordtiles/games/${v.id}/preview`, { token: u.token, body: { tiles: row('house', 0, 0) } })).body;
  assert.strictEqual(pvBad.ok, false); assert.match(pvBad.error, /ช่องกลาง/);
  const stale = await req('POST', `/api/wordtiles/games/${v.id}/move`, { token: u.token, body: { kind: 'play', tiles: row('house', 5, 3), version: v.version + 5 } });
  assert.strictEqual(stale.status, 409); assert.strictEqual(stale.body.code, 'STALE');
  const mv = await req('POST', `/api/wordtiles/games/${v.id}/move`, { token: u.token, body: { kind: 'play', tiles: row('house', 5, 3), version: v.version } });
  assert.strictEqual(mv.status, 200, JSON.stringify(mv.body));
  assert.strictEqual(mv.body.score, 16);
  assert.strictEqual(mv.body.view.players[0].score, 16);
  assert.strictEqual(mv.body.view.rack.length, 7, 'จั่วเติมครบ 7');
  assert.strictEqual(mv.body.view.myTurn, false);
  const again = await req('POST', `/api/wordtiles/games/${v.id}/move`, { token: u.token, body: { kind: 'pass' } });
  assert.strictEqual(again.status, 409); assert.strictEqual(again.body.code, 'NOT_YOUR_TURN');
  const after = await waitBot(u, v.id);
  assert.ok(after.myTurn, 'บอทเล่นแล้ว กลับมาเป็นตาผู้เล่น');
  const botMove = after.moves.filter((m) => m.slot === 1).pop();
  assert.ok(['play', 'exchange', 'pass'].includes(botMove.kind));
  if (botMove.kind === 'play') for (const w of botMove.words) assert.ok(E.isWord(w.word));
  // ความหมายไทยของคำที่เล่น (จากคลังศัพท์ของแอป)
  const houseMove = after.moves.find((m) => m.kind === 'play' && m.slot === 0);
  assert.ok(houseMove.words[0].th, 'HOUSE มีความหมายไทย');
  // แลกตัว: ตัวที่ไม่มีในมือ = 400 · แลกได้ → ไม่ได้คะแนน ตาไปที่บอท
  const exBad = await req('POST', `/api/wordtiles/games/${v.id}/move`, { token: u.token, body: { kind: 'exchange', tiles: ['?', '?', '?'] } });
  assert.strictEqual(exBad.status, 400);
  const ex = await req('POST', `/api/wordtiles/games/${v.id}/move`, { token: u.token, body: { kind: 'exchange', tiles: after.rack.slice(0, 2) } });
  assert.strictEqual(ex.status, 200, JSON.stringify(ex.body));
  assert.strictEqual(ex.body.view.rack.length, 7);
  await waitBot(u, v.id);
  // ยอมแพ้ก่อนวางครบ 3 ตา → ไม่ได้ EXP · บอทชนะ
  const rs = await req('POST', `/api/wordtiles/games/${v.id}/resign`, { token: u.token });
  assert.strictEqual(rs.status, 200);
  assert.strictEqual(rs.body.view.winnerSlot, 1);
  assert.strictEqual(rs.body.view.endReason, 'resign');
  assert.strictEqual(rs.body.view.players[0].exp, 0);
  assert.deepStrictEqual(await expRows(u.id), []);
  assert.strictEqual((await req('POST', `/api/wordtiles/games/${v.id}/resign`, { token: u.token })).status, 409);
  // เริ่มเกมบอทใหม่ได้แล้ว
  assert.strictEqual((await req('POST', '/api/wordtiles/bot', { token: u.token, body: { level: 'hard' } })).status, 200);
});

/* ---------------- API: เล่นกับเพื่อน ---------------- */
test('เพื่อน: ชวนได้เฉพาะเพื่อน · รหัสเกม · บล็อกกัน = เข้าไม่ได้ · ห้องเต็ม · ยกเลิกได้เฉพาะที่ยังรอ', async () => {
  const a = await makeUser(); const b = await makeUser(); const c = await makeUser(); const blocked = await makeUser();
  await befriend(a, b);
  const g = (await req('POST', '/api/wordtiles/friend', { token: a.token })).body;
  assert.strictEqual(g.status, 'waiting'); assert.match(g.code, /^[A-Z0-9]{6}$/);
  assert.deepStrictEqual(g.players.map((p) => [p.me, Boolean(p.waiting), p.bot]), [[true, false, false], [false, true, false]], 'เกมที่รอเพื่อนมีช่องผู้เล่นที่สองเป็น "รอเพื่อนเข้าร่วม"');
  assert.strictEqual((await req('POST', `/api/wordtiles/games/${g.id}/invite`, { token: a.token, body: { friendId: c.id } })).status, 403);
  assert.strictEqual((await req('POST', `/api/wordtiles/games/${g.id}/invite`, { token: a.token, body: { friendId: b.id } })).status, 200);
  const ovB = (await req('GET', '/api/wordtiles', { token: b.token })).body;
  assert.deepStrictEqual(ovB.invites.map((x) => x.id), [g.id]);
  // ผู้ใช้ที่ถูกบล็อกใช้รหัสเข้าไม่ได้ (ตอบเหมือนไม่พบ)
  await pool.query('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2)', [a.id, blocked.id]);
  assert.strictEqual((await req('POST', '/api/wordtiles/join', { token: blocked.token, body: { code: g.code } })).status, 404);
  assert.strictEqual((await req('POST', '/api/wordtiles/join', { token: b.token, body: { code: 'ZZZZZZ' } })).status, 404);
  // ยังไม่มีคู่ = เล่นไม่ได้
  assert.strictEqual((await req('POST', `/api/wordtiles/games/${g.id}/move`, { token: a.token, body: { kind: 'pass' } })).status, 409);
  const j = await req('POST', '/api/wordtiles/join', { token: b.token, body: { code: g.code.toLowerCase() } });
  assert.strictEqual(j.status, 200); assert.strictEqual(j.body.status, 'playing');
  assert.strictEqual(j.body.code, null, 'ผู้ที่เข้าร่วมไม่เห็นรหัส (ไม่จำเป็นแล้ว)');
  assert.strictEqual((await req('GET', '/api/wordtiles', { token: b.token })).body.invites.length, 0, 'คำเชิญหายเมื่อเข้าเกมแล้ว');
  assert.strictEqual((await req('POST', '/api/wordtiles/join', { token: c.token, body: { code: g.code } })).status, 409);
  const va = (await req('GET', `/api/wordtiles/games/${g.id}`, { token: a.token })).body;
  const vb = (await req('GET', `/api/wordtiles/games/${g.id}`, { token: b.token })).body;
  assert.notDeepStrictEqual(va.rack, vb.rack);
  assert.ok(!JSON.stringify(va).includes(JSON.stringify(vb.rack)), 'ไม่เห็นตัวในมือของเพื่อน');
  assert.strictEqual(va.turnSlot, vb.turnSlot);
  assert.strictEqual((await req('POST', `/api/wordtiles/games/${g.id}/cancel`, { token: a.token })).status, 409);
  // ยกเลิกเกมที่ยังรอ
  const g2 = (await req('POST', '/api/wordtiles/friend', { token: a.token })).body;
  assert.strictEqual((await req('POST', `/api/wordtiles/games/${g2.id}/cancel`, { token: b.token })).status, 403);
  assert.strictEqual((await req('POST', `/api/wordtiles/games/${g2.id}/cancel`, { token: a.token })).status, 200);
  assert.strictEqual((await req('POST', '/api/wordtiles/join', { token: b.token, body: { code: g2.code } })).status, 409);
});

test('จบเกม: ไม่มีใครได้คะแนน 6 ตา → หักค่าตัวในมือ · เสมอได้โบนัสครึ่ง · EXP ครั้งเดียว', async () => {
  const a = await makeUser(); const b = await makeUser();
  await befriend(a, b);
  const v = await friendGame(a, b);
  const P = [a, b];
  await pool.query('UPDATE wt_players SET plays = 3, score = 50 WHERE game_id = $1', [v.id]);
  await setRack(v.id, 0, ['a', 'e']); await setRack(v.id, 1, ['q', 'e']);
  let turn = v.turnSlot;
  for (let i = 0; i < 6; i += 1) {
    const r = await req('POST', `/api/wordtiles/games/${v.id}/move`, { token: P[turn].token, body: { kind: 'pass' } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    turn = 1 - turn;
  }
  const f = (await req('GET', `/api/wordtiles/games/${v.id}`, { token: a.token })).body;
  assert.strictEqual(f.status, 'finished'); assert.strictEqual(f.endReason, 'scoreless');
  assert.deepStrictEqual(f.players.map((p) => p.score), [50 - 2, 50 - 10]);
  assert.strictEqual(f.winnerSlot, 0);
  // a ชนะ: 48/5 = 9 + 20 · b แพ้: 40/5 = 8
  assert.deepStrictEqual(await expRows(a.id), [29]);
  assert.deepStrictEqual(await expRows(b.id), [8]);
  assert.strictEqual(f.players[0].exp, 29);
  // เกมเสมอ: โบนัสครึ่ง
  const v2 = await friendGame(a, b);
  await pool.query('UPDATE wt_players SET plays = 3, score = 30 WHERE game_id = $1', [v2.id]);
  await setRack(v2.id, 0, ['a']); await setRack(v2.id, 1, ['e']);
  turn = v2.turnSlot;
  for (let i = 0; i < 6; i += 1) { await req('POST', `/api/wordtiles/games/${v2.id}/move`, { token: P[turn].token, body: { kind: 'pass' } }); turn = 1 - turn; }
  const f2 = (await req('GET', `/api/wordtiles/games/${v2.id}`, { token: a.token })).body;
  assert.strictEqual(f2.winnerSlot, null);
  assert.deepStrictEqual((await expRows(a.id)).slice(1), [5 + 10]);
});

test('จบเกม: วางหมดมือเมื่อถุงหมด → ได้ค่าตัวในมืออีกฝ่าย · ยอมแพ้ได้ EXP จากคะแนนแต่ไม่ได้โบนัส', async () => {
  const a = await makeUser(); const b = await makeUser();
  await befriend(a, b);
  const v = await friendGame(a, b);
  const P = [a, b]; const t = v.turnSlot;
  await pool.query("UPDATE wt_games SET bag = '[]' WHERE id = $1", [v.id]);
  await pool.query('UPDATE wt_players SET plays = 3 WHERE game_id = $1', [v.id]);
  await setRack(v.id, t, ['c', 'a', 't']); await setRack(v.id, 1 - t, ['z', 'q']);
  const r = await req('POST', `/api/wordtiles/games/${v.id}/move`, { token: P[t].token, body: { kind: 'play', tiles: row('cat', 5, 4) } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  const f = r.body.view;
  assert.strictEqual(f.status, 'finished'); assert.strictEqual(f.endReason, 'out');
  const catScore = (3 + 1 + 1) * 2;
  assert.strictEqual(f.players[t].score, catScore + 18);
  assert.strictEqual(f.players[1 - t].score, -18);
  assert.strictEqual(f.winnerSlot, t);
  assert.strictEqual(r.body.exp.gained, Math.floor((catScore + 18) / 5) + 20);
  // ยอมแพ้: ผู้ยอมแพ้ได้คะแนน÷5 ไม่มีโบนัส · ผู้ชนะได้โบนัส
  const v2 = await friendGame(a, b);
  await pool.query('UPDATE wt_players SET plays = 4, score = 120 WHERE game_id = $1 AND slot = $2', [v2.id, 0]);
  await pool.query('UPDATE wt_players SET plays = 4, score = 260 WHERE game_id = $1 AND slot = $2', [v2.id, 1]);
  const before = { a: (await expRows(a.id)).length, b: (await expRows(b.id)).length };
  const loserTok = (await pool.query('SELECT user_id FROM wt_players WHERE game_id = $1 AND slot = 0', [v2.id])).rows[0].user_id === a.id ? a : b;
  const winner = loserTok === a ? b : a;
  const rs = await req('POST', `/api/wordtiles/games/${v2.id}/resign`, { token: loserTok.token });
  assert.strictEqual(rs.body.exp.gained, 24);
  const wRows = await expRows(winner.id);
  assert.strictEqual(wRows[wRows.length - 1], 40 + 20, 'คะแนน ÷ 5 สูงสุด 40 + โบนัสชนะ 20');
  assert.ok((await expRows(a.id)).length === before.a + 1 && (await expRows(b.id)).length === before.b + 1, 'ได้คนละครั้งเดียว');
});

test('ขอชนะ: อีกฝ่ายไม่เล่นเกิน 72 ชม. · ก่อนเวลา = 409 · ผู้หายไปไม่ได้ EXP', async () => {
  const a = await makeUser(); const b = await makeUser();
  await befriend(a, b);
  const v = await friendGame(a, b);
  const P = [a, b]; const t = v.turnSlot; const waiter = P[1 - t]; const absent = P[t];
  await pool.query('UPDATE wt_players SET plays = 3, score = 60 WHERE game_id = $1', [v.id]);
  assert.strictEqual((await req('POST', `/api/wordtiles/games/${v.id}/claim`, { token: waiter.token })).body.code, 'TOO_EARLY');
  assert.strictEqual((await req('POST', `/api/wordtiles/games/${v.id}/claim`, { token: absent.token })).body.code, 'YOUR_TURN');
  await pool.query("UPDATE wt_games SET last_move_at = NOW() - INTERVAL '73 hours' WHERE id = $1", [v.id]);
  const vw = (await req('GET', `/api/wordtiles/games/${v.id}`, { token: waiter.token })).body;
  assert.strictEqual(vw.canClaim, true);
  const c = await req('POST', `/api/wordtiles/games/${v.id}/claim`, { token: waiter.token });
  assert.strictEqual(c.status, 200);
  assert.strictEqual(c.body.view.endReason, 'timeout');
  assert.strictEqual(c.body.view.winnerSlot, 1 - t);
  assert.strictEqual(c.body.exp.gained, 12 + 20);
  assert.deepStrictEqual(await expRows(absent.id), []);
});

test('เพดาน EXP 300/วัน (เหตุผล wordtiles) · ผลล่าสุดในหน้ารวม', async () => {
  const a = await makeUser(); const b = await makeUser();
  await befriend(a, b);
  await pool.query("INSERT INTO exp_log (user_id, amount, reason) VALUES ($1, 290, 'wordtiles')", [a.id]);
  const v = await friendGame(a, b);
  const slotA = v.players.find((p) => p.id === a.id).slot;
  await pool.query('UPDATE wt_players SET plays = 3, score = 200 WHERE game_id = $1', [v.id]);
  await req('POST', `/api/wordtiles/games/${v.id}/resign`, { token: b.token });
  const rows = await expRows(a.id);
  assert.deepStrictEqual(rows, [290, 10], 'ได้แค่ถึงเพดาน');
  const ov = (await req('GET', '/api/wordtiles', { token: a.token })).body;
  assert.strictEqual(ov.expToday, 300);
  assert.deepStrictEqual([ov.recent[0].id, ov.recent[0].result, ov.recent[0].exp], [v.id, 'win', 10]);
  assert.strictEqual(slotA >= 0, true);
});
