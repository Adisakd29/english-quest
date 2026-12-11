/*
  IPA Quest — ตรวจหลักสูตรแบบ dry-run: สร้างชุดข้อทุกด่าน × ทุกสำเนียง × สภาพอุปกรณ์ หลายรอบ
  ตรวจ: จำนวนข้อ (quiz 10–20 · practice 3–5) · ตัวเลือกไม่ซ้ำ · มีเฉลยข้อเดียว · มีคำอธิบาย · key ไม่ซ้ำ · ไม่มีข้อผิดพลาดจากตัวสร้าง
  ใช้: node scripts/ipa-quest/validate.js [รอบ=6] → data/ipa/quest/report.json + สรุปบนจอ
*/
'use strict';
const fs = require('fs');
const path = require('path');
const C = require('../../services/ipaQuest/content');
const R = require('../../services/ipaQuest/rounds');

const RUNS = Number(process.argv[2] || 6);
const CAPS = { full: { tts: true, audio: true }, ttsOnly: { tts: true, audio: false }, silent: { tts: false, audio: false } };
const allAudio = () => true;

function checkQ(q, problems, where) {
  if (q.skill === 'speaking') return;
  if (q.type === 'build' || q.type === 'dictation') {
    if (!q.tiles || q.tiles.length < q.slots) problems.push(`${where} ${q.key}: tiles < slots`);
    if (!q.answerSeq || !q.answerSeq.length) problems.push(`${where} ${q.key}: no answerSeq`);
  } else {
    const texts = (q.options || []).map((o) => o.text);
    if (texts.length < 2) problems.push(`${where} ${q.key}: options < 2`);
    if (new Set(texts).size !== texts.length) problems.push(`${where} ${q.key}: duplicate option`);
    if (!texts.length || !q.options.some((o) => o.key === q.answer)) problems.push(`${where} ${q.key}: answer missing`);
  }
  if (!q.explain) problems.push(`${where} ${q.key}: no explanation`);
  if (!q.prompt) problems.push(`${where} ${q.key}: no prompt`);
}

const report = { generatedAt: new Date().toISOString(), runs: RUNS, accents: {}, problems: [] };
for (const accent of ['us', 'gb']) {
  const levels = C.levelsFor(accent);
  const acc = { levels: levels.length, byChapter: {}, rows: [] };
  for (const lv of levels) {
    acc.byChapter[lv.ch] = (acc.byChapter[lv.ch] || 0) + 1;
    const row = { id: lv.id, ch: lv.ch, quizSize: lv.quizSize };
    for (const [capName, caps] of Object.entries(CAPS)) {
      const extra = { audioOk: caps.audio ? allAudio : () => false };
      let qMin = 99; let qMax = 0; let pMin = 99; let pMax = 0; let unique = new Set(); const types = {};
      for (let r = 0; r < RUNS; r += 1) {
        let p; let q;
        try {
          p = R.practiceSet(lv, accent, caps, extra);
          q = R.quizSet(lv, accent, caps, extra, p.map((x) => x.key));
        } catch (e) { report.problems.push(`${accent} ${lv.id} ${capName}: THROW ${e.message}`); continue; }
        const keys = q.map((x) => x.key);
        if (new Set(keys).size !== keys.length) report.problems.push(`${accent} ${lv.id} ${capName}: duplicate key in quiz`);
        q.forEach((x) => { checkQ(x, report.problems, `${accent} ${lv.id}`); unique.add(x.key); types[x.type] = (types[x.type] || 0) + 1; });
        p.forEach((x) => checkQ(x, report.problems, `${accent} ${lv.id} practice`));
        qMin = Math.min(qMin, q.length); qMax = Math.max(qMax, q.length); pMin = Math.min(pMin, p.length); pMax = Math.max(pMax, p.length);
      }
      row[capName] = { quiz: [qMin, qMax], practice: [pMin, pMax], uniqueQuestions: unique.size, types };
      if (qMin < R.MIN_QUIZ) report.problems.push(`${accent} ${lv.id} ${capName}: quiz only ${qMin}`);
      if (pMin < R.MIN_PRACTICE) report.problems.push(`${accent} ${lv.id} ${capName}: practice only ${pMin}`);
    }
    const sp = R.speakSet(lv, accent, CAPS.full, { audioOk: allAudio });
    row.speak = sp.map((x) => x.type);
    acc.rows.push(row);
  }
  report.accents[accent] = acc;
}
// สรุปจำนวน "ข้อที่ต่างกันจริง" ที่ระบบสร้างได้ (ประมาณจากหลายรอบ)
for (const a of Object.keys(report.accents)) {
  const rows = report.accents[a].rows;
  report.accents[a].distinctQuizQuestionsSeen = rows.reduce((s, r) => s + r.ttsOnly.uniqueQuestions, 0);
}
const out = path.join(__dirname, '..', '..', 'data', 'ipa', 'quest', 'report.json');
fs.writeFileSync(out, JSON.stringify(report, null, 1));
for (const [a, acc] of Object.entries(report.accents)) {
  console.log(`${a}: ${acc.levels} levels`, JSON.stringify(acc.byChapter), 'distinct quiz Qs seen (ttsOnly):', acc.distinctQuizQuestionsSeen);
}
const uniq = [...new Set(report.problems)];
console.log(`problems: ${report.problems.length} (${uniq.length} unique)`);
uniq.slice(0, 60).forEach((p) => console.log('  ', p));
