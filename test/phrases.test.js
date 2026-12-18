/*
  v1.32.0 Collocations + Phrasal Verbs — ข้อมูลจริง + ฐานข้อมูลจริง + HTTP จริง
  - ข้อมูล: ชุด 8–12 · ID ไม่ซ้ำ ≤ 32 · ตัวลวงไม่อยู่ในคำตอบที่ถูก · phrasal แยก ID ตามความหมาย · หลักฐานในคลังข้อความ (evidence.json)
  - เรียน → ฝึก → ผล → ทบทวน · ตอบผิดแล้วทบทวน · เล่นต่อหลังรีเฟรช · EXP ตามเกณฑ์ Oxford (15/5/3 · 20 ชม.) · ตอบซ้ำ/หลายแท็บได้ครั้งเดียว
  - เรียงคำ: รับทุกลำดับที่ถูก (turn down the volume / turn the volume down) · สรรพนามต้องอยู่กลาง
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
const P = require('../services/phrases');

let server; let base;
function req(method, p, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const r = http.request(base + p, { method, headers }, (res) => {
      let buf = ''; res.on('data', (c) => { buf += c; });
      res.on('end', () => { let b = buf; try { b = buf ? JSON.parse(buf) : null; } catch (_) { /* text */ } resolve({ status: res.statusCode, body: b }); });
    });
    r.on('error', reject); if (data) r.write(data); r.end();
  });
}
async function makeUser() {
  const name = `ph${Date.now() % 1e7}${Math.floor(Math.random() * 1e4)}`.slice(0, 20);
  const r = await req('POST', '/api/auth/register', { body: { username: name, email: `${name}@gmail.com`, password: 'password123' } });
  const me = await req('GET', '/api/auth/me', { token: r.body.token });
  return { token: r.body.token, id: me.body.user.id };
}
const expOf = async (u) => Number((await pool.query('SELECT exp FROM users WHERE id = $1', [u.id])).rows[0].exp);
/** คำตอบที่ถูกของข้อ (จากข้อมูลฝั่งเซิร์ฟเวอร์ — หน้าเว็บไม่ได้รับเฉลย) */
function rightAnswer(bank, q) {
  const it = P.load()[bank].items.get(q.itemId);
  if (q.type === 'type') return it.accept[0];
  if (q.type === 'order') return it.order.accept[0].map((t) => q.chips.indexOf(t));
  if (q.type === 'mean') return it.th;
  return bank === 'collocations' ? it.accept[0] : it.verb;
}
function wrongAnswer(bank, q) {
  if (q.type === 'type') return 'zzz';
  if (q.type === 'order') return q.chips.map((_, i) => i).reverse();
  return q.options.find((o) => o !== rightAnswer(bank, q));
}

test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { await new Promise((r) => server.close(r)); await pool.end(); });

test('ข้อมูล: 8 ชุดต่อโหมด (v1.36.1) · ชุดละ 8–12 · ID ≤ 32 · ตัวลวงไม่ใช่คำตอบ · phrasal แยกความหมาย · หลักฐานใช้จริง', () => {
  const D = P.load();
  for (const bank of ['collocations', 'phrasal']) {
    assert.strictEqual(D[bank].list.length, 8, bank);
    for (const s of D[bank].list) {
      assert.ok(s.items.length >= 8 && s.items.length <= 12, `${s.id} ${s.items.length}`);
      assert.ok(['basic', 'mid'].includes(s.tier) && s.tierTh, 'ระดับชุด (ความยากของแอป ไม่อ้าง CEFR)');
      for (const it of s.items) {
        assert.ok(it.id.length <= 32 && it.th && it.example && it.exampleTh, it.id);
        if (bank === 'collocations') {
          assert.ok(it.example.toLowerCase().includes(it.key) || it.accept.some((a) => it.example.toLowerCase().includes(a)), `${it.id} ตัวอย่างมีคำที่สอน`);
          assert.ok(!it.wrong.some((w) => it.accept.map(P.norm).includes(P.norm(w))), `${it.id} ตัวลวงอยู่ในคำตอบที่ถูก`);
        }
      }
    }
  }
  // turn down / take off / pick up: 1 ความหมาย = 1 ID
  const pv = [...D.phrasal.items.values()];
  for (const v of ['turn down', 'take off', 'pick up']) {
    const senses = pv.filter((x) => x.verb === v);
    assert.strictEqual(senses.length, 2, v); assert.notStrictEqual(senses[0].th, senses[1].th);
  }
  const ev = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'phrase-banks', 'evidence.json'), 'utf8'));
  assert.ok(ev.words > 1e6, 'คลังข้อความ > 1 ล้านคำ');
  for (const it of D.collocations.items.values()) { const e = ev.collocations[it.id]; assert.ok(e && e.hits > 0, `หลักฐาน ${it.id}`); for (const [w, h] of Object.entries(e.wrongHits || {})) assert.ok(h === 0 || h * 3 <= e.hits, `ตัวลวง ${it.id}/${w}`); }
  for (const it of D.phrasal.items.values()) assert.ok(ev.phrasal[it.id] && ev.phrasal[it.id].hits > 0 && ev.phrasal[it.id].atlasSenses > 0, `หลักฐาน ${it.id}`);
});

test('ตรวจคำตอบ: เรียงคำรับทุกลำดับที่ถูก · สรรพนามต้องอยู่กลาง · พิมพ์รับคำที่ใช้ได้ทั้งหมด · ตัวลวงผิด', () => {
  const ex = P.build('phrasal', 'pv-turn-down-volume', 'order', 's1');
  const idx = (words) => words.map((w) => ex.chips.findIndex((c) => c.t === w));
  assert.ok(P.check('phrasal', ex, idx(['Could', 'you', 'turn', 'down', 'the volume'])).correct);
  assert.ok(P.check('phrasal', ex, idx(['Could', 'you', 'turn', 'the volume', 'down'])).correct);
  assert.ok(!P.check('phrasal', ex, idx(['Could', 'you', 'down', 'turn', 'the volume'])).correct);
  const pr = P.build('phrasal', 'pv-turn-off', 'order', 's2');
  const ip = (words) => words.map((w) => pr.chips.findIndex((c) => c.t === w));
  assert.ok(P.check('phrasal', pr, ip(['Can', 'you', 'turn', 'it', 'off'])).correct, 'turn it off');
  assert.ok(!P.check('phrasal', pr, ip(['Can', 'you', 'turn', 'off', 'it'])).correct, 'turn off it = ผิด');
  const ins = P.build('phrasal', 'pv-look-for', 'order', 's3');
  assert.strictEqual(P.load().phrasal.items.get('pv-look-for').order.accept.length, 1, 'แยกไม่ได้ = ลำดับเดียว');
  assert.ok(ins.chips.length > 3);
  const ty = P.build('collocations', 'col-take-a-shower', 'type', 's');
  assert.ok(P.check('collocations', ty, ' Take ').correct && P.check('collocations', ty, 'have').correct, 'take/have a shower');
  assert.ok(!P.check('collocations', ty, 'do').correct);
  const pk = P.build('collocations', 'col-make-a-mistake', 'pick', 's');
  assert.deepStrictEqual(pk.options.slice().sort(), ['do', 'give', 'make', 'take']);
  assert.ok(P.check('collocations', pk, 'make').correct && !P.check('collocations', pk, 'do').correct);
  // turn down สองความหมาย: ความหมายจากบริบทมีอีกความหมายเป็นตัวลวง
  const mn = P.build('phrasal', 'pv-turn-down-volume', 'mean', 's');
  assert.ok(mn.options.includes(P.load().phrasal.items.get('pv-turn-down-offer').th), 'ตัวลวง = อีกความหมายของ turn down');
  // ตัวเลือกภาษาไทย: ทุกตัวลวงต้องผิด (กันบั๊ก norm ตัดอักษรไทยแล้วทุกข้อเท่ากัน)
  for (const bank of ['collocations', 'phrasal']) for (const it of P.load()[bank].items.values()) {
    const m = P.build(bank, it.id, 'mean', 'x');
    assert.deepStrictEqual(m.options.filter((o) => P.check(bank, m, o).correct), [it.th], `${it.id} mean`);
    const t = P.build(bank, it.id, bank === 'collocations' ? 'pick' : 'fill', 'x');
    assert.strictEqual(t.options.filter((o) => P.check(bank, t, o).correct).length, 1, `${it.id} pick/fill`);
    if (bank === 'collocations') assert.ok(!P.check(bank, P.build(bank, it.id, 'type', 'x'), 'ล้างจาน').correct);
  }
});

test('เรียน → ฝึก → ผล → ทบทวน: ตอบผิดแล้วทบทวน · เล่นต่อหลังรีเฟรช · EXP ตามเกณฑ์ Oxford · ตอบซ้ำได้ครั้งเดียว', async () => {
  const u = await makeUser();
  assert.strictEqual((await req('GET', '/api/phrases/collocations')).status, 401);
  const ov = await req('GET', '/api/phrases/collocations', { token: u.token });
  assert.strictEqual(ov.status, 200); assert.strictEqual(ov.body.sets.length, 8, 'v1.36.1 เพิ่มชุดใหม่ 4 ชุด'); assert.strictEqual(ov.body.reviewCount, 0);
  const det = await req('GET', '/api/phrases/collocations/sets/col-daily', { token: u.token });
  assert.strictEqual(det.body.items.length, 10); assert.ok(det.body.items.every((x) => x.status === 'new' && x.example && x.exampleTh));
  // เริ่มรอบ: ข้อมีครบทุกรายการ · ไม่มีเฉลยในข้อมูลที่ส่งไปหน้าเว็บ
  const st = await req('POST', '/api/phrases/collocations/sets/col-daily/start', { token: u.token, body: {} });
  assert.strictEqual(st.status, 200); const ses = st.body;
  assert.strictEqual(ses.questions.length, 10);
  assert.deepStrictEqual(new Set(ses.questions.map((q) => q.type)), new Set(['pick', 'mean']), 'v1.36.1 ทุกข้อเป็น 4 ตัวเลือก (เลือกคำ · ความหมาย)');
  for (const q of ses.questions) { assert.strictEqual(q.options.length, 4, q.key); assert.strictEqual(new Set(q.options).size, 4, `ตัวเลือกไม่ซ้ำ ${q.key}`); }
  assert.ok(!JSON.stringify(ses).includes('"answer"') && !JSON.stringify(ses).includes('"accept"'), 'ไม่มีเฉลยก่อนตอบ');
  const e0 = await expOf(u);
  const [q1, q2, q3] = ses.questions;
  const a1 = await req('POST', `/api/phrases/session/${ses.sessionId}/answer`, { token: u.token, body: { key: q1.key, answer: rightAnswer('collocations', q1) } });
  assert.ok(a1.body.correct); assert.strictEqual(a1.body.exp, 15, 'ถูกครั้งแรก +15');
  // ตอบซ้ำข้อเดิม (กดซ้ำ/อีกแท็บ) = ไม่นับซ้ำ
  const again = await req('POST', `/api/phrases/session/${ses.sessionId}/answer`, { token: u.token, body: { key: q1.key, answer: rightAnswer('collocations', q1) } });
  assert.strictEqual(again.body.counted, false); assert.strictEqual(again.body.exp, 0);
  const a2 = await req('POST', `/api/phrases/session/${ses.sessionId}/answer`, { token: u.token, body: { key: q2.key, answer: wrongAnswer('collocations', q2) } });
  assert.strictEqual(a2.body.correct, false, JSON.stringify([q2, wrongAnswer('collocations', q2), a2.body])); assert.strictEqual(a2.body.exp, 3, 'ผิดครั้งแรก +3 (เกณฑ์ Oxford)');
  assert.ok(a2.body.answer && a2.body.full && a2.body.fullTh, 'เฉลย + ประโยคเต็ม + คำแปล');
  // หลายแท็บส่งข้อเดียวกันพร้อมกัน → นับครั้งเดียว
  const many = await Promise.all([1, 2, 3].map(() => req('POST', `/api/phrases/session/${ses.sessionId}/answer`, { token: u.token, body: { key: q3.key, answer: rightAnswer('collocations', q3) } })));
  assert.strictEqual(many.filter((r) => r.body.counted).length, 1);
  assert.strictEqual(await expOf(u), e0 + 15 + 3 + 15, 'EXP รวมบัญชีเดียวกัน (users.exp)');
  // "รีเฟรช": เริ่มชุดเดิมอีกครั้ง = รอบเดิม เล่นต่อจากข้อที่ 4
  const res2 = await req('POST', '/api/phrases/collocations/sets/col-daily/start', { token: u.token, body: {} });
  assert.strictEqual(res2.body.sessionId, ses.sessionId); assert.strictEqual(res2.body.resumed, true);
  assert.strictEqual(Object.keys(res2.body.answered).length, 3);
  const gs = await req('GET', `/api/phrases/session/${ses.sessionId}`, { token: u.token });
  assert.strictEqual(Object.keys(gs.body.answered).length, 3);
  const ov2 = await req('GET', '/api/phrases/collocations', { token: u.token });
  assert.deepStrictEqual(ov2.body.sets.find((s) => s.id === 'col-daily').resume, { sessionId: ses.sessionId, answered: 3, total: 10 });
  // ตอบที่เหลือถูกหมด → ผล
  for (const q of ses.questions.slice(3)) await req('POST', `/api/phrases/session/${ses.sessionId}/answer`, { token: u.token, body: { key: q.key, answer: rightAnswer('collocations', q) } });
  const fin = await req('POST', `/api/phrases/session/${ses.sessionId}/finish`, { token: u.token, body: {} });
  assert.deepStrictEqual([fin.body.total, fin.body.correct, fin.body.wrongCount], [10, 9, 1]);
  assert.strictEqual(fin.body.exp, 15 * 9 + 3, 'EXP ในรอบ');
  assert.strictEqual(fin.body.results.find((r) => r.key === q2.key).correct, false);
  // หน้าเลือกชุด: มีรายการรอทบทวน 1 (ข้อที่ผิด)
  const ov3 = await req('GET', '/api/phrases/collocations', { token: u.token });
  assert.strictEqual(ov3.body.reviewCount, 1); assert.strictEqual(ov3.body.sets.find((s) => s.id === 'col-daily').learned, 9);
  // ทบทวนข้อที่ผิด → ตอบถูก = รายการนี้ "เรียนผ่าน" ครั้งแรก +15 · ไม่ต้องรอทบทวนแล้ว
  const rv = await req('POST', '/api/phrases/collocations/review', { token: u.token, body: { sessionId: ses.sessionId } });
  assert.strictEqual(rv.status, 200); assert.strictEqual(rv.body.kind, 'review');
  assert.deepStrictEqual(rv.body.questions.map((q) => q.itemId), [q2.itemId]);
  assert.notStrictEqual(rv.body.questions[0].type, q2.type, 'ทบทวนด้วยชนิดข้อต่างจากเดิม');
  const ra = await req('POST', `/api/phrases/session/${rv.body.sessionId}/answer`, { token: u.token, body: { key: rv.body.questions[0].key, answer: rightAnswer('collocations', rv.body.questions[0]) } });
  assert.ok(ra.body.correct); assert.strictEqual(ra.body.exp, 15);
  assert.strictEqual((await req('GET', '/api/phrases/collocations', { token: u.token })).body.reviewCount, 0);
  // เล่นชุดเดิมซ้ำทันที: ถูกอีก = ไม่ได้ EXP (รายการเดิมภายใน 20 ชม.) — กันให้ซ้ำ
  const re = await req('POST', '/api/phrases/collocations/sets/col-daily/start', { token: u.token, body: { restart: true } });
  assert.notStrictEqual(re.body.sessionId, ses.sessionId);
  const rq = re.body.questions[0];
  const rr = await req('POST', `/api/phrases/session/${re.body.sessionId}/answer`, { token: u.token, body: { key: rq.key, answer: rightAnswer('collocations', rq) } });
  assert.ok(rr.body.correct); assert.strictEqual(rr.body.exp, 0); assert.strictEqual(rr.body.noExpReason, 'cooldown');
  // ความคืบหน้าแยกจาก Oxford
  assert.strictEqual(Number((await pool.query('SELECT COUNT(*) FROM word_progress WHERE user_id = $1', [u.id])).rows[0].count), 0);
  assert.ok(Number((await pool.query("SELECT COUNT(*) FROM phrase_progress WHERE user_id = $1 AND bank = 'collocations'", [u.id])).rows[0].count) >= 10);
  // ของคนอื่นใช้ไม่ได้
  const other = await makeUser();
  assert.strictEqual((await req('GET', `/api/phrases/session/${ses.sessionId}`, { token: other.token })).status, 404);
});

test('Phrasal Verbs: เรียงคำ/เติมคำ/ความหมาย · turn down สองความหมายบันทึกแยก · ทบทวนทั้งโหมด', async () => {
  const u = await makeUser();
  const det = await req('GET', '/api/phrases/phrasal/sets/pv-daily', { token: u.token });
  const td = det.body.items.find((x) => x.id === 'pv-turn-down-volume');
  assert.deepStrictEqual(td.demo.map((d) => [d.text, d.ok]), [['turn down the volume', true], ['turn the volume down', true], ['turn it down', true], ['turn down it', false]]);
  assert.ok(td.otherSenses.some((o) => o.id === 'pv-turn-down-offer'));
  const st = (await req('POST', '/api/phrases/phrasal/sets/pv-daily/start', { token: u.token, body: {} })).body;
  assert.deepStrictEqual(new Set(st.questions.map((q) => q.type)), new Set(['mean', 'fill']), 'v1.36.1 ไม่มีข้อเรียงคำในรอบฝึกแล้ว');
  assert.strictEqual(st.questions.length, 10); assert.ok(st.questions.every((q) => q.options && q.options.length === 4));
  for (const q of st.questions) {
    const wrong = q.itemId === 'pv-turn-down-volume';
    await req('POST', `/api/phrases/session/${st.sessionId}/answer`, { token: u.token, body: { key: q.key, answer: wrong ? wrongAnswer('phrasal', q) : rightAnswer('phrasal', q) } });
  }
  const st2 = (await req('POST', '/api/phrases/phrasal/sets/pv-work/start', { token: u.token, body: {} })).body;
  const q = st2.questions.find((x) => x.itemId === 'pv-turn-down-offer');
  const a = await req('POST', `/api/phrases/session/${st2.sessionId}/answer`, { token: u.token, body: { key: q.key, answer: rightAnswer('phrasal', q) } });
  assert.ok(a.body.correct); assert.strictEqual(a.body.exp, 15, 'อีกความหมายเป็นรายการใหม่ (EXP คำใหม่)');
  const rows = (await pool.query("SELECT item_id, ever_known, times_wrong FROM phrase_progress WHERE user_id = $1 AND item_id LIKE 'pv-turn-down-%' ORDER BY item_id", [u.id])).rows;
  assert.deepStrictEqual(rows.map((r) => [r.item_id, r.ever_known, r.times_wrong]), [['pv-turn-down-offer', true, 0], ['pv-turn-down-volume', false, 1]]);
  const ov = (await req('GET', '/api/phrases/phrasal', { token: u.token })).body;
  assert.strictEqual(ov.reviewCount, 1);
  const rv = await req('POST', '/api/phrases/phrasal/review', { token: u.token, body: {} });
  assert.deepStrictEqual(rv.body.questions.map((x) => x.itemId), ['pv-turn-down-volume']);
  // collocations ไม่ปนกับ phrasal
  assert.strictEqual((await req('GET', '/api/phrases/collocations', { token: u.token })).body.reviewCount, 0);
  assert.strictEqual((await req('POST', '/api/phrases/collocations/review', { token: u.token, body: {} })).status, 404);
  assert.strictEqual((await req('GET', '/api/phrases/nope', { token: u.token })).status, 404);
});

test('v1.36.1 ถาม–ตอบ 4 ตัวเลือกทั้ง 10 ข้อ · ชุดใหม่ 8 ชุด (เล่นจบได้จริง) · รอบเก่าที่มีข้อพิมพ์/เรียงคำแสดงเป็น 4 ตัวเลือก', async () => {
  const D = P.load();
  const NEW = { collocations: ['col-food', 'col-health', 'col-people', 'col-money'], phrasal: ['pv-home', 'pv-social', 'pv-problems', 'pv-shopping'] };
  // ทุกรายการ × ทุกชนิดข้อในรอบฝึก: 4 ตัวเลือกไม่ซ้ำ มีคำตอบที่ถูกอยู่ 1 ตัว · ช่องว่างมี 1 ที่ · ความหมายในชุดเดียวกันไม่ซ้ำ (กันตัวเลือกถูก 2 ข้อ)
  for (const bank of ['collocations', 'phrasal']) {
    for (const s of D[bank].list) {
      assert.strictEqual(s.items.length, 10, s.id);
      assert.strictEqual(new Set(s.items.map((x) => x.th)).size, 10, `ความหมายไม่ซ้ำในชุด ${s.id}`);
      for (const it of s.items) {
        const blank = bank === 'collocations' ? it.blank : it.fill;
        assert.strictEqual(blank.split('___').length, 2, `ช่องว่าง 1 ที่ ${it.id}`);
        for (const t of P.BANKS[bank].types) {
          const ex = P.buildQ(bank, it.id, t, 'chk');
          assert.strictEqual(ex.options.length, 4, `${it.id}/${t}`); assert.strictEqual(new Set(ex.options).size, 4, `${it.id}/${t} ตัวเลือกซ้ำ`);
          assert.strictEqual(ex.options.filter((o) => o === ex.answer).length, 1);
        }
      }
    }
  }
  // เล่นชุดใหม่ทุกชุดจริงผ่าน HTTP: 10 ข้อ ตอบถูกครบ = 10/10
  const u = await makeUser();
  for (const [bank, ids] of Object.entries(NEW)) {
    for (const id of ids) {
      const st = await req('POST', `/api/phrases/${bank}/sets/${id}/start`, { token: u.token, body: {} });
      assert.strictEqual(st.status, 200, id); assert.strictEqual(st.body.questions.length, 10);
      for (const q of st.body.questions) {
        assert.strictEqual(q.options.length, 4);
        const a = await req('POST', `/api/phrases/session/${st.body.sessionId}/answer`, { token: u.token, body: { key: q.key, answer: rightAnswer(bank, q) } });
        assert.ok(a.body.correct, `${q.key}: ${JSON.stringify(a.body).slice(0, 200)}`);
      }
      const fin = await req('POST', `/api/phrases/session/${st.body.sessionId}/finish`, { token: u.token, body: {} });
      assert.deepStrictEqual([fin.body.total, fin.body.correct], [10, 10], id);
    }
  }
  // รอบเก่า (ก่อนอัปเดต) ที่มีข้อ type/order ค้างอยู่ → แสดงเป็น 4 ตัวเลือก · ตอบได้ · ผลรอบใช้ชนิดใหม่
  const items = ['col-make-the-bed~type', 'col-do-the-dishes~pick'];
  const row = (await pool.query("INSERT INTO phrase_sessions (user_id, bank, set_id, kind, seed, items) VALUES ($1, 'collocations', 'col-daily', 'set', 'legacy', $2::jsonb) RETURNING id", [u.id, JSON.stringify(items)])).rows[0];
  const gs = (await req('GET', `/api/phrases/session/${row.id}`, { token: u.token })).body;
  assert.deepStrictEqual(gs.questions.map((q) => [q.key, q.type, q.options.length]), [['col-make-the-bed~type', 'pick', 4], ['col-do-the-dishes~pick', 'pick', 4]]);
  const la = await req('POST', `/api/phrases/session/${row.id}/answer`, { token: u.token, body: { key: 'col-make-the-bed~type', answer: 'make' } });
  assert.strictEqual(la.body.correct, true);
  const prow = (await pool.query("INSERT INTO phrase_sessions (user_id, bank, set_id, kind, seed, items) VALUES ($1, 'phrasal', 'pv-daily', 'set', 'legacy2', $2::jsonb) RETURNING id", [u.id, JSON.stringify(['pv-turn-off~order'])])).rows[0];
  const pq = (await req('GET', `/api/phrases/session/${prow.id}`, { token: u.token })).body.questions[0];
  assert.deepStrictEqual([pq.type, pq.options.length, pq.chips], ['fill', 4, undefined]);
  const fin = (await req('POST', `/api/phrases/session/${row.id}/finish`, { token: u.token, body: {} })).body;
  assert.strictEqual(fin.results[0].type, 'pick');
});
