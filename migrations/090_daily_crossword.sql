-- v1.29.0 Daily Crossword — ด่านประจำวัน 2 ระดับ (A = A1–A2 · B = B1–B2) · ทุกคนในระดับเดียวกันได้ผังเดียวกันในวันเดียวกัน (เวลาไทย)
-- ด่านมาจากไฟล์ที่ตรวจแล้ว data/daily-crossword/<วันที่>.json (โหลดเข้าตารางตอนเริ่มใช้งาน) · คำตอบอยู่ฝั่งเซิร์ฟเวอร์เท่านั้น
CREATE TABLE IF NOT EXISTS daily_crossword_puzzles (
  id           SERIAL PRIMARY KEY,
  puzzle_date  DATE NOT NULL,
  tier         VARCHAR(2) NOT NULL CHECK (tier IN ('A', 'B')),
  theme        JSONB NOT NULL DEFAULT '{}'::jsonb,
  puzzle       JSONB NOT NULL,
  content_hash VARCHAR(64) NOT NULL,
  status       VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  review       JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (puzzle_date, tier)
);

-- ความคืบหน้าต่อบัญชี × ด่าน (วันที่ + ระดับ) · ช่องที่กรอก · คำที่ตรวจถูกแล้ว · ตัวช่วยที่ใช้
CREATE TABLE IF NOT EXISTS daily_crossword_progress (
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  puzzle_id    INTEGER NOT NULL REFERENCES daily_crossword_puzzles(id) ON DELETE CASCADE,
  cells        JSONB NOT NULL DEFAULT '{}'::jsonb,   -- "r,c" → ตัวอักษร a–z
  solved       JSONB NOT NULL DEFAULT '[]'::jsonb,   -- idx คำที่ตรวจถูกแล้ว (ตามลำดับ)
  hints        JSONB NOT NULL DEFAULT '{}'::jsonb,   -- idx → { extra: true, letters: [ตำแหน่ง] }
  revealed     JSONB NOT NULL DEFAULT '[]'::jsonb,   -- ช่อง "r,c" ที่เปิดด้วยตัวช่วย (ล็อก)
  checks       INTEGER NOT NULL DEFAULT 0,
  wrong        INTEGER NOT NULL DEFAULT 0,
  started_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  exp_gained   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, puzzle_id)
);
CREATE INDEX IF NOT EXISTS daily_crossword_progress_user_idx ON daily_crossword_progress (user_id, updated_at DESC);
