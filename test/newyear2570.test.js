/*
  v1.43.0 New Year Festival 2570 — "A New Chapter" (event new-year-2570)
  ช่วงเวลา (เวลาไทย) · ธีมตามฤดูกาล · เช็กอิน/เควสต์ผูกการเรียนจริง · รับซ้ำ/กดพร้อมกันไม่ได้ · ของขวัญวันปีใหม่ไม่ต้องออนไลน์ตอนเที่ยงคืน
  · ผู้ดูแลแก้วันเวลา/สวิตช์ได้ (มีบันทึก) · ฟีเจอร์ P1 เปิดไม่ได้ · ผู้เล่นทั่วไปเข้าหน้าแอดมินไม่ได้ · ข้อมูลเดิม (Coin/EXP) ไม่หาย
*/
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/eq_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-phase0';
const pool = require('../config/db');
const { createApp } = require('../app');
const ny = require('../services/newyear2570');
const N = require('../config/newyear2570');
const SEASON = require('../config/season');
const xm = require('../services/christmas');

const T_DEC31 = Date.parse('2026-12-31T10:00:00+07:00');
const at = (t) => { ny._setNow(t ? () => t : null); xm._setNow(t ? () => t : null); SEASON._setNow(t ? () => t : null); };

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
async function makeAdmin() {
  const u = await makeUser('nya');
  await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [u.id]);
  return u;
}
async function answers(uid, n, { skill = 'vocab', correct = true, t = T_DEC31 } = {}) {
  for (let i = 0; i < n; i += 1) {
    await pool.query('INSERT INTO answer_events (user_id, skill, item_id, level, correct, created_at) VALUES ($1, $2, $3, $4, $5, $6)',
      [uid, skill, `nyt${i}`, 'A1', correct, new Date(t - 1000 * (i + 1))]);
  }
}
const coinsOf = async (uid) => { await require('../services/coins').ensureWallet(pool, uid); return coinsRaw(uid); };   // กระเป๋าใหม่มี Coin ต้อนรับ 150 → สร้างก่อนวัดส่วนต่าง
const coinsRaw = async (uid) => (await pool.query('SELECT balance FROM coin_wallets WHERE user_id = $1', [uid])).rows[0]?.balance ?? 0;
const expOf = async (uid) => (await pool.query('SELECT exp FROM users WHERE id = $1', [uid])).rows[0].exp;
const owns = async (uid, item) => Boolean((await pool.query('SELECT 1 FROM user_cosmetics WHERE user_id = $1 AND item_id = $2', [uid, item])).rows[0]);

test.before(async () => {
  await require('../db/migrate').runMigrations(pool);
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  await pool.query("DELETE FROM season_settings WHERE season_key = 'newyear2570'");
  ny._clearCache();
  at(T_DEC31);
});
test.after(async () => { at(null); await new Promise((r) => server.close(r)); await pool.end(); });

test('ช่วงเวลา (เวลาไทย): 30 ธ.ค. 00:00 เริ่ม · 10 ม.ค. 23:59 ยังจัด · 11 ม.ค. รับรางวัลค้างได้ · 18 ม.ค. จบ · ธีมปีใหม่ชนะคริสต์มาสช่วงซ้อน', async () => {
  const s = await ny.loadSettings(true);
  const st = (iso) => ny.statusOf(s, Date.parse(iso));
  assert.strictEqual(st('2026-12-29T23:59:59+07:00'), 'scheduled');
  assert.strictEqual(st('2026-12-30T00:00:00+07:00'), 'active');
  assert.strictEqual(st('2027-01-10T23:59:59+07:00'), 'active');
  assert.strictEqual(st('2027-01-11T00:00:00+07:00'), 'claim_only');
  assert.strictEqual(st('2027-01-18T00:00:00+07:00'), 'ended');
  at(Date.parse('2026-12-29T12:00:00+07:00')); assert.strictEqual(SEASON.active().key, 'christmas');
  at(Date.parse('2026-12-30T12:00:00+07:00')); assert.strictEqual(SEASON.active().key, 'newyear');
  at(T_DEC31);
  const r = await req('GET', '/api/season');
  assert.strictEqual(r.body.season.key, 'newyear');
  assert.deepStrictEqual(r.body.season.flags, { snow: true, music: true, fireworks: true });   // v1.43.0 เพลงปีใหม่เปิดเป็นค่าเริ่มต้น
});

test('Hub: สถานะจริงจากเซิร์ฟเวอร์ · ฟีเจอร์ P1 แสดงเป็น "เร็ว ๆ นี้" (ปิด) · ต้องเข้าสู่ระบบ', async () => {
  const u = await makeUser();
  let r = await req('GET', '/api/new-year');
  assert.strictEqual(r.status, 401);
  r = await req('GET', '/api/new-year', { token: u.token });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body.eventId, 'new-year-2570'); assert.strictEqual(r.body.status, 'active');
  assert.strictEqual(r.body.celebrationAt, new Date('2027-01-01T00:00:00+07:00').toISOString());
  assert.strictEqual(r.body.quests.length, 3);
  assert.deepStrictEqual(r.body.comingSoon, [], 'ทุกส่วนของกิจกรรมมีระบบจริงแล้ว (ไม่มีรายการ "เร็ว ๆ นี้")');
  assert.ok(r.body.resolution && r.body.tree && r.body.goal && r.body.letter, 'P1 ที่พร้อมแล้วต้องเปิด');
  assert.strictEqual(r.body.newYearGift.open, false); assert.strictEqual(r.body.newYearGift.canClaim, false);
  assert.strictEqual(r.body.starter.canClaim, true);
});

test('เช็กอิน: ต้องเรียนก่อน (ถูก ≥ 5 ข้อวันนี้) · ได้ Coin + EXP · วันละครั้ง · กดพร้อมกัน 5 ครั้งได้ครั้งเดียว · วันใหม่เช็กอินได้อีก', async () => {
  at(T_DEC31);
  const u = await makeUser();
  let r = await req('POST', '/api/new-year/checkin', { token: u.token });
  assert.strictEqual(r.status, 409); assert.strictEqual(r.body.code, 'LEARN_FIRST');
  await answers(u.id, 4); await answers(u.id, 3, { correct: false });
  r = await req('POST', '/api/new-year/checkin', { token: u.token });
  assert.strictEqual(r.body.code, 'LEARN_FIRST');   // ผิดไม่นับ
  await answers(u.id, 1);
  const c0 = await coinsOf(u.id); const e0 = await expOf(u.id);
  const rs = await Promise.all([1, 2, 3, 4, 5].map(() => req('POST', '/api/new-year/checkin', { token: u.token })));
  assert.strictEqual(rs.filter((x) => x.status === 200).length, 1, JSON.stringify(rs.map((x) => x.body)));
  assert.ok(rs.filter((x) => x.status !== 200).every((x) => x.body.code === 'ALREADY'));
  assert.strictEqual(await coinsOf(u.id) - c0, N.DEFAULTS.rewards.checkinCoins);
  assert.ok(await expOf(u.id) - e0 >= N.DEFAULTS.rewards.checkinExp);
  const nextDay = T_DEC31 + 86400000;
  at(nextDay);
  r = await req('POST', '/api/new-year/checkin', { token: u.token });
  assert.strictEqual(r.body.code, 'LEARN_FIRST');   // การเรียนของเมื่อวานไม่นับวันนี้
  await answers(u.id, 5, { t: nextDay });
  r = await req('POST', '/api/new-year/checkin', { token: u.token });
  assert.strictEqual(r.status, 200);
  const s = await req('GET', '/api/new-year', { token: u.token });
  assert.strictEqual(s.body.checkin.days, 2); assert.strictEqual(s.body.checkin.claimedToday, true);
  at(T_DEC31);
});

test('เควสต์: นับจากการเรียนจริงของวันนี้ · ยังไม่ครบ = รับไม่ได้ · รับซ้ำไม่ได้ · เควสต์ของวันอื่นรับไม่ได้ · โบนัสต้องรับครบ 3 ข้อก่อน', async () => {
  at(T_DEC31);
  const u = await makeUser();
  const todays = ny.questsFor(ny.bkkDay(T_DEC31));
  const other = N.QUEST_POOL.find((q) => !todays.some((x) => x.id === q.id));
  let r = await req('POST', `/api/new-year/quests/${other.id}/claim`, { token: u.token });
  assert.strictEqual(r.body.code, 'NOT_TODAY');
  r = await req('POST', `/api/new-year/quests/${todays[0].id}/claim`, { token: u.token });
  assert.strictEqual(r.body.code, 'NOT_DONE');
  r = await req('POST', `/api/new-year/quests/${N.BONUS.id}/claim`, { token: u.token });
  assert.strictEqual(r.body.code, 'NOT_DONE');
  // ทำทุกเควสต์ของวันจริง ๆ (ตอบถูกทุกทักษะ + EXP การพูด)
  for (const skill of ['vocab', 'grammar', 'listening', 'reading']) await answers(u.id, 12, { skill });
  await pool.query("INSERT INTO exp_log (user_id, amount, reason, created_at) VALUES ($1, 5, 'speaking', $2)", [u.id, new Date(T_DEC31 - 5000)]);
  const c0 = await coinsOf(u.id);
  let sum = 0;
  for (const q of todays) {
    r = await req('POST', `/api/new-year/quests/${q.id}/claim`, { token: u.token });
    assert.strictEqual(r.status, 200, `${q.id} ${JSON.stringify(r.body)}`); sum += q.coins;
    r = await req('POST', `/api/new-year/quests/${q.id}/claim`, { token: u.token });
    assert.strictEqual(r.body.code, 'ALREADY');
  }
  r = await req('POST', `/api/new-year/quests/${N.BONUS.id}/claim`, { token: u.token });
  assert.strictEqual(r.status, 200); sum += N.BONUS.coins;
  assert.strictEqual(await coinsOf(u.id) - c0, sum);
});

test('ของขวัญต้อนรับ: กรอบ Midnight 2570 (มีในชุดกรอบจริง) + Coin · ครั้งเดียว (กดพร้อมกันได้ครั้งเดียว) · ใส่กรอบได้จริง', async () => {
  at(T_DEC31);
  const u = await makeUser();
  const c0 = await coinsOf(u.id);
  const rs = await Promise.all([1, 2, 3, 4].map(() => req('POST', '/api/new-year/starter', { token: u.token })));
  assert.strictEqual(rs.filter((x) => x.status === 200).length, 1);
  assert.ok(await owns(u.id, N.STARTER.frame));
  assert.strictEqual(await coinsOf(u.id) - c0, N.DEFAULTS.rewards.starterCoins);
  const svg = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'assets', 'frames', 'frames.svg'), 'utf8');
  assert.ok(svg.includes(`<symbol id="${N.STARTER.frame}"`), 'ไม่มีภาพกรอบจริงในชุดกรอบ');
  const COS = require('../services/cosmetics');
  await COS.equip(u.id, 'pframe', N.STARTER.frame);   // ใส่ได้จริง (ตรวจความเป็นเจ้าของ)
  const v = await pool.query('SELECT profile_frame FROM users WHERE id = $1', [u.id]);
  assert.strictEqual(v.rows[0].profile_frame, N.STARTER.frame);
});

test('ของขวัญวันปีใหม่: ก่อน 1 ม.ค. ล็อก · 1 ม.ค. ตอนบ่าย (ไม่ต้องเที่ยงคืน) รับได้ · หลังจบกิจกรรมยังรับค้างได้ถึงวันสุดท้าย · ได้ฉายา New Beginning ครั้งเดียว', async () => {
  const u = await makeUser();
  at(T_DEC31);
  let r = await req('POST', '/api/new-year/gift', { token: u.token });
  assert.strictEqual(r.status, 409); assert.strictEqual(r.body.code, 'NOT_YET');
  at(Date.parse('2027-01-01T15:30:00+07:00'));
  r = await req('POST', '/api/new-year/gift', { token: u.token });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  assert.ok(await owns(u.id, N.NEWYEAR_GIFT.title));
  r = await req('POST', '/api/new-year/gift', { token: u.token });
  assert.strictEqual(r.body.code, 'ALREADY');
  const late = await makeUser();
  at(Date.parse('2027-01-14T09:00:00+07:00'));   // จบกิจกรรมแล้ว แต่ยังอยู่ในช่วงรับรางวัล
  r = await req('POST', '/api/new-year/gift', { token: late.token });
  assert.strictEqual(r.status, 200);
  r = await req('POST', '/api/new-year/checkin', { token: late.token });
  assert.strictEqual(r.body.code, 'ENDED');   // เช็กอินใหม่ไม่ได้หลังจบ
  at(Date.parse('2027-01-19T09:00:00+07:00'));
  r = await req('POST', '/api/new-year/starter', { token: late.token });
  assert.strictEqual(r.body.code, 'ENDED');
  at(T_DEC31);
});

test('ผู้ดูแล: ผู้เล่นทั่วไปเข้าไม่ได้ · แก้วันเวลาได้ (มีบันทึก) · วันไม่ถูกต้อง = ไม่รับ · ฟีเจอร์ P1 เปิดไม่ได้ · ปิด Hub = กิจกรรมปิดทันที', async () => {
  at(T_DEC31);
  const u = await makeUser(); const a = await makeAdmin();
  let r = await req('GET', '/api/admin/new-year', { token: u.token });
  assert.strictEqual(r.status, 403);
  r = await req('PUT', '/api/admin/new-year', { token: u.token, body: { enabled: false } });
  assert.strictEqual(r.status, 403);
  r = await req('GET', '/api/admin/new-year', { token: a.token });
  assert.strictEqual(r.status, 200);
  r = await req('PUT', '/api/admin/new-year', { token: a.token, body: { flags: { ny_hack: true, ny_quests: 'yes' } } });
  assert.strictEqual(r.status, 200); assert.strictEqual(r.body.settings.flags.ny_hack, undefined); assert.strictEqual(r.body.settings.flags.ny_quests, true);   // สวิตช์แปลก/ค่าไม่ใช่ boolean ถูกเพิกเฉย
  r = await req('PUT', '/api/admin/new-year', { token: a.token, body: { startsAt: '2027-01-20T00:00:00+07:00' } });
  assert.strictEqual(r.body.code, 'BAD_RANGE');
  r = await req('PUT', '/api/admin/new-year', { token: a.token, body: { endsAt: '2027-01-12T00:00:00+07:00', rewards: { checkinCoins: 20 } } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  assert.strictEqual(r.body.settings.endsAt, new Date('2027-01-12T00:00:00+07:00').toISOString());
  assert.strictEqual(r.body.settings.rewards.checkinCoins, 20);
  assert.ok(r.body.log.length >= 1);
  r = await req('PUT', '/api/admin/new-year', { token: a.token, body: { flags: { ny_hub: false } } });
  r = await req('GET', '/api/new-year', { token: u.token });
  assert.strictEqual(r.body.status, 'disabled');
  r = await req('POST', '/api/new-year/starter', { token: u.token });
  assert.strictEqual(r.body.code, 'FEATURE_OFF');
  // คืนค่าเริ่มต้น (ไม่กระทบเทสต์อื่น)
  await pool.query("DELETE FROM season_settings WHERE season_key = 'newyear2570'"); ny._clearCache();
});

/* ================= P1 ================= */
test('My English Resolution: เลือกเป้า · เปลี่ยนได้วันละครั้ง · นับวันที่ทำได้จากการเรียนจริง (ไม่ต้องติดกัน) · รางวัล 1/3 วัน · รับซ้ำไม่ได้ · ไม่ลงโทษวันที่ขาด', async () => {
  at(T_DEC31);
  const u = await makeUser();
  let r = await req('POST', '/api/new-year/resolution', { token: u.token, body: { goal: 'hack' } });
  assert.strictEqual(r.body.code, 'BAD_GOAL');
  r = await req('POST', '/api/new-year/resolution', { token: u.token, body: { goal: 'grammar' } });
  assert.strictEqual(r.status, 200); assert.strictEqual(r.body.goal, 'grammar'); assert.strictEqual(r.body.canChange, false);
  r = await req('POST', '/api/new-year/resolution', { token: u.token, body: { goal: 'words10' } });
  assert.strictEqual(r.body.code, 'CHANGE_LIMIT');
  // วันแรก (30 ธ.ค.) ทำครบ · 31 ธ.ค. ไม่ได้ทำ (ไม่ลงโทษ) · ทำวันที่ 1, 2 ม.ค.
  await answers(u.id, 8, { skill: 'grammar', t: Date.parse('2026-12-30T12:00:00+07:00') });
  await answers(u.id, 3, { skill: 'grammar' });   // 31 ธ.ค. ทำไม่ครบ
  r = await req('POST', '/api/new-year/resolution/res3/claim', { token: u.token });
  assert.strictEqual(r.body.code, 'NOT_DONE');
  r = await req('POST', '/api/new-year/resolution/res1/claim', { token: u.token });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  r = await req('POST', '/api/new-year/resolution/res1/claim', { token: u.token });
  assert.strictEqual(r.body.code, 'ALREADY');
  for (const d of ['2027-01-01T10:00:00+07:00', '2027-01-02T10:00:00+07:00']) await answers(u.id, 8, { skill: 'grammar', t: Date.parse(d) });
  at(Date.parse('2027-01-02T18:00:00+07:00'));
  const s = await req('GET', '/api/new-year', { token: u.token });
  assert.strictEqual(s.body.resolution.daysMet, 3);
  assert.deepStrictEqual(s.body.resolution.metDays, ['2026-12-30', '2027-01-01', '2027-01-02']);
  assert.strictEqual(s.body.resolution.canChange, true);   // วันใหม่เปลี่ยนได้
  r = await req('POST', '/api/new-year/resolution/res3/claim', { token: u.token });
  assert.strictEqual(r.status, 200);
  // นาทีฝึกจริง: นับนาทีที่มีการตอบ ไม่ใช่เวลาเปิดหน้าจอ
  const v = await makeUser();
  await req('POST', '/api/new-year/resolution', { token: v.token, body: { goal: 'minutes10' } });
  const t0 = Date.parse('2027-01-02T09:00:00+07:00');
  for (let m = 0; m < 9; m += 1) await pool.query('INSERT INTO answer_events (user_id, skill, item_id, correct, created_at) VALUES ($1, $2, $3, $4, $5)', [v.id, 'vocab', 'x', true, new Date(t0 + m * 60000)]);
  let sv = await req('GET', '/api/new-year', { token: v.token });
  assert.strictEqual(sv.body.resolution.today.progress, 9); assert.strictEqual(sv.body.resolution.today.met, false);
  await pool.query('INSERT INTO answer_events (user_id, skill, item_id, correct, created_at) VALUES ($1, $2, $3, $4, $5)', [v.id, 'vocab', 'x', false, new Date(t0 + 15 * 60000)]);
  sv = await req('GET', '/api/new-year', { token: v.token });
  assert.strictEqual(sv.body.resolution.today.met, true);
  at(T_DEC31);
});

test('ต้นไม้ดาวอธิษฐาน: เลือกได้เฉพาะคำอวยพรในรายการ · วันละ 1 ดวง · ได้ Coin เมื่อเรียนวันนั้นแล้ว · ยอดรวมทั้งเซิร์ฟเวอร์จากข้อมูลจริง', async () => {
  at(T_DEC31);
  const a = await makeUser(); const b = await makeUser();
  const before = (await req('GET', '/api/new-year', { token: a.token })).body.tree.total;
  let r = await req('POST', '/api/new-year/wish', { token: a.token, body: { wishId: 99 } });
  assert.strictEqual(r.body.code, 'BAD_WISH');
  r = await req('POST', '/api/new-year/wish', { token: a.token, body: { wishId: '<script>' } });
  assert.strictEqual(r.body.code, 'BAD_WISH');
  r = await req('POST', '/api/new-year/wish', { token: a.token, body: { wishId: 3 } });
  assert.strictEqual(r.status, 200); assert.strictEqual(r.body.coins, 0); assert.ok(r.body.noCoinReason);   // ยังไม่ได้เรียนวันนี้
  r = await req('POST', '/api/new-year/wish', { token: a.token, body: { wishId: 4 } });
  assert.strictEqual(r.body.code, 'ALREADY');
  await answers(b.id, 1);
  const c0 = await coinsOf(b.id);
  r = await req('POST', '/api/new-year/wish', { token: b.token, body: { wishId: 3 } });
  assert.strictEqual(r.body.coins, 5); assert.strictEqual(await coinsOf(b.id) - c0, 5);
  const s = await req('GET', '/api/new-year', { token: a.token });
  assert.strictEqual(s.body.tree.total, before + 2);
  assert.strictEqual(s.body.tree.todayWish, 3); assert.strictEqual(s.body.tree.canWish, false);
  assert.ok(!JSON.stringify(s.body.tree).includes(b.name), 'ต้นไม้ต้องไม่เปิดเผยชื่อผู้เล่น');
});

test('เป้าร่วมทั้งเซิร์ฟเวอร์: นับคำตอบถูกจริงในช่วงกิจกรรม (ก่อนเริ่มไม่นับ) · เป้าคำนวณจากผู้เล่น Active แล้วบันทึกไว้ · ต้องเคยตอบถูกถึงรับได้ · รับครั้งเดียว · ผู้ดูแลแก้เป้าได้', async () => {
  at(T_DEC31);
  await pool.query("DELETE FROM ny_server_goal"); await pool.query("DELETE FROM season_settings WHERE season_key = 'newyear2570'"); ny._clearCache(); ny._setNow(() => T_DEC31);
  const u = await makeUser(); const lurker = await makeUser(); const a = await makeAdmin();
  const total0 = Number((await pool.query("SELECT COUNT(*)::int AS n FROM answer_events WHERE correct AND created_at >= '2026-12-30T00:00:00+07:00' AND created_at < '2027-01-11T00:00:00+07:00'")).rows[0].n);
  await answers(u.id, 6);
  await answers(u.id, 4, { t: Date.parse('2026-12-20T10:00:00+07:00') });   // ก่อนกิจกรรม = ไม่นับ
  let s = await req('GET', '/api/new-year', { token: u.token });
  assert.strictEqual(s.body.goal.correct, total0 + 6);
  assert.strictEqual(s.body.goal.tiers.length, 4);
  assert.ok(s.body.goal.tiers.every((t, i, arr) => i === 0 || t.target > arr[i - 1].target));
  const tiers1 = s.body.goal.tiers.map((t) => t.target);
  // ผู้ดูแลตั้งเป้าใหม่ให้เป้าแรกถึงแล้ว (ทดสอบการรับ)
  let r = await req('PUT', '/api/admin/new-year', { token: a.token, body: { serverGoalTiers: [total0 + 5, total0 + 1000, total0 + 2000, total0 + 3000] } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  r = await req('PUT', '/api/admin/new-year', { token: a.token, body: { serverGoalTiers: [5, 4, 3, 2] } });
  assert.strictEqual(r.body.code, 'BAD_GOAL');
  s = await req('GET', '/api/new-year', { token: u.token });
  assert.notDeepStrictEqual(s.body.goal.tiers.map((t) => t.target), tiers1);
  assert.strictEqual(s.body.goal.tiers[0].reached, true); assert.strictEqual(s.body.goal.tiers[1].reached, false);
  r = await req('POST', '/api/new-year/goal/1/claim', { token: lurker.token });
  assert.strictEqual(r.body.code, 'NOT_ELIGIBLE');
  r = await req('POST', '/api/new-year/goal/2/claim', { token: u.token });
  assert.strictEqual(r.body.code, 'NOT_DONE');
  const rs = await Promise.all([1, 2, 3].map(() => req('POST', '/api/new-year/goal/1/claim', { token: u.token })));
  assert.strictEqual(rs.filter((x) => x.status === 200).length, 1);
  await pool.query("DELETE FROM season_settings WHERE season_key = 'newyear2570'"); ny._clearCache();
});

test('จดหมายถึงตัวเอง: ส่วนตัว (คนอื่นอ่านไม่ได้ · ไม่อยู่ในข้อมูล Hub/โปรไฟล์) · บันทึก/แก้/ลบได้ · ลบแล้วหายจริง · รางวัลครั้งเดียวเมื่อเขียน ≥ 20 คำ · กันอักขระควบคุม/ยาวเกิน', async () => {
  at(T_DEC31);
  const u = await makeUser(); const other = await makeUser();
  let r = await req('GET', '/api/new-year/letter', { token: u.token });
  assert.strictEqual(r.body.letter, null); assert.ok(r.body.templates.A1.starter.includes('Dear Future Me'));
  r = await req('PUT', '/api/new-year/letter', { token: u.token, body: { level: 'Z9', body: 'hi' } });
  assert.strictEqual(r.body.code, 'BAD_LEVEL');
  r = await req('PUT', '/api/new-year/letter', { token: u.token, body: { level: 'A2', body: 'x'.repeat(2001) } });
  assert.strictEqual(r.body.code, 'TOO_LONG');
  r = await req('PUT', '/api/new-year/letter', { token: u.token, body: { level: 'A2', body: 'Dear me, short\u202E note <b>hi</b>' } });
  assert.strictEqual(r.status, 200); assert.strictEqual(r.body.reward, null);
  assert.ok(!r.body.letter.body.includes('\u202E'));
  assert.ok(r.body.letter.body.includes('<b>hi</b>'), 'เก็บข้อความตามที่เขียน (หน้าเว็บ escape ตอนแสดง)');
  const secret = 'Dear Future Me, this year I am going to practise English every day because I want to talk with friends from other countries and read books. I hope you are proud.';
  const c0 = await coinsOf(u.id);
  r = await req('PUT', '/api/new-year/letter', { token: u.token, body: { level: 'A2', body: secret } });
  assert.ok(r.body.reward && r.body.reward.coins === 20);
  r = await req('PUT', '/api/new-year/letter', { token: u.token, body: { level: 'B1', body: `${secret} Edited.` } });
  assert.strictEqual(r.body.reward, null); assert.strictEqual(r.body.letter.level, 'B1');
  assert.strictEqual(await coinsOf(u.id) - c0, 20);
  // คนอื่นไม่เห็น
  const o = await req('GET', '/api/new-year/letter', { token: other.token });
  assert.strictEqual(o.body.letter, null);
  const hub = await req('GET', '/api/new-year', { token: u.token });
  assert.ok(!JSON.stringify(hub.body).includes('practise English every day'), 'ข้อมูล Hub ต้องไม่มีเนื้อหาจดหมาย');
  const prof = await req('GET', `/api/profile/${u.id}`, { token: other.token });
  assert.strictEqual(prof.status, 200);
  assert.ok(!JSON.stringify(prof.body || {}).includes('practise English every day'));
  r = await req('DELETE', '/api/new-year/letter', { token: u.token });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(Number((await pool.query('SELECT COUNT(*)::int AS n FROM ny_letters WHERE user_id = $1', [u.id])).rows[0].n), 0);
});

/* ================= Vocabulary Hunt · New Year Story ================= */
test('Vocabulary Hunt: คำของวันเหมือนกันทุกคนแต่ตำแหน่งต่างกัน · ไม่เผยตำแหน่งคำที่ยังไม่เจอ · เลือกผิดไม่นับ · เลือกกลับด้านได้ · ครบ 6 คำได้รางวัลครั้งเดียว', async () => {
  at(T_DEC31);
  const u = await makeUser(); const v = await makeUser();
  const s1 = (await req('GET', '/api/new-year', { token: u.token })).body.hunt;
  const s2 = (await req('GET', '/api/new-year', { token: v.token })).body.hunt;
  assert.strictEqual(s1.rows.length, 8); assert.ok(s1.rows.every((r) => /^[A-Z]{8}$/.test(r)));
  assert.deepStrictEqual(s1.words.map((w) => w.th), s2.words.map((w) => w.th), 'คำของวันต้องเหมือนกัน');
  assert.notDeepStrictEqual(s1.rows, s2.rows, 'ตารางต้องต่างกันแต่ละคน');
  assert.ok(s1.words.every((w) => !w.w && !w.at), 'ห้ามส่งคำตอบ/ตำแหน่งของคำที่ยังไม่เจอ');
  let r = await req('POST', '/api/new-year/hunt/find', { token: u.token, body: { r1: 9, c1: 0, r2: 0, c2: 0 } });
  assert.strictEqual(r.body.code, 'BAD_CELL');
  r = await req('POST', '/api/new-year/hunt/find', { token: u.token, body: { r1: 0, c1: 0, r2: 0, c2: 1 } });
  assert.strictEqual(r.body.hit, false);
  const G = ny.huntGrid(u.id, ny.bkkDay(T_DEC31));
  const c0 = await coinsOf(u.id);
  for (let i = 0; i < G.place.length; i += 1) {
    const p = G.place[i];
    const body = i % 2 ? { r1: p.r1, c1: p.c1, r2: p.r0, c2: p.c0 } : { r1: p.r0, c1: p.c0, r2: p.r1, c2: p.c1 };   // สลับทิศทางการลาก
    r = await req('POST', '/api/new-year/hunt/find', { token: u.token, body });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body)); assert.strictEqual(r.body.hit, true);
    assert.ok(r.body.word.ex && r.body.word.th);
    if (i < G.place.length - 1) assert.strictEqual(r.body.reward, null);
  }
  assert.ok(r.body.reward && r.body.reward.coins === 20); assert.strictEqual(r.body.state.done, true);
  const p0 = G.place[0];
  r = await req('POST', '/api/new-year/hunt/find', { token: u.token, body: { r1: p0.r0, c1: p0.c0, r2: p0.r1, c2: p0.c1 } });
  assert.strictEqual(r.body.already, true);
  assert.strictEqual(await coinsOf(u.id) - c0, 20);
  // ใช้พิกัดของอีกคนไม่ได้ (ตารางต่างกัน) — อย่างน้อยหนึ่งคำต้องไม่ตรง
  const Gv = ny.huntGrid(v.id, ny.bkkDay(T_DEC31));
  assert.ok(G.place.some((p, i) => p.r0 !== Gv.place[i].r0 || p.c0 !== Gv.place[i].c0 || p.r1 !== Gv.place[i].r1));
});

test('New Year Story: ตอนที่ยังไม่ถึงวันเปิดอ่านไม่ได้ · ข้อมูลตอนไม่มีเฉลย · ส่งไม่ครบ = ไม่รับ · ผิดได้คำอธิบายแต่ไม่ได้รางวัล · ถูกครบได้รางวัลครั้งเดียว · ครบ 5 ตอนได้โบนัส', async () => {
  const C = require('../config/newyear2570Content');
  const u = await makeUser();
  at(Date.parse('2026-12-30T09:00:00+07:00'));
  let r = await req('GET', '/api/new-year/story/2', { token: u.token });
  assert.strictEqual(r.status, 403); assert.strictEqual(r.body.code, 'LOCKED');
  r = await req('GET', '/api/new-year/story/1', { token: u.token });
  assert.strictEqual(r.status, 200); assert.strictEqual(r.body.questions.length, 3);
  assert.ok(!JSON.stringify(r.body).includes('"a"') && !JSON.stringify(r.body).includes('why'), 'ห้ามมีเฉลย/คำอธิบายก่อนส่ง');
  r = await req('POST', '/api/new-year/story/1/answer', { token: u.token, body: { answers: [1] } });
  assert.strictEqual(r.body.code, 'BAD_ANSWERS');
  const wrong = C.STORY[0].q.map((q) => (q.a + 1) % q.o.length);
  r = await req('POST', '/api/new-year/story/1/answer', { token: u.token, body: { answers: wrong } });
  assert.strictEqual(r.body.score, 0); assert.strictEqual(r.body.reward, null); assert.ok(r.body.results.every((x) => x.why));
  const c0 = await coinsOf(u.id);
  r = await req('POST', '/api/new-year/story/1/answer', { token: u.token, body: { answers: C.STORY[0].q.map((q) => q.a) } });
  assert.strictEqual(r.body.perfect, true); assert.strictEqual(r.body.reward.coins, 15);
  r = await req('POST', '/api/new-year/story/1/answer', { token: u.token, body: { answers: C.STORY[0].q.map((q) => q.a) } });
  assert.strictEqual(r.body.reward, null, 'รางวัลตอนเดิมได้ครั้งเดียว');
  at(Date.parse('2027-01-03T09:00:00+07:00'));   // ตอน 5 เปิดวันที่ 5 ของกิจกรรม
  let last;
  for (const ch of C.STORY.slice(1)) {
    last = await req('POST', `/api/new-year/story/${ch.n}/answer`, { token: u.token, body: { answers: ch.q.map((q) => q.a) } });
    assert.strictEqual(last.status, 200, JSON.stringify(last.body));
  }
  assert.ok(last.body.bonus && last.body.bonus.coins === 50);
  assert.strictEqual(await coinsOf(u.id) - c0, 15 * 5 + 50);
  const st = (await req('GET', '/api/new-year', { token: u.token })).body.story;
  assert.strictEqual(st.doneCount, 5); assert.strictEqual(st.allBonus.claimed, true);
  at(T_DEC31);
});

/* ================= World Raid Chronos · New Year Collection ================= */
test('World Raid ช่วงปีใหม่: บอสทุกเลเวล (รวมบอสประกอบชิ้นส่วน) เป็น Chronos · โมเดล/ฉาก/ภาพมีไฟล์จริง + Animation 10 สถานะ · รางวัลล้มบอส = กรอบ Chronos + ตรา · ผู้ดูแลปิดได้', async () => {
  const fs = require('fs'); const path = require('path');
  const Raid = require('../services/raid'); const R = require('../config/raidBosses');
  const assets = require('../data/raid/assets.json');
  at(T_DEC31); await ny.loadSettings(true);
  for (const level of [1, 7, 15, 42]) {
    const inst = { id: 1, level, family: R.familyForLevel ? R.familyForLevel(level).key : 'forest', skin: null, status: 'active', hp: 100, max_hp: 100, phase: 1, defense: 0, shield_goal: 0, shield_progress: 0, total_damage: 0, participants: 0, version: 1 };
    const d = Raid.publicState(inst, R.DEFAULT_SETTINGS);
    assert.strictEqual(d.skin, 'newyear', `Lv${level}`); assert.match(d.nameEn, /^Chronos, Guardian of Time/);
    for (const u of [d.assets.boss, d.assets.arena, d.assets.art]) assert.ok(u && fs.existsSync(path.join(__dirname, '..', 'public', u)), `Lv${level}: ${u}`);
    const boss = Object.values(assets).find((a) => a.url === d.assets.boss);
    assert.deepStrictEqual([...boss.clips].sort(), ['attack', 'death', 'enrage', 'hit', 'idle', 'phase', 'prepare', 'spawn', 'special', 'stun']);
  }
  const COS = require('../config/cosmetics');
  assert.ok(COS.BY_ID.pf_ny70_chronos, 'กรอบ Chronos อยู่ในแคตตาล็อก');
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'public', 'assets', 'frames', 'frames.svg'), 'utf8').includes('id="pf_ny70_chronos"'));
  assert.deepStrictEqual(R.CHRONOS.rewards.defeat.map((x) => x.id), ['pf_ny70_chronos', 'raid-badge:chronos-2570']);
  // ผู้ดูแลปิด World Raid Chronos → บอสกลับเป็นตามปกติ
  const a = await makeAdmin();
  await req('PUT', '/api/admin/new-year', { token: a.token, body: { flags: { ny_raid_chronos: false } } });
  await ny.loadSettings(true);
  const d2 = Raid.publicState({ id: 1, level: 1, family: 'forest', skin: null, status: 'active', hp: 1, max_hp: 1, phase: 1, defense: 0, shield_goal: 0, shield_progress: 0, total_damage: 0, participants: 0, version: 1 }, R.DEFAULT_SETTINGS);
  assert.notStrictEqual(d2.skin, 'newyear');
  await pool.query("DELETE FROM season_settings WHERE season_key = 'newyear2570'"); ny._clearCache(); await ny.loadSettings(true);
});

test('New Year Collection 2570: ของจริงทุกชิ้น (มีในแคตตาล็อก/ภาพ) · ได้จากกิจกรรม · กรอบแชทต้องหาคำครบ 5 วัน · ตรา Golden Clock เมื่อครบ 6 ชิ้น · รับซ้ำไม่ได้', async () => {
  const fs = require('fs'); const path = require('path'); const COS = require('../config/cosmetics');
  for (const it of N.COLLECTION) assert.ok(COS.BY_ID[it.id], `${it.id} อยู่ในแคตตาล็อก`);
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', 'img', 'profile-bg', 'pb_ny70_fireworks.webp')) && fs.existsSync(path.join(__dirname, '..', 'public', 'img', 'profile-bg', 'pb_ny70_fireworks-sm.webp')));
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'cosmetics-frames.css'), 'utf8').includes('[data-cf="cf_ny70_gold"]'));
  assert.ok(require('../config/achievements').some((x) => x.id === N.GOLDEN_BADGE), 'ตรา Golden Clock อยู่ในรายการความสำเร็จ');
  at(T_DEC31);
  const u = await makeUser();
  let r = await req('POST', '/api/new-year/collection/hunt5/claim', { token: u.token });
  assert.strictEqual(r.body.code, 'NOT_DONE');
  r = await req('POST', '/api/new-year/collection/golden/claim', { token: u.token });
  assert.strictEqual(r.body.code, 'NOT_DONE');
  for (const d of ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']) await pool.query("INSERT INTO ny_hunt (user_id, event_id, day, found, completed_at) VALUES ($1, 'new-year-2570', $2, '{0,1,2,3,4,5}', NOW())", [u.id, d]);
  r = await req('POST', '/api/new-year/collection/hunt5/claim', { token: u.token });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body)); assert.ok(await owns(u.id, 'cf_ny70_gold'));
  r = await req('POST', '/api/new-year/collection/hunt5/claim', { token: u.token });
  assert.strictEqual(r.body.code, 'ALREADY');
  for (const id of ['pf_ny70_midnight', 'tt_ny70_newbeginning', 'pb_ny70_fireworks', 'tt_ny70_starlight', 'pf_ny70_chronos']) await pool.query("INSERT INTO user_cosmetics (user_id, item_id, via) VALUES ($1, $2, 'event') ON CONFLICT DO NOTHING", [u.id, id]);
  const st = (await req('GET', '/api/new-year', { token: u.token })).body.collection;
  assert.strictEqual(st.ownedN, 6); assert.strictEqual(st.badge.canClaim, true);
  const rs = await Promise.all([1, 2, 3].map(() => req('POST', '/api/new-year/collection/golden/claim', { token: u.token })));
  assert.strictEqual(rs.filter((x) => x.status === 200).length, 1);
  assert.ok((await pool.query('SELECT 1 FROM user_achievements WHERE user_id = $1 AND achievement_id = $2', [u.id, N.GOLDEN_BADGE])).rows[0]);
  // ใช้ของได้จริง: พื้นหลังโปรไฟล์ + กรอบแชท
  const COSS = require('../services/cosmetics');
  await COSS.equip(u.id, 'cframe', 'cf_ny70_gold');
});

test('ชุด Avatar 3D ปีใหม่: ซื้อไม่ได้ · มีโมเดล 3D จริง · รับได้เมื่อเช็กอิน/ทำเควสต์ครบ 5 วันจริง · รับครั้งเดียว (กดพร้อมกัน) · สวมได้จริง · ปิดสวิตช์ = รับไม่ได้', async () => {
  const fs = require('fs'); const path = require('path');
  const models = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'avatar', 'models.json'), 'utf8')).models;
  for (const it of N.AVATAR_REWARDS) {
    const m = models.find((x) => x.itemId === it.id);
    assert.ok(m && fs.existsSync(path.join(__dirname, '..', 'public', m.glbUrl.split('?')[0])), `${it.id} มีไฟล์ GLB จริง`);
    assert.ok(m.triangles > 1000 && m.triangles < 20000, `${it.id} งบ polygon ${m.triangles}`);
  }
  const CAT = require('../services/avatar/catalog'); await CAT.syncCatalog(pool); CAT.invalidate();
  at(T_DEC31);
  const u = await makeUser();
  // ซื้อในร้านไม่ได้
  let r = await req('POST', '/api/avatar/purchase', { token: u.token, body: { itemId: 'hat_ny70_fox_party' } });
  assert.notStrictEqual(r.status, 200, JSON.stringify(r.body));
  assert.ok(!(await pool.query('SELECT 1 FROM user_inventory WHERE user_id = $1 AND item_id = $2', [u.id, 'hat_ny70_fox_party'])).rows[0]);
  // ยังไม่ครบ
  let st = (await req('GET', '/api/new-year', { token: u.token })).body.avatar;
  assert.strictEqual(st.items.length, 2); assert.ok(st.items.every((x) => !x.canClaim && x.progress === 0));
  assert.ok(st.items.every((x) => x.thumbnailUrl), 'มีภาพย่อจากโมเดล 3D');
  r = await req('POST', '/api/new-year/avatar/av_foxhat/claim', { token: u.token });
  assert.strictEqual(r.body.code, 'NOT_DONE');
  r = await req('POST', '/api/new-year/avatar/nope/claim', { token: u.token });
  assert.strictEqual(r.body.code, 'BAD_ID');
  // เช็กอิน 4 วัน (ไม่ครบ) → 5 วัน · เควสต์ครบ 4 วันยังไม่ได้สเวตเตอร์
  const days = ['2026-12-30', '2026-12-31', '2027-01-02', '2027-01-04', '2027-01-06'];
  for (const d of days.slice(0, 4)) {
    await pool.query("INSERT INTO xmas_checkins (user_id, event_id, day, tokens, exp) VALUES ($1, 'new-year-2570', $2, 10, 15)", [u.id, d]);
    await pool.query("INSERT INTO xmas_quest_claims (user_id, event_id, day, quest_id, tokens, exp) VALUES ($1, 'new-year-2570', $2, $3, 15, 20)", [u.id, d, N.BONUS.id]);
  }
  await pool.query("INSERT INTO xmas_quest_claims (user_id, event_id, day, quest_id, tokens, exp) VALUES ($1, 'new-year-2570', '2027-01-07', 'nyVocab10', 5, 5)", [u.id]);   // เควสต์อื่น ไม่นับ
  await pool.query("INSERT INTO xmas_checkins (user_id, event_id, day, tokens, exp) VALUES ($1, 'christmas-2026', '2026-12-20', 10, 15)", [u.id]);   // กิจกรรมอื่น ไม่นับ
  r = await req('POST', '/api/new-year/avatar/av_foxhat/claim', { token: u.token });
  assert.strictEqual(r.body.code, 'NOT_DONE');
  await pool.query("INSERT INTO xmas_checkins (user_id, event_id, day, tokens, exp) VALUES ($1, 'new-year-2570', $2, 10, 15)", [u.id, days[4]]);
  st = (await req('GET', '/api/new-year', { token: u.token })).body.avatar;
  const hat = st.items.find((x) => x.id === 'hat_ny70_fox_party'); const top = st.items.find((x) => x.id === 'top_ny70_new_dawn');
  assert.strictEqual(hat.canClaim, true); assert.strictEqual(top.canClaim, false); assert.strictEqual(top.progress, 4);
  const rs = await Promise.all([1, 2, 3].map(() => req('POST', '/api/new-year/avatar/av_foxhat/claim', { token: u.token })));
  assert.strictEqual(rs.filter((x) => x.status === 200).length, 1, JSON.stringify(rs.map((x) => x.body)));
  assert.strictEqual((await pool.query('SELECT COUNT(*)::int AS n FROM user_inventory WHERE user_id = $1 AND item_id = $2', [u.id, 'hat_ny70_fox_party'])).rows[0].n, 1);
  r = await req('POST', '/api/new-year/avatar/av_dawn/claim', { token: u.token });
  assert.strictEqual(r.body.code, 'NOT_DONE');
  // สวมได้จริง
  r = await req('POST', '/api/avatar/equip', { token: u.token, body: { slot: 'hat', itemId: 'hat_ny70_fox_party' } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body)); assert.strictEqual(r.body.outfit.hat, 'hat_ny70_fox_party');
  // ปิดสวิตช์ = รับไม่ได้ (ของที่ได้แล้วยังอยู่)
  await ny.adminUpdate(u.id, { flags: { ny_avatar_items: false } });
  ny._clearCache();
  assert.strictEqual((await ny.loadSettings(true)).flags.ny_avatar_items, false);
  {
    await pool.query("INSERT INTO xmas_quest_claims (user_id, event_id, day, quest_id, tokens, exp) VALUES ($1, 'new-year-2570', '2027-01-08', $2, 15, 20)", [u.id, N.BONUS.id]);
    r = await req('POST', '/api/new-year/avatar/av_dawn/claim', { token: u.token });
    assert.notStrictEqual(r.status, 200);
    assert.ok((await pool.query('SELECT 1 FROM user_inventory WHERE user_id = $1 AND item_id = $2', [u.id, 'hat_ny70_fox_party'])).rows[0]);
    await ny.adminUpdate(u.id, { flags: { ny_avatar_items: true } }); ny._clearCache();
    r = await req('POST', '/api/new-year/avatar/av_dawn/claim', { token: u.token });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  }
  assert.strictEqual((await pool.query("SELECT COUNT(*)::int AS n FROM user_inventory WHERE user_id = $1 AND item_id LIKE '%ny70%'", [u.id])).rows[0].n, 2);
  at(null);
});
