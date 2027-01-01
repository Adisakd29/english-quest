/*
  v1.39.0 ฉายาประจำโหมด (config/modeTitles.js) — คำนวณจากผลการเล่นจริงในฐานข้อมูล แล้วบันทึกฉายาที่ได้ใหม่ (ไม่ถอดคืน)
  sync(userId[, modes]): เรียกตอนเปิดรายการฉายา / ตรวจฉายาใหม่ (GET /api/titles/unseen ที่หน้าเว็บเรียกตอนเปิดแอป เปลี่ยนหน้า กลับมาที่แท็บ)
    และหลังเหตุการณ์ที่ระบบเดิมไม่บันทึกผล (ชนะห้องแข่งคำศัพท์ → bump)
    ได้ฉายาโหมดครั้งแรก (ยังไม่เคยเลือก) → ตั้งเป็นฉายาโหมดที่แสดง (ขั้นสูงสุดที่เพิ่งได้) · ไม่ทับที่ผู้เล่นเลือกเอง
  ตารางของโหมดที่ยังไม่มีในฐานข้อมูล (42P01) = 0 · ไม่มีการนับจากข้อมูลที่หน้าเว็บส่งมาเอง
*/
const pool = require('../config/db');
const M = require('../config/modeTitles');
const FISH = require('../config/calmFish');

async function num(sql, args) {
  try { const r = (await pool.query(sql, args)).rows[0]; return Number(r ? r.n : 0) || 0; } catch (err) { if (err.code === '42P01' || err.code === '42703') return 0; throw err; }
}
const GRADED_PASS = 0.6;   // เท่ากับ services/graded (อ่านผ่าน 60%)

/** ตัวชี้วัดของแต่ละโหมด (userId → จำนวน) */
const METRICS = {
  vocab_known: (u) => num("SELECT COUNT(*)::int AS n FROM word_progress WHERE user_id = $1 AND status = 'known'", [u]),
  grammar_correct: (u) => num('SELECT COUNT(*)::int AS n FROM grammar_attempts WHERE user_id = $1 AND correct = TRUE', [u]),
  writing_passed: (u) => num('SELECT COUNT(*)::int AS n FROM grammar_writings WHERE user_id = $1 AND passed = TRUE', [u]),
  phrases_known: (u) => num("SELECT COUNT(*)::int AS n FROM phrase_progress WHERE user_id = $1 AND status = 'known'", [u]),
  speak_passed: (u) => num('SELECT COUNT(*)::int AS n FROM speaking_progress WHERE user_id = $1 AND first_pass_at IS NOT NULL', [u]),
  graded_passed: (u) => num('SELECT COUNT(DISTINCT text_id)::int AS n FROM graded_progress WHERE user_id = $1 AND total > 0 AND best_score::numeric >= total * $2::numeric', [u, GRADED_PASS]),
  work_items: (u) => num('SELECT COUNT(*)::int AS n FROM work_progress WHERE user_id = $1 AND correct > 0', [u]),
  theme_items: (u) => num('SELECT COUNT(*)::int AS n FROM theme_vocab_progress WHERE user_id = $1 AND correct > 0', [u]),
  atlas_collected: (u) => num('SELECT COUNT(*)::int AS n FROM atlas_collection WHERE user_id = $1', [u]),
  c2_sessions: (u) => num('SELECT COUNT(*)::int AS n FROM c2_sessions WHERE user_id = $1 AND finished_at IS NOT NULL', [u]),
  toeic_done: async (u) => (await num("SELECT COUNT(*)::int AS n FROM toeic_sessions WHERE user_id = $1 AND status = 'finished'", [u]))
    + (await num("SELECT COUNT(*)::int AS n FROM toeic_full_tests WHERE user_id = $1 AND status = 'finished'", [u])),
  tcas_mocks: (u) => num("SELECT COUNT(*)::int AS n FROM tcas_sessions WHERE user_id = $1 AND mode = 'mock' AND finished_at IS NOT NULL", [u]),
  endless_best: (u) => num('SELECT COALESCE(MAX(score), 0)::int AS n FROM endless_runs WHERE user_id = $1', [u]),
  picquest_scenes: (u) => num('SELECT COUNT(*)::int AS n FROM picture_quest_progress WHERE user_id = $1 AND completed_at IS NOT NULL', [u]),
  crossword_done: async (u) => (await num('SELECT COUNT(*)::int AS n FROM daily_crossword_progress WHERE user_id = $1 AND completed_at IS NOT NULL', [u]))
    + (await num(`SELECT COUNT(DISTINCT s.room_id)::int AS n FROM crossword_solves s JOIN crossword_rooms r ON r.id = s.room_id
                   WHERE s.user_id = $1 AND r.status = 'finished'`, [u])),
  wordtiles_wins: (u) => num(`SELECT COUNT(*)::int AS n FROM wt_players p JOIN wt_games g ON g.id = p.game_id
     WHERE p.user_id = $1 AND g.status = 'finished' AND g.winner_slot = p.slot AND p.plays >= 3`, [u]),
  battle_wins: (u) => num("SELECT COALESCE(SUM(n), 0)::int AS n FROM user_mode_stats WHERE user_id = $1 AND stat = 'battle_wins'", [u]),
  streak_best: (u) => num('SELECT COALESCE(MAX(best), 0)::int AS n FROM user_streaks WHERE user_id = $1', [u]),
  calm_level: async (u) => require('../utils/calmLevel').calmLevel(await num('SELECT exp AS n FROM user_calm WHERE user_id = $1', [u])).level,   // v1.41.0 จุดพักใจ
  // ---- ใช้เฉพาะฉายาลับ ----
  gold_modes: (u) => num(`SELECT COUNT(*)::int AS n FROM user_mode_titles WHERE user_id = $1 AND title_id LIKE '%-3' AND title_id NOT LIKE 'secret-%' AND title_id NOT LIKE 'feat-%'`, [u]),
  // v1.42.0 ไม่นับฉายาท้าทาย (feat-*) เป็น "โหมด" — ความหมายเดิม = จำนวนโหมดจริงที่มีฉายา
  modes_covered: (u) => num(`SELECT COUNT(DISTINCT split_part(title_id, '-', 1))::int AS n FROM user_mode_titles WHERE user_id = $1 AND title_id NOT LIKE 'secret-%' AND title_id NOT LIKE 'feat-%'`, [u]),
  tcas_perfect: (u) => num("SELECT COUNT(*)::int AS n FROM tcas_sessions WHERE user_id = $1 AND mode = 'mock' AND exam IN ('tgat1', 'alevel') AND finished_at IS NOT NULL AND score >= 100", [u]),
  wt_titan_margin: (u) => num(`SELECT COALESCE(MAX(me.score - op.score), 0)::int AS n FROM wt_players me JOIN wt_games g ON g.id = me.game_id
     JOIN wt_players op ON op.game_id = g.id AND op.slot <> me.slot
     WHERE me.user_id = $1 AND g.mode = 'bot' AND g.bot_level = 'hard' AND g.status = 'finished' AND g.winner_slot = me.slot AND me.plays >= 3`, [u]),
  wt_best_play: (u) => num(`SELECT COALESCE(MAX(m.score), 0)::int AS n FROM wt_moves m JOIN wt_players p ON p.game_id = m.game_id AND p.slot = m.slot
     WHERE p.user_id = $1 AND m.kind = 'play'`, [u]),
  // ---- v1.42.0 (แพตช์เดิม) ขั้น 4–5 ที่วัดความแม่น/ความสมบูรณ์ ----
  phrases_mature: (u) => num("SELECT COUNT(*)::int AS n FROM phrase_progress WHERE user_id = $1 AND status = 'known' AND srs_interval >= 21", [u]),
  graded_both: (u) => num(`SELECT COUNT(*)::int AS n FROM (SELECT text_id FROM graded_progress WHERE user_id = $1 AND total > 0 AND best_score::numeric >= total * $2::numeric
     GROUP BY text_id HAVING COUNT(DISTINCT mode) = 2) x`, [u, GRADED_PASS]),
  graded_perfect_both: (u) => num(`SELECT COUNT(*)::int AS n FROM (SELECT text_id FROM graded_progress WHERE user_id = $1 AND total > 0 AND best_score >= total
     GROUP BY text_id HAVING COUNT(DISTINCT mode) = 2) x`, [u]),
  work_mastered: (u) => num('SELECT COUNT(*)::int AS n FROM work_progress WHERE user_id = $1 AND streak >= 2', [u]),   // = MASTER_STREAK ใน services/work
  theme_mastered: (u) => num('SELECT COUNT(*)::int AS n FROM theme_vocab_progress WHERE user_id = $1 AND streak >= 2', [u]),   // = MASTER_STREAK ใน services/themeVocab
  // รอบล่าสุดจบแล้ว (run_done_at) ไม่มีคำใบ้ ไม่แตะผิด · เล่นรอบใหม่ = เริ่มนับใหม่ (บันทึกฉายาทันทีที่จบรอบ — services/pictureQuest)
  picquest_perfect: (u) => num(`SELECT COUNT(*)::int AS n FROM picture_quest_progress WHERE user_id = $1 AND run_done_at IS NOT NULL
     AND jsonb_array_length(hinted) = 0 AND wrong = 0`, [u]),
  calm_fish_species: (u) => num('SELECT COUNT(*)::int AS n FROM calm_fish WHERE user_id = $1 AND count > 0 AND NOT (fish_id = ANY($2::text[]))', [u, FISH.JUNK_IDS]),
  calm_collection: async (u) => (await METRICS.calm_fish_species(u)) + (await num('SELECT COUNT(*)::int AS n FROM calm_crops WHERE user_id = $1 AND count > 0', [u])),
  // ---- v1.42.0 (แพตช์เดิม) ฉายาท้าทาย ----
  grammar_total: (u) => num('SELECT COUNT(*)::int AS n FROM grammar_attempts WHERE user_id = $1', [u]),
  grammar_acc: (u) => num('SELECT COALESCE(FLOOR(100.0 * COUNT(*) FILTER (WHERE correct) / NULLIF(COUNT(*), 0)), 0)::int AS n FROM grammar_attempts WHERE user_id = $1', [u]),
  grammar_day_best: (u) => num(`SELECT COALESCE(MAX(c), 0)::int AS n FROM (SELECT COUNT(*) AS c FROM grammar_attempts WHERE user_id = $1 AND correct = TRUE
     GROUP BY (created_at AT TIME ZONE 'Asia/Bangkok')::date) x`, [u]),
  // โหมดต่างกันที่มีผลการเล่นในวันเดียว (เวลาไทย) — นับจากเวลาที่บันทึกจริงในตารางของแต่ละโหมด
  modes_one_day: (u) => num(`SELECT COALESCE(MAX(c), 0)::int AS n FROM (SELECT d, COUNT(DISTINCT m) AS c FROM (
       SELECT 'grammar' m, (created_at AT TIME ZONE 'Asia/Bangkok')::date d FROM grammar_attempts WHERE user_id = $1
       UNION ALL SELECT 'writing', (created_at AT TIME ZONE 'Asia/Bangkok')::date FROM grammar_writings WHERE user_id = $1
       UNION ALL SELECT 'vocab', (last_reviewed AT TIME ZONE 'Asia/Bangkok')::date FROM word_progress WHERE user_id = $1
       UNION ALL SELECT 'phrases', (last_reviewed AT TIME ZONE 'Asia/Bangkok')::date FROM phrase_progress WHERE user_id = $1
       UNION ALL SELECT 'speak', (updated_at AT TIME ZONE 'Asia/Bangkok')::date FROM speaking_progress WHERE user_id = $1
       UNION ALL SELECT 'graded', (updated_at AT TIME ZONE 'Asia/Bangkok')::date FROM graded_progress WHERE user_id = $1
       UNION ALL SELECT 'work', (last_at AT TIME ZONE 'Asia/Bangkok')::date FROM work_progress WHERE user_id = $1
       UNION ALL SELECT 'themes', (last_at AT TIME ZONE 'Asia/Bangkok')::date FROM theme_vocab_progress WHERE user_id = $1
       UNION ALL SELECT 'atlas', (created_at AT TIME ZONE 'Asia/Bangkok')::date FROM atlas_collection WHERE user_id = $1
       UNION ALL SELECT 'c2', (finished_at AT TIME ZONE 'Asia/Bangkok')::date FROM c2_sessions WHERE user_id = $1 AND finished_at IS NOT NULL
       UNION ALL SELECT 'toeic', (finished_at AT TIME ZONE 'Asia/Bangkok')::date FROM toeic_sessions WHERE user_id = $1 AND finished_at IS NOT NULL
       UNION ALL SELECT 'toeic', (finished_at AT TIME ZONE 'Asia/Bangkok')::date FROM toeic_full_tests WHERE user_id = $1 AND finished_at IS NOT NULL
       UNION ALL SELECT 'tcas', (finished_at AT TIME ZONE 'Asia/Bangkok')::date FROM tcas_sessions WHERE user_id = $1 AND finished_at IS NOT NULL
       UNION ALL SELECT 'endless', (started_at AT TIME ZONE 'Asia/Bangkok')::date FROM endless_runs WHERE user_id = $1 AND answered > 0
       UNION ALL SELECT 'picquest', (updated_at AT TIME ZONE 'Asia/Bangkok')::date FROM picture_quest_progress WHERE user_id = $1
       UNION ALL SELECT 'crossword', (completed_at AT TIME ZONE 'Asia/Bangkok')::date FROM daily_crossword_progress WHERE user_id = $1 AND completed_at IS NOT NULL
       UNION ALL SELECT 'wordtiles', (g.finished_at AT TIME ZONE 'Asia/Bangkok')::date FROM wt_players p JOIN wt_games g ON g.id = p.game_id WHERE p.user_id = $1 AND g.finished_at IS NOT NULL AND p.plays >= 1
       UNION ALL SELECT 'calm', (last_at AT TIME ZONE 'Asia/Bangkok')::date FROM calm_fish WHERE user_id = $1
       UNION ALL SELECT 'calm', (last_at AT TIME ZONE 'Asia/Bangkok')::date FROM calm_crops WHERE user_id = $1
     ) a GROUP BY d) b`, [u]),
  endless_combo: (u) => num('SELECT COALESCE(MAX(best_combo), 0)::int AS n FROM endless_runs WHERE user_id = $1', [u]),
  toeic_full_best: (u) => num(`SELECT COALESCE(MAX((result->>'total')::int), 0)::int AS n FROM toeic_full_tests WHERE user_id = $1 AND status = 'finished' AND result ? 'total'`, [u]),
  toeic_balanced: (u) => num(`SELECT COALESCE(MAX(LEAST((result->'listening'->>'score')::int, (result->'reading'->>'score')::int)), 0)::int AS n
     FROM toeic_full_tests WHERE user_id = $1 AND status = 'finished' AND result ? 'listening' AND result ? 'reading'`, [u]),
  tcas_types70: (u) => num("SELECT COUNT(DISTINCT exam)::int AS n FROM tcas_sessions WHERE user_id = $1 AND mode = 'mock' AND finished_at IS NOT NULL AND score >= 70", [u]),
  crossword_pure: (u) => num(`SELECT COUNT(*)::int AS n FROM daily_crossword_progress WHERE user_id = $1 AND completed_at IS NOT NULL
     AND hints = '{}'::jsonb AND revealed = '[]'::jsonb`, [u]),
  speak_type_perfect: (u) => num('SELECT COUNT(*)::int AS n FROM speaking_progress WHERE user_id = $1 AND best_type >= 100', [u]),   // ฟังแล้วพิมพ์ = เซิร์ฟเวอร์ตรวจเอง (ไม่ใช้คะแนนพูดที่คำนวณในเครื่อง)
  wt_hard_wins: (u) => num(`SELECT COUNT(*)::int AS n FROM wt_players p JOIN wt_games g ON g.id = p.game_id
     WHERE p.user_id = $1 AND g.mode = 'bot' AND g.bot_level = 'hard' AND g.status = 'finished' AND g.winner_slot = p.slot AND p.plays >= 3`, [u]),
  wt_friend_wins: (u) => num(`SELECT COUNT(*)::int AS n FROM wt_players p JOIN wt_games g ON g.id = p.game_id
     WHERE p.user_id = $1 AND g.mode = 'friend' AND g.status = 'finished' AND g.winner_slot = p.slot AND p.plays >= 3`, [u]),
  crossword_rooms: (u) => num(`SELECT COUNT(DISTINCT s.room_id)::int AS n FROM crossword_solves s JOIN crossword_rooms r ON r.id = s.room_id
     WHERE s.user_id = $1 AND r.status = 'finished'`, [u]),
  calm_epic_species: (u) => num('SELECT COUNT(*)::int AS n FROM calm_fish WHERE user_id = $1 AND count > 0 AND fish_id = ANY($2::text[])', [u, FISH.FISH.filter((f) => f.rarity === 'epic' || f.rarity === 'legendary').map((f) => f.id)]),
  calm_fish_total: (u) => num('SELECT COALESCE(SUM(count), 0)::int AS n FROM calm_fish WHERE user_id = $1 AND NOT (fish_id = ANY($2::text[]))', [u, FISH.JUNK_IDS]),
  calm_harvest_total: (u) => num('SELECT COALESCE(SUM(count), 0)::int AS n FROM calm_crops WHERE user_id = $1', [u]),
  calm_crops_min5: (u) => num('SELECT COUNT(*)::int AS n FROM calm_crops WHERE user_id = $1 AND count >= 5', [u]),
  calm_golden_koi: (u) => num("SELECT COALESCE(SUM(count), 0)::int AS n FROM calm_fish WHERE user_id = $1 AND fish_id = 'golden_koi'", [u]),
  mode_titles_owned: (u) => num("SELECT COUNT(*)::int AS n FROM user_mode_titles WHERE user_id = $1 AND title_id NOT LIKE 'secret-%' AND title_id NOT LIKE 'feat-%'", [u]),
  diamond_modes: (u) => num("SELECT COUNT(*)::int AS n FROM user_mode_titles WHERE user_id = $1 AND title_id LIKE '%-5' AND title_id NOT LIKE 'secret-%' AND title_id NOT LIKE 'feat-%'", [u]),
  feats_owned: (u) => num("SELECT COUNT(*)::int AS n FROM user_mode_titles WHERE user_id = $1 AND title_id LIKE 'feat-%'", [u]),
};

/** ค่าตัวชี้วัด (เฉพาะโหมดที่ระบุ หรือทั้งหมด) → { metric: n } */
async function stats(userId, modes = null) {
  // v1.42.0 ขั้น 4–5 บางโหมดใช้ตัวชี้วัดเฉพาะขั้น → รวมตัวชี้วัดจากทุกฉายาของโหมด (ไม่รวมฉายาลับ/ฉายาท้าทาย)
  const metrics = [...new Set(M.TITLES.filter((t) => !t.secret && !t.feat && (!modes || modes.includes(t.mode))).map((t) => t.metric))];
  const vals = await Promise.all(metrics.map((k) => METRICS[k](userId)));
  return Object.fromEntries(metrics.map((k, i) => [k, vals[i]]));
}
const earned = (t, s) => (t.feat ? t.reqs.every((r) => (s[r.metric] || 0) >= r.n) : (s[t.metric] || 0) >= t.n);

async function grant(userId, list) {
  if (!list.length) return [];
  const ins = await pool.query(
    'INSERT INTO user_mode_titles (user_id, title_id) SELECT $1, x FROM unnest($2::text[]) x ON CONFLICT DO NOTHING RETURNING title_id',
    [userId, list.map((t) => t.id)]);
  return ins.rows.map((r) => M.BY_ID[r.title_id]).filter(Boolean);
}
/** ค่าตัวชี้วัดของฉายาลับ (หลังให้ฉายาโหมดปกติแล้ว — gold_modes / modes_covered นับจากฉายาที่ได้) */
async function secretStats(userId, list = M.SECRETS) {
  const keys = [...new Set(list.flatMap((t) => (t.feat ? t.reqs.map((r) => r.metric) : [t.metric])))];
  const vals = await Promise.all(keys.map((k) => METRICS[k](userId)));
  return Object.fromEntries(keys.map((k, i) => [k, vals[i]]));
}

/* v1.42.0 (แพตช์เดิม) ฉายาท้าทาย + ฉายาลับ ตรวจตอนตรวจครบทุกโหมด แต่ไม่เกินทุก 90 วินาที/คน
   (GET /api/titles/unseen ถูกเรียกทุกครั้งที่เปลี่ยนหน้า — ตัวชี้วัดชุดนี้หนักกว่า) · เปิดรายการฉายา (force) = ตรวจเสมอ */
const EXTRA_MS = 90 * 1000; const extraAt = new Map();
async function sync(userId, modes = null, { force = false } = {}) {
  const s = await stats(userId, modes);
  let fresh = await grant(userId, M.TITLES.filter((t) => !t.secret && !t.feat && t.metric in s && earned(t, s)));
  const now = Date.now();
  if (!modes && (force || !(now - (extraAt.get(userId) || 0) < EXTRA_MS))) {
    if (extraAt.size > 20000) extraAt.clear();
    extraAt.set(userId, now);
    // ฉายาท้าทายก่อน (บางข้อนับจากฉายาโหมดที่ได้) → ฉายาลับ (บางข้อนับจากฉายาท้าทาย/ขั้นเพชร)
    const fs = await secretStats(userId, M.FEATS);
    fresh = fresh.concat(await grant(userId, M.FEATS.filter((t) => earned(t, fs))));
    const ss = await secretStats(userId);
    fresh = fresh.concat(await grant(userId, M.SECRETS.filter((t) => earned(t, ss))));
  }
  if (!fresh.length) return [];
  if (fresh.length) {
    const best = [...fresh].sort((a, b) => b.tier - a.tier)[0];
    await pool.query('UPDATE users SET mode_title = $2 WHERE id = $1 AND mode_title IS NULL', [userId, best.id]);
  }
  return fresh;
}
function syncSoon(userId, modes = null) { if (userId) sync(userId, modes).catch((err) => console.error('[modeTitles]', err.message)); }

/** ตัวนับที่ระบบเดิมไม่ได้บันทึก (เช่น ชนะห้องแข่งคำศัพท์) */
async function bump(userId, stat, by = 1) {
  await pool.query(
    `INSERT INTO user_mode_stats (user_id, stat, n) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, stat) DO UPDATE SET n = user_mode_stats.n + EXCLUDED.n, updated_at = NOW()`, [userId, stat, by]);
}

async function owned(userId) {
  return (await pool.query('SELECT title_id, granted_at, seen_at FROM user_mode_titles WHERE user_id = $1 ORDER BY granted_at', [userId])).rows
    .filter((r) => M.BY_ID[r.title_id]);
}

async function unseen(userId) {
  await sync(userId);
  const rows = (await pool.query('UPDATE user_mode_titles SET seen_at = NOW() WHERE user_id = $1 AND seen_at IS NULL RETURNING title_id', [userId])).rows;
  return rows.map((r) => M.BY_ID[r.title_id]).filter(Boolean).map((t) => ({ key: `mode:${t.id}`, name: t.name, style: t.style, how: t.how, ...(t.secret ? { secret: true } : {}) }));
}

/** ความคืบหน้า: ฉายาที่ยังไม่ได้ (ขั้นถัดไปของแต่ละโหมด) เรียงจากใกล้ได้ที่สุด */
async function progress(userId) {
  const s = await stats(userId);
  const have = new Set((await owned(userId)).map((r) => r.title_id));
  const next = [];
  for (const mode of Object.keys(M.MODES)) {
    const t = M.TITLES.find((x) => x.mode === mode && !x.secret && !x.feat && !have.has(x.id) && !earned(x, s));
    if (t) next.push({ id: t.id, name: t.name, style: t.style, how: t.how, value: s[t.metric] || 0, n: t.n, ratio: Math.min(1, (s[t.metric] || 0) / t.n) });
  }
  return next.sort((a, b) => b.ratio - a.ratio);
}

/** ฉายาลับ: ได้แล้ว = ชื่อ + เงื่อนไขจริง · ยังไม่ได้ = แค่ { owned: false } (ไม่มีชื่อ/เงื่อนไข/คำใบ้/ความคืบหน้า) */
async function secrets(userId) {
  const have = new Set((await owned(userId)).map((r) => r.title_id));
  return M.SECRETS.map((t) => (have.has(t.id) ? { owned: true, name: t.name, style: t.style, how: t.how } : { owned: false }));
}

/** v1.42.0 (แพตช์เดิม) ฉายาท้าทาย: ชื่อ + เงื่อนไข + ความคืบหน้าทุกข้อ (เห็นได้ก่อนได้ — ต่างจากฉายาลับ) · เรียงที่ได้แล้วไว้ท้าย ที่ใกล้ได้ไว้ก่อน */
async function feats(userId) {
  const have = new Set((await owned(userId)).map((r) => r.title_id));
  const s = await secretStats(userId, M.FEATS);
  const list = M.FEATS.map((t) => {
    const reqs = t.reqs.map((r) => ({ label: r.label, n: r.n, value: Math.min(s[r.metric] || 0, r.n), done: (s[r.metric] || 0) >= r.n }));
    const ratio = reqs.reduce((a, r) => a + Math.min(1, r.value / r.n), 0) / reqs.length;
    return { name: t.name, style: t.style, owned: have.has(t.id), reqs, ratio };
  });
  return list.sort((a, b) => (a.owned - b.owned) || (b.ratio - a.ratio));
}

module.exports = { METRICS, stats, sync, syncSoon, bump, owned, unseen, progress, earned, secrets, feats };
