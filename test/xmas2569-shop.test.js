/*
  v1.35.0 Christmas Collection 2569 (Coin Shop) — ฐานข้อมูลจริง + HTTP จริง
  - 24 ชิ้น: อวาตาร์ 19 (ไฟล์ 2D + โมเดล 3D จริง) · กรอบ 2 · พื้นหลัง 2 · ฉายา 1 · ราคาอยู่ในช่วงที่กำหนด · ไม่มี emoji/placeholder
  - ซื้อด้วย Coin เท่านั้น (ราคาจากเซิร์ฟเวอร์) · หักครั้งเดียว · สวม/ใส่ · บันทึกถาวร · คนอื่นเห็น
  - ช่วงขาย: หมดแล้วซื้อไม่ได้ (ทั้งอวาตาร์และของตกแต่ง) · ร้านซ่อนชิ้นที่ยังไม่มี · ของที่มีแล้วใช้ต่อได้ · แอดมินปรับได้ (audit log)
  - ไม่แตะคอลเลกชันคริสต์มาสเดิม (ของรางวัลกิจกรรม ซื้อไม่ได้) · ธีมคริสต์มาสจาก Magic Words ยังฟรีไม่ขาย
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
const SALE = require('../services/seasonSale');

const ROOT = path.join(__dirname, '..');
const CATALOG = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'avatar', 'catalog.json'), 'utf8'));
const MODELS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'avatar', 'models.json'), 'utf8'));
const XA = CATALOG.items.filter((x) => x.collection === 'xmas2569');
const XC = C.ALL.filter((f) => f.col === 'xmas2569');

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
  const name = `xc${Date.now() % 1e7}${Math.floor(Math.random() * 1e4)}`.slice(0, 20);
  const r = await req('POST', '/api/auth/register', { body: { username: name, email: `${name}@gmail.com`, password: 'password123' } });
  const me = await req('GET', '/api/auth/me', { token: r.body.token });
  return { token: r.body.token, id: me.body.user.id };
}
const balanceOf = async (u) => Number((await pool.query('SELECT balance FROM coin_wallets WHERE user_id = $1', [u.id])).rows[0].balance);
async function setCoins(u, n) {
  await req('GET', '/api/cosmetics', { token: u.token });
  await pool.query('UPDATE coin_wallets SET balance = $2 WHERE user_id = $1', [u.id, n]);
}
async function setWindow(start, end) { await SALE.setWindow('xmas2569', { start, end }); }

test.before(async () => {
  const { runMigrations } = require('../db/migrate');
  await runMigrations(pool);
  const CAT = require('../services/avatar/catalog');
  await CAT.syncCatalog();
  CAT.invalidate();
  await setWindow(null, '2026-12-31T23:59:59+07:00');
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => {
  await setWindow(null, '2026-12-31T23:59:59+07:00').catch(() => {});
  await new Promise((r) => server.close(r)); await pool.end();
});

const BANDS = { top: [150, 250], knit: [350, 600], outerwear: [350, 600], face: [100, 200], hat: [200, 300], accessory: [200, 400], effect: [500, 800], pframe: [400, 600], pbg: [400, 600], title: [300, 300] };
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

test('คลังสินค้า 24 ชิ้น: ครบหมวด · ราคาในช่วง · มีไฟล์ 2D/3D จริง · ไม่มี emoji · ไม่กระทบของเดิม', () => {
  assert.strictEqual(XA.length, 19); assert.strictEqual(XC.length, 5); assert.strictEqual(XA.length + XC.length, 24);
  const count = (slot, pre) => XA.filter((x) => x.slot === slot && (!pre || x.id.includes(pre))).length;
  assert.deepStrictEqual([count('top', '_tee_'), count('top', '_knit_'), count('outerwear'), count('face'), count('hat'), count('accessory'), count('effect')], [5, 2, 1, 3, 3, 3, 2]);
  assert.deepStrictEqual(['pframe', 'pbg', 'title'].map((k) => XC.filter((f) => f.kind === k).length), [2, 2, 1]);
  const col = CATALOG.collections.find((c) => c.id === 'xmas2569');
  assert.strictEqual(col.nameTh, 'คริสต์มาส 2569');
  for (const it of XA) {
    const band = BANDS[it.id.includes('_knit_') ? 'knit' : it.slot];
    assert.ok(it.price >= band[0] && it.price <= band[1], `${it.id} ราคา ${it.price}`);
    assert.strictEqual(it.purchasable, true, it.id); assert.strictEqual(it.eventId, null);
    assert.ok(!EMOJI.test(it.name + it.nameTh), `${it.id} ไม่มี emoji`);
    for (const p of it.parts) {
      const f = path.join(ROOT, 'public', p.url.split('?')[0]);
      assert.ok(fs.existsSync(f), f);
      assert.ok(fs.statSync(f).size > (p.kind === 'back' ? 300 : 600), `${it.id} มีภาพจริง (ไม่ใช่ไฟล์ว่าง)`);
    }
    assert.ok(fs.existsSync(path.join(ROOT, 'public', it.thumbnailUrl.split('?')[0])), `${it.id} thumbnail`);
    const m = MODELS.models.find((x) => x.itemId === it.id);
    assert.ok(m, `${it.id} มีโมเดล 3D`);
    assert.ok(fs.existsSync(path.join(ROOT, 'public', m.glbUrl.split('?')[0])), `${it.id} GLB`);
  }
  for (const f of XC) {
    assert.ok(f.price >= BANDS[f.kind][0] && f.price <= BANDS[f.kind][1], `${f.id} ราคา ${f.price}`);
    assert.strictEqual(f.source, 'shop'); assert.strictEqual(f.sale, 'xmas2569');
  }
  // เสื้อยืดมีลายพิมพ์จริง (ไม่ใช่แค่เปลี่ยนสี): ไฟล์ 2D มีองค์ประกอบลายมากกว่าเสื้อพื้นเดิม
  const plain = fs.readFileSync(path.join(ROOT, 'public', 'assets', 'avatar', 'items', 'top_tee_blue.svg'), 'utf8').length;
  for (const id of ['top_xc69_tee_merry', 'top_xc69_tee_santa', 'top_xc69_tee_tree', 'top_xc69_tee_cat', 'top_xc69_tee_snowman']) {
    const svg = fs.readFileSync(path.join(ROOT, 'public', 'assets', 'avatar', 'items', `${id}.svg`), 'utf8');
    assert.ok(svg.length > plain * 2.4, `${id} มีลายพิมพ์`);
  }
  assert.match(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'avatar', 'items', 'top_xc69_knit_nordic.svg'), 'utf8'), /<pattern/, 'สเวตเตอร์มีลายถัก');
  // กรอบมีภาพจริง (กลางโปร่ง) · พื้นหลังมีไฟล์ 2 ขนาด
  const sprite = fs.readFileSync(path.join(ROOT, 'public', 'assets', 'frames', 'frames.svg'), 'utf8');
  for (const id of ['pf_xc69_lights', 'pf_xc69_goldflake']) assert.ok(sprite.includes(`<symbol id="${id}"`), id);
  assert.match(sprite.split('<symbol id="pf_xc69_lights"')[1].split('</symbol>')[0], /<animate /, 'Christmas Lights มีแอนิเมชัน');
  for (const f of XC.filter((x) => x.kind === 'pbg')) for (const v of ['', '-sm']) assert.ok(fs.existsSync(path.join(ROOT, 'public', 'img', 'profile-bg', `${f.img}${v}.webp`)));
  // ของเดิม: คอลเลกชันคริสต์มาสกิจกรรมยังซื้อด้วย Coin ไม่ได้ · ธีมคริสต์มาสยังเป็นรางวัลกิจกรรม (ไม่ขาย)
  const old = CATALOG.items.filter((x) => x.collection === 'christmas26');
  assert.strictEqual(old.length, 16); assert.ok(old.every((x) => x.purchasable === false && x.eventId === 'christmas-2026'));
  const { PREMIUM_THEMES } = require('../config/events');
  assert.strictEqual(PREMIUM_THEMES['christmas-2026'].name, 'คริสต์มาส 2569'); assert.strictEqual(PREMIUM_THEMES['halloween-2026'].name, 'ฮาโลวีน 2569');
  assert.strictEqual(PREMIUM_THEMES['christmas-2026'].source, 'christmas-2026', 'id ภายในไม่เปลี่ยน');
  assert.ok(!C.ALL.some((f) => f.kind === 'theme'), 'ธีมไม่ได้ขายในร้าน');
});

test('ร้าน Coin: คอลเลกชันคริสต์มาส 2569 · ซื้อ (ราคาจากเซิร์ฟเวอร์) · หักครั้งเดียว · สวม · บันทึกถาวร · คนอื่นเห็น', async () => {
  const u = await makeUser(); const other = await makeUser();
  const tee = XA.find((x) => x.id === 'top_xc69_tee_cat');
  await setCoins(u, 1000);
  const shop = await req('GET', '/api/avatar/shop?collection=xmas2569&size=48', { token: u.token });
  assert.strictEqual(shop.status, 200);
  assert.strictEqual(shop.body.collection, 'xmas2569'); assert.strictEqual(shop.body.total, 19);
  assert.ok(shop.body.items.every((x) => x.sale === 'xmas2569' && x.owned === false));
  assert.strictEqual(shop.body.sales.xmas2569.open, true); assert.strictEqual(shop.body.sales.xmas2569.end, new Date('2026-12-31T23:59:59+07:00').toISOString());
  assert.ok(shop.body.collections.some((c) => c.id === 'xmas2569' && c.nameTh === 'คริสต์มาส 2569'));
  // ของรางวัลกิจกรรมที่แลกด้วยเกล็ดหิมะ (christmas26) ไม่อยู่ในร้าน Coin: ไม่มีชิป · ไม่มีการ์ดในหมวดใด · ซื้อด้วย Coin ไม่ได้
  assert.ok(!shop.body.collections.some((c) => c.id === 'christmas26'), 'ไม่มีชิปของแลกเกล็ดหิมะในร้าน Coin');
  for (const sec of shop.body.sections) {
    for (let p = 1; ; p += 1) {
      const d = (await req('GET', `/api/avatar/shop?section=${sec}&size=48&page=${p}`, { token: u.token })).body;   // eslint-disable-line no-await-in-loop
      assert.ok(!d.items.some((x) => x.collection === 'christmas26' || /_xm26_/.test(x.id)), `หมวด ${sec} ไม่มีของแลกเกล็ดหิมะ`);
      if (!d.more) break;
    }
  }
  for (const id of ['outer_xm26_santa', 'hat_xm26_santa', 'acc_xm26_scarf']) {
    const r = await req('POST', '/api/avatar/purchase', { token: u.token, body: { itemId: id } });
    assert.deepStrictEqual([r.status, r.body.code], [403, 'NOT_FOR_SALE'], id);
  }
  // กรอบของแลกเกล็ดหิมะก็ไม่ขายด้วย Coin (ไม่แสดงในร้านกรอบ · ซื้อไม่ได้)
  const cos = (await req('GET', '/api/cosmetics', { token: u.token })).body;
  assert.ok(!cos.items.some((x) => x.id === 'pf_xm26_wreath' || x.id === 'cf_xm26_cocoa'));
  assert.strictEqual((await req('POST', '/api/cosmetics/purchase', { token: u.token, body: { itemId: 'pf_xm26_wreath' } })).status, 403);
  // ส่งราคาเองไม่มีผล · 3 แท็บพร้อมกัน → สำเร็จ 1
  const many = await Promise.all([1, 2, 3].map(() => req('POST', '/api/avatar/purchase', { token: u.token, body: { itemId: tee.id, price: 1 } })));
  assert.deepStrictEqual(many.map((r) => r.status).sort(), [200, 409, 409]);
  assert.strictEqual(await balanceOf(u), 1000 - tee.price);
  const tx = (await pool.query("SELECT amount FROM coin_transactions WHERE user_id = $1 AND type = 'ITEM_PURCHASE'", [u.id])).rows;
  assert.deepStrictEqual(tx.map((r) => Number(r.amount)), [-tee.price]);
  // สวม + ใบหน้า + เอฟเฟกต์ → บันทึกที่บัญชี
  for (const id of ['face_xc69_rudolph', 'fx_xc69_snow_aura']) assert.strictEqual((await req('POST', '/api/avatar/purchase', { token: u.token, body: { itemId: id } })).status, 200);
  for (const [slot, id] of [['top', tee.id], ['face', 'face_xc69_rudolph'], ['effect', 'fx_xc69_snow_aura']]) {
    const r = await req('POST', '/api/avatar/equip', { token: u.token, body: { slot, itemId: id } });
    assert.strictEqual(r.status, 200, `${slot} ${JSON.stringify(r.body)}`);
  }
  const me = (await req('GET', '/api/avatar/me', { token: u.token })).body;
  assert.deepStrictEqual([me.outfit.top, me.outfit.face, me.outfit.effect], [tee.id, 'face_xc69_rudolph', 'fx_xc69_snow_aura']);
  // คนอื่นเห็น (เมื่อเลือกใช้ Avatar เป็นรูปโปรไฟล์ — สิทธิ์เดิม)
  await req('PUT', '/api/avatar/display', { token: u.token, body: { useAvatar: true } });
  const lk = await req('GET', `/api/avatar/looks?ids=${u.id}`, { token: other.token });
  assert.strictEqual(lk.body.looks[u.id].outfit.top, tee.id); assert.strictEqual(lk.body.looks[u.id].outfit.effect, 'fx_xc69_snow_aura');
  // Coin ไม่พอ → 402 ไม่หัก
  await pool.query('UPDATE coin_wallets SET balance = 10 WHERE user_id = $1', [u.id]);
  assert.strictEqual((await req('POST', '/api/avatar/purchase', { token: u.token, body: { itemId: 'fx_xc69_magic' } })).status, 402);
  assert.strictEqual(await balanceOf(u), 10);
});

test('กรอบ · พื้นหลัง · ฉายา Christmas Spirit: ซื้อ/ใส่ · ฉายาแทนฉายา IPA ที่ติดเอง · คนอื่นเห็น (โปรไฟล์ + ผู้เยี่ยมชม)', async () => {
  const u = await makeUser(); const v = await makeUser();
  await setCoins(u, 3000);
  const cat = await req('GET', '/api/cosmetics', { token: u.token });
  const mine = cat.body.items.filter((x) => x.col === 'xmas2569');
  assert.strictEqual(mine.length, 5);
  assert.deepStrictEqual(mine.map((x) => [x.id, x.price]).sort(), XC.map((f) => [f.id, f.price]).sort(), 'ราคาตามที่กำหนด (ไม่ใช่ราคาตาม rarity)');
  assert.strictEqual(cat.body.sales.xmas2569.open, true);
  let spent = 0;
  for (const f of XC) {
    const r = await req('POST', '/api/cosmetics/purchase', { token: u.token, body: { itemId: f.id, price: 1 } });
    assert.strictEqual(r.status, 200, f.id); spent += f.price;
  }
  assert.strictEqual(await balanceOf(u), 3000 - spent);
  assert.strictEqual((await req('POST', '/api/cosmetics/purchase', { token: u.token, body: { itemId: 'tt_xc69_spirit' } })).status, 409);
  // ฉายา: ใส่แทนฉายา IPA ที่ติดเองอยู่ (ฉายานั้นยังเป็นของผู้ใช้)
  await pool.query("UPDATE users SET ipa_title = 'ipaq_first_steps' WHERE id = $1", [u.id]);
  for (const [kind, id] of [['pframe', 'pf_xc69_lights'], ['pbg', 'pb_xc69_village'], ['title', 'tt_xc69_spirit']]) {
    assert.strictEqual((await req('POST', '/api/cosmetics/equip', { token: u.token, body: { kind, itemId: id } })).status, 200, kind);
  }
  const row = (await pool.query('SELECT profile_frame, profile_bg, shop_title, ipa_title FROM users WHERE id = $1', [u.id])).rows[0];
  assert.deepStrictEqual(row, { profile_frame: 'pf_xc69_lights', profile_bg: 'pb_xc69_village', shop_title: 'tt_xc69_spirit', ipa_title: null });
  const c2 = (await req('GET', '/api/cosmetics', { token: u.token })).body;
  assert.deepStrictEqual([c2.title, c2.titleStyle, c2.equipped.title], ['Christmas Spirit', 'xmas', 'tt_xc69_spirit']);
  // คนอื่นเห็น (ตามสิทธิ์ "โปรไฟล์" เดิม: ตั้งเป็นสาธารณะ): โปรไฟล์ · กรอบใน looks · รายชื่อผู้เยี่ยมชม
  assert.strictEqual((await req('PUT', '/api/privacy', { token: u.token, body: { profile: 'public' } })).status, 200);
  const pub = (await req('GET', `/api/profile/${u.id}`, { token: v.token })).body;
  assert.deepStrictEqual([pub.title, pub.titleStyle, pub.profileBg], ['Christmas Spirit', 'xmas', 'pb_xc69_village']);
  const lk = await req('GET', `/api/avatar/looks?ids=${u.id}`, { token: v.token });
  assert.strictEqual(lk.body.looks[u.id].pframe, 'pf_xc69_lights');
  await req('PUT', '/api/privacy', { token: v.token, body: { profile: 'public' } });
  const visit = await req('GET', `/api/profile/${v.id}?visit=1`, { token: u.token });
  assert.strictEqual(visit.body.visit && visit.body.visit.recorded, true, 'บันทึกการเยี่ยมชม');
  const vis = (await req('GET', '/api/profile/visitors', { token: v.token })).body;
  const mineVisit = vis.visitors.find((x) => Number(x.id) === u.id);
  assert.ok(mineVisit, JSON.stringify(vis).slice(0, 300));
  assert.deepStrictEqual([mineVisit.title, mineVisit.titleStyle], ['Christmas Spirit', 'xmas']);
  // ใส่ของที่ไม่มี/ผิดประเภทไม่ได้ · ถอดฉายาได้
  const w = await makeUser();
  assert.strictEqual((await req('POST', '/api/cosmetics/equip', { token: w.token, body: { kind: 'title', itemId: 'tt_xc69_spirit' } })).status, 403);
  assert.strictEqual((await req('POST', '/api/cosmetics/equip', { token: u.token, body: { kind: 'title', itemId: 'pf_xc69_lights' } })).status, 404);
  assert.strictEqual((await req('POST', '/api/cosmetics/equip', { token: u.token, body: { kind: 'title', itemId: null } })).status, 200);
  assert.strictEqual((await req('GET', `/api/profile/${u.id}`, { token: v.token })).body.title, 'Beginner', 'ถอดฉายาร้าน → กลับเป็นฉายาขั้นตามเลเวล');
  // ติดฉายา IPA กลับ → ฉายาร้านถูกถอด (ติดได้ครั้งละ 1)
  await req('POST', '/api/cosmetics/equip', { token: u.token, body: { kind: 'title', itemId: 'tt_xc69_spirit' } });
  await pool.query('UPDATE users SET shop_title = NULL, ipa_title = NULL WHERE id = $1', [u.id]);
});

test('ช่วงขาย: หมดแล้วซื้อไม่ได้ · ร้านซ่อนชิ้นที่ยังไม่มี · ของที่มีแล้วยังใช้ได้ · ยังไม่เริ่ม = ซื้อไม่ได้', async () => {
  const u = await makeUser();
  await setCoins(u, 5000);
  assert.strictEqual((await req('POST', '/api/avatar/purchase', { token: u.token, body: { itemId: 'hat_xc69_santa' } })).status, 200);
  assert.strictEqual((await req('POST', '/api/cosmetics/purchase', { token: u.token, body: { itemId: 'pf_xc69_goldflake' } })).status, 200);
  const bal = await balanceOf(u);
  await setWindow(null, '2026-01-01T00:00:00+07:00');   // หมดช่วงขายแล้ว
  const a = await req('POST', '/api/avatar/purchase', { token: u.token, body: { itemId: 'hat_xc69_flake_beanie' } });
  assert.deepStrictEqual([a.status, a.body.code], [403, 'SALE_ENDED']);
  const c = await req('POST', '/api/cosmetics/purchase', { token: u.token, body: { itemId: 'pf_xc69_lights' } });
  assert.deepStrictEqual([c.status, c.body.code], [403, 'SALE_ENDED']);
  assert.strictEqual(await balanceOf(u), bal, 'ไม่หัก Coin');
  const shop = await req('GET', '/api/avatar/shop?collection=xmas2569&size=48', { token: u.token });
  assert.strictEqual(shop.body.sales.xmas2569.status, 'ended');
  assert.deepStrictEqual(shop.body.items.map((x) => x.id), ['hat_xc69_santa'], 'เห็นเฉพาะชิ้นที่มีแล้ว');
  const hats = await req('GET', '/api/avatar/shop?section=hat&size=48', { token: u.token });
  assert.ok(!hats.body.items.some((x) => x.id === 'hat_xc69_flake_beanie'), 'หมวดปกติก็ซ่อน');
  const cat = await req('GET', '/api/cosmetics', { token: u.token });
  assert.deepStrictEqual(cat.body.items.filter((x) => x.col === 'xmas2569').map((x) => x.id), ['pf_xc69_goldflake']);
  // ของที่มีแล้วใส่ได้ตามปกติ (ถาวร)
  assert.strictEqual((await req('POST', '/api/avatar/equip', { token: u.token, body: { slot: 'hat', itemId: 'hat_xc69_santa' } })).status, 200);
  assert.strictEqual((await req('POST', '/api/cosmetics/equip', { token: u.token, body: { kind: 'pframe', itemId: 'pf_xc69_goldflake' } })).status, 200);
  // ผู้ใช้ใหม่ที่ไม่มีอะไร: ไม่เห็นชิปคอลเลกชันนี้
  const n = await makeUser();
  const s2 = await req('GET', '/api/avatar/shop', { token: n.token });
  assert.ok(!s2.body.collections.some((x) => x.id === 'xmas2569'));
  // ยังไม่เริ่มขาย
  await setWindow('2027-01-01T00:00:00+07:00', '2027-01-31T23:59:59+07:00');
  const up = await req('POST', '/api/avatar/purchase', { token: u.token, body: { itemId: 'hat_xc69_flake_beanie' } });
  assert.deepStrictEqual([up.status, up.body.code], [403, 'SALE_NOT_STARTED']);
  await setWindow(null, '2026-12-31T23:59:59+07:00');
  assert.strictEqual((await req('POST', '/api/avatar/purchase', { token: u.token, body: { itemId: 'hat_xc69_flake_beanie' } })).status, 200, 'เปิดขายอีกครั้ง = ซื้อได้');
});

test('แอดมินปรับวันสิ้นสุดได้ (บันทึก audit log) · ผู้ใช้ทั่วไปเข้าไม่ได้ · ตรวจรูปแบบวันที่', async () => {
  const u = await makeUser(); const adm = await makeUser();
  await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [adm.id]);
  assert.strictEqual((await req('GET', '/api/admin/season-sale', { token: u.token })).status, 403);
  assert.strictEqual((await req('PUT', '/api/admin/season-sale/xmas2569', { token: u.token, body: { end: '2027-01-05T23:59:00+07:00' } })).status, 403);
  const g = await req('GET', '/api/admin/season-sale', { token: adm.token });
  assert.strictEqual(g.status, 200); assert.strictEqual(g.body.sales[0].saleId, 'xmas2569');
  assert.strictEqual((await req('PUT', '/api/admin/season-sale/xmas2569', { token: adm.token, body: { end: 'พรุ่งนี้' } })).status, 400);
  assert.strictEqual((await req('PUT', '/api/admin/season-sale/xmas2569', { token: adm.token, body: { start: '2027-02-01T00:00:00+07:00', end: '2027-01-05T23:59:00+07:00' } })).status, 400);
  assert.strictEqual((await req('PUT', '/api/admin/season-sale/nope', { token: adm.token, body: { end: '2027-01-05T23:59:00+07:00' } })).status, 404);
  const p = await req('PUT', '/api/admin/season-sale/xmas2569', { token: adm.token, body: { end: '2027-01-05T23:59:00+07:00' } });
  assert.strictEqual(p.status, 200); assert.strictEqual(p.body.sale.end, new Date('2027-01-05T23:59:00+07:00').toISOString());
  const shop = await req('GET', '/api/avatar/shop?collection=xmas2569', { token: u.token });
  assert.strictEqual(shop.body.sales.xmas2569.end, p.body.sale.end, 'ร้านเห็นวันใหม่ทันที');
  const log = (await pool.query("SELECT actor_id, target_ref, details FROM audit_logs WHERE action = 'season_sale_window' ORDER BY id DESC LIMIT 1")).rows[0];
  assert.deepStrictEqual([log.actor_id, log.target_ref, log.details.after.end], [adm.id, 'xmas2569', p.body.sale.end]);
  await setWindow(null, '2026-12-31T23:59:59+07:00');
});
