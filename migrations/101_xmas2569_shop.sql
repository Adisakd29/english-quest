-- v1.35.0 Christmas Collection 2569 (Coin Shop)
-- เพิ่มอย่างเดียว: ไม่ลบ/แก้ข้อมูลเดิม (ไอเทมอวาตาร์ใหม่ sync จาก data/avatar/catalog.json เข้าตาราง avatar_items ตามปกติ)
-- ฉายาที่ซื้อจากร้าน (ของตกแต่งชนิด title · ความเป็นเจ้าของอยู่ใน user_cosmetics เหมือนกรอบ) — ติดได้ครั้งละ 1 ฉายา
ALTER TABLE users ADD COLUMN IF NOT EXISTS shop_title VARCHAR(40);
-- ช่วงเวลาขาย (แอดมินปรับวันสิ้นสุดได้ในหน้าแอดมิน) — ค่าเริ่มต้น: ถึง 31 ธ.ค. 2569 23:59 น. เวลาไทย
INSERT INTO app_settings (key, value) VALUES ('xmas2569_shop', '{"end":"2026-12-31T23:59:59+07:00"}') ON CONFLICT (key) DO NOTHING;
