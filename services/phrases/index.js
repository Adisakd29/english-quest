/*
  v1.32.0 โหมดเรียน Collocations + Phrasal Verbs — ลำดับเดียวกับ Oxford: เลือกชุด → เรียน → แบบฝึก → ผล → ทบทวน
  ข้อมูล: data/phrase-banks/*.json (ต้นฉบับ scripts/phrases/source.py · หลักฐานใช้จริง scripts/phrases/verify.py → evidence.json)
  - ความคืบหน้าแยกจาก Oxford: phrase_progress (SRS เดียวกับ word_progress)
  - EXP รวมบัญชีเดียวกัน (users.exp) · เกณฑ์เดียวกับการ์ดคำศัพท์ Oxford (utils/leveling.calcReviewExp):
      ถูกครั้งแรก 15 · ทวนถูก 5 · ผิดครั้งแรก 3 · รายการเดิมภายใน 20 ชม. = 0 (กันให้ซ้ำ) · ตอบเร็วผิดมนุษย์ = 0
  - แต่ละข้อในรอบตอบได้ครั้งเดียว (อัปเดตแบบ atomic) · ตรวจคำตอบที่เซิร์ฟเวอร์เท่านั้น (หน้าเว็บไม่ได้รับเฉลยก่อนตอบ)
  - รอบที่ยังไม่จบ → เปิดชุดเดิมอีกครั้ง (หรือรีเฟรช) = เล่นต่อจากข้อเดิม
  ชนิดข้อ — v1.36.1 ทุกข้อเป็นถาม–ตอบ 4 ตัวเลือก (ครบ 10 ข้อต่อรอบ)
    collocations : pick (เลือกคำที่เข้าคู่) · mean (ความหมายของวลีในประโยค)
    phrasal      : mean (ความหมายจากบริบท) · fill (เลือกวลีเติมช่องว่าง)
    เดิมมี type (พิมพ์คำ) / order (เรียงคำ) — รอบเก่าที่ค้างอยู่แสดงข้อเหล่านั้นเป็น 4 ตัวเลือกแทน (LEGACY_MCQ) · build() ยังสร้างได้ (ใช้ทดสอบ/ข้อมูลเดิม)
*/
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const pool = require('../../config/db');
const srs = require('../../utils/srs');
const { calcReviewExp } = require('../../utils/leveling');
const { grantExp } = require('../../utils/exp');

class PhraseError extends Error { constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; } }

const BANKS = {
  collocations: { file: 'collocations.json', th: 'Collocations', sub: 'คำที่มักใช้คู่กัน', types: ['pick', 'mean'] },
  phrasal: { file: 'phrasal-verbs.json', th: 'Phrasal Verbs', sub: 'กริยาวลี · แยกตามความหมาย', types: ['mean', 'fill'] },
};
const TYPE_TH = { pick: 'เลือกคำที่เข้าคู่', type: 'พิมพ์คำจากบริบท', mean: 'ความหมายจากบริบท', fill: 'เลือกวลีเติมช่องว่าง', order: 'เรียงคำ' };
const REVIEW_SIZE = 10;
const COOLDOWN_H = 20;
const SKILL = { collocations: 'collocation', phrasal: 'phrasal' };

/* ------------------------------ โหลด + ตรวจข้อมูล ------------------------------ */
const norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
let DATA = null;
function validate(bank, doc) {
  const ids = new Set(); const errs = [];
  for (const s of doc.sets) {
    if (!/^[a-z0-9-]{3,32}$/.test(s.id)) errs.push(`ชุด ${s.id}: id`);
    if (s.items.length < 8 || s.items.length > 12) errs.push(`ชุด ${s.id}: ต้องมี 8–12 รายการ (มี ${s.items.length})`);
    for (const it of s.items) {
      if (!/^[a-z0-9-]{3,32}$/.test(it.id) || ids.has(it.id)) errs.push(`${it.id}: id ซ้ำ/ผิดรูปแบบ`);
      ids.add(it.id);
      if (!it.th || !it.example || !it.exampleTh) errs.push(`${it.id}: ขาดความหมาย/ตัวอย่าง`);
      if (bank === 'collocations') {
        if (!it.blank.includes('___')) errs.push(`${it.id}: โจทย์ไม่มีช่องว่าง`);
        const acc = new Set(it.accept.map(norm));
        if (it.wrong.some((w) => acc.has(norm(w)))) errs.push(`${it.id}: ตัวลวงอยู่ในคำตอบที่ถูก`);
        if (it.wrong.length < 3) errs.push(`${it.id}: ตัวลวงไม่พอ`);
      } else {
        if (!it.fill.includes('___')) errs.push(`${it.id}: โจทย์เติมคำไม่มีช่องว่าง`);
        if (it.wrong.some((w) => norm(w) === norm(it.verb))) errs.push(`${it.id}: ตัวลวงซ้ำกับคำตอบ`);
        if (it.wrong.length < 3 || new Set(it.wrong.map(norm)).size !== it.wrong.length) errs.push(`${it.id}: ตัวลวงต้องมี 3 ตัวไม่ซ้ำ`);
        if (it.order) {   // v1.36.1 ข้อมูลเรียงคำไม่บังคับแล้ว (ไม่ได้ใช้ในรอบฝึก) — มีอยู่ต้องถูกต้อง
          const chips = it.order.chips.map(norm).sort().join('|');
          if (!it.order.accept.length || it.order.accept.some((a) => a.map(norm).sort().join('|') !== chips)) errs.push(`${it.id}: ลำดับคำตอบไม่ใช่ชิ้นคำชุดเดียวกัน`);
        }
        if (!['sep', 'insep', 'intr', 'clause'].includes(it.sep)) errs.push(`${it.id}: sep`);
      }
    }
  }
  if (errs.length) throw new Error(`[phrases/${bank}] ข้อมูลไม่ผ่าน: ${errs.join(' · ')}`);
}
function load() {
  if (DATA) return DATA;
  DATA = {};
  for (const [bank, b] of Object.entries(BANKS)) {
    const doc = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'data', 'phrase-banks', b.file), 'utf8'));
    validate(bank, doc);
    const items = new Map(); const sets = new Map();
    doc.sets.forEach((s) => { sets.set(s.id, s); s.items.forEach((it) => items.set(it.id, { ...it, setId: s.id })); });
    DATA[bank] = { sets, items, list: doc.sets };
  }
  return DATA;
}
function bankOf(bank) {
  if (!BANKS[bank]) throw new PhraseError('BAD_BANK', 'ไม่รู้จักโหมดนี้', 404);
  return load()[bank];
}
function setOf(bank, setId) {
  const s = bankOf(bank).sets.get(String(setId || ''));
  if (!s) throw new PhraseError('NO_SET', 'ไม่พบชุดนี้', 404);
  return s;
}

/* ------------------------------ สร้างข้อ ------------------------------ */
function seededShuffle(arr, seedStr) {
  let h = 2166136261;
  for (const ch of String(seedStr)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  const rnd = () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/** ความหมายไทยของรายการอื่นเป็นตัวลวง — phrasal: ใส่อีกความหมายของกริยาเดียวกันก่อน (สอนให้แยกความหมายจากบริบท) */
function meaningOptions(bank, it, seed) {
  const all = [...bankOf(bank).items.values()].filter((x) => x.id !== it.id && x.th !== it.th);
  const sameVerb = bank === 'phrasal' ? all.filter((x) => x.verb === it.verb) : [];
  const sameSet = seededShuffle(all.filter((x) => x.setId === it.setId && !sameVerb.includes(x)), `${seed}:m`);
  const pick = [...sameVerb, ...sameSet].slice(0, 3).map((x) => x.th);
  return seededShuffle([it.th, ...pick], `${seed}:mo`);
}
function build(bank, itemId, type, seed) {
  const it = bankOf(bank).items.get(itemId);
  if (!it) return null;
  const s = `${seed}:${itemId}:${type}`;
  if (bank === 'collocations') {
    if (type === 'pick') return { type, item: it, prompt: it.blank, options: seededShuffle([it.accept[0], ...it.wrong.slice(0, 3)], s), answer: it.accept[0] };
    if (type === 'type') return { type, item: it, prompt: it.blank, hint: { first: it.accept[0][0], length: it.accept[0].length }, answer: it.accept[0] };
    if (type === 'mean') return { type, item: it, prompt: it.example, focus: it.phrase, options: meaningOptions(bank, it, s), answer: it.th };
  } else {
    if (type === 'mean') return { type, item: it, prompt: it.example, focus: it.verb, options: meaningOptions(bank, it, s), answer: it.th };
    if (type === 'fill') return { type, item: it, prompt: it.fill, options: seededShuffle([it.verb, ...it.wrong.slice(0, 3)], s), answer: it.verb };
    if (type === 'order' && it.order) {
      const chips = it.order.chips.map((c, i) => ({ i, t: c }));
      let shuffled = seededShuffle(chips, s);
      // อย่าให้ชิ้นคำเรียงถูกตั้งแต่แรก
      if (it.order.accept.some((a) => a.join(' ') === shuffled.map((c) => c.t).join(' '))) shuffled = [...shuffled.slice(1), shuffled[0]];
      return { type, item: it, prompt: it.th, chips: shuffled, answer: it.order.accept[0].join(' ') };
    }
  }
  return null;
}
/** v1.36.1 ข้อในรอบฝึก = 4 ตัวเลือกเสมอ: ชนิดเดิม type → pick · order → fill (รอบที่เริ่มก่อนอัปเดต) */
const LEGACY_MCQ = { type: 'pick', order: 'fill' };
const buildQ = (bank, itemId, type, seed) => build(bank, itemId, LEGACY_MCQ[type] || type, seed);
const keyOf = (itemId, type) => `${itemId}~${type}`;
const parseKey = (k) => { const m = /^([a-z0-9-]{3,32})~([a-z]{3,6})$/.exec(String(k || '')); return m ? { itemId: m[1], type: m[2] } : null; };

/** สิ่งที่ส่งให้หน้าเว็บก่อนตอบ (ไม่มีเฉลย) */
function publicQ(bank, ex, key) {
  const it = ex.item;
  const base = { key, type: ex.type, typeTh: TYPE_TH[ex.type], itemId: it.id, prompt: ex.prompt };
  if (ex.type === 'pick' || ex.type === 'fill') return { ...base, options: ex.options };
  if (ex.type === 'mean') return { ...base, focus: ex.focus, options: ex.options };
  if (ex.type === 'type') return { ...base, hint: ex.hint, meaning: it.th };
  if (ex.type === 'order') return { ...base, chips: ex.chips.map((c) => c.t), verb: it.verb };
  return base;
}
/** ตรวจคำตอบ (ฝั่งเซิร์ฟเวอร์) */
function check(bank, ex, ans) {
  const it = ex.item;
  let correct = false; let given = '';
  if (ex.type === 'type') {
    given = String(ans == null ? '' : ans).slice(0, 60);
    correct = it.accept.some((a) => norm(a) === norm(given));
  } else if (ex.type === 'order') {
    const idx = Array.isArray(ans) ? ans.map(Number) : [];
    const chips = ex.chips.map((c) => c.t); // ดัชนีตามลำดับชิ้นคำที่แสดงบนหน้าเว็บ (สลับแล้ว)
    const ok = idx.length === chips.length && new Set(idx).size === idx.length && idx.every((i) => Number.isInteger(i) && i >= 0 && i < chips.length);
    given = ok ? idx.map((i) => chips[i]).join(' ') : '';
    correct = ok && it.order.accept.some((a) => norm(a.join(' ')) === norm(given));
  } else {
    given = String(ans == null ? '' : ans).slice(0, 120);
    correct = ex.options.includes(given) && given === ex.answer; // ตรงตัวเลือกจริง (norm ตัดอักษรไทยทิ้ง จึงใช้กับตัวเลือกไม่ได้)
  }
  const fb = { correct, given, answer: ex.answer, type: ex.type };
  if (bank === 'collocations') {
    fb.full = it.example; fb.fullTh = it.exampleTh; fb.phrase = it.phrase; fb.th = it.th; fb.note = it.note || null;
    if (ex.type === 'type' || ex.type === 'pick') fb.alsoOk = it.accept.filter((a) => norm(a) !== norm(ex.answer));
  } else {
    fb.full = it.example; fb.fullTh = it.exampleTh; fb.phrase = it.verb; fb.th = it.th; fb.note = it.note || null;
    if (ex.type === 'order') fb.accepted = it.order.accept.map((a) => a.join(' '));
  }
  return fb;
}

/* ------------------------------ ความคืบหน้า + EXP ------------------------------ */
async function record(client, userId, bank, it, correct) {
  const paced = await require('../../utils/answerPace').stamp(userId, client);
  const ex = (await client.query('SELECT * FROM phrase_progress WHERE user_id = $1 AND bank = $2 AND item_id = $3 FOR UPDATE', [userId, bank, it.id])).rows[0];
  const isFirstTimeKnown = correct && !(ex && ex.ever_known);
  const prev = ex ? { reps: ex.srs_reps, ease: ex.srs_ease, interval: ex.srs_interval, lapses: ex.srs_lapses } : null;
  const early = Boolean(ex && correct && !srs.isDue(ex.srs_due_at));
  const next = early ? { ...prev, dueAt: ex.srs_due_at, status: ex.status } : srs.schedule(prev, correct, new Date(), { rating: 'good' });
  const status = correct ? (ex && ex.status === 'known' ? 'known' : (next.status === 'known' ? 'known' : 'learning')) : 'learning';
  await client.query(
    `INSERT INTO phrase_progress (user_id, bank, item_id, set_id, status, times_seen, times_correct, times_wrong, ever_known, last_wrong_at, last_reviewed,
                                  srs_interval, srs_ease, srs_reps, srs_lapses, srs_due_at)
     VALUES ($1, $2, $3, $4, $5, 1, $6, $7, $8, CASE WHEN $9::boolean THEN NOW() END, NOW(), $10, $11, $12, $13, $14)
     ON CONFLICT (user_id, bank, item_id) DO UPDATE SET status = EXCLUDED.status, times_seen = phrase_progress.times_seen + 1,
       times_correct = phrase_progress.times_correct + EXCLUDED.times_correct, times_wrong = phrase_progress.times_wrong + EXCLUDED.times_wrong,
       ever_known = phrase_progress.ever_known OR EXCLUDED.ever_known, last_wrong_at = COALESCE(EXCLUDED.last_wrong_at, phrase_progress.last_wrong_at),
       last_reviewed = NOW(), srs_interval = EXCLUDED.srs_interval, srs_ease = EXCLUDED.srs_ease, srs_reps = EXCLUDED.srs_reps,
       srs_lapses = EXCLUDED.srs_lapses, srs_due_at = EXCLUDED.srs_due_at`,
    [userId, bank, it.id, it.setId, status, correct ? 1 : 0, correct ? 0 : 1, correct, !correct, next.interval, next.ease, next.reps, next.lapses, next.dueAt]);
  await client.query('INSERT INTO answer_events (user_id, skill, item_id, level, correct, source) VALUES ($1, $2, $3, NULL, $4, $5)',
    [userId, SKILL[bank], it.id, correct, 'phrases']);
  // EXP: เกณฑ์เดียวกับการ์ดคำศัพท์ Oxford (กันให้ซ้ำต่อรายการด้วย last_exp_at · cooldown 20 ชม.)
  const onCooldown = Boolean(ex && ex.last_exp_at && Date.now() - new Date(ex.last_exp_at).getTime() < COOLDOWN_H * 3600 * 1000);
  let amount = calcReviewExp({ known: correct, isFirstTimeKnown, alreadyRewarded: Boolean(ex && ex.last_exp_at), onCooldown });
  if (paced && paced.tooFast) amount = 0;
  let g = { gained: 0, levelInfo: null, leveledUp: false };
  if (amount > 0) {
    g = await grantExp(userId, amount, { reason: correct ? (isFirstTimeKnown ? 'phrase_known' : 'phrase_review') : 'phrase_attempt', db: client });
    if (g.gained > 0) await client.query('UPDATE phrase_progress SET last_exp_at = NOW() WHERE user_id = $1 AND bank = $2 AND item_id = $3', [userId, bank, it.id]);
  }
  return { status, exp: g.gained, levelInfo: g.levelInfo, leveledUp: g.leveledUp,
    noExpReason: g.gained > 0 ? null : (paced && paced.tooFast ? 'too_fast' : onCooldown ? 'cooldown' : 'repeat'), nextReviewAt: next.dueAt };
}

/* ------------------------------ ภาพรวม / ชุด ------------------------------ */
async function progressMap(userId, bank) {
  const rows = (await pool.query('SELECT item_id, status, ever_known, times_wrong, last_wrong_at, last_reviewed, srs_due_at FROM phrase_progress WHERE user_id = $1 AND bank = $2', [userId, bank])).rows;
  return new Map(rows.map((r) => [r.item_id, r]));
}
/** รายการที่ควรทบทวน: ตอบผิดและยังไม่ชำนาญ (ผิดล่าสุดก่อน) → ถึงกำหนด SRS */
function reviewIds(bank, prog) {
  const now = Date.now(); const B = bankOf(bank);
  const wrong = [...prog.values()].filter((p) => B.items.has(p.item_id) && p.status === 'learning' && p.last_wrong_at && new Date(p.last_wrong_at).getTime() >= new Date(p.last_reviewed).getTime())
    .sort((a, b) => new Date(b.last_wrong_at || 0) - new Date(a.last_wrong_at || 0)).map((p) => p.item_id);
  const due = [...prog.values()].filter((p) => B.items.has(p.item_id) && p.ever_known && p.srs_due_at && new Date(p.srs_due_at).getTime() <= now && !wrong.includes(p.item_id)).map((p) => p.item_id);
  return [...wrong, ...due];
}
async function overview(userId, bank) {
  const B = bankOf(bank);
  const prog = await progressMap(userId, bank);
  const open = (await pool.query('SELECT id, set_id, items, answers FROM phrase_sessions WHERE user_id = $1 AND bank = $2 AND finished_at IS NULL AND kind = \'set\' ORDER BY id DESC', [userId, bank])).rows;
  const resume = new Map(); open.forEach((r) => { if (!resume.has(r.set_id)) resume.set(r.set_id, { sessionId: Number(r.id), answered: Object.keys(r.answers).length, total: r.items.length }); });
  const sets = B.list.map((s) => {
    const ids = s.items.map((x) => x.id);
    const learned = ids.filter((id) => prog.get(id) && prog.get(id).ever_known).length;
    const mastered = ids.filter((id) => prog.get(id) && prog.get(id).status === 'known').length;
    return { id: s.id, title: s.title, titleEn: s.titleEn, tier: s.tier, tierTh: s.tierTh, total: ids.length, learned, mastered,
      preview: s.items.slice(0, 3).map((x) => x.phrase || x.verb), resume: resume.get(s.id) || null };
  });
  const review = reviewIds(bank, prog);
  return { bank, title: BANKS[bank].th, sub: BANKS[bank].sub, sets, total: B.items.size,
    learned: [...prog.values()].filter((p) => B.items.has(p.item_id) && p.ever_known).length, reviewCount: review.length,
    expRules: { new: 15, review: 5, attempt: 3, cooldownHours: COOLDOWN_H } };
}
/** หน้าเรียน: เนื้อหาเต็มของชุด (ไม่มีโจทย์) */
async function setDetail(userId, bank, setId) {
  const s = setOf(bank, setId);
  const prog = await progressMap(userId, bank);
  const items = s.items.map((it) => {
    const p = prog.get(it.id);
    const st = p ? (p.status === 'known' ? 'known' : p.ever_known ? 'learned' : 'learning') : 'new';
    if (bank === 'collocations') return { id: it.id, phrase: it.phrase, key: it.key, th: it.th, example: it.example, exampleTh: it.exampleTh, note: it.note || null, status: st };
    const demo = it.demo ? demoLines(it) : null;
    return { id: it.id, verb: it.verb, th: it.th, sep: it.sep, sepTh: SEP_TH[it.sep], example: it.example, exampleTh: it.exampleTh, note: it.note || null, demo, status: st,
      otherSenses: [...bankOf(bank).items.values()].filter((x) => x.verb === it.verb && x.id !== it.id).map((x) => ({ id: x.id, th: x.th, setId: x.setId })) };
  });
  return { bank, set: { id: s.id, title: s.title, titleEn: s.titleEn, tier: s.tier, tierTh: s.tierTh }, items };
}
const SEP_TH = { sep: 'แยกได้ — กรรมอยู่กลางหรือท้ายก็ได้ · ถ้าเป็นสรรพนาม (it/them/her) ต้องอยู่กลาง', insep: 'แยกไม่ได้ — กรรมอยู่ท้ายเสมอ',
  intr: 'ไม่มีกรรม — ใช้ได้เลยโดยไม่ต้องมีกรรมตาม', clause: 'มักตามด้วยประโยค (what / when / that ...)' };
/** ตัวอย่างตำแหน่งกรรม: turn down the volume / turn the volume down / turn it down */
function demoLines(it) {
  const [v, ...parts] = it.verb.split(' ');
  const [noun, pron] = it.demo;
  if (it.sep === 'sep') {
    const p = parts.join(' ');
    return [{ text: `${v} ${p} ${noun}`, ok: true }, { text: `${v} ${noun} ${p}`, ok: true }, { text: `${v} ${pron} ${p}`, ok: true }, { text: `${v} ${p} ${pron}`, ok: false }];
  }
  if (it.sep === 'insep') return [{ text: `${it.verb} ${noun}`, ok: true }, { text: `${it.verb} ${pron}`, ok: true }, { text: `${v} ${pron} ${parts.join(' ')}`, ok: false }];
  return null;
}

/* ------------------------------ รอบฝึก ------------------------------ */
function sessionView(bank, row) {
  return { sessionId: Number(row.id), bank, kind: row.kind, setId: row.set_id, finished: Boolean(row.finished_at),
    questions: row.items.map((k) => { const p = parseKey(k); const ex = p && buildQ(bank, p.itemId, p.type, row.seed); return ex ? publicQ(bank, ex, k) : null; }).filter(Boolean),
    answered: Object.fromEntries(Object.entries(row.answers || {}).map(([k, v]) => [k, v.c])) };
}
async function startSet(userId, bank, setId, { restart = false } = {}) {
  const s = setOf(bank, setId);
  const open = (await pool.query("SELECT * FROM phrase_sessions WHERE user_id = $1 AND bank = $2 AND set_id = $3 AND kind = 'set' AND finished_at IS NULL ORDER BY id DESC LIMIT 1", [userId, bank, s.id])).rows[0];
  if (open && !restart) return { ...sessionView(bank, open), resumed: Object.keys(open.answers).length > 0 };
  if (open) await pool.query('UPDATE phrase_sessions SET finished_at = NOW() WHERE id = $1', [open.id]);
  const seed = `${bank}:${userId}:${crypto.randomBytes(6).toString('hex')}`;
  const types = BANKS[bank].types;
  // ทุกรายการในชุด 1 ข้อ · ชนิดข้อหมุนเวียนให้ครบทุกชนิด
  const offset = Math.floor(Math.random() * types.length);
  const items = seededShuffle(s.items.map((it, i) => keyOf(it.id, types[(i + offset) % types.length])), seed);
  const row = (await pool.query('INSERT INTO phrase_sessions (user_id, bank, set_id, kind, seed, items) VALUES ($1, $2, $3, \'set\', $4, $5::jsonb) RETURNING *',
    [userId, bank, s.id, seed, JSON.stringify(items)])).rows[0];
  return { ...sessionView(bank, row), resumed: false };
}
/** ทบทวน: ข้อที่ผิดในรอบที่ระบุ หรือรายการที่ควรทบทวนของโหมดนี้ (ผิดล่าสุด → ถึงกำหนด) · ชนิดข้อต่างจากรอบก่อนถ้าได้ */
async function startReview(userId, bank, { sessionId = null } = {}) {
  bankOf(bank);
  let ids = []; let lastType = {};
  if (sessionId) {
    const src = await sessionOf(userId, sessionId);
    if (src.bank !== bank) throw new PhraseError('BAD_SESSION', 'รอบฝึกไม่ตรงกับโหมดนี้');
    Object.entries(src.answers || {}).forEach(([k, v]) => { const p = parseKey(k); if (p && v.c === false) { ids.push(p.itemId); lastType[p.itemId] = p.type; } });
  } else {
    ids = reviewIds(bank, await progressMap(userId, bank));
  }
  ids = [...new Set(ids)].slice(0, REVIEW_SIZE);
  if (!ids.length) throw new PhraseError('NOTHING_TO_REVIEW', 'ยังไม่มีรายการให้ทบทวน — เล่นชุดใหม่ได้เลย', 404);
  const seed = `${bank}:r:${userId}:${crypto.randomBytes(6).toString('hex')}`;
  const types = BANKS[bank].types;
  const items = seededShuffle(ids.map((id, i) => {
    const t = types[(i + 1) % types.length];
    return keyOf(id, lastType[id] && lastType[id] === t ? types[(types.indexOf(t) + 1) % types.length] : t);
  }), seed);
  const row = (await pool.query('INSERT INTO phrase_sessions (user_id, bank, set_id, kind, seed, items) VALUES ($1, $2, NULL, \'review\', $3, $4::jsonb) RETURNING *',
    [userId, bank, seed, JSON.stringify(items)])).rows[0];
  return { ...sessionView(bank, row), resumed: false };
}
async function sessionOf(userId, sid) {
  const id = Number(sid);
  if (!Number.isInteger(id) || id <= 0) throw new PhraseError('BAD_SESSION', 'รหัสรอบฝึกไม่ถูกต้อง');
  const row = (await pool.query('SELECT * FROM phrase_sessions WHERE id = $1 AND user_id = $2', [id, userId])).rows[0];
  if (!row) throw new PhraseError('NO_SESSION', 'ไม่พบรอบฝึกนี้', 404);
  return row;
}
async function getSession(userId, sid) { const row = await sessionOf(userId, sid); return sessionView(row.bank, row); }

async function answer(userId, sid, key, ans) {
  const row = await sessionOf(userId, sid);
  if (row.finished_at) throw new PhraseError('FINISHED', 'รอบนี้จบแล้ว', 409);
  if (!row.items.includes(key)) throw new PhraseError('NOT_IN_SESSION', 'ข้อนี้ไม่อยู่ในรอบฝึกนี้');
  const p = parseKey(key);
  const ex = buildQ(row.bank, p.itemId, p.type, row.seed);
  if (!ex) throw new PhraseError('GONE', 'ข้อนี้ไม่พร้อมใช้งานแล้ว', 410);
  const fb = check(row.bank, ex, ans);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // ตอบได้ครั้งเดียวต่อข้อ (กดซ้ำ/หลายแท็บ = นับครั้งแรกเท่านั้น)
    const first = (await client.query(
      `UPDATE phrase_sessions SET answers = answers || jsonb_build_object($3::text, jsonb_build_object('c', $4::boolean, 'a', $5::text))
        WHERE id = $1 AND user_id = $2 AND finished_at IS NULL AND NOT (answers ? $3) RETURNING id`, [row.id, userId, key, fb.correct, fb.given])).rowCount === 1;
    fb.counted = first;
    if (first) {
      const r = await record(client, userId, row.bank, ex.item, fb.correct);
      Object.assign(fb, { status: r.status, exp: r.exp, levelInfo: r.levelInfo, leveledUp: r.leveledUp, noExpReason: r.noExpReason });
      if (r.exp > 0) await client.query("UPDATE phrase_sessions SET answers = jsonb_set(answers, ARRAY[$2::text], (answers->$2) || jsonb_build_object('e', $3::int)) WHERE id = $1", [row.id, key, r.exp]);
    } else { fb.exp = 0; fb.noExpReason = 'answered'; }
    await client.query('COMMIT');
  } catch (err) { await client.query('ROLLBACK').catch(() => {}); throw err; } finally { client.release(); }
  return fb;
}

async function finish(userId, sid) {
  const row = await sessionOf(userId, sid);
  if (!row.finished_at) await pool.query('UPDATE phrase_sessions SET finished_at = NOW() WHERE id = $1 AND finished_at IS NULL', [row.id]);
  const ans = row.answers || {};
  const total = row.items.length; const answered = Object.keys(ans).length;
  const correct = Object.values(ans).filter((v) => v.c).length;
  const exp = Object.values(ans).reduce((t, v) => t + (Number(v.e) || 0), 0);   // EXP ที่ได้จริงในรอบนี้ (บันทึกตอนตอบแต่ละข้อ)
  const results = row.items.map((k) => {
    const p = parseKey(k); const ex = p && buildQ(row.bank, p.itemId, p.type, row.seed); if (!ex) return null;
    const a = ans[k];
    return { key: k, itemId: p.itemId, type: ex.type, typeTh: TYPE_TH[ex.type], phrase: ex.item.phrase || ex.item.verb, th: ex.item.th,
      example: ex.item.example, exampleTh: ex.item.exampleTh, answered: Boolean(a), correct: Boolean(a && a.c), given: a ? a.a : null, answer: ex.answer };
  }).filter(Boolean);
  return { sessionId: Number(row.id), bank: row.bank, kind: row.kind, setId: row.set_id, total, answered, correct,
    accuracy: answered ? Math.round((correct / answered) * 100) : 0, exp, results, wrongCount: results.filter((r) => r.answered && !r.correct).length };
}

module.exports = { PhraseError, BANKS, SKILL, TYPE_TH, SEP_TH, LEGACY_MCQ, load, overview, setDetail, startSet, startReview, getSession, answer, finish, build, buildQ, check, parseKey, norm, demoLines };
