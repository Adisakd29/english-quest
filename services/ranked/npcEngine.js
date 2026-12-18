/*
  NPC Engine — ตัดสินว่า NPC ตอบอะไร เมื่อไร (ตรรกะล้วน · สุ่มแบบกำหนด seed · ทดสอบได้)

  ไม่ใช่ Math.random() < accuracy อย่างเดียว: โอกาสตอบถูกคิดจาก
    ทักษะของ NPC ในชนิดคำถามนั้น  ×  ความยากของข้อ (CEFR + ชนิด + ความยากเฉพาะข้อ)  ×  จุดอ่อน/ความถนัด
      logit(p) = logit(skill[type]) − SLOPE · (difficulty − reference) + bias
  reference = ระดับของเกม -> NPC ทำได้ตามค่า skill เมื่อเจอข้อที่ยากเท่าระดับเกม เจอข้อยากกว่าก็พลาดมากขึ้นจริง
  ผลชนะ/แพ้ไม่ถูกกำหนดล่วงหน้า: อัตราชนะเป้าหมายได้จากการปรับ skill ของ NPC เท่านั้น
*/
const { mulberry32 } = require('./rng');
const { RULES, NPC_BALANCE, typeRule, questionMsFor } = require('../../config/leagues');

const CEFR_N = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 };
const TYPE_OFFSET = { vocabulary: 0, grammar: 0.2, context: 0.4, reading: 0.6, phrase: 0.2, spell: 0.5 };
const SLOPE = 0.9;

const logit = (p) => Math.log(p / (1 - p));
const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/** ความยากของข้อ (ตัวเลขต่อเนื่อง) */
function itemDifficulty(q) {
  return (CEFR_N[q.cefr] || 1) + (TYPE_OFFSET[q.type] || 0) + (q.difficultyAdj || 0);
}

/** โอกาสที่ NPC ตอบข้อนี้ถูก */
function correctProbability(npc, q, matchCefr) {
  // v1.38.0 ข้อพิมพ์คำ: ใช้ทักษะคำศัพท์ × botAccuracy (นึกคำเองยากกว่าเลือกจาก 4 ตัวเลือก)
  const base = npc.skills[q.type] ?? npc.skills.vocabulary;
  const skill = clamp(q.type === 'spell' ? base * (typeRule(q).botAccuracy || 1) : base, 0.05, 0.98);
  const reference = (CEFR_N[matchCefr] || CEFR_N[q.cefr] || 1) + (TYPE_OFFSET[q.type] || 0);
  let bias = 0;
  if (npc.preferred === q.type) bias += 0.15;   // ถนัด
  if (npc.weakness === q.type) bias -= 0.15;    // จุดอ่อน
  return clamp(sigmoid(logit(skill) - SLOPE * (itemDifficulty(q) - reference) + bias), 0.03, 0.99);
}

/** เวลาตอบ: กระจายแบบสามเหลี่ยมในช่วงของ NPC + ข้อยากใช้เวลามากขึ้น + มีบางข้อลังเล */
function responseTime(npc, q, matchCefr, rng) {
  const [lo, hi] = npc.responseMs;
  let t = lo + (hi - lo) * ((rng() + rng()) / 2);
  const reference = (CEFR_N[matchCefr] || 1) + (TYPE_OFFSET[q.type] || 0);
  t *= 1 + 0.12 * Math.max(0, itemDifficulty(q) - reference);
  // v1.38.0 เวลาตามชนิดข้อ (config/leagues TYPE_RULES.botPace): อ่านประโยค/บทอ่านช้ากว่า · พิมพ์คำ + เวลาต่อตัวอักษร
  const rule = typeRule(q);
  t *= rule.botPace || 1;
  if (q.type === 'spell' && q.hint) t += (rule.botPerLetterMs || 0) * q.hint.length;
  if (rng() < (npc.hesitate ?? 0.08)) t *= 1.35;  // ลังเลบางข้อ (บางสไตล์ลังเลบ่อย/แทบไม่ลังเล)
  return Math.round(clamp(t, lo * 0.85, questionMsFor(q) - 600));
}

/** ความคล้ายของสองข้อความ (ใช้เลือกตัวลวงที่ "ใกล้เคียง" เวลาพลาด) */
function similarity(a, b) {
  const x = String(a).toLowerCase(); const y = String(b).toLowerCase();
  let prefix = 0;
  while (prefix < x.length && prefix < y.length && x[prefix] === y[prefix]) prefix += 1;
  return prefix * 2 - Math.abs(x.length - y.length);
}

function chooseWrong(npc, q, rng) {
  if (q.type === 'spell') return 1;   // v1.38.0 ข้อพิมพ์: 1 = พิมพ์ผิด (0 = ถูก)
  const wrong = q.choices.map((c, i) => i).filter((i) => i !== q.correctIndex);
  if (npc.mistakePattern === 'first') return wrong[0];
  if (npc.mistakePattern === 'near') {
    const correct = q.choices[q.correctIndex];
    const ranked = [...wrong].sort((a, b) => similarity(q.choices[b], correct) - similarity(q.choices[a], correct));
    return rng() < 0.6 ? ranked[0] : ranked[Math.floor(rng() * ranked.length)];
  }
  return wrong[Math.floor(rng() * wrong.length)];
}

/** แผนคำตอบของ NPC ทั้งเกม (สร้างตอนเริ่มเกม เก็บฝั่งเซิร์ฟเวอร์เท่านั้น)
 *  opts.assist = ลดความแม่นยำเพิ่ม (0–0.2) เมื่อผู้เล่นแพ้ติดกัน (matchService ส่งมา) */
function planAnswers(npc, questions, matchCefr, seed, opts = {}) {
  const rng = mulberry32(seed ^ 0x5bd1e995);
  // "ฟอร์มวันนี้": คู่แข่งคนเดิมไม่ได้เล่นเหมือนกันทุกเกม (เฉลี่ยแล้วเท่าเดิม — แค่แกว่งขึ้นลงเล็กน้อยตามสไตล์)
  const formRng = mulberry32(seed ^ 0x2c1b3c6d);
  const amp = npc.form ?? 0;
  const form = amp ? (formRng() - 0.5) * 2 * amp : 0;
  const pace = amp ? 1 + (formRng() - 0.5) * 0.3 : 1;
  // v1.15.0: ปรับสมดุลตามแรงค์ (config/leagues.js · NPC_BALANCE) + ช่วยเมื่อแพ้ติดกัน
  const ease = (NPC_BALANCE.ease[npc.league] || 0) + clamp(Number(opts.assist) || 0, 0, 0.2);
  const slow = NPC_BALANCE.slow[npc.league] || 1;
  // curve: ความแม่นยำไล่ตามข้อ (เริ่มช้าแล้วร้อนแรง / เปิดแรงแล้วแผ่ว) — ไม่มี = คงที่ทั้งเกม (แบบเดิม)
  const curveAt = (i) => (npc.curve ? npc.curve[0] + (npc.curve[1] - npc.curve[0]) * (questions.length > 1 ? i / (questions.length - 1) : 0) : 0);
  const probs = [];
  const plan = questions.map((q, i) => {
    const p = clamp(correctProbability(npc, q, matchCefr) + form + curveAt(i) - ease, 0.03, 0.99);
    probs.push(p);
    const correct = rng() < p;
    return {
      choiceIndex: correct ? q.correctIndex : chooseWrong(npc, q, rng),
      correct,
      responseMs: Math.round(clamp(responseTime(npc, q, matchCefr, rng) * pace * slow, npc.responseMs[0] * 0.75, questionMsFor(q) - 600)),
    };
  });
  // ไม่มีบอทตอบถูกหมด: ถ้าพลาดน้อยกว่าเกณฑ์ → ให้พลาดข้อที่ยากที่สุดสำหรับบอท (โอกาสถูกต่ำสุด) · กำหนดได้ด้วย seed
  if (questions.length >= 5) {
    const need = (['guardian', 'apex'].includes(npc.role) ? NPC_BALANCE.minMisses.guardian : NPC_BALANCE.minMisses.npc)
      - plan.filter((x) => !x.correct).length;
    if (need > 0) {
      plan.map((x, i) => i).filter((i) => plan[i].correct).sort((a, b) => probs[a] - probs[b] || a - b).slice(0, need)
        .forEach((i) => { plan[i] = { ...plan[i], correct: false, choiceIndex: chooseWrong(npc, questions[i], rng) }; });
    }
  }
  return plan;
}

module.exports = { planAnswers, correctProbability, responseTime, itemDifficulty, CEFR_N, TYPE_OFFSET };
