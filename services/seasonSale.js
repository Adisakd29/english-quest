/*
  v1.35.0 ช่วงเวลาขายของคอลเลกชันตามเทศกาล (Coin Shop) — ตอนนี้มี xmas2569 (Christmas Collection 2569)
  - เก็บใน app_settings key '<saleId>_shop' = {"start"?: ISO, "end": ISO} · ค่าเริ่มต้นใน SALES (ถ้ายังไม่มีแถว)
  - เซิร์ฟเวอร์ตรวจทุกครั้งที่ซื้อ (avatar.purchase / cosmetics.purchase) — หน้าเว็บส่งอะไรมาก็ข้ามไม่ได้
  - หมดช่วงขาย: ซื้อใหม่ไม่ได้ + ร้านซ่อนชิ้นที่ยังไม่มี · ของที่ซื้อไปแล้วเป็นของถาวร (ใส่/ถอดได้ตลอด)
  - แอดมินปรับวันสิ้นสุดได้ (routes/admin → setWindow) · บันทึก audit log
*/
const pool = require('../config/db');

const SALES = {
  xmas2569: { nameTh: 'Christmas Collection 2569', start: null, end: '2026-12-31T23:59:59+07:00' },
};
// คอลเลกชันอวาตาร์ (data/avatar/catalog.json collection) → ช่วงขาย
const COLLECTION_SALE = { xmas2569: 'xmas2569' };
const saleOfCollection = (col) => (col && COLLECTION_SALE[col]) || null;
const TTL_MS = 30 * 1000;
const cache = new Map();   // saleId → { at, win }

const keyOf = (saleId) => `${saleId}_shop`;
const validDate = (s) => typeof s === 'string' && s.length <= 40 && !Number.isNaN(Date.parse(s));

/** ช่วงขาย {start, end} (ISO หรือ null) */
async function getWindow(saleId, { fresh = false } = {}) {
  const def = SALES[saleId];
  if (!def) return null;
  const c = cache.get(saleId);
  if (!fresh && c && Date.now() - c.at < TTL_MS) return c.win;
  let win = { start: def.start, end: def.end };
  try {
    const r = (await pool.query('SELECT value FROM app_settings WHERE key = $1', [keyOf(saleId)])).rows[0];
    if (r) {
      const v = JSON.parse(r.value);
      win = { start: validDate(v.start) ? v.start : null, end: validDate(v.end) ? v.end : def.end };
    }
  } catch (_) { /* อ่านไม่ได้ = ใช้ค่าเริ่มต้น */ }
  cache.set(saleId, { at: Date.now(), win });
  return win;
}

/** สถานะขาย ณ เวลานี้: { saleId, nameTh, start, end, open, status: 'upcoming'|'open'|'ended' } */
async function status(saleId, now = Date.now()) {
  const win = await getWindow(saleId);
  if (!win) return null;
  const st = win.start && now < Date.parse(win.start) ? 'upcoming' : now > Date.parse(win.end) ? 'ended' : 'open';
  return { saleId, nameTh: SALES[saleId].nameTh, start: win.start, end: win.end, open: st === 'open', status: st };
}

/** ใช้ตอนซื้อ: โยน error ถ้าไม่อยู่ในช่วงขาย (makeErr(code, msg, status)) */
async function assertOpen(saleId, makeErr) {
  const s = await status(saleId);
  if (!s) return;
  if (s.status === 'upcoming') throw makeErr('SALE_NOT_STARTED', `${s.nameTh} ยังไม่เปิดขาย`, 403);
  if (s.status === 'ended') throw makeErr('SALE_ENDED', `${s.nameTh} หมดช่วงขายแล้ว — ของที่ซื้อไว้แล้วยังใช้ได้ถาวร`, 403);
}

/** แอดมิน: ตั้งช่วงขาย (end บังคับ · start ไม่บังคับ) — คืนค่าที่บันทึก */
async function setWindow(saleId, { start = null, end }) {
  if (!SALES[saleId]) { const e = new Error('ไม่พบคอลเลกชันนี้'); e.status = 404; throw e; }
  if (!validDate(end)) { const e = new Error('วันสิ้นสุดไม่ถูกต้อง'); e.status = 400; throw e; }
  if (start !== null && start !== '' && !validDate(start)) { const e = new Error('วันเริ่มไม่ถูกต้อง'); e.status = 400; throw e; }
  const s = start ? new Date(start).toISOString() : null;
  const en = new Date(end).toISOString();
  if (s && Date.parse(s) >= Date.parse(en)) { const e = new Error('วันเริ่มต้องก่อนวันสิ้นสุด'); e.status = 400; throw e; }
  const value = JSON.stringify(s ? { start: s, end: en } : { end: en });
  await pool.query(
    `INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`, [keyOf(saleId), value]);
  cache.delete(saleId);
  return status(saleId);
}

const _resetCache = () => cache.clear();

module.exports = { SALES, COLLECTION_SALE, saleOfCollection, getWindow, status, assertOpen, setWindow, _resetCache };
