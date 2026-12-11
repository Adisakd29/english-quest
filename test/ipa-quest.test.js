/*
  v1.34.0 IPA Quest 2.0 — ทดสอบกับฐานข้อมูลจริงผ่าน HTTP จริง
    - ตัวแยกหน่วยเสียง/พยางค์ · ดัชนีคำ 2 สำเนียง · คู่เสียง · คำพ้องรูป (heteronym) จับคู่ gb
    - หลักสูตร 114 ด่านต่อสำเนียง (5/12/24/8/15/15/10/10/10/5) · ทุกด่านสร้าง quiz 10–20 ข้อ + practice 3–5 ข้อ ได้ทั้ง 2 สำเนียง
    - ข้อทุกข้อ: ตัวเลือกไม่ซ้ำ · เฉลยมีข้อเดียวในตัวเลือก · มีคำอธิบายภาษาไทย · ตัวลวง word2ipa ไม่ใช่รูปที่ยอมรับของคำนั้น
    - การอนุมัติ: ยังไม่อนุมัติ = เล่นไม่ได้ · อนุมัติผูก hash · ผู้ใช้ทั่วไปเข้า admin ไม่ได้
    - รอบเล่น: ไม่ส่งเฉลย · Resume · ขั้นต้องเรียงลำดับ · ตอบได้ครั้งเดียว · ต้องตอบครบก่อนจบ · ดาว 80/90/100 · ปลดล็อก
    - EXP: ผ่านด่านครั้งเดียว · ตอบถูกครั้งแรกครั้งเดียว · Daily ครั้งเดียว/วัน + เควสต์ล็อบบี้ · แยกผู้เล่น
    - ทักษะแยก · การพูดไม่มีคะแนนเมื่อไม่มีผู้ให้บริการ (503) · SRS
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
const phon = require('../services/ipaQuest/phon');
const LX = require('../services/ipaQuest/lexicon');
const C = require('../services/ipaQuest/content');
const Q = require('../services/ipaQuest/questions');
const R = require('../services/ipaQuest/rounds');
const I = require('../services/ipaQuest');
const ROOT = path.join(__dirname, '..');

let server; let base;
function req(method, p, { token, body, raw, type } = {}) {
  return new Promise((resolve, reject) => {
    const data = raw || (body ? JSON.stringify(body) : null);
    const headers = { 'Content-Type': type || 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const r = http.request(base + p, { method, headers }, (res) => {
      let buf = ''; res.on('data', (c) => { buf += c; });
      res.on('end', () => resolve({ status: res.statusCode, body: buf ? JSON.parse(buf) : null }));
    });
    r.on('error', reject); if (data) r.write(data); r.end();
  });
}
async function makeUser(prefix = 'iq', admin = false) {
  const name = `${prefix}${Date.now() % 1e7}${Math.floor(Math.random() * 1e4)}`.slice(0, 20);
  const r = await req('POST', '/api/auth/register', { body: { username: name, email: `${name}@gmail.com`, password: 'password123' } });
  const me = await req('GET', '/api/auth/me', { token: r.body.token });
  if (admin) await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [me.body.user.id]);
  return { token: r.body.token, id: me.body.user.id };
}
const runData = async (id) => (await pool.query('SELECT data FROM ipaq_runs WHERE id = $1', [id])).rows[0].data;
function ans(q, right) {
  if (q.answerSeq) {
    if (!right) return { seq: [q.tiles[0].id] };
    const used = new Set();
    return { seq: q.answerSeq[0].split(' ').map((t) => { const tile = q.tiles.find((x) => x.text === t && !used.has(x.id)); used.add(tile.id); return tile.id; }) };
  }
  return { key: right ? q.answer : q.options.find((o) => o.key !== q.answer).key };
}
async function playLesson(u, levelId, wrong = 0) {
  const s = await req('POST', `/api/ipa-quest/lesson/${levelId}`, { token: u.token, body: {} });
  assert.strictEqual(s.status, 200, JSON.stringify(s.body));
  const id = s.body.id; const d = await runData(id);
  for (const st of ['articulation', 'listen', 'practice']) await req('POST', `/api/ipa-quest/run/${id}/stage`, { token: u.token, body: { stage: st } });
  for (let i = 0; i < d.practice.length; i += 1) await req('POST', `/api/ipa-quest/run/${id}/answer`, { token: u.token, body: { part: 'practice', i, ...ans(d.practice[i], true) } });
  for (const st of ['speak', 'quiz']) await req('POST', `/api/ipa-quest/run/${id}/stage`, { token: u.token, body: { stage: st } });
  for (let i = 0; i < d.quiz.length; i += 1) await req('POST', `/api/ipa-quest/run/${id}/answer`, { token: u.token, body: { part: 'quiz', i, ...ans(d.quiz[i], i >= wrong) } });
  const f = await req('POST', `/api/ipa-quest/run/${id}/finish`, { token: u.token });
  assert.strictEqual(f.status, 200, JSON.stringify(f.body));
  return { ...f.body, total: d.quiz.length };
}

test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  await pool.query("DELETE FROM content_reviews WHERE content_id LIKE 'ipaq:%'");
  I.clearCache();
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { await new Promise((r) => server.close(r)); await pool.end(); });

test('phon: แยกหน่วยเสียง พยางค์ ตำแหน่งเน้น · us รวมสระ + r', () => {
  const a = phon.analyze('/ˈwɔːtər/', 'us');
  assert.ok(a.units.length >= 4 && a.units[0] === 'w', JSON.stringify(a.units));
  assert.strictEqual(a.stress, 0);
  const b = phon.analyze('/bɜːd/', 'gb'); assert.deepStrictEqual(b.units, ['b', 'ɜː', 'd']);
  const c = phon.analyze('/bɜːrd/', 'us'); assert.ok(c.units.includes('ɜːr'), JSON.stringify(c.units));
  const d = phon.analyze('/rɪˈkɔːd/', 'gb'); assert.strictEqual(d.stress, 1); assert.strictEqual(d.sylText.length, 2);
});

test('ดัชนีคำ 2 สำเนียง: ระบบเสียง · คู่เสียง · คำพ้องรูป · ไม่ใช้คำไวยากรณ์', () => {
  assert.strictEqual(LX.SOUNDS.us.length, 43); assert.strictEqual(LX.SOUNDS.gb.length, 44);
  assert.strictEqual(LX.symOf('gb', 'oh'), 'ɒ'); assert.strictEqual(LX.symOf('us', 'oh'), null);
  assert.strictEqual(LX.symOf('us', 'ow'), 'oʊ'); assert.strictEqual(LX.symOf('gb', 'ow'), 'əʊ');
  for (const a of ['us', 'gb']) {
    const ix = LX.index(a);
    assert.ok(ix.words.length > 4000, `${a} ${ix.words.length}`);
    assert.ok(!ix.words.some((w) => w.word === 'for' || w.word === 'the'), 'คำไวยากรณ์ไม่อยู่ในคลังสร้างข้อ');
    assert.ok(!ix.words.some((w) => w.word === 'record'), 'คำพ้องรูปไม่อยู่ในคลังสร้างข้อทั่วไป');
    for (const k of ['ih|iy', 'f|v', 'l|r', 's|th']) assert.ok((ix.pairs.get(k) || []).length >= 10, `${a} ${k}`);
    for (const [, list] of ix.pairs) for (const p of list.slice(0, 50)) {
      assert.strictEqual(p.a.units.length, p.b.units.length);
      assert.strictEqual(p.a.units.filter((u, i) => u !== p.b.units[i]).length, 1);
    }
    const het = LX.heteronyms(a);
    assert.ok(het.length >= 35, `${a} heteronyms ${het.length}`);
    for (const h of het) assert.strictEqual(new Set(h.senses.map((s) => s.ipa)).size, h.senses.length);
  }
  const rec = LX.heteronyms('gb').find((h) => h.word === 'record');
  assert.deepStrictEqual(rec.senses.map((s) => s.stress), [0, 1]);
});

test('หลักสูตร: 10 บท · 114 ด่านต่อสำเนียง ตามสเปก', () => {
  const want = [5, 12, 24, 8, 15, 15, 10, 10, 10, 5];
  for (const a of ['us', 'gb']) {
    const ls = C.levelsFor(a);
    assert.strictEqual(ls.length, 114);
    assert.deepStrictEqual(C.CHAPTERS.map((c) => ls.filter((l) => l.ch === c.n).length), want);
    assert.strictEqual(new Set(ls.map((l) => l.id)).size, 114);
  }
  assert.ok(C.levelsFor('gb').some((l) => l.id === 'c2-oh') && !C.levelsFor('us').some((l) => l.id === 'c2-oh'));
  // hash เปลี่ยนเมื่อเนื้อหาเปลี่ยน
  const lv = C.BY_ID.get('c1-1'); const h = C.contentHash(lv);
  assert.match(h, /^[0-9a-f]{64}$/); assert.strictEqual(C.contentHash(lv), h);
});

test('ทุกด่าน × 2 สำเนียง: quiz 10–20 · practice 3–5 · ข้อถูกต้องตามเกณฑ์ (อุปกรณ์มีเสียงอ่าน / ไม่มี)', () => {
  let n = 0;
  for (const a of ['us', 'gb']) {
    for (const lv of C.levelsFor(a)) {
      for (const caps of [{ tts: true, audio: false }, { tts: false, audio: false }]) {
        const extra = { audioOk: () => false };
        const p = R.practiceSet(lv, a, caps, extra);
        const q = R.quizSet(lv, a, caps, extra, p.map((x) => x.key));
        assert.ok(q.length >= 10 && q.length <= 20, `${a} ${lv.id} ${JSON.stringify(caps)} quiz ${q.length}`);
        assert.ok(p.length >= 3 && p.length <= 5, `${a} ${lv.id} practice ${p.length}`);
        assert.strictEqual(new Set(q.map((x) => x.key)).size, q.length);
        for (const x of [...p, ...q]) {
          n += 1;
          assert.ok(x.explain && x.prompt, `${x.key} explain`);
          if (!caps.tts) assert.ok(!['listen', 'pair', 'dictation', 'shadow'].includes(x.type), `${x.key} ไม่ควรต้องใช้เสียงอ่าน`);
          if (x.options) {
            const t = x.options.map((o) => o.text);
            assert.strictEqual(new Set(t).size, t.length, `${x.key} ตัวเลือกซ้ำ`);
            assert.ok(x.options.filter((o) => o.key === x.answer).length === 1, `${x.key} เฉลย`);
          } else assert.ok(x.answerSeq.length && x.tiles.length > x.slots, `${x.key} build`);
          if (x.type === 'word2ipa') {
            const w = LX.index(a).byWord.get(x.word);
            for (const o of x.options) if (o.key !== x.answer) assert.ok(!w.keys.has(o.text.replace(/[/ˈˌ]/g, '')), `${x.key} ตัวลวงเป็นรูปที่ยอมรับ`);
          }
        }
      }
    }
  }
  assert.ok(n > 8000, `ตรวจ ${n} ข้อ`);
});

test('ข้อฟัง: เมื่อไม่มีเสียงอ่าน ไม่สร้างข้อ listen/pair/dictation · publicQ ตัดเฉลย', () => {
  const ctx = Q.makeCtx('us', { tts: false });
  assert.strictEqual(Q.G.listen(ctx, { sound: 'ih' }), null);
  assert.strictEqual(Q.G.pair(ctx, { contrast: ['ih', 'iy'] }), null);
  const q = Q.G.word2ipa(Q.makeCtx('gb', {}), { sound: 'oh' });
  const pub = Q.publicQ(q, 0);
  assert.ok(!('answer' in pub) && !('explain' in pub) && !('reveal' in pub));
  // r ก่อนสระ (เช่น /ˈsɑːri/) ออกเสียงได้ในสำเนียงบริติช — ห้ามเฉพาะ r ที่ไม่มีสระตามหลัง (แก้เทสต์ที่สุ่มพลาด ~4% ใน v1.35.0)
  assert.ok(q.options.every((o) => !/ɑːr(?![aeiouɪʊəɛæɒɔʌɜ])/.test(o.text)), 'gb ไม่มี r หลังสระ (ที่ไม่มีสระตาม)');
});

test('ค่าเริ่มต้นเผยแพร่ทันที · เปิดโหมดต้องอนุมัติได้ · สิทธิ์ผู้ดูแล', async () => {
  const u = await makeUser('iqn'); const a = await makeUser('iqa', true);
  I.clearCache();
  assert.strictEqual((await I.approvals()).get('c1-1').approved, true, 'ค่าเริ่มต้น: ไม่ต้องรออนุมัติ');
  const audio = await I.audioState();
  assert.strictEqual(audio.us.get('iy').status, 'approved', 'ไฟล์ที่ผ่านการตรวจย้อนใช้ได้อัตโนมัติ');
  assert.strictEqual((await req('PUT', '/api/admin/ipa-quest/config', { token: u.token, body: { review: { requireApproval: true } } })).status, 403);
  assert.strictEqual((await req('PUT', '/api/admin/ipa-quest/config', { token: a.token, body: { review: { requireApproval: true, audioAuto: false } } })).status, 200);
  assert.strictEqual((await I.audioState()).us.get('iy').status, 'pending');
  let r = await req('POST', '/api/ipa-quest/lesson/c1-1', { token: u.token, body: {} });
  assert.strictEqual(r.status, 403); assert.strictEqual(r.body.code, 'IN_REVIEW');
  assert.strictEqual((await req('GET', '/api/admin/ipa-quest', { token: u.token })).status, 403);
  assert.strictEqual((await req('POST', '/api/admin/ipa-quest/approve', { token: u.token, body: { ids: ['c1-1'] } })).status, 403);
  const ov = await req('GET', '/api/admin/ipa-quest', { token: a.token });
  assert.strictEqual(ov.status, 200); assert.strictEqual(ov.body.counts.approved, 0); assert.strictEqual(ov.body.counts.live, 0);
  const pv = await req('GET', '/api/admin/ipa-quest/level/c5-r-l?accent=gb', { token: a.token });
  assert.ok(pv.body.quiz.length >= 10 && pv.body.quiz.every((q) => q.answer || q.answerSeq), 'ผู้ดูแลเห็นเฉลย');
  r = await req('POST', '/api/admin/ipa-quest/approve', { token: a.token, body: { ids: C.LEVELS.map((l) => l.id) } });
  assert.strictEqual(r.body.count, C.LEVELS.length);
  // hash ไม่ตรง (เนื้อหาเปลี่ยนหลังอนุมัติ) = ไม่นับว่าอนุมัติ
  await pool.query("UPDATE content_reviews SET content_hash = 'x' WHERE content_id = 'ipaq:c1-5'");
  I.clearCache();
  const ap = await I.approvals();
  assert.strictEqual(ap.get('c1-5').approved, false); assert.strictEqual(ap.get('c1-5').signed, false); assert.strictEqual(ap.get('c1-5').stale, true);
  await req('POST', '/api/admin/ipa-quest/approve', { token: a.token, body: { ids: ['c1-5'] } });
  // กลับเป็นค่าเริ่มต้น (เผยแพร่ทันที)
  await req('PUT', '/api/admin/ipa-quest/config', { token: a.token, body: { review: { requireApproval: false, audioAuto: true } } });
  I.clearCache();
});

test('รอบบทเรียน: ไม่ส่งเฉลย · Resume · ลำดับขั้น · ตอบครั้งเดียว · ดาว · ปลดล็อก · EXP ครั้งเดียว', async () => {
  const u = await makeUser('iqp');
  let r = await req('POST', '/api/ipa-quest/lesson/c1-2', { token: u.token, body: {} });
  assert.strictEqual(r.body.code, 'LOCKED');
  r = await req('POST', '/api/ipa-quest/lesson/c1-1', { token: u.token, body: {} });
  assert.strictEqual(r.status, 200);
  // ตรวจชื่อ key จริง (ไม่ใช่ข้อความ — คำตัวอย่างอาจเป็นคำว่า "explain" ได้ ทำให้เทสต์เดิมสุ่มพลาด · แก้ใน v1.35.0)
  const pkeys = new Set(); (function walk(o) { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { pkeys.add(k); walk(v); } }(r.body));
  assert.ok(!pkeys.has('answer') && !pkeys.has('explain') && !pkeys.has('answerSeq'), 'ไม่ส่งเฉลย');
  const again = await req('POST', '/api/ipa-quest/lesson/c1-1', { token: u.token, body: {} });
  assert.strictEqual(again.body.id, r.body.id); assert.strictEqual(again.body.resumed, true);
  const id = r.body.id; const d = await runData(id);
  assert.strictEqual((await req('POST', `/api/ipa-quest/run/${id}/answer`, { token: u.token, body: { part: 'quiz', i: 0, key: 'a' } })).status, 409);
  for (const st of ['articulation', 'listen', 'practice']) assert.strictEqual((await req('POST', `/api/ipa-quest/run/${id}/stage`, { token: u.token, body: { stage: st } })).status, 200);
  assert.strictEqual((await req('POST', `/api/ipa-quest/run/${id}/stage`, { token: u.token, body: { stage: 'quiz' } })).body.code, 'PRACTICE_FIRST');
  for (let i = 0; i < d.practice.length; i += 1) {
    const x = await req('POST', `/api/ipa-quest/run/${id}/answer`, { token: u.token, body: { part: 'practice', i, ...ans(d.practice[i], true) } });
    assert.strictEqual(x.body.correct, true); assert.ok(x.body.explain);
  }
  const dup = await req('POST', `/api/ipa-quest/run/${id}/answer`, { token: u.token, body: { part: 'practice', i: 0, key: 'b' } });
  assert.strictEqual(dup.body.already, true);
  for (const st of ['speak', 'quiz']) await req('POST', `/api/ipa-quest/run/${id}/stage`, { token: u.token, body: { stage: st } });
  // คนอื่นตอบรอบนี้ไม่ได้
  const o = await makeUser('iqo');
  assert.strictEqual((await req('POST', `/api/ipa-quest/run/${id}/answer`, { token: o.token, body: { part: 'quiz', i: 0, key: 'a' } })).status, 404);
  assert.strictEqual((await req('POST', `/api/ipa-quest/run/${id}/finish`, { token: u.token })).body.code, 'UNANSWERED');
  // ผิด 2 ข้อจาก 15 = 87% → 1 ดาว
  for (let i = 0; i < d.quiz.length; i += 1) await req('POST', `/api/ipa-quest/run/${id}/answer`, { token: u.token, body: { part: 'quiz', i, ...ans(d.quiz[i], i >= 2) } });
  const f = await req('POST', `/api/ipa-quest/run/${id}/finish`, { token: u.token });
  const pct = Math.round(((d.quiz.length - 2) / d.quiz.length) * 100);
  assert.strictEqual(f.body.pct, pct); assert.strictEqual(f.body.stars, I.starsOf(pct));
  assert.strictEqual(f.body.mistakes.length, 2); assert.ok(f.body.mistakes.every((m) => m.explain && m.answer));
  assert.strictEqual(f.body.unlockedNext.id, 'c1-2');
  assert.ok(f.body.rewards.some((x) => x.label === 'ผ่านด่านครั้งแรก' && x.exp === 25));
  assert.strictEqual((await req('POST', `/api/ipa-quest/run/${id}/finish`, { token: u.token })).body.already, true);
  // เล่นซ้ำ 100% → 3 ดาว · ได้ Perfect แต่ไม่ได้ผ่านด่านซ้ำ
  const g = await playLesson(u, 'c1-1', 0);
  assert.strictEqual(g.stars, 3);
  assert.deepStrictEqual(g.rewards.map((x) => x.label), ['Perfect 100%']);
  const lv = (await pool.query("SELECT stars, best_pct, latest_pct, attempts, passes FROM ipaq_levels WHERE user_id = $1 AND level_id = 'c1-1'", [u.id])).rows[0];
  assert.deepStrictEqual(lv, { stars: 3, best_pct: 100, latest_pct: 100, attempts: 2, passes: 2 });
  const keys = (await pool.query("SELECT award_key FROM exp_awards WHERE user_id = $1 AND award_key LIKE 'ipaq:%' AND award_key NOT LIKE 'ipaq:q:%' ORDER BY 1", [u.id])).rows.map((x) => x.award_key);
  assert.deepStrictEqual(keys, ['ipaq:pass:c1-1', 'ipaq:perfect:c1-1']);
  // ต่ำกว่า 80% = ต้องทบทวน ไม่ได้ดาว
  const h = await playLesson(u, 'c1-2', 5);
  assert.strictEqual(h.stars, 0); assert.strictEqual(h.needsReview, true); assert.strictEqual(h.unlockedNext, null);
  assert.strictEqual((await req('POST', '/api/ipa-quest/lesson/c1-3', { token: u.token, body: {} })).body.code, 'LOCKED');
});

test('เรียนเสียงใหม่ · ทักษะแยก · SRS · การพูดไม่มีคะแนนปลอม', async () => {
  const u = await makeUser('iqs');
  // เปิดถึงบท 2: ผ่านบท 1 ครบ
  for (const id of ['c1-1', 'c1-2', 'c1-3', 'c1-4', 'c1-5']) await playLesson(u, id, 0);
  const s = await req('POST', '/api/ipa-quest/lesson/c2-iy', { token: u.token, body: {} });
  assert.strictEqual(s.status, 200); assert.ok(s.body.content.sound && s.body.content.examples.length);
  await req('POST', `/api/ipa-quest/run/${s.body.id}/stage`, { token: u.token, body: { stage: 'articulation' } });
  const lr = await req('POST', `/api/ipa-quest/run/${s.body.id}/stage`, { token: u.token, body: { stage: 'listen' } });
  assert.strictEqual(lr.body.exp.gained, 10, 'EXP เรียนเสียงใหม่');
  await req('POST', `/api/ipa-quest/run/${s.body.id}/abandon`, { token: u.token });
  const t = await playLesson(u, 'c2-iy', 0);
  assert.ok(t.stars === 3);
  const m = await req('GET', '/api/ipa-quest/mastery', { token: u.token });
  assert.ok(m.body.skills.knowledgeSeen > 0);
  assert.strictEqual(m.body.skills.speaking, null, 'ยังไม่ได้ประเมินการพูด');
  const row = (await pool.query("SELECT srs_box, srs_due FROM ipaq_sounds WHERE user_id = $1 AND sound_id = 'iy'", [u.id])).rows[0];
  assert.ok(row.srs_box >= 1 && row.srs_due);
  const wav = Buffer.alloc(4000); wav.write('RIFF', 0); wav.write('WAVE', 8);
  const as = await req('POST', `/api/ipa-quest/run/${s.body.id}/assess/0`, { token: u.token, raw: wav, type: 'audio/wav' });
  assert.strictEqual(as.status, 503); assert.strictEqual(as.body.code, 'NO_PROVIDER');
  const lab = await req('POST', '/api/ipa-quest/speak-lab', { token: u.token, body: { sound: 'iy', word: 'hacker', mode: 'self' } });
  assert.strictEqual(lab.body.code, 'BAD_WORD');
  assert.strictEqual((await req('POST', '/api/ipa-quest/speak-lab', { token: u.token, body: { sound: 'iy', mode: 'self' } })).status, 200);
  const st = I.soundStatus({ learned_at: new Date(), know_seen: 12, listen_seen: 0, know_ok: 12, listen_ok: 0, recent: '111111111111', srs_box: 2, srs_due: '2999-01-01' }, '2026-12-10');
  assert.strictEqual(st, 'mastered');
  assert.strictEqual(I.soundStatus({ learned_at: null, know_seen: 6, listen_seen: 0, recent: '000011', srs_box: 1, srs_due: null }, '2026-12-10'), 'review');
});

test('Daily Challenge: ครั้งเดียวต่อวัน · EXP · เควสต์ล็อบบี้ · โหมดอื่นเริ่มได้', async () => {
  const u = await makeUser('iqd');
  const d = await req('POST', '/api/ipa-quest/practice/daily', { token: u.token, body: {} });
  assert.strictEqual(d.status, 200); assert.strictEqual(d.body.quiz.length, 10);
  const data = await runData(d.body.id);
  for (let i = 0; i < data.quiz.length; i += 1) await req('POST', `/api/ipa-quest/run/${d.body.id}/answer`, { token: u.token, body: { part: 'quiz', i, ...ans(data.quiz[i], true) } });
  const f = await req('POST', `/api/ipa-quest/run/${d.body.id}/finish`, { token: u.token });
  assert.ok(f.body.rewards.some((x) => x.label === 'Daily Challenge' && x.exp === 30));
  assert.strictEqual((await req('POST', '/api/ipa-quest/practice/daily', { token: u.token, body: {} })).status, 409);
  const lob = await req('GET', '/api/lobby', { token: u.token });
  const q = lob.body.quests.find((x) => x.id === 'ipa'); assert.ok(q.done);
  const c = await req('POST', '/api/lobby/quests/ipa/claim', { token: u.token });
  assert.strictEqual(c.body.exp, 15);
  for (const [m, b] of [['weekly', {}], ['arena', { pair: 0 }], ['decoder', { level: 'hard' }], ['listening', { set: 'consonants' }]]) {
    const r = await req('POST', `/api/ipa-quest/practice/${m}`, { token: u.token, body: b });
    assert.strictEqual(r.status, 200, `${m} ${JSON.stringify(r.body)}`);
  }
  assert.strictEqual((await req('POST', '/api/ipa-quest/practice/listening', { token: u.token, body: { set: 'vowels', tts: false } })).body.code, 'NO_TTS');
  assert.strictEqual((await req('POST', '/api/ipa-quest/practice/arena', { token: u.token, body: { pair: 99 } })).status, 400);
});

test('ตั้งค่า · คลัง IPA · ติดดาว · ลิงก์คำศัพท์ · แจ้งข้อผิด · ฉายา', async () => {
  const u = await makeUser('iql');
  assert.strictEqual((await req('PUT', '/api/ipa-quest/settings', { token: u.token, body: { accent: 'fr' } })).status, 400);
  assert.strictEqual((await req('PUT', '/api/ipa-quest/settings', { token: u.token, body: { speed: 2 } })).status, 400);
  assert.strictEqual((await req('PUT', '/api/ipa-quest/settings', { token: u.token, body: { accent: 'gb', speed: 1.25 } })).body.accent, 'gb');
  const lib = await req('GET', '/api/ipa-quest/library', { token: u.token });
  assert.strictEqual(lib.body.accent, 'gb'); assert.strictEqual(lib.body.sounds.length, 44);
  assert.strictEqual((await req('GET', '/api/ipa-quest/sound/oh', { token: u.token })).status, 200);
  assert.strictEqual((await req('GET', '/api/ipa-quest/sound/oh?accent=us', { token: u.token })).status, 404);
  await req('PUT', '/api/ipa-quest/favorite/th', { token: u.token, body: { on: true } });
  assert.ok((await req('GET', '/api/ipa-quest/library', { token: u.token })).body.sounds.find((s) => s.id === 'th').fav);
  const w = await req('GET', '/api/ipa-quest/word/thought', { token: u.token });
  assert.ok(w.body.found && w.body.units.some((x) => x.id === 'th'));
  const het = await req('GET', '/api/ipa-quest/word/record', { token: u.token });
  assert.strictEqual(het.body.verified, false); assert.strictEqual(het.body.senses.length, 2);
  await req('PUT', '/api/ipa-quest/settings', { token: u.token, body: { accent: 'us' } });
  const run = await req('POST', '/api/ipa-quest/practice/decoder', { token: u.token, body: { level: 'easy' } });
  const fl = await req('POST', `/api/ipa-quest/run/${run.body.id}/flag`, { token: u.token, body: { part: 'quiz', i: 0, reason: 'bad_ipa', note: '<b>x</b>' } });
  assert.strictEqual(fl.body.ok, true);
  assert.strictEqual((await req('POST', `/api/ipa-quest/run/${run.body.id}/flag`, { token: u.token, body: { part: 'quiz', i: 0, reason: 'nope' } })).status, 400);
  assert.strictEqual((await req('PUT', '/api/ipa-quest/title', { token: u.token, body: { id: 'ipaq_vowel_master' } })).body.code, 'LOCKED');
  const ach = await req('GET', '/api/ipa-quest/achievements', { token: u.token });
  assert.strictEqual(ach.body.items.length, 9);
});

test('หน้าเว็บ: ลงทะเบียนสคริปต์ · esc · ไม่ส่ง IPA ให้ TTS · ฟอนต์ OFL', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  for (const f of ['js/ipa-quest.js', 'js/ipa-quest-lab.js', 'js/ipa-quest-admin.js', 'css/ipa-quest.css']) assert.ok(html.includes(f), f);
  assert.ok(html.includes('id="admin-ipaq"'));
  for (const f of ['ipa-quest.js', 'ipa-quest-lab.js', 'ipa-quest-admin.js']) {
    const js = fs.readFileSync(path.join(ROOT, 'public', 'js', f), 'utf8');
    const risky = [...js.matchAll(/\$\{(?:[a-zA-Z]+\.)+(word|th|ipa|text|howTh|mistakeTh|tipTh|explain|prompt|note|title|titleTh|nameTh|sentence|desc|name)\}/g)].map((m) => m[0]);
    assert.deepStrictEqual(risky, [], f);
  }
  const core = fs.readFileSync(path.join(ROOT, 'public', 'js', 'ipa-quest.js'), 'utf8');
  assert.ok(!/sayText\([^)]*(sym|ipa)\b/.test(core), 'ไม่ส่งสัญลักษณ์ IPA ให้ TTS');
  assert.ok(fs.existsSync(path.join(ROOT, 'public', 'fonts', 'CHARIS-SIL-OFL.txt')));
  assert.ok(fs.readFileSync(path.join(ROOT, 'public', 'css', 'ipa-quest.css'), 'utf8').includes('"EQ IPA"'));
});
