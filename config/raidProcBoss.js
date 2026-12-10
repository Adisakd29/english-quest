/*
  v1.30.0 World Boss ไม่ซ้ำทุกเลเวล (เจ้าของขอ 5 ธ.ค. 2569: "บอสโลกพอขึ้นเลเวล 11 ก็วนกลับมาเป็นตัวเดิม อยากให้เป็นบอสตัวใหม่ ไม่ซ้ำกันสักเลเวล")
  - Lv1–10 = โมเดล 3D ที่ทำใน Blender (config/raidBosses.js) เหมือนเดิม
  - Lv11+  = บอสประกอบจากชิ้นส่วนตามเลเวล (deterministic): ลำตัว · หัว · เขา · ปีก · หาง · ธาตุ · ฉายา + สีตามธาตุ
            หน้าเว็บสร้างโมเดล 3D จากชิ้นส่วนเดียวกัน (public/js/raid-scene.js buildProcBoss) · ภาพนิ่ง = SVG จากชิ้นส่วนเดียวกัน (artSvg)
  - ไม่ซ้ำแน่นอน (พิสูจน์ได้ · มีเทสต์): ลำดับเลเวลถูกแปลงด้วย permutation แบบ affine (a·i + b mod M, gcd(a, M) = 1) แล้วแตกเป็นเลขฐานผสม
      * ชื่อ (ธาตุ × ลำตัว × เขา × ฉายา = 13,824 แบบ) ไม่ซ้ำกันเลยตั้งแต่ Lv11 ถึง Lv13,834
      * รูปร่างทั้งชุด (ชื่อ × หัว × ปีก × หาง = 2,073,600 แบบ) ไม่ซ้ำกันถึง Lv2,073,610
    เลเวลติดกันจะต่างกันหลายชิ้นส่วน (a ใหญ่ → กระจาย) ไม่ใช่เปลี่ยนแค่สี
  - ความแข็งแกร่ง (HP · เกราะ · แรงตี) ยังคิดจากเลเวลตามเดิม (levelPower) · ฉากวนตามตระกูลเดิม (familyForLevel)
*/

const ELEMENTS = [
  { key: 'storm', en: 'Storm', th: 'อัสนี', base: '#7DD3FC', glow: '#E0F2FE', dark: '#1E3A5F', shieldTh: 'ม่านสายฟ้า', specialEn: 'Thunder', ultEn: 'Tempest' },
  { key: 'venom', en: 'Venom', th: 'พิษ', base: '#86EFAC', glow: '#DCFCE7', dark: '#14532D', shieldTh: 'หมอกพิษ', specialEn: 'Toxic', ultEn: 'Plague' },
  { key: 'frost', en: 'Frost', th: 'หิมะ', base: '#BAE6FD', glow: '#F0F9FF', dark: '#1E3A8A', shieldTh: 'เกราะเยือกแข็ง', specialEn: 'Glacial', ultEn: 'Whiteout' },
  { key: 'ember', en: 'Ember', th: 'เพลิง', base: '#FB923C', glow: '#FFEDD5', dark: '#7C2D12', shieldTh: 'กำแพงเปลวไฟ', specialEn: 'Blazing', ultEn: 'Inferno' },
  { key: 'stone', en: 'Stone', th: 'ศิลา', base: '#D6B98C', glow: '#FEF3C7', dark: '#57452E', shieldTh: 'ผนังหินผา', specialEn: 'Boulder', ultEn: 'Landslide' },
  { key: 'tide', en: 'Tide', th: 'วารี', base: '#38BDF8', glow: '#CFFAFE', dark: '#0C4A6E', shieldTh: 'ม่านกระแสน้ำ', specialEn: 'Riptide', ultEn: 'Tsunami' },
  { key: 'shadow', en: 'Shadow', th: 'เงามืด', base: '#A78BFA', glow: '#EDE9FE', dark: '#2E1065', shieldTh: 'ม่านเงา', specialEn: 'Umbral', ultEn: 'Eclipse' },
  { key: 'radiant', en: 'Radiant', th: 'รัศมี', base: '#FDE68A', glow: '#FFFBEB', dark: '#78350F', shieldTh: 'วงแหวนแสง', specialEn: 'Solar', ultEn: 'Supernova' },
];
const BODIES = [
  { key: 'beast', en: 'Beast', th: 'อสูร', normalEn: 'Savage Claw', ultWord: 'Rampage' },
  { key: 'wyrm', en: 'Wyrm', th: 'มังกร', normalEn: 'Wyrm Fang', ultWord: 'Cataclysm' },
  { key: 'golem', en: 'Golem', th: 'โกเลม', normalEn: 'Crushing Fist', ultWord: 'Collapse' },
  { key: 'serpent', en: 'Serpent', th: 'อสรพิษ', normalEn: 'Coil Strike', ultWord: 'Constriction' },
  { key: 'wraith', en: 'Wraith', th: 'ภูตพราย', normalEn: 'Spectral Touch', ultWord: 'Requiem' },
  { key: 'colossus', en: 'Colossus', th: 'ยักษ์ใหญ่', normalEn: 'Titan Stomp', ultWord: 'Downfall' },
];
const HORNS = [
  { key: 'none', en: 'Smooth-Browed', th: 'หน้าผากเรียบ' },
  { key: 'ram', en: 'Ram-Horned', th: 'เขาแกะ' },
  { key: 'spikes', en: 'Spike-Crowned', th: 'มงกุฎหนาม' },
  { key: 'antlers', en: 'Antlered', th: 'เขากวาง' },
  { key: 'crescent', en: 'Crescent-Horned', th: 'เขาจันทร์เสี้ยว' },
  { key: 'unicorn', en: 'Lance-Horned', th: 'เขาทวน' },
];
const HEADS = ['dragon', 'skull', 'mask', 'beak', 'cyclops', 'crown'];
const WINGS = ['none', 'bat', 'feather', 'crystal', 'flame'];
const TAILS = ['none', 'spike', 'blade', 'orb', 'whip'];
// ฉายา (ธีมภาษา — เกมเรียนภาษาอังกฤษ) · en + th
const TITLES = [
  ['Devourer of Verbs', 'ผู้กลืนกินคำกริยา'], ['Keeper of Lost Letters', 'ผู้เฝ้าอักษรที่สูญหาย'], ['Breaker of Sentences', 'ผู้ทำลายประโยค'],
  ['Lord of Silent Vowels', 'เจ้าแห่งสระเงียบ'], ['Warden of Riddles', 'ผู้คุมปริศนา'], ['Hoarder of Idioms', 'ผู้สะสมสำนวน'],
  ['Thief of Syllables', 'โจรขโมยพยางค์'], ['Herald of Tenses', 'ผู้ประกาศกาลเวลา'], ['Scourge of Spelling', 'หายนะแห่งการสะกด'],
  ['Shepherd of Echoes', 'ผู้ต้อนเสียงสะท้อน'], ['Eater of Commas', 'ผู้กินจุลภาค'], ['Sovereign of Synonyms', 'จ้าวแห่งคำพ้องความหมาย'],
  ['Twister of Tongues', 'ผู้บิดลิ้น'], ['Guardian of Grammar', 'ผู้พิทักษ์ไวยากรณ์'], ['Collector of Accents', 'ผู้สะสมสำเนียง'],
  ['Burner of Books', 'ผู้เผาตำรา'], ['Mender of Meanings', 'ผู้ปะติดความหมาย'], ['Watcher of Words', 'ผู้เฝ้ามองถ้อยคำ'],
  ['Caller of Questions', 'ผู้เรียกคำถาม'], ['Tyrant of Typos', 'ทรราชแห่งคำพิมพ์ผิด'], ['Sage of Suffixes', 'ปราชญ์แห่งปัจจัย'],
  ['Prince of Prefixes', 'เจ้าชายแห่งอุปสรรค'], ['Weaver of Phrases', 'ผู้ถักทอวลี'], ['Hunter of Homophones', 'นักล่าคำพ้องเสียง'],
  ['Chanter of Chapters', 'ผู้สวดบทอ่าน'], ['Ruler of Rhymes', 'ผู้ปกครองสัมผัส'], ['Seeker of Stories', 'ผู้แสวงหาเรื่องเล่า'],
  ['Forger of Fables', 'ผู้หลอมนิทาน'], ['Drinker of Ink', 'ผู้ดื่มหมึก'], ['Stealer of Stress', 'ผู้ขโมยเสียงเน้น'],
  ['Painter of Paragraphs', 'จิตรกรแห่งย่อหน้า'], ['Breaker of Clauses', 'ผู้ทำลายอนุประโยค'], ['Master of Plurals', 'ปรมาจารย์พหูพจน์'],
  ['Binder of Articles', 'ผู้ผูกคำนำหน้านาม'], ['Lantern of Lexicons', 'ตะเกียงแห่งคลังศัพท์'], ['Gatherer of Glossaries', 'ผู้รวบรวมอภิธาน'],
  ['Whisperer of Words', 'ผู้กระซิบถ้อยคำ'], ['Judge of Questions', 'ตุลาการแห่งคำถาม'], ['Duke of Dictation', 'ดยุกแห่งการเขียนตามคำบอก'],
  ['Queen of Quotations', 'ราชินีแห่งอัญประกาศ'], ['King of Conjunctions', 'ราชาแห่งคำสันธาน'], ['Ghost of Grammar Past', 'วิญญาณไวยากรณ์ในอดีต'],
  ['Bane of Brevity', 'ศัตรูความกระชับ'], ['Monarch of Metaphors', 'กษัตริย์แห่งอุปลักษณ์'], ['Oracle of Origins', 'ผู้หยั่งรู้รากศัพท์'],
  ['Architect of Answers', 'สถาปนิกแห่งคำตอบ'], ['Storm of Stanzas', 'พายุแห่งบทกลอน'], ['Last Word', 'ถ้อยคำสุดท้าย'],
];

// เลขฐานผสม: ส่วนชื่อเป็นหลักล่าง (ไม่ซ้ำก่อน) แล้วตามด้วยรูปร่าง
const RADIX = [ELEMENTS.length, BODIES.length, HORNS.length, TITLES.length, HEADS.length, WINGS.length, TAILS.length];
const NAME_SPACE = RADIX.slice(0, 4).reduce((a, b) => a * b, 1);   // 13,824
const SPACE = RADIX.reduce((a, b) => a * b, 1);                     // 2,073,600
const MUL = 1281559;   // ตัวคูณ ≈ SPACE × 0.618 (กระจายทุกชิ้นส่วนให้เปลี่ยนบ่อย) (เป็นจำนวนเฉพาะสัมพัทธ์กับ SPACE — มีเทสต์ตรวจ)
const OFFSET = 4241;
const FIRST_PROC_LEVEL = 11;
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

function hsl(hex) {
  const n = parseInt(hex.slice(1), 16); const r = (n >> 16) / 255; const g = ((n >> 8) & 255) / 255; const b = (n & 255) / 255;
  const mx = Math.max(r, g, b); const mn = Math.min(r, g, b); const l = (mx + mn) / 2; const d = mx - mn;
  let h = 0; let s = 0;
  if (d) { s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
  return [h, s * 100, l * 100];
}
function hex([h, s, l]) {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12; const a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
  return `#${[f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}
const shift = (c, dh, dl = 0) => { const [h, s, l] = hsl(c); return hex([h + dh, Math.min(95, s + 5), Math.max(8, Math.min(90, l + dl))]); };

/** ลำดับบอส (0-based นับจาก Lv11) → ตัวเลขชิ้นส่วน */
function digitsOf(i) {
  let x = (MUL * i + OFFSET) % SPACE;
  return RADIX.map((r) => { const d = x % r; x = Math.floor(x / r); return d; });
}

/** บอสของเลเวล (Lv11+) — คืน null สำหรับ Lv1–10 (ใช้โมเดลเดิม) */
function procBoss(level, first = FIRST_PROC_LEVEL) {
  const L = Math.floor(Number(level));
  if (!(L >= first)) return null;
  const i = L - first;
  const [e, b, h, t, hd, w, tl] = digitsOf(i);
  const el = ELEMENTS[e]; const body = BODIES[b]; const horn = HORNS[h]; const [titleEn, titleTh] = TITLES[t];
  const tint = ((hd * 5 + w * 3 + tl) % 7 - 3) * 9;   // สีเหลื่อมเล็กน้อยตามรูปร่าง (ธาตุเดียวกันก็ไม่เหมือนกันทุกตัว)
  const palette = {
    primary: shift(el.base, tint, -6), secondary: shift(el.dark, -tint, 4), accent: shift(el.base, 160 + tint, 0),
    glow: el.glow, eye: shift(el.base, 180, 10),
  };
  return {
    level: L, index: i, sig: digitsOf(i).join('-'),
    element: el.key, body: body.key, head: HEADS[hd], horns: horn.key, wings: WINGS[w], tail: TAILS[tl], title: t,
    palette,
    nameEn: `${horn.en} ${el.en} ${body.en}, ${titleEn}`,
    nameTh: `${body.th}${el.th}${horn.th} · ${titleTh}`,
    attacks: { normal: body.normalEn, special: `${el.specialEn} ${w ? ['', 'Wingbeat', 'Feather Storm', 'Shard Gale', 'Flame Gust'][w] : ['', 'Spike Rain', 'Blade Arc', 'Orb Burst', 'Lash'][tl] || 'Surge'}`, ultimate: `${el.ultEn} ${body.ultWord}` },
    shieldTh: el.shieldTh,
  };
}

/** ภาพนิ่ง SVG จากชิ้นส่วนเดียวกับโมเดล 3D (ใช้ในการ์ด/ภาพสำรองเมื่อเครื่องไม่รองรับ WebGL) — ไม่มีข้อความในภาพ */
function artSvg(p) {
  const c = p.palette;
  const W = 400; const H = 400; const cx = 200;
  const parts = [];
  parts.push(`<defs><radialGradient id="g" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="${c.glow}" stop-opacity=".55"/><stop offset="1" stop-color="${c.secondary}" stop-opacity="0"/></radialGradient>
    <linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.primary}"/><stop offset="1" stop-color="${c.secondary}"/></linearGradient></defs>`);
  parts.push(`<rect width="${W}" height="${H}" fill="${shift(c.secondary, 0, -18)}"/><circle cx="${cx}" cy="185" r="175" fill="url(#g)"/>`);
  parts.push(`<ellipse cx="${cx}" cy="360" rx="130" ry="18" fill="#000" opacity=".3"/>`);
  // ปีก
  const wing = {
    bat: (s) => `<path d="M${cx + s * 50} 170 Q${cx + s * 150} 80 ${cx + s * 185} 120 L${cx + s * 160} 150 L${cx + s * 175} 185 L${cx + s * 140} 190 L${cx + s * 140} 230 Q${cx + s * 100} 210 ${cx + s * 60} 230 Z" fill="${c.secondary}" stroke="${c.primary}" stroke-width="4"/>`,
    feather: (s) => [0, 1, 2, 3].map((k) => `<ellipse cx="${cx + s * (90 + k * 22)}" cy="${150 + k * 14}" rx="18" ry="62" transform="rotate(${s * (40 + k * 12)} ${cx + s * (90 + k * 22)} ${150 + k * 14})" fill="${k % 2 ? c.primary : c.accent}" opacity=".9"/>`).join(''),
    crystal: (s) => [0, 1, 2].map((k) => `<polygon points="${cx + s * 60},${200 - k * 10} ${cx + s * (130 + k * 25)},${90 + k * 25} ${cx + s * (110 + k * 22)},${210 - k * 5}" fill="${c.glow}" stroke="${c.accent}" stroke-width="3" opacity=".85"/>`).join(''),
    flame: (s) => `<path d="M${cx + s * 55} 210 C${cx + s * 120} 200 ${cx + s * 110} 120 ${cx + s * 170} 70 C${cx + s * 160} 130 ${cx + s * 190} 160 ${cx + s * 150} 230 C${cx + s * 120} 250 ${cx + s * 80} 240 ${cx + s * 55} 210 Z" fill="${c.accent}" opacity=".85"/>`,
  }[p.wings];
  if (wing) parts.push(wing(-1), wing(1));
  // หาง
  const tail = {
    spike: `<path d="M${cx + 40} 320 Q${cx + 150} 340 ${cx + 175} 280 L${cx + 190} 300 L${cx + 170} 265 Q${cx + 130} 320 ${cx + 40} 300 Z" fill="${c.secondary}"/>`,
    blade: `<path d="M${cx + 40} 315 Q${cx + 130} 330 ${cx + 160} 300" stroke="${c.secondary}" stroke-width="18" fill="none" stroke-linecap="round"/><polygon points="${cx + 150},300 ${cx + 200},250 ${cx + 175},315" fill="${c.accent}"/>`,
    orb: `<path d="M${cx + 40} 315 Q${cx + 130} 330 ${cx + 150} 290" stroke="${c.secondary}" stroke-width="16" fill="none" stroke-linecap="round"/><circle cx="${cx + 155}" cy="280" r="20" fill="${c.glow}" stroke="${c.accent}" stroke-width="4"/>`,
    whip: `<path d="M${cx + 40} 315 C${cx + 120} 350 ${cx + 150} 260 ${cx + 190} 300" stroke="${c.secondary}" stroke-width="10" fill="none" stroke-linecap="round"/>`,
  }[p.tail];
  if (tail) parts.push(tail);
  // ลำตัว
  const body = {
    beast: `<ellipse cx="${cx}" cy="260" rx="95" ry="75" fill="url(#b)"/><rect x="${cx - 80}" y="290" width="34" height="65" rx="14" fill="${c.secondary}"/><rect x="${cx + 46}" y="290" width="34" height="65" rx="14" fill="${c.secondary}"/>`,
    wyrm: `<ellipse cx="${cx}" cy="270" rx="85" ry="70" fill="url(#b)"/><path d="M${cx - 30} 220 Q${cx} 160 ${cx + 10} 140 L${cx + 40} 150 Q${cx + 30} 190 ${cx + 30} 230 Z" fill="${c.primary}"/><rect x="${cx - 70}" y="300" width="30" height="55" rx="12" fill="${c.secondary}"/><rect x="${cx + 40}" y="300" width="30" height="55" rx="12" fill="${c.secondary}"/>`,
    golem: `<rect x="${cx - 85}" y="185" width="170" height="140" rx="18" fill="url(#b)"/><rect x="${cx - 130}" y="195" width="45" height="110" rx="16" fill="${c.secondary}"/><rect x="${cx + 85}" y="195" width="45" height="110" rx="16" fill="${c.secondary}"/><rect x="${cx - 70}" y="320" width="50" height="38" rx="8" fill="${c.secondary}"/><rect x="${cx + 20}" y="320" width="50" height="38" rx="8" fill="${c.secondary}"/><circle cx="${cx}" cy="250" r="16" fill="${c.glow}"/>`,
    serpent: `<path d="M${cx - 120} 340 Q${cx - 160} 280 ${cx - 70} 280 Q${cx + 40} 285 ${cx + 30} 220 Q${cx + 20} 170 ${cx} 160" stroke="url(#b)" stroke-width="58" fill="none" stroke-linecap="round"/>`,
    wraith: `<path d="M${cx - 80} 200 Q${cx} 150 ${cx + 80} 200 L${cx + 95} 330 L${cx + 60} 305 L${cx + 30} 345 L${cx} 310 L${cx - 30} 345 L${cx - 60} 305 L${cx - 95} 330 Z" fill="url(#b)" opacity=".92"/>`,
    colossus: `<path d="M${cx - 95} 190 L${cx + 95} 190 L${cx + 75} 320 L${cx - 75} 320 Z" fill="url(#b)"/><rect x="${cx - 145}" y="185" width="50" height="135" rx="22" fill="${c.secondary}"/><rect x="${cx + 95}" y="185" width="50" height="135" rx="22" fill="${c.secondary}"/><rect x="${cx - 65}" y="315" width="48" height="45" rx="10" fill="${c.secondary}"/><rect x="${cx + 17}" y="315" width="48" height="45" rx="10" fill="${c.secondary}"/>`,
  }[p.body];
  parts.push(body);
  // หัว
  const hy = p.body === 'serpent' ? 140 : p.body === 'golem' || p.body === 'colossus' ? 150 : 160;
  const head = {
    dragon: `<path d="M${cx - 48} ${hy} Q${cx} ${hy - 60} ${cx + 48} ${hy} L${cx + 30} ${hy + 40} Q${cx} ${hy + 55} ${cx - 30} ${hy + 40} Z" fill="${c.primary}"/>`,
    skull: `<circle cx="${cx}" cy="${hy}" r="44" fill="${shift(c.glow, 0, -6)}"/><rect x="${cx - 26}" y="${hy + 28}" width="52" height="22" rx="6" fill="${shift(c.glow, 0, -12)}"/>`,
    mask: `<path d="M${cx - 46} ${hy - 30} L${cx + 46} ${hy - 30} L${cx + 36} ${hy + 30} L${cx} ${hy + 48} L${cx - 36} ${hy + 30} Z" fill="${c.accent}"/>`,
    beak: `<circle cx="${cx}" cy="${hy}" r="40" fill="${c.primary}"/><polygon points="${cx - 14},${hy + 10} ${cx + 14},${hy + 10} ${cx},${hy + 50}" fill="${c.accent}"/>`,
    cyclops: `<circle cx="${cx}" cy="${hy}" r="46" fill="${c.primary}"/>`,
    crown: `<rect x="${cx - 40}" y="${hy - 35}" width="80" height="78" rx="22" fill="${c.primary}"/><polygon points="${cx - 42},${hy - 32} ${cx - 30},${hy - 62} ${cx - 14},${hy - 36} ${cx},${hy - 68} ${cx + 14},${hy - 36} ${cx + 30},${hy - 62} ${cx + 42},${hy - 32}" fill="${c.glow}"/>`,
  }[p.head];
  // เขา (วาดก่อนหัวเพื่อให้อยู่ด้านหลัง)
  const horn = {
    ram: `<path d="M${cx - 30} ${hy - 25} C${cx - 95} ${hy - 55} ${cx - 95} ${hy + 25} ${cx - 55} ${hy + 10}" stroke="${c.accent}" stroke-width="14" fill="none" stroke-linecap="round"/><path d="M${cx + 30} ${hy - 25} C${cx + 95} ${hy - 55} ${cx + 95} ${hy + 25} ${cx + 55} ${hy + 10}" stroke="${c.accent}" stroke-width="14" fill="none" stroke-linecap="round"/>`,
    spikes: [-2, -1, 0, 1, 2].map((k) => `<polygon points="${cx + k * 18 - 8},${hy - 30} ${cx + k * 18 + 8},${hy - 30} ${cx + k * 22},${hy - 75 + Math.abs(k) * 10}" fill="${c.accent}"/>`).join(''),
    antlers: [-1, 1].map((s) => `<path d="M${cx + s * 22} ${hy - 30} L${cx + s * 50} ${hy - 90} M${cx + s * 38} ${hy - 62} L${cx + s * 70} ${hy - 75} M${cx + s * 45} ${hy - 78} L${cx + s * 35} ${hy - 105}" stroke="${c.accent}" stroke-width="8" stroke-linecap="round" fill="none"/>`).join(''),
    crescent: `<path d="M${cx - 60} ${hy - 70} Q${cx} ${hy - 10} ${cx + 60} ${hy - 70} Q${cx} ${hy - 30} ${cx - 60} ${hy - 70} Z" fill="${c.glow}" stroke="${c.accent}" stroke-width="4"/>`,
    unicorn: `<polygon points="${cx - 9},${hy - 38} ${cx + 9},${hy - 38} ${cx},${hy - 110}" fill="${c.glow}" stroke="${c.accent}" stroke-width="3"/>`,
  }[p.horns];
  if (horn) parts.push(horn);
  parts.push(head);
  // ตา
  if (p.head === 'cyclops') parts.push(`<circle cx="${cx}" cy="${hy - 4}" r="17" fill="${c.eye}"/><circle cx="${cx}" cy="${hy - 4}" r="7" fill="#111"/>`);
  else if (p.head === 'skull') parts.push(`<circle cx="${cx - 16}" cy="${hy - 4}" r="11" fill="#111"/><circle cx="${cx + 16}" cy="${hy - 4}" r="11" fill="#111"/><circle cx="${cx - 16}" cy="${hy - 4}" r="4" fill="${c.eye}"/><circle cx="${cx + 16}" cy="${hy - 4}" r="4" fill="${c.eye}"/>`);
  else parts.push(`<ellipse cx="${cx - 17}" cy="${hy - 2}" rx="10" ry="6" fill="${c.eye}"/><ellipse cx="${cx + 17}" cy="${hy - 2}" rx="10" ry="6" fill="${c.eye}"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img">${parts.join('')}</svg>`;
}

module.exports = { procBoss, artSvg, digitsOf, ELEMENTS, BODIES, HORNS, HEADS, WINGS, TAILS, TITLES, RADIX, NAME_SPACE, SPACE, MUL, OFFSET, FIRST_PROC_LEVEL, gcd };
