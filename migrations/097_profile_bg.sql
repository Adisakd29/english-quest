-- v1.32.0 พื้นหลังโปรไฟล์ที่ใช้อยู่ (NULL = ค่าเริ่มต้นฟรี: ฉากหมู่บ้าน) · ของที่ซื้อแล้วเก็บใน user_cosmetics เดิม
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_bg VARCHAR(40);
