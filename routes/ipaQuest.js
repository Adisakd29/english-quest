/*
  IPA Quest 2.0 — /api/ipa-quest (ผู้เล่น) · /api/admin/ipa-quest (ผู้ดูแลเท่านั้น)
  userId จาก token เท่านั้น · เฉลยไม่ถูกส่งก่อนตอบ · มี rate limit ต่อบัญชี
*/
'use strict';
const express = require('express');
const { authRequired, requireAdmin } = require('../middleware/auth');
const { createLimiter } = require('../utils/rateLimit');
const I = require('../services/ipaQuest');
const A = require('../services/ipaQuest/admin');
const S = require('../services/ipaQuest/assess');
const T = require('../services/ipaQuest/titles');

const general = createLimiter({ limit: 180, windowMs: 60 * 1000 });
const starts = createLimiter({ limit: 20, windowMs: 60 * 1000 });
const assessLimit = createLimiter({ limit: 10, windowMs: 60 * 1000 });

const b = (req) => req.body || {};
const caps = (req) => ({ tts: b(req).tts !== false });
const wrap = (tag, fn) => async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json(await fn(req, res));
  } catch (err) {
    if (err instanceof I.IpaqError) return res.status(err.status || 400).json({ error: err.message, code: err.code });
    console.error(`[ipa-quest/${tag}]`, err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง' });
  }
};
const limit = (lim, prefix, msg) => (req, res, next) => (lim.check(`${prefix}:${req.userId}`) ? res.status(429).json({ error: msg, code: 'RATE_LIMIT' }) : next());

const router = express.Router();
router.use(authRequired);
router.use(limit(general, 'ipaq', 'ทำรายการเร็วเกินไป รอสักครู่'));

router.get('/', wrap('dashboard', (req) => I.dashboard(req.userId)));
router.put('/settings', wrap('settings', (req) => I.setSettings(req.userId, { accent: b(req).accent, speed: b(req).speed })));
router.get('/path', wrap('path', (req) => I.pathView(req.userId, req.query.accent)));
router.get('/library', wrap('library', (req) => I.library(req.userId, req.query.accent)));
router.get('/sound/:id', wrap('sound', (req) => I.soundDetail(req.userId, String(req.params.id).slice(0, 8), req.query.accent)));
router.put('/favorite/:id', wrap('fav', (req) => I.toggleFavorite(req.userId, String(req.params.id).slice(0, 8), b(req).on !== false)));
router.get('/mastery', wrap('mastery', (req) => I.mastery(req.userId, req.query.accent)));
router.get('/word/:word', wrap('word', (req) => I.wordSounds(req.userId, req.params.word, req.query.accent)));
router.get('/achievements', wrap('ach', (req) => T.list(req.userId)));
router.put('/title', wrap('title', (req) => T.equip(req.userId, b(req).id === null ? null : String(b(req).id || ''))));
router.post('/speak-lab', wrap('speak-lab', (req) => I.speakLab(req.userId, { sound: String(b(req).sound || '').slice(0, 8), word: b(req).word, mode: b(req).mode, matched: b(req).matched === true })));
router.get('/assess', wrap('assess-status', async () => { const s = await S.status(); return { provider: s.provider }; }));

router.post('/lesson/:id', limit(starts, 'ipaqs', 'เริ่มรอบใหม่ถี่เกินไป รอสักครู่'), wrap('lesson', (req) => I.startLesson(req.userId, String(req.params.id).slice(0, 24), caps(req))));
router.post('/practice/:mode', limit(starts, 'ipaqs', 'เริ่มรอบใหม่ถี่เกินไป รอสักครู่'),
  wrap('practice', (req) => I.startPractice(req.userId, String(req.params.mode).slice(0, 12), { pair: b(req).pair, level: b(req).level, set: b(req).set }, caps(req))));
router.get('/run/:id', wrap('run', (req) => I.getRun(req.userId, req.params.id)));
router.post('/run/:id/stage', wrap('stage', (req) => I.advance(req.userId, req.params.id, String(b(req).stage || ''))));
router.post('/run/:id/answer', wrap('answer', (req) => I.answer(req.userId, req.params.id, { part: b(req).part, i: b(req).i, ans: { key: b(req).key, seq: b(req).seq } })));
router.post('/run/:id/speak', wrap('speak', (req) => I.speakLog(req.userId, req.params.id, { i: b(req).i, mode: b(req).mode, matched: b(req).matched === true })));
router.post('/run/:id/finish', wrap('finish', (req) => I.finish(req.userId, req.params.id)));
router.post('/run/:id/abandon', wrap('abandon', (req) => I.abandon(req.userId, req.params.id)));
router.post('/run/:id/flag', wrap('flag', (req) => I.flag(req.userId, req.params.id, { part: b(req).part, i: b(req).i, reason: b(req).reason, note: b(req).note })));
// ประเมินการออกเสียง: รับ WAV ดิบ (ไม่บันทึก) · ใช้ได้เมื่อผู้ดูแลเปิดผู้ให้บริการ
router.post('/run/:id/assess/:i', limit(assessLimit, 'ipaqa', 'ส่งประเมินถี่เกินไป รอสักครู่'),
  express.raw({ type: ['audio/wav', 'audio/x-wav', 'application/octet-stream'], limit: S.MAX_BYTES }),
  wrap('assess', (req) => S.assess(req.userId, req.params.id, req.params.i, req.body)));

const admin = express.Router();
admin.use(authRequired, requireAdmin);
admin.get('/', wrap('admin', () => A.overview()));
admin.get('/level/:id', wrap('admin-preview', (req) => A.preview(String(req.params.id).slice(0, 24), req.query.accent === 'gb' ? 'gb' : 'us')));
admin.post('/approve', wrap('admin-approve', (req) => A.approve(req.userId, b(req).ids, b(req).approve !== false)));
admin.post('/question', wrap('admin-q', (req) => A.setQuestion(req.userId, b(req).key, b(req).disabled === true)));
admin.post('/flag/:id/resolve', wrap('admin-flag', (req) => A.resolveFlag(req.userId, req.params.id, b(req).disable === true)));
admin.post('/word', wrap('admin-word', (req) => A.reviewWord(req.userId, b(req).word, b(req).accent, b(req).status, b(req).note)));
admin.post('/audio', wrap('admin-audio', (req) => A.setAudio(req.userId, b(req).accent, String(b(req).sound || ''), b(req).status)));
admin.put('/config', wrap('admin-config', (req) => A.setConfig(req.userId, b(req))));

module.exports = { router, admin };
