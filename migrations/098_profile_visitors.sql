-- v1.33.0 ประวัติผู้เข้าชมโปรไฟล์ (ไม่แตะข้อมูลเดิม)

ALTER TABLE users ADD COLUMN IF NOT EXISTS visitors_seen_at TIMESTAMPTZ;          -- เวลาที่เจ้าของเปิดดูรายชื่อผู้เข้าชมล่าสุด (ผู้เข้าชมใหม่ = last_at > ค่านี้)

-- ผู้เข้าชมโปรไฟล์: 1 แถวต่อคู่ (เจ้าของ, ผู้เข้าชม) — เข้าชมซ้ำ = อัปเดตเวลา/จำนวน ไม่เพิ่มแถว
CREATE TABLE IF NOT EXISTS profile_visits (
  owner_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  visitor_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  first_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  visit_count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (owner_id, visitor_id),
  CHECK (owner_id <> visitor_id)
);
CREATE INDEX IF NOT EXISTS idx_profile_visits_owner_last ON profile_visits (owner_id, last_at DESC);
CREATE INDEX IF NOT EXISTS idx_profile_visits_visitor ON profile_visits (visitor_id);
CREATE INDEX IF NOT EXISTS idx_profile_visits_last ON profile_visits (last_at);

-- การตั้งค่าความเป็นส่วนตัว: บันทึก/ดูประวัติผู้เข้าชม (NULL = ค่าเริ่มต้น เปิด)
ALTER TABLE user_privacy_settings ADD COLUMN IF NOT EXISTS visit_history BOOLEAN;
