-- ย้อน v1.36.0: ลบตัวเลือกฉายา (ฉายาที่ได้รับ/ซื้อไว้ไม่ถูกลบ)
ALTER TABLE users DROP COLUMN IF EXISTS title_pref;
