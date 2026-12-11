-- ย้อน v1.34.0 IPA Quest 2.0 (ตารางโหมด IPA เดิม ipa_sessions / ipa_progress ไม่ถูกแตะ)
-- หมายเหตุ: EXP / Coin / ของรางวัลที่ได้ไปแล้ว (exp_awards · coin_transactions · user_cosmetics · user_achievements) ไม่ถูกลบ
ALTER TABLE users DROP COLUMN IF EXISTS ipa_title;
DROP TABLE IF EXISTS ipaq_audio;
DROP TABLE IF EXISTS ipaq_word_reviews;
DROP TABLE IF EXISTS ipaq_flags;
DROP TABLE IF EXISTS ipaq_qstats;
DROP TABLE IF EXISTS ipaq_config;
DROP TABLE IF EXISTS ipaq_api_usage;
DROP TABLE IF EXISTS ipaq_pron;
DROP TABLE IF EXISTS ipaq_challenges;
DROP TABLE IF EXISTS ipaq_sounds;
DROP TABLE IF EXISTS ipaq_runs;
DROP TABLE IF EXISTS ipaq_levels;
DROP TABLE IF EXISTS ipaq_favorites;
DROP TABLE IF EXISTS ipaq_settings;
