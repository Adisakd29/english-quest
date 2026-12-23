'use strict';
/*
  v1.41.5 (แพตช์เดิม) จุดพักใจ — แปลงผัก (ข้อมูลถาวรในฐานข้อมูล) + ร้านเมล็ดพืช (ซื้อด้วย Coin)
  ส่วนที่เกี่ยวกับห้อง/ตำแหน่งตัวละคร/โจทย์ที่กำลังตอบ อยู่ใน services/calm/index.js (calm:plant · calm:water · calm:harvest)
  กติกา (ตรวจที่เซิร์ฟเวอร์ทั้งหมด — หน้าเว็บส่งมาแค่ "แปลงไหน · เมล็ดอะไร"):
    · ปลูก: แปลงต้องว่าง · เมล็ดฟรี หรือเมล็ดที่ซื้อแล้ว (ซื้อครั้งเดียว) ปลูกได้ไม่จำกัด — ไม่หักเมล็ด
    · รดน้ำ: ต้นยังไม่โตเต็มที่ · ถึงเวลา next_at แล้ว · ตอบถูก = waters + 1 และ next_at = ตอนนี้ + cdSec · ตอบผิด = next_at = ตอนนี้ + WRONG_SEC
      (อัปเดตแบบมีเงื่อนไขใน SQL → กดซ้ำ/หลายแท็บพร้อมกันไม่ทำให้โตเกิน)
    · เก็บเกี่ยว: waters ครบ need → ลบแถวแปลง + เพิ่มสมุดสะสม + EXP จุดพักใจ (ไม่ให้ Coin)
    · ซื้อเมล็ด: ครั้งเดียวต่อชนิด (ซื้อซ้ำไม่ได้) · ราคาจาก config เท่านั้น · ล็อกกระเป๋า · บันทึก coin_transactions type CALM_SEED (source_key = seed:<ชนิด>:<สุ่ม> — ซื้อซ้ำได้ แต่ละครั้งเป็นรายการของตัวเอง)
*/
const pool = require('../../config/db');
const G = require('../../config/calmGarden');

class GardenError extends Error { constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; } }

/* ตำแหน่งในแมป (หน่วยแผนที่เดียวกับม้านั่ง/ท่าเรือ · ฉาก 3 มิติ X = (x−800)/100 · Z = (y−645)/100 × 1.6)
   มุมซ้ายล่างของแมป (ฉาก X −14.5..−10.7 · Z 8.4..10.3 · รั้ว 3 ด้าน เปิดด้านหน้าหาร้านเมล็ดพืช) — ไม่มีทางเดิน ม้านั่ง โคมไฟ (calm3d.js กันพุ่มไม้/ดอกไม้/หญ้าออกจากเขตนี้) */
const PLOT_POS = [[-650, 1170], [-460, 1170], [-270, 1170], [-650, 1289], [-460, 1289], [-270, 1289]];   // แปลงยกพื้นเดินทะลุไม่ได้ → เว้นทางเดิน 0.7
const PLOTS = PLOT_POS.slice(0, G.PLOTS).map(([x, y], i) => ({ id: i, x, y }));
const SEED_SHOP = { x: -460, y: 995 };   // ร้านเมล็ดพืช หน้าร้านหันเข้าหาแปลงผัก (+Z)

const seedOf = (id) => G.SEED_BY_ID[String(id || '')] || null;
function plotOut(r, now = Date.now()) {
  if (!r) return null;
  const s = seedOf(r.seed_id); const next = new Date(r.next_at).getTime();
  return { seed: r.seed_id, waters: r.waters, need: r.need, ready: r.waters >= r.need, waitMs: r.waters >= r.need ? 0 : Math.max(0, next - now), stage: s ? Math.min(3, Math.floor((r.waters / r.need) * 3)) : 0 };
}
async function plotsOf(uid, db = pool) {
  const { rows } = await db.query('SELECT plot, seed_id, waters, need, next_at FROM calm_garden WHERE user_id = $1', [uid]);
  const by = Object.fromEntries(rows.map((r) => [r.plot, r])); const now = Date.now();
  return PLOTS.map((p) => ({ id: p.id, ...(plotOut(by[p.id], now) || { seed: null }) }));
}
async function seedsOf(uid, db = pool) {
  const { rows } = await db.query('SELECT seed_id, count FROM calm_seeds WHERE user_id = $1 AND count > 0', [uid]);
  return Object.fromEntries(rows.map((r) => [r.seed_id, r.count]));
}
/** สมุดสะสมผัก: ยังไม่เคยเก็บ = ส่งแค่ชื่อ (ผักเห็นในร้านอยู่แล้ว) · เก็บแล้ว = ข้อมูล + ประโยคตัวอย่าง */
async function cropsOf(uid) {
  const { rows } = await pool.query('SELECT crop_id, count, first_at, last_at FROM calm_crops WHERE user_id = $1', [uid]);
  const have = Object.fromEntries(rows.map((r) => [r.crop_id, r]));
  return G.SEEDS.map((s) => { const h = have[s.id]; return { id: s.id, en: s.en, th: s.th, count: h ? h.count : 0, about: h ? s.about : null, example: h ? s.example : null, firstAt: h ? h.first_at : null, lastAt: h ? h.last_at : null }; });
}
function shopList() {
  return G.SEEDS.map((s) => ({ id: s.id, img: s.img || null, plantH: s.plantH || null, en: s.en, th: s.th, price: s.price, waters: s.waters, cdSec: s.cdSec, harvestExp: s.harvestExp, tier: s.tier, shape: s.shape, color: s.color, leaf: s.leaf }));
}
/** ทุกอย่างของแปลงผักสำหรับหน้าเว็บ */
async function stateOf(uid) {
  const bal = (await pool.query('SELECT balance FROM coin_wallets WHERE user_id = $1', [uid])).rows[0];
  return { plots: await plotsOf(uid), seeds: await seedsOf(uid), crops: await cropsOf(uid), shop: shopList(), balance: bal ? bal.balance : 0, wrongSec: G.WRONG_SEC };
}

/** ซื้อเมล็ด 1 ชนิด (ครั้งเดียว ปลูกได้ไม่จำกัด) · qty ไม่ใช้แล้ว (หน้าเว็บเก่าที่ส่งมา = ไม่สนใจ) */
async function buySeeds(uid, seedId) {
  const s = seedOf(seedId);
  if (!s) throw new GardenError('NO_SEED', 'ไม่พบเมล็ดพันธุ์นี้', 404);
  if (s.price === 0) throw new GardenError('FREE', 'เมล็ดนี้ปลูกได้ฟรีไม่จำกัด ไม่ต้องซื้อ', 409);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await require('../coins').ensureWallet(client, uid);
    const w = (await client.query('SELECT balance FROM coin_wallets WHERE user_id = $1 FOR UPDATE', [uid])).rows[0];
    const have = (await client.query('SELECT count FROM calm_seeds WHERE user_id = $1 AND seed_id = $2', [uid, s.id])).rows[0];
    if (have && have.count > 0) throw new GardenError('OWNED', `มีเมล็ด${s.th}แล้ว ปลูกได้ไม่จำกัด`, 409);
    if (w.balance < s.price) throw new GardenError('INSUFFICIENT', `Coin ไม่พอ (มี ${w.balance} · ต้องใช้ ${s.price})`, 402);
    const balance = (await client.query('UPDATE coin_wallets SET balance = balance - $2, updated_at = NOW() WHERE user_id = $1 RETURNING balance', [uid, s.price])).rows[0].balance;
    await client.query(`INSERT INTO coin_transactions (user_id, amount, type, source_key, source_id, description, balance_after)
      VALUES ($1, $2, 'CALM_SEED', $3, $4, $5, $6)`, [uid, -s.price, `seed:${s.id}`, s.id, `ซื้อเมล็ด${s.th} (ปลูกได้ไม่จำกัด · จุดพักใจ)`, balance]);
    await client.query(`INSERT INTO calm_seeds (user_id, seed_id, count) VALUES ($1, $2, 1)
      ON CONFLICT (user_id, seed_id) DO UPDATE SET count = 1`, [uid, s.id]);
    await client.query('COMMIT');
    return { seed: s.id, cost: s.price, balance, owned: true };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err && err.code === '23505') throw new GardenError('OWNED', `มีเมล็ด${s.th}แล้ว ปลูกได้ไม่จำกัด`, 409);   // กดซื้อพร้อมกันหลายแท็บ: source_key ซ้ำ = ซื้อไปแล้ว
    throw err;
  } finally { client.release(); }
}

/** ปลูก (ตรวจระยะที่ index.js แล้ว) */
async function plant(uid, plot, seedId) {
  const s = seedOf(seedId);
  if (!s) throw new GardenError('NO_SEED', 'ไม่พบเมล็ดพันธุ์นี้', 404);
  if (!PLOTS[plot]) throw new GardenError('NO_PLOT', 'ไม่พบแปลงนี้', 404);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (s.price > 0) {   // ซื้อแล้ว (ครั้งเดียว) = ปลูกได้ไม่จำกัด ไม่หักเมล็ด
      const own = await client.query('SELECT 1 FROM calm_seeds WHERE user_id = $1 AND seed_id = $2 AND count > 0', [uid, s.id]);
      if (!own.rows[0]) throw new GardenError('NO_STOCK', `ยังไม่มีเมล็ด${s.th} — ซื้อได้ที่ร้านเมล็ดพืช (ซื้อครั้งเดียว ปลูกได้ไม่จำกัด)`, 409);
    }
    const ins = await client.query(`INSERT INTO calm_garden (user_id, plot, seed_id, need) VALUES ($1, $2, $3, $4)
      ON CONFLICT (user_id, plot) DO NOTHING RETURNING plot`, [uid, plot, s.id, s.waters]);
    if (!ins.rows[0]) throw new GardenError('PLOT_BUSY', 'แปลงนี้มีต้นไม้อยู่แล้ว', 409);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally { client.release(); }
  return plotsOf(uid);
}

/** เริ่มรดน้ำ: ตรวจว่ารดได้ตอนนี้ (ยังไม่ล็อกแปลง — ล็อกจริงตอนบันทึกผล) */
async function canWater(uid, plot) {
  const r = (await pool.query('SELECT seed_id, waters, need, next_at FROM calm_garden WHERE user_id = $1 AND plot = $2', [uid, plot])).rows[0];
  if (!r) throw new GardenError('EMPTY', 'แปลงนี้ยังไม่ได้ปลูกอะไร', 409);
  if (r.waters >= r.need) throw new GardenError('READY', 'โตเต็มที่แล้ว — เก็บเกี่ยวได้เลย', 409);
  const wait = new Date(r.next_at).getTime() - Date.now();
  if (wait > 500) throw new GardenError('WAIT', `ดินยังชื้นอยู่ รออีก ${Math.ceil(wait / 1000)} วิ แล้วค่อยรดใหม่`, 429);
  const s = seedOf(r.seed_id);
  if (!s) throw new GardenError('NO_SEED', 'ไม่พบเมล็ดพันธุ์นี้', 404);
  return { seed: s, waters: r.waters, need: r.need };
}
/** บันทึกผลรดน้ำ: ถูก = โต 1 ขั้น (ไม่เกิน need) · ผิด = รอ WRONG_SEC · คืนค่าแปลงหลังบันทึก (null = แปลงเปลี่ยนไประหว่างตอบ) */
async function settleWater(uid, plot, seedId, ok) {
  const s = seedOf(seedId);
  const q = ok
    ? await pool.query(`UPDATE calm_garden SET waters = waters + 1, next_at = NOW() + make_interval(secs => $4)
        WHERE user_id = $1 AND plot = $2 AND seed_id = $3 AND waters < need RETURNING plot, seed_id, waters, need, next_at`, [uid, plot, seedId, s.cdSec])
    : await pool.query(`UPDATE calm_garden SET next_at = NOW() + make_interval(secs => $4)
        WHERE user_id = $1 AND plot = $2 AND seed_id = $3 AND waters < need RETURNING plot, seed_id, waters, need, next_at`, [uid, plot, seedId, G.WRONG_SEC]);
  return q.rows[0] ? { id: plot, ...plotOut(q.rows[0]) } : null;
}
async function harvest(uid, plot) {
  if (!PLOTS[plot]) throw new GardenError('NO_PLOT', 'ไม่พบแปลงนี้', 404);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const del = await client.query('DELETE FROM calm_garden WHERE user_id = $1 AND plot = $2 AND waters >= need RETURNING seed_id', [uid, plot]);
    if (!del.rows[0]) throw new GardenError('NOT_READY', 'ยังเก็บเกี่ยวไม่ได้ — รดน้ำให้ครบก่อนนะ', 409);
    const s = seedOf(del.rows[0].seed_id);
    const { rows } = await client.query(`INSERT INTO calm_crops (user_id, crop_id, count) VALUES ($1, $2, 1)
      ON CONFLICT (user_id, crop_id) DO UPDATE SET count = calm_crops.count + 1, last_at = NOW() RETURNING count`, [uid, s.id]);
    await client.query(`INSERT INTO user_calm (user_id, exp) VALUES ($1, $2)
      ON CONFLICT (user_id) DO UPDATE SET exp = user_calm.exp + $2, updated_at = NOW()`, [uid, s.harvestExp]);
    await client.query('COMMIT');
    return { crop: { id: s.id, en: s.en, th: s.th, exp: s.harvestExp, count: rows[0].count } };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally { client.release(); }
}

module.exports = { GardenError, PLOTS, SEED_SHOP, stateOf, plotsOf, seedsOf, cropsOf, shopList, buySeeds, plant, canWater, settleWater, harvest };
