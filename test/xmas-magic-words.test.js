/*
  v1.33.0 Christmas Magic Words — ฐานข้อมูลจริง + HTTP จริง
  - พิมพ์ "Merry Christmas" (ไม่สนตัวพิมพ์ · มีข้อความอื่นประกอบได้) ในแชทโลกช่วงกิจกรรม → ธีมคริสต์มาสถาวร ครั้งเดียวต่อบัญชี
  - ไม่นับ: ข้อความไม่มีคำนี้ · Quick Chat · ข้อความติดธง (คำหยาบ) · ข้อความที่ถูกบล็อก (ลิงก์/ข้อมูลติดต่อ) · นอกช่วงกิจกรรม · flag ปิด
  - ส่งพร้อมกันหลายแท็บ → ได้รางวัลแถวเดียว · ไม่มี endpoint ให้ขอรางวัลตรง ๆ · ไอเทม/ธีมเดิมไม่หาย
*/
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/eq_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-phase0';
const pool = require('../config/db');
const { createApp } = require('../app');
const xs = require('../services/christmas');
const C = require('../services/worldChat');
const EC = require('../services/eventCarousel');

let server; let base;
function req(method, p, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? Buffer.from(JSON.stringify(body)) : null;
    const h = { 'Content-Type': 'application/json' };
    if (token) h.Authorization = `Bearer ${token}`;
    if (data) h['Content-Length'] = data.length;
    const r = http.request(base + p, { method, headers: h }, (res) => {
      const chunks = []; res.on('data', (c) => chunks.push(c));
      res.on('end', () => { let b = Buffer.concat(chunks).toString(); try { b = JSON.parse(b); } catch (_) { /* */ } resolve({ status: res.statusCode, body: b }); });
    });
    r.on('error', reject); if (data) r.write(data); r.end();
  });
}
async function makeUser(prefix = 'mw') {
  const name = `${prefix}${Date.now() % 1e7}${Math.floor(Math.random() * 1e4)}`.slice(0, 20);
  const r = await req('POST', '/api/auth/register', { body: { username: name, email: `${name}@gmail.com`, password: 'password123' } });
  const me = await req('GET', '/api/auth/me', { token: r.body.token });
  return { token: r.body.token, id: me.body.user.id, name };
}
const DEC10 = Date.parse('2026-12-10T05:00:00Z');
const at = (t) => { xs._setNow(t ? () => t : null); EC._setNow(t ? () => t : null); };
const fresh = () => C._rate.clear();
const send = (u, body, extra = {}) => { fresh(); return req('POST', '/api/world-chat', { token: u.token, body: { body, ...extra } }); };
const claims = async (uid) => Number((await pool.query('SELECT COUNT(*)::int n FROM xmas_magic_words WHERE user_id = $1', [uid])).rows[0].n);
const owns = async (uid) => Boolean((await pool.query("SELECT 1 FROM user_themes WHERE user_id = $1 AND theme_id = 'christmas-2026'", [uid])).rows[0]);
async function setFlag(v) {
  await pool.query(`INSERT INTO season_settings (season_key, flags) VALUES ('christmas', $1::jsonb)
    ON CONFLICT (season_key) DO UPDATE SET flags = season_settings.flags || $1::jsonb`, [JSON.stringify({ christmas_magic_words: v })]);
  xs._clearCache(); await xs.loadSettings(true);
}

test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  at(DEC10); await setFlag(true);
});
test.after(async () => { at(null); await new Promise((r) => server.close(r)); await pool.end(); });

test('ตาราง + ธีมใหม่ + flag: PK user_id (ครั้งเดียวต่อบัญชี) · ธีม christmas-2026 อยู่ใน PREMIUM_THEMES · flag เริ่มต้นเปิด', async () => {
  const pk = await pool.query(`SELECT a.attname FROM pg_index i JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey) WHERE i.indrelid = 'xmas_magic_words'::regclass AND i.indisprimary`);
  assert.deepStrictEqual(pk.rows.map((r) => r.attname), ['user_id']);
  const { PREMIUM_THEMES } = require('../config/events');
  assert.strictEqual(PREMIUM_THEMES['christmas-2026'].css, 'christmas');
  assert.strictEqual(require('../config/christmas').DEFAULTS.flags.christmas_magic_words, true);
});

test('ส่ง "Merry Christmas" (ตัวพิมพ์ใดก็ได้) → ได้ธีมครั้งเดียว · ส่งซ้ำไม่ได้ซ้ำ · สถานะ claimed', async () => {
  const a = await makeUser();
  let s = await req('GET', '/api/christmas/magic-words', { token: a.token });
  assert.strictEqual(s.status, 200); assert.strictEqual(s.body.active, true); assert.strictEqual(s.body.claimed, false);
  assert.match(s.body.sample, /Merry Christmas/);
  let r = await send(a, 'Hello everyone');
  assert.strictEqual(r.status, 200); assert.strictEqual(r.body.magic, undefined); assert.strictEqual(await claims(a.id), 0);
  r = await send(a, 'mErRy   christmas to all of you!');
  assert.strictEqual(r.status, 200); assert.strictEqual(r.body.magic.granted, true); assert.strictEqual(r.body.magic.themeId, 'christmas-2026');
  assert.strictEqual(await claims(a.id), 1); assert.ok(await owns(a.id));
  const row = (await pool.query("SELECT source FROM user_themes WHERE user_id = $1 AND theme_id = 'christmas-2026'", [a.id])).rows[0];
  assert.strictEqual(row.source, 'xmas-magic-words');
  const mid = (await pool.query('SELECT message_id FROM xmas_magic_words WHERE user_id = $1', [a.id])).rows[0].message_id;
  assert.strictEqual(Number(mid), r.body.message.id);
  r = await send(a, 'Merry Christmas again!');
  assert.strictEqual(r.status, 200); assert.strictEqual(r.body.magic, undefined); assert.strictEqual(await claims(a.id), 1);
  s = await req('GET', '/api/christmas/magic-words', { token: a.token });
  assert.strictEqual(s.body.claimed, true); assert.ok(s.body.claimedAt);
  const th = await req('GET', '/api/events/themes', { token: a.token });
  if (th.status === 200) assert.ok(JSON.stringify(th.body).includes('christmas-2026'));
  // payload แชทโลกไม่มีอีเมล/ข้อมูลส่วนตัว
  assert.ok(!JSON.stringify(r.body).includes('@gmail.com'));
});

test('ไม่นับ: Quick Chat · ข้อความติดธงคำหยาบ · ข้อความมีลิงก์ (ถูกบล็อก) · cid ซ้ำ (ส่งซ้ำจากเครือข่าย)', async () => {
  const u = await makeUser();
  const q = C.QUICK[0];
  let r = await send(u, '', { quick: q.id });
  assert.strictEqual(r.status, 200); assert.strictEqual(r.body.magic, undefined);
  r = await send(u, 'merry christmas you shit');
  assert.strictEqual(r.status, 200); assert.strictEqual(r.body.magic, undefined); assert.strictEqual(await claims(u.id), 0);
  r = await send(u, 'Merry Christmas visit www.example.com');
  assert.strictEqual(r.status, 400); assert.strictEqual(await claims(u.id), 0);
  r = await send(u, 'Merry Christmas friends', { cid: 'cidmagic01' });
  assert.strictEqual(r.body.magic.granted, true);
  r = await send(u, 'Merry Christmas friends', { cid: 'cidmagic01' });
  assert.strictEqual(r.body.duplicate, true); assert.strictEqual(r.body.magic, undefined);
  assert.strictEqual(await claims(u.id), 1);
});

test('นอกช่วงกิจกรรม / flag ปิด → ไม่ได้รางวัล · เปิดกลับ → ได้', async () => {
  const u = await makeUser();
  at(Date.parse('2026-11-10T05:00:00Z'));   // ก่อนเริ่ม
  let r = await send(u, 'Merry Christmas!');
  assert.strictEqual(r.body.magic, undefined);
  assert.strictEqual((await req('GET', '/api/christmas/magic-words', { token: u.token })).body.active, false);
  at(Date.parse('2027-01-03T05:00:00Z'));   // ช่วงแลกของ (claim_only) — กิจกรรมคำอวยพรจบแล้ว
  r = await send(u, 'Merry Christmas!!');
  assert.strictEqual(r.body.magic, undefined);
  at(DEC10); await setFlag(false);
  r = await send(u, 'Merry Christmas everyone');
  assert.strictEqual(r.body.magic, undefined); assert.strictEqual(await claims(u.id), 0);
  const list = await EC.listForUser(u.id);
  assert.ok(!list.find((s) => s.id === 'xmas-magic-words'), 'flag ปิด = ไม่มีแบนเนอร์');
  await setFlag(true);
  r = await send(u, 'Merry Christmas everyone!!');
  assert.strictEqual(r.body.magic.granted, true);
});

test('หลายแท็บส่งพร้อมกัน → รางวัลแถวเดียว · ธีมเดิมที่มีอยู่ไม่หาย', async () => {
  const u = await makeUser();
  await pool.query("INSERT INTO user_themes (user_id, theme_id, source) VALUES ($1, 'astronomy', 'test-existing') ON CONFLICT DO NOTHING", [u.id]);
  const xm = require('../services/xmasMagic');
  const rs = await Promise.all(Array.from({ length: 6 }, (_, k) => xm.onWorldChat(u.id, `Merry Christmas ${k}`, null)));
  assert.strictEqual(rs.filter((r) => r && r.granted).length, 1);
  assert.strictEqual(await claims(u.id), 1);
  const th = (await pool.query('SELECT theme_id FROM user_themes WHERE user_id = $1 ORDER BY theme_id', [u.id])).rows.map((r) => r.theme_id);
  assert.deepStrictEqual(th, ['astronomy', 'christmas-2026']);
});

test('Event Carousel: แบนเนอร์ Magic Words เป็นสไลด์แรกระหว่างกิจกรรม · CTA ตามสถานะ · ไม่ต้องล็อกอิน = 401', async () => {
  const u = await makeUser();
  let list = await EC.listForUser(u.id);
  assert.strictEqual(list[0].id, 'xmas-magic-words');
  assert.strictEqual(list[0].kind, 'magicwords');
  assert.strictEqual(list[0].status, 'ongoing');
  assert.strictEqual(list[0].cta.kind, 'magic');
  assert.strictEqual(list[0].claimed, false);
  assert.strictEqual(list.filter((s) => s.id === 'christmas-2026').length, 1, 'สไลด์คริสต์มาสเดิมยังอยู่');
  await send(u, 'Merry Christmas!');
  list = await EC.listForUser(u.id);
  assert.strictEqual(list[0].id, 'xmas-magic-words');
  assert.strictEqual(list[0].claimed, true); assert.strictEqual(list[0].cta.nav, 'profile/settings');
  assert.strictEqual((await req('GET', '/api/christmas/magic-words')).status, 401);
  assert.strictEqual((await req('POST', '/api/christmas/magic-words', { token: u.token })).status, 404, 'ไม่มี endpoint ขอรางวัลตรง');
  at(Date.parse('2027-02-01T05:00:00Z'));
  list = await EC.listForUser(u.id);
  assert.ok(!list.find((s) => s.id === 'xmas-magic-words' && s.status !== 'expired'));
  at(DEC10);
});
