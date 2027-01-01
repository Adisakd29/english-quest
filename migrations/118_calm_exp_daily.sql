-- v1.43.0 EXP ใจสงบ: เพดานรายวัน (เวลาที่นับได้ต่อวันตามเวลาไทย) — เพิ่มคอลัมน์เท่านั้น ไม่แตะ EXP/เลเวลที่สะสมไว้แล้ว
ALTER TABLE user_calm ADD COLUMN IF NOT EXISTS day_key DATE;
ALTER TABLE user_calm ADD COLUMN IF NOT EXISTS day_ms BIGINT NOT NULL DEFAULT 0 CHECK (day_ms >= 0);
