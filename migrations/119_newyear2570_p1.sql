-- v1.43.0 New Year 2570 — P1: My English Resolution · Wishing Star Tree · Server Learning Goal · Letter to Future Me
-- เพิ่มเท่านั้น ไม่แตะข้อมูลเดิม · รางวัลครั้งเดียวใช้ event_gift_claims (117) เดิม

-- เป้าหมายภาษาอังกฤษปีใหม่ (1 เป้าต่อคนต่อกิจกรรม · เปลี่ยนได้วันละครั้ง · ไม่ลงโทษถ้าทำไม่ครบ)
CREATE TABLE IF NOT EXISTS ny_resolutions (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id    VARCHAR(40) NOT NULL,
  goal        VARCHAR(16) NOT NULL CHECK (goal IN ('words10', 'grammar', 'listening', 'reading', 'minutes10')),
  changed_on  DATE NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, event_id)
);

-- ต้นไม้ดาวอธิษฐาน: เลือกคำอวยพรจากรายการที่กำหนด (ไม่มีข้อความอิสระ = ไม่ต้องตรวจเนื้อหา) · วันละ 1 ดวงต่อคน
CREATE TABLE IF NOT EXISTS ny_wishes (
  id          BIGSERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id    VARCHAR(40) NOT NULL,
  wish_id     SMALLINT NOT NULL CHECK (wish_id BETWEEN 1 AND 20),
  day         DATE NOT NULL,
  coins       INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, event_id, day)
);
CREATE INDEX IF NOT EXISTS idx_ny_wishes_event ON ny_wishes (event_id, wish_id);

-- เป้าหมายร่วมทั้งเซิร์ฟเวอร์: ตัวนับคำตอบถูกจริงจาก answer_events (นับต่อจาก id ล่าสุด · ไม่สแกนซ้ำ)
CREATE TABLE IF NOT EXISTS ny_server_goal (
  event_id    VARCHAR(40) PRIMARY KEY,
  last_id     BIGINT NOT NULL DEFAULT 0,
  correct     BIGINT NOT NULL DEFAULT 0,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- จดหมายถึงตัวเองในอนาคต: ส่วนตัวเสมอ (ไม่แสดงในแชทโลก/โปรไฟล์ · ไม่ส่งไปวิเคราะห์) · แก้/ลบได้ตลอด · ลบ = ลบจริง
CREATE TABLE IF NOT EXISTS ny_letters (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id    VARCHAR(40) NOT NULL,
  level       VARCHAR(2) NOT NULL CHECK (level IN ('A1', 'A2', 'B1', 'B2', 'C1')),
  body        TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, event_id)
);
