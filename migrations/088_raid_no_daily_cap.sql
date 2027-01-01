-- v1.28.0 Boss Raid ไม่มีเพดานรายวัน (เจ้าของขอ 30 พ.ย.: ไม่จำกัดรอบต่อวัน + ไม่จำกัด EXP จากการตีต่อวัน)
-- เอาค่าที่เคยบันทึกไว้ใน raid_settings ออก → ใช้ค่าเริ่มต้นใหม่ 0 = ไม่จำกัด (config/raidBosses.js)
-- ผู้ดูแลตั้งตัวเลขกลับได้ในหน้าผู้ดูแล Raid · ไม่แตะข้อมูลผู้ใช้ / EXP / รอบที่เล่นไปแล้ว
UPDATE raid_settings SET data = data - 'roundsPerDay' - 'hitExpDailyCap' WHERE data ? 'roundsPerDay' OR data ? 'hitExpDailyCap';
