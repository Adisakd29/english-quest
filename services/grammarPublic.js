/*
  v1.40.0 บทเรียนแกรมม่าสาธารณะ (/learn/grammar) — ประตูตรวจก่อนเผยแพร่
  - เผยแพร่บนเว็บสาธารณะได้เฉพาะหัวข้อที่ "ตรวจแล้ว" ใน data/grammar-curriculum/public-review.json
    และเนื้อหาส่วนที่แสดง (ส่วนอธิบาย/ตัวอย่าง/ข้อผิดพลาด/บทสนทนา/ศัพท์) ยังตรงกับที่ตรวจ (sha256)
    → แก้เนื้อหาหัวข้อใดหลังตรวจ = หัวข้อนั้นหยุดเผยแพร่เองจนกว่าจะตรวจใหม่ (ไม่มีทางหลุดออกไปโดยไม่ได้ตรวจ)
  - ไม่เผยแพร่แบบฝึก (practice) หรือข้อสอบ (quiz) ที่ให้ EXP/ใช้วัดระดับในเกม — "ลองทำดู" สร้างจากประโยคตัวอย่างที่แสดงอยู่แล้ว
  - จัดการด้วย scripts/grammar-public-review.js (status · dump · approve · revoke)
*/
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const G = require('../data/grammar-curriculum');

const REVIEW_FILE = path.join(__dirname, '..', 'data', 'grammar-curriculum', 'public-review.json');
const PUBLIC_FIELDS = ['summaryTh', 'concept', 'structure', 'examples', 'mistakes', 'compare', 'contexts', 'terms'];

/** ส่วนที่แสดงบนเว็บสาธารณะ (ชื่อหัวข้อ + เนื้อหาอธิบาย) — ใช้ทั้งตอนตรวจและตอนแสดง */
function publicPart(id) {
  const t = G.getTopic(id);
  if (!t) return null;
  const out = { id: t.id, cefr: t.cefr, title: t.title, titleTh: t.titleTh };
  for (const k of PUBLIC_FIELDS) if (t[k] !== undefined) out[k] = t[k];
  return out;
}
const hashOf = (part) => crypto.createHash('sha256').update(JSON.stringify(part)).digest('hex').slice(0, 16);
function hash(id) { const p = publicPart(id); return p ? hashOf(p) : null; }

let cache = null;
function readReview() {
  let st = null;
  try { st = fs.statSync(REVIEW_FILE); } catch (_) { return { topics: {} }; }
  if (cache && cache.mtime === st.mtimeMs) return cache.data;
  let data;
  try { data = JSON.parse(fs.readFileSync(REVIEW_FILE, 'utf8')); } catch (err) {
    console.error('[grammarPublic] อ่าน public-review.json ไม่ได้ — ไม่เผยแพร่หัวข้อใด', err.message);
    data = { topics: {} };
  }
  if (!data || typeof data.topics !== 'object') data = { topics: {} };
  cache = { mtime: st.mtimeMs, data };
  return data;
}

/** สถานะทุกหัวข้อ: approved (ตรวจแล้ว เนื้อหาตรง) · changed (ตรวจแล้วแต่เนื้อหาถูกแก้หลังตรวจ) · pending (ยังไม่ตรวจ) */
function status() {
  const rv = readReview().topics;
  return G.TOPICS.map((t) => {
    const r = rv[t.id];
    const h = hash(t.id);
    const st = !h ? 'missing' : !r ? 'pending' : r.sha === h ? 'approved' : 'changed';
    return { id: t.id, cefr: t.cefr, title: t.title, titleTh: t.titleTh, status: st, sha: h, review: r || null };
  });
}
/** หัวข้อที่เผยแพร่ได้ ตามลำดับหลักสูตร */
function published() { return status().filter((s) => s.status === 'approved'); }
function isPublished(id) { const s = status().find((x) => x.id === id); return !!(s && s.status === 'approved'); }

module.exports = { publicPart, hash, hashOf, status, published, isPublished, REVIEW_FILE, PUBLIC_FIELDS };
