-- v1.37.0 Ranked Season 2 "Across the Wild"
-- Wild Trail: จุดที่รับรางวัลแล้ว (ความคืบหน้าคำนวณจากผลแมตช์จริงทุกครั้ง ไม่เก็บซ้ำ)
CREATE TABLE IF NOT EXISTS ranked_trail_claims (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  season_id  INTEGER NOT NULL REFERENCES ranked_seasons(id) ON DELETE CASCADE,
  step_id    VARCHAR(32) NOT NULL,
  exp        INTEGER NOT NULL DEFAULT 0,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, season_id, step_id)
);
-- หน้าสรุปซีซัน: ผู้เล่นเห็นแล้ว (แสดงครั้งเดียวต่อซีซัน)
CREATE TABLE IF NOT EXISTS ranked_season_summary_seen (
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  season_id INTEGER NOT NULL REFERENCES ranked_seasons(id) ON DELETE CASCADE,
  seen_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, season_id)
);
-- ผลตรวจความโปร่งใสก่อนปิดซีซัน (อ้างอิง batch ของ ranked_qr_reclaims · ย้อนได้จากหน้าแอดมินเดิม)
ALTER TABLE ranked_seasons ADD COLUMN IF NOT EXISTS close_report JSONB;
