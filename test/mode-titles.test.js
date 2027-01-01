/*
  v1.39.0 ฉายาประจำโหมด — ฐานข้อมูลจริง + HTTP จริง (ส่วนหัวคัดลอกจาก boss-titles.test.js)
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

const M = require('../config/modeTitles');
const MTS = require('../services/modeTitles');
const owned = async (uid) => (await pool.query('SELECT title_id FROM user_mode_titles WHERE user_id = $1 ORDER BY title_id', [uid])).rows.map((r) => r.title_id);
const titleOf = async (u) => (await req('GET', '/api/titles', { token: u.token })).body;
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));

test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { await new Promise((r) => server.close(r)); await pool.end(); });

test('ข้อมูลฉายาประจำโหมด: 19 โหมด × 5 ขั้น (v1.41.0 + จุดพักใจ · v1.42.0 + แพลทินัม/เพชร) · ฉายาลับ 12 · ฉายาท้าทาย 19 · id ไม่ซ้ำ ≤ 32 · ชื่ออังกฤษล้วน ไม่ซ้ำ · เกณฑ์เพิ่มขึ้น · ทุกโหมดมีตัวชี้วัดจริง · หน้าเว็บรู้จักทุกแบบ', () => {
  assert.strictEqual(Object.keys(M.MODES).length, 19);
  assert.strictEqual(M.TITLES.filter((t) => !t.secret && !t.feat).length, 95);
  assert.strictEqual(M.SECRETS.length, 12);
  assert.strictEqual(M.FEATS.length, 19);
  // ฉายาที่ปล่อยแล้วต้องอยู่ครบ ชื่อ/เกณฑ์/ตัวชี้วัดเดิม (ห้ามเปลี่ยนเงื่อนไข)
  const OLD = { 'vocab-3': ['Lexicon Master', 'vocab_known', 2000], 'calm-3': ['Zen Master', 'calm_level', 30], 'phrases-3': ['Phrase Virtuoso', 'phrases_known', 160], 'picquest-3': ['Picture Master', 'picquest_scenes', 8],
    'secret-wanderer': ['Grand Wanderer', 'modes_covered', 18], 'secret-polymath': ['The Polymath', 'gold_modes', 5], 'secret-eternal': ['Eternal Flame', 'streak_best', 365] };
  for (const [id, [name, metric, n]] of Object.entries(OLD)) assert.deepStrictEqual([M.BY_ID[id].name, M.BY_ID[id].metric, M.BY_ID[id].n], [name, metric, n], id);
  for (const mode of Object.keys(M.MODES)) for (let i = 1; i <= 5; i += 1) assert.ok(M.BY_ID[`${mode}-${i}`], `${mode}-${i}`);
  const ids = M.TITLES.map((t) => t.id); const names = M.TITLES.map((t) => t.name);
  assert.strictEqual(new Set(ids).size, ids.length);
  assert.strictEqual(new Set(names).size, names.length);
  const js = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'titles.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'titles.css'), 'utf8');
  for (const t of M.TITLES) {
    assert.ok(t.id.length <= 32); assert.match(t.name, /^[A-Za-z0-9 ]+$/, t.name);
    assert.ok(js.includes(`${t.style}: '`) && css.includes(`.title-style-${t.style}`), t.style);
  }
  for (const [mode, m] of Object.entries(M.MODES)) {
    assert.ok(typeof MTS.METRICS[m.metric] === 'function', mode);
    assert.ok(m.tiers[0][0] < m.tiers[1][0] && m.tiers[1][0] < m.tiers[2][0], mode);
    const ts = M.TITLES.filter((t) => t.mode === mode);
    for (let i = 1; i < ts.length; i += 1) if (ts[i].metric === ts[i - 1].metric) assert.ok(ts[i].n > ts[i - 1].n, ts[i].id);   // ตัวชี้วัดเดียวกัน = เกณฑ์ต้องสูงขึ้น
    for (const t of ts) assert.ok(typeof MTS.METRICS[t.metric] === 'function', t.id);
  }
  for (const t of [...M.FEATS, ...M.SECRETS]) for (const k of (t.feat ? t.reqs.map((r) => r.metric) : [t.metric])) assert.ok(typeof MTS.METRICS[k] === 'function', `${t.id}:${k}`);
  for (const t of M.FEATS) { assert.ok(t.reqs.length >= 1 && t.how && t.reqs.every((r) => r.n > 0 && r.label)); assert.match(t.id, /^feat-[a-z0-9]+$/); }
  // ไม่ซ้ำกับโหมดที่มีฉายาของตัวเองอยู่แล้ว
  for (const x of ['ranked', 'raid', 'ipa', 'boss']) assert.ok(!M.MODES[x]);
});

test('ตัวชี้วัดนับเฉพาะผลจริง: คำที่จำได้ (ไม่นับกำลังเรียน) · แกรมม่าตอบถูก · อ่านผ่าน 60% · คะแนน Endless สูงสุด · ฉาก Picture Quest ที่ครบ · Streak สูงสุด', async () => {
  const u = await makeUser();
  await pool.query(`INSERT INTO word_progress (user_id, word_id, level, status) SELECT $1, 'wt-k' || g, 'A1', 'known' FROM generate_series(1, 100) g`, [u.id]);
  await pool.query(`INSERT INTO word_progress (user_id, word_id, level, status) SELECT $1, 'wt-l' || g, 'A1', 'learning' FROM generate_series(1, 50) g`, [u.id]);
  await pool.query(`INSERT INTO grammar_attempts (user_id, item_id, topic_id, cefr, qtype, correct) SELECT $1, 'i' || g, 't', 'A1', 'mc', g <= 99 FROM generate_series(1, 120) g`, [u.id]);
  await pool.query(`INSERT INTO graded_progress (user_id, text_id, mode, best_score, total) VALUES ($1, 'a', 'reading', 6, 10), ($1, 'a', 'listening', 10, 10), ($1, 'b', 'reading', 5, 10), ($1, 'c', 'listening', 9, 10), ($1, 'd', 'reading', 7, 10)`, [u.id]);
  await pool.query("INSERT INTO endless_runs (user_id, status, score) VALUES ($1, 'over', 12), ($1, 'over', 21), ($1, 'active', 3)", [u.id]);
  await pool.query("INSERT INTO picture_quest_progress (user_id, scene_id, completed_at) VALUES ($1, 'kitchen', NOW()), ($1, 'garden', NULL)", [u.id]);
  await pool.query('INSERT INTO user_streaks (user_id, best) VALUES ($1, 7) ON CONFLICT (user_id) DO UPDATE SET best = 7', [u.id]);
  const s = await MTS.stats(u.id);
  assert.strictEqual(s.vocab_known, 100);
  assert.strictEqual(s.grammar_correct, 99);
  assert.strictEqual(s.graded_passed, 3, 'a (นับครั้งเดียว) c d · b ได้ 50% ไม่นับ');
  assert.strictEqual(s.endless_best, 21);
  assert.strictEqual(s.picquest_scenes, 1);
  assert.strictEqual(s.streak_best, 7);
  await titleOf(u);
  assert.deepStrictEqual(await owned(u.id), ['endless-1', 'graded-1', 'picquest-1', 'streak-1', 'vocab-1'], 'แกรมม่า 99 ยังไม่ถึง 100');
  await pool.query("INSERT INTO grammar_attempts (user_id, item_id, topic_id, cefr, qtype, correct) VALUES ($1, 'x', 't', 'A1', 'mc', TRUE)", [u.id]);
  await titleOf(u);
  assert.ok((await owned(u.id)).includes('grammar-1'));
});

test('Word Tiles: นับเฉพาะเกมที่ชนะจริง (วางคำ ≥ 3 ตา) · ได้ฉายาทันทีที่เปิดรายการ', async () => {
  const a = await makeUser(); const b = await makeUser();
  await pool.query("INSERT INTO friendships (requester_id, addressee_id, status) VALUES ($1, $2, 'accepted')", [a.id, b.id]);
  const play = async (plays) => {
    const g = (await req('POST', '/api/wordtiles/friend', { token: a.token })).body;
    await req('POST', '/api/wordtiles/join', { token: b.token, body: { code: g.code } });
    await pool.query('UPDATE wt_players SET plays = $2 WHERE game_id = $1', [g.id, plays]);
    await req('POST', `/api/wordtiles/games/${g.id}/resign`, { token: b.token });
  };
  await play(1);
  assert.strictEqual((await MTS.stats(a.id, ['wordtiles'])).wordtiles_wins, 0, 'ชนะเพราะอีกฝ่ายยอมแพ้ตั้งแต่ต้น ไม่นับ');
  await play(3);
  assert.strictEqual((await MTS.stats(a.id, ['wordtiles'])).wordtiles_wins, 1);
  const t = await titleOf(a);
  assert.ok(t.items.some((x) => x.key === 'mode:wordtiles-1' && x.name === 'Tile Starter'));
  assert.ok(!(await owned(b.id)).includes('wordtiles-1'));
});

test('ได้ครั้งแรก → ตั้งแสดงให้อัตโนมัติ (ขั้นสูงสุด) · แจ้งครั้งเดียว · เลือกที่ยังไม่ได้ = 403 · ไม่มีจริง = 404 · ไม่ทับที่ผู้เล่นเลือกเอง · แชทส่งแค่ name/style', async () => {
  const u = await makeUser();
  await pool.query(`INSERT INTO word_progress (user_id, word_id, level, status) SELECT $1, 'wm' || g, 'A1', 'known' FROM generate_series(1, 500) g`, [u.id]);
  let t = await titleOf(u);
  assert.deepStrictEqual(await owned(u.id), ['vocab-1', 'vocab-2']);
  assert.deepStrictEqual(t.current, { name: 'Word Keeper', style: 'mode2', kind: 'mode' });
  assert.ok(t.modeNext.length > 0 && t.modeNext.every((x) => x.how && x.n > x.value));
  assert.strictEqual(t.modeNext.find((x) => x.name === 'Lexicon Master').value, 500);
  const un = (await req('GET', '/api/titles/unseen', { token: u.token })).body.titles;
  assert.deepStrictEqual(un.map((x) => x.name).sort(), ['Word Keeper', 'Word Seeker']);
  assert.deepStrictEqual((await req('GET', '/api/titles/unseen', { token: u.token })).body.titles, [], 'แจ้งครั้งเดียว');
  assert.strictEqual((await req('POST', '/api/titles/equip', { token: u.token, body: { key: 'mode:vocab-3' } })).status, 403);
  assert.strictEqual((await req('POST', '/api/titles/equip', { token: u.token, body: { key: 'mode:nope-1' } })).status, 404);
  assert.strictEqual((await req('POST', '/api/titles/equip', { token: u.token, body: { key: 'mode:vocab-1' } })).status, 200);
  t = await titleOf(u);
  assert.strictEqual(t.selected, 'mode:vocab-1');
  const msg = (await req('POST', '/api/world-chat', { token: u.token, body: { body: 'mode title test', cid: `mt${Date.now()}` } })).body.message;
  assert.deepStrictEqual(msg.user.title, { name: 'Word Seeker', style: 'mode1' });
  assert.ok(!/email|role|gmail/i.test(JSON.stringify(msg.user)));
  // ผู้เล่นตั้ง "ไม่แสดง" → ได้ฉายาโหมดใหม่ก็ไม่เปลี่ยน
  const v = await makeUser();
  await req('POST', '/api/titles/equip', { token: v.token, body: { key: 'none' } });
  await pool.query("INSERT INTO endless_runs (user_id, status, score) VALUES ($1, 'over', 25)", [v.id]);
  t = await titleOf(v);
  assert.strictEqual(t.current, null);
  assert.ok(t.items.some((x) => x.key === 'mode:endless-1'));
});

test('ห้องแข่งคำศัพท์: ตัวนับชนะ (bump) → ฉายาเมื่อ sync · ฉายาที่ได้แล้วไม่ถูกถอด', async () => {
  const u = await makeUser();
  await MTS.bump(u.id, 'battle_wins');
  assert.deepStrictEqual((await MTS.sync(u.id, ['battle'])).map((x) => x.id), ['battle-1']);
  await pool.query('DELETE FROM user_mode_stats WHERE user_id = $1', [u.id]);
  await titleOf(u);
  assert.ok((await owned(u.id)).includes('battle-1'));
});

test('ฉายาลับ: ก่อนได้เห็นแค่ ??? (ไม่มีชื่อ/เงื่อนไข/คำใบ้ในข้อมูลที่ส่ง) · เลือกไม่ได้ (403)', async () => {
  const u = await makeUser();
  const r = await req('GET', '/api/titles', { token: u.token });
  assert.strictEqual(r.body.secrets.length, 12);
  assert.ok(r.body.secrets.every((x) => JSON.stringify(x) === '{"owned":false}'), 'ส่งแค่สถานะล็อก');
  for (const t of M.SECRETS) { assert.ok(!r.raw.includes(t.name), t.name); assert.ok(!r.raw.includes(t.how), t.how); }
  assert.strictEqual((await req('POST', '/api/titles/equip', { token: u.token, body: { key: 'mode:secret-titan' } })).status, 403);
  for (const t of M.SECRETS) { assert.match(t.name, /^[A-Za-z ]+$/); assert.ok(MTS.METRICS[t.metric], t.metric); assert.ok(!('hint' in t), 'ไม่มีคำใบ้'); }
});

test('ฉายาลับ: Unbreakable (Endless 200) → แจ้งแบบฉายาลับ · ตั้งแสดงก่อนฉายาโหมดที่ได้พร้อมกัน · 199 ยังไม่ได้', async () => {
  const u = await makeUser();
  await pool.query("INSERT INTO endless_runs (user_id, status, score) VALUES ($1, 'over', 199)", [u.id]);
  await titleOf(u);
  assert.ok(!(await owned(u.id)).includes('secret-unbreakable'));
  const v = await makeUser();
  await pool.query("INSERT INTO endless_runs (user_id, status, score) VALUES ($1, 'over', 200)", [v.id]);
  const un = (await req('GET', '/api/titles/unseen', { token: v.token })).body.titles;
  assert.deepStrictEqual(un.find((x) => x.secret), { key: 'mode:secret-unbreakable', name: 'Unbreakable', style: 'secret', how: M.BY_ID['secret-unbreakable'].how, secret: true });
  const t = await titleOf(v);
  assert.deepStrictEqual(t.current, { name: 'Unbreakable', style: 'secret', kind: 'mode' });
  const s = t.secrets.find((x) => x.owned);
  assert.deepStrictEqual([s.name, s.how], ['Unbreakable', M.BY_ID['secret-unbreakable'].how]);
  assert.strictEqual(t.items.find((x) => x.key === 'mode:secret-unbreakable').source, 'ฉายาลับ');
});

test('ฉายาลับ: เงื่อนไขยากนับจากผลจริงเท่านั้น — สอบจำลอง 100 เต็ม (TGAT1/A-Level) · ตาเดียว 90+ · ชนะ Atlas ห่าง 100+ · ทองครบ 5 โหมด', async () => {
  const u = await makeUser();
  // สอบจำลอง Q-R ได้ 100 ไม่นับ · ฝึก (practice) ไม่นับ · สอบจำลอง TGAT1 99.5 ไม่นับ
  await pool.query(`INSERT INTO tcas_sessions (user_id, exam, set_id, mode, item_ids, finished_at, score) VALUES
    ($1, 'qrtgat', 'QR-S1', 'mock', '{}', NOW(), 100), ($1, 'tgat1', 'TG1-S1', 'practice', '{}', NOW(), 100), ($1, 'tgat1', 'TG1-S2', 'mock', '{}', NOW(), 99.5)`, [u.id]);
  assert.strictEqual(await MTS.METRICS.tcas_perfect(u.id), 0);
  await pool.query("INSERT INTO tcas_sessions (user_id, exam, set_id, mode, item_ids, finished_at, score) VALUES ($1, 'alevel', 'AL-S1', 'mock', '{}', NOW(), 100)", [u.id]);
  assert.strictEqual(await MTS.METRICS.tcas_perfect(u.id), 1);
  // Word Tiles: เกมกับ Atlas ที่ชนะห่าง 120 (วางคำ ≥ 3 ตา) + ตาเดียว 95 คะแนน
  const g = (await req('POST', '/api/wordtiles/bot', { token: u.token, body: { level: 'hard' } })).body;
  await pool.query("INSERT INTO wt_moves (game_id, turn_no, slot, kind, tiles, words, score) VALUES ($1, 90, 0, 'play', '[]', '[]', 95), ($1, 91, 1, 'play', '[]', '[]', 120)", [g.id]);
  await pool.query('UPDATE wt_players SET score = CASE slot WHEN 0 THEN 300 ELSE 180 END, plays = 5 WHERE game_id = $1', [g.id]);
  assert.strictEqual(await MTS.METRICS.wt_titan_margin(u.id), 0, 'ยังไม่จบเกม');
  await pool.query("UPDATE wt_games SET status = 'finished', winner_slot = 0, end_reason = 'out' WHERE id = $1", [g.id]);
  assert.strictEqual(await MTS.METRICS.wt_titan_margin(u.id), 120);
  assert.strictEqual(await MTS.METRICS.wt_best_play(u.id), 95, 'นับเฉพาะตาของผู้เล่นเอง (ของบอท 120 ไม่นับ)');
  // ทองครบ 5 โหมด (นับจากฉายาที่ได้ไว้)
  await pool.query(`INSERT INTO user_mode_titles (user_id, title_id) SELECT $1, x FROM unnest(ARRAY['endless-3','picquest-3','streak-3','tcas-3']) x`, [u.id]);
  await titleOf(u);
  let o = await owned(u.id);
  assert.ok(o.includes('secret-flawless') && o.includes('secret-titan') && o.includes('secret-virtuoso'));
  assert.ok(!o.includes('secret-polymath'), 'ทอง 4 โหมดยังไม่พอ');
  await pool.query("INSERT INTO user_mode_titles (user_id, title_id) VALUES ($1, 'crossword-3')", [u.id]);
  await titleOf(u);
  o = await owned(u.id);
  assert.ok(o.includes('secret-polymath'));
  assert.ok(!o.includes('secret-wanderer'));
});

// ------------------------------ v1.42.0 (แพตช์เดิม) ขั้น 4–5 · ฉายาท้าทาย · ฉายาลับใหม่ ------------------------------
test('ขั้น 4–5 ที่วัดความแม่น: วลีจำระยะยาว (≥21 วัน) · เรื่องสั้นผ่านทั้งอ่าน+ฟัง · Picture Quest รอบไม่ใช้คำใบ้/ไม่แตะผิด · ปลาครบทุกชนิด (ขยะไม่นับ)', async () => {
  const u = await makeUser();
  await pool.query(`INSERT INTO phrase_progress (user_id, bank, item_id, set_id, status, srs_interval) SELECT $1, 'collocations', 'p' || g, 's1', 'known', CASE WHEN g <= 60 THEN 21 ELSE 20 END FROM generate_series(1, 70) g`, [u.id]);
  assert.strictEqual(await MTS.METRICS.phrases_mature(u.id), 60);
  await pool.query(`INSERT INTO graded_progress (user_id, text_id, mode, best_score, total) VALUES ($1, 'a', 'reading', 10, 10), ($1, 'a', 'listening', 10, 10),
    ($1, 'b', 'reading', 6, 10), ($1, 'b', 'listening', 9, 10), ($1, 'c', 'reading', 10, 10), ($1, 'c', 'listening', 5, 10), ($1, 'd', 'reading', 10, 10)`, [u.id]);
  assert.strictEqual(await MTS.METRICS.graded_both(u.id), 2, 'a b ผ่านทั้งสองโหมด · c ฟังไม่ผ่าน · d ไม่มีโหมดฟัง');
  assert.strictEqual(await MTS.METRICS.graded_perfect_both(u.id), 1, 'เต็มทั้งสองโหมด = a เท่านั้น');
  await pool.query(`INSERT INTO picture_quest_progress (user_id, scene_id, hinted, wrong, run_done_at, completed_at) VALUES
    ($1, 'kitchen', '[]', 0, NOW(), NOW()), ($1, 'garden', '["x"]', 0, NOW(), NOW()), ($1, 'office', '[]', 2, NOW(), NOW()), ($1, 'bedroom', '[]', 0, NULL, NOW())`, [u.id]);
  assert.strictEqual(await MTS.METRICS.picquest_perfect(u.id), 1, 'ใช้คำใบ้/แตะผิด/ยังไม่จบรอบ ไม่นับ');
  const FISH = require('../config/calmFish');
  const real = FISH.FISH.filter((f) => f.rarity !== 'junk').map((f) => f.id);
  await pool.query('INSERT INTO calm_fish (user_id, fish_id, count) SELECT $1, x, 1 FROM unnest($2::text[]) x', [u.id, [...real.slice(0, 13), ...FISH.JUNK_IDS]]);
  assert.strictEqual(await MTS.METRICS.calm_fish_species(u.id), 13);
  await titleOf(u);
  assert.ok(!(await owned(u.id)).includes('calm-4'), 'ขาด 1 ชนิด (ขยะไม่นับแทน)');
  await pool.query('INSERT INTO calm_fish (user_id, fish_id, count) VALUES ($1, $2, 1)', [u.id, real[13]]);
  await pool.query("INSERT INTO calm_crops (user_id, crop_id, count) SELECT $1, x, 1 FROM unnest(ARRAY['lettuce','carrot','tomato','chili','corn','pumpkin','strawberry']) x", [u.id]);
  const t = await titleOf(u);
  let o = await owned(u.id);
  assert.ok(o.includes('calm-4') && !o.includes('calm-5'), 'ปลาครบ 14 · ผัก 7/8');
  assert.strictEqual(t.items.find((x) => x.key === 'mode:calm-4').source, 'ฉายาประจำโหมด · จุดพักใจ · ขั้นแพลทินัม');
  assert.ok(!o.includes('calm-1'), 'ขั้น 4 วัดคนละอย่างกับเลเวล — ไม่ได้ขั้น 1 พ่วงมา');
  await pool.query("INSERT INTO calm_crops (user_id, crop_id, count) VALUES ($1, 'morning_glory', 1)", [u.id]);
  await titleOf(u); o = await owned(u.id);
  assert.ok(o.includes('calm-5'));
});

test('ฉายาท้าทาย: ต้องครบทุกเงื่อนไข · ความแม่นยำ · ทำในวันเดียว (เวลาไทย) · เห็นความคืบหน้าทุกข้อก่อนได้ · ไม่นับเป็น "โหมด" ของฉายาลับเดิม', async () => {
  const u = await makeUser();
  // Sharpshooter: 300 ข้อ แม่น 89% → ยังไม่ได้
  await pool.query(`INSERT INTO grammar_attempts (user_id, item_id, topic_id, cefr, qtype, correct, created_at) SELECT $1, 'g' || g, 't', 'A1', 'mc', g > 33, NOW() - INTERVAL '3 days' FROM generate_series(1, 300) g`, [u.id]);
  assert.strictEqual(await MTS.METRICS.grammar_acc(u.id), 89);
  let t = await titleOf(u);
  let f = t.feats.find((x) => x.name === 'Sharpshooter');
  assert.deepStrictEqual(f.reqs.map((r) => [r.value, r.n, r.done]), [[300, 300, true], [89, 90, false]]);
  assert.strictEqual(f.owned, false);
  assert.ok(!(await owned(u.id)).includes('feat-sharpshooter'));
  await pool.query(`INSERT INTO grammar_attempts (user_id, item_id, topic_id, cefr, qtype, correct, created_at) SELECT $1, 'h' || g, 't', 'A1', 'mc', TRUE, NOW() - INTERVAL '3 days' FROM generate_series(1, 30) g`, [u.id]);
  t = await titleOf(u);
  assert.ok((await owned(u.id)).includes('feat-sharpshooter'), '297/330 = 90%');
  assert.strictEqual(t.items.find((x) => x.key === 'mode:feat-sharpshooter').source, 'ฉายาท้าทาย');
  // Marathon Mind: 297 ข้อถูกในวันเดียว (ใส่ไว้วันเดียวกันทั้งหมด) → ได้ · ผู้เล่นอีกคนกระจาย 2 วัน วันละ 100 → ไม่ได้
  assert.ok((await owned(u.id)).includes('feat-marathon'));
  const v = await makeUser();
  await pool.query(`INSERT INTO grammar_attempts (user_id, item_id, topic_id, cefr, qtype, correct, created_at) SELECT $1, 'g' || g, 't', 'A1', 'mc', TRUE,
    TIMESTAMPTZ '2026-12-20 16:30:00+00' + (CASE WHEN g <= 100 THEN INTERVAL '0' ELSE INTERVAL '1 hour' END) FROM generate_series(1, 200) g`, [v.id]);
  assert.strictEqual(await MTS.METRICS.grammar_day_best(v.id), 100, '16:30 UTC = 23:30 ไทย · 17:30 UTC = 00:30 วันถัดไป (เวลาไทย) → คนละวัน');
  // All Rounder: 5 โหมดในวันเดียว
  const w = await makeUser(); const D = "TIMESTAMPTZ '2026-12-21 03:00:00+00'";
  await pool.query(`INSERT INTO grammar_attempts (user_id, item_id, topic_id, cefr, qtype, correct, created_at) VALUES ($1, 'x', 't', 'A1', 'mc', TRUE, ${D})`, [w.id]);
  await pool.query(`INSERT INTO word_progress (user_id, word_id, level, status, last_reviewed) VALUES ($1, 'w1', 'A1', 'known', ${D})`, [w.id]);
  await pool.query(`INSERT INTO endless_runs (user_id, status, score, answered, started_at) VALUES ($1, 'over', 3, 5, ${D})`, [w.id]);
  await pool.query(`INSERT INTO work_progress (user_id, item_id, correct, wrong, streak, last_at) VALUES ($1, 'EML-1', 1, 0, 1, ${D})`, [w.id]);
  await pool.query(`INSERT INTO calm_fish (user_id, fish_id, count, last_at) VALUES ($1, 'old_boot', 1, ${D} - INTERVAL '2 days')`, [w.id]);
  assert.strictEqual(await MTS.METRICS.modes_one_day(w.id), 4);
  t = await titleOf(w);
  assert.ok(!(await owned(w.id)).includes('feat-allrounder'));
  assert.deepStrictEqual(t.feats.find((x) => x.name === 'All Rounder').reqs[0], { label: 'โหมดต่างกันที่เล่นในวันเดียว', n: 5, value: 4, done: false });
  await pool.query(`INSERT INTO grammar_writings (user_id, prompt_id, text, feedback, passed, created_at) VALUES ($1, 'p1', 'text', '{}', TRUE, ${D})`, [w.id]);
  await titleOf(w);
  assert.ok((await owned(w.id)).includes('feat-allrounder'));
  // ฉายาท้าทายไม่นับเป็น "โหมด" ใน Grand Wanderer / ไม่นับเป็นทองใน The Polymath
  assert.strictEqual(await MTS.METRICS.modes_covered(w.id), (await pool.query("SELECT COUNT(DISTINCT split_part(title_id, '-', 1))::int n FROM user_mode_titles WHERE user_id = $1 AND title_id NOT LIKE 'feat-%' AND title_id NOT LIKE 'secret-%'", [w.id])).rows[0].n);
  assert.ok(t.feats.length === 19 && t.feats.every((x) => x.name && x.reqs.length && x.reqs.every((r) => r.label && r.n > 0)));
  // แชท/โปรไฟล์ได้แค่ name/style
  await req('POST', '/api/titles/equip', { token: w.token, body: { key: 'mode:feat-allrounder' } });
  const msg = (await req('POST', '/api/world-chat', { token: w.token, body: { body: 'feat title test', cid: `ft${Date.now()}` } })).body.message;
  assert.deepStrictEqual(msg.user.title, { name: 'All Rounder', style: 'feat' });
});

test('ฉายาท้าทาย/ฉายาลับใหม่: TOEIC สมดุล (ชุดเดียวกัน) · Diamond Trio → Ascended (ลับ) · เลือกฉายาลับที่ยังไม่ได้ = 403 ไม่บอกเงื่อนไข', async () => {
  const u = await makeUser();
  const R = (l, r) => JSON.stringify({ total: l + r, listening: { score: l }, reading: { score: r } });
  await pool.query("INSERT INTO toeic_full_tests (user_id, status, result, finished_at) VALUES ($1, 'finished', $2, NOW()), ($1, 'finished', $3, NOW()), ($1, 'active', $4, NULL)",
    [u.id, R(450, 300), R(300, 450), R(495, 495)]);
  assert.strictEqual(await MTS.METRICS.toeic_balanced(u.id), 300, 'L/R สูงคนละชุด ไม่รวมกัน · ชุดที่ยังไม่จบไม่นับ');
  assert.strictEqual(await MTS.METRICS.toeic_full_best(u.id), 750);
  const lk = await req('POST', '/api/titles/equip', { token: u.token, body: { key: 'mode:secret-ascended' } });
  assert.strictEqual(lk.status, 403);
  assert.ok(!lk.raw.includes(M.BY_ID['secret-ascended'].how) && !lk.raw.includes('เพชร'), 'ไม่หลุดเงื่อนไขฉายาลับ');
  // ขั้นเพชร 3 โหมด → Diamond Trio · 10 โหมด → Ascended
  await pool.query("INSERT INTO user_mode_titles (user_id, title_id) SELECT $1, x || '-5' FROM unnest(ARRAY['vocab','grammar','writing']) x", [u.id]);
  let t = await titleOf(u);
  let o = await owned(u.id);
  assert.ok(o.includes('feat-diamondtrio') && !o.includes('secret-ascended'));
  assert.deepStrictEqual(t.current, { name: 'Diamond Trio', style: 'feat', kind: 'mode' }, 'ได้ครั้งแรก → ตั้งแสดงขั้นสูงสุดที่เพิ่งได้');
  await pool.query("INSERT INTO user_mode_titles (user_id, title_id) SELECT $1, x || '-5' FROM unnest(ARRAY['phrases','speak','graded','work','themes','atlas','c2']) x", [u.id]);
  t = await titleOf(u); o = await owned(u.id);
  assert.ok(o.includes('secret-ascended'));
  assert.ok(t.secrets.some((x) => x.owned && x.name === 'Ascended'));
});
