-- v1.36.0 ระบบฉายา: ผู้ใช้เลือกฉายาที่จะแสดง (แชทโลก/โปรไฟล์/ผู้เยี่ยมชม) · ฉายาเฉพาะผู้ดูแลระบบได้จาก users.role = 'admin' เท่านั้น (ไม่เก็บแยก)
-- NULL = อัตโนมัติ · 'none' = ไม่แสดง · 'admin' | 'ipa' | 'shop' | 'ranked' | 'raid' = แสดงแหล่งนั้นก่อน · เพิ่มอย่างเดียว ไม่แก้ข้อมูลเดิม
ALTER TABLE users ADD COLUMN IF NOT EXISTS title_pref VARCHAR(16);
-- ผู้ที่เคยติดฉายาเอง (IPA / ร้าน) ให้คงแสดงฉายานั้นเหมือนเดิม (ไม่ให้ฉายาแอดมินแทรกโดยไม่ได้เลือก)
UPDATE users SET title_pref = 'ipa' WHERE title_pref IS NULL AND ipa_title IS NOT NULL;
UPDATE users SET title_pref = 'shop' WHERE title_pref IS NULL AND shop_title IS NOT NULL;
