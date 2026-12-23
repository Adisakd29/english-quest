-- v1.41.0 จุดพักใจ (Calm Lobby): เลเวลใจสงบ แยกจากเลเวลหลัก — EXP ขึ้นตามเวลาที่อยู่ในล็อบบี้ (คำนวณฝั่งเซิร์ฟเวอร์เท่านั้น)
-- เพิ่มตารางอย่างเดียว ไม่แก้/ลบข้อมูลเดิม · แชทในล็อบบี้ใช้ตารางกลั่นกรองเดิม world_chat_log (mode = 'calm')
CREATE TABLE IF NOT EXISTS user_calm (
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  exp        INTEGER NOT NULL DEFAULT 0 CHECK (exp >= 0),
  carry_ms   INTEGER NOT NULL DEFAULT 0 CHECK (carry_ms >= 0),   -- เศษเวลาที่ยังไม่ครบ 1 EXP
  total_ms   BIGINT  NOT NULL DEFAULT 0 CHECK (total_ms >= 0),   -- เวลารวมที่นับได้ (แสดงผล)
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
