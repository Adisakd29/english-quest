-- v1.41.5 (แพตช์เดิม) จุดพักใจ: แปลงผัก + ร้านเมล็ดพืช · เพิ่มตารางใหม่อย่างเดียว ไม่แตะข้อมูลเดิม
CREATE TABLE IF NOT EXISTS calm_seeds (          -- เมล็ดที่ซื้อแล้วยังไม่ได้ปลูก
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seed_id  VARCHAR(24) NOT NULL,
  count    INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
  PRIMARY KEY (user_id, seed_id)
);
CREATE TABLE IF NOT EXISTS calm_garden (         -- แปลงที่กำลังปลูก (แปลงว่าง = ไม่มีแถว)
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plot       SMALLINT NOT NULL CHECK (plot >= 0 AND plot < 12),
  seed_id    VARCHAR(24) NOT NULL,
  waters     SMALLINT NOT NULL DEFAULT 0 CHECK (waters >= 0),
  need       SMALLINT NOT NULL CHECK (need > 0),
  next_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),   -- รดน้ำครั้งถัดไปได้ตั้งแต่เวลานี้
  planted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, plot)
);
CREATE TABLE IF NOT EXISTS calm_crops (          -- สมุดสะสมผัก (เก็บเกี่ยวได้กี่ครั้ง)
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  crop_id  VARCHAR(24) NOT NULL,
  count    INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
  first_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, crop_id)
);
