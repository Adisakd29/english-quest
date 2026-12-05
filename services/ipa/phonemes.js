/*
  v1.30.0 ฝึกออกเสียงตาม IPA — ตัดคำอ่าน IPA เป็นหน่วยเสียง (phoneme) 40 เสียง (สำเนียงอเมริกัน ตามข้อมูลในคลังศัพท์)
  ข้อมูล IPA ของคำ A1–C1 มาจากพจนานุกรมการออกเสียง CMU (แปลงเป็น IPA · vocab_senses.ipa_source = 'CMU')
  - ตัดเครื่องหมายเน้นเสียง (ˈ ˌ) และจุดแบ่งพยางค์ก่อนตัด
  - ปรับรูปที่ไม่สม่ำเสมอ: ɑ → ɑː · ɔ → ɔː (ยกเว้น ɔɪ) · ɜ → ɜː · o → oʊ · g → ɡ
  - i (เสียงท้ายแบบ happy) และ u (สระไม่เน้นแบบ rescue) ไม่มีบทเรียนแยก แต่นับเป็นเสียงในคำ
*/
const VOWELS = ['iː', 'ɪ', 'e', 'æ', 'ʌ', 'ʊ', 'uː', 'ə', 'ɑː', 'ɔː', 'ɜː', 'eɪ', 'aɪ', 'ɔɪ', 'aʊ', 'oʊ', 'i', 'u'];
const CONS = ['tʃ', 'dʒ', 'p', 'b', 't', 'd', 'k', 'ɡ', 'f', 'v', 'θ', 'ð', 's', 'z', 'ʃ', 'ʒ', 'h', 'm', 'n', 'ŋ', 'l', 'r', 'j', 'w'];
const ALL = [...VOWELS, ...CONS].sort((a, b) => b.length - a.length);   // จับยาวก่อน (tʃ ก่อน t · iː ก่อน i)

function normalizeIpa(ipa) {
  return String(ipa || '').trim().replace(/^\/|\/$/g, '')
    .replace(/g/g, 'ɡ').replace(/ɑ(?!ː)/g, 'ɑː').replace(/ɔ(?![ːɪ])/g, 'ɔː').replace(/ɜ(?!ː)/g, 'ɜː')
    .replace(/o(?!ʊ)/g, 'oʊ').replace(/ɚ/g, 'ər').replace(/ɝ/g, 'ɜːr');
}
/** IPA → รายการหน่วยเสียง (ไม่มีเครื่องหมายเน้นเสียง) · คืน null ถ้ามีสัญลักษณ์ที่ไม่รู้จัก */
function tokenize(ipa) {
  const s = normalizeIpa(ipa).replace(/[ˈˌ.\s]/g, '');
  const out = [];
  let i = 0;
  while (i < s.length) {
    const t = ALL.find((x) => s.startsWith(x, i));
    if (!t) return null;
    out.push(t); i += t.length;
  }
  return out;
}
/** รูปแสดงผล: ใส่ /…/ และคงเครื่องหมายเน้นเสียงไว้ */
const display = (ipa) => `/${normalizeIpa(ipa)}/`;

/** แทนหน่วยเสียงตำแหน่ง i ใน IPA ต้นฉบับ (คงเครื่องหมายเน้นเสียง) → ใช้สร้างตัวลวงแบบ "เลือก IPA ที่ถูก" */
function replaceAt(ipa, index, repl) {
  const s = normalizeIpa(ipa);
  let k = 0; let n = -1; let out = '';
  while (k < s.length) {
    if (/[ˈˌ.\s]/.test(s[k])) { out += s[k]; k += 1; continue; }
    const t = ALL.find((x) => s.startsWith(x, k));
    if (!t) return null;
    n += 1;
    out += n === index ? repl : t; k += t.length;
  }
  return out;
}

module.exports = { VOWELS, CONS, normalizeIpa, tokenize, display, replaceAt };
