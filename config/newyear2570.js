/*
  v1.43.0 New Year Festival 2570 — "A New Chapter" (event new-year-2570) · ค่ากลางที่เดียว (รางวัล/เควสต์อ่านจากไฟล์นี้ฝั่งเซิร์ฟเวอร์เท่านั้น)
  เวลา: Asia/Bangkok · เริ่ม 30 ธ.ค. 2569 00:00 · วันปีใหม่ 1 ม.ค. 2570 · จบ 10 ม.ค. 2570 23:59 · รับรางวัลค้างได้ถึง 17 ม.ค. 2570 23:59
  ผู้ดูแลแก้วันเวลา / เปิด-ปิด Feature Flag / ค่ารางวัลได้จากหน้า Event Hub (ตาราง season_settings · season_key = 'newyear2570') โดยไม่ต้อง deploy
  — ค่าในไฟล์นี้คือ "ค่าเริ่มต้น" เมื่อยังไม่มีแถวในฐานข้อมูล

  หลักการ:
    - ทุกรางวัลผูกกับการเรียนจริง (นับจาก answer_events / exp_log ฝั่งเซิร์ฟเวอร์) ยกเว้นของขวัญต้อนรับ/ของขวัญวันปีใหม่ (ครั้งเดียวต่อบัญชี)
    - ไม่บังคับต่อเนื่อง (no streak) · ขาดวันได้ ไม่ลงโทษ · ของขวัญวันปีใหม่ไม่ต้องออนไลน์ตอนเที่ยงคืน (รับได้ตั้งแต่ 1 ม.ค. จนจบช่วงรับรางวัล)
    - ไม่มีการสุ่มรางวัล (ผู้ใช้มีเด็ก) — "กล่องของขวัญ" ระบุของที่ได้ชัดเจนก่อนกดรับ
    - ฟีเจอร์ P1 ยังไม่มีระบบจริง → flag ปิดและเปิดไม่ได้ (adminUpdate ปฏิเสธ) · Hub แสดงเป็น "เร็ว ๆ นี้" (ไม่มีปุ่มหลอก)
*/
const EVENT_ID = 'new-year-2570';
const SEASON_KEY = 'newyear2570';

const DEFAULTS = {
  startsAt: '2026-12-30T00:00:00+07:00',
  endsAt: '2027-01-11T00:00:00+07:00',          // จบ 10 ม.ค. 23:59:59
  claimUntil: '2027-01-18T00:00:00+07:00',      // รับรางวัลที่ทำครบแล้วได้ถึง 17 ม.ค. 23:59:59
  celebrationAt: '2027-01-01T00:00:00+07:00',   // นับถอยหลัง + ของขวัญวันปีใหม่เปิดรับตั้งแต่เวลานี้
  flags: {
    ny_hub: true, ny_theme: true, ny_snow: true, ny_fireworks: true,
    ny_checkin: true, ny_quests: true, ny_rewards: true, ny_newyear_gift: true,
    // P1 ที่มีระบบจริงแล้ว (v1.43.0 รอบ 2)
    ny_resolution: true, ny_wish_tree: true, ny_server_goal: true, ny_letter: true, ny_vocab_hunt: true, ny_story: true, ny_raid_chronos: true, ny_collection: true,
    ny_avatar_items: true,
    ny_music: true,   // v1.43.0 เพลงปีใหม่ทั้งแอป (แทนเพลงลอยกระทงเดิม)   // v1.43.0 รอบ 5 ชุด Avatar 3D ปีใหม่ (รางวัลกิจกรรม)
  },
  rewards: { checkinCoins: 10, checkinExp: 15, starterCoins: 30, giftCoins: 100 },
};
const FLAG_KEYS = Object.keys(DEFAULTS.flags);
const P1_FLAGS = [];   // ทุกส่วนมีระบบจริงแล้ว (v1.43.0 รอบ 4)   // ยังไม่พร้อม = ล็อกปิด
const REWARD_KEYS = Object.keys(DEFAULTS.rewards);

// เช็กอินรายวัน: ตอบถูกอย่างน้อย N ข้อในวันนั้นก่อน (ไม่ใช่ปุ่มกดรับฟรี)
const CHECKIN_MIN_CORRECT = 5;

/*
  เควสต์รายวัน — วัดจากการเรียนจริงของ "วันนี้" (เวลาไทย) · เลือกวันละ 3 ข้อ (คงที่ทั้งวันจากวันที่ ทุกคนเห็นชุดเดียวกัน) + โบนัสทำครบ
  metric: correct (ตอบถูกในทักษะที่กำหนด) · answered (ตอบทั้งหมด) · accuracy (ตอบ ≥ min ข้อ และถูก ≥ pct%) · exp (มี EXP จากเหตุผลที่กำหนด)
*/
const QUEST_POOL = [
  { id: 'nyVocab10', titleTh: 'ทบทวนคำศัพท์ให้ถูก 10 คำ', titleEn: 'Learn 10 words today', metric: 'correct', skills: ['vocab'], target: 10, coins: 10, exp: 20, go: '#/vocab', icon: 'book-open' },
  { id: 'nyGrammar6', titleTh: 'ตอบแกรมม่าถูก 6 ข้อ', titleEn: 'Grammar time: 6 correct answers', metric: 'correct', skills: ['grammar'], target: 6, coins: 10, exp: 20, go: '#/grammar', icon: 'languages' },
  { id: 'nyListen5', titleTh: 'ฝึกฟังให้ถูก 5 ข้อ', titleEn: 'Listening to the future: 5 correct answers', metric: 'correct', skills: ['listening'], target: 5, coins: 15, exp: 25, go: '#/toeic', icon: 'headphones' },
  { id: 'nyRead5', titleTh: 'อ่านแล้วตอบถูก 5 ข้อ', titleEn: 'Read a new chapter: 5 correct answers', metric: 'correct', skills: ['reading'], target: 5, coins: 15, exp: 25, go: '#/graded', icon: 'book' },
  { id: 'nyAnswer20', titleTh: 'ฝึกครบ 20 ข้อ (บทเรียนไหนก็ได้)', titleEn: 'Practise 20 questions', metric: 'answered', skills: null, target: 20, coins: 10, exp: 20, go: '#/learn', icon: 'target' },
  { id: 'nyAccuracy80', titleTh: 'ตอบ 15 ข้อขึ้นไป แม่นยำ 80% ขึ้นไป', titleEn: 'Answer 15+ questions with 80%+ accuracy', metric: 'accuracy', skills: null, min: 15, pct: 80, target: 1, coins: 15, exp: 30, go: '#/learn', icon: 'target' },
  { id: 'nySpeak1', titleTh: 'ฝึกพูด/ออกเสียงให้ได้ EXP วันนี้', titleEn: 'Say it out loud: one speaking practice', metric: 'exp', reasons: ['speaking'], target: 1, coins: 15, exp: 20, go: '#/speak', icon: 'mic' },
];
const DAILY_QUESTS = 3;
const BONUS = { id: 'nyAllClear', titleTh: 'ทำเควสต์วันนี้ครบทั้ง 3 ข้อ', titleEn: 'Clear all of today\'s quests', coins: 15, exp: 20, icon: 'gift' };

// ของขวัญต้อนรับ (ครั้งเดียวต่อบัญชี): Coin + กรอบโปรไฟล์ Midnight 2570 (ของจริง · ใช้ได้ทุกจุดที่รองรับกรอบเดิม)
const STARTER = { frame: 'pf_ny70_midnight' };
// ของขวัญวันปีใหม่ (ครั้งเดียวต่อบัญชี · ตั้งแต่ 1 ม.ค. 00:00 จนจบช่วงรับรางวัล — ไม่ต้องออนไลน์ตอนเที่ยงคืน): Coin + ฉายา New Beginning
const NEWYEAR_GIFT = { title: 'tt_ny70_newbeginning' };

// รายการในหน้า Hub ที่ยังไม่มีระบบจริง (แสดงเป็น "เร็ว ๆ นี้" ตาม flag · ไม่มีปุ่มกด)
const COMING_SOON = [
];

/* ---------------- My English Resolution (B4) ----------------
   เลือก 1 เป้าหมาย · นับ "วันที่ทำได้" ตลอดช่วงกิจกรรม (ไม่ต้องติดกัน · ขาดได้ไม่ลงโทษ) ตามเป้าหมายปัจจุบัน · เปลี่ยนเป้าได้วันละครั้ง
   minutes = จำนวน "นาทีที่มีการตอบคำถามจริง" ในวันนั้น (นับจาก answer_events · ไม่ใช่เวลาเปิดหน้าจอทิ้งไว้) */
const RESOLUTIONS = [
  { id: 'words10', titleEn: 'Learn 10 Words Daily', titleTh: 'เรียนคำศัพท์ให้ถูกวันละ 10 คำ', metric: 'correct', skills: ['vocab', 'collocation', 'phrasal'], target: 10, go: '#/vocab', icon: 'book-open' },
  { id: 'grammar', titleEn: 'Practice Grammar', titleTh: 'ตอบแกรมม่าให้ถูกวันละ 8 ข้อ', metric: 'correct', skills: ['grammar'], target: 8, go: '#/grammar', icon: 'languages' },
  { id: 'listening', titleEn: 'Improve Listening', titleTh: 'ฝึกฟังให้ถูกวันละ 5 ข้อ', metric: 'correct', skills: ['listening'], target: 5, go: '#/toeic', icon: 'headphones' },
  { id: 'reading', titleEn: 'Read English Stories', titleTh: 'อ่านแล้วตอบถูกวันละ 5 ข้อ', metric: 'correct', skills: ['reading'], target: 5, go: '#/graded', icon: 'book' },
  { id: 'minutes10', titleEn: 'Study for 10 Minutes', titleTh: 'ฝึกจริงวันละ 10 นาที (นาทีที่มีการตอบคำถาม)', metric: 'minutes', target: 10, go: '#/learn', icon: 'clock' },
];
const RES_MILESTONES = [
  { id: 'res1', days: 1, coins: 15, exp: 20 }, { id: 'res3', days: 3, coins: 30, exp: 30 },
  { id: 'res5', days: 5, coins: 45, exp: 40 }, { id: 'res7', days: 7, coins: 70, exp: 60 },
];

/* ---------------- Wishing Star Tree (B7) — คำอวยพรจากรายการที่กำหนดเท่านั้น (ไม่มีข้อความอิสระ) · วันละ 1 ดวง ---------------- */
const WISHES = [
  { id: 1, en: 'Wishing you a wonderful year!', th: 'ขอให้เป็นปีที่ยอดเยี่ยม' },
  { id: 2, en: 'May your dreams come true!', th: 'ขอให้ความฝันเป็นจริง' },
  { id: 3, en: 'Keep learning and growing!', th: 'เรียนรู้และเติบโตต่อไปนะ' },
  { id: 4, en: 'Every day is a new beginning!', th: 'ทุกวันคือการเริ่มต้นใหม่' },
  { id: 5, en: 'Happy New Year, everyone!', th: 'สวัสดีปีใหม่ทุกคน' },
  { id: 6, en: 'Stay healthy and happy!', th: 'ขอให้สุขภาพแข็งแรงและมีความสุข' },
  { id: 7, en: 'Believe in yourself!', th: 'เชื่อมั่นในตัวเองนะ' },
  { id: 8, en: "Let's practise English together!", th: 'มาฝึกภาษาอังกฤษด้วยกันนะ' },
];
const WISH_REWARD = { coins: 5, needCorrect: 1 };   // วันละครั้ง · ต้องตอบถูกอย่างน้อย 1 ข้อวันนั้น (กันบัญชีเปล่าฟาร์ม)
const TREE_STAGES = [50, 200, 500, 1000];          // ต้นไม้สว่างขึ้นตามจำนวนดาวจริงทั้งเซิร์ฟเวอร์ (ตกแต่งเท่านั้น)

/* ---------------- Server Learning Goal (B9) ----------------
   นับคำตอบที่ถูกจริงของทุกคนในช่วงกิจกรรม (answer_events) · เป้าปรับตามผู้เล่นที่ Active จริง (ตอบคำถามใน 7 วันก่อนคำนวณ)
   คำนวณครั้งแรกแล้วบันทึกไว้ (ไม่เลื่อนไปมา) · ผู้ดูแลแก้ได้ · รับรางวัลได้ถ้าเคยตอบถูกอย่างน้อย 1 ข้อในช่วงกิจกรรม */
const GOAL_BASE = [1000, 3000, 5000, 10000];
const GOAL_REF_ACTIVE = 30;                         // เป้าพื้นฐานออกแบบสำหรับผู้เล่น Active ~30 คน
const GOAL_REWARDS = [{ coins: 20, exp: 20 }, { coins: 30, exp: 30 }, { coins: 40, exp: 40 }, { coins: 60, exp: 60 }];

/* ---------------- Letter to Future Me (B8) — ส่วนตัวเสมอ · แม่แบบ + คำศัพท์ช่วยเขียนตาม CEFR ---------------- */
const LETTER = { maxChars: 2000, rewardMinWords: 20, rewardCoins: 20, rewardExp: 20 };
const LETTER_TEMPLATES = {
  A1: { starter: 'Dear Future Me,\nToday is ... . I am ... years old. I like ... .\nThis year, I want to learn ... .\nI will practise English every ... .\nSee you soon!\nMe',
    words: ['happy', 'learn', 'practise', 'every day', 'family', 'friend', 'school', 'want to', 'like', 'new'] },
  A2: { starter: 'Dear Future Me,\nIt is New Year 2570. Right now, I am ... .\nLast year, I learned ... .\nThis year, I am going to ... because ... .\nI hope you are ... .\nLove,\nMe',
    words: ['last year', 'going to', 'because', 'hope', 'improve', 'goal', 'try', 'better', 'remember', 'proud'] },
  B1: { starter: 'Dear Future Me,\nAs I write this, I am thinking about ... .\nOne thing I am proud of from last year is ... .\nThis year, I would like to ... , so I plan to ... .\nIf things get difficult, remember that ... .\nBest wishes,\nMe',
    words: ['achieve', 'confident', 'challenge', 'plan to', 'would like to', 'experience', 'motivated', 'habit', 'progress', 'look forward to'] },
  B2: { starter: 'Dear Future Me,\nLooking back on the past year, I have realised that ... .\nMy main goal for 2570 is to ... , which means I will need to ... .\nBy the time you read this, I hope you will have ... .\nWhatever happens, keep in mind that ... .\nWarm regards,\nMe',
    words: ['realise', 'commit to', 'consistent', 'by the time', 'will have', 'overcome', 'perspective', 'priority', 'resilient', 'keep in mind'] },
  C1: { starter: 'Dear Future Me,\nIt is the first chapter of 2570, and I find myself reflecting on ... .\nAlthough last year was ... , it taught me that ... .\nThis year, I intend to ... ; to make this happen, I will ... .\nShould you ever doubt yourself, remember that ... .\nWith hope and determination,\nMe',
    words: ['reflect on', 'intend to', 'aspire', 'whereas', 'nevertheless', 'cultivate', 'milestone', 'genuinely', 'embrace', 'in hindsight'] },
};

/* ---------------- New Year Collection 2570 (B10) — ของจริงทุกชิ้น (มีภาพ/ใช้งานได้ในระบบเดิม) ---------------- */
const COLLECTION = [
  { id: 'pf_ny70_midnight', kind: 'pframe', nameEn: 'Midnight 2570 Frame', how: 'ของขวัญต้อนรับใน Event Hub' },
  { id: 'tt_ny70_newbeginning', kind: 'title', nameEn: 'New Beginning Title', how: 'ของขวัญวันปีใหม่ (ตั้งแต่ 1 ม.ค.)' },
  { id: 'pb_ny70_fireworks', kind: 'pbg', nameEn: 'New Year Fireworks Background', how: 'อ่าน New Year Story ครบ 5 ตอน' },
  { id: 'tt_ny70_starlight', kind: 'title', nameEn: 'Starlight Learner Title', how: 'My English Resolution ทำได้ครบ 7 วัน' },
  { id: 'cf_ny70_gold', kind: 'cframe', nameEn: 'Midnight Gold Chat Frame', how: 'Vocabulary Hunt หาครบ 5 วัน', claim: 'hunt5', huntDays: 5 },
  { id: 'pf_ny70_chronos', kind: 'pframe', nameEn: 'Chronos Frame', how: 'ร่วมล้มบอส Chronos ใน World Raid' },
];
const GOLDEN_BADGE = 'ny70_golden_clock';

/* ---------------- ชุด Avatar 3D ปีใหม่ (v1.43.0 รอบ 5) — รางวัลกิจกรรม ซื้อไม่ได้ · ได้แล้วเป็นของถาวร (user_inventory)
   ไม่นับรวมใน COLLECTION 6 ชิ้นเดิม (เงื่อนไขตรา Golden Clock ไม่เปลี่ยน) · นับจากข้อมูลจริงในช่วงกิจกรรม ไม่ต้องติดกัน */
const AVATAR_REWARDS = [
  { id: 'hat_ny70_fox_party', claim: 'av_foxhat', slot: 'hat', nameEn: 'Fox Party Hat', nameTh: 'หมวกปาร์ตี้หูจิ้งจอก', how: 'เช็กอินปีใหม่ครบ 5 วัน', metric: 'checkin', target: 5 },
  { id: 'top_ny70_new_dawn', claim: 'av_dawn', slot: 'top', nameEn: 'New Dawn Sweater', nameTh: 'สเวตเตอร์รุ่งอรุณปีใหม่', how: 'ทำเควสต์ประจำวันครบทั้ง 3 ข้อ 5 วัน', metric: 'allclear', target: 5 },
];   // ครบ 6 ชิ้น → ตรา Golden Clock 2570

module.exports = { COLLECTION, GOLDEN_BADGE, AVATAR_REWARDS, RESOLUTIONS, RES_MILESTONES, WISHES, WISH_REWARD, TREE_STAGES, GOAL_BASE, GOAL_REF_ACTIVE, GOAL_REWARDS, LETTER, LETTER_TEMPLATES,
  EVENT_ID, SEASON_KEY, DEFAULTS, FLAG_KEYS, P1_FLAGS, REWARD_KEYS, CHECKIN_MIN_CORRECT, QUEST_POOL, DAILY_QUESTS, BONUS, STARTER, NEWYEAR_GIFT, COMING_SOON };
