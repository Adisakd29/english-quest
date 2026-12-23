/*
  v1.29.0 Daily Crossword — ทดสอบกับฐานข้อมูลจริง (eq_test) ผ่าน HTTP จริง · นาฬิกาเวลาไทยจำลองได้ (D._setNow)
    - ไฟล์ด่าน 7+ วัน × 2 ระดับผ่านการตรวจ: 6–8 คำ · ผังเชื่อมกัน · จุดตัดตรง · ไม่มีคำซ้ำ · ไม่มีคำบังเอิญ · คำใบ้ไทยไม่ซ้ำในด่าน · มีคำใบ้/นิยาม/ประโยคตัวอย่าง · approved
    - ไฟล์ draft / ไม่ผ่านการตรวจ ไม่เปิดให้เล่น · ผู้เล่นระดับเดียวกันได้ผังเดียวกัน
    - ไม่ส่งเฉลย/คำใบ้เสริม/ประโยคตัวอย่างก่อนถึงเวลา · ตรวจคำ: ขาดกี่ตัว / ผิด / ถูก · ช่องที่ล็อกแก้ไม่ได้
    - ตัวช่วย: ใบ้เพิ่ม + เปิด 1 ตัว → บันทึกว่าคำนั้นใช้ตัวช่วย
    - วันที่เวลาไทย · รอบใหม่ 00.00 · เล่นข้ามเที่ยงคืนจบได้ + EXP คิดตามวันที่ของด่าน · วันที่ผ่านไปแล้วที่ไม่ได้เริ่ม = ปิด
    - EXP ครั้งเดียวต่อบัญชีต่อวัน: อีกระดับ / ตรวจซ้ำ / หลายแท็บพร้อมกัน ไม่ได้ซ้ำ
    - หน้าเว็บ: ข้อความผ่าน esc() · ลงทะเบียนสคริปต์/การ์ดหน้าแรก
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
const G = require('../services/crossword/generator');
const D = require('../services/crossword/daily');
const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'data', 'daily-crossword');

let server; let base;
function req(method, p, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const r = http.request(base + p, { method, headers }, (res) => {
      let buf = ''; res.on('data', (c) => { buf += c; });
      res.on('end', () => resolve({ status: res.statusCode, body: buf ? JSON.parse(buf) : null }));
    });
    r.on('error', reject); if (data) r.write(data); r.end();
  });
}
async function makeUser(prefix = 'dc') {
  const name = `${prefix}${Date.now() % 1e7}${Math.floor(Math.random() * 1e4)}`.slice(0, 20);
  const r = await req('POST', '/api/auth/register', { body: { username: name, email: `${name}@gmail.com`, password: 'password123' } });
  const me = await req('GET', '/api/auth/me', { token: r.body.token });
  return { token: r.body.token, id: me.body.user.id };
}
const at = (iso) => D._setNow(() => Date.parse(iso));   // เวลา UTC (ไทย = +7)
const files = () => fs.readdirSync(DIR).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
const load = (date) => JSON.parse(fs.readFileSync(path.join(DIR, `${date}.json`), 'utf8'));
const cellsOf = (w) => Array.from({ length: w.len }, (_, k) => `${w.row + (w.dir === 'down' ? k : 0)},${w.col + (w.dir === 'across' ? k : 0)}`);
const full = (w) => Object.fromEntries(cellsOf(w).map((k, i) => [k, w.answer[i]]));
const P = (date, tier, x = '') => `/api/daily-crossword/${date}/${tier}${x}`;
const expRows = async (u) => (await pool.query("SELECT award_key, amount FROM exp_awards WHERE user_id = $1 AND award_key LIKE 'dcw:%' ORDER BY award_key", [u.id])).rows;

test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  await pool.query('TRUNCATE daily_crossword_puzzles RESTART IDENTITY CASCADE');
  D._resetSync();
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { D._setNow(null); await new Promise((r) => server.close(r)); await pool.end(); });

test('ไฟล์ด่าน: เตรียมล่วงหน้า ≥ 7 วัน × 2 ระดับ ผ่านการตรวจผังและเนื้อหาทั้งหมด', () => {
  const list = files();
  assert.ok(list.length >= 7, `มีด่าน ${list.length} วัน`);
  const dates = list.map((f) => f.slice(0, 10));
  for (let i = 1; i < dates.length; i += 1) assert.strictEqual(D.addDays(dates[i - 1], 1), dates[i], 'วันต่อเนื่อง ไม่มีวันขาด');
  const seen = { A: new Set(), B: new Set() };
  for (const f of list) {
    const d = load(f.slice(0, 10));
    assert.strictEqual(d.date, f.slice(0, 10));
    assert.strictEqual(d.review.status, 'approved', `${f} ผ่านการตรวจแล้ว`);
    for (const t of ['A', 'B']) {
      const z = d.tiers[t];
      assert.ok(z.theme && z.theme.th && z.theme.en, 'มีธีม');
      assert.deepStrictEqual(G.validate({ rows: z.rows, cols: z.cols, words: z.words }, { min: 6, max: 8, require: ['th', 'en', 'example'], uniqueClue: true }), [], `${f}:${t}`);
      const allowed = t === 'A' ? ['A1', 'A2'] : ['B1', 'B2'];
      for (const w of z.words) {
        assert.ok(allowed.includes(w.cefr), `${w.answer} อยู่ในระดับ ${allowed.join('/')} (${w.cefr})`);
        assert.ok(w.senseId, 'ผูกกับความหมายในคลังศัพท์');
        assert.ok(new RegExp(`\\b${w.answer.slice(0, Math.max(3, w.answer.length - 2))}`, 'i').test(w.example), `ประโยคตัวอย่างมีคำ ${w.answer}`);
        assert.ok(!seen[t].has(w.answer), `${w.answer} ไม่ซ้ำข้ามวัน`); seen[t].add(w.answer);
      }
    }
  }
});

test('validate() จับผังผิด: ไม่เชื่อมกัน · จุดตัดไม่ตรง · คำซ้ำ · คำบังเอิญ · คำซ้อนแนวเดียวกัน · คำใบ้ซ้ำ', () => {
  const W = (idx, num, dir, row, col, answer, th = `t${idx}`) => ({ idx, num, dir, row, col, len: answer.length, answer, th, en: 'definition here' });
  const good = { rows: 3, cols: 3, words: [W(0, 1, 'across', 0, 0, 'cat'), W(1, 1, 'down', 0, 0, 'cow')] };
  assert.deepStrictEqual(G.validate(good, { min: 2, max: 8 }), []);
  assert.ok(G.validate({ rows: 5, cols: 5, words: [W(0, 1, 'across', 0, 0, 'cat'), W(1, 2, 'across', 4, 0, 'dog')] }, { min: 2 }).some((e) => e.includes('ไม่เชื่อม')));
  assert.throws(() => G.cellsOf({ words: [W(0, 1, 'across', 0, 0, 'cat'), W(1, 1, 'down', 0, 0, 'dog')] }));
  assert.ok(G.validate({ rows: 3, cols: 3, words: [W(0, 1, 'across', 0, 0, 'cat'), W(1, 1, 'down', 0, 0, 'cat')] }, { min: 2 }).some((e) => e.includes('คำซ้ำ')));
  const acc = { rows: 3, cols: 4, words: [W(0, 1, 'across', 0, 0, 'cat'), W(1, 1, 'down', 0, 0, 'cow'), W(2, 2, 'down', 0, 1, 'ant')] };
  assert.ok(G.validate(acc, { min: 2 }).some((e) => e.includes('คำบังเอิญ')));
  const nested = { rows: 1, cols: 4, words: [W(0, 1, 'across', 0, 0, 'cart'), W(1, 1, 'across', 0, 0, 'car')] };
  assert.ok(G.validate(nested, { min: 2 }).some((e) => e.includes('แนวเดียวกัน')));
  const dupTh = { rows: 3, cols: 3, words: [W(0, 1, 'across', 0, 0, 'cat', 'ซื่อสัตย์'), W(1, 1, 'down', 0, 0, 'cow', 'ภักดี, ซื่อสัตย์')] };
  assert.ok(G.validate(dupTh, { min: 2, uniqueClue: true }).some((e) => e.includes('คำใบ้ซ้ำ')));
});

test('ไฟล์ draft / ไม่ผ่านการตรวจ ไม่เปิดให้เล่น · ไฟล์ approved เปิด', async () => {
  const r = await D.syncFiles({ log: false });
  assert.strictEqual(r.invalid.length, 0, JSON.stringify(r.invalid));
  assert.strictEqual(r.published, files().length * 2);
  // ไฟล์ชั่วคราว (ลบทิ้งท้ายเทสต์): วันหนึ่งเป็น draft · อีกวันผังเสีย (ตัวอักษรจุดตัดไม่ตรง)
  const src = load(files()[0].slice(0, 10));
  const draft = { ...src, date: '2099-01-01', review: { status: 'draft' } };
  const broken = JSON.parse(JSON.stringify({ ...src, date: '2099-01-02' }));
  broken.tiers.A.words[0].answer = broken.tiers.A.words[0].answer.split('').reverse().join('');
  const f1 = path.join(DIR, '2099-01-01.json'); const f2 = path.join(DIR, '2099-01-02.json');
  try {
    fs.writeFileSync(f1, JSON.stringify(draft)); fs.writeFileSync(f2, JSON.stringify(broken));
    const r2 = await D.syncFiles({ log: false });
    assert.ok(r2.invalid.some((x) => x.startsWith('2099-01-02.json:A')), 'ผังเสียถูกปฏิเสธ');
    assert.strictEqual(r2.draft, 2, 'draft 2 ระดับ');
    at('2099-01-01T03:00:00Z');
    const u = await makeUser();
    const ov = await req('GET', '/api/daily-crossword', { token: u.token });
    assert.ok(ov.body.tiers.every((t) => t.available === false), 'draft ไม่เปิดให้เล่น');
    assert.strictEqual((await req('GET', P('2099-01-01', 'A'), { token: u.token })).status, 404);
    at('2099-01-02T03:00:00Z');
    assert.strictEqual((await req('GET', P('2099-01-02', 'A'), { token: u.token })).status, 404, 'ผังเสียไม่เปิด');
    assert.strictEqual((await req('GET', P('2099-01-02', 'B'), { token: u.token })).status, 200, 'ระดับที่ผ่านการตรวจเปิดได้');
    // เปลี่ยน draft → approved แล้ว sync → เปิด
    fs.writeFileSync(f1, JSON.stringify({ ...draft, review: { status: 'approved' } }));
    await D.syncFiles({ log: false });
    at('2099-01-01T03:00:00Z');
    assert.strictEqual((await req('GET', P('2099-01-01', 'A'), { token: u.token })).status, 200);
  } finally {
    for (const f of [f1, f2]) if (fs.existsSync(f)) fs.unlinkSync(f);
    await pool.query("DELETE FROM daily_crossword_puzzles WHERE puzzle_date >= '2099-01-01'");
  }
  assert.strictEqual((await req('GET', '/api/daily-crossword')).status, 401);
});

test('ผังเดียวกันสำหรับทุกคนในระดับเดียวกัน · ไม่ส่งเฉลยก่อนตรวจถูก · ตรวจคำ ขาด/ผิด/ถูก · ช่องล็อก', async () => {
  const date = files()[1].slice(0, 10); at(`${date}T05:00:00Z`);
  const [a, b] = [await makeUser(), await makeUser()];
  const va = (await req('GET', P(date, 'A'), { token: a.token })).body;
  const vb = (await req('GET', P(date, 'A'), { token: b.token })).body;
  assert.deepStrictEqual(va.words.map((w) => [w.num, w.dir, w.row, w.col, w.len]), vb.words.map((w) => [w.num, w.dir, w.row, w.col, w.len]));
  const pz = load(date).tiers.A;
  const raw = JSON.stringify(va);
  assert.ok(va.words.every((w) => !('answer' in w) && !('en' in w) && !('example' in w)));
  for (const w of pz.words) assert.ok(!raw.includes(`:"${w.answer}"`), `ไม่มีคำตอบ ${w.answer}`);
  const w = pz.words[0]; const ks = cellsOf(w);
  const part = await req('POST', P(date, 'A', '/check'), { token: a.token, body: { idx: w.idx, cells: { [ks[0]]: w.answer[0] } } });
  assert.strictEqual(part.body.result, 'incomplete'); assert.strictEqual(part.body.missing, w.len - 1);
  const bad = { ...full(w), [ks[1]]: w.answer[1] === 'z' ? 'y' : 'z' };
  const wr = await req('POST', P(date, 'A', '/check'), { token: a.token, body: { idx: w.idx, cells: bad } });
  assert.strictEqual(wr.body.result, 'wrong'); assert.strictEqual(wr.body.view.progress.wrong, 1);
  assert.ok(!('answer' in wr.body.view.words[w.idx]));
  const ok = await req('POST', P(date, 'A', '/check'), { token: a.token, body: { idx: w.idx, cells: { [ks[1]]: w.answer[1].toUpperCase() } } });   // แก้แค่ตัวที่ผิด (ตัวใหญ่ก็รับ)
  assert.strictEqual(ok.body.result, 'correct'); assert.strictEqual(ok.body.word.answer, w.answer);
  assert.strictEqual(ok.body.view.words[w.idx].answer, w.answer); assert.ok(ok.body.view.words[w.idx].example);
  // ช่องของคำที่ถูกแล้วล็อก แก้ไม่ได้ · คีย์นอกผัง/ตัวอักษรอื่นถูกตัดทิ้ง
  await req('PUT', P(date, 'A', '/cells'), { token: a.token, body: { cells: { [ks[0]]: 'q', '99,99': 'a', [cellsOf(pz.words[1])[1]]: '1' } } });
  const again = (await req('GET', P(date, 'A'), { token: a.token })).body;
  assert.strictEqual(again.progress.cells[ks[0]], w.answer[0]);
  assert.ok(!('99,99' in again.progress.cells));
  assert.strictEqual((await req('PUT', P(date, 'A', '/cells'), { token: a.token, body: { cells: 'x' } })).status, 400);
  assert.strictEqual((await req('POST', P(date, 'Z', '/check'), { token: a.token, body: { idx: 0 } })).status, 400);
  // b ไม่เห็นความคืบหน้าของ a (แยกตามบัญชี)
  assert.deepStrictEqual((await req('GET', P(date, 'A'), { token: b.token })).body.progress.solved, []);
});

test('ตัวช่วย: ใบ้เพิ่ม + เปิด 1 ตัว → บันทึกว่าคำนั้นใช้ตัวช่วย · ตัวที่เปิดล็อก', async () => {
  const date = files()[2].slice(0, 10); at(`${date}T05:00:00Z`);
  const u = await makeUser(); const pz = load(date).tiers.B; const w = pz.words.find((x) => x.len >= 5);
  await req('GET', P(date, 'B'), { token: u.token });
  const e = await req('POST', P(date, 'B', '/hint'), { token: u.token, body: { idx: w.idx, kind: 'extra' } });
  assert.strictEqual(e.body.view.words[w.idx].en, w.en); assert.strictEqual(e.body.view.words[w.idx].helped, true);
  assert.ok(!('en' in e.body.view.words.find((x) => x.idx !== w.idx)), 'คำอื่นยังไม่เปิดคำใบ้เสริม');
  const l = await req('POST', P(date, 'B', '/hint'), { token: u.token, body: { idx: w.idx, kind: 'letter' } });
  const k = cellsOf(w)[l.body.pos];
  assert.strictEqual(l.body.view.progress.cells[k], w.answer[l.body.pos]);
  assert.ok(l.body.view.progress.locked.includes(k));
  await req('PUT', P(date, 'B', '/cells'), { token: u.token, body: { cells: { [k]: 'q' } } });
  assert.strictEqual((await req('GET', P(date, 'B'), { token: u.token })).body.progress.cells[k], w.answer[l.body.pos], 'ตัวที่เปิดแก้ไม่ได้');
  assert.strictEqual((await req('POST', P(date, 'B', '/hint'), { token: u.token, body: { idx: w.idx, kind: 'x' } })).status, 400);
  // ไขครบ → สรุปบอกคำที่ใช้ตัวช่วยคำเดียว
  let last;
  for (const x of pz.words) last = await req('POST', P(date, 'B', '/check'), { token: u.token, body: { idx: x.idx, cells: full(x) } });
  assert.strictEqual(last.body.finished, true);
  assert.deepStrictEqual(last.body.view.words.filter((x) => x.helped).map((x) => x.idx), [w.idx]);
  assert.ok(last.body.view.words.every((x) => x.answer && x.en && x.example));
  assert.strictEqual((await req('POST', P(date, 'B', '/hint'), { token: u.token, body: { idx: w.idx, kind: 'letter' } })).status, 409);
});

test('EXP 30 ครั้งเดียวต่อบัญชีต่อวัน: อีกระดับ / ตรวจซ้ำ / หลายแท็บพร้อมกัน ไม่ได้ซ้ำ', async () => {
  const date = files()[3].slice(0, 10); at(`${date}T05:00:00Z`);
  const u = await makeUser(); const d = load(date);
  await req('GET', P(date, 'A'), { token: u.token });
  const before = (await pool.query('SELECT exp FROM users WHERE id = $1', [u.id])).rows[0].exp;
  // ตรวจทุกคำพร้อมกัน 2 ชุด (จำลอง 2 แท็บ)
  const shots = [];
  for (let tab = 0; tab < 2; tab += 1) for (const x of d.tiers.A.words) shots.push(req('POST', P(date, 'A', '/check'), { token: u.token, body: { idx: x.idx, cells: full(x) } }));
  const rs = await Promise.all(shots);
  const fin = rs.filter((r) => r.body.finished);
  assert.strictEqual(fin.length, 1, 'จบด่านครั้งเดียว'); assert.strictEqual(fin[0].body.exp.gained, D.CFG.exp);
  // อีกระดับในวันเดียวกัน → ไม่ได้ EXP
  await req('GET', P(date, 'B'), { token: u.token });
  let lastB;
  for (const x of d.tiers.B.words) lastB = await req('POST', P(date, 'B', '/check'), { token: u.token, body: { idx: x.idx, cells: full(x) } });
  assert.strictEqual(lastB.body.finished, true); assert.strictEqual(lastB.body.exp.gained, 0); assert.strictEqual(lastB.body.exp.already, true);
  // ตรวจซ้ำหลังจบ
  const dup = await req('POST', P(date, 'A', '/check'), { token: u.token, body: { idx: 0, cells: full(d.tiers.A.words[0]) } });
  assert.strictEqual(dup.body.result, 'done');
  const after = (await pool.query('SELECT exp FROM users WHERE id = $1', [u.id])).rows[0].exp;
  assert.strictEqual(after - before, D.CFG.exp);
  assert.deepStrictEqual(await expRows(u), [{ award_key: `dcw:${date}`, amount: D.CFG.exp }]);
  const ov = (await req('GET', '/api/daily-crossword', { token: u.token })).body;
  assert.strictEqual(ov.exp.claimed, true); assert.strictEqual(ov.exp.amount, D.CFG.exp);
  assert.ok(ov.tiers.every((t) => t.status === 'done'));
});

test('เวลาไทย: รอบใหม่ 00.00 · เล่นข้ามเที่ยงคืนจบได้ + EXP เป็นของวันที่ด่าน · วันก่อนที่ไม่ได้เริ่ม = ปิด · วันหน้า = ยังไม่เปิด', async () => {
  const d1 = files()[4].slice(0, 10); const d2 = D.addDays(d1, 1);
  const u = await makeUser(); const v = await makeUser();
  at(`${d1}T16:59:59Z`);   // = d1 23:59:59 เวลาไทย
  assert.strictEqual(D.bkkDate(), d1);
  const ov1 = (await req('GET', '/api/daily-crossword', { token: u.token })).body;
  assert.strictEqual(ov1.today, d1);
  await req('GET', P(d1, 'A'), { token: u.token });   // เริ่มด่านก่อนเที่ยงคืน
  const w = load(d1).tiers.A.words[0];
  await req('POST', P(d1, 'A', '/check'), { token: u.token, body: { idx: w.idx, cells: full(w) } });
  at(`${d1}T17:00:01Z`);   // = d2 00:00:01 เวลาไทย
  assert.strictEqual(D.bkkDate(), d2);
  const ov2 = (await req('GET', '/api/daily-crossword', { token: u.token })).body;
  assert.strictEqual(ov2.today, d2);
  assert.ok(ov2.carry.some((c) => c.date === d1 && c.tier === 'A'), 'แจ้งด่านเมื่อวานที่ยังไม่จบ');
  assert.strictEqual(ov2.lastTier, 'A', 'จำระดับที่เล่นล่าสุด');
  // v ไม่ได้เริ่มด่าน d1 → ปิดแล้ว · ด่าน d2+1 ยังไม่เปิด
  assert.strictEqual((await req('GET', P(d1, 'A'), { token: v.token })).status, 410);
  assert.strictEqual((await req('GET', P(D.addDays(d2, 1), 'A'), { token: v.token })).status, 410);
  // u เล่นด่าน d1 ต่อจนจบ
  let last;
  for (const x of load(d1).tiers.A.words) last = await req('POST', P(d1, 'A', '/check'), { token: u.token, body: { idx: x.idx, cells: full(x) } });
  assert.strictEqual(last.body.finished, true); assert.strictEqual(last.body.exp.gained, D.CFG.exp);
  // ด่านของ d2 → ยังได้ EXP ของวัน d2 อีกครั้ง (คนละวัน)
  await req('GET', P(d2, 'B'), { token: u.token });
  let l2;
  for (const x of load(d2).tiers.B.words) l2 = await req('POST', P(d2, 'B', '/check'), { token: u.token, body: { idx: x.idx, cells: full(x) } });
  assert.strictEqual(l2.body.exp.gained, D.CFG.exp);
  assert.deepStrictEqual((await expRows(u)).map((r) => r.award_key), [`dcw:${d1}`, `dcw:${d2}`]);
  // ด่านที่จบแล้วของวันก่อน ยังเปิดดูสรุปได้
  const old = await req('GET', P(d1, 'A'), { token: u.token });
  assert.strictEqual(old.status, 200); assert.strictEqual(old.body.progress.completed, true);
});

test('ไม่เปลี่ยนผังด่านที่มีคนเล่นแล้ว แม้ไฟล์ถูกแก้', async () => {
  const date = files()[5].slice(0, 10); at(`${date}T05:00:00Z`);
  const u = await makeUser();
  await req('GET', P(date, 'A'), { token: u.token });
  await pool.query("UPDATE daily_crossword_puzzles SET content_hash = 'changed' WHERE puzzle_date = $1 AND tier = 'A'", [date]);
  const r = await D.syncFiles({ log: false });
  assert.ok(r.kept >= 1, 'คงฉบับเดิมไว้');
});

test('หน้าเว็บ: ข้อความผ่าน esc() · ลงทะเบียนสคริปต์ · การ์ดหน้าแรก · แป้นพิมพ์จริงใช้ e.code', () => {
  for (const f of ['public/js/daily-crossword.js', 'public/js/crossword-grid.js']) {
    const js = fs.readFileSync(path.join(ROOT, f), 'utf8');
    const htmlLines = js.split('\n').filter((l) => !l.includes('toast('));
    const raw = htmlLines.join('\n').match(/\$\{(?:[a-z]+\.)+(?:th|en|name|example|exampleTh|answer|label|theme|pos|msg)\}/g) || [];
    assert.deepStrictEqual(raw, [], `${f}: ค่าที่ไม่ผ่าน esc(): ${raw.join(', ')}`);
  }
  const grid = fs.readFileSync(path.join(ROOT, 'public/js/crossword-grid.js'), 'utf8');
  assert.ok(grid.includes("/^Key([A-Z])$/.exec(e.code"), 'อ่านตัวอักษรจาก e.code (แป้นภาษาไทยก็พิมพ์ได้)');
  for (const k of ['Backspace', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) assert.ok(grid.includes(`'${k}'`), k);
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.ok(html.includes('id="home-dcw-slot"') && html.includes('js/daily-crossword.js') && html.includes('js/crossword-grid.js'));
  assert.ok(html.indexOf('js/crossword-grid.js') < html.indexOf('js/crossword.js?'), 'โหลดตารางก่อนหน้า Crossword');
});
