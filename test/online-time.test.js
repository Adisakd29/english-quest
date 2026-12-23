/*
  v1.30.0 รางวัลออนไลน์ประจำวัน — ฐานข้อมูลจริง + HTTP จริง
    - สัญญาณแรกของช่วง = 0 · ถัดไปบวกเวลาจริงที่ผ่านไป (สูงสุด 70 วิ) · ห่างเกิน 100 วิ ไม่นับ
    - ส่งถี่ / พร้อมกันหลายคำขอ ไม่ทำให้นับเร็วกว่าเวลาจริง
    - เควสต์ออนไลน์ใน /api/lobby · รับรางวัลผ่านปุ่มเควสต์เดิม: ยังไม่ครบ 409 · ครบ → EXP + Coin จริง · รับซ้ำ/พร้อมกันได้ครั้งเดียว
    - สัญญาณจำกัดความถี่ · ต้องล็อกอิน · หน้าเว็บส่งจำนวนเวลามาเองไม่ได้
*/
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/eq_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-phase0';

const pool = require('../config/db');
const { createApp } = require('../app');
const CFG = require('../config/onlineTime');
const { RULES } = require('../config/coinRewards');

let server; let base;
function req(method, p, { token, body, headers: extra } = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const headers = { 'Content-Type': 'application/json', ...(extra || {}) };
    if (token) headers.Authorization = `Bearer ${token}`;
    const r = http.request(base + p, { method, headers }, (res) => {
      let buf = ''; res.on('data', (c) => { buf += c; });
      res.on('end', () => resolve({ status: res.statusCode, body: buf ? JSON.parse(buf) : null }));
    });
    r.on('error', reject); if (data) r.write(data); r.end();
  });
}
async function makeUser() {
  const name = `ol${Date.now() % 1e7}${Math.floor(Math.random() * 1e4)}`.slice(0, 20);
  const r = await req('POST', '/api/auth/register', { body: { username: name, email: `${name}@gmail.com`, password: 'password123' } });
  const me = await req('GET', '/api/auth/me', { token: r.body.token });
  return { token: r.body.token, id: me.body.user.id };
}
/** จำลองว่าเวลาผ่านไป n วินาทีตั้งแต่สัญญาณล่าสุด */
const ago = (u, n) => pool.query("UPDATE online_time_daily SET last_beat = NOW() - make_interval(secs => $2) WHERE user_id = $1 AND day = (NOW() AT TIME ZONE 'Asia/Bangkok')::date", [u.id, n]);
const setSeconds = (u, s) => pool.query("UPDATE online_time_daily SET seconds = $2 WHERE user_id = $1 AND day = (NOW() AT TIME ZONE 'Asia/Bangkok')::date", [u.id, s]);
const beat = (u) => req('POST', '/api/online/beat', { token: u.token });
const svc = require('../services/onlineTime');

test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { await new Promise((r) => server.close(r)); await pool.end(); });

test('ตั้งค่า: 3 ขั้น เรียงเวลา · มีกฎ Coin · ต้องล็อกอิน', async () => {
  assert.deepStrictEqual(CFG.TIERS.map((t) => [t.minutes, t.exp, t.coins]), [[10, 15, 10], [30, 25, 15], [60, 40, 25], [120, 60, 40]]);
  assert.ok(CFG.TIERS.every((t) => t.exp > 0 && t.coins > 0));
  assert.strictEqual(RULES.ONLINE_TIME.category, 'daily');
  assert.strictEqual((await req('POST', '/api/online/beat')).status, 401);
  assert.strictEqual((await req('GET', '/api/online')).status, 401);
});

test('นับเวลา: สัญญาณแรก 0 · บวกเวลาจริง (สูงสุด 70 วิ) · ห่างเกิน 100 วิไม่นับ', async () => {
  const u = await makeUser();
  let r = await beat(u); assert.strictEqual(r.status, 200); assert.strictEqual(r.body.seconds, 0);
  await ago(u, 60); r = await beat(u); assert.ok(r.body.seconds >= 60 && r.body.seconds <= 61, String(r.body.seconds));
  await ago(u, 95); r = await beat(u); assert.ok(r.body.seconds >= 130 && r.body.seconds <= 132, `cap 70: ${r.body.seconds}`);
  await ago(u, 600); r = await beat(u); assert.ok(r.body.seconds <= 132, `ช่วงหายไปไม่นับ: ${r.body.seconds}`);
  // last_beat อยู่ในอนาคต (นาฬิกาเพี้ยน) → ไม่ติดลบ
  await pool.query("UPDATE online_time_daily SET last_beat = NOW() + interval '30 seconds' WHERE user_id = $1", [u.id]);
  r = await svc.beat(u.id); assert.ok(r.seconds <= 132);
  const st = await req('GET', '/api/online', { token: u.token });
  assert.strictEqual(st.body.minutes, 2); assert.strictEqual(st.body.quests.length, 4);
});

test('สลับไปแอปอื่นแล้วกลับมา (start) ไม่นับเวลาที่อยู่นอกแอป · start จาก HTTP', async () => {
  const u = await makeUser();
  await svc.beat(u.id);
  await ago(u, 50); let r = await svc.beat(u.id);          // ใช้งานอยู่ 50 วิ แล้วออกจากแอป (สัญญาณปิดช่วง)
  assert.ok(r.seconds >= 50 && r.seconds <= 51, String(r.seconds));
  await ago(u, 60); r = await svc.beat(u.id, { start: true });   // อยู่แอปอื่น 60 วิ แล้วกลับมา
  assert.strictEqual(r.seconds >= 50 && r.seconds <= 51, true, `ไม่นับช่วงอยู่แอปอื่น: ${r.seconds}`);
  await ago(u, 30); r = await svc.beat(u.id);              // กลับมาใช้งานต่อ 30 วิ
  assert.ok(r.seconds >= 80 && r.seconds <= 82, String(r.seconds));
  await ago(u, 40);
  const h = await req('POST', '/api/online/beat', { token: u.token, body: { start: true } });
  assert.ok(h.body.seconds <= 82, `start ผ่าน HTTP: ${h.body.seconds}`);
  await ago(u, 40);
  const h2 = await req('POST', '/api/online/beat', { token: u.token, body: { start: 'yes', seconds: 99999 } });
  assert.ok(h2.body.seconds >= 120 && h2.body.seconds <= 123, `ส่งจำนวนเวลามาเองไม่มีผล: ${h2.body.seconds}`);
});

test('ส่งถี่ / พร้อมกัน ไม่ทำให้นับเร็วกว่าเวลาจริง', async () => {
  const u = await makeUser();
  await svc.beat(u.id);
  await ago(u, 30);
  const rs = await Promise.all(Array.from({ length: 10 }, () => svc.beat(u.id)));
  const max = Math.max(...rs.map((x) => x.seconds));
  assert.ok(max >= 30 && max <= 31, `พร้อมกัน 10 คำขอหลังผ่านไป 30 วิ ได้ ${max}`);
  for (let i = 0; i < 20; i += 1) await svc.beat(u.id);   // รัวต่อเนื่องทันที
  const after = (await svc.status(u.id)).seconds;
  assert.ok(after <= 33, `รัว 20 ครั้งต่อเนื่อง: ${after}`);
});

test('จำกัดความถี่สัญญาณ 6 ครั้ง/นาที (นอก loopback ที่ยกเว้น)', async () => {
  const u = await makeUser();
  const codes = [];
  for (let i = 0; i < 8; i += 1) codes.push((await beat(u)).status);
  assert.deepStrictEqual(codes.slice(0, 6), [200, 200, 200, 200, 200, 200]);
  assert.strictEqual(codes[6], 429); assert.strictEqual(codes[7], 429);
});

test('เควสต์ออนไลน์ใน /api/lobby + รับรางวัล EXP/Coin จริง ครั้งเดียวต่อขั้นต่อวัน', async () => {
  const u = await makeUser();
  await svc.beat(u.id);
  let lb = await req('GET', '/api/lobby', { token: u.token });
  const oq = lb.body.quests.filter((q) => q.kind === 'online');
  assert.deepStrictEqual(oq.map((q) => [q.id, q.state, q.goal]), [['online10', 'progress', 10], ['online30', 'progress', 30], ['online60', 'progress', 60], ['online120', 'progress', 120]]);
  assert.ok(lb.body.quests.some((q) => q.id === 'answers'), 'เควสต์เดิมยังอยู่');
  const early = await req('POST', '/api/lobby/quests/online10/claim', { token: u.token });
  assert.strictEqual(early.status, 409); assert.strictEqual(early.body.code, 'NOT_YET');
  await setSeconds(u, 11 * 60 + 5);
  lb = await req('GET', '/api/lobby', { token: u.token });
  assert.strictEqual(lb.body.quests.find((q) => q.id === 'online10').state, 'ready');
  assert.strictEqual(lb.body.quests.find((q) => q.id === 'online30').progress, 11);
  const exp0 = (await pool.query('SELECT exp FROM users WHERE id = $1', [u.id])).rows[0].exp;
  const bal0 = (await req('GET', '/api/coins/wallet', { token: u.token })).body;
  // กดพร้อมกัน 5 ครั้ง → ได้ครั้งเดียว
  const rs = await Promise.all(Array.from({ length: 5 }, () => req('POST', '/api/lobby/quests/online10/claim', { token: u.token })));
  const got = rs.filter((r) => r.status === 200 && !r.body.already);
  assert.strictEqual(got.length, 1, JSON.stringify(rs.map((r) => r.body)));
  assert.strictEqual(got[0].body.exp, 15); assert.strictEqual(got[0].body.coins, 10);
  const exp1 = (await pool.query('SELECT exp FROM users WHERE id = $1', [u.id])).rows[0].exp;
  assert.strictEqual(exp1 - exp0, 15);
  const tx = (await pool.query("SELECT amount, type, source_key FROM coin_transactions WHERE user_id = $1 AND type = 'ONLINE_TIME'", [u.id])).rows;
  assert.strictEqual(tx.length, 1); assert.strictEqual(tx[0].amount, 10); assert.match(tx[0].source_key, /^ol:\d{4}-\d{2}-\d{2}:online10$/);
  assert.ok(Number.isFinite(bal0.balance)); assert.strictEqual(got[0].body.balance, bal0.balance + 10);
  lb = await req('GET', '/api/lobby', { token: u.token });
  assert.strictEqual(lb.body.quests.find((q) => q.id === 'online10').state, 'claimed');
  assert.strictEqual((await req('POST', '/api/lobby/quests/online30/claim', { token: u.token })).status, 409);
  // ครบ 120 นาที → รับขั้น 30 / 60 / 120
  await setSeconds(u, 7200);
  const a = await req('POST', '/api/lobby/quests/online30/claim', { token: u.token });
  const b = await req('POST', '/api/lobby/quests/online60/claim', { token: u.token });
  const c = await req('POST', '/api/lobby/quests/online120/claim', { token: u.token });
  assert.deepStrictEqual([a.body.exp, a.body.coins, b.body.exp, b.body.coins, c.body.exp, c.body.coins], [25, 15, 40, 25, 60, 40]);
  assert.strictEqual((await req('POST', '/api/lobby/quests/online90/claim', { token: u.token })).status, 404);
});

test('วันใหม่ (เวลาไทย): เวลาและสิทธิ์รับรางวัลแยกตามวัน', async () => {
  const u = await makeUser();
  await svc.beat(u.id);
  // ย้ายแถววันนี้ไปเป็นเมื่อวาน (เหมือนเที่ยงคืนผ่านไป)
  await setSeconds(u, 3600);
  await pool.query("UPDATE online_time_daily SET day = day - 1 WHERE user_id = $1", [u.id]);
  await pool.query("INSERT INTO exp_awards (user_id, award_key, amount, reason) VALUES ($1, 'ol:2000-01-01:online10', 15, 'online_reward')", [u.id]);
  const st = await svc.status(u.id);
  assert.strictEqual(st.seconds, 0);
  assert.ok(st.quests.every((q) => q.state === 'progress'));
  const r = await svc.beat(u.id); assert.strictEqual(r.seconds, 0, 'สัญญาณแรกของวันใหม่เริ่มที่ 0');
});

test('หน้าเว็บ: สคริปต์ลงทะเบียน · ส่งแค่สัญญาณ ไม่ส่งจำนวนเวลา · การ์ดเควสต์รองรับหน่วยนาที', () => {
  const ROOT = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  assert.ok(html.includes('js/online.js'));
  const js = fs.readFileSync(path.join(ROOT, 'public', 'js', 'online.js'), 'utf8');
  assert.match(js, /api\('\/online\/beat', \{ method: 'POST', body: start \? \{ start: true \} : \{\} \}\)/);
  assert.match(js, /body: '\{\}'/);   // สัญญาณปิดช่วง (keepalive) ก็ไม่ส่งจำนวนเวลา
  assert.match(js, /visibilityState === 'visible'/);
  assert.match(js, /document\.hasFocus\(\)/);
  assert.match(js, /addEventListener\('blur'/);
  assert.match(js, /start: true/);
  const lb = fs.readFileSync(path.join(ROOT, 'public', 'js', 'lobby.js'), 'utf8');
  assert.match(lb, /updateOnline/); assert.match(lb, /q\.unit \? ` \$\{esc\(q\.unit\)\}`/);
});
