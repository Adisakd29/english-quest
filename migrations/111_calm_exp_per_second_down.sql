-- ย้อน 111: กลับเป็นหน่วยเดิม (10 EXP/นาที) — หาร 6 (ปัดลง · เศษเก็บเป็น carry_ms เดิม 6,000 ms ต่อ EXP)
UPDATE user_calm
   SET carry_ms = LEAST(5999, (exp % 6) * 1000 + carry_ms),
       exp = exp / 6,
       updated_at = NOW();
