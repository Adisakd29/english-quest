# Deploy v1.32.0 — Collocations · Phrasal Verbs · พื้นหลังโปรไฟล์

## ฟีเจอร์
### 1–2. โหมดเรียน Collocations / Phrasal Verbs (`#/phrases/<bank>`)
- การ์ด 2 ใบในหน้าเส้นทางการเรียน (ใต้ Vocabulary Quiz ซึ่งใช้ความคืบหน้าเดียวกับ Oxford)
- ขั้นตอน: เลือกชุด → เรียน (ความหมาย · ประโยคตัวอย่าง + คำแปล · ปุ่มฟังวลีและประโยค) → แบบฝึก → ผล → ทบทวนข้อที่ผิด
- ข้อมูล: `data/phrase-banks/collocations.json`, `phrasal-verbs.json` (สร้างจาก `scripts/phrases/source.py`)
  - แต่ละโหมดมี 4 ชุด (ชีวิตประจำวัน · การเรียน · การทำงาน · การเดินทาง) ชุดละ 10 รายการ · เพิ่มชุดได้โดยแก้ข้อมูล (ชุดละ 8–12 รายการ ตรวจตอนโหลด)
  - ระดับชุด "พื้นฐาน/กลาง" เป็นระดับความยากของแอป **ไม่ใช่ CEFR** (ไม่เดา CEFR)
  - หลักฐานการใช้จริง: `scripts/phrases/verify.py` → `data/phrase-banks/evidence.json`
    - คลังข้อความประมาณ 8.5 ล้านคำ (ประโยคตัวอย่าง Wiktionary จาก Word Atlas + คลัง NLTK: Brown, Gutenberg, Webtext, Reuters, Movie Reviews, ABC)
    - collocation ทุกรายการพบในคลัง · ตัวลวงต้องไม่พบคู่กันเลย หรือพบน้อยกว่าคำตอบอย่างน้อย 3 เท่า
    - phrasal verb ทุกความหมายมีใน Wiktionary phrasal list และพบในคลัง
- Phrasal verbs: 1 ความหมาย = 1 ID (`pv-turn-down-volume` / `pv-turn-down-offer` ฯลฯ)
  - บอกการแยกได้ และแสดงตำแหน่งกรรม ✓/✗
  - แบบฝึกเรียงคำรับทุกลำดับที่ถูก (สรรพนามต้องอยู่กลาง)
- ตรวจคำตอบที่เซิร์ฟเวอร์เท่านั้น (หน้าเว็บไม่ได้รับเฉลยก่อนตอบ) · ตอบได้ครั้งเดียวต่อข้อ (กดซ้ำ/หลายแท็บนับครั้งเดียว)
- รีเฟรช/ปิดกลางรอบ → เล่นต่อจากข้อเดิม (`#/phrases/session/<id>` หรือปุ่ม "เล่นต่อ")
- EXP: รวม `users.exp` เดียวกับ Oxford ด้วย `calcReviewExp` เดิม
  - ถูกครั้งแรก 15 · ทวนถูก 5 · ผิด 3 · รายการเดิมได้อีกหลัง 20 ชม. · ตอบเร็วผิดปกติ = 0
  - เหตุผลใน exp_log: `phrase_known` / `phrase_review` / `phrase_attempt` · EXP x2 จากโฆษณา (ถ้าเปิด) ใช้ได้ตาม grantExp
- ความคืบหน้าแยกจาก Oxford: `phrase_progress` (ไม่เขียน `word_progress`)

### 3. พื้นหลังโปรไฟล์
- หน้าโปรไฟล์ของฉัน: ปุ่ม "เปลี่ยนพื้นหลัง" → แถบเลือกใต้หัวโปรไฟล์
  - แตะแล้วเห็นตัวอย่างบนหัวโปรไฟล์จริง · "ใช้พื้นหลังนี้" · "คืนค่าเริ่มต้น" (ฟรี = ฉากหมู่บ้านเดิม)
- ร้าน: หน้า "ตกแต่งโปรไฟล์" (`#/frames`) แท็บใหม่ "พื้นหลังโปรไฟล์" · ทางเข้าจากร้านค้า Avatar และเมนูโปรไฟล์
  - ภาพตัวอย่าง · ชื่อ · ราคา · สถานะ ซื้อแล้ว/กำลังใช้งาน
- ซื้อด้วย Coin ผ่าน `services/cosmetics.purchase` เดิม
  - ล็อกกระเป๋า · ตรวจยอด/สิทธิ์ · หัก Coin + บันทึกของในธุรกรรมเดียว · ซ้ำ = 409 ไม่หักซ้ำ
  - **ซื้อแล้วไม่ใส่ให้เอง** — ถาม "ใช้เลย / ไว้ทีหลัง"
- บันทึกที่บัญชี (`users.profile_bg`) → ทุกอุปกรณ์เห็นเหมือนกัน
- คนอื่นเห็นตามสิทธิ์ "โปรไฟล์" เดิม (`/api/profile/:id` ส่ง `profileBg` เฉพาะตอนเปิดดูได้ · ส่วนตัว/ถูกบล็อก = ไม่ส่ง)
- ภาพ 4 แบบวาดเวกเตอร์เองด้วยสคริปต์ (`scripts/profile-bgs/build.py`) ไม่มีตัวอักษร/โลโก้/ตัวละครของใคร
  - ท้องฟ้าเหนือเมฆ 120 · ป่าหิ่งห้อย 300 · ห้องสมุดยามค่ำคืน 300 · เมืองนีออน 700 Coin
  - WebP: มือถือ 5–21 KB · จอใหญ่ 12–40 KB · จุดโฟกัสแยกมือถือ/แท็บเล็ต/เดสก์ท็อป
- ชั้นเงาไล่สีทับภาพให้ชื่อ เลเวล และอวตารอ่านง่าย · CSS สร้างจาก config (`node scripts/build-profile-bgs.js` → `public/css/profile-bg.css`)

## Migration (รันอัตโนมัติตอนเริ่มเซิร์ฟเวอร์ · ไม่ลบ/ไม่แก้ข้อมูลเดิม)
- `096_phrase_banks.sql`: ตารางใหม่ `phrase_progress`, `phrase_sessions`
- `097_profile_bg.sql`: `users.profile_bg VARCHAR(40)` (NULL = ค่าเริ่มต้น)
- ย้อนกลับ: `097_profile_bg_down.sql`, `096_phrase_banks_down.sql`
  - EXP ที่ได้ไปแล้วไม่ถูกหักคืน · พื้นหลังที่ซื้อยังอยู่ใน `user_cosmetics` และ `coin_transactions`

## ขั้นตอน
1. Deploy ตามปกติ (Railway) — ไม่มีตัวแปรใหม่
2. ตรวจหลัง Deploy:
   - หน้าเรียนมีการ์ด Collocations / Phrasal Verbs
   - เล่นชุดแรกจนจบได้
   - หน้าโปรไฟล์มีปุ่ม "เปลี่ยนพื้นหลัง"
   - `#/frames` มีแท็บ "พื้นหลังโปรไฟล์"
3. ย้อนเวอร์ชันโค้ดได้โดยไม่ต้องย้อน migration (ตาราง/คอลัมน์ใหม่ไม่กระทบโค้ดเก่า)

## ไฟล์
- ใหม่:
  - โหมดวลี: `services/phrases/index.js` · `routes/phrases.js` · `public/js/phrases.js` · `public/css/phrases.css` · `data/phrase-banks/*` · `scripts/phrases/*`
  - พื้นหลังโปรไฟล์: `public/js/profile-bg.js` · `public/css/profile-bg.css` · `public/img/profile-bg/*.webp` · `scripts/profile-bgs/build.py` · `scripts/build-profile-bgs.js`
  - Migration: `migrations/096_*` · `migrations/097_*`
  - ทดสอบ: `test/phrases.test.js` · `test/profile-bg.test.js` · `test/e2e/phrases_e2e.py` · `test/e2e/profile_bg_e2e.py`
- แก้:
  - `app.js` (`/api/phrases`) · `config/cosmetics.js` (kind `pbg`) · `services/cosmetics.js` · `services/privacy.js` (`profileBg`)
  - `public/js/cosmetics.js` (แท็บพื้นหลัง) · `public/js/avatar.js` (หัวโปรไฟล์/โปรไฟล์คนอื่น/ทางเข้าร้าน) · `public/js/app.js` (route) · `public/index.html`
  - `config/changelog.js` · `test/endless_cosmetics.test.js` (รูปแบบ `equipped` มี `pbg` เพิ่ม)
