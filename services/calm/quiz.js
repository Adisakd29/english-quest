'use strict';
/*
  v1.41.1 จุดพักใจ — คำถามตอนปลาติดเบ็ด (หลายรูปแบบ)
  คลังคำ = คลังเดียวกับทายศัพท์ไม่รู้จบ (services/endless → data/oxford · ระดับ CEFR จากคลัง ไม่เดาเอง)
  แบบคำถาม:
    en2th  เห็นคำอังกฤษ → เลือกความหมายไทย (4 ตัวเลือก)
    th2en  เห็นความหมายไทย → เลือกคำอังกฤษ (4 ตัวเลือก · ตัวลวงต้องไม่มีความหมายชนกับโจทย์)
    spell  เติมคำ: เห็นความหมายไทย + คำที่เว้นตัวอักษร → แตะตัวอักษรเติมช่องว่างตามลำดับ (ตัวอักษรที่ขาด + ตัวลวง 2 ตัว)
    match  จับคู่: คำอังกฤษ 3 คำ ↔ ความหมายไทย 3 ข้อ (ความหมายไม่ชนกัน)
  v1.41.5 (แพตช์เดิม) เพิ่มสำหรับแปลงผัก (ใช้ร่วมกันได้):
    sent      เติมคำในประโยค: ประโยคตัวอย่างภาษาอังกฤษจาก WordNet 3.1 (data/word_content.json · ใช้ในแอปอยู่แล้ว) เว้นคำไว้ → เลือกคำที่ถูก 4 ตัวเลือก
              ตัวลวง = คำระดับเดียวกันแต่ "ชนิดคำต่างกัน" (เช่นโจทย์เป็นคำนาม ตัวลวงเป็นกริยา/คุณศัพท์) → มีคำตอบที่เข้าประโยคได้คำเดียว
    scramble  เรียงตัวอักษร: เห็นความหมายไทย + ตัวอักษรของคำที่สลับลำดับ → แตะเรียงให้เป็นคำ (หน้าเว็บใช้หน้าจอแบบเติมคำ kind = spell)
  คำตอบเก็บที่เซิร์ฟเวอร์เท่านั้น · publicQ() = สิ่งที่ส่งไปหน้าเว็บ (ไม่มีเฉลย/รหัสคำ)
*/
const crypto = require('crypto');

const TYPES = ['en2th', 'th2en', 'spell', 'match'];   // ตกปลา (เดิม)
const ALL_TYPES = [...TYPES, 'sent', 'scramble'];
const WEIGHTS = { en2th: 30, th2en: 25, spell: 25, match: 20 };
const SECS = { en2th: 15, th2en: 15, spell: 25, match: 25, sent: 20, scramble: 25 };
const EXP_BONUS = { en2th: 0, th2en: 0, spell: 1, match: 2, sent: 1, scramble: 1 };   // บวกจาก EXP ตามระดับคำ (ทำยากกว่า)
const POS_TH = { noun: 'คำนาม', verb: 'คำกริยา', adjective: 'คำคุณศัพท์', adverb: 'คำกริยาวิเศษณ์' };
const CEFR_SCORE = { A1: 0, A2: 8, B1: 18, B2: 30, C1: 45, C2: 45 };

const E = () => require('../endless');
const rnd = (n) => crypto.randomInt(n);
function shuffle(a) { for (let i = a.length - 1; i > 0; i -= 1) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function pickType(rand = rnd, W = WEIGHTS) {
  const ts = Object.keys(W);
  const total = ts.reduce((n, t) => n + W[t], 0);
  let r = rand(total);
  for (const t of ts) { r -= W[t]; if (r < 0) return t; }
  return ts[0];
}

/* ---------- ประโยคตัวอย่าง (แบบ sent) ---------- */
const POS_OF = { noun: 'noun', verb: 'verb', adjective: 'adjective', adverb: 'adverb' };
/** ชนิดคำทั้งหมดของแต่ละคำจากรายการคำ Oxford (เช่น star = "n., v.") — ใช้กันตัวลวงที่จริง ๆ แล้วเป็นชนิดเดียวกับคำตอบ */
let TAGS = null;
function posTags() {
  if (TAGS) return TAGS;
  TAGS = new Map(); const M = { n: 'noun', v: 'verb', adj: 'adjective', adv: 'adverb' };
  for (const list of Object.values(require('../../data/words.json').levels)) {
    for (const w of list) {
      for (const one of String(w.word || '').toLowerCase().split(/,\s*/)) {
        const set = TAGS.get(one) || new Set();
        for (const t of String(w.pos || '').toLowerCase().split(/[,/]\s*/)) { const k = M[t.replace(/[^a-z]/g, '')]; if (k) set.add(k); }
        TAGS.set(one, set);
      }
    }
  }
  return TAGS;
}
// ผู้เล่นมีเด็ก: ข้ามประโยคตัวอย่างที่มีเรื่องรุนแรง/ความตาย/ยาเสพติด/การเมือง/เพศ ฯลฯ (คลังเป็นพจนานุกรมทั่วไป ไม่ได้คัดสำหรับเด็ก)
const UNSUITABLE = /\b(kill\w*|murder\w*|dead|death|die[ds]?|dying|suicide|blood\w*|gun\w*|weapon\w*|bomb\w*|war|wars|army|soldier\w*|drug\w*|drunk\w*|alcohol\w*|beer|wine|whisky|cigar\w*|smok\w*|sex\w*|naked|nude|lov(er|ers)|divorc\w*|pregnan\w*|presiden\w*|politic\w*|religio\w*|church|god|hell|damn|hate\w*|crim\w*|prison\w*|steal\w*|stole\w*|rob\w*|lie[ds]?|lying|cheat\w*|fight\w*|violen\w*|attack\w*|enemy|enemies|terror\w*|hostilit\w*|urine|bladder|rape\w*|abus\w*|arm(ed|s)|ww|nazi\w*|shoot\w*|shot|knife|knives|wound\w*|corpse\w*|funeral\w*|bury|buried|grave|poison\w*|gambl\w*|casino|bet|insult\w*|stupid|ugly|fat|idiot\w*|cop|cops|police|riot\w*|protest\w*|torture\w*|slave\w*|racis\w*|troops?|intelligence agency|central intelligence|abortion|devil\w*|demon\w*|holster|fired|pistol|rifle|mistress|mugger\w*|cripple\w*|destroy\w*|tormentor\w*|malignan\w*|toxic|republican\w*|democrat\w*|senator\w*|bureau|revolt\w*|custody|bail|amputat\w*|brandy|perot|priest\w*|lord|bathing|stares|bigot\w*|evil|marched|cower\w*|hunted|beat|anger|scandal\w*|explosion|earthquake\w*|devastat\w*|disaster\w*|surgery|disabled|depress\w*|slums?|wretched\w*|pirates?|egotist|arrogant|callous|dishonest|nasty|barbari\w*|crash|drought|sewage|injur\w*|victim\w*|suspect\w*|muggers)\b/i;
let SENT = null;   // { A1: [{ id, word, pos, cefr, blank }] , ... } สร้างครั้งแรกที่ใช้
function sentPool() {
  if (SENT) return SENT;
  SENT = {};
  const content = require('../../data/word_content.json'); const words = require('../../data/words.json').levels;
  const B = E().bank();
  for (const [lv, list] of Object.entries(words)) {
    for (const w of list) {
      const c = content[w.id]; const word = String(w.word || '').toLowerCase();
      if (!c || !c.example || !/^[a-z]{3,12}$/.test(word)) continue;
      const ex = String(c.example).replace(/\s+/g, ' ').trim();
      const n = ex.split(' ').length; if (n < 4 || n > 16 || /[()";`']/.test(ex) || UNSUITABLE.test(ex)) continue;
      const re = new RegExp(`\\b${word}\\b`, 'gi'); const hits = ex.match(re);
      if (!hits || hits.length !== 1) continue;
      // ความหมายไทย/ระดับคำ = จากคลังหลัก (คำเดียวกัน ระดับเดียวกัน) — ไม่มีในคลัง = ข้าม (ไม่เดาความหมาย)
      const sense = (B.byWord.get(word) || []).find((s) => s.cefr === lv && POS_OF[s.pos]);
      if (!sense) continue;
      // คำที่มีหลายชนิด (เช่น highlight / end เป็นได้ทั้งนามและกริยา) → ประโยคอาจใช้อีกชนิด ทำให้ตัวลวงเข้าประโยคได้ → ใช้เฉพาะคำที่มีชนิดเดียว
      const kinds = new Set([...(B.byWord.get(word) || []).map((s) => s.pos), ...(posTags().get(word) || [])]);
      if (kinds.size !== 1) continue;
      (SENT[lv] = SENT[lv] || []).push({ id: sense.id, word, pos: sense.pos, cefr: lv, blank: ex.replace(re, '_____') });
    }
  }
  return SENT;
}

const wordOf = (id) => E().bank().byId.get(id);
/** คำอังกฤษนี้มีความหมายไหนชนกับความหมายไทยของโจทย์ (ใช้เป็นตัวลวงแบบ th2en ไม่ได้) */
function wordClash(word, target) { return (E().bank().byWord.get(word.toLowerCase()) || []).some((s) => E().thClash(s, target)); }

/** ข้อเลือกตอบพื้นฐานจากคลัง (en2th) · ตัดเหลือ 4 ตัวเลือก */
function baseMc(cefr, used) {
  // v1.42.0 (แพตช์เดิม) ผู้เล่นมีเด็ก: ข้ามข้อที่คำโจทย์/ตัวเลือกเป็นคำเรื่องอาวุธ/ความรุนแรง/ยาเสพติด ฯลฯ (รายการเดียวกับที่กรองประโยคตัวอย่าง) — ใช้กับตกปลา แปลงผัก และมินิเกม
  let q = null; let skip = [...used];
  for (let k = 0; k < 12; k += 1) {
    q = E().makeQuestion(CEFR_SCORE[cefr] || 0, skip);
    if (!q.optionIds.some((id) => UNSUITABLE.test(String(wordOf(id).word || '')))) break;
    skip = [...skip, q.senseId];
  }
  if (q.mode !== 'en2th') {   // ระดับสูงอาจได้ th2en มา → แปลงกลับเป็นชุดเดียวกัน
    q.mode = 'en2th'; const t = wordOf(q.senseId); q.prompt = t.word; q.options = q.optionIds.map((id) => wordOf(id).th);
  }
  while (q.options.length > 4) {
    const k = q.options.findIndex((_, i) => i !== q.answer);
    q.options.splice(k, 1); q.optionIds.splice(k, 1); if (k < q.answer) q.answer -= 1;
  }
  return q;
}

function build(type, cefr, used = []) {
  const B = E().bank();
  if (type === 'en2th') {
    const q = baseMc(cefr, used); const t = wordOf(q.senseId);
    return { type, key: q.key, senses: [q.senseId], cefr: t.cefr, pos: t.pos, prompt: t.word, options: q.options, answer: q.answer };
  }
  if (type === 'th2en') {
    for (let k = 0; k < 20; k += 1) {
      const q = baseMc(cefr, used); const t = wordOf(q.senseId);
      const ds = q.optionIds.filter((id) => id !== q.senseId).map(wordOf);
      if (ds.some((d) => wordClash(d.word, t))) continue;
      const opts = shuffle([t, ...ds]);
      return { type, key: q.key, senses: [t.id], cefr: t.cefr, pos: t.pos, prompt: t.th, options: opts.map((o) => o.word), answer: opts.indexOf(t) };
    }
    return build('en2th', cefr, used);
  }
  /** v1.43.0 คำใบ้ภาษาไทยมีคำตอบภาษาอังกฤษปนอยู่ไหม (ไม่สนตัวพิมพ์) */
  const leaks = (th, w) => String(th || '').toLowerCase().includes(w);
  if (type === 'spell') {
    for (let k = 0; k < 30; k += 1) {
      const q = baseMc(cefr, used); const t = wordOf(q.senseId);
      const w = t.word.toLowerCase();
      if (!/^[a-z]{3,10}$/.test(w) || leaks(t.th, w)) continue;   // v1.43.0 ความหมายไทยมีคำตอบอยู่ในวงเล็บ (เช่น "เกิด (ใช้ในรูป be born)") = ข้าม
      const nBlank = Math.max(1, Math.min(3, Math.round(w.length * 0.4)));
      const idx = shuffle([...Array(w.length).keys()].slice(1)).slice(0, nBlank).sort((a, b) => a - b);
      const missing = idx.map((i) => w[i]).join('');
      const pattern = [...w].map((c, i) => (idx.includes(i) ? '_' : c)).join('');
      const decoys = []; const abc = 'abcdefghijklmnopqrstuvwxyz';
      while (decoys.length < 2) { const c = abc[rnd(26)]; if (!missing.includes(c) && !decoys.includes(c)) decoys.push(c); }
      return { type, key: q.key, senses: [t.id], cefr: t.cefr, pos: t.pos, prompt: t.th, pattern, tiles: shuffle([...missing, ...decoys]), answer: missing };
    }
    return build('en2th', cefr, used);
  }
  if (type === 'match') {
    const picked = []; const seen = new Set(used);
    for (let k = 0; k < 40 && picked.length < 3; k += 1) {
      const q = baseMc(cefr, [...seen]); const t = wordOf(q.senseId);
      if (picked.some((p) => p.word.toLowerCase() === t.word.toLowerCase() || E().thClash(p, t))) continue;
      picked.push(t); seen.add(t.id); seen.add(`w:${t.word.toLowerCase()}`);
    }
    if (picked.length < 3) return build('en2th', cefr, used);
    const right = shuffle(picked.slice());
    return { type, key: crypto.randomBytes(6).toString('hex'), senses: picked.map((p) => p.id), cefr: picked[0].cefr, pos: null,
      left: picked.map((p) => p.word), right: right.map((p) => p.th), answer: picked.map((p) => right.indexOf(p)) };
  }
  if (type === 'sent') {
    const P = sentPool(); const LV = ['A1', 'A2', 'B1', 'B2', 'C1'];
    const lv = P[cefr] && P[cefr].length ? cefr : LV.find((l) => P[l] && P[l].length) || null;
    const list = lv ? P[lv] : [];
    const seen = new Set(used);
    for (let k = 0; k < 40 && list.length; k += 1) {
      const t = list[rnd(list.length)];
      if (seen.has(t.id) || seen.has(`w:${t.word}`)) continue;
      // ตัวลวง: ระดับเดียวกัน · ชนิดคำต่างจากโจทย์ · ไม่อยู่ในประโยค · ไม่ซ้ำกัน
      //   ชนิดคำที่ใช้เป็นตัวลวงได้ (เลือกชนิดที่ "วางแทนในประโยคแล้วผิดไวยากรณ์ชัด" — คุณศัพท์หน้าคำนาม: ใช้คำนาม/กริยาไม่ได้ เพราะ "robot tools"/"include tools" ก็เป็นประโยคได้)
      //   และคำนั้นต้องไม่มีความหมายใดเลยที่เป็นชนิดเดียวกับโจทย์ (เช่น standard มีทั้งคำนามและคุณศัพท์ → ห้ามเป็นตัวลวงของคุณศัพท์)
      const okPos = { noun: ['verb', 'adverb'], verb: ['noun', 'adjective'], adjective: ['adverb'], adverb: ['verb'] }[t.pos] || [];
      const others = [...B.byId.values()].filter((d) => d.cefr === lv && okPos.includes(d.pos) && /^[a-z]{3,12}$/.test(d.word)
        && !(B.byWord.get(d.word.toLowerCase()) || []).some((x) => x.pos === t.pos) && !(posTags().get(d.word.toLowerCase()) || new Set()).has(t.pos)
        && !t.blank.toLowerCase().includes(d.word.toLowerCase()) && !UNSUITABLE.test(d.word));
      const ds = []; const dw = new Set([t.word]);
      for (let m = 0; m < 60 && ds.length < 3 && others.length; m += 1) { const d = others[rnd(others.length)]; const w = d.word.toLowerCase(); if (!dw.has(w)) { dw.add(w); ds.push(w); } }
      if (ds.length < 3) continue;
      const opts = shuffle([t.word, ...ds]);
      return { type, key: crypto.randomBytes(6).toString('hex'), senses: [t.id], cefr: t.cefr, pos: t.pos, prompt: t.blank, options: opts, answer: opts.indexOf(t.word) };
    }
    return build('en2th', cefr, used);
  }
  if (type === 'scramble') {
    for (let k = 0; k < 30; k += 1) {
      const q = baseMc(cefr, used); const t = wordOf(q.senseId); const w = t.word.toLowerCase();
      if (!/^[a-z]{4,8}$/.test(w) || new Set(w).size < 3 || leaks(t.th, w)) continue;
      let tiles = [...w]; for (let m = 0; m < 6 && tiles.join('') === w; m += 1) tiles = shuffle([...w]);
      if (tiles.join('') === w) continue;
      return { type, key: q.key, senses: [t.id], cefr: t.cefr, pos: t.pos, prompt: t.th, pattern: '_'.repeat(w.length), tiles, answer: w };
    }
    return build('spell', cefr, used);
  }
  throw new Error(`calm quiz: แบบคำถามไม่รู้จัก ${type}`);
}

/** สิ่งที่ส่งไปหน้าเว็บ (ไม่มีเฉลย) */
function publicQ(q) {
  // ชื่อช่อง kind (ไม่ใช่ type — realtime.send กระจาย payload ลงข้อความ จะทับชนิดข้อความ calm:quiz)
  const base = { key: q.key, kind: q.type, cefr: q.cefr, posTh: q.pos ? POS_TH[q.pos] || '' : '', secs: SECS[q.type] };
  if (q.type === 'spell') return { ...base, prompt: q.prompt, pattern: q.pattern, tiles: q.tiles };
  if (q.type === 'scramble') return { ...base, kind: 'spell', scramble: true, prompt: q.prompt, pattern: q.pattern, tiles: q.tiles };
  if (q.type === 'sent') return { ...base, prompt: q.prompt, options: q.options };
  if (q.type === 'match') return { ...base, left: q.left, right: q.right };
  return { ...base, mode: q.type, prompt: q.prompt, options: q.options };
}
/** ตรวจคำตอบจากหน้าเว็บ (รูปแบบผิด = ผิด) */
function check(q, msg) {
  if (!msg) return false;
  if (q.type === 'spell' || q.type === 'scramble') return typeof msg.text === 'string' && msg.text.toLowerCase() === q.answer;
  if (q.type === 'match') return Array.isArray(msg.pairs) && msg.pairs.length === 3 && msg.pairs.every((v, i) => v === q.answer[i]);
  return Number.isInteger(msg.choice) && msg.choice === q.answer;
}
/** เฉลย (หลังตอบ/หมดเวลา) */
function reveal(q) {
  const ws = q.senses.map(wordOf);
  const out = { type: q.type === 'scramble' ? 'spell' : q.type, words: ws.map((w) => ({ word: w.word, th: w.th, cefr: w.cefr })), word: ws[0].word, th: ws[0].th, cefr: ws[0].cefr };
  if (q.type === 'spell' || q.type === 'scramble') out.text = ws[0].word.toLowerCase();
  else if (q.type === 'match') out.pairs = q.answer;
  else out.answer = q.answer;
  return out;
}
/** EXP เลเวลหลักของข้อนี้ = ตามระดับคำ (สูงสุดในข้อ) + โบนัสตามความยากของแบบ */
function expOf(q) {
  const T = E().EXP_BY_CEFR;
  return Math.max(...q.senses.map((id) => T[wordOf(id).cefr] || 3)) + EXP_BONUS[q.type];
}
module.exports = { UNSUITABLE, TYPES, ALL_TYPES, sentPool, WEIGHTS, SECS, EXP_BONUS, CEFR_SCORE, pickType, build, publicQ, check, reveal, expOf };
