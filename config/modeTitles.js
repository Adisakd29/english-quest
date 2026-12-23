/*
  v1.39.0 ฉายาประจำโหมด — ทุกโหมดที่ยังไม่มีฉายาของตัวเอง ได้ 3 ขั้น (ทองแดง · เงิน · ทอง) · ชื่อภาษาอังกฤษ · แยกจาก Achievement
  โหมดที่มีฉายาอยู่แล้วไม่ซ้ำที่นี่: Ranked (ฉายาซีซั่น + ผู้พิทักษ์) · World Raid · IPA Quest · Boss Challenge / Frost Giant (ฉายาล้มบอส)
  เงื่อนไขทุกข้อคำนวณจากผลการเล่นจริงในฐานข้อมูล (services/modeTitles.js → METRICS) · ห้ามเปลี่ยน/ลบ id ที่ปล่อยแล้ว
  tier: 1 ทองแดง (style mode1) · 2 เงิน (mode2) · 3 ทอง (mode3)
*/
'use strict';
const MODES = {
  vocab: { th: 'คำศัพท์ (เส้นทางเรียน)', metric: 'vocab_known', unit: 'คำที่จำได้', tiers: [[100, 'Word Seeker'], [500, 'Word Keeper'], [2000, 'Lexicon Master']] },
  grammar: { th: 'แกรมม่า', metric: 'grammar_correct', unit: 'ข้อที่ตอบถูก', tiers: [[100, 'Grammar Apprentice'], [500, 'Grammar Guardian'], [2000, 'Grammar Sage']] },
  writing: { th: 'ฝึกเขียน (แกรมม่า)', metric: 'writing_passed', unit: 'งานเขียนที่ผ่าน', tiers: [[3, 'Budding Writer'], [15, 'Fluent Writer'], [40, 'Wordsmith']] },
  phrases: { th: 'Collocations + Phrasal Verbs', metric: 'phrases_known', unit: 'วลีที่จำได้', tiers: [[20, 'Phrase Finder'], [80, 'Phrase Crafter'], [160, 'Phrase Virtuoso']] },
  speak: { th: 'ฝึกพูด', metric: 'speak_passed', unit: 'ประโยค/คำที่ผ่าน', tiers: [[10, 'Clear Speaker'], [50, 'Confident Speaker'], [150, 'Golden Voice']] },
  graded: { th: 'อ่านเรื่องสั้น', metric: 'graded_passed', unit: 'เรื่องที่อ่านผ่าน (60%+)', tiers: [[3, 'Story Reader'], [10, 'Bookworm'], [25, 'Library Legend']] },
  work: { th: 'ภาษาอังกฤษเพื่อการทำงาน', metric: 'work_items', unit: 'วลีที่ตอบถูก', tiers: [[12, 'Office Rookie'], [36, 'Workplace Pro'], [72, 'Business Communicator']] },
  themes: { th: 'คำศัพท์ตามเทศกาล', metric: 'theme_items', unit: 'คำที่ตอบถูก', tiers: [[20, 'Festival Learner'], [80, 'Festival Expert'], [160, 'Festival Master']] },
  atlas: { th: 'Word Atlas', metric: 'atlas_collected', unit: 'คำที่สะสม', tiers: [[50, 'Map Reader'], [300, 'Word Navigator'], [1000, 'Word Cartographer']] },
  c2: { th: 'C2 Mastery', metric: 'c2_sessions', unit: 'ชุดที่ทำจบ', tiers: [[3, 'C2 Challenger'], [15, 'C2 Achiever'], [40, 'C2 Virtuoso']] },
  toeic: { th: 'TOEIC', metric: 'toeic_done', unit: 'ชุดฝึก/สอบที่ทำจบ', tiers: [[5, 'TOEIC Trainee'], [30, 'TOEIC Achiever'], [100, 'TOEIC Elite']] },
  tcas: { th: 'TCAS (TGAT / A-Level)', metric: 'tcas_mocks', unit: 'สอบจำลองที่ทำจบ', tiers: [[1, 'Exam Challenger'], [5, 'Exam Strategist'], [15, 'Exam Conqueror']] },
  endless: { th: 'ทายศัพท์ไม่รู้จบ', metric: 'endless_best', unit: 'คะแนนสูงสุดในรอบเดียว', tiers: [[20, 'Endless Runner'], [50, 'Endless Sprinter'], [100, 'Infinity Walker']] },
  picquest: { th: 'Picture Quest', metric: 'picquest_scenes', unit: 'ฉากที่หาครบ', tiers: [[1, 'Sharp Eye'], [4, 'Scene Explorer'], [8, 'Picture Master']] },
  crossword: { th: 'Crossword', metric: 'crossword_done', unit: 'กระดานที่ไขครบ (ประจำวัน + กับเพื่อน)', tiers: [[1, 'Puzzle Solver'], [10, 'Crossword Fan'], [30, 'Crossword Ace']] },
  wordtiles: { th: 'Word Tiles', metric: 'wordtiles_wins', unit: 'เกมที่ชนะ', tiers: [[1, 'Tile Starter'], [10, 'Tile Tactician'], [30, 'Tile Grandmaster']] },
  battle: { th: 'ห้องแข่งคำศัพท์', metric: 'battle_wins', unit: 'ครั้งที่ได้ที่ 1 (ห้อง 2 คนขึ้นไป)', tiers: [[1, 'Room Winner'], [10, 'Room Champion'], [30, 'Arena Legend']] },
  streak: { th: 'เรียนต่อเนื่อง (Streak)', metric: 'streak_best', unit: 'วันติดกันสูงสุด', tiers: [[7, 'Week Warrior'], [30, 'Monthly Devotee'], [100, 'Century Streak']] },
  // v1.41.0 จุดพักใจ: เลเวลใจสงบ (utils/calmLevel.js — ชื่อตรงกับฉายาบนป้ายชื่อในล็อบบี้ขั้น Lv5/15/30)
  calm: { th: 'จุดพักใจ', metric: 'calm_level', unit: 'เลเวลใจสงบ', tiers: [[5, 'Peaceful Soul'], [15, 'Serene Spirit'], [30, 'Zen Master']] },
};
const TIER_TH = { 1: 'ทองแดง', 2: 'เงิน', 3: 'ทอง' };
const TITLES = Object.entries(MODES).flatMap(([mode, m]) => m.tiers.map(([n, name], i) => ({
  id: `${mode}-${i + 1}`, mode, name, tier: i + 1, style: `mode${i + 1}`, metric: m.metric, n,
  rank: (i + 1) * 10,
  how: `${m.th}: ${m.unit} ${n.toLocaleString('en-US')}`,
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
].map((x) => ({ ...x, mode: 'secret', tier: 4, style: 'secret', rank: 50, secret: true }));
TITLES.push(...SECRETS);
const BY_ID = Object.fromEntries(TITLES.map((t) => [t.id, t]));
module.exports = { MODES, TITLES, SECRETS, BY_ID, TIER_TH };
