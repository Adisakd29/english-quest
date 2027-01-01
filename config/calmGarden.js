'use strict';
/*
  v1.41.5 (แพตช์เดิม) จุดพักใจ — แปลงผัก + ร้านเมล็ดพืช
  · แปลงผักส่วนตัว 6 แปลงต่อคน (บันทึกในฐานข้อมูล calm_garden — ออกจากห้อง/ปิดแอปแล้วกลับมา ต้นไม้ยังอยู่)
  · รดน้ำ 1 ครั้ง = ตอบโจทย์ภาษาอังกฤษ 1 ข้อ (หลายแบบ) · ถูก = ต้นไม้โต 1 ขั้น แล้วต้องรอ cdSec ก่อนรดครั้งต่อไป · ผิด = รอ wrongSec แล้วลองใหม่
  · รดครบ waters ครั้ง = เก็บเกี่ยวได้ → EXP จุดพักใจ (harvestExp) + บันทึกในสมุดสะสมผัก · ไม่ให้ Coin (ไม่เป็นช่องปั๊ม Coin)
  · ตอบถูกทุกครั้งได้ EXP เลเวลหลักตามระดับคำ (เหมือนตกปลา · reason calm_garden) + EXP จุดพักใจเล็กน้อย (waterExp)
  · v1.41.6 (แพตช์เดิม) เมล็ด "ซื้อครั้งเดียว ปลูกได้ไม่จำกัด" (เหมือนเบ็ด) · ราคาจากเซิร์ฟเวอร์เท่านั้น · price 0 = ฟรีตั้งแต่แรก
    ราคาครั้งเดียว = 10 เท่าของราคาต่อเมล็ดเดิม (เทียบเบ็ด 400/1,200/3,000) · ใครเคยซื้อแบบต่อเมล็ดแล้ว = ได้ชนิดนั้นถาวร (calm_seeds.count > 0)
  · plantH = ความสูงของต้น (หน่วยฉาก 3 มิติ) สำหรับภาพต้นจริง plant_<id>_young/ripe.webp
  · tier 1–4 = ความยากของโจทย์ (ชุดเดียวกับระดับเบ็ด CFG.rodHard: โจทย์ยากบ่อยขึ้น · เวลาสั้นลง · คำสูงกว่าระดับตัวเองได้ · EXP โบนัส)
  id ห้ามเปลี่ยนเมื่อปล่อยแล้ว (บันทึกใน calm_seeds / calm_garden / calm_crops)
  about/example = ข้อมูลสั้นและประโยคตัวอย่าง (เขียนเอง ตรวจความถูกต้องแล้ว) เปิดในสมุดสะสมผักเมื่อเก็บเกี่ยวครั้งแรก
  color/leaf = สีผล/ใบที่ใช้วาดต้นไม้ในฉาก 3 มิติ (วาดด้วยโค้ด) · img = ภาพผักสมจริงใน public/assets/fish/ (สร้างด้วย AI Pixelcut · Nano Banana 3 · ตรวจแล้วว่าเป็นผักชนิดนั้นจริง · ตัดพื้นหลังขาวออก) ใช้ในร้าน/แผง/สมุดสะสม
*/
const SEEDS = [
  { id: 'morning_glory', img: 'crop_morning_glory.webp', plantH: 0.55, en: 'Morning Glory', th: 'ผักบุ้ง', price: 0, waters: 2, cdSec: 20, harvestExp: 12, waterExp: 2, tier: 1, shape: 'leafy', color: '#6FBF5A', leaf: '#4E9E43',
    about: 'ผักใบเขียวที่โตเร็วมาก ลำต้นกลวง ขึ้นได้ทั้งในดินชื้นและในน้ำ นิยมนำไปผัดไฟแดง', example: 'My mom stir-fries morning glory with garlic.' },
  { id: 'lettuce', img: 'crop_lettuce.webp', plantH: 0.42, en: 'Lettuce', th: 'ผักกาดหอม', price: 100, waters: 3, cdSec: 30, harvestExp: 30, waterExp: 3, tier: 1, shape: 'leafy', color: '#9ED46A', leaf: '#7BBF4E',
    about: 'ผักใบอ่อนกรอบ กินสดได้ ใช้ทำสลัดและห่อแหนม ชอบอากาศไม่ร้อนจัด', example: 'I put some lettuce in my sandwich.' },
  { id: 'carrot', img: 'crop_carrot.webp', plantH: 0.55, en: 'Carrot', th: 'แครอท', price: 200, waters: 3, cdSec: 45, harvestExp: 45, waterExp: 4, tier: 2, shape: 'root', color: '#F08A2E', leaf: '#4E9E43',
    about: 'ส่วนที่เรากินคือรากสีส้มที่อยู่ใต้ดิน มีสารเบต้าแคโรทีนที่ร่างกายนำไปสร้างวิตามินเอ', example: 'Rabbits like to eat carrots.' },
  { id: 'tomato', img: 'crop_tomato.webp', plantH: 0.85, en: 'Tomato', th: 'มะเขือเทศ', price: 300, waters: 4, cdSec: 45, harvestExp: 65, waterExp: 5, tier: 2, shape: 'fruit', color: '#E2483D', leaf: '#3F8A3A',
    about: 'ในทางพฤกษศาสตร์มะเขือเทศเป็นผลไม้ เพราะเป็นส่วนที่เจริญมาจากดอกและมีเมล็ดอยู่ข้างใน', example: 'We need two tomatoes for the salad.' },
  { id: 'chili', img: 'crop_chili.webp', plantH: 0.75, en: 'Chili', th: 'พริก', price: 400, waters: 4, cdSec: 60, harvestExp: 80, waterExp: 6, tier: 3, shape: 'fruit', color: '#C8202A', leaf: '#3F8A3A',
    about: 'ความเผ็ดมาจากสารแคปไซซินที่อยู่มากในไส้และเมล็ด ผลมักเปลี่ยนจากสีเขียวเป็นสีแดงเมื่อสุก', example: 'This soup is too hot because of the chili.' },
  { id: 'corn', img: 'crop_corn.webp', plantH: 1.6, en: 'Corn', th: 'ข้าวโพด', price: 450, waters: 4, cdSec: 60, harvestExp: 90, waterExp: 6, tier: 3, shape: 'tall', color: '#F2C641', leaf: '#5FA046',
    about: 'ต้นสูงคล้ายหญ้ายักษ์ ฝักหนึ่งมีเมล็ดเรียงกันเป็นแถว และมีไหมข้าวโพดยื่นออกมาที่ปลายฝัก', example: 'We ate grilled corn at the night market.' },
  { id: 'pumpkin', img: 'crop_pumpkin.webp', plantH: 0.75, en: 'Pumpkin', th: 'ฟักทอง', price: 800, waters: 5, cdSec: 90, harvestExp: 160, waterExp: 8, tier: 4, shape: 'big', color: '#E98A2B', leaf: '#4E8F3A',
    about: 'เป็นพืชเถาเลื้อยไปตามพื้น ผลใหญ่และเปลือกแข็ง เก็บไว้ได้นานหลายเดือนถ้าไม่ถูกแดดถูกฝน', example: 'She made pumpkin soup for dinner.' },
  { id: 'strawberry', img: 'crop_strawberry.webp', plantH: 0.42, en: 'Strawberry', th: 'สตรอว์เบอร์รี', price: 1200, waters: 5, cdSec: 90, harvestExp: 220, waterExp: 10, tier: 4, shape: 'berry', color: '#E8324A', leaf: '#3F8A3A',
    about: 'เมล็ดเล็ก ๆ อยู่ที่ผิวด้านนอกของผล ชอบอากาศเย็น ในไทยปลูกมากบนดอยทางภาคเหนือ', example: 'I would like a strawberry milkshake, please.' },
];
const SEED_BY_ID = Object.fromEntries(SEEDS.map((s) => [s.id, s]));
const PLOTS = 6;
const WRONG_SEC = 8;          // ตอบผิด/หมดเวลา → รอแล้วรดใหม่ได้
module.exports = { SEEDS, SEED_BY_ID, PLOTS, WRONG_SEC };
