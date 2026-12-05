-- v1.30.0 รางวัลออนไลน์ประจำวัน — เวลาที่เปิดแอปและใช้งานอยู่ต่อวัน (เวลาไทย) นับฝั่งเซิร์ฟเวอร์จากสัญญาณทุก ~60 วินาที
-- เพิ่มตารางใหม่อย่างเดียว · ไม่แตะข้อมูลเดิม
CREATE TABLE IF NOT EXISTS online_time_daily (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day        DATE NOT NULL,                       -- วันที่ตามเวลาไทย
  seconds    INTEGER NOT NULL DEFAULT 0,          -- วินาทีที่นับได้ (เพิ่มได้ไม่เกินเวลาจริงที่ผ่านไปตั้งแต่สัญญาณก่อนหน้า)
  last_beat  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, day)
);
