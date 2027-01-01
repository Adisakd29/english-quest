-- v1.42.0 (แพตช์เดิม) เกมไพ่จับคู่คำศัพท์ในเต็นท์ (card) — เพิ่มชนิดเกมในตารางสถิติมินิเกม (ไม่แตะข้อมูลเดิม)
ALTER TABLE calm_minigames DROP CONSTRAINT IF EXISTS calm_minigames_game_check;
ALTER TABLE calm_minigames ADD CONSTRAINT calm_minigames_game_check CHECK (game IN ('skip', 'fly', 'board', 'boat', 'card'));
