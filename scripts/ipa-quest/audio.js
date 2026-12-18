/*
  IPA Quest — สร้างไฟล์เสียงเดี่ยว (isolated phoneme) ด้วย eSpeak NG ซึ่งรับ "รหัสหน่วยเสียง" ได้โดยตรง ([[...]])
  ไม่ใช่การส่งสัญลักษณ์ IPA ให้ TTS อ่าน: แต่ละเสียงสั่งด้วย phoneme mnemonic ของ eSpeak และตรวจย้อนด้วย --ipa ว่าเครื่องสังเคราะห์ออกหน่วยเสียงที่ตั้งใจ
  ผลลัพธ์: public/audio/ipa/<us|gb>/<id>.mp3 (เสียงซ้ำ 2 ครั้ง เว้น 0.45 วินาที) + scripts/ipa-quest/audio-report.json
  ⚠️ เสียงสังเคราะห์ยังไม่ผ่านการฟังโดยคน → ผู้ดูแลต้องฟังและกดอนุมัติทีละเสียงในหน้า Content Audit ก่อนผู้เล่นได้ยิน
  ต้องมี espeak-ng + ffmpeg (เฉพาะตอนสร้าง · ไม่ใช่ส่วนหนึ่งของเซิร์ฟเวอร์)
*/
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const LX = require('../../services/ipaQuest/lexicon');

const V = { iy: "'i:", ih: "'I", eh: "'E", ae: "'a", uh: "'V", aa: "'A:", oh: "'0", ao: "'O:", uu: "'U", uw: "'u:", er: "'3:", schwa: "'@",
  ey: "'eI", ay: "'aI", oy: "'OI", aw: "'aU", ow: "'oU", ir: { us: "'i@3", gb: "'i@" }, eir: "'e@", ur: "'U@" };
const Cn = { r: { us: 'r-', gb: 'r' }, p: 'p', b: 'b', t: 't', d: 'd', k: 'k', g: 'g', f: 'f', v: 'v', th: 'T', dh: 'D', s: 's', z: 'z', sh: 'S', zh: 'Z', h: 'h', ch: 'tS', jh: 'dZ', m: 'm', n: 'n', ng: 'N', l: 'l', y: 'j', w: 'w' };
const VOICE = { us: 'en-us', gb: 'en-gb' };
// เสียงกัก (plosive) ออกเดี่ยว ๆ แทบไม่มีพลังงานเสียง (b d g เงียบสนิทใน eSpeak) → ใช้รูป "พยัญชนะ + ə สั้น" ตามที่ครูสัทศาสตร์ใช้สอน และแจ้งในหน้าเว็บ
const WITH_SCHWA = new Set(['p', 'b', 't', 'd', 'k', 'g', 'ch', 'jh']);
const OUT = path.join(__dirname, '..', '..', 'public', 'audio', 'ipa');
const TMP = '/tmp/ipaq-audio';
fs.mkdirSync(TMP, { recursive: true });

// สัญลักษณ์ที่ --ipa ของ eSpeak แสดง ↔ สัญลักษณ์ในระบบ (ต่างกันที่ธรรมเนียมการเขียน ไม่ใช่เสียง)
const EQUIV = { 'ɛ': 'e', 'ɹ': 'r', '‍': '', 'ˈ': '', 'ɚ': 'ər', 'ɐ': 'ʌ', 'ɡ': 'ɡ' };
const norm = (s) => s.split('').map((c) => (c in EQUIV ? EQUIV[c] : c)).join('').trim();

const report = { generatedAt: new Date().toISOString(), tool: execFileSync('espeak-ng', ['--version']).toString().trim(), items: [] };
for (const accent of ['us', 'gb']) {
  fs.mkdirSync(path.join(OUT, accent), { recursive: true });
  for (const s of LX.SOUNDS[accent]) {
    const pickA = (x) => (x && typeof x === 'object' ? x[accent] : x);
    let code = V[s.id] !== undefined ? pickA(V[s.id]) : pickA(Cn[s.id]);
    const schwa = WITH_SCHWA.has(s.id);
    if (!code) { report.items.push({ accent, id: s.id, error: 'no mapping' }); continue; }
    const said = execFileSync('espeak-ng', ['-v', VOICE[accent], '-q', '--ipa', `[[${code}]]`]).toString().trim();
    const want = s.sym;
    const got = norm(said);
    // เทียบเสียงที่ได้กับเป้าหมาย (us สระ r: eSpeak ใช้ ɹ / ɜː แทน r / ɜːr — ถือว่าตรงตามธรรมเนียมเขียน)
    if (schwa) code = `${code}@`;
    const ok = got === want || got === want.replace(/ː?r$/, (m) => m.replace('r', '')) || (accent === 'us' && s.id === 'er' && got === 'ɜː') || (accent === 'gb' && s.id === 'ae' && got === 'a') || (s.id === 'ir' && accent === 'gb' && got === 'iə');
    const wav = path.join(TMP, `${accent}-${s.id}.wav`);
    execFileSync('espeak-ng', ['-v', VOICE[accent], '-s', '120', '-a', '160', '-w', wav, `[[${code}]]`]);
    const vol = Number((/max_volume: (-?[\d.]+)/.exec(require('child_process').spawnSync('ffmpeg', ['-i', wav, '-af', 'volumedetect', '-f', 'null', '-']).stderr.toString()) || [])[1]);
    if (!(vol > -50)) { report.items.push({ accent, id: s.id, sym: want, espeak: code, error: `เงียบเกินไป (${vol} dB)` }); continue; }
    const mp3 = path.join(OUT, accent, `${s.id}.mp3`);
    // ซ้ำ 2 ครั้ง เว้น 0.45 วินาที · ตัดเงียบหัวท้าย · mono 22.05 kHz
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-i', wav, '-filter_complex',
      '[0:a]silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,apad=pad_dur=0.45[a0];'
      + '[1:a]silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,apad=pad_dur=0.15[a1];[a0][a1]concat=n=2:v=0:a=1[o]',
      '-map', '[o]', '-ac', '1', '-ar', '22050', '-b:a', '64k', mp3]);
    const dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp3]).toString().trim());
    report.items.push({ accent, id: s.id, sym: want, espeak: code, espeakIpa: said, match: ok, withSchwa: schwa, seconds: Math.round(dur * 100) / 100 });
  }
}
fs.writeFileSync(path.join(__dirname, 'audio-report.json'), JSON.stringify(report, null, 1));
const bad = report.items.filter((x) => !x.match || x.error);
console.log(`${report.items.length} files · ไม่ตรง ${bad.length}`);
bad.forEach((b) => console.log('  ', b.accent, b.id, b.sym, '←', b.espeakIpa, b.error || ''));
const short = report.items.filter((x) => x.seconds < 0.9);
console.log('สั้นกว่า 0.9 วินาที:', short.map((x) => `${x.accent}:${x.id}=${x.seconds}`).join(' '));
