/*
  IPA Quest — Achievement + ฉายา (ติด/ถอดเอง) · ปลดล็อกและมอบรางวัลผ่านระบบ Achievement กลาง (services/avatar/achievements.js)
*/
'use strict';
const pool = require('../../config/db');
const ACH = require('../../config/achievements');

const IPA = ACH.filter((a) => a.group === 'ipaq');
const TITLE_OF = Object.fromEntries(IPA.filter((a) => a.title).map((a) => [a.id, a.title]));

async function list(userId) {
  const ach = require('../avatar/achievements');
  await ach.evaluate(userId).catch(() => []);
  const all = await ach.list(userId);
  const u = (await pool.query('SELECT ipa_title FROM users WHERE id = $1', [userId])).rows[0];
  return { items: all.filter((a) => a.group === 'ipaq'), title: u && u.ipa_title && TITLE_OF[u.ipa_title] ? { id: u.ipa_title, name: TITLE_OF[u.ipa_title] } : null };
}
async function equip(userId, id) {
  const { IpaqError } = require('./index');
  if (id === null || id === '') { await pool.query('UPDATE users SET ipa_title = NULL WHERE id = $1', [userId]); return { title: null }; }
  if (!TITLE_OF[id]) throw new IpaqError('NOT_FOUND', 'ไม่พบฉายานี้', 404);
  const has = (await pool.query('SELECT 1 FROM user_achievements WHERE user_id = $1 AND achievement_id = $2', [userId, id])).rows[0];
  if (!has) throw new IpaqError('LOCKED', 'ยังไม่ได้ปลดล็อกฉายานี้', 403);
  await pool.query('UPDATE users SET ipa_title = $2, shop_title = NULL WHERE id = $1', [userId, id]);   // v1.35.0 ฉายาติดได้ครั้งละ 1 (ถอดฉายาร้าน)
  return { title: { id, name: TITLE_OF[id] } };
}
const nameOf = (id) => TITLE_OF[id] || null;

module.exports = { list, equip, nameOf, IPA };
