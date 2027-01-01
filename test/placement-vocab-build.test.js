'use strict';
/* v1.40.0 สร้างข้อคำศัพท์ในแบบทดสอบวัดระดับ: ครบทุกระดับเสมอ (เดิมบางครั้งขาด 1 ข้อ) · ตัวเลือกไม่ซ้ำกัน (เดิมเจอ "used, used") */
const test = require('node:test');
const assert = require('node:assert');
const P = require('../utils/placement');

// คำสมมติ (ไม่ใช่ข้อมูลผู้เล่น): บางคำชนิดคำหายาก (หาตัวลวงไม่ครบ) + คำสะกดซ้ำต่าง id (เช่น used adj/verb)
function pool() {
  const out = []; let id = 0;
  for (const level of ['A1', 'A2', 'B1', 'B2', 'C1']) {
    for (let i = 0; i < 40; i += 1) out.push({ id: `w${id += 1}`, word: `word${level}${i}`, category: i % 2 ? 'noun' : 'verb', level, definition: `meaning ${level} ${i}`, synonyms: [], senseCount: 1, reviewed: true });
    out.push({ id: `w${id += 1}`, word: 'rareword', category: 'interjection', level, definition: `rare ${level}`, synonyms: [], senseCount: 1, reviewed: true });
    for (let k = 0; k < 4; k += 1) out.push({ id: `w${id += 1}`, word: 'used', category: 'noun', level, definition: `dup ${level} ${k}`, synonyms: [], senseCount: 1, reviewed: true });
  }
  return out;
}

test('ข้อคำศัพท์ครบทุกระดับเสมอ + ตัวเลือกไม่ซ้ำ + เฉลยชี้ตัวเลือกที่ถูก', () => {
  const cand = pool();
  const counts = new Set();
  for (let t = 0; t < 400; t += 1) {
    const qs = P.buildVocabQuestions(cand, Math.random);
    counts.add(qs.length);
    for (const q of qs) {
      assert.strictEqual(new Set(q.choices.map((c) => c.toLowerCase())).size, q.choices.length, `ตัวเลือกซ้ำ: ${q.choices}`);
      assert.ok(Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < q.choices.length);
      const target = cand.find((w) => w.definition === q.prompt);
      assert.strictEqual(q.choices[q.correctIndex], target.word);
    }
  }
  assert.strictEqual(counts.size, 1, `จำนวนข้อไม่คงที่: ${[...counts]}`);
});
