#!/usr/bin/env node
/*
  v1.35.1 บันทึกผลตรวจของ "คน" (จาก review-sheet.html) ลงชุดข้อฝึก Q-R
    node scripts/tcas/qrdrill/apply-review.js qrdrill-review.json            → แสดงสรุปอย่างเดียว (ไม่แก้ไฟล์)
    node scripts/tcas/qrdrill/apply-review.js qrdrill-review.json --write    → บันทึก review ลง data/tcas/qrdrill/QR-S*.json
  กติกา:
  - ผลตรวจต้องมาจากแบบตรวจ (kind eq-qrdrill-review · human · blind) มีชื่อผู้ตรวจ และตอบครบทุกข้อ
  - ชุดผ่าน (passed: true) ก็ต่อเมื่อ ผู้ตรวจตอบตรงเฉลยทุกข้อ และไม่มีข้อที่ติ๊กว่ามีปัญหา
  - ชุดที่ไม่ผ่าน: passed: false + รายการข้อที่ต้องแก้ → แก้ใน content.py → build.py → ตรวจใหม่เฉพาะชุดนั้น
  - ไม่เก็บชื่อผู้ตรวจลงไฟล์ข้อสอบ (ไฟล์อยู่ในซอร์สโค้ด) — แสดงชื่อบนหน้าจอตอนรันเท่านั้น
*/
const fs = require('fs');
const path = require('path');

// v1.35.1 ข้อฝึก Q-R แยก 2 สนาม: data/tcas/qrtgat และ data/tcas/qralevel (QRDRILL_DIR = โฟลเดอร์แม่ ใช้ในเทสต์เท่านั้น)
const DATA = process.env.QRDRILL_DIR || path.join(__dirname, '..', '..', '..', 'data', 'tcas');
const DIRS = ['qrtgat', 'qralevel'].map((e) => path.join(DATA, e));
const [file, flag] = process.argv.slice(2);
if (!file) { console.error('ใช้: node scripts/tcas/qrdrill/apply-review.js <ไฟล์ผลตรวจ.json> [--write]'); process.exit(2); }

let R;
try { R = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { console.error('อ่านไฟล์ผลตรวจไม่ได้:', e.message); process.exit(2); }
const fail = (m) => { console.error('ใช้ผลตรวจนี้ไม่ได้:', m); process.exit(1); };
if (!R || R.kind !== 'eq-qrdrill-review' || R.human !== true || R.blind !== true) fail('ไม่ใช่ผลจากแบบตรวจ review-sheet.html');
if (typeof R.reviewer !== 'string' || R.reviewer.trim().length < 2) fail('ไม่มีชื่อผู้ตรวจ');
if (!R.items || typeof R.items !== 'object') fail('ไม่มีคำตอบ');

const sets = DIRS.flatMap((dir) => fs.readdirSync(dir).filter((f) => /^QR-S\d+\.json$/.test(f)).map((f) => ({ f: path.join(dir, f), s: JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) })))
  .sort((a, b) => parseInt(a.s.setId.slice(4), 10) - parseInt(b.s.setId.slice(4), 10));
const missing = [];
for (const { s } of sets) for (const g of s.sections[0].groups) if (!R.items[g.items[0].id]) missing.push(g.items[0].id);
if (missing.length) fail(`ตอบไม่ครบ ${missing.length} ข้อ (${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ' …' : ''})`);

const date = String(R.date || new Date().toISOString()).slice(0, 10);
console.log(`ผู้ตรวจ: ${R.reviewer.trim()} · วันที่ ${date}${flag === '--write' ? '' : ' · (แสดงผลอย่างเดียว ยังไม่บันทึก — เพิ่ม --write เพื่อบันทึก)'}`);
let anyFail = false;
for (const { f, s } of sets) {
  const items = s.sections[0].groups.map((g) => g.items[0]);
  let keyMatch = 0; const problems = [];
  for (const it of items) {
    const r = R.items[it.id];
    // ตรวจกับเฉลยในไฟล์อีกครั้ง (ไม่เชื่อค่า match ที่ส่งมา)
    const ok = Number(r.choice) === it.answer;
    if (ok) keyMatch += 1;
    if (!ok || r.flag) problems.push({ id: it.id, chosen: 'ABCDE'[Number(r.choice)] || '?', key: 'ABCDE'[it.answer], note: String(r.note || '').slice(0, 300) });
  }
  const passed = keyMatch === items.length && problems.length === 0;
  if (!passed) anyFail = true;
  console.log(`${s.setId}: ตรงเฉลย ${keyMatch}/${items.length} · มีปัญหา ${problems.length} → ${passed ? 'ผ่าน' : 'ยังไม่ผ่าน'}`);
  for (const p of problems) console.log(`   - ${p.id}: ตอบ ${p.chosen} / เฉลย ${p.key}${p.note ? ` · ${p.note}` : ''}`);
  if (flag === '--write') {
    s.review = {
      passed, date, total: items.length, keyMatch, agree: keyMatch,
      method: 'ตรวจโดยคน: ผู้ตรวจที่เจ้าของระบบเลือก ทำข้อฝึกทุกข้อโดยไม่เห็นเฉลยผ่านแบบตรวจ review-sheet.html แล้วเทียบเฉลย · ยังไม่ได้ตรวจโดยครูหลายคน',
      ...(problems.length ? { problems } : {}),
    };
    fs.writeFileSync(f, JSON.stringify(s, null, 1));
  }
}
if (flag === '--write') console.log(anyFail ? 'บันทึกแล้ว — มีชุดที่ยังไม่ผ่าน (ไม่แสดงให้ผู้เล่นจนกว่าจะแก้และตรวจใหม่) · รีสตาร์ตเซิร์ฟเวอร์เพื่อเปิดชุดที่ผ่าน' : 'บันทึกแล้ว — ทุกชุดผ่าน · รีสตาร์ตเซิร์ฟเวอร์เพื่อเปิดให้ผู้เล่น');
process.exit(0);
