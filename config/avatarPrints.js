'use strict';
/*
  v1.41.6 ผ้าพิมพ์ลาย (Pattern Collection) — เสื้อทรงเดิมที่มีอยู่แล้ว + ลายผ้าจาก AI
  · ลายผ้าสร้างด้วย AI (Pixelcut · Nano Banana 3) แล้วตรวจทีละลาย: ไม่มีข้อความ/โลโก้/แบรนด์/ตัวการ์ตูนที่มีลิขสิทธิ์ · เหมาะกับเด็ก · ต่อกันได้ไร้รอย
    ไฟล์ลาย: public/assets/avatar3d/prints/<img>.webp (512×512)
  · โมเดล 3 มิติ = ไฟล์ GLB ของชิ้นต้นแบบ (base) — สร้างรายการใน models ตอนโหลดแคตตาล็อก (services/avatar/catalog.js) จึงไม่หายเมื่อสร้าง models.json ใหม่จาก Blender
    และถ้าชิ้นต้นแบบถูกแก้ (GLB เวอร์ชันใหม่) ชิ้นพิมพ์ลายได้ตามไปด้วย
  · recolor = สีใหม่ของส่วนอื่นของชิ้น (ปกคอ/ขอบแขน/เชือก) ให้เข้ากับลาย — กลายเป็นสีตั้งต้นของส่วนนั้น (ผู้เล่นยังเปลี่ยนสีส่วนที่เปลี่ยนได้)
  · runtime (public/js/avatar3d.js applyPrint): ลายลงบน material = print.material ด้วย UV แบบฉายตามทิศของสามเหลี่ยม (ลายไม่ยืด) · ชิ้นใน hide = ซ่อน (ลายนูน/ดอกไม้ 3 มิติของต้นแบบที่จะทับลายใหม่)
  · ไม่แตะชิ้นต้นแบบ/ของที่ขายไปแล้ว — itemId ใหม่ทั้งหมด · ห้ามเปลี่ยน id เมื่อปล่อยแล้ว
  · สีของส่วนที่พิมพ์ลายเปลี่ยนไม่ได้ (ลายมีสีของมันเอง) · ส่วนอื่น (ปกคอ/ขอบ) ยังเปลี่ยนสีได้ถ้าต้นแบบมี
  · ราคา: ตามเกณฑ์ใน scripts/avatar/catalog.js (Uncommon 150–280 · Rare 320–550)
  · collection = ธีมเดิมในร้าน (ทุกธีมต้องแต่งได้ครบชุด เสื้อ/กางเกง/รองเท้า/เครื่องประดับ — จึงไม่แยกคอลเลกชันที่มีแต่เสื้อ)
*/
const PRINTS = [
  { id: 'top_print_hibiscus', collection: 'summer', base: 'top_hawaiian_shirt', name: 'Hibiscus Aloha Shirt', nameTh: 'เสื้อฮาวายลายดอกชบา', rarity: 'uncommon', price: 260,
    print: { material: 'MAT_Hawaii', img: 'hibiscus.webp', tiles: 1.7, hide: ['MAT_Hawaii_Leaf', 'MAT_Hawaii_Flower'] }, svg: { base: '#0f5a55', trim: '#0b4743' } },
  { id: 'top_print_phakhaoma', collection: 'everyday', base: 'top_oxford_shirt', name: 'Pha Khao Ma Check Shirt', nameTh: 'เสื้อเชิ้ตลายผ้าขาวม้า', rarity: 'uncommon', price: 240,
    print: { material: 'MAT_Oxford', img: 'phakhaoma.webp', tiles: 1.9, recolor: { MAT_Oxford_Button: '#f4efe4' } }, svg: { base: '#c9353a', trim: '#2f5d45' } },
  { id: 'top_print_tiedye', collection: 'summer', base: 'top_tee_blue', name: 'Pastel Tie-Dye Tee', nameTh: 'เสื้อยืดมัดย้อมพาสเทล', rarity: 'uncommon', price: 200,
    print: { material: 'MAT_Tee', img: 'tiedye.webp', tiles: 1.2, recolor: { MAT_Tee_Rib: '#d9cdf0' } }, svg: { base: '#d8c8ee', trim: '#b7e3d2' } },
  { id: 'top_print_fireworks', collection: 'winter', base: 'top_hoodie_gray', name: 'New Year Fireworks Hoodie', nameTh: 'ฮู้ดดี้ลายพลุปีใหม่', rarity: 'rare', price: 380,
    print: { material: 'MAT_Hoodie', img: 'fireworks.webp', tiles: 1.3, recolor: { MAT_Hoodie_Rib: '#1b2147', MAT_Hoodie_String: '#e8c45a' } }, svg: { base: '#141a3c', trim: '#0d122b' } },
  { id: 'top_print_paws', collection: 'street', base: 'top_oversize_graphic', name: 'Cat Paw Oversized Tee', nameTh: 'เสื้อโอเวอร์ไซซ์ลายรอยเท้าแมว', rarity: 'uncommon', price: 220,
    print: { material: 'MAT_Oversize', img: 'paws.webp', tiles: 1.5, hide: ['MAT_Oversize_Ink', 'MAT_Oversize_Ink2'] }, svg: { base: '#f6efe2', trim: '#e4d6bf' } },
  // v1.42.0 ปีใหม่ 2570 (ลายผ้า AI ตรวจแล้ว: ไม่มีตัวอักษร/โลโก้ · ต่อกันไร้รอย) — ขายถาวร · แนะนำในแถบ "ปีใหม่" ของร้านช่วงกิจกรรม
  { id: 'top_print_lantern', collection: 'winter', base: 'top_tee_blue', name: 'Lucky Lantern Tee', nameTh: 'เสื้อยืดลายโคมนำโชค', rarity: 'uncommon', price: 220,
    print: { material: 'MAT_Tee', img: 'lantern.webp', tiles: 0.85, recolor: { MAT_Tee_Rib: '#e8c45a' } }, svg: { base: '#8f1d1d', trim: '#e8c45a' } },
  { id: 'top_print_confetti', collection: 'street', base: 'top_oversize_graphic', name: 'Confetti Party Tee', nameTh: 'เสื้อโอเวอร์ไซซ์ลายคอนเฟตตี', rarity: 'uncommon', price: 240,
    print: { material: 'MAT_Oversize', img: 'confetti.webp', tiles: 1.0, hide: ['MAT_Oversize_Ink', 'MAT_Oversize_Ink2'] }, svg: { base: '#141a33', trim: '#0d1226' } },
];
const PRINT_BY_ID = Object.fromEntries(PRINTS.map((p) => [p.id, p]));
const IMG_DIR = '/assets/avatar3d/prints/';
const THUMB_DIR = '/assets/avatar3d/thumbs/';
module.exports = { PRINTS, PRINT_BY_ID, IMG_DIR, THUMB_DIR };
