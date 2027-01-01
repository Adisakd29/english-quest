DELETE FROM calm_minigames WHERE game = 'boathi';
ALTER TABLE calm_minigames DROP CONSTRAINT IF EXISTS calm_minigames_game_check;
ALTER TABLE calm_minigames ADD CONSTRAINT calm_minigames_game_check CHECK (game IN ('skip', 'fly', 'board', 'boat', 'card'));
