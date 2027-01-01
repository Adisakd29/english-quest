/*
  v1.39.0 Word Tiles (เกมเรียงคำบนกระดาน) — REST · userId จาก token เท่านั้น · ตรวจทุกท่าที่เซิร์ฟเวอร์ (services/wordtiles)
  GET / · POST /bot · POST /friend · POST /join · GET /games/:id · POST /games/:id/preview|move|resign|claim|invite|cancel|decline
*/
const express = require('express');
const { authRequired } = require('../middleware/auth');
const { createLimiter } = require('../utils/rateLimit');
const WT = require('../services/wordtiles');

const router = express.Router();
router.use(authRequired);
const general = createLimiter({ limit: 240, windowMs: 60 * 1000 });
router.use((req, res, next) => (general.check(`wt:${req.userId}`)
  ? res.status(429).json({ error: 'ทำรายการเร็วเกินไป รอสักครู่', code: 'RATE_LIMIT' }) : next()));

const b = (req) => req.body || {};
const wrap = (tag, fn) => async (req, res) => {
  try {
    res.json(await fn(req));
  } catch (err) {
    if (err instanceof WT.WordTilesError) {
      return res.status(err.status || 400).json({ error: err.message, code: err.code, ...(err.invalid && err.invalid.length ? { invalid: err.invalid } : {}), ...(err.gameId ? { gameId: err.gameId } : {}) });
    }
    console.error(`[wordtiles/${tag}]`, err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง' });
  }
};

router.get('/', wrap('overview', (req) => WT.overview(req.userId)));
router.post('/bot', wrap('bot', (req) => WT.createBot(req.userId, { level: b(req).level })));
router.post('/friend', wrap('friend', (req) => WT.createFriend(req.userId, { friendId: b(req).friendId })));
router.post('/join', wrap('join', (req) => WT.join(req.userId, b(req).code)));
router.get('/games/:id', wrap('state', (req) => WT.state(req.userId, req.params.id)));
router.post('/games/:id/preview', wrap('preview', (req) => WT.preview(req.userId, req.params.id, { tiles: b(req).tiles })));
router.post('/games/:id/move', wrap('move', (req) => WT.act(req.userId, req.params.id, { kind: b(req).kind, tiles: b(req).tiles, version: b(req).version })));
router.post('/games/:id/resign', wrap('resign', (req) => WT.resign(req.userId, req.params.id)));
router.post('/games/:id/claim', wrap('claim', (req) => WT.claim(req.userId, req.params.id)));
router.post('/games/:id/invite', wrap('invite', (req) => WT.invite(req.userId, req.params.id, { friendId: b(req).friendId })));
router.post('/games/:id/cancel', wrap('cancel', (req) => WT.cancel(req.userId, req.params.id)));
router.post('/games/:id/decline', wrap('decline', (req) => WT.declineInvite(req.userId, req.params.id)));

module.exports = router;
