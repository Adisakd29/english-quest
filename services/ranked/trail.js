/*
  v1.37.0 Wild Trail — ภารกิจประจำซีซัน (config/rankedTrail.js)
  ความคืบหน้าคำนวณจากผลแมตช์จริงในฐานข้อมูลทุกครั้ง · userId จาก token เท่านั้น
  รับรางวัล: ต้องผ่านจริง (คำนวณใหม่ฝั่งเซิร์ฟเวอร์ตอนกด) · รับได้ครั้งเดียว (PRIMARY KEY + ล็อกแถวผู้ใช้) · EXP ตาม config
  ครบ frameAt จุด (S2: 8 จาก 9) → กรอบโปรไฟล์ของ Trail (user_ranked_rewards · ของตกแต่ง)
*/
const pool = require('../../config/db');
const { trailOf } = require('../../config/rankedTrail');
const { SEASON_REWARDS, describe } = require('../../config/rankedRewards');
const { LEAGUE_BY_ID } = require('../../config/leagues');
const { grantExp } = require('../../utils/exp');

class TrailError extends Error {
  constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; }
}

// แมตช์ที่นับ: จบแล้ว · ไม่ใช่โหมดฝึก · ซีซันนี้ · ไม่ถูกตรวจพบโดยระบบความโปร่งใส
const COUNTED = `
  FROM ranked_match_players p JOIN ranked_matches m ON m.id = p.match_id
 WHERE p.user_id = $1 AND m.season_id = $2 AND m.status = 'finished' AND m.match_type <> 'practice'
   AND NOT EXISTS (SELECT 1 FROM ranked_integrity_flags f WHERE f.match_id = m.id AND f.user_id = p.user_id)`;

async function metrics(db, userId, seasonId) {
  const a = (await db.query(`SELECT COUNT(*)::int AS matches,
      COUNT(*) FILTER (WHERE p.outcome = 'win')::int AS wins,
      COUNT(*) FILTER (WHERE p.outcome = 'win' AND m.mode = 'grammar')::int AS grammar_wins,
      COUNT(*) FILTER (WHERE m.opponent_kind = 'team' OR p.team IS NOT NULL)::int AS team_matches,
      COUNT(DISTINCT (COALESCE(m.finished_at, m.created_at) AT TIME ZONE 'Asia/Bangkok')::date)::int AS days
    ${COUNTED}`, [userId, seasonId])).rows[0];
  const ups = (await db.query(`SELECT COUNT(*)::int AS n FROM rank_history
      WHERE user_id = $1 AND season_id = $2 AND event IN ('division_up', 'promoted')`, [userId, seasonId])).rows[0].n;
  // ตอบถูกติดกันสูงสุดในแมตช์เดียว (เกาะกลุ่มข้อถูกที่ติดกันของช่องผู้เล่นคนนั้น)
  const st = (await db.query(`WITH ans AS (
      SELECT a.match_id, a.question_index, a.correct,
             a.question_index - ROW_NUMBER() OVER (PARTITION BY a.match_id, a.correct ORDER BY a.question_index) AS grp
        FROM ranked_answers a JOIN ranked_match_players p ON p.match_id = a.match_id AND p.slot = a.slot
        JOIN ranked_matches m ON m.id = a.match_id
       WHERE p.user_id = $1 AND m.season_id = $2 AND m.status = 'finished' AND m.match_type <> 'practice'
         AND NOT EXISTS (SELECT 1 FROM ranked_integrity_flags f WHERE f.match_id = m.id AND f.user_id = p.user_id))
    SELECT COALESCE(MAX(n), 0)::int AS best FROM (SELECT COUNT(*) AS n FROM ans WHERE correct GROUP BY match_id, grp) x`, [userId, seasonId])).rows[0].best;
  return { matches: a.matches, wins: a.wins, grammarWins: a.grammar_wins, teamMatches: a.team_matches, days: a.days, divisionUps: ups, streak: st };
}

async function activeSeason(db = pool) {
  return (await db.query('SELECT * FROM ranked_seasons WHERE is_active LIMIT 1')).rows[0] || null;
}

function stepView(step, m, claimed, trail) {
  const progress = Math.min(step.goal, m[step.metric] || 0);
  const L = LEAGUE_BY_ID[step.region];
  return { id: step.id, region: L.region, league: L.id, label: step.label, goal: step.goal, progress, done: progress >= step.goal,
    claimed: Boolean(claimed), exp: trail.expPerStep };
}

/** สถานะ Wild Trail ของซีซันที่เปิดอยู่ (ไม่มีภารกิจในซีซันนี้ = { trail: null }) */
async function view(userId, db = pool) {
  const season = await activeSeason(db);
  const trail = season && trailOf(season.slug);
  if (!trail) return { trail: null };
  const m = await metrics(db, userId, season.id);
  const claims = new Set((await db.query('SELECT step_id FROM ranked_trail_claims WHERE user_id = $1 AND season_id = $2', [userId, season.id])).rows.map((r) => r.step_id));
  const steps = trail.steps.map((s) => stepView(s, m, claims.has(s.id), trail));
  const frameId = SEASON_REWARDS[season.slug] && SEASON_REWARDS[season.slug].trail && SEASON_REWARDS[season.slug].trail.frame;
  const owned = frameId ? Boolean((await db.query('SELECT 1 FROM user_ranked_rewards WHERE user_id = $1 AND reward_id = $2', [userId, frameId])).rows[0]) : false;
  return {
    trail: { name: trail.name, season: { slug: season.slug, name: season.name, theme: season.theme, endsAt: season.ends_at } },
    steps, claimed: steps.filter((s) => s.claimed).length, total: steps.length, frameAt: trail.frameAt || steps.length,
    reward: frameId ? { ...describe(frameId), owned } : null,
  };
}

/** รับรางวัลจุดที่ผ่านแล้ว */
async function claim(userId, stepId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId]);   // กันกดพร้อมกันหลายครั้ง
    const season = await activeSeason(client);
    const trail = season && trailOf(season.slug);
    if (!trail) throw new TrailError('NO_TRAIL', 'ซีซันนี้ไม่มี Wild Trail', 404);
    const step = trail.steps.find((s) => s.id === stepId);
    if (!step) throw new TrailError('BAD_STEP', 'ไม่พบจุดนี้', 404);
    const m = await metrics(client, userId, season.id);
    if ((m[step.metric] || 0) < step.goal) throw new TrailError('NOT_DONE', 'ยังทำภารกิจจุดนี้ไม่ครบ', 403);
    const ins = await client.query(
      'INSERT INTO ranked_trail_claims (user_id, season_id, step_id, exp) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING step_id',
      [userId, season.id, step.id, trail.expPerStep]);
    if (!ins.rowCount) throw new TrailError('ALREADY', 'รับรางวัลจุดนี้ไปแล้ว', 409);
    const exp = await grantExp(userId, trail.expPerStep, { reason: 'ranked_trail', db: client });
    let frame = null;
    const n = (await client.query('SELECT COUNT(*)::int AS n FROM ranked_trail_claims WHERE user_id = $1 AND season_id = $2', [userId, season.id])).rows[0].n;
    const frameId = SEASON_REWARDS[season.slug] && SEASON_REWARDS[season.slug].trail && SEASON_REWARDS[season.slug].trail.frame;
    if (frameId && n >= (trail.frameAt || trail.steps.length)) {
      const g = await client.query('INSERT INTO user_ranked_rewards (user_id, reward_id, season_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING reward_id',
        [userId, frameId, season.id]);
      if (g.rowCount) frame = describe(frameId);
    }
    await client.query('COMMIT');
    return { stepId: step.id, exp: exp.gained, levelInfo: exp.levelInfo, leveledUp: Boolean(exp.leveledUp), frame };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally { client.release(); }
}

module.exports = { view, claim, metrics, TrailError };
