/*
  IPA Quest — ประกอบชุดข้อของแต่ละช่วงในบทเรียน
    practice (Mini Practice 3–5 ข้อ) · quiz (Final Quiz ตาม quizSize · ยอมรับ 10–20) · speak (ข้อฝึกพูด ไม่นับคะแนน)
  caps = { tts: อุปกรณ์อ่านออกเสียงได้, audio: มีไฟล์เสียงเดี่ยวที่อนุมัติแล้ว }
  ถ้าสร้างได้ไม่ครบ ใช้สูตรสำรอง (fill) · ต่ำกว่า MIN_QUIZ = ด่านนี้ยังเล่นไม่ได้บนอุปกรณ์นี้ (แจ้งผู้เล่นตรง ๆ ไม่สร้างข้อปลอม)
*/
'use strict';
const Q = require('./questions');
const C = require('./content');

const MIN_QUIZ = 10; const MAX_QUIZ = 20;
const MIN_PRACTICE = 3; const MAX_PRACTICE = 5;

/** แปลงพารามิเตอร์ (bank: รหัส → รายการข้อตามสำเนียง) */
function resolveMix(mix, accent) {
  return (mix || []).map(([t, p, n]) => [t, p && typeof p.bank === 'string' ? { ...p, bank: C.bankFor(p.bank, accent) } : (p || {}), n]);
}

function practiceSet(lv, accent, caps, extra) {
  const ctx = Q.makeCtx(accent, caps, extra);
  let qs = Q.generate(ctx, resolveMix(lv.practice, accent), lv.practiceSize || 4);
  if (qs.length < MIN_PRACTICE && lv.fill) qs = qs.concat(Q.generate(ctx, resolveMix(lv.fill, accent), (lv.practiceSize || 4) - qs.length));
  return qs.slice(0, MAX_PRACTICE);
}

/** quiz: ห้ามซ้ำกับข้อใน practice (ส่ง used เข้ามา) */
function quizSet(lv, accent, caps, extra, avoidKeys = []) {
  const ctx = Q.makeCtx(accent, caps, extra);
  for (const k of avoidKeys) ctx.disabled.add(k);
  const size = Math.min(MAX_QUIZ, lv.quizSize || 15);
  let qs = Q.generate(ctx, resolveMix(lv.quiz, accent), size);
  if (qs.length < size && lv.fill) qs = qs.concat(Q.generate(ctx, resolveMix(lv.fill, accent), size - qs.length));
  if (qs.length < MIN_QUIZ && avoidKeys.length) {
    // คลังข้อเขียนบางด่านมี 12–13 ข้อ: ถ้าตัดข้อที่ใช้ฝึกไปแล้วไม่พอ ให้ใช้ซ้ำได้ (ดีกว่าแบบทดสอบสั้นกว่าเกณฑ์)
    return quizSet(lv, accent, caps, extra, []);
  }
  return qs;
}

/** ข้อฝึกพูด 1–2 ข้อ (ไม่นับคะแนน · ใช้ได้แม้ไม่มีไมโครโฟน = ฟังต้นแบบอย่างเดียว) */
function speakSet(lv, accent, caps, extra) {
  const ctx = Q.makeCtx(accent, caps, extra);
  const out = [];
  if (lv.sound) { const q = Q.G.speak(ctx, { sound: lv.sound }); if (q) out.push(q); const r = Q.G.read(ctx, { sound: lv.sound }); if (r) out.push(r); }
  else if (lv.contrast) for (const id of lv.contrast) { const r = Q.G.read(ctx, { sound: id }); if (r) out.push(r); }
  else if (lv.speak === 'shadow') {
    const sents = C.bankFor(lv.bank || lv.id, accent).map((it) => it.sentence || it.say).filter((t) => t && /\s/.test(t));
    const q = Q.G.shadow(ctx, { sentences: sents }); if (q) out.push(q);
  } else { const r = Q.G.read(ctx, { maxLevel: 'A2' }); if (r) out.push(r); }
  return out;
}

module.exports = { practiceSet, quizSet, speakSet, resolveMix, MIN_QUIZ, MAX_QUIZ, MIN_PRACTICE };
