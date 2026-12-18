/*
  IPA Quest — ผู้ให้บริการประเมินการออกเสียง (เสียบเปลี่ยนได้)
    none   (ค่าเริ่มต้น) ไม่มีการประเมิน · หน้าเว็บใช้ "อัดแล้วฟังเทียบเอง" (ฟรี) — ไม่มีคะแนน
    azure  Azure Speech Pronunciation Assessment (REST) · ต้องตั้ง AZURE_SPEECH_KEY / AZURE_SPEECH_REGION ใน environment ของเซิร์ฟเวอร์
           คีย์ไม่ออกไปหน้าเว็บ · เสียงส่งต่อไปประเมินแล้วทิ้ง (ไม่บันทึกไฟล์) · มีเพดานรายวัน/รายเดือน/ต่อบัญชี
           ⚠️ ยังไม่เคยทดสอบกับบริการจริง (ไม่มีคีย์ในสภาพแวดล้อมพัฒนา) — ผู้ดูแลต้องทดสอบก่อนเปิดใช้
  ห้ามสร้างคะแนนเอง: ถ้าผู้ให้บริการไม่ตอบ/ตอบไม่ครบ = แจ้งว่าประเมินไม่ได้ ไม่เดาคะแนน
*/
'use strict';
const pool = require('../../config/db');
const I = require('./index');
const { grantOnce } = require('../../utils/exp');
const CFG = require('../../config/ipaQuest');
const LX = require('./lexicon');

const MAX_BYTES = 512 * 1024;   // ~15 วินาที WAV 16 kHz mono
const PASS = 80;

function azureReady() { return Boolean(process.env.AZURE_SPEECH_KEY && process.env.AZURE_SPEECH_REGION); }
async function status() {
  const cfg = await I.config();
  const provider = cfg.assess.provider === 'azure' && azureReady() ? 'azure' : 'none';
  return { provider, configured: cfg.assess.provider, azureKeyPresent: azureReady() };
}

/** จองโควตา (นับก่อนเรียก กันเรียกพร้อมกันจนทะลุเพดาน) · คืน false เมื่อเต็ม */
async function reserve(userId, provider, cfg) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`ipaq-assess:${provider}`]);
    const day = I.bkkDay(); const month = day.slice(0, 7);
    const [d, m, u] = await Promise.all([
      client.query('SELECT COALESCE(SUM(calls), 0)::int AS n FROM ipaq_api_usage WHERE day = $1 AND provider = $2', [day, provider]),
      client.query("SELECT COALESCE(SUM(calls), 0)::int AS n FROM ipaq_api_usage WHERE to_char(day, 'YYYY-MM') = $1 AND provider = $2", [month, provider]),
      client.query('SELECT COALESCE(SUM(calls), 0)::int AS n FROM ipaq_api_usage WHERE day = $1 AND provider = $2 AND user_id = $3', [day, provider, userId]),
    ]);
    const a = cfg.assess;
    if (d.rows[0].n >= a.dailyCalls) { await client.query('ROLLBACK'); return { ok: false, code: 'DAILY_CAP', msg: 'วันนี้ใช้การประเมินเสียงครบโควตาของระบบแล้ว ใช้โหมดฟังเทียบเองได้' }; }
    if (m.rows[0].n >= a.monthlyCalls) { await client.query('ROLLBACK'); return { ok: false, code: 'MONTHLY_CAP', msg: 'เดือนนี้ใช้การประเมินเสียงครบโควตาของระบบแล้ว ใช้โหมดฟังเทียบเองได้' }; }
    if (u.rows[0].n >= a.perUserDaily) { await client.query('ROLLBACK'); return { ok: false, code: 'USER_CAP', msg: `วันนี้ประเมินครบ ${a.perUserDaily} ครั้งแล้ว พรุ่งนี้ประเมินต่อได้` }; }
    await client.query(`INSERT INTO ipaq_api_usage (day, provider, user_id, calls, cost_micro) VALUES ($1, $2, $3, 1, $4)
      ON CONFLICT (day, provider, user_id) DO UPDATE SET calls = ipaq_api_usage.calls + 1, cost_micro = ipaq_api_usage.cost_micro + $4`, [day, provider, userId, a.costMicroPerCall]);
    await client.query('COMMIT');
    return { ok: true };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally { client.release(); }
}

async function callAzure(audio, referenceText, accent) {
  const lang = accent === 'gb' ? 'en-GB' : 'en-US';
  const pa = Buffer.from(JSON.stringify({ ReferenceText: referenceText, GradingSystem: 'HundredMark', Granularity: 'Phoneme', Dimension: 'Comprehensive' })).toString('base64');
  const url = `https://${encodeURIComponent(process.env.AZURE_SPEECH_REGION)}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=${lang}&format=detailed`;
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch(url, { method: 'POST', signal: ctrl.signal,
      headers: { 'Ocp-Apim-Subscription-Key': process.env.AZURE_SPEECH_KEY, 'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000', Accept: 'application/json', 'Pronunciation-Assessment': pa },
      body: audio });
    if (!r.ok) return { error: `HTTP_${r.status}` };
    const j = await r.json();
    const best = j && j.NBest && j.NBest[0];
    const s = best && (best.PronunciationAssessment || best);
    if (!s || !Number.isFinite(s.AccuracyScore) || !Number.isFinite(s.PronScore)) return { error: 'NO_SCORE' };
    return { scores: { accuracy: Math.round(s.AccuracyScore), fluency: Number.isFinite(s.FluencyScore) ? Math.round(s.FluencyScore) : null,
      completeness: Number.isFinite(s.CompletenessScore) ? Math.round(s.CompletenessScore) : null, overall: Math.round(s.PronScore) }, recognized: String(best.Display || best.Lexical || '').slice(0, 120) };
  } catch (e) {
    return { error: e.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK' };
  } finally { clearTimeout(t); }
}

/** ประเมินข้อพูดในรอบ (เป้าหมายต้องเป็นคำ/ประโยคในรอบของผู้เล่นเอง — ส่งข้อความอื่นมาประเมินไม่ได้) */
async function assess(userId, runId, i, audio) {
  const st = await status();
  if (st.provider === 'none') throw new I.IpaqError('NO_PROVIDER', 'ยังไม่ได้เปิดระบบประเมินการออกเสียง — ใช้โหมดอัดแล้วฟังเทียบเองได้', 503);
  if (!Buffer.isBuffer(audio) || audio.length < 1000) throw new I.IpaqError('NO_AUDIO', 'ไม่พบเสียงที่อัด');
  if (audio.length > MAX_BYTES) throw new I.IpaqError('TOO_LONG', 'เสียงยาวเกินไป (ไม่เกินประมาณ 15 วินาที)', 413);
  if (audio.slice(0, 4).toString() !== 'RIFF' || audio.slice(8, 12).toString() !== 'WAVE') throw new I.IpaqError('BAD_AUDIO', 'รูปแบบเสียงต้องเป็น WAV');
  const r = (await pool.query('SELECT accent, data, status FROM ipaq_runs WHERE id = $1 AND user_id = $2', [Number(runId), userId])).rows[0];
  if (!r) throw new I.IpaqError('NOT_FOUND', 'ไม่พบรอบนี้', 404);
  const q = (r.data.speak || [])[Number(i)];
  if (!q) throw new I.IpaqError('BAD_INDEX', 'ไม่พบข้อนี้');
  const target = q.sentence || q.word || (q.words && q.words[0] && q.words[0].word);
  if (!target) throw new I.IpaqError('NO_TARGET', 'ข้อนี้ประเมินด้วยระบบไม่ได้ (เสียงเดี่ยว) ใช้การฟังเทียบ');
  const cfg = await I.config();
  const res = await reserve(userId, st.provider, cfg);
  if (!res.ok) throw new I.IpaqError(res.code, res.msg, 429);
  const out = await callAzure(audio, target, r.accent);
  if (out.error) {
    await pool.query("INSERT INTO ipaq_pron (user_id, accent, target, sound_id, mode, provider, scores, passed) VALUES ($1, $2, $3, $4, 'assessed', $5, $6, NULL)",
      [userId, r.accent, target.slice(0, 80), (q.tags || [])[0] || null, st.provider, JSON.stringify({ error: out.error })]);
    throw new I.IpaqError('ASSESS_FAILED', 'ประเมินไม่สำเร็จ (ระบบไม่ได้ให้คะแนน) ลองใหม่หรือใช้การฟังเทียบ', 502);
  }
  const passed = out.scores.overall >= PASS;
  const sound = (q.tags || [])[0] || null;
  await pool.query("INSERT INTO ipaq_pron (user_id, accent, target, sound_id, mode, provider, scores, passed) VALUES ($1, $2, $3, $4, 'assessed', $5, $6, $7)",
    [userId, r.accent, target.slice(0, 80), sound, st.provider, JSON.stringify(out.scores), passed]);
  if (sound && LX.soundOf(r.accent, sound)) {
    await pool.query(`INSERT INTO ipaq_sounds (user_id, accent, sound_id, speak_assessed, speak_pass) VALUES ($1, $2, $3, 1, $4)
      ON CONFLICT (user_id, accent, sound_id) DO UPDATE SET speak_assessed = ipaq_sounds.speak_assessed + 1, speak_pass = ipaq_sounds.speak_pass + $4, updated_at = NOW()`,
    [userId, r.accent, sound, passed ? 1 : 0]);
  }
  let exp = null;
  if (passed) exp = await grantOnce(userId, `ipaq:pron:${I.bkkDay()}:${target.slice(0, 50)}`, cfg.exp.pronPass, { reason: 'ipaq_pron', dailyCap: cfg.dailyCap, capReasons: CFG.CAP_REASONS });
  return { provider: st.provider, scores: out.scores, recognized: out.recognized, passed, passMark: PASS, exp };
}

module.exports = { status, assess, MAX_BYTES, azureReady };
