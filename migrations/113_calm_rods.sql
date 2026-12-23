-- v1.41.4 (แพตช์เดิม) จุดพักใจ: ร้านเบ็ด — เบ็ดที่ซื้อแล้ว (ใช้ได้ถาวร) + เบ็ดที่ใช้อยู่ · เพิ่มอย่างเดียว ไม่แตะข้อมูลเดิม
CREATE TABLE IF NOT EXISTS calm_rods (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rod_id     VARCHAR(24) NOT NULL,
  price_paid INTEGER NOT NULL DEFAULT 0 CHECK (price_paid >= 0),
  bought_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, rod_id)
);
ALTER TABLE user_calm ADD COLUMN IF NOT EXISTS rod VARCHAR(24) NOT NULL DEFAULT 'bamboo';
