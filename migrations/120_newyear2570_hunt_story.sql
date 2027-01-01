-- v1.43.0 New Year 2570 — Vocabulary Hunt (ค้นหาคำศัพท์ในตาราง วันละ 1 ชุด) · New Year Story (5 ตอน) — เพิ่มเท่านั้น
CREATE TABLE IF NOT EXISTS ny_hunt (
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id      VARCHAR(40) NOT NULL,
  day           DATE NOT NULL,
  found         SMALLINT[] NOT NULL DEFAULT '{}',
  completed_at  TIMESTAMPTZ,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, event_id, day)
);
CREATE TABLE IF NOT EXISTS ny_story (
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id      VARCHAR(40) NOT NULL,
  chapter       SMALLINT NOT NULL CHECK (chapter BETWEEN 1 AND 20),
  best          SMALLINT NOT NULL DEFAULT 0,
  attempts      INTEGER NOT NULL DEFAULT 0,
  completed_at  TIMESTAMPTZ,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, event_id, chapter)
);
