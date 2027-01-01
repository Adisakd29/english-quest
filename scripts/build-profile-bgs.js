/*
  v1.32.0 สร้าง public/css/profile-bg.css จาก config/cosmetics.js (PROFILE_BGS) — อย่าแก้ CSS ด้วยมือ
  [data-pbg="<id>"] ใช้กับหัวโปรไฟล์ (.pf-hero ของเจ้าของ · .up-head ของคนอื่น) และการ์ดในร้าน (.pbg-thumb)
  มือถือโหลดภาพ -sm (800×400) · แท็บเล็ต/เดสก์ท็อปโหลด 1600×800 · ชั้นไล่เงาทับให้ชื่อ/เลเวลอ่านง่าย
  รัน: node scripts/build-profile-bgs.js
*/
const fs = require('fs');
const path = require('path');
const { PROFILE_BGS } = require('../config/cosmetics');

const SHADE = 'linear-gradient(90deg, rgba(6, 10, 30, .72) 0%, rgba(6, 10, 30, .45) 48%, rgba(6, 10, 30, .22) 100%), linear-gradient(180deg, rgba(6, 10, 30, .1), rgba(6, 10, 30, .55))';
const out = [`/* สร้างโดย scripts/build-profile-bgs.js จาก config/cosmetics.js — อย่าแก้ด้วยมือ */
[data-pbg] { --pbg-shade: ${SHADE}; }
`];
for (const b of PROFILE_BGS) {
  const sm = `url("/img/profile-bg/${b.img}-sm.webp")`;
  const lg = `url("/img/profile-bg/${b.img}.webp")`;
  out.push(`[data-pbg="${b.id}"] { background: var(--pbg-shade), ${sm} ${b.pos.m} / cover no-repeat, #13204a !important; }
@media (min-width: 700px) { [data-pbg="${b.id}"] { background: var(--pbg-shade), ${lg} ${b.pos.t} / cover no-repeat, #13204a !important; } }
@media (min-width: 1100px) { [data-pbg="${b.id}"] { background-position: 0 0, 0 0, ${b.pos.d}, 0 0 !important; } }
.pbg-thumb[data-pbg="${b.id}"] { background: ${sm} ${b.pos.m} / cover no-repeat, #13204a !important; }
`);
}
out.push(`
/* ---- หัวโปรไฟล์ที่มีพื้นหลัง: ชื่อ/เลเวล/อวตารเด่น อ่านง่ายทุกขนาด ---- */
.pf-hero { position: relative; }
.pf-hero.has-pbg .profile-name, .up-head.has-pbg .up-name { text-shadow: 0 2px 0 rgba(0, 0, 0, .35), 0 4px 16px rgba(0, 0, 0, .7); }
.up-head.has-pbg { position: relative; isolation: isolate; overflow: hidden; color: #fff; padding: 16px; border-radius: var(--g-r-xl, 20px); min-height: 132px;
  border: 1px solid rgba(255, 255, 255, .14); box-shadow: var(--g-shadow-2, 0 8px 24px rgba(0, 0, 0, .25)); }
.up-head.has-pbg .up-name { color: #fff; }
.up-head.has-pbg .up-pic { box-shadow: 0 8px 20px rgba(0, 0, 0, .45); }
.pbg-open { position: absolute; right: 10px; bottom: 10px; z-index: 2; display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 14px;
  border-radius: 999px; border: 1px solid rgba(255, 255, 255, .45); background: rgba(10, 16, 40, .55); color: #fff; font: inherit; font-weight: 800; font-size: .86rem;
  cursor: pointer; backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
.pbg-open:hover { background: rgba(10, 16, 40, .75); }
.pbg-open:focus-visible { outline: 3px solid var(--color-focus, #ffb020); outline-offset: 2px; }
#screen-profile .pf-hero { padding-bottom: 58px; }
@media (min-width: 560px) { #screen-profile .pf-hero { padding-bottom: 16px; } .pbg-open { top: 12px; bottom: auto; } :root[data-skin="christmas"] .pbg-open { top: 34px; } }
@media (max-width: 359px) { .pbg-open { left: 50%; right: auto; transform: translateX(-50%); } }

/* ---- แถบเลือกพื้นหลัง (ใต้หัวโปรไฟล์) ---- */
.pbg-panel { margin: -4px 0 14px; padding: 12px; border-radius: var(--g-r-lg, 16px); background: var(--g-plate, var(--color-surface)); border: 1px solid var(--g-gold, #e6c26a);
  box-shadow: var(--g-shadow-1, 0 2px 8px rgba(0, 0, 0, .15)); color: var(--g-ink, var(--color-text)); }
.pbg-panel[hidden] { display: none; }
.pbg-bar { display: grid; gap: 10px; }
@media (min-width: 820px) { .pbg-bar { grid-template-columns: 1fr auto; align-items: center; } }
.pbg-bar-t { margin: 0; line-height: 1.45; } .pbg-bar-t small { display: block; color: var(--g-sub, var(--color-text-muted)); font-size: .8rem; }
.pbg-bar-act { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.pbg-bar-act .btn { min-height: 44px; }
.pbg-now { display: inline-flex; align-items: center; gap: 6px; font-weight: 800; color: #10b981; padding: 0 6px; }
.pbg-short { color: var(--color-danger, #dc2626); font-weight: 700; }
.pbg-h { margin: 14px 0 8px; font-size: .95rem; display: flex; gap: 8px; align-items: center; } .pbg-h small { font-weight: 700; color: var(--g-sub, var(--color-text-muted)); display: inline-flex; gap: 4px; align-items: center; }
.pbg-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
@media (min-width: 700px) { .pbg-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (min-width: 1100px) { .pbg-grid { grid-template-columns: repeat(5, minmax(0, 1fr)); } }
.pbg-card { display: grid; gap: 4px; padding: 6px 6px 8px; border-radius: 14px; border: 2px solid var(--g-edge, var(--color-border)); background: var(--g-plate-2, var(--color-surface));
  color: inherit; font: inherit; text-align: left; cursor: pointer; }
.pbg-card.is-sel { border-color: var(--g-gold, #e6c26a); box-shadow: 0 0 0 3px rgba(230, 194, 106, .35); }
.pbg-card:focus-visible { outline: 3px solid var(--color-focus, #ffb020); outline-offset: 2px; }
.pbg-thumb { display: block; width: 100%; aspect-ratio: 2 / 1; border-radius: 10px; background: #13204a; }
.pbg-thumb.is-default { background: url("/img/hero/village.webp") center 62% / cover no-repeat, #13204a; }
.pbg-name { font-weight: 800; font-size: .86rem; line-height: 1.3; }
.pbg-st { display: inline-flex; align-items: center; gap: 4px; width: max-content; padding: 1px 8px; border-radius: 99px; font-size: .74rem; font-weight: 800; background: rgba(148, 163, 184, .2); }
.pbg-st.is-eq { background: rgba(16, 185, 129, .18); color: #10b981; } .pbg-st.is-own { background: rgba(59, 130, 246, .16); color: #60a5fa; }
.pbg-st.is-price { background: rgba(250, 204, 21, .18); color: #eab308; }
.pbg-dialog { text-align: center; } .pbg-dialog-thumb { margin: 8px auto 10px; max-width: 320px; }
.pbg-dialog-sub { color: var(--color-text-muted); font-size: .86rem; }
.pbg-dialog-btns { display: grid; gap: 8px; margin-top: 12px; }
/* ร้าน: ตัวอย่างหัวโปรไฟล์ขนาดย่อ */
.cos-pbg-prev { position: relative; display: grid; grid-template-columns: 64px 1fr; gap: 10px; align-items: center; padding: 14px; border-radius: 16px; min-height: 110px; color: #fff;
  background: linear-gradient(180deg, rgba(8, 14, 40, .35), rgba(8, 14, 40, .78)), url("/img/hero/village.webp") center 62% / cover no-repeat, #13204a; overflow: hidden; }
.cos-pbg-prev .cos-prev-pic { width: 64px; height: 64px; border-radius: 50%; overflow: hidden; box-shadow: 0 0 0 3px rgba(255, 220, 140, .9); }
.cos-pbg-prev b { font-size: 1.1rem; text-shadow: 0 2px 10px rgba(0, 0, 0, .7); } .cos-pbg-prev small { display: block; opacity: .9; }
.cos-thumb-pbg { display: block; width: 100%; aspect-ratio: 2 / 1; border-radius: 10px; }
`);
fs.writeFileSync(path.join(__dirname, '..', 'public', 'css', 'profile-bg.css'), out.join(''));
console.log(`profile-bg.css: ${PROFILE_BGS.length} พื้นหลัง`);
