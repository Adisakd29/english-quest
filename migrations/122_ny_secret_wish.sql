-- v1.43.0 (รอบ 7) รางวัลลับปีใหม่: พิมพ์ "happy new year" ในแชท (โลก/จุดพักใจ) → ธีมปีใหม่ 2570 ถาวร · ครั้งเดียวต่อบัญชี (PRIMARY KEY)
-- เพิ่มตารางใหม่อย่างเดียว ไม่แตะข้อมูลเดิม
CREATE TABLE IF NOT EXISTS ny_secret_wish (
  user_id     INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  source      TEXT NOT NULL CHECK (source IN ('world', 'calm')),
  granted_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
