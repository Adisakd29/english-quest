/*
  v1.43.0 New Year Festival 2570 — /api/new-year (ผู้เล่น) · /api/admin/new-year (ผู้ดูแลเท่านั้น)
  userId มาจาก token เท่านั้น · รางวัล/ความคืบหน้าคำนวณฝั่งเซิร์ฟเวอร์ (หน้าเว็บส่งแค่ "อยากรับอะไร")
*/
const express = require('express');
const { authRequired, requireAdmin } = require('../middleware/auth');
const { createLimiter } = require('../utils/rateLimit');
const ny = require('../services/newyear2570');

const limiter = createLimiter({ limit: 30, windowMs: 60 * 1000 });
const limited = (req, res, next) => (limiter.check(`ny70:${req.userId}`) ? res.status(429).json({ error: 'ทำรายการเร็วเกินไป ลองใหม่อีกครั้ง', code: 'RATE_LIMIT' }) : next());
function fail(res, err, where) {
  if (err instanceof ny.NyError) return res.status(err.status).json({ error: err.message, code: err.code });
  console.error(`[newyear/${where}]`, err);
  return res.status(500).json({ error: 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง' });
}
const h = (where, fn) => async (req, res) => { try { res.set('Cache-Control', 'no-store'); res.json(await fn(req)); } catch (e) { fail(res, e, where); } };

const me = express.Router();
me.use(authRequired);
me.get('/', h('state', (req) => ny.state(req.userId)));
me.post('/checkin', limited, h('checkin', (req) => ny.checkin(req.userId)));
me.post('/quests/:id/claim', limited, h('quest', (req) => ny.claimQuest(req.userId, String(req.params.id).slice(0, 24))));
me.post('/starter', limited, h('starter', (req) => ny.claimStarter(req.userId)));
me.post('/gift', limited, h('gift', (req) => ny.claimNewYearGift(req.userId)));
// P1: เป้าหมายปีใหม่ · ต้นไม้ดาว · เป้าร่วมทั้งเซิร์ฟเวอร์ · จดหมายถึงตัวเอง (ส่วนตัว)
me.post('/resolution', limited, h('resolution', (req) => ny.setResolution(req.userId, String((req.body || {}).goal || '').slice(0, 16))));
me.post('/resolution/:id/claim', limited, h('resolution-claim', (req) => ny.claimResolution(req.userId, String(req.params.id).slice(0, 8))));
me.post('/wish', limited, h('wish', (req) => ny.makeWish(req.userId, (req.body || {}).wishId)));
me.post('/goal/:tier/claim', limited, h('goal-claim', (req) => ny.claimGoal(req.userId, req.params.tier)));
me.post('/collection/:what/claim', limited, h('collection', (req) => ny.claimCollection(req.userId, String(req.params.what).slice(0, 8))));
me.post('/avatar/:claim/claim', limited, h('avatar', (req) => ny.claimAvatar(req.userId, String(req.params.claim).slice(0, 12))));
me.post('/hunt/find', limited, h('hunt', (req) => ny.huntFind(req.userId, req.body || {})));
me.get('/story/:n', h('story', (req) => ny.getChapter(req.userId, Number(req.params.n))));
me.post('/story/:n/answer', limited, h('story-answer', (req) => ny.answerChapter(req.userId, Number(req.params.n), (req.body || {}).answers)));
me.get('/letter', h('letter', (req) => ny.getLetter(req.userId)));
me.put('/letter', limited, h('letter-save', (req) => ny.saveLetter(req.userId, req.body || {})));
me.delete('/letter', limited, h('letter-del', (req) => ny.deleteLetter(req.userId)));

const admin = express.Router();
admin.use(authRequired, requireAdmin);
admin.get('/', h('admin-get', () => ny.adminGet()));
admin.put('/', h('admin-put', (req) => ny.adminUpdate(req.userId, req.body || {})));

module.exports = { me, admin };
