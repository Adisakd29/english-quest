/*
  v1.39.1 "เล่นโหมดไหนก็ได้ เติมไฟ" — วันที่เล่นจบอย่างน้อย 1 รอบในโหมดใดก็ได้ = วัน Streak (นอกจากเกณฑ์ตอบครบ 20 ข้อเดิม)
  - นับจากผลการเล่นที่เซิร์ฟเวอร์บันทึกเอง · รอบที่กดเริ่มแล้วออก/ยังไม่จบ/ไม่ได้ตอบเลย/ถูกปิดอัตโนมัติ = ไม่นับ
  - ตัดวันตามเวลาไทย · ไม่มี API ให้หน้าเว็บส่ง "เล่นแล้ว" เอง · ห้องแข่ง/แบบทดสอบแกรมม่าแบบเดิมบันทึกผ่าน streakPlay.mark
  - ไม่แตะ Coin เป้าหมายรายวัน (ยังนับจากคำตอบ 20 ข้อเหมือนเดิม)
*/
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL
  || 'postgresql://postgres:postgres@localhost:5432/eq_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-phase0';

const pool = require('../config/db');
const { createApp } = require('../app');
const S = require('../services/streak');
const SP = require('../services/streakPlay');

let server; let base;
function req(method, path, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const r = http.request(base + path, { method, headers }, (res) => {
      let buf = ''; res.on('data', (c) => { buf += c; });
      res.on('end', () => { let b = null; try { b = buf ? JSON.parse(buf) : null; } catch (_) { b = buf; } resolve({ status: res.statusCode, body: b }); });
    });
    r.on('error', reject); if (data) r.write(data); r.end();
  });
}
async function makeUser(prefix = 'sp') {
  const name = `${prefix}${Date.now() % 1e8}${Math.floor(Math.random() * 1e4)}`.slice(0, 20);
  const r = await req('POST', '/api/auth/register', { body: { username: name, email: `${name}@gmail.com`, password: 'password123' } });
  const me = await req('GET', '/api/auth/me', { token: r.body.token });
  return { token: r.body.token, id: me.body.user.id, name };
}
const add = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const TODAY = '2026-12-19';
/** เวลาไทย 'YYYY-MM-DD' + 'HH:MM' → timestamptz */
const at = (d, hm = '12:00') => new Date(Date.parse(`${d}T${hm}:00+07:00`)).toISOString();

const endless = (uid, d, { status = 'over', answered = 5, hm } = {}) => pool.query(
  'INSERT INTO endless_runs (user_id, status, answered, score, started_at, last_at, ended_at) VALUES ($1, $2, $3, $3, $4, $4, $4)', [uid, status, answered, at(d, hm)]);
const theme = (uid, d, { status = 'finished', score = 7 } = {}) => pool.query(
  `INSERT INTO theme_vocab_sessions (user_id, category, items, total, status, score, created_at, finished_at) VALUES ($1, 'xmas', '[]'::jsonb, 10, $2, $3, $4, $4)`, [uid, status, score, at(d)]);
const tcas = (uid, d, answers) => pool.query(
  `INSERT INTO tcas_sessions (user_id, exam, set_id, mode, item_ids, answers, started_at, finished_at) VALUES ($1, 'tgat1', 's1', 'practice', ARRAY['a','b'], $2::jsonb, $3, $3)`,
  [uid, JSON.stringify(answers), at(d)]);
async function wordtiles(uid, d, { status = 'finished', plays = 2 } = {}) {
  const g = (await pool.query(`INSERT INTO wt_games (mode, board, bag, created_by, status, created_at, finished_at) VALUES ('bot', '[]'::jsonb, '[]'::jsonb, $1, $2, $3, $3) RETURNING id`,
    [uid, status, at(d)])).rows[0];
  await pool.query('INSERT INTO wt_players (game_id, slot, user_id, plays) VALUES ($1, 0, $2, $3)', [g.id, uid, plays]);
}
const kindOf = async (uid, d) => ((await pool.query("SELECT kind FROM streak_days WHERE user_id = $1 AND day = $2", [uid, d])).rows[0] || {}).kind || null;

test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  S._setNow(() => Date.parse(`${TODAY}T10:00:00Z`));   // 17:00 เวลาไทย
});
test.after(async () => { S._setNow(null); server.close(); await pool.end(); });

test('ทุกแหล่งข้อมูลของโหมดรันได้บนฐานข้อมูลจริง (ไม่มี SQL ผิด/ตารางหาย)', async () => {
  const u = await makeUser();
  for (const [mode, sql] of Object.entries(SP.SOURCES)) {
    await assert.doesNotReject(pool.query(sql, [u.id, new Date(Date.now() - 864e5), new Date(Date.now() + 864e5)]), mode);
  }
  assert.ok(SP.MODES.length >= 20, `ครอบคลุม ${SP.MODES.length} โหมด`);
});

test('เล่นเกมจบ 1 รอบ (ไม่ได้ตอบครบ 20 ข้อ) = ไฟติด · หลายโหมดหลายวันต่อกันเป็น Streak', async () => {
  const u = await makeUser();
  await endless(u.id, add(TODAY, -2));
  await wordtiles(u.id, add(TODAY, -1));
  await theme(u.id, TODAY);
  const r = await req('GET', '/api/streak', { token: u.token });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body.current, 3);
  assert.strictEqual(r.body.doneToday, true);
  assert.deepStrictEqual(r.body.progress.played, ['themes']);
  assert.strictEqual(r.body.progress.answers, 0, 'ไม่ได้ตอบคำถามสักข้อ — ไฟติดจากการเล่นจบรอบ');
  assert.strictEqual(await kindOf(u.id, add(TODAY, -1)), 'goal');
});

test('ไม่นับรอบที่ไม่ได้เล่นจริง: ยังเล่นอยู่ · จบแต่ไม่ได้ตอบ · ถูกปิดอัตโนมัติ (ไม่มีคะแนน) · ยกเลิกเกม · ส่งข้อสอบว่าง', async () => {
  const u = await makeUser();
  await endless(u.id, TODAY, { status: 'active' });
  await endless(u.id, TODAY, { answered: 0 });
  await theme(u.id, TODAY, { score: null });
  await wordtiles(u.id, TODAY, { status: 'cancelled' });
  await wordtiles(u.id, TODAY, { plays: 0 });
  await tcas(u.id, TODAY, {});
  const r = await req('GET', '/api/streak', { token: u.token });
  assert.strictEqual(r.body.doneToday, false);
  assert.strictEqual(r.body.current, 0);
  assert.deepStrictEqual(r.body.progress.played, []);
  await tcas(u.id, TODAY, { a: 1 });   // ตอบจริงแล้วส่ง → นับ
  const r2 = await req('GET', '/api/streak', { token: u.token });
  assert.strictEqual(r2.body.doneToday, true);
  assert.deepStrictEqual(r2.body.progress.played, ['tcas']);
});

test('ตัดวันตามเวลาไทย: จบเกม 23:30 = วันนั้น · 00:10 = วันถัดไป', async () => {
  const u = await makeUser();
  const y = add(TODAY, -1);
  await endless(u.id, add(TODAY, -2), { hm: '23:30' });
  await endless(u.id, y, { hm: '00:10' });
  await S.sync(u.id);
  assert.strictEqual(await kindOf(u.id, add(TODAY, -2)), 'goal');
  assert.strictEqual(await kindOf(u.id, y), 'goal');
  assert.strictEqual(await kindOf(u.id, add(TODAY, -3)), null);
});

test('ห้องแข่ง/แบบทดสอบแกรมม่าแบบเดิม: mark() บันทึกครั้งเดียวต่อวัน · ค่าแปลกถูกปฏิเสธ · ไม่มี API ให้หน้าเว็บส่งเอง', async () => {
  const u = await makeUser();
  assert.strictEqual(await SP.mark(u.id, 'battle'), true);
  assert.strictEqual(await SP.mark(u.id, 'battle'), true);
  assert.strictEqual(await SP.mark('x', 'battle'), false);
  assert.strictEqual(await SP.mark(-1, 'battle'), false);
  const n = (await pool.query('SELECT COUNT(*)::int AS n FROM streak_play_marks WHERE user_id = $1', [u.id])).rows[0].n;
  assert.strictEqual(n, 1);
  // mark ใช้วันของเซิร์ฟเวอร์จริง (NOW) — เทียบกับวันไทยจริงของเครื่อง ไม่ใช่เวลาจำลอง
  const real = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  S._setNow(() => Date.parse(`${real}T10:00:00Z`));
  try {
    const r = await req('GET', '/api/streak', { token: u.token });
    assert.strictEqual(r.body.doneToday, true);
    assert.deepStrictEqual(r.body.progress.played, ['battle']);
  } finally { S._setNow(() => Date.parse(`${TODAY}T10:00:00Z`)); }
  for (const p of ['/api/streak/played', '/api/streak/mark']) {
    const r = await req('POST', p, { token: u.token, body: { mode: 'battle' } });
    assert.ok(r.status === 404, `${p} ต้องไม่มี (${r.status})`);
  }
});

test('ไม่กระทบระบบเดิม: เกณฑ์ตอบ 20 ข้อยังนับ · Coin เป้าหมายรายวันไม่ได้จากการเล่นเกมอย่างเดียว · ของคนอื่นไม่นับให้เรา', async () => {
  const a = await makeUser(); const b = await makeUser();
  await pool.query(
    `INSERT INTO answer_events (user_id, skill, item_id, level, correct, created_at)
     SELECT $1, 'vocab', 'w' || g, 'A1', TRUE, $2 FROM generate_series(1, 20) g`, [a.id, at(TODAY)]);
  await endless(b.id, TODAY);
  const ra = await req('GET', '/api/streak', { token: a.token });
  assert.strictEqual(ra.body.doneToday, true);
  assert.deepStrictEqual(ra.body.progress.played, []);
  const rb = await req('GET', '/api/streak', { token: b.token });
  assert.strictEqual(rb.body.doneToday, true);
  const goalCoins = (await pool.query("SELECT COUNT(*)::int AS n FROM coin_transactions WHERE user_id = $1 AND source_key LIKE 'goal%'", [b.id])).rows[0].n;
  assert.strictEqual(goalCoins, 0, 'เล่นเกมอย่างเดียว ไม่ได้ Coin เป้าหมายรายวัน (เศรษฐกิจ Coin เหมือนเดิม)');
  const c = await makeUser();
  const rc = await req('GET', '/api/streak', { token: c.token });
  assert.strictEqual(rc.body.doneToday, false);
});
