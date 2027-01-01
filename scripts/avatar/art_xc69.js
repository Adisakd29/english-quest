/*
  EnglishQuest Avatar — งานศิลป์ 2D: Christmas Collection 2569 (ขายใน Coin Shop · collection xmas2569)
  สเปกเดียวกับ art.js (canvas 240×320 · เส้นขอบ #2b2440) — ออกแบบให้ตรงกับโมเดล 3D ชิ้นเดียวกัน (scripts/avatar3d/blender/items_xc69.py)
  ออกแบบเองทั้งหมด (ไม่อ้างอิงตัวละคร/แบรนด์ใด) · ไม่มีฮู้ดบนเสื้อยืด/สเวตเตอร์
*/
const OL = '#2b2440';
const SW = 2.5;
const f1 = (n) => Number(n).toFixed(1);
const limb = (x1, y1, x2, y2, w, color) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${OL}" stroke-width="${w + SW * 2}" stroke-linecap="round"/>`
  + `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`;
const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" stroke="${OL}" stroke-width="${SW}" stroke-linejoin="round" ${extra}/>`;
const Pt = (d, fill, w = 1.6) => `<path d="${d}" fill="${fill}" stroke="${OL}" stroke-width="${w}" stroke-linejoin="round"/>`;
const L = (d, color = OL, w = 2.5, extra = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const C = (x, y, r, fill, sw = 2) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" fill="${fill}" stroke="${OL}" stroke-width="${sw}"/>`;
const D = (x, y, r, fill, extra = '') => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" fill="${fill}" ${extra}/>`;
const mirror = (s) => `<g transform="translate(240,0) scale(-1,1)">${s}</g>`;
const both = (s) => s + mirror(s);
const TORSO = 'M80 166 Q120 152 160 166 Q166 202 158 242 Q120 252 82 242 Q74 202 80 166 Z';
const SHORT_SLEEVES = (c) => limb(87, 174, 80, 200, 27, c) + limb(153, 174, 160, 200, 27, c);
const SLEEVE_TRIM = (c) => limb(81, 196, 80, 200, 27, c) + limb(159, 196, 160, 200, 27, c);
const LONG_SLEEVES = (c) => limb(87, 174, 71, 234, 27, c) + limb(153, 174, 169, 234, 27, c);
const CUFFS = (c) => limb(72, 230, 70, 236, 27, c) + limb(168, 230, 170, 236, 27, c);
const crew = (c) => L('M104 158 Q120 170 136 158', c, 3.4);
const hem = (c) => L('M84 238 Q120 248 156 238', c, 3);
const FUR = '#fbf7ee';
const fur = (d, w = 9) => L(d, OL, w + 4) + L(d, FUR, w);
const RED = '#d23a3f';
const GREEN = '#24814f';
const GOLD = '#f2c64e';
/** ดาว 5 แฉก */
const star5 = (x, y, r, fill, sw = 1.4) => {
  const pts = [];
  for (let i = 0; i < 10; i += 1) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * 0.45 : r; pts.push(`${f1(x + Math.cos(a) * rr)},${f1(y + Math.sin(a) * rr)}`); }
  return `<polygon points="${pts.join(' ')}" fill="${fill}" stroke="${OL}" stroke-width="${sw}" stroke-linejoin="round"/>`;
};
/** ประกาย 4 แฉก (ไม่มีเส้นขอบ) */
const star4 = (x, y, r, fill) => `<path d="M${f1(x)} ${f1(y - r)} Q${f1(x + r * 0.22)} ${f1(y - r * 0.22)} ${f1(x + r)} ${f1(y)} Q${f1(x + r * 0.22)} ${f1(y + r * 0.22)} ${f1(x)} ${f1(y + r)} Q${f1(x - r * 0.22)} ${f1(y + r * 0.22)} ${f1(x - r)} ${f1(y)} Q${f1(x - r * 0.22)} ${f1(y - r * 0.22)} ${f1(x)} ${f1(y - r)} Z" fill="${fill}"/>`;
/** เกล็ดหิมะ 6 แฉกมีกิ่ง */
const flake = (x, y, r, c = '#ffffff', w = 1.6) => Array.from({ length: 6 }, (_, i) => {
  const a = (i * Math.PI) / 3;
  const ex = x + Math.cos(a) * r; const ey = y + Math.sin(a) * r;
  const mx = x + Math.cos(a) * r * 0.6; const my = y + Math.sin(a) * r * 0.6;
  const b1 = a + 0.7; const b2 = a - 0.7; const br = r * 0.3;
  return L(`M${f1(x)} ${f1(y)} L${f1(ex)} ${f1(ey)} M${f1(mx)} ${f1(my)} L${f1(mx + Math.cos(b1) * br)} ${f1(my + Math.sin(b1) * br)} M${f1(mx)} ${f1(my)} L${f1(mx + Math.cos(b2) * br)} ${f1(my + Math.sin(b2) * br)}`, c, w);
}).join('');
/** ใบฮอลลี่ 2 ใบ + ผลแดง 3 ผล */
const holly = (x, y, s = 1) => {
  const leaf = (rot) => `<path transform="translate(${x} ${y}) rotate(${rot}) scale(${s})" d="M0 0 Q4 -4 8 -3 Q9 -6 13 -5 Q13 -2 16 0 Q13 2 13 5 Q9 6 8 3 Q4 4 0 0 Z" fill="#2f8a4f" stroke="${OL}" stroke-width="1.2" stroke-linejoin="round"/>`;
  return leaf(200) + leaf(-20) + C(x - 2 * s, y - 2 * s, 2.6 * s, '#e0313b', 1) + C(x + 2.5 * s, y - 2.5 * s, 2.6 * s, '#e0313b', 1) + C(x, y + 2 * s, 2.6 * s, '#e0313b', 1);
};
/** ลายถัก (V ซ้อน) — clip ด้วยรูปทรง */
const knit = (id, clipD, ink, op = 0.32) => `<defs><pattern id="${id}" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M0.5 0.5 L3.5 5 L6.5 0.5" fill="none" stroke="${ink}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></pattern>
  <clipPath id="${id}c"><path d="${clipD}"/></clipPath></defs><path d="${clipD}" fill="url(#${id})" opacity="${op}"/>`;
const SLEEVE_KNIT = (id, ink) => `<g opacity=".3"><line x1="87" y1="174" x2="71" y2="230" stroke="url(#${id})" stroke-width="24" stroke-linecap="round"/><line x1="153" y1="174" x2="169" y2="230" stroke="url(#${id})" stroke-width="24" stroke-linecap="round"/></g>`;
/** แถบลายซิกแซ็กบนเสื้อถัก */
const zigBand = (y, base, ink, clip) => {
  let d = `M76 ${y + 3}`;
  for (let x = 76; x <= 164; x += 8) d += ` L${x + 4} ${y + 9} L${x + 8} ${y + 3}`;
  return `<g clip-path="url(#${clip})"><rect x="70" y="${y}" width="100" height="12" fill="${base}"/>${L(d, ink, 2.2)}</g>${L(`M78 ${y} Q120 ${y + 4} 162 ${y}`, OL, 1.2, 'opacity=".5"')}`;
};

module.exports = function extend(A) {
  /* ============ เสื้อยืด (5) ============ */
  A.TOPS.xc69_tee_merry = () => `${SHORT_SLEEVES('#fbfaf6')}${SLEEVE_TRIM(RED)}${P(TORSO, '#fbfaf6')}${crew(RED)}${hem(RED)}
    <text x="120" y="198" text-anchor="middle" font-family="'Arial Black','Segoe UI Black',Arial,sans-serif" font-weight="900" font-size="15" letter-spacing=".8" fill="${RED}" stroke="${OL}" stroke-width=".6">MERRY</text>
    <text x="120" y="213" text-anchor="middle" font-family="'Arial Black','Segoe UI Black',Arial,sans-serif" font-weight="900" font-size="10" letter-spacing=".2" fill="${GREEN}" stroke="${OL}" stroke-width=".5">CHRISTMAS</text>
    ${holly(120, 228, 0.9)}${star5(92, 180, 4.5, GOLD, 1)}${star5(148, 182, 4, GOLD, 1)}${star5(150, 224, 3, GOLD, 0.9)}${star5(90, 226, 3, GOLD, 0.9)}`;

  A.TOPS.xc69_tee_santa = () => `${SHORT_SLEEVES('#cf3a3e')}${SLEEVE_TRIM('#fbfaf6')}${P(TORSO, '#cf3a3e')}${crew('#fbfaf6')}${hem('#a92c31')}
    ${Pt('M98 214 Q96 238 120 244 Q144 238 142 214 Q132 222 120 220 Q108 222 98 214 Z', FUR)}
    ${C(120, 206, 15, '#f6cfae', 1.6)}
    ${Pt('M102 196 Q108 172 132 168 Q142 170 146 178 Q136 176 134 184 L138 196 Z', '#e0383e')}${C(148, 180, 4.5, FUR, 1.2)}
    ${Pt('M100 194 Q120 188 140 194 L140 201 Q120 196 100 201 Z', FUR)}
    ${D(114, 207, 1.8, OL)}${D(126, 207, 1.8, OL)}${C(120, 212, 3, '#f09a8e', 1)}
    ${Pt('M108 218 Q114 214 120 217 Q126 214 132 218 Q126 222 120 220 Q114 222 108 218 Z', FUR, 1.2)}${D(108, 213, 2.4, '#ff9aa8', 'opacity=".6"')}${D(132, 213, 2.4, '#ff9aa8', 'opacity=".6"')}`;

  A.TOPS.xc69_tee_tree = () => `${SHORT_SLEEVES('#2a8c55')}${SLEEVE_TRIM('#1f6a40')}${P(TORSO, '#2a8c55')}${crew('#1f6a40')}${hem('#1f6a40')}
    ${Pt('M120 180 L134 202 L127 202 L140 220 L131 220 L146 236 L94 236 L109 220 L100 220 L113 202 L106 202 Z', '#195c36', 1.6)}
    ${Pt('M116 236 L124 236 L124 243 L116 243 Z', '#7a4a2a', 1.2)}
    ${L('M110 208 Q120 214 131 206 M104 224 Q120 232 138 222', GOLD, 1.6)}
    ${[[116, 199, '#e0313b'], [127, 211, '#4fa3ff'], [110, 216, '#f2c64e'], [133, 228, '#e0313b'], [105, 231, '#f7f2ff'], [120, 226, '#c25cff'], [126, 197, '#f2c64e']].map(([x, y, c]) => C(x, y, 2.6, c, 1)).join('')}
    ${star5(120, 177, 6.5, GOLD, 1.3)}${[[92, 186], [150, 192], [96, 214], [148, 230]].map(([x, y]) => flake(x, y, 3.6, '#e6f4ea', 1)).join('')}`;

  A.TOPS.xc69_tee_cat = () => `${SHORT_SLEEVES('#f6ecd6')}${SLEEVE_TRIM('#d9c9a8')}${P(TORSO, '#f6ecd6')}${crew('#d9c9a8')}${hem('#d9c9a8')}
    ${Pt('M101 200 L104 184 L113 194 Z', '#ef9a3c', 1.4)}${Pt('M139 200 L136 184 L127 194 Z', '#ef9a3c', 1.4)}
    <ellipse cx="120" cy="208" rx="20" ry="17" fill="#ef9a3c" stroke="${OL}" stroke-width="1.6"/>
    ${L('M112 194 L114 199 M120 192 L120 198 M128 194 L126 199', '#c76f1f', 1.6)}
    ${Pt('M98 196 Q104 176 126 172 Q138 172 142 180 Q132 178 132 186 L142 196 Z', '#dc343b', 1.4)}${C(144, 182, 4, FUR, 1.1)}
    ${Pt('M98 193 Q120 186 142 193 L142 199 Q120 194 98 199 Z', FUR, 1.3)}
    <ellipse cx="112" cy="208" rx="2.6" ry="3.2" fill="${OL}"/><ellipse cx="128" cy="208" rx="2.6" ry="3.2" fill="${OL}"/>${D(113, 207, 0.9, '#fff')}${D(129, 207, 0.9, '#fff')}
    <ellipse cx="120" cy="217" rx="7" ry="5" fill="#fff8ee"/>${Pt('M117.5 213.5 L122.5 213.5 L120 216.5 Z', '#ff8fa0', 0.9)}
    ${L('M120 216.5 Q118 219 116 218 M120 216.5 Q122 219 124 218', OL, 1.1)}${L('M102 214 L92 212 M102 218 L92 220 M138 214 L148 212 M138 218 L148 220', OL, 1)}
    ${star4(94, 232, 4, GOLD)}${star4(148, 232, 3.4, GOLD)}`;

  A.TOPS.xc69_tee_snowman = () => `${SHORT_SLEEVES('#26467e')}${SLEEVE_TRIM('#1b3361')}${P(TORSO, '#26467e')}${crew('#1b3361')}${hem('#1b3361')}
    ${C(120, 222, 15, '#fbfdff', 1.6)}${C(120, 196, 11, '#fbfdff', 1.6)}
    ${Pt('M110 188 L130 188 L130 191 L110 191 Z', '#1d1a24', 1)}${Pt('M113 176 L127 176 L127 189 L113 189 Z', '#1d1a24', 1.2)}${Pt('M113 184 L127 184 L127 187 L113 187 Z', '#d6343a', 0.6)}
    ${D(116, 195, 1.5, OL)}${D(124, 195, 1.5, OL)}${Pt('M120 198 L128 200 L120 201 Z', '#f08a2c', 0.8)}${L('M115 202 Q120 205 125 202', OL, 1.2)}
    ${Pt('M108 205 Q120 210 132 205 L132 210 Q120 214 108 210 Z', '#d6343a', 1.1)}${Pt('M124 209 L130 209 L131 222 L125 222 Z', '#d6343a', 1.1)}
    ${D(120, 218, 1.6, OL)}${D(120, 225, 1.6, OL)}${D(120, 232, 1.6, OL)}${L('M106 214 L94 204 M134 214 L146 204', '#7a4a2a', 1.8)}
    ${[[92, 180], [148, 178], [96, 232], [146, 230], [140, 194]].map(([x, y]) => flake(x, y, 3.8, '#dbe9ff', 1)).join('')}`;

  /* ============ สเวตเตอร์ถัก (2) — ลายถักจริง ไม่มีฮู้ด ============ */
  A.TOPS.xc69_knit_reindeer = () => `${LONG_SLEEVES('#22784a')}${knit('xck1', TORSO, '#0f4d2c')}${SLEEVE_KNIT('xck1', '#0f4d2c')}
    ${P(TORSO, '#22784a')}${knit('xck1b', TORSO, '#0f4d2c', 0.38)}
    ${zigBand(170, '#f3e6cf', '#d23a3f', 'xck1bc')}${zigBand(228, '#f3e6cf', '#d23a3f', 'xck1bc')}
    ${CUFFS('#b8323a')}${L('M102 160 Q120 172 138 160', '#b8323a', 5)}${L('M86 240 Q120 252 154 240', '#b8323a', 4)}
    ${Pt('M106 214 Q104 204 112 200 L130 200 Q136 202 136 208 L134 216 L131 216 L130 210 L112 210 L110 216 L106 216 Z', '#f3e6cf', 1.3)}
    ${Pt('M130 200 Q134 192 140 192 Q143 194 142 197 L136 204 Z', '#f3e6cf', 1.3)}${L('M106 216 L106 223 M111 216 L111 223 M129 216 L129 223 M134 216 L134 223', '#f3e6cf', 2.2)}
    ${L('M138 192 L135 184 L131 182 M135 186 L139 181 M140 192 L144 185 L148 184 M143 187 L141 182', '#c79a5b', 1.6)}
    ${C(143, 197, 2.2, '#ff3b3b', 0.9)}${D(138, 195, 0.9, OL)}
    ${[[92, 196], [150, 212], [96, 222]].map(([x, y]) => flake(x, y, 3.2, '#f3e6cf', 1.1)).join('')}${star5(146, 198 - 10, 2.4, GOLD, 0.6)}`;

  A.TOPS.xc69_knit_nordic = () => `${LONG_SLEEVES('#c4343a')}${knit('xck2', TORSO, '#7e1a20')}${SLEEVE_KNIT('xck2', '#7e1a20')}
    ${P(TORSO, '#c4343a')}${knit('xck2b', TORSO, '#7e1a20', 0.38)}
    ${zigBand(170, '#fbf7ee', GREEN, 'xck2bc')}${zigBand(230, '#fbf7ee', GREEN, 'xck2bc')}
    ${CUFFS('#fbf7ee')}${L('M102 160 Q120 172 138 160', '#fbf7ee', 5)}${L('M86 241 Q120 253 154 241', '#fbf7ee', 4)}
    ${flake(120, 204, 17, '#fbf7ee', 3)}${C(120, 204, 3.6, GOLD, 1)}
    ${[[94, 194], [146, 194], [94, 216], [146, 216]].map(([x, y]) => `${L(`M${x - 4} ${y} L${x} ${y - 4} L${x + 4} ${y} L${x} ${y + 4} Z`, '#fbf7ee', 1.6)}${D(x, y, 1, GOLD)}`).join('')}`;

  /* ============ ชุดซานต้า (outerwear: แจ็กเก็ตสั้น + กางเกง) ============ */
  A.OUTER.xc69_santa_suit = () => {
    const leg = (x) => P(`M${x - 15} 238 L${x + 15} 238 L${x + 14} 290 L${x - 14} 290 Z`, '#c83338');
    return `${leg(102)}${leg(138)}${fur('M88 290 L116 290', 8)}${fur('M124 290 L152 290', 8)}
    ${LONG_SLEEVES('#d23a3f')}${limb(72, 230, 70, 236, 30, FUR)}${limb(168, 230, 170, 236, 30, FUR)}
    ${P('M80 166 Q120 152 160 166 Q166 206 162 254 Q120 262 78 254 Q74 206 80 166 Z', '#d23a3f')}
    ${fur('M80 254 Q120 264 160 254', 9)}${fur('M120 164 L120 252', 8)}
    ${P('M80 222 L160 222 L161 234 L79 234 Z', '#221614')}${P('M110 219 L130 219 L130 237 L110 237 Z', GOLD)}<rect x="115" y="224" width="10" height="8" fill="#221614"/>
    ${[184, 202].map((y) => C(120, y, 2.8, GOLD, 1.1)).join('')}
    ${P('M94 158 Q120 172 146 158 Q144 174 120 176 Q96 174 94 158 Z', FUR)}`;
  };

  /* ============ ใบหน้า (3) — ต่างกันชัดเจน ============ */
  // 1) แก้มแดงหน้าหนาว: ตาโค้งยิ้ม · แก้มแดงก่ำกว้าง + กระ · ปากยิ้มกว้าง
  A.FACES.xc69_rosy = `${both(`<ellipse cx="88" cy="124" rx="12" ry="7" fill="#ee5f6c" opacity=".72"/>${[[82, 124], [88, 121], [94, 124]].map(([x, y]) => D(x, y, 1.2, '#b8434a')).join('')}`)}
    ${both(L('M92 108 Q100 98 108 108', OL, 3.6))}${both(L('M90 89 Q100 84 109 88', OL, 3))}
    <path d="M106 126 Q120 146 134 126 Z" fill="#c2435a" stroke="${OL}" stroke-width="2.5" stroke-linejoin="round"/><path d="M112 134 Q120 139 128 134" fill="none" stroke="#ff9db0" stroke-width="3" stroke-linecap="round"/>`;
  // 2) ดวงตาดาวทอง: ตาขาว + ม่านตาเป็นดาว 5 แฉกสีทอง + ประกาย
  A.FACES.xc69_stars = `<ellipse cx="88" cy="123" rx="8" ry="4.5" fill="#ff8fa3" opacity=".42"/><ellipse cx="152" cy="123" rx="8" ry="4.5" fill="#ff8fa3" opacity=".42"/>
    ${both(`<ellipse cx="100" cy="106" rx="8.4" ry="9.6" fill="#ffffff" stroke="${OL}" stroke-width="2.2"/>${star5(100, 107, 7.2, '#ffc928', 1.1)}${D(102.5, 103, 1.6, '#fff')}${star4(85, 96, 4, '#ffe27a')}`)}
    ${both(L('M90 88 Q100 83 109 87', OL, 3))}
    <path d="M112 127 Q120 136 128 127 Z" fill="#c2435a" stroke="${OL}" stroke-width="2.3" stroke-linejoin="round"/>`;
  // 3) จมูกเรนเดียร์: จมูกกลมแดงมันวาว · ตาโต · ยิ้มกว้าง · จุดน้ำตาลบนแก้ม
  A.FACES.xc69_rudolph = `<ellipse cx="88" cy="124" rx="8" ry="4.5" fill="#ff8fa3" opacity=".4"/><ellipse cx="152" cy="124" rx="8" ry="4.5" fill="#ff8fa3" opacity=".4"/>
    ${both(`<ellipse cx="100" cy="105" rx="8" ry="9.4" fill="#ffffff" stroke="${OL}" stroke-width="2.2"/><ellipse cx="101" cy="107" rx="5.4" ry="6.4" fill="#4a2f6e"/>${D(102.8, 104, 1.9, '#fff')}${[[80, 116], [84, 112], [86, 118]].map(([x, y]) => D(x, y, 1.4, '#b98a5e')).join('')}`)}
    ${both(L('M90 87 Q100 82 109 86', OL, 3))}
    <circle cx="120" cy="117" r="8" fill="#e4252f" stroke="${OL}" stroke-width="2.2"/><ellipse cx="117" cy="114" rx="2.6" ry="1.8" fill="#ffffff" opacity=".85"/>
    ${L('M106 131 Q120 142 134 131', OL, 3)}`;

  /* ============ หมวก (3) ============ */
  // หมวกซานต้า: ปลายพับลงด้านข้าง + ใบฮอลลี่ + กระดิ่งทองที่ปลาย
  A.HATS.xc69_santa = () => `${P('M64 84 C62 44 92 24 122 24 C150 24 170 40 180 64 Q188 82 186 104 L172 98 Q172 80 162 68 Q166 78 170 84 Z', '#d6343a')}
    ${L('M124 28 Q158 34 178 70', '#a8282d', 2)}${C(186, 110, 10, FUR, 2.2)}${C(186, 124, 5, GOLD, 1.6)}${L('M183 126 L189 126', '#8a6a10', 1.2)}
    ${fur('M60 86 Q120 70 180 86', 15)}${holly(80, 78, 1.1)}`;
  // ที่คาดผมเขากวางกระดิ่ง: คาดแดง · เขาทองแดง · โบว์แดง · กระดิ่งทองห้อย
  A.HATS.xc69_bell_antlers = () => `${L('M68 94 Q70 34 120 30 Q170 34 172 94', OL, 10)}${L('M68 94 Q70 34 120 30 Q170 34 172 94', '#c8262f', 6)}
    ${both(`${L('M90 40 Q82 22 86 2 M86 22 Q74 16 70 4 M86 12 Q96 6 100 -4', OL, 8)}${L('M90 40 Q82 22 86 2 M86 22 Q74 16 70 4 M86 12 Q96 6 100 -4', '#b57a45', 4.4)}
      ${Pt('M90 44 L78 38 L78 50 Z', '#d6343a', 1.4)}${Pt('M90 44 L102 38 L102 50 Z', '#d6343a', 1.4)}${C(90, 44, 3, '#a8262d', 1.2)}
      ${L('M90 47 L90 56', '#8a6a10', 1.4)}${C(90, 61, 5.5, GOLD, 1.6)}${L('M86 63 L94 63', '#8a6a10', 1.2)}${D(90, 66, 1.4, '#8a6a10')}`)}`;
  // บีนนี่ถักลายเกล็ดหิมะ: กรมท่า แถบแดง เกล็ดหิมะขาว ปอมปอมใหญ่
  A.HATS.xc69_flake_beanie = () => `<defs><pattern id="xcbn" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0.5 0.5 L3 4.5 L5.5 0.5" fill="none" stroke="#0e1d3d" stroke-width="1.1"/></pattern></defs>
    ${P('M62 92 C58 44 92 26 120 26 C148 26 182 44 178 92 Z', '#203a73')}<path d="M62 92 C58 44 92 26 120 26 C148 26 182 44 178 92 Z" fill="url(#xcbn)" opacity=".4"/>
    ${P('M60 76 Q120 64 180 76 L182 98 Q120 88 58 98 Z', '#1a2f5e')}${L('M60 83 Q120 72 180 83', '#d23a3f', 4)}
    ${[[78, 56], [98, 46], [120, 42], [142, 46], [162, 56]].map(([x, y]) => flake(x, y, 5, '#ffffff', 1.4)).join('')}
    ${[70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170].map((x) => L(`M${x} 88 L${x} 96`, '#0e1d3d', 1.2, 'opacity=".6"')).join('')}
    ${C(120, 22, 13, '#fbfaf6', 2.2)}${L('M112 16 Q116 12 122 14 M114 26 Q120 30 128 24', '#d7dbe5', 1.6)}`;

  /* ============ ของประกอบ (3) ============ */
  A.ACCESSORIES.xc69_scarf = () => `${P('M90 154 Q120 170 150 154 L152 170 Q120 186 88 170 Z', '#d23a3f')}
    ${L('M90 160 Q120 175 150 160', '#fbfaf6', 2.6)}${L('M90 166 Q120 181 151 166', GREEN, 2.2)}
    ${P('M126 170 L144 168 L148 226 L130 228 Z', '#d23a3f')}
    ${L('M128 186 L145 184 M129 192 L146 190', '#fbfaf6', 2.6)}${L('M129 198 L146 196', GREEN, 2.2)}${flake(137, 212, 5, '#fbfaf6', 1.4)}
    ${[131, 135, 139, 143, 147].map((x) => L(`M${x} 228 L${x} 236`, '#fbfaf6', 2.2)).join('')}${flake(104, 166, 3.4, '#fbfaf6', 1.1)}`;
  A.ACCESSORIES.xc69_giftbag = () => `${L('M148 160 Q120 190 92 224', OL, 6)}${L('M148 160 Q120 190 92 224', '#e6b84a', 3.4)}
    ${P('M74 222 L110 220 L112 252 L76 254 Z', '#d23a3f')}${Pt('M90 221 L96 221 L97 253 L91 253 Z', GOLD, 1.2)}${Pt('M75 234 L111 232 L111 238 L75 240 Z', GOLD, 1.2)}
    ${Pt('M93 221 Q82 208 84 216 Q86 222 93 221 Z', GOLD, 1.3)}${Pt('M93 221 Q104 208 102 216 Q100 222 93 221 Z', GOLD, 1.3)}${C(93, 221, 2.6, '#d9a83a', 1.1)}
    ${star4(104, 246, 2.6, '#fff4c8')}`;
  A.ACCESSORIES.xc69_bell_necklace = () => `${L('M100 160 Q120 184 140 160', OL, 4.4)}${L('M100 160 Q120 184 140 160', GOLD, 2.4)}
    ${Pt('M114 180 L120 184 L126 180 L126 186 L120 184 L114 186 Z', '#d61f2b', 1.2)}
    ${P('M110 200 Q110 186 120 186 Q130 186 130 200 Q132 203 120 203 Q108 203 110 200 Z', GOLD)}
    ${L('M112 197 Q120 199 128 197', '#b0841a', 1.4)}${L('M120 196 L120 201', '#6b4410', 1.6)}${C(120, 204, 2.4, '#d9a83a', 1)}${D(116, 191, 1.6, '#fff4c8', 'opacity=".85"')}`;

  /* ============ เอฟเฟกต์ (2) ============ */
  // ออร่าเกล็ดหิมะ: เกล็ดหิมะหลายขนาดโคจรรอบตัว (หน้า) + วงแสงฟ้าจาง (หลัง)
  A.EFFECTS.xc69_snow_aura = {
    back: () => `<defs><radialGradient id="xcsa" cx=".5" cy=".5" r=".5"><stop offset=".55" stop-color="#bfe6ff" stop-opacity="0"/><stop offset=".8" stop-color="#bfe6ff" stop-opacity=".35"/><stop offset="1" stop-color="#bfe6ff" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="120" cy="176" rx="112" ry="148" fill="url(#xcsa)"/>${L('M20 190 Q120 236 220 190', '#e6f6ff', 2, 'opacity=".5"')}`,
    front: () => [[30, 74, 9], [210, 92, 11], [22, 160, 7], [218, 176, 8], [40, 240, 10], [204, 258, 7], [64, 34, 6], [178, 30, 7], [120, 300, 6]]
      .map(([x, y, r]) => flake(x, y, r, '#7fc4f0', 3.4) + flake(x, y, r, '#ffffff', 1.4)).join('')
      + [[50, 116], [194, 134], [34, 204], [208, 222]].map(([x, y]) => star4(x, y, 4, '#ffffff')).join(''),
  };
  // Christmas Magic: สายไฟหลากสีพันเป็นเกลียวรอบตัว + ดาวทอง + ประกาย
  A.EFFECTS.xc69_magic = {
    back: () => `${L('M30 270 Q120 300 210 236 Q240 200 120 176 Q10 156 40 118 Q70 84 196 92', OL, 4, 'opacity=".55"')}${L('M30 270 Q120 300 210 236 Q240 200 120 176 Q10 156 40 118 Q70 84 196 92', '#2f5a3a', 2.2)}`,
    front: () => {
      const bulbs = [[38, 272, '#ff3b4a'], [70, 284, '#ffd23a'], [104, 290, '#3bc4ff'], [140, 284, '#5bff7a'], [176, 266, '#ff6be0'], [206, 240, '#ffd23a'],
        [204, 202, '#ff3b4a'], [168, 184, '#3bc4ff'], [62, 160, '#5bff7a'], [30, 132, '#ff6be0'], [48, 106, '#ffd23a'], [92, 92, '#ff3b4a'], [140, 88, '#3bc4ff'], [184, 92, '#5bff7a']];
      return bulbs.map(([x, y, c]) => `${D(x, y, 9, c, 'opacity=".25"')}<ellipse cx="${x}" cy="${y}" rx="3.6" ry="5" fill="${c}" stroke="${OL}" stroke-width="1.2"/>${D(x - 1, y - 2, 1.1, '#ffffff', 'opacity=".9"')}`).join('')
        + [[26, 60, 8], [214, 54, 9], [222, 140, 6], [18, 210, 7], [120, 20, 7]].map(([x, y, r]) => star5(x, y, r, GOLD, 1.3)).join('')
        + [[60, 40], [182, 120], [36, 180], [200, 300], [96, 62]].map(([x, y]) => star4(x, y, 4.5, '#fff1b0')).join('');
    },
  };
};
