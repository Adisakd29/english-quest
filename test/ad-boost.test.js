/*
  v1.31.0 ดูโฆษณาแลก EXP x2 — ฐานข้อมูลจริง + HTTP จริง
    - ปิดอยู่ (ไม่ตั้ง ADS_REWARDED_UNIT) = ไม่มีระบบ · CSP เดิม · ads.txt 404
    - เปิด: โทเคนใช้ครั้งเดียว · ต้องผ่านเวลาดูขั้นต่ำ · หมดอายุ · ของคนอื่นใช้ไม่ได้ · x2 ซ้อนไม่ได้ · วันละ 3 ครั้ง · หลายแท็บรับพร้อมกันได้ครั้งเดียว
    - EXP x2: grantExp/grantOnce/การ์ดคำศัพท์ · เหตุผลที่ยกเว้น (รางวัลกดรับ) ไม่คูณ · เพดานรายวันเดิมยังคุม · หมดเวลาแล้วกลับเป็น x1
*/
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/eq_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-phase0';
delete process.env.ADS_REWARDED_UNIT; delete process.env.ADS_TXT;

const pool = require('../config/db');
const { createApp } = require('../app');
const { ADBOOST, boostable } = require('../config/adBoost');
const { grantExp, grantOnce } = require('../utils/exp');

const UNIT = '/22639388115/rewarded_web_example';   // ตัวอย่าง Ad unit สาธิตของ Google (ใช้ทดสอบเท่านั้น)
let server; let base;
function req(method, p, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const r = http.request(base + p, { method, headers }, (res) => {
      let buf = ''; res.on('data', (c) => { buf += c; });
      res.on('end', () => { let b = buf; try { b = buf ? JSON.parse(buf) : null; } catch (_) { /* text */ } resolve({ status: res.statusCode, body: b, headers: res.headers }); });
    });
    r.on('error', reject); if (data) r.write(data); r.end();
  });
}
async function makeUser() {
  const name = `ab${Date.now() % 1e7}${Math.floor(Math.random() * 1e4)}`.slice(0, 20);
  const r = await req('POST', '/api/auth/register', { body: { username: name, email: `${name}@gmail.com`, password: 'password123' } });
  const me = await req('GET', '/api/auth/me', { token: r.body.token });
  return { token: r.body.token, id: me.body.user.id };
}
const expOf = async (u) => Number((await pool.query('SELECT exp FROM users WHERE id = $1', [u.id])).rows[0].exp);
const age = (token, sec) => pool.query('UPDATE ad_reward_sessions SET created_at = NOW() - make_interval(secs => $2) WHERE id = $1', [token, sec]);
const endBoosts = (u) => pool.query("UPDATE exp_boosts SET ends_at = NOW() - interval '1 second', starts_at = NOW() - interval '31 minutes' WHERE user_id = $1", [u.id]);
async function watchAd(u) {
  const s = await req('POST', '/api/ad-boost/start', { token: u.token });
  assert.strictEqual(s.status, 200, JSON.stringify(s.body));
  await age(s.body.token, 20);
  return req('POST', '/api/ad-boost/grant', { token: u.token, body: { token: s.body.token } });
}

test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { delete process.env.ADS_REWARDED_UNIT; await new Promise((r) => server.close(r)); await pool.end(); });

test('ปิดอยู่ (ค่าเริ่มต้น): ไม่มีโฆษณา · CSP ไม่มีโดเมนโฆษณา · ads.txt 404 · ต้องล็อกอิน', async () => {
  delete process.env.ADS_REWARDED_UNIT;
  assert.strictEqual((await req('GET', '/api/ad-boost')).status, 401);
  const u = await makeUser();
  const s = await req('GET', '/api/ad-boost', { token: u.token });
  assert.strictEqual(s.status, 200); assert.strictEqual(s.body.enabled, false); assert.strictEqual(s.body.adUnit, null);
  assert.strictEqual((await req('POST', '/api/ad-boost/start', { token: u.token })).status, 404);
  const h = await req('GET', '/api/health');
  assert.ok(!String(h.headers['content-security-policy'] || '').includes('doubleclick'), 'ปิดอยู่ CSP ไม่เปิดโดเมนโฆษณา');
  assert.strictEqual((await req('GET', '/ads.txt')).status, 404);
  // รหัส Ad unit รูปแบบผิด = ยังปิด
  process.env.ADS_REWARDED_UNIT = 'javascript:alert(1)';
  assert.strictEqual((await req('GET', '/api/ad-boost', { token: u.token })).body.enabled, false);
  delete process.env.ADS_REWARDED_UNIT;
});

test('ตั้งค่า: x2 · 30 นาที · วันละ 3 · รางวัลกดรับไม่คูณ', () => {
  assert.deepStrictEqual([ADBOOST.MULT, ADBOOST.MINUTES, ADBOOST.PER_DAY], [2, 30, 3]);
  for (const r of ['card_known', 'graded', 'picture_quest', 'raid_hit', 'grammar_learn', 'speaking', 'grammar_quiz_basic', 'atlas_unit']) assert.ok(boostable(r), r);
  for (const r of ['online_reward', 'streak', 'daily_quest', 'raid', 'xmas_checkin', 'admin_grant', 'event_reward']) assert.ok(!boostable(r), r);
});

test('เปิด: ดูโฆษณาจบ → x2 30 นาที · โทเคนใช้ครั้งเดียว · เร็วเกินไม่ได้ · ของคนอื่นไม่ได้ · ซ้อนไม่ได้ · CSP/ads.txt', async () => {
  process.env.ADS_REWARDED_UNIT = UNIT; process.env.ADS_TXT = 'google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0';
  try {
    const u = await makeUser(); const other = await makeUser();
    const st = await req('GET', '/api/ad-boost', { token: u.token });
    assert.deepStrictEqual([st.body.enabled, st.body.adUnit, st.body.left, st.body.active], [true, UNIT, 3, null]);
    const h = await req('GET', '/api/health');
    assert.ok(String(h.headers['content-security-policy']).includes('https://securepubads.g.doubleclick.net'), 'เปิดแล้ว CSP อนุญาต GPT');
    const at = await req('GET', '/ads.txt'); assert.strictEqual(at.status, 200); assert.match(String(at.body), /^google\.com, pub-0000000000000000, DIRECT/);

    const s = await req('POST', '/api/ad-boost/start', { token: u.token });
    assert.strictEqual(s.status, 200); assert.match(s.body.token, /^[A-Za-z0-9_-]{24}$/); assert.strictEqual(s.body.adUnit, UNIT);
    // เร็วเกิน (ยังไม่ถึงเวลาดูขั้นต่ำ)
    const early = await req('POST', '/api/ad-boost/grant', { token: u.token, body: { token: s.body.token } });
    assert.strictEqual(early.status, 425); assert.strictEqual(early.body.code, 'TOO_SOON');
    await age(s.body.token, 15);
    // ของคนอื่นใช้ไม่ได้ · โทเคนมั่ว
    assert.strictEqual((await req('POST', '/api/ad-boost/grant', { token: other.token, body: { token: s.body.token } })).status, 404);
    assert.strictEqual((await req('POST', '/api/ad-boost/grant', { token: u.token, body: { token: '../../etc' } })).status, 400);
    // หลายแท็บส่งพร้อมกัน → ได้ครั้งเดียว
    const rs = await Promise.all([1, 2, 3].map(() => req('POST', '/api/ad-boost/grant', { token: u.token, body: { token: s.body.token } })));
    assert.strictEqual(rs.filter((r) => r.status === 200).length, 1, rs.map((r) => r.status).join(','));
    const ok = rs.find((r) => r.status === 200).body;
    const mins = (new Date(ok.active.endsAt) - new Date(ok.active.startsAt)) / 60000;
    assert.ok(Math.abs(mins - 30) < 0.1, `30 นาที (${mins})`); assert.strictEqual(ok.active.mult, 2); assert.strictEqual(ok.left, 2);
    // ระหว่าง x2 ทำงาน ดูซ้อนไม่ได้
    const again = await req('POST', '/api/ad-boost/start', { token: u.token });
    assert.strictEqual(again.status, 409); assert.strictEqual(again.body.code, 'ACTIVE');
    // โทเคนหมดอายุ (เกิน 10 นาที)
    await endBoosts(u);
    const s2 = await req('POST', '/api/ad-boost/start', { token: u.token });
    await age(s2.body.token, 11 * 60);
    assert.strictEqual((await req('POST', '/api/ad-boost/grant', { token: u.token, body: { token: s2.body.token } })).status, 410);
  } finally { delete process.env.ADS_REWARDED_UNIT; delete process.env.ADS_TXT; }
});

test('วันละ 3 ครั้ง (เวลาไทย)', async () => {
  process.env.ADS_REWARDED_UNIT = UNIT;
  try {
    const u = await makeUser();
    for (let i = 0; i < 3; i += 1) { const g = await watchAd(u); assert.strictEqual(g.status, 200, JSON.stringify(g.body)); await endBoosts(u); }
    const s = await req('POST', '/api/ad-boost/start', { token: u.token });
    assert.strictEqual(s.status, 429); assert.strictEqual(s.body.code, 'DAILY_LIMIT');
    assert.strictEqual((await req('GET', '/api/ad-boost', { token: u.token })).body.left, 0);
  } finally { delete process.env.ADS_REWARDED_UNIT; }
});

test('EXP x2: grantExp/grantOnce/การ์ดคำศัพท์ · รางวัลกดรับไม่คูณ · เพดานรายวันยังคุม · หมดเวลา = x1 · บันทึก boost ใน exp_log', async () => {
  process.env.ADS_REWARDED_UNIT = UNIT;
  try {
    const u = await makeUser();
    // ก่อนดู = x1
    assert.strictEqual((await grantExp(u.id, 5, { reason: 'graded' })).gained, 5);
    assert.strictEqual((await watchAd(u)).status, 200);
    const e0 = await expOf(u);
    const g = await grantExp(u.id, 5, { reason: 'graded' });
    assert.strictEqual(g.gained, 10); assert.strictEqual(g.boost, 2);
    assert.strictEqual(await expOf(u), e0 + 10);
    const log = (await pool.query("SELECT amount, boost FROM exp_log WHERE user_id = $1 AND reason = 'graded' ORDER BY id DESC LIMIT 1", [u.id])).rows[0];
    assert.deepStrictEqual([log.amount, log.boost], [10, 2]);
    // รางวัลกดรับ (ออนไลน์/สตรีค) ไม่คูณ
    assert.strictEqual((await grantExp(u.id, 15, { reason: 'online_reward' })).gained, 15);
    // เพดานรายวันเดิมยังคุม (x2 ไม่ทะลุเพดาน)
    assert.strictEqual((await grantExp(u.id, 10, { reason: 'speaking', dailyCap: 12 })).gained, 12);
    // grantOnce คูณ และ key เดิมได้ครั้งเดียว
    const o = await grantOnce(u.id, `abtest:${u.id}`, 7, { reason: 'graded' });
    assert.strictEqual(o.gained, 14);
    assert.strictEqual((await grantOnce(u.id, `abtest:${u.id}`, 7, { reason: 'graded' })).gained, 0);
    // การ์ดคำศัพท์ (ให้ EXP ตรง ไม่ผ่าน grantExp)
    const ws = require('../utils/wordStore'); await ws.ready();
    const w = ws.getLevelWords('A1').find((x) => x && x.id);
    const { recordCardAnswer } = require('../services/vocab/record');
    const client = await pool.connect();
    let r;
    try { await client.query('BEGIN'); r = await recordCardAnswer(client, { userId: u.id, wordId: w.id, level: 'A1', known: true }); await client.query('COMMIT'); } finally { client.release(); }
    assert.strictEqual(r.gainedExp, 30, `คำใหม่ 15 x2 = 30 (${JSON.stringify(r).slice(0, 200)})`);
    // หมดเวลา → x1
    await endBoosts(u);
    assert.strictEqual((await grantExp(u.id, 5, { reason: 'graded' })).gained, 5);
  } finally { delete process.env.ADS_REWARDED_UNIT; }
});

test('ยืนยันเว็บกับ AdSense: ADSENSE_CLIENT → meta google-adsense-account ในหน้าแอป · ไม่ตั้ง/รูปแบบผิด = หน้าเดิม', async () => {
  const meta = /<meta name="google-adsense-account" content="([^"]+)"/;
  delete process.env.ADSENSE_CLIENT;
  assert.ok(!meta.test(String((await req('GET', '/')).body)), 'ไม่ตั้ง = ไม่มีแท็ก');
  process.env.ADSENSE_CLIENT = 'ca-pub-"><script>alert(1)</script>';
  assert.ok(!meta.test(String((await req('GET', '/')).body)), 'รูปแบบผิด = ไม่ใส่ (กันแทรกโค้ด)');
  process.env.ADSENSE_CLIENT = 'ca-pub-0000000000000000';
  try {
    for (const p of ['/', '/index.html', '/home']) {
      const r = await req('GET', p);
      assert.strictEqual(r.status, 200, p);
      assert.strictEqual(String(r.body).match(meta)[1], 'ca-pub-0000000000000000', p);
      assert.ok(!String(r.body).includes('adsbygoogle'), 'ไม่โหลดสคริปต์โฆษณา');
    }
  } finally { delete process.env.ADSENSE_CLIENT; }
});
