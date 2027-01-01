/*
  v1.30.0 Picture Quest — แตะภาพ พิมพ์ศัพท์ (/api/picture-quest)
  - ด่าน = ภาพฉากเรนเดอร์สมจริง (Blender) มีหลายวัตถุ (data/picture-quest/<id>.json จาก scripts/picquest/blender_scenes.py + build_photos.py) · จำนวนเป้าหมายตามข้อมูลแต่ละด่าน
  - ส่งให้หน้าเว็บ: ภาพ webp (ไม่มีตัวอักษร · id กลาง o1…) + พื้นที่แตะแบบพิกัดสัมพัทธ์ (0–1) · คำตอบ/คำแปล/ประโยคตัวอย่างส่งเฉพาะชิ้นที่ตอบได้แล้ว
  - ตรวจคำตอบที่เซิร์ฟเวอร์: ตัดช่องว่างเกิน · ไม่สนตัวพิมพ์ · ขีด/อัญประกาศ · คำนำหน้า a/an/the · รับคำเรียกอื่นตามข้อมูล (accept[])
    สะกดใกล้เคียง = บอกให้แก้ แต่ไม่นับว่าถูก
  - ความคืบหน้าต่อบัญชีต่อด่าน (เล่นต่อหลังรีเฟรช) · ทายถูกแต่ละชิ้นครั้งแรก = EXP (key pq:<ด่าน>:<ชิ้น>) · จบด่านครั้งแรก = โบนัส (key pq:<ด่าน>) → หลายแท็บ/ส่งซ้ำไม่ได้ EXP เพิ่ม
*/
const fs = require('node:fs');
const path = require('node:path');
const pool = require('../config/db');
const { grantOnce } = require('../utils/exp');

const DIR = path.join(__dirname, '..', 'data', 'picture-quest');
const ORDER = ['classroom', 'kitchen', 'bedroom', 'bathroom', 'living-room', 'garden', 'office', 'workbench'];   // v1.30.0 เพิ่ม 5 ด่าน (เรียงจากง่าย → ยาก)
const EXP_PER_OBJECT = 3;     // v1.30.0 ทายถูกแต่ละชิ้น (ครั้งแรกของชิ้นนั้น) ได้ทันที
const EXP_CLEAR_BONUS = 10;   // โบนัสจบด่านครั้งแรก
const expTotal = (s) => s.objects.length * EXP_PER_OBJECT + EXP_CLEAR_BONUS;

class PQError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code; } }

let SCENES = null;
function load() {
  if (SCENES) return SCENES;
  SCENES = new Map();
  for (const id of ORDER) {
    const s = JSON.parse(fs.readFileSync(path.join(DIR, `${id}.json`), 'utf8'));
    s.byId = new Map(s.objects.map((o) => [o.id, o]));
    // ภาพเรนเดอร์จริง (webp) เป็น <image> ใน SVG เดียวกับพื้นที่แตะ → ย่อ/ขยาย/เลื่อนชุดเดียวกัน · ไม่มีชื่อเฉลยในภาพหรือชื่อไฟล์
    s.image = `<image href="${s.photo}" x="0" y="0" width="${s.view[0]}" height="${s.view[1]}" preserveAspectRatio="none"/>`;
    SCENES.set(id, s);
  }
  return SCENES;
}
const sceneOf = (id) => { const s = load().get(String(id || '')); if (!s) throw new PQError(404, 'ไม่พบด่านนี้', 'NOT_FOUND'); return s; };

/** ทำให้คำตอบเป็นรูปมาตรฐาน */
function norm(t) {
  return String(t == null ? '' : t).toLowerCase().normalize('NFKC').replace(/[’'`]/g, '').replace(/[-_/.,!?;:()"]+/g, ' ')
    .replace(/\s+/g, ' ').trim().replace(/^(a|an|the) /, '');
}
function lev(a, b) {
  const m = a.length; const n = b.length; if (Math.abs(m - n) > 3) return 9;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i += 1) {
    const cur = [i];
    for (let j = 1; j <= n; j += 1) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
/** ผลตรวจ: correct · near (สะกดใกล้เคียง) */
function judge(obj, text) {
  const t = norm(text).slice(0, 60);
  if (!t) return { correct: false, near: false, empty: true };
  const acc = obj.accept.map(norm);
  const flat = (x) => x.replace(/ /g, '');   // เขียนติดกัน/เว้นวรรค ถือว่าเหมือนกัน (trashcan = trash can)
  if (acc.includes(t) || acc.map(flat).includes(flat(t))) return { correct: true, near: false };
  const near = acc.some((a) => { const d = lev(t, a); return a.length <= 4 ? d <= 1 : a.length <= 8 ? d <= 2 : d <= 3; });
  return { correct: false, near };
}
function hintOf(obj) {
  const w = obj.word;
  return { first: w[0].toUpperCase(), letters: w.replace(/ /g, '').length, pattern: w.split(' ').map((p, i) => (i === 0 ? p[0].toUpperCase() : '') + '_'.repeat(i === 0 ? p.length - 1 : p.length)).join('  ') };
}
const reveal = (o, hinted) => ({ word: o.word, th: o.th, example: o.example, exampleTh: o.exampleTh, hinted: hinted.includes(o.id) });
const rel = (s, poly) => poly.map(([x, y]) => [Math.round((x / s.view[0]) * 10000) / 10000, Math.round((y / s.view[1]) * 10000) / 10000]);

async function rowOf(userId, sceneId, db = pool) {
  const r = await db.query('SELECT * FROM picture_quest_progress WHERE user_id = $1 AND scene_id = $2', [userId, sceneId]);
  return r.rows[0] || null;
}

async function overview(userId) {
  const rows = (await pool.query('SELECT * FROM picture_quest_progress WHERE user_id = $1', [userId])).rows;
  const by = new Map(rows.map((r) => [r.scene_id, r]));
  return {
    scenes: ORDER.map((id) => {
      const s = sceneOf(id); const r = by.get(id);
      return { id, title: s.title, titleTh: s.titleTh, cefr: s.cefr, total: s.objects.length, found: r ? Object.keys(r.found).length : 0,
        completed: Boolean(r && r.completed_at), expEarned: r ? r.exp_gained : 0, exp: expTotal(s) };
    }),
  };
}

async function open(userId, sceneId) {
  const s = sceneOf(sceneId);
  const r = await rowOf(userId, s.id);
  const found = r ? r.found : {}; const hinted = r ? r.hinted : [];
  return {
    id: s.id, title: s.title, titleTh: s.titleTh, cefr: s.cefr, view: s.view, image: s.image, total: s.objects.length,
    photo: s.photo, exp: expTotal(s), expPerObject: EXP_PER_OBJECT, expBonus: EXP_CLEAR_BONUS, completed: Boolean(r && r.completed_at), runDone: Boolean(r && r.run_done_at), expEarned: r ? r.exp_gained : 0,
    objects: s.objects.map((o, i) => ({ id: o.id, n: i + 1, area: rel(s, o.poly), found: Boolean(found[o.id]), ...(found[o.id] ? reveal(o, hinted) : {}), hint: hinted.includes(o.id) ? hintOf(o) : null })),
  };
}

async function hint(userId, sceneId, objId) {
  const s = sceneOf(sceneId); const o = s.byId.get(String(objId || ''));
  if (!o) throw new PQError(400, 'ไม่พบวัตถุนี้', 'BAD_OBJECT');
  await pool.query(
    `INSERT INTO picture_quest_progress (user_id, scene_id, hinted) VALUES ($1, $2, jsonb_build_array($3::text))
     ON CONFLICT (user_id, scene_id) DO UPDATE SET hinted = CASE WHEN picture_quest_progress.hinted ? $3 THEN picture_quest_progress.hinted ELSE picture_quest_progress.hinted || jsonb_build_array($3::text) END, updated_at = NOW()`,
    [userId, s.id, o.id]);
  return { id: o.id, hint: hintOf(o) };
}

async function answer(userId, sceneId, objId, text) {
  const s = sceneOf(sceneId); const o = s.byId.get(String(objId || ''));
  if (!o) throw new PQError(400, 'ไม่พบวัตถุนี้', 'BAD_OBJECT');
  const j = judge(o, text);
  if (j.empty) throw new PQError(400, 'พิมพ์คำตอบก่อน', 'EMPTY');
  if (!j.correct) {
    await pool.query(`INSERT INTO picture_quest_progress (user_id, scene_id, wrong) VALUES ($1, $2, 1)
      ON CONFLICT (user_id, scene_id) DO UPDATE SET wrong = picture_quest_progress.wrong + 1, updated_at = NOW()`, [userId, s.id]);
    return { correct: false, near: j.near };
  }
  // บันทึกแบบ atomic: นับซ้ำไม่ได้ · หลายแท็บพร้อมกันได้ผลเดียวกัน
  const r = (await pool.query(
    `INSERT INTO picture_quest_progress (user_id, scene_id, found) VALUES ($1, $2, jsonb_build_object($3::text, NOW()))
     ON CONFLICT (user_id, scene_id) DO UPDATE SET found = CASE WHEN picture_quest_progress.found ? $3 THEN picture_quest_progress.found ELSE picture_quest_progress.found || jsonb_build_object($3::text, NOW()) END, updated_at = NOW()
     RETURNING found, hinted, completed_at`, [userId, s.id, o.id])).rows[0];
  const nFound = Object.keys(r.found).length;
  const out = { correct: true, id: o.id, ...reveal(o, r.hinted), found: nFound, total: s.objects.length, done: nFound >= s.objects.length };
  // v1.30.0 EXP รายชิ้น: ครั้งแรกที่ทายชิ้นนี้ถูก (key ต่อชิ้น → หลายแท็บ/ส่งซ้ำได้ครั้งเดียว)
  //   ผ่านด่านไปแล้วก่อนมีระบบนี้ (ได้ EXP ทั้งด่านแล้ว) → เล่นซ้ำไม่ได้ EXP รายชิ้นเพิ่ม
  if (!r.completed_at) {
    const gp = await grantOnce(userId, `pq:${s.id}:${o.id}`, EXP_PER_OBJECT, { reason: 'picture_quest' });
    if (gp && gp.gained) await pool.query('UPDATE picture_quest_progress SET exp_gained = exp_gained + $3 WHERE user_id = $1 AND scene_id = $2', [userId, s.id, gp.gained]);
    out.exp = { gained: (gp && gp.gained) || 0, levelInfo: gp && gp.levelInfo, leveledUp: gp && gp.leveledUp };
  }
  if (out.done) {
    // จบรอบ: ตั้งเวลาจบ (ครั้งแรก = completed_at) แล้วให้ EXP ครั้งเดียว (exp_awards key เดียวต่อด่าน)
    const fin = (await pool.query(
      `UPDATE picture_quest_progress SET run_done_at = COALESCE(run_done_at, NOW()), completed_at = COALESCE(completed_at, NOW())
        WHERE user_id = $1 AND scene_id = $2 RETURNING completed_at`, [userId, s.id])).rows[0];
    // v1.42.0 (แพตช์เดิม) ฉายาขั้น 4–5 นับ "รอบล่าสุดไม่ใช้คำใบ้ ไม่แตะผิด" → บันทึกทันทีที่จบรอบ (ก่อนผู้เล่นกดเล่นใหม่แล้วรอบถูกล้าง)
    require('./modeTitles').syncSoon(userId, ['picquest']);
    const g = await grantOnce(userId, `pq:${s.id}`, EXP_CLEAR_BONUS, { reason: 'picture_quest' });   // โบนัสจบด่าน (key เดิมของด่าน → คนที่เคยผ่านแล้วไม่ได้ซ้ำ)
    if (g && g.gained) await pool.query('UPDATE picture_quest_progress SET exp_gained = exp_gained + $3 WHERE user_id = $1 AND scene_id = $2', [userId, s.id, g.gained]);
    const piece = out.exp ? out.exp.gained : 0;
    out.exp = { gained: piece + ((g && g.gained) || 0), piece, bonus: (g && g.gained) || 0, levelInfo: (g && g.levelInfo) || (out.exp && out.exp.levelInfo), leveledUp: Boolean((g && g.leveledUp) || (out.exp && out.exp.leveledUp)) };
    out.firstClear = Boolean(fin && (g && g.gained));
    out.summary = s.objects.map((x) => ({ id: x.id, ...reveal(x, r.hinted) }));
  }
  return out;
}

/** เล่นด่านเดิมซ้ำ (เฉพาะด่านที่จบแล้ว) — ไม่ให้ EXP ซ้ำ */
async function replay(userId, sceneId) {
  const s = sceneOf(sceneId);
  const r = await rowOf(userId, s.id);
  if (!r || !r.run_done_at) throw new PQError(409, 'ยังเล่นด่านนี้ไม่จบ', 'NOT_DONE');
  await pool.query("UPDATE picture_quest_progress SET found = '{}'::jsonb, hinted = '[]'::jsonb, wrong = 0, runs = runs + 1, run_done_at = NULL, updated_at = NOW() WHERE user_id = $1 AND scene_id = $2", [userId, s.id]);
  return open(userId, s.id);
}

module.exports = { PQError, overview, open, hint, answer, replay, judge, norm, hintOf, EXP_PER_OBJECT, EXP_CLEAR_BONUS, _scenes: load };
