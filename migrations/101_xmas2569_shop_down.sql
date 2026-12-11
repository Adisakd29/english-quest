-- ย้อน v1.35.0: ถอดคอลัมน์ฉายาร้าน + ค่าช่วงขาย (ของที่ซื้อแล้วใน user_cosmetics / user_avatar_items และ coin_transactions ไม่ถูกลบ)
ALTER TABLE users DROP COLUMN IF EXISTS shop_title;
DELETE FROM app_settings WHERE key = 'xmas2569_shop';
