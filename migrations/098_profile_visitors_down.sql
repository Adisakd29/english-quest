-- ย้อน v1.33.0 (ประวัติผู้เข้าชมจะถูกลบ · กรอบ/ของในร้าน/พื้นหลังจากร้านไม่กระทบ)
ALTER TABLE user_privacy_settings DROP COLUMN IF EXISTS visit_history;
DROP TABLE IF EXISTS profile_visits;
ALTER TABLE users DROP COLUMN IF EXISTS visitors_seen_at;
