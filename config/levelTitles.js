/*
  v1.36.1 ฉายาตามเลเวล (ฉายาขั้น · ชื่อภาษาอังกฤษ) — แยกจาก Achievement
  ได้อัตโนมัติจากเลเวล (users.exp → utils/leveling) · ไม่ต้องปลดล็อก/ซื้อ · EXP ลดลง (ถูกเรียกคืน) = ขั้นลดตามจริง
  เลือกขั้นที่ปลดล็อกแล้วได้ (title_pref = 'level:<id>') หรือ 'level' = ขั้นสูงสุดเสมอ (เลื่อนขั้นเองเมื่อเลเวลขึ้น)
  ห้ามเปลี่ยน id ที่ปล่อยแล้ว (ผู้เล่นอาจเลือกไว้)
*/
'use strict';
const TIERS = [
  { id: 'lv01', minLevel: 1, name: 'Beginner', style: 'rank1', icon: 'sprout' },
  { id: 'lv05', minLevel: 5, name: 'Learner', style: 'rank2', icon: 'book-open' },
  { id: 'lv10', minLevel: 10, name: 'Adventurer', style: 'rank3', icon: 'compass' },
  { id: 'lv20', minLevel: 20, name: 'Skilled', style: 'rank4', icon: 'star' },
  { id: 'lv30', minLevel: 30, name: 'Expert', style: 'rank5', icon: 'graduation-cap' },
  { id: 'lv45', minLevel: 45, name: 'Master', style: 'rank6', icon: 'medal' },
  { id: 'lv60', minLevel: 60, name: 'Legend', style: 'rank7', icon: 'crown' },
];
const BY_ID = Object.fromEntries(TIERS.map((t) => [t.id, t]));
const levelOfExp = (exp) => require('../utils/leveling').getLevelInfo(Number(exp) || 0).level;
/** ขั้นสูงสุดที่เลเวลนี้ได้ */
const tierFor = (level) => TIERS.reduce((best, t) => (level >= t.minLevel ? t : best), TIERS[0]);
/** ทุกขั้นที่ปลดล็อกแล้ว (ต่ำ → สูง) */
const unlocked = (level) => TIERS.filter((t) => level >= t.minLevel);
module.exports = { TIERS, BY_ID, levelOfExp, tierFor, unlocked };
