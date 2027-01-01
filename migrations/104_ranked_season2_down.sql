-- ย้อน v1.37.0 (รางวัลที่แจกไปแล้วใน user_ranked_rewards ไม่ถูกลบ)
ALTER TABLE ranked_seasons DROP COLUMN IF EXISTS close_report;
DROP TABLE IF EXISTS ranked_season_summary_seen;
DROP TABLE IF EXISTS ranked_trail_claims;
DELETE FROM schema_migrations WHERE id = '104_ranked_season2.sql';
