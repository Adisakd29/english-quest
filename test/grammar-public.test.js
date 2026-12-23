/*
  v1.40.0 หน้าแรกสาธารณะ + บทเรียนแกรมม่าสาธารณะ (/learn/grammar) + โดเมนหลัก (CANONICAL_HOST)
  - เผยแพร่เฉพาะหัวข้อที่ตรวจแล้ว และเนื้อหายังตรงกับที่ตรวจ (sha) · แก้เนื้อหาหลังตรวจ = หยุดเผยแพร่เอง
  - ไม่เผยแพร่แบบฝึก/ข้อสอบที่ให้ EXP ในเกม · ทุกข้อความ escape
  - หน้าแรก (/) มีเนื้อหาสาธารณะใต้ฟอร์มเข้าสู่ระบบ (อ่านได้โดยไม่รัน JavaScript)
*/
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/eq_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-phase0';
const pool = require('../config/db');
const { createApp } = require('../app');
const PP = require('../routes/publicPages');
const GP = require('../services/grammarPublic');
const G = require('../data/grammar-curriculum');

let server; let base;
const get = (p, headers = {}) => new Promise((resolve, reject) => {
  const u = new URL(base + p);
  http.get({ hostname: u.hostname, port: u.port, path: u.pathname + u.search, headers }, (res) => {
    let b = ''; res.on('data', (c) => { b += c; }); res.on('end', () => resolve({ status: res.statusCode, body: b, headers: res.headers }));
  }).on('error', reject);
});
test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { delete process.env.CANONICAL_HOST; await new Promise((r) => server.close(r)); await pool.end(); });

test('ไฟล์ตรวจ: ทุกหัวข้อที่บันทึกว่าตรวจแล้วมีจริงและ sha ตรงกับเนื้อหาปัจจุบัน (deploy แล้วไม่หายเงียบ) · มีผู้ตรวจและวันที่', () => {
  const rv = JSON.parse(fs.readFileSync(GP.REVIEW_FILE, 'utf8')).topics;
  const ids = Object.keys(rv);
  assert.ok(ids.length >= 30, `ตรวจแล้ว ${ids.length} หัวข้อ`);
  for (const id of ids) {
    assert.ok(G.TOPIC_BY_ID[id], `${id} ต้องมีในหลักสูตร`);
    assert.strictEqual(rv[id].sha, GP.hash(id), `${id}: เนื้อหาถูกแก้หลังตรวจ — ตรวจใหม่แล้ว approve (scripts/grammar-public-review.js)`);
    assert.ok(rv[id].by && /^\d{4}-\d{2}-\d{2}$/.test(rv[id].reviewedAt), id);
  }
  assert.strictEqual(GP.published().length, ids.length);
});

test('หน้าแกรมม่า: หัวข้อที่ตรวจแล้วเปิดได้ครบทุกส่วน · ยังไม่ตรวจ = 404 และไม่อยู่ใน sitemap/สารบัญ', async () => {
  const pub = GP.published();
  const idx = await get('/learn/grammar');
  assert.strictEqual(idx.status, 200);
  for (const t of pub) assert.ok(idx.body.includes(`href="/learn/grammar/${t.id}"`), t.id);
  const sm = (await get('/sitemap.xml')).body;
  for (const t of pub) {
    const r = await get(`/learn/grammar/${t.id}`);
    assert.strictEqual(r.status, 200, t.id);
    const full = G.getTopic(t.id);
    for (const h of ['คืออะไร', 'โครงสร้างประโยค', 'ประโยคตัวอย่าง', 'ข้อผิดพลาดที่พบบ่อย', 'ใช้ในสถานการณ์จริง', 'คำศัพท์ในบทนี้', 'ลองทำดู']) assert.ok(r.body.includes(h), `${t.id} ${h}`);
    full.examples.forEach((e) => assert.ok(r.body.includes(e.th.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')), `${t.id} คำแปล`));
    assert.ok(sm.includes(`/learn/grammar/${t.id}</loc>`), `${t.id} sitemap`);
    assert.match(r.body, /"@type":"LearningResource"/);
  }
  // หัวข้อที่ยังไม่ตรวจ: ตอนนี้ตรวจครบทั้ง 74 แล้ว — จำลองหัวข้อที่ยังไม่ตรวจด้วยการถอนชั่วคราวในหน่วยความจำ (ไม่เขียนไฟล์)
  let pending = GP.status().filter((s) => s.status !== 'approved');
  const fsMod = require('node:fs'); const realRead = fsMod.readFileSync; const realStat = fsMod.statSync;
  const victim = GP.published().slice(-3).map((t) => t.id);
  if (!pending.length) {
    fsMod.readFileSync = (f, ...a) => {
      if (f !== GP.REVIEW_FILE) return realRead(f, ...a);
      const d = JSON.parse(realRead(f, 'utf8')); victim.forEach((id) => delete d.topics[id]); return JSON.stringify(d);
    };
    fsMod.statSync = (f, ...a) => { const st = realStat(f, ...a); return f === GP.REVIEW_FILE ? { ...st, mtimeMs: st.mtimeMs + 1 } : st; };
    pending = GP.status().filter((s) => s.status !== 'approved');
  }
  try {
  assert.ok(pending.length > 0, 'มีหัวข้อที่ยังไม่ตรวจ (ทดสอบ 404)');
  const idx2 = (await get('/learn/grammar')).body; const sm2 = (await get('/sitemap.xml')).body;
  for (const t of pending.slice(0, 5)) {
    assert.strictEqual((await get(`/learn/grammar/${t.id}`)).status, 404, t.id);
    assert.ok(!idx2.includes(`/learn/grammar/${t.id}"`), `${t.id} ไม่อยู่ในสารบัญ`);
    assert.ok(!sm2.includes(`/learn/grammar/${t.id}<`), `${t.id} ไม่อยู่ใน sitemap`);
  }
  } finally { fsMod.readFileSync = realRead; fsMod.statSync = realStat; GP.status(); }
  assert.strictEqual(GP.published().length, G.TOPICS.length, 'คืนสถานะครบหลังจำลอง');
  assert.strictEqual((await get('/learn/grammar/<script>')).status, 404);
});

test('ไม่เผยแพร่แบบฝึก/ข้อสอบที่ให้ EXP ในเกม (โจทย์และคำอธิบายเฉลยไม่อยู่ในหน้า)', async () => {
  for (const t of GP.published().slice(0, 12)) {
    const body = (await get(`/learn/grammar/${t.id}`)).body;
    const full = G.getTopic(t.id);
    for (const it of [...(full.practice || []), ...(full.quiz || [])]) {
      if (it.explainTh) assert.ok(!body.includes(it.explainTh.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;')), `${t.id} ${it.id} explainTh`);
      if (it.question && it.question.length > 25 && !full.examples.some((e) => e.en.replace(/\[\[|\]\]/g, '') === it.question)) {
        assert.ok(!body.includes(it.question.replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')), `${t.id} ${it.id} question`);
      }
    }
  }
});

test('แก้เนื้อหาหลังตรวจ → หยุดเผยแพร่ทันที · ข้อความถูก escape (ไม่มี HTML ฝัง)', async () => {
  const id = GP.published()[0].id;
  const raw = G.loadAll()[id];
  const keep = raw.summaryTh;
  try {
    raw.summaryTh = `${keep} <script>alert(1)</script>`;
    assert.strictEqual(GP.isPublished(id), false);
    assert.strictEqual((await get(`/learn/grammar/${id}`)).status, 404);
    assert.ok(!(await get('/learn/grammar')).body.includes(`/learn/grammar/${id}"`));
  } finally { raw.summaryTh = keep; }
  assert.strictEqual(GP.isPublished(id), true);
  // escape: แทรก HTML ในประโยคตัวอย่างชั่วคราว แล้ว approve ในหน่วยความจำไม่ได้ — ตรวจตัวแปลงโดยตรงผ่านหน้าที่ใช้ข้อความจริงแทน
  const page = (await get(`/learn/grammar/${id}`)).body;
  assert.ok(!/<script>(?!\{)/.test(page.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, '').replace(/<script src="[^"]+" defer><\/script>/, '')), 'ไม่มีสคริปต์อื่นในหน้า');
  assert.ok(/<mark>[^<]+<\/mark>/.test(page), 'คำที่เน้นแสดงเป็น <mark>');
  assert.ok(!page.includes('[['), 'ไม่เหลือเครื่องหมาย [[ ]]');
});

test('หน้าแรก (/): มีเนื้อหาสาธารณะใต้ฟอร์มเข้าสู่ระบบ · ลิงก์เฉพาะหัวข้อที่ตรวจแล้ว · ตัวอย่างบทเรียน · ไม่มีข้อมูลผู้ใช้', async () => {
  const r = await get('/');
  assert.strictEqual(r.status, 200);
  assert.ok(!r.body.includes('<!--EQ_PUBLIC_HOME-->'), 'แทนที่ตำแหน่งแล้ว');
  assert.match(r.body, /<section class="ph" id="public-home"/);
  assert.ok(r.body.includes('English Quest คืออะไร'));
  assert.ok(r.body.includes('ตัวอย่างบทเรียนแกรมม่า'));
  const links = [...r.body.matchAll(/href="\/learn\/grammar\/([a-z0-9-]+)"/g)].map((m) => m[1]);
  assert.ok(links.length >= 30);
  links.forEach((id) => assert.ok(GP.isPublished(id), id));
  assert.ok(r.body.includes('href="/learn/collocations/') && r.body.includes('href="/learn/phrasal-verbs/'));
  assert.ok(r.body.includes('css/public-home.css'));
  const r2 = await get('/index.html');
  assert.strictEqual(r2.body, r.body, '/index.html ได้ HTML เดียวกัน');
  assert.ok(!/@gmail\.com|adsbygoogle/.test(r.body));
});

test('CANONICAL_HOST: โดเมน Railway → 301 ไปโดเมนหลัก (หน้าเว็บเท่านั้น) · /api ไม่ส่งต่อ · โดเมนอื่น/ค่าผิด = ไม่ทำอะไร', async () => {
  const rw = { Host: 'english-quest.up.railway.app' };
  const r0 = await get('/learn', rw);
  assert.strictEqual(r0.status, 200, 'ไม่ตั้ง = ปิด');
  process.env.CANONICAL_HOST = 'www.englishquest-example.com';
  try {
    const r = await get('/learn/grammar?x=1', rw);
    assert.strictEqual(r.status, 301);
    assert.strictEqual(r.headers.location, 'https://www.englishquest-example.com/learn/grammar?x=1');
    assert.strictEqual((await get('/', rw)).headers.location, 'https://www.englishquest-example.com/');
    assert.strictEqual((await get('/api/health', rw)).status, 200, '/api ไม่ส่งต่อ');
    assert.strictEqual((await get('/learn', { Host: 'www.englishquest-example.com' })).status, 200, 'โดเมนหลักเอง');
    assert.strictEqual((await get('/learn')).status, 200, 'host อื่น (127.0.0.1) ไม่ส่งต่อ');
    for (const bad of ['evil.com/x', 'not a host', 'other.up.railway.app']) {
      process.env.CANONICAL_HOST = bad;
      assert.strictEqual((await get('/learn', rw)).status, 200, bad);
    }
  } finally { delete process.env.CANONICAL_HOST; }
});
