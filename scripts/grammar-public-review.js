#!/usr/bin/env node
/*
  ตรวจเนื้อหาแกรมม่าก่อนเผยแพร่บนเว็บสาธารณะ (/learn/grammar) — v1.40.0
    node scripts/grammar-public-review.js status                 สถานะทุกหัวข้อ (approved / changed / pending)
    node scripts/grammar-public-review.js dump <id|A1|A2|…>      พิมพ์เนื้อหาส่วนที่จะเผยแพร่ แบบอ่านตรวจง่าย
    node scripts/grammar-public-review.js approve <id…> --by "ชื่อผู้ตรวจ" [--note "หมายเหตุ"]
                                                                  บันทึกว่าตรวจแล้ว (ผูกกับ sha ของเนื้อหาปัจจุบัน)
    node scripts/grammar-public-review.js revoke <id…>            ถอนการเผยแพร่
  แก้เนื้อหาหัวข้อที่ตรวจแล้ว → สถานะเป็น "changed" และหยุดเผยแพร่เอง จนกว่าจะตรวจและ approve ใหม่
*/
const fs = require('fs');
const GP = require('../services/grammarPublic');
const G = require('../data/grammar-curriculum');

const [cmd, ...rest] = process.argv.slice(2);
const opt = (name) => { const i = rest.indexOf(`--${name}`); return i >= 0 ? rest[i + 1] : null; };
const ids = rest.filter((x, i) => !x.startsWith('--') && !(i > 0 && rest[i - 1].startsWith('--')));
const read = () => { try { return JSON.parse(fs.readFileSync(GP.REVIEW_FILE, 'utf8')); } catch (_) { return { note: '', topics: {} }; } };
const write = (d) => {
  const topics = {}; for (const t of G.TOPICS) if (d.topics[t.id]) topics[t.id] = d.topics[t.id];   // เรียงตามหลักสูตร
  fs.writeFileSync(GP.REVIEW_FILE, `${JSON.stringify({ ...d, topics }, null, 2)}\n`);
};
const expand = (list) => list.flatMap((x) => (G.LEVEL_IDS.includes(x) ? G.TOPICS.filter((t) => t.cefr === x).map((t) => t.id) : [x]));
const strip = (s) => String(s).replace(/\[\[(.+?)\]\]/g, '‹$1›');

function dump(id) {
  const p = GP.publicPart(id);
  if (!p) { console.error(`ไม่พบหัวข้อ ${id}`); process.exitCode = 1; return; }
  const L = [];
  L.push(`### ${p.id} [${p.cefr}] ${p.title} — ${p.titleTh}  sha=${GP.hashOf(p)}`);
  L.push(`สรุป: ${p.summaryTh}`);
  L.push(`คืออะไร: ${strip(p.concept.what)}`);
  p.concept.when.forEach((w) => L.push(`ใช้เมื่อ: ${strip(w)}`));
  L.push(`ทำไม: ${strip(p.concept.why)}`);
  L.push(`สูตร: ${p.structure.formula}`);
  p.structure.rows.forEach((r) => L.push(`  ${r.label} | ${r.formula} | ${strip(r.example)}`));
  p.structure.notes.forEach((n) => L.push(`  หมายเหตุ: ${strip(n)}`));
  p.examples.forEach((e) => L.push(`ตัวอย่าง: ${strip(e.en)} = ${e.th}`));
  p.mistakes.forEach((m) => L.push(`ผิด: ${m.wrong} → ถูก: ${m.right} · ${m.whyTh}`));
  if (p.compare) {
    L.push(`เทียบ: ${p.compare.title}`);
    p.compare.rows.forEach((r) => L.push(`  ${r.label} | A: ${strip(r.a)} | B: ${strip(r.b)}`));
    L.push(`  เคล็ดลับ: ${strip(p.compare.tipTh)}`);
  }
  p.contexts.forEach((c) => { L.push(`บริบท (${c.kind}) ${c.title}`); c.lines.forEach((l) => L.push(`  ${l.speaker ? `${l.speaker}: ` : ''}${strip(l.text)}`)); });
  p.terms.forEach((t) => L.push(`ศัพท์: ${t.en} = ${t.th}`));
  console.log(L.join('\n'));
}

if (cmd === 'status') {
  const s = GP.status(); const n = (k) => s.filter((x) => x.status === k).length;
  s.forEach((x) => console.log(`${x.status.padEnd(8)} ${x.cefr} ${x.id}${x.review ? `  (${x.review.reviewedAt} · ${x.review.by})` : ''}`));
  console.log(`\nเผยแพร่ ${n('approved')} · แก้หลังตรวจ ${n('changed')} · ยังไม่ตรวจ ${n('pending')} · ทั้งหมด ${s.length}`);
} else if (cmd === 'dump') {
  expand(ids).forEach((id, i) => { if (i) console.log(''); dump(id); });
} else if (cmd === 'approve') {
  const by = opt('by');
  if (!by) { console.error('ต้องระบุ --by "ชื่อผู้ตรวจ"'); process.exit(1); }
  const d = read(); const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  for (const id of expand(ids)) {
    const h = GP.hash(id);
    if (!h) { console.error(`ไม่พบหัวข้อ ${id}`); process.exitCode = 1; continue; }
    d.topics[id] = { sha: h, reviewedAt: today, by, ...(opt('note') ? { note: opt('note') } : {}) };
    console.log(`approve ${id} sha=${h}`);
  }
  write(d);
} else if (cmd === 'revoke') {
  const d = read();
  for (const id of expand(ids)) { delete d.topics[id]; console.log(`revoke ${id}`); }
  write(d);
} else {
  console.log('ใช้: status | dump <id|ระดับ> | approve <id…> --by "ชื่อ" [--note ""] | revoke <id…>');
}
