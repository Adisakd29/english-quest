/*
  v1.33.0 หน้าสาธารณะ (ไม่ต้องล็อกอิน): /about /learn /learn/<bank>/<set> /privacy /robots.txt /sitemap.xml
  - เนื้อหาอยู่ใน HTML ที่เซิร์ฟเวอร์ส่ง (ไม่ต้องรัน JS) · ทุกชุดในข้อมูลมีหน้า · ลิงก์ผิด = 404 · ไม่มีข้อมูลผู้ใช้
  - ADSENSE_CLIENT → meta google-adsense-account (ไม่มีสคริปต์โฆษณา) · CONTACT_EMAIL (ไม่บังคับ)
*/
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/eq_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-phase0';
const pool = require('../config/db');
const { createApp } = require('../app');
const PP = require('../routes/publicPages');
const P = require('../services/phrases');

let server; let base;
const get = (p) => new Promise((resolve, reject) => {
  http.get(base + p, (res) => { let b = ''; res.on('data', (c) => { b += c; }); res.on('end', () => resolve({ status: res.statusCode, body: b, headers: res.headers })); }).on('error', reject);
});
test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { await new Promise((r) => server.close(r)); await pool.end(); delete process.env.ADSENSE_CLIENT; delete process.env.CONTACT_EMAIL; });

test('หน้าสาธารณะเปิดได้โดยไม่ล็อกอิน · เนื้อหาอยู่ใน HTML · มี title/description/canonical · ไม่มีสคริปต์ภายนอก', async () => {
  for (const p of PP.urls()) {
    const r = await get(p);
    assert.strictEqual(r.status, 200, p);
    assert.match(r.headers['content-type'], /text\/html/);
    assert.match(r.body, /<html lang="th">/); assert.match(r.body, /<title>[^<]{10,}<\/title>/); assert.match(r.body, /<meta name="description" content="[^"]{20,}"/);
    assert.match(r.body, new RegExp(`<link rel="canonical" href="http://127\\.0\\.0\\.1:\\d+${p.replace(/\//g, '\\/')}"`), p);
    assert.match(r.body, /<h1>/);
    const scripts = [...r.body.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1]);
    assert.deepStrictEqual(scripts.filter((s) => !s.startsWith('/js/public-pages.js')), [], `${p} ไม่มีสคริปต์อื่น`);
    assert.ok(!/adsbygoogle|pagead2/.test(r.body), 'ไม่โหลดโฆษณา');
    assert.ok(!/@gmail\.com/.test(r.body), 'ไม่มีอีเมลในหน้า');
  }
});

test('บทเรียน: ทุกชุดมีหน้า · ทุกรายการแสดงความหมาย/ตัวอย่าง/คำแปล · phrasal verb มีตำแหน่งกรรม · ลิงก์ผิด = 404', async () => {
  const D = P.load();
  for (const [slug, bank] of [['collocations', 'collocations'], ['phrasal-verbs', 'phrasal']]) {
    for (const s of D[bank].list) {
      const r = await get(`/learn/${slug}/${s.id}`);
      assert.strictEqual(r.status, 200);
      for (const it of s.items) {
        const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
        assert.ok(r.body.includes(esc(it.example)) && r.body.includes(esc(it.exampleTh)) && r.body.includes(esc(it.th)), `${it.id}`);
      }
    }
  }
  const pv = (await get('/learn/phrasal-verbs/pv-daily')).body;
  assert.ok(pv.includes('turn the volume down') && pv.includes('turn down it'), 'ตัวอย่างตำแหน่งกรรม ✓/✗');
  assert.match(pv, /turn down<\/span> มีอีกความหมาย/);
  assert.strictEqual((await get('/learn/phrasal-verbs/nope')).status, 404);
  assert.strictEqual((await get('/learn/nope')).status, 404);
  assert.strictEqual((await get('/learn/collocations/%3Cscript%3E')).status, 404);
});

test('robots.txt + sitemap.xml ครบทุกหน้า · /api ไม่ถูกเก็บ', async () => {
  const rb = await get('/robots.txt');
  assert.match(rb.body, /Disallow: \/api\//); assert.match(rb.body, /Sitemap: http:\/\/127\.0\.0\.1:\d+\/sitemap\.xml/);
  const sm = await get('/sitemap.xml');
  assert.match(sm.headers['content-type'], /xml/);
  const locs = [...sm.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  assert.deepStrictEqual(locs, ['/', ...PP.urls()]);
  assert.ok(locs.length >= 14);
});

test('ADSENSE_CLIENT → meta ยืนยันเว็บไซต์ในหน้าสาธารณะ · CONTACT_EMAIL แสดงในนโยบาย · APP_URL ใช้เป็น canonical', async () => {
  process.env.ADSENSE_CLIENT = 'ca-pub-1234567890123456';
  process.env.CONTACT_EMAIL = 'support@example.com';
  process.env.APP_URL = 'https://english-quest.example.com';
  const r = await get('/privacy');
  assert.match(r.body, /<meta name="google-adsense-account" content="ca-pub-1234567890123456" \/>/);
  assert.match(r.body, /mailto:support@example\.com/);
  assert.match(r.body, /<link rel="canonical" href="https:\/\/english-quest\.example\.com\/privacy"/);
  assert.match(r.body, /policies\.google\.com\/technologies\/partner-sites/, 'แจ้งเรื่องคุกกี้โฆษณาของ Google');
  process.env.ADSENSE_CLIENT = 'ca-pub-<script>'; process.env.CONTACT_EMAIL = '"><script>@x.com';
  const r2 = await get('/privacy');
  assert.ok(!r2.body.includes('google-adsense-account') && !r2.body.includes('<script>@'), 'ค่าผิดรูปแบบ = ไม่ใส่');
  delete process.env.APP_URL;
  // หน้าแอปมีลิงก์ไปหน้าสาธารณะ
  const idx = await get('/');
  assert.ok(idx.body.includes('href="/about"') && idx.body.includes('href="/learn"') && idx.body.includes('href="/privacy"'));
});
