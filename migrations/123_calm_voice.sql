-- v1.43.0 (แพตช์เดิม) คุยเสียงในจุดพักใจ (ได้ยินเฉพาะคนที่อยู่ใกล้ · ไม่อัดเสียง · เสียงวิ่งตรงระหว่างผู้เล่น/ผ่าน TURN — เซิร์ฟเวอร์เกมไม่เห็นเสียง)
--   1) การจำกัดสิทธิ์ชนิดใหม่ 'voice' = ปิดไมค์ชั่วคราว (ระบบเดิม world_restrictions: มีวันหมดอายุ · อุทธรณ์ได้)
--   2) บันทึกการยอมรับกติกาคุยเสียงครั้งแรก (เวลาเท่านั้น ไม่มีข้อมูลเสียง)
ALTER TABLE world_restrictions DROP CONSTRAINT IF EXISTS ck_world_restr_kind;
ALTER TABLE world_restrictions ADD CONSTRAINT ck_world_restr_kind CHECK (kind IN ('chat', 'lobby', 'text', 'voice'));
CREATE TABLE IF NOT EXISTS calm_voice_consent (
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  agreed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  version    SMALLINT NOT NULL DEFAULT 1
);
