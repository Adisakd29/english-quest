/*
  IPA Quest 2.0 — ค่ากลาง (ผู้ดูแลปรับ EXP / เพดาน / ผู้ให้บริการประเมินเสียง ได้ผ่าน ipaq_config · มีขอบเขตกันค่าผิด)
  EXP ทั้งหมดผ่านระบบกลาง utils/exp.js (grantOnce = ได้ครั้งเดียวต่อ key → กันฟาร์ม/กันกดซ้ำ)
*/
'use strict';

const EXP = {
  learn: 10,          // เรียนเสียงใหม่ครบขั้น Learn + Articulation (ครั้งเดียวต่อเสียง)
  correctFirst: 5,    // ตอบถูกข้อนี้ครั้งแรก (ครั้งเดียวต่อข้อ · นับรวมเพดานรายวัน)
  pronPass: 10,       // ผ่านการประเมินออกเสียงจริงจากผู้ให้บริการ (ครั้งเดียวต่อคำต่อวัน · ไม่ให้จากการฟังเทียบเอง/จับคู่ข้อความ)
  levelPass: 25,      // ผ่านด่านครั้งแรก (≥ 1 ดาว)
  perfect: 15,        // ได้ 100% ครั้งแรกในด่านนั้น
  chapter: 100,       // ผ่านทุกด่านในบท
  daily: 30,          // Daily Challenge
  weekly: 150,        // Weekly Challenge
  master: 300,        // ผ่านครบ 114 ด่าน (Phonetic Master)
};
const EXP_BOUNDS = { min: 0, max: 1000 };
const DAILY_CAP = 600;            // EXP รายวันจาก "ตอบถูกครั้งแรก + เรียนเสียงใหม่ + ผ่านการประเมินออกเสียง" รวมกัน
const CAP_REASONS = ['ipaq_answer', 'ipaq_learn', 'ipaq_pron'];

const STARS = [{ min: 100, stars: 3 }, { min: 90, stars: 2 }, { min: 80, stars: 1 }];   // < 80% = ต้องทบทวน (0 ดาว)
const PASS_PCT = 80;
const SRS_DAYS = [1, 3, 7, 14, 30];
const DAILY_SIZE = 10;
const WEEKLY_SIZE = 20;
const CHALLENGE_PASS = 60;        // Daily/Weekly นับว่าทำสำเร็จเมื่อได้อย่างน้อย 60%
const RUN_TTL_DAYS = 14;          // รอบที่ค้างนานกว่านี้ถือว่าเลิกเล่น

/* ผู้ให้บริการประเมินการออกเสียง — ค่าเริ่มต้น 'none' (ไม่มีการเรียก API ที่มีค่าใช้จ่าย)
   'azure' ต้องตั้ง AZURE_SPEECH_KEY + AZURE_SPEECH_REGION ใน environment ของเซิร์ฟเวอร์ (ไม่อยู่ในหน้าเว็บ) และผู้ดูแลเปิดเอง */
const ASSESS = { provider: 'none', dailyCalls: 300, monthlyCalls: 5000, perUserDaily: 20, costMicroPerCall: 0 };

module.exports = { EXP, EXP_BOUNDS, DAILY_CAP, CAP_REASONS, STARS, PASS_PCT, SRS_DAYS, DAILY_SIZE, WEEKLY_SIZE, CHALLENGE_PASS, RUN_TTL_DAYS, ASSESS };
