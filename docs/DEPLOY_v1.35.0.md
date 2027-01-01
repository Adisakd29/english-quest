# Deploy v1.35.0 — Christmas Collection 2569 (Coin Shop)

## สิ่งที่เปลี่ยน
- สินค้า 24 ชิ้นในร้าน Coin เดิม (collection `xmas2569`): อวาตาร์ 19 ชิ้น (2D + 3D) · กรอบโปรไฟล์ 2 · พื้นหลังโปรไฟล์ 2 · ฉายา 1
- ช่วงขาย: `app_settings` key `xmas2569_shop` (ค่าเริ่ม `{"end":"2026-12-31T23:59:59+07:00"}`) — แอดมินปรับได้ที่หน้าแอดมิน → "ร้าน Coin — ช่วงขาย Christmas Collection 2569" (บันทึก `audit_logs` action `season_sale_window`)
- ฉายาจากร้าน: คอลัมน์ใหม่ `users.shop_title` (ของตกแต่งชนิด `title` เก็บความเป็นเจ้าของใน `user_cosmetics` เหมือนกรอบ)
- เปลี่ยนชื่อที่แสดงภาษาไทยเป็น พ.ศ.: ธีม "ฮาโลวีน 2569" / "คริสต์มาส 2569" ฯลฯ (id ภายในเดิมทั้งหมด)

## Migration
- `migrations/101_xmas2569_shop.sql` — เพิ่มอย่างเดียว (ADD COLUMN IF NOT EXISTS + INSERT ... ON CONFLICT DO NOTHING) · รันอัตโนมัติตอนเซิร์ฟเวอร์เริ่ม
- ไอเทมอวาตาร์ sync จาก `data/avatar/catalog.json` เข้า `avatar_items` ตามปกติ · โมเดล 3D จาก `data/avatar/models.json`
- ไม่ลบ/ไม่แก้ข้อมูลผู้ใช้ใด ๆ · ไม่ต้อง reset database

## ขั้นตอน
1. สำรองฐานข้อมูล (`pg_dump`)
2. วางไฟล์ใหม่ → `npm ci --omit=dev` (ไม่มี dependency ใหม่) → รีสตาร์ต
3. ตรวจ log: `[migrate] ✓ 101_xmas2569_shop.sql`
4. เปิด #/shop → เห็นแบนเนอร์ Christmas Collection 2569 → กดแล้วเห็น 19 + 5 ชิ้น

## ย้อนกลับ
- โค้ด: วางเวอร์ชัน 1.34.0 กลับ (คอลัมน์ `shop_title` ที่เหลืออยู่ไม่กระทบเวอร์ชันเก่า)
- ถ้าต้องถอด schema จริง: `migrations/101_xmas2569_shop_down.sql` (ไม่ลบของที่ผู้ใช้ซื้อและประวัติ Coin)
- ปิดการขายโดยไม่ย้อนโค้ด: ตั้งวันสิ้นสุดเป็นเวลาที่ผ่านมาแล้วในหน้าแอดมิน

## สร้าง asset ใหม่ (ถ้าแก้แบบ)
- 2D: `node scripts/avatar/build-assets.js` (art_xc69.js)
- 3D: `scripts/avatar3d/blender/build_avatar3d.py <out> <ASSET,...>` → `node scripts/avatar3d/optimize.mjs <out> --merge` (items_xc69.py)
- กรอบ: `node scripts/build-frames.js` · พื้นหลัง: `python3 scripts/profile-bgs/build.py pb_xc69_village pb_xc69_cozy && node scripts/build-profile-bgs.js`
- แบนเนอร์: `python3 scripts/shop-banners/build_xmas2569.py`
