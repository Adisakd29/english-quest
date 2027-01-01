-- v1.39.0 ฉายาล้มบอส: ฉายาที่ได้ (ไม่ลบ) + ฉายาล้มบอสที่เลือกแสดง — เพิ่มอย่างเดียว
CREATE TABLE IF NOT EXISTS user_boss_titles (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title_id   VARCHAR(32) NOT NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  seen_at    TIMESTAMPTZ,
  PRIMARY KEY (user_id, title_id)
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS boss_title VARCHAR(32);
