# Deploy v1.37.0 — Ranked Season 2 "Across the Wild"

## สรุป
Season 2 เริ่มเองเมื่อ Season 1 หมดเวลา (เซิร์ฟเวอร์ตรวจทุกชั่วโมง · Season 1 ยาว 10 สัปดาห์นับจากวันที่ migration 028 รันบนเซิร์ฟเวอร์นี้)
ตรวจวันจบ: หน้า Ranked → Ranked Analytics (ผู้ดูแล) → ส่วน "ซีซัน" · เลื่อนวันจบได้ที่นั่น (≥ 1 ชม. จากตอนนี้ · ≤ 16 สัปดาห์จากวันเริ่ม)

## สิ่งที่เปลี่ยน
1. **แจ้งก่อนซีซันจบ** (`GET /api/ranked/me` → `seasonEnd`) เหลือ ≤ 7 วัน / ≤ 24 ชม. · รางวัลที่จะได้ตามแรงค์สูงสุดตอนนี้ (`config/rankedRewards.endRewardsPreview` — ตรงกับการแจกจริง ไม่รวม Top Aurora)
2. **ปิดซีซัน** (`services/ranked/seasons.rollover`)
   - ก่อนแจกรางวัล: ตรวจความโปร่งใสของซีซันที่ปิด (`integrity.planReclaim/applyReclaim` เดิม) ริบแต้มจากแมตช์ที่ตอบเร็วเกินมนุษย์ · คืนแต้มคู่แข่งจริง · batch ย้อนได้จากหน้าแอดมินเดิม · ไม่ริบ EXP อัตโนมัติ
   - รางวัลเฉพาะซีซัน (`SEASON_REWARDS.s2` — แจกตอนปิด Season 2):
     | รางวัล | เงื่อนไข |
     |---|---|
     | กรอบ Across the Wild (`frame:wild-s2`) | แรงค์สูงสุด ≥ หมาป่าจันทรา (โหมดใดก็ได้) |
     | ฉายา Wild Pathfinder (`stitle:wild-pathfinder:s2`) | แรงค์สูงสุด ≥ เหยี่ยวพายุ |
     | ฉายา Aurora Legend S2 (`stitle:aurora-legend:s2`) | Top 100 ราชสีห์แสงเหนือ (QR ≥ 5,200 · แยกโหมด) — เพิ่มจากป้ายชื่อเดิม |
   - รางวัลปกติเดิม (เหรียญประจำซีซัน · กรอบลีก · ป้ายชื่อแสงเหนือ) และกฎ soft reset เดิมไม่เปลี่ยน
   - บันทึก `ranked_seasons.close_report` (ผู้เล่น · จำนวนรางวัล · ผลตรวจความโปร่งใส)
3. **หน้าสรุปซีซัน** `GET /api/ranked/season-summary` · `POST /api/ranked/season-summary/seen` — แสดงครั้งเดียวต่อซีซัน เฉพาะผู้ที่เล่นซีซันก่อน
4. **Wild Trail** (`config/rankedTrail.js` · `services/ranked/trail.js` · `GET /api/ranked/trail` · `POST /api/ranked/trail/claim`)
   - 9 จุด = 9 ดินแดน · ความคืบหน้าคำนวณจากแมตช์จริงทุกครั้ง (ไม่นับโหมดฝึก · ไม่นับแมตช์ที่ระบบความโปร่งใสตรวจพบ)
   - รับได้ครั้งเดียวต่อจุด (PK + ล็อกแถวผู้ใช้) · 40 EXP ต่อจุด (`exp_log.reason = 'ranked_trail'`) · ไม่ให้เหรียญ
   - ครบ 8 จาก 9 จุด (v1.37.1 · `frameAt`): กรอบ Trailblazer S2 (`frame:trail-s2`)
   - มีเฉพาะซีซันที่มี config (ตอนนี้ s2 เท่านั้น)
5. **คำถามวลีใน Ranked** ตั้งแต่ Season 2 (`phraseQuestionsOn`) · โหมดคำศัพท์ · tier intermediate/advanced (แมวป่ายอดผาขึ้นไป) · 2 ข้อต่อแมตช์
   - วลี → ความหมาย 4 ตัวเลือก จาก `data/phrase-banks` (151 รายการ · ตัดวลีที่มีหลายความหมาย)
   - บันทึก `answer_events` skill `collocation` / `phrasal` (เดียวกับหน้าเรียน)
6. **แอดมิน** `GET /api/ranked/admin/seasons` (ทุกซีซัน + ผู้เล่นตามแรงค์สูงสุด + รายงานปิด) · `PUT /api/ranked/admin/season/end`

## Migration
- `104_ranked_season2.sql`: ตาราง `ranked_trail_claims`, `ranked_season_summary_seen` · คอลัมน์ `ranked_seasons.close_report` — เพิ่มอย่างเดียว ไม่แก้/ลบข้อมูลเดิม
- ย้อน: `104_ranked_season2_down.sql` (รางวัลที่แจกแล้วไม่ถูกลบ)

## ขั้นตอน
1. สำรองฐานข้อมูล → วางไฟล์ → รีสตาร์ต (`[migrate] ✓ 104_ranked_season2.sql`)
2. แอดมินเปิด Ranked Analytics → ส่วน "ซีซัน" ดูวันจบ Season 1 (เลื่อนได้)
3. ช่วง 7 วันสุดท้ายผู้เล่นเห็นแถบแจ้งเตือนเอง · ถึงเวลาระบบปิด/เปิดซีซันเอง (หรือกดปิดจาก API แอดมินเดิม `POST /api/ranked/admin/season/rollover`)
