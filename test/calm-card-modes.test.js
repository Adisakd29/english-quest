/* v1.43.0 (รอบ 7) ไพ่ในเต็นท์หลายโหมด — สำรับ 6 คู่ถูกต้องทุกโหมด · ภาพครอปอยู่ในภาพจริง · ประโยคเว้นช่องคำจริง · โหมดแปลก ๆ = meaning */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const MG = require('../services/calm/minigames');

test('ทุกโหมด: 12 ใบ = 6 คู่ (คู่ละ 1 คำอังกฤษ + 1 ใบอีกฝั่ง) · คำไม่ซ้ำ', () => {
  for (const mode of MG.CARD_MODES) {
    for (let r = 0; r < 20; r += 1) {
      const { cards, theme } = MG._dealMode(mode);
      assert.strictEqual(cards.length, 12, mode);
      const byK = new Map(); for (const c of cards) { if (!byK.has(c.k)) byK.set(c.k, []); byK.get(c.k).push(c); }
      assert.strictEqual(byK.size, 6, mode);
      const want = { meaning: 'th', picture: 'pic', sound: 'snd', sentence: 'ex', theme: 'th' }[mode];
      for (const [, pr] of byK) { assert.strictEqual(pr.length, 2); assert.deepStrictEqual(pr.map((c) => c.side).sort(), ['en', want].sort(), mode); }
      const ens = cards.filter((c) => c.side === 'en').map((c) => c.text.toLowerCase());
      assert.strictEqual(new Set(ens).size, 6, `${mode} คำซ้ำ`);
      if (mode !== 'meaning') assert.ok(theme, `${mode} มีชื่อหมวด`);
      for (const c of cards) assert.ok(!c.open && !c.done);
    }
  }
});

test('ภาพ: ครอปจัตุรัสอยู่ในขอบภาพ และไฟล์ภาพมีจริง · ประโยค: เว้นช่องคำนั้นจริง ไม่เผยคำ', () => {
  for (let r = 0; r < 30; r += 1) {
    for (const c of MG._dealMode('picture').cards.filter((x) => x.side === 'pic')) {
      const p = c.pic; assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.s <= p.vw + 1 && p.y + p.s <= p.vh + 1, JSON.stringify(p));
      assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', p.src)), p.src);
    }
    const d = MG._dealMode('sentence').cards;
    for (const c of d.filter((x) => x.side === 'ex')) {
      const w = d.find((x) => x.side === 'en' && x.k === c.k).text;
      assert.ok(c.text.includes('_____'), c.text);
      assert.ok(!new RegExp(`\\b${w}\\b`, 'i').test(c.text), `${w} ยังอยู่ใน "${c.text}"`);
    }
  }
});

test('โหมดที่ไม่รู้จัก = meaning (คำ ↔ ความหมาย)', () => {
  const d = MG._dealMode('hack');
  assert.strictEqual(d.theme, null);
  assert.ok(d.cards.every((c) => c.side === 'en' || c.side === 'th'));
});
