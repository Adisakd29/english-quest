/*
  IPA Quest — หลักสูตร 10 บท · 114 ด่านต่อสำเนียง (us / gb)
  บท 2 (สระเดี่ยว): gb 12 เสียง · us 11 เสียง + ด่านทบทวนสระ 1 ด่าน (อเมริกันไม่มี /ɒ/) → 12 ด่านทั้งคู่
  บท 4 (สระประสม): gb /eɪ aɪ ɔɪ aʊ əʊ ɪə eə ʊə/ · us /eɪ aɪ ɔɪ aʊ oʊ/ + สระ r /ɪr er ʊr/ → 8 ด่านทั้งคู่
  ทุกด่าน: Learn → Articulation → Listen → Mini Practice → Speak → Final Quiz → Result
  mix = [[ชนิดข้อ, พารามิเตอร์, จำนวน]] · fill = ชนิดสำรองเมื่อสร้างข้อได้ไม่ครบ (เช่น อุปกรณ์ไม่มีเสียงอ่าน)
*/
'use strict';
const B = require('./banks');
const PH = require('./phonemes');

const CHAPTERS = [
  { n: 1, id: 'fundamentals', title: 'IPA Fundamentals', titleTh: 'พื้นฐาน IPA', color: '#5B6CFF', emblem: 'scroll' },
  { n: 2, id: 'vowels', title: 'Vowel Island', titleTh: 'เกาะสระเดี่ยว', color: '#1FA38A', emblem: 'island' },
  { n: 3, id: 'consonants', title: 'Consonant Kingdom', titleTh: 'อาณาจักรพยัญชนะ', color: '#C9682F', emblem: 'castle' },
  { n: 4, id: 'diphthongs', title: 'Diphthong Valley', titleTh: 'หุบเขาสระประสม', color: '#8E5BD6', emblem: 'valley' },
  { n: 5, id: 'pairs', title: 'Minimal Pair Arena', titleTh: 'สนามประลองคู่เสียง', color: '#D64561', emblem: 'arena' },
  { n: 6, id: 'decoder', title: 'IPA Decoder', titleTh: 'ถอดรหัส IPA', color: '#2E7FD8', emblem: 'cipher' },
  { n: 7, id: 'stress', title: 'Word Stress', titleTh: 'การเน้นพยางค์', color: '#E3A21A', emblem: 'drum' },
  { n: 8, id: 'connected', title: 'Connected Speech', titleTh: 'เสียงเชื่อมในการพูด', color: '#2AA5C8', emblem: 'chain' },
  { n: 9, id: 'rhythm', title: 'Rhythm & Intonation', titleTh: 'จังหวะและทำนองเสียง', color: '#C24FA1', emblem: 'wave' },
  { n: 10, id: 'master', title: 'Pronunciation Master Challenge', titleTh: 'ศึกตัดสินเซียนออกเสียง', color: '#B8892A', emblem: 'crown' },
];

const QUIZ = 15; const PRACTICE = 4;
const L = [];
const add = (lv) => { L.push({ accents: ['us', 'gb'], quizSize: QUIZ, practiceSize: PRACTICE, ...lv }); };

/* ---- บท 1 ---- */
const C1T = [
  ['c1-1', 'Letters vs Sounds', 'ตัวอักษร ≠ เสียง', [['count', {}, 6], ['mcq', { bank: 'c1-1' }, 9]]],
  ['c1-2', 'Consonant Symbols', 'สัญลักษณ์พยัญชนะ', [['sym2word', { sounds: ['th', 'dh', 'sh', 'zh', 'ch', 'jh', 'ng', 'y'] }, 7], ['mcq', { bank: 'c1-2' }, 8]]],
  ['c1-3', 'Vowel Symbols & Length', 'สัญลักษณ์สระและเสียงยาว', [['sym2word', { sounds: ['iy', 'ih', 'ae', 'uh', 'uu', 'uw'] }, 4], ['word2ipa', { sounds: ['iy', 'ih', 'uu', 'uw'], maxLevel: 'A2' }, 3], ['mcq', { bank: 'c1-3' }, 8]]],
  ['c1-4', 'Syllables & Stress Marks', 'พยางค์และเครื่องหมายเน้น', [['stress', { syl: [2, 2], maxLevel: 'A2' }, 9], ['mcq', { bank: 'c1-4' }, 6]]],
  ['c1-5', 'Reading a Dictionary Entry', 'อ่าน IPA ในพจนานุกรม', [['ipa2word', { maxLevel: 'A1', maxUnits: 4 }, 9], ['mcq', { bank: 'c1-5' }, 6]]],
];
C1T.forEach(([id, title, titleTh, mix], i) => add({ id, ch: 1, n: i + 1, kind: 'concept', title, titleTh, cards: id, quiz: mix,
  practice: [['mcq', { bank: id }, 2], mix[0]], fill: [['ipa2word', { maxLevel: 'A1', maxUnits: 4 }, 6]] }));

/* ---- บท 2 ---- */
const soundMix = (id) => [['sym2word', { sound: id }, 3], ['word2ipa', { sound: id }, 3], ['listen', { sound: id }, 2], ['odd', { sound: id }, 2], ['soundmatch', { sound: id }, 2], ['ipa2word', { sound: id }, 2], ['build', { sound: id }, 1]];
const soundFill = (id) => [['sym2word', { sound: id }, 4], ['word2ipa', { sound: id }, 4], ['ipa2word', { sound: id }, 4], ['odd', { sound: id }, 3], ['build', { sound: id }, 2], ['listen', { sound: id }, 2], ['ipa2word', { sound: id, maxLevel: 'B2' }, 3], ['word2ipa', { sound: id, maxLevel: 'B2' }, 3]];
const soundPractice = (id) => [['sym2word', { sound: id }, 2], ['listen', { sound: id }, 1], ['word2ipa', { sound: id }, 1]];
const VORDER = ['iy', 'ih', 'eh', 'ae', 'uh', 'aa', 'oh', 'ao', 'uu', 'uw', 'er', 'schwa'];
let nUs = 0; let nGb = 0;
for (const id of VORDER) {
  const v = PH.V.find((x) => x.id === id);
  const acc = v.accents || ['us', 'gb'];
  add({ id: `c2-${id}`, ch: 2, nUs: acc.includes('us') ? ++nUs : null, nGb: acc.includes('gb') ? ++nGb : null, accents: acc, kind: 'sound', sound: id, title: `Vowel ${v.set.split(' ')[0]}`, titleTh: 'สระเดี่ยว',
    quiz: soundMix(id), practice: soundPractice(id), fill: soundFill(id) });
}
add({ id: 'c2-review', ch: 2, nUs: ++nUs, nGb: null, accents: ['us'], kind: 'review', sounds: ['iy', 'ih', 'eh', 'ae', 'uh', 'aa', 'ao', 'uu', 'uw', 'er', 'schwa'], title: 'Vowel Island Review', titleTh: 'ทบทวนเกาะสระ',
  quiz: [['sym2word', { sounds: ['iy', 'ih', 'eh', 'ae', 'uh', 'aa', 'ao', 'uu', 'uw', 'er'] }, 4], ['word2ipa', { sounds: ['iy', 'ih', 'eh', 'ae', 'uh', 'aa', 'uu', 'uw'] }, 4], ['listen', { sounds: ['ih', 'ae', 'uh', 'aa', 'uu'] }, 3], ['odd', { sounds: ['ih', 'eh', 'ae', 'uh'] }, 2], ['weak', {}, 2]],
  practice: [['sym2word', { sounds: ['iy', 'ih', 'ae', 'uh'] }, 2], ['listen', { sounds: ['ih', 'ae'] }, 2]], fill: [['ipa2word', { sounds: ['iy', 'ih', 'eh', 'ae', 'uh', 'aa'] }, 6]] });

/* ---- บท 3 ---- */
const CORDER = ['p', 'b', 't', 'd', 'k', 'g', 'f', 'v', 'th', 'dh', 's', 'z', 'sh', 'zh', 'h', 'ch', 'jh', 'm', 'n', 'ng', 'l', 'r', 'y', 'w'];
CORDER.forEach((id, i) => {
  const c = PH.C.find((x) => x.id === id);
  add({ id: `c3-${id}`, ch: 3, n: i + 1, kind: 'sound', sound: id, title: `Consonant /${c.ipa}/`, titleTh: `${PH.TH.nameTh[c.manner]}${c.voiced ? 'ก้อง' : 'ไม่ก้อง'}`,
    quiz: soundMix(id), practice: soundPractice(id), fill: soundFill(id) });
});

/* ---- บท 4 ---- */
['ey', 'ay', 'oy', 'aw', 'ow', 'ir', 'eir', 'ur'].forEach((id, i) => {
  const d = PH.D.find((x) => x.id === id);
  // ด่านสุดท้าย (ʊə / ʊr) มีคำน้อย โดยเฉพาะอเมริกัน → สำรองด้วยการทบทวนสระ r ทั้ง 3 เสียงของบทนี้
  const fill = id === 'ur' ? [...soundFill(id), ['sym2word', { sounds: ['ir', 'eir'] }, 3], ['word2ipa', { sounds: ['ir', 'eir'] }, 3], ['ipa2word', { sounds: ['ir', 'eir'] }, 3]] : soundFill(id);
  add({ id: `c4-${id}`, ch: 4, n: i + 1, kind: 'sound', sound: id, title: `Diphthong ${d.set}`, titleTh: i < 5 ? 'สระประสม' : 'สระประสม (us: สระ + r)',
    quiz: soundMix(id), practice: soundPractice(id), fill });
});

/* ---- บท 5 ---- */
const PAIRS = [['ih', 'iy', 'ship / sheep'], ['eh', 'ae', 'bet / bat'], ['ae', 'uh', 'cat / cut'], ['uu', 'uw', 'full / fool'], ['f', 'v', 'fan / van'], ['r', 'l', 'rice / lice'],
  ['th', 's', 'think / sink'], ['th', 't', 'three / tree'], ['dh', 'd', 'they / day'], ['s', 'z', 'rice / rise'], ['sh', 'ch', 'ship / chip'], ['v', 'w', 'vet / wet'],
  ['ch', 'jh', 'cheap / jeep'], ['n', 'ng', 'thin / thing'], ['l', 'n', 'bill / bin']];
PAIRS.forEach(([a, b, ex], i) => add({ id: `c5-${a}-${b}`, ch: 5, n: i + 1, kind: 'pair', contrast: [a, b], example: ex, title: ex, titleTh: 'แยกคู่เสียง',
  quiz: [['pair', { contrast: [a, b] }, 7], ['odd', { contrast: [a, b] }, 3], ['sym2word', { sounds: [a, b] }, 2], ['word2ipa', { sounds: [a, b] }, 2], ['soundmatch', { sounds: [a, b] }, 1]],
  practice: [['pair', { contrast: [a, b] }, 3], ['sym2word', { sounds: [a, b] }, 1]], fill: [['sym2word', { sounds: [a, b] }, 4], ['word2ipa', { sounds: [a, b] }, 4], ['ipa2word', { sounds: [a, b] }, 4], ['odd', { contrast: [a, b] }, 3]] }));

/* ---- บท 6 ---- */
const DEC = [
  ['Short words (3 sounds)', 'คำสั้น 3 เสียง', [['ipa2word', { maxLevel: 'A1', minUnits: 3, maxUnits: 3 }, 15]]],
  ['Word to IPA: short words', 'คำ → IPA คำสั้น', [['word2ipa', { maxLevel: 'A1', minUnits: 3, maxUnits: 3 }, 15]]],
  ['Consonant clusters', 'พยัญชนะควบ', [['ipa2word', { maxLevel: 'A2', cluster: true, maxUnits: 5 }, 8], ['word2ipa', { maxLevel: 'A2', cluster: true, maxUnits: 5 }, 7]]],
  ['Long vowels', 'สระเสียงยาว', [['ipa2word', { maxLevel: 'A2', long: true, maxUnits: 5 }, 8], ['word2ipa', { maxLevel: 'A2', long: true, maxUnits: 5 }, 7]]],
  ['Diphthong words', 'คำที่มีสระประสม', [['ipa2word', { maxLevel: 'A2', diph: true, maxUnits: 5 }, 8], ['word2ipa', { maxLevel: 'A2', diph: true, maxUnits: 5 }, 7]]],
  ['Two-syllable words', 'คำ 2 พยางค์', [['ipa2word', { maxLevel: 'A2', syl: [2, 2] }, 8], ['word2ipa', { maxLevel: 'A2', syl: [2, 2] }, 7]]],
  ['Words with schwa', 'คำที่มี /ə/', [['ipa2word', { maxLevel: 'B1', schwa: true, syl: [2, 3] }, 8], ['word2ipa', { maxLevel: 'B1', schwa: true, syl: [2, 3] }, 7]]],
  ['Three-syllable words', 'คำ 3 พยางค์', [['ipa2word', { maxLevel: 'B1', syl: [3, 3] }, 8], ['word2ipa', { maxLevel: 'B1', syl: [3, 3] }, 7]]],
  ['IPA Builder', 'ต่อชิ้น IPA', [['build', { maxLevel: 'A2', maxUnits: 5 }, 15]]],
  ['IPA Dictation', 'ฟังแล้วเขียน IPA', [['dictation', { maxLevel: 'A2', maxUnits: 5 }, 15]]],
  ['Accent clues: r & vowels', 'สำเนียงในรูป IPA', [['ipa2word', { maxLevel: 'A2', rWord: true, maxUnits: 6 }, 8], ['word2ipa', { maxLevel: 'A2', rWord: true, maxUnits: 6 }, 7]]],
  ['Long words', 'คำยาว 4 พยางค์ขึ้นไป', [['ipa2word', { maxLevel: 'B2', syl: [4, 6] }, 8], ['word2ipa', { maxLevel: 'B2', syl: [4, 6] }, 7]]],
  ['B1 vocabulary', 'คำศัพท์ระดับ B1', [['ipa2word', { cefr: ['B1'], maxLevel: 'B1' }, 8], ['word2ipa', { cefr: ['B1'], maxLevel: 'B1' }, 7]]],
  ['B2–C1 vocabulary', 'คำศัพท์ระดับ B2–C1', [['ipa2word', { cefr: ['B2', 'C1'], maxLevel: 'C1' }, 8], ['word2ipa', { cefr: ['B2', 'C1'], maxLevel: 'C1' }, 7]]],
  ['Decoder Boss', 'บอสถอดรหัส', [['ipa2word', { maxLevel: 'B2', syl: [2, 4] }, 5], ['word2ipa', { maxLevel: 'B2', syl: [2, 4] }, 4], ['build', { maxLevel: 'B1', maxUnits: 6 }, 3], ['dictation', { maxLevel: 'B1', maxUnits: 6 }, 3]]],
];
DEC.forEach(([title, titleTh, mix], i) => add({ id: `c6-${i + 1}`, ch: 6, n: i + 1, kind: 'decode', title, titleTh, quiz: mix,
  practice: mix.map(([t, p]) => [t, p, 2]).slice(0, 2), fill: [['ipa2word', mix[0][1], 8]] }));

/* ---- บท 7 ---- */
const ST = [
  ['c7-1', 'Two-syllable nouns', 'คำนาม 2 พยางค์', [['stress', { syl: [2, 2], pos: 'noun', maxLevel: 'B1' }, 12], ['weak', {}, 3]]],
  ['c7-2', 'Two-syllable verbs', 'กริยา 2 พยางค์', [['stress', { syl: [2, 2], pos: 'verb', maxLevel: 'B1' }, 12], ['weak', {}, 3]]],
  ['c7-3', 'Three-syllable words', 'คำ 3 พยางค์', [['stress', { syl: [3, 3], maxLevel: 'B1' }, 12], ['weak', {}, 3]]],
  ['c7-4', '-tion / -sion', 'ปัจจัย -tion / -sion', [['stress', { syl: [3, 5], suffix: ['tion', 'sion'], maxLevel: 'C1', ruleTh: 'คำลงท้าย -tion/-sion ส่วนใหญ่เน้นพยางค์ก่อนสุดท้าย' }, 15]]],
  ['c7-5', '-ic / -ical', 'ปัจจัย -ic / -ical', [['stress', { syl: [2, 5], suffix: ['ic', 'ical', 'ically'], maxLevel: 'C1', ruleTh: 'คำลงท้าย -ic/-ical เน้นพยางค์ก่อน -ic' }, 15]]],
  ['c7-6', '-ity / -ify / -ial', 'ปัจจัย -ity / -ify / -ial', [['stress', { syl: [3, 6], suffix: ['ity', 'ify', 'ial', 'ian'], maxLevel: 'C1' }, 15]]],
  ['c7-7', 'Weak syllables & schwa', 'พยางค์ไม่เน้นกับ /ə/', [['weak', { maxLevel: 'B1' }, 10], ['stress', { syl: [2, 3], maxLevel: 'A2' }, 5]]],
  ['c7-8', 'Secondary stress', 'การเน้นรองในคำยาว', [['stress', { syl: [4, 6], maxLevel: 'C1' }, 15]]],
  ['c7-9', 'Noun–verb pairs', 'คำนาม–กริยาเน้นต่างกัน', [['hetero', {}, 12], ['stress', { syl: [2, 2], maxLevel: 'B1' }, 3]]],
  ['c7-10', 'Stress Boss', 'บอสการเน้น', [['stress', { syl: [2, 5], maxLevel: 'B2' }, 11], ['weak', {}, 2], ['hetero', {}, 2]]],
];
ST.forEach(([id, title, titleTh, mix], i) => add({ id, ch: 7, n: i + 1, kind: 'stress', title, titleTh, cards: id, quiz: mix,
  practice: [[mix[0][0], mix[0][1], 3]], fill: [['stress', { syl: [2, 4], maxLevel: 'B1' }, 8]] }));

/* ---- บท 8 / 9 ---- */
const CS = [['c8-1', 'Linking: consonant → vowel', 'เชื่อมพยัญชนะกับสระ'], ['c8-2', 'Linking /j/ & /w/', 'เชื่อมสระด้วย /j/ /w/'], ['c8-3', 'Linking /r/ & rhoticity', 'เสียง r เชื่อม'],
  ['c8-4', 'Weak forms', 'รูปเบาของคำไวยากรณ์'], ['c8-5', 'Contractions', 'รูปย่อ'], ['c8-6', 'Elision', 'เสียงหาย'], ['c8-7', 'Assimilation', 'เสียงกลืน'],
  ['c8-8', 'Informal reductions', 'การย่อเสียงภาษาพูด'], ['c8-9', 'Flap T & accents', 'Flap T และสำเนียง'], ['c8-10', 'Connected Speech Boss', 'บอสเสียงเชื่อม']];
CS.forEach(([id, title, titleTh], i) => add({ id, ch: 8, n: i + 1, kind: 'connected', title, titleTh, cards: id, bank: id, quizSize: 10,
  quiz: [['mcq', { bank: id }, 10]], practice: [['mcq', { bank: id }, 3]], speak: 'shadow' }));
const RI = [['c9-1', 'Content vs function words', 'คำเนื้อหา vs คำไวยากรณ์'], ['c9-2', 'Sentence stress', 'การเน้นในประโยค'], ['c9-3', 'Stress-timed rhythm', 'จังหวะภาษาอังกฤษ'],
  ['c9-4', 'Contrastive stress', 'เน้นเพื่อเปรียบเทียบ'], ['c9-5', 'Falling intonation', 'ทำนองเสียงตก'], ['c9-6', 'Rising intonation', 'ทำนองเสียงขึ้น'], ['c9-7', 'Fall-rise', 'ทำนองตกแล้วขึ้น'],
  ['c9-8', 'Question tags', 'Question tags'], ['c9-9', 'Lists & choices', 'รายการและตัวเลือก'], ['c9-10', 'Rhythm & Intonation Boss', 'บอสจังหวะและทำนอง']];
RI.forEach(([id, title, titleTh], i) => add({ id, ch: 9, n: i + 1, kind: 'rhythm', title, titleTh, cards: id, bank: id, quizSize: 10,
  quiz: [['mcq', { bank: id }, 10]], practice: [['mcq', { bank: id }, 3]], speak: 'shadow' }));

/* ---- บท 10 ---- */
const ALLV = ['iy', 'ih', 'eh', 'ae', 'uh', 'aa', 'ao', 'uu', 'uw', 'er', 'ey', 'ay', 'ow'];
const ALLC = ['th', 'dh', 'v', 'z', 'sh', 'zh', 'ch', 'jh', 'ng', 'r', 'l'];
const M = [
  ['Sound Master', 'เซียนเสียง', [['sym2word', { sounds: [...ALLV, ...ALLC] }, 5], ['word2ipa', { sounds: [...ALLV, ...ALLC] }, 5], ['odd', { sounds: ['ih', 'ae', 'uh', 'th', 'v', 'sh'] }, 3], ['soundmatch', { sounds: [...ALLV, ...ALLC] }, 2]]],
  ['Listening Master', 'เซียนการฟัง', [['pair', { contrast: ['ih', 'iy'] }, 2], ['pair', { contrast: ['r', 'l'] }, 2], ['pair', { contrast: ['th', 's'] }, 2], ['pair', { contrast: ['ae', 'uh'] }, 2], ['listen', { sounds: ALLV }, 4], ['dictation', { maxLevel: 'A2', maxUnits: 5 }, 3]]],
  ['Decoder Master', 'เซียนถอดรหัส', [['ipa2word', { maxLevel: 'B2', syl: [2, 4] }, 6], ['word2ipa', { maxLevel: 'B2', syl: [2, 4] }, 5], ['build', { maxLevel: 'B1', maxUnits: 6 }, 4]]],
  ['Prosody Master', 'เซียนการเน้นและทำนอง', [['stress', { syl: [2, 4], maxLevel: 'B2' }, 6], ['weak', {}, 2], ['mcq', { bank: 'c8-all' }, 4], ['mcq', { bank: 'c9-all' }, 3]]],
  ['Phonetic Legend', 'ตำนานแห่งเสียง', [['pair', { contrast: ['v', 'w'] }, 1], ['pair', { contrast: ['s', 'z'] }, 1], ['sym2word', { sounds: [...ALLV, ...ALLC] }, 2], ['word2ipa', { sounds: ALLV }, 2], ['ipa2word', { maxLevel: 'B2', syl: [2, 4] }, 2], ['stress', { syl: [2, 4], maxLevel: 'B2' }, 2], ['dictation', { maxLevel: 'A2', maxUnits: 5 }, 2], ['mcq', { bank: 'c8-all' }, 2], ['mcq', { bank: 'c9-all' }, 1]]],
];
M.forEach(([title, titleTh, mix], i) => add({ id: `c10-${i + 1}`, ch: 10, n: i + 1, kind: 'master', title, titleTh, quiz: mix, quizSize: i === 4 ? 15 : 15,
  practice: [[mix[0][0], mix[0][1], 2], [mix[1][0], mix[1][1], 2]], fill: [['ipa2word', { maxLevel: 'B1', syl: [1, 3] }, 8], ['word2ipa', { sounds: ALLV }, 6]] }));

// ลำดับในบทต่อสำเนียง
for (const lv of L) {
  if (lv.ch === 2) { lv.order = { us: lv.nUs, gb: lv.nGb }; delete lv.nUs; delete lv.nGb; } else lv.order = { us: lv.n, gb: lv.n };
}

/** คลังข้อเขียนตามรหัส (รวม "c8-all" / "c9-all" สำหรับบทรวม) */
function bankOf(id) {
  if (id === 'c8-all' || id === 'c8-10') return Object.values(B.C8).flat();
  if (id === 'c9-all' || id === 'c9-10') return Object.values(B.C9).flat();
  return B.C1[id] || B.C8[id] || B.C9[id] || [];
}
function cardsOf(id) { return B.CARDS[id] || B.STRESS_CARDS[id] || B.C8_CARDS[id] || B.C9_CARDS[id] || null; }

module.exports = { CHAPTERS, LEVELS: L, bankOf, cardsOf };
