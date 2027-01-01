/*
  v1.43.0 EXP ใจสงบ: ไม่มีเพดานรายวัน · วางทิ้งไว้ก็นับ (เจ้าของตัดสิน) · EXP เดิมไม่หาย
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



const expRow = async (uid) => (await pool.query('SELECT exp, day_key::text AS day_key, day_ms FROM user_calm WHERE user_id = $1', [uid])).rows[0];

test('วางทิ้งไว้ (AFK) ก็ยังได้ EXP (เจ้าของตัดสิน): หน้าจอเปิดอยู่ 12 นาทีโดยไม่ขยับ = ได้ครบ ~720 EXP · ไม่มีสถานะหยุดนับ', async () => {
  calm._reset();
  const u = await makeUser(); const { c } = await enter(u);
  const p = calm.rooms.get(calm.where.get(u.id)).players.get(u.id);
  const t0 = Date.now();
  Object.assign(p, { lastSeen: t0, lastCredit: t0, lastAct: t0, pendMs: 0, lastPersist: 0 });
  for (let m = 1; m <= 12; m += 1) { p.lastSeen = t0 + m * 60000; await calm.credit(p, t0 + m * 60000, { force: true }); }
  const e = (await expRow(u.id)).exp;
  assert.ok(e >= 718 && e <= 721, `ต้องนับครบแม้ไม่ขยับ (${e})`);
  assert.strictEqual(calm.CFG.exp.idleMs, null);
  await c.close();
});

test('ไม่มีเพดานรายวัน (เจ้าของตัดสิน): เล่นจริงต่อเนื่อง 70 นาที ได้ครบ ~4,200 EXP · บันทึกเวลาต่อวันไว้ดูสถิติ · EXP เดิมไม่ถูกลด', async () => {
  calm._reset();
  const u = await makeUser();
  await pool.query('INSERT INTO user_calm (user_id, exp, carry_ms, total_ms) VALUES ($1, 50000, 0, 0) ON CONFLICT (user_id) DO UPDATE SET exp = 50000', [u.id]);   // ผู้เล่นเดิม EXP สูง
  const { c } = await enter(u);
  const p = calm.rooms.get(calm.where.get(u.id)).players.get(u.id);
  const t = Date.parse('2027-02-10T08:00:00+07:00');   // เวลาคงที่ (ไม่คร่อมเที่ยงคืน)
  Object.assign(p, { lastCredit: t, lastSeen: t, lastAct: t, pendMs: 0 });
  for (let m = 1; m <= 70; m += 1) { const tm = t + m * 60000; Object.assign(p, { lastSeen: tm, lastAct: tm }); await calm.credit(p, tm, { force: true }); }
  const r = await expRow(u.id);
  assert.strictEqual(Number(r.day_ms), 70 * 60 * 1000);
  assert.ok(r.exp >= 50000 + 4199 && r.exp <= 50000 + 4200, `ต้องได้ครบ ไม่มีเพดาน (${r.exp - 50000})`);
  assert.strictEqual(calm.CFG.exp.dailyCapMs, null);
  await c.close();
});

test('คำใบ้ภาษาไทยของเกมสะกดคำ (scramble/spell · จับหิ่งห้อย) ต้องไม่มีคำตอบปนอยู่ (เช่น "เกิด (ใช้ในรูป be born)")', () => {
  const QZ = require('../services/calm/quiz');
  let n = 0;
  for (const type of ['scramble', 'spell']) for (const lv of ['A1', 'A2', 'B1', 'B2']) for (let i = 0; i < 400; i += 1) {
    const q = QZ.build(type, lv, []);
    if (q.type === 'scramble') { n += 1; assert.ok(!String(q.prompt).toLowerCase().includes(q.answer), `${q.answer} → ${q.prompt}`); }
  }
  assert.ok(n > 1000);
});
