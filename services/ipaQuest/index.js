/*
  IPA Quest 2.0 — เอนจินฝั่งเซิร์ฟเวอร์ (userId จาก token เท่านั้น · เฉลยไม่ออกจากเซิร์ฟเวอร์ก่อนตอบ)
  - หลักสูตร 10 บท × 2 สำเนียง · ด่านที่ยังไม่ผ่านการอนุมัติเนื้อหา = ผู้เล่นเปิดไม่ได้ (แสดง "กำลังตรวจเนื้อหา") และไม่ขวางการปลดล็อกด่านถัดไป
  - รอบเล่นเก็บใน ipaq_runs (Resume ได้) · ขั้น learn → articulation → listen → practice → speak → quiz → result
  - ดาว: < 80% ต้องทบทวน · 80–89 ★ · 90–99 ★★ · 100 ★★★ · ≥ 1 ดาวปลดล็อกด่านถัดไป
  - ทักษะแยกกัน: ความรู้ IPA (knowledge) · การฟัง (listening) · การพูด (speaking: ประเมินได้เฉพาะผู้ให้บริการวัดเสียงจริง)
*/
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const pool = require('../../config/db');
const CFG = require('../../config/ipaQuest');
const C = require('./content');
const Q = require('./questions');
const R = require('./rounds');
const LX = require('./lexicon');
const { grantOnce, mergeGrants } = require('../../utils/exp');

class IpaqError extends Error {
  constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; }
}
const ACCENTS = ['us', 'gb'];
const bkkNow = () => new Date(Date.now() + 7 * 3600 * 1000);
const bkkDay = () => bkkNow().toISOString().slice(0, 10);
function bkkWeek() {
  const d = bkkNow(); const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}-W${String(Math.ceil(((t - y0) / 86400000 + 1) / 7)).padStart(2, '0')}`;
}
const addDays = (n) => { const d = bkkNow(); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const shortKey = (k) => `q${crypto.createHash('sha1').update(k).digest('hex').slice(0, 24)}`;

/* ---------------------------------------------------------------- config (ผู้ดูแลปรับได้) */
let cfgCache = null; let cfgAt = 0;
async function config() {
  if (cfgCache && Date.now() - cfgAt < 30000) return cfgCache;
  const { rows } = await pool.query('SELECT key, value FROM ipaq_config');
  const m = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const exp = { ...CFG.EXP };
  for (const [k, v] of Object.entries(m.exp || {})) {
    if (k in exp && Number.isFinite(Number(v))) exp[k] = Math.max(CFG.EXP_BOUNDS.min, Math.min(CFG.EXP_BOUNDS.max, Math.round(Number(v))));
  }
  const dailyCap = Number.isFinite(Number(m.dailyCap)) ? Math.max(0, Math.min(5000, Math.round(Number(m.dailyCap)))) : CFG.DAILY_CAP;
  const assess = { ...CFG.ASSESS, ...(m.assess && typeof m.assess === 'object' ? m.assess : {}) };
  if (!['none', 'azure'].includes(assess.provider)) assess.provider = 'none';
  for (const k of ['dailyCalls', 'monthlyCalls', 'perUserDaily', 'costMicroPerCall']) assess[k] = Math.max(0, Math.min(1e7, Math.round(Number(assess[k]) || 0)));
  // v1.34.0 เจ้าของระบบให้เผยแพร่โดยไม่ต้องรอผู้ดูแลกดอนุมัติ (เนื้อหาตรวจทานโดย AI แล้ว) — เปิดการบังคับอนุมัติกลับได้ในหน้าผู้ดูแล
  const review = { requireApproval: false, audioAuto: true, ...(m.review && typeof m.review === 'object' ? m.review : {}) };
  review.requireApproval = review.requireApproval === true; review.audioAuto = review.audioAuto !== false;
  cfgCache = { exp, dailyCap, assess, review }; cfgAt = Date.now();
  return cfgCache;
}
function clearCache() { cfgCache = null; apprCache = null; audioCache = null; disabledCache = null; }

/* ---------------------------------------------------------------- การอนุมัติเนื้อหา */
let apprCache = null; let apprAt = 0;
/** Map(levelId → { approved, hash, approvedAt }) · อนุมัติผูกกับ hash: แก้เนื้อหาแล้วต้องอนุมัติใหม่ */
async function approvals() {
  if (apprCache && Date.now() - apprAt < 15000) return apprCache;
  const { rows } = await pool.query("SELECT content_id, content_hash, approved_at FROM content_reviews WHERE content_id LIKE 'ipaq:%'");
  const got = new Map(rows.map((r) => [r.content_id.slice(5), r]));
  const { review } = await config();
  const out = new Map();
  for (const lv of C.LEVELS) {
    const h = C.contentHash(lv); const r = got.get(lv.id);
    const signed = Boolean(r && r.content_hash === h);
    // approved = ผู้เล่นเห็นได้ · signed = ผู้ดูแลกดอนุมัติ hash นี้แล้ว
    out.set(lv.id, { approved: review.requireApproval ? signed : true, signed, hash: h, approvedAt: r ? r.approved_at : null, stale: Boolean(r && r.content_hash !== h) });
  }
  apprCache = out; apprAt = Date.now();
  return out;
}

/* ไฟล์เสียงเดี่ยว: public/audio/ipa/<accent>/<id>.mp3 · ใช้ได้เมื่อผู้ดูแลอนุมัติ hash ของไฟล์ปัจจุบัน */
const AUDIO_DIR = path.join(__dirname, '..', '..', 'public', 'audio', 'ipa');
const fileHash = (accent, id) => {
  const f = path.join(AUDIO_DIR, accent, `${id}.mp3`);
  try { return crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'); } catch (_) { return null; }
};
let AUTO_OK = new Set();
try {
  const rep = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'scripts', 'ipa-quest', 'audio-report.json'), 'utf8'));
  AUTO_OK = new Set(rep.items.filter((x) => x.match && !x.error).map((x) => `${x.accent}:${x.id}`));
} catch (_) { /* ไม่มีรายงาน = ไม่เปิดอัตโนมัติ */ }
let audioCache = null; let audioAt = 0;
async function audioState() {
  if (audioCache && Date.now() - audioAt < 30000) return audioCache;
  const { rows } = await pool.query('SELECT accent, sound_id, file_hash, status FROM ipaq_audio');
  const rec = new Map(rows.map((r) => [`${r.accent}:${r.sound_id}`, r]));
  const { review } = await config();
  const out = {};
  for (const a of ACCENTS) {
    out[a] = new Map();
    for (const s of LX.SOUNDS[a]) {
      const h = fileHash(a, s.id); const r = rec.get(`${a}:${s.id}`);
      // ไม่มีการตั้งค่าจากผู้ดูแล: ใช้ได้อัตโนมัติเมื่อไฟล์ผ่านการตรวจย้อนของ eSpeak (หน่วยเสียงที่ออกตรงกับที่ตั้งใจ)
      const auto = review.audioAuto && AUTO_OK.has(`${a}:${s.id}`);
      out[a].set(s.id, { file: Boolean(h), hash: h, status: !h ? 'missing' : r && r.file_hash === h ? r.status : auto ? 'approved' : 'pending', auto: Boolean(h && !(r && r.file_hash === h) && auto) });
    }
  }
  audioCache = out; audioAt = Date.now();
  return out;
}
async function audioOkFn(accent) {
  const st = (await audioState())[accent];
  return (id) => Boolean(st.get(id) && st.get(id).status === 'approved');
}
let disabledCache = null; let disabledAt = 0;
async function disabledKeys() {
  if (disabledCache && Date.now() - disabledAt < 15000) return disabledCache;
  const { rows } = await pool.query('SELECT question_key FROM ipaq_qstats WHERE disabled');
  disabledCache = new Set(rows.map((r) => r.question_key)); disabledAt = Date.now();
  return disabledCache;
}

/* คำที่ผู้ดูแลตรวจแล้ว (ok/reject) → ดัชนีคำ (โหลดครั้งแรกที่ใช้ และหลังผู้ดูแลแก้) */
let reviewsLoaded = false;
async function loadWordReviews(force = false) {
  if (reviewsLoaded && !force) return;
  const { rows } = await pool.query('SELECT word, accent, status FROM ipaq_word_reviews');
  const m = new Map();
  for (const r of rows) { const x = m.get(r.word) || {}; x[r.accent] = r.status; m.set(r.word, x); }
  LX.setReviewed(m); reviewsLoaded = true; apprCache = null;
}

/* ---------------------------------------------------------------- ตั้งค่า */
async function settings(userId) {
  const r = (await pool.query('SELECT accent, speed FROM ipaq_settings WHERE user_id = $1', [userId])).rows[0];
  return { accent: r ? r.accent : 'us', speed: r ? Number(r.speed) : 1 };
}
async function setSettings(userId, body) {
  const cur = await settings(userId);
  const accent = body.accent === undefined ? cur.accent : body.accent;
  const speed = body.speed === undefined ? cur.speed : Number(body.speed);
  if (!ACCENTS.includes(accent)) throw new IpaqError('BAD_ACCENT', 'เลือกสำเนียง us หรือ gb');
  if (![0.75, 1, 1.25].includes(speed)) throw new IpaqError('BAD_SPEED', 'ความเร็วต้องเป็น 0.75, 1 หรือ 1.25');
  await pool.query(`INSERT INTO ipaq_settings (user_id, accent, speed) VALUES ($1, $2, $3)
    ON CONFLICT (user_id) DO UPDATE SET accent = $2, speed = $3, updated_at = NOW()`, [userId, accent, speed]);
  return { accent, speed };
}
const accentOf = async (userId, q) => (ACCENTS.includes(q) ? q : (await settings(userId)).accent);

/* ---------------------------------------------------------------- เส้นทางเรียน + ปลดล็อก */
async function levelRows(userId, accent) {
  const { rows } = await pool.query('SELECT level_id, stars, best_pct, latest_pct, attempts, passes FROM ipaq_levels WHERE user_id = $1 AND accent = $2', [userId, accent]);
  return new Map(rows.map((r) => [r.level_id, r]));
}
/** สถานะทุกด่านของสำเนียงนี้ (ลำดับเชิงเส้นตามบท) */
async function pathState(userId, accent) {
  await loadWordReviews();
  const [rows, appr] = await Promise.all([levelRows(userId, accent), approvals()]);
  const levels = C.levelsFor(accent);
  let open = true;   // ด่านแรกเปิดเสมอ · ด่านถัดไปเปิดเมื่อด่านก่อนหน้า (ที่อนุมัติแล้ว) ได้ ≥ 1 ดาว
  const out = [];
  for (const lv of levels) {
    const r = rows.get(lv.id); const a = appr.get(lv.id);
    const stars = r ? r.stars : 0;
    const state = !a.approved ? 'review' : open ? (stars > 0 ? 'cleared' : 'open') : 'locked';
    out.push({ id: lv.id, ch: lv.ch, n: lv.order[accent], kind: lv.kind, title: lv.title, titleTh: lv.titleTh, sound: lv.sound || null, contrast: lv.contrast || null,
      symbol: lv.sound ? LX.symOf(accent, lv.sound) : null, pair: lv.contrast ? lv.contrast.map((x) => LX.symOf(accent, x)) : null,
      stars, best: r ? r.best_pct : null, latest: r ? r.latest_pct : null, attempts: r ? r.attempts : 0, state, quizSize: lv.quizSize });
    if (a.approved && open && stars === 0) open = false;
  }
  return out;
}
async function pathView(userId, accentQ) {
  const accent = await accentOf(userId, accentQ);
  const levels = await pathState(userId, accent);
  const chapters = C.CHAPTERS.map((ch) => {
    const ls = levels.filter((l) => l.ch === ch.n);
    return { ...ch, levels: ls, stars: ls.reduce((s, l) => s + l.stars, 0), maxStars: ls.length * 3, cleared: ls.filter((l) => l.stars > 0).length,
      unlocked: ls.some((l) => l.state === 'open' || l.state === 'cleared'), inReview: ls.filter((l) => l.state === 'review').length };
  });
  return { accent, chapters, totals: { levels: levels.length, cleared: levels.filter((l) => l.stars > 0).length, stars: levels.reduce((s, l) => s + l.stars, 0),
    inReview: levels.filter((l) => l.state === 'review').length } };
}

/* ---------------------------------------------------------------- เนื้อหาบทเรียน */
function exampleWords(accent, id, n = 6) {
  const ix = LX.index(accent);
  const list = (ix.bySound.get(id) || []).filter((w) => w.th && !w.supp && LX.hasSoundAll(accent, w, id) && w.units.length <= 6 && ['A1', 'A2'].includes(w.cefr));
  // คำที่เสียงนี้อยู่ต้นคำ (พยัญชนะ) หรือในพยางค์เน้น (สระ) ได้ยินชัดกว่า → มาก่อน แล้วจึงเรียงตามความสั้น
  const score = (w) => { const i = w.ids.indexOf(id); return (i === 0 ? 0 : i === w.ids.length - 1 ? 1 : 2) * 10 + w.units.length; };
  return list.slice(0, 60).sort((a, b) => score(a) - score(b)).slice(0, n).map((w) => ({ word: w.word, ipa: w.ipa, th: w.th }));
}
function pairExamples(accent, a, b, n = 6) {
  const list = (LX.index(accent).pairs.get([a, b].sort().join('|')) || []).filter((p) => p.a.th && p.b.th && !p.a.supp && !p.b.supp);
  const pick = list.slice(0, n);
  return pick.map((p) => (p.sa === a ? [p.a, p.b] : [p.b, p.a])).map(([x, y]) => ({ a: { word: x.word, ipa: x.ipa, th: x.th }, b: { word: y.word, ipa: y.ipa, th: y.th } }));
}
/** ข้อมูลเสียงที่ผู้เล่นเห็น: ข้อความใหม่แสดงเมื่อด่านของเสียงนั้นอนุมัติแล้ว (ไม่งั้นแสดงเฉพาะข้อความเดิมที่เผยแพร่แล้ว) */
function soundView(accent, id, appr, audio) {
  const s = C.soundInfo(accent, id); if (!s) return null;
  const lv = C.LEVELS.find((l) => l.sound === id && l.accents.includes(accent));
  const ok = lv ? appr.get(lv.id).approved : false;
  const old = C.OLD_BY_ID.get(id);
  const view = { ...s, lessonId: lv ? lv.id : null, approved: ok, audio: audio ? audio.get(id).status === 'approved' : false,
    audioNote: SCHWA_AUDIO.has(id) ? `เสียงกักออกเดี่ยว ๆ แทบไม่ได้ยิน ไฟล์จึงออกเป็น /${s.sym}ə/ (มีสระสั้นตาม)` : null };
  if (!ok) {
    view.howTh = old && s.published ? old.howTh : null; view.mistakeTh = old && s.published ? old.mistakeTh : null; view.tipTh = old && s.published ? old.tipTh : null;
    view.accentNote = null; view.articulation = null;
  }
  return view;
}
function lessonContent(lv, accent, appr, audio) {
  const out = { id: lv.id, ch: lv.ch, kind: lv.kind, title: lv.title, titleTh: lv.titleTh, cards: C.cardsFor(lv, accent) };
  if (lv.sound) { out.sound = soundView(accent, lv.sound, appr, audio); out.examples = exampleWords(accent, lv.sound); }
  if (lv.contrast) { out.contrast = lv.contrast.map((id) => soundView(accent, id, appr, audio)); out.pairs = pairExamples(accent, lv.contrast[0], lv.contrast[1]); }
  if (lv.sounds) out.sounds = lv.sounds.map((id) => ({ id, sym: LX.symOf(accent, id) }));
  return out;
}

/* ---------------------------------------------------------------- รอบเล่น */
const SCHWA_AUDIO = new Set(['p', 'b', 't', 'd', 'k', 'g', 'ch', 'jh']);   // ดู scripts/ipa-quest/audio.js
const STAGES = ['learn', 'articulation', 'listen', 'practice', 'speak', 'quiz', 'result'];
const capsOf = (c) => ({ tts: !c || c.tts !== false, audio: true });
function publicRun(run, extra = {}) {
  const d = run.data; const ans = run.answers || {};
  const part = (name) => (d[name] || []).map((q, i) => {
    const a = ans[`${name}:${i}`];
    const base = Q.publicQ(q, i);
    if (base.say) base.say = Buffer.from(base.say).toString('base64');   // ไม่ให้เห็นคำตอบบนหน้าจอโดยตรง (เสียงอ่านต้องใช้ข้อความในเครื่อง — ดูข้อจำกัดในรายงาน)
    return a ? { ...base, answered: true, result: a } : base;
  });
  return { id: Number(run.id), mode: run.mode, levelId: run.level_id, ref: run.ref, accent: run.accent, stage: run.stage, status: run.status,
    practice: part('practice'), quiz: part('quiz'), speak: part('speak'), correct: run.correct, total: run.total, pct: run.pct, stars: run.stars, ...extra };
}
async function loadRun(userId, runId, db = pool, lock = false) {
  const id = Number(runId);
  if (!Number.isInteger(id) || id <= 0) throw new IpaqError('NOT_FOUND', 'ไม่พบรอบนี้', 404);
  const r = (await db.query(`SELECT * FROM ipaq_runs WHERE id = $1 AND user_id = $2${lock ? ' FOR UPDATE' : ''}`, [id, userId])).rows[0];
  if (!r) throw new IpaqError('NOT_FOUND', 'ไม่พบรอบนี้', 404);
  return r;
}
async function expireOld(userId) {
  await pool.query(`UPDATE ipaq_runs SET status = 'abandoned', updated_at = NOW()
    WHERE user_id = $1 AND status = 'active' AND updated_at < NOW() - ($2 || ' days')::interval`, [userId, String(CFG.RUN_TTL_DAYS)]);
}

/** เริ่มหรือกลับมาเล่นบทเรียน (Resume) */
async function startLesson(userId, levelId, caps) {
  const accent = (await settings(userId)).accent;
  const lv = C.BY_ID.get(String(levelId || ''));
  if (!lv || !lv.accents.includes(accent)) throw new IpaqError('NOT_FOUND', 'ไม่พบด่านนี้ในสำเนียงที่เลือก', 404);
  const st = (await pathState(userId, accent)).find((x) => x.id === lv.id);
  if (st.state === 'review') throw new IpaqError('IN_REVIEW', 'ด่านนี้กำลังรอผู้ดูแลตรวจเนื้อหา ยังเปิดเล่นไม่ได้', 403);
  if (st.state === 'locked') throw new IpaqError('LOCKED', 'ต้องได้อย่างน้อย 1 ดาวในด่านก่อนหน้าก่อน', 403);
  await expireOld(userId);
  const [appr, audioAll] = await Promise.all([approvals(), audioState()]);
  const content = lessonContent(lv, accent, appr, audioAll[accent]);
  const existing = (await pool.query("SELECT * FROM ipaq_runs WHERE user_id = $1 AND accent = $2 AND mode = 'lesson' AND level_id = $3 AND status = 'active'", [userId, accent, lv.id])).rows[0];
  if (existing) return publicRun(existing, { resumed: true, content, level: st });
  const extra = { disabled: await disabledKeys(), audioOk: await audioOkFn(accent) };
  const c = capsOf(caps);
  const practice = R.practiceSet(lv, accent, c, extra);
  const quiz = R.quizSet(lv, accent, c, extra, practice.map((q) => q.key));
  const speak = R.speakSet(lv, accent, c, extra);
  if (quiz.length < R.MIN_QUIZ) throw new IpaqError('NOT_ENOUGH', 'สร้างแบบทดสอบได้ไม่ครบบนอุปกรณ์นี้ (อาจไม่มีเสียงอ่านภาษาอังกฤษ) ลองเปิดในเบราว์เซอร์อื่น', 409);
  const startStage = lv.sound || lv.contrast ? 'learn' : 'learn';
  const ins = await pool.query(`INSERT INTO ipaq_runs (user_id, accent, mode, level_id, ref, stage, data, total)
    VALUES ($1, $2, 'lesson', $3, '', $4, $5, $6)
    ON CONFLICT (user_id, accent, mode, (COALESCE(level_id, '')), ref) WHERE status = 'active' DO NOTHING RETURNING *`,
  [userId, accent, lv.id, startStage, JSON.stringify({ practice, quiz, speak }), quiz.length]);
  const run = ins.rows[0] || (await pool.query("SELECT * FROM ipaq_runs WHERE user_id = $1 AND accent = $2 AND mode = 'lesson' AND level_id = $3 AND status = 'active'", [userId, accent, lv.id])).rows[0];
  return publicRun(run, { resumed: !ins.rows[0], content, level: st });
}

/* โหมดฝึกอื่น ๆ: daily · weekly · review · arena · decoder · listening */
const ARENA = [['ih', 'iy'], ['eh', 'ae'], ['ae', 'uh'], ['uu', 'uw'], ['f', 'v'], ['r', 'l'], ['th', 's'], ['th', 't'], ['dh', 'd'], ['s', 'z'], ['sh', 'ch'], ['v', 'w'], ['ch', 'jh'], ['n', 'ng'], ['l', 'n']];
const DECODER = {
  easy: { th: 'ง่าย · คำสั้น A1', mix: [['ipa2word', { maxLevel: 'A1', maxUnits: 4 }, 5], ['word2ipa', { maxLevel: 'A1', maxUnits: 4 }, 3], ['build', { maxLevel: 'A1', maxUnits: 4 }, 2]] },
  medium: { th: 'กลาง · คำ 2 พยางค์', mix: [['ipa2word', { maxLevel: 'A2', syl: [1, 2] }, 4], ['word2ipa', { maxLevel: 'A2', syl: [1, 2] }, 3], ['build', { maxLevel: 'A2', maxUnits: 6 }, 2], ['count', {}, 1]] },
  hard: { th: 'ยาก · คำยาว B1–B2', mix: [['ipa2word', { maxLevel: 'B2', syl: [2, 4] }, 4], ['word2ipa', { maxLevel: 'B2', syl: [2, 4] }, 4], ['stress', { syl: [2, 4], maxLevel: 'B2' }, 2]] },
};
const LISTEN_LAB = {
  vowels: { th: 'สระ', sounds: ['iy', 'ih', 'eh', 'ae', 'uh', 'aa', 'ao', 'uu', 'uw', 'er'] },
  consonants: { th: 'พยัญชนะ', sounds: ['th', 'dh', 'v', 'z', 'sh', 'zh', 'ch', 'jh', 'ng', 'r', 'l', 'w'] },
  diphthongs: { th: 'สระประสม', sounds: ['ey', 'ay', 'oy', 'aw', 'ow'] },
};
async function learnedSounds(userId, accent) {
  const { rows } = await pool.query('SELECT sound_id FROM ipaq_sounds WHERE user_id = $1 AND accent = $2 AND (learned_at IS NOT NULL OR know_seen > 0)', [userId, accent]);
  return rows.map((r) => r.sound_id).filter((id) => LX.soundOf(accent, id));
}
async function weakSounds(userId, accent, n = 5) {
  const { rows } = await pool.query(`SELECT sound_id, know_seen + listen_seen AS seen, know_ok + listen_ok AS ok, srs_due
      FROM ipaq_sounds WHERE user_id = $1 AND accent = $2 AND know_seen + listen_seen > 0
     ORDER BY (srs_due IS NOT NULL AND srs_due <= $3::date) DESC, (know_ok + listen_ok)::float / GREATEST(1, know_seen + listen_seen) ASC, srs_due ASC NULLS LAST LIMIT $4`,
  [userId, accent, bkkDay(), n]);
  return rows.filter((r) => LX.soundOf(accent, r.sound_id) && r.sound_id !== 'stress');
}
function mixForSounds(ids, total) {
  const per = Math.max(1, Math.ceil(total / Math.max(1, ids.length) / 3));
  return ids.flatMap((id) => [['sym2word', { sound: id }, per], ['word2ipa', { sound: id }, per], ['listen', { sound: id }, per], ['ipa2word', { sound: id }, 1]]);
}
async function startPractice(userId, mode, opts = {}, caps) {
  const accent = (await settings(userId)).accent;
  await loadWordReviews();
  await expireOld(userId);
  let ref = ''; let mix; let size = 10; let fill = null;
  if (mode === 'daily' || mode === 'weekly') {
    ref = mode === 'daily' ? bkkDay() : bkkWeek();
    size = mode === 'daily' ? CFG.DAILY_SIZE : CFG.WEEKLY_SIZE;
    const done = (await pool.query('SELECT pct FROM ipaq_challenges WHERE user_id = $1 AND kind = $2 AND period = $3', [userId, mode, ref])).rows[0];
    if (done) throw new IpaqError('DONE', mode === 'daily' ? 'วันนี้ทำ Daily Challenge แล้ว' : 'สัปดาห์นี้ทำ Weekly Challenge แล้ว', 409);
    let ids = await learnedSounds(userId, accent);
    if (ids.length < 4) ids = ['iy', 'ih', 'ae', 'uh', 'th', 'dh', 'sh', 'v'];
    // เลือกเสียงแบบกำหนดได้ตามวัน/สัปดาห์ (ทุกคนที่เรียนเสียงเดียวกันได้ชุดเสียงเหมือนกัน แต่คำในข้ออาจต่าง)
    const seed = crypto.createHash('sha1').update(`${mode}:${ref}:${accent}`).digest();
    ids = ids.map((id, i) => [id, seed[i % seed.length] ^ id.charCodeAt(0)]).sort((a, b) => a[1] - b[1]).map((x) => x[0]).slice(0, mode === 'daily' ? 4 : 8);
    mix = [...mixForSounds(ids, size), ['stress', { syl: [2, 3], maxLevel: 'B1' }, mode === 'daily' ? 1 : 3], ...(mode === 'weekly' ? [['pair', { contrast: ['ih', 'iy'] }, 1], ['pair', { contrast: ['r', 'l'] }, 1], ['dictation', { maxLevel: 'A2', maxUnits: 5 }, 2]] : [])];
    fill = [['ipa2word', { maxLevel: 'A2', maxUnits: 5 }, size]];
  } else if (mode === 'review') {
    const weak = await weakSounds(userId, accent, 5);
    if (!weak.length) throw new IpaqError('NOTHING', 'ยังไม่มีเสียงที่ต้องทบทวน — เล่นบทเรียนก่อน ระบบจะจำเสียงที่ตอบผิดไว้ให้', 409);
    ref = bkkDay();
    mix = mixForSounds(weak.map((w) => w.sound_id), 10);
    fill = weak.map((w) => ['sym2word', { sound: w.sound_id }, 3]);
  } else if (mode === 'arena') {
    const k = Number(opts.pair);
    if (!Number.isInteger(k) || k < 0 || k >= ARENA.length) throw new IpaqError('BAD_PAIR', 'เลือกคู่เสียง');
    const [a, b] = ARENA[k];
    ref = `${a}-${b}`;
    mix = [['pair', { contrast: [a, b] }, 8], ['odd', { contrast: [a, b] }, 2]];
    fill = [['sym2word', { sounds: [a, b] }, 4], ['word2ipa', { sounds: [a, b] }, 4]];
  } else if (mode === 'decoder') {
    const d = DECODER[opts.level]; if (!d) throw new IpaqError('BAD_LEVEL', 'เลือกระดับ');
    ref = String(opts.level); mix = d.mix; fill = [['ipa2word', { maxLevel: 'A2' }, 10]];
  } else if (mode === 'listening') {
    const d = LISTEN_LAB[opts.set]; if (!d) throw new IpaqError('BAD_SET', 'เลือกชุดเสียง');
    if (caps && caps.tts === false) throw new IpaqError('NO_TTS', 'อุปกรณ์นี้ไม่มีเสียงอ่านภาษาอังกฤษ จึงฝึกฟังไม่ได้', 409);
    ref = String(opts.set);
    mix = [['listen', { sounds: d.sounds }, 6], ['soundmatch', { sounds: d.sounds }, 2], ['dictation', { maxLevel: 'A2', maxUnits: 5 }, 2]];
    fill = [['listen', { sounds: d.sounds }, 6]];
  } else throw new IpaqError('BAD_MODE', 'ไม่รู้จักโหมดนี้');
  const existing = (await pool.query("SELECT * FROM ipaq_runs WHERE user_id = $1 AND accent = $2 AND mode = $3 AND level_id IS NULL AND ref = $4 AND status = 'active'", [userId, accent, mode, ref])).rows[0];
  if (existing) return publicRun(existing, { resumed: true });
  const extra = { disabled: await disabledKeys(), audioOk: await audioOkFn(accent) };
  const ctx = Q.makeCtx(accent, capsOf(caps), extra);
  let quiz = Q.generate(ctx, mix, size);
  if (quiz.length < size && fill) quiz = quiz.concat(Q.generate(ctx, fill, size - quiz.length));
  if (quiz.length < 5) throw new IpaqError('NOT_ENOUGH', 'สร้างข้อได้ไม่พอสำหรับโหมดนี้บนอุปกรณ์นี้', 409);
  const ins = await pool.query(`INSERT INTO ipaq_runs (user_id, accent, mode, level_id, ref, stage, data, total)
    VALUES ($1, $2, $3, NULL, $4, 'quiz', $5, $6)
    ON CONFLICT (user_id, accent, mode, (COALESCE(level_id, '')), ref) WHERE status = 'active' DO NOTHING RETURNING *`,
  [userId, accent, mode, ref, JSON.stringify({ practice: [], quiz, speak: [] }), quiz.length]);
  const run = ins.rows[0] || (await pool.query("SELECT * FROM ipaq_runs WHERE user_id = $1 AND accent = $2 AND mode = $3 AND level_id IS NULL AND ref = $4 AND status = 'active'", [userId, accent, mode, ref])).rows[0];
  return publicRun(run, { resumed: !ins.rows[0] });
}

async function getRun(userId, runId) {
  const run = await loadRun(userId, runId);
  let content = null;
  if (run.mode === 'lesson') {
    const lv = C.BY_ID.get(run.level_id);
    const [appr, audioAll] = await Promise.all([approvals(), audioState()]);
    if (lv) content = lessonContent(lv, run.accent, appr, audioAll[run.accent]);
  }
  return publicRun(run, { content });
}

/** เดินหน้าขั้นถัดไป (ย้อนกลับไม่ได้ — ป้องกันการเลี่ยงขั้น) · ผ่าน Articulation ครั้งแรก = "เรียนเสียงนี้แล้ว" + EXP ครั้งเดียว */
async function advance(userId, runId, stage) {
  if (!STAGES.includes(stage) || stage === 'result') throw new IpaqError('BAD_STAGE', 'ขั้นไม่ถูกต้อง');
  const run = await loadRun(userId, runId);
  if (run.status !== 'active') throw new IpaqError('FINISHED', 'รอบนี้จบแล้ว', 409);
  const cur = STAGES.indexOf(run.stage); const nxt = STAGES.indexOf(stage);
  if (nxt <= cur) return { stage: run.stage, exp: null };
  // ต้องทำ Mini Practice ให้ครบก่อนเข้า Speak/Quiz
  if (nxt > STAGES.indexOf('practice')) {
    const n = (run.data.practice || []).length; const ans = run.answers || {};
    const done = Array.from({ length: n }, (_, i) => ans[`practice:${i}`]).filter(Boolean).length;
    if (done < n) throw new IpaqError('PRACTICE_FIRST', 'ทำ Mini Practice ให้ครบก่อน', 409);
  }
  await pool.query('UPDATE ipaq_runs SET stage = $3, updated_at = NOW() WHERE id = $1 AND user_id = $2', [run.id, userId, stage]);
  let exp = null;
  const lv = run.level_id ? C.BY_ID.get(run.level_id) : null;
  if (lv && cur <= STAGES.indexOf('articulation') && nxt > STAGES.indexOf('articulation')) {
    const ids = lv.sound ? [lv.sound] : [];
    const cfg = await config();
    const grants = [];
    for (const id of ids) {
      await pool.query(`INSERT INTO ipaq_sounds (user_id, accent, sound_id, learned_at) VALUES ($1, $2, $3, NOW())
        ON CONFLICT (user_id, accent, sound_id) DO UPDATE SET learned_at = COALESCE(ipaq_sounds.learned_at, NOW()), updated_at = NOW()`, [userId, run.accent, id]);
      grants.push(await grantOnce(userId, `ipaq:learn:${id}`, cfg.exp.learn, { reason: 'ipaq_learn', dailyCap: cfg.dailyCap, capReasons: CFG.CAP_REASONS }));
    }
    if (grants.length) exp = mergeGrants(grants);
  }
  return { stage, exp };
}

/* อัปเดตสถิติเสียง (ความรู้/การฟังแยกกัน) */
async function bumpSounds(db, userId, accent, q, correct) {
  const tags = (q.tags || []).filter((t) => LX.soundOf(accent, t));
  const listen = q.skill === 'listening';
  for (const id of tags) {
    await db.query(`INSERT INTO ipaq_sounds (user_id, accent, sound_id, know_seen, know_ok, listen_seen, listen_ok, recent)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (user_id, accent, sound_id) DO UPDATE SET
        know_seen = ipaq_sounds.know_seen + $4, know_ok = ipaq_sounds.know_ok + $5,
        listen_seen = ipaq_sounds.listen_seen + $6, listen_ok = ipaq_sounds.listen_ok + $7,
        recent = RIGHT(ipaq_sounds.recent || $8, 12), updated_at = NOW()`,
    [userId, accent, id, listen ? 0 : 1, !listen && correct ? 1 : 0, listen ? 1 : 0, listen && correct ? 1 : 0, correct ? '1' : '0']);
  }
}

/** ตอบข้อ (practice / quiz) · ตอบได้ครั้งเดียวต่อข้อ · คืนผล + เฉลย + คำอธิบายภาษาไทย */
async function answer(userId, runId, { part, i, ans }) {
  if (!['practice', 'quiz'].includes(part)) throw new IpaqError('BAD_PART', 'ส่วนไม่ถูกต้อง');
  const client = await pool.connect();
  let out; let q; let run;
  try {
    await client.query('BEGIN');
    run = await loadRun(userId, runId, client, true);
    if (run.status !== 'active') throw new IpaqError('FINISHED', 'รอบนี้จบแล้ว', 409);
    if (part === 'quiz' && run.mode === 'lesson' && STAGES.indexOf(run.stage) < STAGES.indexOf('quiz')) throw new IpaqError('NOT_YET', 'ยังไม่ถึง Final Quiz', 409);
    if (part === 'practice' && run.stage !== 'practice') throw new IpaqError('NOT_YET', 'ยังไม่ถึง Mini Practice', 409);
    const list = run.data[part] || [];
    const idx = Number(i);
    if (!Number.isInteger(idx) || idx < 0 || idx >= list.length) throw new IpaqError('BAD_INDEX', 'ไม่พบข้อนี้');
    q = list[idx];
    if (q.skill === 'speaking') throw new IpaqError('SPEAKING', 'ข้อพูดไม่ต้องส่งคำตอบ');
    const k = `${part}:${idx}`;
    if (run.answers[k]) { await client.query('ROLLBACK'); return { already: true, result: run.answers[k] }; }
    const c = Q.check(q, ans || {});
    if (c.invalid) throw new IpaqError('BAD_ANSWER', 'คำตอบไม่ถูกรูปแบบ');
    const result = { correct: c.correct, given: c.given, answer: q.answer || null, answerSeq: q.answerSeq ? q.answerSeq[0] : null, explain: q.explain, reveal: q.reveal || null };
    run.answers[k] = result;
    const add = part === 'quiz' && c.correct ? 1 : 0;
    await client.query('UPDATE ipaq_runs SET answers = $3, correct = correct + $4, updated_at = NOW() WHERE id = $1 AND user_id = $2', [run.id, userId, JSON.stringify(run.answers), add]);
    await bumpSounds(client, userId, run.accent, q, c.correct);
    await client.query(`INSERT INTO ipaq_qstats (question_key, seen, wrong) VALUES ($1, 1, $2)
      ON CONFLICT (question_key) DO UPDATE SET seen = ipaq_qstats.seen + 1, wrong = ipaq_qstats.wrong + $2, updated_at = NOW()`, [q.key.slice(0, 96), c.correct ? 0 : 1]);
    await client.query("INSERT INTO answer_events (user_id, skill, item_id, level, correct, source, facet) VALUES ($1, 'pronunciation', $2, NULL, $3, 'ipaq', $4)",
      [userId, shortKey(q.key), c.correct, q.type.slice(0, 16)]);
    await client.query('COMMIT');
    out = result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally { client.release(); }
  let exp = null;
  if (out.correct) {
    const cfg = await config();
    exp = await grantOnce(userId, `ipaq:q:${q.key}`, cfg.exp.correctFirst, { reason: 'ipaq_answer', dailyCap: cfg.dailyCap, capReasons: CFG.CAP_REASONS });
  }
  return { ...out, exp };
}

/** ฝึกพูด: บันทึกว่าฝึกแล้ว (ไม่มีไฟล์เสียง · ไม่มีคะแนน) · mode 'text' = ผลจับคู่ข้อความของ Web Speech (ไม่ใช่การประเมินการออกเสียง) */
async function speakLog(userId, runId, { i, mode, matched }) {
  const run = await loadRun(userId, runId);
  const list = run.data.speak || []; const idx = Number(i);
  if (!Number.isInteger(idx) || idx < 0 || idx >= list.length) throw new IpaqError('BAD_INDEX', 'ไม่พบข้อนี้');
  if (!['self', 'text'].includes(mode)) throw new IpaqError('BAD_MODE', 'รูปแบบไม่ถูกต้อง');
  const q = list[idx];
  const target = String(q.word || q.sentence || q.symbol || '').slice(0, 80);
  const sound = (q.tags || [])[0] || null;
  await pool.query('INSERT INTO ipaq_pron (user_id, accent, target, sound_id, mode, provider, passed) VALUES ($1, $2, $3, $4, $5, $6, $7)',
    [userId, run.accent, target, sound, mode, mode === 'text' ? 'browser' : null, mode === 'text' ? Boolean(matched) : null]);
  if (sound && LX.soundOf(run.accent, sound)) {
    await pool.query(`INSERT INTO ipaq_sounds (user_id, accent, sound_id, speak_self) VALUES ($1, $2, $3, 1)
      ON CONFLICT (user_id, accent, sound_id) DO UPDATE SET speak_self = ipaq_sounds.speak_self + 1, updated_at = NOW()`, [userId, run.accent, sound]);
  }
  return { ok: true, note: 'บันทึกว่าได้ฝึกพูดแล้ว — ไม่มีการให้คะแนนการออกเสียง (ฟังเทียบด้วยตัวเอง)' };
}

/** Speaking Lab (นอกบทเรียน): บันทึกว่าฝึกพูดเสียง/คำนี้แล้ว · คำต้องเป็นคำตัวอย่างของเสียงนั้นจริง (กันส่งข้อความอื่น) */
async function speakLab(userId, { sound, word, mode, matched }) {
  const accent = (await settings(userId)).accent;
  if (!LX.soundOf(accent, sound)) throw new IpaqError('NOT_FOUND', 'ไม่พบเสียงนี้', 404);
  if (!['self', 'text'].includes(mode)) throw new IpaqError('BAD_MODE', 'รูปแบบไม่ถูกต้อง');
  const w = word ? String(word).toLowerCase() : null;
  if (w && !exampleWords(accent, sound, 8).some((x) => x.word === w)) throw new IpaqError('BAD_WORD', 'คำนี้ไม่อยู่ในรายการฝึก');
  await pool.query('INSERT INTO ipaq_pron (user_id, accent, target, sound_id, mode, provider, passed) VALUES ($1, $2, $3, $4, $5, $6, $7)',
    [userId, accent, w || `/${LX.symOf(accent, sound)}/`, sound, mode, mode === 'text' ? 'browser' : null, mode === 'text' ? Boolean(matched) : null]);
  await pool.query(`INSERT INTO ipaq_sounds (user_id, accent, sound_id, speak_self) VALUES ($1, $2, $3, 1)
    ON CONFLICT (user_id, accent, sound_id) DO UPDATE SET speak_self = ipaq_sounds.speak_self + 1, updated_at = NOW()`, [userId, accent, sound]);
  return { ok: true };
}

const starsOf = (pct) => { for (const s of CFG.STARS) if (pct >= s.min) return s.stars; return 0; };

/** จบรอบ: คิดคะแนน ดาว EXP ปลดล็อก SRS · ต้องตอบ Final Quiz ครบทุกข้อ */
async function finish(userId, runId) {
  const cfg = await config();
  const client = await pool.connect();
  let run; let pct; let stars; let prev; let wrong = [];
  try {
    await client.query('BEGIN');
    run = await loadRun(userId, runId, client, true);
    if (run.status === 'done') { await client.query('ROLLBACK'); return { already: true, ...publicRun(run) }; }
    if (run.status !== 'active') throw new IpaqError('FINISHED', 'รอบนี้ถูกยกเลิกแล้ว', 409);
    const quiz = run.data.quiz || [];
    const missing = quiz.map((_, i) => i).filter((i) => !run.answers[`quiz:${i}`]);
    if (missing.length) throw new IpaqError('UNANSWERED', `ยังเหลือ ${missing.length} ข้อที่ยังไม่ได้ตอบ`, 409);
    const correct = quiz.filter((_, i) => run.answers[`quiz:${i}`].correct).length;
    pct = quiz.length ? Math.round((correct / quiz.length) * 100) : 0;
    stars = run.mode === 'lesson' ? starsOf(pct) : null;
    wrong = quiz.map((q, i) => ({ q, a: run.answers[`quiz:${i}`], i })).filter((x) => !x.a.correct);
    await client.query("UPDATE ipaq_runs SET status = 'done', stage = 'result', correct = $3, pct = $4, stars = $5, finished_at = NOW(), updated_at = NOW() WHERE id = $1 AND user_id = $2",
      [run.id, userId, correct, pct, stars]);
    if (run.mode === 'lesson') {
      prev = (await client.query('SELECT stars, best_pct FROM ipaq_levels WHERE user_id = $1 AND accent = $2 AND level_id = $3', [userId, run.accent, run.level_id])).rows[0] || null;
      await client.query(`INSERT INTO ipaq_levels (user_id, accent, level_id, stars, best_pct, latest_pct, attempts, passes, first_pass_at, last_at)
        VALUES ($1, $2, $3, $4::smallint, $5::smallint, $5::smallint, 1, $6::int, CASE WHEN $4::smallint > 0 THEN NOW() END, NOW())
        ON CONFLICT (user_id, accent, level_id) DO UPDATE SET stars = GREATEST(ipaq_levels.stars, $4::smallint), best_pct = GREATEST(ipaq_levels.best_pct, $5::smallint),
          latest_pct = $5::smallint, attempts = ipaq_levels.attempts + 1, passes = ipaq_levels.passes + $6::int,
          first_pass_at = COALESCE(ipaq_levels.first_pass_at, CASE WHEN $4::smallint > 0 THEN NOW() END), last_at = NOW()`,
      [userId, run.accent, run.level_id, stars, pct, stars > 0 ? 1 : 0]);
    }
    if ((run.mode === 'daily' || run.mode === 'weekly') && pct >= CFG.CHALLENGE_PASS) {
      await client.query('INSERT INTO ipaq_challenges (user_id, kind, period, run_id, pct) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING', [userId, run.mode, run.ref, run.id, pct]);
    }
    // SRS ต่อเสียง: ถูกทุกข้อของเสียงนั้นในรอบนี้ = เลื่อนกล่อง (1/3/7/14/30 วัน) · ผิด = กลับไปกล่อง 1 (ทบทวนพรุ่งนี้)
    const per = new Map();
    quiz.forEach((q, i) => { for (const t of q.tags || []) { if (!LX.soundOf(run.accent, t)) continue; const p = per.get(t) || [0, 0]; p[0] += 1; if (run.answers[`quiz:${i}`].correct) p[1] += 1; per.set(t, p); } });
    for (const [id, [n, ok]] of per) {
      const good = ok === n;
      const r = (await client.query('SELECT srs_box FROM ipaq_sounds WHERE user_id = $1 AND accent = $2 AND sound_id = $3', [userId, run.accent, id])).rows[0];
      const box = good ? Math.min(5, ((r && r.srs_box) || 0) + 1) : 1;
      await client.query('UPDATE ipaq_sounds SET srs_box = $4, srs_due = $5::date, updated_at = NOW() WHERE user_id = $1 AND accent = $2 AND sound_id = $3',
        [userId, run.accent, id, box, addDays(CFG.SRS_DAYS[box - 1])]);
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally { client.release(); }

  // รางวัล (หลัง COMMIT · ทุกอย่างผ่าน grantOnce = ได้ครั้งเดียวต่อ key)
  const grants = []; const rewards = [];
  const g = async (key, amount, label) => { const r = await grantOnce(userId, key, amount, { reason: 'ipaq_milestone' }); if (!r.already && r.gained > 0) rewards.push({ label, exp: r.gained }); grants.push(r); };
  let unlockedNext = null; let chapterDone = null;
  if (run.mode === 'lesson' && stars > 0) {
    await g(`ipaq:pass:${run.level_id}`, cfg.exp.levelPass, 'ผ่านด่านครั้งแรก');
    if (pct === 100) await g(`ipaq:perfect:${run.level_id}`, cfg.exp.perfect, 'Perfect 100%');
    const st = await pathState(userId, run.accent);
    const lv = C.BY_ID.get(run.level_id);
    const chLevels = st.filter((x) => x.ch === lv.ch);
    if (chLevels.every((x) => x.stars > 0)) { chapterDone = lv.ch; await g(`ipaq:chapter:${lv.ch}`, cfg.exp.chapter, `ผ่านครบบทที่ ${lv.ch}`); }
    if (st.every((x) => x.stars > 0)) await g('ipaq:master', cfg.exp.master, 'Phonetic Master: ผ่านครบทุกด่าน');
    const i = st.findIndex((x) => x.id === run.level_id);
    const nx = st.slice(i + 1).find((x) => x.state === 'open' || x.state === 'cleared');
    if (nx && (!prev || prev.stars === 0)) unlockedNext = { id: nx.id, title: nx.title, titleTh: nx.titleTh };
  }
  if (run.mode === 'daily' && pct >= CFG.CHALLENGE_PASS) await g(`ipaq:daily:${run.ref}`, cfg.exp.daily, 'Daily Challenge');
  if (run.mode === 'weekly' && pct >= CFG.CHALLENGE_PASS) await g(`ipaq:weekly:${run.ref}`, cfg.exp.weekly, 'Weekly Challenge');
  const exp = mergeGrants(grants);
  if (exp.gained) await pool.query('UPDATE ipaq_runs SET exp_gained = exp_gained + $2 WHERE id = $1', [run.id, exp.gained]);
  let achievements = [];
  try { achievements = await require('../avatar/achievements').evaluate(userId, { force: true }); } catch (e) { console.error('[ipaq/ach]', e.message); }
  const runExp = (await pool.query("SELECT COALESCE(SUM(amount), 0)::int AS n FROM exp_awards WHERE user_id = $1 AND award_key LIKE 'ipaq:q:%' AND created_at >= $2", [userId, run.created_at])).rows[0].n;
  return {
    id: Number(run.id), mode: run.mode, levelId: run.level_id, pct, stars, correct: Math.round((pct / 100) * (run.data.quiz || []).length), total: (run.data.quiz || []).length,
    passed: run.mode === 'lesson' ? stars > 0 : pct >= CFG.CHALLENGE_PASS, needsReview: run.mode === 'lesson' && stars === 0,
    best: prev ? Math.max(prev.best_pct, pct) : pct, prevStars: prev ? prev.stars : 0, rewards, exp, answerExp: runExp, unlockedNext, chapterDone, achievements,
    mistakes: wrong.map(({ q, a }) => ({ prompt: q.prompt, word: q.word || null, symbol: q.symbol || null, ipa: q.ipa || null, given: a.given, answer: q.options ? (q.options.find((o) => o.key === q.answer) || {}).text : a.answerSeq, explain: q.explain, type: q.type })),
  };
}

async function abandon(userId, runId) {
  const run = await loadRun(userId, runId);
  if (run.status === 'active') await pool.query("UPDATE ipaq_runs SET status = 'abandoned', updated_at = NOW() WHERE id = $1", [run.id]);
  return { ok: true };
}

/* ---------------------------------------------------------------- ความเชี่ยวชาญ */
/** สถานะเสียง: not_started · learning · practicing · mastered · review (ถึงกำหนดทบทวน/ผิดบ่อย) */
function soundStatus(r, today) {
  if (!r || (!r.learned_at && r.know_seen + r.listen_seen === 0)) return 'not_started';
  const seen = r.know_seen + r.listen_seen; const recent = r.recent || '';
  const recentAcc = recent.length ? recent.split('').filter((x) => x === '1').length / recent.length : 0;
  if (seen >= 5 && recentAcc < 0.6) return 'review';
  if (r.srs_due && String(r.srs_due) <= today && recent.includes('0')) return 'review';
  if (seen >= 10 && recent.length >= 10 && recentAcc >= 0.9 && r.srs_box >= 2) return 'mastered';
  if (seen >= 5) return 'practicing';
  return 'learning';
}
const pctOf = (ok, n) => (n ? Math.round((ok / n) * 100) : null);
async function soundRows(userId, accent) {
  const { rows } = await pool.query('SELECT *, to_char(srs_due, \'YYYY-MM-DD\') AS due FROM ipaq_sounds WHERE user_id = $1 AND accent = $2', [userId, accent]);
  return new Map(rows.map((r) => [r.sound_id, { ...r, srs_due: r.due }]));
}
async function library(userId, accentQ) {
  const accent = await accentOf(userId, accentQ);
  const [rows, favs, appr, audioAll] = await Promise.all([soundRows(userId, accent), pool.query('SELECT sound_id FROM ipaq_favorites WHERE user_id = $1', [userId]), approvals(), audioState()]);
  const fav = new Set(favs.rows.map((r) => r.sound_id)); const today = bkkDay();
  const sounds = LX.SOUNDS[accent].map((s) => {
    const r = rows.get(s.id); const info = C.soundInfo(accent, s.id);
    const lv = C.LEVELS.find((l) => l.sound === s.id && l.accents.includes(accent));
    return { id: s.id, sym: s.sym, kind: s.kind, voiced: info.voiced, place: info.place, manner: info.manner, height: info.height, back: info.back, round: info.round, long: info.long,
      chart: info.chart, path: info.path, nameTh: info.nameTh, trouble: info.trouble, status: soundStatus(r, today), fav: fav.has(s.id),
      example: (exampleWords(accent, s.id, 1)[0] || null), lessonId: lv ? lv.id : null, lessonApproved: lv ? appr.get(lv.id).approved : false,
      audio: audioAll[accent].get(s.id).status === 'approved' };
  });
  return { accent, sounds };
}
async function soundDetail(userId, id, accentQ) {
  const accent = await accentOf(userId, accentQ);
  if (!LX.soundOf(accent, id)) throw new IpaqError('NOT_FOUND', 'ไม่พบเสียงนี้ในสำเนียงที่เลือก', 404);
  const [rows, appr, audioAll, fav] = await Promise.all([soundRows(userId, accent), approvals(), audioState(), pool.query('SELECT 1 FROM ipaq_favorites WHERE user_id = $1 AND sound_id = $2', [userId, id])]);
  const r = rows.get(id);
  const view = soundView(accent, id, appr, audioAll[accent]);
  const pairs = view.confuse.map((c) => ({ with: c, sym: c.sym, examples: pairExamples(accent, id, c.id, 3) })).filter((p) => p.examples.length);
  const other = ACCENTS.find((a) => a !== accent);
  return { accent, sound: view, examples: exampleWords(accent, id, 8), pairs, fav: Boolean(fav.rows[0]),
    otherAccent: LX.soundOf(other, id) ? { accent: other, sym: LX.symOf(other, id) } : { accent: other, sym: null },
    mastery: masteryOf(r, bkkDay()) };
}
function masteryOf(r, today) {
  return { status: soundStatus(r, today), knowledge: r ? pctOf(r.know_ok, r.know_seen) : null, knowledgeSeen: r ? r.know_seen : 0,
    listening: r ? pctOf(r.listen_ok, r.listen_seen) : null, listeningSeen: r ? r.listen_seen : 0,
    speaking: r && r.speak_assessed ? pctOf(r.speak_pass, r.speak_assessed) : null, speakingAssessed: r ? r.speak_assessed : 0, speakingSelf: r ? r.speak_self : 0,
    srsDue: r ? r.srs_due : null, srsBox: r ? r.srs_box : 0 };
}
async function toggleFavorite(userId, id, on) {
  if (!LX.soundOf('us', id) && !LX.soundOf('gb', id)) throw new IpaqError('NOT_FOUND', 'ไม่พบเสียงนี้', 404);
  if (on) await pool.query('INSERT INTO ipaq_favorites (user_id, sound_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, id]);
  else await pool.query('DELETE FROM ipaq_favorites WHERE user_id = $1 AND sound_id = $2', [userId, id]);
  return { fav: Boolean(on) };
}
async function mastery(userId, accentQ) {
  const accent = await accentOf(userId, accentQ);
  const rows = await soundRows(userId, accent); const today = bkkDay();
  const list = LX.SOUNDS[accent].map((s) => ({ id: s.id, sym: s.sym, kind: s.kind, ...masteryOf(rows.get(s.id), today) }));
  const sum = (k) => [...rows.values()].reduce((a, r) => a + r[k], 0);
  const counts = {}; for (const s of list) counts[s.status] = (counts[s.status] || 0) + 1;
  const hist = (await pool.query(`SELECT to_char(created_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD') AS d, COUNT(*)::int AS n, COUNT(*) FILTER (WHERE correct)::int AS ok
      FROM answer_events WHERE user_id = $1 AND skill = 'pronunciation' AND created_at >= NOW() - INTERVAL '14 days' GROUP BY 1 ORDER BY 1`, [userId])).rows;
  const weak = (await weakSounds(userId, accent, 5)).map((w) => ({ id: w.sound_id, sym: LX.symOf(accent, w.sound_id), pct: pctOf(w.ok, w.seen), due: w.srs_due }));
  return { accent, sounds: list, counts,
    skills: { knowledge: pctOf(sum('know_ok'), sum('know_seen')), knowledgeSeen: sum('know_seen'), listening: pctOf(sum('listen_ok'), sum('listen_seen')), listeningSeen: sum('listen_seen'),
      speaking: sum('speak_assessed') ? pctOf(sum('speak_pass'), sum('speak_assessed')) : null, speakingAssessed: sum('speak_assessed'), speakingSelf: sum('speak_self') },
    history: hist, weak, due: list.filter((s) => s.srsDue && s.srsDue <= today).length };
}

/* ---------------------------------------------------------------- Dashboard */
async function dashboard(userId) {
  const s = await settings(userId);
  const [p, m, act, ch, exp] = await Promise.all([
    pathView(userId, s.accent), mastery(userId, s.accent),
    pool.query("SELECT id, mode, level_id, ref, stage, accent, updated_at FROM ipaq_runs WHERE user_id = $1 AND status = 'active' AND accent = $2 ORDER BY updated_at DESC LIMIT 1", [userId, s.accent]),
    pool.query("SELECT kind, period, pct FROM ipaq_challenges WHERE user_id = $1 AND ((kind = 'daily' AND period = $2) OR (kind = 'weekly' AND period = $3))", [userId, bkkDay(), bkkWeek()]),
    pool.query("SELECT COALESCE(SUM(amount), 0)::int AS n FROM exp_awards WHERE user_id = $1 AND award_key LIKE 'ipaq:%'", [userId]),
  ]);
  const all = p.chapters.flatMap((c) => c.levels);
  const next = all.find((l) => l.state === 'open') || null;
  const a = act.rows[0];
  let cont = null;
  if (a) {
    const lv = a.level_id ? all.find((l) => l.id === a.level_id) : null;
    cont = { kind: 'resume', runId: Number(a.id), mode: a.mode, levelId: a.level_id, stage: a.stage, title: lv ? lv.title : a.mode, titleTh: lv ? lv.titleTh : null };
  } else if (next) cont = { kind: 'level', levelId: next.id, title: next.title, titleTh: next.titleTh, ch: next.ch };
  const chal = Object.fromEntries(ch.rows.map((r) => [r.kind, r]));
  return { settings: s, totals: p.totals, chapters: p.chapters.map(({ levels, ...c }) => ({ ...c, total: levels.length })), continue: cont,
    skills: m.skills, counts: m.counts, due: m.due, weak: m.weak,
    daily: { done: Boolean(chal.daily), pct: chal.daily ? chal.daily.pct : null }, weekly: { done: Boolean(chal.weekly), pct: chal.weekly ? chal.weekly.pct : null, period: bkkWeek() },
    expTotal: exp.rows[0].n, arena: ARENA.map(([x, y], i) => ({ i, a: x, b: y, sa: LX.symOf(s.accent, x), sb: LX.symOf(s.accent, y) })),
    decoder: Object.entries(DECODER).map(([k, v]) => ({ id: k, th: v.th })), listening: Object.entries(LISTEN_LAB).map(([k, v]) => ({ id: k, th: v.th })) };
}

/* ---------------------------------------------------------------- ลิงก์จากหน้าคำศัพท์ */
/** หน่วยเสียงของคำ (ตามสำเนียง) + บทเรียนของแต่ละเสียง · คำที่ข้อมูลยังไม่ยืนยัน (heteronym/ตำแหน่งเน้นหลายแบบ) แจ้งว่า "รอตรวจ" */
async function wordSounds(userId, word, accentQ) {
  const accent = await accentOf(userId, accentQ);
  const w = String(word || '').toLowerCase().trim().slice(0, 48);
  const raw = LX.raw(w);
  if (!raw || !raw[accent]) return { word: w, accent, found: false };
  const d = raw[accent]; const flags = raw.flags || [];
  const appr = await approvals();
  const units = d.units.map((u) => {
    const id = LX.UNIT2ID[accent].get(u) || null;
    const lv = id ? C.LEVELS.find((l) => l.sound === id && l.accents.includes(accent)) : null;
    return { u, id, lessonId: lv && appr.get(lv.id).approved ? lv.id : null };
  });
  const verified = !flags.includes('heteronym') && !flags.includes(`${accent}-stress-variants`);
  const het = raw.hetero ? (LX.heteronyms(accent).find((h) => h.word === w) || null) : null;
  return { word: w, accent, found: true, ipa: d.ipa, units, alt: d.alt || [], verified, note: verified ? null : 'คำนี้ออกเสียงได้หลายแบบ (ตามความหมายหรือผู้พูด) — อยู่ในรายการให้ผู้ดูแลตรวจ',
    senses: het ? het.senses.map((x) => ({ ctxTh: x.ctxTh, ipa: x.ipa })) : null };
}

/* ---------------------------------------------------------------- แจ้งข้อผิด */
const FLAG_REASONS = ['wrong_answer', 'two_answers', 'bad_audio', 'bad_ipa', 'typo', 'other'];
async function flag(userId, runId, { part, i, reason, note }) {
  const run = await loadRun(userId, runId);
  const q = ((run.data[part] || [])[Number(i)]);
  if (!q) throw new IpaqError('BAD_INDEX', 'ไม่พบข้อนี้');
  if (!FLAG_REASONS.includes(reason)) throw new IpaqError('BAD_REASON', 'เลือกเหตุผล');
  const ins = await pool.query('INSERT INTO ipaq_flags (user_id, question_key, reason, note) VALUES ($1, $2, $3, $4) ON CONFLICT (user_id, question_key) DO NOTHING RETURNING id',
    [userId, q.key.slice(0, 96), reason, note ? String(note).slice(0, 300) : null]);
  if (ins.rows[0]) {
    await pool.query(`INSERT INTO ipaq_qstats (question_key, flags) VALUES ($1, 1)
      ON CONFLICT (question_key) DO UPDATE SET flags = ipaq_qstats.flags + 1, updated_at = NOW()`, [q.key.slice(0, 96)]);
  }
  return { ok: true, already: !ins.rows[0] };
}

module.exports = {
  IpaqError, settings, setSettings, speakLab, dashboard, pathView, pathState, startLesson, startPractice, getRun, advance, answer, speakLog, finish, abandon,
  library, soundDetail, toggleFavorite, mastery, wordSounds, flag, config, approvals, audioState, clearCache, starsOf, soundStatus, bkkDay, bkkWeek,
  ARENA, DECODER, LISTEN_LAB, FLAG_REASONS, lessonContent, disabledKeys, loadWordReviews,
};
