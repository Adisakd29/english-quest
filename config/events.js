/*
  กิจกรรมพิเศษ (Event Configuration) — แก้ช่วงเวลา/ภารกิจ/เกณฑ์/รางวัลที่นี่ที่เดียว
  เวลาทั้งหมดตัดสินด้วยเวลาเซิร์ฟเวอร์ (ไม่ใช้เวลาในเครื่องผู้เล่น)
  endsAt = ไม่รวมเวลานี้ (exclusive): '2026-11-01T00:00:00+07:00' = หมดเขต 31 ต.ค. 2569 เวลา 23:59:59 น. (Asia/Bangkok)
  ตั้งเวลาเริ่มใหม่ได้ด้วย env (เช่นเปิดทดสอบก่อนวันจริง) โดยไม่ต้องแก้โค้ด

  HALLOWEEN ADVENTURE — 4 Chapter + Final Challenge
  - แต่ละ Chapter ปลดล็อกเมื่อทำภารกิจของ Chapter ก่อนหน้าครบ · ตัวนับ "อีก N รอบ/ข้อ" นับตั้งแต่ Chapter นั้นปลดล็อก
  - ความยากมาจากทักษะ: ด่านใช้ระดับภาษาของผู้เล่น (CEFR จากการวัดระดับ) + levelOffset · มีจับเวลา · เกณฑ์ผ่านสูงขึ้นเรื่อย ๆ
    ชนิดโจทย์: halloween (คำศัพท์ธีม) · vocab (อังกฤษ->ไทย) · vocabRev (ไทย->อังกฤษ) · context (เติมคำในประโยค)
               grammar (แกรมม่า) · spell (พิมพ์สะกดคำเอง ไม่มีตัวเลือก)
  - สะสมได้หลายวัน ไม่บังคับเล่นทุกวัน ไม่บังคับชนะ Ranked · บันทึกอัตโนมัติ (คำนวณจากข้อมูลบนเซิร์ฟเวอร์)

  ประมาณเวลาที่ผู้เล่นทั่วไปใช้ (ตรวจสมดุลแล้ว):
    รอบเกม 35 รอบ × ~4 นาที ≈ 2.3 ชม. (คำตอบที่ถูก 230 ข้อ ได้มาระหว่างเล่นรอบเหล่านี้ + ด่านต่าง ๆ)
    ด่าน 15 ด่าน × ~3 นาที (+ลองใหม่บางด่าน) ≈ 1–1.5 ชม.
    รวม ≈ 3.5–4 ชม. กระจายใน 3 สัปดาห์ ≈ 10–15 นาที/วัน — เล่นรวดเดียวไม่ได้เกิน 1 ด่านละ 6 นาที
*/
const env = (k, d) => (process.env[k] && String(process.env[k]).trim() ? String(process.env[k]).trim() : d);

/* ---------- ด่าน (Stage) ---------- */
// mix = จำนวนข้อแต่ละชนิด · pass = ต้องถูกอย่างน้อย · sectionMin = ขั้นต่ำต่อชนิด (ด่านผสมทักษะ) · timeLimitSec = เวลาทั้งด่าน
const STAGES = {
  // Chapter 2 — ระดับปานกลาง (ระดับภาษาของผู้เล่น)
  'c2-1': { chapter: 'c2', name: 'ทุ่งฟักทองกระซิบ', level: 'medium', levelOffset: 0, mix: { halloween: 3, vocab: 3, vocabRev: 2 }, pass: 6, timeLimitSec: 240 },
  'c2-2': { chapter: 'c2', name: 'สะพานรากไม้', level: 'medium', levelOffset: 0, mix: { vocab: 3, vocabRev: 2, context: 3 }, pass: 6, timeLimitSec: 240 },
  'c2-3': { chapter: 'c2', name: 'ต้นไม้ตะเกียง', level: 'medium', levelOffset: 0, mix: { context: 3, grammar: 3, halloween: 2 }, pass: 6, timeLimitSec: 240 },
  // Chapter 3 — ระดับยาก (สูงกว่าระดับผู้เล่น 1 ขั้น)
  'c3-1': { chapter: 'c3', name: 'ห้องโถงกระจกเงา', level: 'hard', levelOffset: 1, mix: { vocab: 4, vocabRev: 3, context: 3 }, pass: 8, timeLimitSec: 300 },
  'c3-2': { chapter: 'c3', name: 'ห้องสมุดร้าง', level: 'hard', levelOffset: 1, mix: { grammar: 5, context: 3, spell: 2 }, pass: 8, timeLimitSec: 300 },
  'c3-3': { chapter: 'c3', name: 'ห้องใต้หลังคา', level: 'hard', levelOffset: 1, mix: { vocabRev: 4, spell: 3, grammar: 3 }, pass: 8, timeLimitSec: 300 },
  // ด่านความแม่นยำ: ห้ามผิดแม้แต่ข้อเดียว ภายใน 2 นาที (เงื่อนไขต่างจากด่านทั่วไป)
  'c3-p': { chapter: 'c3', name: 'นาฬิกาเที่ยงคืน', level: 'precision', levelOffset: 0, mix: { vocab: 3, context: 3, grammar: 2 }, pass: 8, timeLimitSec: 120,
    rule: 'ถูกครบทุกข้อภายใน 2 นาที' },
  // Chapter 4 — ภารกิจพิเศษระดับยาก
  'c4-1': { chapter: 'c4', name: 'ประตูสุสานเงิน', level: 'special', levelOffset: 1, mix: { vocab: 4, context: 3, spell: 3 }, pass: 8, timeLimitSec: 300 },
  'c4-2': { chapter: 'c4', name: 'เถาวัลย์เรืองแสง', level: 'special', levelOffset: 1, mix: { grammar: 5, vocabRev: 3, spell: 2 }, pass: 8, timeLimitSec: 300 },
  'c4-3': { chapter: 'c4', name: 'หอคอยดวงดาว', level: 'special', levelOffset: 1, mix: { context: 4, grammar: 3, vocabRev: 3 }, pass: 8, timeLimitSec: 270 },
  'c4-4': { chapter: 'c4', name: 'บ่อน้ำพระจันทร์', level: 'special', levelOffset: 1, mix: { spell: 4, vocab: 3, context: 3 }, pass: 8, timeLimitSec: 300 },
  // ด่านผสมทักษะ: ต้องผ่านขั้นต่ำทุกหมวด (คำศัพท์ + แกรมม่า + สะกดคำ)
  'c4-m': { chapter: 'c4', name: 'วงเวทผสานพลัง', level: 'combo', levelOffset: 1, mix: { vocab: 4, grammar: 4, spell: 4 }, pass: 9, sectionMin: 3, timeLimitSec: 360,
    rule: 'ถูกรวม 9/12 และได้อย่างน้อย 3 ข้อในทุกหมวด' },
  // Final Challenge — 3 ช่วง ยากขึ้นเรื่อย ๆ ต้องผ่านตามลำดับ
  'f-1': { chapter: 'final', name: 'ประตูปราสาท', level: 'final', levelOffset: 1, mix: { vocab: 4, vocabRev: 3, halloween: 3 }, pass: 8, timeLimitSec: 240 },
  'f-2': { chapter: 'final', name: 'ห้องโถงเวทมนตร์', level: 'final', levelOffset: 1, mix: { grammar: 5, context: 5 }, pass: 9, timeLimitSec: 270 },
  'f-3': { chapter: 'final', name: 'บัลลังก์ราชาฟักทอง', level: 'final', levelOffset: 2, mix: { vocab: 3, context: 3, grammar: 3, spell: 3 }, pass: 10, sectionMin: 2, timeLimitSec: 330,
    rule: 'ถูก 10/12 และทุกหมวดอย่างน้อย 2 ข้อ' },
};

/* ---------- Chapter และภารกิจ ---------- */
// kind: rounds (จบเกม) · correct (ตอบถูก) · goodRounds (จบเกมด้วยความแม่นยำตามเกณฑ์) · stages (ผ่านด่านที่กำหนด)
const CHAPTERS = [
  {
    id: 'c1', no: 1, title: 'คืนแห่งการเริ่มต้น', place: 'หมู่บ้านฟักทอง', art: 'village',
    missions: [
      { id: 'c1.rounds', kind: 'rounds', target: 5, icon: 'play', title: 'เล่นเกมให้จบ 5 รอบ' },
      { id: 'c1.correct', kind: 'correct', target: 30, icon: 'circle-check', title: 'ตอบถูกสะสม 30 ข้อ' },
      { id: 'c1.good', kind: 'goodRounds', target: 3, minAccuracy: 0.7, minAnswers: 5, icon: 'target',
        title: 'ทำคะแนนผ่านเกณฑ์ 3 เกม', desc: 'แม่น 70% ขึ้นไป — นับทั้งการ์ดคำศัพท์ (ทุก 10 ข้อ = 1 เกม), แบบฝึกแกรมม่า, แบบทดสอบ, Ranked และห้องแข่ง' },
    ],
  },
  {
    id: 'c2', no: 2, title: 'ปริศนาแห่งฟักทอง', place: 'ป่าฟักทองลึกลับ', art: 'forest',
    missions: [
      { id: 'c2.rounds', kind: 'rounds', target: 8, icon: 'play', title: 'เล่นเกมให้จบอีก 8 รอบ' },
      { id: 'c2.correct', kind: 'correct', target: 50, icon: 'circle-check', title: 'ตอบถูกสะสมอีก 50 ข้อ' },
      { id: 'c2.stages', kind: 'stages', stages: ['c2-1', 'c2-2', 'c2-3'], target: 3, icon: 'sparkles', title: 'Halloween Challenge ระดับปานกลาง 3 ด่าน' },
    ],
  },
  {
    id: 'c3', no: 3, title: 'คฤหาสน์ผีลึกลับ', place: 'คฤหาสน์ผี', art: 'mansion',
    missions: [
      { id: 'c3.rounds', kind: 'rounds', target: 10, icon: 'play', title: 'เล่นเกมให้จบอีก 10 รอบ' },
      { id: 'c3.correct', kind: 'correct', target: 70, icon: 'circle-check', title: 'ตอบถูกสะสมอีก 70 ข้อ' },
      { id: 'c3.stages', kind: 'stages', stages: ['c3-1', 'c3-2', 'c3-3'], target: 3, icon: 'sparkles', title: 'Halloween Challenge ระดับยาก 3 ด่าน' },
      { id: 'c3.precision', kind: 'stages', stages: ['c3-p'], target: 1, icon: 'timer', title: 'ด่านความแม่นยำ: นาฬิกาเที่ยงคืน', desc: 'ตอบถูกครบทุกข้อภายใน 2 นาที' },
    ],
  },
  {
    id: 'c4', no: 4, title: 'ความลับแห่งคืนฮาโลวีน', place: 'สุสานเวทมนตร์', art: 'graveyard',
    missions: [
      { id: 'c4.rounds', kind: 'rounds', target: 12, icon: 'play', title: 'เล่นเกมให้จบอีก 12 รอบ' },
      { id: 'c4.correct', kind: 'correct', target: 80, icon: 'circle-check', title: 'ตอบถูกสะสมอีก 80 ข้อ' },
      { id: 'c4.stages', kind: 'stages', stages: ['c4-1', 'c4-2', 'c4-3', 'c4-4'], target: 4, icon: 'zap', title: 'ภารกิจพิเศษระดับยาก 4 ด่าน' },
      { id: 'c4.combo', kind: 'stages', stages: ['c4-m'], target: 1, icon: 'combine', title: 'วงเวทผสานพลัง', desc: 'คำศัพท์ + แกรมม่า + สะกดคำ ต้องผ่านทุกหมวด' },
    ],
  },
  {
    id: 'final', no: 5, title: 'ปราสาทราชาฟักทอง', place: 'ปราสาทราชาฟักทอง', art: 'castle', final: true,
    missions: [
      { id: 'final.stages', kind: 'stages', stages: ['f-1', 'f-2', 'f-3'], target: 3, icon: 'crown', title: 'Final Challenge 3 ช่วง', desc: 'ผ่านทุกช่วงตามลำดับ ยากขึ้นเรื่อย ๆ' },
    ],
  },
];

const EVENTS = [
  {
    id: 'halloween-2026',
    // retired: เลิกแสดงในแอป (หน้าแรก/เมนูเล่น/World/คลังธีมของคนที่ไม่มี) — ข้อมูลและของที่ผู้เล่นได้รับยังอยู่ครบ (v1.10.2)
    retired: true,
    name: 'HALLOWEEN NIGHT 2026',
    nameTh: 'การผจญภัยคืนฮาโลวีน',
    startsAt: env('EVENT_HALLOWEEN_2026_START', '2026-10-10T00:00:00+07:00'),
    endsAt: env('EVENT_HALLOWEEN_2026_END', '2026-11-01T00:00:00+07:00'),
    endsLabel: '31 ตุลาคม 2569 เวลา 23:59:59 น.',
    chapters: CHAPTERS,
    stages: STAGES,
    // การ์ดคำศัพท์ 10 ข้อนับเป็น 1 รอบ (การ์ดเล่นในเครื่อง เซิร์ฟเวอร์จึงนับจากคำตอบที่บันทึกจริง)
    vocabAnswersPerRound: 10,
    stageRules: { expiresMinutes: 15, graceSec: 8, dailyAttempts: 60 },
    reward: { type: 'theme', themeId: 'halloween-2026', name: 'Halloween Theme 2026' },
  },
];

/* ---------- HALLOWEEN COSTUME FESTIVAL 2026 (24–31 ต.ค. 2569 · Asia/Bangkok) ----------
   ใช้ระบบกิจกรรมเดิม (ตาราง events · ด่าน/โจทย์ฝั่งเซิร์ฟเวอร์ · /api/events/:id) — kind 'festival'
   1) Daily Login Reward: เข้าแอปแล้วกด "รับรางวัล" วันละครั้ง (วันตามเวลาไทยจากนาฬิกาเซิร์ฟเวอร์) · นับวันที่รับสำเร็จ
      ไม่ต้องต่อเนื่อง · ขาดได้ไม่รีเซ็ต · 8 วันในช่วงกิจกรรม มีรางวัล 7 วัน (ขาดได้ 1 วันก็ยังได้ครบ)
   2) Learning Event Quests: ด่านใช้ระดับภาษาของผู้เล่น (CEFR จากการวัดระดับ) · เควสต์ละ ~4–6 นาที — รางวัลหลักไม่ต้องเรียนนาน
   ของทุกชิ้นเป็นโมเดล 3D จริง สวมได้ · ได้แล้วเป็นของถาวร (อยู่ใน user_inventory เดิม · ไม่หายหลังจบกิจกรรม) */
const FESTIVAL_STAGES = {
  hv: { name: 'Halloween Vocabulary Quest', level: 'cefr', levelOffset: 0, mix: { halloween: 4, vocab: 3, vocabRev: 3 }, pass: 7, timeLimitSec: 300,
    rule: 'ถูกอย่างน้อย 7/10 ภายใน 5 นาที' },
  hg: { name: 'Halloween Grammar Challenge', level: 'cefr', levelOffset: 0, mix: { grammar: 6, context: 2 }, pass: 6, timeLimitSec: 300,
    rule: 'ถูกอย่างน้อย 6/8 ภายใน 5 นาที' },
};
const FESTIVAL = {
  id: 'halloween-costume-2026',
  retired: true,   // เลิกแสดงในแอป (v1.10.2) — ดูหมายเหตุที่ halloween-2026
  kind: 'festival',
  name: 'HALLOWEEN COSTUME FESTIVAL 2026',
  nameTh: 'เทศกาลชุดฮาโลวีน 2569',
  startsAt: env('EVENT_HCF_2026_START', '2026-10-24T00:00:00+07:00'),
  endsAt: env('EVENT_HCF_2026_END', '2026-11-01T00:00:00+07:00'),
  endsLabel: '31 ตุลาคม 2569 เวลา 23:59:59 น.',
  timezone: 'Asia/Bangkok',
  stages: FESTIVAL_STAGES,
  stageRules: { expiresMinutes: 15, graceSec: 8, dailyAttempts: 30 },
  login: [
    { day: 1, title: 'Pumpkin Hat', titleTh: 'หมวกฟักทองฮาโลวีน', items: ['hat_hw26_pumpkin'] },
    { day: 2, title: 'Bat Wings', titleTh: 'ปีกค้างคาว', items: ['back_hw26_batwings'] },
    { day: 3, title: 'Ghost Hoodie', titleTh: 'ฮู้ดดี้ผีน้อย', items: ['top_hw26_ghost_hoodie'] },
    { day: 4, title: 'Witch Hat', titleTh: 'หมวกแม่มด', items: ['hat_hw26_witch'] },
    { day: 5, title: 'Halloween Boots', titleTh: 'บูทฮาโลวีน', items: ['shoes_hw26_boots'] },
    { day: 6, title: 'Pumpkin Backpack', titleTh: 'เป้ฟักทอง', items: ['back_hw26_pumpkin_pack'] },
    { day: 7, title: 'Midnight Halloween Costume Set', titleTh: 'ชุดรัตติกาลฮาโลวีน (3 ชิ้น)', items: ['outer_hw26_midnight', 'bottom_hw26_midnight', 'acc_hw26_moon'] },
  ],
  quests: [
    { id: 'vocab', kind: 'stage', stage: 'hv', target: 1, icon: 'book-open', title: 'Halloween Vocabulary Quest', titleTh: 'เควสต์คำศัพท์ฮาโลวีน',
      desc: 'ผ่านด่านคำศัพท์ฮาโลวีน 1 ครั้ง (10 ข้อ ระดับตามผลวัดระดับของคุณ · ~4 นาที)', reward: { coins: 40, items: ['acc_hw26_candy'] } },
    { id: 'grammar', kind: 'stage', stage: 'hg', target: 1, icon: 'pencil-line', title: 'Halloween Grammar Challenge', titleTh: 'ความท้าทายแกรมม่าฮาโลวีน',
      desc: 'ผ่านด่านแกรมม่า 1 ครั้ง (8 ข้อ ระดับตามผลวัดระดับของคุณ · ~4 นาที)', reward: { coins: 40, items: ['glasses_hw26_bat'] } },
    { id: 'listening', kind: 'toeic', target: 6, icon: 'headphones', title: 'Halloween Listening Mini Challenge', titleTh: 'มินิชาเลนจ์การฟังฮาโลวีน',
      desc: 'ตอบ TOEIC Listening Part 1 ถูก 6 ข้อในช่วงกิจกรรม (เลือกความยากได้ หรือ Adaptive ตามระดับ)', reward: { coins: 40, items: ['bg_hw26_moonlit'] } },
    { id: 'champion', kind: 'quests', target: 3, icon: 'award', title: 'Festival Champion', titleTh: 'แชมป์เทศกาลฮาโลวีน',
      desc: 'ทำเควสต์การเรียนครบทั้ง 3 เควสต์', reward: { coins: 60, badge: 'halloween_festival_2026' } },
  ],
};
EVENTS.push(FESTIVAL);

/* ---------- LOY KRATHONG FESTIVAL 2026 (18–25 พ.ย. 2569 · วันลอยกระทง อ. 24 พ.ย. 2569 · Asia/Bangkok) ----------
   ระบบเดียวกับ Halloween Costume Festival (kind 'festival') — ดู docs/LOY_KRATHONG_2026.md
   เควสต์ใหม่ kind 'graded' = อ่าน/ฟังเรื่องตามระดับ (data/graded) ให้ผ่าน ≥ 60% ในช่วงกิจกรรม · reward.theme = ปลดล็อกธีมแอป */
const LOYKRATHONG_WORDS = require('../data/events/loykrathong2026_words.json');
const LK_STAGES = {
  lv: { name: 'Loy Krathong Vocabulary Quest', level: 'cefr', levelOffset: 0, mix: { theme: 4, vocab: 3, vocabRev: 3 }, pass: 7, timeLimitSec: 300,
    themeWords: LOYKRATHONG_WORDS, rule: 'ถูกอย่างน้อย 7/10 ภายใน 5 นาที' },
};
const LOYKRATHONG = {
  id: 'loykrathong-2026',
  kind: 'festival',
  name: 'LOY KRATHONG FESTIVAL 2026',
  nameTh: 'เทศกาลลอยกระทง 2569',
  startsAt: env('EVENT_LK_2026_START', '2026-11-18T00:00:00+07:00'),
  endsAt: env('EVENT_LK_2026_END', '2026-11-26T00:00:00+07:00'),
  endsLabel: '25 พฤศจิกายน 2569 เวลา 23:59:59 น.',
  timezone: 'Asia/Bangkok',
  stages: LK_STAGES,
  stageRules: { expiresMinutes: 15, graceSec: 8, dailyAttempts: 30 },
  login: [
    { day: 1, title: 'Frangipani Hair Flower', titleTh: 'ดอกลีลาวดีทัดหู', items: ['hat_lk26_frangipani'] },
    { day: 2, title: 'Woven Sandals', titleTh: 'รองเท้าแตะสาน', items: ['shoes_lk26_sandals'] },
    { day: 3, title: 'Indigo Cotton Shirt', titleTh: 'เสื้อคอจีนผ้าฝ้ายย้อมคราม', items: ['top_lk26_indigo'] },
    { day: 4, title: 'Bo Sang Paper Umbrella', titleTh: 'ร่มบ่อสร้าง', items: ['back_lk26_umbrella'] },
    { day: 5, title: 'Pakama Shoulder Cloth', titleTh: 'ผ้าขาวม้าพาดบ่า', items: ['outer_lk26_pakama'] },
    { day: 6, title: 'Jasmine Wrist Garland', titleTh: 'พวงมาลัยข้อมือดอกมะลิ', items: ['acc_lk26_jasmine'] },
    { day: 7, title: 'Full-Moon Night Set', titleTh: 'ชุดคืนเพ็ญเดือนสิบสอง (3 ชิ้น)', items: ['top_lk26_silk', 'bottom_lk26_chongkraben', 'fx_lk26_krathong'] },
  ],
  quests: [
    { id: 'vocab', kind: 'stage', stage: 'lv', target: 1, icon: 'book-open', title: 'Loy Krathong Vocabulary Quest', titleTh: 'เควสต์คำศัพท์ลอยกระทง',
      desc: 'ผ่านด่านคำศัพท์ลอยกระทง 1 ครั้ง (10 ข้อ ระดับตามผลวัดระดับของคุณ · ~4 นาที)', reward: { coins: 40, items: ['acc_lk26_lotus'] } },
    { id: 'reading', kind: 'graded', text: 'A2-07', mode: 'reading', target: 1, icon: 'book-open', title: 'Read the Story', titleTh: 'อ่านเรื่องลอยกระทง',
      desc: 'อ่านเรื่อง "A Krathong for the River" แล้วตอบถูก 60% ขึ้นไป (4 ข้อ · ~5 นาที)', reward: { coins: 40, items: ['bg_lk26_river'] } },
    { id: 'listening', kind: 'graded', text: 'A2-07', mode: 'listening', target: 1, icon: 'headphones', title: 'Listen to the Story', titleTh: 'ฟังเรื่องลอยกระทง',
      desc: 'ฟังเรื่องเดียวกันในโหมดฟัง (ไม่เห็นตัวหนังสือ) แล้วตอบถูก 60% ขึ้นไป', reward: { coins: 40, theme: 'loykrathong-2026' } },
    { id: 'champion', kind: 'quests', target: 3, icon: 'award', title: 'Festival Champion', titleTh: 'แชมป์เทศกาลลอยกระทง',
      desc: 'ทำเควสต์การเรียนครบทั้ง 3 เควสต์', reward: { coins: 60, badge: 'loykrathong_festival_2026' } },
  ],
};
EVENTS.push(LOYKRATHONG);

/* ---------- LOY KRATHONG RIVER JOURNEY 2026 — ตะลุยด่านลอยกระทง (2–24 พ.ย. 2569 · Asia/Bangkok) ----------
   ระบบผจญภัยเดียวกับ HALLOWEEN NIGHT (kind adventure: ภารกิจนับรอบเกม/ข้อที่ถูก/ด่าน · ปลดล็อกบทตามลำดับ)
   ต่างกันที่รางวัล: รับได้ "ทุกบท" (Coin + ของ 3D ใหม่ 1 ชิ้น) · Final ได้เอฟเฟกต์หิ่งห้อย + ป้าย Achievement
   โจทย์คำศัพท์ธีมใช้คำลอยกระทง 40 คำ (kind 'theme') · ไม่มีเนื้อหาพิธีกรรมทางศาสนา/โคมลอย/ดอกไม้ไฟ
   เวลาที่ผู้เล่นทั่วไปใช้ ≈ เท่าฮาโลวีน (≈ 3.5–4 ชม. ใน 23 วัน ≈ 10–15 นาที/วัน) · ของทุกชิ้นตกแต่งเท่านั้น */
const LKW = { themeWords: LOYKRATHONG_WORDS };
const LK_ADV_STAGES = {
  // บท 2 — ระดับของผู้เล่น
  'l2-1': { chapter: 'l2', name: 'แผงดอกบัวริมคลอง', level: 'medium', levelOffset: 0, mix: { theme: 3, vocab: 3, vocabRev: 2 }, pass: 6, timeLimitSec: 240, ...LKW },
  'l2-2': { chapter: 'l2', name: 'สะพานไม้ไผ่', level: 'medium', levelOffset: 0, mix: { vocab: 3, vocabRev: 2, context: 3 }, pass: 6, timeLimitSec: 240, ...LKW },
  'l2-3': { chapter: 'l2', name: 'ร้านพับใบตอง', level: 'medium', levelOffset: 0, mix: { context: 3, grammar: 3, theme: 2 }, pass: 6, timeLimitSec: 240, ...LKW },
  // บท 3 — สูงกว่าระดับผู้เล่น 1 ขั้น
  'l3-1': { chapter: 'l3', name: 'ซุ้มโคมไฟกระดาษ', level: 'hard', levelOffset: 1, mix: { vocab: 4, vocabRev: 3, context: 3 }, pass: 8, timeLimitSec: 300, ...LKW },
  'l3-2': { chapter: 'l3', name: 'เรือนไทยริมน้ำ', level: 'hard', levelOffset: 1, mix: { grammar: 5, context: 3, spell: 2 }, pass: 8, timeLimitSec: 300, ...LKW },
  'l3-3': { chapter: 'l3', name: 'ร้านขนมไทย', level: 'hard', levelOffset: 1, mix: { vocabRev: 4, spell: 3, grammar: 3 }, pass: 8, timeLimitSec: 300, ...LKW },
  'l3-p': { chapter: 'l3', name: 'จังหวะกลองยาว', level: 'precision', levelOffset: 0, mix: { vocab: 3, context: 3, grammar: 2 }, pass: 8, timeLimitSec: 120,
    rule: 'ถูกครบทุกข้อภายใน 2 นาที', ...LKW },
  // บท 4 — ภารกิจพิเศษ
  'l4-1': { chapter: 'l4', name: 'ท่าน้ำศาลาไม้', level: 'special', levelOffset: 1, mix: { vocab: 4, context: 3, spell: 3 }, pass: 8, timeLimitSec: 300, ...LKW },
  'l4-2': { chapter: 'l4', name: 'บึงบัวหลวง', level: 'special', levelOffset: 1, mix: { grammar: 5, vocabRev: 3, spell: 2 }, pass: 8, timeLimitSec: 300, ...LKW },
  'l4-3': { chapter: 'l4', name: 'หิ่งห้อยริมตลิ่ง', level: 'special', levelOffset: 1, mix: { context: 4, grammar: 3, vocabRev: 3 }, pass: 8, timeLimitSec: 270, ...LKW },
  'l4-4': { chapter: 'l4', name: 'เรือพายกลางคลอง', level: 'special', levelOffset: 1, mix: { spell: 4, vocab: 3, context: 3 }, pass: 8, timeLimitSec: 300, ...LKW },
  'l4-m': { chapter: 'l4', name: 'สามสายน้ำบรรจบ', level: 'combo', levelOffset: 1, mix: { vocab: 4, grammar: 4, spell: 4 }, pass: 9, sectionMin: 3, timeLimitSec: 360,
    rule: 'ถูกรวม 9/12 และได้อย่างน้อย 3 ข้อในทุกหมวด', ...LKW },
  // Final — 3 ช่วง ยากขึ้นเรื่อย ๆ
  'lf-1': { chapter: 'lfinal', name: 'ท่าน้ำแสงเทียน', level: 'final', levelOffset: 1, mix: { vocab: 4, vocabRev: 3, theme: 3 }, pass: 8, timeLimitSec: 240, ...LKW },
  'lf-2': { chapter: 'lfinal', name: 'กลางแม่น้ำคืนเพ็ญ', level: 'final', levelOffset: 1, mix: { grammar: 5, context: 5 }, pass: 9, timeLimitSec: 270, ...LKW },
  'lf-3': { chapter: 'lfinal', name: 'ใต้จันทร์เต็มดวง', level: 'final', levelOffset: 2, mix: { vocab: 3, context: 3, grammar: 3, spell: 3 }, pass: 10, sectionMin: 2, timeLimitSec: 330,
    rule: 'ถูก 10/12 และทุกหมวดอย่างน้อย 2 ข้อ', ...LKW },
};
const LK_CHAPTERS = [
  { id: 'l1', no: 1, title: 'เตรียมตัวไปลอยกระทง', place: 'หมู่บ้านริมคลอง', art: 'lk-village',
    reward: { coins: 30, items: ['hat_lk26_ngob'] },
    missions: [
      { id: 'l1.rounds', kind: 'rounds', target: 5, icon: 'play', title: 'เล่นเกมให้จบ 5 รอบ' },
      { id: 'l1.correct', kind: 'correct', target: 30, icon: 'circle-check', title: 'ตอบถูกสะสม 30 ข้อ' },
      { id: 'l1.good', kind: 'goodRounds', target: 3, minAccuracy: 0.7, minAnswers: 5, icon: 'target',
        title: 'ทำคะแนนผ่านเกณฑ์ 3 เกม', desc: 'แม่น 70% ขึ้นไป — นับทั้งการ์ดคำศัพท์ (ทุก 10 ข้อ = 1 เกม), แบบฝึก, แข่ง และ Ranked' },
    ] },
  { id: 'l2', no: 2, title: 'ตลาดดอกไม้ริมคลอง', place: 'ตลาดน้ำ', art: 'lk-market',
    reward: { coins: 40, items: ['back_lk26_basket'] },
    missions: [
      { id: 'l2.rounds', kind: 'rounds', target: 8, icon: 'play', title: 'เล่นเกมให้จบอีก 8 รอบ' },
      { id: 'l2.correct', kind: 'correct', target: 50, icon: 'circle-check', title: 'ตอบถูกสะสมอีก 50 ข้อ' },
      { id: 'l2.stages', kind: 'stages', stages: ['l2-1', 'l2-2', 'l2-3'], target: 3, icon: 'sparkles', title: 'ด่านลอยกระทงระดับปานกลาง 3 ด่าน' },
    ] },
  { id: 'l3', no: 3, title: 'ลานโคมไฟริมน้ำ', place: 'ลานโคมไฟ', art: 'lk-lanterns',
    reward: { coins: 50, items: ['top_lk26_lotus'] },
    missions: [
      { id: 'l3.rounds', kind: 'rounds', target: 10, icon: 'play', title: 'เล่นเกมให้จบอีก 10 รอบ' },
      { id: 'l3.correct', kind: 'correct', target: 70, icon: 'circle-check', title: 'ตอบถูกสะสมอีก 70 ข้อ' },
      { id: 'l3.stages', kind: 'stages', stages: ['l3-1', 'l3-2', 'l3-3'], target: 3, icon: 'sparkles', title: 'ด่านลอยกระทงระดับยาก 3 ด่าน' },
      { id: 'l3.precision', kind: 'stages', stages: ['l3-p'], target: 1, icon: 'timer', title: 'ด่านความแม่นยำ: จังหวะกลองยาว', desc: 'ตอบถูกครบทุกข้อภายใน 2 นาที' },
    ] },
  { id: 'l4', no: 4, title: 'สายน้ำแห่งดอกบัว', place: 'บึงบัว', art: 'lk-lotus',
    reward: { coins: 60, items: ['outer_lk26_sabai'] },
    missions: [
      { id: 'l4.rounds', kind: 'rounds', target: 12, icon: 'play', title: 'เล่นเกมให้จบอีก 12 รอบ' },
      { id: 'l4.correct', kind: 'correct', target: 80, icon: 'circle-check', title: 'ตอบถูกสะสมอีก 80 ข้อ' },
      { id: 'l4.stages', kind: 'stages', stages: ['l4-1', 'l4-2', 'l4-3', 'l4-4'], target: 4, icon: 'zap', title: 'ภารกิจพิเศษระดับยาก 4 ด่าน' },
      { id: 'l4.combo', kind: 'stages', stages: ['l4-m'], target: 1, icon: 'combine', title: 'สามสายน้ำบรรจบ', desc: 'คำศัพท์ + แกรมม่า + สะกดคำ ต้องผ่านขั้นต่ำทุกหมวด' },
    ] },
  { id: 'lfinal', no: 5, title: 'คืนเพ็ญเดือนสิบสอง', place: 'แม่น้ำคืนเพ็ญ', art: 'lk-river', final: true,
    reward: { coins: 100, items: ['fx_lk26_fireflies'], badge: 'loykrathong_adventure_2026' },
    missions: [
      { id: 'lfinal.stages', kind: 'stages', stages: ['lf-1', 'lf-2', 'lf-3'], target: 3, icon: 'crown', title: 'Final Challenge 3 ช่วง', desc: 'ผ่านทุกช่วงตามลำดับ ยากขึ้นเรื่อย ๆ' },
    ] },
];
const LK_ADVENTURE = {
  id: 'loykrathong-adventure-2026',
  name: 'LOY KRATHONG RIVER JOURNEY 2026',
  nameTh: 'ตะลุยด่านลอยกระทง 2569',
  startsAt: env('EVENT_LKADV_2026_START', '2026-11-02T00:00:00+07:00'),
  endsAt: env('EVENT_LKADV_2026_END', '2026-11-25T00:00:00+07:00'),
  endsLabel: '24 พฤศจิกายน 2569 (วันลอยกระทง) เวลา 23:59:59 น.',
  chapters: LK_CHAPTERS,
  stages: LK_ADV_STAGES,
  vocabAnswersPerRound: 10,
  stageRules: { expiresMinutes: 15, graceSec: 8, dailyAttempts: 60 },
  // รางวัลรายบท (chapter.reward) — ไม่มีรางวัลรวมแบบธีม
  reward: { type: 'chapters' },
};
EVENTS.push(LK_ADVENTURE);

// ธีมพิเศษที่ต้องปลดล็อก (ธีมทั่วไป system/light/dark/cute ใช้ได้ทุกคน)
const PREMIUM_THEMES = {
  'halloween-2026': { id: 'halloween-2026', css: 'halloween', name: 'ฮาโลวีน 2569', source: 'halloween-2026', unlockTh: 'รางวัลจากกิจกรรม HALLOWEEN NIGHT 2026' },
  // ของขวัญถึงแรงค์สูงสุด "ราชสีห์แสงเหนือ" (โหมดคำศัพท์หรือแกรมม่าก็ได้) — services/ranked/matchService.js
  astronomy: { id: 'astronomy', css: 'astronomy', name: 'ดาราศาสตร์', source: 'ranked:aurora-lion', unlockTh: 'ไปถึงแรงค์สูงสุด ราชสีห์แสงเหนือ ใน Ranked (โหมดใดก็ได้)' },
  'christmas-2026': { id: 'christmas-2026', css: 'christmas', name: 'คริสต์มาส 2569', source: 'christmas-2026', unlockTh: 'รางวัลกิจกรรม Christmas Magic Words: พิมพ์คำอวยพรที่มีคำว่า "Merry Christmas" ในแชทโลกช่วงคริสต์มาส 2569' },   // v1.33.0
  'loykrathong-2026': { id: 'loykrathong-2026', css: 'loykrathong', name: 'ลอยกระทง 2569', source: 'loykrathong-2026', unlockTh: 'รางวัลเควสต์ "ฟังเรื่องลอยกระทง" ในเทศกาลลอยกระทง 2569 (18–25 พ.ย. 2569)' },
};
const FREE_THEMES = ['system', 'light', 'dark', 'cute'];

// คำศัพท์ธีมฮาโลวีน (เหมาะทุกวัย)
const HALLOWEEN_WORDS = [
  ['pumpkin', 'ฟักทอง'], ['ghost', 'ผี'], ['bat', 'ค้างคาว'], ['moon', 'ดวงจันทร์'], ['castle', 'ปราสาท'],
  ['witch', 'แม่มด'], ['costume', 'ชุดแต่งกาย'], ['candle', 'เทียน'], ['spider', 'แมงมุม'], ['owl', 'นกฮูก'],
  ['candy', 'ลูกอม'], ['night', 'กลางคืน'], ['star', 'ดาว'], ['mask', 'หน้ากาก'], ['broom', 'ไม้กวาด'],
  ['dark', 'มืด'], ['magic', 'เวทมนตร์'], ['skeleton', 'โครงกระดูก'], ['lantern', 'โคมไฟ'], ['cat', 'แมว'],
  ['cauldron', 'หม้อต้มยา'], ['potion', 'ยาวิเศษ'], ['spell', 'คาถา'], ['wizard', 'พ่อมด'], ['fog', 'หมอก'],
  ['haunted', 'ผีสิง'], ['grave', 'หลุมศพ'], ['web', 'ใยแมงมุม'], ['scary', 'น่ากลัว'], ['shadow', 'เงา'],
  ['crown', 'มงกุฎ'], ['king', 'กษัตริย์'], ['forest', 'ป่า'], ['tower', 'หอคอย'], ['secret', 'ความลับ'],
  ['treat', 'ขนม'], ['trick', 'กลอุบาย'], ['scream', 'กรีดร้อง'], ['midnight', 'เที่ยงคืน'], ['wand', 'ไม้กายสิทธิ์'],
];

const EVENT_BY_ID = Object.fromEntries(EVENTS.map((e) => [e.id, e]));
module.exports = { EVENTS, EVENT_BY_ID, PREMIUM_THEMES, FREE_THEMES, HALLOWEEN_WORDS, LOYKRATHONG_WORDS, CHAPTERS, STAGES, FESTIVAL, LOYKRATHONG, LK_ADVENTURE, LK_CHAPTERS, LK_ADV_STAGES };
