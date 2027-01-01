#!/usr/bin/env node
/*
  v1.29.0 สร้างด่าน Daily Crossword ล่วงหน้า → data/daily-crossword/<YYYY-MM-DD>.json (ไฟล์ละวัน · 2 ระดับ)
    node scripts/daily-crossword-build.js --from 2026-12-04 --days 7 [--write] [--force]
  - ระดับ A = A1–A2 · B = B1–B2 · ระดับละ 6–8 คำ · คำตอบ a–z คำเดียว 3–8 ตัว
  - ธีมต่อวัน = รายชื่อคำที่คัดตามธีม (data/daily-crossword/themes.json) · ผูกคำกับ sense เดียว (ความหมายไทย = คำใบ้หลัก · นิยามอังกฤษ = คำใบ้เสริม · ประโยคตัวอย่าง)
  - ไม่ใช้คำซ้ำข้ามวันในชุดเดียวกัน · seed จากวันที่+ระดับ → สร้างซ้ำได้ผลเดิม
  - ไฟล์ใหม่มีสถานะ review.status = "draft" → เซิร์ฟเวอร์ไม่เปิดให้เล่นจนกว่าจะตรวจแล้วเปลี่ยนเป็น "approved"
  - ไม่เขียนทับไฟล์ที่ approved แล้ว (เว้นแต่ --force)
*/
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Pool } = require('pg');
const G = require('../services/crossword/generator');

const DIR = path.join(__dirname, '..', 'data', 'daily-crossword');
const TIERS = { A: ['A1', 'A2'], B: ['B1', 'B2'] };
// ธีม = รายชื่อคำที่คัดด้วยมือ (data/daily-crossword/themes.json) · ใช้เฉพาะคำที่มีในคลังศัพท์ที่ระดับของด่านจริง
const THEMES = JSON.parse(fs.readFileSync(path.join(DIR, 'themes.json'), 'utf8'));
const POS_OK = new Set(['noun', 'verb', 'adjective', 'adverb']);
// คำที่ตรวจแล้วว่าคำใบ้ไทยกว้าง/กำกวมเกินไปสำหรับ crossword (ตอบได้หลายคำ) — เพิ่มได้หลังตรวจด่าน
const BLOCK = new Set(fs.existsSync(path.join(DIR, 'blocklist.txt'))
  ? fs.readFileSync(path.join(DIR, 'blocklist.txt'), 'utf8').split(/\s+/).map((x) => x.trim().toLowerCase()).filter((x) => x && !x.startsWith('#')) : []);

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const flag = (k) => process.argv.includes(`--${k}`);
const addDays = (d, n) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const seedOf = (s) => crypto.createHash('sha256').update(s).digest().readUInt32BE(0);

function quality(r) {
  const w = String(r.word || '').toLowerCase();
  if (!/^[a-z]{3,8}$/.test(w) || BLOCK.has(w) || !POS_OK.has(r.pos)) return false;
  const th = String(r.th || '').trim(); const en = String(r.en || '').trim(); const ex = String(r.example || '').trim();
  if (th.length < 1 || th.length > 40 || en.length < 12 || en.length > 140) return false;
  if (!ex || !new RegExp(`\\b${w.slice(0, Math.max(3, w.length - 2))}`, 'i').test(ex)) return false;   // ประโยคตัวอย่างต้องมีคำนี้จริง
  return true;
}

async function loadPool(db, tier) {
  const { rows } = await db.query(
    `SELECT s.id AS sense_id, e.headword AS word, s.thai_meaning AS th, s.simple_definition AS en, s.pos, s.cefr, s.topic,
            s.example_sentence AS example, s.example_translation AS example_th
       FROM vocab_senses s JOIN vocab_entries e ON e.id = s.entry_id
      WHERE s.cefr = ANY($1::text[]) AND s.thai_meaning IS NOT NULL AND s.simple_definition IS NOT NULL AND s.example_sentence IS NOT NULL
      ORDER BY s.cefr, e.headword, s.display_order NULLS LAST, s.id`, [TIERS[tier]]);
  // คำที่มีหลายความหมายในระดับเดียวกัน → ใช้ความหมายแรก (display_order) เท่านั้น · คำใบ้ผูกกับ sense นั้น
  const first = new Map();
  for (const r of rows) { const k = String(r.word).toLowerCase(); if (!first.has(k)) first.set(k, { ...r, word: k }); }
  const ok = new Set(G.eligible([...first.values()]).map((x) => x.word));   // ตัดนิยามที่มีตัวคำตอบอยู่
  return [...first.values()].filter((r) => ok.has(r.word) && quality(r));
}

function makeTier(pool, tier, date, dayIndex, used, usedThemes) {
  const list = THEMES[tier];
  for (let k = 0; k < list.length; k += 1) {
    const th = list[(dayIndex + k) % list.length];
    if (usedThemes.has(th.key) && k < list.length - 1) continue;   // ธีมไม่ซ้ำในชุดเดียวกัน (ถ้ายังมีธีมเหลือ)
    const topic = th.key; const allow = new Set(th.words.split(/\s+/));
    const cand = pool.filter((r) => allow.has(r.word) && !used.has(r.word))
      .map((r) => ({ word: r.word, th: r.th.trim(), en: r.en.trim(), pos: r.pos, senseId: r.sense_id, cefr: r.cefr, example: r.example.trim(), exampleTh: (r.example_th || '').trim() }));
    if (cand.length < 10) continue;
    for (let a = 0; a < 12; a += 1) {
    try {
      const pz = G.generate(cand, seedOf(`${date}:${tier}:${topic}:${a}`), {
        min: 6, max: 8, target: 8, maxLen: 8, minPool: 10, tries: 400, compactTries: 120, prefiltered: true,
        keep: ['senseId', 'cefr', 'example', 'exampleTh'],
      });
      const errs = G.validate(pz, { min: 6, max: 8, require: ['th', 'en', 'example'], uniqueClue: true });
      if (errs.length) continue;
      pz.words.forEach((w) => used.add(w.answer)); usedThemes.add(topic);
      return { label: TIERS[tier].join('–'), theme: { key: topic, th: th.th, en: th.en }, rows: pz.rows, cols: pz.cols, words: pz.words };
    } catch (_) { /* seed นี้วางไม่ได้ → ลอง seed ถัดไป */ }
    }
  }
  throw new Error(`สร้างด่าน ${date} ระดับ ${tier} ไม่สำเร็จ`);
}

async function main() {
  const from = arg('from'); const days = Number(arg('days', 7));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from || '')) { console.error('ใช้: --from YYYY-MM-DD [--days 7] [--write] [--force]'); process.exit(2); }
  const db = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/eq_dev' });
  const pools = { A: await loadPool(db, 'A'), B: await loadPool(db, 'B') };
  console.log(`คลังคำที่ใช้ได้: A ${pools.A.length} · B ${pools.B.length}`);
  const used = { A: new Set(), B: new Set() }; const usedThemes = { A: new Set(), B: new Set() };
  // คำ/ธีมที่อยู่ในไฟล์วันอื่นนอกช่วงที่สร้าง (ไม่ใช้คำซ้ำ)
  if (fs.existsSync(DIR)) {
    for (const f of fs.readdirSync(DIR).filter((x) => /^\d{4}-\d{2}-\d{2}\.json$/.test(x) && (x.slice(0, 10) < from || x.slice(0, 10) >= addDays(from, days)))) {
      const d = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
      for (const t of ['A', 'B']) (d.tiers[t] ? d.tiers[t].words : []).forEach((w) => used[t].add(w.answer));
    }
  }
  fs.mkdirSync(DIR, { recursive: true });
  const epoch = Math.round(new Date(`${from}T00:00:00Z`).getTime() / 86400000);
  for (let i = 0; i < days; i += 1) {
    const date = addDays(from, i); const file = path.join(DIR, `${date}.json`);
    if (fs.existsSync(file) && !flag('force')) {
      const cur = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (cur.review && cur.review.status === 'approved') { console.log(`${date} อนุมัติแล้ว — ข้าม (ใช้ --force เพื่อสร้างใหม่)`); for (const t of ['A', 'B']) cur.tiers[t].words.forEach((w) => used[t].add(w.answer)); continue; }
    }
    const out = { date, tiers: {}, review: { status: 'draft', reviewer: null, reviewedAt: null, note: '' } };
    for (const t of ['A', 'B']) out.tiers[t] = makeTier(pools[t], t, date, epoch + i, used[t], usedThemes[t]);
    console.log(`${date}  A[${out.tiers.A.theme.en}] ${out.tiers.A.words.map((w) => w.answer).join(' ')}  |  B[${out.tiers.B.theme.en}] ${out.tiers.B.words.map((w) => w.answer).join(' ')}`);
    if (flag('write')) fs.writeFileSync(file, `${JSON.stringify(out, null, 2)}\n`);
  }
  await db.end();
  if (!flag('write')) console.log('\n(ทดลองเท่านั้น — ใส่ --write เพื่อบันทึกไฟล์)');
}
main().catch((e) => { console.error(e); process.exit(1); });
