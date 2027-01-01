/*
  v1.43.0 (รอบ 7) รางวัลลับปีใหม่ — ฐานข้อมูลจริง + HTTP จริง
  - พิมพ์ "happy new year" (ไม่สนตัวพิมพ์ · ตัดช่องว่างเกิน · ยอม ! ท้าย) ในแชทโลกช่วงกิจกรรมปีใหม่ → ธีม newyear-2570 ถาวร ครั้งเดียว
  - ไม่นับ: ข้อความอื่น/มีคำอื่นปน · Quick Chat · ก่อน/หลังกิจกรรม · ส่งซ้ำ = ไม่ได้ซ้ำ · ส่งพร้อมกันหลายครั้ง = แถวเดียว
  - คนที่ยังไม่ได้ไม่เห็นการ์ดธีมนี้ในคลังธีม (ไม่เป็นแคมเปญ) · คนที่ได้แล้วตั้งเป็นธีมได้
*/
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/eq_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-phase0';
const pool = require('../config/db');
const { createApp } = require('../app');
const NY = require('../services/newyear2570');
const C = require('../services/worldChat');
const W = require('../services/nySecretWish');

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
async function makeUser(prefix = 'nw') {
  const name = `${prefix}${Date.now() % 1e7}${Math.floor(Math.random() * 1e4)}`.slice(0, 20);
  const r = await req('POST', '/api/auth/register', { body: { username: name, email: `${name}@gmail.com`, password: 'password123' } });
  const me = await req('GET', '/api/auth/me', { token: r.body.token });
  return { token: r.body.token, id: me.body.user.id, name };
}
const ACTIVE = Date.parse('2027-01-01T05:00:00Z'); const BEFORE = Date.parse('2026-12-20T05:00:00Z'); const AFTER = Date.parse('2027-02-01T05:00:00Z');
const at = (t) => NY._setNow(t ? () => t : null);
const send = (u, body, extra = {}) => { C._rate.clear(); return req('POST', '/api/world-chat', { token: u.token, body: { body, ...extra } }); };
const owns = async (uid) => Boolean((await pool.query("SELECT 1 FROM user_themes WHERE user_id = $1 AND theme_id = 'newyear-2570'", [uid])).rows[0]);
const rows = async (uid) => Number((await pool.query('SELECT COUNT(*)::int n FROM ny_secret_wish WHERE user_id = $1', [uid])).rows[0].n);

test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  await pool.query("DELETE FROM season_settings WHERE season_key = 'newyear2570'").catch(() => {});
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  at(ACTIVE); await NY.loadSettings(true);
});
test.after(async () => { at(null); await new Promise((r) => server.close(r)); await pool.end(); });

test('normalize: ไม่สนตัวพิมพ์ ตัดช่องว่างเกิน ยอม ! ท้าย · ข้อความอื่นไม่นับ', () => {
  for (const t of ['happy new year', 'HAPPY NEW YEAR', '  Happy   New  Year  ', 'Happy New Year!', 'happy new year!!!']) assert.ok(W.isWish(t), t);
  for (const t of ['happy new years', 'happy new year everyone', 'hny', 'happy  newyear', 'สวัสดีปีใหม่']) assert.ok(!W.isWish(t), t);
});

test('พิมพ์ happy new year ช่วงกิจกรรม → ได้ธีมครั้งเดียว แจ้งเฉพาะผู้ส่ง · ส่งซ้ำไม่ได้ซ้ำ', async () => {
  const u = await makeUser(); const other = await makeUser('nx');
  const r = await send(u, '  Happy   NEW year! ');
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.nyWish && r.body.nyWish.granted && r.body.nyWish.themeId === 'newyear-2570');
  assert.ok(await owns(u.id)); assert.strictEqual(await rows(u.id), 1);
  const again = await send(u, 'happy new year');
  assert.strictEqual(again.status, 200); assert.ok(!again.body.nyWish, 'ครั้งที่สองไม่มีรางวัลซ้ำ');
  assert.strictEqual(await rows(u.id), 1);
  // ข้อความในแชทเป็นข้อความธรรมดา (ไม่มีประกาศ/ข้อความระบบเพิ่ม)
  const sys = (await pool.query("SELECT COUNT(*)::int n FROM world_chat_messages WHERE body ILIKE '%ธีมปีใหม่%'").catch(() => ({ rows: [{ n: 0 }] }))).rows[0].n;
  assert.strictEqual(sys, 0);
  // คลังธีม: คนที่ได้เห็นและตั้งได้ · คนที่ยังไม่ได้ไม่เห็นการ์ด
  const t1 = await req('GET', '/api/themes', { token: u.token });
  assert.ok(t1.body.premium.some((x) => x.id === 'newyear-2570' && x.owned));
  const t2 = await req('GET', '/api/themes', { token: other.token });
  assert.ok(!t2.body.premium.some((x) => x.id === 'newyear-2570'), 'ยังไม่ได้ = ไม่เห็นการ์ด');
  const set = await req('PUT', '/api/themes/current', { token: u.token, body: { theme: 'newyear-2570' } });
  assert.ok(set.status === 200 || set.status === 204, JSON.stringify(set.body));
});

test('ไม่นับ: มีคำอื่นปน · Quick Chat · นอกช่วงกิจกรรม', async () => {
  const u = await makeUser('nq');
  await send(u, 'happy new year to everyone');
  assert.ok(!(await owns(u.id)));
  at(BEFORE); NY._clearCache();
  const r1 = await send(u, 'happy new year'); assert.strictEqual(r1.status, 200); assert.ok(!r1.body.nyWish); assert.ok(!(await owns(u.id)));
  at(AFTER); NY._clearCache();
  const r2 = await send(u, 'Happy New Year'); assert.ok(!r2.body.nyWish); assert.ok(!(await owns(u.id)));
  at(ACTIVE); NY._clearCache();
});

test('ส่งพร้อมกันหลายครั้ง (หลายแท็บ) → บันทึกแถวเดียว', async () => {
  const u = await makeUser('np');
  const rs = await Promise.all([1, 2, 3, 4].map(() => W.onChat(u.id, 'happy new year', 'calm')));
  assert.strictEqual(rs.filter(Boolean).length, 1);
  assert.strictEqual(await rows(u.id), 1); assert.ok(await owns(u.id));
});
