-- v1.28.0 ลดความยากศัพท์ Raid ตามเลเวลบอส (เจ้าของขอ 29 พ.ย.) — ค่าเริ่มต้นใหม่อยู่ใน config/raidBosses.js
-- ค่าตั้งที่บันทึกไว้ "เท่ากับค่าเริ่มต้นเดิม" (ทุก 2 เลเวล · ข้อยาก 70%) → เอาออก ให้ใช้ค่าใหม่ (ทุก 5 เลเวล · 40% · ยากกว่าผู้เล่นไม่เกิน 1 ขั้น)
-- ค่าที่ผู้ดูแลตั้งเองเป็นค่าอื่นไม่ถูกแตะ · ไม่แตะข้อมูลผู้ใช้ / บอส / ดาเมจ / รางวัล
UPDATE raid_settings SET data = data - 'wordLevelEvery'   WHERE (data->>'wordLevelEvery')::numeric = 2;
UPDATE raid_settings SET data = data - 'wordStretchShare' WHERE (data->>'wordStretchShare')::numeric = 0.7;
