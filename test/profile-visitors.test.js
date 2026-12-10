/*
  v1.33.0 ผู้เข้าชมโปรไฟล์ + กรอบรูปโปรไฟล์ + ฉายา — ฐานข้อมูลจริง + HTTP จริง (ผู้เล่นหลายบัญชี)
  ไม่มีการอัปโหลดภาพเอง: ตรวจว่า endpoint อัปโหลดไม่มีอยู่
*/
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/eq_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-phase0';
const pool = require('../config/db');
const { createApp } = require('../app');
const VI = require('../services/visitors');

let server; let base;
function req(method, p, { token, body, raw, type, headers } = {}) {
  return new Promise((resolve, reject) => {
    const data = raw || (body ? Buffer.from(JSON.stringify(body)) : null);
    const h = { 'Content-Type': type || 'application/json', ...(headers || {}) };
    if (token) h.Authorization = `Bearer ${token}`;
    if (data) h['Content-Length'] = data.length;
    const r = http.request(base + p, { method, headers: h }, (res) => {
      const chunks = []; res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks); let b = buf;
        if ((res.headers['content-type'] || '').includes('json')) { try { b = JSON.parse(buf.toString()); } catch (_) { /* */ } }
        resolve({ status: res.statusCode, body: b, headers: res.headers });
      });
    });
    r.on('error', reject); if (data) r.write(data); r.end();
  });
}
async function makeUser(prefix = 'pm') {
  const name = `${prefix}${Date.now() % 1e7}${Math.floor(Math.random() * 1e4)}`.slice(0, 20);
  const r = await req('POST', '/api/auth/register', { body: { username: name, email: `${name}@gmail.com`, password: 'password123' } });
  const me = await req('GET', '/api/auth/me', { token: r.body.token });
  return { token: r.body.token, id: me.body.user.id, name };
}
const setPrivacy = (u, patch) => req('PUT', '/api/privacy', { token: u.token, body: patch });

test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { await new Promise((r) => server.close(r)); await pool.end(); });

test('ไม่มีระบบอัปโหลดภาพพื้นหลัง (ตัดออก) · endpoint ไม่มี', async () => {
  const a = await makeUser('nu');
  for (const [m, p] of [['GET', '/api/profile-bg'], ['POST', '/api/profile-bg/upload']]) {
    assert.strictEqual((await req(m, p, { token: a.token, raw: Buffer.from('x'), type: 'image/png' })).status, 404, `${m} ${p}`);
  }
  const media = await req('GET', '/media/pbg/0123456789abcdef0123456789abcdef.webp');
  assert.ok(!String(media.headers['content-type'] || '').startsWith('image/'), 'ไม่มีไฟล์ภาพที่ผู้ใช้อัปโหลด');
});

test('ผู้เล่น B เห็นพื้นหลังจากร้าน กรอบ และฉายาของ A ตามสิทธิ์โปรไฟล์ · ส่วนตัว/บล็อก = ไม่เห็น', async () => {
  const a = await makeUser('va'); const b = await makeUser('vb');
  await pool.query("INSERT INTO user_cosmetics (user_id, item_id, via) VALUES ($1, 'pf_cute_cat', 'purchase'), ($1, 'pb_night_library', 'purchase')", [a.id]);
  assert.strictEqual((await req('POST', '/api/cosmetics/equip', { token: a.token, body: { kind: 'pframe', itemId: 'pf_cute_cat' } })).status, 200);
  assert.strictEqual((await req('POST', '/api/cosmetics/equip', { token: a.token, body: { kind: 'pbg', itemId: 'pb_night_library' } })).status, 200);
  await pool.query("UPDATE users SET raid_title = 'raid-title:ice-dragon-slayer' WHERE id = $1", [a.id]);
  await setPrivacy(a, { profile: 'public' });
  const p = (await req('GET', `/api/profile/${a.id}`, { token: b.token })).body;
  assert.strictEqual(p.profileBg, 'pb_night_library'); assert.strictEqual(p.pframe, 'pf_cute_cat', 'กรอบที่สวม');
  assert.ok(!('profileBgUrl' in p));
  const cat = (await req('GET', '/api/cosmetics', { token: a.token })).body;
  assert.strictEqual(p.title, 'Ice Dragon Slayer'); assert.strictEqual(cat.title, p.title, 'ฉายาบนหัวโปรไฟล์ของเจ้าของ = ที่คนอื่นเห็น');
  const looks = (await req('GET', `/api/avatar/looks?ids=${a.id}`, { token: b.token })).body.looks[a.id];
  assert.strictEqual(looks.pframe, 'pf_cute_cat', 'กรอบในรายการ/อันดับ/แชท');
  assert.strictEqual((await req('GET', '/api/avatar/me', { token: a.token })).body.frames.pframe, 'pf_cute_cat', 'กรอบของตัวเองหลังรีเฟรช');
  await setPrivacy(a, { profile: 'private' });
  const q = (await req('GET', `/api/profile/${a.id}`, { token: b.token })).body;
  assert.strictEqual(q.private, true); assert.ok(!q.profileBg && !q.title);
  await setPrivacy(a, { profile: 'public' });
  await pool.query('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2)', [a.id, b.id]);
  assert.strictEqual((await req('GET', `/api/profile/${a.id}`, { token: b.token })).status, 404);
});

test('ผู้เข้าชม: บันทึกเฉพาะเปิดหน้าโปรไฟล์จริง · ไม่ซ้ำ · ไม่นับตัวเอง/ส่วนตัว/บล็อก/ปิดการตั้งค่า · ดูได้เฉพาะเจ้าของ', async () => {
  const a = await makeUser('oa'); const b = await makeUser('ob'); const c = await makeUser('oc'); const d = await makeUser('od'); const e = await makeUser('oe');
  await setPrivacy(a, { profile: 'public' });
  const count = async () => Number((await pool.query('SELECT COUNT(*) FROM profile_visits WHERE owner_id = $1', [a.id])).rows[0].count);
  // โหลดเบื้องหลัง (ไม่มี visit=1) = ไม่บันทึก
  await req('GET', `/api/profile/${a.id}`, { token: b.token });
  assert.strictEqual(await count(), 0);
  const v1 = await req('GET', `/api/profile/${a.id}?visit=1`, { token: b.token });
  assert.strictEqual(v1.body.visit.recorded, true); assert.strictEqual(await count(), 1);
  // ซ้ำทันที = แถวเดิม จำนวนเดิม
  await req('GET', `/api/profile/${a.id}?visit=1`, { token: b.token });
  let r = (await pool.query('SELECT visit_count, first_at, last_at FROM profile_visits WHERE owner_id = $1 AND visitor_id = $2', [a.id, b.id])).rows;
  assert.strictEqual(r.length, 1); assert.strictEqual(r[0].visit_count, 1);
  // ผ่านไป 31 นาที = นับเพิ่ม 1 · เวลาล่าสุดอัปเดต · ครั้งแรกคงเดิม
  await pool.query("UPDATE profile_visits SET last_at = NOW() - INTERVAL '31 minutes', first_at = NOW() - INTERVAL '2 days' WHERE owner_id = $1 AND visitor_id = $2", [a.id, b.id]);
  await req('GET', `/api/profile/${a.id}?visit=1`, { token: b.token });
  r = (await pool.query('SELECT visit_count, first_at, last_at FROM profile_visits WHERE owner_id = $1 AND visitor_id = $2', [a.id, b.id])).rows;
  assert.strictEqual(r[0].visit_count, 2); assert.ok(new Date(r[0].last_at) > new Date(Date.now() - 60000)); assert.ok(new Date(r[0].first_at) < new Date(Date.now() - 86400000));
  // ดูของตัวเอง = ไม่บันทึก
  await req('GET', `/api/profile/${a.id}?visit=1`, { token: a.token });
  // c ปิดประวัติผู้เข้าชม = การเข้าชมของ c ไม่ถูกบันทึก
  await setPrivacy(c, { visitHistory: false });
  assert.strictEqual((await req('GET', `/api/profile/${a.id}?visit=1`, { token: c.token })).body.visit.recorded, false);
  // d ถูก a บล็อก → ดูไม่ได้ ไม่บันทึก · e บล็อก a → ไม่บันทึก
  await pool.query('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2), ($3, $4)', [a.id, d.id, e.id, a.id]);
  assert.strictEqual((await req('GET', `/api/profile/${a.id}?visit=1`, { token: d.token })).status, 404);
  const ev = await req('GET', `/api/profile/${a.id}?visit=1`, { token: e.token });
  assert.ok(!ev.body.visit || ev.body.visit.recorded === false);
  assert.strictEqual(await count(), 1);
  // โปรไฟล์ส่วนตัว = ผู้ชมไม่เห็น ไม่บันทึก
  const f = await makeUser('of');
  await setPrivacy(a, { profile: 'private' });
  assert.strictEqual((await req('GET', `/api/profile/${a.id}?visit=1`, { token: f.token })).body.visit.recorded, false);
  await setPrivacy(a, { profile: 'public' });
  // ดูได้เฉพาะเจ้าของ: endpoint ไม่มีพารามิเตอร์เจ้าของ · คนอื่นได้ของตัวเอง (ว่าง)
  assert.strictEqual((await req('GET', '/api/profile/visitors')).status, 401);
  const bList = (await req('GET', '/api/profile/visitors', { token: b.token })).body;
  assert.strictEqual(bList.visitors.length, 0);
  assert.strictEqual((await req('GET', `/api/profile/visitors?owner=${a.id}`, { token: b.token })).body.visitors.length, 0, 'ส่ง owner ปลอมไม่มีผล');
  // สรุปของ a
  const s = (await req('GET', '/api/profile/visitors/summary', { token: a.token })).body;
  assert.deepStrictEqual([s.enabled, s.uniqueWindow, s.unseen, s.recent.length, s.recent[0].id], [true, 1, 1, 1, b.id]);
  assert.ok(!('email' in s.recent[0]) && !JSON.stringify(s).includes('@gmail.com'), 'ไม่ส่งข้อมูลส่วนตัว');
  await req('POST', '/api/profile/visitors/seen', { token: a.token, body: {} });
  assert.strictEqual((await req('GET', '/api/profile/visitors/summary', { token: a.token })).body.unseen, 0);
  // เจ้าของปิดการตั้งค่า = ไม่เห็นรายชื่อ (กติกาเดียวกันทุกคน)
  await setPrivacy(a, { visitHistory: false });
  assert.strictEqual((await req('GET', '/api/profile/visitors/summary', { token: a.token })).body.enabled, false);
  assert.strictEqual((await req('GET', '/api/profile/visitors', { token: a.token })).body.visitors.length, 0);
  await setPrivacy(a, { visitHistory: true });
  // b ถูกบล็อกภายหลัง → หายจากรายชื่อของ a
  await pool.query('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2)', [a.id, b.id]);
  assert.strictEqual((await req('GET', '/api/profile/visitors/summary', { token: a.token })).body.total, 0);
});

test('ผู้เข้าชมล่าสุด 3 คน · เรียงจากล่าสุด · แบ่งหน้าด้วย cursor · เลเวล/แรงก์ตามสิทธิ์ของผู้เข้าชม · ลบหลัง 180 วัน', async () => {
  const a = await makeUser('ma');
  await setPrivacy(a, { profile: 'public' });
  const vs = [];
  for (let i = 0; i < 5; i += 1) vs.push(await makeUser(`mv${i}`));
  for (const v of vs) { VI._limiter.reset && VI._limiter.reset(); await req('GET', `/api/profile/${a.id}?visit=1`, { token: v.token }); }
  // เวลาเข้าชมต่างกันชัดเจน: vs[4] ล่าสุด
  for (let i = 0; i < 5; i += 1) await pool.query(`UPDATE profile_visits SET last_at = NOW() - ($3 || ' minutes')::interval WHERE owner_id = $1 AND visitor_id = $2`, [a.id, vs[i].id, String((5 - i) * 10)]);
  await setPrivacy(vs[4], { level: 'public' });
  const s = (await req('GET', '/api/profile/visitors/summary', { token: a.token })).body;
  assert.deepStrictEqual(s.recent.map((x) => x.id), [vs[4].id, vs[3].id, vs[2].id]);
  assert.strictEqual(s.recent[0].level, 1, 'vs4 เปิดเลเวลเป็นสาธารณะ'); assert.ok(!('level' in s.recent[1]), 'vs3 ซ่อนเลเวล (ค่าเริ่มต้น: เพื่อน)');
  const p1 = (await req('GET', '/api/profile/visitors?limit=2', { token: a.token })).body;
  const p2 = (await req('GET', `/api/profile/visitors?limit=2&cursor=${encodeURIComponent(p1.next)}`, { token: a.token })).body;
  const p3 = (await req('GET', `/api/profile/visitors?limit=2&cursor=${encodeURIComponent(p2.next)}`, { token: a.token })).body;
  assert.deepStrictEqual([...p1.visitors, ...p2.visitors, ...p3.visitors].map((x) => x.id), [...vs].reverse().map((v) => v.id));
  assert.strictEqual(p3.next, null);
  assert.strictEqual((await req('GET', '/api/profile/visitors?cursor=garbage', { token: a.token })).status, 200);
  await pool.query("UPDATE profile_visits SET last_at = NOW() - INTERVAL '181 days' WHERE owner_id = $1 AND visitor_id = $2", [a.id, vs[0].id]);
  await VI.purge();
  assert.strictEqual((await req('GET', '/api/profile/visitors/summary', { token: a.token })).body.total, 4);
});

test('กันปั๊มยอด: ผู้ชม 1 คนบันทึกได้ไม่เกิน 60 โปรไฟล์ต่อชั่วโมง (ยังเปิดดูได้)', async () => {
  const v = await makeUser('sp');
  const owners = []; for (let i = 0; i < 3; i += 1) owners.push(await makeUser(`so${i}`));
  for (const o of owners) await setPrivacy(o, { profile: 'public' });
  for (let i = 0; i < 60; i += 1) VI._limiter.check(`visit:${v.id}`);
  const r = await req('GET', `/api/profile/${owners[0].id}?visit=1`, { token: v.token });
  assert.strictEqual(r.status, 200); assert.strictEqual(r.body.visit.recorded, false);
});
