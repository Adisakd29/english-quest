/*
  v1.32.0 โหมดเรียน Collocations + Phrasal Verbs — /api/phrases (userId จาก token เท่านั้น · ตรวจคำตอบที่เซิร์ฟเวอร์)
  GET  /:bank                         ภาพรวม (ชุด · ความคืบหน้า · จำนวนรายการที่ควรทบทวน · รอบที่ค้าง)
  GET  /:bank/sets/:setId             เนื้อหาสำหรับหน้าเรียน
  POST /:bank/sets/:setId/start       เริ่ม/เล่นต่อรอบฝึกของชุด { restart?: true }
  POST /:bank/review                  เริ่มรอบทบทวน { sessionId?: ข้อที่ผิดในรอบนั้น }
  GET  /session/:sid                  ดึงรอบฝึก (เล่นต่อหลังรีเฟรช)
  POST /session/:sid/answer           { key, answer }
  POST /session/:sid/finish           สรุปผล
*/
const express = require('express');
const { authRequired } = require('../middleware/auth');
const { createLimiter } = require('../utils/rateLimit');
const P = require('../services/phrases');

const router = express.Router();
router.use(authRequired);
const limiter = createLimiter({ limit: 120, windowMs: 60 * 1000 });
const wrap = (tag, fn) => async (req, res) => {
  if (req.method === 'POST' && limiter.check(`phr:${req.userId}`)) return res.status(429).json({ error: 'ทำรายการเร็วเกินไป รอสักครู่', code: 'RATE_LIMIT' });
  try { res.json(await fn(req)); } catch (err) {
    if (err instanceof P.PhraseError) return res.status(err.status).json({ error: err.message, code: err.code });
    console.error(`[phrases/${tag}]`, err);
    return res.status(500).json({ error: 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง' });
  }
};
const b = (req) => req.body || {};
router.get('/session/:sid', wrap('session', (req) => P.getSession(req.userId, req.params.sid)));
router.post('/session/:sid/answer', wrap('answer', (req) => P.answer(req.userId, req.params.sid, b(req).key, b(req).answer)));
router.post('/session/:sid/finish', wrap('finish', (req) => P.finish(req.userId, req.params.sid)));
router.get('/:bank', wrap('overview', (req) => P.overview(req.userId, req.params.bank)));
router.get('/:bank/sets/:setId', wrap('set', (req) => P.setDetail(req.userId, req.params.bank, req.params.setId)));
router.post('/:bank/sets/:setId/start', wrap('start', (req) => P.startSet(req.userId, req.params.bank, req.params.setId, { restart: b(req).restart === true })));
router.post('/:bank/review', wrap('review', (req) => P.startReview(req.userId, req.params.bank, { sessionId: b(req).sessionId || null })));
module.exports = router;
