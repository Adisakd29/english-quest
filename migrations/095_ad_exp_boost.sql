-- v1.31.0 ดูโฆษณาแลก EXP x2 (30 นาที · วันละ 3 ครั้ง) — ตารางใหม่ + คอลัมน์บันทึกตัวคูณใน exp_log · ไม่แตะข้อมูลเดิม
CREATE TABLE IF NOT EXISTS ad_reward_sessions (
  id          TEXT PRIMARY KEY,                       -- โทเคนสุ่มจากเซิร์ฟเวอร์ (ใช้ครั้งเดียว)
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'granted', 'expired')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  granted_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS ad_reward_sessions_user_idx ON ad_reward_sessions (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS exp_boosts (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id  TEXT NOT NULL UNIQUE REFERENCES ad_reward_sessions(id) ON DELETE CASCADE,
  mult        SMALLINT NOT NULL DEFAULT 2,
  day         DATE NOT NULL,                          -- วันตามเวลาไทย (นับโควตาต่อวัน)
  starts_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ends_at     TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS exp_boosts_active_idx ON exp_boosts (user_id, ends_at DESC);
CREATE INDEX IF NOT EXISTS exp_boosts_day_idx ON exp_boosts (user_id, day);

ALTER TABLE exp_log ADD COLUMN IF NOT EXISTS boost SMALLINT;   -- ตัวคูณที่ใช้ (NULL = ไม่มี)
