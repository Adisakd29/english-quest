-- v1.30.0 ฝึกออกเสียงตาม IPA — รอบฝึก (คำตอบอยู่ฝั่งเซิร์ฟเวอร์) + ความคืบหน้าต่อเสียงต่อกิจกรรม · ไม่เก็บเสียง/ข้อความที่ได้ยิน
CREATE TABLE IF NOT EXISTS ipa_sessions (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope       VARCHAR(16) NOT NULL,          -- id เสียง หรือ 'trouble' (เสียงที่คนไทยมักพลาด)
  kind        VARCHAR(8) NOT NULL,           -- pair · read · write · speak · mix
  questions   JSONB NOT NULL,                -- รวมเฉลย (ไม่ส่งให้หน้าเว็บ)
  answers     JSONB NOT NULL DEFAULT '{}'::jsonb,
  correct     INTEGER NOT NULL DEFAULT 0,
  total       INTEGER NOT NULL,
  exp_gained  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS ipa_sessions_user_idx ON ipa_sessions (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ipa_progress (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sound_id   VARCHAR(16) NOT NULL,
  kind       VARCHAR(8) NOT NULL,            -- lesson (เปิดบทเรียนแล้ว) · pair · read · write · speak
  attempts   INTEGER NOT NULL DEFAULT 0,
  best_pct   INTEGER NOT NULL DEFAULT 0,
  last_pct   INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, sound_id, kind)
);
