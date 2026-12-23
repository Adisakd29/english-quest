/*
  v1.29.0 Crossword เล่นกับเพื่อน (Co-op) — REST · userId จาก token เท่านั้น · คำตอบอยู่ที่เซิร์ฟเวอร์เท่านั้น
  GET / · POST /rooms · POST /rooms/join · GET /rooms/:code · POST /rooms/:code/answer|hint|invite|leave
*/
const express = require('express');
const { authRequired } = require('../middleware/auth');
const { createLimiter } = require('../utils/rateLimit');
const CW = require('../services/crossword');

const router = express.Router();
router.use(authRequired);
const general = createLimiter({ limit: 150, windowMs: 60 * 1000 });
router.use((req, res, next) => (general.check(`cw:${req.userId}`)
  ? res.status(429).json({ error: 'ทำรายการเร็วเกินไป รอสักครู่', code: 'RATE_LIMIT' }) : next()));

const b = (req) => req.body || {};
const wrap = (tag, fn) => async (req, res) => {
  try {
    res.json(await fn(req, res));
  } catch (err) {
    if (err instanceof CW.CrosswordError) return res.status(err.status || 400).json({ error: err.message, code: err.code });
    console.error(`[crossword/${tag}]`, err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง' });
  }
};

router.get('/', wrap('overview', (req) => CW.overview(req.userId)));
router.post('/rooms', wrap('create', (req) => CW.create(req.userId, { level: b(req).level })));
router.post('/rooms/join', wrap('join', (req) => CW.join(req.userId, b(req).code)));
router.get('/rooms/:code', wrap('state', (req) => CW.state(req.userId, req.params.code)));
router.post('/rooms/:code/answer', wrap('answer', (req) => CW.answer(req.userId, req.params.code, { idx: b(req).idx, answer: b(req).answer })));
router.post('/rooms/:code/hint', wrap('hint', (req) => CW.hint(req.userId, req.params.code, { idx: b(req).idx })));
router.post('/rooms/:code/invite', wrap('invite', (req) => CW.invite(req.userId, req.params.code, { friendId: b(req).friendId })));
router.post('/rooms/:code/leave', wrap('leave', (req) => CW.leave(req.userId, req.params.code)));

module.exports = router;
