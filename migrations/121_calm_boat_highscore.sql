-- v1.43.0 แข่งเรือกระดาษโหมดทำคะแนนสูงสุด (boathi) — สถิติแยกจากโหมดเส้นชัยเดิม (แถว 'boat' เดิมเก็บไว้ ไม่แก้ ไม่ลบ)
ALTER TABLE calm_minigames DROP CONSTRAINT IF EXISTS calm_minigames_game_check;
ALTER TABLE calm_minigames ADD CONSTRAINT calm_minigames_game_check CHECK (game IN ('skip', 'fly', 'board', 'boat', 'card', 'boathi'));
