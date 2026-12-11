/*
  IPA Quest — งานผู้ดูแล (Content Audit) · เรียกจาก /api/admin/ipa-quest เท่านั้น (requireAdmin + audit log)
  - อนุมัติเนื้อหาต่อด่าน (ผูก hash) · ดูตัวอย่างข้อพร้อมเฉลย · ปิดข้อที่มีปัญหา · จัดการรายงานข้อผิด
  - ตรวจคำที่ออกเสียงได้หลายแบบ · อนุมัติไฟล์เสียงเดี่ยว · ตั้งค่า EXP/เพดาน/ผู้ให้บริการประเมินเสียง
*/
'use strict';
const fs = require('fs');
const path = require('path');
const pool = require('../../config/db');
const I = require('./index');
const C = require('./content');
const R = require('./rounds');
const LX = require('./lexicon');
const CFG = require('../../config/ipaQuest');

const REVIEW = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'data', 'ipa', 'quest', 'lexicon-review.json'), 'utf8'));
let REPORT = null;
try { REPORT = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'data', 'ipa', 'quest', 'report.json'), 'utf8')); } catch (_) { REPORT = null; }

async function overview() {
  await I.loadWordReviews();
  const [appr, audio, cfg, flags, worst, disabled, words, usage, assess] = await Promise.all([
    I.approvals(), I.audioState(), I.config(),
    pool.query(`SELECT f.id, f.question_key, f.reason, f.note, f.created_at, u.username FROM ipaq_flags f JOIN users u ON u.id = f.user_id
                 WHERE f.resolved_at IS NULL ORDER BY f.created_at DESC LIMIT 100`),
    pool.query('SELECT question_key, seen, wrong, flags, disabled FROM ipaq_qstats WHERE seen >= 5 ORDER BY wrong::float / seen DESC, seen DESC LIMIT 30'),
    pool.query('SELECT question_key, disabled_at FROM ipaq_qstats WHERE disabled ORDER BY disabled_at DESC LIMIT 200'),
    pool.query('SELECT word, accent, status, note, reviewed_at FROM ipaq_word_reviews'),
    pool.query("SELECT provider, COALESCE(SUM(calls), 0)::int AS calls, COALESCE(SUM(cost_micro), 0)::bigint AS cost FROM ipaq_api_usage WHERE day >= date_trunc('month', NOW())::date GROUP BY provider"),
    require('./assess').status(),
  ]);
  const rev = new Map(words.rows.map((r) => [`${r.word}:${r.accent}`, r]));
  const levels = C.LEVELS.map((lv) => {
    const a = appr.get(lv.id);
    return { id: lv.id, ch: lv.ch, title: lv.title, titleTh: lv.titleTh, kind: lv.kind, accents: lv.accents, approved: a.signed, live: a.approved, stale: a.stale, approvedAt: a.approvedAt, hash: a.hash.slice(0, 12) };
  });
  return {
    chapters: C.CHAPTERS, levels, review: cfg.review, counts: { levels: levels.length, approved: levels.filter((l) => l.approved).length, live: levels.filter((l) => l.live).length, stale: levels.filter((l) => l.stale).length },
    validator: REPORT ? { generatedAt: REPORT.generatedAt, runs: REPORT.runs, problems: REPORT.problems.length,
      levelsPerAccent: Object.fromEntries(Object.entries(REPORT.accents).map(([k, v]) => [k, v.levels])),
      distinctQuestions: Object.fromEntries(Object.entries(REPORT.accents).map(([k, v]) => [k, v.distinctQuizQuestionsSeen])) } : null,
    flags: flags.rows, worst: worst.rows, disabled: disabled.rows,
    words: REVIEW.items.map((it) => ({ ...it, review: { us: rev.get(`${it.word}:us`) || null, gb: rev.get(`${it.word}:gb`) || null } })),
    audio: Object.fromEntries(Object.entries(audio).map(([a, m]) => [a, [...m.entries()].map(([id, x]) => ({ id, sym: LX.symOf(a, id), file: x.file, status: x.status, auto: Boolean(x.auto) }))])),
    config: { exp: cfg.exp, defaults: CFG.EXP, dailyCap: cfg.dailyCap, assess: cfg.assess, review: cfg.review }, assessStatus: assess, usage: usage.rows,
  };
}

/** ตัวอย่างด่าน: เนื้อหาที่เขียนเอง + ข้อที่สร้างได้ 1 ชุด (มีเฉลยและคำอธิบาย) */
async function preview(levelId, accent) {
  const lv = C.BY_ID.get(String(levelId || ''));
  if (!lv) throw new I.IpaqError('NOT_FOUND', 'ไม่พบด่าน', 404);
  const a = lv.accents.includes(accent) ? accent : lv.accents[0];
  const [appr, audio] = await Promise.all([I.approvals(), I.audioState()]);
  const extra = { disabled: await I.disabledKeys(), audioOk: (id) => audio[a].get(id).status === 'approved' };
  const practice = R.practiceSet(lv, a, { tts: true, audio: true }, extra);
  const quiz = R.quizSet(lv, a, { tts: true, audio: true }, extra, practice.map((q) => q.key));
  const speak = R.speakSet(lv, a, { tts: true, audio: true }, extra);
  const content = I.lessonContent(lv, a, new Map([...appr].map(([k, v]) => [k, { ...v, approved: true }])), audio[a]);
  return { level: { id: lv.id, ch: lv.ch, title: lv.title, titleTh: lv.titleTh, accents: lv.accents, approved: appr.get(lv.id).approved, hash: appr.get(lv.id).hash },
    accent: a, authored: C.deepTpl(C.authored(lv), a), content, practice, quiz, speak };
}

async function approve(adminId, ids, on) {
  const list = (Array.isArray(ids) ? ids : [ids]).map(String).filter((id) => C.BY_ID.has(id)).slice(0, 200);
  if (!list.length) throw new I.IpaqError('NOT_FOUND', 'ไม่พบด่านที่เลือก', 404);
  for (const id of list) {
    if (on) {
      await pool.query(`INSERT INTO content_reviews (content_id, content_hash, approved_by) VALUES ($1, $2, $3)
        ON CONFLICT (content_id) DO UPDATE SET content_hash = $2, approved_by = $3, approved_at = NOW()`, [`ipaq:${id}`, C.contentHash(C.BY_ID.get(id)), adminId]);
    } else await pool.query('DELETE FROM content_reviews WHERE content_id = $1', [`ipaq:${id}`]);
  }
  I.clearCache();
  return { ok: true, count: list.length };
}

async function setQuestion(adminId, key, disabled) {
  const k = String(key || '').slice(0, 96); if (!k) throw new I.IpaqError('BAD_KEY', 'ไม่พบข้อ');
  await pool.query(`INSERT INTO ipaq_qstats (question_key, disabled, disabled_by, disabled_at) VALUES ($1, $2, $3, CASE WHEN $2 THEN NOW() END)
    ON CONFLICT (question_key) DO UPDATE SET disabled = $2, disabled_by = $3, disabled_at = CASE WHEN $2 THEN NOW() END, updated_at = NOW()`, [k, Boolean(disabled), adminId]);
  I.clearCache();
  return { ok: true };
}
async function resolveFlag(adminId, id, disable) {
  const r = (await pool.query('UPDATE ipaq_flags SET resolved_at = NOW(), resolved_by = $2 WHERE id = $1 AND resolved_at IS NULL RETURNING question_key', [Number(id), adminId])).rows[0];
  if (!r) throw new I.IpaqError('NOT_FOUND', 'ไม่พบรายงาน', 404);
  if (disable) await setQuestion(adminId, r.question_key, true);
  return { ok: true };
}
async function reviewWord(adminId, word, accent, status, note) {
  const w = String(word || '').toLowerCase().slice(0, 48);
  if (!REVIEW.items.some((it) => it.word === w) && !LX.raw(w)) throw new I.IpaqError('NOT_FOUND', 'ไม่พบคำ', 404);
  if (!['us', 'gb'].includes(accent)) throw new I.IpaqError('BAD_ACCENT', 'เลือกสำเนียง');
  if (status === null || status === 'clear') await pool.query('DELETE FROM ipaq_word_reviews WHERE word = $1 AND accent = $2', [w, accent]);
  else if (['ok', 'reject'].includes(status)) {
    await pool.query(`INSERT INTO ipaq_word_reviews (word, accent, status, note, reviewed_by) VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (word, accent) DO UPDATE SET status = $3, note = $4, reviewed_by = $5, reviewed_at = NOW()`, [w, accent, status, note ? String(note).slice(0, 200) : null, adminId]);
  } else throw new I.IpaqError('BAD_STATUS', 'สถานะไม่ถูกต้อง');
  await I.loadWordReviews(true);
  return { ok: true };
}
async function setAudio(adminId, accent, soundId, status) {
  if (!['us', 'gb'].includes(accent) || !LX.soundOf(accent, soundId)) throw new I.IpaqError('NOT_FOUND', 'ไม่พบเสียง', 404);
  const st = (await I.audioState())[accent].get(soundId);
  if (!st.file) throw new I.IpaqError('NO_FILE', 'ยังไม่มีไฟล์เสียงนี้', 409);
  if (status === 'clear') await pool.query('DELETE FROM ipaq_audio WHERE accent = $1 AND sound_id = $2', [accent, soundId]);
  else if (['approved', 'disabled'].includes(status)) {
    await pool.query(`INSERT INTO ipaq_audio (accent, sound_id, file_hash, status, reviewed_by) VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (accent, sound_id) DO UPDATE SET file_hash = $3, status = $4, reviewed_by = $5, reviewed_at = NOW()`, [accent, soundId, st.hash, status, adminId]);
  } else throw new I.IpaqError('BAD_STATUS', 'สถานะไม่ถูกต้อง');
  I.clearCache();
  return { ok: true };
}
async function setConfig(adminId, body) {
  const b = body || {};
  if (b.exp && typeof b.exp === 'object') {
    const exp = {};
    for (const [k, v] of Object.entries(b.exp)) {
      if (!(k in CFG.EXP)) continue;
      const n = Number(v); if (!Number.isFinite(n) || n < CFG.EXP_BOUNDS.min || n > CFG.EXP_BOUNDS.max) throw new I.IpaqError('BAD_EXP', `EXP ${k} ต้องอยู่ระหว่าง 0–1000`);
      exp[k] = Math.round(n);
    }
    await pool.query("INSERT INTO ipaq_config (key, value, updated_by) VALUES ('exp', $1, $2) ON CONFLICT (key) DO UPDATE SET value = $1, updated_by = $2, updated_at = NOW()", [JSON.stringify(exp), adminId]);
  }
  if (b.review && typeof b.review === 'object') {
    const r = { requireApproval: b.review.requireApproval === true, audioAuto: b.review.audioAuto !== false };
    await pool.query("INSERT INTO ipaq_config (key, value, updated_by) VALUES ('review', $1, $2) ON CONFLICT (key) DO UPDATE SET value = $1, updated_by = $2, updated_at = NOW()", [JSON.stringify(r), adminId]);
  }
  if (b.dailyCap !== undefined) {
    const n = Number(b.dailyCap); if (!Number.isFinite(n) || n < 0 || n > 5000) throw new I.IpaqError('BAD_CAP', 'เพดานต้องอยู่ระหว่าง 0–5000');
    await pool.query("INSERT INTO ipaq_config (key, value, updated_by) VALUES ('dailyCap', $1, $2) ON CONFLICT (key) DO UPDATE SET value = $1, updated_by = $2, updated_at = NOW()", [JSON.stringify(Math.round(n)), adminId]);
  }
  if (b.assess && typeof b.assess === 'object') {
    const a = {};
    if (b.assess.provider !== undefined) { if (!['none', 'azure'].includes(b.assess.provider)) throw new I.IpaqError('BAD_PROVIDER', 'ผู้ให้บริการไม่ถูกต้อง'); a.provider = b.assess.provider; }
    for (const k of ['dailyCalls', 'monthlyCalls', 'perUserDaily', 'costMicroPerCall']) {
      if (b.assess[k] === undefined) continue;
      const n = Number(b.assess[k]); if (!Number.isFinite(n) || n < 0 || n > 1e7) throw new I.IpaqError('BAD_LIMIT', `${k} ไม่ถูกต้อง`);
      a[k] = Math.round(n);
    }
    const cur = (await pool.query("SELECT value FROM ipaq_config WHERE key = 'assess'")).rows[0];
    await pool.query("INSERT INTO ipaq_config (key, value, updated_by) VALUES ('assess', $1, $2) ON CONFLICT (key) DO UPDATE SET value = $1, updated_by = $2, updated_at = NOW()",
      [JSON.stringify({ ...(cur ? cur.value : {}), ...a }), adminId]);
  }
  I.clearCache();
  return (await overview()).config;
}

module.exports = { overview, preview, approve, setQuestion, resolveFlag, reviewWord, setAudio, setConfig };
