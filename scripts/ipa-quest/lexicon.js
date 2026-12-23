/*
  IPA Quest — สร้างคลังคำออกเสียง 2 สำเนียง → data/ipa/quest/lexicon.json + data/ipa/quest/lexicon-review.json
  แหล่งข้อมูล (ไม่สร้างคลังคำศัพท์ใหม่ — ใช้คำ/ความหมาย/CEFR/ประโยคจากคลังเดิม vocab_entries + vocab_senses):
    us : vocab_senses.ipa (CMU ที่แปลงแล้วในคลังเดิม) + รูปออกเสียงอื่นจาก CMU Pronouncing Dictionary (npm: cmu-pronouncing-dictionary · BSD/ISC)
    gb : Britfone 3.0.1 (MIT · github.com/JoseLlarena/Britfone) — RP/Standard Southern British
  ใช้: CMU_DICT=<path to cmu-pronouncing-dictionary> BRITFONE=<path to britfone.main.3.0.1.csv> node scripts/ipa-quest/lexicon.js
  กฎคัดคำ (คำที่ไม่ผ่าน → lexicon-review.json · ไม่ใช้สร้างข้อสอบจนกว่าผู้ดูแลจะตรวจ):
    - คำพ้องรูปต่างเสียงตามชนิดคำ/ความหมาย (heteronym เช่น record n./v., read ปัจจุบัน/อดีต) → ใช้ได้เฉพาะในบทเรียนที่ระบุบริบท
    - IPA แปลงเป็นหน่วยเสียงไม่ได้ · ข้อมูลคลังเดิมไม่ตรงกับ CMU ทุกรูป · ไม่มีคำแปล
*/
'use strict';
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const P = require('../../services/ipaQuest/phon');

const OUT = path.join(__dirname, '..', '..', 'data', 'ipa', 'quest');
const DB = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/eq_dev';

// heteronym: รูปออกเสียงขึ้นกับชนิดคำ/ความหมาย (ตรวจกับ CMU แล้ว) · ใช้ในบท Word Stress พร้อมบริบท
const HETERO = {
  record: [['n', 'R EH1 K ER0 D'], ['v', 'R IH0 K AO1 R D']], present: [['n/adj', 'P R EH1 Z AH0 N T'], ['v', 'P R IY0 Z EH1 N T']],
  object: [['n', 'AA1 B JH EH0 K T'], ['v', 'AH0 B JH EH1 K T']], project: [['n', 'P R AA1 JH EH0 K T'], ['v', 'P R AH0 JH EH1 K T']],
  permit: [['n', 'P ER1 M IH2 T'], ['v', 'P ER0 M IH1 T']], produce: [['n', 'P R OW1 D UW2 S'], ['v', 'P R AH0 D UW1 S']],
  content: [['n', 'K AA1 N T EH0 N T'], ['adj', 'K AH0 N T EH1 N T']], desert: [['n', 'D EH1 Z ER0 T'], ['v', 'D IH0 Z ER1 T']],
  conduct: [['n', 'K AA1 N D AH0 K T'], ['v', 'K AH0 N D AH1 K T']], contract: [['n', 'K AA1 N T R AE2 K T'], ['v', 'K AH0 N T R AE1 K T']],
  increase: [['n', 'IH1 N K R IY2 S'], ['v', 'IH0 N K R IY1 S']], decrease: [['n', 'D IY1 K R IY2 S'], ['v', 'D IH0 K R IY1 S']],
  export: [['n', 'EH1 K S P AO0 R T'], ['v', 'IH0 K S P AO1 R T']], import: [['n', 'IH1 M P AO2 R T'], ['v', 'IH2 M P AO1 R T']],
  insult: [['n', 'IH1 N S AH2 L T'], ['v', 'IH2 N S AH1 L T']], protest: [['n', 'P R OW1 T EH2 S T'], ['v', 'P R AH0 T EH1 S T']],
  rebel: [['n', 'R EH1 B AH0 L'], ['v', 'R IH0 B EH1 L']], refund: [['n', 'R IY1 F AH0 N D'], ['v', 'R IH0 F AH1 N D']],
  subject: [['n', 'S AH1 B JH IH0 K T'], ['v', 'S AH0 B JH EH1 K T']], suspect: [['n', 'S AH1 S P EH2 K T'], ['v', 'S AH0 S P EH1 K T']],
  progress: [['n', 'P R AA1 G R EH2 S'], ['v', 'P R AH0 G R EH1 S']], conflict: [['n', 'K AA1 N F L IH0 K T'], ['v', 'K AH0 N F L IH1 K T']],
  contest: [['n', 'K AA1 N T EH0 S T'], ['v', 'K AH0 N T EH1 S T']], perfect: [['adj', 'P ER1 F IH0 K T'], ['v', 'P ER0 F EH1 K T']],
  address: [['n', 'AE1 D R EH2 S'], ['v', 'AH0 D R EH1 S']], survey: [['n', 'S ER1 V EY2'], ['v', 'S ER0 V EY1']],
  read: [['present', 'R IY1 D'], ['past', 'R EH1 D']], lead: [['v', 'L IY1 D'], ['n (metal)', 'L EH1 D']],
  live: [['v', 'L IH1 V'], ['adj', 'L AY1 V']], tear: [['n (crying)', 'T IH1 R'], ['v (rip)', 'T EH1 R']],
  wind: [['n', 'W IH1 N D'], ['v (turn)', 'W AY1 N D']], close: [['adj', 'K L OW1 S'], ['v', 'K L OW1 Z']],
  use: [['n', 'Y UW1 S'], ['v', 'Y UW1 Z']], minute: [['n', 'M IH1 N AH0 T'], ['adj (tiny)', 'M AY0 N UW1 T']],
  wound: [['n (injury)', 'W UW1 N D'], ['v (past of wind)', 'W AW1 N D']], bow: [['n (bend)', 'B AW1'], ['n (ribbon)', 'B OW1']],
  row: [['n (line)', 'R OW1'], ['n (argument)', 'R AW1']], does: [['v', 'D AH1 Z'], ['n (deer)', 'D OW1 Z']],
  house: [['n', 'HH AW1 S'], ['v', 'HH AW1 Z']], excuse: [['n', 'IH0 K S K Y UW1 S'], ['v', 'IH0 K S K Y UW1 Z']],
  abuse: [['n', 'AH0 B Y UW1 S'], ['v', 'AH0 B Y UW1 Z']], separate: [['adj', 'S EH1 P ER0 IH0 T'], ['v', 'S EH1 P ER0 EY2 T']],
  estimate: [['n', 'EH1 S T AH0 M AH0 T'], ['v', 'EH1 S T AH0 M EY2 T']], graduate: [['n', 'G R AE1 JH UW0 AH0 T'], ['v', 'G R AE1 JH UW0 EY2 T']],
  alternate: [['adj', 'AO1 L T ER0 N AH0 T'], ['v', 'AO1 L T ER0 N EY2 T']], moderate: [['adj', 'M AA1 D ER0 AH0 T'], ['v', 'M AA1 D ER0 EY2 T']],
  attribute: [['n', 'AE1 T R AH0 B Y UW2 T'], ['v', 'AH0 T R IH1 B Y UW2 T']], polish: [['v (shine)', 'P AA1 L IH0 SH'], ['adj (Poland)', 'P OW1 L IH0 SH']],
};

/* CMU ARPAbet → IPA (แบบเดียวกับคลังเดิม: AH0→ə · ER0→ər · ER1→ɜːr · IY0→i) */
const ARPA = { AA: 'ɑː', AE: 'æ', AO: 'ɔː', AW: 'aʊ', AY: 'aɪ', EH: 'e', EY: 'eɪ', IH: 'ɪ', OW: 'oʊ', OY: 'ɔɪ', UH: 'ʊ', B: 'b', CH: 'tʃ', D: 'd', DH: 'ð', F: 'f', G: 'ɡ', HH: 'h', JH: 'dʒ', K: 'k', L: 'l', M: 'm', N: 'n', NG: 'ŋ', P: 'p', R: 'r', S: 's', SH: 'ʃ', T: 't', TH: 'θ', V: 'v', W: 'w', Y: 'j', Z: 'z', ZH: 'ʒ' };
function cmuToIpa(arpa) {
  let out = '';
  for (const ph of arpa.trim().split(/\s+/)) {
    const m = /^([A-Z]+)([012])?$/.exec(ph); if (!m) return null;
    const [, b, st] = m;
    let s;
    if (b === 'AH') s = st === '0' ? 'ə' : 'ʌ';
    else if (b === 'ER') s = st === '0' ? 'ər' : 'ɜːr';
    else if (b === 'IY') s = st === '0' ? 'i' : 'iː';
    else if (b === 'UW') s = st === '0' ? 'u' : 'uː';
    else s = ARPA[b];
    if (!s) return null;
    out += (st === '1' ? 'ˈ' : st === '2' ? 'ˌ' : '') + s;
  }
  return out;
}

// v1.34.0 ตรวจทานแล้ว: รูปแรกของ CMU ผิดตำแหน่งเน้น/สระ → ใช้รูปมาตรฐานแทน (us)
const US_OVERRIDE = { liberal: 'L IH1 B ER0 AH0 L', liberation: 'L IH2 B ER0 EY1 SH AH0 N' };

// คำเสริมสำหรับฝึกคู่เสียง (minimal pairs) ที่คลังคำศัพท์เดิมมีไม่พอ — คำทั่วไปที่มีทั้งใน CMU และ Britfone เท่านั้น
// ใช้เฉพาะแบบฝึกฟัง/แยกคู่เสียง (ไม่มีคำแปลไทย · ไม่เข้าคลังคำศัพท์หลัก)
const SUPP = `full fool pull pool soot suit could cooed should shooed wood wooed
vest west vine wine vet wet veil wail vow wow verse worse vent went vane wane viper wiper vary wary
cheap jeep choke joke chin gin rich ridge batch badge etch edge chest jest cheer jeer chunk junk lunch lunge perch purge
day they dare there den then doze those dough though breed breathe ride writhe sued soothe wordy worthy
rice rise bus buzz sue zoo sip zip seal zeal place plays peace peas price prize loose lose face phase race raise cease seize hiss his ice eyes advice advise sink zinc
thin thing sin sing ran rang win wing ban bang kin king run rung sun sung ton tongue fan fang wins wings sinner singer
tree three tank thank team theme true through taught thought tin thin torn thorn boat both mat math fate faith bat bath
fan van fine vine fast vast few view ferry very fail veil safe save leaf leave proof prove belief believe
chip ship cheap sheep chair share chop shop chin shin catch cash match mash watch wash choose shoes cheer sheer chew shoe witch wish batch bash
sink think sing thing sick thick sum thumb mouse mouth pass path worse worth force fourth tense tenth sin thin saw thaw seem theme
rice lice right light road load rock lock red led rate late raw law wrong long pray play grass glass fry fly crowd cloud rain lane collect correct
bill bin pill pin tell ten coal cone mile mine kill kin fill fin till tin while wine pail pain
bad bed bag beg man men pan pen sad said had head sat set mat met gas guess land lend band bend
cat cut hat hut bag bug cap cup ran run match much track truck sang sung fan fun bat but ankle uncle
ship sheep sit seat live leave fill feel hit heat bit beat chip cheap slip sleep still steal`.split(/\s+/).filter(Boolean);

async function main() {
  const cmuMod = require(process.env.CMU_DICT || 'cmu-pronouncing-dictionary');
  const CMU = cmuMod.dictionary || cmuMod;
  const brit = new Map();
  for (const line of fs.readFileSync(process.env.BRITFONE, 'utf8').split('\n')) {
    const m = /^([A-Z'_-]+)(?:\((\d)\))?, (.+)$/.exec(line.trim()); if (!m) continue;
    const w = m[1].toLowerCase(); if (!brit.has(w)) brit.set(w, []);
    brit.get(w).push(m[3].replace(/\s+/g, ''));
  }
  const pool = new Pool({ connectionString: DB });
  const { rows } = await pool.query(`
    SELECT lower(e.headword) AS word, s.ipa, s.ipa_source, s.cefr, s.pos, s.thai_meaning AS th, s.example_sentence AS ex, s.example_translation AS ex_th, s.display_order
      FROM vocab_senses s JOIN vocab_entries e ON e.id = s.entry_id
     WHERE e.headword ~ '^[a-zA-Z]{2,16}$' AND s.cefr IN ('A1','A2','B1','B2','C1','C2')
     ORDER BY lower(e.headword), array_position(ARRAY['A1','A2','B1','B2','C1','C2'], s.cefr::text), s.display_order NULLS LAST, s.id`);
  await pool.end();
  const byWord = new Map();
  for (const r of rows) { if (!byWord.has(r.word)) byWord.set(r.word, []); byWord.get(r.word).push(r); }
  const lex = {}; const review = [];
  const stats = { words: 0, us: 0, gb: 0, both: 0, hetero: 0, reviewed: 0 };
  for (const [word, senses] of byWord) {
    const first = senses[0];
    const th = (senses.find((s) => s.th) || {}).th;
    const exS = senses.find((s) => s.ex && s.ex.length <= 120 && new RegExp(`\\b${word}`, 'i').test(s.ex));
    const pos = [...new Set(senses.map((s) => s.pos).filter(Boolean))];
    const rec = { cefr: first.cefr, pos, th: th ? String(th).split(/[;,]/)[0].trim().slice(0, 40) : null, ...(exS ? { ex: exS.ex, exTh: exS.ex_th || null } : {}) };
    const reasons = [];
    // ---- us
    const dbIpa = (senses.find((s) => s.ipa) || {}).ipa;
    const cmuVars = [];
    for (let k = 0; k < 6; k += 1) { const v = CMU[k ? `${word}(${k + 1})` : word]; if (v) cmuVars.push(v); }
    if (US_OVERRIDE[word]) cmuVars.unshift(US_OVERRIDE[word]);
    const usVars = [...new Set(cmuVars.map(cmuToIpa).filter(Boolean))].map((x) => P.analyze(x, 'us')).filter(Boolean);
    // us หลัก = รูปแรกของ CMU (ตรงกับคลังเดิมเกือบทุกคำ) · ใช้ IPA ของคลังเดิมเมื่อ CMU ไม่มีคำนี้
    // (ตรวจพบ: IPA แหล่ง EDITORIAL ในคลังเดิม 791 คำเขียนแบบบริติช เช่น /əʊ/ /ɒ/ และพยัญชนะพยางค์ /bl/ — ไม่ใช้เป็นสำเนียงอเมริกัน)
    const dbSrc = (senses.find((s) => s.ipa) || {}).ipa_source;
    const dbFromDb = dbIpa ? P.analyze(dbIpa, 'us') : null;
    const dbA = usVars[0] || (dbSrc === 'EDITORIAL' ? null : dbFromDb);
    if (!usVars[0] && dbSrc === 'EDITORIAL' && dbIpa) reasons.push('us-editorial-british-notation');
    if (HETERO[word]) {
      rec.hetero = HETERO[word].map(([ctx, arpa]) => {
        const a = P.analyze(cmuToIpa(arpa), 'us');
        const b = brit.get(word) ? null : null; void b;
        return { ctx, us: a ? a.ipa : null, usStress: a ? a.stress : null };
      });
      reasons.push('heteronym');
      stats.hetero += 1;
    }
    if (dbA) {
      const keys = new Set(usVars.map((v) => v.key));
      if (dbFromDb && dbSrc === 'CMU' && !keys.has(dbFromDb.key)) reasons.push('us-db-cmu-mismatch');
      rec.us = { ipa: dbA.ipa, units: dbA.units, syl: dbA.sylText, stress: dbA.stress, ...(dbA.secondary.length ? { sec: dbA.secondary } : {}) };
      const alts = usVars.filter((v) => v.key !== dbA.key).map((v) => v.ipa);
      if (alts.length) rec.us.alt = alts.slice(0, 3);
      // รูปอื่นที่ตำแหน่งเน้นต่างกัน = ขึ้นกับความหมาย/ชนิดคำ (ยกเว้นมีในรายการ hetero แล้ว)
      if (!HETERO[word] && usVars.some((v) => v.nuclei === dbA.nuclei && v.stress !== dbA.stress)) reasons.push('us-stress-variants');
      stats.us += 1;
    } else if (dbIpa) reasons.push('us-unparsable');
    // ---- gb
    const gbRaw = brit.get(word);
    if (gbRaw) {
      const gv = gbRaw.map((x) => P.analyze(x, 'gb')).filter(Boolean);
      if (gv.length) {
        const g0 = gv[0];
        rec.gb = { ipa: g0.ipa, units: g0.units, syl: g0.sylText, stress: g0.stress, ...(g0.secondary.length ? { sec: g0.secondary } : {}) };
        const galt = [...new Set(gv.slice(1).filter((v) => v.key !== g0.key).map((v) => v.ipa))];
        if (galt.length) rec.gb.alt = galt.slice(0, 3);
        if (!HETERO[word] && gv.some((v) => v.nuclei === g0.nuclei && v.stress !== g0.stress)) reasons.push('gb-stress-variants');
        stats.gb += 1;
      } else reasons.push('gb-unparsable');
    }
    if (!rec.us && !rec.gb) continue;
    if (!rec.th) reasons.push('no-thai');
    if (rec.us && rec.gb) stats.both += 1;
    if (reasons.length) { rec.flags = reasons; review.push({ word, reasons, us: rec.us ? rec.us.ipa : null, gb: rec.gb ? rec.gb.ipa : null, hetero: rec.hetero || null }); stats.reviewed += 1; }
    lex[word] = rec; stats.words += 1;
  }
  // ---- คำเสริมคู่เสียง
  let supp = 0;
  for (const word of new Set(SUPP)) {
    if (lex[word]) continue;
    const cv = CMU[word]; const gv = brit.get(word);
    if (!cv || !gv) continue;
    const ua = P.analyze(cmuToIpa(cv), 'us'); const ga = P.analyze(gv[0], 'gb');
    if (!ua || !ga) continue;
    const alt = (k) => { const out = []; for (let j = 2; j <= 4; j += 1) { const v = CMU[`${word}(${j})`]; const a = v ? P.analyze(cmuToIpa(v), 'us') : null; if (a && a.key !== k) out.push(a.ipa); } return out; };
    const ua2 = alt(ua.key);
    const galt = [...new Set(gv.slice(1).map((x) => P.analyze(x, 'gb')).filter((x) => x && x.key !== ga.key).map((x) => x.ipa))];
    lex[word] = { cefr: null, pos: [], th: null, supp: true,
      us: { ipa: ua.ipa, units: ua.units, syl: ua.sylText, stress: ua.stress, ...(ua2.length ? { alt: ua2 } : {}) },
      gb: { ipa: ga.ipa, units: ga.units, syl: ga.sylText, stress: ga.stress, ...(galt.length ? { alt: galt } : {}) } };
    supp += 1;
  }
  stats.supplement = supp;
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'lexicon.json'), JSON.stringify({ _note: 'IPA Quest lexicon — สร้างโดย scripts/ipa-quest/lexicon.js · us: คลังเดิม (CMU) · gb: Britfone 3.0.1 (MIT) · flags = ต้องตรวจก่อนใช้สร้างข้อสอบ', stats, words: lex }));
  fs.writeFileSync(path.join(OUT, 'lexicon-review.json'), JSON.stringify({ _note: 'คำที่ต้องตรวจ (ยังไม่ใช้สร้างข้อสอบอัตโนมัติ)', count: review.length, items: review }, null, 1));
  console.log(stats);
}
main().catch((e) => { console.error(e); process.exit(1); });
