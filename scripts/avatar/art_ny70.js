/*
  EnglishQuest Avatar — งานศิลป์ 2D: New Year 2570 (รางวัลกิจกรรม · collection newyear2570)
  สเปกเดียวกับ art.js (canvas 240×320 · เส้นขอบ #2b2440) — ตรงกับโมเดล 3D items_ny70.py · ออกแบบเองทั้งหมด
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
const TORSO = 'M80 166 Q120 152 160 166 Q166 202 158 242 Q120 252 82 242 Q74 202 80 166 Z';
const LONG_SLEEVES = (c) => limb(87, 174, 71, 234, 27, c) + limb(153, 174, 169, 234, 27, c);
const CUFFS = (c) => limb(72, 230, 70, 236, 27, c) + limb(168, 230, 170, 236, 27, c);
const knit = (id, clipD, ink, op = 0.32) => `<defs><pattern id="${id}" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M0.5 0.5 L3.5 5 L6.5 0.5" fill="none" stroke="${ink}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></pattern>
  <clipPath id="${id}c"><path d="${clipD}"/></clipPath></defs><path d="${clipD}" fill="url(#${id})" opacity="${op}"/>`;
const star5 = (x, y, r, fill, sw = 1.2) => {
  const pts = [];
  for (let i = 0; i < 10; i += 1) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * 0.45 : r; pts.push(`${f1(x + Math.cos(a) * rr)},${f1(y + Math.sin(a) * rr)}`); }
  return `<polygon points="${pts.join(' ')}" fill="${fill}" stroke="${OL}" stroke-width="${sw}" stroke-linejoin="round"/>`;
};
const NAVY = '#24326c';
const GOLD = '#f2c14e';

module.exports = function extend(A) {
  // สเวตเตอร์รุ่งอรุณ: น้ำเงินเที่ยงคืน · ดวงอาทิตย์ครึ่งดวง + รัศมี · แถบขอบฟ้าคอรัล/พีช · ดาวเล็ก
  A.TOPS.ny70_new_dawn = () => {
    const rays = Array.from({ length: 7 }, (_, k) => {
      const a = Math.PI + (Math.PI * (18 + k * 24)) / 180; const r0 = 17; const r1 = k % 2 ? 26 : 30;
      return L(`M${f1(120 + Math.cos(a) * r0)} ${f1(212 + Math.sin(a) * r0)} L${f1(120 + Math.cos(a) * r1)} ${f1(212 + Math.sin(a) * r1)}`, '#f7dc8f', 3.2);
    }).join('');
    return `${LONG_SLEEVES(NAVY)}${knit('nyd1', TORSO, '#121b45')}
    ${P(TORSO, NAVY)}${knit('nyd1b', TORSO, '#121b45', 0.36)}
    <g clip-path="url(#nyd1bc)"><rect x="70" y="222" width="100" height="7" fill="#ef7f63"/><rect x="70" y="229" width="100" height="4" fill="#f6b48a"/><rect x="70" y="233" width="100" height="3" fill="#ef7f63"/></g>
    ${rays}${Pt('M106 212 A14 14 0 0 1 134 212 Z', GOLD, 1.4)}${L('M86 212 L154 212', '#ef7f63', 2.6)}
    ${L('M107 217 L133 217', '#f6b48a', 1.8)}${L('M113 221 L127 221', '#f6b48a', 1.6)}
    ${[[94, 182, 3.4], [148, 178, 3], [152, 192, 2.4], [90, 196, 2.4]].map(([x, y, r]) => star5(x, y, r, '#f6ecd6', 0.8)).join('')}
    <text x="120" y="180" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="11.5" fill="${GOLD}" stroke="${OL}" stroke-width=".6">2570</text>
    ${Pt('M141 211 Q140 202 145 200 L144 196 L147 198 L150 196 L150 200 Q154 203 152 211 Z', '#e57a35', 1)}${Pt('M151 210 Q160 209 160 202 Q156 206 152 205 Z', '#e57a35', 1)}${D(159.5, 203, 1.4, '#fbf7ee')}
    ${CUFFS('#e8b84a')}${L('M100 162 Q120 168 140 162', '#e8b84a', 1.6)}${L('M102 160 Q120 172 138 160', '#e8b84a', 5)}${L('M86 240 Q120 252 154 240', '#e8b84a', 4)}`;
  };

  // หมวกปาร์ตี้หูจิ้งจอก (v1.43.0 รอบ 8 ตามภาพต้นแบบ): ที่คาดน้ำเงินขอบส้ม · หูจิ้งจอกใหญ่ (ขนในครีม ใบลอเรลทอง ปลายน้ำตาล) · ขอบขนแกะครีม
  //   กรวยน้ำเงิน ริบบิ้นทองเกลียว ดาวทอง · ปอมปอมส้ม + ปอมครีม · เชือกทองจี้ดาว · โบว์ครีมดาวทอง · พู่ทองสองข้าง
  A.HATS.ny70_fox_party = () => `${L('M68 94 Q70 34 120 30 Q170 34 172 94', OL, 9)}${L('M68 94 Q70 34 120 30 Q170 34 172 94', '#1e2c6b', 6)}${L('M70 94 Q72 36 120 32 Q168 36 170 94', '#d9692a', 1.6)}
    ${[[72, 66], [168, 66]].map(([x, y]) => `${L(`M${x} ${y - 6} L${x} ${y + 4}`, GOLD, 1.4)}${D(x, y + 5, 3.2, GOLD)}${P(`M${x - 3} ${y + 7} L${x + 3} ${y + 7} L${x + 4} ${y + 17} L${x - 4} ${y + 17} Z`, GOLD)}`).join('')}
    ${Pt('M64 56 Q56 30 70 6 Q74 0 78 4 Q96 22 104 46 Q86 52 64 56 Z', '#e8782f', 2)}${Pt('M72 50 Q66 34 74 20 Q88 30 96 46 Q84 49 72 50 Z', '#f7ebd3', 1.2)}${Pt('M68 14 Q72 2 78 4 Q84 10 88 18 Q78 14 68 14 Z', '#4a2e1e', 1)}
    ${Pt('M176 56 Q184 30 170 6 Q166 0 162 4 Q144 22 136 46 Q154 52 176 56 Z', '#e8782f', 2)}${Pt('M168 50 Q174 34 166 20 Q152 30 144 46 Q156 49 168 50 Z', '#f7ebd3', 1.2)}${Pt('M172 14 Q168 2 162 4 Q156 10 152 18 Q162 14 172 14 Z', '#4a2e1e', 1)}
    ${[[80, 30, -1], [84, 38, 1], [78, 42, -1], [160, 30, 1], [156, 38, -1], [162, 42, 1]].map(([x, y, k]) => `<path d="M${x} ${y} q${3 * k} -3 ${5 * k} 0 q${-2 * k} 3 ${-5 * k} 0 Z" fill="#d9a521"/>`).join('')}${L('M82 46 Q80 36 82 26', '#d9a521', 1)}${L('M158 46 Q160 36 158 26', '#d9a521', 1)}
    ${P('M96 38 L146 -8 Q150 -4 147 0 L144 38 Q120 44 96 38 Z', NAVY)}
    ${L('M100 30 Q124 34 142 22 M108 16 Q128 16 144 4', GOLD, 3)}
    ${[[112, 24, 4], [134, 12, 3.4], [124, 2, 2.6]].map(([x, y, r]) => star5(x, y, r, GOLD, 0.8)).join('')}
    ${Pt('M92 38 Q120 48 148 38 Q150 46 146 48 Q120 56 94 48 Q90 46 92 38 Z', '#f7ebd3', 2)}${[96, 104, 112, 120, 128, 136, 144].map((x) => D(x, 46, 2.6, '#fbf4e6')).join('')}
    ${Pt('M120 50 Q106 40 100 46 Q100 56 120 52 Z', '#fbf3e2', 1.4)}${Pt('M120 50 Q134 40 140 46 Q140 56 120 52 Z', '#fbf3e2', 1.4)}${L('M102 47 Q110 43 118 49 M138 47 Q130 43 122 49', GOLD, 1)}${star5(120, 51, 4, GOLD, 0.8)}
    ${L('M152 -8 Q160 4 160 16', GOLD, 1.2)}${star5(160, 19, 3.2, GOLD, 0.8)}
    ${Pt('M134 -14 Q140 -30 156 -26 Q166 -16 156 -4 Q140 0 134 -14 Z', '#f07f2a', 1.8)}${Pt('M156 -16 Q166 -20 170 -10 Q166 -2 158 -6 Z', '#fbf4e6', 1.3)}`;
};
