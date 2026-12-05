-- v1.30.0 Picture Quest — แตะภาพ พิมพ์ศัพท์ · ความคืบหน้าต่อบัญชีต่อด่าน (กลับมาเล่นต่อหลังรีเฟรชได้)
-- found = { "<objId>": "<เวลา>" } · hinted = [objId] (ขอคำใบ้ไปแล้ว) · completed_at = จบด่านครั้งแรก (EXP ครั้งเดียวผ่าน exp_awards)
CREATE TABLE IF NOT EXISTS picture_quest_progress (
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scene_id     VARCHAR(32) NOT NULL,
  found        JSONB NOT NULL DEFAULT '{}'::jsonb,
  hinted       JSONB NOT NULL DEFAULT '[]'::jsonb,
  wrong        INTEGER NOT NULL DEFAULT 0,
  runs         INTEGER NOT NULL DEFAULT 1,
  completed_at TIMESTAMPTZ,              -- จบครั้งแรก (คงไว้แม้เล่นซ้ำ)
  run_done_at  TIMESTAMPTZ,              -- จบรอบปัจจุบัน
  exp_gained   INTEGER NOT NULL DEFAULT 0,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, scene_id)
);
