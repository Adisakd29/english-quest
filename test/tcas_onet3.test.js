/*
  v1.29.0 คลังข้อสอบ O-NET ม.3 (ข้อสอบต้นฉบับตามรูปแบบปีการศึกษา 2564–2568)
  - 6 ชุด × 32 ข้อ · 4 ตัวเลือก · Listening & Speaking 9 · Reading 14 · Writing 9 · 90 นาที · ข้อละ 3.125 คะแนน
  - ผ่านตัวตรวจ · ไม่ซ้ำข้ามชุด · ผ่าน blind review · บอกตรง ๆ ว่ายังไม่ได้ตรวจโดยครู
  - ไม่มีข้อความ/หัวข้อเฉพาะของข้อสอบจริง สทศ. (ข้อสอบจริงเป็นลิขสิทธิ์ของ สทศ.)
  - เรียงขั้นตอน: ตัวเลือกเป็นลำดับครบตัวอักษร · คะแนนรายส่วน 28.125 / 43.75 / 28.125 · ฝึกทีละส่วนได้คำอธิบายภาษาไทย
*/
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/eq_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-phase0';
process.env.TCAS_RATE_PER_MIN = '100000';

const pool = require('../config/db');
const { createApp } = require('../app');
const T = require('../services/tcas');
const { validateSet, crossCheck } = require('../scripts/tcas/validate');

const DIR = path.join(__dirname, '..', 'data', 'tcas', 'onet3');
const sets = fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')));
const itemsOf = (s) => s.sections.flatMap((x) => x.groups.flatMap((g) => g.items));
const keyOf = (setId) => Object.fromEntries(itemsOf(sets.find((x) => x.setId === setId)).map((it) => [it.id, it.answer]));
// วลี/หัวข้อเฉพาะจากข้อสอบจริง สทศ. ม.3 (ปีการศึกษา 2559–2568) ที่ห้ามปรากฏ — กันคัดลอก/ดัดแปลงงานที่มีลิขสิทธิ์
const REAL_PAPER = [/red nose/i, /comic relief/i, /sea lions?/i, /domoic/i, /algal bloom/i, /the glory/i, /eiffel/i, /dead reckoning/i, /mission impossible/i,
  /spider-man/i, /bruce wayne/i, /casa del acantilado/i, /slice and fold/i, /boxing day/i, /hammer a nail/i, /backyard fence/i, /van gogh/i,
  /smartphone ownership/i, /\boops\b/i, /sarcas/i, /table manners/i, /pancake/i, /beef burger/i, /dishwasher/i];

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
let n = 0;
async function makeUser() {
  n += 1;
  const name = `on3${Date.now() % 1e7}${n}`.slice(0, 20);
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
test.after(async () => { await new Promise((r) => server.close(r)); await pool.end(); });

test('คลัง O-NET ม.3: 6 ชุด · ผ่านตัวตรวจ · ไม่ซ้ำข้ามชุด · ผ่าน blind review · บอกว่ายังไม่ได้ตรวจโดยครู', () => {
  assert.deepStrictEqual(sets.map((s) => s.setId), ['ON3-S1', 'ON3-S2', 'ON3-S3', 'ON3-S4', 'ON3-S5', 'ON3-S6']);
  for (const s of sets) {
    assert.strictEqual(s.exam, 'onet3');
    assert.deepStrictEqual(validateSet(s), [], s.setId);
    const r = s.review || {};
    assert.strictEqual(r.passed, true, `${s.setId} ต้องผ่าน blind review`);
    assert.strictEqual(r.keyMatch, r.total, `${s.setId} ผู้ตรวจตอบตรงเฉลย ${r.keyMatch}/${r.total}`);
    assert.match(r.method, /ยังไม่ได้ตรวจโดยครู/);
  }
  assert.deepStrictEqual(crossCheck(sets), []);
  const loaded = T._reload();
  assert.strictEqual([...loaded.sets.values()].filter((x) => x.exam === 'onet3').length, 6);
});

test('โครงสร้าง: 32 ข้อ 4 ตัวเลือก · 9/14/9 · เรียงขั้นตอนเป็นลำดับครบตัวอักษร · Writing เติมช่องว่างทุกข้อ', () => {
  for (const s of sets) {
    const items = itemsOf(s);
    assert.strictEqual(items.length, 32);
    assert.ok(items.every((it) => it.options.length === 4));
    assert.deepStrictEqual(s.sections.map((x) => [x.id, x.groups.reduce((a, g) => a + g.items.length, 0)]), [['listening_speaking', 9], ['reading', 14], ['writing', 9]]);
    const ins = s.sections[1].groups.find((g) => g.type === 'o3_instructions');
    const letters = [...ins.text.matchAll(/(^|\n)\s*([A-F])[.)]\s/g)].map((m) => m[2]).sort().join('');
    for (const o of ins.items[0].options) assert.strictEqual(o.split(/\s*[–-]\s*/).sort().join(''), letters, `${s.setId} ${o}`);
    for (const g of s.sections[2].groups) assert.ok(g.items.every((it) => Number.isInteger(it.blank)), `${s.setId} ${g.type}`);
    for (const g of s.sections[0].groups) assert.ok(g.title && g.items.every((it) => Number.isInteger(it.blank)), `${s.setId} ${g.id}`);
  }
});

test('ไม่มีข้อความ/หัวข้อเฉพาะของข้อสอบจริง สทศ.', () => {
  for (const s of sets) {
    const all = JSON.stringify(s);
    for (const re of REAL_PAPER) assert.ok(!re.test(all), `${s.setId} มี ${re}`);
  }
});

test('สอบจำลอง: ถูกทุกข้อ = 100 · ผิดส่วน Writing ทั้งหมด = 71.88 (ปัดทศนิยม 2 ตำแหน่ง) · ส่วน 28.125/43.75/28.125 · ไม่มีเฉลยระหว่างสอบ', async () => {
  const u = await makeUser();
  const ex = (await req('GET', '/api/tcas', { token: u.token })).body.exams.find((e) => e.id === 'onet3');
  assert.deepStrictEqual([ex.group, ex.options, ex.minutes, ex.sets.length], ['school', 4, 90, 6]);
  assert.match(ex.note, /ไม่ใช่ข้อสอบจริงของ สทศ/);
  for (const [setId, wrongWriting, want] of [['ON3-S1', false, 100], ['ON3-S4', true, 71.88]]) {
    const s = (await req('POST', '/api/tcas/sessions', { token: u.token, body: { setId, mode: 'mock', instant: false } })).body;
    assert.strictEqual(s.total, 32);
    assert.ok(!/"answer"|explanationTh/.test(JSON.stringify(s.groups)));
    const key = keyOf(setId);
    for (const g of s.groups) for (const it of g.items) {
      const c = wrongWriting && g.section === 'writing' ? (key[it.id] + 1) % 4 : key[it.id];
      assert.strictEqual((await req('POST', `/api/tcas/sessions/${s.id}/answer`, { token: u.token, body: { itemId: it.id, choice: c } })).status, 200);
    }
    const done = (await req('POST', `/api/tcas/sessions/${s.id}/finish`, { token: u.token })).body;
    assert.strictEqual(Number(done.result.score), want, `${setId} ${JSON.stringify(done.result.sections)}`);
  }
});

test('ฝึกทีละส่วน: ตอบได้ทุกข้อทุกชุด · ได้คำอธิบายภาษาไทยหลังตอบ', async () => {
  const u = await makeUser();
  for (const s of sets) {
    const key = keyOf(s.setId);
    for (const sec of s.sections) {
      const p = (await req('POST', '/api/tcas/sessions', { token: u.token, body: { setId: s.setId, mode: 'practice', section: sec.id } })).body;
      for (const g of p.groups) for (const it of g.items) {
        await pool.query("UPDATE users SET last_answer_at = NOW() - INTERVAL '3 seconds' WHERE id = $1", [u.id]);
        const r = await req('POST', `/api/tcas/sessions/${p.id}/answer`, { token: u.token, body: { itemId: it.id, choice: key[it.id] } });
        assert.strictEqual(r.status, 200, `${it.id} ${r.raw}`);
        assert.strictEqual(r.body.correct, true, it.id);
        assert.match(r.body.explanationTh, /[ก-๙]/, it.id);
      }
    }
  }
});
