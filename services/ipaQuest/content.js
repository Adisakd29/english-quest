/*
  IPA Quest — รวมเนื้อหา: หลักสูตร · ข้อมูลเสียง · ข้อความภาษาไทย · hash เนื้อหาสำหรับการอนุมัติ
  - ข้อความ {us:…|gb:…} แสดงตามสำเนียง
  - contentHash(level) = sha256 ของเนื้อหาที่เขียนเอง (การ์ด · คลังข้อ · ข้อความเสียง) → อนุมัติผูกกับ hash (แก้แล้วต้องอนุมัติใหม่)
  - ข้อความเสียง 40 เสียงจาก v1.30.0 (data/ipa/sounds.json) = เผยแพร่แล้ว · ข้อความใหม่ (NEW_TEXT/ACCENT_NOTE/คำอธิบายฐานกรณ์) อยู่ใน hash ของด่าน
*/
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const PH = require('./content/phonemes');
const CUR = require('./content/curriculum');
const LX = require('./lexicon');

const OLD = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'data', 'ipa', 'sounds.json'), 'utf8'));
const OLD_BY_ID = new Map(OLD.sounds.map((s) => [s.id, s]));

const tpl = (s, accent) => (typeof s === 'string' ? s.replace(/\{us:([^|}]*)\|gb:([^}]*)\}/g, (_, u, g) => (accent === 'gb' ? g : u)) : s);
const deepTpl = (o, accent) => {
  if (typeof o === 'string') return tpl(o, accent);
  if (Array.isArray(o)) return o.map((x) => deepTpl(x, accent));
  if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, deepTpl(v, accent)]));
  return o;
};

/* ---------------- เสียง ---------------- */
function articulation(s, accent) {
  const out = [];
  if (s.kind === 'cons') {
    out.push({ k: 'place', th: PH.TH.place[s.place] });
    out.push({ k: 'manner', th: PH.TH.manner[s.manner] });
    out.push({ k: 'voice', th: s.voiced ? 'เสียงก้อง: เส้นเสียงสั่น (แตะคอจะรู้สึกสั่น)' : 'เสียงไม่ก้อง: เส้นเสียงไม่สั่น มีแต่ลม' });
  } else if (s.kind === 'mono') {
    out.push({ k: 'height', th: PH.TH.height[s.height] });
    out.push({ k: 'back', th: PH.TH.back[s.back] });
    out.push({ k: 'lips', th: s.round ? 'ริมฝีปากห่อกลม' : 'ริมฝีปากไม่ห่อ (ผ่อนคลายหรือยิ้มเล็กน้อย)' });
    out.push({ k: 'length', th: s.long ? 'เสียงยาว (มี ː)' : s.weak ? 'สั้นและเบามาก ใช้ในพยางค์ไม่เน้น' : 'เสียงสั้น' });
  } else {
    out.push({ k: 'glide', th: `เลื่อนจากเสียงแรกไปเสียงที่สอง: ${s.sym}` });
    out.push({ k: 'lips', th: ['aw', 'ow', 'ur'].includes(s.id) ? 'ตอนท้ายห่อริมฝีปาก' : 'ตอนท้ายลิ้นเลื่อนขึ้น/เข้ากลางปาก ริมฝีปากไม่ห่อ' });
    out.push({ k: 'length', th: 'ยาวเท่าสระยาว ส่วนแรกเด่นกว่าส่วนท้าย' });
  }
  return out;
}
function soundInfo(accent, id) {
  const s = LX.soundOf(accent, id); if (!s) return null;
  const old = OLD_BY_ID.get(id);
  const neu = PH.NEW_TEXT[id];
  const text = neu || (old ? { howTh: old.howTh, mistakeTh: old.mistakeTh, tipTh: old.tipTh } : {});
  const note = PH.ACCENT_NOTE[id] ? PH.ACCENT_NOTE[id][accent] || null : null;
  const name = s.kind === 'cons' ? `${s.voiced ? 'voiced' : 'voiceless'} ${s.place} ${s.manner === 'lateral' ? 'lateral approximant' : s.manner}`
    : s.kind === 'mono' ? `${s.height} ${s.back} ${s.round ? 'rounded' : 'unrounded'} vowel` : 'diphthong';
  const nameTh = s.kind === 'cons' ? `${PH.TH.nameTh[s.manner]}${s.voiced ? 'ก้อง' : 'ไม่ก้อง'} ฐาน${PH.TH.placeName[s.place]}`
    : s.kind === 'mono' ? `สระเดี่ยว${s.long ? 'เสียงยาว' : 'เสียงสั้น'}` : (['ir', 'eir', 'ur'].includes(id) && accent === 'us' ? 'สระ + r (สำเนียงอเมริกัน)' : 'สระประสม');
  return {
    id, sym: s.sym, kind: s.kind, accent, set: s.set || null, name, nameTh, voiced: s.kind === 'cons' ? s.voiced : true,
    place: s.place || null, manner: s.manner || null, height: s.height || null, back: s.back || null, round: s.round || false, long: s.long || false,
    chart: s.chart ? s.chart[accent] : null, path: s.path ? s.path[accent] : null,
    trouble: Boolean(old && old.trouble), confuse: (s.confuse || []).filter((c) => LX.soundOf(accent, c)).map((c) => ({ id: c, sym: LX.symOf(accent, c) })),
    howTh: text.howTh || null, mistakeTh: text.mistakeTh || null, tipTh: text.tipTh || null, accentNote: note,
    articulation: articulation(s, accent), published: Boolean(old) && !neu,
  };
}
const SOUND_IDS = (accent) => LX.SOUNDS[accent].map((s) => s.id);

/* ---------------- ด่าน ---------------- */
const LEVELS = CUR.LEVELS;
const BY_ID = new Map(LEVELS.map((l) => [l.id, l]));
function levelsFor(accent) {
  return LEVELS.filter((l) => l.accents.includes(accent)).sort((a, b) => a.ch - b.ch || a.order[accent] - b.order[accent]);
}
/** เนื้อหาที่เขียนเองของด่าน (ใช้แสดงและคำนวณ hash) */
function authored(lv) {
  const out = { id: lv.id, title: lv.title, titleTh: lv.titleTh };
  if (lv.cards) out.cards = CUR.cardsOf(lv.cards);
  const banks = new Set();
  for (const [t, p] of [...(lv.quiz || []), ...(lv.practice || [])]) if (t === 'mcq' && p.bank) banks.add(p.bank);
  if (banks.size) out.bank = [...banks].sort().flatMap((b) => CUR.bankOf(b));
  // คำพ้องรูป (ข้อมูลความหมาย ↔ การออกเสียงที่กำหนดเอง) อยู่ในเนื้อหาที่ต้องอนุมัติของด่านที่ใช้
  if ([...(lv.quiz || []), ...(lv.practice || [])].some(([t]) => t === 'hetero')) out.hetero = { us: LX.heteronyms('us'), gb: LX.heteronyms('gb') };
  const snd = lv.sound ? [lv.sound] : lv.contrast || [];
  if (snd.length) {
    out.sounds = snd.map((id) => ({ id, text: PH.NEW_TEXT[id] || null, note: PH.ACCENT_NOTE[id] || null,
      tmpl: (() => { const c = PH.C.find((x) => x.id === id); const v = PH.V.find((x) => x.id === id);
        return c ? [PH.TH.place[c.place], PH.TH.manner[c.manner]] : v ? [PH.TH.height[v.height], PH.TH.back[v.back]] : null; })() }));
  }
  return out;
}
const hashOf = (obj) => crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex');
const contentHash = (lv) => hashOf(authored(lv));
/** ด่านนี้ต้องมีการอนุมัติหรือไม่ — ทุกด่านมีข้อความที่เขียนโดย AI (การ์ด/คำอธิบายฐานกรณ์/คลังข้อ) จึงต้องอนุมัติทุกด่าน */
const needsApproval = () => true;

/** การ์ดบทเรียนตามสำเนียง */
function cardsFor(lv, accent) { const c = lv.cards ? CUR.cardsOf(lv.cards) : null; return c ? deepTpl(c, accent) : null; }
function bankFor(id, accent) { return deepTpl(CUR.bankOf(id), accent); }

module.exports = { CHAPTERS: CUR.CHAPTERS, LEVELS, BY_ID, levelsFor, soundInfo, SOUND_IDS, authored, contentHash, needsApproval, cardsFor, bankFor, tpl, deepTpl, hashOf, OLD_BY_ID };
