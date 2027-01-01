#!/usr/bin/env node
/*
  v1.21.0 สร้างภาพกรอบจาก config/cosmetics.js (ออกแบบเองทั้งหมด — ไม่ใช้ภาพจากเกมอื่น)
    - public/assets/frames/frames.svg      : <symbol id="pf_*"> กรอบโปรไฟล์ (viewBox 100×100)
      รูปโปรไฟล์ถูกย่อเหลือวงกลมรัศมี 39 ตรงกลาง (CSS .has-pf) → กรอบใช้พื้นที่รอบรูปทั้งสี่เหลี่ยม: วงโลหะ + อัญมณี ช่อใบไม้ ปีก มงกุฎ ริบบิ้น
    - public/css/cosmetics-frames.css      : สีของกรอบแชทแต่ละแบบ (+ ลายมุมเป็น SVG data URI)
  รัน: node scripts/build-frames.js
  แบบที่ 2 (13 พ.ย. 2569): ออกแบบใหม่ให้ละเอียดขึ้นตามคำขอ — โลหะเงาไล่แสง · อัญมณีเจียระไนในตัวเรือน · ช่อใบไม้ · ปีก · มงกุฎ · ริบบิ้นเลขเลเวล
*/
const fs = require('fs');
const path = require('path');
const { PROFILE_FRAMES, CHAT_FRAMES } = require('../config/cosmetics');

const r2 = (n) => Math.round(n * 100) / 100;
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = (c) => `#${c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
const mix = (a, b, t) => toHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t));
const dark = (h, t = 0.45) => mix(h, '#000000', t);
const light = (h, t = 0.5) => mix(h, '#ffffff', t);
const C = 50;
const pt = (deg, r) => { const a = (deg * Math.PI) / 180; return [r2(C + Math.cos(a) * r), r2(C + Math.sin(a) * r)]; };   // 0° = ขวา · 90° = ล่าง
function star(R, r, n = 5, rot = -90) {
  const p = [];
  for (let i = 0; i < n * 2; i += 1) { const a = ((rot + (180 / n) * i) * Math.PI) / 180; const rr = i % 2 ? r : R; p.push(`${r2(Math.cos(a) * rr)},${r2(Math.sin(a) * rr)}`); }
  return `M${p.join('L')}Z`;
}

/* ---------------- โลหะ/สี ---------------- */
const METAL = {
  gold: ['#FFF8D6', '#F8D45C', '#C8901E', '#FFE68A', '#9A6212'],
  silver: ['#FFFFFF', '#E2E8F0', '#94A3B8', '#F1F5F9', '#64748B'],
  bronze: ['#FFE6CC', '#E8A46F', '#A0592A', '#F6C090', '#6E3616'],
  obsidian: ['#64748B', '#1E293B', '#020617', '#334155', '#0F172A'],
};
const BAND = {
  mint: ['#E6FFFA', '#5EEAD4', '#0F9F8F', '#99F6E4', '#0B5F57'],
  sunset: ['#FFF1E0', '#FDBA74', '#F0628A', '#FED7AA', '#B4235A'],
  ocean: ['#E0F7FF', '#38BDF8', '#1D4ED8', '#7DD3FC', '#172F7A'],
  sakura: ['#FFF1F7', '#F9A8D4', '#DB2777', '#FBCFE8', '#8F1650'],
  night: ['#E0E7FF', '#818CF8', '#312E81', '#A5B4FC', '#1E1B4B'],
  jade: ['#ECFDF5', '#6EE7B7', '#047857', '#A7F3D0', '#053F30'],
  galaxy: ['#FAE8FF', '#C084FC', '#6D28D9', '#22D3EE', '#3B0764'],
  emerald: ['#D1FAE5', '#34D399', '#047857', '#6EE7B7', '#064E3B'],
  sapphire: ['#DBEAFE', '#60A5FA', '#1E40AF', '#93C5FD', '#172554'],
  ruby: ['#FFE4E6', '#FB7185', '#BE123C', '#FDA4AF', '#6F0A22'],
  amethyst: ['#F5F3FF', '#C4B5FD', '#7C3AED', '#DDD6FE', '#3B0F7A'],
  diamond: ['#FFFFFF', '#CFFAFE', '#67E8F9', '#F0FDFF', '#0E7490'],
  rainbow: ['#FCA5A5', '#FDE68A', '#86EFAC', '#93C5FD', '#C4B5FD', '#F9A8D4'],
  ...METAL,
};
const GEM = { ruby: '#E11D48', emerald: '#10B981', sapphire: '#2563EB', amethyst: '#9333EA', diamond: '#BAF2FF', topaz: '#F59E0B', jade: '#22C55E', pearl: '#F8FAFC', aqua: '#22D3EE', pink: '#EC4899' };

/** สร้าง context ของกรอบหนึ่งแบบ: เก็บ defs (ไล่สี) ไม่ซ้ำ id */
function ctx(id) {
  const defs = []; let n = 0;
  const lin = (stops, x2 = 1, y2 = 1) => { const gid = `${id}-g${n += 1}`; defs.push(`<linearGradient id="${gid}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map((c, i) => `<stop offset="${r2(i / (stops.length - 1))}" stop-color="${c}"/>`).join('')}</linearGradient>`); return `url(#${gid})`; };
  const rad = (stops, cx = 0.35, cy = 0.3, r = 0.85) => { const gid = `${id}-g${n += 1}`; defs.push(`<radialGradient id="${gid}" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('')}</radialGradient>`); return `url(#${gid})`; };
  return { defs, lin, rad };
}

/* ---------------- ชิ้นส่วน ---------------- */
/** วงหลัก: เงาตกกระทบ · แถบไล่แสงแบบโลหะ · ขอบนูนนอก/ใน · เส้นสะท้อนแสง */
function ring(X, stops, { w = 5.2, r = 41.6, dots = 0, dotColor = '#fff' } = {}) {
  const g = X.lin(stops);
  const edge = dark(stops[stops.length - 1], 0.35);
  let s = `<circle cx="50" cy="50" r="${r}" fill="none" stroke="#000" stroke-opacity=".28" stroke-width="${w + 1.6}" transform="translate(0 1.3)"/>`;
  s += `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${g}" stroke-width="${w}"/>`;
  s += `<circle cx="50" cy="50" r="${r2(r + w / 2 - 0.25)}" fill="none" stroke="${edge}" stroke-opacity=".75" stroke-width=".7"/>`;
  s += `<circle cx="50" cy="50" r="${r2(r - w / 2 + 0.25)}" fill="none" stroke="${edge}" stroke-opacity=".8" stroke-width=".7"/>`;
  s += `<circle cx="50" cy="50" r="${r2(r - w / 2 + 1.05)}" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width=".45"/>`;
  s += `<circle cx="50" cy="50" r="${r2(r + w / 2 - 1.05)}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width=".45"/>`;
  // เส้นสะท้อนแสงมุมซ้ายบน
  const [ax, ay] = pt(198, r); const [bx, by] = pt(252, r);
  s += `<path d="M${ax},${ay}A${r},${r} 0 0 1 ${bx},${by}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.5" stroke-linecap="round"/>`;
  const [cx1, cy1] = pt(262, r); const [cx2, cy2] = pt(272, r);
  s += `<path d="M${cx1},${cy1}A${r},${r} 0 0 1 ${cx2},${cy2}" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.1" stroke-linecap="round"/>`;
  for (let i = 0; i < dots; i += 1) { const [x, y] = pt((360 / dots) * i + 7, r); s += `<circle cx="${x}" cy="${y}" r=".55" fill="${dotColor}" opacity=".85"/>`; }
  return s;
}
/** อัญมณีเจียระไนในตัวเรือนโลหะ */
function gem(X, x, y, size, color, metal = 'gold') {
  const bezel = X.lin(METAL[metal]);
  const body = X.rad([[0, '#ffffff', 0.95], [0.28, light(color, 0.45)], [0.62, color], [1, dark(color, 0.5)]]);
  const f = r2(size * 0.62);
  return `<g transform="translate(${r2(x)} ${r2(y)})"><circle r="${r2(size + 1.35)}" fill="${bezel}" stroke="${dark(METAL[metal][4], 0.3)}" stroke-width=".45"/>`
    + `<circle r="${size}" fill="${body}" stroke="${dark(color, 0.55)}" stroke-width=".35"/>`
    + `<path d="M0,${-f}L${f},0L0,${f}L${-f},0Z" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width=".35"/>`
    + `<path d="M${-size},0H${size}M0,${-size}V${size}" stroke="${dark(color, 0.4)}" stroke-opacity=".3" stroke-width=".3"/>`
    + `<ellipse cx="${r2(-size * 0.33)}" cy="${r2(-size * 0.38)}" rx="${r2(size * 0.36)}" ry="${r2(size * 0.2)}" transform="rotate(-35 ${r2(-size * 0.33)} ${r2(-size * 0.38)})" fill="#fff" opacity=".9"/></g>`;
}
function pearl(X, x, y, r, tint = '#F1F5F9') {
  const g = X.rad([[0, '#ffffff'], [0.45, tint], [1, dark(tint, 0.35)]], 0.35, 0.3, 0.9);
  return `<circle cx="${r2(x)}" cy="${r2(y)}" r="${r}" fill="${g}" stroke="${dark(tint, 0.45)}" stroke-width=".3"/><circle cx="${r2(x - r * 0.35)}" cy="${r2(y - r * 0.38)}" r="${r2(r * 0.28)}" fill="#fff" opacity=".9"/>`;
}
function pearls(X, n, tint, r = 1.55, off = 0) { let s = ''; for (let i = 0; i < n; i += 1) { const [x, y] = pt((360 / n) * i + off, 41.6); s += pearl(X, x, y, r, tint); } return s; }
function rivets(X, n, metal) { const g = X.rad([[0, '#fff'], [0.4, METAL[metal][1]], [1, METAL[metal][4]]]); let s = ''; for (let i = 0; i < n; i += 1) { const [x, y] = pt((360 / n) * i + 22.5, 41.6); s += `<circle cx="${x}" cy="${y}" r="1.25" fill="${g}" stroke="${dark(METAL[metal][4], 0.3)}" stroke-width=".35"/>`; } return s; }
function twinkle(x, y, s, color = '#FFFFFF', glow = true) {
  return `<g transform="translate(${r2(x)} ${r2(y)})">${glow ? `<circle r="${r2(s * 0.9)}" fill="${color}" opacity=".22"/>` : ''}<path d="${star(s, s * 0.22, 4, 0)}" fill="${color}"/><path d="${star(s * 0.55, s * 0.14, 4, 45)}" fill="${color}" opacity=".8"/></g>`;
}
/** ช่อใบไม้สองข้าง (ล่างขึ้นไปข้าง ๆ) */
function laurel(X, leafStops, stem, { a0 = 100, a1 = 212, step = 13, r = 46 } = {}) {
  const leafG = X.lin(leafStops, 1, 0);
  const one = () => {
    let s = '';
    const [sx, sy] = pt(a0, r); const [ex, ey] = pt(a1, r);
    s += `<path d="M${sx},${sy}A${r},${r} 0 0 1 ${ex},${ey}" fill="none" stroke="${stem}" stroke-width=".9" stroke-linecap="round"/>`;
    let k = 0;
    for (let a = a0 + 6; a <= a1; a += step) {
      k += 1;
      for (const side of [-1, 1]) {
        const [x, y] = pt(a, r);
        const rot = a + 90 + side * 32;   // ตามแนววง เอียงออก/เข้า
        s += `<g transform="translate(${x} ${y}) rotate(${r2(rot)})"><path d="M0,0C2.6,-2.1 6.2,-2.3 8.6,0C6.2,2.3 2.6,2.1 0,0Z" fill="${leafG}" stroke="${dark(leafStops[leafStops.length - 1], 0.35)}" stroke-width=".35"/><path d="M.6,0H7.4" stroke="${dark(leafStops[leafStops.length - 1], 0.25)}" stroke-width=".3" opacity=".7"/></g>`;
      }
    }
    return s + (k ? '' : '');
  };
  const left = one();
  return `<g>${left}</g><g transform="translate(100 0) scale(-1 1)">${left}</g>`;
}
/** ปีก (หลังวง) ซ้าย+ขวา — ขนนกซ้อน 2 ชั้น */
function wings(X, stops, { big = false } = {}) {
  const g = X.lin(stops, 1, 0);
  const g2 = X.lin(stops.slice().reverse(), 0, 1);
  const edge = dark(stops[stops.length - 1], 0.3);
  const anchor = [19, 40];
  const tips = big ? [[7, 1.5], [1.6, 9.5], [0, 19], [0, 29], [0.6, 39], [2.6, 48.5], [6.5, 57]] : [[6, 7], [1.5, 15.5], [0.2, 25], [0.6, 35], [3, 44.5], [7.5, 52.5]];
  const covert = big ? [[13, 8], [8, 15], [5.5, 23.5], [5.5, 32], [8, 41]] : [[12, 13], [7.5, 21], [6.5, 30], [9, 39]];
  const feather = (tip, w, fill) => {
    const [ax, ay] = anchor; const [tx, ty] = tip;
    const dx = tx - ax; const dy = ty - ay; const L = Math.hypot(dx, dy); const nx = -dy / L; const ny = dx / L;
    const m1 = [ax + dx * 0.55 + nx * w, ay + dy * 0.55 + ny * w]; const m2 = [ax + dx * 0.55 - nx * w * 0.7, ay + dy * 0.55 - ny * w * 0.7];
    return `<path d="M${ax},${ay}Q${r2(m1[0])},${r2(m1[1])} ${tx},${ty}Q${r2(m2[0])},${r2(m2[1])} ${ax},${ay}Z" fill="${fill}" stroke="${edge}" stroke-width=".4"/>`
      + `<path d="M${ax},${ay}L${r2(ax + dx * 0.92)},${r2(ay + dy * 0.92)}" stroke="#fff" stroke-opacity=".45" stroke-width=".3"/>`;
  };
  const one = tips.map((t) => feather(t, big ? 5 : 4.4, g)).join('') + covert.map((t) => feather(t, big ? 3.8 : 3.4, g2)).join('');
  return `<g>${one}</g><g transform="translate(100 0) scale(-1 1)">${one}</g>`;
}
/** มงกุฎด้านบน (ทับวง) */
function crown(X, metal, gems = [], { big = false } = {}) {
  const g = X.lin(METAL[metal], 0, 1);
  const edge = dark(METAL[metal][4], 0.3);
  const w = big ? 17 : 13; const top = big ? 0.6 : 2.6; const base = 12.6;
  let s = `<path d="M${50 - w},${base}L${50 - w - 1.6},${top + 3.2}L${50 - w * 0.5},${top + 7}L50,${top}L${50 + w * 0.5},${top + 7}L${50 + w + 1.6},${top + 3.2}L${50 + w},${base}Z" fill="${g}" stroke="${edge}" stroke-width=".55" stroke-linejoin="round"/>`;
  s += `<rect x="${50 - w - 0.6}" y="${base - 1.2}" width="${2 * w + 1.2}" height="3.4" rx="1.2" fill="${g}" stroke="${edge}" stroke-width=".55"/>`;
  s += `<path d="M${50 - w + 1.5},${base - 2.6}L${50 - w * 0.5},${top + 8.2}L50,${top + 2.2}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width=".5"/>`;
  for (const [x, y] of [[50 - w - 1.6, top + 3.2], [50, top], [50 + w + 1.6, top + 3.2]]) s += pearl(X, x, y, big ? 1.5 : 1.2, '#FFF7D6');
  const gx = gems.length ? [50, 50 - w * 0.55, 50 + w * 0.55].slice(0, gems.length) : [];
  gx.forEach((x, i) => { s += gem(X, x, base + 0.5, i === 0 ? (big ? 1.9 : 1.5) : (big ? 1.3 : 1.1), GEM[gems[i]] || gems[i], metal); });
  return s;
}
/** ริบบิ้นเลขเลเวล (ทับวงด้านล่าง) */
function ribbon(X, text, stops) {
  const g = X.lin(stops, 0, 1);
  const tail = dark(stops[Math.floor(stops.length / 2)], 0.35);
  const edge = dark(stops[stops.length - 1], 0.4);
  const w = text.length >= 3 ? 19 : 16;
  const y0 = 84.6; const y1 = 96.4;
  let s = `<path d="M${50 - w - 1},${y0 + 2}L${50 - w - 8},${y0 + 3}L${50 - w - 5},${(y0 + y1) / 2 + 1.5}L${50 - w - 8},${y1 + 0.5}L${50 - w - 1},${y1 - 0.5}Z" fill="${tail}" stroke="${edge}" stroke-width=".45" stroke-linejoin="round"/>`;
  s += `<path d="M${50 + w + 1},${y0 + 2}L${50 + w + 8},${y0 + 3}L${50 + w + 5},${(y0 + y1) / 2 + 1.5}L${50 + w + 8},${y1 + 0.5}L${50 + w + 1},${y1 - 0.5}Z" fill="${tail}" stroke="${edge}" stroke-width=".45" stroke-linejoin="round"/>`;
  s += `<path d="M${50 - w},${y0}Q50,${y0 - 2.2} ${50 + w},${y0}L${50 + w + 0.6},${y1 - 1}Q50,${y1 - 3.2} ${50 - w - 0.6},${y1 - 1}Z" fill="${g}" stroke="${edge}" stroke-width=".55" stroke-linejoin="round"/>`;
  s += `<path d="M${50 - w + 1.5},${y0 + 1.1}Q50,${y0 - 0.9} ${50 + w - 1.5},${y0 + 1.1}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width=".55"/>`;
  s += `<text x="50" y="${y1 - 3.6}" text-anchor="middle" font-size="${text.length >= 3 ? 8 : 8.6}" font-weight="800" letter-spacing=".2" font-family="Plus Jakarta Sans, system-ui, sans-serif" fill="#fff" stroke="${edge}" stroke-width="1.5" paint-order="stroke" stroke-linejoin="round">${text}</text>`;
  return s;
}
/** รัศมีแสงด้านหลัง (ยื่นถึงมุม) */
function sunburst(X, stops, n = 16, { long = 70, short = 54, opacity = 1 } = {}) {
  const g = X.rad([[0, stops[0]], [0.55, stops[1]], [1, stops[2], 0.25]], 0.5, 0.5, 0.7);
  let s = `<g opacity="${opacity}">`;
  for (let i = 0; i < n; i += 1) {
    const a = (360 / n) * i - 90; const L = i % 2 ? short : long; const hw = i % 2 ? 4.2 : 5.5;
    const [x1, y1] = pt(a - hw, 40); const [x2, y2] = pt(a, L); const [x3, y3] = pt(a + hw, 40);
    s += `<path d="M${x1},${y1}L${x2},${y2}L${x3},${y3}Z" fill="${g}" stroke="${dark(stops[1], 0.3)}" stroke-opacity=".35" stroke-width=".3"/>`;
  }
  return `${s}</g>`;
}
/** คลื่นทะเลครึ่งล่าง */
function waves(X) {
  const g = X.lin(['#FFFFFF', '#BAE6FD', '#38BDF8'], 0, 1);
  let s = '';
  for (let a = 28; a <= 152; a += 15.5) {
    const [x, y] = pt(a, 46.2);
    s += `<g transform="translate(${x} ${y}) rotate(${r2(a - 90)})"><path d="M-4.6,0A4.6,4.6 0 0 1 4.6,0Q2.2,-1.2 0,.9Q-2.2,-1.2 -4.6,0Z" fill="${g}" stroke="#0369A1" stroke-width=".4"/><path d="M-3.2,-.9A3.3,3.3 0 0 1 1.5,-2.6" fill="none" stroke="#fff" stroke-width=".55" stroke-linecap="round"/></g>`;
  }
  for (const [x, y, r] of [[83, 17, 2.1], [88.5, 24, 1.4], [79, 9.5, 1.2], [14, 13, 1.5]]) s += `<circle cx="${x}" cy="${y}" r="${r}" fill="#E0F2FE" fill-opacity=".35" stroke="#7DD3FC" stroke-width=".45"/><circle cx="${x - r * 0.35}" cy="${y - r * 0.35}" r="${r2(r * 0.3)}" fill="#fff"/>`;
  return s;
}
function flower(X, x, y, s, petal = '#F9A8D4') {
  const g = X.rad([[0, '#ffffff'], [0.55, light(petal, 0.3)], [1, petal]], 0.5, 0.15, 0.9);
  let o = `<g transform="translate(${r2(x)} ${r2(y)})">`;
  for (let i = 0; i < 5; i += 1) o += `<path d="M0,0C${r2(-s * 0.55)},${r2(-s * 0.45)} ${r2(-s * 0.5)},${r2(-s * 1.05)} ${r2(-s * 0.12)},${r2(-s * 1.05)}L0,${r2(-s * 0.88)}L${r2(s * 0.12)},${r2(-s * 1.05)}C${r2(s * 0.5)},${r2(-s * 1.05)} ${r2(s * 0.55)},${r2(-s * 0.45)} 0,0Z" transform="rotate(${i * 72})" fill="${g}" stroke="${dark(petal, 0.25)}" stroke-width=".3"/>`;
  o += `<circle r="${r2(s * 0.28)}" fill="#FDE68A" stroke="#D97706" stroke-width=".3"/>`;
  for (let i = 0; i < 5; i += 1) { const a = (i * 72 + 36) * Math.PI / 180; o += `<circle cx="${r2(Math.cos(a) * s * 0.38)}" cy="${r2(Math.sin(a) * s * 0.38)}" r=".35" fill="#B45309"/>`; }
  return `${o}</g>`;
}
function sakuraBranch(X) {
  const [ax, ay] = pt(108, 47); const [mx, my] = pt(160, 51); const [bx, by] = pt(214, 46.5);
  let s = `<path d="M${ax},${ay}Q${mx},${my} ${bx},${by}" fill="none" stroke="#7C2D12" stroke-width="1.7" stroke-linecap="round"/><path d="M${ax},${ay}Q${mx},${my} ${bx},${by}" fill="none" stroke="#C2410C" stroke-width=".5" stroke-linecap="round" opacity=".7"/>`;
  const [tx, ty] = pt(150, 49);
  s += `<path d="M${tx},${ty}L${r2(tx - 5)},${r2(ty + 2.5)}" stroke="#7C2D12" stroke-width="1" stroke-linecap="round"/>`;
  for (const [a, rr, sz] of [[112, 47.2, 4.4], [146, 50.2, 4.8], [182, 49.5, 4.2], [212, 46.6, 3.6]]) { const [x, y] = pt(a, rr); s += flower(X, x, y, sz); }
  s += flower(X, r2(tx - 5.6), r2(ty + 2.9), 2.6, '#FBCFE8');
  for (const [x, y, r] of [[78, 9, 25], [87, 15, -20], [70, 4.5, 60], [92, 25, 10]]) s += `<path d="M0,0C-1.6,-1.2 -1.6,-3 0,-3.6C1.6,-3 1.6,-1.2 0,0Z" transform="translate(${x} ${y}) rotate(${r})" fill="#F9A8D4" stroke="#DB2777" stroke-width=".3"/>`;
  return s;
}
function moon(X, x, y, r) {
  const g = X.lin(['#FFF8D6', '#FDE68A', '#F59E0B'], 1, 1);
  return `<g transform="translate(${x} ${y}) rotate(-25)"><circle r="${r + 1.5}" fill="#FDE68A" opacity=".18"/><path d="M0,${-r}A${r},${r} 0 1 0 0,${r}A${r2(r * 0.72)},${r2(r * 0.82)} 0 1 1 0,${-r}Z" fill="${g}" stroke="#B45309" stroke-width=".45"/></g>`;
}
/** วงโคจรเอียง: ครึ่งหลังวาดก่อนวง ครึ่งหน้าวาดหลังวง */
function orbit(X, front) {
  const rx = 50; const ry = 13.5; const rot = -24;
  const g = X.lin(['#22D3EE', '#E879F9', '#FDE68A'], 1, 0);
  if (!front) return `<path d="M${C - rx},50A${rx},${ry} 0 0 1 ${C + rx},50" transform="rotate(${rot} 50 50)" fill="none" stroke="${g}" stroke-width="1.5" opacity=".55"/>`;
  const t = 0.62 * Math.PI; const px = C + rx * Math.cos(t); const py = 50 + ry * Math.sin(t);
  const a = (rot * Math.PI) / 180; const qx = C + (px - C) * Math.cos(a) - (py - 50) * Math.sin(a); const qy = 50 + (px - C) * Math.sin(a) + (py - 50) * Math.cos(a);
  const pg = X.rad([[0, '#FFFFFF'], [0.4, '#FBCFE8'], [1, '#A21CAF']]);
  return `<path d="M${C + rx},50A${rx},${ry} 0 0 1 ${C - rx},50" transform="rotate(${rot} 50 50)" fill="none" stroke="${g}" stroke-width="1.8"/>`
    + `<circle cx="${r2(qx)}" cy="${r2(qy)}" r="3.4" fill="${pg}" stroke="#701A75" stroke-width=".4"/><ellipse cx="${r2(qx)}" cy="${r2(qy)}" rx="5.6" ry="1.3" transform="rotate(-20 ${r2(qx)} ${r2(qy)})" fill="none" stroke="#FDE68A" stroke-width=".6"/>`;
}
function sunEmblem(X) {
  const g = X.rad([[0, '#FFFFFF'], [0.35, '#FDE68A'], [1, '#F97316']]);
  let s = '';
  for (let i = 0; i < 12; i += 1) { const a = i * 30; s += `<path d="M-1,-6.2L0,-9.6L1,-6.2Z" transform="translate(50 7.5) rotate(${a})" fill="#FB923C"/>`; }
  return `${s}<circle cx="50" cy="7.5" r="5.6" fill="${g}" stroke="#C2410C" stroke-width=".5"/>`;
}
function crystals(X, color) {
  const g = X.lin([light(color, 0.75), light(color, 0.2), color, dark(color, 0.35)], 1, 0);
  let s = '';
  for (const [x, h, w, r] of [[50, 13, 3.6, 0], [43, 9.5, 2.8, -18], [57, 9.5, 2.8, 18]]) {
    s += `<g transform="translate(${x} 12) rotate(${r})"><path d="M0,${-h}L${w},${-h + 3}L${w * 0.75},0L${-w * 0.75},0L${-w},${-h + 3}Z" fill="${g}" stroke="${dark(color, 0.45)}" stroke-width=".45" stroke-linejoin="round"/><path d="M0,${-h}L0,-.4" stroke="#fff" stroke-opacity=".6" stroke-width=".4"/></g>`;
  }
  return s;
}
function bow(X, color) {
  const g = X.lin([light(color, 0.4), color, dark(color, 0.3)], 0, 1);
  return `<g transform="translate(50 92)"><path d="M0,0C-3,-3.4 -8,-3.6 -8,0C-8,3.6 -3,3.4 0,0ZM0,0C3,-3.4 8,-3.6 8,0C8,3.6 3,3.4 0,0Z" fill="${g}" stroke="${dark(color, 0.45)}" stroke-width=".45"/><path d="M-1.2,.6L-4,6.4L-1.6,5.4L0,7L.2,1ZM1.2,.6L4,6.4L1.6,5.4L0,7L-.2,1Z" fill="${g}" stroke="${dark(color, 0.45)}" stroke-width=".4"/><circle r="1.9" fill="${g}" stroke="${dark(color, 0.45)}" stroke-width=".45"/></g>`;
}

/* ---------------- แบบของแต่ละกรอบ (ยิ่งเลเวลสูง ยิ่งมีชิ้นส่วนมาก) ---------------- */
const DESIGNS = {
  // ร้านค้า
  pf_mint: (X) => ring(X, BAND.mint) + pearls(X, 12, '#E6FFFA', 1.45) + twinkle(84, 14, 3.2) + twinkle(16, 86, 2.4),
  pf_sunset: (X) => ring(X, BAND.sunset, { dots: 0 }) + pearls(X, 8, '#FFE4E6', 1.3, 22.5) + sunEmblem(X) + twinkle(15, 18, 2.6, '#FFF1E0') + twinkle(86, 82, 2.6, '#FFF1E0'),
  pf_ocean: (X) => ring(X, BAND.ocean) + waves(X) + gem(X, 50, 8.4, 2.4, GEM.pearl, 'silver'),
  pf_sakura: (X) => ring(X, BAND.sakura, { dots: 16, dotColor: '#FFF1F7' }) + sakuraBranch(X),
  pf_starlight: (X) => ring(X, BAND.night, { dots: 20, dotColor: '#FDE68A' }) + moon(X, 17, 17, 7.5) + twinkle(83, 14, 3.6, '#FDE68A') + twinkle(90, 70, 2.6, '#FDE68A') + twinkle(12, 78, 2.2, '#C7D2FE') + twinkle(66, 4.5, 1.9, '#FFFFFF'),
  pf_jade: (X) => laurel(X, ['#BBF7D0', '#22C55E', '#14532D'], '#854D0E') + ring(X, BAND.jade) + gem(X, 50, 8.4, 2.6, GEM.jade) + bow(X, '#EAB308'),
  pf_galaxy: (X) => orbit(X, false) + ring(X, BAND.galaxy, { dots: 24, dotColor: '#F5D0FE' }) + orbit(X, true) + twinkle(84, 15, 3.4, '#FDE68A') + twinkle(15, 84, 2.6, '#A5F3FC') + twinkle(12, 22, 1.8),
  pf_sun: (X) => sunburst(X, ['#FFF7CC', '#FBBF24', '#F59E0B']) + ring(X, METAL.gold) + gem(X, 50, 8.4, 2.6, GEM.ruby) + gem(X, 8.4, 50, 2.1, GEM.ruby) + gem(X, 91.6, 50, 2.1, GEM.ruby) + gem(X, 50, 91.6, 2.1, GEM.ruby) + twinkle(83, 16, 3) + twinkle(17, 84, 2.4),
  // รางวัลเลเวล
  pf_lv10: (X) => ring(X, METAL.bronze) + rivets(X, 8, 'bronze') + ribbon(X, '10', ['#F6C090', '#C2763F', '#8A4A1F']),
  pf_lv20: (X) => wings(X, ['#FFFFFF', '#E2E8F0', '#94A3B8']) + ring(X, METAL.silver) + gem(X, 50, 8.4, 2.3, GEM.sapphire, 'silver') + ribbon(X, '20', ['#F1F5F9', '#94A3B8', '#475569']),
  pf_lv30: (X) => laurel(X, ['#FEF3C7', '#FACC15', '#A16207'], '#A16207') + ring(X, METAL.gold) + gem(X, 50, 8.4, 2.4, GEM.topaz) + ribbon(X, '30', ['#FDE68A', '#EAB308', '#A16207']),
  pf_lv40: (X) => laurel(X, ['#D1FAE5', '#10B981', '#065F46'], '#A16207') + ring(X, BAND.emerald) + gem(X, 50, 8.4, 2.7, GEM.emerald) + gem(X, 8.4, 50, 2, GEM.emerald) + gem(X, 91.6, 50, 2, GEM.emerald) + ribbon(X, '40', ['#6EE7B7', '#059669', '#064E3B']),
  pf_lv50: (X) => wings(X, ['#EFF6FF', '#93C5FD', '#1D4ED8']) + ring(X, BAND.sapphire) + rivets(X, 8, 'silver') + gem(X, 50, 8.4, 2.8, GEM.sapphire, 'silver') + twinkle(50, 2, 2.4) + ribbon(X, '50', ['#93C5FD', '#2563EB', '#1E3A8A']),
  pf_lv60: (X) => laurel(X, ['#FFE4E6', '#FB7185', '#9F1239'], '#A16207', { a0: 104, a1: 196 }) + ring(X, BAND.ruby) + crown(X, 'gold', ['ruby', 'ruby', 'ruby']) + gem(X, 8.4, 50, 2, GEM.ruby) + gem(X, 91.6, 50, 2, GEM.ruby) + ribbon(X, '60', ['#FDA4AF', '#E11D48', '#881337']),
  pf_lv70: (X) => wings(X, ['#FAF5FF', '#C4B5FD', '#6D28D9']) + ring(X, BAND.amethyst) + crystals(X, '#A855F7') + gem(X, 8.4, 50, 2, GEM.amethyst, 'silver') + gem(X, 91.6, 50, 2, GEM.amethyst, 'silver') + twinkle(85, 82, 2.4) + ribbon(X, '70', ['#DDD6FE', '#8B5CF6', '#4C1D95']),
  pf_lv80: (X) => wings(X, ['#FFFFFF', '#CFFAFE', '#22D3EE'], { big: true }) + ring(X, BAND.diamond) + crown(X, 'silver', ['diamond', 'aqua', 'aqua']) + gem(X, 8.4, 50, 2.1, GEM.diamond, 'silver') + gem(X, 91.6, 50, 2.1, GEM.diamond, 'silver') + twinkle(86, 20, 2.8) + twinkle(14, 80, 2.4) + ribbon(X, '80', ['#CFFAFE', '#22D3EE', '#0E7490']),
  pf_lv90: (X) => sunburst(X, ['#FEF3C7', '#F59E0B', '#78350F'], 20, { long: 66, short: 52 }) + wings(X, ['#FDE68A', '#B45309', '#1C1917'], { big: true }) + ring(X, METAL.obsidian) + rivets(X, 12, 'gold') + crown(X, 'gold', ['ruby', 'emerald', 'sapphire']) + ribbon(X, '90', ['#FDE68A', '#D97706', '#1C1917']),
  pf_lv100: (X) => sunburst(X, ['#FFFFFF', '#F0ABFC', '#60A5FA'], 24, { long: 70, short: 56 }) + wings(X, ['#FFF7ED', '#FDE68A', '#F472B6', '#818CF8'], { big: true }) + ring(X, BAND.rainbow, { w: 5.6 }) + pearls(X, 16, '#FFFFFF', 1.05, 11.25) + crown(X, 'gold', ['diamond', 'ruby', 'sapphire'], { big: true }) + gem(X, 8.4, 50, 2.2, GEM.emerald) + gem(X, 91.6, 50, 2.2, GEM.amethyst) + twinkle(88, 30, 2.6) + twinkle(12, 30, 2.6) + ribbon(X, '100', ['#FDE68A', '#F59E0B', '#7C2D12']),
};


/* ---------------- v1.21.0 คอลเลกชันน่ารัก: สไตล์สติกเกอร์ — วงพาสเทลหนา ขอบนุ่ม เส้นขอบสีโกโก้ ---------------- */
const INK = '#6B4652';
function cuteRing(X, stops, { w = 6.4, r = 41.4, stripes = null } = {}) {
  const g = X.lin(stops);
  let s = `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${INK}" stroke-width="${w + 2.2}"/>`;
  s += `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${g}" stroke-width="${w}"/>`;
  if (stripes) s += `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${stripes}" stroke-width="${w}" stroke-dasharray="4.2 4.2" transform="rotate(12 50 50)"/>`;
  s += `<circle cx="50" cy="50" r="${r2(r - w / 2 + 1.3)}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width=".9"/>`;
  const [ax, ay] = pt(200, r + 0.8); const [bx, by] = pt(240, r + 0.8);
  s += `<path d="M${ax},${ay}A${r + 0.8},${r + 0.8} 0 0 1 ${bx},${by}" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.6" stroke-linecap="round"/>`;
  return s;
}
const cheek = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="2.2" ry="1.4" fill="#FB7185" opacity=".55"/>`;
function heart(x, y, sz, fill, rot = 0) {
  return `<path d="M0,${r2(sz * 0.9)}C${r2(-sz * 1.3)},${r2(sz * 0.05)} ${r2(-sz * 1.05)},${r2(-sz * 1.05)} 0,${r2(-sz * 0.45)}C${r2(sz * 1.05)},${r2(-sz * 1.05)} ${r2(sz * 1.3)},${r2(sz * 0.05)} 0,${r2(sz * 0.9)}Z" transform="translate(${r2(x)} ${r2(y)}) rotate(${rot})" fill="${fill}" stroke="${INK}" stroke-width=".7" stroke-linejoin="round"/>`
    + `<ellipse cx="${r2(x - sz * 0.42)}" cy="${r2(y - sz * 0.32)}" rx="${r2(sz * 0.22)}" ry="${r2(sz * 0.13)}" transform="rotate(-35 ${r2(x - sz * 0.42)} ${r2(y - sz * 0.32)})" fill="#fff" opacity=".85"/>`;
}
function cuteStar(x, y, sz, fill) { return `<path d="${star(sz, sz * 0.48)}" transform="translate(${x} ${y})" fill="${fill}" stroke="${INK}" stroke-width=".6" stroke-linejoin="round"/>`; }
function catEars(X, fur, inner) {
  const g = X.lin([light(fur, 0.35), fur], 0, 1);
  const one = (a) => {
    const [b1x, b1y] = pt(a - 15, 42); const [b2x, b2y] = pt(a + 15, 42); const [tx, ty] = pt(a, 59);
    const [i1x, i1y] = pt(a - 8.5, 45); const [i2x, i2y] = pt(a + 8.5, 45); const [itx, ity] = pt(a, 55);
    return `<path d="M${b1x},${b1y}Q${r2((b1x + tx) / 2 - 1)},${r2((b1y + ty) / 2 - 1)} ${tx},${ty}Q${r2((b2x + tx) / 2 + 1)},${r2((b2y + ty) / 2 - 1)} ${b2x},${b2y}Z" fill="${g}" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>`
      + `<path d="M${i1x},${i1y}L${itx},${ity}L${i2x},${i2y}Z" fill="${inner}" stroke="${INK}" stroke-width=".5" stroke-linejoin="round" opacity=".9"/>`;
  };
  return one(-128) + one(-52);
}
function whiskers(side) {
  const x = side < 0 ? 4.5 : 95.5; const d = side < 0 ? 1 : -1;
  return [46, 52, 58].map((y, i) => `<path d="M${x},${y}Q${x + d * 3},${y - 0.6 + i * 0.6} ${x + d * 6},${y + (i - 1) * 1.2}" fill="none" stroke="${INK}" stroke-width=".8" stroke-linecap="round"/>`).join('');
}
function bunnyEars(X) {
  const g = X.lin(['#FFFFFF', '#F1F5F9'], 0, 1);
  const one = (a) => {
    const [cx, cy] = pt(a, 50);
    return `<g transform="translate(${cx} ${cy}) rotate(${a + 90})"><ellipse rx="6.4" ry="11.6" fill="${g}" stroke="${INK}" stroke-width="1"/><ellipse rx="3.4" ry="8.4" cy=".9" fill="#FBCFE8" stroke="${INK}" stroke-width=".45"/></g>`;
  };
  return one(-128) + one(-52);
}
function bearEars(X) {
  const g = X.rad([[0, '#E7C3A0'], [1, '#B07D52']], 0.4, 0.35, 0.8);
  return [-132, -48].map((a) => { const [x, y] = pt(a, 46.5); return `<circle cx="${x}" cy="${y}" r="9.6" fill="${g}" stroke="${INK}" stroke-width="1"/><circle cx="${x}" cy="${y}" r="5.2" fill="#F9C9B5" stroke="${INK}" stroke-width=".5"/>`; }).join('');
}
function paw(x, y, sz, fill, rot = 0) {
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${sz})"><ellipse cy="1.3" rx="2.3" ry="1.9" fill="${fill}" stroke="${INK}" stroke-width=".45"/>${[[-2.2, -1.3], [-.8, -2.6], [.8, -2.6], [2.2, -1.3]].map(([px, py]) => `<circle cx="${px}" cy="${py}" r=".85" fill="${fill}" stroke="${INK}" stroke-width=".4"/>`).join('')}</g>`;
}
function lollipop(x, y, rot, c1, c2) {
  return `<g transform="translate(${x} ${y}) rotate(${rot})"><rect x="-.75" y="2.5" width="1.5" height="9" rx=".7" fill="#FFF7ED" stroke="${INK}" stroke-width=".5"/><circle r="5.2" fill="${c1}" stroke="${INK}" stroke-width=".8"/><path d="M0,0C1.6,-.4 1.9,-2.2 .6,-3.2C-1.6,-4.4 -4.4,-2.2 -3.9,.6C-3.4,3.6 .4,5 3,3.6C5.2,2.2 4.6,-1.6 3.3,-2.9" fill="none" stroke="${c2}" stroke-width="1.5" stroke-linecap="round"/><ellipse cx="-2" cy="-2.6" rx="1.3" ry=".7" fill="#fff" opacity=".8"/></g>`;
}
function sprinkles(list) { return list.map(([x, y, r, c]) => `<rect x="-1.6" y="-.55" width="3.2" height="1.1" rx=".55" transform="translate(${x} ${y}) rotate(${r})" fill="${c}" stroke="${INK}" stroke-width=".3"/>`).join(''); }
function cloudPuffs() {
  let s = '';
  for (let a = 22; a <= 158; a += 17) { const [x, y] = pt(a, 45.5); const rr = a % 2 ? 6.2 : 5.4; s += `<circle cx="${x}" cy="${y}" r="${rr}" fill="#FFFFFF" stroke="#93C5FD" stroke-width="1"/>`; }
  for (let a = 22; a <= 158; a += 17) { const [x, y] = pt(a, 45.5); s += `<circle cx="${x}" cy="${y}" r="${(a % 2 ? 6.2 : 5.4) - 1.1}" fill="#FFFFFF"/>`; }
  return s;
}
function rainbowArc() {
  return ['#FCA5A5', '#FDE68A', '#86EFAC', '#93C5FD'].map((c, i) => { const r = 49.4 - i * 2.2; const [ax, ay] = pt(-158, r); const [bx, by] = pt(-22, r); return `<path d="M${ax},${ay}A${r},${r} 0 0 1 ${bx},${by}" fill="none" stroke="${c}" stroke-width="2.3" stroke-linecap="round"/>`; }).join('');
}
function strawberry(x, y, sz, rot = 0) {
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${sz})"><path d="M0,5.2C-4.4,3 -4.6,-2.2 -2.2,-3.2C-1,-3.7 1,-3.7 2.2,-3.2C4.6,-2.2 4.4,3 0,5.2Z" fill="#F43F5E" stroke="${INK}" stroke-width=".6"/>${[[-1.4, -1], [1.3, -.8], [0, .8], [-1.6, 1.9], [1.5, 2]].map(([a, b]) => `<ellipse cx="${a}" cy="${b}" rx=".3" ry=".45" fill="#FEF08A"/>`).join('')}<path d="M-2.6,-3.3L-1,-2.6L0,-4.4L1,-2.6L2.6,-3.3L1.4,-1.9L-1.4,-1.9Z" fill="#4ADE80" stroke="${INK}" stroke-width=".45" stroke-linejoin="round"/></g>`;
}
function berrySeeds() { let s = ''; for (let i = 0; i < 22; i += 1) { const [x, y] = pt(i * (360 / 22) + 4, 41.4 + (i % 2 ? 1.3 : -1.3)); s += `<ellipse cx="${x}" cy="${y}" rx=".55" ry=".85" transform="rotate(${r2(i * (360 / 22) + 94)} ${x} ${y})" fill="#FEF08A" stroke="#CA8A04" stroke-width=".25"/>`; } return s; }
function leafCrown() {
  let s = '';
  for (const [a, len] of [[-90, 11], [-108, 9.5], [-72, 9.5], [-124, 7.5], [-56, 7.5]]) {
    const [x, y] = pt(a, 43);
    s += `<g transform="translate(${x} ${y}) rotate(${a + 90})"><path d="M0,0C-3.4,${-len * 0.45} -2.4,${-len} 0,${-len}C2.4,${-len} 3.4,${-len * 0.45} 0,0Z" fill="#4ADE80" stroke="${INK}" stroke-width=".7" stroke-linejoin="round"/><path d="M0,-.5V${r2(-len * 0.8)}" stroke="#15803D" stroke-width=".45"/></g>`;
  }
  return s;
}
function bigBow(X, color) {
  const g = X.lin([light(color, 0.45), color, dark(color, 0.15)], 0, 1);
  return `<g transform="translate(50 9.5)"><path d="M0,0C-4,-6 -14,-6.5 -13.5,0C-13,6.5 -4,6 0,0ZM0,0C4,-6 14,-6.5 13.5,0C13,6.5 4,6 0,0Z" fill="${g}" stroke="${INK}" stroke-width=".9" stroke-linejoin="round"/>`
    + `<path d="M-1.6,1.4L-6.5,10L-3,8.8L-1.2,11.6L.3,2.4ZM1.6,1.4L6.5,10L3,8.8L1.2,11.6L-.3,2.4Z" fill="${g}" stroke="${INK}" stroke-width=".8" stroke-linejoin="round"/>`
    + `<rect x="-3.2" y="-3.3" width="6.4" height="6.6" rx="2.6" fill="${g}" stroke="${INK}" stroke-width=".9"/>`
    + `<path d="M-10.6,-2.6Q-6.4,-4.8 -2.6,-1.4M10.6,-2.6Q6.4,-4.8 2.6,-1.4" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width=".7" stroke-linecap="round"/></g>`;
}
function chick(X) {
  const body = X.rad([[0, '#FFF9C4'], [0.6, '#FDE047'], [1, '#EAB308']], 0.4, 0.35, 0.8);
  return `<g transform="translate(50 86)">`
    + `<path d="M-9.5,-3.5L-7,1L-4.4,-2.6L-1.6,1.6L1.4,-2.8L4.4,1.4L7,-2.4L9.5,1.6L10,8C5,13 -5,13 -10,8Z" fill="#FFFBEB" stroke="${INK}" stroke-width=".9" stroke-linejoin="round"/>`
    + `<circle cy="-6" r="9.6" fill="${body}" stroke="${INK}" stroke-width="1"/>`
    + `<path d="M-1.5,-15.6C-1,-18.4 1.2,-18.6 1.4,-16.4C2.6,-18 4.4,-17 3,-15" fill="none" stroke="${INK}" stroke-width=".8" stroke-linecap="round"/>`
    + `<circle cx="-3.4" cy="-7" r="1.25" fill="${INK}"/><circle cx="3.4" cy="-7" r="1.25" fill="${INK}"/><circle cx="-3" cy="-7.4" r=".4" fill="#fff"/><circle cx="3.8" cy="-7.4" r=".4" fill="#fff"/>`
    + `<path d="M-1.6,-4.6L0,-3L1.6,-4.6Q0,-5.6 -1.6,-4.6Z" fill="#FB923C" stroke="${INK}" stroke-width=".5" stroke-linejoin="round"/>`
    + `${cheek(-6, -4.2)}${cheek(6, -4.2)}`
    + `<path d="M-9.2,-4.5Q-12.6,-3.2 -10.4,0.2" fill="#FDE047" stroke="${INK}" stroke-width=".8"/><path d="M9.2,-4.5Q12.6,-3.2 10.4,0.2" fill="#FDE047" stroke="${INK}" stroke-width=".8"/></g>`;
}
const CUTE = {
  pf_cute_cat: (X) => catEars(X, '#FDBA74', '#FBCFE8') + cuteRing(X, ['#FFEDD5', '#FDBA74', '#FB923C']) + whiskers(-1) + whiskers(1) + paw(84, 88, 1.15, '#FFEDD5', 20) + heart(15, 87, 2.6, '#FDA4AF', -15),
  pf_cute_bunny: (X) => bunnyEars(X) + cuteRing(X, ['#FFFFFF', '#FBCFE8', '#F9A8D4']) + strawberry(85, 85, 0.9, 15) + heart(14, 86, 2.5, '#FDA4AF', -15) + cuteStar(50, 95.2, 2.6, '#FDE68A'),
  pf_cute_bear: (X) => bearEars(X) + cuteRing(X, ['#F5E1CC', '#D6A77A', '#A86F45']) + paw(13.5, 84, 1.2, '#F9C9B5', -25) + paw(86.5, 84, 1.2, '#F9C9B5', 25) + paw(50, 95.5, 0.9, '#F9C9B5', 0) + heart(50, 6.5, 2.6, '#FB7185'),
  pf_cute_candy: (X) => cuteRing(X, ['#FFFFFF', '#FFFFFF'], { stripes: '#F472B6' }) + lollipop(12, 82, -25, '#FBCFE8', '#EC4899') + lollipop(88, 82, 25, '#BAE6FD', '#38BDF8')
    + sprinkles([[16, 14, 30, '#FDE047'], [84, 13, -25, '#86EFAC'], [9, 40, 70, '#93C5FD'], [92, 38, -60, '#F9A8D4'], [24, 6, -10, '#C4B5FD'], [77, 6, 15, '#FDBA74']]) + heart(50, 6, 2.8, '#F472B6'),
  pf_cute_cloud: (X) => rainbowArc() + cuteRing(X, ['#E0F2FE', '#BAE6FD', '#C4B5FD']) + cloudPuffs() + cuteStar(12, 18, 2.8, '#FDE68A') + cuteStar(88, 18, 2.8, '#FDE68A') + twinkle(20, 6, 1.8, '#FDE68A'),
  pf_cute_berry: (X) => cuteRing(X, ['#FDA4AF', '#F43F5E', '#E11D48']) + berrySeeds() + leafCrown() + strawberry(13, 84, 1.25, -20) + strawberry(87, 84, 1.25, 20) + heart(50, 95.6, 2.2, '#FFF1F2'),
  pf_cute_heart: (X) => { let s = cuteRing(X, ['#FFF1F2', '#FBCFE8', '#F472B6']); for (const [a, sz, c] of [[-160, 3.2, '#FB7185'], [-20, 3.2, '#FB7185'], [150, 3.6, '#F472B6'], [30, 3.6, '#F472B6'], [180, 2.4, '#FDA4AF'], [0, 2.4, '#FDA4AF'], [110, 2.6, '#FBCFE8'], [70, 2.6, '#FBCFE8'], [90, 3.4, '#E11D48']]) { const [x, y] = pt(a, 47); s += heart(x, y, sz, c, a > 90 && a < 270 ? -12 : 12); } return s + bigBow(X, '#F472B6') + twinkle(12, 14, 2.2) + twinkle(88, 14, 2.2); },
  pf_cute_chick: (X) => cuteRing(X, ['#FEF9C3', '#FDE047', '#FACC15']) + chick(X) + [[-150, '#FDE68A'], [-30, '#FDE68A'], [-90, '#FBCFE8']].map(([a, c]) => { const [x, y] = pt(a, 47.5); return cuteStar(x, y, 2.6, c); }).join('') + heart(9, 60, 2.2, '#FDA4AF', -20) + heart(91, 60, 2.2, '#FDA4AF', 20),
};
Object.assign(DESIGNS, CUTE);

/* ---------------- v1.25.0 Christmas 2026: ใบฮอลลี่ + ผลเบอร์รี + หิมะเกาะ (ออกแบบเอง) ---------------- */
function hollyLeaf(x, y, sz, rot, fill = '#1F6A4C') {
  const d = `M0,0C${r2(sz * 0.3)},${r2(-sz * 0.45)} ${r2(sz * 0.75)},${r2(-sz * 0.4)} ${r2(sz * 1.1)},${r2(-sz * 0.12)}L${r2(sz * 0.92)},${r2(sz * 0.05)}L${r2(sz * 1.25)},${r2(sz * 0.2)}C${r2(sz * 0.8)},${r2(sz * 0.5)} ${r2(sz * 0.3)},${r2(sz * 0.45)} 0,0Z`;
  return `<path d="${d}" transform="translate(${r2(x)} ${r2(y)}) rotate(${rot})" fill="${fill}" stroke="#0F3D2B" stroke-width=".7" stroke-linejoin="round"/>`
    + `<path d="M0,0L${r2(sz * 1.1)},${r2(sz * 0.05)}" transform="translate(${r2(x)} ${r2(y)}) rotate(${rot})" stroke="#5FB88A" stroke-width=".5" opacity=".8"/>`;
}
function berry(x, y, r = 2.2) { return `<circle cx="${r2(x)}" cy="${r2(y)}" r="${r}" fill="#D63A3F" stroke="#7A1C22" stroke-width=".6"/><circle cx="${r2(x - r * 0.35)}" cy="${r2(y - r * 0.35)}" r="${r2(r * 0.32)}" fill="#fff" opacity=".85"/>`; }
function snowCap(X, a0 = 200, a1 = 340, r = 44) {
  let d = '';
  for (let a = a0; a <= a1; a += 10) { const [x, y] = pt(a, r + 1.6 + Math.sin(a * 0.7) * 1.1); d += `${d ? 'L' : 'M'}${x},${y}`; }
  for (let a = a1; a >= a0; a -= 10) { const [x, y] = pt(a, r - 2.2); d += `L${x},${y}`; }
  return `<path d="${d}Z" fill="#FFFFFF" stroke="#CFE8F7" stroke-width=".6" stroke-linejoin="round"/>`;
}
// v1.40.0 หลอดไฟบนพวงหรีด (ใช้ทั้งแบบและแอนิเมชันไฟวิ่ง) — เว้นช่วงหิมะบนยอด (205–335°) และโบว์ (66–114°)
const OVERFLOW_FRAMES = new Set(['pf_xm26_wreath']);
const WREATH_BULBS = (() => {
  const cols = ['#FFD36B', '#FF5A5F', '#7FD8FF', '#8EF0A6', '#FFB3E6'];
  const out = []; let k = 0;
  for (let a = 9; a < 360; a += 18) {
    if ((a > 205 && a < 335) || (a > 66 && a < 114)) continue;
    const [x, y] = pt(a, 43 + 4.6 * Math.sin((a * 10 * Math.PI) / 180));
    out.push([x, y, cols[k % cols.length], a]); k += 1;
  }
  return out;
})();
function snowflakeMark(x, y, s, c = '#FFFFFF') {
  return [0, 60, 120].map((a) => `<path d="M${-s},0L${s},0" transform="translate(${x} ${y}) rotate(${a})" stroke="${c}" stroke-width=".9" stroke-linecap="round"/>`).join('');
}
const XMAS = {
  pf_xm26_holly: (X) => cuteRing(X, ['#F7F9FC', '#CFE8F7', '#9CCBE8'], { w: 6 }) + snowCap(X)
    + hollyLeaf(14, 80, 9, -30) + hollyLeaf(16, 84, 9, 40) + berry(18, 80) + berry(21.5, 82.5) + berry(17.5, 84.5)
    + snowflakeMark(86, 18, 3.4, '#9CCBE8') + snowflakeMark(92, 30, 2.2, '#9CCBE8'),
  pf_xm26_wreath: (X) => {
    // v1.40.0 แบบ 3 มิติ: ห่วงเป็นท่อ (ไล่แสงตามรัศมี = มีความกลม + แสงซ้ายบน/เงาขวาล่าง) · ใบไม้ 2 ชั้น (ชั้นหลังเข้ม ชั้นหน้าสว่าง มีเงาตก)
    //   เบอร์รี/ลูกบอลทองเป็นทรงกลมมันวาว · หิมะมีปริมาตร (เงาฟ้าใต้กอง + ก้อนนูน) · โบว์มีรอยพับ · เงาทั้งพวงตกลงพื้น
    //   ตำแหน่งกระดิ่ง/เบอร์รี/หิมะ/โบว์เดิม (ชั้นแอนิเมชัน anim: 'wreath' อิงตำแหน่งเหล่านี้)
    const id = 'pf_xm26_wreath';
    X.defs.push(`<radialGradient id="${id}-tube" gradientUnits="userSpaceOnUse" cx="50" cy="50" r="48.5"><stop offset=".78" stop-color="#0B3524"/><stop offset=".835" stop-color="#2E8A5A"/><stop offset=".885" stop-color="#4FB47E"/><stop offset=".93" stop-color="#1F6A4C"/><stop offset=".98" stop-color="#0B3524"/></radialGradient>`
      + `<linearGradient id="${id}-lit" gradientUnits="userSpaceOnUse" x1="14" y1="10" x2="86" y2="92"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".38"/><stop offset=".45" stop-color="#FFFFFF" stop-opacity="0"/><stop offset=".6" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity=".42"/></linearGradient>`
      + `<filter id="${id}-sh" x="-20%" y="-20%" width="140%" height="145%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.3" flood-color="#04140D" flood-opacity=".55"/></filter>`
      + `<filter id="${id}-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation=".9"/></filter>`);
    const leafF = X.lin(['#7ED3A0', '#2F8A5B', '#145238'], 1, 1);
    const leafB = X.lin(['#3E9B6A', '#1F6A4C', '#0B3524'], 1, 1);
    const leafD = (sz) => `M0,0C${r2(sz * 0.3)},${r2(-sz * 0.48)} ${r2(sz * 0.78)},${r2(-sz * 0.42)} ${r2(sz * 1.12)},${r2(-sz * 0.12)}L${r2(sz * 0.94)},${r2(sz * 0.04)}L${r2(sz * 1.28)},${r2(sz * 0.2)}C${r2(sz * 0.82)},${r2(sz * 0.52)} ${r2(sz * 0.3)},${r2(sz * 0.46)} 0,0Z`;
    const leaf = (x, y, sz, rot, fill, hi) => `<g transform="translate(${r2(x)} ${r2(y)}) rotate(${r2(rot)})"><path d="${leafD(sz)}" fill="${fill}" stroke="#07261A" stroke-width=".55" stroke-linejoin="round"/>`
      + `<path d="M${r2(sz * 0.08)},${r2(-sz * 0.02)}C${r2(sz * 0.4)},${r2(-sz * 0.3)} ${r2(sz * 0.75)},${r2(-sz * 0.28)} ${r2(sz * 1.02)},${r2(-sz * 0.08)}" fill="none" stroke="#FFFFFF" stroke-opacity="${hi}" stroke-width=".55" stroke-linecap="round"/>`
      + `<path d="M0,0L${r2(sz * 1.12)},${r2(sz * 0.05)}" stroke="#0B3524" stroke-opacity=".55" stroke-width=".45"/></g>`;
    const berryG = X.rad([[0, '#FFD6D6'], [0.22, '#FF5A5F'], [0.62, '#C42A31'], [1, '#5E0E14']], 0.34, 0.3, 0.85);
    const gold = X.rad([[0, '#FFFFFF'], [0.18, '#FFF2B8'], [0.5, '#E9B84A'], [0.85, '#94620F'], [1, '#5E3A06']], 0.33, 0.28, 0.9);
    const ball = (x, y, r, g, rim) => `<circle cx="${r2(x)}" cy="${r2(y + r * 0.35)}" r="${r2(r)}" fill="#04140D" opacity=".35" filter="url(#${id}-soft)"/>`
      + `<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(r)}" fill="${g}" stroke="${rim}" stroke-width=".4"/>`
      + `<ellipse cx="${r2(x - r * 0.34)}" cy="${r2(y - r * 0.38)}" rx="${r2(r * 0.34)}" ry="${r2(r * 0.22)}" transform="rotate(-35 ${r2(x - r * 0.34)} ${r2(y - r * 0.38)})" fill="#FFFFFF" opacity=".92"/>`
      + `<path d="M${r2(x + r * 0.62)},${r2(y + r * 0.1)}A${r2(r * 0.7)},${r2(r * 0.7)} 0 0 1 ${r2(x + r * 0.05)},${r2(y + r * 0.68)}" fill="none" stroke="#FFFFFF" stroke-opacity=".35" stroke-width=".4"/>`;
    // v1.40.0 (อลังการ) รัศมีทองเรืองหลังพวง + ใบสนเป็นพู่ฟู (3 ชั้น) ให้พวงหนาแน่นมีมิติ
    X.defs.push(`<radialGradient id="${id}-halo" gradientUnits="userSpaceOnUse" cx="50" cy="50" r="57"><stop offset=".82" stop-color="#FFD36B" stop-opacity="0"/><stop offset=".89" stop-color="#FFE08A" stop-opacity=".55"/><stop offset="1" stop-color="#FFD36B" stop-opacity="0"/></radialGradient>`
      + `<radialGradient id="${id}-bulb" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".35" stop-color="#FFFFFF" stop-opacity=".55"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>`);
    let s = `<circle cx="50" cy="50" r="57" fill="url(#${id}-halo)" opacity=".7"/>`;
    // ใบสน: เป็นกระจุก (3–4 เส้นแผ่ออกจากโคนเดียว) ยาว/มุมสุ่มแบบคงที่ · ด้านนอกเด่น · ด้านในสั้นนุ่ม ไม่ยื่นทับรูป
    const rnd = (k) => { const v = Math.sin(k * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
    const tufts = (rBase, out, step, col, sw, seed) => {
      let d = '';
      for (let a = 0, k = seed; a < 360; a += step * (0.7 + rnd(k) * 0.6), k += 1) {
        const [x0, y0] = pt(a, rBase);
        const n = 3 + (rnd(k + 9) > 0.5 ? 1 : 0);
        for (let m = 0; m < n; m += 1) {
          const spread = (m - (n - 1) / 2) * 9 + (rnd(k * 3 + m) - 0.5) * 8;
          const L = out * (0.65 + rnd(k * 7 + m) * 0.55);
          const ang = ((a + (out > 0 ? 0 : 180)) * Math.PI) / 180 + (spread * Math.PI) / 180;
          d += `M${x0},${y0}l${r2(Math.cos(ang) * Math.abs(L))},${r2(Math.sin(ang) * Math.abs(L))}`;
        }
      }
      return `<path d="${d}" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" fill="none"/>`;
    };
    s += `<g filter="url(#${id}-sh)">` + tufts(46.4, 5, 7, '#0E4A30', 1, 1) + tufts(46.6, 4.2, 8, '#2E8A5A', 0.7, 40) + tufts(46.8, 3.2, 11, '#8EDDB0', 0.42, 80)
      + tufts(40, -1.6, 9, '#1F6A4C', 0.6, 120) + '</g>';
    // ห่วงท่อ + เงาทั้งพวง
    s += `<g filter="url(#${id}-sh)"><circle cx="50" cy="50" r="43" fill="none" stroke="url(#${id}-tube)" stroke-width="10.2"/>`
      + `<circle cx="50" cy="50" r="43" fill="none" stroke="url(#${id}-lit)" stroke-width="10.2"/>`;
    // ใบชั้นหลัง (เข้ม · หันออกนอก/ใน สลับ) → ชั้นหน้า (สว่าง · ซ้อนกึ่งกลาง)
    for (let a = 10; a < 370; a += 20) { const [x, y] = pt(a, 45.8); s += leaf(x, y, 6.2, a + 95, leafB, 0.18); const [x2, y2] = pt(a + 4, 40.4); s += leaf(x2, y2, 5.6, a - 85, leafB, 0.14); }
    for (let a = 0; a < 360; a += 20) { const [x, y] = pt(a, 43); s += leaf(x, y, 6.6, a + 60, leafF, 0.5); }
    s += '</g>';
    // สายไฟประดับพันรอบวง (ลวดทองเป็นคลื่น) + หลอดแก้วหลากสี (ตำแหน่งใช้ร่วมกับแอนิเมชันไฟวิ่ง)
    let wire = '';
    for (let a = 0; a <= 360; a += 3) { const [x, y] = pt(a, 43 + 4.6 * Math.sin((a * 10 * Math.PI) / 180)); wire += `${wire ? 'L' : 'M'}${x},${y}`; }
    s += `<path d="${wire}" fill="none" stroke="#3A2A08" stroke-width=".95" opacity=".7"/><path d="${wire}" fill="none" stroke="#E9C25A" stroke-width=".45"/>`;
    WREATH_BULBS.forEach(([x, y, c]) => {
      s += `<ellipse cx="${x}" cy="${y}" rx="1.35" ry="1.75" fill="${c}" stroke="${dark(c, 0.45)}" stroke-width=".3"/><ellipse cx="${x}" cy="${y}" rx="1.35" ry="1.75" fill="url(#${id}-bulb)"/>`;
    });
    // เบอร์รี 3 มิติ (ช่อละ 1 ลูกใหญ่ + 1 ลูกเล็กหลบหลัง)
    for (let a = 10; a < 360; a += 40) { const [x, y] = pt(a, 44.5); const [x2, y2] = pt(a + 4.5, 42.6); s += ball(x2, y2, 1.45, berryG, '#5E0E14') + ball(x, y, 2.1, berryG, '#5E0E14'); }
    // ลูกบอลทอง (มีขั้วแขวน)
    for (const a of [150, 210, 330, 30]) {
      const [x, y] = pt(a, 45);
      s += ball(x, y, 2.6, gold, '#5E3A06') + `<rect x="${r2(x - 0.9)}" y="${r2(y - 3.5)}" width="1.8" height="1.2" rx=".35" fill="${X.lin(['#FFF6D0', '#B8860B'], 1, 0)}" stroke="#5E3A06" stroke-width=".25"/>`;
    }
    // หิมะบนยอด: เงาฟ้าใต้กอง → ตัวหิมะไล่แสง → ก้อนนูน + ไฮไลต์
    let cap = ''; let lo = '';
    for (let a = 215; a <= 325; a += 6) { const [x, y] = pt(a, 45.2 + 1.7 + Math.sin(a * 0.9) * 1.1); cap += `${cap ? 'L' : 'M'}${x},${y}`; }
    for (let a = 325; a >= 215; a -= 6) { const [x, y] = pt(a, 45.2 - 2.6 + Math.sin(a * 1.3) * 0.6); cap += `L${x},${y}`; lo += `${lo ? 'L' : 'M'}${x},${y}`; }
    const snowG = X.lin(['#FFFFFF', '#F4FAFF', '#CFE4F5'], 0, 1);
    s += `<path d="${lo}" fill="none" stroke="#7FA9C9" stroke-opacity=".55" stroke-width="2.2" stroke-linecap="round" transform="translate(0 1.1)" filter="url(#${id}-soft)"/>`
      + `<path d="${cap}Z" fill="${snowG}" stroke="#B9D6EC" stroke-width=".55" stroke-linejoin="round"/>`;
    for (const [a, rr, sz] of [[228, 46.6, 1.9], [250, 47.6, 2.3], [272, 47.2, 2.1], [296, 47.7, 2.3], [316, 46.4, 1.8]]) {
      const [x, y] = pt(a, rr);
      s += `<circle cx="${x}" cy="${y}" r="${sz}" fill="${snowG}"/><ellipse cx="${r2(x - sz * 0.25)}" cy="${r2(y - sz * 0.35)}" rx="${r2(sz * 0.55)}" ry="${r2(sz * 0.3)}" fill="#FFFFFF"/>`;
    }
    const [h1x, h1y] = pt(236, 46.3); const [h2x, h2y] = pt(300, 46.6);
    s += `<path d="M${h1x},${h1y}A46.4,46.4 0 0 1 ${h2x},${h2y}" fill="none" stroke="#FFFFFF" stroke-width=".9" stroke-linecap="round" opacity=".95"/>`;
    // ดาวทองบนยอด (หน้าเหลี่ยม 10 หน้า สว่าง/มืดสลับ = มีมิติ)
    {
      const cx = 50; const cy = 2.6; const R1 = 7; const R2 = 2.9; let facets = '';
      for (let i = 0; i < 10; i += 1) {
        const a0 = ((i * 36 - 90) * Math.PI) / 180; const a1 = (((i + 1) * 36 - 90) * Math.PI) / 180;
        const r0 = i % 2 ? R2 : R1; const r1 = i % 2 ? R1 : R2;
        const lit = Math.sin(a0 + 0.31) < 0.2;
        facets += `<path d="M${cx},${cy}L${r2(cx + Math.cos(a0) * r0)},${r2(cy + Math.sin(a0) * r0)}L${r2(cx + Math.cos(a1) * r1)},${r2(cy + Math.sin(a1) * r1)}Z" fill="${i % 2 ? (lit ? '#FFE79A' : '#E0A928') : (lit ? '#FFF6CF' : '#C98A0B')}" stroke="#8A5A06" stroke-width=".2"/>`;
      }
      s += `<g filter="url(#${id}-sh)">${facets}</g><circle cx="${cx - 0.8}" cy="${cy - 1}" r=".8" fill="#FFFFFF" opacity=".9"/>`;
    }
    // โบว์ 3 มิติ: ห่วงไล่แสง (ด้านในเข้ม = รอยพับ) · ปมทรงกลม · หางริบบิ้นบิด
    const rib = X.lin(['#FF7A7E', '#D63A3F', '#8E1E25'], 0, 1); const ribIn = X.lin(['#7A1C22', '#B52B31'], 1, 0);
    s += `<g filter="url(#${id}-sh)">`
      + `<path d="M48.6,93.4C46.4,96.4 41.6,97.6 40.4,101.4L38.6,104.6L41.8,103.4L43,105.6C44.4,101.6 48.6,99.8 50,94.2Z" fill="${rib}" stroke="#5E0E14" stroke-width=".45" stroke-linejoin="round"/>`
      + `<path d="M51.4,93.4C53.6,96.4 58.4,97.6 59.6,101.4L61.4,104.6L58.2,103.4L57,105.6C55.6,101.6 51.4,99.8 50,94.2Z" fill="${rib}" stroke="#5E0E14" stroke-width=".45" stroke-linejoin="round"/>`
      + '<path d="M48.4,94.6C46.2,97.4 42.8,98.6 41.4,101.6M51.6,94.6C53.8,97.4 57.2,98.6 58.6,101.6" fill="none" stroke="#FFD36B" stroke-width=".45" stroke-linecap="round"/>'
      + `<path d="M50,92C45.5,87.2 39.4,84.6 37.6,87.4C36.2,89.8 37.6,96.4 39.6,97.8C42.4,99.4 46.8,95.4 50,92Z" fill="${rib}" stroke="#5E0E14" stroke-width=".55" stroke-linejoin="round"/>`
      + `<path d="M50,92C52.4,87.2 60.6,84.6 62.4,87.4C63.8,89.8 62.4,96.4 60.4,97.8C57.6,99.4 53.2,95.4 50,92Z" fill="${rib}" stroke="#5E0E14" stroke-width=".55" stroke-linejoin="round"/>`
      + `<path d="M48.6,92.4C45.6,90 41.8,89.2 40.8,90.6C40.2,91.8 41,94.6 42.2,95.2C44,95.8 46.6,94 48.6,92.4Z" fill="${ribIn}" opacity=".85"/>`
      + `<path d="M51.4,92.4C54.4,90 58.2,89.2 59.2,90.6C59.8,91.8 59,94.6 57.8,95.2C56,95.8 53.4,94 51.4,92.4Z" fill="${ribIn}" opacity=".85"/>`
      + '<path d="M50,92C45.5,87.2 39.4,84.6 37.6,87.4C36.2,89.8 37.6,96.4 39.6,97.8C42.4,99.4 46.8,95.4 50,92ZM50,92C52.4,87.2 60.6,84.6 62.4,87.4C63.8,89.8 62.4,96.4 60.4,97.8C57.6,99.4 53.2,95.4 50,92Z" fill="none" stroke="#FFD36B" stroke-width=".5" stroke-dasharray="1.4 .7" opacity=".95"/>'
      + '<path d="M38.6,87.6C40.4,86.2 44,87.2 46.6,89.4" fill="none" stroke="#FFFFFF" stroke-opacity=".6" stroke-width=".6" stroke-linecap="round"/>'
      + '<path d="M53.4,89.4C56,87.2 59.6,86.2 61.4,87.6" fill="none" stroke="#FFFFFF" stroke-opacity=".45" stroke-width=".6" stroke-linecap="round"/>'
      + `<ellipse cx="50" cy="92.2" rx="3" ry="2.8" fill="${X.rad([[0, '#FF9A9D'], [0.45, '#D63A3F'], [1, '#6E141A']], 0.35, 0.3, 0.9)}" stroke="#5E0E14" stroke-width=".5"/>`
      + '<ellipse cx="49" cy="91.1" rx=".9" ry=".55" fill="#FFFFFF" opacity=".8"/></g>';
    return s;
  },
};
Object.assign(DESIGNS, XMAS);

/* v1.27.0 World Raid Boss — กรอบรางวัลล้มบอส (ออกแบบเอง) */
function flameTongue(a, r, h, w, fill) {
  const [x0, y0] = pt(a - w, r); const [x1, y1] = pt(a + w, r); const [tx, ty] = pt(a + w * 0.4, r + h); const [cx, cy] = pt(a - w * 0.6, r + h * 0.55);
  return `<path d="M${x0},${y0}Q${cx},${cy} ${tx},${ty}Q${pt(a + w * 1.1, r + h * 0.4).join(',')} ${x1},${y1}Z" fill="${fill}"/>`;
}
const RAID = {
  pf_raid_flame: (X) => {
    let s = '';
    for (let a = 0; a < 360; a += 24) s += flameTongue(a, 44, 4 + (a % 48 ? 0 : 1.6), 7, X.lin(['#FFE27A', '#FF8A2A', '#D9361A']));
    s += `<circle cx="50" cy="50" r="43" fill="none" stroke="#2A1210" stroke-width="8.4"/><circle cx="50" cy="50" r="43" fill="none" stroke="${X.lin(['#FFB13B', '#E8501A', '#8E1E10'])}" stroke-width="6.4"/>`;
    for (let a = 12; a < 360; a += 36) { const [x, y] = pt(a, 43); s += `<path d="M${x},${r2(y - 2.4)}L${r2(x + 2)},${y}L${x},${r2(y + 2.4)}L${r2(x - 2)},${y}Z" fill="#FFE27A" stroke="#8E1E10" stroke-width=".5"/>`; }
    return s + twinkle(50, 4, 2.2);
  },
  pf_raid_frost: (X) => {
    let s = `<circle cx="50" cy="50" r="43" fill="none" stroke="#0E3A5C" stroke-width="8.6"/><circle cx="50" cy="50" r="43" fill="none" stroke="${X.lin(['#E8FAFF', '#7FD8FF', '#2E86C8'])}" stroke-width="6.6"/>`;
    for (let a = 0; a < 360; a += 30) {
      const big = a % 90 === 0; const len = big ? 4.6 : 3; const [bx, by] = pt(a, 45); const [tx, ty] = pt(a, 45 + len); const [lx, ly] = pt(a - (big ? 4 : 3), 46); const [rx, ry] = pt(a + (big ? 4 : 3), 46);
      s += `<path d="M${lx},${ly}L${tx},${ty}L${rx},${ry}L${bx},${by}Z" fill="${X.lin(['#FFFFFF', '#BFEFFF', '#6FC8F0'])}" stroke="#2E86C8" stroke-width=".6" stroke-linejoin="round"/>`;
    }
    return s + snowflakeMark(50, 6, 3.2, '#E8FAFF') + twinkle(18, 20, 1.8) + twinkle(84, 78, 1.6);
  },
};
Object.assign(DESIGNS, RAID);

/* v1.34.0 IPA Quest — คลื่นเสียง (แท่งความสูงต่างกันรอบวง) · ออกแบบเอง */
function soundBars(X, n, r, maxH, fill, seed = 3) {
  let s = '';
  for (let i = 0; i < n; i += 1) {
    const a = (360 / n) * i; const h = 1.2 + maxH * Math.abs(Math.sin((i + seed) * 1.7) * Math.cos(i * 0.6));
    const [x0, y0] = pt(a, r); const [x1, y1] = pt(a, r + h);
    s += `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="${fill}" stroke-width="1.5" stroke-linecap="round"/>`;
  }
  return s;
}
const IPAF = {
  pf_ipa_scholar: (X) => soundBars(X, 36, 45.6, 3.4, X.lin(['#A5F3FC', '#22D3EE', '#4F46E5']))
    + `<circle cx="50" cy="50" r="42.6" fill="none" stroke="#1E1B4B" stroke-width="7.6"/><circle cx="50" cy="50" r="42.6" fill="none" stroke="${X.lin(['#818CF8', '#4F46E5', '#22D3EE'])}" stroke-width="5.8"/>`
    + pearls(X, 12, '#E0E7FF', 1.1, 15) + gem(X, 50, 7.2, 2.6, GEM.aqua, 'silver') + twinkle(84, 22, 1.8) + twinkle(16, 80, 1.6),
  pf_ipa_legend: (X) => sunburst(X, ['#FFFBEB', '#FDE68A', '#F59E0B'], 20, { long: 66, short: 56, opacity: 0.85 })
    + soundBars(X, 44, 45.2, 4.2, X.lin(['#FEF3C7', '#FBBF24', '#B45309']), 7)
    + ring(X, METAL.gold, { w: 6 }) + pearls(X, 16, '#FFF7ED', 1.05, 11.25)
    + crown(X, 'gold', ['sapphire', 'diamond', 'sapphire']) + gem(X, 8.4, 50, 2.2, GEM.sapphire) + gem(X, 91.6, 50, 2.2, GEM.sapphire) + twinkle(86, 30, 2.4) + twinkle(14, 30, 2.4),
};
Object.assign(DESIGNS, IPAF);

/* v1.35.0 Christmas Collection 2569 (Coin Shop) — ออกแบบเอง */
const XC_BULBS = ['#FF3B4A', '#FFD23A', '#3BC4FF', '#5BE37A', '#FF6BE0'];
const XC_N = 15;
function xcBulb(a, r, c, X) {
  const [x, y] = pt(a, r); const rot = a + 90;
  return `<g transform="translate(${x} ${y}) rotate(${r2(rot)})"><rect x="-1.25" y="-2.2" width="2.5" height="2" rx=".5" fill="#2E3B33" stroke="#111" stroke-width=".3"/>`
    + `<path d="M-1.9,0C-2.4,2.4 -1.4,4.6 0,4.9C1.4,4.6 2.4,2.4 1.9,0Z" fill="${X.lin([light(c, 0.55), c, dark(c, 0.3)], 0, 1)}" stroke="${dark(c, 0.5)}" stroke-width=".4"/>`
    + '<ellipse cx="-.6" cy="1.6" rx=".45" ry=".9" fill="#fff" opacity=".75"/></g>';
}
function goldFlake(X, x, y, s, rot = 0) {
  const g = X.lin(['#FFF8D6', '#F8D45C', '#B07A12']);
  let arms = '';
  for (let i = 0; i < 6; i += 1) {
    arms += `<g transform="rotate(${i * 60})"><path d="M0,0L0,${r2(-s)}" stroke="#7A5410" stroke-width="${r2(s * 0.34)}" stroke-linecap="round"/><path d="M0,0L0,${r2(-s)}M0,${r2(-s * 0.55)}L${r2(s * 0.3)},${r2(-s * 0.82)}M0,${r2(-s * 0.55)}L${r2(-s * 0.3)},${r2(-s * 0.82)}" stroke="${g}" stroke-width="${r2(s * 0.2)}" stroke-linecap="round"/></g>`;
  }
  return `<g transform="translate(${r2(x)} ${r2(y)}) rotate(${rot})">${arms}<circle r="${r2(s * 0.22)}" fill="#FFF3B0" stroke="#7A5410" stroke-width=".35"/></g>`;
}
const XC69 = {
  pf_xc69_lights: (X) => {
    // พวงสนเขียวเข้ม + สายไฟ + หลอดไฟหลากสี 15 ดวง (แอนิเมชัน 'lights' ทำให้กะพริบสลับกลุ่ม)
    let s = `<circle cx="50" cy="50" r="43" fill="none" stroke="#0B3020" stroke-width="8.6"/><circle cx="50" cy="50" r="43" fill="none" stroke="${X.lin(['#3E9A62', '#1F6A42', '#123F28'])}" stroke-width="7"/>`;
    for (let a = 0; a < 360; a += 9) { const [x0, y0] = pt(a, 40.2); const [x1, y1] = pt(a + 6, 46.2); s += `<path d="M${x0},${y0}L${x1},${y1}" stroke="${a % 18 ? '#2F8A55' : '#4FB377'}" stroke-width=".8" stroke-linecap="round"/>`; }
    let d = '';
    for (let a = 0; a <= 360; a += 6) { const [x, y] = pt(a, 44.4 + Math.sin((a / (360 / XC_N)) * Math.PI * 2) * 1.6); d += `${d ? 'L' : 'M'}${x},${y}`; }
    s += `<path d="${d}" fill="none" stroke="#1B2620" stroke-width=".8"/>`;
    for (let i = 0; i < XC_N; i += 1) s += xcBulb((360 / XC_N) * i - 90 + 12, 45.6, XC_BULBS[i % XC_BULBS.length], X);
    return s + goldFlake(X, 50, 5, 3.2) + twinkle(14, 14, 1.8) + twinkle(86, 86, 1.8);
  },
  pf_xc69_goldflake: (X) => {
    let s = ring(X, METAL.gold, { w: 5.6 }) + pearls(X, 12, '#FFF7DD', 1.05, 15);
    for (const [a, sz] of [[-90, 7], [-30, 4.8], [30, 4.8], [90, 5.6], [150, 4.8], [210, 4.8]]) { const [x, y] = pt(a, 44.6); s += goldFlake(X, x, y, sz, a); }
    return s + twinkle(84, 14, 2.6, '#FFF6C8') + twinkle(15, 86, 2.2, '#FFF6C8') + twinkle(12, 20, 1.6, '#FFFFFF');
  },
};
Object.assign(DESIGNS, XC69);

/* v1.42.0 ปีใหม่ 2570 · Wish Lantern — วงน้ำเงินคืนฟ้า ขอบทอง + โคมกระดาษ 7 ดวงสีรุ้ง (= โคม 7 วัน) ห้อยรอบครึ่งบน + ดาวทอง */
const NY_LAN = [['#FF5A4E', '#B3261E'], ['#FF9F43', '#B8621A'], ['#FFD54F', '#B88A12'], ['#6BD66B', '#2E8B3A'], ['#4FD1E8', '#1C7F96'], ['#FF7EB6', '#B23A75'], ['#B98CFF', '#6A3FC2']];
const NY_ANG = [-160, -130, -105, -90, -75, -50, -20];
function nyLantern(X, x, y, s, [c, d]) {
  const body = X.rad([[0, '#FFFFFF', 0.9], [0.35, c, 1], [1, d, 1]], 0.45, 0.4, 0.75);
  return `<g transform="translate(${r2(x)} ${r2(y)}) scale(${r2(s)})">`
    + '<path d="M0,-7.2L0,-5" stroke="#E8C45A" stroke-width=".6"/>'
    + `<rect x="-2.6" y="-5.4" width="5.2" height="1.2" rx=".4" fill="#E8C45A"/>`
    + `<ellipse cx="0" cy="-.4" rx="4" ry="4.6" fill="${body}" stroke="${d}" stroke-width=".5"/>`
    + `<path d="M-2.2,-4.2Q-3.2,-.4 -2.2,3.6M0,-4.8L0,4.2M2.2,-4.2Q3.2,-.4 2.2,3.6" fill="none" stroke="${d}" stroke-width=".35" opacity=".7"/>`
    + `<rect x="-2.6" y="3.6" width="5.2" height="1.2" rx=".4" fill="#E8C45A"/>`
    + `<path d="M0,4.8L0,8.4" stroke="${c}" stroke-width="1" stroke-linecap="round"/></g>`;
}
const NY27 = {
  pf_ny27_lantern: (X) => {
    let s = `<circle cx="50" cy="50" r="43" fill="none" stroke="#0A1033" stroke-width="8.4"/>`
      + `<circle cx="50" cy="50" r="43" fill="none" stroke="${X.lin(['#2A3C8F', '#18235E', '#0E1645'])}" stroke-width="6.8"/>`
      + `<circle cx="50" cy="50" r="46.6" fill="none" stroke="${X.lin(['#FFF4C2', '#E8C45A', '#A8781A'])}" stroke-width="1.3"/>`
      + `<circle cx="50" cy="50" r="39.4" fill="none" stroke="${X.lin(['#FFF4C2', '#E8C45A', '#A8781A'])}" stroke-width="1"/>`;
    for (let a = 0; a < 360; a += 15) { if (a > 190 && a < 350) continue; const [x, y] = pt(a, 43); s += `<circle cx="${x}" cy="${y}" r=".7" fill="#FFF1B0" opacity=".85"/>`; }
    // เชือกโค้งรอบครึ่งบน + โคม 7 ดวง
    let d = '';
    for (let a = -170; a <= -10; a += 5) { const [x, y] = pt(a, 46.2 - Math.abs(Math.sin(((a + 170) / 160) * Math.PI * 6)) * 1.1); d += `${d ? 'L' : 'M'}${x},${y}`; }
    s += `<path d="${d}" fill="none" stroke="#C9A24A" stroke-width=".7"/>`;
    NY_ANG.forEach((a, i) => { const [x, y] = pt(a, 43.4); s += nyLantern(X, x, y + 1.2, i === 3 ? 0.84 : 0.72, NY_LAN[i]); });
    return s + twinkle(16, 84, 2.4, '#FFE9A8') + twinkle(84, 84, 2.4, '#FFE9A8') + twinkle(50, 95.2, 2, '#FFFFFF');
  },
};
Object.assign(DESIGNS, NY27);

/* v1.43.0 New Year 2570 "A New Chapter" — Midnight 2570 (ของขวัญต้อนรับ): วงน้ำเงินเที่ยงคืน + ขีดหน้าปัดนาฬิกาทอง 12 ขีด
   + หน้าปัดเล็กด้านบนเข็มชี้เลข 12 (เที่ยงคืน) + ดาวทอง · วาดด้วยโค้ดเอง (ไม่มีลิขสิทธิ์ภายนอก) */
const NY70 = {
  pf_ny70_midnight: (X) => {
    const gold = X.lin(['#FFF4C2', '#E8C45A', '#A8781A']);
    let s = `<circle cx="50" cy="50" r="43" fill="none" stroke="#070B26" stroke-width="8.6"/>`
      + `<circle cx="50" cy="50" r="43" fill="none" stroke="${X.lin(['#25357F', '#141E58', '#0B1240'])}" stroke-width="7"/>`
      + `<circle cx="50" cy="50" r="46.8" fill="none" stroke="${gold}" stroke-width="1.4"/>`
      + `<circle cx="50" cy="50" r="39.2" fill="none" stroke="${gold}" stroke-width="1"/>`;
    for (let i = 0; i < 12; i += 1) {   // ขีดชั่วโมง (ขีดยาวทุก 3 ชั่วโมง)
      const a = i * 30 - 90; if (i === 0) continue;
      const [x1, y1] = pt(a, i % 3 === 0 ? 40.4 : 41.4); const [x2, y2] = pt(a, i % 3 === 0 ? 45.6 : 44.6);
      s += `<path d="M${x1},${y1}L${x2},${y2}" stroke="#F3D987" stroke-width="${i % 3 === 0 ? 1.5 : 0.9}" stroke-linecap="round"/>`;
    }
    for (let a = 0; a < 360; a += 10) { if (a % 30 === 0) continue; const [x, y] = pt(a - 90, 43); s += `<circle cx="${x}" cy="${y}" r=".45" fill="#C9D4FF" opacity=".7"/>`; }
    // หน้าปัดด้านบน (เที่ยงคืน)
    s += `<circle cx="50" cy="7" r="6.4" fill="${X.rad([[0, '#2A3C8F'], [1, '#0B1240']])}" stroke="${gold}" stroke-width="1.3"/>`
      + '<path d="M50,7L50,2.6M50,7L50,3.6" stroke="#FFF4C2" stroke-width="1" stroke-linecap="round"/>'
      + '<circle cx="50" cy="7" r=".9" fill="#FFF4C2"/>';
    for (let i = 0; i < 12; i += 3) { const a = (i * 30 - 90) * Math.PI / 180; s += `<circle cx="${r2(50 + Math.cos(a) * 4.8)}" cy="${r2(7 + Math.sin(a) * 4.8)}" r=".45" fill="#F3D987"/>`; }
    // v1.43.0 (รอบ 6) พรีเมียมขึ้น: ลายทองฉลุวงใน · พลุทองนิ่งสองข้าง · ตราจิ้งจอกน้อยด้านล่าง (Midnight Blue + Gold + Fox) — เอฟเฟกต์โปรไฟล์ = พลุแตก (anim 'fireworks')
    for (let a = 0; a < 360; a += 7.5) { const [x1, y1] = pt(a, 40.2); const [x2, y2] = pt(a + 3.4, 40.2); s += `<path d="M${x1},${y1}L${x2},${y2}" stroke="#E8C45A" stroke-width=".55" opacity=".75"/>`; }
    const burst = (cx, cy, rr, c) => { let g = ''; for (let k = 0; k < 10; k += 1) { const a = k * 36 * Math.PI / 180; g += `<path d="M${r2(cx + Math.cos(a) * rr * 0.35)},${r2(cy + Math.sin(a) * rr * 0.35)}L${r2(cx + Math.cos(a) * rr)},${r2(cy + Math.sin(a) * rr)}" stroke="${c}" stroke-width=".9" stroke-linecap="round"/>`; } return g + `<circle cx="${cx}" cy="${cy}" r="${r2(rr * 0.2)}" fill="#FFF4C2"/>`; };
    s += burst(10.5, 26, 5.2, '#F3D987') + burst(89.5, 26, 5.2, '#F6A3C5');
    // ตราจิ้งจอกน้อย (หน้าจิ้งจอก: หูสองข้าง · แก้มขาว · จมูก) บนเหรียญทองด้านล่าง
    s += `<circle cx="50" cy="93.2" r="6.6" fill="${X.rad([[0, '#2A3C8F'], [1, '#0B1240']])}" stroke="${gold}" stroke-width="1.3"/>`
      + '<path d="M45.2,91.2L46.2,87.2L48.6,89.6L51.4,89.6L53.8,87.2L54.8,91.2L52.6,95.6L50,97L47.4,95.6Z" fill="#E57A35" stroke="#7A3510" stroke-width=".4" stroke-linejoin="round"/>'
      + '<path d="M46.2,92.4L50,96.6L53.8,92.4L51.6,93.2L50,94.6L48.4,93.2Z" fill="#FBF3E4"/>'
      + '<path d="M46.4,88.2L47.8,89.8M53.6,88.2L52.2,89.8" stroke="#3B2A1E" stroke-width=".8" stroke-linecap="round"/>'
      + '<circle cx="48.3" cy="91.9" r=".55" fill="#1F2340"/><circle cx="51.7" cy="91.9" r=".55" fill="#1F2340"/><circle cx="50" cy="95.4" r=".6" fill="#1F2340"/>';
    return s + twinkle(16, 76, 2.2, '#FFE9A8') + twinkle(84, 76, 2.2, '#FFE9A8') + twinkle(30, 6.5, 1.8, '#FFFFFF') + twinkle(70, 6.5, 1.8, '#FFFFFF');
  },
};
NY70.pf_ny70_chronos = (X) => {   // กรอบรางวัลบอส Chronos: วงเฟืองทอง 24 ฟัน + หน้าปัดเลขโรมันแบบขีด + เข็มทองที่ 12 + ประกายฟ้า
  const gold = X.lin(['#FFF4C2', '#E8C45A', '#8A6418']);
  let s = `<circle cx="50" cy="50" r="44.5" fill="none" stroke="#070B26" stroke-width="9"/>`
    + `<circle cx="50" cy="50" r="44.5" fill="none" stroke="${X.lin(['#2C3E92', '#16245E', '#0B1240'])}" stroke-width="7.4"/>`;
  for (let i = 0; i < 24; i += 1) {   // ฟันเฟืองรอบนอก
    const a = i * 15 - 90; const [x1, y1] = pt(a - 3.2, 47.6); const [x2, y2] = pt(a + 3.2, 47.6); const [x3, y3] = pt(a + 2.4, 50.4); const [x4, y4] = pt(a - 2.4, 50.4);
    s += `<path d="M${x1},${y1}L${x2},${y2}L${x3},${y3}L${x4},${y4}Z" fill="${gold}"/>`;
  }
  s += `<circle cx="50" cy="50" r="47.8" fill="none" stroke="${gold}" stroke-width="1.6"/><circle cx="50" cy="50" r="40.8" fill="none" stroke="${gold}" stroke-width="1.1"/>`;
  for (let h = 1; h < 12; h += 1) {   // ขีดเลขโรมัน I · II · III สลับรอบหน้าปัด
    const a = h * 30 - 90; const bars = (h % 3) + 1;
    for (let b = 0; b < bars; b += 1) { const off = (b - (bars - 1) / 2) * 1.6; const [x1, y1] = pt(a + off, 42.2); const [x2, y2] = pt(a + off, 45.8); s += `<path d="M${x1},${y1}L${x2},${y2}" stroke="#F3D987" stroke-width=".9" stroke-linecap="round"/>`; }
  }
  s += `<path d="M50,1.6L52.6,8.4L50,6.8L47.4,8.4Z" fill="${gold}"/>`   // เข็มที่ 12
    + `<circle cx="50" cy="96" r="3.4" fill="${X.rad([[0, '#E6F4FF'], [1, '#2C5BB8']])}" stroke="${gold}" stroke-width="1"/>`;
  return s + twinkle(12, 50, 2.6, '#BFD3FF') + twinkle(88, 50, 2.6, '#BFD3FF') + twinkle(20, 20, 2, '#FFE9A8') + twinkle(80, 20, 2, '#FFE9A8');
};
Object.assign(DESIGNS, NY70);

/* v1.33.0 กรอบแอนิเมชัน (SMIL ในตัว symbol — ใช้ได้ทุกที่ที่ <use href="#id">) · ปิดเองเมื่อผู้ใช้ตั้ง "ลดการเคลื่อนไหว" (.pf-anim ใน cosmetics.css)
   sparkle = ประกายวิบวับรอบวง · orbit = แสงวิ่งรอบวง · flicker = เปลวไฟไหว */
function animLayer(f) {
  if (!f.anim) return '';
  const col = f.animColor || '#FFFFFF';
  if (f.anim === 'sparkle') {
    return `<g class="pf-anim">${[[-60, 0], [30, .6], [120, 1.2], [210, 1.8]].map(([a, d]) => { const [x, y] = pt(a, 45); return `<g opacity="0">${twinkle(x, y, 3.2, col)}<animate attributeName="opacity" values="0;1;0" keyTimes="0;.5;1" dur="2.4s" begin="${d}s" repeatCount="indefinite"/></g>`; }).join('')}</g>`;
  }
  if (f.anim === 'orbit') {
    return `<g class="pf-anim"><g><circle cx="50" cy="6.5" r="3.4" fill="${col}" opacity=".28"/><circle cx="50" cy="6.5" r="1.7" fill="#FFFFFF"/><circle cx="50" cy="93.5" r="2.6" fill="${col}" opacity=".24"/><circle cx="50" cy="93.5" r="1.2" fill="#FFFFFF"/>`
      + '<animateTransform attributeName="transform" type="rotate" from="0 50 50" to="360 50 50" dur="7s" repeatCount="indefinite"/></g></g>';
  }
  if (f.anim === 'flicker') {
    let t = '';
    for (let a = 12; a < 360; a += 48) t += flameTongue(a, 45, 3.4, 5, '#FFE9A8');
    return `<g class="pf-anim" opacity=".2">${t}<animate attributeName="opacity" values=".15;.75;.3;.65;.15" dur="1.6s" repeatCount="indefinite"/></g>`;
  }
  if (f.anim === 'lights') {
    // หลอดไฟ 2 กลุ่มสว่างสลับกัน (คี่/คู่) + แสงฟุ้งรอบหลอด
    const grp = (k, begin) => {
      let g = '';
      for (let i = k; i < XC_N; i += 2) { const [x, y] = pt((360 / XC_N) * i - 90 + 12, 48); const c = XC_BULBS[i % XC_BULBS.length]; g += `<circle cx="${x}" cy="${y}" r="4.2" fill="${c}" opacity=".45"/><circle cx="${x}" cy="${y}" r="1.6" fill="#FFFFFF" opacity=".9"/>`; }
      return `<g opacity="0">${g}<animate attributeName="opacity" values="0;1;1;0;0" keyTimes="0;.15;.45;.6;1" dur="1.8s" begin="${begin}s" repeatCount="indefinite"/></g>`;
    };
    return `<g class="pf-anim">${grp(0, 0)}${grp(1, 0.9)}</g>`;
  }
  if (f.anim === 'lanterns') {
    // v1.42.0 โคมเรืองแสงไล่ทีละดวงจากซ้ายไปขวา (เหมือนจุดโคมวันละดวง) + ประกายทองด้านล่าง
    let g = '';
    NY_ANG.forEach((a, i) => {
      const [x, y0] = pt(a, 43.4); const y = r2(y0 + 0.9);
      g += `<g opacity=".1"><circle cx="${x}" cy="${y}" r="5.4" fill="${NY_LAN[i][0]}" opacity=".55"/><circle cx="${x}" cy="${y}" r="2.1" fill="#FFFBE6" opacity=".8"/>`
        + `<animate attributeName="opacity" values=".1;1;.35;.1" keyTimes="0;.18;.5;1" dur="3.5s" begin="${r2(i * 0.5)}s" repeatCount="indefinite"/></g>`;
    });
    [[22, 76, 0], [78, 76, 1.2], [50, 88, 2.1]].forEach(([x, y, b]) => {
      g += `<g opacity="0">${twinkle(x, y, 2.8, '#FFE9A8')}<animate attributeName="opacity" values="0;1;0" dur="2.4s" begin="${b}s" repeatCount="indefinite"/></g>`;
    });
    return `<g class="pf-anim">${g}</g>`;
  }
  if (f.anim === 'fireworks') {
    // v1.43.0 เอฟเฟกต์โปรไฟล์ปีใหม่: พลุแตกเป็นวงรอบกรอบ 5 จุด (ทอง · ชมพู · ฟ้า) ขยาย-จางสลับกัน + ประกายวิบวับ
    const col = ['#FFE27A', '#F6A3C5', '#9CC8FF', '#FFE27A', '#B9F0C8'];
    let g = '';
    [[-120, 0], [-40, 0.55], [30, 1.1], [150, 1.65], [210, 2.2]].forEach(([a, d], i) => {
      const [x, y] = pt(a, 49); let rays = '';
      for (let k = 0; k < 12; k += 1) { const t = k * 30 * Math.PI / 180; rays += `<path d="M${r2(Math.cos(t) * 1.4)},${r2(Math.sin(t) * 1.4)}L${r2(Math.cos(t) * 4.6)},${r2(Math.sin(t) * 4.6)}" stroke="${col[i]}" stroke-width=".7" stroke-linecap="round"/>`; }
      g += `<g transform="translate(${x} ${y})"><g opacity="0">${rays}<circle r="1" fill="#FFFFFF"/>`
        + `<animateTransform attributeName="transform" type="scale" values=".2;1;1.25" keyTimes="0;.45;1" dur="2.75s" begin="${d}s" repeatCount="indefinite"/>`
        + `<animate attributeName="opacity" values="0;1;0;0" keyTimes="0;.12;.55;1" dur="2.75s" begin="${d}s" repeatCount="indefinite"/></g></g>`;
    });
    return `<g class="pf-anim">${g}</g>`;
  }
  if (f.anim === 'wreath') {
    // v1.40.0 พวงหรีด: ลูกกระดิ่งทองเปล่งประกายทีละลูก · ผลเบอร์รีเรืองแดง · หิมะบนยอดระยิบ · เกล็ดหิมะร่วงข้างวง · แสงวิ่งเลียบวง (ทั้งหมดอยู่ใน .pf-anim → ลดการเคลื่อนไหว = นิ่ง)
    const fade = (inner, dur, begin, vals = '0;1;0', kt = '0;.5;1') => `<g opacity="0">${inner}<animate attributeName="opacity" values="${vals}" keyTimes="${kt}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/></g>`;
    let g = '';
    [150, 210, 330, 30].forEach((a, i) => { const [x, y] = pt(a, 45); g += fade(twinkle(x - 0.6, y - 0.6, 4.4, '#FFF6C8'), 3.2, i * 0.8, '0;0;1;0;0', '0;.3;.45;.6;1'); });
    let halo = '';
    for (let a = 10; a < 360; a += 40) { if (a > 205 && a < 335) continue; const [x, y] = pt(a, 44.5); halo += `<circle cx="${x}" cy="${y}" r="3.6" fill="#FF6B6B" opacity=".35"/>`; }
    g += `<g opacity="0">${halo}<animate attributeName="opacity" values="0;.9;0" dur="2.6s" repeatCount="indefinite"/></g>`;
    [[232, 0.3], [262, 1.3], [298, 0.8], [318, 1.9]].forEach(([a, b]) => { const [x, y] = pt(a, 46.4); g += fade(twinkle(x, y, 2.4), 2.2, b); });
    for (const [x, b, dx] of [[4, 0, 2], [96, 1.7, -2], [10, 3.1, 1.5], [90, 4.4, -1.5]]) {
      g += `<g opacity="0"><g>${snowflakeMark(0, 0, 1.9, '#FFFFFF')}<animateTransform attributeName="transform" type="translate" values="${x} 18;${x + dx} 50;${x} 82" dur="6s" begin="${b}s" repeatCount="indefinite"/></g>`
        + `<animate attributeName="opacity" values="0;.95;.95;0" keyTimes="0;.15;.8;1" dur="6s" begin="${b}s" repeatCount="indefinite"/></g>`;
    }
    // (อลังการ) ไฟวิ่ง: หลอดสว่างไล่ทีละดวงรอบวง + แสงเรืองรอบหลอด
    WREATH_BULBS.forEach(([x, y, c], i) => {
      g += `<g opacity=".15"><circle cx="${x}" cy="${y}" r="3.4" fill="${c}" opacity=".45"/><circle cx="${x}" cy="${y}" r="1.9" fill="${c}"/><circle cx="${r2(x - 0.4)}" cy="${r2(y - 0.6)}" r=".7" fill="#FFFFFF"/>`
        + `<animate attributeName="opacity" values=".15;1;.15" dur="2.2s" begin="${r2((i * 2.2) / WREATH_BULBS.length)}s" repeatCount="indefinite"/></g>`;
    });
    // ดาวยอดส่องแสง: รัศมีหมุน + เต้นเป็นจังหวะ
    let rays = '';
    for (let i = 0; i < 8; i += 1) { const a = (i * 45 * Math.PI) / 180; const L = i % 2 ? 6.5 : 10; rays += `<path d="M50,2.6L${r2(50 + Math.cos(a - 0.09) * 2)},${r2(2.6 + Math.sin(a - 0.09) * 2)}L${r2(50 + Math.cos(a) * L)},${r2(2.6 + Math.sin(a) * L)}L${r2(50 + Math.cos(a + 0.09) * 2)},${r2(2.6 + Math.sin(a + 0.09) * 2)}Z" fill="#FFF1B0"/>`; }
    g += `<g opacity=".55"><g>${rays}<animateTransform attributeName="transform" type="rotate" from="0 50 2.6" to="360 50 2.6" dur="12s" repeatCount="indefinite"/></g><animate attributeName="opacity" values=".25;.8;.25" dur="2.4s" repeatCount="indefinite"/></g>`;
    g += fade(`<circle cx="50" cy="2.6" r="7" fill="#FFF6CF" opacity=".35"/>${twinkle(50, 2.6, 4.2, '#FFFFFF')}`, 2.4, 0.3, '0;1;0');
    // รัศมีทองหายใจ
    g += '<circle cx="50" cy="50" r="57" fill="url(#pf_xm26_wreath-halo)" opacity="0"><animate attributeName="opacity" values="0;.8;0" dur="3.6s" repeatCount="indefinite"/></circle>';
    // กากเพชรระยิบรอบวง
    [[20, 49, 0.2], [62, 51, 1.1], [118, 50.5, 0.6], [168, 51, 1.6], [196, 49.5, 2.3], [340, 50, 1.9], [8, 37.5, 2.7], [140, 37.6, 0.9], [44, 37.8, 1.4]].forEach(([a, r, b]) => {
      const [x, y] = pt(a, r); g += fade(twinkle(x, y, 2, '#FFF6C8'), 2.6, b, '0;0;1;0;0', '0;.3;.5;.7;1');
    });
    const [gx, gy] = pt(-90, 43);
    g += `<g><circle cx="${gx}" cy="${gy}" r="5.5" fill="#FFFDE8" opacity=".22"/><circle cx="${gx}" cy="${gy}" r="2.6" fill="#FFFDE8" opacity=".5"/><circle cx="${gx}" cy="${gy}" r="1.1" fill="#FFFFFF" opacity=".9"/>`
      + '<animateTransform attributeName="transform" type="rotate" from="0 50 50" to="360 50 50" dur="9s" repeatCount="indefinite"/></g>';
    return `<g class="pf-anim">${g}</g>`;
  }
  throw new Error(`ไม่รู้จักแอนิเมชัน ${f.anim}`);
}

function profileFrame(f) {
  const design = DESIGNS[f.id];
  if (!design) throw new Error(`ไม่มีแบบของกรอบ ${f.id}`);
  const X = ctx(f.id);
  const body = design(X) + animLayer(f);
  // v1.40.0 กรอบที่ตั้ง overflow (เช่น พวงหรีด: ดาวยอด/รัศมีเรือง) วาดเลยกรอบ 0–100 ได้ — กรอบอื่นตัดขอบเหมือนเดิม
  return `<symbol id="${f.id}" viewBox="0 0 100 100"${OVERFLOW_FRAMES.has(f.id) ? ' overflow="visible"' : ''}><title>${f.nameTh}</title><defs>${X.defs.join('')}</defs>${body}</symbol>`;
}

/* ---------------- กรอบแชท: ลายมุม (SVG 24×24 มีไล่สี) ---------------- */
function chatOrn(t, c1, c2, still = false) {
  const s = dark(c2, 0.35);
  const grad = `<defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light(c1, 0.55)}"/><stop offset=".5" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient><radialGradient id="b" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="${light(c2, 0.35)}"/><stop offset="1" stop-color="${dark(c2, 0.25)}"/></radialGradient></defs>`;
  const shapes = {
    // v1.40.0 แก้วโกโก้ 3 มิติ: แก้วแดงไล่แสง (ทรงกระบอก) · ขอบทอง · ผิวโกโก้ · มาร์ชเมลโลว์ · ไอร้อนลอย (SMIL)
    cocoa: '<defs><linearGradient id="m" x1="0" x2="1"><stop offset="0" stop-color="#7A1C22"/><stop offset=".22" stop-color="#E2545A"/><stop offset=".42" stop-color="#FF9A9D"/><stop offset=".62" stop-color="#C63D3D"/><stop offset="1" stop-color="#5E0E14"/></linearGradient>'
      + '<radialGradient id="k" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#B07A4E"/><stop offset=".6" stop-color="#6B3B1F"/><stop offset="1" stop-color="#3E1F0D"/></radialGradient>'
      + '<linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#9A6212"/><stop offset=".35" stop-color="#FFF1B0"/><stop offset=".7" stop-color="#E6C26A"/><stop offset="1" stop-color="#7A5410"/></linearGradient>'
      + '<linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#D9E4EE"/></linearGradient></defs>'
      + '<ellipse cx="11" cy="22" rx="7" ry="1.3" fill="#000" opacity=".3"/>'
      + '<path d="M16.6,11.6C20.6,11 21.4,13.4 21,15.4C20.6,17.6 18.4,18.6 16.2,18.2" fill="none" stroke="#5E0E14" stroke-width="2.8" stroke-linecap="round"/>'
      + '<path d="M16.6,11.6C20.6,11 21.4,13.4 21,15.4C20.6,17.6 18.4,18.6 16.2,18.2" fill="none" stroke="url(#m)" stroke-width="1.7" stroke-linecap="round"/>'
      + '<path d="M4.4,9.6L5.4,19.4C5.6,21 7.6,21.8 11,21.8C14.4,21.8 16.4,21 16.6,19.4L17.6,9.6Z" fill="url(#m)" stroke="#4A0A10" stroke-width=".6" stroke-linejoin="round"/>'
      + '<path d="M4.9,14.4C8.6,15.3 13.4,15.3 17.1,14.4L17,15.6C13.3,16.5 8.7,16.5 5,15.6Z" fill="#FFFFFF" opacity=".9"/>'
      + '<path d="M6.6,11.2L7.2,19" stroke="#FFFFFF" stroke-opacity=".55" stroke-width=".9" stroke-linecap="round"/>'
      + '<ellipse cx="11" cy="9.6" rx="6.6" ry="2" fill="url(#g)" stroke="#5E3A06" stroke-width=".45"/>'
      + '<ellipse cx="11" cy="9.8" rx="5.5" ry="1.45" fill="url(#k)"/>'
      + '<rect x="7.4" y="7.4" width="3.2" height="2.6" rx=".8" fill="url(#w)" stroke="#B8C6D3" stroke-width=".35" transform="rotate(-12 9 8.7)"/>'
      + '<rect x="11.4" y="7.8" width="3" height="2.4" rx=".75" fill="url(#w)" stroke="#B8C6D3" stroke-width=".35" transform="rotate(14 12.9 9)"/>'
      + '<g fill="none" stroke="#FFFFFF" stroke-linecap="round" stroke-width=".9"><path d="M9,6C8,4.6 10,3.6 9,2" opacity=".0"><animate attributeName="opacity" values="0;.85;0" dur="2.4s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 1;0 -1" dur="2.4s" repeatCount="indefinite"/></path>'
      + '<path d="M13,6.2C12,4.8 14,3.8 13,2.2" opacity="0"><animate attributeName="opacity" values="0;.85;0" dur="2.4s" begin="1.2s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 1;0 -1" dur="2.4s" begin="1.2s" repeatCount="indefinite"/></path></g>',
    dot: `<circle cx="12" cy="12" r="6.5" fill="url(#b)" stroke="${s}" stroke-width="1"/><circle cx="9.8" cy="9.6" r="1.8" fill="#fff"/>`,
    sun: `${[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((a) => `<path d="M11,1.6L12,5.2L13,1.6Z" fill="${c2}" transform="rotate(${a} 12 12)"/>`).join('')}<circle cx="12" cy="12" r="5.6" fill="url(#b)" stroke="${s}" stroke-width=".9"/>`,
    wave: `<path d="M2,15.5A6,6 0 0 1 14,15.5Q11,13.8 8,16.2Q5,13.8 2,15.5Z" fill="url(#a)" stroke="${s}" stroke-width=".8"/><path d="M10,12A6,6 0 0 1 22,12Q19,10.3 16,12.7Q13,10.3 10,12Z" fill="url(#a)" stroke="${s}" stroke-width=".8"/><circle cx="19" cy="5" r="1.6" fill="none" stroke="${c2}" stroke-width=".8"/>`,
    petal: `${[0, 72, 144, 216, 288].map((a) => `<path d="M12,12C9.5,9.6 9.6,5.4 11.4,4.4L12,5.6L12.6,4.4C14.4,5.4 14.5,9.6 12,12Z" fill="url(#a)" stroke="${s}" stroke-width=".55" transform="rotate(${a} 12 12)"/>`).join('')}<circle cx="12" cy="12" r="1.9" fill="#FDE68A" stroke="#D97706" stroke-width=".5"/>`,
    star: `<circle cx="12" cy="12.5" r="9" fill="${c1}" opacity=".2"/><path d="${star(9.4, 4.1)}" transform="translate(12 12.8)" fill="url(#a)" stroke="${s}" stroke-width=".9" stroke-linejoin="round"/><circle cx="10" cy="10" r="1.2" fill="#fff" opacity=".9"/>`,
    crown: `<path d="M3,18L2,7.5L7.5,11.5L12,4L16.5,11.5L22,7.5L21,18Z" fill="url(#a)" stroke="${s}" stroke-width="1" stroke-linejoin="round"/><rect x="3" y="17" width="18" height="3" rx="1" fill="url(#a)" stroke="${s}" stroke-width=".8"/><circle cx="12" cy="13.6" r="1.9" fill="#F43F5E" stroke="${s}" stroke-width=".5"/><circle cx="12" cy="4" r="1.3" fill="#fff" stroke="${s}" stroke-width=".4"/>`,
    gem: `<path d="M5,9L9,4H15L19,9L12,21Z" fill="url(#a)" stroke="${s}" stroke-width="1" stroke-linejoin="round"/><path d="M5,9H19M9,4L10.5,9L12,21L13.5,9L15,4" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width=".6"/>`,
    leaf: `<path d="M4,20C4,10 10,4 20,4C20,14 14,20 4,20Z" fill="url(#a)" stroke="${s}" stroke-width="1"/><path d="M5.5,18.5L16,8M9,15L8.6,11M12,12L15.6,12.4" stroke="${s}" stroke-width=".7" stroke-linecap="round"/>`,
    heart: `<path d="M12,21C4,15.5 2.2,10.4 4.6,7C7,3.8 10.6,4.8 12,7.6C13.4,4.8 17,3.8 19.4,7C21.8,10.4 20,15.5 12,21Z" fill="url(#a)" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/><ellipse cx="8.4" cy="9" rx="1.7" ry="1" transform="rotate(-35 8.4 9)" fill="#fff" opacity=".9"/>`,
    cloud: `<path d="M6,18.5C2.6,18.5 1.6,14 4.8,12.8C4.4,9 8.6,7.4 10.6,9.6C11.8,5.8 17.4,6 18,10.4C21.6,10.4 22.6,15.4 19.4,17.4C18.8,18.2 18,18.5 17,18.5Z" fill="#fff" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/><path d="M5.4,14.2Q7.4,12.2 9.4,13" fill="none" stroke="${c2}" stroke-width=".9" stroke-linecap="round"/><circle cx="20.5" cy="4.5" r="2" fill="#FDE68A" stroke="${INK}" stroke-width=".6"/>`,
    scoop: `<path d="M7.4,12.6L12,22.4L16.6,12.6Z" fill="#FCD34D" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/><path d="M8.6,15L15.4,15M9.8,17.6L14.2,17.6" stroke="#B45309" stroke-width=".6"/><circle cx="12" cy="9.6" r="5.6" fill="url(#a)" stroke="${INK}" stroke-width="1"/><circle cx="10" cy="8.4" r=".9" fill="#7C4A2D"/><circle cx="13.8" cy="10.6" r=".8" fill="#7C4A2D"/><circle cx="12.6" cy="6.8" r=".7" fill="#7C4A2D"/>`,
    berry: `<path d="M12,22C5.4,18.6 5,10.4 8.4,8.8C10,8 14,8 15.6,8.8C19,10.4 18.6,18.6 12,22Z" fill="#F43F5E" stroke="${INK}" stroke-width="1"/>${[[9.6, 12], [14.2, 12.2], [12, 15], [9.4, 16.4], [14.6, 16.6], [12, 19]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx=".45" ry=".7" fill="#FEF08A"/>`).join('')}<path d="M7.6,8.6L10.4,9.4L12,6.2L13.6,9.4L16.4,8.6L14.6,11L9.4,11Z" fill="#4ADE80" stroke="${INK}" stroke-width=".7" stroke-linejoin="round"/><ellipse cx="9.6" cy="11.6" rx="1" ry=".6" fill="#fff" opacity=".8"/>`,
    paw: `<ellipse cx="12" cy="15.4" rx="5" ry="4.2" fill="url(#a)" stroke="${INK}" stroke-width="1"/>${[[6.4, 10.2], [9.6, 6.6], [14.4, 6.6], [17.6, 10.2]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="2" ry="2.3" fill="url(#a)" stroke="${INK}" stroke-width=".8"/>`).join('')}`,
    spark: `<circle cx="12" cy="12" r="8.5" fill="${c1}" opacity=".22"/><path d="${star(10.5, 2.4, 4, 0)}" transform="translate(12 12)" fill="url(#a)" stroke="${s}" stroke-width=".8" stroke-linejoin="round"/><path d="${star(5.5, 1.4, 4, 45)}" transform="translate(12 12)" fill="#fff" opacity=".85"/>`,
  };
  let body = shapes[t] || shapes.dot;
  if (still) body = body.replace(/<animate(Transform)? [^>]*\/>/g, '').replace(/ opacity="\.?0"/g, ' opacity=".55"');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${grad}${body}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29')}")`;
}

const outSvg = path.join(__dirname, '..', 'public', 'assets', 'frames', 'frames.svg');
fs.mkdirSync(path.dirname(outSvg), { recursive: true });
fs.writeFileSync(outSvg, `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden">\n<!-- สร้างโดย scripts/build-frames.js จาก config/cosmetics.js — อย่าแก้ด้วยมือ -->\n${PROFILE_FRAMES.map(profileFrame).join('\n')}\n</svg>\n`);

/* v1.40.0 กรอบแชทแอนิเมชัน (anim) — ใช้ได้ทั้งฟองแชท (.has-cf) และตัวอย่างในร้านคริสต์มาส (.xm-shop-cf)
   snow = ขอบไล่สีไหลวนรอบ (ตัวแปร @property --cf-spin → conic-gradient · พื้นหลัง !important ของ .has-cf ไม่ขวาง เพราะค่าที่เปลี่ยนคือตัวแปร)
          + แสงวาบวิ่งเลียบขอบ + ประกายดาวกะพริบตามมุม + หิมะเม็ดเล็กโปรยช้า ๆ (::before · คลิกทะลุ · ไม่บังตัวหนังสือ: เม็ดเล็ก จาง อยู่ชิดขอบบน/ล่าง)
   ลดการเคลื่อนไหว = ขอบนิ่ง ไม่มีประกาย/หิมะ */
const svgUrl = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29')}")`;
function cfSpark(color, dur, begin, size = 10) {
  const st = (s) => `M0,${-s}L${s * 0.22},${-s * 0.22}L${s},0L${s * 0.22},${s * 0.22}L0,${s}L${-s * 0.22},${s * 0.22}L${-s},0L${-s * 0.22},${-s * 0.22}Z`;
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 12 12" width="${size}" height="${size}"><g opacity="0"><circle r="3.4" fill="${color}" opacity=".35"/><path d="${st(5.6)}" fill="#FFFFFF"/><path d="${st(3)}" fill="${color}" transform="rotate(45)"/>`
    + `<animate attributeName="opacity" values="0;0;1;0;0" keyTimes="0;.35;.5;.65;1" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>`
    + `<animateTransform attributeName="transform" type="scale" values=".4;.4;1;.4;.4" keyTimes="0;.35;.5;.65;1" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/></g></svg>`);
}
function cfSnow() {   // แผ่นหิมะ 64×36 ต่อกันแนวนอน · เม็ดร่วงลงแล้ววนกลับ (ต่อเนื่องไม่กระตุก: เลื่อนครบ 36 พอดี)
  let dots = '';
  [[6, 0, 1.1, 0.75], [21, 13, 0.8, 0.6], [35, 5, 1.2, 0.8], [48, 22, 0.9, 0.65], [58, 30, 1, 0.7]].forEach(([x, y, r, o]) => {
    dots += `<circle cx="${x}" cy="${y}" r="${r}" fill="#FFFFFF" opacity="${o}"/><circle cx="${x}" cy="${y - 36}" r="${r}" fill="#FFFFFF" opacity="${o}"/>`;
  });
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="36" viewBox="0 0 64 36"><g>${dots}<animateTransform attributeName="transform" type="translate" values="0 0;2 18;0 36" dur="7s" repeatCount="indefinite"/></g></svg>`);
}
function chatAnimCss(f) {
  if (!f.anim) return '';
  if (f.anim !== 'snow') throw new Error(`ไม่รู้จักแอนิเมชันกรอบแชท ${f.anim}`);
  const c = f.ring; const sel = `[data-cf="${f.id}"]`;
  const conic = `conic-gradient(from var(--cf-spin, 0deg), ${c[0]}, ${c[1]}, ${c[2] || c[0]}, ${c[1]}, ${c[0]})`;
  const glint = 'conic-gradient(from var(--cf-spin, 0deg), transparent 0 80%, rgba(255,255,255,.95) 86%, transparent 92%)';
  const sp = [cfSpark('#FFE9A8', 2.6, 0), cfSpark('#BFE3FF', 2.6, 0.9, 9), cfSpark('#FFE9A8', 2.6, 1.7, 8), cfSpark('#FFFFFF', 3.1, 0.4, 7)];
  // 3 มิติ: ขอบหนาขึ้นเป็นท่อมันวาว (แสงบน/เงาล่างทับบนสีที่ไหล) · ฟองนูนลอย (ไฮไลต์ในขอบบน · เงาในขอบล่าง · เงาตกใต้ฟอง)
  const tube = 'linear-gradient(180deg, rgba(255,255,255,.6), rgba(255,255,255,.08) 42%, rgba(0,0,0,0) 58%, rgba(0,0,0,.38))';
  const depth = `inset 0 1.5px 0 rgba(255,255,255,.28), inset 0 -3px 7px -2px rgba(0,0,0,.35), 0 0 0 1px rgba(0,0,0,.32), 0 2.5px 0 ${dark(c[1], 0.45)}, 0 9px 16px -7px rgba(0,0,0,.6)`;
  // ลดการเคลื่อนไหว: ลายมุมแบบนิ่ง (ตัด SMIL ไอร้อนออก แสดงไอค้างไว้จาง ๆ)
  const ornStill = chatOrn(f.orn, c[0], c[c.length - 1], true);
  return `${sel} { --cf-ring: ${tube}, ${glint}, ${conic}; animation: cf-spin 5s linear infinite; }
html:root ${sel}.has-cf { border-width: 3px !important; box-shadow: ${depth}; }
${sel}.xm-shop-cf { box-shadow: ${depth}; }
${sel}.has-cf::after, ${sel}.xm-shop-cf::after { width: 27px; height: 27px; top: -14px; right: -11px; filter: drop-shadow(0 2px 2px rgba(0, 0, 0, .45)); }
${sel}.xm-shop-cf::after { content: ''; position: absolute; pointer-events: none; z-index: 2; background: var(--cf-orn) center / contain no-repeat; }
.chat-bubble.mine${sel}.has-cf::after, .cos-bubble.mine${sel}.has-cf::after { right: auto; left: -10px; }
.cos-thumb-chat.sm${sel}.has-cf::after { width: 19px; height: 19px; top: -9px; right: -7px; }
${sel}.has-cf::before, ${sel}.xm-shop-cf::before { content: ''; position: absolute; inset: -5px; pointer-events: none; border-radius: inherit; z-index: 1;
  background: ${sp[0]} 0 0 / 11px 11px no-repeat, ${sp[1]} 100% 100% / 10px 10px no-repeat, ${sp[2]} 30% 100% / 9px 9px no-repeat, ${sp[3]} 72% 0 / 8px 8px no-repeat, ${cfSnow()} 0 0 / 64px 36px repeat;
  -webkit-mask: linear-gradient(#000 0 0) top / 100% 13px no-repeat, linear-gradient(#000 0 0) bottom / 100% 13px no-repeat, linear-gradient(#000 0 0) left / 10px 100% no-repeat, linear-gradient(#000 0 0) right / 10px 100% no-repeat;
          mask: linear-gradient(#000 0 0) top / 100% 13px no-repeat, linear-gradient(#000 0 0) bottom / 100% 13px no-repeat, linear-gradient(#000 0 0) left / 10px 100% no-repeat, linear-gradient(#000 0 0) right / 10px 100% no-repeat; }
${sel}.xm-shop-cf { position: relative; }
@media (prefers-reduced-motion: reduce) { ${sel} { animation: none; --cf-orn: ${ornStill}; } ${sel}.has-cf::before, ${sel}.xm-shop-cf::before { display: none; } }`;
}
const ANIM_HEAD = CHAT_FRAMES.some((f) => f.anim)
  ? '@property --cf-spin { syntax: "<angle>"; inherits: false; initial-value: 0deg; }\n@keyframes cf-spin { to { --cf-spin: 360deg; } }\n' : '';
const css = ANIM_HEAD + CHAT_FRAMES.map((f) => {
  const grad = f.ringCss || `linear-gradient(135deg, ${f.ring.map((c, i) => `${c} ${Math.round((i / (f.ring.length - 1)) * 100)}%`).join(', ')})`;
  return `[data-cf="${f.id}"] { --cf-ring: ${grad}; --cf-tint: ${f.tint}; --cf-glow: ${f.ring[0]}; --cf-orn: ${chatOrn(f.orn, f.ring[0], f.ring[f.ring.length - 1])}; }${f.anim ? `\n${chatAnimCss(f)}` : ''}`;
}).join('\n');
fs.writeFileSync(path.join(__dirname, '..', 'public', 'css', 'cosmetics-frames.css'),
  `/* สร้างโดย scripts/build-frames.js จาก config/cosmetics.js — อย่าแก้ด้วยมือ */\n${css}\n`);
console.log(`frames.svg: ${PROFILE_FRAMES.length} กรอบโปรไฟล์ · cosmetics-frames.css: ${CHAT_FRAMES.length} กรอบแชท`);
