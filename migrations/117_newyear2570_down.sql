-- ย้อน v1.43.0: ลบเฉพาะสิ่งที่ 117 เพิ่ม (ของที่ผู้เล่นได้ไปแล้วอยู่ใน user_cosmetics / coin_transactions ไม่ถูกลบ)
DROP TABLE IF EXISTS event_gift_claims;
ALTER TABLE season_settings DROP COLUMN IF EXISTS extra;
