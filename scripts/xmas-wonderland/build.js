/* เขียน SVG ต้นฉบับ + meta (ตำแหน่งไฟ/ดาวบนต้นไม้) → scripts/xmas-wonderland/out/ · แปลงเป็น WebP/AVIF ด้วย raster.py */
'use strict';
const fs = require('fs'); const path = require('path');
const A = require('./art');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const items = { sky: A.sky(), village: A.village(), tree: A.tree(), front: A.front(), sleigh: A.sleigh(), 'tree-banner': A.tree({ seed: 3, w: 560, h: 760, base: false }) };
const meta = {};
for (const [k, v] of Object.entries(items)) {
  fs.writeFileSync(path.join(OUT, `${k}.svg`), v.svg);
  meta[k] = { w: v.w, h: v.h, ...(v.lights ? { lights: v.lights, star: v.star } : {}) };
}
fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta));
console.log(Object.entries(items).map(([k, v]) => `${k} ${v.w}x${v.h} ${(v.svg.length / 1024).toFixed(0)}KB`).join('\n'));
// ไฟกะพริบของต้นไม้ในแบนเนอร์ Magic Words: 2 ชุดสลับกัน (SVG เล็ก · ตำแหน่งตรงกับภาพ tree-banner)
const tb = items['tree-banner'];
const DEST = path.join(__dirname, '..', '..', 'public', 'img', 'christmas', 'wonderland');
const halo = '<defs><radialGradient id="h"><stop offset="0" stop-color="#FFF3C4" stop-opacity=".95"/><stop offset=".4" stop-color="#FFE5AD" stop-opacity=".45"/><stop offset="1" stop-color="#FFE5AD" stop-opacity="0"/></radialGradient></defs>';
for (const [suf, odd] of [['a', 0], ['b', 1]]) {
  const dots = tb.lights.filter((_, i) => i % 2 === odd).map((L) => `<circle cx="${L.x}" cy="${L.y}" r="20" fill="url(#h)"/><circle cx="${L.x}" cy="${L.y}" r="6" fill="${L.c}"/>`).join('');
  fs.writeFileSync(path.join(DEST, `tree-banner-lights-${suf}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${tb.w} ${tb.h}">${halo}${dots}</svg>`);
}
const star = tb.star;
fs.writeFileSync(path.join(DEST, 'tree-banner-star.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${tb.w} ${tb.h}"><defs><radialGradient id="g"><stop offset="0" stop-color="#FFF6D8" stop-opacity=".95"/><stop offset=".45" stop-color="#FFE5AD" stop-opacity=".35"/><stop offset="1" stop-color="#FFE5AD" stop-opacity="0"/></radialGradient></defs><circle cx="${star.x}" cy="${star.y}" r="90" fill="url(#g)"/></svg>`);
console.log('banner lights', tb.lights.length, 'star', star);
