-- v1.33.0 Christmas Magic Words: บันทึกการรับรางวัล (ครั้งเดียวต่อบัญชี) · ธีมที่ได้อยู่ใน user_themes เดิม
CREATE TABLE IF NOT EXISTS xmas_magic_words (
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  event_id   VARCHAR(40) NOT NULL,
  message_id BIGINT,                      -- ข้อความแชทโลกที่ทำให้ได้รางวัล (ข้อความอาจถูกลบภายหลัง — รางวัลยังอยู่)
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
