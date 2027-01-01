-- ย้อน v1.31.0 (EXP ที่ได้ไปแล้วไม่ถูกหักคืน)
ALTER TABLE exp_log DROP COLUMN IF EXISTS boost;
DROP TABLE IF EXISTS exp_boosts;
DROP TABLE IF EXISTS ad_reward_sessions;
