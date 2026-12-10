-- v1.32.0 โหมดเรียน Collocations + Phrasal Verbs — ความคืบหน้าแยกจาก Oxford (word_progress) · EXP รวมบัญชีเดียวกัน (users.exp)
-- ตารางใหม่เท่านั้น · ไม่แตะข้อมูลเดิม
CREATE TABLE IF NOT EXISTS phrase_progress (
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bank           VARCHAR(16) NOT NULL CHECK (bank IN ('collocations', 'phrasal')),
  item_id        VARCHAR(32) NOT NULL,                    -- 1 วลี / 1 ความหมาย = 1 ID (turn down ลดเสียง ≠ turn down ปฏิเสธ)
  set_id         VARCHAR(32) NOT NULL,
  status         VARCHAR(12) NOT NULL DEFAULT 'learning' CHECK (status IN ('learning', 'known')),
  times_seen     INTEGER NOT NULL DEFAULT 0,
  times_correct  INTEGER NOT NULL DEFAULT 0,
  times_wrong    INTEGER NOT NULL DEFAULT 0,
  ever_known     BOOLEAN NOT NULL DEFAULT FALSE,
  last_wrong_at  TIMESTAMPTZ,
  last_reviewed  TIMESTAMPTZ,
  last_exp_at    TIMESTAMPTZ,                            -- กติกาเดียวกับ Oxford: ได้ EXP ซ้ำเมื่อห่าง ≥ 20 ชม.
  srs_interval   REAL NOT NULL DEFAULT 0,
  srs_ease       REAL NOT NULL DEFAULT 2.5,
  srs_reps       INTEGER NOT NULL DEFAULT 0,
  srs_lapses     INTEGER NOT NULL DEFAULT 0,
  srs_due_at     TIMESTAMPTZ,
  PRIMARY KEY (user_id, bank, item_id)
);
CREATE INDEX IF NOT EXISTS phrase_progress_due_idx ON phrase_progress (user_id, bank, srs_due_at);

CREATE TABLE IF NOT EXISTS phrase_sessions (
  id           BIGSERIAL PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bank         VARCHAR(16) NOT NULL,
  set_id       VARCHAR(32),                              -- NULL = รอบทบทวน
  kind         VARCHAR(8) NOT NULL CHECK (kind IN ('set', 'review')),
  seed         VARCHAR(48) NOT NULL,
  items        JSONB NOT NULL DEFAULT '[]'::jsonb,       -- ["<itemId>~<ชนิดข้อ>", ...] (เซิร์ฟเวอร์สร้าง · ตรวจคำตอบที่เซิร์ฟเวอร์)
  answers      JSONB NOT NULL DEFAULT '{}'::jsonb,       -- { "<itemId>~<ชนิด>": { "c": true|false, "a": "คำตอบ" } } ตอบได้ครั้งเดียวต่อข้อ
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS phrase_sessions_user_idx ON phrase_sessions (user_id, bank, created_at DESC);
