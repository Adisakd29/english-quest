/*
  v1.30.0 ฝึกออกเสียงตาม IPA — ทดสอบกับฐานข้อมูลจริงผ่าน HTTP จริง
    - ตัวแยกหน่วยเสียง: ทุกคำ A1–B2 แยกได้ · replaceAt คงเครื่องหมายเน้นเสียง
    - เนื้อหา 40 เสียง: ครบทุกช่อง · ไม่ซ้ำ · confuse ชี้เสียงที่มีจริง · ข้อความไม่มี HTML
    - คู่คำเสียงใกล้กัน: ยาวเท่ากัน ต่างกันหนึ่งหน่วยเสียง และเป็นคู่ที่สับสนกันจริง
    - รอบฝึกทุกเสียง × ทุกกิจกรรมที่เปิด: ไม่ส่งเฉลยไปหน้าเว็บ · read/write 5 ตัวเลือกไม่ซ้ำ · ตัวลวง write ไม่ใช่ IPA ของคำนั้น · ตัวลวง read ไม่ใช่คำพ้องเสียง
    - ตอบได้ครั้งเดียว · พูด 3 ครั้ง · ได้ยินเป็นคำคู่ → แจ้ง · คำพ้องเสียงนับถูก · ข้าม · ห้ามตอบรอบของคนอื่น
    - EXP: ถูก 1 · พูดผ่าน 2 · เพดาน 30/วัน · ความคืบหน้าบันทึกเมื่อจบรอบ
    - หน้าเว็บ: ลงทะเบียนสคริปต์/หน้าจอ/เส้นทาง · ข้อความผ่าน esc()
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
const Ph = require('../services/ipa/phonemes');
const I = require('../services/ipa');
const ROOT = path.join(__dirname, '..');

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
async function makeUser(prefix = 'ip') {
  const name = `${prefix}${Date.now() % 1e7}${Math.floor(Math.random() * 1e4)}`.slice(0, 20);
  const r = await req('POST', '/api/auth/register', { body: { username: name, email: `${name}@gmail.com`, password: 'password123' } });
  const me = await req('GET', '/api/auth/me', { token: r.body.token });
  return { token: r.body.token, id: me.body.user.id };
}
const sessRow = async (id) => (await pool.query('SELECT * FROM ipa_sessions WHERE id = $1', [id])).rows[0];
const expToday = async (u) => (await pool.query("SELECT COALESCE(SUM(amount),0)::int AS n FROM exp_log WHERE user_id = $1 AND reason = 'ipa'", [u.id])).rows[0].n;

test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  I._reset();
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { await new Promise((r) => server.close(r)); await pool.end(); });

test('ตัวแยกหน่วยเสียง: ทุกคำ A1–B2 แยกได้ · normalize · replaceAt', async () => {
  const { rows } = await pool.query("SELECT s.ipa FROM vocab_senses s JOIN vocab_entries e ON e.id = s.entry_id WHERE s.ipa IS NOT NULL AND s.cefr IN ('A1','A2','B1','B2') AND e.headword ~ '^[A-Za-z]{2,12}$'");
  assert.ok(rows.length > 3000, `คำ A1–B2 ${rows.length}`);
  const bad = rows.filter((r) => !Ph.tokenize(r.ipa));
  assert.deepStrictEqual(bad, []);
  assert.deepStrictEqual(Ph.tokenize('/ˈʃiːp/'), ['ʃ', 'iː', 'p']);
  assert.deepStrictEqual(Ph.tokenize('tʃiːp'), ['tʃ', 'iː', 'p']);
  assert.deepStrictEqual(Ph.tokenize('ɡoʊ'), ['ɡ', 'oʊ']);
  assert.strictEqual(Ph.replaceAt('ˈʃiːp', 0, 'tʃ'), 'ˈtʃiːp');
  assert.strictEqual(Ph.tokenize('x?'), null);
});

test('เนื้อหา 40 เสียง ครบและถูกรูปแบบ', () => {
  const c = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'ipa', 'sounds.json'), 'utf8'));
  assert.strictEqual(c.sounds.length, 40);
  const ids = new Set(); const ipas = new Set(c.sounds.map((s) => s.ipa));
  for (const s of c.sounds) {
    assert.ok(/^[a-z]{1,6}$/.test(s.id) && !ids.has(s.id), s.id); ids.add(s.id);
    assert.ok(c.groups.some((g) => g.id === s.group), s.id);
    for (const k of ['howTh', 'mistakeTh', 'tipTh']) {
      assert.ok(typeof s[k] === 'string' && s[k].length >= 20 && /[ก-๙]/.test(s[k]), `${s.id}.${k}`);
      assert.ok(!/[<>]/.test(s[k]), `${s.id}.${k} ไม่มี HTML`);
    }
    assert.ok(Array.isArray(s.confuse) && s.confuse.every((x) => ipas.has(x) && x !== s.ipa), `${s.id}.confuse`);
    assert.ok(Ph.tokenize(s.ipa) && Ph.tokenize(s.ipa).length === 1, `${s.id} เป็นหน่วยเสียงเดียว`);
  }
  assert.ok(c.sounds.filter((s) => s.trouble).length >= 12);
  assert.match(c._note, /AI/);   // บอกตรง ๆ ว่าตรวจโดย AI ยังไม่ใช่ครู

});

test('คำหลักของแต่ละเสียง (ex) มีในคลังและมีเสียงนั้นจริง · ไม่มีชื่อเฉพาะ/ตัวย่อในคลังคำ', async () => {
  const ix = await I._index();
  for (const s of I.SOUNDS) {
    const w = ix.words.get(s.ex);
    assert.ok(w && w.toks.includes(s.ipa), `${s.id}: ${s.ex}`);
  }
  for (const bad of ['july', 'march', 'cd', 'tv']) assert.ok(!ix.words.has(bad), bad);
  const L = await I.lesson((await pool.query('SELECT id FROM users ORDER BY id LIMIT 1')).rows[0].id, 'v');
  assert.strictEqual(L.examples[0].word, 'van');
});

test('คู่คำเสียงใกล้กัน: ต่างกันหนึ่งหน่วยเสียงที่สับสนกันจริง', async () => {
  const ix = await I._index();
  assert.ok(ix.pairs.size >= 20);
  const want = ['iː|ɪ', 'l|r', 's|θ', 'tʃ|ʃ', 'e|æ', 's|z', 'b|v'];
  for (const k of want) assert.ok(ix.pairs.has(k) && ix.pairs.get(k).length >= 3, `มีคู่ ${k}`);
  for (const [k, list] of ix.pairs) {
    const [a, b] = k.split('|');
    for (const [w1, w2] of list) {
      assert.strictEqual(w1.toks.length, w2.toks.length);
      const diff = w1.toks.map((t, i) => (t === w2.toks[i] ? null : [t, w2.toks[i]])).filter(Boolean);
      assert.strictEqual(diff.length, 1, `${w1.word}/${w2.word}`);
      assert.deepStrictEqual(diff[0].slice().sort(), [a, b].sort());
    }
  }
  const sl = ix.pairs.get('iː|ɪ').map(([x, y]) => [x.word, y.word].sort().join('/'));
  assert.ok(sl.some((p) => ['sheep/ship', 'leave/live', 'eat/it', 'sleep/slip'].includes(p)), sl.join(' '));
});

test('สิทธิ์: ต้องเข้าสู่ระบบ · เสียง/กิจกรรมไม่ถูกต้อง', async () => {
  assert.strictEqual((await req('GET', '/api/ipa')).status, 401);
  const u = await makeUser();
  assert.strictEqual((await req('GET', '/api/ipa/sound/nope', { token: u.token })).status, 404);
  assert.strictEqual((await req('POST', '/api/ipa/session', { token: u.token, body: { sound: 'xx', kind: 'read' } })).status, 400);
  assert.strictEqual((await req('POST', '/api/ipa/session', { token: u.token, body: { sound: 'th', kind: 'dance' } })).status, 400);
  const ns = await req('POST', '/api/ipa/session', { token: u.token, body: { sound: 'th', kind: 'speak', speak: false } });
  assert.strictEqual(ns.status, 400); assert.strictEqual(ns.body.code, 'NO_SPEECH');
});

test('แผนผังเสียง + บทเรียน: ครบ 40 เสียง · คำตัวอย่าง · คู่คำ · บันทึกว่าเปิดบทเรียน', async () => {
  const u = await makeUser();
  const h = await req('GET', '/api/ipa', { token: u.token });
  assert.strictEqual(h.status, 200);
  assert.strictEqual(h.body.sounds.length, 40);
  assert.deepStrictEqual(h.body.exp, { today: 0, cap: 30, correct: 1, speak: 2 });
  for (const s of h.body.sounds) {
    assert.ok(s.example && s.example.word, `${s.id} มีคำตัวอย่าง`);
    assert.ok(s.kinds.read && s.kinds.write && s.kinds.speak, `${s.id} read/write/speak`);
  }
  assert.ok(h.body.sounds.filter((s) => s.kinds.pair).length >= 25);
  const L = await req('GET', '/api/ipa/sound/th', { token: u.token });
  assert.strictEqual(L.status, 200);
  assert.strictEqual(L.body.ipa, 'θ');
  assert.ok(L.body.examples.length >= 6 && L.body.examples.every((w) => w.ipa.includes('θ')));
  assert.ok(L.body.pairs.length >= 3 && L.body.pairs.every((p) => p.contrast.includes('/θ/')));
  const h2 = await req('GET', '/api/ipa', { token: u.token });
  assert.strictEqual(h2.body.sounds.find((s) => s.id === 'th').progress.lesson, 100);
});

test('รอบฝึกทุกเสียง × ทุกกิจกรรม: ไม่ส่งเฉลย · 5 ตัวเลือกไม่ซ้ำ · ตัวลวงไม่ถูกด้วย', async () => {
  const u = await makeUser();
  const ix = await I._index();
  let n = 0;
  for (const s of I.SOUNDS) {
    for (const kind of ['pair', 'read', 'write', 'speak']) {
      const r = await I.start(u.id, { sound: s.id, kind, speak: true }).catch((e) => e);
      if (r instanceof Error) { assert.strictEqual(r.code, 'NOT_ENOUGH', `${s.id}/${kind}`); assert.strictEqual(kind, 'pair'); continue; }
      n += 1;
      const row = await sessRow(r.id);
      assert.ok(r.total >= 4 && r.total <= 8);
      const json = JSON.stringify(r.questions);
      assert.ok(!/"(answerKey|accept|reveal|partner)":/.test(json), "ไม่ส่งเฉลย");
      row.questions.forEach((q, i) => {
        const pq = r.questions[i];
        if (kind === 'pair') { assert.strictEqual(pq.options.length, 2); assert.ok(pq.options.some((o) => o.text === q.say)); }
        if (kind === 'read' || kind === 'write') {
          assert.strictEqual(pq.options.length, 5, `${s.id}/${kind}`);
          assert.strictEqual(new Set(pq.options.map((o) => o.text.replace(/[ˈˌ]/g, ''))).size, 5, `${s.id}/${kind} ไม่ซ้ำ`);
        }
        if (kind === 'read') {
          const target = ix.words.get(q.reveal.target.word);
          for (const o of pq.options) {
            if (o.key === q.answerKey) continue;
            const w = ix.words.get(o.text);
            assert.ok(w && ![...w.ipas].some((k) => target.ipas.has(k)), `${o.text} ไม่ใช่คำพ้องเสียงของ ${target.word}`);
          }
        }
        if (kind === 'write') {
          const w = ix.words.get(pq.word);
          for (const o of pq.options) {
            if (o.key === q.answerKey) continue;
            assert.ok(!w.ipas.has(o.text.replace(/[/ˈˌ.]/g, '')), `${o.text} ไม่ใช่ IPA ของ ${pq.word}`);
          }
          assert.strictEqual(pq.options.find((o) => o.key === q.answerKey).text, `/${w.ipa}/`);
        }
        if (kind === 'speak') assert.ok(q.accept.includes(q.word));
      });
      // คำไม่ซ้ำในรอบเดียว
      const words = row.questions.map((q) => q.say || q.word || (q.reveal.target && q.reveal.target.word));
      assert.strictEqual(new Set(words).size, words.length, `${s.id}/${kind} คำซ้ำในรอบ`);
    }
  }
  assert.ok(n >= 145, `รอบที่สร้างได้ ${n}`);
  const mix = await req('POST', '/api/ipa/session', { token: u.token, body: { sound: 'trouble', kind: 'mix', speak: false } });
  assert.strictEqual(mix.status, 200);
  assert.strictEqual(mix.body.total, 10);
  assert.ok(mix.body.questions.every((q) => q.kind !== 'speak'), 'ไม่มีไมค์ → ไม่มีข้อพูด');
  const trouble = new Set(I.SOUNDS.filter((s) => s.trouble).map((s) => s.id));
  assert.ok(mix.body.questions.every((q) => trouble.has(q.sound)));
});

test('ตอบ: ถูก/ผิด · ตอบซ้ำไม่ได้ · EXP 1 ต่อข้อ · ความคืบหน้าเมื่อจบ · ห้ามตอบรอบคนอื่น', async () => {
  const u = await makeUser(); const other = await makeUser('ipo');
  const s = await req('POST', '/api/ipa/session', { token: u.token, body: { sound: 'sh', kind: 'read' } });
  const row = await sessRow(s.body.id);
  const P = `/api/ipa/session/${s.body.id}/answer`;
  assert.strictEqual((await req('POST', P, { token: other.token, body: { i: 0, key: 'a' } })).status, 404);
  assert.strictEqual((await req('POST', P, { token: u.token, body: { i: 0, key: 'z' } })).status, 400);
  assert.strictEqual((await req('POST', P, { token: u.token, body: { i: 99, key: 'a' } })).status, 400);
  const wrongKey = ['a', 'b', 'c', 'd', 'e'].find((k) => k !== row.questions[0].answerKey);
  const w = await req('POST', P, { token: u.token, body: { i: 0, key: wrongKey } });
  assert.strictEqual(w.status, 200); assert.strictEqual(w.body.correct, false); assert.strictEqual(w.body.answerKey, row.questions[0].answerKey);
  assert.ok(!w.body.exp);
  const again = await req('POST', P, { token: u.token, body: { i: 0, key: row.questions[0].answerKey } });
  assert.strictEqual(again.status, 409);
  let last;
  for (let i = 1; i < row.total; i += 1) {
    last = await req('POST', P, { token: u.token, body: { i, key: row.questions[i].answerKey } });
    assert.strictEqual(last.body.correct, true); assert.strictEqual(last.body.exp.gained, 1);
  }
  assert.strictEqual(last.body.finished, true);
  assert.deepStrictEqual(last.body.score, { correct: row.total - 1, answered: row.total, total: row.total });
  assert.strictEqual(await expToday(u), row.total - 1);
  const pr = (await pool.query("SELECT best_pct, attempts FROM ipa_progress WHERE user_id = $1 AND sound_id = 'sh' AND kind = 'read'", [u.id])).rows[0];
  assert.strictEqual(pr.best_pct, Math.round(((row.total - 1) / row.total) * 100));
  const fin = await sessRow(s.body.id);
  assert.ok(fin.finished_at); assert.strictEqual(fin.exp_gained, row.total - 1);
});

test('พูดตาม: คำตรง/คำพ้องเสียงผ่าน · ได้ยินเป็นคำคู่แจ้ง · 3 ครั้ง · ข้าม · EXP 2', async () => {
  const u = await makeUser();
  const s = await req('POST', '/api/ipa/session', { token: u.token, body: { sound: 'sh', kind: 'speak', speak: true } });
  assert.strictEqual(s.status, 200);
  const row = await sessRow(s.body.id);
  const P = `/api/ipa/session/${s.body.id}/answer`;
  const qp = row.questions.findIndex((q) => q.partner);
  assert.ok(qp >= 0, 'มีข้อที่มีคำคู่');
  const q = row.questions[qp];
  const a1 = await req('POST', P, { token: u.token, body: { i: qp, transcripts: [q.partner, `${q.partner}s`] } });
  assert.strictEqual(a1.body.correct, false); assert.strictEqual(a1.body.heardPartner, true); assert.strictEqual(a1.body.partner, q.partner);
  assert.strictEqual(a1.body.done, false); assert.strictEqual(a1.body.triesLeft, 2);
  assert.ok(!a1.body.reveal || a1.body.done === false);
  const a2 = await req('POST', P, { token: u.token, body: { i: qp, transcripts: ['banana bread is really nice today', 'hello'] } });
  assert.strictEqual(a2.body.correct, false); assert.strictEqual(a2.body.triesLeft, 1);
  const a3 = await req('POST', P, { token: u.token, body: { i: qp, transcripts: ['something', `The ${q.word.toUpperCase()}!`] } });
  assert.strictEqual(a3.body.correct, true); assert.strictEqual(a3.body.done, true); assert.strictEqual(a3.body.exp.gained, 2);
  assert.strictEqual((await req('POST', P, { token: u.token, body: { i: qp, transcripts: [q.word] } })).status, 409);
  // ผิด 3 ครั้ง → จบข้อ
  const qi = row.questions.findIndex((x, i) => i !== qp);
  for (let t = 0; t < 3; t += 1) {
    const r = await req('POST', P, { token: u.token, body: { i: qi, transcripts: ['zzz'] } });
    assert.strictEqual(r.body.done, t === 2);
  }
  // ข้าม
  const qs = row.questions.findIndex((x, i) => i !== qp && i !== qi);
  const sk = await req('POST', P, { token: u.token, body: { i: qs, skip: true } });
  assert.strictEqual(sk.body.done, true); assert.strictEqual(sk.body.correct, false);
  // ข้อความยาว/ชนิดแปลกไม่ทำให้ล่ม
  const qx = row.questions.findIndex((x, i) => ![qp, qi, qs].includes(i));
  const odd = await req('POST', P, { token: u.token, body: { i: qx, transcripts: [{ a: 1 }, 'x'.repeat(5000), null] } });
  assert.strictEqual(odd.status, 200);
  // คำพ้องเสียง (IPA เดียวกัน) นับถูก
  const fake = { word: 'right', accept: ['right', 'write', 'rite'], partner: 'light' };
  assert.strictEqual(I.judgeSpeech(fake, ['write']).ok, true);
  assert.strictEqual(I.judgeSpeech(fake, ['light']).heardPartner, true);
  assert.strictEqual(I.judgeSpeech(fake, ['I think that is right but not sure']).ok, false, 'ประโยคยาวไม่นับ');
  // ไม่เก็บข้อความที่ได้ยิน
  const after = await sessRow(s.body.id);
  assert.ok(!JSON.stringify(after.answers).includes('banana'));
});

test('EXP เพดาน 30/วัน (reason ipa)', async () => {
  const u = await makeUser();
  let total = 0;
  for (let r = 0; r < 5; r += 1) {
    const s = await req('POST', '/api/ipa/session', { token: u.token, body: { sound: 'l', kind: 'write' } });
    const row = await sessRow(s.body.id);
    for (let i = 0; i < row.total; i += 1) {
      const a = await req('POST', `/api/ipa/session/${s.body.id}/answer`, { token: u.token, body: { i, key: row.questions[i].answerKey } });
      total += a.body.exp.gained;
    }
  }
  assert.strictEqual(total, 30);
  assert.strictEqual(await expToday(u), 30);
  const h = await req('GET', '/api/ipa', { token: u.token });
  assert.strictEqual(h.body.exp.today, 30);
});

test('หน้าเว็บ: ลงทะเบียน · esc ทุกข้อความ · ทางเข้า', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  // v1.34.0 หน้าเว็บย้ายไป IPA Quest 2.0 (ipa-quest.js) · API /api/ipa เดิมยังทำงาน
  assert.ok(html.includes('id="screen-ipa"') && html.includes('js/ipa-quest.js') && html.includes('css/ipa.css'));
  assert.ok(html.includes('data-nav-to="ipa"'));
  const app = fs.readFileSync(path.join(ROOT, 'public', 'js', 'app.js'), 'utf8');
  assert.match(app, /ipa:\s+\{ screen: 'screen-ipa'/);
  assert.match(app, /case 'ipa':/);
  const js = fs.readFileSync(path.join(ROOT, 'public', 'js', 'ipa.js'), 'utf8');
  // ทุก ${...} ที่มาจากข้อมูลเซิร์ฟเวอร์ต้องผ่าน esc (ยกเว้นตัวเลข/ICON/ส่วนที่ประกอบเอง)
  const risky = [...js.matchAll(/\$\{(?:[a-zA-Z]+\.)+(word|th|ipa|text|howTh|mistakeTh|tipTh|heard|partner|note|groupTh|say)\}/g)].map((m) => m[0]);
  assert.deepStrictEqual(risky, []);
  const sp = fs.readFileSync(path.join(ROOT, 'public', 'js', 'speak.js'), 'utf8');
  assert.match(sp, /window\.EQSpeak = \{[^}]*say, stopSay, listen, consent, srSupported, ttsSupported, MIC_ERR/);
  assert.ok(sp.includes('data-nav-to="ipa"'));
});
