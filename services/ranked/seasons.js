/*
  Ranked Quest — Season (8–12 สัปดาห์ · ตั้งค่าจาก DB/config) + Soft Reset + รางวัลปลายซีซัน (Cosmetic only)
  Soft reset: ไม่รีเซ็ตทุกคนไป Trail Finch — ใช้ reset_rules ของซีซัน (เช่น Aurora Lion -> Shadow Panther)
  League ที่ไม่มีในกฎ (Trail Finch / Swift Hare / River Otter) อยู่ League เดิม แต่เริ่มที่ Division ต่ำสุดของ League
*/
const pool = require('../../config/db');
const { LEAGUE_BY_ID } = require('../../config/leagues');
const { SEASON_PLAN, SEASON_REWARDS, describe, endRewardsPreview, seasonNumber } = require('../../config/rankedRewards');

async function grant(client, userId, rewardId, seasonId = null) {
  await client.query('INSERT INTO user_ranked_rewards (user_id, reward_id, season_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
    [userId, rewardId, seasonId]);
}

/**
  v1.37.0 ก่อนแจกรางวัลปลายซีซัน: ตรวจความโปร่งใส (แมตช์ที่ตอบเร็วเกินมนุษย์) ของซีซันที่กำลังปิด แล้วริบแต้มที่ได้จากแมตช์เหล่านั้น
  (ใช้ services/ranked/integrity เดิม · คืนแต้มให้คู่แข่งจริงที่แพ้ · บันทึก batch ย้อนได้จากหน้าแอดมิน) — ลีกสูงสุดของซีซันคิดใหม่ก่อนแจกรางวัล
  ไม่ริบ EXP อัตโนมัติ (เป็นการตัดสินใจของแอดมินเหมือนเดิม)
*/
async function integrityBeforeClose(seasonId) {
  const I = require('./integrity');
  const plan = await I.planReclaim(pool, { seasonId });
  if (!plan.cheaters.length && !plan.refunds.length) return { batchId: null, cheaters: 0, refunds: 0 };
  const out = await I.applyReclaim(pool, plan, null);
  return { batchId: out.batchId, cheaters: out.cheaters.length, refunds: out.refunds.length };
}

/** ปิดซีซันปัจจุบัน แจกรางวัล แล้วเปิดซีซันใหม่ด้วย Soft Reset (ทำใน transaction เดียว) */
async function rollover({ weeks = SEASON_PLAN.weeks } = {}) {
  const active = (await pool.query('SELECT id FROM ranked_seasons WHERE is_active LIMIT 1')).rows[0];
  const integrity = active ? await integrityBeforeClose(active.id) : null;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const old = (await client.query('SELECT * FROM ranked_seasons WHERE is_active FOR UPDATE')).rows[0];
    if (!old) throw new Error('no active season');
    const n = Number((await client.query('SELECT COUNT(*)::int AS n FROM ranked_seasons')).rows[0].n) + 1;
    const profiles = (await client.query('SELECT * FROM ranked_profiles WHERE season_id = $1', [old.id])).rows;

    // ---- รางวัลปลายซีซัน (ของตกแต่งเท่านั้น) ----
    const frameFrom = LEAGUE_BY_ID[SEASON_PLAN.frameFrom].order;
    let granted = 0;
    for (const p of profiles) {
      if (p.wins + p.losses + p.draws === 0) continue;
      const hi = LEAGUE_BY_ID[p.season_highest_league];
      await grant(client, p.user_id, `season-badge:${old.slug}:${hi.id}`, old.id); granted += 1;
      if (hi.order >= frameFrom) { await grant(client, p.user_id, `frame:${hi.id}`, old.id); granted += 1; }
    }
    const { topN, minQr } = SEASON_PLAN.auroraNameplate;
    // Top Aurora Lion แยกตามโหมด (Vocab / Grammar มีอันดับของตัวเอง)
    const auroraTop = ['vocab', 'grammar'].flatMap((mode) => profiles.filter((p) => (p.mode || 'vocab') === mode && p.league === 'aurora-lion' && p.quest_rating >= minQr)
      .sort((a, b) => b.quest_rating - a.quest_rating).slice(0, topN));
    for (const p of auroraTop) { await grant(client, p.user_id, `nameplate:aurora:${old.slug}`, old.id); granted += 1; }

    // ---- v1.37.0 รางวัลเฉพาะซีซัน (config/rankedRewards.SEASON_REWARDS) · ลีกสูงสุดของผู้เล่น (ทุกโหมด) ----
    const sr = SEASON_REWARDS[old.slug];
    if (sr) {
      const best = new Map();
      for (const p of profiles) {
        if (p.wins + p.losses + p.draws === 0) continue;
        const o = LEAGUE_BY_ID[p.season_highest_league].order;
        if (!best.has(p.user_id) || o > best.get(p.user_id)) best.set(p.user_id, o);
      }
      for (const [uid, o] of best) {
        if (sr.frame && o >= LEAGUE_BY_ID[sr.frame.from].order) { await grant(client, uid, sr.frame.id, old.id); granted += 1; }
        for (const t of sr.titles || []) if (o >= LEAGUE_BY_ID[t.from].order) { await grant(client, uid, t.id, old.id); granted += 1; }
      }
      if (sr.top && sr.top.title) for (const p of auroraTop) { await grant(client, p.user_id, sr.top.title, old.id); granted += 1; }
    }

    // ---- เปิดซีซันใหม่ ----
    await client.query('UPDATE ranked_seasons SET is_active = FALSE, ends_at = LEAST(COALESCE(ends_at, NOW()), NOW()), close_report = $2 WHERE id = $1',
      [old.id, JSON.stringify({ integrity, players: profiles.length, rewardsGranted: granted, closedAt: new Date().toISOString() })]);
    const theme = SEASON_PLAN.themes[n - 1] || SEASON_PLAN.fallbackTheme;
    const next = (await client.query(
      `INSERT INTO ranked_seasons (slug, name, theme, starts_at, ends_at, is_active, reset_rules)
       VALUES ($1, $2, $3, NOW(), NOW() + make_interval(weeks => $4::int), TRUE, $5) RETURNING *`,
      [`s${n}`, `Season ${n}`, theme, weeks, JSON.stringify(old.reset_rules || {})])).rows[0];

    // ---- Soft reset ----
    const rules = old.reset_rules || {};
    for (const p of profiles) {
      const target = LEAGUE_BY_ID[rules[p.league]] && LEAGUE_BY_ID[rules[p.league]].order < LEAGUE_BY_ID[p.league].order
        ? LEAGUE_BY_ID[rules[p.league]] : LEAGUE_BY_ID[p.league];
      await client.query(
        `INSERT INTO ranked_profiles (user_id, season_id, mode, league, division_index, quest_rating, season_highest_league, season_highest_qr, tutorial_done)
         VALUES ($1, $2, $6, $3, 0, $4, $3, $4, $5) ON CONFLICT DO NOTHING`,
        [p.user_id, next.id, target.id, target.minQr[0], p.tutorial_done, p.mode || 'vocab']);
      await client.query(
        `INSERT INTO rank_history (user_id, season_id, event, from_league, from_division, to_league, to_division, qr_after, mode)
         VALUES ($1, $2, 'season_reset', $3, $4, $5, 0, $6, $7)`, [p.user_id, next.id, p.league, p.division_index, target.id, target.minQr[0], p.mode || 'vocab']);
    }
    await client.query('COMMIT');
    return { closed: old.slug, opened: next.slug, theme, players: profiles.length, rewardsGranted: granted, integrity };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** ตรวจว่าซีซันหมดเวลาหรือยัง (เรียกตอนเริ่มเซิร์ฟเวอร์และทุกชั่วโมง) */
async function checkRollover() {
  const { rows } = await pool.query('SELECT id FROM ranked_seasons WHERE is_active AND ends_at IS NOT NULL AND ends_at < NOW()');
  if (!rows[0]) return null;
  const r = await rollover();
  console.log(`[ranked/season] ปิด ${r.closed} -> เปิด ${r.opened} (${r.theme}) · ผู้เล่น ${r.players} · รางวัล ${r.rewardsGranted}`);
  return r;
}

/** ซีซันถัดไป (ชื่อ/ธีม) ตามลำดับ — ใช้แสดงในประกาศก่อนจบซีซัน */
function nextSeasonInfo(slug) {
  const n = seasonNumber(slug) + 1;
  return { slug: `s${n}`, name: `Season ${n}`, theme: SEASON_PLAN.themes[n - 1] || SEASON_PLAN.fallbackTheme };
}

/**
  v1.37.0 แจ้งก่อนซีซันจบ: เหลือ ≤ 7 วัน → '7d' · ≤ 24 ชม. → '24h' · รางวัลที่จะได้ตามลีกสูงสุดตอนนี้ (ตรงกับ rollover)
  ไม่รวมรางวัล Top Aurora (ขึ้นกับอันดับตอนปิดจริง)
*/
async function endNotice(userId, season, db = pool) {
  if (!season || !season.ends_at) return null;
  const ms = new Date(season.ends_at) - Date.now();
  if (ms > 7 * 86400000) return null;
  const rows = (await db.query('SELECT mode, season_highest_league, wins + losses + draws AS games FROM ranked_profiles WHERE user_id = $1 AND season_id = $2',
    [userId, season.id])).rows;
  const hi = {};
  for (const r of rows) if (Number(r.games) > 0) hi[r.mode] = r.season_highest_league;
  return {
    level: ms <= 86400000 ? '24h' : '7d', endsAt: season.ends_at, hoursLeft: Math.max(0, Math.floor(ms / 3600000)),
    next: nextSeasonInfo(season.slug),
    rewards: endRewardsPreview(season.slug, hi, LEAGUE_BY_ID).map(describe),
    played: Object.keys(hi).length > 0,
  };
}

/** v1.37.0 สรุปซีซันที่เพิ่งจบ (แสดงครั้งเดียว) — null ถ้าไม่ได้เล่นซีซันก่อน หรือเห็นแล้ว */
async function summary(userId, db = pool) {
  const prev = (await db.query('SELECT * FROM ranked_seasons WHERE NOT is_active ORDER BY id DESC LIMIT 1')).rows[0];
  const cur = (await db.query('SELECT * FROM ranked_seasons WHERE is_active LIMIT 1')).rows[0];
  if (!prev || !cur) return null;
  if ((await db.query('SELECT 1 FROM ranked_season_summary_seen WHERE user_id = $1 AND season_id = $2', [userId, prev.id])).rows[0]) return null;
  const profs = (await db.query(
    `SELECT mode, season_highest_league, season_highest_qr, league, quest_rating, wins, losses, draws FROM ranked_profiles
      WHERE user_id = $1 AND season_id = $2 AND wins + losses + draws > 0 ORDER BY mode`, [userId, prev.id])).rows;
  if (!profs.length) return null;
  const now = new Map((await db.query('SELECT mode, league, division_index, quest_rating FROM ranked_profiles WHERE user_id = $1 AND season_id = $2',
    [userId, cur.id])).rows.map((r) => [r.mode, r]));
  const rewards = (await db.query('SELECT reward_id FROM user_ranked_rewards WHERE user_id = $1 AND season_id = $2 ORDER BY granted_at, reward_id',
    [userId, prev.id])).rows.map((r) => describe(r.reward_id)).filter((r) => r.kind !== 'title' || r.season);   // ฉายาประจำลีก (ได้ระหว่างซีซัน) ไม่ใช่รางวัลปลายซีซัน
  return {
    season: { id: prev.id, slug: prev.slug, name: prev.name, theme: prev.theme },
    current: { slug: cur.slug, name: cur.name, theme: cur.theme, endsAt: cur.ends_at },
    modes: profs.map((p) => {
      const n = now.get(p.mode);
      return { mode: p.mode, highestLeague: p.season_highest_league, highestQr: p.season_highest_qr, endLeague: p.league,
        wins: p.wins, losses: p.losses, draws: p.draws,
        startLeague: n ? n.league : null, startQr: n ? n.quest_rating : null, softReset: Boolean(n && n.league !== p.league) };
    }),
    rewards,
  };
}

module.exports = { rollover, checkRollover, grant, integrityBeforeClose, endNotice, summary, nextSeasonInfo };
