/*
  v1.39.0 ฉายาประจำโหมด — ทุกโหมดที่ยังไม่มีฉายาของตัวเอง ได้ 3 ขั้น (ทองแดง · เงิน · ทอง) · ชื่อภาษาอังกฤษ · แยกจาก Achievement
  โหมดที่มีฉายาอยู่แล้วไม่ซ้ำที่นี่: Ranked (ฉายาซีซั่น + ผู้พิทักษ์) · World Raid · IPA Quest · Boss Challenge / Frost Giant (ฉายาล้มบอส)
  เงื่อนไขทุกข้อคำนวณจากผลการเล่นจริงในฐานข้อมูล (services/modeTitles.js → METRICS) · ห้ามเปลี่ยน/ลบ id ที่ปล่อยแล้ว
  tier: 1 ทองแดง (style mode1) · 2 เงิน (mode2) · 3 ทอง (mode3)
*/
'use strict';
const MODES = {
  vocab: { th: 'คำศัพท์ (เส้นทางเรียน)', metric: 'vocab_known', unit: 'คำที่จำได้', tiers: [[100, 'Word Seeker'], [500, 'Word Keeper'], [2000, 'Lexicon Master'], [3500, 'Word Sovereign'], [4500, 'Lexicon Legend']] },
  grammar: { th: 'แกรมม่า', metric: 'grammar_correct', unit: 'ข้อที่ตอบถูก', tiers: [[100, 'Grammar Apprentice'], [500, 'Grammar Guardian'], [2000, 'Grammar Sage'], [5000, 'Grammar Paragon'], [12000, 'Grammar Oracle']] },
  writing: { th: 'ฝึกเขียน (แกรมม่า)', metric: 'writing_passed', unit: 'งานเขียนที่ผ่าน', tiers: [[3, 'Budding Writer'], [15, 'Fluent Writer'], [40, 'Wordsmith'], [80, 'Prose Artisan'], [150, 'Literary Luminary']] },
  phrases: { th: 'Collocations + Phrasal Verbs', metric: 'phrases_known', unit: 'วลีที่จำได้', tiers: [[20, 'Phrase Finder'], [80, 'Phrase Crafter'], [160, 'Phrase Virtuoso'], [60, 'Phrase Luminary', { metric: 'phrases_mature', unit: 'วลีที่จำได้ระยะยาว (ทบทวนห่างกัน 21 วันขึ้นไปแล้วยังตอบถูก)' }], [160, 'Phrase Grandmaster', { metric: 'phrases_mature', unit: 'วลีที่จำได้ระยะยาว (ทบทวนห่างกัน 21 วันขึ้นไปแล้วยังตอบถูก)' }]] },
  speak: { th: 'ฝึกพูด', metric: 'speak_passed', unit: 'ประโยค/คำที่ผ่าน', tiers: [[10, 'Clear Speaker'], [50, 'Confident Speaker'], [150, 'Golden Voice'], [400, 'Eloquent Orator'], [1000, 'Voice of Legend']] },
  graded: { th: 'อ่านเรื่องสั้น', metric: 'graded_passed', unit: 'เรื่องที่อ่านผ่าน (60%+)', tiers: [[3, 'Story Reader'], [10, 'Bookworm'], [25, 'Library Legend'], [15, 'Twin Reader', { metric: 'graded_both', unit: 'เรื่องที่ผ่านทั้งโหมดอ่านและโหมดฟัง (60%+)' }], [20, 'Story Sage', { metric: 'graded_perfect_both', unit: 'เรื่องที่ได้คะแนนเต็มทั้งโหมดอ่านและโหมดฟัง' }]] },
  work: { th: 'ภาษาอังกฤษเพื่อการทำงาน', metric: 'work_items', unit: 'วลีที่ตอบถูก', tiers: [[12, 'Office Rookie'], [36, 'Workplace Pro'], [72, 'Business Communicator'], [48, 'Career Strategist', { metric: 'work_mastered', unit: 'วลีที่จำแม่นแล้ว (ตอบถูกติดกัน 2 ครั้งขึ้นไป)' }], [72, 'Executive Voice', { metric: 'work_mastered', unit: 'วลีที่จำแม่นแล้ว (ตอบถูกติดกัน 2 ครั้งขึ้นไป)' }]] },
  themes: { th: 'คำศัพท์ตามเทศกาล', metric: 'theme_items', unit: 'คำที่ตอบถูก', tiers: [[20, 'Festival Learner'], [80, 'Festival Expert'], [160, 'Festival Master'], [100, 'Festival Virtuoso', { metric: 'theme_mastered', unit: 'คำที่จำแม่นแล้ว (ตอบถูกติดกัน 2 ครั้งขึ้นไป)' }], [160, 'Festival Legend', { metric: 'theme_mastered', unit: 'คำที่จำแม่นแล้ว (ตอบถูกติดกัน 2 ครั้งขึ้นไป)' }]] },
  atlas: { th: 'Word Atlas', metric: 'atlas_collected', unit: 'คำที่สะสม', tiers: [[50, 'Map Reader'], [300, 'Word Navigator'], [1000, 'Word Cartographer'], [2500, 'Atlas Pathfinder'], [6000, 'Atlas Sovereign']] },
  c2: { th: 'C2 Mastery', metric: 'c2_sessions', unit: 'ชุดที่ทำจบ', tiers: [[3, 'C2 Challenger'], [15, 'C2 Achiever'], [40, 'C2 Virtuoso'], [100, 'C2 Paragon'], [250, 'C2 Immortal']] },
  toeic: { th: 'TOEIC', metric: 'toeic_done', unit: 'ชุดฝึก/สอบที่ทำจบ', tiers: [[5, 'TOEIC Trainee'], [30, 'TOEIC Achiever'], [100, 'TOEIC Elite'], [250, 'TOEIC Master'], [500, 'TOEIC Legend']] },
  tcas: { th: 'TCAS (TGAT / A-Level)', metric: 'tcas_mocks', unit: 'สอบจำลองที่ทำจบ', tiers: [[1, 'Exam Challenger'], [5, 'Exam Strategist'], [15, 'Exam Conqueror'], [40, 'Exam Commander'], [80, 'Exam Immortal']] },
  endless: { th: 'ทายศัพท์ไม่รู้จบ', metric: 'endless_best', unit: 'คะแนนสูงสุดในรอบเดียว', tiers: [[20, 'Endless Runner'], [50, 'Endless Sprinter'], [100, 'Infinity Walker'], [130, 'Endless Voyager'], [175, 'Eternal Runner']] },
  picquest: { th: 'Picture Quest', metric: 'picquest_scenes', unit: 'ฉากที่หาครบ', tiers: [[1, 'Sharp Eye'], [4, 'Scene Explorer'], [8, 'Picture Master'], [4, 'Eagle Eye', { metric: 'picquest_perfect', unit: 'ฉากที่รอบล่าสุดหาครบโดยไม่ใช้คำใบ้และไม่แตะผิดเลย' }], [8, 'Hawk Vision', { metric: 'picquest_perfect', unit: 'ฉากที่รอบล่าสุดหาครบโดยไม่ใช้คำใบ้และไม่แตะผิดเลย' }]] },
  crossword: { th: 'Crossword', metric: 'crossword_done', unit: 'กระดานที่ไขครบ (ประจำวัน + กับเพื่อน)', tiers: [[1, 'Puzzle Solver'], [10, 'Crossword Fan'], [30, 'Crossword Ace'], [75, 'Crossword Virtuoso'], [150, 'Crossword Legend']] },
  wordtiles: { th: 'Word Tiles', metric: 'wordtiles_wins', unit: 'เกมที่ชนะ', tiers: [[1, 'Tile Starter'], [10, 'Tile Tactician'], [30, 'Tile Grandmaster'], [75, 'Tile Overlord'], [150, 'Tile Immortal']] },
  battle: { th: 'ห้องแข่งคำศัพท์', metric: 'battle_wins', unit: 'ครั้งที่ได้ที่ 1 (ห้อง 2 คนขึ้นไป)', tiers: [[1, 'Room Winner'], [10, 'Room Champion'], [30, 'Arena Legend'], [75, 'Arena Titan'], [150, 'Arena Immortal']] },
  streak: { th: 'เรียนต่อเนื่อง (Streak)', metric: 'streak_best', unit: 'วันติดกันสูงสุด', tiers: [[7, 'Week Warrior'], [30, 'Monthly Devotee'], [100, 'Century Streak'], [180, 'Half Year Hero'], [270, 'Unyielding Will']] },
  // v1.41.0 จุดพักใจ: เลเวลใจสงบ (utils/calmLevel.js — ชื่อตรงกับฉายาบนป้ายชื่อในล็อบบี้ขั้น Lv5/15/30)
  calm: { th: 'จุดพักใจ', metric: 'calm_level', unit: 'เลเวลใจสงบ', tiers: [[5, 'Peaceful Soul'], [15, 'Serene Spirit'], [30, 'Zen Master'], [14, 'Lake Whisperer', { metric: 'calm_fish_species', unit: 'ชนิดปลาที่เคยตกได้ (ไม่นับขยะ · มีทั้งหมด 14 ชนิด)' }], [22, 'Nature Guardian', { metric: 'calm_collection', unit: 'ชนิดปลา + ชนิดผักที่สะสมได้ (ครบ 14 + 8 = 22)' }]] },
};
const TIER_TH = { 1: 'ทองแดง', 2: 'เงิน', 3: 'ทอง', 4: 'แพลทินัม', 5: 'เพชร' };   // v1.42.0 (แพตช์เดิม) + ขั้น 4 แพลทินัม · 5 เพชร
/* v1.42.0 (แพตช์เดิม) ขั้น 4–5 ต่อท้ายทุกโหมด (id <mode>-4 / -5 · 3 ขั้นเดิมไม่เปลี่ยน)
   โหมดที่ขั้นทองเท่ากับ "ทำครบทุกเนื้อหาแล้ว" (วลี · อ่านเรื่องสั้น · ทำงาน · เทศกาล · Picture Quest) ขั้น 4–5 วัดความแม่น/ความสมบูรณ์แทน (metric เฉพาะขั้น)
   จุดพักใจขั้น 4–5 วัดจากการสะสมปลา/ผัก ไม่ใช่เวลานั่ง (ไม่ให้รางวัลการอยู่หน้าจอนาน ๆ) */
const TITLES = Object.entries(MODES).flatMap(([mode, m]) => m.tiers.map(([n, name, o = {}], i) => ({
  id: `${mode}-${i + 1}`, mode, name, tier: i + 1, style: `mode${i + 1}`, metric: o.metric || m.metric, n,
  rank: (i + 1) * 10,
  how: `${m.th}: ${o.unit || m.unit} ${n.toLocaleString('en-US')}`,
})));
/*
  ฉายาลับ (v1.39.0) — ปลดล็อกยาก · ก่อนได้ ผู้เล่นเห็นแค่ "???" (ไม่มีคำใบ้ ไม่บอกเงื่อนไข) · ได้แล้วจึงเห็นชื่อและเงื่อนไขจริง (how)
  style 'secret' · tier 4 (สูงกว่าทอง → ถูกตั้งแสดงก่อนเมื่อได้พร้อมกัน) · เก็บในตารางเดียวกับฉายาประจำโหมด (key mode:<id>)
*/
const SECRETS = [
  { id: 'secret-polymath', name: 'The Polymath', metric: 'gold_modes', n: 5, how: 'ได้ฉายาขั้นทองครบ 5 โหมด' },
  { id: 'secret-wanderer', name: 'Grand Wanderer', metric: 'modes_covered', n: 18, how: 'มีฉายาประจำโหมดครบทั้ง 18 โหมด' },
  { id: 'secret-dictionary', name: 'Living Dictionary', metric: 'vocab_known', n: 5000, how: 'จำคำศัพท์ในเส้นทางเรียนได้ 5,000 คำ' },
  { id: 'secret-flawless', name: 'Flawless Examinee', metric: 'tcas_perfect', n: 1, how: 'สอบจำลอง TGAT1 หรือ A-Level ได้ 100 คะแนนเต็ม' },
  { id: 'secret-titan', name: 'Titan Toppler', metric: 'wt_titan_margin', n: 100, how: 'ชนะ Atlas (บอทระดับยาก) ใน Word Tiles ห่าง 100 คะแนนขึ้นไป' },
  { id: 'secret-virtuoso', name: 'Tile Virtuoso', metric: 'wt_best_play', n: 90, how: 'วางคำในตาเดียวได้ 90 คะแนนขึ้นไปใน Word Tiles' },
  { id: 'secret-unbreakable', name: 'Unbreakable', metric: 'endless_best', n: 200, how: 'ทายศัพท์ไม่รู้จบได้ 200 คะแนนในรอบเดียว' },
  { id: 'secret-eternal', name: 'Eternal Flame', metric: 'streak_best', n: 365, how: 'เรียนต่อเนื่อง (Streak) 365 วันติดกัน' },
  // v1.42.0 (แพตช์เดิม) ฉายาลับเพิ่ม 4
  { id: 'secret-ascended', name: 'Ascended', metric: 'diamond_modes', n: 10, how: 'ได้ฉายาขั้นเพชรครบ 10 โหมด' },
  { id: 'secret-perfect990', name: 'Perfect Score', metric: 'toeic_full_best', n: 990, how: 'ทำข้อสอบ TOEIC เต็มชุดได้คะแนนประมาณการ 990 เต็ม' },
  { id: 'secret-legends', name: 'Legend of Legends', metric: 'feats_owned', n: 19, how: 'ได้ฉายาท้าทายครบทั้ง 19 ฉายา' },
  { id: 'secret-golden', name: 'Golden Fortune', metric: 'calm_golden_koi', n: 5, how: 'ตกปลาคาร์ปทองในจุดพักใจได้ 5 ตัว' },
].map((x) => ({ ...x, mode: 'secret', tier: 6, style: 'secret', rank: 60, secret: true }));   // v1.42.0 tier 4 → 6 (ยังอยู่บนสุดเหนือขั้นเพชร/ฉายาท้าทาย · ใช้แค่เรียงลำดับ)
TITLES.push(...SECRETS);
/*
  v1.42.0 (แพตช์เดิม) ฉายาท้าทาย — ต้องทำ "ทุกเงื่อนไข" ในข้อนั้นให้ครบ (ข้ามโหมด · ความแม่นยำ · ทำในวันเดียว · คะแนนสอบ · ไม่ใช้ตัวช่วย · สะสม)
  เห็นเงื่อนไข + ความคืบหน้าแต่ละข้อได้ตั้งแต่ก่อนได้ (ต่างจากฉายาลับ) · คำนวณจากผลการเล่นจริงในฐานข้อมูลเท่านั้น (services/modeTitles.js → METRICS)
  "วันเดียว" = วันตามเวลาไทย · ไม่มีเงื่อนไขเรื่องเวลาดึก/เล่นนาน ๆ ต่อเนื่อง
  style 'feat' · tier 5 · เก็บในตารางเดียวกัน (key mode:<id>) · ห้ามเปลี่ยน/ลบ id ที่ปล่อยแล้ว
*/
const FEATS = [
  { id: 'feat-renaissance', name: 'Renaissance Scholar', reqs: [['vocab_known', 300, 'จำคำศัพท์ได้ (คำ)'], ['grammar_correct', 300, 'แกรมม่าตอบถูก (ข้อ)'], ['speak_passed', 30, 'ฝึกพูดผ่าน (ประโยค/คำ)'], ['graded_passed', 5, 'อ่านเรื่องสั้นผ่าน (เรื่อง)'], ['writing_passed', 3, 'งานเขียนที่ผ่าน (ชิ้น)']] },
  { id: 'feat-sharpshooter', name: 'Sharpshooter', reqs: [['grammar_total', 300, 'ตอบแกรมม่ารวม (ข้อ)'], ['grammar_acc', 90, 'ความแม่นยำแกรมม่ารวม (%)']] },
  { id: 'feat-marathon', name: 'Marathon Mind', reqs: [['grammar_day_best', 150, 'แกรมม่าตอบถูกในวันเดียว (ข้อ)']] },
  { id: 'feat-allrounder', name: 'All Rounder', reqs: [['modes_one_day', 5, 'โหมดต่างกันที่เล่นในวันเดียว']] },
  { id: 'feat-wonders', name: 'Day of Wonders', reqs: [['modes_one_day', 8, 'โหมดต่างกันที่เล่นในวันเดียว']] },
  { id: 'feat-focus', name: 'Unshaken Focus', reqs: [['endless_combo', 50, 'ทายศัพท์ไม่รู้จบ: ตอบถูกติดกันในรอบเดียว (ข้อ)']] },
  { id: 'feat-balanced', name: 'Balanced Ace', reqs: [['toeic_balanced', 400, 'TOEIC เต็มชุด: Listening และ Reading ได้อย่างน้อยฝั่งละ (คะแนน · ในชุดเดียวกัน)']] },
  { id: 'feat-summit', name: 'TOEIC Summit', reqs: [['toeic_full_best', 900, 'TOEIC เต็มชุด: คะแนนประมาณการรวม']] },
  { id: 'feat-polymath', name: 'Exam Polymath', reqs: [['tcas_types70', 4, 'TCAS: ชนิดข้อสอบที่สอบจำลองได้ 70 คะแนนขึ้นไป']] },
  { id: 'feat-puresolver', name: 'Pure Solver', reqs: [['crossword_pure', 10, 'Crossword ประจำวันที่ไขครบโดยไม่ใช้ตัวช่วยเลย (กระดาน)']] },
  { id: 'feat-dictation', name: 'Perfect Dictation', reqs: [['speak_type_perfect', 100, 'ฝึกพูด: ฟังแล้วพิมพ์ได้ 100 เต็ม (ข้อ)']] },
  { id: 'feat-atlasbreaker', name: 'Atlas Breaker', reqs: [['wt_hard_wins', 10, 'Word Tiles: ชนะบอทระดับยาก (เกม)']] },
  { id: 'feat-social', name: 'Social Champion', reqs: [['wt_friend_wins', 5, 'Word Tiles: ชนะเกมกับเพื่อน (เกม)'], ['battle_wins', 5, 'ห้องแข่งคำศัพท์: ได้ที่ 1 (ครั้ง)'], ['crossword_rooms', 3, 'Crossword กับเพื่อน: ไขจบ (กระดาน)']] },
  { id: 'feat-lakelegend', name: 'Lake Legend', reqs: [['calm_epic_species', 4, 'จุดพักใจ: ปลาหายากมาก/ตำนานที่เคยตกได้ (ชนิด · มี 4)'], ['calm_fish_total', 100, 'จุดพักใจ: ปลาที่ตกได้รวม (ตัว)']] },
  { id: 'feat-harvestsage', name: 'Harvest Sage', reqs: [['calm_crops_min5', 8, 'จุดพักใจ: ชนิดผักที่เก็บเกี่ยวได้ชนิดละ 5 ครั้งขึ้นไป (มี 8)']] },
  { id: 'feat-naturalist', name: 'Naturalist', reqs: [['calm_collection', 22, 'จุดพักใจ: ชนิดปลา + ผักที่สะสมได้ (ครบ 22)'], ['calm_fish_total', 300, 'ปลาที่ตกได้รวม (ตัว)'], ['calm_harvest_total', 150, 'ผักที่เก็บเกี่ยวรวม (ครั้ง)']] },
  { id: 'feat-discipline', name: 'Iron Discipline', reqs: [['streak_best', 60, 'เรียนต่อเนื่องสูงสุด (วัน)'], ['grammar_total', 500, 'ตอบแกรมม่ารวม (ข้อ)'], ['grammar_acc', 85, 'ความแม่นยำแกรมม่ารวม (%)'], ['vocab_known', 1000, 'จำคำศัพท์ได้ (คำ)']] },
  { id: 'feat-collector', name: 'Title Collector', reqs: [['mode_titles_owned', 40, 'ฉายาประจำโหมดที่ได้แล้ว (ทุกขั้นรวมกัน)']] },
  { id: 'feat-diamondtrio', name: 'Diamond Trio', reqs: [['diamond_modes', 3, 'โหมดที่ได้ฉายาขั้นเพชรแล้ว']] },
].map((x) => ({ ...x, reqs: x.reqs.map(([metric, n, label]) => ({ metric, n, label })), mode: 'feat', tier: 5, style: 'feat', rank: 55, feat: true,
  how: x.reqs.map(([, n, label]) => `${label} ${n.toLocaleString('en-US')}`).join(' · ') }));
TITLES.push(...FEATS);
const BY_ID = Object.fromEntries(TITLES.map((t) => [t.id, t]));
module.exports = { MODES, TITLES, SECRETS, FEATS, BY_ID, TIER_TH };
