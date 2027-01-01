/*
  v1.43.0 (แพตช์เดิม) คุยเสียงในจุดพักใจ — ผู้เล่นจริงผ่าน WebSocket (เซิร์ฟเวอร์ส่งสัญญาณเท่านั้น ไม่มีเสียงผ่านเซิร์ฟเวอร์)
  ยอมรับกติกาก่อน · ส่งสัญญาณเฉพาะคนในห้องที่เปิดเสียง/ไม่บล็อกกัน/อยู่ในระยะ · เกินระยะ/บล็อก = ตัดสาย · รายงานได้เฉพาะคนที่เพิ่งได้ยิน
  · ผู้รายงาน 2 คน = ปิดไมค์อัตโนมัติ · ICE: ไม่มี key = STUN · มี key = TURN credential อายุสั้น (ไม่ส่ง key ให้หน้าเว็บ)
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
        const stk = new Error().stack.split('\n').slice(3, 6).join('|'); const t = setTimeout(() => rej(new Error(`รอ ${type} ไม่ทัน ${stk}`)), ms);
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

const VOICE = calm.VOICE;
const P = (uid) => calm.rooms.get(calm.where.get(uid)).players.get(uid);
const place = (uid, x, y) => { const p = P(uid); Object.assign(p, { fx: x, fy: y, tx: x, ty: y, at: Date.now() }); };
const SDP = 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n';
async function voiceOn(c) { c.send('calm:voice:join', { agree: true }); return c.wait('calm:voice:ready'); }

test('ยอมรับกติกาก่อน · เปิดเสียงแล้วคนในห้องเห็นสถานะ · ไม่มีข้อมูลส่วนตัวในข้อความเสียง', async () => {
  const a = await makeUser(); const b = await makeUser();
  const A = await enter(a); const B = await enter(b);
  A.c.send('calm:voice:join', {});
  const e = await A.c.wait('calm:error'); assert.strictEqual(e.code, 'VOICE_CONSENT');
  const r = await voiceOn(A.c);
  assert.deepStrictEqual(Object.keys(r.cfg).sort(), ['connectR', 'dropR', 'hearFull', 'hearMax', 'maxPeers']);
  const st = await B.c.wait('calm:voice:st', (m) => m.id === a.id);
  assert.deepStrictEqual(st, { type: 'calm:voice:st', id: a.id, on: true, mic: false });
  assert.strictEqual((await pool.query('SELECT COUNT(*)::int n FROM calm_voice_consent WHERE user_id = $1', [a.id])).rows[0].n, 1);
  // ครั้งต่อไปไม่ต้องยอมรับซ้ำ · สถานะห้องบอกว่าใครเปิดเสียง (v)
  A.c.send('calm:voice:leave'); await B.c.wait('calm:voice:st', (m) => m.id === a.id && !m.on);
  A.c.send('calm:voice:join', {}); await A.c.wait('calm:voice:ready');
  A.c.send('calm:voice:mic', { on: true }); await B.c.wait('calm:voice:st', (m) => m.id === a.id && m.mic === true);
  B.c.send('calm:join'); const s2 = await B.c.wait('calm:state');
  assert.strictEqual(s2.players.find((q) => q.id === a.id).v, 2);
  assert.strictEqual(s2.players.find((q) => q.id === b.id).v, 0);
  const all = JSON.stringify([...A.c.inbox, ...B.c.inbox, st, r]);
  assert.ok(!all.includes(a.email) && !all.includes(b.email) && !all.includes('@'), 'ไม่มีอีเมลในข้อความ');
  await A.c.close(); await B.c.close();
});

test('ส่งสัญญาณ: offer/answer/ice ถึงคู่สาย · id น้อยโทรเท่านั้น · คนที่ไม่เปิดเสียงไม่ได้รับ · ตัดฟิลด์แปลกปลอมทิ้ง', async () => {
  const u = [await makeUser(), await makeUser(), await makeUser()].sort((x, y) => x.id - y.id);
  const [a, b, c] = u; const A = await enter(a); const B = await enter(b); const C = await enter(c);
  place(a.id, 800, 600); place(b.id, 900, 600); place(c.id, 850, 650);
  await voiceOn(A.c); await voiceOn(B.c);
  B.c.send('calm:voice:sig', { to: a.id, k: 'offer', sdp: SDP });   // id มากกว่า → ไม่ส่งต่อ
  assert.ok(await A.c.none('calm:voice:sig', (m) => m.k === 'offer'));
  A.c.send('calm:voice:sig', { to: b.id, k: 'offer', sdp: SDP, email: a.email });
  const o = await B.c.wait('calm:voice:sig', (m) => m.k === 'offer');
  assert.deepStrictEqual(o, { type: 'calm:voice:sig', from: a.id, k: 'offer', sdp: SDP });
  B.c.send('calm:voice:sig', { to: a.id, k: 'answer', sdp: SDP });
  await A.c.wait('calm:voice:sig', (m) => m.k === 'answer' && m.from === b.id);
  assert.ok(P(a.id).voice.links.has(b.id) && P(b.id).voice.links.has(a.id), 'บันทึกว่าต่อสายกันแล้ว');
  A.c.send('calm:voice:sig', { to: b.id, k: 'ice', c: { candidate: 'candidate:1 1 udp 1 10.0.0.1 5000 typ host', sdpMid: '0', sdpMLineIndex: 0, x: 'y' } });
  const ice = await B.c.wait('calm:voice:sig', (m) => m.k === 'ice');
  assert.deepStrictEqual(ice.c, { candidate: 'candidate:1 1 udp 1 10.0.0.1 5000 typ host', sdpMid: '0', sdpMLineIndex: 0 });
  // ข้อมูลผิดรูป/ใหญ่เกิน = ไม่ส่งต่อ · คนที่ไม่เปิดเสียง (C) ไม่ได้รับอะไร
  A.c.send('calm:voice:sig', { to: b.id, k: 'offer', sdp: 'hello' });
  A.c.send('calm:voice:sig', { to: b.id, k: 'offer', sdp: `${SDP}${'a=xxxxxxxxxx\n'.repeat(950)}` });
  A.c.send('calm:voice:sig', { to: c.id, k: 'offer', sdp: SDP });
  assert.ok(await B.c.none('calm:voice:sig', (m) => m.k === 'offer'));
  assert.ok(await C.c.none('calm:voice:sig'));
  // C ยังไม่เปิดเสียง → ส่งสัญญาณไม่ได้
  C.c.send('calm:voice:sig', { to: a.id, k: 'offer', sdp: SDP });
  assert.strictEqual((await C.c.wait('calm:error')).code, 'VOICE_OFF');
  // วางสาย
  B.c.send('calm:voice:sig', { to: a.id, k: 'bye' });
  await A.c.wait('calm:voice:sig', (m) => m.k === 'bye' && m.from === b.id);
  assert.ok(!P(a.id).voice.links.has(b.id));
  await A.c.close(); await B.c.close(); await C.c.close();
});

test('ห่างเกินระยะ = ส่งสัญญาณไม่ได้ และสายที่ต่ออยู่ถูกตัด · ออกจากห้อง = อีกฝั่งได้ bye', async () => {
  const [a, b] = [await makeUser(), await makeUser()].sort((x, y) => x.id - y.id);
  const A = await enter(a); const B = await enter(b);
  place(a.id, 800, 600); place(b.id, 900, 600);
  await voiceOn(A.c); await voiceOn(B.c);
  A.c.send('calm:voice:sig', { to: b.id, k: 'offer', sdp: SDP }); await B.c.wait('calm:voice:sig', (m) => m.k === 'offer');
  B.c.send('calm:voice:sig', { to: a.id, k: 'answer', sdp: SDP }); await A.c.wait('calm:voice:sig', (m) => m.k === 'answer');
  place(b.id, 800 + VOICE.VCFG.dropR + VOICE.VCFG.slack * 2 + 300, 600);
  await calm.tick();
  await A.c.wait('calm:voice:sig', (m) => m.k === 'bye' && m.from === b.id);
  await B.c.wait('calm:voice:sig', (m) => m.k === 'bye' && m.from === a.id);
  A.c.send('calm:voice:sig', { to: b.id, k: 'offer', sdp: SDP });
  assert.ok(await B.c.none('calm:voice:sig', (m) => m.k === 'offer'), 'ไกลเกิน → ไม่ส่งต่อ');
  place(b.id, 900, 600);
  A.c.send('calm:voice:sig', { to: b.id, k: 'offer', sdp: SDP }); await B.c.wait('calm:voice:sig', (m) => m.k === 'offer');
  B.c.send('calm:voice:sig', { to: a.id, k: 'answer', sdp: SDP }); await A.c.wait('calm:voice:sig', (m) => m.k === 'answer');
  B.c.send('calm:leave');
  await A.c.wait('calm:voice:sig', (m) => m.k === 'bye' && m.from === b.id);
  await A.c.close(); await B.c.close();
});

test('บล็อกกัน = ไม่เห็นสถานะเสียง · ส่งสัญญาณไม่ได้ · สายที่ต่ออยู่ถูกตัด', async () => {
  const [a, b] = [await makeUser(), await makeUser()].sort((x, y) => x.id - y.id);
  const A = await enter(a); const B = await enter(b);
  place(a.id, 800, 600); place(b.id, 900, 600);
  await voiceOn(A.c); await voiceOn(B.c);
  A.c.send('calm:voice:sig', { to: b.id, k: 'offer', sdp: SDP }); await B.c.wait('calm:voice:sig', (m) => m.k === 'offer');
  B.c.send('calm:voice:sig', { to: a.id, k: 'answer', sdp: SDP }); await A.c.wait('calm:voice:sig', (m) => m.k === 'answer');
  const r = await api('POST', `/api/friends/block/${b.id}`, a.token); assert.ok(r.status < 300, JSON.stringify(r.body));
  A.c.send('calm:join'); await A.c.wait('calm:state');   // หน้าเว็บขอสถานะใหม่หลังบล็อก (โหลดรายการบล็อก)
  await calm.tick();
  await B.c.wait('calm:voice:sig', (m) => m.k === 'bye' && m.from === a.id);
  A.c.send('calm:voice:sig', { to: b.id, k: 'offer', sdp: SDP });
  assert.ok(await B.c.none('calm:voice:sig', (m) => m.k === 'offer'));
  B.c.send('calm:voice:mic', { on: true });
  assert.ok(await A.c.none('calm:voice:st', (m) => m.id === b.id && m.mic), 'ไม่เห็นสถานะไมค์ของคนที่บล็อก');
  await A.c.close(); await B.c.close();
});

test('รายงานเสียง: ต้องเพิ่งได้ยินจริง · ผู้รายงานน่าเชื่อถือ 2 คน = ปิดไมค์อัตโนมัติ (เปิดเสียงใหม่ไม่ได้) · แชทพิมพ์ยังใช้ได้', async () => {
  const x = await makeUser(); const y = await makeUser(); const z = await makeUser(); const w = await makeUser();
  await pool.query("UPDATE users SET created_at = NOW() - INTERVAL '10 days' WHERE id = ANY($1)", [[y.id, z.id, w.id]]);
  const X = await enter(x); const Y = await enter(y); const Z = await enter(z); const W = await enter(w);
  for (const [u, px] of [[x, 800], [y, 850], [z, 900], [w, 950]]) place(u.id, px, 600);
  for (const C of [X, Y, Z]) await voiceOn(C.c);
  const link = async (p, q, Pc, Qc) => {   // ต่อสาย p (id น้อย) ↔ q
    const [lo, hi, L, H] = p.id < q.id ? [p, q, Pc, Qc] : [q, p, Qc, Pc];
    L.c.send('calm:voice:sig', { to: hi.id, k: 'offer', sdp: SDP }); await H.c.wait('calm:voice:sig', (m) => m.k === 'offer' && m.from === lo.id);
    H.c.send('calm:voice:sig', { to: lo.id, k: 'answer', sdp: SDP }); await L.c.wait('calm:voice:sig', (m) => m.k === 'answer' && m.from === hi.id);
  };
  // W ไม่เคยได้ยิน X → รายงานไม่ได้
  await voiceOn(W.c);
  W.c.send('calm:voice:report', { id: x.id, reason: 'harassment' });
  assert.strictEqual((await W.c.wait('calm:error')).code, 'NOT_HEARD');
  await link(x, y, X, Y); await link(x, z, X, Z);
  Y.c.send('calm:voice:report', { id: x.id, reason: 'harassment' }); await Y.c.wait('calm:voice:reported');
  const rep = (await pool.query('SELECT reason, details, source FROM user_reports WHERE reported_id = $1', [x.id])).rows;
  assert.strictEqual(rep.length, 1); assert.ok(rep[0].details.startsWith(VOICE.TAG)); assert.strictEqual(rep[0].source, 'world');
  assert.ok(P(x.id).voice, 'ผู้รายงานคนเดียวยังไม่ปิดไมค์');
  Z.c.send('calm:voice:report', { id: x.id, reason: 'spam' }); await Z.c.wait('calm:voice:reported');
  const off = await X.c.wait('calm:voice:off'); assert.strictEqual(off.code, 'VOICE_RESTRICTED');
  assert.ok(!P(x.id).voice);
  const rs = (await pool.query("SELECT kind, ends_at > NOW() + INTERVAL '50 minutes' AS long FROM world_restrictions WHERE user_id = $1", [x.id])).rows;
  assert.deepStrictEqual(rs.map((q) => q.kind), ['voice']); assert.ok(rs[0].long);
  await Y.c.wait('calm:voice:sig', (m) => m.k === 'bye' && m.from === x.id);
  X.c.send('calm:voice:join', { agree: true });
  assert.strictEqual((await X.c.wait('calm:error')).code, 'VOICE_RESTRICTED');
  X.c.send('calm:chat', { text: 'hello', cid: 'c1' }); await X.c.wait('calm:sent');   // ปิดไมค์ ≠ ปิดแชท
  for (const C of [X, Y, Z, W]) await C.c.close();
});

test('ผู้ดูแลปิดไมค์ (kind voice) → ถูกตัดเสียงทันที · ชนิดอื่นที่ไม่รู้จักยังถูกปฏิเสธ', async () => {
  const a = await makeUser(); const A = await enter(a); await voiceOn(A.c);
  await calm.VOICE.kick(a.id);
  assert.strictEqual((await A.c.wait('calm:voice:off')).code, 'VOICE_RESTRICTED');
  await pool.query("INSERT INTO world_restrictions (user_id, kind, reason, ends_at) VALUES ($1, 'voice', 't', NOW() + INTERVAL '5 minutes')", [a.id]);
  await assert.rejects(pool.query("INSERT INTO world_restrictions (user_id, kind, reason, ends_at) VALUES ($1, 'xx', 't', NOW() + INTERVAL '5 minutes')", [a.id]));
  await A.c.close();
});

test('ICE: ต้องอยู่ในจุดพักใจ · ไม่มี key = STUN · มี key = TURN อายุสั้น (กรองพอร์ต 53 · ไม่ส่ง key) · Cloudflare ล่ม = STUN', async () => {
  const a = await makeUser();
  assert.strictEqual((await api('GET', '/api/calm/voice/ice', a.token)).status, 409);
  const A = await enter(a);
  delete process.env.CF_TURN_KEY_ID; delete process.env.CF_TURN_KEY_API_TOKEN;
  const r = await api('GET', '/api/calm/voice/ice', a.token);
  assert.strictEqual(r.status, 200); assert.strictEqual(r.body.turn, false); assert.ok(r.body.iceServers[0].urls[0].startsWith('stun:'));
  process.env.CF_TURN_KEY_ID = 'kid-test'; process.env.CF_TURN_KEY_API_TOKEN = 'secret-test-token';
  let seen = null;
  const fake = async (url, opt) => { seen = { url, opt }; return { ok: true, json: async () => ({ iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] },
    { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'u1', credential: 'c1' }] }) }; };
  VOICE._reset();
  const t = await VOICE.iceServers(a.id, { fetchImpl: fake });
  assert.ok(seen.url.endsWith('/v1/turn/keys/kid-test/credentials/generate-ice-servers'));
  assert.strictEqual(seen.opt.headers.Authorization, 'Bearer secret-test-token');
  assert.strictEqual(JSON.parse(seen.opt.body).ttl, 86400);
  assert.strictEqual(t.turn, true);
  const flat = JSON.stringify(t);
  assert.ok(!flat.includes(':53') && !flat.includes('secret-test-token') && !flat.includes('kid-test'));
  assert.deepStrictEqual(t.iceServers[1], { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'u1', credential: 'c1' });
  VOICE._reset();
  const bad = await VOICE.iceServers(a.id, { fetchImpl: async () => ({ ok: false, status: 500 }) });
  assert.strictEqual(bad.turn, false);
  delete process.env.CF_TURN_KEY_ID; delete process.env.CF_TURN_KEY_API_TOKEN;
  await A.c.close();
});
