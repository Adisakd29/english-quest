# Deploy v1.37.1 — เหรียญ Season 2 ลายใหม่ · Wild Trail 8 จาก 9 จุด

## สิ่งที่เปลี่ยน
- `public/js/ranked.js` `seasonMedal()` — เหรียญประจำ Season 2 เป็น SVG วาดเอง (ไม่มีไฟล์รูปใหม่ · ไม่ใช้ emoji)
  - วงทอง 2 ชั้นใช้สีประจำ League (`config/leagues.js colors`) · ตรา League ตรงกลาง · ช่อใบไม้ซ้าย–ขวา 1–5 ใบตามลำดับ League · ริบบิ้น S2
  - มี `aria-label` (เช่น "เหรียญ เหยี่ยวพายุ · Season 2 Across the Wild") · แสดงในรางวัลแรงค์ / หน้าสรุปซีซัน
  - เหรียญซีซันอื่น (S1) ยังเป็นตรา League + ป้ายซีซันแบบเดิม
- `config/rankedTrail.js` `frameAt: 8` · `services/ranked/trail.js` — รับครบ 8 จาก 9 จุดได้กรอบ Trailblazer S2 (จุดเล่นทีม 2v2 ต้องมีเพื่อนออนไลน์ จึงไม่บังคับ)
  - ยังไม่มีผู้เล่นรับกรอบนี้ (Season 2 ยังไม่เริ่ม) — ไม่ต้องย้ายข้อมูล

## Migration
- ไม่มี

## ขั้นตอน
- สำรองฐานข้อมูล → วางไฟล์ → รีสตาร์ต
