-- ย้อน 113: ลบเฉพาะข้อมูลเบ็ด (Coin ที่จ่ายไปแล้วไม่คืนอัตโนมัติ — ดูประวัติใน coin_transactions type CALM_ROD)
ALTER TABLE user_calm DROP COLUMN IF EXISTS rod;
DROP TABLE IF EXISTS calm_rods;
