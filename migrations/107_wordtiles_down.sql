DROP TABLE IF EXISTS wt_invites;
DROP TABLE IF EXISTS wt_moves;
DROP TABLE IF EXISTS wt_players;
DROP TABLE IF EXISTS wt_games;
DELETE FROM schema_migrations WHERE id = '107_wordtiles.sql';
