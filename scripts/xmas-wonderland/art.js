/*
  Christmas Wonderland 2026 — procedural art (original; no external assets)
  Builds SVG source for:
    sky      night winter sky + stars + moon + aurora + distant snowy mountains (opaque)
    village  snowy village houses with warm windows, lamp posts, small pines (transparent)
    tree     large detailed Christmas tree: needle tiers, shading, snow, ornaments, tinsel, ribbon, lights, star, gifts (transparent)
    front    foreground snowbanks + pine boughs with holly (transparent)
    sleigh   Santa sleigh + reindeer silhouette with warm rim light (transparent)
  Output: SVG strings; build.js rasterizes them to WebP/AVIF (1x/2x) with Playwright.
  Seeded PRNG → deterministic output.
*/
'use strict';

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const f = (n) => Math.round(n * 10) / 10;
const P = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f(x)} ${f(y)}`).join(' ') + ' Z';
const lerp = (a, b, t) => a + (b - a) * t;

const C = {
  pine: '#174B36', pineDeep: '#0C2E21', pineMid: '#1F5E43', pineLight: '#3B8A5E', pineTip: '#5FA678',
  red: '#B52B3C', redDeep: '#7E1A28', redLight: '#E0566A',
  gold: '#EBC77D', goldDeep: '#A9802F', goldLight: '#FFF0C4',
  snow: '#F4F8F5', snowShade: '#BFD3E2', snowShadow: '#8FA9C0',
  winter: '#203D57', warm: '#FFE5AD',
};

/* ------------------------------------------------------------------ tree */
function tree({ seed = 7, w = 760, h = 1100, base = true } = {}) {
  const R = rng(seed);
  const cx = w / 2; const top = 150; const bottom = h - (base ? 210 : 70);
  const tiers = 8;
  const defs = [];
  const parts = [];
  const lights = []; const ornaments = [];
  defs.push(`<linearGradient id="tNeedle" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.pineLight}"/><stop offset=".38" stop-color="${C.pineMid}"/><stop offset=".72" stop-color="${C.pine}"/><stop offset="1" stop-color="${C.pineDeep}"/></linearGradient>`);
  defs.push(`<linearGradient id="tShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#061A12" stop-opacity=".75"/><stop offset="1" stop-color="#061A12" stop-opacity="0"/></linearGradient>`);
  defs.push(`<linearGradient id="tSnow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".55" stop-color="${C.snow}"/><stop offset="1" stop-color="${C.snowShade}"/></linearGradient>`);
  defs.push(`<radialGradient id="tGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${C.warm}" stop-opacity=".9"/><stop offset=".35" stop-color="${C.warm}" stop-opacity=".35"/><stop offset="1" stop-color="${C.warm}" stop-opacity="0"/></radialGradient>`);
  defs.push(`<radialGradient id="tWarm" cx="50%" cy="60%" r="55%"><stop offset="0" stop-color="#FFD27A" stop-opacity=".28"/><stop offset="1" stop-color="#FFD27A" stop-opacity="0"/></radialGradient>`);
  const orbGrad = (id, light, mid, deep) => defs.push(`<radialGradient id="${id}" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="${light}"/><stop offset=".45" stop-color="${mid}"/><stop offset="1" stop-color="${deep}"/></radialGradient>`);
  orbGrad('oRed', '#FF9AA6', C.red, '#4E0E18'); orbGrad('oGold', C.goldLight, C.gold, '#6E4D14'); orbGrad('oSilver', '#FFFFFF', '#D7E3EC', '#6F8597'); orbGrad('oBlue', '#CFE6FF', '#4F7FB0', '#16304D');
  defs.push(`<linearGradient id="tTinsel" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.goldDeep}"/><stop offset=".5" stop-color="${C.goldLight}"/><stop offset="1" stop-color="${C.goldDeep}"/></linearGradient>`);
  defs.push(`<linearGradient id="tRibbon" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.redLight}"/><stop offset=".5" stop-color="${C.red}"/><stop offset="1" stop-color="${C.redDeep}"/></linearGradient>`);

  // warm ambient halo behind the tree
  parts.push(`<ellipse cx="${cx}" cy="${(top + bottom) / 2 + 60}" rx="${w * 0.49}" ry="${Math.min((bottom - top) * 0.6, h / 2 - 70)}" fill="url(#tWarm)"/>`);
  // trunk
  parts.push(`<path d="M${cx - 34} ${bottom - 30} L${cx - 42} ${bottom + 70} Q${cx} ${bottom + 84} ${cx + 42} ${bottom + 70} L${cx + 34} ${bottom - 30} Z" fill="#4A2C1A"/>`);
  parts.push(`<path d="M${cx - 34} ${bottom - 30} L${cx - 42} ${bottom + 70} Q${cx - 20} ${bottom + 78} ${cx - 8} ${bottom + 78} L${cx - 10} ${bottom - 30} Z" fill="#6B4228"/>`);

  const tierData = [];
  for (let i = tiers - 1; i >= 0; i--) {
    const t0 = i / tiers; const t1 = (i + 1) / tiers;
    const yTop = lerp(top, bottom, Math.pow(t0, 0.92)) - (i ? 34 : 0);
    const yBot = lerp(top, bottom, Math.pow(t1, 0.92)) + 16;
    const half = lerp(70, w * 0.47, Math.pow(t1, 0.9));
    const halfTop = i === 0 ? 0 : lerp(70, w * 0.47, Math.pow(t0, 0.9)) * 0.42;
    // drooping, jagged lower edge made of needle clumps
    const clumps = Math.max(5, Math.round(half / 34));
    const edge = [];
    for (let k = 0; k <= clumps * 2; k++) {
      const u = k / (clumps * 2); const x = cx - half + u * half * 2;
      const sag = Math.sin(u * Math.PI) * (yBot - yTop) * 0.10;   // edge curves down at middle
      const tip = k % 2 === 0;
      const y = yBot + sag + (tip ? 10 + R() * 12 : -14 - R() * 10);
      edge.push([x + (R() - 0.5) * 10, y]);
    }
    // needle spikes along the edge for texture
    const jag = [];
    for (let k = 0; k < edge.length - 1; k++) {
      const [x0, y0] = edge[k]; const [x1, y1] = edge[k + 1];
      jag.push([x0, y0]);
      const n = 3;
      for (let j = 1; j <= n; j++) { const q = j / (n + 1); jag.push([lerp(x0, x1, q) + (R() - 0.5) * 6, lerp(y0, y1, q) + (j % 2 ? 7 + R() * 5 : -2)]); }
    }
    jag.push(edge[edge.length - 1]);
    const pts = [[cx - halfTop, yTop], [cx + halfTop, yTop], ...jag.slice().reverse()];
    // jagged side edges
    const side = (sgn) => { const s = []; for (let k = 1; k < 6; k++) { const q = k / 6; s.push([cx + sgn * lerp(halfTop, half, q) + sgn * (k % 2 ? 9 : -4), lerp(yTop, yBot, q)]); } return s; };
    const shape = [[cx - halfTop, yTop], [cx + halfTop, yTop], ...side(1), ...jag.slice().reverse(), ...side(-1).reverse()];
    tierData.push({ i, yTop, yBot, half, halfTop, edge, shape });
    void pts;
  }
  // draw tiers bottom → top so upper tiers overlap
  tierData.sort((a, b) => b.i - a.i);
  for (const T of tierData) {
    // cast shadow of this tier onto the tier below (tiers drawn bottom → top)
    parts.push(`<path d="${P(T.shape.map(([x, y]) => [x + 4, y + 18]))}" fill="#03120B" opacity=".5"/>`);
    parts.push(`<path d="${P(T.shape)}" fill="url(#tNeedle)"/>`);
    // inner shading at top of tier (shadow cast by tier above)
    if (T.i > 0) parts.push(`<path d="M${f(cx - T.halfTop * 1.6)} ${f(T.yTop)} L${f(cx + T.halfTop * 1.6)} ${f(T.yTop)} L${f(cx + T.half * 0.85)} ${f(T.yTop + (T.yBot - T.yTop) * 0.42)} L${f(cx - T.half * 0.85)} ${f(T.yTop + (T.yBot - T.yTop) * 0.42)} Z" fill="url(#tShade)" opacity=".85"/>`);
    // right-side core shadow
    parts.push(`<path d="M${cx + T.halfTop} ${T.yTop} L${f(cx + T.half)} ${f(T.yBot)} L${f(cx + T.half * 0.25)} ${f(T.yBot + 8)} Z" fill="#04140C" opacity=".28"/>`);
    // needle strokes
    const strokes = []; const n = Math.round(T.half * 1.25);
    for (let k = 0; k < n; k++) {
      const v = R(); const yy = lerp(T.yTop + 12, T.yBot, Math.sqrt(R()));
      const lim = lerp(T.halfTop, T.half, (yy - T.yTop) / (T.yBot - T.yTop)) * 0.96;
      const xx = cx + (v * 2 - 1) * lim; const dir = xx < cx ? -1 : 1;
      const len = 7 + R() * 12; const ang = (dir < 0 ? Math.PI * 0.62 : Math.PI * 0.38) + (R() - 0.5) * 0.5;
      const lit = xx < cx - lim * 0.2;
      strokes.push(`<path d="M${f(xx)} ${f(yy)} l${f(Math.cos(ang) * len)} ${f(Math.sin(ang) * len)}" stroke="${lit ? (R() < 0.5 ? C.pineTip : '#4C9A69') : (R() < 0.5 ? '#2A6B4A' : '#123F2C')}" stroke-width="${f(1.6 + R() * 1.4)}" stroke-linecap="round" opacity="${f(0.55 + R() * 0.4)}"/>`);
    }
    parts.push(`<g>${strokes.join('')}</g>`);
    // lit needle fringe along the lower edge (separates tiers visually)
    const fringe = T.edge.map(([x, y]) => [x, y - 3]);
    parts.push(`<path d="${fringe.map(([x, y], i) => `${i ? 'L' : 'M'}${f(x)} ${f(y)}`).join(' ')}" stroke="${C.pineTip}" stroke-width="2.2" fill="none" opacity=".55" stroke-linejoin="round"/>`);
    // snow resting on the drooping tips: low, irregular drifts hugging the branch (not every tip)
    const snow = [];
    T.edge.forEach(([x, y], k) => {
      if (k % 2 !== 0 || R() < 0.45) return;
      const rw = 10 + R() * 12; const rh = 3 + R() * 3; const yy = y - 12 - R() * 6;
      snow.push(`<path d="M${f(x - rw)} ${f(yy + rh)} q${f(rw * 0.3)} ${f(-rh * 1.6)} ${f(rw * 0.9)} ${f(-rh * 1.2)} q${f(rw * 0.5)} ${f(-rh * 0.9)} ${f(rw * 1.1)} ${f(rh * 0.4)} q${f(-rw * 0.4)} ${f(rh * 0.7)} ${f(-rw * 0.9)} ${f(rh * 0.5)} q${f(-rw * 0.6)} ${f(rh * 0.6)} ${f(-rw * 1.1)} ${f(rh * 0.3)} z" fill="url(#tSnow)"/>`);
      snow.push(`<path d="M${f(x - rw * 0.7)} ${f(yy + rh * 0.9)} q${f(rw * 0.7)} ${f(rh * 0.5)} ${f(rw * 1.4)} 0" stroke="${C.snowShadow}" stroke-width="1.2" fill="none" opacity=".55"/>`);
    });
    parts.push(snow.join(''));
    T.cx = cx;
  }
  // spiral helpers (front-facing half of a helix around the cone)
  const coneHalf = (y) => { const q = Math.min(1, Math.max(0, (y - top) / (bottom - top))); return lerp(40, w * 0.45, Math.pow(q, 0.9)); };
  function spiral(turns, phase, y0, y1, steps) {
    const pts = [];
    for (let k = 0; k <= steps; k++) {
      const q = k / steps; const y = lerp(y0, y1, q); const a = phase + q * turns * Math.PI * 2;
      const s = Math.sin(a); if (Math.cos(a) < -0.05) { pts.push(null); continue; }
      pts.push([cx + s * coneHalf(y) * 0.96, y + Math.cos(a) * 10]);
    }
    const segs = []; let cur = [];
    for (const p of pts) { if (p) cur.push(p); else if (cur.length) { segs.push(cur); cur = []; } }
    if (cur.length) segs.push(cur);
    return segs.filter((s) => s.length > 2);
  }
  const pathOf = (seg) => seg.map(([x, y], i) => `${i ? 'L' : 'M'}${f(x)} ${f(y)}`).join(' ');
  // ribbon (wide satin band) then gold tinsel
  for (const seg of spiral(3.2, 0.6, top + 120, bottom - 20, 260)) {
    parts.push(`<path d="${pathOf(seg)}" stroke="${C.redDeep}" stroke-width="15" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>`);
    parts.push(`<path d="${pathOf(seg)}" stroke="url(#tRibbon)" stroke-width="11" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`);
    parts.push(`<path d="${pathOf(seg.map(([x, y]) => [x, y - 3]))}" stroke="#FFB3BD" stroke-width="2" fill="none" opacity=".55" stroke-linecap="round"/>`);
  }
  for (const seg of spiral(4.3, 2.6, top + 70, bottom - 10, 320)) {
    parts.push(`<path d="${pathOf(seg)}" stroke="#6E4D14" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/>`);
    parts.push(`<path d="${pathOf(seg)}" stroke="url(#tTinsel)" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-dasharray="1 3.2"/>`);
    parts.push(`<path d="${pathOf(seg)}" stroke="${C.goldLight}" stroke-width="1.2" fill="none" stroke-linecap="round" opacity=".85"/>`);
  }
  // light string wire + bulbs (positions exported for animated overlays)
  for (const seg of spiral(5.4, 1.3, top + 40, bottom - 30, 420)) {
    parts.push(`<path d="${pathOf(seg)}" stroke="#0A2418" stroke-width="1.6" fill="none" opacity=".85"/>`);
    for (let k = 3; k < seg.length - 2; k += 9) {
      const [x, y] = seg[k]; const col = ['#FFE5AD', '#FF7A86', '#FFE5AD', '#9FE3B8', '#FFD27A'][lights.length % 5];
      lights.push({ x: f(x), y: f(y + 4), c: col });
    }
  }
  const bulbs = lights.map((L) => `<circle cx="${L.x}" cy="${L.y}" r="18" fill="url(#tGlow)" opacity=".75"/><circle cx="${L.x}" cy="${L.y}" r="5" fill="${L.c}"/><circle cx="${L.x - 1.4}" cy="${L.y - 1.6}" r="1.8" fill="#fff" opacity=".95"/>`).join('');
  parts.push(`<g id="lights">${bulbs}</g>`);
  // ornaments hanging at droop tips
  const orbIds = ['oRed', 'oGold', 'oSilver', 'oRed', 'oBlue', 'oGold'];
  tierData.forEach((T) => {
    T.edge.forEach(([x, y], k) => {
      if (k % 2 !== 1 || R() < 0.4) return;   // hang in the notches between tips (under the branch, not under snow)
      const r = 10 + R() * 7 + T.i * 0.6; const id = orbIds[ornaments.length % orbIds.length];
      const oy = y + r + 4;
      ornaments.push({ x: f(x), y: f(oy), r: f(r), id });
    });
  });
  const orbs = ornaments.map((o) => `<g><path d="M${o.x} ${f(o.y - o.r - 7)} v6" stroke="${C.goldDeep}" stroke-width="1.2"/><rect x="${f(o.x - 4)}" y="${f(o.y - o.r - 3)}" width="8" height="5" rx="1.5" fill="${C.gold}"/>
    <circle cx="${o.x}" cy="${o.y}" r="${o.r}" fill="url(#${o.id})"/><ellipse cx="${f(o.x - o.r * 0.35)}" cy="${f(o.y - o.r * 0.4)}" rx="${f(o.r * 0.32)}" ry="${f(o.r * 0.2)}" fill="#fff" opacity=".75" transform="rotate(-30 ${f(o.x - o.r * 0.35)} ${f(o.y - o.r * 0.4)})"/>
    <path d="M${f(o.x - o.r * 0.9)} ${o.y} q${f(o.r * 0.9)} ${f(o.r * 0.45)} ${f(o.r * 1.8)} 0" stroke="#fff" stroke-width="1" fill="none" opacity=".25"/></g>`).join('');
  parts.push(`<g id="ornaments">${orbs}</g>`);
  // star (bevelled) + glow
  const sx = cx; const sy = top - 14; const so = 58; const si = 23;
  const starPts = []; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5; const r = k % 2 ? si : so; starPts.push([sx + Math.cos(a) * r, sy + Math.sin(a) * r]); }
  parts.push(`<circle cx="${sx}" cy="${sy}" r="${Math.min(150, sy)}" fill="url(#tGlow)" opacity=".85"/>`);
  const RL = Math.min(140, sy - 2); const rays = []; for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; rays.push(`<path d="M${sx} ${sy} L${f(sx + Math.cos(a - 0.03) * RL)} ${f(sy + Math.sin(a - 0.03) * RL)} L${f(sx + Math.cos(a + 0.03) * RL)} ${f(sy + Math.sin(a + 0.03) * RL)} Z" fill="${C.warm}" opacity="${k % 2 ? 0.12 : 0.22}"/>`); }
  parts.push(`<g>${rays.join('')}</g>`);
  parts.push(`<path d="${P(starPts)}" fill="${C.goldDeep}"/>`);
  const facets = []; for (let k = 0; k < 10; k++) { const a = starPts[k]; const b = starPts[(k + 1) % 10]; facets.push(`<path d="M${sx} ${sy} L${f(a[0])} ${f(a[1])} L${f(b[0])} ${f(b[1])} Z" fill="${k % 2 ? C.gold : C.goldLight}"/>`); }
  parts.push(facets.join(''));
  parts.push(`<path d="${P(starPts)}" fill="none" stroke="#FFF7DE" stroke-width="2" opacity=".8"/>`);
  const star = { x: sx, y: sy };
  // gifts under the tree
  const gifts = [];
  if (base) {
    defs.push(`<linearGradient id="gShine" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient>`);
    parts.push(`<ellipse cx="${cx}" cy="${bottom + 98}" rx="${w * 0.46}" ry="26" fill="#0A1F2E" opacity=".35"/>`);
    parts.push(`<path d="M${cx - w * 0.44} ${bottom + 92} Q${cx} ${bottom + 40} ${cx + w * 0.44} ${bottom + 92} Q${cx} ${bottom + 118} ${cx - w * 0.44} ${bottom + 92}Z" fill="${C.snow}"/>`);
    const box = (x, y, bw, bh, body, band, lid) => {
      gifts.push({ x, y, bw, bh });
      return `<g><rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="4" fill="${body}"/><rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="4" fill="url(#gShine)"/>
      <rect x="${x - 5}" y="${y - 14}" width="${bw + 10}" height="18" rx="4" fill="${lid}"/><rect x="${x - 5}" y="${y - 14}" width="${bw + 10}" height="6" rx="3" fill="#fff" opacity=".18"/>
      <rect x="${x + bw / 2 - 7}" y="${y - 14}" width="14" height="${bh + 14}" fill="${band}"/><rect x="${x + bw / 2 - 7}" y="${y - 14}" width="4" height="${bh + 14}" fill="#fff" opacity=".25"/>
      <path d="M${x + bw / 2} ${y - 14} c-22 -26 -44 -10 -26 0z M${x + bw / 2} ${y - 14} c22 -26 44 -10 26 0z" fill="${band}"/>
      <path d="M${x + bw / 2} ${y - 14} c-22 -26 -44 -10 -26 0z" fill="#000" opacity=".12"/><circle cx="${x + bw / 2}" cy="${y - 15}" r="6" fill="${band}"/></g>`;
    };
    parts.push(box(cx - 300, bottom + 26, 104, 76, C.red, C.gold, '#C93A4C'));
    parts.push(box(cx - 182, bottom + 46, 82, 58, '#EDE6D6', C.red, '#F7F1E4'));
    parts.push(box(cx + 74, bottom + 14, 124, 92, '#1D5A41', C.gold, '#246B4D'));
    parts.push(box(cx + 216, bottom + 48, 78, 56, C.gold, C.red, '#F2D594'));
    parts.push(box(cx - 66, bottom + 60, 70, 46, '#2B5C86', C.snow, '#3A6F9C'));
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs>${defs.join('')}</defs>${parts.join('')}</svg>`;
  return { svg, w, h, lights, ornaments, star, gifts };
}

/* ------------------------------------------------------------------- sky */
function sky({ seed = 11, w = 1920, h = 1080 } = {}) {
  const R = rng(seed);
  const stars = [];
  for (let k = 0; k < 340; k++) {
    const x = R() * w; const y = Math.pow(R(), 1.6) * h * 0.62; const r = R() < 0.06 ? 1.8 + R() * 1.2 : 0.5 + R() * 1.1;
    stars.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${R() < 0.2 ? '#FFE5AD' : '#F4F8F5'}" opacity="${f(0.35 + R() * 0.6)}"/>`);
  }
  const sparkle = (x, y, s) => `<path d="M${x} ${y - s} Q${x + s * 0.12} ${y - s * 0.12} ${x + s} ${y} Q${x + s * 0.12} ${y + s * 0.12} ${x} ${y + s} Q${x - s * 0.12} ${y + s * 0.12} ${x - s} ${y} Q${x - s * 0.12} ${y - s * 0.12} ${x} ${y - s}Z" fill="#FFF6DC" opacity=".9"/>`;
  const big = [];
  for (let k = 0; k < 9; k++) big.push(sparkle(f(80 + R() * (w - 160)), f(40 + R() * h * 0.35), f(6 + R() * 6)));
  const mountain = (yBase, amp, seedOff, fill, snow) => {
    const r2 = rng(seed + seedOff); const pts = [[0, h]]; let x = -40;
    const peaks = [];
    while (x < w + 80) { const y = yBase - amp * (0.35 + r2() * 0.65); peaks.push([x, y]); x += 140 + r2() * 220; }
    let d = `M0 ${h} L${f(peaks[0][0])} ${f(yBase)}`;
    const caps = [];
    for (let k = 0; k < peaks.length; k++) {
      const [px, py] = peaks[k]; const nx = peaks[k + 1] ? peaks[k + 1][0] : w + 80;
      const valley = (px + nx) / 2; const vy = yBase - amp * 0.12 * r2();
      d += ` L${f(px)} ${f(py)} L${f(valley)} ${f(vy)}`;
      const cw = (nx - px) * 0.22; const ch = (yBase - py) * 0.3;
      caps.push(`<path d="M${f(px)} ${f(py)} L${f(px - cw)} ${f(py + ch)} l${f(cw * 0.3)} ${f(-ch * 0.18)} l${f(cw * 0.3)} ${f(ch * 0.2)} l${f(cw * 0.3)} ${f(-ch * 0.25)} l${f(cw * 0.35)} ${f(ch * 0.15)} l${f(cw * 0.35)} ${f(-ch * 0.22)} L${f(px + cw * 0.9)} ${f(py + ch * 0.8)} Z" fill="${snow}"/>`);
      void pts;
    }
    d += ` L${w} ${h} Z`;
    return `<path d="${d}" fill="${fill}"/>${caps.join('')}`;
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0E2236"/><stop offset=".45" stop-color="#1A3550"/><stop offset=".78" stop-color="${C.winter}"/><stop offset="1" stop-color="#2E5675"/></linearGradient>
    <radialGradient id="moon" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFF8E6"/><stop offset=".7" stop-color="#F6E7C2"/><stop offset="1" stop-color="#E6CF99"/></radialGradient>
    <radialGradient id="moonHalo" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFE5AD" stop-opacity=".35"/><stop offset="1" stop-color="#FFE5AD" stop-opacity="0"/></radialGradient>
    <linearGradient id="aur" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5FD3A0" stop-opacity="0"/><stop offset=".3" stop-color="#5FD3A0" stop-opacity=".10"/><stop offset=".6" stop-color="#EBC77D" stop-opacity=".07"/><stop offset="1" stop-color="#5FD3A0" stop-opacity="0"/></linearGradient>
    <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE5AD" stop-opacity="0"/><stop offset="1" stop-color="#FFE5AD" stop-opacity=".16"/></linearGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#sky)"/>
  <path d="M0 ${h * 0.22} C${w * 0.25} ${h * 0.08} ${w * 0.5} ${h * 0.32} ${w} ${h * 0.12} L${w} ${h * 0.24} C${w * 0.55} ${h * 0.42} ${w * 0.3} ${h * 0.2} 0 ${h * 0.34} Z" fill="url(#aur)"/>
  ${stars.join('')}${big.join('')}
  <circle cx="${w * 0.8}" cy="${h * 0.16}" r="170" fill="url(#moonHalo)"/>
  <circle cx="${w * 0.8}" cy="${h * 0.16}" r="46" fill="url(#moon)"/>
  <circle cx="${w * 0.8 - 14}" cy="${h * 0.16 - 8}" r="9" fill="#E8D3A4" opacity=".45"/><circle cx="${w * 0.8 + 12}" cy="${h * 0.16 + 14}" r="6" fill="#E8D3A4" opacity=".4"/>
  ${mountain(h * 0.66, h * 0.24, 1, '#2D4E6C', '#C9D9E6')}
  ${mountain(h * 0.74, h * 0.16, 2, '#38607F', '#E2ECF3')}
  <rect y="${h * 0.6}" width="${w}" height="${h * 0.4}" fill="url(#haze)"/>
  <path d="M0 ${h * 0.8} Q${w * 0.3} ${h * 0.74} ${w * 0.55} ${h * 0.79} T${w} ${h * 0.77} L${w} ${h} L0 ${h}Z" fill="#9DB9CF"/>
  <path d="M0 ${h * 0.86} Q${w * 0.25} ${h * 0.81} ${w * 0.5} ${h * 0.85} T${w} ${h * 0.83} L${w} ${h} L0 ${h}Z" fill="#C7D9E6"/>
</svg>`;
  return { svg, w, h };
}

/* --------------------------------------------------------------- village */
function smallPine(x, yBase, hgt, R) {
  const tiersN = 4; let s = '';
  for (let i = tiersN - 1; i >= 0; i--) {
    const yT = yBase - hgt + (hgt * i) / tiersN * 0.9; const yB = yBase - hgt + (hgt * (i + 1)) / tiersN * 0.9 + hgt * 0.08;
    const half = hgt * (0.12 + 0.1 * (i + 1));
    s += `<path d="M${f(x)} ${f(yT)} L${f(x + half)} ${f(yB)} Q${f(x)} ${f(yB + hgt * 0.05)} ${f(x - half)} ${f(yB)} Z" fill="${i % 2 ? '#1C5840' : '#174B36'}"/>`;
    s += `<path d="M${f(x)} ${f(yT)} L${f(x + half * 0.2)} ${f(yT + (yB - yT) * 0.35)} Q${f(x)} ${f(yT + (yB - yT) * 0.45)} ${f(x - half * 0.75)} ${f(yB - 3)} Q${f(x - half * 0.3)} ${f(yB - 8)} ${f(x - half * 0.05)} ${f(yT + (yB - yT) * 0.5)} Z" fill="#F4F8F5" opacity=".92"/>`;
  }
  s += `<rect x="${f(x - hgt * 0.035)}" y="${f(yBase - hgt * 0.1)}" width="${f(hgt * 0.07)}" height="${f(hgt * 0.12)}" fill="#3A2416"/>`;
  void R; return s;
}
function house(x, yBase, hw, hh, R, opts = {}) {
  const wall = opts.wall || ['#7A4A2E', '#8A5634', '#6C3F28', '#5E3A2A', '#9A6A3E'][Math.floor(R() * 5)];
  const roofH = hh * (0.55 + R() * 0.2); const over = hw * 0.12;
  let s = '';
  // glow on snow in front
  s += `<ellipse cx="${f(x + hw / 2)}" cy="${f(yBase + 6)}" rx="${f(hw * 0.9)}" ry="${f(hh * 0.22)}" fill="url(#vGlow)"/>`;
  // walls with planks
  s += `<rect x="${f(x)}" y="${f(yBase - hh)}" width="${f(hw)}" height="${f(hh)}" fill="${wall}"/>`;
  for (let y = yBase - hh + 9; y < yBase; y += 9) s += `<path d="M${f(x)} ${f(y)} h${f(hw)}" stroke="#000" stroke-opacity=".18" stroke-width="1.2"/>`;
  s += `<rect x="${f(x + hw * 0.72)}" y="${f(yBase - hh)}" width="${f(hw * 0.28)}" height="${f(hh)}" fill="#000" opacity=".18"/>`;
  // chimney
  if (R() < 0.75) {
    const chx = x + hw * (0.2 + R() * 0.5);
    s += `<rect x="${f(chx)}" y="${f(yBase - hh - roofH * 0.95)}" width="${f(hw * 0.11)}" height="${f(roofH * 0.6)}" fill="#7B3A2C"/><rect x="${f(chx - 3)}" y="${f(yBase - hh - roofH * 0.95 - 8)}" width="${f(hw * 0.11 + 6)}" height="9" rx="4" fill="#F4F8F5"/>`;
  }
  // roof
  s += `<path d="M${f(x - over)} ${f(yBase - hh + 4)} L${f(x + hw / 2)} ${f(yBase - hh - roofH)} L${f(x + hw + over)} ${f(yBase - hh + 4)} Z" fill="#5A2F2A"/>`;
  // thick snow on roof with soft overhang
  s += `<path d="M${f(x - over - 6)} ${f(yBase - hh + 8)} Q${f(x - over)} ${f(yBase - hh - 6)} ${f(x + hw * 0.08)} ${f(yBase - hh - roofH * 0.2)} L${f(x + hw / 2)} ${f(yBase - hh - roofH - 10)} L${f(x + hw * 0.92)} ${f(yBase - hh - roofH * 0.2)} Q${f(x + hw + over)} ${f(yBase - hh - 6)} ${f(x + hw + over + 6)} ${f(yBase - hh + 8)} Q${f(x + hw / 2)} ${f(yBase - hh + 16)} ${f(x - over - 6)} ${f(yBase - hh + 8)} Z" fill="url(#vSnow)"/>`;
  s += `<path d="M${f(x + hw / 2)} ${f(yBase - hh - roofH - 10)} L${f(x + hw * 0.92)} ${f(yBase - hh - roofH * 0.2)} Q${f(x + hw + over)} ${f(yBase - hh - 6)} ${f(x + hw + over + 6)} ${f(yBase - hh + 8)} L${f(x + hw / 2 + 4)} ${f(yBase - hh + 6)} Z" fill="${C.snowShade}" opacity=".55"/>`;
  // icicles
  for (let ix = x - over; ix < x + hw + over; ix += 9 + R() * 8) s += `<path d="M${f(ix)} ${f(yBase - hh + 10)} l2.4 ${f(5 + R() * 9)} l2.4 ${f(-5 - R() * 9)} z" fill="#E6F2FA" opacity=".9"/>`;
  // eave lights
  const cols = ['#FFE5AD', '#FF7A86', '#9FE3B8', '#FFD27A'];
  for (let k = 0, ix = x - over + 6; ix < x + hw + over - 4; ix += 14, k++) s += `<circle cx="${f(ix)}" cy="${f(yBase - hh + 13 + (k % 2) * 2)}" r="2.3" fill="${cols[k % 4]}"/><circle cx="${f(ix)}" cy="${f(yBase - hh + 13 + (k % 2) * 2)}" r="6" fill="${cols[k % 4]}" opacity=".18"/>`;
  // windows
  const wn = hw > 120 ? 3 : 2; const ww = hw * 0.16; const wh = hh * 0.32;
  for (let k = 0; k < wn; k++) {
    const wx = x + (hw / (wn + 1)) * (k + 1) - ww / 2; const wy = yBase - hh * 0.72;
    if (opts.door && k === Math.floor(wn / 2)) continue;
    s += `<rect x="${f(wx - 3)}" y="${f(wy - 3)}" width="${f(ww + 6)}" height="${f(wh + 6)}" fill="#3E2416"/>`;
    s += `<rect x="${f(wx)}" y="${f(wy)}" width="${f(ww)}" height="${f(wh)}" fill="url(#vWin)"/>`;
    s += `<path d="M${f(wx + ww / 2)} ${f(wy)} v${f(wh)} M${f(wx)} ${f(wy + wh / 2)} h${f(ww)}" stroke="#4A2A18" stroke-width="2"/>`;
    s += `<rect x="${f(wx - 4)}" y="${f(wy + wh + 1)}" width="${f(ww + 8)}" height="5" rx="2" fill="#F4F8F5"/>`;
    s += `<circle cx="${f(wx + ww / 2)}" cy="${f(wy + wh / 2)}" r="${f(ww * 1.3)}" fill="url(#vGlow)" opacity=".7"/>`;
  }
  if (opts.door) {
    const dw = hw * 0.18; const dx = x + hw / 2 - dw / 2;
    s += `<rect x="${f(dx)}" y="${f(yBase - hh * 0.55)}" width="${f(dw)}" height="${f(hh * 0.55)}" rx="${f(dw / 2)}" fill="#3B1F14"/>`;
    s += `<circle cx="${f(dx + dw / 2)}" cy="${f(yBase - hh * 0.4)}" r="${f(dw * 0.32)}" fill="none" stroke="#2E7A50" stroke-width="${f(dw * 0.16)}"/><circle cx="${f(dx + dw / 2)}" cy="${f(yBase - hh * 0.4 + dw * 0.3)}" r="2.6" fill="${C.red}"/>`;
  }
  return s;
}
function village({ seed = 23, w = 2400, h = 620 } = {}) {
  const R = rng(seed);
  const ground = h - 120;
  let back = ''; let mid = ''; let fore = '';
  // distant pines row
  for (let x = -20; x < w + 40; x += 26 + R() * 30) back += smallPine(x, ground - 40 + R() * 10, 70 + R() * 60, R);
  // houses (two rows)
  const row = (yb, scale, n, door) => {
    let s = ''; let x = 40 + R() * 80;
    for (let k = 0; k < n && x < w - 140; k++) {
      const hw = (110 + R() * 90) * scale; const hh = (80 + R() * 50) * scale;
      s += house(x, yb + (R() - 0.5) * 10, hw, hh, R, { door: door && R() < 0.7 });
      x += hw + (60 + R() * 140) * scale;
      if (R() < 0.6) { s += smallPine(x - 30 * scale, yb + 4, (90 + R() * 70) * scale, R); }
    }
    return s;
  };
  mid += row(ground - 18, 0.8, 14, false);
  // lamp posts
  for (let x = 160; x < w; x += 360 + R() * 220) {
    fore += `<circle cx="${f(x)}" cy="${f(ground - 76)}" r="40" fill="url(#vGlow)"/><rect x="${f(x - 2.5)}" y="${f(ground - 70)}" width="5" height="72" fill="#1B2B38"/><rect x="${f(x - 8)}" y="${f(ground - 86)}" width="16" height="16" rx="3" fill="#FFE5AD"/><path d="M${f(x - 10)} ${f(ground - 86)} h20 l-4 -7 h-12 z" fill="#1B2B38"/><path d="M${f(x - 10)} ${f(ground - 92)} q10 -7 20 0" fill="#F4F8F5"/>`;
  }
  fore += row(ground + 34, 1.05, 10, true);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
  <defs>
    <linearGradient id="vSnow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="${C.snowShade}"/></linearGradient>
    <linearGradient id="vWin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF1C9"/><stop offset="1" stop-color="#FFB85C"/></linearGradient>
    <radialGradient id="vGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFE5AD" stop-opacity=".55"/><stop offset="1" stop-color="#FFE5AD" stop-opacity="0"/></radialGradient>
    <linearGradient id="vGround" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EAF2F7"/><stop offset="1" stop-color="#C5D7E4"/></linearGradient>
  </defs>
  <path d="M0 ${ground - 30} Q${w * 0.2} ${ground - 70} ${w * 0.42} ${ground - 36} T${w * 0.8} ${ground - 44} T${w} ${ground - 34} L${w} ${h} L0 ${h} Z" fill="#B7CCDC"/>
  ${back}
  <path d="M0 ${ground - 8} Q${w * 0.25} ${ground - 40} ${w * 0.5} ${ground - 12} T${w} ${ground - 16} L${w} ${h} L0 ${h} Z" fill="url(#vGround)"/>
  ${mid}
  <path d="M0 ${ground + 40} Q${w * 0.3} ${ground + 10} ${w * 0.6} ${ground + 38} T${w} ${ground + 30} L${w} ${h} L0 ${h} Z" fill="#F4F8F5"/>
  ${fore}
  <path d="M0 ${h - 40} Q${w * 0.35} ${h - 70} ${w * 0.65} ${h - 44} T${w} ${h - 52} L${w} ${h} L0 ${h} Z" fill="#FFFFFF"/>
</svg>`;
  return { svg, w, h };
}

/* ---------------------------------------------------------------- front */
function front({ seed = 31, w = 2400, h = 420 } = {}) {
  const R = rng(seed);
  const bough = (x, y, ang, len, flip) => {
    let s = `<g transform="translate(${x} ${y}) rotate(${ang}) scale(${flip ? -1 : 1} 1)">`;
    s += `<path d="M0 0 Q${len * 0.5} ${-len * 0.06} ${len} ${len * 0.04}" stroke="#3A2416" stroke-width="6" fill="none" stroke-linecap="round"/>`;
    for (let k = 0; k < len; k += 5) {
      const yy = Math.sin((k / len) * Math.PI) * -len * 0.05;
      for (const sg of [-1, 1]) {
        const l = (24 - (k / len) * 12) * (0.8 + R() * 0.4);
        s += `<path d="M${k} ${f(yy)} l${f(l * 0.55)} ${f(sg * l)}" stroke="${R() < 0.4 ? '#3B8A5E' : R() < 0.5 ? '#1F5E43' : '#174B36'}" stroke-width="2.4" stroke-linecap="round"/>`;
      }
    }
    for (let k = 10; k < len; k += 30) s += `<ellipse cx="${k + 6}" cy="${f(-6 - R() * 4)}" rx="${f(12 + R() * 8)}" ry="5" fill="#F4F8F5" opacity=".95"/>`;
    // holly
    const hx = len * 0.32;
    s += `<path d="M${hx} 6 q14 -18 34 -10 q-6 6 -2 12 q-8 -2 -12 6 q-4 -6 -10 -2 q2 -6 -10 -6z" fill="#1E6A3E"/><path d="M${hx} 6 q-14 -16 -32 -8 q6 6 2 12 q8 -2 12 6 q4 -6 10 -2 q-2 -6 8 -8z" fill="#2B8050"/>`;
    s += `<circle cx="${hx - 2}" cy="8" r="6" fill="${C.red}"/><circle cx="${hx + 8}" cy="10" r="5.5" fill="#C93A4C"/><circle cx="${hx + 2}" cy="15" r="5.5" fill="${C.redDeep}"/><circle cx="${hx - 4}" cy="6" r="2" fill="#fff" opacity=".7"/>`;
    s += '</g>';
    return s;
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
  <defs><linearGradient id="fs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".7" stop-color="${C.snow}"/><stop offset="1" stop-color="#D3E1EC"/></linearGradient></defs>
  <path d="M0 ${h * 0.45} Q${w * 0.08} ${h * 0.3} ${w * 0.18} ${h * 0.5} Q${w * 0.26} ${h * 0.66} ${w * 0.34} ${h * 0.72} L${w * 0.34} ${h} L0 ${h}Z" fill="url(#fs)"/>
  <path d="M${w} ${h * 0.4} Q${w * 0.9} ${h * 0.28} ${w * 0.82} ${h * 0.5} Q${w * 0.74} ${h * 0.66} ${w * 0.66} ${h * 0.74} L${w * 0.66} ${h} L${w} ${h}Z" fill="url(#fs)"/>
  <path d="M0 ${h * 0.78} Q${w * 0.5} ${h * 0.66} ${w} ${h * 0.78} L${w} ${h} L0 ${h}Z" fill="url(#fs)"/>
  <path d="M${w * 0.06} ${h * 0.5} Q${w * 0.12} ${h * 0.44} ${w * 0.2} ${h * 0.56}" stroke="${C.snowShadow}" stroke-width="3" fill="none" opacity=".4"/>
  ${bough(-20, h * 0.42, -8, 420, false)}${bough(w + 20, h * 0.4, 8, 420, true)}
</svg>`;
  return { svg, w, h };
}

/* ---------------------------------------------------------------- sleigh */
function sleigh() {
  const w = 720; const h = 200;
  const deer = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#8A5A38" stroke="#FFE5AD" stroke-opacity=".55" stroke-width="1.2">
    <path d="M0 30 q10 -14 40 -12 q20 1 30 -6 l10 -18 l6 2 l-8 18 q14 -2 18 4 l-6 6 q-10 -2 -16 4 q4 18 -6 28 l-4 26 h-6 l2 -24 q-14 4 -30 2 l-8 22 h-6 l4 -24 q-14 -4 -20 -12 l-10 18 h-6 l8 -22 q-6 -6 0 -14z"/>
    <path d="M76 -2 l-4 -14 l-6 6 m10 -6 l4 -12 l6 6 m-8 -4 l-2 -10" stroke="#D9B98A" stroke-width="2.6" fill="none" stroke-linecap="round"/><circle cx="84" cy="22" r="1.8" fill="#2A1A10" stroke="none"/></g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
  <defs><radialGradient id="sg" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFE5AD" stop-opacity=".55"/><stop offset="1" stop-color="#FFE5AD" stop-opacity="0"/></radialGradient></defs>
  <path d="M20 150 Q200 110 360 128" stroke="#FFE5AD" stroke-width="2.4" stroke-dasharray="2 10" fill="none" opacity=".8"/>
  <g fill="#FFF0C4"><path d="M40 140 l3 -9 l3 9 l9 3 l-9 3 l-3 9 l-3 -9 l-9 -3z"/><path d="M110 128 l2 -6 l2 6 l6 2 l-6 2 l-2 6 l-2 -6 l-6 -2z" opacity=".8"/><circle cx="76" cy="134" r="2"/><circle cx="150" cy="122" r="1.6"/></g>
  <g transform="translate(330 70)">
    <ellipse cx="80" cy="50" rx="120" ry="70" fill="url(#sg)"/>
    <path d="M10 60 q-6 -40 30 -44 h90 q24 0 26 28 l-4 26 q-2 14 -18 14 h-108 q-14 0 -16 -24z" fill="${C.red}"/>
    <path d="M10 60 q-6 -40 30 -44 h90" stroke="${C.gold}" stroke-width="4" fill="none"/>
    <path d="M-10 92 h170 q20 0 22 -16" stroke="${C.gold}" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M20 76 v16 M130 76 v16" stroke="${C.gold}" stroke-width="4"/>
    <circle cx="70" cy="6" r="15" fill="#F2D1B3"/><path d="M52 4 q18 -34 40 -4 z" fill="${C.red}"/><circle cx="92" cy="-6" r="6" fill="#fff"/><path d="M54 8 q16 20 34 0 q-4 22 -17 22 q-13 0 -17 -22z" fill="#fff"/>
    <rect x="52" y="18" width="40" height="40" rx="12" fill="${C.red}"/><path d="M52 34 h40" stroke="#2A1A10" stroke-width="5"/>
    <rect x="96" y="2" width="36" height="34" rx="5" fill="${C.gold}"/><rect x="110" y="2" width="8" height="34" fill="${C.red}"/><rect x="100" y="-8" width="20" height="16" rx="3" fill="#2E7A50"/>
  </g>
  <path d="M330 120 Q250 112 180 116 M330 126 Q250 124 170 128" stroke="#C9B27A" stroke-width="1.6" fill="none"/>
  ${deer(170, 86, 0.9)}${deer(60, 90, 0.85)}
  <circle cx="242" cy="94" r="5" fill="#FF5A5F"/><circle cx="242" cy="94" r="12" fill="#FF5A5F" opacity=".25"/>
</svg>`;
  return { svg, w, h };
}

module.exports = { tree, sky, village, front, sleigh, rng };
