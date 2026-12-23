-- v1.39.0 ฉายาประจำโหมด: ฉายาที่ได้ (ไม่ลบ) · ฉายาโหมดที่เลือกแสดง · ตัวนับผลที่ระบบเดิมไม่ได้บันทึก (ชนะห้องแข่งคำศัพท์) — เพิ่มอย่างเดียว
CREATE TABLE IF NOT EXISTS user_mode_titles (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title_id   VARCHAR(32) NOT NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  seen_at    TIMESTAMPTZ,
  PRIMARY KEY (user_id, title_id)
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS mode_title VARCHAR(32);
CREATE TABLE IF NOT EXISTS user_mode_stats (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stat       VARCHAR(32) NOT NULL,
  n          INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, stat)
);
CREATE INDEX IF NOT EXISTS crossword_solves_user_idx ON crossword_solves (user_id);
