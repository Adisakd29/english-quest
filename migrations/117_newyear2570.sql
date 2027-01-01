-- v1.43.0 New Year Festival 2570 (event new-year-2570) — เพิ่มเท่านั้น ไม่แตะ/ไม่ลบข้อมูลเดิม (EXP · Coin · inventory · แรงค์)
-- เช็กอิน/เควสต์ใช้ตารางเดิม xmas_checkins / xmas_quest_claims (แยกด้วย event_id · คอลัมน์ tokens = จำนวน Coin ของกิจกรรมนี้)

-- 1) ค่าตั้งเพิ่มเติมของฤดูกาล (เช่น เวลาเฉลิมฉลองปีใหม่) — ผู้ดูแลแก้ได้
ALTER TABLE season_settings ADD COLUMN IF NOT EXISTS extra JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 2) ของขวัญครั้งเดียวต่อบัญชีต่อกิจกรรม (ของขวัญต้อนรับ · ของขวัญวันปีใหม่) — PRIMARY KEY = รับซ้ำไม่ได้แม้กดพร้อมกัน
CREATE TABLE IF NOT EXISTS event_gift_claims (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id    VARCHAR(40) NOT NULL,
  gift_id     VARCHAR(32) NOT NULL,
  coins       INTEGER NOT NULL DEFAULT 0,
  item_id     VARCHAR(64),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, event_id, gift_id)
);
CREATE INDEX IF NOT EXISTS idx_event_gift_claims_event ON event_gift_claims (event_id, gift_id);
