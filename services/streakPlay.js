/*
  v1.39.1 "เล่นโหมดไหนก็ได้ เติมไฟ" — วันที่เล่นจบอย่างน้อย 1 รอบในโหมดใดก็ได้ นับเป็นวัน Streak (เพิ่มจากเกณฑ์ตอบครบ 20 ข้อเดิม)
  แหล่งข้อมูล = ตารางผลการเล่นที่เซิร์ฟเวอร์บันทึกเองอยู่แล้วของแต่ละโหมด (หน้าเว็บส่ง "เล่นแล้ว" มาเองไม่ได้)
  นับเฉพาะรอบที่ "เล่นจริง" — จบเกม/ส่งคำตอบแล้ว · ไม่นับรอบที่กดเริ่มแล้วออก ยกเลิก หรือถูกปิดเพราะเริ่มรอบใหม่
  โหมดที่ระบบเดิมไม่มีประวัติรายผู้เล่น (ห้องแข่งคำศัพท์ · แบบทดสอบแกรมม่าแบบเดิม) บันทึกผ่าน mark() ลง streak_play_marks
  ตาราง/คอลัมน์ที่ยังไม่มีในฐานข้อมูล (42P01/42703) = ไม่มีข้อมูลจากโหมดนั้น (ไม่ทำให้ Streak พัง)
*/
const pool = require('../config/db');

const D = (ts) => `to_char((${ts} AT TIME ZONE 'Asia/Bangkok')::date, 'YYYY-MM-DD')`;
const IN = (ts) => `${ts} >= $2 AND ${ts} < $3`;

/** โหมด → SQL ที่คืนวัน (d) ที่เล่นจบอย่างน้อย 1 รอบ · $1 = userId · $2/$3 = ช่วงเวลา [from, to) */
const SOURCES = {
  vocab: `SELECT DISTINCT ${D('t')} AS d FROM (
            SELECT (SELECT MAX((v->>'at')::timestamptz) FROM jsonb_each(s.answers) e(k, v)) AS t FROM vocab_lesson_sessions s
             WHERE s.user_id = $1 AND jsonb_typeof(s.questions) = 'array' AND jsonb_array_length(s.questions) > 0
               AND (SELECT COUNT(*) FROM jsonb_object_keys(s.answers)) >= jsonb_array_length(s.questions)) x WHERE ${IN('t')}`,
  phrases: `SELECT DISTINCT ${D('finished_at')} AS d FROM phrase_sessions
             WHERE user_id = $1 AND ${IN('finished_at')} AND (SELECT COUNT(*) FROM jsonb_object_keys(answers)) >= GREATEST(1, jsonb_array_length(items))`,
  c2: `SELECT DISTINCT ${D('finished_at')} AS d FROM c2_sessions
        WHERE user_id = $1 AND ${IN('finished_at')} AND (SELECT COUNT(*) FROM jsonb_object_keys(answers)) > 0`,
  grammar: `SELECT DISTINCT d FROM (
              SELECT ${D('completed_at')} AS d FROM grammar_daily WHERE user_id = $1 AND ${IN('completed_at')}
              UNION ALL SELECT ${D('MIN(created_at)')} FROM grammar_attempts WHERE user_id = $1 AND ${IN('created_at')} AND session_id IS NOT NULL
                GROUP BY session_id HAVING COUNT(*) >= 5
              UNION ALL SELECT ${D('completed_at')} FROM grammar_placements WHERE user_id = $1 AND status = 'completed' AND ${IN('completed_at')}) x`,
  writing: `SELECT DISTINCT d FROM (
              SELECT ${D('created_at')} AS d FROM grammar_writings WHERE user_id = $1 AND ${IN('created_at')}
              UNION ALL SELECT ${D('created_at')} FROM writing_studio_logs WHERE user_id = $1 AND ${IN('created_at')}) x`,
  speak: `SELECT DISTINCT ${D('updated_at')} AS d FROM speaking_progress WHERE user_id = $1 AND attempts > 0 AND ${IN('updated_at')}`,
  graded: `SELECT DISTINCT ${D('updated_at')} AS d FROM graded_progress WHERE user_id = $1 AND attempts > 0 AND total > 0 AND ${IN('updated_at')}`,
  work: `SELECT DISTINCT ${D('finished_at')} AS d FROM work_sessions WHERE user_id = $1 AND status = 'finished' AND score IS NOT NULL AND ${IN('finished_at')}`,
  themes: `SELECT DISTINCT ${D('finished_at')} AS d FROM theme_vocab_sessions WHERE user_id = $1 AND status = 'finished' AND score IS NOT NULL AND ${IN('finished_at')}`,
  atlas: `SELECT DISTINCT ${D('updated_at')} AS d FROM atlas_unit_progress WHERE user_id = $1 AND answered > 0 AND ${IN('updated_at')}`,
  ipa: `SELECT DISTINCT d FROM (
          SELECT ${D('finished_at')} AS d FROM ipaq_runs WHERE user_id = $1 AND status = 'done' AND ${IN('finished_at')}
          UNION ALL SELECT ${D('finished_at')} FROM ipa_sessions WHERE user_id = $1 AND ${IN('finished_at')}) x`,
  toeic: `SELECT DISTINCT d FROM (
            SELECT ${D('finished_at')} AS d FROM toeic_sessions WHERE user_id = $1 AND status = 'finished' AND ${IN('finished_at')}
            UNION ALL SELECT ${D('finished_at')} FROM toeic_full_tests WHERE user_id = $1 AND status = 'finished' AND ${IN('finished_at')}) x`,
  tcas: `SELECT DISTINCT ${D('finished_at')} AS d FROM tcas_sessions
          WHERE user_id = $1 AND ${IN('finished_at')} AND (SELECT COUNT(*) FROM jsonb_object_keys(COALESCE(answers, '{}'::jsonb))) > 0`,
  endless: `SELECT DISTINCT ${D('ended_at')} AS d FROM endless_runs WHERE user_id = $1 AND status = 'over' AND answered > 0 AND ${IN('ended_at')}`,
  picquest: `SELECT DISTINCT ${D('run_done_at')} AS d FROM picture_quest_progress WHERE user_id = $1 AND ${IN('run_done_at')}`,
  crossword: `SELECT DISTINCT d FROM (
                SELECT ${D('completed_at')} AS d FROM daily_crossword_progress WHERE user_id = $1 AND ${IN('completed_at')}
                UNION ALL SELECT ${D('r.finished_at')} FROM crossword_rooms r   -- เริ่มจากคำที่ผู้เล่นไขได้ (มี index user_id) ไม่สแกนทุกห้อง
                  WHERE r.id IN (SELECT room_id FROM crossword_solves WHERE user_id = $1) AND r.status = 'finished' AND ${IN('r.finished_at')}) x`,
  wordtiles: `SELECT DISTINCT ${D('g.finished_at')} AS d FROM wt_players p JOIN wt_games g ON g.id = p.game_id
               WHERE p.user_id = $1 AND g.status = 'finished' AND p.plays > 0 AND ${IN('g.finished_at')}`,
  raid: `SELECT DISTINCT ${D('finished_at')} AS d FROM raid_attempts
          WHERE user_id = $1 AND status IN ('finished', 'expired') AND answered > 0 AND ${IN('finished_at')}`,
  ranked: `SELECT DISTINCT ${D('m.finished_at')} AS d FROM ranked_matches m
            WHERE m.status = 'finished' AND ${IN('m.finished_at')}
              AND (m.user_id = $1 OR m.player2_id = $1 OR EXISTS (SELECT 1 FROM ranked_match_players p WHERE p.match_id = m.id AND p.user_id = $1))
              AND NOT EXISTS (SELECT 1 FROM ranked_match_players p WHERE p.match_id = m.id AND p.user_id = $1 AND p.forfeit_reason IS NOT NULL)`,
  boss: `SELECT DISTINCT ${D('completed_at')} AS d FROM assessments WHERE user_id = $1 AND status = 'completed' AND ${IN('completed_at')}`,
  placement: `SELECT DISTINCT ${D('completed_at')} AS d FROM placement_attempts WHERE user_id = $1 AND status = 'completed' AND ${IN('completed_at')}`,
  event: `SELECT DISTINCT d FROM (
            SELECT ${D('ended_at')} AS d FROM xmas_runs WHERE user_id = $1 AND status IN ('won', 'lost') AND answered > 0 AND ${IN('ended_at')}
            UNION ALL SELECT ${D('finished_at')} FROM event_challenge_attempts WHERE user_id = $1 AND ${IN('finished_at')}) x`,
  marked: `SELECT to_char(day, 'YYYY-MM-DD') AS d, mode FROM streak_play_marks WHERE user_id = $1
            AND day >= ($2::timestamptz AT TIME ZONE 'Asia/Bangkok')::date AND day < ($3::timestamptz AT TIME ZONE 'Asia/Bangkok')::date`,
};
const MODES = Object.keys(SOURCES).filter((k) => k !== 'marked');

// เวลาเริ่มวัน (เที่ยงคืนเวลาไทย) ของ 'YYYY-MM-DD'
const startOf = (d) => new Date(Date.parse(`${d}T00:00:00+07:00`));
const nextDay = (d) => new Date(Date.parse(`${d}T00:00:00+07:00`) + 86400000);

/**
 * วันที่เล่นจบอย่างน้อย 1 รอบ ในช่วง [from, today] (เวลาไทย) → Map(day → [mode,...])
 * แต่ละแหล่งแยกกัน: ตาราง/คอลัมน์ไม่มี = ข้าม · ข้อผิดพลาดอื่นโยนต่อ (ไม่เงียบ)
 */
async function playedDays(db, userId, from, today) {
  const a = startOf(from); const b = nextDay(today);
  const out = new Map();
  const add = (d, mode) => { if (!d) return; if (!out.has(d)) out.set(d, []); if (!out.get(d).includes(mode)) out.get(d).push(mode); };
  for (const [mode, sql] of Object.entries(SOURCES)) {
    let rows;
    try { rows = (await db.query(sql, [userId, a, b])).rows; } catch (err) {
      if (err.code === '42P01' || err.code === '42703') continue;
      throw err;
    }
    rows.forEach((r) => add(r.d, mode === 'marked' ? r.mode : mode));
  }
  return out;
}

/** บันทึกว่าเล่นจบ 1 รอบวันนี้ (เฉพาะโหมดที่ไม่มีประวัติในตารางของตัวเอง) — ไม่โยนข้อผิดพลาดให้ผลเกมพัง */
async function mark(userId, mode) {
  const uid = Number(userId);
  if (!Number.isInteger(uid) || uid <= 0) return false;
  try {
    await pool.query(
      `INSERT INTO streak_play_marks (user_id, day, mode) VALUES ($1, (NOW() AT TIME ZONE 'Asia/Bangkok')::date, $2)
       ON CONFLICT DO NOTHING`, [uid, String(mode).slice(0, 24)]);
    return true;
  } catch (err) { console.error('[streakPlay/mark]', err.message); return false; }
}

module.exports = { playedDays, mark, MODES, SOURCES };
