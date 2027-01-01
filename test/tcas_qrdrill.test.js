/*
  v1.35.1 ฝึก Q-R เร็ว — แยก 2 สนาม: TGAT1 (qrtgat: QR-S1,S3,S5) และ A-Level (qralevel: QR-S2,S4,S6) · สนามละ 3 ชุด ระดับ 1/2/3 · ชุดละ 10 ข้อ
  - ผ่านตัวตรวจโครงสร้าง · ไม่ซ้ำกันเองและไม่ซ้ำกับ Q-R ของ TGAT1 · คำอธิบายอ้างข้อความที่มีอยู่จริงในโจทย์/ตัวเลือก
  - สถานะการตรวจบอกตามจริง: ยังไม่ได้ทำ blind review → ไม่แสดงในเว็บจริงจนกว่าจะผ่านการตรวจ (สนามว่างถูกซ่อนจาก dropdown)
  - เปิดดูได้เมื่อ TCAS_SHOW_UNREVIEWED=on (ใช้ทดสอบ): เฉลยทันที · EXP ชุดเล็กตามขนาดรอบ · ไม่ส่งเฉลยก่อนตอบ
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
const T = require('../services/tcas');
const { validateSet, crossCheck } = require('../scripts/tcas/validate');

const DATA = path.join(__dirname, '..', 'data', 'tcas');
const read = (e) => fs.readdirSync(path.join(DATA, e)).filter((f) => f.endsWith('.json')).sort()
  .map((f) => JSON.parse(fs.readFileSync(path.join(DATA, e, f), 'utf8')));
const QRT = read('qrtgat');
const QRA = read('qralevel');
const QR = [...QRT, ...QRA].sort((a, b) => parseInt(a.setId.slice(4), 10) - parseInt(b.setId.slice(4), 10));
const TG = read('tgat1');

let server; let base;
function req(method, p, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const h = { 'Content-Type': 'application/json' };
    if (token) h.Authorization = `Bearer ${token}`;
    const r = http.request(base + p, { method, headers: h }, (res) => {
      let buf = ''; res.on('data', (c) => { buf += c; });
      res.on('end', () => resolve({ status: res.statusCode, body: buf ? JSON.parse(buf) : null, raw: buf }));
    });
    r.on('error', reject); if (data) r.write(data); r.end();
  });
}
async function makeUser() {
  const name = `qrd${Date.now() % 1e7}${Math.floor(Math.random() * 1e4)}`.slice(0, 20);
  const r = await req('POST', '/api/auth/register', { body: { username: name, email: `${name}@gmail.com`, password: 'password123' } });
  return { token: r.body.token, id: r.body.user.id };
}

test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => {
  delete process.env.TCAS_SHOW_UNREVIEWED; T._reload();
  await new Promise((r) => server.close(r)); await pool.end();
});

test('คลัง Q-R 60 ข้อ: ผ่านตัวตรวจ · ระดับ 1,1,2,2,3,3 · ไม่ซ้ำ TGAT1 · คำอธิบายอ้างข้อความจริง · บอกสถานะการตรวจตามจริง', () => {
  assert.strictEqual(QR.length, 6);
  assert.deepStrictEqual(QRT.map((s) => [s.setId, s.exam, s.level]), [['QR-S1', 'qrtgat', 1], ['QR-S3', 'qrtgat', 2], ['QR-S5', 'qrtgat', 3]]);
  assert.deepStrictEqual(QRA.map((s) => [s.setId, s.exam, s.level]), [['QR-S2', 'qralevel', 1], ['QR-S4', 'qralevel', 2], ['QR-S6', 'qralevel', 3]]);
  assert.ok(!fs.existsSync(path.join(DATA, 'qrdrill')), 'ไม่มีโฟลเดอร์สนามรวมเดิมค้าง');
  for (const s of QR) {
    assert.deepStrictEqual(validateSet(s), [], s.setId);
    assert.strictEqual(s.original, true);
    // ผ่านได้ทางเดียว: ผลตรวจของคนแบบไม่เห็นเฉลย (apply-review.js) ที่ตรงเฉลยทุกข้อและไม่มีข้อติดปัญหา
    const r = s.review || {};
    // หรือเจ้าของระบบสั่งเผยแพร่โดยไม่ตรวจ (ownerWaiver) — ต้องบอกตรง ๆ ว่ายังไม่ได้ตรวจโดยคน
    if (r.passed === true && r.ownerWaiver) {
      assert.match(r.method, /เจ้าของระบบสั่งเผยแพร่โดยไม่ต้องให้คนตรวจ/); assert.match(r.method, /ยังไม่ได้ตรวจโดยคน/);
    } else if (r.passed === true) {
      assert.match(r.method, /ตรวจโดยคน/, `${s.setId}: ผ่านได้เมื่อคนตรวจแล้วเท่านั้น`);
      assert.strictEqual(r.keyMatch, r.total); assert.ok(!r.problems || !r.problems.length);
    }
  }
  assert.deepStrictEqual(crossCheck([...QR, ...TG]), [], 'ไม่ซ้ำกับ TGAT1');
  const tgQ = new Set(TG.flatMap((s) => s.sections[0].groups.filter((g) => g.type === 'qr').map((g) => g.dialogue[0].text.toLowerCase())));
  const items = QR.flatMap((s) => s.sections[0].groups);
  assert.strictEqual(items.length, 60);
  for (const g of items) {
    assert.ok(!tgQ.has(g.dialogue[0].text.toLowerCase()), g.id);
    const it = g.items[0];
    const pool2 = [g.dialogue[0].text, ...it.options].join(' || ');
    for (const m of it.explanationTh.matchAll(/"([^"]+)"/g)) {
      if (/[ก-๙]/.test(m[1])) continue;
      assert.ok(pool2.includes(m[1]), `${it.id}: คำอธิบายอ้าง "${m[1]}" ที่ไม่มีในโจทย์/ตัวเลือก`);
    }
  }
});

test('แสดงเฉพาะชุดที่ผ่าน (คนตรวจ หรือเจ้าของสั่งเผยแพร่) · ไม่มีชุดผ่าน = ซ่อนสนาม · สนามเดิมยังอยู่ครบ', async () => {
  delete process.env.TCAS_SHOW_UNREVIEWED; T._reload();
  const u = await makeUser();
  const hub = (await req('GET', '/api/tcas', { token: u.token })).body;
  for (const [eid, arr] of [['qrtgat', QRT], ['qralevel', QRA]]) {
    const passedSets = arr.filter((x) => (x.review || {}).passed === true).map((x) => x.setId);
    const shown = (hub.exams.find((e) => e.id === eid) || { sets: [] }).sets.map((x) => x.setId || x.id);
    assert.deepStrictEqual(shown.sort(), passedSets.sort(), `${eid}: แสดงเฉพาะชุดที่ผ่านแล้ว`);
    if (!passedSets.length) assert.ok(!hub.exams.some((e) => e.id === eid));
  }
  assert.ok(!hub.exams.some((e) => e.id === 'qrdrill'), 'สนามรวมเดิมไม่มีแล้ว');
  // TGAT1 → Q-R TGAT1 → A-Level → Q-R A-Level (อยู่ติดสนามของตัวเอง)
  const tc = hub.exams.filter((e) => e.group === 'tcas').map((e) => e.id);
  assert.deepStrictEqual(tc, ['tgat1', 'qrtgat', 'alevel', 'qralevel']);
  for (const id of ['tgat1', 'alevel', 'kp', 'onet6', 'onet3', 'cutep', 'tuget']) assert.ok(hub.exams.some((e) => e.id === id), id);
});

test('apply-review.js: บันทึกผลจากแบบตรวจของคน · ผ่านเฉพาะชุดที่ตรงเฉลยทุกข้อและไม่มีปัญหา · ปฏิเสธผลที่ไม่ครบ/ไม่มีชื่อ', () => {
  const { execFileSync } = require('child_process');
  const os = require('os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qrrev-'));
  for (const e of ['qrtgat', 'qralevel']) { fs.mkdirSync(path.join(tmp, e)); for (const f of fs.readdirSync(path.join(DATA, e))) fs.copyFileSync(path.join(DATA, e, f), path.join(tmp, e, f)); }
  const fileOf = (id) => path.join(tmp, ['QR-S1', 'QR-S3', 'QR-S5'].includes(id) ? 'qrtgat' : 'qralevel', `${id}.json`);
  const SCRIPT = path.join(__dirname, '..', 'scripts', 'tcas', 'qrdrill', 'apply-review.js');
  const run = (obj, write = true) => {
    const rf = path.join(tmp, 'review.json'); fs.writeFileSync(rf, JSON.stringify(obj));
    try { return { code: 0, out: execFileSync('node', [SCRIPT, rf, ...(write ? ['--write'] : [])], { env: { ...process.env, QRDRILL_DIR: tmp }, encoding: 'utf8' }) }; } catch (e) { return { code: e.status, out: String(e.stderr) }; }
  };
  // ข้อมูลจำลองสำหรับทดสอบสคริปต์เท่านั้น (ไม่ใช่ผลตรวจจริง · เขียนลงโฟลเดอร์ชั่วคราว)
  const items = {};
  for (const s of QR) for (const g of s.sections[0].groups) items[g.items[0].id] = { choice: g.items[0].answer, match: true, flag: false, note: '' };
  const base = { kind: 'eq-qrdrill-review', version: 1, reviewer: 'ผู้ตรวจทดสอบ', human: true, blind: true, date: '2026-12-12T03:00:00Z' };
  assert.strictEqual(run({ ...base, reviewer: '' }).code, 1, 'ไม่มีชื่อผู้ตรวจ');
  const partial = { ...items }; delete partial['QR-S3-004'];
  assert.strictEqual(run({ ...base, items: partial }).code, 1, 'ตอบไม่ครบ');
  assert.strictEqual(run({ ...base, kind: 'other', items }).code, 1, 'ไม่ใช่ผลจากแบบตรวจ');
  // ดูอย่างเดียว (ไม่มี --write) ไม่แก้ไฟล์
  const before = fs.readFileSync(fileOf('QR-S1'), 'utf8');
  run({ ...base, items }, false);
  assert.strictEqual(fs.readFileSync(fileOf('QR-S1'), 'utf8'), before, 'ไม่ใส่ --write = ไม่แก้ไฟล์');
  // QR-S2 มีข้อที่ผู้ตรวจตอบไม่ตรง + QR-S5 มีข้อที่ติ๊กว่ามีปัญหา → 2 ชุดนั้นไม่ผ่าน · ส่งค่า match ปลอมมาก็ไม่เชื่อ
  const mixed = JSON.parse(JSON.stringify(items));
  mixed['QR-S2-003'] = { choice: (mixed['QR-S2-003'].choice + 1) % 4, match: true, flag: false, note: '' };
  mixed['QR-S5-006'].flag = true; mixed['QR-S5-006'].note = 'ตัวเลือก C ก็พอตอบได้';
  const r = run({ ...base, items: mixed });
  assert.strictEqual(r.code, 0, r.out);
  const rev = (id) => JSON.parse(fs.readFileSync(fileOf(id), 'utf8')).review;
  for (const id of ['QR-S1', 'QR-S3', 'QR-S4', 'QR-S6']) { assert.strictEqual(rev(id).passed, true, id); assert.match(rev(id).method, /ตรวจโดยคน/); assert.strictEqual(rev(id).keyMatch, 10); }
  assert.deepStrictEqual([rev('QR-S2').passed, rev('QR-S2').keyMatch, rev('QR-S2').problems[0].id], [false, 9, 'QR-S2-003']);
  assert.deepStrictEqual([rev('QR-S5').passed, rev('QR-S5').problems[0].note], [false, 'ตัวเลือก C ก็พอตอบได้']);
  assert.ok(!JSON.stringify(rev('QR-S1')).includes('ผู้ตรวจทดสอบ'), 'ไม่เก็บชื่อผู้ตรวจในไฟล์ข้อสอบ');
  for (const id of ['QR-S1', 'QR-S2']) assert.deepStrictEqual(validateSet(JSON.parse(fs.readFileSync(fileOf(id), 'utf8'))), [], id);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('เมื่อเปิดดู (TCAS_SHOW_UNREVIEWED=on): ฝึกรอบละ 10 ข้อ เฉลยทันที · ไม่ส่งเฉลยก่อนตอบ · EXP ชุดเล็ก · สอบจำลอง 5 นาที', async () => {
  process.env.TCAS_SHOW_UNREVIEWED = 'on'; T._reload();
  const u = await makeUser();
  const hub = (await req('GET', '/api/tcas', { token: u.token })).body;
  for (const [eid, name] of [['qrtgat', 'TGAT1'], ['qralevel', 'A-Level']]) {
    const ex = hub.exams.find((e) => e.id === eid);
    assert.ok(ex, eid); assert.strictEqual(ex.group, 'tcas'); assert.strictEqual(ex.minutes, 5); assert.strictEqual(ex.sets.length, 3);
    assert.ok(ex.titleTh.startsWith(name)); assert.match(ex.reviewTh, /ยังไม่ได้ตรวจโดยครู/);
    assert.deepStrictEqual(ex.sets.map((x) => [x.level, x.exp.mock]), [[1, 20], [2, 25], [3, 30]]);
    assert.strictEqual(ex.sets[0].exp.section, 10);
  }
  // ฝึก: ไม่มีเฉลยก่อนตอบ
  const s = await req('POST', '/api/tcas/sessions', { token: u.token, body: { setId: 'QR-S1', mode: 'practice', section: 'qr' } });
  assert.strictEqual(s.status, 200); assert.strictEqual(s.body.total, 10);
  const keys = new Set(); (function walk(o) { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { keys.add(k); walk(v); } }(s.body.groups));
  assert.ok(!keys.has('answer') && !keys.has('explanationTh'));
  const key = Object.fromEntries(QR[0].sections[0].groups.map((g) => [g.items[0].id, g.items[0].answer]));
  let last;
  for (const g of s.body.groups) {
    const it = g.items[0];
    last = await req('POST', `/api/tcas/sessions/${s.body.id}/answer`, { token: u.token, body: { itemId: it.id, choice: key[it.id] } });   // eslint-disable-line no-await-in-loop
    assert.strictEqual(last.status, 200); assert.strictEqual(last.body.correct, true); assert.ok(last.body.explanationTh.length > 20);
  }
  assert.strictEqual(last.body.sectionDone, true);
  const exp = (await pool.query("SELECT award_key, amount FROM exp_awards WHERE user_id = $1 AND award_key LIKE 'tcs%'", [u.id])).rows;
  assert.deepStrictEqual(exp.map((r) => [r.award_key, Number(r.amount)]).sort(), [['tcs:QR-S1:qr', 10], ['tcsp:QR-S1:qr', 10]], 'จบรอบ +10 · ถูกหมด +10');
  // สอบจำลองท้าเวลา: 5 นาที · ส่งแล้วได้ EXP ครั้งแรก 20 (ระดับ 1) + โบนัสคะแนน ≥60 (+10) ≥80 (+15)
  const m = await req('POST', '/api/tcas/sessions', { token: u.token, body: { setId: 'QR-S2', mode: 'mock', instant: false } });
  assert.strictEqual(m.status, 200); assert.strictEqual(m.body.minutes, 5);
  const mins = (new Date(m.body.deadlineAt) - new Date(m.body.serverNow)) / 60000;
  assert.ok(mins > 4.9 && mins <= 5.01, `เวลา ${mins}`);
  const key2 = Object.fromEntries(QR[1].sections[0].groups.map((g) => [g.items[0].id, g.items[0].answer]));
  for (const g of m.body.groups) await req('POST', `/api/tcas/sessions/${m.body.id}/answer`, { token: u.token, body: { itemId: g.items[0].id, choice: key2[g.items[0].id] } });   // eslint-disable-line no-await-in-loop
  const f = await req('POST', `/api/tcas/sessions/${m.body.id}/finish`, { token: u.token });
  assert.strictEqual(f.status, 200); assert.strictEqual(f.body.result.score, 100); assert.strictEqual(f.body.result.gainedExp, 20 + 10 + 15);
});

test('migration 102: รอบที่ทำไปแล้วในสนามรวมเดิม (qrdrill) ย้ายไปสนาม TGAT1/A-Level ตามชุด · เปิดดูประวัติได้', async () => {
  const u = await makeUser();
  const ins = async (setId) => Number((await pool.query(
    "INSERT INTO tcas_sessions (user_id, exam, set_id, mode, section, item_ids, finished_at, correct, total) VALUES ($1, 'qrdrill', $2, 'practice', 'qr', $3, NOW(), 0, 10) RETURNING id",
    [u.id, setId, [`${setId}-001`]])).rows[0].id);
  const a = await ins('QR-S3'); const b = await ins('QR-S4');
  await pool.query(fs.readFileSync(path.join(__dirname, '..', 'migrations', '102_tcas_qr_split.sql'), 'utf8'));
  const ex = async (id) => (await pool.query('SELECT exam FROM tcas_sessions WHERE id = $1', [id])).rows[0].exam;
  assert.deepStrictEqual([await ex(a), await ex(b)], ['qrtgat', 'qralevel']);
  assert.strictEqual((await pool.query("SELECT COUNT(*)::int AS n FROM tcas_sessions WHERE exam = 'qrdrill'")).rows[0].n, 0);
  const r = await req('GET', `/api/tcas/sessions/${a}`, { token: u.token });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body)); assert.strictEqual(r.body.exam, 'qrtgat');
});
