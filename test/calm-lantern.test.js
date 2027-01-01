/*
  v1.42.0 (แพตช์เดิม) จุดพักใจ: แมปขยาย + สะพาน · ลอยโคมคืนที่ 31 ธ.ค. (ผู้เล่นจริง 2 คนผ่าน WebSocket)
  ร้านโคมเปิด 17:00–24:00 เวลาไทยเท่านั้น · ต้องอยู่ใกล้ร้าน/ปลายสะพาน · ตอบผิด = ข้อใหม่ · คำอธิษฐานจากชุดที่ตั้งไว้เท่านั้น
  · อีกคนเห็นโคมลอย · คนละ 3 ดวง · ไม่มี Coin/EXP · เลยเที่ยงคืน = ปิด · ผู้เล่นที่บล็อกกันไม่เห็นโคมของกัน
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
async function api(method, path, token, body) {
  const res = await fetch(`http://127.0.0.1:${port}${path}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'X-EQ-CSRF': '1' }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}


const LAN = require('../services/calm/lantern');
const at = (iso) => LAN._setNow(() => new Date(iso).getTime());
test.afterEach(() => LAN._setNow(null));
/** เดินไปจุดหมาย แล้วรอจนถึงจริงตามความเร็วเซิร์ฟเวอร์ (ระยะไกลใช้เวลานานกว่า) */
async function walk(c, uid, x, y) {
  const p = calm.rooms.get(calm.where.get(uid)).players.get(uid); const cur = calm.posAt(p);
  c.send('calm:move', { x, y });
  await sleep((Math.hypot(x - cur.x, y - cur.y) / calm.CFG.speed) * 1000 + 600);
  const now = calm.posAt(p); assert.ok(Math.hypot(now.x - x, now.y - y) < 2, `เดินถึง (${x},${y}) แล้ว — อยู่ที่ (${now.x},${now.y})`);
}

test('แมปขยาย + สะพาน: ขอบใหม่ · เดินบนสะพานได้ · นอกสะพานในน้ำ = ตัดเข้าฝั่ง', () => {
  const b = calm.CFG.bounds;
  assert.deepStrictEqual([b.x0, b.x1, b.y0, b.y1], [-3200, 4800, 430, 1700]);   // + โซนอุทยาน (ลานกางเต็นท์/บ้านพัก/น้ำตก)
  assert.deepStrictEqual(calm.clampPt(950, 150), { x: 950, y: 150 }, 'ปลายสะพาน');
  assert.deepStrictEqual(calm.clampPt(800, 150), { x: 900, y: 150 }, 'ข้างสะพาน (ในน้ำ) → ขอบสะพานที่ใกล้ที่สุด');
  assert.deepStrictEqual(calm.clampPt(950, 40), { x: 950, y: 110 }, 'เลยปลายสะพาน → ปลายสะพาน (ไม่ดึงกลับเข้าฝั่ง)');
  assert.deepStrictEqual(calm.clampPt(300, 300), { x: 300, y: 430 }, 'กลางน้ำไกลสะพาน → ริมฝั่ง');
  assert.deepStrictEqual(calm.clampPt(3000, 1690), { x: 3000, y: 1690 }, 'พื้นที่ที่ขยาย');
  assert.strictEqual(calm.BENCHES.length, 11);
  assert.ok(calm.SEATS.some((s) => s.id === 'b0l') && calm.SEATS.some((s) => s.id === 'b10r'), 'ที่นั่งเดิมยังอยู่ + ที่นั่งใหม่');
  // โซนอุทยาน: อยู่ในแมป · ขอนไม้รอบกองไฟลานกางเต็นท์นั่งได้ 4 ที่ · ที่นั่งเดิม (f0..f3) ไม่เปลี่ยน
  const P = calm.PARK; const inB = (q) => q.x >= b.x0 && q.x <= b.x1 && q.y >= b.y0 && q.y <= b.y1;
  for (const q of [P.camp.fire, P.camp.table, ...P.camp.tents, ...P.lodge.cabins, P.fall.pool]) assert.ok(inB(q), JSON.stringify(q));
  assert.deepStrictEqual(calm.SEATS.filter((s) => /^c\d$/.test(s.id)).length, 4);
  assert.ok(calm.SEATS.filter((s) => /^c\d$/.test(s.id)).every((s) => Math.hypot(s.x - P.camp.fire.x, (s.y - P.camp.fire.y) * 1.6) < 130));
  assert.strictEqual(calm.SEATS.filter((s) => /^f\d$/.test(s.id)).length, 4);
});

test('ร้านโคม: ก่อน 17:00 / หลังเที่ยงคืน ปิด · world ส่งเวลาเปิดปิด/คำอธิษฐาน · ไม่มีข้อมูลส่วนตัว', async () => {
  calm._reset();
  const a = await makeUser();
  at('2026-12-31T16:59:00+07:00');
  const A = await enter(a);
  const w = A.st.world.lantern;
  assert.ok(w && w.from === '2026-12-31T17:00:00+07:00' && w.to === '2027-01-01T00:00:00+07:00' && w.left === 3 && w.wishes.length === 10);
  assert.ok(Number(A.st.serverNow) > 0);
  assert.ok(!JSON.stringify(A.st).includes(a.email));
  await walk(A.c, a.id, 600, 640);
  A.c.send('calm:lan:take');
  assert.strictEqual((await A.c.wait('calm:error')).code, 'LAN_CLOSED');
  at('2027-01-01T00:00:01+07:00');
  A.c.send('calm:lan:take');
  const e = await A.c.wait('calm:error'); assert.strictEqual(e.code, 'LAN_CLOSED'); assert.match(e.message, /ปิดแล้ว/);
  await A.c.close();
});

test('ลอยโคม: ไกลร้าน = ไม่ได้ · ตอบผิด = ข้อใหม่ · ถูก = ถือโคม · ปล่อยที่ปลายสะพาน · อีกคนเห็น · ครบ 3 ดวง · ไม่มี Coin/EXP', async () => {
  calm._reset();
  const a = await makeUser(); const b = await makeUser();
  at('2026-12-31T20:00:00+07:00');
  const A = await enter(a); const B = await enter(b);
  await walk(A.c, a.id, 2900, 1600);
  A.c.send('calm:lan:take'); assert.strictEqual((await A.c.wait('calm:error')).code, 'FAR');
  await walk(A.c, a.id, 600, 640);
  const p = calm.rooms.get(calm.where.get(a.id)).players.get(a.id);
  const coins0 = (await pool.query('SELECT COALESCE((SELECT balance FROM coin_wallets WHERE user_id = $1), 0) AS c', [a.id])).rows[0].c;
  const exp0 = (await pool.query('SELECT exp FROM users WHERE id = $1', [a.id])).rows[0].exp;
  for (let n = 1; n <= 3; n += 1) {
    A.c.send('calm:lan:take');
    let q = await A.c.wait('calm:lan:q');
    assert.strictEqual(q.choices.length, 4); assert.ok(!('ans' in q), 'ไม่ส่งเฉลย');
    if (n === 1) {   // ตอบผิดก่อน → ได้ข้อใหม่ + เฉลยข้อเดิม
      A.c.send('calm:lan:ans', { i: (p.lan.q.ans + 1) % 4 });
      q = await A.c.wait('calm:lan:q'); assert.strictEqual(q.wrong, true); assert.ok(q.was && q.meaning);
      A.c.send('calm:lan:release', { wish: 'w1' }); assert.strictEqual((await A.c.wait('calm:error')).code, 'LAN_NO_LANTERN');
    }
    A.c.send('calm:lan:ans', { i: p.lan.q.ans });
    const h = await A.c.wait('calm:lan:hold'); assert.strictEqual(h.correct, true);
    A.c.send('calm:lan:release', { wish: 'w2' }); assert.strictEqual((await A.c.wait('calm:error')).code, 'FAR', 'ต้องไปปลายสะพาน');
    await walk(A.c, a.id, 950, 150);
    A.c.send('calm:lan:release', { wish: '<script>' }); assert.strictEqual((await A.c.wait('calm:error')).code, 'LAN_WISH', 'คำอธิษฐานนอกชุดไม่รับ');
    A.c.send('calm:lan:release', { wish: 'w2' });
    const d = await A.c.wait('calm:lan:done'); assert.strictEqual(d.left, 3 - n); assert.strictEqual(d.wish.en, 'I wish my family good health.');
    const seen = await B.c.wait('calm:lantern'); assert.strictEqual(seen.lantern.uid, a.id); assert.strictEqual(seen.lantern.wish, 'w2');
    assert.deepStrictEqual(Object.keys(seen.lantern).sort(), ['at', 'by', 'id', 'seed', 'uid', 'wish'].sort());
    if (n < 3) await walk(A.c, a.id, 600, 640);
  }
  await walk(A.c, a.id, 600, 640);
  A.c.send('calm:lan:take'); assert.strictEqual((await A.c.wait('calm:error')).code, 'LAN_LIMIT');
  const coins1 = (await pool.query('SELECT COALESCE((SELECT balance FROM coin_wallets WHERE user_id = $1), 0) AS c', [a.id])).rows[0].c;
  const exp1 = (await pool.query('SELECT exp FROM users WHERE id = $1', [a.id])).rows[0].exp;
  assert.strictEqual(Number(coins1), Number(coins0), 'ไม่มี Coin'); assert.strictEqual(Number(exp1), Number(exp0), 'ไม่มี EXP เลเวลหลัก');
  // คนที่เข้ามาทีหลังเห็นโคมที่ยังลอยอยู่
  const c3 = await makeUser(); const C = await enter(c3);
  assert.strictEqual(C.st.world.lantern.lanterns.length, 3);
  await Promise.all([A.c.close(), B.c.close(), C.c.close()]);
});

test('บล็อกกัน = ไม่เห็นโคมของกัน', async () => {
  calm._reset();
  const a = await makeUser(); const b = await makeUser();
  await pool.query('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [b.id, a.id]);
  at('2026-12-31T20:00:00+07:00');
  const A = await enter(a); const B = await enter(b);
  await walk(A.c, a.id, 600, 640);
  const p = calm.rooms.get(calm.where.get(a.id)).players.get(a.id);
  A.c.send('calm:lan:take'); await A.c.wait('calm:lan:q');
  A.c.send('calm:lan:ans', { i: p.lan.q.ans }); await A.c.wait('calm:lan:hold');
  await walk(A.c, a.id, 950, 150);
  A.c.send('calm:lan:release', { wish: 'w1' }); await A.c.wait('calm:lan:done');
  assert.ok(await B.c.none('calm:lantern'), 'คนที่บล็อกไม่เห็นโคม');
  await Promise.all([A.c.close(), B.c.close()]);
});
