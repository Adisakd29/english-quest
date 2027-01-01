/*
  v1.31.0 ดูโฆษณาแลก EXP x2 — userId จาก token เท่านั้น
  GET  /api/ad-boost        สถานะ (เปิดใช้ไหม · x2 ที่ทำงานอยู่ · โควตาวันนี้)
  POST /api/ad-boost/start  ขอโทเคนก่อนขอโฆษณา
  POST /api/ad-boost/grant  { token } เมื่อโฆษณาแจ้งว่าได้รางวัล
*/
const express = require('express');
const { authRequired } = require('../middleware/auth');
const { createLimiter } = require('../utils/rateLimit');
const ab = require('../services/adBoost');

const router = express.Router();
router.use(authRequired);
const limit = createLimiter({ limit: 10, windowMs: 60 * 1000 });
const fail = (res, err, tag) => {
  if (err instanceof ab.AdBoostError) return res.status(err.status).json({ error: err.message, code: err.code });
  console.error(`[ad-boost/${tag}]`, err); return res.status(500).json({ error: 'ระบบดูโฆษณาขัดข้อง ลองใหม่อีกครั้ง' });
};
router.get('/', async (req, res) => { try { res.json(await ab.status(req.userId)); } catch (err) { fail(res, err, 'status'); } });
router.post('/start', async (req, res) => {
  if (limit.check(`abs:${req.userId}`)) return res.status(429).json({ error: 'กดถี่เกินไป', code: 'RATE_LIMIT' });
  try { res.json(await ab.start(req.userId)); } catch (err) { fail(res, err, 'start'); }
});
router.post('/grant', async (req, res) => {
  if (limit.check(`abg:${req.userId}`)) return res.status(429).json({ error: 'กดถี่เกินไป', code: 'RATE_LIMIT' });
  try { res.json(await ab.grant(req.userId, req.body && req.body.token)); } catch (err) { fail(res, err, 'grant'); }
});
module.exports = router;
