-- v1.39.1 "เล่นโหมดไหนก็ได้ เติมไฟ": วันที่เล่นจบรอบในโหมดที่ระบบเดิมไม่มีประวัติรายผู้เล่น (ห้องแข่งคำศัพท์ · แบบทดสอบแกรมม่าแบบเดิม)
-- โหมดอื่นอ่านจากตารางผลการเล่นของตัวเอง (services/streakPlay.js) · เพิ่มตารางอย่างเดียว ไม่แก้/ลบข้อมูลเดิม
CREATE TABLE IF NOT EXISTS streak_play_marks (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day        DATE NOT NULL,
  mode       VARCHAR(24) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, day, mode)
);
