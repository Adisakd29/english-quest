#!/usr/bin/env node
/*
  v1.28.1 ตรวจ "แบบทดสอบท้ายบท" แกรมม่า (4 ตัวเลือก 10 ข้อ ง่าย → ยาก)
  node scripts/grammar-quiz-validate.js <quiz.json ...>     (ไฟล์ละ 1 หัวข้อ: { topicId, items: [...] })
  node scripts/grammar-quiz-validate.js --topics             (ตรวจ quiz ในไฟล์หัวข้อทั้งหมด data/grammar-curriculum/topics)
  กติกา:
   - 10 ข้อ · type 'mc' · id = <topicId>-q01 … q10 · difficulty เรียง 1,1,1,2,2,2,2,3,3,3
   - question มีช่องว่าง ___ หรือเป็นคำถาม (ลงท้าย ?) · ตัวเลือก 4 ตัว ไม่ซ้ำ ไม่ว่าง · answer 0–3
   - whyNot ครบทุกตัวเลือกที่ผิด (ภาษาไทย) · explainTh ภาษาไทย · ห้าม all/none of the above
   - ตัวเลือกที่ถูกไม่เป็นตัวที่ยาวที่สุดเกิน 4 ใน 10 ข้อ · ตำแหน่งเฉลยไม่ซ้ำตำแหน่งเดียวเกิน 4 ข้อ
   - ไม่ซ้ำกับโจทย์ในแบบฝึกเดิมของหัวข้อ (practice) และไม่ซ้ำกันเองข้ามหัวข้อ
*/
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, '..', 'data', 'grammar-curriculum', 'topics');
const LADDER = [1, 1, 1, 2, 2, 2, 2, 3, 3, 3];
const TH = /[฀-๿]/;
const canon = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function validateQuiz(topicId, items, { practice = [] } = {}) {
  const errs = [];
  const e = (m) => errs.push(`${topicId}: ${m}`);
  if (!Array.isArray(items) || items.length !== 10) { e(`ต้องมี 10 ข้อ (มี ${Array.isArray(items) ? items.length : 0})`); return errs; }
  const pq = new Set(practice.map((p) => canon(p.question || p.sentence || p.source || '')).filter(Boolean));
  const pos = [0, 0, 0, 0]; let longest = 0; const seen = new Set();
  items.forEach((it, i) => {
    const w = `ข้อ ${i + 1} (${it.id})`;
    const id = `${topicId}-q${String(i + 1).padStart(2, '0')}`;
    if (it.id !== id) e(`${w}: id ต้องเป็น ${id}`);
    if (it.type !== 'mc') e(`${w}: type ต้องเป็น mc`);
    if (it.difficulty !== LADDER[i]) e(`${w}: difficulty ต้องเป็น ${LADDER[i]} (ง่าย 3 · กลาง 4 · ยาก 3 เรียงตามลำดับ)`);
    const q = String(it.question || '').trim();
    if (q.length < 8) e(`${w}: โจทย์สั้นเกินไป`);
    if (!/_{3,}/.test(q) && !/\?\s*$/.test(q)) e(`${w}: โจทย์ต้องมีช่องว่าง ___ หรือเป็นคำถาม`);
    if (pq.has(canon(q))) e(`${w}: โจทย์ซ้ำกับแบบฝึกเดิมของหัวข้อ`);
    if (seen.has(canon(q))) e(`${w}: โจทย์ซ้ำกันเองในชุด`);
    seen.add(canon(q));
    const ch = it.choices;
    if (!Array.isArray(ch) || ch.length !== 4 || ch.some((c) => typeof c !== 'string' || !c.trim())) { e(`${w}: ต้องมีตัวเลือก 4 ตัว (ข้อความ)`); return; }
    if (new Set(ch.map(canon)).size !== 4) e(`${w}: ตัวเลือกซ้ำกัน`);
    if (ch.some((c) => /\b(all|none|both) of the above\b/i.test(c))) e(`${w}: ห้าม all/none of the above`);
    if (!Number.isInteger(it.answer) || it.answer < 0 || it.answer > 3) { e(`${w}: answer ต้องเป็น 0–3`); return; }
    pos[it.answer] += 1;
    const L = ch.map((c) => c.length); const mx = Math.max(...L);
    if (L[it.answer] === mx && L.filter((x) => x === mx).length === 1) longest += 1;
    if (!TH.test(it.explainTh || '')) e(`${w}: explainTh ต้องเป็นภาษาไทย`);
    const wn = it.whyNot || {};
    for (let k = 0; k < 4; k += 1) if (k !== it.answer && !TH.test(wn[k] || wn[String(k)] || '')) e(`${w}: whyNot ต้องอธิบายตัวเลือก ${k} (ภาษาไทย)`);
    if (wn[it.answer] || wn[String(it.answer)]) e(`${w}: whyNot ห้ามมีคำอธิบายของตัวเลือกที่ถูก`);
  });
  if (longest > 4) e(`ตัวเลือกที่ถูกเป็นตัวที่ยาวที่สุด ${longest}/10 ข้อ (ไม่เกิน 4) — เดาได้จากความยาว`);
  if (Math.max(...pos) > 4) e(`ตำแหน่งเฉลยกระจุก (A-D = ${pos.join('/')}) — ไม่เกิน 4 ข้อต่อตำแหน่ง`);
  return errs;
}

function crossCheck(quizzes) {
  const errs = []; const seen = new Map();
  for (const { topicId, items } of quizzes) for (const it of items || []) {
    const k = canon(it.question);
    if (seen.has(k) && seen.get(k) !== topicId) errs.push(`${topicId}: ${it.id} โจทย์ซ้ำกับหัวข้อ ${seen.get(k)}`);
    seen.set(k, topicId);
  }
  return errs;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  let quizzes;
  if (args[0] === '--topics') {
    quizzes = fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => { const c = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); return { topicId: f.replace(/\.json$/, ''), items: c.quiz, practice: c.practice || [] }; });
  } else {
    quizzes = args.map((f) => {
      const q = JSON.parse(fs.readFileSync(f, 'utf8'));
      const tf = path.join(DIR, `${q.topicId}.json`);
      return { topicId: q.topicId, items: q.items, practice: fs.existsSync(tf) ? JSON.parse(fs.readFileSync(tf, 'utf8')).practice || [] : [] };
    });
  }
  let bad = 0;
  for (const q of quizzes) {
    const errs = validateQuiz(q.topicId, q.items, q);
    if (errs.length) { bad += 1; errs.forEach((x) => console.log('  ✗', x)); } else console.log(`${q.topicId}: OK`);
  }
  const cx = crossCheck(quizzes);
  cx.forEach((x) => console.log('  ✗', x));
  console.log(`ข้ามหัวข้อ: ${cx.length ? 'ซ้ำ' : 'OK'} · ${quizzes.length - bad}/${quizzes.length} หัวข้อผ่าน`);
  process.exit(bad || cx.length ? 1 : 0);
}
module.exports = { validateQuiz, crossCheck, LADDER };
