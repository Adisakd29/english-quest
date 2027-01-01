/*
  v1.37.0 Ranked Season 2 "Across the Wild"
  แจ้งก่อนซีซันจบ · รางวัลเฉพาะซีซัน (ฉายาอังกฤษ/กรอบ) · ตรวจความโปร่งใสก่อนแจกรางวัล · หน้าสรุปซีซัน
  Wild Trail (ความคืบหน้าจากแมตช์จริง · รับได้ครั้งเดียว · ครบได้กรอบ) · ข้อ Collocations/Phrasal ใน Ranked ตั้งแต่ S2 · แอดมินตั้งวันจบ
*/
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');

process.env.RANKED_MIN_HUMAN_MS = '0';   // เล่นแบบสคริปต์ได้ (เปิดเกณฑ์ใหม่ตอนทดสอบการตรวจก่อนปิดซีซัน)
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL
  || 'postgresql://postgres:postgres@localhost:5432/eq_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-phase0';

const pool = require('../config/db');
const { createApp } = require('../app');
const seasons = require('../services/ranked/seasons');
const leagues = require('../config/leagues');

let server; let base;
function req(method, path, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const r = http.request(base + path, { method, headers }, (res) => {
      let buf = ''; res.on('data', (c) => { buf += c; });
      res.on('end', () => resolve({ status: res.statusCode, body: buf ? JSON.parse(buf) : null }));
    });
    r.on('error', reject); if (data) r.write(data); r.end();
  });
}
let seq = 0;
async function makeUser(prefix = 's2') {
  seq += 1;
  const name = `${prefix}${process.pid % 1000}${seq}${Math.floor(Math.random() * 1e5)}`.slice(0, 20);
  const r = await req('POST', '/api/auth/register', { body: { username: name, email: `${name}@gmail.com`, password: 'password123' } });
  assert.ok(r.body && r.body.token, `register ${name}: ${JSON.stringify(r.body)}`);
  const me = await req('GET', '/api/auth/me', { token: r.body.token });
  await req('GET', '/api/ranked/me', { token: r.body.token });
  return { token: r.body.token, id: me.body.user.id, name };
}
async function makeAdmin() {
  const u = await makeUser('s2a');
  await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [u.id]);
  return u;
}
const activeSeason = async () => (await pool.query('SELECT * FROM ranked_seasons WHERE is_active')).rows[0];
async function setProfile(u, fields, mode = 'vocab') {
  const s = await activeSeason();
  await pool.query('INSERT INTO ranked_profiles (user_id, season_id, mode) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [u.id, s.id, mode]);
  const keys = Object.keys(fields);
  await pool.query(`UPDATE ranked_profiles SET ${keys.map((k, i) => `${k} = $${i + 1}`).join(', ')} WHERE user_id = $${keys.length + 1} AND season_id = $${keys.length + 2} AND mode = $${keys.length + 3}`,
    [...keys.map((k) => fields[k]), u.id, s.id, mode]);
}
// เกมจริงผ่าน API มี rate limit 90 คำขอ/นาที (กันยิงรัว) — เทสต์เล่นหลายเกมติดกัน จึงรอแล้วลองใหม่เมื่อโดน 429
async function call(method, path, opts) {
  for (let i = 0; i < 30; i += 1) {
    const r = await req(method, path, opts);
    if (r.status !== 429) return r;
    await new Promise((ok) => setTimeout(ok, 3000));
  }
  throw new Error(`429 ไม่หาย: ${path}`);
}
async function playMatch(u, { allCorrect = true } = {}) {
  const s = (await call('POST', '/api/ranked/matches', { token: u.token, body: { type: 'ranked' } })).body;
  assert.ok(s.matchId, JSON.stringify(s));
  await pool.query(`UPDATE ranked_matches SET npc_plan = (SELECT jsonb_agg(jsonb_set(p, '{correct}', 'false')) FROM jsonb_array_elements(npc_plan) p) WHERE id = $1`, [s.matchId]);
  const { rows } = await pool.query('SELECT questions FROM ranked_matches WHERE id = $1', [s.matchId]);
  let st = s;
  while (st.status === 'active') {
    if (st.phase === 'question') {
      const q = rows[0].questions[st.index];
      const body = q.type === 'spell' ? { questionIndex: st.index, text: allCorrect ? q.answer : 'zzzz' } : { questionIndex: st.index, choiceIndex: allCorrect ? q.correctIndex : (q.correctIndex + 1) % 4 };
      await call('POST', `/api/ranked/matches/${st.matchId}/answer`, { token: u.token, body });
    }
    st = (await call('POST', `/api/ranked/matches/${st.matchId}/next`, { token: u.token })).body;
  }
  assert.strictEqual(st.status, 'finished', JSON.stringify(st).slice(0, 200));
  return s.matchId;
}

test.before(async () => {
  await pool.query('SELECT 1');
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  // ซีซันที่เปิดอยู่ = s2 (ฐานข้อมูลเทสต์อาจผ่านการปิดซีซันจากไฟล์อื่นมาแล้ว — เปลี่ยนชื่อซีซันเก่าเพื่อไม่ให้ slug ชนกัน)
  await pool.query("UPDATE ranked_seasons SET slug = 'old' || id WHERE NOT is_active");
  await pool.query("UPDATE ranked_seasons SET slug = 's2', name = 'Season 2', theme = 'Across the Wild', ends_at = NOW() + INTERVAL '30 days' WHERE is_active");
});
test.after(async () => { await new Promise((r) => server.close(r)); await pool.end(); });

test('ข้อ Collocations / Phrasal Verbs ใน Ranked: เฉพาะ Season 2 ขึ้นไป · Crest Lynx ขึ้นไป (โหมดคำศัพท์) · 4 ตัวเลือก ไม่ใช้วลีหลายความหมาย', async () => {
  const RR = require('../config/rankedRewards');
  assert.deepStrictEqual(['s1', 's2', 's3', 'x'].map(RR.phraseQuestionsOn), [false, true, true, false]);
  const Q = require('../services/ranked/questionBank');
  const pool2 = Q.phrasePool();
  assert.ok(pool2.length >= 140, `pool ${pool2.length}`);
  assert.ok(!pool2.some((x) => x.it.id === 'pv-pick-up-lift' || x.it.id === 'pv-make-up'), 'ไม่ใช้วลีหลายความหมาย');
  const on = await Q.buildMatchQuestions({ cefr: 'B1', tier: 'intermediate', seed: 99, mode: 'vocab', league: 'crest-lynx', phrases: true });
  const off = await Q.buildMatchQuestions({ cefr: 'B1', tier: 'intermediate', seed: 99, mode: 'vocab', league: 'crest-lynx', phrases: false });
  const low = await Q.buildMatchQuestions({ cefr: 'A2', tier: 'beginner', seed: 99, mode: 'vocab', league: 'swift-hare', phrases: true });
  assert.strictEqual(on.length, 10); assert.strictEqual(on.filter((q) => q.type === 'phrase').length, 2);
  assert.strictEqual(off.filter((q) => q.type === 'phrase').length, 0, 'Season 1 ไม่มี');
  assert.strictEqual(low.filter((q) => q.type === 'phrase').length, 0, 'League ต้นไม่มี');
  for (const q of on.filter((x) => x.type === 'phrase')) {
    assert.strictEqual(q.choices.length, 4); assert.strictEqual(new Set(q.choices).size, 4);
    assert.ok(q.correctIndex >= 0 && q.correctIndex < 4);
  }
  // เกมจริงใน S2 ที่ Crest Lynx: มีข้อ phrase · ตอบแล้วบันทึกลง answer_events ด้วย skill ของคลังวลี
  const u = await makeUser('s2q');
  await setProfile(u, { league: 'crest-lynx', division_index: 0, quest_rating: 1320 });
  const s = (await req('POST', '/api/ranked/matches', { token: u.token, body: { type: 'ranked', npcFallback: true } })).body;
  if (s.matchId) {
    const qs = (await pool.query('SELECT questions FROM ranked_matches WHERE id = $1', [s.matchId])).rows[0].questions;
    assert.strictEqual(qs.filter((q) => q.type === 'phrase').length, 2, 'เกม S2 Crest Lynx มีข้อวลี 2 ข้อ');
    const i = qs.findIndex((q) => q.type === 'phrase');
    let st = s;
    while (st.status === 'active' && !(st.phase === 'question' && st.index === i)) {
      if (st.phase === 'question') await req('POST', `/api/ranked/matches/${s.matchId}/answer`, { token: u.token, body: qs[st.index].type === 'spell' ? { questionIndex: st.index, text: qs[st.index].answer } : { questionIndex: st.index, choiceIndex: qs[st.index].correctIndex } });
      st = (await req('POST', `/api/ranked/matches/${s.matchId}/next`, { token: u.token })).body;
    }
    if (st.status === 'active') {
      await req('POST', `/api/ranked/matches/${s.matchId}/answer`, { token: u.token, body: { questionIndex: i, choiceIndex: qs[i].correctIndex } });
      const ev = (await pool.query("SELECT skill, item_id FROM answer_events WHERE user_id = $1 AND source = 'ranked' AND item_id = $2", [u.id, qs[i].ref.phrase])).rows[0];
      assert.ok(ev && ['collocation', 'phrasal'].includes(ev.skill), JSON.stringify(ev));
    }
    await req('POST', `/api/ranked/matches/${s.matchId}/forfeit`, { token: u.token });
  } else {
    assert.ok(s.queue, 'Crest Lynx เข้าคิวผู้เล่นจริง (ทดสอบชุดคำถามโดยตรงด้านบนแล้ว)');
  }
});

test('Wild Trail: ความคืบหน้าจากแมตช์จริง · รับได้เมื่อผ่านจริง ครั้งเดียว (กดพร้อมกันได้ครั้งเดียว) · แมตช์ที่ถูกตรวจพบไม่นับ · ครบ 8 จาก 9 จุดได้กรอบ', async () => {
  const u = await makeUser('s2t');
  let v = (await req('GET', '/api/ranked/trail', { token: u.token })).body;
  assert.ok(v.trail, 'S2 มี Wild Trail');
  assert.strictEqual(v.steps.length, 9);
  assert.deepStrictEqual(v.steps.map((x) => x.region), leagues.LEAGUES.map((l) => l.region), '9 จุด = 9 ดินแดน');
  assert.ok(v.steps.every((x) => x.progress === 0 && !x.done && !x.claimed));
  assert.strictEqual((await req('POST', '/api/ranked/trail/claim', { token: u.token, body: { stepId: 's2-meadow' } })).status, 403, 'ยังไม่ผ่านรับไม่ได้');
  assert.strictEqual((await req('POST', '/api/ranked/trail/claim', { token: u.token, body: { stepId: 'nope' } })).status, 404);
  const ids = [];
  for (let i = 0; i < 5; i += 1) ids.push(await playMatch(u));
  v = (await req('GET', '/api/ranked/trail', { token: u.token })).body;
  const st = Object.fromEntries(v.steps.map((x) => [x.id, x]));
  assert.deepStrictEqual([st['s2-meadow'].progress, st['s2-meadow'].done], [5, true]);
  assert.ok(st['s2-grass'].done, `ตอบถูกติดกัน ≥ 8 (${st['s2-grass'].progress})`);
  assert.strictEqual(st['s2-stream'].progress, 1, 'เล่นวันเดียว = 1 วัน');
  assert.ok(st['s2-fort'].progress >= 1);
  const exp0 = (await pool.query('SELECT exp FROM users WHERE id = $1', [u.id])).rows[0].exp;
  const [a, b] = await Promise.all([1, 2].map(() => req('POST', '/api/ranked/trail/claim', { token: u.token, body: { stepId: 's2-meadow' } })));
  assert.deepStrictEqual([a.status, b.status].sort(), [200, 409], 'กดพร้อมกันได้ครั้งเดียว');
  const exp1 = (await pool.query('SELECT exp FROM users WHERE id = $1', [u.id])).rows[0].exp;
  assert.strictEqual(exp1 - exp0, 40, 'EXP ตาม config ครั้งเดียว');
  assert.strictEqual((await pool.query("SELECT COUNT(*)::int AS n FROM exp_log WHERE user_id = $1 AND reason = 'ranked_trail'", [u.id])).rows[0].n, 1);
  const coinTx = async () => (await pool.query('SELECT COUNT(*)::int AS n FROM coin_transactions WHERE user_id = $1', [u.id])).rows[0].n;
  const coins0 = await coinTx();
  // แมตช์ที่ระบบความโปร่งใสตรวจพบ ไม่นับ
  const s = await activeSeason();
  await pool.query(`INSERT INTO ranked_integrity_flags (match_id, user_id, season_id, mode, fast_correct, answered, action) VALUES ($1, $2, $3, 'vocab', 10, 10, 'reclaimed')`, [ids[0], u.id, s.id]);
  v = (await req('GET', '/api/ranked/trail', { token: u.token })).body;
  assert.strictEqual(v.steps[0].progress, 4, 'แมตช์ที่ถูกตรวจพบไม่นับ');
  assert.strictEqual(v.steps[0].claimed, true, 'ที่รับแล้วยังรับแล้ว');
  // v1.37.1 ครบ 8 จาก 9 จุด → กรอบ Trailblazer S2 (ไม่บังคับจุดเล่นทีม 2v2) · 7 จุดยังไม่ได้
  assert.deepStrictEqual([v.frameAt, v.total], [8, 9]);
  const others = v.steps.map((x) => x.id).filter((x) => !['s2-meadow', 's2-grass', 's2-storm'].includes(x));
  for (const id of others) await pool.query('INSERT INTO ranked_trail_claims (user_id, season_id, step_id, exp) VALUES ($1, $2, $3, 40)', [u.id, s.id, id]);
  v = (await req('GET', '/api/ranked/trail', { token: u.token })).body;
  assert.deepStrictEqual([v.claimed, v.reward.owned], [7, false], '7 จุดยังไม่ได้กรอบ');
  const fin = await req('POST', '/api/ranked/trail/claim', { token: u.token, body: { stepId: 's2-grass' } });
  assert.strictEqual(fin.status, 200, JSON.stringify(fin.body));
  assert.deepStrictEqual(fin.body.frame && fin.body.frame.id, 'frame:trail-s2');
  v = (await req('GET', '/api/ranked/trail', { token: u.token })).body;
  assert.deepStrictEqual([v.claimed, v.reward.owned, v.reward.name], [8, true, 'กรอบ Trailblazer S2']);
  assert.strictEqual(v.steps.find((x) => x.id === 's2-storm').claimed, false, 'ไม่ได้เล่นทีมก็ได้กรอบ');
  assert.strictEqual((await req('POST', '/api/ranked/rewards/equip', { token: u.token, body: { slot: 'frame', rewardId: 'frame:trail-s2' } })).status, 200, 'ใส่กรอบได้');
  assert.strictEqual(await coinTx(), coins0, 'รับรางวัล Trail ไม่ให้เหรียญ');
  // ไม่มีเส้นทางในซีซันที่ไม่มี config
  const other = await makeUser('s2n');
  await pool.query("UPDATE ranked_seasons SET slug = 's2tmp' WHERE is_active");
  assert.strictEqual((await req('GET', '/api/ranked/trail', { token: other.token })).body.trail, null);
  assert.strictEqual((await req('POST', '/api/ranked/trail/claim', { token: other.token, body: { stepId: 's2-meadow' } })).status, 404);
  await pool.query("UPDATE ranked_seasons SET slug = 's2' WHERE is_active");
});

test('แจ้งก่อนซีซันจบ: > 7 วันไม่แจ้ง · ≤ 7 วัน / ≤ 24 ชม. · รางวัลที่จะได้ตามแรงค์สูงสุดตอนนี้ · ยังไม่เล่น = บอกให้เล่น', async () => {
  const u = await makeUser('s2e');
  const fresh = await makeUser('s2f');
  await setProfile(u, { league: 'storm-falcon', division_index: 0, quest_rating: 4000, wins: 4, season_highest_league: 'storm-falcon' });
  await setProfile(u, { league: 'river-otter', division_index: 0, quest_rating: 800, wins: 1, season_highest_league: 'river-otter' }, 'grammar');
  assert.strictEqual((await req('GET', '/api/ranked/me', { token: u.token })).body.seasonEnd, null, 'เหลือ 30 วัน ไม่แจ้ง');
  await pool.query("UPDATE ranked_seasons SET ends_at = NOW() + INTERVAL '3 days' WHERE is_active");
  const n = (await req('GET', '/api/ranked/me', { token: u.token })).body.seasonEnd;
  assert.strictEqual(n.level, '7d'); assert.ok(n.hoursLeft >= 71 && n.hoursLeft <= 72);
  assert.deepStrictEqual(n.next, { slug: 's3', name: 'Season 3', theme: 'Rise of the Aurora' });
  assert.deepStrictEqual(n.rewards.map((r) => r.id).sort(),
    ['frame:storm-falcon', 'frame:wild-s2', 'season-badge:s2:river-otter', 'season-badge:s2:storm-falcon', 'stitle:wild-pathfinder:s2'].sort());
  assert.ok(n.rewards.find((r) => r.id === 'stitle:wild-pathfinder:s2').name === 'Wild Pathfinder');
  const f = (await req('GET', '/api/ranked/me', { token: fresh.token })).body.seasonEnd;
  assert.deepStrictEqual([f.played, f.rewards], [false, []]);
  await pool.query("UPDATE ranked_seasons SET ends_at = NOW() + INTERVAL '10 hours' WHERE is_active");
  assert.strictEqual((await req('GET', '/api/ranked/me', { token: u.token })).body.seasonEnd.level, '24h');
  await pool.query("UPDATE ranked_seasons SET ends_at = NOW() + INTERVAL '30 days' WHERE is_active");
});

test('แอดมิน: ดูซีซัน + ผู้เล่นตามแรงค์สูงสุด · ตั้งวันจบ (ตรวจช่วงเวลา) · ผู้ใช้ทั่วไปทำไม่ได้', async () => {
  const u = await makeUser('s2u');
  assert.strictEqual((await req('GET', '/api/ranked/admin/seasons', { token: u.token })).status, 403);
  assert.strictEqual((await req('PUT', '/api/ranked/admin/season/end', { token: u.token, body: { endsAt: new Date(Date.now() + 86400000).toISOString() } })).status, 403);
  const a = await makeAdmin();
  const login = (await req('POST', '/api/auth/login', { body: { identifier: a.name, password: 'password123' } })).body.token;
  const d = (await req('GET', '/api/ranked/admin/seasons', { token: login })).body;
  const act = d.seasons.find((x) => x.active);
  assert.strictEqual(act.slug, 's2'); assert.strictEqual(d.next.theme, 'Rise of the Aurora');
  assert.strictEqual(act.distribution.length, 2); assert.strictEqual(act.distribution[0].leagues.length, 9);
  const put = (endsAt) => req('PUT', '/api/ranked/admin/season/end', { token: login, body: { endsAt } });
  assert.strictEqual((await put('nope')).status, 400);
  assert.strictEqual((await put(new Date(Date.now() + 10 * 60000).toISOString())).body.code, 'TOO_SOON');
  assert.strictEqual((await put(new Date(Date.now() + 200 * 86400000).toISOString())).body.code, 'TOO_LONG');
  const want = new Date(Date.now() + 5 * 86400000);
  const ok = await put(want.toISOString());
  assert.strictEqual(ok.status, 200);
  assert.strictEqual(new Date((await activeSeason()).ends_at).getTime(), new Date(want.toISOString()).getTime());
  await pool.query("UPDATE ranked_seasons SET ends_at = NOW() + INTERVAL '30 days' WHERE is_active");
});

test('ปิด Season 2: ตรวจความโปร่งใสก่อนแจกรางวัล · รางวัลเฉพาะซีซัน (ฉายาอังกฤษ/กรอบ) · หน้าสรุปซีซันแสดงครั้งเดียว · ใช้ฉายาในระบบฉายาได้', async () => {
  const falcon = await makeUser('s2sf'); const wolf = await makeUser('s2sw'); const hare = await makeUser('s2sh'); const aur = await makeUser('s2sa');
  const cheat = await makeUser('s2sc');
  await setProfile(falcon, { league: 'storm-falcon', division_index: 0, quest_rating: 4000, wins: 4, season_highest_league: 'storm-falcon' });
  await setProfile(wolf, { league: 'moon-wolf', division_index: 1, quest_rating: 2350, wins: 2, season_highest_league: 'moon-wolf' });
  await setProfile(hare, { league: 'swift-hare', division_index: 0, quest_rating: 320, wins: 1, season_highest_league: 'swift-hare' });
  await setProfile(aur, { league: 'aurora-lion', division_index: 0, quest_rating: 99999, wins: 60, season_highest_league: 'aurora-lion' });
  await playMatch(cheat);   // ตอบเร็วแบบสคริปต์ (ตอนเล่นปิดเกณฑ์ไว้) → เปิดเกณฑ์จริงก่อนปิดซีซัน = ตรวจพบ
  const qrBefore = (await pool.query('SELECT quest_rating FROM ranked_profiles p JOIN ranked_seasons s ON s.id = p.season_id AND s.is_active WHERE user_id = $1 AND p.mode = $2', [cheat.id, 'vocab'])).rows[0].quest_rating;
  assert.ok(qrBefore > 0);
  const old = await activeSeason();
  leagues.INTEGRITY.minHumanMs = 600;
  let r;
  try { r = await seasons.rollover(); } finally { leagues.INTEGRITY.minHumanMs = 0; }
  assert.strictEqual(r.closed, 's2');
  assert.ok(r.integrity && r.integrity.cheaters >= 1 && r.integrity.batchId, JSON.stringify(r.integrity));
  const oldRow = (await pool.query('SELECT close_report FROM ranked_seasons WHERE id = $1', [old.id])).rows[0];
  assert.ok(oldRow.close_report.integrity.batchId && oldRow.close_report.players >= 5);
  const after = (await pool.query('SELECT quest_rating FROM ranked_profiles WHERE user_id = $1 AND season_id = $2 AND mode = $3', [cheat.id, old.id, 'vocab'])).rows[0].quest_rating;
  assert.ok(after < qrBefore, 'ริบแต้มที่ได้จากแมตช์ผิดปกติก่อนแจกรางวัล');
  const owned = async (u) => (await pool.query('SELECT reward_id FROM user_ranked_rewards WHERE user_id = $1 AND season_id = $2', [u.id, old.id])).rows.map((x) => x.reward_id).sort();
  const f = await owned(falcon);
  for (const id of ['season-badge:s2:storm-falcon', 'frame:storm-falcon', 'frame:wild-s2', 'stitle:wild-pathfinder:s2']) assert.ok(f.includes(id), id);
  const w = await owned(wolf);
  assert.ok(w.includes('frame:wild-s2') && !w.includes('stitle:wild-pathfinder:s2'), 'Moon Wolf ได้กรอบ ไม่ได้ฉายา Storm Falcon');
  const h = await owned(hare);
  assert.ok(h.includes('season-badge:s2:swift-hare') && !h.some((x) => x.startsWith('frame:') || x.startsWith('stitle:')), 'League ต้นได้เหรียญอย่างเดียว');
  const ar = await owned(aur);
  assert.ok(ar.includes('stitle:aurora-legend:s2') && ar.includes('nameplate:aurora:s2'), 'Top Aurora ได้ฉายา Aurora Legend S2 + ป้ายชื่อ');

  // หน้าสรุปซีซัน: ครั้งเดียว · บอกแรงค์สูงสุด / แรงค์เริ่มซีซันใหม่ / รางวัล
  const sm = (await req('GET', '/api/ranked/season-summary', { token: falcon.token })).body.summary;
  assert.strictEqual(sm.season.slug, 's2');
  assert.deepStrictEqual(sm.modes.map((m) => [m.mode, m.highestLeague, m.startLeague, m.softReset]), [['vocab', 'storm-falcon', 'moon-wolf', true]]);
  assert.ok(sm.rewards.some((x) => x.name === 'Wild Pathfinder') && sm.rewards.some((x) => x.id === 'frame:wild-s2'));
  assert.ok(!sm.rewards.some((x) => x.id === 'title:storm-falcon'), 'ฉายาประจำลีก (ได้ระหว่างซีซัน) ไม่อยู่ในรางวัลปลายซีซัน');
  assert.strictEqual((await req('POST', '/api/ranked/season-summary/seen', { token: falcon.token, body: { seasonId: 'x' } })).status, 400);
  assert.strictEqual((await req('POST', '/api/ranked/season-summary/seen', { token: falcon.token, body: { seasonId: (await activeSeason()).id } })).status, 404, 'ซีซันที่ยังเปิดไม่ได้');
  assert.strictEqual((await req('POST', '/api/ranked/season-summary/seen', { token: falcon.token, body: { seasonId: old.id } })).status, 200);
  assert.strictEqual((await req('GET', '/api/ranked/season-summary', { token: falcon.token })).body.summary, null, 'เห็นแล้วไม่แสดงซ้ำ');
  const nobody = await makeUser('s2s0');
  assert.strictEqual((await req('GET', '/api/ranked/season-summary', { token: nobody.token })).body.summary, null, 'ไม่ได้เล่นซีซันก่อน ไม่มีสรุป');

  // ใช้ฉายาประจำซีซัน → แสดงในระบบฉายา (หลังชื่อในแชท/โปรไฟล์)
  const eq = await req('POST', '/api/ranked/rewards/equip', { token: falcon.token, body: { slot: 'title', rewardId: 'stitle:wild-pathfinder:s2' } });
  assert.strictEqual(eq.status, 200); assert.strictEqual(eq.body.equipped.title.name, 'Wild Pathfinder');
  const t = (await req('GET', '/api/titles', { token: falcon.token })).body;
  assert.ok(t.items.some((x) => x.key === 'ranked' && x.name === 'Wild Pathfinder'));
  assert.strictEqual((await req('POST', '/api/ranked/rewards/equip', { token: hare.token, body: { slot: 'title', rewardId: 'stitle:wild-pathfinder:s2' } })).status, 403, 'ไม่มีของใส่ไม่ได้');
  assert.strictEqual((await req('POST', '/api/ranked/rewards/equip', { token: falcon.token, body: { slot: 'title', rewardId: 'frame:wild-s2' } })).status, 400, 'ช่องผิด');
  // ซีซันใหม่ (s3): ยังมีข้อวลี · ไม่มี Wild Trail (ยังไม่ได้ออกแบบ S3)
  const cur = await activeSeason();
  assert.strictEqual(require('../config/rankedRewards').phraseQuestionsOn(cur.slug), true);
  assert.strictEqual((await req('GET', '/api/ranked/trail', { token: falcon.token })).body.trail, null);
});
