DROP INDEX IF EXISTS crossword_solves_user_idx;
DROP TABLE IF EXISTS user_mode_stats;
ALTER TABLE users DROP COLUMN IF EXISTS mode_title;
DROP TABLE IF EXISTS user_mode_titles;
DELETE FROM schema_migrations WHERE id = '108_mode_titles.sql';
