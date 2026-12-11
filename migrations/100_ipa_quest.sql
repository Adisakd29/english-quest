-- v1.34.0 IPA Quest 2.0 — ระบบเรียนออกเสียงเต็มรูปแบบ (ความคืบหน้าทั้งหมดเก็บฝั่งเซิร์ฟเวอร์)
-- เพิ่มอย่างเดียว: ไม่ลบ/แก้ตารางเดิม (ipa_sessions / ipa_progress ของโหมดเดิมยังอยู่ครบ) · ไม่เก็บไฟล์เสียงของผู้ใช้

-- ตั้งค่าส่วนตัว: สำเนียง (us/gb) · ความเร็วเสียงเริ่มต้น
CREATE TABLE IF NOT EXISTS ipaq_settings (
  user_id     INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  accent      VARCHAR(2) NOT NULL DEFAULT 'us' CHECK (accent IN ('us', 'gb')),
  speed       NUMERIC(3, 2) NOT NULL DEFAULT 1.00 CHECK (speed IN (0.75, 1.00, 1.25)),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- เสียงที่ติดดาวไว้ในตาราง IPA
CREATE TABLE IF NOT EXISTS ipaq_favorites (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sound_id    VARCHAR(8) NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, sound_id)
);

-- ผลต่อด่าน (แยกตามสำเนียง): ดาวสูงสุด · คะแนนดีสุด/ล่าสุด · จำนวนครั้ง
CREATE TABLE IF NOT EXISTS ipaq_levels (
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  accent         VARCHAR(2) NOT NULL CHECK (accent IN ('us', 'gb')),
  level_id       VARCHAR(24) NOT NULL,
  stars          SMALLINT NOT NULL DEFAULT 0 CHECK (stars BETWEEN 0 AND 3),
  best_pct       SMALLINT NOT NULL DEFAULT 0 CHECK (best_pct BETWEEN 0 AND 100),
  latest_pct     SMALLINT NOT NULL DEFAULT 0 CHECK (latest_pct BETWEEN 0 AND 100),
  attempts       INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  passes         INTEGER NOT NULL DEFAULT 0 CHECK (passes >= 0),
  first_pass_at  TIMESTAMPTZ,
  last_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, accent, level_id)
);

-- รอบเล่น (บทเรียน / Daily / Weekly / ทบทวน / Arena / Decoder / Listening) — เฉลยอยู่ใน questions ฝั่งเซิร์ฟเวอร์เท่านั้น
CREATE TABLE IF NOT EXISTS ipaq_runs (
  id           BIGSERIAL PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  accent       VARCHAR(2) NOT NULL CHECK (accent IN ('us', 'gb')),
  mode         VARCHAR(12) NOT NULL CHECK (mode IN ('lesson', 'daily', 'weekly', 'review', 'arena', 'decoder', 'listening')),
  level_id     VARCHAR(24),
  ref          VARCHAR(32) NOT NULL DEFAULT '',
  stage        VARCHAR(12) NOT NULL DEFAULT 'learn' CHECK (stage IN ('learn', 'articulation', 'listen', 'practice', 'speak', 'quiz', 'result')),
  data         JSONB NOT NULL,                 -- { practice:[…], quiz:[…], speak:[…] } รวมเฉลย
  answers      JSONB NOT NULL DEFAULT '{}'::jsonb,
  correct      INTEGER NOT NULL DEFAULT 0 CHECK (correct >= 0),
  total        INTEGER NOT NULL DEFAULT 0 CHECK (total >= 0),
  pct          SMALLINT CHECK (pct BETWEEN 0 AND 100),
  stars        SMALLINT CHECK (stars BETWEEN 0 AND 3),
  exp_gained   INTEGER NOT NULL DEFAULT 0,
  status       VARCHAR(10) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'done', 'abandoned')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS ipaq_runs_user_idx ON ipaq_runs (user_id, status, updated_at DESC);
-- รอบที่ค้างอยู่ได้ไม่เกิน 1 รอบต่อด่าน/โหมด/สำเนียง (กด Resume ต่อได้)
CREATE UNIQUE INDEX IF NOT EXISTS ipaq_runs_active_uq ON ipaq_runs (user_id, accent, mode, COALESCE(level_id, ''), ref) WHERE status = 'active';

-- ความเชี่ยวชาญต่อเสียง (แยก ความรู้ IPA / การฟัง / การพูด) + ทบทวนแบบเว้นระยะ 1/3/7/14/30 วัน
CREATE TABLE IF NOT EXISTS ipaq_sounds (
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  accent          VARCHAR(2) NOT NULL CHECK (accent IN ('us', 'gb')),
  sound_id        VARCHAR(8) NOT NULL,
  learned_at      TIMESTAMPTZ,
  know_seen       INTEGER NOT NULL DEFAULT 0 CHECK (know_seen >= 0),
  know_ok         INTEGER NOT NULL DEFAULT 0 CHECK (know_ok >= 0),
  listen_seen     INTEGER NOT NULL DEFAULT 0 CHECK (listen_seen >= 0),
  listen_ok       INTEGER NOT NULL DEFAULT 0 CHECK (listen_ok >= 0),
  recent          VARCHAR(12) NOT NULL DEFAULT '',   -- ผล 12 ครั้งล่าสุด (1 ถูก / 0 ผิด) ใช้ตัดสินสถานะ
  speak_self      INTEGER NOT NULL DEFAULT 0 CHECK (speak_self >= 0),      -- ฝึกพูดแบบฟังเทียบเอง (ไม่ใช่การประเมิน)
  speak_assessed  INTEGER NOT NULL DEFAULT 0 CHECK (speak_assessed >= 0),  -- ประเมินด้วยระบบวัดการออกเสียงจริงเท่านั้น
  speak_pass      INTEGER NOT NULL DEFAULT 0 CHECK (speak_pass >= 0),
  srs_box         SMALLINT NOT NULL DEFAULT 0 CHECK (srs_box BETWEEN 0 AND 5),
  srs_due         DATE,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, accent, sound_id)
);
CREATE INDEX IF NOT EXISTS ipaq_sounds_due_idx ON ipaq_sounds (user_id, accent, srs_due);

-- Daily / Weekly Challenge (ครั้งเดียวต่อวัน/สัปดาห์ · period = YYYY-MM-DD หรือ YYYY-Www เวลาไทย)
CREATE TABLE IF NOT EXISTS ipaq_challenges (
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind          VARCHAR(6) NOT NULL CHECK (kind IN ('daily', 'weekly')),
  period        VARCHAR(10) NOT NULL,
  run_id        BIGINT REFERENCES ipaq_runs(id) ON DELETE SET NULL,
  pct           SMALLINT NOT NULL CHECK (pct BETWEEN 0 AND 100),
  completed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, kind, period)
);

-- ผลการฝึกพูด — ไม่มีไฟล์เสียง · mode: self (ฟังเทียบเอง) · text (Web Speech จับคู่ข้อความ) · assessed (ผู้ให้บริการวัดการออกเสียงจริง)
CREATE TABLE IF NOT EXISTS ipaq_pron (
  id          BIGSERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  accent      VARCHAR(2) NOT NULL CHECK (accent IN ('us', 'gb')),
  target      VARCHAR(80) NOT NULL,
  sound_id    VARCHAR(8),
  mode        VARCHAR(8) NOT NULL CHECK (mode IN ('self', 'text', 'assessed')),
  provider    VARCHAR(16),
  scores      JSONB,
  passed      BOOLEAN,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ipaq_pron_user_idx ON ipaq_pron (user_id, created_at DESC);

-- จำนวนการเรียกผู้ให้บริการประเมินเสียง (เพดานรายวัน/รายเดือน และต่อบัญชี)
CREATE TABLE IF NOT EXISTS ipaq_api_usage (
  day         DATE NOT NULL,
  provider    VARCHAR(16) NOT NULL,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  calls       INTEGER NOT NULL DEFAULT 0 CHECK (calls >= 0),
  cost_micro  BIGINT NOT NULL DEFAULT 0 CHECK (cost_micro >= 0),
  PRIMARY KEY (day, provider, user_id)
);

-- ค่าที่ผู้ดูแลปรับได้ (EXP · เพดาน · ผู้ให้บริการประเมินเสียง)
CREATE TABLE IF NOT EXISTS ipaq_config (
  key         VARCHAR(40) PRIMARY KEY,
  value       JSONB NOT NULL,
  updated_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- สถิติต่อข้อ + ปิดข้อที่มีปัญหา (Content Audit)
CREATE TABLE IF NOT EXISTS ipaq_qstats (
  question_key  VARCHAR(96) PRIMARY KEY,
  seen          INTEGER NOT NULL DEFAULT 0 CHECK (seen >= 0),
  wrong         INTEGER NOT NULL DEFAULT 0 CHECK (wrong >= 0),
  flags         INTEGER NOT NULL DEFAULT 0 CHECK (flags >= 0),
  disabled      BOOLEAN NOT NULL DEFAULT FALSE,
  disabled_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  disabled_at   TIMESTAMPTZ,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ipaq_qstats_disabled_idx ON ipaq_qstats (disabled) WHERE disabled;

-- ผู้เล่นแจ้งข้อผิด
CREATE TABLE IF NOT EXISTS ipaq_flags (
  id            BIGSERIAL PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_key  VARCHAR(96) NOT NULL,
  reason        VARCHAR(16) NOT NULL CHECK (reason IN ('wrong_answer', 'two_answers', 'bad_audio', 'bad_ipa', 'typo', 'other')),
  note          VARCHAR(300),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at   TIMESTAMPTZ,
  resolved_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (user_id, question_key)
);
CREATE INDEX IF NOT EXISTS ipaq_flags_open_idx ON ipaq_flags (created_at DESC) WHERE resolved_at IS NULL;

-- ผู้ดูแลตรวจคำออกเสียง (คำพ้องรูป / ตำแหน่งเน้นหลายแบบ): ok = ใช้ได้ · reject = ห้ามใช้
CREATE TABLE IF NOT EXISTS ipaq_word_reviews (
  word         VARCHAR(48) NOT NULL,
  accent       VARCHAR(2) NOT NULL CHECK (accent IN ('us', 'gb')),
  status       VARCHAR(6) NOT NULL CHECK (status IN ('ok', 'reject')),
  note         VARCHAR(200),
  reviewed_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (word, accent)
);

-- ไฟล์เสียงเดี่ยว (สร้างด้วยเครื่องสังเคราะห์ที่ควบคุมหน่วยเสียงได้) ต้องให้ผู้ดูแลฟังและอนุมัติก่อนใช้ · ผูกกับ hash ไฟล์
CREATE TABLE IF NOT EXISTS ipaq_audio (
  accent       VARCHAR(2) NOT NULL CHECK (accent IN ('us', 'gb')),
  sound_id     VARCHAR(8) NOT NULL,
  file_hash    VARCHAR(64) NOT NULL,
  status       VARCHAR(10) NOT NULL CHECK (status IN ('approved', 'disabled')),
  reviewed_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (accent, sound_id)
);

-- ฉายาจาก Achievement ของ IPA Quest (ติด/ถอดได้เอง)
ALTER TABLE users ADD COLUMN IF NOT EXISTS ipa_title VARCHAR(32);
