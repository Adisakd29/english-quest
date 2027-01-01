/*
  v1.36.0 ระบบฉายา (รวมทุกแหล่ง) — เลือกเองว่าจะแสดงฉายาไหน · แสดงหลังชื่อในแชทโลก / โปรไฟล์ / รายชื่อผู้เยี่ยมชม
  แหล่งฉายา (เจ้าของต้องมีสิทธิ์จริง — ตรวจจากฐานข้อมูลทุกครั้ง):
    · admin   ฉายาเฉพาะผู้ดูแลระบบ "Admin" — ได้จาก users.role = 'admin' เท่านั้น (ผู้ใช้ทั่วไปเลือกไม่ได้ · เลิกเป็นแอดมิน = หายทันที)
    · ipa     ฉายา IPA Quest (users.ipa_title · ต้องปลดล็อก achievement)
    · shop    ฉายาจากร้าน Coin (users.shop_title · ต้องซื้อแล้ว)
    · ranked  ฉายารางวัลซีซัน Ranked (users.ranked_title · ระบบมอบให้)
    · raid    ฉายาจาก World Raid (users.raid_title · เลือกในหน้า Raid)
    · level   v1.36.1 ฉายาขั้นตามเลเวล (Beginner → Legend · config/levelTitles · คำนวณจาก users.exp ทุกครั้ง · แยกจาก Achievement)
  users.title_pref: NULL = อัตโนมัติ (admin → ipa → shop → ranked → raid → level) · 'none' = ไม่แสดงฉายา · หรือชื่อแหล่ง = แสดงแหล่งนั้นก่อน
  ข้อมูลที่ส่งออก: { name, style } เท่านั้น — ไม่มีข้อมูลส่วนตัว
*/
'use strict';
const pool = require('../config/db');

const ADMIN_TITLE = { name: 'Admin', style: 'admin' };
const KINDS = ['admin', 'ipa', 'shop', 'ranked', 'raid', 'boss', 'mode', 'level'];   // v1.39.0 + boss (ฉายาล้มบอส) + mode (ฉายาประจำโหมด)
const LT = require('../config/levelTitles');
const KIND_TH = { admin: 'ฉายาผู้ดูแลระบบ', ipa: 'IPA Quest', shop: 'ร้าน Coin', ranked: 'Ranked', raid: 'World Raid', boss: 'ฉายาล้มบอส', mode: 'ฉายาประจำโหมด', level: 'ฉายาขั้นตามเลเวล' };
const BT = require('../config/bossTitles');
const MT = require('../config/modeTitles');
/** คอลัมน์ที่ต้อง SELECT จาก users เพื่อคำนวณฉายา */
const COLS = 'role, exp, title_pref, ipa_title, shop_title, ranked_title, raid_title, boss_title, mode_title';
const colsOf = (alias) => COLS.split(', ').map((c) => `${alias}.${c}`).join(', ');

function fromKind(u, kind) {
  try {
    if (kind === 'admin') return u.role === 'admin' ? { ...ADMIN_TITLE, kind } : null;
    if (kind === 'ipa' && u.ipa_title) { const n = require('./ipaQuest/titles').nameOf(u.ipa_title); return n ? { name: n, style: null, kind } : null; }
    if (kind === 'shop' && u.shop_title) {
      const f = require('../config/cosmetics').BY_ID[u.shop_title];
      return f && f.kind === 'title' ? { name: f.nameTh, style: f.style || null, kind } : null;
    }
    if (kind === 'ranked' && u.ranked_title) { const n = require('../config/rankedRewards').describe(u.ranked_title).name; return n ? { name: n, style: null, kind } : null; }
    if (kind === 'raid' && u.raid_title) { const n = require('./raid').rewardName(u.raid_title); return n ? { name: n, style: null, kind } : null; }
    if (kind === 'boss' && u.boss_title) { const t = BT.BY_ID[u.boss_title]; return t ? { name: t.name, style: t.style, kind } : null; }   // ตั้งได้เฉพาะฉายาที่ได้แล้ว (bossTitles / equip)
    if (kind === 'mode' && u.mode_title) { const t = MT.BY_ID[u.mode_title]; return t ? { name: t.name, style: t.style, kind } : null; }   // ตั้งได้เฉพาะฉายาที่ได้แล้ว (modeTitles / equip)
    if (kind === 'level') return levelTitle(u);
  } catch (_) { /* ฉายาที่ไม่รู้จัก = ไม่แสดง */ }
  return null;
}

/** ฉายาขั้นตามเลเวล: title_pref 'level:<id>' = ขั้นที่เลือก (ถ้ายังปลดล็อกอยู่) · อื่น ๆ = ขั้นสูงสุด · ไม่มีคอลัมน์ exp = ไม่แสดง (ไม่เดา) */
function levelTitle(u) {
  if (u.exp === undefined || u.exp === null) return null;
  const lv = LT.levelOfExp(u.exp);
  let t = LT.tierFor(lv);
  const p = String(u.title_pref || '');
  if (p.startsWith('level:')) { const c = LT.BY_ID[p.slice(6)]; if (c && lv >= c.minLevel) t = c; }
  return { name: t.name, style: t.style, kind: 'level', tier: t.id };
}

/** ฉายาที่แสดงของผู้ใช้ (แถว users ที่มีคอลัมน์ COLS) → { name, style, kind } | null */
function titleInfo(u) {
  if (!u) return null;
  if (u.title_pref === 'none') return null;
  const pk = u.title_pref && String(u.title_pref).startsWith('level:') ? 'level' : u.title_pref;
  if (pk && KINDS.includes(pk)) { const t = fromKind(u, pk); if (t) return t; }
  for (const k of KINDS) { const t = fromKind(u, k); if (t) return t; }
  return null;
}
/** สำหรับส่งออกไปหน้าเว็บ (แชทโลก ฯลฯ) */
const publicTitle = (u) => { const t = titleInfo(u); return t ? { name: t.name, style: t.style || null } : null; };

class TitleError extends Error { constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; } }

/** ฉายาทั้งหมดที่ผู้ใช้เลือกได้ + ที่แสดงอยู่ */
async function list(userId) {
  const u = (await pool.query(`SELECT ${COLS} FROM users WHERE id = $1`, [userId])).rows[0];
  if (!u) throw new TitleError('NOT_FOUND', 'ไม่พบผู้ใช้', 404);
  const items = [];
  if (u.role === 'admin') items.push({ key: 'admin', ...ADMIN_TITLE, source: KIND_TH.admin, exclusive: true });
  // IPA Quest: ทุกฉายาที่ปลดล็อกแล้ว
  const IPA = require('./ipaQuest/titles');
  const ach = (await pool.query("SELECT achievement_id FROM user_achievements WHERE user_id = $1 AND achievement_id LIKE 'ipaq%'", [userId])).rows;
  for (const r of ach) { const n = IPA.nameOf(r.achievement_id); if (n) items.push({ key: `ipa:${r.achievement_id}`, name: n, style: null, source: KIND_TH.ipa }); }
  // ร้าน Coin: ฉายาที่ซื้อแล้ว
  const C = require('../config/cosmetics');
  const shop = (await pool.query('SELECT item_id FROM user_cosmetics WHERE user_id = $1', [userId])).rows;
  for (const r of shop) { const f = C.BY_ID[r.item_id]; if (f && f.kind === 'title') items.push({ key: `shop:${f.id}`, name: f.nameTh, style: f.style || null, source: KIND_TH.shop }); }
  const rk = fromKind(u, 'ranked'); if (rk) items.push({ key: 'ranked', name: rk.name, style: null, source: KIND_TH.ranked });
  const rd = fromKind(u, 'raid'); if (rd) items.push({ key: 'raid', name: rd.name, style: null, source: `${KIND_TH.raid} (เปลี่ยนฉายา Raid ได้ที่หน้า Raid)` });
  // v1.39.0 ฉายาล้มบอส: ทุกฉายาที่ได้แล้ว (หายาก → ทั่วไป) · ตรวจผลการเล่นล่าสุดก่อน (ได้ฉายาย้อนหลังจากที่เคยล้มบอสไว้)
  const BTS = require('./bossTitles');
  await BTS.sync(userId);
  const bossOwned = (await BTS.owned(userId)).map((r) => BT.BY_ID[r.title_id]).sort((a, b) => b.rank - a.rank);
  for (const t of bossOwned) items.push({ key: `boss:${t.id}`, name: t.name, style: t.style, source: `${KIND_TH.boss} · ${BT.SOURCE_TH[t.source]}`, how: t.how });
  if (bossOwned.length && !u.boss_title) u.boss_title = (await pool.query('SELECT boss_title FROM users WHERE id = $1', [userId])).rows[0].boss_title;
  // v1.39.0 ฉายาประจำโหมด: ทุกฉายาที่ได้แล้ว (ทอง → ทองแดง) · ตรวจผลการเล่นล่าสุดก่อน (ได้ย้อนหลัง)
  const MTS = require('./modeTitles');
  await MTS.sync(userId, null, { force: true });   // v1.42.0 เปิดรายการ = ตรวจฉายาท้าทาย/ฉายาลับเสมอ
  const modeOwned = (await MTS.owned(userId)).map((r) => MT.BY_ID[r.title_id]).sort((a, b) => b.tier - a.tier || a.mode.localeCompare(b.mode));
  for (const t of modeOwned) items.push({ key: `mode:${t.id}`, name: t.name, style: t.style, how: t.how,
    source: t.secret ? 'ฉายาลับ' : t.feat ? 'ฉายาท้าทาย' : `${KIND_TH.mode} · ${MT.MODES[t.mode].th} · ขั้น${MT.TIER_TH[t.tier]}` });
  if (modeOwned.length && !u.mode_title) u.mode_title = (await pool.query('SELECT mode_title FROM users WHERE id = $1', [userId])).rows[0].mode_title;
  // v1.36.1 ฉายาขั้นตามเลเวล: ทุกขั้นที่ปลดล็อกแล้ว (สูง → ต่ำ) + ขั้นถัดไป (ล็อก · บอกเลเวลที่ต้องถึง)
  const lv = LT.levelOfExp(u.exp);
  const top = LT.tierFor(lv);
  for (const t of LT.unlocked(lv).reverse()) items.push({ key: `level:${t.id}`, name: t.name, style: t.style, source: t.id === top.id ? `${KIND_TH.level} · Lv ${t.minLevel}+ (ขั้นปัจจุบัน · เลื่อนขั้นอัตโนมัติ)` : `${KIND_TH.level} · Lv ${t.minLevel}+` });
  const next = LT.TIERS.find((t) => t.minLevel > lv);
  const cur = titleInfo(u);
  const selectedKey = u.title_pref === 'none' ? 'none' : !u.title_pref ? 'auto'
    : u.title_pref === 'ipa' ? (u.ipa_title ? `ipa:${u.ipa_title}` : 'auto') : u.title_pref === 'shop' ? (u.shop_title ? `shop:${u.shop_title}` : 'auto')
      : u.title_pref === 'level' ? `level:${top.id}`
        : u.title_pref === 'boss' ? (u.boss_title ? `boss:${u.boss_title}` : 'auto')
        : u.title_pref === 'mode' ? (u.mode_title ? `mode:${u.mode_title}` : 'auto')
        : String(u.title_pref).startsWith('level:') ? (LT.BY_ID[u.title_pref.slice(6)] && lv >= LT.BY_ID[u.title_pref.slice(6)].minLevel ? u.title_pref : `level:${top.id}`) : u.title_pref;
  const bossNext = (await BTS.progress(userId)).filter((t) => !t.owned).sort((a, b) => BT.BY_ID[a.id].rank - BT.BY_ID[b.id].rank).slice(0, 3)
    .map((t) => ({ name: t.name, style: t.style, how: t.how }));
  return {
    items, selected: selectedKey, current: cur ? { name: cur.name, style: cur.style || null, kind: cur.kind } : null,
    level: lv, nextLevelTitle: next ? { name: next.name, style: next.style, minLevel: next.minLevel } : null,
    bossNext,   // v1.39.0 ฉายาล้มบอสที่ยังไม่ได้ (3 อันที่ใกล้ที่สุด · บอกวิธีได้)
    modeNext: (await MTS.progress(userId)).slice(0, 4).map((t) => ({ name: t.name, style: t.style, how: t.how, value: t.value, n: t.n })),   // v1.39.0 ฉายาโหมดที่ใกล้ได้ที่สุด
    secrets: await MTS.secrets(userId),   // v1.39.0 ฉายาลับ (ยังไม่ได้ = คำใบ้เท่านั้น)
    feats: await MTS.feats(userId),   // v1.42.0 (แพตช์เดิม) ฉายาท้าทาย: เงื่อนไข + ความคืบหน้าทุกข้อ
  };
}

/** เลือกฉายา: key = 'auto' | 'none' | 'admin' | 'ranked' | 'raid' | 'level:<tier>' | 'boss:<id>' | 'mode:<id>' | 'ipa:<id>' | 'shop:<id>' */
async function equip(userId, key) {
  const k = String(key || '').slice(0, 64);
  const u = (await pool.query(`SELECT ${COLS} FROM users WHERE id = $1`, [userId])).rows[0];
  if (!u) throw new TitleError('NOT_FOUND', 'ไม่พบผู้ใช้', 404);
  if (k === 'auto' || k === 'none') {
    await pool.query('UPDATE users SET title_pref = $2 WHERE id = $1', [userId, k === 'none' ? 'none' : null]);
  } else if (k === 'admin') {
    if (u.role !== 'admin') throw new TitleError('ADMIN_ONLY', 'ฉายานี้สำหรับผู้ดูแลระบบเท่านั้น', 403);
    await pool.query("UPDATE users SET title_pref = 'admin' WHERE id = $1", [userId]);
  } else if (k === 'ranked' || k === 'raid') {
    if (!fromKind(u, k)) throw new TitleError('LOCKED', 'ยังไม่มีฉายานี้', 403);
    await pool.query('UPDATE users SET title_pref = $2 WHERE id = $1', [userId, k]);
  } else if (k.startsWith('level:')) {
    // v1.36.1 ขั้นตามเลเวล — ต้องถึงเลเวลจริง (คำนวณจาก exp ในฐานข้อมูล) · ขั้นสูงสุด = 'level' (เลื่อนขั้นเองเมื่อเลเวลขึ้น)
    const t = LT.BY_ID[k.slice(6)];
    if (!t) throw new TitleError('BAD_KEY', 'ไม่พบฉายานี้', 404);
    const lv = LT.levelOfExp(u.exp);
    if (lv < t.minLevel) throw new TitleError('LOCKED', `ต้องถึงเลเวล ${t.minLevel} ก่อน`, 403);
    await pool.query('UPDATE users SET title_pref = $2 WHERE id = $1', [userId, t.id === LT.tierFor(lv).id ? 'level' : `level:${t.id}`]);
  } else if (k.startsWith('boss:')) {
    // v1.39.0 ฉายาล้มบอส — ต้องได้แล้วจริง (ตรวจผลการเล่นล่าสุด + ตาราง user_boss_titles)
    const id = k.slice(5);
    if (!BT.BY_ID[id]) throw new TitleError('BAD_KEY', 'ไม่พบฉายานี้', 404);
    await require('./bossTitles').sync(userId);
    const own = (await pool.query('SELECT 1 FROM user_boss_titles WHERE user_id = $1 AND title_id = $2', [userId, id])).rows[0];
    if (!own) throw new TitleError('LOCKED', `ยังไม่ได้ฉายานี้ — ${BT.BY_ID[id].how}`, 403);
    await pool.query("UPDATE users SET boss_title = $2, title_pref = 'boss' WHERE id = $1", [userId, id]);
    await pool.query('UPDATE user_boss_titles SET seen_at = COALESCE(seen_at, NOW()) WHERE user_id = $1 AND title_id = $2', [userId, id]);   // เลือกใช้แล้ว = ไม่ต้องแจ้งซ้ำ
  } else if (k.startsWith('mode:')) {
    // v1.39.0 ฉายาประจำโหมด — ต้องได้แล้วจริง (ตรวจผลการเล่นล่าสุด + ตาราง user_mode_titles)
    const id = k.slice(5);
    if (!MT.BY_ID[id]) throw new TitleError('BAD_KEY', 'ไม่พบฉายานี้', 404);
    const mt = MT.BY_ID[id];   // v1.42.0 ฉายาลับ/ฉายาท้าทายไม่ใช่โหมด → ตรวจครบทุกโหมด (force)
    await (MT.MODES[mt.mode] ? require('./modeTitles').sync(userId, [mt.mode]) : require('./modeTitles').sync(userId, null, { force: true }));
    const own = (await pool.query('SELECT 1 FROM user_mode_titles WHERE user_id = $1 AND title_id = $2', [userId, id])).rows[0];
    if (!own) throw new TitleError('LOCKED', mt.secret ? 'ยังไม่ได้ฉายานี้' : `ยังไม่ได้ฉายานี้ — ${mt.how}`, 403);   // v1.42.0 ฉายาลับไม่บอกเงื่อนไข (เดิมหลุดในข้อความนี้)
    await pool.query("UPDATE users SET mode_title = $2, title_pref = 'mode' WHERE id = $1", [userId, id]);
    await pool.query('UPDATE user_mode_titles SET seen_at = COALESCE(seen_at, NOW()) WHERE user_id = $1 AND title_id = $2', [userId, id]);
  } else if (k.startsWith('ipa:')) {
    await require('./ipaQuest/titles').equip(userId, k.slice(4));   // ตรวจการปลดล็อก + ตั้ง title_pref = 'ipa'
  } else if (k.startsWith('shop:')) {
    await require('./cosmetics').equip(userId, 'title', k.slice(5));   // ตรวจความเป็นเจ้าของ + ตั้ง title_pref = 'shop'
  } else {
    throw new TitleError('BAD_KEY', 'ไม่พบฉายานี้', 404);
  }
  return list(userId);
}

module.exports = { ADMIN_TITLE, KINDS, COLS, colsOf, titleInfo, publicTitle, list, equip, TitleError };
