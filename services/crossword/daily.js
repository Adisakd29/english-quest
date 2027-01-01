/*
  v1.29.0 Daily Crossword — ปริศนาอักษรไขว้ประจำวัน (เล่นคนเดียว)
  - 2 ระดับ: A = A1–A2 · B = B1–B2 · ระดับละ 6–8 คำ · ทุกคนในระดับเดียวกันได้ผังเดียวกันในวันเดียวกัน
  - วันที่ = เขตเวลา Asia/Bangkok · รอบใหม่ 00.00 น. · ด่านที่เริ่มไว้ก่อนเที่ยงคืนเล่นต่อจนจบได้ (EXP คิดตามวันที่ของด่าน)
  - ด่านมาจากไฟล์ data/daily-crossword/<วันที่>.json ที่ review.status = "approved" เท่านั้น (ตรวจอัตโนมัติอีกชั้นก่อนโหลด)
  - คำตอบอยู่ที่เซิร์ฟเวอร์ · หน้าเว็บได้เฉพาะช่อง เลขข้อ คำใบ้ และคำตอบของคำที่ตรวจถูกแล้ว
  - EXP 30 ครั้งเดียวต่อบัญชีต่อวัน (exp_awards key dcw:<วันที่>) — จบอีกระดับ/กดซ้ำ/รีเฟรช/หลายแท็บไม่ได้เพิ่ม
*/
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const pool = require('../../config/db');
const { grantOnce } = require('../../utils/exp');
const G = require('./generator');

const DIR = path.join(__dirname, '..', '..', 'data', 'daily-crossword');
const TIERS = { A: { label: 'A1–A2', th: 'พื้นฐาน' }, B: { label: 'B1–B2', th: 'กลาง' } };
const CFG = { exp: 30, reason: 'daily_crossword', minWords: 6, maxWords: 8 };

class DailyError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}
const E = (s, m, c) => new DailyError(s, m, c);

/* ---------- เวลาไทย (ทดสอบแทนที่นาฬิกาได้) ---------- */
let nowFn = () => Date.now();
const bkkDate = (ms = nowFn()) => new Date(ms + 7 * 3600 * 1000).toISOString().slice(0, 10);
const addDays = (d, n) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const ymd = (v) => (v instanceof Date ? new Date(v.getTime() - v.getTimezoneOffset() * 60000).toISOString().slice(0, 10) : String(v).slice(0, 10));

/* ---------- โหลดด่านจากไฟล์ที่ตรวจแล้ว → ตาราง ---------- */
let synced = null;
function readFiles() {
  if (!fs.existsSync(DIR)) return [];
  return fs.readdirSync(DIR).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort()
    .map((f) => ({ f, d: JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')) }));
}
async function syncFiles({ log = true } = {}) {
  const out = { published: 0, draft: 0, kept: 0, invalid: [] };
  for (const { f, d } of readFiles()) {
    const approved = d.review && d.review.status === 'approved';
    for (const tier of Object.keys(TIERS)) {
      const t = d.tiers && d.tiers[tier];
      if (!t || d.date !== f.slice(0, 10)) { out.invalid.push(`${f}:${tier} ไม่มีข้อมูล/วันที่ไม่ตรงชื่อไฟล์`); continue; }
      const pz = { rows: t.rows, cols: t.cols, words: t.words };
      const errs = G.validate(pz, { min: CFG.minWords, max: CFG.maxWords, require: ['th', 'en', 'example'], uniqueClue: true });
      if (errs.length) { out.invalid.push(`${f}:${tier} ${errs.join(' · ')}`); continue; }
      const hash = crypto.createHash('sha256').update(JSON.stringify({ pz, theme: t.theme })).digest('hex');
      const status = approved ? 'published' : 'draft';
      const cur = (await pool.query('SELECT id, content_hash, status FROM daily_crossword_puzzles WHERE puzzle_date = $1 AND tier = $2', [d.date, tier])).rows[0];
      if (!cur) {
        await pool.query('INSERT INTO daily_crossword_puzzles (puzzle_date, tier, theme, puzzle, content_hash, status, review) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (puzzle_date, tier) DO NOTHING',
          [d.date, tier, JSON.stringify(t.theme || {}), JSON.stringify(pz), hash, status, JSON.stringify(d.review || {})]);
      } else if (cur.content_hash !== hash) {
        // มีคนเริ่มเล่นแล้ว → ไม่เปลี่ยนผัง (ความคืบหน้าจะไม่ตรง) · ยังไม่มีใครเล่น → ใช้ฉบับใหม่
        const played = (await pool.query('SELECT 1 FROM daily_crossword_progress WHERE puzzle_id = $1 LIMIT 1', [cur.id])).rows[0];
        if (played) { out.kept += 1; if (log) console.warn(`[daily-crossword] ${f}:${tier} เนื้อหาเปลี่ยนแต่มีผู้เล่นแล้ว — ใช้ฉบับเดิม`); }
        else await pool.query('UPDATE daily_crossword_puzzles SET theme = $2, puzzle = $3, content_hash = $4, status = $5, review = $6, updated_at = NOW() WHERE id = $1',
          [cur.id, JSON.stringify(t.theme || {}), JSON.stringify(pz), hash, status, JSON.stringify(d.review || {})]);
      } else if (cur.status !== status) {
        await pool.query('UPDATE daily_crossword_puzzles SET status = $2, review = $3, updated_at = NOW() WHERE id = $1', [cur.id, status, JSON.stringify(d.review || {})]);
      }
      out[status] += 1;
    }
  }
  if (log && out.invalid.length) console.warn('[daily-crossword] ไฟล์ด่านไม่ผ่านการตรวจ (ไม่เปิดให้เล่น):', out.invalid);
  return out;
}
const ready = () => { if (!synced) synced = syncFiles().catch((e) => { synced = null; throw e; }); return synced; };

/* ---------- ข้อมูลด่าน ---------- */
async function puzzleRow(date, tier, client = pool) {
  const { rows } = await client.query("SELECT * FROM daily_crossword_puzzles WHERE puzzle_date = $1 AND tier = $2 AND status = 'published'", [date, tier]);
  return rows[0] || null;
}
const wordCells = (w) => Array.from({ length: w.len }, (_, k) => `${w.row + (w.dir === 'down' ? k : 0)},${w.col + (w.dir === 'across' ? k : 0)}`);
function parseArgs(date, tier) {
  const d = String(date || ''); const t = String(tier || '').toUpperCase();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !TIERS[t]) throw E(400, 'ด่านไม่ถูกต้อง', 'BAD_PUZZLE');
  return { date: d, tier: t };
}

/** ความคืบหน้า: วันนี้ = สร้างเมื่อเปิด (เริ่มเล่น) · วันอื่น = ต้องเคยเริ่มไว้แล้ว (เล่นข้ามเที่ยงคืน / ดูสรุป) */
async function progressFor(userId, date, tier, { create = false, lock = false, client = pool } = {}) {
  const pz = await puzzleRow(date, tier, client);
  const today = bkkDate();
  if (!pz) throw E(404, date > today ? 'ด่านนี้ยังไม่เปิด' : 'ยังไม่มีด่านของวันนี้', 'NO_PUZZLE');
  let pr = (await client.query(`SELECT * FROM daily_crossword_progress WHERE user_id = $1 AND puzzle_id = $2${lock ? ' FOR UPDATE' : ''}`, [userId, pz.id])).rows[0];
  if (!pr) {
    if (date !== today) throw E(410, date < today ? 'ด่านนี้หมดเวลาแล้ว — เล่นด่านของวันนี้แทนได้' : 'ด่านนี้ยังไม่เปิด', 'CLOSED');
    if (!create) throw E(409, 'ยังไม่ได้เริ่มด่านนี้', 'NOT_STARTED');
    await client.query('INSERT INTO daily_crossword_progress (user_id, puzzle_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, pz.id]);
    pr = (await client.query(`SELECT * FROM daily_crossword_progress WHERE user_id = $1 AND puzzle_id = $2${lock ? ' FOR UPDATE' : ''}`, [userId, pz.id])).rows[0];
  }
  return { pz, pr };
}

async function expState(userId, date) {
  const r = (await pool.query('SELECT amount, created_at FROM exp_awards WHERE user_id = $1 AND award_key = $2', [userId, `dcw:${date}`])).rows[0];
  return r ? { claimed: true, claimedAmount: Number(r.amount) } : { claimed: false, claimedAmount: 0 };   // amount = รางวัล (CFG) ไม่ทับ
}

function view(pzRow, pr, extra = {}) {
  const pz = pzRow.puzzle; const date = ymd(pzRow.puzzle_date);
  const done = Boolean(pr.completed_at);
  const solved = new Set(pr.solved || []); const hints = pr.hints || {};
  const cellSet = new Map();
  pz.words.forEach((w) => wordCells(w).forEach((k) => { if (!cellSet.has(k)) cellSet.set(k, true); }));
  const locked = new Set(pr.revealed || []);
  pz.words.forEach((w) => { if (solved.has(w.idx)) wordCells(w).forEach((k) => locked.add(k)); });
  return {
    date, tier: pzRow.tier, label: TIERS[pzRow.tier].label, levelTh: TIERS[pzRow.tier].th, theme: pzRow.theme,
    rows: pz.rows, cols: pz.cols, today: bkkDate(), isToday: date === bkkDate(),
    cells: [...cellSet.keys()].map((k) => { const [r, c] = k.split(',').map(Number); return { r, c }; }),
    words: pz.words.map((w) => {
      const h = hints[w.idx] || {}; const open = done || solved.has(w.idx);
      return {
        idx: w.idx, num: w.num, dir: w.dir, row: w.row, col: w.col, len: w.len, th: w.th, pos: w.pos,
        solved: solved.has(w.idx), helped: Boolean(h.extra || (h.letters && h.letters.length)),
        ...(h.extra || done ? { en: w.en } : {}),
        ...(open ? { answer: w.answer, example: w.example, exampleTh: w.exampleTh || '' } : {}),
      };
    }),
    progress: {
      cells: pr.cells || {}, locked: [...locked], solved: [...solved], hints,
      checks: pr.checks, wrong: pr.wrong, completed: done, completedAt: pr.completed_at, startedAt: pr.started_at,
      filled: Object.keys(pr.cells || {}).filter((k) => cellSet.has(k) && /^[a-z]$/.test(pr.cells[k])).length, totalCells: cellSet.size,
    },
    exp: { amount: CFG.exp, gained: pr.exp_gained, ...extra.exp },
  };
}

/* ---------- API ---------- */
async function overview(userId) {
  await ready();
  const today = bkkDate();
  const tiers = [];
  for (const t of Object.keys(TIERS)) {
    const pz = await puzzleRow(today, t);
    if (!pz) { tiers.push({ tier: t, label: TIERS[t].label, levelTh: TIERS[t].th, available: false }); continue; }
    const pr = (await pool.query('SELECT * FROM daily_crossword_progress WHERE user_id = $1 AND puzzle_id = $2', [userId, pz.id])).rows[0];
    const cellsTotal = new Set(pz.puzzle.words.flatMap(wordCells)).size;
    tiers.push({
      tier: t, label: TIERS[t].label, levelTh: TIERS[t].th, available: true, theme: pz.theme, words: pz.puzzle.words.length,
      status: !pr ? 'new' : pr.completed_at ? 'done' : 'playing',
      solved: pr ? (pr.solved || []).length : 0,
      filled: pr ? Object.values(pr.cells || {}).filter((x) => /^[a-z]$/.test(x)).length : 0, cells: cellsTotal,
      helped: pr ? Object.values(pr.hints || {}).filter((h) => h.extra || (h.letters && h.letters.length)).length : 0,
    });
  }
  // ด่านของวันก่อนที่เริ่มไว้แต่ยังไม่จบ (เล่นข้ามเที่ยงคืน) — เล่นต่อได้
  const carry = (await pool.query(
    `SELECT p.puzzle_date, p.tier, p.theme FROM daily_crossword_progress g JOIN daily_crossword_puzzles p ON p.id = g.puzzle_id
      WHERE g.user_id = $1 AND g.completed_at IS NULL AND p.puzzle_date < $2::date AND p.puzzle_date >= $2::date - 1
      ORDER BY g.updated_at DESC LIMIT 2`, [userId, today])).rows.map((r) => ({ date: ymd(r.puzzle_date), tier: r.tier, theme: r.theme, label: TIERS[r.tier].label }));
  // ระดับที่เล่นล่าสุด → เปิดกลับมาในระดับเดิม
  const last = (await pool.query(
    `SELECT p.tier FROM daily_crossword_progress g JOIN daily_crossword_puzzles p ON p.id = g.puzzle_id WHERE g.user_id = $1 ORDER BY g.updated_at DESC LIMIT 1`, [userId])).rows[0];
  return { today, tiers, carry, lastTier: last ? last.tier : null, exp: { amount: CFG.exp, ...(await expState(userId, today)) } };
}

async function open(userId, date, tier) {
  await ready();
  const a = parseArgs(date, tier);
  const { pz, pr } = await progressFor(userId, a.date, a.tier, { create: true });
  return view(pz, pr, { exp: await expState(userId, a.date) });
}

/** บันทึกช่องที่กรอก (รวมกับของเดิม) · ช่องที่ล็อก (ตรวจถูก/เปิดด้วยตัวช่วย) แก้ไม่ได้ */
async function save(userId, date, tier, cells) {
  const a = parseArgs(date, tier);
  if (!cells || typeof cells !== 'object' || Array.isArray(cells) || Object.keys(cells).length > 200) throw E(400, 'ข้อมูลไม่ถูกต้อง', 'BAD_CELLS');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { pz, pr } = await progressFor(userId, a.date, a.tier, { lock: true, client });
    if (pr.completed_at) { await client.query('ROLLBACK'); return { ok: true, completed: true }; }
    const next = mergeCells(pz, pr, cells);
    await client.query('UPDATE daily_crossword_progress SET cells = $3, updated_at = NOW() WHERE user_id = $1 AND puzzle_id = $2', [userId, pz.id, JSON.stringify(next)]);
    await client.query('COMMIT');
    return { ok: true };
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
}
function mergeCells(pz, pr, incoming) {
  const valid = new Set(pz.puzzle.words.flatMap(wordCells));
  const locked = new Set(pr.revealed || []);
  pz.puzzle.words.forEach((w) => { if ((pr.solved || []).includes(w.idx)) wordCells(w).forEach((k) => locked.add(k)); });
  const next = { ...(pr.cells || {}) };
  for (const [k, v] of Object.entries(incoming || {})) {
    if (!valid.has(k) || locked.has(k)) continue;
    const ch = String(v || '').toLowerCase();
    if (ch === '') delete next[k];
    else if (/^[a-z]$/.test(ch)) next[k] = ch;
  }
  return next;
}

/** ตรวจคำปัจจุบัน: ไม่ครบ → บอกว่าขาดกี่ตัว · ผิด → กรอกใหม่ได้ทันที · ถูก → ล็อกคำ · ครบทุกคำ → จบด่าน + EXP (ครั้งเดียวต่อบัญชีต่อวัน) */
async function check(userId, date, tier, { idx, cells } = {}) {
  const a = parseArgs(date, tier);
  const i = Number(idx);
  const client = await pool.connect();
  let finished = false; let pzRow; let result;
  try {
    await client.query('BEGIN');
    const got = await progressFor(userId, a.date, a.tier, { lock: true, client });
    pzRow = got.pz; let pr = got.pr;
    const w = pzRow.puzzle.words.find((x) => x.idx === i);
    if (!w) throw E(400, 'ไม่พบข้อนี้', 'BAD_IDX');
    if (pr.completed_at) { await client.query('ROLLBACK'); return { result: 'done', view: view(pzRow, pr, { exp: await expState(userId, a.date) }) }; }
    const merged = cells ? mergeCells(pzRow, pr, cells) : (pr.cells || {});
    const keys = wordCells(w);
    const letters = keys.map((k) => merged[k] || '');
    const solved = new Set(pr.solved || []);
    if (solved.has(i)) { result = { result: 'correct', already: true }; }
    else {
      const missing = letters.filter((x) => !x).length;
      if (missing) result = { result: 'incomplete', missing };
      else if (letters.join('') !== w.answer) result = { result: 'wrong' };
      else { result = { result: 'correct' }; solved.add(i); }
    }
    const all = solved.size >= pzRow.puzzle.words.length;
    pr = (await client.query(
      `UPDATE daily_crossword_progress SET cells = $3, solved = $4, checks = checks + 1, wrong = wrong + $5, updated_at = NOW(),
              completed_at = CASE WHEN $6 AND completed_at IS NULL THEN NOW() ELSE completed_at END
        WHERE user_id = $1 AND puzzle_id = $2 RETURNING *`,
      [userId, pzRow.id, JSON.stringify(merged), JSON.stringify([...solved]), result.result === 'wrong' ? 1 : 0, all])).rows[0];
    finished = all && !got.pr.completed_at;
    await client.query('COMMIT');
    result.view = pr;
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
  let pr = result.view;
  if (finished) {
    // EXP ตามวันที่ของด่าน · key เดียวต่อวัน → อีกระดับ/กดซ้ำ/หลายแท็บไม่ได้ซ้ำ (exp_awards PRIMARY KEY)
    const g = await grantOnce(userId, `dcw:${a.date}`, CFG.exp, { reason: CFG.reason });
    if (g.gained > 0) pr = (await pool.query('UPDATE daily_crossword_progress SET exp_gained = $3 WHERE user_id = $1 AND puzzle_id = $2 RETURNING *', [userId, pzRow.id, g.gained])).rows[0];
    result.finished = true;
    result.exp = { gained: g.gained, levelInfo: g.levelInfo, leveledUp: g.leveledUp, already: Boolean(g.already) };
  }
  result.view = view(pzRow, pr, { exp: await expState(userId, a.date) });
  if (result.result === 'correct') {
    const w = pzRow.puzzle.words.find((x) => x.idx === i);
    result.word = { idx: i, answer: w.answer };
  }
  return result;
}

/** ตัวช่วย: extra = เปิดคำใบ้เสริม (นิยามอังกฤษ) · letter = เปิด 1 ตัวอักษรที่ยังไม่ถูก (ล็อกช่อง) — บันทึกว่าคำนี้ใช้ตัวช่วย */
async function hint(userId, date, tier, { idx, kind } = {}) {
  const a = parseArgs(date, tier);
  const i = Number(idx);
  if (!['extra', 'letter'].includes(kind)) throw E(400, 'ตัวช่วยไม่ถูกต้อง', 'BAD_KIND');
  const client = await pool.connect();
  let pzRow; let pr; let pos = null;
  try {
    await client.query('BEGIN');
    const got = await progressFor(userId, a.date, a.tier, { lock: true, client });
    pzRow = got.pz; pr = got.pr;
    const w = pzRow.puzzle.words.find((x) => x.idx === i);
    if (!w) throw E(400, 'ไม่พบข้อนี้', 'BAD_IDX');
    if (pr.completed_at) throw E(409, 'ด่านนี้จบแล้ว', 'DONE');
    if ((pr.solved || []).includes(i)) throw E(409, 'คำนี้ตรวจถูกแล้ว', 'SOLVED');
    const hints = { ...(pr.hints || {}) }; const h = { ...(hints[i] || {}) };
    const cells = { ...(pr.cells || {}) }; const revealed = new Set(pr.revealed || []);
    if (kind === 'extra') h.extra = true;
    else {
      const keys = wordCells(w);
      const wrongOrEmpty = keys.map((k, p) => ({ k, p })).filter(({ k, p }) => !revealed.has(k) && cells[k] !== w.answer[p]);
      if (!wrongOrEmpty.length) throw E(409, 'ตัวอักษรในคำนี้ถูกครบแล้ว กด "ตรวจคำ" ได้เลย', 'ALL_RIGHT');
      const empty = wrongOrEmpty.filter(({ k }) => !cells[k]);
      const pick = (empty.length ? empty : wrongOrEmpty)[crypto.randomInt((empty.length ? empty : wrongOrEmpty).length)];
      pos = pick.p; cells[pick.k] = w.answer[pick.p]; revealed.add(pick.k);
      h.letters = [...new Set([...(h.letters || []), pick.p])];
    }
    hints[i] = h;
    pr = (await client.query('UPDATE daily_crossword_progress SET hints = $3, cells = $4, revealed = $5, updated_at = NOW() WHERE user_id = $1 AND puzzle_id = $2 RETURNING *',
      [userId, pzRow.id, JSON.stringify(hints), JSON.stringify(cells), JSON.stringify([...revealed])])).rows[0];
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
  return { ok: true, kind, pos, view: view(pzRow, pr, { exp: await expState(userId, a.date) }) };
}

module.exports = {
  DailyError, CFG, TIERS, overview, open, save, check, hint, syncFiles, bkkDate, addDays,
  _setNow: (fn) => { nowFn = fn || (() => Date.now()); }, _resetSync: () => { synced = null; },
};
