ALTER TABLE ranked_answers DROP COLUMN IF EXISTS typed_text;
DELETE FROM schema_migrations WHERE id = '105_ranked_typed_answers.sql';
