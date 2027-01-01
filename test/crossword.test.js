/*
  v1.29.0 Crossword เล่นกับเพื่อน (Co-op) — ทดสอบกับฐานข้อมูลจริง (eq_test) ผ่าน HTTP/WebSocket จริง
    - ตัวสร้างกระดาน: ทุกระดับ A1–C1 หลาย seed → 8–12 คำ · ตัวอักษรตัดกันตรง · ไม่มีคำซ้ำ · ทุกคำตัดกับคำอื่น · นิยามไม่ใบ้คำตอบ · เลขข้อถูกต้อง
    - ไม่มีคำตอบของคำที่ยังไม่ไขในข้อมูลที่ส่งให้หน้าเว็บ · คนนอกห้องดูสถานะ/ตอบ/ขอคำใบ้ไม่ได้
    - ชวนได้เฉพาะเพื่อน · ห้องเต็ม 4 คน · ออกจากห้องแล้วคนอื่นเข้าแทนได้
    - ตอบผิดไม่ได้อะไร · ตอบถูกได้ EXP · คำเดียวกันตอบพร้อมกัน → ได้คนเดียว · ไขครบ → โบนัสเฉพาะคนที่ช่วยไข
    - คำใบ้ 3 ครั้ง/กระดาน · คำที่ใช้คำใบ้ได้ EXP ครึ่งเดียว · เพดาน EXP รายวัน
    - WebSocket: สมาชิกอีกคนได้ cw:update · เพื่อนได้ cw:invite · ข้อความในหน้าเว็บผ่าน esc()
*/
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const WebSocket = require('ws');

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/eq_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-phase0';

const pool = require('../config/db');
const { createApp } = require('../app');
const realtime = require('../realtime');
const G = require('../services/crossword/generator');
const CW = require('../services/crossword');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let server; let base; let wsBase;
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
async function makeUser(prefix = 'cw') {
  const name = `${prefix}${Date.now() % 1e7}${Math.floor(Math.random() * 1e4)}`.slice(0, 20);
  const r = await req('POST', '/api/auth/register', { body: { username: name, email: `${name}@gmail.com`, password: 'password123' } });
  const me = await req('GET', '/api/auth/me', { token: r.body.token });
  return { token: r.body.token, id: me.body.user.id, name };
}
const befriend = (a, b) => pool.query("INSERT INTO friendships (requester_id, addressee_id, status) VALUES ($1, $2, 'accepted')", [a.id, b.id]);
const puzzleOf = async (code) => (await pool.query('SELECT puzzle FROM crossword_rooms WHERE code = $1', [code])).rows[0].puzzle;
const ans = (u, code, idx, answer) => req('POST', `/api/crossword/rooms/${code}/answer`, { token: u.token, body: { idx, answer } });
const expOf = async (u) => Number((await pool.query("SELECT COALESCE(SUM(amount),0) AS n FROM exp_log WHERE user_id = $1 AND reason = 'crossword'", [u.id])).rows[0].n);
async function room(level = 'A2', ...others) {
  const host = await makeUser('cwh');
  const c = await req('POST', '/api/crossword/rooms', { token: host.token, body: { level } });
  assert.strictEqual(c.status, 200, JSON.stringify(c.body));
  for (const o of others) { const j = await req('POST', '/api/crossword/rooms/join', { token: o.token, body: { code: c.body.code } }); assert.strictEqual(j.status, 200); }
  return { host, code: c.body.code, view: c.body };
}

test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  server = http.createServer(createApp());
  realtime.attach(server);
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  wsBase = `ws://127.0.0.1:${server.address().port}`;
});
test.after(async () => { await new Promise((r) => server.close(r)); await pool.end(); });
test.beforeEach(() => CW._hits.clear());

test('ตัวสร้างกระดาน: ทุกระดับ หลาย seed → กระดานถูกกติกา crossword', async () => {
  for (const lv of ['A1', 'A2', 'B1', 'B2', 'C1']) {
    const { rows } = await pool.query(
      `SELECT e.headword AS word, s.thai_meaning AS th, s.simple_definition AS en, s.pos FROM vocab_senses s JOIN vocab_entries e ON e.id = s.entry_id
        WHERE s.cefr = $1 AND s.thai_meaning IS NOT NULL AND s.simple_definition IS NOT NULL`, [lv]);
    for (let seed = 1; seed <= 12; seed += 1) {
      const pz = G.generate(rows, seed * 1013);
      assert.ok(pz.words.length >= G.MIN_WORDS && pz.words.length <= G.MAX_WORDS, `${lv}/${seed} จำนวนคำ ${pz.words.length}`);
      const cells = G.cellsOf(pz);   // โยน error ถ้าตัวอักษรตัดกันไม่ตรง
      assert.strictEqual(new Set(pz.words.map((w) => w.answer)).size, pz.words.length, 'ไม่มีคำซ้ำ');
      for (const w of pz.words) {
        assert.match(w.answer, /^[a-z]{3,10}$/);
        assert.strictEqual(w.len, w.answer.length);
        assert.ok(w.th && w.en, 'มีคำใบ้ไทย + อังกฤษ');
        assert.ok(!new RegExp(`\\b${w.answer}\\b`, 'i').test(w.en), `นิยามไม่ใบ้คำตอบ (${w.answer})`);
        assert.ok(w.row >= 0 && w.col >= 0 && (w.dir === 'across' ? w.col + w.len <= pz.cols : w.row + w.len <= pz.rows), 'อยู่ในกระดาน');
        const crossings = [...cells.values()].filter((c) => c.words.length > 1 && c.words.some((x) => x.idx === w.idx)).length;
        assert.ok(crossings >= 1, `คำ ${w.answer} ตัดกับคำอื่น`);
      }
      // ช่องเริ่มคำเดียวกันใช้เลขเดียวกัน · เลขเรียงตามแถวแล้วคอลัมน์
      const starts = [...new Map(pz.words.map((w) => [`${w.row},${w.col}`, w])).values()].sort((a, b) => a.row - b.row || a.col - b.col);
      starts.forEach((w, i) => assert.strictEqual(w.num, i + 1));
      // ไม่มีช่องติดกันที่ไม่ได้อยู่ในคำเดียวกัน (กันคำสองตัวอักษรที่ไม่ได้ตั้งใจ)
      for (const c of cells.values()) {
        for (const [dr, dc, dir] of [[0, 1, 'across'], [1, 0, 'down']]) {
          const n = cells.get(`${c.r + dr},${c.c + dc}`);
          if (!n) continue;
          const shared = pz.words.some((w) => w.dir === dir && c.words.some((x) => x.idx === w.idx) && n.words.some((x) => x.idx === w.idx));
          assert.ok(shared, `${lv}/${seed} ช่อง ${c.r},${c.c} ติดกับ ${n.r},${n.c} แต่ไม่อยู่ในคำ ${dir} เดียวกัน`);
        }
      }
    }
  }
});

test('สร้างห้อง: ไม่ส่งคำตอบให้หน้าเว็บ · ระดับไม่ถูกต้องถูกปฏิเสธ · คนนอกห้องถูกห้าม', async () => {
  const bad = await makeUser();
  assert.strictEqual((await req('POST', '/api/crossword/rooms', { token: bad.token, body: { level: 'Z9' } })).status, 400);
  assert.strictEqual((await req('POST', '/api/crossword/rooms', { body: { level: 'A1' } })).status, 401);
  const { code, view } = await room('B1');
  const pz = await puzzleOf(code);
  const raw = JSON.stringify(view);
  assert.ok(view.words.every((w) => !('answer' in w)), 'ไม่มีฟิลด์ answer');
  assert.deepStrictEqual(view.letters, {}, 'ยังไม่มีตัวอักษรที่เปิด');
  for (const w of pz.words) assert.ok(!raw.includes(`:"${w.answer}"`), `ไม่มีคำตอบ ${w.answer} เป็นค่าในข้อมูล`);   // ตรวจเฉพาะค่า (คำตอบอย่าง "level" ซ้ำกับชื่อฟิลด์ได้)
  assert.strictEqual(view.words.length, pz.words.length);
  const out = await makeUser();
  assert.strictEqual((await req('GET', `/api/crossword/rooms/${code}`, { token: out.token })).status, 403);
  assert.strictEqual((await ans(out, code, 0, pz.words[0].answer)).status, 403);
  assert.strictEqual((await req('POST', `/api/crossword/rooms/${code}/hint`, { token: out.token, body: { idx: 0 } })).status, 403);
  assert.strictEqual((await req('GET', '/api/crossword/rooms/ZZZZZZ', { token: out.token })).status, 404);
});

test('ชวนได้เฉพาะเพื่อน · ห้องเต็ม 4 คน · ออกแล้วคนใหม่เข้าแทนได้ · เข้าห้องใหม่ = ออกจากห้องเดิมอัตโนมัติ', async () => {
  const { host, code } = await room('A1');
  const stranger = await makeUser();
  const inv1 = await req('POST', `/api/crossword/rooms/${code}/invite`, { token: host.token, body: { friendId: stranger.id } });
  assert.strictEqual(inv1.status, 403); assert.strictEqual(inv1.body.code, 'NOT_FRIEND');
  assert.strictEqual((await req('POST', `/api/crossword/rooms/${code}/invite`, { token: host.token, body: { friendId: host.id } })).status, 403);
  const f = await makeUser('cwf'); await befriend(host, f);
  assert.strictEqual((await req('POST', `/api/crossword/rooms/${code}/invite`, { token: host.token, body: { friendId: f.id } })).status, 200);
  const ov = await req('GET', '/api/crossword', { token: f.token });
  assert.ok(ov.body.invites.some((i) => i.code === code && i.from.id === host.id), 'เพื่อนเห็นคำเชิญ');
  assert.ok(!('email' in ov.body.invites[0].from), 'ไม่ส่งอีเมลผู้ชวน');
  // คำเชิญไม่ใช่เงื่อนไขการเข้า — รหัสห้องเข้าได้เหมือนกัน · เต็ม 4 คน
  const p = [f, await makeUser(), await makeUser()];
  for (const u of p) assert.strictEqual((await req('POST', '/api/crossword/rooms/join', { token: u.token, body: { code: code.toLowerCase() } })).status, 200);
  const fifth = await makeUser();
  const full = await req('POST', '/api/crossword/rooms/join', { token: fifth.token, body: { code } });
  assert.strictEqual(full.status, 409); assert.strictEqual(full.body.code, 'FULL');
  assert.strictEqual((await req('GET', '/api/crossword', { token: f.token })).body.invites.length, 0, 'เข้าแล้ว คำเชิญหายไป');
  // ออก 1 คน → คนที่ 5 เข้าได้ · สีไม่ซ้ำกัน
  assert.strictEqual((await req('POST', `/api/crossword/rooms/${code}/leave`, { token: p[2].token })).status, 200);
  const j5 = await req('POST', '/api/crossword/rooms/join', { token: fifth.token, body: { code } });
  assert.strictEqual(j5.status, 200);
  assert.strictEqual(new Set(j5.body.members.map((m) => m.color)).size, 4);
  // สร้างห้องใหม่ → ออกจากห้องเดิม
  await req('POST', '/api/crossword/rooms', { token: fifth.token, body: { level: 'A2' } });
  assert.strictEqual((await req('GET', `/api/crossword/rooms/${code}`, { token: fifth.token })).status, 403);
  // เจ้าของห้องออก → ส่งต่อเจ้าของห้อง · ทุกคนออก → ห้องปิด
  await req('POST', `/api/crossword/rooms/${code}/leave`, { token: host.token });
  const left = (await pool.query('SELECT host_id, status FROM crossword_rooms WHERE code = $1', [code])).rows[0];
  assert.notStrictEqual(left.host_id, host.id); assert.strictEqual(left.status, 'playing');
  for (const u of [f, p[0], p[1]]) await req('POST', `/api/crossword/rooms/${code}/leave`, { token: u.token });
  assert.strictEqual((await pool.query('SELECT status FROM crossword_rooms WHERE code = $1', [code])).rows[0].status, 'closed');
});

test('ตอบ: ผิดไม่ได้ EXP · ถูกได้ EXP และเปิดตัวอักษร · ตอบคำเดียวกันพร้อมกันได้คนเดียว · ไขครบได้โบนัสเฉพาะคนที่ช่วย', async () => {
  const b = await makeUser('cwb'); const idle = await makeUser('cwi');
  const { host, code } = await room('A2', b, idle);
  const pz = await puzzleOf(code);
  const w0 = pz.words[0];
  const wrong = await ans(host, code, w0.idx, 'q'.repeat(w0.len));
  assert.strictEqual(wrong.status, 200); assert.strictEqual(wrong.body.correct, false);
  assert.strictEqual((await ans(host, code, w0.idx, 'ab')).status, 400, 'ความยาวผิด');
  assert.strictEqual(await expOf(host), 0);
  const ok = await ans(host, code, w0.idx, ` ${w0.answer.toUpperCase()} `);
  assert.strictEqual(ok.body.correct, true);
  assert.strictEqual(ok.body.exp.gained, CW.CFG.expWord);
  const solved = ok.body.view.words.find((w) => w.idx === w0.idx);
  assert.strictEqual(solved.answer, w0.answer); assert.strictEqual(solved.by.id, host.id);
  assert.strictEqual(Object.keys(ok.body.view.letters).length >= w0.len, true);
  // ตอบซ้ำคำที่ไขแล้ว → 409 already · ไม่ได้ EXP เพิ่ม
  const again = await ans(b, code, w0.idx, w0.answer);
  assert.strictEqual(again.body.already, true);
  // พร้อมกัน 2 คน คำเดียว → ได้คนเดียว
  const w1 = pz.words[1];
  const [r1, r2] = await Promise.all([ans(host, code, w1.idx, w1.answer), ans(b, code, w1.idx, w1.answer)]);
  assert.strictEqual([r1.body, r2.body].filter((x) => x.correct && !x.already).length, 1, 'ได้คนเดียว');
  assert.strictEqual(Number((await pool.query('SELECT COUNT(*) AS n FROM crossword_solves s JOIN crossword_rooms r ON r.id = s.room_id WHERE r.code = $1 AND s.word_idx = $2', [code, w1.idx])).rows[0].n), 1);
  // ที่เหลือ b ไข → ไขครบ
  let last;
  for (const w of pz.words.slice(2)) last = await ans(b, code, w.idx, w.answer);
  assert.strictEqual(last.body.finished, true);
  assert.strictEqual(last.body.finishBonus, CW.CFG.expFinish);
  assert.strictEqual(last.body.view.status, 'finished');
  assert.ok(last.body.view.words.every((w) => w.solved && w.answer));
  const hostWords = r1.body.correct && !r1.body.already ? 2 : 1;
  assert.strictEqual(await expOf(host), hostWords * CW.CFG.expWord + CW.CFG.expFinish);
  assert.strictEqual(await expOf(b), (pz.words.length - hostWords) * CW.CFG.expWord + CW.CFG.expFinish);
  assert.strictEqual(await expOf(idle), 0, 'คนที่ไม่ได้ไขไม่ได้โบนัส');
  // จบแล้วตอบ/ขอคำใบ้ไม่ได้
  assert.strictEqual((await req('POST', `/api/crossword/rooms/${code}/hint`, { token: b.token, body: { idx: 0 } })).status, 409);
  const ov = await req('GET', '/api/crossword', { token: b.token });
  assert.strictEqual(ov.body.active, null);
  assert.ok(ov.body.recent.some((x) => x.code === code && x.status === 'finished'));
});

test('คำใบ้ 3 ครั้ง/กระดาน · ไม่เปิดตัวสุดท้าย · คำที่ใช้คำใบ้ได้ EXP ครึ่งเดียว', async () => {
  const b = await makeUser('cwb');
  const { host, code } = await room('B1', b);
  const pz = await puzzleOf(code);
  const long = pz.words.filter((w) => w.len >= 5);
  const h1 = await req('POST', `/api/crossword/rooms/${code}/hint`, { token: host.token, body: { idx: long[0].idx } });
  assert.strictEqual(h1.status, 200);
  const r = long[0].row + (long[0].dir === 'down' ? h1.body.pos : 0); const c = long[0].col + (long[0].dir === 'across' ? h1.body.pos : 0);
  assert.strictEqual(h1.body.view.letters[`${r},${c}`], long[0].answer[h1.body.pos], 'เปิดตัวอักษรถูกตำแหน่ง');
  assert.ok(!h1.body.view.words.find((w) => w.idx === long[0].idx).answer, 'ยังไม่เปิดคำตอบทั้งคำ');
  assert.strictEqual(h1.body.view.hintsLeft, 2);
  await req('POST', `/api/crossword/rooms/${code}/hint`, { token: b.token, body: { idx: long[0].idx } });
  await req('POST', `/api/crossword/rooms/${code}/hint`, { token: b.token, body: { idx: long[1].idx } });
  const h4 = await req('POST', `/api/crossword/rooms/${code}/hint`, { token: host.token, body: { idx: long[1].idx } });
  assert.strictEqual(h4.status, 409); assert.strictEqual(h4.body.code, 'NO_HINTS');
  const got = await ans(b, code, long[0].idx, long[0].answer);
  assert.strictEqual(got.body.exp.gained, CW.CFG.expWordHinted);
  assert.strictEqual((await req('POST', `/api/crossword/rooms/${code}/hint`, { token: b.token, body: { idx: long[0].idx } })).status, 409, 'ไขแล้วขอคำใบ้ไม่ได้');
});

test('เพดาน EXP รายวัน: ได้ไม่เกิน dailyCap แต่ยังบันทึกว่าใครไข', async () => {
  const b = await makeUser('cwb');
  const { host, code } = await room('A1', b);
  await pool.query("INSERT INTO exp_log (user_id, amount, reason) VALUES ($1, $2, 'crossword')", [host.id, CW.CFG.dailyCap - 2]);
  const pz = await puzzleOf(code);
  const a1 = await ans(host, code, pz.words[0].idx, pz.words[0].answer);
  assert.strictEqual(a1.body.exp.gained, 2); assert.strictEqual(a1.body.exp.capped, true);
  const a2 = await ans(host, code, pz.words[1].idx, pz.words[1].answer);
  assert.strictEqual(a2.body.correct, true); assert.strictEqual(a2.body.exp.gained, 0);
  assert.strictEqual(await expOf(host), CW.CFG.dailyCap);
  const ov = await req('GET', '/api/crossword', { token: host.token });
  assert.strictEqual(ov.body.expToday, CW.CFG.dailyCap);
});

test('WebSocket: สมาชิกอีกคนได้ cw:update เมื่อมีคนไข · เพื่อนได้ cw:invite (ไม่มีอีเมล)', async () => {
  const b = await makeUser('cwb');
  const t = await req('POST', '/api/realtime/ticket', { token: b.token });
  const ws = new WebSocket(`${wsBase}/ws?ticket=${t.body.ticket}`);
  const got = [];
  ws.on('message', (m) => { try { const d = JSON.parse(m); if (String(d.type).startsWith('cw:')) got.push(d); } catch (_) { /* - */ } });
  await new Promise((r) => ws.on('open', r)); await sleep(200);
  const host = await makeUser('cwh'); await befriend(host, b);
  const c = await req('POST', '/api/crossword/rooms', { token: host.token, body: { level: 'A1' } });
  const code = c.body.code;
  const inv = await req('POST', `/api/crossword/rooms/${code}/invite`, { token: host.token, body: { friendId: b.id } });
  assert.strictEqual(inv.body.online, true);
  await sleep(300);
  const iv = got.find((g) => g.type === 'cw:invite');
  assert.ok(iv && iv.code === code && iv.from.id === host.id, 'ได้ cw:invite');
  assert.ok(!JSON.stringify(iv).includes('@'), 'ไม่มีอีเมลใน payload');
  await req('POST', '/api/crossword/rooms/join', { token: b.token, body: { code } });
  const pz = await puzzleOf(code);
  const r = await ans(host, code, pz.words[0].idx, pz.words[0].answer);
  await sleep(400);
  const up = got.filter((g) => g.type === 'cw:update' && g.code === code);
  assert.ok(up.some((g) => g.version === r.body.view.version && g.event === 'solve'), 'ได้ cw:update พร้อม version ใหม่');
  assert.ok(!got.some((g) => JSON.stringify(g).includes(`:"${pz.words[1].answer}"`)), 'ไม่มีคำตอบที่ยังไม่ไขใน WebSocket');
  ws.close();
});

test('หน้าเว็บ: ข้อความจากผู้เล่น/คลังคำผ่าน esc() ทุกจุด · ลงทะเบียนหน้า/ไอคอน/สคริปต์ครบ', () => {
  const ROOT = path.join(__dirname, '..');
  const js = fs.readFileSync(path.join(ROOT, 'public/js/crossword.js'), 'utf8');
  // app().toast() ใช้ textContent (ไม่ใช่ HTML) จึงไม่ต้อง esc — ตรวจเฉพาะบรรทัดที่สร้าง HTML
  const htmlLines = js.split('\n').filter((l) => !l.includes('toast('));
  const raw = htmlLines.join('\n').match(/\$\{(?:[a-z]+\.)+(?:th|en|name|username|code|level|answer|pos)\}/g) || [];
  assert.deepStrictEqual(raw, [], `ค่าที่ไม่ผ่าน esc(): ${raw.join(', ')}`);
  assert.ok(!/innerHTML\s*=\s*[^`'"]*\bmsg\b/.test(js), 'ไม่ใส่ข้อความ WebSocket ลง innerHTML ตรง ๆ');
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.ok(html.includes('id="screen-crossword"') && html.includes('data-nav-to="crossword"') && html.includes('js/crossword.js') && html.includes('css/crossword.css'));
  const app = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
  assert.ok(/'crossword':\s*\{ screen: 'screen-crossword'/.test(app) && app.includes("startsWith('cw:')"));
  assert.ok(fs.readFileSync(path.join(ROOT, 'public/assets/icons/icons.svg'), 'utf8').includes('id="grid-3x3"'));
  assert.ok(fs.readFileSync(path.join(ROOT, 'public/assets/illustrations/illustrations.svg'), 'utf8').includes('id="il-crossword"'));
});
