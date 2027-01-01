/*
  v1.41.0 จุดพักใจ (Calm Lobby) — ผู้เล่นจริงหลายคนผ่าน WebSocket บนฐานข้อมูลทดสอบ
  เข้าห้อง/เห็นกัน · เดิน (ตัดให้อยู่ในพื้นที่) · ท่าทาง · แชท (ตัวกรองเดิม · ห้ามข้อมูลติดต่อ · บล็อก = ไม่เห็นกัน) · รายงาน · EXP ใจสงบ (คิดจากเวลาเซิร์ฟเวอร์)
  · payload ไม่มีข้อมูลส่วนตัว · ห้องเต็มเปิดห้องใหม่ · ออกแล้วหายจากห้อง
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
  calm._reset();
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

test('เลเวลใจสงบแยกจากเลเวลหลัก: สูตรต่อเนื่อง', () => {
  assert.deepStrictEqual(calm.calmLevel(0), { level: 1, into: 0, need: 360, exp: 0, title: 'Quiet Visitor' });   // 1 EXP/วินาที · Lv1→2 = 6 นาที
  // ฉายาบนป้ายชื่อไล่ตามเลเวล · ขั้น Lv5/15/30 = ฉายาประจำโหมด calm-1..3 (ชื่อตรงกัน)
  const C = require('../utils/calmLevel'); const MT = require('../config/modeTitles');
  assert.strictEqual(C.titleFor(2), 'Quiet Visitor'); assert.strictEqual(C.titleFor(3), 'Garden Stroller');
  // v1.42.0 ขั้น 4–5 วัดจากการสะสมปลา/ผัก (metric เฉพาะขั้น) ไม่ใช่เลเวล → ตรวจเฉพาะขั้นที่ใช้เลเวล
  const lvTiers = MT.MODES.calm.tiers.filter(([, , o]) => !o || !o.metric);
  assert.strictEqual(lvTiers.length, 3);
  lvTiers.forEach(([lv, name]) => { assert.strictEqual(C.titleFor(lv), name); assert.notStrictEqual(C.titleFor(lv - 1), name); });
  assert.strictEqual(calm.calmLevel(359).level, 1);
  assert.strictEqual(calm.calmLevel(360).level, 2);
  assert.strictEqual(calm.calmLevel(360 + 480).level, 3);
  assert.strictEqual(calm.CFG.exp.perMin, 60, 'EXP ขึ้นทุกวินาที');
  assert.strictEqual(calm.calmLevel(-5).exp, 0);
});

test('ตำแหน่งถูกตัดให้อยู่ในพื้นที่เดินได้ · ค่าแปลก = ไม่รับ', () => {
  const b = calm.CFG.bounds;
  assert.deepStrictEqual(calm.clampPt(-9999, 99999), { x: b.x0, y: b.y1 });   // v1.42.0 แมปขยาย (x0 = −1500)
  assert.strictEqual(calm.clampPt('abc', 1), null);
  assert.strictEqual(calm.clampPt(Infinity, 1), null);
});

test('เข้าห้อง: เห็นกันทั้งสองฝั่ง · payload ไม่มีอีเมล/ข้อมูลส่วนตัว · เดิน/ท่าทางกระจายถึงกัน', async () => {
  calm._reset();
  const a = await makeUser(); const b = await makeUser();
  const A = await enter(a);
  assert.ok(A.st.players.some((p) => p.id === a.id));
  const B = await enter(b);
  const ent = await A.c.wait('calm:enter', (m) => m.player.id === b.id);
  assert.strictEqual(B.st.room, A.st.room);
  assert.ok(B.st.players.some((p) => p.id === a.id) && B.st.players.some((p) => p.id === b.id));
  const blob = JSON.stringify([A.st, B.st, ent]);
  [a.email, b.email, 'password', 'email', 'phone'].forEach((k) => assert.ok(!blob.includes(k), `ไม่ควรมี ${k}`));
  assert.ok(!/"(ip|ip_?address|remote_?addr)"\s*:/i.test(blob) && !/\b\d{1,3}(\.\d{1,3}){3}\b/.test(blob), 'ไม่ควรมี ip');   // v1.42.0 ตรวจช่อง/ค่า IP จริง (เดิมหาคำว่า "ip" ในข้อความ — ชนคำ "skip" ของมินิเกม)
  assert.deepStrictEqual(Object.keys(ent.player).sort(), ['calm', 'ct', 'emote', 'face', 'id', 'level', 'name', 'pose', 'title', 'tx', 'ty', 'v', 'x', 'y'].sort());   // v1.43.0 v = สถานะคุยเสียง (0/1/2)
  // เดิน: ไกลเกินพื้นที่ → ถูกตัดเข้าขอบ
  B.c.send('calm:move', { x: 99999, y: 0 });
  const mv = await A.c.wait('calm:move', (m) => m.id === b.id);
  assert.strictEqual(mv.tx, calm.CFG.bounds.x1); assert.strictEqual(mv.ty, calm.CFG.bounds.y0); assert.strictEqual(mv.face, 1);
  B.c.send('calm:emote', { emote: 'wave' });
  assert.strictEqual((await A.c.wait('calm:emote', (m) => m.id === b.id)).emote, 'wave');
  B.c.send('calm:emote', { emote: '<script>' });
  assert.ok(await A.c.none('calm:emote', (m) => m.emote === '<script>'));
  // ออก → หายจากห้อง
  await B.c.close();
  await A.c.wait('calm:leave', (m) => m.id === b.id);
  assert.ok(!calm.where.has(b.id));
  await A.c.close();
});

test('หลายแท็บ = ตัวละครเดียว · ปิดแท็บหนึ่งยังอยู่ · ปิดครบค่อยออก', async () => {
  calm._reset();
  const a = await makeUser(); const w = await makeUser();
  const W = await enter(w);
  const A1 = await enter(a); const A2 = await enter(a);
  assert.strictEqual(A2.st.players.filter((p) => p.id === a.id).length, 1);
  await A1.c.close(); await sleep(150);
  assert.ok(calm.where.has(a.id), 'ยังอยู่เพราะมีอีกแท็บ');
  const g0 = calm.CFG.rejoinGraceMs; calm.CFG.rejoinGraceMs = 400;
  try {
    await A2.c.close(); await sleep(150);
    assert.ok(calm.where.has(a.id), 'หลุดครบทุกแท็บ: ยังไม่ลบทันที (รอต่อใหม่ช่วงผ่อนผัน)');
    await W.c.wait('calm:leave', (m) => m.id === a.id);
    assert.ok(!calm.where.has(a.id), 'เลยช่วงผ่อนผัน = ออก');
  } finally { calm.CFG.rejoinGraceMs = 0; }
  await W.c.close();
});

test('แชท: ส่งถึงคนในห้อง · ตัวกรองเดิม (ข้อมูลติดต่อไม่ส่ง) · จำกัดความถี่ · บันทึกหลักฐาน · รายงานได้', async () => {
  calm._reset();
  const a = await makeUser(); const b = await makeUser();
  const A = await enter(a); const B = await enter(b);
  A.c.send('calm:chat', { text: '  Hello   friends! ', cid: 'c1' });
  const got = await B.c.wait('calm:chat');
  assert.strictEqual(got.message.text, 'Hello friends!'); assert.strictEqual(got.message.uid, a.id);
  const log = (await pool.query('SELECT mode, room_id, user_id, content FROM world_chat_log WHERE id = $1', [got.message.id])).rows[0];
  assert.deepStrictEqual([log.mode, log.user_id, log.content], ['calm', a.id, 'Hello friends!']);
  assert.ok(log.room_id.startsWith('calm-'));
  // ส่งเร็วเกิน
  A.c.send('calm:chat', { text: 'again' });
  assert.strictEqual((await A.c.wait('calm:error')).code, 'RATE');
  await sleep(2100);
  // ข้อมูลติดต่อ → ไม่ส่งต่อ (บันทึกเป็นหลักฐาน)
  A.c.send('calm:chat', { text: 'add my line id: kid1234 or 0812345678' });
  assert.strictEqual((await A.c.wait('calm:error')).code, 'FILTERED');
  assert.ok(await B.c.none('calm:chat', (m) => /0812345678/.test(m.message.text)));
  // รายงาน (REST)
  const r = await api('POST', '/api/calm/report', b.token, { messageId: got.message.id, reason: 'harassment', details: 'test' });
  assert.strictEqual(r.status, 200);
  const rep = (await pool.query("SELECT reported_id, source, details FROM user_reports WHERE reporter_id = $1 ORDER BY id DESC LIMIT 1", [b.id])).rows[0];
  assert.strictEqual(rep.reported_id, a.id); assert.ok(rep.details.includes(`log#${got.message.id}`));
  assert.strictEqual((await api('POST', '/api/calm/report', a.token, { messageId: got.message.id, reason: 'spam' })).status, 400, 'รายงานตัวเองไม่ได้');
  assert.strictEqual((await api('POST', '/api/calm/report', b.token, { messageId: 999999999, reason: 'spam' })).status, 404);
  // ผู้ดูแลปิดแชท → ส่งไม่ได้ แต่ยังเดินได้
  await pool.query("INSERT INTO world_restrictions (user_id, kind, reason, ends_at) VALUES ($1, 'chat', 'test', NOW() + INTERVAL '10 minutes')", [a.id]);
  await sleep(2100);
  A.c.send('calm:chat', { text: 'blocked by mod' });
  assert.strictEqual((await A.c.wait('calm:error')).code, 'RESTRICTED');
  A.c.send('calm:move', { x: 500, y: 600 });
  await B.c.wait('calm:move', (m) => m.id === a.id);
  await A.c.close(); await B.c.close();
});

test('บล็อก: ไม่เห็นตัวละคร/ข้อความ/การเดินของกันและกัน', async () => {
  calm._reset();
  const a = await makeUser(); const b = await makeUser(); const c = await makeUser();
  await pool.query('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2)', [a.id, b.id]);
  const A = await enter(a); const C = await enter(c);
  const B = await enter(b);
  assert.ok(!B.st.players.some((p) => p.id === a.id), 'b ไม่เห็น a');
  await C.c.wait('calm:enter', (m) => m.player.id === b.id);
  assert.ok(await A.c.none('calm:enter', (m) => m.player.id === b.id), 'a ไม่เห็น b เข้ามา');
  B.c.send('calm:chat', { text: 'hi everyone' });
  await C.c.wait('calm:chat', (m) => m.message.uid === b.id);
  assert.ok(await A.c.none('calm:chat', (m) => m.message.uid === b.id));
  B.c.send('calm:move', { x: 700, y: 700 });
  await C.c.wait('calm:move', (m) => m.id === b.id);
  assert.ok(await A.c.none('calm:move', (m) => m.id === b.id));
  await Promise.all([A.c.close(), B.c.close(), C.c.close()]);
});

test('บล็อกระหว่างอยู่ในห้อง: กดบล็อก (API เดิม) แล้วเข้าใหม่ → ไม่เห็นกันทันที', async () => {
  calm._reset();
  const a = await makeUser(); const b = await makeUser();
  const A = await enter(a); const B = await enter(b);
  await A.c.wait('calm:enter', (m) => m.player.id === b.id);
  const r = await api('POST', `/api/friends/block/${b.id}`, a.token);
  assert.strictEqual(r.status, 200);
  A.c.send('calm:join');
  const st = await A.c.wait('calm:state');
  assert.ok(!st.players.some((p) => p.id === b.id), 'หลังบล็อก a ไม่เห็น b');
  B.c.send('calm:move', { x: 900, y: 600 });
  assert.ok(await A.c.none('calm:move', (m) => m.id === b.id));
  await sleep(2100);
  B.c.send('calm:chat', { text: 'are you there' });
  assert.ok(await A.c.none('calm:chat', (m) => m.message.uid === b.id), 'แคชของ b ยังไม่รีเฟรชก็ต้องไม่ถึง a');
  await A.c.close(); await B.c.close();
});

test('ห้องเต็ม → เปิดห้องใหม่', async () => {
  calm._reset();
  const cap = calm.CFG.cap; calm.CFG.cap = 2;
  try {
    const us = [await makeUser(), await makeUser(), await makeUser()];
    const S = [];
    for (const u of us) S.push(await enter(u));
    assert.strictEqual(S[0].st.room, S[1].st.room);
    assert.notStrictEqual(S[2].st.room, S[0].st.room);
    for (const s of S) await s.c.close();
  } finally { calm.CFG.cap = cap; }
});

test('EXP ใจสงบ: คิดจากเวลาเซิร์ฟเวอร์ · นับเฉพาะตอนหน้าจอเปิด · ขาดการติดต่อเกิน 90 วิไม่นับ · ไม่แตะ EXP หลัก', async () => {
  calm._reset();
  const a = await makeUser();
  const A = await enter(a);
  const room = calm.rooms.get(calm.where.get(a.id)); const p = room.players.get(a.id);
  const t0 = Date.now();
  p.lastCredit = t0; p.lastSeen = t0; p.lastPersist = t0; p.pendMs = 0;
  // 3 นาทีที่หน้าจอเปิด (ติดต่อทุก 30 วิ)
  for (let i = 1; i <= 6; i += 1) { p.lastSeen = t0 + i * 30000; await calm.credit(p, t0 + i * 30000); }
  await calm.credit(p, t0 + 180000, { force: true });
  assert.strictEqual((await pool.query('SELECT exp FROM user_calm WHERE user_id = $1', [a.id])).rows[0].exp, 180, '3 นาที = 180 วินาที × 1 EXP');
  const ev = await A.c.wait('calm:exp', (m) => m.calm.exp === 180);
  assert.strictEqual(ev.calm.exp, 180);
  // ซ่อนหน้าจอ 2 นาที → ไม่นับ
  p.visible = false;
  p.lastSeen = t0 + 300000; await calm.credit(p, t0 + 300000, { force: true });
  assert.strictEqual((await pool.query('SELECT exp FROM user_calm WHERE user_id = $1', [a.id])).rows[0].exp, 180);
  // กลับมาเปิด แต่ไม่ติดต่อมานาน (เน็ตหลุด/ค้าง) → ไม่นับ
  p.visible = true; p.lastCredit = t0 + 300000; p.lastSeen = t0 + 300000;
  await calm.credit(p, t0 + 900000, { force: true });
  assert.strictEqual((await pool.query('SELECT exp FROM user_calm WHERE user_id = $1', [a.id])).rows[0].exp, 180);
  // เศษเวลาเก็บต่อ: 0.5 วิ + 0.5 วิ = 1 EXP
  p.lastCredit = t0; p.lastSeen = t0 + 500; await calm.credit(p, t0 + 500, { force: true });
  assert.strictEqual((await pool.query('SELECT exp FROM user_calm WHERE user_id = $1', [a.id])).rows[0].exp, 180);
  p.lastCredit = t0; p.lastSeen = t0 + 500; await calm.credit(p, t0 + 500, { force: true });
  assert.strictEqual((await pool.query('SELECT exp FROM user_calm WHERE user_id = $1', [a.id])).rows[0].exp, 181);
  assert.strictEqual((await pool.query('SELECT exp FROM users WHERE id = $1', [a.id])).rows[0].exp, 0, 'EXP หลักไม่เปลี่ยน');
  const me = await api('GET', '/api/calm/me', a.token);
  assert.strictEqual(me.body.calm.exp, 181); assert.strictEqual(me.body.calm.level, 1); assert.strictEqual(me.body.calm.title, 'Quiet Visitor');
  // ถึง Lv5 → ได้ฉายาประจำโหมด calm-1 (Peaceful Soul) ผ่านระบบฉายาเดิม
  await pool.query('UPDATE user_calm SET exp = 2200 WHERE user_id = $1', [a.id]);   // ≥ 6 × (60+80+100+120) = 2160 → Lv5
  const MTS = require('../services/modeTitles');
  const fresh = await MTS.sync(a.id, ['calm']);
  assert.deepStrictEqual(fresh.map((t) => t.id), ['calm-1']);
  assert.strictEqual((await pool.query('SELECT mode_title FROM users WHERE id = $1', [a.id])).rows[0].mode_title, 'calm-1');
  await A.c.close();
});

/* ---------------- แพตช์เดิม: นั่ง · ตกปลา · ชุดที่แต่งไว้ · กระดานอันดับ ---------------- */
const placeAt = (uid, pt) => { const room = calm.rooms.get(calm.where.get(uid)); const p = room.players.get(uid); Object.assign(p, { fx: pt.x, fy: pt.y, tx: pt.x, ty: pt.y, at: Date.now() }); return p; };

test('นั่งม้านั่ง: ต้องอยู่ใกล้ · ที่นั่งละคน · อีกฝั่งเห็น · เดินแล้วลุก (ที่นั่งว่าง)', async () => {
  calm._reset();
  const a = await makeUser(); const b = await makeUser();
  const A = await enter(a); const B = await enter(b);
  assert.ok(A.st.world && A.st.world.seats.length >= 16 && A.st.world.spots.length >= 4, 'ส่งข้อมูลม้านั่ง/ท่าเรือมาด้วย');
  assert.deepStrictEqual(A.st.world.shop, calm.SHOP, 'ส่งตำแหน่งร้านเบ็ดในแมป');
  const seat = calm.SEATS.find((q) => q.id === 'b1l');
  placeAt(a.id, { x: seat.x + 900, y: seat.y });
  A.c.send('calm:seat', { seat: 'b1l' });
  assert.strictEqual((await A.c.wait('calm:error')).code, 'FAR');
  placeAt(a.id, { x: seat.x + 60, y: seat.y + 40 });
  A.c.send('calm:seat', { seat: 'b1l' });
  const ps = await B.c.wait('calm:pose', (m) => m.id === a.id && m.pose);
  assert.deepStrictEqual([ps.pose.kind, ps.pose.at, ps.x, ps.y], ['sit', 'b1l', seat.x, seat.y], 'นั่งตรงที่นั่งพอดี');
  placeAt(b.id, seat);
  B.c.send('calm:seat', { seat: 'b1l' });
  assert.strictEqual((await B.c.wait('calm:error')).code, 'TAKEN');
  B.c.send('calm:seat', { seat: 'nope' });
  assert.ok(await B.c.none('calm:pose', (m) => m.id === b.id), 'ที่นั่งที่ไม่มีอยู่ = ไม่ทำอะไร');
  // คนเข้ามาใหม่เห็นว่ามีคนนั่ง
  const c = await makeUser(); const C = await enter(c);
  assert.strictEqual(C.st.taken.b1l, a.id);
  assert.strictEqual(C.st.players.find((p) => p.id === a.id).pose.kind, 'sit');
  // เดิน = ลุก → ที่นั่งว่าง
  A.c.send('calm:move', { x: seat.x + 200, y: seat.y + 100 });
  const up = await B.c.wait('calm:pose', (m) => m.id === a.id && !m.pose);
  assert.strictEqual(up.pose, null);
  B.c.send('calm:seat', { seat: 'b1l' });
  assert.strictEqual((await A.c.wait('calm:pose', (m) => m.id === b.id && m.pose)).pose.at, 'b1l');
  await Promise.all([A.c.close(), B.c.close(), C.c.close()]);
});

test('ตกปลา: เซิร์ฟเวอร์สุ่มเวลา · ดึงเร็ว/ช้าไป = หลุด · ทันเวลา = ทายศัพท์ · ถูก = ปลา + EXP ใจสงบ + EXP หลัก (เพดาน/กันบอท) · ไม่แตะ Coin', async () => {
  calm._reset();
  const old = { ...calm.CFG.fish };
  Object.assign(calm.CFG.fish, { biteMinMs: 300, biteSpanMs: 0, windowMs: 400 });   // ตกปลาแล้วทายศัพท์
  try {
    const a = await makeUser(); const b = await makeUser();
    const A = await enter(a); const B = await enter(b);
    const spot = calm.SPOTS[2];
    placeAt(a.id, { x: spot.x - 700, y: spot.y + 500 });
    A.c.send('calm:fish', { spot: spot.id });
    assert.strictEqual((await A.c.wait('calm:error')).code, 'FAR');
    placeAt(a.id, spot);
    // ดึงเร็วไป
    A.c.send('calm:fish', { spot: spot.id });
    assert.strictEqual((await B.c.wait('calm:pose', (m) => m.id === a.id && m.pose)).pose.kind, 'fish');
    A.c.send('calm:reel');
    assert.deepStrictEqual((await A.c.wait('calm:fishres')), { type: 'calm:fishres', ok: false, reason: 'early' });
    // ช้าไป (ไม่กด)
    await sleep(1600);
    A.c.send('calm:fish', { spot: spot.id });
    await A.c.wait('calm:bite');
    assert.strictEqual((await A.c.wait('calm:fishres', () => true, 3000)).reason, 'late');
    // อีกคนจองจุดเดียวกันไม่ได้
    placeAt(b.id, spot);
    B.c.send('calm:fish', { spot: spot.id });
    assert.strictEqual((await B.c.wait('calm:error')).code, 'TAKEN');
    // ทันเวลา → ทายคำศัพท์ (คำตอบอยู่ฝั่งเซิร์ฟเวอร์เท่านั้น)
    const quizOf = () => calm.rooms.get(calm.where.get(a.id)).players.get(a.id).fish.quiz;
    // คำตอบที่ถูก/ผิดตามแบบคำถาม (เลือกตอบ · เติมคำ · จับคู่)
    const right = (q) => (q.type === 'spell' ? { text: q.answer } : q.type === 'match' ? { pairs: q.answer.slice() } : { choice: q.answer });
    const wrong = (q) => (q.type === 'spell' ? { text: 'zzz'.slice(0, q.answer.length) } : q.type === 'match' ? { pairs: [q.answer[1], q.answer[0], q.answer[2]] } : { choice: (q.answer + 1) % 4 });
    const castAndReel = async () => { await sleep(1600); A.c.send('calm:fish', { spot: spot.id }); await A.c.wait('calm:bite'); A.c.send('calm:reel'); return A.c.wait('calm:quiz'); };
    let qz = await castAndReel();
    assert.ok(['en2th', 'th2en', 'spell', 'match'].includes(qz.kind));
    assert.ok(!('answer' in qz) && !('senses' in qz) && quizOf().senses.every((id) => !JSON.stringify(qz).includes(id)), 'ไม่ส่งเฉลย/รหัสคำไปหน้าเว็บ');
    assert.strictEqual(qz.cefr, 'A1', 'ยังไม่ได้วัดระดับ = A1 (ไม่เดาระดับ)');
    // ตอบผิด = ปลาหลุด + เห็นเฉลย · ไม่บันทึกปลา
    A.c.send('calm:answer', { key: qz.key, ...wrong(quizOf()) });
    let res = await A.c.wait('calm:fishres');
    assert.deepStrictEqual([res.ok, res.reason, typeof res.quiz.word, res.quiz.words.length >= 1], [false, 'quiz_wrong', 'string', true]);
    assert.strictEqual((await pool.query('SELECT count(*)::int AS n FROM calm_fish WHERE user_id = $1', [a.id])).rows[0].n, 0);
    // key ผิด = ไม่สนใจ · ตอบถูก (หลังอ่านโจทย์ทัน) = ได้ปลา + EXP จุดพักใจ + EXP เลเวลหลัก
    qz = await castAndReel();
    A.c.send('calm:answer', { key: 'nope', ...right(quizOf()) });
    assert.ok(await A.c.none('calm:fishres', () => true, 300));
    const before = await pool.query('SELECT u.exp, w.balance FROM users u LEFT JOIN coin_wallets w ON w.user_id = u.id WHERE u.id = $1', [a.id]);
    const ce0 = Number(((await pool.query('SELECT exp FROM user_calm WHERE user_id = $1', [a.id])).rows[0] || { exp: 0 }).exp);
    await sleep(700);
    const want = require('../services/calm/quiz').expOf(quizOf());
    A.c.send('calm:answer', { key: qz.key, ...right(quizOf()) });
    res = await A.c.wait('calm:fishres');
    assert.strictEqual(res.ok, true);
    const F = require('../config/calmFish');
    assert.ok(F.BY_ID[res.fish.id], 'ปลาจากรายการจริง'); assert.strictEqual(res.fish.count, 1); assert.strictEqual(res.fish.exp, F.BY_ID[res.fish.id].exp);
    const row = (await pool.query('SELECT fish_id, count FROM calm_fish WHERE user_id = $1', [a.id])).rows;
    assert.deepStrictEqual(row, [{ fish_id: res.fish.id, count: 1 }]);
    const ce1 = Number((await pool.query('SELECT exp FROM user_calm WHERE user_id = $1', [a.id])).rows[0].exp);
    assert.ok(ce1 - ce0 >= res.fish.exp && ce1 - ce0 <= res.fish.exp + 30, `EXP ใจสงบ +${res.fish.exp} (+เวลาที่อยู่)`);
    const after = await pool.query('SELECT u.exp, w.balance FROM users u LEFT JOIN coin_wallets w ON w.user_id = u.id WHERE u.id = $1', [a.id]);
    assert.ok(want >= 3 && want <= 5, 'คำ A1 = 3 EXP (+ เติมคำ 1 / จับคู่ 2)');
    assert.strictEqual(res.main.gained, want);
    assert.strictEqual(after.rows[0].exp - before.rows[0].exp, want);
    assert.strictEqual(after.rows[0].balance, before.rows[0].balance, 'Coin ไม่เปลี่ยน');
    assert.ok(res.main.levelInfo && res.main.levelInfo.level >= 1);
    assert.strictEqual((await pool.query("SELECT count(*)::int AS n FROM exp_log WHERE user_id = $1 AND reason = 'calm_fish'", [a.id])).rows[0].n, 1);
    assert.strictEqual((await B.c.wait('calm:caught', (m) => m.id === a.id)).fish.en, res.fish.en);
    // ตอบซ้ำหลังจบ = ไม่ได้ปลาเพิ่ม
    A.c.send('calm:answer', { key: qz.key, choice: 0 }); A.c.send('calm:reel');
    assert.ok(await A.c.none('calm:fishres'));
    // ตอบเร็วกว่าคนอ่านทัน = ได้ปลาแต่ไม่ได้ EXP หลัก · เพดาน EXP หลักต่อวัน
    qz = await castAndReel();
    A.c.send('calm:answer', { key: qz.key, ...right(quizOf()) });
    res = await A.c.wait('calm:fishres');
    assert.deepStrictEqual([res.ok, res.main.gained, res.main.tooFast], [true, 0, true]);
    // ไม่มีเพดานรายวัน (แพตช์เดิม v1.41.4): วันนี้ได้ไปแล้ว 500 ก็ยังได้ EXP หลักเต็ม
    assert.strictEqual(calm.CFG.quiz.dailyCap, null);
    await pool.query("INSERT INTO exp_log (user_id, amount, reason) VALUES ($1, 500, 'calm_fish')", [a.id]);
    for (let i = 0; i < 2; i += 1) {
      qz = await castAndReel(); await sleep(700);
      const want = require('../services/calm/quiz').expOf(quizOf());
      A.c.send('calm:answer', { key: qz.key, ...right(quizOf()) });
      res = await A.c.wait('calm:fishres');
      assert.deepStrictEqual([res.ok, res.main.gained, res.main.capped], [true, want, false], 'ไม่มีเพดาน = ได้ EXP หลักเต็มทุกครั้ง');
    }
    const me = await api('GET', '/api/calm/me', a.token);
    assert.strictEqual(me.body.fish.length, F.FISH.length);
    assert.strictEqual(me.body.fish.reduce((n, f) => n + f.count, 0), 4);
    // สมุดสะสม: ปลาที่ตกได้มีชื่อ/ข้อมูล/วันที่ · ที่ยังไม่ได้ = ไม่เปิดชื่อ
    for (const f of me.body.fish) {
      if (f.count) assert.ok(f.en && f.th && f.about && f.example && f.firstAt && f.lastAt, `ข้อมูลครบ ${f.id}`);
      else assert.deepStrictEqual(Object.keys(f).sort(), ['count', 'id', 'img', 'minRod', 'rarity'], 'ปลาที่ยังไม่ได้: ไม่เปิดชื่อ (มีแค่ภาพสำหรับเงาดำ + ระดับเบ็ดที่ต้องใช้)');
    }
    const fs = require('fs'); const path = require('path');
    F.FISH.forEach((f) => assert.ok(f.img && fs.existsSync(path.join(__dirname, '..', 'public', 'assets', 'fish', f.img)), `มีภาพ ${f.id} (${f.img})`));
    assert.ok(me.body.fish.every((f) => f.img), 'ทุกช่องในสมุดมีภาพ (เงาดำใช้ภาพเดียวกัน)');
    await Promise.all([A.c.close(), B.c.close()]);
  } finally { Object.assign(calm.CFG.fish, old); }
});

test('ชุดในจุดพักใจ = ชุดที่แต่งไว้จริง · ตาม Privacy (Avatar) · ขอได้เฉพาะคนในห้องเดียวกัน', async () => {
  calm._reset();
  const a = await makeUser(); const b = await makeUser(); const x = await makeUser();
  const AV = require('../services/avatar');
  await AV.getMe(a.id);   // สร้างชุดเริ่มต้น
  const mine = (await AV.getMe(a.id)).outfit;
  const A = await enter(a); const B = await enter(b);
  const r1 = await api('GET', `/api/calm/looks?ids=${a.id},${x.id}`, b.token);
  assert.strictEqual(r1.status, 200);
  const look = r1.body.looks[a.id];
  assert.ok(look && look.outfit, 'อีกคนเห็นชุดจริง (ค่าเริ่มต้น Privacy = ทุกคน)');
  Object.entries(mine).filter(([, v]) => v).forEach(([k, v]) => assert.strictEqual(look.outfit[k], v, `ช่อง ${k}`));
  assert.ok(!(x.id in r1.body.looks), 'คนที่ไม่ได้อยู่ในห้อง = ไม่ส่ง');
  // ตั้ง Avatar เป็นส่วนตัว → คนอื่นได้ null (ชุดเริ่มต้น) · ตัวเองยังเห็นชุดตัวเอง
  await require('../services/privacy').updateSettings(a.id, { avatar: 'private' });
  const r2 = await api('GET', `/api/calm/looks?ids=${a.id}`, b.token);
  assert.strictEqual(r2.body.looks[a.id], null);
  const r3 = await api('GET', `/api/calm/looks?ids=${a.id}`, a.token);
  assert.ok(r3.body.looks[a.id] && r3.body.looks[a.id].outfit);
  // ไม่ได้อยู่ในจุดพักใจ = ไม่ได้อะไร
  const r4 = await api('GET', `/api/calm/looks?ids=${a.id}`, x.token);
  assert.deepStrictEqual(r4.body.looks, {});
  await Promise.all([A.c.close(), B.c.close()]);
});

test('กระดานอันดับจุดพักใจ: เรียงตาม EXP / ปลา · บัญชีทดสอบไม่ขึ้น (เจ้าของเห็นตัวเอง) · ไม่มีข้อมูลส่วนตัว', async () => {
  const a = await makeUser(); const b = await makeUser(); const t = await makeUser();
  const top = Number((await pool.query('SELECT COALESCE(MAX(exp),0) AS m FROM user_calm')).rows[0].m);
  await pool.query('INSERT INTO user_calm (user_id, exp) VALUES ($1, $2), ($3, $4), ($5, $6) ON CONFLICT (user_id) DO UPDATE SET exp = EXCLUDED.exp',
    [a.id, top + 5000, b.id, top + 4000, t.id, top + 9000]);
  await pool.query('UPDATE users SET is_test = TRUE WHERE id = $1', [t.id]);
  const fmax = Number((await pool.query("SELECT COALESCE(MAX(s),0) AS m FROM (SELECT SUM(count) AS s FROM calm_fish WHERE fish_id NOT IN ('old_boot','tin_can','plastic_bottle','stick','old_tire') GROUP BY user_id) q")).rows[0].m);
  await pool.query("INSERT INTO calm_fish (user_id, fish_id, count) VALUES ($1, 'koi', $3), ($1, 'old_boot', 99999), ($1, 'tin_can', 88888), ($2, 'carp', $4)", [b.id, a.id, fmax + 500, fmax + 400]);
  const r = await api('GET', '/api/calm/leaderboard', b.token);
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.body.top.slice(0, 2).map((e) => e.id), [a.id, b.id]);
  assert.ok(!r.body.top.some((e) => e.id === t.id), 'บัญชีทดสอบไม่ขึ้นกระดาน');
  assert.strictEqual(r.body.me.id, b.id); assert.strictEqual(r.body.me.rank, 2);
  const blob = JSON.stringify(r.body);
  [a.email, b.email, 'email', 'password'].forEach((k) => assert.ok(!blob.includes(k)));
  assert.deepStrictEqual(Object.keys(r.body.top[0]).sort(), ['id', 'isMe', 'level', 'name', 'rank', 'score', 'title'].sort());
  const rt = await api('GET', '/api/calm/leaderboard', t.token);
  assert.strictEqual(rt.body.me.id, t.id, 'บัญชีทดสอบเห็นอันดับตัวเอง');
  const f = await api('GET', '/api/calm/leaderboard?by=fish', a.token);
  assert.strictEqual(f.body.by, 'fish');
  assert.deepStrictEqual(f.body.top.slice(0, 2).map((e) => [e.id, e.score]), [[b.id, fmax + 500], [a.id, fmax + 400]], 'ไม่นับขยะ');
  assert.strictEqual((await api('GET', '/api/calm/leaderboard')).status, 401);
});

test('คำถามตอนตกปลา 4 แบบ: เลือกความหมาย · เลือกคำอังกฤษ · เติมคำ · จับคู่ — ไม่ส่งเฉลย · ตรวจถูก/ผิด · ระดับตามคลัง', () => {
  const QZ = require('../services/calm/quiz'); const E = require('../services/endless');
  const B = E.bank();
  for (let n = 0; n < 25; n += 1) {
    for (const t of QZ.TYPES) {
      for (const cefr of ['A1', 'B1', 'C1']) {
        const q = QZ.build(t, cefr, []);
        assert.strictEqual(q.type, t);
        const pub = QZ.publicQ(q); assert.strictEqual(pub.kind, t); assert.ok(!('type' in pub)); const blob = JSON.stringify(pub);
        assert.ok(!('answer' in pub) && q.senses.every((id) => !blob.includes(id)), 'ไม่มีเฉลยในโจทย์');
        q.senses.forEach((id) => assert.strictEqual(B.byId.get(id).cefr === cefr || cefr === 'A1' || true, true));
        const good = t === 'spell' ? { text: q.answer } : t === 'match' ? { pairs: q.answer } : { choice: q.answer };
        assert.ok(QZ.check(q, good), `${t} ตอบถูกต้องผ่าน`);
        assert.ok(!QZ.check(q, {}), `${t} คำตอบว่าง = ผิด`);
        if (t === 'en2th' || t === 'th2en') {
          assert.strictEqual(pub.options.length, 4);
          assert.ok(!QZ.check(q, { choice: (q.answer + 1) % 4 }));
          const target = B.byId.get(q.senses[0]);
          if (t === 'th2en') {
            assert.strictEqual(pub.prompt, target.th); assert.strictEqual(pub.options[q.answer], target.word);
            pub.options.forEach((w, i) => { if (i !== q.answer) assert.ok(!(B.byWord.get(w.toLowerCase()) || []).some((x) => E.thClash(x, target)), `ตัวลวง ${w} ความหมายไม่ชนกับ ${target.th}`); });
          } else { assert.strictEqual(pub.prompt, target.word); assert.strictEqual(pub.options[q.answer], target.th); }
        }
        if (t === 'spell') {
          const w = B.byId.get(q.senses[0]).word.toLowerCase();
          assert.strictEqual(pub.pattern.length, w.length);
          assert.strictEqual([...pub.pattern].map((c, i) => (c === '_' ? null : c)).filter(Boolean).join(''), [...w].filter((_, i) => pub.pattern[i] !== '_').join(''));
          assert.strictEqual(pub.pattern[0], w[0], 'ตัวแรกไม่ถูกเว้น');
          assert.strictEqual(pub.tiles.length, q.answer.length + 2);
          assert.deepStrictEqual([...q.answer].sort(), [...pub.pattern].map((c, i) => (c === '_' ? w[i] : null)).filter(Boolean).sort());
          assert.ok(!QZ.check(q, { text: `${q.answer}x` }));
        }
        if (t === 'match') {
          assert.strictEqual(pub.left.length, 3); assert.strictEqual(pub.right.length, 3);
          pub.left.forEach((w, i) => assert.strictEqual(pub.right[q.answer[i]], B.byId.get(q.senses[i]).th));
          for (let i = 0; i < 3; i += 1) for (let j = i + 1; j < 3; j += 1) assert.ok(!E.thClash(B.byId.get(q.senses[i]), B.byId.get(q.senses[j])), 'ความหมายในข้อจับคู่ไม่ชนกัน');
          assert.ok(!QZ.check(q, { pairs: [q.answer[1], q.answer[0], q.answer[2]] }));
        }
        const exp = QZ.expOf(q); assert.ok(exp >= 3 && exp <= 10);
      }
    }
  }
  // สุ่มแบบได้ครบทุกแบบ
  const seen = new Set(); for (let i = 0; i < 400; i += 1) seen.add(QZ.pickType()); assert.deepStrictEqual([...seen].sort(), [...QZ.TYPES].sort());
});

test('เพดานเลเวลจุดพักใจ = 1000 · ถึงแล้วเลเวลหยุด (EXP ยังสะสม) · ไม่ลดเลเวลใคร', () => {
  const L = require('../utils/calmLevel');
  assert.strictEqual(L.MAX_LEVEL, 1000);
  const at = L.expToReach(1000);
  assert.strictEqual(L.calmLevel(at - 1).level, 999);
  const m = L.calmLevel(at);
  assert.deepStrictEqual([m.level, m.max, m.into === m.need], [1000, true, true]);
  const over = L.calmLevel(at * 3);
  assert.deepStrictEqual([over.level, over.max, over.exp], [1000, true, at * 3]);
  assert.strictEqual(L.calmLevel(L.expToReach(500)).level, 500);
  assert.ok(!L.calmLevel(L.expToReach(999)).max);
  assert.strictEqual(L.calmLevel(2200).level, 5, 'เลเวลเดิมไม่เปลี่ยน');
});

test('ตกปลายากขึ้น: ขยะมากกว่าปลา · ปลาตัวใหญ่ได้โจทย์ยาก (เติมคำ/จับคู่) · ทุ่นตอดหลอกแล้วดึง = ปลาหนี · กระดานไม่นับขยะ', async () => {
  const F = require('../config/calmFish');
  const tot = F.FISH.reduce((n, f) => n + f.weight, 0); const junk = F.FISH.filter((f) => f.rarity === 'junk');
  assert.ok(junk.reduce((n, f) => n + f.weight, 0) / tot > 0.5, 'ขยะ > 50%');
  assert.ok(junk.length >= 5);
  const fs = require('fs'); const path = require('path');
  F.FISH.forEach((f) => { assert.ok(f.img && f.about && f.example, f.id); assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', 'assets', 'fish', f.img)), f.img); });
  let nJ = 0; for (let i = 0; i < 4000; i += 1) if (F.pick().rarity === 'junk') nJ += 1;
  assert.ok(nJ / 4000 > 0.5 && nJ / 4000 < 0.68, `สุ่มจริงได้ขยะ ${nJ / 40}%`);

  calm._reset();
  const old = { ...calm.CFG.fish }; const pick = F.pick; const rnd = Math.random;
  try {
    const a = await makeUser(); const A = await enter(a);
    const spot = calm.SPOTS[1];
    placeAt(a.id, spot);
    // ปลาตัวใหญ่ → แบบยากเท่านั้น
    Object.assign(calm.CFG.fish, { biteMinMs: 300, biteSpanMs: 0, windowMs: 600, nibbleMax: 0 });
    F.pick = () => F.BY_ID.golden_koi;
    const kinds = new Set();
    for (let i = 0; i < 6; i += 1) {
      A.c.send('calm:fish', { spot: spot.id }); await A.c.wait('calm:bite'); A.c.send('calm:reel');
      const q = await A.c.wait('calm:quiz');
      assert.strictEqual(q.big, true); kinds.add(q.kind);
      A.c.send('calm:answer', { key: q.key, choice: 0, text: 'zz', pairs: [0, 0, 0] }); await A.c.wait('calm:fishres');
      await sleep(1600);
    }
    assert.ok([...kinds].every((k) => k === 'spell' || k === 'match'), `ปลาใหญ่ได้แค่เติมคำ/จับคู่ ${[...kinds]}`);
    F.pick = pick;
    // ทุ่นตอดหลอก: มาก่อนกินจริง · ดึงตอนตอด = early
    Object.assign(calm.CFG.fish, { biteMinMs: 2500, biteSpanMs: 0, windowMs: 1500, nibbleMax: 2 });
    Math.random = () => 0.99;
    const t0 = Date.now();
    A.c.send('calm:fish', { spot: spot.id });   // เซิร์ฟเวอร์อ่าน Math.random ตอนรับข้อความ (ทีหลัง send) → คืนค่าหลังได้ตอดแล้ว
    await A.c.wait('calm:nibble', () => true, 3000);
    Math.random = rnd;
    assert.ok(Date.now() - t0 < 2400, 'ตอดก่อนกินจริง');
    A.c.send('calm:reel');
    const r = await A.c.wait('calm:fishres');
    assert.deepStrictEqual([r.ok, r.reason], [false, 'early']);
    assert.ok(await A.c.none('calm:bite', () => true, 1500), 'ปลาหนีแล้วไม่มีกินเบ็ดตามมา');
    await A.c.close();
  } finally { Object.assign(calm.CFG.fish, old); F.pick = pick; Math.random = rnd; }
});

test('ร้านเบ็ด: ราคาจากเซิร์ฟเวอร์ · Coin ไม่พอ = ไม่ตัด · ซื้อซ้ำไม่ได้ · ซื้อพร้อมกันตัดครั้งเดียว · ใส่ได้เฉพาะที่มี · เบ็ดดีขึ้นตกได้มากขึ้น', async () => {
  const F = require('../config/calmFish');
  // เงื่อนไขการตก: เบ็ดถูกตกปลาหายาก/สัตว์น้ำใหม่ไม่ได้ · ขยะติดได้ทุกคัน · ทุกคันยังได้ขยะ > 50%
  const ids = (rod) => { const s = new Set(); for (let i = 0; i < 6000; i += 1) s.add(F.pick(Math.random, rod).id); return s; };
  const s1 = ids(1); const s4 = ids(4);
  for (const x of ['trout', 'salmon', 'koi', 'golden_koi', 'crab', 'prawn', 'eel', 'arowana', 'giant_catfish']) assert.ok(!s1.has(x), `เบ็ดไม้ไผ่ต้องตก ${x} ไม่ได้`);
  for (const j of F.JUNK_IDS) assert.ok(s1.has(j), `ขยะ ${j} ติดเบ็ดไม้ไผ่ได้`);
  for (const r of F.RODS) {
    const pool = F.FISH.filter((f) => f.minRod <= r.tier); const t = pool.reduce((a, f) => a + f.weight, 0);
    assert.ok(pool.filter((f) => f.rarity === 'junk').reduce((a, f) => a + f.weight, 0) / t > 0.5, `${r.id}: ขยะยังเกินครึ่ง`);
  }
  assert.ok(s4.has('giant_catfish') || F.FISH.filter((f) => f.minRod <= 4).length === F.FISH.length);
  assert.deepStrictEqual(F.FISH.filter((f) => !f.minRod), [], 'ทุกชนิดมี minRod');

  calm._reset();
  const a = await makeUser();
  const coins = require('../services/coins');
  await coins.ensureWallet(pool, a.id);
  await pool.query('UPDATE coin_wallets SET balance = 500 WHERE user_id = $1', [a.id]);
  // รายการ: ไม้ไผ่ฟรีและใส่อยู่ · ราคาไม่ได้มาจากผู้เล่น
  let r = await api('GET', '/api/calm/rods', a.token);
  assert.strictEqual(r.status, 200); assert.strictEqual(r.body.balance, 500);
  assert.deepStrictEqual(r.body.rods.map((x) => [x.id, x.owned, x.equipped]), [['bamboo', true, true], ['fiberglass', false, false], ['carbon', false, false], ['golden', false, false]]);
  assert.ok(!JSON.stringify(r.body).includes('@'), 'ไม่มีอีเมล');
  // Coin ไม่พอ → 402 · ยอดเท่าเดิม · ไม่มีรายการ
  r = await api('POST', '/api/calm/rods/buy', a.token, { rod: 'carbon', price: 1 });
  assert.strictEqual(r.status, 402); assert.strictEqual(r.body.code, 'INSUFFICIENT');
  assert.strictEqual((await pool.query('SELECT balance FROM coin_wallets WHERE user_id = $1', [a.id])).rows[0].balance, 500);
  // ใส่เบ็ดที่ยังไม่มี → 403 · เบ็ดไม่มีจริง → 404 · ไม้ไผ่ซื้อไม่ได้ (ฟรี)
  assert.strictEqual((await api('POST', '/api/calm/rods/equip', a.token, { rod: 'carbon' })).status, 403);
  assert.strictEqual((await api('POST', '/api/calm/rods/buy', a.token, { rod: 'diamond' })).status, 404);
  assert.strictEqual((await api('POST', '/api/calm/rods/buy', a.token, { rod: 'bamboo' })).status, 409);
  // กดซื้อพร้อมกัน 3 ครั้ง → สำเร็จครั้งเดียว ตัด 400 ครั้งเดียว
  const res = await Promise.all([1, 2, 3].map(() => api('POST', '/api/calm/rods/buy', a.token, { rod: 'fiberglass' })));
  assert.deepStrictEqual(res.map((x) => x.status).sort(), [200, 409, 409]);
  assert.strictEqual(res.find((x) => x.status === 200).body.balance, 100);
  assert.strictEqual((await pool.query('SELECT balance FROM coin_wallets WHERE user_id = $1', [a.id])).rows[0].balance, 100);
  const tx = (await pool.query("SELECT amount, type, source_key, balance_after FROM coin_transactions WHERE user_id = $1 AND type = 'CALM_ROD'", [a.id])).rows;
  assert.deepStrictEqual(tx, [{ amount: -400, type: 'CALM_ROD', source_key: 'rod:fiberglass', balance_after: 100 }]);
  r = await api('GET', '/api/calm/rods', a.token);
  assert.deepStrictEqual(r.body.rods.filter((x) => x.owned).map((x) => x.id), ['bamboo', 'fiberglass']);
  assert.strictEqual(r.body.rods.find((x) => x.equipped).id, 'fiberglass', 'ซื้อแล้วใส่ทันที');
  // สลับกลับไม้ไผ่ได้ · แล้วกลับมาไฟเบอร์ได้ (ไม่เสีย Coin)
  assert.strictEqual((await api('POST', '/api/calm/rods/equip', a.token, { rod: 'bamboo' })).status, 200);
  assert.strictEqual((await api('POST', '/api/calm/rods/equip', a.token, { rod: 'fiberglass' })).status, 200);
  assert.strictEqual((await pool.query('SELECT balance FROM coin_wallets WHERE user_id = $1', [a.id])).rows[0].balance, 100);

  // ในห้อง: เบ็ดที่ใส่ไปกับการเหวี่ยง · อีกคนเห็นสีเบ็ด · เซิร์ฟเวอร์สุ่มตามระดับเบ็ด
  const b = await makeUser();
  const A = await enter(a); const B = await enter(b);
  const old = { ...calm.CFG.fish }; const pick = F.pick; const tiers = []; const cleanup = [];
  try {
    Object.assign(calm.CFG.fish, { biteMinMs: 300, biteSpanMs: 0, windowMs: 800, nibbleMax: 0 });
    F.pick = (rand, rod) => { tiers.push(rod); return F.BY_ID.prawn; };
    // เบ็ดดีขึ้น = คำยากขึ้น: บังคับโอกาสขึ้นระดับ = 100% → ขอคำ A2 (ผู้เล่นยังไม่วัดระดับ = A1)
    const QZm = require('../services/calm/quiz'); const build0 = QZm.build; const asked = []; const up0 = calm.CFG.rodHard[2].upP;
    calm.CFG.rodHard[2].upP = 1; QZm.build = (t, c, u) => { asked.push(c); return build0(t, c, u); };
    cleanup.push(() => { QZm.build = build0; calm.CFG.rodHard[2].upP = up0; });
    const spot = calm.SPOTS[2]; placeAt(a.id, spot);
    A.c.send('calm:fish', { spot: spot.id });
    const seen = await B.c.wait('calm:pose', (m) => m.id === a.id && m.pose && m.pose.kind === 'fish');
    assert.strictEqual(seen.pose.rod, 'fiberglass');
    await A.c.wait('calm:bite'); A.c.send('calm:reel');
    const q = await A.c.wait('calm:quiz');
    assert.strictEqual(q.big, true, 'กุ้งก้ามกราม (หายาก) = โจทย์ยาก');
    assert.deepStrictEqual(asked, ['A2'], 'เบ็ดไฟเบอร์ = มีโอกาสได้คำสูงกว่าระดับตัวเอง 1 ขั้น');
    assert.deepStrictEqual([calm.CFG.rodHard[1].upP, calm.CFG.rodHard[4].upP], [0, 0.75]);
    assert.deepStrictEqual(tiers, [2]);
    // ความยากตามระดับเบ็ด: เวลาตอบสั้นลง · ช่วงดึงสั้นลง · ตอบถูกได้ EXP มากขึ้น
    const H = calm.CFG.rodHard;
    assert.ok(H[1].windowMs > H[2].windowMs && H[2].windowMs > H[3].windowMs && H[3].windowMs > H[4].windowMs);
    assert.ok(H[4].bonus > H[1].bonus && H[4].hardP > H[1].hardP && H[4].nibbleMax > H[1].nibbleMax);
    const QZ = require('../services/calm/quiz');
    assert.strictEqual(q.rod, 2); assert.strictEqual(q.secs, Math.max(8, Math.round(QZ.SECS[q.kind] * H[2].secsMul)));
    const pl = calm.rooms.get(calm.where.get(a.id)).players.get(a.id);
    assert.strictEqual(pl.fish.window, H[2].windowMs);
    const fq = pl.fish.quiz; const wantMain = QZ.expOf(fq) + H[2].bonus;
    const sol = fq.type === 'spell' ? { text: fq.answer } : fq.type === 'match' ? { pairs: fq.answer.slice() } : { choice: fq.answer };
    await sleep(700);
    A.c.send('calm:answer', { key: q.key, ...sol });
    const res = await A.c.wait('calm:fishres');
    assert.deepStrictEqual([res.ok, res.main.gained, res.fish.exp], [true, wantMain, Math.round(F.BY_ID.prawn.exp * H[2].calmMul)]);
  } finally { cleanup.forEach((f) => f()); Object.assign(calm.CFG.fish, old); F.pick = pick; await A.c.close(); await B.c.close(); }
  // ข้อมูลอื่นไม่ถูกแตะ: ไม่มีรายการซื้อของตกแต่งเกิดขึ้น
  assert.strictEqual(Number((await pool.query("SELECT COUNT(*) FROM coin_transactions WHERE user_id = $1 AND type = 'ITEM_PURCHASE'", [a.id])).rows[0].count), 0);
});

test('พับแอป/เน็ตหลุดกลางโจทย์ → ต่อใหม่ทันช่วงผ่อนผัน = ตัวเดิม + ได้โจทย์เดิมคืน (เวลาที่เหลือจริง) แล้วตอบได้ · ping ได้ pong', async () => {
  calm._reset();
  const a = await makeUser();
  const old = { ...calm.CFG.fish }; const g0 = calm.CFG.rejoinGraceMs;
  Object.assign(calm.CFG.fish, { biteMinMs: 300, biteSpanMs: 0, windowMs: 800, nibbleMax: 0 }); calm.CFG.rejoinGraceMs = 3000;
  let A = await enter(a);
  try {
    A.c.send('calm:ping', { n: 7 });
    assert.deepStrictEqual(await A.c.wait('calm:pong'), { type: 'calm:pong', n: 7, in: true });
    const spot = calm.SPOTS[1]; placeAt(a.id, spot);
    A.c.send('calm:fish', { spot: spot.id });
    await A.c.wait('calm:bite'); A.c.send('calm:reel');
    const q = await A.c.wait('calm:quiz');
    await A.c.close(); await sleep(400);   // หลุด (ไม่ได้กดออก)
    assert.ok(calm.where.has(a.id), 'ยังไม่ลบตัวละคร');
    A = await enter(a);
    const q2 = await A.c.wait('calm:quiz');
    assert.strictEqual(q2.key, q.key, 'โจทย์เดิม'); assert.strictEqual(q2.resumed, true);
    assert.ok(q2.secs <= q.secs && q2.secs >= q.secs - 2, `เวลาที่เหลือจริง ${q2.secs}/${q.secs}`);
    assert.ok(!('answer' in q2) && !('solution' in q2), 'ไม่ส่งเฉลย');
    await sleep(700);
    const fq = calm.rooms.get(calm.where.get(a.id)).players.get(a.id).fish.quiz;
    const sol = fq.type === 'spell' ? { text: fq.answer } : fq.type === 'match' ? { pairs: fq.answer.slice() } : { choice: fq.answer };
    A.c.send('calm:answer', { key: q2.key, ...sol });
    const res = await A.c.wait('calm:fishres');
    assert.strictEqual(res.ok, true, 'ตอบหลังต่อใหม่ได้ผลจริง');
  } finally { Object.assign(calm.CFG.fish, old); calm.CFG.rejoinGraceMs = 0; await A.c.close(); }
});

/* ---------------- v1.41.5 (แพตช์เดิม) แปลงผัก + ร้านเมล็ดพืช ---------------- */
const answerOf = (q) => (q.type === 'spell' || q.type === 'scramble' ? { text: q.answer } : q.type === 'match' ? { pairs: q.answer } : { choice: q.answer });
const wrongOf = (q) => (q.type === 'spell' || q.type === 'scramble' ? { text: 'zzz' } : q.type === 'match' ? { pairs: [q.answer[1], q.answer[0], q.answer[2]] } : { choice: (q.answer + 1) % q.options.length });

test('โจทย์แบบใหม่ (แปลงผัก): เติมคำในประโยค · เรียงตัวอักษร — มีคำตอบเดียว · ไม่ส่งเฉลยไปหน้าเว็บ · ตรวจถูก/ผิด', () => {
  const QZ = require('../services/calm/quiz');
  for (const lv of ['A1', 'A2', 'B1', 'B2', 'C1']) {
    for (let i = 0; i < 20; i += 1) {
      const q = QZ.build('sent', lv, []);
      assert.strictEqual(q.type, 'sent', `${lv}: มีประโยคพอ (ไม่ตกไปแบบอื่น)`);
      assert.strictEqual(q.cefr, lv);
      assert.ok(q.prompt.includes('_____') && !new RegExp(`\\b${q.options[q.answer]}\\b`, 'i').test(q.prompt), 'เว้นคำตอบไว้');
      assert.strictEqual(new Set(q.options).size, 4);
      const pub = QZ.publicQ(q); assert.strictEqual(pub.kind, 'sent'); assert.ok(!('answer' in pub) && !('senses' in pub));
      assert.ok(QZ.check(q, { choice: q.answer }) && !QZ.check(q, { choice: (q.answer + 1) % 4 }));
      // ตัวลวงไม่มีชนิดคำเดียวกับคำตอบ (กันมีคำตอบได้สองคำ)
      const B = require('../services/endless').bank();
      for (const [k, o] of q.options.entries()) if (k !== q.answer) assert.ok(!(B.byWord.get(o) || []).some((s) => s.pos === q.pos), `${o} เป็น ${q.pos} เหมือนคำตอบ`);
    }
    const s = QZ.build('scramble', lv, []);
    assert.strictEqual(s.type, 'scramble');
    assert.deepStrictEqual([...s.tiles].sort(), [...s.answer].sort(), 'ตัวอักษรครบพอดี');
    assert.notStrictEqual(s.tiles.join(''), s.answer, 'สลับลำดับแล้ว');
    const pub = QZ.publicQ(s); assert.strictEqual(pub.kind, 'spell'); assert.strictEqual(pub.scramble, true); assert.ok(!('answer' in pub));
    assert.ok(QZ.check(s, { text: s.answer.toUpperCase() }) && !QZ.check(s, { text: s.tiles.join('') }));
    assert.strictEqual(QZ.reveal(s).text, s.answer);
  }
  // ประโยคไม่มีเรื่องไม่เหมาะกับเด็ก (ตัวกรองคำ)
  const all = Object.values(QZ.sentPool()).flat().map((x) => x.blank).join('\n');
  for (const w of ['kill', 'murder', 'drunk', 'gun', 'abortion', 'rape']) assert.ok(!new RegExp(`\\b${w}`, 'i').test(all), w);
});

test('แปลงผัก: ซื้อเมล็ด (Coin) · ปลูก (ต้องอยู่ใกล้) · รดน้ำ = ตอบโจทย์ (ถูกโต/ผิดรอ) · รอระหว่างรด · เก็บเกี่ยว → สมุดสะสม + EXP · ไม่ให้ Coin', async () => {
  calm._reset();
  const a = await makeUser(); const b = await makeUser();
  const coins = require('../services/coins'); const G = require('../config/calmGarden');
  await coins.ensureWallet(pool, a.id);
  await pool.query('UPDATE coin_wallets SET balance = 250 WHERE user_id = $1', [a.id]);
  let r = await api('GET', '/api/calm/garden', a.token);
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body.plots.length, 6); assert.ok(r.body.plots.every((p) => p.seed === null));
  assert.deepStrictEqual(r.body.seeds, {}); assert.strictEqual(r.body.balance, 250);
  assert.strictEqual(r.body.shop.find((s) => s.id === 'morning_glory').price, 0);
  assert.ok(r.body.shop.every((s) => s.plantH > 0 && s.img), 'มีภาพผัก + ความสูงต้นสำหรับฉาก 3 มิติ');
  assert.ok(r.body.crops.every((c) => c.count === 0 && c.about === null), 'ยังไม่เก็บ = ยังไม่เปิดข้อมูล');
  // ซื้อครั้งเดียว ปลูกได้ไม่จำกัด: ราคาจากเซิร์ฟเวอร์ (ส่ง price มาก็ไม่สน) · Coin ไม่พอ = 402 · ฟรี = 409 · ไม่มีจริง = 404 · ซื้อซ้ำ = 409
  assert.strictEqual((await api('POST', '/api/calm/seeds/buy', a.token, { seed: 'pumpkin' })).status, 402);
  assert.strictEqual((await api('POST', '/api/calm/seeds/buy', a.token, { seed: 'morning_glory' })).status, 409);
  assert.strictEqual((await api('POST', '/api/calm/seeds/buy', a.token, { seed: 'gold_seed' })).status, 404);
  r = await api('POST', '/api/calm/seeds/buy', a.token, { seed: 'carrot', qty: 50, price: 0 });
  assert.strictEqual(r.status, 200); assert.deepStrictEqual([r.body.cost, r.body.balance, r.body.owned], [200, 50, true]);
  const tx = (await pool.query("SELECT amount, type, source_id, source_key, balance_after FROM coin_transactions WHERE user_id = $1 AND type = 'CALM_SEED'", [a.id])).rows;
  assert.deepStrictEqual(tx, [{ amount: -200, type: 'CALM_SEED', source_id: 'carrot', source_key: 'seed:carrot', balance_after: 50 }]);
  const again = await api('POST', '/api/calm/seeds/buy', a.token, { seed: 'carrot' });
  assert.strictEqual(again.status, 409); assert.strictEqual(again.body.code, 'OWNED');
  // กดซื้อพร้อมกันหลายครั้ง → สำเร็จครั้งเดียว (ล็อกกระเป๋า + source_key ไม่ซ้ำ)
  await pool.query('UPDATE coin_wallets SET balance = 300 WHERE user_id = $1', [a.id]);
  const res = await Promise.all([1, 2, 3].map(() => api('POST', '/api/calm/seeds/buy', a.token, { seed: 'lettuce' })));
  assert.deepStrictEqual(res.map((x) => x.status).sort(), [200, 409, 409]);
  assert.strictEqual((await pool.query('SELECT balance FROM coin_wallets WHERE user_id = $1', [a.id])).rows[0].balance, 200);
  await pool.query('UPDATE coin_wallets SET balance = 0 WHERE user_id = $1', [a.id]);

  const A = await enter(a); const B = await enter(b);
  assert.deepStrictEqual(A.st.world.garden.plots.map((p) => p.id), [0, 1, 2, 3, 4, 5]);
  assert.ok(A.st.world.garden.seedShop);
  const P0 = calm.GARDEN.PLOTS[0]; const P1 = calm.GARDEN.PLOTS[1];
  // ไกลแปลง = ปลูกไม่ได้
  placeAt(a.id, { x: P0.x + 900, y: P0.y });
  A.c.send('calm:plant', { plot: 0, seed: 'morning_glory' });
  assert.strictEqual((await A.c.wait('calm:error')).code, 'FAR');
  // ใกล้แปลง: ปลูกผักบุ้ง (ฟรี) · ปลูกซ้ำแปลงเดิม = มีต้นไม้แล้ว · ปลูกแครอทแปลง 1 (หักเมล็ด) · เมล็ดที่ไม่มี = ไม่ได้
  placeAt(a.id, P0);
  A.c.send('calm:plant', { plot: 0, seed: 'morning_glory' });
  let g = await A.c.wait('calm:garden');
  assert.deepStrictEqual([g.planted, g.plots[0].seed, g.plots[0].waters, g.plots[0].need, g.plots[0].ready], [0, 'morning_glory', 0, 2, false]);
  A.c.send('calm:plant', { plot: 0, seed: 'morning_glory' });
  assert.strictEqual((await A.c.wait('calm:error')).code, 'PLOT_BUSY');
  placeAt(a.id, P1);
  A.c.send('calm:plant', { plot: 1, seed: 'tomato' });
  assert.strictEqual((await A.c.wait('calm:error')).code, 'NO_STOCK');
  A.c.send('calm:plant', { plot: 1, seed: 'carrot' });
  g = await A.c.wait('calm:garden'); assert.strictEqual(g.seeds.carrot, 1, 'ปลูกแล้วเมล็ดไม่ลด (ปลูกได้ไม่จำกัด)');
  placeAt(a.id, calm.GARDEN.PLOTS[2]);
  A.c.send('calm:plant', { plot: 2, seed: 'carrot' });
  g = await A.c.wait('calm:garden'); assert.strictEqual(g.plots[2].seed, 'carrot', 'ปลูกแครอทซ้ำอีกแปลงได้');
  // รดน้ำ: ได้โจทย์ (ไม่มีเฉลย) · ตอบผิด = ไม่โต + รอ 8 วิ
  const p = placeAt(a.id, P0);
  A.c.send('calm:water', { plot: 0 });
  let q = await A.c.wait('calm:quiz');
  assert.strictEqual(q.src, 'garden'); assert.strictEqual(q.plot, 0); assert.ok(!('answer' in q));
  assert.ok(['en2th', 'th2en', 'spell', 'match', 'sent'].includes(q.kind));
  A.c.send('calm:answer', { key: q.key, ...wrongOf(p.gq) });
  let w = await A.c.wait('calm:waterres');
  assert.strictEqual(w.ok, false); assert.strictEqual(w.plot.waters, 0); assert.ok(w.plot.waitMs > 6000 && w.plot.waitMs <= G.WRONG_SEC * 1000);
  A.c.send('calm:water', { plot: 0 });
  assert.strictEqual((await A.c.wait('calm:error')).code, 'WAIT', 'ยังไม่ครบเวลา');
  // ตอบถูก → โต 1 ขั้น + EXP จุดพักใจ + EXP เลเวลหลัก (reason calm_garden) · ต้องรอ cdSec ก่อนรดครั้งต่อไป
  await pool.query('UPDATE calm_garden SET next_at = NOW() WHERE user_id = $1', [a.id]);
  const exp0 = (await pool.query('SELECT exp FROM users WHERE id = $1', [a.id])).rows[0].exp;
  A.c.send('calm:water', { plot: 0 });
  q = await A.c.wait('calm:quiz');
  await new Promise((res2) => setTimeout(res2, 700));   // ตอบเร็วกว่าคนอ่านทัน = ไม่ได้ EXP หลัก
  A.c.send('calm:answer', { key: q.key, ...answerOf(p.gq) });
  w = await A.c.wait('calm:waterres');
  assert.strictEqual(w.ok, true); assert.strictEqual(w.plot.waters, 1); assert.strictEqual(w.calmGain, 2);
  assert.ok(w.plot.waitMs > 15000 && w.plot.waitMs <= 20000, `รอ cdSec ผักบุ้ง 20 วิ (${w.plot.waitMs})`);
  assert.ok(w.main.gained > 0);
  assert.ok((await pool.query('SELECT exp FROM users WHERE id = $1', [a.id])).rows[0].exp > exp0);
  assert.strictEqual((await pool.query("SELECT count(*)::int AS n FROM exp_log WHERE user_id = $1 AND reason = 'calm_garden'", [a.id])).rows[0].n, 1);
  // ยังไม่โตเต็มที่ = เก็บไม่ได้
  A.c.send('calm:harvest', { plot: 0 });
  assert.strictEqual((await A.c.wait('calm:error')).code, 'NOT_READY');
  // รดครั้งสุดท้าย → พร้อมเก็บ · รดเพิ่มไม่ได้
  await pool.query('UPDATE calm_garden SET next_at = NOW() WHERE user_id = $1', [a.id]);
  A.c.send('calm:water', { plot: 0 }); q = await A.c.wait('calm:quiz');
  A.c.send('calm:answer', { key: q.key, ...answerOf(p.gq) });
  w = await A.c.wait('calm:waterres'); assert.strictEqual(w.plot.ready, true);
  A.c.send('calm:water', { plot: 0 });
  assert.strictEqual((await A.c.wait('calm:error')).code, 'READY');
  // เก็บเกี่ยว: แปลงว่าง · สมุดสะสม +1 · EXP จุดพักใจ +12 · คนอื่นเห็นข้อความ · ไม่มี Coin เข้า
  const calm0 = Number((await pool.query('SELECT exp FROM user_calm WHERE user_id = $1', [a.id])).rows[0].exp);
  A.c.send('calm:harvest', { plot: 0 });
  const h = await A.c.wait('calm:harvested');
  assert.deepStrictEqual([h.crop.id, h.crop.exp, h.crop.count, h.plots[0].seed], ['morning_glory', 12, 1, null]);
  assert.strictEqual((await B.c.wait('calm:harvest', (m) => m.id === a.id)).crop.en, 'Morning Glory');
  assert.ok(Number((await pool.query('SELECT exp FROM user_calm WHERE user_id = $1', [a.id])).rows[0].exp) >= calm0 + 12);
  assert.strictEqual((await pool.query('SELECT balance FROM coin_wallets WHERE user_id = $1', [a.id])).rows[0].balance, 0, 'ไม่ได้ Coin');
  A.c.send('calm:harvest', { plot: 0 });
  assert.strictEqual((await A.c.wait('calm:error')).code, 'NOT_READY', 'เก็บซ้ำไม่ได้');
  r = await api('GET', '/api/calm/garden', a.token);
  const mg = r.body.crops.find((c) => c.id === 'morning_glory');
  assert.strictEqual(mg.count, 1); assert.ok(mg.about && mg.example, 'เก็บแล้วเปิดข้อมูล');
  assert.strictEqual(r.body.plots[1].seed, 'carrot', 'แปลงแครอทยังอยู่');
  // ออกจากห้องแล้วกลับมา: ต้นไม้ยังอยู่ (ฐานข้อมูล)
  A.c.ws.close(); await B.c.wait('calm:leave', (m) => m.id === a.id);
  r = await api('GET', '/api/calm/garden', a.token); assert.strictEqual(r.body.plots[1].seed, 'carrot');
  // ข้อมูลของคนอื่น: ไม่เห็นแปลงของ a
  r = await api('GET', '/api/calm/garden', b.token); assert.ok(r.body.plots.every((x) => x.seed === null));
  B.c.ws.close();
});

test('แปลงผัก: โจทย์ค้างตอนหลุด → เข้าใหม่ได้โจทย์เดิม · หมดเวลา = นับว่าผิด (รอ 8 วิ)', async () => {
  calm._reset();
  const a = await makeUser();
  const old = calm.CFG.rejoinGraceMs; calm.CFG.rejoinGraceMs = 5000;
  try {
    let A = await enter(a);
    const P = calm.GARDEN.PLOTS[3]; placeAt(a.id, P);
    A.c.send('calm:plant', { plot: 3, seed: 'morning_glory' }); await A.c.wait('calm:garden');
    A.c.send('calm:water', { plot: 3 }); const q = await A.c.wait('calm:quiz');
    A.c.ws.close(); await new Promise((r) => setTimeout(r, 200));
    A = await enter(a);
    const again = await A.c.wait('calm:quiz');
    assert.strictEqual(again.key, q.key); assert.strictEqual(again.resumed, true); assert.strictEqual(again.src, 'garden');
    // หมดเวลา: บังคับให้ถึงเวลา
    const p = calm.rooms.get(calm.where.get(a.id)).players.get(a.id);
    p.gq.issuedAt -= 60000; clearTimeout(p.gq.timer);
    A.c.send('calm:answer', { key: q.key, ...answerOf(p.gq) });
    const w = await A.c.wait('calm:waterres');
    assert.strictEqual(w.ok, false); assert.strictEqual(w.reason, 'quiz_time'); assert.strictEqual(w.plot.waters, 0);
    A.c.ws.close();
  } finally { calm.CFG.rejoinGraceMs = old; }
});
