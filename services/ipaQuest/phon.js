/*
  IPA Quest — หน่วยเสียง/พยางค์ ของคำ (ใช้ทั้งตอนสร้างข้อมูลและตอนทำงาน)
  - normalize(ipa, accent): แปลงสัญลักษณ์ให้เป็นแบบเดียวกับบทเรียน (ɛ→e · ɐ→ʌ · ɹ→r · ɛə→eə · g→ɡ · ɚ→ər · ɝ→ɜːr …)
  - parse(ipa, accent): → { units, stress } — units = หน่วยเสียงตามสำเนียง (us รวม ɪ/e/ʊ + r ท้ายพยางค์ เป็น ɪr/er/ʊr · ɜː + r เป็น ɜːr)
  - syllabify(units): แบ่งพยางค์ด้วยหลัก "ต้นพยางค์ยาวที่สุดที่ถูกหลักภาษาอังกฤษ" (maximal onset)
  - display(units, syllables, stress): รูปแบบพจนานุกรม /əˈbaʊt/ (คำพยางค์เดียวไม่ใส่ ˈ)
*/
'use strict';

const VOWELS = ['iː', 'ɪ', 'e', 'æ', 'ʌ', 'ɑː', 'ɒ', 'ɔː', 'ʊ', 'uː', 'ɜː', 'ə', 'i', 'u', 'eɪ', 'aɪ', 'ɔɪ', 'aʊ', 'oʊ', 'əʊ', 'ɪə', 'eə', 'ʊə', 'ɜːr', 'ɪr', 'er', 'ʊr'];
const CONS = ['tʃ', 'dʒ', 'p', 'b', 't', 'd', 'k', 'ɡ', 'f', 'v', 'θ', 'ð', 's', 'z', 'ʃ', 'ʒ', 'h', 'm', 'n', 'ŋ', 'l', 'r', 'j', 'w'];
const RAW = ['iː', 'ɪ', 'e', 'æ', 'ʌ', 'ɑː', 'ɒ', 'ɔː', 'ʊ', 'uː', 'ɜː', 'ə', 'i', 'u', 'eɪ', 'aɪ', 'ɔɪ', 'aʊ', 'oʊ', 'əʊ', 'ɪə', 'eə', 'ʊə', ...CONS]
  .sort((a, b) => b.length - a.length);
const isVowel = (u) => VOWELS.includes(u);

function normalize(ipa, accent) {
  let s = String(ipa || '').trim().replace(/^[/[]|[/\]]$/g, '');
  s = s.replace(/g/g, 'ɡ').replace(/ɹ/g, 'r').replace(/ɐ/g, 'ʌ').replace(/ɛə/g, 'eə').replace(/ɛ/g, 'e')
    .replace(/ɚ/g, 'ər').replace(/ɝ/g, 'ɜːr').replace(/ʧ/g, 'tʃ').replace(/ʤ/g, 'dʒ').replace(/ː/g, 'ː').replace(/:/g, 'ː');
  if (accent !== 'gb') s = s.replace(/ɑ(?!ː)/g, 'ɑː').replace(/ɔ(?![ːɪ])/g, 'ɔː').replace(/ɜ(?!ː)/g, 'ɜː').replace(/o(?!ʊ)/g, 'oʊ');
  return s.replace(/\s+/g, '');
}

/** → { units, stress } · stress[i] = 1 (หลัก) / 2 (รอง) สำหรับหน่วยสระที่ i · null ถ้ามีสัญลักษณ์ที่ไม่รู้จัก */
function parse(ipa, accent) {
  const s = normalize(ipa, accent);
  const raw = []; const marks = [];
  let pending = 0;
  for (let i = 0; i < s.length;) {
    const ch = s[i];
    if (ch === 'ˈ') { pending = 1; i += 1; continue; }
    if (ch === 'ˌ') { pending = pending || 2; i += 1; continue; }
    if (ch === '.' || ch === '‿') { i += 1; continue; }
    const t = RAW.find((x) => s.startsWith(x, i));
    if (!t) return null;
    raw.push(t);
    if (isVowel(t)) { marks.push(pending); pending = 0; } else marks.push(-1);   // เครื่องหมายที่ต้นพยางค์จะไปติดกับสระถัดไป
    i += t.length;
  }
  // รวมหน่วยตามสำเนียง (us: สระ + r ท้ายพยางค์)
  const units = []; const stress = [];
  for (let i = 0; i < raw.length; i += 1) {
    const t = raw[i]; const nx = raw[i + 1]; const after = raw[i + 2];
    if (accent !== 'gb' && nx === 'r' && (after === undefined || !isVowel(after))) {
      const merged = { 'ɜː': 'ɜːr', 'ɪ': 'ɪr', e: 'er', 'ʊ': 'ʊr' }[t];
      if (merged) { units.push(merged); stress.push(marks[i]); i += 1; continue; }
    }
    units.push(t); stress.push(marks[i]);
  }
  return { units, stress: stress.map((m) => (m === -1 ? null : m)) };
}

// ต้นพยางค์ที่ถูกหลักภาษาอังกฤษ (ใช้แบ่งพยางค์แบบ maximal onset)
const ONSETS = new Set([
  ...CONS.filter((c) => c !== 'ŋ' && c !== 'ʒ').map((c) => c), 'ʒ',
  'p l', 'p r', 'p j', 'b l', 'b r', 'b j', 't r', 't w', 'd r', 'd w', 'k l', 'k r', 'k w', 'k j', 'ɡ l', 'ɡ r', 'ɡ w', 'ɡ j',
  'f l', 'f r', 'f j', 'v j', 'θ r', 'θ w', 'ʃ r', 's p', 's t', 's k', 's m', 's n', 's l', 's w', 's f', 'm j', 'n j', 'h j', 'l j', 't j', 'd j', 's j',
  's p l', 's p r', 's t r', 's k r', 's k w', 's p j', 's k j', 's t j',
]);
/** แบ่งพยางค์ → รายการ [เริ่ม, จบ] (index ของ units) */
function syllabify(units) {
  const nuclei = units.map((u, i) => (isVowel(u) ? i : -1)).filter((i) => i >= 0);
  if (!nuclei.length) return [[0, units.length - 1]];
  const bounds = [0];
  for (let k = 1; k < nuclei.length; k += 1) {
    const a = nuclei[k - 1]; const b = nuclei[k];
    const cl = units.slice(a + 1, b);   // พยัญชนะระหว่างสระ
    let split = a + 1;   // จุดเริ่มพยางค์ถัดไป
    for (let j = 0; j <= cl.length; j += 1) {
      const onset = cl.slice(j);
      if (!onset.length || ONSETS.has(onset.join(' '))) { split = a + 1 + j; break; }
    }
    // หลังสระสั้นที่ต้องมีตัวสะกด (เช่น /ɪ e æ ʌ ʊ ɒ/) ถ้าต้นพยางค์ถัดไปเป็นพยัญชนะเดี่ยว ยังให้อยู่ต้นพยางค์ถัดไป (แบบพจนานุกรมส่วนใหญ่)
    bounds.push(split);
  }
  return bounds.map((st, k) => [st, (bounds[k + 1] || units.length) - 1]);
}

function display(units, syl, stress) {
  if (!units) return '';
  const nuclei = units.map((u, i) => (isVowel(u) ? i : -1)).filter((i) => i >= 0);
  let out = '';
  syl.forEach(([a, b], k) => {
    const nuc = nuclei[k];
    const st = nuc !== undefined ? stress[nuc] : null;
    if (syl.length > 1 && st === 1) out += 'ˈ';
    else if (syl.length > 1 && st === 2) out += 'ˌ';
    out += units.slice(a, b + 1).join('');
  });
  return `/${out}/`;
}

/** วิเคราะห์ครบ: units · syllables · stressIndex (พยางค์ที่เน้นหลัก) */
function analyze(ipa, accent) {
  const p = parse(ipa, accent);
  if (!p || !p.units.length) return null;
  const syl = syllabify(p.units);
  const nuclei = p.units.map((u, i) => (isVowel(u) ? i : -1)).filter((i) => i >= 0);
  let stressIdx = nuclei.findIndex((n) => p.stress[n] === 1);
  if (stressIdx < 0 && nuclei.length === 1) stressIdx = 0;
  const secondary = nuclei.map((n, k) => (p.stress[n] === 2 ? k : -1)).filter((k) => k >= 0);
  return {
    units: p.units, syl, nuclei: nuclei.length, stress: stressIdx, secondary,
    ipa: display(p.units, syl, p.stress),
    sylText: syl.map(([a, b]) => p.units.slice(a, b + 1).join('')),
    key: p.units.join(''),
  };
}

module.exports = { VOWELS, CONS, isVowel, normalize, parse, syllabify, display, analyze, ONSETS };
