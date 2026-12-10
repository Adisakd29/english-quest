-- v1.30.1 EXP ต่อการตีบอส Raid 3 → 8 (เจ้าของขอ 6 ธ.ค.)
-- ค่าเริ่มต้นอยู่ในโค้ด (config/raidBosses.js) · แก้เฉพาะกรณีผู้ดูแลเคยบันทึก hitExp ไว้เป็นค่าเริ่มต้นเดิม (3) เท่านั้น
-- ผู้ดูแลที่ตั้งค่าอื่นไว้เอง (เช่น 0 = ปิด หรือ 5) → ไม่แตะ · ไม่แตะ EXP/ข้อมูลผู้เล่น
UPDATE raid_settings SET data = jsonb_set(data, '{hitExp}', '8'::jsonb), updated_at = NOW()
 WHERE data ? 'hitExp' AND data->>'hitExp' = '3';
