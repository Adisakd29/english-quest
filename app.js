/*
  สร้างและตั้งค่า Express app (แยกออกจากการเปิดพอร์ต)
  เพื่อให้ไฟล์ทดสอบ require แอปมาทดสอบได้โดยไม่ต้องเปิดเซิร์ฟเวอร์จริง
  ส่วนการ listen และ WebSocket อยู่ใน server.js
*/
require('dotenv').config();
const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const compression = require('compression');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const path = require('path');
const pkg = require('./package.json');
const { securityHeaders, httpsOnly } = require('./utils/security');

const authRoutes = require('./routes/auth');
const wordsRoutes = require('./routes/words');
const progressRoutes = require('./routes/progress');
const translateRoutes = require('./routes/translate');
const leaderboardRoutes = require('./routes/leaderboard');
const chatRoutes = require('./routes/chat');
const notificationRoutes = require('./routes/notifications');
const changelogRoutes = require('./routes/changelog');
const eventRoutes = require('./routes/events');
const grammarRoutes = require('./routes/grammar');
const grammarLearnRoutes = require('./routes/grammarLearn');
const friendsRoutes = require('./routes/friends');
const mistakesRoutes = require('./routes/mistakes');
const adminRoutes = require('./routes/admin');
const placementRoutes = require('./routes/placement');
const pathRoutes = require('./routes/path');
const assessmentRoutes = require('./routes/assessments');
const vocabRoutes = require('./routes/vocab');
const c2Routes = require('./routes/c2');
const toeicRoutes = require('./routes/toeic');
const tcasRoutes = require('./routes/tcas');   // v1.19.0 ติวสอบ TGAT1 / A-Level
const drawRoutes = require('./routes/draw');   // v1.20.0 วาดทายศัพท์
const cosmeticsRoutes = require('./routes/cosmetics');   // v1.21.0 กรอบ + รางวัลเลเวล
const titlesRoutes = require('./routes/titles');   // v1.36.0 ระบบฉายา (เลือกฉายาที่แสดง · ฉายาเฉพาะผู้ดูแลระบบ)
const endlessRoutes = require('./routes/endless');       // v1.21.0 ทายศัพท์ไม่รู้จบ
const speakRoutes = require('./routes/speak');   // ฝึกพูด / ออกเสียง (Speaking)
const avatarRoutes = require('./routes/avatar');
const profileRoutes = require('./routes/profile');   // v1.8.0 Public Profile + Privacy   // v1.8.0 Avatar / Coin / Achievement
const rankedRoutes = require('./routes/ranked');
const moderationRoutes = require('./routes/moderation');   // v1.16.0 การกลั่นกรองแชท (แยกจาก EnglishQuest World ที่ถูกนำออก)
const lobbyRoutes = require('./routes/lobby');             // v1.16.0 หน้าหลักแบบ Game Lobby
const flashcardRoutes = require('./routes/flashcards');
const adminEventCarouselRoutes = require('./routes/adminEventCarousel');   // v1.17.0 Event Carousel (ผู้ดูแล)   // v1.17.0 Flashcard ดาวน์โหลด
const adminUsersRoutes = require('./routes/adminUsers');   // v1.11.0 ผู้ดูแลผู้ใช้ (บัญชีทดสอบ · ประวัติ) + แดชบอร์ดการเรียน (เดิมอยู่ในสมาชิก Premium ที่ยกเลิกแล้ว)
const workRoutes = require('./routes/work');               // v1.10.0 ภาษาอังกฤษเพื่อการทำงาน (v1.11.0 เปิดให้ทุกคน)
const themeVocabRoutes = require('./routes/themeVocab');   // v1.12.0 หมวดคำศัพท์ตามเทศกาล (ฮาโลวีน · ลอยกระทง)
const wordAtlasRoutes = require('./routes/wordAtlas');     // v1.14.0 Word Atlas — คลังคำศัพท์ A–Z
const worldChatRoutes = require('./routes/worldChat');     // v1.15.0 แชทโลก — ทุกคนพิมพ์คุยกันได้
const calmRoutes = require('./routes/calm');               // v1.41.0 จุดพักใจ (ล็อบบี้สาธารณะ · เลเวลใจสงบ)
const streakRoutes = require('./routes/streak');           // v1.18.0 Learning Streak

function createApp() {
  const app = express();

  // บน Railway คำขอผ่าน reverse proxy 1 ชั้น — เชื่อ proxy ชั้นเดียว
  // เพื่อให้ req.ip และ rate limit อ่าน IP ผู้ใช้จริงได้ถูกต้อง
  // v1.18.4 ปรับได้ด้วย TRUST_PROXY (จำนวนชั้น proxy) เช่น ใส่ Cloudflare หน้า Railway = 2 · ถ้าตั้งผิด IP ผู้ใช้ปลอมได้
  const hops = Number(process.env.TRUST_PROXY);
  app.set('trust proxy', Number.isInteger(hops) && hops >= 0 ? hops : 1);

  app.use(httpsOnly);
  /* v1.40.0 โดเมนหลักของเว็บ (ไม่บังคับ): ตั้ง CANONICAL_HOST=www.example.com แล้วคำขอหน้าเว็บ (GET/HEAD ที่ไม่ใช่ /api/)
     ที่เข้ามาทางโดเมนของ Railway (*.up.railway.app) จะถูกส่งต่อแบบ 301 ไปโดเมนหลัก — Google เห็นเว็บเดียว ไม่ซ้ำสองโดเมน
     /api/ ไม่ส่งต่อ (แอปที่เปิดค้างไว้ยังเรียกได้) · ไม่ตั้ง/รูปแบบผิด = ปิด
     หมายเหตุ: ผู้เล่นต้องเข้าสู่ระบบใหม่หนึ่งครั้งบนโดเมนใหม่ (โทเคนเก็บแยกตามโดเมนในเบราว์เซอร์) — ดู docs/DEPLOY_v1.40.0.md */
  app.use((req, res, next) => {
    const want = String(process.env.CANONICAL_HOST || '').trim().toLowerCase();
    if (!want || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(want) || /\.up\.railway\.app$/.test(want)) return next();
    const host = String(req.hostname || '').toLowerCase();
    if (host === want || !/\.up\.railway\.app$/.test(host)) return next();
    if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path.startsWith('/api/')) return next();
    return res.redirect(301, `https://${want}${req.originalUrl.slice(0, 2000)}`);
  });
  app.use(securityHeaders);
  app.use(cors());
  // แนบสลิป: รูปหลังย่อในเบราว์เซอร์ ≤ 1 MB (base64 ~1.4 MB) — เพิ่มเพดานเฉพาะ endpoint นี้
  // v1.17.0: อัปโหลดแบนเนอร์กิจกรรม (ผู้ดูแล) ใช้ตัวอ่าน JSON ของตัวเอง (≤ 1MB) — เส้นทางอื่นจำกัด 250kb เหมือนเดิม
  const jsonBody = express.json({ limit: '250kb' });
  app.use((req, res, next) => (req.path === '/api/admin/event-carousel/upload' ? next() : jsonBody(req, res, next)));
  app.use(cookieParser());

  // v1.10.0: จำกัดคำขอต่อ IP สำหรับ API ที่เดิมไม่มีเพดาน (คำนวณหนัก/ให้ EXP) — 240 ครั้ง/นาที
  app.use(['/api/progress', '/api/grammar', '/api/leaderboard', '/api/vocab', '/api/assessments'],
    require('./utils/rateLimit').ipLimit({ limit: 240, windowMs: 60 * 1000 }));
  app.use(require('./middleware/adminAudit').adminAudit);   // v1.18.4 บันทึกการกระทำของผู้ดูแล (audit_logs)
  app.use('/api/auth', authRoutes);
  app.use('/api/words', wordsRoutes);
  app.use('/api/progress', progressRoutes);
  app.use('/api/translate', translateRoutes);
  app.use('/api/leaderboard', leaderboardRoutes);
  app.use('/api/grammar', grammarRoutes);
  app.use('/api/gl', grammarLearnRoutes);   // ระบบเรียนแกรมม่า A1–C1
  app.use('/api/lesson', require('./routes/lesson'));   // v1.10.0 Phase 2: บทเรียนคำศัพท์ v2 (เซิร์ฟเวอร์เก็บเฉลย)
  app.use('/api/studio', require('./routes/studio'));   // v1.10.0 Phase 3: Writing Studio + ผู้ช่วยค้นคำตอบ (ไม่ใช้ AI)
  app.use('/api/graded', require('./routes/graded'));   // v1.10.0 Phase 5: Graded Reading & Listening
  app.use('/api/realtime', require('./routes/realtime')); // v1.10.0 Phase 5: ตั๋ว WebSocket (JWT ไม่อยู่ใน URL)
  app.use('/api/friends', friendsRoutes);
  app.use('/api/mistakes', mistakesRoutes);
  app.use('/api/admin/event-carousel', adminEventCarouselRoutes);   // v1.17.0 ก่อน /api/admin
  app.use('/api/admin/world', (_req, res) => res.status(410).json({ error: 'EnglishQuest World ปิดให้บริการแล้ว', code: 'WORLD_REMOVED' }));   // v1.16.0 ก่อน /api/admin (ด่านสิทธิ์ผู้ดูแล)
  app.use('/api/admin/users', adminUsersRoutes.admin);   // ก่อน /api/admin
  app.use('/api/admin/raid', require('./routes/raid').admin);   // v1.27.0 ก่อน /api/admin · จัดการ World Raid (ผู้ดูแลเท่านั้น · Audit Log)
  app.use('/api/admin/supporters', require('./routes/supporters').admin);   // v1.28.0 ก่อน /api/admin · บอร์ดผู้สนับสนุน (ผู้ดูแลเท่านั้น · Audit Log)
  app.use('/api/admin/ipa-quest', require('./routes/ipaQuest').admin);   // v1.34.0 ก่อน /api/admin · Content Audit ของ IPA Quest (ผู้ดูแลเท่านั้น)
  app.use('/api/admin/new-year', require('./routes/newyear').admin);   // v1.43.0 ก่อน /api/admin · ตั้งค่ากิจกรรมปีใหม่ 2570 (ผู้ดูแลเท่านั้น)
  app.use('/api/admin/christmas', require('./routes/christmas').admin);   // v1.25.0 ก่อน /api/admin · ตั้งค่าคริสต์มาส (ผู้ดูแลเท่านั้น)
  app.use('/api/admin/moderation', moderationRoutes.admin);   // ก่อน /api/admin (router ผู้ดูแลคำศัพท์มีด่านโหมด Oxford)
  app.use('/api/admin', adminRoutes);
  app.use('/api/supporters', require('./routes/supporters').pub);   // v1.28.0 บอร์ดผู้สนับสนุน
  app.use('/api/moderation', moderationRoutes.me);
  app.use('/api/lobby', lobbyRoutes);
  app.use('/api/flashcards', flashcardRoutes);   // v1.17.0 Flashcard ดาวน์โหลด
  // v1.16.0: EnglishQuest World ถูกนำออก — ลิงก์/แอปเวอร์ชันเก่าที่เรียก API เดิมได้ 410 พร้อมข้อความ (ไม่ใช่ 404 เงียบ)
  const worldGone = (_req, res) => res.status(410).json({ error: 'EnglishQuest World ปิดให้บริการแล้ว', code: 'WORLD_REMOVED' });
  app.use('/api/world', worldGone);
  app.use('/api/placement', placementRoutes);
  app.use('/api/path', pathRoutes);
  app.use('/api/assessments', assessmentRoutes);
  app.use('/api/vocab', vocabRoutes);
  app.use('/api/dashboard', adminUsersRoutes.dashboard);   // แดชบอร์ดการเรียน — ทุกคน (v1.11.0)
  app.use('/api/work', workRoutes);
  app.use('/api/theme-vocab', themeVocabRoutes);
  app.use('/api/word-atlas', wordAtlasRoutes);
  app.use('/api/world-chat', worldChatRoutes);
  app.use('/api/calm', calmRoutes);
  app.use('/api/streak', streakRoutes);
  app.use('/api/christmas', require('./routes/christmas').me);
  app.use('/api/new-year', require('./routes/newyear').me);   // v1.43.0 New Year Festival 2570 — A New Chapter   // v1.25.0 กิจกรรมคริสต์มาส 2026
  app.use('/api/season', require('./routes/season').apiRouter());   // v1.18.0 ธีมตามฤดูกาล (ไม่ต้องล็อกอิน)
  app.use('/api/tcas', tcasRoutes);       // v1.19.0 ติวสอบ TCAS (TGAT1 / A-Level ภาษาอังกฤษ)
  app.use('/api/draw', drawRoutes);       // v1.27.0 วาดทายศัพท์นำออกแล้ว: 410 MODE_REMOVED (ผู้ดูแลยังดูหลักฐานรายงานเก่าได้)
  app.use('/api/raid', require('./routes/raid').router);   // v1.27.0 World Raid Boss
  app.use('/api/crossword', require('./routes/crossword'));   // v1.29.0 Crossword เล่นกับเพื่อน (Co-op)
  app.use('/api/daily-crossword', require('./routes/dailyCrossword'));   // v1.29.0 Daily Crossword (ด่านประจำวัน)
  app.use('/api/wordtiles', require('./routes/wordtiles'));   // v1.39.0 Word Tiles เกมเรียงคำบนกระดาน (บอท / เพื่อน)
  app.use('/api/ipa', require('./routes/ipa'));   // v1.30.0 ฝึกออกเสียงตาม IPA (API เดิมยังอยู่ · หน้าเว็บย้ายไป IPA Quest)
  app.use('/api/ipa-quest', require('./routes/ipaQuest').router);   // v1.34.0 IPA Quest 2.0
  app.use('/api/online', require('./routes/online'));   // v1.30.0 รางวัลออนไลน์ประจำวัน
  app.use('/api/phrases', require('./routes/phrases'));   // v1.32.0 Collocations + Phrasal Verbs
  app.use('/api/ad-boost', require('./routes/adBoost'));   // v1.31.0 ดูโฆษณาแลก EXP x2 (ปิดจนกว่าจะตั้ง ADS_REWARDED_UNIT)
  app.use('/api/picture-quest', require('./routes/pictureQuest'));   // v1.30.0 Picture Quest (แตะภาพ พิมพ์ศัพท์)
  app.use('/api/cosmetics', cosmeticsRoutes);   // v1.21.0 กรอบโปรไฟล์/กรอบแชท · รางวัลทุก 10 เลเวล
  app.use('/api/titles', titlesRoutes);
  app.use('/api/endless', endlessRoutes);       // v1.21.0 ทายศัพท์ไม่รู้จบ (Endless)
  app.use('/api/toeic', toeicRoutes);     // TOEIC-style Practice (Listening Part 1 · Practice / Mock)
  app.use('/api/speak', speakRoutes);     // Speaking: ฝึกพูด/ออกเสียง · ฟังแล้วพิมพ์
  app.use('/api/c2', c2Routes);           // คำศัพท์ C2 (บทเรียน 12 ขั้น · Challenge · ความคืบหน้า)
  app.use('/api/avatar', avatarRoutes.avatar);
  app.use('/api/coins', avatarRoutes.coins);
  app.use('/api/achievements', avatarRoutes.achievements);
  app.use('/api/profile', profileRoutes.profile);
  app.use('/api/privacy', profileRoutes.privacy);
  app.use('/api/ranked', rankedRoutes);
  app.use('/api/chat', chatRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/changelog', changelogRoutes);
  app.use('/api/events', eventRoutes.events);
  app.use('/api/themes', eventRoutes.themes);

  app.get('/api/health', (_req, res) => res.json({ ok: true, version: pkg.version }));
  // รับรายงานการละเมิด CSP (โหมด report) — บันทึก log สั้น ๆ ไว้ตรวจก่อนเปิด enforce · ไม่เก็บข้อมูลส่วนตัว
  app.post('/api/csp-report',
    require('./utils/rateLimit').ipLimit({ limit: 60, windowMs: 60 * 1000 }),
    express.json({ type: ['application/csp-report', 'application/json', 'application/reports+json'], limit: '20kb' }),
    (req, res) => {
      const r = (req.body && (req.body['csp-report'] || (Array.isArray(req.body) && req.body[0] && req.body[0].body))) || {};
      const d = String(r['violated-directive'] || r.effectiveDirective || r['effective-directive'] || '').slice(0, 60);
      const u = String(r['blocked-uri'] || r.blockedURL || '').slice(0, 160);
      if (d) console.warn(`[csp] ${d} ${u}`);
      res.status(204).end();
    });

  // เสิร์ฟหน้าเว็บ (frontend) แบบ static จากโฟลเดอร์ public
  // บีบอัด gzip/brotli ทุกคำตอบที่เป็นข้อความ (JS 164KB / CSS 116KB เดิมส่งแบบไม่บีบอัดไปมือถือ)
  app.use(compression());

  // Service Worker ประทับเวอร์ชัน (hash ของไฟล์หน้าเว็บ) -> deploy ใหม่ = sw.js เปลี่ยน = เบราว์เซอร์รู้ว่ามีอัปเดต
  const swSource = fs.readFileSync(path.join(__dirname, 'public', 'sw.js'), 'utf8');
  const buildHash = crypto.createHash('sha256');
  ['index.html', 'js/app.js', 'js/graphics.js', 'css/style.css', 'css/theme-auto.css', 'css/theme.css', 'css/theme-dark.css', 'css/visual.css', 'css/ranked.css', 'js/ranked.js', 'js/audio.js', 'assets/audio/manifest.json', 'assets/npcs/npcs.svg', 'assets/guardians/guardians.svg',
    'assets/icons/icons.svg', 'assets/illustrations/illustrations.svg', 'assets/mascot/mascot.svg', 'assets/avatars/avatars.svg', 'assets/badges/badges.svg', 'js/c2.js', 'css/c2.css', 'css/theme-astronomy.css', 'js/astro-fx.js', 'js/toeic.js', 'css/toeic.css', 'js/toeic2.js', 'css/toeic2.css', 'js/toeic34.js', 'css/toeic34.css', 'js/toeic5.js', 'css/toeic5.css', 'js/toeicfull.js', 'css/toeicfull.css', 'js/toeic6.js', 'css/toeic6.css', 'js/toeic7.js', 'css/toeic7.css', 'js/speak.js', 'js/speak-score.js', 'css/speak.css', 'js/avatar.js', 'css/avatar.css', 'js/avatar3d.js', 'js/lobby.js', 'css/lobby.css', 'js/eventcarousel.js', 'css/eventcarousel.css', 'js/worldchat.js', 'css/worldchat.css', 'js/streak.js', 'css/streak.css', 'js/season.js', 'js/podium.js', 'css/podium.css', 'js/flashcards.js', 'css/flashcards.css'].forEach((f) => {
    try { buildHash.update(fs.readFileSync(path.join(__dirname, 'public', f))); } catch (_) { /* ไม่มีไฟล์ */ }
  });
  // แทนที่ตรงค่าคงที่ 'BUILD' (ไม่ใช่ตำแหน่งแรกของคำ — คอมเมนต์ในไฟล์ก็มีคำนี้)
  const swBody = swSource.replace("const BUILD = '__BUILD__';", `const BUILD = '${buildHash.digest('hex').slice(0, 12)}';`);
  if (swBody === swSource) console.error('[sw] ประทับเวอร์ชัน Service Worker ไม่สำเร็จ');
  // v1.31.0 ads.txt (ยืนยันสิทธิ์ขายโฆษณากับ Google) — ตั้งข้อความใน ADS_TXT เช่น "google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0" · ไม่ตั้ง = 404
  app.get('/ads.txt', (_req, res) => {
    const t = String(process.env.ADS_TXT || '').trim();
    if (!t || !/^[\x20-\x7E\n\r]{1,4000}$/.test(t)) return res.status(404).type('text/plain').send('');
    res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send(`${t.replace(/\\n/g, '\n')}\n`);
  });
  app.get('/sw.js', (_req, res) => {
    res.set({ 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/' });
    res.send(swBody);
  });
  // ภาพ/เสียงข้อสอบ TOEIC-style: ชื่อไฟล์เสียงมี contentHash (เปลี่ยนข้อความ = ไฟล์ใหม่) -> cache นานได้
  app.use('/assets/toeic', express.static(path.join(__dirname, 'public', 'assets', 'toeic'), { maxAge: '7d' }));
  // 3D Avatar: GLB ชื่อไฟล์มี hash -> cache ได้ยาว · three.js เรียกด้วย ?v=<เวอร์ชัน>
  app.use('/assets/avatar3d', express.static(path.join(__dirname, 'public', 'assets', 'avatar3d'), { maxAge: '30d', immutable: true }));
  app.use('/vendor', express.static(path.join(__dirname, 'public', 'vendor'), { maxAge: '30d', immutable: true }));
  // v1.30.0 ภาพนิ่งของบอส Raid ที่ประกอบจากชิ้นส่วน (Lv11+) — สร้างจากเลเวลเท่านั้น (ไม่มีข้อมูลผู้ใช้) · ผลลัพธ์คงที่ต่อเลเวล จึง cache ได้นาน
  app.get('/img/raid/gen/:level.svg', (req, res) => {
    const PB = require('./config/raidProcBoss'); const RB = require('./config/raidBosses');
    const lv = Number(req.params.level);
    const b = Number.isInteger(lv) && lv <= 10000000 ? PB.procBoss(lv, RB.FAMILIES.filter((f) => f.ready).length + 1) : null;
    if (!b) return res.status(404).end();
    res.set('Content-Type', 'image/svg+xml; charset=utf-8').set('Cache-Control', 'public, max-age=2592000, immutable').set('X-Content-Type-Options', 'nosniff')
      .set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'").send(PB.artSvg(b));
  });
  require('./routes/season').mount(app);   // v1.18.0 ไอคอน/โลโก้ตามฤดูกาล (ก่อน static: /manifest.webmanifest)
  /* v1.31.0 ยืนยันเว็บไซต์กับ AdSense: ตั้ง ADSENSE_CLIENT=ca-pub-xxxxxxxxxxxxxxxx → ใส่ <meta name="google-adsense-account"> ในหน้าแอป
     (รหัสนี้แสดงบนเว็บอยู่แล้ว ไม่ใช่ความลับ) · ไม่ตั้ง/รูปแบบผิด = ส่ง index.html เดิมทุกตัวอักษร · ไม่โหลดสคริปต์โฆษณา */
  const adsenseClient = () => { const c = String(process.env.ADSENSE_CLIENT || '').trim(); return /^ca-pub-\d{10,20}$/.test(c) ? c : null; };
  /* v1.40.0 หน้าแรก: แทรกเนื้อหาสาธารณะ (คำอธิบายเว็บ ตัวอย่างบทเรียน ลิงก์บทเรียน) ใต้ฟอร์มเข้าสู่ระบบ — ให้ Google และผู้เยี่ยมชมอ่านได้โดยไม่ต้องล็อกอิน
     สร้างใหม่เมื่อรายการบทเรียนที่ตรวจแล้วหรือ ADSENSE_CLIENT เปลี่ยน · ไม่มีข้อมูลผู้ใช้ (ทุกคนได้ HTML เดียวกัน) */
  let indexCache = null;
  const publicPages = require('./routes/publicPages');
  const sendIndex = (res) => {
    const c = adsenseClient();
    let home = '';
    try { home = publicPages.homeSection(); } catch (err) { console.error('[index] สร้างเนื้อหาหน้าแรกไม่ได้', err.message); }
    const key = `${c || ''}|${home.length}|${require('crypto').createHash('sha1').update(home).digest('hex')}`;
    if (!indexCache || indexCache.key !== key) {
      let html = require('fs').readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
      if (c) html = html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n<meta name="google-adsense-account" content="${c}" />`);
      html = html.replace('<!--EQ_PUBLIC_HOME-->', home);
      indexCache = { key, html };
    }
    return res.type('html').set('Cache-Control', 'no-cache').send(indexCache.html);
  };
  app.use(publicPages.router);   // v1.33.0 หน้าสาธารณะไม่ต้องล็อกอิน (/about /learn /privacy /robots.txt /sitemap.xml)
  app.get(['/', '/index.html'], (req, res) => sendIndex(res));   // v1.40.0 ทุกครั้ง (มีเนื้อหาหน้าแรกสาธารณะ)
  app.use(express.static(path.join(__dirname, 'public')));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    sendIndex(res);
  });

  // 404 handler สำหรับ API ที่ไม่มีจริง
  app.use('/api', (_req, res) => res.status(404).json({ error: 'ไม่พบ endpoint นี้' }));

  // ตัวจัดการ error รวม — ต้องอยู่ท้ายสุดเสมอ
  // ป้องกันไม่ให้ stack trace (ซึ่งเปิดเผย path ของเซิร์ฟเวอร์) หลุดออกไปหาผู้ใช้
  app.use((err, req, res, _next) => {
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'รูปแบบข้อมูลไม่ถูกต้อง' });
    }
    if (err && err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'ข้อมูลมีขนาดใหญ่เกินไป' });
    }
    console.error('[server/error]', err && err.stack ? err.stack : err);
    if (req.path && req.path.startsWith('/api')) {
      return res.status(500).json({ error: 'เกิดข้อผิดพลาดในระบบ กรุณาลองใหม่' });
    }
    res.status(500).send('เกิดข้อผิดพลาดในระบบ');
  });

  return app;
}

module.exports = { createApp };
