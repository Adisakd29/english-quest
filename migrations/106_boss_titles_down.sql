ALTER TABLE users DROP COLUMN IF EXISTS boss_title;
DROP TABLE IF EXISTS user_boss_titles;
DELETE FROM schema_migrations WHERE id = '106_boss_titles.sql';
