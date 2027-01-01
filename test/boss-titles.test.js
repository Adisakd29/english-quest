/*
  v1.39.0 ฉายาล้มบอส — ฐานข้อมูลจริง + HTTP จริง
  - Boss Challenge เส้นทางเรียน: เล่นผ่านจริงทาง HTTP → ได้ฉายาทันที (hook หลัง submit) · ไม่ผ่าน = ไม่ได้
  - Frost Giant / ผู้พิทักษ์ Ranked / World Raid: ใส่ผลการเล่นในตารางจริงของแต่ละระบบ แล้วตรวจว่าตัดสินถูก
    (แพ้ / แมตช์ถูกระบบความโปร่งใสตรวจพบ / ตอบถูกไม่ถึงเกณฑ์รางวัล Raid = ไม่ได้)
  - เลือกฉายาที่ยังไม่ได้ = 403 · แจ้งครั้งเดียว · แชทโลกส่งแค่ { name, style }
  ส่วนหัวคัดลอกจาก titles.test.js (v1.36.0)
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



async function answersFor(attemptId) {
  const { rows } = await pool.query('SELECT questions FROM assessments WHERE id = $1', [attemptId]);
  return rows[0].questions.map((q) => q.correctIndex);
}
const owned = async (uid) => (await pool.query('SELECT title_id FROM user_boss_titles WHERE user_id = $1 ORDER BY title_id', [uid])).rows.map((r) => r.title_id);
const titleOf = async (u) => (await req('GET', '/api/titles', { token: u.token })).body;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let seasonId;
async function rankedMatch(uid, npcId, { outcome = 'win', type = 'promotion', status = 'finished' } = {}) {
  const m = (await pool.query(`INSERT INTO ranked_matches (season_id, user_id, match_type, status, opponent_kind, npc_id, league_at_start, division_at_start, cefr, seed, questions, finished_at)
     VALUES ($1, $2, $3, $4, 'npc', $5, 'bronze', 1, 'A2', 1, '[]', NOW()) RETURNING id`, [seasonId, uid, type, status, npcId])).rows[0].id;
  await pool.query("INSERT INTO ranked_match_players (match_id, slot, user_id, npc_id, outcome) VALUES ($1, 0, $2, NULL, $3), ($1, 1, NULL, $4, $5)",
    [m, uid, outcome, npcId, outcome === 'win' ? 'loss' : 'win']);
  return m;
}
let raidLv = 900000 + Math.floor(Math.random() * 90000);   // level ไม่ซ้ำกับบอสจริง (unique)
async function raidKill(uid, correct, status = 'settled') {
  raidLv += 1;
  const i = (await pool.query("INSERT INTO raid_boss_instances (level, family, status, max_hp, hp) VALUES ($2, 'test', $1, 100, 0) RETURNING id", [status, raidLv])).rows[0].id;
  await pool.query('INSERT INTO raid_contributions (instance_id, user_id, correct, answered) VALUES ($1, $2, $3, $3)', [i, uid, correct]);
}

test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  seasonId = (await pool.query('SELECT id FROM ranked_seasons ORDER BY is_active DESC, id LIMIT 1')).rows[0];
  if (!seasonId) seasonId = (await pool.query("INSERT INTO ranked_seasons (slug, name, is_active) VALUES ('bt-test', 'bt', FALSE) RETURNING id")).rows[0];
  seasonId = seasonId.id;
});
test.after(async () => { await new Promise((r) => server.close(r)); await pool.end(); });

test('ข้อมูลฉายาล้มบอส: id ไม่ซ้ำ ≤ 32 ตัว · ชื่ออังกฤษล้วน · style รู้จักในหน้าเว็บ', () => {
  const B = require('../config/bossTitles');
  const ids = B.TITLES.map((t) => t.id);
  assert.strictEqual(new Set(ids).size, ids.length);
  const js = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'titles.js'), 'utf8');
  for (const t of B.TITLES) {
    assert.ok(t.id.length <= 32, t.id);
    assert.match(t.name, /^[A-Za-z0-9 ]+$/, t.name);
    assert.ok(['boss', 'frost'].includes(t.style));
    assert.ok(js.includes(`${t.style}: '`), `ICON_OF ต้องมี ${t.style}`);
  }
  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'titles.css'), 'utf8');
  assert.ok(css.includes('.title-style-boss') && css.includes('.title-style-frost'));
});

test('Boss Challenge: ไม่ผ่าน = ไม่ได้ฉายา · ผ่านจริง (HTTP) → "A1 Boss Breaker" ทันที · ตั้งให้แสดงอัตโนมัติ · แจ้งครั้งเดียว · แชทส่งแค่ name/style', async () => {
  const u = await makeUser();
  await pool.query(`INSERT INTO word_progress (user_id, word_id, level, status)
     SELECT $1, public_id, 'A1', 'known' FROM vocab_senses WHERE cefr = 'A1' ON CONFLICT DO NOTHING`, [u.id]);
  const s1 = await req('POST', '/api/assessments/boss/A1/start', { token: u.token });
  assert.strictEqual(s1.status, 200, JSON.stringify(s1.body));
  const wrong = (await answersFor(s1.body.attemptId)).map((c) => (c + 1) % 4);
  const f = await req('POST', `/api/assessments/${s1.body.attemptId}/submit`, { token: u.token, body: { answers: wrong } });
  assert.strictEqual(f.body.result.passed, false);
  await sleep(300);
  assert.deepStrictEqual(await owned(u.id), [], 'สอบไม่ผ่านต้องไม่ได้ฉายา');
  const bossOnly = (r) => r.body.titles.filter((x) => x.key.startsWith('boss:'));   // v1.39.0 ผู้เล่นทดสอบรู้คำ A1 ครบ → ได้ฉายาประจำโหมดคำศัพท์ด้วย (ตรวจแยก)
  assert.deepStrictEqual(bossOnly(await req('GET', '/api/titles/unseen', { token: u.token })), []);

  const s2 = await req('POST', '/api/assessments/boss/A1/start', { token: u.token });
  const ok = await req('POST', `/api/assessments/${s2.body.attemptId}/submit`, { token: u.token, body: { answers: await answersFor(s2.body.attemptId) } });
  assert.strictEqual(ok.body.result.passed, true);
  let got = [];
  for (let i = 0; i < 20 && !got.length; i++) { await sleep(100); got = await owned(u.id); }   // hook หลัง submit (ไม่ต้องเปิดหน้าฉายา)
  assert.deepStrictEqual(got, ['path-a1']);
  const t = await titleOf(u);
  assert.strictEqual(t.current.name, 'A1 Boss Breaker');
  assert.strictEqual(t.current.style, 'boss');
  assert.ok(t.items.some((x) => x.key === 'boss:path-a1'));
  assert.ok(Array.isArray(t.bossNext) && t.bossNext.length > 0 && t.bossNext.every((x) => x.how));
  const un = bossOnly(await req('GET', '/api/titles/unseen', { token: u.token }));
  assert.deepStrictEqual(un.map((x) => x.name), ['A1 Boss Breaker']);
  assert.deepStrictEqual((await req('GET', '/api/titles/unseen', { token: u.token })).body.titles, [], 'แจ้งครั้งเดียว');
  const msg = await say(u, 'ล้มบอสแล้ว');
  assert.deepStrictEqual(msg.user.title, { name: 'A1 Boss Breaker', style: 'boss' });
  assert.ok(!/email|role|gmail/i.test(JSON.stringify(msg.user)));
  // ผ่านทุกระดับ → Path Conqueror
  for (const lv of ['A2', 'B1', 'B2', 'C1', 'C2']) await pool.query("INSERT INTO assessments (user_id, kind, ref, questions, status, passed) VALUES ($1, 'boss', $2, '[]', 'completed', TRUE)", [u.id, lv]);
  await titleOf(u);
  assert.ok((await owned(u.id)).includes('path-all'));
});

test('Frost Giant: นับวันที่ชนะจริง (xmas_wins kind boss) 1 / 7 / 20 · ชนะ advent ไม่นับ', async () => {
  const u = await makeUser();
  const X = require('../config/christmas');
  await pool.query("INSERT INTO xmas_wins (user_id, event_id, kind, ref, tokens) VALUES ($1, $2, 'advent', '1', 1), ($1, $2, 'advent', '2', 1)", [u.id, X.EVENT_ID]);
  await titleOf(u);
  assert.deepStrictEqual(await owned(u.id), []);
  for (let d = 1; d <= 7; d++) await pool.query("INSERT INTO xmas_wins (user_id, event_id, kind, ref, tokens) VALUES ($1, $2, 'boss', $3, 1)", [u.id, X.EVENT_ID, String(d)]);
  await titleOf(u);
  assert.deepStrictEqual(await owned(u.id), ['frost-1', 'frost-7']);
  const t = await titleOf(u);
  assert.strictEqual(t.current.name, 'Frost Giant Hunter', 'ได้พร้อมกันหลายอัน → แสดงอันหายากสุด');
  assert.strictEqual(t.current.style, 'frost');
});

test('ผู้พิทักษ์ Ranked: นับเฉพาะชนะ + จบจริง + ไม่ถูกตรวจพบ · ตัวซ้ำนับครั้งเดียว · ชนะ Solari = Sun Challenger', async () => {
  const u = await makeUser();
  await rankedMatch(u.id, 'rowan', { outcome: 'loss' });
  await rankedMatch(u.id, 'velo', { status: 'active' });
  const flagged = await rankedMatch(u.id, 'orin');
  await pool.query("INSERT INTO ranked_integrity_flags (match_id, user_id, fast_correct, answered, action) VALUES ($1, $2, 8, 10, 'withhold')", [flagged, u.id]);
  await rankedMatch(u.id, 'milo');   // NPC ธรรมดา ไม่ใช่ผู้พิทักษ์
  await titleOf(u);
  assert.deepStrictEqual(await owned(u.id), [], 'แพ้ / ยังไม่จบ / ถูกตรวจพบ / NPC ธรรมดา ต้องไม่นับ');
  await rankedMatch(u.id, 'rowan'); await rankedMatch(u.id, 'rowan');
  await titleOf(u);
  assert.deepStrictEqual(await owned(u.id), ['guardian-1']);
  for (const g of ['velo', 'nyx', 'fenriris']) await rankedMatch(u.id, g);
  await titleOf(u);
  assert.deepStrictEqual(await owned(u.id), ['guardian-1', 'guardian-4']);
  await rankedMatch(u.id, 'solari', { type: 'apex' });
  await titleOf(u);
  assert.ok((await owned(u.id)).includes('apex-solari'));
  assert.ok(!(await owned(u.id)).includes('guardian-8'));
});

test('World Raid: นับบอสที่ล้มแล้วและตอบถูกถึงเกณฑ์รางวัลเท่านั้น', async () => {
  const u = await makeUser();
  const min = (await require('../services/raid').getSettings()).minCorrectForReward;
  for (let i = 0; i < 4; i++) await raidKill(u.id, min);
  await raidKill(u.id, Math.max(0, min - 1));        // ไม่ถึงเกณฑ์
  await raidKill(u.id, min + 3, 'active');           // บอสยังไม่ตาย
  await titleOf(u);
  assert.deepStrictEqual(await owned(u.id), []);
  await raidKill(u.id, min + 1, 'defeated');
  await titleOf(u);
  assert.deepStrictEqual(await owned(u.id), ['raid-5']);
  // ล้างบอสทดสอบออก (ไม่ให้ไปเป็น "บอสปัจจุบัน" ของเทสต์ Raid อื่น)
  await pool.query("DELETE FROM raid_contributions WHERE instance_id IN (SELECT id FROM raid_boss_instances WHERE family = 'test')");
  await pool.query("DELETE FROM raid_boss_instances WHERE family = 'test'");
});

test('เลือกฉายาล้มบอส: ยังไม่ได้ = 403 · ไม่มีจริง = 404 · ได้แล้วเลือกได้ · ไม่ทับฉายาที่เลือกเอง · ฉายาไม่ถูกถอดคืน', async () => {
  const u = await makeUser();
  const X = require('../config/christmas');
  const no = await req('POST', '/api/titles/equip', { token: u.token, body: { key: 'boss:frost-1' } });
  assert.strictEqual(no.status, 403);
  assert.strictEqual((await req('POST', '/api/titles/equip', { token: u.token, body: { key: 'boss:nope' } })).status, 404);
  await pool.query("UPDATE users SET exp = 0, title_pref = 'none' WHERE id = $1", [u.id]);
  await pool.query("INSERT INTO xmas_wins (user_id, event_id, kind, ref, tokens) VALUES ($1, $2, 'boss', '1', 1)", [u.id, X.EVENT_ID]);
  let t = await titleOf(u);
  assert.strictEqual(t.current, null, 'ผู้เล่นเลือก "ไม่แสดง" ไว้ → ไม่ถูกเปลี่ยน');
  const eq = await req('POST', '/api/titles/equip', { token: u.token, body: { key: 'boss:frost-1' } });
  assert.strictEqual(eq.status, 200, JSON.stringify(eq.body));
  t = await titleOf(u);
  assert.strictEqual(t.selected, 'boss:frost-1');
  assert.deepStrictEqual((await req('GET', '/api/titles/unseen', { token: u.token })).body.titles, [], 'เลือกใช้เองแล้ว ไม่แจ้งซ้ำ');
  assert.strictEqual(t.current.name, 'Frost Breaker');
  await pool.query('DELETE FROM xmas_wins WHERE user_id = $1', [u.id]);   // ข้อมูลต้นทางหาย (เช่น ล้างกิจกรรม) — ฉายาที่ได้แล้วยังอยู่
  t = await titleOf(u);
  assert.strictEqual(t.current.name, 'Frost Breaker');
});

test('หน้าเว็บ: แจ้งฉายาใหม่ผ่าน /api/titles/unseen · ข้อความผ่าน toast (textContent) · ป้ายใช้ esc', () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'titles.js'), 'utf8');
  assert.ok(js.includes("App().api('/titles/unseen')"));
  assert.ok(/bossNext[\s\S]*esc\(t\.how\)/.test(js));
});
