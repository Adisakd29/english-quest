/*
  v1.29.0 Daily Crossword — REST · userId จาก token เท่านั้น · คำตอบอยู่ที่เซิร์ฟเวอร์
  GET / · GET /:date/:tier · PUT /:date/:tier/cells · POST /:date/:tier/check · POST /:date/:tier/hint
*/
const express = require('express');
const { authRequired } = require('../middleware/auth');
const { createLimiter } = require('../utils/rateLimit');
const D = require('../services/crossword/daily');

const router = express.Router();
router.use(authRequired);
const general = createLimiter({ limit: 240, windowMs: 60 * 1000 });   // บันทึกช่อง (หน่วง ~1 วินาที) + ตรวจคำ — คนพิมพ์จริงไม่ถึง
router.use((req, res, next) => (general.check(`dcw:${req.userId}`)
  ? res.status(429).json({ error: 'ทำรายการเร็วเกินไป รอสักครู่', code: 'RATE_LIMIT' }) : next()));

const b = (req) => req.body || {};
const wrap = (tag, fn) => async (req, res) => {
  try {
    res.json(await fn(req, res));
  } catch (err) {
    if (err instanceof D.DailyError) return res.status(err.status || 400).json({ error: err.message, code: err.code });
    console.error(`[daily-crossword/${tag}]`, err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง' });
  }
};

router.get('/', wrap('overview', (req) => D.overview(req.userId)));
router.get('/:date/:tier', wrap('open', (req) => D.open(req.userId, req.params.date, req.params.tier)));
router.put('/:date/:tier/cells', wrap('save', (req) => D.save(req.userId, req.params.date, req.params.tier, b(req).cells)));
router.post('/:date/:tier/check', wrap('check', (req) => D.check(req.userId, req.params.date, req.params.tier, { idx: b(req).idx, cells: b(req).cells })));
router.post('/:date/:tier/hint', wrap('hint', (req) => D.hint(req.userId, req.params.date, req.params.tier, { idx: b(req).idx, kind: b(req).kind })));

module.exports = router;
