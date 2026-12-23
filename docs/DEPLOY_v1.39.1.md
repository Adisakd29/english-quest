# Deploy v1.39.1 — เล่นโหมดไหนก็ได้เติมไฟ + เอฟเฟกต์ตัวละครมีชีวิตชีวา (Living FX)

## ส่วนที่ 2 (19 ธ.ค.): เล่นโหมดไหนก็ได้ เติมไฟ Streak
- กติกาใหม่: วัน Streak นับเมื่อ **เล่นจบอย่างน้อย 1 รอบในโหมดใดก็ได้** หรือ **ตอบครบ 20 ข้อ** (เดิมนับแค่ตอบ 20 ข้อ)
- `services/streakPlay.js` (ใหม่): อ่านวันที่เล่นจบรอบจากตารางผลการเล่นที่เซิร์ฟเวอร์บันทึกอยู่แล้ว 22 แหล่ง
  (คำศัพท์ · วลี · C2 · แกรมม่า · ฝึกเขียน · ฝึกพูด · อ่านเรื่องสั้น · Work · ศัพท์เทศกาล · Word Atlas · IPA · TOEIC · TCAS · Endless · Picture Quest · Crossword · Word Tiles · World Raid · Ranked · บอสบทเรียน · วัดระดับ · กิจกรรมคริสต์มาส)
  · ไม่นับ: รอบที่ยังเล่นอยู่ · กดเริ่มแล้วออก/ไม่ได้ตอบ · รอบที่ระบบปิดเองเพราะเริ่มรอบใหม่ · เกมที่ยกเลิก · ส่งข้อสอบว่าง · Ranked ที่ตัวเองยอมแพ้/หลุด
- ห้องแข่งคำศัพท์ (`rooms.js`) และแบบทดสอบแกรมม่าแบบเดิม (`routes/grammar.js`) ไม่มีประวัติรายผู้เล่น → บันทึกวันเล่นลงตารางใหม่ `streak_play_marks` (ต้องตอบอย่างน้อย 1 ข้อ)
- `services/streak.js`: sync รวมวันที่เล่นจบรอบ · `GET /api/streak` เพิ่ม `progress.played` (โหมดที่เล่นจบวันนี้) · **ไม่มี API ให้หน้าเว็บส่ง "เล่นแล้ว" เอง**
- `public/js/streak.js` + `public/css/streak.css`: ข้อความ/กติกาใหม่ · ปุ่ม "ไปเล่นเกม" · ออกจากหน้าเกมแล้วดึงสถานะใหม่ (เว้น 15 วิ) · ไฟเพิ่งติด → แจ้ง "เติมไฟแล้ว!" + ชิปเรือง (ปิดเมื่อลดการเคลื่อนไหว)
- **ไม่เปลี่ยน:** Coin เป้าหมายรายวัน/รายสัปดาห์ยังนับจากคำตอบ 20 ข้อเหมือนเดิม (เศรษฐกิจ Coin ไม่เปลี่ยน) · Milestone/Freeze เดิม · ไม่ลบหรือแก้ streak_days เดิม
- **Migration:** `109_streak_play_marks.sql` (สร้างตารางใหม่อย่างเดียว · รันอัตโนมัติตอนเริ่มเซิร์ฟเวอร์) · ย้อน: `109_streak_play_marks_down.sql`
- ทดสอบ: `test/streak-play.test.js` · เพิ่มใน `test/battle.test.js`, `test/phase0.test.js` · E2E `test/e2e/streak_play_e2e.py`
- หมายเหตุ: วันที่ผ่านไปแล้วจะถูกนับย้อนเฉพาะช่วงที่ sync ครอบ (เมื่อวาน–วันนี้ ของผู้เล่นที่เปิดแอปเป็นประจำ) — ไม่ได้คำนวณ Streak ย้อนหลังทั้งประวัติ

## ส่วนที่ 1 (18 ธ.ค.): เอฟเฟกต์ตัวละครมีชีวิตชีวา

## สิ่งที่เปลี่ยน
- `public/js/avatar3d.js`: อนุภาค GPU + แสงฟุ้งให้เอฟเฟกต์ทั้ง 10 ชิ้น · ม่านออโรร่าโปร่งใสพลิ้ว · การเคลื่อนไหวเพิ่ม 6 ชิ้น · กรอบ snapshot `'catalog'` · test hook `_fxp()` / `_fxSeek()`
- `public/vendor/eq-three.min.js` (สร้างใหม่จาก `scripts/avatar3d/three-entry.js` · 598 → 601 KB ก่อน gzip) · import `?v=0.169.0-6` (ล้างแคชเบราว์เซอร์)
- ภาพย่อเอฟเฟกต์ 10 ไฟล์ `public/assets/avatar3d/thumbs/FX_*.webp` + `?v=` ใน `data/avatar/models.json` (เปลี่ยนเฉพาะ 10 บรรทัด thumbnailUrl)
- ใหม่: `scripts/avatar3d/fx_thumbs.py` · `test/avatar-fx-particles.test.js` · `test/e2e/avatar_fx_e2e.py`
- `config/changelog.js` (entry `2026-12-18-v1.39.1-living-fx`) · `docs/AVATAR_3D.md` §10 · version 1.39.1

## ไม่เปลี่ยน (ส่วนที่ 1)
- ส่วนเอฟเฟกต์ไม่แตะฐานข้อมูล · ราคา/id/ความเป็นเจ้าของสินค้าเดิมทุกชิ้นคงเดิม · ไฟล์ GLB ไม่เปลี่ยน

## ขั้นตอน
1. อัปโหลดไฟล์ทั้งหมด → `npm ci --omit=dev` → รีสตาร์ต (migration 109 รันเองตอนเริ่ม — สร้างตารางใหม่ ไม่แตะข้อมูลเดิม)
2. ตรวจ Streak: บัญชีทดสอบเล่น "ทายศัพท์ไม่รู้จบ" จนจบรอบ → กลับหน้าแรก ไฟติด + แจ้ง "เติมไฟแล้ว!"
3. ตรวจ: ร้าน → เอฟเฟกต์ → ลองสวม เห็นอนุภาคเคลื่อนไหว · เปิด "ลดการเคลื่อนไหว" ในเครื่องแล้วต้องหยุดนิ่ง

## ย้อนกลับ
- นำ `public/js/avatar3d.js`, `public/vendor/eq-three.min.js`, `data/avatar/models.json`, `public/assets/avatar3d/thumbs/FX_*.webp` ของ v1.39.0 กลับ แล้วรีสตาร์ต (ไม่มีข้อมูลผู้ใช้ให้ย้อน)
- Streak: นำ `services/streak.js`, `rooms.js`, `routes/grammar.js`, `public/js/streak.js`, `public/css/streak.css` ของ v1.39.0 กลับ (ลบ `services/streakPlay.js`) · ตาราง `streak_play_marks` เก็บไว้ได้ (ไม่มีผล) หรือรัน `109_streak_play_marks_down.sql`
  วัน Streak ที่นับไปแล้ว (streak_days) คงอยู่ ไม่ทำให้ Streak ของผู้เล่นหาย
