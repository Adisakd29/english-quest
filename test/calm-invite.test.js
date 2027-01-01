/*
  v1.42.0 (แพตช์เดิม) ชวนเพื่อนในแชทโลกมาจุดพักใจ — ผู้เล่นจริงผ่าน WebSocket + ฐานข้อมูลจริง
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
async function enterRoom(u, room) { const c = await connect(u); c.send('calm:join', room ? { room } : {}); const st = await c.wait('calm:state'); return { c, st }; }

test('ชวนเพื่อนในแชทโลก: ต้องอยู่ในจุดพักใจก่อน · ข้อความคงที่ + รหัสห้อง · ไม่มีอีเมล/ข้อมูลส่วนตัว · ชวนได้ทุก 2 นาที', async () => {
  calm._reset();
  const a = await makeUser();
  let r = await api('POST', '/api/calm/invite', a.token);
  assert.strictEqual(r.status, 409); assert.strictEqual(r.body.code, 'NOT_IN_CALM');
  const { c, st } = await enter(a);
  r = await api('POST', '/api/calm/invite', a.token);
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  assert.strictEqual(r.body.room, st.room); assert.strictEqual(r.body.ref, `C${String(st.room).padStart(3, '0')}`);
  const { rows } = await pool.query('SELECT body, invite_kind, invite_ref FROM world_chat_messages WHERE user_id = $1', [a.id]);
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0].invite_kind, 'calm'); assert.strictEqual(rows[0].invite_ref, r.body.ref);
  assert.ok(rows[0].body.includes(`ห้อง ${st.room}`));
  const h = await api('GET', '/api/world-chat', a.token);
  const m = h.body.messages.find((x) => x.invite && x.invite.kind === 'calm');
  assert.deepStrictEqual(m.invite, { kind: 'calm', code: r.body.ref });
  const raw = JSON.stringify(m);
  assert.ok(!raw.includes(a.email) && !raw.includes('@') && !/phone|email|location|lat|lng/i.test(Object.keys(m).concat(Object.keys(m.user)).join(',')), raw);
  // ชวนซ้ำทันที = รอ 2 นาที
  r = await api('POST', '/api/calm/invite', a.token);
  assert.strictEqual(r.status, 429); assert.strictEqual(r.body.code, 'INVITE_WAIT');
  // ปิดแชทโลกไว้ = ชวนไม่ได้
  calm._inviteAt.clear();
  await pool.query('INSERT INTO user_world_settings (user_id, global_chat) VALUES ($1, false) ON CONFLICT (user_id) DO UPDATE SET global_chat = false', [a.id]);
  r = await api('POST', '/api/calm/invite', a.token);
  assert.strictEqual(r.status, 403); assert.strictEqual(r.body.code, 'DISABLED');
  await c.close();
});

test('รหัสคำเชิญผิดรูปแบบ = แชทโลกไม่รับ', async () => {
  const a = await makeUser();
  const WC = require('../services/worldChat');
  for (const ref of ['C1', 'CABC', 'R001', 'C0001', '<b>']) await assert.rejects(WC.postInvite(a.id, { kind: 'calm', ref, text: 'x' }), (e) => e.code === 'BAD_INVITE', ref);
});

test('สถานะห้องสำหรับการ์ด: มีแค่ เปิดอยู่ไหม/จำนวนคน/ความจุ (ไม่มีชื่อผู้เล่น) · เลขห้องผิด = 400', async () => {
  calm._reset();
  const a = await makeUser();
  const { c, st } = await enter(a);
  let r = await api('GET', `/api/calm/rooms/${st.room}`, a.token);
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(Object.keys(r.body).sort(), ['cap', 'count', 'full', 'open', 'room']);
  assert.strictEqual(r.body.open, true); assert.strictEqual(r.body.count, 1);
  assert.ok(!JSON.stringify(r.body).includes(a.name));
  r = await api('GET', '/api/calm/rooms/77', a.token); assert.strictEqual(r.body.open, false); assert.strictEqual(r.body.count, 0);
  r = await api('GET', '/api/calm/rooms/abc', a.token); assert.strictEqual(r.status, 400);
  r = await api('GET', '/api/calm/rooms/0', a.token); assert.strictEqual(r.status, 400);
  const res = await fetch(`http://127.0.0.1:${port}/api/calm/rooms/1`); assert.strictEqual(res.status, 401);   // ต้องเข้าสู่ระบบ
  await c.close();
});

test('กดการ์ดคำเชิญ: เข้าห้องที่ชวน (แม้มีห้องคนเยอะกว่า) · ห้องปิดแล้ว = แจ้ง + เข้าห้องอื่น · อยู่ห้องอื่นอยู่ = ย้ายห้อง · ห้องเต็ม = ไม่ย้าย', async () => {
  calm._reset();
  const [a, b, c2, d] = [await makeUser(), await makeUser(), await makeUser(), await makeUser()];
  const cap0 = calm.CFG.cap;
  calm.CFG.cap = 1;
  const A = await enter(a); const B = await enter(b);
  assert.notStrictEqual(A.st.room, B.st.room);
  calm.CFG.cap = 2;
  // c2 ชวนจากห้องของ B → เข้าห้อง B (ไม่ใช่ห้องแรก)
  const C = await enterRoom(c2, B.st.room);
  assert.strictEqual(C.st.room, B.st.room);
  // ห้องปิดแล้ว (ไม่มีห้อง 9) → แจ้งเตือน + เข้าห้องที่มีที่ว่าง
  const D = await connect(d); D.send('calm:join', { room: 9 });
  const note = await D.wait('calm:note'); assert.strictEqual(note.code, 'ROOM_GONE');
  const dst = await D.wait('calm:state'); assert.strictEqual(dst.room, A.st.room);
  // a (ห้อง A) กดคำเชิญห้อง B ที่เต็มแล้ว (2/2) → ไม่ย้าย
  A.c.send('calm:join', { room: B.st.room });
  const full = await A.c.wait('calm:note'); assert.strictEqual(full.code, 'ROOM_FULL'); await A.c.wait('calm:state', (m) => m.room === A.st.room);
  assert.strictEqual(calm.rooms.get(calm.where.get(a.id)).n, A.st.room);
  // c2 ออก → a ย้ายห้องได้ · คนในห้องเดิมเห็น a ออก
  await C.c.close(); await sleep(300);
  A.c.send('calm:join', { room: B.st.room });
  const moved = await A.c.wait('calm:state'); assert.strictEqual(moved.room, B.st.room);
  assert.ok(moved.players.some((p) => p.id === b.id));
  await D.wait('calm:leave', (m) => m.id === a.id);
  assert.strictEqual(calm.rooms.get(calm.where.get(a.id)).n, B.st.room);
  // เลขห้องแปลก ๆ ไม่ทำให้พัง (ถือว่าไม่ได้ระบุห้อง)
  A.c.send('calm:join', { room: 'x' }); const again = await A.c.wait('calm:state'); assert.strictEqual(again.room, B.st.room);
  calm.CFG.cap = cap0;
  await Promise.all([A.c.close(), B.c.close(), D.close()]);
});
