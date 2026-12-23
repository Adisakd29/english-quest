# Deploy v1.39.0 — Word Tiles · ชุด 3D ละเอียดขึ้น · ฉายาทุกโหมด · ฉายาล้มบอส · TGAT1 ระดับ 4

## สิ่งที่เปลี่ยน
000. **ชุดตัวละคร 3D รายละเอียดสูงขึ้นทุกชุด (Detail v4)** — สร้างโมเดล/ภาพย่อใหม่ทั้ง 182 ชิ้น + base ด้วย Blender 4.2 (`scripts/avatar3d/blender/build_avatar3d.py` → `optimize.mjs`)
   - ลายผ้า 256×256 · ไหมพรมห่วงถักตัว V · เงาในร่องลาย (detail map คูณสี) · ผ้า `fur` + รูปทรงฟูจริงที่ขอบขน/ปอมปอม (`fluff()`) · ฟลีซนุ่มเรียบขึ้น
   - สูตรลายผ้า: `public/js/avatar3d.js` ↔ `scripts/avatar3d/blender/eqdetail.py` (ตรวจแล้วตรงกันทุกลาย 16 ลาย)
   - ตรวจ 11 ท่า (ผิวโผล่/ทะลุ/จม/แขนจม): ไม่มีชิ้นไม่ผ่าน · audit เท่าเดิม (192 ชิ้นพร้อม 3D · 5 รายการรูปหน้า 2D ที่มีอยู่เดิม)
   - GLB รวม 18.0 MB เท่าเดิม (17.97 MB) · งบ polygon เดิม (ต่อชิ้น ≤ 12k · ชุดแย่สุด ≤ 90k) ผ่าน — ขอบขนที่ใหญ่เกินงบไม่แบ่งหน้าเพิ่ม (ยังฟูจากการดัน vertex เดิม) · ไม่มีไฟล์ texture ใหม่ (สร้างในเบราว์เซอร์) · ชื่อไฟล์มี hash ใหม่ → เบราว์เซอร์โหลดของใหม่เอง
   - ไม่มี migration · ไม่แตะข้อมูลผู้เล่น (ชุดที่ซื้อ/สวมอยู่ ใช้ item id เดิม)
00. **ฉายาประจำโหมด 54 แบบ + ฉายาลับ 8 แบบ** (`config/modeTitles.js` · `services/modeTitles.js`) — 18 โหมด × 3 ขั้น (style `mode1` ทองแดง · `mode2` เงิน · `mode3` ทอง) · ชื่ออังกฤษ · แยกจาก Achievement
   | โหมด | นับจาก | เกณฑ์ |
   |---|---|---|
   | คำศัพท์ | `word_progress` status known | 100 / 500 / 2000 |
   | แกรมม่า | `grammar_attempts` correct | 100 / 500 / 2000 |
   | ฝึกเขียน | `grammar_writings` passed | 3 / 15 / 40 |
   | Collocations + Phrasal | `phrase_progress` known | 20 / 80 / 160 |
   | ฝึกพูด | `speaking_progress` first_pass_at | 10 / 50 / 150 |
   | อ่านเรื่องสั้น | `graded_progress` ≥ 60% (นับเรื่องไม่ซ้ำ) | 3 / 10 / 25 |
   | ภาษาอังกฤษเพื่อการทำงาน | `work_progress` correct > 0 | 12 / 36 / 72 |
   | คำศัพท์ตามเทศกาล | `theme_vocab_progress` correct > 0 | 20 / 80 / 160 |
   | Word Atlas | `atlas_collection` | 50 / 300 / 1000 |
   | C2 | `c2_sessions` finished | 3 / 15 / 40 |
   | TOEIC | `toeic_sessions` + `toeic_full_tests` finished | 5 / 30 / 100 |
   | TCAS | `tcas_sessions` mock finished | 1 / 5 / 15 |
   | Endless | คะแนนสูงสุดในรอบเดียว (`endless_runs`) | 20 / 50 / 100 |
   | Picture Quest | ฉากที่หาครบ | 1 / 4 / 8 |
   | Crossword | ประจำวันที่ไขครบ + กระดานกับเพื่อนที่ไขครบ (ที่ตัวเองช่วยไข) | 1 / 10 / 30 |
   | Word Tiles | เกมที่ชนะ (วางคำ ≥ 3 ตา) | 1 / 10 / 30 |
   | ห้องแข่งคำศัพท์ | ได้ที่ 1 ในห้อง ≥ 2 คน (`user_mode_stats` — **เริ่มนับตั้งแต่อัปเดตนี้** เพราะระบบเดิมไม่บันทึกผลห้องแข่ง) | 1 / 10 / 30 |
   | Streak | `user_streaks.best` | 7 / 30 / 100 |
   - โหมดที่มีฉายาของตัวเองอยู่แล้วไม่ซ้ำ: Ranked · World Raid · IPA Quest · Boss Challenge / Frost Giant
   - ตรวจและให้ฉายาเมื่อ: เปิดรายการฉายา · `GET /api/titles/unseen` (หน้าเว็บเรียกตอนเปิดแอป เปลี่ยนหน้า กลับมาที่แท็บ · เว้น ≥ 20 วิ) · จบห้องแข่ง (ได้ที่ 1)
     ผลที่เล่นไว้ก่อนอัปเดตนับย้อนหลัง (ยกเว้นห้องแข่ง) · ฉายาที่ได้ไม่ถูกถอด · ได้ครั้งแรก → ตั้งเป็นฉายาโหมดที่แสดง (ไม่ทับที่ผู้เล่นเลือกเอง)
   - ลำดับอัตโนมัติ: admin → ipa → shop → ranked → raid → boss → **mode** → level — **ผู้เล่นเดิมที่ตั้งฉายาแบบ "อัตโนมัติ" และมีผลงานถึงเกณฑ์ จะเห็นฉายาโหมดแทนฉายาขั้นตามเลเวล** (เลือกกลับได้ที่โปรไฟล์ → ฉายา)
   - **ฉายาลับ 8 แบบ** (`SECRETS` ใน `config/modeTitles.js` · style `secret` · เก็บในตารางเดียวกัน key `mode:secret-*`) — ก่อนได้ API ส่งแค่ `{ owned: false }` (ไม่มีชื่อ/เงื่อนไข/คำใบ้/ความคืบหน้า) · ได้แล้วจึงส่งชื่อ + เงื่อนไข · แจ้ง "ปลดล็อกฉายาลับ!" · ตรวจเฉพาะตอนตรวจครบทุกโหมด
     | id | ชื่อ | เงื่อนไข (ลับ — ห้ามใส่ในหน้าเว็บ/ประกาศ) |
     |---|---|---|
     | secret-polymath | The Polymath | ฉายาขั้นทองครบ 5 โหมด |
     | secret-wanderer | Grand Wanderer | มีฉายาประจำโหมดครบ 18 โหมด |
     | secret-dictionary | Living Dictionary | จำคำศัพท์ได้ 5,000 คำ |
     | secret-flawless | Flawless Examinee | สอบจำลอง TGAT1/A-Level ได้ 100 เต็ม |
     | secret-titan | Titan Toppler | ชนะ Atlas (บอทยาก) ใน Word Tiles ห่าง ≥ 100 คะแนน |
     | secret-virtuoso | Tile Virtuoso | วางคำตาเดียว ≥ 90 คะแนนใน Word Tiles |
     | secret-unbreakable | Unbreakable | Endless 200 คะแนนในรอบเดียว |
     | secret-eternal | Eternal Flame | Streak 365 วัน |
   - API: `GET /api/titles` (+ `secrets[]` · + `mode:<id>` ใน items · `modeNext` 4 ฉายาที่ใกล้ได้พร้อมค่าปัจจุบัน) · `POST /api/titles/equip { key: 'mode:<id>' }` (ยังไม่ได้ = 403) · `/unseen` รวมฉายาโหมด
0. **เกมใหม่ Word Tiles** (เกมเรียงคำบนกระดาน · แนวเดียวกับเกมต่อคำบนกระดาน แต่ชื่อ กติกาเสริม ค่าตัวอักษร จำนวนตัว และตำแหน่งช่องพิเศษ ออกแบบเองทั้งหมด — ไม่ใช้ชื่อหรือของของเกมการค้า)
   - กระดาน 11×11 · ถุง 80 ตัว (ตัวว่าง 2) · มือ 7 ตัว · ช่องพิเศษ 2L/3L/2W/3W สมมาตร · ช่องกลาง ★ = 2W · ใช้ครบ 7 ตัว +30
   - จบเกม: ถุงหมด+วางหมดมือ (ได้ค่าตัวในมืออีกฝ่าย) · ไม่มีใครได้คะแนน 6 ตาติดกัน (หักค่าตัวในมือ) · ยอมแพ้ · ขอชนะเมื่ออีกฝ่ายไม่เล่นเกิน 72 ชม. (เกมกับเพื่อน)
   - **คลังคำ** `data/wordtiles/words.txt` 68,874 คำ จาก SCOWL ขนาด 60 (แพ็กเกจ npm `wordlist-english` 1.2.1 · MIT · รายการคำอนุญาตใช้/แจกจ่ายได้ — สำเนาลิขสิทธิ์ `data/wordtiles/SCOWL-COPYRIGHT.txt` ต้องแนบไปด้วยเสมอ)
     สร้างด้วย `python3 -I scripts/wordtiles/build_words.py <โฟลเดอร์ package>` · ตัดคำหยาบ/ทางเพศ/เหยียด/ด่าคน 402 คำ (นโยบายเดียวกับตัวกรองแชท) · ตัดอักษรย่อไม่มีสระ · คำ 2 ตัวเฉพาะที่คัดไว้
   - **บอท** (`services/wordtiles/bot.js`): หาท่าทั้งหมดด้วย anchor + cross-check · ง่าย (คำพื้นฐาน ≤ 6 ตัว · เลือกท่ากลาง ๆ) · ปกติ (สุ่มกลุ่มบน 40%) · ยาก (คะแนนสูงสุด + ดูตัวที่เหลือ) · ตัวว่าง ≤ 1 ตัว/ตา · จำกัดเวลา 1.5 วิ
     trie ของคลังคำโหลดครั้งแรกที่มีเกมกับบอท (~200 ms · หน่วยความจำ ~50 MB)
   - **ความปลอดภัย:** เซิร์ฟเวอร์ตรวจทุกท่า (ตัวในมือ · กติกา · คลังคำ · คะแนน) · ล็อกแถวเกม · ถุง/ตัวในมืออีกฝ่ายไม่ถูกส่ง · ชวนได้เฉพาะเพื่อน · ผู้ที่บล็อกกันเข้าเกมเดียวกันไม่ได้ · ไม่มีแชทในเกม
   - **EXP** (เหตุผล `wordtiles` · เพดาน 300/วัน) ตอนจบเกม เฉพาะผู้ที่วางคำ ≥ 3 ตา: คะแนน ÷ 5 (สูงสุด 40) + โบนัสชนะ (เพื่อน 20 · บอท 5/15/25 · เสมอครึ่ง) · ยอมแพ้ไม่ได้โบนัส · ผู้ที่หายไปจนถูกขอชนะไม่ได้ EXP
   - API `/api/wordtiles`: `GET /` · `POST /bot` · `POST /friend` · `POST /join` · `GET /games/:id` · `POST /games/:id/preview|move|resign|claim|invite|cancel|decline` · WebSocket `wt:update` / `wt:invite` / `wt:exp`
   - หน้าเว็บ `#/wordtiles` (`public/js/wordtiles.js`, `public/css/wordtiles.css`) · การ์ดในหน้าเล่น · ภาพประกอบใหม่ `il-wordtiles`
1. **ฉายาล้มบอส 17 แบบ** (`config/bossTitles.js` · `services/bossTitles.js`) — ชื่ออังกฤษ · แยกจาก Achievement · ได้จากข้อมูลการเล่นจริงเท่านั้น
   | แหล่ง | ข้อมูลที่ใช้ตัดสิน | ฉายา |
   |---|---|---|
   | Boss Challenge เส้นทางเรียน | `assessments` kind `boss` passed | A1 … C2 Boss Breaker · ครบ 6 ระดับ = Path Conqueror |
   | Frost Giant (คริสต์มาส 2026) | `xmas_wins` kind `boss` (นับวันไม่ซ้ำ) | 1 Frost Breaker · 7 Frost Giant Hunter · 20 Winter Legend |
   | ผู้พิทักษ์ Ranked | `ranked_matches` promotion/apex · `finished` · ผู้เล่นชนะ · **ไม่อยู่ใน `ranked_integrity_flags`** · นับตัวไม่ซ้ำ | 1 Guardian Breaker · 4 Gatekeeper Slayer · 8 Guardian Conqueror · ชนะ Solari = Sun Challenger |
   | World Raid | `raid_contributions` ของบอสสถานะ `defeated`/`settled` ที่ `correct ≥ minCorrectForReward` | 5 Raid Veteran · 20 Raid Champion · 50 Raid Legend |
   - ตรวจทันทีหลัง: ส่ง Boss Challenge ที่ผ่าน · ชนะ Frost Giant · จบด่านผู้พิทักษ์/Apex · กดรับรางวัล Raid (ทำงานหลัง COMMIT · ผิดพลาดไม่กระทบเกม)
   - ตรวจซ้ำทุกครั้งที่เปิดรายการฉายา / `GET /api/titles/unseen` → ผู้ที่เคยล้มบอสไว้ก่อนอัปเดตได้ฉายาย้อนหลัง
   - ฉายาที่ได้แล้วไม่ถูกถอดคืน · ได้ฉายาล้มบอสครั้งแรก → ตั้งเป็นฉายาล้มบอสที่แสดง (ไม่ทับฉายาที่ผู้เล่นเลือกเองหรือ "ไม่แสดง")
   - ลำดับอัตโนมัติ: admin → ipa → shop → ranked → raid → **boss** → level
   - API: `GET /api/titles` (+ `boss:<id>` ใน items · `bossNext` 3 ฉายาที่ยังไม่ได้พร้อมวิธีได้) · `POST /api/titles/equip { key: 'boss:<id>' }` (ยังไม่ได้ = 403) · `GET /api/titles/unseen` (แจ้งครั้งเดียว)
   - หน้าเว็บ: ป้าย style `boss` (ดาบไขว้ ม่วง-ทอง) / `frost` (เกล็ดหิมะ ฟ้า) · ข้อความแจ้งเมื่อได้ฉายาใหม่ (ตอนเปิดแอป เปลี่ยนหน้า กลับมาที่แท็บ · เว้น ≥ 20 วิ)
   - แชทโลกยังส่งเฉพาะ `{ name, style }` ของฉายา
2. **TGAT1 ระดับ 4 · ขั้นสูงสุด** — `data/tcas/tgat1/TG1-S9.json`, `TG1-S10.json` (60 ข้อ/ชุด · โครงสร้างเดียวกับชุดอื่น)
   - สร้างจาก `scripts/tcas/tgat_l4/` (`content_s9.py`, `content_s10.py`, `build.py`) · เนื้อหาเขียนใหม่ทั้งหมด (ไม่คัดลอกข้อสอบจริง)
   - ผ่าน `scripts/tcas/validate.js` (รองรับระดับ 1–4) + crossCheck ไม่ซ้ำข้ามชุด
   - **การตรวจ:** AI 2 ตัวแยกทำโดยไม่เห็นเฉลย (คนละตัวกับผู้เขียน) ตอบตรงเฉลย 60/60 ทั้งสองชุด ไม่มีข้อที่ไม่แน่ใจ — ตามวิธีที่เจ้าของเลือก · **ยังไม่ได้ตรวจโดยครูผู้สอน**
   - EXP 22/ข้อ · สอบจำลองครั้งแรก 150 · แนะนำ ("พร้อมแล้ว") หลังสอบจำลองระดับ 3 ได้ 60+ · ไม่ล็อก

## Migration
- `108_mode_titles.sql`: ตาราง `user_mode_titles`, `user_mode_stats` + `users.mode_title` + ดัชนี `crossword_solves (user_id)` — เพิ่มอย่างเดียว · ย้อน: `108_mode_titles_down.sql`
- `107_wordtiles.sql`: ตาราง `wt_games`, `wt_players`, `wt_moves`, `wt_invites` — เพิ่มอย่างเดียว · ย้อน: `107_wordtiles_down.sql`
- `106_boss_titles.sql`: ตาราง `user_boss_titles (user_id, title_id, granted_at, seen_at)` + `users.boss_title` — เพิ่มอย่างเดียว ไม่แตะข้อมูลเดิม
- ย้อน: `106_boss_titles_down.sql` (ลบเฉพาะตาราง/คอลัมน์ใหม่) · ผู้ที่ตั้ง `title_pref = 'boss'` จะกลับไปแสดงแบบอัตโนมัติ

## หมายเหตุ
- ชื่อฉายาเป็นภาษาอังกฤษตามที่ตกลง · id ที่ปล่อยแล้วห้ามเปลี่ยน/ลบ
- Frost Giant มีเฉพาะช่วงกิจกรรม (25 พ.ย. 2569 – 1 ม.ค. 2570) — Winter Legend ต้องชนะ 20 วันในช่วงนี้
