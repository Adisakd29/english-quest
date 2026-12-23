/*
  v1.36.0 ระบบฉายา — GET /api/titles (ฉายาที่เลือกได้ + ที่แสดงอยู่) · POST /api/titles/equip { key }
  userId จาก token เท่านั้น · ฉายาผู้ดูแลระบบตรวจ role จากฐานข้อมูลทุกครั้ง
*/
const express = require('express');
const { authRequired } = require('../middleware/auth');
const T = require('../services/titles');

const router = express.Router();
router.use(authRequired);
const fail = (res, err, tag) => {
  if (err && err.status && err.code) return res.status(err.status).json({ error: err.message, code: err.code });
  console.error(`[titles/${tag}]`, err); return res.status(500).json({ error: 'ทำรายการไม่สำเร็จ' });
};
router.get('/', async (req, res) => { try { res.json(await T.list(req.userId)); } catch (e) { fail(res, e, 'list'); } });
router.post('/equip', async (req, res) => { try { res.json(await T.equip(req.userId, (req.body || {}).key)); } catch (e) { fail(res, e, 'equip'); } });
// v1.39.0 ฉายาล้มบอสที่เพิ่งได้ (แจ้งครั้งเดียว) — ตรวจผลการเล่นล่าสุดก่อน
const B = require('../services/bossTitles');
router.get('/unseen', async (req, res) => {
  try { res.json({ titles: [...await B.unseen(req.userId), ...await require('../services/modeTitles').unseen(req.userId)] }); } catch (e) { fail(res, e, 'unseen'); }
});   // v1.39.0 + ฉายาประจำโหมด
module.exports = router;
