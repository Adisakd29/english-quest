/*
  v1.32.0 พื้นหลังโปรไฟล์ — ฐานข้อมูลจริง + HTTP จริง
  - ซื้อด้วย Coin ผ่านระบบร้านเดิม: ราคา/ยอดตรวจฝั่งเซิร์ฟเวอร์ · หัก Coin + บันทึกของในธุรกรรมเดียว · กดซ้ำ/หลายแท็บหักครั้งเดียว
  - ซื้อแล้วไม่ใส่ให้อัตโนมัติ · ใช้ได้เฉพาะของที่มี · คืนค่าเริ่มต้นฟรี · บันทึกที่บัญชี
  - คนอื่นเห็นตามสิทธิ์ "โปรไฟล์" เดิม (ส่วนตัว/ถูกบล็อก → ไม่ส่ง profileBg)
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
const C = require('../config/cosmetics');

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
  const name = `pb${Date.now() % 1e7}${Math.floor(Math.random() * 1e4)}`.slice(0, 20);
  const r = await req('POST', '/api/auth/register', { body: { username: name, email: `${name}@gmail.com`, password: 'password123' } });
  const me = await req('GET', '/api/auth/me', { token: r.body.token });
  return { token: r.body.token, id: me.body.user.id };
}
const balanceOf = async (u) => Number((await pool.query('SELECT balance FROM coin_wallets WHERE user_id = $1', [u.id])).rows[0].balance);
async function setCoins(u, n) {
  await req('GET', '/api/cosmetics', { token: u.token });   // สร้างกระเป๋า
  await pool.query('UPDATE coin_wallets SET balance = $2 WHERE user_id = $1', [u.id, n]);
}

test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { await new Promise((r) => server.close(r)); await pool.end(); });

test('คลังพื้นหลัง: ห้องสมุดยามค่ำคืน · เมืองนีออน · ท้องฟ้าเหนือเมฆ · มีภาพทั้งสองขนาด (เล็กพอโหลดเร็ว) · CSS ครบ', () => {
  const pbg = C.ALL.filter((f) => f.kind === 'pbg');
  const names = pbg.map((f) => f.nameTh);
  for (const n of ['ห้องสมุดยามค่ำคืน', 'เมืองนีออน', 'ท้องฟ้าเหนือเมฆ']) assert.ok(names.includes(n), n);
  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'profile-bg.css'), 'utf8');
  for (const f of pbg) {
    // v1.43.0 พื้นหลังจากกิจกรรม (ไม่มีขายในร้าน) — เช่น pb_ny70_fireworks · ที่เหลือต้องเป็นของร้านมีราคา
    if (f.source === 'event') { assert.ok(f.event, f.id); assert.ok(!(f.price > 0), `${f.id} ของกิจกรรมต้องไม่มีราคา`); } else { assert.strictEqual(f.source, 'shop'); assert.ok(f.price > 0); }
    for (const v of ['', '-sm']) {
      const p = path.join(__dirname, '..', 'public', 'img', 'profile-bg', `${f.img}${v}.webp`);
      assert.ok(fs.existsSync(p), p);
      assert.ok(fs.statSync(p).size < (v ? 40 : 80) * 1024, `${f.id}${v} เล็กกว่า ${v ? 40 : 80} KB`);
    }
    assert.ok(css.includes(`[data-pbg="${f.id}"]`) && f.pos.m && f.pos.t && f.pos.d, `CSS + จุดโฟกัส ${f.id}`);
  }
});

test('ซื้อพื้นหลัง: หัก Coin ครั้งเดียว (กดซ้ำ/หลายแท็บ) · ไม่ใส่ให้เอง · ใช้/คืนค่าเริ่มต้น · บันทึกที่บัญชี', async () => {
  const u = await makeUser();
  const it = C.BY_ID.pb_night_library;
  await setCoins(u, it.price + 50);
  const cat = await req('GET', '/api/cosmetics', { token: u.token });
  const row = cat.body.items.find((x) => x.id === it.id);
  assert.deepStrictEqual([row.kind, row.owned, row.price, row.img], ['pbg', false, it.price, 'pb_night_library']);
  assert.strictEqual(cat.body.equipped.pbg, null, 'เริ่มต้น = พื้นหลังฟรี');
  // ยังไม่มี → ใช้ไม่ได้
  assert.strictEqual((await req('POST', '/api/cosmetics/equip', { token: u.token, body: { kind: 'pbg', itemId: it.id } })).status, 403);
  // ส่งราคาเองไม่มีผล · 4 แท็บกดซื้อพร้อมกัน → สำเร็จ 1 · อีก 3 = 409 · หัก Coin ครั้งเดียว
  const many = await Promise.all([1, 2, 3, 4].map(() => req('POST', '/api/cosmetics/purchase', { token: u.token, body: { itemId: it.id, price: 1 } })));
  assert.deepStrictEqual(many.map((r) => r.status).sort(), [200, 409, 409, 409]);
  assert.strictEqual(await balanceOf(u), 50);
  const ok = many.find((r) => r.status === 200).body;
  assert.deepStrictEqual([ok.kind, ok.equipped, ok.balance], ['pbg', false, 50]);
  const tx = (await pool.query("SELECT amount, type, description FROM coin_transactions WHERE user_id = $1 AND type = 'COSMETIC_PURCHASE'", [u.id])).rows;
  assert.strictEqual(tx.length, 1); assert.strictEqual(Number(tx[0].amount), -it.price); assert.match(tx[0].description, /พื้นหลังโปรไฟล์ ห้องสมุดยามค่ำคืน/);
  // ซื้อแล้วไม่ใส่ให้อัตโนมัติ
  assert.strictEqual((await pool.query('SELECT profile_bg FROM users WHERE id = $1', [u.id])).rows[0].profile_bg, null);
  const cat2 = await req('GET', '/api/cosmetics', { token: u.token });
  assert.ok(cat2.body.items.find((x) => x.id === it.id).owned); assert.strictEqual(cat2.body.equipped.pbg, null);
  // Coin ไม่พอ → 402 ไม่หัก
  const r402 = await req('POST', '/api/cosmetics/purchase', { token: u.token, body: { itemId: 'pb_neon_city' } });
  assert.strictEqual(r402.status, 402); assert.strictEqual(await balanceOf(u), 50);
  // ใช้ → บันทึกที่บัญชี (อุปกรณ์อื่น = token อื่นของบัญชีเดียวกัน เห็นเหมือนกัน)
  assert.strictEqual((await req('POST', '/api/cosmetics/equip', { token: u.token, body: { kind: 'pbg', itemId: it.id } })).status, 200);
  const login = await req('POST', '/api/auth/login', { body: { identifier: (await pool.query('SELECT email FROM users WHERE id = $1', [u.id])).rows[0].email, password: 'password123' } });
  assert.ok(login.body.token, 'ล็อกอินอีกอุปกรณ์ (สมัครกับล็อกอินในวินาทีเดียวกันได้ JWT ตัวเดียวกันได้)');
  const dev2 = login.body.token;
  assert.strictEqual((await req('GET', '/api/cosmetics', { token: dev2 })).body.equipped.pbg, it.id);
  assert.strictEqual((await req('GET', '/api/profile/me', { token: dev2 })).body.profileBg, it.id);
  // ใส่ของผิดประเภทไม่ได้ · กรอบโปรไฟล์ไม่ถูกเปลี่ยน
  assert.strictEqual((await req('POST', '/api/cosmetics/equip', { token: u.token, body: { kind: 'pframe', itemId: it.id } })).status, 404);
  // คืนค่าเริ่มต้น (ฟรี)
  assert.strictEqual((await req('POST', '/api/cosmetics/equip', { token: u.token, body: { kind: 'pbg', itemId: null } })).status, 200);
  assert.strictEqual((await req('GET', '/api/cosmetics', { token: u.token })).body.equipped.pbg, null);
  assert.strictEqual((await req('GET', '/api/cosmetics', { token: u.token })).body.items.find((x) => x.id === it.id).owned, true, 'คืนค่าแล้วของยังอยู่ในคลัง');
  assert.strictEqual(await balanceOf(u), 50, 'ใช้/คืนค่าไม่เสีย Coin');
});

test('คนอื่นเห็นพื้นหลังตามสิทธิ์ "โปรไฟล์" เดิม · ส่วนตัว/บล็อก = ไม่ส่ง', async () => {
  const owner = await makeUser(); const viewer = await makeUser();
  await setCoins(owner, 1000);
  assert.strictEqual((await req('POST', '/api/cosmetics/purchase', { token: owner.token, body: { itemId: 'pb_above_clouds' } })).status, 200);
  await req('POST', '/api/cosmetics/equip', { token: owner.token, body: { kind: 'pbg', itemId: 'pb_above_clouds' } });
  // ค่าเริ่มต้นของสิทธิ์โปรไฟล์ (ไม่ใช่เพื่อน) → ทำตามค่าเดิมของระบบ
  const def = await req('GET', `/api/profile/${owner.id}`, { token: viewer.token });
  assert.strictEqual(def.body.private ? def.body.profileBg === undefined : def.body.profileBg === 'pb_above_clouds', true);
  assert.strictEqual((await req('PUT', '/api/privacy', { token: owner.token, body: { profile: 'public' } })).status, 200);
  const pub = await req('GET', `/api/profile/${owner.id}`, { token: viewer.token });
  assert.strictEqual(pub.status, 200); assert.strictEqual(pub.body.private, false); assert.strictEqual(pub.body.profileBg, 'pb_above_clouds');
  // เจ้าของตั้งโปรไฟล์เป็น "เฉพาะฉัน" → คนอื่นไม่ได้รับพื้นหลัง
  const put = await req('PUT', '/api/privacy', { token: owner.token, body: { profile: 'private' } });
  assert.strictEqual(put.status, 200, JSON.stringify(put.body));
  const priv = await req('GET', `/api/profile/${owner.id}`, { token: viewer.token });
  assert.strictEqual(priv.body.private, true); assert.ok(!('profileBg' in priv.body) || priv.body.profileBg == null);
  // เจ้าของยังเห็นของตัวเอง
  assert.strictEqual((await req('GET', '/api/profile/me', { token: owner.token })).body.profileBg, 'pb_above_clouds');
  // id ที่ไม่มีในคลัง (ข้อมูลเสีย) → ไม่ส่งต่อ
  await req('PUT', '/api/privacy', { token: owner.token, body: { profile: 'public' } });
  await pool.query("UPDATE users SET profile_bg = 'x\"><script>' WHERE id = $1", [owner.id]);
  assert.strictEqual((await req('GET', `/api/profile/${owner.id}`, { token: viewer.token })).body.profileBg, null);
});
