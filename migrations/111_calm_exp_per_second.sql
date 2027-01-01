-- v1.41.0 (แพตช์เดิม 21 ธ.ค.) จุดพักใจ: EXP ขึ้นทุกวินาที (1 EXP/วิ แทน 10 EXP/นาที) · เกณฑ์เลเวลคูณ 6 (utils/calmLevel.js)
-- แปลง EXP ที่มีอยู่ให้เป็นหน่วยใหม่ (× 6) → เลเวล/ฉายาของผู้เล่นไม่ลด · เศษเวลา (carry_ms เดิมนับ 6,000 ms ต่อ EXP) → แตกเป็น EXP เต็มวินาที + เศษ < 1,000 ms
UPDATE user_calm
   SET exp = exp * 6 + (carry_ms / 1000),
       carry_ms = carry_ms % 1000,
       updated_at = NOW();
