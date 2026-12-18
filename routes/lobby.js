/*
  Game Lobby API — GET /api/lobby (v1.16.0)
  ข้อมูลหน้าแรกแบบ Game Lobby ในคำขอเดียว · userId จาก JWT เท่านั้น
  - account: Level / EXP (คำนวณจาก users.exp) · Coin (coin_wallets — อ่านอย่างเดียว ไม่สร้าง/แก้)
  - rank:    ลีก Ranked ของทั้งสองโหมด (vocab/grammar) — ใช้ฟังก์ชันเดียวกับ /api/ranked/me
  - quests:  เควสต์ประจำวันจาก "กิจกรรมจริงของวันนี้" (เวลาไทย)
             v1.26.0 มีรางวัลจริง (EXP + Coin) กดรับได้เมื่อเซิร์ฟเวอร์ตรวจว่าทำครบ · ครั้งเดียวต่อเควสต์ต่อวัน (exp_awards / coin_transactions UNIQUE)
             POST /api/lobby/quests/:id/claim — ความคืบหน้าคำนวณใหม่ฝั่งเซิร์ฟเวอร์ทุกครั้ง (หน้าเว็บส่งจำนวนมาเองไม่ได้)
  - events:  กิจกรรมที่กำลังจัด/กำลังจะเริ่ม (ไม่รวมที่เลิกแสดง)
  - friends: เพื่อนออนไลน์ (นับจากการเชื่อมต่อจริง)
  - chat:    ข้อความแชทโลกล่าสุด 3 ข้อความ (ผ่านตัวกรองเดียวกับหน้าแชท: ซ่อนคนที่บล็อก/ปิดเสียง)
  ไม่มีตำแหน่ง/การเดิน/ห้องใด ๆ (EnglishQuest World ถูกนำออกแล้ว)
*/
const express = require('express');
const pool = require('../config/db');
const { authRequired } = require('../middleware/auth');
const { getLevelInfo } = require('../utils/leveling');
const realtime = require('../realtime');
const leagues = require('../config/leagues');
const svc = require('../services/ranked/matchService');
const ev = require('../services/events');
const chat = require('../services/worldChat');
const carousel = require('../services/eventCarousel');
const { createLimiter } = require('../utils/rateLimit');
const { DAILY_GOAL_ANSWERS, RULES } = require('../config/coinRewards');
const { grantOnce } = require('../utils/exp');
const coins = require('../services/coins');
const onlineTime = require('../services/onlineTime');   // v1.30.0 รางวัลออนไลน์ประจำวัน

const router = express.Router();
router.use(authRequired);

const TODAY = `(date_trunc('day', NOW() AT TIME ZONE 'Asia/Bangkok') AT TIME ZONE 'Asia/Bangkok')`;
const GRAMMAR_DAILY = 5;
const RANKED_DAILY = 1;
// v1.26.0 รางวัลเควสต์ประจำวัน — answers: Coin มาจาก "เป้าหมายรายวัน" เดิม (DAILY_GOAL ไม่ซ้ำซ้อน) · อื่น ๆ: DAILY_QUEST
const QUEST_REWARD = {
  answers: { exp: 20, coins: RULES.DAILY_GOAL.amount, coinSource: 'goal' },
  grammar: { exp: 15, coins: RULES.DAILY_QUEST.amount, coinSource: 'quest' },
  ranked: { exp: 15, coins: RULES.DAILY_QUEST.amount, coinSource: 'quest' },
  ipa: { exp: 15, coins: RULES.DAILY_QUEST.amount, coinSource: 'quest' },   // v1.34.0 IPA Quest Daily Challenge
};
const questKey = (day, id) => `dq:${day}:${id}`;
async function todayProgress(uid) {
  const [today, ranked, ipa] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS answers, COUNT(*) FILTER (WHERE skill = 'grammar')::int AS grammar
                  FROM answer_events WHERE user_id = $1 AND created_at >= ${TODAY}`, [uid]),
    pool.query(`SELECT COUNT(DISTINCT m.id)::int AS n
                  FROM ranked_matches m LEFT JOIN ranked_match_players p ON p.match_id = m.id
                 WHERE (m.user_id = $1 OR p.user_id = $1) AND m.status = 'finished' AND m.finished_at >= ${TODAY}`, [uid]),
    pool.query("SELECT COUNT(*)::int AS n FROM ipaq_challenges WHERE user_id = $1 AND kind = 'daily' AND period = $2", [uid, coins.bkkDay()]),
  ]);
  return { answers: today.rows[0].answers, grammar: today.rows[0].grammar, ranked: ranked.rows[0].n, ipa: ipa.rows[0].n };
}
function buildQuests(t, claimed) {
  return [
    { id: 'answers', title: `ตอบคำถามให้ครบ ${DAILY_GOAL_ANSWERS} ข้อ`, desc: 'ตอบได้ทุกโหมด: คำศัพท์ · แกรมม่า · TOEIC · Ranked', progress: Math.min(t.answers, DAILY_GOAL_ANSWERS), goal: DAILY_GOAL_ANSWERS, nav: 'learn' },
    { id: 'grammar', title: `ฝึก Grammar ${GRAMMAR_DAILY} ข้อ`, desc: 'บทเรียนหรือแบบฝึกแกรมม่าข้อใดก็ได้', progress: Math.min(t.grammar, GRAMMAR_DAILY), goal: GRAMMAR_DAILY, nav: 'grammar' },
    { id: 'ranked', title: `แข่ง Ranked ${RANKED_DAILY} เกม`, desc: 'แข่งจนจบเกม (แพ้หรือชนะก็นับ)', progress: Math.min(t.ranked, RANKED_DAILY), goal: RANKED_DAILY, nav: 'ranked' },
    { id: 'ipa', title: 'ทำ IPA Daily Challenge', desc: 'IPA Quest → Daily Challenge (ได้ 60% ขึ้นไป)', progress: Math.min(t.ipa || 0, 1), goal: 1, nav: 'ipa' },
  ].map((q) => {
    const done = q.progress >= q.goal;
    const isClaimed = claimed.has(q.id);
    return { ...q, done, claimed: isClaimed, state: isClaimed ? 'claimed' : done ? 'ready' : 'progress', reward: { exp: QUEST_REWARD[q.id].exp, coins: QUEST_REWARD[q.id].coins } };
  });
}
async function claimedToday(uid) {
  const day = coins.bkkDay();
  const { rows } = await pool.query('SELECT award_key FROM exp_awards WHERE user_id = $1 AND award_key LIKE $2', [uid, `dq:${day}:%`]);
  return new Set(rows.map((r) => r.award_key.split(':')[2]));
}
const badgeUrl = (league) => (league ? `/assets/ranks/${encodeURIComponent(league)}/badge-96.webp` : null);

async function rankOf(userId) {
  const out = {};
  for (const m of leagues.MODE_IDS) {
    try {
      const { row } = await svc.getOrCreateProfile(userId, m);
      out[m] = { league: row.league, label: leagues.labelOf(row.league, row.division_index), questRating: row.quest_rating, badge: badgeUrl(row.league) };
    } catch (_) { out[m] = null; }
  }
  return out;
}

function bestRankLabel(rank) {
  const list = Object.values(rank || {}).filter(Boolean).sort((a, b) => (b.questRating || 0) - (a.questRating || 0));
  return list[0] ? list[0].label : null;
}

router.get('/', async (req, res) => {
  const uid = req.userId;
  try {
    const [user, wallet, prog, claimed, friends, rank, chatView] = await Promise.all([
      pool.query('SELECT username, exp FROM users WHERE id = $1', [uid]),
      pool.query('SELECT balance FROM coin_wallets WHERE user_id = $1', [uid]),
      todayProgress(uid),
      claimedToday(uid),
      pool.query(
        `SELECT CASE WHEN requester_id = $1 THEN addressee_id ELSE requester_id END AS id
           FROM friendships WHERE status = 'accepted' AND (requester_id = $1 OR addressee_id = $1)`, [uid]),
      rankOf(uid),
      chat.history(uid).catch(() => null),
    ]);
    if (!user.rows[0]) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });
    const lv = getLevelInfo(user.rows[0].exp || 0);
    const quests = [...buildQuests(prog, claimed), ...await onlineTime.quests(uid).catch(() => [])];   // v1.30.0 + เควสต์ออนไลน์ประจำวัน
    const ids = friends.rows.map((r) => r.id);
    const online = ids.filter((id) => realtime.isOnline(id)).length;
    const events = ev.listEvents()
      .filter((e) => !e.retired && (e.status === 'active' || e.status === 'upcoming'))
      .map((e) => ({ id: e.id, kind: e.kind, nameTh: e.nameTh, name: e.name, status: e.status, startsAt: e.startsAt, endsAt: e.endsAt,
        nav: e.kind === 'festival' ? 'festival' : 'event' }));   // หน้า event/festival เปิดกิจกรรมที่กำลังจัดอยู่เอง
    res.json({
      account: { username: user.rows[0].username, level: lv.level, exp: lv.exp, expIntoLevel: lv.expIntoLevel, expForNextLevel: lv.expForNextLevel, progressPercent: lv.progressPercent,
        coins: wallet.rows[0] ? wallet.rows[0].balance : 0 },
      rank,
      quests,
      events,
      carousel: await carousel.listForUser(uid, { rankLabel: bestRankLabel(rank) }).catch((e) => { console.error('[lobby/carousel]', e); return []; }),
      friends: { total: ids.length, online },
      chat: chatView ? { enabled: chatView.me.enabled, online: chatView.online,
        recent: chatView.me.enabled ? chatView.messages.slice(-3).map((m) => ({ id: m.id, username: m.user.username, body: m.body, at: m.at, mine: m.mine })) : [] } : null,
    });
  } catch (err) {
    console.error('[lobby]', err);
    res.status(500).json({ error: 'โหลดหน้า Lobby ไม่สำเร็จ' });
  }
});

/* ---------- v1.17.0 Event Carousel ---------- */
router.get('/events', async (req, res) => {
  try { res.json({ events: await carousel.listForUser(req.userId, { rankLabel: bestRankLabel(await rankOf(req.userId)) }), serverNow: new Date().toISOString(), timezone: 'Asia/Bangkok' }); } catch (err) {
    console.error('[lobby/events]', err); res.status(500).json({ error: 'โหลดกิจกรรมไม่สำเร็จ' });
  }
});
const claimLimit = createLimiter({ limit: 20, windowMs: 60 * 1000 });
router.post('/events/:id/claim', async (req, res) => {
  if (claimLimit.check(`evc:${req.userId}`)) return res.status(429).json({ error: 'ทำรายการเร็วเกินไป รอสักครู่', code: 'RATE_LIMIT' });
  try { res.json(await carousel.claim(req.userId, req.params.id)); } catch (err) {
    if (err instanceof carousel.CarouselError) return res.status(err.status).json({ error: err.message, code: err.code });
    console.error('[lobby/claim]', err); return res.status(500).json({ error: 'รับรางวัลไม่สำเร็จ' });
  }
});

/** v1.26.0 รับรางวัลเควสต์ประจำวัน — ตรวจความคืบหน้าจริงฝั่งเซิร์ฟเวอร์ · ได้ครั้งเดียวต่อเควสต์ต่อวัน (กดซ้ำ/พร้อมกัน → already) */
router.post('/quests/:id/claim', async (req, res) => {
  const uid = req.userId; const id = String(req.params.id || '');
  if (claimLimit.check(`dq:${uid}`)) return res.status(429).json({ error: 'ทำรายการเร็วเกินไป รอสักครู่', code: 'RATE_LIMIT' });
  if (onlineTime.CFG.TIERS.some((t) => t.id === id)) {   // v1.30.0 รางวัลออนไลน์ประจำวัน (ตรวจเวลาฝั่งเซิร์ฟเวอร์)
    try { return res.json(await onlineTime.claim(uid, id)); } catch (err) {
      if (err instanceof onlineTime.OnlineError) return res.status(err.status).json({ error: err.message, code: err.code });
      console.error('[lobby/claim-online]', err); return res.status(500).json({ error: 'รับรางวัลไม่สำเร็จ ลองอีกครั้ง' });
    }
  }
  const rw = QUEST_REWARD[id];
  if (!rw) return res.status(404).json({ error: 'ไม่พบเควสต์นี้' });
  try {
    const prog = await todayProgress(uid);
    const q = buildQuests(prog, new Set()).find((x) => x.id === id);
    if (!q.done) return res.status(409).json({ error: 'ยังทำเควสต์นี้ไม่ครบ', progress: q.progress, goal: q.goal });
    const day = coins.bkkDay();
    const key = questKey(day, id);
    const exp = await grantOnce(uid, key, rw.exp, { reason: 'daily_quest' });
    if (exp.already) return res.json({ already: true, exp: 0, coins: 0 });
    let coin = { granted: false, amount: 0, balance: null };
    if (rw.coinSource === 'goal') {
      const g = await coins.checkGoals(uid, prog.answers, DAILY_GOAL_ANSWERS);
      if (g && g.daily) coin = g.daily;
    } else {
      coin = await coins.grant(uid, { type: 'DAILY_QUEST', key, amount: rw.coins, sourceId: day, description: `${RULES.DAILY_QUEST.th}: ${q.title}` });
    }
    const w = await coins.wallet(uid).catch(() => null);
    res.json({ already: false, exp: exp.gained, coins: coin.granted ? coin.amount : 0,
      coinsNote: rw.coinSource === 'goal' && !coin.granted ? 'Coin เป้าหมายรายวันได้รับไปแล้วอัตโนมัติ' : null,
      balance: w ? w.balance : null, levelInfo: exp.levelInfo, leveledUp: exp.leveledUp });
  } catch (err) {
    console.error('[lobby/claim]', err);
    res.status(500).json({ error: 'รับรางวัลไม่สำเร็จ ลองอีกครั้ง' });
  }
});

module.exports = router;
