/*
  v1.30.0 รางวัลออนไลน์ประจำวัน — userId จาก token เท่านั้น · หน้าเว็บส่งแค่ "สัญญาณ" ไม่ส่งจำนวนเวลา
  GET /api/online        สถานะวันนี้ (นาที · เควสต์ออนไลน์)
  POST /api/online/beat  สัญญาณทุก ~60 วินาที (นับเวลาฝั่งเซิร์ฟเวอร์ ดู services/onlineTime.js)
  รับรางวัล: POST /api/lobby/quests/:id/claim (ใช้ปุ่มเควสต์เดิมในหน้าแรก)
*/
const express = require('express');
const { authRequired } = require('../middleware/auth');
const { createLimiter } = require('../utils/rateLimit');
const online = require('../services/onlineTime');

const router = express.Router();
router.use(authRequired);
const beats = createLimiter({ limit: 6, windowMs: 60 * 1000 });   // ปกติ 1 ครั้ง/นาที (+ ตอนกลับมาที่แท็บ)

router.get('/', async (req, res) => {
  try { res.json(await online.status(req.userId)); } catch (err) {
    console.error('[online]', err); res.status(500).json({ error: 'โหลดเวลาออนไลน์ไม่สำเร็จ' });
  }
});
router.post('/beat', async (req, res) => {
  if (beats.check(`olb:${req.userId}`)) return res.status(429).json({ error: 'ส่งสัญญาณถี่เกินไป', code: 'RATE_LIMIT' });
  try { res.json(await online.beatStatus(req.userId, { start: Boolean(req.body && req.body.start === true) })); } catch (err) {
    console.error('[online/beat]', err); res.status(500).json({ error: 'บันทึกเวลาออนไลน์ไม่สำเร็จ' });
  }
});

module.exports = router;
