/*
  v1.21.0 กรอบโปรไฟล์ / กรอบแชท + รางวัลทุก 10 เลเวล
  - รายการ/ราคา/เงื่อนไข: config/cosmetics.js (เซิร์ฟเวอร์เท่านั้น)
  - ซื้อ: หัก Coin + บันทึก coin_transactions + เพิ่ม user_cosmetics ใน transaction เดียว (ล็อกกระเป๋า กันซื้อซ้อน)
  - รางวัลเลเวล: เลเวลคำนวณจาก users.exp ฝั่งเซิร์ฟเวอร์ · รับได้ครั้งเดียวต่อเลเวล (PK + source_key 'lvl:<เลเวล>')
    ผู้ที่เลเวลเกินแล้วตอนอัปเดต รับย้อนหลังได้ทุกขั้นที่ถึงแล้ว
  - ไม่ลบ/ไม่ลดของเดิมของผู้ใช้
*/
const pool = require('../config/db');
const coins = require('./coins');
const { getLevelInfo } = require('../utils/leveling');
const C = require('../config/cosmetics');

class CosmeticError extends Error {
  constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; }
}
const KIND_COL = { pframe: 'profile_frame', cframe: 'chat_frame', pbg: 'profile_bg', title: 'shop_title' };   // v1.32.0 pbg = พื้นหลังโปรไฟล์ · v1.35.0 title = ฉายาจากร้าน
const KIND_TH = { pframe: 'กรอบโปรไฟล์', cframe: 'กรอบแชท', pbg: 'พื้นหลังโปรไฟล์', title: 'ฉายา' };
const SALE = require('./seasonSale');

function publicItem(f) {
  return { id: f.id, kind: f.kind, nameTh: f.nameTh, rarity: f.rarity, rarityTh: C.RARITY_TH[f.rarity], source: f.source, price: f.price, level: f.level || null, col: f.col || null,
    ...(f.sale ? { sale: f.sale } : {}), ...(f.kind === 'pbg' ? { img: f.img, pos: f.pos } : {}), ...(f.kind === 'title' ? { style: f.style || null } : {}), ...(f.anim ? { anim: f.anim } : {}) };
}

async function levelOf(userId, db = pool) {
  const r = (await db.query('SELECT exp FROM users WHERE id = $1', [userId])).rows[0];
  if (!r) throw new CosmeticError('NO_USER', 'ไม่พบผู้ใช้', 404);
  return getLevelInfo(Number(r.exp)).level;
}

/** แคตตาล็อก + ของที่มี + ที่ใส่อยู่ + ยอด Coin */
async function catalog(userId) {
  const [own, me, w] = await Promise.all([
    pool.query('SELECT item_id, via, acquired_at FROM user_cosmetics WHERE user_id = $1', [userId]),
    pool.query('SELECT exp, profile_frame, chat_frame, profile_bg, ranked_title, raid_title, ipa_title, shop_title, boss_title, mode_title, role, title_pref FROM users WHERE id = $1', [userId]),
    coins.wallet(userId),
  ]);
  const sales = {};
  for (const id of new Set(C.ALL.filter((f) => f.sale).map((f) => f.sale))) sales[id] = await SALE.status(id);   // eslint-disable-line no-await-in-loop
  const owned = new Map(own.rows.map((r) => [r.item_id, r]));
  const u = me.rows[0] || {};
  const level = getLevelInfo(Number(u.exp || 0)).level;
  return {
    level,
    balance: w.balance,
    equipped: { pframe: u.profile_frame || null, cframe: u.chat_frame || null, pbg: u.profile_bg && C.BY_ID[u.profile_bg] ? u.profile_bg : null,
      title: u.shop_title && C.BY_ID[u.shop_title] ? u.shop_title : null },
    title: require('./privacy').titleOf(u),   // v1.33.0 ฉายาที่สวม (แสดงใต้ชื่อบนหัวโปรไฟล์)
    titleStyle: require('./privacy').titleStyleOf(u),   // v1.35.0 ตกแต่งตัวอักษรฉายา (เช่น 'xmas')
    sales,
    // รุ่นแรกที่เลิกขาย: แสดงเฉพาะคนที่มีอยู่แล้ว · v1.35.0 ของช่วงเทศกาลที่หมด/ยังไม่เปิดขาย: แสดงเฉพาะคนที่มี
    items: C.ALL.filter((f) => ((f.source !== 'retired' && f.source !== 'event') && !(f.sale && sales[f.sale] && !sales[f.sale].open)) || owned.has(f.id))
      .map((f) => ({ ...publicItem(f), owned: owned.has(f.id), via: owned.has(f.id) ? owned.get(f.id).via : null })),
  };
}

/** ซื้อกรอบ — ราคาจาก config เท่านั้น · ซื้อซ้ำไม่ได้ · กรอบรางวัลเลเวลซื้อไม่ได้ */
async function purchase(userId, itemId) {
  const f = typeof itemId === 'string' ? C.BY_ID[itemId] : null;
  if (!f) throw new CosmeticError('NO_ITEM', 'ไม่พบสินค้านี้', 404);
  if (f.source === 'retired') throw new CosmeticError('RETIRED', 'กรอบนี้เลิกขายแล้ว', 403);
  if (f.source === 'event') throw new CosmeticError('EVENT_ONLY', f.event === 'raid-boss' ? 'กรอบนี้ได้จากการร่วมล้มบอส World Raid เท่านั้น' : f.event === 'ipa-quest' ? 'กรอบนี้ได้จาก Achievement ใน IPA Quest เท่านั้น' : f.event === 'newyear-2027' ? 'ได้จากการจุดโคมอธิษฐานครบ 7 ดวงในกิจกรรมปีใหม่ 2570 เท่านั้น' : 'กรอบนี้ได้จากกิจกรรมคริสต์มาสเท่านั้น (แลกด้วย Snowflake Token)', 403);
  if (f.source !== 'shop' || !(f.price > 0)) throw new CosmeticError('LEVEL_ONLY', `กรอบนี้ได้จากรางวัลเลเวล ${f.level} เท่านั้น ซื้อไม่ได้`, 403);
  if (f.sale) await SALE.assertOpen(f.sale, (code, msg, st) => new CosmeticError(code, msg, st));   // v1.35.0 ช่วงขายตามเทศกาล (ตรวจฝั่งเซิร์ฟเวอร์)
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await coins.ensureWallet(client, userId);
    const w = (await client.query('SELECT balance FROM coin_wallets WHERE user_id = $1 FOR UPDATE', [userId])).rows[0];
    const has = await client.query('SELECT 1 FROM user_cosmetics WHERE user_id = $1 AND item_id = $2', [userId, f.id]);
    if (has.rows[0]) throw new CosmeticError('ALREADY_OWNED', `คุณมี${KIND_TH[f.kind]}นี้แล้ว`, 409);
    if (w.balance < f.price) throw new CosmeticError('INSUFFICIENT', `Coin ไม่พอ (มี ${w.balance} · ต้องใช้ ${f.price})`, 402);
    const balance = (await client.query('UPDATE coin_wallets SET balance = balance - $2, updated_at = NOW() WHERE user_id = $1 RETURNING balance', [userId, f.price])).rows[0].balance;
    await client.query(
      `INSERT INTO coin_transactions (user_id, amount, type, source_key, source_id, description, balance_after)
       VALUES ($1, $2, 'COSMETIC_PURCHASE', $3, $4, $5, $6)`,
      [userId, -f.price, `buyf:${f.id}`, f.id, `ซื้อ${KIND_TH[f.kind]} ${f.nameTh}`.slice(0, 160), balance]);
    await client.query("INSERT INTO user_cosmetics (user_id, item_id, via, price_paid) VALUES ($1, $2, 'purchase', $3)", [userId, f.id, f.price]);
    await client.query('COMMIT');
    return { itemId: f.id, kind: f.kind, price: f.price, balance, equipped: false };   // ซื้อแล้วไม่ใส่ให้อัตโนมัติ
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err.code === '23505') throw new CosmeticError('ALREADY_OWNED', `คุณมี${KIND_TH[f.kind]}นี้แล้ว`, 409);
    throw err;
  } finally { client.release(); }
}

/** ใส่/ถอดกรอบ (itemId = null = ถอด) — ต้องเป็นของที่มีเท่านั้น */
async function equip(userId, kind, itemId) {
  const col = KIND_COL[kind];
  if (!col) throw new CosmeticError('BAD_KIND', 'ประเภทของตกแต่งไม่ถูกต้อง');
  if (itemId !== null) {
    const f = typeof itemId === 'string' ? C.BY_ID[itemId] : null;
    if (!f || f.kind !== kind) throw new CosmeticError('NO_ITEM', `ไม่พบ${KIND_TH[kind]}นี้`, 404);
    const has = await pool.query('SELECT 1 FROM user_cosmetics WHERE user_id = $1 AND item_id = $2', [userId, f.id]);
    if (!has.rows[0]) throw new CosmeticError('NOT_OWNED', `ยังไม่มี${KIND_TH[kind]}นี้ — ซื้อก่อนจึงใช้ได้`, 403);
  }
  if (kind === 'title') {
    // ฉายาติดได้ครั้งละ 1: ติดฉายาร้าน = ถอดฉายา IPA Quest ที่ติดเอง (ฉายานั้นยังเป็นของผู้ใช้ ติดกลับได้ที่ IPA Quest)
    // v1.36.0 title_pref = 'shop' → แสดงฉายานี้ก่อน (แม้เป็นแอดมิน) · ถอด → กลับเป็นอัตโนมัติ
    await pool.query(itemId === null ? "UPDATE users SET shop_title = NULL, title_pref = CASE WHEN title_pref = 'shop' THEN NULL ELSE title_pref END WHERE id = $1" : "UPDATE users SET shop_title = $2, ipa_title = NULL, title_pref = 'shop' WHERE id = $1", itemId === null ? [userId] : [userId, itemId]);
    return { kind, itemId };
  }
  await pool.query(`UPDATE users SET ${col} = $1 WHERE id = $2`, [itemId, userId]);
  if (kind !== 'pbg') require('./avatar').invalidateLook(userId);
  return { kind, itemId };
}

/* ---------------- รางวัลทุก 10 เลเวล ---------------- */
async function levelRewards(userId) {
  const level = await levelOf(userId);
  const claimed = new Map((await pool.query('SELECT level, claimed_at FROM level_reward_claims WHERE user_id = $1', [userId])).rows.map((r) => [r.level, r.claimed_at]));
  const top = Math.max(100, Math.floor(level / C.LEVEL_STEP) * C.LEVEL_STEP + C.LEVEL_STEP);
  const list = [];
  for (let L = C.LEVEL_STEP; L <= top; L += C.LEVEL_STEP) {
    const r = C.rewardFor(L);
    list.push({ level: L, coins: r.coins, items: r.items.map((id) => publicItem(C.BY_ID[id])),
      status: claimed.has(L) ? 'claimed' : level >= L ? 'claimable' : 'locked', claimedAt: claimed.get(L) || null });
  }
  return { level, claimable: list.filter((x) => x.status === 'claimable').length, rewards: list };
}

/** รับรางวัลเลเวล L (ครั้งเดียว) */
async function claim(userId, levelRaw) {
  const L = Number(levelRaw);
  const r = C.rewardFor(L);
  if (!r) throw new CosmeticError('BAD_LEVEL', 'ไม่มีรางวัลของเลเวลนี้');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId]);
    const level = await levelOf(userId, client);
    if (level < L) throw new CosmeticError('LOCKED', `ต้องถึงเลเวล ${L} ก่อน (ตอนนี้เลเวล ${level})`, 403);
    const ins = await client.query(
      'INSERT INTO level_reward_claims (user_id, level, coins, items) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING level',
      [userId, L, r.coins, r.items]);
    if (!ins.rows[0]) throw new CosmeticError('ALREADY_CLAIMED', `รับรางวัลเลเวล ${L} ไปแล้ว`, 409);
    const c = await coins.grant(userId, { type: 'LEVEL_REWARD', key: `lvl:${L}`, amount: r.coins, sourceId: String(L), description: `รางวัลเลเวล ${L}` }, { db: client });
    for (const id of r.items) {
      // eslint-disable-next-line no-await-in-loop
      await client.query("INSERT INTO user_cosmetics (user_id, item_id, via) VALUES ($1, $2, 'level') ON CONFLICT DO NOTHING", [userId, id]);
    }
    await client.query('COMMIT');
    coins.scheduleAchievements(userId);
    return { level: L, coins: c.granted ? c.amount : 0, balance: c.balance, items: r.items.map((id) => publicItem(C.BY_ID[id])) };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err.code === '23505') throw new CosmeticError('ALREADY_CLAIMED', `รับรางวัลเลเวล ${L} ไปแล้ว`, 409);
    throw err;
  } finally { client.release(); }
}

/** รับทุกขั้นที่ถึงแล้ว (ย้อนหลังได้) */
async function claimAll(userId) {
  const { rewards } = await levelRewards(userId);
  const out = [];
  for (const x of rewards.filter((y) => y.status === 'claimable')) {
    try { out.push(await claim(userId, x.level)); } catch (err) { if (err.code !== 'ALREADY_CLAIMED') throw err; }   // eslint-disable-line no-await-in-loop
  }
  const balance = out.length ? out[out.length - 1].balance : (await coins.wallet(userId)).balance;
  return { claimed: out, coins: out.reduce((s, x) => s + x.coins, 0), items: out.flatMap((x) => x.items), balance };
}

module.exports = { CosmeticError, KIND_TH, catalog, purchase, equip, levelRewards, claim, claimAll, publicItem, KIND_COL };
