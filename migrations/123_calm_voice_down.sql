-- ย้อน 123: ยกเลิกการจำกัดไมค์ที่ค้างอยู่ (ไม่ลบประวัติ — แปลงเป็น lifted) แล้วคืน constraint เดิม · ลบตารางยอมรับกติกา
UPDATE world_restrictions SET kind = 'text', lifted_at = COALESCE(lifted_at, NOW()) WHERE kind = 'voice';
ALTER TABLE world_restrictions DROP CONSTRAINT IF EXISTS ck_world_restr_kind;
ALTER TABLE world_restrictions ADD CONSTRAINT ck_world_restr_kind CHECK (kind IN ('chat', 'lobby', 'text'));
DROP TABLE IF EXISTS calm_voice_consent;
