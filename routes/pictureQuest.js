/*
  v1.30.0 Picture Quest API — userId จาก token เท่านั้น · เฉลยตรวจที่เซิร์ฟเวอร์
  GET / · GET /:scene · POST /:scene/answer {obj, text} · POST /:scene/hint {obj} · POST /:scene/replay
*/
const express = require('express');
const { authRequired } = require('../middleware/auth');
const { createLimiter } = require('../utils/rateLimit');
const PQ = require('../services/pictureQuest');

const router = express.Router();
router.use(authRequired);
const limiter = createLimiter({ limit: 150, windowMs: 60 * 1000 });
router.use((req, res, next) => (limiter.check(`pq:${req.userId}`) ? res.status(429).json({ error: 'ทำรายการเร็วเกินไป รอสักครู่', code: 'RATE_LIMIT' }) : next()));
const b = (req) => req.body || {};
const wrap = (tag, fn) => async (req, res) => {
  try { res.json(await fn(req)); } catch (err) {
    if (err instanceof PQ.PQError) return res.status(err.status).json({ error: err.message, code: err.code });
    console.error(`[picture-quest/${tag}]`, err); res.status(500).json({ error: 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง' });
  }
};
router.get('/', wrap('overview', (req) => PQ.overview(req.userId)));
router.get('/:scene', wrap('open', (req) => PQ.open(req.userId, req.params.scene)));
router.post('/:scene/answer', wrap('answer', (req) => PQ.answer(req.userId, req.params.scene, b(req).obj, typeof b(req).text === 'string' ? b(req).text.slice(0, 80) : '')));
router.post('/:scene/hint', wrap('hint', (req) => PQ.hint(req.userId, req.params.scene, b(req).obj)));
router.post('/:scene/replay', wrap('replay', (req) => PQ.replay(req.userId, req.params.scene)));
module.exports = router;
