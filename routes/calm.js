/*
  v1.41.0 จุดพักใจ — /api/calm · userId จาก token เท่านั้น · การเดิน/แชทแบบเรียลไทม์ส่งทาง WebSocket (calm:*)
  REST: เลเวลใจสงบของตัวเอง + รายงานข้อความ (หลักฐานใน world_chat_log) + ร้านเบ็ด (GET /rods · POST /rods/buy · POST /rods/equip) + แปลงผัก (GET /garden · POST /seeds/buy)
*/
const express = require('express');
const { authRequired } = require('../middleware/auth');
const { createLimiter } = require('../utils/rateLimit');
const C = require('../services/calm');

const router = express.Router();
router.use(authRequired);
const actLimiter = createLimiter({ limit: 30, windowMs: 60 * 1000 });
const limit = (lim, key) => (req, res, next) => (lim.check(`${key}:${req.userId}`)
  ? res.status(429).json({ error: 'ทำรายการเร็วเกินไป รอสักครู่', code: 'RATE' }) : next());
const wrap = (where, fn) => async (req, res) => {
  try { res.json(await fn(req)); } catch (err) {
    if (err instanceof C.CalmError || err instanceof C.RodError || err instanceof C.GARDEN.GardenError) return res.status(err.status).json({ error: err.message, code: err.code });
    console.error(`[calm/${where}]`, err);
    return res.status(500).json({ error: 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง' });
  }
};
router.get('/me', wrap('me', (req) => C.me(req.userId)));
router.get('/leaderboard', wrap('leaderboard', (req) => C.leaderboard(req.userId, req.query.by === 'fish' ? 'fish' : 'level')));
// ชุดของผู้เล่นในห้องเดียวกัน (ตาม Privacy) — ids คั่นด้วย , (≤ 60)
router.get('/looks', wrap('looks', async (req) => ({ looks: await C.looksFor(req.userId, String(req.query.ids || '').split(',')) })));
// ร้านเบ็ด (ซื้อด้วย Coin · ราคาจากเซิร์ฟเวอร์เท่านั้น)
router.get('/rods', wrap('rods', (req) => C.rodsOf(req.userId)));
router.post('/rods/buy', limit(actLimiter, 'rod'), wrap('rods/buy', (req) => C.buyRod(req.userId, req.body && req.body.rod)));
router.post('/rods/equip', limit(actLimiter, 'rod'), wrap('rods/equip', (req) => C.equipRod(req.userId, req.body && req.body.rod)));
// v1.41.5 (แพตช์เดิม) แปลงผัก: สถานะแปลง/เมล็ด/สมุดสะสมผัก + ซื้อเมล็ด (ปลูก/รดน้ำ/เก็บเกี่ยวทาง WebSocket เพราะต้องตรวจตำแหน่งตัวละคร)
router.get('/garden', wrap('garden', (req) => C.GARDEN.stateOf(req.userId)));
router.post('/seeds/buy', limit(actLimiter, 'seed'), wrap('seeds/buy', (req) => C.GARDEN.buySeeds(req.userId, req.body && req.body.seed)));
router.post('/report', limit(actLimiter, 'calm'), wrap('report', (req) => C.report(req.userId, (req.body || {}).messageId, (req.body || {}).reason, (req.body || {}).details)));
module.exports = router;
