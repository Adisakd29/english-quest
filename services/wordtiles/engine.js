/*
  v1.39.0 Word Tiles — กติกาและการคิดคะแนน (ฟังก์ชันล้วน ไม่แตะฐานข้อมูล · ใช้ร่วมกันทั้งผู้เล่นและบอท)
  เกมเรียงคำบนกระดาน 11×11 แบบผลัดกันเล่น — กติกา/ค่าตัวอักษร/ตำแหน่งช่องพิเศษ ออกแบบเองทั้งหมด (ไม่ใช้ของเกมการค้าใด)
  - ถุงตัวอักษร 80 ตัว (ตัวอักษร 78 + ตัวว่าง 2 ตัว = แทนอักษรใดก็ได้ ได้ 0 คะแนน) · ในมือคนละ 7 ตัว
  - วางตัวอักษรเป็นแถวเดียว (แนวนอนหรือแนวตั้ง) ติดกันโดยอาจคร่อมตัวที่อยู่บนกระดาน · ตาแรกต้องทับช่องกลาง (★) อย่างน้อย 2 ตัว
    ตาต่อไปต้องต่อกับตัวที่มีอยู่ · ทุกคำที่เกิดขึ้น (คำหลัก + คำขวาง) ต้องอยู่ในคลังคำ (data/wordtiles/words.txt)
  - คะแนน: ผลรวมค่าตัวอักษร × ช่องพิเศษ (เฉพาะตัวที่เพิ่งวาง): DL ตัวอักษร ×2 · TL ×3 · DW ทั้งคำ ×2 · TW ×3 · ช่องกลาง = DW
    ใช้ครบ 7 ตัวในตาเดียว โบนัส +30
  - จบเกม: ถุงหมดและมีคนวางหมดมือ (ได้ค่าตัวอักษรที่เหลือในมืออีกฝ่าย · อีกฝ่ายถูกหักเท่านั้น) · หรือไม่มีใครได้คะแนน 6 ตาติดกัน (ทุกคนถูกหักค่าตัวในมือ)
*/
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const SIZE = 11;
const CENTER = 5;
const RACK = 7;
const BINGO = 30;
const BLANK = '?';
const SCORELESS_END = 6;
// จำนวน/ค่า ตัวอักษร — ออกแบบจากความถี่ตัวอักษรในคำที่พบบ่อยของคลังคำ (ระดับ ≤ 35) แล้วปรับให้เล่นสนุก (สระราว 40%)
const LETTERS = {
  e: [9, 1], a: [7, 1], i: [6, 1], o: [6, 1], u: [3, 2],
  s: [4, 1], r: [5, 1], n: [4, 1], t: [5, 1], l: [4, 1],
  d: [3, 2], g: [2, 2], c: [2, 3], m: [2, 3], p: [2, 3], h: [2, 3], b: [2, 3],
  f: [1, 4], y: [2, 4], w: [1, 4], v: [1, 5], k: [1, 5], x: [1, 8], j: [1, 8], z: [1, 9], q: [1, 9],
};
const BLANKS = 2;
const VALUE = Object.fromEntries(Object.entries(LETTERS).map(([l, [, v]]) => [l, v]));
const valueOf = (t) => (!t || t === BLANK ? 0 : VALUE[t] || 0);

/* ---------- ช่องพิเศษ (สมมาตร 8 ทิศ · ออกแบบเอง) ---------- */
const PREMIUM = new Map();
function sym(r, c, kind) {
  const m = SIZE - 1;
  for (const [a, b] of [[r, c], [c, r], [m - r, c], [c, m - r], [r, m - c], [m - c, r], [m - r, m - c], [m - c, m - r]]) PREMIUM.set(a * SIZE + b, kind);
}
sym(0, 2, 'TW');
sym(1, 1, 'DW'); sym(3, 3, 'DW');
sym(1, 5, 'TL');
sym(0, 0, 'DL'); sym(2, 4, 'DL'); sym(4, 4, 'DL');
PREMIUM.set(CENTER * SIZE + CENTER, 'DW');
const premium = (r, c) => PREMIUM.get(r * SIZE + c) || null;

/* ---------- คลังคำ ---------- */
let DICT = null;   // Map คำ → ระดับ (10 = พบบ่อยที่สุด … 60)
function dict() {
  if (DICT) return DICT;
  DICT = new Map();
  const txt = fs.readFileSync(path.join(__dirname, '..', '..', 'data', 'wordtiles', 'words.txt'), 'utf8');
  for (const line of txt.split('\n')) {
    const tab = line.indexOf('\t');
    if (tab > 0) DICT.set(line.slice(0, tab), Number(line.slice(tab + 1)));
  }
  return DICT;
}
const isWord = (w) => dict().has(String(w).toLowerCase());

class EngineError extends Error {
  constructor(message, code, extra = {}) { super(message); this.code = code; Object.assign(this, extra); }
}

/* ---------- ถุง / กระดาน ---------- */
function newBag(rand = Math.random) {
  const bag = [];
  for (const [l, [n]] of Object.entries(LETTERS)) for (let i = 0; i < n; i += 1) bag.push(l);
  for (let i = 0; i < BLANKS; i += 1) bag.push(BLANK);
  for (let i = bag.length - 1; i > 0; i -= 1) { const j = Math.floor(rand() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
  return bag;
}
const emptyBoard = () => new Array(SIZE * SIZE).fill(null);
const at = (board, r, c) => (r < 0 || c < 0 || r >= SIZE || c >= SIZE ? null : board[r * SIZE + c]);
const isEmptyBoard = (board) => board.every((x) => !x);

/** ตรวจรูปแบบตัวที่วาง: [{ r, c, l, b }] → ปกติแล้ว (ตัวพิมพ์เล็ก) */
function normPlacements(raw) {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > RACK) throw new EngineError('วางตัวอักษร 1–7 ตัว', 'BAD_TILES');
  const seen = new Set();
  return raw.map((p) => {
    const r = Number(p && p.r); const c = Number(p && p.c);
    const l = String((p && p.l) || '').toLowerCase();
    if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || c < 0 || r >= SIZE || c >= SIZE) throw new EngineError('ตำแหน่งอยู่นอกกระดาน', 'BAD_POS');
    if (!/^[a-z]$/.test(l)) throw new EngineError('ตัวอักษรต้องเป็น A–Z', 'BAD_LETTER');
    const k = r * SIZE + c;
    if (seen.has(k)) throw new EngineError('วางซ้ำช่องเดิม', 'DUP_POS');
    seen.add(k);
    return { r, c, l, b: Boolean(p.b) };
  });
}

/** ตรวจว่าตัวในมือพอสำหรับตัวที่วาง → มือที่เหลือ */
function useRack(rack, placements) {
  const left = [...rack];
  for (const p of placements) {
    const need = p.b ? BLANK : p.l;
    const i = left.indexOf(need);
    if (i < 0) throw new EngineError(p.b ? 'ไม่มีตัวว่างในมือ' : `ไม่มีตัว ${p.l.toUpperCase()} ในมือ`, 'NOT_IN_RACK');
    left.splice(i, 1);
  }
  return left;
}

/** คำที่เกิดจากการวาง + คะแนน (ไม่ตรวจคลังคำ) — โยน EngineError เมื่อวางผิดกติกา */
function formWords(board, placements) {
  const placed = new Map(placements.map((p) => [p.r * SIZE + p.c, p]));
  for (const p of placements) if (at(board, p.r, p.c)) throw new EngineError('ช่องนี้มีตัวอักษรแล้ว', 'OCCUPIED');
  const rows = new Set(placements.map((p) => p.r)); const cols = new Set(placements.map((p) => p.c));
  if (rows.size > 1 && cols.size > 1) throw new EngineError('ต้องวางเป็นแถวเดียว (แนวนอนหรือแนวตั้ง)', 'NOT_LINE');
  const first = isEmptyBoard(board);
  if (first) {
    if (placements.length < 2) throw new EngineError('ตาแรกต้องวางอย่างน้อย 2 ตัว', 'FIRST_SHORT');
    if (!placed.has(CENTER * SIZE + CENTER)) throw new EngineError('ตาแรกต้องวางทับช่องกลาง ★', 'FIRST_CENTER');
  }
  const get = (r, c) => { const p = placed.get(r * SIZE + c); if (p) return { l: p.l, b: p.b, fresh: true }; const t = at(board, r, c); return t ? { l: t.l, b: t.b, fresh: false } : null; };
  // ทิศหลัก: แถวเดียวกันหลายตัว = แนวนอน · หลายแถว = แนวตั้ง · ตัวเดียว = แนวนอน (คำขวางนับแนวตั้ง)
  const across = placements.length > 1 ? rows.size === 1 : true;
  const [dr, dc] = across ? [0, 1] : [1, 0];
  // ต้องติดกัน (ช่องว่างระหว่างตัวแรกถึงตัวสุดท้ายต้องมีตัวบนกระดานเติม)
  const line = placements.map((p) => (across ? p.c : p.r));
  const lo = Math.min(...line); const hi = Math.max(...line); const fixed = across ? placements[0].r : placements[0].c;
  for (let k = lo; k <= hi; k += 1) {
    const r = across ? fixed : k; const c = across ? k : fixed;
    if (!get(r, c)) throw new EngineError('ตัวอักษรต้องติดกันเป็นคำเดียว (ห้ามเว้นช่อง)', 'GAP');
  }
  function wordAt(r0, c0, ddr, ddc) {
    let r = r0; let c = c0;
    while (get(r - ddr, c - ddc)) { r -= ddr; c -= ddc; }
    const cells = [];
    while (get(r, c)) { cells.push({ r, c, ...get(r, c) }); r += ddr; c += ddc; }
    return cells;
  }
  const words = [];
  const main = wordAt(placements[0].r, placements[0].c, dr, dc);
  if (main.length >= 2) words.push(main);
  for (const p of placements) {
    const cross = wordAt(p.r, p.c, dc, dr);
    if (cross.length >= 2) words.push(cross);
  }
  if (!words.length) throw new EngineError('ต้องเป็นคำอย่างน้อย 2 ตัวอักษร', 'TOO_SHORT');
  if (!first) {
    const touches = words.some((w) => w.some((x) => !x.fresh));
    if (!touches) throw new EngineError('ต้องต่อกับตัวอักษรที่อยู่บนกระดาน', 'NOT_CONNECTED');
  }
  let total = 0;
  const out = words.map((cells) => {
    let sum = 0; let mult = 1;
    for (const x of cells) {
      let v = x.b ? 0 : valueOf(x.l);
      if (x.fresh) {
        const pm = premium(x.r, x.c);
        if (pm === 'DL') v *= 2; else if (pm === 'TL') v *= 3; else if (pm === 'DW') mult *= 2; else if (pm === 'TW') mult *= 3;
      }
      sum += v;
    }
    const score = sum * mult; total += score;
    return { word: cells.map((x) => x.l).join(''), score, cells: cells.map((x) => ({ r: x.r, c: x.c })), dir: cells.length > 1 && cells[0].r === cells[1].r ? 'across' : 'down' };
  });
  const bingo = placements.length === RACK;
  if (bingo) total += BINGO;
  return { words: out, score: total, bingo };
}

/** ตรวจการวางครบทุกข้อ (กติกา + คลังคำ) — ok: { words, score, bingo } · ไม่ ok: โยน EngineError (code BAD_WORD มี invalid[]) */
function evaluate(board, rawPlacements, { isValid = isWord } = {}) {
  const placements = normPlacements(rawPlacements);
  const r = formWords(board, placements);
  const invalid = r.words.filter((w) => !isValid(w.word)).map((w) => w.word);
  if (invalid.length) throw new EngineError(`ไม่มีคำนี้ในคลังคำ: ${invalid.map((w) => w.toUpperCase()).join(', ')}`, 'BAD_WORD', { invalid });
  return { ...r, placements };
}

function place(board, placements) {
  const b = [...board];
  for (const p of placements) b[p.r * SIZE + p.c] = { l: p.l, b: Boolean(p.b) };
  return b;
}
function draw(bag, rack) {
  const r = [...rack]; const g = [...bag];
  while (r.length < RACK && g.length) r.push(g.pop());
  return { rack: r, bag: g };
}
const rackValue = (rack) => rack.reduce((s, t) => s + valueOf(t), 0);

module.exports = {
  SIZE, CENTER, RACK, BINGO, BLANK, BLANKS, SCORELESS_END, LETTERS, VALUE, PREMIUM, premium, valueOf,
  dict, isWord, EngineError, newBag, emptyBoard, at, isEmptyBoard, normPlacements, useRack, formWords, evaluate, place, draw, rackValue,
};
