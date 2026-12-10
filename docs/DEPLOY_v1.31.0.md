# Deploy v1.31.0 — ดูโฆษณาแลก EXP x2 (Google Ad Manager · Rewarded ads for web)

> **ปิดอยู่โดยค่าเริ่มต้น** — Deploy แล้วผู้ใช้ไม่เห็นอะไรเปลี่ยน (ไม่มีปุ่ม ไม่มีสคริปต์โฆษณา CSP เดิม) จนกว่าจะตั้ง `ADS_REWARDED_UNIT`

## ทำงานอย่างไร
- การ์ดหน้าแรก (เหนือเควสต์): "ดูโฆษณาสั้น ๆ รับ EXP x2 นาน 30 นาที" · วันละ 3 ครั้ง (เวลาไทย) · ระหว่าง x2 ทำงานแสดงเวลาที่เหลือ
- ขั้นตอน (ตามนโยบาย Rewarded ads ของ Google): ผู้ใช้กดเอง → หาโฆษณา → หน้าต่างบอกรางวัลชัดเจน + ปุ่ม "ไม่ดู" → ดู → Google แจ้ง `rewardedSlotGranted` → เซิร์ฟเวอร์ให้ x2
  - ปิดก่อนจบ / ไม่มีโฆษณา / กดไม่ดู = ไม่ได้รางวัล
- สคริปต์ Google (`gpt.js`) โหลดเฉพาะตอนผู้ใช้กดดูโฆษณา — ไม่โหลดตอนเปิดแอป
- **ผู้ใช้มีเด็กต่ำกว่า 13 ปี** และแอปไม่เก็บอายุ → ทุกคำขอโฆษณาตั้ง `tagForAgeTreatment: 1` (แบบเด็ก) + `nonPersonalizedAds: true`
  - ผลคือรายได้ต่อการดูต่ำกว่าโฆษณาทั่วไป และบางครั้งอาจไม่มีโฆษณามาแสดง
  - หน้า "ความเป็นส่วนตัว" แสดงคำอธิบายเรื่องโฆษณาเมื่อเปิดระบบ
- **EXP x2** คูณที่จุดกลาง (`utils/exp.js` `grantExp`/`grantOnce`) + จุดที่ให้ EXP ตรง (การ์ดคำศัพท์ · แบบทดสอบแกรมม่า · Word Atlas)
  - คูณก่อนเพดานรายวัน → เพดานเดิมยังคุม
  - ไม่คูณ: รางวัลกดรับ/โบนัสคงที่ (รางวัลออนไลน์ · สตรีค · เควสต์ประจำวัน · รางวัลล้มบอส Raid · กิจกรรม/คริสต์มาส · ผู้ดูแล) ดู `config/adBoost.js`
  - `exp_log.boost` บันทึกตัวคูณที่ใช้ (ตรวจย้อนหลังได้)

## กันโกง (ข้อจำกัดที่ต้องรู้)
- โฆษณาบนเว็บ **ไม่มีการยืนยันฝั่งเซิร์ฟเวอร์** (Google มีให้เฉพาะแอปมือถือ) — เซิร์ฟเวอร์รู้ได้แค่ว่าหน้าเว็บแจ้งว่าดูจบ
- จึงจำกัดผลเสียด้วย: โทเคนจากเซิร์ฟเวอร์ใช้ครั้งเดียว · ต้องผ่านเวลา ≥ 8 วินาทีหลังเริ่ม · หมดอายุ 10 นาที · วันละ 3 ครั้ง · x2 ซ้อนไม่ได้ · หลายแท็บรับพร้อมกันได้ครั้งเดียว
- คนที่แก้โค้ดหน้าเว็บเองได้ x2 สูงสุดวันละ 3 × 30 นาทีโดยไม่ดูโฆษณา (ไม่เกินคนที่ดูจริง)

## ยืนยันเว็บไซต์กับ AdSense (ขั้นก่อนสมัคร Ad Manager)
- ตั้ง `ADSENSE_CLIENT=ca-pub-xxxxxxxxxxxxxxxx` บน Railway → หน้าแอปมี `<meta name="google-adsense-account" content="ca-pub-…">` ให้ Google ตรวจ (ไม่โหลดสคริปต์โฆษณา ไม่แสดงโฆษณา)
- รูปแบบผิด = ไม่ใส่ (กันแทรกโค้ด) · ไม่ตั้ง = index.html เดิมทุกตัวอักษร
- จากนั้นกด "ยืนยัน" ในหน้า AdSense

## เปิดใช้งาน
1. สมัคร **Google Ad Manager** (admanager.google.com) และรอ Google อนุมัติบัญชี
2. ใน Ad Manager: Inventory → Ad units → สร้าง Ad unit สำหรับ Rewarded (เช่น `eq_rewarded_exp`)
   - ปิด protection "Block non-instream video ads" สำหรับ Ad unit นี้
   - ตั้งค่าเว็บไซต์เป็นแบบมีผู้ใช้เด็ก (Child-directed / age treatment) ตามที่ Google แนะนำ
3. ตั้งค่าตัวแปรบนเซิร์ฟเวอร์ (Railway → Variables):
   - `ADS_REWARDED_UNIT=/<network code>/<ad unit code>` (เช่น `/1234567/eq_rewarded_exp`) — รูปแบบผิด = ยังปิด
   - `ADS_TXT=google.com, pub-xxxxxxxxxxxxxxxx, DIRECT, f08c47fec0942fa0` (บรรทัดจาก Ad Manager → Admin → ads.txt) · หลายบรรทัดคั่นด้วย `\n`
4. Restart → ตรวจ: หน้าแรกมีการ์ด "ดูโฆษณา" · `/ads.txt` แสดงบรรทัดที่ตั้ง · กดดูได้จริงบนมือถือ
   - ทดลองก่อนได้ด้วย Ad unit สาธิตของ Google `/22639388115/rewarded_web_example` (ไม่มีรายได้)
- ปิดฉุกเฉิน: `ADS_ENABLED=off` (การ์ดหาย · x2 ที่ได้ไปแล้วยังทำงานจนหมดเวลา)
- ถ้าโฆษณาถูก CSP บล็อก (ดู `/api/csp-report` / console) ตั้ง `CSP_MODE=report` ชั่วคราวแล้วแจ้งโดเมนที่ถูกบล็อกเพื่อเพิ่มใน `utils/security.js` (`ADS_HOSTS`)

## Migration
- `095_ad_exp_boost.sql`: ตารางใหม่ `ad_reward_sessions`, `exp_boosts` + คอลัมน์ `exp_log.boost` (NULL ได้) · ไม่แตะข้อมูลเดิม
- ย้อนกลับ: `095_ad_exp_boost_down.sql` (EXP ที่ได้ไปแล้วไม่ถูกหักคืน)

## ไฟล์
- ใหม่: `config/adBoost.js` · `services/adBoost.js` · `routes/adBoost.js` · `public/js/adboost.js` · `public/css/adboost.css` · `test/ad-boost.test.js` · `test/e2e/adboost_e2e.py`
- แก้: `utils/exp.js` · `services/vocab/record.js` · `routes/grammar.js` · `services/wordAtlas/index.js` · `utils/security.js` (CSP เฉพาะตอนเปิด) · `app.js` (`/api/ad-boost`, `/ads.txt`) · `public/index.html` · `public/js/avatar.js` (หน้าความเป็นส่วนตัว) · `config/changelog.js`

## หมายเหตุการทดสอบ
- เครื่องทดสอบออกเน็ตไป Google ไม่ได้ → E2E ใช้ googletag จำลองที่ส่งเหตุการณ์ตามเอกสาร GPT เพื่อตรวจฝั่งแอปเท่านั้น **ยังไม่ได้ทดสอบกับโฆษณาจริงของ Google**
