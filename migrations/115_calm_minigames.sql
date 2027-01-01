-- v1.42.0 (แพตช์เดิม) มินิเกมจุดพักใจ: ปาหินแฉลบน้ำ (skip) · จับหิ่งห้อยคำศัพท์ (fly) · XO คำศัพท์ที่โต๊ะลานกางเต็นท์ (board) · แข่งเรือกระดาษ (boat)
-- สถิติส่วนตัว (คะแนนดีที่สุด · จำนวนรอบ · ชนะ) + EXP ใจสงบที่ได้จากมินิเกมในวันนั้น (เวลาไทย · มีเพดานต่อเกมต่อวัน)
-- ตารางใหม่ล้วน ไม่แตะข้อมูลเดิม
CREATE TABLE IF NOT EXISTS calm_minigames (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game       VARCHAR(8) NOT NULL CHECK (game IN ('skip', 'fly', 'board', 'boat')),
  best       INTEGER NOT NULL DEFAULT 0 CHECK (best >= 0),
  plays      INTEGER NOT NULL DEFAULT 0 CHECK (plays >= 0),
  wins       INTEGER NOT NULL DEFAULT 0 CHECK (wins >= 0),
  exp_day    DATE,
  exp_today  INTEGER NOT NULL DEFAULT 0 CHECK (exp_today >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, game)
);
