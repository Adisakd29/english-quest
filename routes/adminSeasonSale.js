/*
  v1.35.0 Admin: ช่วงเวลาขายคอลเลกชันตามเทศกาล (/api/admin/season-sale · ผ่าน authRequired + requireAdmin ของ routes/admin.js แล้ว)
  GET  /            → สถานะทุกคอลเลกชัน + ประวัติการแก้ไขล่าสุด
  PUT  /:saleId     → { end, start? } (ISO) — ปรับวันสิ้นสุด/วันเริ่ม · บันทึก audit_logs (action 'season_sale_window')
  หมายเหตุ: ปรับเวลาไม่กระทบของที่ผู้เล่นซื้อไปแล้ว (เป็นของถาวร)
*/
const express = require('express');
const pool = require('../config/db');
const SALE = require('../services/seasonSale');

const router = express.Router();

router.get('/', async (_req, res) => {
  try {
    const sales = [];
    for (const id of Object.keys(SALE.SALES)) sales.push(await SALE.status(id));   // eslint-disable-line no-await-in-loop
    const log = (await pool.query(
      `SELECT l.created_at, l.target_ref, l.details, u.username FROM audit_logs l LEFT JOIN users u ON u.id = l.actor_id
        WHERE l.action = 'season_sale_window' ORDER BY l.id DESC LIMIT 10`)).rows;
    res.json({ sales, log });
  } catch (err) { console.error('[admin/season-sale]', err); res.status(500).json({ error: 'โหลดไม่สำเร็จ' }); }
});

router.put('/:saleId', async (req, res) => {
  const saleId = String(req.params.saleId || '');
  if (!SALE.SALES[saleId]) return res.status(404).json({ error: 'ไม่พบคอลเลกชันนี้' });
  const b = req.body || {};
  try {
    const before = await SALE.getWindow(saleId, { fresh: true });
    const after = await SALE.setWindow(saleId, { start: b.start || null, end: b.end });
    await pool.query("INSERT INTO audit_logs (actor_id, action, target_ref, details) VALUES ($1, 'season_sale_window', $2, $3)",
      [req.userId, saleId, JSON.stringify({ before, after: { start: after.start, end: after.end } })]);
    res.json({ sale: after });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('[admin/season-sale/put]', err); return res.status(500).json({ error: 'บันทึกไม่สำเร็จ' });
  }
});

module.exports = router;
