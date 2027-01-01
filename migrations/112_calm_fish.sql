-- v1.41.0 (แพตช์เดิม) จุดพักใจ: สมุดบันทึกปลาที่ตกได้ (config/calmFish.js) — เพิ่มตารางอย่างเดียว ไม่แตะข้อมูลเดิม
CREATE TABLE IF NOT EXISTS calm_fish (
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  fish_id  VARCHAR(24) NOT NULL,
  count    INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
  first_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, fish_id)
);
