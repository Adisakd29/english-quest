/*
  v1.39.0 Word Tiles — บอท (หาท่าที่วางได้ทั้งหมดด้วยวิธี anchor + cross-check บน trie แล้วเลือกตามระดับ)
  - คลังคำของบอทจำกัดตามระดับ: ง่าย = คำพบบ่อยมาก (ระดับ ≤ 20 · ยาวไม่เกิน 6) · ปกติ = ระดับ ≤ 35 · ยาก = ทั้งคลัง (≤ 60)
  - เลือกท่า: ง่าย = สุ่มจากท่าคะแนนช่วงล่าง–กลาง · ปกติ = สุ่มจากกลุ่มบน 40% · ยาก = คะแนนสูงสุด (หักโทษถ้าเก็บ Q/ตัวซ้ำไว้ในมือ)
  - ใช้ตัวว่างได้ไม่เกิน 1 ตัวต่อตา · จำกัดเวลาค้นหา 1.5 วินาที (มือที่มีตัวว่าง 2 ตัวมีท่าเป็นแสนแบบ)
  - ไม่มีท่า → แลกตัว (ถ้าถุงมี ≥ 7) หรือผ่าน
  ทุกท่าที่เลือกผ่าน engine.evaluate อีกครั้ง (กติกาเดียวกับผู้เล่น)
*/
'use strict';
const E = require('./engine');

const LEVELS = {
  easy: { maxLevel: 20, maxLen: 6, th: 'ง่าย', name: 'Pip' },
  normal: { maxLevel: 35, maxLen: 9, th: 'ปกติ', name: 'Lexi' },
  hard: { maxLevel: 60, maxLen: 11, th: 'ยาก', name: 'Atlas' },
};
const A = 'abcdefghijklmnopqrstuvwxyz';
const ALL = (1 << 26) - 1;

/* ---------- trie (โหนดละ: ลูก Map · m = ระดับต่ำสุดของคำในกิ่ง · w = ระดับของคำที่จบที่โหนดนี้ หรือ 0) ---------- */
let ROOT = null;
function trie() {
  if (ROOT) return ROOT;
  ROOT = { k: new Map(), m: 99, w: 0 };
  for (const [word, lv] of E.dict()) {
    let n = ROOT; if (lv < n.m) n.m = lv;
    for (const ch of word) {
      let x = n.k.get(ch);
      if (!x) { x = { k: new Map(), m: 99, w: 0 }; n.k.set(ch, x); }
      n = x; if (lv < n.m) n.m = lv;
    }
    n.w = lv;
  }
  return ROOT;
}
function lookup(word, maxLevel) {
  let n = trie();
  for (const ch of word) { n = n.k.get(ch); if (!n || n.m > maxLevel) return 0; }
  return n.w && n.w <= maxLevel ? n.w : 0;
}

/** ท่าที่เป็นไปได้ทั้งหมด → [{ placements, words, score, bingo }] (เรียงคะแนนมาก → น้อย) */
function generate(board, rack, { maxLevel = 60, maxLen = 11, limit = 20000, maxBlanks = 1, budgetMs = 1500 } = {}) {
  const deadline = Date.now() + budgetMs; let stop = false;   // กันเซิร์ฟเวอร์ค้าง: หมดเวลา = ใช้ท่าที่หาได้แล้ว
  const root = trie();
  const S = E.SIZE;
  const out = []; const seen = new Set();
  const valid = (w) => w.length <= maxLen && lookup(w, maxLevel) > 0;
  const crossValid = (w) => lookup(w, maxLevel) > 0;
  const empty = E.isEmptyBoard(board);
  for (const across of empty ? [true] : [true, false]) {
    // มุมมองแถว: cell(i, j) — i = แถว (หรือคอลัมน์เมื่อแนวตั้ง) · j = ตำแหน่งตามแนว
    const cell = (i, j) => (across ? E.at(board, i, j) : E.at(board, j, i));
    const toRC = (i, j) => (across ? { r: i, c: j } : { r: j, c: i });
    for (let i = 0; i < S; i += 1) {
      // cross-check: ตัวอักษรที่วางที่ (i, j) แล้วคำตั้งฉากยังเป็นคำ
      const cross = new Array(S).fill(ALL); const anchor = new Array(S).fill(false);
      for (let j = 0; j < S; j += 1) {
        if (cell(i, j)) continue;
        let up = ''; for (let k = i - 1; k >= 0 && cell(k, j); k -= 1) up = cell(k, j).l + up;
        let dn = ''; for (let k = i + 1; k < S && cell(k, j); k += 1) dn += cell(k, j).l;
        if (up || dn) {
          let mask = 0;
          for (let a = 0; a < 26; a += 1) if (crossValid(up + A[a] + dn)) mask |= 1 << a;
          cross[j] = mask;
        }
        anchor[j] = empty ? (i === E.CENTER && j === E.CENTER)
          : Boolean(up || dn || (j > 0 && cell(i, j - 1)) || (j < S - 1 && cell(i, j + 1)));
      }
      const record = (tiles) => {
        const key = tiles.map((t) => `${t.r},${t.c},${t.l},${t.b ? 1 : 0}`).sort().join('|');
        if (seen.has(key)) return;
        if (out.length >= limit || Date.now() > deadline) { stop = true; return; }
        seen.add(key);
        try {
          const ev = E.evaluate(board, tiles, { isValid: (w) => (w.length > 1 && lookup(w, maxLevel) > 0) });
          out.push({ placements: ev.placements, words: ev.words, score: ev.score, bingo: ev.bingo });
        } catch (_) { /* ไม่ผ่านกติกา (เช่น คำขวางเกินระดับ) */ }
      };
      const extend = (word, node, j, rackLeft, tiles, anchored) => {
        if (stop) return;
        if (j >= S || !cell(i, j)) {
          if (anchored && tiles.length && node.w && node.w <= maxLevel && word.length >= 2 && valid(word)) record(tiles);
        }
        if (j >= S) return;
        const fixed = cell(i, j);
        if (fixed) {
          const nx = node.k.get(fixed.l);
          if (nx && nx.m <= maxLevel) extend(word + fixed.l, nx, j + 1, rackLeft, tiles, anchored);
          return;
        }
        if (!rackLeft.length || word.length >= maxLen) return;
        const tried = new Set();
        for (let x = 0; x < rackLeft.length; x += 1) {
          const t = rackLeft[x];
          if (tried.has(t)) continue; tried.add(t);
          const rest = rackLeft.slice(0, x).concat(rackLeft.slice(x + 1));
          if (t === E.BLANK && tiles.filter((y) => y.b).length >= maxBlanks) continue;
          const letters = t === E.BLANK ? A : t;
          for (const l of letters) {
            if (!(cross[j] & (1 << (l.charCodeAt(0) - 97)))) continue;
            const nx = node.k.get(l);
            if (!nx || nx.m > maxLevel) continue;
            extend(word + l, nx, j + 1, rest, tiles.concat([{ ...toRC(i, j), l, b: t === E.BLANK }]), anchored || anchor[j]);
          }
        }
      };
      for (let j = 0; j < S; j += 1) {
        if (!anchor[j]) continue;
        if (j > 0 && cell(i, j - 1)) {
          // มีตัวอยู่ทางซ้าย: คำต้องเริ่มที่ตัวซ้ายสุดของกลุ่มนั้น
          let s = j - 1; while (s > 0 && cell(i, s - 1)) s -= 1;
          let node = root; let pre = '';
          for (let k = s; k < j && node; k += 1) { pre += cell(i, k).l; node = node.k.get(cell(i, k).l); }
          if (node && node.m <= maxLevel) extend(pre, node, j, rack, [], false);
          continue;
        }
        // ส่วนซ้าย (ช่องว่างที่ไม่ใช่ anchor ทางซ้าย) แล้วต่อขวาผ่าน anchor
        let room = 0; for (let k = j - 1; k >= 0 && !cell(i, k) && !anchor[k]; k -= 1) room += 1;
        for (let len = 0; len <= Math.min(room, E.RACK - 1, maxLen - 1); len += 1) {
          const start = j - len;
          const left = (k, word, node, rackLeft, tiles) => {
            if (stop) return;
            if (k === j) { extend(word, node, j, rackLeft, tiles, false); return; }
            const tried = new Set();
            for (let x = 0; x < rackLeft.length; x += 1) {
              const t = rackLeft[x];
              if (tried.has(t)) continue; tried.add(t);
              if (t === E.BLANK && tiles.filter((y) => y.b).length >= maxBlanks) continue;
              const rest = rackLeft.slice(0, x).concat(rackLeft.slice(x + 1));
              for (const l of t === E.BLANK ? A : t) {
                const nx = node.k.get(l);
                if (!nx || nx.m > maxLevel) continue;
                left(k + 1, word + l, nx, rest, tiles.concat([{ ...toRC(i, k), l, b: t === E.BLANK }]));
              }
            }
          };
          left(start, '', root, rack, []);
        }
      }
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

/** โทษของตัวที่เหลือในมือ (สำหรับระดับยาก) */
function leavePenalty(rack, placements) {
  const left = [...rack];
  for (const p of placements) { const i = left.indexOf(p.b ? E.BLANK : p.l); if (i >= 0) left.splice(i, 1); }
  let pen = 0;
  if (left.includes('q') && !left.includes('u')) pen += 8;
  const cnt = {}; for (const t of left) cnt[t] = (cnt[t] || 0) + 1;
  for (const n of Object.values(cnt)) if (n > 1) pen += (n - 1) * 3;
  const vow = left.filter((t) => 'aeiou'.includes(t)).length;
  if (left.length >= 3 && (vow === 0 || vow === left.length)) pen += 5;
  if (left.includes(E.BLANK)) pen -= 6;   // เก็บตัวว่างไว้มีค่า
  return pen;
}

/** เลือกท่าของบอท → { kind: 'play', placements, words, score } | { kind: 'exchange', tiles } | { kind: 'pass' } */
function choose(board, rack, level, bagCount, rand = Math.random) {
  const cfg = LEVELS[level] || LEVELS.normal;
  const moves = generate(board, rack, cfg);
  if (moves.length) {
    let pick;
    if (level === 'hard') {
      pick = moves.map((m) => ({ m, v: m.score - leavePenalty(rack, m.placements) })).sort((a, b) => b.v - a.v)[0].m;
    } else if (level === 'easy') {
      const lo = Math.floor(moves.length * 0.4); const hi = Math.max(lo + 1, Math.floor(moves.length * 0.85));
      pick = moves[lo + Math.floor(rand() * (hi - lo))] || moves[moves.length - 1];
    } else {
      const top = Math.max(1, Math.ceil(moves.length * 0.4));
      pick = moves[Math.floor(rand() * top)];
    }
    return { kind: 'play', placements: pick.placements, words: pick.words, score: pick.score };
  }
  if (bagCount >= E.RACK) {
    // แลกตัวที่เล่นยาก: ตัวค่าสูง ตัวซ้ำ (เก็บตัวว่าง)
    const keep = new Set(); const tiles = [];
    for (const t of rack) {
      if (t === E.BLANK || ('aeinrst'.includes(t) && !keep.has(t))) { keep.add(t); continue; }
      tiles.push(t);
    }
    return tiles.length ? { kind: 'exchange', tiles } : { kind: 'exchange', tiles: rack.filter((t) => t !== E.BLANK).slice(0, 3) };
  }
  return { kind: 'pass' };
}

module.exports = { LEVELS, trie, lookup, generate, choose, leavePenalty };
