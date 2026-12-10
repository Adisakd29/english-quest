/*
  v1.30.0 ฝึกออกเสียงตาม IPA (#/ipa)
  กิจกรรม (เจ้าของเลือกครบ 4 แบบ · 5 ธ.ค. 2569):
    lesson  บทเรียนเสียงทีละเสียง — วิธีออกเสียง (ไทย) · จุดที่คนไทยมักพลาด · คำตัวอย่าง + คู่คำเสียงใกล้กันจากคลังศัพท์
    pair    ฟังแล้วเลือกคำจากคู่เสียงใกล้กัน (minimal pair เช่น sheep / cheap) — 2 ตัวเลือกตามธรรมชาติของแบบฝึกนี้
    read    อ่าน IPA แล้วเลือกคำ (5 ตัวเลือก)
    write   ดูคำแล้วเลือก IPA ที่ถูก (5 ตัวเลือก · ตัวลวง = เปลี่ยนเสียงที่สับสนบ่อย 1 เสียง)
    speak   พูดตาม — เบราว์เซอร์แปลงเสียงเป็นข้อความ (Web Speech API ฟรี) แล้วเซิร์ฟเวอร์ตรวจว่าฟังออกเป็นคำนั้นไหม
            (ไม่ใช่การวิเคราะห์หน่วยเสียงแบบครูตรวจ · ไม่รับไฟล์เสียง · ข้อความที่ได้ยินใช้ตรวจแล้วทิ้ง)
  - คำและ IPA มาจากคลังศัพท์ A1–B2 (vocab_senses.ipa · CMU สำเนียงอเมริกัน) · คำแปลไทยจากคลังเดียวกัน
  - เฉลยอยู่ฝั่งเซิร์ฟเวอร์ · ตอบได้ครั้งเดียวต่อข้อ (พูดได้ 3 ครั้ง)
  - EXP: ถูก 1 (พูดผ่าน 2) · เพดาน 30 EXP/วัน (reason ipa) · ไม่มี Coin
*/
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const pool = require('../../config/db');
const { grantExp, earnedToday } = require('../../utils/exp');
const SC = require('../../public/js/speak-score');
const P = require('./phonemes');

const CFG = { perSession: 8, mixSession: 10, expCorrect: 1, expSpeak: 2, dailyCap: 30, speakTries: 3, levels: ['A1', 'A2', 'B1', 'B2'] };
const KINDS = ['pair', 'read', 'write', 'speak'];
const KIND_TH = { lesson: 'บทเรียน', pair: 'ฟังแยกคู่เสียง', read: 'อ่าน IPA เลือกคำ', write: 'ดูคำเลือก IPA', speak: 'พูดตาม' };

class IpaError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}
const E = (s, m, c) => new IpaError(s, m, c);

const CONTENT = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'data', 'ipa', 'sounds.json'), 'utf8'));
const SOUNDS = CONTENT.sounds;
const BY_ID = new Map(SOUNDS.map((s) => [s.id, s]));
const BY_IPA = new Map(SOUNDS.map((s) => [s.ipa, s]));
// เสียงที่สับสนกันได้ (ใช้ทั้งหาคู่คำ และสร้างตัวลวง IPA) — สมมาตร
const CONFUSE = new Map();
for (const s of SOUNDS) for (const c of s.confuse) {
  if (!CONFUSE.has(s.ipa)) CONFUSE.set(s.ipa, new Set());
  if (!CONFUSE.has(c)) CONFUSE.set(c, new Set());
  CONFUSE.get(s.ipa).add(c); CONFUSE.get(c).add(s.ipa);
}
CONFUSE.set('i', new Set(['ɪ', 'iː'])); CONFUSE.set('u', new Set(['ʊ', 'uː']));

const rand = (n) => crypto.randomInt(n);
const shuffle = (a) => { const x = a.slice(); for (let i = x.length - 1; i > 0; i -= 1) { const j = rand(i + 1); [x[i], x[j]] = [x[j], x[i]]; } return x; };
const pick = (a) => a[rand(a.length)];
const KEYS = ['a', 'b', 'c', 'd', 'e'];

/* ---------------- คลังคำ (โหลดครั้งเดียว) ---------------- */
let IX = null;
async function index() {
  if (IX) return IX;
  const { rows } = await pool.query(
    `SELECT lower(e.headword) AS word, s.ipa, s.cefr, s.thai_meaning AS th, s.pos
       FROM vocab_senses s JOIN vocab_entries e ON e.id = s.entry_id
      WHERE s.ipa IS NOT NULL AND s.cefr = ANY($1::text[]) AND e.headword ~ '^[a-z]{2,12}$'
      ORDER BY array_position($1::text[], s.cefr::text), s.id`, [CFG.levels]);
  const words = new Map();
  for (const r of rows) {
    const toks = P.tokenize(r.ipa);
    if (!toks) continue;
    const cur = words.get(r.word);
    if (cur) { cur.ipas.add(toks.join('')); continue; }
    words.set(r.word, { word: r.word, ipa: P.normalizeIpa(r.ipa), toks, key: toks.join(''), cefr: r.cefr, th: String(r.th || '').split(/[,;]/)[0].trim().slice(0, 40), ipas: new Set([toks.join('')]) });
  }
  const list = [...words.values()];
  const byKey = new Map();   // คำพ้องเสียง (IPA เดียวกัน)
  for (const w of list) for (const k of w.ipas) { if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(w.word); }
  const bySound = new Map(SOUNDS.map((s) => [s.ipa, []]));
  for (const w of list) for (const t of new Set(w.toks)) if (bySound.has(t)) bySound.get(t).push(w);
  // คู่คำเสียงใกล้กัน: ยาวเท่ากัน ต่างกัน 1 หน่วยเสียง และเป็นคู่ที่สับสนกันจริง
  const pairs = new Map();   // "a|b" (เรียง) → [[w1, w2, pos]]
  const buckets = new Map();
  for (const w of list) {
    for (let i = 0; i < w.toks.length; i += 1) {
      const k = `${w.toks.length}|${i}|${w.toks.slice(0, i).join('')}|${w.toks.slice(i + 1).join('')}`;
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push([w, w.toks[i], i]);
    }
  }
  for (const arr of buckets.values()) {
    if (arr.length < 2) continue;
    for (let x = 0; x < arr.length; x += 1) for (let y = x + 1; y < arr.length; y += 1) {
      const [w1, a, pos] = arr[x]; const [w2, b] = arr[y];
      if (a === b || !CONFUSE.has(a) || !CONFUSE.get(a).has(b) || w1.key === w2.key) continue;
      const k = [a, b].sort().join('|');
      if (!pairs.has(k)) pairs.set(k, []);
      if (!pairs.get(k).some((p) => p[0].word === w1.word && p[1].word === w2.word)) pairs.get(k).push([w1, w2, pos]);
    }
  }
  IX = { words, list, byKey, bySound, pairs };
  return IX;
}
const pairsFor = (ix, ipa) => [...ix.pairs.entries()].filter(([k]) => k.split('|').includes(ipa)).flatMap(([k, v]) => v.map((p) => ({ contrast: k.split('|'), p })));
const homophones = (ix, w) => new Set([...w.ipas].flatMap((k) => ix.byKey.get(k) || []));

/** คำตัวอย่างของเสียง: ระดับต่ำก่อน · สั้น · หลากหลายตำแหน่ง */
function examples(ix, ipa, n = 8) {
  const s = BY_IPA.get(ipa);
  const anchor = s && s.ex ? ix.words.get(s.ex) : null;   // คำหลักที่เลือกเอง (sounds.json ex)
  const ws = (ix.bySound.get(ipa) || []).filter((w) => w.th && w !== anchor);
  // ระดับต่ำก่อน · สั้น · เสียงเป้าหมายอยู่ต้นคำหรือในพยางค์ที่เน้น (ได้ยินชัด)
  const stressed = (w) => { const m = /ˈ([^ˈˌ]*)/.exec(w.ipa); const t = m ? P.tokenize(m[1]) : null; return t ? t.includes(ipa) : true; };
  const score = (w) => CFG.levels.indexOf(w.cefr) * 3 + Math.abs(w.toks.length - 4) + (w.toks.indexOf(ipa) === 0 ? -1 : 0) + (stressed(w) ? 0 : 3);
  const rest = ws.slice().sort((a, b) => score(a) - score(b));
  return (anchor ? [anchor, ...rest] : rest).slice(0, n);
}

function available(ix, s) {
  const nPairs = pairsFor(ix, s.ipa).length;
  const nWords = (ix.bySound.get(s.ipa) || []).length;
  return { pair: nPairs >= 3, read: nWords >= 6, write: nWords >= 6, speak: nWords >= 6 };
}

/* ---------------- สร้างข้อ ---------------- */
const view = (w) => ({ word: w.word, ipa: P.display(w.ipa), th: w.th, cefr: w.cefr });
function opts(list, rightIdx) {
  const keys = KEYS.slice(0, list.length);
  return { options: list.map((text, i) => ({ key: keys[i], text })), answerKey: keys[rightIdx] };
}
function qPair(ix, s, used) {
  const all = shuffle(pairsFor(ix, s.ipa)).filter(({ p }) => !used.has(p[0].word) && !used.has(p[1].word));
  if (!all.length) return null;
  const { contrast, p } = all[0];
  const [w1, w2] = p; const target = rand(2) ? w1 : w2;
  used.add(w1.word); used.add(w2.word);
  const order = shuffle([w1, w2]);
  return { kind: 'pair', sound: s.id, say: target.word, contrast: contrast.map((c) => `/${c}/`), ...opts(order.map((w) => w.word), order.indexOf(target)),
    reveal: { words: order.map(view), target: target.word } };
}
function nearWords(ix, w, n) {
  const homo = homophones(ix, w);
  const dist = (a, b) => {   // ระยะแก้ไขระดับหน่วยเสียง
    const m = a.length; const k = b.length; const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(k).fill(0)]);
    for (let j = 1; j <= k; j += 1) d[0][j] = j;
    for (let i = 1; i <= m; i += 1) for (let j = 1; j <= k; j += 1) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][k];
  };
  const cand = ix.list.filter((x) => !homo.has(x.word) && x.key !== w.key && Math.abs(x.toks.length - w.toks.length) <= 1)
    .map((x) => [x, dist(x.toks, w.toks)]).filter(([, d]) => d <= 2).sort((a, b) => a[1] - b[1] || rand(3) - 1);
  const out = []; const seenKey = new Set([w.key]);
  for (const [x] of cand) { if (out.length >= n) break; if (seenKey.has(x.key)) continue; seenKey.add(x.key); out.push(x); }
  return out;
}
function targetWord(ix, s, used) {
  const ws = (ix.bySound.get(s.ipa) || []).filter((w) => !used.has(w.word) && w.th && w.word.length <= 9);
  const low = ws.filter((w) => w.cefr === 'A1' || w.cefr === 'A2');
  const w = pick(low.length >= 4 ? low : ws.length ? ws : [null]);
  if (w) used.add(w.word);
  return w;
}
function qRead(ix, s, used) {
  for (let t = 0; t < 6; t += 1) {
    const w = targetWord(ix, s, used); if (!w) return null;
    const near = nearWords(ix, w, 4);
    if (near.length < 4) continue;
    const order = shuffle([w, ...near]);
    return { kind: 'read', sound: s.id, ipa: P.display(w.ipa), ...opts(order.map((x) => x.word), order.indexOf(w)), reveal: { target: view(w) } };
  }
  return null;
}
function qWrite(ix, s, used) {
  for (let t = 0; t < 6; t += 1) {
    const w = targetWord(ix, s, used); if (!w) return null;
    const right = P.normalizeIpa(w.ipa);
    const bad = new Set([right.replace(/[ˈˌ.]/g, ''), ...w.ipas]);
    const cands = [];
    const posOrder = [...w.toks.keys()].sort((a, b) => (w.toks[b] === s.ipa) - (w.toks[a] === s.ipa));
    for (const i of posOrder) {
      for (const c of shuffle([...(CONFUSE.get(w.toks[i]) || [])])) {
        const v = P.replaceAt(right, i, c);
        if (!v) continue;
        const flat = v.replace(/[ˈˌ.]/g, '');
        if (bad.has(flat) || cands.some((x) => x.replace(/[ˈˌ.]/g, '') === flat)) continue;
        // ตัวลวงต้องไม่ใช่ IPA ของคำพ้องรูป/อีกความหมายของคำเดียวกัน
        cands.push(v);
      }
    }
    if (cands.length < 4) continue;
    // ตัวลวงที่เปลี่ยน "เสียงของบทนี้" มาก่อน แล้วสุ่มที่เหลือ
    const own = cands.filter((v) => P.tokenize(v).some((tk, i) => w.toks[i] === s.ipa && tk !== s.ipa));
    const rest = shuffle(cands.filter((v) => !own.includes(v)));
    const so = shuffle(own);
    const chosen = [...so.slice(0, 3), ...rest, ...so.slice(3)].slice(0, 4);   // ไม่เกิน 3 ตัวจากเสียงของบท แต่ถ้าตัวอื่นไม่พอใช้เพิ่มได้
    const order = shuffle([right, ...chosen]);
    return { kind: 'write', sound: s.id, word: w.word, th: w.th, ...opts(order.map((x) => `/${x}/`), order.indexOf(right)), reveal: { target: view(w) } };
  }
  return null;
}
function qSpeak(ix, s, used) {
  // คำที่มีคู่เสียงใกล้กันก่อน (จะบอกได้ว่าเครื่องได้ยินเป็นคำคู่หรือไม่)
  const withPair = shuffle(pairsFor(ix, s.ipa)).map(({ p }) => p[0].toks.includes(s.ipa) ? [p[0], p[1]] : [p[1], p[0]])
    .find(([w]) => !used.has(w.word) && w.th);
  let w; let partner = null;
  if (withPair) { [w, partner] = withPair; used.add(w.word); } else w = targetWord(ix, s, used);
  if (!w) return null;
  return { kind: 'speak', sound: s.id, word: w.word, ipa: P.display(w.ipa), th: w.th, accept: [...homophones(ix, w)],
    partner: partner ? partner.word : null, reveal: { target: view(w), partner: partner ? view(partner) : null } };
}
const MAKE = { pair: qPair, read: qRead, write: qWrite, speak: qSpeak };

/* ---------------- API ---------------- */
async function overview(userId) {
  const ix = await index();
  const prog = (await pool.query('SELECT sound_id, kind, best_pct, attempts FROM ipa_progress WHERE user_id = $1', [userId])).rows;
  const pm = new Map(); for (const r of prog) { if (!pm.has(r.sound_id)) pm.set(r.sound_id, {}); pm.get(r.sound_id)[r.kind] = r.best_pct; }
  const today = await earnedToday(pool, userId, 'ipa');
  return {
    groups: CONTENT.groups,
    sounds: SOUNDS.map((s) => {
      const ex = examples(ix, s.ipa, 1)[0];
      return { id: s.id, ipa: s.ipa, group: s.group, trouble: s.trouble, example: ex ? { word: ex.word, ipa: P.display(ex.ipa) } : null,
        kinds: available(ix, s), progress: pm.get(s.id) || {} };
    }),
    kindsTh: KIND_TH,
    exp: { today, cap: CFG.dailyCap, correct: CFG.expCorrect, speak: CFG.expSpeak },
    note: 'IPA สำเนียงอเมริกันจากคลังศัพท์ (พจนานุกรมการออกเสียง CMU) · "พูดตาม" ตรวจว่าระบบรู้จำเสียงของเบราว์เซอร์ฟังออกเป็นคำนั้นไหม ไม่ใช่การวิเคราะห์เสียงแบบครูตรวจ',
  };
}

async function lesson(userId, id) {
  const s = BY_ID.get(String(id || ''));
  if (!s) throw E(404, 'ไม่พบเสียงนี้', 'NOT_FOUND');
  const ix = await index();
  const pairs = pairsFor(ix, s.ipa).sort((a, b) => CFG.levels.indexOf(a.p[0].cefr) + CFG.levels.indexOf(a.p[1].cefr) - CFG.levels.indexOf(b.p[0].cefr) - CFG.levels.indexOf(b.p[1].cefr))
    .slice(0, 10).map(({ contrast, p }) => ({ contrast: contrast.map((c) => `/${c}/`), a: view(p[0]), b: view(p[1]) }));
  await pool.query(
    `INSERT INTO ipa_progress (user_id, sound_id, kind, attempts, best_pct, last_pct) VALUES ($1, $2, 'lesson', 1, 100, 100)
     ON CONFLICT (user_id, sound_id, kind) DO UPDATE SET attempts = ipa_progress.attempts + 1, updated_at = NOW()`, [userId, s.id]);
  return {
    id: s.id, ipa: s.ipa, group: s.group, groupTh: (CONTENT.groups.find((g) => g.id === s.group) || {}).th, trouble: s.trouble,
    howTh: s.howTh, mistakeTh: s.mistakeTh, tipTh: s.tipTh,
    confuse: s.confuse.map((c) => (BY_IPA.get(c) ? { id: BY_IPA.get(c).id, ipa: c } : null)).filter(Boolean),
    examples: examples(ix, s.ipa, 8).map(view), pairs, kinds: available(ix, s), kindsTh: KIND_TH,
  };
}

async function start(userId, { sound, kind, speak } = {}) {
  const ix = await index();
  const scope = String(sound || '');
  const k = String(kind || '');
  const canSpeak = speak === true;
  let pool0;
  if (scope === 'trouble') pool0 = SOUNDS.filter((s) => s.trouble);
  else if (BY_ID.has(scope)) pool0 = [BY_ID.get(scope)];
  else throw E(400, 'เลือกเสียงที่จะฝึก', 'BAD_SOUND');
  if (![...KINDS, 'mix'].includes(k)) throw E(400, 'เลือกกิจกรรม', 'BAD_KIND');
  if (k === 'speak' && !canSpeak) throw E(400, 'อุปกรณ์นี้ไม่รองรับการรู้จำเสียง — ใช้กิจกรรมอื่นแทนได้', 'NO_SPEECH');
  const kinds = k === 'mix' ? KINDS.filter((x) => x !== 'speak' || canSpeak) : [k];
  const n = k === 'mix' ? CFG.mixSession : CFG.perSession;
  const used = new Set(); const qs = [];
  for (let t = 0; qs.length < n && t < n * 6; t += 1) {
    const s = pool0.length > 1 ? pool0[rand(pool0.length)] : pool0[0];
    const kk = kinds[k === 'mix' ? rand(kinds.length) : 0];
    if (!available(ix, s)[kk]) continue;
    const q = MAKE[kk](ix, s, used);
    if (q) qs.push(q);
  }
  if (qs.length < Math.min(4, n)) throw E(409, 'ข้อมูลคำสำหรับกิจกรรมนี้ยังไม่พอ — ลองกิจกรรมอื่น', 'NOT_ENOUGH');
  const r = (await pool.query('INSERT INTO ipa_sessions (user_id, scope, kind, questions, total) VALUES ($1, $2, $3, $4, $5) RETURNING id',
    [userId, scope, k, JSON.stringify(qs), qs.length])).rows[0];
  return { id: r.id, scope, kind: k, total: qs.length, questions: qs.map(publicQ), exp: { correct: CFG.expCorrect, speak: CFG.expSpeak, cap: CFG.dailyCap } };
}
function publicQ(q, i) {
  const base = { i, kind: q.kind, sound: q.sound, soundIpa: BY_ID.get(q.sound).ipa };
  if (q.kind === 'pair') return { ...base, say: q.say, contrast: q.contrast, options: q.options };
  if (q.kind === 'read') return { ...base, ipa: q.ipa, options: q.options };
  if (q.kind === 'write') return { ...base, word: q.word, th: q.th, options: q.options };
  return { ...base, word: q.word, ipa: q.ipa, th: q.th, tries: CFG.speakTries };
}

/** ตรวจคำพูด: ข้อความที่เบราว์เซอร์ได้ยิน (หลายตัวเลือก) → ตรงคำเป้าหมาย/คำพ้องเสียงไหม · ได้ยินเป็นคำคู่ไหม */
function judgeSpeech(q, transcripts) {
  const alts = (Array.isArray(transcripts) ? transcripts : []).slice(0, 8).map((t) => SC.normalize(String(t || '').slice(0, 120)));
  const accept = new Set(q.accept.concat(q.word));
  const ok = alts.some((ws) => ws.length >= 1 && ws.length <= 3 && ws.some((w) => accept.has(w)));
  const heardPartner = !ok && q.partner && alts.some((ws) => ws.includes(q.partner));
  return { ok, heard: alts[0] ? alts[0].join(' ') : '', heardPartner: Boolean(heardPartner) };
}

async function answer(userId, sessionId, { i, key, transcripts, skip } = {}) {
  const client = await pool.connect();
  let s; let q; let result;
  try {
    await client.query('BEGIN');
    s = (await client.query('SELECT * FROM ipa_sessions WHERE id = $1 AND user_id = $2 FOR UPDATE', [Number(sessionId), userId])).rows[0];
    if (!s) throw E(404, 'ไม่พบรอบฝึกนี้', 'NOT_FOUND');
    const idx = Number(i);
    q = s.questions[idx];
    if (!q) throw E(400, 'ไม่พบข้อนี้', 'BAD_INDEX');
    const prev = s.answers[idx];
    if (prev && (prev.done)) throw E(409, 'ตอบข้อนี้แล้ว', 'ANSWERED');
    let correct; let extra = {};
    if (q.kind === 'speak') {
      const j = skip === true ? { ok: false, heard: '', heardPartner: false } : judgeSpeech(q, transcripts);
      const tries = (prev ? prev.tries : 0) + (skip === true ? 0 : 1);
      correct = j.ok;
      const done = correct || skip === true || tries >= CFG.speakTries;
      s.answers[idx] = { tries, done, correct };
      extra = { heard: j.heard, heardPartner: j.heardPartner, partner: q.partner, triesLeft: done ? 0 : CFG.speakTries - tries, done };
    } else {
      if (!KEYS.includes(key)) throw E(400, 'เลือกคำตอบ', 'BAD_KEY');
      correct = key === q.answerKey;
      s.answers[idx] = { key, done: true, correct };
      extra = { answerKey: q.answerKey, done: true };
    }
    const answered = Object.values(s.answers).filter((a) => a.done).length;
    const nCorrect = Object.values(s.answers).filter((a) => a.done && a.correct).length;
    const finished = answered >= s.total;
    await client.query('UPDATE ipa_sessions SET answers = $2, correct = $3, finished_at = CASE WHEN $4 THEN NOW() ELSE finished_at END WHERE id = $1',
      [s.id, JSON.stringify(s.answers), nCorrect, finished]);
    await client.query('COMMIT');
    result = { correct, ...extra, reveal: q.reveal, finished, score: { correct: nCorrect, answered, total: s.total } };
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
  if (result.correct) {
    const g = await grantExp(userId, q.kind === 'speak' ? CFG.expSpeak : CFG.expCorrect, { reason: 'ipa', dailyCap: CFG.dailyCap });
    result.exp = { gained: g.gained, levelInfo: g.levelInfo, leveledUp: g.leveledUp };
    if (g.gained) await pool.query('UPDATE ipa_sessions SET exp_gained = exp_gained + $2 WHERE id = $1', [s.id, g.gained]);
  }
  if (result.finished) {
    // ความคืบหน้าต่อเสียง × กิจกรรม (รอบรวม "mix" นับให้ทุกเสียงที่อยู่ในรอบ)
    const per = new Map();
    s.questions.forEach((qq, k) => {
      const a = s.answers[k]; const key2 = `${qq.sound}|${qq.kind}`;
      if (!per.has(key2)) per.set(key2, [0, 0]);
      per.get(key2)[1] += 1; if (a && a.correct) per.get(key2)[0] += 1;
    });
    for (const [k2, [c, t]] of per) {
      const [sid, kd] = k2.split('|'); const pct = Math.round((c / t) * 100);
      await pool.query(
        `INSERT INTO ipa_progress (user_id, sound_id, kind, attempts, best_pct, last_pct) VALUES ($1, $2, $3, 1, $4, $4)
         ON CONFLICT (user_id, sound_id, kind) DO UPDATE SET attempts = ipa_progress.attempts + 1, best_pct = GREATEST(ipa_progress.best_pct, $4), last_pct = $4, updated_at = NOW()`,
        [userId, sid, kd, pct]);
    }
  }
  return result;
}

module.exports = { IpaError, CFG, SOUNDS, overview, lesson, start, answer, judgeSpeech, _index: index, _reset: () => { IX = null; } };
