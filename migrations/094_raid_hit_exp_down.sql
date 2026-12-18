-- ย้อน v1.30.1: คืน hitExp ที่ระบบเปลี่ยนจาก 3 → 8 (ถ้ายังเป็น 8)
UPDATE raid_settings SET data = jsonb_set(data, '{hitExp}', '3'::jsonb), updated_at = NOW()
 WHERE data ? 'hitExp' AND data->>'hitExp' = '8';
