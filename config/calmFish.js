'use strict';
/*
  v1.41.0 จุดพักใจ — ปลาที่ตกได้ (ชื่ออังกฤษ = ได้ศัพท์ไปด้วย · ไทยกำกับ) · ไม่มีการซื้อขาย ไม่ให้ Coin
  img = ภาพใน public/assets/fish/<id>.webp — ภาพสร้างด้วย AI (Pixelcut · Nano Banana 3 ทั้ง 14 ภาพตั้งแต่ v1.41.4) ครบทุกชนิด · ตรวจทีละภาพว่าตรงลักษณะพันธุ์จริงก่อนใช้ · .svg เดิม (scripts/calm/fish-art.py) เก็บไว้เป็นภาพสำรอง
  about/example = ข้อมูลสั้น + ประโยคตัวอย่าง (เปิดในสมุดสะสมเมื่อตกได้) · ภาพ public/assets/fish/<id>.svg (scripts/calm/fish-art.py)
  weight = โอกาส (สัมพัทธ์) · exp = โบนัส EXP ใจสงบ (เลเวลจุดพักใจ แยกจากเลเวลหลัก)
  id ห้ามเปลี่ยนเมื่อปล่อยแล้ว (บันทึกใน calm_fish)
*/
const FISH = [
  { id: 'tilapia', en: 'Tilapia', th: 'ปลานิล', rarity: 'common', weight: 24, exp: 20, color: '#8FA6B8',
    about: 'ปลาน้ำจืดที่เลี้ยงกันมากในไทย ลำตัวแบนข้าง มีลายพาดขวางจาง ๆ และครีบหลังยาว', example: 'We grilled a tilapia for dinner.', img: 'tilapia.webp', minRod: 1 },
  { id: 'carp', en: 'Carp', th: 'ปลาไน', rarity: 'common', weight: 22, exp: 20, color: '#C9A15B',
    about: 'ปลาน้ำจืดเกล็ดใหญ่ มีหนวดสั้นที่มุมปากไว้ช่วยหาอาหารตามพื้นน้ำ', example: 'A big carp swam under the bridge.', img: 'carp.webp', minRod: 1 },
  { id: 'catfish', en: 'Catfish', th: 'ปลาดุก', rarity: 'common', weight: 18, exp: 25, color: '#6E6A5E',
    about: 'ไม่มีเกล็ด มีหนวดยาวรอบปากคล้ายหนวดแมว จึงได้ชื่อว่า catfish', example: 'The catfish hides in the mud.', img: 'catfish.webp', minRod: 1 },
  { id: 'snakehead', en: 'Snakehead', th: 'ปลาช่อน', rarity: 'uncommon', weight: 10, exp: 45, color: '#5D6B4E',
    about: 'หัวแบนคล้ายหัวงู ขึ้นมาฮุบอากาศที่ผิวน้ำได้ จึงอยู่ในน้ำที่มีออกซิเจนน้อยได้', example: 'A snakehead came up for air.', img: 'snakehead.webp', minRod: 1 },
  { id: 'goldfish', en: 'Goldfish', th: 'ปลาทอง', rarity: 'uncommon', weight: 8, exp: 45, color: '#F29A38',
    about: 'ปลาสวยงามที่คนจีนเลี้ยงกันมาตั้งแต่สมัยโบราณ บางสายพันธุ์มีหางพลิ้วหลายแฉก', example: 'My goldfish has a long, flowing tail.', img: 'goldfish.webp', minRod: 1 },
  { id: 'trout', en: 'Trout', th: 'ปลาเทราต์', rarity: 'rare', weight: 4, exp: 90, color: '#B7A0C6',
    about: 'ปลาเทราต์สายรุ้งมีแถบสีชมพูพาดข้างลำตัวและจุดดำเล็ก ๆ ชอบน้ำเย็นและใส', example: 'They caught a trout in the cold river.', img: 'trout.webp', minRod: 2 },
  { id: 'salmon', en: 'Salmon', th: 'ปลาแซลมอน', rarity: 'rare', weight: 3, exp: 90, color: '#F08A6C',
    about: 'เกิดในแม่น้ำ ไปโตในทะเล แล้วว่ายทวนน้ำกลับมาวางไข่ที่แม่น้ำบ้านเกิด', example: 'Salmon swim upstream every year.', img: 'salmon.webp', minRod: 2 },
  { id: 'koi', en: 'Koi', th: 'ปลาคาร์ป (โค่ย)', rarity: 'epic', weight: 1.5, exp: 160, color: '#F4F1EA',
    about: 'ปลาคาร์ปสีสวยที่ถูกพัฒนาสายพันธุ์ในญี่ปุ่น ลายขาวแต้มแดงแบบนี้เรียกว่า Kohaku', example: 'The koi in the pond are white and red.', img: 'koi.webp', minRod: 3 },
  { id: 'golden_koi', en: 'Golden Koi', th: 'ปลาโค่ยทองคำ', rarity: 'legendary', weight: 0.4, exp: 400, color: '#FFD34D',
    about: 'ปลาโค่ยสีทองเมทัลลิกทั้งตัว เป็นสายพันธุ์ที่หาได้ยากในบ่อ', example: 'Look! A golden koi is shining in the water.', img: 'golden_koi.webp', minRod: 4 },
  { id: 'old_boot', en: 'Old Boot', th: 'รองเท้าเก่า', rarity: 'junk', weight: 30, exp: 5, color: '#7A5A3C',
    about: 'ไม่ใช่ปลา แต่เป็นขยะในแหล่งน้ำ — ช่วยกันไม่ทิ้งขยะลงแม่น้ำนะ', example: 'Someone threw an old boot into the lake.', img: 'old_boot.webp', minRod: 1 },
  // v1.41.4 (แพตช์เดิม) สัตว์น้ำอื่น ๆ — ต้องใช้เบ็ดที่ดีขึ้น (ร้านเบ็ด) · สัตว์คุ้มครอง/ใกล้สูญพันธุ์: ในเกม "บันทึกแล้วปล่อยคืน"
  { id: 'crab', en: 'Crab', th: 'ปูนา', rarity: 'uncommon', weight: 6, exp: 45, color: '#7A6A3A', img: 'crab.webp', minRod: 2,
    about: 'ปูน้ำจืดที่อยู่ตามนาข้าวและลำธาร เดินด้านข้างด้วยขา 8 ขา มีก้ามใหญ่ 2 ข้างไว้หยิบอาหาร', example: 'A crab walks sideways.' },
  { id: 'prawn', en: 'Giant Prawn', th: 'กุ้งก้ามกราม', rarity: 'rare', weight: 4, exp: 90, color: '#5E86B8', img: 'prawn.webp', minRod: 2,
    about: 'กุ้งน้ำจืดตัวใหญ่ ตัวผู้มีก้ามยาวสีฟ้า อาศัยในแม่น้ำ แต่ไปวางไข่ช่วงน้ำกร่อยใกล้ทะเล', example: 'The giant prawn has long blue claws.' },
  { id: 'eel', en: 'Swamp Eel', th: 'ปลาไหลนา', rarity: 'rare', weight: 3, exp: 110, color: '#6B5A3A', img: 'eel.webp', minRod: 3,
    about: 'ตัวยาวคล้ายงูแต่เป็นปลา ไม่มีครีบอก ขุดรูอยู่ในโคลน และหายใจด้วยปากได้เมื่อน้ำแห้ง', example: 'The eel is long and slippery.' },
  { id: 'arowana', en: 'Arowana', th: 'ปลาอะโรวาน่า', rarity: 'epic', weight: 1.2, exp: 180, color: '#D98A3A', img: 'arowana.webp', minRod: 3,
    about: 'ปลาโบราณเกล็ดใหญ่เป็นเงา ปากเชิดขึ้นไว้งับแมลงเหนือน้ำ ในธรรมชาติใกล้สูญพันธุ์ — ในเกมบันทึกแล้วปล่อยคืน', example: 'An arowana can jump out of the water.' },
  { id: 'giant_catfish', en: 'Giant Catfish', th: 'ปลาบึก', rarity: 'legendary', weight: 0.3, exp: 450, color: '#7D858F', img: 'giant_catfish.webp', minRod: 4,
    about: 'ปลาน้ำจืดตัวใหญ่ที่สุดชนิดหนึ่งของโลก พบในแม่น้ำโขง ยาวได้เกือบ 3 เมตร ใกล้สูญพันธุ์ — ในเกมบันทึกแล้วปล่อยคืน', example: 'The giant catfish lives in the Mekong River.' },
  // v1.41.2 ขยะในทะเลสาบ (ตกได้บ่อยกว่าปลา ≈ 58%) — เก็บขยะออกจากน้ำ = ได้ EXP เล็กน้อย + ศัพท์ · ไม่นับในกระดานนักตกปลา
  { id: 'tin_can', en: 'Tin Can', th: 'กระป๋อง', rarity: 'junk', weight: 30, exp: 5, color: '#9AA3AD', img: 'tin_can.webp',
    about: 'ขยะที่ลงไปในแหล่งน้ำ ทำให้สัตว์น้ำบาดเจ็บได้ — กระป๋องอะลูมิเนียมนำไปรีไซเคิลได้', example: 'Please put the tin can in the recycling bin.', minRod: 1 },
  { id: 'plastic_bottle', en: 'Plastic Bottle', th: 'ขวดพลาสติก', rarity: 'junk', weight: 30, exp: 5, color: '#8EC9E8', img: 'plastic_bottle.webp',
    about: 'พลาสติกย่อยสลายช้ามากและแตกเป็นชิ้นเล็ก ๆ ปนในน้ำ — พกขวดน้ำของตัวเองช่วยลดขยะได้', example: 'I found a plastic bottle in the river.', minRod: 1 },
  { id: 'stick', en: 'Stick', th: 'กิ่งไม้', rarity: 'junk', weight: 25, exp: 5, color: '#8A6A44', img: 'stick.webp',
    about: 'กิ่งไม้ที่หักตกลงน้ำ ไม่ใช่ขยะจากคน แต่ก็เกี่ยวเบ็ดขึ้นมาได้บ่อย ๆ', example: 'The dog is playing with a stick.', minRod: 1 },
  { id: 'old_tire', en: 'Old Tire', th: 'ยางรถเก่า', rarity: 'junk', weight: 15, exp: 8, color: '#3A3A3E', img: 'old_tire.webp',
    about: 'ยางรถเก่าที่ถูกทิ้งลงน้ำ เป็นแหล่งเพาะยุงได้ — ควรส่งร้านหรือจุดรับทิ้งให้ถูกที่', example: 'There is an old tire at the bottom of the lake.', minRod: 1 },
];
const BY_ID = Object.fromEntries(FISH.map((f) => [f.id, f]));
/** สุ่มของที่ติดเบ็ด · rod = ระดับเบ็ดที่ใช้ (1–4) → สุ่มเฉพาะชนิดที่เบ็ดนี้ตกได้ (minRod ≤ rod) */
function pick(rand = Math.random, rod = 1) {
  const pool = FISH.filter((f) => (f.minRod || 1) <= rod);
  const total = pool.reduce((a, f) => a + f.weight, 0);
  let r = rand() * total;
  for (const f of pool) { r -= f.weight; if (r < 0) return f; }
  return pool[0];
}
/** ร้านเบ็ด — ซื้อด้วย Coin ครั้งเดียวใช้ได้ถาวร (ไม่มีเงินจริง) · id ห้ามเปลี่ยนเมื่อปล่อยแล้ว (บันทึกใน calm_rods) */
const RODS = [
  { id: 'bamboo', tier: 1, en: 'Bamboo Rod', th: 'เบ็ดไม้ไผ่', price: 0, color: '#B08A52', img: 'rod_bamboo.webp' },
  { id: 'fiberglass', tier: 2, en: 'Fiberglass Rod', th: 'เบ็ดไฟเบอร์กลาส', price: 400, color: '#E8EEF6', img: 'rod_fiberglass.webp' },
  { id: 'carbon', tier: 3, en: 'Carbon Rod', th: 'เบ็ดคาร์บอน', price: 1200, color: '#2B2E35', img: 'rod_carbon.webp' },
  { id: 'golden', tier: 4, en: 'Golden Rod', th: 'เบ็ดทองคำ', price: 3000, color: '#E8B83A', img: 'rod_golden.webp' },
];
const ROD_BY_ID = Object.fromEntries(RODS.map((r) => [r.id, r]));
const JUNK_IDS = FISH.filter((f) => f.rarity === 'junk').map((f) => f.id);
const BIG = new Set(['rare', 'epic', 'legendary']);   // ปลาตัวใหญ่ = โจทย์ยาก (เติมคำ/จับคู่)
module.exports = { FISH, BY_ID, JUNK_IDS, BIG, RODS, ROD_BY_ID, pick };
