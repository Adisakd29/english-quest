-- v1.39.0 Word Tiles (เกมเรียงคำบนกระดาน 11×11) — เล่นกับบอทหรือเพื่อน · เพิ่มตารางใหม่อย่างเดียว ไม่แตะข้อมูลเดิม
CREATE TABLE IF NOT EXISTS wt_games (
  id            SERIAL PRIMARY KEY,
  code          VARCHAR(6) UNIQUE,                    -- รหัสเชิญ (เกมกับเพื่อนเท่านั้น)
  mode          VARCHAR(8) NOT NULL CHECK (mode IN ('bot', 'friend')),
  bot_level     VARCHAR(8) CHECK (bot_level IN ('easy', 'normal', 'hard')),
  status        VARCHAR(10) NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'playing', 'finished', 'cancelled')),
  board         JSONB NOT NULL,                       -- 121 ช่อง: null | { l, b }
  bag           JSONB NOT NULL,                       -- ตัวที่เหลือในถุง (เซิร์ฟเวอร์เท่านั้น ไม่ส่งให้หน้าเว็บ)
  turn_slot     SMALLINT NOT NULL DEFAULT 0,
  turn_no       INTEGER NOT NULL DEFAULT 0,
  scoreless     SMALLINT NOT NULL DEFAULT 0,          -- จำนวนตาติดกันที่ไม่มีใครได้คะแนน
  version       INTEGER NOT NULL DEFAULT 0,
  created_by    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  winner_slot   SMALLINT,                             -- null = เสมอ/ยังไม่จบ
  end_reason    VARCHAR(12),                          -- out | scoreless | resign | timeout | cancel
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_move_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at   TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS wt_players (
  game_id   INTEGER NOT NULL REFERENCES wt_games(id) ON DELETE CASCADE,
  slot      SMALLINT NOT NULL CHECK (slot IN (0, 1)),
  user_id   INTEGER REFERENCES users(id) ON DELETE CASCADE,   -- null = บอท
  rack      JSONB NOT NULL DEFAULT '[]',               -- ตัวในมือ (ส่งให้เจ้าของเท่านั้น)
  score     INTEGER NOT NULL DEFAULT 0,
  plays     INTEGER NOT NULL DEFAULT 0,                -- จำนวนตาที่วางคำ (เกณฑ์ได้ EXP)
  exp       INTEGER,                                   -- EXP ที่ได้ตอนจบเกม
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (game_id, slot)
);
CREATE INDEX IF NOT EXISTS wt_players_user_idx ON wt_players (user_id);
CREATE TABLE IF NOT EXISTS wt_moves (
  id         SERIAL PRIMARY KEY,
  game_id    INTEGER NOT NULL REFERENCES wt_games(id) ON DELETE CASCADE,
  turn_no    INTEGER NOT NULL,
  slot       SMALLINT NOT NULL,
  kind       VARCHAR(10) NOT NULL CHECK (kind IN ('play', 'exchange', 'pass', 'resign', 'timeout', 'end')),
  tiles      JSONB,                                    -- ตัวที่วาง (play) · จำนวนที่แลก (exchange เก็บแค่จำนวน)
  words      JSONB,                                    -- [{ word, score }]
  score      INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (game_id, turn_no, kind)
);
CREATE INDEX IF NOT EXISTS wt_moves_game_idx ON wt_moves (game_id, id);
CREATE TABLE IF NOT EXISTS wt_invites (
  game_id    INTEGER NOT NULL REFERENCES wt_games(id) ON DELETE CASCADE,
  from_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (game_id, to_id)
);
