/*
  v1.36.0 ระบบฉายา — ฐานข้อมูลจริง + HTTP จริง
  - แชทโลกแสดงฉายาหลังชื่อ: payload ผู้ส่งมีแค่ id/ชื่อ/รูป/เลเวล/ฉายา { name, style } (ไม่มี role/อีเมล/ข้อมูลส่วนตัว)
  - ฉายาเฉพาะผู้ดูแลระบบ: ได้จาก role = 'admin' เท่านั้น · ผู้ใช้ทั่วไปเลือกไม่ได้ · เลิกเป็นแอดมิน = หายทันที
  - เลือกฉายาเองได้ (อัตโนมัติ / ไม่แสดง / ฉายาที่มีจริง) · ตรวจความเป็นเจ้าของทุกครั้ง · โปรไฟล์และผู้เยี่ยมชมเห็นฉายาเดียวกัน
*/
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('fs');
const path = require('path');

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/eq_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-phase0';
const pool = require('../config/db');
const { createApp } = require('../app');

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
  const name = `tt${Date.now() % 1e7}${Math.floor(Math.random() * 1e4)}`.slice(0, 20);
  const r = await req('POST', '/api/auth/register', { body: { username: name, email: `${name}@gmail.com`, password: 'password123' } });
  return { token: r.body.token, id: r.body.user.id, name };
}
let n = 0;
async function say(u, text) {
  n += 1;
  const r = await req('POST', '/api/world-chat', { token: u.token, body: { body: `${text} ${n}`, cid: `tt${Date.now()}${n}` } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  return r.body.message;
}
async function lastFrom(viewer, u) {
  const h = (await req('GET', '/api/world-chat', { token: viewer.token })).body;
  return h.messages.filter((m) => m.user.id === u.id).pop();
}

test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { await new Promise((r) => server.close(r)); await pool.end(); });

test('แอดมิน: ฉายาเฉพาะ "Admin" แสดงหลังชื่อในแชทโลก (อัตโนมัติ) · payload ไม่มีข้อมูลส่วนตัว/role', async () => {
  const adm = await makeUser(); const v = await makeUser();
  await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [adm.id]);
  const mine = await say(adm, 'สวัสดีทุกคน');
  assert.deepStrictEqual(mine.user.title, { name: 'Admin', style: 'admin' });
  const m = await lastFrom(v, adm);
  assert.deepStrictEqual(m.user.title, { name: 'Admin', style: 'admin' });
  assert.deepStrictEqual(Object.keys(m.user).sort(), ['avatar', 'avatarImage', 'id', 'level', 'title', 'username']);
  const raw = (await req('GET', '/api/world-chat', { token: v.token })).raw;
  assert.ok(!/"role"|@gmail\.com|"email"|title_pref|"ipa_title"|"shop_title"/.test(raw), 'ไม่มี role/อีเมล/คอลัมน์ภายใน');
  const list = (await req('GET', '/api/titles', { token: adm.token })).body;
  assert.deepStrictEqual(list.items.find((x) => x.key === 'admin'), { key: 'admin', name: 'Admin', style: 'admin', source: 'ฉายาผู้ดูแลระบบ', exclusive: true });
  assert.deepStrictEqual([list.selected, list.current.kind], ['auto', 'admin']);
  // ไม่แสดงฉายา → แชทไม่มีฉายา · กลับเป็นอัตโนมัติ → กลับมา
  assert.strictEqual((await req('POST', '/api/titles/equip', { token: adm.token, body: { key: 'none' } })).body.current, null);
  assert.strictEqual((await lastFrom(v, adm)).user.title, null, 'ประวัติเดิมแสดงฉายาปัจจุบัน');
  await req('POST', '/api/titles/equip', { token: adm.token, body: { key: 'auto' } });
  assert.strictEqual((await lastFrom(v, adm)).user.title.style, 'admin');
  // เลิกเป็นแอดมิน = ฉายาหายทันที แม้เลือกไว้
  await req('POST', '/api/titles/equip', { token: adm.token, body: { key: 'admin' } });
  await pool.query("UPDATE users SET role = 'user' WHERE id = $1", [adm.id]);
  assert.deepStrictEqual((await lastFrom(v, adm)).user.title, { name: 'Beginner', style: 'rank1' }, 'เหลือแค่ฉายาขั้นตามเลเวล');
  assert.ok(!(await req('GET', '/api/titles', { token: adm.token })).body.items.some((x) => x.key === 'admin'));
});

test('ผู้ใช้ทั่วไป: เลือกฉายาผู้ดูแลระบบไม่ได้ · เลือกฉายาที่ยังไม่มีไม่ได้ · ไม่มีฉายา = ไม่แสดงอะไรหลังชื่อ', async () => {
  const u = await makeUser(); const v = await makeUser();
  const list = (await req('GET', '/api/titles', { token: u.token })).body;
  assert.deepStrictEqual(list.items.map((x) => x.key), ['level:lv01']);
  assert.deepStrictEqual([list.current, list.selected, list.level], [{ name: 'Beginner', style: 'rank1', kind: 'level' }, 'auto', 1]);
  assert.deepStrictEqual(list.nextLevelTitle, { name: 'Learner', style: 'rank2', minLevel: 5 });
  for (const [key, code] of [['admin', 403], ['ranked', 403], ['raid', 403], ['ipa:ipaq_vowel_master', 403], ['shop:tt_xc69_spirit', 403], ['hack', 404], ['shop:pf_xc69_lights', 404], ['level:lv05', 403], ['level:lv60', 403], ['level:nope', 404]]) {
    const r = await req('POST', '/api/titles/equip', { token: u.token, body: { key } });
    assert.strictEqual(r.status, code, `${key}: ${JSON.stringify(r.body)}`);
  }
  assert.strictEqual((await pool.query('SELECT title_pref FROM users WHERE id = $1', [u.id])).rows[0].title_pref, null);
  await say(u, 'hello');
  assert.deepStrictEqual((await lastFrom(v, u)).user.title, { name: 'Beginner', style: 'rank1' });
  await req('POST', '/api/titles/equip', { token: u.token, body: { key: 'none' } });
  assert.strictEqual((await lastFrom(v, u)).user.title, null, 'ไม่แสดงฉายา = ซ่อนฉายาขั้นด้วย');
  assert.strictEqual((await req('POST', '/api/titles/equip', { body: { key: 'admin' } })).status, 401);
});

test('ฉายาจากร้าน + Ranked: แสดงหลังชื่อในแชท · เลือกสลับได้ · โปรไฟล์/ผู้เยี่ยมชมเห็นฉายาเดียวกัน · แอดมินเลือกฉายาอื่นแทนได้', async () => {
  const u = await makeUser(); const v = await makeUser();
  await req('GET', '/api/cosmetics', { token: u.token });
  await pool.query('UPDATE coin_wallets SET balance = 1000 WHERE user_id = $1', [u.id]);
  assert.strictEqual((await req('POST', '/api/cosmetics/purchase', { token: u.token, body: { itemId: 'tt_xc69_spirit' } })).status, 200);
  await pool.query("UPDATE users SET ranked_title = 'title:moon-wolf' WHERE id = $1", [u.id]);
  const rkName = 'นักวางแผนจันทรา';
  const list = (await req('GET', '/api/titles', { token: u.token })).body;
  assert.deepStrictEqual(list.items.map((x) => [x.key, x.name]).sort(), [['level:lv01', 'Beginner'], ['ranked', rkName], ['shop:tt_xc69_spirit', 'Christmas Spirit']]);
  await req('POST', '/api/titles/equip', { token: u.token, body: { key: 'shop:tt_xc69_spirit' } });
  await say(u, 'merry');
  assert.deepStrictEqual((await lastFrom(v, u)).user.title, { name: 'Christmas Spirit', style: 'xmas' });
  await req('PUT', '/api/privacy', { token: u.token, body: { profile: 'public' } });
  const pub = (await req('GET', `/api/profile/${u.id}`, { token: v.token })).body;
  assert.deepStrictEqual([pub.title, pub.titleStyle], ['Christmas Spirit', 'xmas']);
  const r = (await req('POST', '/api/titles/equip', { token: u.token, body: { key: 'ranked' } })).body;
  assert.deepStrictEqual([r.selected, r.current.name], ['ranked', rkName]);
  assert.deepStrictEqual((await lastFrom(v, u)).user.title, { name: rkName, style: null });
  // แอดมินที่มีฉายาร้าน: เลือกฉายาร้านแสดงแทนฉายาแอดมินได้
  await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [u.id]);
  await req('POST', '/api/titles/equip', { token: u.token, body: { key: 'shop:tt_xc69_spirit' } });
  assert.strictEqual((await lastFrom(v, u)).user.title.name, 'Christmas Spirit');
  await req('POST', '/api/titles/equip', { token: u.token, body: { key: 'admin' } });
  assert.strictEqual((await lastFrom(v, u)).user.title.style, 'admin');
  await pool.query("UPDATE users SET role = 'user', title_pref = NULL, ranked_title = NULL WHERE id = $1", [u.id]);
});

test('migration 103: ผู้ที่ติดฉายา IPA/ร้านไว้ก่อน ยังแสดงฉายาเดิม (ไม่ถูกฉายาอื่นแทรก)', async () => {
  const a = await makeUser(); const b = await makeUser();
  await pool.query("UPDATE users SET ipa_title = 'ipaq_vowel_master', title_pref = NULL WHERE id = $1", [a.id]);
  await pool.query("UPDATE users SET shop_title = 'tt_xc69_spirit', title_pref = NULL WHERE id = $1", [b.id]);
  await pool.query(fs.readFileSync(path.join(__dirname, '..', 'migrations', '103_title_pref.sql'), 'utf8'));
  const pref = async (id) => (await pool.query('SELECT title_pref FROM users WHERE id = $1', [id])).rows[0].title_pref;
  assert.deepStrictEqual([await pref(a.id), await pref(b.id)], ['ipa', 'shop']);
  await pool.query('UPDATE users SET ipa_title = NULL, shop_title = NULL, title_pref = NULL WHERE id = ANY($1)', [[a.id, b.id]]);
});

test('v1.36.1 ฉายาขั้นตามเลเวล (Beginner → Expert → Legend): ได้จาก EXP จริง · เลื่อนขั้นเอง · เลือกขั้นต่ำกว่าได้ · แยกจาก Achievement', async () => {
  const LT = require('../config/levelTitles');
  const { expRequiredForLevel } = require('../utils/leveling');
  const expAt = (lv) => { let e = 0; for (let l = 1; l < lv; l++) e += expRequiredForLevel(l); return e; };
  // เกณฑ์ขั้นตรงกับระบบเลเวลจริง (ขอบล่าง/บน)
  for (const t of LT.TIERS) {
    assert.strictEqual(LT.levelOfExp(expAt(t.minLevel)), t.minLevel);
    assert.strictEqual(LT.tierFor(LT.levelOfExp(expAt(t.minLevel))).id, t.id, t.name);
    if (t.minLevel > 1) assert.notStrictEqual(LT.tierFor(LT.levelOfExp(expAt(t.minLevel) - 1)).id, t.id, `${t.name} ยังไม่ถึง`);
  }
  assert.deepStrictEqual(LT.TIERS.map((t) => t.name), ['Beginner', 'Learner', 'Adventurer', 'Skilled', 'Expert', 'Master', 'Legend']);
  const u = await makeUser(); const v = await makeUser();
  await pool.query('UPDATE users SET exp = $2 WHERE id = $1', [u.id, expAt(30)]);
  await say(u, 'hi');
  assert.deepStrictEqual((await lastFrom(v, u)).user.title, { name: 'Expert', style: 'rank5' });
  const list = (await req('GET', '/api/titles', { token: u.token })).body;
  assert.deepStrictEqual(list.items.map((x) => x.key), ['level:lv30', 'level:lv20', 'level:lv10', 'level:lv05', 'level:lv01']);
  assert.ok(list.items[0].source.includes('ขั้นปัจจุบัน'));
  assert.deepStrictEqual(list.nextLevelTitle, { name: 'Master', style: 'rank6', minLevel: 45 });
  // ไม่ได้มาจาก achievement: ไม่มีแถวใน user_achievements
  assert.strictEqual((await pool.query('SELECT count(*)::int AS n FROM user_achievements WHERE user_id = $1', [u.id])).rows[0].n, 0);
  // เลือกขั้นต่ำกว่า → แสดงขั้นนั้น แม้เลเวลขึ้น
  assert.strictEqual((await req('POST', '/api/titles/equip', { token: u.token, body: { key: 'level:lv01' } })).body.selected, 'level:lv01');
  assert.strictEqual((await lastFrom(v, u)).user.title.name, 'Beginner');
  await pool.query('UPDATE users SET exp = $2 WHERE id = $1', [u.id, expAt(45)]);
  assert.strictEqual((await lastFrom(v, u)).user.title.name, 'Beginner');
  // เลือกขั้นสูงสุด = เลื่อนขั้นเองเมื่อเลเวลขึ้น
  assert.strictEqual((await req('POST', '/api/titles/equip', { token: u.token, body: { key: 'level:lv45' } })).body.selected, 'level:lv45');
  assert.strictEqual((await pool.query('SELECT title_pref FROM users WHERE id = $1', [u.id])).rows[0].title_pref, 'level');
  await pool.query('UPDATE users SET exp = $2 WHERE id = $1', [u.id, expAt(60)]);
  assert.deepStrictEqual((await lastFrom(v, u)).user.title, { name: 'Legend', style: 'rank7' });
  assert.strictEqual((await req('GET', '/api/titles', { token: u.token })).body.nextLevelTitle, null);
  // EXP ถูกเรียกคืนจนต่ำกว่าขั้นที่เลือก → แสดงขั้นที่ถึงจริง (ไม่ค้างขั้นเดิม)
  await req('POST', '/api/titles/equip', { token: u.token, body: { key: 'level:lv60' } });
  await pool.query("UPDATE users SET exp = $2, title_pref = 'level:lv60' WHERE id = $1", [u.id, expAt(12)]);
  assert.strictEqual((await lastFrom(v, u)).user.title.name, 'Adventurer');
  // ฉายาจากแหล่งอื่นมาก่อนเมื่อเลือกอัตโนมัติ · โปรไฟล์เห็นฉายาขั้น
  await req('POST', '/api/titles/equip', { token: u.token, body: { key: 'auto' } });
  await pool.query("UPDATE users SET ranked_title = 'title:moon-wolf' WHERE id = $1", [u.id]);
  assert.strictEqual((await lastFrom(v, u)).user.title.name, 'นักวางแผนจันทรา');
  await req('POST', '/api/titles/equip', { token: u.token, body: { key: 'level:lv10' } });
  await req('PUT', '/api/privacy', { token: u.token, body: { profile: 'public' } });
  const pub = (await req('GET', `/api/profile/${u.id}`, { token: v.token })).body;
  assert.deepStrictEqual([pub.title, pub.titleStyle], ['Adventurer', 'rank3']);
  // EXP/เหรียญ/ไอเท็มไม่ถูกแตะ
  assert.strictEqual((await pool.query('SELECT exp FROM users WHERE id = $1', [u.id])).rows[0].exp, expAt(12));
});
