/*
  v1.39.0 ฉายาล้มบอส (ชื่อภาษาอังกฤษ · ได้จากการเล่นจริงในฐานข้อมูลเท่านั้น · แยกจาก Achievement)
  แหล่ง (source) และเงื่อนไข (คำนวณใน services/bossTitles.js):
    path    ผ่าน Boss Challenge ของเส้นทางเรียน (assessments kind 'boss' passed) — ระดับละ 1 ฉายา + ครบทุกระดับ
    frost   ชนะ Frost Giant กิจกรรมคริสต์มาส 2026 (xmas_wins kind 'boss' · วันละครั้ง) — ครบ 1 / 7 / 20 ครั้ง
    ranked  ชนะผู้พิทักษ์ (Guardian) ในด่านเลื่อน League ของ Ranked — 1 / 4 / 8 ตัว (ไม่ซ้ำ) · ชนะ Solari (Apex) = ฉายาพิเศษ
            นับเฉพาะแมตช์ที่จบจริง และไม่ถูกระบบความโปร่งใสตรวจพบ (ranked_integrity_flags)
    raid    ร่วมล้มบอส World Raid ที่ได้สิทธิ์รับรางวัล (ตอบถูกถึงเกณฑ์ minCorrectForReward) — 5 / 20 / 50 ตัว
  rank: ลำดับความหายาก (ใช้เลือกฉายาให้อัตโนมัติเมื่อได้ฉายาล้มบอสครั้งแรก) · ห้ามเปลี่ยน id ที่ปล่อยแล้ว
*/
'use strict';
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const TITLES = [
  ...LEVELS.map((lv, i) => ({ id: `path-${lv.toLowerCase()}`, source: 'path', name: `${lv} Boss Breaker`, style: 'boss', rank: 10 + i, need: { level: lv },
    how: `ผ่าน Boss Challenge ระดับ ${lv} ในเส้นทางเรียน` })),
  { id: 'path-all', source: 'path', name: 'Path Conqueror', style: 'boss', rank: 60, need: { allLevels: true }, how: 'ผ่าน Boss Challenge ครบทุกระดับ (A1–C2)' },
  { id: 'frost-1', source: 'frost', name: 'Frost Breaker', style: 'frost', rank: 12, need: { wins: 1 }, how: 'ชนะ Frost Giant (คริสต์มาส 2026) ครั้งแรก' },
  { id: 'frost-7', source: 'frost', name: 'Frost Giant Hunter', style: 'frost', rank: 30, need: { wins: 7 }, how: 'ชนะ Frost Giant ครบ 7 วัน' },
  { id: 'frost-20', source: 'frost', name: 'Winter Legend', style: 'frost', rank: 55, need: { wins: 20 }, how: 'ชนะ Frost Giant ครบ 20 วัน' },
  { id: 'guardian-1', source: 'ranked', name: 'Guardian Breaker', style: 'boss', rank: 20, need: { guardians: 1 }, how: 'ชนะผู้พิทักษ์ในด่านเลื่อน League ของ Ranked' },
  { id: 'guardian-4', source: 'ranked', name: 'Gatekeeper Slayer', style: 'boss', rank: 40, need: { guardians: 4 }, how: 'ชนะผู้พิทักษ์ Ranked ครบ 4 ตัว (ไม่ซ้ำ)' },
  { id: 'guardian-8', source: 'ranked', name: 'Guardian Conqueror', style: 'boss', rank: 70, need: { guardians: 8 }, how: 'ชนะผู้พิทักษ์ Ranked ครบทั้ง 8 ตัว' },
  { id: 'apex-solari', source: 'ranked', name: 'Sun Challenger', style: 'boss', rank: 80, need: { apex: true }, how: 'ชนะ Solari ในด่านท้าทาย Apex (ราชสีห์แสงเหนือ)' },
  { id: 'raid-5', source: 'raid', name: 'Raid Veteran', style: 'boss', rank: 25, need: { defeats: 5 }, how: 'ร่วมล้มบอส World Raid ครบ 5 ตัว (ได้สิทธิ์รับรางวัล)' },
  { id: 'raid-20', source: 'raid', name: 'Raid Champion', style: 'boss', rank: 50, need: { defeats: 20 }, how: 'ร่วมล้มบอส World Raid ครบ 20 ตัว' },
  { id: 'raid-50', source: 'raid', name: 'Raid Legend', style: 'boss', rank: 75, need: { defeats: 50 }, how: 'ร่วมล้มบอส World Raid ครบ 50 ตัว' },
];
const BY_ID = Object.fromEntries(TITLES.map((t) => [t.id, t]));
const SOURCE_TH = { path: 'Boss Challenge เส้นทางเรียน', frost: 'Frost Giant (คริสต์มาส)', ranked: 'ผู้พิทักษ์ Ranked', raid: 'World Raid' };
module.exports = { TITLES, BY_ID, LEVELS, SOURCE_TH };
