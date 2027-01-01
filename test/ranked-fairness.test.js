/*
  v1.38.0 Ranked: ข้อพิมพ์คำ (spell) + ความยุติธรรมตามชนิดข้อ
    - เวลาต่อข้อ / โบนัสความเร็ว ตามชนิดข้อ (คำศัพท์ 20 วิ +300 · แกรมม่า 30 วิ +150 · บทอ่าน 45 วิ +150 · พิมพ์คำ 30 วิ ไม่มีโบนัส)
    - บอทตอบตามเวลาอ่านจริง (แกรมม่า/บทอ่านช้ากว่าคำศัพท์ · พิมพ์คำตามความยาวคำ)
    - ข้อพิมพ์: คำใบ้ตัวแรก + จำนวนตัวอักษร · ไม่ส่งเฉลยก่อนตอบ · ตรวจที่เซิร์ฟเวอร์ (ไม่สนตัวพิมพ์/ช่องว่าง) · ตอบด้วย choiceIndex ไม่ได้
    - NPC (REST) และ PvP (WebSocket) ใช้กติกาเดียวกัน
*/
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const WebSocket = require('ws');

process.env.RANKED_ALL_BOTS = 'off';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL
  || 'postgresql://postgres:postgres@localhost:5432/eq_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-phase0';
process.env.RANKED_INTRO_MS = '40';
process.env.RANKED_REVEAL_MS = '40';
process.env.RANKED_OFFER_AFTER_MS = '60000';
process.env.RANKED_MIN_HUMAN_MS = '0';
delete process.env.RANKED_HP;

const pool = require('../config/db');
const { createApp } = require('../app');
const realtime = require('../realtime');
const pvp = require('../services/ranked/pvp');
const L = require('../config/leagues');
const svc = require('../services/ranked/matchService');
const Q = require('../services/ranked/questionBank');
const NPC = require('../services/ranked/npcEngine');
const NPCS = require('../config/rankedNpcs');

let server; let base; let wsBase;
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
async function makeUser(prefix = 'fr') {
  const name = `${prefix}${Date.now() % 1e8}${Math.floor(Math.random() * 1e4)}`.slice(0, 20);
  const r = await req('POST', '/api/auth/register', { body: { username: name, email: `${name}@gmail.com`, password: 'password123' } });
  const me = await req('GET', '/api/auth/me', { token: r.body.token });
  await req('GET', '/api/ranked/me', { token: r.body.token });
  return { token: r.body.token, id: me.body.user.id, name };
}
async function setLeague(u, league, division, qr, mode = 'vocab') {
  await req('GET', `/api/ranked/me?mode=${mode}`, { token: u.token });
  await pool.query('UPDATE ranked_profiles SET league = $1, division_index = $2, quest_rating = $3, tutorial_done = TRUE WHERE user_id = $4 AND mode = $5', [league, division, qr, u.id, mode]);
}
function connect(u) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${wsBase}/ws?token=${u.token}`);
    const queue = []; const waiters = [];
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      const w = waiters.findIndex((x) => x.type === msg.type);
      if (w >= 0) { const [x] = waiters.splice(w, 1); clearTimeout(x.t); x.resolve(msg); } else queue.push(msg);
    });
    const c = {
      send: (type, payload = {}) => ws.send(JSON.stringify({ type, ...payload })),
      next: (type, ms = 4000) => new Promise((res2, rej2) => {
        const i = queue.findIndex((x) => x.type === type);
        if (i >= 0) { res2(queue.splice(i, 1)[0]); return; }
        const t = setTimeout(() => rej2(new Error(`timeout waiting ${type}`)), ms);
        waiters.push({ type, resolve: res2, t });
      }),
      close: () => new Promise((r) => { if (ws.readyState === 3) { r(); return; } ws.once('close', r); ws.close(); }),
      raw: ws,
    };
    ws.once('open', () => c.next('connected').then(() => resolve(c)).catch(reject));   // รอเซิร์ฟเวอร์ลงทะเบียนผู้ใช้ก่อน
    ws.on('error', reject);
    SOCKETS.push(ws);
  });
}
const SOCKETS = [];
const questionsOf = async (id) => (await pool.query('SELECT questions FROM ranked_matches WHERE id = $1', [id])).rows[0].questions;

test.before(async () => {
  await pool.query('SELECT 1');
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  server = http.createServer(createApp());
  realtime.attach(server);
  await pvp.init();
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  wsBase = `ws://127.0.0.1:${server.address().port}`;
});
test.after(async () => { SOCKETS.forEach((w) => { try { w.terminate(); } catch (_) { /* ปิดแล้ว */ } }); if (server.closeAllConnections) server.closeAllConnections(); await new Promise((r) => server.close(r)); await pool.end(); });

test('กติกาตามชนิดข้อ: เวลาต่อข้อ · โบนัสความเร็ว (พิมพ์คำไม่มี · แกรมม่า/บทอ่านครึ่งหนึ่ง)', () => {
  const t = (type) => ({ type });
  assert.deepStrictEqual(['vocabulary', 'phrase', 'grammar', 'reading', 'spell'].map((x) => L.questionMsFor(t(x))), [20000, 20000, 30000, 45000, 30000]);
  // ตอบถูกทันที: คำศัพท์ 1000 · แกรมม่า/บทอ่าน 850 · พิมพ์คำ 700 · ตอบผิด 0
  assert.strictEqual(svc.pointsFor(true, 0, t('vocabulary')), 1000);
  assert.strictEqual(svc.pointsFor(true, 0, t('grammar')), 850);
  assert.strictEqual(svc.pointsFor(true, 0, t('reading')), 850);
  assert.strictEqual(svc.pointsFor(true, 0, t('spell')), 700);
  assert.strictEqual(svc.pointsFor(true, 29000, t('spell')), 700, 'พิมพ์ช้าไม่เสียแต้ม');
  assert.strictEqual(svc.pointsFor(false, 0, t('vocabulary')), 0);
  // แกรมม่าที่ตอบตอน 15 วิ (ครึ่งเวลาใหม่ 30 วิ) ได้โบนัสครึ่งหนึ่งของ 150
  assert.strictEqual(svc.pointsFor(true, 15000, t('grammar')), 775);
  // คนตอบเร็วเกินมนุษย์ (integrity) ยังได้แค่ 700 ทุกชนิด
  L.INTEGRITY.minHumanMs = 600;
  try { assert.strictEqual(svc.playerPointsFor(true, 100, t('vocabulary')), 700); } finally { L.INTEGRITY.minHumanMs = 0; }
});

test('บอทตอบตามเวลาอ่านจริง: แกรมม่า/บทอ่านช้ากว่าคำศัพท์ · พิมพ์คำแปรตามความยาวคำ · ไม่เกินเวลาของข้อ · พิมพ์คำแม่นยำน้อยกว่าเลือก', () => {
  const npc = NPCS.NPCS.find((n) => n.league === 'crest-lynx') || NPCS.NPCS[0];
  const mk = (type, extra = {}) => Array.from({ length: 10 }, (_, i) => ({ id: `${type}${i}`, type, cefr: 'B1', choices: ['a', 'b', 'c', 'd'], correctIndex: 0, ...extra }));
  const avg = (qs) => {
    let sum = 0; let n = 0; let ok = 0;
    for (let seed = 1; seed <= 40; seed += 1) NPC.planAnswers(npc, qs, 'B1', seed).forEach((p) => { sum += p.responseMs; n += 1; ok += p.correct ? 1 : 0; });
    return { ms: sum / n, acc: ok / n };
  };
  const v = avg(mk('vocabulary')); const g = avg(mk('grammar')); const r = avg(mk('reading'));
  const sShort = avg(mk('spell', { choices: [], hint: { first: 'c', length: 3 } })); const sLong = avg(mk('spell', { choices: [], hint: { first: 'c', length: 11 } }));
  assert.ok(g.ms > v.ms * 1.4, `แกรมม่า ${Math.round(g.ms)} > คำศัพท์ ${Math.round(v.ms)} × 1.4`);
  assert.ok(r.ms > g.ms * 1.3, `บทอ่าน ${Math.round(r.ms)} > แกรมม่า ${Math.round(g.ms)} × 1.3`);
  assert.ok(sLong.ms > sShort.ms + 2000, `คำยาว ${Math.round(sLong.ms)} > คำสั้น ${Math.round(sShort.ms)}`);
  assert.ok(sShort.acc < v.acc, `พิมพ์คำแม่นยำ ${sShort.acc.toFixed(2)} < เลือก ${v.acc.toFixed(2)}`);
  for (const [type, qs] of [['reading', mk('reading')], ['spell', mk('spell', { choices: [], hint: { first: 'c', length: 12 } })]]) {
    for (let seed = 1; seed <= 20; seed += 1) {
      NPC.planAnswers(npc, qs, 'B1', seed).forEach((p) => {
        assert.ok(p.responseMs <= L.questionMsFor({ type }) - 600, `${type} ${p.responseMs}`);
        if (type === 'spell') assert.ok([0, 1].includes(p.choiceIndex) && (p.choiceIndex === 0) === p.correct);
      });
    }
  }
});

test('ข้อพิมพ์คำในเกม NPC (Crest Lynx): 2 ข้อ · คำใบ้ไม่หลุดเฉลย · ตรวจที่เซิร์ฟเวอร์ · ตอบด้วย choiceIndex ไม่ได้ · บันทึกคำที่พิมพ์', async () => {
  const u = await makeUser('frn');
  await setLeague(u, 'crest-lynx', 3, 1320);
  const s = (await req('POST', '/api/ranked/matches', { token: u.token, body: { type: 'ranked', npcFallback: true } })).body;
  assert.ok(s.matchId, JSON.stringify(s));
  const qs = await questionsOf(s.matchId);
  const spells = qs.map((q, i) => [q, i]).filter(([q]) => q.type === 'spell');
  assert.strictEqual(spells.length, 2, 'Crest Lynx มีข้อพิมพ์ 2 ข้อ');
  for (const [q] of spells) {
    assert.ok(/^[a-z]{3,12}$/.test(q.answer));
    assert.deepStrictEqual(q.hint, { first: q.answer[0], length: q.answer.length });
    assert.ok(!/[a-z]/i.test(q.prompt), 'โจทย์เป็นความหมายไทย ไม่มีอักษรอังกฤษ');
  }
  const [[q1, i1], [q2, i2]] = spells;
  let st = s;
  const answerTo = async (target) => {
    while (st.status === 'active' && !(st.phase === 'question' && st.index === target)) {
      if (st.phase === 'question') {
        const q = qs[st.index];
        await req('POST', `/api/ranked/matches/${s.matchId}/answer`, { token: u.token, body: q.type === 'spell' ? { questionIndex: st.index, text: q.answer } : { questionIndex: st.index, choiceIndex: q.correctIndex } });
      }
      st = (await req('POST', `/api/ranked/matches/${s.matchId}/next`, { token: u.token })).body;
    }
  };
  await answerTo(i1);
  // สถานะของข้อพิมพ์: เวลา 30 วิ · คำใบ้ · ไม่มีเฉลย/คำตอบในข้อมูลที่ส่งให้หน้าเว็บ
  const view = (await req('GET', `/api/ranked/matches/${s.matchId}`, { token: u.token })).body;
  assert.strictEqual(view.questionMs, 30000);
  assert.deepStrictEqual(view.question.hint, q1.hint);
  assert.deepStrictEqual(view.question.choices, []);
  assert.ok(!JSON.stringify(view).includes(`"${q1.answer}"`) && view.question.answer === undefined && view.question.correctIndex === undefined, 'ไม่ส่งเฉลย');
  const ans = (body) => req('POST', `/api/ranked/matches/${s.matchId}/answer`, { token: u.token, body: { questionIndex: i1, ...body } });
  assert.strictEqual((await ans({ choiceIndex: 0 })).status, 400, 'ข้อพิมพ์ตอบด้วย choiceIndex ไม่ได้');
  assert.strictEqual((await ans({ text: '   ' })).status, 400);
  assert.strictEqual((await ans({ text: 'x'.repeat(41) })).status, 400);
  const ok = await ans({ text: ` ${q1.answer.toUpperCase()} ` });
  assert.strictEqual(ok.status, 200, JSON.stringify(ok.body));
  assert.deepStrictEqual([ok.body.correct, ok.body.points, ok.body.answer], [true, 700, q1.answer], 'ไม่สนตัวพิมพ์/ช่องว่าง · 700 แต้ม');
  const row = (await pool.query('SELECT choice_index, typed_text FROM ranked_answers WHERE match_id = $1 AND slot = 0 AND question_index = $2', [s.matchId, i1])).rows[0];
  assert.deepStrictEqual([row.choice_index, row.typed_text], [0, q1.answer.toUpperCase()]);
  st = (await req('POST', `/api/ranked/matches/${s.matchId}/next`, { token: u.token })).body;
  await answerTo(i2);
  const bad = await req('POST', `/api/ranked/matches/${s.matchId}/answer`, { token: u.token, body: { questionIndex: i2, text: `${q2.answer}x` } });
  assert.deepStrictEqual([bad.body.correct, bad.body.points, bad.body.answer, bad.body.typed], [false, 0, q2.answer, `${q2.answer}x`], 'สะกดผิด = ผิด · เฉลยคำที่ถูก');
  // ข้อคำศัพท์ในเกมเดียวกันยัง 20 วิ
  st = (await req('POST', `/api/ranked/matches/${s.matchId}/next`, { token: u.token })).body;
  if (st.status === 'active' && st.question.type === 'vocabulary') assert.strictEqual(st.questionMs, 20000);
  await req('POST', `/api/ranked/matches/${s.matchId}/forfeit`, { token: u.token });
  // ผลการแข่ง: ข้อพิมพ์ที่ผิดอยู่ในรายการทบทวนพร้อมคำที่ถูก
});

test('โหมด Grammar: ข้อแกรมม่า 30 วิ / บทอ่าน 45 วิ ในข้อมูลที่ส่งให้หน้าเว็บ · ไม่มีข้อพิมพ์', async () => {
  const u = await makeUser('frg');
  await setLeague(u, 'crest-lynx', 3, 1320, 'grammar');
  const s = (await req('POST', '/api/ranked/matches', { token: u.token, body: { type: 'ranked', npcFallback: true, mode: 'grammar' } })).body;
  assert.ok(s.matchId, JSON.stringify(s));
  const qs = await questionsOf(s.matchId);
  assert.ok(!qs.some((q) => q.type === 'spell'));
  const seen = new Set();
  let st = s;
  while (st.status === 'active') {
    if (st.phase === 'question') {
      assert.strictEqual(st.questionMs, L.questionMsFor(st.question), st.question.type);
      seen.add(`${st.question.type}:${st.questionMs}`);
      await req('POST', `/api/ranked/matches/${s.matchId}/answer`, { token: u.token, body: { questionIndex: st.index, choiceIndex: qs[st.index].correctIndex } });
    }
    st = (await req('POST', `/api/ranked/matches/${s.matchId}/next`, { token: u.token })).body;
  }
  assert.ok(seen.has('grammar:30000'), [...seen].join(','));
  if (qs.some((q) => q.type === 'reading')) assert.ok(seen.has('reading:45000'));
  // แต้มข้อแกรมม่าไม่เกิน 850 (โบนัสความเร็วสูงสุด 150)
  const pts = (await pool.query('SELECT MAX(points) AS m FROM ranked_answers WHERE match_id = $1 AND slot = 0', [s.matchId])).rows[0].m;
  assert.ok(pts <= 850 && pts >= 700, String(pts));
});

test('PvP: ข้อพิมพ์คำ — ตอบด้วย text ทาง WebSocket · เวลา 30 วิ · เฉลยคำที่ถูก · ตอบด้วยตัวเลือกไม่ได้ · ไม่มีโบนัสความเร็ว', async () => {
  const a = await makeUser('fpa'); const b = await makeUser('fpb');
  await setLeague(a, 'crest-lynx', 3, 1950); await setLeague(b, 'crest-lynx', 3, 1960);
  const ca = await connect(a); const cb = await connect(b);
  ca.send('ranked:queue_join'); cb.send('ranked:queue_join');
  const ma = await ca.next('ranked:matched'); await cb.next('ranked:matched');
  const qs = await questionsOf(ma.matchId);
  const target = qs.findIndex((q) => q.type === 'spell');
  assert.ok(target >= 0, 'PvP Crest Lynx มีข้อพิมพ์');
  for (let i = 0; i <= target; i += 1) {
    const qa = await ca.next('ranked:question'); await cb.next('ranked:question');
    const q = qs[i];
    if (i < target) {
      const body = q.type === 'spell' ? { text: q.answer } : { choiceIndex: q.correctIndex };
      ca.send('ranked:answer', { matchId: ma.matchId, questionIndex: i, ...body }); cb.send('ranked:answer', { matchId: ma.matchId, questionIndex: i, ...body });
      await ca.next('ranked:reveal'); await cb.next('ranked:reveal');
      continue;
    }
    assert.strictEqual(qa.questionMs, 30000);
    assert.deepStrictEqual(qa.question.hint, q.hint);
    assert.strictEqual(qa.question.answer, undefined);
    ca.send('ranked:answer', { matchId: ma.matchId, questionIndex: i, choiceIndex: 0 });
    assert.strictEqual((await ca.next('ranked:error')).code, 'BAD_CHOICE', 'ตอบด้วยตัวเลือกไม่ได้');
    ca.send('ranked:answer', { matchId: ma.matchId, questionIndex: i, text: q.answer.toUpperCase() });
    await ca.next('ranked:answer_ack');
    cb.send('ranked:answer', { matchId: ma.matchId, questionIndex: i, text: 'zzzz' });
    const ra = await ca.next('ranked:reveal'); const rb = await cb.next('ranked:reveal');
    assert.strictEqual(ra.answer, q.answer); assert.strictEqual(rb.answer, q.answer);
    assert.deepStrictEqual([ra.you.correct, ra.you.points, rb.you.correct, rb.you.points], [true, 700, false, 0]);
    const typed = (await pool.query('SELECT slot, typed_text FROM ranked_answers WHERE match_id = $1 AND question_index = $2 ORDER BY slot', [ma.matchId, i])).rows.map((r) => r.typed_text);
    assert.deepStrictEqual(typed.sort(), [q.answer.toUpperCase(), 'zzzz'].sort());
  }
  ca.send('ranked:forfeit');
  await ca.next('ranked:ended', 5000).catch(() => {});
  await ca.close(); await cb.close();
});
