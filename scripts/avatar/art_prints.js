/*
  v1.41.7 Pattern Collection — ภาพ 2D (ใช้ตอนเครื่องไม่รองรับ 3D)
  ใช้ภาพ 2D ของเสื้อต้นแบบ แล้วเติม "ลายผ้า" แทนสีหลักของผ้า (ภาพลายขนาดเล็ก 96px ฝังในไฟล์ SVG — ไฟล์ SVG ที่เปิดผ่าน <img> โหลดภาพภายนอกไม่ได้)
  ลายผ้าเดียวกับโมเดล 3D (public/assets/avatar3d/prints/*.webp) — ย่อจากไฟล์ต้นฉบับใน scripts/avatar/prints_2d/
*/
const fs = require('fs');
const path = require('path');
const P = require('../../config/avatarPrints');
// สีหลักของผ้าในภาพ 2D ของต้นแบบ (ดูจาก art.js) → แทนด้วยลาย
const MAIN = {
  top_hawaiian_shirt: ['#1aa59a', '#18938a'], top_oxford_shirt: ['#cfe0f5', '#e2edfa', '#b9cfe9'], top_tee_blue: ['#4f7fe0'],
  top_hoodie_gray: ['#8d96a8', '#7d869a'], top_oversize_graphic: ['#f1ece2'],
};
module.exports = (A) => {
  for (const p of P.PRINTS) {
    const baseKey = p.base.replace(/^top_/, '');
    const key = p.id.replace(/^top_/, '');
    const file = path.join(__dirname, 'prints_2d', p.print.img);
    A.TOPS[key] = () => {
      const b64 = fs.readFileSync(file).toString('base64');
      const pid = `pt_${key}`;
      let svg = A.TOPS[baseKey]();
      for (const c of MAIN[p.base] || []) svg = svg.split(c).join(`url(#${pid})`).split(c.toUpperCase()).join(`url(#${pid})`);
      const defs = `<defs><pattern id="${pid}" patternUnits="userSpaceOnUse" width="44" height="44"><rect width="44" height="44" fill="${p.svg.base}"/><image href="data:image/webp;base64,${b64}" width="44" height="44"/></pattern></defs>`;
      return defs + svg;
    };
  }
};
