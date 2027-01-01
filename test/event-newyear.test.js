/*
  v1.42.0 กิจกรรมปีใหม่ 2570 · Wish Lanterns (kind 'festival' เดิม · login: [] · โคม 7 ดวงเปิดวันละดวงตามเวลาไทย)
  ทดสอบ: ค่าเริ่มต้นวันจริง · ด่านล็อกก่อนวันเปิด (ฝั่งเซิร์ฟเวอร์) · จุดย้อนหลังได้ · 6 ข้อจากคำธีมปีใหม่ · ไม่ส่งเฉลย
  · รับ Coin ต่อโคม · ครบ 7 ดวง = กรอบ + ฉายา + ป้าย (ครั้งเดียว) · กรอบ/ฉายาซื้อไม่ได้ · แบนเนอร์อันแรก + นับโคมจริง · ไม่มีรางวัลตอนเที่ยงคืน
*/
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/eq_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-phase0';
const pool = require('../config/db');
const { createApp } = require('../app');
const ev = require('../services/events');
const cfg = require('../config/events');
const COS = require('../config/cosmetics');

const EID = 'newyear-2027';
const E = cfg.EVENT_BY_ID[EID];
const at = (iso) => ev._setNow(() => new Date(iso).getTime());

let server; let base;
function req(method, p, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const r = http.request(base + p, { method, headers }, (res) => {
      let buf = ''; res.on('data', (c) => { buf += c; });
      res.on('end', () => { let b = null; try { b = buf ? JSON.parse(buf) : null; } catch (_) { b = buf; } resolve({ status: res.statusCode, body: b }); });
    });
    r.on('error', reject); if (data) r.write(data); r.end();
  });
}
async function makeUser(prefix = 'ny') {
  const name = `${prefix}${Date.now() % 1e8}${Math.floor(Math.random() * 1e4)}`.slice(0, 20);
  const r = await req('POST', '/api/auth/register', { body: { username: name, email: `${name}@gmail.com`, password: 'password123' } });
  const me = await req('GET', '/api/auth/me', { token: r.body.token });
  return { token: r.body.token, id: me.body.user.id, name };
}
const state = (u) => req('GET', `/api/events/${EID}`, { token: u.token });
async function light(u, n, { wrong = false } = {}) {
  const s = await req('POST', `/api/events/${EID}/stages/ny${n}/start`, { token: u.token });
  assert.strictEqual(s.status, 200, JSON.stringify(s.body));
  const row = (await pool.query('SELECT questions FROM event_challenge_attempts WHERE id = $1', [s.body.attemptId])).rows[0];
  const answers = row.questions.map((x) => (x.kind === 'spell' ? x.answer : wrong ? (x.correctIndex + 1) % x.choices.length : x.correctIndex));
  const sub = await req('POST', `/api/events/${EID}/attempts/${s.body.attemptId}/submit`, { token: u.token, body: { answers } });
  return { start: s.body, row: row.questions, sub: sub.body };
}
const coinsOf = async (uid) => Number((await pool.query('SELECT COALESCE((SELECT balance FROM coin_wallets WHERE user_id = $1), 0) AS c', [uid])).rows[0].c);

test.before(async () => {
  await pool.query('SELECT 1');
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  await require('../services/avatar/catalog').syncCatalog(pool);
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.afterEach(() => ev._setNow(null));
test.after(async () => { await new Promise((r) => server.close(r)); await pool.end(); });

test('ตั้งค่า: 31 ธ.ค. 2569 – 10 ม.ค. 2570 เวลาไทย · โคม 7 ดวงเปิด 1–7 ม.ค. · คำธีมไม่ซ้ำ/ไม่มีแอลกอฮอล์ · รางวัลเป็น id ใหม่ที่ลงทะเบียนแล้ว', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'config', 'events.js'), 'utf8');
  assert.ok(src.includes("'2026-12-31T00:00:00+07:00'") && src.includes("'2027-01-11T00:00:00+07:00'"));
  assert.strictEqual(E.kind, 'festival'); assert.deepStrictEqual(E.login, []);
  const lan = E.quests.filter((q) => q.kind === 'stage');
  assert.deepStrictEqual(lan.map((q) => q.opensOn), ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07']);
  for (const q of lan) assert.strictEqual(Object.values(E.stages[q.stage].mix).reduce((a, b) => a + b, 0), 6, `${q.id} = 6 ข้อ`);
  const W = cfg.NEWYEAR_WORDS;
  assert.ok(W.length >= 30);
  assert.strictEqual(new Set(W.map((w) => w[0])).size, W.length, 'คำอังกฤษไม่ซ้ำ');
  assert.strictEqual(new Set(W.map((w) => w[1])).size, W.length, 'คำแปลไม่ซ้ำ (ตัวเลือกไม่กำกวม)');
  assert.ok(!W.some(([en]) => /champagne|wine|beer|alcohol|drunk|toast/i.test(en)), 'ไม่มีคำเกี่ยวกับแอลกอฮอล์');
  const ch = E.quests.find((q) => q.id === 'champion');
  assert.deepStrictEqual(ch.reward.cosmetics, ['pf_ny27_lantern', 'tt_ny27_spark']);
  for (const id of ch.reward.cosmetics) { assert.ok(COS.BY_ID[id], id); assert.strictEqual(COS.BY_ID[id].source, 'event'); assert.strictEqual(COS.BY_ID[id].price, null); }
  assert.ok(require('../config/achievements').find((a) => a.id === ch.reward.badge), 'ป้ายลงทะเบียนแล้ว');
  // ไม่มีรางวัลผูกกับเวลาเที่ยงคืน/การอยู่ดึก
  assert.ok(!E.quests.some((q) => /midnight|countdown/i.test(q.id)));
});

test('ก่อนเริ่ม/วันที่ 31 ธ.ค.: โคมทุกดวงล็อก (เซิร์ฟเวอร์ปฏิเสธการเริ่มด่าน) · 1 ม.ค. 00:00 เวลาไทย ดวงแรกเปิดทันที', async () => {
  const u = await makeUser();
  at('2026-12-30T12:00:00+07:00');
  assert.strictEqual((await state(u)).body.status, 'upcoming');
  assert.strictEqual((await req('POST', `/api/events/${EID}/stages/ny1/start`, { token: u.token })).status, 403);
  at('2026-12-31T23:59:30+07:00');
  let st = (await state(u)).body;
  assert.strictEqual(st.status, 'active'); assert.strictEqual(st.lanterns, true); assert.strictEqual(st.countdownTo, '2027-01-01T00:00:00+07:00');
  assert.ok(st.quests.filter((q) => q.kind === 'stage').every((q) => q.locked), 'ทุกดวงล็อก');
  const r = await req('POST', `/api/events/${EID}/stages/ny1/start`, { token: u.token });
  assert.strictEqual(r.status, 403); assert.strictEqual(r.body.code, 'STAGE_LOCKED'); assert.match(r.body.error || r.body.message, /1 ม\.ค\. 2570/);
  at('2027-01-01T00:00:05+07:00');   // = 31 ธ.ค. 17:00:05 UTC — ต้องยึดเวลาไทย
  st = (await state(u)).body;
  assert.deepStrictEqual(st.quests.filter((q) => q.kind === 'stage').map((q) => q.locked), [false, true, true, true, true, true, true]);
  assert.strictEqual((await req('POST', `/api/events/${EID}/stages/ny2/start`, { token: u.token })).status, 403, 'ดวงที่ 2 ยังไม่เปิด');
});

test('จุดโคม: 6 ข้อ ไม่ส่งเฉลย · คำธีมปีใหม่ · ตอบผิดไม่นับ · ผ่านแล้วรับ 15 Coin ครั้งเดียว', async () => {
  const u = await makeUser();
  at('2027-01-01T09:00:00+07:00');
  const bad = await light(u, 1, { wrong: true });
  assert.strictEqual(bad.start.questions.length, 6);
  assert.ok(bad.start.questions.every((x) => !('correctIndex' in x) && !('answer' in x)));
  const words = new Set(cfg.NEWYEAR_WORDS.flat());
  const th = bad.row.filter((x) => x.kind === 'theme');
  assert.ok(th.length >= 3 && th.every((x) => words.has(x.prompt)), 'คำถามธีมมาจากคำปีใหม่');
  assert.strictEqual(bad.sub.passed, false);
  assert.strictEqual((await req('POST', `/api/events/${EID}/quests/lantern1/claim`, { token: u.token })).status, 403);
  const ok = await light(u, 1);
  assert.strictEqual(ok.sub.passed, true, JSON.stringify(ok.sub));
  const c = await req('POST', `/api/events/${EID}/quests/lantern1/claim`, { token: u.token });
  assert.strictEqual(c.status, 200, JSON.stringify(c.body)); assert.strictEqual(c.body.coins, 15);
  const c0 = await coinsOf(u.id);
  assert.strictEqual(c0, c.body.balance);
  const tx = (await pool.query("SELECT amount FROM coin_transactions WHERE user_id = $1 AND type = 'EVENT_QUEST'", [u.id])).rows;
  assert.deepStrictEqual(tx.map((x) => Number(x.amount)), [15]);
  const [a, b] = await Promise.all([1, 2].map(() => req('POST', `/api/events/${EID}/quests/lantern1/claim`, { token: u.token })));
  assert.deepStrictEqual([a.status, b.status], [409, 409]);
  assert.strictEqual(await coinsOf(u.id), c0, 'กดซ้ำพร้อมกันไม่ได้เพิ่ม');
});

test('ขาดวันได้: วันที่ 9 ม.ค. (ช่วงเก็บตก) จุดครบ 7 ดวงย้อนหลัง → กรอบ + ฉายา + ป้าย ครั้งเดียว · สวมได้ · ซื้อด้วย Coin ไม่ได้', async () => {
  const u = await makeUser();
  // ซื้อก่อนได้ไหม → ไม่ได้
  const buy = await req('POST', '/api/cosmetics/purchase', { token: u.token, body: { itemId: 'pf_ny27_lantern' } });
  assert.ok(buy.status >= 400, `ซื้อไม่ได้ (${buy.status})`);
  at('2027-01-09T20:00:00+07:00');
  let st = (await state(u)).body;
  assert.ok(st.quests.filter((q) => q.kind === 'stage').every((q) => !q.locked), 'ทุกดวงเปิดแล้ว');
  assert.strictEqual(st.quests.find((q) => q.id === 'champion').canClaim, false);
  for (let n = 1; n <= 7; n += 1) assert.strictEqual((await light(u, n)).sub.passed, true, `ดวง ${n}`);
  st = (await state(u)).body;
  assert.strictEqual(st.quests.find((q) => q.id === 'champion').progress, 7);
  const c = await req('POST', `/api/events/${EID}/quests/champion/claim`, { token: u.token });
  assert.strictEqual(c.status, 200, JSON.stringify(c.body));
  assert.deepStrictEqual(c.body.cosmetics, ['pf_ny27_lantern', 'tt_ny27_spark']);
  assert.strictEqual(c.body.badge, 'newyear_lanterns_2027'); assert.strictEqual(c.body.coins, 50);
  assert.strictEqual((await req('POST', `/api/events/${EID}/quests/champion/claim`, { token: u.token })).status, 409);
  const own = (await pool.query("SELECT item_id, via FROM user_cosmetics WHERE user_id = $1 AND item_id LIKE '%ny27%' ORDER BY item_id", [u.id])).rows;
  assert.deepStrictEqual(own, [{ item_id: 'pf_ny27_lantern', via: 'event' }, { item_id: 'tt_ny27_spark', via: 'event' }]);
  const eq = await req('POST', '/api/cosmetics/equip', { token: u.token, body: { kind: 'title', itemId: 'tt_ny27_spark' } });
  assert.strictEqual(eq.status, 200, JSON.stringify(eq.body));
  const cat = (await req('GET', '/api/cosmetics', { token: u.token })).body;
  assert.ok(cat.items.find((x) => x.id === 'pf_ny27_lantern'), 'เจ้าของเห็นในตู้');
  const other = await makeUser();
  assert.ok(!(await req('GET', '/api/cosmetics', { token: other.token })).body.items.find((x) => x.id === 'pf_ny27_lantern'), 'คนที่ไม่มีไม่เห็นในร้าน');
});

test('หลังจบ (11 ม.ค.): เล่น/รับไม่ได้ · ของที่ได้ยังอยู่', async () => {
  const u = await makeUser();
  at('2027-01-11T00:00:01+07:00');
  assert.strictEqual((await state(u)).body.status, 'ended');
  assert.strictEqual((await req('POST', `/api/events/${EID}/stages/ny7/start`, { token: u.token })).status, 403);
});

test('แบนเนอร์: ระหว่างกิจกรรมอยู่ถัดจาก Hub ปีใหม่ 2570 · นับโคมที่จุดจริง · ใช้ภาพ newyearwish', async () => {
  const u = await makeUser();
  at('2027-01-02T10:00:00+07:00');
  await light(u, 1);
  const CAR = require('../services/eventCarousel');
  await req('GET', '/api/lobby/events', { token: u.token });   // สร้างแถวระบบ (จุดพักใจ/ประจำวัน) ด้วยเวลาจริงก่อน — ไม่ทิ้งแถววันที่อนาคตไว้ให้ไฟล์ทดสอบอื่น
  CAR._setNow(() => new Date('2027-01-02T10:00:00+07:00').getTime());
  let r;
  try { r = await req('GET', '/api/lobby/events', { token: u.token }); } finally { CAR._setNow(null); }
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  const all = r.body.events;
  // v1.43.0 Event Hub ปีใหม่ 2570 (new-year-2570) รวมกิจกรรมปีใหม่ทั้งหมด → อันแรก · โคมอธิษฐานตามมาเป็นอันที่สอง
  assert.strictEqual(all[0].id, 'new-year-2570', `อันแรก: ${all.map((s) => s.id).join(',')}`);
  assert.strictEqual(all[0].cta.nav, 'new-year');
  const slides = all.slice(1);
  assert.strictEqual(slides[0].id, EID, `อันที่สอง: ${all.map((s) => s.id).join(',')}`);
  assert.strictEqual(slides[0].progress.value, 1); assert.strictEqual(slides[0].progress.target, 7);
  assert.strictEqual(slides[0].cta.label, 'จุดโคมวันนี้');
  assert.match(slides[0].banner.desktop, /newyearwish-1280\.webp$/);
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', slides[0].banner.desktop)));
});

test('ร้าน Coin: แถบ "ปีใหม่ 2570" แสดงเฉพาะระหว่างกิจกรรม · มีฮู้ดดี้พลุ + เสื้อลายโคม + เสื้อคอนเฟตตี · ราคา/ธีมเดิมไม่เปลี่ยน · ซื้อได้หลังกิจกรรม', async () => {
  const u = await makeUser();
  at('2026-12-29T10:00:00+07:00');
  let r = await req('GET', '/api/avatar/shop?section=featured&page=1', { token: u.token });
  assert.ok(!r.body.collections.some((c) => c.id === 'newyear2570'), 'ยังไม่เริ่ม = ไม่มีแถบ');
  at('2027-01-03T10:00:00+07:00');
  r = await req('GET', '/api/avatar/shop?section=featured&page=1', { token: u.token });
  assert.strictEqual(r.body.collections[0].id, 'newyear2570', 'แถบปีใหม่อยู่หน้าสุด');
  r = await req('GET', '/api/avatar/shop?collection=newyear2570&page=1', { token: u.token });
  assert.deepStrictEqual(r.body.items.map((x) => x.id), ['top_print_fireworks', 'top_print_lantern', 'top_print_confetti']);
  const P = require('../config/avatarPrints').PRINT_BY_ID;
  for (const it of r.body.items) { assert.strictEqual(it.price, P[it.id].price); assert.strictEqual(it.purchasable, true); }
  const cat = (await req('GET', '/api/avatar/catalog', { token: u.token })).body.items;
  assert.strictEqual(cat.find((x) => x.id === 'top_print_lantern').collection, 'winter');
  assert.strictEqual(cat.find((x) => x.id === 'top_print_confetti').collection, 'street');
  at('2027-01-12T10:00:00+07:00');
  r = await req('GET', '/api/avatar/shop?section=featured&page=1', { token: u.token });
  assert.ok(!r.body.collections.some((c) => c.id === 'newyear2570'), 'จบแล้ว = แถบหาย');
  await pool.query("INSERT INTO coin_wallets (user_id, balance) VALUES ($1, 1000) ON CONFLICT (user_id) DO UPDATE SET balance = 1000", [u.id]);
  const b = await req('POST', '/api/avatar/purchase', { token: u.token, body: { itemId: 'top_print_lantern' } });
  assert.strictEqual(b.status, 200, JSON.stringify(b.body));
});
