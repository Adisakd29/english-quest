/*
  v1.30.0 ฝึกออกเสียงตาม IPA — REST · userId จาก token เท่านั้น · เฉลยอยู่ที่เซิร์ฟเวอร์ · ไม่รับไฟล์เสียง
  GET / · GET /sound/:id · POST /session · POST /session/:id/answer
*/
const express = require('express');
const { authRequired } = require('../middleware/auth');
const { createLimiter } = require('../utils/rateLimit');
const I = require('../services/ipa');

const router = express.Router();
router.use(authRequired);
const general = createLimiter({ limit: 120, windowMs: 60 * 1000 });
const starts = createLimiter({ limit: 20, windowMs: 60 * 1000 });
router.use((req, res, next) => (general.check(`ipa:${req.userId}`)
  ? res.status(429).json({ error: 'ทำรายการเร็วเกินไป รอสักครู่', code: 'RATE_LIMIT' }) : next()));

const b = (req) => req.body || {};
const wrap = (tag, fn) => async (req, res) => {
  try {
    res.json(await fn(req, res));
  } catch (err) {
    if (err instanceof I.IpaError) return res.status(err.status || 400).json({ error: err.message, code: err.code });
    console.error(`[ipa/${tag}]`, err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง' });
  }
};

router.get('/', wrap('overview', (req) => I.overview(req.userId)));
router.get('/sound/:id', wrap('lesson', (req) => I.lesson(req.userId, req.params.id)));
router.post('/session', (req, res, next) => (starts.check(`ipas:${req.userId}`)
  ? res.status(429).json({ error: 'เริ่มรอบใหม่ถี่เกินไป รอสักครู่', code: 'RATE_LIMIT' }) : next()),
wrap('start', (req) => I.start(req.userId, { sound: b(req).sound, kind: b(req).kind, speak: b(req).speak === true })));
router.post('/session/:id/answer', wrap('answer', (req) => I.answer(req.userId, req.params.id, { i: b(req).i, key: b(req).key, transcripts: b(req).transcripts, skip: b(req).skip === true })));

module.exports = router;
