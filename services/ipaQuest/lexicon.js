/*
  IPA Quest — ดัชนีคำออกเสียงต่อสำเนียง (โหลดจาก data/ipa/quest/lexicon.json ครั้งเดียว)
  ใช้สร้างข้อสอบอัตโนมัติเฉพาะคำที่ "ผ่านเกณฑ์" — คำที่มี flags (heteronym · ตำแหน่งเน้นต่างกันตามความหมาย) ไม่ใช้
  เว้นแต่ผู้ดูแลตรวจแล้ว (ipa_word_reviews · ตั้งผ่าน setReviewed) · คำพ้องเสียงไม่ถูกใช้เป็นตัวลวงของกันและกัน
*/
'use strict';
const fs = require('fs');
const path = require('path');
const PH = require('./content/phonemes');
const { isVowel } = require('./phon');

const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'data', 'ipa', 'quest', 'lexicon.json'), 'utf8'));
const ACCENTS = ['us', 'gb'];

/* ---------- ระบบเสียงต่อสำเนียง ---------- */
const SOUNDS = {};   // accent → [{ id, ipa, kind, ... }]
const UNIT2ID = {};  // accent → Map(unit → id)
for (const a of ACCENTS) {
  SOUNDS[a] = []; UNIT2ID[a] = new Map();
  for (const v of PH.V) if (!v.accents || v.accents.includes(a)) { SOUNDS[a].push({ ...v, kind: 'mono', sym: v.ipa[a] }); UNIT2ID[a].set(v.ipa[a], v.id); }
  for (const d of PH.D) { SOUNDS[a].push({ ...d, kind: 'diph', sym: d.ipa[a] }); UNIT2ID[a].set(d.ipa[a], d.id); }
  for (const c of PH.C) { SOUNDS[a].push({ ...c, kind: 'cons', sym: c.ipa }); UNIT2ID[a].set(c.ipa, c.id); }
}
// us: /ɜː/ ที่ r ถูกแบ่งไปขึ้นพยางค์ถัดไป (hurry /ˈhɜːri/, courage) = สระ NURSE เดียวกัน
UNIT2ID.us.set('ɜː', 'er');
const soundOf = (accent, id) => SOUNDS[accent].find((s) => s.id === id) || null;
const symOf = (accent, id) => { const s = soundOf(accent, id); return s ? s.sym : null; };

/* ---------- คำ ---------- */
let reviewed = new Map();   // word → { us: 'ok'|'reject', gb: ... }  (จากผู้ดูแล)
function setReviewed(map) { reviewed = map || new Map(); IX = {}; HET = {}; }
let IX = {};

function okFor(word, rec, accent) {
  const d = rec[accent]; if (!d) return false;
  const flags = rec.flags || [];
  const r = reviewed.get(word) || {};
  if (r[accent] === 'reject') return false;
  if (r[accent] === 'ok') return true;
  if (flags.includes('heteronym')) return false;
  if (flags.includes(`${accent}-stress-variants`)) return false;
  return true;
}

/* คำไวยากรณ์ (for, of, the, can …) มีรูปเบา/รูปเต็มต่างกันตามบริบท และ Britfone ให้รูปเบาเป็นหลัก → ไม่ใช้สร้างข้อสอบอัตโนมัติ
   (บทเสียงเชื่อมสอนรูปเบาผ่านคลังข้อที่ผู้ดูแลอนุมัติแทน) */
const FUNC_POS = new Set(['preposition', 'conjunction', 'determiner', 'pronoun', 'auxiliary verb', 'modal verb', 'definite article', 'infinitive marker']);
const isFunc = (rec) => (rec.pos || []).length > 0 && rec.pos.every((p) => FUNC_POS.has(p));

function index(accent) {
  if (IX[accent]) return IX[accent];
  const words = []; const byWord = new Map();
  for (const [word, rec] of Object.entries(DATA.words)) {
    if (!okFor(word, rec, accent)) continue;
    const d = rec[accent];
    const variants = [d.units.join('')];
    for (const alt of d.alt || []) variants.push(alt.replace(/[/ˈˌ]/g, ''));
    // หน่วยเสียงของรูปอื่น (ใช้ตรวจว่า "มีเสียงนี้" ในทุกรูปหรือไม่)
    const altUnits = (d.alt || []).map((x) => require('./phon').analyze(x, accent)).filter(Boolean).map((x) => x.units);
    const ids = d.units.map((u) => UNIT2ID[accent].get(u) || null);
    const w = { word, cefr: rec.cefr, th: rec.th, pos: rec.pos || [], ex: rec.ex || null, exTh: rec.exTh || null, ipa: d.ipa, units: d.units, ids,
      syl: d.syl, stress: d.stress, sec: d.sec || [], keys: new Set(variants), allUnits: [d.units, ...altUnits], nuclei: d.units.filter(isVowel).length,
      hiatus: d.units.some((u, i) => i > 0 && isVowel(u) && isVowel(d.units[i - 1])), supp: Boolean(rec.supp) };
    byWord.set(word, w);
    if (!isFunc(rec)) words.push(w);
  }
  const lv = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 };
  words.sort((x, y) => lv[x.cefr] - lv[y.cefr] || x.units.length - y.units.length || (x.word < y.word ? -1 : 1));
  const bySound = new Map();
  for (const w of words) for (const id of new Set(w.ids.filter(Boolean))) { if (!bySound.has(id)) bySound.set(id, []); bySound.get(id).push(w); }
  const byKey = new Map();
  for (const w of words) for (const k of w.keys) { if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(w.word); }
  // คู่เสียงใกล้กัน (minimal pairs): จำนวนหน่วยเท่ากัน ต่างกัน 1 หน่วย
  const pairs = new Map();
  const buckets = new Map();
  for (const w of words) {
    if (w.word.length > 10) continue;
    for (let i = 0; i < w.units.length; i += 1) {
      const k = `${w.units.length}|${i}|${w.units.slice(0, i).join('.')}|${w.units.slice(i + 1).join('.')}`;
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push([w, w.ids[i], i]);
    }
  }
  for (const arr of buckets.values()) {
    if (arr.length < 2) continue;
    for (let x = 0; x < arr.length; x += 1) for (let y = x + 1; y < arr.length; y += 1) {
      const [w1, a, pos] = arr[x]; const [w2, b] = arr[y];
      if (!a || !b || a === b) continue;
      if ([...w1.keys].some((k) => w2.keys.has(k))) continue;   // คำพ้องเสียง
      const k = [a, b].sort().join('|');
      if (!pairs.has(k)) pairs.set(k, []);
      pairs.get(k).push({ a: w1, b: w2, pos, sa: a, sb: b });
    }
  }
  IX[accent] = { words, byWord, bySound, byKey, pairs };
  return IX[accent];
}

/** คำนี้ "มีเสียง id" ในทุกรูปออกเสียงที่ยอมรับ (ใช้ตอนต้องการคำที่มีเสียงแน่ ๆ) */
const hasSoundAll = (accent, w, id) => w.allUnits.every((us) => us.some((u) => UNIT2ID[accent].get(u) === id));
/** คำนี้ "ไม่มีเสียง id" ในรูปใดเลย */
const lacksSoundAll = (accent, w, id) => w.allUnits.every((us) => !us.some((u) => UNIT2ID[accent].get(u) === id));
const homophones = (ix, w) => new Set([...w.keys].flatMap((k) => ix.byKey.get(k) || []));

/* ---------- คำพ้องรูป (heteronyms) ---------- */
const CTX_TH = { n: 'คำนาม', v: 'คำกริยา', adj: 'คำคุณศัพท์', 'n/adj': 'คำนาม/คุณศัพท์', present: 'ปัจจุบันกาล', past: 'อดีตกาล' };
const GLOSS_TH = { bend: 'โค้งคำนับ', ribbon: 'โบว์', metal: 'ตะกั่ว', tiny: 'เล็กมาก', line: 'แถว', argument: 'การทะเลาะ', crying: 'น้ำตา', rip: 'ฉีก', turn: 'หมุน/ไขลาน', injury: 'บาดแผล', 'past of wind': 'อดีตของ wind' };
const ctxTh = (c) => { const m = /^([a-z/]+)(?:\s*\((.+)\))?$/.exec(c) || []; const base = CTX_TH[m[1]] || c; return m[2] ? `${base} (${GLOSS_TH[m[2]] || m[2]})` : base; };
let HET = {};
/** คำพ้องรูปที่ออกเสียงต่างกันตามความหมาย · us จากข้อมูลที่กำหนดเอง · gb จับคู่กับรูปใน Britfone ที่ตำแหน่งเน้นตรงและเสียงใกล้สุด
    คืน [{ word, th, senses: [{ ctx, ctxTh, ipa, units, stress, syl }] }] เฉพาะคำที่ทุกความหมายได้ IPA ต่างกัน */
function heteronyms(accent) {
  if (HET[accent]) return HET[accent];
  const { analyze } = require('./phon');
  const out = [];
  for (const [word, rec] of Object.entries(DATA.words)) {
    if (!rec.hetero || !rec[accent]) continue;
    const r = reviewed.get(word) || {}; if (r[accent] === 'reject') continue;
    const usForms = rec.hetero.map((h) => ({ h, a: analyze(h.us, 'us') }));
    if (usForms.some((x) => !x.a)) continue;
    let senses;
    if (accent === 'us') senses = usForms.map(({ h, a }) => ({ ctx: h.ctx, a }));
    else {
      const cands = [rec.gb.ipa, ...(rec.gb.alt || [])].map((x) => analyze(x, 'gb')).filter(Boolean);
      const dist = (x, y) => { const s1 = x.units.join(''); const s2 = y.units.join('').replace(/r$/, '').replace(/ɜːr/g, 'ɜː').replace(/ɪr/g, 'ɪə').replace(/er/g, 'eə').replace(/oʊ/g, 'əʊ').replace(/ɑː(?=[^r])/g, 'ɒ').replace(/u(?!ː)/g, 'uː');
        let d = Math.abs(s1.length - s2.length); for (let i = 0; i < Math.min(s1.length, s2.length); i += 1) if (s1[i] !== s2[i]) d += 1; return d; };
      senses = usForms.map(({ h, a }) => {
        const best = cands.filter((c) => c.stress === a.stress || (c.syl.length === 1 && a.syl.length === 1)).sort((x, y) => dist(x, a) - dist(y, a))[0];
        return best ? { ctx: h.ctx, a: best } : null;
      });
      if (senses.some((x) => !x)) continue;
    }
    const ipas = senses.map((x) => x.a.ipa);
    if (new Set(ipas).size !== ipas.length) continue;
    out.push({ word, th: rec.th, cefr: rec.cefr, senses: senses.map(({ ctx, a }) => ({ ctx, ctxTh: ctxTh(ctx), ipa: a.ipa, units: a.units, stress: a.stress, syl: a.sylText || a.syl })) });
  }
  HET[accent] = out;
  return out;
}

module.exports = { heteronyms, isFunc, DATA, ACCENTS, SOUNDS, UNIT2ID, soundOf, symOf, index, hasSoundAll, lacksSoundAll, homophones, setReviewed, raw: (w) => DATA.words[w] || null };
