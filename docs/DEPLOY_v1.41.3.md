# Deploy v1.41.3 — ภาพสมจริงครบทุกชนิด (จุดพักใจ)

## สรุป
- ภาพ AI ใหม่ 8 ภาพ: ปลานิล ปลาดุก ปลาช่อน แซลมอน + กระป๋อง ขวดพลาสติก กิ่งไม้ ยางรถเก่า → สมุดสะสมเป็นภาพสมจริงครบ 14/14
- สร้างด้วย Pixelcut รุ่น Nano Banana 3 (รุ่นถูก Flux 2 Klein วาดผิดพันธุ์ใน v1.41.2) · ตัดพื้นหลังด้วย Pixelcut remove background · ครอปและย่อเหลือ ≤ 640×400 WebP (23–61 KB)
- **ตรวจทีละภาพก่อนใช้**: ปลานิลลำตัวสูงแบนข้าง ครีบหลังมีก้านแข็ง ลายพาดขวาง · ปลาดุกตัวยาว หนวดรอบปาก ครีบหลัง/ก้นยาว ไม่มีขา · ปลาช่อนตัวกลมยาว ลายบั้ง ครีบหลังยาวไม่มีก้านแข็ง · แซลมอนสีเงิน จุดน้อย มีครีบไขมัน (ต่างจากเทราต์) · ขยะไม่มีโลโก้/ตัวหนังสือ
- ภาพวาด SVG เดิมยังเก็บไว้ (`scripts/calm/fish-art.py`) เป็นภาพสำรอง — สลับได้ที่ `img` ใน `config/calmFish.js`

## ไฟล์ที่เปลี่ยน
- `public/assets/fish/{tilapia,catfish,snakehead,salmon,tin_can,plastic_bottle,stick,old_tire}.webp` (ใหม่)
- `config/calmFish.js` (`img`) · `config/changelog.js` · `package.json` / `package-lock.json` 1.41.3 · `public/index.html` / `public/js/calm.js` (`?v=1.41.3`)

## Migration
- ไม่มี

## ย้อนกลับ
- deploy v1.41.2 กลับ (ภาพวาด SVG) — ไม่มีข้อมูลต้องย้อน
