/*
  Profile & Privacy API (v1.8.0)
    GET /api/profile/me        Get Own Profile (ทุก field + การตั้งค่า)
    GET /api/profile/:userId   Get Public Profile (เฉพาะ field ที่เจ้าของอนุญาตให้ผู้ชมคนนี้ — ตรวจที่เซิร์ฟเวอร์)
    GET /api/privacy           การตั้งค่าของฉัน
    PUT /api/privacy           Update Privacy Settings (ของตัวเองเท่านั้น · userId จาก token)
*/
const express = require('express');
const { authRequired } = require('../middleware/auth');
const { createLimiter } = require('../utils/rateLimit');
const PV = require('../services/privacy');

const viewLimiter = createLimiter({ limit: 120, windowMs: 60 * 1000 });   // กันไล่ดูโปรไฟล์ทีละ id
// v1.18.4 กันไล่ดูโปรไฟล์ทุก id เพื่อรวบรวมรายชื่อ (รวมคนที่ปิด "ให้ค้นหาเจอ"): จำกัดจำนวน "โปรไฟล์ต่างกัน" ต่อวันต่อผู้ชม
//   คนใช้ปกติเปิดดูโปรไฟล์จากกระดานอันดับ/แชท ไม่ถึงหลักร้อยต่อวัน
const DISTINCT_PER_DAY = 300;
const viewed = new Map();   // viewerId -> { day, ids:Set }
function tooManyDistinct(viewerId, ownerId) {
  const day = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
  let v = viewed.get(viewerId);
  if (!v || v.day !== day) { v = { day, ids: new Set() }; viewed.set(viewerId, v); }
  if (v.ids.has(ownerId)) return false;
  if (v.ids.size >= DISTINCT_PER_DAY) return true;
  v.ids.add(ownerId);
  return false;
}
setInterval(() => { const d = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10); for (const [k, v] of viewed) if (v.day !== d) viewed.delete(k); }, 3600 * 1000).unref();
const wrap = (where, fn) => async (req, res) => {
  try { res.json(await fn(req, res)); } catch (err) {
    if (err instanceof PV.PrivacyError) return res.status(err.status).json({ error: err.message, code: err.code });
    console.error(`[profile/${where}]`, err);
    return res.status(500).json({ error: 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง' });
  }
};

const profile = express.Router();
profile.use(authRequired);
profile.get('/me', wrap('me', (req) => PV.getProfile(req.userId, req.userId)));
// v1.33.0 ผู้เข้าชมโปรไฟล์ — ของเจ้าของเท่านั้น (userId จาก token · ไม่มีพารามิเตอร์ระบุเจ้าของ)
const VI = require('../services/visitors');
profile.get('/visitors/summary', wrap('v-sum', (req) => VI.summary(req.userId)));
profile.get('/visitors', wrap('v-list', (req) => VI.list(req.userId, { cursor: req.query.cursor, limit: req.query.limit })));
profile.post('/visitors/seen', wrap('v-seen', (req) => VI.markSeen(req.userId)));
profile.get('/:userId', (req, res, next) => (viewLimiter.check(`pv:${req.userId}`) || tooManyDistinct(req.userId, String(req.params.userId))
  ? res.status(429).json({ error: 'เปิดโปรไฟล์บ่อยเกินไป รอสักครู่', code: 'RATE_LIMIT' }) : next()),
wrap('view', async (req) => {
  const p = await PV.getProfile(req.userId, req.params.userId);
  // บันทึกการเข้าชมเฉพาะเมื่อหน้าเว็บเปิด "หน้าโปรไฟล์" จริง (?visit=1) และผู้ชมเห็นโปรไฟล์ได้
  if (req.query.visit === '1' && !p.isSelf) {
    try { const v = await VI.record(req.userId, p.id, p); p.visit = { recorded: v.recorded }; } catch (err) { console.error('[profile/visit]', err.message); }
  }
  return p;
}));

const privacy = express.Router();
privacy.use(authRequired);
const meta = () => ({
  levels: PV.LEVELS,
  fields: Object.entries(PV.FIELDS).map(([k, f]) => ({ key: k, th: f.th, hint: f.hint || null, default: f.def })),
  flags: Object.entries(PV.FLAGS).map(([k, f]) => ({ key: k, th: f.th, hint: f.hint || null, default: f.def })),
});
privacy.get('/', wrap('get', async (req) => ({ settings: await PV.getSettings(req.userId), ...meta() })));
privacy.put('/', wrap('put', async (req) => ({ settings: await PV.updateSettings(req.userId, req.body || {}), ...meta() })));

module.exports = { profile, privacy };
