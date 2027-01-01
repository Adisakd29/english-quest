-- v1.38.0 ข้อพิมพ์คำใน Ranked: คำที่ผู้เล่นพิมพ์ (ไว้ดูย้อนหลัง/เฉลย · ไม่เกิน 40 ตัว) — เพิ่มคอลัมน์อย่างเดียว
ALTER TABLE ranked_answers ADD COLUMN IF NOT EXISTS typed_text VARCHAR(40);
