/*
  v1.43.0 New Year Festival 2570 — "A New Chapter" — บริการฝั่งเซิร์ฟเวอร์ (config/newyear2570.js)
  - ตั้งค่า (วันเวลา · Feature Flag · ค่ารางวัล): ค่าเริ่มต้นในโค้ด + แถว season_settings (season_key = 'newyear2570') ที่ผู้ดูแลแก้ได้ · ทุกการแก้มีบันทึก (season_settings_log)
  - "วัน" = วันที่ตามเวลาไทยจากนาฬิกาเซิร์ฟเวอร์เท่านั้น
  - userId มาจาก token เท่านั้น (routes/newyear.js) · รางวัล/ความคืบหน้าคำนวณฝั่งเซิร์ฟเวอร์ (หน้าเว็บส่งแค่ "อยากรับอะไร")
  - รับซ้ำไม่ได้: PRIMARY KEY ของตาราง + source_key ไม่ซ้ำของ Coin + ทุกอย่างใน transaction เดียว
*/
const pool = require('../config/db');
const N = require('../config/newyear2570');
const C = require('../config/newyear2570Content');
const COINS = require('./coins');
const { grantExp } = require('../utils/exp');

class NyError extends Error {
  constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; }
}

const TZ_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' });
const bkkDay = (t) => TZ_FMT.format(new Date(t));
const dayStart = (day) => Date.parse(`${day}T00:00:00+07:00`);
let nowFn = () => Date.now();
const now = () => nowFn();

/* ---------------- ตั้งค่า (DB + ค่าเริ่มต้น) ---------------- */
let cache = null; let cacheAt = 0;
function merge(row) {
  const d = N.DEFAULTS;
  const iso = (v, def) => new Date(v || def).toISOString();
  const flags = { ...d.flags };
  for (const k of N.FLAG_KEYS) if (row && row.flags && typeof row.flags[k] === 'boolean') flags[k] = row.flags[k];
  for (const k of N.P1_FLAGS) flags[k] = false;   // ยังไม่มีระบบจริง → ปิดเสมอ (แม้แถวใน DB จะเขียนไว้)
  const rewards = { ...d.rewards };
  for (const k of N.REWARD_KEYS) if (row && row.tokens && Number.isInteger(row.tokens[k])) rewards[k] = row.tokens[k];
  const extra = (row && row.extra) || {};
  return {
    enabled: row ? row.enabled !== false : true,
    startsAt: iso(row && row.starts_at, d.startsAt), endsAt: iso(row && row.ends_at, d.endsAt), claimUntil: iso(row && row.claim_until, d.claimUntil),
    celebrationAt: iso(extra.celebrationAt, d.celebrationAt), flags, rewards,
    serverGoal: extra.serverGoal && Array.isArray(extra.serverGoal.tiers) ? extra.serverGoal : null,
  };
}
async function loadSettings(force = false) {
  if (!force && cache && now() - cacheAt < 30000) return cache;
  try {
    const { rows } = await pool.query('SELECT enabled, starts_at, ends_at, claim_until, flags, tokens, extra FROM season_settings WHERE season_key = $1', [N.SEASON_KEY]);
    cache = merge(rows[0] || null);
  } catch (_) { cache = cache || merge(null); }
  cacheAt = now();
  return cache;
}
/** ใช้ใน config/season.js (ต้องตอบทันที) — คืนค่าจากแคช + รีเฟรชเบื้องหลัง */
function settingsSync() { if (!cache || now() - cacheAt > 30000) loadSettings().catch(() => {}); return cache || merge(null); }

/** disabled · scheduled · active · claim_only · ended */
function statusOf(s, t = now()) {
  if (!s.enabled || !s.flags.ny_hub) return 'disabled';
  if (t < Date.parse(s.startsAt)) return 'scheduled';
  if (t < Date.parse(s.endsAt)) return 'active';
  if (t < Date.parse(s.claimUntil)) return 'claim_only';
  return 'ended';
}
function need(s, flag, { allowClaimOnly = false } = {}) {
  const st = statusOf(s);
  if (st === 'disabled' || !s.flags[flag]) throw new NyError('FEATURE_OFF', 'ส่วนนี้ปิดอยู่ชั่วคราว', 403);
  if (st === 'scheduled') throw new NyError('NOT_STARTED', 'กิจกรรมปีใหม่ยังไม่เริ่ม', 403);
  if (st === 'ended' || (st === 'claim_only' && !allowClaimOnly)) throw new NyError('ENDED', 'กิจกรรมปีใหม่จบแล้ว', 403);
}

async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    if (e.code === '23505') throw new NyError('ALREADY', 'รับไปแล้ว', 409);   // ชนกันพร้อมกัน → ได้ครั้งเดียว
    throw e;
  } finally { client.release(); }
}

/* ---------------- ข้อมูลการเรียน "วันนี้" (เหมือนคริสต์มาส: answer_events + exp_log ที่เซิร์ฟเวอร์บันทึกเอง) ---------------- */
async function learningToday(userId, t = now(), db = pool) {
  const day = bkkDay(t); const from = new Date(dayStart(day)); const to = new Date(dayStart(day) + 86400000);
  const { rows } = await db.query(`SELECT skill, COUNT(*)::int AS answered, COUNT(*) FILTER (WHERE correct)::int AS correct
    FROM answer_events WHERE user_id = $1 AND created_at >= $2 AND created_at < $3 GROUP BY skill`, [userId, from, to]);
  const ex = await db.query(`SELECT reason, SUM(amount)::int AS n FROM exp_log WHERE user_id = $1 AND created_at >= $2 AND created_at < $3
    AND reason = ANY($4::text[]) GROUP BY reason`, [userId, from, to, ['speaking']]);
  const bySkill = Object.fromEntries(rows.map((r) => [r.skill, r]));
  const total = rows.reduce((a, r) => ({ answered: a.answered + r.answered, correct: a.correct + r.correct }), { answered: 0, correct: 0 });
  return { day, bySkill, total, exp: Object.fromEntries(ex.rows.map((r) => [r.reason, r.n])) };
}

/* ---------------- เควสต์รายวัน ---------------- */
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i += 1) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function questsFor(day) {
  const list = N.QUEST_POOL.slice(); const out = [];
  let h = hash(`ny70:${day}`);
  while (out.length < N.DAILY_QUESTS && list.length) { out.push(list.splice(h % list.length, 1)[0]); h = hash(`${h}:${day}`); }
  return out;
}
function progressOf(q, L) {
  if (q.metric === 'correct') return Math.min(q.target, q.skills.reduce((a, s) => a + ((L.bySkill[s] || {}).correct || 0), 0));
  if (q.metric === 'answered') return Math.min(q.target, L.total.answered);
  if (q.metric === 'accuracy') return L.total.answered >= q.min && L.total.correct * 100 >= q.pct * L.total.answered ? 1 : 0;
  if (q.metric === 'exp') return q.reasons.some((r) => (L.exp[r] || 0) > 0) ? 1 : 0;
  return 0;
}
function questDetail(q, L) {
  if (q.metric === 'accuracy') {
    const pct = L.total.answered ? Math.round((L.total.correct * 100) / L.total.answered) : 0;
    return `วันนี้ตอบ ${L.total.answered} ข้อ · แม่นยำ ${pct}%`;
  }
  return null;
}

/* ---------------- สถานะทั้งหมด (หน้า Event Hub) ---------------- */
async function state(userId) {
  const s = await loadSettings();
  const t = now(); const st = statusOf(s, t);
  const base = { eventId: N.EVENT_ID, status: st, startsAt: s.startsAt, endsAt: s.endsAt, claimUntil: s.claimUntil, celebrationAt: s.celebrationAt,
    serverNow: new Date(t).toISOString(), flags: s.flags,
    comingSoon: N.COMING_SOON.map((c) => ({ ...c, enabled: !!s.flags[c.flag] })) };
  if (st === 'disabled' || st === 'scheduled' || st === 'ended') return base;
  const L = await learningToday(userId, t);
  const day = L.day;
  const [ck, qc, gifts, own] = await Promise.all([
    pool.query('SELECT day::text AS day FROM xmas_checkins WHERE user_id = $1 AND event_id = $2 ORDER BY day', [userId, N.EVENT_ID]),
    pool.query('SELECT quest_id FROM xmas_quest_claims WHERE user_id = $1 AND event_id = $2 AND day = $3', [userId, N.EVENT_ID, day]),
    pool.query('SELECT gift_id FROM event_gift_claims WHERE user_id = $1 AND event_id = $2', [userId, N.EVENT_ID]),
    pool.query('SELECT item_id FROM user_cosmetics WHERE user_id = $1 AND item_id = ANY($2::text[])', [userId, [N.STARTER.frame, N.NEWYEAR_GIFT.title]]),
  ]);
  const active = st === 'active';
  const claimedQ = new Set(qc.rows.map((r) => r.quest_id));
  const gotGift = new Set(gifts.rows.map((r) => r.gift_id));
  const owned = new Set(own.rows.map((r) => r.item_id));
  const quests = questsFor(day).map((q) => {
    const p = progressOf(q, L);
    return { id: q.id, titleTh: q.titleTh, titleEn: q.titleEn, icon: q.icon, go: q.go, target: q.target, progress: p, done: p >= q.target,
      claimed: claimedQ.has(q.id), canClaim: active && s.flags.ny_quests && p >= q.target && !claimedQ.has(q.id), coins: q.coins, exp: q.exp, detail: questDetail(q, L) };
  });
  const doneN = quests.filter((q) => q.claimed).length;
  const bonus = { ...N.BONUS, target: quests.length, progress: doneN, done: doneN >= quests.length, claimed: claimedQ.has(N.BONUS.id),
    canClaim: active && s.flags.ny_quests && doneN >= quests.length && !claimedQ.has(N.BONUS.id) };
  const checkedToday = ck.rows.some((r) => r.day === day);
  const celebrated = t >= Date.parse(s.celebrationAt);
  return {
    ...base, day,
    learning: { answered: L.total.answered, correct: L.total.correct },
    checkin: { enabled: s.flags.ny_checkin, claimedToday: checkedToday, days: ck.rows.length, need: N.CHECKIN_MIN_CORRECT, correctToday: L.total.correct,
      coins: s.rewards.checkinCoins, exp: s.rewards.checkinExp,
      canClaim: active && s.flags.ny_checkin && !checkedToday && L.total.correct >= N.CHECKIN_MIN_CORRECT,
      nextResetAt: new Date(dayStart(day) + 86400000).toISOString() },
    quests: s.flags.ny_quests ? quests : [], bonus: s.flags.ny_quests ? bonus : null,
    starter: { enabled: s.flags.ny_rewards, claimed: gotGift.has('starter'), coins: s.rewards.starterCoins, frame: N.STARTER.frame, owned: owned.has(N.STARTER.frame),
      canClaim: s.flags.ny_rewards && !gotGift.has('starter') },
    newYearGift: { enabled: s.flags.ny_newyear_gift, opensAt: s.celebrationAt, open: celebrated, claimed: gotGift.has('newyear'), coins: s.rewards.giftCoins,
      title: N.NEWYEAR_GIFT.title, owned: owned.has(N.NEWYEAR_GIFT.title), canClaim: s.flags.ny_newyear_gift && celebrated && !gotGift.has('newyear') },
    resolution: s.flags.ny_resolution ? await resolutionState(userId, s, t) : null,
    tree: s.flags.ny_wish_tree ? await treeState(userId, s, t) : null,
    goal: s.flags.ny_server_goal ? await goalState(userId, s, t) : null,
    hunt: s.flags.ny_vocab_hunt && st === 'active' ? await huntState(userId, s, t) : null,
    story: s.flags.ny_story ? await storyState(userId, s, t) : null,
    collection: s.flags.ny_collection ? await collectionState(userId, s) : null,
    avatar: s.flags.ny_avatar_items ? await avatarState(userId, s) : null,
    letter: s.flags.ny_letter ? { enabled: true, written: Boolean((await pool.query('SELECT 1 FROM ny_letters WHERE user_id = $1 AND event_id = $2', [userId, N.EVENT_ID])).rows[0]), rewarded: gotGift.has('letter'), rules: N.LETTER } : null,
  };
}

/* ---------------- การกระทำ ---------------- */
async function checkin(userId) {
  const s = await loadSettings();
  need(s, 'ny_checkin');
  return tx(async (c) => {
    const L = await learningToday(userId, now(), c);
    if (L.total.correct < N.CHECKIN_MIN_CORRECT) throw new NyError('LEARN_FIRST', `ตอบให้ถูกอีก ${N.CHECKIN_MIN_CORRECT - L.total.correct} ข้อวันนี้ แล้วกลับมาเช็กอินนะ`, 409);
    const ins = await c.query(`INSERT INTO xmas_checkins (user_id, event_id, day, tokens, exp, correct_at) VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT DO NOTHING RETURNING day`, [userId, N.EVENT_ID, L.day, s.rewards.checkinCoins, s.rewards.checkinExp, L.total.correct]);
    if (!ins.rows[0]) throw new NyError('ALREADY', 'วันนี้เช็กอินไปแล้ว — พรุ่งนี้มาใหม่นะ', 409);
    const coin = await COINS.grant(userId, { type: 'EVENT_QUEST', key: `ny70:checkin:${L.day}`, amount: s.rewards.checkinCoins, description: `New Year 2570 เช็กอิน ${L.day}` }, { db: c });
    const exp = await grantExp(userId, s.rewards.checkinExp, { reason: 'ny70_checkin', db: c });
    return { day: L.day, coins: coin.granted ? coin.amount : 0, balance: coin.balance, exp: exp.gained, levelInfo: exp.levelInfo, leveledUp: exp.leveledUp };
  });
}

async function claimQuest(userId, questId) {
  const s = await loadSettings();
  need(s, 'ny_quests');
  const id = String(questId || '');
  return tx(async (c) => {
    const L = await learningToday(userId, now(), c);
    const todays = questsFor(L.day);
    let q = todays.find((x) => x.id === id);
    if (id === N.BONUS.id) {
      const got = await c.query('SELECT quest_id FROM xmas_quest_claims WHERE user_id = $1 AND event_id = $2 AND day = $3', [userId, N.EVENT_ID, L.day]);
      const ids = new Set(got.rows.map((r) => r.quest_id));
      if (!todays.every((x) => ids.has(x.id))) throw new NyError('NOT_DONE', 'รับรางวัลเควสต์วันนี้ให้ครบทั้ง 3 ข้อก่อน', 409);
      q = N.BONUS;
    } else {
      if (!q) throw new NyError('NOT_TODAY', 'เควสต์นี้ไม่ใช่ของวันนี้ (เควสต์เปลี่ยนทุกเที่ยงคืนตามเวลาไทย)', 409);
      if (progressOf(q, L) < q.target) throw new NyError('NOT_DONE', 'ยังทำเควสต์นี้ไม่ครบ — ไปฝึกต่ออีกนิดนะ', 409);
    }
    const ins = await c.query(`INSERT INTO xmas_quest_claims (user_id, event_id, day, quest_id, tokens, exp) VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT DO NOTHING RETURNING quest_id`, [userId, N.EVENT_ID, L.day, q.id, q.coins, q.exp]);
    if (!ins.rows[0]) throw new NyError('ALREADY', 'รับรางวัลเควสต์นี้ไปแล้ว', 409);
    const coin = await COINS.grant(userId, { type: 'EVENT_QUEST', key: `ny70:quest:${L.day}:${q.id}`, amount: q.coins, description: `New Year 2570 เควสต์ ${q.titleEn}` }, { db: c });
    const exp = await grantExp(userId, q.exp, { reason: 'ny70_quest', db: c });
    return { questId: q.id, coins: coin.granted ? coin.amount : 0, balance: coin.balance, exp: exp.gained, levelInfo: exp.levelInfo, leveledUp: exp.leveledUp };
  });
}

const GIFT_TH = { starter: 'ของขวัญต้อนรับ', newyear: 'ของขวัญวันปีใหม่', letter: 'จดหมายถึงตัวเองในอนาคต' };
async function giveGift(userId, giftId, { coins = 0, item = null, exp = 0, check = null }) {
  return tx(async (c) => {
    if (check) await check(c);   // ตรวจเงื่อนไขซ้ำภายใน transaction
    const ins = await c.query(`INSERT INTO event_gift_claims (user_id, event_id, gift_id, coins, item_id) VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT DO NOTHING RETURNING gift_id`, [userId, N.EVENT_ID, giftId, coins, item]);
    if (!ins.rows[0]) throw new NyError('ALREADY', 'รับรางวัลนี้ไปแล้ว', 409);
    if (item) await c.query("INSERT INTO user_cosmetics (user_id, item_id, via) VALUES ($1, $2, 'event') ON CONFLICT DO NOTHING", [userId, item]);
    const coin = coins ? await COINS.grant(userId, { type: 'EVENT_QUEST', key: `ny70:gift:${giftId}`, amount: coins, description: `New Year 2570 ${GIFT_TH[giftId] || giftId}` }, { db: c }) : { granted: false, amount: 0 };
    const e = exp ? await grantExp(userId, exp, { reason: 'ny70_quest', db: c }) : { gained: 0 };
    return { giftId, coins: coin.granted ? coin.amount : 0, balance: coin.balance, item, exp: e.gained || 0, levelInfo: e.levelInfo, leveledUp: e.leveledUp };
  });
}
async function claimStarter(userId) {
  const s = await loadSettings();
  need(s, 'ny_rewards', { allowClaimOnly: true });
  return giveGift(userId, 'starter', { coins: s.rewards.starterCoins, item: N.STARTER.frame });
}
async function claimNewYearGift(userId) {
  const s = await loadSettings();
  need(s, 'ny_newyear_gift', { allowClaimOnly: true });
  if (now() < Date.parse(s.celebrationAt)) throw new NyError('NOT_YET', 'ของขวัญวันปีใหม่เปิดรับตั้งแต่ 1 ม.ค. 2570 — ไม่ต้องรอตอนเที่ยงคืน เข้ามารับวันไหนก็ได้จนจบกิจกรรม', 409);
  return giveGift(userId, 'newyear', { coins: s.rewards.giftCoins, item: N.NEWYEAR_GIFT.title });
}

/* ================= P1 (v1.43.0 รอบ 2) ================= */
const winEnd = (s, t) => new Date(Math.min(t, Date.parse(s.endsAt)));

/* ---------- My English Resolution ---------- */
async function resolutionState(userId, s, t = now(), db = pool) {
  const row = (await db.query('SELECT goal, changed_on::text AS changed_on FROM ny_resolutions WHERE user_id = $1 AND event_id = $2', [userId, N.EVENT_ID])).rows[0];
  const today = bkkDay(t);
  const base = { enabled: s.flags.ny_resolution, options: N.RESOLUTIONS.map((r) => ({ id: r.id, titleEn: r.titleEn, titleTh: r.titleTh, target: r.target, icon: r.icon, go: r.go })),
    goal: row ? row.goal : null, canChange: !row || row.changed_on !== today, daysMet: 0, metDays: [], today: null, milestones: [] };
  if (!row) return base;
  const R = N.RESOLUTIONS.find((r) => r.id === row.goal);
  const from = new Date(s.startsAt); const to = winEnd(s, t + 1);
  const q = R.metric === 'minutes'
    ? await db.query(`SELECT to_char(created_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD') AS d, COUNT(DISTINCT date_trunc('minute', created_at))::int AS n
        FROM answer_events WHERE user_id = $1 AND created_at >= $2 AND created_at < $3 GROUP BY 1`, [userId, from, to])
    : await db.query(`SELECT to_char(created_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD') AS d, COUNT(*) FILTER (WHERE correct AND skill = ANY($4::text[]))::int AS n
        FROM answer_events WHERE user_id = $1 AND created_at >= $2 AND created_at < $3 GROUP BY 1`, [userId, from, to, R.skills]);
  const byDay = Object.fromEntries(q.rows.map((r) => [r.d, r.n]));
  const metDays = Object.keys(byDay).filter((d) => byDay[d] >= R.target).sort();
  const got = new Set((await db.query("SELECT gift_id FROM event_gift_claims WHERE user_id = $1 AND event_id = $2 AND gift_id LIKE 'res%'", [userId, N.EVENT_ID])).rows.map((r) => r.gift_id));
  const st = statusOf(s, t);
  return { ...base, daysMet: metDays.length, metDays,
    today: { progress: Math.min(R.target, byDay[today] || 0), target: R.target, met: (byDay[today] || 0) >= R.target, go: R.go },
    milestones: N.RES_MILESTONES.map((m) => ({ ...m, claimed: got.has(m.id), canClaim: (st === 'active' || st === 'claim_only') && s.flags.ny_resolution && metDays.length >= m.days && !got.has(m.id) })) };
}
async function setResolution(userId, goal) {
  const s = await loadSettings();
  need(s, 'ny_resolution');
  if (!N.RESOLUTIONS.some((r) => r.id === goal)) throw new NyError('BAD_GOAL', 'ไม่มีเป้าหมายนี้', 400);
  const today = bkkDay(now());
  const cur = (await pool.query('SELECT goal, changed_on::text AS changed_on FROM ny_resolutions WHERE user_id = $1 AND event_id = $2', [userId, N.EVENT_ID])).rows[0];
  if (cur && cur.goal === goal) return resolutionState(userId, s);
  if (cur && cur.changed_on === today) throw new NyError('CHANGE_LIMIT', 'วันนี้เปลี่ยนเป้าหมายไปแล้ว — เปลี่ยนได้อีกครั้งพรุ่งนี้ (วันที่ทำได้แล้วยังนับอยู่)', 409);
  const r = await pool.query(`INSERT INTO ny_resolutions (user_id, event_id, goal, changed_on) VALUES ($1, $2, $3, $4)
    ON CONFLICT (user_id, event_id) DO UPDATE SET goal = $3, changed_on = $4, updated_at = NOW() WHERE ny_resolutions.changed_on <> $4 RETURNING goal`, [userId, N.EVENT_ID, goal, today]);
  if (!r.rows[0]) throw new NyError('CHANGE_LIMIT', 'วันนี้เปลี่ยนเป้าหมายไปแล้ว — เปลี่ยนได้อีกครั้งพรุ่งนี้', 409);
  return resolutionState(userId, s);
}
async function claimResolution(userId, id) {
  const s = await loadSettings();
  need(s, 'ny_resolution', { allowClaimOnly: true });
  const m = N.RES_MILESTONES.find((x) => x.id === id);
  if (!m) throw new NyError('BAD_ID', 'ไม่มีรางวัลนี้', 400);
  return giveGift(userId, m.id, { coins: m.coins, exp: m.exp, item: m.days === 7 ? 'tt_ny70_starlight' : null, check: async (c) => {   // ครบ 7 วัน = ฉายา Starlight Learner (New Year Collection)
    const st = await resolutionState(userId, s, now(), c);
    if (!st.goal) throw new NyError('NO_GOAL', 'เลือกเป้าหมายก่อนนะ', 409);
    if (st.daysMet < m.days) throw new NyError('NOT_DONE', `ทำเป้าหมายได้ ${st.daysMet}/${m.days} วัน — ไม่ต้องติดกัน ค่อย ๆ สะสมได้`, 409);
  } });
}

/* ---------- Wishing Star Tree ---------- */
async function treeState(userId, s, t = now()) {
  const [tot, mine] = await Promise.all([
    pool.query('SELECT wish_id, COUNT(*)::int AS n FROM ny_wishes WHERE event_id = $1 GROUP BY wish_id', [N.EVENT_ID]),
    pool.query('SELECT wish_id, day::text AS day FROM ny_wishes WHERE user_id = $1 AND event_id = $2 ORDER BY day', [userId, N.EVENT_ID]),
  ]);
  const counts = Object.fromEntries(tot.rows.map((r) => [r.wish_id, r.n]));
  const total = tot.rows.reduce((a, r) => a + r.n, 0);
  const today = bkkDay(t); const mineToday = mine.rows.find((r) => r.day === today);
  return { enabled: s.flags.ny_wish_tree, total, stage: N.TREE_STAGES.filter((x) => total >= x).length, stages: N.TREE_STAGES,
    wishes: N.WISHES.map((w) => ({ ...w, count: counts[w.id] || 0 })), myStars: mine.rows.length, todayWish: mineToday ? mineToday.wish_id : null,
    canWish: statusOf(s, t) === 'active' && s.flags.ny_wish_tree && !mineToday, reward: N.WISH_REWARD };
}
async function makeWish(userId, wishId) {
  const s = await loadSettings();
  need(s, 'ny_wish_tree');
  const w = N.WISHES.find((x) => x.id === Number(wishId));
  if (!w) throw new NyError('BAD_WISH', 'เลือกคำอวยพรจากรายการเท่านั้น', 400);
  return tx(async (c) => {
    const L = await learningToday(userId, now(), c);
    const coins = L.total.correct >= N.WISH_REWARD.needCorrect ? N.WISH_REWARD.coins : 0;
    const ins = await c.query('INSERT INTO ny_wishes (user_id, event_id, wish_id, day, coins) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING RETURNING id', [userId, N.EVENT_ID, w.id, L.day, coins]);
    if (!ins.rows[0]) throw new NyError('ALREADY', 'วันนี้ฝากดาวไปแล้ว — พรุ่งนี้มาฝากใหม่นะ', 409);
    const coin = coins ? await COINS.grant(userId, { type: 'EVENT_QUEST', key: `ny70:wish:${L.day}`, amount: coins, description: 'New Year 2570 ต้นไม้ดาวอธิษฐาน' }, { db: c }) : { granted: false };
    return { wishId: w.id, coins: coin.granted ? coin.amount : 0, balance: coin.balance, noCoinReason: coins ? null : 'ตอบคำถามให้ถูกสัก 1 ข้อวันนี้ก่อน ถึงจะได้ Coin จากการฝากดาว (ดาวยังขึ้นต้นไม้ตามปกติ)' };
  });
}

/* ---------- Server Learning Goal ---------- */
let goalBusy = null; let goalAt = 0;
async function refreshGoal(s, { force = false } = {}) {
  if (!force && now() - goalAt < 60000) return;
  if (goalBusy) return goalBusy;
  goalBusy = (async () => {
    await pool.query('INSERT INTO ny_server_goal (event_id) VALUES ($1) ON CONFLICT DO NOTHING', [N.EVENT_ID]);
    for (let i = 0; i < 20; i += 1) {   // ทีละ 200,000 แถวตาม id (ใช้ PK index · ไม่สแกนซ้ำ)
      const cur = (await pool.query('SELECT last_id FROM ny_server_goal WHERE event_id = $1', [N.EVENT_ID])).rows[0];
      const from = Number(cur.last_id); const to = from + 200000;
      const r = (await pool.query(`SELECT COALESCE(MAX(id), 0)::bigint AS max_id,
          COUNT(*) FILTER (WHERE correct AND created_at >= $3 AND created_at < $4)::bigint AS n
        FROM answer_events WHERE id > $1 AND id <= $2`, [from, to, new Date(s.startsAt), new Date(s.endsAt)])).rows[0];
      if (Number(r.max_id) === 0) break;
      await pool.query('UPDATE ny_server_goal SET last_id = $2, correct = correct + $3, updated_at = NOW() WHERE event_id = $1 AND last_id = $4', [N.EVENT_ID, r.max_id, r.n, from]);
      if (Number(r.max_id) < to) break;
    }
    goalAt = now();
  })().finally(() => { goalBusy = null; });
  return goalBusy;
}
async function goalTiers(s) {
  if (s.serverGoal) return s.serverGoal;
  // คำนวณครั้งแรกจากผู้เล่น Active จริง (ตอบคำถามภายใน 7 วัน) แล้วบันทึกไว้ไม่ให้เลื่อน
  const active = Number((await pool.query("SELECT COUNT(*)::int AS n FROM users WHERE last_answer_at >= NOW() - interval '7 days'")).rows[0].n);
  const f = Math.max(0.1, Math.min(10, active / N.GOAL_REF_ACTIVE));
  const tiers = N.GOAL_BASE.map((b) => Math.max(50, Math.round((b * f) / 50) * 50));
  for (let i = 1; i < tiers.length; i += 1) if (tiers[i] <= tiers[i - 1]) tiers[i] = tiers[i - 1] + 50;
  const sg = { tiers, active, computedAt: new Date(now()).toISOString(), by: 'auto' };
  await pool.query(`INSERT INTO season_settings (season_key, extra) VALUES ($1, $2)
    ON CONFLICT (season_key) DO UPDATE SET extra = season_settings.extra || $2 WHERE NOT (season_settings.extra ? 'serverGoal')`, [N.SEASON_KEY, JSON.stringify({ serverGoal: sg })]);
  cache = null;
  const again = await loadSettings(true);
  return again.serverGoal || sg;
}
async function goalState(userId, s, t = now()) {
  if (statusOf(s, t) !== 'active' && statusOf(s, t) !== 'claim_only') return { enabled: s.flags.ny_server_goal, correct: 0, tiers: [] };
  await refreshGoal(s);
  const sg = await goalTiers(s);
  const correct = Number((await pool.query('SELECT correct FROM ny_server_goal WHERE event_id = $1', [N.EVENT_ID])).rows[0]?.correct || 0);
  const [elig, got] = await Promise.all([
    pool.query('SELECT 1 FROM answer_events WHERE user_id = $1 AND correct AND created_at >= $2 AND created_at < $3 LIMIT 1', [userId, new Date(s.startsAt), new Date(s.endsAt)]),
    pool.query("SELECT gift_id FROM event_gift_claims WHERE user_id = $1 AND event_id = $2 AND gift_id LIKE 'goal%'", [userId, N.EVENT_ID]),
  ]);
  const claimed = new Set(got.rows.map((r) => r.gift_id)); const eligible = Boolean(elig.rows[0]);
  return { enabled: s.flags.ny_server_goal, correct, active: sg.active, eligible, by: sg.by,
    tiers: sg.tiers.map((target, i) => ({ tier: i + 1, target, reached: correct >= target, ...N.GOAL_REWARDS[i], claimed: claimed.has(`goal${i + 1}`),
      canClaim: s.flags.ny_server_goal && eligible && correct >= target && !claimed.has(`goal${i + 1}`) })) };
}
async function claimGoal(userId, tier) {
  const s = await loadSettings();
  need(s, 'ny_server_goal', { allowClaimOnly: true });
  const i = Number(tier) - 1;
  if (!Number.isInteger(i) || i < 0 || i >= N.GOAL_REWARDS.length) throw new NyError('BAD_ID', 'ไม่มีรางวัลนี้', 400);
  const g = await goalState(userId, s);
  if (!g.eligible) throw new NyError('NOT_ELIGIBLE', 'ตอบคำถามให้ถูกสัก 1 ข้อในช่วงกิจกรรมก่อน ถึงจะรับรางวัลร่วมได้', 409);
  if (!g.tiers[i] || !g.tiers[i].reached) throw new NyError('NOT_DONE', 'ทั้งเซิร์ฟเวอร์ยังไปไม่ถึงเป้านี้ — ช่วยกันอีกนิด', 409);
  return giveGift(userId, `goal${i + 1}`, { coins: N.GOAL_REWARDS[i].coins, exp: N.GOAL_REWARDS[i].exp });
}

/* ---------- Letter to Future Me (ส่วนตัวเสมอ) ---------- */
const wordsOf = (txt) => (String(txt).match(/[A-Za-z]+(?:['’][A-Za-z]+)?/g) || []).length;
function cleanBody(v) {
  return String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '').trim();
}
async function getLetter(userId) {
  const s = await loadSettings();
  const r = (await pool.query('SELECT level, body, created_at, updated_at FROM ny_letters WHERE user_id = $1 AND event_id = $2', [userId, N.EVENT_ID])).rows[0];
  const rewarded = Boolean((await pool.query("SELECT 1 FROM event_gift_claims WHERE user_id = $1 AND event_id = $2 AND gift_id = 'letter'", [userId, N.EVENT_ID])).rows[0]);
  const st = statusOf(s);
  return { enabled: s.flags.ny_letter, canWrite: s.flags.ny_letter && (st === 'active' || st === 'claim_only'), letter: r ? { level: r.level, body: r.body, words: wordsOf(r.body), createdAt: r.created_at, updatedAt: r.updated_at } : null,
    templates: N.LETTER_TEMPLATES, rules: { ...N.LETTER }, rewarded };
}
async function saveLetter(userId, body = {}) {
  const s = await loadSettings();
  need(s, 'ny_letter', { allowClaimOnly: true });
  const level = ['A1', 'A2', 'B1', 'B2', 'C1'].includes(body.level) ? body.level : null;
  if (!level) throw new NyError('BAD_LEVEL', 'เลือกระดับ A1–C1', 400);
  const text = cleanBody(body.body);
  if (!text) throw new NyError('EMPTY', 'เขียนจดหมายก่อนบันทึกนะ', 400);
  if (text.length > N.LETTER.maxChars) throw new NyError('TOO_LONG', `ยาวได้ไม่เกิน ${N.LETTER.maxChars} ตัวอักษร`, 400);
  await pool.query(`INSERT INTO ny_letters (user_id, event_id, level, body) VALUES ($1, $2, $3, $4)
    ON CONFLICT (user_id, event_id) DO UPDATE SET level = $3, body = $4, updated_at = NOW()`, [userId, N.EVENT_ID, level, text]);
  let reward = null;
  if (wordsOf(text) >= N.LETTER.rewardMinWords) {
    try { reward = await giveGift(userId, 'letter', { coins: N.LETTER.rewardCoins, exp: N.LETTER.rewardExp }); } catch (e) { if (!(e instanceof NyError && e.code === 'ALREADY')) throw e; }
  }
  return { ...(await getLetter(userId)), reward };
}
async function deleteLetter(userId) {
  await pool.query('DELETE FROM ny_letters WHERE user_id = $1 AND event_id = $2', [userId, N.EVENT_ID]);   // ลบจริง (ไม่มีสำเนา)
  return { ok: true };
}

/* ---------- Vocabulary Hunt: ค้นหาคำศัพท์ปีใหม่ในตาราง 8×8 (วันละ 1 ชุด) ----------
   คำของวัน = เหมือนกันทุกคน (เลือกจากวันที่) · ตำแหน่งในตาราง = ต่างกันแต่ละคน (seed จาก userId + วัน → แชร์พิกัดกันไม่ได้)
   หน้าเว็บได้แค่ตัวอักษรในตาราง + ความหมายไทย/อักษรแรก/ความยาว · ตำแหน่งคำอยู่ที่เซิร์ฟเวอร์ (ตรวจทุกครั้งที่เลือก) */
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function huntWords(day) {
  const r = rng(hash(`ny70hunt:${day}`)); const pool2 = C.HUNT_WORDS.map((w, i) => i); const out = [];
  while (out.length < C.HUNT.words) out.push(pool2.splice(Math.floor(r() * pool2.length), 1)[0]);
  return out;   // ดัชนีใน HUNT_WORDS
}
const DIRS = [[0, 1], [1, 0], [1, 1], [-1, 1]];   // ขวา · ลง · ทแยงลง · ทแยงขึ้น (อ่านซ้ายไปขวาเสมอ เหมาะกับเด็ก)
const HUNT_BAD = ['FUCK', 'SHIT', 'DAMN', 'KILL', 'DEAD', 'GUN', 'DIE', 'BUTT', 'PISS', 'HELL', 'ASS', 'SEX', 'NUDE', 'POO', 'PEE', 'DICK', 'CUNT', 'TIT', 'FAT', 'UGLY', 'HATE', 'BLOOD', 'DRUG', 'BEER', 'WINE'];
function badLines(rows) {
  const n = rows.length; const lines = [];
  for (let i = 0; i < n; i += 1) { lines.push(rows[i]); let col = ''; for (let j = 0; j < n; j += 1) col += rows[j][i]; lines.push(col); }
  for (let k = -(n - 1); k < n; k += 1) { let d1 = ''; let d2 = ''; for (let i = 0; i < n; i += 1) { const j = i + k; if (j >= 0 && j < n) { d1 += rows[i][j]; d2 += rows[n - 1 - i][j]; } } lines.push(d1, d2); }
  return lines.some((l) => { const r = l.split('').reverse().join(''); return HUNT_BAD.some((b) => l.includes(b) || r.includes(b)); });
}
function huntGrid(userId, day) {
  const N8 = C.HUNT.size; const idx = huntWords(day);
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const r = rng(hash(`ny70grid:${userId}:${day}:${attempt}`));
    const g = Array.from({ length: N8 }, () => Array(N8).fill(''));
    const place = []; let ok = true;
    for (const wi of idx.slice().sort((a, b) => C.HUNT_WORDS[b].w.length - C.HUNT_WORDS[a].w.length)) {
      const w = C.HUNT_WORDS[wi].w; let done = false;
      for (let tries = 0; tries < 300 && !done; tries += 1) {
        const [dr, dc] = DIRS[Math.floor(r() * DIRS.length)];
        const r0 = Math.floor(r() * N8); const c0 = Math.floor(r() * N8);
        const r1 = r0 + dr * (w.length - 1); const c1 = c0 + dc * (w.length - 1);
        if (r1 < 0 || r1 >= N8 || c1 < 0 || c1 >= N8) continue;
        let fits = true;
        for (let k = 0; k < w.length; k += 1) { const ch = g[r0 + dr * k][c0 + dc * k]; if (ch && ch !== w[k]) { fits = false; break; } }
        if (!fits) continue;
        for (let k = 0; k < w.length; k += 1) g[r0 + dr * k][c0 + dc * k] = w[k];
        place.push({ wi, r0, c0, r1, c1 }); done = true;
      }
      if (!done) { ok = false; break; }
    }
    if (!ok) continue;
    const AZ = 'ABCDEFGHIJKLMNOPRSTUVWY';   // ตัวเติมช่องว่าง (ไม่มี Q X Z ลดคำแปลก ๆ โดยบังเอิญ)
    for (let i = 0; i < N8; i += 1) for (let j = 0; j < N8; j += 1) if (!g[i][j]) g[i][j] = AZ[Math.floor(r() * AZ.length)];
    const rows = g.map((row) => row.join(''));
    if (badLines(rows)) continue;   // ตัวเติมบังเอิญเป็นคำไม่เหมาะกับเด็ก → สุ่มใหม่
    return { rows, place: idx.map((wi) => place.find((p) => p.wi === wi)) };
  }
  throw new Error('hunt grid failed');
}
async function huntState(userId, s, t = now(), db = pool) {
  const day = bkkDay(t); const G = huntGrid(userId, day); const idx = huntWords(day);
  const row = (await db.query('SELECT found, completed_at FROM ny_hunt WHERE user_id = $1 AND event_id = $2 AND day = $3', [userId, N.EVENT_ID, day])).rows[0];
  const found = new Set((row && row.found) || []);
  const words = idx.map((wi, i) => {
    const W = C.HUNT_WORDS[wi]; const f = found.has(i);
    return { i, th: W.th, len: W.w.length, first: W.w[0], found: f, ...(f ? { w: W.w, ex: W.ex, at: G.place[i] && { r0: G.place[i].r0, c0: G.place[i].c0, r1: G.place[i].r1, c1: G.place[i].c1 } } : {}) };
  });
  const done = found.size >= idx.length;
  return { enabled: s.flags.ny_vocab_hunt, day, size: C.HUNT.size, rows: G.rows, words, done, completedAt: row ? row.completed_at : null,
    reward: { coins: C.HUNT.coins, exp: C.HUNT.exp }, canPlay: statusOf(s, t) === 'active' && s.flags.ny_vocab_hunt };
}
async function huntFind(userId, sel = {}) {
  const s = await loadSettings();
  need(s, 'ny_vocab_hunt');
  const n8 = C.HUNT.size; const v = ['r1', 'c1', 'r2', 'c2'].map((k) => Number(sel[k]));
  if (!v.every((x) => Number.isInteger(x) && x >= 0 && x < n8)) throw new NyError('BAD_CELL', 'เลือกช่องในตารางให้ถูกต้อง', 400);
  const [ra, ca, rb, cb] = v; const day = bkkDay(now());
  const G = huntGrid(userId, day);
  const hit = G.place.findIndex((p) => (p.r0 === ra && p.c0 === ca && p.r1 === rb && p.c1 === cb) || (p.r0 === rb && p.c0 === cb && p.r1 === ra && p.c1 === ca));
  if (hit < 0) return { hit: false, state: await huntState(userId, s) };
  return tx(async (c) => {
    await c.query('INSERT INTO ny_hunt (user_id, event_id, day) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [userId, N.EVENT_ID, day]);
    const row = (await c.query('SELECT found, completed_at FROM ny_hunt WHERE user_id = $1 AND event_id = $2 AND day = $3 FOR UPDATE', [userId, N.EVENT_ID, day])).rows[0];
    const found = new Set(row.found || []);
    if (found.has(hit)) return { hit: true, already: true, state: await huntState(userId, s, now(), c) };
    found.add(hit);
    const all = found.size >= C.HUNT.words;
    await c.query('UPDATE ny_hunt SET found = $4, completed_at = CASE WHEN $5 AND completed_at IS NULL THEN NOW() ELSE completed_at END, updated_at = NOW() WHERE user_id = $1 AND event_id = $2 AND day = $3',
      [userId, N.EVENT_ID, day, [...found].sort((a, b) => a - b), all]);
    let reward = null;
    if (all && !row.completed_at) {   // ครบครั้งแรกของวันนี้ = รางวัลครั้งเดียว
      const coin = await COINS.grant(userId, { type: 'EVENT_QUEST', key: `ny70:hunt:${day}`, amount: C.HUNT.coins, description: `New Year 2570 Vocabulary Hunt ${day}` }, { db: c });
      const e = await grantExp(userId, C.HUNT.exp, { reason: 'ny70_quest', db: c });
      reward = { coins: coin.granted ? coin.amount : 0, balance: coin.balance, exp: e.gained, levelInfo: e.levelInfo, leveledUp: e.leveledUp };
    }
    const W = C.HUNT_WORDS[huntWords(day)[hit]];
    return { hit: true, word: { w: W.w, th: W.th, ex: W.ex }, reward, state: await huntState(userId, s, now(), c) };
  });
}

/* ---------- New Year Story: 5 ตอน เปิดวันละตอนตั้งแต่วันเริ่มกิจกรรม (ตามอ่านย้อนหลังได้) ---------- */
const chapterOpensAt = (s, n) => dayStart(bkkDay(Date.parse(s.startsAt))) + (n - 1) * 86400000;
async function storyState(userId, s, t = now()) {
  const rows = (await pool.query('SELECT chapter, best, attempts, completed_at FROM ny_story WHERE user_id = $1 AND event_id = $2', [userId, N.EVENT_ID])).rows;
  const by = Object.fromEntries(rows.map((r) => [r.chapter, r]));
  const allGot = Boolean((await pool.query("SELECT 1 FROM event_gift_claims WHERE user_id = $1 AND event_id = $2 AND gift_id = 'storyAll'", [userId, N.EVENT_ID])).rows[0]);
  const chapters = C.STORY.map((ch) => ({ n: ch.n, titleEn: ch.titleEn, titleTh: ch.titleTh, unlocked: t >= chapterOpensAt(s, ch.n), opensAt: new Date(chapterOpensAt(s, ch.n)).toISOString(),
    done: Boolean(by[ch.n] && by[ch.n].completed_at), best: by[ch.n] ? by[ch.n].best : 0, of: ch.q.length }));
  return { enabled: s.flags.ny_story, chapters, doneCount: chapters.filter((c) => c.done).length, allBonus: { coins: C.STORY_REWARD.allCoins, exp: C.STORY_REWARD.allExp, claimed: allGot },
    reward: { coins: C.STORY_REWARD.coins, exp: C.STORY_REWARD.exp } };
}
function chapterOf(s, n) {
  const ch = C.STORY.find((x) => x.n === Number(n));
  if (!ch) throw new NyError('BAD_CHAPTER', 'ไม่มีตอนนี้', 404);
  if (now() < chapterOpensAt(s, ch.n)) throw new NyError('LOCKED', `ตอนนี้เปิดอ่านได้ ${new Date(chapterOpensAt(s, ch.n)).toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short' })}`, 403);
  return ch;
}
async function getChapter(userId, n) {
  const s = await loadSettings();
  need(s, 'ny_story', { allowClaimOnly: true });
  const ch = chapterOf(s, n);
  const r = (await pool.query('SELECT best, completed_at FROM ny_story WHERE user_id = $1 AND event_id = $2 AND chapter = $3', [userId, N.EVENT_ID, ch.n])).rows[0];
  // ไม่มีเฉลยในข้อมูลที่ส่งไป (a/why อยู่ที่เซิร์ฟเวอร์)
  return { n: ch.n, titleEn: ch.titleEn, titleTh: ch.titleTh, text: ch.text, questions: ch.q.map((q, i) => ({ i, q: q.q, o: q.o })), done: Boolean(r && r.completed_at), best: r ? r.best : 0 };
}
async function answerChapter(userId, n, answers) {
  const s = await loadSettings();
  need(s, 'ny_story', { allowClaimOnly: true });
  const ch = chapterOf(s, n);
  if (!Array.isArray(answers) || answers.length !== ch.q.length || !answers.every((a, i) => Number.isInteger(a) && a >= 0 && a < ch.q[i].o.length)) throw new NyError('BAD_ANSWERS', 'ตอบให้ครบทุกข้อก่อนส่ง', 400);
  const results = ch.q.map((q, i) => ({ i, correct: answers[i] === q.a, answer: q.a, why: q.why }));
  const score = results.filter((r) => r.correct).length; const perfect = score === ch.q.length;
  return tx(async (c) => {
    const prev = (await c.query(`INSERT INTO ny_story (user_id, event_id, chapter, best, attempts, completed_at) VALUES ($1, $2, $3, $4, 1, CASE WHEN $5 THEN NOW() END)
      ON CONFLICT (user_id, event_id, chapter) DO UPDATE SET best = GREATEST(ny_story.best, $4), attempts = ny_story.attempts + 1,
        completed_at = COALESCE(ny_story.completed_at, CASE WHEN $5 THEN NOW() END), updated_at = NOW()
      RETURNING (xmax = 0) AS fresh, completed_at`, [userId, N.EVENT_ID, ch.n, score, perfect])).rows[0];
    let reward = null; let bonus = null;
    if (perfect) {
      const ins = await c.query(`INSERT INTO event_gift_claims (user_id, event_id, gift_id, coins) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING gift_id`, [userId, N.EVENT_ID, `story${ch.n}`, C.STORY_REWARD.coins]);
      if (ins.rows[0]) {
        const coin = await COINS.grant(userId, { type: 'EVENT_QUEST', key: `ny70:story:${ch.n}`, amount: C.STORY_REWARD.coins, description: `New Year 2570 Story ตอน ${ch.n}` }, { db: c });
        const e = await grantExp(userId, C.STORY_REWARD.exp, { reason: 'ny70_quest', db: c });
        reward = { coins: coin.granted ? coin.amount : 0, balance: coin.balance, exp: e.gained, levelInfo: e.levelInfo, leveledUp: e.leveledUp };
        const doneN = Number((await c.query('SELECT COUNT(*)::int AS n FROM ny_story WHERE user_id = $1 AND event_id = $2 AND completed_at IS NOT NULL', [userId, N.EVENT_ID])).rows[0].n);
        if (doneN >= C.STORY.length) {
          const b = await c.query("INSERT INTO event_gift_claims (user_id, event_id, gift_id, coins) VALUES ($1, $2, 'storyAll', $3) ON CONFLICT DO NOTHING RETURNING gift_id", [userId, N.EVENT_ID, C.STORY_REWARD.allCoins]);
          if (b.rows[0]) {
            await c.query("INSERT INTO user_cosmetics (user_id, item_id, via) VALUES ($1, 'pb_ny70_fireworks', 'event') ON CONFLICT DO NOTHING", [userId]);   // พื้นหลัง New Year Fireworks (New Year Collection)
            const coin2 = await COINS.grant(userId, { type: 'EVENT_QUEST', key: 'ny70:story:all', amount: C.STORY_REWARD.allCoins, description: 'New Year 2570 Story ครบ 5 ตอน' }, { db: c });
            const e2 = await grantExp(userId, C.STORY_REWARD.allExp, { reason: 'ny70_quest', db: c });
            bonus = { coins: coin2.granted ? coin2.amount : 0, balance: coin2.balance, exp: e2.gained, levelInfo: e2.levelInfo, leveledUp: e2.leveledUp };
          }
        }
      }
    }
    void prev;
    return { score, of: ch.q.length, perfect, results, reward, bonus };
  });
}

/* ---------- New Year Collection 2570 ---------- */
async function collectionState(userId, s, db = pool) {
  const ids = N.COLLECTION.map((x) => x.id);
  const [own, badge, hunt, got] = await Promise.all([
    db.query('SELECT item_id FROM user_cosmetics WHERE user_id = $1 AND item_id = ANY($2::text[])', [userId, ids]),
    db.query('SELECT 1 FROM user_achievements WHERE user_id = $1 AND achievement_id = $2', [userId, N.GOLDEN_BADGE]),
    db.query('SELECT COUNT(*)::int AS n FROM ny_hunt WHERE user_id = $1 AND event_id = $2 AND completed_at IS NOT NULL', [userId, N.EVENT_ID]),
    db.query("SELECT gift_id FROM event_gift_claims WHERE user_id = $1 AND event_id = $2 AND gift_id IN ('hunt5', 'golden')", [userId, N.EVENT_ID]),
  ]);
  const owned = new Set(own.rows.map((r) => r.item_id)); const claimed = new Set(got.rows.map((r) => r.gift_id));
  const huntDays = hunt.rows[0].n; const st = statusOf(s); const open = (st === 'active' || st === 'claim_only') && s.flags.ny_collection;
  const items = N.COLLECTION.map((x) => ({ ...x, owned: owned.has(x.id),
    ...(x.claim === 'hunt5' ? { progress: Math.min(huntDays, x.huntDays), target: x.huntDays, canClaim: open && !owned.has(x.id) && !claimed.has('hunt5') && huntDays >= x.huntDays } : {}) }));
  const ownedN = items.filter((i) => i.owned).length;
  return { enabled: s.flags.ny_collection, items, ownedN, total: items.length,
    badge: { id: N.GOLDEN_BADGE, owned: Boolean(badge.rows[0]), canClaim: open && ownedN >= items.length && !badge.rows[0] } };
}
async function claimCollection(userId, what) {
  const s = await loadSettings();
  need(s, 'ny_collection', { allowClaimOnly: true });
  if (what === 'hunt5') {
    const it = N.COLLECTION.find((x) => x.claim === 'hunt5');
    return giveGift(userId, 'hunt5', { item: it.id, check: async (c) => {
      const n = Number((await c.query('SELECT COUNT(*)::int AS n FROM ny_hunt WHERE user_id = $1 AND event_id = $2 AND completed_at IS NOT NULL', [userId, N.EVENT_ID])).rows[0].n);
      if (n < it.huntDays) throw new NyError('NOT_DONE', `หาคำครบแล้ว ${n}/${it.huntDays} วัน (ไม่ต้องติดกัน)`, 409);
    } });
  }
  if (what === 'golden') {
    return tx(async (c) => {
      const st = await collectionState(userId, s, c);
      if (st.ownedN < st.total) throw new NyError('NOT_DONE', `สะสมครบแล้ว ${st.ownedN}/${st.total} ชิ้น`, 409);
      const ins = await c.query("INSERT INTO event_gift_claims (user_id, event_id, gift_id) VALUES ($1, $2, 'golden') ON CONFLICT DO NOTHING RETURNING gift_id", [userId, N.EVENT_ID]);
      if (!ins.rows[0]) throw new NyError('ALREADY', 'รับตรานี้ไปแล้ว', 409);
      await c.query('INSERT INTO user_achievements (user_id, achievement_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, N.GOLDEN_BADGE]);
      return { badge: N.GOLDEN_BADGE, coins: 0, exp: 0 };
    });
  }
  throw new NyError('BAD_ID', 'ไม่มีรางวัลนี้', 400);
}

/* ---------------- ชุด Avatar 3D ปีใหม่ (v1.43.0 รอบ 5) ---------------- */
async function avatarMetric(userId, metric, db = pool) {
  const q = metric === 'checkin'
    ? 'SELECT COUNT(*)::int AS n FROM xmas_checkins WHERE user_id = $1 AND event_id = $2'
    : 'SELECT COUNT(*)::int AS n FROM xmas_quest_claims WHERE user_id = $1 AND event_id = $2 AND quest_id = $3';
  const args = metric === 'checkin' ? [userId, N.EVENT_ID] : [userId, N.EVENT_ID, N.BONUS.id];
  return Number((await db.query(q, args)).rows[0].n);
}
async function avatarState(userId, s, db = pool) {
  const ids = N.AVATAR_REWARDS.map((x) => x.id);
  const [own, got, ci, ac] = await Promise.all([
    db.query('SELECT item_id FROM user_inventory WHERE user_id = $1 AND item_id = ANY($2::text[])', [userId, ids]),
    db.query('SELECT gift_id FROM event_gift_claims WHERE user_id = $1 AND event_id = $2 AND gift_id = ANY($3::text[])', [userId, N.EVENT_ID, N.AVATAR_REWARDS.map((x) => x.claim)]),
    avatarMetric(userId, 'checkin', db), avatarMetric(userId, 'allclear', db),
  ]);
  const owned = new Set(own.rows.map((r) => r.item_id)); const claimed = new Set(got.rows.map((r) => r.gift_id));
  const st = statusOf(s); const open = (st === 'active' || st === 'claim_only') && s.flags.ny_avatar_items;
  let cat = {};
  try { cat = (await require('./avatar/catalog').getCatalog()).byId || {}; } catch (_) { cat = {}; }
  const items = N.AVATAR_REWARDS.map((x) => {
    const progress = x.metric === 'checkin' ? ci : ac; const c = cat[x.id] || {};
    const has = owned.has(x.id) || claimed.has(x.claim);
    return { id: x.id, claim: x.claim, slot: x.slot, nameEn: x.nameEn, nameTh: x.nameTh, how: x.how, target: x.target, progress: Math.min(progress, x.target),
      owned: has, canClaim: open && !has && progress >= x.target, thumbnailUrl: (c.model && c.model.thumbnailUrl) || c.thumbnailUrl || null };
  });
  return { enabled: s.flags.ny_avatar_items, items };
}
async function claimAvatar(userId, claimId) {
  const s = await loadSettings();
  need(s, 'ny_avatar_items', { allowClaimOnly: true });
  const it = N.AVATAR_REWARDS.find((x) => x.claim === String(claimId || ''));
  if (!it) throw new NyError('BAD_ID', 'ไม่มีรางวัลนี้', 400);
  return tx(async (c) => {
    const n = await avatarMetric(userId, it.metric, c);
    if (n < it.target) throw new NyError('NOT_DONE', `${it.how}: ทำได้ ${n}/${it.target} วัน (ไม่ต้องติดกัน)`, 409);
    const ins = await c.query(`INSERT INTO event_gift_claims (user_id, event_id, gift_id, coins, item_id) VALUES ($1, $2, $3, 0, $4)
      ON CONFLICT DO NOTHING RETURNING gift_id`, [userId, N.EVENT_ID, it.claim, it.id]);
    if (!ins.rows[0]) throw new NyError('ALREADY', 'รับชุดนี้ไปแล้ว', 409);
    await c.query("INSERT INTO user_inventory (user_id, item_id, acquisition_type, price_paid) VALUES ($1, $2, 'event', 0) ON CONFLICT DO NOTHING", [userId, it.id]);
    return { itemId: it.id, slot: it.slot, coins: 0, exp: 0 };
  });
}

/* ---------------- ผู้ดูแล ---------------- */
async function adminGet() {
  const s = await loadSettings(true);
  const stats = (await pool.query(`SELECT
      (SELECT COUNT(DISTINCT user_id)::int FROM xmas_checkins WHERE event_id = $1) AS players,
      (SELECT COUNT(*)::int FROM xmas_checkins WHERE event_id = $1) AS checkins,
      (SELECT COUNT(*)::int FROM xmas_quest_claims WHERE event_id = $1) AS quest_claims,
      (SELECT COUNT(*)::int FROM event_gift_claims WHERE event_id = $1 AND gift_id = 'starter') AS starters,
      (SELECT COUNT(*)::int FROM event_gift_claims WHERE event_id = $1 AND gift_id = 'newyear') AS newyear_gifts`, [N.EVENT_ID])).rows[0];
  const log = (await pool.query(`SELECT l.created_at, u.username FROM season_settings_log l LEFT JOIN users u ON u.id = l.admin_id
     WHERE l.season_key = $1 ORDER BY l.id DESC LIMIT 5`, [N.SEASON_KEY])).rows;
  const goal = (await pool.query('SELECT correct FROM ny_server_goal WHERE event_id = $1', [N.EVENT_ID])).rows[0];
  return { settings: s, status: statusOf(s), flagKeys: N.FLAG_KEYS, p1Flags: N.P1_FLAGS, rewardKeys: N.REWARD_KEYS, stats, log, goalCorrect: goal ? Number(goal.correct) : 0 };
}
async function adminUpdate(adminId, body = {}) {
  const cur = await loadSettings(true);
  const next = { enabled: cur.enabled, startsAt: cur.startsAt, endsAt: cur.endsAt, claimUntil: cur.claimUntil, celebrationAt: cur.celebrationAt, flags: { ...cur.flags }, rewards: { ...cur.rewards }, serverGoal: cur.serverGoal };
  if (body.serverGoalTiers !== undefined) {
    const t = body.serverGoalTiers;
    if (!Array.isArray(t) || t.length !== N.GOAL_BASE.length || !t.every((x, i) => Number.isInteger(x) && x >= 10 && x <= 10000000 && (i === 0 || x > t[i - 1]))) throw new NyError('BAD_GOAL', `เป้าร่วมต้องเป็นจำนวนเต็ม ${N.GOAL_BASE.length} ค่า เรียงจากน้อยไปมาก`, 400);
    next.serverGoal = { tiers: t, active: cur.serverGoal ? cur.serverGoal.active : null, computedAt: new Date(now()).toISOString(), by: 'admin' };
  }
  if (typeof body.enabled === 'boolean') next.enabled = body.enabled;
  for (const k of ['startsAt', 'endsAt', 'claimUntil', 'celebrationAt']) {
    if (body[k] === undefined) continue;
    const v = Date.parse(body[k]);
    if (Number.isNaN(v)) throw new NyError('BAD_DATE', `วันที่ ${k} ไม่ถูกต้อง`, 400);
    next[k] = new Date(v).toISOString();
  }
  if (!(Date.parse(next.startsAt) < Date.parse(next.endsAt))) throw new NyError('BAD_RANGE', 'วันเริ่มต้องก่อนวันจบ', 400);
  if (Date.parse(next.claimUntil) < Date.parse(next.endsAt)) throw new NyError('BAD_RANGE', 'วันสุดท้ายของการรับรางวัลต้องไม่ก่อนวันจบ', 400);
  if (body.flags && typeof body.flags === 'object') {
    for (const [k, v] of Object.entries(body.flags)) {
      if (!N.FLAG_KEYS.includes(k) || typeof v !== 'boolean') continue;
      if (N.P1_FLAGS.includes(k) && v) throw new NyError('NOT_READY', `${k} ยังไม่มีระบบจริง — เปิดไม่ได้`, 400);
      next.flags[k] = v;
    }
  }
  if (body.rewards && typeof body.rewards === 'object') {
    for (const k of N.REWARD_KEYS) {
      if (body.rewards[k] === undefined) continue;
      const n = Number(body.rewards[k]);
      if (!Number.isInteger(n) || n < 0 || n > 500) throw new NyError('BAD_REWARD', `ค่ารางวัล ${k} ต้องเป็นจำนวนเต็ม 0–500`, 400);
      next.rewards[k] = n;
    }
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`INSERT INTO season_settings (season_key, enabled, starts_at, ends_at, claim_until, flags, tokens, extra, updated_by, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
      ON CONFLICT (season_key) DO UPDATE SET enabled = $2, starts_at = $3, ends_at = $4, claim_until = $5, flags = $6, tokens = $7, extra = $8, updated_by = $9, updated_at = NOW()`,
    [N.SEASON_KEY, next.enabled, next.startsAt, next.endsAt, next.claimUntil, JSON.stringify(next.flags), JSON.stringify(next.rewards), JSON.stringify({ celebrationAt: next.celebrationAt, ...(next.serverGoal ? { serverGoal: next.serverGoal } : {}) }), adminId]);
    await client.query('INSERT INTO season_settings_log (season_key, admin_id, before, after) VALUES ($1, $2, $3, $4)', [N.SEASON_KEY, adminId, JSON.stringify(cur), JSON.stringify(next)]);
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
  cache = null;
  return adminGet();
}

module.exports = {
  claimCollection, claimAvatar, avatarState, huntFind, huntGrid, huntWords, getChapter, answerChapter,
  setResolution, claimResolution, makeWish, claimGoal, refreshGoal, getLetter, saveLetter, deleteLetter, wordsOf,
  NyError, loadSettings, settingsSync, statusOf, state, checkin, claimQuest, claimStarter, claimNewYearGift, adminGet, adminUpdate, questsFor, bkkDay,
  _setNow: (fn) => { nowFn = fn || (() => Date.now()); cache = null; goalAt = 0; }, _clearCache: () => { cache = null; },
};
