/*
  v1.29.0 สร้างกระดาน Crossword จากคลังศัพท์ (vocab_senses: ความหมายไทย + นิยามอังกฤษแบบง่าย)
  - คำตอบเป็นคำเดียว a–z ยาว 3–10 ตัว · ไม่ซ้ำคำ · นิยามต้องไม่มีตัวคำตอบอยู่ (กันใบ้คำตอบ)
  - วางคำแบบ greedy: คำแรกกลางกระดาน → คำต่อไปต้องตัดกับคำที่วางแล้วอย่างน้อย 1 ช่อง · ห้ามชิดกันผิดกติกา crossword
  - ได้ 8–12 คำ · กระดาน 13×13 แล้วตัดขอบว่างออก · ลำดับเลขแบบ crossword มาตรฐาน (ซ้าย→ขวา บน→ล่าง)
  - ใช้ seed → สร้างซ้ำได้ (ทดสอบ/ตรวจย้อนหลัง)
*/
const N = 13;
const MIN_WORDS = 8;
const MAX_WORDS = 12;

function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function shuffle(arr, r) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/** คัดคำที่ใช้เป็นคำตอบได้ */
function eligible(rows) {
  const seen = new Set(); const out = [];
  for (const r of rows) {
    const w = String(r.word || '').trim().toLowerCase();
    if (!/^[a-z]{3,10}$/.test(w) || seen.has(w)) continue;
    const th = String(r.th || '').trim(); const en = String(r.en || '').trim();
    if (!th || !en || en.length < 8) continue;
    const stem = w.slice(0, Math.max(3, w.length - 2));
    if (new RegExp(`\\b${stem}`, 'i').test(en) || th.toLowerCase().includes(w)) continue;   // นิยามใบ้คำตอบ
    seen.add(w); out.push({ word: w, th: th.slice(0, 120), en: en.slice(0, 160), pos: r.pos || '' });
  }
  return out;
}

function canPlace(g, w, r0, c0, dir) {
  const dr = dir === 'down' ? 1 : 0; const dc = dir === 'across' ? 1 : 0;
  const er = r0 + dr * (w.length - 1); const ec = c0 + dc * (w.length - 1);
  if (r0 < 0 || c0 < 0 || er >= N || ec >= N) return -1;
  const before = [r0 - dr, c0 - dc]; const after = [er + dr, ec + dc];
  for (const [r, c] of [before, after]) if (r >= 0 && c >= 0 && r < N && c < N && g[r][c]) return -1;
  let cross = 0;
  for (let i = 0; i < w.length; i += 1) {
    const r = r0 + dr * i; const c = c0 + dc * i; const cell = g[r][c];
    if (cell) { if (cell !== w[i] || (g.dirs && [dir, 'both'].includes(g.dirs.get(`${r},${c}`)))) return -1; cross += 1; continue; }   // v1.29.0 ห้ามทับคำแนวเดียวกัน (คำสั้นซ้อนในคำยาว)
    // ช่องใหม่: ด้านข้างต้องว่าง (ไม่เกิดคำสองตัวอักษรที่ไม่ตั้งใจ)
    const s1 = [r + dc, c + dr]; const s2 = [r - dc, c - dr];
    for (const [sr, sc] of [s1, s2]) if (sr >= 0 && sc >= 0 && sr < N && sc < N && g[sr][sc]) return -1;
  }
  return cross;
}
function put(g, w, r0, c0, dir) {
  const dr = dir === 'down' ? 1 : 0; const dc = dir === 'across' ? 1 : 0;
  if (!g.dirs) g.dirs = new Map();
  for (let i = 0; i < w.length; i += 1) {
    const r = r0 + dr * i; const c = c0 + dc * i; g[r][c] = w[i];
    const k = `${r},${c}`; g.dirs.set(k, g.dirs.has(k) && g.dirs.get(k) !== dir ? 'both' : dir);
  }
}

function build(pool, seed, max = MAX_WORDS, maxLen = 9) {
  const r = rng(seed);
  // คำแรกยาว 7–9 ตัว (เป็นแกน) · คำอื่นคละความยาว 3–9 (เดิมเรียงยาวก่อน → ได้แต่คำ 9–10 ตัว เล่นยากบนมือถือ)
  const mixed = shuffle(pool.filter((x) => x.word.length <= maxLen), r);
  const head = mixed.find((x) => x.word.length >= Math.min(7, maxLen - 1)) || mixed[0];
  const order = [head, ...mixed.filter((x) => x !== head).slice(0, 80)];
  const g = Array.from({ length: N }, () => Array(N).fill(''));
  const placed = [];
  const first = order[0];
  const fr = Math.floor(N / 2); const fc = Math.floor((N - first.word.length) / 2);
  put(g, first.word, fr, fc, 'across'); placed.push({ ...first, row: fr, col: fc, dir: 'across' });
  for (const cand of order.slice(1)) {
    if (placed.length >= max) break;
    const w = cand.word; let best = null;
    for (const p of placed) {
      for (let i = 0; i < p.word.length; i += 1) {
        for (let j = 0; j < w.length; j += 1) {
          if (p.word[i] !== w[j]) continue;
          const dir = p.dir === 'across' ? 'down' : 'across';
          const r0 = p.dir === 'across' ? p.row - j : p.row + i;
          const c0 = p.dir === 'across' ? p.col + i : p.col - j;
          const cross = canPlace(g, w, r0, c0, dir);
          if (cross > 0) { const score = cross * 10 + r() * 5; if (!best || score > best.score) best = { r0, c0, dir, score }; }
        }
      }
    }
    if (best) { put(g, w, best.r0, best.c0, best.dir); placed.push({ ...cand, row: best.r0, col: best.c0, dir: best.dir }); }
  }
  return placed;
}

/** สร้างกระดานจากคลังคำ (rows: { word, th, en, pos, ...ข้อมูลเสริม })
    opts (v1.29.0 Daily): min/max คำ · target = หยุดเมื่อได้เท่านี้ · maxLen · minPool · tries · keep = ฟิลด์เสริมที่เก็บต่อในแต่ละคำ */
function generate(rows, seed, opts = {}) {
  const o = { min: MIN_WORDS, max: MAX_WORDS, target: 10, maxLen: 9, minPool: 20, tries: 30, keep: [], ...opts };
  const pool = opts.prefiltered ? rows : eligible(rows);
  if (pool.length < o.minPool) throw new Error('คลังคำไม่พอสร้างกระดาน');
  let words = null;
  for (let t = 0; t < o.tries; t += 1) {
    const w = build(pool, (seed + t * 7919) >>> 0, o.max, o.maxLen);
    if (!words || w.length > words.length || (w.length === words.length && area(w) < area(words))) words = w;
    if (words.length >= o.target && t >= (o.compactTries || 0)) break;
  }
  if (words.length < o.min) throw new Error('สร้างกระดานไม่สำเร็จ');
  // ตัดขอบว่าง
  const minR = Math.min(...words.map((w) => w.row)); const minC = Math.min(...words.map((w) => w.col));
  const maxR = Math.max(...words.map((w) => w.row + (w.dir === 'down' ? w.word.length - 1 : 0)));
  const maxC = Math.max(...words.map((w) => w.col + (w.dir === 'across' ? w.word.length - 1 : 0)));
  words = words.map((w) => ({ ...w, row: w.row - minR, col: w.col - minC }));
  const rows2 = maxR - minR + 1; const cols = maxC - minC + 1;
  // เลขข้อแบบ crossword: เรียงตามช่องเริ่ม (แถว แล้วคอลัมน์) · ช่องเดียวกันใช้เลขเดียว
  const starts = [...new Set(words.map((w) => `${w.row},${w.col}`))]
    .map((k) => k.split(',').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const numOf = new Map(starts.map(([rr, cc], i) => [`${rr},${cc}`, i + 1]));
  words = words.map((w) => ({ ...w, num: numOf.get(`${w.row},${w.col}`) }))
    .sort((a, b) => (a.dir === b.dir ? a.num - b.num : a.dir === 'across' ? -1 : 1))
    .map((w, idx) => {
      const x = { idx, num: w.num, dir: w.dir, row: w.row, col: w.col, len: w.word.length, answer: w.word, th: w.th, en: w.en, pos: w.pos };
      for (const k of o.keep) if (w[k] !== undefined) x[k] = w[k];
      return x;
    });
  return { rows: rows2, cols, words };
}

function area(ws) {
  const rs = ws.flatMap((w) => [w.row, w.row + (w.dir === 'down' ? w.word.length - 1 : 0)]);
  const cs = ws.flatMap((w) => [w.col, w.col + (w.dir === 'across' ? w.word.length - 1 : 0)]);
  return (Math.max(...rs) - Math.min(...rs) + 1) * (Math.max(...cs) - Math.min(...cs) + 1);
}

/** ช่องตัวอักษรทั้งหมด + ตรวจว่าตัวอักษรที่ตัดกันตรงกัน */
function cellsOf(puzzle) {
  const m = new Map();
  for (const w of puzzle.words) {
    for (let i = 0; i < w.len; i += 1) {
      const r = w.row + (w.dir === 'down' ? i : 0); const c = w.col + (w.dir === 'across' ? i : 0);
      const k = `${r},${c}`; const ch = w.answer[i];
      if (m.has(k) && m.get(k).ch !== ch) throw new Error(`ตัวอักษรไม่ตรงที่ ${k}`);
      const cur = m.get(k) || { r, c, ch, words: [] }; cur.words.push({ idx: w.idx, pos: i }); m.set(k, cur);
    }
  }
  return m;
}

/** v1.29.0 ตรวจกระดาน (ใช้ทั้งตอนสร้างด่านประจำวัน · ตอนโหลดเข้าฐานข้อมูล · ชุดทดสอบ) → รายการปัญหา ([] = ผ่าน)
    - คำตอบ a–z คำเดียว · ไม่ซ้ำ · ความยาวตรง · อยู่ในกระดาน · ตัวอักษรจุดตัดตรงกัน
    - ทุกคำเชื่อมเป็นผังเดียว · ไม่มีช่องติดกันที่ไม่ได้อยู่ในคำเดียวกัน (คำบังเอิญ) · ไม่มีคำต่อท้าย/นำหน้าคำอื่นในแนวเดียวกัน
    - เลขข้อเรียงแบบ crossword · คำใบ้ครบ (opts.require = ฟิลด์ที่ต้องมี) */
function validate(pz, opts = {}) {
  const errs = []; const o = { min: MIN_WORDS, max: MAX_WORDS, require: ['th', 'en'], ...opts };
  const ws = (pz && pz.words) || [];
  if (ws.length < o.min || ws.length > o.max) errs.push(`จำนวนคำ ${ws.length} (ต้อง ${o.min}–${o.max})`);
  const seen = new Set();
  ws.forEach((w, i) => {
    if (w.idx !== i) errs.push(`idx ไม่เรียง (${w.answer})`);
    if (!/^[a-z]{3,10}$/.test(w.answer || '')) errs.push(`คำตอบต้องเป็น a–z คำเดียว: ${w.answer}`);
    if (w.len !== String(w.answer || '').length) errs.push(`len ไม่ตรง: ${w.answer}`);
    if (seen.has(w.answer)) errs.push(`คำซ้ำ: ${w.answer}`); seen.add(w.answer);
    if (!['across', 'down'].includes(w.dir)) errs.push(`ทิศไม่ถูก: ${w.answer}`);
    const endR = w.row + (w.dir === 'down' ? w.len - 1 : 0); const endC = w.col + (w.dir === 'across' ? w.len - 1 : 0);
    if (w.row < 0 || w.col < 0 || endR >= pz.rows || endC >= pz.cols) errs.push(`อยู่นอกกระดาน: ${w.answer}`);
    for (const k of o.require) if (!String(w[k] || '').trim()) errs.push(`ขาด ${k}: ${w.answer}`);
  });
  let cells;
  try { cells = cellsOf(pz); } catch (e) { errs.push(e.message); return errs; }
  // เชื่อมเป็นผังเดียว (BFS ผ่านช่องที่ใช้ร่วมกัน)
  if (ws.length) {
    const adj = new Map(ws.map((w) => [w.idx, new Set()]));
    for (const c of cells.values()) for (const a of c.words) for (const b of c.words) if (a.idx !== b.idx) adj.get(a.idx).add(b.idx);
    const vis = new Set([ws[0].idx]); const q = [ws[0].idx];
    while (q.length) { const x = q.shift(); for (const y of adj.get(x)) if (!vis.has(y)) { vis.add(y); q.push(y); } }
    if (vis.size !== ws.length) errs.push(`ผังไม่เชื่อมกัน (${vis.size}/${ws.length} คำ)`);
    for (const c of cells.values()) {
      const dirs = c.words.map((x) => ws[x.idx].dir);
      if (new Set(dirs).size !== dirs.length) errs.push(`สองคำแนวเดียวกันทับช่อง ${c.r},${c.c}`);
    }
  }
  // ช่องติดกันต้องอยู่ในคำเดียวกันในแนวนั้น
  for (const c of cells.values()) {
    for (const [dr, dc, dir] of [[0, 1, 'across'], [1, 0, 'down']]) {
      const n = cells.get(`${c.r + dr},${c.c + dc}`);
      if (!n) continue;
      const shared = ws.some((w) => w.dir === dir && c.words.some((x) => x.idx === w.idx) && n.words.some((x) => x.idx === w.idx));
      if (!shared) errs.push(`ช่อง ${c.r},${c.c} ติดกับ ${n.r},${n.c} โดยไม่อยู่ในคำ ${dir} เดียวกัน (เกิดคำบังเอิญ)`);
    }
  }
  // คำใบ้ไทยห้ามซ้ำกันในกระดานเดียว (เช่น honest/loyal = "ซื่อสัตย์" ทั้งคู่ → ตอบสลับกันได้)
  if (o.uniqueClue) {
    const seenTh = new Map();
    for (const w of ws) {
      for (const t of String(w.th || '').split(/[,/()（）;]+/).map((x) => x.trim()).filter(Boolean)) {
        if (seenTh.has(t) && seenTh.get(t) !== w.answer) errs.push(`คำใบ้ซ้ำ "${t}": ${seenTh.get(t)} / ${w.answer}`);
        seenTh.set(t, w.answer);
      }
    }
  }
  // เลขข้อ
  const starts = [...new Map(ws.map((w) => [`${w.row},${w.col}`, w])).values()].sort((a, b) => a.row - b.row || a.col - b.col);
  starts.forEach((w, i) => { if (ws.filter((x) => x.row === w.row && x.col === w.col).some((x) => x.num !== i + 1)) errs.push(`เลขข้อไม่ถูก: ${w.answer}`); });
  return [...new Set(errs)];
}

module.exports = { generate, eligible, cellsOf, validate, N, MIN_WORDS, MAX_WORDS };
