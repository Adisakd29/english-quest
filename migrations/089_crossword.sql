-- v1.29.0 Crossword เล่นกับเพื่อน (ช่วยกันไขกระดานเดียว) — ตารางใหม่ทั้งหมด ไม่แตะข้อมูลเดิม
CREATE TABLE IF NOT EXISTS crossword_rooms (
  id           SERIAL PRIMARY KEY,
  code         VARCHAR(6) NOT NULL UNIQUE,          -- รหัสห้อง (ชวนเพื่อน/เข้าร่วม)
  host_id      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  level        VARCHAR(2) NOT NULL,                  -- A1–C1
  size         SMALLINT NOT NULL,
  puzzle       JSONB NOT NULL,                       -- คำตอบอยู่ที่นี่เท่านั้น (ไม่ส่งให้ผู้เล่นจนกว่าจะเฉลย)
  reveals      JSONB NOT NULL DEFAULT '{}'::jsonb,   -- ตัวอักษรที่เปิดด้วยคำใบ้ { "<idx>": [ตำแหน่ง,…] }
  hints_used   SMALLINT NOT NULL DEFAULT 0,
  status       VARCHAR(10) NOT NULL DEFAULT 'playing' CHECK (status IN ('playing', 'finished', 'closed')),
  version      INTEGER NOT NULL DEFAULT 1,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_active  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_crossword_rooms_status ON crossword_rooms (status, last_active);

CREATE TABLE IF NOT EXISTS crossword_members (
  room_id    INTEGER NOT NULL REFERENCES crossword_rooms(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  color      SMALLINT NOT NULL DEFAULT 0,
  joined_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  left_at    TIMESTAMPTZ,
  PRIMARY KEY (room_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_crossword_members_user ON crossword_members (user_id) WHERE left_at IS NULL;

CREATE TABLE IF NOT EXISTS crossword_solves (
  room_id    INTEGER NOT NULL REFERENCES crossword_rooms(id) ON DELETE CASCADE,
  word_idx   SMALLINT NOT NULL,
  user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  hinted     BOOLEAN NOT NULL DEFAULT FALSE,
  exp        SMALLINT NOT NULL DEFAULT 0,
  solved_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (room_id, word_idx)                    -- คำละ 1 คนที่ตอบถูกก่อน (กันได้ EXP ซ้ำ)
);

CREATE TABLE IF NOT EXISTS crossword_invites (
  id          SERIAL PRIMARY KEY,
  room_id     INTEGER NOT NULL REFERENCES crossword_rooms(id) ON DELETE CASCADE,
  from_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_id, to_id)
);
CREATE INDEX IF NOT EXISTS idx_crossword_invites_to ON crossword_invites (to_id, created_at);
