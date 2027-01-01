/*
  v1.30.0 Picture Quest — ฐานข้อมูลจริง + HTTP จริง
    - ข้อมูลด่าน: 3 ฉาก · เป้าหมายตามข้อมูล (≥ 10) · ทุกชิ้นมีคำหลัก/คำตอบที่ยอมรับ/คำแปล/ประโยคตัวอย่าง · ภาพไม่มีตัวอักษร/ชื่อเฉลย/id ที่บอกคำตอบ
    - พื้นที่แตะ: พิกัดสัมพัทธ์ 0–1 · ใหญ่พอแตะ · จุดทดสอบการแตะอยู่ในชิ้นของตัวเองและไม่ถูกชิ้นที่วางทับบัง
    - ไม่ส่งเฉลยของชิ้นที่ยังไม่ตอบ · ตรวจ: หลายคำ/คำเรียกอื่น/ตัวพิมพ์/ช่องว่าง/ขีด · สะกดใกล้เคียง = บอกแต่ไม่นับ
    - ความคืบหน้าต่อบัญชี (เปิดใหม่ = เล่นต่อ) · คำใบ้บันทึก · จบด่าน = EXP ครั้งเดียว (ส่งซ้ำ/พร้อมกันหลายแท็บไม่ได้เพิ่ม) · เล่นซ้ำไม่ได้ EXP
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
const PQ = require('../services/pictureQuest');
const ROOT = path.join(__dirname, '..');

let server; let base;
function req(method, p, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const r = http.request(base + p, { method, headers }, (res) => { let buf = ''; res.on('data', (c) => { buf += c; }); res.on('end', () => resolve({ status: res.statusCode, body: buf ? JSON.parse(buf) : null })); });
    r.on('error', reject); if (data) r.write(data); r.end();
  });
}
async function makeUser() {
  const name = `pq${Date.now() % 1e7}${Math.floor(Math.random() * 1e4)}`.slice(0, 20);
  const r = await req('POST', '/api/auth/register', { body: { username: name, email: `${name}@gmail.com`, password: 'password123' } });
  const me = await req('GET', '/api/auth/me', { token: r.body.token });
  return { token: r.body.token, id: me.body.user.id };
}
const scenes = () => PQ._scenes();
// จุดอยู่ในรูปหลายเหลี่ยม (ray casting)
const inside = ([x, y], poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i]; const [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const area = (p) => Math.abs(p.reduce((s, [x, y], i) => { const [x2, y2] = p[(i + 1) % p.length]; return s + x * y2 - x2 * y; }, 0) / 2);

test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { await new Promise((r) => server.close(r)); await pool.end(); });

test('ข้อมูลด่าน: 8 ฉาก ≥ 10 ชิ้น · เนื้อหาครบ · ภาพไม่มีตัวอักษร/ชื่อเฉลย', () => {
  const S = scenes();
  assert.deepStrictEqual([...S.keys()], ['classroom', 'kitchen', 'bedroom', 'bathroom', 'living-room', 'garden', 'office', 'workbench']);
  for (const s of S.values()) {
    assert.ok(s.objects.length >= 10, `${s.id} ${s.objects.length} ชิ้น`);
    // ภาพเรนเดอร์จริง (webp ชื่อไฟล์มี hash · ไม่มีคำตอบในชื่อไฟล์) · ฝังเป็น <image> เท่านั้น
    assert.match(s.photo, /^\/assets\/picquest\/[a-z0-9]+\.[0-9a-f]{10}\.webp$/);
    const file = path.join(ROOT, 'public', s.photo); assert.ok(fs.existsSync(file), `${s.id}: มีไฟล์ภาพ`);
    assert.strictEqual(fs.readFileSync(file).subarray(8, 12).toString(), 'WEBP');
    assert.strictEqual(s.image, `<image href="${s.photo}" x="0" y="0" width="${s.view[0]}" height="${s.view[1]}" preserveAspectRatio="none"/>`);
    assert.deepStrictEqual(s.view, [1800, 1200]);
    assert.ok(!('svg' in s.objects[0]) && !('bg' in s), 'ไม่มีภาพวาด SVG เดิมค้าง');
    for (const o of s.objects) {
      assert.match(o.id, /^o\d+$/, 'id กลาง');
      assert.ok(o.word && o.accept.length && o.accept.map(PQ.norm).includes(PQ.norm(o.word)), `${o.word}: คำหลักอยู่ในคำตอบที่ยอมรับ`);
      assert.ok(/[ก-๙]/.test(o.th) && o.example.toLowerCase().includes(o.word.toLowerCase().split(' ')[0]) && /[ก-๙]/.test(o.exampleTh), `${o.word}: คำแปล + ประโยคตัวอย่าง`);
      assert.ok(!s.photo.toLowerCase().includes(o.word.toLowerCase().replace(/ /g, '')) && o.visiblePx >= 300, `${o.word}: ไม่มีคำตอบในชื่อไฟล์ · มองเห็นในภาพจริง (${o.visiblePx} px)`);
    }
    // คำตอบที่ยอมรับไม่ชนกันระหว่างชิ้นในด่านเดียวกัน (ยกเว้น board ที่ไม่ได้อยู่ฉากเดียวกัน)
    const seen = new Map();
    for (const o of s.objects) for (const a of o.accept.map(PQ.norm)) { assert.ok(!seen.has(a) || seen.get(a) === o.id, `${s.id}: "${a}" ซ้ำกับชิ้นอื่น`); seen.set(a, o.id); }
  }
});

test('พื้นที่แตะ: ใหญ่พอ · จุดทดสอบอยู่ในชิ้นตัวเอง และไม่ถูกชิ้นที่อยู่ลำดับหลังบัง', () => {
  for (const s of scenes().values()) {
    s.objects.forEach((o, i) => {
      const a = area(o.poly);
      assert.ok(a / (s.view[0] * s.view[1]) >= 0.0012, `${s.id}/${o.word}: พื้นที่ ${Math.round(a)} (เล็กเกินไป)`);   // ≈ 50×50 px ที่ภาพ 1800 px
      assert.ok(inside(o.tap, o.poly), `${s.id}/${o.word}: จุดทดสอบอยู่ในพื้นที่ตัวเอง`);
      for (const later of s.objects.slice(i + 1)) assert.ok(!inside(o.tap, later.poly), `${s.id}/${o.word}: จุดทดสอบถูก ${later.word} บัง`);
    });
  }
});

test('ตรวจคำตอบ: หลายคำ · คำเรียกอื่น · ตัวพิมพ์/ช่องว่าง/ขีด/a-the · สะกดใกล้เคียงไม่นับ', () => {
  const S = scenes(); const ob = (sid, w) => S.get(sid).objects.find((o) => o.word === w);
  const iron = ob('workbench', 'soldering iron');
  assert.strictEqual(PQ.judge(iron, '  Soldering   IRON ').correct, true);
  assert.strictEqual(PQ.judge(iron, 'a soldering iron').correct, true);
  assert.strictEqual(PQ.judge(iron, 'soldering-iron').correct, true);
  assert.deepStrictEqual(PQ.judge(iron, 'soldring iron'), { correct: false, near: true });
  assert.deepStrictEqual(PQ.judge(iron, 'hammer'), { correct: false, near: false });
  assert.strictEqual(PQ.judge(ob('kitchen', 'refrigerator'), 'Fridge').correct, true);
  assert.strictEqual(PQ.judge(ob('kitchen', 'cutting board'), 'chopping board').correct, true);
  assert.strictEqual(PQ.judge(ob('classroom', 'trash can'), 'rubbish bin').correct, true);
  assert.strictEqual(PQ.judge(ob('classroom', 'trash can'), 'trashcan').correct, true);
  assert.strictEqual(PQ.judge(ob('workbench', 'LED'), 'light-emitting diode').correct, true);
  assert.strictEqual(PQ.judge(ob('workbench', 'LED'), 'led').correct, true);
  assert.strictEqual(PQ.judge(ob('kitchen', 'knife'), "chef's knife").correct, true);
  assert.strictEqual(PQ.judge(ob('kitchen', 'spoon'), 'fork').correct, false, 'ส้อมไม่ใช่ช้อน');
  assert.strictEqual(PQ.judge(ob('kitchen', 'knife'), 'knif').near, true);
  assert.deepStrictEqual(PQ.hintOf(iron), { first: 'S', letters: 13, pattern: 'S________  ____' });
});

test('API: ต้องล็อกอิน · ไม่ส่งเฉลยชิ้นที่ยังไม่ตอบ · พื้นที่แตะเป็นพิกัดสัมพัทธ์', async () => {
  assert.strictEqual((await req('GET', '/api/picture-quest')).status, 401);
  const u = await makeUser();
  const ov = await req('GET', '/api/picture-quest', { token: u.token });
  assert.deepStrictEqual(ov.body.scenes.map((s) => [s.id, s.total, s.found, s.completed]), ['classroom', 'kitchen', 'bedroom', 'bathroom', 'living-room', 'garden', 'office', 'workbench'].map((id) => [id, 12, 0, false]));
  const d = (await req('GET', '/api/picture-quest/kitchen', { token: u.token })).body;
  assert.strictEqual(d.objects.length, 12); assert.deepStrictEqual(d.view, [1800, 1200]); assert.match(d.image, /^<image href="\/assets\/picquest\/kitchen\.[0-9a-f]+\.webp"/);
  const s = JSON.stringify(d.objects);
  assert.ok(!/"word"|"accept"|"th"|"example"/.test(s), 'ไม่มีเฉลยในข้อมูลชิ้นที่ยังไม่ตอบ');
  for (const w of ['refrigerator', 'fridge', 'kettle', 'spoon']) assert.ok(!s.toLowerCase().includes(w), w);
  assert.ok(d.objects.every((o) => o.area.every(([x, y]) => x >= -0.02 && x <= 1.02 && y >= -0.02 && y <= 1.02)));
  assert.strictEqual((await req('GET', '/api/picture-quest/nope', { token: u.token })).status, 404);
  assert.strictEqual((await req('POST', '/api/picture-quest/kitchen/answer', { token: u.token, body: { obj: 'o99', text: 'x' } })).status, 400);
  assert.strictEqual((await req('POST', '/api/picture-quest/kitchen/answer', { token: u.token, body: { obj: 'o1', text: '   ' } })).status, 400);
});

test('เล่นจริง: ผิด/ใกล้เคียง/ใบ้/ถูก · เล่นต่อหลังเปิดใหม่ · ถูกแต่ละชิ้น = EXP · จบ = โบนัสครั้งเดียว · หลายแท็บ · เล่นซ้ำไม่ได้ EXP', async () => {
  const u = await makeUser();
  const s = scenes().get('classroom');
  const P = '/api/picture-quest/classroom';
  const o1 = s.objects.find((o) => o.word === 'whiteboard'); const i1 = s.objects.indexOf(o1);
  const w = await req('POST', `${P}/answer`, { token: u.token, body: { obj: o1.id, text: 'blackboardz' } });
  assert.deepStrictEqual(w.body, { correct: false, near: false });
  const n = await req('POST', `${P}/answer`, { token: u.token, body: { obj: o1.id, text: 'whitebord' } });
  assert.deepStrictEqual(n.body, { correct: false, near: true });
  const h = await req('POST', `${P}/hint`, { token: u.token, body: { obj: o1.id } });
  assert.strictEqual(h.body.hint.first, 'W');
  const c = await req('POST', `${P}/answer`, { token: u.token, body: { obj: o1.id, text: 'Whiteboard' } });
  assert.strictEqual(c.body.correct, true); assert.strictEqual(c.body.word, 'whiteboard'); assert.strictEqual(c.body.hinted, true); assert.strictEqual(c.body.found, 1);
  assert.strictEqual(c.body.exp.gained, PQ.EXP_PER_OBJECT, 'ทายถูกชิ้นแรก = ได้ EXP ทันที');
  // ตอบซ้ำชิ้นเดิมไม่นับเพิ่ม
  const again = (await req('POST', `${P}/answer`, { token: u.token, body: { obj: o1.id, text: 'board' } })).body;
  assert.strictEqual(again.found, 1); assert.strictEqual(again.exp.gained, 0, 'ตอบชิ้นเดิมซ้ำไม่ได้ EXP');
  // เปิดใหม่ (รีเฟรช) = เล่นต่อ · ชิ้นที่ตอบแล้วมีคำ/คำแปล · คำใบ้ยังอยู่
  const d = (await req('GET', P, { token: u.token })).body;
  assert.strictEqual(d.objects[i1].found, true); assert.strictEqual(d.objects[i1].word, 'whiteboard'); assert.ok(d.objects[i1].hint);
  const other = d.objects.find((o, k) => k !== i1); assert.ok(!other.found && !('word' in other));
  // ตอบที่เหลือ (ชิ้นสุดท้ายส่งพร้อมกัน 4 คำขอ = เปิดหลายแท็บ)
  const exp0 = (await pool.query('SELECT exp FROM users WHERE id = $1', [u.id])).rows[0].exp;
  const last = s.objects.filter((o) => o !== o1).pop();
  for (const o of s.objects.filter((x) => x !== o1 && x !== last)) assert.strictEqual((await req('POST', `${P}/answer`, { token: u.token, body: { obj: o.id, text: o.accept[o.accept.length - 1] } })).body.correct, true, o.word);
  const rs = await Promise.all(Array.from({ length: 4 }, () => req('POST', `${P}/answer`, { token: u.token, body: { obj: last.id, text: last.word.toUpperCase() } })));
  assert.ok(rs.every((r) => r.body.correct && r.body.done));
  // 4 แท็บพร้อมกัน: EXP ชิ้นสุดท้าย + โบนัสจบด่าน ได้รวมครั้งเดียว
  const gained = rs.map((r) => r.body.exp.gained);
  assert.strictEqual(gained.reduce((a, b) => a + b, 0), PQ.EXP_PER_OBJECT + PQ.EXP_CLEAR_BONUS, `EXP ครั้งเดียว ${gained}`);
  const exp1 = (await pool.query('SELECT exp FROM users WHERE id = $1', [u.id])).rows[0].exp;
  assert.strictEqual(exp1 - exp0, 11 * PQ.EXP_PER_OBJECT + PQ.EXP_CLEAR_BONUS);
  const sum = rs.find((r) => r.body.summary).body.summary;
  assert.strictEqual(sum.length, 12); assert.ok(sum.every((x) => x.word && x.th && x.example)); assert.strictEqual(sum.find((x) => x.word === 'whiteboard').hinted, true);
  const ov = (await req('GET', '/api/picture-quest', { token: u.token })).body.scenes[0];
  assert.deepStrictEqual([ov.found, ov.completed, ov.expEarned, ov.exp], [12, true, 46, 46]);
  // เล่นซ้ำ: รีเซ็ตความคืบหน้า แต่จบอีกครั้งไม่ได้ EXP
  const rp = await req('POST', `${P}/replay`, { token: u.token });
  assert.ok(rp.body.objects.every((o) => !o.found)); assert.strictEqual(rp.body.completed, true);
  for (const o of s.objects) await req('POST', `${P}/answer`, { token: u.token, body: { obj: o.id, text: o.word } });
  const exp2 = (await pool.query('SELECT exp FROM users WHERE id = $1', [u.id])).rows[0].exp;
  assert.strictEqual(exp2, exp1, 'เล่นซ้ำไม่ได้ EXP');
  // เล่นซ้ำด่านที่ยังไม่จบไม่ได้
  assert.strictEqual((await req('POST', '/api/picture-quest/kitchen/replay', { token: u.token })).status, 409);
});

test('หน้าเว็บ: ลงทะเบียนหน้าจอ/เส้นทาง/การ์ดล็อบบี้/การ์ดหน้าเล่น · ข้อความผ่าน esc', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  for (const k of ['id="screen-picquest"', 'js/picture-quest.js', 'css/picture-quest.css', 'id="home-pq-slot"', 'data-nav-to="picquest"']) assert.ok(html.includes(k), k);
  const app = fs.readFileSync(path.join(ROOT, 'public', 'js', 'app.js'), 'utf8');
  assert.match(app, /picquest:\s+\{ screen: 'screen-picquest'/); assert.match(app, /case 'picquest':/);
  const js = fs.readFileSync(path.join(ROOT, 'public', 'js', 'picture-quest.js'), 'utf8');
  const risky = [...js.matchAll(/\$\{(?:[a-zA-Z]+\.)+(word|th|example|exampleTh|title|titleTh|message|cefr)\}/g)].map((m) => m[0]);
  assert.deepStrictEqual(risky, []);
  const icons = fs.readFileSync(path.join(ROOT, 'public', 'assets', 'icons', 'icons.svg'), 'utf8');
  for (const id of [...js.matchAll(/ICON\('([a-z0-9-]+)'/g)].map((m) => m[1])) assert.ok(icons.includes(`id="${id}"`), `ไอคอน ${id}`);
});
